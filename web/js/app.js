import { ApiError, ask, health, isNative, listen, serverUrl } from './api.js';
import { h, icon, toast } from './dom.js';
import { person, remember, save, state } from './store.js';
import { classify, compile, offlineGuide } from './triage.js';
import { read, record, silence } from './voice.js';

const LANGS = [
  ['hi', 'हिन्दी', 'Hindi'], ['bn', 'বাংলা', 'Bengali'], ['mr', 'मराठी', 'Marathi'], ['te', 'తెలుగు', 'Telugu'],
  ['ta', 'தமிழ்', 'Tamil'], ['gu', 'ગુજરાતી', 'Gujarati'], ['kn', 'ಕನ್ನಡ', 'Kannada'], ['od', 'ଓଡ଼ିଆ', 'Odia'],
  ['ml', 'മലയാളം', 'Malayalam'], ['pa', 'ਪੰਜਾਬੀ', 'Punjabi'], ['en', 'English', 'English'],
];
const app = document.getElementById('app');
let content, rules, english, words = {};
let thread = []; // turns on screen: { id, q, lang, level, answer | error | stage }
let installer = null;
let who = 'me'; // not saved, so the next question is never about the wrong person
let reachable = true;
const PEOPLE = ['me', 'child', 'mother', 'father'];

const get = async (path) => (await fetch(path)).json();
const t = (key, vars = {}) => (words[key] || english[key] || key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const go = (path) => { location.hash = `#/${path}`; };
const guide = (id) => content.guides.find((g) => g.id === id);
const lines = (id, kind) => Array.from({ length: guide(id)[kind] }, (_, i) => t(`g.${id}.${kind}.${i}`));

async function useLanguage(lang) {
  words = lang === 'en' ? english : await get(`data/i18n/${lang}.json`).catch(() => ({}));
  document.documentElement.lang = lang === 'od' ? 'or' : lang;
  document.title = t('app');
}

/* Small pieces */

const telHref = (n) => `tel:${n}`;
const pretty = (n) => (n === '1800116117' ? '1800 116 117' : n);
const callButton = (n = '108') => h('a', { class: 'btn call', href: telHref(n) }, icon('phone'), t('call', { n }));

function listenButton(text, lang = state.lang) {
  const label = h('span', {}, t('ans.listen'));
  const button = h('button', { class: 'btn gold', type: 'button' }, icon('volume-2'), label);
  let playing = false;
  const set = (on) => {
    playing = on;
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
  return button;
}

const list = (cls, name, items) => h('ul', { class: `items ${cls}` }, items.map((x) => h('li', {}, icon(name), h('span', {}, x))));
const section = (title, cls, name, items) => (items.length ? h('section', {}, h('h3', {}, title), list(cls, name, items)) : null);
const band = (level, text) => h('div', { class: `band ${level}` },
  icon({ red: 'siren', yellow: 'triangle-alert', green: 'circle-check', info: 'info' }[level]), h('span', {}, text));

function guideBody(id, heading = 'h3') {
  const g = guide(id);
  return [
    h('ol', { class: 'steps' }, lines(id, 'do').map((x, i) => h('li', {}, h('b', {}, i + 1), h('span', {}, x)))),
    h('section', {}, h(heading, {}, t('aid.dont')), list('stop', 'ban', lines(id, 'dont'))),
    h('p', { class: 'note' }, `${t('ans.sources')}: `, h('a', { href: g.url, target: '_blank', rel: 'noopener' }, g.source)),
  ];
}
const guideText = (id) => [t(`g.${id}.title`), ...lines(id, 'do'), `${t('aid.dont')}:`, ...lines(id, 'dont')].join('\n');

/* Emergency numbers */

function openCalls() {
  const dialog = h('dialog', { 'aria-labelledby': 'calls-title' }, h('div', { class: 'sheet' },
    h('header', {}, h('h2', { id: 'calls-title' }, t('call.title')),
      h('button', { class: 'round', type: 'button', 'aria-label': t('close'), onclick: () => dialog.close() }, icon('x'))),
    callButton('108'),
    h('a', { class: 'btn wide', href: 'https://www.google.com/maps/search/hospital+near+me', target: '_blank', rel: 'noopener' }, icon('map-pin'), t('call.hospital')),
    content.calls.map((c) => h('a', { class: 'num', href: telHref(c.number) }, icon(c.icon), h('span', {}, t(`call.${c.id}`)), h('b', {}, pretty(c.number)))),
    h('p', { class: 'note' }, t('call.note'))));
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
  document.body.append(dialog);
  dialog.showModal();
}

/* A page in English to show at the clinic */

const NAMES = { hi: 'Hindi', bn: 'Bengali', mr: 'Marathi', te: 'Telugu', ta: 'Tamil', gu: 'Gujarati', kn: 'Kannada', od: 'Odia', ml: 'Malayalam', pa: 'Punjabi', en: 'English' };
const LEVELS = { red: 'Emergency care now', yellow: 'See a doctor within 24 hours', green: 'Home care for now', info: 'Health information' };

function openNote({ patient, about, items, level, at }) {
  const facts = [patient, about?.age && `age ${about.age}`, about?.pregnant && 'pregnant', ...(about?.conditions || [])].filter(Boolean).join(', ');
  const when = new Date(at || Date.now()).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const warning = 'Entered by the patient or family in the Aarogya app. Translated by a computer. Not a diagnosis.';
  const text = [`Patient: ${facts}`, when, ...items.map((x) => `- ${x.en || x.own}`), `Advice shown: ${LEVELS[level]}`, warning].join('\n');
  const dialog = h('dialog', { 'aria-labelledby': 'note-title' }, h('div', { class: 'sheet' },
    h('header', {}, h('h2', { id: 'note-title' }, t('doc.title')),
      h('button', { class: 'round', type: 'button', 'aria-label': t('close'), onclick: () => dialog.close() }, icon('x'))),
    h('p', { class: 'note' }, t('doc.sub')),
    h('div', { class: 'paper', lang: 'en' }, h('p', { class: 'note' }, when), h('dl', {}, h('dt', {}, 'Patient'), h('dd', {}, facts),
      h('dt', {}, 'Problem'), items.map((x) => h('dd', {}, h('b', {}, x.en || x.own), x.en && x.lang !== 'en' && h('small', {}, `${NAMES[x.lang]}: `, h('span', { lang: x.lang === 'od' ? 'or' : x.lang }, x.own)))),
      h('dt', {}, 'Advice shown'), h('dd', {}, LEVELS[level])), h('p', { class: 'note' }, warning)),
    h('button', { class: 'btn wide', type: 'button', onclick: () => sendText(text) }, icon('share-2'), t('ans.share'))));
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
  document.body.append(dialog);
  dialog.showModal();
}

const PATIENT = { me: 'Person using the app', child: 'Child of the person using the app', mother: 'Mother of the person using the app', father: 'Father of the person using the app' };
const noteButton = (turn) => h('button', { class: 'btn', type: 'button', onclick: () => {
  const same = thread.filter((x) => x.answer && (x.who || 'me') === (turn.who || 'me') && thread.indexOf(x) <= thread.indexOf(turn));
  openNote({ patient: PATIENT[turn.who || 'me'], about: turn.about, level: turn.answer.level, at: turn.at,
    items: (same.length ? same : [turn]).map((x) => ({ own: x.q, en: x.answer.question_en, lang: x.lang })) });
} }, icon('clipboard-list'), t('doc.button'));

async function sendText(text) {
  if (navigator.share) await navigator.share({ text }).catch(() => {});
  else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

/* Asking */

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function answerText(a) {
  if (a.kind === 'emergency') return [t('red.title'), t('red.body'), a.guide !== 'general' ? guideText(a.guide) : ''].join('\n');
  if (a.kind === 'unsure') return [t('ans.unsure'), t('ans.unsure.tip')].join('\n');
  if (a.kind === 'guide') return [a.if_now ? t('red.ifnow') : '', a.level === 'yellow' ? `${t('level.yellow')}.` : '', guideText(a.guide)].filter(Boolean).join('\n');
  if (a.kind !== 'answer') return t(`ans.${a.kind}`);
  const part = (key, items) => (items.length ? [`${t(key)}:`, ...items] : []);
  return [a.if_now ? t('red.ifnow') : '', a.level === 'yellow' ? `${t('level.yellow')}.` : '', a.headline,
    ...part('ans.do', a.do), ...part('ans.avoid', a.avoid), ...part('ans.doctor', a.doctor)].filter(Boolean).join('\n');
}

async function submit(q, { spoken = false, safe = false } = {}) {
  q = q.trim().slice(0, 600);
  if (!q) return;
  silence();
  const history = thread.filter((x) => x.answer?.kind === 'answer' && x.who === who).slice(-3)
    .map((x) => ({ question: (x.answer.question_en || x.q).slice(0, 600), answer: x.answer.headline.slice(0, 1200) }));
  const about = person(who);
  const turn = { id: newId(), q, lang: state.lang, who, about, at: Date.now(), stage: 'understanding' };
  thread.push(turn);
  if (location.hash === '#/ask' || location.hash === '') render(); else go('ask');

  // The phone checks for an emergency itself, so help shows at once and without internet.
  const local = classify(rules, q);
  if (local.level === 'red' && !safe && !/\bwhat (is|are)\b|\bsymptoms?\b|\bsigns? of\b/i.test(q)) {
    turn.answer = { kind: 'emergency', level: 'red', category: local.category, guide: local.guide || 'general' };
  } else {
    try {
      const { age, pregnant, conditions } = about;
      turn.answer = await ask({
        query: q, lang: state.lang, history, not_emergency: safe,
        profile: { who, age: String(age || ''), pregnant: pregnant && (who === 'me' || who === 'mother'), conditions },
      }, (event) => { turn.stage = event.stage; turn.level = event.level; update(turn); });
    } catch (e) {
      // No answer from the server, but the phone knows a guide for this problem.
      const known = offlineGuide(rules, q);
      if (known) turn.answer = { kind: 'guide', level: { red: 'yellow', yellow: 'yellow' }[local.level] || 'info', guide: known, if_now: local.level === 'red' };
      else turn.error = e instanceof ApiError ? e.code : 'server';
    }
  }
  if (turn.answer) remember({ id: turn.id, q, lang: turn.lang, who, about, at: turn.at, answer: turn.answer });
  reachable = !['server', 'offline'].includes(turn.error);
  update(turn, state.voice || spoken);
}

/** Redraws one turn in place. */
function update(turn, aloud = false) {
  const old = document.getElementById(turn.id);
  if (!old) return;
  const fresh = drawTurn(turn);
  old.replaceWith(fresh);
  if (turn.answer || turn.error) {
    fresh.scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (aloud && turn.answer) fresh.querySelector('.btn.gold')?.start?.();
  }
}

function drawAnswer(turn) {
  const a = turn.answer;
  const speakIt = listenButton(answerText(a), turn.lang);
  if (a.kind === 'emergency') {
    const known = guide(a.guide);
    return h('article', { class: 'card' }, band('red', t('red.title')), h('div', { class: 'body' },
      h('p', { class: 'headline' }, t('red.body')), callButton(a.guide === 'crisis' ? '14416' : '108'),
      known && h('section', {}, h('h3', {}, `${t('red.meanwhile')}: ${t(`g.${a.guide}.title`)}`), guideBody(a.guide)),
      h('div', { class: 'row' }, speakIt, h('button', { class: 'btn', type: 'button', onclick: openCalls }, icon('phone'), t('call.title')), noteButton(turn)),
      h('button', { class: 'quiet', type: 'button', onclick: () => submit(turn.q, { safe: true }) }, t('red.not'))));
  }
  if (a.kind === 'guide') {
    return h('article', { class: 'card' }, band(a.level, t(`level.${a.level}`)), h('div', { class: 'body' },
      a.if_now && h('a', { class: 'btn call', href: telHref('108') }, icon('phone'), t('red.ifnow')),
      h('p', { class: 'headline' }, t(`g.${a.guide}.title`)), h('div', { class: 'row' }, speakIt, noteButton(turn)),
      guideBody(a.guide), h('p', { class: 'note' }, t('ans.note'))));
  }
  if (a.kind !== 'answer') {
    return h('article', { class: 'card' }, a.level !== 'info' && band(a.level, t(`level.${a.level}`)), h('div', { class: 'body' },
      h('p', { class: 'headline' }, t(`ans.${a.kind}`)), a.kind === 'unsure' && h('p', {}, t('ans.unsure.tip')),
      h('div', { class: 'row' }, speakIt, a.kind === 'unsure' && h('a', { class: 'btn', href: telHref('104') }, icon('phone'), t('call', { n: '104' })), a.kind === 'unsure' && noteButton(turn))));
  }
  const share = () => sendText(`${turn.q}\n\n${answerText(a)}\n\n${t('ans.note')}`);
  return h('article', { class: 'card' }, band(a.level, t(`level.${a.level}`)), h('div', { class: 'body' },
    a.if_now && h('a', { class: 'btn call', href: telHref('108') }, icon('phone'), t('red.ifnow')),
    h('p', { class: a.headline.length > 110 ? 'headline long' : 'headline' }, a.headline),
    h('div', { class: 'row' }, speakIt, h('button', { class: 'btn', type: 'button', onclick: share }, icon('share-2'), t('ans.share')), noteButton(turn)),
    section(t('ans.do'), 'yes', 'check', a.do), section(t('ans.avoid'), 'stop', 'ban', a.avoid),
    section(t('ans.doctor'), '', 'stethoscope', a.doctor),
    a.guide && h('a', { class: 'btn', href: `#/aid/${a.guide}` }, icon('shield-plus'), t('ans.guide')),
    h('details', {}, h('summary', {}, icon('book-open'), t('ans.sources')),
      h('ul', {}, a.sources.map((s) => h('li', {}, s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.title) : s.title, `, ${s.org}`, h('q', { lang: 'en' }, `${s.quote}…`))))),
    h('p', { class: 'note' }, t('ans.note'))));
}

const STAGES = ['understanding', 'reading', 'checking'];

function drawTurn(turn) {
  let reply;
  if (turn.answer) reply = drawAnswer(turn);
  else if (turn.error) {
    reply = h('article', { class: 'card' }, h('div', { class: 'body' }, h('p', { class: 'headline' }, t(`err.${turn.error}`)),
      h('div', { class: 'row' },
        h('button', { class: 'btn neel', type: 'button', onclick: () => { thread = thread.filter((x) => x !== turn); submit(turn.q); } }, icon('refresh-cw'), t('err.retry')),
        h('a', { class: 'btn', href: '#/check' }, icon('stethoscope'), t('nav.check')), h('a', { class: 'btn', href: '#/aid' }, icon('shield-plus'), t('nav.aid')))));
  } else {
    reply = h('div', { class: 'card', role: 'status' }, turn.level && turn.level !== 'info' && band(turn.level, t(`level.${turn.level}`)),
      h('div', { class: 'wait' }, h('i', { class: 'spin' }), t(`stage.${turn.stage}`)),
      h('div', { class: 'progress', 'aria-hidden': 'true' }, STAGES.map((s, i) => h('i', { class: i <= STAGES.indexOf(turn.stage) ? 'on' : '' }))));
  }
  const next = turn === thread.at(-1) && turn.answer?.ask?.length
    ? h('div', { class: 'asks' }, h('h2', { class: 'note' }, t('ans.ask')), turn.answer.ask.map(askRow)) : null;
  return h('section', { id: turn.id, class: 'thread', style: 'padding:0;scroll-margin-top:4.5rem' }, h('p', { class: 'said' }, turn.who && turn.who !== 'me' && h('small', {}, t(`for.${turn.who}`)), turn.q), reply, next);
}

const askRow = (q) => h('button', { class: 'ask-row', type: 'button', onclick: () => submit(q) }, h('span', {}, q), icon('chevron-right'));

function composer(withMic) {
  const box = h('textarea', { rows: 1, maxlength: 600, placeholder: t('home.type'), 'aria-label': t('home.type'), enterkeyhint: 'send' });
  const send = () => { const q = box.value; box.value = ''; submit(q); };
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
  return h('form', { class: 'composer', onsubmit: (e) => { e.preventDefault(); send(); } },
    withMic && h('button', { class: 'round gold', type: 'button', 'aria-label': t('home.speak'), onclick: startListening }, icon('mic')),
    box, h('button', { class: 'round', type: 'submit', 'aria-label': t('send') }, icon('send-horizontal')));
}

async function startListening() {
  silence();
  if (!navigator.onLine) { toast(t('err.offline')); return; }
  const big = h('button', { class: 'big', type: 'button', 'aria-label': t('mic.stop') }, icon('square'));
  const title = h('h2', {}, t('mic.listening'));
  const tip = h('p', {}, t('mic.stop'));
  let session;
  try {
    session = await record((level) => big.style.setProperty('--level', (1 + Math.min(level * 6, 0.9)).toFixed(2)));
  } catch { toast(t('mic.denied')); return; }
  const cancel = h('button', { class: 'plain', type: 'button', onclick: () => session.cancel() }, t('mic.cancel'));
  const view = h('div', { class: 'listen', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('mic.listening') }, title, big, tip, cancel);
  big.onclick = session.stop;
  document.body.append(view);
  big.focus();
  const blob = await session.done;
  if (!blob) { view.remove(); if (!session.wasCancelled()) toast(t('mic.nothing')); return; }
  title.textContent = t('mic.writing'); tip.remove(); cancel.remove(); big.disabled = true;
  big.replaceChildren(icon('mic')); big.style.removeProperty('--level');
  try {
    const { text } = await listen(blob, state.lang);
    view.remove();
    if (text) submit(text, { spoken: true }); else toast(t('mic.nothing'));
  } catch (e) {
    view.remove();
    toast(t(`err.${e.code || 'server'}`));
  }
}

/* Pages */

const topicTile = (x) => h('button', { class: 'topic', type: 'button', onclick: () => submit(t(`topic.${x.id}.ask`)) }, icon(x.icon), h('span', {}, t(`topic.${x.id}`)));

// Where each common problem sits on web/img/body.webp: side of the label, then
// how far across from the middle and down, as parts of the picture's size.
const PINS = [['headache', 'l', -0.035, 0.085], ['fever', 'r', -0.045, 0.135], ['joints', 'r', -0.225, 0.31, 'few'],
  ['cough', 'l', -0.1, 0.4], ['stomach', 'r', -0.08, 0.55], ['sugar', 'l', -0.03, 0.6, 'few']];
const pin = ([id, side, x, y, few = '']) => h('button', { class: `pin ${side} ${few}`, type: 'button', style: `--x:${x};--y:${y}`,
  onclick: () => submit(t(`topic.${id}.ask`)) }, h('span', {}, t(`topic.${id}`)), h('i'));

const forWhom = () => h('fieldset', { class: 'people' }, h('legend', { class: 'sr' }, t('for.title')), PEOPLE.map((p) => h('label', {},
  h('input', { type: 'radio', name: 'who', checked: who === p, onchange: () => { who = p; } }), h('span', {}, t(`for.${p}`)))));

function strip() {
  const text = !navigator.onLine ? t('err.offline') : !reachable ? t('conn.server') : '';
  return h('div', { id: 'strip', role: 'status' }, text && h('p', {}, icon('wifi-off'), h('span', {}, text),
    isNative && navigator.onLine && h('a', { href: '#/settings' }, t('nav.settings'))));
}
const refreshStrip = () => document.getElementById('strip')?.replaceWith(strip());
const checkServer = () => health().then(() => { reachable = true; }, () => { reachable = false; }).then(refreshStrip);

function pageTopics() {
  return h('div', { class: 'page' }, h('a', { class: 'back', href: '#/ask' }, icon('chevron-left'), t('back')), h('h1', {}, t('topics.title')),
    h('p', { class: 'lead' }, t('for.title')), forWhom(), h('div', { class: 'topics' }, content.topics.map(topicTile)));
}

function pageAsk() {
  if (thread.length) {
    return h('div', { class: 'page' }, h('div', { class: 'thread' }, thread.map(drawTurn)), h('div', { class: 'dock' }, composer(true)));
  }
  const stage = h('section', { class: 'stage', 'aria-label': t('home.try') },
    h('div', { class: 'view' }, h('img', { src: 'img/body.webp', alt: '', width: 836, height: 1298 })), PINS.map(pin),
    h('a', { class: 'more', href: '#/topics' }, icon('layout-grid'), t('home.more')));
  // The pins follow the picture, and the picture follows the space that is left.
  new ResizeObserver(() => stage.style.setProperty('--tall', `${Math.round(stage.clientHeight * 1.24)}px`)).observe(stage);
  return h('div', { class: 'home' },
    h('div', { class: 'intro' }, strip(), h('h1', {}, t('home.title')), h('p', { class: 'lead' }, t('home.sub')), forWhom()),
    stage,
    h('div', { class: 'dado' },
      h('button', { class: 'mic', type: 'button', 'aria-label': t('home.speak'), onclick: startListening }, icon('mic')),
      h('p', { class: 'mic-label', 'aria-hidden': 'true' }, t('home.speak')), composer(false)));
}

function pageCheck(group) {
  if (!group || !content.signs[group]) {
    const icons = { newborn: 'baby', child: 'user-round', pregnant: 'heart-handshake', adult: 'user-round' };
    return h('div', { class: 'page' }, h('h1', {}, t('check.title')), h('p', { class: 'lead' }, t('check.sub')),
      h('h2', { class: 'sub' }, t('check.who')),
      h('div', { class: 'tiles' }, Object.keys(content.signs).map((w) => h('a', { class: 'tile', href: `#/check/${w}` }, icon(icons[w]), t(`check.${w}`)))));
  }
  const signs = content.signs[group];
  const page = h('div', { class: 'page' });
  const boxes = signs.map(() => h('input', { type: 'checkbox' }));
  const label = h('span', {});
  const relabel = () => { label.textContent = t(boxes.some((b) => b.checked) ? 'check.result' : 'check.none'); };
  const back = () => h('a', { class: 'back', href: '#/check' }, icon('chevron-left'), t('back'));
  const finish = () => {
    const ticked = signs.map((s, i) => ({ ...s, text: t(`s.${group}.${i}`), en: english[`s.${group}.${i}`] })).filter((_, i) => boxes[i].checked);
    const level = ticked.some((s) => s.level === 'red') ? 'red' : ticked.length ? 'yellow' : 'green';
    const worst = ticked.filter((s) => s.level === level);
    const guides = [...new Set(worst.map((s) => s.guide).filter(Boolean))].slice(0, 2);
    const text = [t(`check.${level}`), t(`check.${level}.body`), ...ticked.map((s) => s.text)].join('\n');
    page.replaceChildren(back(), h('article', { class: 'card' }, band(level, t(`check.${level}`)), h('div', { class: 'body' },
      h('p', { class: 'headline' }, t(`check.${level}.body`)), level === 'red' && callButton(),
      ticked.length > 0 && list('', 'circle-alert', ticked.map((s) => s.text)),
      h('div', { class: 'row' }, listenButton(text), guides.map((g) => h('a', { class: 'btn', href: `#/aid/${g}` }, icon('shield-plus'), t(`g.${g}.title`))),
        ticked.length > 0 && h('button', { class: 'btn', type: 'button', onclick: () => openNote({ patient: english[`check.${group}`], level, items: ticked.map((s) => ({ en: s.en, own: s.text, lang: state.lang })) }) }, icon('clipboard-list'), t('doc.button'))),
      h('button', { class: 'quiet', type: 'button', onclick: render }, t('check.again')))));
    scrollTo(0, 0);
  };
  relabel();
  page.append(back(), h('h1', {}, t(`check.${group}`)), h('p', { class: 'lead' }, t('check.sub')),
    h('div', { class: 'row', style: 'margin-bottom:1rem' }, listenButton([t(`check.${group}`), ...signs.map((_, i) => t(`s.${group}.${i}`))].join('.\n'))),
    h('div', { class: 'signs', onchange: relabel }, signs.map((s, i) => h('label', { class: 'sign' }, icon(s.icon), h('span', {}, t(`s.${group}.${i}`)), boxes[i]))),
    h('div', { class: 'sticky' }, h('button', { class: 'btn neel wide', type: 'button', onclick: finish }, label)));
  return page;
}

function pageAid(id) {
  if (guide(id)) {
    return h('div', { class: 'page' }, h('a', { class: 'back', href: '#/aid' }, icon('chevron-left'), t('back')), h('h1', {}, t(`g.${id}.title`)),
      h('div', { class: 'body', style: 'padding-inline:0' }, guide(id).urgent && callButton(id === 'crisis' ? '14416' : '108'),
        h('div', { class: 'row' }, listenButton(guideText(id))), guideBody(id, 'h2')));
  }
  const tiles = (urgent) => h('div', { class: 'tiles' }, content.guides.filter((g) => g.urgent === urgent)
    .map((g) => h('a', { class: 'tile', href: `#/aid/${g.id}` }, icon(g.icon), t(`g.${g.id}.title`))));
  return h('div', { class: 'page' }, h('h1', {}, t('aid.title')), h('p', { class: 'lead' }, t('aid.sub')), tiles(true),
    h('h2', { class: 'sub' }, t('aid.other')), tiles(false));
}

function pagePast() {
  const open = (p) => { thread = [{ ...p }]; who = p.who || 'me'; go('ask'); };
  return h('div', { class: 'page' }, h('h1', {}, t('hist.title')), state.past.length
    ? h('div', { style: 'margin-top:1rem' }, state.past.map((p) => h('button', { class: 'past', type: 'button', onclick: () => open(p) },
      h('i', { class: `dot ${p.answer.level}` }), h('span', {}, p.q), icon('chevron-right'))))
    : h('p', { class: 'lead' }, t('hist.empty')));
}

function languages(onpick) {
  return h('div', { class: 'langs' }, LANGS.map(([code, own, name]) => h('button', {
    class: 'lang', type: 'button', lang: code === 'od' ? 'or' : code, 'aria-pressed': String(state.lang === code), onclick: () => onpick(code),
  }, own, code !== 'en' && h('small', { lang: 'en' }, name))));
}

let editing = 'me';
function aboutPeople(toggle, profile, conditions, names) {
  const p = person(editing);
  return h('section', { class: 'group', id: 'people' }, h('h2', {}, t('set.about.me')), h('p', { class: 'note' }, t('set.about.me.sub')),
    h('fieldset', { class: 'people' }, h('legend', { class: 'sr' }, t('set.about.me')), PEOPLE.map((x) => h('label', {}, h('input', { type: 'radio', name: 'editing', checked: editing === x, onchange: () => { editing = x; const next = aboutPeople(toggle, profile, conditions, names); document.getElementById('people').replaceWith(next); next.querySelector('input:checked').focus(); } }), h('span', {}, t(`for.${x}`))))),
    h('label', { class: 'field' }, t('set.age'), h('input', { class: 'text short', type: 'number', min: 0, max: 120, inputmode: 'numeric', value: String(p.age), onchange: (e) => profile({ age: e.target.value }) })),
    (editing === 'me' || editing === 'mother') && toggle(t('set.pregnant'), p.pregnant, (e) => profile({ pregnant: e.target.checked })),
    h('h3', {}, t('set.conditions')), conditions.map((c) => toggle(t(`cond.${c}`), p.conditions.includes(names[c] || c), (e) => {
      const name = names[c] || c, now = person(editing).conditions;
      profile({ conditions: e.target.checked ? [...now, name] : now.filter((x) => x !== name) });
    })));
}

function pageSettings() {
  const toggle = (label, checked, onchange) => h('label', { class: 'field' }, label, h('input', { type: 'checkbox', checked, onchange }));
  const profile = (change) => save({ people: { ...state.people, [editing]: { ...person(editing), ...change } } });
  const conditions = ['diabetes', 'bp', 'heart', 'asthma', 'kidney'];
  const names = { bp: 'high blood pressure', heart: 'heart disease', kidney: 'kidney disease' };
  const status = h('p', { class: 'note' });
  const test = () => { status.textContent = '…'; health().then(() => { reachable = true; status.textContent = t('set.connected'); }, () => { reachable = false; status.textContent = t('set.notconnected'); }); };
  const address = h('input', { class: 'text', type: 'url', value: serverUrl(), placeholder: 'http://192.168.1.5:8765', 'aria-label': t('set.server') });
  const clear = () => {
    const dialog = h('dialog', {}, h('div', { class: 'sheet' }, h('h2', {}, t('set.clear.ask')),
      h('button', { class: 'btn call', type: 'button', onclick: () => { save({ past: [] }); thread = []; dialog.close(); toast(t('set.cleared')); } }, t('yes')),
      h('button', { class: 'btn wide', type: 'button', onclick: () => dialog.close() }, t('no'))));
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog); dialog.showModal();
  };
  if (isNative) test();
  return h('div', { class: 'page' }, h('h1', { style: 'margin-bottom:1rem' }, t('set.title')),
    isNative && h('section', { class: 'group' }, h('h2', {}, t('set.server')), h('p', { class: 'note' }, t('set.server.sub')), address,
      h('div', { class: 'row' }, h('button', { class: 'btn neel', type: 'button', onclick: () => {
        const url = address.value.trim(); save({ server: url && !/^https?:\/\//.test(url) ? `http://${url}` : url }); address.value = serverUrl(); test();
      } }, t('set.save'))), status),
    h('section', { class: 'group' }, h('h2', {}, t('set.language')), languages(async (code) => { save({ lang: code }); await useLanguage(code); render(); })),
    h('section', { class: 'group' }, toggle(t('set.voice'), state.voice, (e) => save({ voice: e.target.checked })),
      toggle(t('set.slow'), state.slow, (e) => save({ slow: e.target.checked })),
      h('div', { class: 'field' }, t('set.text')), h('div', { class: 'row', role: 'radiogroup', 'aria-label': t('set.text') },
        [['1', 'small'], ['1.2', 'big'], ['1.4', 'bigger']].map(([v, k]) => h('label', { class: 'btn choice' },
          h('input', { type: 'radio', name: 'size', checked: state.size === v, onchange: () => { save({ size: v }); resize(); } }), t(`set.${k}`))))),
    aboutPeople(toggle, profile, conditions, names),
    h('section', { class: 'group' }, h('button', { class: 'btn', type: 'button', onclick: () => go('past') }, icon('history'), t('hist.title')),
      h('button', { class: 'btn', type: 'button', onclick: clear }, icon('trash-2'), t('set.clear')),
      installer && h('button', { class: 'btn neel', type: 'button', onclick: () => installer.prompt() }, icon('plus'), t('set.install'))),
    h('section', { class: 'group' }, h('h2', {}, t('set.about')), h('p', {}, t('set.about.text')), h('p', { class: 'note' }, t('set.privacy'))));
}

function welcome() {
  app.replaceChildren(h('div', { class: 'welcome' }, h('div', {}, h('header', {}, h('img', { src: 'icons/icon.svg', alt: '' }), h('h1', {}, 'Aarogya')),
    languages(async (code) => { save({ lang: code }); await useLanguage(code); render(); }))));
}

const resize = () => {
  document.documentElement.style.setProperty('--scale', state.size);
  document.documentElement.dataset.text = Number(state.size) > 1 ? 'big' : '';
};

function render() {
  if (!state.lang) { welcome(); return; }
  const [page = 'ask', arg] = location.hash.replace(/^#\//, '').split('/').filter(Boolean);
  const pages = { ask: pageAsk, check: pageCheck, aid: pageAid, settings: pageSettings, past: pagePast, topics: pageTopics };
  const tab = { past: 'settings', topics: 'ask' }[page] || page;
  app.replaceChildren(h('div', { class: 'shell' },
    h('header', { class: 'top' }, h('div', { class: 'brand' }, h('img', { src: 'icons/icon.svg', alt: '' }), h('span', {}, t('app'))),
      page === 'ask' && thread.length > 0 && h('button', { class: 'pill', type: 'button', 'aria-label': t('new'), onclick: () => { silence(); thread = []; who = 'me'; render(); } }, icon('plus')),
      page === 'ask' && !thread.length && state.past.length > 0 && h('a', { class: 'pill', href: '#/past', 'aria-label': t('hist.title') }, icon('history')),
      h('button', { class: 'pill sos', type: 'button', 'aria-label': `108. ${t('call.title')}`, onclick: openCalls }, icon('phone'), '108')),
    h('main', {}, (pages[page] || pageAsk)(arg)),
    h('nav', { class: 'nav' }, [['ask', 'mic'], ['check', 'stethoscope'], ['aid', 'shield-plus'], ['settings', 'settings']]
      .map(([id, name]) => h('a', { href: `#/${id}`, 'aria-current': tab === id ? 'page' : null }, icon(name), t(`nav.${id}`))))));
  if (page === 'ask' && thread.length) document.getElementById(thread.at(-1).id)?.scrollIntoView();
  else scrollTo(0, 0);
}

async function start() {
  resize();
  const [structure, triage, en] = await Promise.all([get('data/content.json'), get('data/triage.json'), get('data/i18n/en.json')]);
  content = structure; rules = compile(triage); english = en;
  if (state.lang) await useLanguage(state.lang);
  addEventListener('hashchange', () => { silence(); render(); });
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; });
  render();
  for (const change of ['online', 'offline']) addEventListener(change, () => { refreshStrip(); if (change === 'online') checkServer(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkServer(); });
  checkServer();
  if ('serviceWorker' in navigator && !isNative) navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
