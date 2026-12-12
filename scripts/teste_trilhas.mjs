/* Teste da view "Trilhas de estudo" + "Foco de hoje" (40 min + sequencia).
 *
 *   node scripts/teste_trilhas.mjs [http://127.0.0.1:8787/]
 *
 * Confere:
 *   - a view abre e o card de foco aparece
 *   - o item do dia tem assunto, titulo e duracao
 *   - "Comecar" liga o cronometro de 40 min e comeca a tocar
 *   - "Conclui" marca o dia e sobe a sequencia
 *   - a rotacao gira os assuntos (IA -> Tributario -> ...)
 */
import { abrirChrome, sleep } from './cdp.mjs';

const URL_APP = process.argv[2] || 'http://127.0.0.1:8787/';
const PORTA = 9223;

const ok = (m) => console.log('  [OK] ' + m);
const fail = (m) => { console.log('  [FALHOU] ' + m); process.exitCode = 1; };

async function main() {
  const { cdp, chrome } = await abrirChrome(URL_APP, PORTA);
  try {
    // espera a biblioteca carregar (o #foco existe no HTML desde o inicio —
    // esperar por ele nao garante que o app ja ligou os botoes)
    await cdp.avaliar(`
      for (let i = 0; i < 60; i++) {
        if (document.querySelectorAll('.linha').length > 0) return 1;
        await new Promise(r => setTimeout(r, 250));
      }
      return -1;`);

    // 1) abre a view
    const abriu = await cdp.avaliar(`
      const b = document.querySelector('#nav [data-view="trilhas"]');
      if (!b) return { erro: 'botao de menu ausente' };
      b.click();
      await new Promise(r => setTimeout(r, 600));
      const card = document.getElementById('foco');
      return {
        erro: null,
        cardVisivel: !!card && !card.hidden,
        titulo: document.getElementById('heroTitulo').textContent,
        sub: document.getElementById('heroSub').textContent,
        focoTitulo: document.getElementById('focoTitulo').textContent,
        focoAssunto: document.getElementById('focoAssunto').textContent,
        focoMeta: document.getElementById('focoMeta').textContent,
        relogio: document.getElementById('focoRelogio').textContent,
        streak: document.getElementById('focoStreak').textContent,
        linhas: document.querySelectorAll('.linha').length,
      };`);
    console.log('  -> ' + JSON.stringify(abriu));
    if (abriu.erro) fail(abriu.erro);
    if (abriu.cardVisivel) ok('card de foco aparece na view Trilhas'); else fail('card de foco nao apareceu');
    if (/Trilhas de estudo/i.test(abriu.titulo)) ok('hero com o titulo certo'); else fail('titulo do hero: ' + abriu.titulo);
    if (/^40:00$/.test(abriu.relogio)) ok('relogio comeca em 40:00'); else fail('relogio: ' + abriu.relogio);

    const temConteudo = abriu.focoAssunto && !['', '—'].includes(abriu.focoAssunto) &&
      !/nenhuma trilha/i.test(abriu.focoTitulo);
    if (!temConteudo) {
      console.log('  [AVISO] ainda nao ha conteudo de trilha baixado — o resto do teste foi pulado');
      console.log('  ( rode: python scripts/trilhas.py --limite 1 && python scripts/gerar_manifesto.py )');
      return;
    }
    ok(`item do dia: ${abriu.focoAssunto} · ${abriu.focoTitulo.slice(0, 40)}`);
    if (abriu.linhas > 0) ok(`lista com ${abriu.linhas} aulas`); else fail('lista de aulas vazia');

    // 2) comeca o cronometro
    const comecou = await cdp.avaliar(`
      document.getElementById('btnFocoComecar').click();
      await new Promise(r => setTimeout(r, 2200));
      const p = document.getElementById('player');
      return {
        relogio: document.getElementById('focoRelogio').textContent,
        barra: document.getElementById('focoBarra').style.width,
        tocando: !p.paused,
        src: p.src,
        timer: JSON.parse(localStorage.getItem('ms.foco') || '{}').timer,
      };`);
    console.log('  -> ' + JSON.stringify(comecou));
    if (comecou.timer && comecou.timer.alvo) ok('cronometro rodando (guardado no aparelho)'); else fail('cronometro nao ligou');
    if (comecou.relogio !== '40:00') ok('relogio contando: ' + comecou.relogio); else fail('relogio parado');
    if (comecou.tocando) ok('comecou a tocar o item do dia'); else fail('nao comecou a tocar');

    // 3) conclui o dia
    const concluiu = await cdp.avaliar(`
      document.getElementById('btnFocoFeito').click();
      await new Promise(r => setTimeout(r, 400));
      const f = JSON.parse(localStorage.getItem('ms.foco') || '{}');
      return {
        sequencia: f.sequencia,
        hoje: Object.keys(f.dias || {}),
        botao: document.getElementById('btnFocoFeito').textContent,
        streak: document.getElementById('focoStreak').textContent,
      };`);
    console.log('  -> ' + JSON.stringify(concluiu));
    if (concluiu.sequencia >= 1) ok(`sequencia em ${concluiu.sequencia} dia(s)`); else fail('sequencia nao subiu');
    if (concluiu.hoje.length === 1) ok('dia de hoje registrado'); else fail('dia nao registrado');
    if (/Feito hoje/i.test(concluiu.botao)) ok('botao mostra "Feito hoje"'); else fail('botao: ' + concluiu.botao);
    if (/\d/.test(concluiu.streak)) ok('selo de sequencia: ' + concluiu.streak); else fail('selo vazio');

    // 4) a rotacao gira o assunto no dia seguinte
    const rotacao = await cdp.avaliar(`
      const f = JSON.parse(localStorage.getItem('ms.foco') || '{}');
      // simula "amanha": um dia de foco ja feito -> o proximo assunto do ciclo
      const amanha = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      f.dias[amanha] = { id: 'x', assunto: 'IA', concluido: true };
      localStorage.setItem('ms.foco', JSON.stringify(f));
      location.reload();
      return 'ok';`);
    await sleep(2500);
    const depois = await cdp.avaliar(`
      for (let i = 0; i < 40; i++) {
        if (document.getElementById('foco')) break;
        await new Promise(r => setTimeout(r, 250));
      }
      document.querySelector('#nav [data-view="trilhas"]').click();
      await new Promise(r => setTimeout(r, 500));
      return {
        assunto: document.getElementById('focoAssunto').textContent,
        titulo: document.getElementById('focoTitulo').textContent,
      };`);
    console.log('  -> ' + JSON.stringify(depois));
    if (depois.assunto && depois.assunto !== '—') ok(`rotacao: o proximo dia virou "${depois.assunto}"`); else fail('rotacao nao girou');
  } finally {
    chrome.kill();
  }
}

main().catch((e) => { console.error('FALHOU: ' + e.message); process.exit(1); });
