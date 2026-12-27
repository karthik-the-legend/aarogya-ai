"""Translate web/data/i18n/en.json into the other ten languages and double-check the result.

    python tools/translate.py            translate what is new or changed
    python tools/translate.py --site     the same for the website's own words (web/site/i18n)
    python tools/translate.py --check    back-translate first aid and danger signs, report meaning changes

Hand corrections belong in web/data/i18n/overrides.json; they always win.
"""

import argparse
import asyncio
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

import httpx
from dotenv import load_dotenv

load_dotenv(ROOT / ".env")
from languages import LANGUAGES
from llm import LLM

DIR = ROOT / "web" / "data" / "i18n"
BATCH = 6

TRANSLATE = """You translate a health app for families in India from English to {name}.
Use the everyday spoken {name} that a person with little schooling understands. Avoid literary or Sanskritised words. Use words people really say, even borrowed ones like doctor, hospital, ambulance, ORS.
Use a polite, direct form for instructions. Keep the exact medical meaning: "do not" must stay "do not". Keep numbers in 0-9 digits, and keep {{n}} as it is.
Keep labels short. Keys that start with "g." are first aid steps, "s." are signs of illness to tick, others are app buttons and messages.
"Loose motions" means diarrhea. "Fits" means seizures. "Aarogya" is the app's name.
You get a JSON object. Reply with one JSON object that has the same keys, with the values in {name}."""

CHECK = """You check medical translations from {name} to English. For each key you get the English original "en" and the {name} text "tr".
Report only real problems for safety: a changed meaning, a missing or added "not", a wrong number, a wrong body part, a missing step, or a word that a common person would misunderstand.
Ignore style and small wording differences.
Reply with one JSON object {{"problems": {{key: "short reason, then a corrected {name} text after ||"}}}}. Use an empty object if all are fine."""


NUMBER_WORDS = dict(zip("one two three four five six seven eight nine ten".split(), range(1, 11)))


def digits(s: str) -> set[str]:
    return {str(int(d)) for d in re.findall(r"\d+", s)}


def same_numbers(source: str, value: str) -> bool:
    """No number lost, and none added except a number word written as a digit."""
    words = {str(NUMBER_WORDS[w]) for w in re.findall(r"[a-z]+", source.lower()) if w in NUMBER_WORDS}
    return digits(source) <= digits(value) <= digits(source) | words


async def gather(limit, jobs):
    gate = asyncio.Semaphore(limit)

    async def run(job):
        async with gate:
            return await job
    return await asyncio.gather(*[run(j) for j in jobs])


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--lang", nargs="*", default=[c for c in LANGUAGES if c != "en"])
    ap.add_argument("--site", action="store_true")
    ap.add_argument("--only", nargs="*", help="with --check: the beginnings of the keys to check")
    args = ap.parse_args()
    folder = ROOT / "web" / "site" / "i18n" if args.site else DIR
    en = json.loads((folder / "en.json").read_text(encoding="utf-8"))
    memory_path = ROOT / "tools" / ("site_translated_from.json" if args.site else "translated_from.json")  # which English each translation was made from
    memory = json.loads(memory_path.read_text(encoding="utf-8")) if memory_path.exists() else {}
    overrides_path = folder / "overrides.json"
    overrides = json.loads(overrides_path.read_text(encoding="utf-8")) if overrides_path.exists() else {}

    async with httpx.AsyncClient(timeout=90) as client:
        llm = LLM(client, waits=(5, 10, 20, 30, 30, 30))
        llm.providers = llm.providers[:1]  # one voice throughout

        async def batch(lang, items, prompt):
            try:
                return lang, items, await llm.json(prompt.format(name=LANGUAGES[lang].name),
                                                   json.dumps(items, ensure_ascii=False), 5000)
            except Exception as e:
                print(f"  {lang}: batch failed ({type(e).__name__})")
                return lang, items, {}

        def load(lang):
            path = folder / f"{lang}.json"
            return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}

        table = {lang: load(lang) for lang in args.lang}
        report = {}
        for lang in args.lang:
            if args.check:
                keys = [k for k in en if (args.site or k.startswith(tuple(args.only or ("g.", "s.", "check.", "red.")))) and k in table[lang]]
                chunks = [{k: {"en": en[k], "tr": table[lang][k]} for k in keys[i:i + BATCH]} for i in range(0, len(keys), BATCH)]
            else:
                keys = [k for k in en if k not in table[lang] or memory.get(lang, {}).get(k) != en[k]]
                chunks = [{k: en[k] for k in keys[i:i + BATCH]} for i in range(0, len(keys), BATCH)]
            jobs = [batch(lang, c, CHECK if args.check else TRANSLATE) for c in chunks]
            for lang, items, out in await gather(3, jobs):
                if args.check:
                    problems = out.get("problems")
                    report.setdefault(lang, {}).update(problems if isinstance(problems, dict) else {})
                    continue
                for k, source in items.items():
                    value = out.get(k)
                    # A changed phone number or quantity is never acceptable.
                    if isinstance(value, str) and value.strip() and same_numbers(source, value):
                        table[lang][k] = value.strip()
                        memory.setdefault(lang, {})[k] = source
            if args.check:
                continue
            own = {**table[lang], **overrides.get(lang, {})}
            words = {k: own[k] for k in en if k in own}
            (folder / f"{lang}.json").write_text(json.dumps(words, ensure_ascii=False, indent=1), encoding="utf-8")
            memory_path.write_text(json.dumps(memory, ensure_ascii=False), encoding="utf-8")
            print(lang, len(words), "of", len(en), "missing:", [k for k in en if k not in words][:8], flush=True)
        if args.check:
            (ROOT / "tools" / ("site_translation_report.json" if args.site else "translation_report.json")).write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
            print({lang: len(p) for lang, p in report.items()})


if __name__ == "__main__":
    asyncio.run(main())
