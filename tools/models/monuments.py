"""Monuments of Pakistan and India for the maps of the real cities, built from published dimensions and photographs.

The front of each looks towards -z, and its foundation goes a little into the ground, because no city is quite level.
"""
import random
from kit import *
from kit import PAINTS as _P

_P.update({
    'marble': ((0.74, 0.72, 0.67), 0.45, 0.0, False), 'redstone': ((0.33, 0.115, 0.07), 0.8, 0.0, False), 'buff': ((0.5, 0.39, 0.25), 0.8, 0.0, False),
    'concrete': ((0.5, 0.49, 0.46), 0.8, 0.0, False), 'gold': ((0.86, 0.5, 0.1), 0.35, 0.15, False), 'shade': ((0.08, 0.072, 0.065), 0.8, 0.0, False),
    'window': ((0.05, 0.075, 0.09), 0.2, 0.0, False), 'brick': ((0.3, 0.1, 0.06), 0.85, 0.0, False), 'pink': ((0.55, 0.33, 0.22), 0.75, 0.0, False),
    'granite': ((0.27, 0.13, 0.09), 0.5, 0.0, False), 'pool': ((0.03, 0.12, 0.14), 0.1, 0.0, False), 'green': ((0.03, 0.17, 0.07), 0.6, 0.0, False),
    'saffron': ((0.8, 0.25, 0.03), 0.6, 0.0, False), 'black': ((0.03, 0.03, 0.035), 0.5, 0.0, False), 'paving': ((0.4, 0.33, 0.26), 0.85, 0.0, False),
    'lawn': ((0.135, 0.165, 0.05), 0.95, 0.0, False), 'leaf': ((0.05, 0.085, 0.022), 0.95, 0.0, False), 'asphalt': ((0.09, 0.088, 0.085), 0.9, 0.0, False),
    'tile': ((0.4, 0.09, 0.05), 0.7, 0.0, False), 'cyan': ((0.12, 0.3, 0.36), 0.15, 0.2, False), 'copper': ((0.2, 0.3, 0.2), 0.6, 0.0, False), 'blue': ((0.03, 0.3, 0.48), 0.1, 0.0, False), 'cream': ((0.56, 0.47, 0.34), 0.75, 0.0, False),
    'terracotta': ((0.36, 0.17, 0.105), 0.75, 0.0, False), 'pinkstone': ((0.47, 0.35, 0.28), 0.8, 0.0, False), 'nightglass': ((0.02, 0.045, 0.085), 0.12, 0.2, False),
    'courtstone': ((0.36, 0.185, 0.135), 0.85, 0.0, False), 'buffstone': ((0.42, 0.235, 0.165), 0.85, 0.0, False), 'minarstone': ((0.5, 0.47, 0.37), 0.75, 0.0, False), 'tileblue': ((0.07, 0.17, 0.27), 0.4, 0.0, False),
    'paleglass': ((0.2, 0.23, 0.26), 0.3, 0.1, False), 'greystone': ((0.36, 0.33, 0.28), 0.8, 0.0, False), 'darkstone': ((0.2, 0.185, 0.165), 0.85, 0.0, False),
    'ochre': ((0.31, 0.155, 0.05), 0.85, 0.0, False), 'maroon': ((0.2, 0.042, 0.036), 0.8, 0.0, False), 'tin': ((0.36, 0.38, 0.37), 0.5, 0.1, False), 'darkwood': ((0.055, 0.035, 0.025), 0.7, 0.0, False), 'fortstone': ((0.4, 0.24, 0.16), 0.85, 0.0, False), 'rosewall': ((0.36, 0.13, 0.1), 0.8, 0.0, False),
    'towerglass': ((0.13, 0.18, 0.235), 0.6, 0.0, False), 'brownstone': ((0.36, 0.235, 0.145), 0.85, 0.0, False), 'patina': ((0.105, 0.125, 0.115), 0.55, 0.1, False), 'slate': ((0.09, 0.11, 0.135), 0.4, 0.2, False), 'steelroof': ((0.27, 0.29, 0.31), 0.35, 0.3, False), 'ochrestone': ((0.36, 0.25, 0.15), 0.9, 0.0, False), 'templestone': ((0.235, 0.21, 0.175), 0.9, 0.0, False), 'shingle': ((0.19, 0.2, 0.185), 0.6, 0.1, False), 'teal': ((0.07, 0.165, 0.125), 0.6, 0.0, False), 'gilt': ((0.5, 0.36, 0.13), 0.45, 0.1, False),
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

def outline(pts, y0, y1, mat, x=0, z=0):
    """The mapped outline of a building, pulled up from y0 to y1."""
    n = len(pts)
    v = [(x + a, y, z + b) for y in (y0, y1) for a, b in pts]
    return mesh('outline', v, [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat, smooth=False)


def pergola(x0, x1, z0, z1, y, mat='white', step=5.2, h=4.6):
    """A walk under a grid of beams, dark below."""
    block((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.25, z1 - z0, 'shade')
    nx, nz = max(2, round((x1 - x0) / step)), max(2, round((z1 - z0) / step))
    for i in range(nx + 1):
        block(lerp(x0, x1, i / nx), y + h - 0.9, (z0 + z1) / 2, 0.8, 0.9, z1 - z0, mat)
    for i in range(nz + 1):
        block((x0 + x1) / 2, y + h - 0.95, lerp(z0, z1, i / nz), x1 - x0, 0.9, 0.8, mat)
    # Posts along the longer sides only
    if x1 - x0 > z1 - z0:
        for i in range(0, nx + 1, 2):
            for z in (z0, z1):
                block(lerp(x0, x1, i / nx), y, z, 0.8, h - 0.5, 0.8, mat)
    else:
        for i in range(0, nz + 1, 2):
            for x in (x0, x1):
                block(x, y, lerp(z0, z1, i / nz), 0.8, h - 0.5, 0.8, mat)


def bands(x, z, w, d, y0, floors, storey, wall='white', glass='window', share=0.45):
    """Storeys of white parapet and set-back strip windows, on all four sides."""
    for f in range(floors):
        y = y0 + f * storey
        block(x, y, z, w - 3, storey * share, d - 3, glass)
        block(x, y + storey * share, z, w, storey * (1 - share), d, wall)


# The outline of the terraces, from Overture Maps (OpenStreetMap contributors, ODbL)
FAISAL = [(-55, -30), (-55, 64), (-52, 79), (52, 80), (55, 77), (57, -31), (65, -24), (65, -17), (77, -17), (83, -20), (83, -61), (78, -61), (78, -80), (53, -80), (54, -130), (78, -130), (84, -137), (83, -177), (72, -183), (72, -189), (14, -189), (10, -205), (-2, -205), (-9, -189), (-66, -189), (-73, -179), (-78, -179), (-79, -29), (-73, -23), (-60, -25)]


def faisal_mosque():
    # The hall is a tent of eight folded concrete slopes on four girders, with the minarets at their feet. The court with
    # its pool lies in front, on the same terrace, and walks under beams run around both.
    court, C = 8, 24
    outline(FAISAL, -7, court - 1.2, 'concrete')
    outline(FAISAL, court - 1.2, court, 'white')
    for i in range(24):
        # The arcade in the side of the terrace
        for x, z0 in ((-55.6, -20), (55.6, -20)):
            block(x, 1.5, z0 + i * 4.1, 0.6, 4.2, 2.4, 'shade')
    block(0, court, -100, 100, 0.12, 128, 'marble')
    q, top, gable = 35, court + 40, court + 15
    P = [(-q, court, C - q), (q, court, C - q), (q, court, C + q), (-q, court, C + q)]
    G = [(0, gable, C - q - 5), (q + 5, gable, C), (0, gable, C + q + 5), (-q - 5, gable, C)]
    apex = (0, top, C)
    toward = lambda p, r, t: tuple(lerp(p[j], r[j], t) for j in range(3))
    for i in range(4):
        a, b, g = P[i], P[(i + 1) % 4], G[i]
        m = ((a[0] + b[0]) / 2, court, (a[2] + b[2]) / 2)
        for c in (a, b):
            # Each slope stops short of the girder, where a strip of glass runs from the ground to the top
            c1, ap = toward(c, m, 0.09), toward(apex, g, 0.04)
            low = lambda p: (p[0] * 0.95, p[1] - 1.5, C + (p[2] - C) * 0.95)
            v = [c1, g, ap]
            mesh('fold', v + [low(p) for p in v], [(0, 1, 2), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], 'white', smooth=False)
            # The gable wall under it: tall ribs before dark glass, leaning in towards the middle
            for k in range(7):
                t = (k + 0.6) / 7
                foot, head = toward(c1, m, t), toward(c1, g, t)
                rod(toward(foot, (0, court, C), 0.02), toward(head, foot, 0.04), 0.45, 'white', 4)
        n = lambda p: toward(p, (0, p[1], C), 0.06)
        mesh('glass', [n(a), n(b), n(g), (0, court + 3, C)], [(0, 1, 2), (0, 1, 3), (1, 2, 3), (2, 0, 3)], 'window', smooth=False)
        # The girder and the skylight beside it
        o = (a[0] * 1.03, court, C + (a[2] - C) * 1.03)
        s = (-0.7, 0.7) if a[0] * (a[2] - C) > 0 else (0.7, 0.7)
        mesh('girder', [(o[0] - s[0], o[1], o[2] - s[1]), (o[0] + s[0], o[1], o[2] + s[1]), (s[0], top + 0.4, C + s[1]), (-s[0], top + 0.4, C - s[1]), (o[0] - s[0], o[1] - 1, o[2] - s[1]), (o[0] + s[0], o[1] - 1, o[2] + s[1]), (s[0], top - 2.6, C + s[1]), (-s[0], top - 2.6, C - s[1])],
             [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'white', smooth=False)
        w = 3.1
        e = (-w * 0.7, w * 0.7) if a[0] * (a[2] - C) > 0 else (w * 0.7, w * 0.7)
        mesh('skylight', [(a[0] - e[0], court, a[2] - e[1]), (a[0] + e[0], court, a[2] + e[1]), (e[0] * 0.6, top - 1.5, C + e[1] * 0.6), (-e[0] * 0.6, top - 1.5, C - e[1] * 0.6)], [(0, 1, 2, 3)], 'window', smooth=False)
    cyl((0, top, C), (0, top + 6, C), 0.3, 'gold', 6)
    lathe((0, top + 5, C), (0, top + 9, C), [(0, 0), (0.8, 1.2), (1.6, 0)], 'gold', 8)
    # Minarets 88 m high: a square shaft with a deep groove in each side, which ends in a needle
    for x in (-1, 1):
        for z in (-1, 1):
            cx, cz = x * 41.5, C + z * 41.5
            block(cx, -5, cz, 10, court + 6.5, 10, 'white')
            ring = lambda y, w, deep: [(cx + a * w, y, cz + b * w) for a, b in ((-1, -1), (-0.28, -1), (-0.28, -deep), (0.28, -deep), (0.28, -1), (1, -1), (1, -0.28), (deep, -0.28), (deep, 0.28), (1, 0.28), (1, 1), (0.28, 1), (0.28, deep), (-0.28, deep), (-0.28, 1), (-1, 1), (-1, 0.28), (-deep, 0.28), (-deep, -0.28), (-1, -0.28))]
            loft([ring(court + 1, 2.9, 0.72), ring(court + 55, 2.1, 0.72), ring(court + 55.1, 2.1, 0.98), ring(court + 57, 2.1, 0.98)], 'white')
            loft([ring(court + 57, 1.75, 0.98), ring(court + 60, 1.75, 0.98), ring(court + 60.1, 2.05, 0.98), ring(court + 62, 1.95, 0.98), ring(court + 79, 0.12, 0.98)], 'white')
            cyl((cx, court + 78, cz), (cx, court + 82, cz), 0.14, 'gold', 5)
    # The walks: around the hall, then around the court
    for x in (-1, 1):
        pergola(min(x * 46.5, x * 54), max(x * 46.5, x * 54), -16, 62, court, step=4.2, h=3.4)
        pergola(min(x * 64, x * 77), max(x * 64, x * 77), -176, -138 if x > 0 else -34, court)
    pergola(-30, 30, 66, 78, court, step=4.6, h=3.4)
    pergola(-30, 30, -28, -18, court, step=4.6, h=3.4)
    pergola(-64, 64, -188, -170, court)
    pergola(56, 76, -78, -62, court)
    pergola(-14, 14, -169, -158, court)
    # The pool: a white eight-sided rim around blue water, with a square fountain in it
    eight = lambda r: [(2 + r * math.cos(math.radians(22.5 + 45 * i)), -100 + r * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]
    outline(eight(20), court, court + 0.7, 'white')
    outline(eight(17.6), court + 0.7, court + 0.95, 'blue')
    block(1, court + 0.9, -100, 12, 0.5, 12, 'white')
    block(1, court + 1.4, -100, 9.5, 0.2, 9.5, 'blue')
    for x, z, w in ((61, -158, 11), (26, -159, 11), (-55, -160, 11), (-51, -54, 6), (-50, -101, 12), (-50, -130, 6)):
        block(x, court, z, w + 1.6, 0.6, w + 1.6, 'white')
        block(x, court + 0.6, z, w, 0.1, w, 'shade')
    # The long pool beside the hall, and the round one at the foot of the stairs
    block(-68, -6, 26, 17, 9.4, 62, 'white')
    block(-68, 3.4, 26, 14, 0.15, 58, 'blue')
    for i in range(10):
        block(80 + i * 1.3, -6, -40, 1.4, 13.6 - i * 0.75, 30, 'marble')
    cyl((103, -6, -40), (103, 1.2, -40), 11, 'white', 22)
    cyl((103, 1.2, -40), (103, 1.35, -40), 9.4, 'blue', 22)
    return opts()


def petal(at, half, r, y, thick, seg):
    """A petal of brown granite with a pale panel on both faces."""
    shell(at, half, r, y, 'terracotta', thick, seg, 3.4)
    m = len(r)
    for off in (0.3, -thick - 0.1):
        rr, yy = [], []
        for i in range(m - 1):
            # Square to the curve, so that the panel lies on the granite all the way up
            j = max(i - 1, 0)
            dr, dy = r[i + 1] - r[j], y[i + 1] - y[j]
            l = math.hypot(dr, dy)
            rr.append(r[i] + dy / l * off)
            yy.append(y[i] - dr / l * off + (0.05 if i == 0 else 0))
        # A petal has its thickness level, not square to the curve: near the top the inner panel has to sink with it
        shell(at, half - 5, rr, yy, 'cream', 0.25, seg, 3.4)


def pakistan_monument():
    # Four great petals for the provinces close over a star of black granite, with three small ones between them. They
    # stand at one end of an oval terrace, open towards the museum at its other end.
    oval = lambda a, b, z, n=36: [(a * math.sin(2 * math.pi * i / n), z + b * math.cos(2 * math.pi * i / n)) for i in range(n)]
    outline(oval(62, 72, -78), -7, 1.6, 'terracotta')
    outline(oval(60.5, 70.5, -78), 1.6, 1.9, 'pinkstone')
    outline(oval(49, 58, -78), 1.9, 2.2, 'lawn')
    block(0, 1.2, -80, 26, 1.8, 112, 'pinkstone')
    block(0, 1.2, -62, 96, 1.4, 9, 'pinkstone')
    for i in range(5):
        block(0, 2.4, -36 - i * 13, 9, 1.0, 5, 'terracotta')
        block(0, 3.4, -36 - i * 13, 7.6, 0.1, 3.8, 'pool' if i % 2 else 'leaf')
    # The five-pointed terrace of the monument itself
    star = [((31 if i % 2 == 0 else 24) * math.sin(math.pi * i / 5), (31 if i % 2 == 0 else 24) * math.cos(math.pi * i / 5)) for i in range(10)]
    outline(star, -7, 4.6, 'terracotta')
    outline([(x * 0.97, z * 0.97) for x, z in star], 4.6, 5, 'pinkstone')
    for i in range(6):
        block(0, -2, -27 - i * 1.3, 22, 6.6 - i * 0.62, 1.4, 'pinkstone')
    for at in (76, 141, 219, 284):
        petal(math.radians(at), 31, [19.5, 20.4, 20.6, 19.6, 17.2, 13.4, 8.6, 3.0], [5, 9, 13, 17, 20.6, 23.6, 25.6, 26.6], 1.1, 8)
    for at in (108, 180, 252):
        petal(math.radians(at), 17, [16.4, 17, 17, 15.8, 13.2, 9.4], [5, 8.5, 12, 15.2, 18, 20], 0.8, 5)
    lathe((0, 24.4, 0), (0, 28, 0), [(0, 3.4), (2.6, 3.2), (3.2, 2.2), (3.4, 0)], 'terracotta', 10)
    cyl((0, 5, 0), (0, 5.5, 0), 8.5, 'grey', 20)
    cyl((0, 5.5, 0), (0, 5.8, 0), 6.6, 'pool', 20)
    tip = [((3.6 if i % 2 == 0 else 1.5) * math.sin(math.pi * i / 5), (3.6 if i % 2 == 0 else 1.5) * math.cos(math.pi * i / 5)) for i in range(10)]
    mesh('star', [(x, 5.6, z) for x, z in tip] + [(0, 14, 0)], [tuple(range(10))] + [(i, (i + 1) % 10, 10) for i in range(10)], 'black', smooth=False)
    # The museum, and the round terrace with arches behind the monument
    outline([(5, -80), (13, -114), (22, -127), (13, -139), (3, -145), (-11, -145), (-20, -135), (-23, -82), (-10, -78)], 1, 11, 'cream')
    outline([(4, -84), (9, -112), (10, -134), (-8, -140), (-17, -130), (-19, -86)], 11, 13.5, 'pinkstone')
    lathe((-4, 13, -112), (-4, 18, -112), [(0, 9), (2, 8), (4, 4.6), (5, 0)], 'terracotta', 14)
    cyl((0, -7, 58), (0, 1.8, 58), 19, 'pinkstone', 28)
    for i in range(28):
        a = 2 * math.pi * i / 28
        cyl((18 * math.sin(a), 1.8, 58 + 18 * math.cos(a)), (18 * math.sin(a), 5.2, 58 + 18 * math.cos(a)), 0.45, 'terracotta', 5)
    lathe((0, 5, 58), (0, 6, 58), [(0, 18.8), (0.9, 18.8), (0.9, 17.4), (0, 17.4)], 'terracotta', 28)
    return opts()


def parliament_islamabad():
    # Long white bands of parapet over strip windows, and a tall blank block in the middle of the front.
    ground(122, 119, 1.2, 'marble')
    block(0, 1.2, 0, 116, 1.2, 113, 'marble')
    bands(0, 0, 112, 109, 2.4, 4, 4.3)
    bands(0, 6, 92, 84, 19.6, 1, 4.6)
    block(0, 2.4, -44, 47, 32, 26, 'white')
    for x in (-1, 1):
        # Light wells, and the solar panels that cover most of the roof
        block(x * 35, 24.1, 4, 13, 0.25, 22, 'shade')
        for z, d in ((-26, 14), (28, 16)):
            for i in range(4):
                block(x * (28 + i * 5), 24.3, z, 3.6, 0.35, d, 'slate')
        for i in range(8):
            block(x * 51, 19.9, -44 + i * 12.5, 7, 0.35, 9.5, 'slate')
    block(0, 34.4, -44, 45, 0.5, 24, 'marble')
    # Its entrance: a deep porch on slim piers
    block(0, 2.4, -58.5, 47, 6.5, 6, 'shade')
    block(0, 8.4, -60, 52, 2.2, 11, 'white')
    for i in range(9):
        block(-24 + i * 6, 2.4, -64.6, 1.1, 6.2, 1.1, 'white')
    for s in (-1, 1):
        for i in range(9):
            # The fins between the windows of the wings
            block(s * (27 + i * 3.6), 2.4, -54.8, 0.6, 17.2, 0.9, 'white')
    # The chambers of the two houses rise a little over the roof
    cyl((-24, 24, 20), (-24, 28, 20), 15, 'white', 8)
    cyl((24, 24, 20), (24, 28, 20), 15, 'white', 8)
    block(0, 24, 8, 30, 3.4, 40, 'concrete')
    flag(0, 34.9, -44, 14, 'pakistan', 6)
    for i in range(7):
        block(0, 0.2 + i * 0.16, -66.5 - (7 - i) * 1.1, 60, 0.3, 1.3, 'marble')
    return opts()


SUPREME = [(-41, 91), (43, 92), (41, 45), (62, 44), (62, -11), (34, -12), (33, -35), (42, -49), (62, -49), (63, -82), (-66, -87), (-65, -49), (-44, -50), (-28, -32), (-28, -12), (-60, -13), (-60, 47), (-42, 46)]


def wedge(x0, x1, z0, z1, y, ya, yb, mat='white', along='x'):
    """A blank block with a slanting top: ya high at its first end, yb at its other."""
    h = [ya, yb, yb, ya] if along == 'x' else [ya, ya, yb, yb]
    v = [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
    v += [(p[0], h[i], p[2]) for i, p in enumerate(v)]
    return mesh('wedge', v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, smooth=False)


def supreme_court_islamabad():
    # Kenzo Tange's court: blank white blocks with slanting tops around a portal whose ceiling steps down towards the door.
    outline([(x * 1.03, z * 1.03) for x, z in SUPREME], -7, 1, 'marble')
    outline(SUPREME, 1, 7, 'white')
    for x in (-55, 53):
        # The two low wings beside the stairs, with a pointed niche in each blank wall
        block(x, 7, -67, 21, 12, 36, 'white')
        arch(x, 8.5, -85.3, 5.5, 8, 'n', 'marble', 0.6)
        for z in (-80, -72, -64, -56):
            arch(x + (-10.7 if x < 0 else 10.7), 8.5, z, 4, 7, 'w' if x < 0 else 'e', 'marble', 0.4)
    for i in range(12):
        block(0, 1, -84 + i * 2.2, 84 - i * 3, 0.9 + i * 0.5, 2.4, 'marble')
    for s in (-1, 1):
        for i in range(6):
            block(s * (20 + i * 3.9), 2.2, -50.6, 2.2, 4.4, 1.2, 'window')
    # Left and right of the portal
    wedge(-44, -26, -46, -8, 7, 30, 34)
    wedge(-27, -13, -51, -6, 7, 47, 39)
    wedge(16, 27, -48, -6, 7, 33, 35)
    wedge(26, 43, -51, -12, 7, 39, 43)
    block(-26.5, 9, -47, 1.0, 22, 3, 'shade')
    block(26.5, 9, -49, 1.0, 22, 3, 'shade')
    # The portal: beams across the ceiling, each deeper in and lower
    for i in range(10):
        z = -49 + i * 3.4
        block(1.5, 32.5 - i * 1.9, z, 29, 1.5, 1.5, 'white')
        for s in (-1, 1):
            block(1.5 + s * (14.4 - i * 0.65), 7, z, 1.1, 26.5 - i * 1.9, 1.5, 'white')
    block(1.5, 33.6, -30, 31, 1.4, 42, 'white')
    block(1.5, 7, -14, 27, 14, 1, 'shade')
    block(1.5, 7, -16.5, 10, 13.5, 3, 'white')
    arch(1.5, 7, -18.1, 5.6, 10.5, 'n', 'shade', 0.3)
    # The great hall behind it, under a slanting roof of green copper louvres
    block(-1, 7, 18, 60, 27, 54, 'white')
    wedge(-24, 22, -8, 40, 34, 36, 50, 'white', 'z')
    for i in range(13):
        z = -6.5 + i * 3.6
        block(-1, 36 + (z + 8) / 48 * 14, z, 44, 1.1, 1.2, 'copper')
    for x, w, h in ((-46, 28, 19), (46, 32, 21)):
        wedge(x - w / 2, x + w / 2, -11, 45, 7, h + (3 if x < 0 else 0), h + (0 if x < 0 else 3))
        for i in range(8):
            block(x + (w / 2 if x > 0 else -w / 2), 9, -7 + i * 6.8, 0.8, 9, 2.4, 'window')
    bands(1, 68, 83, 45, 7, 3, 4.6)
    flag(1.5, 35, -46, 14, 'pakistan', 5.5)
    return opts()


def aiwan_e_sadr():
    # The President's house: tall white tiers behind close-set fins, each under the wide slab of a roof.
    ground(191, 100, 1, 'marble')
    y = 1
    for w, d, h, over, step in ((180, 88, 12, 3.5, 5.2), (118, 66, 8, 1, 5.5), (98, 56, 10.5, 4, 3.6), (72, 42, 5.5, 5, 7)):
        block(0, y, 4, w - 5, h, d - 5, 'window' if h != 8 else 'white')
        for k in range(int(w / step)):
            x = -w / 2 + step / 2 + k * step
            for s in (-1, 1):
                block(x, y, 4 + s * (d / 2 - 1.2), step * (0.42 if h != 8 else 0.7), h, 2.2, 'white')
        for k in range(int(d / step)):
            z = 4 - d / 2 + step / 2 + k * step
            for s in (-1, 1):
                block(s * (w / 2 - 1.2), y, z, 2.2, h, step * (0.42 if h != 8 else 0.7), 'white')
        block(0, y + h, 4, w + over * 2, 1.5, d + over * 2, 'white')
        y += h + 1.5
    block(0, y, 4, 40, 4, 24, 'white')
    block(0, y + 4, 4, 22, 3, 14, 'cream')
    # The porch on the garden side
    block(0, 1, -47, 34, 10, 10, 'white')
    for i in range(5):
        arch(-13 + i * 6.5, 1, -52.1, 4.6, 8.4, 'n', 'shade', 0.3)
    flag(0, y + 7, 4, 11, 'pakistan', 5)
    return opts()


def centaurus():
    # Three slabs of dark blue glass with pale balconies up their ends, over a mall under one wave of a roof.
    ground(184, 84, 1, 'paving')
    n = 48
    roof = lambda x: 23 + 6.5 * math.cos((x - 28) / 88 * 2 * math.pi * 1.0)
    xs = [-88 + 176 * i / n for i in range(n + 1)]
    for z0, z1, mat, lift in ((-34, 37, 'gilt', -1.5), (-39, 40, 'steelroof', 0)):
        top = [(x, roof(x) + lift, z) for z in (z0, z1) for x in xs]
        low = [(x, (1 if mat == 'gilt' else roof(x) - 1.6), z) for z in (z0, z1) for x in xs]
        m = n + 1
        f = [(i, i + 1, m + i + 1, m + i) for i in range(n)] + [(2 * m + i, 2 * m + i + 1, 3 * m + i + 1, 3 * m + i) for i in range(n)]
        for o in (0, m):
            f += [(o + i, o + i + 1, 2 * m + o + i + 1, 2 * m + o + i) for i in range(n)]
        f += [(0, m, 3 * m, 2 * m), (n, m + n, 3 * m + n, 2 * m + n)]
        mesh('mall', top + low, f, mat, smooth=False)
    for i in range(3):
        block(-58 + i * 58, 1, -34.4, 13, 15, 1.4, 'window')
    for i in range(20):
        # The dark joints in the golden lattice of the front
        x = -84 + i * 8.8
        block(x, 1, -34.3, 0.7, roof(x) - 3, 0.9, 'window')
    for y in (6, 11):
        block(0, y, -34.3, 174, 1.3, 0.8, 'window')
    for x in (72, 14.5, -38.5):
        zc, W, L = 6, 11.4, 27
        k = 10
        def ring(y, w=1.0, l=1.0):
            # Bowed glass on the long sides, square ends
            side = [(1 - 0.22 * (2 * i / k - 1) ** 2, 2 * i / k - 1) for i in range(k + 1)]
            return [(x + a * W * w, y, zc + b * (L - 4) * l) for a, b in side] + [(x - a * W * w, y, zc - b * (L - 4) * l) for a, b in side]
        loft([ring(20), ring(101)], 'nightglass')
        for f in range(26):
            y = 24 + f * 2.95
            loft([ring(y, 1.012, 1.0), ring(y + 0.45, 1.012, 1.0)], 'slate')
        loft([ring(101, 1.03, 1.0), ring(110, 1.03, 1.0)], 'steelroof')
        for s in (-1, 1):
            z = zc + s * (L - 2.4)
            block(x, 20, z, 13.5, 86, 5.2, 'shade')
            for f in range(28):
                block(x, 22 + f * 3.0, z + s * 0.5, 15.4, 1.5, 6, 'cream')
            for a in (-1, 1):
                block(x + a * 7.3, 20, z + s * 0.2, 1.2, 86, 5.6, 'cream')
            block(x, 106, z, 15, 3, 5.6, 'cream')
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
    y = 6
    ground(172, 170, y - 0.6, 'courtstone', z=-17)
    # The court wall: cells behind arches inside, blind arches and small windows outside
    for x in (-1, 1):
        block(x * 84, -7, -18, 6, 19.5, 170, 'buffstone')
        arches(22, -96, 58, y, x * 81, 4.4, 4.8, 'w' if x > 0 else 'e')
        for i in range(18):
            block(x * 87.05, y + 1.5, -96 + i * 9.4, 0.3, 2.2, 1.6, 'shade')
    block(0, -7, 65.5, 172, 19.5, 6, 'buffstone')
    for x in (-1, 1):
        block(x * 48, -7, -102, 76, 19.5, 6, 'buffstone')
        arches(8, x * 14, x * 82, y, -99, 4.4, 4.8, 's')
        for i in range(8):
            block(x * (17 + i * 8.6), y + 1.5, -105.1, 1.6, 2.2, 0.3, 'shade')
        battlements(x * 13, x * 83, -104.6, 12.5, 'buffstone', 1.4)
        arches(8, x * 46, x * 82, y, 62.5, 3.4, 4.4, 'n')
    # The gatehouse on its flight of steps
    block(0, -7, -108.5, 24, 29, 19, 'redstone')
    for z, s in ((-118, 'n'), (-99, 's')):
        k = -1 if s == 'n' else 1
        block(0, y, z + k * 0.15, 13.6, 15, 0.3, 'marble')
        block(0, y, z + k * 0.35, 12.6, 14.5, 0.3, 'redstone')
        arch(0, y, z + k * 0.6, 9, 12.5, s)
        for x in (-1, 1):
            for h in (0.6, 7.4):
                block(x * 9.4, y + h, z + k * 0.15, 3.8, 6, 0.3, 'marble')
                arch(x * 9.4, y + h, z + k * 0.35, 3, 5.4, s, 'redstone', 0.2)
    battlements(-11, 11, -117.6, 22, 'redstone', 1.1)
    for x in (-1, 1):
        for z in (-117, -100):
            lathe((x * 11.4, -7, z), (x * 11.4, 25, z), [(0, 1.3), (31, 1.1), (31.3, 1.7), (32, 1.7)], 'redstone', 8)
            kiosk(x * 11.4, 25, z, 2.4, 'redstone', 'marble')
    for i in range(6):
        block(0, 22, -115 + i * 2.6, 0.9, 1.4, 0.9, 'marble')
    for i in range(12):
        block(0, -7, -119.5 - i * 1.15, 46 + i * 1.8, 7 + y - 0.5 - i * 0.5, 1.2, 'redstone')
    # Four towers 54 m above the court, with three storeys and a pavilion of marble
    for x in (-86.5, 87.5):
        for z in (-104, 67):
            minaret(x, z, 47, 5.6, 'redstone', y, (0.3, 0.62, 0.97), seg=8)
            for t in (0.3, 0.62, 0.97):
                q = lerp(5.6, 3.8, t) * 1.47
                cyl((x, y + 47 * t + 0.8, z), (x, y + 47 * t + 1.15, z), q, 'marble', 8)
    # The prayer hall: red sandstone, its arches outlined in marble
    h, z0 = 15.5, 41
    block(2, y, 52, 86, h, 22, 'redstone')
    for i in range(5):
        for s in (-1, 1):
            x = 2 + s * (14.4 + i * 6.4)
            block(x, y, z0 - 0.1, 5.7, 11.4, 0.3, 'marble')
            block(x, y, z0 - 0.3, 5.0, 11.0, 0.3, 'redstone')
            arch(x, y, z0 - 0.5, 4.2, 9.6)
            block(x, y + 12, z0 - 0.1, 5.0, 2.0, 0.3, 'marble')
            block(x, y + 12.3, z0 - 0.3, 4.4, 1.4, 0.3, 'redstone')
    battlements(-40, 44, z0 + 0.6, y + h, 'redstone', 1.3, 0.6)
    block(2, y, z0 - 1, 21, 23, 7, 'redstone')
    block(2, y, z0 - 4.6, 18, 21.5, 0.3, 'marble')
    block(2, y, z0 - 4.8, 16.6, 20.6, 0.3, 'redstone')
    arch(2, y, z0 - 5, 13.4, 18, mat='marble')
    arch(2, y, z0 - 5.5, 11.8, 16.6)
    battlements(-7.5, 11.5, z0 - 4, y + 23, 'redstone', 1.1, 0.6)
    for x in (-8, 12):
        lathe((x, y, z0 - 4), (x, y + 26, z0 - 4), [(0, 0.9), (24, 0.8), (24.4, 1.3), (25, 1.3)], 'redstone', 8)
        dome(x, y + 25, z0 - 4, 1.2, 'marble', 8, tip=None)
    for x in (-41, 45):
        for z in (42, 62):
            lathe((x, y, z), (x, y + 22, z), [(0, 2.4), (7, 2.1), (7.3, 2.6), (8, 2.1), (15, 1.9), (15.3, 2.7), (16, 1.9), (21, 1.7), (21.4, 2.5), (22, 2.5)], 'redstone', 8)
            kiosk(x, y + 22, z, 3.2, 'redstone', 'marble')
    for x, r, k in ((2, 10.3, 7), (-24, 8, 4.5), (28, 8, 4.5)):
        cyl((x, y + h - 0.5, 52.5), (x, y + h + k, 52.5), r * 0.93, 'marble', 28)
        cyl((x, y + h + k - 0.7, 52.5), (x, y + h + k, 52.5), r * 1.0, 'marble', 28)
        dome(x, y + h + k, 52.5, r, 'marble', 28, 1.1, tall=1.12)
    # The marble pool in the middle, now dry
    block(-1, y - 0.6, -22, 22, 1.0, 22, 'marble')
    block(-1, y + 0.4, -22, 15, 0.15, 15, 'courtstone')
    return opts(2048)


def minar_e_pakistan():
    # Round terraces around a five-pointed platform. The park itself is in the plan of the city.
    for r, y, mat in ((48, 0.25, 'paving'), (37, 0.6, 'pinkstone'), (34.5, 0.9, 'lawn'), (31, 1.2, 'paving')):
        cyl((0, -7, 0), (0, y, 0), r, mat, 48)
    for k, (r, y, mat) in enumerate(((27, 2.0, 'pinkstone'), (23, 2.8, 'paving'), (19.5, 3.6, 'redstone'))):
        pts = [(math.sin(math.pi * i / 5) * r * (1 if i % 2 == 0 else 0.62), -math.cos(math.pi * i / 5) * r * (1 if i % 2 == 0 else 0.62)) for i in range(10)]
        outline(pts, -2, y, mat)
    for i in range(5):
        a = 2 * math.pi * i / 5 + math.pi / 5
        cyl((math.sin(a) * 25, -2, -math.cos(a) * 25), (math.sin(a) * 25, 1.7, -math.cos(a) * 25), 4.5, 'pool', 20)
    # Ten petals that spread at the foot like roots and at the top like a flower
    for i in range(10):
        a = 2 * math.pi * i / 10
        r, y = [11.8, 9.4, 7.9, 7.3, 7.6, 8.8, 10.8, 13.6], [3.6, 4.6, 6.4, 8.6, 10.6, 12.4, 13.7, 14.6]
        w = [0.30, 0.24, 0.24, 0.27, 0.31, 0.35, 0.36, 0.13]
        loft([[(rr * math.sin(a + s * ww), yy + e, -rr * math.cos(a + s * ww)) for s, e in ((-1, 0.0), (0, -0.5), (1, 0.0), (0, 0.5))] for rr, yy, ww in zip(r, y, w)], 'minarstone', cap=True)
    cyl((0, 3, 0), (0, 14.4, 0), 6.0, 'window', 20)
    cyl((0, 14.2, 0), (0, 15.2, 0), 10.4, 'minarstone', 20)
    # The shaft: ribs of concrete with dark glass between them
    R = [(15, 5.4), (24, 4.5), (34, 3.8), (44, 3.35), (50.5, 3.2)]
    lathe((0, 0, 0), (0, 80, 0), [(y, r * 0.86) for y, r in R] + [(50.6, 0)], 'steelroof', 20)
    for i in range(10):
        a = 2 * math.pi * (i + 0.5) / 10
        for (y0, r0), (y1, r1) in zip(R, R[1:]):
            rod((math.sin(a) * r0, y0, math.cos(a) * r0), (math.sin(a) * r1, y1, math.cos(a) * r1), 0.85 - y0 * 0.006, 'minarstone', 5)
    for y in range(18, 50, 3):
        r = next(lerp(r0, r1, (y - y0) / (y1 - y0)) for (y0, r0), (y1, r1) in zip(R, R[1:]) if y0 <= y <= y1)
        cyl((0, y, 0), (0, y + 0.7, 0), r * 0.98, 'minarstone', 20)
    lathe((0, 0, 0), (0, 80, 0), [(49.8, 3.3), (51.2, 5.1), (52.6, 5.1), (52.6, 2.9), (57.8, 2.6), (58.6, 3.7), (59.6, 3.7), (59.6, 1.9), (64.6, 1.7), (65, 2.1), (65.4, 2.1), (65.5, 1.7)], 'minarstone', 20)
    for i in range(10):
        a = 2 * math.pi * i / 10
        block(math.sin(a) * 2.75, 53.2, math.cos(a) * 2.75, 0.9, 3.6, 0.9, 'window')
        if i % 2:
            block(math.sin(a) * 1.75, 60.2, math.cos(a) * 1.75, 0.8, 3.6, 0.8, 'window')
    dome(0, 65.4, 0, 1.8, 'steelroof', 16, 1.05, tip='steelroof', tall=1.5)
    return opts()


# Where the mapped buildings of the fort stand: metres east and south on the Lahore map, long and short side, direction
FORT_AT, FORT_FACES = (-27248, 1275), math.radians(259)


def _fort_slab(x, z, l, w, deg, y0, y1, mat):
    c, s = math.cos(FORT_FACES), math.sin(FORT_FACES)
    dx, dz = x - FORT_AT[0], z - FORT_AT[1]
    x, z, a = dx * c + dz * s, dz * c - dx * s, math.radians(deg) - FORT_FACES
    pts = [(x + math.cos(a) * u - math.sin(a) * v, z + math.sin(a) * u + math.cos(a) * v) for u, v in ((-l / 2, -w / 2), (l / 2, -w / 2), (l / 2, w / 2), (-l / 2, w / 2))]
    outline(pts, y0, y1, mat)
    return x, z, a


def lahore_fort():
    # The Alamgiri Gate: two fluted bastions that swell out of a ring of petals, with a tall arch between them
    for x in (-1, 1):
        def ring(r, k=0.07, y=0.0):
            return [(x * 17 + r * (1 + k * abs(math.cos(8 * math.pi * i / 64)) - k) * math.cos(2 * math.pi * i / 64), y, r * (1 + k * abs(math.cos(8 * math.pi * i / 64)) - k) * math.sin(2 * math.pi * i / 64)) for i in range(64)]
        loft([ring(r, k, y) for y, r, k in ((-7, 11.6, 0), (0.6, 11.4, 0), (0.9, 10.7, 0.02), (4.2, 10.9, 0.1), (5.4, 9.9, 0.1), (6.2, 9.7, 0.07), (17.5, 8.7, 0.07), (18.4, 8.9, 0), (19.6, 9.2, 0))], 'buff')
        for i in range(16):
            a = 2 * math.pi * i / 16
            block(x * 17 + math.cos(a) * 8.5, 19.6, math.sin(a) * 8.5, 1.5, 1.8, 1.5, 'buff')
        cyl((x * 17, 19, 0), (x * 17, 21.6, 0), 5.0, 'buff', 8)
        for i in range(8):
            a = math.pi * (i + 0.5) / 4
            block(x * 17 + math.cos(a) * 4.2, 21.6, math.sin(a) * 4.2, 1.1, 4.0, 1.1, 'buff')
        lathe((x * 17, 0, 0), (x * 17, 40, 0), [(25.4, 4.8), (25.8, 6.3), (26.2, 6.3), (26.6, 4.7), (28.2, 4.4), (29.8, 3.0), (30.7, 1.2), (31.2, 0.3), (32.4, 0)], 'buff', 16)
        block(x * 9, -7, 4, 6, 24.5, 8, 'buff')
        battlements(x * 6.4, x * 10.5, 0.4, 17.5, 'buff', 1.1)
        for h in (4, 11):
            arch(x * 8.0, h, -0.1, 2.4, 4.4, 'n', 'cream', 0.2)
    block(0, -7, 3, 13, 28.5, 11, 'buff')
    block(0, 20, -2.6, 13.6, 0.7, 0.8, 'cream')
    arch(0, 0, -2.55, 9.2, 13.4, mat='cream', thick=0.2)
    arch(0, 0, -2.8, 7.4, 10.4, mat='brick', thick=0.2)
    arch(0, 0, -3.0, 5.6, 8.6)
    for x in (-3, 0, 3):
        block(x, 15.4, -2.6, 1.3, 1.6, 0.3, 'shade')
    battlements(-6, 6, -2.2, 21.5, 'buff', 0.9)
    block(0, -7, -8, 30, 7.3, 14, 'paving')
    # The walls along their mapped line, with the great bastion of the Shah Burj in the north-west
    rampart([(26, 3), (150, 1)], 12, 5, 'brick', 40, 5)
    rampart([(-26, 0), (-189, -46), (-296, 222), (-335, 308), (-10, 472), (183, 80)], 12, 5, 'brick', 62, 6.5)
    for x, z, r in ((168, 6, 19), (184, 74, 16)):
        lathe((x, -7, z), (x, 14, z), [(0, r * 1.05), (18, r), (18.4, r * 1.04), (21, r * 1.04)], 'brick', 8)
    block(-315, -7, 265, 14, 24, 22, 'brick')
    for z in (254, 276):
        cyl((-316, -7, z), (-316, 17, z), 8, 'brick', 8)
    # The halls that rise above the lawns. Lesser buildings come from the map.
    x, z, a = _fort_slab(-26989, 1319, 60, 26, 14, -7, 1.4, 'paving')
    _fort_slab(-26989, 1319, 52, 19, 14, 1.4, 9, 'shade')
    _fort_slab(-26989, 1319, 58, 24, 14, 9, 10.6, 'redstone')
    for i in range(10):
        for v in (-11, 11):
            u = -27 + i * 6
            block(x + math.cos(a) * u - math.sin(a) * v, 1.4, z + math.sin(a) * u + math.cos(a) * v, 1.2, 7.7, 1.2, 'redstone')
    x, z, a = _fort_slab(-27142, 1283, 31, 25, -11, -7, 9, 'marble')
    for u, r in ((-7.5, 3), (0, 3.8), (7.5, 3)):
        dome(x + math.cos(a) * u, 9, z + math.sin(a) * u, r, 'marble', 14)
    for at in ((-27191, 1116, 50, 20, 16, 11, 'marble'), (-27220, 1133, 10, 6, 16, 11, 'marble'), (-26954, 1189, 37, 18, 14, 10, 'redstone'), (-27030, 1217, 70, 13, -76, 9, 'redstone'), (-27065, 1236, 48, 12, 14, 9, 'marble')):
        px, pz, l, w, deg, h, mat = at
        _fort_slab(px, pz, l, w, deg, -7, h, mat)
        _fort_slab(px, pz, l + 1.6, w + 1.6, deg, h, h + 0.6, mat)
        _fort_slab(px, pz, l - 3, w + 0.5, deg, 1, h - 3, 'shade')
    return opts(2048)


def wazir_khan_mosque():
    # Brick and glazed tile in ochre and blue. Four towers at the corners of a court, five low domes over the hall.
    ground(52, 85, 1.2, 'courtstone', z=0)
    for x in (-1, 1):
        block(x * 22.5, 1.2, -2, 5.5, 6.5, 50, 'terracotta')
        arches(9, -26, 20, 1.2, x * 19.7, 3.4, 4.4, 'w' if x > 0 else 'e')
        for i in range(9):
            block(x * 19.72, 6.2, -23.4 + i * 5.1, 0.25, 0.8, 3.6, 'gilt')
    # Gatehouse
    block(0, 1.2, -35, 50, 7, 14, 'terracotta')
    for x in (-1, 1):
        arches(3, x * 9, x * 24, 1.2, -42.1, 3.2, 4.6)
    block(0, 1.2, -36, 17, 14, 15, 'gilt')
    for z, s, k in ((-43.5, 'n', -1), (-28.5, 's', 1)):
        block(0, 1.2, z + k * 0.1, 11, 13, 0.3, 'tileblue')
        arch(0, 1.2, z + k * 0.35, 8.6, 11.2, s, 'gilt', 0.2)
        arch(0, 1.2, z + k * 0.6, 4.2, 6.4, s)
        for x in (-1, 1):
            for h in (2, 6, 10):
                block(x * 7, h, z + k * 0.15, 1.9, 3, 0.3, 'tileblue')
                block(x * 7, h + 0.4, z + k * 0.3, 1.2, 2.2, 0.3, 'cream')
    dome(0, 15, -36, 5, 'slate', 20, 1.0, tip='gold', tall=0.7)
    for x in (-1, 1):
        cyl((x * 6.4, 15.2, -41), (x * 6.4, 16.4, -41), 2.1, 'gilt', 8)
        kiosk(x * 6.4, 16.4, -41, 3.6, 'gilt', 'slate')
    # Towers: a square foot, an eight-sided shaft with tile panels, a wide gallery and a domed pavilion
    for x in (-1, 1):
        for z in (-25, 24):
            block(x * 21, 1.2, z, 7.6, 9.5, 7.6, 'terracotta')
            lathe((x * 21, 0, z), (x * 21, 40, z), [(10.7, 3.1), (23, 2.8), (24, 3.9), (24.7, 4.1), (25.9, 4.1), (25.9, 2.3)], 'terracotta', 8)
            for h in (11.6, 15.4, 19.2):
                cyl((x * 21, h, z), (x * 21, h + 3, z), 3.12, 'gilt', 8, 3.0)
                for i in range(8):
                    a = math.pi * (i + 0.5) / 4
                    block(x * 21 + math.cos(a) * 2.85, h + 0.5, z + math.sin(a) * 2.85, 0.9, 2, 0.9, 'tileblue')
            for i in range(8):
                a = math.pi * i / 4
                block(x * 21 + math.cos(a) * 2.0, 25.9, z + math.sin(a) * 2.0, 0.6, 3.2, 0.6, 'gilt')
            lathe((x * 21, 0, z), (x * 21, 40, z), [(29.1, 2.3), (29.3, 3.1), (29.6, 3.1), (29.8, 2.2), (30.9, 2.3), (32, 1.8), (33, 0.7), (33.6, 0.15), (35.4, 0)], 'slate', 12)
    # Prayer hall
    block(0, 1.2, 34.5, 42, 8.5, 14, 'terracotta')
    for x in (-15.5, -8.6, 8.6, 15.5):
        block(x, 1.2, 27.4, 5.6, 7.4, 0.3, 'gilt')
        arch(x, 1.2, 27.1, 4, 6.2)
        cyl((x, 9.5, 34.5), (x, 10.8, 34.5), 3.2, 'cream', 16)
        dome(x, 10.7, 34.5, 3.3, 'cream', 18, 1.0, tall=0.75)
    block(0, 1.2, 28.5, 11.5, 12.6, 5, 'gilt')
    block(0, 1.2, 25.9, 10, 11.6, 0.3, 'tileblue')
    arch(0, 1.2, 25.6, 7.4, 10, mat='gilt', thick=0.2)
    arch(0, 1.2, 25.3, 6, 8.6)
    cyl((0, 9.5, 35), (0, 12.6, 35), 4.4, 'cream', 20)
    dome(0, 12.5, 35, 4.5, 'cream', 20, 1.0, tall=0.8)
    battlements(-20, 20, 27.8, 9.7, 'terracotta', 0.9)
    block(0, 1.2, -4, 10.5, 0.7, 10.5, 'marble')
    block(0, 1.9, -4, 8.5, 0.1, 8.5, 'pool')
    return opts(2048)


def jahangir_tomb():
    # One storey of arches, 80 m square, on a low plinth, with a five-storey tower at each corner
    ground(100, 100, 1.1, 'redstone')
    block(0, 1.1, 0, 80, 6.2, 80, 'redstone')
    block(0, 7.2, 0, 81.5, 0.5, 81.5, 'marble')
    block(0, 7.7, 0, 79, 0.9, 79, 'redstone')
    block(0, 8.6, 0, 76, 0.1, 76, 'pinkstone')
    block(0, 8.6, 0, 17, 1.0, 17, 'marble')
    for s in 'nsew':
        k = -1 if s in 'nw' else 1
        for i in range(11):
            t = -30 + i * 6
            x, z = (t, k * 40) if s in 'ns' else (k * 40, t)
            wide = (5, 0.3) if s in 'ns' else (0.3, 5)
            block(x + (k * 0.1 if s in 'ew' else 0), 1.3, z + (k * 0.1 if s in 'ns' else 0), wide[0], 5.3, wide[1], 'cream')
            arch(x + (k * 0.35 if s in 'ew' else 0), 1.1, z + (k * 0.35 if s in 'ns' else 0), 3.8, 4.8, s)
    for x in (-1, 1):
        for z in (-1, 1):
            a, b = x * 37.5, z * 37.5
            cyl((a, 1.1, b), (a, 9.4, b), 5.6, 'redstone', 8)
            for i in range(4):
                y, r = 9.4 + i * 4.6, 3.1 - i * 0.24
                cyl((a, y, b), (a, y + 4.2, b), r, 'cream', 8, r * 0.95)
                for h in (0.9, 2.6):
                    cyl((a, y + h, b), (a, y + h + 0.6, b), r * 1.01, 'buff', 8)
                lathe((a, 0, b), (a, 60, b), [(y + 3.9, r * 0.95), (y + 4.2, r * 1.4), (y + 4.6, r * 1.4)], 'marble', 8)
            for i in range(8):
                q = math.pi * i / 4
                block(a + math.cos(q) * 1.7, 27.8, b + math.sin(q) * 1.7, 0.5, 2.6, 0.5, 'marble')
            cyl((a, 30.4, b), (a, 30.7, b), 2.7, 'marble', 8)
            dome(a, 30.7, b, 2.0, 'marble', 14)
    return opts()


def _ushape(r0, r1, z0, zc, s):
    """A horseshoe of stands: two straight arms from z0 to zc and a half circle around (0, zc) that closes them."""
    n = 14
    arc = lambda r: [(-r * math.cos(math.pi * i / n), zc + s * r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    return [(-r1, z0)] + arc(r1) + [(r1, z0), (r0, z0)] + arc(r0)[::-1] + [(-r0, z0)]


def wagah_gate():
    # The road runs along z: India at the front, Pakistan at the back, the line between them at 0. Both have a horseshoe of
    # stands around the road (mapped outlines) and a gate where the road leaves it.
    ground(104, 246, 0.5, 'paving')
    block(0, 0.4, 0, 13, 0.25, 246, 'asphalt')
    for x in (-0.25, 0.25):
        block(x * 22, 0.62, 0, 0.3, 0.06, 240, 'white')
    for s, side, r0, r1, z0, zc, wall in ((-1, 'india', 12, 40, -17, -68, 'buff'), (1, 'pakistan', 9, 40, 9, 66, 'brick')):
        n = 9
        for k in range(n):
            a = lerp(r0, r1, k / n)
            walls(_ushape(a, r1, z0, zc, s), [], -4 if k == 0 else 0.5 + k * 1.35, 1.9 + k * 1.35, 'concrete' if side == 'india' else 'cream')
            b = a + (r1 - r0) / n * 0.55
            walls(_ushape(a + 0.5, b, z0 + s * 1.2, zc, s), [], 1.9 + k * 1.35, 2.3 + k * 1.35, ('saffron', 'white', 'green')[k // 3] if side == 'india' else ('green' if k % 3 else 'white'))
        top = 0.5 + n * 1.35
        back = _ushape(r1, r1 + 2.6, z0, zc, s)
        walls(back, [], -4, top + 1.6, wall)
        if side == 'india':
            # A gallery on columns above the last row, with small domes
            for i in range(27):
                t = i / 26
                x, z = (-1, lerp(z0, zc, t / 0.25)) if t < 0.25 else ((1, lerp(zc, z0, (t - 0.75) / 0.25)) if t > 0.75 else (None, None))
                if x is None:
                    g = math.pi * (t - 0.25) / 0.5
                    x, z = -math.cos(g), zc + s * (r1 + 1) * math.sin(g)
                    q = r1 - 3
                    cyl((x * q, top, zc + s * q * math.sin(g)), (x * q, top + 5, zc + s * q * math.sin(g)), 0.4, 'cream', 6)
                else:
                    cyl((x * (r1 - 3), top, z), (x * (r1 - 3), top + 5, z), 0.4, 'cream', 6)
                if i % 5 == 1:
                    kiosk(x * (r1 + 0.6), top + 6, z, 4.4, 'buff', 'gold')
            walls(back, [], top + 1.6, top + 5, 'cream')
            walls(_ushape(r1 - 4.4, r1 + 3, z0, zc, s), [], top + 5, top + 6, 'buff')
        else:
            for i in range(30):
                g = math.pi * (i + 0.5) / 30
                block(-math.cos(g) * (r1 + 1.3), top + 1.6, zc + math.sin(g) * (r1 + 1.3), 2, 1.4, 2, 'cream')
            for x in (-1, 1):
                for i in range(12):
                    block(x * (r1 + 1.3), top + 1.6, z0 + 3 + i * 4.6, 2, 1.4, 2.4, 'cream')
                kiosk(x * (r1 - 3), top, z0 + 5, 5, 'white', 'white')
    # Bab-e-Azadi: brown brick with a wide low arch, a battlement and two white towers with green lanterns
    for z, side in ((63, 'n'), (113, 's')):
        o = -1 if side == 'n' else 1
        block(0, 0, z, 34, 15.5, 7, 'brick')
        block(0, 15.5, z, 34.6, 0.8, 7.6, 'cream')
        battlements(-17, 17, z + o * 3.2, 16.3, 'cream', 1.5)
        arch(0, 0.6, z + o * 3.5, 18, 11.4, side, 'cream', 0.25, False)
        arch(0, 0.6, z + o * 3.5, 15.6, 10, side, 'shade', 0.4, False)
        block(0, 12.6, z + o * 3.7, 11, 1.7, 0.3, 'white')
        for x in (-12.4, 12.4):
            cyl((x, 0, z + o * 3.4), (x, 18, z + o * 3.4), 1.9, 'white', 8, 1.6)
            for y in (6, 12, 17.6):
                cyl((x, y, z + o * 3.4), (x, y + 0.6, z + o * 3.4), 2.3, 'cream', 8)
            cyl((x, 18, z + o * 3.4), (x, 21, z + o * 3.4), 1.2, 'green', 8)
            dome(x, 21, z + o * 3.4, 1.7, 'white', 10)
    block(0, 13.4, 88, 34, 2, 44, 'cream')
    block(0, 16, 61, 7, 6.5, 1, 'darkstone')
    # India's gate: buff stone, three storeys over the road, with gilt domes
    for z, side in ((-86, 's'), (-112, 'n')):
        o = 1 if side == 's' else -1
        block(0, 0, z, 32, 17, 8, 'buff')
        block(0, 11.4, z, 33, 0.7, 9, 'cream')
        block(0, 17, z, 33.4, 0.8, 9.4, 'cream')
        arch(0, 0.6, z + o * 4, 13, 10, side, 'cream', 0.25, False)
        arch(0, 0.6, z + o * 4, 11, 8.8, side, 'shade', 0.4, False)
        arches(7, -14, 14, 12.6, z + o * 4, 2.6, 3.6, side)
        for x in (-13, 13):
            kiosk(x, 17.8, z, 5, 'buff', 'gold')
    block(0, 13, -99, 30, 4, 20, 'buff')
    kiosk(0, 17.8, -99, 9, 'buff', 'gold', 14)
    # Pillars and iron gates on the line itself
    for s, side, m, trim in ((-1, 'india', 'maroon', 'saffron'), (1, 'pakistan', 'greystone', 'green')):
        for x in (-1, 1):
            block(x * 8.6, 0, s * 3, 3.4, 1.6, 3.4, m)
            block(x * 8.6, 1.6, s * 3, 2.6, 5.4, 2.6, m)
            block(x * 8.6, 7, s * 3, 3.4, 0.6, 3.4, m)
            lathe((x * 8.6, 7.6, s * 3), (x * 8.6, 9.6, s * 3), [(0, 0.9), (0.9, 1.1), (2, 0.2)], 'gold' if side == 'india' else 'white', 10)
            block(x * 13.4, 0, s * 3, 6, 3.2, 1.6, m)
            for i in range(6):
                block(x * (1 + i * 1.15), 0.6, s * 1.7, 0.16, 3.2, 0.16, trim)
            block(x * 3.9, 3.5, s * 1.7, 6.6, 0.25, 0.2, trim)
            block(x * 3.9, 1.1, s * 1.7, 6.6, 0.25, 0.2, trim)
            flag(x * 11, 0, s * 6, 20, side, 4.5)
    flag(47, 0, -8, 125, 'india', 34)
    flag(-47, 0, 14, 120, 'pakistan', 34)
    return opts()


def mazar_e_quaid():
    # Walls of white marble that lean a little inwards, one high pointed arch in each, under a plain dome. It stands on two
    # terraces with slanting wings, at the end of a long row of pools.
    walls([(-66, -61), (-46, -61), (46, -61), (64, -61), (66, 59), (62, 74), (-48, 74), (-64, 56)], [], -7, 1.8, 'paving')
    for w in ([(64, -41), (86, -61), (64, -83), (44, -61)], [(-86, -62), (-65, -41), (-44, -60), (-64, -83)]):
        walls(w, [], -7, 1.6, 'paving')
        ledge(w, [], 0.3, 1.6, 0.9, 'marble')
        walls(_grown(w, -1.2), [], 1.6, 2.6, 'paving')
    ground(90, 84, 4, 'paving')
    ground(56, 56, 5.2, 'marble')
    for d in range(4):
        w, z0, z1 = (22, -28, -36) if d % 2 else (24, -28, -34)
        mesh('steps', [(-w / 2, 4, z1), (w / 2, 4, z1), (w / 2, 5.2, z0), (-w / 2, 5.2, z0), (-w / 2, 4, z0), (w / 2, 4, z0)], [(0, 1, 2, 3), (2, 3, 4, 5), (0, 3, 4), (1, 2, 5), (0, 1, 5, 4)], 'marble', smooth=False)
        turn(PARTS[-1], 'y', 90 * d, (0, 0, 0))
    mesh('steps', [(-20, -1, -72), (20, -1, -72), (20, 4, -42), (-20, 4, -42), (-20, -1, -42), (20, -1, -42)], [(0, 1, 2, 3), (2, 3, 4, 5), (0, 3, 4), (1, 2, 5), (0, 1, 5, 4)], 'marble', smooth=False)
    b, t, y0, y1 = 20.6, 18.6, 5.2, 28.0
    loft([[(q * w, y, c * w) for q, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y, w in ((y0, b), (y1, t))], 'marble')
    lean = math.degrees(math.atan((b - t) / (y1 - y0)))

    def face():
        # A tall opening that narrows towards its foot, with its bronze screen, and three small windows above it
        for w, o, m in ((1.0, 0.12, 'shade'), (0.62, 0.22, 'gilt')):
            ring = [(-5.0 * w, 0), (5.0 * w, 0), (6.3 * w, 5.5), (6.0 * w, 9), (4.2 * w, 12.6), (2.0 * w, 15.2), (0, 16.6), (-2.0 * w, 15.2), (-4.2 * w, 12.6), (-6.0 * w, 9), (-6.3 * w, 5.5)]
            mesh('gate', [(x, y * (1 if m == 'shade' else 0.72), -o) for x, y in ring] + [(x, y * (1 if m == 'shade' else 0.72), 0.3) for x, y in ring], [tuple(range(11)), tuple(range(11, 22))] + [(i, (i + 1) % 11, 11 + (i + 1) % 11, 11 + i) for i in range(11)], m, smooth=False)
        for x in (-3, 0, 3):
            arch(x, 18.4, 0, 1.9, 3.2, 'n', 'shade', 0.12)
    for d in range(4):
        n = len(PARTS)
        face()
        for ob in PARTS[n:]:
            turn(ob, 'x', lean, (0, 0, 0))
            ob.data.transform(Matrix.Translation(B((0, y0, -b))))
            turn(ob, 'y', 90 * d, (0, 0, 0))
    ledge(rect(-t, t, -t, t), [], -1.2, y1, 0.8, 'marble')
    cyl((0, y1, 0), (0, 30, 0), 14.2, 'marble', 40)
    lathe((0, 29.6, 0), (0, 44, 0), [(0, 14.6), (2.4, 14.7), (5.2, 13.8), (8, 11.9), (10.4, 9.2), (12.2, 6), (13.3, 3), (13.7, 0)], 'marble', 40)
    cyl((0, 43, 0), (0, 47, 0), 0.25, 'gold', 6)
    # The stepped pools between the lawns, down to the gate
    for k in range(9):
        z = -92 - k * 17
        block(0, -2, z, 13, 2.7, 15.4, 'marble')
        block(0, 0.6, z, 11, 0.25, 13.4, 'pool')
        cyl((0, 0.6, z), (0, 2.6, z), 0.5, 'white', 6)
    for x in (-11, 11):
        block(x, -2, -160, 6, 2.4, 154, 'paving')
    return opts()


def habib_bank_plaza():
    # The round tower of 1963: every window sits under its own slanting hood of concrete, floor by floor out of step
    lathe((0, -6, 0), (0, 1, 0), [(0, 24), (7, 24), (7, 0)], 'paving', 32)
    cyl((0, 0, 0), (0, 95, 0), 15.6, 'window', 40)
    lathe((0, 0, 0), (0, 9, 0), [(0, 15.9), (0.6, 16.3), (0.6, 15.8), (6.8, 15.8), (7, 17.2), (8.6, 17.2), (9, 15.6)], 'concrete', 40)
    n, H = 26, 3.9
    for f in range(22):
        y = 8.8 + f * H
        cyl((0, y - 0.35, 0), (0, y + 0.35, 0), 16.1, 'concrete', 40)
        for i in range(n):
            a = 2 * math.pi * (i + (f % 2) * 0.5) / n
            half = math.pi / n * 0.78
            v = []
            for q, r0, r1 in ((-half, 15.6, 16.2), (half, 15.6, 16.2)):
                for yy, r in ((y, r0), (y, r1), (y + H, r1 + 1.3), (y + H, r0)):
                    v.append((r * math.sin(a + q), yy, -r * math.cos(a + q)))
            mesh('hood', v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], 'concrete', smooth=False)
    lathe((0, 94, 0), (0, 100, 0), [(0, 15.6), (0.6, 17.6), (4.4, 17.8), (4.4, 16.4), (2.4, 16.4), (2.4, 0)], 'concrete', 40)
    # The two shafts of its lifts and stairs, higher than the roof
    for x in (-16.6, 16.6):
        block(x, -5, 0, 5.4, 107, 11, 'concrete')
        for k in range(24):
            block(x + (2.8 if x > 0 else -2.8), 6 + k * 3.9, 0, 0.3, 2.4, 1.2, 'shade')
    block(0, 96, 0, 16, 4, 14, 'concrete')
    cyl((3, 99, 0), (3, 112, 0), 0.3, 'steel', 6)
    return opts()


def teen_talwar():
    lathe((0, -7, 0), (0, 1, 0), [(0, 9), (7.4, 9), (7.4, 8.6), (7.8, 0)], 'green', 24)
    lathe((0, 0, 0), (0, 3, 0), [(0, 6.4), (1.6, 6.2), (1.6, 4.8), (2.6, 4.6), (2.6, 0)], 'marble', 20)
    for x, h, z in ((-3.7, 20, 0.8), (3.7, 20, 0.8), (0, 24, -1.2)):
        # Three upright swords of marble: Unity, Faith, Discipline. Their blades are fluted and widen towards the tip.
        box((x, 2, z), (3.6, 1.6, 1.6), 'marble', 0.1)
        loft([[(x - w, y, z), (x - w * 0.3, y, z - w * 0.34), (x, y, z - w * 0.18), (x + w * 0.3, y, z - w * 0.34), (x + w, y, z), (x + w * 0.3, y, z + w * 0.34), (x, y, z + w * 0.18), (x - w * 0.3, y, z + w * 0.34)] for y, w in ((3, 1.2), (h * 0.8, 1.55), (h * 0.9, 1.35), (h + 1.6, 0.1))], 'marble')
    return opts(512)


def _onion(x, y, z, r, mat, ribs=12):
    """A dome with a lotus foot and a stone finial, as on the halls of Karachi and Rajasthan."""
    cyl((x, y, z), (x, y + r * 0.16, z), r * 1.12, 'cream', 16)
    ribbed(x, y + r * 0.14, z, r, r * 1.15, mat, ribs)


def mohatta_palace():
    # A summer house of pink stone from Jodhpur and yellow stone from Gizri, with a domed tower at every corner
    M = rect(-16, 16, -10.4, 10)
    ground(38, 26, 0.8, 'paving')
    walls(M, [], 0, 13.4, 'pink')
    for y, o in ((6.4, 0.5), (7.2, 1.0), (13, 1.2)):
        ledge(M, [], o, y, 0.45, 'cream')
    for y, h in ((1.4, 4.2), (8, 4)):
        for x in (-12, -8.4, 8.4, 12):
            block(x, y - 0.3, -10.5, 3, h + 0.8, 0.5, 'cream')
            arch(x, y, -10.8, 1.9, h)
        for side, z in (('s', 10),):
            for i in range(7):
                arch(-12 + i * 4, y, z, 1.9, h, side, 'shade', 0.15)
        for x, side in ((-16, 'w'), (16, 'e')):
            for z in (-5, 0, 5):
                arch(x, y, z, 1.9, h, side, 'shade', 0.15)
    # The middle stands forward, with five arches and a terrace above
    block(0, 0, -11.4, 13, 14, 3.4, 'pink')
    for y, h in ((1, 4.8), (8, 4.6)):
        for i in range(5):
            arch(-4.8 + i * 2.4, y, -13.2, 1.7, h)
    for y in (6.6, 13.6):
        block(0, y, -11.6, 14.2, 0.5, 4.4, 'cream')
    mesh('steps', [(-5, 0, -19), (5, 0, -19), (5, 1, -13), (-5, 1, -13), (-5, 0, -13), (5, 0, -13)], [(0, 1, 2, 3), (2, 3, 4, 5), (0, 3, 4), (1, 2, 5), (0, 1, 5, 4)], 'cream', smooth=False)
    for i in range(16):
        x = -15 + i * 2
        block(x, 13.8, -10.6, 0.4, 1.0, 0.4, 'cream')
        block(x, 13.8, 10.2, 0.4, 1.0, 0.4, 'cream')
    for z in (-10.6, 10.2):
        block(0, 14.7, z, 32, 0.25, 0.5, 'cream')
    # The rooms on the roof
    block(0, 13.4, -2, 12, 4.6, 12, 'pink')
    block(0, 18, -2, 13.6, 0.5, 13.6, 'cream')
    for i in range(4):
        arch(-4.2 + i * 2.8, 14.2, -8, 1.9, 3.2)
    for x, z, r in ((-4.6, -6, 1.9), (4.6, -6, 1.9), (0, -2.4, 3.1), (-4.6, 2.4, 1.9), (4.6, 2.4, 1.9)):
        cyl((x, 18, z), (x, 19.2 if r < 3 else 20.4, z), r * 0.98, 'pink', 8)
        _onion(x, 19.2 if r < 3 else 20.4, z, r, 'pink')
    for a in (-1, 1):
        for b in (-1, 1):
            x, z = a * 15.6, b * 9.8
            cyl((x, -1, z), (x, 14, z), 3.1, 'pink', 8)
            _ports(x, z, 3.1, 1.6, 3.8, 1.4)
            _ports(x, z, 3.1, 8.2, 3.8, 1.4)
            for y in (6.6, 13.6):
                cyl((x, y, z), (x, y + 0.5, z), 3.9, 'cream', 8)
            for i in range(8):
                q = math.pi * i / 4
                cyl((x + 2.7 * math.cos(q), 14, z + 2.7 * math.sin(q)), (x + 2.7 * math.cos(q), 17.6, z + 2.7 * math.sin(q)), 0.3, 'pink', 5)
            cyl((x, 14, z), (x, 17.6, z), 1.5, 'shade', 8)
            cyl((x, 17.4, z), (x, 17.9, z), 4.0, 'cream', 8)
            _onion(x, 17.9, z, 2.9, 'pink')
    return opts()


def frere_hall():
    # Venetian Gothic, 1865: a high hall of yellow stone with a steep roof, a stair tower at one corner and a slim iron spire
    x0, x1, z0, z1 = -4, 12, -13, 20
    A = rect(-6.6, 16.6, -11, 10)
    walls(A, [], -4, 7.4, 'buff')
    ledge(A, [], 0.5, 7, 0.7, 'cream')
    for i in range(6):
        for x, side in ((-6.6, 'w'), (16.6, 'e')):
            arch(x, 0.6, -9 + i * 3.4, 2.2, 5.4, side, 'shade', 0.12)
    H = rect(x0, x1, z0, z1)
    walls(H, [], -4, 13.6, 'buff')
    for y in (7.4, 13.2):
        ledge(H, [], 0.5, y, 0.6, 'cream')
    for i in range(9):
        for x, side in ((x0, 'w'), (x1, 'e')):
            arch(x, 8.8, z0 + 2.4 + i * 3.5, 1.8, 3.8, side, 'shade', 0.12)
            block(x, 0, z0 + 0.6 + i * 3.5, 1.4, 13.2, 0.7, 'cream')
    m = (x0 + x1) / 2
    _gable(x0 - 0.8, x1 + 0.8, z0 + 1, z1 - 1, 13.8, 7.8, 'copper', 'z')
    for z, side in ((z0, 'n'), (z1, 's')):
        _gable(x0 - 0.2, x1 + 0.2, z - 0.6, z + 1.4, 13.6, 9, 'buff', 'z')
        o = -0.7 if side == 'n' else 0.7
        cyl((m, 17.4, z + o), (m, 17.4, z + o * 1.25), 1.5, 'shade', 16)
        for q in (-4.4, -1.5, 1.5, 4.4):
            arch(m + q, 8.2, z + (0 if side == 'n' else 0), 1.9, 4.6, side, 'shade', 0.14)
            arch(m + q, 1, z, 1.9, 5, side, 'shade', 0.14)
    # The tower at the corner, eight-sided, with a pointed green roof, and its small brother across the gable
    x, z = x0 + 1.4, z0 - 1.6
    cyl((x, -4, z), (x, 23.5, z), 3.1, 'buff', 8)
    for y in (7, 13, 18.4, 23):
        cyl((x, y, z), (x, y + 0.6, z), 3.6, 'cream', 8)
    for y, h in ((2, 3.6), (8.6, 3.2), (19.2, 3.6)):
        _ports(x, z, 3.0, y, h, 1.3)
    _cone(x, 23.6, z, 3.7, 7.4, 'copper', 8)
    cyl((x, 30.6, z), (x, 33, z), 0.12, 'gold', 5)
    _spired(x1 - 0.4, z0 - 0.6, 1.3, -4, 18, 4.6, 'buff', 'copper')
    cyl((m, 20.6, 4), (m, 25.4, 4), 1.0, 'patina', 8)
    _cone(m, 25.2, 4, 1.4, 9.6, 'patina', 8)
    # The porch for carriages, with a terrace above it
    P = rect(16.6, 25, -5, 5)
    walls(P, [], -4, 6.8, 'buff')
    ledge(P, [], 0.4, 6.4, 1.2, 'cream')
    arch(25, 0.2, 0, 5, 5.4, 'e')
    for z, side in ((-5, 'n'), (5, 's')):
        arch(20.8, 0.2, z, 5, 5.4, side)
    return opts()


def empress_market():
    # A market of 1889 around a court, its clock tower 43 m high in the middle of the front
    R, C = rect(-37, 36, -31, 30), rect(-18, 17, -15, 12)
    walls(R, [C], -4, 6.2, 'buff')
    ledge(R, [C], 0.6, 5.8, 0.6, 'cream')
    for (a, b, c, d, along) in ((-37, 36, -31, -15, 'x'), (-37, 36, 12, 30, 'x'), (-37, -18, -15, 12, 'z'), (17, 36, -15, 12, 'z')):
        _gable(a - 0.6, b + 0.6, c - 0.6, d + 0.6, 6.2, 3.6, 'tile', along)
    for x0, x1 in ((-29, -8), (7, 28)):
        for i in range(6):
            arch(lerp(x0, x1, (i + 0.5) / 6), 0.6, -31, 2.4, 4.6)
    for i in range(16):
        arch(lerp(-29, 28, (i + 0.5) / 16), 0.6, 30, 2.4, 4.6, 's')
    for x, side in ((-37, 'w'), (36, 'e')):
        for i in range(11):
            arch(x, 0.6, lerp(-23, 22, (i + 0.5) / 11), 2.4, 4.6, side)
    for x in (-33.5, 32.5):
        for z in (-27.5, 26.5):
            # Pavilions at the corners, under hipped roofs with a small crest
            block(x, -4, z, 11, 14, 11, 'buff')
            block(x, 9.6, z, 12.4, 0.7, 12.4, 'cream')
            box((x, 10.3, z), (12, 4.2, 12), 'buffstone', 0, top=(4, 4))
            block(x, 14.4, z, 4.2, 0.8, 0.5, 'cream')
            for d, (ax, az) in (('n', (0, -5.5)), ('s', (0, 5.5)), ('w', (-5.5, 0)), ('e', (5.5, 0))):
                for e in (-2.6, 2.6):
                    arch(x + ax + (e if ax == 0 else 0), 0.8, z + az + (e if az == 0 else 0), 2.4, 5, d)
                for e in (-3, 0, 3):
                    arch(x + ax + (e if ax == 0 else 0), 6.6, z + az + (e if az == 0 else 0), 1.2, 2, d, 'shade', 0.2)
    x, z = 0, -31.5
    prev = 0
    for y0, y1, w in ((-4, 11.5, 11), (11.5, 20.5, 10), (20.5, 30, 9.2)):
        block(x, y0, z, w, y1 - y0, w, 'buff')
        block(x, y1 - 0.5, z, w + 1.2, 0.8, w + 1.2, 'cream')
        for a in (-1, 1):
            for b in (-1, 1):
                block(x + a * w * 0.46, y0, z + b * w * 0.46, 1.5, y1 - y0, 1.5, 'buff')
    for d, (ax, az) in (('n', (0, -1)), ('s', (0, 1)), ('w', (-1, 0)), ('e', (1, 0))):
        arch(x + ax * 5.5, 0.4, z + az * 5.5, 4.6, 8.4, d)
        for e in (-1.7, 1.7):
            arch(x + ax * 5 + (e if ax == 0 else 0), 13, z + az * 5 + (e if az == 0 else 0), 2, 5.6, d, 'shade', 0.2)
            arch(x + ax * 4.6 + (e if ax == 0 else 0), 21.4, z + az * 4.6 + (e if az == 0 else 0), 1.2, 2, d, 'shade', 0.2)
        c0, c1, c2 = ((x + ax * r, 26.2, z + az * r) for r in (4.6, 4.95, 5.05))
        cyl(c0, c1, 2.1, 'darkstone', 18)
        cyl(c0, c2, 1.75, 'white', 18)
    # Little gables over the clocks, and the steep stone roof
    box((x, 30.2, z), (9.4, 10, 9.4), 'buffstone', 0, top=(3, 3))
    for s in (1, 2, 3):
        block(x, 30.2 + s * 2.4, z, 9.6 - s * 1.55, 0.35, 9.6 - s * 1.55, 'cream')
    _gable(x - 2.6, x + 2.6, z - 5, z + 5, 30, 4.2, 'buff', 'z')
    _gable(x - 5, x + 5, z - 2.6, z + 2.6, 30, 4.2, 'buff', 'x')
    for a in (-1, 1):
        for b in (-1, 1):
            _spired(x + a * 4.4, z + b * 4.4, 0.7, 28, 31.6, 3, 'buff', 'buffstone', 6)
    block(x, 40.2, z, 3.6, 0.5, 3.6, 'cream')
    _cone(x, 40.6, z, 1.5, 2.6, 'buffstone', 4)
    return opts()


def masjid_e_tooba():
    # One shallow dome of concrete, 72 m across, without a pillar beneath it, on a low ring of arches
    lathe((0, -5, 0), (0, 1, 0), [(0, 44), (5.6, 44), (5.6, 0)], 'paving', 48)
    n = 28
    cyl((0, 0, 0), (0, 4.6, 0), 33.6, 'cream', 56)
    lathe((0, 3.4, 0), (0, 16, 0), [(0, 36), (0.5, 36), (2.4, 32.2), (4.6, 27.2), (6.8, 21), (8.6, 14), (9.6, 7), (10, 0)], 'marble', 56)
    for i in range(n):
        a = 2 * math.pi * i / n
        # A small shell over every bay, and a slender pillar between two of them
        c = lambda t, r, y: (r * math.sin(a + t), y, -r * math.cos(a + t))
        w = math.pi / n
        v = [c(w * q, r, y + (1 - q * q) * h) for r, y, h in ((36.8, 2.9, 1.9), (31.5, 5.2, 1.0)) for q in (-1, -0.6, 0, 0.6, 1)]
        mesh('shell', v, [(k, k + 1, 6 + k, 5 + k) for k in range(4)] + [(0, 1, 2, 3, 4)], 'white', smooth=False)
        q = lambda t, y: (34.0 * math.sin(a + t), y, -34.0 * math.cos(a + t))
        mesh('bay', [q(-w * 0.72, 0.8), q(w * 0.72, 0.8), q(w * 0.72, 3.4), q(-w * 0.72, 3.4), (0, 1, 0)], [(0, 1, 2, 3), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], 'shade' if i % 7 == 0 else 'darkstone', smooth=False)
        b = a + w
        cyl((36 * math.sin(b), 0.4, -36 * math.cos(b)), (36 * math.sin(b), 3.4, -36 * math.cos(b)), 0.35, 'white', 5)
    _cone(0, 13.2, 0, 0.9, 5, 'white', 8)
    # The pool with its bowls before the door
    block(0, -3, -54, 13, 3.8, 18, 'marble')
    block(0, 0.7, -54, 11, 0.25, 16, 'blue')
    for y, r in ((1.6, 3), (3, 1.9)):
        lathe((0, y - 1, -54), (0, y + 0.4, -54), [(0, 0.4), (0.7, 0.5), (1.2, r), (1.4, r), (1.4, 0)], 'white', 16)
    # The single minaret, 37 m
    x, z = -47, 20
    lathe((x, -4, z), (x, 40, z), [(0, 3.1), (4, 3), (22, 2.5), (22.4, 3.6), (23.6, 3.6), (23.8, 2.3), (32, 1.95), (32.4, 2.8), (33.4, 2.8), (33.6, 1.6), (37, 1.5), (40.6, 0.1)], 'buff', 12)
    for y in (5, 9, 13, 17, 21.6, 26, 30):
        cyl((x, y, z), (x, y + 0.35, z), 3.0 - y * 0.022, 'white', 12)
    return opts()


# From Overture Maps (OpenStreetMap contributors, ODbL)
KMC = [(-46, 30), (-29, 30), (-29, 3), (-5, 2), (-5, 7), (11, 6), (11, -1), (25, -2), (25, 25), (40, 25), (40, -18), (-46, -18)]


def kmc_building():
    # The city's seat, 1932, of pink stone from Jodhpur: a clock tower in the middle and a dome at every end
    walls(KMC, [], -4, 14, 'pinkstone')
    for y, o in ((4.6, 0.4), (9.6, 0.7), (13.6, 1.0)):
        ledge(KMC, [], o, y, 0.6, 'cream')
    for y, h in ((0.8, 3.2), (5.8, 3.2), (10.6, 2.6)):
        panes(KMC, y, h, 2.0, 3.9)
    ledge(KMC, [], -0.3, 14, 1, 'cream')
    ledge(KMC, [], -1.2, 14, 1.1, 'concrete')
    for x in (-20, 26):
        block(x, 0, -19, 12, 15.6, 2.4, 'pinkstone')
        for y, h in ((1, 3.4), (6, 6.8)):
            for e in (-3.6, 0, 3.6):
                arch(x + e, y, -20.2, 2.4, h)
    for x, z, r in ((-43, -15.5, 6.6), (37, -15.5, 6.6), (-39, 27, 5), (33, 22, 5)):
        cyl((x, -4, z), (x, 17, z), r, 'pinkstone', 8)
        for y in (4.6, 9.6, 14, 16.8):
            cyl((x, y, z), (x, y + 0.6, z), r * 1.1, 'cream', 8)
        for y, h in ((0.8, 3.2), (5.8, 3.2), (10.6, 3)):
            _ports(x, z, r * 0.97, y, h, 1.8)
        cyl((x, 17, z), (x, 20, z), r * 0.86, 'pinkstone', 16)
        _ports(x, z, r * 0.87, 17.8, 1.7, 1.0, 12)
        _onion(x, 20, z, r * 0.92, 'pink', 16)
    x, z = 0, -15
    block(x, -4, z, 13, 22, 13, 'pinkstone')
    arch(x, 0.4, z - 6.5, 5.6, 9)
    for e in (-3.4, 0, 3.4):
        arch(x + e, 10.6, z - 6.5, 2, 4.8)
    for y0, y1, w in ((18, 29, 9.4), (29, 37, 8.6)):
        block(x, y0, z, w, y1 - y0, w, 'pinkstone')
        block(x, y1 - 0.4, z, w + 1.8, 0.7, w + 1.8, 'cream')
        for a in (-1, 1):
            for b in (-1, 1):
                cyl((x + a * w * 0.46, y0, z + b * w * 0.46), (x + a * w * 0.46, y1, z + b * w * 0.46), 1.0, 'pinkstone', 8)
    for a in (-1, 1):
        for b in (-1, 1):
            kiosk(x + a * 5.4, 18, z + b * 5.4, 2.6, 'pinkstone', 'pink')
            kiosk(x + a * 4, 37.2, z + b * 4, 1.8, 'pinkstone', 'pink')
    for d, (ax, az) in (('n', (0, -1)), ('s', (0, 1)), ('w', (-1, 0)), ('e', (1, 0))):
        for e in (-2.2, 0, 2.2):
            arch(x + ax * 4.7 + (e if ax == 0 else 0), 20, z + az * 4.7 + (e if az == 0 else 0), 1.5, 6.4, d, 'shade', 0.2)
        c0, c1, c2 = ((x + ax * r, 33, z + az * r) for r in (4.3, 4.7, 4.8))
        cyl(c0, c1, 2.6, 'cream', 18)
        cyl(c0, c2, 2.2, 'white', 18)
    cyl((x, 37, z), (x, 43, z), 3.4, 'pinkstone', 8)
    _ports(x, z, 3.35, 38, 4, 1.4)
    cyl((x, 42.8, z), (x, 43.4, z), 4.2, 'cream', 8)
    _onion(x, 43.2, z, 3.2, 'pink')
    return opts(2048)


KPT = [(-54, 14), (-57, 20), (-39, 30), (-33, 15), (-22, 5), (-15, 1), (-12, 10), (-16, 11), (-12, 22), (0, 16), (-6, -2), (1, -4), (12, -2), (23, 3), (53, 24), (66, 8), (32, -14), (21, -20), (0, -24), (-19, -20), (-34, -11), (-47, 0)]


def port_trust_karachi():
    # The office of the port, 1916: three storeys along a curve, with a dome like that of a capitol in the middle
    walls(KPT, [], -4, 15.4, 'buff')
    for y, o in ((4.8, 0.5), (10.2, 0.8), (14.8, 1.2)):
        ledge(KPT, [], o, y, 0.6, 'cream')
    for y, h, w in ((0.8, 3.4, 2.2), (6, 3.4, 2.0), (11.2, 2.8, 2.0)):
        panes(KPT, y, h, w, 3.8, least=6)
    front = [(-54, 10), (-47, 0), (-34, -11), (-19, -20), (0, -24), (21, -20), (32, -14), (66, 8)]
    back = [(-39, 29), (-32, 14), (-22, 5), (-9, -2), (1, -4), (12, -2), (23, 3), (53, 24)]
    v = []
    for (ax, az), (bx, bz) in zip(front, back):
        v += [(ax, 15.6, az), ((ax + bx) / 2, 19.4, (az + bz) / 2), (bx, 15.6, bz)]
    f = [(0, 1, 2), (21, 22, 23)]
    for i in range(7):
        q = i * 3
        f += [(q, q + 1, q + 4, q + 3), (q + 1, q + 2, q + 5, q + 4), (q, q + 2, q + 5, q + 3)]
    mesh('roof', v, f, 'tile', smooth=False)
    for q in ((-42, -4), (-27, -15.4), (11, -22), (26.6, -17), (49, -3), (-10, -22)):
        cyl((q[0], 5, q[1]), (q[0], 14.8, q[1]), 0.8, 'cream', 8)
    # The middle with its columns, and the pavilions at both ends
    x, z = 0, -15
    block(x, -4, z - 2, 21, 23, 16, 'buff')
    for y in (4.8, 15, 18.6):
        block(x, y, z - 2, 22.6, 0.7, 17.6, 'cream')
    for i in range(6):
        cyl((-8.6 + i * 3.44, 5.4, z - 11), (-8.6 + i * 3.44, 15, z - 11), 0.65, 'cream', 8)
    for e in (-6.9, -3.45, 0, 3.45, 6.9):
        arch(e, 6, z - 10, 2, 5)
        arch(e, 0.6, z - 10, 2, 3.8)
    for (ex, ez), d in (((-46, 13), 40), ((58, 14), -38)):
        n = len(PARTS)
        block(ex, -4, ez, 13, 22, 16, 'buff')
        block(ex, 17.4, ez, 14.4, 0.8, 17.4, 'cream')
        box((ex, 18.2, ez), (13, 3, 16), 'tile', 0, top=(5, 8))
        for ob in PARTS[n:]:
            turn(ob, 'y', d, (ex, 0, ez))
    cyl((x, 18, z), (x, 28, z), 7.4, 'buff', 24)
    for i in range(16):
        a = 2 * math.pi * i / 16
        cyl((x + 8 * math.cos(a), 19.4, z + 8 * math.sin(a)), (x + 8 * math.cos(a), 26.6, z + 8 * math.sin(a)), 0.5, 'cream', 6)
    _ports(x, z, 7.5, 20.4, 5, 1.6, 16)
    for y, r in ((19, 9), (26.6, 9), (29, 7.6)):
        cyl((x, y, z), (x, y + 0.7, z), r, 'cream', 24)
    ribbed(x, 29.6, z, 7.2, 9.6, 'buff', 16, cap=False)
    lathe((x, 37.6, z), (x, 45, z), [(0, 2), (0.6, 2), (0.6, 1.2), (3, 1.2), (3, 1.7), (3.4, 1.7), (5, 0.4), (7.4, 0)], 'cream', 8)
    for a in (-1, 1):
        kiosk(x + a * 9, 19, z - 8, 2.8, 'buff', 'buff')
    flag(x + 5, 29, z - 5, 12, 'pakistan', 6)
    return opts()


def st_patricks_cathedral():
    # Gothic, 1881, of brown stone: two pointed towers beside the gable, and before it the white monument to Christ the King
    N = [(-8, -25), (8, -25), (8, 5), (12, 5), (12, 16), (6, 17), (6, 23), (-6, 23), (-8, 17), (-13, 17), (-13, 6), (-8, 6)]
    walls(N, [], -4, 12, 'brownstone')
    ledge(N, [], 0.4, 11.4, 0.7, 'cream')
    for x, side in ((-8, 'w'), (8, 'e')):
        for i in range(6):
            arch(x, 1.6, -20.6 + i * 4.5, 2, 8.4, side, 'shade', 0.12)
            block(x, -2, -22.8 + i * 4.5, 2.2, 12.6, 1.1, 'brownstone')
    _gable(-8.6, 8.6, -24, 22, 12, 9, 'terracotta', 'z')
    _gable(-13.6, 12.6, 5, 17, 12, 8, 'terracotta', 'x')
    _gable(-8, 8, -26, -23.4, 12, 10, 'brownstone', 'z')
    block(0, -2, -25.2, 13, 14.4, 1.4, 'brownstone')
    arch(0, 0.2, -25.9, 3.6, 6.4)
    for e in (-4, 4):
        arch(e, 0.4, -25.9, 2, 4.8)
    for e in (-3, 0, 3):
        arch(e, 8.2, -25.9, 1.9, 5.8)
    cyl((0, 17, -26), (0, 17, -26.3), 1.5, 'shade', 16)
    for x in (-8.4, 8.4):
        block(x, -4, -24, 5, 22, 5, 'brownstone')
        for y in (7, 17.4):
            block(x, y, -24, 5.8, 0.6, 5.8, 'cream')
        for d, (ax, az) in (('n', (0, -2.5)), ('s', (0, 2.5)), ('w', (-2.5, 0)), ('e', (2.5, 0))):
            arch(x + ax, 1.4, -24 + az, 1.6, 4.4, d, 'shade', 0.15)
            for e in (-1, 1):
                arch(x + ax + (e if ax == 0 else 0), 9.4, -24 + az + (e if az == 0 else 0), 1.1, 6.4, d, 'shade', 0.15)
        _cone(x, 18, -24, 2.7, 12.4, 'terracotta', 8)
        for a in (-1, 1):
            for b in (-1, 1):
                _spired(x + a * 2.3, -24 + b * 2.3, 0.5, 16, 19.4, 3, 'brownstone', 'terracotta', 6)
        cyl((x, 30, -24), (x, 32, -24), 0.12, 'gold', 5)
    # The monument of 1931, on a double stair
    z = -52
    mesh('stair', [(-7, 0, z - 12), (7, 0, z - 12), (7, 4, z - 3), (-7, 4, z - 3), (-7, 0, z - 3), (7, 0, z - 3)], [(0, 1, 2, 3), (2, 3, 4, 5), (0, 3, 4), (1, 2, 5), (0, 1, 5, 4)], 'marble', smooth=False)
    block(0, -3, z + 2, 20, 7, 12, 'marble')
    for x in (-9.4, 9.4):
        for q in range(4):
            block(x, 4, z - 3 + q * 3.4, 0.9, 1.6, 0.9, 'white')
        block(x, 5.4, z + 2, 0.6, 0.3, 11, 'white')
    block(0, 4, z + 2, 6, 3.6, 6, 'marble')
    for a in (-1, 1):
        for b in (-1, 1):
            cyl((a * 2.3, 7.6, z + 2 + b * 2.3), (a * 2.3, 11.4, z + 2 + b * 2.3), 0.35, 'white', 6)
    block(0, 11.4, z + 2, 6, 0.7, 6, 'marble')
    lathe((0, 12, z + 2), (0, 19, z + 2), [(0, 1.7), (1.6, 1.3), (1.6, 0.6), (2.4, 0.75), (4.4, 0.6), (5, 0.3), (5.3, 0.36), (5.8, 0)], 'white', 8)
    return opts()


def bahria_icon():
    # The tallest building of South Asia when it was topped out: a tower of 62 storeys, about 270 m to the roof, and its lower twin
    P = [(-27, -27), (78, -27), (72, 37), (-24, 30)]
    walls(P, [], -5, 22, 'concrete')
    for k in range(5):
        ledge(P, [], 0.15, 1 + k * 4.2, 2.3, 'paleglass')
    ledge(P, [], 0.6, 21.4, 1.2, 'white')
    H, w = 262, 20.5
    ring = lambda k: [(x * k, z * k) for x, z in ((-0.72, -1), (0.72, -1), (0.94, -0.94), (1, -0.72), (1, 0.72), (0.94, 0.94), (0.72, 1), (-0.72, 1), (-0.94, 0.94), (-1, 0.72), (-1, -0.72), (-0.94, -0.94))]
    walls(ring(w), [], 10, H, 'towerglass')
    # One band for two storeys: finer ones flicker from the air
    for f in range(29):
        walls(ring(w + 0.5), [], 24 + f * 8.2, 25.8 + f * 8.2, 'steelroof')
    # Pale frames run up the corners and join above the roof, round an open slot
    for a in (-1, 1):
        for b in (-1, 1):
            walls([(a * w * 0.70, b * w * 1.05), (a * w * 0.97, b * w * 0.99), (a * w * 1.05, b * w * 0.70), (a * w * 0.9, b * w * 0.7), (a * w * 0.70, b * w * 0.9)], [], 10, H + 14, 'steelroof')
    for z in (-w, w):
        block(0, H + 9, z * 0.97, w * 1.7, 5, 2.4, 'steelroof')
        block(0, 22, z * 1.01, 2.2, H - 22, 0.8, 'steelroof')
    for x in (-w, w):
        mesh('slope', [(x - 1.2, H - 1, -w * 0.9), (x + 1.2, H - 1, -w * 0.9), (x + 1.2, H - 1, w * 0.9), (x - 1.2, H - 1, w * 0.9), (x - 1.2, H + 13, -w * 0.9), (x + 1.2, H + 13, -w * 0.9), (x + 1.2, H + 5, w * 0.9), (x - 1.2, H + 5, w * 0.9)], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'steelroof', smooth=False)
    block(0, H, 0, 18, 8, 18, 'concrete')
    cyl((0, H + 8, 0), (0, H + 24, 0), 0.4, 'steel', 6)
    # The lower tower: a grid of pale bands
    x, z = 53, 5
    for f in range(20):
        y = 22 + f * 7.4
        block(x, y, z, 31, 5, 27, 'paleglass')
        block(x, y + 5, z, 32.4, 2.4, 28.4, 'concrete')
    for a in (-1, 1):
        for b in (-1, 1):
            block(x + a * 14.6, 22, z + b * 12.6, 4.4, 152, 4.4, 'concrete')
    block(x, 170, z, 20, 8, 16, 'concrete')
    return opts(2048)


def clock_tower_sialkot():
    # Ochre brick with white quoins in six storeys, each narrower than the last, and a white dome
    ground(17, 17, 0.6, 'paving')
    y = 0.6
    for i, (h, w) in enumerate(((5.6, 7), (5, 6.6), (4, 5.4), (3.6, 4.9), (5, 4.5), (1.9, 3.6))):
        q = w / 2
        block(0, y, 0, w, h, w, 'ochre')
        block(0, y + h - 0.35, 0, w + 0.8, 0.45, w + 0.8, 'white')
        for a in (-1, 1):
            for b in (-1, 1):
                for k in range(int(h / 0.8)):
                    e = 0.9 if k % 2 else 0.5
                    block(a * (q - e / 2 + 0.06), y + k * 0.8, b * (q - e / 2 + 0.06), e, 0.72, e, 'white')
        if i < 5:
            t = (3, 2.3, 1.9, 1.4, 0)[i]
            for d, (ax, az) in (('n', (0, -q)), ('s', (0, q)), ('w', (-q, 0)), ('e', (q, 0))):
                if t:
                    arch(ax, y + (0 if i == 0 else 0.7), az, t, h * 0.74, d, 'white', 0.14, False)
                    arch(ax, y + (0 if i == 0 else 0.95), az, t * 0.62, h * 0.6, d, 'shade', 0.22, False)
                    continue
                for e in (-0.8, 0.8):
                    arch(ax + (e if az else 0), y + 0.3, az + (e if ax else 0), 0.9, 1.5, d, 'shade', 0.14, False)
                c = (ax, y + 3.2, az)
                n = (ax / q, 0, az / q)
                at = lambda f: tuple(u + v * f for u, v in zip(c, n))
                cyl(c, at(0.16), 1.4, 'white', 20)
                cyl(c, at(0.2), 1.1, 'black', 20)
                f = at(0.24)
                rod(f, (f[0], f[1] + 0.9, f[2]), 0.07, 'white', 4)
                rod(f, (f[0] + (0.6 if az else 0), f[1] + 0.15, f[2] + (0.6 if ax else 0)), 0.08, 'white', 4)
        y += h
        if i == 1:
            for a in (-1, 1):
                for b in (-1, 1):
                    block(a * 2.95, y, b * 2.95, 1, 2.4, 1, 'white')
                    lathe((a * 2.95, y + 2.4, b * 2.95), (a * 2.95, y + 3.8, b * 2.95), [(0, 0.6), (0.4, 0.5), (0.9, 0.15), (1.4, 0)], 'white', 8)
    dome(0, y, 0, 1.75, 'white', 16, 1.04, None, 0.85)
    cyl((0, y + 1.8, 0), (0, y + 3.6, 0), 0.07, 'steel', 5)
    return opts()


def sialkot_cathedral():
    # Holy Trinity, 1857: dark red with white quoins, a long nave of buttressed bays and a slender spire at the west end. It lies along x.
    def quoins(x, z, y0, y1, w):
        for k in range(int((y1 - y0) / 1.1)):
            e = w * (1.3 if k % 2 else 0.8)
            block(x, y0 + k * 1.1, z, e, 1, e, 'white')
    walls(rect(-28, 28, -8, 8), [], -4, 10, 'maroon')
    for z in (-8, 8):
        block(0, 9.6, z, 56, 0.6, 0.9, 'white')
        block(0, 3, z, 56, 0.3, 0.5, 'white')
    _gable(-28, 28, -8.5, 8.5, 10, 6.4, 'tin', 'x')
    for x in (-28, 14, 28):  # stepped gables with white copings, at both ends and before the choir
        mesh('gable', [(x + o, y, z) for o in (-0.5, 0.5) for y, z in ((9, -8.6), (10.9, -8.6), (17.6, 0), (10.9, 8.6), (9, 8.6))], [(0, 1, 2, 3, 4), (5, 6, 7, 8, 9), (0, 1, 6, 5), (1, 2, 7, 6), (2, 3, 8, 7), (3, 4, 9, 8), (4, 0, 5, 9)], 'maroon', smooth=False)
        for b in (-1, 1):
            mesh('coping', [(x + o, y, b * z) for o in (-0.7, 0.7) for y, z in ((10.7, 8.9), (11.3, 8.9), (18.2, 0), (17.5, 0))], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'white', smooth=False)
            block(x, 0, b * 8.3, 1.5, 11, 1.5, 'maroon')
            quoins(x, b * 8.3, 0, 12, 1.4)
            _cone(x, 12, b * 8.3, 0.75, 3, 'white', 6)
        block(x, 17.8, 0, 0.3, 1.8, 0.3, 'white')
        block(x, 18.7, 0, 0.3, 0.3, 1.1, 'white')
    for side, b in (('n', -1), ('s', 1)):
        for i in range(8):
            x = -25.4 + i * 5.2
            if i:
                block(x - 2.6, -2, b * 8.5, 1, 11.4, 1.2, 'maroon')
                quoins(x - 2.6, b * 8.6, 0, 9.4, 1.05)
                _cone(x - 2.6, 10.2, b * 8.5, 0.55, 2.4, 'white', 6)
            if i < 7:
                arch(x, 0.5, b * 8, 3.4, 8, side, 'white', 0.16)
                arch(x, 0.6, b * 8, 2.1, 6.7, side, 'darkwood', 0.24)
        arch(25, 1.4, b * 8, 2.6, 6.6, side, 'white', 0.16)
        arch(25, 1.6, b * 8, 1.6, 5.4, side, 'darkwood', 0.24)
        # The porches
        block(18.6, -2, b * 10.4, 5.4, 7, 5, 'maroon')
        _gable(15.6, 21.6, min(b * 7.8, b * 13.2), max(b * 7.8, b * 13.2), 5, 3.4, 'white', 'z')
        arch(18.6, 0.2, b * 12.9, 3.8, 5.6, side, 'white', 0.16)
        arch(18.6, 0.2, b * 12.9, 2.5, 4.6, side, 'shade', 0.24)
        for e in (-2.7, 2.7):
            quoins(18.6 + e, b * 12.8, 0, 6, 1)
            _cone(18.6 + e, 6, b * 12.8, 0.5, 2.2, 'white', 6)
    for x, side in ((-28.5, 'w'), (28.5, 'e')):
        arch(x, 1, 0, 6, 11.6, side, 'white', 0.16)
        arch(x, 1.2, 0, 4.4, 10, side, 'darkwood', 0.24)
        cyl((x, 14, 0), (x + (0.3 if x > 0 else -0.3), 14, 0), 1, 'white', 16)
        cyl((x, 14, 0), (x + (0.4 if x > 0 else -0.4), 14, 0), 0.7, 'shade', 16)
    # The tower before the north-west corner
    x, z = -22, -11.4
    block(x, -4, z, 6, 24, 6, 'maroon')
    for y in (6.6, 13.2, 19.6):
        block(x, y, z, 6.9, 0.6, 6.9, 'white')
    for a in (-1, 1):
        for b in (-1, 1):
            quoins(x + a * 2.8, z + b * 2.8, 0, 19.6, 1.1)
            block(x + a * 2.7, 20, z + b * 2.7, 1, 1.6, 1, 'maroon')
            _cone(x + a * 2.7, 21.6, z + b * 2.7, 0.7, 3.4, 'white', 6)
    for d, (ax, az) in (('n', (0, -3)), ('s', (0, 3)), ('w', (-3, 0)), ('e', (3, 0))):
        for y, w, h in ((1, 2.6, 4.8), (8, 2, 4.4), (14.4, 2.4, 4.6)):
            arch(x + ax, y, z + az, w, h, d, 'white', 0.16)
            arch(x + ax, y + 0.1, z + az, w * 0.62, h * 0.84, d, 'shade', 0.24)
    cyl((x, 20, z), (x, 37, z), 2.6, 'pinkstone', 8, 0.12)
    for i in range(4):
        a = math.pi / 2 * i
        block(x + 2.1 * math.cos(a), 22, z + 2.1 * math.sin(a), 0.9, 2.2, 0.9, 'white')
    cyl((x, 37, z), (x, 39, z), 0.08, 'steel', 5)
    return opts()


def teja_singh_temple():
    # White again since its repair: a tall ribbed tower over the shrine, and a pillared hall of three steps before it
    ground(24, 34, 1.4, 'paving', z=-4)
    block(0, 1.4, 4, 9.4, 5, 9.4, 'white')
    for a in (-1, 1):
        for b in (-1, 1):
            block(a * 3.9, 1.4, 4 + b * 3.9, 2.2, 7, 2.2, 'white')
            spire(a * 3.9, 8.4, 4 + b * 3.9, 2.2, 3, 'white', tip=None)
    for k in range(4):
        block(0, 2.6 + k * 1.1, 4, 10, 0.3, 10, 'cream')
    # The tower, scored from foot to tip and boldest in the middle of each side
    side = [(-1, 0), (-0.62, 0), (-0.62, 0.1), (-0.3, 0.1), (-0.3, 0.22), (0.3, 0.22), (0.3, 0.1), (0.62, 0.1), (0.62, 0)]
    ring = []
    for q in range(4):
        c, d = round(math.cos(math.pi / 2 * q)), round(math.sin(math.pi / 2 * q))
        ring += [(c * a + d * (1 + b), d * a - c * (1 + b)) for a, b in side]
    loft([[(3.5 * k * a, y, 4 + 3.5 * k * b) for a, b in ring] for y, k in ((6.4, 1), (9, 0.98), (12, 0.88), (15, 0.72), (18, 0.52), (20, 0.36), (20.8, 0.24))], 'white')
    lathe((0, 20.6, 4), (0, 23.4, 4), [(0, 0.9), (0.2, 1.5), (0.9, 1.5), (1.2, 0.6), (1.9, 0.7), (2.8, 0)], 'white', 16)
    cyl((0, 21, 4), (0, 25.6, 4), 0.07, 'gold', 5)
    for z0, z1, w, y in ((-6.5, -0.7, 11, 7), (-11, -6.5, 8, 6), (-15, -11, 5.4, 5)):
        for a in (-1, 1):
            for z in (z0 + 0.6, z1 - 0.6):
                cyl((a * (w / 2 - 0.6), 1.4, z), (a * (w / 2 - 0.6), y, z), 0.62, 'white', 12, 0.5)
            block(a * (w / 2 - 0.6), 1.4, (z0 + z1) / 2, 0.5, 1.3, z1 - z0, 'white')
        block(0, y, (z0 + z1) / 2, w + 0.8, 0.5, z1 - z0 + 0.8, 'cream')
        block(0, y + 0.5, (z0 + z1) / 2, w, 1.1, z1 - z0, 'white')
    return opts()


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


# ---------- Delhi ----------

def _ccw(ring):
    a = sum(x0 * z1 - x1 * z0 for (x0, z0), (x1, z1) in zip(ring, ring[1:] + ring[:1]))
    return ring if a > 0 else ring[::-1]


def _grown(ring, d):
    """An outline moved outwards by d metres."""
    r = _ccw(ring)
    out = []
    for i in range(len(r)):
        (ax, az), (bx, bz), (cx, cz) = r[i - 1], r[i], r[(i + 1) % len(r)]
        l0, l1 = math.hypot(bx - ax, bz - az), math.hypot(cx - bx, cz - bz)
        n0, n1 = ((bz - az) / l0, (ax - bx) / l0), ((cz - bz) / l1, (bx - cx) / l1)
        k = d / max(0.35, 1 + n0[0] * n1[0] + n0[1] * n1[1])
        out.append((bx + (n0[0] + n1[0]) * k, bz + (n0[1] + n1[1]) * k))
    return out


def walls(ring, courts, y0, y1, mat):
    """A building of any outline around its open courts."""
    from mathutils.geometry import tessellate_polygon
    rings = [ring] + list(courts)
    flat = [p for r in rings for p in r]
    n = len(flat)
    v = [(x, y0, z) for x, z in flat] + [(x, y1, z) for x, z in flat]
    f, o = [], 0
    for r in rings:
        f += [(o + i, o + (i + 1) % len(r), n + o + (i + 1) % len(r), n + o + i) for i in range(len(r))]
        o += len(r)
    for t in tessellate_polygon([[Vector((x, z, 0)) for x, z in r] for r in rings]):
        f += [tuple(t), tuple(n + i for i in t)]
    return mesh('walls', v, f, mat, smooth=False)


def ledge(ring, courts, out, y, h, mat):
    return walls(_grown(ring, out), [_grown(c, -out) for c in courts], y, y + h, mat)


def panes(ring, y, h, w, step, mat='shade', off=0.12, inward=False, least=5.0):
    """Windows all along an outline: plain panes just before the wall, that look outwards."""
    r = _ccw(ring)
    v, f = [], []
    for (x0, z0), (x1, z1) in zip(r, r[1:] + r[:1]):
        l = math.hypot(x1 - x0, z1 - z0)
        if l < least:
            continue
        ux, uz = (x1 - x0) / l, (z1 - z0) / l
        s = -off if inward else off
        k = max(1, int((l - 1) / step))
        for i in range(k):
            t = l * (i + 0.5) / k
            a, b = ((x0 + ux * (t + q * w / 2) + uz * s, z0 + uz * (t + q * w / 2) - ux * s) for q in (-1, 1))
            c = [(a[0], y, a[1]), (a[0], y + h, a[1]), (b[0], y + h, b[1]), (b[0], y, b[1])]
            f.append(tuple(range(len(v), len(v) + 4)))
            v += c[::-1] if inward else c
    me = bpy.data.meshes.new('panes')
    me.from_pydata([B(p) for p in v], [], f)
    ob = bpy.data.objects.new('panes', me)
    bpy.context.collection.objects.link(ob)
    ob['paint'] = mat
    PARTS.append(ob)
    return ob


def posts(ring, y, h, r, step, mat, seg=6, skip=()):
    """Columns along the sides of an outline, except the sides numbered in skip."""
    q = _ccw(ring)
    for e, ((x0, z0), (x1, z1)) in enumerate(zip(q, q[1:] + q[:1])):
        if e in skip:
            continue
        k = max(1, round(math.hypot(x1 - x0, z1 - z0) / step))
        for i in range(k):
            x, z = lerp(x0, x1, i / k), lerp(z0, z1, i / k)
            cyl((x, y, z), (x, y + h, z), r, mat, seg, r * 0.88)


def rect(x0, x1, z0, z1):
    return [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]


def ribbed(x, y, z, r, h, mat, n=16, cap=True):
    """A temple dome of stone rings, scored from top to bottom."""
    prof = [(0, 1.0), (0.1, 1.04), (0.3, 0.98), (0.55, 0.78), (0.78, 0.48), (0.92, 0.22)]
    ring = lambda t, k: [(x + r * k * (1 if i % 2 else 0.9) * math.cos(math.pi * i / n), y + t * h, z + r * k * (1 if i % 2 else 0.9) * math.sin(math.pi * i / n)) for i in range(2 * n)]
    loft([ring(t, k) for t, k in prof], mat)
    if cap:
        lathe((x, y + h * 0.9, z), (x, y + h * 1.5, z), [(0, r * 0.2), (h * 0.05, r * 0.3), (h * 0.1, r * 0.3), (h * 0.14, r * 0.12), (h * 0.22, r * 0.16), (h * 0.3, r * 0.04), (h * 0.42, 0)], mat, 8)


def india_gate():
    # 42 m high, over the avenue. The lawns, pools and roads around it are on the city's own plan.
    ground(40, 30, 0.7, 'paving')
    ground(31, 21.5, 1.6, 'redstone')
    W, D = 27.5, 17.6
    for s in (-1, 1):
        x = s * (W / 4 + 4.55 / 2)
        w = W / 2 - 4.55
        block(x, 1.6, 0, w, 26, D, 'buff')
        block(x, 1.6, 0, w + 1.4, 3, D + 1.4, 'buff')
        block(x, 13.6, 0, w + 0.8, 0.7, D + 0.8, 'buff')
        block(x, 20.6, 0, w + 0.9, 0.8, D + 0.9, 'buff')
        arch(s * (W / 2 + 0.1), 4.6, 0, 5.4, 11.5, 'e' if s > 0 else 'w', 'shade', 0.1, False)
        for z in (-1, 1):
            # Long sunk panels with a wreath above them, on both faces
            block(x, 6, z * (D / 2 + 0.05), w * 0.56, 6.4, 0.1, 'cream')
            block(x, 15.2, z * (D / 2 + 0.05), w * 0.56, 4.4, 0.1, 'cream')
            cyl((x, 24, z * (D / 2)), (x, 24, z * (D / 2 + 0.3)), 1.5, 'cream', 12)
    n = 12
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        x0, x1 = 4.6 * math.cos(a1), 4.6 * math.cos(a0)
        y0 = 19.6 + 4.6 * max(math.sin(a0), math.sin(a1)) - 0.25
        block((x0 + x1) / 2, y0, 0, x1 - x0, 27.6 - y0, D, 'buff')
    # The deep cornice, then the attic in steps up to the shallow bowl
    block(0, 26.4, 0, W + 1.2, 0.6, D + 1.2, 'cream')
    box((0, 27.6, 0), (W + 1.4, 0.9, D + 1.4), 'shade', 0)
    block(0, 28.3, 0, W + 4.6, 0.8, D + 4.6, 'buff')
    for y, h, w, d in ((29.1, 1.6, 27, 17), (30.7, 1.5, 25.6, 15.8), (32.2, 5.2, 21, 12.6), (37.4, 1.1, 13.4, 10.4), (38.5, 0.9, 9.8, 8.6)):
        block(0, y, 0, w, h, d, 'buff')
    for z in (-1, 1):
        block(0, 33.6, z * 6.36, 9.6, 1.9, 0.12, 'cream')
        for i, t in enumerate((-3.4, -1.7, 0, 1.7, 3.4)):
            block(t, 33.9, z * 6.44, 0.9 if i != 2 else 0.4, 1.3, 0.1, 'shade')
        for s in (-1, 1):
            cyl((s * 6.7, 34.6, z * 6.3), (s * 6.7, 34.6, z * 6.5), 1.2, 'cream', 12)
    lathe((0, 39.4, 0), (0, 42, 0), [(0, 2.4), (0.7, 2.2), (1.4, 4.1), (2.4, 4.6), (2.4, 4.1), (1.7, 0)], 'buff', 18)
    # The canopy 150 m east of it, over a statue of black granite
    lathe((0, -7, -150), (0, 1, -150), [(0, 11), (7.6, 11), (7.6, 0)], 'redstone', 16)
    for x in (-1, 1):
        for z in (-1, 1):
            for a, b in ((3.6, 3.6), (3.6, 1.9), (1.9, 3.6)):
                cyl((x * a, 0.6, -150 + z * b), (x * a, 13, -150 + z * b), 0.5, 'cream', 8)
    block(0, 13, -150, 9.6, 1.4, 9.6, 'cream')
    block(0, 14.4, -150, 11, 0.5, 11, 'cream')
    block(0, 14.9, -150, 7.6, 2.2, 7.6, 'cream')
    dome(0, 17, -150, 3.3, 'cream', 14, 1, None, 0.75)
    block(0, 0.6, -150, 3.4, 1.4, 3.4, 'redstone')
    lathe((0, 2, -150), (0, 10, -150), [(0, 1.3), (2.6, 0.9), (5.4, 1.3), (6.6, 0.5), (7, 0.7), (7.9, 0.5), (8.4, 0)], 'black', 10)
    return opts()


# The line of the walls from Overture Maps (OpenStreetMap contributors, ODbL)
RED_FORT = [(-24, -8), (-325, -19), (-405, 60), (-412, 176), (-417, 389), (-341, 470), (-250, 490), (312, 490), (404, 405), (527, 214), (514, 205), (511, 153), (518, 140), (416, 88), (333, 1), (24, -8)]


def red_fort():
    rampart(RED_FORT[:4], 18, 5, 'redstone', 80, 7.5, top=True)
    rampart(RED_FORT[3:7], 15, 5, 'redstone', 95, 6.5)
    rampart(RED_FORT[6:8], 9, 5, 'redstone', 190, 6.5)
    rampart(RED_FORT[7:13], 14, 5, 'redstone', 100, 6.5)
    rampart(RED_FORT[12:], 18, 5, 'redstone', 80, 7.5, top=True)
    # A string course along the great wall that looks at the city
    for a, b in ((RED_FORT[0], RED_FORT[1]), (RED_FORT[-2], RED_FORT[-1])):
        n = 24
        for i in range(n):
            x, z = lerp(a[0], b[0], (i + 0.5) / n), lerp(a[1], b[1], (i + 0.5) / n)
            arch(x, 11, z - 2.6, 4, 4.4, 'n', 'terracotta', 0.12)
    def gate(x, z, name):
        """A great gate: two eight-sided towers with an open kiosk on each, and between them a row of seven small domes."""
        block(x, -7, z + 3, 49 if name else 34, 26, 20, 'redstone')
        for s in (-1, 1):
            lathe((x + s * 14.5, -7, z - 6), (x + s * 14.5, 33, z - 6), [(0, 9.6), (7, 9.2), (18, 8.8), (18.2, 9.5), (19.2, 9.5), (19.2, 8.6), (30.4, 8.2), (30.8, 9.6), (32, 9.6), (32, 0)], 'redstone', 8)
            for y in (2.5, 13.5):
                arch(x + s * 14.5, y, z - 14.9, 4, 7.4, 'n', 'terracotta', 0.3)
                arch(x + s * 14.5, y + 0.6, z - 15.2, 2.4, 5, 'n', 'shade', 0.2)
            kiosk(x + s * 14.5, 25, z - 6, 11, 'redstone', 'redstone', 12)
        block(x, -7, z - 5, 20, 33.5, 14, 'redstone')
        block(x, 0, z - 12.2, 14, 20, 0.5, 'terracotta')
        arch(x, 0, z - 12.6, 9.6, 16.5, 'n', 'redstone', 0.3)
        arch(x, 0, z - 13, 5.4, 9.5)
        block(x, 26.5, z - 6, 20.6, 0.8, 9, 'redstone')
        for i in range(7):
            kiosk(x - 8.4 + i * 2.8, 27.3, z - 9, 2.5, 'redstone')
        for s in (-1, 1):
            cyl((x + s * 10, 26, z - 10), (x + s * 10, 35, z - 10), 0.8, 'redstone', 8, 0.5)
            dome(x + s * 10, 35, z - 10, 0.9, 'marble', 8, tip=None)
    gate(0, 0, True)
    group(lambda: gate(-411, 153, False), ('y', 88, (-411, 0, 153)))
    flag(0, 27, -2, 14, 'india', 9)
    # The outwork that hides the Lahori Gate from the road
    out = [(-38, -11), (-38, -60), (38, -60), (38, -11)]
    rampart(out, 12, 4, 'redstone', 200, 5.5)
    for s in (-1, 1):
        kiosk(s * 38, 14.5, -60, 7, 'redstone', 'redstone')
    # The covered bazaar, the drum house and the Hall of Public Audience
    block(0, -7, 60, 27, 16, 96, 'redstone')
    for s in (-1, 1):
        arches(16, 14, 106, 0.6, s * 13.6, 3.6, 5.4, 'e' if s > 0 else 'w')
    block(-8, -7, 222, 30, 20, 16, 'redstone')
    arch(-8, 0.4, 213.8, 7, 10)
    arch(-8, 0.4, 230.2, 7, 10, 's')
    for s in (-1, 1):
        for y in (0.6, 6.8):
            for x in (6.5, 11.5):
                arch(-8 + s * x, y, 213.8, 3, 4.6)
        kiosk(-8 + s * 12.5, 13, 222, 4, 'redstone')
    block(-8, -7, 352, 54, 17.6, 30, 'redstone')
    ledge(rect(-35, 19, 337, 367), [], 1.6, 9.2, 0.5, 'redstone')
    arches(9, -34, 18, 0.8, 336.8, 4.6, 6.6)
    for s, d in ((-35.2, 'w'), (19.2, 'e')):
        arches(3, 338, 366, 0.8, s, 6, 6.6, d)
    for x in (-32, 16):
        kiosk(x, 10.6, 340, 4, 'redstone')
    # Barracks of the nineteenth century, on their mapped places
    for x0, x1, z0, z1, h in ((-344, -221, 326, 346, 13), (-374, -258, 121, 137, 6), (144, 207, 303, 335, 11), (57, 120, 301, 331, 11), (232, 297, 305, 336, 11), (322, 386, 308, 339, 11), (232, 275, 109, 136, 7), (116, 158, 108, 134, 7), (14, 65, 129, 145, 7), (-131, -88, 325, 350, 9), (-197, -155, 324, 350, 9), (-341, -241, 389, 397, 6), (50, 86, 402, 437, 7)):
        r = rect(x0, x1, z0, z1)
        walls(r, [], -4, h, 'cream')
        ledge(r, [], 0.8, h - 0.4, 0.7, 'tile')
        for f in range(max(1, int(h / 4.2))):
            panes(r, 0.9 + f * 4.2, 2.7, 2.2, 4.4, 'shade')
    # The marble palaces on their terrace over the old bank of the river
    block(0, -7, 466, 330, 11, 42, 'courtstone')
    for x0, x1, h, mat in ((-152, -123, 7, 'marble'), (-33, 16, 8, 'marble'), (30, 57, 7.5, 'marble'), (72, 102, 9, 'marble'), (114, 148, 6.5, 'marble')):
        r = rect(x0, x1, 455, 479)
        walls(r, [], 4, 4 + h, mat)
        ledge(r, [], 1.6, 4 + h - 1.4, 0.4, mat)
        for z, d in ((454.8, 'n'), (479.2, 's')):
            arches(5, x0 + 1, x1 - 1, 4.3, z, (x1 - x0) / 6.6, h * 0.68, d)
        for x in (x0 + 2, x1 - 2):
            for z in (457, 477):
                kiosk(x, 4 + h, z, 3, 'marble')
    lathe((44, 4, 482), (44, 15, 482), [(0, 5), (8, 5), (8, 5.6), (8.6, 5.6), (8.6, 0)], 'marble', 8)
    dome(44, 12.6, 482, 4.6, 'copper', 12)
    # The Pearl Mosque
    walls(rect(108, 122, 424, 442), [], -2, 9, 'marble')
    for x in (-4.5, 0, 4.5):
        dome(115 + x, 9, 438, 2.2 if x else 2.9, 'marble', 12)
    return opts(2048)


def qutub_minar():
    # Flutes, sharp and round by turns, on three storeys of red stone; the upper two are marble with bands of red.
    lathe((0, -7, 0), (0, 0.8, 0), [(0, 11), (7.8, 11), (7.8, 0)], 'paving', 24)
    def storey(y0, y1, r0, r1, mat, depth):
        n = 48
        ring = lambda y, r: [((r - depth * (k % 4 in (1, 3)) * 0.5 - depth * (k % 4 == 2)) * math.cos(2 * math.pi * k / n), y, (r - depth * (k % 4 in (1, 3)) * 0.5 - depth * (k % 4 == 2)) * math.sin(2 * math.pi * k / n)) for k in range(n)]
        loft([ring(y0, r0), ring(y1, r1)], mat)
    levels = [(0, 29, 7.15, 5.2, 'terracotta', 0.7), (29, 44.7, 4.9, 4.0, 'terracotta', 0.5), (44.7, 57, 3.75, 3.0, 'terracotta', 0.45), (57, 65, 2.8, 2.3, 'marble', 0.15), (65, 72.5, 2.15, 1.45, 'cream', 0.2)]
    for y0, y1, r0, r1, mat, dp in levels:
        storey(y0, y1, r0, r1, mat, dp)
        # Balconies on stalactites of stone
        lathe((0, y1 - 2.6, 0), (0, y1 + 1.2, 0), [(0, r1), (1.4, r1 + 0.6), (2.2, r1 + 1.25), (3.4, r1 + 1.25), (3.4, r1 * 0.9)], 'cream', 24)
    for f in (0.2, 0.42, 0.62, 0.8):
        r = lerp(7.15, 5.2, f) + 0.05
        cyl((0, 29 * f, 0), (0, 29 * f + 1.2, 0), r + 0.08, 'cream', 32)
    for y, r in ((36, 4.55), (50.5, 3.45), (59.5, 2.7), (68, 1.9)):
        cyl((0, y, 0), (0, y + 0.9, 0), r + 0.08, 'cream' if y < 55 else 'terracotta', 28)
    arch(0, 0.8, -7.0, 1.8, 4.6)
    # The old mosque beside it: a court of pillared halls, the iron pillar, and the ruin of its great screen of arches
    ground(60, 60, 0.8, 'courtstone', z=-36, x=-30)
    for x0, x1, z0, z1 in ((-59, -1, -65, -58), (-59, -1, -13, -6), (-8, -1, -58, -13)):
        r = rect(x0, x1, z0, z1)
        block((x0 + x1) / 2, 4.8, (z0 + z1) / 2, x1 - x0, 1, z1 - z0, 'courtstone')
        posts(r, 0.8, 4, 0.35, 3.6, 'courtstone', 4)
    for z in (-61, -36, -10):
        dome(-4.5, 5.8, z, 2.6, 'courtstone', 12, 1, None, 0.7)
    for z0, h, w in ((-93, 9, 6), (-80, 12, 7), (-66, 7, 4), (-56, 9.6, 6), (-46.5, 9.6, 6), (-36, 16, 8.4), (-25.5, 9.6, 6), (-15.5, 8, 6), (-4, 10, 7), (9, 13, 7)):
        for s in (-1, 1):
            block(-57, -2, z0 + s * (w / 2 + 0.9), 2.6, 2 + h * (0.82 if s > 0 and w == 7 else 1), 1.9, 'courtstone')
        n = 6
        for i in range(n):
            a = -1 + 2 * (i + 0.5) / n
            y0 = h * (0.62 + 0.3 * (1 - abs(a)) ** 0.7)
            block(-57, y0, z0 + a * w / 2, 2.6, h + 0.6 - y0, w / n + 0.05, 'courtstone')
    cyl((-44, 0.8, -36), (-44, 7.6, -36), 0.26, 'black', 8, 0.17)
    # Alai Darwaza, the southern gate, under its flat white dome
    walls(rect(-23, -5.5, 8, 25.5), [], -5, 14, 'redstone')
    ledge(rect(-23, -5.5, 8, 25.5), [], 0.3, 13, 1.6, 'marble')
    for x, z, d in ((-14.25, 7.9, 'n'), (-14.25, 25.6, 's'), (-23.1, 16.75, 'w'), (-5.4, 16.75, 'e')):
        for q in (-1, 1):
            for y in (1.2, 6.6):
                p = q * 6.2
                arch(x + p if d in 'ns' else x, y, z if d in 'ns' else z + p, 2.6, 4.4, d, 'marble', 0.1)
                arch(x + p if d in 'ns' else x, y + 0.4, z if d in 'ns' else z + p, 1.7, 3.2, d, 'shade', 0.25)
        arch(x, 0.4, z, 6.4, 11.4, d, 'marble', 0.12)
        arch(x, 0.4, z, 4.4, 9, d, 'shade', 0.3)
    lathe((-14.25, 14, 16.75), (-14.25, 22, 16.75), [(0, 7.6), (1.8, 7.4), (3.6, 6.2), (5.2, 3.8), (6.1, 1.1), (7, 0)], 'marble', 20)
    # Alai Minar: the stump of a tower that was to be twice as high
    lathe((-10, -7, -154), (-10, 25, -154), [(0, 12.5), (8, 12.5), (8, 11), (17, 10.6), (31, 9.6), (32, 6), (31.4, 0)], 'terracotta', 16)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        block(-10 + 10.6 * math.cos(a), 1, -154 + 10.6 * math.sin(a), 2.4, 5, 2.4, 'shade')
    # The tomb and school of Alauddin, roofless around their court
    walls([(-116, 11), (-68, 11), (-68, 36), (-74, 71), (-80, 71), (-80, 18), (-109, 18), (-109, 71), (-116, 71)], [], -5, 6.5, 'courtstone')
    panes([(-116, 11), (-68, 11), (-68, 36), (-74, 71), (-80, 71), (-80, 18), (-109, 18), (-109, 71), (-116, 71)], 1, 3.6, 2.2, 5.5)
    walls(rect(-104, -88, 58, 72), [], -5, 10, 'courtstone')
    arch(-96, 0.6, 57.8, 5, 8)
    # Imam Zamin's little tomb by the gate
    walls(rect(4, 11, 13, 20), [], -4, 5, 'cream')
    dome(7.5, 5.4, 16.5, 3, 'marble', 12)
    return opts()


def _leaf(at, half, r, y, mat, point=2.0, crease=0.05, thick=0.7, n=8):
    """A folded leaf of the lotus: it swells above its foot and ends in a sharp tip. crease: how far its middle stands out."""
    rings = []
    m = len(r)
    for i in range(m):
        t = i / (m - 1)
        w = math.radians(half) * max(0.03, (1 - t ** point) * (0.9 + 0.36 * min(t, 0.28)))
        row = []
        for off in (0, -thick):
            for k in (range(n + 1) if off == 0 else range(n, -1, -1)):
                u = 2 * k / n - 1
                q = (r[i] + off) * (1 + crease * (1 - abs(u)) - 0.02)
                row.append((q * math.sin(at + w * u), y[i], -q * math.cos(at + w * u)))
        rings.append(row)
    return loft(rings, mat)


def lotus_temple():
    # 27 leaves in rings of nine, 34 m high, over a podium with nine pools
    polar = lambda deg, r: (r * math.sin(math.radians(deg)), -r * math.cos(math.radians(deg)))
    rim = [polar(20 * i, 69 if i % 2 else 57) for i in range(18)]
    walls(rim, [], -7, 1.4, 'courtstone')
    for i in range(9):
        c = 40 * i + 20
        pool = [polar(c - 15.5, 38), polar(c - 17, 54.5), polar(c, 65), polar(c + 17, 54.5), polar(c + 15.5, 38), polar(c, 36)]
        walls(pool, [], 1.3, 1.62, 'white')
        walls(_grown(pool, -0.9), [], 1.5, 1.72, 'blue')
    lathe((0, 1, 0), (0, 4, 0), [(0, 36), (2.6, 36), (2.6, 0)], 'marble', 36)
    for i in range(9):
        a = math.radians(40 * i)
        b = a + math.radians(20)
        _leaf(b, 22.5, [29.5, 31, 31.4, 30.4, 28.2, 25, 21.2], [3.4, 7, 11, 15, 19, 22.8, 26], 'marble', 2.6, 0.08)
        _leaf(a, 22.5, [24.4, 25.4, 24.9, 22.6, 18.4, 12.6, 6.4], [3.4, 9, 15, 21, 26.6, 31, 34.6], 'marble', 4.6, 0.08)
        # The way in under each inner leaf: a canopy that opens outwards, dark below
        p = lambda d, r, y: (r * math.sin(a + math.radians(d)), y, -r * math.cos(a + math.radians(d)))
        v = [p(-18, 31, 3.4), p(0, 37.5, 9.4), p(18, 31, 3.4), p(0, 26, 14.5), p(-17, 30, 3.4), p(0, 35.6, 8.4), p(17, 30, 3.4), p(0, 25, 12.8)]
        mesh('way in', v, [(0, 1, 3), (1, 2, 3), (4, 5, 7), (5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'marble', smooth=False)
    lathe((0, 3, 0), (0, 32, 0), [(0, 27), (7, 26), (14, 22), (21, 16), (26, 9), (27.5, 0)], 'window', 27)
    return opts()


# Outlines from Overture Maps (OpenStreetMap contributors, ODbL), about the middle of the dome
RASHTRAPATI = [(94, -10), (94, -68), (70, -67), (70, -26), (-78, -26), (-78, -73), (-101, -73), (-101, -9), (-104, -9), (-104, 32), (-99, 32), (-99, 94), (-62, 94), (-62, 66), (61, 65), (61, 94), (95, 94), (95, 37), (66, 37), (66, -10)]
RASHTRAPATI_COURTS = [rect(-70, -41, -19, 38), rect(34, 60, -15, 40), rect(-82, -74, 51, 80), rect(74, 82, 52, 80), rect(-14, 14, 36, 46)]


def rashtrapati_bhavan():
    # The old Viceroy's House: a base of red stone, two storeys of cream stone under one deep ledge, and the dome over all
    R, C = [(x - 0, z) for x, z in RASHTRAPATI], RASHTRAPATI_COURTS
    walls(_grown(R, 1.2), C, -7, 5, 'redstone')
    walls(R, C, 5, 19.5, 'cream')
    ledge(R, C, 1.8, 16.8, 0.6, 'redstone')
    ledge(R, C, 0.3, 19.5, 1.2, 'redstone')
    ledge(R, C, -0.9, 20.7, 0.25, 'cream')
    panes(_grown(R, 1.2), 1, 2.4, 1.5, 6.6)
    for y, h, w in ((6.6, 5, 1.9), (13, 2.6, 1.7)):
        panes(R, y, h, w, 5.2)
        for c in C[:2]:
            panes(c, y, h, w, 5.2, inward=True)
    # The front: a long row of columns above a broad flight of steps
    block(-4, 5, -29, 74, 0.6, 9, 'redstone')
    block(-4, 5.4, -26.3, 72, 12, 0.5, 'shade')
    for i in range(20):
        if i in (6, 13):
            continue
        cyl((-38 + i * 3.58, 5.4, -32), (-38 + i * 3.58, 17, -32), 0.95, 'cream', 8, 0.82)
    block(-4, 17, -29.6, 77, 2.6, 8, 'cream')
    block(-4, 19.6, -29.6, 79, 0.6, 10, 'redstone')
    block(-4, 20.2, -28, 40, 2.6, 9, 'cream')
    block(-4, -7, -33, 76, 12.4, 4, 'redstone')
    for i in range(8):
        block(-4, -7, -36 - i * 2.2, 62, 11.8 - i * 0.68, 2.3, 'redstone')
    # Loggias at the ends of the wings
    for x0, x1 in ((-101, -78), (70, 94)):
        m = (x0 + x1) / 2
        block(m, 5.6, -73.4 if x0 < 0 else -68.4, x1 - x0 - 6, 11, 0.6, 'shade')
        for i in range(4):
            cyl((x0 + 4.4 + i * (x1 - x0 - 8.8) / 3, 5, -74 if x0 < 0 else -69), (x0 + 4.4 + i * (x1 - x0 - 8.8) / 3, 16.8, -74 if x0 < 0 else -69), 0.85, 'cream', 8)
    # The rounded garden front in the west
    block(-1, 5.4, 65.6, 60, 11, 0.6, 'shade')
    for i in range(14):
        cyl((-29 + i * 4.3, 5, 67), (-29 + i * 4.3, 17, 67), 0.8, 'cream', 8)
    block(-1, 17, 66.4, 62, 2.4, 3.4, 'cream')
    # Chhatris and saucer fountains on the roof
    for x in (-46, 38):
        block(x, 20.6, -20, 11, 3, 8, 'cream')
        for q in (-3, 3):
            kiosk(x + q, 23.6, -20, 3.6, 'cream', 'redstone')
    for x, z in ((-90, -62), (82, -57), (-90, 80), (82, 80), (-90, 10), (82, -20), (-52, 56), (52, 56)):
        kiosk(x, 20.6, z, 4.4, 'cream', 'redstone')
    # The dome, after the great stupa of Sanchi: a square foot with corner turrets, a tall drum of cream stone, a band of
    # railings and a dark open ring, and the shell of copper with the flag on it
    z = 8
    block(-4, 19, z, 42, 5, 42, 'cream')
    block(-4, 24, z, 43.4, 0.6, 43.4, 'redstone')
    for a in (-1, 1):
        for b in (-1, 1):
            block(-4 + a * 16.5, 24.6, z + b * 16.5, 6, 3.6, 6, 'cream')
            dome(-4 + a * 16.5, 28.2, z + b * 16.5, 2.6, 'cream', 10, 1, None, 0.6)
    lathe((-4, 24, z), (-4, 45, z), [(0, 16.6), (1.6, 16.6), (1.8, 15.2), (9.4, 14.8), (9.6, 15.8), (10.4, 15.8), (10.6, 14.6), (13.4, 14.4), (13.6, 15.4), (14.4, 15.4), (14.6, 13.4)], 'cream', 36)
    lathe((-4, 35.1, z), (-4, 37.3, z), [(0, 14.75), (2.2, 14.6)], 'redstone', 36)
    lathe((-4, 38.4, z), (-4, 41.8, z), [(0, 13.6), (3.2, 13.4)], 'shade', 36)
    for i in range(24):
        a = 2 * math.pi * i / 24
        cyl((-4 + math.cos(a) * 13.9, 38.4, z + math.sin(a) * 13.9), (-4 + math.cos(a) * 13.9, 41.4, z + math.sin(a) * 13.9), 0.42, 'cream', 5)
        if i % 2:
            block(-4 + math.cos(a) * 14.9, 27.4, z + math.sin(a) * 14.9, 1.5, 3.6, 1.5, 'shade')
    lathe((-4, 41.2, z), (-4, 54, z), [(0, 15), (0.7, 15), (0.8, 13.7), (3.4, 13.5), (6.2, 12), (8.6, 9.3), (10.4, 5.6), (11, 2.4), (11.6, 2.4), (11.6, 0)], 'patina', 36)
    flag(-4, 52.6, z, 13, 'india', 7)
    # The Jaipur Column in the forecourt, white on a red base, with a lotus and a star of glass on top
    x, z = -6, -211
    block(x, -5, z, 13, 9, 13, 'redstone')
    block(x, 4, z, 7, 4, 7, 'redstone')
    lathe((x, 7.6, z), (x, 46, z), [(0, 2.3), (1.4, 1.9), (27, 1.45), (27.6, 2.5), (28.6, 2.5), (28.8, 1.2), (30, 1.2)], 'cream', 12)
    lathe((x, 36.6, z), (x, 41, z), [(0, 0.7), (1.2, 1.9), (2.4, 1.6), (3.4, 0.5)], 'bronze', 10)
    lathe((x, 39.6, z), (x, 45, z), [(0, 0.2), (1.8, 1.1), (3.6, 0.2), (5, 0)], 'white', 6)
    return opts(2048)


def _secretariat(s):
    """One of the two blocks. s: 1 for the South Block, -1 for the North Block, which mirrors it."""
    m = lambda ring: [(s * x, z) for x, z in ring]
    R = m([(66, -169), (78, -169), (78, -161), (104, -161), (104, -169), (115, -169), (115, -98), (193, -98), (193, -43), (156, -43), (156, 40), (193, 40), (193, 90), (152, 90), (152, 190), (142, 190), (142, 183), (114, 183), (114, 191), (103, 191), (103, 93), (68, 93), (68, 40), (94, 40), (94, -38), (66, -38)])
    C = [m(rect(*c)) for c in ((146, 171, -82, -57), (94, 119, -80, -56), (117, 135, -40, -22), (118, 135, 14, 32), (148, 173, 52, 78), (95, 119, 53, 76), (114, 138, 111, 131), (120, 135, 144, 158), (77, 102, -139, -112))]
    walls(_grown(R, 1), C, -7, 6, 'redstone')
    walls(R, C, 6, 20, 'cream')
    ledge(R, C, 1.7, 17.2, 0.5, 'cream')
    ledge(R, C, 0.3, 20, 1.3, 'redstone')
    ledge(R, C, -0.9, 21.3, 0.25, 'cream')
    panes(_grown(R, 1), 1.2, 3, 2, 6.4)
    for y, h in ((7.4, 3.4), (12.8, 2.8)):
        panes(R, y, h, 1.7, 4.8)
        for c in C:
            panes(c, y, h, 1.7, 5.6, inward=True)
    # Deep pillared porches towards the avenue, each with a small dome over it
    for z0, z1 in ((-96, -80), (-54, -37), (38, 53), (79, 94)):
        zc = (z0 + z1) / 2
        r = m(rect(48, 66, z0, z1))
        walls(r, [], -7, 6, 'redstone')
        block(s * 59, 6, zc, 13, 13, (z1 - z0) - 6, 'shade')
        q = m(rect(50, 65, z0 + 1.4, z1 - 1.4))
        posts(q, 6, 12, 0.85, 4, 'cream', 8)
        walls(r, [], 18, 19.4, 'cream')
        ledge(r, [], 2, 19.4, 0.7, 'cream')
        walls(_grown(r, -2), [], 20.1, 23, 'cream')
        kiosk(s * 57, 23, zc, 5.4, 'cream', 'redstone', 10)
    # The dome in the middle of the block, on an eight-sided drum
    x, z = s * 126, -4
    block(x, 19, z, 30, 6, 30, 'cream')
    block(x, 25, z, 31.4, 0.7, 31.4, 'cream')
    for a in (-1, 1):
        for b in (-1, 1):
            kiosk(x + a * 12.4, 25.7, z + b * 12.4, 5, 'cream', 'cream')
    lathe((x, 25, z), (x, 36, z), [(0, 11.6), (8, 11.2), (8.2, 12.6), (9, 12.6), (9, 10.4)], 'cream', 8)
    for i in range(8):
        a = math.pi * (i + 0.5) / 4
        block(x + math.cos(a) * 10.4, 27, z + math.sin(a) * 10.4, 2.6, 4.6, 2.6, 'shade')
    lathe((x, 33.6, z), (x, 50, z), [(0, 10.6), (2, 10.8), (5, 9.8), (7.6, 7.4), (9.4, 4.4), (10, 2.2), (12, 2.2), (12, 3), (12.6, 3), (13.6, 1.2), (16, 0)], 'cream', 24)
    # The tower over the eastern wing
    x, z = s * 91, -149
    block(x, 19, z, 17, 6, 17, 'cream')
    block(x, 25, z, 10.4, 20, 10.4, 'cream')
    for y in (27.5, 35):
        for d, q in (('n', (x, z - 5.2)), ('s', (x, z + 5.2)), ('w', (x - 5.2, z)), ('e', (x + 5.2, z))):
            arch(q[0], y, q[1], 2.6, 5.4, d)
    block(x, 44.4, z, 12, 0.8, 12, 'cream')
    lathe((x, 45, z), (x, 60, z), [(0, 4.6), (6.4, 4.4), (6.5, 5.6), (7.2, 5.6), (7.3, 4), (9, 3.7), (10.6, 2.3), (11.4, 0.7), (14, 0)], 'cream', 12)
    for i in range(8):
        a = math.pi * i / 4
        block(x + math.cos(a) * 3.9, 46, z + math.sin(a) * 3.9, 1.5, 4.4, 1.5, 'shade')
    # The low walls of the terraces, and the four columns given by the dominions
    for r in (rect(116, 187, -166, -161), rect(182, 187, -161, -99)):
        walls(m(r), [], -7, 5, 'redstone')
    for z in (-112, -20):
        cyl((s * 44, -5, z), (s * 44, 5, z), 1.6, 'redstone', 4)
        cyl((s * 44, 4, z), (s * 44, 18, z), 0.75, 'redstone', 8, 0.6)
        lathe((s * 44, 18, z), (s * 44, 21, z), [(0, 0.7), (0.6, 1.4), (1.4, 1.4), (1.6, 0.6), (3, 0)], 'copper', 8)


def south_block():
    _secretariat(1)
    return opts(2048)


def north_block():
    _secretariat(-1)
    return opts(2048)


def old_parliament():
    # A ring 174 m across with a walk of 144 columns, three chambers in its court and a dome over the hall between them
    circle = lambda r, n=72, a0=0.0: [(r * math.sin(2 * math.pi * i / n + a0), -r * math.cos(2 * math.pi * i / n + a0)) for i in range(n)]
    court = circle(66, 48)
    walls(circle(88), [court], -7, 5.2, 'redstone')
    walls(circle(82), [court], 5.2, 15, 'cream')
    for i in range(144):
        a = 2 * math.pi * (i + 0.5) / 144
        x, z = 86.2 * math.sin(a), -86.2 * math.cos(a)
        cyl((x, 5.2, z), (x, 14.2, z), 0.78, 'cream', 6)
    panes(circle(82.1), 5.6, 7.2, 4.6, 6.6, 'shade')
    panes(circle(88.1), 1.4, 2.2, 1.6, 4)
    walls(circle(87.4), [court], 14.2, 15.6, 'cream')
    walls(circle(90), [circle(80)], 15.6, 16.2, 'cream')
    walls(circle(84), [court], 16, 21.4, 'cream')
    panes(circle(84.1), 17.4, 1.9, 1.7, 5, 'shade', least=2)
    walls(circle(84.8), [circle(82.6)], 21.4, 22.2, 'redstone')
    panes(court, 5, 7, 2.4, 5, inward=True)
    for d in (-60, 60, 180):
        # A chamber: a fan between the ring and the hall
        at = lambda e, r: (r * math.sin(math.radians(d + e)), -r * math.cos(math.radians(d + e)))
        fan = [at(-29, 67), at(-31, 52), at(-34, 30), at(-22, 20), at(22, 20), at(34, 30), at(31, 52), at(29, 67)]
        walls(fan, [], -4, 15, 'cream')
        panes(fan, 4, 6, 2, 5)
        fan2 = [at(e, r) for e, r in ((-22, 60), (-24, 36), (24, 36), (22, 60), (0, 64))]
        walls(fan2, [], 15, 18.4, 'cream')
        x, z = at(0, 48)
        lathe((x, 18, z), (x, 22, z), [(0, 11), (1.6, 8.6), (2.6, 4), (3, 0)], 'tile', 16)
        # Its porch in the outer ring, between the chambers
        g = (math.sin(math.radians(d + 60)), -math.cos(math.radians(d + 60)))
        group(lambda: (block(0, -7, -92, 17, 20, 12, 'redstone'), arch(0, 0, -98, 7, 9), block(0, 13, -92, 18.6, 0.8, 13.6, 'redstone')), ('y', -(d + 60), (0, 0, 0)))
    lathe((0, -4, 0), (0, 40, 0), [(0, 21), (20, 21), (20, 22), (21, 22), (21, 18.6), (26, 18), (26.2, 19), (27, 19), (27, 16.4), (29.4, 14.6), (31.6, 10.4), (33, 4.6), (33.2, 2.4), (36, 2.2), (36.4, 2.8), (38, 1.2), (39.6, 0)], 'cream', 32)
    for i in range(16):
        a = math.pi * i / 8
        block(17.6 * math.sin(a), 17.8, -17.6 * math.cos(a), 2.2, 3, 2.2, 'shade')
    flag(0, 34, 4, 9, 'india', 6)
    return opts(2048)


# Outline from Overture Maps (OpenStreetMap contributors, ODbL)
SANSAD = [(-23, -105), (22, -105), (96, 25), (95, 33), (77, 61), (71, 65), (-73, 65), (-79, 61), (-95, 34), (-96, 26)]


def new_parliament():
    # A triangle with its corners cut off: the two chambers and the Constitution Hall stand inside a ring of offices
    court = [(-12, -82), (11, -82), (69, 20), (58, 42), (-58, 42), (-69, 20)]
    walls(_grown(SANSAD, 1.4), [court], -7, 5, 'redstone')
    walls(SANSAD, [court], 5, 21, 'white')
    ledge(SANSAD, [court], 1.6, 17.6, 0.6, 'white')
    ledge(SANSAD, [court], 0.4, 21, 1.5, 'redstone')
    walls(_grown(SANSAD, -5), [[(-15, -88), (14, -88), (76, 21), (63, 48), (-63, 48), (-76, 21)]], 21, 24, 'redstone')
    walls(_grown(SANSAD, -6), [[(-14, -87), (13, -87), (75, 21), (62, 47), (-62, 47), (-75, 21)]], 24, 24.3, 'buffstone')
    # Tall windows between pilasters
    panes(SANSAD, 6, 6.2, 2.4, 5.4)
    panes(SANSAD, 13.4, 3.6, 2.4, 5.4)
    panes(court, 5, 11, 2.6, 5.4, inward=True)
    # The three great gates, in the middle of each cut corner and of the long sides
    for x, z, d in ((-0.5, -107, 0), (0, 67, 180), (60, -39, 60.4), (-60, -39, -60.4)):
        group(lambda: (block(x, -7, z, 34 if d in (0, 180) else 26, 31, 7, 'redstone'), block(x, 5, z - 3.4, 28 if d in (0, 180) else 21, 15, 0.8, 'shade'),
                       [cyl((x - 12 + 4.8 * i, 5, z - 4.6), (x - 12 + 4.8 * i, 20, z - 4.6), 0.9, 'cream', 8) for i in range(6)] if d in (0, 180) else [cyl((x - 9 + 4.5 * i, 5, z - 4.6), (x - 9 + 4.5 * i, 20, z - 4.6), 0.9, 'cream', 8) for i in range(5)],
                       block(x, 20, z - 2.4, 32 if d in (0, 180) else 25, 2.6, 7, 'cream')), ('y', -d, (x, 0, z)))
    # Lok Sabha and Rajya Sabha, each under a low vaulted roof, seven-sided like a fan
    for s, k in ((-1, 1.0), (1, 0.9)):
        fan = [(s * x, z) for x, z in ((9, 40), (9, 12), (24, -14), (45, -30), (60, -10), (68, 14), (58, 38))]
        walls(fan, [], -4, 20, 'white')
        panes(fan, 7, 9, 2.6, 6)
        ledge(fan, [], 1, 20, 1, 'redstone')
        cx, cz = sum(p[0] for p in fan) / 7, sum(p[1] for p in fan) / 7
        ring = lambda t, y: [(cx + (x - cx) * t, y, cz + (z - cz) * t) for x, z in fan]
        loft([ring(0.93, 21), ring(0.9, 23.4 * k + 1), ring(0.66, 26.6 * k + 1), ring(0.3, 28 * k + 1)], 'buffstone')
    # The hall of the constitution, six-sided and open in its middle, and the foyer with the lions of Ashoka
    six = lambda r, x=-2, z=-53: [(x + r * math.sin(math.pi * i / 3 + math.pi / 6), z + r * math.cos(math.pi * i / 3 + math.pi / 6)) for i in range(6)]
    walls(six(29), [six(18)], -4, 22, 'white')
    panes(six(29), 7, 9, 2.4, 5.4)
    ledge(six(29), [six(18)], 1, 22, 1.2, 'redstone')
    walls(six(18), [], 4, 6, 'courtstone')
    lathe((-2, -4, -8), (-2, 34, -8), [(0, 17), (26, 17), (26, 18), (27.4, 18), (27.4, 13), (33, 12), (33, 13), (34, 13), (34, 7), (37, 6.4), (37, 0)], 'white', 12)
    lathe((-2, 33, -8), (-2, 40, -8), [(0, 2.8), (0.8, 2.8), (1, 2), (2, 2.3), (4.4, 2), (5.4, 1.5), (6.4, 0)], 'bronze', 10)
    for a in range(4):
        q = math.pi * a / 2
        block(-2 + 1.6 * math.cos(q), 35, -8 + 1.6 * math.sin(q), 1.5, 3.4, 1.5, 'bronze')
    flag(-0.5, 24, -100, 12, 'india', 7)
    return opts(2048)


def jama_masjid_delhi():
    # On its rock 9 m over the streets: a court of red stone with gates on three sides, and the hall of striped domes
    _court(116, 116, 9, 'redstone', 27, -64)
    _hall(76, 24, 12.4, 41, 9, 'redstone', 9.4, 19, 'black')
    ground(84, 30, 9.4, 'redstone', z=41)
    for x in (-1, 1):
        # Minarets of red stone with stripes of marble from foot to top
        minaret(x * 40.5, 32, 40, 2.9, 'redstone', 9, (0.33, 0.62, 0.9), foot=2)
        for i in range(8):
            a = math.pi * (i + 0.5) / 4
            rod((x * 40.5 + 2.8 * math.cos(a), 11, 32 + 2.8 * math.sin(a)), (x * 40.5 + 2.0 * math.cos(a), 49, 32 + 2.0 * math.sin(a)), 0.3, 'marble', 4)
        for z in (-60, 48):
            kiosk(x * 55, 15.5, z, 6.4, 'redstone')
        # The side gates with their stairs
        d = 'e' if x > 0 else 'w'
        block(x * 57, 0, -9, 13, 24, 21, 'redstone')
        arch(x * 63.6, 9, -9, 8, 12, d)
        for y in (9.6, 16.6):
            for q in (-7, 7):
                arch(x * 63.6, y, -9 + q, 3.4, 5.4, d, 'terracotta', 0.3)
        for i in range(5):
            kiosk(x * 57, 24, -17 + i * 4, 2.4, 'redstone')
        for i in range(8):
            block(x * (64.6 + i * 1.6), -7, -9, 1.7, 15.4 - i * 1.1, 26 + i * 1.6, 'redstone')
        cyl((x * 9.4, 20, 27), (x * 9.4, 33, 27), 1, 'redstone', 8, 0.8)
        kiosk(x * 9.4, 33, 27, 2, 'marble')
    block(0, 8.6, -8, 16, 0.7, 15, 'marble')
    block(0, 9.3, -8, 13.6, 0.12, 12.6, 'pool')
    return opts()


def akshardham():
    # Stone carved without steel, in pink sandstone and white marble: a star-shaped plan, nine domes that climb to the middle
    star = lambda a, b, c, d, w: [(-w, -a), (w, -a), (w, -b), (d, -b), (d, -c), (c, -c), (c, -d), (b, -d), (b, -w), (a, -w), (a, w), (b, w), (b, d), (c, d), (c, c), (d, c), (d, b), (w, b), (w, a), (-w, a), (-w, b), (-d, b), (-d, c), (-c, c), (-c, d), (-b, d), (-b, w), (-a, w), (-a, -w), (-b, -w), (-b, -d), (-c, -d), (-c, -c), (-d, -c), (-d, -b), (-w, -b)]
    # It stands in a lake, with a colonnade of two storeys around three sides
    walls(rect(-64, 64, -50, 60), [], -7, 0.35, 'courtstone')
    walls(rect(-60, 60, -46, 56), [], 0.2, 0.55, 'pool')
    block(0, -1, -52, 26, 2.2, 16, 'paving')
    arcade = [(-70, -50), (-64, -50), (-64, 60), (64, 60), (64, -50), (70, -50), (70, 66), (-70, 66)]
    walls(arcade, [], -7, 7.4, 'pinkstone')
    ledge(arcade, [], 0.9, 3.6, 0.4, 'pinkstone')
    ledge(arcade, [], 0.9, 7.4, 0.5, 'pinkstone')
    for y in (0.6, 4.3):
        panes(arcade, y, 2.6, 2.2, 3.8)
    for x, z in [(s * 67, -47 + 22 * i) for s in (-1, 1) for i in range(6)] + [(-40 + 20 * i, 63) for i in range(5)]:
        ribbed(x, 7.9, z, 3, 3, 'pinkstone', 6)
    walls(_grown(star(39, 34, 28, 20, 9.5), 4), [], -7, 1, 'paving')
    base = star(39, 34, 28, 20, 9.5)
    walls(_grown(base, 2.4), [], 0, 2.4, 'courtstone')
    walls(_grown(base, 1.2), [], 2.4, 5, 'pinkstone')
    body = _grown(base, -2.6)
    walls(body, [], 5, 15, 'pinkstone')
    panes(body, 6, 7, 1.7, 3.4, 'shade', least=3)
    posts(base, 5, 9, 0.62, 3.3, 'pinkstone', 6)
    for y, o, h in ((13.6, 1.4, 0.6), (15, 0.6, 1.2)):
        ledge(base, [], o, y, h, 'pinkstone')
    walls(_grown(base, -0.8), [], 16.2, 17.4, 'pinkstone')
    for i in range(4):
        n = len(PARTS)
        # A porch on each side with its stairs, dark between the pillars
        block(0, 5, -37.6, 12, 8.6, 1.2, 'shade')
        for k in range(6):
            block(0, -2, -42.6 - k * 1.5, 15, 6.4 - k * 0.8, 1.6, 'courtstone')
        for x, z, r, y in ((0, -31.5, 6.4, 17.4), (0, -20.5, 6.6, 22), (21, -21, 6.0, 17.4), (13.6, -28.5, 4.0, 17.4), (28.5, -13.6, 4.0, 17.4), (12.4, -12.4, 5.2, 25)):
            cyl((x, y - 5, z), (x, y + 1.8, z), r * 1.02, 'pinkstone', 12)
            lathe((x, y + 1.6, z), (x, y + 2.4, z), [(0, r * 1.16), (0.7, r * 1.16)], 'pinkstone', 12)
            ribbed(x, y + 2.3, z, r, r * 0.95, 'pinkstone' if r < 6.2 else 'cream', 8)
        for x, z in ((8.6, -37.4), (-8.6, -37.4)):
            spire(x, 16.2, z, 3.6, 6, 'pinkstone')
        for ob in PARTS[n:]:
            turn(ob, 'y', 90 * i, (0, 0, 0))
    eight = lambda r: [(r * math.cos(math.pi * (i + 0.5) / 4), r * math.sin(math.pi * (i + 0.5) / 4)) for i in range(8)]
    walls(eight(27), [], 16, 21.6, 'pinkstone')
    ledge(eight(27), [], 0.8, 21.2, 0.6, 'pinkstone')
    walls(eight(19.5), [], 21, 26.6, 'pinkstone')
    ledge(eight(19.5), [], 0.8, 26.2, 0.6, 'pinkstone')
    walls(eight(13), [], 26, 31, 'pinkstone')
    panes(eight(13), 27.4, 2.8, 1.6, 2.6)
    ledge(eight(13), [], 1.1, 30.6, 0.6, 'pinkstone')
    ribbed(0, 31.2, 0, 11.6, 9.2, 'cream', 20)
    flag(0, 41, 0, 5, 'india', 3)
    return opts(2048)


def humayuns_tomb():
    ground(112, 112, 0.6, 'paving')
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


def _finial(x, y, z, r, mat='gold'):
    """A ribbed gilt dome like an opened lotus, with its tall tip."""
    ribbed(x, y, z, r, r * 1.15, mat, 14, False)
    lathe((x, y + r, z), (x, y + r * 2.4, z), [(0, r * 0.3), (r * 0.15, r * 0.4), (r * 0.3, r * 0.14), (r * 0.5, r * 0.2), (r * 0.7, r * 0.05), (r * 1.3, 0)], mat, 8)


def _sikh_gate(x, z, w, d, h, side, clock=False):
    """A white gatehouse of the precinct, with a tall arch and a cluster of domes. side: where the pool is."""
    block(x, 0.8, z, w, h, d, 'marble')
    ledge([(x - w / 2, z - d / 2), (x + w / 2, z - d / 2), (x + w / 2, z + d / 2), (x - w / 2, z + d / 2)], [], 0.6, h - 0.6, 0.7, 'white')
    other = {'n': 's', 's': 'n', 'e': 'w', 'w': 'e'}[side]
    for q in (side, other):
        ax, az = {'n': (x, z - d / 2), 's': (x, z + d / 2), 'e': (x + w / 2, z), 'w': (x - w / 2, z)}[q]
        arch(ax, 1, az, 8.6, h * 0.66, q, 'cream', 0.15)
        arch(ax, 1, az, 7, h * 0.6, q, 'shade', 0.25)
        for o in (-1, 1):
            for y in (2, h * 0.45):
                p = (ax + o * 7.4, az) if q in 'ns' else (ax, az + o * 7.4)
                arch(p[0], y, p[1], 2.4, h * 0.27, q, 'shade', 0.15)
    top = 0.8 + h
    along = (1, 0) if side in 'ns' else (0, 1)
    span = (w if side in 'ns' else d) / 2 - 2
    if clock:
        block(x, top, z, 7, 5, 7, 'marble')
        for q in 'nsew':
            cx, cz = {'n': (0, -3.6), 's': (0, 3.6), 'e': (3.6, 0), 'w': (-3.6, 0)}[q]
            cyl((x + cx, top + 2.6, z + cz), (x + cx * 1.03, top + 2.6, z + cz * 1.03), 1.5, 'cream', 16)
            cyl((x + cx, top + 2.6, z + cz), (x + cx * 1.05, top + 2.6, z + cz * 1.05), 1.2, 'black', 16)
        top_ = top + 5
    else:
        block(x, top, z, 8, 1.6, 8, 'marble')
        top_ = top + 1.6
    dome(x, top_, z, 3.6, 'marble', 18)
    for o in (-1, 1):
        dome(x + along[0] * o * span * 0.55, top, z + along[1] * o * span * 0.55, 2.3, 'marble', 14)
        kiosk(x + along[0] * o * span, top, z + along[1] * o * span, 2.8, 'marble', 'marble')


def golden_temple():
    # The gilded shrine stands on a platform in its pool; a causeway joins it to the gate at the front, beyond which stands
    # the white Akal Takht. White arcades run around the pool, with a gatehouse in the middle of each side.
    inner = [(-88, -94), (89, -86), (91, 87), (-87, 83)]
    outer = [(-105, -111), (103, -103), (106, 103), (-104, 99)]
    pool = [(-75, -80), (75, -76), (78, 77), (-74, 71)]
    walls(_grown(outer, 5), [pool], -7, 0.8, 'marble')
    walls(_grown(pool, 2.2), [pool], 0.8, 1.0, 'courtstone')
    walls(_grown(pool, 1), [], -7, 0.3, 'pool')
    walls(outer, [inner], 0.8, 12.4, 'marble')
    for y in (6.2, 11.9):
        ledge(outer, [inner], 0.7, y, 0.6, 'white')
    panes(inner, 1.2, 4.2, 2.6, 4.2, 'shade', inward=True)
    panes(inner, 7.6, 3, 1.8, 4.2, 'shade', inward=True)
    panes(outer, 1.6, 3.2, 1.8, 5, 'window')
    panes(outer, 7.6, 3, 1.8, 5, 'window')
    for x, z in outer:
        kiosk(x * 0.94, 12.4, z * 0.93, 5, 'marble', 'marble')
    for x in (-60, -32, 32, 60):
        for z in (92, -98 if abs(x) > 40 else 92):
            dome(x, 12.2, z, 2.3, 'marble', 12)
    _sikh_gate(-96, -4, 18, 26, 16, 'e')
    _sikh_gate(98, -6, 19, 30, 15, 'w', True)
    _sikh_gate(-6, 93, 28, 18, 16, 'n')
    # The causeway gate, with its gilt cap
    block(4, 0.8, -98, 30, 11.6, 22, 'marble')
    ledge(rect(-11, 19, -109, -87), [], 0.7, 7, 0.6, 'white')
    ledge(rect(-11, 19, -109, -87), [], 0.7, 12, 0.6, 'white')
    for z, q in ((-109, 'n'), (-87, 's')):
        arch(1, 1, z, 5, 5.6, q, 'gold', 0.12)
        arch(1, 1, z, 4, 5, q, 'shade', 0.2)
        arches(6, -10, 18, 8, z, 2, 3, q)
        for x in (-6, 8, 14):
            arch(x, 1.4, z, 2.4, 4.2, q, 'shade', 0.14)
    for x in (-8, 16):
        for z in (-106, -90):
            kiosk(x, 12.6, z, 2.8, 'marble', 'gold')
    _finial(4, 12.6, -98, 2.4)
    # Platform, rail and causeway
    plat = [(-11, -14), (10, -14), (10, 8), (4, 14), (-5, 14), (-11, 8)]
    walls(plat, [], -5, 1.4, 'marble')
    ledge(plat, [], 0.25, 0.3, 0.5, 'tileblue')
    posts(plat, 1.4, 1.1, 0.2, 2.1, 'marble', 5, (0,))
    block(0, -5, -50, 6.4, 6.4, 74, 'marble')
    for x in (-3, 3):
        for i in range(12):
            block(x, 1.4, -84 + i * 6.2, 0.4, 2, 0.4, 'marble')
            lathe((x, 3.4, -84 + i * 6.2), (x, 4.4, -84 + i * 6.2), [(0, 0.34), (0.4, 0.42), (1, 0.05)], 'gold', 6)
        block(x, 2.1, -50, 0.14, 0.2, 68, 'gold')
    # The shrine: marble below, gilt copper above
    H = [(-6.8, -10), (6.8, -10), (6.8, 6.6), (3.6, 10), (-3.6, 10), (-6.8, 6.6)]
    walls(H, [], 1.4, 5.4, 'marble')
    panes(H, 1.7, 2.9, 1.5, 3, 'shade')
    walls(_grown(H, 0.15), [], 5.4, 10.2, 'gold')
    panes(_grown(H, 0.15), 6.5, 2.1, 1.1, 2.1, 'shade', 0.1)
    ledge(H, [], 1.0, 5.2, 0.3, 'gilt')
    ledge(H, [], 1.5, 9.8, 0.35, 'gold')
    ledge(H, [], 0.4, 10.1, 0.5, 'gilt')
    walls(_grown(H, -0.1), [], 10.4, 12.9, 'gold')
    panes(_grown(H, -0.1), 11, 1.3, 1.0, 1.5, 'gilt', 0.08)
    ledge(H, [], 0.35, 12.7, 0.35, 'gold')
    for a, b in ((-1, -10), (1, -10), (-1, 5.6), (1, 5.6)):
        x, z = a * 5.7, b * 0.88
        block(x, 12.9, z, 2.7, 0.8, 2.7, 'gold')
        for i in (-1, 1):
            for k in (-1, 1):
                cyl((x + i, 13.7, z + k), (x + i, 15.3, z + k), 0.18, 'gold', 5)
        block(x, 15.2, z, 3.1, 0.25, 3.1, 'gold')
        _finial(x, 15.4, z, 1.2)
    for i in range(7):
        for x in (-6.6, 6.6):
            lathe((x, 13, -6.6 + i * 1.7), (x, 14, -6.6 + i * 1.7), [(0, 0.3), (0.4, 0.4), (1, 0.03)], 'gold', 6)
    for i in range(5):
        lathe((-3.2 + i * 1.6, 13, -9.8), (-3.2 + i * 1.6, 14, -9.8), [(0, 0.3), (0.4, 0.4), (1, 0.03)], 'gold', 6)
    block(0, 12.9, -1.6, 8.4, 2.5, 8.4, 'gold')
    arches(4, -3.8, 3.8, 13.3, -5.8, 1.1, 1.6)
    ledge(rect(-4.2, 4.2, -5.8, 2.6), [], 0.5, 15.2, 0.3, 'gold')
    _finial(0, 15.5, -1.6, 4.1)
    # The Akal Takht: five white storeys that step back to a great gilt dome
    X, Z = 10, -134
    block(X, -7, -138, 82, 7.8, 60, 'marble')
    for x in (-34, 45):
        block(x, 0.8, -138, 8, 5.4, 56, 'marble')
        arches(12, -164, -112, 1.2, x + (4 if x < 0 else -4), 2.8, 3.8, 'e' if x < 0 else 'w')
    front = lambda w, d, c: [(X - w / 2, Z - d / 2), (X + w / 2, Z - d / 2), (X + w / 2, Z + d / 2 - c), (X + w / 4, Z + d / 2), (X - w / 4, Z + d / 2), (X - w / 2, Z + d / 2 - c)]
    y = 0.8
    for w, d, h, pw, ph in ((46, 23, 5, 2.4, 2.6), (44, 22, 5, 2.8, 3.8), (41, 20, 4.6, 2.6, 3.4), (30, 17, 4, 1.5, 2)):
        f = front(w, d, 4)
        walls(f, [], y if y > 1 else -4, y + h, 'marble')
        panes(f, y + 0.8, ph, pw, pw + 1.5, 'shade')
        ledge(f, [], 1.5, y + h - 0.3, 0.45, 'white')
        ledge(f, [], 1.3, y + h + 0.15, 0.9, 'marble')
        y += h
        if w in (41, 30):
            for a in (-1, 1):
                x = X + a * (w / 2 - 2.4)
                cyl((x, y, Z + 3), (x, y + 3.6, Z + 3), 1.4, 'marble', 8)
                kiosk(x, y + 3.6, Z + 3, 3, 'marble', 'gold')
    block(X, y, Z, 11.6, 4.6, 11.6, 'marble')
    arches(3, X - 5, X + 5, y + 0.9, Z + 5.8, 2.2, 3, 's')
    ledge(rect(X - 5.8, X + 5.8, Z - 5.8, Z + 5.8), [], 0.8, y + 4.4, 0.5, 'gold')
    cyl((X, y + 4.6, Z), (X, y + 6, Z), 5, 'gold', 20)
    _finial(X, y + 6, Z, 5.5)
    for x in (-24, -20.5):
        cyl((x, 0, -121), (x, 42, -121), 0.42, 'saffron', 8)
        lathe((x, 42, -121), (x, 44, -121), [(0, 0.5), (0.8, 0.9), (2, 0.05)], 'gold', 8)
        mesh('pennant', [(x, 41.5, -121), (x, 38, -121), (x + 5, 39.4, -121), (x, 41.5, -120.9), (x, 38, -120.9), (x + 5, 39.4, -120.9)], [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], 'saffron', smooth=False)
    # The Ramgarhia Bunga east of the pool, with its two watch towers of brick
    block(32, 0.8, 120, 50, 7.4, 26, 'terracotta')
    block(32, 8, 120, 51, 0.7, 27, 'cream')
    panes(rect(7, 57, 107, 133), 1.6, 3.6, 2.4, 4.4, 'shade')
    for x in (14, 52):
        p = [(0, 3.9), (8, 3.6), (8.2, 4.4), (9.4, 4.4), (9.6, 3.4), (22, 3.1), (22.2, 4.4), (23.4, 4.4), (23.6, 3), (32, 2.8)]
        lathe((x, 0, 114), (x, 32, 114), p, 'terracotta', 8)
        for h, r in ((8, 4.7), (22, 4.7), (32, 4.5)):
            cyl((x, h, 114), (x, h + 1.3, 114), r, 'cream', 8)
        cyl((x, 33.3, 114), (x, 38.4, 114), 2.5, 'cream', 8)
        _ports(x, 114, 2.4, 34.2, 3, 0.9)
        cyl((x, 38.4, 114), (x, 39, 114), 3.4, 'cream', 8)
        dome(x, 39, 114, 2.9, 'marble', 14)
    return opts()


def durgiana_temple():
    # Built in the 1920s in the likeness of the Golden Temple: a hall in a pool, its upper walls and dome gilt
    pool = [(-77, -62), (76, -64), (76, -37), (72, -37), (74, 36), (80, 36), (81, 61), (-76, 64)]
    outer = [(-84, -70), (83, -71), (90, 67), (-86, 68)]
    walls(_grown(outer, 3), [pool], -7, 0.8, 'marble')
    walls(_grown(pool, 1), [], -7, 0.3, 'pool')
    ring = [(-83, -69), (82, -70), (89, 66), (-85, 67)]
    inner = [(-79, -64), (78, -65.5), (83, 62), (-79, 64.5)]
    walls(ring, [inner], 0.8, 6.4, 'marble')
    ledge(ring, [inner], 0.5, 6.1, 0.5, 'cream')
    panes(inner, 1.2, 3.6, 2.2, 4, 'shade', inward=True)
    panes(ring, 1.6, 2.8, 1.6, 5, 'window')
    plat = [(-13, -13), (13, -13), (16, -6), (16, 6), (13, 12), (-13, 12)]
    walls(plat, [], -5, 1.4, 'marble')
    posts(plat, 1.4, 1.1, 0.2, 2.2, 'marble', 5, (0,))
    block(0, -5, -40, 5.6, 6.4, 54, 'marble')
    for x in (-2.7, 2.7):
        for i in range(11):
            block(x, 1.4, -64 + i * 5, 0.35, 1.7, 0.35, 'gold')
        block(x, 2.6, -40, 0.14, 0.2, 52, 'gold')
    H = rect(-6.6, 6.6, -9, 7.6)
    walls(H, [], 1.4, 7.2, 'marble')
    panes(H, 1.8, 2.6, 1.3, 2.7, 'shade')
    panes(H, 5, 1.6, 1.1, 2.7, 'shade')
    ledge(H, [], 0.7, 4.5, 0.3, 'white')
    walls(_grown(H, 0.1), [], 7.2, 10.4, 'gold')
    panes(_grown(H, 0.1), 7.7, 2.2, 1.7, 2.3, 'gilt', 0.1)
    ledge(H, [], 1.0, 10.2, 0.4, 'gold')
    for i in range(9):
        for x in (-7, 7):
            lathe((x, 10.6, -8 + i * 1.9), (x, 11.6, -8 + i * 1.9), [(0, 0.3), (0.4, 0.42), (1, 0.03)], 'gold', 6)
    for x in (-6, 6):
        for z in (-8.4, 7):
            kiosk(x, 10.6, z, 2, 'gold', 'gold')
    cyl((0, 10.6, -0.7), (0, 12.4, -0.7), 3.3, 'gold', 16)
    _finial(0, 12.4, -0.7, 3.4)
    flag(0.2, 16.4, -0.7, 5, 'india', 0.01)
    # The gate at the front
    block(5, 0.8, -90, 26, 8.6, 40, 'marble')
    ledge(rect(-8, 18, -110, -70), [], 0.6, 9, 0.6, 'cream')
    panes(rect(-8, 18, -110, -70), 2, 2.8, 1.6, 4.4, 'window')
    for z, q in ((-110, 'n'), (-70, 's')):
        arch(3, 1, z, 6.6, 7.2, q, 'gold', 0.2)
        arch(3, 1, z, 5.2, 6.2, q, 'shade', 0.3)
    for x in (-5, 15):
        kiosk(x, 9.6, -107, 3.6, 'marble', 'gold')
    _finial(5, 9.6, -104, 2.4)
    return opts()


KHALSA = [(-10, -9), (-68, -2), (-66, 17), (-6, 9), (-5, 23), (-2, 43), (-58, 50), (-51, 98), (-37, 96), (-41, 64), (1, 59), (27, 60), (68, 51), (72, 82), (86, 80), (80, 32), (25, 39), (22, 20), (21, 6), (80, -2), (77, -20), (18, -12)]


def khalsa_college():
    # Indo-Saracenic, 1892: pink stone in two arcaded storeys, red domes at the ends of its wings and a clock tower under a
    # great red dome in the middle
    A = [(x - 5, z) for x, z in KHALSA]
    walls(A, [], -4, 11, 'pink')
    for y, h in ((5.3, 0.5), (10.6, 0.6)):
        ledge(A, [], 0.5, y, h, 'cream')
    panes(A, 0.9, 3.9, 2.0, 3.1, 'shade')
    panes(A, 6.3, 3.4, 1.6, 2.5, 'shade')
    ledge(A, [], 0.1, 11.1, 1.0, 'pink')
    s = math.radians(-7)
    at = lambda u, w: (u * math.cos(s) - w * math.sin(s), -11 + u * math.sin(s) + w * math.cos(s))
    def tower(u, w, r, y0, y1, cap):
        x, z = at(u, w)
        cyl((x, y0, z), (x, y1, z), r, 'pink', 8)
        cyl((x, y1, z), (x, y1 + 0.5, z), r * 1.3, 'cream', 8)
        kiosk(x, y1 + 0.5, z, r * 1.8, 'pink', 'tile')
    def cap(u, w, r, y):
        x, z = at(u, w)
        cyl((x, y, z), (x, y + r * 0.45, z), r * 1.02, 'pink', 16)
        dome(x, y + r * 0.45, z, r, 'tile', 18, 1.04, 'gilt', 0.95)
    # Pavilions along the front: gables with a balcony, then the ends with a dome
    def slab(u, w, wide, deep, y0, y1, mat):
        c = [at(u + a * wide / 2, w + b * deep / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        walls(c, [], y0, y1, mat)
        return c
    for q in (-1, 1):
        c = slab(q * 38, 4, 13, 16, -4, 14, 'pink')
        ledge(c, [], 0.5, 13.6, 0.6, 'cream')
        panes(c, 1, 4, 3.4, 4.6, 'shade'); panes(c, 6.4, 5, 3.4, 4.6, 'shade')
        slab(q * 38, -4.8, 6, 2, 5.6, 6.8, 'tile')
        for u in (-5.6, 5.6):
            for w in (-3, 11):
                tower(q * 38 + u, w, 1.0, 13, 16, True)
        c = slab(q * 66, 5, 17, 21, -4, 13, 'pink')
        ledge(c, [], 0.5, 12.6, 0.6, 'cream')
        panes(c, 1, 4, 2.2, 3.4, 'shade'); panes(c, 6.4, 4.4, 2.2, 3.4, 'shade')
        cap(q * 66, 5, 6.2, 13)
        for u in (-7.6, 7.6):
            for w in (-4.6, 14.6):
                tower(q * 66 + u, w, 1.2, 12, 15.4, True)
    # The clock tower
    c = slab(0, 4, 26, 20, -4, 15.4, 'pink')
    for y in (5.3, 10.6, 15):
        ledge(c, [], 0.6, y, 0.6, 'cream')
    panes(c, 0.9, 4, 2.6, 4, 'shade'); panes(c, 6.4, 3.8, 2.2, 3.4, 'shade'); panes(c, 11.6, 2.8, 1.8, 3, 'shade')
    slab(0, -8.5, 15, 6, -4, 6, 'pink')
    c = slab(0, -8.5, 15.6, 6.6, 6, 6.9, 'cream')
    panes([at(-7.5, -11.5), at(7.5, -11.5), at(7.5, -5.5), at(-7.5, -5.5)], 0.8, 4.2, 3.4, 4.6, 'shade')
    for u in (-11.4, 11.4):
        for w in (-4.4, 12.4):
            tower(u, w, 1.6, 12, 20, True)
    c = slab(0, 4, 15, 14, 15.4, 23, 'pink')
    ledge(c, [], 0.6, 22.6, 0.7, 'cream')
    panes(c, 16.6, 4.4, 2.2, 3.4, 'shade')
    for u in (-6.4, 6.4):
        for w in (-2, 10):
            tower(u, w, 0.8, 22, 24.6, True)
    cap(0, 4, 6.4, 23)
    for w, o in ((-2.7, -1), (10.7, 1)):
        x, z = at(0, w)
        block(x, 23, z, 4.6, 5.2, 1.4, 'pink')
        cyl((x, 25.8, z + o * 0.7), (x, 25.8, z + o * 0.85), 1.7, 'white', 18)
        block(x, 25.8, z + o * 0.95, 0.14, 1.3, 0.08, 'black')
        block(x + 0.4, 25.75, z + o * 0.95, 0.9, 0.14, 0.08, 'black')
    # Lower domes over the rear ranges
    for x, z, r in ((-6, 33, 4), (8, 50, 4.6), (-52, 60, 4), (70, 44, 4)):
        cyl((x, 10.5, z), (x, 13, z), r * 1.05, 'pink', 12)
        dome(x, 13, z, r, 'tile', 14, 1.04, 'gilt', 0.95)
    return opts()


def jallianwala_bagh():
    # The Flame of Liberty: a tapering pylon of red stone blocks behind a round basin, with stone lanterns, in a walled garden
    G = [(-104, -72), (-67, 7), (-25, 79), (-6, 71), (3, 90), (103, 59), (23, -82), (4, -76), (-5, -86)]
    walls(G, [], -6, 0.5, 'lawn')
    walls(_grown(G, 0.6), [_grown(G, -0.6)], -6, 3, 'brick')
    cx, cz = 38, 18
    for p, q in (((-60, -60), (cx, cz)), ((4, -70), (cx, cz)), ((cx, cz), (10, 78)), ((-60, -60), (-10, 60))):
        l = math.hypot(q[0] - p[0], q[1] - p[1])
        ux, uz = (q[0] - p[0]) / l * 1.8, (q[1] - p[1]) / l * 1.8
        walls([(p[0] - uz, p[1] + ux), (p[0] + uz, p[1] - ux), (q[0] + uz, q[1] - ux), (q[0] - uz, q[1] + ux)], [], 0, 0.62, 'courtstone')
    cyl((cx, -4, cz), (cx, 0.9, cz), 17, 'courtstone', 28)
    cyl((cx, 0.9, cz - 5), (cx, 1.5, cz - 5), 9.6, 'terracotta', 24)
    cyl((cx, 1.5, cz - 5), (cx, 1.6, cz - 5), 8.8, 'pool', 24)
    prof = ((0.9, 4.6, 2.3), (1.8, 4.6, 2.3), (1.9, 3.5, 1.7), (5, 3.7, 1.75), (9, 3.3, 1.55), (12, 2.4, 1.2), (14, 1.3, 0.8), (15, 0.4, 0.4))
    z = cz + 7
    eye = lambda y, w, d, k=1: [(cx + a * w / 2 * k, y, z + b * d / 2 * k) for a, b in ((-1, 0), (-0.8, -0.6), (-0.35, -0.95), (0.35, -0.95), (0.8, -0.6), (1, 0), (0.8, 0.6), (0.35, 0.95), (-0.35, 0.95), (-0.8, 0.6))]
    loft([eye(y, w * 1.35, d * 1.5) for y, w, d in prof], 'terracotta')
    for i in range(12):
        y = 2.6 + i
        w, d = [(lerp(a[1], b[1], (y - a[0]) / (b[0] - a[0])), lerp(a[2], b[2], (y - a[0]) / (b[0] - a[0]))) for a, b in zip(prof, prof[1:]) if a[0] <= y <= b[0]][0]
        loft([eye(y, w * 1.35, d * 1.5, 1.03), eye(y + 0.18, w * 1.35, d * 1.5, 1.03)], 'maroon')
    for x in (-1, 1):
        for q in (-13, 5):
            X, Z = cx + x * 13, cz + q
            block(X, 0.9, Z, 3, 1.4, 3, 'terracotta')
            for k, w in enumerate((7, 6, 5, 3.6)):
                block(X, 2.3 + k * 0.55, Z, w, 0.5, w, 'pinkstone' if k % 2 else 'terracotta')
    # The entrance, the gallery and the well
    block(-52, 0, -52, 16, 5.6, 9, 'brick')
    block(-52, 5.6, -52, 17, 0.6, 10, 'cream')
    panes(rect(-60, -44, -56.5, -47.5), 1, 3.4, 2.4, 4, 'shade')
    block(-8, 0, 40, 7, 3.6, 7, 'terracotta')
    _gable(-12, 4 - 8, 36, 44, 3.6, 2.4, 'tile')
    return opts()


# ---------- Mumbai ----------

def _cone(x, y, z, r, h, mat='slate', seg=8):
    cyl((x, y, z), (x, y + h, z), r, mat, seg, 0.05)


def _ports(x, z, r, y, h, w=1.0, n=8):
    """Windows around a round tower."""
    for i in range(n):
        a = 2 * math.pi * (i + 0.5) / n
        q = lambda s, t: (x + r * math.cos(a) - s * math.sin(a) * w / 2, y + t * h, z + r * math.sin(a) + s * math.cos(a) * w / 2)
        mesh('port', [q(-1, 0), q(1, 0), q(1, 1), q(-1, 1), (x, y, z)], [(0, 1, 2, 3), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], 'shade', smooth=False)


def _gable(x0, x1, z0, z1, y, h, mat='tile', along='x'):
    """A pitched roof over a rectangle."""
    if along == 'x':
        zc = (z0 + z1) / 2
        v = [(x0, y, z0), (x0, y + h, zc), (x0, y, z1), (x1, y, z0), (x1, y + h, zc), (x1, y, z1)]
    else:
        xc = (x0 + x1) / 2
        v = [(x0, y, z0), (xc, y + h, z0), (x1, y, z0), (x0, y, z1), (xc, y + h, z1), (x1, y, z1)]
    return mesh('gable', v, [(0, 1, 2), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], mat, smooth=False)


def _gateway():
    # 44 m wide and 26 m high, of yellow basalt: a hall with the high arch, a turret on each of its corners, and a lower
    # wing on each side
    for s in (-1, 1):
        block(s * 7.6, 1.4, 0, 5.2, 19, 19, 'buff')
        block(s * 16, 1.4, 0, 12, 15, 13.4, 'buff')
        for z, d in ((-6.7, 'n'), (6.7, 's')):
            arch(s * 16, 1.5, z, 7, 12, d, 'cream', 0.1)
            arch(s * 16, 1.5, z, 5, 10, d, 'shade', 0.25)
        arch(s * 22, 1.5, 0, 6, 10.5, 'e' if s > 0 else 'w')
        for z in (-1, 1):
            # Turrets, with an open lantern and a small stone dome on each
            x = s * 9.6
            lathe((x, 1.4, z * 9), (x, 26, z * 9), [(0, 1.7), (17.6, 1.5), (17.8, 2.1), (18.6, 2.1), (18.8, 1.4), (21.4, 1.35), (21.6, 1.9), (22.2, 1.9), (22.4, 1.3), (23.6, 1.0), (24.6, 0)], 'buff', 8)
            for y in (4, 10):
                arch(s * 7.6, y, z * 9.55, 2, 4.4, 'n' if z < 0 else 's', 'cream', 0.1)
        block(s * 16, 16.4, 0, 13.4, 0.7, 14.8, 'cream')
        block(s * 16, 17.1, 0, 12.4, 1.6, 13.8, 'buff')
        battlements(s * 10, s * 22, -6.8, 18.7, 'buff', 0.8, 0.4)
        battlements(s * 10, s * 22, 6.8, 18.7, 'buff', 0.8, 0.4)
    n = 18
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        x0, x1 = 5.1 * math.cos(a1), 5.1 * math.cos(a0)
        y0 = 10.6 + 5.4 * max(math.sin(a0), math.sin(a1)) ** 0.9 - 0.2
        block((x0 + x1) / 2, y0, 0, x1 - x0, 20.4 - y0, 19, 'buff')
    block(0, 17.4, 0, 21, 0.8, 20.4, 'cream')
    block(0, 20.4, 0, 21.4, 0.8, 20.6, 'cream')
    block(0, 21.2, 0, 19.6, 1.3, 19, 'buff')
    dome(0, 22, 0, 6.4, 'buff', 18, 1.0, None, 0.3)
    for z in (-1, 1):
        block(0, 18.4, z * 9.6, 11, 1.7, 0.12, 'cream')
        battlements(-9.6, 9.6, z * 9.4, 22.5, 'buff', 0.8, 0.4)


# The quay as mapped, up to the Taj on one side. On the other its corner is cut off: the shore of the game lies further back there, and the corner would stick out as a spike.
BUNDER = [(34, 24), (73, 46), (91, 46), (152, 14), (166, 40), (96, 78), (40, 96), (35, 168), (-40, 168), (-52, 125), (-62, 88), (-62, 46), (-34, 24), (-30, -13), (30, -13)]


def gateway_of_india():
    # It stands on its own bastion at the edge of the quay, with stairs down to the boats, and the gardens of Apollo Bunder behind.
    n = len(PARTS)
    _gateway()
    for ob in PARTS[n:]:
        ob.data.transform(Matrix.Translation(B((0, 0.4, 0))))
    walls([(-30, -13), (-13, -24), (13, -24), (30, -13), (34, 24), (-34, 24)], [], -16, 0.6, 'courtstone')
    ledge([(-30, -13), (-13, -24), (13, -24), (30, -13), (34, 24), (-34, 24)], [], 0.4, 0.5, 0.3, 'buff')
    prism([(-23, -14), (-23, 0)] + [q for i in range(8) for q in ((-23.9 - i * 1.4, -i), (-23.9 - i * 1.4, -i - 1))] + [(-33.7, -14)], -10, 10, 'courtstone', 0)
    walls(BUNDER, [], -16, 0.45, 'paving')
    ledge(BUNDER, [], 0.3, 0.45, 0.5, 'buff')
    lawn(-32, 28, 108, 160, 12, 1.05, 3)
    lawn(-22, 26, 36, 92, 7, 1.05, 5)
    ground(30, 24, 1.8, 'cream')
    return opts()


def taj_hotel():
    # A front of 110 m to the sea with a wing at each end, six storeys under red roofs, and the great dome over the stair
    U = [(-35, -31), (76, -31), (76, 43), (50, 43), (50, -6), (-8, -6), (-8, 43), (-35, 43)]
    walls(U, [], -5, 25, 'greystone')
    walls(_grown(U, 0.5), [], -5, 5.4, 'cream')
    for f in range(6):
        y = 1.4 + f * 4.1
        panes(U, y, 2.7, 1.9, 3.5, off=0.6 if f == 0 else 0.12)
        ledge(U, [], 0.9 if f in (1, 3, 5) else 0.35, y + 3.4, 0.4, 'white')
    # Bay windows that run up the front
    for i in range(7):
        x = -26 + i * 15.6
        if abs(x - 20.5) < 8:
            continue
        for z in (-32.4,):
            cyl((x, 5, z + 1.2), (x, 25.6, z + 1.2), 3.1, 'white', 8)
            for f in range(5):
                _ports(x, z + 1.2, 3.15, 5.8 + f * 4.1, 2.6, 1.3, 8)
            _cone(x, 25.6, z + 1.2, 3.4, 4, 'tile')
    # Steep red roofs around the edge
    for x0, x1, z0, z1, along in ((-35, 76, -31, -6, 'x'), (-35, -8, -6, 43, 'z'), (50, 76, -6, 43, 'z')):
        _gable(x0, x1, z0, z1, 25.4, 5.6, 'tile', along)
    for i in range(6):
        x = -22 + i * 17
        if abs(x - 20.5) > 9:
            block(x, 25.4, -30, 7, 5, 3, 'greystone')
            _gable(x - 4, x + 4, -32, -24, 30.2, 3.4, 'tile', 'z')
    # Round corner towers with onion domes of red tile
    for x, z, r in ((-33.5, -29.5, 5), (74.5, -29.5, 5), (74.5, 41, 4), (-33.5, 41, 4), (6, -30, 3.4), (35, -30, 3.4)):
        cyl((x, -5, z), (x, 28.4, z), r, 'greystone', 14)
        for f in range(6):
            _ports(x, z, r + 0.1, 1.6 + f * 4.1, 2.7, r * 0.34, 10)
        cyl((x, 28.4, z), (x, 29.4, z), r + 0.8, 'white', 14)
        cyl((x, 29.4, z), (x, 32, z), r * 0.8, 'white', 10)
        dome(x, 32, z, r * 0.92, 'tile', 14, 1.12, 'white', 1.0)
    # The great dome, with four small ones at its feet
    x, z = 20.5, -19
    block(x, 24, z, 22, 9, 22, 'greystone')
    for a in (-1, 1):
        for b in (-1, 1):
            cyl((x + a * 9.6, 24, z + b * 9.6), (x + a * 9.6, 36, z + b * 9.6), 2.2, 'white', 10)
            dome(x + a * 9.6, 36, z + b * 9.6, 2.2, 'tile', 10, 1.1, 'white')
    lathe((x, 32, z), (x, 46, z), [(0, 9.6), (5, 9.4), (5.2, 10.4), (6, 10.4), (6.2, 9), (8.6, 8.8)], 'greystone', 16)
    for i in range(12):
        a = math.pi * i / 6
        block(x + 9.3 * math.cos(a), 33.4, z + 9.3 * math.sin(a), 1.6, 3, 1.6, 'shade')
    lathe((x, 40.4, z), (x, 56, z), [(0, 9), (1.8, 9.2), (4.4, 8.4), (7, 6.4), (9, 3.6), (9.8, 2.6), (12.6, 2.4), (12.8, 3), (13.4, 2.8), (15.4, 0.4)], 'tile', 20)
    cyl((x, 49.8, z), (x, 53, z), 2.3, 'white', 10)
    cyl((x, 55, z), (x, 60, z), 0.18, 'gold', 5)
    # The low arcade of the palace towards the Gateway, and the tower of 1973 with its balconies like small arches
    walls(rect(-67, -35, -28, 5), [], -5, 8, 'cream')
    panes(rect(-67, -35, -28, 5), 1, 5, 3, 5)
    L = [(-77, 5), (-44, 5), (-44, 33), (-66, 33), (-66, 43), (-77, 43)]
    walls(_grown(L, 2), [], -5, 12, 'cream')
    panes(_grown(L, 2), 1, 8, 3, 5, least=4)
    walls(_grown(L, -1.2), [], 12, 74, 'shade')
    for f in range(20):
        ledge(L, [], 0, 12 + f * 3.1, 1.3, 'white')
    posts(_grown(L, -0.3), 12, 62, 0.3, 3, 'white', 4)
    ledge(L, [], 1.6, 74, 1.4, 'white')
    walls(_grown(L, -3), [], 75, 80, 'cream')
    return opts(2048)


def _spired(x, z, r, y0, y1, h, mat='buff', roof='slate', seg=8):
    """A slim corner turret with its pointed roof."""
    cyl((x, y0, z), (x, y1, z), r, mat, seg)
    cyl((x, y1 - 0.4, z), (x, y1 + 0.3, z), r * 1.35, 'cream', seg)
    _cone(x, y1 + 0.3, z, r * 1.2, h, roof, seg)


def csmt():
    # The terminus of 1887: two wings around a garden court, a dome over the great stair, gables, turrets and pointed
    # arches everywhere. The front looks west, the trains stand to the south and east.
    H = [(-52, -100), (-26, -100), (-26, -67), (-7, -67), (-7, -76), (7, -76), (7, -66), (26, -66), (26, -100), (52, -100), (52, -14), (-52, -14)]
    C = [rect(-34, -8, -40, -26), rect(8, 34, -40, -26)]
    walls(H, C, -5, 20, 'buff')
    for y, m in ((6.4, 'cream'), (13, 'cream'), (19.4, 'cream')):
        ledge(H, C, 0.7, y, 0.6, m)
    for y, h, w in ((1.2, 4.6, 2.6), (7.6, 4.6, 2.4), (14.2, 4, 2.2)):
        panes(H, y, h, w, 4.4)
        for c in C:
            panes(c, y, h, w, 4.8, inward=True)
    for s in (-1, 1):
        # The wings end in a gable between two turrets
        x0, x1 = sorted((s * 26, s * 52))
        _gable(x0 + 1, x1 - 1, -100, -14, 20, 8.5, 'tile', 'z')
        m = (x0 + x1) / 2
        _gable(m - 7.4, m + 7.4, -101, -96, 20, 11, 'buff', 'z')
        block(m, 0, -100.6, 14, 21, 2, 'buff')
        cyl((m, 24, -101), (m, 24, -101.4), 2.2, 'cream', 14)
        for y, h in ((1.4, 5), (8, 5.4), (14.6, 5)):
            for q in (-4.4, 0, 4.4):
                arch(m + q, y, -101.6, 2.8, h)
        for x in (m - 7.6, m + 7.6, x0 + 0.6, x1 - 0.6):
            _spired(x, -100.4, 1.5, -5, 27 if abs(x - m) < 9 else 23, 7)
        for z in (-66, -40, -16):
            _spired(s * 52, z, 1.5, -5, 24, 6.5)
        # Gabled bays in the middle range
        q = s * 17
        block(q, 0, -67.4, 9, 24, 3, 'buff')
        _gable(q - 5, q + 5, -69, -58, 24, 6.5, 'tile', 'z')
        for y in (1.4, 8, 15):
            for e in (-2, 2):
                arch(q + e, y, -69, 2.6, 5.2)
        for e in (-4.6, 4.6):
            _spired(q + e, -68.4, 1.1, -5, 27, 6)
    _gable(-26, 26, -66, -42, 20, 7, 'tile', 'x')
    _gable(-26, 26, -26, -14, 20, 5, 'tile', 'x')
    # The porch with the clock, and the tower that carries the dome
    block(0, -5, -74, 15, 29, 6, 'buff')
    arch(0, 0.4, -77.2, 8, 11)
    for x in (-4.4, 0, 4.4):
        arch(x, 13, -77.2, 3, 6)
    _gable(-7.6, 7.6, -77.4, -60, 24, 8, 'buff', 'z')
    cyl((0, 26.6, -77.2), (0, 26.6, -77.7), 1.9, 'white', 16)
    for x in (-7.4, 7.4):
        _spired(x, -76.6, 1.4, -5, 29, 7)
    x, z = 0, -54
    block(x, 15, z, 19, 17, 19, 'buff')
    for a in (-1, 1):
        for b in (-1, 1):
            _spired(x + a * 9.4, z + b * 9.4, 1.9, 12, 38, 9, 'buff', 'cream')
    for d, q in (('n', (x, z - 9.6)), ('s', (x, z + 9.6)), ('w', (x - 9.6, z)), ('e', (x + 9.6, z))):
        for e in (-4.4, 0, 4.4):
            arch(q[0] + (e if d in 'ns' else 0), 23, q[1] + (e if d in 'we' else 0), 2.8, 7.4, d)
    lathe((x, 31, z), (x, 41, z), [(0, 9.4), (7, 9.2), (7.2, 10), (8, 10), (8, 8.8)], 'buff', 8)
    for i in range(8):
        a = math.pi * i / 4 + math.pi / 8
        block(x + 8.6 * math.cos(a), 32.6, z + 8.6 * math.sin(a), 2.2, 4.6, 2.2, 'shade')
    lathe((x, 38.8, z), (x, 56, z), [(0, 8.8), (3, 8.7), (6.4, 7.4), (9.2, 5.2), (11, 2.6), (11.4, 1.6), (14, 1.5), (14.4, 2), (16, 0.4)], 'greystone', 8)
    for i in range(8):
        a = math.pi * i / 4
        pts = [(38.8, 9.0), (41.8, 8.9), (45.2, 7.6), (48, 5.4), (49.9, 2.7)]
        for (y0, r0), (y1, r1) in zip(pts, pts[1:]):
            rod((x + r0 * math.cos(a), y0, z + r0 * math.sin(a)), (x + r1 * math.cos(a), y1, z + r1 * math.sin(a)), 0.4, 'cream', 4)
    lathe((x, 54, z), (x, 59, z), [(0, 0.9), (2.6, 0.7), (3.8, 0.5), (4.6, 0)], 'white', 6)
    # The offices and the hall behind
    R = [(-54, 2), (-3, 1), (-3, 33), (-23, 33), (-23, 69), (-12, 69), (-12, 57), (24, 56), (24, -2), (54, -2), (54, 97), (6, 98), (6, 110), (-54, 110)]
    walls(R, [], -5, 15, 'buff')
    ledge(R, [], 0.7, 14.4, 0.8, 'cream')
    for y in (1.4, 8):
        panes(R, y, 4.4, 2.4, 5)
    _gable(-54, -23, 2, 110, 15.2, 6, 'tile', 'z')
    _gable(24, 54, -2, 97, 15.2, 6, 'concrete', 'z')
    return opts(2048)


def bombay_high_court():
    # Black basalt and cream limestone: a long front with towers and turrets towards the green
    H = [(-47, 34), (56, 34), (56, 26), (43, 26), (43, 21), (8, 21), (8, 4), (25, 4), (25, 10), (62, 11), (62, 25), (83, 25), (83, -5), (68, -5), (69, -15), (51, -15), (50, -10), (19, -10), (19, -20), (8, -20), (8, -30), (-1, -30), (-1, -20), (-11, -20), (-11, -11), (-43, -11), (-43, -16), (-64, -16), (-64, -6), (-76, -6), (-76, 24), (-54, 24), (-54, 10), (-18, 10), (-18, 4), (-1, 4), (-1, 21), (-35, 21), (-35, 26), (-47, 26)]
    walls(H, [], -5, 22, 'darkstone')
    for y in (6.6, 14, 21):
        ledge(H, [], 0.6, y, 0.7, 'cream')
    for y, h in ((1.2, 4.8), (8, 5.2), (15.2, 5)):
        panes(H, y, h + 0.7, 2.9, 4.6, 'cream', 0.08, least=4)
        panes(H, y, h, 2, 4.6, 'shade', 0.18, least=4)
    for x0, x1, z0, z1, h, d in ((-43, -11, -11, 10, 9, 'x'), (19, 50, -10, 10, 9, 'x'), (-76, -54, -6, 24, 9, 'z'), (62, 83, -5, 25, 9, 'z'), (-64, -43, -16, 8, 11, 'z'), (51, 69, -15, 10, 11, 'z'), (-35, 43, 21, 34, 7, 'x')):
        _gable(x0, x1, z0, z1, 22, h, 'tile', d)
    # The middle tower with its steep roof, 54 m high
    block(4, 10, -6, 28, 24, 26, 'darkstone')
    for y in (24, 33.4):
        block(4, y, -6, 29.4, 0.8, 27.4, 'cream')
    for x in (-5, 1, 7, 13):
        for z, d in ((-19.2, 'n'), (7.2, 's')):
            arch(x, 25.6, z, 3, 6.6, d)
    mesh('roof', [(-10, 34, -19), (18, 34, -19), (18, 34, 7), (-10, 34, 7), (-2, 48, -6), (10, 48, -6)], [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4), (0, 1, 2, 3)], 'tile', smooth=False)
    for x in (-9.6, 17.6):
        for z in (-18.6, 6.6):
            _spired(x, z, 1.8, 0, 38, 10, 'darkstone')
    for x in (-0.6, 7.6):
        _spired(x, -29.6, 1.9, -5, 33, 13, 'cream')
    arch(3.5, 0.6, -30.2, 5.4, 9)
    for x, z in ((-64, -16), (-43, -16), (51, -15), (69, -15), (-76, -6), (83, -5), (-76, 24), (83, 25)):
        _spired(x, z, 1.5, -5, 27, 8, 'darkstone')
    return opts(2048)


def rajabai_tower():
    # The clock tower of the university, 85 m, after Big Ben and Giotto's campanile, over the library with its cloister
    L = [(-21, 2), (28, -5), (30, 14), (-18, 20)]
    walls(L, [], -5, 17, 'buff')
    for y in (8, 16.4):
        ledge(L, [], 0.7, y, 0.7, 'cream')
    panes(L, 1, 6, 3.2, 4.8, 'shade')
    panes(L, 9.6, 5.6, 2.8, 4.8, 'shade')
    a = math.atan2(-7, 49)
    group(lambda: _gable(-25, 25, -10, 10, 17, 7, 'tile', 'x'), ('y', -math.degrees(a), (0, 0, 0)))
    for ob in PARTS[-1:]:
        ob.data.transform(Matrix.Translation(B((4.6, 0, 7.6))))
    x, z = -5, -6
    block(x, -5, z, 11.4, 22, 11.4, 'buff')
    for d, q in (('n', (x, z - 5.8)), ('w', (x - 5.8, z)), ('e', (x + 5.8, z))):
        arch(q[0], 0.6, q[1], 6, 11, d)
    block(x, 17, z, 10, 36, 10, 'buff')
    for y in (17, 27, 38, 52.4):
        block(x, y, z, 11.6, 1, 11.6, 'cream')
    for d, (ax, az) in (('n', (0, -5.1)), ('s', (0, 5.1)), ('w', (-5.1, 0)), ('e', (5.1, 0))):
        for y, h in ((18.6, 7.4), (28.6, 8)):
            for e in (-2.4, 2.4):
                arch(x + ax + (e if ax == 0 else 0), y, z + az + (e if az == 0 else 0), 2.2, h, d)
        c0, c1 = (x + ax, 46, z + az), (x + ax * 1.08, 46, z + az * 1.08)
        cyl(c0, c1, 3.3, 'darkstone', 18)
        cyl(c0, (x + ax * 1.12, 46, z + az * 1.12), 2.8, 'white', 18)
    for a in (-1, 1):
        for b in (-1, 1):
            _spired(x + a * 4.9, z + b * 4.9, 1.1, 17, 58, 7, 'buff', 'cream')
    # The eight-sided top, with niches and a spire
    lathe((x, 53, z), (x, 85, z), [(0, 4.9), (13, 4.5), (13.2, 5.4), (14, 5.4), (14.2, 3.6), (19, 3.2), (19.2, 3.8), (19.8, 3.8), (20, 3), (30, 0.3), (32, 0)], 'buff', 8)
    for i in range(8):
        a = math.pi * i / 4 + math.pi / 8
        block(x + 4.4 * math.cos(a), 55, z + 4.4 * math.sin(a), 1.6, 8.4, 1.6, 'shade')
    return opts()


# The islet and its buildings, from Overture Maps (OpenStreetMap contributors, ODbL)
def haji_ali():
    walls([(-17, 123), (32, 111), (41, 59), (67, 41), (67, -42), (51, -59), (-1, -59), (-35, -40), (-37, 106)], [], -10, 0.9, 'paving')
    ring = [(-28, -36), (-8, -37), (-7, -43), (30, -44), (30, 43), (-33, 34)]
    court = [(-10, -22), (24, -28), (24, 34), (-12, 28)]
    walls(ring, [court], -5, 6.4, 'white')
    ledge(ring, [court], 0.9, 5.4, 0.4, 'white')
    panes(ring, 1.6, 2.8, 1.8, 3.6, 'window')
    panes(court, 1.2, 3.6, 2.4, 4, inward=True)
    walls(rect(-28, -12, -30, 28), [], 6, 9.6, 'white')
    panes(rect(-28, -12, -30, 28), 7, 1.8, 1.8, 3.6, 'window')
    walls(court, [], -2, 1.1, 'marble')
    # The tomb: a white hall under a fluted dome, with small turrets on its corners
    T = rect(3, 18, -15, 1)
    walls(T, [], 0, 9, 'marble')
    ledge(T, [], 1.3, 8.4, 0.5, 'marble')
    for d, x0, x1, z in (('n', 3, 18, -15.2), ('s', 3, 18, 1.2)):
        arches(3, x0, x1, 1.4, z, 3, 5.4, d)
    for d, x in (('w', 2.8), ('e', 18.2)):
        arches(3, -15, 1, 1.4, x, 3, 5.4, d)
    cyl((10.5, 9, -7), (10.5, 11.4, -7), 5.8, 'marble', 20)
    ribbed(10.5, 11.2, -7, 6.2, 8, 'marble', 16, False)
    cyl((10.5, 18.6, -7), (10.5, 21.4, -7), 0.18, 'gold', 5)
    for x in (3.6, 17.4):
        for z in (-14.4, 0.4):
            kiosk(x, 9, z, 2.2, 'marble')
    # The minaret, and the gate towards the causeway
    minaret(16, -27, 26, 1.9, 'white', 0, (0.55, 0.85), 'marble', 12, foot=3)
    block(30, -2, 6, 5, 14, 11, 'white')
    arch(32.6, 0.9, 6, 5, 8, 'e')
    for z in (1.4, 10.6):
        cyl((30, 0, z), (30, 15, z), 1, 'white', 8)
        kiosk(30, 15, z, 2, 'white')
    rnd2 = random.Random(8)
    # The causeway, under water at high tide
    way = [(-10, 100), (30, 178), (88, 280), (110, 330)]
    for (x0, z0), (x1, z1) in zip(way, way[1:]):
        l = math.hypot(x1 - x0, z1 - z0)
        ux, uz = (z1 - z0) / l * 3.4, -(x1 - x0) / l * 3.4
        walls([(x0 + ux, z0 + uz), (x1 + ux, z1 + uz), (x1 - ux, z1 - uz), (x0 - ux, z0 - uz)], [], -10, 0.2, 'concrete')
        for i in range(int(l / 5)):
            t, e = rnd2.random(), rnd2.choice((-1, 1)) * rnd2.uniform(1.2, 2.4)
            x, z = lerp(x0, x1, t) + ux * e, lerp(z0, z1, t) + uz * e
            lathe((x, -8, z), (x, 2, z), [(0, 4), (6, 2.6), (7.4 + rnd2.random(), 0)], 'darkstone', 5)
    # Rocks around the islet
    rnd = random.Random(5)
    shore = _grown([(-17, 123), (32, 111), (41, 59), (67, 41), (67, -42), (51, -59), (-1, -59), (-35, -40), (-37, 106)], 1)
    for (x0, z0), (x1, z1) in zip(shore, shore[1:] + shore[:1]):
        for i in range(int(math.hypot(x1 - x0, z1 - z0) / 6)):
            t, e, r = rnd.random(), rnd.uniform(-1, 9), rnd.uniform(2, 5.5)
            x, z = lerp(x0, x1, t), lerp(z0, z1, t)
            k = math.hypot(x - 14, z - 28)
            x, z = x + (x - 14) / k * e, z + (z - 28) / k * e
            lathe((x, -8, z), (x, 3, z), [(0, r * 1.3), (7, r), (8.6 + rnd.random() - e * 0.3, r * 0.4), (8.8 + rnd.random() - e * 0.3, 0)], 'darkstone', 5)
    return opts()


CITY_HALL = [(7, 38), (46, 21), (20, -40), (9, -35), (3, -41), (-1, -42), (-6, -38), (-19, -41), (-49, 22), (-18, 37), (-13, 25), (-22, 21), (-6, -22), (7, -20), (16, 3), (-3, 13)]


def mumbai_city_hall():
    # The seat of the city, in the fork of two streets: two long wings, and between them the tower with its dome, 71 m high
    V = CITY_HALL
    walls(V, [], -5, 21, 'buff')
    for y in (6.4, 13.4, 20.4):
        ledge(V, [], 0.6, y, 0.7, 'cream')
    for y, h in ((1.2, 4.4), (7.8, 4.6), (14.8, 4.4)):
        panes(V, y, h, 2.2, 4.2, least=4)
    # Red roofs along both wings
    for (ax, az), (bx, bz), w in (((-13, -31), (-34, 30), 15), ((14, -30), (28, 29), 15)):
        l = math.hypot(bx - ax, bz - az)
        ux, uz = (bx - ax) / l, (bz - az) / l
        nx, nz = -uz * w / 2, ux * w / 2
        v = []
        for px, pz in ((ax, az), (bx, bz)):
            v += [(px + nx, 21, pz + nz), (px, 27.5, pz), (px - nx, 21, pz - nz)]
        mesh('roof', v, [(0, 1, 2), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], 'tile', smooth=False)
        for i in range(1, 5):
            t = l * i / 5
            for q in (-1, 1):
                _spired(ax + ux * t + nx * q, az + uz * t + nz * q, 1.0, 4, 24.5, 4.5)
    # The front between two round towers with small domes
    block(0, -5, -34, 34, 33, 15, 'buff')
    _gable(-8, 8, -43, -28, 28, 8, 'buff', 'z')
    for y, h in ((1, 7), (10, 5.6), (18, 7)):
        for x in (-12, -4.4, 0, 4.4, 12):
            arch(x, y, -41.6 if abs(x) > 9 else -42, 3, h)
    block(0, 0, -40, 14, 28, 4, 'buff')
    for x in (-16.5, 16.5):
        lathe((x, -5, -40), (x, 40, -40), [(0, 4.2), (34, 4.0), (34.2, 4.8), (35.4, 4.8), (35.6, 3.8), (40, 3.7)], 'buff', 12)
        for y in (2, 9.4, 17, 24):
            _ports(x, -40, 4.3, y, 4.4, 1.3, 10)
        ribbed(x, 35, -40, 3.9, 6, 'buff', 8)
    x, z = 0, -28
    block(x, 20, z, 15, 26, 15, 'buff')
    for d, (ax, az) in (('n', (0, -7.6)), ('s', (0, 7.6)), ('w', (-7.6, 0)), ('e', (7.6, 0))):
        for e in (-4, 0, 4):
            arch(x + ax + (e if ax == 0 else 0), 34, z + az + (e if az == 0 else 0), 2.6, 9, d)
    block(x, 45, z, 17, 1, 17, 'cream')
    for a in (-1, 1):
        for b in (-1, 1):
            cyl((x + a * 7.2, 20, z + b * 7.2), (x + a * 7.2, 49, z + b * 7.2), 1.5, 'buff', 8)
            ribbed(x + a * 7.2, 49, z + b * 7.2, 1.7, 3.6, 'buff', 6)
    cyl((x, 46, z), (x, 54, z), 6.6, 'buff', 8)
    for i in range(8):
        a = math.pi * i / 4 + math.pi / 8
        block(x + 6.0 * math.cos(a), 47.4, z + 6.0 * math.sin(a), 1.8, 5.2, 1.8, 'shade')
    cyl((x, 53.6, z), (x, 54.6, z), 7.6, 'cream', 16)
    ribbed(x, 54.4, z, 6.8, 12, 'buff', 12)
    return opts(2048)


def prince_of_wales_museum():
    # Of blue and yellow stone, under a great white dome like that of Bijapur
    M = [(38, 9), (38, -10), (10, -10), (10, -18), (3, -18), (3, -23), (-6, -23), (-6, -18), (-13, -18), (-13, -10), (-40, -10), (-40, 9), (-13, 9), (-13, 22), (13, 22), (13, 9)]
    walls(M, [], -5, 17, 'greystone')
    for y in (5.8, 11.4, 16.2):
        ledge(M, [], 1.1, y, 0.6, 'cream')
    for y in (1, 7, 12.4):
        panes(M, y, 4.0, 3, 4.4, 'buff', 0.08, least=4)
        panes(M, y, 3.6, 2.2, 4.4, 'shade', 0.16, least=4)
    ledge(M, [rect(-39, 37, -8, 7)], 0, 17, 1.2, 'cream')
    for x in (-39, 37):
        for z in (-9, 8):
            cyl((x, -5, z), (x, 19, z), 2, 'greystone', 8)
            kiosk(x, 19, z, 3.6, 'cream', 'cream')
    for x in (-24, 22):
        _gable(x - 13, x + 13, -8, 7, 17, 4.4, 'tile', 'x')
        kiosk(x, 19, -9, 3.4, 'cream', 'cream')
    block(-1.5, 10, 1, 24, 12, 24, 'greystone')
    block(-1.5, 21.4, 1, 26, 0.8, 26, 'cream')
    for a in (-1, 1):
        for b in (-1, 1):
            x, z = -1.5 + a * 11.4, 1 + b * 11.4
            cyl((x, 0, z), (x, 26, z), 1.8, 'greystone', 8)
            kiosk(x, 26, z, 3.4, 'cream', 'cream')
    cyl((-1.5, 22, 1), (-1.5, 26.6, 1), 10.6, 'greystone', 20)
    for i in range(20):
        a = math.pi * i / 10
        block(-1.5 + 10.3 * math.cos(a), 22.8, 1 + 10.3 * math.sin(a), 1.4, 3, 1.4, 'shade')
    lathe((-1.5, 26.4, 1), (-1.5, 44, 1), [(0, 10.8), (0.6, 12.2), (2, 12.4), (2.8, 11), (5.4, 10.9), (8, 9.7), (10.6, 7), (12.4, 3.6), (13.2, 0.7), (16.4, 0)], 'marble', 24)
    for x in (-5, 2):
        cyl((x, -1, -22.4), (x, 19, -22.4), 1.2, 'cream', 8)
        kiosk(x, 19, -22, 2.6, 'cream', 'cream')
    arch(-1.5, 0.6, -23.2, 4.6, 9.5)
    arch(-1.5, 11, -23.2, 4, 5)
    return opts()


def antilia():
    # A private tower of 27 very high storeys, 170 m, no two alike
    r0 = rect(-29, 31, -28, 26)
    walls(r0, [], -5, 4, 'concrete')
    rnd = random.Random(11)
    y = 4
    for i in range(9):
        # The garages: closed slabs with dark gaps
        o = rnd.uniform(-1.6, 1.2)
        walls(_grown(r0, -3), [], y, y + 1.6, 'paleglass')
        walls(_grown(r0, o), [], y + 1.6, y + 5, 'steelroof' if i % 3 else 'concrete')
        y += 5
    # An open storey on slanting pillars, with a hanging garden
    walls(rect(-14, 16, -14, 14), [], y, y + 16, 'paleglass')
    for x in (-25, -9, 9, 26):
        for z in (-24, 22):
            for e in (-5, 5):
                rod((x, y, z), (x + e, y + 16, z), 0.7, 'white', 5)
    walls(rect(-29, 31, -28, 26), [], y - 0.4, y + 1.2, 'leaf')
    y += 16
    k = 0
    while y < 160:
        h = rnd.choice((4.4, 5.6, 7))
        dx, dz = rnd.uniform(-5, 5), rnd.uniform(-4, 4)
        w, d = rnd.uniform(24, 30), rnd.uniform(21, 26)
        walls(rect(dx - w, dx + w, dz - d, dz + d), [], y, y + 1.3, 'white' if k % 2 else 'concrete')
        walls(rect(dx - w + 3, dx + w - 3, dz - d + 3, dz + d - 3), [], y + 1.3, y + h, 'paleglass')
        if k % 3 == 1:
            block(dx + w * 0.4, y + 1.3, dz - d + 1.6, w * 0.9, 2.2, 2.4, 'leaf')
        for x in (dx - w + 2, dx + w - 2):
            for z in (dz - d + 2, dz + d - 2):
                cyl((x, y, z), (x, y + h, z), 0.6, 'white', 6)
        y += h
        k += 1
    walls(rect(-24, 26, -20, 20), [], y, y + 1.6, 'concrete')
    block(6, y + 1.6, 0, 26, 7, 18, 'steelroof')
    for x in (-18, -6):
        lathe((x, y + 1.6, 6), (x, y + 2.4, 6), [(0, 6.4), (0.6, 6.4), (0.6, 0)], 'white', 18)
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


def bahu_fort():
    # Plain walls of sandstone on the hill above the Tawi, with eight-sided towers, round the temple of Kali. The line is the mapped one.
    R = [(-65, -26), (-54, 16), (-42, 64), (15, 62), (50, 4), (57, -54), (6, -61), (-27, -46)]
    inner = _grown(R, -5)
    walls(R, [inner], -10, 10.5, 'fortstone')
    walls(_grown(R, 0.3), [_grown(R, -1)], 9, 9.6, 'buff')
    walls(R, [_grown(R, -1)], 10.5, 12, 'fortstone')
    walls(_grown(R, -4), [], -8, 1.2, 'paving')
    for i, (x, z) in enumerate(R):
        r, h = (8.5, 15) if i in (0, 5) else (6.5, 13)
        cyl((x, -12, z), (x, h, z), r * 1.06, 'fortstone', 8, r)
        cyl((x, h - 2.6, z), (x, h - 2, z), r + 0.35, 'buff', 8)
        for k in range(8):
            a = math.pi * (k + 0.5) / 4
            block(x + (r - 0.8) * math.cos(a), h, z + (r - 0.8) * math.sin(a), 1.7, 1.3, 1.7, 'fortstone')
    # The gate, in the side towards the town
    block(-10, -2, -53, 14, 15, 9, 'fortstone')
    arch(-10, 0.6, -57.5, 5.4, 8, 'n', 'buff', 0.2)
    arch(-10, 0.6, -57.5, 4.2, 6.8)
    # The temple and its halls
    block(20, 1, -28, 15, 5, 15, 'white')
    arches(3, 13, 27, 1.4, -35.6, 2.6, 3.6)
    spire(20, 6, -28, 9.5, 13, 'white')
    for a in (-1, 1):
        for b in (-1, 1):
            spire(20 + a * 6, 6, -28 + b * 6, 2.4, 4, 'white')
    block(6, 1, -4, 40, 4, 9, 'cream')
    block(6, 5, -4, 41, 0.4, 10, 'tile')
    block(-14, 1, -31, 12, 4, 18, 'cream')
    block(-28, 1, 38, 12, 8, 24, 'fortstone')
    block(12, 1, 44, 34, 6, 9, 'fortstone')
    arches(8, -4, 28, 1.4, 39.4, 2.4, 3.8)
    for i in range(9):
        a = i * 2.4
        tree(-6 + 21 * math.cos(a), 17 + 10 * math.sin(a), 6 + i % 3, 1.2)
    flag(-54, 13, 16, 9, 'india', 5)
    return opts()


def poonch_fort():
    _fort(100, 82, 12, 'pink', 2, True, 7)
    for x in (-1, 1):
        for z in (-1, 1):
            dome(x * 50, 14, z * 41, 5.5, 'concrete', 12)
    return opts()


def raghunath_temple():
    # Seven shrines in a walled court, each under a tall stone tower with a gilt tip, the greatest one eight-sided
    ground(62, 62, 1, 'paving')
    for x in (-1, 1):
        block(x * 27.5, 1, 0, 6, 5.5, 60, 'rosewall')
        arches(11, -28, 28, 1.2, x * 24.5, 3.2, 4, 'w' if x > 0 else 'e')
    for z in (-28, 28):
        block(0, 1, z, 60, 5.5, 5, 'rosewall')
        block(0, 6.3, z, 60.6, 0.6, 5.6, 'cream')
    arches(9, -28, 28, 1.2, 25.5, 3.2, 4)
    block(0, 1, -29, 13, 9.4, 7, 'rosewall')
    block(0, 10.2, -29, 13.8, 0.7, 7.8, 'cream')
    arch(0, 1, -32.5, 6, 7.4, 'n', 'cream', 0.2)
    arch(0, 1, -32.5, 4.2, 6.2, 'n', 'shade', 0.3)
    for x in (-4.8, 4.8):
        arch(x, 1, -32.5, 1.8, 4.4)
        kiosk(x, 10.9, -29, 2.4, 'cream', 'gold')
    block(0, 1, 2, 22, 2, 24, 'marble')
    octo = lambda r: [(r * math.cos(math.pi * (i + 0.5) / 4), 4 + r * math.sin(math.pi * (i + 0.5) / 4)) for i in range(8)]
    walls(octo(9), [], 3, 11, 'cream')
    panes(octo(9), 4, 5, 2.6, 4, 'shade')
    ledge(octo(9), [], 0.7, 10.6, 0.7, 'buff')
    block(0, 3, -7, 8, 6, 5, 'cream')
    arches(3, -3.6, 3.6, 3, -9.5, 1.8, 4.6)
    loft([[(x, y, z) for x, z in octo(7.6 * k)] for y, k in ((11.3, 1), (14, 0.97), (18, 0.84), (22, 0.62), (25.4, 0.36), (27, 0.2))], 'buff')
    for y, k in ((14, 1), (17, 0.9), (20, 0.75), (23, 0.55)):
        ledge(octo(7.6 * k), [], 0.15, y, 0.4, 'cream')
    for i in range(8):
        a = math.pi * i / 4
        spire(7.4 * math.cos(a), 11.3, 4 + 7.4 * math.sin(a), 2.6, 5, 'buff', tip='gold')
    lathe((0, 26.6, 4), (0, 34, 4), [(0, 1.4), (0.4, 2), (1.2, 2), (1.7, 0.8), (2.6, 1.1), (3.6, 0.3), (7.4, 0)], 'gold', 12)
    for x, z in ((-17, -14), (17, -14), (-17, 4), (17, 4), (-17, 20), (17, 20)):
        block(x, 1, z, 9.4, 6.4, 9.4, 'cream')
        block(x, 7.2, z, 10.2, 0.5, 10.2, 'buff')
        arch(x + (4.7 if x < 0 else -4.7), 1.2, z, 2.8, 4.6, 'e' if x < 0 else 'w')
        spire(x, 7.6, z, 8.4, 14, 'buff')
        for a in (-1, 1):
            for b in (-1, 1):
                spire(x + a * 3.7, 7.6, z + b * 3.7, 1.8, 3.6, 'buff')
    return opts()


def _tent(x, z, w0, w1, y, h, mat, d0=None, d1=None, lip=0.35):
    """A hipped roof over a rectangle, from its eaves to where the next storey stands on it."""
    d0, d1 = d0 or w0, w1 if d1 is None else d1
    return loft([[(x + a * w / 2, yy, z + b * d / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for yy, w, d in ((y, w0, d0), (y + lip, w0, d0), (y + h, max(w1, 0.05), max(d1, 0.05)))], mat)


def _kashmiri_spire(x, z, y, w, h, wood, roof):
    """The open lantern on a Kashmiri roof, with its eaves and the steep spire above."""
    block(x, y, z, w * 0.92, h * 0.2, w * 0.92, 'shade')
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            if a or b:
                block(x + a * w * 0.44, y, z + b * w * 0.44, w * 0.12, h * 0.2, w * 0.12, wood)
    _tent(x, z, w * 1.5, w * 0.62, y + h * 0.2, h * 0.13, roof)
    # Four small gables stand at the foot of the spire
    for a, b in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        _gable(x + a * w * 0.4 - w * 0.16, x + a * w * 0.4 + w * 0.16, z + b * w * 0.4 - w * 0.16, z + b * w * 0.4 + w * 0.16, y + h * 0.29, h * 0.1, roof, 'x' if b else 'z')
    lathe((x, y + h * 0.31, z), (x, y + h, z), [(0, w * 0.36), (h * 0.1, w * 0.27), (h * 0.55, w * 0.06), (h * 0.62, w * 0.09), (h * 0.69, 0)], roof, 8)
    cyl((x, y + h * 0.95, z), (x, y + h * 1.08, z), 0.1, 'gold', 5)


def clock_tower_srinagar():
    # Ghanta Ghar at Lal Chowk as rebuilt in 2023: a slim tower of brown brick with pale edges, a big clock on each side, two roofs like those of the shrines and a mast.
    cyl((0, -5, 0), (0, 0.5, 0), 6.4, 'greystone', 24)
    cyl((0, 0.5, 0), (0, 0.9, 0), 5.2, 'paving', 24)
    y = 0.9
    for i, (w, h) in enumerate(((4.4, 4.8), (4.0, 4.2), (3.7, 4.0))):
        block(0, y, 0, w, h, w, 'terracotta')
        for a in (-1, 1):
            for b in (-1, 1):
                block(a * w * 0.45, y, b * w * 0.45, w * 0.16, h, w * 0.16, 'brownstone')
        block(0, y + h - 0.4, 0, w + 0.7, 0.4, w + 0.7, 'brownstone')
        for d, (px, pz) in {'n': (0, -w / 2), 's': (0, w / 2), 'e': (w / 2, 0), 'w': (-w / 2, 0)}.items():
            arch(px, y + 0.7, pz, w * 0.36, h * 0.62, d, 'shade', 0.1)
        y += h
    w = 4.3
    block(0, y, 0, w, 4.2, w, 'terracotta')
    for d, v in {'n': (0, -1), 's': (0, 1), 'e': (1, 0), 'w': (-1, 0)}.items():
        at = lambda out, up=0.0, side=0.0: (v[0] * out + v[1] * side, y + 2.1 + up, v[1] * out + v[0] * side)
        cyl(at(w / 2), at(w / 2 + 0.2), 1.75, 'black', 20)
        cyl(at(w / 2 + 0.1), at(w / 2 + 0.26), 1.55, 'white', 20)
        rod(at(w / 2 + 0.32), at(w / 2 + 0.32, 1.2), 0.08, 'black', 4)
        rod(at(w / 2 + 0.32), at(w / 2 + 0.32, 0.3, 0.8), 0.1, 'black', 4)
    y += 4.2
    _tent(0, 0, 6.2, 2.6, y, 1.5, 'terracotta')
    block(0, y + 1.5, 0, 2.3, 1.0, 2.3, 'brownstone')
    _tent(0, 0, 3.6, 1.0, y + 2.5, 1.0, 'terracotta')
    lathe((0, y + 3.4, 0), (0, y + 7, 0), [(0, 0.62), (1.2, 0.34), (3.4, 0)], 'terracotta', 8)
    flag(0, y + 6.4, 0, 3, 'india', 1.9)
    return opts(512)


def charar_e_sharif():
    # The shrine of Nund Rishi as rebuilt: white walls with tall arches of dark red lattice, three low brown roofs one above the other, and a spire.
    # The body stands on the mapped outline, 33 m by 31 m with its corners cut off.
    ground(60, 58, 0.9, 'paving', z=-5, x=3)
    X, Z = 3, -4.5
    oct_ = lambda w, c: [(X - w + c, Z - w), (X + w - c, Z - w), (X + w, Z - w + c), (X + w, Z + w - c), (X + w - c, Z + w), (X - w + c, Z + w), (X - w, Z + w - c), (X - w, Z - w + c)]
    ring = lambda w, c, y: [(x, y, z) for x, z in oct_(w, c)]
    walls(oct_(16, 6), [], -4, 2.2, 'greystone')
    walls(oct_(15.4, 6), [], 2.2, 9.6, 'white')
    panes(oct_(15.4, 6), 2.9, 5.2, 2.7, 4.2, 'maroon')
    panes(oct_(15.4, 6), 3.2, 4.2, 1.7, 4.2, 'shade', 0.2)
    loft([ring(18.6, 7, 9.4), ring(18.6, 7, 9.8), ring(11.6, 4.4, 12.4)], 'terracotta')
    walls(oct_(11, 4.2), [], 12, 14.8, 'white')
    panes(oct_(11, 4.2), 12.9, 1.3, 1.6, 2.8, 'maroon')
    loft([ring(13.6, 5, 14.6), ring(13.6, 5, 15), ring(7, 2.7, 17.2)], 'terracotta')
    walls(oct_(6.4, 2.4), [], 17, 19.4, 'white')
    panes(oct_(6.4, 2.4), 17.8, 1.1, 1.3, 2.2, 'maroon')
    loft([ring(8.2, 3.1, 19.2), ring(8.2, 3.1, 19.6), ring(2.6, 1, 21.4)], 'terracotta')
    _kashmiri_spire(X, Z, 21.2, 4.6, 15.5, 'white', 'terracotta')
    # The porch
    block(X, 0.9, Z - 18, 9, 5.4, 6, 'white')
    arch(X, 1.2, Z - 21, 4.2, 4.4, 'n', 'maroon', 0.15)
    _gable(X - 5.6, X + 5.6, Z - 22, Z - 14, 6.3, 2.8, 'terracotta', 'z')
    return opts()


def hazratbal():
    # White marble on the shore of Dal Lake: a long hall over a terrace, one great pointed dome on a drum of arches and one minaret beside it.
    # The outline is the mapped one, the front looks over the lawn to the water.
    hall = [(-50, -3.5), (51, -3.5), (51, 17.5), (21, 17.5), (20, 21.5), (-19, 21.5), (-19, 17.5), (-28, 17.5), (-28, 21), (-50, 21)]
    walls(_grown(hall, 0.8), [], -7, 0.8, 'marble')
    walls(hall, [], 0.8, 9.6, 'white')
    ledge(hall, [], 0.7, 9.4, 0.6, 'marble')
    ledge(hall, [], 0.35, 5.2, 0.25, 'marble')
    # The terrace in front, with a row of dark windows below it
    block(0.5, -7, -7, 101, 11.4, 8, 'marble')
    block(0, -7, -20, 42, 11.4, 18, 'marble')
    for x0, x1, z in ((-50, -21.4, -11), (21.4, 51, -11), (-21, 21, -29)):
        k = round((x1 - x0) / 5.4)
        arches(k, x0, x1, 1.3, z, 4.2, 2.0, 'n', 'window')
        block((x0 + x1) / 2, 4.4, z + 0.2, x1 - x0, 0.9, 0.25, 'white')
    for s in (-1, 1):
        arches(4, -28, -12, 1.3, s * 21, 3.0, 2.0, 'e' if s > 0 else 'w', 'window')
        block(s * 20.9, 4.4, -20, 0.25, 0.9, 18, 'white')
    # Arches of lattice in the hall
    for i in range(17):
        x = -47 + i * 5.9
        arch(x, 5.0 if i % 2 else 4.6, -3.5, 2.2 if i % 2 else 4.2, 3.7, 'n', 'window' if i not in (8, 9, 10) else 'greystone', 0.14)
        if not -29 < x < 21:
            arch(x, 2.2, 21 if x < 0 else 17.5, 3.4, 5.6, 's', 'window', 0.14)
    for z in (1, 7, 13):
        arch(51, 2.2, z, 3.4, 5.6, 'e', 'window', 0.14)
        arch(-50, 2.2, z, 3.4, 5.6, 'w', 'window', 0.14)
    arches(6, -18, 19, 2.0, 21.5, 3.4, 5.6, 's', 'window')
    # The dome
    X, Z = 8, 9
    cyl((X, 9.6, Z), (X, 11.2, Z), 9.6, 'marble', 24)
    cyl((X, 11.2, Z), (X, 16.6, Z), 8.8, 'white', 24)
    for i in range(16):
        a = math.pi * (i + 0.5) / 8
        q = lambda s, h: (X + 8.95 * math.cos(a) - s * math.sin(a), 11.7 + h, Z + 8.95 * math.sin(a) + s * math.cos(a))
        mesh('niche', [q(-1.15, 0), q(1.15, 0), q(1.15, 2.8), q(0.7, 3.5), q(0, 4.1), q(-0.7, 3.5), q(-1.15, 2.8), (X, 13, Z)], [tuple(range(7))] + [(n, (n + 1) % 7, 7) for n in range(7)], 'greystone', smooth=False)
    cyl((X, 16.4, Z), (X, 17.1, Z), 9.5, 'marble', 24)
    lathe((X, 17, Z), (X, 40, Z), [(0, 8.7), (2, 9.25), (4.5, 9.3), (7.2, 8.7), (9.6, 7.3), (11.8, 5.2), (13.4, 3.1), (14.6, 1.3), (15.2, 0.5)], 'marble', 32)
    lathe((X, 31.8, Z), (X, 39, Z), [(0, 0.7), (0.8, 0.4), (1.6, 0.6), (2.4, 0.25), (3.4, 0.4), (4.2, 0.14), (7, 0)], 'gold', 8)
    # The minaret
    x, z = 20.4, 10.5
    lathe((x, 9, z), (x, 41, z), [(0, 2.3), (8.6, 2.0), (8.7, 2.5), (9.5, 2.5), (9.5, 1.75), (27, 1.45), (27.1, 2.1), (28, 2.1), (28, 1.2)], 'white', 10)
    for k in range(6):
        a = math.pi * k / 3
        block(x + 1.35 * math.cos(a), 37, z + 1.35 * math.sin(a), 0.3, 2.4, 0.3, 'white')
    cyl((x, 39.3, z), (x, 39.7, z), 2.0, 'marble', 12)
    dome(x, 39.6, z, 1.5, 'marble', 12)
    # Small kiosks on the corners of the roof
    for a, b in ((-48, -1.5), (49, -1.5), (49, 15.5), (-48, 19)):
        kiosk(a, 10, b, 3, 'white')
    return opts()


def shankaracharya():
    # The oldest temple of the valley, on top of its hill: an eight-sided base of grey stone, a stair between two walls, and a round tower of ribs that leans inwards.
    e = lambda r, y, n=8, t=math.pi / 8: [(r * math.cos(t + 2 * math.pi * i / n), y, r * math.sin(t + 2 * math.pi * i / n)) for i in range(n)]
    loft([e(15.5, -16), e(14.5, 0.4)], 'darkstone')
    loft([e(9.2, -2), e(9.0, 5.8)], 'templestone')
    loft([e(9.5, 5.8), e(9.5, 6.4)], 'darkstone')
    for i in range(8):
        # The thirteen courses of the base show as lines
        for k in range(1, 5):
            loft([e(9.12, 0.6 + k * 1.05), e(9.12, 0.72 + k * 1.05)], 'darkstone') if i == 0 else None
    # The stair on the east side
    for i in range(12):
        block(0, -1, -9 - 0.55 * (11 - i) - 0.3, 3.2, 1.6 + i * 0.5, 0.6, 'darkstone')
    for s in (-1, 1):
        prism([(-17.5, -3), (-17.5, 2.6), (-8.4, 7.6), (-8.4, -3)], s * 2.4 - 0.7, s * 2.4 + 0.7, 'templestone', 0)
        block(s * 2.4, -3, -17.5, 2.0, 6.4, 2.0, 'templestone')
    # Tower: a square cell with stepped ribs, drawn in towards the top
    def star(r, y):
        out = []
        for i in range(24):
            a = 2 * math.pi * i / 24
            q = r * (1.0 if (i // 2) % 2 else 0.88)
            out.append((q * math.cos(a), y, q * math.sin(a)))
        return out
    loft([star(5.6, 6.3), star(5.6, 7.2), star(5.1, 7.3), star(4.9, 12.4), star(5.3, 12.5), star(5.3, 13), star(4.6, 13.3), star(4.2, 15.6), star(3.4, 17.6), star(2.2, 19.1), star(0.8, 20)], 'templestone')
    lathe((0, 19.7, 0), (0, 24, 0), [(0, 0.9), (0.7, 1.0), (1.3, 0.5), (1.8, 0.7), (2.4, 0.2), (4.2, 0)], 'saffron', 8)
    for d, (x, z) in {'n': (0, -5), 's': (0, 5), 'e': (5, 0), 'w': (-5, 0)}.items():
        block(x, 6.4, z, 3.4 if x == 0 else 1.2, 5.2, 1.2 if x == 0 else 3.4, 'templestone')
        px, pz = x * 1.13, z * 1.13
        arch(px, 6.6, pz, 1.7, 3.6, d, 'shade', 0.08)
        _gable(x - 1.9 if x == 0 else x - 0.8, x + 1.9 if x == 0 else x + 0.8, z - 0.8 if x == 0 else z - 1.9, z + 0.8 if x == 0 else z + 1.9, 11.6, 1.9, 'templestone', 'z' if x == 0 else 'x')
    # A wall around the top of the hill, a hut and the mast
    flag(8, 0.4, 11, 7, 'india', 0.1)
    rnd = random.Random(4)
    for i in range(18):
        a = i * 0.349 + 0.6
        if abs(a - 4.71) < 0.5:
            continue
        r = 19 + rnd.uniform(-1, 5)
        tree(r * math.cos(a), r * math.sin(a), rnd.uniform(6, 9), -8)
    return opts()


def jamia_masjid_srinagar():
    # The great mosque of the old city: four halls of brick, each with a low pitched roof, around a garden court of 70 m, and in the middle of every side
    # a gate tower that carries a Kashmiri roof with a spire. Outline and court are the mapped ones.
    A, C = 59.5, 33.5  # half the width of the building and of the court, its middle is at (-1.5, -0.5)
    X, Z = -0.6, -0.5
    R = rect(X - A, X + A, Z - A, Z + A)
    K = rect(-1.5 - 35.5, -1.5 + 35.5, -1.2 - 33.4, -1.2 + 33.4)
    walls(_grown(R, 0.5), [K], -7, 0.9, 'greystone')
    walls(R, [K], 0.9, 8.6, 'brownstone')
    ledge(R, [K], 0.5, 8.3, 0.5, 'terracotta')
    panes(R, 5.8, 1.5, 1.1, 5.4, 'window')
    panes(R, 2.2, 1.9, 1.0, 10.8, 'shade')
    panes(K, 1.6, 3.4, 2.2, 5.2, 'shade', inward=True)
    panes(K, 6.2, 1.2, 1.2, 5.2, 'window', inward=True)
    # The roofs: from the outer eaves up to a ridge and down to the court
    o, k = _ccw(_grown(R, 1.3)), _ccw(_grown(K, -1.2))
    start = min(range(4), key=lambda i: math.dist(k[i], o[0]))
    k = k[start:] + k[:start]
    mid = [((a + c) / 2, (b + d) / 2) for (a, b), (c, d) in zip(o, k)]
    v = [(x, 8.7, z) for x, z in o] + [(x, 12.6, z) for x, z in mid] + [(x, 8.7, z) for x, z in k]
    mesh('roof', v, [(b * 4 + i, b * 4 + (i + 1) % 4, b * 4 + 4 + (i + 1) % 4, b * 4 + 4 + i) for b in (0, 1) for i in range(4)] + [(i, (i + 1) % 4, 8 + (i + 1) % 4, 8 + i) for i in range(4)], 'shingle', smooth=False)

    def tower(x, z, d, great):
        w, h = (21, 17.5) if great else (18, 15)
        block(x, -4, z, w, h + 4, w, 'brownstone')
        block(x, h - 3.2, z, w + 0.5, 0.35, w + 0.5, 'terracotta')
        for dd, (a, b) in {'n': (0, -1), 's': (0, 1), 'e': (1, 0), 'w': (-1, 0)}.items():
            if dd in d:
                arch(x + a * w / 2, 0.9, z + b * w / 2, 7.6, 10.2, dd, 'terracotta', 0.2)
                arch(x + a * w / 2, 0.9, z + b * w / 2, 6.0, 9.0, dd, 'shade', 0.35)
            for i in (-1, 0, 1):
                arch(x + a * w / 2 + (i * 3.2 if a == 0 else 0), h - 2.8, z + b * w / 2 + (i * 3.2 if b == 0 else 0), 1.8, 2.1, dd, 'shade', 0.12)
        _tent(x, z, w + 3, w * 0.52, h, 2.8, 'shingle')
        block(x, h + 2.4, z, w * 0.46, 2.6, w * 0.46, 'brownstone')
        for a, b, q in ((0, -1, 'n'), (0, 1, 's'), (1, 0, 'e'), (-1, 0, 'w')):
            arches(4, (x if a == 0 else z) - w * 0.2, (x if a == 0 else z) + w * 0.2, h + 3.0, (z + b * w * 0.23) if a == 0 else (x + a * w * 0.23), 1.2, 1.5, q, 'window')
        _tent(x, z, w * 0.66, w * 0.3, h + 5, 1.7, 'shingle')
        _kashmiri_spire(x, z, h + 6.5, w * 0.24, w * 0.72, 'darkwood', 'shingle')

    tower(-3.5, -50.5, 'ns', True)
    tower(-1, 48.5, 'ns', False)
    tower(48.5, -1, 'w', True)
    tower(-50.5, 1.5, 'ew', False)
    # The court: lawns, paths, a pool with a fountain, and chinars
    block(-1.5, -7, -1.2, 71, 7.5, 66.8, 'paving')
    for a in (-1, 1):
        for b in (-1, 1):
            cx, cz = -1.5 + a * 18.8, -1.2 + b * 17.8
            block(cx, 0.4, cz, 27, 0.45, 25.5, 'lawn')
            for i, j in ((-7, -6), (7, -6), (-7, 7), (7, 7)):
                if a * i + b * j > -10:
                    tree(cx + i, cz + j, 10 + (i + j) % 4, 0.8)
    block(-1.5, 0.4, -1.2, 12, 0.7, 12, 'marble')
    block(-1.5, 0.6, -1.2, 10.4, 0.62, 10.4, 'pool')
    lathe((-1.5, 1, -1.2), (-1.5, 4.4, -1.2), [(0, 0.8), (1.6, 0.4), (1.8, 1.9), (2.1, 1.9), (2.2, 0.3), (3.2, 0.25), (3.4, 0)], 'greystone', 10)
    return opts()


def khanqah_e_moula():
    # The mosque of Shah-i-Hamadan above the Jhelum, wholly of dark carved wood: two storeys with verandas, green eaves, wide roofs one above the other, an open lantern and a green spire.
    ground(37, 37, 1.6, 'greystone')
    block(0, 1.6, 0, 25, 8.6, 25, 'darkwood')
    # The veranda with its arches below, and the balcony above
    for d, a, b in (('n', 0, -1), ('s', 0, 1), ('e', 1, 0), ('w', -1, 0)):
        for i in range(8):
            t = -14 + i * 4
            block(t if a == 0 else a * 15.2, 1.6, t if b == 0 else b * 15.2, 0.5, 5.4, 0.5, 'teal')
        arches(7, -14, 14, 1.8, (b or a) * 12.6, 2.7, 4.6, d, 'shade')
        arches(9, -11.5, 11.5, 11.2, (b or a) * 11.1, 1.5, 2.6, d, 'shade')
        block(a * 15.2, 6.2, b * 15.2, 31 if b else 0.4, 0.9, 31 if a else 0.4, 'teal')
    _tent(0, 0, 34, 22.6, 7, 3.2, 'teal')
    block(0, 9, 0, 22, 6.2, 22, 'darkwood')
    for y in (10.4, 14.2):
        block(0, y, 0, 22.5, 0.3, 22.5, 'teal')
    _tent(0, 0, 28, 14.4, 15, 3.2, 'teal')
    block(0, 17.6, 0, 14, 2.6, 14, 'darkwood')
    for d, a, b in (('n', 0, -1), ('s', 0, 1), ('e', 1, 0), ('w', -1, 0)):
        arches(6, -6.4, 6.4, 18.2, (b or a) * 7.1, 1.2, 1.7, d, 'shade')
    _tent(0, 0, 18, 6, 20, 2.8, 'teal')
    _kashmiri_spire(0, 0, 22.4, 5.2, 16.5, 'darkwood', 'teal')
    # The tall porch
    for s in (-1, 1):
        block(s * 5.4, 1.6, -18.6, 0.9, 7.2, 0.9, 'teal')
    block(0, 7.4, -17, 12, 1.7, 5, 'teal')
    _tent(0, -17, 13.6, 7, 9, 2.2, 'teal', 6.6, 3)
    block(0, 11, -14.6, 6.4, 3.4, 5, 'darkwood')
    arches(3, -2.8, 2.8, 11.7, -17.2, 1.4, 2, 'n', 'shade')
    _tent(0, -14.6, 8.6, 3, 14.2, 1.8, 'teal', 7)
    return opts()


def hari_parbat():
    # The Afghan fort on the hill of Hari Parbat, golden stone along the back of the ridge. It follows the mapped line and the slope: every point is x, z and the
    # height of the hill there above its top, from the elevation map of the game.
    R = [(2, 15, 0), (-74, 69, -19), (-56, 101, -19), (-52, 110, -21), (-46, 103, -18), (29, 39, -4), (26, 7, -1), (31, 0, -3), (35, -73, -8), (40, -87, -11), (44, -100, -14), (56, -99, -17), (54, -107, -18), (60, -124, -24), (44, -129, -22), (36, -124, -19), (15, -96, -9), (6, -80, -9), (4, -2, 0)]
    def wall(a, b, high, thick=1.6, deep=16):
        (x0, z0, g0), (x1, z1, g1) = a, b
        l = math.hypot(x1 - x0, z1 - z0)
        n = max(1, round(l / 11))
        ux, uz = (x1 - x0) / l, (z1 - z0) / l
        for i in range(n):
            t0, t1 = l * i / n, l * (i + 1) / n
            top = max(lerp(g0, g1, i / n), lerp(g0, g1, (i + 1) / n)) + high
            low = min(lerp(g0, g1, i / n), lerp(g0, g1, (i + 1) / n)) - deep
            q = lambda s, e0, e1, y0, y1: mesh('wall', [(x0 + ux * t - uz * o, y, z0 + uz * t + ux * o) for y in (y0, y1) for t, o in ((e0, -s), (e1, -s), (e1, s), (e0, s))], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'ochrestone', smooth=False)
            q(thick, t0, t1, low, top)
            m = max(1, round((t1 - t0) / 3))
            for k in range(m):
                u = t0 + (t1 - t0) * (k + 0.5) / m
                q(0.45, u - 1.0, u + 1.0, top, top + 1.3)
    high = lambda p: 12 if p[1] > -80 and p[2] > -12 else 9
    for a, b in zip(R, R[1:] + R[:1]):
        wall(a, b, min(high(a), high(b)))
    for i, (x, z, g) in enumerate(R):
        if i in (3, 11, 13, 6, 17):
            continue
        r = 6 if i in (0, 1, 5, 8, 14) else 4.4
        top = g + high((x, z, g)) + 3
        cyl((x, g - 18, z), (x, top, z), r * 1.08, 'ochrestone', 10, r)
        for k in range(10):
            a = math.pi * k / 5
            block(x + (r - 0.5) * math.cos(a), top, z + (r - 0.5) * math.sin(a), 1.2, 1.2, 1.2, 'ochrestone')
    # Two walls across, which part the lower courts from the keep on the top
    wall((3, -40, -3), (33, -40, -5), 10, 1.2)
    wall((-30, 37, -8), (-8, 71, -11), 9, 1.2)
    # Houses of the garrison, of which most stand without a roof, and the small temple and shrine
    for x, z, g, w, d, h in ((22, -20, -2, 8, 30, 6), (12, 28, -2, 26, 9, 7), (-44, 66, -13, 9, 26, 5), (22, -62, -7, 9, 18, 5), (-6, 44, -5, 20, 7, 5)):
        block(x, g - 8, z, w, h + 8, d, 'ochrestone')
        block(x, g + h, z, w - 1.6, 0.05, d - 1.6, 'shade')
        long = w > d
        arches(max(3, int(max(w, d) / 5)), (x - w / 2) if long else (z - d / 2), (x + w / 2) if long else (z + d / 2), g + 0.8, (z - d / 2) if long else (x - w / 2), 1.8, 3, 'n' if long else 'w')
    block(14, -8, 4, 7, 13, 7, 'white')
    spire(14, 5, 4, 5, 8, 'white')
    # The gate
    block(-34, -20, 24.5, 12, 27, 9, 'ochrestone')
    for i, (x, z, g) in enumerate(((20, 14, -1), (-20, 58, -9), (-52, 84, -17), (16, -30, -3), (24, -84, -10), (42, -112, -18), (-34, 46, -9))):
        tree(x, z, 7 + i % 3, g)
    flag(20, 0, 2, 20, 'india', 7)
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


NAMES = ['faisal_mosque', 'pakistan_monument', 'parliament_islamabad', 'centaurus', 'supreme_court_islamabad', 'aiwan_e_sadr', 'badshahi_mosque', 'minar_e_pakistan', 'lahore_fort', 'wazir_khan_mosque', 'jahangir_tomb', 'wagah_gate',
         'mazar_e_quaid', 'habib_bank_plaza', 'teen_talwar', 'mohatta_palace', 'frere_hall', 'empress_market', 'masjid_e_tooba', 'kmc_building', 'port_trust_karachi', 'st_patricks_cathedral', 'bahria_icon', 'clock_tower_sialkot', 'sialkot_cathedral', 'teja_singh_temple', 'mangla_fort', 'india_gate', 'red_fort', 'qutub_minar', 'lotus_temple',
         'rashtrapati_bhavan', 'south_block', 'north_block', 'old_parliament', 'new_parliament', 'jama_masjid_delhi', 'humayuns_tomb', 'akshardham', 'golden_temple', 'durgiana_temple', 'khalsa_college', 'jallianwala_bagh', 'hazratbal', 'shankaracharya', 'jamia_masjid_srinagar', 'khanqah_e_moula', 'hari_parbat', 'gateway_of_india', 'taj_hotel', 'sea_link', 'csmt',
         'bombay_high_court', 'rajabai_tower', 'haji_ali', 'mumbai_city_hall', 'prince_of_wales_museum', 'antilia',
         'bahu_fort', 'poonch_fort', 'raghunath_temple', 'clock_tower_srinagar', 'charar_e_sharif', 'kargil_memorial', 'longewala_memorial', 'koteshwar_temple']
