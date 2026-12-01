/* Captura a view de ESTUDO (desktop e celular) — pra conferir o visual.
 *
 *   node scripts/capturar_estudo.mjs [url] [arquivo-desktop.png] [arquivo-celular.png]
 *
 * As imagens saem em %TEMP% por padrao (nao vao pro repo).
 */
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'http://127.0.0.1:8787/';
const ARQ_DESKTOP = process.argv[3] || join(tmpdir(), 'estudo_desktop.png');
const ARQ_CELULAR = process.argv[4] || join(tmpdir(), 'estudo_celular.png');

async function preparar(cdp, mobile) {
  await cdp.avaliar(`
    for (let i = 0; i < 40; i++) {
      if (document.querySelectorAll('.linha').length > 0) return 1;
      await new Promise(r => setTimeout(r, 250));
    }
    return -1;`);
  await cdp.avaliar(`
    if (${mobile ? 'true' : 'false'}) {
      const m = document.getElementById('btnMenu');
      if (m) m.click();
      await new Promise(r => setTimeout(r, 400));
    }
    document.querySelector('#nav [data-view="trilhas"]').click();
    await new Promise(r => setTimeout(r, 1200));
    // marca 3 episodios como ja ouvidos pra ver o estado do marcador
    const btns = [...document.querySelectorAll('.linha.estudo .l-acao.ouv')].slice(0, 3);
    btns.forEach(b => b.click());
    await new Promise(r => setTimeout(r, 700));
    return 1;`);
  await sleep(1200);
}

async function main() {
  {
    const { cdp, chrome } = await abrirChrome(URL_APP, 9227);
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1280, height: 900, deviceScaleFactor: 1, mobile: false,
      });
      await preparar(cdp, false);
      await cdp.avaliar(`
        const el = document.getElementById('lista');
        if (el) el.scrollIntoView();
        await new Promise(r => setTimeout(r, 500));
        return 1;`);
      await sleep(800);
      const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(ARQ_DESKTOP, Buffer.from(r.data, 'base64'));
      console.log('desktop -> ' + ARQ_DESKTOP);
    } finally { try { chrome.kill(); } catch (e) { /* ok */ } }
  }
  {
    const { cdp, chrome } = await abrirChrome(URL_APP, 9228);
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
      });
      await preparar(cdp, true);
      await cdp.avaliar(`
        const el = document.getElementById('lista');
        if (el) el.scrollIntoView();
        await new Promise(r => setTimeout(r, 500));
        window.scrollBy(0, 300);
        await new Promise(r => setTimeout(r, 400));
        return 1;`);
      await sleep(800);
      const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(ARQ_CELULAR, Buffer.from(r.data, 'base64'));
      console.log('celular -> ' + ARQ_CELULAR);
    } finally { try { chrome.kill(); } catch (e) { /* ok */ } }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
