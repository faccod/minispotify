# -*- coding: utf-8 -*-
"""Gera o manifesto da biblioteca (dados/playlist.json).

Fontes, em ordem de prioridade:
  1. Spotify   -> dados/spotify/*.json (importado sem login): titulo, artista,
                  duracao EXATA e capa da playlist/faixa
  2. arquivo   -> "Artista - Titulo.mp3" (nome do arquivo do yt-dlp)
  3. ffprobe   -> duracao real, codec, canais, bitrate

Bibliotecas:
  biblioteca/<playlist>/*.mp3     <- a biblioteca DELE (padrao)
  Radio Loja\\MUSICAS\\<estilo>\\   <- a da loja (--incluir-loja)

    python scripts/gerar_manifesto.py
    python scripts/gerar_manifesto.py --incluir-loja
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import unicodedata
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BIBLIOTECA = RAIZ / "biblioteca"
TRILHAS = RAIZ / "trilhas"
SPOTIFY_DIR = RAIZ / "dados" / "spotify"
TRILHA_DIR = RAIZ / "dados" / "trilhas"
SAIDA = RAIZ / "dados" / "playlist.json"
MUSICAS_LOJA = Path(r"C:\Users\Matheus\Documents\Matheus Docs\MinimaX\Radio Loja\MUSICAS")

RE_ID_SPOTIFY = re.compile(r"^([A-Za-z0-9]{22})\s*[-–—]")
RE_ID_YT = re.compile(r"\[([A-Za-z0-9_-]{11})\]")
RE_ID_YT_SIMPLES = re.compile(r"^([A-Za-z0-9_-]{11})\s*[-–—]")
RE_SEP = re.compile(r"\s*[-–—]\s*")
RE_ANOS = re.compile(r"\b(19|20)\d{2}\b")
RE_LIXO = re.compile(
    r"\((?:official[^)]*|lyrics[^)]*|with\s+lyrics[^)]*|hd|4k|mv|"
    r"remaster[^)]*|official\s+audio|audio|visualizer|music\s+video|"
    r"letra[^)]*|com\s+letra[^)]*|explicit|color\s+coded\s+lyrics[^)]*)\)",
    re.IGNORECASE)
SUJUBOS = {"⧸": " - ", "／": " - ", "：": ": ", "´": "'", "’": "'", "“": '"', "”": '"', "＂": '"'}
RE_LABEL = re.compile(r"(records|music|tv|radio|official|oficial|produções|estúdio)", re.IGNORECASE)

OVERRIDES = {
    "2i-1F1kBbxo": ("Natiruts", "Reggae Power"),
    "QKacmwx9lvU": ("Toots and The Maytals", "Pressure Drop"),
    "Trh_DVvjHdE": ("Barao Vermelho", "Batuque na Cozinha"),
    "bcZ3bu3xgwQ": ("Toquinho & Vinicius", "Malandramento (1972)"),
    "SWtjTkixv5M": ("Almir Sater", "Tocando em Frente"),
}

CORES = ["#1ed760", "#4d9de0", "#f0b429", "#e0567f", "#9b7ff0", "#26c281", "#ff7b54", "#5ac8fa"]


def achar_ffprobe():
    exe = shutil.which("ffprobe")
    if exe:
        return exe
    base = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages"
    for padrao in ("Gyan.FFmpeg*/ffmpeg-*/bin/ffprobe.exe", "*/ffmpeg-*/bin/ffprobe.exe"):
        achados = sorted(base.glob(padrao))
        if achados:
            return str(achados[-1])
    raise SystemExit("ffprobe nao encontrado (instale o ffmpeg)")


def duracao(ffprobe, caminho):
    try:
        out = subprocess.run(
            [ffprobe, "-v", "error", "-show_entries", "format=duration",
             "-show_entries", "stream=codec_name,channels,bit_rate",
             "-of", "default=noprint_wrappers=1", str(caminho)],
            capture_output=True, text=True, timeout=60,
        ).stdout
    except Exception:
        return 0.0, "?", 0, 0
    dur, codec, canais, bitrate = 0.0, "?", 0, 0
    for linha in out.splitlines():
        if "=" not in linha:
            continue
        k, _, v = linha.partition("=")
        v = v.strip()
        try:
            if k == "duration":
                dur = float(v)
            elif k == "codec_name":
                codec = v
            elif k == "channels":
                canais = int(v or 0)
            elif k == "bit_rate":
                bitrate = int(v)
        except ValueError:
            pass
    return dur, codec, canais, bitrate


def limpar_texto(s):
    for a, b in SUJUBOS.items():
        s = s.replace(a, b)
    s = RE_LIXO.sub("", s)
    s = re.sub(r"\s+", " ", s).strip(" -–—_")
    return re.sub(r"\s{2,}", " ", s).strip()


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if not unicodedata.combining(c)).lower()


def limpar_canal(canal):
    if not canal:
        return ""
    c = canal
    for sufixo in (" - Topic", " - Oficial", " - Official", " Oficial", " Official",
                   " - Records", "VEVO", " - VEVO", " - oficial"):
        if c.lower().endswith(sufixo.lower()):
            c = c[: -len(sufixo)].strip()
    return c.strip()


def parece_titulo(s):
    return bool(RE_ANOS.search(s or "")) or (s or "").startswith(('"', "'"))


def carregar_spotify():
    """mapeia id -> dados da faixa, e id/nome -> dados da playlist.

    Le as DUAS fontes: `dados/spotify/` (playlists do Spotify) e
    `dados/trilhas/` (trilhas de estudo do YouTube). Mesmo formato pros dois.
    """
    faixas, playlists, por_nome = {}, {}, {}
    for pasta_dir in (SPOTIFY_DIR, TRILHA_DIR):
        if not pasta_dir.exists():
            continue
        for arq in sorted(pasta_dir.glob("*.json")):
            try:
                pl = json.loads(arq.read_text(encoding="utf-8"))
            except Exception:
                continue
            playlists[pl.get("id", arq.stem)] = {
                "id": pl.get("id", arq.stem),
                "nome": pl.get("nome", arq.stem),
                "capa": pl.get("capa", ""),
                "cores": pl.get("cores", {}),
            }
            por_nome[sem_acento(pl.get("nome", ""))] = playlists[pl.get("id", arq.stem)]
            for f in pl.get("faixas", []):
                faixas[f["id"]] = f
    return faixas, playlists, por_nome


def coletar(raiz, playlists_spotify):
    """varre uma pasta de playlists (subpasta = playlist) e devolve as faixas."""
    itens = []
    if not raiz.exists():
        return itens
    for pasta in sorted(raiz.iterdir()):
        if not pasta.is_dir():
            continue
        for f in sorted(pasta.rglob("*")):
            if f.suffix.lower() in (".mp3", ".webm", ".m4a", ".opus"):
                itens.append((pasta.name, f))
    return itens


def main():
    incluir_loja = "--incluir-loja" in sys.argv
    ffprobe = achar_ffprobe()
    sp_faixas, sp_playlists, sp_por_nome = carregar_spotify()
    print("spotify: %d faixas mapeadas | %d playlists" % (len(sp_faixas), len(sp_playlists)))

    fontes = []
    if BIBLIOTECA.exists():
        fontes.append(("minha", BIBLIOTECA))
    if TRILHAS.exists():
        fontes.append(("trilha", TRILHAS))
    if incluir_loja and MUSICAS_LOJA.exists():
        fontes.append(("loja", MUSICAS_LOJA))
    if not fontes:
        raise SystemExit("nenhuma biblioteca encontrada (crie a pasta biblioteca/)")

    itens = []
    for origem, raiz in fontes:
        for pasta, caminho in coletar(raiz, sp_playlists):
            itens.append((origem, pasta, caminho))
    print("arquivos encontrados:", len(itens))

    def processar(item):
        origem, pasta, caminho = item
        bruto = caminho.stem
        m_sp = RE_ID_SPOTIFY.match(bruto)
        m_yt = RE_ID_YT.search(bruto)
        m_yt_s = RE_ID_YT_SIMPLES.match(bruto)

        spotify_id = m_sp.group(1) if m_sp else None
        yt_id = m_yt.group(1) if m_yt else (m_yt_s.group(1) if m_yt_s else None)
        vid = spotify_id or yt_id or hashlib.sha1(str(caminho).encode("utf-8")).hexdigest()[:11]

        # ---- metadata do Spotify/trilha (quando tem) ----
        sp = sp_faixas.get(vid) or (sp_faixas.get(spotify_id) if spotify_id else None)
        if sp:
            artista = sp.get("artista", "")
            titulo = sp.get("titulo", "")
            dur_seg = round((sp.get("duracao_ms") or 0) / 1000, 1)
            previa = sp.get("previa", "")
        else:
            limpa = limpar_texto(re.sub(r"^\s*[A-Za-z0-9]{22}\s*[-–—]\s*", "", bruto))
            limpa = limpar_texto(re.sub(r"^\s*[A-Za-z0-9_-]{11}\s*[-–—]\s*", "", limpa))
            partes = RE_SEP.split(limpa, 1)
            a_arq = partes[0].strip() if len(partes) > 1 else ""
            t_arq = partes[1].strip() if len(partes) > 1 else limpa
            if a_arq and parece_titulo(a_arq) and t_arq and not RE_LABEL.search(t_arq):
                a_arq, t_arq = t_arq, a_arq
            artista, titulo, previa = a_arq, (t_arq or limpa), ""
            dur_seg = 0.0
            if vid in OVERRIDES:
                artista, titulo = OVERRIDES[vid]

        # ---- duracao real (so se o Spotify nao informs) ----
        codec, canais, bitrate = "?", 0, 0
        if not dur_seg:
            dur_seg, codec, canais, bitrate = duracao(ffprobe, caminho)
            dur_seg = round(dur_seg, 1)

        return {
            "id": vid,
            "spotify_id": spotify_id,
            "assunto": (sp or {}).get("assunto", ""),
            "pasta": pasta,
            "origem": origem,
            "ext": caminho.suffix.lower().lstrip("."),
            "titulo": titulo,
            "artista": artista,
            "duracao": dur_seg,
            "codec": codec,
            "canais": canais,
            "bitrate": int(bitrate / 1000) if bitrate else 0,  # kbps (o app mostra "192k")
            "bytes": caminho.stat().st_size,
            "arquivo_origem": "%s/%s" % (pasta, caminho.name),
            "previa": previa,
        }

    with ThreadPoolExecutor(max_workers=8) as pool:
        faixas = list(pool.map(processar, itens))

    vistas, unicas, duplicadas = set(), [], []
    for f in faixas:
        chave = (f["origem"], f["id"])
        if chave in vistas:
            duplicadas.append(f)
            continue
        vistas.add(chave)
        unicas.append(f)
    if duplicadas:
        print("duplicadas removidas:", len(duplicadas))

    # agrupa por playlist
    ordem, agrupadas = [], {}
    for f in unicas:
        chave = (f["origem"], f["pasta"])
        if chave not in agrupadas:
            agrupadas[chave] = []
            ordem.append(chave)
        agrupadas[chave].append(f)

    playlists = []
    for i, (origem, pasta) in enumerate(ordem):
        fs = sorted(agrupadas[(origem, pasta)], key=lambda x: (sem_acento(x["artista"]), sem_acento(x["titulo"])))
        sp_pl = sp_playlists.get(pasta) or sp_por_nome.get(sem_acento(pasta))
        nome = sp_pl["nome"] if sp_pl else pasta
        playlists.append({
            "id": "%s:%s" % (origem, pasta),
            "nome": nome,
            "capa": (sp_pl or {}).get("capa", ""),
            "cor": CORES[i % len(CORES)],
            "origem": origem,
            "total": len(fs),
            "duracao_total": round(sum(x["duracao"] for x in fs)),
            "faixas": [x["id"] for x in fs],
        })

    for f in unicas:
        f["playlist"] = "%s:%s" % (f["origem"], f["pasta"])
        # capa da playlist na faixa (pra capa da faixa no app)
        f.pop("previa", None)

    total = sum(f["duracao"] for f in unicas)
    tamanho = sum(f["bytes"] for f in unicas)
    doc = {
        "gerado_em": time.strftime("%Y-%m-%d %H:%M"),
        "total": len(unicas),
        "duracao_total_seg": round(total),
        "duracao_total_hms": "%dh%02dm" % (total // 3600, (total % 3600) // 60),
        "tamanho_bytes": tamanho,
        "playlists": playlists,
        "faixas": unicas,
    }
    SAIDA.parent.mkdir(parents=True, exist_ok=True)
    SAIDA.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")

    print("-> %s" % SAIDA)
    print("faixas: %d | duracao: %.1f h | tamanho: %.2f GB" % (len(unicas), total / 3600, tamanho / 1024 ** 3))
    for pl in playlists:
        print("  %-32s %3d faixas | %5.1f h | %6.0f MB | capa=%s" % (
            pl["nome"][:32], pl["total"], pl["duracao_total"] / 3600,
            sum(f["bytes"] for f in unicas if f["playlist"] == pl["id"]) / 1024 ** 2,
            "sim" if pl["capa"] else "nao"))
    sem_artista = [f["titulo"] for f in unicas if not f["artista"]]
    print("sem artista: %d %s" % (len(sem_artista), sem_artista[:4]))


if __name__ == "__main__":
    main()
