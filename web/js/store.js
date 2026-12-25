// All personal data stays in this browser's storage.
const KEY = 'aarogya.v3';
const EMPTY = { lang: '', voice: true, size: '1', server: '', profile: { age: '', pregnant: false, conditions: [] }, past: [] };

let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first run or blocked storage */ }

export const state = { ...EMPTY, ...saved, profile: { ...EMPTY.profile, ...saved.profile } };

export function save(changes = {}) {
  Object.assign(state, changes);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked: keep going */ }
}

export function remember(entry) {
  save({ past: [entry, ...state.past.filter((p) => p.id !== entry.id)].slice(0, 60) });
}
