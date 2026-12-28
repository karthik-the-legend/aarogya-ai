import { DEFAULT_SERVER } from './config.js';
import { state } from './store.js';

export const isNative = Boolean(window.Capacitor?.isNativePlatform?.());

export class ApiError extends Error {
  constructor(code) { super(code); this.code = code; }
}

// On this project's own server the pages and the answers share one address. The phone app
// and the public website are served from elsewhere and need the server's address.
const apart = isNative || Boolean(globalThis.location?.hostname?.endsWith('.github.io'));

export function serverUrl() {
  return (state.server || (apart ? DEFAULT_SERVER : '')).replace(/\/+$/, '');
}

async function call(path, options, ms, stop) {
  if (apart && !serverUrl()) throw new ApiError('server');
  let response;
  const over = new AbortController(), late = setTimeout(() => over.abort(), ms); // the whole reply must arrive in this time
  stop?.addEventListener('abort', () => { clearTimeout(late); over.abort(); });
  try {
    response = await fetch(serverUrl() + path, { ...options, signal: over.signal });
  } catch {
    throw new ApiError(navigator.onLine ? 'server' : 'offline');
  }
  if (response.status === 429) throw new ApiError('busy');
  if (!response.ok) throw new ApiError('server');
  return response;
}

const json = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Calls onStage for progress and resolves with the final answer event. */
export async function ask(body, onStage, stop) {
  const response = await call('/api/ask', json(body), 90000, stop);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += value || '';
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const event = JSON.parse(line);
        if (event.type === 'answer') return event;
        if (event.type === 'error') throw new ApiError('server');
        onStage(event);
      }
      if (done) break;
    }
  } catch (e) {
    throw e instanceof ApiError ? e : new ApiError(navigator.onLine ? 'server' : 'offline');
  }
  throw new ApiError('server');
}

export async function listen(blob, lang) {
  const form = new FormData();
  form.append('audio', blob, 'question');
  form.append('lang', lang);
  return (await call('/api/listen', { method: 'POST', body: form }, 45000)).json();
}

export async function speak(text, lang) {
  return (await call('/api/speak', json({ text, lang }), 45000)).blob();
}

export async function health(ms = 6000) {
  const info = await (await call('/api/health', {}, ms)).json();
  if (info.app !== 'aarogya') throw new ApiError('server');
  return info;
}

/** What to ask next about a problem, or that it is an emergency. */
export async function followUp(body) {
  return (await call('/api/follow-up', json(body), 30000)).json();
}
