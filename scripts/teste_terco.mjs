/* Teste do "Terço do dia" (misterio do dia, 5 dezenas, relogio, sequencia).
 *
 *   node scripts/teste_terco.mjs [https://faccod.github.io/minispotify/]
 */
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const PORTA = 9224;

const ok = (m) => console.log('  [OK] ' + m);
const fail = (m) => { console.log('  [FALHOU] ' + m); process.exitCode = 1; };

async function main() {
  const { cdp, chrome } = await abrirChrome(URL_APP, PORTA);
  try {
    await cdp.avaliar(`
      for (let i = 0; i < 40; i++) {
        if (document.getElementById('terco')) return 1;
        await new Promise(r => setTimeout(r, 250));
      }
      return -1;`);

    const abriu = await cdp.avaliar(`
      const b = document.querySelector('#nav [data-view="terco"]');
      if (!b) return { erro: 'botao de menu ausente' };
      b.click();
      await new Promise(r => setTimeout(r, 900));
      const card = document.getElementById('terco');
      return {
        erro: null,
        visivel: !!card && !card.hidden,
        misterio: document.getElementById('tercoMisterio').textContent,
        tema: document.getElementById('tercoTema').textContent,
        relogio: document.getElementById('tercoRelogio').textContent,
        dezenas: document.querySelectorAll('#tercoDezenas .dez').length,
        chips: document.querySelectorAll('#tercoMisterios .mchip').length,
        chipHoje: document.querySelectorAll('#tercoMisterios .mchip.hoje').length,
        chipSel: document.querySelectorAll('#tercoMisterios .mchip.sel').length,
        oracoes: document.querySelectorAll('#tercoOracoes details').length,
        streak: document.getElementById('tercoStreak').textContent,
        toolbarOculto: document.getElementById('toolbar').hidden,
      };`);
    console.log('  -> ' + JSON.stringify(abriu));
    if (abriu.erro) fail(abriu.erro);
    if (abriu.visivel) ok('card do terco aparece'); else fail('card nao apareceu');
    if (/Mistérios/i.test(abriu.misterio)) ok('misterio do dia: ' + abriu.misterio); else fail('misterio: ' + abriu.misterio);
    if (abriu.tema && abriu.tema !== '—') ok('tema: ' + abriu.tema); else fail('tema vazio');
    if (abriu.dezenas === 5) ok('5 dezenas do conjunto do dia'); else fail('dezenas: ' + abriu.dezenas);
    if (abriu.chips === 4) ok('4 conjuntos na pilula (Gozosos/Dolorosos/Luminosos/Gloriosos)'); else fail('pilulas: ' + abriu.chips);
    if (abriu.chipHoje === 1) ok('conjunto do dia marcado'); else fail('marcados: ' + abriu.chipHoje);
    if (abriu.chipSel === 1) ok('um conjunto selecionado'); else fail('selecionados: ' + abriu.chipSel);
    if (abriu.oracoes >= 4) ok(abriu.oracoes + ' oracoes para ler'); else fail('oracoes: ' + abriu.oracoes);
    // o relogio acompanha o AUDIO do conjunto escolhido (o arquivo completo do
    // canal dura 21-24 min — o Spotify corta). Antes era um fixo de 22:00.
    const mm2 = /^(\d+):(\d\d)$/.exec(abriu.relogio);
    const seg = mm2 ? (+mm2[1]) * 60 + (+mm2[2]) : 0;
    if (seg >= 19 * 60 && seg <= 25 * 60) ok('relogio comeca no tempo do audio: ' + abriu.relogio);
    else fail('relogio: ' + abriu.relogio);
    if (abriu.toolbarOculto) ok('toolbar de musicas escondida na view do terco'); else fail('toolbar nao escondeu');

    // marca a 1a dezena
    const marcada = await cdp.avaliar(`
      document.querySelector('#tercoDezenas .dez').click();
      await new Promise(r => setTimeout(r, 400));
      const f = JSON.parse(localStorage.getItem('ms.terco') || '{}');
      const v = (f.feitas && Object.values(f.feitas)[0]) || [];
      const salvas = Array.isArray(v)
        ? v.length
        : Object.values(v || {}).reduce((a, x) => a + (x ? x.length : 0), 0);
      return {
        feita: !!document.querySelector('#tercoDezenas .dez.feita'),
        salvas: salvas,
      };`);
    console.log('  -> ' + JSON.stringify(marcada));
    if (marcada.feita && (marcada.salvas || 0) === 1) ok('dezena marcada e guardada no aparelho'); else fail('dezena nao marcou: ' + JSON.stringify(marcada));

    // comeca o cronometro
    const comecou = await cdp.avaliar(`
      document.getElementById('btnTercoComecar').click();
      await new Promise(r => setTimeout(r, 2200));
      const f = JSON.parse(localStorage.getItem('ms.terco') || '{}');
      return { relogio: document.getElementById('tercoRelogio').textContent, timer: f.timer };`);
    console.log('  -> ' + JSON.stringify(comecou));
    if (comecou.timer && comecou.timer.alvo) ok('cronometro rodando (guardado no aparelho)'); else fail('cronometro nao ligou');
    if (comecou.relogio !== abriu.relogio) ok('relogio contando: ' + comecou.relogio); else fail('relogio parado');

    // conclui o dia
    const concluiu = await cdp.avaliar(`
      document.getElementById('btnTercoFeito').click();
      await new Promise(r => setTimeout(r, 500));
      const f = JSON.parse(localStorage.getItem('ms.terco') || '{}');
      return {
        sequencia: f.sequencia, hoje: Object.keys(f.dias || {}),
        botao: document.getElementById('btnTercoFeito').textContent,
        streak: document.getElementById('tercoStreak').textContent,
      };`);
    console.log('  -> ' + JSON.stringify(concluiu));
    if (concluiu.sequencia >= 1) ok('sequencia em ' + concluiu.sequencia + ' dia(s)'); else fail('sequencia nao subiu');
    if (concluiu.hoje.length === 1) ok('dia de hoje registrado'); else fail('dia nao registrado');
    if (/Feito hoje/i.test(concluiu.botao)) ok('botao mostra "Feito hoje"'); else fail('botao: ' + concluiu.botao);
    if (/\d/.test(concluiu.streak)) ok('selo de sequencia: ' + concluiu.streak); else fail('selo vazio');
  } finally {
    chrome.kill();
  }
}

main().catch((e) => { console.error('FALHOU: ' + e.message); process.exit(1); });
