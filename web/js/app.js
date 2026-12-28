import { ApiError, ask, health, isNative, serverUrl } from './api.js';
import { pageAssess, pageExample, pageResult } from './assess.js';
import { bodyView, partList } from './bodyview.js';
import { h, icon, toast } from './dom.js';
import { pageDoctor, pageHospital, pageRecords, pageRx, wipeFiles } from './records.js';
import { person, remember, save, state } from './store.js';
import { classify, offlineGuide } from './triage.js';
import { PATIENT, backTo, band, callButton, content, dictate, english, go, guide, guideBody, guideText, languages, lines, list, listenButton, load, newId, openCalls, openNote, rules, section, sendText, sheet, t, telHref, useLanguage } from './ui.js';
import { silence } from './voice.js';

const app = document.getElementById('app');
let thread = []; // turns on screen: { id, q, lang, level, answer | error | stage }
let installer = null;
let who = 'me'; // not saved, so the next question is never about the wrong person
let reachable = true;
const PEOPLE = ['me', 'child', 'mother', 'father', 'other'];

const noteButton = (turn) => h('button', { class: 'btn', type: 'button', onclick: () => {
  const same = thread.filter((x) => x.answer && (x.who || 'me') === (turn.who || 'me') && thread.indexOf(x) <= thread.indexOf(turn));
  openNote({ patient: PATIENT[turn.who || 'me'], about: turn.about, level: turn.answer.level, at: turn.at,
    items: (same.length ? same : [turn]).map((x) => ({ own: x.q, en: x.answer.question_en, lang: x.lang })) });
} }, icon('clipboard-list'), t('doc.button'));

/* Asking */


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
  if (location.hash === '#/ask') render(); else go('ask');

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

const startListening = () => dictate((text) => submit(text, { spoken: true }));

/* Pages */

const topicTile = (x) => h('button', { class: 'topic', type: 'button', onclick: () => submit(t(`topic.${x.id}.ask`)) }, icon(x.icon), h('span', {}, t(`topic.${x.id}`)));

const forWhom = () => h('fieldset', { class: 'people' }, h('legend', { class: 'sr' }, t('for.title')), PEOPLE.map((p) => h('label', {},
  h('input', { type: 'radio', name: 'who', checked: who === p, onchange: () => { who = p; } }), h('span', {}, t(`for.${p}`)))));

function strip() {
  const text = !navigator.onLine ? t('err.offline') : !reachable ? t('conn.server') : '';
  return h('div', { id: 'strip', role: 'status' }, text && h('p', {}, icon('wifi-off'), h('span', {}, text),
    isNative && navigator.onLine && h('a', { href: '#/settings' }, t('nav.settings'))));
}
const refreshStrip = () => document.getElementById('strip')?.replaceWith(strip());
// The free host sleeps when nobody uses it and needs about a minute to wake, so after a first miss wait once more.
const checkServer = () => health().catch((e) => { reachable = false; refreshStrip(); if (!navigator.onLine || (isNative && !serverUrl())) throw e; return health(90000); })
  .then(() => { reachable = true; }, () => { reachable = false; }).then(refreshStrip);

const title = (text) => h('h1', {}, text);

function pageHome() {
  const me = person('me'), tile = (cls, href, name, key, sub) => h('a', { class: `b ${cls}`, href }, icon(name), h('b', {}, t(key)), sub && h('small', {}, t(sub)));
  return h('div', { class: 'home' }, strip(),
    h('div', { class: 'hello' }, h('a', { class: 'face', href: '#/me', 'aria-label': t('nav.me') }, me.name ? [...me.name][0].toUpperCase() : icon('user-round')), h('h1', {}, me.name ? t('home.hello.n', { n: me.name }) : t('home.hello')),
      h('button', { class: 'pill', type: 'button', 'aria-label': t('set.language'), onclick: pickLanguage }, icon('languages'), h('span', {}, t('set.language')))),
    h('section', { class: 'hero' }, bodyView({ still: true, tag: false }), h('div', {}, h('h2', {}, t('home.start')), h('p', {}, t('home.start.sub')),
      h('a', { class: 'btn neel', href: '#/assess/new' }, icon('clipboard-plus'), t('ob.start')), state.draft && h('a', { class: 'btn', href: '#/assess' }, icon('rotate-ccw'), t('home.continue')),
      h('a', { class: 'textlink', href: '#/body' }, t('b.title'), icon('chevron-right')), h('a', { class: 'textlink', href: '#/example' }, t('home.example'), icon('chevron-right')))),
    h('button', { class: 'b sosline', type: 'button', onclick: openCalls }, icon('siren'), h('b', {}, t('home.emergency')), h('small', {}, '112 · 108')),
    h('div', { class: 'grid' }, tile('', '#/ask', 'mic', 'home.ask'), tile('', '#/records', 'clipboard-list', 'home.records'), tile('', '#/rx', 'pill', 'home.rx'), tile('', '#/doctor', 'stethoscope', 'home.doctor'),
      tile('', '#/hospital', 'hospital', 'home.hospital'), tile('', '#/aid', 'shield-plus', 'nav.aid'), tile('wide', '#/check', 'triangle-alert', 'check.title')));
}
const pickLanguage = () => { const dialog = sheet(t('set.language'), languages(async (code) => { save({ lang: code }); await useLanguage(code); dialog.close(); render(); })); };

/** The body by itself: turn it, look inside, and start a health check from any part. */
function pageBody() {
  let part = '', side = '';
  const start = h('a', { class: 'btn neel wide', href: '#/assess/new' }, icon('clipboard-plus'), t('b.check')), holder = h('div', {});
  const set = (id, s) => { part = id; side = s || ''; start.href = part ? `#/assess/part-${part}${side ? `-${side}` : ''}` : '#/assess/new'; holder.replaceChildren(partList(part, side, (a, b) => { set(a, b); view.show(a, b); })); };
  const view = bodyView({ onpick: set });
  set('', '');
  return h('div', { class: 'page bodypage' }, backTo('home'), title(t('b.title')), view, holder, start, h('p', { class: 'note' }, t('set.credit')));
}

function pageAsk() {
  if (thread.length) {
    return h('div', { class: 'page' }, h('div', { class: 'thread' }, thread.map(drawTurn)), h('div', { class: 'dock' }, composer(true)));
  }
  return h('div', { class: 'page asking' }, strip(), title(t('home.title')), h('p', { class: 'lead' }, t('home.sub')), forWhom(),
    h('button', { class: 'mic-card', type: 'button', onclick: startListening }, h('span', { class: 'mic' }, icon('mic')), h('b', {}, t('home.speak'))),
    composer(false), h('h2', { class: 'sub' }, t('topics.title')), h('div', { class: 'topics' }, content.topics.map(topicTile)));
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
  return h('div', { class: 'page' }, h('h1', {}, t('aid.title')), h('p', { class: 'lead' }, t('aid.sub')),
    h('a', { class: 'option', href: '#/check' }, icon('triangle-alert'), h('span', {}, t('check.title'), h('small', {}, t('check.sub'))), icon('chevron-right')), tiles(true),
    h('h2', { class: 'sub' }, t('aid.other')), tiles(false));
}

function pagePast() {
  const open = (p) => { thread = [{ ...p }]; who = p.who || 'me'; go('ask'); };
  return h('div', { class: 'page' }, backTo('records'), h('h1', {}, t('hist.title')), state.past.length
    ? h('div', { style: 'margin-top:1rem' }, state.past.map((p) => h('button', { class: 'past', type: 'button', onclick: () => open(p) },
      h('i', { class: `dot ${p.answer.level}` }), h('span', {}, p.q), icon('chevron-right'))))
    : h('p', { class: 'lead' }, t('hist.empty')));
}


let editing = 'me';
function aboutPeople(toggle, profile, conditions, names) {
  const p = person(editing);
  return h('section', { class: 'group', id: 'people' }, h('h2', {}, t('set.about.me')), h('p', { class: 'note' }, t('set.about.me.sub')),
    h('fieldset', { class: 'people' }, h('legend', { class: 'sr' }, t('set.about.me')), PEOPLE.map((x) => h('label', {}, h('input', { type: 'radio', name: 'editing', checked: editing === x, onchange: () => { editing = x; const next = aboutPeople(toggle, profile, conditions, names); document.getElementById('people').replaceWith(next); next.querySelector('input:checked').focus(); } }), h('span', {}, t(`for.${x}`))))),
    h('label', { class: 'field stack' }, t('as.name'), h('input', { class: 'text', maxlength: 60, autocomplete: 'off', value: p.name, onchange: (e) => profile({ name: e.target.value.trim() }) })),
    editing === 'me' && h('label', { class: 'field stack' }, t('as.city'), h('input', { class: 'text', maxlength: 60, value: state.city, onchange: (e) => save({ city: e.target.value.trim() }) })),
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
  const wipe = () => {
    const dialog = sheet(t('set.wipe.ask'), h('button', { class: 'btn call', type: 'button', onclick: async () => { save({ past: [], checks: [], draft: null, people: {}, city: '' }); thread = []; await wipeFiles().catch(() => {}); dialog.close(); toast(t('set.wiped')); render(); } }, t('yes')), h('button', { class: 'btn wide', type: 'button', onclick: () => dialog.close() }, t('no')));
  };
  if (isNative) test();
  return h('div', { class: 'page' }, h('h1', { style: 'margin-bottom:1rem' }, t('nav.me')),
    h('div', { class: 'grid' }, [['records', 'clipboard-list', 'home.records'], ['rx', 'pill', 'home.rx']].map(([to, i, k]) => h('a', { class: 'b', href: `#/${to}` }, icon(i), h('b', {}, t(k))))),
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
      h('button', { class: 'btn', type: 'button', onclick: wipe }, icon('trash-2'), t('set.wipe')),
      installer && h('button', { class: 'btn neel', type: 'button', onclick: () => installer.prompt() }, icon('plus'), t('set.install'))),
    h('section', { class: 'group' }, h('h2', {}, t('set.about')), h('p', {}, t('set.about.text')), h('p', { class: 'note' }, t('set.privacy')), h('p', { class: 'note' }, t('set.credit'))));
}

function welcome() {
  app.replaceChildren(h('div', { class: 'welcome' }, h('div', {}, h('header', {}, h('img', { src: 'icons/mark.svg', alt: '' }), h('h1', {}, 'Aarogya')),
    languages(async (code) => { save({ lang: code }); await useLanguage(code); render(); }))));
}

let slide = 1;
function onboarding() {
  const done = () => { save({ seen: true }); render(); };
  const art = slide === 1 ? h('div', { class: 'art words', 'aria-hidden': 'true' }, ['ಕನ್ನಡ', 'తెలుగు', 'தமிழ்', 'हिन्दी', 'മലയാളം', 'English'].map((x) => h('span', {}, x)), h('i', { class: 'mic' }, icon('mic')))
    : slide === 2 ? h('div', { class: 'art' }, bodyView({ still: true, part: 'nose', tag: false })) : h('div', { class: 'art help', 'aria-hidden': 'true' }, [['hand-heart', 'rs.care'], ['triangle-alert', 'rs.warn'], ['stethoscope', 'rs.when']].map(([i, k]) => h('p', {}, icon(i), t(k))));
  app.replaceChildren(h('main', { class: 'onboard' }, h('button', { class: 'quiet', type: 'button', onclick: done }, t('ob.skip')), art,
    h('div', {}, h('h1', {}, t(`ob.${slide}`)), h('p', { class: 'lead' }, t(`ob.${slide}.sub`)), h('p', { class: 'dots', 'aria-label': `${slide} / 3`, role: 'img' }, [1, 2, 3].map((x) => h('i', { class: x === slide ? 'on' : '' }))),
      h('button', { class: 'btn neel wide', type: 'button', onclick: () => { if (slide === 3) done(); else { slide += 1; onboarding(); } } }, t(slide === 3 ? 'ob.start' : 'ob.next')))));
  scrollTo(0, 0);
}

const resize = () => {
  document.documentElement.style.setProperty('--scale', state.size);
  document.documentElement.dataset.text = Number(state.size) > 1 ? 'big' : '';
};

const PAGES = { home: pageHome, assess: pageAssess, result: pageResult, example: pageExample, body: pageBody, ask: pageAsk, check: pageCheck, aid: pageAid, records: pageRecords, rx: pageRx, doctor: pageDoctor, hospital: pageHospital, past: pagePast, me: pageSettings, settings: pageSettings };
const TAB = { check: 'aid', past: 'me', records: 'me', rx: 'me', settings: 'me', example: 'home', result: 'assess', body: 'home', doctor: 'home', hospital: 'home' };

function render() {
  if (!state.lang) { welcome(); return; }
  if (!state.seen && !state.past.length && !location.hash) { onboarding(); return; }
  const [asked, arg] = location.hash.replace(/^#\//, '').split('/').filter(Boolean);
  const page = PAGES[asked] ? asked : 'home', tab = TAB[page] || page;
  app.replaceChildren(h('div', { class: 'shell', 'data-page': page },
    h('header', { class: 'top' }, h('a', { class: 'brand', href: '#/home' }, h('img', { src: 'icons/mark.svg', alt: '' }), h('span', {}, t('app'))),
      page === 'ask' && thread.length > 0 && h('button', { class: 'pill', type: 'button', 'aria-label': t('new'), onclick: () => { silence(); thread = []; who = 'me'; render(); } }, icon('plus')),
      page === 'ask' && !thread.length && state.past.length > 0 && h('a', { class: 'pill', href: '#/past', 'aria-label': t('hist.title') }, icon('history')),
      h('button', { class: 'pill sos', type: 'button', 'aria-label': `112, 108. ${t('call.title')}`, onclick: openCalls }, icon('phone'), '112 · 108')),
    h('main', {}, PAGES[page](arg)),
    h('nav', { class: 'nav' }, h('div', {}, [['home', 'house'], ['ask', 'mic'], ['assess', 'clipboard-plus', 'nav.health'], ['aid', 'shield-plus'], ['me', 'user-round']]
      .map(([id, name, key]) => h('a', { href: `#/${id}`, 'aria-current': tab === id ? 'page' : null }, icon(name), h('span', {}, t(key || `nav.${id}`))))))));
  if (page === 'ask' && thread.length) document.getElementById(thread.at(-1).id)?.scrollIntoView();
  else scrollTo(0, 0);
}

async function start() {
  resize();
  await load();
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
