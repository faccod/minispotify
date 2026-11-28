# -*- coding: utf-8 -*-
"""Servidor local do Mini Spotify.

Sobe o app (index.html etc.) E a pasta MUSICAS do Radio Loja, com suporte a
Range — sem isso o navegador nao consegue "arrastar" a barra de progresso.

    python scripts/servidor_audio.py            # porta 8787
    python scripts/servidor_audio.py 9000       # outra porta

Depois abre no celular: http://<IP-DO-PC>:8787
Regras: nao publica nada, nao sai pra internet, so na rede local.
"""
import http.server
import ipaddress
import os
import re
import shutil
import socket
import socketserver
import sys
import urllib.parse
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MUSICAS = Path(r"C:\Users\Matheus\Documents\Matheus Docs\MinimaX\Radio Loja\MUSICAS")
BIBLIOTECA = RAIZ / "biblioteca"

TIPOS = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".mp3": "audio/mpeg",
    ".webm": "audio/webm",
    ".m4a": "audio/mp4",
    ".opus": "audio/ogg",
}


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # self.path vem cru (com %20, %C3%B3...) -> precisa decodificar
        clean = urllib.parse.unquote(path.split("?", 1)[0].split("#", 1)[0])
        clean = urllib.parse.unquote(clean)
        if clean.startswith("/musicas/"):
            rel = clean[len("/musicas/"):]
            return str(MUSICAS / rel)
        if clean.startswith("/biblioteca/"):
            rel = clean[len("/biblioteca/"):]
            return str(BIBLIOTECA / rel)
        if clean in ("", "/", "/index.html"):
            return str(RAIZ / "index.html")
        alvo = (RAIZ / clean.lstrip("/")).resolve()
        try:
            alvo.relative_to(RAIZ.resolve())
        except ValueError:
            return str(RAIZ / "index.html")
        return str(alvo)

    def guess_type(self, path):
        ext = os.path.splitext(path)[1].lower()
        return TIPOS.get(ext, "application/octet-stream")

    def end_headers(self):
        # o manifesto e a lista nao podem ficar presos no cache do navegador
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        """Suporta Range (206) — sem isso o navegador nao consegue arrastar a barra."""
        caminho = self.translate_path(self.path)
        faixa = self.headers.get("Range")
        if not faixa or not os.path.isfile(caminho):
            self._range_len = None
            return super().send_head()

        m = re.match(r"bytes=(\d*)-(\d*)$", faixa.strip())
        if not m:
            self.send_error(400, "Range invalido")
            return None
        tamanho = os.path.getsize(caminho)
        inicio = int(m.group(1)) if m.group(1) else 0
        fim = int(m.group(2)) if m.group(2) else tamanho - 1
        if inicio >= tamanho or inicio > fim:
            self.send_response(416)
            self.send_header("Content-Range", "bytes */%d" % tamanho)
            self.end_headers()
            return None
        if fim >= tamanho:
            fim = tamanho - 1
        self._range_len = fim - inicio + 1

        f = open(caminho, "rb")
        f.seek(inicio)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(caminho))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", "bytes %d-%d/%d" % (inicio, fim, tamanho))
        self.send_header("Content-Length", str(self._range_len))
        self.send_header("Last-Modified", self.date_time_string(os.path.getmtime(caminho)))
        self.end_headers()
        return f

    def copyfile(self, source, outputfile):
        restante = getattr(self, "_range_len", None)
        if restante is None:
            shutil.copyfileobj(source, outputfile)
            return
        while restante > 0:
            bloco = source.read(min(65536, restante))
            if not bloco:
                break
            outputfile.write(bloco)
            restante -= len(bloco)

    def do_GET(self):
        if self.path.startswith("/musicas/") or self.path.startswith("/biblioteca/"):
            caminho = Path(self.translate_path(self.path))
            if not caminho.exists() or not caminho.is_file():
                self.send_error(404, "audio nao encontrado")
                return
            base = MUSICAS if self.path.startswith("/musicas/") else BIBLIOTECA
            if not base.exists() or not caminho.resolve().is_relative_to(base.resolve()):
                self.send_error(403)
                return
        super().do_GET()

    def log_message(self, fmt, *args):
        pass  # silencio: o terminal fica limpo


def ip_local():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"
    finally:
        s.close()


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8787
    if not MUSICAS.exists():
        print("AVISO: pasta MUSICAS nao encontrada (%s)" % MUSICAS)
    srv = Server(("0.0.0.0", porta), Handler)
    ip = ip_local()
    print("=" * 58)
    print("  Mini Spotify rodando")
    print("  neste PC   : http://127.0.0.1:%d" % porta)
    print("  no celular : http://%s:%d" % (ip, porta))
    print("  audio      : %s" % (MUSICAS if MUSICAS.exists() else "(nao encontrado)"))
    print("  Ctrl+C para parar")
    print("=" * 58)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nparado.")


if __name__ == "__main__":
    main()
