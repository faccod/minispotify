# -*- coding: utf-8 -*-
"""Roda o ffprobe no arquivo de audio/<id>.mp3 e devolve a duracao real.

Por que: o Spotify devolve a duracao do EPISODIO (que e um corte), mas o
arquivo que o app toca (do canal da comunidade no YouTube) e a versao
COMPLETA. A duracao do manifesto tem que ser a do arquivo que toca.
"""
import subprocess
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FFBIN = Path(r"C:\Users\Matheus\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1.2-full_build\bin")

_cache = {}


def ffprobe():
    if (FFBIN / "ffprobe.exe").exists():
        return str(FFBIN / "ffprobe.exe")
    import shutil
    return shutil.which("ffprobe")


def duracao_real(faixa_id, pasta=None):
    """Duracao (s) do MP3 em audio/<id>.mp3. 0 se nao der pra ler."""
    if faixa_id in _cache:
        return _cache[faixa_id]
    exe = ffprobe()
    val = 0.0
    if exe:
        base = Path(pasta) if pasta else (RAIZ / "audio")
        mp3 = base / ("%s.mp3" % faixa_id)
        if mp3.exists():
            try:
                r = subprocess.run([exe, "-v", "error", "-show_entries", "format=duration",
                                    "-of", "csv=p=0", str(mp3)],
                                   capture_output=True, text=True, timeout=30)
                val = round(float(r.stdout.strip()), 1)
            except Exception:
                val = 0.0
    _cache[faixa_id] = val
    return val
