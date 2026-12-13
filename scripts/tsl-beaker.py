# Draws the Town Square Labs beaker (the townsquare.software mark) with the label as Archivo outlines.
# usage: python3 tsl-beaker.py public/tsl/beaker.svg path/to/archivo-latin-800-normal.woff2
# needs: pip install fonttools brotli
#
# The liquid is one shape: the mustard fill's top edge IS the orange surface line, so no
# sliver of mustard can show above the line. The surface is level, with a small meniscus
# that climbs each wall, the way liquid sits in a real beaker.
import re, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
f = TTFont(sys.argv[2])  # Archivo 800 (static, normal width)
upm = f['head'].unitsPerEm
gs = f.getGlyphSet(); cmap = f.getBestCmap(); hmtx = f['hmtx']

def line(text, size, spacing, cx, baseline):
    s = size / upm
    names = [cmap[ord(ch)] for ch in text]
    adv = [hmtx[n][0] * s for n in names]
    total = sum(adv) + spacing * (len(text) - 1)
    x = cx - total / 2; out = []
    for n, a in zip(names, adv):
        pen = SVGPathPen(gs)
        gs[n].draw(TransformPen(pen, (s, 0, 0, -s, x, baseline)))
        d = pen.getCommands()
        if d: out.append(d)
        x += a + spacing
    return ' '.join(out)

tsl = line('TSL', 13, 0.6, 53, 85)
no1 = line('NO. 1', 4.6, 0.4, 53, 91.5)

# inner walls of the glass sit at x=29 and x=91; the surface is level at y=SURF
SURF = 61; LIFT = 3.2; RUN = 6   # meniscus: climbs LIFT units over the last RUN units at each wall
surface = f'M25 {SURF-LIFT} L29 {SURF-LIFT} Q{29+RUN*0.35} {SURF} {29+RUN} {SURF} H{91-RUN} Q{91-RUN*0.35} {SURF} 91 {SURF-LIFT} L95 {SURF-LIFT}'
liquid = surface + ' V112 H25Z'

svg = f'''<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
<!-- Town Square Labs beaker, TSL No. 1. Made by scripts/tsl-beaker.py: the label is Archivo 800
     outlines (an SVG shown through <img> can't load web fonts), and the mustard fill shares its
     top edge with the orange surface line so the liquid reads as one level surface. -->
<defs><clipPath id="e4"><path d="M29 21 V96 Q29 106 39 106 H81 Q91 106 91 96 V21Z"/></clipPath></defs>
<g clip-path="url(#e4)"><rect width="120" height="120" fill="#fffdf8"/><path d="{liquid}" fill="#f2c14e"/><path d="{surface}" stroke="#c7571f" stroke-width="3" stroke-linejoin="round" fill="none"/></g>
<path d="M76 30 H90 M82 40 H90 M76 50 H90 M82 60 H90 M76 70 H90 M82 80 H90 M76 90 H90" stroke="#1f2230" stroke-width="2.2"/>
<circle cx="50" cy="46" r="3.4" fill="none" stroke="#c7571f" stroke-width="2"/><circle cx="58" cy="34" r="2.6" fill="none" stroke="#c7571f" stroke-width="2"/><circle cx="48" cy="25" r="1.9" fill="none" stroke="#c7571f" stroke-width="1.8"/>
<rect x="36" y="68" width="34" height="27" rx="2" fill="#faf3e6" stroke="#1f2230" stroke-width="2.4"/>
<path fill="#1f2230" d="{tsl}"/>
<path fill="#c7571f" d="{no1}"/>
<path d="M22 14 L29 21 V96 Q29 106 39 106 H81 Q91 106 91 96 V21 L96 16" fill="none" stroke="#1f2230" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"/>
</svg>
'''
svg = re.sub(r'-?\d+\.\d{3,}', lambda m: f'{float(m.group()):.2f}'.rstrip('0').rstrip('.'), svg)
open(sys.argv[1], 'w').write(svg)
