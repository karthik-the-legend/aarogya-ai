import json
import shutil
import subprocess
from pathlib import Path

import pytest

from triage import classify, is_informational

HERE = Path(__file__).parent
CASES = json.loads((HERE / "triage_cases.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("expected,text", CASES)
def test_level(expected, text):
    result = classify(text)
    assert result.level.value == expected, result


def test_answer_text_never_raises_the_level():
    answer = "Rest and drink fluids. Go to hospital if you have difficulty breathing or a seizure."
    assert classify("What should I do for a cold?", answer).level.value == "green"


@pytest.mark.parametrize("text,expected", [
    ("What are the symptoms of a stroke?", True),
    ("What is snakebite first aid", True),
    ("What should I do, my father has chest pain", False),
    ("snake bite what to do", False),
    ("I have signs of a stroke", False),
])
def test_informational(text, expected):
    assert is_informational(text) is expected


@pytest.mark.skipif(not shutil.which("node"), reason="node not installed")
def test_phone_rules_match_server_rules():
    out = subprocess.run(
        ["node", str(HERE / "triage_parity.mjs")], capture_output=True, text=True, encoding="utf-8", timeout=60
    )
    assert out.returncode == 0, out.stdout + out.stderr
    phone = json.loads(out.stdout)
    server = [[r.level.value, r.category] for r in (classify(t) for _, t in CASES)]
    assert phone == server


def test_emergencies_match_however_the_letters_are_encoded():
    """One Indian letter can be stored as one or two code points, depending on the keyboard."""
    import json
    import unicodedata

    from triage import RULES_PATH
    phrases = [p for r in json.loads(RULES_PATH.read_text(encoding="utf-8"))["rules"] if r["level"] == "red" for p in r.get("native", [])]
    split = {ord(c): unicodedata.normalize("NFD", c) for c in "क़ख़ग़ज़ड़ढ़फ़য়ড়ঢ়ਸ਼ਖ਼ਗ਼ਜ਼ਫ਼ଡ଼ଢ଼" if len(c) == 1}
    joined = {v: chr(k) for k, v in ((c, unicodedata.normalize("NFD", chr(c))) for c in [*range(0x958, 0x960), 0x9DC, 0x9DD, 0x9DF, 0xA33, 0xA36, 0xA59, 0xA5A, 0xA5B, 0xA5E, 0xB5C, 0xB5D])}
    for phrase in phrases:
        one = unicodedata.normalize("NFD", phrase)
        for pair, single in joined.items():
            one = one.replace(pair, single)
        for form in (phrase.translate(split), unicodedata.normalize("NFD", phrase), one):
            assert classify(form).level.value == "red", phrase
