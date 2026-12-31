const GlacierPluginId = "9d4d7112-2a50-4edb-b19d-8c1476bfc9c9";

// Relative to /web/, where jellyfin-web serves plugin pages; the name must
// match Plugin.ConfigStringsName.
const StringsUrl = "configurationpage?name=glacierConfigStrings";

const Checkboxes = [
    "Enabled",
    "KeepJellyfinLogo",
    "DashboardTheme",
    "SpotlightEnabled",
    "SpotlightIncludeMovies",
    "SpotlightIncludeSeries",
    "SpotlightHideWatched"
];
const Selects = ["Accent"];
const Texts = ["LoginBackdropUrl"];
const Numbers = ["SpotlightMaxItems", "SpotlightIntervalSeconds", "SpotlightReleaseDays"];

let stringTables = null;

function loadStrings() {
    if (!stringTables) {
        // A missing table leaves the page in English, never broken.
        stringTables = fetch(StringsUrl)
            .then(function (response) { return response.ok ? response.json() : null; })
            .catch(function () { return null; });
    }
    return stringTables;
}

// Resolved on every show, not at load: <html lang> may not be set yet when
// the module is first imported (ADR-0002).
function localise(view, tables) {
    if (!tables) {
        return;
    }
    const lang = (document.documentElement.lang || "").toLowerCase().split("-")[0];
    const table = tables[lang] || tables.en;
    view.querySelectorAll("[data-i18n]").forEach(function (element) {
        let text = table[element.getAttribute("data-i18n")];
        if (text === undefined) {
            return;
        }
        const defaultOf = element.getAttribute("data-default-of");
        if (defaultOf) {
            text = text.replace("{default}", view.querySelector("#" + defaultOf).getAttribute("data-default"));
        }
        element.textContent = text;
    });
}

// Start of CssBlockMerger's begin marker, without the tail that may change.
const BlockMarker = "/* >>> Glacier Theme";

// glacier-dashboard.js's sheet: it holds only the Glacier block, never the
// whole field, so it is told about a save instead of being rewritten.
const DashboardStyleId = "glacier-dashboard-css";
const DashboardChangedEvent = "glacier-branding-changed";

// How long after a save the rendered branding CSS is corrected: react-query's
// 60 s staleTime in jellyfin-web 12.0 (utils/query/queryClient.ts) plus margin.
const StaleCacheMs = 90 * 1000;

let pendingCss = null;
let pendingUntil = 0;
let pendingObserver = null;

function applyPendingCss() {
    if (Date.now() > pendingUntil) {
        pendingObserver.disconnect();
        pendingObserver = null;
        pendingCss = null;
        return;
    }
    document.querySelectorAll("style").forEach(function (style) {
        if (style.id !== DashboardStyleId && style.textContent.indexOf(BlockMarker) >= 0 && style.textContent !== pendingCss) {
            style.textContent = pendingCss;
        }
    });
}

// jellyfin-web renders BrandingOptions.CustomCss from a react-query cache that
// stays fresh for 60 s, and only in the home/library layouts - the dashboard,
// where this page lives, renders none. So a saved accent showed up only a
// minute or more later, once that cache refreshed. The server has rewritten
// the field by the time the save returns; for the cache's lifetime every
// Glacier <style> React mounts gets the new text. React leaves it alone while
// its cached string is unchanged, and writes the same text once it refreshes.
// Only a <style> already holding the Glacier block is touched: with the theme
// previously off there is none, and a sheet of our own would double it later.
// This page itself is on the dashboard, where glacier-dashboard.js draws the
// block (ADR-0006); it gets the new field and the saved switch as an event.
// Best effort - a failure only leaves the client's own delay.
function refreshBrandingCss(config) {
    return ApiClient.getJSON(ApiClient.getUrl("Branding/Configuration")).then(function (branding) {
        pendingCss = (branding && branding.CustomCss) || "";
        document.dispatchEvent(new CustomEvent(DashboardChangedEvent, {
            detail: { css: pendingCss, dashboard: config.Enabled && config.DashboardTheme }
        }));
        pendingUntil = Date.now() + StaleCacheMs;
        if (!pendingObserver) {
            pendingObserver = new MutationObserver(applyPendingCss);
            pendingObserver.observe(document.documentElement, { childList: true, subtree: true });
        }
        applyPendingCss();
    }).catch(function (error) {
        console.warn("Glacier: could not refresh the branding CSS.", error);
    });
}

function sourceBoxes(view) {
    return Array.prototype.slice.call(view.querySelectorAll("input[data-source]"));
}

export default function (view) {
    function loadConfig() {
        Dashboard.showLoadingMsg();
        Promise.all([loadStrings(), ApiClient.getPluginConfiguration(GlacierPluginId)]).then(function (results) {
            const config = results[1];
            localise(view, results[0]);
            Checkboxes.forEach(function (key) { view.querySelector("#" + key).checked = config[key]; });
            Selects.forEach(function (key) {
                const select = view.querySelector("#" + key);
                select.value = config[key];
                // A stored value this build no longer offers (the retired
                // accent "none") selects nothing and would save "". Show the
                // first option instead - the catalog default the server
                // falls back to anyway - so saving once repairs the config.
                if (select.value !== config[key]) {
                    select.selectedIndex = 0;
                }
            });
            Texts.forEach(function (key) { view.querySelector("#" + key).value = config[key] || ""; });
            Numbers.forEach(function (key) { view.querySelector("#" + key).value = config[key]; });

            const selected = (config.SpotlightSources || "").split(",").map(function (id) { return id.trim(); });
            sourceBoxes(view).forEach(function (box) {
                box.checked = selected.indexOf(box.getAttribute("data-source")) >= 0;
            });
            Dashboard.hideLoadingMsg();
        });
    }

    view.querySelector("#GlacierConfigForm").addEventListener("submit", function (e) {
        e.preventDefault();
        Dashboard.showLoadingMsg();
        ApiClient.getPluginConfiguration(GlacierPluginId).then(function (config) {
            Checkboxes.forEach(function (key) { config[key] = view.querySelector("#" + key).checked; });
            Selects.forEach(function (key) { config[key] = view.querySelector("#" + key).value; });
            Texts.forEach(function (key) { config[key] = view.querySelector("#" + key).value.trim(); });
            // An empty field means "the default"; out-of-range numbers are
            // clamped by the server (SpotlightSettings).
            Numbers.forEach(function (key) {
                const input = view.querySelector("#" + key);
                const value = parseInt(input.value, 10);
                config[key] = isNaN(value) ? parseInt(input.getAttribute("data-default"), 10) : value;
            });
            config.SpotlightSources = sourceBoxes(view)
                .filter(function (box) { return box.checked; })
                .map(function (box) { return box.getAttribute("data-source"); })
                .join(",");
            ApiClient.updatePluginConfiguration(GlacierPluginId, config).then(function (result) {
                Dashboard.processPluginConfigurationUpdateResult(result);
                refreshBrandingCss(config);
            });
        });
        return false;
    });

    view.addEventListener("viewshow", loadConfig);

    // The page's inline script imports this module asynchronously, so the
    // first viewshow has usually fired already by the time this runs.
    if (!view.classList.contains("hide")) {
        loadConfig();
    }
}
