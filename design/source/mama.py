"""Mama — the character rig (rest pose, 512x512 canvas, feet on y=478)."""
import math, re
from rig import E, R, P, N, Anim, TOK

# ---------------------------------------------------------------- palette
# Mama's art palette (design system v2, ADR-023). The UI colors come from the system
# (apron = brand coral, collar = surface, line work = ink); the rest is drawn from the same
# family as the category colors. These are illustration colors only, never UI tokens.
C = dict(
    skin='#F6B896', skin2='#EBA27F', nose='#D98263', cheek='#F2868F',
    hair='#C9C3BB', hair_front='#D8D2CB', curl='#A79F96', brow='#8D8891',
    ink='#1C1A1E', glasses='#2A2630', mouth='#B23722', mouth_in='#7A2616', tongue='#EF7A8A',
    plum='#5F8DD3', plum_arm='#71A0E0', plum_dark='#3F6AAE', cream='#FFFFFF',
    apron='#E4573F', apron_dark='#C9442D', pocket='#FCE6E0', stocking='#E5AA88', shoe='#4A4450',
    shadow='#1C1A1E', wood='#C98A4B', wood_dark='#9E6631', white='#FFFFFF',
    teal='#48BFA0', teal_light='#74D0B7', teal_dark='#2F9A7F', soup='#F2B23E', soup_dark='#DE9A24',
    steam='#D9D4CF', heart='#E4573F', heart_light='#F08A76', sweat='#9CC4F2', spark='#F2B23E',
    phone='#2A2630', screen='#F7F5F2', card='#FFFFFF', card_line='#E7E3DE', tomato='#E4573F', leaf='#48BFA0',
)

HC = (256, 168)               # head centre
NECK, HIPS, FEET = (256, 246), (256, 386), (256, 478)
SH = {'R': (214, 262), 'L': (298, 262)}     # R = Mama's right = viewer's left
L1, L2 = 40, 36
SIGN = {'R': 1, 'L': -1}      # positive "outward" angle -> rotation sign


def off(d, ox=HC[0], oy=HC[1], mx=False):
    out, n = [], 0
    for t in TOK.findall(d):
        if re.match(r'[A-Za-z]', t):
            out.append(t)
            continue
        v = float(t)
        if n % 2 == 0:
            v = (-v if mx else v) + ox
        else:
            v = v + oy
        out.append('%g' % round(v, 2))
        n += 1
    return ' '.join(out)


def hp(d, **kw):           # head-relative path
    return P(off(d), **kw)


def hpm(d, **kw):          # mirrored head-relative path
    return P(off(d, mx=True), **kw)


def he(x, y, rx, ry=None, **kw):
    return E(HC[0] + x, HC[1] + y, rx, ry, **kw)


# ---------------------------------------------------------------- defaults
SWITCHES = {
    'eyes': ['happy', 'open', 'sleep', 'squint', 'wink', 'wide'],
    'mouth': ['smile', 'grin', 'o', 'wobble', 'kiss', 'flat', 'small'],
    'brows': ['norm', 'worry', 'up'],
}
REST = {'R': (18, 8, 0), 'L': (18, 8, 0)}


def defaults():
    d = {
        'root.p': (0, 0), 'root.s': (100, 100), 'shadow.s': (100, 100), 'shadow.o': 100,
        'body.r': 0, 'body.p': (0, 0), 'head.r': 0, 'head.p': (0, 0), 'hair.s': (100, 100),
        'face.p': (0, 0), 'eyes.p': (0, 0), 'eyes.s': (100, 100), 'brows.p': (0, 0), 'cheeks.o': 100,
        'glint.p': (-60, 0), 'glint.o': 0,
    }
    for side in 'RL':
        u, f, h = arm_raw(side, *REST[side])
        d[side + '.u'], d[side + '.f'], d[side + '.h'] = u, f, h
    for name, vs in SWITCHES.items():
        for v in vs:
            d['%s=%s' % (name, v)] = 100 if v == vs[0] else 0
    return d


def new_anim(name, frames):
    a = Anim(name, frames, defaults())
    a.switches = SWITCHES
    return a


# ---------------------------------------------------------------- arms
def arm_raw(side, out, bend, hand=0):
    """outward angle of upper arm (0 = hanging, 90 = horizontal out, 180 = up),
    bend of forearm (same sense), hand rotation (same sense)."""
    s = SIGN[side]
    return s * out, s * bend, s * hand


def norm(a):
    while a > 180:
        a -= 360
    while a < -180:
        a += 360
    return a


def dir_angle(dx, dy):
    """rotation that turns the down vector (0,1) into (dx,dy)."""
    return math.degrees(math.atan2(-dx, dy))


def ik(side, target, elbow='out', hand_world=None, hand_len=10):
    """Solve the arm so the HAND CENTRE lands on target. hand_world: world rotation of hand
    (0 = fingers pointing down). Returns raw (u, f, h)."""
    sx, sy = SH[side]
    tx, ty = target
    if hand_world is not None:
        a = math.radians(hand_world)
        wx, wy = tx + math.sin(a) * hand_len, ty - math.cos(a) * hand_len
    else:
        # hand continues the forearm: treat as a longer forearm
        wx, wy = tx, ty
    l2 = L2 if hand_world is not None else L2 + hand_len
    dx, dy = wx - sx, wy - sy
    d = math.hypot(dx, dy)
    d = max(abs(L1 - l2) + 0.5, min(L1 + l2 - 0.01, d))
    base = dir_angle(dx, dy)
    alpha = math.degrees(math.acos(max(-1, min(1, (L1 * L1 + d * d - l2 * l2) / (2 * L1 * d)))))
    best = None
    for sgn in (1, -1):
        u = base + sgn * alpha
        ex = sx - math.sin(math.radians(u)) * L1
        ey = sy + math.cos(math.radians(u)) * L1
        score = {'out': abs(ex - 256), 'in': -abs(ex - 256), 'down': ey, 'up': -ey}[elbow]
        if best is None or score > best[0]:
            best = (score, u, ex, ey)
    _, u, ex, ey = best
    # actual wrist position (d may have been clamped)
    fw = dir_angle(wx - ex, wy - ey)
    f = norm(fw - u)
    h = 0 if hand_world is None else norm(hand_world - fw)
    return round(u, 2), round(f, 2), round(h, 2)


def key_arm(a, t, side, uf_h, ease='ease'):
    u, f, h = uf_h
    a.keyc(t, side + '.u', u, ease)
    a.keyc(t, side + '.f', f, ease)
    a.keyc(t, side + '.h', h, ease)


def key_rest(a, t, side, ease='ease'):
    key_arm(a, t, side, arm_raw(side, *REST[side]), ease)


def hand_kind(side, kind, Wx, Wy):
    s = SIGN[side]
    sk = dict(fill=C['skin'])
    cx, cy = Wx, Wy + 10
    if kind == 'mitten':
        return [E(cx + s * 9, cy - 4, 5.5, 6.5, **sk), E(cx, cy, 12.5, **sk)]
    if kind == 'thumb':
        return [E(cx, cy - 1, 12, **sk), P('M %g %g L %g %g' % (cx - s * 2, cy + 6, cx - s * 2, cy + 22), stroke=C['skin'], sw=9.5),
                P('M %g %g L %g %g' % (cx - 8, cy - 3, cx + 8, cy - 3), stroke=C['skin2'], sw=2.2)]
    if kind == 'point':
        return [E(cx, cy - 1, 11.5, **sk), P('M %g %g L %g %g' % (cx, cy + 6, cx, cy + 24), stroke=C['skin'], sw=8)]
    if kind == 'pinch':
        return [E(cx, cy + 2, 10.5, 13.5, **sk)]
    if kind == 'grip':       # fist seen from the side (holding a handle across)
        return [E(cx, cy, 12.5, **sk), P('M %g %g Q %g %g %g %g' % (cx - 7, cy + 3, cx, cy + 8, cx + 7, cy + 3), stroke=C['skin2'], sw=2.2)]
    raise ValueError(kind)


def arm(side, kind='mitten', back=(), front=()):
    sx, sy = SH[side]
    ex, ey = sx, sy + L1
    wx, wy = sx, sy + L1 + L2
    if isinstance(kind, (list, tuple)):
        hk = [N('%s_%s' % (side, k), hand_kind(side, k, wx, wy), o='%sk=%s' % (side, k)) for k in kind]
    else:
        hk = hand_kind(side, kind, wx, wy)
    hand = N(side + '_hand', list(back) + hk + list(front), pivot=(wx, wy), r=side + '.h')
    fore = N(side + '_fore', [
        P('M %g %g L %g %g' % (ex, ey, wx, wy - 12), stroke=C['plum_arm'], sw=21),
        P('M %g %g L %g %g' % (wx, wy - 14, wx, wy - 1), stroke=C['plum_arm'], sw=21, cap='butt'),
        P('M %g %g L %g %g' % (wx, wy - 8, wx, wy + 1), stroke=C['cream'], sw=22, cap='butt'),
        hand], pivot=(ex, ey), r=side + '.f')
    up = N(side + '_arm', [P('M %g %g L %g %g' % (sx, sy, ex, ey), stroke=C['plum_arm'], sw=22), fore],
           pivot=(sx, sy), r=side + '.u')
    return up


# ---------------------------------------------------------------- props in hand-local coords
def spoon(side, length=56):
    """Wooden spoon running along the forearm axis, bowl beyond the hand."""
    wx, wy = SH[side][0], SH[side][1] + L1 + L2
    return [P('M %g %g L %g %g' % (wx, wy - 4, wx, wy + length), stroke=C['wood'], sw=6.5),
            E(wx, wy + length + 9, 9.5, 13, fill=C['wood']),
            E(wx, wy + length + 8, 6, 8.5, fill=C['wood_dark'])]


def hand_center(side):
    return SH[side][0], SH[side][1] + L1 + L2 + 10


# ---------------------------------------------------------------- body
def legs():
    return N('legs', [
        R(232, 440, 16, 34, 7, fill=C['stocking']), R(264, 440, 16, 34, 7, fill=C['stocking']),
        R(219, 464, 34, 16, 8, fill=C['shoe']), R(259, 464, 34, 16, 8, fill=C['shoe']),
    ], pivot=FEET)


def torso_parts():
    return [
        R(246, 222, 20, 32, 6, fill=C['skin2']),                       # neck
        P('M 205 382 L 307 382 L 321 437 C 322 444 317 449 310 449 L 202 449 C 195 449 190 444 191 437 Z', fill=C['plum_dark']),
        P('M 230 244 C 212 246 203 256 202 272 L 197 368 C 196 378 204 388 214 388 L 298 388 C 308 388 316 378 315 368 '
          'L 310 272 C 309 256 300 246 282 244 Z', fill=C['plum']),
        P('M 239 282 L 246 250 M 273 282 L 266 250', stroke=C['apron'], sw=6),
        P('M 256 247 C 247 243 235 243 231 250 C 229 259 245 262 256 256 Z', fill=C['cream']),
        P('M 256 247 C 265 243 277 243 281 250 C 283 259 267 262 256 256 Z', fill=C['cream']),
        R(230, 276, 52, 58, 10, fill=C['apron']),
        R(199, 330, 114, 12, 6, fill=C['apron_dark']),
        P('M 215 341 L 297 341 L 307 432 C 308 439 303 444 296 444 L 216 444 C 209 444 204 439 205 432 Z', fill=C['apron']),
        R(236, 380, 40, 26, 7, fill=C['pocket']),
        P('M 241 387 L 271 387', stroke=C['apron'], sw=2.5),
    ]


# ---------------------------------------------------------------- head
def hair_back():
    blobs = [(-72, 16, 33), (72, 16, 33), (-84, -20, 36), (84, -20, 36), (-68, -60, 40), (68, -60, 40),
             (-32, -88, 42), (32, -88, 42), (0, -84, 44)]
    shapes = [he(x, y, r, fill=C['hair']) for x, y, r in blobs]
    curls = ['M -100 -26 Q -92 -38 -80 -31', 'M -96 12 Q -86 2 -76 11', 'M -84 -72 Q -74 -84 -62 -77',
             'M -40 -114 Q -28 -122 -16 -115', 'M -6 -118 Q 6 -126 18 -118']
    for c in curls:
        shapes.append(hp(c, stroke=C['curl'], sw=4.5))
    for c in curls[:3]:
        shapes.append(hpm(c, stroke=C['curl'], sw=4.5))
    shapes.append(hpm(curls[3], stroke=C['curl'], sw=4.5))
    return N('hair_back', shapes, pivot=(256, 200), s='hair.s')


def hair_front():
    blobs = [(-46, -62, 28), (-15, -70, 30), (16, -70, 30), (47, -62, 28), (-70, -40, 22), (70, -40, 22)]
    shapes = [he(x, y, r, fill=C['hair_front']) for x, y, r in blobs]
    for c in ['M -58 -54 Q -48 -64 -36 -58', 'M -26 -66 Q -14 -76 -2 -68', 'M 8 -68 Q 20 -77 32 -68', 'M 40 -58 Q 51 -66 62 -56']:
        shapes.append(hp(c, stroke=C['curl'], sw=4))
    return N('hair_front', shapes, pivot=(256, 200), s='hair.s')


def eyes():
    k = dict(stroke=C['ink'], sw=5.2)
    v = {}
    v['happy'] = [hp('M -41 14 Q -31 3 -21 14', **k), hpm('M -41 14 Q -31 3 -21 14', **k)]
    v['sleep'] = [hp('M -41 10 Q -31 18 -21 10', **k), hpm('M -41 10 Q -31 18 -21 10', **k)]
    dot = lambda x: [he(x, 10, 5.5, 7, fill=C['ink']), he(x - 1.8, 7, 1.9, fill=C['white'])]
    v['open'] = dot(-31) + dot(31)
    v['wide'] = [he(-31, 10, 7, 8.5, fill=C['ink']), he(-33, 6.5, 2.4, fill=C['white']),
                 he(31, 10, 7, 8.5, fill=C['ink']), he(29, 6.5, 2.4, fill=C['white'])]
    v['squint'] = [hp('M -39 3 L -25 10 L -39 17', **k), hpm('M -39 3 L -25 10 L -39 17', **k)]
    v['wink'] = dot(-31) + [hpm('M -41 14 Q -31 3 -21 14', **k)]
    kids = [N('eyes_' + n, v[n], o='eyes=' + n) for n in SWITCHES['eyes']]
    return N('eyes', kids, pivot=(256, 178), p='eyes.p', s='eyes.s')


def brows():
    k = dict(stroke=C['brow'], sw=4.5)
    v = {
        'norm': [hp('M -43 -20 Q -32 -27 -20 -21', **k), hpm('M -43 -20 Q -32 -27 -20 -21', **k)],
        'worry': [hp('M -43 -18 Q -32 -19 -21 -28', **k), hpm('M -43 -18 Q -32 -19 -21 -28', **k)],
        'up': [hp('M -43 -27 Q -32 -35 -20 -28', **k), hpm('M -43 -27 Q -32 -35 -20 -28', **k)],
    }
    return N('brows', [N('brows_' + n, v[n], o='brows=' + n) for n in SWITCHES['brows']], pivot=(256, 148), p='brows.p')


def mouth():
    k = dict(stroke=C['mouth'], sw=5)
    v = {
        'smile': [hp('M -15 42 Q 0 55 15 42', **k)],
        'grin': [hp('M -18 39 Q 0 42 18 39 Q 16 61 0 61 Q -16 61 -18 39 Z', fill=C['mouth_in']),
                 he(0, 54, 8.5, 5, fill=C['tongue'])],
        'o': [he(0, 47, 7, 8.5, fill=C['mouth_in'])],
        'wobble': [hp('M -15 48 Q -8 42 0 47 Q 8 52 15 46', **k)],
        'kiss': [hp('M 4 38 Q -6 40 0 45 Q -6 50 4 52', stroke=C['mouth'], sw=4.5)],
        'flat': [hp('M -11 47 L 11 46', **k)],
        'small': [he(0, 48, 4.5, 5.5, fill=C['mouth_in'])],
    }
    return N('mouth', [N('mouth_' + n, v[n], o='mouth=' + n) for n in SWITCHES['mouth']], pivot=(256, 214))


def glasses():
    k = dict(stroke=C['glasses'], sw=5.5)
    return N('glasses', [
        he(-31, 8, 23, fill=C['white'], op=22), he(31, 8, 23, fill=C['white'], op=22),
        hp('M -54 5 L -71 1', **k), hpm('M -54 5 L -71 1', **k),
        he(-31, 8, 23, **k), he(31, 8, 23, **k),
        hp('M -9 4 Q 0 -3 9 4', **k),
    ])


def glint():
    # a white streak travelling across both lenses (used by "read")
    g = [hp('M -40 18 L -26 -4', stroke=C['white'], sw=4.5), hp('M 22 18 L 36 -4', stroke=C['white'], sw=4.5)]
    return N('glint', g, pivot=HC, p='glint.p', o='glint.o')


def head(extras_back=(), extras_front=()):
    face_feats = N('face', [
        N('cheeks', [he(-47, 30, 13, 8.5, fill=C['cheek'], op=55), he(47, 30, 13, 8.5, fill=C['cheek'], op=55)],
          o='cheeks.o'),
        hp('M -2 20 Q 7 26 -1 32', stroke=C['nose'], sw=4),
        mouth(), eyes(), glasses(), glint(), brows(),
    ], pivot=HC, p='face.p')
    parts = list(extras_back) + [
        hair_back(),
        he(-72, 16, 11, 15, fill=C['skin']), he(72, 16, 11, 15, fill=C['skin']),
        hp('M -74 10 Q -68 16 -73 23', stroke=C['skin2'], sw=3), hpm('M -74 10 Q -68 16 -73 23', stroke=C['skin2'], sw=3),
        he(0, 0, 73, 75, fill=C['skin']),
        face_feats,
        hair_front(),
    ] + list(extras_front)
    return N('head', parts, pivot=NECK, p='head.p', r='head.r')


# ---------------------------------------------------------------- assembly
PIV = {'root': FEET, 'body': HIPS}


def root(kids):
    return N('root', kids, pivot=FEET, p='root.p', s='root.s')


def body(kids):
    return N('body', kids, pivot=HIPS, p='body.p', r='body.r')


def shadow():
    return N('shadow', [E(256, 481, 76, 9, fill=C['shadow'], op=13)], pivot=(256, 481), s='shadow.s', o='shadow.o')


def mama(R_kind='mitten', L_kind='mitten', R_back=(), R_front=(), L_back=(), L_front=(),
         mid=(), head_back=(), head_front=(), split=None, behind=(), legs_on=True, front=(), back=()):
    """Return a scene list (back -> front).
    mid: things between torso/head and the arms (e.g. a card held in front of the chest).
    split: list of layers to insert between body and arms, e.g. a pot rim: arms then drawn in a second body chain.
    """
    armR = arm('R', R_kind, R_back, R_front)
    armL = arm('L', L_kind, L_back, L_front)
    torso = torso_parts()
    hd = head(head_back, head_front)
    scene = list(back) + [shadow()]
    inner_back = list(behind)
    if legs_on:
        inner_back.append(legs())
    if split is None:
        scene.append(root(inner_back + [body(torso + [hd] + list(mid) + [armR, armL])]))
    else:
        scene.append(root(inner_back + [body(torso + [hd] + list(mid))]))
        scene += list(split)
        scene.append(root([body([armR, armL])]))
    return scene + list(front)
