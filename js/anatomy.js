// The 3D body. One drawing surface is made once and moved to whichever page needs it.
// Shapes: BodyParts3D, (c) The Database Center for Life Science, CC Attribution 4.0 International.
import * as T from './vendor/three.js';
import { REGIONS, partAt, partOf, place } from './regions.js';

// Quiet teaching colours. The outside is a pearl figure, not a portrait: no eye colour, no skin tone.
const COLOURS = { skin: '#f1ede6', shorts: '#a3c9c7', nose_in: '#d99a90', brain: '#e3a8a3', gland: '#e0bd78', mouth: '#d3938b', airway: '#6fb4c4', lung: '#c98f97', heart: '#c25f5c', liver: '#a9655a', stomach: '#dd9f86', bowel: '#e6bb9c', kidney: '#a9605b', bone: '#efe8d8' };
/** What each choice under "Look inside" shows. The source has no muscles, spleen or lung surface, so none is offered. */
export const LAYERS = { bone: ['bone'], airway: ['airway', 'lung', 'nose_in'], food: ['mouth', 'stomach', 'liver', 'gland', 'bowel'], heart: ['heart'], brain: ['brain'], kidney: ['kidney'] };
const CALM = matchMedia('(prefers-reduced-motion: reduce)');
let body; // made on first use

async function shapes() {
  const file = await fetch(new URL('../img/body.dat', import.meta.url));
  if (!file.ok) throw new Error('no body');
  const data = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const size = new DataView(data).getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
  let at = 4 + size;
  return info.layers.map(({ name, points, triangles, bytes, lean }) => {
    const raw = new Int16Array(data.slice(at, at += points * 6));
    const steps = new Int32Array(data.slice(at, at += triangles * 12));
    const xyz = new Float32Array(points * 3), corner = new Uint32Array(triangles * 3);
    for (let k = 0; k < 3; k++) for (let i = 0, v = 0; i < points; i++) { v = (v + raw[k * points + i]) << 16 >> 16; xyz[i * 3 + [0, 2, 1][k]] = v * info.mm * (k === 1 ? -1 : 1); }
    for (let i = 0, v = 0; i < corner.length; i++) corner[i] = v += steps[i];
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.BufferAttribute(xyz, 3));
    shape.setIndex(new T.BufferAttribute(corner, 1));
    shape.computeVertexNormals();
    // worked out beforehand for every point: how open to the light it is, whether it is on an arm, how much it moves with the breath
    const baked = new Uint8Array(points * 4), read = (Kind) => new Kind(data, (at += points) - points, points);
    bytes.forEach((_, k) => read(Uint8Array).forEach((v, i) => { baked[i * 4 + k] = v; }));
    shape.setAttribute('baked', new T.BufferAttribute(baked, 4, true));
    if (lean) { // the fine curves of the full-size surface, kept as a small correction
      const n = shape.attributes.normal;
      for (const [k, sign] of [[0, 1], [2, -1], [1, 1]]) read(Int8Array).forEach((v, i) => { n.array[i * 3 + k] += sign * v / 127 * lean; });
      shape.normalizeNormals();
    }
    at += -at & 3;
    return { name, shape };
  });
}

/** A small photo studio for the light and the soft reflections: a pale room with three large lamps. */
function studio(gl) {
  const room = new T.Scene(), add = (shape, colour, power, ...at) => { const m = new T.Mesh(shape, new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(power), side: T.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); room.add(m); };
  room.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float h; void main() { gl_FragColor = vec4(mix(vec3(.30, .40, .41), vec3(.80, .84, .85), smoothstep(-.7, .9, h)), 1.); }' })));
  add(new T.PlaneGeometry(9, 12), '#fffaf4', 3.4, -9, 8, 10); add(new T.PlaneGeometry(4, 14), '#dff5f1', 2.6, 13, 3, 3); add(new T.PlaneGeometry(14, 5), '#ffffff', 2.2, 0, 13, -6); add(new T.PlaneGeometry(4, 12), '#eafaf7', 2, -10, 2, -11);
  const maker = new T.PMREMGenerator(gl), map = maker.fromScene(room, 0.035).texture;
  maker.dispose(); room.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });
  return map;
}
// The same sum as apart() in regions.js: how far this spot is outside the marked part.
const MARKED = `
  uniform vec3 partA; uniform vec3 partB; uniform float partR; uniform vec4 partCut; uniform float partArm; uniform float partSide;
  float outside(vec3 at, float arm) {
    vec3 p = vec3(abs(at.x), at.yz), ab = partB - partA, ap = p - partA;
    float d = length(ap - ab * clamp(dot(ap, ab) / dot(ab, ab), 0., 1.)) - partR;
    d = max(d, dot(p, partCut.xyz) + partCut.w);
    if (partArm > -.5) d = max(d, (partArm > .5 ? .5 - arm : arm - .5) * 60.);
    return partSide == 0. ? d : max(d, -partSide * at.x);
  }`;

class Body {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.gl = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.sharp = Math.min(devicePixelRatio, 2); this.gl.setPixelRatio(this.sharp);
    this.gl.toneMapping = T.NeutralToneMapping;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; body = null; this.host?.dispatchEvent(new Event('bodylost')); });
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(22, 1, 40, 9000);
    this.sky = new T.HemisphereLight('#ffffff', '#9fc0c0', 0); this.scene.add(this.sky);
    const lamp = (colour, power, ...at) => { const l = new T.DirectionalLight(colour, power); l.position.set(...at); this.camera.add(l); };
    lamp('#fffaf3', 1.7, -800, 900, 520); lamp('#cdeeea', 0.5, 900, 100, -350); // they follow the eye, so every side is modelled the same way
    const phone = navigator.deviceMemory && navigator.deviceMemory <= 2;
    this.quality(new URLSearchParams(location.search).has('simple') || phone ? 'simple' : 'full'); // ?simple: for trying out what a small phone gets
    this.scene.add(this.camera);
    this.floor = new T.Mesh(new T.CircleGeometry(420, 48), new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 p; void main() { p = position.xy / 420.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 p; void main() { float r = length(p * vec2(1., 1.5)); gl_FragColor = vec4(.05, .26, .26, .26 * pow(max(0., 1. - r), 2.)); }' }));
    this.floor.rotation.x = -Math.PI / 2; this.floor.position.y = -896; this.scene.add(this.floor);
    this.hands = new T.OrbitControls(this.camera, this.canvas);
    Object.assign(this.hands, { enablePan: false, enableDamping: true, dampingFactor: 0.09, minDistance: 520, maxDistance: 5200, minPolarAngle: 0.75, maxPolarAngle: 1.95, rotateSpeed: 0.75 });
    this.hands.addEventListener('start', () => { this.flight = null; this.moving = true; this.awake(); });
    this.hands.addEventListener('end', () => { this.moving = false; });
    this.hands.addEventListener('change', () => { this.stale = true; });
    // shared by every surface: the marked part, how see-through the outside is, how strong the mark is, and the breath
    this.u = { partA: { value: [0, 9e3, 0] }, partB: { value: [0, 9e3, 1] }, partR: { value: 1 }, partCut: { value: [0, 0, 0, -9e3] }, partArm: { value: -1 }, partSide: { value: 0 },
      inside: { value: 0 }, mark: { value: 0 }, breath: { value: 0 }, beat: { value: 0 }, core: { value: [0, 0, 0] }, faint: { value: 0 }, tone: { value: new T.Color('#0b9e8a') } };
    this.lit = {}; // which organ was picked
    this.want = { inside: 0, mark: 0, faint: 0 };
    this.layers = {}; this.layer = ''; this.slow = 0;
    let down;
    this.canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    this.canvas.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8) this.tap(e); down = null; });
    this.watch = new ResizeObserver(() => this.fit());
    this.tick = this.tick.bind(this);
  }

  /** Breathe for a while after someone looks or touches, then rest to save the battery. */
  awake() { this.until = performance.now() + 24000; this.stale = true; }

  /** 'full': studio light and a sharp picture. 'simple': plain lamps, for a phone that cannot keep up. */
  quality(kind) {
    this.kind = kind; const full = kind === 'full';
    this.scene.environment = full ? (this.studio ||= studio(this.gl)) : null; this.scene.environmentIntensity = 0.66; this.sky.intensity = full ? 0 : 1.7;
    if (!full) this.sharp = Math.min(this.sharp, 1.25);
    this.gl.setPixelRatio(this.sharp); this.stale = true;
  }

  paint(name) {
    const skin = name === 'skin', cloth = name === 'shorts', bone = name === 'bone';
    const rough = { skin: 0.44, shorts: 0.78, bone: 0.62, brain: 0.46, bowel: 0.42 }[name] || 0.4;
    const m = new T.MeshStandardMaterial({ color: COLOURS[name], roughness: rough, metalness: 0, transparent: skin || cloth || bone, side: skin || cloth ? T.FrontSide : T.DoubleSide });
    m.customProgramCacheKey = () => (skin || cloth || bone || name === 'heart' ? name : 'organ');
    const lit = this.lit[name] = { value: 0 };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, { lit });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 baked; varying vec4 vBaked; varying vec3 vAt; uniform float breath; uniform float beat; uniform vec3 core;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAt = position; vBaked = baked;
        ${skin ? 'transformed += vec3(0., 1.6, 5.) * breath * baked.z;' : name === 'heart' ? 'transformed = core + (transformed - core) * (1. - .045 * beat);' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vBaked; varying vec3 vAt; uniform float inside; uniform float mark; uniform float faint; uniform float lit; uniform vec3 tone;${MARKED}`)
        .replace('#include <opaque_fragment>', `
        float away = outside(vAt, vBaked.y), px = max(fwidth(away), .05);
        float spot = (1. - smoothstep(-px, px, away)) * mark;
        float ring = (1. - smoothstep(px * .7, px * 1.9, abs(away + px))) * mark;
        float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.6);
        outgoingLight *= mix(vec3(.40, .45, .49), vec3(1.), pow(vBaked.x, ${skin || cloth ? '1.1' : '.8'}));
        vec3 plain = outgoingLight; float light = dot(plain, vec3(.3, .5, .2));
        ${skin || cloth ? `
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(.80, .95, .95) + vec3(.0, .03, .03), rim * .5);
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(.42, .90, .82) + tone * .05, spot * .88);${cloth ? `
        outgoingLight *= 1. - .16 * smoothstep(1.4, .3, abs(vAt.y - 97.)) - .16 * smoothstep(1.2, .3, abs(vAt.y + 123.));` : ''}
        outgoingLight = mix(outgoingLight, tone * .72, ring * .85);
        vec3 glass = mix(vec3(.72, .87, .88), vec3(.20, .50, .54), rim) + max(vec3(0.), plain - .82) * .9;
        glass = mix(glass, tone, max(spot * .55, ring));
        outgoingLight = mix(outgoingLight, glass, inside);
        diffuseColor.a = mix(1., clamp(${cloth ? '.05 + .32' : '.07 + .62'} * rim + .13 * spot + .6 * ring, 0., 1.), inside);`
    : `if (inside < .02) discard;
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(.72, .88, .92), rim * .8);
        ${bone ? `outgoingLight = mix(outgoingLight, tone * (.2 + 1.1 * light), spot * .62 * (1. - faint));
        diffuseColor.a = mix(1., .13 + .20 * rim, faint);` : `outgoingLight = mix(outgoingLight, outgoingLight * 1.10 + tone * (.05 + .75 * rim), lit);`}`}
        #include <opaque_fragment>`);
    };
    return m;
  }

  async load() {
    // see-through surfaces first draw only their depth, so just the nearest wall shows and not every wall behind it
    const depth = { skin: 3.9, shorts: 3.9, bone: 1.9 }; this.walls = {};
    for (const { name, shape } of await shapes()) {
      const mesh = new T.Mesh(shape, this.paint(name));
      mesh.renderOrder = { skin: 4, shorts: 4, bone: 2 }[name] || 1;
      this.layers[name] = mesh; this.scene.add(mesh);
      if (depth[name]) {
        const wall = this.walls[name] = new T.Mesh(shape, new T.ShaderMaterial({ transparent: true, colorWrite: false, uniforms: this.u, side: name === 'bone' ? T.DoubleSide : T.FrontSide,
          vertexShader: `attribute vec4 baked; uniform float breath; void main() { vec3 p = position${name === 'skin' ? ' + vec3(0., 1.6, 5.) * breath * baked.z' : ''}; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); gl_Position.z += .00002 * gl_Position.w; }`, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' }));
        wall.renderOrder = depth[name]; this.scene.add(wall);
      }
    }
    const box = new T.Box3().setFromBufferAttribute(this.layers.heart.geometry.attributes.position); this.u.core.value = box.getCenter(new T.Vector3()).toArray();
    this.layers.skin.geometry.computeBoundingSphere();
    this.aim(null, '', true);
    return this;
  }

  /** Put the body on a page. peek: a small preview that can be turned sideways while the page still scrolls. */
  mount(host, { peek = false, still = false, onpick, layer = '' } = {}) {
    this.host = host; this.onpick = onpick; this.still = still;
    host.prepend(this.canvas);
    this.hands.enabled = !still; this.hands.enableZoom = !peek;
    this.canvas.style.touchAction = still ? 'auto' : peek ? 'pan-y' : 'none';
    this.canvas.style.pointerEvents = still ? 'none' : '';
    this.gl.toneMappingExposure = document.documentElement.dataset.theme === 'dark' ? 0.84 : 1; // a bright figure glares on a dark page
    this.show(layer, true);
    this.watch.disconnect(); this.watch.observe(host);
    this.aim(null, '', true);
    this.fit(); this.awake();
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(this.tick); }
  }

  fit() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (!this.aimed) this.aim(null, this.turned, true); else if (this.last - this.aimedAt > 1500 && !this.flight) this.stale = true;
    this.stale = true;
  }

  /** How far away to stand so that `tall` by `wide` millimetres fit. */
  distance(tall, wide = tall) { const t = Math.tan(this.camera.fov * Math.PI / 360); return Math.max(tall / 2 / t, wide / 2 / t / this.camera.aspect); }

  /** Fly to a part and mark it. No part: the whole body, from the 'back', 'left', 'right' or front. */
  aim(id, side = '', now = false) {
    const p = id && place(id, side);
    this.aimed = p ? id : null; this.turned = p ? '' : side; this.aimedAt = performance.now();
    let look = [0, -6, 0], from = { back: [-0.1, 0.03, -1], left: [1, 0.03, 0.05], right: [-1, 0.03, 0.05] }[side] || [0.16, 0.03, 1], far = this.distance(1880, 780);
    if (p) { ({ look, from } = p); far = this.distance(p.zoom * 1.1, p.zoom); }
    this.next = p ? [id, side] : null; // the mark fades out before it moves
    this.want.mark = p && this.next.join() === this.marked ? 1 : 0;
    if (now || this.u.mark.value < 0.05) this.put();
    this.picked = ''; // a tap on an organ sets it again
    const target = new T.Vector3(...look), eye = new T.Vector3(...from).normalize().multiplyScalar(far).add(target);
    if (now || CALM.matches) { this.hands.target.copy(target); this.camera.position.copy(eye); this.flight = null; this.hands.update(); } else {
      this.flight = { t: 0, from: this.camera.position.clone().sub(this.hands.target), look: this.hands.target.clone(), to: eye.sub(target), end: target };
    }
    this.awake();
  }

  put() {
    if (this.next) {
      const r = REGIONS[this.next[0]], u = this.u, side = this.next[1];
      u.partA.value = r.a; u.partB.value = r.b; u.partR.value = r.r; u.partCut.value = r.cut || [0, 0, 0, -9e3]; u.partArm.value = r.arm ?? -1; u.partSide.value = side ? (side === 'right' ? -1 : 1) : 0;
      this.marked = this.next.join();
    }
    this.want.mark = this.next ? 1 : 0;
  }

  /** '' is the outside; 'all' or a name from LAYERS looks inside. */
  show(layer, now) {
    this.layer = layer; this.want.inside = layer ? 1 : 0; this.want.faint = layer && layer !== 'bone' ? 1 : 0;
    if (now) for (const k of ['inside', 'faint']) this.u[k].value = this.want[k];
    if (layer) this.seen = layer; if (!LAYERS[layer]?.includes(this.picked)) this.picked = ''; this.awake();
  }
  closer(k) {
    const arm = this.camera.position.clone().sub(this.hands.target);
    const len = Math.min(this.hands.maxDistance, Math.max(this.hands.minDistance, arm.length() * k));
    this.flight = { t: 0.3, from: arm, look: this.hands.target.clone(), to: arm.clone().setLength(len), end: this.hands.target.clone() }; this.awake();
  }

  tap(e) {
    if (!this.onpick || this.still) return;
    const b = this.canvas.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.camera);
    const organs = this.layer ? (LAYERS[this.layer] || Object.values(LAYERS).flat()).map((n) => this.layers[n]) : [], outer = [this.layers.skin, this.layers.shorts];
    const inner = organs.length && ray.intersectObjects(organs)[0], hit = inner || ray.intersectObjects(outer)[0];
    if (!hit) return;
    const name = Object.keys(this.layers).find((n) => this.layers[n] === hit.object), organ = inner && partOf(name, hit.point.y);
    const at = partAt(hit.point.toArray(), inner ? 0 : hit.face.normal.z, hit.object.geometry.attributes.baked.getY(hit.face.a));
    this.onpick(...(organ ? [organ, ''] : [at.id, at.side]));
    this.picked = inner && name !== 'bone' ? name : ''; this.awake();
  }

  tick(now) {
    if (!this.host?.isConnected || this.lost) { this.running = false; return; } // the page went away
    requestAnimationFrame(this.tick);
    if (document.hidden) return;
    const gone = now - this.last, busy = this.flight || this.moving || this.stale;
    if (!busy && gone < 30) return; // breathing alone needs no more than 30 pictures a second
    const dt = Math.min(0.1, gone / 1000); this.last = now;
    if (busy && this.drew) { // a slow phone gets a softer picture instead of a jerky one
      this.slow = Math.max(0, this.slow + (gone > 45 ? 1 : -0.5));
      if (this.slow > 14 && this.sharp > 0.8) { this.sharp = Math.max(0.75, this.sharp * 0.7); this.slow = 0; this.quality(this.sharp < 1 ? 'simple' : this.kind); this.fit(); }
    }
    this.drew = false;
    if (this.flight) { // turn around the body rather than through it
      const f = this.flight; f.t = Math.min(1, f.t + dt / 0.9);
      const k = f.t ** 3 * (f.t * (f.t * 6 - 15) + 10), pol = (v) => [v.length(), Math.atan2(v.x, v.z), Math.acos(v.y / v.length())];
      const [a, b] = [pol(f.from), pol(f.to)], mix = (x, y) => x + (y - x) * k;
      let turn = b[1] - a[1]; turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
      const [len, yaw, tilt] = [Math.exp(mix(Math.log(a[0]), Math.log(b[0]))), a[1] + turn * k, mix(a[2], b[2])];
      this.hands.target.lerpVectors(f.look, f.end, k);
      this.camera.position.set(Math.sin(tilt) * Math.sin(yaw), Math.cos(tilt), Math.sin(tilt) * Math.cos(yaw)).multiplyScalar(len).add(this.hands.target);
      if (f.t === 1) this.flight = null;
      this.stale = true;
    }
    for (const k of ['inside', 'mark', 'faint']) {
      const gap = this.want[k] - this.u[k].value;
      if (Math.abs(gap) > 0.004) { this.u[k].value += gap * Math.min(1, dt * 7); this.stale = true; } else this.u[k].value = this.want[k];
    }
    if (this.next && !this.want.mark && this.u.mark.value < 0.05) { this.put(); this.stale = true; }
    for (const [name, l] of Object.entries(this.lit)) { const gap = (name === this.picked ? 1 : 0) - l.value; if (gap) { l.value = Math.abs(gap) < 0.01 ? l.value + gap : l.value + gap * Math.min(1, dt * 7); this.stale = true; } }
    const rest = Math.min(1, Math.max(0, (this.until - now) / 3000)); // settles instead of stopping short
    if (!CALM.matches && rest > 0 && !this.still) {
      const s = now / 1000, pulse = (s * 1.05) % 1;
      this.u.breath.value = rest * (0.5 - 0.5 * Math.cos(s * 1.5)); 
      this.u.beat.value = this.layer === 'heart' || this.layer === 'all' ? rest * (Math.exp(-(((pulse - 0.15) / 0.07) ** 2)) + 0.5 * Math.exp(-(((pulse - 0.42) / 0.08) ** 2))) : 0;
      this.stale = true;
    }
    this.hands.enableDamping = !this.flight; // a leftover swing must not fight the flight
    this.hands.update();
    if (!this.stale) return; // nothing moved: save the battery
    this.stale = false; this.drew = true;
    const plain = this.u.inside.value < 0.02, shown = this.seen === 'all' || !this.seen ? Object.values(LAYERS).flat() : [...LAYERS[this.seen], 'bone'];
    for (const [name, mesh] of Object.entries(this.layers)) if (!['skin', 'shorts'].includes(name)) mesh.visible = !plain && shown.includes(name);
    const ghost = this.u.faint.value > 0.02;
    for (const name of ['skin', 'shorts']) { this.layers[name].material.depthWrite = plain; this.walls[name].visible = !plain; }
    this.layers.bone.material.depthWrite = !ghost; this.walls.bone.visible = ghost && this.layers.bone.visible;
    const far = this.camera.position.distanceTo(this.hands.target); // a tight range keeps close surfaces apart
    this.camera.near = Math.max(30, far - 1100); this.camera.far = far + 1500; this.camera.updateProjectionMatrix();
    this.gl.render(this.scene, this.camera);
  }
}

/** The one 3D body. Rejects when this phone cannot draw it. */
export const getBody = () => (body ||= new Body().load().catch((e) => { body = null; throw e; }));
