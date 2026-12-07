"""Tiny scene graph that emits both Lottie (bodymovin 5.x) JSON and static SVG.

Shapes are authored in absolute canvas coordinates of the rest pose (512x512).
Every node pivots around a point given in the same coordinates, so a node at rest
is the identity and nested nodes compose naturally.
"""
import json, math, re

W = H = 512


def hx(c):
    c = c.lstrip('#')
    return [round(int(c[i:i + 2], 16) / 255, 4) for i in (0, 2, 4)]


# ---------------------------------------------------------------- easing
# (out tangent of this key, in tangent of next key) == cubic-bezier(x1,y1,x2,y2)
EASE = {
    'linear': ((0.0, 0.0), (1.0, 1.0)),
    'ease': ((0.42, 0.0), (0.58, 1.0)),
    'soft': ((0.33, 0.0), (0.67, 1.0)),
    'in': ((0.5, 0.0), (1.0, 1.0)),
    'out': ((0.0, 0.0), (0.4, 1.0)),
    'back': ((0.3, 0.0), (0.45, 1.5)),     # overshoot
    'snap': ((0.15, 0.0), (0.2, 1.0)),
    'sine': ((0.37, 0.0), (0.63, 1.0)),
}


def bez_ease(e, x):
    """Evaluate easing curve y(x) for SVG stills / python-side sampling."""
    (x1, y1), (x2, y2) = EASE[e]
    lo, hi = 0.0, 1.0
    for _ in range(40):
        t = (lo + hi) / 2
        bx = 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3
        if bx < x:
            lo = t
        else:
            hi = t
    t = (lo + hi) / 2
    return 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3


# ---------------------------------------------------------------- paths
TOK = re.compile(r'[MLCQZHVmlcqzhv]|-?\d*\.?\d+(?:e-?\d+)?')


def parse_d(d):
    toks = TOK.findall(d)
    subs, cur = [], None
    i, cmd = 0, None
    px = py = 0.0

    def nums(n):
        nonlocal i
        out = [float(t) for t in toks[i:i + n]]
        i += n
        return out

    while i < len(toks):
        t = toks[i]
        if re.match(r'[A-Za-z]', t):
            cmd = t
            i += 1
            if cmd in 'Zz':
                if cur:
                    cur['c'] = True
                    v = cur['v']
                    if len(v) > 1 and abs(v[0][0] - v[-1][0]) < 1e-6 and abs(v[0][1] - v[-1][1]) < 1e-6:
                        cur['i'][0] = cur['i'][-1]
                        for k in 'vio':
                            cur[k].pop()
                    px, py = cur['v'][0]
                continue
        if cmd in 'Mm':
            x, y = nums(2)
            if cmd == 'm':
                x, y = px + x, py + y
            cur = {'v': [[x, y]], 'i': [[0, 0]], 'o': [[0, 0]], 'c': False}
            subs.append(cur)
            px, py = x, y
            cmd = 'L' if cmd == 'M' else 'l'
        elif cmd in 'Ll':
            x, y = nums(2)
            if cmd == 'l':
                x, y = px + x, py + y
            cur['v'].append([x, y]); cur['i'].append([0, 0]); cur['o'].append([0, 0])
            px, py = x, y
        elif cmd in 'Hh':
            (x,) = nums(1)
            if cmd == 'h':
                x = px + x
            cur['v'].append([x, py]); cur['i'].append([0, 0]); cur['o'].append([0, 0])
            px = x
        elif cmd in 'Vv':
            (y,) = nums(1)
            if cmd == 'v':
                y = py + y
            cur['v'].append([px, y]); cur['i'].append([0, 0]); cur['o'].append([0, 0])
            py = y
        elif cmd in 'Cc':
            x1, y1, x2, y2, x, y = nums(6)
            if cmd == 'c':
                x1, y1, x2, y2, x, y = px + x1, py + y1, px + x2, py + y2, px + x, py + y
            cur['o'][-1] = [x1 - px, y1 - py]
            cur['v'].append([x, y]); cur['i'].append([x2 - x, y2 - y]); cur['o'].append([0, 0])
            px, py = x, y
        elif cmd in 'Qq':
            qx, qy, x, y = nums(4)
            if cmd == 'q':
                qx, qy, x, y = px + qx, py + qy, px + x, py + y
            c1 = (px + 2 / 3 * (qx - px), py + 2 / 3 * (qy - py))
            c2 = (x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y))
            cur['o'][-1] = [c1[0] - px, c1[1] - py]
            cur['v'].append([x, y]); cur['i'].append([c2[0] - x, c2[1] - y]); cur['o'].append([0, 0])
            px, py = x, y
        else:
            raise ValueError('bad path token %r in %r' % (t, d))
    for s in subs:
        for k in 'vio':
            s[k] = [[round(a, 2), round(b, 2)] for a, b in s[k]]
    return subs


# ---------------------------------------------------------------- shapes
class Shape:
    def __init__(self, kind, geom, fill=None, stroke=None, sw=0, op=100, cap='round', name='s', evenodd=False):
        self.kind, self.geom = kind, geom
        self.fill, self.stroke, self.sw, self.op, self.cap = fill, stroke, sw, op, cap
        self.name, self.evenodd = name, evenodd

    # ---- lottie
    def lottie(self):
        g = self.geom
        if self.kind == 'el':
            items = [{"ty": "el", "nm": "e", "d": 1, "p": {"a": 0, "k": [g[0], g[1]]},
                      "s": {"a": 0, "k": [g[2] * 2, g[3] * 2]}}]
        elif self.kind == 'rc':
            x, y, w, h, r = g
            items = [{"ty": "rc", "nm": "r", "d": 1, "p": {"a": 0, "k": [x + w / 2, y + h / 2]},
                      "s": {"a": 0, "k": [w, h]}, "r": {"a": 0, "k": r}}]
        else:
            items = [{"ty": "sh", "nm": "p%d" % n, "d": 1, "ks": {"a": 0, "k": s}}
                     for n, s in enumerate(parse_d(g))]
        if self.stroke:
            items.append({"ty": "st", "nm": "st", "c": {"a": 0, "k": hx(self.stroke) + [1]},
                          "o": {"a": 0, "k": 100}, "w": {"a": 0, "k": self.sw},
                          "lc": 2 if self.cap == 'round' else 1, "lj": 2, "ml": 4, "bm": 0})
        if self.fill:
            items.append({"ty": "fl", "nm": "fl", "c": {"a": 0, "k": hx(self.fill) + [1]},
                          "o": {"a": 0, "k": 100}, "r": 2 if self.evenodd else 1, "bm": 0})
        items.append(static_tr(op=self.op))
        return {"ty": "gr", "nm": self.name, "np": len(items) - 1, "cix": 2, "bm": 0, "it": items}

    # ---- svg
    def svg(self):
        g = self.geom
        paint = ''
        paint += ' fill="%s"' % (self.fill or 'none')
        if self.evenodd:
            paint += ' fill-rule="evenodd"'
        if self.stroke:
            paint += ' stroke="%s" stroke-width="%s" stroke-linecap="%s" stroke-linejoin="round"' % (
                self.stroke, self.sw, 'round' if self.cap == 'round' else 'butt')
        if self.op != 100:
            paint += ' opacity="%s"' % (self.op / 100)
        if self.kind == 'el':
            return '<ellipse cx="%s" cy="%s" rx="%s" ry="%s"%s/>' % (g[0], g[1], g[2], g[3], paint)
        if self.kind == 'rc':
            x, y, w, h, r = g
            return '<rect x="%s" y="%s" width="%s" height="%s" rx="%s"%s/>' % (x, y, w, h, r, paint)
        return '<path d="%s"%s/>' % (' '.join(g.split()), paint)


def static_tr(op=100):
    return {"ty": "tr", "nm": "Transform", "p": {"a": 0, "k": [0, 0]}, "a": {"a": 0, "k": [0, 0]},
            "s": {"a": 0, "k": [100, 100]}, "r": {"a": 0, "k": 0}, "o": {"a": 0, "k": op},
            "sk": {"a": 0, "k": 0}, "sa": {"a": 0, "k": 0}}


def E(cx, cy, rx, ry=None, **kw):
    return Shape('el', (cx, cy, rx, rx if ry is None else ry), **kw)


def R(x, y, w, h, r=0, **kw):
    return Shape('rc', (x, y, w, h, r), **kw)


def P(d, **kw):
    return Shape('sh', d, **kw)


# ---------------------------------------------------------------- nodes
class N:
    """Group. kids are listed back -> front. p/s/o/r are channel names (or None)."""

    def __init__(self, name, kids, pivot=(256, 256), p=None, r=None, s=None, o=None):
        self.name, self.kids, self.pivot = name, [k for k in kids if k is not None], pivot
        self.p, self.r, self.s, self.o = p, r, s, o


class Anim:
    def __init__(self, name, frames, defaults, fps=30):
        self.name, self.op, self.fps = name, frames, fps
        self.defaults = dict(defaults)
        self.keys = {}          # channel -> list of [t, value, ease]
        self.switches = {}      # switch name -> variants

    # -- keying
    def key(self, t, ease='ease', **ch):
        for k, v in ch.items():
            k = k.replace('__', '.')
            self.keys.setdefault(k, [])
            lst = self.keys[k]
            lst[:] = [x for x in lst if x[0] != t]
            lst.append([t, v, ease])
            lst.sort(key=lambda x: x[0])

    def keyc(self, t, chname, v, ease='ease'):
        self.key(t, ease, **{chname.replace('.', '__'): v})

    def add_switch(self, name, variants):
        self.switches = dict(self.switches)
        self.switches[name] = variants
        for v in variants:
            self.defaults['%s=%s' % (name, v)] = 100 if v == variants[0] else 0

    def switch(self, t, name, variant):
        variants = self.switches[name]
        for v in variants:
            self.keyc(t, '%s=%s' % (name, v), 100 if v == variant else 0, 'hold')

    def default(self, ch):
        if ch in self.defaults:
            return self.defaults[ch]
        suf = ch.rsplit('.', 1)[-1]
        return {'p': (0, 0), 's': (100, 100), 'o': 100, 'r': 0}[suf]

    def value(self, ch):
        if ch in self.keys:
            return self.keys[ch][0][1]
        return self.defaults[ch]

    def at(self, ch, t):
        """Python-side evaluation of a channel at time t (for IK / stills)."""
        if ch not in self.keys:
            return self.default(ch)
        ks = self.keys[ch]
        if t <= ks[0][0]:
            return ks[0][1]
        for a, b in zip(ks, ks[1:]):
            if a[0] <= t <= b[0]:
                if a[2] == 'hold':
                    return a[1] if t < b[0] else b[1]
                x = (t - a[0]) / (b[0] - a[0])
                y = bez_ease(a[2], x)
                if isinstance(a[1], (tuple, list)):
                    return tuple(p + (q - p) * y for p, q in zip(a[1], b[1]))
                return a[1] + (b[1] - a[1]) * y
        return ks[-1][1]

    # -- lottie emission
    def prop(self, ch, conv, dims):
        """conv: value -> list of floats"""
        if ch is None:
            return None
        if ch not in self.keys:
            v = conv(self.default(ch))
            return {"a": 0, "k": v if dims > 1 else v[0]}
        ks = self.keys[ch]
        vals = [conv(k[1]) for k in ks]
        if all(v == vals[0] for v in vals):
            return {"a": 0, "k": vals[0] if dims > 1 else vals[0][0]}
        out = []
        for n, (t, v, e) in enumerate(ks):
            kf = {"t": t, "s": vals[n]}
            if n < len(ks) - 1:
                if e == 'hold':
                    kf["h"] = 1
                else:
                    (ox, oy), (ix, iy) = EASE[e]
                    kf["o"] = {"x": [ox] * dims, "y": [oy] * dims}
                    kf["i"] = {"x": [ix] * dims, "y": [iy] * dims}
                    kf["e"] = vals[n + 1]
            out.append(kf)
        return {"a": 1, "k": out}

    def tr(self, node):
        px, py = node.pivot
        p = self.prop(node.p, lambda v: [round(px + v[0], 2), round(py + v[1], 2)], 2) or {"a": 0, "k": [px, py]}
        r = self.prop(node.r, lambda v: [round(v, 2)], 1) or {"a": 0, "k": 0}
        s = self.prop(node.s, lambda v: [round(v[0], 2), round(v[1], 2)], 2) or {"a": 0, "k": [100, 100]}
        o = self.prop(node.o, lambda v: [round(v, 1)], 1) or {"a": 0, "k": 100}
        return {"ty": "tr", "nm": "Transform", "p": p, "a": {"a": 0, "k": [px, py]}, "s": s, "r": r, "o": o,
                "sk": {"a": 0, "k": 0}, "sa": {"a": 0, "k": 0}}

    def emit(self, node):
        if isinstance(node, Shape):
            return node.lottie()
        items = [self.emit(k) for k in reversed(node.kids)]
        items.append(self.tr(node))
        return {"ty": "gr", "nm": node.name, "np": len(items) - 1, "cix": 2, "bm": 0, "it": items}

    def lottie(self, scene):
        self._unwrap()
        layer = {"ddd": 0, "ind": 1, "ty": 4, "nm": self.name, "sr": 1,
                 "ks": {"o": {"a": 0, "k": 100}, "r": {"a": 0, "k": 0}, "p": {"a": 0, "k": [0, 0, 0]},
                        "a": {"a": 0, "k": [0, 0, 0]}, "s": {"a": 0, "k": [100, 100, 100]}},
                 "ao": 0, "shapes": [self.emit(k) for k in reversed(scene)],
                 "ip": 0, "op": self.op, "st": 0, "bm": 0}
        return {"v": "5.7.4", "fr": self.fps, "ip": 0, "op": self.op, "w": W, "h": H, "nm": "mama-" + self.name,
                "ddd": 0, "assets": [], "layers": [layer], "markers": []}

    def _unwrap(self):
        # keep rotation channels continuous (no 360 jumps)
        for ch, ks in self.keys.items():
            if ks and isinstance(ks[0][1], (int, float)) and (ch.endswith('.r') or ch.endswith('r')) and '=' not in ch:
                for a, b in zip(ks, ks[1:]):
                    while b[1] - a[1] > 180:
                        b[1] -= 360
                    while b[1] - a[1] < -180:
                        b[1] += 360

    # -- svg emission (static pose at time t)
    def svg_node(self, node, t):
        if isinstance(node, Shape):
            return node.svg()
        px, py = node.pivot
        parts = []
        if node.p:
            dx, dy = self.at(node.p, t)
        else:
            dx = dy = 0
        r = self.at(node.r, t) if node.r else 0
        sx, sy = self.at(node.s, t) if node.s else (100, 100)
        o = self.at(node.o, t) if node.o else 100
        tf = ''
        if (dx, dy, r, sx, sy) != (0, 0, 0, 100, 100):
            tf = ' transform="translate(%.2f %.2f) rotate(%.2f) scale(%.4f %.4f) translate(%.2f %.2f)"' % (
                px + dx, py + dy, r, sx / 100, sy / 100, -px, -py)
        if o <= 0.01:
            return ''
        op = ' opacity="%.3f"' % (o / 100) if o < 100 else ''
        inner = ''.join(self.svg_node(k, t) for k in node.kids)
        return '<g%s%s>%s</g>' % (tf, op, inner)

    def svg(self, scene, t=0, size=512, bg=None, viewbox=(0, 0, 512, 512)):
        body = ''.join(self.svg_node(k, t) for k in scene)
        b = '<rect x="%s" y="%s" width="%s" height="%s" fill="%s"/>' % (*viewbox, bg) if bg else ''
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s %s %s %s" width="%s" height="%s">%s%s</svg>'
                % (*viewbox, size, size * viewbox[3] / viewbox[2], b, body))
