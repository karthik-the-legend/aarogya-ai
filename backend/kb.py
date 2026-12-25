"""Keyword search over data/kb.json.gz. Loads in about a second, no ML models."""

import gzip
import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from rank_bm25 import BM25Okapi

ROOT = Path(__file__).resolve().parent.parent
KB_PATH = ROOT / "data" / "kb.json.gz"

_STOP = set(
    "a an and are as at be but by can do does for from has have he her his how i if in is it its my of on or she "
    "should so that the their them there these they this to was we what when which who will with you your".split()
)
# Indian/British wording -> the wording the (mostly American) sources use.
_SYNONYMS = {
    "sugar": "diabetes glucose", "bp": "blood pressure", "tb": "tuberculosis", "loose": "diarrhea",
    "motions": "diarrhea", "diarrhoea": "diarrhea", "anaemia": "anemia", "paracetamol": "acetaminophen",
    "gas": "indigestion heartburn", "acidity": "heartburn reflux", "piles": "hemorrhoids", "fits": "seizures",
    "fit": "seizure", "periods": "menstruation", "period": "menstruation", "ors": "dehydration rehydration",
    "delivery": "childbirth", "labour": "labor", "jab": "vaccine", "injection": "vaccine",
    "snakebite": "snake bite", "ringworm": "tinea", "leucorrhoea": "vaginitis", "oedema": "edema",
}


def _stem(word: str) -> str:
    for suffix in ("ies", "es", "s"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 3 and not word.endswith(("ss", "is", "us")):
            return word[: -len(suffix)] + ("y" if suffix == "ies" else "")
    return word


def tokens(text: str) -> list[str]:
    words = re.findall(r"[a-z0-9]+", text.lower())
    expanded = [w for word in words for w in (word, *_SYNONYMS.get(word, "").split())]
    return [_stem(w) for w in expanded if w not in _STOP]


@lru_cache
def guide_words(lang: str) -> dict:
    """Every fixed text of the app in one language."""
    return json.loads((ROOT / "web" / "data" / "i18n" / f"{lang}.json").read_text(encoding="utf-8"))


def guide_rows() -> list[dict]:
    """The app's own first aid guides, so answers agree with what the app shows offline."""
    data = ROOT / "web" / "data"
    guides = json.loads((data / "content.json").read_text(encoding="utf-8"))["guides"]
    words = guide_words("en")
    rows = []
    for g in guides:
        do = [words[f"g.{g['id']}.do.{i}"] for i in range(g["do"])]
        dont = [words[f"g.{g['id']}.dont.{i}"] for i in range(g["dont"])]
        rows.append({
            "guide": g["id"], "title": words[f"g.{g['id']}.title"], "aliases": [], "heading": "What to do in India",
            "org": g["source"], "url": g["url"],
            "text": "Do:\n- " + "\n- ".join(do) + "\nAvoid:\n- " + "\n- ".join(dont),
        })
    return rows


@dataclass
class Passage:
    title: str
    heading: str
    org: str
    url: str
    text: str
    score: float = 0.0


class KnowledgeBase:
    def __init__(self, path: Path = KB_PATH):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            self.rows = guide_rows() + json.load(f)
        self._guides = {r["guide"]: i for i, r in enumerate(self.rows) if r.get("guide")}
        self._titles = [set(tokens(r["title"])) for r in self.rows]
        self._names = [
            [set(tokens(n)) for n in (r["title"], *r["aliases"])] for r in self.rows
        ]
        self._bm25 = BM25Okapi([
            tokens(" ".join([r["title"]] * 3 + r["aliases"] + [r["heading"]] * 2 + [r["text"]])) for r in self.rows
        ])

    def search(self, query: str, topics: list[str] = (), k: int = 6, guide: str = "") -> list[Passage]:
        """Rank passages for `query`; `topics` are likely topic names and count extra.
        The passage for `guide`, if any, always comes first."""
        terms = tokens(query)
        for topic in topics:
            terms += tokens(topic) * 2
        if not terms:
            return []
        scores = self._bm25.get_scores(terms)
        wanted = [set(tokens(t)) for t in topics if tokens(t)]
        for i, names in enumerate(self._names):
            if scores[i] > 0 and any(name and name == want for want in wanted for name in names):
                scores[i] *= 1.6
        if guide in self._guides:
            scores[self._guides[guide]] = max(scores) + 1
        picked, per_title = [], {}
        for i in sorted(range(len(scores)), key=lambda i: -scores[i]):
            row = self.rows[i]
            if scores[i] <= 0 or len(picked) == k:
                break
            if per_title.get(row["title"], 0) >= 3:  # leave room for a second topic
                continue
            per_title[row["title"]] = per_title.get(row["title"], 0) + 1
            picked.append(Passage(row["title"], row["heading"], row["org"], row["url"], row["text"], float(scores[i])))
        return picked
