// The 3D body with its buttons, for any page. Works without 3D too: the list below it always does the same.
import { h, icon } from './dom.js';
import { REGIONS } from './regions.js';
import { t } from './ui.js';

export const partName = (id, side) => (id ? `${t(`r.${id}`)}${side ? ` (${t(side)})` : ''}` : t('r.whole_body'));

export function bodyView({ part = '', side = '', onpick, still = false, inside = 0, tag = true } = {}) {
  let body, now = [part, side], within = inside, back = false;
  const label = h('p', { class: 'tag', role: 'status' });
  const wait = h('p', { class: 'load' }, h('i', { class: 'spin' }), t('b.load'));
  const host = h('div', { class: `body3d${still ? ' still' : ''}` }, wait, tag && label);
  const tool = (name, key, onclick) => h('button', { class: 'round pale', type: 'button', 'aria-label': t(key), title: t(key), onclick }, icon(name));
  const depth = h('button', { class: 'pill', type: 'button', onclick: () => { within = within ? 0 : 1; body?.show(within); name(); } });
  const turn = h('button', { class: 'pill', type: 'button', onclick: () => { back = !back; body?.aim(null, back ? 'back' : ''); name(); } });
  function name() {
    depth.replaceChildren(icon('layers'), t(within ? 'b.skin' : 'b.inside'));
    turn.replaceChildren(icon('rotate-ccw'), t(back ? 'b.front' : 'b.back'));
    label.replaceChildren(...(now[0] ? [h('small', {}, t('b.picked')), partName(...now)] : [onpick ? t('b.hint') : '']));
    label.hidden = !now[0] && !onpick;
  }
  const show = (id, s = '') => { now = [REGIONS[id] ? id : '', s]; back = false; body?.aim(now[0] || null, s); name(); };
  name();
  import('./anatomy.js').then((m) => m.getBody()).then((b) => {
    if (!host.isConnected) return;
    wait.remove(); body = b;
    b.canvas.setAttribute('role', 'img'); b.canvas.setAttribute('aria-label', now[0] ? partName(...now) : t('b.title'));
    b.mount(host, { still, inside: within, onpick: onpick && ((id, s) => { show(id, s); onpick(id, s); }) });
    if (now[0]) setTimeout(() => host.isConnected && b.aim(now[0], now[1]), 500);
  }).catch(() => { wait.replaceChildren(t('b.fail')); });
  const view = h('div', { class: 'viewer' }, host, !still && h('div', { class: 'tools' }, turn, depth,
    h('span', {}, tool('zoom-in', 'b.in', () => body?.closer(0.72)), tool('zoom-out', 'b.out', () => body?.closer(1.35)), tool('scan', 'b.all', () => { back = false; body?.aim(null); name(); }))));
  view.show = show;
  return view;
}

/** The same choice as a plain list. */
export function partList(part, side, onpick) {
  const all = Object.entries(REGIONS).flatMap(([id, r]) => (r.pair ? [[id, ''], [id, 'left'], [id, 'right']] : [[id, '']]));
  return h('label', { class: 'field stack' }, t('b.list'), h('select', { class: 'text', onchange: (e) => onpick(...e.target.value.split('|')) },
    h('option', { value: '|' }, t('r.whole_body')), all.map(([id, s]) => h('option', { value: `${id}|${s}`, selected: id === part && s === side }, partName(id, s)))));
}
