// The 3D body. One drawing surface is made once and moved to whichever page needs it.
// Shapes: BodyParts3D, (c) The Database Center for Life Science, CC Attribution 4.0 International.
import * as T from './vendor/three.js';
import { partAt, place } from './regions.js';

const COLOURS = { nose_in: '#e9a6a0', brain: '#e3b2a8', eye: '#f6f6f4', iris: '#4a2f20', shorts: '#7fa9b6', gland: '#e2bd86', mouth: '#d98f8a', airway: '#8fc3da', heart: '#c9565a', stomach: '#d99a86', bowel: '#e0b09a', kidney: '#a9605a', bone: '#ece5d6' };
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
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.gl.toneMapping = T.NeutralToneMapping;
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(24, 1, 40, 9000);
    this.scene.add(new T.HemisphereLight('#ffffff', '#b9d3dd', 1.9));
    const lamp = (colour, power, ...at) => { const l = new T.DirectionalLight(colour, power); l.position.set(...at); this.camera.add(l); };
    lamp('#fff6ec', 2.1, -500, 700, 600); lamp('#cfeaf5', 1.2, 700, 100, -300);
    this.scene.add(this.camera);
    this.hands = new T.OrbitControls(this.camera, this.canvas);
    Object.assign(this.hands, { enablePan: false, enableDamping: true, dampingFactor: 0.12, minDistance: 330, maxDistance: 5200, minPolarAngle: 0.55, maxPolarAngle: 2.2, rotateSpeed: 0.8 });
    this.hands.addEventListener('start', () => { this.flight = null; this.spin = 0; });
    this.hands.addEventListener('change', () => { this.stale = true; });
    // shared by every surface: up to two marked places, how see-through the skin is, how strong the mark is
    this.u = { spotA: { value: [0, 0, 0, 1] }, spotB: { value: [0, 9999, 0, 1] }, inside: { value: 0 }, mark: { value: 0 }, beat: { value: 0 }, peel: { value: 0 }, tone: { value: new T.Color('#f0641e') } };
    this.want = { inside: 0, mark: 0 };
    this.layers = {};
    let down;
    this.canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    this.canvas.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8) this.tap(e); down = null; });
    this.watch = new ResizeObserver(() => this.fit());
    this.tick = this.tick.bind(this);
  }

  paint(name) {
    const skin = name === 'skin', cloth = name === 'shorts', bone = name === 'bone';
    const m = new T.MeshStandardMaterial({ color: skin ? '#d8a98c' : COLOURS[name], roughness: skin ? 0.62 : 0.55, metalness: 0, transparent: skin || cloth || bone, side: skin || name === 'airway' ? T.FrontSide : T.DoubleSide });
    m.customProgramCacheKey = () => (skin || cloth || bone || /eye|iris/.test(name) ? name : 'part');
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vAt; uniform vec4 spotA; uniform vec4 spotB; uniform float inside; uniform float mark; uniform float beat; uniform vec3 tone; uniform float peel;
        float near(vec4 s) { return 1. - smoothstep(.45, 1.05, distance(vAt, s.xyz) / s.w); }`)
        .replace('#include <opaque_fragment>', `
        float spot = max(near(spotA), near(spotB)) * mark;
        float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.6);
        ${skin ? `
        outgoingLight = mix(outgoingLight, mix(vec3(.62, .82, .90), vec3(.16, .43, .56), rim), inside);
        diffuseColor.a = mix(1., .10 + .75 * rim, inside);
        diffuseColor.a = mix(diffuseColor.a, min(diffuseColor.a, .26 + .5 * rim), spot);
        outgoingLight = mix(outgoingLight, tone, spot * (.42 + .16 * beat));`
    : cloth ? `diffuseColor.a = mix(1., .16 + .3 * rim, max(inside, spot * .7)); outgoingLight = mix(outgoingLight, tone, spot * .4);`
    : `${/eye|iris/.test(name) ? '' : 'if (max(inside, spot) < .02) discard;'} ${bone ? 'diffuseColor.a = mix(1., .16 + .3 * rim, spot * peel);' : ''}
          outgoingLight = mix(outgoingLight, outgoingLight * .35 + tone * .75, spot * (.62 + .2 * beat));`}
        #include <opaque_fragment>`);
    };
    return m;
  }

  async load() {
    for (const { name, shape } of await shapes()) {
      const mesh = new T.Mesh(shape, this.paint(name));
      mesh.renderOrder = { skin: 4, shorts: 3, bone: 2 }[name] || 1;
      this.layers[name] = mesh; this.scene.add(mesh);
    }
    this.layers.skin.geometry.computeBoundingSphere();
    this.aim(null, '', true);
    return this;
  }

  /** Put the body on a page. still: no touching, it turns slowly by itself. */
  mount(host, { still = false, onpick, inside = 0 } = {}) {
    this.host = host; this.onpick = onpick; this.still = still;
    host.prepend(this.canvas);
    this.canvas.style.touchAction = still ? 'auto' : 'none';
    this.canvas.style.pointerEvents = still ? 'none' : '';
    this.hands.enabled = !still;
    this.spin = still && !CALM.matches ? 1 : 0;
    this.want.inside = this.u.inside.value = inside;
    this.watch.disconnect(); this.watch.observe(host);
    this.aim(null, '', true);
    this.fit();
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

  /** Fly to a part and mark it. No part: the whole body, from the front or the 'back'. */
  aim(id, side = '', now = false) {
    const p = id && place(id, side);
    this.aimed = p ? id : null; this.turned = p ? '' : side; this.aimedAt = performance.now();
    let look = [0, -8, 0], from = side === 'back' ? [-0.12, 0.03, -1] : [0.2, 0.03, 1], far = this.distance(1800, 760);
    if (p) {
      [this.u.spotA.value, this.u.spotB.value] = [p.spots[0], p.spots[1] || [0, 9999, 0, 1]];
      ({ look, from } = p); far = this.distance(p.zoom, p.zoom);
      this.spin = 0;
      this.u.peel.value = id === 'head' || id === 'chest' ? 1 : 0; // see the brain, heart and airways behind the bone
    }
    this.want.mark = p ? 1 : 0;
    const target = new T.Vector3(...look), eye = new T.Vector3(...from).normalize().multiplyScalar(far).add(target);
    if (now || CALM.matches) { this.hands.target.copy(target); this.camera.position.copy(eye); this.flight = null; this.hands.update(); } else {
      this.flight = { t: 0, from: this.camera.position.clone().sub(this.hands.target), look: this.hands.target.clone(), to: eye.sub(target), end: target };
    }
    this.stale = true;
  }

  show(inside) { this.want.inside = inside; this.stale = true; }
  closer(k) {
    const arm = this.camera.position.clone().sub(this.hands.target);
    const len = Math.min(this.hands.maxDistance, Math.max(this.hands.minDistance, arm.length() * k));
    this.flight = { t: 0.3, from: arm, look: this.hands.target.clone(), to: arm.clone().setLength(len), end: this.hands.target.clone() };
  }

  tap(e) {
    if (!this.onpick || this.still) return;
    const b = this.canvas.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.camera);
    const hit = ray.intersectObject(this.layers.skin)[0];
    if (hit) { const { id, side } = partAt(hit.point.toArray(), hit.face.normal.z); this.onpick(id, side); }
  }

  tick(now) {
    if (!this.host?.isConnected) { this.running = false; return; } // the page went away
    requestAnimationFrame(this.tick);
    if (document.hidden) return;
    const dt = Math.min(0.3, (now - this.last) / 1000); this.last = now;
    if (this.flight) { // turn around the body rather than through it
      const f = this.flight; f.t = Math.min(1, f.t + dt / 1.1);
      const k = f.t * f.t * (3 - 2 * f.t), pol = (v) => [v.length(), Math.atan2(v.x, v.z), Math.acos(v.y / v.length())];
      const [a, b] = [pol(f.from), pol(f.to)], mix = (x, y) => x + (y - x) * k;
      let turn = b[1] - a[1]; turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
      const [len, yaw, tilt] = [Math.exp(mix(Math.log(a[0]), Math.log(b[0]))), a[1] + turn * k, mix(a[2], b[2])];
      this.hands.target.lerpVectors(f.look, f.end, k);
      this.camera.position.set(Math.sin(tilt) * Math.sin(yaw), Math.cos(tilt), Math.sin(tilt) * Math.cos(yaw)).multiplyScalar(len).add(this.hands.target);
      if (f.t === 1) this.flight = null;
      this.stale = true;
    }
    if (this.spin) { const arm = this.camera.position.clone().sub(this.hands.target), a = Math.sin(now / 5200) * 0.62, len = Math.hypot(arm.x, arm.z); this.camera.position.set(this.hands.target.x + Math.sin(a) * len, this.camera.position.y, this.hands.target.z + Math.cos(a) * len); this.stale = true; }
    for (const k of ['inside', 'mark']) {
      const gap = this.want[k] - this.u[k].value;
      if (Math.abs(gap) > 0.004) { this.u[k].value += gap * Math.min(1, dt * 5); this.stale = true; } else this.u[k].value = this.want[k];
    }
    if (this.u.mark.value > 0.1 && !CALM.matches && now - this.aimedAt < 6000) { this.u.beat.value = 0.5 + 0.5 * Math.sin(now / 420); this.stale = true; }
    this.hands.update();
    if (!this.stale) return; // nothing moved: save the battery
    this.stale = false;
    const whole = this.u.inside.value < 0.02, plain = whole && this.u.mark.value < 0.02;
    for (const [name, mesh] of Object.entries(this.layers)) if (!['skin', 'shorts', 'eye', 'iris'].includes(name)) mesh.visible = !plain;
    this.layers.skin.material.depthWrite = this.layers.shorts.material.depthWrite = plain;
    this.layers.bone.material.depthWrite = !(this.u.peel.value && this.u.mark.value > 0.02);
    const far = this.camera.position.distanceTo(this.hands.target); // a tight range keeps close surfaces apart
    this.camera.near = Math.max(30, far - 1100); this.camera.far = far + 1500; this.camera.updateProjectionMatrix();
    this.gl.render(this.scene, this.camera);
  }
}

/** The one 3D body. Rejects when this phone cannot draw it. */
export const getBody = () => (body ||= new Body().load().catch((e) => { body = null; throw e; }));
