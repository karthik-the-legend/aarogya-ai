# Aarogya: features and UI

Version 4.1.1 (27 December 2026). Health information by voice, text or touch, in 11 languages.

**Aarogya gives general information. It does not diagnose and does not prescribe.**

![Phone screens in English, Hindi and Tamil](screenshots/v4/app-phone.png)

![The app on a computer](screenshots/v4/app-desktop.png)

![The website](screenshots/v4/website.png)

## 1. What is included

| Area | What it does |
|---|---|
| Health check | Six short steps, one question at a time, then a summary |
| 3D body | Real human anatomy to turn, zoom, tap and look inside |
| Emergency help | Calls 112 or 108 from every screen, and interrupts when danger is found |
| Ask | Answers any health question by voice or text, with sources |
| First aid | 20 written guides that work without internet |
| Danger signs | Tick-list for a newborn, young child, pregnant woman or adult |
| Prescriptions | Keeps photos or PDFs of a doctor's prescription on the phone |
| Health history | Past health checks, reports and questions |
| Doctors and hospitals | Links to eSanjeevani and to the phone's map |
| Profile | Personal details, language, voice, text size and deleting data |

**Languages:** Kannada, Telugu, Tamil, Hindi, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia and English.

## 2. The health check

1. **About the person.** Me, child, mother, father or someone else. Name (optional), age or date of birth, sex at birth, pregnancy where it applies, city. Under 18, a parent or guardian must agree.
2. **Urgent signs.** Shown before any other health question. One tap opens the emergency screen.
3. **The problem.** Speak, type, or tap one or more of 12 pictures: cough and cold, fever, headache, stomach pain, chest discomfort, trouble breathing, skin, joints, throat, eye, ear, something else.
4. **More details.** Where on the 3D body, other symptoms for that part, when it started, better or worse, how bad from 1 to 10, constant or not, what helps, had before, medicine already taken. The AI then adds up to three questions that fit the problem.
5. **Health background.** Long-term illness, regular medicines, allergies, operations, family illness, tobacco, alcohol, a report. All optional.
6. **Check and finish.** Every main answer can be changed. Consent is needed before anything is sent for the summary.

An unfinished check is saved on the phone, and Home offers to continue it.

## 3. The summary

- **Overview:** main problem, body part lit up in 3D, symptoms, start and date.
- **What it may be:** "The symptoms may be associated with these. This is not a diagnosis." If the sources are not enough, it says so.
- **General care:** what to do and what to avoid.
- **Medicines:** "Medication should be taken only after consulting a qualified medical professional." No medicine or dose is suggested. Saved prescriptions appear here.
- **Warning signs:** for this problem, plus signs that need 112 or 108.
- **When to see a doctor:** online, nearby, or hospital.
- **Extras:** read aloud, share, an English page to show the doctor, and the sources used.

"See an example" on Home shows a finished check for a cold. It is clearly marked as not a real person and is never saved.

## 4. The 3D body

- Made from **BodyParts3D**, a published anatomy set. Nothing inside was invented.
- Skin, bones, brain, eyes, nose passages, mouth, airways, heart, stomach, bowel, kidneys and bladder.
- Turn, front or back, zoom in or out, whole body, outside or inside.
- 20 body parts can be chosen by touch or from a list; paired parts as left or right.
- The part glows and the view moves to it: a cold lights up the nose and nasal passages.
- If a phone cannot draw 3D, the list still works.

## 5. Safety

- Danger words are checked **on the phone**, before anything is sent, wherever a symptom is typed or spoken.
- The AI can raise the urgency but never lower it.
- Answers use only trusted sources (WHO, MedlinePlus and others), and a second pass removes lines the sources do not support.
- In a health check, lines that name a medicine or a dose are removed by code.
- A mild result always adds: "This does not mean nothing is wrong."

## 6. Without internet

These work after the app has been opened once: emergency buttons, danger signs, first aid, the 3D body, the health check with a written guide where one fits, prescriptions and history. AI answers, voice, maps and online doctors need internet.

## 7. Privacy

- No account, no advertising and no tracking.
- Names, history, prescriptions and reports stay on the phone.
- For a summary, the answers are sent to an AI service. The name and city fields are not.
- The city is used only in a map link the person taps.
- One button deletes all health data.

## 8. Screens

| Group | Screens |
|---|---|
| First opening | Splash, language choice, three introduction screens |
| Main | Home, Ask, Health check, First aid, Profile |
| Health check | 14 question cards, extra questions, progress screen, summary, example |
| Emergency | Full-screen alert, list of helpline numbers |
| Records | Health history, prescriptions, add a prescription, past questions |
| Help | Talk to a doctor, hospitals near you, danger signs, 20 first aid guides |
| Body | Full 3D viewer |

## 9. UI design

**Style:** bright and clean, with white and mint rounded cards on a very light blue background, navy headings and a yellow circle behind the 3D body.

| Use | Colour |
|---|---|
| Background | Light blue `#F4F8FB` |
| Cards | White `#FFFFFF` |
| Buttons and chosen items | Teal `#0A786C` |
| Text | Navy `#18213D` |
| Decoration | Yellow `#F9D057`, mint `#DCF1EE` |
| Emergency only | Red `#C3272F` |
| See a doctor soon | Amber `#FFF0CC` |
| Home care for now | Green `#DEF4E7` |

- Red, amber and green show urgency and always come with an icon and words.
- **Font:** Anek, which covers all the scripts. **Icons:** Lucide.
- **Phone:** five tabs at the bottom. The bar is hidden during a health check so the person can focus.
- **Computer:** tabs at the top, with the 3D body beside the summary.
- Buttons are at least 48 px high and emergency call buttons at least 64 px.
- Three text sizes. Every health check question can be read aloud.
- Gentle movement only. None on the emergency screen, and less when the phone asks for reduced motion.

## 10. Built with

| Part | Used |
|---|---|
| App | Plain JavaScript, HTML and CSS; installable web app; Capacitor for Android |
| 3D | three.js 0.188 (MIT) |
| Server | Python with FastAPI |
| AI and voice | Sarvam; Gemini and Groq as backups for answers |
| Phone storage | localStorage and IndexedDB |

**New code:** `anatomy.js` (3D), `bodyview.js` (viewer and buttons), `regions.js` (body parts), `assess.js` (health check and summary), `records.js` (prescriptions, history, doctors, hospitals), `ui.js` (shared pieces).

## 11. Current limits

- No doctor has reviewed the app. The new wording was translated by computer and needs native speakers: see [app-wording-to-review.md](app-wording-to-review.md).
- Doctor booking is a link to eSanjeevani, not a booking inside the app.
- The app does not read prescriptions. The person copies the details and ticks that they checked them.
- The 3D body is an adult male. The source has no complete liver, spleen or lung surface, so these are not shown.
- Typed words for choking, burns, road accidents and bleeding are not always recognised in Indian languages. The danger-sign buttons and the 112 and 108 buttons work in every language.
- The existing paracetamol first aid guide includes doses from its original source.
- Not yet tested on a real Android phone.

## 12. Credits

3D body: BodyParts3D, © The Database Center for Life Science, licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Shapes were simplified and joined, and the shorts were added.
