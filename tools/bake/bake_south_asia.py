"""Bakes the India vs Pakistan theatres from open data. Downloads what it needs into <cache-dir>.

Usage: python3 tools/bake/bake_south_asia.py <cache-dir> [theatre ...]      (needs numpy, scipy, pillow, rasterio)
  Elevation: Terrain Tiles (Terrarium, z12) on AWS Open Data: SRTM, GMTED and others.
  Imagery:   ESA WorldCover 2021 Sentinel-2 composite, 10 m, CC BY 4.0. Contains modified Copernicus Sentinel data.
Writes public/terrain/<theatre>.{height,jpg} in the same packing as bake_terrain.py.
"""
import concurrent.futures, gzip, io, math, os, sys, urllib.request
import numpy as np
import rasterio
from PIL import Image
from rasterio.windows import from_bounds
from scipy import ndimage

SIZE_M = 64000
# Centre latitude and longitude, height of the game's water plane, and lowest ground above that plane. None keeps real sea level.
THEATRES = {
    "poonch": (33.62, 74.05, 120, 25),
    "sialkot": (32.612, 74.60, 120, 12),
    "thar": (27.45, 70.17, 120, 30),
    "sircreek": (23.52, 68.32, 120, None),
}
DEM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{}/{}.png"
S2 = "/vsicurl/https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/N{:02d}/ESA_WorldCover_10m_2021_v200_N{:02d}E{:03d}_S2RGBNIR.tif"
CACHE = sys.argv[1]


def grid(lat, lon, n):
    c = (np.arange(n) + 0.5) / n * SIZE_M - SIZE_M / 2
    return lat - c / 111132, lon + c / (111320 * math.cos(math.radians(lat)))


def elevation(name, lat, lon, n=2048):
    la, lo = grid(lat, lon, n)
    px = (lo + 180) / 360 * 4096 * 256 - 0.5
    py = (1 - np.arcsinh(np.tan(np.radians(la))) / math.pi) / 2 * 4096 * 256 - 0.5
    x0, x1, y0, y1 = int(px[0] // 256), int((px[-1] + 1) // 256), int(py[0] // 256), int((py[-1] + 1) // 256)
    folder = f"{CACHE}/{name}/dem"
    os.makedirs(folder, exist_ok=True)

    def tile(xy):
        path = f"{folder}/{xy[0]}_{xy[1]}.png"
        if not os.path.exists(path):
            data = urllib.request.urlopen(DEM.format(*xy), timeout=60).read()
            with open(path, "wb") as f:
                f.write(data)
        rgb = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
        return xy, rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768

    out = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
    with concurrent.futures.ThreadPoolExecutor(12) as pool:
        for (x, y), t in pool.map(tile, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]):
            out[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = t
    yy, xx = np.meshgrid(py - y0 * 256, px - x0 * 256, indexing="ij")
    return ndimage.map_coordinates(out, [yy, xx], order=1, mode="nearest")


def imagery(name, lat, lon, n=4096):
    """Red, green, blue and near infrared, scaled reflectance."""
    path = f"{CACHE}/{name}/s2.npy"
    if os.path.exists(path):
        return np.load(path)
    la, lo = grid(lat, lon, n)
    out = np.zeros((4, n, n), np.float32)
    for dlat in range(math.floor(la[-1]), math.floor(la[0]) + 1):
        for dlon in range(math.floor(lo[0]), math.floor(lo[-1]) + 1):
            rows = np.where(np.floor(la) == dlat)[0]
            cols = np.where(np.floor(lo) == dlon)[0]
            if not len(rows) or not len(cols):
                continue
            with rasterio.open(S2.format(dlat, dlat, dlon)) as src:
                # A half-pixel border, so the seam between two one-degree tiles closes.
                w = from_bounds(lo[cols[0]] - 1e-4, la[rows[-1]] - 1e-4, lo[cols[-1]] + 1e-4, la[rows[0]] + 1e-4, src.transform)
                a = src.read(window=w, out_shape=(4, len(rows), len(cols)), resampling=rasterio.enums.Resampling.average, boundless=False)
            out[np.ix_(range(4), rows, cols)] = a
            print(name, "imagery", dlat, dlon, a.shape, flush=True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    np.save(path, out)
    return out


def photo(band):
    """Reflectance to the look of the other theatres' photographs: haze off, gentle gamma, a little more colour."""
    rgb = np.moveaxis(band[:3], 0, -1) / 10000 - (0.014, 0.014, 0.014)
    rgb = np.clip(rgb * 2.5, 0, None)
    rgb = (rgb / (1 + 0.45 * rgb)) ** (1 / 1.4)
    grey = rgb.mean(-1, keepdims=True)
    return np.clip(255 * (grey + (rgb - grey) * 1.3), 0, 255)


def tidal_water(index):
    """Sea and creeks from the water index. Creeks come out joined up and wide enough to survive the game's smoothing."""
    # The filters below take whatever lies beyond the edge for dry land, so give them some margin.
    index = np.pad(index, 12, mode="edge")
    ring = ndimage.generate_binary_structure(2, 1)
    full = np.ones((3, 3), bool)
    # Follow each creek along its fainter stretches, as long as they touch clear water.
    # A creek's faint stretches still stand out from the mud beside them; wet mud flats do not.
    sharp = index - ndimage.gaussian_filter(np.minimum(index, 0.05), 8) > 0.05
    wet = ndimage.binary_propagation(index > 0.05, mask=(index > 0.05) | (sharp & (index > -0.07)), structure=full)
    wet = ndimage.binary_closing(wet, ring, iterations=1)
    wide = ndimage.binary_opening(wet, ring, iterations=2)
    narrow = wet & ~ndimage.binary_dilation(wide, full, iterations=2)
    # Loose puddles are only noise from the air. Creeks are long, or run out to the sea.
    label, n = ndimage.label(wet, full)
    size = ndimage.sum_labels(wet, label, np.arange(n + 1))
    keep = size[label] > 250
    wet = (wet & keep) | ndimage.binary_dilation(narrow & keep, full)
    label, n = ndimage.label(~wet)
    size = ndimage.sum_labels(~wet, label, np.arange(n + 1))
    return (wet | (size[label] < 40))[12:-12, 12:-12]


def main():
    os.makedirs("public/terrain", exist_ok=True)
    for name in sys.argv[2:] or THEATRES:
        lat, lon, water, floor = THEATRES[name]
        h = elevation(name, lat, lon)
        band = imagery(name, lat, lon)
        rgb = photo(band)
        if floor is not None:
            # No lake or sea here: shift the land so its lowest valley lies just above the water plane.
            h = h - np.percentile(h, 0.05) + water + floor
            h = np.maximum(h, water + 6)
        else:
            # The delta is too flat for elevation data to tell mud from sea, so the photograph draws the shore.
            half = band.reshape(4, 2048, 2, 2048, 2).mean((2, 4))
            unseen = half.sum(0) == 0
            wet = tidal_water((half[1] - half[3]) / np.maximum(1, half[1] + half[3])) | unseen
            sea = ndimage.distance_transform_edt(wet) * SIZE_M / 2048
            shore = ndimage.distance_transform_edt(~wet) * SIZE_M / 2048
            land = np.maximum(ndimage.gaussian_filter(np.clip(h, 0, 60), 2), 0) + 1.5 + 7 * (1 - np.exp(-shore / 400))
            # The satellite was not switched on over the open sea: paint it, and let the muddy coastal water fade into it.
            big = lambda a: ndimage.zoom(a.astype(np.float32), 2, order=1)[..., None]
            clear = ndimage.gaussian_filter(np.clip((ndimage.distance_transform_edt(~unseen) * SIZE_M / 2048) / 9000, 0, 1), 6)
            deep = np.array([24, 52, 66], np.float32)
            mix = big(np.where(wet, clear, 1.0)) * (1 - big(unseen))
            rgb = rgb * mix + deep * (1 - mix)
            h = water + np.where(wet, -np.minimum(45, 4 + sea / 32), land)
        q = np.clip(np.round(h * 10), 0, 65535).astype(np.uint16)
        raw = np.frombuffer(np.diff(q, axis=1, prepend=np.uint16(0)).astype("<u2").tobytes(), np.uint8)
        with open(f"public/terrain/{name}.height", "wb") as f:
            f.write(gzip.compress(raw[0::2].tobytes() + raw[1::2].tobytes(), 9, mtime=0))
        Image.fromarray(rgb.astype(np.uint8)).save(f"public/terrain/{name}.jpg", quality=84, optimize=True)
        print(name, "height", h.min(), np.median(h), h.max(), {e: os.path.getsize(f"public/terrain/{name}.{e}") for e in ("height", "jpg")}, flush=True)


main()
