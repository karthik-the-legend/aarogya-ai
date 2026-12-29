// Where each part of the body is, in millimetres from the middle of the 3D body: x to the person's left, y up,
// z to the front. Read off the bones and organs of the model itself (tools/anatomy.py).
// A part is a rounded bar from `a` to `b`, `r` thick. `cut` keeps one side of a plane (inside is below 0).
// `arm`: 1 only on an arm or hand, 0 never on one. `pair` parts exist left and right; the left one is described.
const FRONT = (z) => [0, 0, -1, z], REAR = (z) => [0, 0, 1, -z];
export const REGIONS = {
  head: { a: [0, 780, 10], b: [0, 700, 14], r: 138, cut: [0, -0.958, -0.287, 619], zoom: 330, from: 'front' },
  eye: { a: [26, 735, 62], b: [38, 735.5, 58], r: 14, zoom: 300, from: 'front', pair: true },
  ear: { a: [70, 740, -20], b: [68, 712, -15], r: 23, zoom: 330, from: 'side', pair: true },
  nose: { a: [0, 736, 86], b: [0, 706, 92], r: 19, zoom: 300, from: 'nose' },
  mouth: { a: [0, 674, 86], b: [17, 675, 80], r: 13, zoom: 300, from: 'front' },
  throat: { a: [0, 622, 22], b: [0, 580, 18], r: 45, cut: FRONT(-2), zoom: 360, from: 'low' },
  neck: { a: [0, 650, -40], b: [0, 585, -52], r: 62, cut: REAR(-14), zoom: 400, from: 'back' },
  chest: { a: [0, 455, 70], b: [72, 455, 60], r: 82, cut: FRONT(5), arm: 0, zoom: 500, from: 'front' },
  upper_abdomen: { a: [0, 298, 85], b: [48, 298, 70], r: 68, cut: FRONT(5), arm: 0, zoom: 440, from: 'front' },
  lower_abdomen: { a: [0, 146, 85], b: [48, 146, 70], r: 70, cut: FRONT(5), arm: 0, zoom: 440, from: 'front' },
  back: { a: [0, 470, -70], b: [0, 200, -70], r: 112, cut: REAR(-18), arm: 0, zoom: 600, from: 'back' },
  shoulder: { a: [150, 530, -25], b: [180, 492, -26], r: 62, zoom: 380, from: 'front', pair: true },
  arm: { a: [188, 430, -26], b: [212, 322, -24], r: 56, arm: 1, zoom: 400, from: 'front', pair: true },
  elbow: { a: [226, 268, -24], b: [230, 240, -20], r: 52, arm: 1, zoom: 360, from: 'front', pair: true },
  hand: { a: [256, 10, 14], b: [274, -85, 56], r: 78, arm: 1, zoom: 340, from: 'front', pair: true },
  hip: { a: [120, 66, -18], b: [128, 34, -18], r: 74, cut: [0, 1, 0, -106], arm: 0, zoom: 440, from: 'hip', pair: true },
  thigh: { a: [104, -90, -5], b: [90, -285, -5], r: 100, zoom: 520, from: 'front', pair: true },
  knee: { a: [81, -396, -5], b: [80, -414, -8], r: 78, zoom: 380, from: 'front', pair: true },
  leg: { a: [76, -535, -25], b: [74, -700, -30], r: 72, zoom: 480, from: 'front', pair: true },
  foot: { a: [76, -850, -40], b: [98, -860, 85], r: 80, zoom: 360, from: 'high', pair: true },
};
/** The part an organ belongs to, for a tap on the organ itself at height y. Bones go by place. */
const belly = (y) => (y > 222 ? 'upper_abdomen' : 'lower_abdomen');
const ORGANS = { heart: 'chest', airway: (y) => (y > 560 ? 'throat' : 'chest'), lung: 'chest', nose_in: 'nose', mouth: (y) => (y > 640 ? 'mouth' : 'throat'), stomach: (y) => (y > 560 ? 'throat' : y > 385 ? 'chest' : 'upper_abdomen'), liver: 'upper_abdomen', gland: (y) => (y > 560 ? 'throat' : belly(y)), bowel: belly, kidney: (y) => (y > 170 ? 'back' : 'lower_abdomen'), brain: 'head' };
export const partOf = (organ, y) => (typeof ORGANS[organ] === 'function' ? ORGANS[organ](y) : ORGANS[organ]);
// Parts of the face are shown with the whole head around them.
const HEAD = [0, 728, 0];
const VIEW = { front: [0.18, 0.05, 1], nose: [0.72, 0.03, 1], low: [0.3, -0.1, 1], high: [0.45, 0.6, 1], back: [-0.2, 0.08, -1], side: [1, 0.05, 0.32], hip: [0.75, 0.05, 1] };

export const isPlace = (id) => Boolean(REGIONS[id]);
/** Where the part is, where to look from, and how close. No side given: both. */
export function place(id, side) {
  const r = REGIONS[id];
  if (!r) return null;
  const flip = ([x, y, z], on) => [on ? -x : x, y, z];
  const both = r.pair && !side, mid = r.a.map((v, i) => (v + r.b[i]) / 2);
  const look = ['eye', 'nose', 'mouth', 'ear', 'head'].includes(id) ? HEAD : r.pair && !both ? flip(mid, side === 'right') : [0, mid[1], mid[2] / 2];
  return { look, zoom: both && look !== HEAD ? Math.max(r.zoom, mid[0] * 2 + r.zoom * 0.7) : r.zoom, from: flip(VIEW[both && r.from !== 'high' ? 'front' : r.from], side === 'right') };
}
/** How far a point is outside a part, in millimetres; below 0 is inside. The picture works this out the same way (anatomy.js). */
export function apart(id, [x, y, z], arm = 0) {
  const { a, b, r, cut, arm: on } = REGIONS[id], p = [Math.abs(x), y, z];
  const ab = b.map((v, i) => v - a[i]), ap = p.map((v, i) => v - a[i]), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const k = Math.min(1, Math.max(0, dot(ap, ab) / dot(ab, ab)));
  let d = Math.hypot(...ap.map((v, i) => v - ab[i] * k)) - r;
  if (cut) d = Math.max(d, dot(p, cut) + cut[3]);
  if (on !== undefined) d = Math.max(d, (on ? 0.5 - arm : arm - 0.5) * 60);
  return d;
}
/** The part at a point of the skin: the smallest one around it, or else the nearest. */
export function partAt(point, facing = 0, arm = 0) {
  let best = null, least = Infinity;
  for (const [id, r] of Object.entries(REGIONS)) {
    if (id === 'back' ? facing > 0.2 : facing < -0.2 && ['chest', 'upper_abdomen', 'lower_abdomen', 'throat'].includes(id)) continue;
    const d = apart(id, point, arm), score = d < 0 ? r.r - 1000 : d;
    if (score < least) { least = score; best = id; }
  }
  return { id: best, side: REGIONS[best].pair ? (point[0] > 0 ? 'left' : 'right') : '' };
}
// The larger parts on the flat picture (img/flat.webp), in percent from its left and top. The list has the rest.
export const FLAT = {"head":[49.9,7.4],"chest":[49.4,25.2],"upper_abdomen":[49.3,33.7],"lower_abdomen":[49.3,41.9],"shoulder|left":[67.8,22.4],"shoulder|right":[33.2,22.6],"arm|left":[71.5,29.6],"arm|right":[29.6,29.8],"elbow|left":[74.4,36.1],"elbow|right":[26.7,36.2],"hand|left":[77.7,51.8],"hand|right":[21.6,51.7],"hip|left":[63.3,47],"hip|right":[37.4,47],"thigh|left":[60.3,59.7],"thigh|right":[39.9,59.6],"knee|left":[58.6,71.2],"knee|right":[41.7,71],"leg|left":[58.3,82.3],"leg|right":[42.7,82.1],"foot|left":[58.8,95.3],"foot|right":[40.5,95]};
