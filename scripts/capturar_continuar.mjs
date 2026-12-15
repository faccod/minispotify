/* Captura a tela nova do ESTUDO: o card "CONTINUAR" + a lista da semana +
 * a linha da sequencia (desktop e celular).
 *
 *   node scripts/capturar_continuar.mjs [url] [desktop.png] [celular.png]
 *
 * Para o card "Continuar" aparecer, o script injeta uma posicao salva
 * (localStorage 'ms.pos') e recarrega — e o mesmo estado que o app cria
 * quando ele para no meio de um episodio.
 */
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const ARQ_DESKTOP = process.argv[3] || join(tmpdir(), 'continuar_desktop.png');
const ARQ_CELULAR = process.argv[4] || join(tmpdir(), 'continuar_celular.png');

async function preparar(cdp, mobile) {
  // ⚠️ a lista da semana so e renderizada na view "Estudo" -> tem que clicar
  // no menu ANTES de esperar os itens. E o menu so existe depois do DOM.
  const id = await cdp.avaliar(`
    for (let i = 0; i < 80; i++) {
      const b = document.querySelector('#nav [data-view="trilhas"]');
      if (b) {
        b.click();
        break;
      }
      await new Promise(r => setTimeout(r, 250));
    }
    for (let i = 0; i < 80; i++) {
      const it = document.querySelector('#loteTemas .lote-item');
      if (it) return it.getAttribute('data-lote-id');
      await new Promise(r => setTimeout(r, 250));
    }
    return '';`);
  if (!id) throw new Error('a lista da semana nao renderizou (nenhum item)');

  // injeta um ponto salvo nesse episodio e recarrega
  await cdp.avaliar(`
    const p = {};
    p['${id}'] = { s: 1970, d: Date.now() };
    localStorage.setItem('ms.pos', JSON.stringify(p));
    return 1;`);
  await cdp.send('Page.reload', { ignoreCache: true });
  await sleep(7000);

  await cdp.avaliar(`
    // no celular o item de menu so existe com a gaveta ABERTA (e navegar
    // fecha a gaveta sozinha) — por isso a ordem: abre -> clica -> fecha
    if (${mobile ? 'true' : 'false'}) {
      const m = document.getElementById('btnMenu');
      if (m) m.click();
      await new Promise(r => setTimeout(r, 500));
    }
    for (let i = 0; i < 80; i++) {
      const b = document.querySelector('#nav [data-view="trilhas"]');
      if (b) { b.click(); break; }
      await new Promise(r => setTimeout(r, 250));
    }
    await new Promise(r => setTimeout(r, 1800));
    const c = document.getElementById('continuar');
    if (c && !c.hidden) c.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
    await new Promise(r => setTimeout(r, 600));
    return 1;`);
  await sleep(1000);
}

async function main() {
  {
    const { cdp, chrome } = await abrirChrome(URL_APP, 9237);
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1280, height: 900, deviceScaleFactor: 1, mobile: false,
      });
      await preparar(cdp, false);
      const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(ARQ_DESKTOP, Buffer.from(r.data, 'base64'));
      console.log('desktop -> ' + ARQ_DESKTOP);
    } finally { try { chrome.kill(); } catch (e) { /* ok */ } }
  }
  {
    const { cdp, chrome } = await abrirChrome(URL_APP, 9238);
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
