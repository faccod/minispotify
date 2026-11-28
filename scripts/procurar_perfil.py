# -*- coding: utf-8 -*-
"""Descobre o username do Spotify do Matheus e as playlists publicas dele,
usando a API interna que o proprio site do Spotify usa (token anonimo).

    python scripts/procurar_perfil.py matheus
"""
import json
import sys
import urllib.error
import urllib.parse
import urllib.request

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36")
PARTNER = "https://api-partner.spotify.com/pathfinder/v1/query"


def token_anonimo():
    url = "https://open.spotify.com/get_access_token?reason=transport&productType=web_player"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return json.loads(r.read().decode())["accessToken"]
    except Exception as e:
        print("  token anonimo falhou: %s" % e)
        return None


def chamar(token, operation, variables):
    url = PARTNER + "?operationName=" + operation + "&variables=" + urllib.parse.quote(json.dumps(variables))
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Authorization": "Bearer " + token,
        "Accept": "application/json",
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())


def main():
    termo = sys.argv[1] if len(sys.argv) > 1 else "matheus"
    token = token_anonimo()
    if not token:
        return
    print("token anonimo ok")

    print("\n=== busca de usuario ===")
    try:
        d = chamar(token, "searchUsers", {"searchTerm": termo, "limit": 10, "offset": 0})
        items = d.get("data", {}).get("users", {}).get("items", [])
        print("  %d resultados" % len(items))
        for it in items:
            p = it.get("profile", {})
            print("   %-24s | %-30s | %s" % (p.get("username"), (p.get("name") or "")[:30], p.get("uri")))
    except Exception as e:
        print("  busca falhou: %s" % e)

    print("\n=== playlists publicas (por username) ===")
    for username in sys.argv[2:] or []:
        try:
            d = chamar(token, "profilePlaylists", {
                "username": username,
                "first": 50,
                "after": None,
                "includePlaylists": True,
                "includeFollowing": False,
                "includeSubscribers": False,
                "includeAlbums": False,
                "includeArtists": False,
                "includePodcasts": False,
                "includeVideos": False,
            })
            prof = d.get("data", {}).get("profile", {}) or d.get("data", {}).get("user", {})
            print("  %s -> %s" % (username, json.dumps(d.get("data", {}))[:200]))
        except urllib.error.HTTPError as e:
            print("  %s -> HTTP %s" % (username, e.code))
        except Exception as e:
            print("  %s -> %s" % (username, e))


if __name__ == "__main__":
    main()
