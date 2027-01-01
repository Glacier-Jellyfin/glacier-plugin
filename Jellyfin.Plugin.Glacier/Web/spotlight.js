/*
 * Glacier Spotlight - the home screen's hero carousel.
 *
 * Loaded by the <script data-glacier> tag Glacier inserts into index.html
 * (ADR-0001); its settings are that tag's data-* attributes (ADR-0002). The
 * look follows the Android TV app's home hero (home/Spotlight.kt,
 * ui/Backdrop.kt), sizes at three quarters of its 1920 layout (ADR-0007).
 *
 * Runs against jellyfin-web's legacy home page (#indexPage > #homeTab >
 * .sections), which 12.0 still renders inside the modern layout. Everything
 * user-provided goes in via textContent; nothing is parsed as HTML.
 */
(function () {
    "use strict";

    if (window.__glacierSpotlight) {
        return;
    }
    window.__glacierSpotlight = true;

    var tag = document.currentScript || document.querySelector("script[data-glacier]");
    if (!tag) {
        return;
    }

    function attribute(name) {
        return tag.getAttribute(name);
    }

    function intAttribute(name, fallback) {
        var value = parseInt(attribute(name), 10);
        return isNaN(value) ? fallback : value;
    }

    // Normalised on the server already; the fallbacks only matter if the
    // script is ever loaded by hand.
    var settings = {
        sources: (attribute("data-sources") || "continue,recent").split(",").filter(Boolean),
        maxItems: Math.min(10, Math.max(1, intAttribute("data-max-items", 5))),
        interval: Math.max(0, intAttribute("data-interval", 8)),
        movies: attribute("data-movies") !== "false",
        series: attribute("data-series") !== "false",
        hideWatched: attribute("data-hide-watched") !== "false",
        releaseDays: Math.max(0, intAttribute("data-release-days", 30))
    };

    var STRINGS = {
        en: { region: "Spotlight", play: "Play", resume: "Resume", continuing: "Continue watching", left: "{0} min left", more: "More info", favorite: "Favorite", resumeEpisode: "Resume · S{0} E{1}", episode: "S{0} · E{1}", special: "Specials · E{0}", hours: "{0} h {1} min", minutes: "{0} min", previous: "Previous title", next: "Next title", show: "Show title {0}" },
        de: { region: "Spotlight", play: "Abspielen", resume: "Fortsetzen", continuing: "Weiterschauen", left: "Noch {0} Min.", more: "Mehr Info", favorite: "Favorit", resumeEpisode: "Fortsetzen · S{0} F{1}", episode: "S{0} · F{1}", special: "Specials · F{0}", hours: "{0} Std. {1} Min.", minutes: "{0} Min.", previous: "Vorheriger Titel", next: "Nächster Titel", show: "Titel {0} anzeigen" }
    };

    // Resolved on each render, not at load: jellyfin-web sets <html lang>
    // only once the user's display language is known.
    function strings() {
        var lang = (document.documentElement.lang || "").toLowerCase().split("-")[0];
        return STRINGS[lang] || STRINGS.en;
    }

    var FIELDS = "Overview,Genres,OfficialRating,CommunityRating,RunTimeTicks,ProductionYear,UserData,ParentBackdropImageTags,SeriesId,PremiereDate,DateCreated";
    var TICKS_PER_MINUTE = 600000000;
    var NARROW = "(max-width: 860px)";
    var MAX_SCALE = 1.35;

    // A length of the wide layout, grown on large windows (see scaleToWindow).
    function scaled(pixels) {
        return "calc(" + pixels + "px * var(--gs-scale, 1))";
    }

    var CSS = [
        // No taller than the content needs (user's call, 2026-12-31): 490px at
        // scale 1, of which the content's 397px grow with the scale while the
        // room for the header above does not.
        ".glacier-spotlight{position:relative;height:calc(93px + 397px * var(--gs-scale, 1));overflow:hidden;margin-bottom:32px;background-color:var(--glacier-void,#0a1420);--gs-toward-end:90deg;color:var(--glacier-ice,#eaf3f8);font-family:var(--glacier-font-body,Manrope,sans-serif);}",
        ".glacier-spotlight[hidden],.glacier-spotlight [hidden]{display:none !important;}",
        ".glacier-spotlight .gs-badge{display:flex;align-items:center;gap:" + scaled(6) + ";width:fit-content;padding:" + scaled(5) + " " + scaled(13) + ";border-radius:var(--glacier-radius-pill,999px);background:rgba(var(--glacier-accent-channel,125 199 217) / 0.18);border:1px solid rgba(var(--glacier-accent-channel,125 199 217) / 0.4);color:var(--glacier-accent,#7dc7d9);font-size:" + scaled(12) + ";font-weight:700;letter-spacing:0.06em;text-transform:uppercase;}",
        ".glacier-spotlight .gs-badge svg{width:" + scaled(12) + ";height:" + scaled(12) + ";}",
        ".glacier-spotlight .gs-heading{display:flex;flex-direction:column;gap:" + scaled(15) + ";}",
        ".glacier-spotlight .gs-episode{font-weight:600;font-size:" + scaled(18) + ";color:var(--glacier-ice,#eaf3f8);text-shadow:0 2px 8px rgba(0,0,0,0.7);}",
        ".glacier-spotlight .gs-progress{display:flex;flex-direction:column;gap:" + scaled(7) + ";max-width:" + scaled(390) + ";}",
        ".glacier-spotlight .gs-progress-track{position:relative;height:" + scaled(4.5) + ";border-radius:999px;background:rgba(255,255,255,0.22);overflow:hidden;}",
        ".glacier-spotlight .gs-progress-fill{position:absolute;top:0;bottom:0;inset-inline-start:0;border-radius:999px;background:linear-gradient(var(--gs-toward-end),var(--glacier-accent-deep,#4e93a8),var(--glacier-accent,#7dc7d9));box-shadow:0 0 6px rgba(var(--glacier-accent-channel,125 199 217) / 0.55);}",
        ".glacier-spotlight .gs-progress-text{font-size:" + scaled(13) + ";color:var(--glacier-mist,#8fa6b3);}",
        // The Android TV app's slow zoom and drift (Backdrop.kt, KenBurns
        // with anchorTop): 22 s from 1.02 to 1.09, back and forth, grown from
        // the top centre without drifting up, so no edge of a fitted picture
        // comes into view; held still with reduced motion.
        "@keyframes gs-ken-burns{from{transform:scale(1.02);}to{transform:translate(-1.2%,0) scale(1.09);}}",
        ".glacier-spotlight .gs-backdrop{position:absolute;inset:0;transform-origin:top center;animation:gs-ken-burns 22s ease-in-out infinite alternate;}",
        // The picture covers the area, held at its end edge. One narrower than
        // the area at the area's height (data-fit, see fit()) is shown whole
        // there instead, its first quarter fading into the ground
        // (Backdrop.kt, BackdropArtwork and fadeStart).
        ".glacier-spotlight .gs-art{position:absolute;top:0;inset-inline-end:0;width:100%;max-width:none;height:100%;margin:0;object-fit:cover;object-position:var(--gs-art-position,100% 50%);}",
        ".glacier-spotlight .gs-art[data-fit]{width:auto;-webkit-mask-image:linear-gradient(var(--gs-toward-end),transparent,#000 25%);mask-image:linear-gradient(var(--gs-toward-end),transparent,#000 25%);}",
        // The TV app's shade (Spotlight.kt): 0.96 / 0.76 / 0.1 from the start,
        // where the text sits, and a fade to the ground over the last 195px.
        // The whole picture now sits towards the end, clear of the darkest part.
        ".glacier-spotlight .gs-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(var(--glacier-void-channel,10 20 32) / 0) calc(100% - 195px),var(--glacier-void,#0a1420) 100%),linear-gradient(var(--gs-toward-end),rgba(var(--glacier-void-channel,10 20 32) / 0.96) 0%,rgba(var(--glacier-void-channel,10 20 32) / 0.76) 38%,rgba(var(--glacier-void-channel,10 20 32) / 0.1) 72%);}",
        // 3.3% is jellyfin-web's gutter (.padded-left), so the text lines up
        // with the headings of the rows below at any width.
        ".glacier-spotlight .gs-content{position:absolute;inset-inline-start:3.3%;bottom:" + scaled(55.5) + ";width:" + scaled(675) + ";max-width:93.4%;display:flex;flex-direction:column;gap:" + scaled(15) + ";}",
        ".glacier-spotlight .gs-title{font-family:var(--glacier-font-display,Sora,sans-serif);font-weight:600;font-size:" + scaled(57) + ";line-height:" + scaled(58.5) + ";letter-spacing:0.005em;padding-bottom:4px;margin-bottom:-4px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;color:var(--glacier-ice,#eaf3f8);text-shadow:0 4px 24px rgba(0,0,0,0.55);}",
        ".glacier-spotlight .gs-meta{display:flex;flex-wrap:wrap;gap:" + scaled(13.5) + ";align-items:center;font-size:" + scaled(15) + ";color:var(--glacier-mist,#93a5b3);}",
        ".glacier-spotlight .gs-rating{display:flex;align-items:center;gap:" + scaled(5) + ";font-weight:700;color:var(--glacier-accent,#5ecbec);}",
        ".glacier-spotlight .gs-rating svg{width:" + scaled(14) + ";height:" + scaled(14) + ";}",
        ".glacier-spotlight .gs-age{padding:" + scaled(2) + " " + scaled(8) + ";border:1px solid rgba(255,255,255,0.3);border-radius:var(--glacier-radius-sm,6px);font-size:" + scaled(13) + ";letter-spacing:0.06em;color:var(--glacier-ice,#eaf3f8);}",
        ".glacier-spotlight .gs-overview{font-size:" + scaled(16) + ";line-height:" + scaled(25.5) + ";color:var(--glacier-ice,#eaf3f8);text-shadow:0 2px 8px rgba(0,0,0,0.8);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;max-width:" + scaled(615) + ";}",
        // Two lines under a two-line title; fewer only where the content would
        // otherwise reach under the header (see fitOverview).
        ".glacier-spotlight .gs-overview[data-tight]{-webkit-line-clamp:2;}",
        ".glacier-spotlight .gs-overview[data-lines=\"1\"]{-webkit-line-clamp:1;}",
        ".glacier-spotlight .gs-overview[data-lines=\"0\"]{display:none;}",
        ".glacier-spotlight .gs-actions{display:flex;gap:" + scaled(12) + ";margin-top:" + scaled(4.5) + ";}",
        ".glacier-spotlight .gs-button{display:flex;align-items:center;gap:" + scaled(8) + ";margin:0;padding:" + scaled(12) + " " + scaled(24) + ";border-radius:var(--glacier-radius-pill,999px);font-family:var(--glacier-font-body,Manrope,sans-serif);font-weight:var(--glacier-font-weight-display,700);font-size:" + scaled(16) + ";line-height:normal;cursor:pointer;transition:transform 0.15s ease,box-shadow 0.15s ease,background-color 0.15s ease;}",
        // Under the pointer a button gains a frame - a void gap, then a ring
        // in accent-light - and 5%, as every Glacier button.
        ".glacier-spotlight .gs-button:hover,.glacier-spotlight .gs-button:focus-visible{box-shadow:0 0 0 2px rgba(5,9,16,0.65),0 0 0 4px var(--glacier-accent-light,#a0d5e2);transform:scale(1.05);}",
        ".glacier-spotlight .gs-play{background-color:var(--glacier-accent-deep,#4e93a8);color:var(--glacier-void,#060a10);border:none;}",
        ".glacier-spotlight .gs-more{background-color:rgba(var(--glacier-accent-channel,125 199 217) / 0.12);color:var(--glacier-ice,#eaf3f8);border:1px solid rgba(var(--glacier-accent-channel,125 199 217) / 0.4);-webkit-backdrop-filter:blur(var(--glacier-blur-1,6px));backdrop-filter:blur(var(--glacier-blur-1,6px));transition:transform 0.15s ease,box-shadow 0.15s ease,background-color 0.15s ease,color 0.15s ease,border-color 0.15s ease;}",
        // The round heart beside them, as high as they are; a set favourite
        // is the TV app's ActionButton `on`: tinted, accent edge, heart filled.
        ".glacier-spotlight .gs-favorite{justify-content:center;flex-shrink:0;width:" + scaled(46) + ";height:" + scaled(46) + ";padding:0;}",
        ".glacier-spotlight .gs-play svg{width:" + scaled(14) + ";height:" + scaled(14) + ";}",
        ".glacier-spotlight .gs-favorite svg{width:" + scaled(20) + ";height:" + scaled(20) + ";}",
        ".glacier-spotlight .gs-favorite[aria-pressed=\"true\"]{background-color:rgba(var(--glacier-accent-channel,125 199 217) / 0.26);border-color:var(--glacier-accent,#5ecbec);}",
        // As the TV app's ActionButton: Play rests in accent-deep, the others
        // tinted; all fill with the accent under the pointer (user's call,
        // 2026-10-14).
        ".glacier-spotlight .gs-play:hover,.glacier-spotlight .gs-play:focus-visible{background-color:var(--glacier-accent,#5ecbec);}",
        ".glacier-spotlight .gs-more:hover,.glacier-spotlight .gs-more:focus-visible{background-color:var(--glacier-accent,#5ecbec);border-color:var(--glacier-accent,#5ecbec);color:var(--glacier-void,#060a10);}",
        ".glacier-spotlight .gs-controls{display:flex;gap:16px;align-items:center;}",
        ".glacier-spotlight .gs-controls-absolute{position:absolute;inset-inline-end:3.3%;bottom:" + scaled(50) + ";}",
        ".glacier-spotlight .gs-controls-inline{display:none;justify-content:center;width:100%;margin-top:16px;}",
        ".glacier-spotlight .gs-chevron{display:flex;align-items:center;justify-content:center;flex-shrink:0;margin:0;padding:6px;border:none;border-radius:999px;background:none;color:var(--glacier-ice,#eaf3f8);cursor:pointer;filter:drop-shadow(0 2px 6px rgba(0,0,0,0.5));transition:background-color 0.15s ease,color 0.15s ease,box-shadow 0.15s ease,filter 0.15s ease;}",
        // A chevron under the pointer as the header's icon buttons: a solid
        // accent circle, void arrow, the frame - fill, arrow and frame fade
        // together (only the fill did, so the arrow went dark at once over a
        // half-faded accent).
        ".glacier-spotlight .gs-chevron:hover,.glacier-spotlight .gs-chevron:focus-visible{background:var(--glacier-accent,#5ecbec);color:var(--glacier-void,#060a10);filter:none;box-shadow:0 0 0 2px rgba(5,9,16,0.65),0 0 0 4px var(--glacier-accent-light,#a0d5e2);}",
        ".glacier-spotlight .gs-dots{display:flex;gap:8px;}",
        // The current dot is a wide pill; while the Spotlight moves on by
        // itself (data-autoplay, --gs-interval, see start()) the accent fills
        // it as the time to the next title runs down (Spotlight.kt, Dot).
        ".glacier-spotlight .gs-dot{position:relative;overflow:hidden;width:8px;height:8px;margin:0;padding:0;border:0;border-radius:999px;cursor:pointer;transition:width .3s ease,background-color .3s ease;background:rgba(232,244,247,0.3);}",
        ".glacier-spotlight .gs-dot[aria-current=\"true\"]{width:24px;background:var(--glacier-accent,#7dc7d9);}",
        ".glacier-spotlight[data-autoplay] .gs-dot[aria-current=\"true\"]{background:rgba(var(--glacier-accent-channel,125 199 217) / 0.3);}",
        "@keyframes gs-countdown{from{transform:scaleX(0);}to{transform:scaleX(1);}}",
        ".glacier-spotlight[data-autoplay] .gs-dot[aria-current=\"true\"]::after{content:\"\";position:absolute;inset:0;background:var(--glacier-accent,#7dc7d9);transform-origin:left center;animation:gs-countdown var(--gs-interval,8s) linear both;}",
        "@media (prefers-reduced-motion: reduce){.glacier-spotlight .gs-backdrop{animation:none;}}",
        ".glacier-spotlight[data-single] .gs-controls{display:none;}",
        // Right to left: shade, fade and picture mirror; so do the arrows and
        // the countdown.
        "[dir=\"rtl\"] .glacier-spotlight{--gs-toward-end:270deg;--gs-art-position:0% 50%;}",
        "[dir=\"rtl\"] .glacier-spotlight .gs-chevron svg{transform:scaleX(-1);}",
        "[dir=\"rtl\"] .glacier-spotlight .gs-dot::after{transform-origin:right center !important;}",
        "@media " + NARROW + "{",
        // One height for every slide; the longest still clears the header.
        ".glacier-spotlight{height:520px;}",
        ".glacier-spotlight .gs-art{object-position:center;}",
        // Here the text spans the whole cropped picture, so the shade deepens
        // downwards instead of from the start.
        ".glacier-spotlight .gs-shade{background:linear-gradient(180deg,rgba(var(--glacier-void-channel,10 20 32) / 0.3) 0%,rgba(var(--glacier-void-channel,10 20 32) / 0.66) 20%,rgba(var(--glacier-void-channel,10 20 32) / 0.76) 45%,rgba(var(--glacier-void-channel,10 20 32) / 0.85) 75%,var(--glacier-void,#0a1420) 100%);}",
        ".glacier-spotlight .gs-content{inset-inline:3.3%;bottom:24px;width:auto;max-width:none;}",
        ".glacier-spotlight .gs-title{font-size:40px;line-height:43px;}",
        ".glacier-spotlight .gs-actions{gap:10px;}",
        ".glacier-spotlight .gs-play,.glacier-spotlight .gs-more:not(.gs-favorite){padding-inline:18px;}",
        ".glacier-spotlight .gs-controls-absolute{display:none;}",
        ".glacier-spotlight:not([data-single]) .gs-controls-inline{display:flex;}",
        "}"
    ].join("\n");

    var SVG_NS = "http://www.w3.org/2000/svg";

    function svg(size, attributes, childName, childAttributes) {
        var root = document.createElementNS(SVG_NS, "svg");
        root.setAttribute("width", size);
        root.setAttribute("height", size);
        root.setAttribute("viewBox", "0 0 24 24");
        root.setAttribute("aria-hidden", "true");
        Object.keys(attributes).forEach(function (key) { root.setAttribute(key, attributes[key]); });
        var child = document.createElementNS(SVG_NS, childName);
        Object.keys(childAttributes).forEach(function (key) { child.setAttribute(key, childAttributes[key]); });
        root.appendChild(child);
        return root;
    }

    // The TV app's chevrons (GlacierIcons.ChevronLeft/Right, ADR-0003), so the
    // Spotlight's own icons match the icon stylesheet that replaces Jellyfin's -
    // at the rows' scroll arrows' 24px, so every chevron in the client is the same.
    function chevron(d, width) {
        return svg(24, { fill: "none", stroke: "currentColor", "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round" }, "path", { d: d });
    }

    function element(name, className, text) {
        var node = document.createElement(name);
        if (className) {
            node.className = className;
        }
        if (text !== undefined) {
            node.textContent = text;
        }
        return node;
    }

    // ---- Data ---------------------------------------------------------------

    function api() {
        var client = window.ApiClient;
        return client && client.getCurrentUserId && client.getCurrentUserId() ? client : null;
    }

    function query(client, path, params) {
        var clean = {};
        Object.keys(params).forEach(function (key) {
            if (params[key] !== undefined && params[key] !== null) {
                clean[key] = params[key];
            }
        });
        return client.getJSON(client.getUrl(path, clean));
    }

    function itemTypes() {
        var types = [];
        if (settings.movies) { types.push("Movie"); }
        if (settings.series) { types.push("Series"); }
        return types;
    }

    // One query per item type, joined by merge: Jellyfin 12 answers a query
    // naming Movie and Series together many times slower than the two alone
    // (40-180 s against 3-6 s on the test server).
    function libraryItems(client, extra, merge, types) {
        var limit = settings.maxItems * 2;
        return Promise.all((types || itemTypes()).map(function (type) {
            var params = {
                userId: client.getCurrentUserId(),
                Recursive: true,
                IncludeItemTypes: type,
                Limit: limit,
                Fields: FIELDS,
                ImageTypes: "Backdrop",
                EnableImageTypes: "Backdrop",
                ImageTypeLimit: 1,
                IsPlayed: settings.hideWatched ? false : undefined
            };
            Object.keys(extra).forEach(function (key) { params[key] = extra[key]; });
            return query(client, "Items", params).then(function (result) { return result.Items || []; });
        })).then(function (lists) { return merge(lists).slice(0, limit); });
    }

    // For orders without a date (random, favourites): one of each type in turn.
    function interleave(lists) {
        var result = [];
        for (var round = 0; ; round++) {
            var any = false;
            lists.forEach(function (list) {
                if (round < list.length) {
                    any = true;
                    result.push(list[round]);
                }
            });
            if (!any) {
                return result;
            }
        }
    }

    function newestAdded(lists) {
        return [].concat.apply([], lists).sort(function (a, b) {
            return String(b.DateCreated || "").localeCompare(String(a.DateCreated || ""));
        });
    }

    function byIds(client, ids) {
        if (!ids.length) {
            return Promise.resolve([]);
        }
        return query(client, "Items", {
            userId: client.getCurrentUserId(),
            Ids: ids.join(","),
            Fields: FIELDS,
            EnableImageTypes: "Backdrop",
            ImageTypeLimit: 1
        }).then(function (result) { return result.Items || []; });
    }

    // An entry is what one slide shows (display) and what Play starts (play).
    // For an episode those differ: the slide is the series, Play is the episode.
    function entry(display, play) {
        return { key: display.Id, display: display, play: play || null };
    }

    function hasBackdrop(item) {
        return !!(item.BackdropImageTags && item.BackdropImageTags.length);
    }

    var SOURCES = {
        "continue": continueWatching,
        "recent": function (client) {
            return libraryItems(client, { SortBy: "DateCreated", SortOrder: "Descending" }, newestAdded).then(entries);
        },
        "releases": releases,
        "favorites": function (client) {
            return libraryItems(client, { IsFavorite: true, SortBy: "Random" }, interleave).then(entries);
        },
        "random": function (client) {
            return libraryItems(client, { SortBy: "Random" }, interleave).then(entries);
        }
    };

    function entries(items) {
        return items.map(function (item) { return entry(item); });
    }

    function continueWatching(client) {
        var userId = client.getCurrentUserId();
        var common = { userId: userId, Limit: settings.maxItems * 2, Fields: FIELDS, EnableImageTypes: "Backdrop", ImageTypeLimit: 1 };
        var resumeTypes = [];
        if (settings.movies) { resumeTypes.push("Movie"); }
        if (settings.series) { resumeTypes.push("Episode"); }

        var resume = query(client, "UserItems/Resume", Object.assign({ MediaTypes: "Video", IncludeItemTypes: resumeTypes.join(",") }, common))
            .then(function (result) { return result.Items || []; });
        var nextUp = settings.series
            ? query(client, "Shows/NextUp", Object.assign({ EnableResumable: false }, common)).then(function (result) { return result.Items || []; })
            : Promise.resolve([]);

        return Promise.all([resume, nextUp]).then(function (lists) {
            var items = lists[0].concat(lists[1]);
            var seriesIds = [];
            items.forEach(function (item) {
                if (item.Type === "Episode" && item.SeriesId && seriesIds.indexOf(item.SeriesId) < 0) {
                    seriesIds.push(item.SeriesId);
                }
            });
            return byIds(client, seriesIds).then(function (series) {
                var seriesById = {};
                series.forEach(function (s) { seriesById[s.Id] = s; });
                return items.map(function (item) {
                    if (item.Type !== "Episode") {
                        return entry(item, item);
                    }
                    var parent = seriesById[item.SeriesId];
                    return parent ? entry(parent, item) : null;
                }).filter(Boolean);
            });
        });
    }

    function releases(client) {
        var now = new Date().toISOString();
        // Only what premiered within the configured window counts as new;
        // 0 means no limit (query() drops the undefined parameter).
        var since = settings.releaseDays > 0
            ? new Date(Date.now() - settings.releaseDays * 86400000).toISOString()
            : undefined;
        var movies = settings.movies
            ? libraryItems(client, { SortBy: "PremiereDate", SortOrder: "Descending", MaxPremiereDate: now, MinPremiereDate: since }, interleave, ["Movie"])
            : Promise.resolve([]);

        // A series is as new as its newest aired episode. The episode query is
        // capped: this is a banner, not a report.
        var series = !settings.series ? Promise.resolve([]) : query(client, "Items", {
            userId: client.getCurrentUserId(),
            Recursive: true,
            IncludeItemTypes: "Episode",
            SortBy: "PremiereDate",
            SortOrder: "Descending",
            MaxPremiereDate: now,
            MinPremiereDate: since,
            Limit: 60,
            Fields: "SeriesId,PremiereDate"
        }).then(function (result) {
            var aired = {};
            var order = [];
            (result.Items || []).forEach(function (episode) {
                if (episode.SeriesId && !aired[episode.SeriesId]) {
                    aired[episode.SeriesId] = episode.PremiereDate;
                    order.push(episode.SeriesId);
                }
            });
            return byIds(client, order).then(function (items) {
                return items
                    .filter(function (item) { return !settings.hideWatched || !(item.UserData && item.UserData.Played); })
                    .map(function (item) { item.__aired = aired[item.Id]; return item; });
            });
        });

        return Promise.all([movies, series]).then(function (lists) {
            return lists[0].concat(lists[1]).sort(function (a, b) {
                return String(b.__aired || b.PremiereDate || "").localeCompare(String(a.__aired || a.PremiereDate || ""));
            });
        }).then(entries);
    }

    // The server keeps every user's titles ready (ADR-0004), so this is one
    // quick request. The queries above are only the way back when it has
    // none - a build that failed, say - and make the same selection.
    function load(client) {
        return client.getJSON(client.getUrl("Glacier/Spotlight")).then(function (list) {
            return (list || []).map(function (item) { return entry(item.Display, item.Play); });
        }, function (error) {
            console.warn("Glacier Spotlight: the server has no titles ready, loading them directly.", error);
            return loadDirect(client);
        });
    }

    // The selected sources are queried together and mixed in turn - first of
    // each, then second of each - so every selected source gets a slide, in
    // the server's order (continue watching first). One entry per series.
    function loadDirect(client) {
        var ids = settings.sources.filter(function (id) { return SOURCES.hasOwnProperty(id); });
        if (!ids.length) {
            ids = ["continue", "recent"];
        }
        return Promise.all(ids.map(function (id) {
            // A failing source costs its slides, not the banner.
            return SOURCES[id](client).catch(function (error) {
                console.warn("Glacier Spotlight: source " + id + " failed.", error);
                return [];
            });
        })).then(function (lists) {
            var seen = {};
            var result = [];
            for (var round = 0; result.length < settings.maxItems; round++) {
                var any = false;
                for (var i = 0; i < lists.length && result.length < settings.maxItems; i++) {
                    var item = lists[i][round];
                    if (!item) {
                        continue;
                    }
                    any = true;
                    if (hasBackdrop(item.display) && !seen[item.key]) {
                        seen[item.key] = true;
                        result.push(item);
                    }
                }
                if (!any) {
                    break;
                }
            }
            return result;
        });
    }

    // ---- Actions ------------------------------------------------------------

    function showDetails(client, item) {
        window.location.hash = "#/details?id=" + encodeURIComponent(item.display.Id) + "&serverId=" + encodeURIComponent(client.serverId());
    }

    // What Play starts for a slide without a fixed episode: the series' next
    // episode, or its first one.
    function resolvePlayable(client, item) {
        if (item.play) {
            return Promise.resolve(item.play);
        }
        var display = item.display;
        if (display.Type !== "Series") {
            return Promise.resolve(display);
        }
        var userId = client.getCurrentUserId();
        return query(client, "Shows/NextUp", { userId: userId, SeriesId: display.Id, Limit: 1, Fields: "UserData", EnableResumable: true })
            .then(function (result) {
                if (result.Items && result.Items.length) {
                    return result.Items[0];
                }
                return query(client, "Items", {
                    userId: userId, ParentId: display.Id, Recursive: true, IncludeItemTypes: "Episode",
                    SortBy: "ParentIndexNumber,IndexNumber", Limit: 1, Fields: "UserData"
                }).then(function (episodes) { return (episodes.Items || [])[0] || null; });
            });
    }

    // jellyfin-web keeps its playback manager private, so Play goes the way a
    // remote control would: a PlayNow command to this browser's own session.
    function play(client, item) {
        return resolvePlayable(client, item).then(function (playable) {
            if (!playable) {
                throw new Error("nothing to play");
            }
            return client.getSessions({ deviceId: client.deviceId() }).then(function (sessions) {
                if (!sessions || !sessions.length) {
                    throw new Error("no session for this device");
                }
                var position = playable.UserData && playable.UserData.PlaybackPositionTicks;
                return client.sendPlayCommand(sessions[0].Id, {
                    PlayCommand: "PlayNow",
                    ItemIds: playable.Id,
                    StartPositionTicks: position || 0
                });
            });
        }).catch(function (error) {
            console.warn("Glacier Spotlight: could not start playback, opening details instead.", error);
            showDetails(client, item);
        });
    }

    // ---- View ---------------------------------------------------------------

    function ensureStyle() {
        if (document.getElementById("glacier-spotlight-style")) {
            return;
        }
        var style = document.createElement("style");
        style.id = "glacier-spotlight-style";
        style.textContent = CSS;
        document.head.appendChild(style);
    }

    function controls(className, view) {
        var text = strings();
        var group = element("div", "gs-controls " + className);
        var previous = element("button", "gs-chevron");
        previous.type = "button";
        previous.setAttribute("aria-label", text.previous);
        previous.appendChild(chevron("m15 18-6-6 6-6", "2.4"));
        previous.addEventListener("click", function () { view.go(view.index - 1, true); });

        var dots = element("div", "gs-dots");
        view.items.forEach(function (_, index) {
            var dot = element("button", "gs-dot");
            dot.type = "button";
            dot.setAttribute("aria-label", text.show.replace("{0}", String(index + 1)));
            dot.addEventListener("click", function () { view.go(index, true); });
            dots.appendChild(dot);
        });

        var next = element("button", "gs-chevron");
        next.type = "button";
        next.setAttribute("aria-label", text.next);
        next.appendChild(chevron("m9 18 6-6-6-6", "2"));
        next.addEventListener("click", function () { view.go(view.index + 1, true); });

        group.appendChild(previous);
        group.appendChild(dots);
        group.appendChild(next);
        return group;
    }

    // The TV app's formats (ui/MediaFormat.kt).
    function format(text) {
        var values = arguments;
        return text.replace(/\{(\d)\}/g, function (_, index) { return values[Number(index) + 1]; });
    }

    function runtimeText(minutes) {
        var text = strings();
        return minutes >= 60
            ? format(text.hours, Math.floor(minutes / 60), minutes % 60)
            : format(text.minutes, minutes);
    }

    // German ratings arrive as "FSK-12" or "DE-12"; shown as "12+".
    function ageRatingText(rating) {
        var german = /^(?:FSK|DE)?[\s-]*(\d{1,2})$/i.exec(rating.trim());
        return german ? german[1] + "+" : rating.trim();
    }

    function ratingText(rating) {
        var digits = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
        try {
            return rating.toLocaleString((document.documentElement.lang || "en").replace("_", "-"), digits);
        } catch (error) {
            return rating.toLocaleString("en", digits);
        }
    }

    function metaLine(display) {
        var meta = element("div", "gs-meta");
        if (typeof display.CommunityRating === "number") {
            var rating = element("span", "gs-rating");
            // The TV app's filled star (GlacierIcons.Star).
            rating.appendChild(svg(14, { fill: "currentColor" }, "path", { d: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" }));
            rating.appendChild(document.createTextNode(ratingText(display.CommunityRating)));
            meta.appendChild(rating);
        }
        if (display.OfficialRating) {
            meta.appendChild(element("span", "gs-age", ageRatingText(display.OfficialRating)));
        }

        var facts = [];
        if (display.ProductionYear) {
            facts.push(String(display.ProductionYear));
        }
        // A series' RunTimeTicks is one episode's length; the design's "mins"
        // is a film's, so it is shown for films only.
        if (display.Type === "Movie" && display.RunTimeTicks) {
            facts.push(runtimeText(Math.round(display.RunTimeTicks / TICKS_PER_MINUTE)));
        }
        if (display.Genres && display.Genres.length) {
            facts.push(display.Genres[0]);
        }
        facts.forEach(function (fact, index) {
            if (index > 0) {
                meta.appendChild(element("span", "", "·"));
            }
            meta.appendChild(element("span", "", fact));
        });
        return meta;
    }

    // Where a continue-watching slide stands: only an item with a saved
    // position has one. Next-up episodes start from the beginning.
    function resumeState(item) {
        var play = item.play;
        var position = play && play.UserData && play.UserData.PlaybackPositionTicks;
        if (!position || !play.RunTimeTicks || position >= play.RunTimeTicks) {
            return null;
        }
        return {
            percent: position / play.RunTimeTicks * 100,
            remaining: Math.max(1, Math.round((play.RunTimeTicks - position) / TICKS_PER_MINUTE))
        };
    }

    function isNumbered(episode) {
        return !!episode && episode.Type === "Episode"
            && typeof episode.ParentIndexNumber === "number" && typeof episode.IndexNumber === "number";
    }

    // "S2 · E5 · Title" for the episode Play starts; empty for anything else.
    function episodeLabel(item) {
        var play = item.play;
        if (!play || play.Type !== "Episode") {
            return "";
        }
        var parts = [];
        if (isNumbered(play)) {
            parts.push(play.ParentIndexNumber === 0
                ? format(strings().special, play.IndexNumber)
                : format(strings().episode, play.ParentIndexNumber, play.IndexNumber));
        }
        if (play.Name) {
            parts.push(play.Name);
        }
        return parts.join(" · ");
    }

    function backdropUrl(client, display) {
        return client.getScaledImageUrl(display.Id, {
            type: "Backdrop",
            tag: display.BackdropImageTags[0],
            maxWidth: 1920,
            quality: 90
        });
    }

    // The TV app's heart, filled once the title is a favourite
    // (GlacierIcons.Heart, HeartFilled).
    function heart(filled) {
        return svg(20, { fill: filled ? "currentColor" : "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round" }, "path", { d: "M12 20.3C10.3 19 3.6 14.4 3.6 9.6 3.6 6.9 5.7 5 8.1 5c1.6 0 3 .8 3.9 2.1C12.9 5.8 14.3 5 15.9 5c2.4 0 4.5 1.9 4.5 4.6 0 4.8-6.7 9.4-8.4 10.7z" });
    }

    function Spotlight(root) {
        this.root = root;
        this.items = [];
        this.index = 0;
        this.timer = 0;
        this.loadToken = 0;
        this.art = null;
        // The area's size decides how the picture sits, the title's how many
        // lines the overview gets (web fonts and narrow screens change both).
        this.observer = window.ResizeObserver ? new ResizeObserver(this.layout.bind(this)) : null;
    }

    // The hero and its content grow with windows larger than 1600x900; the
    // narrow layout keeps its own sizes.
    function scaleToWindow(root) {
        var scale = window.matchMedia(NARROW).matches ? 1
            : Math.min(MAX_SCALE, Math.max(1, Math.min(window.innerHeight / 900, window.innerWidth / 1600)));
        var value = String(Math.round(scale * 1000) / 1000);
        if (root.style.getPropertyValue("--gs-scale") !== value) {
            root.style.setProperty("--gs-scale", value);
        }
    }

    // The overview gives way, line by line, until the content, anchored to the
    // bottom, starts below the header (the space alignUnderHeader pulled the
    // hero up by). The hero keeps its height on every slide.
    Spotlight.prototype.fitOverview = function () {
        var overview = this.overview;
        var content = overview.parentNode;
        overview.removeAttribute("data-lines");
        if (!this.root.clientHeight) {
            return;
        }
        // 8px of air under it.
        var header = 8 - (parseFloat(this.root.style.marginTop) || 0);
        ["1", "0"].forEach(function (lines) {
            if (content.offsetTop < header) {
                overview.setAttribute("data-lines", lines);
            }
        });
    };

    Spotlight.prototype.layout = function () {
        if (!this.title) {
            return;
        }
        scaleToWindow(this.root);
        var lineHeight = parseFloat(window.getComputedStyle(this.title).lineHeight);
        this.overview.toggleAttribute("data-tight", this.title.offsetHeight > lineHeight * 1.5);
        this.fitOverview();

        var art = this.backdrop.firstChild;
        if (art) {
            var fits = !window.matchMedia(NARROW).matches && art.naturalHeight > 0
                && this.root.clientHeight * art.naturalWidth / art.naturalHeight < this.root.clientWidth;
            art.toggleAttribute("data-fit", fits);
        }
    };

    // Swapped in only once loaded, so the old picture stays until then.
    Spotlight.prototype.showArt = function (url) {
        var self = this;
        var art = new Image();
        art.className = "gs-art";
        art.alt = "";
        this.art = art;
        art.onload = art.onerror = function (event) {
            if (self.art !== art) {
                return;
            }
            self.backdrop.textContent = "";
            if (event.type === "load") {
                self.backdrop.appendChild(art);
                self.layout();
            }
        };
        art.src = url;
    };

    Spotlight.prototype.showFavorite = function () {
        var data = this.items[this.index].display.UserData;
        var on = !!(data && data.IsFavorite);
        this.favorite.setAttribute("aria-pressed", on ? "true" : "false");
        this.favorite.textContent = "";
        this.favorite.appendChild(heart(on));
    };

    // Shown at once, taken back if the server refuses.
    Spotlight.prototype.toggleFavorite = function (client) {
        var self = this;
        var item = this.items[this.index];
        if (item.favoritePending) {
            return;
        }
        var data = item.display.UserData || (item.display.UserData = {});
        var was = !!data.IsFavorite;
        item.favoritePending = true;
        data.IsFavorite = !was;
        this.showFavorite();
        new Promise(function (resolve) {
            resolve(client.updateFavoriteStatus(client.getCurrentUserId(), item.display.Id, !was));
        }).then(function () {
            item.favoritePending = false;
        }, function (error) {
            item.favoritePending = false;
            data.IsFavorite = was;
            console.warn("Glacier Spotlight: could not change the favourite.", error);
            if (self.items[self.index] === item) {
                self.showFavorite();
            }
        });
    };

    Spotlight.prototype.refresh = function (client) {
        var self = this;
        var token = ++this.loadToken;
        load(client).then(function (items) {
            if (token !== self.loadToken || !self.root.isConnected) {
                return;
            }
            self.items = items;
            self.render(client);
        }).catch(function (error) {
            console.warn("Glacier Spotlight: could not load titles.", error);
            self.root.hidden = true;
        });
    };

    Spotlight.prototype.render = function (client) {
        var root = this.root;
        var text = strings();
        this.client = client;
        this.stop();
        root.textContent = "";

        if (!this.items.length) {
            root.hidden = true;
            return;
        }

        root.setAttribute("aria-label", text.region);
        root.toggleAttribute("data-single", this.items.length < 2);

        this.backdrop = element("div", "gs-backdrop");
        root.appendChild(this.backdrop);
        root.appendChild(element("div", "gs-shade"));

        var content = element("div", "gs-content");
        this.badge = element("span", "gs-badge");
        // The TV app's play (GlacierIcons.Play), as on its badge.
        this.badge.appendChild(svg(12, { fill: "currentColor" }, "path", { d: "M6 3 20 12 6 21z" }));
        this.badge.appendChild(document.createTextNode(text.continuing));
        var heading = element("div", "gs-heading");
        this.title = element("div", "gs-title");
        this.episode = element("div", "gs-episode");
        heading.appendChild(this.title);
        heading.appendChild(this.episode);
        this.metaSlot = element("div");
        this.progress = element("div", "gs-progress");
        var track = element("div", "gs-progress-track");
        this.progressFill = element("div", "gs-progress-fill");
        track.appendChild(this.progressFill);
        this.progressText = element("div", "gs-progress-text");
        this.progress.appendChild(track);
        this.progress.appendChild(this.progressText);
        this.overview = element("div", "gs-overview");

        var actions = element("div", "gs-actions");
        var playButton = element("button", "gs-button gs-play");
        playButton.type = "button";
        // The TV app's play (GlacierIcons.Play), as on its primary button.
        playButton.appendChild(svg(14, { fill: "currentColor" }, "path", { d: "M6 3 20 12 6 21z" }));
        this.playLabel = document.createTextNode(" " + text.play);
        playButton.appendChild(this.playLabel);
        var moreButton = element("button", "gs-button gs-more", text.more);
        moreButton.type = "button";

        this.favorite = element("button", "gs-button gs-more gs-favorite");
        this.favorite.type = "button";
        this.favorite.title = text.favorite;
        this.favorite.setAttribute("aria-label", text.favorite);

        var self = this;
        this.favorite.addEventListener("click", function () { self.toggleFavorite(client); });
        playButton.addEventListener("click", function () { play(client, self.items[self.index]); });
        moreButton.addEventListener("click", function () { showDetails(client, self.items[self.index]); });
        actions.appendChild(playButton);
        actions.appendChild(moreButton);
        actions.appendChild(this.favorite);

        content.appendChild(this.badge);
        content.appendChild(heading);
        content.appendChild(this.metaSlot);
        content.appendChild(this.overview);
        content.appendChild(this.progress);
        content.appendChild(actions);
        content.appendChild(controls("gs-controls-inline", this));
        root.appendChild(content);
        root.appendChild(controls("gs-controls-absolute", this));

        if (this.observer) {
            this.observer.disconnect();
            this.observer.observe(root);
            this.observer.observe(this.title);
        }

        this.index = Math.min(this.index, this.items.length - 1);
        root.hidden = false;
        alignUnderHeader(root);
        this.go(this.index, false);
        this.start();
    };

    Spotlight.prototype.go = function (index, byUser) {
        var count = this.items.length;
        if (!count) {
            return;
        }
        this.index = (index + count) % count;
        var item = this.items[this.index];
        var display = item.display;
        var text = strings();

        this.showArt(backdropUrl(this.client, display));
        this.title.textContent = display.Name || "";
        this.episode.textContent = episodeLabel(item);
        this.episode.hidden = !this.episode.textContent;

        var resume = resumeState(item);
        this.badge.hidden = !resume;
        this.progress.hidden = !resume;
        var label = !resume ? text.play
            : isNumbered(item.play) ? format(text.resumeEpisode, item.play.ParentIndexNumber, item.play.IndexNumber)
            : text.resume;
        this.playLabel.nodeValue = " " + label;
        if (resume) {
            this.progressFill.style.width = resume.percent.toFixed(1) + "%";
            this.progressText.textContent = text.left.replace("{0}", String(resume.remaining));
        }
        var meta = metaLine(display);
        this.metaSlot.replaceWith(meta);
        this.metaSlot = meta;
        this.overview.textContent = display.Overview || "";
        this.showFavorite();
        this.layout();

        var current = this.index;
        this.root.querySelectorAll(".gs-dots").forEach(function (group) {
            Array.prototype.forEach.call(group.children, function (dot, dotIndex) {
                dot.setAttribute("aria-current", dotIndex === current ? "true" : "false");
            });
        });

        // Warm the cache so the next automatic swap does not flash the ground.
        if (count > 1) {
            new Image().src = backdropUrl(this.client, this.items[(this.index + 1) % count].display);
        }

        if (byUser) {
            this.start();
        }
    };

    Spotlight.prototype.start = function () {
        this.stop();
        if (settings.interval <= 0 || this.items.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            return;
        }
        var self = this;
        this.timer = window.setInterval(function () {
            if (!self.root.isConnected) {
                self.stop();
                return;
            }
            if (!document.hidden) {
                self.go(self.index + 1, false);
            }
        }, settings.interval * 1000);

        // For the countdown on the current dot (see CSS): whether and how
        // fast the Spotlight moves on by itself. A restart
        // on the same dot (a click on it) starts its countdown over too.
        this.root.style.setProperty("--gs-interval", settings.interval + "s");
        this.root.setAttribute("data-autoplay", "");
        this.root.querySelectorAll(".gs-dot[aria-current=\"true\"]").forEach(function (dot) {
            if (dot.getAnimations) {
                dot.getAnimations({ subtree: true }).forEach(function (animation) {
                    animation.cancel();
                    animation.play();
                });
            }
        });
    };

    Spotlight.prototype.stop = function () {
        if (this.timer) {
            window.clearInterval(this.timer);
            this.timer = 0;
        }
        if (this.root) {
            this.root.removeAttribute("data-autoplay");
        }
    };

    // The hero sits under the fixed, transparent app bar, as in the design:
    // pulled up by exactly the space the page reserves for that bar.
    function alignUnderHeader(root) {
        // A hidden element has no position to measure.
        if (root.hidden) {
            return;
        }
        var current = parseFloat(root.style.marginTop) || 0;
        var natural = root.getBoundingClientRect().top + window.scrollY - current;
        var wanted = (-Math.max(0, Math.round(natural))) + "px";
        if (root.style.marginTop !== wanted) {
            root.style.marginTop = wanted;
        }
    }

    // ---- Lifecycle ----------------------------------------------------------

    var spotlight = null;
    var wasVisible = false;
    var scheduled = false;

    function homeSections() {
        return document.querySelector(".homePage:not(.hide) #homeTab .sections");
    }

    function check() {
        scheduled = false;
        var client = api();
        var sections = client && homeSections();
        var visible = !!(sections && sections.offsetParent !== null);

        if (!visible) {
            if (spotlight) {
                spotlight.stop();
            }
            wasVisible = false;
            return;
        }

        var root = sections.previousElementSibling;
        if (!root || !root.classList.contains("glacier-spotlight")) {
            ensureStyle();
            root = element("section", "glacier-spotlight");
            root.hidden = true;
            sections.parentNode.insertBefore(root, sections);
            spotlight = new Spotlight(root);
            wasVisible = false;
        }

        alignUnderHeader(root);

        // Refreshed each time home is shown, so continue-watching is current.
        if (!wasVisible) {
            wasVisible = true;
            spotlight.refresh(client);
        }
    }

    function schedule() {
        if (!scheduled) {
            scheduled = true;
            window.requestAnimationFrame(check);
        }
    }

    new MutationObserver(schedule).observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class"]
    });
    window.addEventListener("hashchange", schedule);
    window.addEventListener("resize", function () {
        schedule();
        // A window resized in height only leaves the hero's size, and so its
        // observer, untouched.
        if (spotlight && wasVisible) {
            alignUnderHeader(spotlight.root);
            spotlight.layout();
        }
    });
    schedule();
})();
