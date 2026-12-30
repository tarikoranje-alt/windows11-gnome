# Windows 11 look for GNOME

*[Türkçe](README.tr.md)*

A GNOME Shell extension that makes the whole desktop look and behave like Windows 11. There is nothing to choose: install it and the desktop becomes Windows 11, turn it off and everything goes back to how it was.

![Start menu](ekran/baslat.jpg)

This is an unofficial fan project. It is not affiliated with, endorsed by or connected to Microsoft. The wallpaper, icons and cursors were drawn for this project; nothing is copied from Windows. The font is Selawik, which Microsoft released under an open licence.

## What changes

- **Taskbar**: centred apps with window previews, search box, task view, system tray, clock and notification centre
- **Start menu**: search, pinned apps, all apps, recent files, power button
- **Quick Settings, calendar and widgets board** in the Windows 11 layout, with Wi-Fi, sound and power opening as their own pages
- **Desktop icons**: open, move, select several at once, rename, delete, right-click menu
- **Window snapping**: layouts when a window is dragged to the top edge or with `Super + Z`
- **Task view** instead of the GNOME overview, also with the three-finger swipe
- **System apps**: Settings, Files, Text Editor, Calculator and Terminal are rearranged to resemble their Windows counterparts
- **Lock screen, wallpaper, icons, cursor and font**
- **Seven languages**: English, Türkçe, Deutsch, Nederlands, Français, Español, Português

Light and dark follow the Dark mode button in Quick Settings. If you pick your own wallpaper, it stays.

| | |
|---|---|
| ![File manager](ekran/dosya.jpg) | ![Settings](ekran/ayar.jpg) |
| ![Quick Settings](ekran/hizli.jpg) | ![Task view](ekran/gorev.jpg) |

## Install

**[Download Windows11-Kurulum.zip](https://github.com/tarikoranje-alt/windows11-gnome/releases/latest/download/Windows11-Kurulum.zip)**

1. Double-click the downloaded file. **Windows11-Kurulum.AppImage** appears next to it.
2. Double-click that one, choose your language, then **Install now**.
3. Choose **Log out**. When you log back in, Windows 11 is there.

Or paste this one line into a terminal, it opens the same window:

```
curl -fsSL https://raw.githubusercontent.com/tarikoranje-alt/windows11-gnome/main/kur.sh | bash
```

![Installer](ekran/kurulum.jpg)

It works on GNOME 48, 49, 50 and 51: the same file fits all of them, and the installer checks your version by itself. If your computer has no Task Manager (GNOME System Monitor), it is installed too, and only then you are asked for your password. Open the same window again to update or remove it; removing brings your old settings back.

From a copy of this repository, `./install.sh` installs and `./kaldir.sh` removes without a window.

## Good to know

- To change the language later, right-click an empty part of the taskbar. Text that comes from GNOME itself, such as the calendar and the inside of apps, follows the language of your system.
- The app layouts replace interface files only when they exactly match a version the extension knows. After an app update with a changed file, that app simply shows its normal layout with Windows 11 colours.
- Developed on Fedora with GNOME 50. Also tested with the Fedora builds of GNOME 48, 49 and 51 (in containers).
- On GNOME 48 and 49 a few apps, such as System Monitor, keep their own layout and only get the Windows colours.

## Files

- `extension/`: loader, swaps in a new version without logging out
- `core/core.js`: turns the look on and off, keeps the original settings
- `core/pencereler.js`, `paneller.js`, `masaustu.js`, `gorev.js`, `pano.js`: taskbar and Start, panels, desktop, task view, widgets
- `core/win-uyg.py`: rearranges the system apps
- `core/dil.txt`, `kurulum/dil.txt`: translations, one line per text
- `kurulum/`: the installer window, and `paket.py`, which builds the download
- `tools/`: scripts that generated the wallpaper, icons and styles

The bundled font is Selawik (© Microsoft, SIL Open Font License 1.1, see `core/yazi/LISANS.txt`).
