// The website uses the app's own words, rules and pictures, so it cannot promise
// something the app does not do. Words that only the website needs are in i18n/.
import { compile } from '../js/triage.js';
import { save, state } from '../js/store.js';
import { callLink, el, guideSteps, guideText, icon, mountCheck } from './check.js';

const PINS = [['headache', 'l', -0.035, 0.085], ['fever', 'r', -0.045, 0.135], ['joints', 'r', -0.195, 0.305],
  ['cough', 'l', -0.1, 0.4], ['stomach', 'r', -0.08, 0.55], ['sugar', 'l', -0.03, 0.6]];
const QUICK = [['chest_pain', 'chest'], ['unconscious', 'head'], ['breathing', 'breath'], ['snakebite', 'leg'], ['diarrhoea', 'belly']]; // on the homepage, with a picture of the body part
const GUIDE = { fever: 'high_fever', loose: 'diarrhoea', pregnancy: 'pregnancy' }; // topics that have a written guide
const PAGES = ['home', 'check', 'aid', 'problems', 'about'];
const $ = (id) => document.getElementById(id);
const all = (q) => document.querySelectorAll(q);
const get = async (path) => { const r = await fetch(path); if (!r.ok) throw new Error(path); return r.json(); };
const tag = (lang) => (lang === 'od' ? 'or' : lang); // the standard code for Odia
const CODES = [...$('lang').options].map((o) => o.value);

/* ---- colours ---- */
const darks = all('.dark');
const paint = (on) => { document.documentElement.dataset.theme = on ? 'dark' : 'light'; darks.forEach((b) => b.setAttribute('aria-pressed', String(on))); document.querySelector('meta[name="theme-color"]').content = on ? '#101a2e' : '#F4F8FB'; };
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
const [[siteEn, appEn], rules, content, facts] = await Promise.all([load('en'), get('../data/triage.json').then(compile), get('../data/content.json'), get('facts.json')]);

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
  map(app);
  $('quick').replaceChildren(...QUICK.map(([id, pic]) => {
    const g = content.guides.find((x) => x.id === id);
    return el('a', { class: 'post', href: `#aid/${id}` }, el('img', { src: `p-${pic}.webp`, alt: '', width: 720, height: 496, loading: 'lazy' }),
      el('small', { class: g.urgent ? '' : 'home', text: t(g.urgent ? 'aid.title' : 'aid.other') }), el('b', { text: t(`g.${id}.title`) }));
  }));
  $('names').replaceChildren(...facts.sources.map((s) => el('li', { text: s.name.split(',')[0] })));
  $('topic-list').replaceChildren(...content.topics.map((x) => tile(`#problems/${x.id}`, x.icon, t(`topic.${x.id}`), x.id)));
  light('cough');
  $('sources').replaceChildren(...facts.sources.map((s) => el('li', {}, el('a', { href: s.url, rel: 'noopener', lang: 'en', text: s.name }), el('span', { text: t('src.n', s.topics.toLocaleString('en-IN')) }))));
  $('facts').replaceChildren(...facts.facts.map((f) => el('li', {}, el('b', { text: f.value }), el('span', { text: t(f.key) }), el('a', { href: f.url, rel: 'noopener', lang: 'en', text: f.source }))));
  route(false);
}

/* ---- tabs: the address after # says which one is open, so Back works ---- */
const tile = (href, name, text, id) => el('a', { class: 'tile', href, 'data-id': id }, icon(name), el('span', { text }), icon('chevron-right'));
const guideTile = (g) => tile(`#aid/${g.id}`, g.icon, ctx.t(`g.${g.id}.title`));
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
  $('topic').replaceChildren(el('div', { class: 'read' }, back('#problems'), el('h1', { tabindex: '-1', text: t(`topic.${id}`) }),
    GUIDE[id] && content.guides.find((g) => g.id === GUIDE[id]).urgent && el('h2', { text: t(`g.${GUIDE[id]}.title`) }), GUIDE[id] && guideSteps(ctx, GUIDE[id], 'bare'),
    el('div', { class: 'panel ask' }, el('p', { class: 'soft', text: t('topic.eg') }), el('q', { text: t(`topic.${id}.ask`) }), el('p', { text: t('topic.full') }), el('a', { class: 'btn main', href: '../#/ask', text: t('topic.ask') })),
    el('a', { class: 'btn', href: '#check' }, icon('clipboard-list'), t('check.title'))));
}
function route(moved = true) {
  const [want, id] = location.hash.slice(1).split('/');
  if (want === 'help') { openHelp(); return; }
  if (want === 'main') return; // the skip link
  const page = PAGES.includes(want) ? want : 'home';
  if (moved) hush();
  if (page === 'check' && content.signs[id]) openSigns(id); // #check/child goes straight to the signs for a child
  if (page === 'aid') drawAid(id);
  if (page === 'problems') drawTopic(id);
  PAGES.forEach((p) => $(p).classList.toggle('on', p === page));
  all('.tabs a').forEach((a) => { if (a.hash === `#${page}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const title = $(page).querySelector('.wrap:not([hidden]) h1');
  document.title = page === 'home' ? ctx.t('doc.title') : `${title.textContent} · Aarogya`;
  if (moved) { scrollTo({ top: 0, behavior: 'instant' }); title.focus({ preventScroll: true }); }
}
addEventListener('hashchange', () => route());

$('pick-lang').onclick = () => { $('lang').focus(); try { $('lang').showPicker(); } catch { /* older browsers: the list is focused */ } };

/* ---- body map ---- */
const stage = $('stage');
new ResizeObserver(() => stage.style.setProperty('--tall', `${Math.round(stage.clientHeight * 1.24)}px`)).observe(stage);

let touched = false;
const light = (id) => document.querySelectorAll('[data-id]').forEach((e) => e.classList.toggle('on', e.dataset.id === id));
const hold = (id) => { touched = true; light(id); };

function map(app) {
  stage.querySelectorAll('.pin').forEach((p) => p.remove());
  for (const [id, side, x, y] of PINS) {
    const pin = el('button', { class: `pin ${side}`, type: 'button', 'data-id': id, style: `--x:${x};--y:${y}`, onclick: () => { location.hash = `#problems/${id}`; }, onmouseenter: () => hold(id), onfocus: () => hold(id) },
      el('span', { text: app[`topic.${id}`] }), el('i'));
    stage.append(pin);
  }
}

/* ---- start in the language used last, or the phone's own ---- */
const asked = new URLSearchParams(location.search).get('lang');
const phone = (navigator.languages || []).map((l) => l.slice(0, 2).toLowerCase()).map((l) => (l === 'or' ? 'od' : l)).find((l) => CODES.includes(l));
$('lang').onchange = (e) => { save({ lang: e.target.value }); speakIn(e.target.value); };
await speakIn([asked, state.lang, phone].find((l) => CODES.includes(l)) || 'en');

// Until someone touches the map, the spot moves from place to place.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let i = 3;
  const timer = setInterval(() => { if (touched) clearInterval(timer); else if (!document.hidden) light(PINS[++i % PINS.length][0]); }, 4200);
}

// Reading aloud needs the app's server. GitHub Pages has none, so it is not asked there.
if (!location.hostname.endsWith('github.io')) {
  fetch('../api/health').then((r) => r.ok && r.json()).then((info) => { if (info?.app === 'aarogya' && info.speech !== false) { online = true; speakIn(lang); } }).catch(() => {});
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { $('saved').hidden = false; }).catch(() => {});
}

// The Android file is only there when the site runs from a computer that built it.
fetch('../Aarogya.apk', { method: 'HEAD' }).then((r) => { if (r.ok) $('apk').hidden = false; }).catch(() => {});
