"""Speech to text and text to speech through Sarvam AI."""

import base64
import hashlib
import os
from collections import OrderedDict

import httpx

from languages import LANGUAGES

BASE = "https://api.sarvam.ai"
MAX_TTS_CHARS = 2400  # the REST endpoint accepts 2,500


class SpeechUnavailable(RuntimeError):
    pass


class Speech:
    def __init__(self, client: httpx.AsyncClient):
        self.client = client
        self.key = os.getenv("SARVAM_API_KEY", "").strip()
        self._cache: OrderedDict[str, bytes] = OrderedDict()

    def _headers(self) -> dict:
        if not self.key:
            raise SpeechUnavailable("SARVAM_API_KEY is not set")
        return {"api-subscription-key": self.key}

    async def _post(self, path: str, **kwargs) -> dict:
        try:
            r = await self.client.post(BASE + path, headers=self._headers(), **kwargs)
            r.raise_for_status()
            return r.json()
        except httpx.HTTPStatusError as e:
            raise SpeechUnavailable(f"speech service returned {e.response.status_code}") from e
        except httpx.HTTPError as e:
            raise SpeechUnavailable("speech service could not be reached") from e

    async def listen(self, audio: bytes, mime: str, lang: str) -> dict:
        """Transcribe up to 30 seconds. An unknown `lang` means detect it."""
        code = LANGUAGES[lang].sarvam if lang in LANGUAGES else "unknown"
        data = await self._post(
            "/speech-to-text",
            files={"file": ("question", audio, mime)},
            data={"model": "saaras:v4", "mode": "transcribe", "language_code": code},
        )
        heard = next((k for k, v in LANGUAGES.items() if v.sarvam == data.get("language_code")), lang)
        return {"text": (data.get("transcript") or "").strip(), "lang": heard}

    async def speak(self, text: str, lang: str) -> bytes:
        """MP3 of `text`. Recent audio is kept in memory only."""
        text = text.strip()
        if len(text) > MAX_TTS_CHARS:
            cut = text[:MAX_TTS_CHARS]
            text = cut[: max(cut.rfind("."), cut.rfind("।"), cut.rfind("\n"), MAX_TTS_CHARS // 2) + 1]
        key = hashlib.sha256(f"{lang}|{text}".encode()).hexdigest()
        if key in self._cache:
            self._cache.move_to_end(key)
            return self._cache[key]
        language = LANGUAGES[lang]
        data = await self._post("/text-to-speech", json={
            "text": text, "language_code": language.sarvam, "model": "bulbul:v4-flash",
            "speaker": language.voice, "output_audio_codec": "mp3",
        })
        audio = b"".join(base64.b64decode(a) for a in data["audios"])
        self._cache[key] = audio
        while len(self._cache) > 200:
            self._cache.popitem(last=False)
        return audio
