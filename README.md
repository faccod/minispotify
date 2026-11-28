# Mini Spotify

Player de musica pessoal do Matheus — o app que a Alexa nao interrompe.

> Memoria tecnica do projeto: [AGENTS.md](AGENTS.md)

## O que e

Um player tipo Spotify com a musica **DELE**: as playlists do Spotify dele
importadas, transformadas em MP3 e servidas por um app proprio. Roda no
celular, no tablet, no PC — e a Alexa nao manda nele.

GitHub Pages = so a interface (Pages nao roda servidor).
O audio fica num **Release** do GitHub, porque nao cabe num repo.

## O caminho (3 comandos)

```powershell
# 1) Ler as playlists do Spotify (SEM LOGIN — so precisa ser publica)
python scripts\importar_spotify.py "https://open.spotify.com/playlist/SEU_ID"

# 2) Baixar as faixas (yt-dlp, igual o Radio Loja fazia)
python scripts\baixar_spotify.py --limite 5    # testa com 5
python scripts\baixar_spotify.py               # baixa o resto (demora, mas resume)

# 3) Montar a biblioteca
python scripts\gerar_manifesto.py
```

## Como usar

### Conectar sua conta Spotify (opcional, mas é o melhor caminho)

Em **Ajustes** → cole o **Client ID** de um app gratuito seu em
developer.spotify.com (marque **só Web API**) → **Conectar ao Spotify**.

O app passa a listar **suas playlists (inclusive as privadas)** com capa e
duração exatas. As faixas que já foram baixadas tocam no app; as outras
abrem no Spotify.

> Precisa: (1) seu app no dashboard com o **seu e-mail** na allowlist
> (User Management) e (2) redirect URI `https://faccod.github.io/minispotify/`.

### Opcao 1 — modo rede local (privado, zero upload)

```powershell
python scripts\servidor_audio.py
```

Abre `http://<IP-DO-PC>:8787` no celular (o script mostra o IP certinho).
Nada sai do PC — so funciona em casa, com o PC ligado.

### Opcao 2 — GitHub Pages (funciona em qualquer lugar)

```powershell
python scripts\publicar.py      # cria o repo, sobe os arquivos, ativa o Pages
python scripts\subir_audio.py   # sobe o audio pro Release (resume se parar)
```

Depois: `https://faccod.github.io/minispotify/`

> O audio no Release fica **publico** (link aberto). Pra manter privado, use
> so a opcao 1.

### Dentro do app

| Onde | O que |
|---|---|
| **Esquerda** | Todas · Favoritas · Vistas recentemente · **Minhas playlists (Spotify)** · Radio · suas playlists (com capa) |
| **Busca** | procura por musica ou artista (ignora acento) |
| **Clique na faixa** | toca |
| **⬇** | **salva a faixa no aparelho pra ouvir sem internet** |
| **estrela** | favoritar (salva no aparelho) |
| **+** | "tocar depois" (fila) |
| **direita** | agora tocando, controles, seek, volume, fila |
| **Ajustes** | origem do audio, IP do PC, conta Spotify, exportar/importar favoritos |

Atalhos: **Espaco** toca/pausa · **s** aleatorio · **r** repetir · **← →** 5 segundos.

## Onde ficam as coisas

```
Minispotify/
├─ AGENTS.md          ← estado, stack, pendencias
├─ README.md          ← este arquivo
├─ index.html         ← estrutura
├─ style.css          ← tema escuro
├─ app.js             ← tudo: player, filas, favoritos, radio, offline, PWA
├─ spotify.js         ← conexão com a conta Spotify (PKCE + Web API)
├─ sw.js              ← service worker (app abre offline)
├─ manifest.webmanifest
├─ icons/             ← icones do PWA
├─ biblioteca/        ← OS MP3 BAIXADOS (1 pasta por playlist)
├─ dados/
│  ├─ playlist.json   ← a biblioteca montada (o app le isso)
│  ├─ spotify/        ← 1 json por playlist importada
│  └─ spotify-playlists.json
└─ scripts/
   ├─ importar_spotify.py  ← le playlist do Spotify sem login
   ├─ baixar_spotify.py    ← yt-dlp: baixa as faixas
   ├─ gerar_manifesto.py   ← monta o playlist.json
   ├─ gerar_icons.py       ← gera os icones
   ├─ servidor_audio.py    ← servidor local COM Range (seek funciona)
   ├─ publicar.py          ← repo + push + Pages
   ├─ subir_audio.py       ← upload pro Release (resumivel)
   └─ teste_e2e.mjs        ← teste ponta a ponta (Chrome headless)
```

## Testar

```powershell
node scripts\teste_e2e.mjs
```

Confere: biblioteca renderiza · audio carrega e toca · seek anda · favorito
persiste · busca filtra · service worker registra.

## Pendencias

- **As playlists do Matheus** — ele precisa mandar os links do Spotify.
- Subir o audio pro Release (longo, mas da pra parar e voltar).
- Os 2 arquivos `.webm` do Radio Loja nao tocam no iPhone (Safari). No Chrome ok.
