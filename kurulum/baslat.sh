#!/bin/bash
# Kurulum penceresini açar. paket.py bu dosyanın sonuna bütün kurulumu ekleyip tek dosya yapar:
# Windows11-Kurulum.AppImage. Gerçek bir AppImage değil; Dosyalar uygulaması .sh dosyalarını metin
# düzenleyicide açıyor, bu uzantıyı ise her GNOME sürümünde çift tıklayınca çalıştırıyor.
K=$(readlink -f "$0")
N=$(grep -anm1 '^__YUK__$' "$K" | cut -d: -f1)
if [ -n "$N" ]; then
  D=$(mktemp -d "${TMPDIR:-/tmp}/win11-kurulum.XXXXXX") || exit 1
  trap 'rm -rf "$D"' EXIT
  if ! tail -n +$((N + 1)) "$K" | tar -xz -C "$D"; then
    S="Dosya eksik inmiş, yeniden indir. / The download is incomplete, please download it again."
    echo "$S"; notify-send "Windows 11" "$S" 2>/dev/null
    exit 1
  fi
else
  D=$(dirname "$K")/..
fi
if python3 -c 'import gi; gi.require_version("Adw", "1"); gi.require_version("Gtk", "4.0")' 2>/dev/null; then
  python3 "$D/kurulum/kur.py" >/dev/null 2>&1 </dev/null
  exit 0
fi
# pencere kitaplığı yoksa penceresiz kur, sonucu bildirimle söyle
S=$(bash "$D/install.sh" 2>&1 </dev/null | tail -1)
echo "$S"; notify-send "Windows 11" "$S" 2>/dev/null
exit 0
