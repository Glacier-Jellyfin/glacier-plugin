using MediaBrowser.Model.Dto;

namespace Jellyfin.Plugin.Glacier.Spotlight;

/// <summary>
/// One Spotlight slide as <c>GET /Glacier/Spotlight</c> returns it.
/// </summary>
/// <param name="Display">The title the slide shows; for an episode, its series.</param>
/// <param name="Play">What Play starts, or <c>null</c> to let the client choose (a series' next episode).</param>
public sealed record SpotlightEntryDto(BaseItemDto Display, BaseItemDto? Play);
