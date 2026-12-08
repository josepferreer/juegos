#!/usr/bin/env python3
"""Genera los iconos PNG de Jaleo (cuatro fichas) a partir de las mismas medidas que icons/icon.svg."""
from PIL import Image, ImageDraw
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'icons'
COLORS = [(200, 168, 240), (255, 107, 91), (255, 209, 92), (79, 209, 197)]

def tile(img, box, color, angle=0):
    S = img.size[0]
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    x0, y0, x1, y1 = box
    ImageDraw.Draw(layer).rounded_rectangle(box, radius=(x1 - x0) * 0.265, fill=color + (255,))
    if angle:
        layer = layer.rotate(angle, center=((x0 + x1) / 2, (y0 + y1) / 2), resample=Image.BICUBIC)
    img.alpha_composite(layer)

def make(size, full_bg=False, pad_ratio=0.148, tilt=True):
    S = size * 4
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if full_bg:
        d.rectangle([0, 0, S, S], fill=(0, 0, 0, 255))
    else:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=S * 0.22, fill=(0, 0, 0, 255))
    pad = S * pad_ratio
    gap = S * 0.055
    t = (S - 2 * pad - gap) / 2
    pos = [(pad, pad), (pad + t + gap, pad), (pad, pad + t + gap), (pad + t + gap, pad + t + gap)]
    for i, (x, y) in enumerate(pos):
        off = S * 0.008 if (i == 3 and tilt) else 0
        tile(img, (x + off, y + off, x + t + off, y + t + off), COLORS[i], -12 if (i == 3 and tilt) else 0)
    return img.resize((size, size), Image.LANCZOS)

make(192).save(OUT / 'icon-192.png')
make(512).save(OUT / 'icon-512.png')
make(512, full_bg=True, pad_ratio=0.24).save(OUT / 'icon-maskable-512.png')
make(180, full_bg=True).convert('RGB').save(OUT / 'apple-touch-icon.png')
make(32, tilt=False).save(OUT / 'favicon-32.png')
print('iconos generados')
