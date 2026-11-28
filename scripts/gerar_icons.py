# -*- coding: utf-8 -*-
"""Gera os icones do PWA (sem marca d'agua, feito na mao).

    python scripts/gerar_icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
OUT = RAIZ / "icons"

VERDE = (30, 215, 96)
VERDE_ESC = (13, 110, 61)
FUNDO = (11, 11, 15)


def nota(d, cx, cy, s, cor=(255, 255, 255)):
    """Desenha uma nota musical (colcheia) centrada em (cx, cy), escala s."""
    # cabeca da nota (elipse)
    larg, alt = int(s * 0.30), int(s * 0.23)
    d.ellipse([cx - larg, cy - alt // 2, cx + larg, cy + alt // 2], fill=cor)
    # haste
    haste = max(2, int(s * 0.085))
    d.rectangle([cx + larg - haste, cy - s * 0.86, cx + larg, cy + alt // 2], fill=cor)
    # bandeirinha
    d.polygon([
        (cx + larg, cy - s * 0.86),
        (cx + larg + s * 0.46, cy - s * 0.70),
        (cx + larg + s * 0.46, cy - s * 0.42),
        (cx + larg, cy - s * 0.56),
    ], fill=cor)


def icone(tam, maskable=False):
    img = Image.new("RGB", (tam, tam), FUNDO)
    d = ImageDraw.Draw(img)
    cx, cy, r = tam / 2, tam / 2, tam * (0.40 if not maskable else 0.33)

    # disco com degrade vertical (verde vivo em cima -> escuro embaixo)
    disco = Image.new("RGB", (tam, tam))
    dd = ImageDraw.Draw(disco)
    for y in range(tam):
        t = y / max(1, tam - 1)
        cor = tuple(int(VERDE[k] + (VERDE_ESC[k] - VERDE[k]) * t) for k in range(3))
        dd.line([(0, y), (tam, y)], fill=cor)
    mascara = Image.new("L", (tam, tam), 0)
    ImageDraw.Draw(mascara).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    img.paste(disco, (0, 0), mascara)

    # brilho no alto-esquerda (so dentro do disco, com borda suave)
    brilho = Image.new("L", (tam, tam), 0)
    ImageDraw.Draw(brilho).ellipse([cx - r * 0.95, cy - r * 1.05, cx + r * 0.15, cy + r * 0.05], fill=60)
    brilho = brilho.filter(ImageFilter.GaussianBlur(radius=max(2, r * 0.22)))
    brilho = Image.composite(brilho, Image.new("L", (tam, tam), 0), mascara)
    img.paste(Image.new("RGB", (tam, tam), (255, 255, 255)), (0, 0), brilho)

    d = ImageDraw.Draw(img)
    s = tam * (0.46 if not maskable else 0.40)
    nota(d, cx - s * 0.16, cy + s * 0.30, s)
    return img


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for tam in (192, 512):
        icone(tam).save(OUT / ("icon-%d.png" % tam), "PNG")
        print("icons/icon-%d.png" % tam)
    icone(512, maskable=True).save(OUT / "icon-maskable-512.png", "PNG")
    print("icons/icon-maskable-512.png")


if __name__ == "__main__":
    main()
