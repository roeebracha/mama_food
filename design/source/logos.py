"""Static brand marks: app icon (home screen) and login lockup."""
import subprocess, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from rig import Anim, R, E, P, N
from mama import *

os.makedirs('out/logos', exist_ok=True)
A = new_anim('logo', 1)


def frag(nodes):
    return ''.join(A.svg_node(n, 0) for n in nodes)


def bust(apron=True):
    t = torso_parts()
    shoulders = P('M 196 266 C 210 250 232 246 256 246 C 280 246 302 250 316 266 C 342 276 360 300 368 352 '
                  'L 144 352 C 152 300 170 276 196 266 Z', fill=C['plum'])
    return [t[0], shoulders, t[4], t[5], head()]


INK, INK_DARK = '#1C1A1E', '#F4F1EE'          # design system `ink`, light and dark
BRAND_SOFT = '#FCE6E0'                         # `brand-soft` (light value), the badge ground in both themes


def wordmark(text='מאמא', weight=800, size=200, x=0, y=0, fill=INK, tracking=0):
    """The name in Playpen Sans Hebrew, as outlines. Hebrew runs right to left, so glyphs are
    laid out from the last letter; the word has no final forms or joins to shape."""
    f = TTFont('node/node_modules/@fontsource/playpen-sans-hebrew/files/playpen-sans-hebrew-hebrew-%d-normal.woff' % weight)
    gs = f.getGlyphSet()
    cmap = f.getBestCmap()
    scale = size / f['head'].unitsPerEm
    pen_x = 0
    paths = []
    for ch in reversed(text):
        g = cmap[ord(ch)]
        sp = SVGPathPen(gs)
        tp = TransformPen(sp, (scale, 0, 0, -scale, x + pen_x * scale, y))
        gs[g].draw(tp)
        paths.append(sp.getCommands())
        pen_x += f['hmtx'][g][0] + tracking
    width = (pen_x - tracking) * scale
    return '<path d="%s" fill="%s"/>' % (' '.join(paths), fill), width


def save(svg, name, sizes):
    open('out/logos/%s.svg' % name, 'w').write(svg)
    for s, suffix in sizes:
        subprocess.run(['rsvg-convert', '-w', str(s), 'out/logos/%s.svg' % name, '-o', 'out/logos/%s%s.png' % (name, suffix)], check=True)


# ---------------------------------------------------------------- 1. app icon (home screen / desktop)
# bust crop: x 106..406, y 34..334 of the character canvas
ICON_BG = C['apron']                           # `brand` coral


def icon_svg(bg=True, pad=0.0):
    vb = (94 - pad, 22 - pad, 324 + 2 * pad, 324 + 2 * pad)
    inner = frag(bust(apron=False))
    back = ''
    if bg:
        back = ('<rect x="%g" y="%g" width="%g" height="%g" fill="%s"/>' % (*vb, ICON_BG) +
                '<circle cx="256" cy="180" r="134" fill="#EC7660"/>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%g %g %g %g" width="1024" height="1024">%s%s</svg>'
            % (*vb, back, inner))


save(icon_svg(), 'mama-app-icon', [(1024, ''), (180, '-180'), (48, '-48')])
# Android adaptive icon foreground: content must sit inside the central 66% safe zone
save(icon_svg(bg=False, pad=78), 'mama-adaptive-foreground', [(1024, '')])

# ---------------------------------------------------------------- 2. login lockup (light and dark)
from anims import ANIMS
W_, H_ = 560, 640
cx = W_ / 2
badge_r = 200
bx, by = cx, 220
wa, wscene = ANIMS['wave']()
s = 1.08
tx, ty = bx - 250 * s, by - 186 * s
wave_frag = ''.join(wa.svg_node(n, 22) for n in wscene if getattr(n, 'name', '') != 'shadow')
badge = ('<defs><clipPath id="b"><circle cx="%g" cy="%g" r="%g"/></clipPath></defs>' % (bx, by, badge_r) +
         '<circle cx="%g" cy="%g" r="%g" fill="%s"/>' % (bx, by, badge_r, BRAND_SOFT) +
         '<g clip-path="url(#b)"><g transform="translate(%g %g) scale(%g)">%s</g></g>' % (tx, ty, s, wave_frag) +
         '<circle cx="%g" cy="%g" r="%g" fill="none" stroke="%s" stroke-width="14"/>' % (bx, by, badge_r - 7, C['apron']))

for suffix, ink in (('', INK), ('-dark', INK_DARK)):
    wm, wmw = wordmark(size=150, fill=ink)
    login = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d">' % (W_, H_, W_, H_) +
             badge + '<g transform="translate(%g %g)">%s</g>' % (cx - wmw / 2, 596, wm) + '</svg>')
    save(login, 'mama-logo-login' + suffix, [(560, ''), (1680, '@3x')])

    # wordmark alone (headers, splash text)
    wm2, w2 = wordmark(size=190, x=10, y=190, fill=ink)
    save('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d 250" width="%d" height="250">%s</svg>' % (w2 + 20, w2 + 20, wm2),
         'mama-wordmark' + suffix, [(int(w2 + 20) * 2, '@2x')])
print('wordmark width', wmw)
