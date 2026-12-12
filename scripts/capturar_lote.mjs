/* Captura o card "LISTA DA SEMANA" (desktop e celular) — pra conferir o visual.
 *
 *   node scripts/capturar_lote.mjs [url] [arquivo-desktop.png] [arquivo-celular.png]
 */
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const ARQ_DESKTOP = process.argv[3] || join(tmpdir(), 'lote_desktop.png');
const ARQ_CELULAR = process.argv[4] || join(tmpdir(), 'lote_celular.png');
const ARQ_OUVIDOS = process.argv[5] || join(tmpdir(), 'lote_ouvidos.png');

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
    await new Promise(r => setTimeout(r, 1400));
    // marca 2 do lote como ja ouvidos: eles SAEM da lista e vao pra
    // secao "Ja escutei" (12/12/2026)
    const btns = [...document.querySelectorAll('#loteTemas .lote-item:not(.ouvido) [data-lote-ouvido]')].slice(0, 2);
    btns.forEach(b => b.click());
    await new Promise(r => setTimeout(r, 700));
    const el = document.getElementById('lote');
    if (el) el.scrollIntoView();
    await new Promise(r => setTimeout(r, 500));
    window.scrollBy(0, ${mobile ? '120' : '0'});
    await new Promise(r => setTimeout(r, 400));
    return 1;`);
  await sleep(1000);
}

// 2a foto: a secao "Ja escutei" (o que ja mudou de lugar)
async function focarOuvidos(cdp) {
  await cdp.avaliar(`
    const s = document.querySelector('#loteTemas .lote-ouvidos');
    if (s) s.scrollIntoView({block: 'center'});
    await new Promise(r => setTimeout(r, 500));
    return 1;`);
  await sleep(600);
}

async function main() {
  {
    const { cdp, chrome } = await abrirChrome(URL_APP, 9232);
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1280, height: 900, deviceScaleFactor: 1, mobile: false,
      });
      await preparar(cdp, false);
      const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(ARQ_DESKTOP, Buffer.from(r.data, 'base64'));
      console.log('desktop -> ' + ARQ_DESKTOP);
      await focarOuvidos(cdp);
      const r2 = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(ARQ_OUVIDOS, Buffer.from(r2.data, 'base64'));
      console.log('ouvidos -> ' + ARQ_OUVIDOS);
    } finally { try { chrome.kill(); } catch (e) { /* ok */ } }
  }
  {
    const { cdp, chrome } = await abrirChrome(URL_APP, 9233);
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
      });
      await preparar(cdp, true);
      const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(ARQ_CELULAR, Buffer.from(r.data, 'base64'));
      console.log('celular -> ' + ARQ_CELULAR);
    } finally { try { chrome.kill(); } catch (e) { /* ok */ } }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
