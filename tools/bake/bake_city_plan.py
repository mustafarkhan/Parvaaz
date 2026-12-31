"""Draws the ground plan of a real city and packs all of its houses: public/towns/<theatre>.plan and .bin.

Usage: python3 tools/bake/bake_city_plan.py <theatre>      (after city_sources.py; needs numpy, shapely, pyarrow, opencv)

The plan is a square of 4096 x 4096 texels of 4 m with four values each: street, roof, tree crowns, and ground (0 bare, half
grass, 0.86 running water, full a lake), 4 bits a value, in a gzip file behind a header of four numbers (middle x, middle z, span in metres, texels).
Inside the plan every house goes into the list, with its measured height, and one with wings is cut into rectangles. Outside it
the largest ones do, as in bake_towns_overture.py, whose file format this shares. Within each half kilometre the bulkiest houses
come first, so that the game can leave out the small ones far away, where the plan still shows their roofs.
Data: see public/models/ATTRIBUTION.md.
"""
import gzip, math, os, re, struct, sys
import cv2
import numpy as np
import pyarrow.parquet as pq
import shapely
import shapely.affinity

from city_sources import CITIES, ON_MAP, SOURCES, THEATRES

name = sys.argv[1]
theatre = ON_MAP.get(name, name)
CX, CZ = CITIES[name]
SPAN, N, HALF = 16384.0, 4096, 32000.0
FINE = N * 2  # drawn at 2 m, then averaged
OUTSIDE = 90000
la0, lo0 = THEATRES[theatre][:2]
KX, KZ = 111320 * math.cos(math.radians(la0)), 111132
STREET = {"motorway": 12, "trunk": 10, "primary": 8, "secondary": 6.5, "tertiary": 5, "unclassified": 3.6, "residential": 3.4, "living_street": 2.6, "service": 2.6, "pedestrian": 3, "standard_gauge": 2.4, "footway": 1.2}
ROADS = {"motorway": 11, "trunk": 8, "primary": 5.5, "secondary": 4.8, "tertiary": 4.2, "unclassified": 3.2, "residential": 3.2, "standard_gauge": 2.4, "narrow_gauge": 2.0, "broad_gauge": 2.6}
GRASS = {"park", "grass", "pitch", "golf_course", "garden", "cemetery", "grave_yard", "recreation_ground", "playground", "fairway", "green", "tee", "meadow", "farmland", "greenfield", "zoo", "stadium", "track", "nature_reserve", "plant_nursery"}

# Lawns that photos show around the landmarks and no map has: x, z, radius
LAWNS = {"islamabad": [(-13230, -5290, 190), (-13215, -5480, 230), (-7760, -5480, 330), (-7640, -5780, 200)]}
# Hills with huts between tall trees, which the height map takes for towers
WOODED = {"kashmir": [(28487, -10998, 650)]}
# Hilltops that are bare around their monument
BALD = {"kashmir": [(25960, -13983, 250), (28487, -10998, 55)]}
# Grounds where only the monument itself stands, with a lawn: the line of the walls of Lahore Fort, and 25 m around it
_fort = np.array([(26, 3), (150, 1), (184, 6), (200, 74), (183, 80), (-10, 472), (-335, 308), (-296, 222), (-189, -46), (-26, 0)], float)
_a = math.radians(259)
# and the walls of the Red Fort in Delhi
_red = np.array([(-24, -8), (-325, -19), (-405, 60), (-412, 176), (-417, 389), (-341, 470), (-250, 490), (312, 490), (404, 405), (527, 214), (514, 205), (511, 153), (518, 140), (416, 88), (333, 1), (24, -8)], float)
_b = math.radians(272)
_plot = lambda x, z, deg, x0, x1, z0, z1: shapely.affinity.rotate(shapely.box(x + x0, z + z0, x + x1, z + z1), deg, origin=(x, z))
# Also the court of the Jama Masjid, and Akshardham within its colonnade: their pools are part of the models
POOLED = [_plot(8148, -3411, 85, -56, 56, -60, 50), _plot(12443, 830, 151, -70, 70, -56, 66)] if name == "delhi" else []
CLEAR = {"delhi": [shapely.Polygon(_red @ [[math.cos(_b), math.sin(_b)], [-math.sin(_b), math.cos(_b)]] + (8671, -3990)).buffer(12), *POOLED],
         "lahore": [shapely.Polygon(_fort @ [[math.cos(_a), math.sin(_a)], [-math.sin(_a), math.cos(_a)]] + (-27248, 1275)).buffer(25)],
         "amritsar": [_plot(26220, -2219, 302.5, -110, 111, -112, 108), _plot(26220, -2219, 302.5, -38, 52, -168, -100), _plot(26220, -2219, 302.5, 6, 58, 100, 134),
                      _plot(25355, -3025, 315, -89, 93, -74, 71), _plot(25355, -3025, 315, -9, 19, -111, -70), _plot(22339, -3765, 181, -78, 85, -26, 99), _plot(26616, -2266, 0, -22, 22, -22, 16)],
         "jammu": [_plot(24564, -13165, 205, -35, 35, -37, 35), _plot(26280, -12683, 288, -72, 66, -66, 70)],
         "sialkot": [_plot(-4097, 10654, 0, -13, 13, -13, 13), _plot(-3350, 10204, 6, -32, 32, -19, 17), _plot(-5155, 13462, 180, -13, 13, -22, 14)],
         "kashmir": [_plot(28388, -16558, 73.4, -52, 53, -31, 23), _plot(28487, -10998, 90, -45, 45, -45, 45), _plot(25354, -13164, 149.8, -63, 61, -64, 62), _plot(25187, -12368, 90, -19, 19, -21, 19),
                     _plot(25960, -13983, 0, -30, 40, -108, 45), _plot(25960, -13983, 325, -88, 20, 14, 78), _plot(25442, -10143, 0, -8, 8, -8, 8)],
         "karachi": [_plot(-5985, -8375, 262, -87, 87, -84, 75), _plot(-4634, -4811, 258, -46, 46, -64, 46)]}
CLEAR = shapely.union_all(CLEAR.get(name, []))


def layer(k):
    t = pq.read_table(f"{SOURCES}/{name}/{k}.parquet")
    g = shapely.transform(shapely.from_wkb(t["geometry"].to_numpy(zero_copy_only=False)), lambda p: (p - (lo0, la0)) * (KX, -KZ))
    return g, t


def inside(g, more=0):
    b = shapely.bounds(g)
    h = SPAN / 2 + more
    return (b[:, 2] > CX - h) & (b[:, 0] < CX + h) & (b[:, 3] > CZ - h) & (b[:, 1] < CZ + h)


def fill(img, geometries, value=255):
    """Polygons, to a sixteenth of a texel."""
    for g in geometries:
        for q in shapely.get_parts(g):
            if q.geom_type != "Polygon" or q.is_empty:
                continue
            rings = [np.round((np.asarray(r.coords) - (CX - SPAN / 2, CZ - SPAN / 2)) / SPAN * FINE * 16).astype(np.int32) for r in (q.exterior, *q.interiors)]
            cv2.fillPoly(img, rings, value, cv2.LINE_AA, 4)


half = lambda a: cv2.resize(a, (N, N), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
blank = lambda: np.zeros((FINE, FINE), np.uint8)

# Nothing is drawn of what lies on military ground: the game's bases and sites are made up, and stay that way.
g, u = layer("u")
closed = shapely.union_all([g[i] for i in np.nonzero(inside(g, 2000))[0] if u["subtype"][int(i)].as_py() == "military" and shapely.area(g[i]) > 0])
houses, t = layer("b")
shapely.prepare(closed)
open_ground = ~shapely.intersects(closed, houses) & ~shapely.intersects(CLEAR, houses)
t = t.filter(open_ground)
houses = houses[open_ground]

# Some outlines are whole grounds, as of a school: where the height map shows them mostly empty they are no building.
# Halls newer than that map stay.
heights = np.load(f"{SOURCES}/{name}/h.npy").astype(np.float32)
HN = heights.shape[0]
for x, z, r in WOODED.get(name, []):
    a, b = np.ogrid[:HN, :HN]
    heights[(b - (x - CX + SPAN / 2) / SPAN * HN) ** 2 + (a - (z - CZ + SPAN / 2) / SPAN * HN) ** 2 < (r / SPAN * HN) ** 2] = 0
NEWER = {"Bharat Mandapam"}
called = t["names"].to_pylist()
solid = np.ones(len(houses), bool)
for i in np.nonzero(inside(houses) & (shapely.area(houses) > 2500))[0]:
    a, b, c, d = shapely.bounds(houses[i])
    gx, gz = np.meshgrid(np.arange(a + 1, c, 4), np.arange(b + 1, d, 4))
    m = shapely.contains_xy(houses[i], gx, gz)
    j, k = (((v[m] - o + SPAN / 2) / SPAN * HN).astype(int).clip(0, HN - 1) for v, o in ((gx, CX), (gz, CZ)))
    solid[i] = called[i] in NEWER or not m.any() or (heights[k, j] > 3).mean() > 0.4
print(int((~solid).sum()), "outlines of whole grounds left out")
t = t.filter(solid)
houses = houses[solid]
area = shapely.area(houses)
floors, high = t["num_floors"].to_pylist(), t["height"].to_pylist()
near = inside(houses)
roof = blank()
fill(roof, houses[near & (area > 14)])

# Houses that nobody mapped, as in the old towns: where the height map shows them, blocks of 8 m
BLOCK = 4
m = HN // BLOCK
bare = 1 - np.minimum(1, cv2.resize(cv2.dilate(roof, np.ones((3, 3), np.uint8)), (HN, HN), interpolation=cv2.INTER_AREA).astype(np.float32) / 255)
built = (heights > 3.2).astype(np.float32)
c, w = layer("w")
beds = [c[i].buffer(8) for i in np.nonzero(inside(c))[0] if w["class"][int(i)].as_py() == "canal" and c[i].geom_type == "LineString"]
canal = shapely.union_all(beds) if beds else shapely.Polygon()
shapely.prepare(canal)
lines, r = layer("r")
kinds, subs = r["class"].to_pylist(), r["subtype"].to_pylist()
street = blank()
shut = blank()
fill(shut, [closed, CLEAR])
for i in np.nonzero(inside(lines))[0]:
    w = STREET.get(kinds[i], 0)
    if w:
        # Through roads may cross such ground, its own lanes are left out
        way = lines[i].buffer(w, quad_segs=2, cap_style="flat")
        if canal.intersects(way) and way.intersection(canal).area > 4 * w * 13 and way.intersection(canal).area > 0.1 * way.area:
            way = way.difference(canal)  # it runs along the canal and not over it
        fill(street, [way if w >= 5 else way.difference(closed)] if closed.intersects(way) else [way])
bare *= 1 - cv2.resize(street, (HN, HN), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
bare[cv2.resize(shut, (HN, HN), interpolation=cv2.INTER_NEAREST) > 0] = 0
unmapped = (built * bare).reshape(m, BLOCK, m, BLOCK).mean((1, 3)) > 0.62
for k, i in zip(*np.nonzero(unmapped)):
    c = FINE // m
    roof[k * c:k * c + c, i * c:i * c + c] = 255
print(int(unmapped.sum()), "blocks of houses that nobody mapped")
roof = half(roof)
street = half(street) * (1 - roof)

# The game has its own sea and shore: where the mapped sea reaches further inland there is beach
SEA = {"ocean", "sea", "bay", "strait"}
water, flowing = blank(), blank()
g, w = layer("w")
for i in np.nonzero(inside(g))[0]:
    kind = w["class"][int(i)].as_py()
    if kind in SEA or any(p.intersects(g[i]) for p in POOLED):
        continue
    on = flowing if kind in ("river", "canal", "stream", "drain", "ditch") else water
    fill(on, [g[i] if g[i].geom_type in ("Polygon", "MultiPolygon") else g[i].buffer({"river": 7, "canal": 7, "stream": 2.5}.get(kind, 1.5))])
flowing = half(flowing) * (1 - street)
water = np.maximum(half(water) * (1 - street), flowing)

grass = blank()
for k in "ul":
    g, u = layer(k)
    sub = u["class"].to_pylist()
    fill(grass, [g[i] for i in np.nonzero(inside(g))[0] if sub[i] in GRASS])
grass = half(grass)
# Lawns and verges that nobody mapped: where the satellite photo is green
photo = cv2.imread(f"public/terrain/{theatre}.jpg")[:, :, ::-1].astype(np.float32)
s = photo.shape[0] / (2 * HALF)
x0, z0 = (CX - SPAN / 2 + HALF) * s, (CZ - SPAN / 2 + HALF) * s
photo = cv2.warpAffine(photo, np.float32([[N / (SPAN * s), 0, -x0 * N / (SPAN * s)], [0, N / (SPAN * s), -z0 * N / (SPAN * s)]]), (N, N), flags=cv2.INTER_CUBIC)
leafy = np.clip((photo[..., 1] - photo[..., 0]) / 22 + 0.35, 0, 1)
grass = np.maximum(grass * 0.9, leafy * 0.8)
for x, z, r in LAWNS.get(name, []):
    spot = cv2.circle(np.zeros((N, N), np.float32), (int((x - CX + SPAN / 2) / SPAN * N), int((z - CZ + SPAN / 2) / SPAN * N)), int(r / SPAN * N), 0.85, -1)
    grass = np.maximum(grass, cv2.GaussianBlur(spot, (0, 0), 8))

spot = blank()
fill(spot, [CLEAR])
grass = np.maximum(grass, 0.8 * half(spot))

# Tree crowns, from the canopy height map: a texel that is half trees has half their height
tall = np.load(f"{SOURCES}/{name}/canopy.npy").astype(np.float32)
crowns = np.clip((cv2.resize(tall, (N, N), interpolation=cv2.INTER_LINEAR) - 0.1) / 1.7, 0, 1) * (1 - roof) * (1 - 0.75 * street) * (1 - water)
# Between trees that stand close there is grass
near_trees = np.clip(cv2.GaussianBlur(crowns, (0, 0), 7) * 3.2, 0, 1)
grass = np.maximum(grass, 0.85 * near_trees * cv2.GaussianBlur(1 - roof, (0, 0), 3))
crowns *= 1 - 0.85 * cv2.resize(built, (N, N), interpolation=cv2.INTER_AREA)  # tall houses pass for trees there

for x, z, r in BALD.get(name, []):
    spot = cv2.circle(np.zeros((N, N), np.float32), (int((x - CX + SPAN / 2) / SPAN * N), int((z - CZ + SPAN / 2) / SPAN * N)), int(r / SPAN * N), 1.0, -1)
    crowns *= 1 - spot

ground = np.where(water > 0.5, np.where(flowing > 0.5, 0.86, 1.0), np.maximum(0.5 * grass, water * 0.99))
four = [np.round(np.clip(a, 0, 1) * 15).astype(np.uint16) for a in (street, roof, crowns, ground)]
texels = four[0] << 12 | four[1] << 8 | four[2] << 4 | four[3]
os.makedirs("public/towns", exist_ok=True)
with open(f"public/towns/{name}.plan", "wb") as f:
    f.write(gzip.compress(struct.pack("<4i", int(CX), int(CZ), int(SPAN), N) + texels.astype("<u2").tobytes(), 9, mtime=0))
print("plan", os.path.getsize(f"public/towns/{name}.plan") // 1024, "KB; streets, roofs, crowns:", *(round(float(a.mean()), 3) for a in (street, roof, crowns)))

# ---- the houses
def measured(q):
    """How tall the building stands, from the upper part of what the height map shows over its outline."""
    x0, z0, x1, z1 = q.bounds
    i0, i1 = [int((v - CX + SPAN / 2) / SPAN * HN) for v in (x0, x1)]
    k0, k1 = [int((v - CZ + SPAN / 2) / SPAN * HN) for v in (z0, z1)]
    a = heights[max(0, k0):k1 + 1, max(0, i0):i1 + 1]
    a = a[a > 1.5]
    return float(np.percentile(a, 80)) if a.size else 0.0


def boxes(q, depth=0):
    """Rectangles that together cover a building: one, or more if it has wings or a court."""
    r = q.minimum_rotated_rectangle
    if r.geom_type != "Polygon" or r.area < 1:
        return []
    share = q.area / r.area
    if share > 0.82 or q.area < 260 or depth > 3:
        return [(r, share)]
    c = np.asarray(r.exterior.coords)
    best = None
    for a, b in ((0, 1), (1, 2)):
        side, up = c[b] - c[a], c[(b + 1) % 4] - c[b]
        for t in (0.25, 0.35, 0.5, 0.65, 0.75):
            m = c[a] + side * t
            parts = [shapely.Polygon([c[a], m, m + up, c[a] + up]).intersection(q), shapely.Polygon([m, c[b], c[b] + up, m + up]).intersection(q)]
            pieces = [p for g in parts for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > 20]
            waste = sum(p.minimum_rotated_rectangle.area for p in pieces)
            if pieces and (best is None or waste < best[0]):
                best = (waste, pieces)
    if not best or best[0] > r.area * 0.93:
        return [(r, share)]
    return [b for p in best[1] for b in boxes(p, depth + 1)]


word = lambda v: max(0, min(65535, round((v + HALF) / (2 * HALF) * 65535)))
out = []


def put(r, share, storeys):
    (ax, az), (bx, bz), (cx, cz) = list(r.exterior.coords)[:3]
    w, l = math.hypot(bx - ax, bz - az), math.hypot(cx - bx, cz - bz)
    a = math.atan2(bz - az, bx - ax)
    x, z = (ax + cx) / 2, (az + cz) / 2
    if min(w, l) < 2.5 or abs(x) > HALF or abs(z) > HALF:
        return
    k = max(0.8, math.sqrt(share))
    if l < w:
        w, l, a = l, w, a + math.pi / 2
    # A byte holds 127 m, so a longer hall is made of several
    nw, nl = math.ceil(w * k / 127), math.ceil(l * k / 127)
    for i in range(nw):
        for j in range(nl):
            u, v = ((i + 0.5) / nw - 0.5) * w * k, ((j + 0.5) / nl - 0.5) * l * k
            at = word(x + u * math.cos(a) - v * math.sin(a)), word(z + u * math.sin(a) + v * math.cos(a))
            out.append((*at, min(255, round(w * k / nw * 2)), min(255, round(l * k / nl * 2)), round((a % math.pi) / math.pi * 256) % 256, max(1, min(60, int(storeys)))))


city = np.nonzero(near & (area > 18))[0]
for i in city:
    h = high[i] or measured(houses[i])
    storeys = floors[i] or max(1, round(h / 3.3)) if h else 2
    for q in shapely.get_parts(houses[i]):
        for r, share in boxes(q):
            put(r, share, storeys)
side = SPAN / m
tall = np.percentile(heights.reshape(m, BLOCK, m, BLOCK).transpose(0, 2, 1, 3).reshape(m, m, -1), 70, axis=2)
free = unmapped.copy()
for k, i in zip(*np.nonzero(unmapped)):
    if not free[k, i]:
        continue
    # Neighbours of about the same height become one row of houses
    for a, b in ((3, 2), (2, 3), (2, 2), (3, 1), (1, 3), (2, 1), (1, 2), (1, 1)):
        t = tall[k:k + a, i:i + b]
        if t.shape == (a, b) and free[k:k + a, i:i + b].all() and t.max() - t.min() < 3.5:
            break
    free[k:k + a, i:i + b] = False
    x, z = CX - SPAN / 2 + (i + b / 2) * side, CZ - SPAN / 2 + (k + a / 2) * side
    put(shapely.box(x - b * side / 2, z - a * side / 2, x + b * side / 2, z + a * side / 2), 1, max(1, round(float(t.mean()) / 3.3)))
inner = len(out)
if theatre != name:
    np.save(f"{SOURCES}/{name}/boxes.npy", np.array(out, np.int32))
    print(name, inner, "boxes, for the file of", theatre)
    sys.exit()
other = np.zeros(len(near), bool)
for second in (c for c, on in ON_MAP.items() if on == name):
    out += [tuple(int(v) for v in b) for b in np.load(f"{SOURCES}/{second}/boxes.npy")]
    b, (x, z) = shapely.bounds(houses), CITIES[second]
    other |= (b[:, 2] > x - SPAN / 2) & (b[:, 0] < x + SPAN / 2) & (b[:, 3] > z - SPAN / 2) & (b[:, 1] < z + SPAN / 2)
    inner = len(out)
rest = np.nonzero(~near & ~other & (area > 30))[0]
for i in rest[(-area[rest]).argsort()[:OUTSIDE]]:
    r = houses[i].minimum_rotated_rectangle
    if r.geom_type == "Polygon":
        put(r, area[i] / r.area, floors[i] or (round(high[i] / 3.2) if high[i] else 3 if area[i] > 900 else 2 if area[i] > 110 else 1))
cell = lambda v: int((v / 65535 * 2 * HALF) // 500)
out.sort(key=lambda b: (cell(b[0]), cell(b[1]), -b[2] * b[3] * b[5]))

CITY = 256
roofs = np.zeros((CITY, CITY))
mid = shapely.get_coordinates(shapely.centroid(houses))
at = np.floor((mid + HALF) / (2 * HALF) * CITY).astype(int)
ok = ((at >= 0) & (at < CITY)).all(axis=1)
np.add.at(roofs, (at[ok, 1], at[ok, 0]), area[ok])
roofs = np.minimum(255, roofs / (2 * HALF / CITY) ** 2 / 0.16 * 255).astype(np.uint8)

words = []
simple = shapely.simplify(lines, 3.0)
for line, sub, kind in zip(simple, subs, kinds):
    h = ROADS.get(kind, 2.4 if sub == "rail" else 0)
    if not h or line.geom_type != "LineString" or (kind == "residential" and line.length < 700):
        continue
    pts = [p for p in line.coords if abs(p[0]) < HALF and abs(p[1]) < HALF]
    if len(pts) > 1:
        words += [round(h * 10), len(pts)] + [word(v) for p in pts for v in p]
with open(f"public/towns/{name}.bin", "wb") as f:
    f.write(struct.pack("<II", len(out), len(words)))
    for b in out:
        f.write(struct.pack("<HHBBBB", *b))
    f.write(struct.pack(f"<{len(words)}H", *words))
    f.write(roofs.tobytes())
print(name, len(houses), "found,", inner, "boxes in the city and", len(out) - inner, "around it,", os.path.getsize(f"public/towns/{name}.bin") // 1024, "KB")
