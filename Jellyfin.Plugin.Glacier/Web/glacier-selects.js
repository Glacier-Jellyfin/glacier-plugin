/*
 * Glacier form-element replacement - the "Formularelemente" design's glass
 * controls in place of four native ones: the select's dropdown, the colour
 * picker's bare swatch, the number field's invisible browser spinner, and
 * the date field's native calendar popup.
 *
 * Loaded by the <script data-glacier-selects> tag Glacier inserts into
 * index.html (ADR-0001), unconditionally document-wide: unlike the
 * Spotlight, which only ever mounts on the home screen, this has to reach
 * every settings page and dialog (the metadata editor included). All four
 * looks are transcribed from the reference prototype's "Formularelemente"
 * overview ("Jellyfin Theme Abyss Glacier", Claude Design c31f9989,
 * Glacier Inputs.dc.html): a trigger box the shape of a text field with a
 * glass menu for the select; a preview swatch plus an uppercase hex readout
 * for the colour picker; a two-button vertical stepper for the number
 * field; a trigger plus a floating month/day (and year) grid for the date
 * field. Kept in one file/one marker rather than four injected scripts -
 * same feature family, injected whenever the theme is on.
 *
 * MUI's own Select, which React owns, is not replaced: its menu opens in the
 * same place and closes the same way as the select's (`placeMuiMenu`), and
 * glacier.css gives both the same box and rows - one dropdown everywhere.
 *
 * Every select, input[type="color"], input[type="number"]
 * and input[type="date"] keeps working exactly as before - it stays in the
 * DOM, keeps its value, and driving it (a row click, a native colour
 * picker, a stepper click, a day click) fires the same real input/change
 * events, so whatever Jellyfin code is already listening needs no changes.
 * Only the visual box is hidden or covered; the new controls are siblings
 * next to it.
 */
(function () {
    "use strict";

    if (window.__glacierSelects) {
        return;
    }
    window.__glacierSelects = true;

    // Every select, not only Jellyfin's own `emby-select`: plugins (Jellyfin
    // Enhanced's settings panel and config page) use plain ones, which showed
    // the operating system's dropdown. Left native: list boxes (`multiple`,
    // `size` > 1), MUI's NativeSelect (React owns its siblings), and any
    // select marked `data-glacier-native`. MUI's own Select is no <select>;
    // its menu is placed by `placeMuiMenu` below.
    var SELECTOR = 'select:not([data-glacier-enhanced]):not([multiple]):not([data-glacier-native]):not(.MuiNativeSelect-select)';

    var CSS = [
        ".glacier-select{position:relative;}",
        // `!important`: a plain select often carries its own inline width,
        // padding and border (Jellyfin Enhanced's do).
        "select[data-glacier-enhanced]{position:absolute!important;width:1px!important;min-width:0!important;height:1px!important;min-height:0!important;margin:-1px!important;padding:0!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important;}",
        ".glacier-select-trigger{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;height:44px;padding:0 14px;border:none;border-radius:var(--glacier-radius-sm,8px);background:var(--glacier-glass-fill,rgba(255,255,255,0.08));color:var(--glacier-ice,#eaf3f8);font-family:var(--glacier-font-body,Manrope,sans-serif);font-size:14.5px;cursor:pointer;text-align:left;}",
        ".glacier-select-trigger:focus-visible{outline:2px solid var(--glacier-accent,#7dc7d9);outline-offset:2px;}",
        ".glacier-select-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
        ".glacier-select-chevron{flex-shrink:0;color:var(--glacier-mist,#9db3bd);transition:transform 0.15s ease;}",
        ".glacier-select.gs-open .glacier-select-chevron{transform:rotate(180deg);}",
        ".glacier-select-disabled .glacier-select-trigger{opacity:0.5;cursor:not-allowed;pointer-events:none;}",
        ".glacier-select-menu{position:fixed;display:none;flex-direction:column;gap:2px;max-height:280px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--glacier-glass-border-2,rgba(255,255,255,0.24)) transparent;box-sizing:border-box;margin:0;padding:8px;list-style:none;background:var(--glacier-glass-fill-2,rgba(255,255,255,0.14));border:1px solid var(--glacier-glass-border-2,rgba(255,255,255,0.24));border-radius:var(--glacier-radius-md,14px);-webkit-backdrop-filter:blur(var(--glacier-blur-2,14px)) saturate(140%);backdrop-filter:blur(var(--glacier-blur-2,14px)) saturate(140%);box-shadow:0 18px 40px -14px rgba(0,0,0,0.55);z-index:1000000;}",
        ".glacier-select-menu.gs-open{display:flex;animation:glacier-popup-in 0.15s ease-out;}",
        // Every popup opens the way MUI's Grow does (glacier.css times MUI's
        // own select menus to the same 150ms), from the edge at its trigger.
        "@keyframes glacier-popup-in{from{opacity:0;transform:scale(0.75,0.5625);}}",
        "@media (prefers-reduced-motion:reduce){.glacier-select-menu.gs-open,.glacier-date-panel.gd-open{animation:none;}}",
        ".glacier-select-option{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;line-height:20px;border-radius:var(--glacier-radius-sm,8px);color:var(--glacier-ice,#eaf3f8);font-family:var(--glacier-font-body,Manrope,sans-serif);font-size:13.5px;cursor:pointer;transition:background 0.15s ease;}",
        ".glacier-select-option.gs-selected{background:var(--glacier-glass-fill,rgba(255,255,255,0.08));}",
        // Under the pointer or keyboard focus a row turns solid accent with
        // void ink, as every Glacier control (glacier.css, --glacier-hover-ring).
        ".glacier-select-option:hover,.glacier-select-option:focus-visible{background:var(--glacier-accent,#7dc7d9);color:var(--glacier-void,#0a1420);}",
        ".glacier-select-option:is(:hover,:focus-visible) .glacier-select-check{color:var(--glacier-void,#0a1420);}",
        ".glacier-select-option:focus{outline:none;}",
        ".glacier-select-option[aria-disabled=\"true\"]{opacity:0.5;cursor:not-allowed;pointer-events:none;}",
        // A flex box: an inline SVG sits on the line's baseline, 3px above
        // the row's centre.
        ".glacier-select-check{display:flex;align-items:center;flex-shrink:0;visibility:hidden;color:var(--glacier-accent,#7dc7d9);}",
        ".glacier-select-option.gs-selected .glacier-select-check{visibility:visible;}",
        ".glacier-color-wrap{position:relative;display:flex;align-items:center;gap:12px;height:44px;padding:0 14px;border-radius:var(--glacier-radius-sm,8px);background:var(--glacier-glass-fill,rgba(255,255,255,0.08));cursor:pointer;}",
        ".glacier-color-preview{width:26px;height:26px;border-radius:50%;box-shadow:0 0 0 1px var(--glacier-glass-border-2,rgba(255,255,255,0.24));flex-shrink:0;}",
        ".glacier-color-hex{color:var(--glacier-ice,#eaf3f8);font-family:var(--glacier-font-mono,monospace);font-size:14px;text-transform:uppercase;}",
        ".glacier-color-wrap input[type=\"color\"]{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;opacity:0;cursor:pointer;}",
        ".glacier-number-wrap{position:relative;display:flex;align-items:center;height:44px;border-radius:var(--glacier-radius-sm,8px);background:var(--glacier-glass-fill,rgba(255,255,255,0.08));overflow:hidden;}",
        ".glacier-number-wrap input[type=\"number\"]{flex:1;min-width:0;height:100%;border:0;background:transparent;color:var(--glacier-ice,#eaf3f8);font-family:var(--glacier-font-body,Manrope,sans-serif);font-size:14.5px;padding:0 8px 0 14px;outline:none;-moz-appearance:textfield;}",
        ".glacier-number-wrap input[type=\"number\"]::-webkit-inner-spin-button,.glacier-number-wrap input[type=\"number\"]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0;}",
        ".glacier-number-stepper{display:flex;flex-direction:column;height:100%;border-left:1px solid var(--glacier-glass-border-2,rgba(255,255,255,0.24));flex-shrink:0;}",
        ".glacier-number-step{width:30px;height:22px;border:0;background:transparent;color:var(--glacier-mist,#9db3bd);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;}",
        ".glacier-number-step:hover{background:var(--glacier-accent,#7dc7d9);color:var(--glacier-void,#0a1420);}",
        ".glacier-number-step:disabled{opacity:0.35;cursor:not-allowed;}",
        ".glacier-date-wrap{position:relative;}",
        "input[type=\"date\"][data-glacier-date-enhanced]{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}",
        ".glacier-date-trigger{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;height:44px;padding:0 14px;border:none;border-radius:var(--glacier-radius-sm,8px);background:var(--glacier-glass-fill,rgba(255,255,255,0.08));color:var(--glacier-ice,#eaf3f8);font-family:var(--glacier-font-body,Manrope,sans-serif);font-size:14.5px;cursor:pointer;text-align:left;}",
        ".glacier-date-trigger:focus-visible{outline:2px solid var(--glacier-accent,#7dc7d9);outline-offset:2px;}",
        ".glacier-date-placeholder{color:var(--glacier-mist,#9db3bd);}",
        ".glacier-date-icon{flex-shrink:0;color:var(--glacier-mist,#9db3bd);}",
        ".glacier-date-panel{position:fixed;width:268px;display:none;box-sizing:border-box;overflow-y:auto;padding:14px;background:var(--glacier-glass-fill-2,rgba(255,255,255,0.14));border:1px solid var(--glacier-glass-border-2,rgba(255,255,255,0.24));border-radius:var(--glacier-radius-md,14px);-webkit-backdrop-filter:blur(var(--glacier-blur-2,14px)) saturate(140%);backdrop-filter:blur(var(--glacier-blur-2,14px)) saturate(140%);box-shadow:0 18px 40px -14px rgba(0,0,0,0.55);z-index:1000000;}",
        ".glacier-date-panel.gd-open{display:block;animation:glacier-popup-in 0.15s ease-out;}",
        ".glacier-date-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;}",
        ".glacier-date-nav{width:28px;height:28px;border:0;border-radius:var(--glacier-radius-sm,8px);background:transparent;color:var(--glacier-ice,#eaf3f8);display:flex;align-items:center;justify-content:center;cursor:pointer;}",
        ".glacier-date-nav:hover,.glacier-date-monthlabel:hover{background:var(--glacier-accent,#7dc7d9);color:var(--glacier-void,#0a1420);}",
        ".glacier-date-monthlabel{font-family:var(--glacier-font-display,Manrope,sans-serif);font-weight:600;font-size:13.5px;color:var(--glacier-ice,#eaf3f8);cursor:pointer;padding:2px 8px;border-radius:var(--glacier-radius-sm,8px);}",
        ".glacier-date-weekdays{display:grid;grid-template-columns:repeat(7,1fr);margin-bottom:4px;}",
        ".glacier-date-weekday{text-align:center;font-size:11px;color:var(--glacier-mist,#9db3bd);padding:4px 0;}",
        ".glacier-date-days,.glacier-date-years{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;}",
        ".glacier-date-years{grid-template-columns:repeat(3,1fr);gap:6px;}",
        ".glacier-date-cell{height:32px;border:0;border-radius:var(--glacier-radius-sm,8px);background:transparent;color:var(--glacier-ice,#eaf3f8);font-family:var(--glacier-font-body,Manrope,sans-serif);font-size:12.5px;cursor:pointer;}",
        ".glacier-date-years .glacier-date-cell{height:36px;font-size:13px;}",
        ".glacier-date-cell:hover{background:var(--glacier-accent,#7dc7d9);color:var(--glacier-void,#0a1420);}",
        ".glacier-date-cell.gd-selected{background:var(--glacier-accent,#7dc7d9);color:var(--glacier-void,#0a1420);font-weight:600;}",
        ".glacier-date-cell.gd-blank{visibility:hidden;pointer-events:none;}"
    ].join("\n");

    var SVG_NS = "http://www.w3.org/2000/svg";

    function svg(size, childName, childAttributes) {
        var root = document.createElementNS(SVG_NS, "svg");
        root.setAttribute("width", size);
        root.setAttribute("height", size);
        root.setAttribute("viewBox", "0 0 24 24");
        root.setAttribute("fill", "none");
        root.setAttribute("stroke", "currentColor");
        root.setAttribute("stroke-width", "2.5");
        root.setAttribute("stroke-linecap", "round");
        root.setAttribute("stroke-linejoin", "round");
        root.setAttribute("aria-hidden", "true");
        var child = document.createElementNS(SVG_NS, childName);
        Object.keys(childAttributes).forEach(function (key) { child.setAttribute(key, childAttributes[key]); });
        root.appendChild(child);
        return root;
    }

    function chevron() {
        return svg(14, "path", { d: "M6 9l6 6 6-6" });
    }

    function checkmark() {
        return svg(14, "path", { d: "M20 6 9 17l-5-5" });
    }

    function chevronUp(size) {
        return svg(size || 14, "path", { d: "M18 15l-6-6-6 6" });
    }

    function chevronDown(size) {
        return svg(size || 14, "path", { d: "M6 9l6 6 6-6" });
    }

    function chevronLeft(size) {
        return svg(size || 14, "path", { d: "M15 18l-6-6 6-6" });
    }

    function chevronRight(size) {
        return svg(size || 14, "path", { d: "M9 18l6-6-6-6" });
    }

    function calendarIcon() {
        var root = document.createElementNS(SVG_NS, "svg");
        root.setAttribute("width", "16");
        root.setAttribute("height", "16");
        root.setAttribute("viewBox", "0 0 24 24");
        root.setAttribute("fill", "none");
        root.setAttribute("stroke", "currentColor");
        root.setAttribute("stroke-width", "2");
        root.setAttribute("stroke-linecap", "round");
        root.setAttribute("stroke-linejoin", "round");
        root.setAttribute("aria-hidden", "true");
        var rect = document.createElementNS(SVG_NS, "rect");
        rect.setAttribute("x", "3");
        rect.setAttribute("y", "5");
        rect.setAttribute("width", "18");
        rect.setAttribute("height", "16");
        rect.setAttribute("rx", "2");
        var path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", "M8 3v4M16 3v4M3 10h18");
        root.appendChild(rect);
        root.appendChild(path);
        return root;
    }

    /*
     * Both popups - the select's menu and the calendar panel - are moved to
     * <body> while they are open instead of staying next to their trigger.
     * Every settings group is a glass card with its own `backdrop-filter`,
     * which opens a stacking context: a popup inside one cannot paint over
     * the card that follows it, however high its z-index (confirmed live
     * 2026-09-16 - dropdowns vanishing behind the next section). The same
     * ancestor also cost the popup its glass: `backdrop-filter` nested inside
     * an already-blurred element has nothing left to blur, so the menu
     * rendered flat. At body level both work. The price is that a `fixed`
     * popup has to be positioned by hand and kept in step while the page
     * scrolls, which is what the functions below do.
     *
     * Their z-index sits above Jellyfin's `.dialogContainer` (999999 in
     * dialoghelper.scss): a select in the metadata editor opened its menu
     * behind the dialog (measured 2026-09-17).
     */
    var openPopups = [];
    var popupListenersBound = false;

    // A MUI menu's own position is inline style MUI rewrites (on open, on
    // resize), and glacier.css caps its height with `!important` - only an
    // inline `!important` outranks both.
    function setPopupStyle(popup, name, value) {
        popup.style.setProperty(name, value, popup.glacierImportant ? "important" : "");
    }

    /* The one placement every select popup uses - the legacy select's menu,
       the calendar, MUI's select menus and the display page's accent menu:
       6px below the trigger and flush with its left edge, at least as wide
       as the trigger and otherwise as wide as its longest option (a short
       trigger, "Alle" in the image search, cut every option to its first
       letter), flipped above the trigger when the space below cannot hold
       it and the space above is the better of the two - a select near the
       bottom of a long settings form is the common case. */
    function placePopup(popup) {
        var anchorEl = popup.glacierAnchor;
        if (!anchorEl || !anchorEl.isConnected) {
            return;
        }
        var rect = anchorEl.getBoundingClientRect();
        if (popup.glacierMatchWidth) {
            setPopupStyle(popup, "min-width", rect.width + "px");
            setPopupStyle(popup, "width", "max-content");
            setPopupStyle(popup, "max-width", (window.innerWidth - 16) + "px");
        }
        setPopupStyle(popup, "left", Math.max(8, Math.min(rect.left, window.innerWidth - popup.offsetWidth - 8)) + "px");
        setPopupStyle(popup, "right", "auto");

        var maxHeight = popup.glacierMaxHeight;
        var spaceBelow = window.innerHeight - rect.bottom - 14;
        var spaceAbove = rect.top - 14;
        if (spaceBelow < Math.min(maxHeight, popup.scrollHeight) && spaceAbove > spaceBelow) {
            setPopupStyle(popup, "top", "auto");
            setPopupStyle(popup, "bottom", (window.innerHeight - rect.top + 6) + "px");
            setPopupStyle(popup, "max-height", Math.min(maxHeight, spaceAbove) + "px");
            setPopupStyle(popup, "transform-origin", "center bottom");
        } else {
            setPopupStyle(popup, "bottom", "auto");
            setPopupStyle(popup, "top", (rect.bottom + 6) + "px");
            setPopupStyle(popup, "max-height", Math.min(maxHeight, spaceBelow) + "px");
            setPopupStyle(popup, "transform-origin", "center top");
        }
    }

    /* `options.owner` is the control the popup belongs to (a click on it is
       not outside), `options.onOutside` closes it; without one the popup is
       only placed (MUI closes its own menus). `options.important` marks a
       popup whose position someone else writes as well. */
    function openPopup(popup, anchorEl, options) {
        popup.glacierAnchor = anchorEl;
        popup.glacierMatchWidth = !!options.matchWidth;
        popup.glacierMaxHeight = options.maxHeight || 280;
        popup.glacierOwner = options.owner || anchorEl;
        popup.glacierOnOutside = options.onOutside || null;
        popup.glacierImportant = !!options.important;
        if (!options.important && popup.parentNode !== document.body) {
            document.body.appendChild(popup);
        }
        if (openPopups.indexOf(popup) < 0) {
            openPopups.push(popup);
        }
        placePopup(popup);
        if (!popupListenersBound) {
            popupListenersBound = true;
            var reflow = function () {
                openPopups.slice().forEach(function (open) {
                    if (open.isConnected) {
                        placePopup(open);
                    } else {
                        closePopup(open);
                    }
                });
            };
            // Capturing: settings pages scroll an inner container, not the
            // window, and those scroll events do not bubble.
            window.addEventListener("scroll", reflow, true);
            window.addEventListener("resize", reflow);
            bindOutsideGuard();
        }
    }

    function closePopup(popup) {
        var index = openPopups.indexOf(popup);
        if (index >= 0) {
            openPopups.splice(index, 1);
        }
    }

    /* A press outside an open popup only closes it, as MUI's select menus
       (an invisible backdrop) and the browser's own select do: the press,
       and the click it ends in, never reach what lay under the pointer.
       Before, a legacy menu closed and the same click went on to open the
       next select or press a button, while a MUI menu swallowed it. */
    var swallowClick = false;

    function bindOutsideGuard() {
        window.addEventListener("pointerdown", function (event) {
            var path = event.composedPath ? event.composedPath() : [];
            var outside = openPopups.filter(function (popup) {
                return popup.glacierOnOutside && popup.isConnected
                    && path.indexOf(popup) < 0 && path.indexOf(popup.glacierOwner) < 0;
            });
            if (!outside.length) {
                return;
            }
            outside.forEach(function (popup) { popup.glacierOnOutside(); });
            swallowClick = true;
            event.preventDefault();
            event.stopPropagation();
        }, true);
        // A press that turns into a scroll or drag ends in no click; the
        // click of one that does is dispatched before a timeout can run.
        window.addEventListener("pointercancel", function () { swallowClick = false; }, true);
        window.addEventListener("pointerup", function () {
            if (swallowClick) {
                window.setTimeout(function () { swallowClick = false; }, 0);
            }
        }, true);
        ["mousedown", "mouseup", "click"].forEach(function (type) {
            window.addEventListener(type, function (event) {
                if (!swallowClick) {
                    return;
                }
                if (type === "click") {
                    swallowClick = false;
                }
                event.preventDefault();
                event.stopPropagation();
            }, true);
        });
    }

    // Other Glacier scripts open their popups through the same placement
    // and outside handling (glacier-preferences.js's accent menu).
    window.GlacierPopups = { open: openPopup, close: closePopup };

    // A route change drops the trigger out of the document while its popup
    // still hangs off <body>. Nothing else would ever remove it, so every
    // visited page would leave one behind.
    function prunePopups() {
        Array.prototype.slice.call(document.querySelectorAll("body > .glacier-select-menu, body > .glacier-date-panel")).forEach(function (popup) {
            if (!popup.glacierAnchor || !popup.glacierAnchor.isConnected) {
                closePopup(popup);
                popup.remove();
            }
        });
    }

    /* Whether a click happened inside the control or its popup. Asked of the
       event's path, not of `contains`: by the time the document hears the
       click, the popup may have redrawn itself and dropped the element that
       was clicked - a year in the calendar's year view closed the whole
       calendar (reported 2026-09-17), and a menu rebuilt by a `change`
       handler did the same. The path is fixed when the event is dispatched. */
    function clickedInside(event, wrap, popup) {
        var path = event.composedPath ? event.composedPath() : [];
        if (path.length) {
            return path.indexOf(wrap) >= 0 || path.indexOf(popup) >= 0;
        }
        return wrap.contains(event.target) || popup.contains(event.target);
    }

    function ensureStyle() {
        if (document.getElementById("glacier-selects-style")) {
            return;
        }
        var style = document.createElement("style");
        style.id = "glacier-selects-style";
        style.textContent = CSS;
        document.head.appendChild(style);
    }

    function selectedOption(select) {
        return select.options[select.selectedIndex] || null;
    }

    function closeAllExcept(except) {
        document.querySelectorAll(".glacier-select.gs-open").forEach(function (open) {
            if (open !== except) {
                setOpen(open, false);
            }
        });
    }

    /* `wrap` is the `.glacier-select` element - `enhance` hangs the trigger
       and the menu off it, because `closeAllExcept` finds open selects by
       query and has nothing else to go on. (Until 2026-09-16 this read
       `wrap.trigger`, which was never assigned: the first click threw before
       `closeAllExcept` ran, which is why opening a second select left the
       first one open.) */
    function setOpen(wrap, open) {
        wrap.classList.toggle("gs-open", open);
        wrap.glacierMenu.classList.toggle("gs-open", open);
        wrap.glacierTrigger.setAttribute("aria-expanded", open ? "true" : "false");
        if (!open) {
            closePopup(wrap.glacierMenu);
            return;
        }
        closeAllExcept(wrap);
        openPopup(wrap.glacierMenu, wrap.glacierTrigger, {
            matchWidth: true,
            maxHeight: 280,
            owner: wrap,
            onOutside: function () { setOpen(wrap, false); }
        });
    }

    // An option may carry a flag (`data-glacier-flag`, a region code served
    // at /Glacier/Flags), quieter facts right after its text
    // (`data-glacier-meta`, "SRT · Standard"), small pills at the row's end
    // (`data-glacier-pills`, separated by "|") and a short trigger label
    // (`data-glacier-short`) - glacier-details.js sets them on the detail
    // page's audio and subtitle tracks, shown as the player's track rows.
    function flagNode(option) {
        var code = option && option.getAttribute("data-glacier-flag");
        if (!code || !window.ApiClient) {
            return null;
        }
        var frame = document.createElement("span");
        frame.className = "glacier-select-flag";
        var img = document.createElement("img");
        img.alt = "";
        img.src = window.ApiClient.getUrl("Glacier/Flags/" + code);
        frame.appendChild(img);
        return frame;
    }

    function metaNode(option) {
        var value = option && option.getAttribute("data-glacier-meta");
        if (!value) {
            return null;
        }
        var meta = document.createElement("span");
        meta.className = "glacier-select-meta";
        meta.textContent = value;
        return meta;
    }

    function pillsNode(option) {
        var value = option && option.getAttribute("data-glacier-pills");
        if (!value) {
            return null;
        }
        var pills = document.createElement("span");
        pills.className = "glacier-select-pills";
        value.split("|").forEach(function (text) {
            var pill = document.createElement("span");
            pill.className = "glacier-select-pill";
            pill.textContent = text;
            pills.appendChild(pill);
        });
        return pills;
    }

    function rebuildMenu(wrap) {
        var select = wrap.select;
        wrap.menu.textContent = "";
        // In a menu of flagged tracks a row without one ("Aus") keeps the
        // flag's room, so every name stands in one column.
        var anyFlag = Array.prototype.some.call(select.options, function (option) {
            return option.hasAttribute("data-glacier-flag");
        });
        Array.prototype.forEach.call(select.options, function (option, index) {
            var row = document.createElement("div");
            row.className = "glacier-select-option";
            row.setAttribute("role", "option");
            row.tabIndex = -1;
            if (option.disabled) {
                row.setAttribute("aria-disabled", "true");
            }
            var isSelected = index === select.selectedIndex;
            row.classList.toggle("gs-selected", isSelected);
            row.setAttribute("aria-selected", isSelected ? "true" : "false");

            var label = document.createElement("span");
            label.className = "glacier-select-label";
            label.textContent = option.text;
            var flag = flagNode(option);
            if (!flag && anyFlag) {
                flag = document.createElement("span");
                flag.className = "glacier-select-flag glacier-select-flag-none";
            }
            if (flag) {
                row.appendChild(flag);
            }
            var meta = metaNode(option);
            if (meta) {
                var lines = document.createElement("span");
                lines.className = "glacier-select-text";
                lines.appendChild(label);
                lines.appendChild(meta);
                row.appendChild(lines);
            } else {
                row.appendChild(label);
            }
            var pills = pillsNode(option);
            if (pills) {
                row.appendChild(pills);
            }

            var check = document.createElement("span");
            check.className = "glacier-select-check";
            check.appendChild(checkmark());
            row.appendChild(check);

            row.addEventListener("click", function () { choose(wrap, index); });

            wrap.menu.appendChild(row);
        });
    }

    /* `state` is enhance()'s state object; the element is `state.wrap`.
       (Until 2026-09-17 the row click passed the state object to setOpen,
       which threw on `classList` - the value changed, the menu stayed open.) */
    function choose(state, index) {
        var select = state.select;
        var option = select.options[index];
        if (!option || option.disabled) {
            return;
        }
        if (select.selectedIndex !== index) {
            select.selectedIndex = index;
            select.dispatchEvent(new Event("input", { bubbles: true }));
            select.dispatchEvent(new Event("change", { bubbles: true }));
        }
        syncTrigger(state);
        setOpen(state.wrap, false);
        state.trigger.focus();
    }

    function enabledRows(state) {
        return Array.prototype.filter.call(state.menu.children, function (row) {
            return row.getAttribute("aria-disabled") !== "true";
        });
    }

    function openAndFocus(state, row) {
        if (!state.wrap.classList.contains("gs-open")) {
            setOpen(state.wrap, true);
        }
        var rows = enabledRows(state);
        var target = row || state.menu.children[state.select.selectedIndex];
        if (!target || rows.indexOf(target) < 0) {
            target = rows[0];
        }
        if (target) {
            target.focus();
        }
    }

    /* Type-ahead like a native select: letters typed within 700 ms form one
       search, matched against the start of the option text; repeating a
       single letter cycles through the options starting with it. */
    function typeAhead(state, key, fromRow) {
        var now = Date.now();
        state.typed = now - (state.typedAt || 0) > 700 ? key : state.typed + key;
        state.typedAt = now;
        var needle = state.typed.toLocaleLowerCase();
        var cycling = needle.split("").every(function (c) { return c === needle[0]; });
        if (cycling) {
            needle = needle[0];
        }
        var rows = enabledRows(state);
        var start = fromRow ? rows.indexOf(fromRow) + (cycling ? 1 : 0) : 0;
        for (var i = 0; i < rows.length; i++) {
            var row = rows[(start + i) % rows.length];
            if (row.textContent.trim().toLocaleLowerCase().indexOf(needle) === 0) {
                openAndFocus(state, row);
                return;
            }
        }
    }

    function isTypeAheadKey(event) {
        return event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey;
    }

    function syncTrigger(wrap) {
        var option = selectedOption(wrap.select);
        wrap.label.textContent = option ? (option.getAttribute("data-glacier-short") || option.text) : "";
        if (wrap.flag) {
            wrap.flag.remove();
        }
        if (wrap.pills) {
            wrap.pills.remove();
        }
        // The facts as a second line under the label: both in one column
        // block while there are facts, the label back in the row otherwise.
        // Flag and pills stand beside that block, not inside it.
        if (wrap.meta) {
            wrap.meta.remove();
        }
        wrap.meta = metaNode(option);
        var lines = wrap.label.parentNode;
        var stacked = lines.classList.contains("glacier-select-text");
        if (wrap.meta && !stacked) {
            lines = document.createElement("span");
            lines.className = "glacier-select-text";
            wrap.label.insertAdjacentElement("beforebegin", lines);
            lines.appendChild(wrap.label);
        } else if (!wrap.meta && stacked) {
            lines.insertAdjacentElement("beforebegin", wrap.label);
            lines.remove();
        }
        if (wrap.meta) {
            wrap.label.insertAdjacentElement("afterend", wrap.meta);
        }
        var anchor = wrap.meta ? lines : wrap.label;
        wrap.flag = flagNode(option);
        if (wrap.flag) {
            anchor.insertAdjacentElement("beforebegin", wrap.flag);
        }
        wrap.pills = pillsNode(option);
        if (wrap.pills) {
            anchor.insertAdjacentElement("afterend", wrap.pills);
        }
        syncVisibility(wrap);
        wrap.wrap.classList.toggle("glacier-select-disabled", wrap.select.disabled);
        wrap.trigger.disabled = wrap.select.disabled;
        Array.prototype.forEach.call(wrap.menu.children, function (row, index) {
            row.classList.toggle("gs-selected", index === wrap.select.selectedIndex);
            row.setAttribute("aria-selected", index === wrap.select.selectedIndex ? "true" : "false");
        });
    }

    // The select is hidden as soon as it is enhanced, so the code that shows
    // and hides it (Jellyfin's `hide` class, a plugin's inline display)
    // would no longer hide anything visible - the trigger follows it.
    function syncVisibility(state) {
        var select = state.select;
        state.wrap.hidden = select.hidden || select.classList.contains("hide") || select.style.display === "none";
    }

    // Jellyfin's selects fill their row. A plugin's plain select may be
    // given a width of its own (inline, or narrower than its row), which
    // the trigger takes over; measured before the select is hidden.
    function takeOverWidth(select, wrap) {
        if (select.getAttribute("is") === "emby-select") {
            return;
        }
        if (select.style.width) {
            wrap.style.width = select.style.width;
        } else {
            var width = select.offsetWidth;
            var parent = select.parentElement;
            if (width && parent && width < parent.clientWidth - 24) {
                wrap.style.width = width + "px";
                wrap.style.maxWidth = "100%";
            }
        }
        if (select.style.flex) {
            wrap.style.flex = select.style.flex;
        }
    }

    function enhance(select) {
        if (select.size > 1) {
            select.setAttribute("data-glacier-native", "");
            return;
        }
        var wrap = document.createElement("div");
        takeOverWidth(select, wrap);
        select.setAttribute("data-glacier-enhanced", "");
        select.tabIndex = -1;

        wrap.className = "glacier-select";

        var trigger = document.createElement("button");
        trigger.type = "button";
        trigger.className = "glacier-select-trigger";
        trigger.setAttribute("aria-haspopup", "listbox");
        trigger.setAttribute("aria-expanded", "false");

        var label = document.createElement("span");
        label.className = "glacier-select-label";
        trigger.appendChild(label);
        var chevronIcon = chevron();
        // The stylesheet rotates it while the menu is open, which needs the
        // class actually on the element.
        chevronIcon.setAttribute('class', 'glacier-select-chevron');
        trigger.appendChild(chevronIcon);

        var menu = document.createElement("div");
        menu.className = "glacier-select-menu";
        menu.setAttribute("role", "listbox");

        wrap.appendChild(trigger);
        wrap.appendChild(menu);
        select.insertAdjacentElement("afterend", wrap);

        wrap.glacierTrigger = trigger;
        wrap.glacierMenu = menu;

        var state = { select: select, wrap: wrap, trigger: trigger, label: label, menu: menu };

        trigger.addEventListener("click", function (event) {
            // detail 0: a keyboard activation the keydown handler has
            // already opened the menu for - toggling here would shut it.
            if (event.detail === 0 && wrap.classList.contains("gs-open")) {
                return;
            }
            var willOpen = !wrap.classList.contains("gs-open");
            setOpen(wrap, willOpen);
        });

        // While open the menu is a child of <body>, so "inside this control"
        // is two elements, not one.
        document.addEventListener("click", function (event) {
            if (!clickedInside(event, wrap, menu)) {
                setOpen(wrap, false);
            }
        });

        menu.addEventListener("keydown", function (event) {
            var rows = enabledRows(state);
            var current = rows.indexOf(document.activeElement);
            var next = null;
            switch (event.key) {
                case "Escape":
                    setOpen(wrap, false);
                    trigger.focus();
                    break;
                case "Tab":
                    // The menu lives at the end of <body>; tabbing on from it
                    // would leave the page. Close and continue from the trigger.
                    setOpen(wrap, false);
                    trigger.focus();
                    return;
                case "ArrowDown":
                    next = rows[Math.min(rows.length - 1, current + 1)];
                    break;
                case "ArrowUp":
                    next = rows[current < 0 ? 0 : Math.max(0, current - 1)];
                    break;
                case "Home":
                case "PageUp":
                    next = rows[0];
                    break;
                case "End":
                case "PageDown":
                    next = rows[rows.length - 1];
                    break;
                case "Enter":
                case " ":
                    if (current >= 0) {
                        choose(state, Array.prototype.indexOf.call(menu.children, rows[current]));
                    }
                    break;
                default:
                    if (!isTypeAheadKey(event)) {
                        return;
                    }
                    typeAhead(state, event.key, rows[current]);
            }
            if (next) {
                next.focus();
            }
            event.preventDefault();
            event.stopPropagation();
        });

        trigger.addEventListener("keydown", function (event) {
            switch (event.key) {
                case "Escape":
                    if (!wrap.classList.contains("gs-open")) {
                        return;
                    }
                    setOpen(wrap, false);
                    break;
                case "ArrowDown":
                case "ArrowUp":
                case "Enter":
                case " ":
                    openAndFocus(state);
                    break;
                default:
                    if (!isTypeAheadKey(event)) {
                        return;
                    }
                    typeAhead(state, event.key, null);
            }
            event.preventDefault();
            event.stopPropagation();
        });

        // Something other than a row click changed the value (Jellyfin's own
        // code, a bound keyboard shortcut) - keep the trigger in step.
        select.addEventListener("change", function () { syncTrigger(state); });

        // An assignment fires no event: the home screen settings fill each
        // section select by `innerHTML` (the trigger then shows the first
        // option) and only afterwards set `select.value` to the stored one,
        // so every trigger read "Meine Medien" (reported live 2026-10-14).
        // The instance's accessors are shadowed with ones that forward to
        // the prototype's and re-sync, as for the colour picker below.
        ["value", "selectedIndex"].forEach(function (name) {
            var descriptor = Object.getOwnPropertyDescriptor(select, name)
                || Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, name);
            if (descriptor && descriptor.configurable && descriptor.get && descriptor.set) {
                Object.defineProperty(select, name, {
                    configurable: true,
                    enumerable: true,
                    get: function () { return descriptor.get.call(this); },
                    set: function (next) {
                        descriptor.set.call(this, next);
                        syncTrigger(state);
                    }
                });
            }
        });

        // Some pages populate a select's options only after a server request
        // resolves (language lists, quality presets, device lists).
        new MutationObserver(function (records) {
            if (records.every(function (record) { return record.type === "attributes" && record.attributeName !== "disabled"; })) {
                syncVisibility(state);
                return;
            }
            rebuildMenu(state);
            syncTrigger(state);
        }).observe(select, { childList: true, attributes: true, attributeFilter: ["disabled", "class", "style", "hidden"] });

        rebuildMenu(state);
        syncTrigger(state);
    }

    var COLOR_SELECTOR = 'input[type="color"].emby-input:not([data-glacier-color-enhanced])';

    function enhanceColor(input) {
        input.setAttribute("data-glacier-color-enhanced", "");

        var wrap = document.createElement("label");
        wrap.className = "glacier-color-wrap";

        var preview = document.createElement("span");
        preview.className = "glacier-color-preview";

        var hex = document.createElement("span");
        hex.className = "glacier-color-hex";

        input.insertAdjacentElement("beforebegin", wrap);
        wrap.appendChild(preview);
        wrap.appendChild(hex);
        wrap.appendChild(input);

        function sync() {
            preview.style.background = input.value;
            hex.textContent = input.value;
        }

        input.addEventListener("input", sync);
        input.addEventListener("change", sync);

        // The swatch showed the wrong colour until the user first touched it
        // (reported live 2026-09-16): the subtitle page enhances its
        // `#inputTextColor` long before `subtitlesettings.js` has loaded the
        // stored appearance and assigned `input.value = textColor`, and an
        // assignment fires no event. Shadowing the instance's `value`
        // accessor with one that forwards to the prototype's and then
        // re-syncs is the only way to see it; `defineProperty` on the element
        // leaves `HTMLInputElement.prototype` alone, so nothing else changes.
        var descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
        if (descriptor && descriptor.get && descriptor.set) {
            Object.defineProperty(input, "value", {
                configurable: true,
                enumerable: true,
                get: function () { return descriptor.get.call(this); },
                set: function (next) {
                    descriptor.set.call(this, next);
                    sync();
                }
            });
        }

        // `setAttribute("value", ...)` is the other way it gets set.
        new MutationObserver(sync).observe(input, { attributes: true, attributeFilter: ["value"] });

        sync();
    }

    var NUMBER_SELECTOR = 'input[type="number"].emby-input:not([data-glacier-number-enhanced])';
    // The React settings pages (display) render MUI TextFields instead.
    var MUI_NUMBER_SELECTOR = 'input[type="number"].MuiInputBase-input:not([data-glacier-number-enhanced])';

    // React tracks an input's value through its own instance setter, so a
    // plain `input.value = ...` followed by an input event is swallowed as
    // "no change". The prototype's setter bypasses that tracker.
    var nativeValueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;

    function enhanceNumber(input) {
        input.setAttribute("data-glacier-number-enhanced", "");

        var wrap = document.createElement("div");
        wrap.className = "glacier-number-wrap";

        input.insertAdjacentElement("beforebegin", wrap);
        wrap.appendChild(input);
        wrap.appendChild(buildStepper(function () { return input; }));
    }

    // A MUI input belongs to React: moving it into a wrapper would break
    // React's next insertBefore against its parent. The stepper is appended
    // to the InputBase root instead (React leaves foreign trailing nodes
    // alone), and styled from glacier.css via `:has(> .glacier-number-stepper)`
    // because React rewrites the root's className on every focus change. The
    // input is looked up on each click, in case React swapped the element.
    function enhanceMuiNumber(input) {
        input.setAttribute("data-glacier-number-enhanced", "");
        var root = input.closest(".MuiInputBase-root");
        if (!root || root.querySelector(":scope > .glacier-number-stepper")) {
            return;
        }
        root.appendChild(buildStepper(function () {
            return root.querySelector('input[type="number"]');
        }));
    }

    function buildStepper(getInput) {
        var stepper = document.createElement("div");
        stepper.className = "glacier-number-stepper";

        var up = document.createElement("button");
        up.type = "button";
        up.className = "glacier-number-step";
        up.setAttribute("aria-label", "+");
        up.appendChild(chevronUp(10));

        var down = document.createElement("button");
        down.type = "button";
        down.className = "glacier-number-step";
        down.setAttribute("aria-label", "-");
        down.appendChild(chevronDown(10));

        stepper.appendChild(up);
        stepper.appendChild(down);

        function bounds(input) {
            var step = parseFloat(input.step);
            if (!step || !isFinite(step)) {
                step = 1;
            }
            var min = input.min !== "" ? parseFloat(input.min) : -Infinity;
            var max = input.max !== "" ? parseFloat(input.max) : Infinity;
            return { step: step, min: min, max: max };
        }

        function stepBy(direction) {
            var input = getInput();
            if (!input || input.disabled) {
                return;
            }
            var b = bounds(input);
            var current = parseFloat(input.value);
            if (!isFinite(current)) {
                current = 0;
            }
            var next = current + direction * b.step;
            next = Math.min(b.max, Math.max(b.min, next));
            // Avoid floating-point remainders (0.1 steps) printing as e.g. 6.30000000001.
            next = Math.round(next * 1e6) / 1e6;
            nativeValueSetter.call(input, String(next));
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.dispatchEvent(new Event("change", { bubbles: true }));
        }

        up.addEventListener("click", function () { stepBy(1); });
        down.addEventListener("click", function () { stepBy(-1); });
        return stepper;
    }

    // The client's own <html lang>, whatever it is - not just the two
    // languages Glacier's other bilingual text covers. Intl.DateTimeFormat
    // does the actual month/weekday-name and date-order localisation, so
    // this widget speaks every language the client's UI already does.
    var LOCALE = document.documentElement.lang || "en";

    var MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat(LOCALE, { month: "long", year: "numeric" });
    var FULL_DATE_FORMATTER = new Intl.DateTimeFormat(LOCALE, { year: "numeric", month: "long", day: "numeric" });
    var WEEKDAY_FORMATTER = new Intl.DateTimeFormat(LOCALE, { weekday: "short" });

    // 2024-01-01 is a Monday - an arbitrary but safe anchor for a
    // Monday-first week header, matching the design's calendar layout.
    var WEEKDAY_LABELS = [0, 1, 2, 3, 4, 5, 6].map(function (offset) {
        return WEEKDAY_FORMATTER.format(new Date(2024, 0, 1 + offset));
    });

    function formatDate(y, m, d) {
        return FULL_DATE_FORMATTER.format(new Date(y, m, d));
    }

    function pad2(n) {
        return n < 10 ? "0" + n : String(n);
    }

    function parseDateValue(value) {
        var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
        if (!match) {
            return null;
        }
        return { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) };
    }

    var DATE_SELECTOR = 'input[type="date"].emby-input:not([data-glacier-date-enhanced])';

    function enhanceDate(input) {
        input.setAttribute("data-glacier-date-enhanced", "");

        var today = new Date();
        var parsed = parseDateValue(input.value);
        var state = {
            selected: parsed,
            viewYear: parsed ? parsed.y : today.getFullYear(),
            viewMonth: parsed ? parsed.m : today.getMonth(),
            yearPickerOpen: false,
            yearPageStart: null
        };

        var wrap = document.createElement("div");
        wrap.className = "glacier-date-wrap";

        var trigger = document.createElement("button");
        trigger.type = "button";
        trigger.className = "glacier-date-trigger";
        trigger.setAttribute("aria-haspopup", "dialog");
        trigger.setAttribute("aria-expanded", "false");

        var triggerLabel = document.createElement("span");
        trigger.appendChild(triggerLabel);
        trigger.appendChild(calendarIcon());

        var panel = document.createElement("div");
        panel.className = "glacier-date-panel";
        panel.setAttribute("role", "dialog");

        var header = document.createElement("div");
        header.className = "glacier-date-header";

        var prevBtn = document.createElement("button");
        prevBtn.type = "button";
        prevBtn.className = "glacier-date-nav";
        prevBtn.appendChild(chevronLeft());

        var monthLabel = document.createElement("span");
        monthLabel.className = "glacier-date-monthlabel";

        var nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "glacier-date-nav";
        nextBtn.appendChild(chevronRight());

        header.appendChild(prevBtn);
        header.appendChild(monthLabel);
        header.appendChild(nextBtn);

        var weekdays = document.createElement("div");
        weekdays.className = "glacier-date-weekdays";
        WEEKDAY_LABELS.forEach(function (label) {
            var cell = document.createElement("span");
            cell.className = "glacier-date-weekday";
            cell.textContent = label;
            weekdays.appendChild(cell);
        });

        var grid = document.createElement("div");
        grid.className = "glacier-date-days";

        panel.appendChild(header);
        panel.appendChild(weekdays);
        panel.appendChild(grid);

        wrap.appendChild(trigger);
        wrap.appendChild(panel);
        input.insertAdjacentElement("beforebegin", wrap);
        wrap.appendChild(input);

        wrap.glacierTrigger = trigger;
        wrap.glacierPanel = panel;

        function yearPageStart() {
            return state.yearPageStart != null ? state.yearPageStart : Math.floor(state.viewYear / 12) * 12;
        }

        function renderTrigger() {
            if (state.selected) {
                triggerLabel.textContent = formatDate(state.selected.y, state.selected.m, state.selected.d);
                triggerLabel.classList.remove("glacier-date-placeholder");
            } else {
                triggerLabel.textContent = "";
                triggerLabel.classList.add("glacier-date-placeholder");
            }
        }

        function selectDay(y, m, d) {
            state.selected = { y: y, m: m, d: d };
            input.value = y + "-" + pad2(m + 1) + "-" + pad2(d);
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.dispatchEvent(new Event("change", { bubbles: true }));
            renderTrigger();
            setDateOpen(wrap, false);
        }

        function selectYear(year) {
            state.viewYear = year;
            state.yearPickerOpen = false;
            renderPanel();
        }

        function renderPanel() {
            weekdays.style.display = state.yearPickerOpen ? "none" : "";
            grid.style.display = state.yearPickerOpen ? "none" : "grid";

            if (state.yearPickerOpen) {
                var start = yearPageStart();
                monthLabel.textContent = start + " – " + (start + 11);
                var years = document.createElement("div");
                years.className = "glacier-date-years";
                for (var i = 0; i < 12; i++) {
                    var year = start + i;
                    var yearCell = document.createElement("button");
                    yearCell.type = "button";
                    yearCell.className = "glacier-date-cell";
                    if (year === state.viewYear) {
                        yearCell.classList.add("gd-selected");
                    }
                    yearCell.textContent = String(year);
                    yearCell.addEventListener("click", function (y) { return function () { selectYear(y); }; }(year));
                    years.appendChild(yearCell);
                }
                if (panel.querySelector(".glacier-date-years")) {
                    panel.replaceChild(years, panel.querySelector(".glacier-date-years"));
                } else {
                    panel.appendChild(years);
                }
                return;
            }

            var existingYears = panel.querySelector(".glacier-date-years");
            if (existingYears) {
                existingYears.remove();
            }

            monthLabel.textContent = MONTH_YEAR_FORMATTER.format(new Date(state.viewYear, state.viewMonth, 1));

            grid.textContent = "";
            var firstOfMonth = new Date(state.viewYear, state.viewMonth, 1);
            var startOffset = (firstOfMonth.getDay() + 6) % 7;
            var daysInMonth = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();

            for (var b = 0; b < startOffset; b++) {
                var blank = document.createElement("span");
                blank.className = "glacier-date-cell gd-blank";
                grid.appendChild(blank);
            }
            for (var day = 1; day <= daysInMonth; day++) {
                var isSelected = !!state.selected && state.selected.y === state.viewYear && state.selected.m === state.viewMonth && state.selected.d === day;
                var dayCell = document.createElement("button");
                dayCell.type = "button";
                dayCell.className = "glacier-date-cell" + (isSelected ? " gd-selected" : "");
                dayCell.textContent = String(day);
                dayCell.addEventListener("click", function (d) { return function () { selectDay(state.viewYear, state.viewMonth, d); }; }(day));
                grid.appendChild(dayCell);
            }
        }

        function shiftMonth(direction) {
            var next = state.viewMonth + direction;
            if (next < 0) {
                state.viewMonth = 11;
                state.viewYear -= 1;
            } else if (next > 11) {
                state.viewMonth = 0;
                state.viewYear += 1;
            } else {
                state.viewMonth = next;
            }
            renderPanel();
        }

        prevBtn.addEventListener("click", function () {
            if (state.yearPickerOpen) {
                state.yearPageStart = yearPageStart() - 12;
                renderPanel();
            } else {
                shiftMonth(-1);
            }
        });

        nextBtn.addEventListener("click", function () {
            if (state.yearPickerOpen) {
                state.yearPageStart = yearPageStart() + 12;
                renderPanel();
            } else {
                shiftMonth(1);
            }
        });

        monthLabel.addEventListener("click", function () {
            state.yearPickerOpen = !state.yearPickerOpen;
            if (state.yearPickerOpen) {
                state.yearPageStart = Math.floor(state.viewYear / 12) * 12;
            }
            renderPanel();
        });

        trigger.addEventListener("click", function () {
            setDateOpen(wrap, !wrap.classList.contains("gd-open"));
        });

        document.addEventListener("click", function (event) {
            if (!clickedInside(event, wrap, panel)) {
                setDateOpen(wrap, false);
            }
        });

        wrap.addEventListener("keydown", function (event) {
            if (event.key === "Escape") {
                setDateOpen(wrap, false);
                trigger.focus();
            }
        });

        renderTrigger();
        renderPanel();
    }

    function closeAllDatesExcept(except) {
        document.querySelectorAll(".glacier-date-wrap.gd-open").forEach(function (open) {
            if (open !== except) {
                setDateOpen(open, false);
            }
        });
    }

    function setDateOpen(wrap, open) {
        wrap.classList.toggle("gd-open", open);
        wrap.glacierPanel.classList.toggle("gd-open", open);
        wrap.glacierTrigger.setAttribute("aria-expanded", open ? "true" : "false");
        if (!open) {
            closePopup(wrap.glacierPanel);
            return;
        }
        closeAllDatesExcept(wrap);
        // Its own height, not a cap: the calendar grid must not be cut in
        // half, so it only ever shrinks when the viewport is smaller than the
        // panel itself.
        openPopup(wrap.glacierPanel, wrap.glacierTrigger, {
            maxHeight: window.innerHeight - 28,
            owner: wrap,
            onOutside: function () { setDateOpen(wrap, false); }
        });
    }

    /*
     * Jellyfin's settings forms leave single fields outside any
     * `.verticalSection` - the subtitle page's "always burn in subtitles when
     * transcoding" checkbox sits between the Subtitles group and the
     * Appearance group as a direct child of the <form>
     * (subtitlesettings.template.html). glacier.css draws each section as a
     * glass card, so such a field ends up floating between two cards,
     * belonging to neither (reported live 2026-09-16: it should read as part
     * of Subtitles). CSS cannot reparent, so the field is moved into the
     * section above it - the group it is documented under.
     *
     * Only field containers move. Anything else the form holds - the Save
     * button, `.perLibrarySettings` (an empty div the home page fills with
     * whole sections of its own later) - is left where it is.
     */
    var ORPHAN_FIELDS = [".checkboxContainer", ".selectContainer", ".inputContainer", ".sliderContainer-settings", ".fieldDescription"]
        .map(function (cls) { return ".userPreferencesPage:not(#myPreferencesMenuPage) form > " + cls; })
        .join(",");

    function groupOrphanFields() {
        document.querySelectorAll(ORPHAN_FIELDS).forEach(function (field) {
            var previous = field.previousElementSibling;
            while (previous && !previous.classList.contains("verticalSection")) {
                previous = previous.previousElementSibling;
            }
            if (previous) {
                previous.appendChild(field);
            }
        });
    }

    /*
     * MUI's Select (the display settings, the dashboard's forms and table
     * footers) belongs to React and is not replaced - its menu is placed by
     * the rule above instead. MUI puts it over the trigger, lining the chosen
     * row up with the trigger's text (in a table footer it covered the
     * trigger entirely), 9px left of the field and 18px wider (measured
     * 2026-10-15). The paper is placed from the mutation callback that sees
     * it mounted - it runs after React's layout effects, where MUI positions
     * it, and before the frame is painted, so it never shows at MUI's spot -
     * and again whenever MUI writes its position anew (a window resize).
     */
    function muiSelectTrigger(paper) {
        var list = paper.querySelector('[role="listbox"]');
        var trigger = list && list.id
            ? document.querySelector('[aria-controls="' + window.CSS.escape(list.id) + '"]')
            : null;
        return trigger || document.querySelector('.MuiSelect-select[aria-expanded="true"]');
    }

    function placeMuiMenu(paper) {
        if (paper.glacierMuiPlaced || !paper.querySelector('[role="listbox"]')) {
            return;
        }
        var trigger = muiSelectTrigger(paper);
        if (!trigger) {
            return;
        }
        paper.glacierMuiPlaced = true;
        openPopup(paper, trigger.closest(".MuiInputBase-root") || trigger, {
            matchWidth: true,
            maxHeight: 280,
            important: true
        });
        new MutationObserver(function (records, observer) {
            if (!paper.isConnected) {
                observer.disconnect();
                closePopup(paper);
                return;
            }
            placePopup(paper);
            // Its own writes are not MUI's.
            observer.takeRecords();
        }).observe(paper, { attributes: true, attributeFilter: ["style"] });
    }

    function placeMuiMenus(records) {
        records.forEach(function (record) {
            if (record.target !== document.body) {
                return;
            }
            Array.prototype.forEach.call(record.addedNodes, function (node) {
                if (node.nodeType === 1) {
                    node.querySelectorAll(".MuiPopover-root .MuiMenu-paper").forEach(placeMuiMenu);
                }
            });
        });
    }

    /* A letter on a closed trigger opens its menu at the first matching row,
       as the legacy trigger does (`typeAhead`). MUI's trigger, and the accent
       control glacier-preferences.js clones from it, only open on arrows,
       Enter and Space; their menus search by letter once open. So the
       trigger is opened the MUI way and the letter handed to the row that
       takes the focus. */
    document.addEventListener("keydown", function (event) {
        var trigger = event.target;
        if (!isTypeAheadKey(event) || !trigger.matches || !trigger.matches('.MuiSelect-select[role="combobox"][aria-expanded="false"]')) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        var key = event.key;
        trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown", bubbles: true, cancelable: true }));
        window.requestAnimationFrame(function () {
            window.requestAnimationFrame(function () {
                var row = document.activeElement;
                if (row && row.closest && row.closest('[role="listbox"]')) {
                    row.dispatchEvent(new KeyboardEvent("keydown", { key: key, bubbles: true, cancelable: true }));
                }
            });
        });
    }, true);

    function scan() {
        prunePopups();
        groupOrphanFields();
        var selects = document.querySelectorAll(SELECTOR);
        var colors = document.querySelectorAll(COLOR_SELECTOR);
        var numbers = document.querySelectorAll(NUMBER_SELECTOR);
        var muiNumbers = document.querySelectorAll(MUI_NUMBER_SELECTOR);
        var dates = document.querySelectorAll(DATE_SELECTOR);
        if (!selects.length && !colors.length && !numbers.length && !muiNumbers.length && !dates.length) {
            return;
        }
        ensureStyle();
        selects.forEach(enhance);
        colors.forEach(enhanceColor);
        numbers.forEach(enhanceNumber);
        muiNumbers.forEach(enhanceMuiNumber);
        dates.forEach(enhanceDate);
    }

    var scheduled = false;
    function schedule() {
        if (!scheduled) {
            scheduled = true;
            window.requestAnimationFrame(function () {
                scheduled = false;
                scan();
            });
        }
    }

    new MutationObserver(function (records) {
        placeMuiMenus(records);
        schedule();
    }).observe(document.documentElement, {
        childList: true,
        subtree: true
    });
    schedule();
})();
