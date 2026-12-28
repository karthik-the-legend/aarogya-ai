// Where each part of the body is, in millimetres from the middle of the 3D body:
// x to the person's left, y up, z to the front. Read off the bones and organs of
// the model itself (tools/anatomy.py prints them). `pair` parts exist left and right.
export const REGIONS = {
  head: { at: [0, 792, 5], r: 92, zoom: 500, from: 'front' },
  eye: { at: [31, 736, 62], r: 21, zoom: 430, from: 'front', pair: true },
  ear: { at: [76, 722, -14], r: 34, zoom: 440, from: 'side', pair: true },
  nose: { at: [0, 716, 82], r: 30, zoom: 470, from: 'nose' },
  mouth: { at: [0, 672, 74], r: 30, zoom: 450, from: 'front' },
  throat: { at: [0, 628, 22], r: 42, zoom: 480, from: 'low' },
  neck: { at: [0, 612, -45], r: 62, zoom: 520, from: 'back' },
  chest: { at: [0, 462, 45], r: 140, zoom: 560, from: 'front' },
  upper_abdomen: { at: [0, 290, 60], r: 98, zoom: 480, from: 'front' },
  lower_abdomen: { at: [0, 130, 60], r: 98, zoom: 480, from: 'front' },
  back: { at: [0, 330, -100], r: 170, zoom: 720, from: 'back' },
  shoulder: { at: [165, 535, -20], r: 78, zoom: 420, from: 'front', pair: true },
  arm: { at: [197, 395, -25], r: 82, zoom: 460, from: 'front', pair: true },
  elbow: { at: [228, 250, -22], r: 52, zoom: 460, from: 'front', pair: true },
  hand: { at: [262, -10, 25], r: 92, zoom: 520, from: 'front', pair: true },
  hip: { at: [130, 62, -20], r: 80, zoom: 480, from: 'front', pair: true },
  thigh: { at: [105, -170, 10], r: 118, zoom: 600, from: 'front', pair: true },
  knee: { at: [80, -402, 5], r: 66, zoom: 520, from: 'front', pair: true },
  leg: { at: [73, -600, -20], r: 108, zoom: 560, from: 'front', pair: true },
  foot: { at: [80, -825, 20], r: 84, zoom: 480, from: 'high', pair: true },
};
// Parts of the face are shown with the whole head around them, never as a close-up of the eyes.
const HEAD = [0, 712, 0];
const VIEW = { front: [0.18, 0.05, 1], nose: [0.72, 0.03, 1], low: [0.25, -0.12, 1], high: [0.35, 0.55, 1], back: [-0.2, 0.08, -1], side: [1, 0.05, 0.25] };

export const isPlace = (id) => Boolean(REGIONS[id]);
/** Where the part is, where to look from, and how close. No side given: both. */
export function place(id, side) {
  const r = REGIONS[id];
  if (!r) return null;
  const flip = ([x, y, z], on) => [on ? -x : x, y, z];
  const spots = (r.pair ? (side ? [side === 'right'] : [false, true]) : [false]).map((right) => [...flip(r.at, right), r.r]);
  const both = r.pair && !side;
  return { spots, look: ['eye', 'nose', 'mouth', 'ear', 'head'].includes(id) ? HEAD : both ? [0, r.at[1], r.at[2]] : spots[0].slice(0, 3), zoom: both ? Math.max(r.zoom, r.at[0] * 2 + r.zoom * 0.7) : r.zoom, from: flip(VIEW[both && r.from === 'side' ? 'front' : r.from], side === 'right') };
}
/** The part nearest to a point on the skin. */
export function partAt([x, y, z], facing) {
  let best = null, least = Infinity;
  for (const [id, r] of Object.entries(REGIONS)) {
    if (id === 'back' && facing > -0.2) continue;
    if (facing < -0.2 && ['chest', 'upper_abdomen', 'lower_abdomen', 'throat'].includes(id)) continue;
    const at = [r.pair ? Math.abs(x) : x, y, z].map((v, i) => v - r.at[i]);
    if (id === 'back') at[0] *= 0.8;
    const d = Math.hypot(...at) / r.r;
    if (d < least) { least = d; best = id; }
  }
  return { id: best, side: REGIONS[best].pair ? (x > 0 ? 'left' : 'right') : '' };
}
// The larger parts on the flat picture (img/flat.webp), in percent from its left and top. The list has the rest.
export const FLAT = {"head": [49.9, 7.2], "chest": [49.2, 24.7], "upper_abdomen": [49, 34], "lower_abdomen": [49, 42.7], "shoulder|left": [67.8, 21], "shoulder|right": [33.1, 21.3], "arm|left": [71.2, 28.5], "arm|right": [29.9, 28.7], "elbow|left": [74.4, 36.2], "elbow|right": [26.7, 36.3], "hand|left": [79.5, 53], "hand|right": [20.2, 53], "hip|left": [63, 48.6], "hip|right": [37.4, 48.6], "thigh|left": [60.9, 58.7], "thigh|right": [38.8, 58.6], "knee|left": [58.3, 71], "knee|right": [41.5, 70.8], "leg|left": [58, 81.3], "leg|right": [42.7, 81.1], "foot|left": [58.1, 93.6], "foot|right": [41.3, 93.3]};
