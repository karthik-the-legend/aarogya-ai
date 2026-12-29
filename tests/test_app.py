"""The web server and the files the app ships."""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import main
from llm import LLMUnavailable

WEB = Path(__file__).resolve().parent.parent / "web"
LANGS = "en hi kn ta te ml mr bn gu pa od".split()


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app) as c:
        yield c


def test_pages_and_types(client):
    assert "text/html" in client.get("/").headers["content-type"]
    for path, kind in [("/js/app.js", "javascript"), ("/icons/sprite.svg", "svg"), ("/manifest.webmanifest", "manifest")]:
        r = client.get(path)
        assert r.status_code == 200 and kind in r.headers["content-type"]
    assert client.get("/api/health").json()["app"] == "aarogya"
    assert client.get("/.env").status_code == 404
    assert client.get("/..%2f.env").status_code == 404


def test_ask_streams_an_emergency(client):
    r = client.post("/api/ask", json={"query": "chest pain and sweating", "lang": "en"})
    assert json.loads(r.text.strip().splitlines()[-1])["kind"] == "emergency"


@pytest.mark.parametrize("body", [{"query": "", "lang": "en"}, {"query": "x", "lang": "fr"}, {"lang": "en"}])
def test_bad_requests(client, body):
    assert client.post("/api/ask", json=body).status_code == 422


def test_model_failure_becomes_an_error_event(client, monkeypatch):
    async def down(*a, **k):
        raise LLMUnavailable()
    monkeypatch.setattr(client.app.state.llm, "json", down)
    r = client.post("/api/ask", json={"query": "what is glaucoma", "lang": "en"})
    assert json.loads(r.text.strip().splitlines()[-1])["type"] == "error"


def test_every_language_is_complete():
    english = json.loads((WEB / "data/i18n/en.json").read_text(encoding="utf-8"))
    for lang in LANGS:
        words = json.loads((WEB / f"data/i18n/{lang}.json").read_text(encoding="utf-8"))
        assert words.keys() == english.keys(), lang
        for key, text in words.items():
            assert text.strip(), (lang, key)
            assert re.findall(r"\{\w+\}", text) == re.findall(r"\{\w+\}", english[key]), (lang, key)
            for number in ("108", "112", "104", "14416", "1800 116 117"):
                assert number not in english[key] or number in text, (lang, key)


def test_no_english_words_left_for_guide_names():
    for lang in LANGS[1:]:
        assert "Not breathing" not in (WEB / f"data/i18n/{lang}.json").read_text(encoding="utf-8"), lang


def test_website_files_exist():
    site = WEB / "site"
    page = (site / "index.html").read_text(encoding="utf-8")
    for link in re.findall(r'(?:href|src)="([^"#:]+)"', page):
        if link not in ("../", "../Aarogya.apk"):
            assert (site / link).resolve().is_file(), link


def test_every_icon_and_offline_file_exists():
    sprite = set(re.findall(r'<symbol id="([\w-]+)"', (WEB / "icons/sprite.svg").read_text(encoding="utf-8")))
    code = (WEB / "js/app.js").read_text(encoding="utf-8")
    content = json.loads((WEB / "data/content.json").read_text(encoding="utf-8"))
    used = set(re.findall(r"icon\('([\w-]+)'\)", code))
    used |= {g["icon"] for g in content["guides"]} | {c["icon"] for c in content["calls"]}
    used |= {s["icon"] for signs in content["signs"].values() for s in signs}
    used |= {x["icon"] for x in content["topics"]}
    assert used <= sprite, used - sprite
    worker = (WEB / "sw.js").read_text(encoding="utf-8")
    for name in re.findall(r"'((?:css|icons|data|img)/[\w./-]+|manifest\.webmanifest)'", worker):
        assert (WEB / name).exists(), name


def test_scripts_parse():
    if not shutil.which("node"):
        pytest.skip("node is not installed")
    for f in (WEB / "js").glob("*.js"):
        subprocess.run(["node", "--check", str(f)], check=True, capture_output=True)


def test_offline_guides_and_speech_pieces():
    if not shutil.which("node"):
        pytest.skip("node is not installed")
    r = subprocess.run(["node", str(Path(__file__).with_name("voice_and_offline.mjs"))], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr


def test_public_limits(client, monkeypatch):
    main._hits.clear()
    monkeypatch.setattr(main, "_today", {"day": "", "total": 0, "people": main.defaultdict(int)})
    monkeypatch.setattr(main, "BEHIND_PROXY", True)
    monkeypatch.setattr(main, "PER_DAY", 2)
    monkeypatch.setattr(main, "TOTAL_PER_DAY", 3)
    site = "https://karthik-the-legend.github.io"

    def go(who, **more):
        return client.post("/api/ask", json={"query": "chest pain and sweating", "lang": "en"},
                           headers={"cf-connecting-ip": who, "origin": site, **more})

    assert [go("1.1.1.1").status_code for _ in range(3)] == [200, 200, 503]  # one visitor's day
    assert go("1.1.1.1", **{"x-forwarded-for": "9.9.9.9"}).status_code == 503  # a made-up address does not help
    assert [go("2.2.2.2").status_code for _ in range(2)] == [200, 503]  # everybody's day
    refused = go("3.3.3.3")
    assert refused.status_code == 503 and refused.headers["access-control-allow-origin"] == site
    assert client.post("/api/listen", content=b"x", headers={"content-length": "99999999"}).status_code == 413
    main._hits.clear()


def test_only_our_pages_may_call_from_a_browser(client):
    ask = {"Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"}
    for origin, ok in (("https://karthik-the-legend.github.io", True), ("https://localhost", True), ("https://example.com", False)):
        r = client.options("/api/ask", headers={"Origin": origin, **ask})
        assert (r.headers.get("access-control-allow-origin") == origin) is ok


def test_every_language_uses_only_its_own_letters():
    """A letter of another Indian script looks almost right on screen, but the voice cannot read it."""
    start = {"hi": 0x900, "mr": 0x900, "bn": 0x980, "pa": 0xA00, "gu": 0xA80, "od": 0xB00, "ta": 0xB80, "te": 0xC00, "kn": 0xC80, "ml": 0xD00}
    wrong = []
    for folder in ("data/i18n", "site/i18n"):
        for lang, first in start.items():
            words = json.loads((WEB / folder / f"{lang}.json").read_text(encoding="utf-8"))
            own = set(range(first, first + 0x80)) | {0x964, 0x965}  # the full stop of Hindi is shared
            wrong += [f"{folder} {lang} {key}" for key, text in words.items() if any(0x900 <= ord(c) < 0xD80 and ord(c) not in own for c in text)]
    assert not wrong


def test_step_counter_is_not_half_english():
    for lang in LANGS[1:]:
        assert " of " not in json.loads((WEB / f"data/i18n/{lang}.json").read_text(encoding="utf-8"))["step"], lang


def test_offline_copy_opens_from_any_address():
    """index.html was not in the stored list, so on a dead network that address stayed blank."""
    for file in ("sw.js", "site/sw.js"):
        code = (WEB / file).read_text(encoding="utf-8")
        assert "=== 'navigate'" in code and "'./'" in code, file
