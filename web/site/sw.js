// Keeps the website's emergency numbers, danger check and first aid available
// without internet, in every language. Network first, so corrections arrive.
const CACHE = 'site-7';
const LANGS = ['en', 'hi', 'bn', 'mr', 'te', 'ta', 'gu', 'kn', 'od', 'ml', 'pa'];
const FILES = [
  './', 'site.css', 'site.js', 'check.js', 'theme.js', 'facts.json', '../css/fonts.css', '../css/tokens.css', '../data/demo.json', '../js/triage.js', '../js/store.js', '../js/voice.js', '../js/api.js', '../js/config.js',
  '../data/triage.json', '../data/content.json', '../icons/icon.svg', '../icons/mark.svg', 'p-hero.webp', '../img/flat.webp', '../icons/sprite.svg', '../fonts/plus-jakarta-sans.woff2', '../fonts/inter.woff2', '../fonts/name-devanagari.woff2', '../fonts/name-bengali.woff2', '../fonts/name-telugu.woff2', '../fonts/name-tamil.woff2', '../fonts/name-gujarati.woff2', '../fonts/name-kannada.woff2', '../fonts/name-oriya.woff2', '../fonts/name-malayalam.woff2', '../fonts/name-gurmukhi.woff2',
  ...LANGS.flatMap((l) => [`i18n/${l}.json`, `../data/i18n/${l}.json`]),
];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('site-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));

// On a very weak network the stored copy is shown after four seconds instead of a blank page,
// and for the next minute it is not waited for again.
let slow = 0;
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /\/api\/|\.apk$/.test(url.pathname)) return;
  // a page opened by any other address, such as index.html, is the same single page
  const stored = () => caches.open(CACHE).then(async (c) => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? c.match('./') : undefined));
  let answered = false;
  const network = async () => {
    const response = await fetch(e.request); answered = true;
    if (response.status === 200) { const copy = response.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(url.pathname, copy))); }
    return response;
  };
  const late = () => new Promise((show) => { setTimeout(() => stored().then((r) => { if (r && !answered) { slow = Date.now() + 60000; show(r); } }), Date.now() < slow ? 300 : 4000); });
  if (/\/(fonts|icons|img)\/|\.webp$/.test(url.pathname)) e.respondWith(stored().then((r) => r || network()));
  else e.respondWith(Promise.race([network().catch(async () => (await stored()) || Response.error()), late()]));
});
