#!/usr/bin/env python3
"""Build Jellyfin.Plugin.Glacier/Web/glacier-icons.css (ADR-0003).

Jellyfin 12 draws icons two ways, and the stylesheet replaces both with the
same glyph - the Glacier TV app's own where it has one, Lucide's otherwise:

- Classic views use `.material-icons.<name>`, an empty element whose glyph
  is a codepoint in `::before { content: "\\eXXX" }`. The `::before` becomes a
  1em box painted in currentColor through a Lucide mask.
- The modern (MUI) chrome uses inline SVGs from @mui/icons-material, each
  stamped `data-testid="<PascalName>Icon"`. The SVG's own paths are hidden
  and the SVG element itself is painted through the same mask.

- A few icons (Jellyfin's random-item button, Jellyfin Enhanced's language
  marker) are ligature text - `<i class="material-icons">casino</i>` - with
  no class naming the glyph. CSS cannot match text, so they are addressed by
  their container instead; the text is pushed out of the box and the mask
  sits on an absolutely positioned `::before`.
- Ligatures whose glyph varies by data (a plugin's menu icon in the
  dashboard drawer) cannot be addressed by container. Glacier's details
  script copies such a ligature's name into a class and adds
  `glacier-ligature` (LIGATURE_MARK); the name class then picks the glyph
  from the classic rules, and the mark gets the ligature box.

Input is `scripts/lucide-icons.map.json`: Material icon name (as Jellyfin and
MUI name it, snake_case) -> Lucide icon name. Every entry produces both
selectors; the one a client does not use simply matches nothing. A value of
the form `glacier:<glyph>` takes the app's glyph from
`scripts/glacier-icons.json`, path data copied from the app's
`GlacierIcons.kt` (glacier-androidtv): 24x24, round caps and joins, stroked
with `strokeWidth`; a `filled` glyph is also filled, and unstroked at width 0.
Ligature
icons come from `scripts/lucide-icons.context.json`: a selector that matches
exactly one kind of icon -> Lucide icon name. A selector that could match
different glyphs (a bare menu icon slot) does not belong there.

The output is committed, so CI needs no network. Re-run after editing the
map or bumping LUCIDE_VERSION:

    python scripts/build_lucide_icons.py
"""

from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

LUCIDE_VERSION = "1.45.0"
CDN = f"https://cdn.jsdelivr.net/npm/lucide-static@{LUCIDE_VERSION}"

ROOT = Path(__file__).resolve().parent.parent
MAP_PATH = ROOT / "scripts" / "lucide-icons.map.json"
GLACIER_PATH = ROOT / "scripts" / "glacier-icons.json"
# A map value with this prefix names a glyph in GLACIER_PATH.
GLACIER = "glacier:"
CONTEXT_PATH = ROOT / "scripts" / "lucide-icons.context.json"
# Set by Web/glacier-details.js (markLigatureIcons) on a ligature icon whose
# name it copied into a class; the class picks the glyph.
LIGATURE_MARK = ".material-icons.glacier-ligature"
OUT_PATH = ROOT / "Jellyfin.Plugin.Glacier" / "Web" / "glacier-icons.css"

# Jellyfin and MUI icon names are lowercase words joined by underscores.
NAME = re.compile(r"^[a-z0-9]+(_[a-z0-9]+)*$")


def fetch(path: str) -> str:
    with urllib.request.urlopen(f"{CDN}/{path}", timeout=60) as response:
        return response.read().decode("utf-8")


def mask_url(svg: str) -> str:
    """A Lucide SVG as a compact, CSS-safe data URI usable as a mask."""
    body = re.sub(r"<!--.*?-->", "", svg, flags=re.S)
    body = re.sub(r'\s*class="[^"]*"', "", body)
    body = re.sub(r"\s+", " ", body).strip()
    body = re.sub(r">\s+<", "><", body)
    # A mask reads alpha only; any opaque colour will do, currentColor would not
    # resolve inside an image.
    body = body.replace('stroke="currentColor"', 'stroke="#000"')
    body = body.replace('"', "'")
    return 'url("data:image/svg+xml,' + urllib.parse.quote(body, safe=" '=:/.,-") + '")'


def glacier_svg(glyph: dict) -> str:
    """An app glyph as SVG, drawn as GlacierIcons.kt's `build` draws it."""
    width = glyph["strokeWidth"]
    fill = "#000" if glyph["filled"] else "none"
    stroke = (f'stroke="#000" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"'
              if width > 0 else 'stroke="none"')
    paths = "".join(f'<path d="{data}" />' for data in glyph["paths"])
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="{fill}" {stroke}>'
            f"{paths}</svg>")


def pascal(name: str) -> str:
    return "".join(part.capitalize() for part in name.split("_"))


def font_selector(name: str) -> str:
    return f".material-icons.{name}::before"


def mui_selector(name: str) -> str:
    return f'.MuiSvgIcon-root[data-testid="{pascal(name)}Icon"]'


def main() -> int:
    mapping: dict[str, str] = json.loads(MAP_PATH.read_text(encoding="utf-8"))

    bad = [name for name in mapping if not NAME.match(name)]
    if bad:
        print(f"invalid icon names in {MAP_PATH.name}: {bad}", file=sys.stderr)
        return 1

    context: dict[str, str] = json.loads(CONTEXT_PATH.read_text(encoding="utf-8"))
    risky = [selector for selector in context if "{" in selector or "}" in selector or "," in selector]
    if risky:
        print(f"one plain selector per entry in {CONTEXT_PATH.name}: {risky}", file=sys.stderr)
        return 1

    glacier: dict[str, dict] = json.loads(GLACIER_PATH.read_text(encoding="utf-8"))
    unknown = sorted({value for value in [*mapping.values(), *context.values()]
                      if value.startswith(GLACIER) and value.removeprefix(GLACIER) not in glacier})
    if unknown:
        print(f"not in {GLACIER_PATH.name}: {unknown}", file=sys.stderr)
        return 1

    names = sorted(mapping)
    by_glyph: dict[str, list[str]] = {}
    for name in names:
        by_glyph.setdefault(mapping[name], []).append(name)
    context_by_glyph: dict[str, list[str]] = {}
    for selector in sorted(context):
        context_by_glyph.setdefault(context[selector], []).append(selector)
        by_glyph.setdefault(context[selector], [])

    masks: dict[str, str] = {}
    missing: list[str] = []
    for glyph in sorted(by_glyph):
        if glyph.startswith(GLACIER):
            masks[glyph] = mask_url(glacier_svg(glacier[glyph.removeprefix(GLACIER)]))
            continue
        try:
            masks[glyph] = mask_url(fetch(f"icons/{glyph}.svg"))
        except urllib.error.HTTPError as error:
            if error.code != 404:
                raise
            missing.append(glyph)
    if missing:
        print(f"not in lucide-static@{LUCIDE_VERSION}: {missing}", file=sys.stderr)
        return 1

    license_text = fetch("LICENSE").strip().replace("*/", "* /")

    out: list[str] = [
        "/*",
        " * Glacier icons - the Glacier TV app's glyphs, and Lucide where it has none,",
        " * in place of Jellyfin's Material icons (ADR-0003).",
        " *",
        f" * GENERATED by scripts/build_lucide_icons.py from scripts/lucide-icons.map.json",
        f" * scripts/glacier-icons.json and lucide-static {LUCIDE_VERSION}. Do not edit by",
        " * hand; edit the map and re-run.",
        " *",
        " * Served by the plugin at /Glacier/icons.css and linked from index.html by",
        " * Glacier's middleware, never merged into CustomCss: it is large, and it",
        " * must be switchable on its own.",
        " *",
        " * The glyphs marked `glacier:` come from the Glacier TV app (glacier-androidtv,",
        " * GPL-3.0-or-later, Glacier contributors). Some of them are Lucide glyphs; the",
        " * notices below cover those too.",
        " *",
        " * Lucide is used under its licence, reproduced here as it requires:",
        " *",
    ]
    out += [(" * " + line).rstrip() for line in license_text.splitlines()]
    out += [" */", ""]

    out += [
        "/* Classic views: the glyph was a codepoint on ::before. Emptied and turned",
        "   into a 1em box painted through the mask. Only mapped names are listed -",
        "   a box without a mask would paint a solid square. */",
        ",\n".join(font_selector(name) for name in names) + " {",
        '  content: "";',
        "  display: inline-block;",
        "  width: 1em;",
        "  height: 1em;",
        "  vertical-align: top;",
        "  background-color: currentColor;",
        "  -webkit-mask: center / contain no-repeat;",
        "  mask: center / contain no-repeat;",
        "}",
        "",
        "/* Modern chrome: the MUI SVG element itself is painted through the mask,",
        "   its own paths are hidden. */",
        ",\n".join(mui_selector(name) for name in names) + " {",
        "  background-color: currentColor;",
        "  -webkit-mask: center / contain no-repeat;",
        "  mask: center / contain no-repeat;",
        "}",
        "",
        ",\n".join(mui_selector(name) + " > *" for name in names) + " {",
        "  display: none;",
        "}",
        "",
    ]
    contexts = sorted(context) + [LIGATURE_MARK]
    if contexts:
        out += [
            "/* Ligature icons, addressed by their container: the glyph name is the",
            "   element's text, so the text is pushed out of a 1em box and the mask",
            "   sits on ::before, laid over it. */",
            ",\n".join(contexts) + " {",
            "  position: relative;",
            "  display: inline-block;",
            "  width: 1em;",
            "  height: 1em;",
            "  overflow: hidden;",
            "  text-indent: -100em;",
            "  vertical-align: middle;",
            "}",
            "",
            ",\n".join(selector + "::before" for selector in contexts) + " {",
            '  content: "";',
            "  position: absolute;",
            "  inset: 0;",
            "  background-color: currentColor;",
            "  -webkit-mask: center / contain no-repeat;",
            "  mask: center / contain no-repeat;",
            "}",
            "",
        ]
    out += [
        "/* One rule per glyph, listing every Jellyfin name drawn with it. */",
    ]
    for glyph in sorted(by_glyph):
        selectors = []
        for name in by_glyph[glyph]:
            selectors += [font_selector(name), mui_selector(name)]
        selectors += [selector + "::before" for selector in context_by_glyph.get(glyph, [])]
        out += [
            f"/* {glyph} */" if glyph.startswith(GLACIER) else f"/* lucide: {glyph} */",
            ",\n".join(selectors) + " {",
            f"  -webkit-mask-image: {masks[glyph]};",
            f"  mask-image: {masks[glyph]};",
            "}",
            "",
        ]

    OUT_PATH.write_text("\n".join(out), encoding="utf-8", newline="\n")
    print(f"{OUT_PATH.relative_to(ROOT)}: {len(names)} names, {len(by_glyph)} glyphs, "
          f"{OUT_PATH.stat().st_size} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
