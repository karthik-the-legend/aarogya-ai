// The 3D body. One drawing surface is made once and moved to whichever page needs it.
// Shapes: BodyParts3D, (c) The Database Center for Life Science, CC Attribution 4.0 International.
import * as T from './vendor/three.js';
import { partAt, place } from './regions.js';

// Quiet teaching colours. The outside is a pearl figure, not a portrait: no eye colour, no skin tone.
const COLOURS = { nose_in: '#dfa9a2', brain: '#d9b3bd', eye: '#e6e2dc', iris: '#e6e2dc', shorts: '#a9c9c8', gland: '#dfc48f', mouth: '#dba59f', airway: '#74bfd2', heart: '#d47f7c', stomach: '#e2ab8c', bowel: '#e9c5a6', kidney: '#b77f7c', bone: '#efe9db' };
/** What each choice under "Look inside" shows. The file has no muscles, liver, spleen or lungs, so none is offered. */
export const LAYERS = { bone: ['bone'], airway: ['airway', 'nose_in'], food: ['mouth', 'stomach', 'gland', 'bowel'], heart: ['heart'], brain: ['brain'], kidney: ['kidney'] };
const CALM = matchMedia('(prefers-reduced-motion: reduce)');
let body; // made on first use

async function shapes() {
  const file = await fetch(new URL('../img/body.dat', import.meta.url));
  if (!file.ok) throw new Error('no body');
  const data = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const size = new DataView(data).getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
  let at = 4 + size;
  return info.layers.map(({ name, points, triangles }) => {
    const raw = new Int16Array(data.slice(at, at += points * 6));
    const steps = new Int32Array(data.slice(at, at += triangles * 12));
    const xyz = new Float32Array(points * 3), corner = new Uint32Array(triangles * 3);
    for (let k = 0; k < 3; k++) for (let i = 0, v = 0; i < points; i++) { v = (v + raw[k * points + i]) << 16 >> 16; xyz[i * 3 + [0, 2, 1][k]] = v * info.mm * (k === 1 ? -1 : 1); }
    for (let i = 0, v = 0; i < corner.length; i++) corner[i] = v += steps[i];
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.BufferAttribute(xyz, 3));
    shape.setIndex(new T.BufferAttribute(corner, 1));
    shape.computeVertexNormals();
    return { name, shape };
  });
}

class Body {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.gl = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.sharp = Math.min(devicePixelRatio, 2); this.gl.setPixelRatio(this.sharp);
    this.gl.toneMapping = T.NeutralToneMapping;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; body = null; this.host?.dispatchEvent(new Event('bodylost')); });
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(24, 1, 40, 9000);
    this.scene.add(new T.HemisphereLight('#ffffff', '#a9c8c8', 1.55));
    const lamp = (colour, power, ...at) => { const l = new T.DirectionalLight(colour, power); l.position.set(...at); this.camera.add(l); };
    lamp('#fffaf3', 1.9, -600, 800, 500); lamp('#d9f3ee', 0.9, 800, 200, 100); lamp('#ffffff', 0.7, 0, 500, -900);
    this.scene.add(this.camera);
    this.floor = new T.Mesh(new T.CircleGeometry(420, 48), new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 p; void main() { p = position.xy / 420.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 p; void main() { float r = length(p * vec2(1., 1.5)); gl_FragColor = vec4(.05, .26, .26, .26 * pow(max(0., 1. - r), 2.)); }' }));
    this.floor.rotation.x = -Math.PI / 2; this.floor.position.y = -896; this.scene.add(this.floor);
    this.hands = new T.OrbitControls(this.camera, this.canvas);
    Object.assign(this.hands, { enablePan: false, enableDamping: true, dampingFactor: 0.09, minDistance: 640, maxDistance: 5200, minPolarAngle: 0.75, maxPolarAngle: 1.95, rotateSpeed: 0.75 });
    this.hands.addEventListener('start', () => { this.flight = null; this.moving = true; this.awake(); });
    this.hands.addEventListener('end', () => { this.moving = false; });
    this.hands.addEventListener('change', () => { this.stale = true; });
    // shared by every surface: up to two marked places, how see-through the outside is, how strong the mark is, and the breath
    this.u = { spotA: { value: [0, 0, 0, 1] }, spotB: { value: [0, 9999, 0, 1] }, inside: { value: 0 }, mark: { value: 0 }, glow: { value: 0 }, breath: { value: 0 }, beat: { value: 0 }, core: { value: [0, 0, 0] }, faint: { value: 0 }, tone: { value: new T.Color('#00a98c') } };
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

  paint(name) {
    const skin = name === 'skin', cloth = name === 'shorts', bone = name === 'bone', eye = name === 'eye' || name === 'iris';
    const m = new T.MeshStandardMaterial({ color: skin ? '#e9e3db' : COLOURS[name], roughness: skin ? 0.58 : 0.5, metalness: 0, transparent: skin || cloth || bone || eye, side: skin || name === 'airway' ? T.FrontSide : T.DoubleSide });
    m.customProgramCacheKey = () => (skin || cloth || bone || name === 'heart' ? name : eye ? 'eye' : 'part');
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float breath; uniform float beat; uniform vec3 core;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAt = position;
        float ribs = smoothstep(250., 430., position.y) * (1. - smoothstep(500., 590., position.y)) * (1. - smoothstep(120., 172., abs(position.x)));
        transformed.z += breath * ribs * 6. * smoothstep(-70., 70., position.z); transformed.y += breath * ribs * 2.;
        ${name === 'heart' ? 'transformed = core + (transformed - core) * (1. - .05 * beat);' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vAt; uniform vec4 spotA; uniform vec4 spotB; uniform float inside; uniform float mark; uniform float glow; uniform float faint; uniform vec3 tone;
        float near(vec4 s) { return 1. - smoothstep(.35, 1.1, distance(vAt, s.xyz) / s.w); }`)
        .replace('#include <opaque_fragment>', `
        float spot = max(near(spotA), near(spotB)) * mark;
        float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.2);
        ${skin || eye || cloth ? `
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(.80, .93, .93) + vec3(.02, .09, .085), rim * .75);
        ${eye ? 'outgoingLight = vec3(.70, .69, .655);' : cloth ? 'outgoingLight = mix(outgoingLight, vec3(.55, .70, .69), .6);' : ''}
        outgoingLight *= 1. - .16 * mark * (1. - spot);
        outgoingLight = mix(outgoingLight, tone * (.5 + .8 * dot(outgoingLight, vec3(.33))), spot * (.80 + .1 * glow));
        outgoingLight = mix(outgoingLight, mix(vec3(.60, .82, .84), vec3(.16, .50, .53), rim), inside);
        diffuseColor.a = mix(1., ${skin ? '.05 + .5 * rim' : cloth ? '.03 + .1 * rim' : '0.'}, inside);`
    : `if (inside < .02) discard;
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(.86, .95, .97), rim);
        outgoingLight *= 1.12;
        ${bone ? 'diffuseColor.a = mix(1., .10 + .22 * rim, faint);' : ''}`}
        #include <opaque_fragment>`);
    };
    return m;
  }

  async load() {
    for (const { name, shape } of await shapes()) {
      const mesh = new T.Mesh(shape, this.paint(name));
      mesh.renderOrder = { skin: 4, shorts: 3, eye: 3, iris: 3, bone: 2 }[name] || 1;
      this.layers[name] = mesh; this.scene.add(mesh);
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
    let look = [0, -8, 0], from = { back: [-0.1, 0.03, -1], left: [1, 0.03, 0.05], right: [-1, 0.03, 0.05] }[side] || [0.16, 0.03, 1], far = this.distance(1880, 780);
    if (p) {
      [this.u.spotA.value, this.u.spotB.value] = [p.spots[0], p.spots[1] || [0, 9999, 0, 1]];
      ({ look, from } = p); far = this.distance(p.zoom, p.zoom);
    }
    this.want.mark = p ? 1 : 0;
    const target = new T.Vector3(...look), eye = new T.Vector3(...from).normalize().multiplyScalar(far).add(target);
    if (now || CALM.matches) { this.hands.target.copy(target); this.camera.position.copy(eye); this.flight = null; this.hands.update(); } else {
      this.flight = { t: 0, from: this.camera.position.clone().sub(this.hands.target), look: this.hands.target.clone(), to: eye.sub(target), end: target };
    }
    this.awake();
  }

  /** '' is the outside; 'all' or a name from LAYERS looks inside. */
  show(layer, now) {
    this.layer = layer; this.want.inside = layer ? 1 : 0; this.want.faint = layer && layer !== 'bone' ? 1 : 0;
    if (now) for (const k of ['inside', 'faint']) this.u[k].value = this.want[k];
    if (layer) this.seen = layer; this.awake();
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
    const hit = ray.intersectObject(this.layers.skin)[0];
    if (hit) { const { id, side } = partAt(hit.point.toArray(), hit.face.normal.z); this.onpick(id, side); }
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
      if (this.slow > 14 && this.sharp > 0.8) { this.sharp = Math.max(0.75, this.sharp * 0.7); this.slow = 0; this.gl.setPixelRatio(this.sharp); this.fit(); }
    }
    this.drew = false;
    if (this.flight) { // turn around the body rather than through it
      const f = this.flight; f.t = Math.min(1, f.t + dt / 0.7);
      const k = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (2 - 2 * f.t) ** 3 / 2, pol = (v) => [v.length(), Math.atan2(v.x, v.z), Math.acos(v.y / v.length())];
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
    const rest = Math.min(1, Math.max(0, (this.until - now) / 3000)); // settles instead of stopping short
    if (!CALM.matches && rest > 0 && !this.still) {
      const s = now / 1000, pulse = (s * 1.05) % 1;
      this.u.breath.value = rest * (0.5 - 0.5 * Math.cos(s * 1.5)); this.u.glow.value = 0.5 + 0.5 * Math.sin(s * 2);
      this.u.beat.value = this.layer === 'heart' || this.layer === 'all' ? rest * (Math.exp(-(((pulse - 0.15) / 0.07) ** 2)) + 0.5 * Math.exp(-(((pulse - 0.42) / 0.08) ** 2))) : 0;
      this.stale = true;
    }
    this.hands.update();
    if (!this.stale) return; // nothing moved: save the battery
    this.stale = false; this.drew = true;
    const plain = this.u.inside.value < 0.02, shown = this.seen === 'all' || !this.seen ? Object.values(LAYERS).flat() : [...LAYERS[this.seen], 'bone'];
    for (const [name, mesh] of Object.entries(this.layers)) if (!['skin', 'shorts', 'eye', 'iris'].includes(name)) mesh.visible = !plain && shown.includes(name);
    for (const name of ['skin', 'shorts', 'eye', 'iris']) this.layers[name].material.depthWrite = plain;
    this.layers.bone.material.depthWrite = this.u.faint.value < 0.02;
    const far = this.camera.position.distanceTo(this.hands.target); // a tight range keeps close surfaces apart
    this.camera.near = Math.max(30, far - 1100); this.camera.far = far + 1500; this.camera.updateProjectionMatrix();
    this.gl.render(this.scene, this.camera);
  }
}

/** The one 3D body. Rejects when this phone cannot draw it. */
export const getBody = () => (body ||= new Body().load().catch((e) => { body = null; throw e; }));
