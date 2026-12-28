import { speak } from './api.js';
import { state } from './store.js';

const MAX_SECONDS = 28; // the speech service takes up to 30

/** Starts recording. `done` resolves with a Blob, or null if cancelled or silent. */
export async function record(onLevel) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('unsupported');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => MediaRecorder.isTypeSupported(m));
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
  const chunks = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const audio = new AudioContext();
  const meter = audio.createAnalyser();
  audio.createMediaStreamSource(stream).connect(meter);
  const samples = new Float32Array(meter.fftSize);
  let frame, cancelled = false;
  const tick = () => {
    meter.getFloatTimeDomainData(samples);
    onLevel(Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length));
    frame = requestAnimationFrame(tick);
  };
  tick();

  const done = new Promise((resolve) => {
    recorder.onstop = () => {
      cancelAnimationFrame(frame);
      stream.getTracks().forEach((t) => t.stop());
      audio.close();
      const blob = new Blob(chunks, { type: recorder.mimeType });
      resolve(cancelled || blob.size < 1000 ? null : blob);
    };
  });
  const stop = () => { clearTimeout(limit); if (recorder.state !== 'inactive') recorder.stop(); };
  const limit = setTimeout(stop, MAX_SECONDS * 1000);
  recorder.start(500);
  return { stop, cancel: () => { cancelled = true; stop(); }, done, wasCancelled: () => cancelled };
}

let player, current = 0, stopped = () => {};

/** Short pieces, so the first words play quickly while the rest is prepared. */
export function pieces(text, first = 160, size = 420) {
  const out = [''];
  for (const part of text.split('\n').filter(Boolean)) {
    const last = out[out.length - 1];
    if (last && last.length + part.length > (out.length === 1 ? first : size)) out.push(part);
    else out[out.length - 1] = last ? `${last}\n${part}` : part;
  }
  return out;
}

export function silence() {
  current += 1;
  if (player) { player.pause(); URL.revokeObjectURL(player.src); player = null; }
  stopped();
  window.speechSynthesis?.cancel();
}

/** Holds or goes on with the reading. Returns whether it is now held. */
export function pause() {
  const own = window.speechSynthesis;
  if (player) { if (player.paused) { player.play(); return false; } player.pause(); return true; }
  if (own?.speaking) { if (own.paused) { own.resume(); return false; } own.pause(); return true; }
  return false;
}

/** Reads aloud with the server's voice, or the phone's own voice when offline. */
export async function read(text, lang) {
  silence();
  const mine = current;
  const parts = pieces(text);
  let at = 0;
  try {
    const audio = new Audio(); // one element for all pieces: phones allow only the one that was tapped
    let next = speak(parts[0], lang);
    for (; at < parts.length; at += 1) {
      const blob = await next;
      if (mine !== current) return;
      if (at + 1 < parts.length) { next = speak(parts[at + 1], lang); next.catch(() => {}); }
      if (player) URL.revokeObjectURL(player.src);
      player = audio;
      const ended = new Promise((resolve, reject) => {
        audio.onended = resolve; audio.onerror = () => reject(new Error('audio')); stopped = resolve;
      });
      audio.src = URL.createObjectURL(blob);
      audio.defaultPlaybackRate = audio.playbackRate = state.slow ? 0.8 : 1; // the pitch stays the same
      await audio.play();
      await ended;
      if (mine !== current) return;
    }
  } catch (e) {
    if (mine !== current) return;
    // The browser blocked sound that nobody tapped for. The Listen button still works.
    if (e.name === 'NotAllowedError') return;
    const code = lang === 'od' ? 'or' : lang;
    const voice = window.speechSynthesis?.getVoices().find((v) => v.lang.toLowerCase().startsWith(code));
    if (!voice) throw e;
    await new Promise((resolve) => {
      const words = Object.assign(new SpeechSynthesisUtterance(parts.slice(at).join('\n')), { voice, lang: voice.lang, rate: state.slow ? 0.7 : 0.9 });
      words.onend = resolve; words.onerror = resolve;
      window.speechSynthesis.speak(words);
    });
  }
}
