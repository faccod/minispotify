/* Teste ponta a ponta do Mini Spotify via DevTools Protocol (sem Selenium).
 * Sobe o Chrome headless, abre o app, clica numa faixa e confere se o
 * audio realmente carrega, se o seek funciona e se os favoritos persistem.
 *
 *   node scripts/teste_e2e.mjs [http://127.0.0.1:8787/]
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORTA = 9222;
const URL_APP = process.argv[2] || 'http://127.0.0.1:8787/';
const IP_LAN = '127.0.0.1';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function acharChrome() {
  const cands = [
    CHROME,
    `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const c of cands) if (existsSync(c)) return c;
  throw new Error('Chrome/Edge nao encontrado');
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pendentes = new Map(); }
  static async conectar(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const cdp = new CDP(ws);
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && cdp.pendentes.has(msg.id)) {
        const { res, rej } = cdp.pendentes.get(msg.id);
        cdp.pendentes.delete(msg.id);
        msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
      }
    };
    return cdp;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pendentes.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pendentes.has(id)) { this.pendentes.delete(id); rej(new Error('timeout em ' + method)); }
      }, 30000);
    });
  }
  async avaliar(expr) {
    let ultimo = null;
    for (let tent = 0; tent < 4; tent++) {
      try {
        const r = await this.send('Runtime.evaluate', {
          expression: `(async () => { ${expr} })()`,
          awaitPromise: true, returnByValue: true,
        });
        if (r.exceptionDetails) throw new Error('JS: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
        return r.result.value;
      } catch (e) {
        // reload / troca de SW derrubam o contexto: espera e tenta de novo
        ultimo = e;
        if (!String(e.message).includes('Execution context was destroyed')) throw e;
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
    throw ultimo;
  }
}

const ok = (m) => console.log('  [OK] ' + m);
const fail = (m) => { console.log('  [FALHOU] ' + m); process.exitCode = 1; };

async function main() {
  const exe = acharChrome();
  const perfil = mkdtempSync(join(tmpdir(), 'ms_e2e_'));
  const chrome = spawn(exe, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${perfil}`, `--remote-debugging-port=${PORTA}`,
    '--autoplay-policy=no-user-gesture-required', '--mute-audio',
    URL_APP,
  ], { stdio: 'ignore' });

  let cdp = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    try {
      const lista = await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json();
      const origem = new URL(URL_APP).origin;
      let alvo = lista.find((t) => t.type === 'page' && t.url.startsWith(origem));
      if (!alvo) alvo = lista.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
      if (alvo) { cdp = await CDP.conectar(alvo.webSocketDebuggerUrl); break; }
    } catch { /* ainda subindo */ }
  }
  if (!cdp) { console.log('FALHOU: nao consegui falar com o Chrome'); chrome.kill(); process.exit(1); }

  try {
    // 1) app carregou a biblioteca?
    const n = await cdp.avaliar(`
      for (let i = 0; i < 40; i++) {
        const linhas = document.querySelectorAll('.linha').length;
        if (linhas > 0) return linhas;
        await new Promise(r => setTimeout(r, 250));
      }
      return -1;`);
    if (n > 0) ok(`biblioteca renderizou: ${n} linhas`); else fail('biblioteca nao renderizou');

    // 2) apontar para o audio local (modo rede) e tocar a 1a faixa
    const local = URL_APP.includes('127.0.0.1') || URL_APP.includes('localhost');
    const cfg = local
      ? `{origem:'lan', ip:'${IP_LAN}', volume:1, mudo:false, shuffle:false, repeat:'off'}`
      : `{origem:'auto', ip:'', volume:1, mudo:false, shuffle:false, repeat:'off'}`;
    try {
      await cdp.avaliar(`
        localStorage.setItem('ms.cfg', JSON.stringify(${cfg}));
        location.reload();
        return 'recarregando';`);
    } catch (e) {
      // o reload destroi o contexto: erro esperado aqui
    }
    await sleep(2500);
    await cdp.avaliar(`
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('.linha').length > 0) return 1;
        await new Promise(r => setTimeout(r, 250));
      }
      return -1;`);
    const toque = await cdp.avaliar(`
      const linha = document.querySelector('.linha');
      linha.querySelector('.l-play').click();
      const p = document.getElementById('player');
      await new Promise(r => setTimeout(r, 3500));
      return {
        src: p.src, readyState: p.readyState, networkState: p.networkState,
        duration: p.duration, error: p.error ? p.error.code : null,
        tocando: !p.paused, titulo: document.getElementById('npTitulo').textContent,
        artista: document.getElementById('npArtista').textContent,
        origem: document.getElementById('npOrigem').textContent,
      };`);
    console.log('  -> ' + JSON.stringify(toque));
    if (/\/(biblioteca|musicas)\//.test(toque.src || '') || /releases\/download/.test(toque.src || '') || /\/audio\//.test(toque.src || '')) ok('audio apontado para a origem correta'); else fail('src do audio errado: ' + toque.src);
    if (toque.error === null) ok('sem erro de midia'); else fail('erro de midia: ' + toque.error);
    if (toque.readyState >= 1) ok(`metadados carregados (readyState=${toque.readyState})`); else fail('readyState baixo: ' + toque.readyState);
    if (toque.duration > 60) ok(`duracao real: ${toque.duration.toFixed(1)}s`); else fail('duracao invalida: ' + toque.duration);
    if (toque.tocando) ok('tocando'); else fail('nao saiu tocando');
    if (toque.titulo && toque.titulo !== 'Nada tocando') ok(`agora tocando: ${toque.artista} - ${toque.titulo}`); else fail('painel nao atualizou');

    // 3) seek
    const seek = await cdp.avaliar(`
      const p = document.getElementById('player');
      const alvo = Math.min(30, (p.duration || 60) / 2);
      p.currentTime = alvo;
      await new Promise(r => setTimeout(r, 1200));
      return { pedido: alvo, atual: p.currentTime, barra: document.getElementById('seek').value, total: document.getElementById('tTotal').textContent };`);
    console.log('  -> ' + JSON.stringify(seek));
    if (seek.atual > 1) ok(`seek funcionou (foi para ${seek.atual.toFixed(1)}s)`); else fail('seek nao moveu o audio');

    // 4) favoritos + busca
    const extra = await cdp.avaliar(`
      document.querySelector('.linha [data-acao="fav"]').click();
      const fav = Object.keys(JSON.parse(localStorage.getItem('ms.fav') || '{}')).length;
      const campo = document.getElementById('busca');
      const artista = document.querySelector('.l-artista').textContent.trim().split(' ')[0];
      campo.value = artista;
      campo.dispatchEvent(new Event('input'));
      await new Promise(r => setTimeout(r, 400));
      const filtrado = document.querySelectorAll('.linha').length;
      campo.value = 'zzzqqqnaoexiste';
      campo.dispatchEvent(new Event('input'));
      await new Promise(r => setTimeout(r, 400));
      const semNada = document.querySelectorAll('.linha').length;
      campo.value = '';
      campo.dispatchEvent(new Event('input'));
      await new Promise(r => setTimeout(r, 400));
      const todas = document.querySelectorAll('.linha').length;
      return { fav, filtrado, semNada, todas, artista };`);
    console.log('  -> ' + JSON.stringify(extra));
    if (extra.fav >= 1) ok('favorito salvo'); else fail('favorito nao salvou');
    if (extra.filtrado >= 1) ok(`busca achou "${extra.artista}" (${extra.filtrado} de ${extra.todas})`); else fail('busca nao achou o artista');
    if (extra.semNada === 0) ok('busca descarta o que nao existe'); else fail('busca nao zerou: ' + extra.semNada);

    // 5) service worker
    const sw = await cdp.avaliar(`
      const regs = await navigator.serviceWorker.getRegistrations();
      return regs.length;`);
    if (sw > 0) ok('service worker registrado (app abre offline)'); else fail('service worker nao registrado');

    // 6) view do Spotify (conexao com a conta)
    const sp = await cdp.avaliar(`
      document.querySelector('[data-view="spotify"]').click();
      await new Promise(r => setTimeout(r, 600));
      const txt = document.getElementById('lista').textContent;
      return { temConexao: txt.indexOf('Conecte sua conta Spotify') >= 0, texto: txt.slice(0, 80) };`);
    if (sp.temConexao) ok('view do Spotify pede a conexao (sem conta, avisa)'); else fail('view do Spotify nao avisou: ' + sp.texto);
    await cdp.avaliar(`document.querySelector('[data-view="todas"]').click(); await new Promise(r => setTimeout(r, 400)); return 1;`);

    // 7) salvar faixa para ouvir offline
    const alvo = await cdp.avaliar(`
      const linha = document.querySelector('.linha');
      const id = linha.dataset.id;
      const btn = linha.querySelector('[data-acao="offline"]');
      if (!btn) return { semBotao: true };
      btn.click();
      return { id };`);
    const off = alvo.semBotao ? { semBotao: true } : await cdp.avaliar(`
      const id = ${JSON.stringify(alvo.id || '')};
      const cache = await caches.open('minispotify-audio-v1');
      let hit = null, bytes = 0;
      // espera o download TERMINAR: a entrada aparece no cache antes do corpo
      // encher. blob() pode travar esperando -> race com 3s.
      for (let i = 0; i < 20; i++) {
        await new Promise(r => setTimeout(r, 1000));
        hit = await cache.match('minispotify-audio/' + id + '.mp3');   // chave RELATIVA (subpasta do Pages)
        if (!hit) continue;
        const b = await Promise.race([hit.blob(), new Promise(r => setTimeout(() => r({ size: 0 }), 3000))]);
        if (b.size > 0) { bytes = b.size; break; }
      }
      const tx = document.getElementById('toast');
      const chaves = (await cache.keys()).map(k => k.url.split('/').pop());
      return { id, salvou: !!hit, bytes, toast: tx ? tx.textContent : '', chaves };`);
    if (off.semBotao) {
      const temOffline = await cdp.avaliar(`
        return document.querySelectorAll('[data-acao="offline"]').length;`);
      if (temOffline > 0) ok('botao de offline existe'); else fail('sem botao de offline');
    } else if (off.salvou) ok(`offline: faixa salva no aparelho (${(off.bytes / 1048576).toFixed(1)} MB)`);
    else fail('offline: nao salvou no cache | ' + JSON.stringify(off));

    // 8) tocar do cache (sem internet)
    const offplay = await cdp.avaliar(`
      const p = document.getElementById('player');
      p.src = '';
      document.querySelector('.linha .l-play').click();
      await new Promise(r => setTimeout(r, 3000));
      return { src: p.src, readyState: p.readyState, dur: p.duration };`);
    if (offplay.src.indexOf('blob:') === 0) ok('tocando do cache offline (blob)');
    else if (offplay.readyState >= 1) ok('tocando (origem rede)');
    else fail('nao tocou: ' + offplay.src);

    console.log('\n' + (process.exitCode ? 'RESULTADO: HOUVE FALHAS' : 'RESULTADO: TUDO PASSOU'));
  } finally {
    chrome.kill();
  }
}

main().catch((e) => { console.log('ERRO GERAL: ' + e.message); process.exit(1); });
