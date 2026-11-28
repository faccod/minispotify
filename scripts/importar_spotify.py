# -*- coding: utf-8 -*-
"""Importa playlists do Spotify SEM LOGIN.

A pagina de embed (open.spotify.com/embed/playlist/<id>) carrega um JSON
(__NEXT_DATA__) com tudo: nome da playlist, capa, cores e a trackList
completa (titulo, artista, duracao em ms e ate a previa em MP3).

So funciona com playlist PUBLICA. Privada nao abre.

    python scripts/importar_spotify.py <url1> <url2> ...
    python scripts/importar_spotify.py <url> --salva-json   # devolve o JSON no stdout

Guarda em dados/spotify/<id>.json e monta dados/spotify-playlists.json
(indice que o app le para mostrar as capas e a ordem das playlists).
"""
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
OUT = RAIZ / "dados" / "spotify"
INDICE = RAIZ / "dados" / "spotify-playlists.json"

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36")
RE_ID = re.compile(r"playlist/([A-Za-z0-9]{22})")


def pegar_id(texto):
    m = RE_ID.search(texto or "")
    if m:
        return m.group(1)
    if re.fullmatch(r"[A-Za-z0-9]{22}", (texto or "").strip()):
        return texto.strip()
    return None


def sanitizar(s, maximo=90):
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", s or "")
    s = re.sub(r"\s+", " ", s).strip(" .")
    return s[:maximo]


def pegar_playlist(pid):
    url = "https://open.spotify.com/embed/playlist/%s" % pid
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        html = r.read().decode("utf-8", "replace")

    m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', html, re.S)
    if not m:
        raise RuntimeError("sem __NEXT_DATA__ na pagina (playlist privada ou o Spotify mudou o layout)")
    dados = json.loads(m.group(1))
    ent = dados["props"]["pageProps"]["state"]["data"]["entity"]

    faixas = []
    for t in ent.get("trackList") or []:
        prev = (t.get("audioPreview") or {}).get("url") or ""
        faixas.append({
            "id": (t.get("uri") or "").split(":")[-1],
            "titulo": t.get("title", ""),
            "artista": t.get("subtitle", ""),
            "duracao_ms": t.get("duration", 0),
            "explicito": bool(t.get("isExplicit")),
            "previa": prev,
            "tocavel": t.get("isPlayable", True),
        })

    capa = ""
    fontes = (ent.get("coverArt") or {}).get("sources") or []
    if fontes:
        capa = fontes[0].get("url", "").replace("i.scdn.co", "i.scdn.co")
    cores = dados["props"]["pageProps"]["state"]["data"].get("visualIdentity", {}) or {}
    return {
        "id": ent.get("id", pid),
        "nome": ent.get("name") or ent.get("title") or pid,
        "capa": capa,
        "cores": cores,
        "total": len(faixas),
        "duracao_total_ms": sum(f["duracao_ms"] for f in faixas),
        "faixas": faixas,
    }


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    salvar_stdout = "--salva-json" in sys.argv
    if not args:
        raise SystemExit(__doc__)

    OUT.mkdir(parents=True, exist_ok=True)
    resultado = []
    for entrada in args:
        pid = pegar_id(entrada)
        if not pid:
            print("  [ignorado] nao parece playlist: %s" % entrada[:70])
            continue
        destino = OUT / ("%s.json" % pid)
        if destino.exists() and "--atualizar" not in sys.argv:
            print("  [ok] ja existe: %s" % destino.name)
            resultado.append(json.loads(destino.read_text(encoding="utf-8")))
            continue
        try:
            pl = pegar_playlist(pid)
            destino.write_text(json.dumps(pl, ensure_ascii=False, indent=1), encoding="utf-8")
            print("  [ok] %-40s %3d faixas | %s" % (pl["nome"][:40], pl["total"], pid))
            resultado.append(pl)
        except Exception as e:
            print("  [erro] %s -> %s" % (pid, e))
        time.sleep(0.6)

    if resultado:
        indice = []
        for pl in resultado:
            indice.append({
                "id": pl["id"], "nome": pl["nome"], "capa": pl["capa"],
                "total": pl["total"], "cores": pl.get("cores", {}),
                "duracao_total_ms": pl.get("duracao_total_ms", 0),
            })
        INDICE.write_text(json.dumps({"playlists": indice}, ensure_ascii=False, indent=1), encoding="utf-8")
        print("indice -> %s" % INDICE)

    if salvar_stdout and resultado:
        print(json.dumps(resultado, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
