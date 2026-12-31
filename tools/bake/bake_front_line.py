"""The border on each India vs Pakistan front, as src/data/frontLine.ts.

Usage: python3 tools/bake/bake_front_line.py [release]      (needs pyarrow, shapely)
Data: Overture Maps Foundation, divisions theme, from OpenStreetMap contributors (ODbL). It shows who runs a place today,
the Line of Control included, and takes no position on any claim.
"""
import json, math, sys
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import shapely

from south_asia_theatres import THEATRES

HALF = 32000
release = sys.argv[1] if len(sys.argv) > 1 else "2026-12-16.0"
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2")
data = ds.dataset(f"overturemaps-us-west-2/release/{release}/theme=divisions/type=division_boundary/", filesystem=s3)
f = lambda *k: pc.field(*k)
t = data.to_table(columns=["geometry"], filter=(f("subtype") == "country") & (f("bbox", "xmin") > 67.5) & (f("bbox", "xmax") < 77.5) & (f("bbox", "ymin") > 23) & (f("bbox", "ymax") < 36))
lines = [shapely.from_wkb(g) for g in t["geometry"].to_pylist()]
out = {}
for name, (la, lo, _) in THEATRES.items():
    kx, kz = 111320 * math.cos(math.radians(la)), 111132
    out[name] = []
    for g in lines:
        # Bends of less than 120 m do not show on a map of 64 km, and every unit's place is checked against this line.
        g = shapely.simplify(shapely.transform(g, lambda p: (p - (lo, la)) * (kx, -kz)), 120)
        g = shapely.intersection(g, shapely.box(-HALF, -HALF, HALF, HALF))
        g = shapely.line_merge(g) if g.geom_type == "MultiLineString" else g
        out[name] += [[round(v) for p in part.coords for v in p] for part in getattr(g, "geoms", [g]) if part.geom_type == "LineString" and part.length > 1]
with open("src/data/frontLine.ts", "w") as file:
    file.write("import type { WarTheaterId } from '../types/sim';\n\n")
    file.write("/**\n * Made by tools/bake/bake_front_line.py from Overture Maps and OpenStreetMap (ODbL): the border and the Line of Control on each\n * front's own map, in metres east and south of its middle. It shows who runs a place today, not who should.\n */\n")
    file.write(f"export const FRONT_LINE: Record<WarTheaterId, number[][]> = {json.dumps(out, separators=(',', ':'))};\n")
print({k: [len(p) // 2 for p in v] for k, v in out.items()})
