import { readFileSync } from 'node:fs';
import { classify, compile } from '../web/js/triage.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const rules = compile(read('../web/data/triage.json'));
console.log(JSON.stringify(read('./triage_cases.json').map(([, text]) => {
  const r = classify(rules, text);
  return [r.level, r.category];
})));
