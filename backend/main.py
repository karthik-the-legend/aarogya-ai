"""Aarogya web server: the API and the app itself.

    python backend/main.py            then open http://localhost:8765
"""

import json
import logging
import mimetypes
import os
import sys
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

sys.path.insert(0, str(Path(__file__).resolve().parent))

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

from assistant import Assistant
from kb import KnowledgeBase
from languages import LANGUAGES
from llm import LLM, LLMUnavailable
from speech import Speech, SpeechUnavailable

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("aarogya")

VERSION = "5.0.0"
MAX_AUDIO = 6 * 1024 * 1024
PER_MINUTE = int(os.getenv("RATE_LIMIT_PER_MINUTE", "40"))  # for one visitor
PER_DAY = int(os.getenv("DAILY_LIMIT_PER_VISITOR", "0"))  # 0 means no limit
TOTAL_PER_DAY = int(os.getenv("DAILY_LIMIT_TOTAL", "0"))
BEHIND_PROXY = os.getenv("BEHIND_PROXY", "") == "1"  # set on the public host only


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(timeout=httpx.Timeout(22, connect=6)) as client:
        app.state.llm = LLM(client)
        app.state.speech = Speech(client)
        app.state.assistant = Assistant(app.state.llm, KnowledgeBase())
        log.info("ready: language models %s", [name for name, _ in app.state.llm.providers] or "NONE")
        yield


app = FastAPI(title="Aarogya", version=VERSION, lifespan=lifespan)
# The Android app and the website are served from their own addresses and call this server.
ORIGINS = ["https://localhost", "http://localhost", "capacitor://localhost", "https://karthik-the-legend.github.io"]

_hits: dict[str, deque] = defaultdict(deque)
_today = {"day": "", "total": 0, "people": defaultdict(int)}


def visitor(request: Request) -> str:
    """The caller's address. Behind a host's proxy, the address the proxy adds; anyone can write the others."""
    if BEHIND_PROXY:
        found = request.headers.get("cf-connecting-ip") or request.headers.get("x-forwarded-for", "").split(",")[-1]
        if found.strip():
            return found.strip()[:64]
    return request.client.host if request.client else "?"


def refuse(request: Request) -> Response | None:
    """Keeps one visitor, or one busy day, from using up the AI services for everybody. Addresses stay in memory only."""
    def no(status, why):
        return Response(json.dumps({"detail": why}), status, media_type="application/json")

    size = request.headers.get("content-length", "")
    if not size.isdigit():
        return no(411, "length required")
    if int(size) > MAX_AUDIO + 64 * 1024:
        return no(413, "too large")
    now, who, day = time.monotonic(), visitor(request), time.strftime("%Y-%m-%d", time.gmtime())
    if _today["day"] != day:
        _today.update(day=day, total=0, people=defaultdict(int))
    recent = _hits[who]
    while recent and now - recent[0] > 60:
        recent.popleft()
    if len(recent) >= PER_MINUTE:
        return no(429, "busy")
    if (PER_DAY and _today["people"][who] >= PER_DAY) or (TOTAL_PER_DAY and _today["total"] >= TOTAL_PER_DAY):
        return no(503, "daily limit")
    recent.append(now)
    _today["total"] += 1
    _today["people"][who] += 1
    if len(_hits) > 5000:
        for key in [k for k, v in _hits.items() if not v or now - v[-1] > 60]:
            del _hits[key]
    return None


@app.middleware("http")
async def limit_and_label(request: Request, call_next):
    if request.method == "POST" and request.url.path.startswith("/api/"):
        refused = refuse(request)
        if refused:
            return refused
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    if not request.url.path.startswith("/fonts/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


# Added last so that it wraps the limits too: the app can then read "busy" instead of a network error.
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=["GET", "POST"], allow_headers=["Content-Type"])


Lang = Literal["hi", "kn", "ta", "te", "ml", "mr", "bn", "gu", "pa", "od", "en"]


class Turn(BaseModel):
    question: str = Field(max_length=600)
    answer: str = Field(max_length=1200)


class Profile(BaseModel):
    who: Literal["me", "child", "mother", "father", "other"] = "me"
    age: str = Field("", max_length=40)
    pregnant: bool = False
    conditions: list[str] = Field([], max_length=8)

    @field_validator("conditions")
    @classmethod
    def short(cls, v):
        return [c[:40] for c in v]


Short = Field("", max_length=300)


class Details(BaseModel):
    """What the guided assessment collected. Used for this answer only and never stored."""
    sex: Literal["", "female", "male", "other"] = ""
    place_on_body: str = Short
    symptoms: list[str] = Field([], max_length=16)
    started: str = Short
    change: str = Short
    severity: str = Short
    pattern: str = Short
    better_or_worse_with: str = Short
    had_before: str = Short
    already_taken: str = Short
    medicines_now: str = Short
    allergies: str = Short
    past_operations: str = Short
    smoking_or_alcohol: str = Short
    illness_in_family: str = Short
    follow_up_answers: list[str] = Field([], max_length=4)

    @field_validator("symptoms", "follow_up_answers")
    @classmethod
    def short(cls, v):
        return [x[:300] for x in v]


class AskRequest(BaseModel):
    query: str = Field(min_length=1, max_length=600)
    lang: Lang = "en"
    history: list[Turn] = Field([], max_length=6)
    profile: Profile = Profile()
    not_emergency: bool = False  # the person dismissed the emergency screen
    details: Details | None = None  # set by the guided assessment

    @field_validator("query")
    @classmethod
    def not_blank(cls, v):
        if not v.strip():
            raise ValueError("empty question")
        return v.strip()


class FollowUpRequest(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    lang: Lang = "en"
    profile: Profile = Profile()


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=6000)
    lang: Lang = "en"


@app.post("/api/ask")
async def ask(body: AskRequest, request: Request):
    """Newline-delimited JSON events, ending with type "answer" or "error"."""
    async def events():
        started, last = time.monotonic(), {}
        try:
            async for event in request.app.state.assistant.ask(
                body.query, body.lang, [t.model_dump() for t in body.history],
                {**body.profile.model_dump(), "details": body.details.model_dump() if body.details else None}, body.not_emergency, body.details is not None
            ):
                last = event
                yield json.dumps(event, ensure_ascii=False) + "\n"
        except LLMUnavailable:
            last = {"type": "error", "code": "unavailable"}
            yield json.dumps(last) + "\n"
        except Exception:
            log.exception("ask failed")
            last = {"type": "error", "code": "internal"}
            yield json.dumps(last) + "\n"
        # Never log what was asked or answered.
        log.info("ask lang=%s kind=%s level=%s removed=%s %.1fs", body.lang, last.get("kind", last.get("code")),
                 last.get("level"), last.get("removed"), time.monotonic() - started)

    return StreamingResponse(events(), media_type="application/x-ndjson", headers={"X-Accel-Buffering": "no"})


@app.post("/api/follow-up")
async def follow_up(body: FollowUpRequest, request: Request):
    """Which part of the body, which symptoms, and what to ask next; or an emergency."""
    try:
        return await request.app.state.assistant.follow_up(body.text.strip(), body.lang, body.profile.model_dump())
    except LLMUnavailable as e:
        raise HTTPException(503, "no answer") from e


@app.post("/api/listen")
async def listen(request: Request, audio: UploadFile = File(...), lang: str = Form("")):
    data = await audio.read(MAX_AUDIO + 1)
    if len(data) > MAX_AUDIO:
        raise HTTPException(413, "recording too long")
    if len(data) < 800:
        raise HTTPException(422, "recording too short")
    mime = (audio.content_type or "audio/webm").split(";")[0]
    try:
        return await request.app.state.speech.listen(data, mime, lang)
    except SpeechUnavailable as e:
        log.warning("listen: %s", e)
        raise HTTPException(503, "speech unavailable") from e


@app.post("/api/speak")
async def speak(body: SpeakRequest, request: Request):
    try:
        return Response(await request.app.state.speech.speak(body.text, body.lang), media_type="audio/mpeg")
    except SpeechUnavailable as e:
        log.warning("speak: %s", e)
        raise HTTPException(503, "speech unavailable") from e


@app.get("/api/health")
async def health(request: Request):
    state = request.app.state
    return {"app": "aarogya", "version": VERSION, "answers": bool(state.llm.providers), "speech": bool(state.speech.key),
            "topics": len({r["title"] for r in state.assistant.kb.rows}), "languages": list(LANGUAGES)}


# Windows takes these from the registry, where they are often missing or wrong.
for kind, ext in (("font/woff2", ".woff2"), ("image/webp", ".webp"), ("application/manifest+json", ".webmanifest"), ("text/javascript", ".js"), ("model/gltf-binary", ".glb")):
    mimetypes.add_type(kind, ext)


@app.api_route("/Aarogya.apk", methods=["GET", "HEAD"], include_in_schema=False)
async def android_app():
    """The website's download button, when the app has been built on this computer."""
    if not (ROOT / "Aarogya.apk").is_file():
        raise HTTPException(404, "not built")
    return FileResponse(ROOT / "Aarogya.apk", media_type="application/vnd.android.package-archive", filename="Aarogya.apk")


app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=os.getenv("HOST", "0.0.0.0"), port=int(os.getenv("PORT", "8765")), log_level="warning")
