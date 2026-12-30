#!/usr/bin/env python3
"""core/tema-win.css (açık) → core/tema-win-koyu.css (Windows 11 koyu tema renkleri).

    python3 -I tools/win_css.py
"""
import os
import re

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'core')
s = open(os.path.join(D, 'tema-win.css')).read()

s = s.replace('Windows 11 ŞABLONU (açık). tema-win-koyu.css bundan türetilir (tools/win_css.py).',
              'Windows 11 ŞABLONU (koyu) — ELLE DÜZENLEME: tools/win_css.py tema-win.css\'ten üretir.')
# vurgu üstündeki yazı koyu, vurgu açık mavi
s = re.sub(r'color: #ffffff;(\s*)background-color: #005fb8', r'color: #000000;\1background-color: #4cc2ff', s)
s = re.sub(r'background-color: #005fb8;(\s*)color: #ffffff', r'background-color: #4cc2ff;\1color: #000000', s)
s = s.replace('selected-color: #ffffff', 'selected-color: #000000')
# üstüne gelince: normal hali 0.08-0.09 olduğundan fark edilsin
s = re.sub(r'(:hover \{[^}]*?)background-color: #ffffff', r'\1background-color: rgba(255, 255, 255, 0.16)', s)
s = s.replace('background-color: #ffffff', 'background-color: rgba(255, 255, 255, 0.09)')
s = s.replace('#c42b1d', '#ff99a4')
s = s.replace('#005fb8', '#4cc2ff').replace('#1a6fc2', '#47b1e8')
# gölgeler siyah ve daha koyu kalır; ince kenar / iç çizgiler beyaza döner
def black(m):
    a = float(m.group(1))
    line = s[s.rfind('\n', 0, m.start()):m.start()]
    if re.search(r'\d+px (0|2px) $', line):
        return f'rgba(0, 0, 0, {min(0.6, a * 2.2):.2f})'
    return f'rgba(255, 255, 255, {max(0.05, min(0.4, a * (0.9 if a > 0.3 else 1.1))):.2f})'
s = re.sub(r'rgba\(0, 0, 0, ([0-9.]+)\)', black, s)
for a, b in [('rgba(238, 241, 246, 0.82)', 'rgba(28, 28, 32, 0.84)'),
             ('rgba(242, 243, 246, 0.86)', 'rgba(36, 36, 40, 0.86)'),
             ('rgba(243, 243, 243,', 'rgba(44, 44, 44,'), ('rgba(249, 249, 249,', 'rgba(44, 44, 44,'),
             ('#f9f9f9', '#2c2c2c'), ('#fbfbfb', '#373737'), ('#f6f6f6', '#3d3d3d'), ('#f3f3f3', '#303030'),
             ('#dfe8f2', '#0d1b2e'), ('#dbe6f3', '#1f3a55'),
             ('rgba(255, 255, 255, 0.92)', 'rgba(255, 255, 255, 0.08)'),
             ('rgba(255, 255, 255, 0.85)', 'rgba(255, 255, 255, 0.08)'),
             ('rgba(255, 255, 255, 0.8)', 'rgba(255, 255, 255, 0.1)'),
             ('rgba(255, 255, 255, 0.75)', 'rgba(255, 255, 255, 0.09)'),
             ('rgba(255, 255, 255, 0.7)', 'rgba(255, 255, 255, 0.08)'),
             ('rgba(255, 255, 255, 0.6)', 'rgba(255, 255, 255, 0.08)'),
             ('rgba(255, 255, 255, 0.5)', 'rgba(255, 255, 255, 0.05)'),
             ('rgba(255, 255, 255, 0.45)', 'rgba(255, 255, 255, 0.05)'),
             ('rgba(255, 255, 255, 0.3)', 'rgba(0, 0, 0, 0.25)'),
             ('rgba(26, 26, 26, 0.45)', 'rgba(255, 255, 255, 0.4)'),
             ('#1a1a1a', '#ffffff'), ('#5d5d5d', '#c5c5c5'), ('#6b6b6b', '#a0a0a0'), ('#8a8a8a', '#a0a0a0')]:
    s = s.replace(a, b)
s = s.replace('success-color: #0f7b0f; warning-color: #9d5d00; error-color: #c42b1c', 'success-color: #6ccb5f; warning-color: #fce100; error-color: #ff99a4')
open(os.path.join(D, 'tema-win-koyu.css'), 'w').write(s)
print('yazıldı: tema-win-koyu.css')

