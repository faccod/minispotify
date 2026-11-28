# -*- coding: utf-8 -*-
"""Sobe a biblioteca de audio para o Release do GitHub (repo faccod/minispotify).

Por que Release e nao o repo: o GitHub barra arquivo >100 MB no repo e a pasta
tem 2,3 GB. No Release cabe (2 GB por arquivo) e o navegador continua tocando
direto — testado: responde 206 com Content-Range, ou seja, seek funciona.

Resume: se rodar de novo, pula o que ja foi enviado. Pode derrubar e voltar.

    python scripts/subir_audio.py               # so o que falta
    python scripts/subir_audio.py --limite 5    # testa com 5 faixas
    python scripts/subir_audio.py --repetir     # reenvia tudo
"""
import ctypes
import ctypes.wintypes as w
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MANIFESTO = RAIZ / "dados" / "playlist.json"
MUSICAS = Path(r"C:\Users\Matheus\Documents\Matheus Docs\MinimaX\Radio Loja\MUSICAS")
PROGRESSO = RAIZ / "dados" / "upload-progress.json"

REPO = "faccod/minispotify"
TAG = "v1"
API = "https://api.github.com"
UPLOADS = "https://uploads.github.com"


# ------------------------------------------------------------------ token
class CREDENTIAL(ctypes.Structure):
    _fields_ = [
        ("Flags", w.DWORD), ("Type", w.DWORD), ("TargetName", w.LPWSTR),
        ("Comment", w.LPWSTR), ("LastWritten", ctypes.c_uint64),
        ("CredentialBlobSize", w.DWORD), ("CredentialBlob", ctypes.POINTER(ctypes.c_byte)),
        ("Persist", w.DWORD), ("AttributeCount", w.DWORD),
        ("Attributes", ctypes.c_void_p), ("TargetAlias", w.LPWSTR), ("UserName", w.LPWSTR),
    ]


def ler_token():
    # CI (GitHub Actions) nao tem Gerenciador de Credenciais do Windows:
    # usa o token do ambiente (GITHUB_TOKEN).
    env = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if env:
        return env.strip()
    advapi = ctypes.windll.advapi32
    advapi.CredReadW.argtypes = [w.LPCWSTR, w.DWORD, w.DWORD, ctypes.POINTER(ctypes.POINTER(CREDENTIAL))]
    advapi.CredReadW.restype = w.BOOL
    advapi.CredFree.argtypes = [ctypes.POINTER(CREDENTIAL)]
    advapi.CredFree.restype = None
    pcred = ctypes.POINTER(CREDENTIAL)()
    alvo = os.environ.get("GITHUB_TARGET") or "git:https://github.com"
    if not advapi.CredReadW(alvo, 1, 0, ctypes.byref(pcred)):
        raise SystemExit("token do GitHub nao encontrado no Gerenciador de Credenciais")
    cred = pcred.contents
    bruto = ctypes.string_at(cred.CredentialBlob, cred.CredentialBlobSize)
    advapi.CredFree(pcred)
    token = bruto.decode("utf-16-le").rstrip("\x00").strip()
    if not token:
        raise SystemExit("token vazio")
    return token


def api(method, url, token, dados=None, corpo=None, content_type=None, tentativas=4):
    headers = {
        "Authorization": "Bearer " + token,
        "Accept": "application/vnd.github+json",
        "User-Agent": "minispotify",
    }
    if content_type:
        headers["Content-Type"] = content_type
    body = None
    if dados is not None:
        body = json.dumps(dados).encode("utf-8")
        headers.setdefault("Content-Type", "application/json")
    elif corpo is not None:
        body = corpo
    for tent in range(tentativas):
        req = urllib.request.Request(url, method=method, data=body, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=900) as r:
                txt = r.read().decode("utf-8", "replace")
                return r.status, (json.loads(txt) if txt.strip() else {})
        except urllib.error.HTTPError as e:
            txt = e.read().decode("utf-8", "replace")
            if e.code in (502, 503, 504) and tent < tentativas - 1:
                espera = 5 * (tent + 1)
                print("      ... %s, tento de novo em %ds" % (e.code, espera))
                time.sleep(espera)
                continue
            return e.code, txt
        except Exception as e:
            if tent < tentativas - 1:
                time.sleep(5 * (tent + 1))
                continue
            raise
    return 0, ""


def achar_ffmpeg():
    exe = os.environ.get("FFMPEG")
    if exe and Path(exe).exists():
        return exe
    import shutil
    achado = shutil.which("ffmpeg")
    if achado:
        return achado
    base = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages"
    for padrao in ("Gyan.FFmpeg*/ffmpeg-*/bin/ffmpeg.exe", "*/ffmpeg-*/bin/ffmpeg.exe"):
        achados = sorted(base.glob(padrao))
        if achados:
            return str(achados[-1])
    return None


def converter_para_mp3(origem, destino):
    ffmpeg = achar_ffmpeg()
    if not ffmpeg:
        raise SystemExit("ffmpeg nao encontrado (necessario para converter .webm)")
    subprocess.run([ffmpeg, "-y", "-i", str(origem), "-codec:a", "libmp3lame", "-q:a", "4", str(destino)],
                   check=True, capture_output=True)


def main():
    repetir = "--repetir" in sys.argv
    limite = None
    for i, a in enumerate(sys.argv):
        if a == "--limite" and i + 1 < len(sys.argv):
            limite = int(sys.argv[i + 1])

    token = ler_token()
    print("[OK] token do GitHub lido (%d chars, nao impresso)" % len(token))

    doc = json.loads(MANIFESTO.read_text(encoding="utf-8"))
    faixas = doc["faixas"]

    # release (cria se nao existir)
    status, rel = api("GET", "%s/repos/%s/releases/tags/%s" % (API, REPO, TAG), token)
    if status != 200:
        print("[..] criando release %s" % TAG)
        status, rel = api("POST", "%s/repos/%s/releases" % (API, REPO), token, {
            "tag_name": TAG,
            "name": "Biblioteca de audio",
            "body": "Faixas do Mini Spotify. Nao apague: o app aponta pra cá.",
            "draft": False, "prerelease": False,
        })
        if status not in (200, 201):
            raise SystemExit("criacao do release falhou (%s): %s" % (status, rel))
    rid = rel["id"]
    print("[OK] release id=%s  %s" % (rid, rel.get("html_url", "")))

    # ja enviados
    enviados = {}
    pagina = 1
    while True:
        status, assets = api("GET", "%s/repos/%s/releases/%s/assets?per_page=100&page=%d" % (API, REPO, rid, pagina), token)
        if status != 200 or not assets:
            break
        for a in assets:
            enviados[a["name"]] = a["size"]
        if len(assets) < 100:
            break
        pagina += 1
    print("[OK] %d arquivos ja no release" % len(enviados))

    progresso = {}
    if PROGRESSO.exists():
        try:
            progresso = json.loads(PROGRESSO.read_text(encoding="utf-8"))
        except Exception:
            progresso = {}

    tmp = RAIZ / "dados" / "_tmp"
    tmp.mkdir(parents=True, exist_ok=True)
    total_bytes = sum(f["bytes"] for f in faixas)
    enviados_bytes = 0
    feitos = 0
    inicio = time.time()

    for f in faixas:
        vid = f["id"]
        nome = vid + ".mp3"
        base = (MUSICAS if f.get("origem") == "loja"
                else (RAIZ / "trilhas" if f.get("origem") == "trilha" else RAIZ / "biblioteca"))
        origem_rel = base / f["arquivo_origem"]
        if not origem_rel.exists():
            print("  [PULOU] arquivo local ausente: %s" % f["arquivo_origem"])
            continue
        if not repetir and nome in enviados:
            continue
        if limite is not None and feitos >= limite:
            print("[..] limite de %d faixas atingido" % limite)
            break

        fonte = origem_rel
        converter = False
        if origem_rel.suffix.lower() != ".mp3":
            fonte = tmp / nome
            converter = True

        print("  [%d/%d] %s  %s" % (feitos + 1, len(faixas), nome, f["titulo"][:42]))
        try:
            if converter:
                converter_para_mp3(origem_rel, fonte)
            dados = fonte.read_bytes()
            status, resp = api(
                "POST",
                "%s/repos/%s/releases/%s/assets?name=%s" % (UPLOADS, REPO, rid, nome),
                token, corpo=dados, content_type="application/octet-stream")
            if status not in (201, 200):
                print("      [ERRO %s] %s" % (status, str(resp)[:200]))
                progresso[vid] = {"erro": str(resp)[:200]}
            else:
                enviados[nome] = len(dados)
                progresso[vid] = {"ok": True, "bytes": len(dados)}
                feitos += 1
                enviados_bytes += len(dados)
                decorrido = time.time() - inicio
                vel = enviados_bytes / max(1, decorrido)
                resta = total_bytes - enviados_bytes
                print("      ok  %.1f MB | %.1f MB/s | falta ~%.0f min" % (
                    len(dados) / 1048576, vel / 1048576, resta / max(1, vel) / 60))
            PROGRESSO.write_text(json.dumps(progresso, ensure_ascii=False, indent=1), encoding="utf-8")
        finally:
            if converter and fonte.exists():
                fonte.unlink()

    print("")
    print("resumo: %d faixas enviadas agora | %d arquivos no release | %.2f GB no total" % (
        feitos, len(enviados), sum(enviados.values()) / 1024 ** 3))
    print("app: https://faccod.github.io/%s/" % REPO.split("/")[-1])


if __name__ == "__main__":
    main()
