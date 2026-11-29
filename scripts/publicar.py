# -*- coding: utf-8 -*-
"""Publica o Mini Spotify: cria o repo, sobe os arquivos e ativa o GitHub Pages.

Padrao do Matheus (como o agenda-bl7cf2bz): repo publico + Pages direto da
branch main, sem workflow — o proprio Pages faz o deploy.

    python scripts/publicar.py              # cria/publish
    python scripts/publicar.py --so-push    # so reenvia os arquivos

O token vem do Gerenciador de Credenciais do Windows (GCM), nunca de arquivo.
"""
import ctypes
import ctypes.wintypes as w
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
REPO = "minispotify"
USUARIO = "faccod"
API = "https://api.github.com"


class CREDENTIAL(ctypes.Structure):
    _fields_ = [
        ("Flags", w.DWORD), ("Type", w.DWORD), ("TargetName", w.LPWSTR),
        ("Comment", w.LPWSTR), ("LastWritten", ctypes.c_uint64),
        ("CredentialBlobSize", w.DWORD), ("CredentialBlob", ctypes.POINTER(ctypes.c_byte)),
        ("Persist", w.DWORD), ("AttributeCount", w.DWORD),
        ("Attributes", ctypes.c_void_p), ("TargetAlias", w.LPWSTR), ("UserName", w.LPWSTR),
    ]


def ler_token():
    advapi = ctypes.windll.advapi32
    advapi.CredReadW.argtypes = [w.LPCWSTR, w.DWORD, w.DWORD, ctypes.POINTER(ctypes.POINTER(CREDENTIAL))]
    advapi.CredReadW.restype = w.BOOL
    advapi.CredFree.argtypes = [ctypes.POINTER(CREDENTIAL)]
    advapi.CredFree.restype = None
    pcred = ctypes.POINTER(CREDENTIAL)()
    if not advapi.CredReadW("git:https://github.com", 1, 0, ctypes.byref(pcred)):
        raise SystemExit("token do GitHub nao encontrado")
    cred = pcred.contents
    bruto = ctypes.string_at(cred.CredentialBlob, cred.CredentialBlobSize)
    advapi.CredFree(pcred)
    return bruto.decode("utf-16-le").rstrip("\x00").strip()


def api(method, url, token, dados=None):
    headers = {
        "Authorization": "Bearer " + token,
        "Accept": "application/vnd.github+json",
        "User-Agent": "minispotify",
    }
    body = None
    if dados is not None:
        body = json.dumps(dados).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, method=method, data=body, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            txt = r.read().decode("utf-8", "replace")
            return r.status, (json.loads(txt) if txt.strip() else {})
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")


def achar_git():
    import shutil
    achado = shutil.which("git")
    if achado:
        return achado
    base = Path(os.environ.get("LOCALAPPDATA", "")) / "GitHubDesktop"
    if base.exists():
        versoes = sorted(base.glob("app-*"))
        if versoes:
            cand = versoes[-1] / "resources/app/git/mingw64/bin/git.exe"
            if cand.exists():
                return str(cand)
    for c in (r"C:\Program Files\Git\cmd\git.exe", r"C:\Program Files\Git\bin\git.exe"):
        if Path(c).exists():
            return c
    raise SystemExit("git nao encontrado (instale Git ou GitHub Desktop)")


def main():
    so_push = "--so-push" in sys.argv
    token = ler_token()
    git = achar_git()
    print("[OK] git:", git)

    if not so_push:
        status, repo = api("GET", "%s/repos/%s/%s" % (API, USUARIO, REPO), token)
        if status == 200:
            print("[OK] repo ja existe:", repo["html_url"])
        else:
            status, repo = api("POST", "%s/user/repos" % API, token, {
                "name": REPO,
                "description": "Mini Spotify — player de musica pessoal (GitHub Pages)",
                "private": False,          # Pages no plano gratis so funciona em repo publico
                "auto_init": False,
                "has_pages": True,
            })
            if status not in (200, 201):
                raise SystemExit("criacao do repo falhou (%s): %s" % (status, repo))
            print("[OK] repo criado:", repo["html_url"])

    # .nojekyll: sem isso o Pages ignora pasta comecada com _
    (RAIZ / ".nojekyll").write_text("", encoding="utf-8")

    env = dict(os.environ)
    env["GCM_INTERACTIVE"] = "never"
    env["GIT_TERMINAL_PROMPT"] = "0"

    # ⚠️ NAO reinicia o repo: o workflow de sincronizacao commita todo dia e um
    # `git init` + `push --force` apagaria esses commits. O historico e sacred.
    tem_git = (RAIZ / ".git").exists()
    comandos = []
    if not tem_git:
        comandos += [
            [git, "init", "-b", "main"],
            [git, "config", "user.name", "Mavis"],
            [git, "config", "user.email", "faccod@gmail.com"],
            [git, "remote", "remove", "origin"],
            [git, "remote", "add", "origin", "https://github.com/%s/%s.git" % (USUARIO, REPO)],
        ]
    else:
        comandos += [
            [git, "config", "user.name", "Mavis"],
            [git, "config", "user.email", "faccod@gmail.com"],
            # remote SEM token: o GCM (Git Credential Manager) entrega a credencial
            # na hora do push. Assim o token NUNCA fica gravado no .git/config.
            [git, "remote", "set-url", "origin", "https://github.com/%s/%s.git" % (USUARIO, REPO)],
        ]
    # mensagem opcional: python scripts/publicar.py "fix: o que mudou"
    msg = " ".join(a for a in sys.argv[1:] if not a.startswith("--")) \
        or "feat: Mini Spotify v1 (player pessoal de musica)"
    comandos += [
        [git, "add", "-A"],
        [git, "commit", "-m", msg],
        [git, "push", "-u", "origin", "main"],
    ]
    for cmd in comandos:
        r = subprocess.run(cmd, cwd=RAIZ, capture_output=True, text=True, env=env)
        if r.returncode != 0:
            if "nothing to commit" in (r.stdout + r.stderr):
                continue
            print("[ERRO] %s -> %s" % (" ".join(cmd[:3]), (r.stderr or r.stdout)[:300]))
            if cmd[1] == "push":
                print("   (se for 'non-fast-forward', o workflow commitou depois: "
                      "rode `git pull --rebase origin main` e tente de novo)")
                raise SystemExit(1)
        else:
            print("[OK] %s" % " ".join(cmd[:3]))

    status, pages = api("POST", "%s/repos/%s/%s/pages" % (API, USUARIO, REPO), token,
                        {"source": {"branch": "main", "path": "/"}})
    if status in (201, 204, 409):
        print("[OK] GitHub Pages ativado")
    else:
        print("[WARN] Pages: %s %s" % (status, str(pages)[:200]))

    print("")
    print("=" * 58)
    print("  APP:  https://%s.github.io/%s/" % (USUARIO, REPO))
    print("  Audio: pasta audio/ no repo (96k, mesma origem -> iPhone toca)")
    print("         + Release v1 como reserva")
    print("=" * 58)


if __name__ == "__main__":
    main()
