#!/usr/bin/env python3
"""Windows görünümünün ses takımı: hepsi burada sentezlenir (hiçbiri Microsoft'un kaydı değildir).

    python3 -I tools/win_ses.py      → core/ses/Windows11-GNOME/{index.theme,stereo/*.oga}
"""
import math, os, struct, subprocess, sys
HZ = 48000
KOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'core', 'ses', 'Windows11-GNOME')
N = {n: 440 * 2 ** ((i - 9) / 12) for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}
f = lambda ad: N[ad[:-1]] * 2 ** (int(ad[-1]) - 4)
# (başlangıç sn, nota, süre sn, güç): yumuşak çan
SES = {
    'message-new-instant': [(0, 'E5', .5, .8), (.09, 'B5', .7, .8)],
    'complete': [(0, 'C5', .5, .7), (.12, 'E5', .5, .7), (.24, 'G5', .5, .7), (.36, 'C6', 1, .8)],
    'dialog-information': [(0, 'G5', .6, .8)],
    'dialog-question': [(0, 'E5', .4, .7), (.11, 'A5', .7, .8)],
    'dialog-warning': [(0, 'A4', .5, .9), (.13, 'F4', .8, .9)],
    'dialog-error': [(0, 'E4', .5, 1), (0, 'A#4', .5, .5), (.14, 'C4', .9, 1)],
    'device-added': [(0, 'D5', .35, .8), (.1, 'A5', .6, .8)],
    'device-removed': [(0, 'A5', .35, .8), (.1, 'D5', .6, .8)],
    'power-plug': [(0, 'C5', .4, .7), (.1, 'G5', .7, .8)],
    'battery-low': [(0, 'G4', .4, .9), (.16, 'E4', .4, .9), (.32, 'C4', .9, .9)],
    'bell': [(0, 'B4', .35, .8)],
    'audio-volume-change': [(0, 'A5', .12, .5)],
}
AYNI = {'message': 'message-new-instant', 'bell-terminal': 'bell', 'bell-window-system': 'bell', 'window-attention': 'dialog-information'}


def cal(notalar):
    n = int((max(b + s for b, _, s, _ in notalar) + .15) * HZ)
    ses = [[0.0] * n, [0.0] * n]
    for b, nota, sure, guc in notalar:
        w, i0 = 2 * math.pi * f(nota), int(b * HZ)
        for i in range(min(int((sure + .15) * HZ), n - i0)):
            t = i / HZ
            zarf = min(1, t / .006) * math.exp(-t * 5 / sure)
            govde = math.sin(w * t) + .28 * math.sin(2 * w * t) * math.exp(-t * 9) + .10 * math.sin(3.01 * w * t) * math.exp(-t * 18)
            v = guc * zarf * govde
            ses[0][i0 + i] += v
            ses[1][i0 + i] += guc * zarf * math.sin(w * 1.0015 * t) + v - guc * zarf * math.sin(w * t)
    tepe = max(max(map(abs, k)) for k in ses)
    son = int(.05 * HZ)                       # uçta tıklama olmasın
    k = .32 / tepe
    return b''.join(struct.pack('<hh', *(int(32767 * k * c[i] * min(1, (n - 1 - i) / son)) for c in ses)) for i in range(n))


os.makedirs(os.path.join(KOK, 'stereo'), exist_ok=True)
for ad, notalar in SES.items():
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(HZ), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact',
                    '-c:a', 'libvorbis', '-q:a', '3', os.path.join(KOK, 'stereo', ad + '.oga')], input=cal(notalar), check=True)
for ad, asil in AYNI.items():
    yol = os.path.join(KOK, 'stereo', ad + '.oga')
    if os.path.lexists(yol):
        os.unlink(yol)
    os.symlink(asil + '.oga', yol)
open(os.path.join(KOK, 'index.theme'), 'w').write('[Sound Theme]\nName=Windows 11\nComment=Windows11\nInherits=freedesktop\nDirectories=stereo\n\n[stereo]\nOutputProfile=stereo\n')
