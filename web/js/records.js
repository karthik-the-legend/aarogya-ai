// Prescriptions, reports, health history, doctors and hospitals.
// Photos and files stay in this phone's own database (IndexedDB) and are never sent.
import { h, icon, toast } from './dom.js';
import { save, state } from './store.js';
import { isNative } from './api.js';
import { backTo, day, go, near, newId, outside, page, sheet, t, trail } from './ui.js';

const LIMIT = 10 * 1024 * 1024;
let opening;
const open = () => (opening ||= new Promise((ok, no) => {
  const r = indexedDB.open('aarogya', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => { opening = null; no(r.error); };
}));
const store = async (mode, act) => {
  const db = await open();
  return new Promise((ok, no) => { const tx = db.transaction('files', mode), r = act(tx.objectStore('files')); tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => no(tx.error); });
};
export const files = async (kind) => (await store('readonly', (s) => s.getAll())).filter((f) => !kind || f.kind === kind).sort((a, b) => b.at - a.at);
const keep = (f) => store('readwrite', (s) => s.put(f));
const drop = (id) => store('readwrite', (s) => s.delete(id));
/** Empties the database. If that fails, the whole database is thrown away. */
export async function wipeFiles() {
  native()?.clear().catch(() => {});
  try { await store('readwrite', (s) => s.clear()); } catch {
    await opening?.then((db) => db.close(), () => {}); opening = null;
    await new Promise((ok, no) => { const r = indexedDB.deleteDatabase('aarogya'); r.onsuccess = ok; r.onerror = r.onblocked = no; });
  }
}
const native = () => (isNative ? window.Capacitor?.Plugins?.Papers : null); // MainActivity.java: opens a kept PDF in the phone's own viewer

/** A button that opens the camera or files and hands over one picture or PDF. */
export function filePick(label, done, cls = 'btn') {
  // The Android app needs to be asked for the camera by itself; a browser offers it together with the files.
  if (isNative) return h('div', { class: 'two' }, oneFile(t('rx.camera'), done, cls, 'image/*', 'camera'), oneFile(t('rx.file'), done, 'btn wide', 'image/*,application/pdf', 'upload'));
  return oneFile(label, done, cls, 'image/*,application/pdf', 'camera');
}
function oneFile(label, done, cls, accept, pic) {
  const input = h('input', { type: 'file', accept, capture: isNative && pic === 'camera' && 'environment', class: 'sr', onchange: () => {
    const f = input.files[0]; input.value = '';
    if (!f) return;
    if (f.size > LIMIT) toast(t('rx.big')); else done(f);
  } });
  return h('label', { class: `${cls} file` }, icon(pic), h('span', {}, label), input);
}
export async function addReport(f, who) {
  try { await keep({ id: newId(), kind: 'report', who, at: Date.now(), name: f.name, type: f.type, blob: f }); return true; } catch { toast(t('rx.fail')); return false; }
}

export const sure = (question, yes) => {
  const d = sheet(question, h('button', { class: 'btn call', type: 'button', onclick: async () => { d.close(); await yes(); } }, t('yes')), h('button', { class: 'btn wide', type: 'button', onclick: () => d.close() }, t('no')));
};
const original = (f) => {
  const url = URL.createObjectURL(f.blob);
  addEventListener('hashchange', () => URL.revokeObjectURL(url), { once: true }); // free the memory after leaving the page
  if (native() && !f.type.startsWith('image/')) {
    const show = () => { const r = new FileReader(); r.onload = () => native().open({ type: f.type || 'application/pdf', data: String(r.result).split(',')[1] }).catch(() => toast(t('rx.noapp'))); r.readAsDataURL(f.blob); };
    return [h('button', { class: 'btn', type: 'button', onclick: show }, icon('file-text'), t('rx.view'))];
  }
  return [f.type.startsWith('image/') && h('img', { class: 'scan', src: url, alt: t('rx.view') }), h('a', { class: 'btn', href: url, target: '_blank', download: f.type.startsWith('image/') ? null : f.name }, icon('file-text'), t('rx.view'))];
};
/** Fills in when the phone's database has answered. */
const later = (work) => { const box = h('div', { class: 'stackup' }, h('i', { class: 'spin' })); work().then((x) => box.replaceChildren(...[x].flat(9).filter(Boolean)), () => box.replaceChildren(h('p', { class: 'note' }, t('rx.fail')))); return box; };

const LINE = ['medicine', 'dose', 'often', 'days', 'notes'];
export const rxCard = (f, link = true) => h(link ? 'a' : 'section', { class: 'card rx', href: link ? `#/rx/${f.id}` : null },
  h('header', {}, icon('file-text'), h('span', {}, h('b', {}, f.doctor || t('rx.original').split('.')[0]), h('small', {}, `${t(`for.${f.who}`)} · ${day(f.at)}`)), link && icon('chevron-right')),
  f.checked ? f.medicines.map((m) => h('dl', {}, LINE.filter((k) => m[k]).map((k) => h('div', { class: k }, h('dt', {}, t(`rx.${k}`)), h('dd', {}, m[k])))))
    : h('p', { class: 'note' }, t('rx.unchecked')));

export function pageRx(id) {
  if (id === 'new') return newRx();
  if (id) {
    return page(backTo('rx'), h('h1', {}, t('home.rx')), later(async () => {
      const f = (await files('rx')).find((x) => x.id === id);
      if (!f) return h('p', { class: 'lead' }, t('rx.empty'));
      return [h('p', { class: 'hint' }, icon('info'), t('rx.original')), rxCard(f, false), f.reg && h('p', {}, `${t('rx.reg')}: ${f.reg}`), original(f),
        h('button', { class: 'quiet', type: 'button', onclick: () => sure(t('rx.delete'), async () => { await drop(id); go('rx'); }) }, t('rx.delete'))];
    }));
  }
  return page(backTo(trail.from), h('h1', {}, t('home.rx')), h('p', { class: 'lead' }, t('med.rule')),
    h('a', { class: 'btn neel wide', href: '#/rx/new' }, icon('plus'), t('rx.add')), h('p', { class: 'note' }, t('rx.local')),
    later(async () => { const all = await files('rx'); return all.length ? all.map((f) => rxCard(f)) : h('div', { class: 'empty' }, icon('pill'), h('p', {}, t('rx.empty'))); }),
    h('a', { class: 'btn', href: '#/doctor' }, icon('stethoscope'), t('home.doctor')));
}

function newRx() {
  let blob = null;
  const people = ['me', 'child', 'mother', 'father', 'other'];
  const who = h('select', { class: 'text' }, people.map((p) => h('option', { value: p }, t(`for.${p}`))));
  const shown = h('div', { class: 'stackup' });
  const text = (key, props = {}) => h('label', { class: 'field stack' }, t(`rx.${key}`), h('input', { class: 'text', maxlength: 160, name: key, autocomplete: 'off', ...props }));
  const line = () => h('fieldset', { class: 'med' }, h('legend', { class: 'sr' }, t('rx.medicine')), LINE.map((k) => text(k)));
  const rows = h('div', {}, line()), doctor = text('doctor'), reg = text('reg'), checked = h('input', { type: 'checkbox' }), wrong = h('p', { class: 'wrong', role: 'alert' });
  const value = (el) => el.querySelector('input').value.trim();
  const finish = async (e) => {
    e.preventDefault();
    if (!blob) { wrong.textContent = t('rx.need'); return; }
    const medicines = [...rows.children].map((r) => Object.fromEntries([...r.querySelectorAll('input')].map((i) => [i.name, i.value.trim()]))).filter((m) => m.medicine);
    const f = { id: newId(), kind: 'rx', who: who.value, at: Date.now(), name: blob.name, type: blob.type, blob, medicines, doctor: value(doctor), reg: value(reg), checked: checked.checked && medicines.length > 0 };
    try { await keep(f); go(`rx/${f.id}`); } catch { wrong.textContent = t('rx.fail'); }
  };
  const part = (n, title, ...inside) => h('section', { class: 'group' }, h('h2', { class: 'num-head' }, h('i', { 'aria-hidden': 'true' }, n), title), inside);
  return page(backTo('rx'), h('h1', {}, t('rx.add')), h('p', { class: 'hint' }, icon('info'), t('rx.original')),
    h('form', { class: 'stackup', onsubmit: finish }, part(1, t('for.title'), h('label', {}, h('span', { class: 'sr' }, t('for.title')), who)),
      part(2, t('rx.step.paper'), filePick(t('rx.photo'), (f) => { blob = f; wrong.textContent = ''; shown.replaceChildren(...original({ blob: f, type: f.type, name: f.name }).filter(Boolean)); }, 'btn neel wide'), h('p', { class: 'note' }, t('rx.local')), shown),
      part(3, t('rx.step.medicine'), h('p', { class: 'note' }, `${t('rx.copy')}. ${t('as.optional')}`), rows,
        h('button', { class: 'btn', type: 'button', onclick: () => { rows.append(line()); rows.lastChild.querySelector('input').focus(); } }, icon('plus'), t('rx.more'))),
      part(4, t('rx.step.doctor'), doctor, reg), h('label', { class: 'agree group' }, checked, h('span', {}, t('rx.checked'))), wrong, h('button', { class: 'btn neel wide', type: 'submit' }, icon('check'), t('set.save'))));
}

/** Everything kept on this phone, newest first, by day. */
let only = 'all';
export function pageRecords() {
  const again = () => dispatchEvent(new Event('hashchange'));
  const kinds = [['all', 'hist.all'], ['check', 'hist.checks'], ['ask', 'hist.questions'], ['rx', 'home.rx'], ['report', 'rx.reports']];
  const line = (x) => h('div', { class: 'record' }, icon(x.pic), h('a', { class: 'record-main', href: x.href, onclick: x.open }, h('b', {}, x.text), h('small', {}, [x.what, x.who && t(`for.${x.who}`), x.level && t(`level.${x.level}`)].filter(Boolean).join(' · '))), x.tools || icon('chevron-right'));
  const box = later(async () => {
    const kept = await files().catch(() => []);
    const all = [...state.checks.map((c) => ({ kind: 'check', at: c.at, pic: 'clipboard-list', text: c.concern, what: t('nav.health'), who: c.d.who, level: c.level, href: `#/result/${c.id}` })),
      ...state.past.map((p) => ({ kind: 'ask', at: p.at, pic: 'message-circle-heart', text: p.q, what: t('hist.questions'), who: p.who, level: p.answer.level, href: p.id ? `#/ask/${p.id}` : '#/past' })),
      ...kept.map((f) => (f.kind === 'rx' ? { kind: 'rx', at: f.at, pic: 'pill', text: f.doctor || f.medicines?.[0]?.medicine || t('home.rx'), what: t('home.rx'), who: f.who, href: `#/rx/${f.id}` }
        : { kind: 'report', at: f.at, pic: 'file-text', text: f.name, what: t('rx.reports'), who: f.who, href: '#/records', open: (e) => { e.preventDefault(); sheet(f.name, original(f)); },
          tools: h('button', { class: 'round pale', type: 'button', 'aria-label': `${t('rx.delete')}: ${f.name}`, onclick: () => sure(t('rx.delete'), async () => { await drop(f.id); again(); }) }, icon('trash-2')) }))]
      .filter((x) => only === 'all' || x.kind === only).sort((a, b) => b.at - a.at);
    if (!all.length) return h('div', { class: 'empty' }, icon('clipboard-list'), h('p', {}, t('hist.empty')), h('a', { class: 'btn neel', href: '#/assess/new' }, t('home.start')));
    const days = all.reduce((m, x) => m.set(day(x.at), [...(m.get(day(x.at)) || []), x]), new Map());
    return [...days].map(([when, list]) => h('section', { class: 'timeline' }, h('h2', { class: 'when' }, when === day(Date.now()) ? t('hist.today') : when), list.map(line)));
  });
  return page(backTo(trail.from), h('h1', {}, t('home.records')),
    h('div', { class: 'seg', role: 'group', 'aria-label': t('home.records') }, kinds.map(([id, key]) => h('button', { type: 'button', 'aria-pressed': String(only === id), onclick: () => { only = id; again(); document.querySelector('.seg [aria-pressed=true]')?.focus({ preventScroll: true }); } }, t(key)))), box,
    h('div', { class: 'row' }, filePick(t('h.report'), async (f) => { if (await addReport(f, 'me')) again(); })), h('p', { class: 'note' }, icon('lock'), ' ', t('rx.local')));
}

const city = () => h('label', { class: 'field stack' }, t('as.city'), h('small', {}, t('as.city.sub')), h('input', { class: 'text', value: state.city, maxlength: 60, autocomplete: 'address-level2', onchange: (e) => { save({ city: e.target.value.trim() }); dispatchEvent(new Event('hashchange')); } }));

export const pageDoctor = () => page(backTo('home'), h('h1', {}, t('home.doctor')), h('p', { class: 'lead' }, t('dr.outside')), h('div', { class: 'stackup' },
  outside('option main', 'https://esanjeevani.mohfw.gov.in/', 'video', t('dr.online'), t('dr.online.sub')), city(),
  outside('option', near('doctor clinic'), 'stethoscope', t('dr.near'), t('hp.sub')), outside('option', near('government primary health centre'), 'hospital', t('dr.centre'), t('hp.sub')),
  h('a', { class: 'option', href: 'tel:104' }, icon('phone'), h('span', {}, t('call', { n: '104' }), h('small', {}, t('call.advice')))), h('p', { class: 'note' }, t('dr.note'))));

export const pageHospital = () => page(backTo('home'), h('h1', {}, t('home.hospital')), h('div', { class: 'stackup' }, h('a', { class: 'btn call', href: 'tel:108' }, icon('ambulance'), t('call', { n: '108' })), city(), h('p', { class: 'lead' }, t('hp.sub')),
  [['hospital', 'hospital', 'hp.hospital'], ['government hospital', 'hospital', 'hp.gov'], ['children hospital', 'baby', 'hp.child'], ['maternity hospital', 'heart-handshake', 'hp.women'], ['pharmacy', 'pill', 'hp.shop']]
    .map(([q, i, k]) => outside('option', near(q), i, t(k)))));
