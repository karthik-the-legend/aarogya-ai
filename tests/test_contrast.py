"""Every text and background pair in web/css/tokens.css must be readable (WCAG 2.2 AA): 4.5 for text, 3 for edges and icons."""
import re
from pathlib import Path

import pytest

CSS = (Path(__file__).parent.parent / "web" / "css" / "tokens.css").read_text(encoding="utf-8")
BLOCKS = {"light": CSS.split(":root {")[1].split("}")[0], "dark": CSS.split(":root[data-theme=dark] {")[1].split("}")[0]}
TEXT = [(ink, back) for back in ("bg", "surface", "raised") for ink in ("heading", "text", "muted", "primary", "danger", "warn", "ok", "info")]
TEXT += [("on-primary", "primary"), ("on-primary", "primary-press"), ("on-subtle", "subtle"), ("on-danger", "danger"), ("on-sos", "sos"), ("text", "subtle"), ("heading", "subtle")]
TEXT += [(ink, f"{kind}-bg") for kind in ("danger", "warn", "ok", "info") for ink in ("heading", "text", kind)] + [("danger-ink", "danger-bg"), ("warn-ink", "warn-bg")]
EDGES = [("sos", "bg"), ("sos", "surface"), ("sos", "danger-bg"), ("edge", "bg"), ("edge", "surface"), ("edge", "raised")]


def light(code):
    code = code if len(code) == 6 else "".join(c * 2 for c in code)
    parts = [int(code[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    r, g, b = [p / 12.92 if p <= 0.04045 else ((p + 0.055) / 1.055) ** 2.4 for p in parts]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


@pytest.mark.parametrize("theme", BLOCKS)
def test_colours_are_readable(theme):
    colours = dict(re.findall(r"--([\w-]+): #([0-9a-f]{3,6})\b", BLOCKS[theme]))
    weak = []
    for pairs, least in ((TEXT, 4.5), (EDGES, 3)):
        for ink, back in pairs:
            a, b = sorted((light(colours[ink]), light(colours[back])))
            ratio = (b + 0.05) / (a + 0.05)
            if ratio < least:
                weak.append(f"{ink} on {back}: {ratio:.2f}")
    assert not weak
