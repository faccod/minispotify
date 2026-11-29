# -*- coding: utf-8 -*-
"""Baixa as faixas das playlists do Spotify (importadas) como MP3, igual o Radio Loja fez.

Mesma ferramenta do Radio Loja (yt-dlp), so que agora a origem e a playlist
DELE. Escolhe o video certo comparando titulo e duracao com o do Spotify,
pra nao cair em live/cover/remix quando existe a versao original.

    python scripts/baixar_spotify.py                       # todas as playlists importadas
    python scripts/baixar_spotify.py --limite 5            # testa com 5 faixas
    python scripts/baixar_spotify.py --playlist 37i9dQ...  # so uma
    python scripts/baixar_spotify.py --revogar             # rebaixa tudo

Saida: biblioteca/<playlist>/<spotify_id> - <artista> - <titulo>.mp3
O prefixo com o id do Spotify e o que amarra o arquivo a metadata (capa, duracao).
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SPOTIFY_DIR = RAIZ / "dados" / "spotify"
BIBLIOTECA = RAIZ / "biblioteca"
LOG = RAIZ / "dados" / "download-spotify.json"

YTDLP = Path(os.environ.get("LOCALAPPDATA", "")) / "Python" / "pythoncore-3.14-64" / "Scripts" / "yt-dlp.exe"
FFMPEG_BIN = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages" / \
    "Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe" / "ffmpeg-8.1.2-full_build" / "bin"


def caminho_ffmpeg():
    """No Windows usa o ffmpeg do winget; no CI (Linux) usa o do PATH."""
    if FFMPEG_BIN.exists():
        return str(FFMPEG_BIN)
    achado = shutil.which("ffmpeg")
    return achado or str(FFMPEG_BIN)

RUINS = re.compile(r"\b(live|cover|karaoke|remix|version|acoustic|instrumental|tutorial|lesson)\b", re.I)
MESMO_ANO = re.compile(r"\b(live|cover|karaoke|remix|acoustic|instrumental)\b", re.I)


SUJUBOS = {
    "’": "'", "‘": "'", "´": "'", "`": "'",
    "“": '"', "”": '"', "＂": '"',
}


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if not unicodedata.combining(c)).lower()


def sanejar(s, maximo=70):
    """Nome de arquivo/pasta seguro e DETERMINISTICO.

    As apostrofes sao normalizadas (’ vira ') porque o Spotify manda a
    curly (U+2019) e o Windows cria a pasta com a reta: sem isso, o nome
    gerado no PC e o gerado no CI ficam diferentes e o upload nao acha o
    arquivo. O mesmo nome tem que sair nas duas maquinas.
    """
    s = s or ""
    for a, b in SUJUBOS.items():
        s = s.replace(a, b)
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", s)
    s = re.sub(r"\s+", " ", s).strip(" .")
    return s[:maximo]


def achar_arquivo(pasta, nome, track_id=None):
    """Acha o arquivo da faixa: nome exato, ou (legado) qualquer um que
    comece pelo id do Spotify."""
    exato = pasta / nome
    if exato.exists():
        return exato
    if track_id:
        achados = sorted(pasta.glob("%s - *.mp3" % track_id))
        if achados:
            return achados[0]
    return None


def achar_ytdlp():
    if YTDLP.exists():
        return str(YTDLP)
    achado = shutil.which("yt-dlp")
    if achado:
        return achado
    raise SystemExit("yt-dlp nao encontrado (python -m pip install yt-dlp)")


def escolher(candidatos, faixa):
    """Escolhe o video: titulo parecidos + duracao parecida + nome do artista."""
    titulo_alvo = sem_acento(faixa["titulo"])
    artista_alvo = sem_acento(faixa["artista"].split(",")[0])
    dur_alvo = (faixa.get("duracao_ms") or 0) / 1000

    melhor = None
    melhor_nota = -1e9
    for c in candidatos:
        if not c or not c.get("id"):
            continue
        t = sem_acento(c.get("title", ""))
        dur = c.get("duration") or 0
        nota = 0.0

        # titulo: quanto o do Spotify aparece no titulo do video
        if titulo_alvo and titulo_alvo in t:
            nota += 100
        else:
            palavras = [p for p in titulo_alvo.split() if len(p) > 3]
            if palavras:
                common = sum(1 for p in palavras if p in t) / len(palavras)
                nota += 60 * common
        # artista aparece no titulo
        if artista_alvo and len(artista_alvo) > 2 and artista_alvo in t:
            nota += 40
        # duracao: quanto bate com a do Spotify
        if dur_alvo and dur:
            dif = abs(dur - dur_alvo)
            nota += max(0.0, 40 - dif / 3.0)
        # penalidade
        if MESMO_ANO.search(t):
            nota -= 120
        if "cover" in t or "karaoke" in t or "tutorial" in t:
            nota -= 200
        if c.get("channel") and sem_acento(c.get("channel")) and artista_alvo in sem_acento(c.get("channel")):
            nota += 25
        if nota > melhor_nota:
            melhor_nota = nota
            melhor = c
    return melhor


def baixar(ytdlp, video_id, destino_base, duracao_max=2400, extra=None):
    cmd = [
        ytdlp, "https://www.youtube.com/watch?v=%s" % video_id,
        "-f", "bestaudio/best",
        "-x", "--audio-format", "mp3", "--audio-quality", "192K",
        "--ffmpeg-location", caminho_ffmpeg(),
        "-o", str(destino_base) + ".%(ext)s",
        "--no-playlist", "--no-warnings", "--quiet",
        "--match-filter", "duration < %d" % duracao_max,
    ]
    if extra:
        # YouTube bloqueia IP de datacenter ("sign in to confirm") — o CI cai
        # nessa; trocar o client do extractor costuma destravar.
        cmd += ["--extractor-args", extra]
    r = subprocess.run(cmd, capture_output=True, text=True)
    mp3 = Path(str(destino_base) + ".mp3")   # sem with_suffix: nome com ponto quebra
    if mp3.exists() and mp3.stat().st_size > 10000:
        return mp3
    return None


def main():
    import yt_dlp
    ytdlp = achar_ytdlp()
    limite = None
    playlist_alvo = None
    for i, a in enumerate(sys.argv):
        if a == "--limite" and i + 1 < len(sys.argv):
            limite = int(sys.argv[i + 1])
        if a == "--playlist" and i + 1 < len(sys.argv):
            playlist_alvo = sys.argv[i + 1]
    revogar = "--revogar" in sys.argv

    arquivos = sorted(SPOTIFY_DIR.glob("*.json"))
    if not arquivos:
        raise SystemExit("nenhuma playlist importada ainda ( rode importar_spotify.py )")

    log = {}
    if LOG.exists():
        try:
            log = json.loads(LOG.read_text(encoding="utf-8"))
        except Exception:
            log = {}

    total_feito = 0
    falhas = 0
    inicio = time.time()

    for arq in arquivos:
        pl = json.loads(arq.read_text(encoding="utf-8"))
        pid = pl.get("id", arq.stem)
        if playlist_alvo and playlist_alvo != pid:
            continue
        pasta = BIBLIOTECA / sanejar(pl.get("nome") or pid, 60)
        pasta.mkdir(parents=True, exist_ok=True)
        print("")
        print("== %s (%d faixas)" % (pl.get("nome"), pl.get("total", 0)))

        for f in pl.get("faixas", []):
            if limite is not None and total_feito >= limite:
                print("   limite de %d atingido" % limite)
                return
            nome = "%s - %s - %s.mp3" % (f["id"], sanejar(f["artista"], 45), sanejar(f["titulo"], 60))
            destino = pasta / nome
            if destino.exists() and not revogar:
                continue
            if log.get(f["id"], {}).get("erro") and not revogar:
                continue

            consulta = "%s - %s" % (f["artista"].split(",")[0], f["titulo"])
            print("   [%s] %s" % (f["id"], f["titulo"][:46]))
            try:
                with yt_dlp.YoutubeDL({"quiet": True, "extract_flat": True, "no_warnings": True}) as ydl:
                    info = ydl.extract_info("ytsearch6:%s" % consulta, download=False)
                cands = [e for e in (info.get("entries") or []) if e]
                escolhido = escolher(cands, f)
                if not escolhido:
                    raise RuntimeError("nenhum candidato")
                destino_base = Path(str(destino)[:-4])   # tira o .mp3 do fim
                saida = baixar(ytdlp, escolhido["id"], destino_base)
                if not saida:
                    raise RuntimeError("download falhou")
                log[f["id"]] = {"ok": True, "arquivo": nome, "video": escolhido["id"],
                                "titulo_video": escolhido.get("title", "")}
                total_feito += 1
                decorrido = time.time() - inicio
                print("      ok: %s | %s" % (escolhido.get("title", "")[:44], escolhido["id"]))
                print("      %d faixas em %.0f min" % (total_feito, decorrido / 60))
            except Exception as e:
                falhas += 1
                log[f["id"]] = {"erro": str(e)[:160]}
                print("      [falhou] %s" % str(e)[:120])
            LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding="utf-8")

    print("")
    print("resumo: %d baixadas | %d falhas | %.1f min" % (total_feito, falhas, (time.time() - inicio) / 60))


if __name__ == "__main__":
    main()
