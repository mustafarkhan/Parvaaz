"""Fetches what bake_city_plan.py draws a city from, only the parts that touch it, into $CITY_SOURCES/<theatre>/.

Usage: python3 tools/bake/city_sources.py <theatre>      (needs numpy, pyarrow, rasterio; about 200 MB and ten minutes the first time)

- Overture Maps: outlines of buildings, streets, land use, water (ODbL and others).
- Google Open Buildings 2.5D Temporal, 2023: how tall the buildings stand (CC BY 4.0).
- Meta and World Resources Institute, Global Canopy Height: where trees stand (CC BY 4.0).
- ESA WorldCover 2021 land cover: the woods of Srinagar, which the canopy map shows bare (CC BY 4.0).
"""
import concurrent.futures as cf
import json, math, os, sys, urllib.request

from south_asia_theatres import THEATRES

SOURCES = os.environ.get("CITY_SOURCES", "/tmp/city")
HALF, PLAN = 32000, 8192
# Middle of each city's plan, metres east and south of the middle of its map
CITIES = {"islamabad": (-11500, 1800), "lahore": (-23800, 5000), "delhi": (8000, 3200), "mumbai": (3800, -3600), "karachi": (-5600, -6000), "sialkot": (-6500, 12500), "jammu": (23600, -13200), "amritsar": (23800, -2200), "kashmir": (23800, -12000)}
# A second city on the map of another: bake it first, its houses go into the file of that map
ON_MAP = {"jammu": "sialkot", "amritsar": "lahore"}
LAYERS = {
    "b": ("theme=buildings/type=building", ["geometry", "num_floors", "height", "class", "subtype", "names"]),
    "r": ("theme=transportation/type=segment", ["geometry", "subtype", "class"]),
    "u": ("theme=base/type=land_use", ["geometry", "subtype", "class", "names"]),
    "w": ("theme=base/type=water", ["geometry", "subtype", "class", "names"]),
    "l": ("theme=base/type=land", ["geometry", "subtype", "class"]),
}
EDGES = ("xmin", "xmax", "ymin", "ymax")


def overture(name, box, reader):
    """box: west, south, east, north. reader: Remote and files of bake_towns_overture.py."""
    import pyarrow as pa
    import pyarrow.compute as pc
    import pyarrow.parquet as pq

    Remote, files = reader
    os.makedirs(f"{SOURCES}/idx", exist_ok=True)

    def index(theme):
        # Which part of which file covers what. Worked out once, then kept for the next city.
        p = f"{SOURCES}/idx/{theme.replace('/', '_')}.json"
        if os.path.exists(p):
            return json.load(open(p))

        def one(entry):
            md = pq.ParquetFile(pa.PythonFile(Remote(*entry), mode="r")).metadata
            col = {md.schema.column(i).path: i for i in range(md.num_columns)}
            groups = []
            for g in range(md.num_row_groups):
                s = [md.row_group(g).column(col["bbox." + k]).statistics for k in EDGES]
                groups.append([s[0].min, s[1].max, s[2].min, s[3].max])
            return [*entry, groups]

        with cf.ThreadPoolExecutor(12) as pool:
            found = list(pool.map(one, files(theme)))
        json.dump(found, open(p, "w"))
        return found

    def rows(theme, columns):
        def one(entry):
            key, size, groups = entry
            hit = [g for g, (x0, x1, y0, y1) in enumerate(groups) if x0 < box[2] and x1 > box[0] and y0 < box[3] and y1 > box[1]]
            if not hit:
                return []
            f = pq.ParquetFile(pa.PythonFile(Remote(key, size), mode="r"))
            have = [c for c in columns if c in f.schema_arrow.names]
            parts = []
            for g in hit:
                t = f.read_row_group(g, columns=["bbox"] + have)
                x0, x1, y0, y1 = (pc.struct_field(t["bbox"], k) for k in EDGES)
                t = t.filter(pc.and_(pc.and_(pc.less(x0, box[2]), pc.greater(x1, box[0])), pc.and_(pc.less(y0, box[3]), pc.greater(y1, box[1])))).select(have)
                if "names" in have:
                    t = t.set_column(t.schema.get_field_index("names"), "names", pc.struct_field(t["names"], "primary"))
                parts.append(t)
            return parts

        with cf.ThreadPoolExecutor(4) as pool:
            return pa.concat_tables([t for p in pool.map(one, index(theme)) for t in p], promote_options="permissive")

    for short, (theme, columns) in LAYERS.items():
        p = f"{SOURCES}/{name}/{short}.parquet"
        if not os.path.exists(p):
            t = rows(theme, columns)
            pq.write_table(t, p)
            print(theme, t.num_rows, flush=True)


def canopy(name, box):
    """Mean height of the trees in every 4 m of the plan."""
    import numpy as np
    import rasterio
    from rasterio.windows import from_bounds

    R, Z, N = 6378137, 9, PLAN // 2
    mx = lambda lon: math.radians(lon) * R
    my = lambda lat: R * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
    b = (mx(box[0]), my(box[1]), mx(box[2]), my(box[3]))
    side, edge = 2 * math.pi * R / 2**Z, math.pi * R
    out = np.zeros((N, N), np.uint8)
    key = lambda x, y: "".join(str(((x >> i) & 1) + 2 * ((y >> i) & 1)) for i in range(Z - 1, -1, -1))
    for tx in range(int((b[0] + edge) // side), int((b[2] + edge) // side) + 1):
        for ty in range(int((edge - b[3]) // side), int((edge - b[1]) // side) + 1):
            x0, y1 = tx * side - edge, edge - ty * side
            w = (max(b[0], x0), max(b[1], y1 - side), min(b[2], x0 + side), min(b[3], y1))
            c0, c1 = [round((v - b[0]) / (b[2] - b[0]) * N) for v in (w[0], w[2])]
            r0, r1 = [round((b[3] - v) / (b[3] - b[1]) * N) for v in (w[3], w[1])]
            if r1 <= r0 or c1 <= c0:
                continue
            with rasterio.open(f"/vsicurl/https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/{key(tx, ty)}.tif") as f:
                out[r0:r1, c0:c1] = f.read(1, window=from_bounds(*w, f.transform), out_shape=(r1 - r0, c1 - c0), resampling=rasterio.enums.Resampling.average)
    np.save(f"{SOURCES}/{name}/canopy.npy", out)
    print("canopy", round(float(out.mean()), 2), "m on average", flush=True)


def woods(name, box):
    """Trees where the land cover map has them, on top of the canopy map. Its picture of Kashmir was taken with the leaves off."""
    import numpy as np
    import rasterio
    from rasterio.windows import from_bounds

    file = "N{:02d}E{:03d}".format(*(math.floor(v / 3) * 3 for v in (box[1], box[0])))
    with rasterio.open(f"/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{file}_Map.tif") as f:
        near = rasterio.enums.Resampling.nearest
        wood = f.read(1, window=from_bounds(*box, f.transform), out_shape=(PLAN // 2, PLAN // 2), resampling=near) == 10
    # Crowns with gaps between them, in patches of 8 m
    gaps = np.random.default_rng(5).random((PLAN // 4, PLAN // 4)).repeat(2, 0).repeat(2, 1)
    tall = np.load(f"{SOURCES}/{name}/canopy.npy")
    np.save(f"{SOURCES}/{name}/canopy.npy", np.maximum(tall, np.where(wood & (gaps < 0.55), 1 + (gaps * 4).astype(np.uint8), 0)).astype(np.uint8))
    print("woods", round(float(wood.mean()), 2), flush=True)


def token(lat, lon):
    """The S2 cell of level 2 that a place lies in, by which the height maps are filed."""
    la, lo = math.radians(lat), math.radians(lon)
    p = (math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la))
    face = max(range(3), key=lambda i: abs(p[i]))
    if p[face] < 0:
        face += 3
    x, y, z = p
    u, v = [(y / x, z / x), (-x / y, z / y), (-x / z, -y / z), (z / x, y / x), (z / y, -x / y), (-y / z, -x / z)][face]
    st = lambda a: 0.5 * math.sqrt(1 + 3 * a) if a >= 0 else 1 - 0.5 * math.sqrt(1 - 3 * a)
    i, j = (min(3, int(st(a) * 4)) for a in (u, v))
    order = ([0, 1, 3, 2], [0, 3, 1, 2], [3, 2, 0, 1], [3, 0, 2, 1])
    # Position along the Hilbert curve, two bits a level
    pos, turn = 0, face & 1
    for k in (1, 0):
        ij = ((i >> k) & 1) << 1 | ((j >> k) & 1)
        at = [[0, 1, 3, 2], [0, 2, 3, 1], [3, 2, 0, 1], [3, 1, 0, 2]][turn].index(ij)
        pos = pos << 2 | at
        turn ^= [1, 0, 0, 3][at]
    cell = (face << 61) | (pos << 57) | (1 << 56)
    return f"{cell:016x}".rstrip("0")


def heights(name, box):
    """How tall the buildings stand, every 2 m of the plan."""
    import numpy as np
    import rasterio
    from rasterio.warp import Resampling, reproject, transform_bounds

    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="4")
    host = "https://storage.googleapis.com/"
    N = PLAN
    out = np.zeros((N, N), np.float32)
    onto = rasterio.transform.from_bounds(*box, N, N)
    zone = lambda lon: 32601 + int((lon + 180) // 6)
    done = 0
    for tok in sorted({token(la, lo) for la in (box[1], box[3]) for lo in (box[0], box[2])}):
        for epsg in sorted({zone(box[0]), zone(box[2])}):
            try:
                m = json.load(urllib.request.urlopen(f"{host}open-buildings-temporal-data/v1/manifests/{tok}_EPSG_{epsg}_2023_06_30.json", timeout=60))
            except urllib.error.HTTPError:
                continue
            b = transform_bounds(4326, epsg, *box)
            for t in (s for q in m["tilesets"] for s in q["sources"]):
                a, d = t["affineTransform"], t["dimensions"]
                x0, y1 = a["translateX"], a["translateY"]
                x1, y0 = x0 + a["scaleX"] * d["width"], y1 + a["scaleY"] * d["height"]
                if not (x0 < b[2] and x1 > b[0] and y0 < b[3] and y1 > b[1]):
                    continue
                with rasterio.open("/vsicurl/" + host + (m["uriPrefix"] + t["uris"][0])[5:]) as f:
                    w = rasterio.windows.from_bounds(max(x0, b[0]), max(y0, b[1]), min(x1, b[2]), min(y1, b[3]), f.transform)
                    q = np.nan_to_num(f.read(2, window=w, out_shape=(max(1, int(w.height / 4)), max(1, int(w.width / 4))), resampling=Resampling.average))
                    q[q < 0] = 0
                    part = np.zeros_like(out)
                    at = rasterio.windows.transform(w, f.transform) * rasterio.Affine.scale(w.width / q.shape[1], w.height / q.shape[0])
                    reproject(q, part, src_transform=at, src_crs=f"EPSG:{epsg}", dst_transform=onto, dst_crs="EPSG:4326", resampling=Resampling.bilinear)
                    out = np.maximum(out, part)
                    done += 1
    np.save(f"{SOURCES}/{name}/h.npy", out.astype(np.float16))
    print("heights from", done, "tiles, tallest", round(float(out.max())), "m", flush=True)


if __name__ == "__main__":
    name = sys.argv[1]
    os.makedirs(f"{SOURCES}/{name}", exist_ok=True)
    theatre = ON_MAP.get(name, name)
    la, lo = THEATRES[theatre][:2]
    KX, KZ = 111320 * math.cos(math.radians(la)), 111132
    around = lambda x, z, h: (lo + (x - h) / KX, la - (z + h) / KZ, lo + (x + h) / KX, la - (z - h) / KZ)
    s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "bake_towns_overture.py")).read()
    towns = {"__name__": "towns"}
    sys.argv[1] = theatre
    exec(s[:s.index('t = rows("theme=buildings')], towns)
    if theatre != name:  # the map is the same, and so is what was fetched for it
        for short in LAYERS:
            if not os.path.exists(f"{SOURCES}/{name}/{short}.parquet"):
                os.symlink(f"../{theatre}/{short}.parquet", f"{SOURCES}/{name}/{short}.parquet")
    overture(name, around(0, 0, HALF), (towns["Remote"], towns["files"]))
    square = around(*CITIES[name], PLAN)
    if not os.path.exists(f"{SOURCES}/{name}/canopy.npy"):
        canopy(name, square)
        if name == "kashmir":
            woods(name, square)
    if not os.path.exists(f"{SOURCES}/{name}/h.npy"):
        heights(name, square)
