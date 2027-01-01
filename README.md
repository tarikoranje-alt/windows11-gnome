# Windows 11 look for GNOME

*[Türkçe](README.tr.md)*

A GNOME Shell extension that makes the whole desktop look and behave like Windows 11. Install it and the desktop becomes Windows 11, turn it off and everything goes back to how it was.

![Start menu](ekran/baslat.jpg)

This is an unofficial fan project. It is not affiliated with, endorsed by or connected to Microsoft. The wallpaper, icons and cursors were drawn for this project; nothing is copied from Windows. The font is Selawik, which Microsoft released under an open licence.

## What changes

- **Taskbar**: apps with window previews, search box, task view, system tray, clock and notification centre. Put it at the bottom, top, left or right, change its thickness, icon size and transparency, or let it hide by itself. It also appears on a second display, icons show unread counts and download progress, window names can sit next to the icons, and right-clicking an app lists its recent files
- **Start menu**: search across apps, settings and every file in your home folder, folders made by dragging one app onto another, pinned apps, all apps, recent files, power button
- **Quick Settings and calendar** in the Windows 11 layout, with Wi-Fi, sound and power opening as their own pages. The sound page has a separate volume for each app, and a focus session sits below the calendar
- **Widgets board** with twelve widgets: weather, calendar, system, to-do, notes, now playing, world clock, timer, calculator, photos, recent files and phone. Add, remove, drag and adjust them
- **Desktop icons**: open, move, select several at once, rename, remove, right-click menu
- **Window snapping**: layouts when a window is dragged to the top edge with `Super + Z`, or by hovering over the maximize button. Snapping suggests other windows for the remaining space, and windows snapped together reopen as a group. Shake a window to minimise the rest
- **Task view** instead of the GNOME overview, also with the three-finger swipe
- **System apps**: Settings, Files, Text Editor, Calculator and Terminal are rearranged to resemble their Windows counterparts
- **Lock screen, wallpaper, icons, cursor and font**
- **Voice typing and live captions**, recognised on your own computer
- **Sounds**: short notification and alert sounds made for this project
- **Seven languages**: English, Türkçe, Deutsch, Nederlands, Français, Español, Português

Light and dark follow the Dark mode button in Quick Settings. If you pick your own wallpaper, it stays.

| | |
|---|---|
| ![File manager](ekran/dosya.jpg) | ![Settings](ekran/ayar.jpg) |
| ![Quick Settings](ekran/hizli.jpg) | ![Task view](ekran/gorev.jpg) |
| ![Widgets](ekran/widget.jpg) | ![Taskbar settings, taskbar on the left](ekran/cubuk.jpg) |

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

It works on GNOME 46, 47, 48, 49, 50 and 51 (Ubuntu 24.04 to 26.04, Zorin OS 18, Fedora 40 and newer, Debian 13): the same file fits all of them, and the installer checks your version by itself. If your computer has no Task Manager (GNOME System Monitor), it is installed too, and only then you are asked for your password. Open the same window again to update or remove it; removing brings your old settings back.

From a copy of this repository, `./install.sh` installs and `./kaldir.sh` removes without a window.

## Keyboard shortcuts

The Windows shortcuts work here too. Win is the Super key.

| Keys | |
|---|---|
| Win | Start |
| Win + S, Q, C | Search |
| Win + 1 … 0 | Open or switch to that app on the taskbar. With Shift: new window, Ctrl: last window, Alt: its menu |
| Win + T, Win + B | Walk through the taskbar or the system tray with the keyboard |
| Win + A, N, W | Quick Settings, notifications, widgets |
| Win + X | Quick link menu |
| Win + R | Run |
| Win + V | Clipboard history: text and images, with pinning |
| Win + . or ; | Emoji, kaomoji and GIF panel |
| Win + H | Voice typing |
| Win + Ctrl + L | Live captions |
| Win + Alt + B | Turn HDR on or off (on displays that support it) |
| Win + E, I, U, K | Files, Settings, Accessibility, Displays |
| Win + Pause | About this computer |
| Win + arrow keys | Maximise, minimise, snap to sides and corners |
| Win + Alt + ↑ ↓ | Snap to the top or bottom half |
| Win + Shift + ↑ ↓ | Stretch to full height, restore |
| Win + Shift + ← → | Move to the other monitor |
| Win + Shift + Enter | Full screen |
| Win + Z | Snap layouts |
| Win + D, M, Shift + M | Show desktop, minimise all, restore |
| Win + Home | Minimise everything except the active window |
| Win + , | Peek at the desktop while held |
| Win + Tab | Task View |
| Win + Ctrl + D, F4, ← → | New, close, switch desktop |
| PrtSc, Win + Shift + S | Snipping tool |
| Win + PrtSc | Save a screenshot of the whole screen |
| Win + Shift + R, Win + G | Screen recording |
| Win + plus, minus, Esc | Magnifier: zoom in, zoom out, close |
| Win + Ctrl + Enter, O, C | Screen reader, on-screen keyboard, greyscale |
| Win + Ctrl + V | Sound output |
| Win + Alt + K | Mute or unmute the microphone |
| Win + Space | Next keyboard layout. With Ctrl: the previous one used |
| Win + P, L, O | Displays, lock, rotation lock |
| Ctrl + Shift + Esc | Task Manager |
| Ctrl + Alt + Del | Security screen |
| Alt + F4 | Close the window; on the desktop: shut down |
| Files: F3, F4, Alt + D, Backspace | Search, address bar, back |

If a shortcut is already used by you or by another extension, yours stays and this one is skipped.

These have no counterpart on GNOME and are left out: Recall (Win + J) and running as administrator with Ctrl + Shift.

## Internet use

On its own the extension only goes online for the weather (through GNOME's own service, if you picked a city). Everything else happens only when you ask for it:

- **Voice typing and captions** download a language pack once, after asking (about 40 MB, [Vosk](https://alphacephei.com/vosk/), Apache 2.0). Your voice is never sent anywhere. The model is small, so expect some misheard words.
- **GIF search** sends the word you type to Wikimedia Commons, or to Openverse if that doesn't respond.
- **Phone** relies on [GSConnect](https://extensions.gnome.org/extension/1319/gsconnect/) or KDE Connect for the connection.

## Good to know

- Flatpak apps are given read-only access to the theme file (`xdg-config/gtk-4.0`, `gtk-3.0`) so they pick up the Windows colours. You can turn this off in the taskbar settings, and uninstalling reverts it.
- The tab strip in Brave, Chrome and Edge can use the system colours (in the settings, off by default). Apps that draw their own interface, such as Steam, can't be changed.
- Clipboard history skips anything a password manager marks as secret. Pinned items are kept on disk, the rest is deleted when you log out.
- To move or resize the taskbar, right-click an empty part of it and choose **Taskbar settings**.
- To choose which icons show on the right side of the taskbar, or to change their size, right-click the clock or the network, sound and battery icons and choose **Icon settings**. Microphone, camera and screen sharing warnings always stay visible.
- **Remove from desktop** only takes an icon off the desktop. Your file stays in the Desktop folder, and the desktop's **View** menu brings the icon back. To really delete a file, choose **Move to Recycle Bin**.
- To change the language later, right-click an empty part of the taskbar. Text that comes from GNOME itself, such as the calendar and the inside of apps, follows the language of your system.
- The app layouts replace interface files only when they exactly match a version the extension knows. After an app update with a changed file, that app simply shows its normal layout with Windows 11 colours.
- Developed on Fedora with GNOME 50. Also tested with GNOME 46, 47, 48, 49 and 51 (in containers).
- On GNOME 46 to 49 a few apps, such as System Monitor, keep their own layout and only get the Windows colours.

## Files

- `extension/`: loader, swaps in a new version without logging out
- `core/core.js`: turns the look on and off, keeps the original settings
- `core/pencereler.js`, `paneller.js`, `masaustu.js`, `gorev.js`: taskbar and Start, panels, desktop, task view
- `core/cubuk.js`, `tepsi.js`, `cubuk-ayar.js`: taskbar position and size, icons on the right, its settings window
- `core/pano.js`, `widgetlar.js`: widgets board and the widgets
- `core/dugmeler.js`, `rozet.js`, `ek-cubuk.js`: app buttons, badges and progress, the bar on other displays
- `core/yasla.js`: window snapping, suggestions, groups, shaking
- `core/klasor.js`, `ara.js`, `ara.py`: Start folders and file search
- `core/kisayol.js`, `kutular.js`, `ifade.js`: keyboard shortcuts, and the Run, emoji, clipboard and security windows
- `core/karistirici.js`, `odak.js`, `sesler.js`, `hdr.js`, `telefon.js`: volume mixer, focus session, sounds, HDR, phone
- `core/dikte.js`, `ses.py`: voice typing and live captions
- `core/dis.js`, `tarayici.py`: Flatpak apps and browsers
- `core/emoji.txt`: emoji names from Unicode CLDR (© Unicode, Inc., Unicode License v3)
- `core/win-uyg.py`: rearranges the system apps
- `core/dil.txt`, `kurulum/dil.txt`: translations, one line per text
- `kurulum/`: the installer window, and `paket.py`, which builds the download
- `tools/`: scripts that generated the wallpaper, icons and styles

The bundled font is Selawik (© Microsoft, SIL Open Font License 1.1, see `core/yazi/LISANS.txt`).
