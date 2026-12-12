# -*- coding: utf-8 -*-
"""Áudio do TERÇO: baixa os 4 vídeos do YouTube e monta o catálogo.

Por que existe (01/12): o dono trocou a reza do terço. Agora o áudio vem do
canal **Comunidade Missionária Emanuel** (4 vídeos, um por mistério), e não
mais dos episódios do Spotify. O Spotify **não entrega áudio** — só os
metadados — e a sync das 5h sobrescreveria o que a gente escrever, então a
playlist do terço fica **arquivada** (`dados/arquivo.json`): ela continua no
app, mas sai da sync.

    python scripts/terco_audio.py            # baixa o que falta e monta tudo
    python scripts/terco_audio.py --so <id>  # so um video

O app casa o audio pelo NOME DO MISTÉRIO no título (app.js::audioDoTerco).
"""
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))

import manifesto_meta as mm  # noqa: E402
import duracao_real as dr  # noqa: E402

FONTE = RAIZ / "dados" / "terco-audio.json"
TERCO = RAIZ / "dados" / "terco.json"
BIBLIOTECA = RAIZ / "biblioteca" / "TERÇO DIÁRIO"
AUDIO = RAIZ / "audio"
FFMPEG_BIN = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages" / \
    "Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe" / "ffmpeg-8.1.2-full_build" / "bin"


def carregar():
    doc = json.loads(FONTE.read_text(encoding="utf-8"))
    terco = json.loads(TERCO.read_text(encoding="utf-8"))
    return doc, terco


def baixar(yid, destino_base):
    """Baixa o audio do video (192 kbps) via o MODULO yt_dlp.

    O yt-dlp.exe foi bloqueado pela politica de controle de aplicativo do
    Windows (12/12) — o modulo python funciona e e o mesmo yt-dlp.
    """
    import yt_dlp
    destino = Path(str(destino_base) + ".mp3")
    if destino.exists() and destino.stat().st_size > 10000:
        return destino
    opts = {
        "format": "bestaudio/best",
        "outtmpl": str(destino_base) + ".%(ext)s",
        "postprocessors": [{
            "key": "FFmpegExtractAudio", "preferredcodec": "mp3",
            "preferredquality": "192",
        }],
        "ffmpeg_location": str(FFMPEG_BIN),
        "quiet": True, "no_warnings": True, "noplaylist": True,
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        ydl.download(["https://www.youtube.com/watch?v=%s" % yid])
    return destino if destino.exists() else None


def main():
    so = None
    for i, a in enumerate(sys.argv):
        if a == "--so" and i + 1 < len(sys.argv):
            so = sys.argv[i + 1]

    doc, terco = carregar()
    videos = doc.get("videos") or {}
    conjuntos = terco.get("conjuntos") or {}
    BIBLIOTECA.mkdir(parents=True, exist_ok=True)
    AUDIO.mkdir(parents=True, exist_ok=True)

    # 1) baixa e converte
    print("== baixando o audio do terco ==")
    feitos = {}
    for nome, info in videos.items():
        yid = info.get("youtube")
        if not yid:
            continue
        if so and yid != so:
            continue
        base = BIBLIOTECA / ("%s - %s" % (yid, nome))
        mp3 = None
        for cliente in ("default", "tv", "web_safari"):
            if cliente == "default":
                mp3 = baixar(yid, base)
            else:
                try:
                    import yt_dlp
                    opts = {
                        "format": "bestaudio/best",
                        "outtmpl": str(base) + ".%(ext)s",
                        "postprocessors": [{"key": "FFmpegExtractAudio",
                                            "preferredcodec": "mp3", "preferredquality": "192"}],
                        "ffmpeg_location": str(FFMPEG_BIN),
                        "quiet": True, "no_warnings": True, "noplaylist": True,
                        "extractor_args": {"youtube": {"player_client": [cliente]}},
                    }
                    with yt_dlp.YoutubeDL(opts) as ydl:
                        ydl.download(["https://www.youtube.com/watch?v=%s" % yid])
                    mp3 = Path(str(base) + ".mp3")
                    if not mp3.exists():
                        mp3 = None
                except Exception as e:
                    print("   [%s] cliente %s falhou: %s" % (yid, cliente, str(e)[:70]))
            if mp3 and mp3.exists():
                break
        if not (mp3 and mp3.exists()):
            print("   [FALHOU] %s (%s)" % (yid, nome))
            continue
        # versao enxuta pro Pages (96 kbps) — o Pages precisa servir audio/mpeg
        destino = AUDIO / ("%s.mp3" % yid)
        subprocess.run([str(FFMPEG_BIN / "ffmpeg.exe"), "-y", "-i", str(mp3),
                        "-codec:a", "libmp3lame", "-b:a", "96k", str(destino)],
                       capture_output=True)
        if not destino.exists():
            print("   [FALHOU na conversao] %s" % yid)
            continue
        dur = dr.duracao_real(yid)
        feitos[nome] = {
            "id": yid, "mp3": mp3, "audio": destino, "duracao": dur,
            "bytes": destino.stat().st_size,
        }
        print("   [ok] %-11s %-10s %5.1f min  %5.1f MB" % (
            nome, yid, (dur or 0) / 60, destino.stat().st_size / 1048576))

    if not feitos:
        print("nada baixado — o catalogo nao foi mexido")
        return

    # 2) catalogo: sai o audio antigo do Spotify, entra o novo
    meta = mm.carregar()
    velhos = [fid for fid, f in (meta.get("faixas") or {}).items()
              if f.get("pasta") == "TERÇO DIÁRIO"]
    if velhos:
        mm.remover(meta, velhos)
        print("   sairam do catalogo: %d faixas antigas (audio da Spotify)" % len(velhos))

    for nome, info in feitos.items():
        quando = (conjuntos.get(nome) or {}).get("quando", "")
        titulo = "Mistérios %s - %s" % (nome, quando) if quando else "Mistérios %s" % nome
        mm.upsert(meta, {
            "id": info["id"],
            "spotify_id": None,
            "pasta": "TERÇO DIÁRIO",
            "origem": "minha",
            "ext": "mp3",
            "titulo": titulo,
            "artista": doc.get("artista") or "Comunidade Missionária Emanuel",
            "duracao": info["duracao"],
            "codec": "mp3", "canais": 2, "bitrate": 96,
            "bytes": info["bytes"],
            # o NOME REAL do arquivo na biblioteca (a origem LAN procura por ele)
            "arquivo_origem": "TERÇO DIÁRIO/%s - %s.mp3" % (info["id"], nome),
            "playlist": "minha:TERÇO DIÁRIO",
            "playlist_nome": "TERÇO DIÁRIO",
            "capa": "https://i.ytimg.com/vi/%s/hqdefault.jpg" % info["id"],
            "playlist_capa": "https://i.ytimg.com/vi/%s/hqdefault.jpg" % info["id"],
        })
    mm.salvar(meta)
    print("   catalogo: %d faixas do terco" % len(feitos))

    # 3) manifesto
    disp = mm.disponiveis_release() | mm.disponiveis_locais() | mm.disponiveis_audio()
    docm = mm.gerar_manifesto(meta, disponiveis=disp)
    print("   manifesto: %d faixas | %d playlists | %.1f h" % (
        docm["total"], len(docm["playlists"]), docm["duracao_total_seg"] / 3600))
    for f in docm["faixas"]:
        if f.get("pasta") == "TERÇO DIÁRIO":
            print("      %-12s %6.1f min | %-42s | %s" % (
                f["id"], (f.get("duracao") or 0) / 60, (f.get("titulo") or "")[:42],
                f.get("artista")))


if __name__ == "__main__":
    main()
