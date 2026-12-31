/*
 * Glacier Spotlight - the home screen's hero carousel.
 *
 * Loaded by the <script data-glacier> tag Glacier inserts into index.html
 * (ADR-0001); its settings are that tag's data-* attributes (ADR-0002). The
 * look is transcribed from the reference prototype ("Jellyfin Theme Abyss
 * Glacier", Claude Design c31f9989), home screen hero: values below are its
 * literals, not a reinterpretation.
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
        en: { region: "Spotlight", play: "Play", resume: "Resume", continuing: "Continue watching", left: "{0} min left · Resume where you left off", more: "More info", previous: "Previous title", next: "Next title", show: "Show title {0}" },
        de: { region: "Spotlight", play: "Abspielen", resume: "Fortsetzen", continuing: "Weiterschauen", left: "Noch {0} Min. · Fortsetzen an der letzten Stelle", more: "Mehr Info", previous: "Vorheriger Titel", next: "Nächster Titel", show: "Titel {0} anzeigen" }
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

    var CSS = [
        ".glacier-spotlight{position:relative;height:70vh;height:min(max(70vh,420px),100vh);overflow:hidden;margin-bottom:32px;color:var(--glacier-ice,#eaf3f8);font-family:var(--glacier-font-body,Manrope,sans-serif);}",
        ".glacier-spotlight[hidden],.glacier-spotlight [hidden]{display:none !important;}",
        ".glacier-spotlight .gs-badge{display:flex;align-items:center;gap:6px;width:fit-content;padding:5px 13px;border-radius:var(--glacier-radius-pill,999px);background:rgba(var(--glacier-accent-channel,125 199 217) / 0.18);border:1px solid rgba(var(--glacier-accent-channel,125 199 217) / 0.4);color:var(--glacier-accent,#7dc7d9);font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;}",
        ".glacier-spotlight .gs-heading{display:flex;flex-direction:column;gap:3px;}",
        ".glacier-spotlight .gs-episode{font-weight:var(--glacier-font-weight-display,600);font-size:16px;color:var(--glacier-mist,#8fa6b3);text-shadow:0 2px 8px rgba(0,0,0,0.7);}",
        ".glacier-spotlight .gs-progress{display:flex;flex-direction:column;gap:7px;max-width:420px;}",
        ".glacier-spotlight .gs-progress-track{position:relative;height:5px;border-radius:999px;background:rgba(255,255,255,0.22);overflow:hidden;}",
        ".glacier-spotlight .gs-progress-fill{position:absolute;top:0;bottom:0;left:0;border-radius:999px;background:linear-gradient(90deg,var(--glacier-accent-deep,#4e93a8),var(--glacier-accent,#7dc7d9));box-shadow:0 0 6px rgba(var(--glacier-accent-channel,125 199 217) / 0.55);}",
        ".glacier-spotlight .gs-progress-text{font-size:13px;color:var(--glacier-mist,#8fa6b3);}",
        // The Android TV app's slow zoom and drift (Backdrop.kt, gKen): 22 s
        // from 1.02 to 1.09, back and forth; held still with reduced motion.
        "@keyframes gs-ken-burns{from{transform:scale(1.02);}to{transform:translate(-1.2%,-1%) scale(1.09);}}",
        ".glacier-spotlight .gs-backdrop{position:absolute;inset:0;background-size:cover;background-position:center;animation:gs-ken-burns 22s ease-in-out infinite alternate;}",
        // Darkened from the left, where the text sits, over a late fade to the
        // ground - lighter than the TV app's (Spotlight.kt: 0.96 / 0.76 / 0.1),
        // which hid half the picture on a desktop screen (user's call).
        ".glacier-spotlight .gs-shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(var(--glacier-void-channel,10 20 32) / 0.8) 0%,rgba(var(--glacier-void-channel,10 20 32) / 0.45) 35%,rgba(var(--glacier-void-channel,10 20 32) / 0) 65%),linear-gradient(180deg,rgba(var(--glacier-void-channel,10 20 32) / 0) 0%,rgba(var(--glacier-void-channel,10 20 32) / 0.15) 60%,var(--glacier-void,#0a1420) 100%);}",
        ".glacier-spotlight .gs-content{position:absolute;left:56px;bottom:64px;max-width:1200px;display:flex;flex-direction:column;gap:16px;}",
        ".glacier-spotlight .gs-title{font-family:var(--glacier-font-display,Sora,sans-serif);font-weight:800;font-size:46px;line-height:1.04;color:var(--glacier-ice,#eaf3f8);text-shadow:0 4px 24px rgba(0,0,0,0.55);}",
        ".glacier-spotlight .gs-meta{display:flex;flex-wrap:wrap;gap:14px;align-items:center;font-size:14px;color:var(--glacier-mist,#93a5b3);}",
        ".glacier-spotlight .gs-rating{padding:2px 9px;border:1px solid rgba(255,255,255,0.35);border-radius:4px;font-weight:700;color:var(--glacier-accent,#5ecbec);}",
        ".glacier-spotlight .gs-age{padding:2px 8px;border:1px solid rgba(255,255,255,0.3);border-radius:3px;font-size:12px;}",
        ".glacier-spotlight .gs-overview{font-size:15px;line-height:1.65;color:var(--glacier-ice,#eaf3f8);text-shadow:0 2px 8px rgba(0,0,0,0.8);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;}",
        ".glacier-spotlight .gs-actions{display:flex;gap:14px;margin-top:8px;}",
        ".glacier-spotlight .gs-button{display:flex;align-items:center;gap:8px;margin:0;padding:12px 28px;border-radius:var(--glacier-radius-pill,999px);font-family:var(--glacier-font-body,Manrope,sans-serif);font-weight:var(--glacier-font-weight-display,700);font-size:15px;line-height:normal;cursor:pointer;transition:transform 0.15s ease,box-shadow 0.15s ease;}",
        // Under the pointer a button gains a frame - a void gap, then a ring
        // in accent-light - and 5%, as every Glacier button.
        ".glacier-spotlight .gs-button:hover,.glacier-spotlight .gs-button:focus-visible{box-shadow:0 0 0 2px rgba(5,9,16,0.65),0 0 0 4px var(--glacier-accent-light,#a0d5e2);transform:scale(1.05);}",
        ".glacier-spotlight .gs-play{background-color:var(--glacier-accent,#5ecbec);color:var(--glacier-void,#060a10);border:none;}",
        ".glacier-spotlight .gs-more{padding:12px 26px;background-color:var(--glacier-glass-fill,rgba(255,255,255,0.08));color:var(--glacier-ice,#eaf3f8);border:1px solid var(--glacier-glass-border,rgba(255,255,255,0.16));-webkit-backdrop-filter:blur(var(--glacier-blur-1,6px));backdrop-filter:blur(var(--glacier-blur-1,6px));transition:transform 0.15s ease,box-shadow 0.15s ease,background-color 0.15s ease,color 0.15s ease,border-color 0.15s ease;}",
        // The glass button alone fills with the accent under the pointer, as
        // Play already is (user's call, 2026-10-14).
        ".glacier-spotlight .gs-more:hover,.glacier-spotlight .gs-more:focus-visible{background-color:var(--glacier-accent,#5ecbec);border-color:var(--glacier-accent,#5ecbec);color:var(--glacier-void,#060a10);}",
        ".glacier-spotlight .gs-controls{display:flex;gap:16px;align-items:center;}",
        ".glacier-spotlight .gs-controls-absolute{position:absolute;right:56px;bottom:32px;}",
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
        "@media " + NARROW + "{",
        ".glacier-spotlight .gs-content{left:20px;right:20px;bottom:24px;max-width:none;}",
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

    // Lucide's paths and stroke (ADR-0003), so the Spotlight's own icons match
    // the icon stylesheet that replaces Jellyfin's - at the rows' scroll
    // arrows' 24px, so every chevron in the client is the same.
    function chevron(d) {
        return svg(24, { fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" }, "path", { d: d });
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
        previous.appendChild(chevron("m15 18-6-6 6-6"));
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
        next.appendChild(chevron("m9 18 6-6-6-6"));
        next.addEventListener("click", function () { view.go(view.index + 1, true); });

        group.appendChild(previous);
        group.appendChild(dots);
        group.appendChild(next);
        return group;
    }

    function metaLine(display) {
        var meta = element("div", "gs-meta");
        if (typeof display.CommunityRating === "number") {
            meta.appendChild(element("span", "gs-rating", "★ " + display.CommunityRating.toFixed(1)));
        }
        if (display.OfficialRating) {
            meta.appendChild(element("span", "gs-age", display.OfficialRating));
        }

        var facts = [];
        if (display.ProductionYear) {
            facts.push(String(display.ProductionYear));
        }
        // A series' RunTimeTicks is one episode's length; the design's "mins"
        // is a film's, so it is shown for films only.
        if (display.Type === "Movie" && display.RunTimeTicks) {
            facts.push(Math.round(display.RunTimeTicks / TICKS_PER_MINUTE) + "m");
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

    // "S2 · E5 · Title" for the episode Play starts; empty for anything else.
    function episodeLabel(item) {
        var play = item.play;
        if (!play || play.Type !== "Episode") {
            return "";
        }
        var parts = [];
        if (typeof play.ParentIndexNumber === "number") {
            parts.push("S" + play.ParentIndexNumber);
        }
        if (typeof play.IndexNumber === "number") {
            parts.push("E" + play.IndexNumber);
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

    function Spotlight(root) {
        this.root = root;
        this.items = [];
        this.index = 0;
        this.timer = 0;
        this.loadToken = 0;
    }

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
        // Lucide's play, stroked, as the design's badge draws it.
        this.badge.appendChild(svg(12, { fill: "none", stroke: "currentColor", "stroke-width": "2.5", "stroke-linecap": "round", "stroke-linejoin": "round" }, "path", { d: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" }));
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
        // Lucide's play, filled as the design's primary button draws it.
        playButton.appendChild(svg(14, { fill: "currentColor", stroke: "currentColor", "stroke-width": "2", "stroke-linejoin": "round" }, "path", { d: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" }));
        this.playLabel = document.createTextNode(" " + text.play);
        playButton.appendChild(this.playLabel);
        var moreButton = element("button", "gs-button gs-more", text.more);
        moreButton.type = "button";

        var self = this;
        playButton.addEventListener("click", function () { play(client, self.items[self.index]); });
        moreButton.addEventListener("click", function () { showDetails(client, self.items[self.index]); });
        actions.appendChild(playButton);
        actions.appendChild(moreButton);

        content.appendChild(this.badge);
        content.appendChild(heading);
        content.appendChild(this.metaSlot);
        content.appendChild(this.progress);
        content.appendChild(this.overview);
        content.appendChild(actions);
        content.appendChild(controls("gs-controls-inline", this));
        root.appendChild(content);
        root.appendChild(controls("gs-controls-absolute", this));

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

        this.backdrop.style.backgroundImage = "url(\"" + backdropUrl(this.client, display) + "\")";
        this.title.textContent = display.Name || "";
        this.episode.textContent = episodeLabel(item);
        this.episode.hidden = !this.episode.textContent;

        var resume = resumeState(item);
        this.badge.hidden = !resume;
        this.progress.hidden = !resume;
        this.playLabel.nodeValue = " " + (resume ? text.resume : text.play);
        if (resume) {
            this.progressFill.style.width = resume.percent.toFixed(1) + "%";
            this.progressText.textContent = text.left.replace("{0}", String(resume.remaining));
        }
        var meta = metaLine(display);
        this.metaSlot.replaceWith(meta);
        this.metaSlot = meta;
        this.overview.textContent = display.Overview || "";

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
    window.addEventListener("resize", schedule);
    schedule();
})();
