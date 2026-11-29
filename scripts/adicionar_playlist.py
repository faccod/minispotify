# -*- coding: utf-8 -*-
"""Adiciona uma playlist ao Mini Spotify pelo LINK que o Matheus manda.

    python scripts/adicionar_playlist.py https://open.spotify.com/playlist/XXXX
    python scripts/adicionar_playlist.py --listar
    python scripts/adicionar_playlist.py --remover 37i9dQZF1DXcBWIGoYBM5M

O que faz:
  1. tira o id do link
  2. coloca o id em `dados/minhas-playlists.json` — a lista do que a
     sincronizacao das 05:00 acompanha (o resto da conta dele nao e mexido)
  3. roda a sincronizacao: baixa o audio, sobe no Release e refaz o manifesto

Arquivar (tirar do Spotify mas manter aqui): o audio ja esta baixado, entao
basta ele apagar a playlist no app do Spotify — o item continua tocando no
Mini Spotify, sem cota, e a sync deixa de acompanhar (ver `dados/arquivo.json`).
"""
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MINHAS = RAIZ / "dados" / "minhas-playlists.json"
RE_ID = re.compile(r"playlist/([A-Za-z0-9]{22})")


def pegar_id(texto):
    m = RE_ID.search(texto or "")
    if m:
        return m.group(1)
    t = (texto or "").strip()
    if re.fullmatch(r"[A-Za-z0-9]{22}", t):
        return t
    return None


def carregar():
    if not MINHAS.exists():
        return {"playlists": []}
    try:
        return json.loads(MINHAS.read_text(encoding="utf-8"))
    except Exception:
        return {"playlists": []}


def salvar(doc):
    MINHAS.parent.mkdir(parents=True, exist_ok=True)
    MINHAS.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    doc = carregar()
    itens = doc.setdefault("playlists", [])

    if "--listar" in sys.argv:
        if not itens:
            print("nenhuma playlist na lista de sincronizacao (a sync acompanha todas da conta)")
        for it in itens:
            print("  %-40s %s" % ((it.get("nome") or "?")[:40], it.get("id")))
        return

    if "--remover" in sys.argv and args:
        alvo = args[0]
        antes = len(itens)
        doc["playlists"] = [it for it in itens if it.get("id") != alvo]
        salvar(doc)
        print("removida da lista de sync: %s (%d -> %d)" % (alvo, antes, len(doc["playlists"])))
        return

    if not args:
        raise SystemExit(__doc__)

    novos = []
    for entrada in args:
        pid = pegar_id(entrada)
        if not pid:
            print("  [ignorado] nao parece playlist: %s" % entrada[:70])
            continue
        if any(it.get("id") == pid for it in itens):
            print("  [ok] ja esta na lista: %s" % pid)
            continue
        itens.append({
            "id": pid,
            "link": entrada if entrada.startswith("http") else "https://open.spotify.com/playlist/%s" % pid,
            "adicionada_em": time.strftime("%Y-%m-%d %H:%M"),
        })
        novos.append(pid)

    salvar(doc)
    print("lista de sincronizacao: %d playlist(s) (+%d)" % (len(itens), len(novos)))

    # agora baixa o audio de tudo que ainda nao tem
    print("")
    print("sincronizando...")
    r = subprocess.run([sys.executable, str(RAIZ / "scripts" / "sincronizar.py")])
    if r.returncode != 0:
        raise SystemExit("sincronizacao deu erro (veja acima)")


if __name__ == "__main__":
    main()
