"""Tracked vehicles of India and Pakistan, built from published dimensions."""
from kit import *
from launchers import INDIA, INDIA_SAND, PAK

NAMES = ['haider', 'arjun', 'k9', 'tunguska', 'talha', 't72m1', 't80ud', 'gdf']


def running_gear(half, w, front, rear, n, r, top, sprocket_front=False, ground=(None, None), hub='body', raise_=0.5):
    """Both tracks. half: middle of a track from the centre line. front and rear: ends of the belt along z."""
    f, e = ground[0] or front + 0.95, ground[1] or rear - 0.95
    rr = raise_ + 0.33
    pts = [(front + 0.15, raise_ - 0.12), (f, 0.03), (e, 0.03), (rear - 0.12, raise_ - 0.12), (rear, raise_ + 0.15), (rear - 0.12, top - 0.1), (rear - 0.4, top), (front + 0.4, top), (front + 0.12, top - 0.1), (front, raise_ + 0.15)]
    zs = [lerp(f - 0.02, e + 0.02, i / (n - 1)) for i in range(n)]
    for s in (-1, 1):
        a, b = (front + 0.42, raise_ + 0.14, 0.33), (rear - 0.42, raise_ + 0.14, 0.33)
        tracks(s * half, w, pts, [(z, r) for z in zs], hub, a if sprocket_front else b, b if sprocket_front else a, [(lerp(f, e, t), top - 0.14) for t in (0.2, 0.5, 0.8)])


def skirt(half, w, z0, z1, y0, y1, n, mat='body', thick=0.05):
    for s in (-1, 1):
        x = s * (half + w / 2 + 0.05)
        for i in range(n):
            a, b = lerp(z0, z1, i / n) + 0.015, lerp(z0, z1, (i + 1) / n) - 0.015
            box((x, y0, (a + b) / 2), (thick, y1 - y0, b - a), mat, 0.012)


def gun(z, y, length, r, sleeve=0.55, mat='body', brake=False, tilt=0):
    """A barrel from the mantlet at z, with a fume extractor."""
    def make():
        lathe((0, y, z), (0, y, z - length), [(0, r * 2.0), (0.35, r * 1.9), (0.4, r * 1.35), (length * sleeve - 0.4, r * 1.3), (length * sleeve - 0.35, r * 1.75), (length * sleeve + 0.35, r * 1.75), (length * sleeve + 0.42, r * 1.25), (length - 0.02, r * 1.1)], mat, 16)
        cyl((0, y, z - length + 0.01), (0, y, z - length - 0.01), r * 0.8, 'dark', 14)
        for k in (0.22, 0.4, 0.75, 0.9):
            cyl((0, y, z - length * k), (0, y, z - length * k - 0.05), r * 1.42, mat, 16)
        if brake:
            for q in (0.05, 0.3):
                box((0, y - r * 1.5, z - length + q + 0.1), (r * 4.4, r * 3, 0.14), mat, 0.02)
            cyl((0, y, z - length + 0.55), (0, y, z - length), r * 1.6, mat, 14)
    group(make, ('x', tilt, (0, y, z)))


def mg(x, y, z, l=1.1):
    box((x, y, z), (0.16, 0.14, 0.5), 'dark', 0.02)
    rod((x, y + 0.08, z - 0.2), (x, y + 0.08, z - 0.2 - l), 0.022, 'dark', 8)
    box((x + 0.17, y - 0.02, z), (0.16, 0.18, 0.26), 'body', 0.02)
    rod((x, y - 0.2, z + 0.05), (x, y, z + 0.05), 0.05, 'dark')


def hatch(x, y, z, r=0.32):
    cyl((x, y, z), (x, y + 0.07, z), r, 'body', 20, bevel=0.015)
    for k in range(6):
        a = math.radians(60 * k)
        box((x + math.sin(a) * (r + 0.08), y - 0.02, z + math.cos(a) * (r + 0.08)), (0.13, 0.12, 0.1), 'dark', 0.01)


def smoke(x, y, z, s, n=6, turnd=30):
    for i in range(n):
        dx, dz = math.sin(math.radians(turnd)) * s, -math.cos(math.radians(turnd))
        a = (x + s * (i % 2) * 0.02, y + (i % 2) * 0.13, z + (i // 2) * 0.13)
        cyl(a, (a[0] + dx * 0.24, a[1] + 0.1, a[2] + dz * 0.24), 0.045, 'dark', 10)


def aerial(x, y, z, h=1.6):
    cyl((x, y, z), (x, y + 0.14, z), 0.04, 'dark', 8)
    rod((x, y + 0.1, z), (x, y + h, z + 0.12), 0.009, 'dark', 5)


def tank_hull(front, rear, half, w, top, nose_y=0.85, glacis=1.7, width=None):
    """Tub, glacis, track guards and engine deck."""
    x = half - w / 2 - 0.04
    prism([(front + 0.55, 0.45), (front, nose_y), (front + 0.05, nose_y + 0.1), (front + glacis, top), (rear, top), (rear + 0.02, 0.95), (rear - 0.35, 0.45)], -x, x, 'body', 0.03)
    W = width or half + w / 2 + 0.03
    for s in (-1, 1):
        a, b = sorted((s * (x - 0.02), s * W))
        prism([(front + 0.12, top - 0.38), (front + 0.4, top - 0.12), (front + glacis, top - 0.02), (rear, top - 0.02), (rear, top - 0.14), (front + glacis, top - 0.14), (front + 0.42, top - 0.24), (front + 0.17, top - 0.44)], a, b, 'body', 0.015)
        # Mud flaps and lamps
        box((s * half, top - 0.62, rear + 0.01), (w, 0.5, 0.02), 'rubber', 0)
        box((s * (x - 0.22), nose_y + 0.18, front + 0.22), (0.3, 0.16, 0.12), 'dark', 0.02)
        cyl((s * (x - 0.22), nose_y + 0.27, front + 0.2), (s * (x - 0.22), nose_y + 0.27, front + 0.13), 0.07, 'lamp', 12)
        # Tow hooks
        cyl((s * 0.6, 0.72, front + 0.12), (s * 0.6, 0.72, front - 0.02), 0.06, 'steel', 8)


def haider():
    """The Haider, Pakistan's VT-4: 10.1 m with the gun, 3.5 m wide, 2.4 m high."""
    F, R = -3.7, 3.65
    half, w, top = 1.42, 0.58, 1.36
    running_gear(half, w, F + 0.15, R - 0.1, 6, 0.33, 1.0, raise_=0.55)
    tank_hull(F, R, half, w, top, 0.88, 1.75)
    skirt(half, w, F + 0.55, F + 3.5, 0.62, 1.32, 5, thick=0.11)
    skirt(half, w, F + 3.5, R - 0.2, 0.68, 1.28, 5)
    # Reactive armour on the glacis
    for i in range(5):
        for j in range(3):
            z = F + 0.5 + j * 0.38
            y = 0.98 + (z - F) / 1.75 * (top - 0.98) + 0.03
            turn(box((-0.8 + i * 0.4, y, z), (0.37, 0.07, 0.35), 'body', 0.015), 'x', -14, (0, y, z))
    cyl((0, top, 0.1), (0, top + 0.1, 0.1), 1.08, 'dark', 30)
    # Turret: long sloped cheeks that meet at the gun, a square bustle behind
    lo, hi = top + 0.08, top + 0.8
    base = [(-0.42, -2.05), (0.42, -2.05), (1.32, -0.75), (1.4, 0.7), (1.22, 2.35), (-1.22, 2.35), (-1.4, 0.7), (-1.32, -0.75)]
    roof = [(-0.34, -1.3), (0.34, -1.3), (1.05, -0.45), (1.12, 0.65), (1.0, 2.25), (-1.0, 2.25), (-1.12, 0.65), (-1.05, -0.45)]
    mid = [(x * 1.02, z * 1.0) for x, z in base]
    loft([[(x, lo, z) for x, z in base], [(x, lo + 0.34, z) for x, z in mid], [(x, hi, z) for x, z in roof]], 'body', 0.03)
    # Arrow-shaped armour in front of the cheeks
    for s in (-1, 1):
        a, b, c, d = (s * 0.3, -2.45), (s * 1.32, -1.1), (s * 1.3, -0.72), (s * 0.4, -1.9)
        loft([[(a[0], lo + 0.02, a[1] + 0.3), (b[0], lo + 0.02, b[1] + 0.25), (c[0], lo + 0.02, c[1]), (d[0], lo + 0.02, d[1])],
              [(a[0], lo + 0.36, a[1]), (b[0], lo + 0.36, b[1]), (c[0], lo + 0.36, c[1]), (d[0], lo + 0.36, d[1])],
              [(a[0], hi - 0.02, a[1] + 0.95), (b[0], hi - 0.02, b[1] + 0.45), (c[0] - s * 0.15, hi - 0.02, c[1] + 0.2), (d[0], hi - 0.02, d[1] + 0.6)]], 'body', 0.02)
        for k in range(4):
            box((s * 1.36, lo + 0.1, 0.1 + k * 0.52), (0.12, 0.5, 0.47), 'body', 0.02)
        smoke(s * 1.2, hi - 0.12, 1.2, s)
        aerial(s * 0.95, hi, 2.0)
    box((0, lo + 0.05, -1.75), (0.62, 0.55, 0.8), 'body', 0.05)
    gun(-2.0, lo + 0.33, 4.4, 0.075)
    # Bustle rack
    for y in (lo + 0.1, lo + 0.35, lo + 0.6):
        for p, q in (((-1.2, 2.4), (-1.1, 2.95)), ((-1.1, 2.95), (1.1, 2.95)), ((1.1, 2.95), (1.2, 2.4))):
            rod((p[0], y, p[1]), (q[0], y, q[1]), 0.02, 'dark')
    box((0, lo + 0.12, 2.65), (1.9, 0.36, 0.45), 'olive', 0.06)
    hatch(-0.55, hi, 0.4)
    hatch(0.55, hi, 0.35)
    box((0.42, hi, -0.55), (0.42, 0.34, 0.5), 'body', 0.03)
    box((0.42, hi + 0.07, -0.81), (0.3, 0.2, 0.02), 'glass', 0)
    cyl((-0.45, hi, -0.25), (-0.45, hi + 0.42, -0.25), 0.16, 'body', 16, bevel=0.02)
    box((-0.45, hi + 0.2, -0.42), (0.2, 0.16, 0.03), 'glass', 0)
    mg(0.55, hi + 0.35, 0.3)
    # Engine deck
    for i in range(8):
        box((0, top + 0.005, 2.35 + i * 0.13), (1.7, 0.03, 0.06), 'dark', 0)
    return PAK


def arjun():
    """The Arjun Mk 1: 10.64 m with the gun, 3.86 m wide, 2.32 m high to the turret roof."""
    F, R = -4.1, 3.95
    half, w, top = 1.55, 0.6, 1.42
    running_gear(half, w, F + 0.15, R - 0.1, 7, 0.34, 1.05, raise_=0.58)
    tank_hull(F, R, half, w, top, 0.92, 2.0)
    skirt(half, w, F + 0.5, R - 0.3, 0.72, 1.36, 9)
    cyl((0, top, 0.0), (0, top + 0.1, 0.0), 1.15, 'dark', 30)
    # Slab-sided welded turret with an upright front, like a Leopard 2A4's
    lo, hi = top + 0.08, top + 0.9
    base = [(-1.28, -1.5), (-0.42, -1.72), (0.42, -1.72), (1.28, -1.5), (1.5, -0.6), (1.5, 1.5), (1.15, 2.55), (-1.15, 2.55), (-1.5, 1.5), (-1.5, -0.6)]
    roof = [(x * 0.93, z * 0.97 + 0.04) for x, z in base]
    loft([[(x, lo, z) for x, z in base], [(x, hi - 0.06, z) for x, z in base], [(x, hi, z) for x, z in roof]], 'body', 0.03)
    box((0, lo + 0.12, -1.85), (0.75, 0.6, 0.35), 'body', 0.06)
    gun(-1.9, lo + 0.42, 4.7, 0.078, 0.5)
    for s in (-1, 1):
        box((s * 1.52, lo + 0.16, 0.9), (0.2, 0.42, 1.2), 'body', 0.03)
        smoke(s * 1.45, lo + 0.5, -0.4, s, 6, 45)
        aerial(s * 1.0, hi, 2.2)
        for y in (lo + 0.15, lo + 0.5):
            rod((s * 1.55, y, 1.6), (s * 1.2, y, 2.95), 0.02, 'dark')
    for y in (lo + 0.15, lo + 0.5):
        rod((-1.2, y, 2.95), (1.2, y, 2.95), 0.02, 'dark')
    box((0, lo + 0.18, 2.75), (2.0, 0.34, 0.34), 'olive', 0.06)
    hatch(0.6, hi, 0.55, 0.36)
    hatch(-0.6, hi, 0.55, 0.34)
    box((0.62, hi, -0.75), (0.5, 0.36, 0.6), 'body', 0.03)
    box((0.62, hi + 0.08, -1.06), (0.36, 0.2, 0.02), 'glass', 0)
    cyl((0.45, hi, -0.15), (0.45, hi + 0.5, -0.15), 0.17, 'body', 16, bevel=0.02)
    box((0.45, hi + 0.26, -0.33), (0.22, 0.18, 0.03), 'glass', 0)
    mg(-0.6, hi + 0.3, 0.5)
    for i in range(9):
        box((0, top + 0.005, 2.5 + i * 0.14), (1.9, 0.03, 0.06), 'dark', 0)
    return {'colors': [(0.4, 0.32, 0.18), (0.13, 0.16, 0.07)], 'at': [0.55], 'scale': 0.55}


def k9():
    """The K9 Vajra: 12 m with the gun, 3.4 m wide, 2.73 m high."""
    F, R = -3.75, 3.7
    half, w, top = 1.4, 0.54, 1.5
    running_gear(half, w, F + 0.1, R - 0.1, 6, 0.33, 1.05, sprocket_front=True, raise_=0.6)
    tank_hull(F, R, half, w, top, 0.95, 1.5)
    skirt(half, w, F + 0.6, R - 0.3, 0.98, 1.44, 8)
    cyl((0, top, 0.9), (0, top + 0.1, 0.9), 1.2, 'dark', 30)
    lo, hi = top + 0.08, top + 1.12
    base = [(-1.0, -1.5), (1.0, -1.5), (1.55, -0.6), (1.55, 3.4), (-1.55, 3.4), (-1.55, -0.6)]
    roof = [(-0.85, -1.05), (0.85, -1.05), (1.3, -0.3), (1.3, 3.3), (-1.3, 3.3), (-1.3, -0.3)]
    loft([[(x, lo, z) for x, z in base], [(x, lo + 0.5, z) for x, z in base], [(x, hi, z) for x, z in roof]], 'body', 0.035)
    box((0, lo + 0.18, -1.5), (0.95, 0.66, 0.6), 'body', 0.06)
    gun(-1.7, lo + 0.5, 6.9, 0.085, 0.4, brake=True, tilt=16)
    # Travel lock, lying on the glacis
    for s in (-1, 1):
        rod((s * 0.4, 1.35, -2.8), (s * 0.12, 1.75, -2.2), 0.045, 'body', 8)
        box((s * 1.57, lo + 0.1, 1.2), (0.1, 0.6, 1.0), 'body', 0.02)
        box((s * 1.57, lo + 0.1, 2.5), (0.12, 0.55, 1.1), 'body', 0.03)
        smoke(s * 1.2, lo + 0.75, -0.75, s, 6, 20)
        aerial(s * 1.1, hi, 2.9, 2.0)
    box((0, lo + 0.1, 3.42), (1.0, 0.75, 0.08), 'body', 0.02)
    hatch(-0.65, hi, 0.6, 0.34)
    hatch(0.65, hi, 0.9, 0.36)
    box((0.7, hi, -0.35), (0.4, 0.3, 0.4), 'body', 0.03)
    box((0.7, hi + 0.06, -0.56), (0.28, 0.18, 0.02), 'glass', 0)
    mg(-0.65, hi + 0.3, 0.5)
    for i in range(6):
        box((-0.6, top + 0.005, -2.1 + i * 0.12), (0.9, 0.03, 0.06), 'dark', 0)
    return {'colors': [(0.4, 0.32, 0.18), (0.12, 0.15, 0.065)], 'at': [0.56], 'scale': 0.5}


def tunguska():
    """The 2K22 Tunguska: 7.93 m long, 3.24 m wide, 4 m high with the radar up. Two double guns and eight missiles."""
    F, R = -3.95, 3.95
    half, w, top = 1.37, 0.5, 1.62
    running_gear(half, w, F + 0.2, R - 0.15, 6, 0.36, 1.02, raise_=0.6)
    tank_hull(F, R, half, w, top, 1.0, 1.4)
    for s in (-1, 1):
        a, b = sorted((s * 1.05, s * 1.62))
        prism([(F + 1.2, 1.12), (F + 1.5, top), (R - 0.05, top), (R - 0.05, 1.12)], a, b, 'body', 0.03)
        for k in range(5):
            box((s * 1.625, 1.2, F + 2.0 + k * 1.05), (0.014, 0.36, 0.02), 'dark', 0)
    cyl((0, top, 0.2), (0, top + 0.12, 0.2), 1.15, 'dark', 30)
    lo, hi = top + 0.1, top + 1.05
    base = [(-0.72, -1.35), (0.72, -1.35), (0.98, -0.5), (0.98, 1.6), (0.7, 2.0), (-0.7, 2.0), (-0.98, 1.6), (-0.98, -0.5)]
    roof = [(x * 0.82, z * 0.86) for x, z in base]
    loft([[(x, lo, z) for x, z in base], [(x, lo + 0.45, z) for x, z in base], [(x, hi, z) for x, z in roof]], 'body', 0.035)
    # Tracking radar in front, search radar behind
    cyl((0, lo + 0.55, -1.25), (0, lo + 0.55, -1.62), 0.5, 'body', 26, bevel=0.03)
    lathe((0, lo + 0.55, -1.62), (0, lo + 0.55, -1.85), [(0, 0.47), (0.1, 0.42), (0.18, 0.28), (0.22, 0.0)], 'olive', 26)
    box((0, hi, 1.45), (0.5, 0.35, 0.5), 'body', 0.03)
    rod((0, hi + 0.3, 1.5), (0, hi + 0.7, 1.5), 0.09, 'body', 10)
    n = 9
    rows = []
    for t in range(n):
        x = lerp(-0.95, 0.95, t / (n - 1))
        bulge = 0.26 * (1 - (x / 0.95) ** 2)
        rows.append([(x, hi + 0.62, 1.3 + bulge), (x, hi + 1.28, 1.42 + bulge), (x, hi + 1.28, 1.48 + bulge), (x, hi + 0.62, 1.36 + bulge)])
    loft(rows, 'body')
    for s in (-1, 1):
        # Twin 30 mm guns with cooling jackets
        def arms():
            box((s * 1.22, lo + 0.2, 0.0), (0.42, 0.55, 1.7), 'body', 0.05)
            for dx in (-0.1, 0.1):
                rod((s * 1.22 + dx, lo + 0.62, -0.8), (s * 1.22 + dx, lo + 0.62, -2.2), 0.062, 'dark', 12)
                rod((s * 1.22 + dx, lo + 0.62, -2.2), (s * 1.22 + dx, lo + 0.62, -3.1), 0.034, 'steel', 8)
                cyl((s * 1.22 + dx, lo + 0.62, -2.95), (s * 1.22 + dx, lo + 0.62, -3.15), 0.055, 'dark', 10)
            for i in range(2):
                for j in range(2):
                    x, y = s * (1.3 + i * 0.24), lo - 0.02 + j * 0.24
                    cyl((x, y, 1.15), (x, y, -1.4), 0.095, 'olive', 14)
                    cyl((x, y, -1.38), (x, y, -1.45), 0.1, 'dark', 14)
            for z in (-0.7, 0.6):
                box((s * 1.42, lo - 0.14, z), (0.52, 0.5, 0.08), 'body', 0.02)
        group(arms, ('x', 14, (0, lo + 0.4, 0.2)))
        aerial(s * 0.6, hi, 1.7, 1.4)
    hatch(-0.35, hi, 0.3, 0.3)
    box((0.35, hi, -0.35), (0.32, 0.36, 0.4), 'body', 0.03)
    box((0.35, hi + 0.08, -0.56), (0.22, 0.2, 0.02), 'glass', 0)
    return INDIA


def talha():
    """The Talha, Pakistan's own M113: 5.28 m long, 2.69 m wide, 2.5 m high over the gun."""
    F, R = -2.6, 2.6
    half, w, top = 1.13, 0.38, 1.9
    running_gear(half, w, F + 0.12, R - 0.08, 6, 0.3, 0.86, sprocket_front=True, raise_=0.48)
    x = half - w / 2 - 0.03
    prism([(F + 0.45, 0.42), (F + 0.05, 0.95), (F + 1.15, 1.2), (R, 1.2), (R, 0.42)], -x, x, 'body', 0.02)
    prism([(F + 0.02, 1.0), (F, 1.1), (F + 1.1, 1.85), (F + 1.2, top), (R - 0.05, top), (R, 1.8), (R, 1.0)], -half - w / 2, half + w / 2, 'body', 0.03)
    skirt(half, w, F + 0.7, R - 0.3, 0.72, 1.06, 4, 'rubber', 0.03)
    for s in (-1, 1):
        cyl((s * 0.9, 1.35, F + 0.35), (s * 0.9, 1.35, F + 0.22), 0.1, 'lamp', 14)
        box((s * 0.9, 1.24, F + 0.42), (0.5, 0.24, 0.12), 'dark', 0.02)
        rod((s * (half + w / 2), 1.62, 0.2), (s * (half + w / 2), 1.62, 1.9), 0.03, 'dark')
        aerial(s * 1.1, top, 2.1)
        box((s * 0.62, 1.05, R + 0.02), (0.5, 0.75, 0.08), 'body', 0.02)
    # Trim board on the glacis
    turn(box((0, 1.36, F + 0.55), (2.1, 0.05, 0.75), 'body', 0.015), 'x', 35, (0, 1.36, F + 0.55))
    hatch(-0.65, top, -0.95, 0.3)
    hatch(0.1, top, -0.2, 0.36)
    box((0.1, top, 1.4), (1.35, 0.06, 1.3), 'body', 0.02)
    # Gun with a shield
    mg(0.1, top + 0.34, -0.45, 1.25)
    for s in (-1, 1):
        turn(box((0.1 + s * 0.35, top + 0.12, -0.7), (0.5, 0.5, 0.025), 'body', 0.008), 'y', s * -18, (0.1, top, -0.7))
    for i in range(5):
        box((0.65, top + 0.005, -1.35 + i * 0.11), (0.6, 0.03, 0.05), 'dark', 0)
    return PAK


def cast_turret(lo, h, front, w, back, seg=36):
    """The round cast turret of the Soviet tanks: thick cheeks in front, a flat back."""
    rings = []
    for y, q in ((0, 0.93), (0.25, 1.0), (0.5, 0.96), (0.72, 0.84), (0.88, 0.66), (0.97, 0.42), (1.0, 0.2)):
        ring = []
        for k in range(seg):
            t = 2 * math.pi * k / seg
            c, s = math.cos(t), math.sin(t)
            d = front if s < 0 else back
            e = 2 / 2.5 if s < 0 else 1.0
            ring.append((w * q * math.copysign(abs(c) ** e, c), lo + h * y, d * q * math.copysign(abs(s) ** e, s)))
        rings.append(ring)
    return loft(rings, 'body')


def soviet_hull(F, R, half, w, top, wheels, r, hub='body'):
    running_gear(half, w, F + 0.1, R - 0.05, wheels, r, 0.98, raise_=0.52)
    tank_hull(F, R, half, w, top, 0.82, 1.5)
    # Splash board on the glacis, fuel drums and the log at the back
    for s in (-1, 1):
        turn(box((s * 0.42, 1.08, F + 0.95), (0.84, 0.16, 0.03), 'body', 0.008), 'y', s * 22, (0, 0, F + 0.95))
        cyl((s * 0.95 - 0.55, top + 0.05, R + 0.28), (s * 0.95 + 0.55, top + 0.05, R + 0.28), 0.3, 'body', 20, bevel=0.02)
        for q in (-0.3, 0.3):
            cyl((s * 0.95 + q - 0.03, top + 0.05, R + 0.28), (s * 0.95 + q + 0.03, top + 0.05, R + 0.28), 0.315, 'dark', 20)
        rod((s * 0.95, top - 0.1, R - 0.1), (s * 0.95, top - 0.05, R + 0.2), 0.04, 'dark')
        # Stowage along the track guards
        for k in range(5):
            box((s * half, top - 0.03, F + 2.0 + k * 0.95), (w * 0.9, 0.22, 0.88), 'body', 0.03)
    cyl((-1.2, 0.95, R + 0.12), (1.2, 0.95, R + 0.12), 0.11, 'wood', 12)


def era(s, lo, h, front, w, n=7):
    """Boxes of reactive armour round one cheek."""
    for k in range(n):
        t = math.radians(-78 + k * 72 / (n - 1)) if s > 0 else math.radians(-102 - k * 72 / (n - 1))
        x, z = w * 0.98 * math.copysign(abs(math.cos(t)) ** 0.8, math.cos(t)), -front * 0.98 * abs(math.sin(t)) ** 0.8
        for j in range(2):
            b = box((x, lo + 0.06 + j * 0.24, z), (0.3, 0.21, 0.16), 'body', 0.015)
            turn(b, 'y', -math.degrees(math.atan2(math.cos(t) * front, -math.sin(t) * w)), (x, 0, z))


def t72m1():
    """The T-72M1 Ajeya: 9.53 m with the gun, 3.59 m wide, 2.23 m high."""
    F, R = -3.45, 3.35
    half, w, top = 1.4, 0.58, 1.3
    soviet_hull(F, R, half, w, top, 6, 0.375)
    skirt(half, w, F + 0.7, R - 0.5, 0.86, 1.18, 4, 'rubber', 0.02)
    lo, h = top + 0.04, 0.78
    cyl((0, top - 0.02, 0), (0, lo + 0.05, 0), 1.1, 'dark', 30)
    cast_turret(lo, h, 1.55, 1.42, 1.3)
    box((0, lo + 0.14, -1.42), (0.42, 0.4, 0.4), 'body', 0.08)
    gun(-1.5, lo + 0.34, 4.55, 0.075, 0.6)
    era(1, lo, h, 1.55, 1.42)
    era(-1, lo, h, 1.55, 1.42)
    # Infrared searchlight beside the gun
    cyl((0.52, lo + 0.5, -1.35), (0.52, lo + 0.5, -1.6), 0.2, 'body', 18)
    cyl((0.52, lo + 0.5, -1.6), (0.52, lo + 0.5, -1.62), 0.17, 'glass', 18)
    hatch(-0.52, lo + h * 0.86, 0.15, 0.3)
    hatch(0.52, lo + h * 0.86, 0.1, 0.36)
    box((-0.45, lo + h * 0.82, -0.65), (0.3, 0.24, 0.36), 'body', 0.03)
    box((-0.45, lo + h * 0.9, -0.84), (0.2, 0.12, 0.02), 'glass', 0)
    mg(0.52, lo + h + 0.24, 0.35, 1.2)
    for s in (-1, 1):
        smoke(s * 0.95, lo + 0.42, -0.95, s, 6, 30)
        box((s * 1.02, lo + 0.18, 1.02), (0.6, 0.4, 0.46), 'body', 0.05)
    cyl((-0.75, lo + 0.75, 1.42), (0.75, lo + 0.75, 1.42), 0.14, 'body', 14)
    aerial(-0.6, lo + 0.6, 0.95, 1.9)
    for i in range(7):
        box((0, top + 0.005, 1.75 + i * 0.17), (1.8, 0.03, 0.08), 'dark', 0)
    return INDIA


def t80ud():
    """The T-80UD: 9.66 m with the gun, 3.59 m wide, 2.2 m high."""
    F, R = -3.55, 3.4
    half, w, top = 1.4, 0.58, 1.3
    soviet_hull(F, R, half, w, top, 6, 0.335)
    skirt(half, w, F + 0.5, F + 3.4, 0.62, 1.22, 5, 'body', 0.07)
    skirt(half, w, F + 3.4, R - 0.3, 0.72, 1.18, 4, 'rubber', 0.03)
    for i in range(6):
        for j in range(2):
            z = F + 0.35 + j * 0.42
            y = 0.92 + (z - F) / 1.5 * (top - 0.92) + 0.02
            turn(box((-0.85 + i * 0.34, y, z), (0.31, 0.07, 0.38), 'body', 0.015), 'x', -16, (0, y, z))
    lo, h = top + 0.04, 0.76
    cyl((0, top - 0.02, 0), (0, lo + 0.05, 0), 1.1, 'dark', 30)
    cast_turret(lo, h, 1.5, 1.45, 1.35)
    # Wedge-shaped armour round the front, a rubber skirt hanging under it
    for s in (-1, 1):
        for k in range(5):
            a, b = math.radians(-72 + k * 21), math.radians(-72 + (k + 1) * 21 - 1.5)
            f = lambda t, q: (s * 1.45 * q * abs(math.cos(t)) ** 0.8 * (1 if math.cos(t) > 0 else -1), -1.5 * q * abs(math.sin(t)) ** 0.8 * (1 if math.sin(t) < 0 else -1))
            loft([[(f(a, 0.9)[0], lo + 0.03, f(a, 0.9)[1]), (f(b, 0.9)[0], lo + 0.03, f(b, 0.9)[1]), (f(b, 0.86)[0], lo + 0.62, f(b, 0.86)[1]), (f(a, 0.86)[0], lo + 0.62, f(a, 0.86)[1])],
                  [(f(a, 1.17)[0], lo + 0.2, f(a, 1.17)[1]), (f(b, 1.17)[0], lo + 0.2, f(b, 1.17)[1]), (f(b, 1.15)[0], lo + 0.26, f(b, 1.15)[1]), (f(a, 1.15)[0], lo + 0.26, f(a, 1.15)[1])]], 'body')
        smoke(s * 1.12, lo + 0.45, -0.35, s, 8, 40)
        # The two boxes of the dazzler beside the gun
        box((s * 0.55, lo + 0.3, -1.62), (0.34, 0.3, 0.3), 'body', 0.03)
        box((s * 0.55, lo + 0.34, -1.78), (0.26, 0.22, 0.02), 'red', 0)
        box((s * 0.95, lo + 0.16, 1.12), (0.62, 0.42, 0.5), 'body', 0.05)
    box((0, lo + 0.12, -1.42), (0.42, 0.42, 0.4), 'body', 0.08)
    gun(-1.5, lo + 0.34, 4.6, 0.075, 0.6)
    hatch(-0.52, lo + h * 0.86, 0.2, 0.3)
    hatch(0.52, lo + h * 0.86, 0.1, 0.36)
    box((-0.5, lo + h * 0.8, -0.6), (0.36, 0.3, 0.42), 'body', 0.03)
    box((-0.5, lo + h * 0.9, -0.82), (0.26, 0.16, 0.02), 'glass', 0)
    cyl((0.52, lo + h, 0.1), (0.52, lo + h + 0.2, 0.1), 0.26, 'body', 18, bevel=0.02)
    mg(0.52, lo + h + 0.34, 0.1, 1.3)
    cyl((-0.8, lo + 0.78, 1.5), (0.8, lo + 0.78, 1.5), 0.15, 'body', 14)
    aerial(-0.7, lo + 0.6, 1.0, 1.9)
    for i in range(6):
        box((0, top + 0.005, 1.8 + i * 0.18), (1.9, 0.03, 0.08), 'dark', 0)
    return PAK


def gdf():
    """The Oerlikon GDF twin 35 mm gun: 7.8 m travelling, 2.26 m wide. Two 90-calibre barrels on a four-wheeled carriage."""
    for s in (-1, 1):
        for z in (-1.75, 1.85):
            wheel(s * 0.98, z, 0.42, 0.24)
        # Outriggers with their pads
        rod((s * 0.35, 0.62, 0.1), (s * 1.75, 0.5, 0.1), 0.09, 'body', 8)
        cyl((s * 1.7, 0.02, 0.1), (s * 1.7, 0.62, 0.1), 0.05, 'steel', 10)
        cyl((s * 1.7, 0, 0.1), (s * 1.7, 0.06, 0.1), 0.24, 'body', 18)
        prism([(-2.25, 0.86), (-2.1, 0.95), (-1.4, 0.95), (-1.25, 0.86)], s * 0.98 - 0.16, s * 0.98 + 0.16, 'body', 0.02)
        prism([(1.35, 0.86), (1.5, 0.95), (2.2, 0.95), (2.35, 0.86)], s * 0.98 - 0.16, s * 0.98 + 0.16, 'body', 0.02)
    for z in (-1.75, 1.85):
        cyl((-0.9, 0.42, z), (0.9, 0.42, z), 0.07, 'dark', 10)
    box((0, 0.48, 0.05), (0.8, 0.28, 4.3), 'body', 0.05)
    cyl((0, 0.02, 2.55), (0, 0.6, 2.55), 0.05, 'steel', 10)
    cyl((0, 0, 2.55), (0, 0.06, 2.55), 0.22, 'body', 18)
    rod((0, 0.6, -2.0), (0, 0.45, -3.4), 0.06, 'body', 8)
    cyl((0, 0.76, 0.2), (0, 0.95, 0.2), 0.75, 'dark', 26)
    box((0, 0.92, 0.35), (1.35, 0.32, 1.9), 'body', 0.06)
    for s in (-1, 1):
        prism([(-0.35, 1.2), (0.65, 1.2), (0.35, 1.95), (-0.1, 1.95)], s * 0.66 - 0.08, s * 0.66 + 0.08, 'body', 0.03)
        # Ammunition boxes
        box((s * 0.98, 1.1, 0.45), (0.42, 0.62, 1.1), 'body', 0.04)
    # Gunner's seat, sight and the generator
    box((0, 1.24, 1.2), (0.5, 0.12, 0.45), 'dark', 0.04)
    box((0, 1.34, 1.42), (0.48, 0.5, 0.1), 'dark', 0.04)
    rod((0, 1.2, 0.8), (0, 2.0, 0.75), 0.05, 'body', 8)
    box((0.0, 1.95, 0.7), (0.34, 0.26, 0.4), 'body', 0.03)
    cyl((0, 2.08, 0.5), (0, 2.08, 0.46), 0.09, 'glass', 12)
    box((0, 0.95, 1.95), (1.0, 0.62, 0.7), 'body', 0.05)

    def guns():
        box((0, 1.55, 0.05), (1.1, 0.42, 1.2), 'body', 0.06)
        for x in (-0.28, 0.28):
            box((x, 1.6, 0.4), (0.24, 0.3, 1.5), 'body', 0.03)
            lathe((x, 1.76, -0.5), (x, 1.76, -4.1), [(0, 0.1), (0.7, 0.095), (0.75, 0.062), (3.25, 0.045), (3.27, 0.075), (3.58, 0.09), (3.6, 0.05)], 'dark', 12)
    group(guns, ('x', 24, (0, 1.75, 0.15)))
    return {'colors': [(0.09, 0.12, 0.05), (0.25, 0.19, 0.095)], 'at': [0.57], 'scale': 0.9}
