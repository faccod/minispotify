# -*- coding: utf-8 -*-
"""Autoriza o Mini Spotify na conta do Matheus (PKCE) e guarda o token.

Roda UMA vez no PC. Abre o navegador, ele loga e clica em "Autorizar", e o
script guarda o token em .credenciais/spotify.json (fora do git).

    python scripts/auth_spotify.py --client-id 4a1b2c3d4e5f...

Se o redirect URI der erro no Spotify, cadastre no dashboard:
    http://127.0.0.1:8899/callback        (este script)
    https://faccod.github.io/minispotify/  (o app no navegador)

Nada de senha: e PKCE. O refresh_token que fica gravado e o unico segredo e
ele NUNCA entra no chat, no quadro, na memoria ou no git.
"""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import spotify_api as sa  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--client-id", help="Client ID do app (developer.spotify.com)")
    ap.add_argument("--redirect-uri", default=sa.REDIRECT_LOCAL)
    ap.add_argument("--porta", type=int, default=sa.PORTA_LOCAL)
    ap.add_argument("--sem-navegador", action="store_true")
    args = ap.parse_args()

    client_id = args.client_id or sa.client_id_atual()
    if not client_id:
        print("Falta o Client ID. Uso:")
        print("   python scripts/auth_spotify.py --client-id <SEU_CLIENT_ID>")
        raise SystemExit(1)
    # o Client ID mudou de formato: o antigo era 32 hex, o novo (dashboard 2025+)
    # vem como "spak_<32 chars>". Aceita os dois.
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,64}", client_id):
        print("Client ID invalido (esperado: 32 caracteres, com ou sem o prefixo spak_)")
        raise SystemExit(1)

    print("Client ID: %s..." % client_id[:8])
    doc = sa.fluxo_pkce(client_id, args.redirect_uri, args.porta,
                        abrir=not args.sem_navegador)
    sa.salvar_credencial(client_id, doc.get("access_token"),
                         doc.get("refresh_token"), doc.get("expires_in"))
    print("")
    print("[OK] autorizado. Token guardado em %s" % sa.CRED)
    print("     refresh_token: %s chars (nao impresso)" % len(doc.get("refresh_token") or ""))

    # teste de fumaca: chama a API
    status, me = sa.api_get("/me")
    if status == 200:
        print("     conta: %s (%s)" % (me.get("display_name") or me.get("id"),
                                       me.get("product") or "?"))
    else:
        print("     [aviso] /me respondeu %s" % status)


if __name__ == "__main__":
    main()
