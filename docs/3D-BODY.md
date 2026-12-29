# The 3D body, version 5.1

What changed in the 3D body on 29 December 2026, and what was checked. All pictures come from the app's own renderer.

![Before and after: outside](screenshots/v5/body-outside.jpg)

![Before and after: inside](screenshots/v5/body-inside.jpg)

## What changed

| | Before | Now |
|---|---|---|
| Head | Open, empty eye slits, hard brow, no ears, uneven sides | A calm teaching mannequin: closed eyelids over the real eyeballs, ears at the real place, softened brow and lips, both sides equal |
| Skin | Patchy, with visible facets | Smooth: the thinned surface keeps the curves of the full-size one, with soft shading in the folds |
| Light | Plain lamps | A small photo studio with soft reflections. Weak phones get plain lamps with nearly the same look |
| Marked part | A blurred ball of colour that missed fingers, hips and ears | The part itself, filled in teal with a thin outline |
| Inside | Every bone and wall drawn over each other | Only the nearest surface shows, so organs stand out |
| Heart | Vessels around an empty gap | A whole heart |
| Digestion | No liver. The thymus, which is not a digestive organ, was shown by mistake | Liver added, thymus removed |
| Breathing layer | Airways only | Airways and lung vessels, so the size of the lungs can be seen |
| Breathing movement | Could reach the inner arms | Front of the chest only |
| Tap on an organ | Named by the nearest place on the skin | The organ itself is marked, and the matching part is chosen |
| Phones | After choosing a layer the body was out of sight | The page brings the body back into view |

## What is real and what is ours

Bones and organs come from [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/) (CC BY 4.0) and keep their shape and place. These are ours:

- **The head's surface:** eyelids, ears and softened features. The source has no ears and no eyelids.
- **The muscle of the heart's two lower chambers.** The source has only the space inside them. The muscle is that space grown outwards to the heart's own surface vessels. A doctor should look at it.
- **The shorts.**

The source has no spleen and no lung surface, so neither is shown.

## Checks

| Check | Result |
|---|---|
| 184 camera moves, frame by frame | None touched the body, jumped or got stuck |
| Movement of the skin at a full breath | Chest 5.25 mm. Neck, shoulders, waist, arms, legs and back 0 mm. No surface turned inside out |
| Tap in the middle of each part | The right part each time. In the middle of "Head" is the nose, so that tap says "Nose" |
| Taps on every organ | The front organ was marked and the matching part named |
| Turning, 390 pixels wide | 53 to 60 frames a second at both quality levels, also with the processor slowed four times |
| Breathing / at rest | 26 to 30 / 0 frames a second |
| Opening the body | 0.5 to 1.9 seconds on this computer |
| Size | 1.3 MB, before 1.0 MB. Outside view 60,047 triangles, before 64,456 |

The graphics chip was this computer's. It has not been tried on a real phone.

Add `?simple` to the address to see what a weak phone gets, and `?no3d` for the flat picture.

## Build again

    blender -b --factory-startup -P tools/anatomy.py -- <folder with the BodyParts3D files>

About five minutes the first time. Finished layers are kept in that folder; add a layer's name, such as `liver`, to build it again. `tools/head.py` shapes the head.
