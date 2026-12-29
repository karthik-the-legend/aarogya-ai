// The 3D body with its controls, for any page. Everything it does can also be done from a
// plain, searchable list, and a flat picture takes over when a phone cannot draw 3D.
import { h, icon } from './dom.js';
import { FLAT, REGIONS } from './regions.js';
import { sheet, t } from './ui.js';

export const partName = (id, side) => (id ? `${t(`r.${id}`)}${side ? ` (${t(side)})` : ''}` : t('r.whole_body'));
const LAYERS = [['', 'l.skin', 'person-standing'], ['bone', 'l.bone', 'bone'], ['airway', 'l.airway', 'wind'], ['food', 'l.food', 'utensils-crossed'], ['heart', 'l.heart', 'heart-pulse'], ['brain', 'l.brain', 'brain'], ['kidney', 'l.kidney', 'bean']];
const FACES = [['', 'b.view.front'], ['back', 'b.view.back'], ['left', 'b.view.left'], ['right', 'b.view.right']];

/** The flat picture: the same places, as buttons. */
function flat(now, onpick) {
  return h('div', { class: 'flat' }, h('div', {}, h('img', { src: new URL('../img/flat.webp', import.meta.url).href, alt: t('b.title') }), onpick && Object.entries(FLAT).map(([key, [x, y]]) => {
    const [id, side = ''] = key.split('|');
    return h('button', { type: 'button', style: `left:${x}%;top:${y}%`, 'aria-label': partName(id, side), 'aria-pressed': String(now[0] === id && (!now[1] || now[1] === side)), onclick: () => onpick(id, side) });
  })));
}

/** peek: a small preview that turns sideways while the page still scrolls. still: a picture that only moves by itself. */
export function bodyView({ part = '', side = '', onpick, peek = false, still = false, layer = '', tag = true } = {}) {
  let body, now = [part, side], within = layer, face = '', broken = false;
  const label = h('p', { class: 'tag', role: 'status' });
  const wait = h('p', { class: 'load' }, h('img', { src: new URL('../img/flat.webp', import.meta.url).href, alt: '' }), h('span', {}, h('i', { class: 'spin' }), t('b.load')));
  const host = h('div', { class: `body3d${still ? ' still' : ''}${peek ? ' peek' : ''}` }, wait, tag && label);
  const tool = (name, key, onclick) => h('button', { class: 'round pale', type: 'button', 'aria-label': t(key), title: t(key), onclick }, icon(name));
  const press = (row, i) => row.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  // on a phone the choices are below the body: bring it back into view, so the change is seen
  const seen = () => { const at = host.getBoundingClientRect(); if (at.top < 0) host.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const faces = h('div', { class: 'seg', role: 'group', 'aria-label': t('b.title') }, FACES.map(([id, key], i) => h('button', { type: 'button', onclick: () => { face = id; now = ['', '']; body?.aim(null, id); press(faces, i); name(); seen(); } }, t(key))));
  const layers = h('div', { class: 'seg layers', role: 'group', 'aria-label': t('b.layers') }, LAYERS.map(([id, key, pic], i) => h('button', { type: 'button', onclick: () => { within = id; body?.show(id); press(layers, i); seen(); } }, icon(pic), t(key))));
  const full = tool('maximize', 'b.full', () => stretch(!view.classList.contains('full')));
  const esc = (e) => { if (e.key === 'Escape') stretch(false); };
  addEventListener('hashchange', () => document.removeEventListener('keydown', esc), { once: true });
  function stretch(on) {
    view.classList.toggle('full', on); document.documentElement.classList.toggle('locked', on);
    full.replaceChildren(icon(on ? 'minimize' : 'maximize')); full.setAttribute('aria-label', t(on ? 'b.small' : 'b.full')); full.title = t(on ? 'b.small' : 'b.full');
    document[on ? 'addEventListener' : 'removeEventListener']('keydown', esc);
  }
  function name() {
    label.replaceChildren(...(now[0] ? [h('small', {}, t('b.picked')), partName(...now)] : [onpick && !peek ? t('b.hint') : '']));
    label.hidden = !now[0] && (!onpick || peek);
    body?.canvas.setAttribute('aria-label', now[0] ? partName(...now) : t('b.title'));
    if (broken) { host.querySelector('.flat')?.remove(); host.prepend(flat(now, onpick && pick)); }
  }
  const show = (id, s = '') => { now = [REGIONS[id] ? id : '', s]; face = ''; press(faces, now[0] ? -1 : 0); body?.aim(now[0] || null, s); name(); };
  const pick = (id, s) => { if (!peek) show(id, s); onpick(id, s); };
  const fail = () => { broken = true; body = null; wait.remove(); host.querySelector('canvas')?.remove(); view.classList.add('no3d'); name(); };
  press(faces, now[0] ? -1 : 0); press(layers, LAYERS.findIndex(([id]) => id === within));
  host.addEventListener('bodylost', fail);
  const view = h('div', { class: 'viewer' }, h('div', { class: 'frame' }, host, !still && !peek && h('div', { class: 'tools' }, full, tool('zoom-in', 'b.in', () => body?.closer(0.75)), tool('zoom-out', 'b.out', () => body?.closer(1.33)), tool('rotate-ccw', 'b.reset', () => { show(''); if (now[0] === '') face = ''; }))),
    !still && !peek && faces, !still && !peek && h('p', { class: 'cap' }, t('b.layers')), !still && !peek && layers);
  name();
  const net = navigator.connection; // on a data saver or a very slow network the small preview stays a picture; the full page still loads the 3D body
  if (peek && (net?.saveData || /2g/.test(net?.effectiveType))) host.addEventListener('click', () => onpick?.('', ''));
  else if (new URLSearchParams(location.search).has('no3d')) queueMicrotask(fail); // for trying out the flat picture
  else import('./anatomy.js').then((m) => m.getBody()).then((b) => {
    if (!host.isConnected || broken) return;
    wait.remove(); body = b;
    b.canvas.setAttribute('role', 'img'); b.canvas.setAttribute('aria-label', now[0] ? partName(...now) : t('b.title'));
    b.mount(host, { still, peek, layer: within, onpick: onpick && pick });
    if (now[0]) setTimeout(() => host.isConnected && body && now[0] && b.aim(now[0], now[1]), 350);
  }).catch(fail);
  view.show = show;
  view.look = (id, s) => body?.aim(id || null, s || '');
  return view;
}

/** The same choice from a list that can be searched. */
export function partList(part, side, onpick) {
  const all = [['', ''], ...Object.entries(REGIONS).flatMap(([id, r]) => (r.pair ? [[id, ''], [id, 'left'], [id, 'right']] : [[id, '']]))];
  const open = () => {
    const rows = all.map(([id, s]) => h('button', { class: 'ask-row', type: 'button', 'aria-pressed': String(id === part && s === side), onclick: () => { box.close(); onpick(id, s); } }, h('span', {}, partName(id, s)), id === part && s === side && icon('check')));
    const none = h('p', { class: 'note', hidden: true, role: 'status' }, t('search.none'));
    const box = sheet(t('b.list'), searchBox((q) => { let n = 0; rows.forEach((r) => { r.hidden = !r.textContent.toLowerCase().includes(q); n += !r.hidden; }); none.hidden = n > 0; }), none, h('div', { class: 'asks' }, rows));
  };
  return h('button', { class: 'chooser', type: 'button', onclick: open }, icon('person-standing'), h('span', {}, h('small', {}, t(part ? 'b.picked' : 'b.list')), h('b', {}, partName(part, side))), h('em', {}, t('b.change')), icon('chevron-down'));
}
export const searchBox = (onfind) => h('label', { class: 'search' }, icon('search'), h('span', { class: 'sr' }, t('search')), h('input', { type: 'search', placeholder: t('search'), autocomplete: 'off', oninput: (e) => onfind(e.target.value.trim().toLowerCase()) }));
