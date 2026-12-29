# Audit of Aarogya 5.1.0: app and website

29 December 2026. Branch `improve/3d-body`, on top of 5.0.0. The code, the running app and rendered pictures were all looked at; nothing here is based on reading code alone, except where it says so.

**Pictures compared:** 203 originals, 63 with a final picture of the same name. 132 had something to correct (many share one cause), 71 had no problem. No screen was missing.

**Medical content:** unchanged. The danger-check rules, first-aid guides, answering rules and facts files are identical to those before the redesign (`git diff 732a275` is empty for all six files). Of the 610 older app lines, only menu and settings labels and the step counter differ.

## 1. The most serious problems found, all corrected

1. **Phones without 3D could not choose knees, legs or feet.** The flat picture was cut at the hips. The earlier tests missed it because the hidden points still counted as present.
2. **Answers could be lost.** Closing the app before pressing Next lost what was typed, and a written answer looked empty when its card was opened again.
3. **"Delete all data" was not complete.** An open health check stayed in memory, and the app said it worked even when a file could not be deleted.
4. **The microphone kept listening** after pressing Back.
5. **Emergency buttons were pink in dark mode.** They are now the same red family, with white words.
6. **The website stayed blank on a network that never answers** when opened as `index.html`. It now shows its saved copy after about 5 seconds, first aid included.
7. **Emergency numbers stayed open over the next page** after Back. The red emergency warning still cannot be dismissed that way.
8. **Android: the camera did not open and PDF files could not be viewed**, going by the code. Both are written anew but have not been tried on a phone.

## 2. Checked against your list

| You asked about | Result |
|---|---|
| Missing screens | None |
| Broken navigation | Fixed: back link and menu disagreed; history opened a list, not the answer; panels stayed open over the next page |
| Unfinished features | Fixed: one health check could not be deleted; website body map had no body on phones |
| Inconsistent colours | Fixed: pink emergency buttons, green icons on urgent guides |
| Typography and regional fonts | Fixed: Tamil and Malayalam too small in tiles; menu words split into pieces at large text. All 11 languages use the shipped font (measured in the browser) |
| Icons, margins, empty space | Fixed: two welcome screens, folded guide without an arrow, danger signs in one long column |
| Overlaps and clipped text | Fixed: map labels over the body, label over the hand and knee points, chooser behind the button |
| Contrast | Passed in light and dark |
| Buttons without effect | None found |
| Translation keys | None missing. Fixed: letters of another script in Telugu, Punjabi and Odia; "of 6" in English in five languages; unreadable Punjabi dates |
| Keyboard over fields | Fixed; eight fields checked in a simulated short window |
| 3D errors, body selection, camera | 184 camera moves: no jumps, never inside the body. Tapping each part picks that part (the middle of the head picks the nose, which lies there) |
| Memory | 250 page changes: 4.8 to 5.2 MB, nothing left behind, one 3D canvas |
| Network | Only its own server. App 1.6 MB with 3D, website 0.2 MB |
| Dark mode | Fixed as above |
| Accessibility | axe finds nothing on the screens tested. Fixed: focus and page title after changing page, spoken name of the chosen part |
| Lost answers | Fixed |
| Emergency access | All 8 danger signs open the emergency screen; offline too |
| Privacy | Fixed: complete deletion, microphone stops. No name or city is sent |
| Medical content | Unchanged |

## 3. Tests run on the corrected code

All on this computer in Microsoft Edge without a window, not on a phone and not by people.

| Test | Result |
|---|---|
| Project tests | 150 of 150 |
| Offline guides and speech text | passed |
| Health check, emergency, deletion, offline | 42 of 42 |
| Ten scripted visits | all passed |
| Website: emergency, danger check, offline, 3D | 18 of 18 |
| App: 62 screens, 11 languages, 360 px, light, with axe | passed; Malayalam body page failed first, corrected, passed |
| The same in dark | 6 of 11 languages: English, Telugu, Tamil, Gujarati, Kannada, Odia |
| The same with large text | English, Hindi and Tamil at 140%, Odia at 180%. English and Odia failed first, corrected, passed |
| Website: all pages, 11 languages, nine widths, with axe | 0 problems |
| Menu words, 11 languages, 7 sizes | passed; Tamil and Malayalam failed first, corrected, passed |
| Split words at 320 and 360 px, 11 languages | passed; Tamil and Malayalam failed first at 320, corrected, passed |
| Flat body, 22 points at 8 sizes | passed after correction |
| Behaviour checks (answers, Back, microphone, deletion, keyboard, history) | passed |
| Opening speed against 5.0.0 | the same, 3 to 6 seconds on a simulated slow phone; the computer was busy, so only the comparison counts |
| Android build 5.1.0 | built, same signature as before; not installed on a phone |

**Failures that were not faults:** five behaviour checks stopped when the computer slept, and a memory count was high once because clean-up had not run yet. Both were repeated and passed. Some large-text and dark runs were done before the last small style corrections; the screens those touched were run again.

## 4. Needs a doctor's decision (nothing changed)

1. After one emergency warning in a health check is dismissed as "not an emergency", later emergencies that the *server* recognises in that same check are not shown again. The danger rules on the phone still work. **Please decide whether a later warning should always appear.**
2. Typed words for choking, burns, accidents and bleeding are not always recognised in Indian languages.
3. The paracetamol guide shows the doses from its source.
4. The heart muscle in the 3D body is partly estimated, for orientation only.
5. No doctor has reviewed the app.

## 5. Not verified

- The final pictures were still being taken when this was written: rows marked MISSING have no final picture yet, and the final before/after sheets have not been looked at. The comparison of all originals was done before the last corrections.
- A last repeat of all app screens (light, and dark in five more languages) was still running.
- A real phone: camera button, PDF opening, real keyboard, microphone, heat and battery.
- TalkBack or another screen reader.
- Native speakers: the four new lines and the corrected ones are in [v5-wording-to-review.md](v5-wording-to-review.md). "Ambulance" is still in English letters in Tamil.
- Older or first-time users.
- Answers and voice away from the home network: the answering server is not online yet.
- Dark mode in Hindi, Bengali, Marathi, Malayalam and Punjabi beyond the contrast test.

## 6. All 203 originals

"Found" is what was wrong in the redesigned screen at the start of this audit. Corrections marked for one screen often apply to the same part elsewhere.

### 1-Phone-app-English (61)

| Original | Final picture | Found | Corrected |
|---|---|---|---|
| 01-choose-language | yes | No problem found | – |
| 02-welcome-1 | yes | Large empty area around small language words | Larger words and microphone |
| 03-welcome-2 | yes | No problem found | – |
| 04-welcome-3 | yes | Large empty area around three small lines | Larger lines and icons |
| 05-home | yes | Back link and menu disagreed on pages opened from here; a late notice pushed the cards down | Both follow where the person came from; the notice is there from the start |
| 06-emergency-numbers | yes | Panel stayed open over the next page after Back | Back closes it |
| 07-change-language | yes | Panel stayed open after Back | Back closes it |
| 08-3d-body | yes | On phones without 3D the picture was cut at the hips, so knees, legs and feet could not be chosen; label covered the hand and knee points; spoken name of the body did not follow the chosen part | All corrected; 22 of 22 points checked at 8 sizes |
| 09-ask-a-question | yes | Half-written question lost on leaving the page; box hidden by the keyboard | Question kept; box stays above the keyboard |
| 10-ask-waiting | yes | Cancel threw the question away | Cancel gives it back |
| 11-ask-answer | yes | No problem found | – |
| 12-show-to-doctor | yes | No problem found | – |
| 13-health-check-who | yes | Answers lost if closed before Next; keyboard hid fields | Saved while typing; fields stay visible |
| 14-health-check-signs | yes | No problem found | – |
| 15-health-check-emergency-warning | yes | No problem found. Back does not remove this warning | – |
| 16-health-check-problem | yes | Written text not shown again when returning; lost if closed before Next | Both corrected |
| 17-health-check-where | yes | On phones without 3D the picture could be cut below the hips. The choice list looked cut only in the tall test picture | Whole body always shown; the second was the test picture, not a fault |
| 18-health-check-symptoms | yes | Extra text not shown again when returning | Corrected |
| 19-health-check-start | yes | No problem found | – |
| 20-health-check-trend | yes | No problem found | – |
| 21-health-check-bad | yes | A dash above the numbers looked like a stray line | Score now appears under the numbers after a choice |
| 22-health-check-pattern | yes | No problem found | – |
| 23-health-check-better | yes | Spoken text could be longer than the server accepts, so the answer failed | Limited to the length of the box |
| 24-health-check-before | yes | No problem found | – |
| 25-health-check-taken | yes | Text not shown again when returning | Corrected |
| 26-health-check-health | yes | No problem found | – |
| 27-health-check-review | yes | No problem found | – |
| 28-result-example | yes | A single health check could not be deleted | "Delete this" added, with a question first |
| 29-danger-signs | yes | No problem found | – |
| 30-danger-signs-newborn | yes | No problem found | – |
| 31-danger-signs-child | yes | No problem found | – |
| 32-danger-signs-pregnant | yes | No problem found | – |
| 33-danger-signs-adult | yes | No problem found | – |
| 34-first-aid | yes | No problem found | – |
| 35-first-aid-chest_pain | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 36-first-aid-breathing | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 37-first-aid-not_breathing | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 38-first-aid-unconscious | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 39-first-aid-stroke | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 40-first-aid-seizure | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 41-first-aid-bleeding | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 42-first-aid-snakebite | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 43-first-aid-poisoning | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 44-first-aid-choking | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 45-first-aid-burns | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 46-first-aid-allergy | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 47-first-aid-heatstroke | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 48-first-aid-crisis | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 49-first-aid-sick_child | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 50-first-aid-pregnancy | yes | Title icon was green although the guide is urgent | Red, like in the list |
| 51-first-aid-high_fever | yes | No problem found | – |
| 52-first-aid-diarrhoea | yes | No problem found | – |
| 53-first-aid-paracetamol | yes | No problem found | – |
| 54-first-aid-dogbite | yes | No problem found | – |
| 55-my-records | yes | Questions opened a list, not their answer; back link and menu disagreed | Both corrected |
| 56-prescriptions | yes | Back link and menu disagreed | Corrected |
| 57-add-prescription | yes | Android: camera did not open; keyboard hid fields | Separate camera and file buttons in the Android app (needs a real phone to confirm); fields stay visible |
| 58-doctor | yes | Keyboard hid the city box | Corrected |
| 59-hospital | yes | No problem found | – |
| 60-past-questions | yes | Dates unreadable in Punjabi | Numbers used when a month name is missing |
| 61-me-and-settings | yes | "Delete all" left the open health check in memory and always said it worked | Everything is cleared; a failure is now shown |

### 2-Phone-app-11-languages (22)

| Original | Final picture | Found | Corrected |
|---|---|---|---|
| 01-English-home | yes | No problem found | – |
| 02-English-result | yes | No problem found | – |
| 03-Hindi-home | MISSING | No problem found | – |
| 04-Hindi-result | MISSING | Call buttons on several lines | Corrected |
| 05-Bengali-home | MISSING | No problem found | – |
| 06-Bengali-result | MISSING | Call buttons on several lines | Corrected |
| 07-Marathi-home | MISSING | No problem found | – |
| 08-Marathi-result | MISSING | Call buttons on several lines | Corrected |
| 09-Telugu-home | MISSING | Wrong letters in the body help text | Corrected |
| 10-Telugu-result | MISSING | Call buttons on several lines | Corrected |
| 11-Tamil-home | MISSING | Small text in tiles; menu words touching | Corrected |
| 12-Tamil-result | MISSING | Menu words touching; call buttons on three lines | Corrected |
| 13-Gujarati-home | MISSING | No problem found | – |
| 14-Gujarati-result | MISSING | Call buttons on several lines | Corrected |
| 15-Kannada-home | MISSING | No problem found | – |
| 16-Kannada-result | MISSING | Call buttons on several lines | Corrected |
| 17-Odia-home | MISSING | No problem found | – |
| 18-Odia-result | MISSING | Call buttons on several lines | Corrected |
| 19-Malayalam-home | MISSING | Small text in tiles; menu words touching | Corrected |
| 20-Malayalam-result | MISSING | Menu words touching; call buttons on three lines | Corrected |
| 21-Punjabi-home | MISSING | Wrong letters in "Good morning"; unreadable date | Corrected |
| 22-Punjabi-result | MISSING | Unreadable date; Call buttons on several lines | Corrected |

### 3-Website-computer (49)

| Original | Final picture | Found | Corrected |
|---|---|---|---|
| 01-home-first-view | MISSING | No problem found | – |
| 02-home-full-page | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 03-emergency-help | MISSING | Stayed open over the next page after Back | Back closes it |
| 04-danger-check | MISSING | Written text lost when the language was changed | Kept |
| 05-danger-check-newborn | MISSING | Ticks and result lost when the language was changed; two columns had become one long column | Kept; two columns again |
| 06-danger-check-child | MISSING | Ticks and result lost when the language was changed; two columns had become one long column | Kept; two columns again |
| 07-danger-check-pregnant | MISSING | Ticks and result lost when the language was changed; two columns had become one long column | Kept; two columns again |
| 08-danger-check-adult | MISSING | Ticks and result lost when the language was changed; two columns had become one long column | Kept; two columns again |
| 09-danger-check-emergency-result | MISSING | Ticks and result lost when the language was changed | Kept |
| 10-first-aid | MISSING | No problem found | – |
| 11-first-aid-chest_pain | MISSING | No problem found | – |
| 12-first-aid-breathing | MISSING | No problem found | – |
| 13-first-aid-not_breathing | MISSING | No problem found | – |
| 14-first-aid-unconscious | MISSING | "Not breathing" did not look like something to open | Arrow added |
| 15-first-aid-stroke | MISSING | No problem found | – |
| 16-first-aid-seizure | MISSING | No problem found | – |
| 17-first-aid-bleeding | MISSING | No problem found | – |
| 18-first-aid-snakebite | MISSING | No problem found | – |
| 19-first-aid-poisoning | MISSING | No problem found | – |
| 20-first-aid-choking | MISSING | No problem found | – |
| 21-first-aid-burns | MISSING | No problem found | – |
| 22-first-aid-allergy | MISSING | No problem found | – |
| 23-first-aid-heatstroke | MISSING | No problem found | – |
| 24-first-aid-crisis | MISSING | No problem found | – |
| 25-first-aid-sick_child | MISSING | No problem found | – |
| 26-first-aid-pregnancy | MISSING | No problem found | – |
| 27-first-aid-high_fever | MISSING | No problem found | – |
| 28-first-aid-diarrhoea | MISSING | No problem found | – |
| 29-first-aid-paracetamol | MISSING | No problem found | – |
| 30-first-aid-dogbite | MISSING | No problem found | – |
| 31-problems | MISSING | Labels covered the body | Labels beside the body, joined by lines |
| 32-problem-fever | MISSING | No problem found | – |
| 33-problem-cough | MISSING | No problem found | – |
| 34-problem-stomach | MISSING | No problem found | – |
| 35-problem-headache | MISSING | No problem found | – |
| 36-problem-sugar | MISSING | No problem found | – |
| 37-problem-bp | MISSING | No problem found | – |
| 38-problem-loose | MISSING | No problem found | – |
| 39-problem-periods | MISSING | No problem found | – |
| 40-problem-pregnancy | MISSING | No problem found | – |
| 41-problem-skin | MISSING | Picture had a hard cut edge | Edge fades out |
| 42-problem-joints | MISSING | No problem found | – |
| 43-problem-sleep | MISSING | No problem found | – |
| 44-about | MISSING | No problem found | – |
| 45-dark-home | MISSING | Phone pictures near the end showed the old 3D body; emergency colour was pink | New pictures; red |
| 46-dark-check | MISSING | Emergency colour was pink | Red with white words |
| 47-dark-aid | MISSING | Emergency button was pink | Red |
| 48-dark-problems | MISSING | Labels covered the body | Labels beside the body, joined by lines |
| 49-dark-about | MISSING | Emergency button was pink | Red |

### 4-Website-phone (49)

| Original | Final picture | Found | Corrected |
|---|---|---|---|
| 01-home-first-view | MISSING | No problem found | – |
| 02-home-full-page | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 03-emergency-help | MISSING | Stayed open over the next page after Back | Back closes it |
| 04-danger-check | MISSING | Written text lost when the language was changed | Kept |
| 05-danger-check-newborn | MISSING | Ticks and result lost when the language was changed | Kept |
| 06-danger-check-child | MISSING | Ticks and result lost when the language was changed | Kept |
| 07-danger-check-pregnant | MISSING | Ticks and result lost when the language was changed | Kept |
| 08-danger-check-adult | MISSING | Ticks and result lost when the language was changed | Kept |
| 09-danger-check-emergency-result | MISSING | Ticks and result lost when the language was changed | Kept |
| 10-first-aid | MISSING | No problem found | – |
| 11-first-aid-chest_pain | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 12-first-aid-breathing | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 13-first-aid-not_breathing | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 14-first-aid-unconscious | MISSING | "Not breathing" did not look like something to open; call buttons one above the other | Arrow added; side by side again |
| 15-first-aid-stroke | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 16-first-aid-seizure | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 17-first-aid-bleeding | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 18-first-aid-snakebite | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 19-first-aid-poisoning | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 20-first-aid-choking | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 21-first-aid-burns | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 22-first-aid-allergy | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 23-first-aid-heatstroke | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 24-first-aid-crisis | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 25-first-aid-sick_child | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 26-first-aid-pregnancy | MISSING | Call buttons one above the other pushed the first step down | Side by side again |
| 27-first-aid-high_fever | MISSING | No problem found | – |
| 28-first-aid-diarrhoea | MISSING | No problem found | – |
| 29-first-aid-paracetamol | MISSING | No problem found | – |
| 30-first-aid-dogbite | MISSING | No problem found | – |
| 31-problems | MISSING | The page said "Tap the body" but had no body | Body is back, with labels beside it |
| 32-problem-fever | MISSING | Call buttons one above the other | Side by side again |
| 33-problem-cough | MISSING | Call buttons one above the other | Side by side again |
| 34-problem-stomach | MISSING | Call buttons one above the other | Side by side again |
| 35-problem-headache | MISSING | Call buttons one above the other | Side by side again |
| 36-problem-sugar | MISSING | Call buttons one above the other | Side by side again |
| 37-problem-bp | MISSING | Call buttons one above the other | Side by side again |
| 38-problem-loose | MISSING | Call buttons one above the other | Side by side again |
| 39-problem-periods | MISSING | Call buttons one above the other | Side by side again |
| 40-problem-pregnancy | MISSING | Call buttons one above the other | Side by side again |
| 41-problem-skin | MISSING | Picture had a hard cut edge | Edge fades out |
| 42-problem-joints | MISSING | Call buttons one above the other | Side by side again |
| 43-problem-sleep | MISSING | Call buttons one above the other | Side by side again |
| 44-about | MISSING | No problem found | – |
| 45-dark-home | MISSING | Phone pictures near the end showed the old 3D body; emergency colour was pink | New pictures; red |
| 46-dark-check | MISSING | Emergency colour was pink | Red with white words |
| 47-dark-aid | MISSING | Emergency button was pink | Red |
| 48-dark-problems | MISSING | The page said "Tap the body" but had no body | Body is back, with labels beside it |
| 49-dark-about | MISSING | Emergency button was pink | Red |

### 5-Website-11-languages (22)

| Original | Final picture | Found | Corrected |
|---|---|---|---|
| 01-computer-English | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 02-computer-Hindi | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 03-computer-Bengali | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 04-computer-Marathi | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 05-computer-Telugu | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 06-computer-Tamil | MISSING | "Privacy" was in English | Translated |
| 07-computer-Gujarati | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 08-computer-Kannada | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 09-computer-Odia | MISSING | Wrong letters in one question | Corrected |
| 10-computer-Malayalam | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 11-computer-Punjabi | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 12-phone-English | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 13-phone-Hindi | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 14-phone-Bengali | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 15-phone-Marathi | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 16-phone-Telugu | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 17-phone-Tamil | MISSING | "Privacy" was in English | Translated |
| 18-phone-Gujarati | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 19-phone-Kannada | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 20-phone-Odia | MISSING | Wrong letters in one question | Corrected |
| 21-phone-Malayalam | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
| 22-phone-Punjabi | MISSING | Phone pictures near the end showed the old 3D body | New pictures |
