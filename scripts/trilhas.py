# -*- coding: utf-8 -*-
"""Trilhas de ESTUDO: baixa conteudo de estudo do YouTube e joga no app.

A ideia (Matheus, 28/11): usar os 40 min diarios de musiqueira pra APRENDER —
assuntos que ele precisa (IA, tributacao nacional, empreendedorismo, melhorias no dia
a dia). O app ganha a view "Trilhas de estudo" com o "Foco de hoje" (40 min,
cronometro e sequencia de dias).

Fonte das trilhas: `dados/trilhas-origem.json` (curadoria, uma entrada por
canal/playlist do YouTube). O catalogo final fica em `dados/trilhas/<slug>.json`
e os MP3 em `trilhas/<nome>/`.

    python scripts/trilhas.py --listar            # so mostra o que tem
    python scripts/trilhas.py --limite 2          # baixa 2 itens de cada trilha
    python scripts/trilhas.py --trilha ia-negocio # so uma

O mesmo yt-dlp do Radio Loja — e o mesmo cuidado: escolhe o video certo e
confere a duracao.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ORIGEM = RAIZ / "dados" / "trilhas-origem.json"
CATALOGO = RAIZ / "dados" / "trilhas"
PASTA = RAIZ / "trilhas"
LOG = RAIZ / "dados" / "download-trilhas.json"

YTDLP = Path(os.environ.get("LOCALAPPDATA", "")) / "Python" / "pythoncore-3.14-64" / "Scripts" / "yt-dlp.exe"
FFMPEG_BIN = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages" / \
    "Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe" / "ffmpeg-8.1.2-full_build" / "bin"

sys.path.insert(0, str(Path(__file__).resolve().parent))
import baixar_spotify as bs  # noqa: E402

RE_ID_YT = re.compile(r"^[A-Za-z0-9_-]{11}$")

# O "Foco de hoje" e um bloco de 40 min: item muito curto (short) nao serve
# como aula, e item muito longo nao cabe no bloco.
MIN_SEG = 150   # 2min30
MAX_SEG = 2400  # 40 min



def achar_ytdlp():
    if YTDLP.exists():
        return str(YTDLP)
    achado = shutil.which("yt-dlp")
    if achado:
        return achado
    raise SystemExit("yt-dlp nao encontrado")


def caminho_ffmpeg():
    if FFMPEG_BIN.exists():
        return str(FFMPEG_BIN)
    return shutil.which("ffmpeg") or str(FFMPEG_BIN)


def carregar_origem(caminho=None):
    """Le a curadoria das trilhas.

    `caminho` permite usar OUTRA curadoria sem mexer na oficial (ex.:
    `dados/trilhas-origem-podcast.json`, a curadoria de podcast/conversa)
    — as duas podem conviver, e a oficial nunca e sobrescrita por accident.
    """
    arq = Path(caminho) if caminho else ORIGEM
    if not arq.exists():
        raise SystemExit("sem %s (a curadoria das trilhas)" % arq)
    doc = json.loads(arq.read_text(encoding="utf-8"))
    return doc.get("trilhas") or []


def listar(url, ytdlp, maximo=30):
    """Lista os itens de um canal/playlist (sem baixar)."""
    cmd = [ytdlp, "--flat-playlist", "--playlist-items", "1-%d" % maximo,
           "--print", "%(id)s\t%(title)s\t%(duration)s\t%(uploader)s",
           "--no-warnings", "--quiet", url]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    itens = []
    for linha in (r.stdout or "").splitlines():
        partes = linha.split("\t")
        if len(partes) < 2:
            continue
        vid = partes[0].strip()
        if not RE_ID_YT.match(vid):
            continue
        try:
            dur = float(partes[2]) if len(partes) > 2 and partes[2] not in ("", "NA") else 0
        except ValueError:
            dur = 0
        itens.append({
            "id": vid,
            "titulo": partes[1].strip(),
            "duracao_ms": int(dur * 1000) if dur else 0,
            "canal": partes[3].strip() if len(partes) > 3 else "",
        })
    return itens


def listar_videos(ids, ytdlp):
    """Metadados reais de videos ESPECIFICOS (curadoria por episodio).

    A curadoria de podcast escolhe o episodio exato (conversa com fulano,
    episodio #12) — nao da para pegar pelo canal, que tem 200 videos.
    """
    itens = []
    for vid in ids:
        cmd = [ytdlp, "--skip-download", "--no-warnings",
               "--print", "%(id)s\t%(title)s\t%(duration)s\t%(uploader)s",
               "https://www.youtube.com/watch?v=%s" % vid]
        try:
            r = subprocess.run(cmd, capture_output=True, text=True,
                               encoding="utf-8", errors="replace", timeout=150)
        except Exception:
            continue
        if r.returncode != 0 or not (r.stdout or "").strip():
            print("   [nao achou] %s" % vid)
            continue
        partes = (r.stdout or "").strip().split("\t")
        if len(partes) < 2:
            continue
        try:
            dur = float(partes[2]) if len(partes) > 2 and partes[2] not in ("", "NA") else 0
        except ValueError:
            dur = 0
        itens.append({
            "id": partes[0].strip(),
            "titulo": partes[1].strip(),
            "duracao_ms": int(dur * 1000) if dur else 0,
            "canal": partes[3].strip() if len(partes) > 3 else "",
        })
    return itens


def baixar(ytdlp, vid, destino_base, extra=None):
    cmd = [
        ytdlp, "https://www.youtube.com/watch?v=%s" % vid,
        "-f", "bestaudio/best",
        "-x", "--audio-format", "mp3", "--audio-quality", "192K",
        "--ffmpeg-location", caminho_ffmpeg(),
        "-o", str(destino_base) + ".%(ext)s",
        "--no-playlist", "--no-warnings", "--quiet",
    ]
    if extra:
        cmd += ["--extractor-args", extra]
    subprocess.run(cmd, capture_output=True, text=True)
    mp3 = Path(str(destino_base) + ".mp3")   # sem with_suffix: nome com ponto quebra
    if mp3.exists() and mp3.stat().st_size > 10000:
        return mp3
    return None


def main():
    args = sys.argv[1:]
    if "--listar" in args:
        for t in carregar_origem():
            print("%-18s %-16s %s" % (t.get("slug"), t.get("assunto"), t.get("url")))
        return

    limite = None
    for i, a in enumerate(args):
        if a == "--limite" and i + 1 < len(args):
            limite = int(args[i + 1])
    alvo = None
    for i, a in enumerate(args):
        if a == "--trilha" and i + 1 < len(args):
            alvo = args[i + 1]
    origem = None
    for i, a in enumerate(args):
        if a == "--origem" and i + 1 < len(args):
            origem = args[i + 1]

    trilhas = carregar_origem(origem)
    if alvo:
        trilhas = [t for t in trilhas if t.get("slug") == alvo]
    if not trilhas:
        raise SystemExit("nenhuma trilha encontrada")

    ytdlp = achar_ytdlp()
    CATALOGO.mkdir(parents=True, exist_ok=True)
    PASTA.mkdir(parents=True, exist_ok=True)
    log = {}
    if LOG.exists():
        try:
            log = json.loads(LOG.read_text(encoding="utf-8"))
        except Exception:
            log = {}

    for t in trilhas:
        slug = t.get("slug") or t.get("assunto", "").lower().replace(" ", "-")
        nome = t.get("nome") or slug
        assunto = t.get("assunto") or nome
        pasta = PASTA / bs.sanejar(nome, 60)
        pasta.mkdir(parents=True, exist_ok=True)
        print("")
        print("== %s (%s) · %s" % (nome, assunto, t.get("url")))

        try:
            if t.get("videos"):
                itens = listar_videos(t["videos"], ytdlp)
            else:
                itens = listar(t["url"], ytdlp, maximo=t.get("varrer", 30))
        except Exception as e:
            print("   [erro ao listar] %s" % e)
            continue
        if not itens:
            print("   [vazio] nao consegui listar (canal privado? bloqueado?)")
            continue

        # o mais recentes primeiro (o yt-dlp lista do mais novo pro mais antigo
        # em canais; em playlists pode vir em ordem -> inverte se vierem antigos)
        if t.get("ordem") == "antigo":
            itens = list(reversed(itens))

        # filtro de duracao: o bloco do dia e de 40 min. Short (abaixo de 2 min)
        # nao serve, e aula de 60+ min nao cabe no bloco.
        # Na curadoria por EPISODIO o filtro so avisa (a escolha foi manual).
        if t.get("videos"):
            for it in itens:
                d = (it.get("duracao_ms") or 0) / 60000.0
                if d and not (MIN_SEG / 60.0 <= d <= MAX_SEG / 60.0):
                    print("   [aviso] %s tem %.1f min (fora do bloco de 40)"
                          % (it["titulo"][:40], d))
        else:
            antes = len(itens)
            itens = [it for it in itens
                     if not it.get("duracao_ms") or (MIN_SEG * 1000 <= it["duracao_ms"] <= MAX_SEG * 1000)]
            pulados = antes - len(itens)
            if pulados:
                print("   %d item(ns) fora da faixa %d-%d min (curto ou longo demais)"
                      % (pulados, MIN_SEG, MAX_SEG))

        quantos = t.get("itens", 3) if limite is None else limite
        escolhidos = itens[:quantos]
        salvos = []
        for it in escolhidos:
            nome_arq = "%s - %s - %s.mp3" % (it["id"], bs.sanejar(it.get("canal") or t.get("canal") or "Video", 45),
                                            bs.sanejar(it["titulo"], 60))
            destino = pasta / nome_arq
            if not destino.exists():
                print("   baixando: %s" % it["titulo"][:56])
                ok = False
                for extra in (None, "youtube:player_client=tv", "youtube:player_client=web_safari"):
                    saida = baixar(ytdlp, it["id"], Path(str(destino)[:-4]), extra)
                    if saida:
                        ok = True
                        break
                if not ok:
                    print("      [falhou] %s" % it["titulo"][:40])
                    continue
            log[it["id"]] = {"ok": True, "arquivo": nome_arq, "titulo": it["titulo"]}
            salvos.append({
                "id": it["id"],
                "titulo": it["titulo"],
                "artista": it.get("canal") or t.get("canal") or "",
                "duracao_ms": it.get("duracao_ms") or 0,
                "assunto": assunto,
                "trilha": nome,
                "pasta": pasta.name,
                "arquivo": nome_arq,
                "capa": "",
            })
            LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding="utf-8")

        doc = {
            "id": "trilha:%s" % slug,
            "nome": nome,
            "assunto": assunto,
            "canal": t.get("canal") or "",
            "url": t.get("url"),
            "capa": "",
            "total": len(salvos),
            "duracao_total_ms": sum(f["duracao_ms"] for f in salvos),
            "atualizado_em": time.strftime("%Y-%m-%d %H:%M"),
            "faixas": salvos,
        }
        (CATALOGO / ("%s.json" % slug)).write_text(
            json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
        print("   %d itens salvos em %s" % (len(salvos), pasta.name))

    print("")
    print("agora: python scripts/gerar_manifesto.py  e  python scripts/subir_audio.py")


if __name__ == "__main__":
    main()
