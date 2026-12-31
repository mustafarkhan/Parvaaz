"""Monuments of Pakistan and India for the maps of the real cities, built from published dimensions and photographs.

The front of each looks towards -z, and its foundation goes a little into the ground, because no city is quite level.
"""
import random
from kit import *
from kit import PAINTS as _P

_P.update({
    'marble': ((0.74, 0.72, 0.67), 0.45, 0.0, False), 'redstone': ((0.33, 0.115, 0.07), 0.8, 0.0, False), 'buff': ((0.5, 0.39, 0.25), 0.8, 0.0, False),
    'concrete': ((0.5, 0.49, 0.46), 0.8, 0.0, False), 'gold': ((0.86, 0.5, 0.1), 0.35, 0.15, False), 'shade': ((0.035, 0.03, 0.028), 0.8, 0.0, False),
    'window': ((0.05, 0.075, 0.09), 0.2, 0.0, False), 'brick': ((0.3, 0.1, 0.06), 0.85, 0.0, False), 'pink': ((0.55, 0.33, 0.22), 0.75, 0.0, False),
    'granite': ((0.27, 0.13, 0.09), 0.5, 0.0, False), 'pool': ((0.03, 0.12, 0.14), 0.1, 0.0, False), 'green': ((0.03, 0.17, 0.07), 0.6, 0.0, False),
    'saffron': ((0.8, 0.25, 0.03), 0.6, 0.0, False), 'black': ((0.03, 0.03, 0.035), 0.5, 0.0, False), 'paving': ((0.4, 0.33, 0.26), 0.85, 0.0, False),
    'lawn': ((0.135, 0.165, 0.05), 0.95, 0.0, False), 'leaf': ((0.05, 0.085, 0.022), 0.95, 0.0, False), 'asphalt': ((0.09, 0.088, 0.085), 0.9, 0.0, False),
    'tile': ((0.4, 0.09, 0.05), 0.7, 0.0, False), 'cyan': ((0.12, 0.3, 0.36), 0.15, 0.2, False),
})
BIG = {'ao': 5.0, 'dust': 0.12, 'dust_to': 3.0, 'wear': 0.1}


def opts(tex=1024):
    return {**BIG, 'finish': {'center': False, 'tex': tex, 'samples': 5}}


def block(x, y, z, w, h, d, mat, **k):
    return box((x, y, z), (w, h, d), mat, k.pop('bevel', 0), **k)


def ground(w, d, h, mat='paving', z=0, x=0):
    """A terrace whose sides go down into the ground."""
    return block(x, -7, z, w, h + 7, d, mat)


def tree(x, z, h, y=0.0):
    """A broad crown, light enough to stand in hundreds."""
    r = h * 0.42
    lathe((x, y - 0.5, z), (x, y + h, z), [(0, h * 0.05), (h * 0.24, h * 0.05), (h * 0.3, r * 0.75), (h * 0.55, r), (h * 0.82, r * 0.7), (h * 1.02, 0)], 'leaf', 6)


def lawn(x0, x1, z0, z1, trees=0, y=1.0, seed=1, clear=()):
    """Grass, with trees strewn along its edges and over it."""
    block((x0 + x1) / 2, y - 1.4, (z0 + z1) / 2, x1 - x0, 1.4, z1 - z0, 'lawn')
    rnd = random.Random(seed)
    n = 0
    while n < trees:
        x, z = rnd.uniform(x0 + 5, x1 - 5), rnd.uniform(z0 + 5, z1 - 5)
        if rnd.random() < 0.6:
            x, z = (rnd.choice((x0 + 6, x1 - 6)), z) if rnd.random() < 0.5 else (x, rnd.choice((z0 + 6, z1 - 6)))
        n += 1
        if not any(a < x < b and c < z < d for a, b, c, d in clear):
            tree(x, z, rnd.uniform(8, 14), y)


def quarters(w, d, z, gap, inner, trees, y=1.0, nx=2, nz=2):
    """A garden cut by paths, around something of the size inner that stands in its middle."""
    # The steps between grass and paths are high enough to tell apart from far away
    block(0, y - 2.2, z, w + gap * 2, 1.5, d + gap * 2, 'paving')
    for i in range(nx):
        for k in range(nz):
            x0, x1 = -w / 2 + w * i / nx + gap / 2, -w / 2 + w * (i + 1) / nx - gap / 2
            z0, z1 = z - d / 2 + d * k / nz + gap / 2, z - d / 2 + d * (k + 1) / nz - gap / 2
            lawn(x0, x1, z0, z1, trees, y, i * 7 + k, [(-inner[0] / 2 - 6, inner[0] / 2 + 6, z - inner[1] / 2 - 6, z + inner[1] / 2 + 6)])


def rampart(pts, h, thick, mat, towers=70, r=7, y=-7, top=None):
    """A wall with merlons and round towers along a line of points."""
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        l = math.hypot(x1 - x0, z1 - z0)
        ux, uz = (x1 - x0) / l, (z1 - z0) / l
        def bar(a, b, q, w, y0, y1):
            c = [(x0 + ux * t - uz * o, yy, z0 + uz * t + ux * o) for yy in (y0, y1) for t, o in ((a, q - w), (b, q - w), (b, q + w), (a, q + w))]
            mesh('wall', c, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, smooth=False)
        bar(0, l, 0, thick / 2, y, h)
        n = int(l / 11)
        for i in range(n):
            t = l * (i + 0.5) / n
            bar(t - 3.6, t + 3.6, 0, 0.5, h, h + 2)
        k = max(1, round(l / towers))
        for i in range(k):
            t = l * i / k
            cyl((x0 + ux * t, y, z0 + uz * t), (x0 + ux * t, h + 2.5, z0 + uz * t), r, mat, 10, r * 0.93)
            if top:
                kiosk(x0 + ux * t, h + 2.5, z0 + uz * t, r * 0.8, mat)


def arch(x, y, z, w, h, side='n', mat='shade', thick=0.5, pointed=True):
    """An arched opening, as a dark panel just before a wall that looks north (-z), south, east or west."""
    top = 0.62 if pointed else 0.7
    ring = [(-w / 2, 0), (w / 2, 0), (w / 2, h * top), (w * 0.4, h * 0.8), (w * 0.2, h * 0.94), (0, h), (-w * 0.2, h * 0.94), (-w * 0.4, h * 0.8), (-w / 2, h * top)]
    v = []
    for o in (-thick, 0.3):
        for a, b in ring:
            v.append({'n': (x + a, y + b, z + o), 's': (x + a, y + b, z - o), 'e': (x - o, y + b, z + a), 'w': (x + o, y + b, z + a)}[side])
    n = len(ring)
    return mesh('arch', v, [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat, smooth=False)


def arches(n, x0, x1, y, z, w, h, side='n', mat='shade'):
    for i in range(n):
        t = lerp(x0, x1, (i + 0.5) / n)
        if mat == 'window':
            # Plain panes: a great hotel has hundreds of them
            block(t if side in 'ns' else z, y, z if side in 'ns' else t, w if side in 'ns' else 0.4, h, 0.4 if side in 'ns' else w, mat)
            continue
        arch(t if side in 'ns' else z, y, z if side in 'ns' else t, w, h, side, mat, 0.15)


def dome(x, y, z, r, mat='marble', seg=20, bulb=1.06, tip='gold', tall=1.0):
    k = r * tall
    lathe((x, y, z), (x, y + 9 * r, z), [(0, r * 0.93), (0.16 * k, r * bulb * 0.99), (0.42 * k, r * bulb), (0.7 * k, r * 0.88), (0.95 * k, r * 0.6), (1.15 * k, r * 0.28), (1.28 * k, r * 0.07), (1.32 * k, 0)], mat, seg)
    if tip:
        cyl((x, y + 1.2 * k, z), (x, y + 1.7 * k, z), r * 0.05, tip, 5, r * 0.01)


def kiosk(x, y, z, w, mat='redstone', cap='marble', seg=8):
    """A chhatri: a small dome on posts."""
    h = w * 0.75
    for a in (-1, 1):
        for b in (-1, 1):
            block(x + a * w * 0.38, y, z + b * w * 0.38, w * 0.14, h, w * 0.14, mat)
    block(x, y + h, z, w * 1.15, w * 0.1, w * 1.15, mat)
    dome(x, y + h * 1.1, z, w * 0.45, cap, seg, tip=None)


def minaret(x, z, h, r, mat, y=0, rings=(0.33, 0.66), cap='marble', seg=8, trim=None, foot=7):
    p = [(0, r * 1.08), (foot, r)]
    for t in rings:
        q = lerp(r, r * 0.68, t)
        p += [(foot + h * t - 0.6, q), (foot + h * t, q * 1.45), (foot + h * t + 0.8, q * 1.45), (foot + h * t + 0.8, q * 0.97)]
    p += [(foot + h, r * 0.68)]
    lathe((x, y - foot, z), (x, y + h, z), p, mat, seg)
    block(x, y + h, z, r * 1.9, 0.5, r * 1.9, trim or mat)
    kiosk(x, y + h + 0.5, z, r * 1.4, trim or mat, cap)


def spire(x, y, z, w, h, mat, seg=4, tip='gold', ribs=True):
    """A shikhara, the curved tower over a temple."""
    prof = [(0, 1.0), (0.12, 1.0), (0.35, 0.9), (0.58, 0.7), (0.78, 0.44), (0.9, 0.25)]
    s = [[(x + a * w / 2 * k, y + t * h, z + b * w / 2 * k) for a, b in ((-1, -0.6), (-0.6, -0.6), (-0.6, -1), (0.6, -1), (0.6, -0.6), (1, -0.6), (1, 0.6), (0.6, 0.6), (0.6, 1), (-0.6, 1), (-0.6, 0.6), (-1, 0.6))] for t, k in prof]
    loft(s, mat)
    lathe((x, y + h * 0.89, z), (x, y + h * 1.2, z), [(0, w * 0.1), (h * 0.01, w * 0.2), (h * 0.045, w * 0.2), (h * 0.06, w * 0.08), (h * 0.09, w * 0.1), (h * 0.12, w * 0.02), (h * 0.2, 0)], tip or mat, 10)


def flag(x, y, z, h, country, w=9):
    cyl((x, y - 5, z), (x, y + h, z), max(0.12, h * 0.005), 'steel', 6)
    a = w * 0.66
    if country == 'india':
        for i, m in enumerate(('green', 'white', 'saffron')):
            block(x + w / 2, y + h - a + i * a / 3, z, w, a / 3, 0.12, m)
    else:
        block(x + w * 0.125, y + h - a, z, w * 0.25, a, 0.12, 'white')
        block(x + w * 0.625, y + h - a, z, w * 0.75, a, 0.12, 'green')


def battlements(x0, x1, z, y, mat, size=2.0, deep=0.8):
    n = max(1, int(abs(x1 - x0) / size / 2))
    for i in range(n):
        block(lerp(x0, x1, (i + 0.5) / n), y, z, size, size * 0.8, deep, mat)


def shell(at, half, r, y, mat, thick=0.6, n=8, point=2.2):
    """A petal: a curved leaf that stands on a circle. r and y: radius and height along it, from the foot to the tip."""
    rings = []
    m = len(r)
    for i in range(m):
        t = i / (m - 1)
        w = math.radians(half) * max(0.02, 1 - t ** point)
        out = [(r[i] * math.sin(at + w * (2 * k / n - 1)), y[i], -r[i] * math.cos(at + w * (2 * k / n - 1))) for k in range(n + 1)]
        inn = [((r[i] - thick) * math.sin(at + w * (1 - 2 * k / n)), y[i], -(r[i] - thick) * math.cos(at + w * (1 - 2 * k / n))) for k in range(n + 1)]
        rings.append(out + inn)
    return loft(rings, mat)


# ---------- Pakistan ----------

def faisal_mosque():
    # The hall is a tent of folded concrete; the minarets stand at its corners. The court lies east of it.
    ground(116, 190, 3, 'marble', z=-42)
    ground(150, 60, 1.2, 'paving', z=-150)
    q, top, side = 34, 41, 23
    P = [(-q, 3, -q), (q, 3, -q), (q, 3, q), (-q, 3, q)]
    G = [(0, side, -q - 3), (q + 3, side, 0), (0, side, q + 3), (-q - 3, side, 0)]
    for i in range(4):
        a, b, g = P[i], P[(i + 1) % 4], G[i]
        k = 0.93
        lean = lambda p: (p[0] * k, p[1] - 1.6 if p[1] > 4 else p[1], p[2] * k)
        for c in (a, b):
            mesh('fold', [c, g, (0, top, 0), lean(c), lean(g), (0, top - 3, 0)], [(0, 1, 2), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], 'marble', smooth=False)
        k = 0.9
        mesh('glass', [lean(a), lean(b), lean(g), (0, 6, 0)], [(0, 1, 2), (0, 1, 3), (1, 2, 3), (2, 0, 3)], 'window', smooth=False)
        # A second, smaller fold within each gable
        mid = (g[0] * 0.98, g[1] * 0.62, g[2] * 0.98)
        c0, c1 = [tuple(lerp(p[j], g[j], 0.0) * (0.98 if j != 1 else 1) for j in range(3)) for p in (a, b)]
        for c in (c0, c1):
            rod(c, mid, 0.7, 'marble', 4)
        rod(mid, g, 0.6, 'marble', 4)
    cyl((0, top - 1, 0), (0, top + 7, 0), 0.35, 'gold', 6)
    lathe((0, top + 5, 0), (0, top + 9, 0), [(0, 0), (0.8, 1.2), (1.6, 0)], 'gold', 8)
    for x in (-1, 1):
        for z in (-1, 1):
            c = (x * 45, z * 45)
            s = [[(c[0] + a * w, y, c[1] + b * w) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y, w in ((-5, 3.1), (3, 3.0), (62, 2.2), (62.1, 3.0), (65, 3.0), (65.1, 1.9), (76, 1.7), (88, 0.1))]
            loft(s, 'marble')
            for d in 'nsew':
                arch(c[0] + {'e': 2.55, 'w': -2.55}.get(d, 0), 8, c[1] + {'n': -2.55, 's': 2.55}.get(d, 0), 0.7, 50, d, 'concrete', 0.2)
            cyl((c[0], 86, c[1]), (c[0], 91, c[1]), 0.16, 'gold', 5)
    for x in (-1, 1):
        block(x * 52, 3, -92, 9, 6, 86, 'concrete')
        arches(12, -133, -52, 3.4, x * 47.4, 4.6, 4.6, 'w' if x > 0 else 'e')
    block(0, 2.8, -98, 26, 0.4, 26, 'pool')
    return opts()


def pakistan_monument():
    # Four great petals for the provinces and three small ones between them.
    lathe((0, -7, 0), (0, 3, 0), [(0, 46), (7.8, 46), (7.8, 42), (8.8, 42), (8.8, 0)], 'marble', 30)
    lathe((0, 1.5, 0), (0, 3, 0), [(0, 27), (0.55, 27), (0.55, 0)], 'pool', 24)
    lathe((0, 1, 0), (0, 6, 0), [(0, 10), (1.6, 10), (1.6, 0)], 'black', 5)
    for i in range(4):
        shell(math.radians(45 + 90 * i), 40, [18, 17.6, 18.2, 20, 23, 27, 31.5], [1.5, 5, 9, 13, 16.5, 19.5, 21.5], 'granite', 1.0, 10, 2.6)
    for i in range(3):
        shell(math.radians(90 * i), 20, [15, 14.6, 15, 16.4, 18.8], [1.5, 4.5, 8, 11, 13.5], 'granite', 0.8, 6, 2.2)
    cyl((0, 2, 0), (0, 9, 0), 0.5, 'marble', 8, 0.2)
    return opts()


def parliament_islamabad():
    ground(150, 130, 1.5, 'paving')
    block(0, 1.5, 0, 128, 24, 104, 'marble')
    block(0, 25.5, 6, 74, 6, 60, 'marble')
    for s, z in (('n', -52), ('s', 52)):
        for f in range(4):
            block(0, 5 + f * 5.4, z, 122, 2.6, 0.7, 'window')
        for i in range(25):
            block(-60 + i * 5, 1.5, z * 1.012, 1.0, 24, 1.8, 'marble')
    for x in (-64, 64):
        for f in range(4):
            block(x, 5 + f * 5.4, 0, 0.7, 2.6, 98, 'window')
        for i in range(17):
            block(x * 1.01, 1.5, -48 + i * 6, 1.4, 24, 1.0, 'marble')
    block(0, 1.5, -58, 44, 13, 13, 'marble')
    for i in range(6):
        arch(-17.5 + i * 7, 1.5, -64.5, 5.4, 11, 'n', 'shade', 0.3)
    flag(0, 31, -20, 18, 'pakistan', 12)
    return opts()


def centaurus():
    ground(200, 90, 1, 'paving')
    block(0, 1, 0, 186, 28, 76, 'concrete', bevel=1)
    for z in (-38, 38):
        for f in range(4):
            block(0, 4 + f * 6.4, z, 172, 3.6, 0.8, 'cyan')
    for i, x in enumerate((-55, 0, 55)):
        # Each tower is a lens in plan, cut off at a slant.
        n = 14
        def ring(y, k, slope=0.0):
            out = []
            for j in range(n):
                a = 2 * math.pi * j / n
                px, pz = 12.5 * math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a)) * k, 29 * math.sin(a) * k
                out.append((x + px, y + pz * slope, pz))
            return out
        loft([ring(29, 1), ring(104, 1, 0.0), ring(110, 1, 0.24)], 'cyan')
        for f in range(18):
            loft([ring(31.5 + f * 4.1, 1.012), ring(32.6 + f * 4.1, 1.012)], 'concrete')
        for s in (-1, 1):
            block(x, 29, s * 28.6, 5, 82 + s * 7, 2, 'concrete')
    return opts()


def _court(w, d, y, mat, gate, front, tower=None):
    """A walled court with its gatehouse at the front. front: its z."""
    ground(w, d, y, 'paving', z=front + d / 2)
    for x in (-1, 1):
        block(x * (w / 2 - 3), y, front + d / 2, 6, 6.5, d, mat)
        arches(int(d / 9), front + 6, front + d - 8, y, x * (w / 2 - 6), 4.6, 5, 'w' if x > 0 else 'e')
        block(x * (w / 4 + gate / 4), y, front + 3, w / 2 - gate / 2, 6.5, 6, mat)
        arches(int(w / 22), min(x * gate / 2, x * w / 2), max(x * gate / 2, x * w / 2), y, front + 6, 4.6, 5, 's')
    block(0, y - 1, front + 2, gate, 18, 13, mat)
    arch(0, y, front - 4.5, gate * 0.42, 14, 'n')
    arch(0, y, front + 8.5, gate * 0.42, 14, 's')
    for x in (-1, 1):
        for h in (1, 8):
            arch(x * gate * 0.36, y + h, front - 4.5, gate * 0.14, 5.4, 'n', 'shade', 0.3)
    for i in range(6):
        kiosk(-gate * 0.4 + i * gate * 0.16, y + 17, front + 2, 2.2, mat)
    mesh('steps', [(-gate, -7, front - 22), (gate, -7, front - 22), (gate, y, front - 5), (-gate, y, front - 5), (-gate, -7, front - 4), (gate, -7, front - 4)], [(0, 1, 2, 3), (2, 3, 4, 5), (0, 3, 4), (1, 2, 5), (0, 1, 5, 4)], mat, smooth=False)


def _hall(w, d, h, z, y, mat, r, portal, stripe=None, trim='marble'):
    """A prayer hall of three domes behind a row of arches."""
    block(0, y, z, w, h, d, mat)
    block(0, y, z - d / 2 - 1.5, portal, h * 1.55, 6, mat)
    block(0, y + h * 0.05, z - d / 2 - 4.7, portal * 0.86, h * 1.4, 0.4, trim)
    arch(0, y, z - d / 2 - 5, portal * 0.62, h * 1.25)
    for s in (-1, 1):
        for i in range(5):
            x = s * (portal / 2 + (w / 2 - portal / 2) * (i + 0.5) / 5)
            block(x, y, z - d / 2 - 0.15, w * 0.066, h * 0.82, 0.3, trim)
            arch(x, y, z - d / 2 - 0.4, w * 0.05, h * 0.74, thick=0.2)
        dome(s * w * 0.29, y + h + r * 0.35, z, r * 0.82, 'marble', 22)
        cyl((s * w * 0.29, y + h - 0.5, z), (s * w * 0.29, y + h + r * 0.4, z), r * 0.8, 'marble', 22)
    cyl((0, y + h - 0.5, z), (0, y + h + r * 0.75, z), r, 'marble', 24)
    dome(0, y + h + r * 0.7, z, r, 'marble', 24)
    if stripe:
        for x, q, b in ((0, r, 0.7), (-w * 0.29, r * 0.82, 0.35), (w * 0.29, r * 0.82, 0.35)):
            for k in range(12):
                a = math.pi * k / 6
                pts = [(0.16, 1.06), (0.42, 1.08), (0.7, 0.9), (0.95, 0.62), (1.15, 0.3)]
                for (t0, r0), (t1, r1) in zip(pts, pts[1:]):
                    yy = y + h + r * b
                    rod((x + math.cos(a) * q * r0, yy + t0 * q, z + math.sin(a) * q * r0), (x + math.cos(a) * q * r1, yy + t1 * q, z + math.sin(a) * q * r1), q * 0.045, stripe, 4)
    battlements(-w / 2 + 2, w / 2 - 2, z - d / 2 + 0.6, y + h, mat, 1.6, 0.6)


def badshahi_mosque():
    _court(176, 172, 6, 'redstone', 42, -92)
    for x in (-1, 1):
        for z in (-88, 78):
            minaret(x * 86, z, 53, 5.2, 'redstone', 0, (0.3, 0.58, 0.86))
    _hall(84, 30, 16, 60, 6, 'redstone', 10.5, 24)
    for x in (-1, 1):
        for z in (45, 75):
            minaret(x * 42, z, 24, 2, 'redstone', 6, (0.7,), foot=1)
    block(0, 6, -20, 15, 0.5, 15, 'pool')
    return opts()


def minar_e_pakistan():
    quarters(280, 280, 0, 8, (92, 92), 22)
    for i in range(5):
        a = math.radians(72 * i)
        lathe((math.sin(a) * 26, -7, -math.cos(a) * 26), (math.sin(a) * 26, 3, -math.cos(a) * 26), [(0, 21), (8.5, 21), (8.5, 17), (9.6, 17), (9.6, 0)], 'marble', 16)
    lathe((0, -7, 0), (0, 5, 0), [(0, 28), (10.5, 28), (10.5, 22), (12, 22), (12, 0)], 'paving', 5)
    for i in range(10):
        shell(math.radians(36 * i), 17, [15, 12, 9.4, 7.6, 6.6], [4.5, 7, 10.5, 14.5, 19], 'marble', 0.6, 4, 2.6)
    lathe((0, 4, 0), (0, 70, 0), [(0, 6.2), (12, 5.6), (30, 4.6), (45, 3.9), (47, 5.4), (48.4, 5.4), (48.4, 3.6), (56, 3.3), (57, 4.4), (58, 4.4), (58, 2.4), (60, 2.4), (62, 2.5), (64, 1.6), (65.5, 0.4), (66.5, 0)], 'concrete', 16)
    for i in range(8):
        a = math.radians(45 * i)
        rod((math.sin(a) * 6.3, 5, math.cos(a) * 6.3), (math.sin(a) * 4, 49, math.cos(a) * 4), 0.4, 'marble', 4)
    lathe((0, 61, 0), (0, 72, 0), [(0, 2.6), (1.6, 2.7), (3.2, 1.8), (4.4, 0.4), (7, 0)], 'steel', 12)
    return opts()


def lahore_fort():
    # The Alamgiri Gate between its fluted bastions, and the west wall of the fort.
    for x in (-1, 1):
        n = 16
        pts = [((10.5 + 0.9 * math.cos(8 * 2 * math.pi * k / 48)) * math.cos(2 * math.pi * k / 48), (10.5 + 0.9 * math.cos(8 * 2 * math.pi * k / 48)) * math.sin(2 * math.pi * k / 48)) for k in range(48)]
        loft([[(x * 17 + a * k, y, b * k) for a, b in pts] for y, k in ((-7, 1.12), (2, 1.05), (4, 0.94), (17, 0.9), (18.5, 1.02), (20, 1.02))], 'buff')
        kiosk(x * 17, 20, 0, 7.5, 'buff', 'buff', 14)
        for i in range(12):
            a = 2 * math.pi * i / 12
            block(x * 17 + math.cos(a) * 9.6, 20, math.sin(a) * 9.6, 1.4, 1.6, 1.4, 'buff')
        block(x * 98, -7, 6, 144, 21, 6, 'brick')
        battlements(x * 28, x * 168, 3.6, 14, 'brick', 2.0)
        for i in range(3):
            cyl((x * (64 + 48 * i), -7, 5), (x * (64 + 48 * i), 16, 5), 7, 'brick', 14, 6)
    block(0, -7, 4, 20, 26, 12, 'buff')
    arch(0, 0, -2.2, 9, 14)
    battlements(-9, 9, -1.4, 19, 'buff', 1.6)
    # The walls go all the way round
    quarters(310, 335, 185, 7, (0, 0), 9, nx=3, nz=3)
    for s in (-1, 1):
        lawn(s * 74 - 60, s * 74 + 60, 366, 410, 5, seed=s + 5)
    rampart([(-168, 6), (-168, 330), (-140, 418), (140, 418), (168, 330), (168, 6)], 13, 6, 'brick', 62, 7)
    for s in (-1, 1):
        # The gate of Akbar's time in the east
        cyl((s * 13, -7, 420), (s * 13, 19, 420), 8, 'brick', 8)
    block(0, -7, 420, 20, 25, 12, 'brick')
    arch(0, 0, 426.3, 7, 12, 's')
    # The Hall of Mirrors and the Naulakha around their court
    block(112, -7, 66, 92, 8.5, 92, 'paving')
    block(112, 1.5, 28, 84, 9, 14, 'marble')
    arches(5, 76, 148, 2, 35.2, 9, 6.4, 's')
    block(72, 1.5, 68, 12, 6, 14, 'marble')
    prism([(60, 7.5), (68, 10.6), (76, 7.5)], 65, 79, 'marble', 0)
    for z in (66, 104):
        block(152, 1.5, z, 10, 8, 30, 'marble')
    # The Hall of Public Audience on forty pillars, before its great lawn
    block(-20, -7, 220, 66, 8.6, 30, 'paving')
    block(-20, 8.6, 220, 62, 1.6, 26, 'redstone')
    for i in range(10):
        for z in (209, 216, 224, 231):
            block(-47.5 + i * 6.1, 1.6, z, 1.2, 7, 1.2, 'redstone')
    block(-20, 1.6, 243, 40, 11, 14, 'marble')
    # Jahangir's quadrangle
    for s in (-1, 1):
        block(70 + s * 42, 0, 212, 10, 7, 100, 'brick')
        arches(9, 166, 258, 0.6, 70 + s * 36.8, 5, 5, 'w' if s > 0 else 'e')
    block(70, 0, 166, 74, 9, 12, 'redstone')
    arches(7, 36, 104, 0.6, 172.2, 5, 6, 's')
    # The Pearl Mosque
    block(100, 0, 122, 24, 8, 16, 'marble')
    for x in (-7, 0, 7):
        dome(100 + x, 8, 122, 3 if x else 3.8, 'marble', 12)
    return opts(2048)


def wagah_gate():
    # The road runs along z: Pakistan's gate at the back, India's at the front, and the stands of both.
    ground(110, 215, 0.6, 'paving')
    block(0, 0.4, 0, 14, 0.3, 215, 'dark')
    for s, col, side in ((-1, 'buff', 'india'), (1, 'brick', 'pakistan')):
        z = s * 26
        for x in (-1, 1):
            block(x * 13, 0, z, 9, 17, 10, col)
            arch(x * 13, 1, z - 5, 4, 9, 'n')
            arch(x * 13, 1, z + 5, 4, 9, 's')
        block(0, 14, z, 35, 6, 10, col)
        for q in ('n', 's'):
            block(0, 15.4, z + (-5.1 if q == 'n' else 5.1), 24, 3, 0.4, 'white' if side == 'india' else 'green')
        if side == 'pakistan':
            for x in (-13, 13):
                dome(x, 20, z, 3.4, 'marble', 12)
        else:
            for x in (-13, 0, 13):
                kiosk(x, 20, z, 4, 'buff', 'buff')
        # Stands in the shape of a horseshoe
        for x in (-1, 1):
            for k in range(6):
                block(x * (16 + k * 4.4), 0, s * 68, 4.4, 2 + k * 2.4, 66, 'concrete')
                block(x * (16 + k * 4.4), 2 + k * 2.4, s * 68, 2, 0.7, 62, 'saffron' if side == 'india' else 'green')
        flag(s * 44, 0, s * 38, 110, side, 34)
        # The iron gates on the line itself
        for x in (-1, 1):
            block(x * 3.6, 0.6, s * 1.6, 6.6, 3.4, 0.25, 'saffron' if side == 'india' else 'green')
    return opts()


def mazar_e_quaid():
    quarters(330, 330, 0, 10, (150, 150), 26)
    # Leaning walls of white marble with high pointed arches, under one dome.
    ground(132, 132, 1, 'paving')
    ground(92, 92, 4, 'marble')
    b, t = 23, 17.5
    loft([[(a * w, y, c * w) for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y, w in ((4, b), (30, t), (31, t + 0.6), (32, t + 0.6))], 'marble')
    lean = (b - t) / 26
    for d in 'nsew':
        n = len(PARTS)
        arch(0, 0, 0, 13, 20, 'n', 'shade', 0.6)
        ob = PARTS[-1]
        turn(ob, 'x', -math.degrees(math.atan(lean)), (0, 0, 0))
        ob.data.transform(Matrix.Translation(B((0, 4, -b))))
        turn(ob, 'y', {'n': 0, 'e': 90, 's': 180, 'w': 270}[d], (0, 0, 0))
    cyl((0, 32, 0), (0, 33.5, 0), 17, 'marble', 32)
    dome(0, 33, 0, 16.2, 'marble', 32, 1.0, 'gold', 0.72)
    for d in range(4):
        n = len(PARTS)
        mesh('steps', [(-20, -7, -72), (20, -7, -72), (20, 4, -45), (-20, 4, -45), (-20, -7, -44), (20, -7, -44)], [(0, 1, 2, 3), (2, 3, 4, 5), (0, 3, 4), (1, 2, 5), (0, 1, 5, 4)], 'marble', smooth=False)
        turn(PARTS[-1], 'y', 90 * d, (0, 0, 0))
    for k in range(4):
        block(0, 0.9, -84 - k * 26, 9, 0.4, 20, 'pool')
    ground(26, 110, 0.8, 'paving', z=-120)
    return opts()


def habib_bank_plaza():
    ground(78, 78, 1, 'paving')
    block(0, 1, 0, 62, 13, 50, 'concrete')
    for z in (-25, 25):
        for f in range(3):
            block(0, 3 + f * 4, z, 58, 2.2, 0.5, 'window')
    cyl((0, 13, 0), (0, 98, 0), 14.6, 'window', 32)
    for i in range(32):
        a = 2 * math.pi * i / 32
        n = len(PARTS)
        block(0, 13, -15.1, 1.2, 86, 1.5, 'marble')
        turn(PARTS[-1], 'y', 360 * i / 32, (0, 0, 0))
    for f in range(21):
        cyl((0, 15 + f * 4, 0), (0, 16.2 + f * 4, 0), 15.0, 'concrete', 32)
    lathe((0, 96, 0), (0, 101, 0), [(0, 16), (4.5, 16), (4.5, 14), (3.5, 14), (3.5, 0)], 'marble', 32)
    cyl((0, 99, 0), (0, 112, 0), 0.3, 'steel', 6)
    return opts()


def teen_talwar():
    lathe((0, -7, 0), (0, 2, 0), [(0, 20), (8, 20), (8, 0)], 'green', 24)
    lathe((0, 0, 0), (0, 3, 0), [(0, 8), (2.4, 7), (2.4, 0)], 'marble', 20)
    for x, h, z in ((-3.6, 19, 1), (3.6, 19, 1), (0, 24, -1.5)):
        # Three upright swords of marble: Unity, Faith, Discipline
        box((x, 2, z), (4.6, 1.2, 1.6), 'marble', 0.1)
        loft([[(x - w, y, z), (x, y, z - w * 0.4), (x + w, y, z), (x, y, z + w * 0.4)] for y, w in ((3, 1.5), (h * 0.72, 1.8), (h * 0.86, 1.5), (h + 2, 0.06))], 'marble')
    return opts(512)


def _clock(h, w, mat, trim, stages, cap):
    ground(w * 2.4, w * 2.4, 0.8, 'paving')
    y = 0.8
    k = 1.0
    for i in range(stages):
        s = h / stages * (1.18 - 0.09 * i)
        block(0, y, 0, w * k, s, w * k, mat)
        block(0, y + s - 0.5, 0, w * k * 1.14, 0.7, w * k * 1.14, trim)
        for d in 'nsew':
            q = w * k / 2
            px, pz = {'n': (0, -q), 's': (0, q), 'e': (q, 0), 'w': (-q, 0)}[d]
            if i == stages - 1:
                v = {'n': (0, 0, -1), 's': (0, 0, 1), 'e': (1, 0, 0), 'w': (-1, 0, 0)}[d]
                c = (px, y + s * 0.48, pz)
                cyl(c, tuple(a + b * 0.3 for a, b in zip(c, v)), w * k * 0.36, 'white', 20)
                f = tuple(a + b * 0.36 for a, b in zip(c, v))
                up = (f[0], f[1] + w * k * 0.27, f[2])
                right = (f[0] + (w * k * 0.17 if d in 'ns' else 0), f[1] + 0.2, f[2] + (w * k * 0.17 if d in 'ew' else 0))
                rod(f, up, 0.1, 'black', 4)
                rod(f, right, 0.12, 'black', 4)
            else:
                arch(px, y + s * 0.12, pz, w * k * 0.36, s * 0.62, d, 'shade', 0.12)
        y += s
        k *= 0.87
    return y, w * k


def clock_tower_sialkot():
    y, w = _clock(25, 7.5, 'brick', 'buff', 5, None)
    battlements(-w / 2, w / 2, -w / 2, y, 'buff', 0.8, 0.5)
    battlements(-w / 2, w / 2, w / 2, y, 'buff', 0.8, 0.5)
    kiosk(0, y, 0, w * 0.6, 'buff', 'brick')
    return opts(512)


def _fort(w, d, h, mat, towers=3, keep=True, r=5.5):
    """A hill fort: walls with round towers, and buildings within."""
    for z, s in ((-d / 2, 'n'), (d / 2, 's')):
        block(0, -12, z, w, h + 12, 3, mat)
        battlements(-w / 2, w / 2, z, h, mat, 1.8, 1.2)
        for i in range(towers + 1):
            x = lerp(-w / 2, w / 2, i / towers)
            lathe((x, -12, z), (x, h + 4, z), [(0, r * 1.15), (12, r), (h + 12, r * 0.9), (h + 12, r * 1.05), (h + 14, r * 1.05), (h + 14, 0)], mat, 12)
    for x in (-w / 2, w / 2):
        block(x, -12, 0, 3, h + 12, d, mat)
        lathe((x, -12, 0), (x, h + 4, 0), [(0, r * 1.15), (12, r), (h + 12, r * 0.9), (h + 12, r * 1.05), (h + 14, r * 1.05), (h + 14, 0)], mat, 12)
    block(0, -8, 0, w - 3, 9, d - 3, 'paving')
    block(0, -4, -d / 2 - 2, 15, h + 9, 9, mat)
    arch(0, 0, -d / 2 - 6.6, 6, 9)
    if keep:
        block(0, 0, d * 0.18, w * 0.46, h * 1.25, d * 0.24, 'buff')
        arches(7, -w * 0.21, w * 0.21, 1.5, d * 0.06, w * 0.036, h * 0.7)
        for x in (-1, 1):
            kiosk(x * w * 0.2, h * 1.25, d * 0.18, 5, 'buff')
        block(-w * 0.3, 0, -d * 0.12, w * 0.16, h * 0.7, d * 0.3, 'buff')


def mangla_fort():
    _fort(150, 90, 9, 'buff', 4)
    flag(40, 9, 10, 24, 'pakistan', 8)
    return opts()


# ---------- India ----------

def india_gate():
    # The hexagon of lawns, the road around it and the avenue through it
    hexagon = lambda r: [(r * math.cos(math.pi * (k / 3 + 1 / 6)), r * math.sin(math.pi * (k / 3 + 1 / 6))) for k in range(6)]
    plan(hexagon(300), -7, 0.3, 'asphalt', 0)
    plan(hexagon(278), -7, 1.0, 'lawn', 0)
    block(0, 0, 0, 26, 1.7, 520, 'asphalt')
    for s in (-1, 1):
        block(s * 19, 0, 0, 9, 1.7, 500, 'paving')
        # Long pools beside the avenue
        block(s * 42, 0, 150, 16, 1.6, 180, 'paving')
        block(s * 42, 0, 150, 13, 2.3, 177, 'pool')
        block(s * 150, 0, 0, 190, 1.6, 8, 'paving')
    rnd = random.Random(3)
    for i in range(150):
        x, z = rnd.uniform(66, 235), rnd.uniform(-215, 215)
        if i % 3 == 0:
            x = 62
        if abs(z) > 10 and x * 0.866 + abs(z) * 0.5 < 225:
            tree(x * (1 if i % 2 else -1), z, rnd.uniform(8, 14), 1.0)
    lathe((0, -7, 0), (0, 2, 0), [(0, 58), (7.6, 58), (7.6, 0)], 'paving', 40)
    block(0, 0.6, 0, 40, 1.4, 28, 'redstone')
    for s in (-1, 1):
        block(s * 9.8, 2, 0, 10.6, 27, 17, 'buff')
        block(s * 9.8, 2, 0, 12.4, 3, 18.6, 'buff')
        block(s * 9.8, 20.5, 0, 11.6, 1.2, 18.2, 'buff')
        arch(s * 15.2, 5, 0, 5.2, 13, 'e' if s > 0 else 'w', 'shade', 0.1)
    # The great arch, stepped along its curve
    n = 10
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        x0, x1 = 4.6 * math.cos(a1), 4.6 * math.cos(a0)
        y0 = 21 + 4.6 * max(math.sin(a0), math.sin(a1)) - 0.3
        block((x0 + x1) / 2, y0, 0, x1 - x0, 29 - y0, 17, 'buff')
    for z in (-1, 1):
        block(0, 30.4, z * 9.1, 14, 1.8, 0.2, 'shade')
    block(0, 29, 0, 32.6, 1.2, 19.4, 'buff')
    block(0, 30.2, 0, 29, 4.4, 16.4, 'buff')
    block(0, 34.6, 0, 31, 1, 18, 'buff')
    block(0, 35.6, 0, 22, 2.4, 13, 'buff')
    block(0, 38, 0, 16, 2, 10, 'buff')
    lathe((0, 40, 0), (0, 42, 0), [(0, 4.6), (1.4, 4.6), (2, 3.4), (2, 0)], 'buff', 16)
    # The canopy to the east of it
    block(0, -7, -150, 22, 8, 22, 'redstone')
    for x in (-1, 1):
        for z in (-1, 1):
            block(x * 4, 1, -150 + z * 4, 2, 15, 2, 'buff')
    block(0, 16, -150, 12, 1.4, 12, 'buff')
    dome(0, 17.4, -150, 4, 'buff', 12, 1, None, 0.7)
    lathe((0, 1, -150), (0, 10, -150), [(0, 1.6), (2, 1.6), (2, 0.9), (6, 1.3), (7.6, 0.6), (8.6, 0)], 'black', 10)
    return opts()


def red_fort():
    # The walls all round, 2.4 km of them, with the Lahori Gate in the west and the Delhi Gate in the south.
    quarters(684, 385, 258, 9, (0, 0), 9, nx=5, nz=3)
    side = [(-262, 6), (-300, 6), (-368, 70), (-368, 440), (-330, 486), (330, 486), (368, 440), (368, 70), (300, 6), (262, 6)]
    rampart(side[:4], 18, 7, 'redstone', 85, 8, top=True)
    rampart(side[3:7], 11, 6, 'redstone', 110, 6)
    rampart(side[6:], 18, 7, 'redstone', 85, 8, top=True)
    for s in (-1, 1):
        block(s * 140, -7, 6, 236, 25, 8, 'redstone')
        block(s * 140, 13, 1.8, 236, 1, 0.6, 'redstone')
        battlements(s * 24, s * 258, 2.6, 18, 'redstone', 2.4)
        for i in range(3):
            x = s * (90 + 78 * i)
            cyl((x, -7, 4), (x, 20, 4), 8.5, 'redstone', 12)
            kiosk(x, 20, 4, 6.5, 'redstone')
        lathe((s * 15, -7, 0), (s * 15, 34, 0), [(0, 9.4), (7, 9), (18, 8.6), (18.4, 9.2), (19.2, 9.2), (19.2, 8.4), (32, 8), (32.5, 9.4), (34, 9.4), (34, 0)], 'redstone', 8)
        for y in (3, 14):
            arch(s * 15, y, -8.3, 3.4, 7)
        kiosk(s * 15, 27, 0, 10, 'redstone')
        # The Delhi Gate, by its two towers
        cyl((-368, -7, 200 + s * 13), (-368, 27, 200 + s * 13), 8, 'redstone', 10)
        kiosk(-368, 27, 200 + s * 13, 8, 'redstone')
    block(-368, -7, 200, 14, 31, 22, 'redstone')
    arch(-375.4, 0, 200, 8, 14, 'w')
    block(0, -7, 3, 22, 34, 14, 'redstone')
    block(0, 0, -4.2, 15, 20, 0.5, 'redstone')
    arch(0, 0, -4.4, 8.6, 14)
    for i in range(7):
        kiosk(-9 + i * 3, 27, -2, 2.6, 'redstone')
    # The outwork before the gate
    block(0, -7, -34, 62, 17, 4, 'redstone')
    battlements(-30, 30, -35, 10, 'redstone', 2)
    for s in (-1, 1):
        block(s * 31, -7, -18, 4, 17, 34, 'redstone')
        cyl((s * 31, -7, -34), (s * 31, 13, -34), 5, 'redstone', 10)
    flag(0, 27, 6, 16, 'india', 9)
    # The covered bazaar, the drum house and the Hall of Public Audience
    block(0, -7, 70, 27, 17, 96, 'redstone')
    block(0, 0, 220, 30, 17, 16, 'redstone')
    arch(0, 0.4, 211.8, 7, 10)
    block(0, -7, 345, 57, 18, 24, 'redstone')
    arches(9, -26, 26, 1, 332.8, 4.6, 7)
    for s in (-1, 1):
        kiosk(s * 26, 11, 335, 4, 'redstone')
        # Barracks of the nineteenth century, three storeys each
        for z in (120, 190):
            block(s * 175, 0, z, 120, 14, 17, 'buff')
            for f in range(3):
                for q in (-8.6, 8.6):
                    arches(12, s * 175 - 58, s * 175 + 58, 1.4 + f * 4.4, z + q, 6, 2.8, 'n', 'window')
    # The marble palaces on their terrace over the old river bank
    block(0, -7, 455, 420, 10.5, 40, 'paving')
    for x, w, h in ((-150, 34, 8), (-88, 26, 8), (-30, 46, 9), (28, 30, 8), (78, 34, 10), (130, 24, 7)):
        block(x, 3.5, 458, w, h, 20, 'marble')
        arches(5, x - w / 2 + 1, x + w / 2 - 1, 3.8, 447.8, w / 7, h * 0.75)
        for a in (-1, 1):
            for b in (-1, 1):
                kiosk(x + a * (w / 2 - 2), 3.5 + h, 458 + b * 8, 3, 'marble')
    # The Pearl Mosque
    block(118, 0, 405, 20, 10, 18, 'marble')
    for x in (-6, 0, 6):
        dome(118 + x, 10, 407, 2.8 if x else 3.6, 'marble', 12)
    return opts(2048)


def qutub_minar():
    quarters(220, 220, -20, 6, (90, 120), 16)
    ground(60, 60, 0.8, 'paving')
    # Flutes, sharp and round by turns, on three storeys of red stone; the upper two are marble.
    def storey(y0, y1, r0, r1, mat, depth):
        n = 48
        ring = lambda y, r: [((r - depth * (k % 4 in (1, 3)) * 0.5 - depth * (k % 4 == 2)) * math.cos(2 * math.pi * k / n), y, (r - depth * (k % 4 in (1, 3)) * 0.5 - depth * (k % 4 == 2)) * math.sin(2 * math.pi * k / n)) for k in range(n)]
        loft([ring(y0, r0), ring(y1, r1)], mat)
    levels = [(0, 29, 7.15, 5.2, 'redstone', 0.7), (29, 44.7, 4.9, 4.0, 'redstone', 0.5), (44.7, 57, 3.75, 3.0, 'redstone', 0.45), (57, 65, 2.8, 2.3, 'marble', 0.15), (65, 72.5, 2.15, 1.45, 'buff', 0.2)]
    for y0, y1, r0, r1, mat, dp in levels:
        storey(y0, y1, r0, r1, mat, dp)
        lathe((0, y1 - 1.6, 0), (0, y1 + 1.2, 0), [(0, r1), (1.2, r1 + 1.15), (2.4, r1 + 1.15), (2.4, r1 * 0.9)], 'buff', 24)
    for f in (0.25, 0.5, 0.75):
        r = lerp(7.15, 5.2, f) + 0.05
        cyl((0, 29 * f, 0), (0, 29 * f + 1.4, 0), r + 0.08, 'buff', 32)
    arch(0, 0.8, -7.0, 1.8, 4.6)
    # The screen of arches and the iron pillar of the old mosque
    for i, (h, w) in enumerate(((9, 8), (16, 10), (9, 8))):
        x = -26 + (i - 1) * 11
        block(x, 0, -40, w + 3, h, 2.6, 'redstone')
        arch(x, 0.5, -41.3, w * 0.7, h * 0.86)
        arch(x, 0.5, -38.7, w * 0.7, h * 0.86, 's')
    cyl((-26, 0, -58), (-26, 7.2, -58), 0.24, 'black', 8, 0.16)
    ground(66, 56, 0.6, 'paving', z=-55, x=-20)
    return opts()


def lotus_temple():
    quarters(280, 280, 0, 8, (128, 128), 20)
    lathe((0, -7, 0), (0, 3, 0), [(0, 62), (7.5, 62), (7.5, 56), (9, 56), (9, 0)], 'paving', 36)
    for i in range(9):
        a = math.radians(40 * i)
        # Nine pools between the ways in
        b = a + math.radians(20)
        lathe((math.sin(b) * 46, 1, -math.cos(b) * 46), (math.sin(b) * 46, 3, -math.cos(b) * 46), [(0, 9.5), (1.3, 9.5), (1.3, 0)], 'pool', 12)
        shell(a, 21, [34.5, 35.5, 34.8, 33, 31.5], [1.5, 6, 10.5, 14.5, 17.5], 'marble', 0.8, 8, 2.0)
        shell(b, 23, [27, 28.6, 28, 25, 20.5, 16.5], [1.5, 7, 13, 19, 24, 27.5], 'marble', 0.8, 8, 2.1)
        shell(a, 23, [17, 19.6, 20, 18, 13.6, 8.2, 4.4], [1.5, 9, 16, 23, 29, 33, 35.5], 'marble', 0.8, 8, 2.3)
    lathe((0, 1.5, 0), (0, 30, 0), [(0, 26), (6, 26), (14, 18), (22, 13), (27, 6), (28, 0)], 'window', 27)
    return opts()


def rashtrapati_bhavan():
    ground(224, 190, 1, 'paving')
    block(0, 1, 0, 203, 4, 167, 'redstone')
    block(0, 5, 10, 150, 17, 130, 'buff')
    for s in (-1, 1):
        block(s * 80, 5, 0, 43, 17, 160, 'buff')
        for z in (-80, 80):
            for f in (0, 1):
                arches(5, s * 60, s * 100, 7 + f * 7.6, z, 3, 4.4, 'n' if z < 0 else 's', 'window')
        arches(18, -76, 76, 7, s * 101.5, 3, 4.4, 'e' if s > 0 else 'w', 'window')
        arches(18, -76, 76, 14.6, s * 101.5, 3, 4.4, 'e' if s > 0 else 'w', 'window')
    block(0, 22, 0, 207, 1.2, 170, 'redstone')
    block(0, 23.2, 0, 198, 2.4, 160, 'buff')
    # The portico of twelve columns
    block(0, 5, -72, 62, 17, 24, 'buff')
    block(0, 6, -84.2, 58, 14.6, 0.6, 'shade')
    for i in range(12):
        x = -28.6 + i * 5.2
        cyl((x, 5, -87), (x, 20, -87), 1.05, 'buff', 10, 0.92)
    block(0, 20, -86, 64, 4, 8, 'buff')
    block(0, 1, -92, 62, 4, 14, 'redstone')
    mesh('steps', [(-30, -4, -112), (30, -4, -112), (30, 5, -98), (-30, 5, -98), (-30, -4, -97), (30, -4, -97)], [(0, 1, 2, 3), (2, 3, 4, 5), (0, 3, 4), (1, 2, 5), (0, 1, 5, 4)], 'redstone', smooth=False)
    for s in (-1, 1):
        kiosk(s * 27, 25.6, -74, 6, 'buff', 'redstone')
    # The dome, after the great stupa of Sanchi
    block(0, 24, -40, 34, 8, 34, 'buff')
    lathe((0, 31, -40), (0, 60, -40), [(0, 14.4), (4, 14.4), (4, 13.2), (9, 13.2), (9, 14.2), (10.6, 14.2), (10.6, 12.6)], 'buff', 28)
    for i in range(24):
        a = 2 * math.pi * i / 24
        block(math.cos(a) * 13.3, 35.4, -40 + math.sin(a) * 13.3, 0.9, 4.2, 0.9, 'shade')
    lathe((0, 41, -40), (0, 58, -40), [(0, 12.8), (2.5, 12.9), (6, 11.8), (9, 9.3), (11.4, 5.4), (12.4, 0)], 'bronze', 28)
    flag(0, 53, -40, 10, 'india', 6)
    return opts()


def jama_masjid_delhi():
    _court(112, 100, 9, 'redstone', 30, -60)
    _hall(80, 27, 15, 56, 9, 'redstone', 10, 22, 'black')
    ground(84, 36, 9, 'redstone', z=56)
    for x in (-1, 1):
        minaret(x * 41, 43, 39, 2.9, 'redstone', 9, (0.33, 0.62, 0.9), foot=2)
        kiosk(x * 52, 15.5, -56, 6, 'redstone')
        kiosk(x * 52, 15.5, 36, 6, 'redstone')
    block(0, 9, -10, 14, 0.6, 12, 'pool')
    return opts()


def humayuns_tomb():
    quarters(300, 300, 0, 6, (130, 130), 6, nx=4, nz=4)
    ground(130, 130, 0.6, 'paving')
    block(0, 0.6, 0, 97, 6.4, 97, 'redstone')
    for d, s in (('n', -1), ('s', 1), ('w', -1), ('e', 1)):
        arches(17, -46, 46, 1, s * 48.5, 3.6, 5, d)
    # Four eight-sided corners around the middle, each front with its high arch
    c = 7
    pts = lambda w: [(-w + c, -w), (w - c, -w), (w, -w + c), (w, w - c), (w - c, w), (-w + c, w), (-w, w - c), (-w, -w + c)]
    plan(pts(24), 7, 26, 'redstone', 0)
    plan(pts(24.5), 25.4, 26.6, 'marble', 0)
    for i in range(4):
        n = len(PARTS)
        block(0, 7, -21.5, 17, 23, 6.5, 'redstone')
        block(0, 8, -24.7, 14.6, 20.6, 0.3, 'marble')
        arch(0, 7, -24.9, 10.4, 17.4)
        for x in (-1, 1):
            for y in (7.6, 16.8):
                block(x * 12.6, y, -24.1, 5.4, 8.2, 0.3, 'marble')
                arch(x * 12.6, y, -24.3, 4, 7.2)
            kiosk(x * 7, 30, -20.5, 2.4, 'redstone')
        kiosk(16.5, 26.6, -16.5, 6.4, 'redstone')
        for ob in PARTS[n:]:
            turn(ob, 'y', 90 * i, (0, 0, 0))
    cyl((0, 26, 0), (0, 34, 0), 11.4, 'redstone', 28)
    cyl((0, 33, 0), (0, 34.4, 0), 11.8, 'marble', 28)
    dome(0, 34, 0, 11, 'marble', 28, 1.05, 'gold', 0.95)
    return opts()


def akshardham():
    ground(150, 130, 1, 'paving')
    block(0, 0, 0, 74, 5, 108, 'pink')
    for d, s, w in (('n', -1, 74), ('s', 1, 74)):
        arches(12, -35, 35, 1, s * 54, 3, 3.4, d)
    for s, d in ((-1, 'w'), (1, 'e')):
        arches(18, -52, 52, 1, s * 37, 3, 3.4, d)
    block(0, 5, 0, 60, 12, 92, 'pink')
    for z in (-46, 46):
        for i in range(12):
            cyl((-27 + i * 4.9, 5, z * 1.05), (-27 + i * 4.9, 15, z * 1.05), 0.7, 'marble', 8)
        block(0, 15, z * 1.04, 62, 2, 6, 'pink')
    for x in (-30, 30):
        for i in range(18):
            cyl((x * 1.07, 5, -42 + i * 4.9), (x * 1.07, 15, -42 + i * 4.9), 0.7, 'marble', 8)
        block(x * 1.06, 15, 0, 5, 2, 94, 'pink')
    block(0, 17, 0, 44, 6, 72, 'pink')
    spire(0, 22, 0, 21, 21, 'pink')
    for x, z, r in ((0, -26, 7), (0, 26, 7), (-15, 0, 6), (15, 0, 6), (-15, -25, 5), (15, -25, 5), (-15, 25, 5), (15, 25, 5)):
        cyl((x, 21, z), (x, 25, z), r, 'pink', 16)
        dome(x, 24.6, z, r * 0.95, 'marble' if r > 6.5 else 'pink', 16, 1.0, 'gold', 0.8)
    for x in (-1, 1):
        for z in (-1, 1):
            spire(x * 25, 17, z * 40, 7, 11, 'pink')
    return opts()


def golden_temple():
    # The gilded shrine in its pool, reached by a causeway from the gate at the front.
    w, d, off = 122, 128, 8
    ground(w + 44, d + 44, 0.8, 'marble', z=off)
    block(0, 0.7, off, w, 0.35, d, 'pool')
    for z, side in ((off - d / 2 - 18, 's'), (off + d / 2 + 18, 'n')):
        block(0, 0, z, w + 44, 10, 8, 'marble')
        arches(18, -w / 2, w / 2, 1.2, z + (4 if side == 's' else -4), 4, 5.4, side)
    for x, side in ((-w / 2 - 18, 'e'), (w / 2 + 18, 'w')):
        block(x, 0, off, 8, 10, d + 36, 'marble')
        arches(18, off - d / 2, off + d / 2, 1.2, x + (4 if side == 'e' else -4), 4, 5.4, side)
    block(0, 0.8, 0, 21, 1.4, 21, 'marble')
    block(0, 2.2, 0, 13, 4, 13, 'marble')
    block(0, 6.2, 0, 13.4, 5.6, 13.4, 'gold')
    for s, k in ((-1, 'n'), (1, 's'), (-1, 'w'), (1, 'e')):
        arches(3, -5.6, 5.6, 2.4, s * 6.5, 2.2, 3.4, k)
        arches(5, -6, 6, 7, s * 6.7, 1.5, 3, k)
    block(0, 11.8, 0, 14.6, 0.7, 14.6, 'gold')
    for x in (-1, 1):
        for z in (-1, 1):
            kiosk(x * 5.8, 12.5, z * 5.8, 2.6, 'gold', 'gold', 10)
        for i in range(5):
            dome(x * 6.8, 12.5, -3.4 + i * 1.7, 0.5, 'gold', 6, tip=None)
            dome(-3.4 + i * 1.7, 12.5, x * 6.8, 0.5, 'gold', 6, tip=None)
    block(0, 12.5, 0, 6.6, 3, 6.6, 'gold')
    dome(0, 15.4, 0, 3.5, 'gold', 18, 1.12, 'gold', 0.95)
    block(0, 0.9, -34, 6.4, 1.1, 48, 'marble')
    for x in (-1, 1):
        for i in range(8):
            block(x * 2.9, 2, -56 + i * 6, 0.3, 2.8, 0.3, 'gold')
    block(0, 0.8, -61, 13, 9, 7, 'marble')
    arch(0, 1, -64.5, 4, 6.4)
    arch(0, 1, -57.5, 4, 6.4, 's')
    dome(0, 9.8, -61, 2.4, 'gold', 12)
    # The Akal Takht opposite the gate
    block(0, 0, -132, 30, 15, 20, 'marble')
    for f in range(3):
        arches(6, -14, 14, 1.4 + f * 4.6, -122, 3, 3.6, 's')
    block(0, 15, -132, 14, 4, 12, 'marble')
    dome(0, 19, -132, 5, 'gold', 16)
    for x in (-1, 1):
        kiosk(x * 11, 15, -125, 4, 'marble', 'gold')
        # The two saffron standards
        cyl((x * 22, 0, -120), (x * 22, 34, -120), 0.35, 'saffron', 6)
        block(x * 22 + 2.4, 30, -120, 4.4, 2.6, 0.15, 'saffron')
    ground(50, 66, 0.8, 'marble', z=-112)
    # Two watch towers on the east side
    for x in (0, 24):
        minaret(66 + x * 0.6, 96, 40, 3.4, 'brick', 0, (0.4, 0.75), 'brick')
    return opts()


def _gateway():
    # The middle hall with its high arch, and a lower wing on each side
    for s in (-1, 1):
        block(s * 8.6, 1.4, 0, 7.4, 21, 14, 'buff')
        block(s * 17.5, 1.4, 0, 11, 16, 13, 'buff')
        for z, d in ((-6.5, 'n'), (6.5, 's')):
            arch(s * 17.5, 1.5, z, 5.4, 10.5, d)
        for z in (-1, 1):
            # Turrets at the corners of the hall
            cyl((s * 12, 1.4, z * 7), (s * 12, 23.5, z * 7), 1.5, 'buff', 8, 1.35)
            kiosk(s * 12, 23.6, z * 7, 2.4, 'buff', 'buff')
        block(s * 17.5, 17.4, 0, 12, 1, 14, 'buff')
        battlements(s * 13, s * 23, -6.6, 18.4, 'buff', 0.9, 0.4)
        battlements(s * 13, s * 23, 6.6, 18.4, 'buff', 0.9, 0.4)
    n = 8
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        x0, x1 = 5 * math.cos(a1), 5 * math.cos(a0)
        y0 = 11.5 + 5.6 * max(math.sin(a0), math.sin(a1)) - 0.2
        block((x0 + x1) / 2, y0, 0, x1 - x0, 22.4 - y0, 14, 'buff')
    block(0, 22.2, 0, 26, 1.2, 15.6, 'buff')
    dome(0, 23.2, 0, 6, 'buff', 20, 1.0, None, 0.42)
    for z in (-1, 1):
        for i in range(5):
            block(-7 + i * 3.5, 19.2, z * 7.05, 2, 2, 0.2, 'shade')
    mesh('steps', [(-14, -7, -34), (14, -7, -34), (14, 1.4, -22), (-14, 1.4, -22), (-14, -7, -20), (14, -7, -20)], [(0, 1, 2, 3), (2, 3, 4, 5), (0, 3, 4), (1, 2, 5), (0, 1, 5, 4)], 'buff', smooth=False)


def gateway_of_india():
    # It stands at the edge of the quay. Behind it the promenade joins the city.
    n = len(PARTS)
    _gateway()
    for ob in PARTS[n:]:
        ob.data.transform(Matrix.Translation(B((0, 3.4, 0))))
    block(20, -16, 66, 290, 20.8, 172, 'paving')
    block(20, 4.8, -19.4, 290, 0.9, 0.7, 'buff')
    for s in (-1, 1):
        lawn(s * 56 - 24, s * 56 + 24, 44, 120, 14, 5.3, s + 2)
    block(0, 4.8, 76, 9, 2.2, 9, 'buff')
    lathe((0, 7, 76), (0, 13, 76), [(0, 2.4), (2.4, 1.2), (4, 1.4), (6, 0)], 'black', 8)
    # Jetties for the boats to Elephanta
    for x in (-62, 62, 118):
        block(x, -8, -38, 5, 11, 36, 'concrete')
    return opts()


def taj_hotel():
    ground(170, 84, 0.8, 'paving')
    block(0, 0.8, 0, 150, 27, 24, 'buff', top=None)
    for s in (-1, 1):
        block(s * 62, 0.8, 26, 24, 27, 44, 'buff')
        cyl((s * 74, 0.8, -11), (s * 74, 32, -11), 5, 'buff', 14)
        dome(s * 74, 32, -11, 4.6, 'tile', 14)
        cyl((s * 25, 0.8, -11.5), (s * 25, 31, -11.5), 3.4, 'buff', 10)
        dome(s * 25, 31, -11.5, 3.2, 'tile', 12)
        # Red roofs with gables
        prism([(-13, 27.8), (0, 34), (13, 27.8)], min(s * 26, s * 70), max(s * 26, s * 70), 'tile', 0)
        for i in range(3):
            prism([(-13.6, 27.8), (-13.6, 32), (0, 32)], s * (36 + i * 12) - 2, s * (36 + i * 12) + 2, 'buff', 0)
    for f in range(6):
        arches(26, -70, 70, 2 + f * 4.3, -12, 2.6, 3.2, 'n', 'window')
        arches(20, -48, 48, 2 + f * 4.3, 12, 2.6, 3.2, 's', 'window')
        block(0, 5.6 + f * 4.3, -12.6, 146, 0.5, 1.4, 'marble')
    block(0, 27.8, 0, 22, 6, 22, 'buff')
    cyl((0, 33, 0), (0, 39, 0), 9.4, 'buff', 16)
    dome(0, 39, 0, 9, 'tile', 20, 1.02, 'marble', 0.95)
    # The tower wing beside it
    block(-102, -5, 6, 34, 15, 34, 'buff')
    block(-102, 10, 6, 26, 84, 26, 'marble')
    for f in range(20):
        for z, d in ((-7, 'n'), (19, 's')):
            arches(7, -114, -90, 13 + f * 4, z, 2.4, 3, d, 'window')
        for x, d in ((-115, 'w'), (-89, 'e')):
            block(x, 13 + f * 4, 6, 0.4, 2.2, 22, 'window')
    block(-102, 94, 6, 29, 3, 29, 'marble')
    return opts()


def sea_link():
    # The straight part of the bridge over Mahim Bay. The front points north, to Bandra.
    top = 24
    # Its line, from OpenStreetMap: in a bend to the reclaimed shore of Bandra, and in another to the sea face of Worli
    line = [(620, -960, 7.6), (560, -912, 9.5), (480, -852, 12), (370, -770, 15.5), (268, -695, 18.5), (220, -655, 19.5), (165, -597, 21), (112, -530, 22.5), (68, -455, 23.5), (36, -380, top), (16, -315, top), (6, -250, top), (0, -180, top)]
    line += [(0, 900, top), (0, 2200, top), (8, 2280, top), (28, 2370, 23.5), (60, 2445, 23), (110, 2508, 22), (173, 2549, 21), (260, 2566, 20), (360, 2572, 18.5), (460, 2577, 17), (560, 2582, 16), (615, 2585, 15)]
    path = []
    for k, (x, z, y) in enumerate(line):
        (ax, az, _), (bx, bz, _) = line[max(0, k - 1)], line[min(len(line) - 1, k + 1)]
        l = math.hypot(bx - ax, bz - az)
        path.append((x, z, y, (bz - az) / l, -(bx - ax) / l))
    def strip(o, w, y0, y1, mat):
        loft([[(x + nx * (o + a), y + b, z + nz * (o + a)) for a, b in ((-w / 2, y0), (w / 2, y0), (w / 2, y1), (-w / 2, y1))] for x, z, y, nx, nz in path], mat)
    for s in (-1, 1):
        strip(s * 13, 20, -3, 0, 'concrete')
        strip(s * 13, 18.6, 0, 0.15, 'dark')
        for e in (-9.6, 9.6):
            strip(s * 13 + e, 0.5, 0, 1.1, 'marble')
    for x, z, y, nx, nz in path[2:12] + path[15:-1]:
        for s in (-1, 1):
            cyl((x + nx * s * 13, -14, z + nz * s * 13), (x + nx * s * 13, y - 3, z + nz * s * 13), 2.6, 'concrete', 8)
    for i in range(47):
        z = -125 + i * 50
        if -230 < z < 230 and abs(z) > 10 or 1080 < z < 1320 and abs(z - 1200) > 10:
            continue
        for s in (-1, 1):
            block(s * 13, -14, z, 6, top + 11, 3, 'concrete', top=(9, 3))
    for z0, h, reach, n in ((0, 126, 240, 14), (1200, 62, 110, 8)):
        for s in (-1, 1):
            # Four legs lean together above the deck
            for a in (-1, 1):
                for b in (-1, 1):
                    f = h / 126
                    c = s * 13
                    leg = [[(c + a * x + p * t, y, z0 + b * z + q * t) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y, x, z, t in ((-16, 11.5, 13 * f, 2.6 * f + 0.6), (top, 12.4, 10 * f, 2.2 * f + 0.4), (h * 0.62, 5, 4.5 * f, 1.8 * f + 0.3), (h * 0.72, 1.3, 1.6 * f, 1.6 * f + 0.2), (h, 0.8, 1.2 * f, 1.0 * f))]
                    loft(leg, 'concrete')
            for d in (-1, 1):
                for i in range(n):
                    t = (i + 1) / n
                    for a in (-1, 1):
                        rod((s * 13 + a * 0.6, lerp(h * 0.7, h * 0.97, t), z0), (s * 13 + a * 9.2, top + 0.6, z0 + d * reach * t), 0.16, 'marble', 3)
    return opts()


def csmt():
    ground(130, 130, 0.8, 'paving')
    for s in (-1, 1):
        block(s * 46, 0.8, 6, 17, 21, 100, 'buff')
        prism([(-44, 21.8), (-44, 22), (56, 22), (56, 21.8)], s * 46 - 8.5, s * 46 + 8.5, 'tile', 0)
        prism_z = [(s * 46 - 9, 21.8), (s * 46, 29), (s * 46 + 9, 21.8)]
        mesh('roof', [(x, y, z) for z in (-44, 56) for x, y in prism_z], [(0, 1, 2), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], 'tile', smooth=False)
        for f in range(3):
            arches(16, -42, 54, 2 + f * 6.6, s * 54.5, 3.6, 5, 'e' if s > 0 else 'w', 'window')
            arches(3, s * 38, s * 54, 2 + f * 6.6, -44, 3.6, 5, 'n', 'window')
        for x in (37.5, 54.5):
            cyl((s * x, 0.8, -44), (s * x, 28, -44), 2, 'buff', 8)
            cyl((s * x, 28, -44), (s * x, 37, -44), 2.4, 'marble', 8, 0.1)
        arch(s * 46, 21.8, -44.2, 5, 5.6, 'n', 'window')
    block(0, 0.8, -8, 78, 23, 18, 'buff')
    for f in range(3):
        arches(14, -36, 36, 2 + f * 6.8, -17, 3.6, 5.2, 'n', 'window')
        block(0, 7.6 + f * 6.8, -17.5, 76, 0.5, 1.4, 'marble')
    for s in (-1, 1):
        block(s * 25, 0.8, -14, 13, 30, 14, 'buff')
        mesh('gable', [(s * 25 + a, y, z) for z in (-21, -7) for a, y in ((-6.5, 30.8), (0, 38), (6.5, 30.8))], [(0, 1, 2), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], 'tile', smooth=False)
        cyl((s * 25, 23, -21), (s * 25, 23, -21.5), 3, 'white', 18)
        for x in (18.5, 31.5):
            cyl((s * x, 0.8, -21), (s * x, 33, -21), 1.3, 'buff', 8)
            cyl((s * x, 33, -21), (s * x, 40, -21), 1.7, 'marble', 8, 0.1)
    # The eight-ribbed dome over the stair, with the figure of Progress
    block(0, 0.8, -10, 23, 34, 23, 'buff')
    arch(0, 1, -21.6, 9, 13)
    for y in (17, 25):
        arches(3, -9, 9, y, -21.5, 3.6, 6, 'n', 'window')
    for x in (-1, 1):
        for z in (-1, 1):
            cyl((x * 11, 0.8, -10 + z * 11), (x * 11, 41, -10 + z * 11), 1.9, 'buff', 8)
            cyl((x * 11, 41, -10 + z * 11), (x * 11, 51, -10 + z * 11), 2.3, 'marble', 8, 0.1)
    cyl((0, 34, -10), (0, 44, -10), 10, 'buff', 8)
    dome(0, 43, -10, 9.8, 'concrete', 8, 1.0, None, 1.25)
    cyl((0, 57, -10), (0, 62, -10), 1.6, 'marble', 8)
    lathe((0, 62, -10), (0, 68, -10), [(0, 0.9), (3, 0.7), (4.4, 0.5), (5, 0)], 'marble', 6)
    # The sheds over the platforms
    for x in (-24, 0, 24):
        mesh('shed', [(x + a, y, z) for z in (4, 118) for a, y in ((-12, 9), (0, 14), (12, 9), (12, 0), (-12, 0))], [(0, 1, 2, 3, 4), (5, 6, 7, 8, 9), (0, 1, 6, 5), (1, 2, 7, 6), (2, 3, 8, 7), (4, 0, 5, 9)], 'concrete', smooth=False)
    return opts()


def bahu_fort():
    _fort(118, 118, 11, 'buff', 3)
    # The temple of Kali within
    block(18, 0, -14, 14, 9, 14, 'marble')
    spire(18, 9, -14, 9, 12, 'marble')
    flag(-30, 11, 0, 20, 'india', 7)
    return opts()


def poonch_fort():
    _fort(100, 82, 12, 'pink', 2, True, 7)
    for x in (-1, 1):
        for z in (-1, 1):
            dome(x * 50, 14, z * 41, 5.5, 'concrete', 12)
    return opts()


def raghunath_temple():
    ground(78, 72, 1, 'paving')
    for x in (-1, 1):
        block(x * 35, 1, 0, 6, 5.5, 66, 'buff')
        arches(11, -30, 30, 1.2, x * 32, 3.4, 4, 'w' if x > 0 else 'e')
    for z in (-32, 32):
        block(0, 1, z, 70, 5.5, 5, 'buff')
    block(0, 1, -33, 13, 10, 8, 'buff')
    arch(0, 1, -37, 5, 7)
    spire(0, 11, -33, 7, 9, 'buff')
    block(0, 1, 4, 19, 8, 24, 'buff')
    arches(3, -8, 8, 1.2, -8, 4, 6)
    spire(0, 9, 8, 14, 18, 'gold')
    for i, (x, z) in enumerate(((-20, -14), (20, -14), (-20, 5), (20, 5), (-20, 22), (20, 22))):
        block(x, 1, z, 10, 6, 10, 'buff')
        arch(x + (5 if x < 0 else -5), 1.2, z, 3, 4.4, 'e' if x < 0 else 'w')
        spire(x, 7, z, 8.4, 11, 'gold' if i % 3 == 0 else 'marble')
    return opts()


def clock_tower_srinagar():
    y, w = _clock(20, 6, 'marble', 'brick', 4, None)
    mesh('roof', [(-w * 0.7, y, -w * 0.7), (w * 0.7, y, -w * 0.7), (w * 0.7, y, w * 0.7), (-w * 0.7, y, w * 0.7), (0, y + 4.4, 0)], [(0, 1, 2, 3), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], 'tile', smooth=False)
    flag(0, y + 3, 0, 6, 'india', 2.6)
    return opts(512)


def charar_e_sharif():
    # A Kashmiri shrine: carved timber, tiers of green roof and one tall spire.
    ground(72, 66, 1.6, 'paving')
    ground(40, 40, 3, 'marble')
    def roof(y, w, h, k):
        return loft([[(a * q, yy, b * q) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for yy, q in ((y, w), (y + 0.5, w), (y + h, w * k))], 'green')
    block(0, 3, 0, 29, 9, 29, 'wood')
    for d, s in (('n', -1), ('s', 1), ('w', -1), ('e', 1)):
        arches(7, -14, 14, 3.4, s * 14.6, 3, 6.4, d, 'window')
    roof(12, 19, 4.6, 0.62)
    block(0, 16, 0, 17, 4.6, 17, 'wood')
    for d, s in (('n', -1), ('s', 1), ('w', -1), ('e', 1)):
        arches(5, -8, 8, 16.6, s * 8.6, 2, 3, d, 'window')
    roof(20.6, 11.6, 4, 0.5)
    block(0, 24, 0, 7, 4, 7, 'wood')
    roof(28, 5, 2, 0.6)
    lathe((0, 29.5, 0), (0, 42, 0), [(0, 2.8), (3, 1.5), (9, 0.4), (12, 0)], 'green', 8)
    cyl((0, 40, 0), (0, 44, 0), 0.16, 'gold', 5)
    return opts()


def kargil_memorial():
    # A path between flags to a wall of names in pink sandstone below the mountains.
    ground(120, 170, 0.8, 'paving', z=-20)
    block(0, 0.8, 40, 46, 5, 3, 'pink')
    block(0, 0.8, 38, 34, 3.4, 0.4, 'gold')
    for s in (-1, 1):
        block(s * 28, 0.8, 34, 14, 5, 3, 'pink')
        for i in range(8):
            flag(s * 6, 0.8, -88 + i * 13, 7, 'india', 2.2)
        block(s * 42, 0.8, 0, 14, 5, 26, 'pink')
        prism([(-13, 5.8), (0, 9), (13, 5.8)], s * 42 - 8, s * 42 + 8, 'tile', 0)
        block(s * 12, 0.8, -100, 5, 9, 4, 'pink')
    block(0, 9.8, -100, 32, 2, 5, 'pink')
    block(0, 0.8, 18, 9, 2.4, 9, 'marble')
    block(0, 3.2, 18, 4.4, 1, 4.4, 'black')
    cyl((0, 4, 18), (0, 7.4, 18), 0.16, 'steel', 6)
    flag(0, 0.8, 56, 30, 'india', 11)
    return opts()


def longewala_memorial():
    ground(110, 90, 0.8, 'buff')
    block(0, 0.8, 22, 34, 5.5, 2, 'pink')
    block(0, 2, 20.9, 26, 3, 0.2, 'black')
    for s in (-1, 1):
        block(s * 20, 0.8, 22, 4, 8, 4, 'pink')
        # Captured tanks on plinths
        block(s * 24, 0.8, -10, 9, 1.6, 12, 'marble')
        n = len(PARTS)
        block(s * 24, 2.9, -10, 3.4, 1.0, 6.4, 'olive')
        for a in (-1, 1):
            block(s * 24 + a * 1.35, 2.4, -10, 0.6, 0.9, 6.6, 'dark')
        lathe((s * 24, 3.9, -10), (s * 24, 5, -10), [(0, 1.35), (0.5, 1.25), (0.9, 0.7), (0.9, 0)], 'olive', 12)
        rod((s * 24, 4.3, -11), (s * 24, 4.6, -16.4), 0.09, 'olive', 6)
    # Sandbags round the old post
    lathe((-30, 0, 20), (-30, 2, 20), [(0, 7), (1.9, 6.4), (1.9, 5), (0.9, 5)], 'sand', 14)
    flag(0, 0.8, 34, 26, 'india', 9)
    return opts(512)


def koteshwar_temple():
    # The westernmost temple of India, on a rock above the creek.
    ground(46, 74, 3, 'buff')
    for x in (-1, 1):
        block(x * 22, 3, 0, 1.4, 2, 72, 'buff')
    block(0, 3, 14, 14, 9, 14, 'buff')
    spire(0, 12, 14, 13, 17, 'pink')
    block(0, 3, -2, 15, 7, 18, 'buff')
    arches(3, -9, 5, 3.2, 7.5, 3.4, 5, 'e')
    arches(3, -9, 5, 3.2, -7.5, 3.4, 5, 'w')
    arch(0, 3.2, -11, 4.4, 5.6)
    dome(0, 10, -2, 6.6, 'pink', 16, 1.0, 'gold', 0.75)
    block(0, 3, -32, 12, 8, 3, 'buff')
    arch(0, 3.2, -33.6, 4.6, 6.4)
    flag(12, 3, 14, 24, 'india', 3)
    return opts()


NAMES = ['faisal_mosque', 'pakistan_monument', 'parliament_islamabad', 'centaurus', 'badshahi_mosque', 'minar_e_pakistan', 'lahore_fort', 'wagah_gate',
         'mazar_e_quaid', 'habib_bank_plaza', 'teen_talwar', 'clock_tower_sialkot', 'mangla_fort', 'india_gate', 'red_fort', 'qutub_minar', 'lotus_temple',
         'rashtrapati_bhavan', 'jama_masjid_delhi', 'humayuns_tomb', 'akshardham', 'golden_temple', 'gateway_of_india', 'taj_hotel', 'sea_link', 'csmt',
         'bahu_fort', 'poonch_fort', 'raghunath_temple', 'clock_tower_srinagar', 'charar_e_sharif', 'kargil_memorial', 'longewala_memorial', 'koteshwar_temple']
