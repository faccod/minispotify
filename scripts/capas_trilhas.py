# -*- coding: utf-8 -*-
"""Pega a CAPA (thumbnail) de cada video das trilhas de estudo.

Sem isso as playlists de estudo aparecem com um gradiente em vez da imagem
do video. O yt-dlp devolve a thumbnail sem baixar nada (--flat-playlist).

    python scripts/capas_trilhas.py

Grava a capa em dados/trilhas/<slug>.json (cada faixa) e no documento
(cover da playlist). Depois o `sincronizar.py` leva isso para o catalogo.
"""
import json
import os
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ORIGEM = RAIZ / "dados" / "trilhas-origem.json"
CAT = RAIZ / "dados" / "trilhas"
YTDLP = Path(os.environ.get("LOCALAPPDATA", "")) / "Python" / "pythoncore-3.14-64" / "Scripts" / "yt-dlp.exe"


def ytdlp():
    if YTDLP.exists():
        return str(YTDLP)
    import shutil
    achado = shutil.which("yt-dlp")
    if not achado:
        raise SystemExit("yt-dlp nao encontrado")
    return achado


def thumbs(url):
    """id do video -> url da thumbnail (sem baixar o video)."""
    cmd = [ytdlp(), "--flat-playlist", "--playlist-items", "1-60",
           "--print", "%(id)s\t%(thumbnail)s", "--no-warnings", "--quiet", url]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    out = {}
    for linha in (r.stdout or "").splitlines():
        partes = linha.split("\t")
        if len(partes) >= 2 and partes[0].strip():
            out[partes[0].strip()] = partes[1].strip()
    return out


def main():
    if not ORIGEM.exists():
        raise SystemExit("sem %s" % ORIGEM)
    doc = json.loads(ORIGEM.read_text(encoding="utf-8"))
    mapa = {}
    for t in doc.get("trilhas", []):
        url = t.get("url")
        if not url:
            continue
        print("   capas: %s" % (t.get("nome") or t.get("slug")))
        try:
            mapa.update(thumbs(url))
        except Exception as e:
            print("      [erro] %s" % e)
    print("thumbs coletados: %d" % len(mapa))

    n = 0
    if CAT.exists():
        for arq in sorted(CAT.glob("*.json")):
            try:
                d = json.loads(arq.read_text(encoding="utf-8"))
            except Exception:
                continue
            mudou = False
            for f in d.get("faixas", []):
                # thumbnail do YouTube: a URL padrao SEMPRE existe para um id
                # valido. (o yt-dlp no modo flat devolve "NA" e nao serve)
                th = "https://i.ytimg.com/vi/%s/hqdefault.jpg" % f.get("id")
                if f.get("capa") != th:
                    f["capa"] = th
                    mudou = True
            primeira = next((f.get("capa") for f in d.get("faixas", []) if f.get("capa")), "")
            if primeira and d.get("capa") != primeira:
                d["capa"] = primeira
                mudou = True
            if mudou:
                arq.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
                n += 1
    print("catalogos atualizados: %d" % n)


if __name__ == "__main__":
    main()
