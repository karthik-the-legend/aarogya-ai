// Run by test_app.py: offline guides in every language, and splitting text for speech.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classify, compile, offlineGuide } from '../web/js/triage.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const rules = compile(read('../web/data/triage.json'));
for (const lang of ['en', 'hi', 'kn', 'ta', 'te', 'ml', 'mr', 'bn', 'gu', 'pa', 'od']) {
  const words = read(`../web/data/i18n/${lang}.json`);
  assert.equal(offlineGuide(rules, words['ex.1']), 'high_fever', `${lang}: ${words['ex.1']}`);
  assert.equal(offlineGuide(rules, words['ex.2']), 'diarrhoea', `${lang}: ${words['ex.2']}`);
  assert.equal(offlineGuide(rules, words['ex.3']), '', `${lang}: ${words['ex.3']}`);
  assert.equal(offlineGuide(rules, words['topic.loose.ask']), 'diarrhoea', `${lang}: ${words['topic.loose.ask']}`);
  assert.equal(offlineGuide(rules, words['topic.fever.ask']), 'high_fever', `${lang}: ${words['topic.fever.ask']}`);
  assert.equal(offlineGuide(rules, words['g.paracetamol.title']), 'paracetamol', `${lang}: ${words['g.paracetamol.title']}`);
}

// A tap on a common problem must never raise a false alarm.
for (const lang of ['en', 'hi', 'kn', 'ta', 'te', 'ml', 'mr', 'bn', 'gu', 'pa', 'od']) {
  const words = read(`../web/data/i18n/${lang}.json`);
  for (const { id } of read('../web/data/content.json').topics) assert.notEqual(classify(rules, words[`topic.${id}.ask`]).level, 'red', `${lang} ${id}`);
}

globalThis.window = {}; globalThis.localStorage = { getItem: () => null, setItem() {} };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
const { pieces } = await import('../web/js/voice.js');
const text = Array.from({ length: 20 }, (_, i) => `Line ${i} ${'x'.repeat(60)}`).join('\n');
assert.equal(pieces(text).join('\n'), text);
assert.ok(pieces(text)[0].length <= 160 && pieces(text).every((p) => p.length <= 420));
