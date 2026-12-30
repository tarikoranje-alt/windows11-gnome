#!/usr/bin/env python3
"""Windows 11 görünümünün arka planları. Microsoft'un duvar kağıdı DEĞİL: aynı
tarzda (mavi, kıvrılan ipek kurdeleler) kendi 3B modelimiz. Önce çiçek Blender'la çizilir
(tools/win11_3b.py, her biri ~5 dk), sonra burada zemine oturtulur:

    blender -b --factory-startup -P tools/win11_3b.py -- koyu.png koyu 2560 1600 200   (ve acik)
    python3 -I tools/win11.py koyu.png|acik.png koyu|acik ÇIKIŞ_KLASÖRÜ
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter


def yumusat(im):
    """çizim gürültüsünü alır, kenarları korur: yakın renkteki komşuların ortalaması"""
    a = np.asarray(im, np.float32)
    genis = np.pad(a, ((3, 3), (3, 3), (0, 0)), mode='edge')      # np.roll karşı kenarı karıştırırdı
    h, g = a.shape[:2]
    top, agir = np.zeros_like(a), np.zeros(a.shape[:2] + (1,), np.float32)
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            b = genis[3 - dy:3 - dy + h, 3 - dx:3 - dx + g]
            f = ((b - a) ** 2).sum(-1, keepdims=True)
            w = np.exp(-f / (2 * 16 ** 2) - (dx * dx + dy * dy) / 8)
            top += b * w
            agir += w
    return top / agir


def main():
    yol, tema, cikis = sys.argv[1:4]
    koyu = tema == 'koyu'
    cicek = Image.open(yol).convert('RGBA')
    W, H = cicek.size
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    v = y / H
    ust, alt = ((7, 15, 38), (2, 5, 17)) if koyu else ((222, 234, 248), (176, 205, 236))
    img = np.stack([ust[c] + (alt[c] - ust[c]) * v for c in range(3)], -1)
    X, Y = (x - W * .5) / W, (y - H * .52) / W
    img += np.array((12, 52, 128) if koyu else (22, 18, 12), np.float32) * np.exp(-(X * X / .10 + Y * Y / .045))[..., None]
    a = np.asarray(cicek.getchannel('A'), np.float32)[..., None] / 255
    # çiçeğin zemine düşen yumuşak gölgesi / ışıması
    hale = np.asarray(cicek.getchannel('A').resize((W // 8, H // 8)).filter(ImageFilter.GaussianBlur(14)).resize((W, H), Image.BICUBIC), np.float32)[..., None] / 255
    img = img + hale * np.array((4, 26, 74), np.float32) if koyu else img * (1 - hale * np.array((.30, .20, .08), np.float32))
    img = img * (1 - a) + yumusat(cicek.convert('RGB')) * a
    img += np.random.default_rng(7).normal(0, .9, (H, W, 1))
    son = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    pre = 'win-koyu' if koyu else 'win'
    son.save(os.path.join(cikis, f'{pre}-masaustu-3b.jpg'), quality=94, optimize=True)
    son.filter(ImageFilter.GaussianBlur(50)).save(os.path.join(cikis, f'{pre}-genel-3b.jpg'), quality=92, optimize=True)


main()
