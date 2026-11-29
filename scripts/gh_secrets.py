"""Gerencia os secrets do GitHub Actions do Minispotify via API (sem gh CLI).

Usa o token do Git Credential Manager (git credential fill) e a API de
secrets, que exige "sealed box" (libsodium). O `nacl` faz isso nativamente.

Uso:
    python scripts/gh_secrets.py listar
    python scripts/gh_secrets.py gravar SPOTIFY_CLIENT_ID=... SPOTIFY_REFRESH_TOKEN=...
"""
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request

REPO = "faccod/minispotify"
GIT_EXE = os.path.expandvars(
    r"%LOCALAPPDATA%\GitHubDesktop\app-3.6.5\resources\app\git\mingw64\bin\git.exe"
)


def token_gcm():
    """Pega o token OAuth do Git Credential Manager sem imprimir."""
    proc = subprocess.run(
        [GIT_EXE, "credential", "fill"],
        input="protocol=https\nhost=github.com\n\n",
        capture_output=True,
        text=True,
        timeout=60,
    )
    for linha in proc.stdout.splitlines():
        if linha.startswith("password="):
            return linha.split("=", 1)[1].strip()
    raise SystemExit("NAO_ENCONTROU_TOKEN_GCM")


def api_get(tok, path):
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={
            "Authorization": f"Bearer {tok}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "minispotify-scripts",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def api_put(tok, path, payload):
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        data=body,
        method="PUT",
        headers={
            "Authorization": f"Bearer {tok}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json",
            "User-Agent": "minispotify-scripts",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.status, json.loads(r.read().decode("utf-8") or "{}")


def lista_publica(repo_pub, tok):
    """Busca a chave publica do repo (base64) para o sealed box."""
    url = f"https://api.github.com/repos/{repo_pub}/actions/secrets/public-key"
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {tok}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "minispotify-scripts",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def gravar(tok, nome, valor):
    import base64
    import nacl.public

    pub = lista_publica(REPO, tok)
    # A chave publica do GitHub vem em base64 (32 bytes crus por baixo).
    raw = base64.b64decode(pub["key"])
    box = nacl.public.SealedBox(nacl.public.PublicKey(raw))
    sealed = box.encrypt(valor.encode("utf-8"))
    payload = {
        "encrypted_value": base64.b64encode(sealed).decode("ascii"),
        "key_id": pub["key_id"],
    }
    status, _ = api_put(tok, f"/repos/{REPO}/actions/secrets/{nome}", payload)
    return status


def main():
    acao = sys.argv[1] if len(sys.argv) > 1 else "listar"
    tok = token_gcm()
    print(f"token_gcm: len={len(tok)}")

    if acao == "listar":
        dados = api_get(tok, f"/repos/{REPO}/actions/secrets")
        total = dados.get("total_count", 0)
        print(f"secrets_count: {total}")
        for s in dados.get("secrets", []):
            print(f"  - {s['name']} (criado {s.get('created_at','?')[:10]})")
        return

    if acao == "gravar":
        for par in sys.argv[2:]:
            nome, _, valor = par.partition("=")
            status = gravar(tok, nome, valor)
            print(f"  gravado {nome} -> HTTP {status} (len valor={len(valor)})")
        dados = api_get(tok, f"/repos/{REPO}/actions/secrets")
        print(f"secrets_count agora: {dados.get('total_count', 0)}")
        for s in dados.get("secrets", []):
            print(f"  - {s['name']}")
        return

    raise SystemExit(f"acao desconhecida: {acao}")


if __name__ == "__main__":
    try:
        main()
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code}: {e.read().decode('utf-8', 'replace')[:400]}")
        raise SystemExit(1)
