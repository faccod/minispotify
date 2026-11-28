/* Helper de teste: Chrome headless + DevTools Protocol.
 *
 * Compartilhado pelos testes E2E do Mini Spotify (sem Selenium, sem driver).
 *   import { abrirChrome, sleep } from './cdp.mjs';
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function acharChrome() {
  const cands = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const c of cands) if (existsSync(c)) return c;
  throw new Error('Chrome/Edge nao encontrado');
}

export class CDP {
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
        ultimo = e;
        if (!String(e.message).includes('Execution context was destroyed')) throw e;
        await sleep(1200);
      }
    }
    throw ultimo;
  }
}

/** Sobe o Chrome headless apontando pra URL e devolve { cdp, chrome }. */
export async function abrirChrome(urlApp, porta = 9222) {
  const exe = acharChrome();
  const perfil = mkdtempSync(join(tmpdir(), 'ms_e2e_'));
  const chrome = spawn(exe, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${perfil}`, `--remote-debugging-port=${porta}`,
    '--autoplay-policy=no-user-gesture-required', '--mute-audio',
    urlApp,
  ], { stdio: 'ignore' });

  for (let i = 0; i < 40; i++) {
    await sleep(500);
    try {
      const lista = await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json();
      const origem = new URL(urlApp).origin;
      let alvo = lista.find((t) => t.type === 'page' && t.url.startsWith(origem));
      if (!alvo) alvo = lista.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
      if (alvo) {
        const cdp = await CDP.conectar(alvo.webSocketDebuggerUrl);
        return { cdp, chrome };
      }
    } catch { /* ainda subindo */ }
  }
  chrome.kill();
  throw new Error('nao consegui falar com o Chrome');
}
