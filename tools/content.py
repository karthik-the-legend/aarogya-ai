"""English source of every fixed text in the app. Run it to write web/data/content.json
(structure) and web/data/i18n/en.json (words). tools/translate.py makes the other languages.
"""

import json
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web" / "data"
ML, WHO = "https://medlineplus.gov/", "https://www.who.int/news-room/fact-sheets/detail/"

# id: (icon, urgent, title, do, dont, source name, source url)
GUIDES = {
 "chest_pain": ("heart-pulse", True, "Chest pain", [
   "Call 108 now.", "Make the person sit down and rest. Loosen tight clothes.",
   "If they have been given a heart medicine for chest pain, help them take it.",
   "If they stop breathing or do not respond, start pressing on the chest. See the guide “Not breathing”."],
   ["Do not let them walk or drive to hospital alone.", "Do not wait to see if the pain goes away."],
   "NIH MedlinePlus", ML + "heartattack.html"),
 "breathing": ("wind", True, "Trouble breathing", [
   "Call 108 now.", "Help the person sit up, leaning slightly forward. Loosen tight clothes.",
   "If they have an inhaler from their doctor, help them use it.", "Stay with them and keep watching their breathing."],
   ["Do not give food or drink.", "Do not make them lie flat if that makes breathing harder."],
   "NIH MedlinePlus", ML + "ency/article/000007.htm"),
 "not_breathing": ("hand-heart", True, "Not breathing", [
   "Call 108 and put the phone on speaker.", "Lay the person flat on their back on a hard floor.",
   "Put the heel of one hand on the centre of the chest, and the other hand on top.",
   "Push down hard and fast, about 2 pushes every second, about 5 cm deep. Let the chest rise after each push.",
   "Keep going without stopping until help comes or the person starts breathing. Take turns if someone else is there."],
   ["Do not stop to check again and again.", "Do not be afraid of pushing too hard. Not pushing is more dangerous."],
   "NIH MedlinePlus", ML + "ency/article/000013.htm"),
 "unconscious": ("bed", True, "Unconscious or fainted", [
   "Call 108 now.", "Check if they are breathing. If not, see the guide “Not breathing”.",
   "If they are breathing, roll them onto their side and tilt the head back a little.",
   "Keep them warm and stay with them."],
   ["Do not put food, water or medicine in their mouth.", "Do not move them if the neck or back may be hurt, unless they are in danger."],
   "NIH MedlinePlus", ML + "ency/article/000022.htm"),
 "stroke": ("brain", True, "Stroke", [
   "Check the face: ask them to smile. Does one side hang down?", "Check the arms: ask them to lift both. Does one fall down?",
   "Check speech: is it unclear or strange?", "If you see any one of these, call 108 now.",
   "Note the time when it started and tell the doctor."],
   ["Do not give food, water or medicine.", "Do not wait for it to get better. Every minute matters."],
   "NIH MedlinePlus", ML + "stroke.html"),
 "seizure": ("zap", True, "Fits (seizure)", [
   "Move hard and sharp things away. Put something soft under the head.", "Loosen anything tight around the neck.",
   "Turn the person onto their side.", "Look at the time. Call 108 if it lasts more than 5 minutes, happens again, or it is the first time.",
   "Stay until they are fully awake."],
   ["Do not hold them down.", "Do not put anything in the mouth. No spoon, no water, no onion, no shoe."],
   "World Health Organization", WHO + "epilepsy"),
 "bleeding": ("droplets", True, "Heavy bleeding", [
   "Press firmly on the wound with a clean cloth. Do not let go.", "If blood soaks through, put another cloth on top and keep pressing.",
   "Lay the person down. Raise the bleeding part if you can.", "Call 108 if the bleeding is heavy or does not stop."],
   ["Do not pull out anything stuck deep in the wound.", "Do not lift the cloth to look."],
   "NIH MedlinePlus", ML + "ency/article/000045.htm"),
 "snakebite": ("worm", True, "Snake bite", [
   "Call 108 and go to a hospital right away. The hospital has the treatment for snake venom.", "Keep the person calm and as still as possible.",
   "Take off rings, bangles, watch and tight clothes near the bite.",
   "Keep the bitten arm or leg still. Tie it loosely to a straight stick or board."],
   ["Do not tie a tight rope or cloth around the arm or leg.", "Do not cut the bite or suck out the venom.",
    "Do not go to a traditional healer first. It wastes time.", "Do not try to catch the snake."],
   "World Health Organization", WHO + "snakebite-envenoming"),
 "poisoning": ("flask-conical", True, "Poisoning or too much medicine", [
   "Call 108 now. You can also call the poison helpline 1800 116 117.", "Find out what was taken, how much and when. Take the packet or bottle with you.",
   "If it is on the skin or in the eyes, wash with lots of clean water."],
   ["Do not make the person vomit.", "Do not give salt water, milk or anything else unless a doctor tells you to."],
   "NIH MedlinePlus", ML + "poisoning.html"),
 "choking": ("utensils-crossed", True, "Choking", [
   "If they can cough or speak, tell them to keep coughing.", "If they cannot speak or breathe, call 108.",
   "Bend them forward and hit firmly 5 times between the shoulder blades with the heel of your hand.",
   "Then stand behind them, put your fist just above the navel, and pull in and up 5 times.",
   "Repeat 5 back hits and 5 pulls until it comes out.",
   "For a baby under 1 year: lay the baby face down on your arm with the head low, and give 5 back hits. Then turn the baby over and give 5 pushes on the chest."],
   ["Do not put your finger in the mouth unless you can see the object.", "Do not press the belly of a baby or a pregnant woman."],
   "NIH MedlinePlus", ML + "ency/article/000049.htm"),
 "burns": ("flame", True, "Burns", [
   "Pour cool, clean water over the burn for 20 minutes.", "Take off rings, bangles and loose clothes near the burn before it swells.",
   "Cover it loosely with a clean, dry cloth.",
   "Go to a doctor if the burn is bigger than the person’s palm, or is on the face, hands, feet or private parts, or was caused by electricity or acid."],
   ["Do not put toothpaste, butter, oil, turmeric or ice on it.", "Do not break the blisters.", "Do not pull off cloth that is stuck to the skin."],
   "World Health Organization", WHO + "burns"),
 "allergy": ("shield-alert", True, "Severe allergy", [
   "Call 108 if the face, lips or tongue swell, or breathing is hard.", "If they carry an allergy injection, help them use it now.",
   "Lay them down and raise the legs. If breathing is hard, let them sit up."],
   ["Do not wait to see if it gets better.", "Do not give anything to eat or drink."],
   "NIH MedlinePlus", ML + "anaphylaxis.html"),
 "heatstroke": ("thermometer-sun", True, "Heat stroke", [
   "Move the person to a cool, shady place.", "Call 108 if they are confused, faint or have fits.",
   "Wet the skin with cool water and fan them.", "Put cold cloths on the neck, armpits and groin.",
   "If they are fully awake, give small sips of water or ORS."],
   ["Do not give a drink if they are not fully awake."],
   "World Health Organization", WHO + "climate-change-heat-and-health"),
 "crisis": ("message-circle-heart", True, "Thoughts of suicide", [
   "You are not alone, and this feeling can pass with help.", "Call Tele-MANAS on 14416. It is free, open day and night, and speaks many Indian languages.",
   "If there is danger right now, call 112 or 108.", "Tell one person you trust how you feel, and stay with them.",
   "If you are helping someone: listen, stay with them, and move medicines, poisons, ropes and sharp things away."],
   ["Do not leave the person alone.", "Do not blame them or promise to keep it secret."],
   "Tele-MANAS, Government of India", "https://telemanas.mohfw.gov.in/"),
 "sick_child": ("baby", True, "Very sick baby or child", [
   "Go to a hospital now, or call 108.", "Keep breastfeeding or giving small sips on the way if the child can drink.",
   "Keep a small baby warm, skin to skin with the mother.",
   "Danger signs: cannot drink or feed, vomits everything, fits, very sleepy or hard to wake, fast or hard breathing, or any fever in a baby under 2 months."],
   ["Do not wait until morning.", "Do not give medicines without asking a doctor."],
   "World Health Organization", WHO + "newborn-mortality"),
 "pregnancy": ("heart-handshake", True, "Danger in pregnancy", [
   "Go to a hospital now, or call 108 or 102.", "Have her lie on her left side on the way.", "Take the pregnancy card and any medicines with you.",
   "Danger signs: bleeding, fits, very bad headache or blurred vision, strong belly pain, fever, trouble breathing, or the baby moves less."],
   ["Do not wait for the pain or bleeding to stop.", "Do not take any medicine without asking a doctor."],
   "NIH MedlinePlus", ML + "healthproblemsinpregnancy.html"),
 "high_fever": ("thermometer", False, "Fever", [
   "Rest and drink plenty of water, ORS, dal water or coconut water.", "Wear light clothes. Keep the room cool.",
   "Paracetamol can lower the fever. Follow the dose on the packet, or ask a doctor or pharmacist, especially for a child.",
   "See a doctor if the fever lasts more than 2 days. You may need a blood test for dengue or malaria.",
   "Go to a hospital now if there is bleeding, bad stomach pain, fits, a stiff neck, trouble breathing or confusion, or if a baby under 2 months has any fever."],
   ["Do not take ibuprofen or aspirin until dengue is ruled out. They can cause bleeding.", "Do not give aspirin to a child.", "Do not take antibiotics on your own."],
   "World Health Organization", WHO + "dengue-and-severe-dengue"),
 "diarrhoea": ("glass-water", False, "Loose motions and vomiting", [
   "Give ORS after every loose motion. Mix one packet in the amount of clean water written on the packet.",
   "No ORS packet? Mix 6 level teaspoons of sugar and half a level teaspoon of salt in 1 litre of clean water.",
   "After each loose motion, give a child under 2 years 50 to 100 ml, and an older child 100 to 200 ml. Give small sips. After vomiting, wait 10 minutes and start again slowly.", "Keep breastfeeding and keep giving normal food.",
   "For a child, ask the health worker for zinc tablets.",
   "Go to a doctor if there is blood in the stool, sunken eyes, very little urine, high fever, or if the person cannot drink."],
   ["Do not use more salt than this. Too much salt is dangerous.", "Do not give medicines that stop loose motions to a child."],
   "World Health Organization", WHO + "diarrhoeal-disease"),
 "paracetamol": ("pill", False, "Taking paracetamol safely", [
   "Adults: take 1 tablet of 500 mg or 650 mg. Wait at least 6 hours before the next one.",
   "Do not take more than 4 tablets in 24 hours. If the packet says less, follow the packet.",
   "Children: use children’s syrup. The dose depends on age and weight, so follow the packet or ask a pharmacist. Wait at least 6 hours between doses.",
   "Read the packet of every medicine. Dolo, Crocin and Calpol are all paracetamol, and many cold medicines have it too.",
   "If someone took too much, call 108 now, even if they feel fine.",
   "See a doctor if the fever lasts more than 2 days."],
   ["Do not take two medicines that both contain paracetamol.", "Do not give a child an adult tablet.",
    "Do not give it to a baby under 2 months without a doctor.",
    "Do not take it without asking a doctor if you have liver disease or drink alcohol often."],
   "NHS, United Kingdom", "https://www.nhs.uk/medicines/paracetamol-for-children/"),
 "dogbite": ("dog", False, "Dog or animal bite", [
   "Wash the bite with soap and running water for 15 minutes.", "Go to a health centre today for the rabies vaccine. It is free in government hospitals.",
   "Take every dose of the vaccine, even if the wound heals.", "Ask if you also need a tetanus injection."],
   ["Do not wait to see if the animal gets sick. Rabies almost always kills once signs start.",
    "Do not put chilli, oil, lime or turmeric on the bite."],
   "World Health Organization", WHO + "rabies"),
}

# who -> [(icon, level, guide, text)]
SIGNS = {
 "newborn": [
   ("milk-off", "red", "sick_child", "Not feeding, or feeding very little"), ("thermometer", "red", "sick_child", "Feels hot, or feels cold"),
   ("wind", "red", "sick_child", "Fast breathing, or the chest sinks in"), ("zap", "red", "sick_child", "Fits or jerking"),
   ("moon", "red", "sick_child", "Hardly moves, or very hard to wake"), ("hand", "red", "sick_child", "Yellow palms or soles"),
   ("bandage", "yellow", "", "Redness or pus at the navel")],
 "child": [
   ("milk-off", "red", "sick_child", "Cannot drink or breastfeed"), ("utensils-crossed", "red", "sick_child", "Vomits everything"),
   ("zap", "red", "seizure", "Fits now or during this illness"), ("moon", "red", "sick_child", "Very sleepy or hard to wake"),
   ("wind", "red", "breathing", "Fast breathing, or the chest sinks in"), ("eye", "red", "diarrhoea", "Sunken eyes, or very little urine"),
   ("user-round-x", "red", "sick_child", "Stiff neck"), ("droplets", "yellow", "diarrhoea", "Blood in the stool"),
   ("thermometer", "yellow", "high_fever", "Fever for more than 2 days"), ("glass-water", "yellow", "diarrhoea", "Loose motions for more than 2 days")],
 "pregnant": [
   ("droplets", "red", "pregnancy", "Bleeding"), ("zap", "red", "pregnancy", "Fits"),
   ("brain", "red", "pregnancy", "Very bad headache, or blurred vision"), ("circle-alert", "red", "pregnancy", "Strong belly pain"),
   ("baby", "red", "pregnancy", "Baby moves less, or has stopped moving"), ("glass-water", "red", "pregnancy", "Water has broken, or leaking fluid"),
   ("thermometer", "red", "pregnancy", "Fever"), ("wind", "red", "breathing", "Trouble breathing"),
   ("hand", "yellow", "", "Swollen face or hands"), ("utensils-crossed", "yellow", "", "Vomiting many times a day")],
 "adult": [
   ("heart-pulse", "red", "chest_pain", "Pain or pressure in the chest"), ("wind", "red", "breathing", "Trouble breathing"),
   ("brain", "red", "stroke", "Face hangs, arm weak, or speech unclear"), ("bed", "red", "unconscious", "Fainted, or confused"),
   ("zap", "red", "seizure", "Fits"), ("droplets", "red", "bleeding", "Heavy bleeding, or vomiting blood"),
   ("user-round-x", "red", "unconscious", "Fever with stiff neck"), ("thermometer", "yellow", "high_fever", "Fever for 3 days or more"),
   ("eye", "yellow", "", "Yellow eyes"), ("cloud", "yellow", "", "Cough for 2 weeks or more"),
   ("glass-water", "yellow", "diarrhoea", "Cannot keep water down"), ("circle-alert", "yellow", "", "Blood in urine or stool")],
}

# id: (number, icon)
CALLS = {"ambulance": ("108", "ambulance"), "emergency": ("112", "siren"), "advice": ("104", "phone"),
         "pregnancy": ("102", "heart-handshake"), "mind": ("14416", "message-circle-heart"),
         "poison": ("1800116117", "flask-conical"), "child": ("1098", "baby")}

# id: (icon, short name, the question it asks)
TOPICS = {
 "fever": ("thermometer", "Fever", "I have a fever. What should I do?"),
 "cough": ("wind", "Cough and cold", "I have a cough and cold. What should I do?"),
 "stomach": ("utensils-crossed", "Gas and acidity", "I have gas and acidity. What should I do?"),
 "headache": ("brain", "Headache", "I have a headache. What should I do?"),
 "sugar": ("glass-water", "Diabetes (sugar)", "What should I eat for diabetes?"),
 "bp": ("heart-pulse", "High BP", "How can I bring down my high blood pressure?"),
 "loose": ("droplets", "Loose motions", "I have loose motions. What should I do?"),
 "periods": ("calendar-days", "Periods", "I have a lot of pain during my periods. What should I do?"),
 "pregnancy": ("heart-handshake", "Pregnancy", "What should I eat during pregnancy?"),
 "skin": ("hand", "Itching and skin", "My skin is itching. What should I do?"),
 "joints": ("bone", "Back and joint pain", "I have back pain. What should I do?"),
 "sleep": ("moon", "Sleep and worry", "I cannot sleep and I worry a lot. What should I do?"),
}

UI = {
 "app": "Aarogya", "tagline": "Health help in your language",
 "nav.ask": "Ask", "nav.check": "Check signs", "nav.aid": "First aid", "nav.settings": "Settings",
 "home.title": "What is troubling you?", "home.sub": "Speak or type in your own language.",
 "home.speak": "Tap and speak", "home.type": "Type your question", "home.try": "Tap a problem", "home.more": "More", "topics.title": "Common problems",
 "for.title": "Who is this for?", "for.me": "Me", "for.child": "Child", "for.mother": "Mother", "for.father": "Father",
 "ex.1": "I have had fever for three days", "ex.2": "My child has loose motions", "ex.3": "What should I eat for diabetes?", "ex.4": "Can I take ibuprofen in dengue?",
 "mic.listening": "Listening…", "mic.stop": "Tap when you finish", "mic.writing": "Writing what you said…", "mic.cancel": "Cancel",
 "mic.denied": "The microphone is blocked. Allow it in your phone settings, or type your question.",
 "mic.nothing": "I could not hear that. Please speak close to the phone and try again.",
 "stage.understanding": "Understanding your question…", "stage.reading": "Reading trusted health sources…", "stage.checking": "Checking the answer…",
 "level.red": "Emergency", "level.yellow": "See a doctor within 24 hours", "level.green": "You can care for this at home for now", "level.info": "Health information",
 "red.title": "This may be an emergency", "red.body": "Call 108 now or go to the nearest hospital. Do not wait.", "red.meanwhile": "Until help comes",
 "red.ifnow": "Is this happening now? Call 108.", "red.not": "It is not an emergency",
 "call": "Call {n}", "call.title": "Call for help", "call.hospital": "Find a hospital near me",
 "call.ambulance": "Ambulance", "call.emergency": "Police, fire, ambulance", "call.advice": "Health advice", "call.pregnancy": "Pregnancy and baby ambulance",
 "call.mind": "Tele-MANAS: stress, sadness, suicide", "call.poison": "Poison helpline", "call.child": "Child helpline",
 "call.note": "104 and 102 do not work in every state. If they do not answer, call 108 or 112.",
 "ans.do": "What to do", "ans.avoid": "What to avoid", "ans.doctor": "Go to a doctor if", "ans.ask": "Ask next",
 "ans.sources": "Where this comes from", "ans.listen": "Listen", "ans.stop": "Stop", "ans.share": "Share", "ans.guide": "Open first aid guide",
 "ans.note": "This is general information, not a diagnosis. A doctor can examine you and decide.",
 "ans.unsure": "I do not have a reliable answer to this. Please ask a doctor or health worker.", "ans.unsure.tip": "You can also call 104 for health advice, or ask again in different words.",
 "ans.greeting": "Namaste! I am Aarogya. Ask me about an illness, a medicine, pregnancy, children’s health or food.",
 "ans.other": "I can only help with health questions. Ask me about an illness, a medicine, pregnancy, children’s health or food.",
 "doc.button": "Show to doctor", "doc.title": "Show this to the doctor", "doc.sub": "The doctor can read this in English.",
 "conn.server": "Answers are not available right now. First aid and danger signs still work.",
 "err.offline": "No internet. You can still check danger signs and read first aid.", "err.server": "The answer could not be loaded. Please try again.", "err.busy": "Too many questions at once. Please wait a minute.",
 "err.retry": "Try again", "err.audio": "The voice could not be played. Please read the answer.",
 "check.title": "Check for danger signs", "check.sub": "Works without internet. Tap every sign you see.", "check.who": "Who is sick?",
 "check.newborn": "Baby under 2 months", "check.child": "Child under 5 years", "check.pregnant": "Pregnant woman", "check.adult": "Older child or adult",
 "check.result": "See result", "check.none": "None of these", "check.red": "Go to a hospital now", "check.red.body": "One or more of these signs can be dangerous. Call 108 or go now.",
 "check.yellow": "See a doctor today", "check.yellow.body": "These signs need a doctor or health centre within 24 hours. Go sooner if it gets worse.",
 "check.green": "No danger signs right now", "check.green.body": "Keep watching. Check again if something changes. See a doctor if you are worried.", "check.again": "Check again",
 "aid.title": "First aid", "aid.sub": "Works without internet", "aid.dont": "Do not", "aid.other": "Care at home",
 "set.title": "Settings", "set.language": "Language", "set.voice": "Read answers aloud", "set.slow": "Speak slowly", "set.text": "Text size", "set.small": "Normal", "set.big": "Large", "set.bigger": "Very large",
 "set.about.me": "About your family", "set.about.me.sub": "Helps give safer answers. Saved only on this phone and sent with your question.",
 "set.age": "Age", "set.pregnant": "Pregnant", "set.conditions": "Long-term illness", "cond.diabetes": "Diabetes", "cond.bp": "High blood pressure", "cond.heart": "Heart disease", "cond.asthma": "Asthma", "cond.kidney": "Kidney disease",
 "set.clear": "Delete my questions", "set.clear.ask": "Delete all your questions from this phone?", "set.cleared": "Your questions were deleted.",
 "set.server": "Server address", "set.server.sub": "The address of the computer that runs Aarogya.", "set.save": "Save", "set.connected": "Connected", "set.notconnected": "Not connected",
 "set.install": "Install the app", "set.about": "About", "set.about.text": "Answers come from the World Health Organization and the US National Institutes of Health, and are checked against them before you see them. Aarogya does not replace a doctor.",
 "set.privacy": "Your questions are saved only on this phone. To answer, your words and voice are sent to the AI service and are not kept by Aarogya.",
 "hist.title": "Past questions", "hist.empty": "Your questions will appear here.", "new": "New question", "back": "Back", "close": "Close", "yes": "Yes, delete", "no": "No", "send": "Send",
}


def main():
    words, structure = dict(UI), {"guides": [], "signs": {}, "calls": [], "topics": []}
    for gid, (icon, urgent, title, do, dont, source, url) in GUIDES.items():
        words[f"g.{gid}.title"] = title
        for kind, items in (("do", do), ("dont", dont)):
            words.update({f"g.{gid}.{kind}.{i}": t for i, t in enumerate(items)})
        structure["guides"].append(dict(id=gid, icon=icon, urgent=urgent, do=len(do), dont=len(dont), source=source, url=url))
    for who, signs in SIGNS.items():
        structure["signs"][who] = [dict(icon=i, level=l, guide=g) for i, l, g, _ in signs]
        words.update({f"s.{who}.{n}": s[3] for n, s in enumerate(signs)})
    for tid, (icon, name, question) in TOPICS.items():
        structure["topics"].append(dict(id=tid, icon=icon))
        words.update({f"topic.{tid}": name, f"topic.{tid}.ask": question})
    structure["calls"] = [dict(id=k, number=n, icon=i) for k, (n, i) in CALLS.items()]
    (WEB / "i18n").mkdir(parents=True, exist_ok=True)
    (WEB / "content.json").write_text(json.dumps(structure, ensure_ascii=False, indent=1), encoding="utf-8")
    (WEB / "i18n" / "en.json").write_text(json.dumps(words, ensure_ascii=False, indent=1), encoding="utf-8")
    print(len(words), "texts,", len(GUIDES), "guides")


if __name__ == "__main__":
    main()
