"""Build data/kb.json.gz, the searchable knowledge base.

    python backend/build_kb.py --medlineplus mplus_topics.xml --who DIR

Sources
  * MedlinePlus health topics (US National Library of Medicine, public domain),
    from https://medlineplus.gov/xml.html
  * WHO fact sheets (CC BY-NC-SA 3.0 IGO), saved as who_<slug>.html
  * the PDFs listed in data/sources.txt
"""

import argparse
import gzip
import html
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = DATA / "kb.json.gz"
MAX_WORDS = 170

# Topics about the US health system or outside what this app should answer.
SKIP = re.compile(
    r"Medicare|Medicaid|Managed Care|Veterans|Health Insurance|Health Occupations|Financial Assistance|"
    r"Clinical Trials|Cloning|Health Statistics|Medical Ethics|Patient Rights|Personal Health Records|"
    r"Biodefense|Club Drugs|Oil Spills|Tornadoes|Hurricanes|Understanding Medical Research|Tanning|"
    r"Piercing|Botox|Cosmetics|Nursing Homes|Assisted Living|Occupational Health for|Medical Device"
)


def clean(fragment: str) -> str:
    fragment = re.sub(r"<li[^>]*>", "\n- ", fragment)
    fragment = re.sub(r"</?(p|ul|ol|div|h\d|br)[^>]*>", "\n", fragment)
    text = html.unescape(re.sub(r"<[^>]+>", "", fragment)).replace("\xa0", " ").replace("\u200b", "")
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.split("\n")]
    return "\n".join(line for line in lines if line and line != "-")


def pack(paragraphs: list[str]) -> list[str]:
    """Join paragraphs into passages of up to MAX_WORDS."""
    out, current, size = [], [], 0
    for para in paragraphs:
        n = len(para.split())
        if current and size + n > MAX_WORDS:
            out.append("\n".join(current))
            current, size = [], 0
        current.append(para)
        size += n
    if current:
        out.append("\n".join(current))
    return out


def by_heading(body: str) -> list[tuple[str, str]]:
    """Split HTML into (heading, passage) pairs."""
    parts = re.split(r"<h[23][^>]*>(.*?)</h[23]>", body, flags=re.S)
    sections = [("", parts[0])] + list(zip(parts[1::2], parts[2::2]))
    return [
        (clean(heading).replace("\n", " "), passage)
        for heading, section in sections
        for passage in pack(clean(section).split("\n"))
        if len(passage.split()) >= 8
    ]


def medlineplus(path: Path):
    for topic in ET.parse(path).getroot().iter("health-topic"):
        title = topic.get("title", "")
        summary = topic.findtext("full-summary") or ""
        if topic.get("language") != "English" or not summary or SKIP.search(title):
            continue
        aliases = [a.text for a in topic.iter("also-called") if a.text]
        for heading, passage in by_heading(summary):
            yield dict(title=title, aliases=aliases, heading=heading, org="NIH MedlinePlus",
                       url=topic.get("url"), text=passage)


def who(folder: Path):
    for page in sorted(folder.glob("who_*.html")):
        raw = page.read_text(encoding="utf-8", errors="ignore")
        title = re.search(r"<h1[^>]*>(.*?)</h1>", raw, re.S)
        start = raw.find('<article class="sf-detail-body-wrapper"')
        if not title or start < 0:
            print("  skipped (incomplete page):", page.name)
            continue
        body = re.sub(r"<(script|style).*?</\1>", "", raw[start:raw.find("</article>", start)], flags=re.S)
        body = re.split(r"<h[23][^>]*>\s*(?:WHO response|References?)", body)[0]
        slug = page.stem.removeprefix("who_")
        for heading, passage in by_heading(body):
            yield dict(title=clean(title.group(1)), aliases=[], heading=heading, org="World Health Organization",
                       url=f"https://www.who.int/news-room/fact-sheets/detail/{slug}", text=passage)


def pdfs():
    from pypdf import PdfReader

    entries, name = {}, None
    for line in (DATA / "sources.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line.endswith(".pdf"):
            name = line
            entries[name] = {}
        elif name and ":" in line and not line.startswith("#"):
            key, _, value = line.partition(":")
            entries[name][key.strip().lower()] = value.strip()
    for name, meta in entries.items():
        for number, page in enumerate(PdfReader(DATA / name).pages, 1):
            words = (page.extract_text() or "").split()
            for i in range(0, len(words), MAX_WORDS):
                chunk = " ".join(words[i:i + MAX_WORDS])
                if len(chunk.split()) >= 30 and not re.search(r"URAC|A\.D\.A\.M", chunk):
                    yield dict(title=meta.get("title", name), aliases=[], heading=f"page {number}",
                               org=meta.get("source", ""), url=meta.get("url", ""), text=chunk)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--medlineplus", type=Path, required=True)
    ap.add_argument("--who", type=Path, required=True)
    args = ap.parse_args()
    chunks = [*medlineplus(args.medlineplus), *who(args.who), *pdfs()]
    with gzip.open(OUT, "wt", encoding="utf-8") as f:
        json.dump(chunks, f, ensure_ascii=False)
    print(f"{len(chunks)} passages, {len({c['title'] for c in chunks})} topics, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
