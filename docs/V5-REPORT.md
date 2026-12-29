# Aarogya 5.0.0: redesign report

28 December 2026. Branch `redesign/v5`, started from `feat/v3-app` (732a275).

**Not changed:** danger-check rules, emergency logic, first-aid and medical text, doses, helpline numbers, sources, the server's answer steps and saved data on people's phones. The rule tests below pass on the same rule files.

## 1. Screens covered

"Before" pictures: `Aarogya-screenshots/`. "After" pictures: `Aarogya-screenshots-v5/`. File names match.

### App (61 screens)

| Pictures | Screens | Code | What changed |
|---|---|---|---|
| 01–04 | Language choice, three welcome screens | `app.js` | Language names in their own script, Continue button, the 3D body on the first welcome screen |
| 05 | Home | `app.js` | Greeting, one main button, quick help, recent items |
| 06–07 | Emergency numbers, change language | `ui.js` | Sheets with larger rows. The numbers are the same |
| 08 | 3D body | `bodyview.js`, `anatomy.js`, `regions.js` | New pearl body, views, layers, search, full screen |
| 09–12 | Ask, waiting, answer, doctor note | `app.js`, `ui.js` | Cancel while waiting, warning signs before home care, pause for read-aloud, print |
| 13–27 | 14 health-check questions and the emergency warning | `assess.js` | Six-part progress, one question at a time, editing returns to the review |
| 28 | Summary | `assess.js` | Urgency first, then what to do, then details |
| 29–33 | Danger signs, four groups | `app.js` | Larger rows with pictures |
| 34–54 | First-aid list and 20 guides | `app.js` | Search, numbered steps, call button fixed in reach |
| 55–57 | Health history, prescriptions, add a prescription | `records.js` | Timeline with filters, form in three parts |
| 58–60 | Doctor, hospital, past questions | `records.js`, `app.js` | Says when a link leaves the app; search and delete for questions |
| 61 | Profile and settings | `app.js` | Split into pages: family, language, voice, look, privacy, sources, licences, and the server address in the Android app |

### Website (49 screens)

| Pictures | Screens | What changed |
|---|---|---|
| 01–02 | Home | 3D body in the first view, tools, how it works, languages, questions and answers |
| 03 | Emergency help | Larger call buttons |
| 04–09 | Danger check, four groups, emergency result | New layout, same rules |
| 10–30 | First-aid list and 20 guides | Numbered steps and related guides |
| 31–43 | Problems and 12 problem pages | Body map, and existing first aid and danger signs for each problem |
| 44 | About | Sources, privacy and licences |
| 45–49 | Dark versions | New dark colours |

## 2. Tests that were run

All on this computer in Microsoft Edge without a window. **None of this is testing by people or on a real phone.**

| Test | Result |
|---|---|
| App files, translations, icons, offline list, danger rules (`test_app.py`, `test_triage.py`) | 114 passed |
| Answering server (`test_assistant.py`) | 31 passed |
| Offline guides and speech text (`voice_and_offline.mjs`) | passed |
| Colour contrast, light and dark (`test_contrast.py`) | 2 passed |
| Health check, emergency screens, prescriptions, deleting data, offline in Kannada and Tamil | 42 of 42 |
| Website: 3D, offline, emergency help, danger check, language, dark | 18 of 18 |
| Ten scripted visits (section 3) | 25 of 25 |
| App: 62 screens in each of 11 languages at 360 px; five main screens at 320, 375, 412, 768, 1024, 1280 and 1920 px | no sideways scrolling, cut text or small buttons, after the fixes in section 5 |
| Website: nine pages in 11 languages at nine widths, 320 to 1920 px | 0 problems left |
| App at the largest text sizes (140% and 180%), in English, Tamil and Malayalam | no sideways scrolling or cut text, after the fixes in section 5 |

## 3. Ten scripted visits

Each one is a script with a kind of person in mind, not a real person.

1. A grandparent reading Hindi at the largest text size opens snake-bite steps.
2. A parent checks a baby's danger signs with no internet and gets the red result and 108.
3. Someone picks the left knee on the 3D body and starts a check with it filled in.
4. A phone that cannot draw 3D uses the flat picture.
5. The microphone is refused; the app says so and typing still works.
6. The server is slow; the person cancels, no late answer appears, and a second try works.
7. An answer is corrected on the last page. A new age group is asked its own danger signs.
8. Someone leaves in the middle and comes back to the same question.
9. On a shared phone, one past question is deleted and dark colours are kept.
10. Everything is reached with a keyboard, with a visible ring, and Escape closes panels.

## 4. Accessibility (WCAG 2.2 AA)

- axe-core found no remaining problems at normal text size, in light and dark on the app and on the website pages checked. At larger text sizes it reports one: on phones that cannot draw 3D, the fixed button at the bottom can cover some dots on the flat body picture until the page is scrolled. The searchable list avoids this.
- Text pairs are at least 4.5 to 1, and edges of fields at least 3 to 1.
- Buttons are at least 48 px, emergency call buttons at least 64 px. The dots on the flat body picture are 24 px; the searchable list next to them has full-size rows.
- Urgency always has an icon and words as well as a colour.
- No movement on emergency panels. With reduced motion on, the 3D body stays still.
- axe finds only part of all problems. A check with TalkBack and with people who use it is still needed.

## 5. Found and fixed while testing

- Menu words broke in the middle in Tamil and Malayalam.
- At the largest text size the menu ran off the screen, the computer layout was cramped, and dots on the flat body picture overlapped.
- Long Tamil and Malayalam words split on Home and in the problem list.
- The logo link had no name for screen readers on narrow phones.
- Source links were too small to tap easily.
- "14416" broke over two lines in the website's help panel.
- The website downloaded every language's font on the first visit.

## 6. Speed

Measured with a processor slowed four times and a slow connection (1.6 Mbit/s, 150 ms). Other programs were using this computer heavily, so the times are only a guide. The sizes do not depend on that.

| | Result |
|---|---|
| App, downloaded before Home shows | 190 KB. The 3D body follows in the background, 1.3 MB in total |
| Website, first visit | about 230 KB, down from 977 KB before the font fix. 3D loads only on a tap on phones |
| Page jumping while loading (CLS) | app 0, website 0.02 |
| 3D body | 64,456 triangles |
| 3D while turning | 57 to 60 frames a second, also with the processor slowed |
| 3D breathing | 30 frames a second, by design |
| 3D at rest | 0 frames, so it uses no battery |

The graphics chip was this computer's, not a phone's. A cheap phone will be slower; the app lowers the sharpness by itself when that happens.

## 7. Remaining limits

- Not tried on a real Android phone, with TalkBack, or by elderly or first-time users.
- 83 new lines were translated by computer. See [v5-wording-to-review.md](v5-wording-to-review.md).
- No doctor has reviewed the app.
- The 3D body is an adult male. Muscles, lung surfaces and the spleen are not offered. (Version 5.1 adds the liver: this report first said the source had none, which was wrong. See [3D-BODY.md](3D-BODY.md).)
- The paracetamol guide still contains the doses from its source, as before.
- AI answers and voice need the server. It is not online yet, so away from the home network only the offline parts work.

## 8. Run and build

See [README.md](../README.md). In short: `Start Aarogya.bat`, then http://localhost:8765 for the app and http://localhost:8765/site/ for the website. Tests: `python -m pytest tests`.
