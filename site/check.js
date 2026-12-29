// The danger check: tap the signs first, write second. The signs, the rules, the
// first-aid steps and their wording all come from the app's own files.
import { classify } from '../js/triage.js';

const WHO = { newborn: 'baby', child: 'person-standing', pregnant: 'heart-handshake', adult: 'user-round' };
// Sentences the rules already know, taken from tests/triage_cases.json and the app's topics.
const DANGER = {
  en: 'my father fainted and is not waking up', hi: 'छाती में बहुत दर्द हो रहा है', bn: 'সাপে কামড়েছে', mr: 'साप चावला', te: 'పాము కాటు వేసింది',
  ta: 'பாம்பு கடித்து விட்டது', gu: 'સાપ કરડ્યો છે', kn: 'ಹಾವು ಕಚ್ಚಿದೆ', od: 'ସାପ କାମୁଡ଼ିଛି', ml: 'പാമ്പ് കടിച്ചു', pa: 'ਸੱਪ ਨੇ ਡੰਗ ਮਾਰਿਆ',
};

export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(Boolean));
  return e;
}
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `../icons/sprite.svg#${name}`);
  svg.append(use);
  return svg;
}

const ids = (t, id, part, n) => Array.from({ length: n }, (_, i) => t(`g.${id}.${part}.${i}`));
export const callLink = (t, n) => el('a', { class: 'call', href: `tel:${n}` }, icon(n === '108' ? 'ambulance' : 'phone'), t('call', n));
export function guideText({ t, content }, id) {
  const g = content.guides.find((x) => x.id === id);
  return g ? [t(`g.${id}.title`), ...ids(t, id, 'do', g.do), g.dont && t('aid.dont'), ...ids(t, id, 'dont', g.dont)].filter(Boolean) : [];
}

/** The app's first-aid guide, word for word. `open`: true, false (folded) or 'bare' (no title). */
export function guideSteps({ t, content }, id, open) {
  const g = content.guides.find((x) => x.id === id);
  if (!g) return null;
  const lists = [el('ol', { class: 'do' }, ids(t, id, 'do', g.do).map((s) => el('li', { text: s }))),
    g.dont > 0 && el('h2', { class: 'sub', text: t('aid.dont') }), g.dont > 0 && el('ul', { class: 'dont' }, ids(t, id, 'dont', g.dont).map((s) => el('li', {}, icon('x'), el('span', { text: s })))),
    el('p', { class: 'src' }, `${t('ans.sources')}: `, el('a', { href: g.url, rel: 'noopener', lang: 'en', text: g.source }))];
  if (open === 'bare') return el('div', {}, lists);
  return open
    ? el('div', { class: 'steps' }, el('h2', { text: g.urgent ? `${t('red.meanwhile')}: ${t(`g.${id}.title`)}` : t(`g.${id}.title`) }), lists)
    : el('details', { class: 'steps' }, el('summary', {}, el('span', { text: t(`g.${id}.title`) }), icon('chevron-down')), lists);
}

/** `ctx` holds t (words), lang, rules, content and listen (a button maker, or nothing). */
let now = null; // what is open: the signs with their ticks, or a result. It stays when the language is changed.

export function mountCheck(box, ctx) {
  const { t, rules, content } = ctx;
  const code = ctx.lang === 'od' ? 'or' : ctx.lang;
  const call = (n) => callLink(t, n);
  const head = (level, name, word) => el('p', { class: 'tag' }, icon(name), word);

  const steps = (id, open) => guideSteps(ctx, id, open);
  const fresh = () => { now = null; start(true); };

  let still = false; // drawing the same thing again in another language: the page does not jump
  function show(...kids) {
    box.replaceChildren(...kids.flat().filter(Boolean));
    if (still) return;
    const title = box.querySelector('[tabindex="-1"]');
    title?.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function result({ level, guides, wrote, on = [], group }) {
    now = { result: { level, guides, wrote, on, group } };
    const ticked = on.map((i) => t(`s.${group}.${i}`));
    const said = wrote ? el('p', { class: 'said' }, el('span', { text: t('you') }), el('q', { text: wrote }))
      : ticked.length > 0 && el('ul', { class: 'said' }, ticked.map((s) => el('li', { text: s })));
    const again = el('button', { class: 'btn', type: 'button', onclick: fresh }, icon('refresh-cw'), t('check.again'));
    const speak = (parts) => ctx.listen?.(parts.filter(Boolean).join('\n'));
    const heading = (text) => el('h2', { class: 'verdict', tabindex: '-1', text });
    const aloud = (id) => guideText(ctx, id);

    if (level === 'red') {
      const numbers = guides[0] === 'crisis' ? ['112', '108', '14416'] : ['112', '108'];
      // The fainting guide sends people to "Not breathing", so that one is offered too.
      return show(el('div', { class: 'result red' }, head(level, 'siren', t('level.red')), heading(t('red.call')), el('div', { class: 'calls' }, numbers.map(call)), el('p', { text: t('red.body') })),
        said, el('div', { class: 'row' }, speak([t('red.call'), t('red.body'), ...aloud(guides[0])])), guides.map((g, i) => steps(g, i === 0)),
        guides.includes('unconscious') && !guides.includes('not_breathing') && steps('not_breathing', false), el('div', { class: 'row' }, again));
    }
    if (level === 'yellow') {
      const watch = (content.signs[group] || []).flatMap((s, i) => (s.level === 'red' ? [t(`s.${group}.${i}`)] : []));
      return show(el('div', { class: 'result yellow' }, head(level, 'triangle-alert', t('check.yellow')), heading(t('check.yellow.body'))),
        said, el('div', { class: 'row' }, speak([t('check.yellow'), t('check.yellow.body'), ...aloud(guides[0])])), watch.length > 0 && el('div', { class: 'steps' }, el('h2', { text: t('watch') }), el('p', { text: t('watch.sub') }), el('ul', { class: 'watch' }, watch.map((s) => el('li', {}, icon('siren'), el('span', { text: s }))))),
        guides.map((g) => steps(g, true)), el('div', { class: 'row' }, wrote && el('button', { class: 'btn main', type: 'button', onclick: fresh }, icon('clipboard-list'), t('tap')), !wrote && again));
    }
    return show(el('div', { class: 'result green' }, head(level, 'circle-check', wrote ? t('green.title') : t('check.green')), heading(t('green.not')),
      el('p', { text: wrote ? t('green.miss') : t('check.green.body') }), el('div', { class: 'calls' }, call('112'), call('108'))),
      said, el('div', { class: 'row' }, speak([wrote ? t('green.title') : t('check.green'), t('green.not'), wrote ? t('green.miss') : t('check.green.body')]),
        wrote ? el('button', { class: 'btn main', type: 'button', onclick: fresh }, icon('clipboard-list'), t('tap')) : again));
  }

  function write(text) {
    const wrote = text.trim();
    if (!wrote) return;
    const { level, guide } = classify(rules, wrote);
    result({ level, guides: guide ? [guide] : [], wrote });
  }

  function signs(group, ticks = []) {
    const list = content.signs[group];
    now = { group, ticks };
    const boxes = list.map((_, i) => el('input', { type: 'checkbox', id: `sign-${i}`, checked: ticks.includes(i) }));
    const done = el('span');
    const relabel = () => { now.ticks = boxes.map((b, i) => (b.checked ? i : -1)).filter((i) => i >= 0); done.textContent = t(boxes.some((b) => b.checked) ? 'check.result' : 'check.none'); };
    const finish = () => {
      const on = list.filter((_, i) => boxes[i].checked);
      const level = on.some((s) => s.level === 'red') ? 'red' : on.length ? 'yellow' : 'green'; // the same decision as the app's sign checker
      result({ level, group, on: now.ticks, guides: [...new Set(on.filter((s) => s.level === level).map((s) => s.guide).filter(Boolean))].slice(0, 2) });
    };
    relabel();
    show(el('button', { class: 'back', type: 'button', onclick: fresh }, icon('chevron-left'), t('back')),
      el('h2', { tabindex: '-1', text: t(`check.${group}`) }), el('p', { class: 'soft', text: t('check.sub') }),
      el('div', { class: 'signs', onchange: relabel }, list.map((s, i) => el('label', { for: `sign-${i}` }, icon(s.icon), el('span', { text: t(`s.${group}.${i}`) }), boxes[i]))),
      el('div', { class: 'stick' }, el('button', { class: 'btn main wide', type: 'button', onclick: finish }, done)));
  }

  function start(move) {
    const input = el('input', { id: 'say', autocomplete: 'off', maxlength: 300, enterkeyhint: 'go', value: now?.text, oninput: () => { now = { text: input.value }; } });
    const examples = [DANGER[ctx.lang], t('topic.loose.ask'), t('topic.cough.ask')];
    const kids = [el('h2', { tabindex: '-1', text: t('check.who') }),
      el('div', { class: 'who' }, Object.keys(content.signs).map((g) => el('button', { type: 'button', onclick: () => signs(g) }, icon(WHO[g]), el('span', { text: t(`check.${g}`) }), icon('chevron-right')))),
      el('form', { class: 'write', onsubmit: (e) => { e.preventDefault(); write(input.value); } }, el('h2', { text: t('type.title') }), el('p', { class: 'soft', text: t('type.warn') }),
        el('label', { for: 'say', text: t('type.label') }), el('div', { class: 'line' }, input, el('button', { class: 'btn', type: 'submit', text: t('type.check') })),
        el('p', { class: 'eg-title', id: 'eg', text: t('type.eg') }), el('div', { class: 'eg', role: 'group', 'aria-labelledby': 'eg' }, examples.map((x) => el('button', { type: 'button', text: x, onclick: () => write(x) }))),
        el('p', { class: 'soft', text: t('type.private') }))];
    if (move) show(kids); else box.replaceChildren(...kids);
  }
  box.lang = code;
  still = true;
  if (now?.result) result(now.result); else if (now?.group) signs(now.group, now.ticks); else start(false);
  still = false;
  return (group, moved) => { if (moved || !(now?.group || now?.result)) signs(group); };
}
