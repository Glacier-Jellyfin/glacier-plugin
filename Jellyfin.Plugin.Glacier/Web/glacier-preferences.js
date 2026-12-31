/*
 * Glacier per-user preferences.
 *
 * Three things a single user decides for themselves, on jellyfin-web 12's
 * display settings page (#/mypreferencesdisplay, a React page -
 * apps/modern/routes/user/display):
 *
 * - Glacier as a theme. Glacier is not one of Jellyfin's themes: it is the
 *   server's custom CSS drawn over the "dark" theme. So the theme select
 *   gets a "Glacier" row, and choosing it means "server CSS on, dark
 *   underneath"; choosing any real theme ticks Jellyfin's own "disable the
 *   server's custom CSS" box, and unticking that box chooses Glacier again.
 *   Nothing new is stored - the box is the whole state.
 * - An accent of their own, overriding the server's (PluginConfiguration.
 *   Accent). The accents and their channels travel in this script's tag
 *   (PreferencesScriptTag), so the override is two custom properties at a
 *   higher specificity than the accent file's `html:root`.
 * - Hiding the "Favoriten" pill in the header's navigation.
 *
 * The last two are kept in Jellyfin's own display preferences under their
 * own id ("glacier", client "emby"): per user, on the server, written as
 * that user, and a record jellyfin-web never touches. The last applied
 * values are cached in localStorage so a reload paints the right accent
 * before the server has answered.
 *
 * The page's controls are React's and are only ever driven the way a user
 * would drive them - a click on the checkbox, the value setter plus an
 * `input` event on the select's native input - so React's own form state
 * stays the truth and "Speichern" saves it. The two added controls are
 * clones of the page's own (same classes, so glacier.css styles them
 * alike) and are saved alongside, on the same submit.
 *
 * Loaded by the <script data-glacier-preferences> tag Glacier inserts into
 * index.html (ADR-0001) while the theme is on.
 */
(function () {
    "use strict";

    if (window.__glacierPreferences) {
        return;
    }
    window.__glacierPreferences = true;

    var tag = document.currentScript || document.querySelector("script[data-glacier-preferences]");
    var SERVER_ACCENT = (tag && tag.getAttribute("data-server-accent")) || "";
    var ACCENTS = readAccents(tag && tag.getAttribute("data-accents"));

    // jellyfin-web's FALLBACK_THEME_ID (hooks/useUserTheme) - the theme
    // glacier.css is drawn over.
    var BASE_THEME = "dark";
    var GLACIER_THEME = "glacier";
    var GLACIER_LABEL = "Glacier";

    var PREFS_ID = "glacier";
    var PREFS_CLIENT = "emby";
    var KEY_ACCENT = "glacierAccent";
    var KEY_HIDE_FAVORITES = "glacierHideFavorites";
    var STORAGE_PREFIX = "glacier-preferences:";
    var DEFAULTS = { accent: "", hideFavorites: false };

    // The header's Favourites button (apps/modern: UserViewNav).
    var FAVORITES_HREF = "#/home?tab=1";

    var STRINGS = {
        en: {
            accent: "Glacier accent",
            accentHelp: "Overrides the server's accent colour for you only.",
            serverAccent: "Server default ({name})",
            hideFavorites: "Hide the Favourites pill",
            hideFavoritesHelp: "Removes Favourites from the navigation at the top."
        },
        de: {
            accent: "Glacier-Akzent",
            accentHelp: "Überschreibt die Akzentfarbe des Servers nur für dich.",
            serverAccent: "Server-Vorgabe ({name})",
            hideFavorites: "Favoriten-Pille ausblenden",
            hideFavoritesHelp: "Blendet „Favoriten“ in der Navigation oben aus."
        }
    };

    function language() {
        return (document.documentElement.lang || "").toLowerCase().split("-")[0];
    }

    function strings() {
        return STRINGS[language()] || STRINGS.en;
    }

    function readAccents(json) {
        try {
            var list = JSON.parse(json || "[]");
            return Array.isArray(list) ? list.filter(function (a) {
                return a && typeof a.id === "string" && /^\d{1,3} \d{1,3} \d{1,3}$/.test(a.channel) && /^\d{1,3} \d{1,3} \d{1,3}$/.test(a.deep);
            }) : [];
        } catch (e) {
            return [];
        }
    }

    function findAccent(id) {
        for (var i = 0; i < ACCENTS.length; i++) {
            if (ACCENTS[i].id === id) {
                return ACCENTS[i];
            }
        }
        return null;
    }

    function accentName(accent) {
        var names = accent.name || {};
        return names[language()] || names.en || accent.id;
    }

    // ---- Applying a user's choices --------------------------------------

    var CSS = [
        "html.glacier-hide-favorites .MuiAppBar-root a[href=\"" + FAVORITES_HREF + "\"]{display:none!important;}",
        ".glacier-accent-menu{position:fixed;z-index:1400;display:none;box-sizing:border-box;max-height:280px;overflow-y:auto;margin:0;}",
        ".glacier-accent-menu.glacier-open{display:block;animation:glacier-popup-in 0.15s ease-out;}",
        "@keyframes glacier-popup-in{from{opacity:0;transform:scale(0.75,0.5625);}}",
        "@media (prefers-reduced-motion:reduce){.glacier-accent-menu.glacier-open{animation:none;}}",
        ".glacier-accent-menu > .MuiMenu-list{margin:0;list-style:none;outline:none;}",
        // What MUI's own MenuItem brings along in its runtime class.
        ".glacier-accent-menu .MuiMenuItem-root{display:flex;align-items:center;cursor:pointer;white-space:nowrap;user-select:none;line-height:1.5;letter-spacing:0.00938em;}",
        ".glacier-menu-row:focus{outline:none;}",
        ".glacier-menu-row:is(:hover,:focus-visible){background-color:var(--glacier-accent,#7dc7d9);color:var(--glacier-void,#0a1420);}",
        // While Glacier is the theme, the real row Jellyfin marks as chosen
        // ("Dark") is not - and MUI re-adds its class on every focus change.
        ".MuiMenu-list:has(> .glacier-theme-option[aria-selected=\"true\"]) > .Mui-selected:not(.glacier-theme-option){background-color:transparent;}",
        ".MuiMenu-list:has(> .glacier-theme-option[aria-selected=\"true\"]) > .Mui-selected:not(.glacier-theme-option)::after{display:none;}"
    ].join("");

    function ensureStyle() {
        if (document.getElementById("glacier-preferences-style")) {
            return;
        }
        var style = document.createElement("style");
        style.id = "glacier-preferences-style";
        style.textContent = CSS;
        (document.head || document.documentElement).appendChild(style);
    }

    function applyPreferences(prefs) {
        ensureStyle();

        var accent = findAccent(prefs.accent);
        var css = accent && accent.id !== SERVER_ACCENT
            // Specificity (0,2,1) beats the accent file's html:root (0,1,1)
            // wherever React mounts the custom CSS.
            ? "html:root:root{--glacier-accent-channel:" + accent.channel + ";--glacier-accent-deep-channel:" + accent.deep + ";}"
            : "";
        var style = document.getElementById("glacier-preferences-accent");
        if (!style) {
            style = document.createElement("style");
            style.id = "glacier-preferences-accent";
            (document.head || document.documentElement).appendChild(style);
        }
        if (style.textContent !== css) {
            style.textContent = css;
        }

        document.documentElement.classList.toggle("glacier-hide-favorites", prefs.hideFavorites);
    }

    function fromCustomPrefs(customPrefs) {
        var prefs = customPrefs || {};
        return {
            accent: findAccent(prefs[KEY_ACCENT]) ? prefs[KEY_ACCENT] : "",
            hideFavorites: prefs[KEY_HIDE_FAVORITES] === "true"
        };
    }

    function readCache(userId) {
        try {
            var cached = JSON.parse(window.localStorage.getItem(STORAGE_PREFIX + userId) || "null");
            return cached ? { accent: findAccent(cached.accent) ? cached.accent : "", hideFavorites: cached.hideFavorites === true } : null;
        } catch (e) {
            return null;
        }
    }

    function writeCache(userId, prefs) {
        try {
            window.localStorage.setItem(STORAGE_PREFIX + userId, JSON.stringify(prefs));
            window.localStorage.setItem(STORAGE_PREFIX + "last", userId);
        } catch (e) {
            // Private mode or blocked storage: the server copy still applies,
            // only a little later on the next load.
        }
    }

    function lastUserId() {
        try {
            return window.localStorage.getItem(STORAGE_PREFIX + "last");
        } catch (e) {
            return null;
        }
    }

    function currentUserId() {
        var client = window.ApiClient;
        return (client && typeof client.getCurrentUserId === "function" && client.getCurrentUserId()) || null;
    }

    function loadPreferences(userId) {
        return window.ApiClient.getDisplayPreferences(PREFS_ID, userId, PREFS_CLIENT).then(function (dto) {
            return fromCustomPrefs(dto && dto.CustomPrefs);
        });
    }

    // Read-modify-write of the whole record: Jellyfin's update resets every
    // field the request leaves out.
    function savePreferences(userId, prefs) {
        var client = window.ApiClient;
        return client.getDisplayPreferences(PREFS_ID, userId, PREFS_CLIENT).then(function (dto) {
            dto.CustomPrefs = dto.CustomPrefs || {};
            dto.CustomPrefs[KEY_ACCENT] = prefs.accent;
            dto.CustomPrefs[KEY_HIDE_FAVORITES] = prefs.hideFavorites ? "true" : "false";
            return client.updateDisplayPreferences(PREFS_ID, dto, userId, PREFS_CLIENT);
        });
    }

    // The user whose choices are on screen; the last one seen until a
    // session says otherwise, so a reload keeps their accent from the start.
    var appliedFor = lastUserId();
    applyPreferences((appliedFor && readCache(appliedFor)) || DEFAULTS);

    function syncUser() {
        var userId = currentUserId();
        if (!userId) {
            // Signed out: the login screen belongs to the server, not to
            // whoever used this browser last.
            if (appliedFor && window.ApiClient && /^#\/(login|forgotpassword|selectserver)/i.test(window.location.hash || "")) {
                appliedFor = null;
                applyPreferences(DEFAULTS);
            }
            return;
        }
        if (userId === appliedFor) {
            return;
        }
        appliedFor = userId;
        applyPreferences(readCache(userId) || DEFAULTS);
        loadPreferences(userId).then(function (prefs) {
            writeCache(userId, prefs);
            if (appliedFor === userId) {
                applyPreferences(prefs);
            }
        }, function () {
            // Keep what is cached; the next sign-in tries again.
        });
    }

    // ---- The display settings page --------------------------------------

    function setNativeValue(input, value) {
        // The prototype's setter bypasses React's value tracker, so the event
        // below reads as a change - the path MUI's Select takes for autofill.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
    }

    // After React has rendered the update the current event caused, so the
    // next change starts from fresh form values (the page's field handler
    // spreads the values of the render it was created in).
    function afterRender(fn) {
        window.setTimeout(fn, 30);
    }

    function userIdOfPage() {
        var match = /[?&]userId=([0-9a-fA-F-]+)/.exec(window.location.hash || "");
        return match ? match[1] : currentUserId();
    }

    function isGlacier(ctx) {
        return !ctx.cssBox.checked;
    }

    function syncThemeLabel(ctx) {
        if (!ctx.combo) {
            return;
        }
        var text = ctx.combo.textContent;
        if (text !== GLACIER_LABEL) {
            ctx.realLabel = text;
        }
        var wanted = isGlacier(ctx) ? GLACIER_LABEL : ctx.realLabel;
        if (wanted !== null && text !== wanted) {
            ctx.combo.textContent = wanted;
        }
    }

    function syncVisibility(ctx) {
        // An accent only means something while Glacier is the theme.
        ctx.accent.control.style.display = isGlacier(ctx) ? "" : "none";
    }

    function chooseBaseTheme(ctx) {
        if (ctx.themeInput && ctx.themeInput.isConnected && ctx.themeInput.value !== BASE_THEME) {
            setNativeValue(ctx.themeInput, BASE_THEME);
        }
    }

    function closeMuiMenu(list) {
        list.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    }

    function chooseGlacier(ctx, list) {
        closeMuiMenu(list);
        if (ctx.cssBox.checked) {
            // Unticking runs the box's own change handler below, which
            // chooses the base theme.
            ctx.cssBox.click();
        } else {
            afterRender(function () { chooseBaseTheme(ctx); });
        }
    }

    function themeList() {
        return document.querySelector("ul[role=\"listbox\"][aria-labelledby=\"display-settings-theme-label\"]");
    }

    function enhanceThemeMenu(ctx) {
        var list = themeList();
        if (!list || list.querySelector(".glacier-theme-option")) {
            return;
        }
        var template = list.querySelector("li[role=\"option\"]");
        if (!template) {
            return;
        }

        var row = template.cloneNode(false);
        row.classList.remove("Mui-selected", "Mui-focusVisible");
        row.classList.add("glacier-theme-option", "glacier-menu-row");
        row.setAttribute("data-value", GLACIER_THEME);
        row.textContent = GLACIER_LABEL;
        row.tabIndex = -1;
        list.insertBefore(row, list.firstChild);

        var chosen = isGlacier(ctx);
        row.setAttribute("aria-selected", chosen ? "true" : "false");
        if (chosen) {
            row.classList.add("Mui-selected");
            row.tabIndex = 0;
            Array.prototype.forEach.call(list.querySelectorAll("li[aria-selected=\"true\"]:not(.glacier-theme-option)"), function (other) {
                other.setAttribute("aria-selected", "false");
                other.tabIndex = -1;
            });
            row.focus();
        }

        row.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();
            chooseGlacier(ctx, list);
        });
        row.addEventListener("keydown", function (event) {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.stopPropagation();
                chooseGlacier(ctx, list);
            }
        });
    }

    // A real theme picked from the menu, by pointer or keyboard, leaves
    // Glacier - even the base theme itself, which MUI does not report as a
    // change because the value stays the same.
    function leaveGlacierFrom(target) {
        var row = target && target.closest && target.closest("li[role=\"option\"]:not(.glacier-theme-option)");
        var ctx = currentContext();
        if (!row || !ctx || row.parentNode !== themeList()) {
            return;
        }
        afterRender(function () {
            if (ctx.cssBox.isConnected && !ctx.cssBox.checked) {
                ctx.cssBox.click();
            }
        });
    }

    document.addEventListener("click", function (event) { leaveGlacierFrom(event.target); }, true);
    document.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
            leaveGlacierFrom(event.target);
        }
    }, true);

    // ---- The two added controls -----------------------------------------

    var CHECKED_PATH = "M19 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.11 0 2-.9 2-2V5c0-1.1-.89-2-2-2m-9 14-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8z";
    var UNCHECKED_PATH = "M19 5v14H5V5zm0-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2";

    function setHelper(control, source, id, text) {
        Array.prototype.forEach.call(control.querySelectorAll(".MuiFormHelperText-root"), function (helper) {
            helper.remove();
        });
        var helper = source ? source.cloneNode(false) : document.createElement("p");
        helper.id = id;
        helper.textContent = text;
        control.appendChild(helper);
        return helper;
    }

    function cloneSelectControl(source, helperSource, id, label, help) {
        var control = source.cloneNode(true);
        control.classList.add("glacier-preferences-control");

        var labelEl = control.querySelector(".MuiInputLabel-root");
        if (labelEl) {
            labelEl.id = id + "-label";
            labelEl.textContent = label;
            labelEl.classList.remove("Mui-focused");
            labelEl.removeAttribute("for");
        }
        var root = control.querySelector(".MuiInputBase-root");
        if (root) {
            root.classList.remove("Mui-focused");
        }
        var icon = control.querySelector(".MuiSelect-icon");
        if (icon) {
            icon.classList.remove("MuiSelect-iconOpen");
        }
        var input = control.querySelector("input");
        if (input) {
            input.name = id;
            input.value = "";
        }
        var combo = control.querySelector("[role=\"combobox\"]");
        combo.id = id;
        combo.setAttribute("aria-labelledby", (labelEl ? labelEl.id + " " : "") + id);
        combo.setAttribute("aria-expanded", "false");
        combo.removeAttribute("aria-controls");
        var helper = setHelper(control, helperSource, id + "-description", help);
        combo.setAttribute("aria-describedby", helper.id);

        return { control: control, root: root || combo, combo: combo, icon: icon, label: labelEl };
    }

    function cloneCheckboxControl(source, id, label, help) {
        var control = source.cloneNode(true);
        control.classList.add("glacier-preferences-control");

        var input = control.querySelector("input[type=\"checkbox\"]");
        input.name = id;
        input.id = id;
        input.removeAttribute("checked");
        input.checked = false;
        var box = control.querySelector(".MuiCheckbox-root");
        box.classList.remove("Mui-checked", "Mui-focusVisible");
        var text = control.querySelector(".MuiFormControlLabel-label");
        text.textContent = label;
        var helper = control.querySelector(".MuiFormHelperText-root");
        if (helper) {
            helper.id = id + "-description";
            helper.textContent = help;
        }
        var labelEl = control.querySelector(".MuiFormControlLabel-root");
        if (labelEl && helper) {
            labelEl.setAttribute("aria-describedby", helper.id);
        }

        var path = box.querySelector("svg path");
        function sync() {
            box.classList.toggle("Mui-checked", input.checked);
            // MUI swaps the glyph in React; glacier.css hides it, but without
            // the theme (the server CSS switched off) it is what shows.
            if (path) {
                path.setAttribute("d", input.checked ? CHECKED_PATH : UNCHECKED_PATH);
            }
        }
        input.addEventListener("change", sync);
        input.addEventListener("focus", function () { box.classList.add("Mui-focusVisible"); });
        input.addEventListener("blur", function () { box.classList.remove("Mui-focusVisible"); });

        return { control: control, input: input, sync: sync };
    }

    function accentOptions() {
        var server = findAccent(SERVER_ACCENT);
        var options = [{
            value: "",
            label: strings().serverAccent.replace("{name}", server ? accentName(server) : SERVER_ACCENT)
        }];
        ACCENTS.forEach(function (accent) {
            options.push({ value: accent.id, label: accentName(accent) });
        });
        return options;
    }

    function buildAccentMenu(ctx) {
        var accent = ctx.accent;
        var paper = document.createElement("div");
        paper.className = "MuiPaper-root MuiPaper-rounded MuiPopover-paper MuiMenu-paper glacier-accent-menu";
        var list = document.createElement("ul");
        list.className = "MuiList-root MuiMenu-list";
        list.setAttribute("role", "listbox");
        list.id = "glacierAccent-listbox";
        if (accent.label) {
            list.setAttribute("aria-labelledby", accent.label.id);
        }
        accentOptions().forEach(function (option) {
            var row = document.createElement("li");
            row.className = "MuiButtonBase-root MuiMenuItem-root MuiMenuItem-gutters glacier-menu-row";
            row.setAttribute("role", "option");
            row.setAttribute("data-value", option.value);
            row.tabIndex = -1;
            row.textContent = option.label;
            row.addEventListener("click", function () {
                setAccentValue(ctx, option.value);
                closeAccentMenu(ctx, true);
            });
            list.appendChild(row);
        });
        list.addEventListener("keydown", function (event) {
            var rows = Array.prototype.slice.call(list.children);
            var index = rows.indexOf(document.activeElement);
            var next = null;
            if (event.key === "ArrowDown") {
                next = rows[Math.min(rows.length - 1, index + 1)];
            } else if (event.key === "ArrowUp") {
                next = rows[Math.max(0, index - 1)];
            } else if (event.key === "Home" || event.key === "PageUp") {
                next = rows[0];
            } else if (event.key === "End" || event.key === "PageDown") {
                next = rows[rows.length - 1];
            } else if ((event.key === "Enter" || event.key === " ") && index >= 0) {
                event.preventDefault();
                rows[index].click();
                return;
            } else if (event.key === "Escape" || event.key === "Tab") {
                event.preventDefault();
                closeAccentMenu(ctx, true);
                return;
            } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
                next = typeAheadRow(list, rows, index, event.key);
            }
            if (next) {
                event.preventDefault();
                next.focus();
            }
        });
        paper.appendChild(list);
        return paper;
    }

    /* Type-ahead as in every other select's menu (glacier-selects.js):
       letters within 700 ms form one search from the start of a row's
       text, a repeated single letter cycles through its rows. */
    function typeAheadRow(list, rows, index, key) {
        var now = Date.now();
        list.glacierTyped = now - (list.glacierTypedAt || 0) > 700 ? key : list.glacierTyped + key;
        list.glacierTypedAt = now;
        var needle = list.glacierTyped.toLocaleLowerCase();
        var cycling = needle.split("").every(function (c) { return c === needle[0]; });
        if (cycling) {
            needle = needle[0];
        }
        var start = index < 0 ? 0 : index + (cycling ? 1 : 0);
        for (var i = 0; i < rows.length; i++) {
            var row = rows[(start + i) % rows.length];
            if (row.textContent.trim().toLocaleLowerCase().indexOf(needle) === 0) {
                return row;
            }
        }
        return null;
    }

    // Without glacier-selects.js (it always loads with this script, but a
    // cached tab may hold an older one), the menu places itself.
    function placeAccentMenu(ctx) {
        var menu = ctx.accent.menu;
        var rect = ctx.accent.root.getBoundingClientRect();
        menu.style.left = rect.left + "px";
        menu.style.width = rect.width + "px";
        var below = window.innerHeight - rect.bottom - 14;
        if (below < Math.min(menu.scrollHeight, 280) && rect.top > below) {
            menu.style.top = "";
            menu.style.bottom = (window.innerHeight - rect.top + 6) + "px";
        } else {
            menu.style.bottom = "";
            menu.style.top = (rect.bottom + 6) + "px";
        }
    }

    function openAccentMenu(ctx) {
        var accent = ctx.accent;
        if (!accent.menu) {
            accent.menu = buildAccentMenu(ctx);
        }
        document.body.appendChild(accent.menu);
        Array.prototype.forEach.call(accent.menu.querySelectorAll("li"), function (row) {
            var chosen = row.getAttribute("data-value") === accent.value;
            row.classList.toggle("Mui-selected", chosen);
            row.setAttribute("aria-selected", chosen ? "true" : "false");
        });
        accent.menu.classList.add("glacier-open");
        // The placement and outside press of every other select popup.
        if (window.GlacierPopups) {
            window.GlacierPopups.open(accent.menu, accent.root, {
                matchWidth: true,
                maxHeight: 280,
                owner: accent.root,
                onOutside: function () { closeAccentMenu(ctx, false); }
            });
        } else {
            placeAccentMenu(ctx);
        }
        accent.combo.setAttribute("aria-expanded", "true");
        accent.combo.setAttribute("aria-controls", "glacierAccent-listbox");
        if (accent.icon) {
            accent.icon.classList.add("MuiSelect-iconOpen");
        }
        if (accent.root) {
            accent.root.classList.add("Mui-focused");
        }
        (accent.menu.querySelector("li.Mui-selected") || accent.menu.querySelector("li")).focus();
    }

    function closeAccentMenu(ctx, refocus) {
        var accent = ctx.accent;
        if (!accent.menu || !accent.menu.classList.contains("glacier-open")) {
            return;
        }
        accent.menu.classList.remove("glacier-open");
        if (window.GlacierPopups) {
            window.GlacierPopups.close(accent.menu);
        }
        accent.menu.remove();
        accent.combo.setAttribute("aria-expanded", "false");
        accent.combo.removeAttribute("aria-controls");
        if (accent.icon) {
            accent.icon.classList.remove("MuiSelect-iconOpen");
        }
        if (accent.root) {
            accent.root.classList.remove("Mui-focused");
        }
        if (refocus) {
            accent.combo.focus();
        }
    }

    function setAccentValue(ctx, value) {
        var accent = ctx.accent;
        accent.value = findAccent(value) ? value : "";
        var options = accentOptions();
        for (var i = 0; i < options.length; i++) {
            if (options[i].value === accent.value) {
                accent.combo.textContent = options[i].label;
            }
        }
    }

    function wireAccentControl(ctx) {
        var accent = ctx.accent;
        accent.combo.addEventListener("click", function () {
            if (accent.menu && accent.menu.classList.contains("glacier-open")) {
                closeAccentMenu(ctx, true);
            } else {
                openAccentMenu(ctx);
            }
        });
        accent.combo.addEventListener("keydown", function (event) {
            if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                openAccentMenu(ctx);
            }
        });
    }

    document.addEventListener("click", function (event) {
        var ctx = currentContext();
        if (!ctx || !ctx.accent.menu || !ctx.accent.menu.classList.contains("glacier-open")) {
            return;
        }
        var path = event.composedPath();
        if (path.indexOf(ctx.accent.menu) === -1 && path.indexOf(ctx.accent.root) === -1) {
            closeAccentMenu(ctx, false);
        }
    }, true);

    function reflowAccentMenu() {
        var ctx = currentContext();
        if (ctx && ctx.accent.menu && ctx.accent.menu.classList.contains("glacier-open")) {
            placeAccentMenu(ctx);
        }
    }
    window.addEventListener("scroll", reflowAccentMenu, true);
    window.addEventListener("resize", reflowAccentMenu);

    // ---- Wiring the page ------------------------------------------------

    var context = null;

    function currentContext() {
        return context && context.page.isConnected ? context : null;
    }

    function placeControls(ctx) {
        var anchor = ctx.cssBox.closest(".MuiFormControl-root");
        if (!anchor || !anchor.parentNode) {
            return;
        }
        anchor.parentNode.insertBefore(ctx.accent.control, anchor.nextSibling);
        anchor.parentNode.insertBefore(ctx.favorites.control, ctx.accent.control.nextSibling);
    }

    function setupDisplayPage(page, themeInput, cssBox) {
        var s = strings();
        var cssControl = cssBox.closest(".MuiFormControl-root");
        // Any of the page's selects will do as a model; the theme select
        // exists only when the server lists themes.
        var selectInput = themeInput || page.querySelector(".MuiSelect-nativeInput");
        var selectSource = selectInput && selectInput.closest(".MuiFormControl-root");
        if (!cssControl || !selectSource) {
            return null;
        }

        var ctx = {
            page: page,
            userId: userIdOfPage(),
            themeInput: themeInput,
            combo: themeInput ? themeInput.parentNode.querySelector("[role=\"combobox\"]") : null,
            cssBox: cssBox,
            realLabel: null,
            accent: cloneSelectControl(selectSource, cssControl.querySelector(".MuiFormHelperText-root"), "glacierAccent", s.accent, s.accentHelp),
            favorites: cloneCheckboxControl(cssControl, "glacierHideFavorites", s.hideFavorites, s.hideFavoritesHelp)
        };
        ctx.accent.value = "";
        setAccentValue(ctx, "");
        wireAccentControl(ctx);
        placeControls(ctx);

        if (ctx.combo) {
            new MutationObserver(function () { syncThemeLabel(ctx); }).observe(ctx.combo, {
                childList: true,
                characterData: true,
                subtree: true
            });
        }

        cssBox.addEventListener("change", function () {
            syncThemeLabel(ctx);
            syncVisibility(ctx);
            if (!cssBox.checked) {
                afterRender(function () { chooseBaseTheme(ctx); });
            }
        });

        // Glacier shown while an old choice (say "light") still sits under
        // it would save that theme beneath the server CSS.
        if (isGlacier(ctx)) {
            afterRender(function () { chooseBaseTheme(ctx); });
        }

        var form = cssBox.closest("form");
        if (form) {
            form.addEventListener("submit", function () {
                var prefs = { accent: ctx.accent.value, hideFavorites: ctx.favorites.input.checked };
                savePreferences(ctx.userId, prefs).then(function () {
                    if (ctx.userId === currentUserId()) {
                        writeCache(ctx.userId, prefs);
                        applyPreferences(prefs);
                    }
                }, function (error) {
                    console.warn("Glacier: could not save the display preferences", error);
                });
            });
        }

        if (ctx.userId && window.ApiClient) {
            loadPreferences(ctx.userId).then(function (prefs) {
                setAccentValue(ctx, prefs.accent);
                ctx.favorites.input.checked = prefs.hideFavorites;
                ctx.favorites.sync();
            }, function () {
                // Leave the defaults showing; a save still writes the record.
            });
        }

        return ctx;
    }

    function enhanceDisplayPage() {
        var page = document.getElementById("displayPreferencesPage");
        var cssBox = page && page.querySelector("input[type=\"checkbox\"][name=\"disableCustomCss\"]");
        if (!cssBox) {
            if (context && !context.page.isConnected) {
                closeAccentMenu(context, false);
                context = null;
            }
            return;
        }

        var themeInput = page.querySelector("input.MuiSelect-nativeInput[name=\"theme\"]");
        if (!context || context.page !== page || context.cssBox !== cssBox || context.themeInput !== themeInput) {
            if (context) {
                closeAccentMenu(context, false);
            }
            context = setupDisplayPage(page, themeInput, cssBox);
            if (!context) {
                return;
            }
        }

        if (!context.accent.control.isConnected || !context.favorites.control.isConnected) {
            placeControls(context);
        }
        syncThemeLabel(context);
        syncVisibility(context);
        enhanceThemeMenu(context);
    }

    // ---- Scheduling -----------------------------------------------------

    var scheduled = false;
    function schedule() {
        if (!scheduled) {
            scheduled = true;
            window.requestAnimationFrame(function () {
                scheduled = false;
                syncUser();
                enhanceDisplayPage();
            });
        }
    }

    new MutationObserver(schedule).observe(document.documentElement, {
        childList: true,
        subtree: true
    });
    window.addEventListener("hashchange", schedule);
    schedule();
})();
