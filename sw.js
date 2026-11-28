/* Mini Spotify — service worker: guarda o app (shell) pra abrir offline.
 * NAO guarda o audio: faixa usa Range e nao pode ficar em cache.
 */
var CACHE = 'minispotify-v1';
var CACHE_AUDIO = 'minispotify-audio-v1';
var SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './dados/playlist.json'
];

self.addEventListener('install', function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) {
        return c.add(u).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(
    caches.keys().then(function (ks) {
      // mantem o cache do app E o de audio (o offline nao pode ser limpo aqui)
      return Promise.all(ks.map(function (k) {
        return (k === CACHE || k === CACHE_AUDIO) ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // release do GitHub / radio: direto

  // ---- audio salvo pra offline ----
  // o app baixa o MP3 do Release (que nao manda CORS) em no-cors e guarda aqui.
  // o <audio> pede /minispotify-audio/<id>.mp3 (mesma origem) -> servimos do cache.
  if (url.pathname.indexOf('/minispotify-audio/') === 0) {
    ev.respondWith(
      caches.open(CACHE_AUDIO).then(function (c) { return c.match(req); })
        .then(function (hit) {
          if (hit) return hit;
          return new Response('nao baixada', { status: 404, statusText: 'offline' });
        })
    );
    return;
  }

  if (url.pathname.indexOf('/dados/') >= 0) {
    ev.respondWith(
      fetch(req).then(function (r) {
        var copia = r.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copia); });
        return r;
      }).catch(function () { return caches.match(req); })
    );
    return;
  }

  ev.respondWith(
    caches.match(req).then(function (guardado) {
      var rede = fetch(req).then(function (r) {
        var copia = r.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copia); });
        return r;
      }).catch(function () { return guardado; });
      return guardado || rede;
    })
  );
});
