# ADR-0004 · Spotlight titles built and kept on the server

- **Status:** Accepted — released in v1.4.0.0 and verified on the test server 2026-09-14 (endpoint 9–10 ms, startup warm-up, favourite change rebuilds within seconds)
- **Date:** 2026-09-14
- **Deciders:** Jeansy91
- **Supersedes:** —
- **Amends:** ADR-0002 (the Spotlight gains a data endpoint)
- **Tags:** Spotlight, performance, caching, API

## Context

The Spotlight took about 30 s to appear on the home screen. `spotlight.js`
queried the selected sources itself and rendered only once all of them had
answered. Measured on the test server (Jellyfin 12.0.0, ~18,000 items),
2026-09-14, each request exactly as the script sent it:

| Request | Time |
|---|---|
| `/UserItems/Resume`, `/Shows/NextUp` | 1–2 s |
| `/Items` new releases: movies / episodes | 2 s / 8 s |
| `/Items` recently added, `IncludeItemTypes=Movie,Series` | **40–180 s** |
| the same, `Movie` only / `Series` only | 3–6 s / 4.5–6 s |
| `/Items` count of `Movie,Series,Episode`, `Limit=0` | 93 s |

Two findings. Jellyfin 12 answers an item query that names **several item
types** an order of magnitude slower than one query per type. And even with
that fixed, the sources together still take ~6–8 s, every time the home
screen is shown, on every device.

The user asked for the banner to appear immediately, and proposed keeping the
titles on the server, refreshed daily or when an item is added or marked as
watched.

Verified against `jellyfin/jellyfin@release-12.z`:
`ILibraryManager.ItemAdded` / `ItemUpdated` / `ItemRemoved`;
`IUserDataManager.UserDataSaved` with `UserDataSaveReason` (`TogglePlayed` from
`BaseItem.MarkPlayed`/`MarkUnplayed`, `UpdateUserRating` from the favourite
endpoints, `UpdateUserData` from the user-data endpoint, `PlaybackFinished` on
**every** playback stop, `PlaybackProgress` every few seconds during playback);
`ILibraryManager.GetItemList` narrows a query carrying a user to that user's
libraries (`AddUserToQuery`) **except** a query by `ItemIds`; scheduled tasks
are discovered among a plugin's exported types and created through DI;
Jellyfin's authentication handler puts the user id in the `Jellyfin-UserId`
claim.

## Decision

1. **`SpotlightBuilder`** assembles a user's slides on the server: the same
   sources, limits and in-turn mixing as `spotlight.js`, through
   `ILibraryManager`, `ITVSeriesManager` and `IDtoService`, **one query per
   item type**. Series looked up by id are checked with `IsVisible(user)`.
2. **`SpotlightCache`** (singleton) keeps each user's slides in memory,
   stale-while-revalidate: a user with stored slides always gets them at once;
   a stale entry is rebuilt in the background. Only a user never built waits
   for the first build. Builds run one at a time. A failed build keeps the
   previous slides; if every source fails, nothing is stored.
3. **`GET /Glacier/Spotlight`**, `[Authorize]`, returns
   `[{ Display, Play }]` as `BaseItemDto`s. The user is taken from the
   `Jellyfin-UserId` claim only — never from a parameter. `404` while the
   Spotlight is off, `403` without a user (API key), `503` when nothing could
   be built. `Cache-Control: no-store`.
4. **Staleness** (`SpotlightRefreshService`, `SpotlightInvalidation`):

   | Event | Scope | When |
   |---|---|---|
   | user data saved: `PlaybackFinished`, `TogglePlayed`, `UpdateUserRating`, `UpdateUserData` | that user | at once |
   | movie, series or episode added, updated or removed | all users | after 60 s of quiet, at most 10 min after the first event |
   | plugin configuration saved | all users | at once (cleared if the Spotlight is off) |
   | scheduled task *Refresh Spotlight* (category Glacier) | all users | on server start and daily at 04:00 |

   `ItemUpdated` counts because a new title usually receives its backdrop
   after it was added, and a slide needs one.
5. **`spotlight.js`** asks the endpoint and falls back to its own queries on
   any error. Those queries now also go one per item type.

## Rationale

- **Server over browser storage** (the first proposal was `localStorage`):
  instant on every device and on the first visit, not just on repeat visits in
  one browser; one build per user instead of one per device; invalidation by
  real events instead of a guess.
- **Full DTOs over ids:** resolving stored ids with `/Items?Ids=` took 2 s —
  the wait the cache exists to remove. Staleness of the stored user data
  (played, resume position) is what the user-data events cover.
- **Stale-while-revalidate over waiting for a rebuild:** a library scan made
  every `/Items` request hang for minutes on 2026-09-13; the old slides stay
  servable throughout.
- **Versions over a stale flag:** an event during a build must not be lost.
- **Scheduled task over a timer:** visible, runnable by hand and
  reschedulable in the dashboard at no extra code.

## Options Considered

### Server-side cache, stale-while-revalidate ✅ chosen

See Rationale.

### Browser `localStorage`, shown first and refreshed in the background

- **Rejected because:** helps only repeat visits in the same browser; each
  device still runs every query.

### Split queries only, no cache

- Kept as the fallback path, but **rejected as the solution:** ~6–8 s remain.

### Cache only item ids, resolve per request

- **Rejected because:** the id lookup costs 2 s per request.

### Rebuild on `PlaybackProgress`

- **Rejected because:** it arrives every few seconds while anything plays.

## Consequences

**Positive:** the banner renders from one fast request; the database work
happens once per user per change, not once per home-screen visit per device.

**Negative:** the plugin has its first data API — a new authenticated surface
(Security below). "Random" changes daily or on a library/user event, not on
every visit. A watched state changed right before opening home may show the
old slides once while the rebuild runs. Continue watching no longer honours
the user's "exclude from latest" libraries, which the stock resume endpoint
applied; `spotlight.js` never passed a parent either, so only that
preference is affected.

**Neutral:** everything is in memory; a restart starts empty and the startup
trigger refills it. ADR-0002's "no settings endpoint" still holds — settings
stay on the `data-*` attributes.

**Security:** authenticated only; user from the claim, so no IDOR; every
query carries the user, and id lookups are visibility-checked, so library
access and parental limits apply. The response holds only what the stock
`/Items` endpoints already return to that user.

**Performance:** a request is a dictionary lookup. A build is the queries
above, serialized across users. Memory: ≤ 10 DTOs per user.

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| The server-side selection drifts from the client fallback | med | low | same sources and order, mixing pinned by `SpotlightMixerTests`; the fallback only runs on errors |
| An event source fires more than expected (e.g. `ItemUpdated` from a background task) | med | low | debounced; a rebuild is a few seconds of queries |
| DI or task discovery behaves differently than the source suggests | low | med — no warm-up / endpoint 500 | client falls back to its own queries; verify on the test server |
| Nothing of this has been compiled locally (no SDK) | high | low | CI builds and tests every push |

## Revisit When

- Many users: builds are serialized, so warm-up time grows linearly.
- Jellyfin fixes multi-type item queries: the split can go, the cache stays.

## References

- Related: ADR-0001 (injection), ADR-0002 (settings, sources)
- Code: `Spotlight/SpotlightBuilder.cs`, `SpotlightCache.cs`,
  `StaleWhileRevalidateCache.cs`, `SpotlightRefreshService.cs`,
  `SpotlightInvalidation.cs`, `SpotlightMixer.cs`, `RefreshSpotlightTask.cs`,
  `Api/GlacierController.cs`, `Web/spotlight.js`
- jellyfin `Emby.Server.Implementations/Library/LibraryManager.cs`
  (`AddUserToQuery`), `Jellyfin.Api/Controllers/ItemsController.cs`
  (`GetResumeItems`), `TvShowsController.cs`, `Session/SessionManager.cs`,
  `ApplicationHost.cs` (`GetExports`) @ `release-12.z`
