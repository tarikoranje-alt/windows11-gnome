#!/usr/bin/env python3
"""Chromium tabanlı tarayıcılar (Brave, Chrome, Chromium, Edge, Vivaldi) sekme çubuğunda sistemin (GTK) renklerini kullansın.

    python3 -I tarayici.py ac|kapat KAYIT.json      → {"acik": ["Brave-Origin"], "yapilan": 1}

Tarayıcının kendi ayarındaki "GTK temasını kullan" seçeneğinin aynısı. Açık tarayıcı ayarını kapanırken geri yazdığı için
dokunulmaz ("acik" listesinde döner). Eski tema seçimi KAYIT'ta durur, kapatınca geri gelir.
"""
import glob, json, os, sys, tempfile

KOK = os.environ.get('XDG_CONFIG_HOME') or os.path.expanduser('~/.config')
KLASOR = ('BraveSoftware/*', 'google-chrome*', 'chromium', 'microsoft-edge*', 'vivaldi*')


def oku(yol, yoksa=None):
    try:
        with open(yol, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return yoksa


def yaz(yol, veri):
    mod = os.stat(yol).st_mode & 0o777 if os.path.exists(yol) else 0o600
    fd, gecici = tempfile.mkstemp(dir=os.path.dirname(yol))
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        json.dump(veri, f, ensure_ascii=False, separators=(',', ':'))
        f.flush()
        os.fsync(f.fileno())
    os.chmod(gecici, mod)
    os.replace(gecici, yol)


def calisiyor(kok):
    """SingletonLock → bilgisayaradı-süreç"""
    try:
        return os.path.exists('/proc/' + os.readlink(os.path.join(kok, 'SingletonLock')).rsplit('-', 1)[1])
    except (OSError, IndexError):
        return False


ac, kayit = sys.argv[1] == 'ac', sys.argv[2]
eski, acik, n = oku(kayit, {}), [], 0
for kok in sorted(k for d in KLASOR for k in glob.glob(os.path.join(KOK, d)) if os.path.isfile(os.path.join(k, 'Local State'))):
    profiller = [p for p in glob.glob(os.path.join(kok, '*', 'Preferences')) if os.path.basename(os.path.dirname(p)) not in ('System Profile', 'Guest Profile')]
    if not ac:
        profiller = [p for p in profiller if p in eski]
    if profiller and calisiyor(kok):
        acik.append(os.path.basename(kok))
        continue
    for p in profiller:
        t = oku(p)
        u = t.setdefault('extensions', {})
        simdi = u.get('theme')
        if ac:
            if (simdi or {}).get('system_theme') == 1:
                continue
            eski[p] = [simdi, t.get('browser', {}).get('theme')]
            yaz(kayit, eski)                    # önce kayıt: yarıda kalırsa geri dönülebilsin
            # eski renk seçimi (id, browser.theme) durursa tarayıcı açılışta onu seçip bunu sıfırlıyor
            u['theme'] = {'system_theme': 1}
            t.get('browser', {}).pop('theme', None)
        else:
            tema, tarayici = eski.pop(p)
            if (simdi or {}).get('system_theme') == 1:      # arada kullanıcı kendisi değiştirdiyse karışma
                u.pop('theme', None)
                if tema is not None:
                    u['theme'] = tema
                if tarayici is not None:
                    t.setdefault('browser', {})['theme'] = tarayici
        yaz(p, t)
        n += 1
        if not ac:
            yaz(kayit, eski)
print(json.dumps({'acik': acik, 'yapilan': n}, ensure_ascii=False))
