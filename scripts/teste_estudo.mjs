/* Teste do ACERVO de estudo: capa, dimensao e o marcador de "ja ouviu".
 *
 *   node scripts/teste_estudo.mjs [https://faccod.github.io/minispotify/]
 *
 * Confere:
 *   - a lista de estudo (view "Acervo") mostra a capa de cada podcast
 *   - o cabecalho de cada trilha traz a dimensao (N episodios · tempo · MB)
 *   - o botao "ouvido" marca, salva no aparelho e filtra a lista
 *   - o hero conta quantos ja foram escutados
 *   - a tela de Estudo mostra o card da semana (e nao tem mais "Foco de hoje")
 */
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const PORTA = 9226;

const ok = (m) => console.log('  [OK] ' + m);
const fail = (m) => { console.log('  [FALHOU] ' + m); process.exitCode = 1; };

async function main() {
  const { cdp, chrome } = await abrirChrome(URL_APP, PORTA);
  try {
    await cdp.avaliar(`
      for (let i = 0; i < 40; i++) {
        if (document.querySelectorAll('.linha').length > 0) return 1;
        await new Promise(r => setTimeout(r, 250));
      }
      return -1;`);

    // 1) a view de estudo (a lista completa mora no ACERVO, no menu)
    const v = await cdp.avaliar(`
      const b = document.querySelector('#nav [data-view="acervo"]');
      if (!b) return { erro: 'botao do menu ausente' };
      b.click();
      await new Promise(r => setTimeout(r, 900));
      const linhas = document.querySelectorAll('.linha.estudo');
      const grupos = [...document.querySelectorAll('.l-grupo-playlist')];
      const primeira = linhas[0];
      return {
        erro: null,
        hero: document.getElementById('heroSub').textContent,
        linhas: linhas.length,
        capas: document.querySelectorAll('.linha.estudo img.l-capa').length,
        grupos: grupos.length,
        filtros: document.querySelectorAll('.estudo-filtros .efil').length,
        grupo0: grupos[0] ? grupos[0].textContent.replace(/\\s+/g, ' ').trim() : '',
        dim0: grupos[0] && grupos[0].querySelector('.l-grupo-dim')
          ? grupos[0].querySelector('.l-grupo-dim').textContent.replace(/\\s+/g, ' ').trim() : '',
        dimLinha: primeira ? (primeira.querySelector('.l-pasta') || {}).textContent || '' : '',
        id0: primeira ? primeira.dataset.id : '',
        botao: !!document.querySelector('.linha.estudo .l-acao.ouv'),
      };`);
    console.log('  -> ' + JSON.stringify(v));
    if (v.erro) fail(v.erro);
    // o total vem do hero (o acervo cresce com os lotes da semana)
    const total = (v.hero.match(/(\d+) podcasts/) || [])[1];
    const esperado = total ? +total : v.linhas;
    if (v.linhas === esperado) ok(esperado + ' podcasts na lista'); else fail('linhas: ' + v.linhas + ' (hero: ' + v.hero + ')');
    if (v.capas === v.linhas) ok('capa em todos os podcasts'); else fail('capas: ' + v.capas);
    if (v.grupos === 4) ok('4 trilhas (so as do lote da semana)'); else fail('grupos: ' + v.grupos);
    if (v.filtros === 3) ok('3 filtros (todos / falta ouvir / ja ouvi)'); else fail('filtros: ' + v.filtros);
    if (/epis[oó]di/.test(v.dim0) && /MB/.test(v.dim0) && /h/.test(v.dim0)) {
      ok('cabecalho com dimensao: ' + v.dim0);
    } else fail('dimensao da trilha: ' + v.dim0);
    if (/MB/.test(v.dimLinha)) ok('dimensao por podcast: ' + v.dimLinha); else fail('dimensao da linha: ' + v.dimLinha);
    if (v.botao) ok('botao de "ja ouviu" na linha'); else fail('sem botao de ouvido');
    if (/escutado/.test(v.hero)) ok('hero conta os escutados: ' + v.hero); else fail('hero: ' + v.hero);

    // 2) marca como ouvido
    const marcou = await cdp.avaliar(`
      const btn = document.querySelector('.linha.estudo .l-acao.ouv');
      const linha = btn.closest('.linha');
      const id = linha.dataset.id;
      btn.click();
      await new Promise(r => setTimeout(r, 600));
      const salvo = JSON.parse(localStorage.getItem('ms.estudo') || '{}');
      return {
        id: id,
        salvo: Object.keys(salvo.vistos || {}),
        linhaOuvida: !!document.querySelector('.linha.estudo.ouvido'),
        marcado: !!document.querySelector('.linha.estudo .l-acao.ouv.on'),
        hero: document.getElementById('heroSub').textContent,
      };`);
    console.log('  -> ' + JSON.stringify(marcou));
    if (marcou.salvo.length === 1 && marcou.salvo[0] === marcou.id) ok('marcado e guardado no aparelho');
    else fail('nao guardou: ' + JSON.stringify(marcou.salvo));
    if (marcou.linhaOuvida) ok('linha fica marcada'); else fail('linha nao mudou');
    if (marcou.marcado) ok('botao fica ligado'); else fail('botao nao ficou ligado');
    if (/1 de \d+/.test(marcou.hero)) ok('hero conta 1 de ' + esperado); else fail('hero: ' + marcou.hero);

    // 3) os filtros
    const filtros = await cdp.avaliar(`
      const res = {};
      const clica = (nome) => {
        const b = [...document.querySelectorAll('.efil')].find(x => x.dataset.filtro === nome);
        b.click();
        return null;
      };
      clica('ouvidos');
      await new Promise(r => setTimeout(r, 500));
      res.ouvidos = document.querySelectorAll('.linha.estudo').length;
      clica('falta');
      await new Promise(r => setTimeout(r, 500));
      res.falta = document.querySelectorAll('.linha.estudo').length;
      clica('todos');
      await new Promise(r => setTimeout(r, 500));
      res.todos = document.querySelectorAll('.linha.estudo').length;
      return res;`);
    console.log('  -> ' + JSON.stringify(filtros));
    if (filtros.ouvidos === 1) ok('filtro "ja ouvi" mostra so o marcado'); else fail('ja ouvi: ' + filtros.ouvidos);
    if (filtros.falta === filtros.todos - 1) ok('filtro "falta ouvir" esconde o marcado'); else fail('falta ouvir: ' + filtros.falta);
    if (filtros.todos === esperado) ok('filtro "todos" volta a ' + esperado); else fail('todos: ' + filtros.todos);

    // 4) a tela de ESTUDO: card da semana e nada de "Foco de hoje" (15/12/2026)
    const foco = await cdp.avaliar(`
      document.querySelector('#nav [data-view="trilhas"]').click();
      await new Promise(r => setTimeout(r, 800));
      const txt = document.body.innerText;
      return {
        lote: !document.getElementById('lote').hidden,
        itens: document.querySelectorAll('#loteTemas .lote-item').length,
        temFocoHoje: /FOCO DE HOJE/i.test(txt),
        temRelogio: !!document.getElementById('focoRelogio'),
        sequencia: (document.getElementById('focoStreak') || {}).textContent || '',
      };`);
    console.log('  -> ' + JSON.stringify(foco));
    if (foco.lote && foco.itens > 0) ok('tela de Estudo: card da semana com ' + foco.itens + ' itens');
    else fail('card da semana: ' + JSON.stringify(foco));
    if (!foco.temFocoHoje && !foco.temRelogio) ok('nada de "Foco de hoje" na tela de Estudo');
    else fail('ainda tem Foco de hoje');
    if (foco.sequencia) ok('sequencia: ' + foco.sequencia); else fail('sequencia vazia');

    console.log('');
    console.log(process.exitCode ? 'RESULTADO: FALHOU' : 'RESULTADO: TUDO PASSOU');
  } finally {
    try { chrome.kill(); } catch (e) { /* ja morreu */ }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
