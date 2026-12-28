"""Makes tiny fonts that hold only the names of the languages, so a language list does not download every script's full font.
Needs: pip install fonttools brotli. Run again only if a name in LANGS (web/js/ui.js) changes."""
from pathlib import Path
from fontTools import subset

FONTS = Path(__file__).parent.parent / "web" / "fonts"
NAMES = {"devanagari": "हिन्दी मराठी", "bengali": "বাংলা", "telugu": "తెలుగు", "tamil": "தமிழ்", "gujarati": "ગુજરાતી", "kannada": "ಕನ್ನಡ", "oriya": "ଓଡ଼ିଆ", "malayalam": "മലയാളം", "gurmukhi": "ਪੰਜਾਬੀ"}

css = []
for script, text in NAMES.items():
    out = FONTS / f"name-{script}.woff2"
    chars = sorted({ord(c) for c in text if c != " "})
    subset.main([str(FONTS / f"noto-sans-{script}.woff2"), f"--unicodes={','.join(f'{c:X}' for c in chars)}", "--layout-features=*", "--flavor=woff2", f"--output-file={out}"])
    css.append(f'@font-face {{ font-family: "Names"; src: url("../fonts/{out.name}") format("woff2"); font-weight: 100 900; font-display: swap; unicode-range: {", ".join(f"U+{c:X}" for c in chars)}; }}')
    print(out.name, out.stat().st_size)
target = FONTS.parent / "css" / "fonts.css"
old = target.read_text(encoding="utf-8").split("/* Language names")[0].rstrip()
target.write_text(old + "\n/* Language names only, a few KB each. Made by tools/name_fonts.py */\n" + "\n".join(css) + "\n", encoding="utf-8", newline="\n")
