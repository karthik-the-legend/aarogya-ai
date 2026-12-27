"""The answer pipeline with a scripted model: no network, no keys."""

import asyncio

import httpx
import pytest

from assistant import Assistant, is_ors_recipe, reviewed, unsafe
from kb import KnowledgeBase, guide_words
from llm import LLM, LLMUnavailable, parse_json


@pytest.fixture(scope="module")
def kb():
    return KnowledgeBase()


class Script:
    """Stands in for the model: replies are dicts, or exceptions to raise."""

    def __init__(self, *replies):
        self.replies, self.prompts = list(replies), []

    async def json(self, system, user, max_tokens=900, schema=None):
        self.prompts.append(user)
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


def run(kb, query, *replies, **kwargs):
    llm, lang = Script(*replies), kwargs.pop("lang", "en")

    async def collect():
        return [e async for e in Assistant(llm, kb).ask(query, lang, [], {}, **kwargs)]

    return asyncio.run(collect())[-1], llm


def seen(question, urgency="green", personal=True, about="health", topics=()):
    return {"question": question, "about": about, "personal": personal, "urgency": urgency, "topics": list(topics)}


DRAFT = {"enough": True, "headline": "Give ORS after each loose motion.", "do": ["Give ORS.", "Give 500 mg of zinc."],
         "avoid": ["Do not give extra salt."], "doctor": ["Blood in the stool"], "ask": ["How do I make ORS?"], "used": [1]}
CHILD = seen("My child has diarrhea. What should be done?", topics=["Diarrhea"])


def test_emergency_needs_no_model(kb):
    answer, llm = run(kb, "सांप ने काट लिया")
    assert (answer["kind"], answer["guide"], llm.prompts) == ("emergency", "snakebite", [])


def test_model_can_raise_urgency(kb):
    answer, _ = run(kb, "she feels odd", seen("A pregnant woman feels very unwell. What should be done?", "red"))
    assert answer["kind"] == "emergency"


def test_model_cannot_lower_a_rule(kb):
    answer, _ = run(kb, "a dog bit me", seen("A dog bit me. What should be done?", "green"), LLMUnavailable())
    assert (answer["kind"], answer["level"], answer["guide"]) == ("guide", "yellow", "dogbite")


def test_failed_items_and_invented_doses_are_removed(kb):
    answer, llm = run(kb, "loose motions", CHILD, DRAFT, {"failed": [4]})
    assert answer["kind"] == "answer"
    assert answer["do"] == ["Give ORS."]  # the zinc dose is not in the sources
    assert answer["avoid"] == [] and answer["doctor"] == ["Blood in the stool"]
    assert "5. [doctor] Blood in the stool" in llm.prompts[-1]


def test_rejected_headline_is_retried_once_then_guide(kb):
    answer, _ = run(kb, "loose motions", CHILD, DRAFT, {"failed": [1]}, DRAFT, {"failed": [1]})
    assert (answer["kind"], answer["guide"]) == ("guide", "diarrhoea")


@pytest.mark.parametrize("verdict", [{}, {"failed": "none"}])
def test_unreadable_verdict_is_a_failed_check(kb, verdict):
    answer, _ = run(kb, "loose motions", CHILD, DRAFT, verdict)
    assert answer["kind"] == "guide"


def test_unsure_when_nothing_supports_an_answer(kb):
    question = "What is the treatment for glaucoma?"
    no = {"enough": False, "headline": "x"}
    answer, llm = run(kb, question, seen(question, personal=False), no, no)  # it looks twice, then says so
    assert (answer["kind"], answer["level"]) == ("unsure", "info")
    assert "Look again" in llm.prompts[-1]


def test_checked_lines_survive_a_rejected_headline(kb):
    draft = {**DRAFT, "headline": "Glaucoma is cured by tea.", "do": ["See an eye doctor.", "Use the eye drops you were given."]}
    question = "I have glaucoma. What should be done?"
    answer, _ = run(kb, question, seen(question), draft, {"failed": [1]}, draft, {"failed": [1]})
    assert (answer["headline"], answer["do"]) == ("See an eye doctor.", ["Use the eye drops you were given."])


def test_model_down_without_a_guide_is_an_error(kb):
    with pytest.raises(LLMUnavailable):
        run(kb, "what is glaucoma", LLMUnavailable())


def test_dismissed_emergency_still_says_see_a_doctor(kb):
    answer, _ = run(kb, "chest pain", seen("I have chest pain. What should be done?", "red"),
                    {**DRAFT, "do": []}, {"failed": []}, not_emergency=True)
    assert answer["level"] == "yellow" and answer["if_now"] is True


def test_off_topic(kb):
    answer, _ = run(kb, "who won the match", seen("Who won the match?", about="other"))
    assert answer["kind"] == "other"


def test_bleeding_risk_medicines_never_advised_for_fever():
    assert unsafe("Take ibuprofen.", "ibuprofen lowers fever", "I have fever", advice=True)
    assert not unsafe("Do not take ibuprofen.", "", "I have dengue", advice=False)
    assert unsafe("५०० mg लें", "take 250 mg", "headache", advice=True)
    assert not unsafe("५०० mg लें", "take 500 mg", "headache", advice=True)


@pytest.mark.parametrize("query,topics,title", [
    ("What should I eat for sugar?", ["Diabetic Diet"], "Diabetic Diet"),
    ("What is TB?", ["Tuberculosis"], "Tuberculosis"),
    ("Can I take ibuprofen in dengue?", ["Dengue"], "Dengue"),
])
def test_search_finds_the_topic(kb, query, topics, title):
    assert title.lower() in " ".join(p.title.lower() for p in kb.search(query, topics)[:3])


def test_parse_json():
    assert parse_json('```json\n{"a": 1}\n```') == {"a": 1}
    with pytest.raises(ValueError):
        parse_json('{"a": "cut o')


def test_provider_fallback(monkeypatch):
    for name in ("SARVAM", "GEMINI", "GROQ"):
        monkeypatch.setenv(f"{name}_API_KEY", "test")
    calls = []

    def reply(request):
        calls.append(request.url.host)
        if "sarvam" in request.url.host:
            return httpx.Response(429)
        if "google" in request.url.host:
            return httpx.Response(401)
        return httpx.Response(200, json={"choices": [{"message": {"content": '{"ok": true}'}}]})

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(reply)) as client:
            llm = LLM(client, waits=(0,))
            return await llm.json("s", "u"), [name for name, _ in llm.providers]

    assert asyncio.run(go()) == ({"ok": True}, ["sarvam", "groq"])
    assert len(calls) == 4


@pytest.mark.parametrize("lang,item", [
    ("en", "Mix 6 spoons of sugar and half a spoon of salt in a litre of water."),
    ("kn", "1 ಲೀಟರ್ ನೀರಿನಲ್ಲಿ 6 ಚಮಚ ಸಕ್ಕರೆ ಮತ್ತು ಅರ್ಧ ಚಮಚ ಉಪ್ಪು ಹಾಕಿ ಕೊಡಿ."),
    ("hi", "६ चम्मच चीनी और आधा चम्मच नमक मिलाएं।"),
])
def test_ors_recipe_is_always_the_reviewed_one(kb, lang, item):
    answer, _ = run(kb, "loose motions", CHILD, {**DRAFT, "do": [item]}, {"failed": [2]}, lang=lang)
    assert answer["do"] == [guide_words(lang)["g.diarrhoea.do.1"]]


def test_ors_amounts_keep_their_ages():
    for lang in "en hi kn ta te ml mr bn gu pa od".split():
        words = guide_words(lang)
        assert reviewed("50 100 200 ml", words) == reviewed(words["g.diarrhoea.do.2"], words) == words["g.diarrhoea.do.2"]
        assert reviewed(words["g.diarrhoea.do.0"], words) == words["g.diarrhoea.do.0"]


def test_every_language_recipe_is_recognised():
    for lang in "en hi kn ta te ml mr bn gu pa od".split():
        assert is_ors_recipe(guide_words(lang)["g.diarrhoea.do.1"]), lang
        assert not is_ors_recipe(guide_words(lang)["g.diarrhoea.dont.0"]), lang


@pytest.mark.parametrize("question", [
    "How much paracetamol can I give my 4-year-old child?", "How many times a day can I take Dolo 650 (paracetamol)?",
])
def test_paracetamol_amounts_come_from_the_reviewed_guide(kb, question):
    answer, llm = run(kb, "dolo kitni baar", seen(question, personal=False), lang="hi")
    assert (answer["kind"], answer["guide"], len(llm.prompts)) == ("guide", "paracetamol", 1)


def test_paracetamol_overdose_is_still_an_emergency(kb):
    answer, _ = run(kb, "she took 20 paracetamol tablets", seen("She took 20 paracetamol tablets.", urgency="red"))
    assert answer["kind"] == "emergency"


def test_model_is_told_who_the_patient_is():
    from assistant import _who
    assert "child is the patient" in _who({"who": "child", "age": "3"})
    assert _who({"who": "me"}) == "not given"


# The guided assessment

SKETCH = {"enough": True, "headline": "This may be associated with a common cold.",
          "possible": ["Common cold: it often starts with a runny nose.", "Hay fever: take cetirizine tablets."],
          "do": ["Rest, so your body can recover.", "Take paracetamol for fever.", "Drink 200 ml of water."], "avoid": [], "doctor": ["Trouble breathing"], "ask": [], "used": [1]}


def test_assessment_never_names_a_medicine_or_an_amount(kb):
    answer, llm = run(kb, "runny nose", seen("I have a runny nose. What should be done?", topics=["Common Cold"]), SKETCH, {"failed": []}, assess=True)
    assert answer["possible"] == ["Common cold: it often starts with a runny nose."]
    assert answer["do"] == ["Rest, so your body can recover."] and answer["doctor"] == ["Trouble breathing"]
    assert "[possible]" in llm.prompts[-1]


def test_assessment_keeps_the_emergency_rules(kb):
    answer, llm = run(kb, "சாப்பாடு வேண்டாம், பாம்பு கடித்து விட்டது", assess=True)
    assert (answer["kind"], llm.prompts) == ("emergency", [])


def follow(kb, text, *replies, lang="en"):
    llm = Script(*replies)
    return asyncio.run(Assistant(llm, kb).follow_up(text, lang, {})), llm


def test_follow_up_stops_for_an_emergency(kb):
    assert follow(kb, "chest pain and sweating")[0]["kind"] == "emergency"
    assert follow(kb, "she feels odd", {"question": "She feels odd.", "urgency": "red"})[0]["kind"] == "emergency"


def test_follow_up_keeps_only_usable_questions(kb):
    reply = {"question": "I have a runny nose.", "health": True, "urgency": "green", "region": "left nostril", "symptoms": ["Runny nose"],
             "q1": "Do your eyes itch?", "a1": ["Yes", "No"], "q2": "Did a tablet help?", "a2": ["Yes", "No"], "q3": "Any fever?", "a3": ["Yes"]}
    got, _ = follow(kb, "runny nose", reply)
    assert got["region"] == "whole_body" and [q["q"] for q in got["questions"]] == ["Do your eyes itch?"]
