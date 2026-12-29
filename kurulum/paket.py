#!/usr/bin/env python3
"""İndirilip çift tıklanan kurulum paketini yapar → dist/Windows11-Kurulum.zip (python3 -I kurulum/paket.py)"""
import os, zipfile

K = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
UST = 'Windows11-Kurulum'       # zip ile aynı ad: Dosyalar iç içe klasör açmasın
os.makedirs(f'{K}/dist', exist_ok=True)
hedef = f'{K}/dist/Windows11-Kurulum.zip'


def ekle(z, yol, ad):
    if os.path.islink(yol):
        b = zipfile.ZipInfo(ad, (2026, 1, 1, 0, 0, 0))
        b.create_system, b.external_attr = 3, 0o120777 << 16
        z.writestr(b, os.readlink(yol))
    else:
        b = zipfile.ZipInfo(ad, (2026, 1, 1, 0, 0, 0))
        b.create_system, b.compress_type = 3, zipfile.ZIP_DEFLATED
        b.external_attr = (0o100755 if os.access(yol, os.X_OK) else 0o100644) << 16      # çalıştırma izni zip'te kalır
        with open(yol, 'rb') as f:
            z.writestr(b, f.read())


with zipfile.ZipFile(hedef, 'w') as z:
    ekle(z, f'{K}/kurulum/Windows 11 Kur.AppImage', f'{UST}/Windows 11 Kur.AppImage')
    for x in ('install.sh', 'kaldir.sh', 'kurulum/kur.py', 'core', 'extension'):
        y = f'{K}/{x}'
        if os.path.isfile(y):
            ekle(z, y, f'{UST}/dosyalar/{x}')
            continue
        for d, alt, dosyalar in os.walk(y):
            if '__pycache__' in d:
                continue
            for a in sorted(dosyalar + [q for q in alt if os.path.islink(os.path.join(d, q))]):
                t = os.path.join(d, a)
                ekle(z, t, f'{UST}/dosyalar/{os.path.relpath(t, K)}')
print(hedef, f'{os.path.getsize(hedef) / 1e6:.1f} MB')
