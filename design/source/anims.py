"""Choreography for every Mama pose."""
import math
from rig import E, R, P, N
from mama import *

ANIMS = {}


def anim(fn):
    ANIMS[fn.__name__.replace('_', '-')] = fn
    return fn


# ---------------------------------------------------------------- helpers
def osc(a, ch, base, amp, period, phase=0, ease='sine'):
    """Sine-like oscillation keyed at extremes. base/amp may be tuples. Loops over a.op."""
    op = a.op
    tup = isinstance(base, (tuple, list))

    def f(t):
        c = math.cos(2 * math.pi * (t - phase) / period)
        return tuple(b + m * c for b, m in zip(base, amp)) if tup else base + amp * c

    times = sorted(set([0, op] + [phase + k * period / 2 for k in range(-40, 40) if 0 < phase + k * period / 2 < op]))
    ext = lambda t: abs(((t - phase) / (period / 2)) - round((t - phase) / (period / 2))) < 1e-6
    for i, t in enumerate(times):
        if i == len(times) - 1:
            e = 'linear'
        else:
            n = times[i + 1]
            e = ease if (ext(t) and ext(n)) else ('out' if ext(n) else ('in' if ext(t) else 'linear'))
        v = f(t)
        a.keyc(round(t, 3), ch, tuple(round(x, 3) for x in v) if tup else round(v, 3), e)


def sample(a, ch, fn, t0, t1, step, ease='linear'):
    t = t0
    while t <= t1 + 1e-9:
        v = fn(t)
        a.keyc(round(t, 3), ch, v, ease)
        t += step


def cyc(a, prefix, period, phase, rise=70, drift=0, step=4, smin=70, smax=125, omax=80):
    """Steam / floating particle cycle on channels prefix.p / .o / .s"""
    def frac(t):
        return ((t - phase) % period) / period
    sample(a, prefix + '.p', lambda t: (round(drift * math.sin(frac(t) * math.pi * 2), 2), round(-rise * frac(t), 2)), 0, a.op, step)
    sample(a, prefix + '.o', lambda t: round(omax * (min(1, frac(t) / 0.25) if frac(t) < 0.25 else max(0, 1 - (frac(t) - 0.25) / 0.55)), 1), 0, a.op, step)
    sample(a, prefix + '.s', lambda t: (round(smin + (smax - smin) * frac(t), 1),) * 2, 0, a.op, step)


def puff(name, x, y, kids):
    return N(name, kids, pivot=(x, y), p=name + '.p', o=name + '.o', s=name + '.s')


def steam_shape(x, y, h=44, sw=6, color=None):
    return P('M %g %g Q %g %g %g %g Q %g %g %g %g' % (x, y, x - 9, y - h * 0.25, x, y - h * 0.5, x + 9, y - h * 0.75, x, y - h),
             stroke=color or C['white'], sw=sw)


def heart(cx, cy, s=1.0, color=None):
    d = ('M {0} {1} C {2} {3} {4} {5} {6} {7} C {8} {9} {10} {11} {0} {12} '
         'C {13} {11} {14} {9} {15} {7} C {16} {5} {17} {3} {0} {1} Z')
    k = lambda v: round(v, 2)
    pts = [k(cx), k(cy - 6 * s), k(cx - 4 * s), k(cy - 14 * s), k(cx - 16 * s), k(cy - 14 * s), k(cx - 16 * s), k(cy - 4 * s),
           k(cx - 16 * s), k(cy + 6 * s), k(cx - 6 * s), k(cy + 12 * s), k(cy + 18 * s),
           k(cx + 6 * s), k(cx + 16 * s), k(cx + 16 * s), k(cx + 16 * s), k(cx + 4 * s)]
    return P(d.format(*pts), fill=color or C['heart'])


def sparkle(cx, cy, r=12, color=None):
    q = r * 0.22
    d = 'M %g %g Q %g %g %g %g Q %g %g %g %g Q %g %g %g %g Q %g %g %g %g Z' % (
        cx, cy - r, cx + q, cy - q, cx + r, cy, cx + q, cy + q, cx, cy + r, cx - q, cy + q, cx - r, cy, cx - q, cy - q, cx, cy - r)
    return P(d, fill=color or C['spark'])


def pop(a, name, t_in, t_out=None, s_peak=115, dur=8):
    """scale-in pop for a puff-style node."""
    a.keyc(0, name + '.s', (0, 0), 'hold')
    a.keyc(t_in, name + '.s', (0, 0), 'back')
    a.keyc(t_in + dur, name + '.s', (100, 100), 'ease')
    a.keyc(0, name + '.o', 0, 'hold')
    a.keyc(t_in, name + '.o', 100, 'hold')
    if t_out is not None:
        a.keyc(t_out, name + '.s', (100, 100), 'in')
        a.keyc(t_out + 6, name + '.s', (0, 0), 'hold')
        a.keyc(t_out + 6, name + '.o', 0, 'hold')


def blink_none(a):
    pass


def squash(a, t, sx, sy, ease='ease'):
    a.keyc(t, 'root.s', (sx, sy), ease)


# ---------------------------------------------------------------- idle
@anim
def idle():
    a = new_anim('idle', 96)
    osc(a, 'body.r', 0, 1.6, 96, 0)
    osc(a, 'head.r', 0, 2.4, 96, 12)
    osc(a, 'root.s', (100, 100), (-0.6, 0.9), 48, 0)
    osc(a, 'hair.s', (100, 100), (0.8, -1.2), 48, 8)
    osc(a, 'R.u', REST['R'][0], 3, 96, 6)
    osc(a, 'L.u', -REST['L'][0], 3, 96, 6)
    osc(a, 'face.p', (0, 0), (2.5, 0), 96, 12)
    return a, mama()


# ---------------------------------------------------------------- wave (login success)
@anim
def wave():
    a = new_anim('wave', 84)
    rest_R = arm_raw('R', *REST['R'])
    # anticipation + pop
    a.key(0, 'ease', root__s=(100, 100), hair__s=(100, 100), head__r=0, body__r=0)
    a.key(5, 'back', root__s=(105, 94), hair__s=(103, 96))
    a.key(12, 'ease', root__s=(97, 104), hair__s=(97, 105))
    a.key(18, 'ease', root__s=(100, 100), hair__s=(100, 100))
    key_arm(a, 0, 'R', rest_R)
    key_arm(a, 5, 'R', rest_R, 'back')
    up = lambda bend, hand: arm_raw('R', 128, bend, hand)
    key_arm(a, 14, 'R', up(40, 0), 'sine')
    seq = [(22, 12, -14), (30, 62, 14), (38, 12, -14), (46, 62, 14), (54, 12, -14), (62, 40, 0)]
    for t, b, h in seq:
        key_arm(a, t, 'R', up(b, h), 'sine')
    key_arm(a, 74, 'R', rest_R, 'ease')
    key_arm(a, 84, 'R', rest_R)
    a.key(0, 'ease', head__r=0, body__r=0)
    a.key(14, 'sine', head__r=-7, body__r=-2.5)
    a.key(62, 'ease', head__r=-7, body__r=-2.5)
    a.key(76, 'ease', head__r=0, body__r=0)
    for t in (18, 34, 50):
        a.keyc(t, 'root.p', (0, 0), 'out')
        a.keyc(t + 8, 'root.p', (0, -7), 'in')
    a.keyc(0, 'root.p', (0, 0))
    a.keyc(66, 'root.p', (0, 0))
    a.keyc(84, 'root.p', (0, 0))
    key_arm(a, 0, 'L', arm_raw('L', 18, 8, 0))
    key_arm(a, 14, 'L', arm_raw('L', 30, 14, 0), 'sine')
    key_arm(a, 62, 'L', arm_raw('L', 30, 14, 0))
    key_arm(a, 76, 'L', arm_raw('L', 18, 8, 0))
    a.switch(0, 'mouth', 'smile')
    a.switch(8, 'mouth', 'grin')
    a.switch(68, 'mouth', 'smile')
    a.key(0, 'ease', cheeks__o=100, brows__p=(0, 0))
    a.key(10, 'ease', brows__p=(0, -4))
    a.key(66, 'ease', brows__p=(0, -4))
    a.key(76, 'ease', brows__p=(0, 0))
    return a, mama()


# ---------------------------------------------------------------- the pot (stir / loading)
POT = dict(cx=256, cy=350, rx=86, ry=19)


def pot_layers(with_steam=True):
    cx, cy, rx, ry = POT['cx'], POT['cy'], POT['rx'], POT['ry']
    back = N('pot_back', [
        E(cx - rx - 8, cy + 14, 14, 9, stroke=C['teal_dark'], sw=7), E(cx + rx + 8, cy + 14, 14, 9, stroke=C['teal_dark'], sw=7),
        E(cx, cy, rx, ry, fill=C['teal_light']),
        E(cx, cy + 1, rx - 8, ry - 5, fill=C['teal_dark']),
        E(cx, cy + 4, rx - 12, ry - 8, fill=C['soup']),
        E(cx + 30, cy + 5, 7, 2.6, fill=C['soup_dark']), E(cx - 36, cy + 6, 5, 2, fill=C['soup_dark']),
        puff('b1', cx + 26, cy + 4, [E(cx + 26, cy + 4, 5, 3.5, fill=C['soup_dark']), E(cx + 24.5, cy + 2.5, 1.6, fill=C['white'], op=70)]),
        puff('b2', cx - 30, cy + 6, [E(cx - 30, cy + 6, 4, 2.8, fill=C['soup_dark']), E(cx - 31, cy + 5, 1.3, fill=C['white'], op=70)]),
    ])
    k = 4 / 3 * ry
    front = N('pot_front', [
        P('M {a} {cy} C {a} {k} {b} {k} {b} {cy} L {b2} 452 C {b2} 466 {b3} 474 {b4} 474 L {a4} 474 C {a3} 474 {a2} 466 {a2} 452 Z'.format(
            a=cx - rx, b=cx + rx, cy=cy, k=cy + k, a2=cx - rx + 8, b2=cx + rx - 8, a3=cx - rx + 16, b3=cx + rx - 16,
            a4=cx - rx + 30, b4=cx + rx - 30), fill=C['teal']),
        P('M {a} {y} C {a} {k} {b} {k} {b} {y}'.format(a=cx - rx + 3, b=cx + rx - 3, y=cy + 52, k=cy + 52 + k), stroke=C['cream'], sw=7),
        P('M {a} {cy} C {a} {k} {b} {k} {b} {cy}'.format(a=cx - rx, b=cx + rx, cy=cy, k=cy + k), stroke=C['teal_light'], sw=8),
        P('M %g %g L %g %g' % (cx - rx + 20, cy + 34, cx - rx + 26, cy + 96), stroke=C['white'], sw=7, op=28),
    ])
    shadow_ = E(256, 478, 110, 10, fill=C['shadow'], op=13)
    steam = []
    if with_steam:
        steam = [puff('st1', 206, 336, [steam_shape(206, 336)]), puff('st2', 268, 330, [steam_shape(268, 330, 50)]),
                 puff('st3', 318, 338, [steam_shape(318, 338, 40)])]
    return shadow_, back, front, steam


@anim
def stir():
    a = new_anim('stir', 48)
    shadow_, back, front, steam = pot_layers()
    for i in range(13):
        t = i * 4
        ph = 2 * math.pi * t / 48
        tx, ty = 236 + 20 * math.cos(ph), 318 + 7 * math.sin(ph)
        key_arm(a, t, 'R', ik('R', (tx, ty), 'out', hand_world=-12 + 8 * math.sin(ph)), 'linear')
    key_arm(a, 0, 'L', ik('L', (318, 332), 'out', hand_world=-60))
    osc(a, 'body.r', 0, 1.6, 48, 0)
    osc(a, 'head.r', 3, 2.5, 48, 6)
    osc(a, 'root.s', (100, 100), (0.6, -0.8), 24, 0)
    osc(a, 'hair.s', (100, 100), (-0.8, 1.2), 24, 4)
    a.key(0, face__p=(0, 3))
    a.switch(0, 'mouth', 'smile')
    cyc(a, 'st1', 48, 0, rise=56, drift=4)
    cyc(a, 'st2', 48, 16, rise=64, drift=-5)
    cyc(a, 'st3', 48, 32, rise=52, drift=4)
    for name, ph in (('b1', 0), ('b2', 14)):
        sample(a, name + '.s', lambda t, ph=ph: (round(100 * min(1, ((t - ph) % 24) / 14), 1),) * 2 if ((t - ph) % 24) < 18 else (0, 0), 0, 48, 2)
        sample(a, name + '.o', lambda t, ph=ph: 100 if ((t - ph) % 24) < 18 else 0, 0, 48, 2)
        a.keyc(0, name + '.p', (0, 0))
    scene = [shadow_] + mama(R_kind='grip', R_back=spoon('R', 54), split=[back], front=[front] + steam, legs_on=False)
    # drop Mama's own shadow (the pot casts one)
    scene = [s for s in scene if getattr(s, 'name', '') != 'shadow']
    return a, scene


# ---------------------------------------------------------------- shared bits
def on_hip(a, t, side, ease='ease'):
    tgt = (198, 334) if side == 'R' else (314, 334)
    key_arm(a, t, side, ik(side, tgt, 'out', hand_world=(50 if side == 'R' else -50)), ease)


def rot(p, deg):
    r = math.radians(deg)
    return (p[0] * math.cos(r) - p[1] * math.sin(r), p[0] * math.sin(r) + p[1] * math.cos(r))


def follow(a, prop, offsets, t0, t1, step=2, elbows=('out', 'out'), worlds=(None, None)):
    """Key both arms (linear, dense) so the hands track a held prop's channels."""
    cx, cy = prop['pivot']
    t = t0
    while t <= t1 + 1e-9:
        dx, dy = a.at(prop['p'], t)
        r = a.at(prop['r'], t) if prop.get('r') else 0
        for i, side in enumerate('RL'):
            if offsets[i] is None:
                continue
            ox, oy = rot(offsets[i], r)
            w = worlds[i]
            key_arm(a, t, side, ik(side, (cx + dx + ox, cy + dy + oy), elbows[i],
                                   hand_world=None if w is None else w + r), 'linear')
        t += step


# ---------------------------------------------------------------- read (AI reading a recipe photo)
def recipe_card(cx=256, cy=312, w=94, h=68):
    x, y = cx - w / 2, cy - h / 2
    return N('card', [
        R(x, y, w, h, 9, fill=C['card'], stroke=C['card_line'], sw=3),
        E(x + w - 20, y + 19, 10, fill=C['soup']), E(x + w - 22, y + 17, 4, fill=C['apron'], op=60),
        P('M %g %g L %g %g' % (x + 12, y + 15, x + 48, y + 15), stroke=C['apron'], sw=5),
        P('M %g %g L %g %g M %g %g L %g %g M %g %g L %g %g' % (
            x + 12, y + 31, x + 56, y + 31, x + 12, y + 43, x + w - 14, y + 43, x + 12, y + 55, x + w - 30, y + 55),
          stroke=C['card_line'], sw=4),
    ], pivot=(cx, cy), p='card.p', r='card.r')


@anim
def read():
    a = new_anim('read', 72)
    key_arm(a, 0, 'R', ik('R', (212, 324), 'out', hand_world=-35))
    key_arm(a, 0, 'L', ik('L', (300, 324), 'out', hand_world=35))
    a.switch(0, 'eyes', 'open')
    a.switch(0, 'mouth', 'small')
    a.switch(0, 'brows', 'up')
    a.key(0, face__p=(0, 4), head__r=2)
    lines = [(0, -1), (18, 2), (36, 5)]
    for t0, y in lines:
        a.keyc(t0, 'eyes.p', (-4, y), 'linear')
        a.keyc(t0 + 15, 'eyes.p', (4, y), 'snap')
        a.keyc(t0 + 15, 'head.r', 3.5, 'ease')
        a.keyc(t0 + 18 if t0 + 18 < 54 else 54, 'head.r', 1.5, 'ease')
        a.switch(t0, 'mouth', 'small')
        a.switch(t0 + 8, 'mouth', 'flat')
    a.keyc(0, 'head.r', 1.5, 'ease')
    a.keyc(54, 'eyes.p', (0, 0), 'ease')
    a.switch(54, 'eyes', 'happy')
    a.switch(54, 'mouth', 'smile')
    a.switch(54, 'brows', 'norm')
    a.keyc(54, 'face.p', (0, 4), 'back')
    a.keyc(60, 'face.p', (0, 0), 'ease')
    a.keyc(70, 'face.p', (0, 4), 'ease')
    a.keyc(58, 'head.r', -3, 'ease')
    a.keyc(66, 'head.r', 1.5, 'ease')
    a.keyc(72, 'head.r', 1.5)
    a.keyc(72, 'eyes.p', (-4, -1))
    # glasses glint
    a.keyc(0, 'glint.o', 0, 'hold')
    a.keyc(55, 'glint.o', 100, 'hold')
    a.keyc(64, 'glint.o', 0, 'hold')
    a.keyc(0, 'glint.p', (-9, 0), 'hold')
    a.keyc(55, 'glint.p', (-9, 0), 'ease')
    a.keyc(64, 'glint.p', (8, 0), 'hold')
    osc(a, 'card.p', (0, 0), (0, 1.5), 36, 0)
    osc(a, 'root.s', (100, 100), (0.5, -0.7), 36, 0)
    spark = puff('sp1', 330, 262, [sparkle(330, 262, 13)])
    pop(a, 'sp1', 55, 66)
    a.keyc(0, 'sp1.p', (0, 0))
    return a, mama(mid=[recipe_card()], front=[spark])


# ---------------------------------------------------------------- snap (photographing a recipe)
def phone(cx=256, cy=292):
    flash = N('flash', [E(cx - 9, cy - 18, 20, fill=C['white'], op=90),
                        P(' '.join('M %g %g L %g %g' % (cx - 9 + 24 * math.cos(k * math.pi / 4), cy - 18 + 24 * math.sin(k * math.pi / 4),
                                                        cx - 9 + 36 * math.cos(k * math.pi / 4), cy - 18 + 36 * math.sin(k * math.pi / 4))
                                   for k in range(8)), stroke=C['spark'], sw=5)],
              pivot=(cx - 9, cy - 18), s='flash.s', o='flash.o')
    return N('phone', [
        R(cx - 21, cy - 34, 42, 68, 9, fill=C['phone']),
        R(cx - 17, cy - 30, 18, 24, 6, fill='#3A3540'),
        E(cx - 12, cy - 24, 4.5, fill='#1C1A1E'), E(cx - 12, cy - 24, 1.8, fill='#9CB6DA'),
        E(cx - 4, cy - 13, 2.6, fill=C['spark']),
        E(cx + 9, cy + 20, 5, fill='#3A3540'),
        flash,
    ], pivot=(cx, cy), p='phone.p', r='phone.r')


@anim
def snap():
    a = new_anim('snap', 60)
    a.key(0, 'ease', phone__p=(0, 34), phone__r=-8)
    a.key(12, 'back', phone__p=(0, 0), phone__r=0)
    a.key(20, 'sine', phone__p=(-3, -1), phone__r=-2)
    a.key(27, 'snap', phone__p=(1, 0), phone__r=1)
    a.key(29, 'ease', phone__p=(0, 4), phone__r=0)
    a.key(34, 'ease', phone__p=(0, 0), phone__r=0)
    a.key(46, 'ease', phone__p=(0, 0), phone__r=0)
    a.key(60, 'ease', phone__p=(0, 34), phone__r=-8)
    follow(a, {'pivot': (256, 292), 'p': 'phone.p', 'r': 'phone.r'}, [(-24, 22), (24, 20)], 0, 60, 2,
           worlds=(-40, 40))
    a.keyc(0, 'flash.s', (0, 0), 'hold')
    a.keyc(28, 'flash.s', (20, 20), 'out')
    a.keyc(37, 'flash.s', (150, 150), 'hold')
    a.keyc(0, 'flash.o', 0, 'hold')
    a.keyc(28, 'flash.o', 100, 'in')
    a.keyc(37, 'flash.o', 0, 'hold')
    a.switch(0, 'eyes', 'open')
    a.switch(0, 'mouth', 'flat')
    a.switch(28, 'eyes', 'squint')
    a.switch(28, 'mouth', 'o')
    a.switch(34, 'eyes', 'happy')
    a.switch(34, 'mouth', 'grin')
    a.switch(52, 'mouth', 'smile')
    a.key(0, eyes__p=(0, 3), face__p=(0, 3), head__r=0, brows__p=(0, 0))
    a.key(20, 'ease', head__r=-3, brows__p=(0, 2))
    a.key(28, 'back', root__s=(100, 100), brows__p=(0, 2), head__r=-3)
    a.key(31, 'ease', root__s=(104, 95), brows__p=(0, -5), head__r=4)
    a.key(38, 'ease', root__s=(99, 102))
    a.key(44, 'ease', root__s=(100, 100), eyes__p=(0, 3), head__r=0, brows__p=(0, 0))
    sp = [puff('sp%d' % i, x, y, [sparkle(x, y, r)]) for i, (x, y, r) in enumerate([(320, 214, 12), (196, 228, 9), (334, 296, 8)], 1)]
    for i, t in enumerate((32, 35, 38), 1):
        pop(a, 'sp%d' % i, t, 50)
        a.keyc(0, 'sp%d.p' % i, (0, 0))
    return a, mama(mid=[phone()], front=sp)


# ---------------------------------------------------------------- taste (almost ready)
@anim
def taste():
    a = new_anim('taste', 84)
    a.add_switch('Rk', ['grip'])
    low = ik('R', (206, 300), 'out', hand_world=-70)
    near = ik('R', (198, 236), 'out', hand_world=-94)
    sip = ik('R', (196, 228), 'out', hand_world=-100)
    savor = ik('R', (204, 262), 'out', hand_world=-80)
    for t, pose, e in [(0, low, 'ease'), (12, near, 'ease'), (30, near, 'snap'), (35, sip, 'ease'), (42, sip, 'ease'),
                       (50, savor, 'ease'), (70, savor, 'ease'), (84, low, 'ease')]:
        key_arm(a, t, 'R', pose, e)
    lhand_low = ik('L', (290, 312), 'out', hand_world=-10)
    lhand_up = ik('L', (266, 262), 'out', hand_world=-80)
    for t, pose in [(0, lhand_low), (12, lhand_up), (42, lhand_up), (52, lhand_low), (84, lhand_low)]:
        key_arm(a, t, 'L', pose)
    a.switch(0, 'mouth', 'smile')
    a.switch(12, 'mouth', 'o')
    a.switch(30, 'mouth', 'kiss')
    a.switch(42, 'mouth', 'smile')
    a.switch(54, 'mouth', 'grin')
    a.switch(72, 'mouth', 'smile')
    a.key(0, 'ease', head__r=0, body__r=0, face__p=(0, 0), cheeks__o=100)
    a.key(12, 'ease', head__r=-3, face__p=(-2, 2), body__r=-1)
    a.key(35, 'ease', head__r=-5, body__r=-2)
    a.key(44, 'ease', head__r=-5, face__p=(-2, 2))
    a.key(50, 'back', head__r=6, face__p=(0, -2), body__r=1.5)
    a.key(58, 'sine', head__r=-4)
    a.key(66, 'sine', head__r=5)
    a.key(76, 'ease', head__r=0, face__p=(0, 0), body__r=0)
    a.key(84, 'ease', head__r=0)
    a.keyc(46, 'root.s', (100, 100), 'ease')
    a.keyc(50, 'root.s', (103, 97), 'back')
    a.keyc(56, 'root.s', (100, 100), 'ease')
    a.keyc(0, 'root.s', (100, 100))
    # breath steam off the spoon while blowing (anchored near the mouth)
    st = [puff('bs1', 238, 220, [steam_shape(238, 220, 26, 5, C['steam'])]), puff('bs2', 252, 226, [steam_shape(252, 226, 22, 5, C['steam'])])]
    for i, t in enumerate((13, 20), 1):
        n = 'bs%d' % i
        a.keyc(0, n + '.o', 0, 'hold')
        a.keyc(t, n + '.o', 0, 'out')
        a.keyc(t + 4, n + '.o', 80, 'in')
        a.keyc(t + 12, n + '.o', 0, 'hold')
        a.keyc(0, n + '.p', (0, 0), 'hold')
        a.keyc(t, n + '.p', (0, 0), 'out')
        a.keyc(t + 12, n + '.p', (-4, -26), 'hold')
        a.keyc(0, n + '.s', (100, 100))
    hs = [puff('h1', 318, 150, [heart(318, 150, 0.9)]), puff('h2', 340, 112, [heart(340, 112, 0.65, C['heart_light'])])]
    for i, t in enumerate((52, 58), 1):
        n = 'h%d' % i
        pop(a, n, t, 74)
        a.keyc(0, n + '.p', (0, 0), 'hold')
        a.keyc(t, n + '.p', (0, 0), 'linear')
        a.keyc(80, n + '.p', (6, -24), 'hold')
    return a, mama(R_kind=['grip'], R_back=spoon('R', 50), front=st + hs)


# ---------------------------------------------------------------- thumbs (saved!)
@anim
def thumbs():
    a = new_anim('thumbs', 66)
    a.add_switch('Rk', ['mitten', 'thumb'])
    a.switch(0, 'Rk', 'mitten')
    a.switch(8, 'Rk', 'thumb')
    a.switch(58, 'Rk', 'mitten')
    rest = arm_raw('R', *REST['R'])
    up = ik('R', (150, 250), 'out', hand_world=172)
    up2 = ik('R', (145, 243), 'out', hand_world=164)
    key_arm(a, 0, 'R', rest)
    key_arm(a, 5, 'R', arm_raw('R', 10, 4, 0), 'back')
    key_arm(a, 14, 'R', up, 'sine')
    for t in (24, 40):
        key_arm(a, t, 'R', up2, 'sine')
        key_arm(a, t + 8, 'R', up, 'sine')
    key_arm(a, 52, 'R', up, 'ease')
    key_arm(a, 64, 'R', rest)
    key_arm(a, 66, 'R', rest)
    key_rest(a, 0, 'L')
    on_hip(a, 12, 'L')
    on_hip(a, 52, 'L')
    key_rest(a, 64, 'L')
    a.key(0, 'ease', root__s=(100, 100), hair__s=(100, 100), head__r=0, body__r=0, root__p=(0, 0))
    a.key(5, 'back', root__s=(106, 93), hair__s=(104, 95))
    a.key(13, 'ease', root__s=(96, 105), hair__s=(97, 105), root__p=(0, -10), head__r=-6, body__r=-2)
    a.key(20, 'ease', root__s=(100, 100), hair__s=(102, 98), root__p=(0, 0))
    a.key(26, 'ease', hair__s=(100, 100))
    a.key(52, 'ease', head__r=-6, body__r=-2)
    a.key(62, 'ease', head__r=0, body__r=0)
    a.switch(0, 'eyes', 'happy')
    a.switch(13, 'eyes', 'wink')
    a.switch(56, 'eyes', 'happy')
    a.switch(0, 'mouth', 'smile')
    a.switch(10, 'mouth', 'grin')
    a.switch(58, 'mouth', 'smile')
    sp = puff('sp1', 122, 204, [sparkle(122, 204, 15)])
    sp2 = puff('sp2', 158, 198, [sparkle(158, 198, 9)])
    pop(a, 'sp1', 16, 50)
    pop(a, 'sp2', 20, 46)
    osc(a, 'sp1.p', (0, 0), (0, 2), 16, 0)
    a.keyc(0, 'sp2.p', (0, 0))
    return a, mama(R_kind=['mitten', 'thumb'], front=[sp, sp2])


# ---------------------------------------------------------------- chef's kiss (delicious)
@anim
def chefs_kiss():
    a = new_anim('chefs-kiss', 78)
    a.add_switch('Rk', ['mitten', 'pinch'])
    rest = arm_raw('R', *REST['R'])
    lips = ik('R', (244, 216), 'in', hand_world=-150)
    flick = ik('R', (170, 196), 'out', hand_world=150)
    key_arm(a, 0, 'R', rest)
    key_arm(a, 12, 'R', lips, 'ease')
    key_arm(a, 20, 'R', lips, 'snap')
    key_arm(a, 26, 'R', flick, 'ease')
    key_arm(a, 54, 'R', flick, 'ease')
    key_arm(a, 68, 'R', rest)
    key_arm(a, 78, 'R', rest)
    a.switch(0, 'Rk', 'mitten')
    a.switch(6, 'Rk', 'pinch')
    a.switch(22, 'Rk', 'mitten')
    a.switch(0, 'mouth', 'smile')
    a.switch(10, 'mouth', 'kiss')
    a.switch(22, 'mouth', 'o')
    a.switch(28, 'mouth', 'grin')
    a.switch(66, 'mouth', 'smile')
    on_hip(a, 10, 'L')
    on_hip(a, 60, 'L')
    key_rest(a, 0, 'L')
    key_rest(a, 70, 'L')
    a.key(0, 'ease', head__r=0, body__r=0, face__p=(0, 0), root__s=(100, 100))
    a.key(14, 'ease', head__r=4, face__p=(0, 1))
    a.key(20, 'snap', head__r=4)
    a.key(27, 'back', head__r=-8, body__r=-2, face__p=(-2, -2), root__s=(97, 104))
    a.key(34, 'ease', root__s=(100, 100))
    a.key(56, 'ease', head__r=-8, body__r=-2, face__p=(-2, -2))
    a.key(70, 'ease', head__r=0, body__r=0, face__p=(0, 0))
    h = puff('h1', 214, 196, [heart(214, 196, 1.1)])
    pop(a, 'h1', 22, 56, dur=10)
    a.keyc(0, 'h1.p', (0, 0), 'hold')
    a.keyc(22, 'h1.p', (0, 0), 'out')
    a.keyc(56, 'h1.p', (-46, -98), 'hold')
    sps = []
    for i, (x, y, r, t) in enumerate([(152, 168, 12, 24), (178, 136, 8, 27), (140, 214, 9, 29)], 1):
        sps.append(puff('sp%d' % i, x, y, [sparkle(x, y, r)]))
        pop(a, 'sp%d' % i, t, 48)
        a.keyc(0, 'sp%d.p' % i, (0, 0))
    return a, mama(R_kind=['mitten', 'pinch'], front=[h] + sps)


# ---------------------------------------------------------------- celebrate (milestone)
CONF = ['apron', 'spark', 'teal', 'plum', 'heart', 'teal_light', 'apron', 'spark', 'plum_arm', 'heart_light', 'teal', 'spark']


@anim
def celebrate():
    a = new_anim('celebrate', 54)
    up = (arm_raw('R', 155, 20, 0), arm_raw('L', 155, 20, 0))
    down = (arm_raw('R', 40, 30, 0), arm_raw('L', 40, 30, 0))
    rest = (arm_raw('R', *REST['R']), arm_raw('L', *REST['L']))
    poses = [(0, rest, 'ease'), (6, down, 'back'), (14, up, 'ease'), (24, up, 'ease'), (32, down, 'ease'), (46, rest, 'ease'), (54, rest, 'ease')]
    for t, (r_, l_), e in poses:
        key_arm(a, t, 'R', r_, e)
        key_arm(a, t, 'L', l_, e)
    a.key(0, 'ease', root__p=(0, 0), root__s=(100, 100), shadow__s=(100, 100), hair__s=(100, 100))
    a.key(6, 'out', root__p=(0, 0), root__s=(107, 92), hair__s=(104, 96))
    a.key(16, 'ease', root__p=(0, -24), root__s=(97, 103), shadow__s=(72, 72), hair__s=(96, 106))
    a.key(22, 'in', root__p=(0, -27), root__s=(100, 100), hair__s=(104, 96))
    a.key(31, 'out', root__p=(0, 0), root__s=(100, 100), shadow__s=(100, 100))
    a.key(34, 'back', root__s=(108, 91), hair__s=(97, 104))
    a.key(42, 'ease', root__s=(100, 100), hair__s=(100, 100))
    a.key(54, 'ease', root__p=(0, 0))
    a.switch(0, 'mouth', 'smile')
    a.switch(6, 'mouth', 'grin')
    a.switch(44, 'mouth', 'smile')
    a.key(0, 'ease', brows__p=(0, 0))
    a.key(14, 'ease', brows__p=(0, -5))
    a.key(36, 'ease', brows__p=(0, 0))
    pieces = []
    for i in range(12):
        ang = math.radians(-160 + i * (140 / 11))
        sx, sy = 256, 74
        col = C[CONF[i]]
        if i % 3 == 0:
            shp = E(sx, sy, 5.5, fill=col)
        elif i % 3 == 1:
            shp = R(sx - 4, sy - 8, 8, 16, 2, fill=col)
        else:
            shp = R(sx - 7, sy - 3.5, 14, 7, 2, fill=col)
        n = 'cf%d' % i
        pieces.append(N(n, [shp], pivot=(sx, sy), p=n + '.p', r=n + '.rot', o=n + '.o'))
        v = 120 + (i % 4) * 22
        vx, vy = math.cos(ang) * v, math.sin(ang) * v
        t0 = 14
        def pos(t, vx=vx, vy=vy):
            k = max(0, (t - t0)) / 30
            return (round(vx * k, 1), round(vy * k + 260 * k * k, 1))
        a.keyc(0, n + '.p', (0, 0), 'hold')
        sample(a, n + '.p', pos, t0, 50, 3)
        a.keyc(0, n + '.o', 0, 'hold')
        a.keyc(t0, n + '.o', 100, 'linear')
        a.keyc(40, n + '.o', 100, 'linear')
        a.keyc(50, n + '.o', 0, 'hold')
        a.keyc(0, n + '.rot', 0, 'hold')
        a.keyc(t0, n + '.rot', 0, 'linear')
        a.keyc(50, n + '.rot', (1 if i % 2 else -1) * (300 + 40 * i), 'hold')
    # rotations of confetti must not be unwrapped: rename suffix trick
    return a, mama(front=pieces)


# ---------------------------------------------------------------- love (added to favourites)
@anim
def love():
    a = new_anim('love', 60)
    big = N('bigheart', [heart(256, 318, 2.6)], pivot=(256, 322), s='bigheart.s')
    key_arm(a, 0, 'R', ik('R', (220, 318), 'out', hand_world=-40))
    key_arm(a, 0, 'L', ik('L', (292, 318), 'out', hand_world=40))
    beats = [(0, 100), (6, 113), (12, 100), (18, 110), (26, 100), (60, 100)]
    for t, s in beats:
        a.keyc(t, 'bigheart.s', (s, s), 'back' if s > 100 else 'ease')
    osc(a, 'head.r', 0, 5, 60, 0)
    osc(a, 'body.r', 0, 1.5, 60, 0)
    osc(a, 'root.s', (100, 100), (0.6, -0.8), 30, 0)
    a.switch(0, 'mouth', 'grin')
    a.key(0, 'ease', cheeks__o=100)
    hs = []
    for i, (x, y, s, ph, dr) in enumerate([(206, 250, 0.6, 0, -5), (304, 246, 0.75, 20, 6), (256, 238, 0.5, 40, 3)], 1):
        n = 'fh%d' % i
        hs.append(puff(n, x, y, [heart(x, y, s, C['heart_light'] if i == 2 else None)]))
        cyc(a, n, 60, ph, rise=90, drift=dr, smin=60, smax=120, omax=100)
    return a, mama(mid=[big], front=hs)


# ---------------------------------------------------------------- oops (error)
def sweat(x=344, y=118):
    return N('sweat', [P('M %g %g Q %g %g %g %g Q %g %g %g %g Q %g %g %g %g Z' % (
        x, y - 14, x + 10, y, x + 8, y + 7, x, y + 14, x - 8, y + 7, x - 10, y, x, y - 14), fill=C['sweat']),
        E(x - 3, y + 3, 2.5, 3.5, fill=C['white'], op=80)], pivot=(x, y), p='sweat.p', s='sweat.s', o='sweat.o')


@anim
def oops():
    a = new_anim('oops', 66)
    rest = (arm_raw('R', *REST['R']), arm_raw('L', *REST['L']))
    shrug = (ik('R', (174, 246), 'down', hand_world=150), ik('L', (338, 246), 'down', hand_world=-150))
    jolt = (arm_raw('R', 40, 10, 0), arm_raw('L', 40, 10, 0))
    for t, (r_, l_), e in [(0, rest, 'snap'), (4, jolt, 'ease'), (14, shrug, 'back'), (46, shrug, 'ease'), (58, rest, 'ease'), (66, rest, 'ease')]:
        key_arm(a, t, 'R', r_, e)
        key_arm(a, t, 'L', l_, e)
    a.key(0, 'snap', root__s=(100, 100), root__p=(0, 0), hair__s=(100, 100), body__p=(0, 0))
    a.key(4, 'ease', root__s=(96, 106), root__p=(0, -8), hair__s=(94, 108))
    a.key(10, 'ease', root__s=(100, 100), root__p=(0, 0), hair__s=(103, 97))
    a.key(16, 'ease', body__p=(0, -5), hair__s=(100, 100))
    a.key(46, 'ease', body__p=(0, -5))
    a.key(58, 'ease', body__p=(0, 0))
    a.key(0, 'ease', head__r=0)
    for i, t in enumerate(range(16, 46, 6)):
        a.keyc(t, 'head.r', 8 if i % 2 == 0 else 3, 'sine')
    a.keyc(52, 'head.r', 0, 'ease')
    a.keyc(66, 'head.r', 0)
    a.switch(0, 'eyes', 'open')
    a.switch(3, 'eyes', 'wide')
    a.switch(14, 'eyes', 'squint')
    a.switch(54, 'eyes', 'open')
    a.switch(0, 'mouth', 'flat')
    a.switch(3, 'mouth', 'o')
    a.switch(14, 'mouth', 'wobble')
    a.switch(0, 'brows', 'norm')
    a.switch(3, 'brows', 'up')
    a.switch(14, 'brows', 'worry')
    a.switch(56, 'brows', 'norm')
    a.keyc(0, 'sweat.o', 0, 'hold')
    a.keyc(16, 'sweat.o', 100, 'linear')
    a.keyc(44, 'sweat.o', 100, 'linear')
    a.keyc(50, 'sweat.o', 0, 'hold')
    a.keyc(0, 'sweat.s', (0, 0), 'hold')
    a.keyc(16, 'sweat.s', (0, 0), 'back')
    a.keyc(24, 'sweat.s', (100, 100))
    a.keyc(0, 'sweat.p', (0, 0), 'hold')
    a.keyc(24, 'sweat.p', (0, 0), 'in')
    a.keyc(48, 'sweat.p', (2, 26), 'hold')
    return a, mama(head_front=[sweat()])


# ---------------------------------------------------------------- confused (couldn't read the photo)
def qmark(x=352, y=78):
    return N('qmark', [P('M %g %g Q %g %g %g %g Q %g %g %g %g Q %g %g %g %g L %g %g' % (
        x - 14, y - 10, x - 14, y - 30, x + 2, y - 30, x + 18, y - 30, x + 18, y - 14, x + 18, y - 2, x + 2, y + 4, x + 2, y + 14),
        stroke=C['plum'], sw=9), E(x + 2, y + 30, 6, fill=C['plum'])], pivot=(x, y + 30), s='qmark.s', r='qmark.r', o='qmark.o')


@anim
def confused():
    a = new_anim('confused', 72)
    a.add_switch('Rk', ['mitten'])
    sc1 = ik('R', (190, 188), 'out', hand_world=150)
    sc2 = ik('R', (194, 180), 'out', hand_world=162)
    key_arm(a, 0, 'R', arm_raw('R', *REST['R']))
    key_arm(a, 10, 'R', sc1, 'sine')
    for t in range(16, 56, 6):
        key_arm(a, t, 'R', sc2 if (t // 6) % 2 == 0 else sc1, 'sine')
    key_arm(a, 58, 'R', sc1, 'ease')
    key_arm(a, 68, 'R', arm_raw('R', *REST['R']))
    key_arm(a, 72, 'R', arm_raw('R', *REST['R']))
    key_rest(a, 0, 'L')
    on_hip(a, 10, 'L')
    on_hip(a, 60, 'L')
    key_rest(a, 70, 'L')
    a.key(0, 'ease', head__r=0, face__p=(0, 0), eyes__p=(0, 0), body__r=0)
    a.key(12, 'back', head__r=9, face__p=(3, -2), eyes__p=(3, -3), body__r=1.5)
    a.key(36, 'sine', head__r=7, eyes__p=(-2, -3))
    a.key(56, 'ease', head__r=9, eyes__p=(3, -3), face__p=(3, -2))
    a.key(66, 'ease', head__r=0, face__p=(0, 0), eyes__p=(0, 0), body__r=0)
    a.key(72, 'ease', head__r=0)
    a.switch(0, 'eyes', 'open')
    a.switch(0, 'mouth', 'flat')
    a.switch(14, 'mouth', 'wobble')
    a.switch(60, 'mouth', 'flat')
    a.switch(0, 'brows', 'norm')
    a.switch(10, 'brows', 'worry')
    a.switch(62, 'brows', 'norm')
    a.keyc(0, 'qmark.s', (0, 0), 'hold')
    a.keyc(12, 'qmark.s', (0, 0), 'back')
    a.keyc(22, 'qmark.s', (100, 100), 'ease')
    a.keyc(54, 'qmark.s', (100, 100), 'in')
    a.keyc(62, 'qmark.s', (0, 0), 'hold')
    a.keyc(0, 'qmark.o', 0, 'hold')
    a.keyc(12, 'qmark.o', 100, 'hold')
    a.keyc(62, 'qmark.o', 0, 'hold')
    a.keyc(0, 'qmark.r', 0, 'hold')
    for i, t in enumerate(range(12, 60, 8)):
        a.keyc(t, 'qmark.r', -10 if i % 2 == 0 else 10, 'sine')
    a.keyc(60, 'qmark.r', 0, 'hold')
    return a, mama(R_kind=['mitten'], front=[qmark()])


# ---------------------------------------------------------------- search (searching recipes)
def magnifier_lens():
    x, y = 225, 178
    return N('lens', [
        E(x, y, 27, fill='#E4EFFC'),
        N('bigeye', [E(x, y + 2, 11, 13.5, fill=C['ink']), E(x - 4, y - 4, 4, fill=C['white']), E(x + 4, y + 7, 1.8, fill=C['white'])],
          pivot=(x, y), p='bigeye.p'),
        E(x, y, 27, fill=C['white'], op=25),
        P('M %g %g Q %g %g %g %g' % (x - 16, y - 8, x - 12, y - 17, x - 3, y - 20), stroke=C['white'], sw=4),
        E(x, y, 27, stroke=C['glasses'], sw=6.5),
    ])


@anim
def search():
    a = new_anim('search', 72)
    a.add_switch('Rk', ['grip'])
    hc = (190, 226)
    lens = (225, 178)
    d = (lens[0] - hc[0], lens[1] - hc[1])
    hw = math.degrees(math.atan2(-d[0], d[1]))
    key_arm(a, 0, 'R', ik('R', hc, 'out', hand_world=hw))
    on_hip(a, 0, 'L')
    osc(a, 'body.r', 0, 4.5, 72, 0)
    osc(a, 'bigeye.p', (0, 0), (5, 0), 72, 0)
    osc(a, 'eyes.p', (0, 0), (3, 0), 72, 0)
    osc(a, 'root.s', (100, 100), (0.6, -0.8), 36, 0)
    a.switch(0, 'eyes', 'open')
    a.switch(0, 'mouth', 'flat')
    a.switch(0, 'brows', 'up')
    for t in (0, 36):
        a.switch(t + 14, 'mouth', 'small')
        a.switch(t + 26, 'mouth', 'flat')
    L = math.hypot(*d) - 27 - 10
    handle = P('M %g %g L %g %g' % (hc[0], hc[1] - 4 - 6, hc[0], hc[1] + L + 6), stroke=C['wood'], sw=8)
    # handle is drawn in the hand frame (forearm axis), so align it to local +y from the wrist
    wx, wy = SH['R'][0], SH['R'][1] + L1 + L2
    handle = P('M %g %g L %g %g' % (wx, wy - 2, wx, wy + 10 + L + 3), stroke=C['glasses'], sw=8)
    return a, mama(R_kind=['grip'], R_back=[handle], head_front=[magnifier_lens()])


# ---------------------------------------------------------------- sleep (empty state)
def zzz(name, x, y, s):
    k = s
    return puff(name, x, y, [P('M %g %g L %g %g L %g %g L %g %g' % (x - 8 * k, y - 8 * k, x + 8 * k, y - 8 * k, x - 8 * k, y + 8 * k, x + 8 * k, y + 8 * k),
                               stroke=C['plum'], sw=5 * min(1.2, k + 0.2))])


@anim
def sleep():
    a = new_anim('sleep', 96)
    key_arm(a, 0, 'R', ik('R', (240, 330), 'out', hand_world=-80))
    key_arm(a, 0, 'L', ik('L', (270, 322), 'out', hand_world=70))
    a.switch(0, 'eyes', 'sleep')
    a.switch(0, 'mouth', 'small')
    a.key(0, 'sine', face__p=(0, 6), head__r=10, body__r=2)
    a.key(40, 'sine', head__r=14, body__r=3)
    a.key(56, 'back', head__r=5)
    a.key(70, 'sine', head__r=11)
    a.key(96, 'sine', head__r=10, body__r=2)
    osc(a, 'root.s', (100, 100), (-1.2, 1.6), 48, 0)
    osc(a, 'hair.s', (100, 100), (0.8, -1.2), 48, 6)
    a.keyc(0, 'mouth.s', (100, 100))
    zs = [zzz('z1', 330, 140, 0.8), zzz('z2', 350, 104, 1.05), zzz('z3', 374, 64, 1.3)]
    for i, ph in enumerate((0, 32, 64), 1):
        cyc(a, 'z%d' % i, 96, ph, rise=46, drift=6, smin=60, smax=115, omax=100)
    return a, mama(front=zs)


# ---------------------------------------------------------------- point (onboarding tip)
@anim
def point():
    a = new_anim('point', 66)
    rest = arm_raw('L', *REST['L'])
    p1 = ik('L', (360, 234), 'out', hand_world=-128)
    p2 = ik('L', (367, 228), 'out', hand_world=-128)
    key_arm(a, 0, 'L', rest)
    key_arm(a, 5, 'L', arm_raw('L', 10, 4, 0), 'back')
    key_arm(a, 14, 'L', p1, 'sine')
    for t in (22, 34, 46):
        key_arm(a, t, 'L', p2, 'sine')
        key_arm(a, t + 6, 'L', p1, 'sine')
    key_arm(a, 54, 'L', p1, 'ease')
    key_arm(a, 64, 'L', rest)
    key_arm(a, 66, 'L', rest)
    key_rest(a, 0, 'R')
    on_hip(a, 12, 'R')
    on_hip(a, 54, 'R')
    key_rest(a, 64, 'R')
    a.key(0, 'ease', root__s=(100, 100), head__r=0, body__r=0, eyes__p=(0, 0), face__p=(0, 0))
    a.key(5, 'back', root__s=(104, 95))
    a.key(14, 'back', root__s=(100, 100), head__r=6, body__r=2, eyes__p=(4, -3), face__p=(3, -1))
    a.key(54, 'ease', head__r=6, body__r=2, eyes__p=(4, -3), face__p=(3, -1))
    a.key(64, 'ease', head__r=0, body__r=0, eyes__p=(0, 0), face__p=(0, 0))
    a.switch(0, 'eyes', 'happy')
    a.switch(10, 'eyes', 'open')
    a.switch(58, 'eyes', 'happy')
    a.switch(0, 'mouth', 'smile')
    a.switch(12, 'mouth', 'grin')
    a.switch(58, 'mouth', 'smile')
    a.switch(10, 'brows', 'up')
    a.switch(58, 'brows', 'norm')
    sp = puff('sp1', 404, 190, [sparkle(404, 190, 14)])
    sp2 = puff('sp2', 420, 220, [sparkle(420, 220, 8)])
    pop(a, 'sp1', 22, 52)
    pop(a, 'sp2', 26, 50)
    osc(a, 'sp1.p', (0, 0), (2, -2), 12, 0)
    a.keyc(0, 'sp2.p', (0, 0))
    return a, mama(L_kind='point', front=[sp, sp2])


# ---------------------------------------------------------------- timer (reminder)
def tomato_timer(side='L'):
    wx, wy = SH[side][0], SH[side][1] + L1 + L2
    cx, cy = wx, wy + 10 + 24     # beyond the hand along the forearm axis
    return N('tomato', [
        E(cx, cy, 25, 22, fill=C['tomato']),
        E(cx - 8, cy + 7, 7, 4, fill=C['white'], op=30),
        P('M %g %g L %g %g' % (cx, cy - 2, cx, cy - 12), stroke=C['white'], sw=4),
        E(cx, cy, 5, fill=C['white']),
        P('M %g %g Q %g %g %g %g Q %g %g %g %g Q %g %g %g %g' % (cx - 12, cy + 22, cx - 6, cy + 18, cx, cy + 23,
                                                               cx + 6, cy + 18, cx + 12, cy + 22, cx, cy + 32, cx - 12, cy + 22), fill=C['leaf']),
        N('rings', [P('M %g %g Q %g %g %g %g' % (cx - 34, cy - 12, cx - 42, cy, cx - 34, cy + 12), stroke=C['tomato'], sw=4.5),
                    P('M %g %g Q %g %g %g %g' % (cx + 34, cy - 12, cx + 42, cy, cx + 34, cy + 12), stroke=C['tomato'], sw=4.5)],
          pivot=(cx, cy), o='rings.o', s='rings.s'),
    ])


@anim
def timer():
    a = new_anim('timer', 72)
    a.add_switch('Lk', ['grip'])
    rest = arm_raw('L', *REST['L'])
    up = ik('L', (352, 242), 'out', hand_world=180)
    key_arm(a, 0, 'L', up)
    for i, t in enumerate(range(2, 34, 2)):
        u, f, h = up
        key_arm(a, t, 'L', (u, f, h + (12 if i % 2 == 0 else -12)), 'linear')
    key_arm(a, 36, 'L', up, 'ease')
    key_arm(a, 72, 'L', up)
    a.keyc(0, 'rings.o', 100, 'hold')
    a.keyc(34, 'rings.o', 0, 'hold')
    a.keyc(72, 'rings.o', 0, 'hold')
    for i, t in enumerate(range(0, 34, 4)):
        a.keyc(t, 'rings.s', (100, 100) if i % 2 == 0 else (125, 125), 'linear')
    key_rest(a, 0, 'R')
    key_arm(a, 6, 'R', arm_raw('R', 55, 40, 0), 'back')
    key_arm(a, 30, 'R', arm_raw('R', 55, 40, 0))
    key_arm(a, 40, 'R', arm_raw('R', *REST['R']))
    a.key(0, 'out', root__p=(0, 0), root__s=(100, 100), hair__s=(100, 100))
    a.key(5, 'in', root__p=(0, -14), root__s=(96, 105), hair__s=(95, 106))
    a.key(10, 'back', root__p=(0, 0), root__s=(104, 96), hair__s=(104, 96))
    a.key(16, 'ease', root__s=(100, 100), hair__s=(100, 100))
    a.switch(0, 'eyes', 'wide')
    a.switch(0, 'mouth', 'o')
    a.switch(0, 'brows', 'up')
    a.switch(36, 'eyes', 'happy')
    a.switch(36, 'mouth', 'grin')
    a.switch(36, 'brows', 'norm')
    a.switch(62, 'mouth', 'smile')
    a.key(0, 'ease', head__r=0, eyes__p=(3, -2))
    a.key(8, 'ease', head__r=-4)
    a.key(30, 'ease', head__r=-4)
    a.key(40, 'back', head__r=5, eyes__p=(0, 0))
    a.key(50, 'sine', head__r=1)
    a.key(60, 'sine', head__r=4)
    a.key(72, 'ease', head__r=0, eyes__p=(3, -2))
    return a, mama(L_kind=['grip'], L_back=[tomato_timer('L')])
