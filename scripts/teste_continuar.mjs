/* Teste do "CONTINUAR DE ONDE PAROU" (15/12/2026) + da tela nova de ESTUDO.
 *
 *   node scripts/teste_continuar.mjs [https://faccod.github.io/minispotify/]
 *
 * ⚠️ Precisa rodar contra o SITE PUBLICADO: o seek (currentTime) so funciona
 *    se o servidor responder 206 Partial Content. O servidor local do Python
 *    nao responde Range -> o teste passaria no local e falharia no iPhone.
 *    (Regra do projeto: o player so se prova no site.)
 */
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const PORTA = 9233;

const ok = (m) => console.log('  [OK] ' + m);
const fail = (m) => { console.log('  [FALHOU] ' + m); process.exitCode = 1; };

// o episodio mais curto do lote (12 min) — o teste nao demora
// (22/12: o lote ficou so com os 9 de hoje — este e um deles)
const EP = 'wUyEY3vmIhU';

async function main() {
  const { cdp, chrome } = await abrirChrome(URL_APP, PORTA);
  try {
    await cdp.avaliar(`
      // ⚠️ O app so fica clicavel DEPOIS do DOMContentLoaded (que liga os
      // listeners do menu) e DEPOIS que o manifesto carregou (que preenche a
      // lista). Clicar antes disso = o teste mede uma tela que nao existe
      // (22/12: 3 falhas por essa corrida — a tela ficou na biblioteca).
      for (let i = 0; i < 80; i++) {
        if (document.querySelectorAll('#lista .linha').length > 0) return 1;
        await new Promise(r => setTimeout(r, 250));
      }
      return -1;`);

    // ---------------------------------------------------------------- 1) A TELA DE ESTUDO
    const tela = await cdp.avaliar(`
      document.querySelector('#nav [data-view="trilhas"]').click();
      await new Promise(r => setTimeout(r, 1200));
      const txt = document.body.innerText;
      return {
        lote: !!document.getElementById('lote') && !document.getElementById('lote').hidden,
        tagLote: (document.querySelector('#lote .foco-tag') || {}).textContent || '',
        seq: !!document.getElementById('foco') && !document.getElementById('foco').hidden,
        tagSeq: (document.querySelector('#foco .foco-tag') || {}).textContent || '',
        streak: (document.getElementById('focoStreak') || {}).textContent || '',
        botao: (document.getElementById('btnFocoFeito') || {}).textContent || '',
        temFocoHoje: /FOCO DE HOJE/i.test(txt),
        tem40min: /40 min/i.test(txt),
        temRelogio: !!document.getElementById('focoRelogio'),
        linhasLista: document.querySelectorAll('#lista .linha').length,
        menu: Array.from(document.querySelectorAll('#nav .nav-item')).map(b => b.textContent.trim()),
      };`);
    console.log('  -> ' + JSON.stringify(tela));
    if (tela.lote) ok('card "lista da semana" na tela de Estudo'); else fail('card da semana ausente');
    if (/LISTA DA SEMANA/i.test(tela.tagLote)) ok('rotulo: ' + tela.tagLote); else fail('rotulo: ' + tela.tagLote);
    if (tela.seq) ok('a sequencia aparece'); else fail('a sequencia nao apareceu');
    if (/SEQU/i.test(tela.tagSeq)) ok('rotulo da sequencia: ' + tela.tagSeq); else fail('tag: ' + tela.tagSeq);
    if (!tela.temFocoHoje) ok('o card "FOCO DE HOJE" saiu'); else fail('ainda tem FOCO DE HOJE');
    if (!tela.tem40min) ok('o cronometro de 40 min saiu'); else fail('ainda fala de 40 min');
    if (!tela.temRelogio) ok('o relogio do foco foi removido do HTML'); else fail('relogio ainda existe');
    if (tela.linhasLista === 0) ok('a lista grande NAO aparece mais na tela de Estudo');
    else fail('a lista grande ainda aparece: ' + tela.linhasLista + ' linhas');
    if (tela.menu.some(t => /Estudo/.test(t)) && tela.menu.some(t => /Acervo/.test(t)))
      ok('menu: Estudo + Acervo');
    else fail('menu: ' + JSON.stringify(tela.menu));

    // ---------------------------------------------------------------- 2) O ACERVO (menu)
    const acervo = await cdp.avaliar(`
      document.querySelector('#nav [data-view="acervo"]').click();
      await new Promise(r => setTimeout(r, 1200));
      return {
        linhas: document.querySelectorAll('#lista .linha').length,
        filtros: document.querySelectorAll('#lista .efil').length,
        loteEscondido: !!document.getElementById('lote') && document.getElementById('lote').hidden,
        seqEscondida: !!document.getElementById('foco') && document.getElementById('foco').hidden,
        hero: (document.getElementById('heroTitulo') || {}).textContent || '',
      };`);
    console.log('  -> ' + JSON.stringify(acervo));
    if (acervo.linhas > 0) ok('o Acervo mostra a lista completa (' + acervo.linhas + ' linhas)');
    else fail('o Acervo veio vazio');
    if (acervo.filtros === 3) ok('os 3 filtros (Todos/Falta ouvir/Ja ouvi) no Acervo');
    else fail('filtros: ' + acervo.filtros);
    if (acervo.loteEscondido && acervo.seqEscondida) ok('no Acervo nao tem card da semana nem sequencia');
    else fail('cards visiveis no Acervo');

    // ---------------------------------------------------------------- 3) OUVIR E PARAR NO MEIO
    await cdp.avaliar(`document.querySelector('#nav [data-view="trilhas"]').click(); return 1;`);
    await sleep(900);

    const ouviu = await cdp.avaliar(`
      const item = document.querySelector('#loteTemas .lote-item[data-lote-id="${EP}"]');
      if (!item) return { erro: 'item do lote ausente' };
      item.click();
      const a = document.querySelector('audio');
      // espera a metadata (a duracao) — sem isso o currentTime nem existe
      for (let i = 0; i < 60; i++) {
        if (a.duration && isFinite(a.duration)) break;
        await new Promise(r => setTimeout(r, 250));
      }
      // simula 40 s de audio ouvido (e o que o "timeupdate" vai enxergar)
      a.currentTime = 40;
      await new Promise(r => setTimeout(r, 2500));
      a.pause();
      await new Promise(r => setTimeout(r, 1200));
      const p = JSON.parse(localStorage.getItem('ms.pos') || '{}');
      return {
        dur: a.duration, pos: p['${EP}'] ? p['${EP}'].s : null,
        cardVisivel: !!document.getElementById('continuar') && !document.getElementById('continuar').hidden,
        cardMeta: (document.querySelector('#continuar .cont-meta') || {}).textContent || '',
        cardTitulo: (document.querySelector('#continuar .cont-titulo') || {}).textContent || '',
        botao: (document.querySelector('#continuar [data-cont-continuar]') || {}).textContent || '',
        etiqueta: (document.querySelector('#loteTemas .lote-item[data-lote-id="${EP}"] .pos-tag') || {}).textContent || '',
      };`);
    console.log('  -> ' + JSON.stringify(ouviu));
    if (ouviu.erro) fail(ouviu.erro);
    if (ouviu.dur > 0) ok('o audio carregou (duracao ' + Math.round(ouviu.dur) + 's)'); else fail('audio nao carregou');
    if (ouviu.pos !== null && Math.abs(ouviu.pos - 40) <= 3) ok('posicao salva no aparelho: ' + ouviu.pos + 's');
    else fail('posicao salva: ' + ouviu.pos);
    if (ouviu.cardVisivel) ok('o card "Continuar" apareceu'); else fail('o card Continuar nao apareceu');
    if (/parou em 0:4/i.test(ouviu.cardMeta)) ok('o card diz: ' + ouviu.cardMeta); else fail('meta: ' + ouviu.cardMeta);
    if (ouviu.botao && /Continuar/i.test(ouviu.botao)) ok('botao: ' + ouviu.botao.trim()); else fail('botao: ' + ouviu.botao);
    if (/⏸/.test(ouviu.etiqueta)) ok('etiqueta na lista: ' + ouviu.etiqueta); else fail('etiqueta: ' + ouviu.etiqueta);

    // ---------------------------------------------------------------- 4) RECARREGAR (o ponto tem que sobreviver)
    await cdp.send('Page.reload', { ignoreCache: true });
    await sleep(8000);
    const reload = await cdp.avaliar(`
      document.querySelector('#nav [data-view="trilhas"]').click();
      await new Promise(r => setTimeout(r, 1200));
      const p = JSON.parse(localStorage.getItem('ms.pos') || '{}');
      return {
        pos: p['${EP}'] ? p['${EP}'].s : null,
        cardVisivel: !!document.getElementById('continuar') && !document.getElementById('continuar').hidden,
        cardMeta: (document.querySelector('#continuar .cont-meta') || {}).textContent || '',
      };`);
    console.log('  -> ' + JSON.stringify(reload));
    if (reload.pos !== null && Math.abs(reload.pos - 40) <= 3) ok('a posicao sobreviveu ao recarregar: ' + reload.pos + 's');
    else fail('posicao depois do reload: ' + reload.pos);
    if (reload.cardVisivel) ok('o card "Continuar" voltou depois do reload'); else fail('card nao voltou');

    // ---------------------------------------------------------------- 5) RETOMAR (o seek de verdade)
    const retomou = await cdp.avaliar(`
      const b = document.querySelector('#continuar [data-cont-continuar]');
      if (!b) return { erro: 'botao Continuar ausente' };
      b.click();
      const a = document.querySelector('audio');
      for (let i = 0; i < 80; i++) {
        if (a.duration && isFinite(a.duration) && a.currentTime > 1) break;
        await new Promise(r => setTimeout(r, 250));
      }
      await new Promise(r => setTimeout(r, 1500));
      return {
        currentTime: a.currentTime, src: a.currentSrc || a.src || '',
        pausado: a.paused, toast: (document.getElementById('toast') || {}).textContent || '',
      };`);
    console.log('  -> ' + JSON.stringify(retomou));
    if (retomou.erro) fail(retomou.erro);
    if (retomou.src.indexOf(EP) >= 0) ok('tocando o episodio certo: ' + retomou.src.split('/').pop());
    else fail('src: ' + retomou.src);
    if (Math.abs(retomou.currentTime - 40) <= 6) ok('RETOMOU no ponto salvo (currentTime=' + Math.round(retomou.currentTime) + 's)');
    else fail('currentTime apos retomar: ' + retomou.currentTime + ' (esperado ~40)');

    // ---------------------------------------------------------------- 6) MARCAR COMO OUVIDO -> apaga a posicao
    const marcou = await cdp.avaliar(`
      const alvo = document.querySelector('#loteTemas .lote-item[data-lote-id="${EP}"] [data-lote-ouvido]');
      if (!alvo) return { erro: 'item nao encontrado na lista' };
      alvo.click();
      await new Promise(r => setTimeout(r, 900));
      const p = JSON.parse(localStorage.getItem('ms.pos') || '{}');
      const e = JSON.parse(localStorage.getItem('ms.estudo') || '{}');
      return {
        posTem: !!p['${EP}'],
        ouvido: !!(e.vistos && e.vistos['${EP}']),
        cardVisivel: !!document.getElementById('continuar') && !document.getElementById('continuar').hidden,
        nosOuvidos: !!document.querySelector('#loteTemas .lote-ouvidos .lote-item[data-lote-id="${EP}"]'),
      };`);
    console.log('  -> ' + JSON.stringify(marcou));
    if (marcou.erro) fail(marcou.erro);
    if (marcou.ouvido) ok('marcado como ouvido'); else fail('nao marcou como ouvido');
    if (!marcou.posTem) ok('a posicao foi apagada ao marcar como ouvido'); else fail('a posicao sobrou');
    if (!marcou.cardVisivel) ok('o card "Continuar" sumiu'); else fail('o card ficou para tras');
    if (marcou.nosOuvidos) ok('o item foi para "Ja escutei"'); else fail('nao mudou de lugar');
  } finally {
    chrome.kill();
  }
}

main().catch((e) => { console.error('FALHOU: ' + e.message); process.exit(1); });
