// Phone-side copy of backend/triage.py, using the same rules file.
// Lets the app recognise an emergency with no network.
const BOUNDARY = /[.!?,;\n।]|\band\b|\bbut\b|\balso\b/;
const WINDOW = 24;

export function compile(data) {
  return {
    negation: data.negation,
    offline: (data.offline || []).map(({ guide, words }) => ({ guide, words: new RegExp(words, 'i') })),
    rules: data.rules.map((r) => ({
      ...r,
      en: (r.en || []).map((p) => new RegExp(p, 'g')),
      all: (r.all || []).map((p) => new RegExp(p)),
      native: r.native || [],
    })),
  };
}

function negated(cues, text, start, end) {
  const before = text.slice(Math.max(0, start - WINDOW), start).split(BOUNDARY).pop();
  const after = text.slice(end, end + WINDOW).split(BOUNDARY)[0];
  return cues.some((c) => before.includes(c) || after.includes(c));
}

function matches({ negation }, rule, text) {
  if (rule.all.length) return rule.all.every((p) => p.test(text));
  for (const p of rule.en) {
    for (const m of text.matchAll(p)) {
      if (!negated(negation, text, m.index, m.index + m[0].length)) return true;
    }
  }
  for (const phrase of rule.native) {
    for (let i = text.indexOf(phrase); i !== -1; i = text.indexOf(phrase, i + 1)) {
      if (!negated(negation, text, i, i + phrase.length)) return true;
    }
  }
  return false;
}

/** The written guide that fits a question, for when no answer can be fetched. */
export function offlineGuide(compiled, query) {
  return classify(compiled, query).guide || compiled.offline.find((g) => g.words.test(query))?.guide || '';
}

export function classify(compiled, query) {
  const text = ` ${query.toLowerCase()} `.replaceAll('’', "'");
  for (const level of ['red', 'yellow']) {
    for (const rule of compiled.rules) {
      if (rule.level === level && matches(compiled, rule, text)) {
        return { level, category: rule.id, guide: rule.guide || '' };
      }
    }
  }
  return { level: 'green', category: '', guide: '' };
}
