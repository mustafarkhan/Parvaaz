"""Draws up the war room's map: outlines, disputed lines, rivers, air bases and the fronts, as src/data/southAsia.ts.

Usage: python3 tools/bake/bake_south_asia_map.py <dir>      (needs shapely)
<dir> holds, from public-domain sources:
  Natural Earth geojson: ne_50m_admin_0_countries, ne_10m_admin_0_boundary_lines_land,
    ne_10m_admin_0_boundary_lines_disputed_areas, ne_10m_rivers_lake_centerlines
  OurAirports: airports.csv
Borders follow Natural Earth, which shows who runs a place today. They take no position on any claim.
"""
import csv, json, math, os, sys
from shapely.geometry import box, shape
from shapely.ops import linemerge, unary_union

from south_asia_theatres import THEATRES

SRC = sys.argv[1]
VIEW = box(58, 5, 98, 39)
FRONTS = {name: at[:2] for name, at in THEATRES.items()}
# Well-known air bases by OurAirports code. Everything else about them is left to the public list.
BASES = {
    "india": {"VISR": "SRINAGAR", "VILH": "LEH", "VIPK": "PATHANKOT", "VIAM": "AMBALA", "VIHX": "HALWARA", "VISA": "SIRSA", "VIJO": "JODHPUR", "VIJR": "JAISALMER", "VABJ": "BHUJ", "VAJM": "JAMNAGAR", "VIGR": "GWALIOR", "VAPO": "PUNE", "VIAG": "AGRA", "VIAW": "AWANTIPUR", "VIUX": "UDHAMPUR", "VIAX": "ADAMPUR", "VIBT": "BATHINDA", "VIDX": "HINDON", "VIPX": "PHALODI", "VIUT": "UTTARLAI", "VA1K": "NALIYA", "VOSX": "SULUR", "VOTJ": "THANJAVUR"},
    "pakistan": {"OPSD": "SKARDU", "OPMS": "MINHAS", "OPMI": "MIANWALI", "OPSR": "MUSHAF", "OPRQ": "RAFIQUI", "OPPS": "PESHAWAR", "OPRN": "NUR KHAN", "OPJA": "SHAHBAZ", "PK-0070": "BHOLARI", "OPMR": "MASROOR", "PK-0049": "KHALID", "PK-0009": "MURID", "OPSF": "FAISAL", "OPSK": "SUKKUR", "OPRS": "RISALPUR"},
}


def load(name):
    return json.load(open(f"{SRC}/{name}.geojson"))["features"]


def rings(g, tol, least=0.05):
    g = g.intersection(VIEW).simplify(tol)
    polys = [g] if g.geom_type == "Polygon" else [p for p in getattr(g, "geoms", []) if p.geom_type == "Polygon"]
    return [[round(c, 2) for xy in p.exterior.coords[:-1] for c in xy] for p in polys if p.area > least]


def paths(g, tol, digits=2):
    g = unary_union(g)
    g = linemerge(g) if g.geom_type == "MultiLineString" else g
    parts = [g] if g.geom_type == "LineString" else [p for p in getattr(g, "geoms", []) if p.geom_type == "LineString"]
    return [[round(c, digits) for xy in p.simplify(tol).coords for c in xy] for p in parts]


land = {"india": [], "pakistan": [], "others": []}
for f in load("ne_50m_admin_0_countries"):
    p, g = f["properties"], shape(f["geometry"])
    if g.intersects(VIEW):
        land[{"IND": "india", "PAK": "pakistan"}.get(p["ADM0_A3"], "others")] += rings(g, 0.04)

border, disputed = [], []
for f in load("ne_10m_admin_0_boundary_lines_land"):
    p, g = f["properties"], shape(f["geometry"])
    if {p["ADM0_LEFT"], p["ADM0_RIGHT"]} == {"India", "Pakistan"}:
        (disputed if "Line of control" in p["FEATURECLA"] else border).append(g)

rivers = [shape(f["geometry"]).intersection(VIEW) for f in load("ne_10m_rivers_lake_centerlines")
          if f["geometry"] and f["properties"]["name"] in ("Indus", "Chenab", "Jhelum", "Sutlej", "Ravi", "Beas", "Ganges", "Yamuna", "Narmada")]

local = {}
for name, (la, lo) in FRONTS.items():
    kx = 111320 * math.cos(math.radians(la))
    frame = box(lo - 32000 / kx, la - 0.288, lo + 32000 / kx, la + 0.288)
    cut = [g.intersection(frame) for g in border + disputed if g.intersects(frame)]
    local[name] = [[round(v) for x, y in zip(p[0::2], p[1::2]) for v in ((x - lo) * kx, -(y - la) * 111132)] for p in paths(cut, 0.001, 5)]

where = {r["ident"]: (round(float(r["latitude_deg"]), 2), round(float(r["longitude_deg"]), 2)) for r in csv.DictReader(open(f"{SRC}/airports.csv"))}
bases = [{"side": s, "name": n, "lat": where[i][0], "lon": where[i][1]} for s, group in BASES.items() for i, n in group.items()]

os.makedirs("src/data", exist_ok=True)
with open("src/data/southAsia.ts", "w") as f:
    f.write("import type { WarSide, WarTheaterId } from '../types/sim';\n\n")
    f.write("/**\n * Made by tools/bake/bake_south_asia_map.py from Natural Earth and OurAirports, both in the public domain.\n * Lines are longitude, latitude, longitude, latitude and so on. They show who runs a place today, not who should.\n */\n")
    dump = lambda v: json.dumps(v, separators=(",", ":"))
    f.write(f"export const LAND: Record<WarSide | 'others', number[][]> = {dump(land)};\n")
    f.write(f"export const BORDER: number[][] = {dump(paths(border, 0.02))};\n")
    f.write(f"/** The Line of Control in Kashmir, and other stretches the two countries dispute. */\nexport const DISPUTED: number[][] = {dump(paths(disputed, 0.02))};\n")
    f.write(f"export const RIVERS: number[][] = {dump(paths(rivers, 0.04))};\n")
    f.write(f"export const AIR_BASES: Array<{{ side: WarSide; name: string; lat: number; lon: number }}> = {dump(bases)};\n")
    f.write(f"/** The border on each front's own map, in metres east and south of its middle. */\nexport const FRONT_LINE: Record<WarTheaterId, number[][]> = {dump(local)};\n")
print(os.path.getsize("src/data/southAsia.ts") // 1024, "KB", {k: len(v) for k, v in land.items()}, len(border), len(disputed), {k: len(v) for k, v in local.items()}, len(bases))
