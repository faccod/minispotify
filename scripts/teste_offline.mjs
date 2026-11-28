/* Teste focado: o audio opaco guardado no Cache Storage TOCA pelo service worker? */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORTA = 9333;
const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.p = new Map(); }
  static async conectar(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const cdp = new CDP(ws);
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && cdp.p.has(m.id)) {
        const { res, rej } = cdp.p.get(m.id); cdp.p.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      }
    };
    return cdp;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.p.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => { if (this.p.has(id)) { this.p.delete(id); rej(new Error('timeout ' + method)); } }, 30000);
    });
  }
  async avaliar(expr) {
    for (let i = 0; i < 4; i++) {
      try {
        const r = await this.send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
        return r.result.value;
      } catch (e) {
        if (!String(e.message).includes('Execution context was destroyed')) throw e;
        await sleep(1200);
      }
    }
  }
}

const perfil = mkdtempSync(join(tmpdir(), 'ms_opaco_'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${perfil}`,
  `--remote-debugging-port=${PORTA}`, '--autoplay-policy=no-user-gesture-required', '--mute-audio', URL_APP,
], { stdio: 'ignore' });

let cdp = null;
for (let i = 0; i < 40; i++) {
  await sleep(500);
  try {
    const l = await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json();
    const origem = new URL(URL_APP).origin;
    const alvo = l.find((t) => t.type === 'page' && t.url.startsWith(origem)) || l.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
    if (alvo) { cdp = await CDP.conectar(alvo.webSocketDebuggerUrl); break; }
  } catch { }
}
if (!cdp) { console.log('FALHOU: sem Chrome'); chrome.kill(); process.exit(1); }

const r = await cdp.avaliar(`
  // espera a biblioteca renderizar
  for (let i = 0; i < 40; i++) {
    if (document.querySelector('.linha')) break;
    await new Promise(r => setTimeout(r, 300));
  }
  const linha = document.querySelector('.linha');
  if (!linha) return { erro: 'biblioteca nao renderizou' };
  const id = linha.dataset.id;
  const chave = 'minispotify-audio/' + id + '.mp3';

  // 1) baixa pro cache (o botao ⬇ da linha)
  const botao = linha.querySelector('[data-acao="offline"]');
  if (botao) botao.click();
  await new Promise(r => setTimeout(r, 6000));

  // 1a) o BOTAO sozinho ja gravou?
  const c0 = await caches.open('minispotify-audio-v1');
  const viaBotao = !!(await c0.match(chave));

  // 1b) refaz na mao pra ver o erro exato
  const manual = await (async () => {
    try {
      const rel = 'https://github.com/faccod/minispotify/releases/download/v1/' + id + '.mp3';
      const resp = await fetch(rel, { mode: 'no-cors' });
      const c = await caches.open('minispotify-audio-v1');
      await c.put(chave, resp);
      return { ok: true, tipo: resp.type, status: resp.status };
    } catch (e) {
      return { ok: false, erro: String(e && e.message || e) };
    }
  })();

  // 2) o cache tem a entrada?
  const cache = await caches.open('minispotify-audio-v1');
  const hit = await cache.match(chave);
  const info = { viaBotao: viaBotao, manual: manual, temEntrada: !!hit, tipo: hit ? hit.type : null, status: hit ? hit.status : null };

  // 3) o <audio> tocando direto pela URL do service worker
  const p = document.getElementById('player');
  p.src = chave;
  await new Promise(r => setTimeout(r, 5000));
  info.src = p.src;
  info.readyState = p.readyState;
  info.dur = p.duration;
  info.erro = p.error ? p.error.code : null;
  info.tocando = !p.paused;
  info.currentTime = p.currentTime;
  return info;`);
console.log(JSON.stringify(r, null, 1));
chrome.kill();
