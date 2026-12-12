# Draws the Town Square Labs seal ("the patch") with the ring words as Archivo outlines.
# usage: python3 tsl-seal.py public/tsl/seal.svg path/to/archivo-latin-800-normal.woff2
# needs: pip install fonttools brotli
import math, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
f = TTFont(sys.argv[2])  # Archivo 800 (static, normal width), e.g. archivo-latin-800-normal.woff2
upm = f['head'].unitsPerEm; cap = f['OS/2'].sCapHeight
gs = f.getGlyphSet(); cmap = f.getBestCmap(); hmtx = f['hmtx']
C = 60; MID = 42.1; DOT = math.radians(4)  # dot angle below the horizontal   # middle of the band between the cream disc (r34) and the gold ring's inner edge (r50.25)

def ring(text, size, spacing, top):
    s = size / upm; capu = cap * s
    names = [cmap[ord(ch)] for ch in text]
    adv = [hmtx[n][0] * s for n in names]
    total = sum(adv) + spacing * (len(text) - 1)
    r = MID - capu / 2 if top else MID + capu / 2   # baseline radius so the caps sit centred in the band
    out = []; u = -total / 2
    for n, a in zip(names, adv):
        mid = u + a / 2; ang = mid / r
        if top: x, y, rot = C + r * math.sin(ang), C - r * math.cos(ang), math.degrees(ang)
        else:   x, y, rot = C + r * math.sin(ang), C + r * math.cos(ang), -math.degrees(ang)
        pen = SVGPathPen(gs)
        # glyph origin at -a/2 so its centre sits on the arc point; flip y (font units are y-up)
        ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        # build matrix: M = T(x,y) R(rot) T(-a/2,0) S(s,-s)
        m = (s*ca, s*sa, s*sa, -s*ca, x + (-a/2)*ca, y + (-a/2)*sa)
        gs[n].draw(TransformPen(pen, m))
        d = pen.getCommands()
        if d: out.append(d)
        u += a + spacing
    print(text, 'half-span deg', round(math.degrees(total/2/r),1), file=sys.stderr)
    return ' '.join(out), r

top, rt = ring('TOWN SQUARE LABS', 8.8, 0.6, True)
bot, rb = ring('EST. 2026', 7.4, 1.2, False)
print(f'top baseline r={rt:.2f} bottom baseline r={rb:.2f}', file=sys.stderr)
P = lambda v: f'{v:.2f}'
svg = f'''<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
<!-- Town Square Labs seal ("the patch"). The ring words are outlines of Archivo 800, not live
     text: an SVG shown through <img> can't load web fonts, so live text fell back to whatever
     serif the device had and sat off the band. Made by scripts/tsl-seal.py. -->
<circle cx="60" cy="60" r="56" fill="#1f2230"/><circle cx="60" cy="60" r="51" fill="none" stroke="#f2c14e" stroke-width="1.5"/><circle cx="60" cy="60" r="34" fill="#faf3e6"/>
<path fill="#faf3e6" d="{top}"/>
<path fill="#f2c14e" d="{bot}"/>
<circle cx="{P(60-MID*math.cos(DOT))}" cy="{P(60+MID*math.sin(DOT))}" r="1.8" fill="#f2c14e"/><circle cx="{P(60+MID*math.cos(DOT))}" cy="{P(60+MID*math.sin(DOT))}" r="1.8" fill="#f2c14e"/>
<path d="M60 40 V33" stroke="#c7571f" stroke-width="2.6" stroke-linecap="round" transform="rotate(-50 60 66)"/><path d="M60 40 V33" stroke="#c7571f" stroke-width="2.6" stroke-linecap="round" transform="rotate(-25 60 66)"/><path d="M60 40 V33" stroke="#c7571f" stroke-width="2.6" stroke-linecap="round" transform="rotate(25 60 66)"/><path d="M60 40 V33" stroke="#c7571f" stroke-width="2.6" stroke-linecap="round" transform="rotate(50 60 66)"/>
<clipPath id="tsl-flask"><path d="M55 46 V60 L43 82 Q41 87 47 87 H73 Q79 87 77 82 L65 60 V46Z"/></clipPath>
<g clip-path="url(#tsl-flask)"><rect x="30" y="40" width="60" height="50" fill="#fffdf8"/><rect x="30" y="72" width="60" height="20" fill="#1f6b45"/></g>
<circle cx="58" cy="38" r="2" fill="none" stroke="#c7571f" stroke-width="1.6"/><circle cx="63" cy="32" r="1.5" fill="none" stroke="#c7571f" stroke-width="1.4"/>
<path d="M52 46 H68 M55 46 V60 L43 82 Q41 87 47 87 H73 Q79 87 77 82 L65 60 V46" fill="none" stroke="#1f2230" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
</svg>
'''
# round path numbers to 2dp to keep the file small
import re
svg = re.sub(r'-?\d+\.\d{3,}', lambda m: f'{float(m.group()):.2f}'.rstrip('0').rstrip('.'), svg)
open(sys.argv[1], 'w').write(svg)
