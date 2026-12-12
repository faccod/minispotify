/* Teste do RESET do "ja escutei" (12/12/2026).
 *
 *   node scripts/teste_reset.mjs [https://faccod.github.io/minispotify/]
 *
 * O dono: *"comecar como nao tivesse ouvido nada e os velhos fora"*.
 * 1) com marca antiga (e sem o carimbo de versao) -> zera TUDO uma vez
 * 2) marca de episodio que nao existe mais no app -> podada
 * 3) marca de um episodio do lote -> CONTINUA (o app nao zera a cada carga)
 */
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const PORTA = 9234;

const ok = (m) => console.log('  [OK] ' + m);
const fail = (m) => { console.log('  [FALHOU] ' + m); process.exitCode = 1; };

async function esperarApp(cdp) {
  await cdp.avaliar(`
    for (let i = 0; i < 40; i++) {
      if (document.querySelectorAll('.linha').length > 0) return 1;
      await new Promise(r => setTimeout(r, 250));
    }
    return -1;`);
}

async function recarregar(cdp) {
  try {
    await cdp.avaliar(`location.reload(); return 'recarregando';`);
  } catch (e) {
    // o reload destroi o contexto: erro esperado aqui
  }
  await sleep(2500);
  await esperarApp(cdp);
}

async function main() {
  const { cdp, chrome } = await abrirChrome(URL_APP, PORTA);
  try {
    await esperarApp(cdp);

    // 1) simula o aparelho dele: 2 marcas do lote + 1 marca de um episode VELHO
    //    (sem o carimbo de versao = aparelho que ja tinha o app antigo)
    await cdp.avaliar(`
      localStorage.removeItem('ms.estudo.ver');
      localStorage.setItem('ms.estudo', JSON.stringify({
        vistos: { 'vgLk0WmKeIE': '2026-12-10', 'KoVE4c--tnU': '2026-12-10', 'GnO0d6vlE_U': '2026-12-01' },
        filtro: 'todos'
      }));
      return 1;`);
    await recarregar(cdp);

    await cdp.avaliar(`
      document.querySelector('#nav [data-view="trilhas"]').click();
      await new Promise(r => setTimeout(r, 1200));
      return 1;`);

    const depois = await cdp.avaliar(`
      const d = JSON.parse(localStorage.getItem('ms.estudo') || '{}');
      return {
        vistos: Object.keys(d.vistos || {}),
        versao: localStorage.getItem('ms.estudo.ver'),
        progresso: (document.getElementById('loteProgresso') || {}).textContent || '',
        temSecao: document.querySelectorAll('#loteTemas .lote-ouvidos').length,
        itens: document.querySelectorAll('#loteTemas .lote-item').length,
      };`);
    console.log('  -> ' + JSON.stringify(depois));
    if (depois.vistos.length === 0) ok('zerou os marcadores antigos (0 de 12)');
    else fail('ainda tem marca: ' + JSON.stringify(depois.vistos));
    if (depois.versao) ok('carimbo de versao gravado: ' + depois.versao);
    else fail('sem carimbo de versao');
    if (/0 de 12/.test(depois.progresso)) ok('progresso zerado: ' + depois.progresso);
    else fail('progresso: ' + depois.progresso);
    if (!depois.temSecao) ok('secao "Ja escutei" nao aparece (nada ouvido)');
    else fail('secao "Ja escutei" aparecendo');
    if (depois.itens === 12) ok('12 itens na lista');
    else fail('itens: ' + depois.itens);

    // 2) marca 1 do lote e recarrega: tem que CONTINUAR marcado (nao zera sempre)
    await cdp.avaliar(`
      const d = JSON.parse(localStorage.getItem('ms.estudo') || '{}');
      d.vistos = { vgLk0WmKeIE: '2026-12-12' };
      localStorage.setItem('ms.estudo', JSON.stringify(d));
      return 1;`);
    await recarregar(cdp);
    await cdp.avaliar(`
      document.querySelector('#nav [data-view="trilhas"]').click();
      await new Promise(r => setTimeout(r, 1200));
      return 1;`);

    const depois2 = await cdp.avaliar(`
      const d = JSON.parse(localStorage.getItem('ms.estudo') || '{}');
      return {
        vistos: Object.keys(d.vistos || {}),
        progresso: (document.getElementById('loteProgresso') || {}).textContent || '',
        naSecao: document.querySelectorAll('#loteTemas .lote-ouvidos .lote-item').length,
      };`);
    console.log('  -> ' + JSON.stringify(depois2));
    if (depois2.vistos.length === 1 && depois2.vistos[0] === 'vgLk0WmKeIE')
      ok('marca do lote CONTINUA depois de recarregar (nao zera toda vez)');
    else fail('marcas depois: ' + JSON.stringify(depois2.vistos));
    if (/1 de 12/.test(depois2.progresso)) ok('progresso: ' + depois2.progresso);
    else fail('progresso: ' + depois2.progresso);
    if (depois2.naSecao === 1) ok('o ouvido esta na secao "Ja escutei"');
    else fail('itens na secao: ' + depois2.naSecao);

    // 3) com o carimbo JA gravado: marca de episodio VELHO (que saiu do app)
    //    tem que ser podada, e a marca do lote continua
    await cdp.avaliar(`
      const d = JSON.parse(localStorage.getItem('ms.estudo') || '{}');
      d.vistos = { 'vgLk0WmKeIE': '2026-12-12', 'GnO0d6vlE_U': '2026-12-01', 'L9hyfmOG4RE': '2026-11-30' };
      localStorage.setItem('ms.estudo', JSON.stringify(d));
      return 1;`);
    await recarregar(cdp);
    const depois3 = await cdp.avaliar(`
      const d = JSON.parse(localStorage.getItem('ms.estudo') || '{}');
      return { vistos: Object.keys(d.vistos || {}) };`);
    console.log('  -> ' + JSON.stringify(depois3));
    if (depois3.vistos.length === 1 && depois3.vistos[0] === 'vgLk0WmKeIE')
      ok('podou os velhos (so ficou a marca do lote)');
    else fail('marcas depois da poda: ' + JSON.stringify(depois3.vistos));

    // 4) o FOCO DE HOJE apontando pra um episodio VELHO (que saiu do app):
    //    a poda tem que tirar e o card mostrar um episodio que existe no app
    await cdp.avaliar(`
      const f = JSON.parse(localStorage.getItem('ms.foco') || '{}');
      f.dias = f.dias || {};
      const d = new Date();
      const hj = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
      f.dias[hj] = { id: 'vH5bKn0aVFs', assunto: 'Tributario', concluido: false };
      localStorage.setItem('ms.foco', JSON.stringify(f));
      return 1;`);
    await recarregar(cdp);
    await cdp.avaliar(`
      document.querySelector('#nav [data-view="trilhas"]').click();
      await new Promise(r => setTimeout(r, 1200));
      return 1;`);
    const depois4 = await cdp.avaliar(`
      const titulo = (document.getElementById('focoTitulo') || {}).textContent || '';
      const man = await (await fetch('dados/playlist.json', { cache: 'no-cache' })).json();
      const titulos = man.faixas.map(f => f.titulo);
      const f = JSON.parse(localStorage.getItem('ms.foco') || '{}');
      const d = new Date();
      const hj = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
      return { titulo: titulo, noApp: titulos.indexOf(titulo) >= 0, total: man.faixas.length,
               diaVelho: !!(f.dias && f.dias[hj] && f.dias[hj].id === 'vH5bKn0aVFs') };`);
    console.log('  -> ' + JSON.stringify(depois4));
    if (depois4.noApp) ok('foco de hoje mostra um episodio que EXISTE no app: ' + depois4.titulo.slice(0, 40));
    else fail('foco de hoje aponta pra episodio que nao esta no app: ' + depois4.titulo);
    if (!depois4.diaVelho) ok('podou o dia do foco que apontava pro episodio velho');
    else fail('o dia velho do foco continua');

    // 5) o service worker tem que buscar o app SEM cache HTTP (o Pages manda
    //    max-age=600 e o celular ficava 10 min com a lista antiga)
    const sw = await cdp.avaliar(`
      const t = await (await fetch('sw.js', { cache: 'no-cache' })).text();
      return { noCache: t.indexOf("cache: 'no-cache'") >= 0, versao: (t.match(/minispotify-v\\d/) || [''])[0] };`);
    console.log('  -> ' + JSON.stringify(sw));
    if (sw.noCache) ok('service worker busca o app sem cache HTTP (nada de lista velha)');
    else fail('service worker ainda usa o cache HTTP');
    if (sw.versao === 'minispotify-v3') ok('cache do app renewed: ' + sw.versao);
    else fail('versao do cache: ' + sw.versao);
  } finally {
    chrome.kill();
  }
}

main().catch((e) => { console.error('FALHOU: ' + e.message); process.exit(1); });
