/* Mini Spotify — conexão com a conta Spotify do Matheus (Web API, PKCE).
 *
 * Sem client_secret: fluxo PKCE (public client) funciona em app 100% estatico.
 * O client_id NAO e segredo (fica no codigo do navegador) — o segredo mesmo
 * nunca aparece aqui. O token fica no localStorage do aparelho.
 *
 * Escopos: playlist-read-private, playlist-read-collaborative,
 *          user-read-private, user-read-email, user-library-read
 */
(function (global) {
  'use strict';

  var ESCOPOS = [
    'playlist-read-private',
    'playlist-read-collaborative',
    'user-read-private',
    'user-read-email',
    'user-library-read'
  ].join(' ');

  var S = {
    clientId: '',
    token: '',
    usuario: null,
    onChange: null
  };

  // ---------------------------------------------------------------- helpers
  function base64url(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function aleatorio(n) {
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    var out = '', a = new Uint8Array(n);
    crypto.getRandomValues(a);
    for (var i = 0; i < n; i++) out += chars[a[i] % chars.length];
    return out;
  }

  function salvar() {
    localStorage.setItem('ms.spotify.clientId', S.clientId);
    localStorage.setItem('ms.spotify.token', S.token);
    localStorage.setItem('ms.spotify.refresh', S.refresh || '');
  }

  function carregar() {
    S.clientId = localStorage.getItem('ms.spotify.clientId') || '';
    S.token = localStorage.getItem('ms.spotify.token') || '';
    S.refresh = localStorage.getItem('ms.spotify.refresh') || '';
  }

  function redirectUri() {
    return window.location.origin + window.location.pathname;
  }

  // ---------------------------------------------------------------- API
  function api(caminho, opcoes) {
    opcoes = opcoes || {};
    return fetch('https://api.spotify.com/v1/' + caminho, {
      method: opcoes.method || 'GET',
      headers: Object.assign(
        { 'Authorization': 'Bearer ' + S.token },
        opcoes.body ? { 'Content-Type': 'application/json' } : {}
      ),
      body: opcoes.body ? JSON.stringify(opcoes.body) : undefined
    }).then(function (r) {
      if (r.status === 401) return renovar().then(function () { return api(caminho, opcoes); });
      if (!r.ok) throw new Error('Spotify ' + r.status);
      return r.status === 204 ? {} : r.json();
    });
  }

  function renovar() {
    if (!S.refresh) return Promise.reject(new Error('sem refresh token — reconecte'));
    return fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(S.refresh) + '&client_id=' + encodeURIComponent(S.clientId)
    }).then(function (r) {
      if (!r.ok) throw new Error('renovacao falhou (' + r.status + ') — reconecte');
      return r.json();
    }).then(function (d) {
      S.token = d.access_token;
      salvar();
      return d;
    });
  }

  // ---------------------------------------------------------------- fluxo
  function Conectar(clientId) {
    S.clientId = (clientId || '').trim();
    if (!S.clientId) return Promise.reject(new Error('informe o Client ID do app Spotify'));
    var verifier = aleatorio(64);
    var state = 'st' + aleatorio(12);
    localStorage.setItem('ms.spotify.verifier', verifier);
    localStorage.setItem('ms.spotify.state', state);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)).then(function (buf) {
      var params = new URLSearchParams({
        client_id: S.clientId,
        response_type: 'code',
        redirect_uri: redirectUri(),
        scope: ESCOPOS,
        code_challenge: base64url(buf),
        code_challenge_method: 'S256',
        state: state
      });
      window.location.href = 'https://accounts.spotify.com/authorize?' + params.toString();
    });
  }

  function Callback() {
    var url = new URL(window.location.href);
    var code = url.searchParams.get('code');
    var state = url.searchParams.get('state');
    var esperado = localStorage.getItem('ms.spotify.state');
    if (!code) return Promise.resolve(null);
    if (esperado && state !== esperado) return Promise.reject(new Error('state nao bate — tente de novo'));
    var verifier = localStorage.getItem('ms.spotify.verifier') || '';
    url.searchParams.delete('code');
    url.searchParams.delete('state');
    window.history.replaceState({}, '', url.pathname + url.search);

    return fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=authorization_code&code=' + encodeURIComponent(code) +
        '&redirect_uri=' + encodeURIComponent(redirectUri()) +
        '&client_id=' + encodeURIComponent(S.clientId) +
        '&code_verifier=' + encodeURIComponent(verifier)
    }).then(function (r) {
      if (!r.ok) throw new Error('troca do token falhou (' + r.status + ')');
      return r.json();
    }).then(function (d) {
      S.token = d.access_token;
      S.refresh = d.refresh_token;
      salvar();
      return carregarUsuario();
    });
  }

  function carregarUsuario() {
    return api('me').then(function (u) {
      S.usuario = u;
      return u;
    });
  }

  // ---------------------------------------------------------------- leitura
  function playlists() {
    var out = [], url = 'me/playlists?limit=50';
    function pagina() {
      return api(url).then(function (d) {
        out = out.concat(d.items || []);
        if (d.next && out.length < 300) { url = d.next.replace('https://api.spotify.com/v1/', ''); return pagina(); }
        return out;
      });
    }
    return pagina();
  }

  function faixasDaPlaylist(id) {
    // Fevereiro/2026: o endpoint antigo GET /playlists/{id}/items foi REMOVIDO
    // (403 em Development Mode). A lista vem dentro do proprio objeto da
    // playlist: items.items[].item
    return api('playlists/' + id).then(function (d) {
      var bruto = (d && d.items && d.items.items) || [];
      var out = [];
      bruto.forEach(function (x) {
        var t = (x && (x.item || x.track)) || {};
        if (!t.id || t.type === 'episode') return;
        out.push({
          id: t.id,
          uri: t.uri,
          titulo: t.name,
          artista: (t.artists || []).map(function (a) { return a.name; }).join(', '),
          album: t.album ? t.album.name : '',
          duracao: t.duration_ms ? Math.round(t.duration_ms / 100) / 10 : 0,
          capa: t.album && t.album.images && t.album.images.length
            ? t.album.images[t.album.images.length - 1].url : '',
          explicito: !!(t.explicit || false),
          tocavel: !!(t.is_playable !== false)
        });
      });
      return out;
    });
  }

  function tocarNaSpotify(uri) {
    window.open('https://open.spotify.com/track/' + uri.split(':').pop(), '_blank');
  }

  global.Spotify = {
    carregar: carregar,
    conectar: Conectar,
    callback: Callback,
    playlists: playlists,
    faixasDaPlaylist: faixasDaPlaylist,
    tocarNaSpotify: tocarNaSpotify,
    get token() { return S.token; },
    get usuario() { return S.usuario; },
    get conectado() { return !!S.token; },
    get clientId() { return S.clientId; },
    set clientId(v) { S.clientId = v; },
    set onChange(v) { S.onChange = v; }
  };
})(window);
