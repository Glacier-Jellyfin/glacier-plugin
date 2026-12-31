using System.Collections.Concurrent;

namespace Jellyfin.Plugin.Glacier.Spotlight;

/// <summary>
/// A per-key store that always answers from what it has and rebuilds in the
/// background when that has gone stale (ADR-0004). Only a key that was never
/// built makes its caller wait.
/// </summary>
/// <remarks>
/// <para>
/// Staleness is a version, not a flag: a key's wanted version is its own
/// counter plus a global one, and a value remembers the version it was built
/// for. An invalidation that arrives while a build runs therefore cannot be
/// lost - the build finishes, sees it is already behind, and starts the next.
/// </para>
/// <para>
/// At most one build runs per key, and builds of all keys run one at a time:
/// they query the same database, and running them side by side would only
/// slow each of them down. A failed build keeps the previous value. Knows
/// nothing about Jellyfin, so the concurrency is tested on its own.
/// </para>
/// </remarks>
/// <typeparam name="TKey">The key type.</typeparam>
/// <typeparam name="TValue">The value type.</typeparam>
internal sealed class StaleWhileRevalidateCache<TKey, TValue>
    where TKey : notnull
    where TValue : class
{
    private readonly ConcurrentDictionary<TKey, Slot> _slots = new();
    private readonly SemaphoreSlim _buildGate = new(1, 1);
    private readonly Func<TKey, TValue?> _build;
    private readonly Action<TKey, Exception> _onBuildError;
    private long _globalVersion;

    /// <summary>
    /// Initializes a new instance of the <see cref="StaleWhileRevalidateCache{TKey, TValue}"/> class.
    /// </summary>
    /// <param name="build">Builds a key's value; <c>null</c> means there is nothing to store (and keeps any previous value).</param>
    /// <param name="onBuildError">Told about an exception from <paramref name="build"/>, which is then treated like <c>null</c>.</param>
    public StaleWhileRevalidateCache(Func<TKey, TValue?> build, Action<TKey, Exception> onBuildError)
    {
        _build = build;
        _onBuildError = onBuildError;
    }

    /// <summary>
    /// Gets a key's value: at once if one was ever built - starting a rebuild
    /// if it is stale - otherwise once the first build finishes.
    /// </summary>
    /// <param name="key">The key.</param>
    /// <param name="cancellationToken">Stops the wait, not the build.</param>
    /// <returns>The value, or <c>null</c> if none could be built.</returns>
    public async Task<TValue?> GetAsync(TKey key, CancellationToken cancellationToken)
    {
        var slot = _slots.GetOrAdd(key, _ => new Slot());
        Task<bool> pending;
        lock (slot)
        {
            if (slot.Value is not null)
            {
                if (slot.BuiltVersion != Wanted(slot))
                {
                    EnsureBuilding(key, slot);
                }

                return slot.Value;
            }

            pending = EnsureBuilding(key, slot);
        }

        await pending.WaitAsync(cancellationToken).ConfigureAwait(false);
        lock (slot)
        {
            return slot.Value;
        }
    }

    /// <summary>
    /// Marks one key stale and, if it holds a value, rebuilds it in the
    /// background. A key that was never requested stays unbuilt.
    /// </summary>
    /// <param name="key">The key.</param>
    public void Invalidate(TKey key)
    {
        if (!_slots.TryGetValue(key, out var slot))
        {
            return;
        }

        lock (slot)
        {
            slot.Version++;
            if (slot.Value is not null)
            {
                EnsureBuilding(key, slot);
            }
        }
    }

    /// <summary>
    /// Marks every key stale and rebuilds those holding a value in the background.
    /// </summary>
    public void InvalidateAll()
    {
        Interlocked.Increment(ref _globalVersion);
        foreach (var pair in _slots)
        {
            lock (pair.Value)
            {
                if (pair.Value.Value is not null)
                {
                    EnsureBuilding(pair.Key, pair.Value);
                }
            }
        }
    }

    /// <summary>
    /// Marks every key stale and builds the given keys now, waiting until each
    /// holds a value at least as new as this call - or its build failed.
    /// </summary>
    /// <param name="keys">The keys to build; others are rebuilt when next requested.</param>
    /// <param name="progress">Told the completed percentage after each key.</param>
    /// <param name="cancellationToken">Stops the wait, not a build already running.</param>
    /// <returns>A task that completes when every key was handled.</returns>
    public async Task RefreshAsync(IReadOnlyList<TKey> keys, IProgress<double>? progress, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(keys);

        var target = Interlocked.Increment(ref _globalVersion);
        for (var i = 0; i < keys.Count; i++)
        {
            var slot = _slots.GetOrAdd(keys[i], _ => new Slot());
            while (true)
            {
                Task<bool> pending;
                lock (slot)
                {
                    // Versions only grow, and a slot's wanted version includes
                    // the global one, so this is "built since the call".
                    if (slot.Value is not null && slot.BuiltVersion >= target + slot.Version)
                    {
                        break;
                    }

                    pending = EnsureBuilding(keys[i], slot);
                }

                if (!await pending.WaitAsync(cancellationToken).ConfigureAwait(false))
                {
                    break;
                }
            }

            progress?.Report(100.0 * (i + 1) / keys.Count);
        }
    }

    /// <summary>
    /// Forgets one key. A build already running for it finishes unseen.
    /// </summary>
    /// <param name="key">The key.</param>
    public void Remove(TKey key) => _slots.TryRemove(key, out _);

    /// <summary>
    /// Forgets every key. Builds already running finish unseen.
    /// </summary>
    public void Clear() => _slots.Clear();

    private long Wanted(Slot slot) => slot.Version + Interlocked.Read(ref _globalVersion);

    // Caller holds the slot's lock. Task.Run keeps the build off the caller's
    // thread, so it never runs - and finishes - inside that lock.
    private Task<bool> EnsureBuilding(TKey key, Slot slot)
    {
        if (slot.Building is not null)
        {
            return slot.Building;
        }

        var version = Wanted(slot);
        slot.Building = Task.Run(() => BuildAsync(key, slot, version));
        return slot.Building;
    }

    private async Task<bool> BuildAsync(TKey key, Slot slot, long version)
    {
        TValue? value = null;
        await _buildGate.WaitAsync().ConfigureAwait(false);
        try
        {
            value = _build(key);
        }
#pragma warning disable CA1031 // A failing build must never take the caller or the server down; it is reported.
        catch (Exception ex)
#pragma warning restore CA1031
        {
            _onBuildError(key, ex);
        }
        finally
        {
            _buildGate.Release();
        }

        lock (slot)
        {
            slot.Building = null;
            if (value is null)
            {
                return false;
            }

            slot.Value = value;
            slot.BuiltVersion = version;

            // Invalidated while this build ran: it is outdated already.
            if (Wanted(slot) != version)
            {
                EnsureBuilding(key, slot);
            }

            return true;
        }
    }

    private sealed class Slot
    {
        public TValue? Value { get; set; }

        public long BuiltVersion { get; set; } = -1;

        public long Version { get; set; }

        public Task<bool>? Building { get; set; }
    }
}
