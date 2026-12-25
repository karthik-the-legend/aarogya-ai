// The website uses the app's own words, rules and pictures, so it cannot promise
// something the app does not do.
import { classify, compile } from '../js/triage.js';

const LANGS = [['en', 'English'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['mr', 'मराठी'], ['te', 'తెలుగు'], ['ta', 'தமிழ்'], ['gu', 'ગુજરાતી'],
  ['kn', 'ಕನ್ನಡ'], ['od', 'ଓଡ଼ିଆ'], ['ml', 'മലയാളം'], ['pa', 'ਪੰਜਾਬੀ']];
const PINS = [['headache', 'l', -0.035, 0.085], ['fever', 'r', -0.045, 0.135], ['joints', 'r', -0.225, 0.31],
  ['cough', 'l', -0.1, 0.4], ['stomach', 'r', -0.08, 0.55], ['sugar', 'l', -0.03, 0.6]];
const EXAMPLES = [['hi', 'छाती में बहुत दर्द हो रहा है'], ['ta', 'பாம்பு கடித்து விட்டது'], ['en', 'my father fainted and is not waking up'], ['hi', 'मुझे थोड़ी खांसी है']];
const $ = (id) => document.getElementById(id);
const get = async (path) => (await fetch(path)).json();
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

const stage = $('stage');
new ResizeObserver(() => stage.style.setProperty('--tall', `${Math.round(stage.clientHeight * 1.24)}px`)).observe(stage);

const [english, rules, content] = await Promise.all([get('../data/i18n/en.json'), get('../data/triage.json').then(compile), get('../data/content.json')]);
$('n-guides').textContent = content.guides.length;

let touched = false;
const light = (id) => document.querySelectorAll('[data-id]').forEach((e) => e.classList.toggle('on', e.dataset.id === id));
const hold = (id) => { touched = true; light(id); };

async function map(lang) {
  const words = lang === 'en' ? english : await get(`../data/i18n/${lang}.json`);
  const code = lang === 'od' ? 'or' : lang;
  stage.querySelectorAll('.pin').forEach((p) => p.remove());
  for (const [id, side, x, y] of PINS) {
    const pin = el('button', { className: `pin ${side}`, type: 'button', lang: code, onclick: () => hold(id), onmouseenter: () => hold(id), onfocus: () => hold(id) },
      el('span', { textContent: words[`topic.${id}`] }), el('i'));
    pin.dataset.id = id; pin.style.cssText = `--x:${x};--y:${y}`;
    stage.append(pin);
  }
  $('asks').replaceChildren(...PINS.map(([id]) => {
    const row = el('li', { onmouseenter: () => hold(id) }, el('b', { lang: code, textContent: words[`topic.${id}`] }), el('q', { lang: code, textContent: words[`topic.${id}.ask`] }));
    row.dataset.id = id;
    return row;
  }));
  light('cough');
}
$('lang').append(...LANGS.map(([code, name]) => el('option', { value: code, textContent: name })));
$('lang').onchange = (e) => map(e.target.value);
await map('en');

// Until someone touches the map, the warm spot moves from place to place.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let i = 3;
  const timer = setInterval(() => { if (touched) clearInterval(timer); else if (!document.hidden) light(PINS[++i % PINS.length][0]); }, 2600);
}

const SAYS = {
  red: ['Emergency', 'The app would show the 108 button straight away.'],
  yellow: ['See a doctor soon', 'The app would answer and say how soon to see a doctor.'],
  green: ['No danger sign found', 'This does not mean nothing is wrong. This check can miss emergencies, especially in Indian languages. If you are worried, call 112 or 108 now. If it gets worse, check again or see a doctor.'],
};
function check() {
  const text = $('say').value.trim();
  if (!text) { $('verdict').replaceChildren(); return; }
  const { level } = classify(rules, text);
  const [title, body] = SAYS[level] || SAYS.green;
  $('verdict').className = level;
  $('verdict').replaceChildren(el('b', { textContent: title }), el('span', { textContent: body }));
  if (!SAYS[level] || level === 'green') {
    $('verdict').append(el('div', { className: 'calls' }, ...['112', '108'].map((n) => el('a', { className: 'btn', href: `tel:${n}`, textContent: `Call ${n}` }))));
  }
}
$('try').onsubmit = (e) => { e.preventDefault(); check(); };
$('eg').append(...EXAMPLES.map(([lang, text]) => el('button', { type: 'button', lang, textContent: text, onclick: () => { $('say').value = text; check(); } })));
check();

// The Android file is only there when the site runs from a computer that built it.
fetch('../Aarogya.apk', { method: 'HEAD' }).then((r) => { if (r.ok) { $('apk').hidden = false; $('or-apk').hidden = false; } }).catch(() => {});
