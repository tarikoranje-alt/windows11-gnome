#!/bin/bash
# Windows 11 görünümünü kurar ya da günceller. Eklenti çalışıyorsa yeni sürüme oturum kapatmadan geçer.
# Kullanım: ./install.sh [HEDEF_KLASÖR]   (klasör yalnızca deneme içindir)
set -e
D=$(cd "$(dirname "$0")" && pwd)
U=windows11@tarik
E=${1:-$HOME/.local/share/gnome-shell/extensions/$U}
V=${XDG_DATA_HOME:-$HOME/.local/share}
[ -z "$1" ] || V=$(realpath -m "$E/../../..")

G=$(gnome-shell --version 2>/dev/null | grep -oE '[0-9]+' | head -1)
[ "$G" = 50 ] || { echo "Bu görünüm GNOME 50 için yapıldı, bu bilgisayarda: ${G:-GNOME yok}. Kurulmadı."; exit 1; }
command -v glib-compile-schemas >/dev/null || { echo "glib-compile-schemas bulunamadı (glib2 paketi). Kurulmadı."; exit 1; }

echo "» Dosyalar kopyalanıyor"
mkdir -p "$E/live" "$E/arka" "$V/icons/Windows11-GNOME"
cp "$D"/extension/* "$E/"
cp "$D"/core/arka/*.jpg "$E/arka/"
S=$(date +%Y%m%d%H%M%S)
mkdir -p "$E/live/$S/schemas"
cp -r "$D"/core/*.js "$D"/core/tema-win*.css "$D"/core/win-uyg.* "$D/core/simge" "$E/live/$S/"
glib-compile-schemas --strict --targetdir="$E/live/$S/schemas" "$D/core/schemas"
echo "» Simgeler ve yazı tipi kuruluyor"
cp -a "$D/core/ikon/Windows11-GNOME/." "$V/icons/Windows11-GNOME/"; touch "$V/icons/Windows11-GNOME"
mkdir -p "$V/fonts/selawik"; cp "$D"/core/yazi/* "$V/fonts/selawik/"
[ -n "$1" ] || fc-cache "$V/fonts/selawik" || true
echo "$S" > "$E/live/SURUM"
[ -z "$1" ] || exit 0

echo "» Eklenti açılıyor"
python3 - "$U" <<'P'
import ast, subprocess, sys
u, tema = sys.argv[1], 'premium@tarik'      # Tema: aynı düzeni kuran sürüm, ikisi birlikte çalışamaz
def oku(a):
    return ast.literal_eval(subprocess.check_output(['gsettings', 'get', 'org.gnome.shell', a], text=True).replace('@as ', ''))
def yaz(a, v):
    subprocess.check_call(['gsettings', 'set', 'org.gnome.shell', a, str(v)])
acik, kapali = oku('enabled-extensions'), oku('disabled-extensions')
if tema in acik:
    print('» Tema eklentisi kapatılıyor (ikisi birlikte çalışamaz)', flush=True)
    acik.remove(tema)
if u not in acik:
    acik.append(u)
if u in kapali:
    kapali.remove(u)
    yaz('disabled-extensions', kapali)
if acik != oku('enabled-extensions'):
    yaz('enabled-extensions', acik)
P
echo "Kuruldu. İlk kurulumdan sonra oturumu bir kez kapatıp aç; Windows 11 kendiliğinden gelir."
