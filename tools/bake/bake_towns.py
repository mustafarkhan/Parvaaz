"""Packs OpenStreetMap buildings and roads into one small file per theatre.

Usage: python3 -I tools/bake/bake_towns.py <theatre> <roads.json> <buildings.json> [<buildings.json> ...]
The JSON comes from the Overpass API ("out tags geom"). Data (c) OpenStreetMap contributors, ODbL 1.0.

File: uint32 buildings, uint32 road words, then 8 bytes per building (x, z as uint16 over 64 km; width and length in
half metres; heading of the short side in 180/256 degrees; storeys), then roads as uint16: half width in decimetres, points, x, z, x, z ...
"""
import collections, json, math, os, struct, sys

CENTRES = {"alpine": (46.58, 8.0), "canyon": (37.25, -112.97), "pacific": (15.15, 145.816)}
HALF = 32000.0
ROADS = {"motorway": 11, "trunk": 8, "primary": 5.5, "secondary": 4.8, "tertiary": 4.2, "unclassified": 3.2, "residential": 3.2,
         "motorway_link": 5, "trunk_link": 4.5, "primary_link": 4, "service": 0, "track": 0, "rail": 2.4, "narrow_gauge": 2.0}
TALL = {"apartments": 5, "hotel": 6, "commercial": 3, "industrial": 3, "school": 3, "hospital": 5, "office": 5, "church": 5, "garage": 1, "garages": 1,
        "shed": 1, "roof": 1, "barn": 2, "farm_auxiliary": 2, "cabin": 1, "retail": 2, "warehouse": 3, "chapel": 2, "hut": 1}
SKIP = {"ruins", "ruin", "construction", "greenhouse"}

name, roads, files = sys.argv[1], sys.argv[2], sys.argv[3:]
lat0, lon0 = CENTRES[name]
KX = 111320 * math.cos(math.radians(lat0))


def metres(p):
    return ((p["lon"] - lon0) * KX, -(p["lat"] - lat0) * 111132)


def word(v):
    return max(0, min(65535, round((v + HALF) / (2 * HALF) * 65535)))


def box(pts):
    """Smallest rectangle around the outline that shares a direction with one of its walls."""
    best = None
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        d = math.hypot(bx - ax, bz - az)
        if d < 1:
            continue
        c, s = (bx - ax) / d, (bz - az) / d
        u = [x * c + z * s for x, z in pts]
        v = [-x * s + z * c for x, z in pts]
        w, l = max(u) - min(u), max(v) - min(v)
        if best is None or w * l < best[0]:
            mu, mv = (max(u) + min(u)) / 2, (max(v) + min(v)) / 2
            best = (w * l, w, l, math.atan2(s, c), mu * c - mv * s, mu * s + mv * c)
    return best


def simplify(p, tol):
    if len(p) < 3:
        return p
    (ax, az), (bx, bz) = p[0], p[-1]
    d = math.hypot(bx - ax, bz - az) or 1e-6
    far, at = max((abs((bx - ax) * (az - z) - (ax - x) * (bz - az)) / d if d > 1 else math.hypot(x - ax, z - az), i) for i, (x, z) in enumerate(p[1:-1], 1))
    return [p[0], p[-1]] if far < tol else simplify(p[:at + 1], tol)[:-1] + simplify(p[at:], tol)


seen, out = set(), []
for f in files:
    for e in json.load(open(f))["elements"]:
        t = e.get("tags", {})
        if e["id"] in seen or "geometry" not in e or t.get("building") in SKIP:
            continue
        seen.add(e["id"])
        pts = [metres(p) for p in e["geometry"]]
        b = box(pts)
        if not b:
            continue
        area = abs(sum(ax * bz - bx * az for (ax, az), (bx, bz) in zip(pts, pts[1:]))) / 2
        _, w, l, a, x, z = b
        if area < 30 or min(w, l) < 3 or abs(x) > HALF or abs(z) > HALF:
            continue
        # Outlines with wings fill their box badly: shrink it to the true area.
        k = max(0.75, math.sqrt(area / max(1, w * l)))
        if l < w:
            w, l, a = l, w, a + math.pi / 2
        kind = t.get("building", "yes")
        try:
            storeys = int(float(t["building:levels"]))
        except (KeyError, ValueError):
            storeys = TALL.get(kind, 2 if area > 70 else 1)
            if area > 900 and kind == "yes":
                storeys = 3
        out.append((word(x), word(z), min(255, round(w * k * 2)), min(255, round(l * k * 2)), round((a % math.pi) / math.pi * 256) % 256, max(1, min(15, storeys))))
# Neighbours together, so the file compresses and the game can cut it into tiles quickly.
out.sort(key=lambda b: (b[0] >> 11, b[1] >> 11))

words, kinds = [], collections.Counter()
for e in json.load(open(roads))["elements"]:
    t = e.get("tags", {})
    half = ROADS.get(t.get("highway") or t.get("railway"), 0)
    if not half or "geometry" not in e or t.get("tunnel", "no") != "no":
        continue
    line = simplify([metres(p) for p in e["geometry"]], 3.0)
    line = [p for p in line if abs(p[0]) < HALF and abs(p[1]) < HALF]
    if len(line) < 2:
        continue
    kinds[t.get("highway") or t.get("railway")] += 1
    words += [round(half * 10), len(line)]
    for x, z in line:
        words += [word(x), word(z)]

os.makedirs("public/towns", exist_ok=True)
with open(f"public/towns/{name}.bin", "wb") as f:
    f.write(struct.pack("<II", len(out), len(words)))
    for b in out:
        f.write(struct.pack("<HHBBBB", *b))
    f.write(struct.pack(f"<{len(words)}H", *words))
print(name, len(out), "buildings,", len(words), "road words,", os.path.getsize(f"public/towns/{name}.bin") // 1024, "KB", dict(kinds))
