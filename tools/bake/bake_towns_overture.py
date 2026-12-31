"""Packs buildings and roads of the India vs Pakistan theatres from Overture Maps into public/towns/<theatre>.bin.

Usage: python3 tools/bake/bake_towns_overture.py <theatre> [release]      (needs pyarrow, shapely, numpy)
Reads only the parts of the public GeoParquet files that touch the theatre. The format is described in bake_towns.py.
Data: Overture Maps Foundation, OpenStreetMap contributors (ODbL), with Google and Microsoft building outlines.
"""
import collections, http.client, concurrent.futures as cf, io, math, os, re, struct, sys, time, urllib.parse, urllib.request
import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq
import shapely

from south_asia_theatres import THEATRES

MOST = 125000  # buildings kept, largest first, so the game's frame rate holds in the densest valley
HALF = 32000.0
ROADS = {"motorway": 11, "trunk": 8, "primary": 5.5, "secondary": 4.8, "tertiary": 4.2, "unclassified": 3.2, "residential": 3.2, "standard_gauge": 2.4, "narrow_gauge": 2.0, "broad_gauge": 2.6}
HOST = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/"
name = sys.argv[1]
release = sys.argv[2] if len(sys.argv) > 2 else "2026-12-16.0"
lat0, lon0 = THEATRES[name][:2]
KX, KZ = 111320 * math.cos(math.radians(lat0)), 111132
BOX = (lon0 - HALF / KX, lat0 - HALF / KZ, lon0 + HALF / KX, lat0 + HALF / KZ)


class Remote(io.RawIOBase):
    """A file on the web, read piece by piece."""

    def __init__(self, key, size):
        self.url, self.size, self.at = HOST + key, size, 0

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.at

    def seek(self, offset, whence=0):
        self.at = offset + (0, self.at, self.size)[whence]
        return self.at

    def read(self, n=-1):
        n = self.size - self.at if n < 0 else n
        if n == 0:
            return b""
        req = urllib.request.Request(self.url, headers={"Range": f"bytes={self.at}-{self.at + n - 1}"})
        for attempt in range(4):
            try:
                data = urllib.request.urlopen(req, timeout=90).read()
                break
            except (OSError, http.client.HTTPException):
                if attempt == 3:
                    raise
                time.sleep(1 + attempt)
        self.at += len(data)
        return data


def files(theme):
    out, token = [], ""
    while True:
        url = f"{HOST}?list-type=2&prefix=release/{release}/{theme}" + (f"&continuation-token={urllib.parse.quote(token, safe='')}" if token else "")
        page = urllib.request.urlopen(url, timeout=60).read().decode()
        out += [(k, int(s)) for k, s in re.findall(r"<Key>(.*?)</Key>.*?<Size>(\d+)</Size>", page)]
        more = re.search(r"<NextContinuationToken>(.*?)<", page)
        if not more:
            return out
        token = more[1]


def rows(theme, columns):
    def one(entry):
        f = pq.ParquetFile(pa.PythonFile(Remote(*entry), mode="r"))
        md = f.metadata
        col = {md.schema.column(i).path: i for i in range(md.num_columns)}
        parts = []
        for g in range(md.num_row_groups):
            s = {k: md.row_group(g).column(col[f"bbox.{k}"]).statistics for k in ("xmin", "xmax", "ymin", "ymax")}
            if s["xmin"].min < BOX[2] and s["xmax"].max > BOX[0] and s["ymin"].min < BOX[3] and s["ymax"].max > BOX[1]:
                t = f.read_row_group(g, columns=["bbox"] + columns)
                b = t["bbox"]
                x0, x1, y0, y1 = (pc.struct_field(b, k) for k in ("xmin", "xmax", "ymin", "ymax"))
                keep = pc.and_(pc.and_(pc.less(x0, BOX[2]), pc.greater(x1, BOX[0])), pc.and_(pc.less(y0, BOX[3]), pc.greater(y1, BOX[1])))
                parts.append(t.filter(keep).select(columns))
        return parts

    with cf.ThreadPoolExecutor(10) as pool:
        return pa.concat_tables([t for parts in pool.map(one, files(theme)) for t in parts])


def word(v):
    return max(0, min(65535, round((v + HALF) / (2 * HALF) * 65535)))


def flat(geometries):
    return shapely.transform(shapely.from_wkb(geometries), lambda p: (p - (lon0, lat0)) * (KX, -KZ))


t = rows("theme=buildings/type=building", ["geometry", "num_floors", "height"])
shapes = flat(t["geometry"].to_numpy(zero_copy_only=False))
area = shapely.area(shapes)
order = (-area).argsort()[:MOST]
floors, high = t["num_floors"].to_pylist(), t["height"].to_pylist()
rects = shapely.oriented_envelope(shapes[order])
out = []
for i, r in zip(order, rects):
    if area[i] < 30 or r.geom_type != "Polygon":
        continue
    (ax, az), (bx, bz), (cx, cz) = list(r.exterior.coords)[:3]
    w, l = math.hypot(bx - ax, bz - az), math.hypot(cx - bx, cz - bz)
    a = math.atan2(bz - az, bx - ax)
    x, z = (ax + cx) / 2, (az + cz) / 2
    if min(w, l) < 3 or abs(x) > HALF or abs(z) > HALF:
        continue
    k = max(0.75, math.sqrt(area[i] / max(1, w * l)))
    if l < w:
        w, l, a = l, w, a + math.pi / 2
    storeys = floors[i] or (round(high[i] / 3.2) if high[i] else 3 if area[i] > 900 else 2 if area[i] > 110 else 1)
    out.append((word(x), word(z), min(255, round(w * k * 2)), min(255, round(l * k * 2)), round((a % math.pi) / math.pi * 256) % 256, max(1, min(15, int(storeys)))))

# Old quarters are thousands of houses too small for the list above. Around the monuments they are added as blocks, each
# holding the houses of a 45 m square, turned like the largest of them.
SIGHTS = [(float(x), float(z)) for x, z in re.findall(r"x: (-?[\d.]+), z: (-?[\d.]+)", (re.search(rf"\n  {name}: \[(.*?)\n  \]", open("src/data/monuments.ts").read(), re.S) or [""])[0])]
mid = shapely.get_coordinates(shapely.centroid(shapes))
kept = set(order.tolist())
squares = collections.defaultdict(list)
for x0, z0 in SIGHTS:
    for i in np.nonzero((mid[:, 0] - x0) ** 2 + (mid[:, 1] - z0) ** 2 < 1800**2)[0].tolist():
        if i not in kept:
            kept.add(i)
            squares[int(mid[i, 0] // 45), int(mid[i, 1] // 45)].append(i)
blocks = 0
for these in squares.values():
    m2 = min(1500, area[these].sum())
    if m2 < 40:
        continue
    big = max(these, key=lambda i: area[i])
    r = shapely.oriented_envelope(shapes[big])
    if r.geom_type != "Polygon":
        continue
    (ax, az), (bx, bz), (cx, cz) = list(r.exterior.coords)[:3]
    x, z = np.average(mid[these], axis=0, weights=area[these])
    ratio = min(1.8, max(0.55, math.hypot(bx - ax, bz - az) / max(1, math.hypot(cx - bx, cz - bz))))
    w, l, a = math.sqrt(m2 * ratio), math.sqrt(m2 / ratio), math.atan2(bz - az, bx - ax)
    if l < w:
        w, l, a = l, w, a + math.pi / 2
    storeys = floors[big] or (round(high[big] / 3.2) if high[big] else 2 + big % 3 if len(these) > 3 else 2)
    out.append((word(x), word(z), min(255, round(w * 2)), min(255, round(l * 2)), round((a % math.pi) / math.pi * 256) % 256, max(1, min(15, int(storeys)))))
    blocks += 1

# How much of each 250 m square is under roofs, all buildings counted: where the ground is city and not fields.
CITY = 256
roofs = np.zeros((CITY, CITY))
at = np.floor((mid + HALF) / (2 * HALF) * CITY).astype(int)
ok = ((at >= 0) & (at < CITY)).all(axis=1)
np.add.at(roofs, (at[ok, 1], at[ok, 0]), area[ok])
roofs = np.minimum(255, roofs / (2 * HALF / CITY) ** 2 / 0.16 * 255).astype(np.uint8)

# Neighbours together, so the file compresses and the game can cut it into tiles quickly.
out.sort(key=lambda b: (b[0] >> 11, b[1] >> 11))

t = rows("theme=transportation/type=segment", ["geometry", "subtype", "class"])
words, kinds = [], collections.Counter()
lines = shapely.simplify(flat(t["geometry"].to_numpy(zero_copy_only=False)), 3.0)
for line, subtype, kind in zip(lines, t["subtype"].to_pylist(), t["class"].to_pylist()):
    half = ROADS.get(kind, 2.4 if subtype == "rail" else 0)
    # Town lanes would triple the size of the densest map and hardly show from the air.
    if kind == "residential" and len(lines) > 60000 and line.length < 700:
        continue
    if not half or line.geom_type != "LineString":
        continue
    pts = [p for p in line.coords if abs(p[0]) < HALF and abs(p[1]) < HALF]
    if len(pts) < 2:
        continue
    kinds[kind] += 1
    words += [round(half * 10), len(pts)]
    for x, z in pts:
        words += [word(x), word(z)]

os.makedirs("public/towns", exist_ok=True)
with open(f"public/towns/{name}.bin", "wb") as f:
    f.write(struct.pack("<II", len(out), len(words)))
    for b in out:
        f.write(struct.pack("<HHBBBB", *b))
    f.write(struct.pack(f"<{len(words)}H", *words))
    if SIGHTS:
        f.write(roofs.tobytes())
print(name, len(shapes), "found,", len(out), "buildings kept with", blocks, "blocks,", len(words), "road words,", os.path.getsize(f"public/towns/{name}.bin") // 1024, "KB", dict(kinds))
