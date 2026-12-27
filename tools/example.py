"""Makes web/data/demo.json, the "See an example" health check: a common cold, answered by the real
assistant in every language. Needs a running server:  python tools/example.py http://localhost:8765"""

import json
import sys
import time
import urllib.request
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web" / "data"
base, out = sys.argv[1].rstrip("/"), WEB / "demo.json"
picked = ["sx.blocked_nose", "sx.runny_nose", "sx.sneezing", "sx.sore_throat"]
words = lambda lang: json.loads((WEB / "i18n" / f"{lang}.json").read_text(encoding="utf-8"))
en = words("en")
details = {"sex": "male", "place_on_body": en["r.nose"], "symptoms": [en[x] for x in picked], "started": en["d.start.2"], "change": en["d.trend.same"],
           "severity": "3 out of 10", "pattern": en["d.pattern.some"], "had_before": "Yes", "already_taken": "No"}
check = {"id": "example", "question_en": "", "age": "30", "group": "adult", "details": {**details, "better_or_worse_with": "", "medicines_now": "", "allergies": "", "past_operations": "", "smoking_or_alcohol": "", "illness_in_family": "", "follow_up_answers": []},
         "d": {"who": "me", "name": "", "part": "nose", "side": "", "symptoms": picked, "more": "", "start": 2, "date": "", "trend": "same", "bad": 3, "taken": "no", "pregnant": False, "conditions": []}}
answers = json.loads(out.read_text(encoding="utf-8"))["answers"] if out.exists() else {}
for lang in ["en", "hi", "kn", "te", "ta", "ml", "mr", "bn", "gu", "pa", "od"]:
    for _ in range(3):
        if lang in answers:
            break
        body = json.dumps({"query": words(lang)["topic.cough"], "lang": lang, "profile": {"age": "30"}, "details": details}).encode()
        request = urllib.request.Request(f"{base}/api/ask", body, {"Content-Type": "application/json"})
        last = json.loads(urllib.request.urlopen(request, timeout=90).read().decode().strip().split("\n")[-1])
        if last.get("kind") == "answer" and last.get("possible") and last["level"] in ("green", "info"):
            answers[lang] = {k: last[k] for k in ("kind", "level", "headline", "possible", "do", "avoid", "doctor", "sources", "guide")}
            out.write_text(json.dumps({"check": check, "answers": answers}, ensure_ascii=False), encoding="utf-8")
        else:
            print(lang, last.get("kind"), last.get("level"), flush=True); time.sleep(8)
    print(lang, "ok" if lang in answers else "MISSING", flush=True)
