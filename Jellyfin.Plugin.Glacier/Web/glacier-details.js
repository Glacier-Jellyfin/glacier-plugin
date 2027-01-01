/*
 * Glacier item details - what glacier.css's detail page, a few dialogs and
 * the player need a script for.
 *
 * Loaded by the <script data-glacier-details> tag Glacier inserts into
 * index.html (ADR-0001) while the theme is on.
 *
 * It puts the detail page's backdrop where jellyfin-web loads none, see
 * placeBackdrop.
 *
 * It splits the subtitle editor's track names (components/subtitleeditor):
 * Jellyfin writes each track as one line, "German - Standard - Erzwungen -
 * SUBRIP", with the file path below it for external tracks. The design
 * (Glacier Modals.dc.html, "Untertitel verwalten") shows the language as the
 * name and the rest as a quieter meta line, "Standard · Erzwungen · SUBRIP".
 * The path moves into the row's title; glacier.css hides its line.
 *
 * The player's audio and subtitle sheets get the same split, as the Android
 * TV app's track sheet: name, then the rest as badges, see splitSheetTracks.
 *
 * And it gives the image upload dialog (components/imageUploader) the
 * design's preview row ("Bild hochladen"): once Jellyfin has drawn the picked
 * image into its drop zone, a row with thumbnail, file name, pixel size and
 * file size follows the zone, which glacier.css then hides. Its x clears the
 * file input and fires `change`, which is how Jellyfin itself forgets a file.
 *
 * And a dialog without a title gets an "Abbrechen" button in its footer, see
 * addCancelToUntitledDialogs.
 *
 * And Quick Connect's six-digit code is split into glass fields, see
 * enhanceQuickConnect.
 *
 * And selection mode (components/multiSelect) gets the design's action bar
 * ("Auswahlmodus"), see enhanceSelectionBar.
 *
 * And it registers Glacier in Jellyfin Enhanced's theme table, see
 * registerWithJellyfinEnhanced.
 *
 * And the player gets the Android TV app's title block and clock, and its
 * skippable stretches hatched on the timeline, see enhancePlayerOsd.
 *
 * And ligature icons get their Lucide glyph, see markLigatureIcons.
 *
 * And the Live TV guide gets the Android TV app's line at the current time,
 * see markGuideNow.
 *
 * And the classic list pages get the library's name as a title, see
 * titleListPages.
 *
 * And a picture-less item's tile gets its type's icon, see
 * placeTypeIcon.
 */
(function () {
    "use strict";

    if (window.__glacierDetails) {
        return;
    }
    window.__glacierDetails = true;

    function currentItemId() {
        var hash = window.location.hash || "";
        if (hash.indexOf("#/details?") !== 0) {
            return null;
        }
        var match = /[?&]id=([0-9a-fA-F-]+)/.exec(hash);
        return match ? match[1] : null;
    }

    // ---- Detail page: the backdrop -----------------------------------------
    //
    // jellyfin-web 12 sets the global backdrop of a detail page only from
    // 1000px up in the desktop layout (renderBackdrop), and the mobile layout
    // draws it only into its own header band. This puts the same picture into
    // `.backdropContainer` in those cases, as `.glacier-backdrop`, which
    // glacier.css shades like Jellyfin's. Not in the TV layout.
    function backdropApplies() {
        var root = document.documentElement.classList;
        return !root.contains("layout-tv") && (root.contains("layout-mobile") || window.innerWidth < 1000);
    }

    // Same choice as Jellyfin's getItemBackdropImageUrl: the item's own
    // backdrop, else the one it inherits (an episode's or season's series).
    function backdropUrl(apiClient, item) {
        var id = null;
        var tag = null;
        if (item.BackdropImageTags && item.BackdropImageTags.length) {
            id = item.Id;
            tag = item.BackdropImageTags[0];
        } else if (item.ParentBackdropItemId && item.ParentBackdropImageTags && item.ParentBackdropImageTags.length) {
            id = item.ParentBackdropItemId;
            tag = item.ParentBackdropImageTags[0];
        }
        if (!id) {
            return "";
        }
        return apiClient.getScaledImageUrl(id, {
            type: "Backdrop",
            index: 0,
            tag: tag,
            maxWidth: Math.round(window.screen.width * (window.devicePixelRatio || 1)),
            quality: 80
        });
    }

    function placeBackdrop() {
        var container = document.querySelector(".backdropContainer");
        if (!container) {
            return;
        }
        var id = currentItemId();
        var own = container.querySelector(".glacier-backdrop");
        // The picture belongs to one item: Jellyfin's clearBackdrop() does
        // not always take it along.
        if (own && own.getAttribute("data-item") !== id) {
            own.remove();
            own = null;
        }
        if (!id || !backdropApplies()) {
            return;
        }
        var item = loadDetailItem(id);
        if (!item || !item.Id || item.Id.replace(/-/g, "") !== id.replace(/-/g, "")) {
            return;
        }
        var url = backdropUrl(window.ApiClient, item);
        if (!url) {
            return;
        }
        var css = "url(\"" + url.replace(/"/g, "%22") + "\")";
        // The mobile layout's backdrop module keeps clearing every
        // `.backdropImage` it finds, so the picture is an element of its own,
        // set again whenever it was cleared.
        if (own) {
            if (!own.style.backgroundImage || own.style.backgroundImage === "none") {
                own.style.backgroundImage = css;
            }
            return;
        }
        var showing = Array.prototype.some.call(container.children, function (child) {
            return child.style.backgroundImage && child.style.backgroundImage !== "none";
        });
        if (showing) {
            return;
        }
        var image = document.createElement("div");
        image.className = "displayingBackdropImage glacier-backdrop";
        image.style.backgroundImage = css;
        image.setAttribute("data-item", id);
        container.appendChild(image);
    }

    // ---- Main detail buttons: start scrolled to the left ------------------
    //
    // glacier.css turns the row scrollable (rather than wrapping) once it no
    // longer fits at phone width. Jellyfin's own focus manager can scroll a
    // later button into view on load (which button, and why, is Jellyfin's
    // own logic, not ours) - invisible while the row only wrapped, now a cut-
    // off Play button once the row scrolls instead (reported 2026-09-30).
    // Reset once per item, immediately and once more shortly after in case
    // that scroll lands after our own DOM-mutation pass; never touched again
    // afterwards, so a user's own swipe is left alone.
    var scrollResetId = null;
    var scrollResetTimer = null;
    function resetMainButtonsScroll() {
        var id = currentItemId();
        if (!id || id === scrollResetId) {
            return;
        }
        var row = document.querySelector(".itemDetailPage:not(.hide) .mainDetailButtons");
        if (!row) {
            return;
        }
        scrollResetId = id;
        row.scrollLeft = 0;
        clearTimeout(scrollResetTimer);
        scrollResetTimer = setTimeout(function () {
            var stillRow = document.querySelector(".itemDetailPage:not(.hide) .mainDetailButtons");
            if (stillRow && currentItemId() === id) {
                stillRow.scrollLeft = 0;
            }
        }, 400);
    }

    // Jellyfin rebuilds the list's innerHTML after every change, so a row
    // without the marker is always a fresh one.
    function splitSubtitleTracks() {
        var rows = document.querySelectorAll(".subtitleEditorDialog .subtitleList .listItem:not([data-glacier-track])");
        for (var i = 0; i < rows.length; i++) {
            var row = rows[i];
            row.setAttribute("data-glacier-track", "");
            var body = row.querySelector(".listItemBody");
            var name = body && body.firstElementChild;
            if (!name || name.classList.contains("secondary")) {
                continue;
            }
            var parts = name.textContent.split(" - ");
            var path = body.querySelector(".listItemBodyText.secondary");
            if (path) {
                row.title = path.textContent;
            }
            if (parts.length < 2) {
                continue;
            }
            name.textContent = parts[0];
            var meta = document.createElement("div");
            meta.className = "secondary listItemBodyText glacier-track-meta";
            meta.textContent = parts.slice(1).join(" · ");
            name.insertAdjacentElement("afterend", meta);
        }
    }

    // The player's audio and subtitle sheets list each track as one line,
    // "Deutsch - German - Standard - Erzwungen - SUBRIP". The Android TV
    // app's track sheet shows the language's flag, the name, and the rest as
    // badges at the end of the row. The rows are then rebuilt from their
    // stream once it is known (relabelTrackRow): name, quiet facts below
    // it, marks as pills. Only sheets opened from the player's
    // track buttons (or from a row of one, the secondary subtitles) are
    // split: other titled sheets (quality, "Play on") may carry " - " in a
    // plain name.
    var trackSheetOpenedAt = 0;
    document.addEventListener("click", function (event) {
        var target = event.target;
        if (target && target.closest && target.closest(".btnAudio, .btnSubtitles, .glacier-track-sheet")) {
            trackSheetOpenedAt = Date.now();
        }
    }, true);

    // The Android TV app's table (Languages in core/data Tracks.kt): ISO
    // 639-2 as the server reports it, bibliographic codes folded onto the
    // terminological ones, then the flag a viewer would expect for it. The
    // flags are its flag-icons set, served by the plugin at /Glacier/Flags.
    var BIBLIOGRAPHIC = {
        alb: "sqi", arm: "hye", baq: "eus", bur: "mya", chi: "zho", cze: "ces", dut: "nld", fre: "fra",
        geo: "kat", ger: "deu", gre: "ell", ice: "isl", mac: "mkd", may: "msa", per: "fas", rum: "ron",
        slo: "slk", wel: "cym"
    };
    // ISO 639-1 onto the table's 639-2 codes: Jellyfin Enhanced writes the
    // two-letter code for some items ("de", "ja"), the server the three.
    var TWO_LETTER = {
        af: "afr", am: "amh", ar: "ara", az: "aze", be: "bel", bg: "bul", bn: "ben", bs: "bos", ca: "cat",
        cs: "ces", cy: "cym", da: "dan", de: "deu", el: "ell", en: "eng", es: "spa", et: "est", eu: "eus",
        fa: "fas", fi: "fin", fr: "fra", ga: "gle", gl: "glg", he: "heb", hi: "hin", hr: "hrv", hu: "hun",
        hy: "hye", id: "ind", is: "isl", it: "ita", ja: "jpn", ka: "kat", kk: "kaz", km: "khm", kn: "kan",
        ko: "kor", lb: "ltz", lo: "lao", lt: "lit", lv: "lav", mk: "mkd", ml: "mal", mn: "mon", mr: "mar",
        ms: "msa", mt: "mlt", my: "mya", nb: "nob", ne: "nep", nl: "nld", nn: "nno", no: "nor", pl: "pol",
        pt: "por", ro: "ron", ru: "rus", si: "sin", sk: "slk", sl: "slv", so: "som", sq: "sqi", sr: "srp",
        sv: "swe", sw: "swa", ta: "tam", te: "tel", th: "tha", tl: "tgl", tr: "tur", uk: "ukr", ur: "urd",
        uz: "uzb", vi: "vie", zh: "zho", zu: "zul"
    };

    var FLAGS = {
        afr: "za", amh: "et", ara: "sa", aze: "az", bel: "by", ben: "bd", bos: "ba", bul: "bg", cat: "es-ct",
        ces: "cz", cym: "gb-wls", dan: "dk", deu: "de", ell: "gr", eng: "gb", est: "ee", eus: "es-pv",
        fas: "ir", fil: "ph", fin: "fi", fra: "fr", gle: "ie", glg: "es-ga", heb: "il", hin: "in", hrv: "hr",
        hun: "hu", hye: "am", ind: "id", isl: "is", ita: "it", jpn: "jp", kan: "in", kat: "ge", kaz: "kz",
        khm: "kh", kor: "kr", lao: "la", lav: "lv", lit: "lt", ltz: "lu", mal: "in", mar: "in", mkd: "mk",
        mlt: "mt", mon: "mn", msa: "my", mya: "mm", nep: "np", nld: "nl", nno: "no", nob: "no", nor: "no",
        pol: "pl", por: "pt", ron: "ro", rus: "ru", sin: "lk", slk: "sk", slv: "si", som: "so", spa: "es",
        sqi: "al", srp: "rs", swa: "ke", swe: "se", tam: "in", tel: "in", tgl: "ph", tha: "th", tur: "tr",
        ukr: "ua", urd: "pk", uzb: "uz", vie: "vn", yue: "hk", zho: "cn", zul: "za"
    };
    // Variants whose flag is not their region's own code.
    var REGION_FLAGS = {
        "spa-419": "mx", "zho-hant": "tw", "zho-hans": "cn"
    };

    // A language's flag; a variant ("CA", "Hant", from the tag or the
    // stream's name) brings its own flag when the set has one ("de-LI"
    // keeps Germany's).
    function languageFlag(code, variant) {
        var base = baseLanguage(code);
        var region = variant || tagVariant(code);
        if (region) {
            var lower = region.toLowerCase();
            if (REGION_FLAGS[base + "-" + lower]) {
                return REGION_FLAGS[base + "-" + lower];
            }
            if (COUNTRY_FLAGS.indexOf(lower) !== -1) {
                return lower;
            }
        }
        return FLAGS[base] || null;
    }

    // The countries in Web/flags, for variants that bring their own flag.
    var COUNTRY_FLAGS = [
        "al", "am", "ar", "at", "au", "az", "ba", "bd", "be", "bg", "br", "by", "ca", "ch", "cn", "cz", "de", "dk",
        "ee", "es", "et", "fi", "fr", "gb", "ge", "gr", "hk", "hr", "hu", "id", "ie", "il", "in", "ir", "is", "it",
        "jp", "ke", "kh", "kr", "kz", "la", "lk", "lt", "lu", "lv", "mk", "mm", "mn", "mt", "mx", "my", "nl", "no",
        "np", "ph", "pk", "pl", "pt", "ro", "rs", "ru", "sa", "se", "si", "sk", "so", "th", "tr", "tw", "ua", "us",
        "uz", "vn", "za"
    ];

    // The table's three-letter code of a language code or tag ("pt-BR",
    // "de", "ger" -> "por", "deu", "deu"). "pob" is what some tools write
    // for Brazilian Portuguese.
    function baseLanguage(code) {
        var base = (code || "").trim().toLowerCase().replace(/_/g, "-").split("-")[0];
        return TWO_LETTER[base] || BIBLIOGRAPHIC[base] || (base === "pob" ? "por" : base);
    }

    // The region or script of a tag ("pt-BR" -> "BR", "es-419" -> "419",
    // "zh-Hant" -> "Hant"), or null.
    function tagVariant(code) {
        var value = (code || "").trim().replace(/_/g, "-");
        if (value.toLowerCase() === "pob") {
            return "BR";
        }
        var parts = value.split("-").slice(1);
        for (var i = 0; i < parts.length; i++) {
            var part = parts[i];
            if (/^[a-z]{4}$/i.test(part)) {
                return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
            }
            if (/^([a-z]{2}|\d{3})$/i.test(part)) {
                return part.toUpperCase();
            }
        }
        return null;
    }

    // Variants of a language and the words stream names use for them
    // ("BTM CA", "Portuguese (Brazilian)"), as the TV app reads them
    // (Tracks.kt). Only words that fit the stream's language count: "CA"
    // on a French track is Canada. Two-letter codes only where they are no
    // everyday word ("CH" yes, "AT" no). Chinese names its script (user's
    // call); the first match wins.
    var REGIONS = {
        fra: [
            ["CA", ["canada", "canadian", "kanada", "kanadisch", "québec", "quebec", "québécois", "quebecois", "vfq", "ca"]],
            ["BE", ["belgique", "belgian", "belgium", "belgisch", "belgien", "vfb"]],
            ["CH", ["suisse", "swiss", "schweiz", "schweizer"]],
            ["FR", ["france", "frankreich", "parisian", "european", "vff", "fr"]]
        ],
        por: [
            ["BR", ["brazil", "brazilian", "brasil", "brasilien", "brasilianisch", "br"]],
            ["PT", ["portugal", "european", "europeu", "pt"]]
        ],
        spa: [
            ["AR", ["argentina", "argentine", "argentinian", "argentinien", "argentinisch", "rioplatense"]],
            ["419", ["latin america", "latin american", "latam", "latino", "lateinamerika", "lateinamerikanisch", "419", "la"]],
            ["MX", ["mexico", "méxico", "mexican", "mexikanisch", "mx"]],
            ["ES", ["spain", "españa", "castilian", "castellano", "kastilisch", "european", "es"]]
        ],
        eng: [
            ["US", ["american", "amerikanisch", "usa", "us"]],
            ["GB", ["british", "britisch", "uk", "gb"]],
            ["AU", ["australian", "australia", "australien", "australisch"]],
            ["CA", ["canadian", "canada", "kanada", "kanadisch"]]
        ],
        deu: [
            ["AT", ["austrian", "austria", "österreich", "österreichisch"]],
            ["CH", ["swiss", "schweiz", "schweizer", "schweizerdeutsch", "schwiizerdütsch", "ch"]]
        ],
        nld: [
            ["BE", ["flemish", "vlaams", "flämisch", "belgian", "belgium", "belgië", "belgien", "belgisch", "be"]]
        ],
        zho: [
            ["Hant", ["traditional", "traditionell", "hant", "繁體", "繁体"]],
            ["Hans", ["simplified", "vereinfacht", "hans", "简体", "簡體"]],
            ["TW", ["taiwan", "tw"]],
            ["HK", ["hong kong", "hongkong", "hk"]],
            ["CN", ["mainland", "cn"]]
        ]
    };

    var CANTONESE_WORDS = ["cantonese", "kantonesisch", "yue", "粵語", "粤语"];

    // A stream's language and variant: from its tag, else from its name. A
    // Chinese track named Cantonese is in Cantonese ("yue").
    function trackLanguage(stream) {
        var code = (stream && stream.Language) || "";
        var title = (stream && stream.Title) || "";
        if (baseLanguage(code) === "zho" && hasWord(title, CANTONESE_WORDS)) {
            code = "yue";
        }
        var variant = tagVariant(code);
        if (!variant) {
            var regions = REGIONS[baseLanguage(code)] || [];
            for (var i = 0; i < regions.length && !variant; i++) {
                if (hasWord(title, regions[i][1])) {
                    variant = regions[i][0];
                }
            }
        }
        return { code: code, variant: variant };
    }

    // The words that named a variant, so the facts leave them out.
    function regionWords(code, variant) {
        var regions = REGIONS[baseLanguage(code)] || [];
        for (var i = 0; i < regions.length; i++) {
            if (regions[i][0] === variant) {
                return regions[i][1];
            }
        }
        return [];
    }

    // Whole words in stream names, found without a RegExp per word: the TV
    // app saw that compiling one per word and track held its track sheet back
    // for seconds on a Fire TV. As in the TV app (Tracks.kt), case and accents
    // do not count ("forcé" is "FORCE"), digits are part of a word ("ch" is
    // not in "6ch"), and a space or hyphen in a word also matches other joins
    // or none ("sing along" finds "Sing-Along" and "Singalong").
    var WORD_CHAR = /[\p{L}\p{N}]/u;
    var MARKS = /^\p{Mn}+$/u;
    var JOINS = " -_.";

    // One character without case and accents: "É" is "e".
    function foldChar(c) {
        var plain = c.normalize("NFD");
        var base = plain.length > 1 && MARKS.test(plain.slice(1)) ? plain.charAt(0) : c;
        var lower = base.toLowerCase();
        return lower.length === 1 ? lower : base;
    }

    // The text folded character by character, so its positions stay those of the text.
    function foldAll(text) {
        var out = "";
        for (var i = 0; i < text.length; i++) {
            out += foldChar(text.charAt(i));
        }
        return out;
    }

    // The end of the word matched at start in the folded text, or -1.
    function matchAt(folded, start, word) {
        var t = start;
        var w = 0;
        while (w < word.length) {
            if (JOINS.indexOf(word.charAt(w)) !== -1) {
                while (w < word.length && JOINS.indexOf(word.charAt(w)) !== -1) {
                    w++;
                }
                while (t < folded.length && JOINS.indexOf(folded.charAt(t)) !== -1) {
                    t++;
                }
                continue;
            }
            if (t >= folded.length || folded.charAt(t) !== foldChar(word.charAt(w))) {
                return -1;
            }
            t++;
            w++;
        }
        return t > start ? t : -1;
    }

    // Where the word next stands as a whole word in the folded text from
    // "from" on: [start, end], or null.
    function wordAt(folded, word, from) {
        for (var start = from; start < folded.length; start++) {
            if (start > 0 && WORD_CHAR.test(folded.charAt(start - 1))) {
                continue;
            }
            var end = matchAt(folded, start, word);
            if (end !== -1 && (end >= folded.length || !WORD_CHAR.test(folded.charAt(end)))) {
                return [start, end];
            }
        }
        return null;
    }

    function hasWord(text, words) {
        if (!text) {
            return false;
        }
        var folded = foldAll(text);
        return words.some(function (word) { return wordAt(folded, word, 0) !== null; });
    }

    // The text with every whole-word match replaced by a space.
    function replaceWord(text, word) {
        var folded = foldAll(text);
        var out = "";
        var from = 0;
        var found = wordAt(folded, word, 0);
        while (found) {
            out += text.slice(from, found[0]) + " ";
            from = found[1];
            found = wordAt(folded, word, from);
        }
        return out + text.slice(from);
    }

    // The language's name in the client's language and in English: Jellyfin
    // repeats it as a part of the line ("- German -"), which the flag says.
    function languageNames(code) {
        var names = [];
        if (!window.Intl || !Intl.DisplayNames) {
            return names;
        }
        [document.documentElement.lang || "en", "en"].forEach(function (locale) {
            try {
                var name = new Intl.DisplayNames([locale], { type: "language" }).of(baseLanguage(code));
                if (name) {
                    names.push(name.toLowerCase());
                }
            } catch (e) {
                // An unknown code or locale: nothing to compare with.
            }
        });
        return names;
    }

    function playingStreams() {
        if (osdItem && osdItem.MediaStreams) {
            return Promise.resolve(osdItem.MediaStreams);
        }
        var apiClient = window.ApiClient;
        if (!apiClient || typeof apiClient.getSessions !== "function") {
            return Promise.resolve([]);
        }
        return apiClient.getSessions({ deviceId: apiClient.deviceId() }).then(function (sessions) {
            var session = (sessions || []).filter(function (s) { return s.NowPlayingItem; })[0];
            return (session && session.NowPlayingItem.MediaStreams) || [];
        });
    }

    // An audio or subtitle row in the player's sheet is rebuilt from its
    // stream, as the detail page's picker: the language in the client's
    // language, the quieter facts as a second line ("SRT · Standard"), and
    // only the marks as pills (Erzwungen, SDH). Jellyfin's own line stays as
    // the row's title.
    function relabelTrackRow(row, stream) {
        var text = row.querySelector(".actionSheetItemText");
        var body = row.querySelector(".actionsheetListItemBody");
        if (!text || !body || !stream || (stream.Type !== "Subtitle" && stream.Type !== "Audio") ||
            text.hasAttribute("data-glacier-track")) {
            return;
        }
        var parts = trackParts(stream);
        if (!parts.name) {
            return;
        }
        text.setAttribute("data-glacier-track", "");
        text.textContent = parts.name;
        body.classList.add("glacier-sheet-track");
        Array.prototype.forEach.call(body.querySelectorAll(".glacier-sheet-badge"), function (node) {
            node.remove();
        });
        if (parts.meta.length) {
            var lines = document.createElement("span");
            lines.className = "glacier-sheet-text";
            text.insertAdjacentElement("beforebegin", lines);
            lines.appendChild(text);
            var meta = document.createElement("span");
            meta.className = "glacier-sheet-meta";
            meta.textContent = parts.meta.join(" · ");
            lines.appendChild(meta);
        }
        parts.marks.forEach(function (mark) {
            var badge = document.createElement("span");
            badge.className = "glacier-sheet-badge";
            badge.textContent = mark;
            body.appendChild(badge);
        });
    }

    function addSheetFlags(sheet) {
        playingStreams().then(function (streams) {
            var byIndex = {};
            streams.forEach(function (stream) {
                byIndex[stream.Index] = stream;
            });
            var rows = sheet.querySelectorAll(".actionSheetMenuItem[data-id]");
            for (var i = 0; i < rows.length; i++) {
                var stream = byIndex[rows[i].getAttribute("data-id")];
                relabelTrackRow(rows[i], stream);
                var language = stream ? trackLanguage(stream) : { code: "", variant: null };
                var flag = languageFlag(language.code, language.variant);
                var body = rows[i].querySelector(".actionsheetListItemBody");
                if (!flag || !body || body.querySelector(".glacier-sheet-flag")) {
                    continue;
                }
                body.classList.add("glacier-sheet-track");
                var frame = document.createElement("span");
                frame.className = "glacier-sheet-flag";
                var img = document.createElement("img");
                img.alt = "";
                img.src = window.ApiClient.getUrl("Glacier/Flags/" + flag);
                frame.appendChild(img);
                body.insertBefore(frame, body.firstChild);
                var names = languageNames(language.code.toLowerCase());
                Array.prototype.forEach.call(body.querySelectorAll(".glacier-sheet-badge"), function (badge) {
                    if (names.indexOf(badge.textContent.trim().toLowerCase()) !== -1) {
                        badge.remove();
                    }
                });
            }
        }, function () {
            // No flags then; names and badges stay.
        });
    }

    // ---- Detail page: video line and audio languages ----------------------
    //
    // Jellyfin's "Video" option is the stream's DisplayTitle, which starts
    // with the file's title tag when it has one - for a scene release the
    // whole file name. The option is rewritten from the stream's own fields
    // (resolution, codec, dynamic range) as the Android TV app's video
    // line; the original text stays as the row's tooltip. Jellyfin rebuilds
    // the options on a version change, so an option without the marker is
    // a fresh one.
    var detailItemId = null;
    var detailItem = null;

    function loadDetailItem(id) {
        if (id === detailItemId) {
            return detailItem;
        }
        var apiClient = window.ApiClient;
        if (!apiClient || typeof apiClient.getItem !== "function") {
            return null;
        }
        detailItemId = id;
        detailItem = null;
        fetchDetailItem(id);
        return null;
    }

    function fetchDetailItem(id) {
        var apiClient = window.ApiClient;
        apiClient.getItem(apiClient.getCurrentUserId(), id).then(function (item) {
            if (detailItemId === id) {
                detailItem = item;
                schedule();
            }
        }, function () {
            // Jellyfin's own text stays.
        });
    }

    // Jellyfin's own steps (MediaStream.GetResolutionText), by width first:
    // a 1920x800 scope film is still 1080p.
    function resolutionText(stream) {
        var width = stream.Width || 0;
        var height = stream.Height || 0;
        var scan = stream.IsInterlaced ? "i" : "p";
        if (width >= 3800 || height >= 2000) {
            return "4K";
        }
        if (width >= 2500 || height >= 1400) {
            return "1440" + scan;
        }
        if (width >= 1800 || height >= 1000) {
            return "1080" + scan;
        }
        if (width >= 1200 || height >= 700) {
            return "720" + scan;
        }
        if (width >= 700 || height >= 560) {
            return (height >= 560 ? "576" : "480") + scan;
        }
        return height ? height + scan : "";
    }

    var VIDEO_CODECS = {
        h264: "H.264", avc: "H.264", hevc: "HEVC", h265: "HEVC", av1: "AV1", vp9: "VP9", vp8: "VP8",
        mpeg2video: "MPEG-2", mpeg4: "MPEG-4", vc1: "VC-1", msmpeg4v3: "DivX", theora: "Theora"
    };
    // The TV app's range names (rangeText in PlayerStats.kt), Dolby Vision
    // with its profile.
    function rangeText(stream) {
        var dv = "Dolby Vision" + (stream.DvProfile ? " P" + stream.DvProfile : "");
        switch (stream.VideoRangeType) {
            case "SDR": return "SDR";
            case "HDR10": return "HDR10";
            case "HDR10Plus": return "HDR10+";
            case "HLG": return "HLG";
            case "DOVI": return dv;
            case "DOVIWithHDR10": return dv + " · HDR10";
            case "DOVIWithHLG": return dv + " · HLG";
            case "DOVIWithSDR": return dv + " · SDR";
            case "DOVIWithHDR10Plus": return dv + " · HDR10+";
            case "DOVIWithEL":
            case "DOVIWithELHDR10Plus": return dv + " (EL)";
            default: return stream.VideoRange && stream.VideoRange !== "Unknown" ? stream.VideoRange : "";
        }
    }

    function videoText(stream) {
        var codec = (stream.Codec || "").toLowerCase();
        var parts = [
            resolutionText(stream),
            VIDEO_CODECS[codec] || codec.toUpperCase(),
            rangeText(stream)
        ].filter(function (part) { return part; });
        return parts.length >= 2 ? parts.join(" · ") : null;
    }

    function selectedMediaSource(page, item) {
        var source = page.querySelector("select.selectSource");
        var sourceId = source && source.value;
        var sources = item.MediaSources || [];
        return sources.filter(function (s) { return s.Id === sourceId; })[0] || sources[0] || null;
    }

    function streamsByIndex(mediaSource, type) {
        var byIndex = {};
        ((mediaSource && mediaSource.MediaStreams) || []).forEach(function (stream) {
            if (stream.Type === type) {
                byIndex[stream.Index] = stream;
            }
        });
        return byIndex;
    }

    // The TV app's sourceAudioText: "DTS-HD MA 5.1" - the profile names DTS
    // and Atmos variants better than the codec.
    var AUDIO_CODECS = {
        truehd: "TrueHD", dts: "DTS", dca: "DTS", opus: "Opus", vorbis: "Vorbis", eac3: "EAC3", ac3: "AC3",
        aac: "AAC", flac: "FLAC", mp3: "MP3"
    };

    // The format without its channels: "DTS-HD MA", "TrueHD Atmos".
    function audioCodecText(stream) {
        var codec = (stream.Codec || "").toLowerCase();
        var profile = (stream.Profile || "").trim();
        var name = AUDIO_CODECS[codec] || (codec.indexOf("pcm") === 0 ? "PCM" : codec.toUpperCase());
        if (profile && (codec === "dts" || codec === "dca")) {
            name = profile;
        } else if (/atmos/i.test(profile)) {
            name += " Atmos";
        }
        return name;
    }

    function audioText(stream) {
        var name = audioCodecText(stream);
        var channels = "";
        if (stream.Channels > 0) {
            channels = stream.Channels >= 5 ? (stream.Channels - 1) + ".1" : stream.Channels + ".0";
        }
        return [name, channels].filter(function (part) { return part; }).join(" ");
    }

    // The TV app's subtitleFormat.
    var SUBTITLE_FORMATS = {
        subrip: "SRT", srt: "SRT", ass: "ASS", ssa: "SSA", pgssub: "PGS", pgs: "PGS", hdmv_pgs_subtitle: "PGS",
        dvdsub: "VobSub", dvd_subtitle: "VobSub", vobsub: "VobSub", webvtt: "WebVTT", vtt: "WebVTT", mov_text: "TX3G"
    };

    function subtitleText(stream) {
        var codec = (stream.Codec || "").toLowerCase();
        return SUBTITLE_FORMATS[codec] || codec.toUpperCase();
    }

    // An audio track as one row, as subtitleParts: its language; below it
    // the format ("DTS-HD MA 5.1"), the stream's name where it says more
    // (the TV app's trackBadges: "Commentary", not "DTS 5.1 @ 768 kbps" or
    // "Stereo"), external, default. Audio has no marks.
    // Commentary is a mark, as forced is for subtitles (user's call).
    // Jellyfin has no field for it, so only the stream's name tells.
    // The word lists are the TV app's (Tracks.kt), in the languages
    // subtitles come in most.
    var COMMENTARY_WORDS = [
        "director's commentary", "commentary", "audiokommentar", "kommentar", "commentaire", "commentaires",
        "comentario", "comentarios", "comentário", "comentários", "commento", "commenti", "commentaar", "komentarz",
        "komentář", "kommentár", "комментарий", "комментарии", "yorum"
    ];
    // Audio description, the same way.
    var DESCRIPTION_WORDS = [
        "audio descriptions", "audio description", "descriptive audio", "descriptive", "described", "visually impaired",
        "audiodeskription", "sehbehindert", "hörfilmfassung", "hörfilm", "ad", "description audio", "audiodescripción",
        "audiodescrizione", "audiodescrição", "audiodescriptie", "syntolkning", "synstolkning", "synstolking",
        "kuvailutulkkaus", "audiodeskrypcja", "audiopopis", "тифлокомментарий", "sesli betimleme"
    ];

    function audioParts(stream) {
        var strings = detailStrings();
        var language = trackLanguage(stream);
        var commentary = hasWord(stream.Title, COMMENTARY_WORDS);
        // The format is in the facts already: "BTM TrueHD Atmos" says "BTM".
        var codec = audioCodecText(stream);
        var known = languageNames(language.code.toLowerCase())
            .concat(regionWords(language.code, language.variant), ["stereo", "mono", "surround"], [codec], codec.split(" "));
        if (commentary) {
            known = known.concat(COMMENTARY_WORDS);
        }
        var described = hasWord(stream.Title, DESCRIPTION_WORDS);
        if (described) {
            known = known.concat(DESCRIPTION_WORDS);
        }
        var title = cleanTrackTitle(stream.Title, known);
        if (/\d/.test(title) || (title.match(/\p{L}/gu) || []).length < 3) {
            title = "";
        }
        var format = audioText(stream);
        var name = localLanguageName(language.code, language.variant);
        if (!name) {
            name = title || format;
            if (name === title) {
                title = "";
            } else {
                format = "";
            }
        }
        var meta = [format, title, stream.IsExternal ? strings.external : "", stream.IsDefault ? strings.standard : ""];
        return {
            name: name,
            meta: meta.filter(function (part) { return part; }),
            marks: [commentary ? strings.commentary : "", described ? strings.audioDescription : ""]
                .filter(function (mark) { return mark; })
        };
    }

    function trackParts(stream) {
        return stream.Type === "Audio" ? audioParts(stream) : subtitleParts(stream);
    }

    // Forced, as the TV app reads it (Tracks.kt): the stream's flag, or its
    // name when only that says so ("German Forced", "Signs & Songs",
    // "Schild- und Liedtext"). The words for "forced" itself leave the facts.
    var FORCED_LABELS = [
        "forced", "erzwungen", "forcé", "forcés", "forcée", "forcées", "forzados", "forzadas", "forzado", "forzada",
        "forzati", "forzate", "forzato", "forçadas", "forçados", "forçada", "forçado", "geforceerd", "geforceerde",
        "tvingad", "tvingade", "tvungen", "tvungne", "pakotettu", "pakotetut", "wymuszone", "wymuszony", "vynucené",
        "kényszerített", "форсированные", "принудительные", "zorunlu", "強制", "强制"
    ];
    var FORCED_WORDS = FORCED_LABELS.concat(["signs", "schild", "schilder", "panneaux", "carteles", "cartelli", "letreiros"]);

    function isForced(stream) {
        return !!stream && stream.Type === "Subtitle" && (stream.IsForced || hasWord(stream.Title, FORCED_WORDS));
    }

    var SDH_WORDS = [
        "sdh", "hearing impaired", "deaf and hard of hearing", "hard of hearing", "hörgeschädigt", "hörgeschädigte",
        "gehörlose", "malentendants", "sourds et malentendants", "para sordos", "sordos", "non udenti", "sordi",
        "surdos", "para surdos", "slechthorenden", "doven en slechthorenden", "hörselskadade", "hørehæmmede",
        "hørselshemmede", "kuulovammaiset", "kuulovammaisille", "niesłyszących", "dla niesłyszących", "neslyšící",
        "pro neslyšící", "siketek", "hallássérültek", "для слабослышащих", "слабослышащих", "işitme engelli"
    ];
    // Song lyrics to sing along to. A forced track with the songs' lines is
    // still the forced track.
    var SING_ALONG_WORDS = [
        "sing along", "sing a long", "karaoke", "lyrics", "songtext", "songtexte", "liedtext", "liedtexte", "mitsingen",
        "paroles", "letras", "testi delle canzoni", "songteksten", "meezingen", "sångtexter", "歌詞", "歌词"
    ];
    // Words that only say a subtitle track is the full one, not the forced one.
    var FULL_WORDS = [
        "full", "vollständig", "komplett", "complet", "complets", "completos", "completas", "completo", "completa",
        "completi", "complete", "volledig", "fullständig", "fuld", "fullstendig", "täydellinen", "pełne", "úplné", "полные"
    ];

    function isSingAlong(stream) {
        return stream.Type === "Subtitle" && !isForced(stream) && hasWord(stream.Title, SING_ALONG_WORDS);
    }
    // Closed captions are a mark of their own: the name, or captions
    // carried in the video ("eia_608").
    var CC_WORDS = ["closed captions", "closed caption", "cc"];
    var CAPTION_CODECS = ["eia_608", "eia_708", "cc_dec"];

    function isClosedCaptions(stream) {
        return stream.Type === "Subtitle" &&
            (hasWord(stream.Title, CC_WORDS) || CAPTION_CODECS.indexOf((stream.Codec || "").toLowerCase()) !== -1);
    }

    // The server's hearing impaired flag on a track named CC means its
    // closed captions.
    function isHearingImpaired(stream) {
        return (!!stream.IsHearingImpaired && !isClosedCaptions(stream)) || hasWord(stream.Title, SDH_WORDS);
    }

    // The TV app's cleanTrackTitle: the stream's own name without what the
    // row already says (language, forced, SDH), empty brackets and stray
    // separators; "" when nothing is left ("German-Forced", "SDH").
    function cleanTrackTitle(title, known) {
        var text = title || "";
        known.forEach(function (word) {
            if (word) {
                text = replaceWord(text, word);
            }
        });
        return text.replace(/[(\[]\s*[)\]]/g, " ")
            .replace(/[()\[\]]/g, " ")
            .replace(/\s+/g, " ")
            .replace(/^[\s\-_·,\/|:.]+|[\s\-_·,\/|:.]+$/g, "");
    }

    // A subtitle track as one row: its language in the client's language;
    // the quieter facts after it - the stream's name where it says more
    // (the TV app's badge, "CR/ASS"), the format unless that name has it,
    // external, default; and only the marks as pills (user's call).
    function subtitleParts(stream) {
        var strings = detailStrings();
        var forced = isForced(stream);
        var sdh = isHearingImpaired(stream);
        var cc = isClosedCaptions(stream);
        var singAlong = isSingAlong(stream);
        var language = trackLanguage(stream);
        // "Full" / "Vollständig" only says the track is not the forced one,
        // which the missing mark already says.
        var known = languageNames(language.code.toLowerCase())
            .concat(regionWords(language.code, language.variant), FORCED_LABELS, FULL_WORDS);
        if (sdh) {
            known = known.concat(SDH_WORDS);
        }
        if (cc) {
            known = known.concat(CC_WORDS);
        }
        if (singAlong) {
            known = known.concat(SING_ALONG_WORDS);
        }
        var title = cleanTrackTitle(stream.Title, known);
        var format = subtitleText(stream);
        var name = localLanguageName(language.code, language.variant);
        var meta = [];
        if (!name) {
            // Without a language the stream's name, else the format, leads.
            name = title || format;
            if (name === title) {
                title = "";
            } else {
                format = "";
            }
        }
        if (title) {
            meta.push(title);
        }
        if (format && !(title && title.toLowerCase().indexOf(format.toLowerCase()) !== -1)) {
            meta.push(format);
        }
        if (stream.IsExternal) {
            meta.push(strings.external);
        }
        if (stream.IsDefault) {
            meta.push(strings.standard);
        }
        return {
            name: name,
            meta: meta,
            marks: [forced ? strings.forced : "", sdh ? strings.hearingImpaired : "", cc ? strings.closedCaptions : "",
                singAlong ? strings.singAlong : ""]
                .filter(function (mark) { return mark; })
        };
    }

    // A picker option: the name, the facts as its second line, the marks
    // as pills (glacier-selects.js draws them).
    function describeTrack(stream) {
        var parts = trackParts(stream);
        if (!parts.name) {
            return null;
        }
        return {
            text: parts.name,
            meta: parts.meta.join(" · "),
            pills: parts.marks,
            flag: (function (language) { return languageFlag(language.code, language.variant); })(trackLanguage(stream))
        };
    }

    // A language's name in the client's language ("ger", "de" ->
    // "Deutsch"); with a variant "Französisch (Kanada)". The country the
    // language's flag stands for needs no name: "Französisch", not
    // "Französisch (Frankreich)".
    function localLanguageName(code, variant) {
        var value = (code || "").toLowerCase();
        if (!value || !window.Intl || !Intl.DisplayNames) {
            return null;
        }
        var base = baseLanguage(value);
        var region = variant || tagVariant(value);
        if (region && region.toLowerCase() === FLAGS[base]) {
            region = null;
        }
        try {
            var names = new Intl.DisplayNames([document.documentElement.lang || "en"], { type: "language", languageDisplay: "standard" });
            var tag = region ? base + "-" + region : base;
            var name = names.of(tag);
            if (region && (!name || name.toLowerCase() === tag.toLowerCase())) {
                tag = base;
                name = names.of(base);
            }
            return name && name.toLowerCase() !== tag.toLowerCase() ? name.charAt(0).toLocaleUpperCase() + name.slice(1) : null;
        } catch (e) {
            return null;
        }
    }

    var DETAIL_STRINGS = {
        de: { resumeLeft: "Fortsetzen · noch {0} Min.", fromStart: "Von Anfang", hours: "{0} Std. {1} Min.", minutes: "{0} Min.", forced: "Erzwungen", hearingImpaired: "Hörgeschädigt", closedCaptions: "CC", singAlong: "Sing-Along", commentary: "Kommentar", audioDescription: "Audiodeskription", standard: "Standard", external: "Extern" },
        en: { resumeLeft: "Resume · {0} min left", fromStart: "From start", hours: "{0} h {1} min", minutes: "{0} min", forced: "Forced", hearingImpaired: "SDH", closedCaptions: "CC", singAlong: "Sing-along", commentary: "Commentary", audioDescription: "Audio description", standard: "Default", external: "External" }
    };

    function detailStrings() {
        return /^de\b/i.test(document.documentElement.lang || "") ? DETAIL_STRINGS.de : DETAIL_STRINGS.en;
    }

    // Rewrites a track select's options from the streams' own fields: the
    // language in the client's language with its flag, then the format and
    // the track's marks as pills (glacier-selects.js draws them in the box
    // and the menu rows) - the player's track sheet row. New option
    // elements, not new text: glacier-selects.js
    // watches the select's children and rebuilds its menu from them; an
    // option without the marker is one Jellyfin rendered again (a version
    // change). Jellyfin's own text stays as the option's tooltip.
    function relabelSelect(select, byIndex, describe) {
        if (!select || !select.options.length || select.options[0].hasAttribute("data-glacier-track")) {
            return;
        }
        var options = Array.prototype.map.call(select.options, function (option) {
            var next = document.createElement("option");
            next.value = option.value;
            next.selected = option.selected;
            next.textContent = option.text;
            next.title = option.text;
            next.setAttribute("data-glacier-track", "");
            var stream = byIndex[option.value];
            var label = stream && describe(stream);
            if (label) {
                next.textContent = label.text;
                if (label.meta) {
                    next.setAttribute("data-glacier-meta", label.meta);
                }
                if (label.pills && label.pills.length) {
                    next.setAttribute("data-glacier-pills", label.pills.join("|"));
                }
                if (label.flag) {
                    next.setAttribute("data-glacier-flag", label.flag);
                }
            }
            return next;
        });
        var selectedIndex = select.selectedIndex;
        select.replaceChildren.apply(select, options);
        select.selectedIndex = selectedIndex;
    }

    function relabelTracks(page, item) {
        var mediaSource = selectedMediaSource(page, item);
        if (!mediaSource) {
            return;
        }
        relabelSelect(page.querySelector("select.selectVideo"), streamsByIndex(mediaSource, "Video"), function (stream) {
            var text = videoText(stream);
            return text ? { text: text } : null;
        });
        relabelSelect(page.querySelector("select.selectAudio"), streamsByIndex(mediaSource, "Audio"), describeTrack);
        relabelSelect(page.querySelector("select.selectSubtitles"), streamsByIndex(mediaSource, "Subtitle"), describeTrack);
    }

    // The video format as the TV app's facts row shows it: a FactBadge at the
    // end of the meta line ("1080p · H.264 · SDR"), not a picker row of its
    // own. Jellyfin renders the meta line again by innerHTML, so the badge is
    // put back on every pass.
    function placeTechBadge(page, item) {
        var misc = page.querySelector(".detailRibbon .itemMiscInfo-primary");
        var mediaSource = selectedMediaSource(page, item);
        if (!misc || !mediaSource) {
            return;
        }
        var videoSelect = page.querySelector("select.selectVideo");
        var videos = streamsByIndex(mediaSource, "Video");
        var stream = (videoSelect && videos[videoSelect.value]) || videos[Object.keys(videos)[0]];
        var text = stream ? videoText(stream) : null;
        var badge = misc.querySelector(".glacier-tech-badge");
        if (!text) {
            if (badge) {
                badge.remove();
            }
            return;
        }
        if (!badge) {
            badge = document.createElement("span");
            badge.className = "glacier-tech-badge";
            misc.insertBefore(badge, misc.querySelector(".mediaInfoItem-audioLanguage"));
        }
        if (badge.textContent !== text) {
            badge.textContent = text;
        }
    }

    function childBlock(content, className) {
        var block = content.querySelector(":scope > ." + className);
        if (!block) {
            block = document.createElement("div");
            block.className = className;
        }
        return block;
    }

    function moveInto(page, target, selectors) {
        selectors.forEach(function (selector) {
            var part = page.querySelector(selector);
            if (part && part.parentNode !== target) {
                target.appendChild(part);
            }
        });
    }

    // The content column in the TV app's order: the plot (tagline, overview
    // and its toggle - Jellyfin finds the toggle through the overview's
    // parent, so the three move together), then one row of actions and track
    // chips (not in the TV layout), then credits, tags, links and a person's
    // facts. Jellyfin finds each of these by class or id within the page.
    function arrangeDetailPage(page) {
        var content = page.querySelector(".detailSectionContent");
        if (!content) {
            return;
        }
        var block = content.querySelector(":scope > .glacier-overview-block");
        if (!block) {
            var anchor = content.querySelector(":scope > .tagline, :scope > .overview");
            if (!anchor) {
                return;
            }
            block = childBlock(content, "glacier-overview-block");
            content.insertBefore(block, anchor);
        }
        moveInto(content, block, [":scope > .tagline", ":scope > .overview", ":scope > .overview-controls"]);

        var details = childBlock(content, "glacier-details");
        if (!details.parentNode) {
            block.insertAdjacentElement("afterend", details);
        }
        moveInto(page, details, [".itemDetailsGroup", ".itemTags", ".itemExternalLinks",
            "#itemBirthday", "#itemBirthLocation", "#itemDeathDate", "#seriesAirTime"]);

        if (!document.documentElement.classList.contains("layout-tv")) {
            var actions = childBlock(content, "glacier-actions");
            if (!actions.parentNode) {
                block.insertAdjacentElement("afterend", actions);
            }
            moveInto(page, actions, [".mainDetailButtons", ".trackSelections"]);
        }
        orderButtons(page);

        // Jellyfin decides once, while rendering, whether the overview is cut
        // off and shows "Mehr anzeigen" only then - at that moment the page
        // may still be hidden or clamped differently, and the toggle stayed
        // hidden under a cut-off text. Its click handler is always attached,
        // so the toggle follows the text as it is now laid out; an expanded
        // overview (no clamp class) keeps its "Weniger anzeigen".
        var text = block.querySelector(":scope > .overview");
        var expand = block.querySelector(".overview-expand");
        if (text && expand && text.classList.contains("detail-clamp-text") && text.offsetHeight) {
            var clipped = text.scrollHeight - text.offsetHeight > 2;
            if (expand.classList.contains("hide") === clipped) {
                expand.classList.toggle("hide", !clipped);
            }
        }
    }

    // Play, from start, favourite, watched, then Jellyfin's others. Moved in
    // the document, not by CSS order, so the keyboard follows what is seen.
    function orderButtons(page) {
        var row = page.querySelector(".mainDetailButtons");
        if (!row || row.hasAttribute("data-glacier-ordered")) {
            return;
        }
        row.setAttribute("data-glacier-ordered", "");
        // Jellyfin also rewrites a button's title or shows one without
        // touching the tree, possibly after the rest of the page.
        new MutationObserver(schedule).observe(row, { subtree: true, attributes: true, attributeFilter: ["title", "class"] });
        var after = row.querySelector(".btnReplay") || row.querySelector(".btnPlay");
        [".btnUserRating", ".btnPlaystate"].forEach(function (selector) {
            var button = row.querySelector(selector);
            if (after && button) {
                after.insertAdjacentElement("afterend", button);
                after = button;
            }
        });
    }

    function setText(node, property, value) {
        if (node[property] !== value) {
            node[property] = value;
        }
    }

    function fill(text) {
        var values = arguments;
        return text.replace(/\{(\d)\}/g, function (_, index) { return values[Number(index) + 1]; });
    }

    // Jellyfin's "1h 52m", age rating and community rating as the TV app's
    // facts line writes them ("1 Std. 52 Min.", "12+", "6,9"). Only the text
    // changes: Jellyfin renders the line again and others append to it.
    function formatFacts(page) {
        var strings = detailStrings();
        var facts = page.querySelectorAll(".itemMiscInfo > .mediaInfoItem");
        Array.prototype.forEach.call(facts, function (fact) {
            var node = fact.lastChild;
            if (!node || node.nodeType !== Node.TEXT_NODE) {
                return;
            }
            var value = node.nodeValue.trim();
            if (fact.className === "mediaInfoItem" && !fact.children.length) {
                var runtime = /^(?:(\d+)h)?\s*(?:(\d+)m)?$/.exec(value);
                if (value && runtime) {
                    var minutes = Number(runtime[1] || 0) * 60 + Number(runtime[2] || 0);
                    // Isolated: the English fallback in a right-to-left line.
                    setText(node, "nodeValue", "\u2068" + (minutes >= 60
                        ? fill(strings.hours, Math.floor(minutes / 60), minutes % 60)
                        : fill(strings.minutes, minutes)) + "\u2069");
                }
            } else if (fact.classList.contains("mediaInfoOfficialRating")) {
                var german = /^(?:FSK|DE)[\s-]*(\d{1,2})$/i.exec(value);
                if (german) {
                    setText(node, "nodeValue", german[1] + "+");
                }
            } else if (fact.classList.contains("starRatingContainer") && /^\d+(\.\d+)?$/.test(value)) {
                try {
                    setText(node, "nodeValue", Number(value).toLocaleString((document.documentElement.lang || "en").replace("_", "-"),
                        { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
                } catch (e) {
                    // Jellyfin's own number stays.
                }
            }
        });
    }

    // Jellyfin leaves the tile of a picture-less item empty (data-src="").
    // It takes the type's icon, as the library's placeholder cards do.
    var TYPE_ICONS = {
        Movie: "movie", Video: "videocam", MusicVideo: "music_video", Trailer: "movie",
        Series: "tv", Season: "tv", Episode: "tv",
        Program: "live_tv", TvChannel: "live_tv", LiveTvChannel: "live_tv", Recording: "live_tv",
        Book: "book", AudioBook: "audiotrack", Audio: "audiotrack", MusicAlbum: "album",
        MusicArtist: "person", Person: "person",
        Photo: "photo", PhotoAlbum: "photo_album", Playlist: "queue_music"
    };

    function placeTypeIcon(page, item) {
        var box = page.querySelector(".detailImageContainer .cardImageContainer");
        if (!box) {
            return;
        }
        var icon = box.querySelector(":scope > .glacier-type-icon");
        var empty = item && !box.getAttribute("data-src") && !box.style.backgroundImage;
        if (!empty) {
            if (icon) {
                icon.remove();
            }
            return;
        }
        var name = TYPE_ICONS[item.Type] || "folder";
        var className = "material-icons cardImageIcon glacier-type-icon " + name;
        if (!icon) {
            icon = document.createElement("span");
            icon.setAttribute("aria-hidden", "true");
            box.appendChild(icon);
        }
        setText(icon, "className", className);
    }

    // With a position to resume from (Jellyfin then shows its replay button),
    // that button is "From start", and a film's or episode's play button says
    // what is left. Jellyfin's titles stay everywhere else.
    function labelButtons(page, item) {
        var replay = page.querySelector(".btnReplay");
        // Live TV cannot be resumed, yet Jellyfin calls an airing programme's
        // button "Resume": it takes the replay button's "Play".
        if (replay && item && item.Type === "Program") {
            var live = page.querySelector(".btnPlay");
            if (live && replay.title) {
                setText(live, "title", replay.title);
            }
            return;
        }
        if (!replay || replay.classList.contains("hide")) {
            return;
        }
        var strings = detailStrings();
        setText(replay, "title", strings.fromStart);
        var play = page.querySelector(".btnPlay");
        if (!play || !item || (item.Type !== "Movie" && item.Type !== "Episode")) {
            return;
        }
        var mediaSource = selectedMediaSource(page, item);
        var length = (mediaSource && mediaSource.RunTimeTicks) || item.RunTimeTicks;
        var position = item.UserData && item.UserData.PlaybackPositionTicks;
        if (position && length > position) {
            setText(play, "title", fill(strings.resumeLeft, Math.max(1, Math.round((length - position) / 600000000))));
        }
    }

    // The track chips show no label; it still names each chip's button.
    var chipCount = 0;

    function nameTrackChips(page) {
        var containers = page.querySelectorAll(".trackSelections .selectContainer");
        Array.prototype.forEach.call(containers, function (container) {
            var label = container.querySelector(".selectLabel");
            var trigger = container.querySelector(".glacier-select-trigger");
            if (!label || !trigger || trigger.hasAttribute("aria-labelledby")) {
                return;
            }
            chipCount += 1;
            label.id = label.id || "glacier-chip-label-" + chipCount;
            trigger.id = trigger.id || "glacier-chip-" + chipCount;
            trigger.setAttribute("aria-labelledby", label.id + " " + trigger.id);
        });
    }

    // Jellyfin rendered the facts line again (watched state, back from the
    // player): the item's resume position may have changed with it.
    function watchForRerender(page, id) {
        var misc = page.querySelector(".itemMiscInfo-primary");
        var first = misc && misc.firstElementChild;
        if (!first || first.hasAttribute("data-glacier-seen")) {
            return;
        }
        first.setAttribute("data-glacier-seen", "");
        if (misc.getAttribute("data-glacier-item") === id && detailItemId === id) {
            fetchDetailItem(id);
        }
        misc.setAttribute("data-glacier-item", id);
    }

    // Jellyfin Enhanced's audio languages: its own flag picture, the English
    // name and ", " between them. They take the TV app's flag (the track
    // sheets' frame) and the name in the client's language; the commas go
    // in glacier.css. A language the TV app's table has no flag for shows
    // its name only.
    function restyleAudioLanguages(page) {
        // Not before the API client exists: a marked entry is never looked
        // at again, so it would stay without its flag.
        if (!window.ApiClient) {
            return;
        }
        var items = page.querySelectorAll(".audio-language-item[data-lang]:not([data-glacier-flag])");
        for (var i = 0; i < items.length; i++) {
            var entry = items[i];
            entry.setAttribute("data-glacier-flag", "");
            var code = entry.getAttribute("data-lang").toLowerCase();
            var flag = languageFlag(code);
            var img = entry.querySelector("img");
            if (img) {
                img.remove();
            }
            var name = localLanguageName(code);
            if (name) {
                entry.textContent = name;
            }
            if (flag) {
                var frame = document.createElement("span");
                frame.className = "glacier-language-flag";
                var picture = document.createElement("img");
                picture.alt = "";
                picture.src = window.ApiClient.getUrl("Glacier/Flags/" + flag);
                frame.appendChild(picture);
                entry.insertBefore(frame, entry.firstChild);
            }
        }
    }

    // Jellyfin writes the tags as "Markierungen: <a>…</a>, <a>…</a>" by
    // innerHTML; the leading text node becomes the row's label, which
    // glacier.css sets in the credits' label column.
    function labelTags(page) {
        var tags = page.querySelector(".itemTags");
        var first = tags && tags.firstChild;
        if (!first || first.nodeType !== Node.TEXT_NODE || !first.textContent.trim()) {
            return;
        }
        var label = document.createElement("span");
        label.className = "glacier-detail-label";
        label.textContent = first.textContent.trim().replace(/:$/, "");
        tags.replaceChild(label, first);
    }

    function enhanceDetailPage() {
        var id = currentItemId();
        var page = id && document.querySelector(".itemDetailPage:not(.hide)");
        if (!page) {
            return;
        }
        restyleAudioLanguages(page);
        labelTags(page);
        arrangeDetailPage(page);
        formatFacts(page);
        nameTrackChips(page);
        var item = loadDetailItem(id);
        watchForRerender(page, id);
        if (item && item.Id && item.Id.replace(/-/g, "") === id.replace(/-/g, "")) {
            relabelTracks(page, item);
            placeTechBadge(page, item);
        } else {
            item = null;
        }
        labelButtons(page, item);
        placeTypeIcon(page, item);
    }

    function splitSheetTracks() {
        if (!trackSheetOpenedAt) {
            return;
        }
        if (Date.now() - trackSheetOpenedAt > 3000) {
            trackSheetOpenedAt = 0;
            return;
        }
        var sheets = document.querySelectorAll(".actionsheet-not-fullscreen:not(.glacier-track-sheet)");
        for (var s = 0; s < sheets.length; s++) {
            if (!sheets[s].querySelector(".actionSheetTitle")) {
                continue;
            }
            sheets[s].classList.add("glacier-track-sheet");
            var texts = sheets[s].querySelectorAll(".actionSheetItemText");
            for (var i = 0; i < texts.length; i++) {
                var parts = texts[i].textContent.split(" - ");
                if (parts.length < 2) {
                    continue;
                }
                var body = texts[i].parentNode;
                body.classList.add("glacier-sheet-track");
                body.parentNode.title = texts[i].textContent;
                texts[i].textContent = parts[0];
                for (var p = 1; p < parts.length; p++) {
                    var badge = document.createElement("span");
                    badge.className = "glacier-sheet-badge";
                    badge.textContent = parts[p];
                    body.appendChild(badge);
                }
            }
            addSheetFlags(sheets[s]);
        }
    }

    // A ligature icon (`<span class="material-icons">folder</span>`, a
    // plugin's menu icon in the dashboard drawer) names its glyph only in
    // its text, which the Lucide sheet (ADR-0003) cannot match. Its name
    // goes into a class, so the sheet's classic rule for that name picks the
    // glyph, and `glacier-ligature` gives it the ligature box. A name the
    // sheet does not map is taken back out - Jellyfin's own codepoint for it
    // would otherwise draw a second glyph over the ligature.
    function markLigatureIcons() {
        if (!document.querySelector('link[href*="Glacier/icons.css"]')) {
            return;
        }
        // "-" marks an icon that is not (or not mappable as) a ligature. A
        // marked one is looked at again if React rewrote its class list.
        var icons = document.querySelectorAll(".material-icons:not(.glacier-ligature):not([data-glacier-ligature=\"-\"])");
        for (var i = 0; i < icons.length; i++) {
            var icon = icons[i];
            var name = icon.childElementCount === 0 ? icon.textContent.trim() : "";
            if (!/^[a-z0-9_]+$/.test(name) || icon.classList.contains(name)) {
                icon.setAttribute("data-glacier-ligature", "-");
                continue;
            }
            icon.classList.add(name, "glacier-ligature");
            var before = window.getComputedStyle(icon, "::before");
            var mask = before.getPropertyValue("mask-image") || before.getPropertyValue("-webkit-mask-image");
            if (!mask || mask === "none") {
                icon.classList.remove(name, "glacier-ligature");
                icon.setAttribute("data-glacier-ligature", "-");
            }
        }
    }

    function formatSize(bytes) {
        var lang = document.documentElement.lang || undefined;
        if (bytes >= 1024 * 1024) {
            return (bytes / (1024 * 1024)).toLocaleString(lang, { maximumFractionDigits: 1 }) + " MB";
        }
        return Math.max(1, Math.round(bytes / 1024)).toLocaleString(lang) + " KB";
    }

    function buildUploadPreview(form, image) {
        var input = form.querySelector("#uploadImage");
        var file = input && input.files && input.files[0];
        var german = /^de/i.test(document.documentElement.lang || "");

        var row = document.createElement("div");
        row.className = "glacier-upload-preview";
        row.glacierImage = image;

        var thumb = document.createElement("div");
        thumb.className = "glacier-upload-preview-thumb";
        thumb.style.backgroundImage = "url(\"" + image.src.replace(/"/g, "%22") + "\")";

        var text = document.createElement("div");
        text.className = "glacier-upload-preview-text";
        var name = document.createElement("span");
        name.className = "glacier-upload-preview-name";
        name.textContent = file ? file.name : "";
        name.title = name.textContent;
        var meta = document.createElement("span");
        meta.className = "glacier-upload-preview-meta";
        text.appendChild(name);
        text.appendChild(meta);

        function fillMeta() {
            var parts = [];
            if (image.naturalWidth) {
                parts.push(image.naturalWidth + " × " + image.naturalHeight);
            }
            if (file) {
                parts.push(formatSize(file.size));
            }
            meta.textContent = parts.join(" · ");
        }
        fillMeta();
        if (!image.complete) {
            image.addEventListener("load", fillMeta, { once: true });
        }

        var clear = document.createElement("button");
        clear.type = "button";
        clear.className = "glacier-upload-preview-clear";
        clear.title = german ? "Entfernen" : "Remove";
        clear.setAttribute("aria-label", clear.title);
        clear.addEventListener("click", function () {
            // Jellyfin hides its drop text for good once a file is shown.
            var dropText = form.querySelector("#dropImageText");
            if (dropText) {
                dropText.classList.remove("hide");
            }
            if (input) {
                input.value = "";
                input.dispatchEvent(new Event("change"));
            }
        });

        row.appendChild(thumb);
        row.appendChild(text);
        row.appendChild(clear);
        return row;
    }

    function previewUploads() {
        var forms = document.querySelectorAll(".uploadItemImageForm");
        for (var i = 0; i < forms.length; i++) {
            var form = forms[i];
            var image = form.querySelector("#imageOutput img");
            var row = form.querySelector(".glacier-upload-preview");
            if (row && row.glacierImage === image) {
                continue;
            }
            if (row) {
                row.remove();
            }
            var zone = form.querySelector(".imageEditor-dropZone");
            if (image && zone) {
                zone.insertAdjacentElement("afterend", buildUploadPreview(form, image));
            }
        }
    }

    function enhanceQuickConnect() {
        var dialog = document.querySelector("#quickConnectAlert");
        var message = dialog && dialog.querySelector(".formDialogContent .text");
        if (!message) {
            return;
        }

        var match = /\b(\d{6})\b/.exec(message.textContent || "");
        if (!match || message.getAttribute("data-glacier-code") === match[1]) {
            return;
        }

        var language = (document.documentElement.lang || "").toLowerCase().split("-")[0];
        var copy = language === "de"
            ? "Gib den Code auf einem anderen Ger\u00e4t ein, auf dem du bereits bei Jellyfin angemeldet bist, und best\u00e4tige die Anmeldung."
            : "Enter this code on another device where you are already signed in to Jellyfin, then approve the sign-in.";
        var codeLabel = language === "de" ? "Anmeldecode" : "Sign-in code";

        message.setAttribute("data-glacier-code", match[1]);
        message.setAttribute("aria-live", "polite");
        message.classList.add("glacier-quick-connect-message");
        message.replaceChildren();

        var instructions = document.createElement("span");
        instructions.className = "glacier-quick-connect-copy";
        instructions.textContent = copy;

        var digits = document.createElement("span");
        digits.className = "glacier-quick-connect-code";
        digits.setAttribute("role", "group");
        digits.setAttribute("aria-label", codeLabel + ": " + match[1]);
        for (var i = 0; i < match[1].length; i++) {
            var digit = document.createElement("span");
            digit.className = "glacier-quick-connect-digit";
            digit.setAttribute("aria-hidden", "true");
            digit.textContent = match[1][i];
            digits.appendChild(digit);
        }

        message.appendChild(instructions);
        message.appendChild(digits);
    }

    // A dialog without a title (components/prompt) loses its header in
    // glacier.css, and with it the only way out Jellyfin gives it: the
    // header's back button. The footer gets an "Abbrechen" pill in its place
    // that clicks that hidden button, so closing stays Jellyfin's own code.
    // glacier.css hides the pill again should a title arrive later.
    function addCancelToUntitledDialogs() {
        var dialogs = document.querySelectorAll(".dialog.formDialog");
        for (var i = 0; i < dialogs.length; i++) {
            var dlg = dialogs[i];
            var title = dlg.querySelector(":scope > .formDialogHeader > .formDialogHeaderTitle");
            var close = dlg.querySelector(":scope > .formDialogHeader > .btnCancel");
            var footer = dlg.querySelector(".formDialogFooter:not(.formDialogFooter-flex, .formDialogFooter-vertical)");
            if (!title || title.textContent.trim() || !close || !footer
                || footer.querySelector(".button-cancel, .btnCancel")) {
                continue;
            }
            var cancel = document.createElement("button");
            cancel.type = "button";
            cancel.className = "emby-button formDialogFooterItem button-cancel glacier-dialog-cancel";
            cancel.textContent = /^de/i.test(document.documentElement.lang || "") ? "Abbrechen" : "Cancel";
            cancel.addEventListener("click", close.click.bind(close));
            footer.insertBefore(cancel, footer.firstChild);
        }
    }

    // ---- Selection mode (components/multiSelect) ---------------------------
    //
    // The design's bar (Glacier Auswahlmodus.dc.html) puts the actions into
    // the bar itself; Jellyfin's has close, a count and a "more" menu. Every
    // action Jellyfin has runs through that menu, opened hidden (glacier.css,
    // `.glacier-selection-proxy`) with the matching row clicked, so the
    // collection/playlist editors, the delete confirmation and the grid
    // refresh afterwards stay Jellyfin's. Play, favourite and invert have no
    // menu entry and are done here. Which rows exist follows Jellyfin's own
    // conditions, re-checked on the menu itself when a command runs.

    // A pill carries a short label, the menu row Jellyfin's own wording for
    // that entry (user's call) - the same words its action sheet shows, so the
    // menu reads like the one it replaces. `invert` has no Jellyfin entry and
    // keeps the design's wording in both places.
    var SELECTION_TEXT = {
        de: {
            selected: "Titel ausgew\u00e4hlt", exit: "Auswahl beenden", more: "Weitere Aktionen",
            all: "Alle ausw\u00e4hlen", none: "Auswahl aufheben",
            played: "Gesehen", unplayed: "Ungesehen", collection: "Sammlung",
            playlist: "Wiedergabeliste", refresh: "Metadaten", group: "Gruppieren",
            invert: "Umkehren", remove: "L\u00f6schen"
        },
        en: {
            selected: "selected", exit: "Exit selection", more: "More actions",
            all: "Select all", none: "Clear selection",
            played: "Played", unplayed: "Unplayed", collection: "Collection",
            playlist: "Playlist", refresh: "Metadata", group: "Group",
            invert: "Invert", remove: "Delete"
        }
    };

    // jellyfin-web's own strings for these menu entries (de.json / en-us.json).
    var SELECTION_MENU_TEXT = {
        de: {
            played: "Markiere als \"gesehen\"", unplayed: "Markiere als \"ungesehen\"",
            collection: "Zu Sammlung hinzuf\u00fcgen", playlist: "Zu Wiedergabeliste hinzuf\u00fcgen",
            refresh: "Metadaten aktualisieren", group: "Versionen gruppieren",
            invert: "Auswahl umkehren", remove: "L\u00f6schen"
        },
        en: {
            played: "Mark played", unplayed: "Mark unplayed",
            collection: "Add to collection", playlist: "Add to playlist",
            refresh: "Refresh metadata", group: "Group versions",
            invert: "Invert selection", remove: "Delete"
        }
    };

    // The design's own glyphs.
    var SELECTION_ICONS = {
        played: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
        collection: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
        more: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>',
        unplayed: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 10.7a2 2 0 0 0 2.8 2.8M9.4 5.3A9.6 9.6 0 0 1 12 5c5 0 9 4.5 9 7 0 .9-.6 2.1-1.6 3.3M6.3 6.7C3.9 8.2 3 10.2 3 11c0 1.7 1.8 4.2 4.6 5.8A9.7 9.7 0 0 0 12 18c1 0 2-.2 2.9-.5"/></svg>',
        playlist: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h11M4 12h11M4 18h7M18 9v9M15 15h6"/></svg>',
        refresh: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.8 9.8 0 0 0-6.7 2.7L3 8M3 3v5h5M3 12a9 9 0 0 0 9 9 9.8 9.8 0 0 0 6.7-2.7L21 16M16 16h5v5"/></svg>',
        group: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v5l4 4v9M16 3v5l-4 4"/></svg>',
        invert: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4M3 6h18M7 22l-4-4 4-4M21 18H3"/></svg>',
        remove: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>'
    };

    // multiSelect.js: GroupVersions is offered for these types of the first
    // selected item only.
    var GROUPABLE_TYPES = ["Movie", "Episode", "MusicVideo", "Video"];

    function selectionLanguage() {
        return /^de/i.test(document.documentElement.lang || "") ? "de" : "en";
    }

    function selectionText() {
        return SELECTION_TEXT[selectionLanguage()];
    }

    function selectionMenuText() {
        return SELECTION_MENU_TEXT[selectionLanguage()];
    }

    function selectionCheckboxes() {
        return Array.prototype.filter.call(document.querySelectorAll(".itemSelectionPanel .chkItemSelect"), function (chk) {
            // Jellyfin's own "select all" skips cards that are not laid out.
            return chk.getBoundingClientRect().width !== 0;
        });
    }

    function selectedCards() {
        return Array.prototype.filter.call(document.querySelectorAll(".itemSelectionPanel .chkItemSelect"), function (chk) {
            return chk.checked;
        }).map(function (chk) {
            return chk.closest("[data-id]");
        }).filter(Boolean);
    }

    // A change event is what Jellyfin listens to on these boxes.
    // `checkedInitial` makes the next click on the long-pressed card a no-op;
    // once this has touched the box that click must count again.
    function setSelected(chk, value) {
        chk.classList.remove("checkedInitial");
        if (chk.checked !== value) {
            chk.checked = value;
            chk.dispatchEvent(new Event("change"));
        }
    }

    function selectAll(select) {
        selectionCheckboxes().forEach(function (chk) {
            setSelected(chk, select);
        });
    }

    // Selecting first and clearing second: at zero selected Jellyfin leaves
    // selection mode at once.
    function invertSelection() {
        var boxes = selectionCheckboxes();
        var wasChecked = boxes.filter(function (chk) { return chk.checked; });
        boxes.forEach(function (chk) {
            if (!chk.checked) {
                setSelected(chk, true);
            }
        });
        wasChecked.forEach(function (chk) {
            setSelected(chk, false);
        });
    }

    var proxyTimer = null;
    function runJellyfinCommand(panel, id) {
        var options = panel.querySelector(".btnSelectionPanelOptions");
        if (!options) {
            return;
        }
        var root = document.documentElement.classList;
        root.add("glacier-selection-proxy");
        clearTimeout(proxyTimer);
        options.click();
        var started = Date.now();
        (function poll() {
            var sheet = document.querySelector(".dialogContainer > .actionSheet");
            var row = sheet && sheet.querySelector('.actionSheetMenuItem[data-id="' + id + '"]');
            if (row) {
                row.click();
            } else if (!sheet && Date.now() - started < 10000) {
                setTimeout(poll, 50);
                return;
            } else if (sheet) {
                // The row is not offered after all (permissions changed):
                // close the hidden sheet again.
                var backdrop = sheet.parentNode.querySelector(".dialogBackdrop");
                if (backdrop) {
                    backdrop.click();
                }
                sheet.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
            }
            // Past the sheet's closing animation; the editors Jellyfin opens
            // next are no action sheets and never hidden.
            proxyTimer = setTimeout(function () {
                root.remove("glacier-selection-proxy");
            }, 600);
        })();
    }

    function selectionButton(className, icon, label) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = className;
        button.title = label;
        button.innerHTML = SELECTION_ICONS[icon];
        return button;
    }

    // Every entry of Jellyfin's own "more" menu is a pill (user's call);
    // `invert` is the design's addition and has no Jellyfin counterpart. The
    // order here is the order in the bar, `id` the row clicked in Jellyfin's
    // hidden sheet, `allowed` its own condition on user and selection.
    function selectionActions(panel) {
        return [
            { key: "played", id: "markplayed" },
            { key: "unplayed", id: "markunplayed" },
            { key: "collection", id: "addtocollection", allowed: function (policy) {
                return !!(policy.IsAdministrator || policy.EnableCollectionManagement);
            } },
            { key: "playlist", id: "playlist" },
            // itemHelper.canRefreshMetadata: administrators only.
            { key: "refresh", id: "refresh", allowed: function (policy) {
                return !!policy.IsAdministrator;
            } },
            { key: "group", id: "groupvideos", allowed: function (policy) {
                var first = selectedCards()[0];
                return !!policy.IsAdministrator && !!first
                    && GROUPABLE_TYPES.indexOf(first.getAttribute("data-type")) !== -1;
            } },
            { key: "invert", run: invertSelection },
            { key: "remove", id: "delete", danger: true, allowed: function (policy) {
                return !!policy.EnableContentDeletion;
            } }
        ].map(function (action) {
            action.run = action.run || function () {
                runJellyfinCommand(panel, action.id);
            };
            return action;
        });
    }

    // The bar shows as many pills as fit and keeps the rest in the "more"
    // menu, which disappears entirely once everything fits (user's call). The
    // keys here are the order they move into the menu: deleting and the rarer
    // maintenance commands go before the everyday ones.
    var DEMOTION_ORDER = ["remove", "invert", "group", "refresh", "playlist", "collection", "unplayed", "played"];

    function buildSelectionBar(panel) {
        var text = selectionText();
        var bar = document.createElement("div");
        bar.className = "glacier-selbar";

        var close = panel.querySelector(".btnCloseSelectionPanel");
        if (close) {
            close.title = text.exit;
            close.setAttribute("aria-label", text.exit);
            bar.appendChild(close);
        }

        var count = document.createElement("div");
        count.className = "glacier-selbar-count";
        var number = panel.querySelector(".itemSelectionCount");
        if (number) {
            count.appendChild(number);
        }
        var label = document.createElement("span");
        label.className = "glacier-selbar-label";
        label.textContent = text.selected;
        count.appendChild(label);
        bar.appendChild(count);

        function divider() {
            var line = document.createElement("div");
            line.className = "glacier-selbar-divider";
            return line;
        }
        bar.appendChild(divider());

        var actions = document.createElement("div");
        actions.className = "glacier-selbar-actions";
        var menuText = selectionMenuText();
        selectionActions(panel).forEach(function (action) {
            var pill = selectionButton("glacier-selbar-pill" + (action.danger ? " glacier-danger" : ""), action.key, menuText[action.key]);
            var caption = document.createElement("span");
            caption.textContent = text[action.key];
            pill.appendChild(caption);
            pill.setAttribute("data-glacier-action", action.key);
            pill.addEventListener("click", action.run);
            actions.appendChild(pill);
        });
        bar.appendChild(actions);
        var actionsDivider = divider();
        bar.appendChild(actionsDivider);

        var all = document.createElement("button");
        all.type = "button";
        all.className = "glacier-selbar-all";
        all.addEventListener("click", function () {
            selectAll(!allSelected());
        });
        bar.appendChild(all);

        var more = document.createElement("div");
        more.className = "glacier-selbar-more";
        var moreButton = selectionButton("glacier-selbar-more-button", "more", text.more);
        moreButton.setAttribute("aria-label", text.more);
        moreButton.setAttribute("aria-haspopup", "menu");
        moreButton.setAttribute("aria-expanded", "false");
        var menu = document.createElement("div");
        menu.className = "glacier-selbar-menu";
        menu.setAttribute("role", "menu");
        moreButton.addEventListener("click", function () {
            setMenuOpen(panel, !menu.classList.contains("glacier-open"));
        });
        more.appendChild(moreButton);
        more.appendChild(menu);
        bar.appendChild(more);

        panel.appendChild(bar);
        panel.glacierBar = {
            bar: bar, all: all, menu: menu, moreButton: moreButton, more: more,
            actions: actions, actionsDivider: actionsDivider,
            user: null, widths: {}, demoted: [], list: []
        };

        if (window.ApiClient) {
            window.ApiClient.getCurrentUser().then(function (user) {
                panel.glacierBar.user = user;
                reflowSelectionBar(panel);
            });
        }
    }

    function reflowSelectionBar(panel) {
        var state = panel.glacierBar;
        var policy = (state.user && state.user.Policy) || {};
        var list = selectionActions(panel);
        var pills = {};
        list.forEach(function (action) {
            action.isAllowed = !action.allowed || action.allowed(policy);
            pills[action.key] = state.actions.querySelector('[data-glacier-action="' + action.key + '"]');
            // Shown for the measurement below, which needs a laid-out pill -
            // but only while its width is still unknown.
            if (!state.widths[action.key]) {
                pills[action.key].hidden = !action.isAllowed;
            }
        });
        state.actionsDivider.hidden = false;
        state.more.hidden = false;

        // Widths are read with every allowed pill shown, before anything is
        // hidden again, so one pass is enough for all of them. A pill's width
        // never changes afterwards, so it is measured once.
        list.forEach(function (action) {
            if (action.isAllowed && !state.widths[action.key]) {
                state.widths[action.key] = pills[action.key].getBoundingClientRect().width;
            }
        });

        var gap = 8;
        var needed = 18; // the bar's own padding and border
        var items = 0;
        Array.prototype.forEach.call(state.bar.children, function (child) {
            if (child.hidden || child === state.actions) {
                return;
            }
            needed += child.getBoundingClientRect().width;
            items++;
        });
        var moreWidth = state.more.getBoundingClientRect().width + gap;
        list.forEach(function (action) {
            if (action.isAllowed) {
                needed += state.widths[action.key] + gap;
                items++;
            }
        });
        needed += gap * Math.max(0, items - 1);

        var available = panel.clientWidth - 40; // the panel's own gutters
        var demoted = [];
        // Everything fits: the "more" button is not needed at all, and the
        // room it takes is not either.
        if (needed - moreWidth > available) {
            for (var i = 0; i < DEMOTION_ORDER.length && needed > available; i++) {
                var key = DEMOTION_ORDER[i];
                var action = list.filter(function (candidate) { return candidate.key === key; })[0];
                if (!action || !action.isAllowed) {
                    continue;
                }
                demoted.push(key);
                needed -= state.widths[key] + gap;
            }
        }

        list.forEach(function (action) {
            pills[action.key].hidden = !action.isAllowed || demoted.indexOf(action.key) !== -1;
        });
        // Without a pill the row would carry two dividers in a row, and
        // without a demoted entry the menu has nothing left to show.
        state.actionsDivider.hidden = list.every(function (action) {
            return pills[action.key].hidden;
        });
        state.more.hidden = demoted.length === 0;
        if (state.more.hidden && state.menu.classList.contains("glacier-open")) {
            setMenuOpen(panel, false);
        }
        state.demoted = demoted;
        state.list = list;
        if (state.menu.classList.contains("glacier-open")) {
            fillSelectionMenu(panel);
        }
    }

    function allSelected() {
        var boxes = selectionCheckboxes();
        return boxes.length > 0 && boxes.every(function (chk) { return chk.checked; });
    }

    // Only what the bar had no room for, in the bar's own order.
    function fillSelectionMenu(panel) {
        var state = panel.glacierBar;
        var text = selectionMenuText();
        state.menu.textContent = "";
        state.list.forEach(function (action) {
            if (state.demoted.indexOf(action.key) === -1) {
                return;
            }
            var row = selectionButton("glacier-selbar-menu-row" + (action.danger ? " glacier-danger" : ""), action.key, text[action.key]);
            row.setAttribute("role", "menuitem");
            var caption = document.createElement("span");
            caption.textContent = text[action.key];
            row.appendChild(caption);
            row.addEventListener("click", function () {
                setMenuOpen(panel, false);
                action.run();
            });
            state.menu.appendChild(row);
        });
    }

    function setMenuOpen(panel, open) {
        var state = panel.glacierBar;
        if (open) {
            fillSelectionMenu(panel);
        }
        state.menu.classList.toggle("glacier-open", open);
        state.moreButton.setAttribute("aria-expanded", open ? "true" : "false");
    }

    function enhanceSelectionBar() {
        var panel = document.querySelector("body > .selectionCommandsPanel");
        if (!panel) {
            return;
        }
        if (!panel.glacierBar) {
            buildSelectionBar(panel);
        }
        reflowSelectionBar(panel);
        var text = selectionText();
        var label = allSelected() ? text.none : text.all;
        if (panel.glacierBar.all.textContent !== label) {
            panel.glacierBar.all.textContent = label;
        }
    }

    document.addEventListener("click", function (event) {
        var panel = document.querySelector("body > .selectionCommandsPanel");
        if (!panel || !panel.glacierBar || !panel.glacierBar.menu.classList.contains("glacier-open")) {
            return;
        }
        if (event.composedPath().indexOf(panel.glacierBar.menu.parentNode) === -1) {
            setMenuOpen(panel, false);
        }
    }, true);

    document.addEventListener("keydown", function (event) {
        var panel = document.querySelector("body > .selectionCommandsPanel");
        if (event.key === "Escape" && panel && panel.glacierBar && panel.glacierBar.menu.classList.contains("glacier-open")) {
            setMenuOpen(panel, false);
            panel.glacierBar.moreButton.focus();
        }
    });

    // A click on a card only changes its box's `checked`, which no mutation
    // reports; the count Jellyfin rewrites alongside does.
    document.addEventListener("change", function (event) {
        if (event.target && event.target.classList && event.target.classList.contains("chkItemSelect")) {
            schedule();
        }
    });

    // Jellyfin Enhanced (third-party) colours its settings panel, dialogs and
    // pages with inline styles from its own theme table, JE.themer, which
    // knows Jellyfish, ElegantFin and Zesty and offers registerTheme() for
    // others. Glacier registers there once the plugin has loaded, so those
    // inline colours start out as Glacier's; glacier.css reshapes the panel.
    // The identifier is a Glacier token: without Glacier's CSS (theme off, or
    // another theme chosen in the display settings) detection skips the entry,
    // and a theme already detected reads empty variables and falls back to
    // Jellyfin Enhanced's own defaults, which the fallbacks below repeat.
    var registeredWithEnhanced = false;
    function registerWithJellyfinEnhanced() {
        var enhanced = window.JellyfinEnhanced;
        if (registeredWithEnhanced || !enhanced || !enhanced.themer || typeof enhanced.themer.registerTheme !== "function") {
            return;
        }
        registeredWithEnhanced = true;
        try {
            enhanced.themer.registerTheme("glacier", {
                name: "Glacier",
                uniqueIdentifier: "--glacier-void-channel",
                variables: {
                    panelBg: "--glacier-deep",
                    panelBgFallback: "linear-gradient(135deg, rgba(0,0,0,0.95), rgba(20,20,20,0.95))",
                    secondaryBg: "--glacier-deep",
                    secondaryBgFallback: "rgba(0,0,0,0.2)",
                    primaryAccent: "--glacier-accent",
                    primaryAccentFallback: "#00A4DC",
                    textColor: "--glacier-ice",
                    textColorFallback: "#FFFFFF",
                    altAccent: "--glacier-glass-fill",
                    altAccentFallback: "rgba(255,255,255,0.1)",
                    blur: "--glacier-blur-2",
                    blurFallback: "20px",
                    logo: null,
                    logoFallback: ""
                }
            });
            // Detection runs once at start-up, usually before this; the next
            // panel or dialog detects again.
            enhanced.themer.activeTheme = null;
        } catch (e) {
            // Its internals are not ours; a changed API only costs the colours.
        }
    }

    // ---- Player title and clock ----------------------------------------------
    //
    // The TV app's player names what plays as a small uppercase line over a
    // large title, with the time of day opposite (PlayerOsd.kt, TitleBlock and
    // Clock). jellyfin-web has one line in its OSD header, "Series - S1:E8 -
    // Title (2004)". The item comes from this browser's own session, which
    // already reports it; the header line stays in the DOM and is only
    // hidden, and Jellyfin's next title (the next episode) is noticed by its
    // text changing.

    var osdLine = null;
    var osdItem = null;
    var osdClockTimer = 0;

    function osdText(item) {
        var german = /^de/i.test(document.documentElement.lang || "");
        var crumb;
        var name = item.Name || "";
        if (item.Type === "Episode") {
            var season = item.ParentIndexNumber;
            crumb = [item.SeriesName, season === 0 ? "Specials" : season != null ? (german ? "Staffel " : "Season ") + season : null];
            if (item.IndexNumber != null) {
                name = (german ? "F" : "E") + item.IndexNumber + " · " + name;
            }
        } else if (item.Type === "Movie") {
            crumb = [german ? "Filme" : "Movies", item.ProductionYear, item.Genres && item.Genres[0]];
        } else {
            crumb = [item.ProductionYear];
        }
        return {
            crumb: crumb.filter(function (part) { return part != null && part !== ""; }).join(" · "),
            name: name
        };
    }

    function clockText() {
        return new Date().toLocaleTimeString(document.documentElement.lang || undefined, { hour: "2-digit", minute: "2-digit" });
    }

    function loadOsdItem(line) {
        var apiClient = window.ApiClient;
        if (!apiClient || typeof apiClient.getSessions !== "function") {
            return;
        }
        apiClient.getSessions({ deviceId: apiClient.deviceId() }).then(function (sessions) {
            var session = (sessions || []).filter(function (s) { return s.NowPlayingItem; })[0];
            if (osdLine !== line) {
                return;
            }
            if (!session) {
                // The session reports the item a moment after playback starts.
                osdLine = null;
                window.setTimeout(schedule, 1500);
                return;
            }
            osdItem = session.NowPlayingItem;
            schedule();
        }, function () {
            // No title block then; Jellyfin's own line stays.
        });
    }

    // Skippable stretches (intro, credits, recap ...) as hatched parts of the
    // timeline, as the TV app marks them (PlayerOsd.kt, SegmentHatch). From
    // Jellyfin's media segments; several providers may report the same intro,
    // so overlapping stretches are merged - two stripe layers on top of each
    // other read darker than one.
    var segmentsFor = null;
    var osdSegments = [];

    function loadSegments(item) {
        var apiClient = window.ApiClient;
        segmentsFor = item.Id;
        osdSegments = [];
        if (!apiClient || !item.RunTimeTicks) {
            return;
        }
        apiClient.getJSON(apiClient.getUrl("MediaSegments/" + item.Id)).then(function (result) {
            if (segmentsFor !== item.Id) {
                return;
            }
            var spans = ((result && result.Items) || []).map(function (segment) {
                return [segment.StartTicks / item.RunTimeTicks, segment.EndTicks / item.RunTimeTicks];
            }).filter(function (span) {
                return span[1] > span[0];
            }).sort(function (a, b) {
                return a[0] - b[0];
            });
            var merged = [];
            spans.forEach(function (span) {
                var last = merged[merged.length - 1];
                if (last && span[0] <= last[1]) {
                    last[1] = Math.max(last[1], span[1]);
                } else {
                    merged.push([Math.max(0, span[0]), Math.min(1, span[1])]);
                }
            });
            osdSegments = merged;
            schedule();
        }, function () {
            // No segments, no hatching.
        });
    }

    function drawSegments() {
        var track = document.querySelector(".videoOsdBottom .sliderContainer:not(.osdVolumeSliderContainer) .mdl-slider-background-flex");
        if (!track) {
            return;
        }
        var layer = track.querySelector(":scope > .glacier-osd-segments");
        var key = osdSegments.map(function (span) { return span.join("-"); }).join(",");
        if (layer && layer.getAttribute("data-spans") === key) {
            return;
        }
        if (!layer) {
            layer = document.createElement("div");
            layer.className = "glacier-osd-segments";
            track.appendChild(layer);
        }
        layer.setAttribute("data-spans", key);
        layer.textContent = "";
        osdSegments.forEach(function (span) {
            var part = layer.appendChild(document.createElement("div"));
            part.style.left = (span[0] * 100) + "%";
            part.style.width = ((span[1] - span[0]) * 100) + "%";
        });
    }

    function enhancePlayerOsd() {
        var onVideo = (window.location.hash || "").indexOf("#/video") === 0;
        if (!onVideo) {
            if (osdClockTimer) {
                window.clearInterval(osdClockTimer);
                osdClockTimer = 0;
            }
            return;
        }
        var toolbar = document.querySelector(".osdHeader .videoOsd-appBar");
        var title = toolbar && toolbar.querySelector(":scope > .MuiTypography-root");
        if (!title) {
            return;
        }
        var line = title.textContent;
        if (line !== osdLine) {
            osdLine = line;
            osdItem = null;
            loadOsdItem(line);
        }

        var block = toolbar.querySelector(":scope > .glacier-osd-title");
        if (osdItem) {
            var text = osdText(osdItem);
            if (!block) {
                block = document.createElement("div");
                block.className = "glacier-osd-title";
                block.appendChild(document.createElement("div")).className = "glacier-osd-crumb";
                block.appendChild(document.createElement("div")).className = "glacier-osd-name";
            }
            if (title.nextSibling !== block) {
                title.after(block);
            }
            if (block.firstChild.textContent !== text.crumb) {
                block.firstChild.textContent = text.crumb;
            }
            if (block.lastChild.textContent !== text.name) {
                block.lastChild.textContent = text.name;
            }
        } else if (block) {
            block.remove();
        }

        if (osdItem && segmentsFor !== osdItem.Id) {
            loadSegments(osdItem);
        }
        drawSegments();

        var clock = toolbar.querySelector(":scope > .glacier-osd-clock");
        if (!clock) {
            clock = document.createElement("div");
            clock.className = "glacier-osd-clock";
            toolbar.insertBefore(clock, toolbar.lastElementChild);
        }
        if (clock.textContent !== clockText()) {
            clock.textContent = clockText();
        }
        if (!osdClockTimer) {
            osdClockTimer = window.setInterval(schedule, 10000);
        }
    }

    // The guide's line at the current time (the Android TV app's GuideGrid
    // and TimeHeader). jellyfin-web 12 draws none. Each programme cell sits
    // at an inline `left` in percent of a row that spans the guide's whole
    // day, so two cells of one row give the scale and the line goes where
    // now falls on it; off the day shown (another date tab), it goes away.
    var guideNowTimer = 0;

    function guideNowPercent(grid) {
        var rows = grid.querySelectorAll(":scope > .channelPrograms");
        for (var i = 0; i < rows.length; i++) {
            var first = null;
            var cells = rows[i].querySelectorAll(":scope > .programCell[data-startdate]");
            for (var j = 0; j < cells.length; j++) {
                // A cell that began before the day shown is clamped to 0.
                var left = parseFloat(cells[j].style.left);
                var start = Date.parse(cells[j].getAttribute("data-startdate"));
                if (!(left > 0) || isNaN(start)) {
                    continue;
                }
                if (!first) {
                    first = { left: left, start: start };
                } else if (start !== first.start) {
                    return first.left + (Date.now() - first.start) * (left - first.left) / (start - first.start);
                }
            }
        }
        return null;
    }

    function placeGuideMark(parent, className, left) {
        var mark = parent ? parent.querySelector(":scope > ." + className) : null;
        if (left === null) {
            if (mark) {
                mark.remove();
            }
            return;
        }
        if (!mark) {
            mark = document.createElement("div");
            mark.className = className;
            parent.appendChild(mark);
        }
        if (mark.style.left !== left) {
            mark.style.left = left;
        }
    }

    // The classic list pages (#/list) carry the library's name nowhere in the
    // modern layout, only in the document title; put it at the start of their
    // toolbar, where the modern library pages have theirs.
    function titleListPages() {
        if ((window.location.hash || "").indexOf("#/list") !== 0) {
            return;
        }
        var bar = document.querySelector(".libraryPage:not(.hide) .itemsViewSettingsContainer");
        if (!bar) {
            return;
        }
        var title = bar.querySelector(".glacier-list-title");
        if (!title) {
            title = document.createElement("h1");
            title.className = "glacier-list-title";
            bar.insertBefore(title, bar.firstChild);
        }
        if (title.textContent !== document.title) {
            title.textContent = document.title;
        }
    }

    function markGuideNow() {
        var guide = document.querySelector(".page:not(.hide) .tvguide");
        var grid = guide ? guide.querySelector(".programGrid") : null;
        if (!grid) {
            if (guideNowTimer) {
                window.clearInterval(guideNowTimer);
                guideNowTimer = 0;
            }
            return;
        }
        var row = grid.querySelector(":scope > .channelPrograms");
        var percent = guideNowPercent(grid);
        var shown = row && percent !== null && percent >= 0 && percent <= 100;
        placeGuideMark(grid, "glacier-guide-now", shown ? (percent / 100 * row.offsetWidth).toFixed(1) + "px" : null);
        placeGuideMark(guide.querySelector(".timeslotHeadersInner"), "glacier-guide-now-tick", shown ? percent.toFixed(3) + "%" : null);
        if (!guideNowTimer) {
            guideNowTimer = window.setInterval(schedule, 30000);
        }
    }

    var scheduled = false;
    function schedule() {
        if (!scheduled) {
            scheduled = true;
            window.requestAnimationFrame(function () {
                scheduled = false;
                registerWithJellyfinEnhanced();
                splitSubtitleTracks();
                splitSheetTracks();
                markLigatureIcons();
                previewUploads();
                enhanceQuickConnect();
                addCancelToUntitledDialogs();
                enhanceSelectionBar();
                enhancePlayerOsd();
                titleListPages();
                markGuideNow();
                enhanceDetailPage();
                placeBackdrop();
                resetMainButtonsScroll();
            });
        }
    }

    new MutationObserver(schedule).observe(document.documentElement, {
        childList: true,
        subtree: true
    });
    window.addEventListener("hashchange", schedule);
    window.addEventListener("resize", schedule);
    schedule();
})();
