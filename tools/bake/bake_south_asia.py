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

from south_asia_theatres import THEATRES, WATER_M

SIZE_M = 64000
# Theatres so high that the picture of their snow has to be mended, and where the summer snow begins.
# The second value says whether the land is bare rock.
SNOW_LINE_M = {"kargil": (4750, True), "kashmir": (3950, False)}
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


def mend_snow(rgb, band, h, line_m, bare):
    """The yearly composite is a patchwork on high ground: square blocks of snow from one day beside bare rock from another, with
    holes between them. Takes the snow and the holes out, fills in the rock around them, and lays snow above one line."""
    refl = band[:3].astype(np.float32) / 10000
    up = lambda a: ndimage.zoom(a.astype(np.float32), 2, order=1)
    if bare:
        bad = (refl[2] > 0.17) | (refl[2] > refl[0] * 0.98) | (refl.max(0) < 0.062)
    else:
        # Forest is as dark as shade, so here only what is bright counts, and only above the trees.
        bad = (up(h) > line_m - 1300) & ((refl[2] > 0.085) | (refl[0] > 0.17))
    bad = (band.sum(0) == 0) | ndimage.binary_opening(bad, iterations=1)
    bad = ndimage.binary_dilation(bad, iterations=6)
    rock = np.zeros_like(rgb)
    left = np.ones(bad.shape, np.float32)
    # Colour from as near as there is any, without a visible edge between one reach and the next.
    for sigma in (6, 24, 96):
        w = ndimage.gaussian_filter((~bad).astype(np.float32), sigma)
        fill = np.stack([ndimage.gaussian_filter(np.where(bad, 0, rgb[..., i]), sigma) for i in range(3)], -1) / np.maximum(w, 1e-4)[..., None]
        take = left * np.clip(w * 4, 0, 1)
        rock += fill * take[..., None]
        left -= take
    rock += np.median(rgb[~bad], axis=0) * left[..., None]
    dz, dx = np.gradient(h, SIZE_M / 2048)
    # The missing grain comes from the shape of the land: gullies dark, ribs light.
    rib = up(np.clip((h - ndimage.gaussian_filter(h, 2.5)) / 14, -1, 1))
    grain = np.random.default_rng(1).normal(0, 1, bad.shape).astype(np.float32)
    grain = ndimage.gaussian_filter(grain, 1.2) * 3
    rock *= (1 + 0.16 * rib + 0.05 * grain)[..., None]
    edge = ndimage.gaussian_filter(bad.astype(np.float32), 3)[..., None]
    out = rgb * (1 - edge) + rock * edge
    # Snow stays longer on northern slopes and in hollows, and slides off the steepest faces.
    steep = np.hypot(dx, dz)
    lie = up(h + 260 * np.clip(dz, -1, 1) - 220 * np.clip(steep - 0.75, 0, 1)) - 150 * rib + 45 * grain
    snow = np.clip((lie - line_m) / 420, 0, 1)[..., None]
    snow = snow * snow * (3 - 2 * snow)
    return np.clip(out * (1 - snow) + np.array([236, 240, 246], np.float32) * snow, 0, 255)


def lakes(rgb, band):
    """Paints reservoirs and broad rivers a clear blue. In the composite they are as dark and green as woods, and the game would
    grow trees on them."""
    index = (band[1] - band[3]) / np.maximum(1, band[1] + band[3])
    wet = ndimage.binary_opening(ndimage.binary_closing(index > 0.05, iterations=2), iterations=5)
    label, n = ndimage.label(wet)
    wet &= ndimage.sum_labels(wet, label, np.arange(n + 1))[label] > 4000
    soft = ndimage.gaussian_filter(wet.astype(np.float32), 1.5)[..., None]
    light = ndimage.gaussian_filter(rgb.mean(-1), 3)[..., None]
    blue = np.array([22, 50, 66], np.float32) + np.clip(light - 45, -10, 40) * np.array([0.5, 0.6, 0.6], np.float32)
    print("lakes", round(float(wet.mean()) * 100, 2), "%", flush=True)
    return rgb * (1 - soft) + blue * soft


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
        lat, lon, floor = THEATRES[name]
        water = WATER_M
        h = elevation(name, lat, lon)
        band = imagery(name, lat, lon)
        rgb = photo(band)
        if name in SNOW_LINE_M:
            rgb = mend_snow(rgb, band, h, *SNOW_LINE_M[name])
        if floor is not None:
            rgb = lakes(rgb, band)
            # No lake or sea here: shift the land so its lowest valley lies just above the water plane.
            h = h - np.percentile(h, 0.05) + water + floor
            h = np.maximum(h, water + 6)
        else:
            # The delta is too flat for elevation data to tell mud from sea, so the photograph draws the shore.
            half = band.reshape(4, 2048, 2, 2048, 2).mean((2, 4))
            unseen = half.sum(0) == 0
            wet = tidal_water((half[1] - half[3]) / np.maximum(1, half[1] + half[3])) | unseen
            # Lakes in the hills and dark roofs are not the sea.
            wet &= ndimage.minimum_filter(h, 9) < 6
            label, _ = ndimage.label(wet)
            wet = np.isin(label, np.nonzero(np.bincount(label.ravel()) > 1500)[0]) & wet
            sea = ndimage.distance_transform_edt(wet) * SIZE_M / 2048
            shore = ndimage.distance_transform_edt(~wet) * SIZE_M / 2048
            land = np.maximum(ndimage.gaussian_filter(np.clip(h, 0, None), 2), 0) + 1.5 + 7 * (1 - np.exp(-shore / 400))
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
