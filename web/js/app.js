import { ApiError, ask, health, isNative, serverUrl } from './api.js';
import { begin, forget, noticed, pageAssess, pageExample, pageResult } from './assess.js';
import { bodyView, partList, searchBox } from './bodyview.js';
import { h, icon, toast } from './dom.js';
import { isPlace } from './regions.js';
import { pageDoctor, pageHospital, pageRecords, pageRx, wipeFiles } from './records.js';
import { person, remember, save, state } from './store.js';
import { classify, offlineGuide } from './triage.js';
import { PATIENT, backTo, band, callButton, content, dictate, english, go, guide, guideBody, guideText, LANGS, day, languages, lines, list, listenButton, load, newId, openCalls, openNote, rules, section, sendText, sheet, stopListening, t, telHref, trail, useLanguage } from './ui.js';
import { silence } from './voice.js';

const app = document.getElementById('app');
let thread = []; // turns on screen: { id, q, lang, level, answer | error | stage }
let installer = null;
let typing = ''; // a question that is not sent yet
let who = 'me'; // not saved, so the next question is never about the wrong person
let reachable = !state.off; // the last known answer, so the notice is there from the start and the page does not jump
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
  const stop = new AbortController();
  turn.cancel = () => { turn.dead = true; stop.abort(); thread = thread.filter((x) => x !== turn); typing ||= q; render(); };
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
      }, (event) => { turn.stage = event.stage; turn.level = event.level; update(turn); }, stop.signal);
    } catch (e) {
      // No answer from the server, but the phone knows a guide for this problem.
      const known = offlineGuide(rules, q);
      if (known) turn.answer = { kind: 'guide', level: { red: 'yellow', yellow: 'yellow' }[local.level] || 'info', guide: known, if_now: local.level === 'red' };
      else turn.error = e instanceof ApiError ? e.code : 'server';
    }
  }
  if (turn.dead) return;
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
    a.doctor.length > 0 && h('div', { class: 'alert' }, section(t('ans.doctor'), '', 'stethoscope', a.doctor)),
    section(t('ans.do'), 'yes', 'check', a.do), section(t('ans.avoid'), 'stop', 'x', a.avoid),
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
      h('div', { class: 'progress', 'aria-hidden': 'true' }, STAGES.map((s, i) => h('i', { class: i <= STAGES.indexOf(turn.stage) ? 'on' : '' }))),
      h('button', { class: 'quiet', type: 'button', onclick: turn.cancel }, t('mic.cancel')));
  }
  const next = turn === thread.at(-1) && turn.answer?.ask?.length
    ? h('div', { class: 'asks' }, h('h2', { class: 'note' }, t('ans.ask')), turn.answer.ask.map(askRow)) : null;
  return h('section', { id: turn.id, class: 'thread', style: 'padding:0;scroll-margin-top:4.5rem' }, h('p', { class: 'said' }, turn.who && turn.who !== 'me' && h('small', {}, t(`for.${turn.who}`)), turn.q), reply, next);
}

const askRow = (q) => h('button', { class: 'ask-row', type: 'button', onclick: () => submit(q) }, h('span', {}, q), icon('chevron-right'));

function composer(withMic) {
  const box = h('textarea', { rows: 1, maxlength: 600, placeholder: t('home.type'), 'aria-label': t('home.type'), enterkeyhint: 'send', value: typing, oninput: () => { typing = box.value; } });
  const send = () => { const q = box.value; box.value = typing = ''; submit(q); };
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
  return h('form', { class: 'composer', onsubmit: (e) => { e.preventDefault(); send(); } },
    withMic && h('button', { class: 'round gold', type: 'button', 'aria-label': t('home.speak'), onclick: startListening }, icon('mic')),
    box, h('button', { class: 'round', type: 'submit', 'aria-label': t('send') }, icon('send-horizontal')));
}

const startListening = () => dictate((text) => submit(text, { spoken: true }));

/* Pages */

const topicTile = (x) => h('button', { class: 'topic', type: 'button', onclick: () => submit(t(`topic.${x.id}.ask`)) }, icon(x.icon), h('span', {}, t(`topic.${x.id}`)));
const nameOf = (lang) => LANGS.find(([c]) => c === lang)?.[1] || 'English';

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
  .then(() => { reachable = true; }, () => { reachable = false; }).then(() => { if (navigator.onLine && !!state.off === reachable) save({ off: !reachable }); refreshStrip(); });

const title = (text) => h('h1', {}, text);

/** One line in a list: a picture, words, and where it leads. */
const row = (href, name, text, sub, cls = '') => h('a', { class: `option ${cls}`, href }, icon(name), h('span', {}, text, sub && h('small', {}, sub)), icon('chevron-right'));
const reopen = (p) => { thread = [{ ...p }]; who = p.who || 'me'; go('ask'); };

function pageHome() {
  const me = person('me'), hour = new Date().getHours();
  const hello = t(hour < 12 ? 'home.morning' : hour < 17 ? 'home.afternoon' : 'home.evening');
  const quick = (href, name, key) => h('a', { class: 'quick', href }, icon(name), h('b', {}, t(key)));
  const recent = [...state.checks.map((c) => ({ at: c.at, text: c.concern, level: c.level, href: `#/result/${c.id}`, pic: 'clipboard-list' })), ...state.past.map((p) => ({ at: p.at, text: p.q, level: p.answer.level, open: () => reopen(p), pic: 'message-circle-heart' }))].sort((a, b) => b.at - a.at).slice(0, 3);
  return h('div', { class: 'home' }, strip(),
    h('div', { class: 'hello' }, h('h1', {}, me.name ? `${hello}, ${me.name}` : hello), h('p', {}, t('home.feel'))),
    h('section', { class: 'hero' },
      h('div', { class: 'hero-words' }, h('h2', {}, t('home.start')), h('p', {}, t('home.body')),
        h('a', { class: 'btn neel', href: '#/assess/new' }, t('ob.start'), icon('arrow-right')), h('a', { class: 'btn', href: '#/body' }, t('b.title')),
        state.draft && h('a', { class: 'textlink', href: '#/assess' }, icon('rotate-ccw'), t('home.continue'))),
      bodyView({ peek: true, tag: false, onpick: (id, s) => go(`body/${[id, s].filter(Boolean).join('-')}`) })),
    h('div', { class: 'askbar' }, h('a', { href: '#/ask' }, h('b', {}, t('home.ask')), h('small', {}, t('home.sub'))), h('button', { class: 'orb small', type: 'button', 'aria-label': t('home.speak'), onclick: startListening }, icon('mic'))),
    h('section', { class: 'quicks' }, h('h2', { class: 'sub' }, t('home.quick')), h('div', { class: 'grid' }, quick('#/check', 'shield-alert', 'check.title'), quick('#/aid', 'bandage', 'nav.aid'),
      quick('#/hospital', 'hospital', 'home.hospital'), quick('#/doctor', 'stethoscope', 'home.doctor'), quick('#/rx', 'pill', 'home.rx'), quick('#/records', 'clipboard-list', 'home.records'))),
    h('section', { class: 'recent' }, recent.length > 0 && [h('h2', { class: 'sub' }, t('home.recent')), recent.map((r) => h(r.href ? 'a' : 'button', { class: 'record', href: r.href, type: r.href ? null : 'button', onclick: r.open }, icon(r.pic), h('span', {}, h('b', {}, r.text), h('small', {}, `${day(r.at)} · ${t(`level.${r.level}`)}`)), icon('chevron-right')))],
      h('a', { class: 'textlink', href: '#/example' }, icon('file-text'), t('home.example'))));
}
const pickLanguage = () => { const dialog = sheet(t('set.language'), languages(async (code) => { save({ lang: code }); await useLanguage(code); dialog.close(); render(); })); };

/** The body by itself: turn it, look inside, and start a health check from any part. */
function pageBody(arg = '') {
  let [part, side = ''] = arg.split('-'), marks = [];
  if (!isPlace(part)) { part = ''; side = ''; }
  const holder = h('div', { class: 'sheetlike' });
  const start = () => begin(part, side, marks);
  const draw = () => holder.replaceChildren(...[partList(part, side, (a, b) => { set(a, b); view.show(a, b); }),
    part && h('p', { class: 'ask' }, t('b.feel')), part && h('div', { class: 'picks chips', role: 'group', 'aria-label': t('b.feel') }, noticed(part).slice(0, 8).map((k) => h('button', { class: 'pick', type: 'button', 'aria-pressed': 'false', onclick: (e) => { marks = marks.includes(k) ? marks.filter((x) => x !== k) : [...marks, k]; e.currentTarget.setAttribute('aria-pressed', String(marks.includes(k))); } }, h('span', {}, t(k))))),
    h('button', { class: 'btn neel wide', type: 'button', onclick: start }, t(part ? 'b.check' : 'home.start'), icon('arrow-right'))].filter(Boolean));
  const set = (id, s) => { part = id; side = s || ''; marks = []; draw(); };
  const view = bodyView({ part, side, onpick: set });
  draw();
  const help = h('button', { class: 'round pale', type: 'button', 'aria-label': t('b.hint'), onclick: () => sheet(t('b.title'), h('p', {}, t('b.help')), h('p', { class: 'hint' }, icon('info'), h('span', {}, t('b.model'))), h('p', { class: 'note' }, t('set.credit'))) }, icon('circle-question-mark'));
  return h('div', { class: 'page bodypage' }, h('div', { class: 'headrow' }, h('a', { class: 'round pale', href: '#/home', 'aria-label': t('back') }, icon('chevron-left')), title(t('b.title')), help), view, holder, h('p', { class: 'note' }, t('b.model')));
}

function pageAsk(id) {
  const old = id && state.past.find((p) => p.id === id); // an earlier question, opened from the health history
  if (old) { thread = [{ ...old }]; who = old.who || 'me'; }
  if (id) history.replaceState(null, '', '#/ask');
  if (thread.length) {
    return h('div', { class: 'page' }, h('div', { class: 'thread' }, thread.map(drawTurn)), h('div', { class: 'dock' }, composer(true)));
  }
  return h('div', { class: 'page asking' }, strip(), title(t('home.title')), h('p', { class: 'lead' }, t('home.sub')),
    h('p', { class: 'ask' }, t('for.title')), forWhom(),
    h('div', { class: 'mic-card' }, h('button', { class: 'pill', type: 'button', onclick: pickLanguage, 'aria-label': `${t('set.language')}: ${nameOf(state.lang)}` }, icon('languages'), nameOf(state.lang), icon('chevron-down')),
      h('button', { class: 'orb', type: 'button', 'aria-label': t('home.speak'), onclick: startListening }, icon('mic')), h('b', { 'aria-hidden': 'true' }, t('home.speak'))),
    composer(false), h('h2', { class: 'sub' }, t('topics.title')), h('div', { class: 'topics' }, content.topics.map(topicTile)),
    state.past.length > 0 && h('a', { class: 'textlink', href: '#/past' }, icon('history'), t('hist.title')));
}

function pageCheck(group) {
  if (!group || !content.signs[group]) {
    const icons = { newborn: 'baby', child: 'person-standing', pregnant: 'heart-handshake', adult: 'user-round' };
    return h('div', { class: 'page' }, h('h1', {}, t('check.title')), h('p', { class: 'lead' }, t('check.sub')),
      h('h2', { class: 'sub' }, t('check.who')),
      h('div', { class: 'tiles who4' }, Object.keys(content.signs).map((w) => h('a', { class: 'tile', href: `#/check/${w}` }, icon(icons[w]), h('span', {}, t(`check.${w}`))))));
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
    const urgent = guide(id).urgent;
    return h('div', { class: 'page guide' }, h('a', { class: 'back', href: '#/aid' }, icon('chevron-left'), t('nav.aid')),
      h('div', { class: `topic-head${urgent ? ' urgent-head' : ''}` }, icon(guide(id).icon), h('h1', {}, t(`g.${id}.title`))),
      urgent && callButton(id === 'crisis' ? '14416' : '108'),
      h('div', { class: 'row' }, listenButton(guideText(id)), h('span', { class: 'badge' }, icon('wifi-off'), t('aid.sub'))), guideBody(id, 'h2'));
  }
  const tiles = (urgent) => h('div', { class: 'tiles' }, content.guides.filter((g) => g.urgent === urgent)
    .map((g) => h('a', { class: `tile${urgent ? ' urgent' : ''}`, href: `#/aid/${g.id}` }, icon(g.icon), h('span', {}, t(`g.${g.id}.title`)))));
  const none = h('p', { class: 'note', hidden: true, role: 'status' }, t('search.none'));
  const page = h('div', { class: 'page' }, h('h1', {}, t('aid.title')), h('p', { class: 'lead' }, h('span', { class: 'badge' }, icon('wifi-off'), t('aid.sub'))),
    searchBox((q) => { let n = 0; page.querySelectorAll('.tile').forEach((x) => { x.hidden = !x.textContent.toLowerCase().includes(q); n += !x.hidden; }); page.querySelectorAll('.tiles').forEach((x) => { const off = ![...x.children].some((y) => !y.hidden); x.hidden = off; x.previousElementSibling.matches('.sub') && (x.previousElementSibling.hidden = off); }); none.hidden = n > 0; }),
    row('#/check', 'shield-alert', t('check.title'), t('check.sub'), 'lead-row'), none, h('h2', { class: 'sub' }, t('level.red')), tiles(true), h('h2', { class: 'sub' }, t('aid.other')), tiles(false));
  return page;
}

/** Earlier questions, by day, with a search and a way to delete one. */
function pagePast() {
  const none = h('p', { class: 'note', hidden: true, role: 'status' }, t('search.none')), box = h('div', { class: 'days' });
  const fill = (q = '') => {
    const found = state.past.filter((p) => p.q.toLowerCase().includes(q)), days = Map.groupBy ? Map.groupBy(found, (p) => day(p.at)) : found.reduce((m, p) => m.set(day(p.at), [...(m.get(day(p.at)) || []), p]), new Map());
    none.hidden = found.length > 0;
    box.replaceChildren(...[...days].map(([when, items]) => h('section', {}, h('h2', { class: 'when' }, when === day(Date.now()) ? t('hist.today') : when), items.map((p) => h('div', { class: 'record' }, h('i', { class: `dot ${p.answer.level}` }),
      h('button', { type: 'button', class: 'record-main', onclick: () => reopen(p) }, h('b', {}, p.q), h('small', {}, `${t(`for.${p.who || 'me'}`)} · ${t(`level.${p.answer.level}`)}`)),
      h('button', { class: 'round pale', type: 'button', 'aria-label': `${t('rx.delete')}: ${p.q}`, onclick: () => { const d = sheet(t('hist.delete'), h('p', { class: 'said' }, p.q), h('button', { class: 'btn call', type: 'button', onclick: () => { save({ past: state.past.filter((x) => x !== p) }); d.close(); render(); } }, t('yes')), h('button', { class: 'btn wide', type: 'button', onclick: () => d.close() }, t('no'))); } }, icon('trash-2')))))));
  };
  fill();
  return h('div', { class: 'page' }, backTo('records'), h('h1', {}, t('hist.title')), state.past.length ? [searchBox(fill), none, box]
    : h('div', { class: 'empty' }, icon('history'), h('p', {}, t('hist.empty')), h('a', { class: 'btn neel', href: '#/ask' }, icon('mic'), t('home.ask'))));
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

function pageSettings(arg) {
  const toggle = (label, checked, onchange) => h('label', { class: 'field' }, label, h('input', { type: 'checkbox', checked, onchange }));
  const profile = (change) => save({ people: { ...state.people, [editing]: { ...person(editing), ...change } } });
  const conditions = ['diabetes', 'bp', 'heart', 'asthma', 'kidney'];
  const names = { bp: 'high blood pressure', heart: 'heart disease', kidney: 'kidney disease' };
  const status = h('p', { class: 'note' });
  const test = () => { status.textContent = '…'; health().then(() => { reachable = true; status.textContent = t('set.connected'); }, () => { reachable = false; status.textContent = t('set.notconnected'); }); };
  const address = h('input', { class: 'text', type: 'url', value: serverUrl(), placeholder: 'http://192.168.1.5:8765', 'aria-label': t('set.server') });
  const clear = () => {
    const dialog = h('dialog', {}, h('div', { class: 'sheet' }, h('h2', {}, t('set.clear.ask')),
      h('button', { class: 'btn call', type: 'button', onclick: () => { save({ past: [] }); thread = []; typing = ''; dialog.close(); toast(t('set.cleared')); } }, t('yes')),
      h('button', { class: 'btn wide', type: 'button', onclick: () => dialog.close() }, t('no'))));
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog); dialog.showModal();
  };
  const wipe = () => {
    const dialog = sheet(t('set.wipe.ask'), h('button', { class: 'btn call', type: 'button', onclick: async () => { save({ past: [], checks: [], draft: null, people: {}, city: '' }); thread = []; typing = ''; who = 'me'; forget(); const gone = await wipeFiles().then(() => true, () => false); dialog.close(); toast(t(gone ? 'set.wiped' : 'set.wipe.fail')); render(); } }, t('yes')), h('button', { class: 'btn wide', type: 'button', onclick: () => dialog.close() }, t('no')));
  };
  const group = (...x) => h('section', { class: 'group' }, x);
  const choose = (name, options, now, onpick) => h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name }, options.map(([v, text, pic]) => h('label', { class: 'choice' },
    h('input', { type: 'radio', name, checked: now === v, onchange: () => onpick(v) }), pic && icon(pic), h('span', {}, text))));
  // Each part has its own page, so no page is long. `titles` is also the list on the first page.
  const parts = {
    family: ['users', 'set.family', () => [aboutPeople(toggle, profile, conditions, names)]],
    language: ['languages', 'set.language', () => [languages(async (code) => { save({ lang: code }); await useLanguage(code); render(); })]],
    sound: ['volume-2', 'set.sound', () => [group(toggle(t('set.voice'), state.voice, (e) => save({ voice: e.target.checked })), toggle(t('set.slow'), state.slow, (e) => save({ slow: e.target.checked })), h('div', {}, listenButton(t('ob.3.sub'))))]],
    look: ['type', 'set.look', () => [group(h('h2', {}, t('set.text')), choose(t('set.text'), [['1', t('set.small')], ['1.2', t('set.big')], ['1.4', t('set.bigger')], ['1.8', '2×']], state.size, (v) => { save({ size: v }); resize(); }), h('p', { class: 'sample' }, t('set.sample'))),
      group(h('h2', {}, t('set.colours')), choose(t('set.colours'), [['', t('set.auto'), 'smartphone'], ['light', t('set.light'), 'sun'], ['dark', t('set.dark'), 'moon']], state.theme, (v) => { save({ theme: v }); window.paint(v); }))]],
    data: ['lock', 'set.data', () => [group(h('p', {}, t('set.privacy')), h('p', {}, h('b', {}, `${t('home.rx')}: `), t('rx.local'))),
      h('section', { class: 'group danger' }, h('button', { class: 'btn', type: 'button', onclick: clear }, icon('trash-2'), t('set.clear')), h('button', { class: 'btn risky', type: 'button', onclick: wipe }, icon('trash-2'), t('set.wipe')))]],
    ...(isNative && { server: ['wifi-off', 'set.server', () => { test(); return [group(h('p', { class: 'note' }, t('set.server.sub')), address, h('div', { class: 'row' }, h('button', { class: 'btn neel', type: 'button', onclick: () => {
      const url = address.value.trim(); save({ server: url && !/^https?:\/\//.test(url) ? `http://${url}` : url }); address.value = serverUrl(); test();
    } }, t('set.save'))), status)]; }] }),
    about: ['info', 'set.about', () => [group(h('p', {}, t('set.about.text')), h('p', { class: 'hint' }, icon('info'), h('span', {}, t('ans.note')))), group(h('h2', {}, t('set.sources')), h('ul', { class: 'plain', lang: 'en' }, [...new Map(content.guides.map((g) => [g.source, new URL(g.url).origin])), ].map(([name, url]) => h('li', {}, h('a', { href: url, target: '_blank', rel: 'noopener' }, name)))))]],
    licences: ['file-text', 'set.licences', () => [group(h('p', {}, t('set.credit')), h('p', { class: 'note' }, t('b.model')), h('ul', { class: 'plain', lang: 'en' }, ['three.js: MIT License', 'Lucide icons: ISC License', 'Plus Jakarta Sans, Inter, Noto Sans: SIL Open Font License 1.1', 'BodyParts3D: CC Attribution 4.0 International, joined and thinned for phones'].map((x) => h('li', {}, x))))]],
  };
  const open = parts[arg];
  if (open) return h('div', { class: 'page' }, backTo('me', 'nav.me'), h('h1', {}, t(open[1])), h('div', { class: 'stackup' }, open[2]()));
  const me = person('me'), rows = (...keys) => h('div', { class: 'rows' }, keys.filter((k) => parts[k]).map((k) => row(`#/me/${k}`, parts[k][0], t(parts[k][1]), k === 'language' && nameOf(state.lang))));
  return h('div', { class: 'page' }, h('h1', {}, t('nav.me')),
    h('a', { class: 'me-card', href: '#/me/family' }, h('i', { class: 'face' }, me.name ? [...me.name][0].toUpperCase() : icon('user-round')), h('span', {}, h('b', {}, me.name || t('for.me')), h('small', {}, [me.age && `${t('set.age')} ${me.age}`, me.sex && t(`sex.${me.sex}`)].filter(Boolean).join(' · ') || t('set.profile'))), icon('pencil')),
    h('div', { class: 'rows' }, row('#/records', 'clipboard-list', t('home.records')), row('#/rx', 'pill', t('home.rx')), row('#/past', 'history', t('hist.title'))),
    rows('family', 'language', 'sound', 'look'), rows('data', 'server', 'about', 'licences'),
    installer && h('button', { class: 'btn neel wide', type: 'button', onclick: () => installer.prompt() }, icon('plus'), t('set.install')));
}

/** First opening: the phone's own language is suggested, and nothing is chosen until Continue. */
function welcome() {
  const own = (navigator.languages || []).map((l) => l.slice(0, 2).toLowerCase()).map((l) => (l === 'or' ? 'od' : l)).find((l) => LANGS.some(([c]) => c === l)) || 'en';
  let now = '';
  const next = h('button', { class: 'btn neel wide', type: 'button', onclick: async () => { save({ lang: now }); await useLanguage(now); render(); } });
  const list = languages((code) => choose(code)), sub = h('p', {});
  const choose = async (code) => {
    now = code; list.querySelectorAll('.lang').forEach((b, i) => b.setAttribute('aria-pressed', String(LANGS[i][0] === code)));
    await useLanguage(code); if (now !== code) return;
    sub.textContent = t('lang.sub'); next.replaceChildren(t('continue'), icon('arrow-right'));
  };
  choose(own);
  app.replaceChildren(h('main', { class: 'welcome' }, h('div', {}, h('header', {}, h('img', { src: 'icons/mark.svg', alt: '' }), h('h1', {}, 'Aarogya'), sub), list, h('div', { class: 'sticky' }, next))));
}

let slide = 1;
function onboarding() {
  const done = () => { save({ seen: true }); render(); };
  let body;
  const art = slide === 1 ? h('div', { class: 'art words', 'aria-hidden': 'true' }, ['ಕನ್ನಡ', 'తెలుగు', 'தமிழ்', 'हिन्दी', 'മലയാളം', 'English'].map((x) => h('span', {}, x)), h('i', { class: 'orb' }, icon('mic')))
    : slide === 2 ? h('div', { class: 'art' }, body = bodyView({ peek: true, tag: true, onpick: (id, s) => { clearTimeout(tour); body.show(id, s); } }))
      : h('div', { class: 'art help' }, [['clipboard-list', 'rs.care'], ['triangle-alert', 'rs.warn'], ['stethoscope', 'rs.when']].map(([i, k]) => h('p', {}, icon(i), h('span', {}, t(k)))));
  const tour = slide === 2 && setTimeout(() => art.isConnected && body.show('knee', 'left'), 2200); // one short example; then it is theirs to try
  app.replaceChildren(h('main', { class: 'onboard' }, h('div', { class: 'headrow' }, slide > 1 ? h('button', { class: 'round pale', type: 'button', 'aria-label': t('back'), onclick: () => { slide -= 1; onboarding(); } }, icon('chevron-left')) : h('i', {}), h('button', { class: 'quiet', type: 'button', onclick: done }, t('ob.skip'))), art,
    h('div', {}, h('p', { class: 'dots', 'aria-label': `${slide} / 3`, role: 'img' }, [1, 2, 3].map((x) => h('i', { class: x === slide ? 'on' : '' }))), h('h1', {}, t(`ob.${slide}`)), h('p', { class: 'lead' }, slide === 2 ? t('ob.try') : t(`ob.${slide}.sub`)),
      h('button', { class: 'btn neel wide', type: 'button', onclick: () => { if (slide === 3) done(); else { slide += 1; onboarding(); } } }, t(slide === 3 ? 'ob.start' : 'ob.next'), icon('arrow-right')))));
  scrollTo(0, 0);
}

const resize = () => {
  document.documentElement.style.setProperty('--scale', state.size);
  document.documentElement.dataset.text = Number(state.size) > 1.5 ? 'big huge' : Number(state.size) > 1 ? 'big' : '';
};

const PAGES = { home: pageHome, assess: pageAssess, result: pageResult, example: pageExample, body: pageBody, ask: pageAsk, check: pageCheck, aid: pageAid, records: pageRecords, rx: pageRx, doctor: pageDoctor, hospital: pageHospital, past: pagePast, me: pageSettings, settings: pageSettings };
const TAB = { check: 'aid', settings: 'me', example: 'home', result: 'assess', body: 'home', doctor: 'home', hospital: 'home' };

let shown = ''; // the page on screen
function render() {
  if (!state.lang) { welcome(); return; }
  if (!state.seen && !state.past.length && !location.hash) { onboarding(); return; }
  document.documentElement.classList.remove('locked');
  const [asked, arg] = location.hash.replace(/^#\//, '').split('/').filter(Boolean);
  const page = PAGES[asked] ? asked : 'home', tab = ['past', 'records', 'rx'].includes(page) ? trail.from : TAB[page] || page;
  if (page === 'home' || page === 'me') trail.from = page;
  app.replaceChildren(h('div', { class: 'shell', 'data-page': page },
    h('header', { class: 'top' }, h('a', { class: 'brand', href: '#/home', 'aria-label': t('app') }, h('img', { src: 'icons/mark.svg', alt: '' }), h('span', {}, t('app'))),
      page === 'home' && h('button', { class: 'pill lang-pill', type: 'button', 'aria-label': `${t('set.language')}: ${nameOf(state.lang)}`, onclick: pickLanguage }, icon('languages'), h('span', {}, nameOf(state.lang))),
      page === 'ask' && thread.length > 0 && h('button', { class: 'pill', type: 'button', 'aria-label': t('new'), onclick: () => { silence(); thread = []; who = 'me'; render(); } }, icon('plus')),
      page === 'ask' && !thread.length && state.past.length > 0 && h('a', { class: 'pill', href: '#/past', 'aria-label': t('hist.title') }, icon('history')),
      h('button', { class: 'pill sos', type: 'button', 'aria-label': `112, 108. ${t('call.title')}`, onclick: openCalls }, icon('phone'), '112 · 108')),
    h('main', {}, PAGES[page](arg)),
    h('nav', { class: 'nav' }, h('div', {}, [['home', 'house'], ['ask', 'mic'], ['assess', 'clipboard-plus', 'nav.health'], ['aid', 'shield-plus'], ['me', 'user-round']]
      .map(([id, name, key]) => h('a', { href: `#/${id}`, 'aria-current': tab === id ? 'page' : null }, icon(name), h('span', {}, t(key || `nav.${id}`))))))));
  if (page === 'ask' && thread.length) document.getElementById(thread.at(-1).id)?.scrollIntoView();
  else scrollTo(0, 0);
  // The name of the page is read out after moving to it, and stands in the list of open tabs.
  const head = app.querySelector('main h1'), here = page === 'home' ? '' : page === 'assess' ? t('nav.health') : head?.textContent || t('nav.ask');
  document.title = here ? `${here} · ${t('app')}` : t('app');
  if (shown && shown !== location.hash) { const to = head || app.querySelector('main'); to.tabIndex = -1; to.focus({ preventScroll: true }); }
  shown = location.hash || '#/home';
}

/** Android's Back button changes the page: whatever was open on top of the old page goes with it. */
function closeAll() { stopListening(); document.querySelectorAll('dialog[open]:not(.alarm)').forEach((x) => x.close()); }
/** The keyboard takes half of the screen: keep the box being filled in above it. */
const typed = (x) => x?.matches?.('textarea, input:not([type=checkbox], [type=radio], [type=file])');
addEventListener('resize', () => { if (typed(document.activeElement) && innerHeight < 560) document.activeElement.scrollIntoView({ block: 'center' }); });

/** On the first visit the letters of the chosen language arrive before the offline copy exists: put them in it. */
async function keepFonts() {
  const name = (await caches.keys()).find((k) => k.startsWith('aarogya-')), used = performance.getEntriesByType('resource').map((x) => x.name).filter((x) => x.startsWith(location.origin) && x.endsWith('.woff2'));
  if (name) await (await caches.open(name)).addAll([...new Set(used)]);
}

async function start() {
  resize();
  await load();
  if (state.lang) await useLanguage(state.lang);
  addEventListener('hashchange', () => { closeAll(); silence(); render(); });
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; });
  render();
  for (const change of ['online', 'offline']) addEventListener(change, () => { refreshStrip(); if (change === 'online') checkServer(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkServer(); });
  checkServer();
  if ('serviceWorker' in navigator && !isNative) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(keepFonts).catch(() => {});
}
start();
