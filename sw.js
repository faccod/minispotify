/* Mini Spotify — service worker.
 *
 * Duas estrategias:
 *  - APP (html/css/js/dados): REDE PRIMEIRO. Cache so como reserva pra abrir
 *    offline. Se fosse cache-first, nenhuma correção minha chegaria nele.
 *  - AUDIO (/minispotify-audio/<id>.mp3): SO CACHE. Sao as faixas salvas
 *    pra tocar sem internet.
 *
 * Por que o audio passa por aqui: o GitHub (releases/download) nao manda
 * header de CORS, entao o fetch() cross-origin do app seria bloqueado.
 * O service worker busca em no-cors (resposta opaca) e guarda no cache;
 * o <audio> pede a URL de MESMA ORIGEM e o SW devolve do cache.
 */
var CACHE = 'minispotify-v4';
var CACHE_AUDIO = 'minispotify-audio-v1';

var SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './spotify.js',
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

  // ---- audio salvo pra offline: so do cache ----
  if (url.pathname.indexOf('/minispotify-audio/') >= 0) {
    ev.respondWith(
      caches.open(CACHE_AUDIO).then(function (c) { return c.match(req); })
        .then(function (hit) {
          if (hit) return hit;
          return new Response('nao baixada', { status: 404, statusText: 'offline' });
        })
    );
    return;
  }

  // ---- audio do Pages (/audio/<id>.mp3): MESMA ORIGEM, entao o navegador
  // aceita normal e o cache do SW funciona de verdade (sem resposta opaca).
  // Rede primeiro; guarda a resposta 200 (206 = range nao entra no Cache API).
  if (url.pathname.indexOf('/audio/') >= 0) {
    ev.respondWith(
      fetch(req).then(function (r) {
        if (r && r.status === 200) {
          var copia = r.clone();
          // waitUntil: segura o service worker vivo enquanto o MP3 inteiro
          // entra no cache (sem isso o iOS pode matar o SW no meio e deixar
          // a copia truncada -> offline quebrado)
          ev.waitUntil(
            caches.open(CACHE_AUDIO).then(function (c) {
              return c.put(req, copia);
            }).catch(function () {})
          );
        }
        // O Pages devolve "audio/mp3"; o iOS aceita, mas o Safari e picky com
        // MIME. Reescreve para o canonico "audio/mpeg" sem mexer no corpo
        // (vale tambem pro 206 de range, que e o que o player pede).
        var tipo = r ? (r.headers.get('content-type') || '').toLowerCase() : '';
        if (r && tipo.indexOf('audio/mp3') >= 0 && tipo.indexOf('mpeg') < 0) {
          try {
            var h = new Headers(r.headers);
            h.set('Content-Type', 'audio/mpeg');
            return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
          } catch (e) { /* devolve o original */ }
        }
        return r;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          if (hit) return hit;
          return new Response('offline', { status: 503, statusText: 'offline' });
        });
      })
    );
    return;
  }

  // ---- app: rede primeiro, cache como reserva ----
  // ⚠️ 12/12/2026: o Pages manda "Cache-Control: max-age=600" pros arquivos,
  // e o fetch() do SW (sem opcao) pegava o manifesto do CACHE HTTP — no
  // celular ele ficava vendo a lista ANTIGA (com os estudos que ja sairam)
  // por ate 10 minutos. `cache: 'no-cache'` = revalida sempre no servidor.
  ev.respondWith(
    fetch(req, { cache: 'no-cache' }).then(function (r) {
      if (r && r.ok) {
        var copia = r.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copia); });
      }
      return r;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        return new Response('offline', { status: 503, statusText: 'offline' });
      });
    })
  );
});
