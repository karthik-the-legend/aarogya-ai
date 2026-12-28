// All personal data stays in this browser's storage.
const KEY = 'aarogya.v3';
const EMPTY = { lang: '', voice: true, size: '1', server: '', slow: false, people: {}, past: [], city: '', seen: false, draft: null, checks: [], theme: '' };

let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first run or blocked storage */ }

export const state = { ...EMPTY, ...saved };
if (saved.profile) { state.people = { me: saved.profile, ...state.people }; delete state.profile; } // before 3.1 only one person was kept

export const person = (who) => ({ age: '', name: '', sex: '', pregnant: false, conditions: [], ...state.people[who] });

export function save(changes = {}) {
  Object.assign(state, changes);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked: keep going */ }
}

export function remember(entry) {
  save({ past: [entry, ...state.past.filter((p) => p.id !== entry.id)].slice(0, 60) });
}
