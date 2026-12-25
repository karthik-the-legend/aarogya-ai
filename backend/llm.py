"""JSON chat completions with fallback: Sarvam, then Gemini, then Groq.

A provider is used only if its key is set in .env. A provider that rejects its
key is dropped for the life of the process.
"""

import asyncio
import json
import logging
import os
import re

import httpx

log = logging.getLogger("aarogya.llm")


class LLMUnavailable(RuntimeError):
    """No configured provider produced an answer."""


def parse_json(text: str) -> dict:
    text = re.sub(r"^```(?:json)?|```$", "", (text or "").strip(), flags=re.M).strip()
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        raise ValueError("no JSON object in model output")
    value = json.loads(text[start:end + 1])
    if not isinstance(value, dict):
        raise ValueError("model output is not a JSON object")
    return value


def shape(**fields: str) -> dict:
    """A strict JSON schema: shape(ok="boolean", items="string[]", level="a|b")."""
    def one(kind):
        if kind.endswith("[]"):
            return {"type": "array", "items": {"type": kind[:-2]}}
        return {"type": "string", "enum": kind.split("|")} if "|" in kind else {"type": kind}
    return {"type": "object", "properties": {k: one(v) for k, v in fields.items()}, "required": list(fields),
            "additionalProperties": False}


class LLM:
    def __init__(self, client: httpx.AsyncClient, waits: tuple[float, ...] = (1.5, 3), budget: float = 40):
        self.client = client
        self.waits = waits  # seconds to wait after each "too many requests"
        self.budget = budget  # seconds for one reply, all providers together
        available = [("sarvam", "SARVAM_API_KEY"), ("gemini", "GEMINI_API_KEY"), ("groq", "GROQ_API_KEY")]
        self.providers = [(name, os.getenv(env, "").strip()) for name, env in available if os.getenv(env, "").strip()]

    async def _openai(self, url, headers, body) -> str:
        r = await self.client.post(url, headers=headers, json=body)
        r.raise_for_status()
        choice = r.json()["choices"][0]
        if choice.get("finish_reason") == "length":
            log.warning("the model ran out of room (%s tokens)", body["max_tokens"])
        return choice["message"]["content"]

    async def _call(self, name: str, key: str, system: str, user: str, max_tokens: int, retry: bool = False,
                    schema: dict | None = None) -> str:
        messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
        # A retry with the same settings would mostly repeat the same broken reply.
        body = {"messages": messages, "temperature": 0.5 if retry else 0.1, "max_tokens": max_tokens,
                "response_format": {"type": "json_object"}}
        if name == "sarvam":
            # Without a schema this model sometimes fills the reply with zeros or blanks until it is cut off.
            if schema:
                body["response_format"] = {"type": "json_schema", "json_schema": {"name": "reply", "strict": True, "schema": schema}}
            return await self._openai(
                "https://api.sarvam.ai/v2/chat/completions", {"api-subscription-key": key},
                {**body, "model": os.getenv("SARVAM_CHAT_MODEL", "sarvam-105b"), "reasoning_effort": "none"})
        if name == "groq":
            return await self._openai(
                "https://api.groq.com/openai/v1/chat/completions", {"Authorization": f"Bearer {key}"},
                {**body, "model": os.getenv("GROQ_CHAT_MODEL", "openai/gpt-oss-20b"),
                 "reasoning_effort": "low", "max_tokens": max_tokens * 2})
        model = os.getenv("GEMINI_CHAT_MODEL", "gemini-flash-latest")
        r = await self.client.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            headers={"x-goog-api-key": key},
            json={"systemInstruction": {"parts": [{"text": system}]},
                  "contents": [{"role": "user", "parts": [{"text": user}]}],
                  "generationConfig": {"temperature": 0.1, "maxOutputTokens": max_tokens * 4,
                                       "responseMimeType": "application/json"}})
        r.raise_for_status()
        return "".join(p.get("text", "") for p in r.json()["candidates"][0]["content"]["parts"])

    async def json(self, system: str, user: str, max_tokens: int = 900, schema: dict | None = None) -> dict:
        try:
            return await asyncio.wait_for(self._first_working(system, user, max_tokens, schema), self.budget)
        except asyncio.TimeoutError:
            raise LLMUnavailable("no language model answered in time") from None

    async def _first_working(self, system: str, user: str, max_tokens: int, schema: dict | None) -> dict:
        for name, key in list(self.providers):
            waits, errors = list(self.waits), 0
            while errors < 2:
                try:
                    return parse_json(await self._call(name, key, system, user, max_tokens, errors > 0, schema))
                except httpx.HTTPStatusError as e:
                    status = e.response.status_code
                    log.warning("%s returned %s", name, status)
                    if status in (401, 403):
                        self.providers = [p for p in self.providers if p[0] != name]
                    if status == 429 and waits:
                        await asyncio.sleep(waits.pop(0))
                        continue
                    if status < 500:
                        break
                    errors += 1
                except httpx.TimeoutException:
                    log.warning("%s was too slow", name)
                    break
                except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as e:
                    errors += 1
                    log.warning("%s failed (attempt %d): %s", name, errors, type(e).__name__)
        raise LLMUnavailable("no language model is available")
