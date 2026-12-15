/* Teste da tela de ESTUDO (15/12/2026) — a tela nova, sem o "FOCO DE HOJE".
 *
 *   node scripts/teste_trilhas.mjs [https://faccod.github.io/minispotify/]
 *
 * O que mudou em 15/12/2026 (decisao do dono):
 *   - o card "FOCO DE HOJE" (sugestao do episodio + cronometro de 40 min) SAIU
 *   - a sequencia FICOU (so o contador + o botao "Conclui")
 *   - a lista grande foi pro menu, como "Acervo"
 *   - entrou o card "Continuar" (ver teste_continuar.mjs)
 *
 * Confere:
 *   - a view Estudo abre com o card da LISTA DA SEMANA + a linha da sequencia
 *   - nao sobrou rastro do "Foco de hoje" (nem relogio, nem "40 min")
 *   - a view Acervo mostra a lista completa com os 3 filtros
 *   - "Conclui" marca o dia, sobe a sequencia e o botao vira "Feito hoje"
 */
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const PORTA = 9223;

const ok = (m) => console.log('  [OK] ' + m);
const fail = (m) => { console.log('  [FALHOU] ' + m); process.exitCode = 1; };

async function main() {
  const { cdp, chrome } = await abrirChrome(URL_APP, PORTA);
  try {
    // espera a biblioteca carregar (o #lote existe no HTML desde o inicio —
    // esperar por ele nao garante que o app ja ligou os botoes)
    await cdp.avaliar(`
      for (let i = 0; i < 60; i++) {
        if (document.querySelectorAll('.linha').length > 0) return 1;
        await new Promise(r => setTimeout(r, 250));
      }
      return -1;`);

    // 1) abre a view de ESTUDO
    const abriu = await cdp.avaliar(`
      const b = document.querySelector('#nav [data-view="trilhas"]');
      if (!b) return { erro: 'botao de menu ausente' };
      b.click();
      await new Promise(r => setTimeout(r, 900));
      const card = document.getElementById('foco');
      const txt = document.body.innerText;
      return {
        erro: null,
        cardVisivel: !!card && !card.hidden,
        titulo: document.getElementById('heroTitulo').textContent,
        sub: document.getElementById('heroSub').textContent,
        tagSeq: (document.querySelector('#foco .foco-tag') || {}).textContent || '',
        streak: document.getElementById('focoStreak').textContent,
        botao: document.getElementById('btnFocoFeito').textContent,
        loteVisivel: !document.getElementById('lote').hidden,
        itensLote: document.querySelectorAll('#loteTemas .lote-item').length,
        linhas: document.querySelectorAll('#lista .linha').length,
        temFocoHoje: /FOCO DE HOJE/i.test(txt),
        tem40min: /40 min/i.test(txt),
        temRelogio: !!document.getElementById('focoRelogio'),
        temBotaoComecar: !!document.getElementById('btnFocoComecar'),
      };`);
    console.log('  -> ' + JSON.stringify(abriu));
    if (abriu.erro) fail(abriu.erro);
    if (abriu.loteVisivel) ok('card "lista da semana" na tela de Estudo'); else fail('card da semana nao apareceu');
    if (abriu.itensLote > 0) ok(`${abriu.itensLote} itens no card da semana`); else fail('card da semana vazio');
    if (abriu.cardVisivel) ok('a linha da sequencia aparece'); else fail('a sequencia nao apareceu');
    if (/SEQU/i.test(abriu.tagSeq)) ok('rotulo da sequencia: ' + abriu.tagSeq); else fail('tag: ' + abriu.tagSeq);
    if (/Estudo/i.test(abriu.titulo)) ok('hero com o titulo certo: ' + abriu.titulo); else fail('titulo do hero: ' + abriu.titulo);
    if (!/40 min/i.test(abriu.sub)) ok('o hero nao fala mais de 40 min/dia'); else fail('hero: ' + abriu.sub);
    if (!abriu.temFocoHoje) ok('o card "FOCO DE HOJE" saiu'); else fail('ainda tem FOCO DE HOJE');
    if (!abriu.tem40min) ok('o cronometro de 40 min saiu'); else fail('ainda fala de 40 min');
    if (!abriu.temRelogio) ok('o relogio do foco foi removido do HTML'); else fail('relogio ainda existe');
    if (!abriu.temBotaoComecar) ok('o botao "Comecar (40 min)" foi removido'); else fail('botao Comecar ainda existe');
    if (abriu.linhas === 0) ok('a lista grande saiu da tela de Estudo'); else fail('lista grande ainda visivel');

    // 2) a view ACERVO (a lista completa, no menu)
    const acervo = await cdp.avaliar(`
      document.querySelector('#nav [data-view="acervo"]').click();
      await new Promise(r => setTimeout(r, 900));
      return {
        linhas: document.querySelectorAll('#lista .linha').length,
        filtros: document.querySelectorAll('#lista .efil').length,
        hero: document.getElementById('heroTitulo').textContent,
        loteEscondido: document.getElementById('lote').hidden,
        seqEscondida: document.getElementById('foco').hidden,
      };`);
    console.log('  -> ' + JSON.stringify(acervo));
    if (acervo.linhas > 0) ok(`Acervo com ${acervo.linhas} linhas`); else fail('Acervo vazio');
    if (acervo.filtros === 3) ok('os 3 filtros no Acervo'); else fail('filtros: ' + acervo.filtros);
    if (/Acervo/i.test(acervo.hero)) ok('hero do Acervo: ' + acervo.hero); else fail('hero: ' + acervo.hero);
    if (acervo.loteEscondido && acervo.seqEscondida) ok('no Acervo nao tem card da semana nem sequencia');
    else fail('cards visiveis no Acervo');

    // 3) o filtro "Falta ouvir" funciona no Acervo
    const filtro = await cdp.avaliar(`
      const b = [...document.querySelectorAll('#lista .efil')].find(x => x.dataset.filtro === 'falta');
      if (!b) return { erro: 'filtro ausente' };
      b.click();
      await new Promise(r => setTimeout(r, 700));
      return { linhas: document.querySelectorAll('#lista .linha').length };`);
    console.log('  -> ' + JSON.stringify(filtro));
    if (filtro.erro) fail(filtro.erro);
    if (filtro.linhas > 0) ok('filtro "Falta ouvir" filtrou a lista (' + filtro.linhas + ' linhas)');
    else fail('filtro nao devolveu nada');

    // 4) a sequencia: "Conclui" marca o dia e sobe o contador
    await cdp.avaliar(`document.querySelector('#nav [data-view="trilhas"]').click(); return 1;`);
    await sleep(700);
    const concluiu = await cdp.avaliar(`
      document.getElementById('btnFocoFeito').click();
      await new Promise(r => setTimeout(r, 500));
      const f = JSON.parse(localStorage.getItem('ms.foco') || '{}');
      return {
        sequencia: f.sequencia,
        hoje: Object.keys(f.dias || {}),
        botao: document.getElementById('btnFocoFeito').textContent,
        streak: document.getElementById('focoStreak').textContent,
        timer: f.timer === undefined ? 'sem timer' : f.timer,
      };`);
    console.log('  -> ' + JSON.stringify(concluiu));
    if (concluiu.sequencia >= 1) ok(`sequencia em ${concluiu.sequencia} dia(s)`); else fail('sequencia nao subiu');
    if (concluiu.hoje.length === 1) ok('dia de hoje registrado'); else fail('dia nao registrado');
    if (/Feito hoje/i.test(concluiu.botao)) ok('botao mostra "Feito hoje"'); else fail('botao: ' + concluiu.botao);
    if (/\d/.test(concluiu.streak)) ok('selo de sequencia: ' + concluiu.streak); else fail('selo vazio');
    if (concluiu.timer === 'sem timer') ok('o estado do foco nao guarda mais cronometro'); else fail('timer: ' + JSON.stringify(concluiu.timer));
  } finally {
    chrome.kill();
  }
}

main().catch((e) => { console.error('FALHOU: ' + e.message); process.exit(1); });
