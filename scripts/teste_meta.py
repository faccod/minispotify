# -*- coding: utf-8 -*-
"""Teste de fumaca: monta o meta a partir do que ja existe e compara o manifesto.

    python scripts/teste_meta.py
"""
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
import manifesto_meta as mm  # noqa: E402
import baixar_spotify as bs  # noqa: E402

TMP = RAIZ / "dados" / "_tmp" / "playlist-meta-teste.json"


def main():
    meta = {"faixas": {}}
    total = 0
    for arq in sorted((RAIZ / "dados" / "spotify").glob("*.json")):
        pl = json.loads(arq.read_text(encoding="utf-8"))
        pasta = RAIZ / "biblioteca" / bs.sanejar(pl.get("nome") or pl.get("id"), 60)
        for f in pl.get("faixas", []):
            nome = "%s - %s - %s.mp3" % (f["id"], bs.sanejar(f["artista"], 45), bs.sanejar(f["titulo"], 60))
            arq_mp3 = bs.achar_arquivo(pasta, nome, f["id"])
            mm.upsert(meta, {
                "id": f["id"],
                "spotify_id": f["id"],
                "pasta": pasta.name,
                "origem": "minha",
                "ext": "mp3",
                "titulo": f["titulo"],
                "artista": f["artista"],
                "duracao": round((f.get("duracao_ms") or 0) / 1000, 1),
                "codec": "mp3", "canais": 2, "bitrate": 192,  # kbps (o app mostra "192k")
                "bytes": arq_mp3.stat().st_size if arq_mp3 is not None else 0,
                "arquivo_origem": "%s/%s" % (pasta.name, arq_mp3.name if arq_mp3 else nome),
                "playlist": "minha:%s" % pasta.name,
                "playlist_nome": pl.get("nome"),
                "capa": (f.get("capa") or ""),
                "playlist_capa": pl.get("capa", ""),
            })
            total += 1
    print("meta montada com %d faixas" % total)

    doc = mm.gerar_manifesto(meta, saida=TMP)
    print("manifesto gerado: %d faixas | %d playlists | %.1f h" % (
        doc["total"], len(doc["playlists"]), doc["duracao_total_seg"] / 3600))

    # ---- comparacao com o manifesto atual (gerado pelo gerar_manifesto.py) ----
    atual = json.loads((RAIZ / "dados" / "playlist.json").read_text(encoding="utf-8"))
    print("")
    print("comparacao com dados/playlist.json:")
    print("  faixas:   novo=%d  atual=%d  %s" % (
        doc["total"], atual["total"], "OK" if doc["total"] == atual["total"] else "DIFERE"))
    print("  playlists novo=%d  atual=%d  %s" % (
        len(doc["playlists"]), len(atual["playlists"]),
        "OK" if len(doc["playlists"]) == len(atual["playlists"]) else "DIFERE"))
    chaves_novo = set(doc.keys())
    chaves_atual = set(atual.keys())
    print("  chaves do doc: %s" % ("iguais" if chaves_novo == chaves_atual else
                                 "faltam %s" % (chaves_atual - chaves_novo)))
    if doc["faixas"]:
        f_novo = doc["faixas"][0]
        f_atual = atual["faixas"][0]
        print("  campos da faixa: %s" % ("iguais" if set(f_novo) == set(f_atual) else
                                        "faltam %s" % (set(f_atual) - set(f_novo))))
        print("  exemplo: %s - %s (%.1fs, %.1f MB)" % (
            f_novo.get("artista"), f_novo.get("titulo"), f_novo.get("duracao", 0),
            f_novo.get("bytes", 0) / 1048576))
        print("  url que o app monta: https://github.com/faccod/minispotify/releases/download/v1/%s.mp3"
              % f_novo.get("id"))

    # grava o meta de verdade (estado inicial do repo)
    mm.salvar(meta)
    print("")
    print("meta real gravada em %s" % mm.META)
    print("-> conferir o app: dados/playlist.json (regenerado com scripts/manifesto_meta.py)")


if __name__ == "__main__":
    main()
