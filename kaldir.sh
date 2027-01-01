#!/bin/bash
# Windows 11 görünümünü kaldırır ve eski ayarları geri getirir.
U=windows11@tarik
V=${XDG_DATA_HOME:-$HOME/.local/share}
O=${XDG_CACHE_HOME:-$HOME/.cache}/win11
# Eklenti kapanırken asıl ayarları kendisi geri yazar ve bu iki dosyayı siler: silinmelerini bekle
if gnome-extensions disable "$U" 2>/dev/null; then
  for _i in $(seq 24); do [ -e "$O/durum.json" ] || [ -e "$O/pencereler.json" ] || break; sleep .25; done
fi
# Dosyalar duruyorsa eklenti kapanamadı (masaüstü çalışmıyor, çökmüş, eklentiler kapalı): aynısını buradan yap.
# Olmazsa yedek silinmez, kurulum da yerinde kalır.
if [ -e "$O/durum.json" ] || [ -e "$O/pencereler.json" ]; then
  python3 - "$O" "$U" <<'P' || { echo "Eski ayarlar geri getirilemedi, bu yüzden hiçbir şey silinmedi. Masaüstünde oturum açıp yeniden dene."; exit 1; }
import ast, json, os, re, subprocess, sys
onbellek, uuid = sys.argv[1:]
BAS, SON = '/* WINDOWS11-GNOME BAŞLANGIÇ', '/* WINDOWS11-GNOME BİTİŞ */'
hata = []


def gs(*k):
    s = subprocess.run(['gsettings', *k], capture_output=True, text=True)
    if s.returncode:
        raise OSError(s.stderr.strip())
    return s.stdout.strip()


def oku(sema, ad):
    v = gs('get', sema, ad)
    v = v.removeprefix('@as ')
    return v == 'true' if v in ('true', 'false') else ast.literal_eval(v)


def yaz(sema, ad, v):
    # gsettings'in okuduğu yazım: "metin", ["a", "b"], true, 4
    gs('set', sema, ad, json.dumps(v, ensure_ascii=False))
    if oku(sema, ad) != v:
        raise OSError(f'{sema} {ad} yazılamadı')


def dosya(ad):
    try:
        with open(os.path.join(onbellek, ad), encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def dene(sema, ad, v, kosul=lambda simdi: True):
    """yalnız hâlâ bizim değerimiz duruyorsa; bu bilgisayarda olmayan ayar atlanır"""
    try:
        simdi = oku(sema, ad)
    except (OSError, ValueError, SyntaxError) as e:
        if 'No such' not in str(e):
            hata.append(f'{ad}: {e}')
        return
    try:
        if simdi != v and kosul(simdi):
            yaz(sema, ad, v)
    except OSError as e:
        hata.append(f'{ad}: {e}')


p, d = dosya('pencereler.json'), dosya('durum.json')
for sema, ad, _tur, asil, *bizim in p.get('ayarlar', []):
    dene(sema, ad, asil, lambda simdi: not bizim or simdi == bizim[0])
if p.get('masaustu'):
    dene('org.gnome.desktop.wm.preferences', 'num-workspaces', p['masaustu'])
if d:
    A, I = 'org.gnome.desktop.background', 'org.gnome.desktop.interface'
    for ad, asil in (('picture-uri', d.get('uri')), ('picture-uri-dark', d.get('dark'))):
        if asil is not None and uuid not in asil:
            dene(A, ad, asil, lambda simdi: uuid in simdi)
    if d.get('options') and not d.get('kendi'):
        dene(A, 'picture-options', d['options'])
    if d.get('accent'):
        dene(I, 'accent-color', d['accent'], lambda simdi: simdi == 'blue')
# Flatpak uygulamalarına verdiğimiz okuma izni: yalnız bizim eklediklerimiz
if p.get('flatpak'):
    yol = os.path.join(os.environ.get('XDG_DATA_HOME') or os.path.expanduser('~/.local/share'), 'flatpak/overrides/global')
    try:
        with open(yol, encoding='utf-8') as f:
            s = f.read()
        s = re.sub(r'(?m)^filesystems=(.*)\n?', lambda m: (lambda l: f"filesystems={';'.join(l)};\n" if l else '')(
            [x for x in m[1].split(';') if x and x not in p['flatpak']]), s)
        if s.strip() in ('', '[Context]'):
            os.remove(yol)
        else:
            with open(yol, 'w', encoding='utf-8') as f:
                f.write(s)
    except FileNotFoundError:
        pass
    except OSError as e:
        hata.append(f'{yol}: {e}')
ayar = os.environ.get('XDG_CONFIG_HOME') or os.path.expanduser('~/.config')
for s in ('gtk-4.0', 'gtk-3.0'):
    yol = os.path.join(ayar, s, 'gtk.css')
    try:
        with open(yol, encoding='utf-8') as f:
            t = f.read()
        a, b = t.find(BAS), t.find(SON)
        if 0 <= a < b:
            kalan = t[:a] + t[b + len(SON):]
            if kalan.strip():
                with open(yol, 'w', encoding='utf-8') as f:
                    f.write(kalan)
            else:
                os.remove(yol)
    except FileNotFoundError:
        pass
    except OSError as e:
        hata.append(f'{yol}: {e}')
try:
    acik = oku('org.gnome.shell', 'enabled-extensions')
    # görünüm açıkken bizim kapattıklarımız (Ubuntu'nun kendi çubuğu gibi) geri açılır
    geri = [x for x in (dosya('cakisan.json') or []) if isinstance(x, list) and len(x) == 2]
    yeni = [x for x in acik if x != uuid] + [x[0] for x in geri if x[1] and x[0] not in acik]
    if yeni != acik:
        yaz('org.gnome.shell', 'enabled-extensions', yeni)
    kapali = oku('org.gnome.shell', 'disabled-extensions')
    kalan = [x for x in kapali if x not in [y[0] for y in geri]]
    if kalan != kapali:
        yaz('org.gnome.shell', 'disabled-extensions', kalan)
except (OSError, ValueError, SyntaxError) as e:
    hata.append(str(e))
# uygulama düzenleri: yeni açılan uygulamalar silinen klasörü aramasın (oturum kapanınca zaten silinir, olmazsa kaldırma sürer)
try:
    if onbellek in subprocess.run(['systemctl', '--user', 'show-environment'], capture_output=True, text=True).stdout:
        subprocess.run(['systemctl', '--user', 'unset-environment', 'G_RESOURCE_OVERLAYS'])
except OSError as e:
    print(e, file=sys.stderr)
for h in hata:
    print(h, file=sys.stderr)
sys.exit(bool(hata))
P
fi
# tarayıcının sistem renkleri seçeneği: eski haline (tarayıcı açıksa değiştirilemez)
C=${XDG_CONFIG_HOME:-$HOME/.config}
if [ -s "$C/win11-tarayici.json" ] && [ "$(cat "$C/win11-tarayici.json")" != "{}" ]; then
  T=$(ls -t "$V/gnome-shell/extensions/$U"/live/*/tarayici.py 2>/dev/null | head -1)
  case "$([ -z "$T" ] || python3 -I "$T" kapat "$C/win11-tarayici.json")" in
    *'"acik": []'*) rm -f "$C/win11-tarayici.json" ;;
    *) echo "Tarayıcı açık olduğu için renkleri geri alınamadı: tarayıcının Görünüm ayarından Klasik temayı seçebilirsin." ;;
  esac
fi
# yine de bizim takım seçili kaldıysa varsayılana dön
for a in icon-theme cursor-theme; do
  [ "$(gsettings get org.gnome.desktop.interface $a)" = "'Windows11-GNOME'" ] && gsettings reset org.gnome.desktop.interface $a
done
[ "$(gsettings get org.gnome.desktop.sound theme-name)" = "'Windows11-GNOME'" ] && gsettings reset org.gnome.desktop.sound theme-name
# (win11: indirilen ses paketleri ve iğnelenen pano kayıtları)
rm -rf "$V/win11" "$V/sounds/Windows11-GNOME"
rm -rf "$V/gnome-shell/extensions/$U" "$V/icons/Windows11-GNOME" "$V/fonts/selawik" "$O"
fc-cache 2>/dev/null
echo "Kaldırıldı. Simge yerleri ve yapılacaklar listesi ~/.config/win11 klasöründe duruyor, istersen onu da silebilirsin."
