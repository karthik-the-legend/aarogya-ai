// Pieces every page uses: words, languages, buttons, lists, first aid, calling for help.
import { h, icon, toast } from './dom.js';
import { isNative, listen } from './api.js';
import { state } from './store.js';
import { compile } from './triage.js';
import { pause, read, record, silence } from './voice.js';

export const LANGS = [
  ['hi', 'हिन्दी', 'Hindi'], ['bn', 'বাংলা', 'Bengali'], ['mr', 'मराठी', 'Marathi'], ['te', 'తెలుగు', 'Telugu'],
  ['ta', 'தமிழ்', 'Tamil'], ['gu', 'ગુજરાતી', 'Gujarati'], ['kn', 'ಕನ್ನಡ', 'Kannada'], ['od', 'ଓଡ଼ିଆ', 'Odia'],
  ['ml', 'മലയാളം', 'Malayalam'], ['pa', 'ਪੰਜਾਬੀ', 'Punjabi'], ['en', 'English', 'English'],
];
export let content, rules, english, words = {};

export const get = async (path) => (await fetch(path)).json();
export const t = (key, vars = {}) => (words[key] || english[key] || key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
export const go = (path) => { location.hash = `#/${path}`; };
export const guide = (id) => content.guides.find((g) => g.id === id);
export const lines = (id, kind) => Array.from({ length: guide(id)[kind] }, (_, i) => t(`g.${id}.${kind}.${i}`));

export async function useLanguage(lang) {
  words = lang === 'en' ? english : await get(`data/i18n/${lang}.json`).catch(() => ({}));
  document.documentElement.lang = lang === 'od' ? 'or' : lang;
  document.title = t('app');
}

/* Small pieces */

export const telHref = (n) => `tel:${n}`;
export const pretty = (n) => (n === '1800116117' ? '1800 116 117' : n);
export const callButton = (n = '108') => h('a', { class: 'btn call', href: telHref(n) }, icon('phone'), t('call', { n }));

/** Listen and Stop, with Pause beside it while something is being read. */
export function listenButton(text, lang = state.lang) {
  const label = h('span', {}, t('ans.listen')), word = h('span', {}, t('ans.pause'));
  const button = h('button', { class: 'btn gold', type: 'button' }, icon('volume-2'), label);
  const hold = h('button', { class: 'btn', type: 'button', hidden: true, onclick: () => face(pause()) }, icon('pause'), word);
  const face = (held) => { word.textContent = t(held ? 'ans.resume' : 'ans.pause'); hold.firstChild.replaceWith(icon(held ? 'play' : 'pause')); };
  let playing = false;
  const set = (on) => {
    playing = on; hold.hidden = !on; face(false);
    label.textContent = t(on ? 'ans.stop' : 'ans.listen');
    button.firstChild.replaceWith(icon(on ? 'square' : 'volume-2'));
  };
  const start = async () => {
    set(true);
    try { await read(text, lang); } catch { toast(t('err.audio')); }
    set(false);
  };
  button.onclick = () => (playing ? silence() : start());
  button.start = start;
  return h('span', { class: 'audio' }, button, hold);
}

export const list = (cls, name, items) => h('ul', { class: `items ${cls}` }, items.map((x) => h('li', {}, icon(name), h('span', {}, x))));
export const section = (title, cls, name, items) => (items.length ? h('section', {}, h('h3', {}, title), list(cls, name, items)) : null);
export const band = (level, text) => h('div', { class: `band ${level}` },
  icon({ red: 'siren', yellow: 'triangle-alert', green: 'circle-check', info: 'info' }[level]), h('span', {}, text));

export function guideBody(id, heading = 'h3') {
  const g = guide(id);
  return [
    h('ol', { class: 'steps' }, lines(id, 'do').map((x, i) => h('li', {}, h('b', {}, i + 1), h('span', {}, x)))),
    h('section', { class: 'donts' }, h(heading, {}, icon('ban'), t('aid.dont')), list('stop', 'x', lines(id, 'dont'))),
    h('p', { class: 'note source' }, icon('book-open'), h('span', {}, `${t('ans.sources')}: `, h('a', { href: g.url, target: '_blank', rel: 'noopener' }, g.source))),
  ];
}
export const guideText = (id) => [t(`g.${id}.title`), ...lines(id, 'do'), `${t('aid.dont')}:`, ...lines(id, 'dont')].join('\n');

/* Emergency numbers */

export function openCalls() {
  const dialog = h('dialog', { 'aria-labelledby': 'calls-title' }, h('div', { class: 'sheet' },
    h('header', {}, h('h2', { id: 'calls-title' }, t('call.title')),
      h('button', { class: 'round', type: 'button', 'aria-label': t('close'), onclick: () => dialog.close() }, icon('x'))),
    h('div', { class: 'two' }, callButton('112'), callButton('108')),
    h('a', { class: 'btn wide', href: near('hospital'), target: '_blank', rel: 'noopener' }, icon('map-pin'), t('call.hospital')),
    content.calls.map((c) => h('a', { class: 'num', href: telHref(c.number) }, icon(c.icon), h('span', {}, t(`call.${c.id}`)), h('b', {}, pretty(c.number)))),
    h('p', { class: 'note' }, t('call.note')), listenButton([t('call.title'), ...content.calls.map((c) => `${t(`call.${c.id}`)}: ${c.number}`), t('call.note')].join('.\n'))));
  dialog.addEventListener('close', () => { silence(); dialog.remove(); });
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
  document.body.append(dialog);
  dialog.showModal();
}

/* A page in English to show at the clinic */

export const NAMES = { hi: 'Hindi', bn: 'Bengali', mr: 'Marathi', te: 'Telugu', ta: 'Tamil', gu: 'Gujarati', kn: 'Kannada', od: 'Odia', ml: 'Malayalam', pa: 'Punjabi', en: 'English' };
export const LEVELS = { red: 'Emergency care now', yellow: 'See a doctor within 24 hours', green: 'Home care for now', info: 'Health information' };

export function openNote({ patient, about, items, level, at, extra = [] }) {
  const facts = [patient, about?.age && `age ${about.age}`, about?.pregnant && 'pregnant', ...(about?.conditions || [])].filter(Boolean).join(', ');
  const when = new Date(at || Date.now()).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const warning = 'Entered by the patient or family in the Aarogya app. Translated by a computer. Not a diagnosis.';
  const text = [`Patient: ${facts}`, when, ...items.map((x) => `- ${x.en || x.own}`), ...extra.map(([k, v]) => `${k}: ${v}`), `Advice shown: ${LEVELS[level]}`, warning].join('\n');
  const dialog = h('dialog', { 'aria-labelledby': 'note-title' }, h('div', { class: 'sheet noted' },
    h('header', {}, h('h2', { id: 'note-title' }, t('doc.title')),
      h('button', { class: 'round', type: 'button', 'aria-label': t('close'), onclick: () => dialog.close() }, icon('x'))),
    h('p', { class: 'note' }, t('doc.sub')),
    h('div', { class: 'paper', lang: 'en' }, h('header', {}, h('img', { src: 'icons/mark.svg', alt: '' }), h('b', {}, 'Aarogya health note'), h('span', {}, when)),
      h('h3', {}, 'Reported by the patient or family'), h('dl', {}, h('dt', {}, 'Patient'), h('dd', {}, facts),
        h('dt', {}, 'Problem'), items.map((x) => h('dd', {}, h('b', {}, x.en || x.own), x.en && x.lang !== 'en' && h('small', {}, `${NAMES[x.lang]}: `, h('span', { lang: x.lang === 'od' ? 'or' : x.lang }, x.own)))),
        extra.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('h3', {}, 'Shown by the app, not by a doctor'), h('dl', {}, h('dt', {}, 'Advice shown'), h('dd', {}, LEVELS[level])), h('p', { class: 'note' }, warning)),
    h('button', { class: 'btn wide', type: 'button', onclick: () => sendText(text) }, icon('share-2'), t('ans.share')),
    !isNative && h('button', { class: 'btn wide', type: 'button', onclick: () => print() }, icon('file-text'), t('doc.print'))));
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
  document.body.append(dialog);
  dialog.showModal();
}

export async function sendText(text) {
  if (navigator.share) await navigator.share({ text }).catch(() => {});
  else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function languages(onpick) {
  return h('div', { class: 'langs' }, LANGS.map(([code, own, name]) => h('button', {
    class: 'lang', type: 'button', lang: code === 'od' ? 'or' : code, 'aria-pressed': String(state.lang === code), onclick: () => onpick(code),
  }, h('span', {}, own, code !== 'en' && h('small', { lang: 'en' }, name)), icon('check'))));
}

export async function load() {
  const [structure, triage, en] = await Promise.all([get('data/content.json'), get('data/triage.json'), get('data/i18n/en.json')]);
  content = structure; rules = compile(triage); english = en;
}

export const PATIENT = { me: 'Person using the app', child: 'Child of the person using the app', mother: 'Mother of the person using the app', father: 'Father of the person using the app', other: 'Another person' };

/** A panel that slides up. Returns the dialog; `close()` it when done. */
export function sheet(title, ...children) {
  const id = `d${newId()}`;
  const dialog = h('dialog', { 'aria-labelledby': id }, h('div', { class: 'sheet' },
    h('header', {}, h('h2', { id }, title), h('button', { class: 'round', type: 'button', 'aria-label': t('close'), onclick: () => dialog.close() }, icon('x'))), children));
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
  document.body.append(dialog); dialog.showModal();
  return dialog;
}

export function day(at) {
  const text = new Date(at).toLocaleDateString(`${state.lang === 'od' ? 'or' : state.lang || 'en'}-IN`, { day: 'numeric', month: 'long', year: 'numeric' });
  return /\bM\d/.test(text) ? new Date(at).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : text; // some phones do not know the month names
}
/** Where the health history was opened from: Home or Profile. */
export const trail = { from: 'me' };
/** Opens the phone's map. Only a place type and, if given, the city are in the link. */
export const near = (what) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${what} ${state.city ? `in ${state.city}` : 'near me'}`)}`;
export const outside = (cls, href, name, text, sub) => h('a', { class: cls, href, target: '_blank', rel: 'noopener' }, icon(name), h('span', {}, text, sub && h('small', {}, sub)), icon('external-link'));
export const page = (...children) => h('div', { class: 'page' }, children);
export const backTo = (path, name = { home: 'nav.home', me: 'nav.me', records: 'home.records', rx: 'home.rx' }[path] || 'back') => h('a', { class: 'back', href: `#/${path}` }, icon('chevron-left'), t(name));
/** A small button that reads something aloud. */
export function speaker(text) {
  let on = false;
  const b = h('button', { class: 'round pale', type: 'button', 'aria-label': t('ans.listen'), onclick: async () => {
    if (on) { silence(); return; }
    on = true; b.replaceChildren(icon('square')); b.setAttribute('aria-label', t('ans.stop'));
    try { await read(text(), state.lang); } catch { toast(t('err.audio')); }
    on = false; b.replaceChildren(icon('volume-2')); b.setAttribute('aria-label', t('ans.listen'));
  } }, icon('volume-2'));
  return b;
}

let live = 0, listening = null; // the recording that is running, if any
export function stopListening() { live += 1; listening?.session.cancel(); listening?.view.remove(); listening = null; }

/** Listens to one spoken sentence and passes on the words. */
export async function dictate(done) {
  silence();
  if (!navigator.onLine) { toast(t('err.offline')); return; }
  const big = h('button', { class: 'big', type: 'button', 'aria-label': t('mic.stop') }, icon('square'));
  const title = h('h2', {}, t('mic.listening'));
  const tip = h('p', {}, t('mic.stop')), wave = h('div', { class: 'wave', 'aria-hidden': 'true' }, Array.from({ length: 27 }, () => h('i', {})));
  const heard = new Array(27).fill(0), mine = live += 1;
  let session;
  try {
    let n = 0;
    session = await record((level) => { // the bars are the real loudness of the voice, newest on the right
      big.style.setProperty('--level', (1 + Math.min(level * 4, 0.45)).toFixed(2));
      if ((n += 1) % 4) return;
      heard.push(Math.min(1, level * 7)); heard.shift(); [...wave.children].forEach((b, i) => b.style.setProperty('--h', heard[i].toFixed(2)));
    });
  } catch { if (mine === live) toast(t('mic.denied')); return; }
  if (mine !== live) { session.cancel(); return; } // the page was left while the phone asked for permission
  const cancel = h('button', { class: 'plain', type: 'button', onclick: () => session.cancel() }, t('mic.cancel'));
  const view = h('div', { class: 'listen', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('mic.listening') }, h('p', { class: 'lang-now' }, icon('languages'), LANGS.find(([c]) => c === state.lang)?.[1]), title, big, wave, tip, cancel);
  big.onclick = session.stop;
  listening = { session, view };
  document.body.append(view);
  big.focus();
  const blob = await session.done;
  if (!blob) { view.remove(); if (!session.wasCancelled()) toast(t('mic.nothing')); return; }
  title.textContent = t('mic.writing'); tip.remove(); wave.remove(); cancel.remove(); big.disabled = true; view.classList.add('writing');
  big.replaceChildren(icon('mic')); big.style.removeProperty('--level');
  try {
    const { text } = await listen(blob, state.lang);
    if (mine !== live) return;
    view.remove();
    if (text) done(text); else toast(t('mic.nothing'));
  } catch (e) {
    if (mine !== live) return;
    view.remove();
    toast(t(`err.${e.code || 'server'}`));
  }
}

