#!/bin/bash
# Windows 11 görünümünü kurar ya da günceller. Eklenti çalışıyorsa yeni sürüme oturum kapatmadan geçer.
# Kullanım: ./install.sh [HEDEF_KLASÖR]   (klasör yalnızca deneme içindir)
set -e
# Görev Yöneticisi: bunlardan biri yüklüyse yeter (win-ortak.js'deki listeyle aynı)
yonetici_var() {
  local i d
  for i in org.gnome.SystemMonitor gnome-system-monitor net.nokyan.Resources io.missioncenter.MissionCenter org.kde.plasma-systemmonitor; do
    for d in /usr/share /usr/local/share /var/lib/flatpak/exports/share "${XDG_DATA_HOME:-$HOME/.local/share}"{,/flatpak/exports/share}; do
      [ ! -e "$d/applications/$i.desktop" ] || return 0
    done
  done
  return 1
}
# bilgisayarın kendi paket yöneticisiyle; parolayı pkexec sorar. Olmazsa kurulum yine de sürer.
yonetici_kur() {
  local P=gnome-system-monitor
  if [ -e /run/ostree-booted ]; then :
  elif command -v dnf; then pkexec dnf -y install $P
  elif command -v apt-get; then pkexec sh -c "export DEBIAN_FRONTEND=noninteractive; apt-get install -y $P || { apt-get update && apt-get install -y $P; }"
  elif command -v pacman; then pkexec pacman -S --needed --noconfirm $P
  elif command -v zypper; then pkexec zypper --non-interactive install $P
  fi
  ! yonetici_var || return 0
  # paket yöneticisi tanınmıyorsa ya da sistem değiştirilemiyorsa (Silverblue): kullanıcıya özel Flatpak
  if [ -e /run/ostree-booted ] || ! { command -v dnf || command -v apt-get || command -v pacman || command -v zypper; }; then
    flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo &&
      flatpak install --user -y --noninteractive flathub net.nokyan.Resources
  fi
  yonetici_var
}
if [ "$1" = --yonetici-var ]; then yonetici_var; exit; fi
D=$(cd "$(dirname "$0")" && pwd)
U=windows11@tarik
C=${XDG_CONFIG_HOME:-$HOME/.config}/win11
V=${XDG_DATA_HOME:-$HOME/.local/share}
E=${1:-$V/gnome-shell/extensions/$U}
[ -z "$1" ] || V=$(realpath -m "$E/../../..")

G=$(gnome-shell --version 2>/dev/null | grep -oE '[0-9]+' | head -1)
case "$G" in 46|47|48|49|50|51) ;; *) echo "Bu görünüm GNOME 46 ile 51 arasındaki sürümlerde çalışır, bu bilgisayarda: ${G:-GNOME yok}. Kurulmadı."; exit 1 ;; esac
command -v python3 >/dev/null || { echo "Python 3 bulunamadı. Kurulmadı."; exit 1; }

echo "» Dosyalar kopyalanıyor"
mkdir -p "$E/live" "$E/arka" "$V/icons/Windows11-GNOME"
cp "$D"/extension/* "$E/"
cp "$D"/core/arka/*.jpg "$E/arka/"
S=$(date +%Y%m%d%H%M%S)
mkdir -p "$E/live/$S/schemas"
cp -r "$D"/core/*.js "$D"/core/tema-win*.css "$D"/core/win-uyg.* "$D/core/dil.txt" "$D/core/emoji.txt" "$D"/core/{ara,ses,tarayici}.py "$D/core/simge" "$E/live/$S/"
cp "$D/core/schemas/gschemas.compiled" "$E/live/$S/schemas/"
echo "» Simgeler ve yazı tipi kuruluyor"
cp -a "$D/core/ikon/Windows11-GNOME/." "$V/icons/Windows11-GNOME/"; touch "$V/icons/Windows11-GNOME"
mkdir -p "$V/sounds/Windows11-GNOME"; cp -a "$D/core/ses/Windows11-GNOME/." "$V/sounds/Windows11-GNOME/"
mkdir -p "$V/fonts/selawik"; cp "$D"/core/yazi/* "$V/fonts/selawik/"
[ -n "$1" ] || fc-cache "$V/fonts/selawik" || true
# dil: WIN11_DIL=en ./install.sh (verilmezse önceki seçim, o da yoksa bilgisayarın dili)
case "$WIN11_DIL" in tr|en|de|nl|fr|es|pt) [ -n "$1" ] || { mkdir -p "$C"; echo "$WIN11_DIL" > "$C/dil"; } ;; esac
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
if ! yonetici_var; then
  echo "» Görev Yöneticisi yükleniyor, birkaç dakika sürebilir"
  L=${XDG_CACHE_HOME:-$HOME/.cache}/win11; mkdir -p "$L"
  yonetici_kur >"$L/yonetici-kur.log" 2>&1 || echo "! Görev Yöneticisi yüklenemedi, geri kalan her şey hazır. Yeniden denemek için bu kurulumu bir daha aç ve Güncelle de."
fi
if [ "$(gsettings get org.gnome.shell disable-user-extensions 2>/dev/null)" = true ]; then
  echo "! GNOME eklentileri topluca kapatılmış, Windows 11 bu yüzden görünmez. Eklentiler uygulamasında en üstteki düğmeyi açınca gelir."
fi
echo "Kuruldu. İlk kurulumdan sonra oturumu bir kez kapatıp aç; Windows 11 kendiliğinden gelir."
