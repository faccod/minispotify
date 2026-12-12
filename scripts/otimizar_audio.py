# -*- coding: utf-8 -*-
"""Gera a copia OTIMIZADA do audio de estudo em `audio/` (96 kbps).

Por que: o GitHub Release devolve MP3 como `application/octet-stream` -> o
Safari/iPhone recusa ("midia nao suportada"). O Pages serve `.mp3` como
`audio/mpeg` de verdade (mesma origem), entao o acervo EM USO mora em
`audio/<id>.mp3`, versionado no repo.

Este script pega os MP3 baixados em `trilhas/<pasta>/` (192 kbps, fora do
repo) e grava a versao enxuta em `audio/<id>.mp3`.

    python scripts/otimizar_audio.py                    # 48 kbps mono (padrao: voz)
    python scripts/otimizar_audio.py --bitrate 96        # mais qualidade, mais peso
    python scripts/otimizar_audio.py --so <id>          # so uma faixa

POR QUE 48 kbps MONO (12/12/2026): o acervo de ESTUDO e FALA (podcast),
e o GitHub Pages tem limite de 1 GB pro site publicado ("Published GitHub
Pages sites may be no larger than 1 GB"). Com 96 kbps stereo o acervo
estourou o limite (1,10 GB). 48 kbps mono e o padrao de podcast: a voz
continua limpa e o site cabe. O TERCO (4 faixas) fica em 96 kbps stereo
(script separado: terco_audio.py).

NAO apaga nada: o original 192 kbps continua em `trilhas/`.
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FONTE = RAIZ / "trilhas"
DESTINO = RAIZ / "audio"

sys.path.insert(0, str(Path(__file__).resolve().parent))
import baixar_spotify as bs  # noqa: E402

FFMPEG_BIN = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages" / \
    "Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe" / "ffmpeg-8.1.2-full_build" / "bin"


def achar_ffmpeg():
    if (FFMPEG_BIN / "ffmpeg.exe").exists():
        return str(FFMPEG_BIN / "ffmpeg.exe")
    achado = shutil.which("ffmpeg")
    if achado:
        return achado
    raise SystemExit("ffmpeg nao encontrado")


def catalogo():
    """id -> (arquivo local, caminho de origem, titulo)."""
    idx = {}
    pasta = RAIZ / "dados" / "trilhas"
    if not pasta.exists():
        return idx
    for arq in sorted(pasta.glob("*.json")):
        try:
            doc = json.loads(arq.read_text(encoding="utf-8"))
        except Exception:
            continue
        grupo = doc.get("nome") or arq.stem
        # a PASTA no disco usa o sanejar() (o mesmo do trilhas.py) — sem isso
        # nao acha "Tributario — Reforma tributaria (CBSIBS)" (sem parenteses)
        pasta = bs.sanejar(grupo, 60)
        for f in doc.get("faixas", []):
            nome = f.get("arquivo") or ("%s - %s - %s.mp3" % (
                f["id"], f.get("artista", ""), f.get("titulo", "")))
            idx[f["id"]] = (FONTE / pasta / nome, "%s/%s" % (pasta, nome), f.get("titulo", ""))
    return idx


def main():
    args = sys.argv[1:]
    # 48 kbps MONO = o preset "voz" do projeto (fala) e o que cabe no Pages.
    bitrate = 48
    mono = True
    for i, a in enumerate(args):
        if a == "--bitrate" and i + 1 < len(args):
            bitrate = int(args[i + 1])
        if a == "--mono":
            mono = True
    so = None
    for i, a in enumerate(args):
        if a == "--so" and i + 1 < len(args):
            so = args[i + 1]

    ffmpeg = achar_ffmpeg()
    DESTINO.mkdir(exist_ok=True)
    idx = catalogo()
    if not idx:
        raise SystemExit("nenhuma trilha em dados/trilhas/")

    feitos = pulados = 0
    total_antes = total_depois = 0
    for vid, (local, origem, titulo) in sorted(idx.items()):
        if so and vid != so:
            continue
        if not local.exists():
            print("   [sem arquivo] %s (%s)" % (vid, titulo[:40]))
            pulados += 1
            continue
        destino = DESTINO / ("%s.mp3" % vid)
        if destino.exists() and destino.stat().st_size > 10000:
            print("   [ja existe] %s" % vid)
            continue
        cmd = [ffmpeg, "-y", "-i", str(local),
               "-codec:a", "libmp3lame", "-b:a", "%dk" % bitrate]
        if mono:
            cmd += ["-ac", "1"]
        cmd += [str(destino)]
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0 or not destino.exists():
            print("   [falhou] %s: %s" % (vid, (r.stderr or "")[-120:].replace("\n", " ")))
            pulados += 1
            continue
        antes = local.stat().st_size
        depois = destino.stat().st_size
        total_antes += antes
        total_depois += depois
        feitos += 1
        print("   [ok] %-12s %5.1f MB -> %5.1f MB  %s" % (
            vid, antes / 1048576, depois / 1048576, titulo[:40]))

    print("")
    print("convertidas: %d | puladas: %d | %.1f MB -> %.1f MB (%.0f%% menos)" % (
        feitos, pulados, total_antes / 1048576, total_depois / 1048576,
        (100 - 100 * total_depois / total_antes) if total_antes else 0))
    print("pasta audio/ com %d arquivos, %.1f MB" % (
        len(list(DESTINO.glob("*.mp3"))),
        sum(f.stat().st_size for f in DESTINO.glob("*.mp3")) / 1048576))


if __name__ == "__main__":
    main()
