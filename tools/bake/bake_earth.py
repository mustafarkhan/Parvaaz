"""Crops NASA Blue Marble Next Generation around each theatre, for the view from space.

Usage: python3 -I tools/bake/bake_earth.py <july.jpg> <january.jpg>   (world.topo.bathy.2004{07,01}.3x21600x10800.jpg)
Each picture is a plain longitude/latitude grid, 40 degrees high and as wide in kilometres as it is high.
"""
import math, os, sys
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
THEATRES = {"alpine": (46.58, 8.0), "canyon": (37.25, -112.97), "pacific": (15.15, 145.816)}
HALF = 20
os.makedirs("public/earth", exist_ok=True)
for path, season in zip(sys.argv[1:3], ("summer", "winter")):
    im = Image.open(path).convert("RGB")
    k = im.width / 360
    wide = Image.new("RGB", (im.width * 2, im.height))
    # Doubled, so a crop may run over the date line.
    wide.paste(im, (0, 0)); wide.paste(im, (im.width, 0))
    for name, (lat, lon) in THEATRES.items():
        w = HALF / math.cos(math.radians(lat))
        x, y = (lon + 180) % 360 * k, (90 - lat) * k
        x += im.width if x < w * k else 0
        out = wide.crop((round(x - w * k), round(y - HALF * k), round(x + w * k), round(y + HALF * k))).resize((2048, 2048), Image.LANCZOS)
        f = f"public/earth/{name}_{season}.jpg"
        out.save(f, quality=84, optimize=True)
        print(f, os.path.getsize(f) // 1024, "KB")
