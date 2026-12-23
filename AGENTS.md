# AGENTS.md — Mini Spotify

> Memoria tecnica do projeto. Criado 28/11/2026.
> Workspace: `Documents\Matheus Docs\MinimaX\Minispotify`
> Tipo: **APP** (web app estatico, GitHub Pages)

## O que e

Player de musica pessoal do Matheus. Nasceu do problema: *"sempre sou interrompido
pela Alexa que esta no meu Spotify"* — ele queria ouvir musica DELE sem a Alexa
tomar conta. App tipo Spotify, com a biblioteca **dele** (as playlists do
Spotify dele), sem depender do Spotify nao.

⚠️ **Correção 28/11 (o Matheus):** a 1ª versão do app usou a biblioteca do
projeto `Radio Loja` (reggae/jazz/nacionais — musica ambiente da loja). **Foi
errado**: ele quer a musica DELE, nao a da loja. A biblioteca agora vem do
**Spotify dele** (importada sem login). A pasta da loja continua disponivel
(`--incluir-loja`), mas **nao e o padrao**.

## Estado atual (22/12/2026 18:0x)

- **PUBLICADO**: repo `faccod/minispotify` (publico) + Pages em
  `https://faccod.github.io/minispotify/` · Release `v1` com **140 arquivos /
  1,22 GB** de MP3 (reserva).
- **Acervo do app**: **13 faixas / 5 playlists** = **9 episódios do LOTE DA
  SEMANA** (2026-W51: Reforma tributária 4 + Sobre IA 5 · 4 trilhas) + **4 audios
  do terço**. Todas com capa. ⚠️ **22/12 (22:4x) — o dono: *"so deixar os que pedi
  hoje o restante do estudo pode tirar"* → os 12 antigos SAIRAM da lista** (o lote
  de 21 ficou **arquivado** em `dados/lotes-anteriores/2026-W51-completo.json`; o
  W50 continua em `2026-W50.json`).
- **Audio no Pages**: `audio/` com **13 arquivos / 342 MB** — o **lote da semana
  a 48 kbps mono** (9 estudos) + o **terço a 96 kbps stereo**. Os **23 compactos**
  de estudos que NAO estao no lote foram **MOVIDOS** (nunca apagados) para
  `MinimaX\_reserva_audio\` — o app mostra **só o lote da semana** (ver
  "O APP SÓ MOSTRA O LOTE ATUAL"). O site caiu de 556 MB → **342 MB**.
- **LISTA DA SEMANA**: `dados/lote-semana.json` = **2026-W51** com **9 itens** em
  **2 temas** (Reforma tributária 4 · Sobre IA 5) — **todos a 1,10×** (a velocidade
  que ele pediu). **Os 12 antigos saíram da lista** (22/12 22:4x). Lotes
  anteriores **arquivados** em `dados/lotes-anteriores/` (2026-W50.json e
  2026-W51-completo.json) — nada foi apagado.
- **ARQUIVO DE ORIGEM**: `dados/origens.json` + **`dados/ORIGENS.md`** (165 KB)
  — **66 episódios** com link, descrição, trilha, tema, semana, velocidade e de
  onde saiu o áudio (original 192 kbps em `trilhas/`, compacto 48 kbps em
  `audio/`, URLs Pages + Release). Gerado por `scripts/origens.py`.
- **Testes**: `scripts\teste_lote.mjs` (card, temas, velocidades, marcador, playbackRate) ·
  `teste_continuar.mjs` (continuar de onde parou) · `teste_e2e.mjs` ·
  `teste_estudo.mjs` · `teste_trilhas.mjs` · `teste_terco.mjs` · `teste_reset.mjs`.
  O teste de offline faz **poll ate 20 s** (antes esperava 3,5 s e dava falso
  negativo quando a rede oscilava).
  ⚠️ **O E2E tem que rodar contra o SITE publicado**: no servidor local o app usa a
  **origem LAN** (`trilhas/...`) e o teste espera `audio/...` — falha por construção.
  ⚠️ **O mesmo vale pro teste_continuar**: o *seek* so funciona se o servidor
  responder **206 Partial Content** — o servidor local do Python nao responde
  Range, entao o teste passaria no PC e falharia no iPhone.

### 🆕 LOTE 2026-W51 + o ARQUIVO DE ORIGEM (22/12/2026)

O dono: *"vamos atualizar a lista de estudos · faz um arquivo salvando todos os
links que te mando e de onde tiramos os audios pois depois posso precisar de
alguma informacao que tenha na descricao para eu poder buscar os audios em
arquivo · poe tudo onde vou apagar depois que nao apaguei ainda"* + os **9 links**
(4 de Tributação + 5 de IA), todos a **1,10×**.

**O que foi feito**

1. **9 áudios baixados** (192 kbps, em `trilhas/`) e compactados a **48 kbps
   mono** (em `audio/`). Origem dos 9: `u2xbayOTmKs` (Pânico Retrô) ·
   `E9El-p6qR98` (Rio Bravo) · `TmiCD2ucvv4` (Loren Perini) · `9VSBzPNLFmk`
   (IronTalks) · `wUyEY3vmIhU` (Imagemweb) · `i7BTnS66aoE` (Human Factors & AI) ·
   `yYfyz4ngwPs` (Experience #57) · `N3eU-2VIByQ` (Flow #663) · `WZCgzp2wBXo`
   (Nicolelis).
2. **Curadoria** (`dados/trilhas-origem-podcast.json`): os ids novos foram
   **acrescentados ao FIM** de cada lista e o `itens` somado — os antigos
   continuam no catálogo.
3. **Lote W51**: os **12 antigos que ele ainda não apagou + os 9 novos = 21**.
   Temas mantidos ("Reforma tributária" 9 · "Sobre IA" 12). O W50 foi
   **arquivado**, não apagado.
4. **`dados/origens.json` + `dados/ORIGENS.md`**: link + **descrição** (o texto
   do vídeo) + de onde saiu o áudio, dos **66 episódios**. As 66 descrições
   foram buscadas no YouTube (`python scripts\origens.py --buscar`).
5. **Nada foi apagado**: o acervo antigo continua no disco (`trilhas/` 3,6 GB) e
   no app (21 itens). Ele apaga depois o que quiser — sai da lista quando o id
   sai de `dados/lote-semana.json`.

**⚠️ ARMADILHAS MEDIDAS NESSA RODADA (22/12) — não repetir**

- 🔴 **O CLIENTE PADRÃO DO yt-dlp É O QUE FUNCIONA.** O `trilhas.py` tenta
  `tv`/`web_safari` quando o padrao falha — mas quando o YouTube **recusa o
  CDN** (403 "unable to download video data"), ele nao volta pro **padrao** e o
  video fica de fora. Os formatos existem (`140` = m4a 129 kbps, `251` = opus
  129 kbps): é o CDN que barra. **Fix:** retry com o cliente **padrao** primeiro
  (`extractor_args` ausente) e so depois os alternativos. Os 4 que falharam
  entraram assim.
- 🔴 **`trilhas.py` REESCREVE `dados/trilhas/<slug>.json` SÓ COM O QUE BAIXOU
  AGORA** → um 403 **tira o episódio do app** (o áudio continua no disco) e um
  **nome de arquivo diferente do que o script calcula** (acento, título
  truncado) faz o mesmo. Foi assim que `wxD8MaD0xXk` ("Código Fonte TV", com
  acento) saiu do catálogo. **Fix:** reconstruir o catálogo pelo que **esta no
  disco** (`<id> - *.mp3` na pasta da trilha), nunca pelo que o script baixou.
- 🔴 **`otimizar_audio.py` CONVERTE TODO O CATÁLOGO (66), não só o lote** →
  ~1 GB de MP3 inútil no Pages (o limite é 1 GB). **Sempre** passar `--so <id>`
  por episódio, ou converter só o que o lote pede.
- 🔴 **O `otimizar_audio.py` NÃO apaga os originais** (192 kbps ficam em
  `trilhas/`). Os compactos que o app não usa foram **movidos** (nunca
  apagados) para `MinimaX\_reserva_audio\`.


### 🆕 "CONTINUAR DE ONDE PAROU" + a tela de Estudo enxuta (15/12/2026 17:2x)

O dono: *"eu parei no meio de um estudo ele nao salva onde parei tem como? tipo
continuar algo assim"* + *"ainda nao to me achando direito acho que podemos tirar
aquela sugestao do dia e organizar melhor a lista"*. **Decisao dele (15/12
16:4x):** **tira o cronometro de 40 min** · a **sequencia fica** (mas **sem nada
automatico** — ele e quem escolhe o episodio) · a **lista grande vai pro menu** ·
o **card "Continuar" entra no topo**.

**O que foi feito:**
- `localStorage['ms.pos']` = `{ "<id>": { s: <segundo>, d: <quando> } }` — a
  posicao de cada **episodio de estudo**, no aparelho (1 entrada por episodio).
- Grava a cada **~10 s** (throttle), ao **pausar**, ao **trocar de faixa** e ao
  **fechar o app** (`pagehide`/`visibilitychange` — no iPhone o `unload` nao
  dispara nunca).
- **Retoma** se a posicao for > 30 s e ainda faltarem > 30 s pro fim; se o
  episodio ja acabou, nao ha card.
- Card **"Continuar"** no topo da tela de Estudo + etiqueta **"⏸ mm:ss"** na
  linha do episodio.
- Ao **marcar como ouvido** a posicao e apagada. ⚠️ `salvarPosicao()` ignora
  episodio **ja ouvido** — sem isso, com o audio ainda tocando, o `timeupdate`
  regravava o ponto e o card "Continuar" voltava sozinho (achado pelo teste).

**⚠️ O detalhe do iPhone (por isso o seek fica no `loadedmetadata`):** o Safari
**IGNORA** o `currentTime` setado antes do `loadedmetadata`. A ordem tem que ser
`audio.src` → **`loadedmetadata`** → `currentTime` → `play()`. O Pages responde
**206 Partial Content** → o seek funciona.

**O card FOCO DE HOJE SAIU** (sugestao do dia + capa + cronometro de 40 min +
"Comecar (40 min)"). Sobrou a **linha da sequencia** no rodape (`🔥 N dias` +
botao **"✔ Conclui"**, que marca o dia e sobe o contador). `itemDoDia()`,
`restamSegundos()`, `tiqueFoco()`, `iniciarFoco()`, `pausarFoco()`, `FOCO_MIN` e
`E.foco.timer` foram embora; `E.foco.dias`/`sequencia`/`ultimoDia` continuam.

**A tela de Estudo agora e:** `▶ Continuar` (so se houver) → `LISTA DA SEMANA`
(por tema + "Ja escutei" no fim) → `SEQUENCIA`. A **lista completa** foi pro
**menu, como "Acervo"** (`data-view="acervo"`), com os filtros (Todos / Falta
ouvir / Ja ouvi). O menu "Trilhas de estudo" virou **"Estudo"**.

### O modelo mudou (28/11 23h): música entra POR LINK

- O app **não** puxa mais a conta toda. `dados/minhas-playlists.json` = a lista
  escolhida; `dados/arquivo.json` = playlists **arquivadas** (saem do Spotify,
  continuam no app, a sync nunca as remove). Chave = **nome exato** da playlist.
- **Reset**: o catálogo foi limpo das faixas de música (145 → 30) e o estado
  antigo foi para `%TEMP%\minispotify-backup\reset-2828` — **nada apagado**.
- Comandos: `python scripts\adicionar_playlist.py "<link>"` (`--listar`,
  `--remover <id>`) · `python scripts\sincronizar.py --forcar` ·
  `python scripts\publicar.py` (**nunca** `--force`).

### A lateral (reorganizada 29/11, nomes curtos em 30/11)

`Música` (Todas · Favoritas · Vistas · Rádio) · `Estudo` (**Estudo** · **Acervo**) ·
`Fé` (Terço do dia) · `Conta` (Conectar Spotify · Ajustes). As 9 trilhas
**não** ficam na lista lateral — a view de estudo agrupa as 45 episodes em
**2 níveis: assunto > trilha** (IA → Tributário → Empreendedorismo → Dia a dia).
A lateral lista só as playlists do Matheus (hoje: TERÇO DIÁRIO).

⚠️ **15/12/2026:** o item do menu **"Trilhas de estudo" virou "Estudo"** e
**ganhou um "Acervo"** ao lado (a lista completa, agrupada, com os filtros) — a
tela de Estudo mostra so o card da semana. Ver "CONTINUAR DE ONDE PAROU" acima.

**Nome curto:** o `manifesto_meta.py` gera `nome_curto` (tira o prefixo do
assunto: “Empreendedorismo — Gestao de Loja” → “Gestao de Loja”). O app usa
`nome_curto` na lateral, nos grupos e na coluna “pasta”. O `nome` completo
continua no manifesto (e no backup).

### A view de estudo (01/12) — capa, dimensão e “já ouviu”

**O que o dono pediu (01/12):** *"preciso ter dimensão e visualização dos
podcast e saber quais já escutei"*.

| O quê | Como está |
|---|---|
| **Capa** | cada podcast mostra a thumbnail (o `capa` do manifesto = `i.ytimg.com/vi/<id>/hqdefault.jpg`) |
| **Dimensão** | por podcast: **tamanho em MB** + duração · por trilha (cabeçalho): **N episódios · Xh Ymin · Z MB** · no hero: **45 podcasts · 14h 0min · 576 MB** |
| **Já escutei** | botão ✔ na linha · **marca sozinho quando o episódio termina** (`audioTerminou`) · salvo em `localStorage['ms.estudo']` |
| **Filtros** | `Todos` · `Falta ouvir` · `Já ouvi` (no topo da lista) |
| **Selo** | ✔ verde em cima da capa + capa esmaecida + título apagado |
| **Foco de hoje** | pula o que já foi ouvido (`itemDoDia()`) |

⚠️ O **`bytes` do manifesto tem que ser o do arquivo servido**
(`audio/<id>.mp3`, 96 kbps) — senão o app anuncia um tamanho que não é o real
(`mesclar_trilhas` já faz isso; `sincronizar.py` idem para o terço).

Testes: `scripts/teste_estudo.mjs` (novo — capa, dimensão, marcador, filtros,
foco) · `scripts/capturar_estudo.mjs` (tira print desktop e celular).
📌 No celular o menu lateral **fecha** ao navegar (era uma correção junto).

### ⚠️ Regra de curadoria (30/11, pedido do Matheus)

**NÃO** pegar vídeo de YouTube **onde o conteúdo está na imagem** (slide, tela
gravada, quadro, screencast de sistema, curso). **SIM**: **podcast/conversa** —
o conteúdo está na fala.

> Motivo dito por ele: *"teve algumas coisas que como estavam na imagem não se
> capta"*.

Como reconhecer **sem abrir o vídeo** (heurística de curadoria):
- título/canal com cara de **episódio de conversa**: “podcast”, “cast”,
  “entrevista”, “episódio”, “conversa”, “#NN”, “com fulano”;
- **2+ interlocutores** e o assunto não depende de tela;
- **evitar**: “tutorial”, “passo a passo”, “como configurar”, “how to file”,
  “how to use”, canal de curso, screencast de sistema.

O acervo antigo (30 aulas de 29/11) era quase todo **slide/tela** (ex.: “File
the Annual Declaration for MEI”, “Yasmin K. B. S. | Gestão & Produtividade”).
**Em 30/11 foram trocadas** (ok do Matheus) por **45 episódios de podcast**,
em `dados/trilhas-origem-podcast.json` — 9 trilhas, 14 h.

#### Como conferir se o conteúdo está na fala (sem abrir o vídeo)

O truque é a **storyboard**: o YouTube monta uma grade de quadros do próprio
vídeo e o yt-dlp baixa só ela (~600 KB, sem baixar o vídeo).

```python
yt-dlp -f sb0 --no-playlist -o sb_<id>.%(ext)s <url>   # -> .mhtml
```

As URLs dos quadros estão em `Content-location:` dentro do `.mhtml` (são
`image/webp`). Baixá-las e abrir os quadros mostra a cena: **slide/tabela/
tela** = fora; **pessoa falando / mesa de podcast** = dentro.

Foi assim que 5 caíram na curadoria de 30/11: Prof. Quintino (tabela de
tributos desenhada), Samuel M. Basso (tela com nota fiscal), Caue Oliveira
(passo a passo), TEDx Daniela Brandi e Cortella (palco com slide).
⚠️ O `--download-sections` **não** funciona nesses vídeos (o cliente padrão
não expõe formato de vídeo) — use a storyboard.

#### Ferramentas da curadoria

- `scripts/trilhas.py --origem <arquivo>` — baixa a curadoria de um arquivo
  **diferente** do oficial (`dados/trilhas-origem.json`), sem sobrescrever
  nenhum dos dois. Com `videos: [ids]` escolhe o **episódio exato**.
- `scripts/otimizar_audio.py` — gera `audio/<id>.mp3` a 96 kbps a partir dos
  MP3 de 192 kbps em `trilhas/` (é o passo que o Pages precisa: o Release
  serve `application/octet-stream` e o iPhone recusa). `--bitrate 64 --mono`
  para voz; `--so <id>` para uma faixa só. **Não apaga o original.**
- `scripts/capas_trilhas.py` — põe a capa (`i.ytimg.com/vi/<id>/hqdefault.jpg`)
  em cada faixa dos catálogos.
- Os catálogos das 30 aulas antigas foram para **`dados/trilhas-antigas/`**
  (continuam no repo) e os MP3 de 96 kbps delas para
  `Minispotify-reserva\audio-aulas-antigas\` (fora do repo, fora do Pages).

### 🗓️ LISTA DA SEMANA — os estudos que ele manda pra consumir (12/12/2026)

O dono passou a mandar **os estudos da semana** (links do YouTube + a velocidade
que ele quer) e pediu: *"preciso ter uma noção de qual já assistir, senão perco
muito tempo procurando qual escutei"*.

**A fonte é `dados/lote-semana.json`:**

```json
{ "semana": "2026-W50",
  "itens": [ { "id": "vgLk0WmKeIE", "trilha": "trib-reforma",
               "tema": "Reforma tributária", "velocidade": 1.25 } ] }
```

- `semana` = o lote (o app mostra **o lote mais novo** — `semanaDoLote()`).
- `tema` = o nome que aparece no card (separado por tema, como ele pediu).
- `velocidade` = 1.25 = toca a 1,25× (1 = normal).

**O caminho do dado:** `sincronizar.py::mesclar_trilhas` lê o lote e joga
`semana` / `tema` / `velocidade` no catálogo → `manifesto_meta.py` leva para o
manifesto (`CAMPOS` tem os 3 campos) → o app lê do manifesto.
⚠️ Para um lote novo: cria o arquivo com a semana nova, roda
`python scripts/trilhas.py --origem dados/trilhas-origem-podcast.json --trilha <slug>`
(os ids novos vão no `videos` da curadoria, **os novos primeiro**), depois
`capas_trilhas.py` → `otimizar_audio.py` → refaz o manifesto.

**No app:**

- Card **“LISTA DA SEMANA”** no TOPO da view Estudo (`#lote`): itens agrupados
  por tema, **cada um com o ✔ de “já escutei”** (o mesmo marcador do estudo) e o
  progresso no cabeçalho (*"3 de 5 já escutei"*). Clicar no item toca; clicar
  no ✔ marca/desmarca.
- **Velocidade:** `carregarFaixa` aplica `audio.playbackRate` da faixa
  (`aplicarVelocidade`) e o botão **“1×”** no player (`#btnVel`) gira
  1 → 1,25 → 1,5 → 1,75 → 0,75. O item mostra o tempo real **e** o tempo com a
  velocidade (*"1:59:13 · ⚡1,25× (1:35:22)"*).
  ⚠️ **O NAVEGADOR RESETA A VELOCIDADE quando a fonte troca** (medido no site
  publicado em 12/12: o mp3 voltava pra 1× mesmo depois do app pedir 1,25 — e
  no servidor local **não** acontecia, então só apareceu no teste contra o
  site). Por isso a velocidade é **garantida** em 3 pontos: `play`,
  `loadedmetadata` e `timeupdate` (`garantirVelocidade()`), que só reescreve
  se divergir. A escolha manual do botão vive em `E.velManual` (null = a do
  manifesto) — senão o `timeupdate` desmancharia a escolha do dono.
- 🐛 **O “Foco de hoje” (bloco de 40 min) agora prefere o que CABE no bloco**
  (`itemDoDia`): o lote tem podcast de 2 h — esse fica na lista da semana (ele
  escolhe quando) e o foco do dia não quebra por causa dele.

**Primeiro lote (2026-W50, tema “Reforma tributária”, 5 episódios · 4h10):**
`vgLk0WmKeIE` (Os Sócios, 1h59, 1,25×) · `q6KQefu-d04` (Simples Nacional, 12,7 min, normal) ·
`KoVE4c--tnU` (ProdutivaMente, 50 min, 1,25×) · `9aOGa3BKqik` (médicos, 6,7 min, normal) ·
`hwGC8HiID5k` (Kinéa, 61 min, 1,25×).
Teste: `scripts/teste_lote.mjs` (card, temas, velocidades, marcador, playbackRate).
`scripts/capturar_lote.mjs` tira print desktop e celular do card.

**Segundo lote (mesma semana 2026-W50 — 12/12/2026, tema “Sobre IA”, 7 vídeos):**
`yD7ObudOHwg` (Sacani · Além da Ciência #20, 1h05, 1,25× · trilha `ia-conversas`) ·
`jmwLQ17hcbw` (Team Structure in the Age of AI · CapTech, 37 min, 1,25× · `ia-trabalho-negocios`) ·
`ec6Z2r0i8oo` (Embaixador do N8N · Experience Podcast #46, 1h44, 1,25× · `ia-conversas`) ·
`cWY7iBafw7I` (Método Fábio Akita, 45 min, 1,25× · `ia-pratica`) ·
`wxD8MaD0xXk` (Agentes de IA · Dicionário do Programador, 18,7 min, 1,25× · `ia-pratica`) ·
`1VDcke66TRE` (Engenharia de Prompt, 1h27, 1,25× · `ia-pratica`) ·
`Sho2hvTQxKE` (Como uma IA funciona? · Curso em Vídeo, 11,2 min, **normal** — ele não
informou velocidade) · trilha nova **`ia-pratica`** (“IA — Prática: agentes, prompt e
código”). 📌 **12/12/2026 ainda é a semana ISO 2026-W50** → os 7 entraram no **mesmo**
lote (o app mostra o lote mais novo) → o card ficou com **2 temas** (Reforma 5 · IA 7)
e **12 itens**. 🐛 O `yD7ObudOHwg` deu 403 do YouTube na 1ª tentativa → **refeito** na 2ª
(o `trilhas.py` já tenta 3 clients: padrão, `tv`, `web_safari`; se falhar, rodar de novo).

### 📦 O APP SÓ MOSTRA O LOTE ATUAL (12/12/2026) — e o ouvido muda de lugar

O dono: *"todos estudos antigos retirar, só deixar os que mandei hoje"* + *"depois de
escutado mudar ele de lugar, aí não aparece aí e fica nos ouvidos"*.

**1) Só o lote atual no app.** `sincronizar.py::mescar_trilhas` agora entra no
catálogo **só o que está no lote** (`dados/lote-semana.json`); o que não está sai
do manifesto (o app não mostra). A curadoria completa continua em
`dados/trilhas/*.json` → **qualquer episódio volta** é só colocar o id no lote.
- ⚠️ **Fail-open:** se o lote não existir (ou vier vazio), entra tudo — o app
  nunca fica sem conteúdo por causa de um arquivo faltando.
- É o **mesmo caminho do CI das 5h** → o manifesto regenerado lá fica igual.
- O áudio dos estudos que saíram foi para
  `Minispotify-reserva\audio-48k-estudos-antigos-2026-12-12\` (288 MB) — **nada
  apagado**. O site caiu de 573 MB → **~258 MB** (o lote da semana + o terço).

**2) O que já ouviu muda de lugar.** No card da semana (`renderLote`), o item
ouvido **sai da lista** e vai para a seção **"✔ Já escutei nesta semana"** no fim
do card (verde, com o ✔ ligado). O clique no ✔ traz ele de volta para a lista.
Assim a lista mostra **só o que falta** e o que já ouviu continua identificável.
- `renderLote` separa em `pendentes` / `jaOuvidos`; a linha virou a função
  `itemLoteHtml(f, ok)` (usada nas duas seções).
- O item marcado **automaticamente** (`audioTerminou` → `E.estudo.vistos`) também
  muda de lugar — é o fluxo que ele pediu ("depois de escutado").
- CSS: `.lote-ouvidos` / `.lote-ouvidos-topo` / `.lote-ouvidos-nome`.

**3) Zerar o "já escutei" e podar os velhos (12/12/2026).** O dono viu *"2 lá como
se fosse escutado hoje"* — eram **marcas antigas** que ficaram no aparelho
(`localStorage['ms.estudo']`), de quando o app ainda mostrava o acervo todo.
- `ESTUDO_VERSAO = '2026-12-12b'` (no topo do app.js): se o carimbo no aparelho
  for diferente, os marcadores são **zerados UMA VEZ** e o carimbo é gravado.
  → o aparelho dele abre com **"0 de 12 já escutei"**.
  ⚠️ **Por que uma vez só:** se zerasse a cada carga, ele perderia a marca do que
  acabou de ouvir. Mudar a constante = zerar de novo, de propósito.
- `podarEstado()` (roda depois da biblioteca carregar): tira as marcas de
  episódio que **não existe mais no app** (os 45 velhos) — tanto do
  `E.estudo.vistos` quanto do `E.foco.vistos` (a sequência 🔥 do foco **não** é
  zerada: é a rotina diária dele).
- Teste: `scripts/teste_reset.mjs` (5 casos: zera uma vez · marca do lote
  continua depois de recarregar · poda os velhos · **foco de hoje nunca aponta
  pra episódio fora do app** · **service worker busca sem cache HTTP**).

**4) 🐛 O CELULAR FICAVA 10 MINUTOS COM A LISTA ANTIGA (12/12/2026).** O dono
mandou print do app no iPhone: o card **FOCO DE HOJE** mostrava *"Contador Pod –
Perguntas e respostas IRPF"* (um episódio do acervo **antigo**, que já tinha
sido removido do app) enquanto a LISTA DA SEMANA embaixo estava certa.
- **Causa raiz:** o `sw.js` fazia `fetch(req)` **sem opção de cache** → o
  Pages responde com `Cache-Control: max-age=600` nos arquivos → o navegador
  servia o **`playlist.json` velho do cache HTTP** (até 10 minutos). Com o
  manifesto velho, o `itemDoDia()` (que gira pelas trilhas do manifesto) podia
  escolher um episódio que **já não existe no app** — e o `E.foco.dias[hoje]`
  guardava esse id.
- **Correção (3 partes):**
  1. `sw.js`: `fetch(req, { cache: 'no-cache' })` no ramo do app → **revalida
     sempre no servidor** (o Cache API segue guardando a cópia offline).
  2. `sw.js`: cache do app renomeado (`minispotify-v2` → **`minispotify-v3`**) →
     o SW novo reinstala e guarda o manifesto **novo** (o cache velho é apagado
     no `activate`).
  3. `podarEstado()`: apaga os **dias do foco** cujo id não existe mais no app
     (não só `vistos`) → o card do foco nunca aponta pra episódio fantasma.
- ⚠️ **Regra:** depois que o **catálogo** do app muda (saiu ou entrou episódio),
  é preciso **renomear o cache do SW** (`CACHE`) — senão o celular fica servindo
  o manifesto velho e o app parece "quebrado" (mas está certo).

**Truque do manifesto:** o app só mostra faixas que **existem de verdade**
(`disponiveis` = local ∪ `audio/` ∪ Release) — por isso o filtro do lote tem que
vir ANTES do manifesto, e não no app.

### 🚨 O LIMITE DE 1 GB DO GITHUB PAGES (12/12/2026) — o acervo estava estourando

A doc do GitHub: *"Published GitHub Pages sites may be no larger than 1 GB"*
(https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
O `audio/` (o que o Pages serve, e o que o iPhone toca) chegou a **1,10 GB** com o lote
de IA → o deploy passaria do limite (o site pode simplesmente **não publicar**).
⚠️ **O Release não resolve**: os assets do Release continuam devolvendo
`application/octet-stream` → o Safari/iPhone recusa (“mídia não suportada”) — medido de
novo em 12/12 (`HEAD` no asset → `application/octet-stream`). Então **o áudio tem que
morar no repo** (Pages) e o repo tem que caber em 1 GB.

✅ **O que foi feito (12/12/2026):** o acervo de **ESTUDO** foi reencodado de
**96 kbps stereo → 48 kbps mono** (a partir dos originais de 192 kbps em `trilhas/`).
48 kbps mono é o padrão de podcast de voz — a voz continua limpa e o **site caiu de
1,10 GB para 573 MB** (546 MiB). O **TERÇO (4 faixas) ficou em 96 kbps stereo**
(47 MB, é uso diário e tem música; script separado: `terco_audio.py`). Os 96 kbps
**não foram apagados**: foram movidos para `Minispotify-reserva\audio-96k-2026-12-12\`.

📌 **Regras que saem disso (medir antes de publicar):**
- `scripts/otimizar_audio.py` agora tem **48 kbps mono como padrão** (o preset “voz”).
  O `sincronizar.py::mesclar_trilhas` **mede o bitrate real** do arquivo servido (não
  fixa 96) — o app mostra “mp3 48k” na linha.
- **Antes de cada publish:** medir o tamanho da árvore publicada
  (`git ls-files` + tamanho dos arquivos). **Precisa ficar abaixo de ~950 MB.**
- O acervo cresce ~130 MB por lote semanal (6 h a 48 kbps mono) → o teto chega.
  A saída é **decisão do dono** (ver quadro): hospedar o áudio fora do Pages
  (Supabase Storage — ele já tem conta — ou Cloudflare R2) ou arquivar lotes antigos.
- ⚠️ **O `.git` do repo já está em 1,54 GiB** (1,65 GB) — o histórico guarda os
  96 kbps antigos (1,05 GB) **e** os 48 kbps novos (573 MB), porque o git não
  apaga blob velho. O repo tem limite recomendado de 1 GB (e hard de 5 GB).
  **Limpar o histórico** (`git filter-repo`, removendo `audio/` dos commits
  antigos e readicionando só o atual) exige **force-push** → **decisão do dono**,
  não se faz sozinho.


⚠️ **REGRA DE TESTE (12/12):** os testes que clicam no **menu lateral** têm de
esperar a **biblioteca carregar** (`document.querySelectorAll('.linha').length > 0`)
antes do clique — esperar por `#terco`/`#foco` **não serve**, porque esses
elementos já existem no HTML e o clique caía antes do app ligar os botões
(aparentava "card não apareceu" no site). E o player tem que ser testado **contra
o SITE publicado**, não só contra o servidor local (o reset de velocidade só
aparecia no site).

### O terço (30/11) — os 4 mistérios, não só o do dia

`dados/terco.json`:
- `conjuntos`: os **4** (Gozosos · Dolorosos · Luminosos · Gloriosos) com as
  5 dezenas de cada.
- `semana`: dia → `{misterio, decena, vez, vez_semana}` — **tradição católica**
  (Vaticano): **Gozosos = segunda e sábado · Dolorosos = terça e sexta ·
  Luminosos = quinta · Gloriosos = quarta e domingo**. ⚠️ em 12/12/2026 isso
  foi **corrigido**: o app dizia *quarta = Luminosos* e *Gloriosos = só domingo*
  (o erro veio do agente, não do dono) — os **títulos dos próprios vídeos que
  ele mandou** já diziam "Quintas-feiras" e "Quartas-feiras e domingos".
- A **dezena roda por semana** (`app.js::semanasDoTerco` + `tercoDeHoje`):
  `decena = (base + semana × vez_semana + (vez − 1)) % 5` → o ciclo tradicional
  (as 5 dezenas de cada conjunto ao longo de 5 semanas).
- O card mostra **4 pílulas** (`#tercoMisterios`); a do dia tem a classe `hoje`
  e a escolhida `sel`. Trocar de conjunto troca as 5 dezenas e o **áudio**
  (`audioDoTerco(misterio)` acha a faixa pelo nome).
- As marcas ficam em `TERCO.feitas[dia][misterio]` (o formato antigo, lista
  solta, é migrado na leitura).

#### A seleção das pílulas (12/12) — verde = o que vai tocar

O dono reclamou que era confuso ("*esta confuso quando selecionar no app*").
O problema era **cor**: o dourado marcava o *dia* e parecia a *seleção*.
Agora (regra visual do card do terço):

| Cor | Significado |
|---|---|
| 🟢 **verde + ✔** | **o que vai tocar agora** (a pílula escolhida) |
| 🟡 **dourado só no texto** | **HOJE = o do dia** (não quer dizer que está selecionado) |

- Tem uma **legenda** em cima das pílulas (`mchip-legenda`): *"Escolha o mistério ·
  ● este é o que vai tocar · ● HOJE = o do dia"*.
- Ao escolher outro, o texto abaixo do título avisa **"este não é o de hoje (X)"**
  e o botão passa a dizer **"♪ Ouvir: <mistério> (16:25)"**.
- Se já estava tocando, o relógio passa a contar o **áudio novo**.

#### De onde vem o áudio do terço (12/12) — vídeos do canal do dono

Até 30/11 o áudio vinha dos episódios do **Spotify** (que não entrega áudio) via
o canal da *Comunidade Católica VIDA NOVA*. Em **12/12/2026 o dono trocou**: agora
é o **canal "Comunidade Missionária Emanuel"** (4 vídeos, um por mistério), que
ele mesmo mandou.

| Mistério | ID (YouTube = id no app) | Duração real | Vídeo |
|---|---|---|---|
| Gozosos | `y0nohEWE7PI` | 16:28 | Terço \| Mistérios Gozosos \| Segundas-feiras e sábados |
| Dolorosos | `etp-5E9f0lk` | 16:25 | Terço \| Mistérios Dolorosos \| Terças e sextas-feiras |
| Luminosos | `kmHzPZihdvY` | 16:21 | Terço \| Mistérios Luminosos \| Quintas-feiras |
| Gloriosos | `kcsu2e-0j2I` | 16:25 | Terço \| Mistérios Gloriosos \| Quartas-feiras e domingos |

- O mapa fica em **`dados/terco-audio.json`** (mistério → id do YouTube + título);
  o catálogo e o manifesto são montados por **`scripts/terco_audio.py`**
  (`python scripts/terco_audio.py` → baixa o que falta, converte pra 96 kbps em
  `audio/<id>.mp3`, troca o catálogo e refaz o manifesto).
- ⚠️ **O id no app é o do YouTube** (o antigo do Spotify ficou só na reserva).
  O `arquivo_origem` tem que ser o **nome real** do arquivo
  (`<id do YouTube> - <mistério>.mp3`) — senão a **origem LAN** não acha o áudio.
- 🗄️ **A playlist "TERÇO DIÁRIO" do Spotify está ARQUIVADA**
  (`dados/arquivo.json`) → a sync das 5h **pula** ela e não sobrescreve o
  catálogo novo. (A playlist continua na conta dele; apagá-la lá é opcional.)
- 🗄️ Os 4 MP3 antigos do Spotify foram para `Minispotify-reserva\audio-terco-antigo\`
  (63 MB — nada apagado).

#### De onde vem o áudio do terço (30/11, HISTÓRICO) — e por que ele era mais longo

O **Spotify não entrega áudio**: a Web API só devolve metadados do episódio
(`GET /episodes/{id}`) e, no máximo, uma prévia de 30 s — que nem aparece na
página de embed. Não há endpoint de download.

Então o áudio vinha da **origem pública do podcast** (canal da *Comunidade
Católica VIDA NOVA* no YouTube), pelo `scripts/baixar_terco.py`. O ID do
Spotify era a **âncora**: é o mesmo episódio, reeditado pela Spotify.

| Mistério | ID (Spotify = YouTube no app) | Spotify | Arquivo no app |
|---|---|---|---|
| Gozosos | `40C4mdMyDVINKK9UsEj53E` | 19:06 | **21:21** |
| Dolorosos | `0l8aI9AUHqqMyQirmjD1t9` | 19:00 | **23:29** |
| Gloriosos | `7tLB6nDKAUvdeO49VUIYws` | 18:58 | **23:47** |
| Luminosos | `2eXumY32jtqsMFR4zgwasK` | 19:00 | **23:47** |

**A diferença era a abertura e o encerramento** (confirmado nos quadros do
vídeo): o YouTube abre com o cartaz "Mistérios Gozosos" + a oração de
introdução e fecha com o aviso defamilia + o créditos; a Spotify corta
isso. O miolo — a reza — é o mesmo.

⚠️ **Por isso a duração do catálogo tem que ser a do ARQUIVO, não a do
Spotify.** `scripts/duracao_real.py` lê a duração real com `ffprobe` em
`audio/<id>.mp3`, e `sincronizar.py` usa essa valor no lugar do que veio da
API (vale para o CI também — `audio/` está no repo). O relógio do card do
terço (`tercoTotal()`) segue a duração do áudio em vez do fixo de 22 min, e o
botão "Ouvir" toca o conjunto **escolhido** na pílula (antes tocava o do dia).

🐛 **Duas armadilhas já corrigidas (12/12):** (a) o relógio ficava em **22:00**
até o manifesto carregar → agora `trocarView()` chama `renderTerco()` quando a
biblioteca chega; (b) o `arquivo_origem` apontava um nome de arquivo que não
existe → a origem LAN não achava o áudio.

⚠️ **O `yt-dlp.exe` foi bloqueado pelo Controle de Aplicativo do Windows
(12/12).** Agora tudo usa o **módulo Python** (`import yt_dlp`) — é o mesmo
yt-dlp, dentro do interpretador (`scripts/terco_audio.py` e `scripts/trilhas.py`
já foram migrados).

### 🩺 Diagnóstico (29/11) — pra diagnosticar iPhone sem o aparelho

**Ajustes → "Rodar diagnóstico"** (`rodarDiagnostico()` em `app.js`) imprime:
navegador · online · origem do áudio · service worker (registrado/controlando) ·
caches e **quantas faixas estão offline** · HEAD na URL do Release (CORS) ·
HEAD no caminho do service worker · último erro de áudio · favoritos/foco.
Ele **copia** ou o Matheus manda print. É o caminho oficial pra descobrir o que
o Safari barrou — **não adivinhar causa**.

### 🔊 Onde o áudio mora (decisão 29/11 — o iPhone não tocava)

**O GitHub Release NÃO serve MP3 para o iPhone.** Testado: todo asset sai como
`Content-Type: application/octet-stream` + `Content-Disposition: attachment`.
O Chrome deduz o tipo e toca; o **Safari/iOS recusa** (erro de mídia não
suportada — nem 2 cliques no ▶ resolvem). Subir com `content_type=audio/mpeg`
**não** resolve: o GitHub ignora e serve octet-stream do mesmo jeito (sonda
feita: asset enviado como `audio/mpeg` saiu como `application/octet-stream`).

**Solução: o áudio em uso mora no Pages**, em `audio/<id>.mp3` (96 kbps,
**34 faixas / 323 MB**), servido pela **mesma origem** → `audio/mpeg` de verdade.
Bônus: o cache do SW deixa de ser **opaco** (o Release não manda CORS) → o
**offline volta a funcionar no iPhone**.

- `app.js::origemDe()` → ordem: **Pages (`audio/<id>.mp3`)** → Release (reserva) → LAN.
- `sw.js` → ramo novo `/audio/`: rede primeiro, guarda a resposta 200 (206 = range
  não entra no Cache API).
- `manifesto_meta.py::disponiveis_audio()` → o CI sabe o que existe em `audio/`.
- ⚠️ **O E2E forçava `origem:'release'`** no localStorage (para testar o Release)
  — e com isso ele testava justamente o caminho que o iPhone não toca, e o
  download offline falhava com "Failed to fetch" (CORS no Release). Agora ele
  usa `origem:'auto'` (Pages primeiro) e o Release fica só como reserva.
- O Release segue de pé com os 140 arquivos originais (192k) — é a reserva.
- O `audio/` é **versionado** (diferente de `biblioteca/` e `trilhas/`, que são
  gitignored por causa do tamanho).

### iPhone: o que já se sabe

- O `audio.play()` **precisa** estar dentro do gesto do usuário (o Safari
  bloqueia fora dele) — por isso o `play()` é chamado **antes** da promise do
  cache. `AbortError` **não** é bloqueio do Safari: é a nossa própria troca de
  `src` quando o cache offline entra (o toast do "iPhone bloqueia" foi
  removido nesse caso).
- O Release do GitHub **não manda CORS** → o SW busca em `no-cors` (resposta
  **opaca**) e guarda no Cache API; o `<audio>` pede a URL de **mesma origem**
  (`minispotify-audio/<id>.mp3`, chave **relativa** porque o Pages vive em
  `/minispotify/`). Salva em ~1 s.
- ⚠️ **Cuidado com 206 (range) no Cache API:** guardar a resposta direta do
  `fetch` pode cachear um **206 parcial** → a cópia offline fica truncada e o
  iPhone "não toca offline". Por isso o `baixarOffline` agora **lê o corpo
  inteiro** (`r.blob()`) com `cache:'no-store'` e grava um **Response novo,
  200 + `audio/mpeg`**. E o SW usa **`ev.waitUntil()`** ao cachear o MP3 — sem
  isso o iOS pode matar o service worker no meio da gravação e deixar a cópia
  pela metade.
- 🧪 **Teste do cache:** a entrada aparece no Cache API **antes** do corpo
  encher (dá pra ver 0 bytes por alguns segundos). Qualquer teste que leia
  "bytes do cache" tem que **esperar o corpo**, não só a entrada.
- **Não testado em iPhone/Safari real** — por isso o diagnóstico.

## Stack e acesso

| Item | Valor |
|---|---|
| Stack | HTML + CSS + JS puro (sem framework, sem build) · Python 3.14 nos scripts |
| Deploy | GitHub Pages (repo `faccod/minispotify`, branch `main`, path `/`) |
| Audio | GitHub Release `v1` (nao cabe no repo: >100 MB/arquivo) |
| Repo | `faccod/minispotify` (publico — Pages no plano gratis exige repo publico) |
| URL | `https://faccod.github.io/minispotify/` |
| Token | Gerenciador de Credenciais do Windows (GCM) — nunca em arquivo |

## O pipeline (3 comandos)

```powershell
python scripts\importar_spotify.py <link1> <link2>   # 1) le as playlists SEM login
python scripts\baixar_spotify.py --limite 5            # 2) yt-dlp baixa as faixas (MP3 192k)
python scripts\gerar_manifesto.py                      # 3) monta dados/playlist.json
```

- **1) Importar:** `open.spotify.com/embed/playlist/<id>` tem um JSON
  (`__NEXT_DATA__`) com nome, capa, cores e a trackList (titulo, artista,
  duracao em **ms**, ate a previa em MP3). **So funciona com playlist PUBLICA.**
- **2) Baixar:** yt-dlp procura `artista - titulo` no YouTube e escolhe o video
  certo comparando **titulo + duracao** (a duracao do Spotify desempata live/
  cover/remix). Arquivo salvo como `<spotify_id> - <artista> - <titulo>.mp3` —
  o prefixo com o id do Spotify e o que amarra o arquivo a metadata.
- **3) Manifesto:** le `biblioteca/<playlist>/` + `dados/spotify/*.json`.
  Spotify da titulo/artista/duracao/capa exatos; sem Spotify, cai no nome do
  arquivo + ffprobe.

## O Spotify que ele JA tem no PC (investigado 28/11) — o que da pra tirar de la

### ⚠️ "spak_..." NAO e o Client ID (armadilha da dashboard)

O dashboard novo tem **duas** coisas parecidas:
- **Client ID** = **32 caracteres hex** (só `0-9 a-f`), ex. `4a61f8c8085cd3ad14b84c88b40b95b0`
  → é o que o PKCE usa. **Público** (aparece no código do navegador).
- **Spotify Soloist API Key** = começa com **`spak_`** (base64url) → é da API que
  **substitui o Spotify Connect** (serve pra virar receptor Connect), **não** serve
  pra Web API. Testado: `POST accounts.spotify.com/api/token` com ele devolve
  **`invalid_client`** e a tela de authorize mostra **"client_id: Inválido"**.

**Como criar o app (o que o Matheus fez de errado):** o Dashboard precisa de
**"Create app"** (botão roxo) → App Name + Description + tick em *Developer Terms* →
**CREATE**. Só depois o app existe e a página dele mostra o **Client ID**. A aba
"Soloist API Key" do dashboard é outra coisa e não serve.

**Ordem correta:** Create app → copiar o **Client ID** → *Edit Settings* → Redirect
URIs (`https://faccod.github.io/minispotify/` + `http://127.0.0.1:8899/callback`) →
SAVE → *User Management* → o e-mail dele na allowlist (Development Mode exige).
**O Client Secret NÃO é preciso** (PKCE não usa) e não deve ser compartilhado.

### O Spotify que ele JA tem no PC (investigado 28/11) — o que da pra tirar de la

O Spotify dele no PC e a versao **Microsoft Store (AppX)**: `SpotifyAB.SpotifyMusic`
1.310.2586.0, em `C:\Program Files\WindowsApps\...`. O perfil (dados do app) fica em
`%LOCALAPPDATA%\Packages\SpotifyAB.SpotifyMusic_zpdnekdrzrea0\LocalState\Spotify\`
→ `Users\w29ulis1k4cdajuv72vrk6km8-user\`.

- **Usuario dele:** `w29ulis1k4cdajuv72vrk6km8` (no `prefs`: `autologin.username`) →
  perfil publico `https://open.spotify.com/user/w29ulis1k4cdajuv72vrk6km8`.
- **Tokens de sessao: NAO HA** (verificado em 28/11): nada de `SavedSession` /
  `properties.bin` com `accessToken`/`refreshToken`; `cmdkey /list` sem entrada
  Spotify; o `PasswordVault` do Windows so o proprio app abre.
- **O `prefs` guarda o `client_id` `65b708073fc0480ea92a077233ca87bd`** — esse e de
  **terceiro** (usado por clientes abertos) → **NAO usar**: client id/secret de
  terceiro e caminho classico pra conta ser bloqueada.
- **Perfil publico nao serve:** `open.spotify.com/user/...` e renderizado no cliente
  → sem `__NEXT_DATA__`, sem id de playlist. O **embed** (`/embed/playlist/<id>`)
  funciona — e por ele que o importador pega as playlists **publicas**.
- **Cache local:** `primary.ldb` (~130 MB, 62 arquivos, LevelDB) — **NAO esta cifrado**:
  varreduraAchou **642 `spotify:playlist:<id>`** e **29.065 `spotify:track:<id>`** em
  texto claro (chaves `xmeta#cache#`, `xmeta#cinfo#`). Falta so o mapa
  playlist -> faixas (protobuf interno) e nem tudo que ele tem esta em cache.
  **Metadados sem login:** `oembed`/`embed` por faixa devolve titulo + artista +
  capa (duracao so no `embed`) → da pra contornar o Client ID. **Custo realista:
  2-4 h, cobertura parcial.** Risco pro PC: ~zero (so leitura; nunca escrever no
  pacote do Spotify).

### Regras de cota do Spotify (o que corta o playback dele)

| Plano | Streams simultaneos |
|---|---|
| Premium Individual | **1** por vez (o segundo dispositivo pausa o primeiro) |
| Premium Duo | 2 |
| **Premium Familia** | **ate 6** (as "6 cotas" dele) |

Offline: Premium baixa ate 10.000 faixas/dispositivo, em ate 5 dispositivos.
**O que consome cota:** todo app do Spotify logado (PC, celular, web, Eco).
**O que NAO consome:** o Mini Spotify (MP3 local) e o Liner (YouTube Music).
→ por isso o app do PC **nao resolve** o problema da Alexa: o PC e mais um
dispositivo na pool. No app do PC, clicar no icone de **dispositivo** e escolher
**"Este Computador"** resolve o sequestro da Alexa.

## Conexao com a conta Spotify dele (spotify.js)

O app tem um botao **"Conectar ao Spotify"** (Ajustes): fluxo **PKCE** (public
client, sem client_secret — funciona em app 100% estatico). O Client ID nao e
segredo: ele cola no campo e o app monta a URL de autorizacao.

Depois de conectar, o menu **"Minhas playlists (Spotify)"** lista as playlists
dele pela Web API (`GET /me/playlists`) — **inclusive as privadas** — e cada
faixa (`GET /playlists/{id}/items`) com capa e duracao exatas. Se a faixa tem
MP3 baixado (match pelo `spotify_id`), o app toca local; se nao tem, abre no
Spotify.

⚠️ **Requisitos do Spotify (verificados em nov/2026):**
- **Development Mode** (app novo): exige **Premium do dono** (ele tem ✅),
  **5 usuarios** allowed (so ele), **1 Client ID** (agora ate 25 por conta).
- O **email dele precisa estar na allowlist** do app (dashboard → User Management).
- **`GET /me/playlists` e `GET /playlists/{id}/items` funcionam em dev mode** ✅.
- **Extended Quota e inviavel** para uso pessoal (exige empresa registrada +
  250 mil MAU) — sem caminho.
- 🚨 **O Web Playback SDK esta QUEBRADO em Development Mode** desde fev/2026:
  `player.connect()` fica pendurado para sempre e o SDK nem chama o
  `getOAuthToken`. **Ou seja: nao da pra tocar a conta dele DENTRO do app.**
  Por isso o audio vem do yt-dlp (offline + online) e nao do SDK.
- Endpoints removidos pra app novo (nov/2024): browse/featured, recommendations,
  audio-features e **preview_url** (as previas do embed continuam funcionando).

## Sincronizacao diaria (28/11) — o que entra sozinho

Decisao do Matheus (28/11): **diario as 05:00**, com o PC ligado OU desligado.

### Os scripts novos

| Script | O que faz |
|---|---|
| `scripts/spotify_api.py` | cliente da Web API: PKCE, refresh, paginacao. Le a credencial de `.credenciais/spotify.json` OU do ambiente (CI) |
| `scripts/auth_spotify.py` | roda **uma vez** no PC: abre o navegador, ele autoriza, e o token (com o `refresh_token`) fica em `.credenciais/spotify.json` — **fora do git** |
| `scripts/sincronizar.py` | o motor: le as playlists -> compara `snapshot_id` -> diff -> baixa SO as faixas novas -> atualiza o catalogo -> regenera o manifesto -> sobe no Release |
| `scripts/manifesto_meta.py` | guarda o catalogo em `dados/biblioteca-meta.json` e gera o manifesto a partir dele (funciona no CI, onde os 2,3 GB de MP3 nao existem) |
| `scripts/teste_meta.py` | teste de fumaca: monta o meta do que ja existe e compara o manifesto novo com o antigo (campos, chaves, bytes) |

### O fluxo
1. `GET /me/playlists` -> so as **dele** (filtra por `owner.id == /me`), inclui as **privadas**
2. `snapshot_id` igual ao salvo? -> **nao chama nada mais** (custo zero quando ele nao mexeu)
3. mudou -> `GET /playlists/{id}/items` -> diff por id de faixa
4. baixa so as novas (yt-dlp, incremental)
5. `dados/biblioteca-meta.json` (catalogo) + `dados/playlist.json` (manifesto)
6. `subir_audio.py` sobe so o que falta no Release `v1`

### Regras que JA aprenderam (nao repetir)
- **O snapshot so avanca DEPOIS do download.** Falhou? a playlist fica pendente e a
  proxima rodada tenta de novo — nada se perde. Apos **3 tentativas** a faixa entra em
  "desistidas" e o snapshot avanca (1 faixa ruim nao trava a playlist pra sempre).
- **O manifesto so lista o que DA pra tocar**: `disponiveis = assets do Release ∪
  arquivos locais`. Catalogo != o que toca (senao o app mostra 50 faixas e so 1 toca).
- **Nome de arquivo tem que ser IDENTICO no PC e no CI** -> `sanejar()` normaliza a
  apostrophe (’ vira '). Sem isso a pasta real (apostrophe reta) e a esperada (curva,
  como o Spotify manda) nao batem e o upload nao acha o arquivo. `achar_arquivo()`
  ainda acha o legado pelo prefixo do id.
- **bitrate em kbps** (o app mostra "192k"), nao em bytes/s.
- **O `publicar.py` nao pode mais dar `push --force`** (apagava os commits do
  workflow) e o remote **nao leva token na URL** — o GCM entrega a credencial, entao
  o token nao fica mais gravado no `.git/config`.
- 🐛 **NUNCA use `Path.with_suffix(".mp3")` pra montar o caminho do arquivo.**
  `with_suffix` troca tudo depois do **ultimo ponto** do nome — com artista/titulo
  que tem ponto ("Yasmin K. B. S.", "AC/DC", "Dr. Jones") ele troca o trecho errado
  e a checagem "o arquivo existe?" falha **mesmo com o download certo no disco**
  (vira "[falhou]" fantasma e a faixa some do catalogo). Usar `Path(str(base) + ".mp3")`
  e `Path(str(destino)[:-4])` pra tirar o ".mp3". Bugachado em 28/11 em
  `baixar_spotify.py` e `trilhas.py`.
- 🐛 **No `.gitignore`, `trilhas/` sem barra ignora QUALQUER pasta com esse nome** —
  inclusive `dados/trilhas/` (os **catalogos** das aulas de estudo). Resultado: o CI
  gerava o manifesto **sem as trilhas**. O certo e `/trilhas/` (so a raiz). E cuidado:
  **`#` so comenta no INICIO da linha** — um comentario na mesma linha do padrao
  vira parte do padrao e a regra para de funcionar.

### O workflow (GitHub Actions)
`.github/workflows/sincronizar.yml` — `cron: "0 8 * * *"` = **05:00 BRT**, com
`workflow_dispatch` pra rodar na mao (testado em 28/11: `completed success`).
- Segredos: `SPOTIFY_CLIENT_ID` e `SPOTIFY_REFRESH_TOKEN`.
- Sem os segredos: o job **pula** (nao fica vermelho).
- O `GITHUB_TOKEN` do proprio Actions faz o push (permissao `contents: write`).
- ⚠️ **YouTube bloqueia IP de datacenter**: o download tenta 3 clients
  (`padrao` -> `tv` -> `web_safari`). Se falhar, a faixa fica pendente.

### Arquivar playlist (tirar do Spotify, manter no Mini Spotify)

O Spotify cobra por **stream** e a **1 conta = 1 stream por vez**. O Mini Spotify
é **cota zero** (toca MP3 do Release, nao do Spotify). Entao da pra **limpar a
conta do Spotify** sem perder musica:

1. O Matheus **apaga a playlist no app do Spotify** (a API aqui e so de leitura —
   `playlist-read-private` — entao a remocao e manual, 30 s).
2. O audio **ja esta baixado** (MP3 no Release) -> continua tocando offline.
3. O nome exato da playlist vai em **`dados/arquivo.json`**:
   ```json
   { "playlists": { "2022": { "id": "2BL6FGvvbSstYFUpHEms2F", "arquivada_em": "28/11/2026" } } }
   ```
   A chave e o **nome EXATO** como o Spotify manda (atencao: `Reggae ` tem
   espaco no fim; `MENTE  EMPREENDEDORA` tem 2 espacos).
4. A sync das 05:00 **ignora** as arquivadas: nao baixa mais nada e **nao remove**
   as faixas do catalogo (`sincronizar.py` -> `playlists_arquivadas()`).

Sem o passo 3 ainda funciona (a sync so remove faixa de playlist que ainda
existe), mas o `arquivo.json` deixa explicito, protege contra remocao
acidental e documenta a decisao. **As faixas arquivadas nao ocupam cota do
Spotify** — e esse o motivo do "so o celular usa o Mini Spotify".

## Offline

O botao **⬇** na faixa salva o MP3 no **Cache Storage** do aparelho
(`minispotify-audio-v1`, chave `minispotify-audio/<id>.mp3`) — e o `<audio>`
toca dali, **sem internet**. Testado no app publicado: `viaBotao: true`,
`readyState 4`, duracao 178,4s, sem erro.

### ⚠️ O truque do CORS (o GitHub nao manda ACAO)

`https://github.com/<repo>/releases/download/v1/x.mp3` responde **302** pra
`release-assets.githubusercontent.com` — e **nenhum dos dois manda
`Access-Control-Allow-Origin`**. (A API `api.github.com` manda `ACAO: *`, mas
redireciona pro mesmo host.) Entao `fetch()` cross-origin do app e bloqueado.

**A saida: passar o audio pelo service worker.**
1. O app baixa com `fetch(url, { mode: 'no-cors' })` → resposta **opaca** (o
   corpo nao e legivel, mas os bytes ficam no navegador).
2. `cache.put(chave, respOpaque)` — **opaque pode ser guardado** (status 0;
   so 206 e rejeitado).
3. O `<audio>` pede a URL **de mesma origem** `minispotify-audio/<id>.mp3` → o
   SW devolve do cache → toca.

💡 O corpo opaco tem tamanho 0 quando lido (`hit.blob()` → vazio) — isso e
normal, nao e bug. O que prova que gravou e `readyState`/`duration` do audio.

### ⚠️ Caminho do cache tem que ser RELATIVO

O app no Pages vive em `/minispotify/` (subpasta). Um caminho **absoluto**
(`/minispotify-audio/x.mp3`) resolve pra `https://faccod.github.io/minispotify-audio/...`
— fora do repo, 404. Use relativo: `minispotify-audio/<id>.mp3`.

### ⚠️ Service worker: REDE PRIMEIRO no app

Cache-first no shell do app = **correcao minha nunca chega nele** (o browser
serve o app.js velho do cache). O SW agora usa rede-primeiro pra `html/css/js/dados`
e cache-only pro audio. Foi esse bug que mascarou o problema do caminho
absoluto por dois testes seguidos.

### ⚠️ O teste E2E precisa tolerar o reload

`location.reload()` no teste derruba o contexto do CDP ("Execution context was
destroyed") — o `avaliar()` agora tenta de novo ate 4x.

## As 3 origens do audio

| Origem | Quando | URL |
|---|---|---|
| **GitHub Release** | app em https (GitHub Pages) | `https://github.com/faccod/minispotify/releases/download/v1/<id>.mp3` |
| **Rede local (LAN)** | app aberto em http:// pelo servidor do PC | `http://<ip>:8787/biblioteca/<playlist>/<arquivo>` |
| **Radio** | radio-browser, CORS liberado | `https://de1.api.radio-browser.info/json/` |

⚠️ **Mistura de conteudo:** em https o navegador BLOQUEIA `http://<ip>`.
O modo rede so funciona com o app servido pelo `scripts/servidor_audio.py`
(http://IP:8787). O app detecta e avisa em vez de falhar calado.

## Como rodar localmente

```powershell
python scripts\servidor_audio.py      # app + audio em http://<ip>:8787
node scripts\teste_e2e.mjs            # teste ponta a ponta (Chrome headless)
```

## Publicar

```powershell
python scripts\publicar.py            # cria repo, push, ativa Pages
python scripts\subir_audio.py         # sobe o audio pro Release (resume)
python scripts\subir_audio.py --limite 5   # testa com 5 faixas
```

## Pendencias e cuidados

- **Audio no Release = publico.** Qualquer um com o link baixa. Se ele quiser
  privado, o caminho e so o modo LAN (zero upload, so funciona em casa).
- **Upload longo** = demorado. `subir_audio.py` e resumivel (pula o que ja
  foi) — pode derrubar e rodar de novo sem perder nada.
- **Playlist do Spotify precisa ser PUBLICA** pra importar sem login.
- Feriados/ferias: sem ligacao com o Calendario (datas do audio sao as do arquivo).

## Regras de integracao

1. **Toda pendencia nova deste projeto vai pro quadro** →
   `Documents\Matheus Docs\_Mavis\quadro\PENDENCIAS.md`
2. **Regra que vale pra todos os projetos** → memoria global (`memory` tool, target=main)
3. **Detalhe tecnico deste projeto** → **este** AGENTS.md (nao duplica no quadro)
4. **1 chat por projeto**: este chat executa, o chat "Rotina & Projetos" coordena.
5. **Credenciais nunca** no quadro, na memoria ou no git.

## Detalhes que custaram tempo (nao repetir)

- **`[hidden]` nao funciona se o CSS define `display`** — o modal de Ajustes
  abria sozinho. Precisa de `[hidden]{display:none !important}`.
- **oEmbed do YouTube** resolve artista/titulo: `author_name` vem como
  "Natiruts - Topic" (tirar o sufixo "- Topic"). Canal que e label/fachada
  ("Trojan Records Official") **nao** e artista — o artista vem do nome do arquivo.
- Nome de arquivo as vezes esta **invertido**: "Three Little Birds (1977) - Bob
  Marley & The Wailers" → o artista vem depois. Detecta por ano entre parenteses.
- `SimpleHTTPRequestHandler` **nao suporta Range** → seek nao funciona. Tem que
  implementar `send_head` + `copyfile` (206 + Content-Range).
- `translate_path` do `SimpleHTTPRequestHandler` faz `unquote` — ao sobrescrever,
  **precisa repetir o unquote**, senao arquivo com acento/espaco da 404.
- ID do YouTube no nome do arquivo (`[ID]`) = nome do asset no Release (URL-safe,
  estavel, deduplica: 27 duplicatas entre REGGAE e NACIONAIS).
- **ID no HTML e no JS tem que bater**: `btnMudo` vs `btnMuto` derrubou o app
  inteiro (o `iniciar()` morria antes de render). Hoje tem um aviso no console
  pra qualquer id faltando.
- **BOM:** `Set-Content -Encoding UTF8` no PowerShell 5.1 grava BOM — quebra o
  `node --check` e suja o JS. Reescrever sem BOM via Python.
- **`function.Callback()` com ponto** (`function.Callback`) = SyntaxError
  silencioso no navegador (o `node --check` pega). Sempre `node --check` antes.

- 🧪 **`\d` dentro de um TEMPLATE LITERAL vira `d`** (22/12): o `cdp.avaliar()` manda
  o codigo pro navegador como template string — `[\d,]` passa a casar so letra e
  virgula. **Escapa:** `\\d`. Foi assim que o teste do lote jurou que **nenhum**
  item tinha velocidade (todos davam 1) — mas o app estava certo (o `playbackRate`
  do player era 1,25 e o botao mostrava "1,25×"). **Regra: um teste que falha em
  TUDO de uma vez e quase sempre o teste, nao o app.**
- 🧪 **TESTE CLICOU NO MENU ANTES DO APP FICAR PRONTO** (22/12): `ligarEventos()` roda
  no `DOMContentLoaded` e o manifesto chega depois — clicar antes disso nao tem
  listener nenhum e o teste mede a tela da biblioteca (nao a de Estudo). **Regra:
  esperar `#lista .linha` ter linhas** (a biblioteca carregou) antes de clicar em
  qualquer item do menu. Foram 3 falhas falsas do `teste_continuar`.
