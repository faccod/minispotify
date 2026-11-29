# -*- coding: utf-8 -*-
"""Baixa o audio da playlist do TERCO (que a API nao entrega, so o embed).

Os audios do terco duram ~19-30 min, entao o filtro de 20 min do
baixar_spotify.py reprovava todos. Aqui o limite e maior.

    python scripts/baixar_terco.py
"""
import json
import os
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))

import sincronizar as sy  # noqa: E402
import baixar_spotify as bs  # noqa: E402

PID = "5oFB7Xprvm7Be1LDE1KAxJ"
DUR_MAX = 2400  # 40 min (o terco tem audios longos)


def main():
    import yt_dlp
    cred = json.loads((RAIZ / ".credenciais" / "spotify.json").read_text(encoding="utf-8"))
    tok = sy.sa.access_token()
    faixas = sy.itens_playlist(PID, tok)
    print("faixas na playlist: %d" % len(faixas))

    ytdlp = bs.achar_ytdlp()
    # a pasta e a mesma que o sync usa
    pasta = RAIZ / "biblioteca" / bs.sanejar("TERÇO DIÁRIO", 60)
    pasta.mkdir(parents=True, exist_ok=True)

    log = {}
    logp = RAIZ / "dados" / "download-spotify.json"
    if logp.exists():
        try:
            log = json.loads(logp.read_text(encoding="utf-8"))
        except Exception:
            log = {}

    for f in faixas:
        nome = "%s - %s - %s.mp3" % (f["id"], bs.sanejar(f["artista"], 45), bs.sanejar(f["titulo"], 60))
        destino = pasta / nome
        if destino.exists():
            print("   [ok] ja existe: %s" % nome[:70])
            continue
        consulta = ("%s - %s" % (f["artista"].split(",")[0], f["titulo"])) if f.get("artista") else f["titulo"]
        print("   [%s] %s" % (f["id"][:10], f["titulo"][:54]))
        with yt_dlp.YoutubeDL({"quiet": True, "extract_flat": True, "no_warnings": True}) as ydl:
            info = ydl.extract_info("ytsearch6:%s" % consulta, download=False)
        cands = [e for e in (info.get("entries") or []) if e]
        escolhido = bs.escolher(cands, f)
        # se o primeiro nao baixar (candidato ruim, audio trancado), tenta os
        # proximos da busca
        ordem = []
        if escolhido:
            ordem.append(escolhido)
        for c in cands:
            if c not in ordem:
                ordem.append(c)
        ok = False
        for cand in ordem[:4]:
            print("      -> %s | %s" % (cand.get("id"), (cand.get("title") or "")[:54]))
            saida = bs.baixar(ytdlp, cand["id"], destino.with_suffix(""), duracao_max=DUR_MAX)
            if saida:
                ok = True
                escolhido = cand
                break
        if not ok:
            print("      [falhou em todos os candidatos]")
            continue
        log[f["id"]] = {"ok": True, "arquivo": nome, "video": escolhido["id"],
                        "titulo_video": escolhido.get("title", ""), "client": "terco"}
        logp.write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding="utf-8")
        print("      ok: %.1f MB" % (saida.stat().st_size / 1048576))
        time.sleep(1)

    print("")
    print("MP3 na pasta: %d" % len(list(pasta.glob("*.mp3"))))


if __name__ == "__main__":
    main()
