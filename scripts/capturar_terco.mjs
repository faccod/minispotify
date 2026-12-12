/* Captura a view do TERCO (desktop e celular) pra conferir o visual. */
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const ARQ_DESKTOP = process.argv[3] || join(tmpdir(), 'terco_desktop.png');
const ARQ_CELULAR = process.argv[4] || join(tmpdir(), 'terco_celular.png');

async function preparar(cdp, mobile, rolar) {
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
    document.querySelector('#nav [data-view="terco"]').click();
    await new Promise(r => setTimeout(r, 1200));
    if (${rolar ? 'true' : 'false'}) {
      const el = document.getElementById('terco');
      if (el) el.scrollIntoView();
      await new Promise(r => setTimeout(r, 400));
      window.scrollBy(0, ${rolar});
      await new Promise(r => setTimeout(r, 400));
    }
    return 1;`);
  await sleep(1200);
}

async function main() {
  {
    const { cdp, chrome } = await abrirChrome(URL_APP, 9229);
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
      await preparar(cdp, false, 0);
      const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(ARQ_DESKTOP, Buffer.from(r.data, 'base64'));
      console.log('desktop -> ' + ARQ_DESKTOP);
    } finally { try { chrome.kill(); } catch (e) { /* ok */ } }
  }
  {
    const { cdp, chrome } = await abrirChrome(URL_APP, 9230);
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await preparar(cdp, true, 240);
      const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(ARQ_CELULAR, Buffer.from(r.data, 'base64'));
      console.log('celular -> ' + ARQ_CELULAR);
    } finally { try { chrome.kill(); } catch (e) { /* ok */ } }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
