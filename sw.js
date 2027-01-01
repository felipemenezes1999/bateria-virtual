/* Uso offline quando hospedado em http(s): guarda tudo após a primeira visita. */
const V = 'bateria-v11';
const KITS = ['classico', 'rock', 'jazz', 'eletronico', 'metal', 'extras'].map(k => `samples/${k}.js`);
const IMGS = ['extras-land', 'logo-prato', ...KITS.slice(0, 5).flatMap(k => ['land', 'port'].flatMap(o => [`${k.slice(8, -3)}-${o}`, `${k.slice(8, -3)}-${o}-room`]))].map(f => `img/${f}.webp`);
const SHELL = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'icons/icon.svg',
  ...['core', 'config', 'scenes', 'engine', 'art', 'stage', 'metronome', 'rhythms', 'music', 'recorder', 'practice', 'midi', 'swell', 'ui', 'musicui', 'licencas', 'credits', 'panels', 'main'].map(f => `js/${f}.js`),
  ...['barlow-latin-400', 'barlow-latin-500', 'barlow-latin-600', 'barlow-semi-condensed-latin-500', 'barlow-semi-condensed-latin-600', 'barlow-semi-condensed-latin-700'].map(f => `fonts/${f}-normal.woff2`)];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll([...SHELL, ...KITS, ...IMGS])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('bateria-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
