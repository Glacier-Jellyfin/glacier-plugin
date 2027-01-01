/*
 * Glacier on the admin dashboard (ADR-0006).
 *
 * jellyfin-web 12 renders BrandingOptions.CustomCss only in the home and
 * library layouts (components/CustomCss.tsx, mounted by their AppLayout); the
 * dashboard app - every #/dashboard route, the metadata manager (#/metadata)
 * and plugin pages (#/configurationpage), DASHBOARD_APP_PATHS in
 * apps/dashboard/routes/routes.tsx - renders none, on purpose: a broken theme
 * must not lock an admin out of the page that would fix it.
 *
 * This script mounts Glacier's own block of that field there, and nothing
 * else of it: the admin's own CSS and other plugins' blocks stay out, as
 * Jellyfin intends. It reads the field from Jellyfin's own anonymous
 * /Branding/Css, so the dashboard always shows exactly what the rest of the
 * client shows - accent and options included - and the sheet is appended to
 * <body>, after the head's Emotion styles, where CustomCss.tsx would put it.
 * While it is mounted, <html> carries `glacier-dashboard`, which glacier.css
 * uses for the rules that only belong here.
 *
 * It stays out when:
 * - the user turned the server's custom CSS off (the display settings' box,
 *   i.e. chose a theme other than Glacier) - the same local setting
 *   CustomCss.tsx reads;
 * - the address carries `glacier=off` (search or hash query): the escape
 *   hatch for a theme that breaks the dashboard. It holds for this browser
 *   tab (sessionStorage) until an address carries `glacier=on`;
 * - the Glacier config page is saved with the option (or the theme) off -
 *   that page sends `glacier-branding-changed` with the new field.
 *
 * Loaded by the <script data-glacier-dashboard> tag Glacier inserts into
 * index.html (ADR-0001) while the theme and PluginConfiguration.DashboardTheme
 * are on.
 */
(function () {
    "use strict";

    if (window.__glacierDashboard) {
        return;
    }
    window.__glacierDashboard = true;

    // CssBlockMerger.BeginMarker / EndMarker - a test keeps them equal.
    var BEGIN = "/* >>> Glacier Theme (managed by Jellyfin.Plugin.Glacier - do not edit by hand, changes will be overwritten) >>> */";
    var END = "/* <<< Glacier Theme <<< */";

    var STYLE_ID = "glacier-dashboard-css";
    var ROOT_CLASS = "glacier-dashboard";
    var OFF_KEY = "glacier-dashboard:off";
    var CHANGED_EVENT = "glacier-branding-changed";

    // DASHBOARD_APP_PATHS: the routes the dashboard's AppLayout renders.
    var DASHBOARD_ROUTE = /^#\/(dashboard|metadata|configurationpage)(?=[/?]|$)/i;

    // null: not fetched yet; "": the field holds no block (theme off).
    var block = null;
    var fetching = null;
    var switchedOff = false;
    var lastHash = null;

    function readEscapeHatch() {
        var match = /[?&]glacier=(on|off)\b/i.exec(window.location.search + window.location.hash);
        try {
            if (match && match[1].toLowerCase() === "off") {
                window.sessionStorage.setItem(OFF_KEY, "1");
            } else if (match) {
                window.sessionStorage.removeItem(OFF_KEY);
            }
            return window.sessionStorage.getItem(OFF_KEY) === "1";
        } catch (e) {
            // Blocked storage: the address alone decides, for this page.
            return !!match && match[1].toLowerCase() === "off";
        }
    }

    // appSettings key of userSettings.disableCustomCss(): stored locally,
    // per user, as "<userId>-disableCustomCss".
    function userDisabledCustomCss() {
        var client = window.ApiClient;
        var userId = client && typeof client.getCurrentUserId === "function" && client.getCurrentUserId();
        if (!userId) {
            return false;
        }
        try {
            return window.localStorage.getItem(userId + "-disableCustomCss") === "true";
        } catch (e) {
            return false;
        }
    }

    function extractBlock(css) {
        var begin = (css || "").indexOf(BEGIN);
        if (begin < 0) {
            return "";
        }
        var end = css.indexOf(END, begin + BEGIN.length);
        return end < 0 ? "" : css.slice(begin, end + END.length);
    }

    function brandingUrl() {
        var client = window.ApiClient;
        return client && typeof client.getUrl === "function" ? client.getUrl("Branding/Css") : "../Branding/Css";
    }

    function fetchBlock() {
        if (!fetching) {
            fetching = window.fetch(brandingUrl(), { cache: "no-cache", credentials: "same-origin" })
                .then(function (response) {
                    return response.ok ? response.text() : Promise.reject(new Error("HTTP " + response.status));
                })
                .then(function (css) {
                    block = extractBlock(css);
                }, function (error) {
                    // Fail open: the dashboard stays as Jellyfin draws it. The
                    // next entry into the dashboard tries again.
                    console.warn("Glacier: could not load the theme for the dashboard.", error);
                })
                .then(function () {
                    fetching = null;
                    update();
                });
        }
        return fetching;
    }

    function mount(css) {
        var style = document.getElementById(STYLE_ID);
        if (!style) {
            style = document.createElement("style");
            style.id = STYLE_ID;
        }
        if (style.textContent !== css) {
            style.textContent = css;
        }
        // In <body>, as CustomCss.tsx would put it: after every head
        // stylesheet, so a tie goes to the theme. Appended once only - moving
        // a <style> re-parses it, and MUI's portals keep appending after it.
        if (style.parentNode !== document.body) {
            document.body.appendChild(style);
        }
        document.documentElement.classList.add(ROOT_CLASS);
    }

    function unmount() {
        var style = document.getElementById(STYLE_ID);
        if (style) {
            style.remove();
        }
        document.documentElement.classList.remove(ROOT_CLASS);
    }

    function wanted() {
        return !switchedOff
            && DASHBOARD_ROUTE.test(window.location.hash || "")
            && !readEscapeHatch()
            && !userDisabledCustomCss();
    }

    function update() {
        if (!document.body) {
            return;
        }
        if (!wanted()) {
            unmount();
            return;
        }
        if (block === null) {
            fetchBlock();
            return;
        }
        if (block) {
            mount(block);
        } else {
            unmount();
        }
    }

    // Settings forms are one flat list of headings and fields: a React Stack
    // (networking nests a Stack per group) or, on the users' pages, a legacy
    // <form> of containers. glacier.css draws a card per group from these
    // marks - `data-glacier-group` = first | mid | last | only on each member -
    // because wrapping the members would break React, which removes and
    // inserts by their parent. A group opens at an h2 (or at the first field
    // after the page's h1 / an alert) and runs to the next h2; an element that
    // carries its own heading (a Stack, a .verticalSection, a
    // ...AccessContainer) is a card by itself and also gets `data-glacier-self`.
    // The page's h1, alerts, hidden containers and the buttons belong to none.
    // The list itself carries `data-glacier-groups`.
    var GROUP_ATTR = "data-glacier-group";
    var SELF_ATTR = "data-glacier-self";
    var GROUPS_ATTR = "data-glacier-groups";
    var LEGACY_FORMS = ".newUserProfileForm, .editUserProfileForm, .userLibraryAccessForm, "
        + ".userParentalControlForm, .updatePasswordForm, #GlacierConfigForm";

    function isHeading(el) {
        return el && (el.tagName === "H2" || el.classList.contains("MuiTypography-h2"));
    }

    // A wrapper whose children are all hidden (Jellyfin hides the checkbox
    // inside its `.sectioncheckbox`, not the wrapper) would draw an empty
    // segment.
    function hasContent(el) {
        return el.children.length === 0
            || Array.prototype.some.call(el.children, function (child) {
                return child.getClientRects().length > 0;
            });
    }

    function classify(el) {
        var list = el.classList;
        if (el.tagName === "STYLE" || list.contains("hide") || el.getClientRects().length === 0 || !hasContent(el)) {
            return "skip";
        }
        if (el.tagName === "BR" || list.contains("MuiTypography-h1") || list.contains("MuiAlert-root")
            || list.contains("disabledUserBanner")
            || (el.tagName === "BUTTON" && el.type === "submit")
            || el.querySelector(":scope > button.button-submit, :scope > button.button-cancel")) {
            return "none";
        }
        if (isHeading(el)) {
            return "heading";
        }
        if (list.contains("verticalSection") || /AccessContainer/.test(el.className)
            || (list.contains("MuiStack-root") && isHeading(el.firstElementChild))) {
            return "card";
        }
        return "field";
    }

    function setAttr(el, name, value) {
        if (value === null) {
            if (el.hasAttribute(name)) {
                el.removeAttribute(name);
            }
        } else if (el.getAttribute(name) !== value) {
            el.setAttribute(name, value);
        }
    }

    function markList(list) {
        setAttr(list, GROUPS_ATTR, "");
        var group = [];
        function flush() {
            group.forEach(function (el, i) {
                setAttr(el, GROUP_ATTR, group.length === 1 ? "only" : i === 0 ? "first" : i === group.length - 1 ? "last" : "mid");
                setAttr(el, SELF_ATTR, null);
            });
            group = [];
        }
        Array.prototype.forEach.call(list.children, function (el) {
            var kind = classify(el);
            if (kind === "skip") {
                setAttr(el, GROUP_ATTR, null);
                setAttr(el, SELF_ATTR, null);
                return;
            }
            if (kind === "none") {
                flush();
                setAttr(el, GROUP_ATTR, null);
                setAttr(el, SELF_ATTR, null);
            } else if (kind === "card") {
                flush();
                setAttr(el, GROUP_ATTR, "only");
                setAttr(el, SELF_ATTR, "");
            } else {
                if (kind === "heading") {
                    flush();
                }
                group.push(el);
            }
        });
        flush();
    }

    // The save bar floats at the viewport's bottom edge but belongs under the
    // form's column, which sits beside the drawer: glacier.css centres it on
    // this custom property (px), the form's horizontal centre.
    var CENTER_VAR = "--glacier-form-center";

    function markGroups() {
        var root = document.documentElement;
        if (!root.classList.contains(ROOT_CLASS)) {
            return;
        }
        var lists = document.querySelectorAll("main form > .MuiStack-root, main :is(" + LEGACY_FORMS + ")");
        Array.prototype.forEach.call(lists, markList);
        var form = lists.length ? (lists[0].tagName === "FORM" ? lists[0] : lists[0].parentNode) : null;
        var box = form && form.getBoundingClientRect();
        if (box && box.width > 0) {
            var center = Math.round(box.left + box.width / 2) + "px";
            if (root.style.getPropertyValue(CENTER_VAR) !== center) {
                root.style.setProperty(CENTER_VAR, center);
            }
        } else if (root.style.getPropertyValue(CENTER_VAR)) {
            root.style.removeProperty(CENTER_VAR);
        }
    }

    // Material React Table's own strings stay English (jellyfin-web passes it
    // no localization). Only the text node's value is rewritten: React keeps
    // its node, and writes it again only when its own string changes.
    var TABLE_TEXT_DE = [
        [".MuiTableBody-root td > .MuiTypography-root", /^No records to display$/, "Keine Eintr\u00e4ge vorhanden"],
        [".MuiTablePagination-root label", /^Rows per page$/, "Zeilen pro Seite"],
        [".MuiTablePagination-root > .MuiTypography-root", /^([\d.,\s]+-[\d.,\s]+) of ([\d.,\s]+)$/, "$1 von $2"]
    ];

    function localizeTables() {
        var root = document.documentElement;
        if (!root.classList.contains(ROOT_CLASS) || !/^de\b/i.test(root.lang)) {
            return;
        }
        TABLE_TEXT_DE.forEach(function (entry) {
            Array.prototype.forEach.call(document.querySelectorAll("main " + entry[0]), function (el) {
                var node = el.firstChild;
                if (node && node.nodeType === 3 && entry[1].test(node.nodeValue)) {
                    node.nodeValue = node.nodeValue.replace(entry[1], entry[2]);
                }
            });
        });
    }

    function onNavigation() {
        var hash = window.location.hash || "";
        if (hash === lastHash) {
            return;
        }
        var entering = DASHBOARD_ROUTE.test(hash) && !DASHBOARD_ROUTE.test(lastHash || "");
        lastHash = hash;
        if (entering && block !== null) {
            // Coming back from the client: show what was there at once and
            // pick up a change made meanwhile (the accent, the theme off).
            update();
            fetchBlock();
            return;
        }
        update();
    }

    // The config page, after a save: the field as the server now holds it,
    // and whether the dashboard should still be drawn.
    document.addEventListener(CHANGED_EVENT, function (event) {
        var detail = event.detail || {};
        if (detail.dashboard === false) {
            switchedOff = true;
        }
        if (typeof detail.css === "string") {
            block = extractBlock(detail.css);
        }
        update();
    });

    // react-router's hash history navigates by pushState, which fires no
    // event; any navigation re-renders the page, so a changed hash is checked
    // once per frame of DOM activity.
    var scheduled = false;
    function schedule() {
        if (!scheduled) {
            scheduled = true;
            window.requestAnimationFrame(function () {
                scheduled = false;
                onNavigation();
                markGroups();
                localizeTables();
            });
        }
    }

    window.addEventListener("hashchange", schedule);
    window.addEventListener("resize", schedule);
    window.addEventListener("popstate", schedule);
    // Class changes too: a form's containers appear and disappear by `hide`.
    // Text changes too: React rewrites a table's range in place.
    new MutationObserver(schedule).observe(document.documentElement, {
        childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class"]
    });
    schedule();
})();
