/* Teste do "Terço do dia" (misterio do dia, 5 dezenas, relogio, sequencia).
 *
 *   node scripts/teste_terco.mjs [https://faccod.github.io/minispotify/]
 *
 * Desde 12/12/2026 o audio do terco vem do canal do YOUTUBE (Comunidade
 * Missionaria Emanuel) — um video por misterio, ~16,4 min. Antes eram os
 * episodios do Spotify (~21 min).
 */
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const PORTA = 9224;

const ok = (m) => console.log('  [OK] ' + m);
const fail = (m) => { console.log('  [FALHOU] ' + m); process.exitCode = 1; };

async function main() {
  const { cdp, chrome } = await abrirChrome(URL_APP, PORTA);
  try {
    // ⚠️ espera a BIBLIOTECA carregar (o #terco existe no HTML desde o inicio —
    // esperar por ele nao garante que o app ja ligou os botoes do menu, e o
    // clique no nav vinha antes -> "card nao apareceu")
    await cdp.avaliar(`
      for (let i = 0; i < 60; i++) {
        if (document.querySelectorAll('.linha').length > 0) return 1;
        await new Promise(r => setTimeout(r, 250));
      }
      return -1;`);

    const abriu = await cdp.avaliar(`
      const b = document.querySelector('#nav [data-view="terco"]');
      if (!b) return { erro: 'botao de menu ausente' };
      b.click();
      await new Promise(r => setTimeout(r, 900));
      // espera o manifesto chegar: o relogio do terco so fecha quando a duracao
      // real do audio entra no manifesto (ate la fica o 22:00 de reserva)
      for (let i = 0; i < 30; i++) {
        const rel = document.getElementById('tercoRelogio').textContent;
        if (rel && rel !== '22:00') break;
        await new Promise(r => setTimeout(r, 200));
      }
      const card = document.getElementById('terco');
      const chipHoje = document.querySelector('#tercoMisterios .mchip.hoje');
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
        legenda: !!document.querySelector('#tercoMisterios .mchip-legenda'),
        okNoSel: !!document.querySelector('#tercoMisterios .mchip.sel .mchip-ok'),
        nomeHoje: chipHoje ? chipHoje.textContent.replace('hoje', '').trim() : '',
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
    if (abriu.okNoSel) ok('a pílula escolhida tem o ✔ (diz o que vai tocar)'); else fail('sem ✔ na pílula escolhida');
    if (abriu.legenda) ok('legenda explica verde = o que toca, dourado = o do dia'); else fail('legenda ausente');
    if (abriu.oracoes >= 4) ok(abriu.oracoes + ' oracoes para ler'); else fail('oracoes: ' + abriu.oracoes);

    // o misterio do dia tem que ser o da tradicao (Vaticano): dom=Gloriosos,
    // seg=Gozosos, ter=Dolorosos, qua=Gloriosos, qui=Luminosos, sex=Dolorosos,
    // sab=Gozosos. E o titulo do audio tem que casar com o nome do misterio.
    const tradicao = await cdp.avaliar(`
      const HOJE = ['Gloriosos','Gozosos','Dolorosos','Gloriosos','Luminosos','Dolorosos','Gozosos'];
      const esperado = HOJE[new Date().getDay()];
      const chipHoje = document.querySelector('#tercoMisterios .mchip.hoje');
      const IDS = {Gozosos:'y0nohEWE7PI', Dolorosos:'etp-5E9f0lk', Luminosos:'kmHzPZihdvY', Gloriosos:'kcsu2e-0j2I'};
      const limpo = (el) => el ? el.textContent.replace(/\u2713/g,'').replace('hoje','').trim() : '';
      return {
        esperado: esperado,
        marcado: limpo(chipHoje),
        id: IDS[esperado],
      };`);
    console.log('  -> ' + JSON.stringify(tradicao));
    if (tradicao.marcado === tradicao.esperado) ok('mistério do dia certo: ' + tradicao.esperado);
    else fail('dia errado: marquou ' + tradicao.marcado + ', era ' + tradicao.esperado);

    // o relogio acompanha o AUDIO do conjunto escolhido (o canal, ~16,4 min)
    const mm2 = /^(\d+):(\d\d)$/.exec(abriu.relogio);
    const seg = mm2 ? (+mm2[1]) * 60 + (+mm2[2]) : 0;
    if (seg >= 15 * 60 && seg <= 18 * 60) ok('relogio comeca no tempo do audio: ' + abriu.relogio);
    else fail('relogio: ' + abriu.relogio);
    if (abriu.toolbarOculto) ok('toolbar de musicas escondida na view do terco'); else fail('toolbar nao escondeu');

    // escolher OUTRO misterio tem que ficar claro: ✔ na pílula + aviso no texto
    const outro = await cdp.avaliar(`
      const chips = Array.from(document.querySelectorAll('#tercoMisterios .mchip'));
      const hoje = document.querySelector('#tercoMisterios .mchip.hoje');
      const outro = chips.find(c => c !== hoje);
      const limpo = (el) => el ? el.textContent.replace(/\u2713/g,'').replace('hoje','').trim() : '';
      const nome = limpo(outro);
      outro.click();
      await new Promise(r => setTimeout(r, 500));
      const sel = document.querySelector('#tercoMisterios .mchip.sel');
      return {
        nome: nome,
        selecionado: limpo(sel),
        ok: !!document.querySelector('#tercoMisterios .mchip.sel .mchip-ok'),
        tema: document.getElementById('tercoTema').textContent,
        titulo: document.getElementById('tercoMisterio').textContent,
        aviso: /não é o de hoje/i.test(document.getElementById('tercoTema').textContent),
      };`);
    console.log('  -> ' + JSON.stringify(outro));
    if (outro.selecionado === outro.nome) ok('ao escolher, a pílula escolhida marca (verde + ✔)');
    else fail('selecao: ' + outro.selecionado + ' != ' + outro.nome);
    if (outro.aviso) ok('avisa que não é o de hoje: "' + outro.tema + '"'); else fail('sem aviso: ' + outro.tema);
    if (outro.titulo.indexOf(outro.nome) >= 0) ok('título mostra o escolhido: ' + outro.titulo); else fail('titulo: ' + outro.titulo);

    // o botao "Ouvir" tem que tocar o audio do escolhido (id do YouTube)
    const IDS2 = {Gozosos:'y0nohEWE7PI', Dolorosos:'etp-5E9f0lk', Luminosos:'kmHzPZihdvY', Gloriosos:'kcsu2e-0j2I'};
    const tocando = await cdp.avaliar(`
      const b = document.getElementById('btnTercoComecar');
      const rotulo = b.textContent;
      b.click();
      await new Promise(r => setTimeout(r, 2500));
      const a = document.querySelector('audio') || (window.__audio || null);
      return {
        rotulo: rotulo,
        src: a ? (a.currentSrc || a.src || '') : '(sem elemento audio)',
        relogio: document.getElementById('tercoRelogio').textContent,
      };`);
    console.log('  -> ' + JSON.stringify(tocando));
    if (/Ouvir/i.test(tocando.rotulo)) ok('botão diz o que vai tocar: ' + tocando.rotulo.trim());
    else fail('rotulo: ' + tocando.rotulo);
    const idEsperado = IDS2[outro.nome];
    if (idEsperado && tocando.src.indexOf(idEsperado) >= 0) ok('tocando o audio certo (' + idEsperado + ')');
    else fail('audio: ' + tocando.src + ' (esperava ' + idEsperado + ')');
    if (tocando.relogio !== abriu.relogio) ok('relogio contando: ' + tocando.relogio); else fail('relogio parado');

    // volta para o do dia (nao deixa escolha salva no aparelho)
    await cdp.avaliar(`
      const hoje = document.querySelector('#tercoMisterios .mchip.hoje');
      if (hoje) hoje.click();
      await new Promise(r => setTimeout(r, 400));
      return 1;`);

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
