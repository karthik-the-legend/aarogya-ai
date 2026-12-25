"""Rule-based safety triage: the deterministic layer that outranks the LLM.

The rules live in web/data/triage.json so the server and the phone (offline,
web/js/triage.js) use exactly the same ones. tests/test_triage.py checks that
both implementations agree.

Only what the *user* said is scanned. Earlier versions also scanned the
generated answer, so any answer that listed warning signs ("go to hospital if
you have difficulty breathing") was replaced with a false emergency.
"""

import json
import re
import unicodedata
from dataclasses import dataclass
from enum import Enum
from pathlib import Path

RULES_PATH = Path(__file__).resolve().parent.parent / "web" / "data" / "triage.json"


class TriageLevel(str, Enum):
    GREEN = "green"
    YELLOW = "yellow"
    RED = "red"


@dataclass
class TriageResult:
    level: TriageLevel
    triggered: str = ""
    message: str = ""
    override: bool = False
    category: str = ""
    guide: str = ""


def _same(text: str) -> str:
    """Some letters (such as Bengali য় or Hindi ज़) can be typed in two ways. Make them one."""
    return unicodedata.normalize("NFC", text)


_DATA = json.loads(_same(RULES_PATH.read_text(encoding="utf-8")))
_RULES = [
    {
        **rule,
        "_en": [re.compile(p) for p in rule.get("en", [])],
        "_all": [re.compile(p) for p in rule.get("all", [])],
    }
    for rule in _DATA["rules"]
]
_NEGATION_CUES = _DATA["negation"]
_NEGATION_WINDOW = 24
_CLAUSE_BOUNDARY = re.compile(r"[.!?,;\n।]|\band\b|\bbut\b|\balso\b")


def _is_negated(text: str, start: int, end: int) -> bool:
    """True if a negation cue sits right beside the match, in the same clause.

    The match itself is never inspected: "सांस नहीं" (cannot breathe) contains
    a negation word that is part of the emergency.
    """
    before = _CLAUSE_BOUNDARY.split(text[max(0, start - _NEGATION_WINDOW):start])[-1]
    after = _CLAUSE_BOUNDARY.split(text[end:end + _NEGATION_WINDOW])[0]
    return any(cue in before or cue in after for cue in _NEGATION_CUES)


def _spans(rule: dict, text: str):
    for pattern in rule["_en"]:
        for m in pattern.finditer(text):
            yield m.start(), m.end()
    for phrase in rule.get("native", []):
        start = text.find(phrase)
        while start != -1:
            yield start, start + len(phrase)
            start = text.find(phrase, start + 1)


def _match(rule: dict, text: str) -> str:
    if rule["_all"]:
        found = [p.search(text) for p in rule["_all"]]
        return " + ".join(m.group(0) for m in found) if all(found) else ""
    for start, end in _spans(rule, text):
        if not _is_negated(text, start, end):
            return text[start:end]
    return ""


def classify(query: str, llm_response: str = "") -> TriageResult:
    """Classify the user's words. `llm_response` is accepted for old callers and ignored."""
    text = f" {_same(query).lower()} ".replace("’", "'")
    for level in (TriageLevel.RED, TriageLevel.YELLOW):
        for rule in _RULES:
            if rule["level"] != level.value:
                continue
            hit = _match(rule, text)
            if hit:
                red = level is TriageLevel.RED
                return TriageResult(
                    level=level,
                    triggered=hit,
                    message=emergency_message(hit) if red else "⚠️ Please see a doctor within 24 hours.",
                    override=red,
                    category=rule["id"],
                    guide=rule.get("guide", ""),
                )
    return TriageResult(level=TriageLevel.GREEN)


_ASKS_FOR_FACTS = re.compile(
    r"\b(what (is|are|causes)|symptoms? of|signs? of|causes? of|how (to|can|do) (i |we )?(prevent|avoid)|"
    r"difference between|tell me about|information (on|about)|how does|why does)\b"
)
_ABOUT_SOMEONE = re.compile(
    r"\b(i|i'm|i've|my|me|he|she|his|her|him|they|we|our|now|today|since|suddenly|just|help)\b"
)


def is_informational(query_en: str) -> bool:
    """"What are the signs of a stroke?" as opposed to someone having one now."""
    text = query_en.lower().replace("’", "'")
    return bool(_ASKS_FOR_FACTS.search(text)) and not _ABOUT_SOMEONE.search(text)


_SCRIPTS = [
    ("hi", 0x0900, 0x097F), ("bn", 0x0980, 0x09FF), ("pa", 0x0A00, 0x0A7F),
    ("gu", 0x0A80, 0x0AFF), ("od", 0x0B00, 0x0B7F), ("ta", 0x0B80, 0x0BFF),
    ("te", 0x0C00, 0x0C7F), ("kn", 0x0C80, 0x0CFF), ("ml", 0x0D00, 0x0D7F),
]

_EMERGENCY = {
    "en": "🚨 EMERGENCY. Call 108 now or go to the nearest hospital. Do not wait.",
    "hi": "🚨 यह आपातकाल है। तुरंत 108 पर कॉल करें या नजदीकी अस्पताल जाएं। देरी मत करें।",
    "ta": "🚨 இது அவசரநிலை. உடனடியாக 108 ஐ அழைக்கவும் அல்லது அருகிலுள்ள மருத்துவமனைக்குச் செல்லவும்.",
    "te": "🚨 ఇది అత్యవసరం. వెంటనే 108 కి కాల్ చేయండి లేదా దగ్గరి ఆసుపత్రికి వెళ్లండి.",
    "kn": "🚨 ಇದು ತುರ್ತು ಪರಿಸ್ಥಿತಿ. ತಕ್ಷಣ 108 ಗೆ ಕರೆ ಮಾಡಿ ಅಥವಾ ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗೆ ಹೋಗಿ.",
    "ml": "🚨 ഇത് അടിയന്തരാവസ്ഥയാണ്. ഉടൻ 108 ൽ വിളിക്കുക അല്ലെങ്കിൽ അടുത്തുള്ള ആശുപത്രിയിൽ പോകുക.",
    "bn": "🚨 এটি জরুরি অবস্থা। এখনই 108 নম্বরে কল করুন বা কাছের হাসপাতালে যান।",
    "gu": "🚨 આ ઇમરજન્સી છે. તરત 108 પર કૉલ કરો અથવા નજીકની હોસ્પિટલમાં જાઓ.",
    "pa": "🚨 ਇਹ ਐਮਰਜੈਂਸੀ ਹੈ। ਤੁਰੰਤ 108 'ਤੇ ਕਾਲ ਕਰੋ ਜਾਂ ਨੇੜਲੇ ਹਸਪਤਾਲ ਜਾਓ।",
    "od": "🚨 ଏହା ଜରୁରୀ ଅବସ୍ଥା। ତୁରନ୍ତ 108 କୁ କଲ୍ କରନ୍ତୁ କିମ୍ବା ନିକଟସ୍ଥ ଡାକ୍ତରଖାନା ଯାଆନ୍ତୁ।",
}


def detect_script(text: str) -> str:
    """Language guess from the script. Devanagari is reported as Hindi."""
    for ch in text:
        for lang, lo, hi in _SCRIPTS:
            if lo <= ord(ch) <= hi:
                return lang
    return "en"


def emergency_message(text: str) -> str:
    return _EMERGENCY[detect_script(text)]


# Names the older scripts in this folder import.
_detect_script, _emergency_message = detect_script, emergency_message
EMERGENCY_KEYWORDS = [
    p for r in _DATA["rules"] if r["level"] == "red" for p in r.get("en", []) + r.get("native", [])
]
MONITOR_KEYWORDS = [
    p for r in _DATA["rules"] if r["id"] == "monitor" for p in r.get("en", []) + r.get("native", [])
]
