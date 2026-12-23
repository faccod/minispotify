/* Teste da LISTA DA SEMANA (lote de estudos) + da VELOCIDADE do audio.
 *
 *   node scripts/teste_lote.mjs [https://faccod.github.io/minispotify/]
 */
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'https://faccod.github.io/minispotify/';
const PORTA = 9231;

const ok = (m) => console.log('  [OK] ' + m);
const fail = (m) => { console.log('  [FALHOU] ' + m); process.exitCode = 1; };

async function main() {
  const { cdp, chrome } = await abrirChrome(URL_APP, PORTA);
  try {
    await cdp.avaliar(`
      // ⚠️ espera o app ficar PRONTO (manifesto carregado) antes de clicar no
      // menu: antes disso o clique nao tem listener e o teste mede outra tela.
      for (let i = 0; i < 80; i++) {
        if (document.querySelectorAll('#lista .linha').length > 0) return 1;
        await new Promise(r => setTimeout(r, 250));
      }
      return -1;`);

    const abriu = await cdp.avaliar(`
      const b = document.querySelector('#nav [data-view="trilhas"]');
      if (!b) return { erro: 'botao de menu ausente' };
      b.click();
      await new Promise(r => setTimeout(r, 1200));
      const card = document.getElementById('lote');
      const itens = Array.from(document.querySelectorAll('#loteTemas .lote-item'));
      return {
        erro: null,
        visivel: !!card && !card.hidden,
        tag: (document.querySelector('#lote .foco-tag') || {}).textContent || '',
        progresso: (document.getElementById('loteProgresso') || {}).textContent || '',
        temas: Array.from(document.querySelectorAll('#loteTemas .lote-tema-nome')).map(e => e.textContent),
        dims: Array.from(document.querySelectorAll('#loteTemas .lote-tema-dim')).map(e => e.textContent),
        dim: (document.querySelector('#loteTemas .lote-tema-dim') || {}).textContent || '',
        itens: itens.length,
        metas: itens.map(e => (e.querySelector('.lote-meta') || {}).textContent || ''),
        ids: itens.map(e => e.getAttribute('data-lote-id')),
      };`);
    console.log('  -> ' + JSON.stringify(abriu));
    if (abriu.erro) fail(abriu.erro);
    if (abriu.visivel) ok('card "lista da semana" aparece'); else fail('card nao apareceu');
    if (/LISTA DA SEMANA/i.test(abriu.tag)) ok('rotulo: ' + abriu.tag);
    if (abriu.itens === 21) ok('21 itens do lote (9 da reforma + 12 sobre IA)');
    else fail('itens: ' + abriu.itens);
    // dois temas no mesmo lote: o da reforma e o de IA
    if (abriu.temas.length === 2) ok('separado por tema: ' + abriu.temas.join(' / '));
    else fail('temas: ' + JSON.stringify(abriu.temas));
    if (abriu.temas.some(t => /Reforma/i.test(t))) ok('tema "Reforma tributária" no lote');
    else fail('tema da reforma ausente: ' + JSON.stringify(abriu.temas));
    if (abriu.temas.some(t => /IA/i.test(t))) ok('tema "Sobre IA" no lote');
    else fail('tema de IA ausente: ' + JSON.stringify(abriu.temas));
    // a dimensao de cada tema bate com a quantidade de itens do tema
    // (a ORDEM dos temas nao importa: o app lista na ordem do manifesto)
    if (abriu.dims.length === 2 && abriu.dims.some(d => /9 episódios/.test(d)) && abriu.dims.some(d => /12 episódios/.test(d)))
      ok('dimensao por tema: ' + abriu.dims.join(' | '));
    else fail('dims: ' + JSON.stringify(abriu.dims));
    if (/0 de 21/.test(abriu.progresso)) ok('progresso: ' + abriu.progresso); else fail('progresso: ' + abriu.progresso);

    // a VELOCIDADE de cada item: o app escreve "⚡1,25×" ou "⚡1,1×" na meta
    const vel = await cdp.avaliar(`
      const itens = Array.from(document.querySelectorAll('#loteTemas .lote-item'));
      const out = {};
      itens.forEach(e => {
        const m = (e.querySelector('.lote-meta') || {}).textContent || '';
        const achou = m.match(/⚡([\\d,]+)×/);
        out[e.getAttribute('data-lote-id')] = achou ? parseFloat(achou[1].replace(',', '.')) : 1;
      });
      return out;`);
    console.log('  -> ' + JSON.stringify(vel));
    // os 9 que o dono mandou em 22/12: 1,10×
    const NOVOS_110 = ['u2xbayOTmKs', 'E9El-p6qR98', 'TmiCD2ucvv4', '9VSBzPNLFmk',
                       'wUyEY3vmIhU', 'i7BTnS66aoE', 'yYfyz4ngwPs', 'N3eU-2VIByQ', 'WZCgzp2wBXo'];
    NOVOS_110.forEach((id) => {
      if (Math.abs((vel[id] || 0) - 1.1) < 0.001) ok('1,10x no novo ' + id);
      else fail('velocidade de ' + id + ': ' + vel[id]);
    });
    // os antigos: 1,25x nos longos e normal nos curtos
    if (vel.vgLk0WmKeIE === 1.25) ok('1,25x no podcast de 1h59 (Os Socios)');
    else fail('velocidade do Os Socios: ' + vel.vgLk0WmKeIE);
    if (vel['KoVE4c--tnU'] === 1.25) ok('1,25x no podcast de 50 min (ProdutivaMente)');
    else fail('velocidade do ProdutivaMente: ' + vel['KoVE4c--tnU']);
    if (vel.hwGC8HiID5k === 1.25) ok('1,25x no podcast de 61 min (Kinea)');
    else fail('velocidade do Kinea: ' + vel.hwGC8HiID5k);
    if (vel['q6KQefu-d04'] === 1) ok('normal no de 12,7 min (Simples Nacional)');
    else fail('velocidade do Simples Nacional: ' + vel['q6KQefu-d04']);
    if (vel['9aOGa3BKqik'] === 1) ok('normal no de 6,7 min (medicos)');
    else fail('velocidade do medicos: ' + vel['9aOGa3BKqik']);
    // o lote de IA: 6 a 1,25x e o de 11 min (sem velocidade) normal
    const IA_125 = ['yD7ObudOHwg', 'jmwLQ17hcbw', 'ec6Z2r0i8oo', 'cWY7iBafw7I',
                     'wxD8MaD0xXk', '1VDcke66TRE'];
    IA_125.forEach((id) => {
      if (vel[id] === 1.25) ok('1,25x no de IA ' + id);
      else fail('velocidade de ' + id + ': ' + vel[id]);
    });
    if (vel.Sho2hvTQxKE === 1) ok('normal no de 11,2 min (Como uma IA funciona? - sem velocidade)');
    else fail('velocidade do Sho2hvTQxKE: ' + vel.Sho2hvTQxKE);

    // marcar como ouvido -> o item MUDA DE LUGAR (sai da lista e vai para
    // a secao "Ja escutei" no fim do card)
    const marcou = await cdp.avaliar(`
      const alvo = document.querySelector('#loteTemas .lote-item:not(.ouvido) [data-lote-ouvido]');
      const id = alvo.getAttribute('data-lote-ouvido');
      alvo.click();
      await new Promise(r => setTimeout(r, 500));
      const f = JSON.parse(localStorage.getItem('ms.estudo') || '{}');
      const linha = document.querySelector('#loteTemas .lote-item[data-lote-id="' + id + '"]');
      return {
        id: id,
        classe: linha ? linha.className : '',
        nosOuvidos: !!(linha && linha.closest('.lote-ouvidos')),
        secao: (document.querySelector('#loteTemas .lote-ouvidos-nome') || {}).textContent || '',
        itensNaSecao: document.querySelectorAll('#loteTemas .lote-ouvidos .lote-item').length,
        salvo: !!(f.vistos && f.vistos[id]),
        progresso: document.getElementById('loteProgresso').textContent,
      };`);
    console.log('  -> ' + JSON.stringify(marcou));
    if (marcou.salvo) ok('marcador gravado no aparelho'); else fail('nao gravou');
    if (/ouvido/.test(marcou.classe)) ok('item fica marcado (verde)'); else fail('classe: ' + marcou.classe);
    if (marcou.nosOuvidos) ok('item mudou de lugar: foi para "Ja escutei"'); else fail('nao mudou de lugar');
    if (/J[aá] escutei/i.test(marcou.secao)) ok('secao "Ja escutei nesta semana" apareceu'); else fail('secao ausente: ' + marcou.secao);
    if (marcou.itensNaSecao === 1) ok('1 item na secao de ja escutei'); else fail('itens na secao: ' + marcou.itensNaSecao);
    if (/1 de 21/.test(marcou.progresso)) ok('progresso atualizou: ' + marcou.progresso);
    else fail('progresso: ' + marcou.progresso);

    // tocar um item de 1,25x -> o player tem que tocar nessa velocidade
    const tocou = await cdp.avaliar(`
      const item = document.querySelector('#loteTemas .lote-item[data-lote-id="vgLk0WmKeIE"]');
      item.click();
      await new Promise(r => setTimeout(r, 2500));
      const a = document.querySelector('audio');
      return {
        src: a ? (a.currentSrc || a.src || '') : '',
        rate: a ? a.playbackRate : 0,
        botao: (document.getElementById('btnVel') || {}).textContent || '',
      };`);
    console.log('  -> ' + JSON.stringify(tocou));
    if (tocou.src.indexOf('vgLk0WmKeIE') >= 0) ok('tocando o audio do lote: ' + tocou.src.split('/').pop());
    else fail('src: ' + tocou.src);
    if (Math.abs(tocou.rate - 1.25) < 0.01) ok('playbackRate = 1,25'); else fail('playbackRate: ' + tocou.rate);
    if (/1,25/.test(tocou.botao)) ok('botao de velocidade mostra 1,25×'); else fail('botao: ' + tocou.botao);

    // o botao gira a velocidade
    const girou = await cdp.avaliar(`
      document.getElementById('btnVel').click();
      await new Promise(r => setTimeout(r, 400));
      const a = document.querySelector('audio');
      return { rate: a ? a.playbackRate : 0, botao: document.getElementById('btnVel').textContent };`);
    console.log('  -> ' + JSON.stringify(girou));
    if (Math.abs(girou.rate - 1.5) < 0.01) ok('botao gira a velocidade (1,25 -> 1,5)');
    else fail('playbackRate depois do botao: ' + girou.rate);

    // desmarca (tem que VOLTAR pra lista)
    const desmarca = await cdp.avaliar(`
      const alvo = document.querySelector('#loteTemas .lote-ouvidos .lote-item [data-lote-ouvido]');
      if (!alvo) return { erro: 'nenhum marcado' };
      const id = alvo.getAttribute('data-lote-ouvido');
      alvo.click();
      await new Promise(r => setTimeout(r, 500));
      const f = JSON.parse(localStorage.getItem('ms.estudo') || '{}');
      const linha = document.querySelector('#loteTemas .lote-item[data-lote-id="' + id + '"]');
      return { id: id, salvo: !!(f.vistos && f.vistos[id]),
               voltou: !!(linha && !linha.closest('.lote-ouvidos')),
               secaoVazia: document.querySelectorAll('#loteTemas .lote-ouvidos').length,
               progresso: document.getElementById('loteProgresso').textContent };`);
    console.log('  -> ' + JSON.stringify(desmarca));
    if (!desmarca.salvo) ok('desmarcou'); else fail('nao desmarcou');
    if (desmarca.voltou) ok('voltou pra lista (0 de 21)'); else fail('nao voltou pra lista');
    if (!desmarca.secaoVazia) ok('secao "Ja escutei" some quando nao tem nada'); else fail('secao ficou para tras');
  } finally {
    chrome.kill();
  }
}

main().catch((e) => { console.error('FALHOU: ' + e.message); process.exit(1); });
