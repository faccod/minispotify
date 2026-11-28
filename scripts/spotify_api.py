# -*- coding: utf-8 -*-
"""Cliente da Spotify Web API (PKCE + refresh) e helpers de paginacao.

Por que PKCE: app estatico (GitHub Pages) nao tem back-end, entao nao existe
client_secret. O PKCE troca um "code_verifier" por token direto do navegador
ou do script — sem segredo nenhum no cliente.

Onde o token fica:
  .credenciais/spotify.json   (fora do git — o .gitignore barra a pasta)
  OU no ambiente:  SPOTIFY_CLIENT_ID + SPOTIFY_REFRESH_TOKEN   (CI)

O refresh_token e o unico segredo de verdade: nunca vai pro chat, nem pra
memoria, nem pro quadro, nem pro git.

    python scripts/spotify_api.py --status
"""
import base64
import hashlib
import json
import os
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CRED_DIR = RAIZ / ".credenciais"
CRED = CRED_DIR / "spotify.json"

ACCOUNTS = "https://accounts.spotify.com"
API = "https://api.spotify.com/v1"

SCOPES = "playlist-read-private playlist-read-collaborative user-read-private user-read-email"
REDIRECT_LOCAL = "http://127.0.0.1:8899/callback"
PORTA_LOCAL = 8899


# ------------------------------------------------------------------ credencial
def carregar_credencial():
    """Le a credencial do arquivo ou do ambiente (CI)."""
    env_client = os.environ.get("SPOTIFY_CLIENT_ID")
    env_refresh = os.environ.get("SPOTIFY_REFRESH_TOKEN")
    if env_client and env_refresh:
        return {"client_id": env_client, "refresh_token": env_refresh,
                "access_token": None, "expires_em": 0}
    if CRED.exists():
        try:
            return json.loads(CRED.read_text(encoding="utf-8"))
        except Exception:
            pass
    raise SystemExit(
        "sem credencial do Spotify.\n"
        "  local:  python scripts/auth_spotify.py --client-id <SEU_CLIENT_ID>\n"
        "  CI:     SPOTIFY_CLIENT_ID + SPOTIFY_REFRESH_TOKEN no ambiente")


def salvar_credencial(client_id, access_token, refresh_token, expires_in):
    CRED_DIR.mkdir(parents=True, exist_ok=True)
    doc = {
        "client_id": client_id,
        "access_token": access_token,
        "refresh_token": refresh_token,
        "expires_em": int(time.time()) + int(expires_in or 3600),
        "salvo_em": time.strftime("%Y-%m-%d %H:%M"),
    }
    CRED.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    try:
        os.chmod(CRED, 0o600)
    except Exception:
        pass
    return doc


def client_id_atual():
    cid = os.environ.get("SPOTIFY_CLIENT_ID")
    if cid:
        return cid
    try:
        return carregar_credencial().get("client_id")
    except SystemExit:
        return None


# ------------------------------------------------------------------ HTTP
def _post(url, dados, headers=None, timeout=40):
    corpo = urllib.parse.urlencode(dados).encode("utf-8")
    req = urllib.request.Request(url, data=corpo, method="POST",
                                 headers=headers or {"Content-Type": "application/x-www-form-urlencoded"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode("utf-8", "replace") or "{}")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")


def renovar(client_id, refresh_token):
    status, doc = _post(ACCOUNTS + "/api/token", {
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
        "client_id": client_id,
    })
    if status != 200:
        raise RuntimeError("renovacao falhou (%s): %s" % (status, str(doc)[:200]))
    return doc


def access_token():
    """Devolve um access_token valido (renova se precisar)."""
    cred = carregar_credencial()
    cid = cred.get("client_id")
    rt = cred.get("refresh_token")
    if not cid or not rt:
        raise SystemExit("credencial incompleta (falta client_id ou refresh_token)")
    if cred.get("access_token") and cred.get("expires_em", 0) > time.time() + 60:
        return cred["access_token"]
    doc = renovar(cid, rt)
    salvar_credencial(cid, doc.get("access_token"), doc.get("refresh_token") or rt,
                      doc.get("expires_in"))
    return doc["access_token"]


def api_get(caminho, params=None, token=None, tentativas=4):
    tok = token or access_token()
    url = API + caminho
    if params:
        url += "?" + urllib.parse.urlencode(params)
    headers = {"Authorization": "Bearer " + tok, "Accept": "application/json"}
    for tent in range(tentativas):
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.status, json.loads(r.read().decode("utf-8", "replace") or "{}")
        except urllib.error.HTTPError as e:
            corpo = e.read().decode("utf-8", "replace")
            if e.code in (429, 502, 503, 504) and tent < tentativas - 1:
                espera = 5 * (tent + 1)
                print("   ... %s, tento de novo em %ds" % (e.code, espera))
                time.sleep(espera)
                continue
            return e.code, corpo
        except Exception:
            if tent < tentativas - 1:
                time.sleep(3 * (tent + 1))
                continue
            raise
    return 0, ""


def paginar(caminho, params=None, token=None, chave="items"):
    """Roda a paginacao da API e devolve a lista inteira."""
    params = dict(params or {})
    params.setdefault("limit", 50)
    saida = []
    while True:
        status, doc = api_get(caminho, params, token=token)
        if status != 200:
            raise RuntimeError("API %s -> %s: %s" % (caminho, status, str(doc)[:200]))
        if not isinstance(doc, dict):
            break
        saida.extend(doc.get(chave) or [])
        url = doc.get("next")
        if not url:
            break
        # a API devolve a URL completa da proxima pagina
        caminho = url.split("/v1", 1)[-1]
        params = {}
    return saida


# ------------------------------------------------------------------ PKCE
def _challenge(verifier):
    d = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(d).decode("ascii").rstrip("=")


def url_autorizacao(client_id, redirect_uri, verifier, state):
    q = urllib.parse.urlencode({
        "client_id": client_id,
        "response_type": "code",
        "redirect_uri": redirect_uri,
        "scope": SCOPES,
        "code_challenge_method": "S256",
        "code_challenge": _challenge(verifier),
        "state": state,
    })
    return ACCOUNTS + "/authorize?" + q


class _Callback(BaseHTTPRequestHandler):
    codigo = {"code": None, "erro": None}

    def do_GET(self):
        partes = urllib.parse.urlparse(self.path)
        params = urllib.parse.parse_qs(partes.query)
        if partes.path == "/callback":
            _Callback.codigo["code"] = (params.get("code") or [None])[0]
            _Callback.codigo["erro"] = (params.get("error") or [None])[0]
            corpo = b"<!doctype html><meta charset=utf-8><h3>Mini Spotify</h3><p>Autorizado. Pode fechar esta aba.</p>"
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(corpo)))
            self.end_headers()
            self.wfile.write(corpo)
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, *args):
        pass


def fluxo_pkce(client_id, redirect_uri=REDIRECT_LOCAL, porta=PORTA_LOCAL, abrir=True, minutos=5):
    """Abre o navegador, espera o callback e devolve o dict do token."""
    verifier = secrets.token_urlsafe(64)
    state = secrets.token_urlsafe(16)
    url = url_autorizacao(client_id, redirect_uri, verifier, state)
    print("1) abrindo o navegador para voce autorizar o Mini Spotify...")
    print("   (se nao abrir, copie esta URL no Chrome)")
    print("   " + url)
    if abrir:
        try:
            webbrowser.open(url)
        except Exception:
            pass

    srv = HTTPServer(("127.0.0.1", porta), _Callback)
    srv.timeout = 5
    fim = time.time() + minutos * 60
    codigo = None
    while time.time() < fim:
        srv.handle_request()
        if _Callback.codigo["code"] or _Callback.codigo["erro"]:
            break
    try:
        srv.server_close()
    except Exception:
        pass
    if _Callback.codigo["erro"]:
        raise RuntimeError("o Spotify recusou: %s" % _Callback.codigo["erro"])
    codigo = _Callback.codigo["code"]
    if not codigo:
        raise RuntimeError("tempo esgotado sem autorizacao")

    status, doc = _post(ACCOUNTS + "/api/token", {
        "grant_type": "authorization_code",
        "code": codigo,
        "redirect_uri": redirect_uri,
        "client_id": client_id,
        "code_verifier": verifier,
    })
    if status != 200:
        raise RuntimeError("troca do code por token falhou (%s): %s" % (status, str(doc)[:300]))
    return doc


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--status", action="store_true")
    args = ap.parse_args()
    if args.status:
        cred = carregar_credencial()
        print("client_id:", (cred.get("client_id") or "")[:8] + "...")
        print("refresh_token:", "sim" if cred.get("refresh_token") else "nao")
        print("access_token :", "valido" if cred.get("access_token") else "-")
        print("arquivo      :", CRED)
        return
    print(__doc__)


if __name__ == "__main__":
    main()
