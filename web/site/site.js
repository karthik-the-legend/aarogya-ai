// The website uses the app's own words, rules and pictures, so it cannot promise
// something the app does not do. Words that only the website needs are in i18n/.
import { compile } from '../js/triage.js';
import { save, state } from '../js/store.js';
import { callLink, el, guideSteps, guideText, icon, mountCheck } from './check.js';

// Problems on the flat body, in percent from its left and top. The list beside it has all of them.
const PINS = [['headache', 50, 5.5, 'l'], ['cough', 50, 23, 'r'], ['stomach', 50, 34, 'l'], ['joints', 58.3, 71, 'r']];
const QUICK = ['chest_pain', 'breathing', 'unconscious', 'bleeding', 'snakebite', 'burns'];
const GUIDE = { fever: 'high_fever', loose: 'diarrhoea', pregnancy: 'pregnancy' }; // problems with their own written guide
const NEAR = { cough: ['breathing', 'high_fever'], stomach: ['diarrhoea'], headache: ['stroke', 'high_fever'], bp: ['stroke', 'chest_pain'], skin: ['allergy'], sleep: ['crisis'] }; // guides that belong beside a problem
const PIC = { headache: 'head', cough: 'breath', stomach: 'belly', loose: 'belly', bp: 'heart', joints: 'knee', skin: 'skin' };
const PAGES = ['home', 'check', 'aid', 'problems', 'about'];
const $ = (id) => document.getElementById(id);
const all = (q) => document.querySelectorAll(q);
const get = async (path) => { const r = await fetch(path); if (!r.ok) throw new Error(path); return r.json(); };
const tag = (lang) => (lang === 'od' ? 'or' : lang); // the standard code for Odia
const CODES = [...$('lang').options].map((o) => o.value);

/* ---- colours ---- */
const darks = all('.dark');
const paint = (on) => { document.documentElement.dataset.theme = on ? 'dark' : 'light'; darks.forEach((b) => b.setAttribute('aria-pressed', String(on))); document.querySelector('meta[name="theme-color"]').content = on ? '#091524' : '#f5f8fa'; };
paint(document.documentElement.dataset.theme === 'dark');
darks.forEach((b) => { b.onclick = () => { const on = document.documentElement.dataset.theme !== 'dark'; paint(on); try { localStorage.setItem('aarogya.site.theme', on ? 'dark' : 'light'); } catch { /* storage blocked */ } }; });

/* ---- emergency panel: a plain link to #help until this script runs ---- */
const help = $('help');
const openHelp = () => { if (!help.open) { help.showModal(); $('help-title').focus(); } };
const closeHelp = () => { hush(); help.close(); if (location.hash === '#help') location.hash = '#home'; };
$('sos').onclick = (e) => { e.preventDefault(); openHelp(); };
$('help-close').onclick = (e) => { e.preventDefault(); closeHelp(); };
help.addEventListener('click', (e) => { if (e.target === help) closeHelp(); });
help.addEventListener('close', () => hush());

/* ---- reading aloud: shown only when a voice is really available ---- */
let voice, online = false;
const hush = () => voice?.silence();
const canSpeak = (lang) => online || Boolean(window.speechSynthesis?.getVoices().some((v) => v.lang.toLowerCase().startsWith(tag(lang))));
function listenButton(lang, t) {
  return (text) => {
    if (!canSpeak(lang)) return null;
    const label = el('span', { text: t('ans.listen') });
    let on = false;
    const stop = () => { on = false; label.textContent = t('ans.listen'); };
    return el('button', { class: 'btn', type: 'button', onclick: async () => {
      if (on) { hush(); stop(); return; }
      on = true; label.textContent = t('ans.stop');
      try { voice ||= await import('../js/voice.js'); await voice.read(text, lang); } catch { label.textContent = t('err.audio'); on = false; return; }
      stop();
    } }, icon('volume-2'), label);
  };
}

/* ---- words ---- */
const words = {};
const load = (lang) => (words[lang] ||= Promise.all([get(`i18n/${lang}.json`), get(`../data/i18n/${lang}.json`)]).catch((e) => { delete words[lang]; throw e; }));
const [[siteEn, appEn], rules, content, facts, demo] = await Promise.all([load('en'), get('../data/triage.json').then(compile), get('../data/content.json'), get('facts.json'), get('../data/demo.json').catch(() => null)]);

let lang = 'en', turn = 0, ctx, openSigns;
async function speakIn(next) {
  const mine = ++turn;
  let site, app;
  try { [site, app] = await load(next); } catch { // no network and not saved yet: stay readable
    $('lang').value = lang;
    if (mine !== turn || $('danger').children.length > 1) return;
    [site, app] = [siteEn, appEn]; next = 'en';
  }
  if (mine !== turn) return;
  lang = next; hush();
  const own = { ...app, ...site }, en = { ...appEn, ...siteEn };
  const t = (key, n) => (own[key] ?? en[key] ?? key).replace('{n}', n);
  document.documentElement.lang = tag(lang);
  $('lang').value = lang;
  all('[data-s],[data-a]').forEach((e) => { e.textContent = t(e.dataset.s || e.dataset.a, e.dataset.n); });
  document.querySelector('meta[name="description"]').content = t('doc.desc');
  $('draft').hidden = lang === 'en'; $('draft').textContent = t('draft');
  const listen = listenButton(lang, t);
  $('help-listen').replaceChildren(...[listen([...help.querySelectorAll('h2, li .call, .soft')].map((e) => e.innerText.replace(/\s+/g, ' ')).join('.\n'))].filter(Boolean));
  ctx = { t, lang, rules, content, listen };
  openSigns = mountCheck($('danger'), ctx);
  map(t);
  $('quick').replaceChildren(...QUICK.map((id) => el('a', { class: 'post tile urgent', href: `#aid/${id}` }, icon(content.guides.find((x) => x.id === id).icon), el('span', { text: t(`g.${id}.title`) }), icon('chevron-right'))));
  $('home-topics').replaceChildren(...content.topics.slice(0, 8).map((x) => tile(`#problems/${x.id}`, x.icon, t(`topic.${x.id}`))));
  all('#langs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === lang)));
  const sample = demo?.answers[lang] || demo?.answers.en;
  $('demo').textContent = sample?.headline || ''; $('demo').lang = tag(demo?.answers[lang] ? lang : 'en');
  words3d(t);
  $('names').replaceChildren(...facts.sources.map((s) => el('li', { text: s.name.split(',')[0] })));
  $('topic-list').replaceChildren(...content.topics.map((x) => tile(`#problems/${x.id}`, x.icon, t(`topic.${x.id}`), x.id)));
  $('sources').replaceChildren(...facts.sources.map((s) => el('li', {}, el('a', { href: s.url, rel: 'noopener', lang: 'en', text: s.name }), el('span', { text: t('src.n', s.topics.toLocaleString('en-IN')) }))));
  $('facts').replaceChildren(...facts.facts.map((f) => el('li', {}, el('b', { text: f.value }), el('span', { text: t(f.key) }), el('a', { href: f.url, rel: 'noopener', lang: 'en', text: f.source }))));
  route(false);
}

/* ---- tabs: the address after # says which one is open, so Back works ---- */
const tile = (href, name, text, id) => el('a', { class: 'tile', href, 'data-id': id }, icon(name), el('span', { text }), icon('chevron-right'));
const guideTile = (g) => { const x = tile(`#aid/${g.id}`, g.icon, ctx.t(`g.${g.id}.title`)); x.classList.toggle('urgent', Boolean(g.urgent)); return x; };
const back = (href) => el('a', { class: 'back', href }, icon('chevron-left'), ctx.t('back'));

function drawAid(id) {
  const { t, listen } = ctx, g = content.guides.find((x) => x.id === id);
  const kids = g ? [el('div', { class: 'read' }, back('#aid'), el('h1', { tabindex: '-1', text: t(`g.${id}.title`) }),
    g.urgent && el('div', { class: 'calls' }, (id === 'crisis' ? ['14416', '112', '108'] : ['112', '108']).map((n) => callLink(t, n))),
    el('div', { class: 'row' }, listen(guideText(ctx, id).join('\n'))), guideSteps(ctx, id, 'bare'), id === 'unconscious' && guideSteps(ctx, 'not_breathing', false))]
    : [el('h1', { tabindex: '-1', text: t('aid.title') }), el('p', { class: 'lead', text: t('aid.sub') }), el('div', { class: 'tiles' }, content.guides.filter((x) => x.urgent).map(guideTile)),
      el('h2', { text: t('aid.other') }), el('div', { class: 'tiles' }, content.guides.filter((x) => !x.urgent).map(guideTile))];
  $('aid-body').replaceChildren(...kids);
}
function drawTopic(id) {
  const { t } = ctx, x = content.topics.find((y) => y.id === id);
  $('topic').hidden = !x; $('topics').hidden = Boolean(x);
  if (!x) return;
  // Only text that is already in the app: its guides, its danger signs and its example question.
  const own = content.guides.find((g) => g.id === GUIDE[id]), near = (NEAR[id] || []).map((n) => content.guides.find((g) => g.id === n)), group = id === 'pregnancy' ? 'pregnant' : 'adult';
  const watch = content.signs[group].map((s, i) => s.level === 'red' && t(`s.${group}.${i}`)).filter(Boolean);
  $('topic').replaceChildren(back('#problems'), el('div', { class: 'topic-top' }, el('div', {}, el('h1', { tabindex: '-1', text: t(`topic.${id}`) }), el('div', { class: 'row' }, el('a', { class: 'btn main', href: '../#/assess/new' }, t('hero.start'), icon('arrow-right')), el('a', { class: 'btn', href: '../#/ask', text: t('topic.ask') }))),
    PIC[id] && el('img', { src: `p-${PIC[id]}.webp`, alt: '', width: 560, height: 560 })),
  el('div', { class: 'topic-grid' }, el('div', {}, own && el('section', {}, el('h2', { text: own.urgent ? t(`g.${own.id}.title`) : t('learn') }), guideSteps(ctx, own.id, 'bare')),
    near.length > 0 && el('section', {}, el('h2', { text: t('related') }), el('div', { class: 'tiles list' }, near.map(guideTile))),
    el('section', { class: 'panel ask' }, el('p', { class: 'soft', text: t('topic.eg') }), el('q', { text: t(`topic.${id}.ask`) }), el('p', { text: t('topic.full') }))),
  el('section', { class: 'steps signs-panel' }, el('h2', { text: t('watch') }), el('p', { text: t('watch.sub') }), el('ul', { class: 'watch' }, watch.map((s) => el('li', {}, icon('siren'), el('span', { text: s })))), el('div', { class: 'calls' }, callLink(t, '112'), callLink(t, '108')), el('a', { class: 'btn', href: '#check' }, icon('shield-alert'), t('check.title')))));
}
function route(moved = true) {
  const [want, id] = location.hash.slice(1).split('/');
  if (want === 'help') { openHelp(); return; }
  if (moved && help.open) { hush(); help.close(); } // Back leaves nothing open on top of another page
  if (want === 'main') return; // the skip link
  const page = PAGES.includes(want) ? want : 'home';
  if (moved) hush();
  if (page === 'check' && content.signs[id]) openSigns(id, moved); // #check/child goes straight to the signs for a child
  if (page === 'aid') drawAid(id);
  if (page === 'problems') drawTopic(id);
  PAGES.forEach((p) => $(p).classList.toggle('on', p === page));
  all('.tabs a').forEach((a) => { if (a.hash === `#${page}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const title = $(page).querySelector('.wrap:not([hidden]) h1');
  document.title = page === 'home' ? ctx.t('doc.title') : `${title.textContent} · Aarogya`;
  if (moved) { scrollTo({ top: 0, behavior: 'instant' }); title.focus({ preventScroll: true }); }
}
addEventListener('hashchange', () => route());
addEventListener('resize', () => { if (document.activeElement?.id === 'say' && innerHeight < 560) document.activeElement.scrollIntoView({ block: 'center' }); }); // the keyboard opened

all('#langs button').forEach((b) => { b.onclick = () => { save({ lang: b.dataset.l }); speakIn(b.dataset.l); }; });

/* ---- the flat body on the problems page ---- */
function map(t) {
  $('map').querySelectorAll('.pin').forEach((x) => x.remove());
  $('map').append(...PINS.map(([id, x, y, side]) => el('a', { class: `pin ${side}`, href: `#problems/${id}`, style: `left:${x}%;top:${y}%` }, el('span', { text: t(`topic.${id}`) }))));
}

/* ---- the 3D body: a picture first. It loads by itself on a computer when the page is quiet, and on a phone after a tap. ---- */
const stage = $('stage'), part = $('part'), PARTS = ['', 'head', 'eye|left', 'eye|right', 'ear|left', 'ear|right', 'nose', 'mouth', 'throat', 'neck', 'chest', 'upper_abdomen', 'lower_abdomen', 'back', 'shoulder|left', 'shoulder|right', 'arm|left', 'arm|right', 'elbow|left', 'elbow|right', 'hand|left', 'hand|right', 'hip|left', 'hip|right', 'thigh|left', 'thigh|right', 'knee|left', 'knee|right', 'leg|left', 'leg|right', 'foot|left', 'foot|right'];
let body3d, waking;
function words3d(t) {
  const now = part.value;
  part.replaceChildren(...PARTS.map((v) => { const [id, side] = v.split('|'); return el('option', { value: v, text: t(`r.${id || 'whole_body'}`) + (side ? ` (${t(side)})` : '') }); }));
  part.value = now;
}
function choose(v, fly = true) {
  part.value = v;
  $('part-go').hidden = !v; $('part-go').href = v ? `../#/assess/part-${v.replace('|', '-')}` : '../#/assess/new';
  const [id, side] = v.split('|');
  if (fly) body3d?.aim(id || null, side || '');
}
function wake() {
  return (waking ||= import('../js/anatomy.js').then((m) => m.getBody()).then((b) => {
    body3d = b; b.canvas.setAttribute('aria-hidden', 'true');
    b.mount(stage, { peek: true, onpick: (id, side) => choose([id, side].filter(Boolean).join('|')) });
    stage.classList.add('live'); if (part.value) choose(part.value);
  }).catch(() => { stage.classList.add('live'); stage.classList.add('flat'); }));
}
$('wake').onclick = wake;
part.onchange = async () => { choose(part.value, Boolean(body3d)); if (part.value) wake(); };
const quiet = window.requestIdleCallback || ((f) => setTimeout(f, 1200));
if (matchMedia('(min-width: 1000px) and (pointer: fine)').matches && !navigator.connection?.saveData) addEventListener('load', () => quiet(wake), { once: true });
if (document.readyState === 'complete' && matchMedia('(min-width: 1000px) and (pointer: fine)').matches && !navigator.connection?.saveData) quiet(wake);

/* ---- start in the language used last, or the phone's own ---- */
const asked = new URLSearchParams(location.search).get('lang');
const phone = (navigator.languages || []).map((l) => l.slice(0, 2).toLowerCase()).map((l) => (l === 'or' ? 'od' : l)).find((l) => CODES.includes(l));
$('lang').onchange = (e) => { save({ lang: e.target.value }); speakIn(e.target.value); };
await speakIn([asked, state.lang, phone].find((l) => CODES.includes(l)) || 'en');

// Reading aloud needs the app's server. GitHub Pages has none, so it is not asked there.
if (!location.hostname.endsWith('github.io')) {
  fetch('../api/health').then((r) => r.ok && r.json()).then((info) => { if (info?.app === 'aarogya' && info.speech !== false) { online = true; speakIn(lang); } }).catch(() => {});
  // The Android file is only there when the site runs from a computer that built it.
  fetch('../Aarogya.apk', { method: 'HEAD' }).then((r) => { if (r.ok) $('apk').hidden = false; }).catch(() => {});
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(async () => {
    // on the first visit the letters of this language arrive before the offline copy exists: put them in it
    const name = (await caches.keys()).find((k) => k.startsWith('site-')), used = performance.getEntriesByType('resource').map((x) => x.name).filter((x) => x.startsWith(location.origin) && x.endsWith('.woff2'));
    if (name) await (await caches.open(name)).addAll([...new Set(used)]);
    $('saved').hidden = false;
  }).catch(() => {});
}
