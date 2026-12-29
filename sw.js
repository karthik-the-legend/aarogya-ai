// Keeps the whole app available offline. Pages and data: network first, so
// updates arrive; fonts and icons: cache first, they do not change.
const CACHE = 'aarogya-5.1.0';
const LANGS = ['en', 'hi', 'kn', 'ta', 'te', 'ml', 'mr', 'bn', 'gu', 'pa', 'od'];
const FILES = [
  './', 'css/app.css', 'css/fonts.css', 'css/tokens.css', 'js/theme.js', 'img/flat.webp', 'fonts/inter.woff2', 'fonts/name-devanagari.woff2', 'fonts/name-bengali.woff2', 'fonts/name-telugu.woff2', 'fonts/name-tamil.woff2', 'fonts/name-gujarati.woff2', 'fonts/name-kannada.woff2', 'fonts/name-oriya.woff2', 'fonts/name-malayalam.woff2', 'fonts/name-gurmukhi.woff2', 'fonts/plus-jakarta-sans.woff2', 'manifest.webmanifest', 'icons/icon.svg', 'icons/mark.svg', 'icons/sprite.svg', 'icons/icon-192.png', 'img/body.dat', 'js/vendor/three.js', 'data/demo.json',
  ...['anatomy', 'app', 'api', 'assess', 'bodyview', 'config', 'dom', 'records', 'regions', 'store', 'triage', 'ui', 'voice'].map((f) => `js/${f}.js`),
  'data/content.json', 'data/triage.json', ...LANGS.map((l) => `data/i18n/${l}.json`),
];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('aarogya-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));

const keep = async (request, response) => {
  if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
};

// On a very weak network the stored copy is shown after four seconds instead of a blank page,
// and for the next minute it is not waited for again.
let slow = 0;
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /\/api\/|\/site\/|\.apk$/.test(url.pathname)) return;
  // a page opened by any other address, such as index.html, is the same single page
  const stored = async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('./') : undefined);
  let answered = false;
  const network = () => fetch(e.request).then((r) => { answered = true; return keep(e.request, r); });
  const late = () => new Promise((show) => { setTimeout(() => stored().then((r) => { if (r && !answered) { slow = Date.now() + 60000; show(r); } }), Date.now() < slow ? 300 : 4000); });
  if (/\/(fonts|icons|img|vendor)\//.test(url.pathname)) e.respondWith(stored().then((r) => r || network()));
  else e.respondWith(Promise.race([network().catch(() => stored()), late()]));
});
