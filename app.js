/* Mini Spotify — app de musica pessoal (GitHub Pages, 100% estatico)
 *
 * Fontes de audio, em ordem de tentativa:
 *   1. GitHub Release  -> https://github.com/faccod/minispotify/releases/download/v1/<id>.mp3  (https, funciona em qualquer lugar)
 *   2. Rede local     -> http://<ip>:8787/musicas/<pasta>/<arquivo>   (so funciona com o app aberto em http://, nao em https)
 *
 * O manifesto (dados/playlist.json) vem do raw.githubusercontent -> CORS liberado.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------- config
  var REPO = 'faccod/minispotify';
  var TAG_RELEASE = 'v1';
  var RELEASE_BASE = 'https://github.com/' + REPO + '/releases/download/' + TAG_RELEASE + '/';
  var LAN_PORTA = 8787;
  var RADIO_API = 'https://de1.api.radio-browser.info/json/';

  var K = { fav: 'ms.fav', rec: 'ms.rec', fila: 'ms.fila', cfg: 'ms.cfg', foco: 'ms.foco', pos: 'ms.pos' };

  // Versao do estado de "ja escutei". O dono pediu (12/12/2026): "comecar
  // como nao tivesse ouvido nada" -> ao subir esta versao, os marcadores
  // antigos sao zerados UMA VEZ. Depois disso o app nunca mais zera nada
  // (mudar a versao = zerar de novo, de proposito).
  var ESTUDO_VERSAO = '2026-12-12b';

  // "Foco de hoje" virou so a SEQUENCIA (15/12/2026): o dono pediu pra tirar
  // o cronometro de 40 min e a sugestao do dia — ele e quem escolhe o episodio.
  var CICLO_ASSUNTOS = ['IA', 'Tributario', 'Empreendedorismo', 'Dia a dia'];

  // ---------------------------------------------------------------- estado
  var E = {
    faixas: [],
    playlists: [],
    playlistMap: {},
    porSpotify: {},
    sp: { playlists: [], tracks: null, playlistSel: null },
    meta: {},
    view: 'todas',
    busca: '',
    ordem: 'indice',
    tocadas: [],
    fila: [],
    favoritos: {},
    recentes: [],
    cfg: { origem: 'auto', ip: '', volume: 1, mudo: false, shuffle: false, repeat: 'off' },
    idx: -1,
    radio: [],
    foco: { dias: {}, sequencia: 0, ultimoDia: '' },
    // onde ele parou em cada episodio de ESTUDO: id -> { s: segundo, d: quando }
    pos: {},
    // estudo: quais podcasts JA OUVI (id -> data) + o filtro da lista
    estudo: { vistos: {}, filtro: 'todos' },
    velManual: null,   // velocidade escolhida na mao (null = a do manifesto)
    carregando: true,
    erro: '',
    ultimoErro: ''   // ultimo erro de audio (vai no diagnostico)
  };

  var CACHE_AUDIO = 'minispotify-audio-v1';
  var el = {};
  var audio = null;
  var instanciaSW = null;

  // caminho RELATIVO: no Pages o app vive em /minispotify/ (subpasta) —
  // caminho absoluto (/minispotify-audio/...) cairia fora do repo
  function chaveCache(id) { return 'minispotify-audio/' + id + '.mp3'; }

  // ---------------------------------------------------------------- utils
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function semAcento(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function mmss(seg) {
    seg = Math.max(0, Math.round(seg || 0));
    var h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }
  function ler() { try { return JSON.parse(localStorage.getItem(K.cfg) || '{}'); } catch (e) { return {}; } }
  function gravar() {
    try {
      localStorage.setItem(K.fav, JSON.stringify(E.favoritos));
      localStorage.setItem(K.rec, JSON.stringify(E.recentes));
      localStorage.setItem(K.fila, JSON.stringify(E.fila));
      localStorage.setItem(K.cfg, JSON.stringify(E.cfg));
    } catch (e) { /* modo privado / cota cheia */ }
  }
  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(el._toastT);
    el._toastT = setTimeout(function () { el.toast.hidden = true; }, ms || 3200);
  }
  function encPath(p) {
    return String(p).split('/').map(function (s) { return encodeURIComponent(s); }).join('/');
  }

  // ---------------------------------------------------------------- boot
  document.addEventListener('DOMContentLoaded', iniciar);

  function iniciar() {
    el = {
      sidebar: $('sidebar'), fundo: $('fundoMenu'), btnMenu: $('btnMenu'), btnFecharMenu: $('btnFecharMenu'),
      nav: $('nav'), listaPlaylists: $('listaPlaylists'), btnAjustes: $('btnAjustes'), btnInstalar: $('btnInstalar'),
      busca: $('busca'), tagFonte: $('tagFonte'),
      heroCapa: $('heroCapa'), heroTipo: $('heroTipo'), heroTitulo: $('heroTitulo'), heroSub: $('heroSub'),
      btnPlayTudo: $('btnPlayTudo'), btnShuffle: $('btnShuffle'),
      thIndice: $('thIndice'), thTitulo: $('thTitulo'), thDuracao: $('thDuracao'),
      lista: $('lista'), vazio: $('vazio'), vazioSub: $('vazioSub'),
      npCapa: $('npCapa'), npIniciais: $('npIniciais'), npTitulo: $('npTitulo'), npArtista: $('npArtista'),
      btnShuf: $('btnShuf'), btnPrev: $('btnPrev'), btnPlay: $('btnPlay'), btnNext: $('btnNext'), btnRep: $('btnRep'),
      seek: $('seek'), tDecorrido: $('tDecorrido'), tTotal: $('tTotal'),
      volume: $('volume'), btnMudo: $('btnMudo'), npOrigem: $('npOrigem'),
      fila: $('fila'), btnLimparFila: $('btnLimparFila'),
      barraMobile: $('barraMobile'), bmCapa: $('bmCapa'), bmTitulo: $('bmTitulo'), bmArtista: $('bmArtista'),
      btnPlayM: $('btnPlayM'), btnNextM: $('btnNextM'),
      painel: $('painel'), btnFecharPainel: $('btnFecharPainel'),
      modalAjustes: $('modalAjustes'), btnFecharAjustes: $('btnFecharAjustes'),
      selOrigem: $('selOrigem'), ipLan: $('ipLan'), dicaOrigem: $('dicaOrigem'),
      btnTestar: $('btnTestar'), dicaTeste: $('dicaTeste'), dicaLib: $('dicaLib'),
      spClientId: $('spClientId'), btnConectar: $('btnConectar'), btnDesconectar: $('btnDesconectar'), dicaSpotify: $('dicaSpotify'),
      btnExportar: $('btnExportar'), btnImportar: $('btnImportar'), arqImportar: $('arqImportar'), btnLimparTudo: $('btnLimparTudo'),
      foco: $('foco'), focoStreak: $('focoStreak'), btnFocoFeito: $('btnFocoFeito'),
      toolbar: $('toolbar'), continuar: $('continuar'),
      toast: $('toast'), player: $('player'),
      btnDiag: $('btnDiag'), btnCopiarDiag: $('btnCopiarDiag'), diagOut: $('diagOut')
    };
    audio = el.player;

    // sanidade: id faltando no HTML derruba o app inteiro — avisa no console
    for (var chave in el) {
      if (el.hasOwnProperty(chave) && el[chave] === null) {
        console.warn('[minispotify] elemento ausente no HTML:', chave);
      }
    }

    carregarConfig();
    carregarFoco();
    carregarEstudo();
    carregarPos();
    ligarEventos();
    carregarBiblioteca();
    iniciarSpotify();
    registrarSW();
  }

  function carregarConfig() {
    var c = ler();
    for (var k in c) { if (c.hasOwnProperty(k)) E.cfg[k] = c[k]; }
    try {
      E.favoritos = JSON.parse(localStorage.getItem(K.fav) || '{}') || {};
      E.recentes = JSON.parse(localStorage.getItem(K.rec) || '[]') || [];
      E.fila = JSON.parse(localStorage.getItem(K.fila) || '[]') || [];
    } catch (e) { /* ignora */ }
    el.selOrigem.value = E.cfg.origem;
    el.ipLan.value = E.cfg.ip || '';
    el.volume.value = Math.round((E.cfg.volume == null ? 1 : E.cfg.volume) * 100);
    audio.volume = E.cfg.mudo ? 0 : (E.cfg.volume == null ? 1 : E.cfg.volume);
    atualizarBotoesModo();
  }

  // ---------------------------------------------------------------- eventos
  function ligarEventos() {
    el.nav.addEventListener('click', function (ev) {
      var b = ev.target.closest('.nav-item');
      if (b && b.dataset.view) {
        trocarView(b.dataset.view);
        // no celular o menu lateral cobre a tela: fecha ao navegar
        if (el.sidebar.classList.contains('aberto')) fecharMenu();
      }
    });
    el.listaPlaylists.addEventListener('click', function (ev) {
      var b = ev.target.closest('.nav-item');
      if (b && b.dataset.playlist) trocarView('playlist:' + b.dataset.playlist);
    });
    el.busca.addEventListener('input', function () { E.busca = el.busca.value; renderLista(); });
    el.busca.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { el.busca.value = ''; E.busca = ''; renderLista(); } });

    $('thIndice').addEventListener('click', function () { ordenar('indice'); });
    $('thTitulo').addEventListener('click', function () { ordenar('titulo'); });
    $('thDuracao').addEventListener('click', function () { ordenar('duracao'); });

    el.btnPlayTudo.addEventListener('click', function () { tocarLista(listaAtual(), 0); });
    el.btnFocoFeito.addEventListener('click', function () {
      if ((E.foco.dias || {})[hoje()]) { toast('Ja concluindo hoje :)'); return; }
      concluirFoco();
    });
    el.btnShuffle.addEventListener('click', function () {
      E.cfg.shuffle = !E.cfg.shuffle; atualizarBotoesModo(); gravar();
      toast(E.cfg.shuffle ? 'Modo aleatorio ligado' : 'Modo aleatorio desligado');
    });

    el.btnPlay.addEventListener('click', alternarPlay);
    el.btnPlayM.addEventListener('click', alternarPlay);
    el.btnNext.addEventListener('click', proxima);
    el.btnNextM.addEventListener('click', proxima);
    el.btnPrev.addEventListener('click', anterior);
    var btnVel = $('btnVel');
    if (btnVel) btnVel.addEventListener('click', girarVelocidade);
    el.btnShuf.addEventListener('click', function () { E.cfg.shuffle = !E.cfg.shuffle; atualizarBotoesModo(); gravar(); });
    el.btnRep.addEventListener('click', function () {
      E.cfg.repeat = E.cfg.repeat === 'off' ? 'all' : (E.cfg.repeat === 'all' ? 'one' : 'off');
      atualizarBotoesModo(); gravar();
    });
    el.btnMudo.addEventListener('click', function () {
      E.cfg.mudo = !E.cfg.mudo;
      audio.muted = E.cfg.mudo;
      gravar();
    });
    el.volume.addEventListener('input', function () {
      E.cfg.volume = el.volume.value / 100;
      audio.volume = E.cfg.volume;
      audio.muted = E.cfg.volume === 0;
      E.cfg.mudo = audio.muted;
      gravar();
    });
    el.seek.addEventListener('input', function () {
      if (!audio.duration || !isFinite(audio.duration)) return;
      audio.currentTime = (el.seek.value / 1000) * audio.duration;
      E._posAlvo = 0;   // ele moveu na mao: nao volta mais pro ponto salvo
    });

    audio.addEventListener('timeupdate', atualizarProgresso);
    audio.addEventListener('loadedmetadata', function () {
      el.tTotal.textContent = mmss(audio.duration);
      if (audio.duration && isFinite(audio.duration)) {
        var t = E.tocadas[E.idx];
        if (t) { t.duracao = Math.round(audio.duration * 10) / 10; }
      }
      // alguns navegadores resetam a velocidade quando carrega a fonte
      if (E._atual) {
        try { audio.playbackRate = velocidadeDaFaixa(E._atual); } catch (e) { /* ignora */ }
        garantirVelocidade();
      }
      // ⚠️ CONTINUAR: o iPhone IGNORA o currentTime setado ANTES do
      // loadedmetadata -> o seek so funciona aqui (quando ja tem duracao).
      // O src pode trocar depois (cache offline / outra origem), por isso o
      // seek e refeito toda vez que a metadata chega.
      retomarPosicao();
    });
    audio.addEventListener('play', function () {
      el.btnPlay.innerHTML = '&#10073;&#10073;';
      el.btnPlayM.innerHTML = '&#10073;&#10073;';
      el.npOrigem.textContent = rotuloOrigem();
      // ⚠️ o navegador RESETA a velocidade quando a fonte troca (medido no site
      // publicado: o mp3 voltava pra 1x). Reaplica aqui, que e quando o audio
      // comeca a tocar de verdade.
      garantirVelocidade();
    });
    audio.addEventListener('pause', function () {
      el.btnPlay.innerHTML = '&#9654;'; el.btnPlayM.innerHTML = '&#9654;';
      salvarPosicao(true);   // CONTINUAR: grava o ponto na hora da pausa
    });
    audio.addEventListener('ended', function () { audioTerminou(); });
    audio.addEventListener('error', function () { falhou(); });

    // CONTINUAR: fechar o app ou trocar de aba tambem grava o ponto (no
    // iPhone o 'unload' nao dispara nunca).
    window.addEventListener('pagehide', function () { salvarPosicao(true); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) salvarPosicao(true);
    });

    el.lista.addEventListener('click', function (ev) {
      var filtro = ev.target.closest('[data-filtro]');
      if (filtro) {
        E.estudo.filtro = filtro.dataset.filtro || 'todos';
        gravarEstudo();
        renderLista();
        renderHero();
        return;
      }
      var acao = ev.target.closest('[data-acao]');
      if (acao) {
        if (acao.dataset.acao === 'fav') alternarFav(acao.dataset.id);
        else if (acao.dataset.acao === 'fila') addFila(acao.dataset.id);
        else if (acao.dataset.acao === 'ouvido') marcarOuvido(acao.dataset.id);
        else if (acao.dataset.acao === 'offline') baixarOffline(E.faixasPorId[acao.dataset.id]);
        else if (acao.dataset.acao === 'spotify' && window.Spotify) window.Spotify.tocarNaSpotify(acao.dataset.uri);
        return;
      }
      var pl = ev.target.closest('[data-sppl]');
      if (pl) { abrirPlaylistSpotify(pl.dataset.sppl); return; }
      var tr = ev.target.closest('[data-sptrack]');
      if (tr && E.sp.tracks) { tocarFaixaSpotify(E.sp.tracks[+tr.dataset.sptrack]); return; }
      var idx = ev.target.closest('.linha') ? +ev.target.closest('.linha').dataset.idx : -1;
      if (idx >= 0) {
        var l = listaAtual();
        tocarLista(l, idx);
      }
    });

    // ---- LISTA DA SEMANA: tocar o item ou marcar ja ouvido ----
    var loteEl = $('lote');
    if (loteEl) loteEl.addEventListener('click', function (ev) {
      var ok = ev.target.closest('[data-lote-ouvido]');
      if (ok) {
        marcarOuvido(ok.dataset.loteOuvido);
        renderLote();
        return;
      }
      var it = ev.target.closest('[data-lote-id]');
      if (it) {
        var f = E.faixasPorId[it.dataset.loteId];
        if (f) tocarLista([f], 0);
      }
    });

    // ---- CONTINUAR: retomar o episodio que ficou pela metade ----
    if (el.continuar) el.continuar.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-cont-continuar]');
      if (!b) return;
      var f = E.faixasPorId[b.dataset.contContinuar];
      if (f) tocarLista([f], 0);
    });

    el.fila.addEventListener('click', function (ev) {
      var x = ev.target.closest('.fi-x');
      if (x) {
        E.fila.splice(+x.dataset.i, 1); gravar(); renderFila(); return;
      }
      var it = ev.target.closest('.fila-item');
      if (it) {
        var f = E.faixasPorId[it.dataset.id];
        if (f) tocarLista([f], 0);
      }
    });
    el.btnLimparFila.addEventListener('click', function () { E.fila = []; gravar(); renderFila(); });

    el.btnMenu.addEventListener('click', function () { el.sidebar.classList.add('aberto'); el.fundo.classList.add('aberto'); });
    el.btnFecharMenu.addEventListener('click', fecharMenu);
    el.fundo.addEventListener('click', fecharMenu);
    el.btnFecharPainel.addEventListener('click', function () { el.painel.classList.remove('aberto'); });

    el.btnAjustes.addEventListener('click', abrirAjustes);
    el.btnDiag.addEventListener('click', rodarDiagnostico);
    el.btnCopiarDiag.addEventListener('click', function () {
      var txt = el.diagOut.textContent || '';
      if (!txt) { toast('Rode o diagnostico primeiro'); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(
          function () { toast('Diagnostico copiado'); },
          function () { toast('Nao consegui copiar - tire print da caixa'); });
      } else { toast('Nao consegui copiar - tire print da caixa'); }
    });
    el.btnFecharAjustes.addEventListener('click', function () { el.modalAjustes.hidden = true; });
    el.modalAjustes.addEventListener('click', function (ev) { if (ev.target === el.modalAjustes) el.modalAjustes.hidden = true; });
    el.selOrigem.addEventListener('change', function () { E.cfg.origem = el.selOrigem.value; gravar(); atualizarDicaOrigem(); });
    el.ipLan.addEventListener('change', function () { E.cfg.ip = el.ipLan.value.trim(); gravar(); atualizarDicaOrigem(); });
    el.btnTestar.addEventListener('click', testarConexao);
    el.btnConectar.addEventListener('click', function () {
      var cid = el.spClientId.value.trim();
      if (!cid) { toast('Cole o Client ID do app Spotify primeiro'); return; }
      window.Spotify.conectar(cid);
    });
    el.btnDesconectar.addEventListener('click', function () {
      localStorage.removeItem('ms.spotify.token');
      localStorage.removeItem('ms.spotify.refresh');
      window.Spotify.carregar();
      E.sp = { playlists: [], tracks: null, playlistSel: null };
      atualizarDicaSpotify();
      renderHero();
      renderSpotify();
      toast('Desconectado do Spotify');
    });
    el.btnExportar.addEventListener('click', exportarFavoritos);
    el.btnImportar.addEventListener('click', function () { el.arqImportar.click(); });
    el.arqImportar.addEventListener('change', importarFavoritos);
    el.btnLimparTudo.addEventListener('click', function () {
      if (!confirm('Apagar favoritos, recentes e fila salvos neste aparelho?')) return;
      E.favoritos = {}; E.recentes = []; E.fila = []; gravar();
      renderLista(); renderFila(); toast('Limpo');
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.target.tagName === 'INPUT' || ev.target.tagName === 'SELECT') return;
      if (ev.code === 'Space') { ev.preventDefault(); alternarPlay(); }
      else if (ev.key === 'ArrowRight' && audio.duration) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
      else if (ev.key === 'ArrowLeft' && audio.duration) audio.currentTime = Math.max(0, audio.currentTime - 5);
      else if (ev.key === 's' || ev.key === 'S') { E.cfg.shuffle = !E.cfg.shuffle; atualizarBotoesModo(); gravar(); }
      else if (ev.key === 'r' || ev.key === 'R') { el.btnRep.click(); }
    });

    window.addEventListener('beforeinstallprompt', function (ev) {
      ev.preventDefault();
      el.btnInstalar.hidden = false;
      el.btnInstalar.onclick = function () {
        ev.prompt();
        el.btnInstalar.hidden = true;
      };
    });
  }

  function fecharMenu() { el.sidebar.classList.remove('aberto'); el.fundo.classList.remove('aberto'); }

  // ---------------------------------------------------------------- biblioteca
  function carregarBiblioteca() {
    var url = 'dados/playlist.json';
    fetch(url, { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (doc) {
        E.faixas = doc.faixas || [];
        E.playlists = doc.playlists || [];
        E.playlistMap = {};
        E.playlists.forEach(function (p) { E.playlistMap[p.id] = p; });
        E.meta = doc;
        E.faixasPorId = {};
        E.faixas.forEach(function (f) {
          E.faixasPorId[f.id] = f;
          if (f.spotify_id) E.porSpotify[f.spotify_id] = f;
        });
        E.carregando = false;
        podarEstado();   // fora as marcas de episodio que nao existe mais
        montarPlaylists();
        trocarView(E.view);
        atualizarDicaLib();
      })
      .catch(function (err) {
        E.carregando = false;
        E.erro = String(err && err.message || err);
        el.lista.innerHTML = '';
        el.vazio.hidden = false;
        el.vazio.querySelector('p').textContent = 'Nao consegui carregar a biblioteca.';
        el.vazioSub.textContent = location.protocol === 'file:'
          ? 'Abra pelo servidor local ou pelo GitHub Pages (nao por file://).'
          : 'Erro: ' + E.erro;
      });
  }

  function montarPlaylists() {
    var html = '';
    var grupo = '';
    // agrupado por tipo (minha / trilha / loja) — antes era uma lista solta
    var lista = E.playlists.slice().sort(function (a, b) {
      var oa = a.origem || 'minha', ob = b.origem || 'minha';
      if (oa !== ob) return oa < ob ? -1 : 1;
      return String(a.nome || '').localeCompare(String(b.nome || ''));
    });
    lista.forEach(function (p) {
      var o = p.origem || 'minha';
      // as trilhas NAO vao pra lateral: tem a propria view, agrupada por
      // playlist. Sem isso, 'Trilhas de estudo' aparecia 2x na tela.
      if (o === 'trilha') return;
      var titulo = o === 'loja' ? 'Loja' : 'Minhas playlists';
      if (titulo !== grupo) {
        grupo = titulo;
        html += '<div class="nav-titulo">' + titulo + '</div>';
      }
      // capa invalida (o YouTube devolve "NA" quando o video nao tem thumb)
      // quebraria o <img> — nesse caso fica o quadradinho com a cor
      var marca = (p.capa && /^https?:\/\//.test(p.capa))
        ? '<img class="ni-capa" src="' + esc(p.capa) + '" alt="" loading="lazy">'
        : '<span class="ni-ico" style="background:' + esc(p.cor || '#666') + '"></span>';
      html += '<button class="nav-item playlist" data-playlist="' + esc(p.id) + '">' + marca +
        '<span class="ni-txt">' + esc(p.nome_curto || p.nome) + '</span>' +
        '<span class="ni-n">' + p.total + '</span></button>';
    });
    el.listaPlaylists.innerHTML = html || '<div class="fila-vazia">nenhuma playlist ainda</div>';
  }

  // ---------------------------------------------------------------- views
  function trocarView(v) {
    E.view = v;
    document.querySelectorAll('#nav .nav-item').forEach(function (b) {
      b.classList.toggle('ativo', b.dataset.view === v);
    });
    document.querySelectorAll('#listaPlaylists .nav-item').forEach(function (b) {
      b.classList.toggle('ativo', 'playlist:' + b.dataset.playlist === v);
    });
    if (v === 'radio') { carregarRadio(); }
    if (v === 'spotify') { E.sp.tracks = null; renderSpotify(); }
    renderHero();
    renderFoco();
    renderLista();
    renderFila();
    renderLote();
    renderContinuar();   // o card "Continuar" (episodio que ficou pela metade)
    // o relogio do terco depende do manifesto (a duracao real do audio) — sem
    // este redesenhe, a tela ficava mostrando 22:00 ate o manifesto chegar
    renderTerco();
  }

  function listaAtual() {
    var l;
    if (E.view === 'todas') l = E.faixas.slice();
    else if (E.view === 'favoritas') l = E.faixas.filter(function (f) { return E.favoritos[f.id]; });
    else if (E.view === 'vistas') {
      var ids = E.recentes;
      l = ids.map(function (i) { return E.faixasPorId[i]; }).filter(Boolean);
    } else if (E.view === 'radio') l = [];
    else if (E.view === 'spotify') l = [];
    else if (E.view === 'trilhas' || E.view === 'acervo') l = faixasTrilha();
    else if (E.view.indexOf('playlist:') === 0) {
      var pl = E.view.slice(9);
      l = E.faixas.filter(function (f) { return f.playlist === pl; });
    } else l = E.faixas.slice();

    if (E.busca.trim()) {
      var q = semAcento(E.busca.trim());
      l = l.filter(function (f) {
        return semAcento(f.titulo).indexOf(q) >= 0 || semAcento(f.artista).indexOf(q) >= 0;
      });
    }
    if (E.ordem === 'titulo') l.sort(function (a, b) { return semAcento(a.titulo).localeCompare(semAcento(b.titulo)); });
    else if (E.ordem === 'duracao') l.sort(function (a, b) { return (b.duracao || 0) - (a.duracao || 0); });
    return l;
  }

  function ordenar(o) {
    E.ordem = (E.ordem === o) ? 'indice' : o;
    document.querySelectorAll('.th').forEach(function (b) { b.classList.toggle('on', b.dataset.ord === E.ordem); });
    renderLista();
  }

  function renderHero() {
    var l = listaAtual();
    var nomes = { todas: 'Todas as musicas', favoritas: 'Favoritas', vistas: 'Vistas recentemente', radio: 'Radio' };
    var pl = null;
    if (E.view.indexOf('playlist:') === 0) {
      pl = E.playlistMap[E.view.slice(9)] || null;
      el.heroTipo.textContent = 'PLAYLIST';
      el.heroTitulo.textContent = pl ? pl.nome : 'Playlist';
      el.heroSub.textContent = l.length + ' musicas · ' + tempoTotal(l);
      aplicarCapa(el.heroCapa, pl && pl.capa, pl && pl.cor);
    } else if (E.view === 'radio') {
      el.heroTipo.textContent = 'AO VIVO';
      el.heroTitulo.textContent = 'Radio';
      el.heroSub.textContent = 'Estacoes de radio (Brasil e mundo)';
      aplicarCapa(el.heroCapa, '', '#4d9de0');
    } else if (E.view === 'spotify') {
      el.heroTipo.textContent = 'SUA CONTA';
      el.heroTitulo.textContent = 'Minhas playlists (Spotify)';
      var u = window.Spotify && window.Spotify.usuario;
      el.heroSub.textContent = (window.Spotify && window.Spotify.conectado)
        ? ('Conectado como ' + (u ? (u.display_name || u.id) : '') + ' · ' + E.sp.playlists.length + ' playlists')
        : 'Conecte sua conta Spotify (Ajustes) para ver suas playlists, inclusive as privadas';
      aplicarCapa(el.heroCapa, '', '#1ed760');
    } else if (E.view === 'trilhas' || E.view === 'acervo') {
      var ts = faixasTrilha();
      var assuntos = assuntosPresentes(ts);
      var ouv = quantidadeOuvidos(ts);
      var peso = ts.reduce(function (a, f) { return a + (f.bytes || 0); }, 0);
      el.heroTipo.textContent = 'ESTUDO';
      el.heroTitulo.textContent = (E.view === 'acervo') ? 'Acervo' : 'Estudo';
      el.heroSub.textContent = ts.length
        ? (ts.length + ' podcasts · ' + tempoTotal(ts) + ' · ' + (peso / 1048576).toFixed(0) + ' MB · ' +
           assuntos.length + ' assuntos · ' +
           (ouv ? ouv + ' de ' + ts.length + ' já escutados' : 'nenhum escutado ainda'))
        : 'Conteudo de estudo (IA, tributacao, empreendedorismo, dia a dia) — ainda nao baixado';
      aplicarCapa(el.heroCapa, '', '#9b7ff0');
    } else {
      el.heroTipo.textContent = E.view === 'todas' ? 'BIBLIOTECA' : 'COLECAO';
      el.heroTitulo.textContent = nomes[E.view] || 'Musicas';
      el.heroSub.textContent = l.length + ' musicas · ' + tempoTotal(l);
      aplicarCapa(el.heroCapa, '', '#1ed760');
    }
  }

  function aplicarCapa(elem, url, cor) {
    elem.style.background = 'linear-gradient(145deg,' + (cor || '#1ed760') + ',#101014)';
    elem.style.backgroundImage = '';
    if (url && /^https?:\/\//.test(url)) {
      elem.style.backgroundImage = 'url("' + url + '")';
      elem.style.backgroundSize = 'cover';
      elem.style.backgroundPosition = 'center';
    }
  }

  function tempoTotal(l) {
    var s = l.reduce(function (a, f) { return a + (f.duracao || 0); }, 0);
    return tempoTotalDe(s);
  }

  function tempoTotalDe(s) {
    var h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
    // 13h 59m59s arredonda pra 60min -> vira 14h (nao "13h 60min")
    if (m === 60) { h += 1; m = 0; }
    return h ? h + 'h ' + m + 'min' : m + ' min';
  }

  function renderLista() {
    if (E.view === 'radio') return renderRadio();
    if (E.view === 'spotify') return renderSpotify();
    // 15/12/2026: na tela de ESTUDO a lista de verdade e o card da semana — o
    // "Acervo" (a lista completa, agrupada) foi pro menu. Aqui nao ha lista.
    if (E.view === 'trilhas') {
      el.lista.innerHTML = '';
      el.vazio.hidden = true;
      if (el.toolbar) el.toolbar.hidden = true;
      return;
    }
    if (el.toolbar) el.toolbar.hidden = false;
    var l = filtroEstudo();
    el.vazio.hidden = l.length > 0;
    if (!l.length) {
      el.vazio.querySelector('p').textContent = E.busca ? 'Nada encontrado' : 'Lista vazia';
      el.vazioSub.textContent = E.busca ? 'Nada com esse texto.' : '';
      el.lista.innerHTML = '';
      return;
    }
    var html = '';
    // no ACERVO, agrupa por assunto/trilha (a tela de Estudo usa o card da
    // semana; a lista completa foi pro menu)
    var agruparPl = (E.view === 'acervo');
    var grupoAtual = '';
    var grupoAssunto = '';
    var ordem = [];
    // dimensao de cada trilha (quantos, quanto tempo, quanto pesa, quantos ouvi)
    var dim = {};
    if (agruparPl) {
      for (var q = 0; q < l.length; q++) {
        var g = nomePlaylist(l[q]);
        var d = dim[g] || (dim[g] = { n: 0, dur: 0, bytes: 0, ouvido: 0 });
        d.n++;
        d.dur += (l[q].duracao || 0);
        d.bytes += (l[q].bytes || 0);
        if (E.estudo.vistos[l[q].id]) d.ouvido++;
      }
      html += '<div class="estudo-filtros">' +
        '<button class="efil' + (E.estudo.filtro === 'todos' ? ' on' : '') + '" data-filtro="todos">Todos</button>' +
        '<button class="efil' + (E.estudo.filtro === 'falta' ? ' on' : '') + '" data-filtro="falta">Falta ouvir</button>' +
        '<button class="efil' + (E.estudo.filtro === 'ouvidos' ? ' on' : '') + '" data-filtro="ouvidos">Já ouvi</button>' +
        '</div>';
    }
    for (var j = 0; j < l.length; j++) ordem.push(j);
    if (agruparPl) {
      // na ordem do ciclo de estudos (IA, Tributario, Empreendedorismo, Dia a dia)
      ordem.sort(function (a, b) {
        var fa = l[a], fb = l[b];
        var ia = CICLO_ASSUNTOS.indexOf(fa.assunto || '');
        var ib = CICLO_ASSUNTOS.indexOf(fb.assunto || '');
        if (ia < 0) ia = 99;
        if (ib < 0) ib = 99;
        if (ia !== ib) return ia - ib;
        var na = nomePlaylist(fa), nb = nomePlaylist(fb);
        if (na !== nb) return na.localeCompare(nb);
        return a - b;
      });
    }
    for (var k = 0; k < ordem.length; k++) {
      var i = ordem[k];
      var f = l[i];
      var at = E.tocadas[E.idx] && E.tocadas[E.idx].id === f.id;
      if (agruparPl) {
        var nomePl = nomePlaylist(f);
        var ass = f.assunto || '';
        if (ass !== grupoAssunto) {          // cabecalho do ASSUNTO
          grupoAssunto = ass;
          grupoAtual = null;
          html += '<div class="l-grupo l-grupo-assunto">' + esc(ass || 'Outros') + '</div>';
        }
        if (nomePl !== grupoAtual) {         // cabecalho da TRILHA
          grupoAtual = nomePl;
          var dd = dim[nomePl] || { n: 0, dur: 0, bytes: 0, ouvido: 0 };
          var capaPl = (f.capa || '') ? '<img class="l-grupo-capa" src="' + esc(f.capa) + '" alt="" loading="lazy">' : '';
          html += '<div class="l-grupo l-grupo-playlist">' + capaPl +
            '<span class="l-grupo-nome">' + esc(nomePl) + '</span> ' +
            '<span class="l-grupo-dim">' + dd.n + (dd.n === 1 ? ' episódio · ' : ' episódios · ') +
            tempoTotalDe(dd.dur) + ' · ' + (dd.bytes / 1048576).toFixed(0) + ' MB' +
            (dd.ouvido ? ' · ✔ ' + dd.ouvido + '/' + dd.n : '') + '</span></div>';
        }
      }
      var ouvido = !!E.estudo.vistos[f.id];
      var capaF = agruparPl
        ? ('<div class="l-capa-box">' +
           (f.capa ? '<img class="l-capa" src="' + esc(f.capa) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' : '<div class="l-capa"></div>') +
           (ouvido ? '<span class="ouvido-sel" title="Ja ouvido">&#10003;</span>' : '') +
           '</div>')
        : '';
      var dimensao = agruparPl
        ? (f.bytes ? (f.bytes / 1048576).toFixed(1) + ' MB' : '—')
        : esc(nomePlaylist(f));
      html += '<div class="linha' + (at ? ' atual' : '') + (ouvido ? ' ouvido' : '') + (agruparPl ? ' estudo' : '') + '" data-idx="' + i + '" data-id="' + esc(f.id) + '">' +
        '<div class="l-ind">' + (i + 1) + '</div>' +
        '<button class="l-play" title="Tocar">&#9654;</button>' +
        capaF +
        '<div class="l-main"><div class="l-titulo">' + esc(f.titulo) + '</div>' +
        '<div class="l-artista">' + esc(f.artista || '—') +
        (agruparPl && f.bytes ? '<span class="dim-mb"> · ' + (f.bytes / 1048576).toFixed(1) + ' MB</span>' : '') +
        (agruparPl ? '<span class="pos-tag" data-pos-id="' + esc(f.id) + '"' +
          (posDe(f.id) ? '' : ' hidden') + '>⏸ ' + (posDe(f.id) ? mmss(posDe(f.id)) : '') + '</span>' : '') +
        '</div></div>' +
        '<div class="l-pasta">' + dimensao + '</div>' +
        '<div class="l-dur">' + (f.duracao ? mmss(f.duracao) : '—') + '</div>' +
        '<div class="l-acoes">' +
        (agruparPl ? '<button class="l-acao ouv' + (ouvido ? ' on' : '') + '" data-acao="ouvido" data-id="' + esc(f.id) + '" title="' + (ouvido ? 'Marcar como não ouvido' : 'Marcar como ouvido') + '">&#10003;</button>' : '') +
        '<button class="l-acao' + (estaBaixado(f.id) ? ' on' : '') + '" data-acao="offline" data-id="' + esc(f.id) + '" title="Salvar pra ouvir offline">&#11015;</button>' +
        '<button class="l-acao fav' + (E.favoritos[f.id] ? ' ativa' : '') + '" data-acao="fav" data-id="' + esc(f.id) + '" title="Favorito">&#9733;</button>' +
        '<button class="l-acao" data-acao="fila" data-id="' + esc(f.id) + '" title="Tocar depois">&#43;</button>' +
        '</div></div>';
    }
    el.lista.innerHTML = html;
  }

  // ---------------------------------------------------------------- LOTE DA SEMANA
  // Os estudos que o dono manda para consumir na semana. Vem do manifesto:
  // cada faixa do lote carrega `semana` (a semana do lote), `tema` (o tema
  // que ele mandou) e `velocidade` (1.25 = tocar a 1,25x).
  //
  // O card fica no TOPO da view Estudo: separado por tema, com o marcador de
  // "ja escutei" (o mesmo do estudo) e o progresso da semana. O ponto era
  // nao perder tempo procurando "qual eu ja ouvi".
  function semanaDoLote() {
    var ts = faixasTrilha();
    var maior = '';
    for (var i = 0; i < ts.length; i++) {
      var s = ts[i].semana || '';
      if (s > maior) maior = s;
    }
    return maior;
  }

  function itensDoLote() {
    var sem = semanaDoLote();
    if (!sem) return [];
    return faixasTrilha().filter(function (f) { return f.semana === sem; });
  }

  function renderLote() {
    var sec = $('lote');
    if (!sec) return;
    var visivel = E.view === 'trilhas';
    var itens = itensDoLote();
    sec.hidden = !visivel || !itens.length;
    if (sec.hidden) return;

    // ⚠️ O QUE JA FOI OUVIDO MUDA DE LUGAR (12/12/2026): sai da lista e vai
    // para a secao "ja escutei" no fim do card. A lista fica so com o que
    // falta — e o que ja ouviu continua identificavel (verde, na secao).
    var pendentes = [], jaOuvidos = [];
    for (var i = 0; i < itens.length; i++) {
      if (E.estudo.vistos[itens[i].id]) jaOuvidos.push(itens[i]);
      else pendentes.push(itens[i]);
    }
    var prog = $('loteProgresso');
    if (prog) {
      prog.textContent = (jaOuvidos.length >= itens.length)
        ? ('✔ ' + jaOuvidos.length + ' de ' + itens.length + ' — semana concluída')
        : (jaOuvidos.length + ' de ' + itens.length + ' já escutei');
    }

    // agrupa por tema (o tema que ele mandou; se nao vier, a trilha)
    var grupos = [], porTema = {};
    pendentes.forEach(function (f) {
      var tema = f.tema || nomePlaylist(f) || 'Estudos';
      if (!porTema[tema]) {
        porTema[tema] = { tema: tema, itens: [], dur: 0 };
        grupos.push(porTema[tema]);
      }
      porTema[tema].itens.push(f);
      porTema[tema].dur += (f.duracao || 0);
    });

    var html = '';
    grupos.forEach(function (g) {
      html += '<div class="lote-tema">' +
        '<div class="lote-tema-topo">' +
          '<div class="lote-tema-nome">' + esc(g.tema) + '</div>' +
          '<div class="lote-tema-dim">' + g.itens.length + (g.itens.length === 1 ? ' episódio · ' : ' episódios · ') +
            tempoTotalDe(g.dur) + '</div>' +
        '</div>' +
        '<div class="lote-itens">';
      g.itens.forEach(function (f) { html += itemLoteHtml(f, false); });
      html += '</div></div>';
    });

    // a secao "ja escutei" — o que saiu da lista. O ✔ ainda funciona (clica
    // para voltar pra lista, caso ele se tenha enganado).
    if (jaOuvidos.length) {
      html += '<div class="lote-ouvidos">' +
        '<div class="lote-ouvidos-topo">' +
          '<div class="lote-ouvidos-nome">✔ Já escutei nesta semana</div>' +
          '<div class="lote-tema-dim">' + jaOuvidos.length +
            (jaOuvidos.length === 1 ? ' episódio' : ' episódios') +
            ' · clique no ✔ para voltar pra lista</div>' +
        '</div><div class="lote-itens">';
      jaOuvidos.forEach(function (f) { html += itemLoteHtml(f, true); });
      html += '</div></div>';
    }
    var cx = $('loteTemas');
    if (cx) cx.innerHTML = html;
  }

  // uma linha do card da semana (pendente ou ja ouvido)
  function itemLoteHtml(f, ok) {
    var vel = f.velocidade || 1;
    var meta = [f.artista || '', f.duracao ? mmss(f.duracao) : ''].filter(Boolean).join(' · ');
    // a velocidade economiza tempo: mostra o tempo real e o tempo com 1,25x
    if (vel !== 1 && f.duracao) {
      meta += ' · ⚡' + String(vel).replace('.', ',') + '× (' + mmss(f.duracao / vel) + ')';
    }
    return '<div class="lote-item' + (ok ? ' ouvido' : '') + '" data-lote-id="' + esc(f.id) + '">' +
      '<div class="lote-capa">' +
        (f.capa ? '<img src="' + esc(f.capa) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' : '') +
      '</div>' +
      '<div class="lote-info">' +
        '<div class="lote-titulo">' + esc(f.titulo) + '</div>' +
        '<div class="lote-meta">' + esc(meta) +
          '<span class="pos-tag" data-pos-id="' + esc(f.id) + '"' +
          (ok || !posDe(f.id) ? ' hidden' : '') + '>⏸ ' + (posDe(f.id) ? mmss(posDe(f.id)) : '') + '</span></div>' +
      '</div>' +
      '<button class="lote-ok' + (ok ? ' on' : '') + '" data-lote-ouvido="' + esc(f.id) + '" title="' +
        (ok ? 'Voltar pra lista (não ouvi)' : 'Marcar como ouvido') + '">&#10003;</button>' +
      '</div>';
  }

  // ---------------------------------------------------------------- estudado (ja ouviu)
  // O dono precisa saber quais podcasts JA OUVIU. O marcador e automatico
  // quando o episodio termina (e pode ser ligado/desligado na mao).
  function carregarEstudo() {
    try {
      var d = JSON.parse(localStorage.getItem('ms.estudo') || '{}');
      E.estudo = { vistos: d.vistos || {}, filtro: d.filtro || 'todos' };
    } catch (e) { E.estudo = { vistos: {}, filtro: 'todos' }; }
    // zera UMA VEZ (quem ja tinha o app instalado com as marcas do acervo
    // antigo comeca do zero: "0 de 12 ja escutei")
    if (localStorage.getItem('ms.estudo.ver') !== ESTUDO_VERSAO) {
      E.estudo.vistos = {};
      localStorage.setItem('ms.estudo.ver', ESTUDO_VERSAO);
      gravarEstudo();
    }
  }

  // Os "velhos fora": marca de episodio que NAO existe mais no app (o acervo
  // antigo saiu do app em 12/12/2026). Roda depois da biblioteca carregar.
  function podarEstado() {
    var mudou = false;
    for (var id in E.estudo.vistos) {
      if (!E.faixasPorId[id]) { delete E.estudo.vistos[id]; mudou = true; }
    }
    // a posicao salva de um episodio que saiu do app tambem vai fora
    // (15/12/2026: o card "Continuar" nao pode oferecer episodio fantasma)
    for (var pid in E.pos) {
      if (!E.faixasPorId[pid]) { delete E.pos[pid]; mudou = true; }
    }
    // 15/12/2026: o FOCO DE HOJE (com o episodio do dia) nao existe mais —
    // sobrou so a sequencia, que nao aponta pra nenhum episodio.
    if (mudou) { gravarEstudo(); gravarPos(); }
  }

  function gravarEstudo() {
    try { localStorage.setItem('ms.estudo', JSON.stringify(E.estudo)); } catch (e) { /* cota cheia */ }
  }

  function marcarOuvido(id, on) {
    if (!id) return;
    if (on === undefined) on = !E.estudo.vistos[id];
    if (on) {
      E.estudo.vistos[id] = hoje();
      apagarPosicao(id);   // ja ouviu: a posicao salva nao serve mais
    } else delete E.estudo.vistos[id];
    gravarEstudo();
    renderLista();
    renderHero();
    renderFoco();
    renderLote();
    renderContinuar();
  }

  function quantidadeOuvidos(l) {
    var n = 0;
    (l || []).forEach(function (f) { if (E.estudo.vistos[f.id]) n++; });
    return n;
  }

  function filtroEstudo() {
    var l = listaAtual();
    if (E.view !== 'trilhas' && E.view !== 'acervo') return l;
    if (E.estudo.filtro === 'todos') return l;
    return l.filter(function (f) {
      var v = !!E.estudo.vistos[f.id];
      return E.estudo.filtro === 'falta' ? !v : v;
    });
  }

  // ---------------------------------------------------------------- CONTINUAR DE ONDE PAROU
  // 15/12/2026: o dono parou no meio de um estudo e o app nao guardava o ponto
  // ("eu preciso continuar a outra metade pra eu continuar meu estudo...
  //  nao consigo registrar total, porque as vezes fica faltando pedaco").
  //
  // A posicao fica NO APARELHO (localStorage 'ms.pos'), 1 entrada por episodio:
  //    { "<id>": { s: <segundo>, d: <quando salvou> } }
  // Sem servidor, sem nuvem: o celular e o PC sao estados separados.
  var POS_MIN = 30;          // so vale a pena retomar com 30 s ou mais
  var POS_GRAVA_MS = 10000;  // de quanto em quanto tempo grava no storage

  function carregarPos() {
    try {
      var d = JSON.parse(localStorage.getItem(K.pos) || '{}');
      E.pos = (d && typeof d === 'object') ? d : {};
    } catch (e) { E.pos = {}; }
  }
  function gravarPos() {
    try { localStorage.setItem(K.pos, JSON.stringify(E.pos)); } catch (e) { /* cota cheia */ }
  }
  function posDe(id) {
    var p = E.pos[id];
    if (!p) return 0;
    if (typeof p === 'number') return p;   // formato antigo (so os segundos)
    return p.s || 0;
  }
  function posDataDe(id) {
    var p = E.pos[id];
    if (!p || typeof p === 'number') return 0;
    return p.d || 0;
  }
  function apagarPosicao(id) {
    if (!id || !E.pos[id]) return;
    delete E.pos[id];
    gravarPos();
    renderContinuar();
    atualizarEtiquetasPos();
  }
  // grava o ponto do que esta tocando. O timeupdate dispara umas 4x por
  // segundo: o throttle de 10 s evita martelar o localStorage.
  function salvarPosicao(forcar) {
    var f = E._atual;
    if (!f || !audio) return;
    // so o ESTUDO guarda posicao: e o que o dono pediu (a trilha dele)
    if (f.origem !== 'trilha') return;
    // JA OUVIDO -> nao ha mais ponto a guardar. (Sem isso, marcar como
    // ouvido com o audio tocando fazia o timeupdate regravar a posicao
    // na hora seguinte e o card "Continuar" voltava sozinho.)
    if (E.estudo.vistos[f.id]) return;
    var t = audio.currentTime || 0;
    if (!t || !isFinite(t) || t < 1) return;
    if (!forcar && Math.abs(t - posDe(f.id)) < (POS_GRAVA_MS / 1000)) return;
    E.pos[f.id] = { s: Math.floor(t), d: Date.now() };
    gravarPos();
    renderContinuar();
    atualizarEtiquetasPos();
  }
  // ⚠️ o iPhone IGNORA o currentTime setado ANTES do loadedmetadata -> o
  // seek so funciona depois que a metadata chega. E o src pode trocar depois
  // (cache offline / outra origem), por isso o seek e refeito aqui.
  function retomarPosicao() {
    if (!E._atual || !audio || !E._posAlvo) return;
    var pos = E._posAlvo;
    if (audio.duration && isFinite(audio.duration) && pos >= audio.duration - 1) return;
    try {
      audio.currentTime = pos;
      el.tDecorrido.textContent = mmss(pos);
      if (!E._posAvisado) {
        E._posAvisado = true;
        toast('▶ Continuando de ' + mmss(pos), 3200);
      }
    } catch (e) { /* ignora */ }
  }
  // o episodio que ficou pela metade (o mais recente)
  function melhorPausado() {
    var melhor = null;
    for (var id in E.pos) {
      if (!E.pos.hasOwnProperty(id)) continue;
      var s = posDe(id);
      if (s < POS_MIN) continue;
      var f = E.faixasPorId[id];
      if (!f) continue;               // episodio que saiu do app
      var d = posDataDe(id);
      if (!melhor || d > melhor.d) melhor = { id: id, s: s, d: d, f: f };
    }
    return melhor;
  }
  function renderContinuar() {
    var sec = el.continuar;
    if (!sec) return;
    if (E.view !== 'trilhas') { sec.hidden = true; return; }
    var m = melhorPausado();
    if (!m) { sec.hidden = true; sec.innerHTML = ''; return; }
    sec.hidden = false;
    var dur = m.f.duracao || 0;
    var restam = dur ? Math.max(0, dur - m.s) : 0;
    var meta = (dur && restam <= POS_MIN)
      ? ('falta ' + mmss(restam) + ' pra terminar')
      : ('parou em ' + mmss(m.s) + (dur ? ' de ' + mmss(dur) : ''));
    var capa = m.f.capa ? '<img src="' + esc(m.f.capa) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' : '';
    sec.innerHTML =
      '<div class="cont-topo"><span class="foco-tag">CONTINUAR</span>' +
      '<span class="cont-meta">' + esc(meta) + '</span></div>' +
      '<div class="cont-corpo">' +
        '<div class="cont-capa">' + capa + '</div>' +
        '<div class="cont-info"><div class="cont-titulo">' + esc(m.f.titulo) + '</div>' +
        '<div class="cont-sub">' + esc(m.f.artista || '') + '</div></div>' +
        '<button class="btn-play" data-cont-continuar="' + esc(m.id) + '">&#9654; Continuar</button>' +
      '</div>';
  }
  // atualiza so a etiqueta "⏸ mm:ss" (sem redesenhar a lista toda)
  function atualizarEtiquetasPos() {
    var els = document.querySelectorAll('[data-pos-id]');
    for (var i = 0; i < els.length; i++) {
      var id = els[i].getAttribute('data-pos-id');
      var s = posDe(id);
      els[i].textContent = s ? ('⏸ ' + mmss(s)) : '';
      els[i].hidden = !s;
    }
  }

  // ---------------------------------------------------------------- sequencia (estudo)
  function carregarFoco() {
    try {
      var d = JSON.parse(localStorage.getItem(K.foco) || '{}');
      // 15/12/2026: sobrou so a sequencia (dias + contador). O "vistos" (o que
      // o FOCO ja sugeriu) e o "timer" (os 40 min) sairam.
      E.foco = {
        dias: d.dias || {}, sequencia: d.sequencia || 0, ultimoDia: d.ultimoDia || ''
      };
    } catch (e) { /* estado corrompido: comeca limpo */ }
  }

  function gravarFoco() {
    try { localStorage.setItem(K.foco, JSON.stringify(E.foco)); } catch (e) { /* cota cheia */ }
  }

  function dataBR(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function hoje() { return dataBR(new Date()); }
  function ontem() {
    var d = new Date();
    d.setDate(d.getDate() - 1);
    return dataBR(d);
  }

  function faixasTrilha() {
    return E.faixas.filter(function (f) { return f.origem === 'trilha'; });
  }

  function assuntosPresentes(lista) {
    var out = [];
    CICLO_ASSUNTOS.forEach(function (a) {
      if (lista.some(function (f) { return f.assunto === a; })) out.push(a);
    });
    lista.forEach(function (f) {
      if (f.assunto && out.indexOf(f.assunto) < 0) out.push(f.assunto);
    });
    return out;
  }

  // (15/12/2026: o "item do dia" — que girava os assuntos e escolhia o
  //  episodio — e o cronometro de 40 min saíram. O dono quer escolher o
  //  episodio; sobrou so a sequencia, no card do rodape da tela de Estudo.)

  function concluirFoco() {
    // so a sequencia: marca o dia de hoje. Nao tem item do dia nem timer
    // (15/12/2026 — o dono tirou o cronometro e a sugestao).
    var d = hoje();
    if ((E.foco.dias || {})[d]) { toast('Ja concluindo hoje :)'); return; }
    E.foco.dias[d] = { concluido: true };
    E.foco.sequencia = (E.foco.ultimoDia === ontem()) ? (E.foco.sequencia + 1) : 1;
    E.foco.ultimoDia = d;
    gravarFoco();
    renderFoco();
    toast('✅ ' + E.foco.sequencia + ' ' +
      (E.foco.sequencia === 1 ? 'dia seguido' : 'dias seguidos'), 4000);
  }

  function renderFoco() {
    if (!el.foco) return;
    var visivel = E.view === 'trilhas';
    el.foco.hidden = !visivel;
    if (!visivel) return;

    var feitoHoje = !!(E.foco.dias || {})[hoje()];
    el.focoStreak.textContent = E.foco.sequencia > 0
      ? ('🔥 ' + E.foco.sequencia + ' ' + (E.foco.sequencia === 1 ? 'dia' : 'dias') + ' seguidos')
      : 'Comece hoje';
    el.btnFocoFeito.disabled = feitoHoje;
    el.btnFocoFeito.textContent = feitoHoje ? '✔ Feito hoje' : '✔ Concluí';
  }

  // ---------------------------------------------------------------- terco (rezar todo dia)
  // O misterio do dia gira pelo dia da semana (tradicao catolica). O card traz
  // as 5 dezenas do conjunto do dia (pra marcar conforme reza), as oracoes
  // (pra ler no celular), o relogio de 22 min e a sequencia de dias.
  var TERCO_MIN = 22;
  var TERCO = { dias: {}, sequencia: 0, ultimoDia: '', feitas: {}, timer: null, dados: null, sel: '' };
  var DIAS_SEMANA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

  function carregarTerco() {
    try {
      var d = JSON.parse(localStorage.getItem('ms.terco') || '{}');
      TERCO.dias = d.dias || {}; TERCO.sequencia = d.sequencia || 0;
      TERCO.ultimoDia = d.ultimoDia || ''; TERCO.feitas = d.feitas || {};
      TERCO.timer = d.timer || null;
      TERCO.sel = d.sel || '';
    } catch (e) { /* cota cheia */ }
    fetch('dados/terco.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (doc) { TERCO.dados = doc; renderTerco(); })
      .catch(function () { renderTerco(); });
    setInterval(tiqueTerco, 1000);
  }

  function gravarTerco() {
    try {
      localStorage.setItem('ms.terco', JSON.stringify({
        dias: TERCO.dias, sequencia: TERCO.sequencia, ultimoDia: TERCO.ultimoDia,
        feitas: TERCO.feitas, timer: TERCO.timer, sel: TERCO.sel
      }));
    } catch (e) { /* cota cheia */ }
  }

  // quantas semanas de rodizio do terco ja passaram. A dezena de cada misterio
  // avanca a cada semana (tradição: quem reza o terço inteiro durante a semana
  // percorre as 5 dezenas do conjunto, uma por semana).
  function semanasDoTerco() {
    var hj = new Date(); hj.setHours(0, 0, 0, 0);
    var seg = new Date(hj);
    seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7));   // segunda desta semana
    var jan = new Date(seg.getFullYear(), 0, 1);
    var inicio = new Date(jan);
    inicio.setDate(jan.getDate() - ((jan.getDay() + 6) % 7)); // segunda da 1a semana do ano
    return Math.round((seg.getTime() - inicio.getTime()) / 86400000 / 7);
  }

  function tercoDeHoje() {
    if (!TERCO.dados || !TERCO.dados.semana) return null;
    var d = TERCO.dados.semana[DIAS_SEMANA[new Date().getDay()]];
    if (!d) return null;
    // decena = base + (semanas x quantas vezes reza por semana) + (vez-1)
    var w = semanasDoTerco();
    var vs = d.vez_semana || 1;
    var vez = d.vez || 1;
    var dez = ((d.decena || 0) + w * vs + (vez - 1)) % 5;
    return { misterio: d.misterio, decena: dez };
  }

  function renderTerco() {
    var sec = $('terco');
    if (!sec) return;
    var visivel = E.view === 'terco';
    sec.hidden = !visivel;
    var tb = $('toolbar');
    if (tb) tb.hidden = visivel;
    var d = tercoDeHoje();
    var hj = hoje();
    var feitas = TERCO.feitas[hj] || [];
    var feitasDia = TERCO.feitas[hj];
    if (!d) {
      $('tercoMisterio').textContent = 'Terço';
      $('tercoTema').textContent = 'Conteúdo do terço ainda não carregado';
      $('tercoRelogio').textContent = TERCO_MIN + ':00';
      $('tercoBarra').style.width = '0%';
      $('tercoDezenas').innerHTML = '';
      $('tercoOracoes').innerHTML = '';
      $('tercoStreak').textContent = '';
      return;
    }
    var conjuntos = (TERCO.dados && TERCO.dados.conjuntos) || {};
    // o misterio selecionado: o do dia, ou outro que ele chose
    var sel = (TERCO.sel && conjuntos[TERCO.sel]) ? TERCO.sel : d.misterio;
    var c = conjuntos[sel] || { dezenas: [] };
    // chips: os 4 conjuntos. VERDE = o que vai tocar; dourado = o do dia.
    // (antes o dourado parecia mais "selecionado" que a selecao — confuso)
    var chips = '';
    chips += '<div class="mchip-legenda">' +
      '<span class="ml-titulo">Escolha o mistério</span>' +
      '<span class="ml-dica"><b class="dot-verde"></b> este é o que vai tocar ' +
      '<b class="dot-hoje"></b> HOJE = o do dia</span></div>';
    Object.keys(conjuntos).forEach(function (nome) {
      var doDia = (d.misterio === nome);
      chips += '<button class="mchip' + (doDia ? ' hoje' : '') + (nome === sel ? ' sel' : '') +
        '" data-mist="' + esc(nome) + '">' +
        (nome === sel ? '<span class="mchip-ok">&#10003;</span>' : '') +
        esc(nome) +
        (doDia ? '<span class="mchip-hoje">hoje</span>' : '') + '</button>';
    });
    var cx = $('tercoMisterios');
    if (cx) cx.innerHTML = chips;
    $('tercoMisterio').textContent = 'Mistérios ' + sel;
    var quando = c.quando || '';
    if (d.misterio === sel) {
      $('tercoTema').textContent = 'O de hoje (' + quando + ') · ' +
        ((c.dezenas || [])[d.decena || 0] || '');
    } else {
      $('tercoTema').textContent = quando + ' · este não é o de hoje (' + d.misterio + ')';
    }
    // o relogio acompanha o AUDIO do conjunto escolhido (o arquivo completo
    // dura 21-24 min; o Spotify corta). Antes era um fixo de 22 min e o
    // "tempo concluído" chegava antes da oracao acabar.
    var aud = audioDoTerco(sel);
    var total = tercoTotal(aud);
    var rel = (TERCO.timer && TERCO.timer.alvo)
      ? Math.max(0, Math.round((TERCO.timer.alvo - Date.now()) / 1000))
      : total;
    $('tercoRelogio').textContent = mmss(rel);
    $('tercoBarra').style.width = Math.max(0, Math.min(100, 100 - (rel / total) * 100)) + '%';

    var html = '';
    var feitasSel = feitasDo(hj, sel);
    (c.dezenas || []).forEach(function (m, i) {
      var ok = feitasSel.indexOf(i) >= 0;
      html += '<li><button class="dez' + (ok ? ' feita' : '') + '" data-dez="' + i + '">'
        + '<span class="dez-num">' + (i + 1) + '</span>'
        + '<span class="dez-txt">' + esc(m) + '</span>'
        + '<span class="dez-ok">' + (ok ? '✔' : '') + '</span></button></li>';
    });
    $('tercoDezenas').innerHTML = html;

    var or = '';
    ((TERCO.dados && TERCO.dados.oracoes) || []).forEach(function (o) {
      or += '<details class="oracao"><summary>' + esc(o.titulo) + '</summary><p>'
        + esc(o.texto).replace(/\n/g, '<br>') + '</p></details>';
    });
    $('tercoOracoes').innerHTML = or;

    $('tercoStreak').textContent = TERCO.sequencia > 0
      ? ('🔥 ' + TERCO.sequencia + ' ' + (TERCO.sequencia === 1 ? 'dia' : 'dias') + ' seguidos')
      : 'Comece hoje';
    var feitoHoje = !!TERCO.dias[hj];
    $('btnTercoFeito').disabled = feitoHoje;
    $('btnTercoFeito').textContent = feitoHoje ? '✔ Feito hoje' : '✔ Concluí';
    $('btnTercoComecar').innerHTML = TERCO.timer
      ? '<span>⏸</span> Pausar'
      : (aud
        ? '<span>&#9834;</span> Ouvir: ' + esc(sel) + ' (' + mmss(aud.duracao || 0) + ')'
        : '<span>&#9654;</span> Começar (' + TERCO_MIN + ' min)');
  }

  function tiqueTerco() {
    if (E.view !== 'terco' || !TERCO.timer || !TERCO.timer.alvo) return;
    var rest = Math.max(0, Math.round((TERCO.timer.alvo - Date.now()) / 1000));
    if (rest <= 0) {
      TERCO.timer = null;
      gravarTerco();
      toast('⏰ Tempo do terço concluído! Marque como concluído.', 5000);
    }
    renderTerco();
  }

  function misterioSel() {
    var d = tercoDeHoje();
    if (!d) return '';
    var conjuntos = (TERCO.dados && TERCO.dados.conjuntos) || {};
    return (TERCO.sel && conjuntos[TERCO.sel]) ? TERCO.sel : d.misterio;
  }

  // as dezenas marcadas: por dia E por conjunto (formato antigo = lista solta)
  function feitasDo(hj, mist) {
    var v = TERCO.feitas[hj];
    if (!v) return [];
    if (Object.prototype.toString.call(v) === '[object Array]') {
      var hj2 = tercoDeHoje();
      return (mist === (hj2 || {}).misterio) ? v : [];
    }
    return v[mist] || [];
  }

  function marcarFeita(hj, mist, i) {
    var v = TERCO.feitas[hj];
    if (!v) v = {};
    if (Object.prototype.toString.call(v) === '[object Array]') {
      var hj2 = tercoDeHoje();
      var antigo = v;
      v = {};
      v[(hj2 || {}).misterio] = antigo;
    }
    if (!v[mist]) v[mist] = [];
    var f = v[mist];
    var j = f.indexOf(i);
    if (j >= 0) f.splice(j, 1); else f.push(i);
    TERCO.feitas[hj] = v;
  }

  function audioDoTerco(misterio) {
    // a faixa de audio do conjunto (ex.: "Mistérios Gozosos")
    var nome = misterio || (tercoDeHoje() || {}).misterio;
    if (!nome) return null;
    var alvo = nome.toLowerCase();
    var achados = E.faixas.filter(function (f) {
      return (f.titulo || '').toLowerCase().indexOf(alvo) >= 0;
    });
    return achados[0] || null;
  }

  function tercoTotal(aud) {
    // quanto tempo dura o audio do conjunto (o arquivo completo do canal, que
    // e mais longo que o episodio cortado do Spotify)
    var d = aud && aud.duracao ? Math.round(aud.duracao) : 0;
    return d ? d : TERCO_MIN * 60;
  }

  function ligarTerco() {
    var b1 = $('btnTercoComecar'), b2 = $('btnTercoFeito'), dz = $('tercoDezenas');
    if (b1) b1.onclick = function () {
      if (TERCO.timer) {
        TERCO.timer = null;
        gravarTerco(); renderTerco();
        return;
      }
      // toca o conjunto ESCOLHIDO (o botao promete "Ouvir: <conjunto>");
      // sem escolha, o do dia
      var f = audioDoTerco(TERCO.sel);
      TERCO.timer = { alvo: Date.now() + tercoTotal(f) * 1000 };
      gravarTerco(); renderTerco();
      if (f) { tocarLista([f], 0); }
    };
    if (b2) b2.onclick = function () {
      var d = hoje();
      if (TERCO.dias[d]) { toast('Você já rezou hoje :)'); return; }
      TERCO.dias[d] = { concluido: true };
      TERCO.sequencia = (TERCO.ultimoDia === ontem()) ? (TERCO.sequencia + 1) : 1;
      TERCO.ultimoDia = d;
      TERCO.timer = null;
      gravarTerco(); renderTerco();
      toast('✅ Terço de hoje concluído! ' + TERCO.sequencia + ' ' +
        (TERCO.sequencia === 1 ? 'dia seguido' : 'dias seguidos'), 4000);
    };
    if (dz) dz.onclick = function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-dez]') : null;
      if (!b) return;
      var i = parseInt(b.getAttribute('data-dez'), 10);
      var hj = hoje();
      marcarFeita(hj, misterioSel(), i);
      gravarTerco(); renderTerco();
    };
    // chips: escolher qual conjunto rezar (o do dia vem marcado)
    var ms = $('tercoMisterios');
    if (ms) ms.onclick = function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-mist]') : null;
      if (!b) return;
      var escolhido = b.getAttribute('data-mist') || '';
      if (escolhido === (TERCO.sel || '')) { renderTerco(); return; }
      TERCO.sel = escolhido;
      // se ja estava tocando, o relogio passa a contar o audio NOVO
      if (TERCO.timer && TERCO.timer.alvo) {
        TERCO.timer.alvo = Date.now() + tercoTotal(audioDoTerco(escolhido)) * 1000;
      }
      gravarTerco(); renderTerco();
      toast('🎧 Agora vai tocar: Mistérios ' + escolhido, 2500);
    };
    // o app troca de view por conta propria: redesenha o terco depois da troca
    var nav = $('nav');
    if (nav) nav.addEventListener('click', function () { setTimeout(renderTerco, 0); });
  }

  carregarTerco();
  ligarTerco();

  // ---------------------------------------------------------------- radio
  function carregarRadio() {
    el.lista.innerHTML = '<div class="vazio"><p>Carregando estacoes...</p></div>';
    Promise.all([
      fetch(RADIO_API + 'bycountrycodeexact/BR').then(function (r) { return r.json(); }),
      fetch(RADIO_API + 'topclick/40').then(function (r) { return r.json(); })
    ]).then(function (res) {
      var br = res[0] || [], top = res[1] || [];
      var vistos = {}, todos = [];
      br.concat(top).forEach(function (s) {
        if (!s || !s.url_resolved || vistos[s.stationuuid]) return;
        vistos[s.stationuuid] = 1;
        todos.push(s);
      });
      E.radio = todos;
      renderRadio();
    }).catch(function () {
      el.lista.innerHTML = '<div class="vazio"><p>Radio nao respondeu.</p><p class="vazio-sub">Sem internet ou API fora do ar.</p></div>';
    });
  }

  function renderRadio() {
    if (!E.radio.length) return;
    var html = '';
    for (var i = 0; i < E.radio.length; i++) {
      var s = E.radio[i];
      html += '<div class="linha" data-radio="' + i + '">' +
        '<div class="l-ind">' + (i + 1) + '</div>' +
        '<button class="l-play" title="Tocar">&#9654;</button>' +
        '<div class="l-main"><div class="l-titulo">' + esc(s.name || 'Radio') + '</div>' +
        '<div class="l-artista">' + esc([s.country, s.state].filter(Boolean).join(' - ')) + '</div></div>' +
        '<div class="l-pasta">' + esc(s.codec || '') + (s.bitrate ? ' ' + s.bitrate + 'k' : '') + '</div>' +
        '<div class="l-dur">&#9673;</div><div class="l-acoes"></div></div>';
    }
    el.lista.innerHTML = html;
    el.lista.onclick = function (ev) {
      var ln = ev.target.closest('[data-radio]');
      if (ln) tocarRadio(E.radio[+ln.dataset.radio]);
    };
  }

  function tocarRadio(st) {
    E.idx = -1;
    E.tocadas = [];
    audio.src = st.url_resolved;
    audio.play().catch(function (e) { toast('Nao deu pra tocar: ' + e.message); });
    el.npTitulo.textContent = st.name || 'Radio';
    el.npArtista.textContent = [st.country, s2(st)].filter(Boolean).join(' - ');
    el.npIniciais.textContent = (st.name || 'R').slice(0, 2).toUpperCase();
    el.npCapa.style.background = 'linear-gradient(145deg,#4d9de0,#101014)';
    el.bmTitulo.textContent = st.name || 'Radio';
    el.bmArtista.textContent = 'Radio ao vivo';
    el.npOrigem.textContent = 'Radio · ' + (st.url_resolved || '');
    atualizarMediaSession({ titulo: st.name || 'Radio', artista: 'Radio ao vivo' });
  }
  function s2(st) { return st.state || ''; }

  // ---------------------------------------------------------------- player
  // ---------------------------------------------------------------- velocidade
  // O dono pediu 1,25x nos episodios longos do lote da semana. A velocidade
  // vem no manifesto (`velocidade`) e o botao do player deixa mudar na hora.
  var VELOCIDADES = [1, 1.25, 1.5, 1.75, 0.75];

  function velocidadeDaFaixa(f) {
    var v = f && f.velocidade ? parseFloat(f.velocidade) : 1;
    return (v > 0 && v <= 3) ? v : 1;
  }

  function pintarVelocidade(v) {
    var b = $('btnVel');
    if (!b) return;
    b.innerHTML = (v === 1 ? '1&times;' : String(v).replace('.', ',') + '&times;');
    if (b.classList) b.classList.toggle('lento', v > 1);
  }

  function aplicarVelocidade(f) {
    if (!audio) return;
    // faixa nova -> volta para a velocidade pedida no manifesto
    E.velManual = null;
    var v = velocidadeDaFaixa(f);
    try { audio.playbackRate = v; } catch (e) { /* ignora */ }
    pintarVelocidade(v);
  }

  function velocidadeAtual() {
    if (E.velManual) return E.velManual;
    return velocidadeDaFaixa(E._atual);
  }

  // ⚠️ o navegador RESETA a velocidade quando a fonte troca (medido no site
  // publicado em 12/12: o mp3 voltava pra 1x mesmo depois do app pedir 1,25).
  // Esta funcao garante a velocidade pedida — chamada no play, no
  // loadedmetadata e a cada timeupdate (comparacao barata: so reescreve se
  // divergir).
  function garantirVelocidade() {
    if (!audio || !E._atual) return;
    var v = velocidadeAtual();
    if (!v || v <= 0) return;
    if (Math.abs((audio.playbackRate || 1) - v) > 0.01) {
      try { audio.playbackRate = v; } catch (e) { /* ignora */ }
    }
  }

  function girarVelocidade() {
    if (!audio) return;
    var v = audio.playbackRate || 1;
    var i = VELOCIDADES.indexOf(v);
    if (i < 0) i = 0;
    var nova = VELOCIDADES[(i + 1) % VELOCIDADES.length];
    try { audio.playbackRate = nova; } catch (e) { return; }
    E.velManual = nova;
    pintarVelocidade(nova);
    toast('Velocidade: ' + String(nova).replace('.', ',') + '×', 2000);
  }

  function origemDe(track) {
    var asset = track.id + '.mp3';
    // 1) MESMA ORIGEM (Pages -> /audio/<id>.mp3): o Pages serve .mp3 como
    //    audio/mpeg de verdade. O Release do GitHub devolve
    //    application/octet-stream + Content-Disposition: attachment -> o Chrome
    //    deduz o tipo e toca, mas o SAFARI/iOS recusa ("midia nao suportada").
    //    Por isso: Pages primeiro, Release como reserva.
    var pag = 'audio/' + asset;
    var pasta = track.origem === 'loja' ? '/musicas/' : (track.origem === 'trilha' ? '/trilhas/' : '/biblioteca/');
    var lan = E.cfg.ip ? 'http://' + E.cfg.ip + ':' + LAN_PORTA + pasta + encPath(track.arquivo_origem) : null;
    var rel = RELEASE_BASE + asset;
    if (E.cfg.origem === 'release') return [rel];
    if (E.cfg.origem === 'lan') return lan ? [lan] : [];
    // auto: Pages (mesma origem) -> Release (reserva) -> rede local
    var lista = [pag, rel];
    if (lan) lista.push(lan);
    return lista;
  }

  function tocarLista(l, idx) {
    if (!l || !l.length) return;
    if (idx < 0 || idx >= l.length) idx = 0;
    E.tocadas = l.slice();
    E.idx = idx;
    carregarFaixa(l[idx], true);
    renderLista();
    fecharMenu();
    if (window.innerWidth <= 1100) el.painel.classList.add('aberto');
  }

  function carregarFaixa(f, autoPlay) {
    // CONTINUAR: fecha o ponto do que estava tocando antes de trocar
    salvarPosicao(true);
    var urls = origemDe(f);
    if (!urls.length) { toast('Sem origem de audio configurada'); return; }
    E._tentativas = urls.slice();
    E._atual = f;
    E._indiceTentativa = 0;
    // onde ele parou neste episodio (o iPhone so aceita o seek depois do
    // loadedmetadata — por isso o alvo fica guardado aqui)
    E._posAlvo = posDe(f.id);
    E._posAvisado = false;
    pintarAgoraTocando(f);
    aplicarVelocidade(f);
    el.npOrigem.textContent = 'carregando…';

    // iPhone/Safari: o play() so vale DENTRO do gesto do usuario. Se a gente
    // chamar depois da promise do cache, o Safari BLOQUEIA o audio. Por isso
    // comeca a tocar na hora (origem de rede) e o cache offline ajusta depois.
    if (autoPlay) {
      try {
        audio.src = urls[0];
        var p0 = audio.play();
        if (p0 && p0.catch) p0.catch(function (err) {
          // AbortError = a gente trocou o src (cache offline entrou depois).
          // Nao e bloqueio do iPhone - o fluxo normal continua.
          if (err && err.name === 'AbortError') return;
          E.ultimoErro = 'play(): ' + (err && err.name ? err.name + ' - ' + err.message : String(err));
          toast('🔇 Toque no ▶ para tocar — o iPhone bloqueia o autoplay', 4500);
        });
      } catch (e) { /* segue o fluxo normal */ }
    }

    // 1) offline: o aparelho tem a faixa salva? o SW serve da mesma origem
    caches.open(CACHE_AUDIO)
      .then(function (c) { return c.match(chaveCache(f.id)); })
      .then(function (hit) {
        if (!hit) {
          if (!audio.getAttribute('src')) audio.src = E._tentativas[0];
          return null;
        }
        audio.src = chaveCache(f.id);
        el.npOrigem.textContent = 'Offline · salvo no aparelho';
        if (autoPlay) { var p1 = audio.play(); if (p1 && p1.catch) p1.catch(function () {}); }
        return null;
      })
      .catch(function () { if (!audio.getAttribute('src')) audio.src = E._tentativas[0]; })
      .then(function () {
        if (!autoPlay || !audio.paused) return;
        var p2 = audio.play();
        if (p2 && p2.catch) p2.catch(function (err) {
          if (err && err.name === 'AbortError') return;
          E.ultimoErro = 'play(): ' + (err && err.name ? err.name + ' - ' + err.message : String(err));
          toast('🔇 Toque no ▶ para tocar — o iPhone bloqueia o autoplay', 4500);
        });
      });
  }

  function falhou() {
    var proxima = E._tentativas && E._tentativas[E._indiceTentativa + 1];
    if (proxima) {
      E._indiceTentativa++;
      el.npOrigem.textContent = 'tentando outra origem…';
      audio.src = proxima;
      audio.play().catch(function () {});
      return;
    }
    var er = audio.error;
    E.ultimoErro = 'media: ' + (er ? ('code ' + er.code + ' - ' + (er.message || '')) : 'sem detalhes');
    var msg = 'Nao consegui tocar. ' +
      (location.protocol === 'https:' && E.cfg.origem !== 'release'
        ? 'O modo rede nao funciona em https (GitHub Pages). Use o GitHub Release ou abra o app pelo servidor local.'
        : 'Verifique se o audio foi publicado no Release.');
    el.npOrigem.textContent = msg;
    toast(msg, 5200);
  }

  function nomePlaylist(f) {
    var p = E.playlistMap[f.playlist];
    if (!p) return f.pasta || '';
    // nome curto: sem o prefixo do assunto ("Empreendedorismo — Gestao de Loja"
    // vira "Gestao de Loja") — o assunto ja e o grupo
    return p.nome_curto || p.nome;
  }

  function pintarAgoraTocando(f) {
    el.npTitulo.textContent = f.titulo;
    el.npArtista.textContent = f.artista || '—';
    el.npIniciais.textContent = (f.artista || f.titulo || '?').trim().slice(0, 2).toUpperCase();
    var pl = E.playlistMap[f.playlist];
    var cor = corDe(f.artista || f.titulo);
    aplicarCapa(el.npCapa, pl && pl.capa, cor);
    el.npIniciais.style.display = (pl && pl.capa) ? 'none' : '';
    el.bmTitulo.textContent = f.titulo;
    el.bmArtista.textContent = f.artista || '—';
    el.bmCapa.style.background = 'linear-gradient(145deg,' + cor + ', #101014)';
    el.tTotal.textContent = f.duracao ? mmss(f.duracao) : '0:00';
    el.tDecorrido.textContent = '0:00';
    el.seek.value = 0;
    marcarRecente(f.id);
    atualizarMediaSession(f);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('play', function () { audio.play(); });
      navigator.mediaSession.setActionHandler('pause', function () { audio.pause(); });
      navigator.mediaSession.setActionHandler('nexttrack', function () { proxima(); });
      navigator.mediaSession.setActionHandler('previoustrack', function () { anterior(); });
    }
  }

  function corDe(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return 'hsl(' + h + ',58%,44%)';
  }

  function rotuloOrigem() {
    var src = audio.src || '';
    if (src.indexOf('/biblioteca/') >= 0 || src.indexOf('/musicas/') >= 0) {
      return 'Rede local · ' + (E.cfg.ip || 'PC') + ':' + LAN_PORTA;
    }
    if (src.indexOf('/audio/') >= 0) return 'Pages · audio/mpeg';
    if (src.indexOf('releases/download') >= 0) return 'GitHub Release · ' + TAG_RELEASE;
    if (src) return 'Radio ao vivo';
    return '';
  }

  function marcarRecente(id) {
    E.recentes = [id].concat(E.recentes.filter(function (x) { return x !== id; })).slice(0, 80);
    gravar();
  }

  function alternarPlay() {
    if (!audio.src) {
      var l = listaAtual();
      if (l.length) tocarLista(l, 0);
      return;
    }
    if (audio.paused) audio.play().catch(function () { toast('Toque de novo para comecar (bloqueio do navegador)'); });
    else audio.pause();
  }

  function proxima() {
    if (!E.tocadas.length) return;
    var i;
    if (E.cfg.shuffle) {
      i = Math.floor(Math.random() * E.tocadas.length);
      if (E.tocadas.length > 1 && i === E.idx) i = (i + 1) % E.tocadas.length;
    } else {
      i = E.idx + 1;
      if (i >= E.tocadas.length) {
        if (E.cfg.repeat === 'off') { audio.pause(); return; }
        i = 0;
      }
    }
    E.idx = i;
    carregarFaixa(E.tocadas[i], true);
    renderLista();
  }

  function anterior() {
    if (!E.tocadas.length) return;
    if (audio.currentTime > 4) { audio.currentTime = 0; E._posAlvo = 0; return; }
    E.idx = (E.idx - 1 + E.tocadas.length) % E.tocadas.length;
    carregarFaixa(E.tocadas[E.idx], true);
    renderLista();
  }

  function audioTerminou() {
    // tocou ate o fim -> ja ouviu (so as trilhas de estudo tem marcador)
    var t0 = E.tocadas[E.idx];
    if (t0 && t0.origem === 'trilha' && !E.estudo.vistos[t0.id]) {
      E.estudo.vistos[t0.id] = hoje();
      gravarEstudo();
      apagarPosicao(t0.id);   // terminou: a posicao salva nao serve mais
      renderLista();
      renderHero();
      renderLote();
    }
    if (E.cfg.repeat === 'one') { audio.currentTime = 0; audio.play(); return; }
    if (E.fila.length) {
      var prox = E.fila.shift();
      var f = E.faixasPorId[prox];
      gravar(); renderFila();
      if (f) { E.tocadas.push(f); E.idx = E.tocadas.length - 1; carregarFaixa(f, true); renderLista(); return; }
    }
    proxima();
  }

  function atualizarProgresso() {
    if (!audio.duration || !isFinite(audio.duration)) return;
    el.seek.value = Math.round((audio.currentTime / audio.duration) * 1000);
    el.tDecorrido.textContent = mmss(audio.currentTime);
    garantirVelocidade();
    salvarPosicao(false);   // CONTINUAR: grava o ponto a cada ~10 s
  }

  function atualizarBotoesModo() {
    el.btnShuf.classList.toggle('on', !!E.cfg.shuffle);
    el.btnRep.classList.toggle('on', E.cfg.repeat !== 'off');
    el.btnRep.title = E.cfg.repeat === 'one' ? 'Repetir uma (R)' : (E.cfg.repeat === 'all' ? 'Repetir todas (R)' : 'Repetir desligado (R)');
    el.btnMudo.classList.toggle('on', !!E.cfg.mudo);
  }

  // ---------------------------------------------------------------- favoritos / fila
  function alternarFav(id) {
    if (E.favoritos[id]) delete E.favoritos[id]; else E.favoritos[id] = 1;
    gravar();
    renderLista();
  }

  function addFila(id) {
    if (E.fila.indexOf(id) < 0) { E.fila.push(id); gravar(); renderFila(); toast('Adicionado na fila'); }
  }

  function renderFila() {
    if (!E.fila.length) { el.fila.innerHTML = '<div class="fila-vazia">Fila vazia. Use o botao + na musica.</div>'; return; }
    var html = '';
    for (var i = 0; i < E.fila.length; i++) {
      var f = E.faixasPorId[E.fila[i]];
      if (!f) continue;
      html += '<div class="fila-item" data-id="' + esc(f.id) + '">' +
        '<div class="fi-txt"><div class="fi-t">' + esc(f.titulo) + '</div>' +
        '<div class="fi-a">' + esc(f.artista || '—') + '</div></div>' +
        '<button class="fi-x" data-i="' + i + '" title="Remover">&#10005;</button></div>';
    }
    el.fila.innerHTML = html || '<div class="fila-vazia">Fila vazia.</div>';
  }

  // ---------------------------------------------------------------- diagnostico
  // Bateria de checks no aparelho do usuario (iPhone). Sem o aparelho na
  // mao, essa e a unica forma de saber o que o Safari esta bloqueando.
  function rodarDiagnostico() {
    var out = [];
    function render() { el.diagOut.textContent = out.join('\n'); }
    function p(k, v) { out.push(k + ': ' + v); render(); }
    p('quando', new Date().toLocaleString('pt-BR'));
    p('navegador', navigator.userAgent);
    p('online', navigator.onLine);
    p('origem do audio', E.cfg.origem);
    if (navigator.serviceWorker) {
      navigator.serviceWorker.getRegistration().then(function (reg) {
        p('service worker', reg ? ('registrado - scope ' + reg.scope + ' - ' + (reg.active ? 'ativo' : 'instalando')) : 'NAO registrado');
        p('controlando a pagina', navigator.serviceWorker.controller ? 'sim' : 'nao (recarregue a pagina)');
      }).catch(function (e) { p('service worker', 'erro: ' + e.message); });
    } else {
      p('service worker', 'API ausente neste navegador');
    }
    if (window.caches) {
      caches.keys().then(function (ks) {
        p('caches', ks.join(', ') || 'nenhum');
        var ca = ks.filter(function (k) { return k.indexOf('audio') >= 0; })[0];
        if (!ca) { p('audio salvo', 'nenhuma faixa offline ainda'); return; }
        return caches.open(ca).then(function (c) {
          return c.keys().then(function (reqs) {
            p('audio salvo', reqs.length + ' faixa(s) offline');
            return Promise.all(reqs.slice(0, 4).map(function (rq) {
              return c.match(rq).then(function (r) {
                if (!r || !r.blob) return '';
                return r.blob().then(function (b) {
                  return '   ' + rq.url.split('/').pop() + ' = ' + (b.size / 1048576).toFixed(2) + ' MB';
                }).catch(function () { return '   ' + rq.url.split('/').pop() + ' = tamanho ilegivel'; });
              }).catch(function () { return ''; });
            }));
          }).then(function (ls) {
            ls.filter(Boolean).forEach(function (l) { p('  ', l); });
          });
        });
      }).catch(function (e) { p('caches', 'erro: ' + e.message); });
    } else {
      p('caches', 'API ausente neste navegador');
    }
    var f0 = (E.faixas && E.faixas[0]) || null;
    if (f0) {
      var urls = origemDe(f0);
      p('faixa de teste', f0.titulo);
      p('url do audio', urls[0] || 'nenhuma');
      fetch(urls[0], { method: 'HEAD', mode: 'cors' }).then(function (r) {
        p('HEAD na url', 'HTTP ' + r.status + ' - type ' + (r.type || 'basic') + ' - ' + (r.headers.get('content-length') || 'sem tamanho'));
      }).catch(function (e) {
        p('HEAD na url', 'falhou: ' + e.message + ' (CORS bloqueado ou sem rede)');
      });
      fetch('minispotify-audio/' + f0.id + '.mp3', { method: 'HEAD' }).then(function (r) {
        p('HEAD no caminho do service worker', 'HTTP ' + r.status + ' (' + (r.status === 404 ? 'esta faixa nao esta offline' : 'servindo do cache') + ')');
      }).catch(function (e) {
        p('HEAD no caminho do service worker', 'falhou: ' + e.message);
      });
    } else {
      p('faixa de teste', 'catalogo vazio');
    }
    p('ultimo erro de audio', E.ultimoErro || 'nenhum registrado');
    p('favoritos', Object.keys(E.favoritos || {}).length + ' - foco ' + (E.foco ? (E.foco.sequencia || 0) + ' dia(s)' : '0'));
    render();
  }

  // ---------------------------------------------------------------- ajustes
  function abrirAjustes() {
    el.modalAjustes.hidden = false;
    atualizarDicaOrigem();
    atualizarDicaLib();
  }

  function atualizarDicaOrigem() {
    var d = el.dicaOrigem;
    d.className = 'dica';
    if (E.cfg.origem === 'lan') {
      d.textContent = E.cfg.ip
        ? 'Usando http://' + E.cfg.ip + ':' + LAN_PORTA + '/biblioteca/. Funciona so se o app estiver aberto em http:// (servidor local). Em https o navegador bloqueia.'
        : 'Informe o IP do PC que tem a pasta da biblioteca.';
    } else if (E.cfg.origem === 'release') {
      d.textContent = 'Baixa de https://github.com/' + REPO + '/releases/download/' + TAG_RELEASE + '/. Precisa do audio publicado no Release.';
    } else {
      d.textContent = 'Em https (GitHub Pages) usa o Release. Em http (servidor local) usa a rede local e cai no Release se falhar.';
    }
    el.tagFonte.textContent = E.cfg.origem === 'lan' ? 'Rede local' : (E.cfg.origem === 'release' ? 'GitHub' : 'Auto');
    el.tagFonte.className = 'fonte-tag';
  }

  function atualizarDicaLib() {
    if (!E.meta.total) return;
    el.dicaLib.textContent = E.meta.total + ' musicas · ' + (E.meta.duracao_total_hms || '') + ' · ' +
      (E.meta.tamanho_bytes ? (E.meta.tamanho_bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB' : '') +
      ' · gerado em ' + (E.meta.gerado_em || '');
  }

  function testarConexao() {
    var d = el.dicaTeste;
    d.className = 'dica';
    d.textContent = 'Testando...';
    if (!E.cfg.ip) { d.className = 'dica erro'; d.textContent = 'Informe o IP do PC primeiro.'; return; }
    var url = 'http://' + E.cfg.ip + ':' + LAN_PORTA + '/biblioteca/';
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, 5000);
    fetch(url, { signal: ctrl.signal, mode: 'cors' })
      .then(function (r) {
        clearTimeout(t);
        if (r.ok) { d.className = 'dica ok'; d.textContent = 'PC respondeu (' + r.status + '). Modo rede ativo.'; }
        else { d.className = 'dica erro'; d.textContent = 'PC respondeu ' + r.status + ' — mas deu erro.'; }
      })
      .catch(function (e) {
        clearTimeout(t);
        d.className = 'dica erro';
        d.textContent = 'Nao respondeu: ' + e.name + '. conferir IP, firewall e se o servidor esta rodando.';
      });
  }

  function exportarFavoritos() {
    var dados = { gerado: new Date().toISOString(), favoritos: E.favoritos, recentes: E.recentes };
    var blob = new Blob([JSON.stringify(dados, null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'minispotify-favoritos.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  }

  function importarFavoritos(ev) {
    var arq = ev.target.files && ev.target.files[0];
    if (!arq) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var d = JSON.parse(fr.result);
        if (d.favoritos) Object.keys(d.favoritos).forEach(function (k) { E.favoritos[k] = 1; });
        if (d.recentes) E.recentes = d.recentes.concat(E.recentes).filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 80);
        gravar(); renderLista(); toast('Importado');
      } catch (e) { toast('Arquivo invalido'); }
    };
    fr.readAsText(arq);
    ev.target.value = '';
  }

  // ---------------------------------------------------------------- spotify
  function iniciarSpotify() {
    if (!window.Spotify) return;
    window.Spotify.carregar();
    if (window.Spotify.clientId && el.spClientId) el.spClientId.value = window.Spotify.clientId;
    var params = new URLSearchParams(window.location.search);
    if (params.get('code')) {
      window.Spotify.callback().then(function (u) {
        toast('Conectado como ' + (u.display_name || u.id));
        atualizarDicaSpotify();
        if (E.view === 'spotify') { E.sp.playlists = []; E.sp.tracks = null; renderSpotify(); renderHero(); }
      }).catch(function (e) { toast('Falha ao conectar: ' + e.message, 5200); });
    } else {
      atualizarDicaSpotify();
    }
  }

  function atualizarDicaSpotify() {
    if (!el.dicaSpotify) return;
    el.dicaSpotify.className = 'dica';
    if (!window.Spotify) { el.dicaSpotify.textContent = 'modulo spotify.js nao carregou'; return; }
    if (window.Spotify.conectado) {
      var u = window.Spotify.usuario;
      el.dicaSpotify.textContent = 'Conectado como ' + (u ? (u.display_name || u.id) : '') +
        '. Suas playlists (inclusive as privadas) aparecem no menu "Minhas playlists".';
      el.dicaSpotify.className = 'dica ok';
    } else {
      el.dicaSpotify.textContent = 'Nao conectado ainda. Cole o Client ID acima e clique em Conectar.';
    }
  }

  function renderSpotify() {
    if (!window.Spotify || !window.Spotify.conectado) {
      el.vazio.hidden = true;
      el.lista.innerHTML = '<div class="vazio"><p>Conecte sua conta Spotify</p>' +
        '<p class="vazio-sub">Cole o Client ID em Ajustes e conecte. Suas playlists (inclusive as privadas) aparecem aqui.</p>' +
        '<div class="linha-botoes" style="justify-content:center;margin-top:16px">' +
        '<button class="btn-ghost" id="btnAbrirAjustesSp">Abrir Ajustes</button></div></div>';
      var b = $('btnAbrirAjustesSp');
      if (b) b.onclick = function () { el.modalAjustes.hidden = false; };
      return;
    }
    if (E.sp.tracks) return renderFaixasSpotify();
    if (!E.sp.playlists.length) {
      el.lista.innerHTML = '<div class="vazio"><p>Carregando suas playlists...</p></div>';
      window.Spotify.playlists().then(function (pls) {
        E.sp.playlists = pls || [];
        E.sp.tracks = null;
        renderSpotify();
        renderHero();
      }).catch(function (e) {
        el.lista.innerHTML = '<div class="vazio"><p>Nao consegui ler suas playlists</p>' +
          '<p class="vazio-sub">' + esc(e.message) + '</p></div>';
      });
      return;
    }
    var html = '';
    E.sp.playlists.forEach(function (p, i) {
      var img = (p.images && p.images.length)
        ? '<img class="l-capa" src="' + esc(p.images[0].url) + '" alt="" loading="lazy">'
        : '<div class="l-capa"></div>';
      html += '<div class="linha sp" data-sppl="' + esc(p.id) + '">' +
        '<div class="l-ind">' + (i + 1) + '</div>' + img +
        '<div class="l-main"><div class="l-titulo">' + esc(p.name) + '</div>' +
        '<div class="l-artista">' + esc((p.owner && (p.owner.display_name || p.owner.id)) || '') +
        ' · ' + ((p.tracks && p.tracks.total) || 0) + ' faixas</div></div>' +
        '<div class="l-pasta">' + (p.public ? 'publica' : 'privada') + '</div>' +
        '<div class="l-dur"></div><div class="l-acoes"></div></div>';
    });
    el.lista.innerHTML = html;
  }

  function renderFaixasSpotify() {
    var html = '';
    E.sp.tracks.forEach(function (t, i) {
      var local = E.porSpotify[t.id];
      var img = t.capa ? '<img class="l-capa" src="' + esc(t.capa) + '" alt="" loading="lazy">' : '<div class="l-capa"></div>';
      html += '<div class="linha sp" data-sptrack="' + i + '">' +
        '<div class="l-ind">' + (i + 1) + '</div>' + img +
        '<div class="l-main"><div class="l-titulo">' + esc(t.titulo) + '</div>' +
        '<div class="l-artista">' + esc(t.artista) + '</div></div>' +
        '<div class="l-pasta">' + esc(t.album) + '</div>' +
        '<div class="l-dur">' + (t.duracao ? mmss(t.duracao) : '—') + '</div>' +
        '<div class="l-acoes">' +
        (local ? '<button class="l-acao" data-acao="offline" data-id="' + esc(local.id) + '" title="Salvar pra ouvir offline">&#11015;</button>' : '') +
        '<button class="l-acao" data-acao="spotify" data-uri="' + esc(t.uri) + '" title="Abrir no Spotify">&#8599;</button>' +
        '</div></div>';
    });
    el.lista.innerHTML = html || '<div class="vazio"><p>Playlist vazia</p></div>';
  }

  function abrirPlaylistSpotify(id) {
    E.sp.playlistSel = id;
    el.lista.innerHTML = '<div class="vazio"><p>Carregando faixas...</p></div>';
    window.Spotify.faixasDaPlaylist(id).then(function (ts) {
      E.sp.tracks = ts || [];
      renderFaixasSpotify();
    }).catch(function (e) {
      el.lista.innerHTML = '<div class="vazio"><p>Nao consegui ler as faixas</p>' +
        '<p class="vazio-sub">' + esc(e.message) + '</p></div>';
    });
  }

  function tocarFaixaSpotify(t) {
    var local = E.porSpotify[t.id];
    if (local) { tocarLista([local], 0); return; }
    toast('"' + t.titulo + '" ainda nao foi baixada — abrindo no Spotify', 3800);
    window.Spotify.tocarNaSpotify(t.uri);
  }

  // ---------------------------------------------------------------- offline
  function baixarOffline(track) {
    if (!track) return;
    var urls = origemDe(track);
    if (!urls.length) { toast('Sem origem de audio configurada'); return; }
    toast('Baixando "' + track.titulo + '" para ouvir offline...', 2200);
    // no-cors: o GitHub nao manda CORS, mas o service worker serve depois
    // (mesma origem) -> o <audio> toca do cache sem internet
    // Safari costuma recusar resposta OPACA no Cache API: se der erro, tenta
    // com CORS antes de desistir.
    function salvar(url, modo) {
      // Le o corpo INTEIRO e grava um Response limpo (200 + audio/mpeg).
      // Guardar a resposta direto pode cachear um 206 (range) e deixar a copia
      // offline truncada -> no iPhone isso vira "nao toca offline".
      // cache:'no-store' evita que o HTTP cache do navegador devolva um 206.
      return fetch(url, { mode: modo, cache: 'no-store' })
        .then(function (r) {
          if (!r || !r.ok) throw new Error('HTTP ' + (r ? r.status : '?'));
          return r.blob();
        })
        .then(function (b) {
          if (!b || !b.size) throw new Error('body vazio');
          return caches.open(CACHE_AUDIO).then(function (c) {
            return c.put(chaveCache(track.id), new Response(b, {
              status: 200,
              headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(b.size) }
            }));
          });
        });
    }
    salvar(urls[0], 'no-cors')
      .catch(function () { return salvar(urls[0], 'cors'); })
      .then(function () {
        toast('Salvo no aparelho — toca sem internet');
        marcarBaixado(track.id);
      })
      .catch(function (e) {
        toast('Não deu pra salvar offline: ' + e.message, 4200);
      });
  }

  function marcarBaixado(id) {
    try {
      var salvos = JSON.parse(localStorage.getItem('ms.baixados') || '[]');
      if (salvos.indexOf(id) < 0) salvos.push(id);
      localStorage.setItem('ms.baixados', JSON.stringify(salvos));
    } catch (e) { /* ignora */ }
    renderLista();
  }

  function estaBaixado(id) {
    try {
      return (JSON.parse(localStorage.getItem('ms.baixados') || '[]')).indexOf(id) >= 0;
    } catch (e) { return false; }
  }

  // ---------------------------------------------------------------- media session
  function atualizarMediaSession(f) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: f.titulo,
        artist: f.artista || '',
        album: nomePlaylist(f) || 'Mini Spotify',
        artwork: [{ src: capaDataUrl(f), sizes: '192x192', type: 'image/png' }]
      });
    } catch (e) { /* ignora */ }
  }

  function capaDataUrl(f) {
    try {
      var c = document.createElement('canvas');
      c.width = c.height = 192;
      var g = c.getContext('2d');
      var cor = corDe(f.artista || f.titulo);
      g.fillStyle = cor; g.fillRect(0, 0, 192, 192);
      var grd = g.createRadialGradient(60, 50, 10, 96, 96, 140);
      grd.addColorStop(0, 'rgba(255,255,255,.35)'); grd.addColorStop(1, 'rgba(0,0,0,.25)');
      g.fillStyle = grd; g.fillRect(0, 0, 192, 192);
      g.fillStyle = 'rgba(255,255,255,.9)';
      g.font = 'bold 84px Segoe UI, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText((f.artista || f.titulo || '?').trim().slice(0, 2).toUpperCase(), 96, 100);
      return c.toDataURL('image/png');
    } catch (e) { return ''; }
  }

  // ---------------------------------------------------------------- service worker
  function registrarSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      instanciaSW = reg;
    }).catch(function () { /* sem offline */ });
  }
})();
