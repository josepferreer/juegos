// Service worker: la app funciona sin conexión una vez abierta.
// Sube VERSION en cada despliegue para que los móviles cojan los archivos nuevos.
const VERSION = 'v17';
const CACHE = `jaleo-${VERSION}`;
const FONTS = 'jaleo-fonts';
const CORE = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/main.js', './js/core/router.js', './js/core/sound.js', './js/core/store.js',
  './js/ui/dom.js', './js/ui/icons.js', './js/ui/overlay.js', './js/ui/confetti.js',
  './js/screens/home.js', './js/screens/settings.js',
  './js/games/mimica/engine.js', './js/games/mimica/words.js', './js/games/mimica/state.js',
  './js/games/mimica/flow.js', './js/games/mimica/setup.js', './js/games/mimica/turn.js', './js/games/mimica/results.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png', './icons/icon-maskable-512.png',
  './js/ui/art.js', './js/ui/form.js', './js/ui/fit.js',
  './js/games/impostor/engine.js', './js/games/impostor/words.js', './js/games/impostor/state.js',
  './js/games/impostor/setup.js', './js/games/impostor/screens.js', './js/games/impostor/room.js', './js/games/impostor/sala.js', './js/games/impostor/history.js',
  './js/games/ladrillo/board.js', './js/games/ladrillo/engine.js', './js/games/ladrillo/state.js', './js/games/ladrillo/setup.js', './js/games/ladrillo/screens.js',
  './js/sala/ui.js', './js/vendor/peerjs.min.js', './js/vendor/qrcode.js',
  './js/net/transport.js', './js/sala/host.js', './js/sala/client.js', './js/sala/screens.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  // Fuentes de Google: primero la caché, y se guardan al vuelo.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok || res.type === 'opaque') c.put(e.request, res.clone());
      return res;
    }));
    return;
  }

  if (url.origin !== location.origin) return;

  // Archivos propios: red primero (para coger cambios) y caché si no hay conexión.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
