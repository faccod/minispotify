# -*- coding: utf-8 -*-
"""Fonte de verdade da biblioteca em formato compacto (funciona no CI).

Por que existe: o `gerar_manifesto.py` le os MP3s que estao na pasta
`biblioteca/`. No GitHub Actions (PC desligado) esses 2,3 GB nao estao la —
so no Release. Entao o CI nao consegue varrer a pasta.

Solucao: o `sincronizar.py` grava `dados/biblioteca-meta.json` (metadata de
cada faixa: titulo, artista, duracao EXATA do Spotify, arquivo, bytes). Esse
arquivo e pequeno e vai no repo. O manifesto do app (`dados/playlist.json`) e
gerado a partir dele — mesmo formato de sempre, entao o app nao muda nada.

    python scripts/manifesto_meta.py          # so gera o manifesto do meta
    python scripts/manifesto_meta.py --stats
"""
import json
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
META = RAIZ / "dados" / "biblioteca-meta.json"
SAIDA = RAIZ / "dados" / "playlist.json"

CORES = ["#1ed760", "#4d9de0", "#f0b429", "#e0567f", "#9b7ff0", "#26c281", "#ff7b54", "#5ac8fa"]

CAMPOS = ("id", "spotify_id", "assunto", "pasta", "origem", "ext", "titulo", "artista",
          "duracao", "codec", "canais", "bitrate", "bytes", "arquivo_origem", "playlist",
          "capa", "playlist_capa", "playlist_nome", "album",
          # do LOTE DA SEMANA (dados/lote-semana.json): velocidade do audio,
          # tema e a semana — o app usa pra montar a "lista da semana".
          "velocidade", "semana", "tema")


def carregar():
    if not META.exists():
        return {"atualizado_em": "", "faixas": {}}
    try:
        return json.loads(META.read_text(encoding="utf-8"))
    except Exception:
        return {"atualizado_em": "", "faixas": {}}


def salvar(meta):
    META.parent.mkdir(parents=True, exist_ok=True)
    meta["atualizado_em"] = time.strftime("%Y-%m-%d %H:%M")
    META.write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    return meta


def upsert(meta, faixa):
    """Insere/atualiza uma faixa no meta (chave = id)."""
    meta.setdefault("faixas", {})
    antigo = meta["faixas"].get(faixa["id"], {})
    novo = dict(antigo)
    for c in CAMPOS:
        if c in faixa and faixa[c] not in (None, ""):
            novo[c] = faixa[c]
    novo["id"] = faixa["id"]
    meta["faixas"][faixa["id"]] = novo
    return novo


def remover(meta, ids):
    removidos = 0
    for i in ids:
        if meta.get("faixas", {}).pop(i, None) is not None:
            removidos += 1
    return removidos


def disponiveis_locais():
    """IDs das faixas que tem MP3 na pasta (o que da pra tocar)."""
    ids = set()
    for raiz in (RAIZ / "biblioteca", RAIZ / "trilhas"):
        if not raiz.exists():
            continue
        for pasta in raiz.iterdir():
            if not pasta.is_dir():
                continue
            for f in pasta.rglob("*.mp3"):
                ids.add(f.stem.split(" - ")[0])
    return ids


def disponiveis_audio():
    """IDs das faixas servidas pelo Pages (pasta audio/ no repo).

    O Release do GitHub sempre devolve application/octet-stream -> o iPhone nao
    toca. O Pages serve .mp3 como audio/mpeg, entao o acervo em uso tambem mora
    em audio/ (96 kbps, ~330 MB).
    """
    ids = set()
    pasta = RAIZ / "audio"
    if not pasta.exists():
        return ids
    for f in pasta.glob("*.mp3"):
        ids.add(f.stem)
    return ids


def disponiveis_release(repo="faccod/minispotify", tag="v1"):
    """IDs das faixas que ja estao no Release (repo publico -> API sem token).

    No CI nao existe pasta biblioteca/ com 2,3 GB: o que existe ta no Release.
    """
    import json
    import urllib.request
    ids = set()
    url = "https://api.github.com/repos/%s/releases/tags/%s" % (repo, tag)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "minispotify",
                                                   "Accept": "application/vnd.github+json"})
        with urllib.request.urlopen(req, timeout=40) as r:
            doc = json.loads(r.read().decode("utf-8", "replace"))
        for a in doc.get("assets") or []:
            nome = a.get("name") or ""
            if nome.endswith(".mp3"):
                ids.add(nome[:-4])
    except Exception:
        pass
    return ids


ASSUNTOS = ("IA", "Tributario", "Empreendedorismo", "Dia a dia")


def nome_curto(nome):
    """'Empreendedorismo \u2014 Gestao de Loja' -> 'Gestao de Loja'.

    No app o assunto ja e o grupo (IA, Tributario...), entao o nome da
    playlist nao precisa repetir o prefixo: a lista fica curta e legivel.
    """
    nome = nome or ""
    for a in ASSUNTOS:
        pref = a + " \u2014 "
        if nome.startswith(pref):
            return nome[len(pref):].strip()
    return nome


def gerar_manifesto(meta=None, saida=SAIDA, disponiveis=None):
    """Monta dados/playlist.json no MESMO formato do gerar_manifesto.py.

    `disponiveis` = conjunto de IDs que existem de verdade (arquivo local ou
    asset no Release). Faixa que nao esta no conjunto NAO entra no manifesto —
    senao o app mostra 50 faixas e so 1 toca.
    """
    meta = meta if meta is not None else carregar()
    todas = list((meta.get("faixas") or {}).values())
    if disponiveis is None:
        disponiveis = disponiveis_locais() | disponiveis_audio()
    faixas = [f for f in todas if f["id"] in disponiveis]
    if disponiveis is not None and not faixas and todas:
        # filtro vazio = bug de filtro (ex.: release ainda nao lido). Nao zera o app.
        print("   [aviso] filtro de disponiveis ficou vazio — mantendo o catalogo inteiro")
        faixas = todas

    # agrupa por playlist (origem:pasta), preservando a ordem de entrada
    ordem, agrupadas = [], {}
    for f in faixas:
        chave = "%s:%s" % (f.get("origem", "minha"), f.get("pasta", "?"))
        if chave not in agrupadas:
            agrupadas[chave] = []
            ordem.append(chave)
        agrupadas[chave].append(f)

    playlists = []
    for i, chave in enumerate(ordem):
        fs = agrupadas[chave]
        nome = fs[0].get("playlist_nome") or fs[0].get("pasta", "?")
        playlists.append({
            "id": chave,
            "nome": nome,
            "nome_curto": nome_curto(nome),
            "capa": fs[0].get("playlist_capa") or fs[0].get("capa", ""),
            "cor": fs[0].get("cor") or CORES[i % len(CORES)],
            "origem": fs[0].get("origem", "minha"),
            "total": len(fs),
            "duracao_total": round(sum(x.get("duracao") or 0 for x in fs)),
            "faixas": [x["id"] for x in fs],
        })

    total = sum(f.get("duracao") or 0 for f in faixas)
    tamanho = sum(f.get("bytes") or 0 for f in faixas)
    doc = {
        "gerado_em": time.strftime("%Y-%m-%d %H:%M"),
        "total": len(faixas),
        "duracao_total_seg": round(total),
        "duracao_total_hms": "%dh%02dm" % (total // 3600, (total % 3600) // 60),
        "tamanho_bytes": tamanho,
        "playlists": playlists,
        "faixas": faixas,
    }
    saida.parent.mkdir(parents=True, exist_ok=True)
    saida.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    return doc


def main():
    import sys
    meta = carregar()
    if "--stats" in sys.argv:
        faixas = meta.get("faixas") or {}
        print("meta: %d faixas | atualizado em %s" % (len(faixas), meta.get("atualizado_em")))
        for k, v in sorted(faixas.items())[:5]:
            print("   %s | %s - %s" % (k, v.get("artista"), v.get("titulo")))
        return
    doc = gerar_manifesto(meta)
    print("-> %s" % SAIDA)
    print("faixas: %d | playlists: %d | %.1f h" % (
        doc["total"], len(doc["playlists"]), doc["duracao_total_seg"] / 3600))


if __name__ == "__main__":
    main()
