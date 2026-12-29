#!/usr/bin/env python3
"""Windows görünümünün simgeleri (kendi çizimimiz) → core/simge/*.svg"""
import os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'core', 'simge')
os.makedirs(D, exist_ok=True)
def g(i, a, b, x2=0, y2=1):
    return f'<linearGradient id="{i}" x1="0" y1="0" x2="{x2}" y2="{y2}"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'
def w(ad, defs, body, n=48):
    open(os.path.join(D, ad + '.svg'), 'w').write(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{n}" height="{n}" viewBox="0 0 {n} {n}"><defs>{defs}</defs>{body}</svg>\n')
def r(x, y, ww, h, f, rx=0, extra=''):
    return f'<rect x="{x}" y="{y}" width="{ww}" height="{h}" rx="{rx}" fill="{f}" {extra}/>'
def p(d, f='none', extra=''):
    return f'<path d="{d}" fill="{f}" {extra}/>'

w('basla', g('a', '#5fd3ff', '#0a78d6', 1), ''.join(
    r(x, y, 19.5, 19.5, 'url(#a)', 1.6) for x in (3.5, 25) for y in (3.5, 25)))
w('klasor', g('a', '#f2b01e', '#d98b06') + g('b', '#ffe08a', '#fbc02d'),
  p('M4 12a3 3 0 0 1 3-3h11l5 5h18a3 3 0 0 1 3 3v6H4z', 'url(#a)') +
  r(4, 17, 40, 23, 'url(#b)', 3) + r(4, 17, 40, 1.2, '#fff3c4', .6) + r(15, 34, 18, 6, '#2f8fe0', 2))
w('bilgisayar', g('a', '#3cc0f5', '#0f62c4', 1) + g('b', '#d5dbe3', '#97a3b1'),
  r(19, 34, 10, 6, '#8793a1') + r(13, 39, 22, 3, 'url(#b)', 1.5) + r(3, 7, 42, 28, 'url(#b)', 3) + r(5, 9, 38, 24, 'url(#a)', 1.5) +
  p('M5 27 24 9h12L12 33H5z', '#ffffff', 'opacity=".16"'))
def bin_(full):
    body = ''
    if full:
        body += p('M13 14l5-8 6 5 5-6 7 9z', '#ffffff') + p('M18 6l6 5-3 5zM29 5l7 9h-8z', '#d6e2ee')
    body += p('M9 13h30l-3.6 28a3 3 0 0 1-3 2.6H15.600a3 3 0 0 1-3-2.600z', 'url(#a)', 'stroke="#7f95ab" stroke-width="1"')
    body += r(7.5, 11, 33, 4, '#e9f1f8', 2, 'stroke="#7f95ab" stroke-width="1"')
    body += p('M19 27l5-6 5 6M29.500 29l-2 6h-7l-2-6', 'none', 'stroke="#1976d2" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round"')
    return body
for ad, full in (('cop-bos', 0), ('cop-dolu', 1)):
    w(ad, '<linearGradient id="a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#eef5fb" stop-opacity=".95"/><stop offset="1" stop-color="#b7cadc" stop-opacity=".95"/></linearGradient>', bin_(full))
teeth = ''.join(f'<rect x="20" y="3" width="8" height="10" rx="2.500" fill="url(#a)" transform="rotate({k*45} 24 24)"/>' for k in range(8))
w('ayarlar', '<linearGradient id="a" gradientUnits="userSpaceOnUse" x1="4" y1="4" x2="44" y2="44"><stop offset="0" stop-color="#8fa3b8"/><stop offset="1" stop-color="#4b5d70"/></linearGradient>' + g('b', '#4fc3f7', '#0b6fd0', 1),
  teeth + '<circle cx="24" cy="24" r="16" fill="url(#a)"/><circle cx="24" cy="24" r="8.500" fill="url(#b)"/>')
w('magaza', g('a', '#38b6f1', '#0a5cb8', 1),
  p('M16 14v-3a8 8 0 0 1 16 0v3', 'none', 'stroke="#0b6fd0" stroke-width="3"') + r(4, 13, 40, 30, 'url(#a)', 4) +
  r(15, 20, 8, 8, '#ffb74d', 1) + r(25, 20, 8, 8, '#81d4fa', 1) + r(15, 30, 8, 8, '#aed581', 1) + r(25, 30, 8, 8, '#fff176', 1))
keys = ''.join(r(11 + 9.300 * c, 20 + 7.500 * q, 7.400, 5.600, '#29a3ea' if c == 2 and q == 2 else '#dfe6ee', 1.400) for c in range(3) for q in range(3))
w('hesap', g('a', '#5a6b7d', '#34414f'), r(6, 4, 36, 40, 'url(#a)', 4) + r(11, 9, 26, 7.500, '#9fe0ff', 1.500) + keys)
lines = ''.join(r(13, y, ww, 2.200, '#8aa9c4', 1) for y, ww in ((18, 22), (24, 22), (30, 14)))
w('not-defteri', g('a', '#ffffff', '#d9ecfa') + g('b', '#4fc3f7', '#0b78d0', 1), r(7, 6, 34, 38, 'url(#a)', 3, 'stroke="#9cbdd6" stroke-width="1"') +
  p('M7 9a3 3 0 0 1 3-3h28a3 3 0 0 1 3 3v4H7z', 'url(#b)') + ''.join(r(x, 3, 2.400, 6, '#50687d', 1.200) for x in (13, 19, 25, 31)) + lines)
w('terminal', g('a', '#3a3f47', '#17191d'), r(3, 7, 42, 34, 'url(#a)', 4) + p('M3 11a4 4 0 0 1 4-4h34a4 4 0 0 1 4 4v3H3z', '#5b636e') +
  p('M10 21l6 5-6 5', 'none', 'stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"') + r(20, 30, 12, 3, '#fff', 1.500))
w('gorev-yoneticisi', g('a', '#eaf6ff', '#b9dcf5'), r(4, 6, 40, 36, 'url(#a)', 4, 'stroke="#5fa8d8" stroke-width="1.500"') +
  p('M8 30h6l4-13 6 20 5-14 3 7h8', 'none', 'stroke="#0b78d0" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"'))
w('fotograf', g('a', '#4fc3f7', '#1565c0', 1), r(4, 7, 40, 34, 'url(#a)', 5) + '<circle cx="33" cy="17" r="4" fill="#fff"/>' +
  p('M6 38l12-15 9 10 5-5 10 10a4 4 0 0 1-3 3H9a4 4 0 0 1-3-3z', '#fff', 'opacity=".9"'))
w('gorev-gorunumu', g('a', '#ffffff', '#c9d2dc'), r(5, 11, 25, 22, '#7d8894', 3) + r(16, 17, 27, 22, 'url(#a)', 3, 'stroke="#59636e" stroke-width="1"'))
w('kisayol', '', r(0.5, 0.5, 15, 15, '#ffffff', 2.5, 'stroke="#9fb3c6"') + p('M4 12c0-4 2-6 6-6M7.5 3.500 11.500 6 8.500 9.500', 'none', 'stroke="#0b62c4" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"'), 16)
# --- kalan GNOME uygulamaları
o = lambda x, y, R, f, e='': f'<circle cx="{x}" cy="{y}" r="{R}" fill="{f}" {e}/>'
cz = lambda d, c, k, e='': p(d, 'none', f'stroke="{c}" stroke-width="{k}" stroke-linecap="round" stroke-linejoin="round" {e}')
MV = g('a', '#4fc3f7', '#0b62c4', 1)
w('takvim', MV + g('b', '#ffffff', '#dcebf8'), r(5, 6, 38, 37, 'url(#b)', 4) + p('M5 10a4 4 0 0 1 4-4h30a4 4 0 0 1 4 4v7H5z', 'url(#a)') +
  ''.join(r(11 + 9.500 * c, 22 + 9.500 * q, 6.500, 6.500, '#0b78d0' if (c, q) == (1, 1) else '#a9c6de', 1.500) for c in range(3) for q in range(2)))
w('saat', MV, o(24, 24, 20, 'url(#a)') + o(24, 24, 15.500, '#ffffff') + cz('M24 14v10l7 5', '#0b4f94', 3) + o(24, 24, 2, '#e8710a'))
w('hava', g('a', '#ffd54f', '#fb8c00') + g('b', '#ffffff', '#b9d6ee'), o(18, 18, 11, 'url(#a)') + p('M15 41a8.500 8.500 0 0 1-.500-17 11 11 0 0 1 21-2.500A9.800 9.800 0 0 1 35 41z', 'url(#b)'))
w('kamera', g('a', '#5a6b7d', '#2b3642') + g('b', '#4fc3f7', '#0b4fae', 1), p('M8 13h7l3-5h12l3 5h7a4 4 0 0 1 4 4v19a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V17a4 4 0 0 1 4-4z', 'url(#a)') + o(24, 26, 10.500, '#e6edf3') + o(24, 26, 8, 'url(#b)') + o(21, 23, 2.300, '#fff', 'opacity=".8"') + r(35, 17, 5, 3, '#ffb74d', 1))
w('film', g('a', '#b07af0', '#5b2aa8', 1), r(4, 8, 40, 32, 'url(#a)', 5) + p('M19 16.500l13 7.500-13 7.500z', '#fff', 'stroke="#fff" stroke-width="2" stroke-linejoin="round"'))
w('muzik', g('a', '#ff8a65', '#d81b60', 1), r(5, 5, 38, 38, 'url(#a)', 8) + cz('M19 33V16l13-3v16', '#fff', 3) + o(15.500, 33, 4, '#fff') + o(28.500, 29, 4, '#fff'))
w('harita', g('a', '#81d4a0', '#2e9e5b') + g('b', '#ff7a6b', '#d32f2f'), p('M4 11l13-4 14 4 13-4v30l-13 4-14-4-13 4z', 'url(#a)') + p('M17 7v30l14 4V11z', '#bfe6ff') + cz('M4 30l13-6 14 8 13-8', '#fff3c4', 3) + p('M31 6a8 8 0 0 1 8 8c0 6-8 13-8 13s-8-7-8-13a8 8 0 0 1 8-8z', 'url(#b)') + o(31, 14, 3, '#fff'))
w('kisiler', MV, r(7, 5, 34, 38, 'url(#a)', 5) + o(24, 18, 6, '#fff') + p('M12 36c0-7 5-10 12-10s12 3 12 10z', '#fff') + ''.join(r(39.500, y, 4, 6, '#ffb74d', 1) for y in (11, 21, 31)))
w('pdf', g('a', '#ffffff', '#e6ebf0') + g('b', '#f0524f', '#b3161b'), p('M11 3h18l10 10v29a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z', 'url(#a)', 'stroke="#a9b6c3"') + p('M29 3v7a3 3 0 0 0 3 3h7z', '#cfd9e3') + r(4, 22, 28, 15, 'url(#b)', 3) +
  cz('M9 33.500v-8h2.500a2.300 2.300 0 0 1 0 4.600H9M17 33.500v-8h1.500c5 0 5 8 0 8zM25.500 33.500v-8H29M25.500 29.700h3', '#fff', 1.900))
w('disk', g('a', '#eef2f6', '#a7b3bf') + g('b', '#4fc3f7', '#0b62c4', 1), r(4, 24, 40, 16, 'url(#a)', 4, 'stroke="#8794a2"') + p('M9 24l4-14a3 3 0 0 1 3-2h16a3 3 0 0 1 3 2l4 14z', '#dfe6ec', 'stroke="#8794a2"') + r(9, 31, 18, 3, 'url(#b)', 1.500) + o(37, 32.500, 2.300, '#35c46a'))
w('depolama', MV + g('b', '#ffd05a', '#f0a010'), o(24, 24, 20, 'url(#a)') + p('M24 24V4a20 20 0 0 1 17.300 30z', 'url(#b)') + p('M24 24l17.300 10A20 20 0 0 1 24 44z', '#3dbb74') + o(24, 24, 8, '#fff'))
w('karakter', g('a', '#ffffff', '#dcebf8'), r(5, 5, 38, 38, 'url(#a)', 5, 'stroke="#9cbdd6"') + cz('M12 35l8-22 8 22M15 28h10', '#0b62c4', 3.400) + cz('M31 25h6M34 22v13', '#e8710a', 3))
w('sanal', MV, r(3, 6, 30, 22, '#8fbfe8', 3) + r(15, 17, 30, 22, 'url(#a)', 3) + p('M26 23l8 5-8 5z', '#fff', 'stroke="#fff" stroke-width="1.500" stroke-linejoin="round"'))
w('uzak', MV, r(4, 7, 40, 27, 'url(#a)', 4) + r(20, 34, 8, 5, '#8fa6ba') + r(14, 38, 20, 3, '#b7c6d4', 1.500) + cz('M14 15l6 5.500-6 5.500M34 15l-6 5.500 6 5.500', '#fff', 3))
w('tarayici', g('a', '#eef2f6', '#a7b3bf') + g('b', '#4fc3f7', '#0b62c4'), r(4, 22, 40, 18, 'url(#a)', 4, 'stroke="#8794a2"') + p('M7 22L38 7l3 5-22 10z', '#6b7a88') + r(9, 26, 30, 3, 'url(#b)', 1.500) + o(37, 35, 2, '#35c46a'))
w('yazi-tipi', g('a', '#ffffff', '#e6ebf0'), r(6, 4, 36, 40, 'url(#a)', 4, 'stroke="#a9b6c3"') + cz('M14 35l10-24 10 24M18 27h12', '#2b5f9e', 3.600))
w('gunluk', g('a', '#ffffff', '#e6ebf0'), r(6, 5, 36, 38, 'url(#a)', 4, 'stroke="#a9b6c3"') + ''.join(o(13, y, 2.600, c) + r(19, y - 1.200, ww, 2.400, '#9fb3c4', 1) for y, c, ww in ((14, '#1f86d6', 17), (24, '#f0b429', 13), (34, '#e0504f', 16))))
w('yardim', MV, o(24, 24, 20, 'url(#a)') + cz('M17.500 18.500a6.500 6.500 0 1 1 9.500 5.800c-2 1.200-3 2.300-3 4.700', '#fff', 3.800) + o(24, 35, 2.500, '#fff'))
w('ekran-al', MV, r(6, 9, 36, 30, '#e6f2fb', 4) + cz('M6 17v-4a4 4 0 0 1 4-4h5M33 9h5a4 4 0 0 1 4 4v4M42 31v4a4 4 0 0 1-4 4h-5M15 39h-5a4 4 0 0 1-4-4v-4', '#0b78d0', 3.400) + o(24, 24, 6.500, 'url(#a)'))
w('arsiv', g('a', '#f0ab1c', '#d58a07') + g('b', '#ffe394', '#fcc12f'), p('M4 12a3 3 0 0 1 3-3h11l5 5h18a3 3 0 0 1 3 3v6H4z', 'url(#a)') + r(4, 17, 40, 23, 'url(#b)', 3) + r(21, 9, 6, 31, '#6d7884') + ''.join(r(21 + 3 * (i % 2), 11 + 3 * i, 3, 3, '#e9eef3') for i in range(7)) + r(20, 31, 8, 7, '#3b454f', 1.500))
# başlık düğmeleri: ince çizgili, GTK renklendirsin diye -symbolic (dolgu = yazı rengi)
S = lambda ad, b: open(os.path.join(D, ad + '-symbolic.svg'), 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">{b}</svg>\n')
F = '#2e3436'
S('win-kucult', f'<path d="M3 7.500h10v1H3z" fill="{F}"/>')
S('win-buyut', f'<path fill-rule="evenodd" d="M4.500 3h7A1.500 1.500 0 0 1 13 4.500v7a1.500 1.500 0 0 1-1.500 1.500h-7A1.500 1.500 0 0 1 3 11.500v-7A1.500 1.500 0 0 1 4.500 3zm0 1a.5.5 0 0 0-.5.5v7a.5.5 0 0 0 .5.5h7a.5.5 0 0 0 .5-.5v-7a.5.5 0 0 0-.5-.5z" fill="{F}"/>')
S('win-onar', f'<path fill-rule="evenodd" d="M4 5h5.500A1.500 1.500 0 0 1 11 6.500V12a1.500 1.500 0 0 1-1.500 1.500H4A1.500 1.500 0 0 1 2.500 12V6.500A1.500 1.500 0 0 1 4 5zm0 1a.5.5 0 0 0-.5.5V12a.5.5 0 0 0 .5.5h5.500A.5.5 0 0 0 10 12V6.500a.5.5 0 0 0-.5-.5zM5 4a1.500 1.500 0 0 1 1.400-1H10.500A2.500 2.500 0 0 1 13 5.500V9.600a1.500 1.500 0 0 1-1 1.400V5.500A1.500 1.500 0 0 0 10.500 4z" fill="{F}"/>')
S('win-kapat', f'<path d="M3.700 3l4.300 4.300L12.300 3l.7.7L8.700 8l4.300 4.300-.7.7L8 8.700 3.700 13l-.7-.7L7.300 8 3 3.700z" fill="{F}"/>')
S('basla10', f'<path d="M1 3l6-.850V7.600H1zM7.800 2.030 15 1v6.600H7.800zM1 8.400h6v5.450L1 13zM7.800 8.400H15V15l-7.200-1.030z" fill="{F}"/>')
S('gorev10', f'<path d="M3.500 4v8h7V4zm-1-1h9v10h-9zM0 4.500h1.200v7H0zM13 3h3v4h-3zm0 6h3v4h-3z" fill="{F}" fill-rule="evenodd"/>')
S('bildirim10', f'<path d="M1 2h14v10h-4v3l-3-3H1zm1 1v8h6.400l1.600 1.600V11h4V3zm2 2h8v1H4zm0 2.500h6v1H4z" fill="{F}" fill-rule="evenodd"/>')
print('simgeler yazıldı')
