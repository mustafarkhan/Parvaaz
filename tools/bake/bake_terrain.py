"""Resamples elevation tiles (Terrarium, z12) and Sentinel-2 cloudless tiles (z13) onto each theatre's 64 km square.

Usage: python3 tools/bake/bake_terrain.py <tile-dir>   (expects <tile-dir>/<theatre>/{dem,img}/<x>_<y>.<ext>)
Heights are stored as little-endian uint16 tenths of a metre, row-delta coded, split into low and high byte planes, gzipped.
"""
import glob, gzip, math, os, re, sys
import numpy as np
from PIL import Image

SIZE_M = 64000
# centre latitude, longitude, metres added to sea-level elevation so real lakes and seas meet the game's water plane
THEATRES = {"alpine": (46.58, 8.0, -345), "canyon": (37.25, -112.97, -780), "pacific": (15.15, 145.816, 120)}


def mosaic(folder, dem):
    files = {tuple(map(int, re.findall(r"(\d+)_(\d+)", f)[0])): f for f in glob.glob(folder + "/*")}
    x0, y0 = min(x for x, _ in files), min(y for _, y in files)
    w, h = max(x for x, _ in files) - x0 + 1, max(y for _, y in files) - y0 + 1
    out = np.zeros((h * 256, w * 256, 3), np.float32)
    for (x, y), f in files.items():
        out[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = np.asarray(Image.open(f).convert("RGB"))
    if dem:
        out = (out[..., 0] * 256 + out[..., 1] + out[..., 2] / 256 - 32768)[..., None]
    return out, x0, y0


def resample(src, x0, y0, zoom, lat, lon, n):
    c = (np.arange(n) + 0.5) / n * SIZE_M - SIZE_M / 2
    lo = lon + c / (111320 * math.cos(math.radians(lat)))
    la = np.radians(lat - c / 111132)
    px = (lo + 180) / 360 * 2**zoom * 256 - x0 * 256 - 0.5
    py = (1 - np.arcsinh(np.tan(la)) / math.pi) / 2 * 2**zoom * 256 - y0 * 256 - 0.5
    ix, iy = np.floor(px).astype(int), np.floor(py).astype(int)
    fx, fy = (px - ix)[None, :, None].astype(np.float32), (py - iy)[:, None, None].astype(np.float32)
    top = src[iy][:, ix] * (1 - fx) + src[iy][:, ix + 1] * fx
    return (top * (1 - fy) + (src[iy + 1][:, ix] * (1 - fx) + src[iy + 1][:, ix + 1] * fx) * fy)


os.makedirs("public/terrain", exist_ok=True)
for name, (lat, lon, offset) in THEATRES.items():
    dem, x0, y0 = mosaic(f"{sys.argv[1]}/{name}/dem", True)
    h = resample(dem, x0, y0, 12, lat, lon, 2048)[..., 0]
    if name == "pacific":
        # Some tiles record open sea as exactly 0 m, level with the water surface. Give it depth.
        h = np.where(h <= 0.5, np.minimum(h, -40), h)
    h = h + offset
    q = np.clip(np.round(h * 10), 0, 65535).astype(np.uint16)
    d = np.diff(q, axis=1, prepend=np.uint16(0)).astype("<u2")
    raw = d.tobytes()
    b = np.frombuffer(raw, np.uint8)
    with open(f"public/terrain/{name}.height", "wb") as f:
        f.write(gzip.compress(b[0::2].tobytes() + b[1::2].tobytes(), 9, mtime=0))
    img, x0, y0 = mosaic(f"{sys.argv[1]}/{name}/img", False)
    rgb = resample(img, x0, y0, 13, lat, lon, 4096)
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(f"public/terrain/{name}.jpg", quality=86, optimize=True)
    print(name, "height", h.min(), np.median(h), h.max(), {e: os.path.getsize(f"public/terrain/{name}.{e}") for e in ("height", "jpg")})
