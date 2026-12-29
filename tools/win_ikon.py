#!/usr/bin/env python3
"""Windows 11 tarzı simge + imleç takımı (kendi çizimimiz) → core/ikon/Windows11-GNOME/

    python3 -I tools/win_ikon.py
"""
import math, os, shutil, struct
import cairo, gi
gi.require_version('Rsvg', '2.0')
from gi.repository import Rsvg
K = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'core')
D = os.path.join(K, 'ikon', 'Windows11-GNOME')
shutil.rmtree(D, ignore_errors=True)
YER = {'places': 'Places', 'mimetypes': 'MimeTypes', 'devices': 'Devices', 'apps': 'Applications'}
for d in YER: os.makedirs(f'{D}/scalable/{d}')
os.makedirs(f'{D}/symbolic/status'); os.makedirs(f'{D}/cursors')
open(f'{D}/index.theme', 'w').write('[Icon Theme]\nName=Windows 11 (GNOME)\nComment=Windows 11 görünümü\nInherits=Adwaita,AdwaitaLegacy,hicolor\n'
    'Directories=' + ','.join([f'scalable/{d}' for d in YER] + ['symbolic/status', 'renkli']) + '\n\n' +
    ''.join(f'[scalable/{d}]\nContext={c}\nSize=128\nMinSize=8\nMaxSize=512\nType=Scalable\n\n' for d, c in YER.items()) +
    '[symbolic/status]\nContext=Status\nSize=16\nMinSize=8\nMaxSize=512\nType=Scalable\n\n'
    '[renkli]\nContext=Applications\nSize=64\nMinSize=8\nMaxSize=512\nType=Scalable\n')
open(f'{D}/cursor.theme', 'w').write('[Icon Theme]\nInherits=Adwaita\n')

g = lambda i, a, b, x2=0, y2=1: f'<linearGradient id="{i}" x1="0" y1="0" x2="{x2}" y2="{y2}"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'
r = lambda x, y, w, h, f, rx=0, e='': f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{f}" {e}/>'
p = lambda d, f='none', e='': f'<path d="{d}" fill="{f}" {e}/>'
def w(yol, defs, body, *es, n=48):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 {n} {n}"><defs>{defs}</defs>{body}</svg>\n'
    for a in (yol, *es): open(f'{D}/scalable/{a}.svg', 'w').write(s)

# --- klasörler: sarı gövde, türe göre renkli rozet
KD = g('a', '#f0ab1c', '#d58a07') + g('b', '#ffe394', '#fcc12f')
ARKA = p('M4 12a3 3 0 0 1 3-3h11l5 5h18a3 3 0 0 1 3 3v6H4z', 'url(#a)')
ON = r(4, 17, 40, 23, 'url(#b)', 3) + r(4, 17, 40, 1.2, '#fff6d2', .6)
w('places/folder', KD, ARKA + ON, 'mimetypes/inode-directory', 'places/folder-publicshare', 'places/folder-templates')
w('places/folder-open', KD, ARKA + p('M9 20h36a2 2 0 0 1 2 2.500l-4 15a3 3 0 0 1-3 2.500H7a3 3 0 0 1-3-3z', 'url(#b)'), 'places/folder-drag-accept')
def rozet(ad, renk, ic): w(f'places/{ad}', KD + g('c', *renk), ARKA + ON + r(15, 21, 18, 16, 'url(#c)', 3) + ic)
Y = 'stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
rozet('folder-download', ('#3fc98a', '#0d8a53'), p('M24 24v8M20.500 29l3.500 3.500 3.500-3.500', 'none', Y))
rozet('folder-documents', ('#5fb4f5', '#1a6fc9'), p('M19.500 26h9M19.500 29h9M19.500 32h5', 'none', Y.replace('width="2"', 'width="1.600"')))
rozet('folder-pictures', ('#4cc4ec', '#1579c0'), p('M17 35l5-6 3 3.500 2-2 4 4.500z', '#fff') + '<circle cx="28" cy="25.500" r="1.700" fill="#fff"/>')
rozet('folder-music', ('#f58a6b', '#cf3f4e'), p('M21.500 32v-7l6-1.500v7', 'none', Y.replace('width="2"', 'width="1.600"')) + '<circle cx="20.200" cy="32.200" r="1.900" fill="#fff"/><circle cx="26.200" cy="30.700" r="1.900" fill="#fff"/>')
rozet('folder-videos', ('#b07af0', '#7038b8'), p('M21.500 25l7 4-7 4z', '#fff', 'stroke="#fff" stroke-linejoin="round"'))
rozet('folder-remote', ('#7fa7c9', '#466c8e'), p('M20 32.500a2.500 2.500 0 0 1 0-5 4 4 0 0 1 7.500-.5 2.800 2.800 0 0 1 .5 5.500z', '#fff'))
w('places/user-home', g('a', '#ffb067', '#e06a1c') + g('b', '#ffffff', '#dfe7ee'), r(10, 21, 28, 21, 'url(#b)', 2) + r(20, 29, 8, 13, '#3a8ad6', 1) +
  p('M5 24 24 7l19 17-2.500 2.700L24 12.200 7.500 26.700z', 'url(#a)', 'stroke="url(#a)" stroke-linejoin="round"'))
w('places/user-desktop', g('a', '#4cc9f7', '#0f66c9', 1), r(4, 8, 40, 30, 'url(#a)', 4) + r(4, 33, 40, 5, '#0a4a93', 2) + r(20, 34.500, 2, 2, '#fff') + r(24, 34.500, 2, 2, '#fff'))
simge = lambda ad: open(f'{K}/simge/{ad}.svg').read()
def kopya(ad, *es):
    for a in es: open(f'{D}/scalable/{a}.svg', 'w').write(simge(ad))
kopya('cop-bos', 'places/user-trash'); kopya('cop-dolu', 'places/user-trash-full')
kopya('bilgisayar', 'devices/computer', 'devices/video-display')
for a, b in {'takvim': 'org.gnome.Calendar', 'saat': 'org.gnome.clocks', 'hava': 'org.gnome.Weather', 'kamera': 'org.gnome.Snapshot', 'film': 'org.gnome.Showtime', 'muzik': 'org.gnome.Decibels', 'harita': 'org.gnome.Maps', 'kisiler': 'org.gnome.Contacts', 'pdf': 'org.gnome.Papers', 'disk': 'org.gnome.DiskUtility', 'depolama': 'org.gnome.baobab', 'karakter': 'org.gnome.Characters', 'sanal': 'org.gnome.Boxes', 'uzak': 'org.gnome.Connections', 'tarayici': 'org.gnome.SimpleScan', 'yazi-tipi': 'org.gnome.font-viewer', 'gunluk': 'org.gnome.Logs', 'yardim': 'org.gnome.Yelp', 'arsiv': 'org.gnome.FileRoller', 'klasor': 'org.gnome.Nautilus', 'ayarlar': 'org.gnome.Settings', 'magaza': 'org.gnome.Software', 'hesap': 'org.gnome.Calculator', 'not-defteri': 'org.gnome.TextEditor', 'terminal': 'org.gnome.Ptyxis', 'gorev-yoneticisi': 'org.gnome.SystemMonitor', 'fotograf': 'org.gnome.Loupe'}.items(): kopya(a, 'apps/' + b)
w('places/network-workgroup', g('a', '#3cc0f5', '#0f62c4', 1), ''.join(r(x, y, 18, 13, 'url(#a)', 2, 'stroke="#c4ced8" stroke-width="1.500"') for x, y in ((3, 8), (27, 8), (15, 28))) + p('M12 22v3h24v-3M24 25v3', 'none', 'stroke="#8a97a5" stroke-width="2"'), 'places/network-server')
w('devices/drive-harddisk', g('a', '#eef2f6', '#aeb9c5'), r(4, 17, 40, 16, 'url(#a)', 3, 'stroke="#8794a2"') + r(8, 26, 20, 3, '#0f7ad8', 1.5) + '<circle cx="38" cy="27.500" r="2" fill="#35c46a"/>', 'devices/drive-multidisk')
w('devices/drive-removable-media', g('a', '#eef2f6', '#aeb9c5'), r(17, 5, 14, 11, '#c9d2db', 1, 'stroke="#8794a2"') + r(20, 9, 3, 3, '#5b6875') + r(25, 9, 3, 3, '#5b6875') + r(13, 16, 22, 27, 'url(#a)', 3, 'stroke="#8794a2"') + r(20, 35, 8, 3, '#0f7ad8', 1.5), 'devices/media-removable')

# --- belgeler: kıvrık köşeli beyaz sayfa + renkli işaret
SD = g('s', '#ffffff', '#e9eef3')
SAY = p('M11 4h18l9 9v29a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', 'url(#s)', 'stroke="#a9b6c3"') + p('M29 4v7a2 2 0 0 0 2 2h7z', '#cfd9e3', 'stroke="#a9b6c3" stroke-linejoin="round"')
def belge(ad, ic, *es, defs=''): w(f'mimetypes/{ad}', SD + defs, SAY + ic, *[f'mimetypes/{e}' for e in es])
cizgi = lambda f, *ys: ''.join(r(14, y, 19 if i < len(ys) - 1 else 12, 1.8, f, .9) for i, y in enumerate(ys))
belge('text-x-generic', cizgi('#8fa6ba', 18, 23, 28, 33), 'x-office-document-template', 'text-x-preview')
belge('application-x-generic', '')
def ofis(ad, harf, a, b, *es):
    belge(ad, cizgi('#b9c6d2', 17, 21) + r(4, 23, 20, 18, 'url(#o)', 3) + p(harf, 'none', 'stroke="#fff" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round"'), *es, defs=g('o', a, b, 1))
ofis('x-office-document', 'M9 28l2.300 8L14 29.500 16.700 36 19 28', '#3f8fe8', '#164fa6')
ofis('x-office-spreadsheet', 'M10.500 28l7 8M17.500 28l-7 8', '#33b476', '#0d6b3c', 'x-office-spreadsheet-template')
ofis('x-office-presentation', 'M11.500 36.500V28h3a2.600 2.600 0 0 1 0 5.200h-3', '#f2784b', '#b83415', 'x-office-presentation-template')
ofis('application-pdf', 'M9 34.500c5-1 6-4 5.500-7M14 27.500c1 4 2 6 6 6.500M9.500 35c3-3 6-3.500 9.500-2.500', '#f0524f', '#b3161b')
belge('image-x-generic', r(13, 18, 21, 17, 'url(#o)', 2) + p('M14 34l6-8 4 5 2.500-2.500L33 34z', '#fff', 'opacity=".9"') + '<circle cx="28.500" cy="23" r="2" fill="#fff"/>', defs=g('o', '#4fc3f7', '#1565c0', 1))
belge('audio-x-generic', p('M20 33V21l10-2.500V30', 'none', 'stroke="#e0504f" stroke-width="2.400" stroke-linejoin="round"') + '<circle cx="17.600" cy="33" r="3" fill="#e0504f"/><circle cx="27.600" cy="30.200" r="3" fill="#e0504f"/>')
belge('video-x-generic', r(13, 18, 21, 17, 'url(#o)', 2) + p('M21 22.500l7 4-7 4z', '#fff', 'stroke="#fff" stroke-linejoin="round"'), defs=g('o', '#b07af0', '#6a35b1', 1))
belge('text-x-script', p('M18.500 22l-5 5 5 5M28.500 22l5 5-5 5M25.500 20l-4 14', 'none', 'stroke="#2f7fd0" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"'), 'application-x-sharedlib', 'text-html')
belge('font-x-generic', p('M15 36l8.500-19L32 36M18 30h11', 'none', 'stroke="#2b5f9e" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"'))
w('mimetypes/package-x-generic', KD, ARKA + ON + r(21, 9, 6, 31, '#6d7884') + ''.join(r(21 + 3 * (i % 2), 11 + 3 * i, 3, 3, '#e9eef3') for i in range(7)) + r(20.500, 31, 7, 7, '#3b454f', 1.500) + r(22.500, 33, 3, 3, '#e9eef3', .8))
w('mimetypes/application-x-executable', g('a', '#f7f9fb', '#d5dde5') + g('b', '#4fc3f7', '#0b6fd0', 1), r(4, 8, 40, 32, 'url(#a)', 4, 'stroke="#9fb0bf"') + p('M4 12a4 4 0 0 1 4-4h32a4 4 0 0 1 4 4v4H4z', 'url(#b)') + r(9, 21, 13, 13, '#8fc9ef', 2) + r(26, 21, 13, 2.500, '#9fb0bf', 1) + r(26, 26, 13, 2.500, '#9fb0bf', 1) + r(26, 31, 8, 2.500, '#9fb0bf', 1))

# --- Ayarlar'ın sol listesi: renkli. "-symbolic.svg" yazı rengine boyanır, aynı adlı PNG boyanmaz.
os.makedirs(f'{D}/renkli')
def renkli(ad, defs, body):
    im = cairo.ImageSurface(cairo.FORMAT_ARGB32, 64, 64)
    v = Rsvg.Rectangle(); v.width = v.height = 64
    Rsvg.Handle.new_from_data(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs>{defs}</defs>{body}</svg>'.encode()).render_document(cairo.Context(im), v)
    for a in ad.split(): im.write_to_png(f'{D}/renkli/{a if "wireless" in a else "org.gnome.Settings-" + a}-symbolic.png')
MV, GR = g('m', '#5ac8fa', '#0f6cbd'), g('g', '#c3ccd5', '#8593a1')
ck = lambda d, c='#fff', w=1.6: p(d, 'none', f'stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"')
o = lambda x, y, R, f, e='': f'<circle cx="{x}" cy="{y}" r="{R}" fill="{f}" {e}/>'
renkli('system about', MV, r(3, 4, 18, 13, 'url(#m)', 2) + p('M1 19h22l-1.500 2h-19z', '#9fb3c4'))
renkli('bluetooth', MV, o(12, 12, 10, 'url(#m)') + ck('M8.500 8.700l7 6.600L12 18.500v-13l3.500 3.200-7 6.600'))
renkli('network-wireless mobile-network', MV, ck('M2.500 9.500a13.500 13.500 0 0 1 19 0', '#3aa5ee', 2.4) + ck('M6 13.300a8.500 8.500 0 0 1 12 0', '#2b8fdc', 2.4) + o(12, 17.800, 2.500, '#1f7ecb'))
renkli('network', MV, r(8, 2, 8, 6, 'url(#m)', 1.5) + r(2, 16, 8, 6, 'url(#m)', 1.5) + r(14, 16, 8, 6, 'url(#m)', 1.5) + ck('M12 8.500V12M6 15.500V12h12v3.500', '#8fa6ba', 1.7))
renkli('display', MV, r(2, 3, 20, 14, 'url(#m)', 2) + r(8, 19.500, 8, 2, '#9fb3c4', 1) + r(11, 17, 2, 3, '#9fb3c4'))
renkli('sound', GR, p('M3 9h4l5-4.500v15L7 15H3z', 'url(#g)', 'stroke="url(#g)" stroke-width="1.500" stroke-linejoin="round"') + ck('M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11', '#3aa5ee', 1.9))
renkli('power', g('m', '#7ad38a', '#1f9d4d'), r(2, 7, 18, 10, 'url(#m)', 2.5) + r(20.500, 10, 2, 4, '#5cae74', 1) + p('M12.500 7.800l-4.500 5h3l-1 3.600 4.500-5h-3z', '#fff'))
renkli('multitasking', MV, r(2, 6, 14, 11, '#8fbfe8', 2) + r(8, 9, 14, 11, 'url(#m)', 2))
renkli('appearance', g('m', '#ffb74a', '#e8710a') + g('n', '#5ac8fa', '#0f6cbd'), p('M20.500 2.500c1.200 1.200.9 2.200 0 3.300l-7 8.200-3.500-3.500 8-7.200c1-.9 1.700-1.500 2.500-.8z', 'url(#n)') + p('M9 11.500l3.500 3.500c.4 4-3 6.800-9.500 6 2.200-1 1.700-2.700 2-5 .3-2.200 1.800-4 4-4.500z', 'url(#m)'))
renkli('applications', MV, r(3, 3, 8, 8, 'url(#m)', 1.5) + r(3, 13, 8, 8, 'url(#m)', 1.5) + r(13, 13, 8, 8, 'url(#m)', 1.5) + r(13.500, 2.500, 8, 8, '#8fa6ba', 1.5, 'transform="rotate(12 17.500 6.500)"'))
renkli('notifications', g('m', '#ffd05a', '#f0a010'), p('M12 2.500a6.500 6.500 0 0 1 6.500 6.500v4.500l2 3.500h-17l2-3.500V9A6.500 6.500 0 0 1 12 2.500z', 'url(#m)') + p('M9.500 18.500h5a2.500 2.500 0 0 1-5 0z', '#c97c08'))
renkli('search', GR, o(10, 10, 6.500, 'none', 'stroke="#3aa5ee" stroke-width="2.600"') + ck('M15 15l6 6', '#8fa6ba', 3))
renkli('online-accounts users', g('m', '#6fd3a5', '#138a5a'), o(12, 7.500, 5, 'url(#m)') + p('M3 21.500c0-5 4-7.500 9-7.500s9 2.500 9 7.500z', 'url(#m)'))
renkli('sharing', MV, ck('M7 12l10-5.500M7 12l10 5.500', '#8fa6ba', 1.900) + o(6, 12, 3.600, 'url(#m)') + o(18, 5.800, 3.400, 'url(#m)') + o(18, 18.200, 3.400, 'url(#m)'))
renkli('wellbeing screen-time', g('m', '#ff9aa8', '#d83b5b'), p('M12 21S2.500 15.500 2.500 8.800A5.100 5.100 0 0 1 12 6.200a5.100 5.100 0 0 1 9.500 2.600C21.500 15.500 12 21 12 21z', 'url(#m)'))
renkli('mouse', GR, r(6, 2, 12, 20, 'url(#g)', 6) + r(11, 5.500, 2, 5, '#0f6cbd', 1))
renkli('keyboard', GR, r(1.500, 6, 21, 13, 'url(#g)', 2) + ''.join(r(4 + 3.4 * i, 8.500, 2, 2, '#fff', .4) + r(4 + 3.4 * i, 11.700, 2, 2, '#fff', .4) for i in range(5)) + r(7, 15, 10, 2, '#0f6cbd', .8))
renkli('color', '', p('M12 2.500a9.500 9.500 0 0 1 8.200 4.750L12 12z', '#f2784b') + p('M20.200 7.200a9.500 9.500 0 0 1 0 9.500L12 12z', '#f0b429') + p('M20.200 16.700A9.500 9.500 0 0 1 12 21.500V12z', '#3dbb74') + p('M12 21.500a9.500 9.500 0 0 1-8.200-4.750L12 12z', '#2aa7d8') + p('M3.800 16.800a9.500 9.500 0 0 1 0-9.500L12 12z', '#5a78e0') + p('M3.800 7.300A9.500 9.500 0 0 1 12 2.500V12z', '#b061d6'))
renkli('printers', GR, r(6, 2.500, 12, 6, '#dfe6ec', 1) + r(2, 8, 20, 9, 'url(#g)', 2) + r(6, 14, 12, 7.500, '#fff', 1, 'stroke="#8593a1" stroke-width=".7"') + o(18.500, 11, 1.100, '#35c46a'))
renkli('accessibility', MV, o(12, 4.200, 2.700, 'url(#m)') + ck('M4 9.500l5.500 1.300v3.700L7.500 21M20 9.500l-5.500 1.300v3.700l2 6.500M9.500 12.500h5', '#1f86d6', 2.700))
renkli('privacy screen-lock', g('m', '#aab6c2', '#6b7a88'), p('M12 2l8.500 3v6.500c0 5-3.500 8.500-8.500 10.500-5-2-8.500-5.500-8.500-10.500V5z', 'url(#m)') + p('M12 2l8.500 3v6.500c0 5-3.500 8.500-8.500 10.500z', '#fff', 'opacity=".22"'))
renkli('time', MV, o(12, 12, 10, 'url(#m)') + ck('M12 6.500V12l4 2.500', '#fff', 1.900))
renkli('region', MV, o(12, 12, 10, 'url(#m)') + ck('M2.500 12h19M12 2.200c-6 5.500-6 14 0 19.600M12 2.200c6 5.500 6 14 0 19.600', '#fff', 1.200))
renkli('wacom', GR, r(2, 7, 16, 13, 'url(#g)', 2) + ck('M21 3L12 14', '#1f86d6', 2.500))

# Dosya Gezgini'nin sol listesi: büyük simgelerin küçüğü, renkli
from cairo import ImageSurface, FORMAT_ARGB32, Context
for ad, kay in {'user-home': 'places/user-home', 'folder': 'places/folder', 'folder-documents': 'places/folder-documents', 'folder-download': 'places/folder-download',
                'folder-music': 'places/folder-music', 'folder-pictures': 'places/folder-pictures', 'folder-videos': 'places/folder-videos', 'folder-remote': 'places/folder-remote',
                'user-desktop': 'places/user-desktop', 'user-trash': 'places/user-trash', 'user-trash-full': 'places/user-trash-full', 'network-computer': 'places/network-workgroup',
                'network-workgroup': 'places/network-workgroup', 'drive-harddisk': 'devices/drive-harddisk', 'drive-harddisk-system': 'devices/drive-harddisk'}.items():
    im = ImageSurface(FORMAT_ARGB32, 64, 64); v = Rsvg.Rectangle(); v.width = v.height = 64
    Rsvg.Handle.new_from_file(f'{D}/scalable/{kay}.svg').render_document(Context(im), v)
    im.write_to_png(f'{D}/renkli/{ad}-symbolic.png')

# --- tepsi simgeleri: ince çizgili; GTK/St yazı rengine boyar
F = '#2e3436'
def s(ad, b): open(f'{D}/symbolic/status/{ad}-symbolic.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">{b}</svg>\n')
GOV = p('M2.500 4h9.500A2 2 0 0 1 14 6v4a2 2 0 0 1-2 2H2.500a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 1a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1H12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z', F, 'fill-rule="evenodd"') + p('M14.500 6.500h.3a.9.9 0 0 1 .9.9v1.200a.9.9 0 0 1-.9.9h-.3z', F)
SIM = p('M8.300 0 4.900 4H7L6.300 6.500 10 3H7.700z', F)
for v in range(0, 101, 10):
    dolu = r(2.500, 6, round(9.500 * v / 100, 2), 4, F, .6) if v else ''
    s(f'battery-level-{v}', GOV + dolu)
    s(f'battery-level-{v}-charging', GOV + dolu + SIM)
    s(f'battery-level-{v}-plugged-in', GOV + dolu + SIM)
s('battery-level-100-charged', GOV + r(2.500, 6, 9.500, 4, F, .6) + SIM)
s('win-sil', p('M6 1.500h4a1 1 0 0 1 1 1V3h3v1h-1.050l-.7 9.100A1.500 1.500 0 0 1 10.750 14.500h-5.500a1.500 1.500 0 0 1-1.500-1.400L3.050 4H2V3h3v-.5a1 1 0 0 1 1-1zm0 1V3h4v-.5zM4.050 4l.7 9.030a.5.5 0 0 0 .5.470h5.500a.5.5 0 0 0 .5-.470L11.950 4zM6 6h1v5.500H6zm3 0h1v5.500H9z', F, 'fill-rule="evenodd"'))
s('battery-missing', GOV + p('M5 6l4 4M9 6l-4 4', 'none', f'stroke="{F}"'))
HOP = p('M7.300 2.300a.5.5 0 0 1 .7.450v10.500a.5.5 0 0 1-.8.4L4 11H2a1.500 1.500 0 0 1-1.500-1.500v-3A1.500 1.500 0 0 1 2 5h2zM7 3.900 4.400 6H2a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5h2.400L7 12.100z', F, 'fill-rule="evenodd"')
# çizgiler dolgu olarak (simgeleştirici konturu boyamaz)
def yay(R, cx=8, cy=8, a=42, k=.55):
    a = math.radians(a); P = lambda q, t: f'{cx + q * math.cos(t):.2f} {cy + q * math.sin(t):.2f}'
    return p(f'M{P(R + k, -a)}A{R + k} {R + k} 0 0 1 {P(R + k, a)}L{P(R - k, a)}A{R - k} {R - k} 0 0 0 {P(R - k, -a)}z', F)
for ad, n in (('low', 1), ('medium', 2), ('high', 3), ('overamplified', 3)):
    s(f'audio-volume-{ad}', HOP + ''.join(yay(q) for q in (2.3, 4.5, 6.7)[:n]) if ad != 'low' else HOP + yay(2.3))
s('audio-volume-muted', HOP + p('M10.200 5.800l.7-.7 1.900 1.900 1.900-1.900.7.7L13.500 7.700l1.900 1.900-.7.7-1.900-1.900-1.900 1.900-.7-.7 1.900-1.900z', F))
def dalga(R, op=1, k=.6):
    a0, a1 = math.radians(225), math.radians(315); cy = 13; P = lambda q, t: f'{8 + q * math.cos(t):.2f} {cy + q * math.sin(t):.2f}'
    return p(f'M{P(R + k, a0)}A{R + k} {R + k} 0 0 1 {P(R + k, a1)}L{P(R - k, a1)}A{R - k} {R - k} 0 0 0 {P(R - k, a0)}z', F, f'opacity="{op}"' if op < 1 else '')
NOK = f'<circle cx="8" cy="12.300" r="1.250" fill="{F}"/>'
for ad, n in (('none', 0), ('weak', 1), ('ok', 2), ('good', 3), ('excellent', 3)):
    b = NOK + ''.join(dalga(q, 1 if i < n else .35) for i, q in enumerate((4, 6.900, 9.800)))
    s(f'network-wireless-signal-{ad}', b)
s('network-wireless-connected', NOK + ''.join(dalga(q) for q in (4, 6.900, 9.800)))

# --- imleçler: beyaz ok, ince siyah kenar (Xcursor biçimi)
OK = 'M2 1.500V22.300L6.900 17.700 10 24.700 13.300 23.300 10.300 16.400H17z'
KEN = 'stroke="#000" stroke-width="1.100" stroke-linejoin="round"'
IM = {}
def im(ad, body, hx, hy, *es, kare=None): IM[ad] = (kare or [body], hx, hy, es)
okk = p(OK, '#fff', KEN)
im('default', okk, 2, 1.500, 'left_ptr', 'arrow', 'top_left_arrow', 'context-menu')
def ciz(d, w1=3.4, w2=1.5): return p(d, 'none', f'stroke="#000" stroke-width="{w1}" stroke-linecap="square"') + p(d, 'none', f'stroke="#fff" stroke-width="{w2}" stroke-linecap="square"')
im('text', p('M12.500 5h2.500l1 .8 1-.8h2.500v1.300h-2.300l-.55.500v18.400l.55.500h2.300V27H17l-1-.8-1 .8h-2.500v-1.300h2.300l.55-.500V6.800l-.55-.500h-2.300z', '#000', 'stroke="#fff" stroke-width=".700"'), 16, 16, 'xterm', 'ibeam')
im('pointer', p('M11 14.500V4.800a1.900 1.900 0 0 1 3.800 0v6.700l.1-1.200a1.800 1.800 0 0 1 3.600.2v1.500a1.750 1.750 0 0 1 3.500.3v1.300a1.650 1.650 0 0 1 3.300.3v6.300c0 4.500-2.600 7.300-7 7.300-3.700 0-5.500-1.400-7.300-4.300L6.700 17.600c-1-1.900 1.300-3.300 2.700-1.800z', '#fff', KEN) + p('M14.800 11.500v4M18.500 12v3.700M22 13.500v2.700', 'none', 'stroke="#000" stroke-width=".9" stroke-linecap="round"'), 12.8, 3.200, 'hand1', 'hand2', 'pointing_hand', 'hand')
halka = lambda k, cx, cy, R, sw: f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="#fff" stroke-width="{sw + 1.4}" opacity=".85"/><circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="#b9dcf7" stroke-width="{sw}"/><circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="#0a78d6" stroke-width="{sw}" stroke-linecap="round" stroke-dasharray="{2 * math.pi * R * .3:.2f} 999" transform="rotate({k * 20} {cx} {cy})"/>'
im('wait', '', 16, 16, 'watch', kare=[halka(k, 16, 16, 9, 4) for k in range(18)])
im('progress', '', 2, 1.500, 'left_ptr_watch', 'half-busy', kare=[okk + halka(k, 23, 10, 5, 2.6) for k in range(18)])
im('crosshair', ciz('M16 5v22M5 16h22', 2.6, 1), 16, 16, 'cross', 'tcross')
def cift(aci): return f'<g transform="rotate({aci} 16 16)">' + p('M16 3.500l5 5.500h-3.800v14H21L16 28.500 11 23h3.800V9H11z', '#fff', KEN) + '</g>'
im('ns-resize', cift(0), 16, 16, 'n-resize', 's-resize', 'sb_v_double_arrow', 'size_ver', 'top_side', 'bottom_side', 'v_double_arrow')
im('ew-resize', cift(90), 16, 16, 'e-resize', 'w-resize', 'sb_h_double_arrow', 'size_hor', 'left_side', 'right_side', 'h_double_arrow')
im('nwse-resize', cift(-45), 16, 16, 'nw-resize', 'se-resize', 'size_fdiag', 'top_left_corner', 'bottom_right_corner', 'bd_double_arrow')
im('nesw-resize', cift(45), 16, 16, 'ne-resize', 'sw-resize', 'size_bdiag', 'top_right_corner', 'bottom_left_corner', 'fd_double_arrow')
BOL = lambda a: f'<g transform="rotate({a} 16 16)">' + p('M14 6h1.500v20H14zM16.500 6H18v20h-1.500z', '#fff', KEN.replace('1.100', '.9')) + p('M11.500 11.500v3h-0v3l0 3L7 16zM20.500 11.500V20.500L25 16z', '#fff', KEN) + '</g>'
im('col-resize', BOL(0), 16, 16, 'split_h'); im('row-resize', BOL(90), 16, 16, 'split_v')
im('move', p('M16 3l4.500 5h-3v6.500H24v-3L29 16l-5 4.500v-3h-6.500V24h3L16 29l-4.500-5h3v-6.500H8v3L3 16l5-4.500v3h6.500V8h-3z', '#fff', KEN), 16, 16, 'all-scroll', 'fleur', 'size_all')
im('not-allowed', '<circle cx="16" cy="16" r="9.500" fill="none" stroke="#000" stroke-width="4.600"/><circle cx="16" cy="16" r="9.500" fill="none" stroke="#fff" stroke-width="2.800"/>' + ciz('M9.500 9.500l13 13', 4.6, 2.8), 16, 16, 'no-drop', 'forbidden', 'crossed_circle')
im('help', okk + p('M20 9.500a3.500 3.500 0 1 1 5 3.200c-1.300.7-1.600 1.300-1.600 2.800M23.400 19v.4', 'none', 'stroke="#fff" stroke-width="4" stroke-linecap="round"') + p('M20 9.500a3.500 3.500 0 1 1 5 3.200c-1.300.7-1.600 1.300-1.600 2.800M23.400 19v.4', 'none', 'stroke="#0a63b5" stroke-width="2.200" stroke-linecap="round"'), 2, 1.500, 'question_arrow', 'whats_this')

def resim(body, n):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{n}" height="{n}" viewBox="0 0 32 32">{body}</svg>'.encode()
    y = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n); c = cairo.Context(y)
    h = Rsvg.Handle.new_from_data(svg); v = Rsvg.Rectangle(); v.x = v.y = 0; v.width = v.height = n
    h.render_document(c, v); y.flush()
    assert y.get_stride() == n * 4
    return y, bytes(y.get_data())
for ad, (kareler, hx, hy, es) in IM.items():
    par = []
    for nom in (24, 32, 48, 64, 96):
        n = round(nom * 4 / 3)      # 32 birimlik çizimde ok ~24 birim: adı 24 olan boy 32 px tuval ister
        for b in kareler:
            _, veri = resim(b, n)
            par.append((nom, struct.pack('<9I', 36, 0xfffd0002, nom, 1, n, n, round(hx * n / 32), round(hy * n / 32), 40 if len(kareler) > 1 else 0) + veri))
    bas = 16 + 12 * len(par); toc = b''; gov = b''
    for nom, b in par:
        toc += struct.pack('<3I', 0xfffd0002, nom, bas + len(gov)); gov += b
    open(f'{D}/cursors/{ad}', 'wb').write(b'Xcur' + struct.pack('<3I', 16, 0x10000, len(par)) + toc + gov)
    for e in es: os.symlink(ad, f'{D}/cursors/{e}')

# önizleme
import sys
if len(sys.argv) > 1:
    from glob import glob
    dos = sorted(glob(f'{D}/scalable/*/*.svg')) + sorted(glob(f'{D}/symbolic/status/*.svg'))
    W = 16; H = (len(dos) + W - 1) // W + 3
    y = cairo.ImageSurface(cairo.FORMAT_ARGB32, W * 80, H * 80); c = cairo.Context(y); c.set_source_rgb(.55, .6, .66); c.paint()
    for i, f in enumerate(dos):
        v = Rsvg.Rectangle(); v.x = i % W * 80 + 8; v.y = i // W * 80 + 8; v.width = v.height = 64
        Rsvg.Handle.new_from_file(f).render_document(c, v)
    for i, (ad, (k, *_)) in enumerate(IM.items()):
        c.set_source_surface(resim(k[3 % len(k)], 72)[0], i % W * 80 + 4, (H - 2 + i // W) * 80 + 4); c.paint()
    y.write_to_png(sys.argv[1])
print('yazıldı', D)
