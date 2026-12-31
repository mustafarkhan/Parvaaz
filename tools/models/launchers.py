"""Wheeled launchers of India and Pakistan, built from published dimensions and photographs."""
from kit import *

INDIA = {'colors': [(0.075, 0.115, 0.05), (0.2, 0.215, 0.1), (0.1, 0.042, 0.032)], 'at': [0.52, 0.58], 'scale': 0.5}
INDIA_SAND = {'colors': [(0.075, 0.115, 0.05), (0.42, 0.34, 0.19), (0.1, 0.045, 0.032)], 'at': [0.55, 0.6], 'scale': 0.75}
INDIA_PLAIN = {'colors': [(0.115, 0.125, 0.085)]}
INDIA_DARK = {'colors': [(0.055, 0.085, 0.045), (0.085, 0.12, 0.06)], 'at': [0.5]}
PAK = {'colors': [(0.055, 0.075, 0.035), (0.33, 0.21, 0.095)], 'at': [0.585], 'scale': 0.8, 'edge': 0.008}
PAK_AD = {'colors': [(0.085, 0.13, 0.045), (0.03, 0.055, 0.03), (0.34, 0.22, 0.1)], 'at': [0.52, 0.6], 'scale': 0.6}


def cab(z, y, w, l, h, belt=0.52, rake=0.4, tuck=0.12, kind='flat', windows=2):
    """A driver's cab. z: its front. belt: height of the window line as a share of h."""
    b = y + h * belt
    pts = [(z + tuck, y), (z, y + h * 0.2), (z + 0.02, b), (z + rake, y + h - 0.1), (z + rake + 0.18, y + h), (z + l, y + h), (z + l, y)]
    ins = [0.05, 0, 0, 0.07, 0.12, 0.1, 0]
    prism(pts, -w / 2, w / 2, 'body', 0.05, ins)
    # Windscreen, two panes that follow the slope
    t = y + h - 0.12
    for s in (-1, 1):
        x0, x1 = (0.04, w / 2 - 0.14)
        zz = lambda yy: z + 0.02 + (yy - b) / (t + 0.02 - b) * (rake - 0.02) - 0.014
        y0, y1 = b + 0.07, t - 0.04
        mesh('glass', [(s * x0, y0, zz(y0)), (s * x1, y0, zz(y0)), (s * (x1 - 0.05), y1, zz(y1)), (s * x0, y1, zz(y1)),
                       (s * x0, y0, zz(y0) + 0.05), (s * x1, y0, zz(y0) + 0.05), (s * (x1 - 0.05), y1, zz(y1) + 0.05), (s * x0, y1, zz(y1) + 0.05)],
             [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'glass', smooth=False)
        # Side windows and door seams
        n = windows
        a, e = z + rake * 0.62 + 0.12, z + l - 0.14
        for i in range(n):
            q0, q1 = lerp(a, e, i / n) + 0.05, lerp(a, e, (i + 1) / n) - 0.05
            sx = s * (w / 2 - 0.02)
            sl = rake * 0.4 if i == 0 else 0
            prism([(q0 - sl * 0.4, b + 0.06), (q0 + sl * 0.9, t - 0.06), (q1, t - 0.06), (q1, b + 0.06)], min(sx, sx - s * 0.05), max(sx, sx - s * 0.05), 'glass', 0)
            sx = s * (w / 2 + 0.004)
            box((sx, y + 0.12, q0 - 0.05), (0.012, h * belt - 0.1, 0.018), 'dark', 0)
            box((sx, y + h * belt - 0.12, q1 - 0.12), (0.05, 0.04, 0.14), 'dark', 0)
        box((s * (w / 2 + 0.004), y + 0.12, z + l - 0.13), (0.012, h * belt - 0.1, 0.018), 'dark', 0)
        # Mirrors
        mx = s * (w / 2 + 0.2)
        rod((s * (w / 2 - 0.06), t - 0.05, z + rake * 0.8), (mx, t - 0.08, z + 0.05), 0.02)
        rod((s * (w / 2 - 0.02), b - 0.05, z + 0.1), (mx, b + 0.02, z + 0.05), 0.02)
        box((mx, b + 0.05, z + 0.05), (0.2, h * 0.3, 0.07), 'dark', 0.02)
        # Lamps
        lx = s * (w / 2 - 0.3)
        box((lx, y + h * 0.17, z + 0.0), (0.36, 0.2, 0.08), 'dark', 0.01)
        box((lx + s * 0.03, y + h * 0.17 + 0.03, z - 0.02), (0.2, 0.14, 0.06), 'lamp', 0.01)
        box((s * (w / 2 - 0.09), y + h * 0.17 + 0.03, z - 0.01), (0.09, 0.14, 0.06), 'yellow', 0.01)
        # Wiper
        rod((s * 0.12, y0, zz(y0) - 0.02), (s * (w * 0.33), y0 + 0.2, zz(y0 + 0.2) - 0.02), 0.01)
    # Grille
    gw = w * 0.52
    for i in range(6 if kind == 'flat' else 9):
        if kind == 'flat':
            box((0, y + h * 0.2 + i * 0.075, z - 0.012), (gw, 0.045, 0.06), 'dark', 0)
        else:
            box((lerp(-gw / 2, gw / 2, i / 8), y + h * 0.24, z - 0.012), (0.07, 0.4, 0.06), 'dark', 0)


def bow(z, y, w, depth=0.7, h=0.5, mat='body'):
    """The boat-shaped bumper of the big Chinese and Soviet lorries."""
    prism([(z, y + h), (z - 0.1, y + h * 0.7), (z + 0.05, y + h * 0.35), (z + depth, y), (z + depth + 0.3, y), (z + depth + 0.3, y + h)], -w / 2, w / 2, mat, 0.04)


def bumper(z, y, w, mat='body'):
    box((0, y, z), (w, 0.34, 0.22), mat, 0.04)
    for s in (-1, 1):
        rod((s * 0.5, y + 0.12, z - 0.1), (s * 0.5, y + 0.12, z - 0.24), 0.05, 'steel')


def chassis(z0, z1, axles, r=0.65, y=None, w=2.5, fender=True, hub='body', ww=0.44):
    """Frame rails, axles, wheels and mudguards from z0 to z1."""
    y = y or r + 0.25
    for s in (-1, 1):
        box((s * 0.45, y - 0.02, (z0 + z1) / 2), (0.14, 0.3, z1 - z0), 'frame', 0.01)
        for z in axles:
            wheel(s * (w / 2 - ww / 2 - 0.02), z, r, ww, hub=hub)
            if fender:
                q = r + 0.1
                pts = [(z - q, r + 0.1), (z - q * 0.72, r + q * 0.8), (z - q * 0.35, r + q * 0.98), (z + q * 0.35, r + q * 0.98), (z + q * 0.72, r + q * 0.8), (z + q, r + 0.1)]
                inn = [(z + q - 0.05, r + 0.1), (z + q * 0.68, r + q * 0.74), (z + q * 0.33, r + q * 0.92), (z - q * 0.33, r + q * 0.92), (z - q * 0.68, r + q * 0.74), (z - q + 0.05, r + 0.1)]
                x0, x1 = sorted((s * (w / 2 - ww - 0.05), s * w / 2))
                for i in range(5):
                    mesh('guard', [(xx, *p) for xx in (x0, x1) for p in ((pts[i][1], pts[i][0]), (pts[i + 1][1], pts[i + 1][0]), (inn[4 - i][1], inn[4 - i][0]), (inn[5 - i][1], inn[5 - i][0]))],
                         [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'body', smooth=False)
    for z in axles:
        cyl((-w / 2 + 0.4, r, z), (w / 2 - 0.4, r, z), 0.11, 'frame', 10)
        box((0, r - 0.18, z), (0.42, 0.36, 0.5), 'frame', 0.06)
    cyl((0, r + 0.02, z0 + 0.6), (0, r + 0.02, z1 - 0.6), 0.07, 'frame', 8)


def tank(x, z, y, l=1.4, r=0.32, mat='body'):
    cyl((x, y, z - l / 2), (x, y, z + l / 2), r, mat, 18, bevel=0.03)
    for q in (-0.28, 0.28):
        cyl((x, y, z + q * l - 0.03), (x, y, z + q * l + 0.03), r + 0.012, 'dark', 18)


def jack(x, z, y0=0.0, y1=1.5, down=True):
    box((x, y1 * 0.45, z), (0.24, y1 * 0.62, 0.24), 'body', 0.02)
    if down:
        cyl((x, 0.05, z), (x, y1 * 0.5, z), 0.07, 'steel', 12)
        cyl((x, 0, z), (x, 0.07, z), 0.24, 'dark', 14)


def locker(x0, x1, y0, h, z0, z1, doors=2, vents=0, mat='body'):
    """A cabin or locker with door seams, hinges and vents on both sides."""
    box(((x0 + x1) / 2, y0, (z0 + z1) / 2), (x1 - x0, h, z1 - z0), mat, 0.035)
    for s in (-1, 1):
        xs = (x1 if s > 0 else x0) + s * 0.004
        for i in range(doors + 1):
            z = lerp(z0 + 0.08, z1 - 0.08, i / doors)
            box((xs, y0 + 0.08, z), (0.014, h - 0.16, 0.018), 'dark', 0)
        for yy in (y0 + 0.07, y0 + h - 0.08):
            box((xs, yy, (z0 + z1) / 2), (0.014, 0.018, z1 - z0 - 0.16), 'dark', 0)
        for i in range(doors):
            z = lerp(z0 + 0.08, z1 - 0.08, (i + 0.85) / doors)
            box((xs, y0 + h * 0.45, z), (0.05, 0.14, 0.03), 'dark', 0)
        for i in range(vents):
            z = lerp(z0 + 0.08, z1 - 0.08, (i + 0.5) / vents)
            for k in range(6):
                box((xs, y0 + h * 0.4 + k * 0.075, z), (0.03, 0.035, (z1 - z0) / vents * 0.5), 'dark', 0)


def rails(x, y, z0, z1, h=0.4, n=4):
    for i in range(n):
        z = lerp(z0, z1, i / (n - 1))
        rod((x, y, z), (x, y + h, z), 0.018)
    rod((x, y + h, z0), (x, y + h, z1), 0.018)
    rod((x, y + h * 0.5, z0), (x, y + h * 0.5, z1), 0.014)


def spare(x, y, z, r=0.62):
    """A spare wheel standing across the lorry."""
    lathe((x, y, z - 0.2), (x, y, z + 0.2), [(0, r * 0.6), (0.03, r * 0.93), (0.09, r), (0.31, r), (0.37, r * 0.93), (0.4, r * 0.6), (0.3, 0)], 'rubber', 22)


def missile(p, d, length, r, body='white', nose='red', ogive=2.6, fins=None, tail=0.0, bands=(), steps=(), seg=22, nose_share=1.0):
    """A missile standing at p (its tail) and pointing along d. fins: [(from the tail, root, tip, span, sweep, turned by degrees, count)]"""
    d = Vector(d).normalized()
    p = Vector(p)
    on = ogive * r * 2
    prof = [(0, r * 0.8), (0.04, r)] if not tail else [(0, r - tail), (r * 1.5, r)]
    for s, rr in steps:
        prof += [(s - 0.02, prof[-1][1]), (s + max(0.05, (prof[-1][1] - rr) * 1.2), rr)]
    rl = prof[-1][1]
    on = ogive * rl * 2
    prof += [(length - on, rl)]
    lathe(p, p + d * length, prof, body, seg)
    og = []
    n = 9
    for i in range(n + 1):
        t = i / n
        og.append((length - on + on * t, rl * (1 - t ** 1.9) if t < 1 else 0))
    cut = [q for q in og if q[0] <= length - on * nose_share + 1e-6]
    if nose_share < 1:
        k = max(1, len(cut) - 1)
        lathe(p, p + d * length, og[:k + 1], body, seg)
        lathe(p, p + d * length, og[k:], nose, seg)
    else:
        lathe(p, p + d * length, og, nose, seg)
    for s, w, m in bands:
        lathe(p, p + d * length, [(s, r + 0.004), (s + w, r + 0.004)], m, seg)
    u = d.cross(Vector((0, 1, 0)))
    if u.length < 0.05:
        u = Vector((1, 0, 0))
    u.normalize()
    v = u.cross(d)
    for f in fins or []:
        at, root, tip, span, sweep, turnd, count = f[:7]
        m = f[7] if len(f) > 7 else body
        for i in range(count):
            t = math.radians(turnd + 360 * i / count)
            o = u * math.cos(t) + v * math.sin(t)
            q = d.cross(o)
            th = 0.02 + root * 0.018
            a = p + d * at + o * r * 0.94
            pts = []
            for s in (-th, th):
                pts += [a + q * s, a + d * root + q * s * 0.2, a + d * (root - sweep) + o * span + q * s * 0.2, a + d * (root - sweep - tip) + o * span + q * s]
            mesh('fin', [tuple(x) for x in pts], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, smooth=False)


# ---------------------------------------------------------------- India

def tatra(z0, z1, axles, w=2.5, r=0.66):
    chassis(z0, z1, axles, r, w=w)
    bumper(z0 + 0.12, 0.62, 2.45)
    cab(z0, 1.0, 2.5, 2.05, 2.05, belt=0.5, rake=0.34)
    box((0, 3.05, z0 + 1.2), (1.1, 0.12, 0.9), 'body', 0.04)
    for s in (-1, 1):
        box((s * 1.1, 0.62, z0 + 0.95), (0.3, 0.06, 0.4), 'dark', 0.01)


def pinaka():
    z0 = -5.1
    tatra(z0, 5.0, [z0 + 1.72, z0 + 3.55, z0 + 6.85, z0 + 8.45])
    box((0, 1.3, 1.2), (2.4, 0.22, 7.6), 'body', 0.03)
    # Air bottles and the crew cabin behind the cab
    for s in (-1, 1):
        cyl((s * 0.9, 1.75, z0 + 2.25), (s * 0.9, 1.75, z0 + 2.55), 0.3, 'body', 16)
        jack(s * 1.12, z0 + 2.6)
        jack(s * 1.12, 4.6, y1=1.6)
        rails(s * 1.12, 2.95, -2.2, 0.2)
        tank(s * 0.98, 0.05, 0.95, 1.35)
    locker(-1.22, 1.22, 1.5, 1.45, z0 + 2.75, 0.3, 3)
    spare(0, 3.05, -1.5)
    # Turntable and cradle
    box((0, 1.5, 1.4), (1.9, 0.5, 1.5), 'body', 0.05)
    cyl((0, 1.5, 3.4), (0, 1.75, 3.4), 0.95, 'dark', 26)
    box((0, 1.72, 3.6), (1.7, 0.45, 2.3), 'body', 0.06)
    pv = (0, 2.05, 4.3)

    def pods():
        for s in (-1, 1):
            prism([(4.9, 1.9), (4.9, 2.3), (0.6, 2.3), (0.6, 2.1), (3.0, 1.9)], s * 0.62 - 0.09, s * 0.62 + 0.09, 'body', 0.02)
            cx = s * 0.66
            # Two pods of six 214 mm tubes in an open frame
            for i in range(2):
                for j in range(3):
                    x, y = cx + (i - 0.5) * 0.44, 2.52 + j * 0.31
                    tube((x, y, 5.1), (x, y, -0.35), 0.142, 'olive', 14, 0.018, 0.4)
                    cyl((x, y, -0.02), (x, y, -0.1), 0.1, 'yellow', 10)
                    cyl((x, y, 5.1), (x, y, 5.14), 0.13, 'red', 12)
            for z in (-0.3, 0.75, 1.9, 3.05, 4.15, 5.0):
                for y in (2.34, 3.3):
                    box((cx, y, z), (0.94, 0.05, 0.09), 'body', 0.008)
                for x in (cx - 0.46, cx + 0.46):
                    box((x, 2.34, z), (0.05, 1.0, 0.09), 'body', 0.008)
            for x in (cx - 0.46, cx + 0.46):
                for y in (2.34, 3.3):
                    box((x, y, 2.35), (0.055, 0.055, 5.4), 'body', 0.008)
                for a, b in ((-0.3, 1.9), (4.15, 1.9)):
                    rod((x, 2.37, a), (x, 3.32, b), 0.024, 'body')
            for z in (0.0, 1.9, 3.8):
                rod((cx + s * 0.2, 3.34, z), (cx + s * 0.2, 3.52, z), 0.02)
        box((0, 2.2, 1.2), (1.2, 0.14, 0.3), 'body', 0.02)
        box((0, 2.2, 3.4), (1.2, 0.14, 0.3), 'body', 0.02)
    group(pods, ('x', 27, pv))
    for s in (-1, 1):
        cyl((s * 0.5, 1.95, 2.7), (s * 0.5, 2.9, 2.55), 0.09, 'body', 12)
        cyl((s * 0.5, 2.8, 2.56), (s * 0.5, 3.15, 2.5), 0.055, 'steel', 10)
    return INDIA


def akash():
    z0 = -5.0
    chassis(z0, 4.9, [z0 + 1.6, z0 + 3.3, 2.0, 3.5], 0.62)
    bumper(z0 + 0.12, 0.6, 2.45)
    cab(z0, 0.98, 2.5, 2.0, 1.95, belt=0.46, rake=0.3, windows=1)
    for s in (-1, 1):
        cyl((s * 0.95, 2.93, z0 + 0.5), (s * 0.95, 3.08, z0 + 0.5), 0.07, 'yellow', 10)
        jack(s * 1.14, z0 + 2.3)
        jack(s * 1.14, 4.55)
        tank(s * 0.98, 0.3, 0.85, 1.2)
    spare(-0.7, 2.1, z0 + 2.45)
    locker(-1.23, 1.23, 1.2, 1.85, z0 + 2.8, -0.6, 2, 2)
    box((0, 1.2, 2.2), (2.46, 0.35, 5.4), 'body', 0.03)
    locker(-1.23, 1.23, 1.5, 0.95, 0.9, 4.7, 4)
    cyl((0, 2.45, 2.3), (0, 2.68, 2.3), 0.92, 'dark', 26)
    box((0, 2.65, 2.4), (1.9, 0.35, 2.0), 'body', 0.06)
    pv = (0, 2.85, 3.0)

    def rail():
        box((0, 2.95, 3.3), (2.3, 0.2, 0.3), 'body', 0.03)
        box((0, 2.95, 1.3), (2.3, 0.2, 0.3), 'body', 0.03)
        for x in (-0.86, 0, 0.86):
            box((x, 3.05, 1.9), (0.2, 0.26, 4.4), 'body', 0.02)
            for z in (0.1, 3.6):
                box((x, 3.28, z), (0.12, 0.12, 0.3), 'dark', 0.01)
            y = 3.57
            # The Akash: 5.78 m long, 35 cm thick, four ramjet ducts along its sides
            missile((x, y, 4.35), (0, 0, -1), 5.78, 0.175, 'white', 'olive', 3.2, fins=[(0.05, 0.62, 0.28, 0.4, 0.22, 45, 4), (2.55, 0.62, 0.0, 0.42, 0.55, 45, 4)], bands=[(3.9, 0.05, 'red')], seg=16)
            for k in range(4):
                a = math.radians(90 * k)
                dx, dy = math.cos(a) * 0.215, math.sin(a) * 0.215
                lathe((x + dx, y + dy, 4.3), (x + dx, y + dy, 1.0), [(0, 0.05), (0.1, 0.07), (2.9, 0.07), (3.2, 0.055)], 'white', 10)
                cyl((x + dx, y + dy, 1.12), (x + dx, y + dy, 1.0), 0.06, 'red', 10)
    group(rail, ('x', 12, pv))
    for s in (-1, 1):
        cyl((s * 0.35, 2.75, 1.7), (s * 0.35, 3.3, 1.2), 0.08, 'steel', 10)
    return INDIA_SAND


def mrsam():
    # Tractor
    z0 = -9.0
    chassis(z0, -2.6, [z0 + 1.45, z0 + 4.6, z0 + 5.95], 0.56, w=2.5)
    bumper(z0 + 0.12, 0.5, 2.45)
    cab(z0, 0.85, 2.48, 2.0, 2.15, belt=0.48, rake=0.22)
    for s in (-1, 1):
        tank(s * 0.95, z0 + 3.0, 0.8, 1.3, 0.3)
    # Trailer
    for s in (-1, 1):
        box((s * 0.5, 1.35, -3.6), (0.16, 0.3, 3.4), 'body', 0.02)
        prism([(-2.1, 1.65), (-1.9, 1.35), (-1.5, 1.0), (8.6, 1.0), (8.6, 1.3), (-1.2, 1.3), (-1.6, 1.65)], s * 0.5 - 0.08, s * 0.5 + 0.08, 'body', 0.02)
        for z in (4.7, 6.0, 7.3):
            wheel(s * 1.02, z, 0.52, 0.42)
        jack(s * 1.2, 2.2, y1=2.0)
        jack(s * 1.2, 8.5, y1=2.0)
    for z in (4.7, 6.0, 7.3):
        cyl((-0.9, 0.52, z), (0.9, 0.52, z), 0.1, 'frame', 10)
    box((0, 1.6, -3.7), (2.45, 0.1, 3.6), 'body', 0.02)
    box((0, 1.28, 3.5), (2.5, 0.1, 10.0), 'body', 0.02)
    for i in range(2):
        box((0.5 - i, 1.7, -3.9), (0.5, 0.34, 0.6), 'white', 0.03)
    locker(-1.2, 1.2, 1.38, 1.95, -1.4, 2.0, 3, 2)
    box((0, 1.38, 3.0), (2.1, 0.6, 1.2), 'body', 0.04)
    for z in (4.0, 8.2):
        box((0, 1.38, z), (1.5, 0.5, 0.4), 'body', 0.03)
    pv = (0, 1.95, 8.2)

    def pack():
        for i in range(4):
            for j in range(2):
                x, y = -0.84 + i * 0.56, 2.25 + j * 0.56
                cyl((x, y, 8.45), (x, y, 3.2), 0.235, 'body', 16)
                cyl((x, y, 3.22), (x, y, 3.12), 0.25, 'body', 16)
                cyl((x, y, 8.4), (x, y, 8.5), 0.25, 'dark', 16)
        for z in (3.4, 4.6, 5.8, 7.0, 8.2):
            for y in (1.95, 3.07):
                box((0, y, z), (2.36, 0.06, 0.08), 'body', 0.008)
            for x in (-1.16, 1.16):
                box((x, 1.95, z), (0.06, 1.16, 0.08), 'body', 0.008)
        for x in (-1.16, 1.16):
            for y in (1.95, 3.07):
                box((x, y, 5.8), (0.06, 0.06, 4.9), 'body', 0.008)
            for i in range(4):
                a = 3.4 + i * 1.2
                rod((x, 1.98 if i % 2 else 3.1, a), (x, 3.1 if i % 2 else 1.98, a + 1.2), 0.025, 'body')
    group(pack, ('x', 84, pv))
    for s in (-1, 1):
        cyl((s * 0.95, 1.6, 5.4), (s * 0.95, 4.4, 7.6), 0.09, 'body', 12)
        cyl((s * 0.95, 4.2, 7.45), (s * 0.95, 5.3, 8.3), 0.055, 'steel', 10)
    return INDIA_PLAIN


def six_axle(z0, z1, axles, w=2.6):
    chassis(z0, z1, axles, 0.64, w=w)
    bumper(z0 + 0.12, 0.6, 2.5)
    cab(z0, 1.0, 2.55, 2.0, 2.0, belt=0.5, rake=0.32)
    for s in (-1, 1):
        box((s * 1.12, 0.6, z0 + 0.9), (0.3, 0.06, 0.4), 'dark', 0.01)


def brahmos_tel():
    z0 = -6.4
    six_axle(z0, 6.3, [z0 + 1.6, z0 + 3.2, z0 + 5.5, z0 + 7.0, z0 + 9.2, z0 + 10.7])
    locker(-1.27, 1.27, 1.3, 1.65, z0 + 2.2, z0 + 4.2, 2, 1)
    box((0, 1.25, 2.0), (2.5, 0.25, 8.4), 'body', 0.03)
    for s in (-1, 1):
        jack(s * 1.16, z0 + 4.4)
        jack(s * 1.16, 5.9)
        locker(s * 1.0 - 0.25, s * 1.0 + 0.25, 0.85, 0.5, z0 + 8.0, z0 + 8.4, 1)
    pv = (0, 1.9, 6.0)

    def tubes():
        # Three canisters, each a little longer than the 8.4 m missile
        for x, y in ((-0.82, 2.0), (0.82, 2.0), (0, 2.0)):
            cyl((x, y, 6.6), (x, y, -2.3), 0.37, 'body', 22, bevel=0.0)
            cyl((x, y, -2.25), (x, y, -2.42), 0.4, 'body', 22)
            cyl((x, y, -2.42), (x, y, -2.5), 0.3, 'dark', 22)
            cyl((x, y, 6.55), (x, y, 6.7), 0.4, 'dark', 22)
            for z in (-1.2, 0.4, 2.0, 3.6, 5.2):
                cyl((x, y, z - 0.05), (x, y, z + 0.05), 0.4, 'body', 22)
        for z in (-1.2, 2.0, 5.2):
            box((0, 1.55, z), (2.4, 0.2, 0.3), 'body', 0.02)
        for s in (-1, 1):
            box((s * 0.42, 1.52, 2.2), (0.16, 0.22, 8.0), 'body', 0.02)
    group(tubes, ('x', 24, pv))
    for s in (-1, 1):
        cyl((s * 0.42, 1.5, 0.8), (s * 0.42, 3.0, 2.4), 0.11, 'body', 12)
        cyl((s * 0.42, 2.8, 2.2), (s * 0.42, 3.6, 3.05), 0.07, 'steel', 10)
    return INDIA


def pralay():
    z0 = -6.2
    six_axle(z0, 6.1, [z0 + 1.55, z0 + 3.1, z0 + 5.6, z0 + 7.1, z0 + 9.1, z0 + 10.6])
    locker(-1.27, 1.27, 1.3, 1.7, z0 + 2.2, z0 + 4.6, 2, 2)
    # The telescopic mast behind the cab
    cyl((-0.8, 3.0, z0 + 3.0), (-0.8, 3.7, z0 + 3.0), 0.09, 'dark', 10)
    box((0, 1.25, 2.1), (2.5, 0.25, 7.9), 'body', 0.03)
    for s in (-1, 1):
        jack(s * 1.16, z0 + 4.8)
        jack(s * 1.16, 5.75)
        tank(s * 1.0, z0 + 8.1, 0.95, 0.75, 0.28)
    pv = (0, 1.9, 5.6)

    def tubes():
        for x in (-0.62, 0.62):
            missile((x, 2.15, 5.4), (0, 0, -1), 7.6, 0.4, 'olive', 'dark', 1.9, fins=[(0.05, 0.75, 0.45, 0.35, 0.25, 45, 4)], tail=0.05, bands=[(3.2, 0.08, 'white'), (5.0, 0.05, 'dark')])
            for z in (3.9, 0.9):
                box((x, 1.6, z), (0.95, 0.35, 0.3), 'body', 0.03)
                cyl((x, 2.15, z - 0.1), (x, 2.15, z + 0.1), 0.43, 'body', 22)
        box((0, 1.5, 2.2), (0.6, 0.2, 7.2), 'body', 0.03)
    group(tubes, ('x', 30, pv))
    for s in (-1, 1):
        cyl((s * 0.2, 1.5, 0.9), (s * 0.2, 3.3, 2.6), 0.1, 'body', 12)
        cyl((s * 0.2, 3.1, 2.4), (s * 0.2, 3.7, 3.0), 0.06, 'steel', 10)
    return INDIA_DARK


def prithvi():
    z0 = -5.0
    tatra(z0, 5.0, [z0 + 1.7, z0 + 3.4, z0 + 6.6, z0 + 8.1])
    locker(-1.22, 1.22, 1.35, 1.3, z0 + 2.2, z0 + 3.3, 1)
    box((0, 1.3, 1.6), (2.4, 0.2, 6.6), 'body', 0.03)
    for s in (-1, 1):
        jack(s * 1.12, 4.7)
        jack(s * 1.12, -1.4)
        tank(s * 0.98, 0.1, 0.95, 1.2)
    pv = (0, 1.8, 4.9)

    def erector():
        for s in (-1, 1):
            box((s * 0.62, 1.7, 1.2), (0.16, 0.3, 7.4), 'body', 0.03)
        for z in (-2.2, 0.3, 2.8, 4.6):
            box((0, 1.72, z), (1.3, 0.2, 0.22), 'body', 0.03)
        # The Prithvi II: 8.56 m long, 1.1 m thick, four clipped wings in the middle
        missile((0, 2.62, 4.75), (0, 0, -1), 8.56, 0.55, 'body', 'dark', 2.0, fins=[(0.1, 0.7, 0.4, 0.42, 0.25, 45, 4), (3.1, 1.55, 0.6, 0.72, 0.9, 45, 4)], bands=[(5.3, 0.06, 'dark'), (2.2, 0.05, 'dark')], seg=26, nose_share=0.35)
        for z in (0.3, 3.4):
            for s in (-1, 1):
                prism([(z - 0.15, 1.9), (z + 0.15, 1.9), (z + 0.1, 2.5), (z - 0.1, 2.5)], s * 0.62 - 0.06, s * 0.62 + 0.06, 'body', 0.02)
    group(erector, ('x', 7, pv))
    return INDIA_SAND


def long_trailer(z0, zt, l, axles, w=2.8, r=0.6):
    """An 8x8 tractor with a long semi-trailer, as the Agni launchers use."""
    chassis(z0, z0 + 7.2, [z0 + 1.7, z0 + 3.4, z0 + 5.0, z0 + 6.4], 0.64, w=2.6)
    bumper(z0 + 0.12, 0.6, 2.5)
    cab(z0, 1.0, 2.55, 2.1, 2.05, belt=0.5, rake=0.32)
    locker(-1.2, 1.2, 1.3, 1.4, z0 + 2.3, z0 + 3.6, 1, 1)
    e = zt + l
    for s in (-1, 1):
        prism([(zt, 1.9), (zt, 1.55), (z0 + 7.3, 1.55), (z0 + 7.9, 1.1), (e, 1.1), (e, 1.5), (z0 + 8.1, 1.5), (z0 + 7.5, 1.9)], s * 0.62 - 0.11, s * 0.62 + 0.11, 'body', 0.03)
        for z in axles:
            wheel(s * (w / 2 - 0.24), z, r, 0.44)
        jack(s * (w / 2 - 0.05), z0 + 8.6, y1=1.9)
        jack(s * (w / 2 - 0.05), e - 0.4, y1=1.9)
        locker(s * 1.05 - 0.3, s * 1.05 + 0.3, 0.7, 0.75, z0 + 9.2, axles[0] - 0.95, 3)
        box((s * (w / 2 - 0.24), 1.28, (axles[0] + axles[-1]) / 2), (0.5, 0.06, axles[-1] - axles[0] + 1.5), 'body', 0.02)
    for z in axles:
        cyl((-1, r, z), (1, r, z), 0.1, 'frame', 10)
    box((0, 1.42, (z0 + 8 + e) / 2), (w - 0.2, 0.1, e - z0 - 8), 'body', 0.02)
    return e


def agni_p():
    z0 = -9.6
    e = long_trailer(z0, z0 + 4.2, 15.0, [5.0, 6.3, 7.6, 8.9])

    def can():
        # Canister for the 10.5 m missile
        x, y = 0, 2.55
        cyl((x, y, e - 0.2), (x, y, e - 12.0), 0.78, 'body', 28)
        cyl((x, y, e - 11.9), (x, y, e - 12.25), 0.86, 'body', 28)
        cyl((x, y, e - 12.25), (x, y, e - 12.35), 0.7, 'white', 28)
        cyl((x, y, e - 0.4), (x, y, e), 0.86, 'body', 28)
        for i in range(8):
            z = e - 1.4 - i * 1.4
            cyl((x, y, z - 0.06), (x, y, z + 0.06), 0.84, 'body', 28)
        for z in (e - 2.0, e - 6.0, e - 10.0):
            prism([(z - 0.25, 1.5), (z + 0.25, 1.5), (z + 0.18, 2.4), (z - 0.18, 2.4)], -0.8, 0.8, 'body', 0.03)
        for s in (-1, 1):
            box((s * 0.55, 1.62, e - 6.2), (0.18, 0.26, 11.2), 'body', 0.03)
            rod((s * 0.6, 3.1, e - 0.6), (s * 0.6, 3.1, e - 11.7), 0.04, 'dark')
    group(can, ('x', 3, (0, 1.6, e - 0.4)))
    return INDIA


def agni_1():
    z0 = -9.8
    e = long_trailer(z0, z0 + 4.2, 15.4, [5.6, 6.9, 8.2])

    def m():
        for s in (-1, 1):
            box((s * 0.5, 1.62, e - 6.6), (0.18, 0.28, 12.6), 'body', 0.03)
        for z in (e - 1.0, e - 4.0, e - 7.0, e - 10.0):
            prism([(z - 0.2, 1.5), (z + 0.2, 1.5), (z + 0.14, 2.15), (z - 0.14, 2.15)], -0.62, 0.62, 'body', 0.03)
        # The Agni-I: 15 m long, 1 m thick
        missile((0, 2.45, e - 0.3), (0, 0, -1), 15.0, 0.5, 'white', 'dark', 2.6, fins=[(0.1, 0.9, 0.5, 0.45, 0.3, 45, 4, 'white')], steps=[(10.6, 0.4)], bands=[(1.6, 0.35, 'dark'), (5.2, 0.12, 'red'), (9.6, 0.35, 'dark')], seg=26, nose_share=0.5)
    group(m, ('x', 3, (0, 1.6, e - 0.4)))
    return INDIA


def shaurya():
    z0 = -6.3
    six_axle(z0, 6.2, [z0 + 1.6, z0 + 3.2, z0 + 5.6, z0 + 7.1, z0 + 9.2, z0 + 10.7])
    locker(-1.27, 1.27, 1.3, 1.5, z0 + 2.2, z0 + 3.6, 1, 1)
    box((0, 1.25, 1.9), (2.5, 0.25, 8.4), 'body', 0.03)
    for s in (-1, 1):
        jack(s * 1.16, z0 + 4.2)
        jack(s * 1.16, 5.9)

    def can():
        y = 2.25
        cyl((0, y, 6.3), (0, y, -4.6), 0.56, 'body', 26)
        cyl((0, y, -4.5), (0, y, -4.85), 0.63, 'body', 26)
        cyl((0, y, -4.85), (0, y, -4.92), 0.5, 'white', 26)
        for i in range(7):
            z = 5.6 - i * 1.5
            cyl((0, y, z - 0.06), (0, y, z + 0.06), 0.61, 'body', 26)
        for z in (4.6, 1.2, -1.4):
            prism([(z - 0.2, 1.5), (z + 0.2, 1.5), (z + 0.14, 2.2), (z - 0.14, 2.2)], -0.65, 0.65, 'body', 0.03)
        for s in (-1, 1):
            box((s * 0.45, 1.6, 1.6), (0.16, 0.24, 8.6), 'body', 0.03)
    group(can, ('x', 13, (0, 1.6, 6.0)))
    for s in (-1, 1):
        cyl((s * 0.3, 1.5, 0.4), (s * 0.3, 2.9, 1.9), 0.1, 'steel', 12)
    return INDIA


def spyder():
    z0 = -4.4
    chassis(z0, 4.3, [z0 + 1.4, 1.7, 3.05], 0.58)
    bumper(z0 + 0.12, 0.55, 2.45)
    cab(z0, 0.92, 2.45, 1.9, 1.9, belt=0.48, rake=0.26, windows=1)
    locker(-1.2, 1.2, 1.2, 1.5, z0 + 2.05, z0 + 3.5, 1, 1)
    box((0, 1.15, 1.9), (2.4, 0.22, 4.8), 'body', 0.03)
    for s in (-1, 1):
        jack(s * 1.12, z0 + 3.75)
        jack(s * 1.12, 4.05)
        tank(s * 0.95, -0.1, 0.85, 1.0, 0.27)
    cyl((0, 1.35, 2.2), (0, 1.7, 2.2), 0.85, 'dark', 26)
    box((0, 1.65, 2.2), (1.3, 0.85, 1.5), 'body', 0.06)
    box((0.0, 2.5, 2.0), (0.5, 0.4, 0.5), 'body', 0.05)
    cyl((0, 2.7, 1.76), (0, 2.7, 1.7), 0.14, 'glass', 14)

    def cans():
        # Four Python and Derby canisters, two on each side of the turret
        for s in (-1, 1):
            for j in range(2):
                y = 1.85 + j * 0.56
                box((s * 0.98, y, 2.1), (0.5, 0.5, 3.7), 'body', 0.04)
                box((s * 0.98, y + 0.04, 0.23), (0.42, 0.42, 0.04), 'dark', 0.01)
                for z in (0.9, 2.1, 3.3):
                    box((s * 0.98, y - 0.015, z), (0.53, 0.53, 0.07), 'body', 0.01)
            box((s * 0.68, 2.2, 2.3), (0.12, 0.5, 0.9), 'body', 0.02)
    group(cans, ('x', 20, (0, 2.3, 2.4)))
    return INDIA


def smerch():
    # Twelve 300 mm tubes on the MAZ-543M
    z0 = -6.1
    maz_tel(z0, [z0 + 2.0, z0 + 4.2, z0 + 7.5, z0 + 9.7], 5.6, right=False)

    def tubes():
        row = [(i - 1.5, 0) for i in range(4)] + [(i - 1.5, 1) for i in range(4)] + [(-1.5, 2), (-0.5, 2), (0.5, 2), (1.5, 2)]
        for i, j in row:
            x, y = i * 0.5, 2.3 + j * 0.42
            tube((x, y, 5.7), (x, y, -1.9), 0.185, 'body', 16, 0.02, 0.5)
            cyl((x, y, -1.55), (x, y, -1.8), 0.13, 'white', 12, 0.03)
        for z in (-1.4, 0.4, 2.2, 4.0, 5.4):
            for y in (2.06, 2.47, 2.89, 3.3):
                box((0, y, z), (2.0, 0.04, 0.12), 'body', 0.01)
            for s in (-1, 1):
                box((s * 1.0, 2.06, z), (0.05, 1.28, 0.12), 'body', 0.01)
        for s in (-1, 1):
            box((s * 0.6, 1.85, 2.8), (0.18, 0.25, 5.4), 'body', 0.03)
    group(tubes, ('x', 24, (0, 1.95, 4.6)))
    cyl((0, 1.45, 3.6), (0, 1.75, 3.6), 1.1, 'dark', 26)
    box((0, 1.7, 3.8), (1.7, 0.4, 2.0), 'body', 0.05)
    for s in (-1, 1):
        cyl((s * 0.6, 1.7, 2.9), (s * 0.6, 3.0, 1.5), 0.1, 'steel', 12)
    return INDIA


# ---------------------------------------------------------------- Pakistan

def big_cab(z, w=3.0, y=1.0, l=2.2, h=1.75, kind='bars'):
    """The low, wide cab with the boat-shaped nose of the WS2400, TAS5380 and Taian lorries."""
    bow(z - 0.12, y - 0.42, w * 0.96, 0.8, 0.62)
    cab(z, y + 0.1, w, l, h, belt=0.5, rake=0.62, tuck=0.0, kind=kind)
    for s in (-1, 1):
        box((s * (w / 2 - 0.12), y - 0.3, z + 1.0), (0.24, 0.06, 0.5), 'dark', 0.01)


def ws_chassis(z0, z1, axles, w=3.0, r=0.68):
    chassis(z0 + 0.5, z1, axles, r, w=w, ww=0.5)
    box((0, 1.25, (axles[0] + z1) / 2 + 0.2), (w - 0.04, 0.2, z1 - axles[0] - 0.4), 'body', 0.03)


def hq19():
    z0 = -5.9
    ax = [z0 + 2.4, z0 + 4.25, z0 + 9.0, z0 + 10.45]
    ws_chassis(z0, 5.9, ax)
    big_cab(z0 + 0.15, h=1.8)
    # The generator housing with sloped shoulders
    prism([(-3.55, 1.4), (-3.55, 2.85), (-3.3, 3.1), (0.3, 3.1), (0.3, 1.4)], -1.48, 1.48, 'body', 0.05, [0, 0, 0.35, 0.35, 0])
    for s in (-1, 1):
        for z in (-2.9, -1.7, -0.5):
            box((s * 1.485, 1.6, z), (0.014, 1.1, 0.02), 'dark', 0)
        locker(s * 1.2 - 0.3, s * 1.2 + 0.3, 0.8, 0.55, z0 + 5.3, z0 + 8.0, 4)
        jack(s * 1.3, z0 + 3.35, y1=1.4)
        jack(s * 1.3, 5.7, y1=1.8)
        for k in range(3):
            box((s * 1.5, 0.5 + k * 0.3, z0 + 3.35), (0.06, 0.04, 0.45), 'dark', 0)
        # Lockers under the canisters
    locker(-1.45, 1.45, 1.42, 0.55, 0.5, 5.7, 5)

    def cans():
        # Six canisters, three wide and two high, with red covers
        for i in range(3):
            for j in range(2):
                x, y = (i - 1) * 0.92, 2.42 + j * 0.88
                cyl((x, y, 5.9), (x, y, 0.35), 0.41, 'body', 22)
                cyl((x, y, 0.4), (x, y, 0.3), 0.44, 'body', 22)
                cyl((x, y, 0.3), (x, y, 0.25), 0.4, 'red', 22)
                for z in (1.4, 2.8, 4.2, 5.5):
                    cyl((x, y, z - 0.06), (x, y, z + 0.06), 0.44, 'body', 22)
        for z in (1.4, 4.2):
            box((0, 1.97, z), (2.7, 0.12, 0.3), 'body', 0.02)
    group(cans, ('x', 0, (0, 1.6, 5.8)))
    box((0, 3.0, z0 + 1.6), (1.2, 0.35, 0.8), 'body', 0.05)
    return PAK_AD


def hq16():
    z0 = -4.9
    chassis(z0 + 0.5, 4.8, [z0 + 2.0, z0 + 6.6, z0 + 8.1], 0.64, w=2.85)
    big_cab(z0 + 0.15, 2.85, 1.05, 2.1, 1.75)
    box((0, 1.25, 1.2), (2.8, 0.2, 7.0), 'body', 0.03)
    prism([(-2.6, 1.4), (-2.6, 2.75), (-2.4, 2.95), (-0.3, 2.95), (-0.3, 1.4)], -1.4, 1.4, 'body', 0.05, [0, 0, 0.3, 0.3, 0])
    for s in (-1, 1):
        for z in (-2.0, -1.0):
            box((s * 1.405, 1.55, z), (0.014, 1.05, 0.02), 'dark', 0)
        locker(s * 1.15 - 0.27, s * 1.15 + 0.27, 0.75, 0.55, -1.9, 0.6, 3)
        jack(s * 1.25, -2.3, y1=1.4)
        jack(s * 1.25, 4.6, y1=1.7)
    cyl((0, 1.4, 2.6), (0, 1.7, 2.6), 0.95, 'dark', 26)
    box((0, 1.6, 2.8), (1.7, 0.5, 2.2), 'body', 0.05)

    def cans():
        for i in range(3):
            for j in range(2):
                x, y = (i - 1) * 0.72, 2.25 + j * 0.74
                cyl((x, y, 4.75), (x, y, -0.95), 0.31, 'body', 20)
                cyl((x, y, -0.9), (x, y, -1.05), 0.34, 'body', 20)
                cyl((x, y, 4.7), (x, y, 4.85), 0.34, 'dark', 20)
                for z in (0.3, 1.6, 2.9, 4.1):
                    cyl((x, y, z - 0.05), (x, y, z + 0.05), 0.335, 'body', 20)
        for z in (0.3, 2.9):
            box((0, 2.57, z), (2.2, 0.1, 0.2), 'body', 0.02)
            box((0, 1.82, z), (2.2, 0.14, 0.2), 'body', 0.02)
        for s in (-1, 1):
            box((s * 0.4, 1.78, 2.0), (0.16, 0.2, 5.0), 'body', 0.02)
    group(cans, ('x', 88, (0, 1.75, 4.1)))
    for s in (-1, 1):
        cyl((s * 0.75, 1.8, 2.0), (s * 0.4, 4.2, 4.02), 0.09, 'steel', 12)
    return PAK_AD


def a100():
    z0 = -6.0
    ws_chassis(z0, 5.9, [z0 + 2.3, z0 + 4.3, z0 + 8.2, z0 + 10.2])
    big_cab(z0 + 0.15)
    prism([(-3.6, 1.4), (-3.6, 2.6), (-3.4, 2.8), (-1.5, 2.8), (-1.5, 1.4)], -1.48, 1.48, 'body', 0.05, [0, 0, 0.3, 0.3, 0])
    for s in (-1, 1):
        box((s * 1.485, 1.55, -2.6), (0.014, 1.05, 0.02), 'dark', 0)
        locker(s * 1.2 - 0.3, s * 1.2 + 0.3, 0.75, 0.6, -0.7, 1.2, 3)
        jack(s * 1.3, 5.6, y1=1.7)
    cyl((0, 1.4, 3.2), (0, 1.7, 3.2), 1.1, 'dark', 28)
    box((0, 1.65, 3.4), (1.9, 0.55, 2.6), 'body', 0.06)

    def tubes():
        # Ten 300 mm tubes: four over four, and two on top
        row = [(-1.5, 0), (-0.5, 0), (0.5, 0), (1.5, 0), (-1.5, 1), (-0.5, 1), (0.5, 1), (1.5, 1), (-0.5, 2), (0.5, 2)]
        for i, j in row:
            x, y = i * 0.46, 2.5 + j * 0.44
            tube((x, y, 5.6), (x, y, -2.1), 0.185, 'body', 16, 0.02, 0.5)
            cyl((x, y, -1.75), (x, y, -2.0), 0.13, 'red', 12, 0.03)
        for z in (-1.6, -0.2, 1.4, 3.0, 4.6, 5.4):
            box((0, 2.26, z), (1.95, 0.08, 0.12), 'body', 0.01)
            box((0, 3.6 - 0.44, z), (1.95, 0.04, 0.12), 'body', 0.01)
            for s in (-1, 1):
                box((s * 0.95, 2.28, z), (0.06, 0.9, 0.12), 'body', 0.01)
        for s in (-1, 1):
            box((s * 0.55, 2.0, 2.6), (0.18, 0.3, 5.2), 'body', 0.03)
    group(tubes, ('x', 20, (0, 2.1, 4.4)))
    for s in (-1, 1):
        cyl((s * 0.55, 1.8, 2.3), (s * 0.55, 3.25, 1.3), 0.1, 'steel', 12)
    return PAK


def nasr():
    z0 = -5.6
    ws_chassis(z0, 5.4, [z0 + 2.2, z0 + 4.0, z0 + 7.2, z0 + 9.0])
    big_cab(z0 + 0.15)
    prism([(-3.2, 1.4), (-3.2, 2.7), (-3.0, 2.9), (-1.0, 2.9), (-1.0, 1.4)], -1.48, 1.48, 'body', 0.05, [0, 0, 0.35, 0.35, 0])
    for s in (-1, 1):
        for z in (-2.4, -1.7):
            box((s * 1.485, 1.55, z), (0.014, 1.05, 0.02), 'dark', 0)
        locker(s * 1.2 - 0.3, s * 1.2 + 0.3, 0.75, 0.6, -0.55, 0.75, 2)
        jack(s * 1.3, 5.2, y1=1.7)
        rod((s * 1.2, 1.4, 1.0), (s * 1.2, 2.3, 1.0), 0.02)
    box((0, 1.4, 3.6), (2.5, 0.8, 2.6), 'body', 0.06)

    def pods():
        # Two pairs of box launchers, the four missiles looking out of them
        for i in (-1, 1):
            for j in (0, 1):
                x, y = i * 0.5, 2.15 + j * 0.96
                box((x, y, 1.6), (0.92, 0.9, 6.6), 'body', 0.03)
                box((x, y + 0.06, -1.69), (0.8, 0.78, 0.05), 'dark', 0.01)
                box((x, y + 0.02, -1.72), (0.88, 0.05, 0.05), 'white', 0)
                box((x, y + 0.83, -1.72), (0.88, 0.05, 0.05), 'white', 0)
                for q in (-0.42, 0.42):
                    box((x + q, y + 0.02, -1.72), (0.05, 0.86, 0.05), 'white', 0)
                missile((x, y + 0.45, 4.2), (0, 0, -1), 6.9, 0.2, 'white', 'red', 2.4, fins=[(5.6, 0.3, 0.12, 0.2, 0.14, 45, 4)], seg=16, nose_share=0.6)
                for z in (-0.6, 1.2, 3.0, 4.6):
                    box((x, y - 0.01, z), (0.95, 0.92, 0.08), 'body', 0.01)
        for s in (-1, 1):
            box((s * 0.6, 1.95, 2.8), (0.2, 0.25, 4.6), 'body', 0.03)
    group(pods, ('x', 22, (0, 2.0, 4.6)))
    for s in (-1, 1):
        cyl((s * 0.6, 1.9, 2.3), (s * 0.6, 3.3, 1.45), 0.1, 'steel', 12)
    return PAK


def cruise_boxes(n, z0, length, sq, camo, tilt, axles=4):
    ax = [z0 + 2.2, z0 + 4.0, z0 + 7.6, z0 + 9.4]
    end = z0 + 11.2
    ws_chassis(z0, end, ax)
    big_cab(z0 + 0.15)
    prism([(z0 + 2.4, 1.4), (z0 + 2.4, 2.6), (z0 + 2.6, 2.8), (z0 + 4.4, 2.8), (z0 + 4.4, 1.4)], -1.48, 1.48, 'body', 0.05, [0, 0, 0.3, 0.3, 0])
    for s in (-1, 1):
        box((s * 1.485, 1.55, z0 + 3.4), (0.014, 1.05, 0.02), 'dark', 0)
        locker(s * 1.2 - 0.3, s * 1.2 + 0.3, 0.75, 0.6, z0 + 5.0, z0 + 6.6, 3)
        jack(s * 1.3, end - 0.25, y1=1.7)
        jack(s * 1.3, z0 + 4.95, y1=1.7)
    box((0, 1.4, end - 1.6), (2.2, 0.4, 2.4), 'body', 0.05)

    def cans():
        step = sq + 0.06
        for i in range(n):
            x = (i - (n - 1) / 2) * step
            box((x, 1.95, end - length / 2 + 0.1), (sq, sq, length), 'body', 0.05)
            box((x, 1.99, end - length + 0.08), (sq - 0.1, sq - 0.1, 0.05), 'dark', 0.01)
            for k in range(6):
                z = end - 0.4 - k * (length - 0.9) / 5
                box((x, 1.93, z), (sq + 0.04, sq + 0.04, 0.09), 'body', 0.01)
        for s in (-1, 1):
            box((s * 0.55, 1.75, end - length / 2), (0.2, 0.22, length * 0.8), 'body', 0.03)
    group(cans, ('x', tilt, (0, 1.85, end - 0.4)))
    for s in (-1, 1):
        cyl((s * 0.55, 1.6, end - 4.2), (s * 0.55, 1.9 + 3.2 * math.tan(math.radians(tilt)), end - 3.4), 0.1, 'steel', 12)
    return camo


def babur():
    # Three canisters for the 6.25 m cruise missile
    return cruise_boxes(3, -5.7, 6.9, 0.82, PAK, 24)


def fatah4():
    # Three larger canisters, shown in 2025
    return cruise_boxes(3, -5.8, 7.9, 0.86, {'colors': [(0.44, 0.35, 0.2), (0.12, 0.13, 0.06), (0.2, 0.12, 0.06)], 'at': [0.55, 0.61], 'scale': 0.7}, 30)


def maz_tel(z0, axles, end, w=3.05, r=0.74, right=True):
    """A Soviet or Chinese ballistic missile carrier: a cab on each side and the missile lying between them."""
    chassis(z0 + 0.6, end, axles, r, w=w, ww=0.56)
    for s in (-1, 1):
        a, b = sorted((s * 0.52, s * w / 2))
        # Cab
        prism([(z0 + 0.35, 1.05), (z0, 1.45), (z0 + 0.02, 1.95), (z0 + 0.42, 2.6), (z0 + 0.6, 2.68), (z0 + 2.3, 2.68), (z0 + 2.3, 1.05)], a, b, 'body', 0.05)
        zz = lambda y: z0 + 0.02 + (y - 1.95) / 0.65 * 0.4 - 0.014
        mesh('glass', [(a + 0.08, 2.03, zz(2.03)), (b - 0.08, 2.03, zz(2.03)), (b - 0.08, 2.52, zz(2.52)), (a + 0.08, 2.52, zz(2.52)),
                       (a + 0.08, 2.03, zz(2.03) + 0.05), (b - 0.08, 2.03, zz(2.03) + 0.05), (b - 0.08, 2.52, zz(2.52) + 0.05), (a + 0.08, 2.52, zz(2.52) + 0.05)],
             [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'glass', smooth=False)
        xs = s * (w / 2 + 0.004)
        for q0, q1 in ((0.55, 1.25), (1.4, 2.1)):
            box((s * (w / 2 - 0.02), 2.02, z0 + (q0 + q1) / 2), (0.055, 0.48, q1 - q0), 'glass', 0.01)
            box((xs, 1.15, z0 + q0 - 0.06), (0.014, 1.4, 0.018), 'dark', 0)
        box((s * (w / 2 - 0.3), 1.5, z0 - 0.0), (0.3, 0.2, 0.08), 'dark', 0.01)
        box((s * (w / 2 - 0.3), 1.53, z0 - 0.02), (0.18, 0.14, 0.06), 'lamp', 0.01)
        rod((s * (w / 2 - 0.05), 2.5, z0 + 0.4), (s * (w / 2 + 0.2), 2.45, z0 + 0.1), 0.02)
        box((s * (w / 2 + 0.2), 2.05, z0 + 0.1), (0.2, 0.42, 0.06), 'dark', 0.02)
        # Lockers along the sides; the Smerch has a second cabin there and an open deck behind it
        if right:
            locker(a, b, 1.6, 0.95, z0 + 2.4, end - 0.9, 7)
        else:
            locker(a, b, 1.5, 1.15, z0 + 2.4, z0 + 5.2, 3)
            box(((a + b) / 2, 1.35, (z0 + 5.2 + end) / 2), (b - a, 0.2, end - z0 - 5.4), 'body', 0.03)
        for k in range(len(axles) - 1):
            g = axles[k + 1] - axles[k] - 2 * r
            if g > 0.5:
                locker(s * (w / 2 - 0.25) - 0.25, s * (w / 2 - 0.25) + 0.25, 0.75, 0.75, axles[k] + r + 0.12, axles[k + 1] - r - 0.12, 2)
        jack(s * (w / 2 - 0.12), end - 0.4, y1=1.9)
    bow(z0 + 0.1, 0.72, w * 0.92, 0.9, 0.7)
    box((0, 1.35, (z0 + end) / 2 + 0.3), (1.1, 0.25, end - z0 - 0.8), 'body', 0.03)


def cradle(end, l, r, y):
    for s in (-1, 1):
        box((s * r * 0.95, y - r - 0.12, end - l / 2), (0.16, 0.26, l), 'body', 0.03)
    for k in range(4):
        z = end - 0.5 - k * (l - 1) / 3
        prism([(z - 0.16, y - r - 0.1), (z + 0.16, y - r - 0.1), (z + 0.12, y - r * 0.4), (z - 0.12, y - r * 0.4)], -r * 1.08, r * 1.08, 'body', 0.03)
        if k in (1, 2):
            lathe((0, y, z - 0.07), (0, y, z + 0.07), [(0, r + 0.02), (0, r + 0.05), (0.14, r + 0.05), (0.14, r + 0.02)], 'body', 26)


def shaheen1():
    # 12 m long and 1 m thick
    z0 = -6.6
    maz_tel(z0, [z0 + 2.0, z0 + 4.2, z0 + 8.2, z0 + 10.4], 6.0)
    y = 2.7

    def m():
        cradle(6.0, 8.6, 0.5, y)
        missile((0, y, 6.0), (0, 0, -1), 12.0, 0.5, 'white', 'red', 2.4, fins=[(0.05, 1.0, 0.5, 0.5, 0.35, 45, 4, 'white')], steps=[(8.3, 0.44)], bands=[(2.2, 0.12, 'olive'), (5.0, 0.6, 'olive'), (8.0, 0.12, 'red')], seg=26, nose_share=0.7)
    group(m, ('x', 2, (0, 1.9, 6.0)))
    return PAK


def ghaznavi():
    # 9.64 m long and 0.88 m thick
    z0 = -5.9
    maz_tel(z0, [z0 + 1.9, z0 + 4.0, z0 + 7.6, z0 + 9.7], 5.6)
    y = 2.6

    def m():
        cradle(5.6, 7.2, 0.44, y)
        missile((0, y, 5.6), (0, 0, -1), 9.64, 0.44, 'olive', 'white', 2.6, fins=[(0.05, 1.0, 0.45, 0.42, 0.4, 45, 4, 'olive')], bands=[(1.7, 0.1, 'white'), (6.0, 0.1, 'white')], seg=26, nose_share=0.6)
    group(m, ('x', 2, (0, 1.9, 5.6)))
    return PAK


def abdali():
    # 6.5 m long and 0.56 m thick, on the same carrier as the Shaheen-I
    z0 = -5.9
    maz_tel(z0, [z0 + 1.9, z0 + 4.0, z0 + 7.6, z0 + 9.7], 5.4)
    y = 2.72

    def m():
        cradle(5.2, 6.0, 0.3, y)
        missile((0, y, 5.3), (0, 0, -1), 6.5, 0.28, 'white', 'red', 2.8, fins=[(0.05, 0.7, 0.35, 0.34, 0.25, 45, 4, 'white')], bands=[(1.3, 0.1, 'olive'), (4.2, 0.1, 'olive')], seg=22)
    group(m, ('x', 14, (0, 2.1, 5.2)))
    return PAK


def shaheen3():
    # 19.3 m long and 1.4 m thick, on an eight-axle WS21200
    z0 = -10.2
    ax = [z0 + 2.3, z0 + 4.2, z0 + 6.1, z0 + 8.6, z0 + 11.8, z0 + 13.7, z0 + 15.6, z0 + 17.5]
    maz_tel(z0, ax, 9.6, 3.2, 0.78)
    y = 3.0

    def m():
        cradle(9.6, 14.5, 0.7, y)
        missile((0, y, 9.7), (0, 0, -1), 19.3, 0.7, 'white', 'red', 2.2, steps=[(16.0, 0.52)], bands=[(1.0, 0.25, 'olive'), (4.0, 0.9, 'olive'), (9.6, 0.25, 'red'), (12.6, 0.5, 'olive')], seg=30, nose_share=0.7)
    group(m, ('x', 1.5, (0, 1.9, 9.6)))
    return PAK
