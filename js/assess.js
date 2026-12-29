// The guided health check: a few short cards, one question at a time, then a summary.
// Nothing here decides what is an emergency: that is content.json (signs) and triage.json (words).
import { ask, followUp } from './api.js';
import { bodyView, partList, partName, searchBox } from './bodyview.js';
import { h, icon, toast } from './dom.js';
import { addReport, filePick, files, rxCard, sure } from './records.js';
import { isPlace } from './regions.js';
import { person, save, state } from './store.js';
import { classify, offlineGuide } from './triage.js';
import { PATIENT, backTo, band, callButton, content, day, dictate, english, go, guide, guideBody, lines, list, listenButton, near, newId, openNote, outside, page, rules, sendText, speaker, t } from './ui.js';

// What can be tapped: its words, its picture, where it sits on the body, and a guide if it can be an emergency.
const TOPICS = {
  cold: { say: 'topic.cough', icon: 'wind', part: 'nose' }, fever: { say: 'topic.fever', icon: 'thermometer', part: 'whole_body' },
  headache: { say: 'topic.headache', icon: 'brain', part: 'head' }, stomach: { say: 'sy.stomach', icon: 'utensils-crossed', part: 'upper_abdomen' },
  chest: { say: 'sy.chest', icon: 'heart-pulse', part: 'chest', guide: 'chest_pain' }, breath: { say: 'g.breathing.title', icon: 'wind', part: 'chest', guide: 'breathing' },
  skin: { say: 'sy.skin', icon: 'hand', part: 'skin' }, joint: { say: 'sy.joint', icon: 'bone', part: '' }, throat: { say: 'sy.throat', icon: 'activity', part: 'throat' },
  eye: { say: 'sy.eye', icon: 'eye', part: 'eye' }, ear: { say: 'sy.ear', icon: 'ear', part: 'ear' }, other: { say: 'sy.other', icon: 'pencil', part: '' },
};
const JOINT = 'swelling stiff move redness warm injury';
const NOTICE = {
  nose: 'blocked_nose runny_nose sneezing itchy_nose smell sore_throat cough headache fever tired', head: 'nausea vomiting light dizzy blurred fever blocked_nose stiff injury',
  eye: 'red_eye itching watering sticky blurred light swelling injury', ear: 'ear_discharge hearing ringing dizzy fever blocked_nose sore_throat', mouth: 'toothache mouth_sores swelling swallow fever',
  throat: 'sore_throat swallow voice cough neck_swelling fever runny_nose', neck: 'stiff neck_swelling tingling headache fever injury', chest: 'cough phlegm wheeze fever acidity tired injury',
  upper_abdomen: 'nausea vomiting acidity gas appetite fever loose', lower_abdomen: 'loose constipation gas urine_burn nausea vomiting fever', back: 'stiff move leg_pain tingling fever urine_burn injury',
  skin: 'rash itching redness blisters dry_skin swelling warm fever', whole_body: 'fever chills body_pain tired headache cough runny_nose nausea loose rash', limb: `${JOINT} tingling rash`,
};
/** The symptoms offered for a part of the body. */
export const noticed = (part) => (NOTICE[part || 'whole_body'] || NOTICE.limb).split(' ').map((k) => `sx.${k}`);
const CONDITIONS = { diabetes: 'diabetes', bp: 'high blood pressure', heart: 'heart disease', asthma: 'asthma', kidney: 'kidney disease' };

const blank = (part = '', side = '') => ({ id: newId(), card: 'who', who: 'me', months: false, dob: '', guardian: '', agreed: false, text: '', topics: [], part, side, chosen: Boolean(part), symptoms: [], more: '', start: '', date: '', trend: '', bad: 0, pattern: '', better: '', before: '', taken: '', takenWhat: '', plan: null, answers: [], safe: [], consent: false,
  ...((p) => ({ name: p.name || '', age: p.age, sex: p.sex || '', pregnant: p.pregnant, conditions: p.conditions, medicines: p.medicines || '', allergy: p.allergy || '', surgery: p.surgery || '', family: p.family || '', tobacco: Boolean(p.tobacco), alcohol: Boolean(p.alcohol) }))(person('me')) });
let d; // the health check being filled in
let asking = null; // the request for follow-up questions, while it runs
let soon = 0; // a change that is about to be saved

const years = () => {
  if (d.dob) { const b = new Date(d.dob), n = new Date(); return Math.max(0, (n - b) / 31557600000); }
  return d.age === '' ? NaN : Number(d.age) / (d.months ? 12 : 1);
};
const ageText = () => (Number.isNaN(years()) ? '' : years() < 2 ? `${Math.floor(years() * 12 + 0.01)} months` : String(Math.floor(years() + 0.001)));
const mayBePregnant = () => d.sex === 'female' && years() >= 12 && years() <= 55;
const group = () => (years() < 2 / 12 ? 'newborn' : years() < 5 ? 'child' : d.pregnant && mayBePregnant() ? 'pregnant' : 'adult');
const concern = () => [d.text.trim(), ...d.topics.filter((x) => x !== 'other').map((x) => t(TOPICS[x].say))].filter(Boolean).join(', ') || (d.chosen && d.part ? partName(d.part, d.side) : '');
const symptomText = (s) => (s.startsWith('sx.') ? t(s) : s);
const started = () => (d.date ? day(d.date) : d.start !== '' ? t(`d.start.${d.start}`) : '');

/* Urgent */

/** Fills the screen at once. Nothing moves, and no question comes before help. */
export function emergency(id, { off, offText = t('red.not') } = {}) {
  const known = guide(id);
  const box = h('dialog', { class: 'alarm', role: 'alertdialog', 'aria-labelledby': 'alarm-title' }, h('div', { class: 'sheet' },
    h('header', {}, icon('siren'), h('h2', { id: 'alarm-title' }, t('red.title'))), h('p', { class: 'headline' }, t('red.body')),
    callButton(id === 'crisis' ? '14416' : '112'), callButton('108'), outside('btn wide', near('hospital'), 'map-pin', t('call.hospital')),
    known && h('section', { class: 'card' }, h('div', { class: 'body' }, h('h3', {}, `${t('red.meanwhile')}: ${t(`g.${id}.title`)}`), guideBody(id))),
    h('button', { class: 'quiet', type: 'button', onclick: () => { box.close(); off?.(); } }, offText)));
  box.addEventListener('close', () => box.remove());
  document.body.append(box); box.showModal(); box.scrollTop = 0;
}
/** Looks for danger in someone's own words. Runs on the phone, for every answer that is typed or spoken. */
function safeWords(text, then) {
  const found = classify(rules, text);
  if (found.level !== 'red' || d.safe.includes(text)) return true;
  emergency(found.guide, { off: () => { d.safe.push(text); then?.(); } });
  return false;
}

/* Small parts of a card */

const pick = (name, options, now, onpick, cls = '') => h('div', { class: `picks ${cls}`, role: 'group', 'aria-label': name }, options.map(([v, text, pic]) => h('button', { class: 'pick', type: 'button', 'aria-pressed': String(Array.isArray(now()) ? now().includes(v) : now() === v),
  onclick: (e) => { onpick(v); e.currentTarget.parentNode.querySelectorAll('.pick').forEach((b, i) => b.setAttribute('aria-pressed', String(Array.isArray(now()) ? now().includes(options[i][0]) : now() === options[i][0]))); } }, pic && icon(pic), h('span', {}, text))));
const flip = (all, v) => (all.includes(v) ? all.filter((x) => x !== v) : [...all, v]);
const field = (label, key, props = {}, sub) => h('label', { class: 'field stack' }, label, sub && h('small', {}, sub), h('input', { class: 'text', maxlength: 200, autocomplete: 'off', value: String(d[key] ?? ''), oninput: (e) => { d[key] = e.target.value; }, ...props }));
const voice = (label, key, props = {}) => {
  const box = h('textarea', { class: 'text', rows: 2, maxlength: 280, 'aria-label': label, value: d[key], oninput: () => { d[key] = box.value; }, ...props });
  return h('div', { class: 'voice' }, box, h('button', { class: 'round', type: 'button', 'aria-label': `${t('home.speak')}: ${label}`, onclick: () => dictate((text) => { box.value = [box.value.trim(), text].filter(Boolean).join(' ').slice(0, box.maxLength); d[key] = box.value; keep(); }) }, icon('mic')));
};
const yesNo = [['yes', 'say.yes', 'check'], ['no', 'say.no', 'x'], ['unsure', 'say.unsure', 'circle-question-mark']];
const say = (options) => options.map(([v, k, pic]) => [v, t(k), pic]);

/* The cards. `ok` returns an error text, or false to stop, before moving on. */

const CARDS = {
  who: { step: 1, title: () => t('st.1'), draw() {
    const extra = h('div', { class: 'stackup' });
    const sync = () => extra.replaceChildren(...[
      mayBePregnant() && h('div', {}, h('p', { class: 'ask' }, t('as.pregnant')), pick(t('as.pregnant'), [[true, t('say.yes')], [false, t('say.no')]], () => d.pregnant, (v) => { d.pregnant = v; })),
      years() < 18 && h('div', { class: 'group' }, h('p', { class: 'hint' }, icon('info'), t('as.guardian.sub')), field(t('as.guardian'), 'guardian'), h('label', { class: 'agree' }, h('input', { type: 'checkbox', checked: d.agreed, onchange: (e) => { d.agreed = e.target.checked; } }), h('span', {}, t('as.guardian.yes')))),
    ].filter(Boolean));
    const age = field(t('set.age'), 'age', { type: 'number', min: 0, max: 120, inputmode: 'numeric', oninput: (e) => { d.age = e.target.value; d.dob = ''; dob.querySelector('input').value = ''; sync(); } });
    const dob = field(t('as.dob'), 'dob', { type: 'date', max: new Date().toISOString().slice(0, 10), oninput: (e) => { d.dob = e.target.value; if (d.dob) { d.age = String(Math.floor(years())); d.months = false; age.querySelector('input').value = d.age; } sync(); } });
    sync();
    return [h('div', {}, h('p', { class: 'ask' }, t('for.title')), pick(t('for.title'), ['me', 'child', 'mother', 'father', 'other'].map((p) => [p, t(`for.${p}`)]), () => d.who, (v) => {
      const p = person(v); Object.assign(d, { who: v, name: p.name || '', age: p.age, months: false, dob: '', sex: p.sex || { mother: 'female', father: 'male' }[v] || '', pregnant: p.pregnant, conditions: p.conditions, medicines: p.medicines || '', allergy: p.allergy || '', surgery: p.surgery || '', family: p.family || '', tobacco: Boolean(p.tobacco), alcohol: Boolean(p.alcohol), agreed: false }); redraw();
    })), field(t('as.name'), 'name', {}, t('as.optional')), h('div', { class: 'two' }, age, dob),
    h('label', { class: 'agree' }, h('input', { type: 'checkbox', checked: d.months, onchange: (e) => { d.months = e.target.checked; sync(); } }), h('span', {}, t('as.age.months'))),
    h('div', {}, h('p', { class: 'ask' }, t('as.sex')), pick(t('as.sex'), [['female', t('sex.female')], ['male', t('sex.male')], ['other', t('sex.other')]], () => d.sex, (v) => { d.sex = v; sync(); })), extra,
    field(t('as.city'), 'city', { value: state.city, oninput: (e) => save({ city: e.target.value.trim() }) }, t('as.city.sub'))];
  }, ok() {
    if (Number.isNaN(years()) || years() < 0 || years() > 121) return t('as.need.age');
    if (!d.sex) return t('as.need.sex');
    if (years() < 18 && !d.agreed) return t('as.need.guardian');
    if (!mayBePregnant()) d.pregnant = false;
    remember(); return '';
  } },

  signs: { step: 2, title: () => t('em.title'), sub: () => t('em.sub'), go: 'check.none', draw() {
    const g = group(), red = content.signs[g].map((s, i) => ({ ...s, text: t(`s.${g}.${i}`) })).filter((s) => s.level === 'red');
    return h('div', { class: 'signs' }, [...red, { icon: 'triangle-alert', guide: 'allergy', text: t('g.allergy.title') }].map((s) => h('button', { class: 'sign urgent', type: 'button', onclick: () => emergency(s.guide, { offText: t('back') }) }, icon(s.icon), h('span', {}, s.text), icon('chevron-right'))));
  } },

  problem: { step: 3, title: () => t(d.who === 'me' ? 'as.problem' : 'as.problem.other'), draw() {
    const tiles = pick(t('as.pick'), Object.entries(TOPICS).map(([id, x]) => [id, t(x.say), x.icon]), () => d.topics, (id) => {
        const x = TOPICS[id], add = () => { d.topics = flip(d.topics, id); };
        if (x.guide && !d.topics.includes(id) && !d.safe.includes(id)) emergency(x.guide, { off: () => { d.safe.push(id); add(); redraw(); } }); else add();
      }, 'topics3');
    return [voice(t('as.write'), 'text', { rows: 3, maxlength: 600, placeholder: t('as.write') }), h('p', { class: 'ask' }, t('as.pick')), searchBox((q) => tiles.querySelectorAll('.pick').forEach((b, i, all) => { b.hidden = i < all.length - 1 && !b.textContent.toLowerCase().includes(q); })), tiles];
  }, ok() {
    if (!d.text.trim() && !d.topics.some((x) => x !== 'other') && !d.part) return t('as.need.problem');
    if (!safeWords(d.text, next)) return false;
    if (!d.chosen) d.part = d.topics.map((x) => TOPICS[x].part).find(Boolean) || (d.plan?.for === concern() ? d.plan.region : '') || '';
    plan(); return '';
  } },

  where: { step: 4, title: () => t('d.where'), draw() {
    const view = bodyView({ part: d.part, side: d.side, onpick: (id, s) => { set(id, s); redrawList(); } });
    const set = (id, s) => { if (id !== d.part) d.symptoms = []; d.part = id || 'whole_body'; d.side = s || ''; d.chosen = true; };
    const holder = h('div', {}); const redrawList = () => holder.replaceChildren(partList(d.part, d.side, (id, s) => { set(id, s); view.show(id, s); }));
    redrawList(); moved = () => { view.show(d.part, d.side); redrawList(); };
    return [view, holder];
  } },

  symptoms: { step: 4, title: () => t('d.with'), draw() {
    const base = noticed(d.part), own = (d.plan?.symptoms || []).filter((x) => !base.some((k) => t(k).toLowerCase() === x.toLowerCase()));
    return [pick(t('d.with'), [...base, ...own].map((k) => [k, symptomText(k)]), () => d.symptoms, (v) => { d.symptoms = flip(d.symptoms, v); }, 'chips'), voice(t('sy.other'), 'more', { placeholder: t('as.write') })];
  }, ok: () => (safeWords(d.more, next) ? '' : false) },

  start: { step: 4, title: () => t('d.start'), draw: () => [pick(t('d.start'), [0, 1, 2, 3, 4, 5].map((i) => [i, t(`d.start.${i}`)]), () => d.start, (v) => { d.start = v; d.date = ''; next(); }, 'line'),
    field(t('d.start.date'), 'date', { type: 'date', max: new Date().toISOString().slice(0, 10), oninput: (e) => { d.date = e.target.value; d.start = ''; } })] },
  trend: { step: 4, title: () => t('d.trend'), draw: () => pick(t('d.trend'), say([['better', 'd.trend.better', 'trending-down'], ['same', 'd.trend.same', 'minus'], ['worse', 'd.trend.worse', 'trending-up'], ['unsure', 'say.unsure', 'circle-question-mark']]), () => d.trend, (v) => { d.trend = v; next(); }, 'rows') },
  bad: { step: 4, title: () => t('d.bad'), draw() {
    const now = h('p', { class: 'score', role: 'status' }), sync = () => { now.replaceChildren(...(d.bad ? [h('b', {}, String(d.bad)), ' / 10'] : [])); };
    sync();
    return [pick(t('d.bad'), Array.from({ length: 10 }, (_, i) => [i + 1, String(i + 1)]), () => d.bad, (v) => { d.bad = v; sync(); }, 'ten'), h('p', { class: 'ends' }, h('span', {}, `1 = ${t('d.bad.1')}`), h('span', {}, `10 = ${t('d.bad.10')}`)), now];
  } },
  pattern: { step: 4, when: () => d.part !== 'skin', title: () => t('d.pattern'), draw: () => pick(t('d.pattern'), say([['all', 'd.pattern.all', 'p-all'], ['some', 'd.pattern.some', 'p-some'], ['unsure', 'say.unsure', 'circle-question-mark']]), () => d.pattern, (v) => { d.pattern = v; next(); }, 'rows') },
  better: { step: 4, title: () => t('d.better'), sub: () => t('as.optional'), draw: () => voice(t('d.better'), 'better', { rows: 3 }), ok: () => (safeWords(d.better, next) ? '' : false) },
  before: { step: 4, title: () => t('d.before'), draw: () => pick(t('d.before'), say(yesNo), () => d.before, (v) => { d.before = v; next(); }, 'rows') },
  taken: { step: 4, title: () => t('d.taken'), draw() {
    const what = h('div', {}); const sync = () => what.replaceChildren(...(d.taken === 'yes' ? [h('p', { class: 'ask' }, t('d.taken.what')), voice(t('d.taken.what'), 'takenWhat')] : []));
    sync(); return [pick(t('d.taken'), say(yesNo), () => d.taken, (v) => { d.taken = v; sync(); }, 'rows'), what];
  }, ok: () => (safeWords(d.takenWhat, next) ? '' : false) },

  follow: { step: 4, when: () => Boolean(asking) || d.plan?.questions?.length > 0, title: () => t('f.title'), draw() {
    if (asking) { asking.then(() => { if (d?.card !== 'follow' || asking) return; if (!CARDS.follow.when()) skip(); redraw(); }); return h('div', { class: 'wait' }, h('i', { class: 'spin' }), t('f.wait')); }
    return (d.plan?.questions || []).map((x, i) => {
      // A question about a danger sign gets plain yes and no, and "yes" opens the emergency screen.
      const danger = classify(rules, x.q), risky = danger.level === 'red';
      const options = risky ? say(yesNo).map(([, text]) => text) : x.options;
      return h('div', {}, h('p', { class: 'ask' }, x.q), pick(x.q, options.map((o) => [o, o]), () => d.answers[i], (o) => {
        d.answers[i] = o; if ((risky && o === options[0]) || (!risky && classify(rules, o).level === 'red')) emergency(risky ? danger.guide : classify(rules, o).guide, {});
      }));
    });
  } },

  health: { step: 5, title: () => t('st.5'), sub: () => t('h.sub'), draw() {
    // What is already filled in stays open; the rest opens with a tap.
    const fold = (name, title, filled, ...inside) => h('details', { class: 'fold', open: Boolean(filled) }, h('summary', {}, icon(name), h('span', {}, title), icon('chevron-down')), h('div', {}, inside));
    return [h('div', { class: 'group' }, h('p', { class: 'ask' }, t('set.conditions')), pick(t('set.conditions'), Object.entries(CONDITIONS).map(([k, v]) => [v, t(`cond.${k}`)]), () => d.conditions, (v) => { d.conditions = flip(d.conditions, v); }, 'chips')),
      h('div', { class: 'group' }, field(t('h.medicines'), 'medicines'), field(t('h.allergy'), 'allergy')),
      fold('history', t('h.surgery'), d.surgery, field(t('h.surgery'), 'surgery')), fold('users', t('h.family'), d.family, field(t('h.family'), 'family')),
      years() >= 15 && h('div', { class: 'group' }, ['tobacco', 'alcohol'].map((k) => h('label', { class: 'agree' }, h('input', { type: 'checkbox', checked: d[k], onchange: (e) => { d[k] = e.target.checked; } }), h('span', {}, t(`h.${k}`))))),
      h('div', { class: 'group' }, filePick(t('h.report'), async (f) => { if (await addReport(f, d.who)) toast(`${f.name} ✓`); }), h('p', { class: 'note' }, t('rx.local')))];
  }, ok() { remember(); return ''; } },

  review: { step: 6, title: () => t('rv.title'), sub: () => t('rv.sub'), go: 'rv.go', draw() {
    const row = (label, value, card) => h('div', {}, h('dt', {}, label), h('dd', { class: value ? '' : 'none' }, h('span', {}, value || t('rv.empty')), h('button', { class: 'round pale', type: 'button', 'aria-label': `${t('rv.edit')}: ${label}`, onclick: () => { d.card = card; d.back = { group: group(), text: concern() }; redraw(); } }, icon('pencil'))));
    return [h('dl', { class: 'review' }, row(t('st.1'), [t(`for.${d.who}`), d.name, `${t('set.age')} ${d.months && !d.dob ? `${d.age} (${t('as.age.months')})` : Math.floor(years())}`, t(`sex.${d.sex}`), d.pregnant && t('set.pregnant')].filter(Boolean).join(' · '), 'who'),
      row(t('rs.concern'), concern(), 'problem'), row(t('rs.part'), d.part && partName(d.part, d.side), 'where'), row(t('rs.symptoms'), [...d.symptoms.map(symptomText), d.more].filter(Boolean).join(', '), 'symptoms'),
      row(t('rs.since'), started(), 'start'), row(t('d.trend'), d.trend && t(d.trend === 'unsure' ? 'say.unsure' : `d.trend.${d.trend}`), 'trend'), row(t('d.bad'), d.bad ? `${d.bad} / 10` : '', 'bad'),
      row(t('d.taken'), d.taken && [t(`say.${d.taken}`), d.takenWhat].filter(Boolean).join(': '), 'taken'), row(t('st.5'), [...Object.entries(CONDITIONS).filter(([, v]) => d.conditions.includes(v)).map(([k]) => t(`cond.${k}`)), d.medicines, d.allergy].filter(Boolean).join(', '), 'health')),
      h('label', { class: 'agree' }, h('input', { type: 'checkbox', checked: d.consent, onchange: (e) => { d.consent = e.target.checked; } }), h('span', {}, t('rv.consent')))];
  }, ok: () => (d.consent ? '' : t('as.need.consent')) },
};
let moved = null; // tells an open body view that the part was worked out

function remember() {
  const { name, age, sex, pregnant, conditions, medicines, allergy, surgery, family, tobacco, alcohol } = d;
  save({ people: { ...state.people, [d.who]: { ...person(d.who), name, age: d.months ? '' : age, sex, pregnant, conditions, medicines, allergy, surgery, family, tobacco, alcohol } } });
}
const profile = () => ({ who: d.who, age: ageText(), pregnant: Boolean(d.pregnant), conditions: d.conditions });

/** Asks the server which part it is and what else to ask, while the person answers the first cards. */
function plan() {
  const mine = d, text = concern();
  if (d.plan?.for === text || !text) return;
  d.plan = null; d.answers = [];
  if (!navigator.onLine) return;
  const job = followUp({ text: text.slice(0, 600), lang: state.lang, profile: profile() }).then((p) => {
    if (d !== mine || concern() !== text) return;
    if (p.kind === 'emergency') { if (!d.safe.length) emergency(p.guide, { off: () => d.safe.push(text) }); return; }
    if (!p.health && !d.topics.length) { toast(t('ans.other')); d.card = 'problem'; if (location.hash.startsWith('#/assess')) redraw(); return; }
    d.plan = { ...p, for: text };
    if (!d.chosen && (!d.part || !d.topics.length) && p.region) { d.part = p.region; if (d.card === 'where') moved?.(); }
    keep();
  }, () => {}).finally(() => { if (asking === job) asking = null; });
  asking = job;
}

/* Moving between cards */

const deck = () => Object.keys(CARDS).filter((k) => !CARDS[k].when || CARDS[k].when());
const keep = () => { clearTimeout(soon); soon = 0; if (d) save({ draft: d }); };
/** Saves a moment after each change, so closing the app in the middle of a card loses nothing. */
const keepSoon = () => { clearTimeout(soon); soon = setTimeout(keep, 250); };
addEventListener('pagehide', () => soon && keep());
/** After "delete everything": nothing typed here stays in memory. */
export function forget() { clearTimeout(soon); soon = 0; d = null; asking = null; }
/** The follow-up questions did not come: go on without them. */
function skip() { d.card = d.back ? 'review' : 'health'; d.back = null; keep(); }
function step(by) {
  const keys = Object.keys(CARDS), all = deck(); let at = keys.indexOf(d.card);
  do at += by; while (keys[at] && !all.includes(keys[at]));
  d.card = keys[at] || d.card; keep(); redraw();
}
function next() {
  const wrong = CARDS[d.card].ok?.();
  if (wrong === false) return;
  if (wrong) { const el = document.getElementById('wrong'); el.textContent = wrong; el.scrollIntoView({ block: 'center' }); return; }
  if (d.card === 'review') { finish(); return; }
  if (!d.back) { step(1); return; }
  // Changed from the last page: go straight back there. A new age group has its own danger signs, and a
  // new problem its own questions, so those are shown first.
  if (d.card === 'who' && group() !== d.back.group) { d.back.group = group(); d.card = 'signs'; } else if (d.card === 'problem' && concern() !== d.back.text) { d.back.text = concern(); d.card = 'where'; } else if (d.card === 'where' && !d.symptoms.length) d.card = 'symptoms'; else if (d.card === 'symptoms' && (asking || d.plan?.questions?.some((_, i) => !d.answers[i]))) d.card = 'follow'; else { d.card = 'review'; d.back = null; }
  keep(); redraw();
}
function redraw() { const old = document.getElementById('assess'); if (d) keepSoon(); if (old) { old.replaceWith(draw()); scrollTo(0, 0); document.getElementById('ask-title')?.focus({ preventScroll: true }); } }

/** Six real sections. The one being filled in shows how much of it is done. */
function sections(step) {
  const all = deck(), mine = all.filter((k) => CARDS[k].step === step), at = (mine.indexOf(d.card) + 1) / mine.length;
  return h('div', { class: 'bar six', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5, 6].map((n) => h('i', {}, h('b', { style: `width:${n < step ? 100 : n === step ? Math.round(at * 100) : 0}%` }))));
}
function draw() {
  const c = CARDS[d.card], title = c.title(), inside = c.draw();
  const box = h('div', { class: 'card-in' }, inside);
  const words = () => [title, c.sub?.(), ...[...box.querySelectorAll('.ask, .hint, .pick, .sign, .field, dt, dd')].map((x) => (x.firstChild?.nodeType === 3 ? x.firstChild.data : x.textContent))].filter(Boolean).join('.\n').slice(0, 3000);
  return h('div', { class: 'page flow', id: 'assess', 'data-card': d.card, oninput: keepSoon, onchange: keepSoon, onclick: (e) => { if (e.target.closest('.pick')) keepSoon(); } },
    h('div', { class: 'flow-top' }, h('button', { class: 'round pale', type: 'button', 'aria-label': t('back'), onclick: () => { if (d.back) { d.card = 'review'; d.back = null; redraw(); } else if (d.card === 'who') go('home'); else step(-1); } }, icon('chevron-left')),
      h('div', {}, h('p', {}, h('b', {}, t('step', { n: c.step })), ` · ${t(`st.${c.step}`)}`), sections(c.step)), speaker(words)),
    c.step === 4 && d.card !== 'where' && concern() && h('p', { class: 'topic-now' }, icon('activity'), h('span', {}, [concern(), d.part && d.chosen && partName(d.part, d.side)].filter(Boolean).join(' · '))),
    h('h1', { id: 'ask-title', tabindex: -1 }, title), c.sub && h('p', { class: 'lead' }, c.sub()), box, h('p', { class: 'wrong', id: 'wrong', role: 'alert' }),
    h('div', { class: 'sticky' }, h('button', { class: 'btn neel wide', type: 'button', onclick: next }, t(c.go || 'next'), icon('arrow-right'))));
}

/** Starts a health check from the 3D body, with the part and what was noticed there already filled in. */
export function begin(part, side, symptoms = []) {
  d = { ...blank(isPlace(part) ? part : '', side || ''), symptoms }; keep(); go('assess');
}

export function pageAssess(arg = '') {
  if (arg === 'new' || arg.startsWith('part-') || !d) {
    const [, part, side] = arg.split('-');
    d = arg !== 'new' && !part && state.draft ? { ...blank(), ...state.draft } : blank(isPlace(part) ? part : '', side || '');
    if (d.part && !d.plan && d.text) plan();
    if (arg) history.replaceState(null, '', '#/assess');
  }
  if (!CARDS[d.card]) d.card = 'who';
  if (d.card === 'follow' && !CARDS.follow.when()) skip();
  return draw();
}

/* Preparing the summary */

const en = (k) => english[k] || k;
function details() {
  return { sex: d.sex, place_on_body: d.part ? `${d.side} ${en(`r.${d.part}`)}`.trim() : '', symptoms: [...d.symptoms.map((s) => (s.startsWith('sx.') ? en(s) : s)), d.more].filter(Boolean).slice(0, 16),
    started: d.date || (d.start !== '' ? en(`d.start.${d.start}`) : ''), change: d.trend ? en(d.trend === 'unsure' ? 'say.unsure' : `d.trend.${d.trend}`) : '', severity: d.bad ? `${d.bad} out of 10` : '', pattern: d.pattern ? en(d.pattern === 'unsure' ? 'say.unsure' : `d.pattern.${d.pattern}`) : '',
    better_or_worse_with: d.better, had_before: d.before && en(`say.${d.before}`), already_taken: d.taken && [en(`say.${d.taken}`), d.takenWhat].filter(Boolean).join(': '), medicines_now: d.medicines, allergies: d.allergy, past_operations: d.surgery,
    smoking_or_alcohol: [d.tobacco && 'uses tobacco', d.alcohol && 'drinks alcohol'].filter(Boolean).join(', '), illness_in_family: d.family, follow_up_answers: (d.plan?.questions || []).map((x, i) => d.answers[i] && `${x.q} ${d.answers[i]}`.slice(0, 300)).filter(Boolean) };
}

/** What the phone can show by itself: the written guide for this problem. Medicine lines are left to the doctor. */
function saved(text) {
  const words = [d.text, ...d.topics.map((x) => en(TOPICS[x].say))].join(', '), id = offlineGuide(rules, words);
  const level = classify(rules, text).level === 'yellow' ? 'yellow' : 'info';
  if (!id || id === 'paracetamol') return { kind: 'unsure', level, offline: true };
  const free = (kind) => lines(id, kind).filter((_, i) => !/paracetamol|ibuprofen|aspirin|antibiotic|tablet|medicine/i.test(en(`g.${id}.${kind}.${i}`)));
  return { kind: 'guide', level, guide: id, headline: '', do: free('do'), avoid: free('dont'), doctor: [], possible: [], sources: [{ title: guide(id).source, url: guide(id).url }], offline: true };
}

async function finish() {
  const mine = d, text = concern(), stop = new AbortController(), stage = h('p', { class: 'stage-text', role: 'status' }, t('stage.understanding')), bar = h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: 'width:12%' }));
  document.getElementById('assess').replaceWith(h('div', { class: 'page flow working', id: 'assess' }, bodyView({ part: d.part, side: d.side, still: true }), stage, bar, h('button', { class: 'quiet', type: 'button', onclick: () => { stop.abort(); if (d === mine) document.getElementById('assess')?.replaceWith(draw()); } }, t('mic.cancel')), h('p', { class: 'note' }, t('ans.note'))));
  scrollTo(0, 0);
  let answer;
  try {
    answer = await ask({ query: text.slice(0, 600), lang: state.lang, history: [], not_emergency: d.safe.length > 0, profile: profile(), details: details() }, (e) => {
      stage.textContent = t(`stage.${e.stage}`); bar.firstChild.style.width = { understanding: '25%', reading: '55%', checking: '82%' }[e.stage] || '90%';
    }, stop.signal);
  } catch { answer = saved(text); }
  if (d !== mine || stop.signal.aborted) return;
  clearTimeout(soon); soon = 0;
  const { plan: planned, consent, safe, card, ...facts } = d;
  const check = { id: d.id, at: Date.now(), lang: state.lang, concern: text, level: answer.level || 'info', question_en: answer.question_en || planned?.question_en || '', age: ageText(), group: group(), details: details(), d: facts, answer };
  save({ checks: [check, ...state.checks.filter((c) => c.id !== check.id)].slice(0, 40), draft: null }); d = null;
  if (location.hash.startsWith('#/assess')) go(`result/${check.id}`); else toast(t('rs.title'));
}

/* The summary */

const panel = (cls, name, title, ...inside) => h('section', { class: `card part ${cls}` }, h('h2', {}, icon(name), title), h('div', { class: 'body' }, inside));

export function drawResult(c, demo = false) {
  const a = c.answer, f = c.d, urgent = content.signs[c.group].map((s, i) => s.level === 'red' && t(`s.${c.group}.${i}`)).filter(Boolean);
  const signs = [...f.symptoms.map(symptomText), f.more].filter(Boolean), since = f.date ? day(f.date) : f.start !== '' ? t(`d.start.${f.start}`) : '';
  const missing = !demo && ['start', 'trend', 'bad', 'taken'].some((k) => !f[k] && !(k === 'start' && f.date));
  const possible = (a.possible || []).map((x) => { const at = x.indexOf(':'); return at > 0 ? [x.slice(0, at), x.slice(at + 1).trim()] : [x, '']; });
  const emergencyNow = a.kind === 'emergency';
  const text = [t('rs.title'), emergencyNow ? `${t('red.title')}. ${t('red.body')}` : t(`level.${c.level}`), a.headline, possible.length && `${t('rs.maybe')}. ${t('rs.maybe.sub')}`, ...possible.map((x) => x.join(': ')), a.do?.length && `${t('rs.care')}:`, ...(a.do || []), a.avoid?.length && `${t('ans.avoid')}:`, ...(a.avoid || []),
    t('med.rule'), `${t('rs.warn')}: ${t('rs.warn.sub')}`, ...(a.doctor || []), `${t('rs.urgent')}:`, ...urgent, t('ans.note')].filter(Boolean).join('\n');
  const mine = h('div', { class: 'stackup' });
  if (!demo) files('rx').then((all) => { const own = all.filter((x) => x.who === f.who); if (own.length) mine.append(h('h3', {}, t('med.have')), h('p', { class: 'hint' }, icon('info'), t('rx.original')), ...own.slice(0, 3).map((x) => rxCard(x))); }).catch(() => {});
  const facts = Object.entries({ 'Sex at birth': c.details.sex, 'Body part': c.details.place_on_body, Symptoms: c.details.symptoms.join(', '), Started: c.details.started, Change: c.details.change, 'Severity (own rating)': c.details.severity, Pattern: c.details.pattern, 'Better or worse with': c.details.better_or_worse_with, 'Had before': c.details.had_before, 'Already taken': c.details.already_taken, 'Regular medicines': c.details.medicines_now, Allergies: c.details.allergies, Operations: c.details.past_operations, 'Tobacco or alcohol': c.details.smoking_or_alcohol, 'Family illness': c.details.illness_in_family, 'Other answers': c.details.follow_up_answers.join('; ') }).filter(([, v]) => v);
  const note = () => openNote({ patient: f.name || PATIENT[f.who], about: { age: c.age, pregnant: f.pregnant, conditions: f.conditions }, level: emergencyNow ? 'red' : c.level, at: c.at, items: [{ own: c.concern, en: c.question_en, lang: c.lang }], extra: facts });
  const actions = !demo && h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: note }, icon('clipboard-list'), t('doc.button')), h('button', { class: 'btn', type: 'button', onclick: () => sendText(`${c.concern}\n\n${text}`) }, icon('share-2'), t('ans.share')));
  const where = isPlace(f.part) ? `#/body/${[f.part, f.side].filter(Boolean).join('-')}` : '#/body';
  // What to do comes first, then when it is urgent. The body is a small picture that opens the full view.
  return page(demo ? h('p', { class: 'hint demo' }, icon('info'), h('b', {}, t('rs.example'))) : backTo('records'), h('h1', {}, t('rs.title')),
    a.offline && h('p', { class: 'hint' }, icon('wifi-off'), t(navigator.onLine ? 'conn.server' : 'rs.offline')),
    h('section', { class: `card next ${emergencyNow ? 'red' : c.level}` }, band(emergencyNow ? 'red' : c.level, emergencyNow ? t('red.title') : t(`level.${c.level}`)), h('div', { class: 'body' },
      emergencyNow && [h('p', { class: 'headline' }, t('red.body')), callButton('112'), callButton('108')], a.if_now && h('a', { class: 'btn call', href: 'tel:108' }, icon('phone'), t('red.ifnow')),
      a.headline && h('p', { class: a.headline.length > 110 ? 'headline long' : 'headline' }, a.headline), c.level === 'green' && h('p', { class: 'hint' }, icon('info'), t('rs.not')), missing && h('p', { class: 'hint' }, icon('info'), t('rs.missing')), listenButton(text, c.lang))),
    h('div', { class: 'result' },
      h('div', { class: 'right' },
        emergencyNow && guide(a.guide) && panel('', 'shield-plus', `${t('red.meanwhile')}: ${t(`g.${a.guide}.title`)}`, guideBody(a.guide)),
        panel('warn', 'triangle-alert', t('rs.warn'), a.doctor?.length > 0 && [h('p', {}, t('rs.warn.sub')), list('', 'circle-alert', a.doctor)], h('div', { class: 'urgent' }, h('h3', {}, t('rs.urgent')), list('stop', 'siren', urgent)), h('div', { class: 'two' }, callButton('112'), callButton('108'))),
        !emergencyNow && (a.do?.length > 0 || a.avoid?.length > 0) && panel('', 'hand-heart', t('rs.care'), a.do?.length > 0 && list('yes', 'check', a.do), a.avoid?.length > 0 && [h('h3', {}, t('ans.avoid')), list('stop', 'x', a.avoid)], a.guide && a.guide !== 'paracetamol' && h('a', { class: 'btn', href: `#/aid/${a.guide}` }, icon('shield-plus'), t('ans.guide'))),
        !emergencyNow && panel('maybe', 'info', t('rs.maybe'), possible.length ? [h('p', { class: 'note' }, t('rs.maybe.sub')), h('div', { class: 'maybes' }, possible.map(([k, v]) => (v ? h('details', { class: 'fold' }, h('summary', {}, h('span', {}, k), icon('chevron-down')), h('p', {}, v)) : h('p', {}, k))))] : h('p', {}, t('rs.unsure'))),
        panel('', 'pill', t('rs.med'), h('p', { class: 'rule' }, t('med.rule')), mine, h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/rx/new' }, icon('upload'), t('rx.add')), h('a', { class: 'btn', href: '#/aid/paracetamol' }, icon('shield-plus'), t('med.safe')))),
        panel('', 'stethoscope', t('rs.when'), h('p', {}, t('rs.when.sub')), h('div', { class: 'stackup' }, outside('option main', 'https://esanjeevani.mohfw.gov.in/', 'video', t('dr.online'), t('dr.online.sub')), h('a', { class: 'option', href: '#/doctor' }, icon('stethoscope'), h('span', {}, t('dr.near')), icon('chevron-right')), h('a', { class: 'option', href: '#/hospital' }, icon('hospital'), h('span', {}, t('home.hospital')), icon('chevron-right'))))),
      h('div', { class: 'left' }, h('section', { class: 'card shown' }, h('h2', {}, t('rs.reported')), h('div', { class: 'body' },
        h('a', { class: 'thumb', href: where, 'aria-label': `${t('b.title')}: ${partName(f.part, f.side)}` }, bodyView({ part: isPlace(f.part) ? f.part : '', side: f.side, still: true, tag: false }), h('span', {}, icon('maximize'), partName(f.part, f.side))),
        h('dl', { class: 'facts' }, [[t('rs.concern'), c.concern], [t('rs.since'), since || t('rv.empty')], [t('d.bad'), f.bad ? `${f.bad} / 10` : ''], [t('rs.date'), day(c.at)]].filter(([, v]) => v).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
        signs.length > 0 && h('div', {}, h('p', { class: 'note' }, t('rs.symptoms')), h('ul', { class: 'tags' }, signs.map((x) => h('li', {}, x)))))),
        a.sources?.length > 0 && h('details', { class: 'card part' }, h('summary', {}, icon('book-open'), t('ans.sources')), h('ul', {}, a.sources.map((x) => h('li', {}, x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.title) : x.title, x.org && `, ${x.org}`, x.quote && h('q', { lang: 'en' }, `${x.quote}…`))))),
        !demo && h('p', { class: 'badge' }, icon('check'), t('rs.save')), actions, !demo && h('a', { class: 'btn', href: '#/ask' }, icon('mic'), t('ans.follow')),
        h('p', { class: 'note' }, t('ans.note')), h('a', { class: 'btn neel wide', href: '#/assess/new' }, t(demo ? 'rs.own' : 'home.start'), icon('arrow-right')),
        !demo && h('button', { class: 'quiet', type: 'button', onclick: () => sure(t('rx.delete'), () => { save({ checks: state.checks.filter((x) => x.id !== c.id) }); go('records'); }) }, t('rx.delete')))));
}

export function pageResult(id) {
  const c = state.checks.find((x) => x.id === id);
  return c ? drawResult(c) : page(backTo('records'), h('p', { class: 'lead' }, t('hist.empty')));
}
export function pageExample() {
  const box = h('div', { class: 'page' }, h('i', { class: 'spin' }));
  fetch('data/demo.json').then((r) => r.json()).then((x) => {
    const lang = x.answers[state.lang] ? state.lang : 'en';
    box.replaceWith(drawResult({ ...x.check, at: Date.now(), lang, concern: t('topic.cough'), answer: x.answers[lang], level: x.answers[lang].level }, true));
  }).catch(() => { box.replaceChildren(h('p', { class: 'lead' }, t('err.offline'))); });
  return box;
}
