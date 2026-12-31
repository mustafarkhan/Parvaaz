"""Names of towns and villages on the India vs Pakistan fronts, for the maps and the names of targets: src/data/warTowns.ts.

Usage: python3 tools/bake/bake_place_names.py [release]      (needs pyarrow, shapely)
Data: Overture Maps Foundation, divisions theme, from OpenStreetMap contributors (ODbL).
"""
import json, math, sys, unicodedata
import pyarrow.dataset as ds
import pyarrow.compute as pc
import pyarrow.fs as fs
import shapely

from south_asia_theatres import THEATRES

release = sys.argv[1] if len(sys.argv) > 1 else "2026-12-16.0"
GENERIC = ("CANT", "DEFENSE", "DEFENCE", "BOARD", "COLONY", "BLOCK", "SECTOR", "SOCIETY", "PHASE")
# Today's name, or the spelling used on that side of the border.
SPELLING = {"GURGAON": "GURUGRAM", "NOWSHERA": "NAUSHERA"}
# A village in Rajasthan that everyone would take for the city in Kashmir.
SKIP = {"sutlej": {"SRINAGAR"}}
# Srinagar's own point lies just off this map, though much of the city is on it: Lal Chowk.
ALSO = {"kashmir": [["SRINAGAR", 30600, -10400, 4]]}
RANK = {"megacity": 5, "city": 4, "town": 3, "village": 2, "hamlet": 1}
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2")
data = ds.dataset(f"overturemaps-us-west-2/release/{release}/theme=divisions/type=division/", filesystem=s3)
f = lambda *k: pc.field(*k)
t = data.to_table(columns=["names", "class", "population", "geometry", "country"], filter=(f("bbox", "xmin") > 66) & (f("bbox", "xmax") < 78) & (f("bbox", "ymin") > 18) & (f("bbox", "ymax") < 35.2) & (f("subtype") == "locality"))
rows = []
for r in t.to_pylist():
    common = dict(r["names"].get("common") or [])
    name = common.get("en") or r["names"]["primary"]
    name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().upper().strip()
    # A name that lost its letters was not in Latin script.
    if len(name) < 3 or len(name) > 18 or not name.replace(" ", "").replace("-", "").isalpha():
        continue
    name = SPELLING.get(name, name)
    p = shapely.from_wkb(r["geometry"])
    rows.append((RANK.get(r["class"], 0), r["population"] or 0, name, p.x, p.y))
rows.sort(reverse=True)
out = {}
for theatre, (la, lo, _) in THEATRES.items():
    kx = 111320 * math.cos(math.radians(la))
    keep = list(ALSO.get(theatre, []))
    near = [r for r in rows if max(abs((r[3] - lo) * kx), abs((la - r[4]) * 111132)) < 31000 and not any(w in r[2] for w in GENERIC) and r[2] not in SKIP.get(theatre, ())]
    # In the desert and the marshes hamlets have to do.
    least = 2 if sum(r[0] >= 2 for r in near) > 15 else 0
    for rank, people, name, x, y in near:
        e, s = (x - lo) * kx, (la - y) * 111132
        # The big places first, then whatever is far enough from them, so every corner of the map has a name.
        if rank < least or any(math.hypot(e - k[1], s - k[2]) < 5200 or k[0] == name for k in keep):
            continue
        keep.append([name, round(e / 100) * 100, round(s / 100) * 100, rank])
        if len(keep) == 40:
            break
    out[theatre] = keep
with open("src/data/warTowns.ts", "w") as g:
    g.write("import type { WarTheaterId } from '../types/sim';\n\n/**\n * Made by tools/bake/bake_place_names.py from Overture Maps and OpenStreetMap (ODbL).\n * Name, metres east and south of the middle of the front, and size: 5 a great city, 4 a city, 3 a town, 2 a village.\n */\n")
    g.write("export const WAR_TOWNS: Record<WarTheaterId, Array<[name: string, x: number, z: number, size: number]>> = {\n")
    for k, v in out.items():
        g.write(f"  {k}: {json.dumps(v, separators=(',', ':'))},\n")
    g.write("};\n")
for k, v in out.items():
    print(k, len(v), [n[0] for n in v[:14]])
