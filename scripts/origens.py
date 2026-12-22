# -*- coding: utf-8 -*-
"""Arquivo de ORIGEM dos audios de ESTUDO (22/12/2026).

O dono: *"faz um arquivo salvando todos os links que te mando e de onde tiramos
os audios pois depois posso precisar de alguma informacao que tenha na
descricao para eu poder buscar os audios em arquivo"* — e *"poe tudo onde vou
apagar depois que nao apaguei ainda"* (ou seja: NAO apaga nada; so registra).

Este script junta, num so lugar:
  - o LINK do video (YouTube)
  - a DESCRICAO do video (o texto que ele pesquisou no YouTube)
  - de ONDE saiu o audio: o original (192 kbps, em `trilhas/`), o compactado
    que o app toca (48 kbps mono, em `audio/`) e as URLs (Pages + Release)
  - onde o episodio esta: trilha, tema, semana do lote e velocidade

Saidas:
  dados/origens.json   (estruturado, pra maquina)
  dados/ORIGENS.md     (pra ler e pesquisar no editor)

    python scripts/origens.py              # so monta o arquivo (sem buscar)
    python scripts/origens.py --buscar     # busca a descricao no YouTube (lento)
    python scripts/origens.py --so <id>    # so um episodio (com busca)
    python scripts/origens.py --ids a,b,c # so estes ids (com busca)

NAO apaga nada: ele só lê e escreve os dois arquivos acima.
"""
import json
import os
import re
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
SAIDA_JSON = DADOS / "origens.json"
SAIDA_MD = DADOS / "ORIGENS.md"
CATALOGO = DADOS / "trilhas"
TRILHAS_PASTA = RAIZ / "trilhas"
AUDIO = RAIZ / "audio"
LOTE = DADOS / "lote-semana.json"
PAGES = "https://faccod.github.io/minispotify/audio/%s.mp3"
RELEASE = "https://github.com/faccod/minispotify/releases/download/v1/%s.mp3"
CURADORIAS = [DADOS / "trilhas-origem-podcast.json", DADOS / "trilhas-origem.json"]

RE_ID_YT = re.compile(r"^[A-Za-z0-9_-]{11}$")


def _ydl(opts=None):
    import yt_dlp
    base = {"quiet": True, "no_warnings": True, "noplaylist": True}
    if opts:
        base.update(opts)
    return yt_dlp.YoutubeDL(base)


def carregar_json(caminho, padrao):
    try:
        return json.loads(Path(caminho).read_text(encoding="utf-8"))
    except Exception:
        return padrao


def ids_das_curadorias():
    """Todos os ids de video que o dono ja mandou (as duas curadorias)."""
    achados = []
    for arq in CURADORIAS:
        if not arq.exists():
            continue
        doc = carregar_json(arq, {})
        for t in doc.get("trilhas") or []:
            for vid in t.get("videos") or []:
                if RE_ID_YT.match(str(vid)):
                    achados.append((str(vid), t.get("slug") or "", t.get("nome") or "",
                                    t.get("assunto") or ""))
    return achados


def ids_do_lote():
    doc = carregar_json(LOTE, {})
    out = []
    for it in doc.get("itens") or []:
        if it.get("id"):
            out.append((str(it["id"]), it.get("trilha") or "", it.get("tema") or "",
                        doc.get("semana") or ""))
    return out


def ids_dos_catalogos():
    """id -> (trilha, nome da trilha, assunto) a partir de dados/trilhas/*.json."""
    out = []
    if not CATALOGO.exists():
        return out
    for arq in sorted(CATALOGO.glob("*.json")):
        doc = carregar_json(arq, {})
        nome = doc.get("nome") or arq.stem
        assunto = doc.get("assunto") or ""
        slug = arq.stem
        for f in doc.get("faixas") or []:
            if f.get("id"):
                out.append((str(f["id"]), slug, nome, assunto))
    return out


def catalogo_local():
    """id -> {arquivo, pasta, titulo, artista, duracao_ms, capa} dos catalogos."""
    idx = {}
    if not CATALOGO.exists():
        return idx
    for arq in sorted(CATALOGO.glob("*.json")):
        doc = carregar_json(arq, {})
        for f in doc.get("faixas") or []:
            if not f.get("id"):
                continue
            idx[f["id"]] = {
                "arquivo": f.get("arquivo") or "",
                "pasta": f.get("pasta") or (doc.get("nome") or arq.stem),
                "titulo": f.get("titulo") or "",
                "artista": f.get("artista") or "",
                "duracao_ms": f.get("duracao_ms") or 0,
                "capa": f.get("capa") or "",
                "trilha_catalogo": arq.stem,
            }
    return idx


def metadados_youtube(vid):
    """Titulo, canal, duracao, DESCRICAO e data de um video do YouTube."""
    url = "https://www.youtube.com/watch?v=%s" % vid
    try:
        with _ydl() as ydl:
            info = ydl.extract_info(url, download=False)
    except Exception as e:
        return {"erro": str(e)[:160]}
    if not info:
        return {"erro": "sem metadados"}
    return {
        "url": info.get("webpage_url") or url,
        "titulo": (info.get("title") or "").strip(),
        "canal": (info.get("uploader") or info.get("channel") or "").strip(),
        "canal_url": info.get("channel_url") or info.get("uploader_url") or "",
        "duracao_ms": int((info.get("duration") or 0) * 1000),
        "descricao": (info.get("description") or "").strip(),
        "publicado_em": info.get("upload_date") or "",
        "categorias": info.get("categories") or [],
    }


def main():
    args = sys.argv[1:]
    buscar = "--buscar" in args
    so = None
    for i, a in enumerate(args):
        if a == "--so" and i + 1 < len(args):
            so = args[i + 1]
    ids_alvo = []
    for i, a in enumerate(args):
        if a == "--ids" and i + 1 < len(args):
            ids_alvo = [x.strip() for x in args[i + 1].split(",") if x.strip()]

    # 1) junta tudo que se sabe de cada id
    info = {}
    cat = catalogo_local()
    for vid, slug, nome, assunto in ids_das_curadorias() + ids_do_lote() + ids_dos_catalogos():
        reg = info.setdefault(vid, {"id": vid, "trilhas": [], "lote": None})
        if slug and slug not in reg["trilhas"]:
            reg["trilhas"].append(slug)
        if reg.get("assunto") is None:
            reg["assunto"] = assunto
    for it in carregar_json(LOTE, {}).get("itens") or []:
        if it.get("id"):
            reg = info[str(it["id"])]
            reg["lote"] = {
                "semana": carregar_json(LOTE, {}).get("semana") or "",
                "trilha": it.get("trilha") or "",
                "tema": it.get("tema") or "",
                "velocidade": it.get("velocidade") or 1,
                "nota": it.get("nota") or "",
            }

    # 2) o que o catalogo local sabe (arquivo, titulo, ...)
    for vid, reg in info.items():
        c = cat.get(vid)
        if c:
            reg.update({k: v for k, v in c.items() if k != "trilha_catalogo"})
            original = TRILHAS_PASTA / c["pasta"] / c["arquivo"] if c["arquivo"] else None
            reg["audio_original"] = {
                "caminho": ("trilhas/%s/%s" % (c["pasta"], c["arquivo"])) if c["arquivo"] else "",
                "existe": bool(original and original.exists()),
                "bytes": original.stat().st_size if (original and original.exists()) else 0,
                "formato": "192 kbps stereo (o que o YouTube deu)",
            }
        compacto = AUDIO / ("%s.mp3" % vid)
        reg["audio_app"] = {
            "caminho": "audio/%s.mp3" % vid,
            "existe": compacto.exists(),
            "bytes": compacto.stat().st_size if compacto.exists() else 0,
            "formato": "48 kbps mono (o que o app toca)",
            "url_pages": PAGES % vid,
            "url_release": RELEASE % vid,
        }
        reg.setdefault("url", "https://www.youtube.com/watch?v=%s" % vid)

    # 3) busca no YouTube (descricao, titulo, canal) — so do que falta
    if buscar or ids_alvo:
        ja = carregar_json(SAIDA_JSON, {}) if SAIDA_JSON.exists() else {}
        alvo = ids_alvo or list(info.keys())
        if so:
            alvo = [so]
        for n, vid in enumerate(alvo, 1):
            if vid not in info:
                info[vid] = {"id": vid, "trilhas": [], "lote": None}
            cache = ja.get(vid) or {}
            if cache.get("descricao") and not ids_alvo and not so:
                info[vid].update({k: cache.get(k) for k in
                                  ("url", "titulo", "canal", "canal_url", "duracao_ms",
                                   "descricao", "publicado_em", "categorias") if cache.get(k)})
                print("   [%d/%d] %s (do cache)" % (n, len(alvo), vid))
                continue
            print("   [%d/%d] buscando %s..." % (n, len(alvo), vid))
            md = metadados_youtube(vid)
            if md.get("erro"):
                print("      [erro] %s" % md["erro"][:90])
                continue
            info[vid].update(md)
            time.sleep(1)

    # 4) grava
    DADOS.mkdir(exist_ok=True)
    SAIDA_JSON.write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding="utf-8")
    print("")
    print("dados/origens.json: %d episodio(s)" % len(info))

    # 5) o markdown (pra ele ler e pesquisar no editor)
    linhas = [
        "# ORIGEM dos audios de ESTUDO",
        "",
        "> Gerado por `scripts/origens.py` em %s." % time.strftime("%Y-%m-%d %H:%M"),
        "> Para que serve: **cada link de origem**, a **descricao** do video (o texto",
        "> que ele pesquisou no YouTube) e **de onde saiu o audio** — o original em",
        "> `trilhas/` (192 kbps) e o que o app toca em `audio/` (48 kbps mono),",
        "> com as URLs (Pages + Release).",
        ">",
        "> **Nada foi apagado**: este arquivo e so um registro.",
        "",
        "| # | Episodio | Trilha | Lote | Audio no app | Link |",
        "|---|---|---|---|---|---|",
    ]
    for n, vid in enumerate(sorted(info), 1):
        reg = info[vid]
        lote = reg.get("lote") or {}
        linhas.append("| %d | %s | %s | %s | %s | %s |" % (
            n,
            (reg.get("titulo") or reg.get("id") or "").replace("|", "/")[:70],
            ", ".join(reg.get("trilhas") or []) or "—",
            ("%s · %s" % (lote.get("semana") or "—", lote.get("tema") or "—")) if lote else "—",
            ("%d KB" % (reg.get("audio_app", {}).get("bytes", 0) / 1024.0)) if reg.get("audio_app", {}).get("existe") else "—",
            "[%s](%s)" % (reg.get("id"), reg.get("url")),
        ))
    linhas.append("")
    for vid in sorted(info):
        reg = info[vid]
        app = reg.get("audio_app") or {}
        orig = reg.get("audio_original") or {}
        linhas.append("---")
        linhas.append("")
        linhas.append("## %s — %s" % (reg.get("id"), reg.get("titulo") or "(sem titulo)"))
        linhas.append("")
        linhas.append("- **Link:** %s" % reg.get("url"))
        if reg.get("canal"):
            linhas.append("- **Canal:** %s" % reg["canal"])
        if reg.get("publicado_em"):
            linhas.append("- **Publicado:** %s" % reg["publicado_em"])
        if reg.get("duracao_ms"):
            linhas.append("- **Duracao:** %.1f min" % (reg["duracao_ms"] / 60000.0))
        if reg.get("trilhas"):
            linhas.append("- **Trilha(s):** %s" % ", ".join(reg["trilhas"]))
        lote = reg.get("lote") or {}
        if lote:
            linhas.append("- **Lote:** %s · tema *%s* · velocidade %s" % (
                lote.get("semana") or "—", lote.get("tema") or "—", lote.get("velocidade") or 1))
            if lote.get("nota"):
                linhas.append("- **Nota:** %s" % lote["nota"])
        linhas.append("- **Audio original (192 kbps):** `%s`%s" % (
            orig.get("caminho") or "—",
            " · %.1f MB" % (orig.get("bytes", 0) / 1048576.0) if orig.get("existe") else " (nao esta no disco)"))
        linhas.append("- **Audio que o app toca (48 kbps mono):** `%s`%s" % (
            app.get("caminho") or "—",
            " · %.1f MB" % (app.get("bytes", 0) / 1048576.0) if app.get("existe") else " (nao esta no app)"))
        linhas.append("- **URLs:** [Pages](%s) · [Release](%s)" % (app.get("url_pages", ""), app.get("url_release", "")))
        desc = reg.get("descricao") or ""
        if desc:
            linhas.append("")
            linhas.append("<details><summary>Descricao do video</summary>")
            linhas.append("")
            linhas.append("```")
            linhas.append(desc[:3000])
            linhas.append("```")
            linhas.append("")
            linhas.append("</details>")
        else:
            linhas.append("")
            linhas.append("_Descricao: nao buscada (rode `python scripts/origens.py --buscar`)_")
        linhas.append("")
    SAIDA_MD.write_text("\n".join(linhas) + "\n", encoding="utf-8")
    print("dados/ORIGENS.md: %d episodio(s) · %.1f KB" % (
        len(info), SAIDA_MD.stat().st_size / 1024.0))


if __name__ == "__main__":
    main()
