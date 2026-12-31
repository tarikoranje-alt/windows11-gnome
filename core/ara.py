#!/usr/bin/env python3
"""Başlat aramasının dosya bölümü: ev klasöründe adında aranan geçen dosya ve klasörler.

    python3 -I ara.py ARANAN [KLASÖR]

Yakın klasörlerden uzaktakilere doğru gezer, bulduğunu hemen yazar (her satır bir JSON). Dizin tutmaz;
gizli ve üretilmiş klasörlere girmez, en çok 12 sonuç ya da 6 saniye sonra durur.
"""
import json, os, sys, time, unicodedata
from collections import deque

ATLA = {'node_modules', '__pycache__', 'venv', 'site-packages', 'target', 'lost+found'}
EN_COK, SURE = 12, 6


def sade(s):
    """büyük/küçük harf ve işaret ayrımı kalkar: 'Ödev' ile 'odev' aynı"""
    s = unicodedata.normalize('NFKD', s.replace('ı', 'i').replace('İ', 'i')).casefold()
    return ''.join(c for c in s if not unicodedata.combining(c))


def main():
    parca, kok = sade(sys.argv[1]).split(), sys.argv[2] if len(sys.argv) > 2 else os.path.expanduser('~')
    bitis, sira, n = time.monotonic() + SURE, deque([kok]), 0
    os.nice(10)
    while sira and parca:
        k = sira.popleft()
        if time.monotonic() > bitis:
            return
        try:
            with os.scandir(k) as it:
                l = sorted((e for e in it if not e.name.startswith('.')), key=lambda e: e.name)
        except OSError:
            continue
        for e in l:
            try:
                klasor = e.is_dir(follow_symlinks=False)
            except OSError:
                continue
            ad = sade(e.name)
            if all(p in ad for p in parca):
                try:
                    print(json.dumps({'yol': os.fsencode(e.path).decode('utf-8'), 'klasor': klasor}), flush=True)
                except (UnicodeDecodeError, BrokenPipeError):
                    continue
                n += 1
                if n >= EN_COK:
                    return
            if klasor and e.name not in ATLA and not os.path.exists(os.path.join(e.path, 'CACHEDIR.TAG')):
                sira.append(e.path)


main()
