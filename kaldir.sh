#!/bin/bash
# Windows 11 görünümünü kaldırır ve eski ayarları geri getirir.
U=windows11@tarik
V=${XDG_DATA_HOME:-$HOME/.local/share}
gnome-extensions disable "$U" 2>/dev/null && sleep 2       # eklenti kapanırken asıl ayarları geri yazar
# yine de bizim takım seçili kaldıysa varsayılana dön
for a in icon-theme cursor-theme; do
  [ "$(gsettings get org.gnome.desktop.interface $a)" = "'Windows11-GNOME'" ] && gsettings reset org.gnome.desktop.interface $a
done
rm -rf "$V/gnome-shell/extensions/$U" "$V/icons/Windows11-GNOME" "$V/fonts/selawik" "${XDG_CACHE_HOME:-$HOME/.cache}/win11"
fc-cache 2>/dev/null
echo "Kaldırıldı. Simge yerleri ve yapılacaklar listesi ~/.config/win11 klasöründe duruyor, istersen onu da silebilirsin."
