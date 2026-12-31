"""Warships and submarines of India and Pakistan. The waterline is at y = 0."""
from kit import *

NAMES = ['kalvari', 'hangor', 'khalid', 'arihant', 'aridhaman', 'nilgiri', 'milgem', 'talwar', 'jalashwa']
GREY = {'colors': [(0.3, 0.34, 0.37)], 'dust': 0.0, 'ao': 5.0, 'wear': 0.08}
IN_GREY = {'colors': [(0.33, 0.36, 0.38)], 'dust': 0.0, 'ao': 5.0, 'wear': 0.08}
BLACK = {'colors': [(0.018, 0.02, 0.022)], 'dust': 0.0, 'ao': 3.0, 'wear': 0.0}


# ---------------------------------------------------------------- submarines

def submarine(l, beam, draught, sail, planes='sail', hump=None, tail='cross', nose=0.85, blades=7, deck=None, masts=6):
    """sail: (front as a share of the length, length, height, half width, slope of front, slope of back)"""
    r = beam / 2
    cy = r - draught
    z0 = -l / 2
    rings = []
    n = 26
    stations = [0, 0.001, 0.004, 0.01, 0.02, 0.035, 0.055, 0.08, 0.11, 0.14] + [0.14 + 0.86 * i / 18 for i in range(1, 19)]
    for t in stations:
        if t < 0.14:
            u = 1 - t / 0.14
            q = max(0.02, (1 - u ** (2.0 + nose * 0.4)) ** 0.5)
        elif t < 0.66:
            q = 1.0
        else:
            u = (t - 0.66) / 0.34
            q = max(0.055, 1 - u ** 1.75)
        lift = (1 - q) * r * (0.12 if t > 0.5 else 0.0)
        rings.append(oval(z0 + t * l * 0.965, cy + lift, r * q, r * q, 26))
    loft(rings, 'body')
    # Casing on top
    f, sl, sh, sw, sf, sb = sail
    if deck:
        a, b = z0 + l * deck[0], z0 + l * deck[1]
        w = beam * deck[2] / 2
        top = cy + r + deck[3]
        plan([(-w * 0.35, a), (w * 0.35, a), (w, a + l * 0.08), (w, b - l * 0.14), (w * 0.3, b), (-w * 0.3, b), (-w, b - l * 0.14), (-w, a + l * 0.08)], cy + r * 0.72, top, 'body', 0.12)
    else:
        top = cy + r
    if hump:
        a, b, h = z0 + l * hump[0], z0 + l * hump[1], hump[2]
        rr = []
        for i in range(13):
            t = i / 12
            q = min(1, t / 0.12, (1 - t) / 0.35) ** 0.6 if 0 < t < 1 else 0.02
            rr.append(oval(lerp(a, b, t), cy + r * 0.35, r * 0.82 * max(q, 0.5), r * 0.65 + h * q, 20, 0, 3.0))
        loft(rr, 'body')
        for i in range(hump[3]):
            z = lerp(a + (b - a) * 0.18, b - (b - a) * 0.45, i / max(1, hump[3] - 1))
            cyl((0, cy + r + h - 0.1, z), (0, cy + r + h + 0.06, z), beam * 0.14, 'body', 20)
    # Sail
    zs = z0 + l * f
    base, crown = [], []
    m = 12
    for i in range(m):
        t = i / (m - 1)
        wv = sw * min(1, (t / 0.22) ** 0.55 if t < 0.22 else 1, ((1 - t) / 0.55) ** 0.8 if t > 0.45 else 1)
        base.append((max(wv, 0.04), zs + t * sl))
        crown.append((max(wv * 0.86, 0.04), zs + sf + t * (sl - sf - sb)))
    ring = lambda pts, y: [(x, y, z) for x, z in pts] + [(-x, y, z) for x, z in reversed(pts)]
    loft([ring([(x * 1.5, z - 0.4 + 0.8 * (z - zs) / sl) for x, z in base], top - 0.5), ring(base, top + 0.5), ring(crown, top + sh - 0.25), ring([(x * 0.8, z) for x, z in crown], top + sh)], 'body')
    for k in range(3):
        for s in (-1, 1):
            box((s * sw * 0.9, top + sh * 0.72, zs + sf + 0.7 + k * 0.7), (0.06, 0.3, 0.45), 'glass', 0.01)
    # Masts
    hs = [3.4, 4.6, 2.6, 3.0, 2.2, 1.6]
    for i in range(masts):
        z = lerp(zs + sf + sl * 0.22, zs + sl - sb - sl * 0.22, i / max(1, masts - 1))
        x = 0.25 * (-1) ** i
        rod((x, top + sh - 0.2, z), (x, top + sh + hs[i], z), 0.13 if i % 2 else 0.18, 'grey', 10)
        if i in (0, 1):
            box((x, top + sh + hs[i], z), (0.34, 0.5, 0.4), 'dark', 0.06)
        if i == 2:
            box((x, top + sh + hs[i], z), (1.5, 0.22, 0.25), 'grey', 0.04)
    # Planes
    for s in (-1, 1):
        if planes == 'sail':
            y = top + sh * 0.52
            foil((s * sw * 0.7, y, zs + sl * 0.24, sl * 0.24), (s * (sw + beam * 0.34), y, zs + sl * 0.3, sl * 0.17), 'body', 0.12)
        else:
            z = z0 + l * 0.12
            foil((s * r * 0.8, cy + r * 0.3, z, l * 0.035), (s * r * 1.5, cy + r * 0.3, z + l * 0.008, l * 0.022), 'body', 0.12)
    # Tail
    zt = z0 + l * 0.895
    span = beam * 0.62
    angles = (45, 135, 225, 315) if tail == 'x' else (0, 90, 180, 270)
    for a in angles:
        c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
        sp = span * (0.78 if a == 90 else 1)
        foil((c * r * 0.12, cy + r * 0.08 + q * r * 0.12, zt - 0.6, l * 0.06), (c * sp, cy + r * 0.08 + q * sp, zt + l * 0.012, l * 0.036), 'body', 0.1)
    ze = z0 + l * 0.965
    lathe((0, cy + r * 0.1, ze - 0.3), (0, cy + r * 0.1, z0 + l), [(0, r * 0.09), (l * 0.012, r * 0.1), (l * 0.035 + 0.25, 0.02)], 'dark', 14)
    for i in range(blades):
        a = 2 * math.pi * i / blades
        pts = []
        for t, wd, tw in ((0.1, 0.35, 0.9), (0.5, 0.62, 0.6), (0.85, 0.5, 0.42), (1.0, 0.16, 0.35)):
            rr = lerp(r * 0.08, r * 0.52, t)
            aa = a + 0.5 * t * t
            for sg in (-1, 1):
                qx = -math.sin(aa) * wd * r * 0.26 * sg * math.cos(tw)
                qy = math.cos(aa) * wd * r * 0.26 * sg * math.cos(tw)
                pts.append((math.cos(aa) * rr + qx, cy + r * 0.1 + math.sin(aa) * rr + qy, ze + 0.3 + sg * wd * r * 0.2 * math.sin(tw)))
        ring4 = [[pts[2 * k], pts[2 * k + 1], (pts[2 * k + 1][0], pts[2 * k + 1][1], pts[2 * k + 1][2] + 0.06), (pts[2 * k][0], pts[2 * k][1], pts[2 * k][2] + 0.06)] for k in range(4)]
        loft(ring4, 'bronze')
    # Sonar flank and hatches
    for s in (-1, 1):
        box((s * r * 0.985, cy - 0.35, z0 + l * 0.42), (0.14, 0.7, l * 0.24), 'body', 0.05)
    for t in (0.2, 0.62):
        cyl((0, top - 0.02, z0 + l * t), (0, top + 0.05, z0 + l * t), 0.45, 'dark', 16)
    rod((0, top, z0 + 3.5), (0, top + 0.5, z0 + 3.5), 0.08)


def kalvari():
    """Kalvari class (Scorpene): 67.5 m long, 6.2 m wide."""
    submarine(67.5, 6.2, 5.4, (0.355, 11.0, 5.0, 0.95, 0.7, 1.6), 'sail', nose=1.1, deck=(0.07, 0.8, 0.5, 0.35))
    return BLACK


def hangor():
    """Hangor class (Chinese S20 family): 76 m long, 8.4 m wide, 2,800 t."""
    submarine(76, 8.4, 6.6, (0.3, 13.5, 5.6, 1.15, 1.0, 2.2), 'sail', nose=0.7, deck=(0.06, 0.82, 0.42, 0.3))
    return BLACK


def khalid():
    """Khalid class (Agosta 90B): 76 m long, 6.8 m wide."""
    submarine(76, 6.8, 5.4, (0.37, 12.5, 5.2, 1.0, 0.4, 2.8), 'bow', nose=1.2, deck=(0.02, 0.88, 0.62, 0.7), blades=5)
    return BLACK


def arihant():
    """Arihant class: 111.6 m long, 11 m wide, four large launch tubes in the hump behind the sail."""
    submarine(111.6, 11.0, 9.2, (0.27, 14.0, 6.4, 1.35, 1.0, 1.4), 'sail', hump=(0.33, 0.72, 1.9, 4), nose=0.75, deck=None, masts=5)
    return BLACK


def aridhaman():
    """INS Aridhaman, the longer third boat of the Arihant class: 130 m long, 11 m wide, eight large launch tubes."""
    submarine(130, 11.0, 9.2, (0.25, 14.5, 6.6, 1.4, 1.0, 1.4), 'sail', hump=(0.31, 0.79, 2.1, 8), nose=0.75, deck=None, masts=6)
    return BLACK


# ---------------------------------------------------------------- surface ships

def hull(l, beam, draught, free, sheer=2.5, stern=0.86, flare=1.3, rake=0.05, fine=0.3):
    """A warship's hull: grey above the water, red below. Returns deck(z), the height, and half(z), the half width of the deck."""
    z0 = -l / 2
    n = 26

    def wide(t):
        # Share of full beam at the deck
        u = min(1, t / fine)
        return max(0.015, (1 - (1 - u) ** 1.9) * lerp(1, stern, max(0, (t - 0.6) / 0.4) ** 2))

    def deck(z):
        t = (z - z0) / l
        return free + sheer * max(0, 1 - t / 0.42) ** 1.7

    def half(z):
        return beam / 2 * wide((z - z0) / l)
    up, low, dk = [], [], []
    for i in range(n + 1):
        t = i / n
        z = z0 + t * l
        w = half(z)
        y = deck(z)
        k = 1 - (flare - 1) * max(0, 1 - t / 0.45)
        zw = z + l * rake * max(0, 1 - t / 0.14)
        ww = max(0.05, w * k * (0.9 if t < 0.05 else 0.96))
        zm = lerp(z, zw, 0.45)
        wm = lerp(w, ww, 0.35)
        up.append([(-ww, 0.35, zw), (-wm, y * 0.6, zm), (-w, y, z), (w, y, z), (wm, y * 0.6, zm), (ww, 0.35, zw)])
        d = draught * (1 if t < 0.72 else lerp(1, 0.25, ((t - 0.72) / 0.28) ** 1.3))
        zk = zw + l * 0.02 * max(0, 1 - t / 0.1)
        low.append([(-ww, 0.35, zw), (-ww * 0.92, -d * 0.45, zk), (-ww * 0.42, -d * 0.93, zk), (0, -d, zk), (ww * 0.42, -d * 0.93, zk), (ww * 0.92, -d * 0.45, zk), (ww, 0.35, zw)])
        dk.append([(-w * 0.985, y, z), (-w * 0.985, y + 0.07, z), (w * 0.985, y + 0.07, z), (w * 0.985, y, z)])
    loft(up, 'body')
    loft(low, 'red')
    loft(dk, 'deck')
    # Boot topping
    loft([[(-s[0][0] * -1.004, -0.25, s[0][2]), (s[0][0] * 1.004, 0.4, s[0][2]), (s[5][0] * 1.004, 0.4, s[5][2]), (s[5][0] * 1.004, -0.25, s[5][2])] for s in up], 'dark')
    # Rails
    for s in (-1, 1):
        zs = [z0 + l * t for t in [0.03 + 0.05 * i for i in range(20)]]
        for a, b in zip(zs, zs[1:]):
            for h in (0.55, 1.05):
                rod((s * half(a) * 0.97, deck(a) + h, a), (s * half(b) * 0.97, deck(b) + h, b), 0.03, 'grey', 4)
            rod((s * half(a) * 0.97, deck(a), a), (s * half(a) * 0.97, deck(a) + 1.05, a), 0.03, 'grey', 4)
        # Shafts, rudders and screws
        zr = z0 + l * 0.94
        foil((s * beam * 0.2, -draught * 0.2, zr, l * 0.028), (s * beam * 0.2, -draught * 0.95, zr + 0.5, l * 0.022), 'red', 0.12)
        cyl((s * beam * 0.2, -draught * 0.62, z0 + l * 0.76), (s * beam * 0.2, -draught * 0.7, z0 + l * 0.915), 0.25, 'red', 8)
        for k in range(5):
            a = 2 * math.pi * k / 5
            foil((s * beam * 0.2, -draught * 0.7, z0 + l * 0.913, 0.5), (s * beam * 0.2 + math.cos(a) * draught * 0.3, -draught * 0.7 + math.sin(a) * draught * 0.3, z0 + l * 0.916, 0.7), 'bronze', 0.16)
    # Anchor and bow number plate stand-ins
        za = z0 + l * 0.055
        box((s * (half(za) - 0.15), deck(za) * 0.62, za), (0.5, 0.9, 1.1), 'dark', 0.1)
    return deck, half


def block(z0, z1, y0, y1, w, lean=0.1, front=None, back=None, mat='body', roof=None):
    """A deckhouse with sides that lean in. front and back: how far those walls slope."""
    h = y1 - y0
    fr, bk = front if front is not None else h * lean, back if back is not None else h * lean
    i = h * lean
    v = [(-w / 2, y0, z0), (w / 2, y0, z0), (w / 2, y0, z1), (-w / 2, y0, z1), (-w / 2 + i, y1, z0 + fr), (w / 2 - i, y1, z0 + fr), (w / 2 - i, y1, z1 - bk), (-w / 2 + i, y1, z1 - bk)]
    mesh('block', v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, 0.08)
    if roof:
        box((0, y1, (z0 + fr + z1 - bk) / 2), (w - 2 * i - 0.5, 0.06, z1 - z0 - fr - bk - 0.5), roof, 0)
    # Doors and portholes
    n = int((z1 - z0) / 5)
    for s in (-1, 1):
        for k in range(n):
            z = lerp(z0 + fr + 1.2, z1 - bk - 1.2, (k + 0.5) / max(1, n))
            x = s * (w / 2 - i * (1.1 / h) - 0.02)
            box((x, y0 + 0.15, z), (0.12, 1.9, 0.85), 'dark' if k % 3 == 1 else 'grey', 0.02)


def bridge_windows(z, y, w, l, lean=0.1, h=0.95):
    """A row of windows round the front of the bridge; z is the front wall there."""
    n = int(w / 1.25)
    for k in range(n):
        x = lerp(-w / 2 + 0.7, w / 2 - 0.7, k / (n - 1))
        box((x, y, z - 0.02), (0.95, h, 0.12), 'glass', 0.01)
    for s in (-1, 1):
        for k in range(int(l / 1.3)):
            box((s * (w / 2 + 0.01), y, z + 0.9 + k * 1.3), (0.12, h, 1.0), 'glass', 0.01)


def gun76(z, y, r=1.6, length=4.6):
    cyl((0, y, z), (0, y + 0.35, z), r * 1.15, 'body', 22)
    loft([oval_flat(z, y + 0.3, r * 0.95, r * 1.25), oval_flat(z, y + r * 0.9, r * 0.9, r * 1.15), oval_flat(z + 0.2, y + r * 1.5, r * 0.55, r * 0.7), oval_flat(z + 0.25, y + r * 1.65, r * 0.15, r * 0.2)], 'body')
    rod((0, y + r * 0.95, z - r * 0.8), (0, y + r * 1.15, z - length), 0.11, 'dark', 10)
    rod((0, y + r * 0.95, z - r * 0.8), (0, y + r * 1.03, z - r * 1.5), 0.2, 'grey', 10)


def oval_flat(z, y, w, l, seg=16, power=3.0):
    out = []
    for k in range(seg):
        t = 2 * math.pi * k / seg
        c, s = math.cos(t), math.sin(t)
        out.append((w * math.copysign(abs(c) ** (2 / power), c), y, z + l * math.copysign(abs(s) ** (2 / power), s)))
    return out


def cells(x0, x1, z0, z1, y, nx, nz):
    box(((x0 + x1) / 2, y, (z0 + z1) / 2), (x1 - x0 + 0.4, 0.35, z1 - z0 + 0.4), 'body', 0.04)
    for i in range(nx):
        for k in range(nz):
            w, l = (x1 - x0) / nx, (z1 - z0) / nz
            box((x0 + (i + 0.5) * w, y + 0.34, z0 + (k + 0.5) * l), (w * 0.8, 0.07, l * 0.8), 'grey', 0.02)


def dome(x, y, z, r, mat='white', stem=0.5):
    cyl((x, y, z), (x, y + stem, z), r * 0.45, 'body', 12)
    n = 6
    lathe((x, y + stem, z), (x, y + stem + 2 * r, z), [(0, r * 0.6)] + [(r - r * math.cos(math.radians(35 + 145 * i / n)) , r * math.sin(math.radians(35 + 145 * i / n))) for i in range(n)] + [(2 * r, 0)], mat, 16)


def ciws(x, y, z, s=1):
    cyl((x, y, z), (x, y + 0.6, z), 1.0, 'body', 16)
    box((x, y + 0.6, z), (1.5, 1.4, 1.6), 'body', 0.15)
    rod((x, y + 1.4, z - 0.6), (x, y + 1.6, z - 3.0), 0.1, 'dark', 8)
    cyl((x, y + 2.0, z), (x, y + 2.7, z), 0.4, 'white', 12)


def missiles(z, y, n=4, d=0.75, l=6.4, x=1.6, tilt=16):
    """Slanted launch canisters that point outboard, one group on each side."""
    for s in (-1, 1):
        for k in range(n):
            zz = z + (k - (n - 1) / 2) * d * 1.15
            a = (s * -x, y + 0.7, zz)
            t = math.radians(tilt)
            b = (s * (-x + l * math.cos(t)), y + 0.7 + l * math.sin(t), zz)
            cyl(a, b, d / 2, 'olive', 12)
            cyl(b, (b[0] + s * 0.08, b[1] + 0.02, b[2]), d / 2 * 0.95, 'grey', 12)
        z += n * d * 1.3
    box((0, y, z - n * d * 1.3), (5.0, 0.6, n * d * 2.7), 'body', 0.05)


def flightdeck(z0, z1, y, w):
    """Landing circle and lines."""
    zm = (z0 + z1) / 2
    r = min(w * 0.36, (z1 - z0) * 0.36)
    for k in range(28):
        a, b = 2 * math.pi * k / 28, 2 * math.pi * (k + 1) / 28
        v = [(math.cos(q) * rr, y + h, zm + math.sin(q) * rr) for q in (a, b) for rr in (r, r - 0.35) for h in (0.0, 0.1)]
        mesh('line', v, [(1, 3, 7, 5), (0, 2, 6, 4), (0, 1, 5, 4), (2, 3, 7, 6)], 'white', smooth=False)
    box((0, y, zm), (0.3, 0.1, (z1 - z0) * 0.9), 'white', 0)
    box((0, y, zm - r * 0.2), (w * 0.8, 0.1, 0.3), 'white', 0)
    for s in (-1, 1):
        for k in range(5):
            box((s * (w / 2 + 0.2), y - 0.2, lerp(z0 + 2, z1 - 2, k / 4)), (1.2, 0.08, (z1 - z0) / 5 - 0.6), 'grey', 0)


def yard(z, y, w, n=2, mat='grey'):
    for k in range(n):
        rod((-w / 2 + k * 0.6, y + k * 1.4, z), (w / 2 - k * 0.6, y + k * 1.4, z), 0.09, mat, 6)
        for s in (-1, 1):
            rod((s * (w / 2 - 0.3 - k * 0.6), y + k * 1.4, z), (s * (w / 2 - 0.3 - k * 0.6), y + k * 1.4 + 0.9, z), 0.05, mat, 5)


def funnel(z0, z1, y0, y1, w, lean=0.12):
    block(z0, z1, y0, y1, w, lean, front=(y1 - y0) * 0.2, back=(y1 - y0) * 0.1)
    h = y1 - y0
    zc = (z0 + z1) / 2 + h * 0.05
    box((0, y1, zc), (w - 2 * h * lean - 0.8, 0.5, (z1 - z0) * 0.6), 'dark', 0.1)
    for s in (-1, 1):
        for k in range(3):
            box((s * (w / 2 - h * lean * 0.5), y0 + h * 0.35, lerp(z0 + 1.8, z1 - 1.6, k / 2)), (0.4, h * 0.28, 1.3), 'dark', 0.03)


def boat(s, x, y, z):
    loft([oval_flat(z, y + dy, w, l, 14, 2.2) for dy, w, l in ((0, 0.4, 2.2), (0.5, 1.0, 3.2), (1.0, 1.15, 3.4), (1.05, 0.9, 3.0))], 'olive')
    box((0 + x, y + 1.0, z + 0.6), (0.8, 0.8, 1.0), 'dark', 0.05)
    return s


def boats(x, y, z):
    for s in (-1, 1):
        n = len(PARTS)
        boat(s, 0, y, z)
        for ob in PARTS[n:]:
            ob.data.transform(__import__('mathutils').Matrix.Translation((s * x, 0, 0)))


def nilgiri():
    """Nilgiri class (Project 17A): 149 m long, 17.8 m wide."""
    l = 149
    deck, half = hull(l, 17.8, 5.2, 6.6, 2.6, 0.88)
    z0 = -l / 2
    d = 6.6
    gun76(z0 + 24, deck(z0 + 24))
    cells(-3.4, 3.4, z0 + 32, z0 + 38, deck(z0 + 35), 8, 4)
    for s in (-1, 1):
        cyl((s * 2.8, deck(z0 + 42), z0 + 42), (s * 2.8, deck(z0 + 42) + 1.0, z0 + 42), 0.6, 'body', 12)
        box((s * 2.8, deck(z0 + 42) + 1.0, z0 + 42), (1.6, 1.0, 1.5), 'body', 0.1)
    # The deckhouse runs flush with the ship's sides
    block(z0 + 45, z0 + 124, d, d + 5.4, 17.0, 0.12, front=2.6, roof='deck')
    block(z0 + 48.5, z0 + 71, d + 5.4, d + 8.8, 14.6, 0.12, front=1.5, roof='deck')
    bridge_windows(z0 + 49.65, d + 7.0, 13.9, 6)
    # Main mast with the four faces of the MF-STAR radar
    block(z0 + 58, z0 + 68, d + 8.8, d + 19.5, 8.6, 0.2, front=2.3, back=2.0)
    for a in range(4):
        n = len(PARTS)
        turn(box((0, d + 14.6, z0 + 60.2 - 0.6), (3.2, 3.2, 0.3), 'grey', 0.1), 'x', -12, (0, d + 14.6, z0 + 60))
        for ob in PARTS[n:]:
            turn(ob, 'y', 45 + 90 * a, (0, 0, z0 + 63.2))
    cyl((0, d + 19.5, z0 + 63), (0, d + 27, z0 + 63), 0.5, 'body', 12, 0.25)
    yard(z0 + 63, d + 20.5, 9)
    dome(0, d + 27, z0 + 63, 0.8)
    # Boats amidships, BrahMos cells behind the bridge
    cells(-2.6, 2.6, z0 + 73, z0 + 78, d + 5.4, 4, 2)
    for s in (-1, 1):
        dome(s * 4.6, d + 8.8, z0 + 69, 1.2)
        box((s * 8.2, d + 1.0, z0 + 84), (0.5, 3.0, 9.0), 'dark', 0.1)
        ciws(s * 5.8, d + 5.4, z0 + 107)
    funnel(z0 + 82, z0 + 93, d + 5.4, d + 14, 9.0)
    block(z0 + 96, z0 + 102, d + 5.4, d + 11.5, 5.0, 0.16)
    cyl((0, d + 11.5, z0 + 99), (0, d + 13, z0 + 99), 0.6, 'body', 12)
    turn(box((0, d + 13, z0 + 99), (8.4, 3.4, 0.5), 'grey', 0.1), 'y', 28, (0, 0, z0 + 99))
    block(z0 + 103, z0 + 124, d + 5.4, d + 7.4, 12.5, 0.12, roof='deck')
    for s in (-1, 1):
        box((s * 3.4, d + 0.2, z0 + 123.6), (5.6, 5.0, 0.3), 'grey', 0.03)
        dome(s * 3.5, d + 7.4, z0 + 117, 1.1)
    flightdeck(z0 + 125, z0 + 148, d + 0.05, 15.4)
    return IN_GREY


def milgem():
    """Babur class (Turkey's MILGEM design, enlarged): 108.2 m long, 14.8 m wide."""
    l = 108.2
    deck, half = hull(l, 14.8, 4.1, 5.6, 2.4, 0.88)
    z0 = -l / 2
    d = 5.6
    gun76(z0 + 17, deck(z0 + 17), 1.4, 4.4)
    cells(-2.4, 2.4, z0 + 23.5, z0 + 27, deck(z0 + 25), 6, 2)
    block(z0 + 30, z0 + 86, d, d + 4.6, 14.2, 0.13, front=2.4, roof='deck')
    block(z0 + 33, z0 + 50, d + 4.6, d + 7.6, 12.0, 0.13, front=1.4, roof='deck')
    bridge_windows(z0 + 34, d + 6.0, 11.4, 5)
    # Enclosed mast with the rotating radar on it
    block(z0 + 40, z0 + 47, d + 7.6, d + 15, 5.6, 0.17, front=1.6, back=1.4)
    cyl((0, d + 15, z0 + 43.6), (0, d + 16.2, z0 + 43.6), 0.7, 'body', 14)
    turn(box((0, d + 16.2, z0 + 43.6), (4.6, 3.6, 0.9), 'grey', 0.15), 'y', 25, (0, 0, z0 + 43.6))
    rod((0, d + 15, z0 + 46), (0, d + 24, z0 + 46.6), 0.22, 'grey', 8)
    yard(z0 + 46.2, d + 17, 7, 3)
    for s in (-1, 1):
        dome(s * 3.6, d + 7.6, z0 + 48, 1.0)
        box((s * 7.0, d + 0.8, z0 + 53), (0.5, 2.8, 8.0), 'dark', 0.1)
        ciws(s * 5.0, d + 4.6, z0 + 74.5)
    funnel(z0 + 52, z0 + 61, d + 4.6, d + 11, 7.4)
    missiles(z0 + 64, d + 4.6, 3)
    block(z0 + 71, z0 + 86, d + 4.6, d + 6.2, 8.4, 0.12, roof='deck')
    ciws(0, d + 6.2, z0 + 82)
    box((0, d + 0.2, z0 + 85.7), (6.6, 4.2, 0.3), 'grey', 0.03)
    flightdeck(z0 + 87, z0 + 107, d + 0.05, 12.8)
    return GREY


def talwar():
    """Talwar class: 124.8 m long, 15.2 m wide, with Tushil and Tamal the newest."""
    l = 124.8
    deck, half = hull(l, 15.2, 4.6, 5.8, 3.0, 0.82)
    z0 = -l / 2
    d = 5.8
    gun76(z0 + 19, deck(z0 + 19), 1.9, 6.4)
    # Air defence missiles, BrahMos cells
    cells(-2.6, 2.6, z0 + 26, z0 + 32, deck(z0 + 29), 6, 4)
    cells(-2.2, 2.2, z0 + 34.5, z0 + 38.5, deck(z0 + 36) + 0.6, 4, 2)
    block(z0 + 40, z0 + 62, d, d + 6.0, 13.6, 0.1, front=2.0, roof='deck')
    block(z0 + 43, z0 + 57, d + 6.0, d + 9.0, 12.0, 0.1, front=1.2, roof='deck')
    bridge_windows(z0 + 43.8, d + 7.4, 11.4, 5)
    block(z0 + 49, z0 + 57, d + 9.0, d + 16.5, 5.6, 0.16)
    dome(0, d + 9.0, z0 + 46.6, 1.5)
    rod((0, d + 16.5, z0 + 53), (0, d + 21, z0 + 53), 0.4, 'grey', 10)
    turn(box((0, d + 20.4, z0 + 53), (4.6, 3.2, 0.4), 'grey', 0.1), 'x', -20, (0, d + 21, z0 + 53))
    turn(box((0, d + 18.5, z0 + 54.0), (4.0, 2.4, 0.3), 'grey', 0.1), 'x', 20, (0, d + 19, z0 + 54))
    yard(z0 + 55, d + 17, 8)
    block(z0 + 62, z0 + 110, d, d + 3.2, 13.2, 0.1, roof='deck')
    for s in (-1, 1):
        cyl((s * 5.0, d + 3.2, z0 + 68), (s * 5.0, d + 4.0, z0 + 68), 0.5, 'body', 12)
        dome(s * 4.4, d + 6.0, z0 + 59.5, 1.0)
        ciws(s * 5.0, d + 5.9, z0 + 101)
    boats(5.6, d + 3.6, z0 + 74)
    funnel(z0 + 76, z0 + 87, d + 3.2, d + 10.6, 8.6)
    block(z0 + 67, z0 + 72, d + 3.2, d + 11, 4.4, 0.16)
    rod((0, d + 11, z0 + 69.5), (0, d + 17, z0 + 69.5), 0.3, 'grey', 8)
    box((0, d + 12.8, z0 + 69.3), (5.4, 1.0, 0.4), 'grey', 0.1)
    block(z0 + 95, z0 + 110, d + 3.2, d + 5.9, 11.4, 0.1, roof='deck')
    box((0, d + 0.2, z0 + 109.8), (6.4, 5.2, 0.3), 'grey', 0.03)
    flightdeck(z0 + 111, z0 + 124, d + 0.05, 12.6)
    return IN_GREY


def jalashwa():
    """INS Jalashwa, the former USS Trenton (Austin class): 173.7 m long, 26 m wide at the waterline."""
    l = 173.7
    deck, half = hull(l, 30, 6.7, 11.5, 2.2, 0.95, 1.2, 0.045, 0.26)
    z0 = -l / 2
    d = 11.5
    # Superstructure on the front half
    block(z0 + 36, z0 + 84, d, d + 6.2, 25, 0.03, roof='deck')
    block(z0 + 42, z0 + 80, d + 6.2, d + 11.0, 22, 0.03, roof='deck')
    block(z0 + 46, z0 + 60, d + 11.0, d + 14.4, 19, 0.04, roof='deck')
    bridge_windows(z0 + 46.05, d + 12.4, 18.6, 7)
    # Tripod mast with its radars
    for x, z in ((0, z0 + 53), (-2.6, z0 + 58), (2.6, z0 + 58)):
        rod((x, d + 14.4, z), (x * 0.15, d + 28, z0 + 55), 0.34, 'grey', 8)
    rod((0, d + 27, z0 + 55), (0, d + 36, z0 + 55), 0.25, 'grey', 8)
    for y, w in ((d + 22, 5.0), (d + 28, 6.5)):
        box((0, y, z0 + 55), (w, 0.3, 4.0), 'grey', 0.05)
    turn(box((0, d + 28.4, z0 + 54), (6.4, 2.6, 0.35), 'grey', 0.1), 'y', 20, (0, 0, z0 + 54))
    turn(box((0, d + 22.4, z0 + 53), (4.4, 1.2, 0.35), 'grey', 0.1), 'y', -30, (0, 0, z0 + 53))
    yard(z0 + 55, d + 30, 10, 3)
    # Two tall thin funnels, one ahead of the other
    for s, z in ((-1, z0 + 64), (1, z0 + 73)):
        n = len(PARTS)
        block(z, z + 5.4, d + 11, d + 21.5, 3.6, 0.03)
        box((0, d + 21.5, z + 2.7), (2.4, 0.9, 3.8), 'dark', 0.2)
        for ob in PARTS[n:]:
            ob.data.transform(__import__('mathutils').Matrix.Translation((s * 7.4, 0, 0)))
        ciws(s * 8.5, d + 11, z0 + 62 if s > 0 else z0 + 77)
        dome(s * 8, d + 14.4, z0 + 57, 1.1)
        # Cranes and boats
        rod((s * 11.6, d + 6.2, z0 + 80), (s * 11.6, d + 15, z0 + 82), 0.4, 'grey', 8)
        rod((s * 11.6, d + 6.4, z0 + 80), (s * 11.6, d + 16, z0 + 96), 0.28, 'grey', 8)
        ciws(s * 9.6, deck(z0 + 30), z0 + 30)
    boats(12.0, d + 6.6, z0 + 70)
    box((0, d + 0.2, z0 + 83.9), (8.0, 5.4, 0.3), 'grey', 0.03)
    flightdeck(z0 + 88, z0 + 128, d + 0.05, 26)
    flightdeck(z0 + 130, z0 + 170, d + 0.05, 26)
    # Well deck gate
    box((0, 0.6, z0 + l - 0.05), (15.5, 8.0, 0.4), 'dark', 0.05)
    return IN_GREY
