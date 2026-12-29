# Windows 11 look for GNOME

*[Türkçe](README.tr.md)*

A GNOME Shell extension that makes the whole desktop look and behave like Windows 11. There is nothing to choose: install it and the desktop becomes Windows 11, turn it off and everything goes back to how it was.

![Start menu](ekran/baslat.jpg)

This is an unofficial fan project. It is not affiliated with, endorsed by or connected to Microsoft. The wallpaper, icons and cursors were drawn for this project; nothing is copied from Windows. The font is Selawik, which Microsoft released under an open licence.

## What changes

- **Taskbar**: centred apps with window previews, search box, task view, system tray, clock and notification centre
- **Start menu**: search, pinned apps, all apps, recent files, power button
- **Quick Settings, calendar and widgets board** in the Windows 11 layout
- **Desktop icons**: open, move, select several at once, rename, delete, right-click menu
- **Window snapping**: layouts when a window is dragged to the top edge or with `Super + Z`
- **Task view** instead of the GNOME overview, also with the three-finger swipe
- **System apps**: Settings, Files, Text Editor, Calculator and Terminal are rearranged to resemble their Windows counterparts
- **Lock screen, wallpaper, icons, cursor and font**

Light and dark follow the Dark Style button in Quick Settings. If you pick your own wallpaper, it stays.

| | |
|---|---|
| ![File manager](ekran/dosya.jpg) | ![Settings](ekran/ayar.jpg) |
| ![Quick Settings](ekran/hizli.jpg) | ![Task view](ekran/gorev.jpg) |

## Install

Requires GNOME 50, Python 3 and `glib-compile-schemas` (glib2 development tools).

```
./install.sh
```

Log out and back in once after the first install. Later updates apply without logging out.

To remove it and get your old settings back:

```
./kaldir.sh
```

## Good to know

- The interface text is mostly in Turkish.
- The app layouts replace interface files only when they exactly match a version the extension knows. After an app update with a changed file, that app simply shows its normal layout with Windows 11 colours.
- Developed and tested on Fedora with GNOME 50.

## Files

- `extension/`: loader, swaps in a new version without logging out
- `core/core.js`: turns the look on and off, keeps the original settings
- `core/pencereler.js`, `paneller.js`, `masaustu.js`, `gorev.js`, `pano.js`: taskbar and Start, panels, desktop, task view, widgets
- `core/win-uyg.py`: rearranges the system apps
- `tools/`: scripts that generated the wallpaper, icons and styles

The bundled font is Selawik (© Microsoft, SIL Open Font License 1.1, see `core/yazi/LISANS.txt`).
