"""Packs CC0 Poly Haven ground scans into two strips for the terrain shader.

  python3 tools/bake/bake_ground.py <folder with <name>_Diffuse.jpg, _nor_gl.jpg, _Rough.jpg>

detail.jpg holds colour divided by its own average (128 = average), so it adds grain to the satellite colour
without shifting it and fades to nothing in the distance. relief.jpg holds normal x, normal y and roughness.
"""
import sys
import numpy as np
from PIL import Image

LAYERS = ['aerial_rocks_02', 'cliff_side', 'aerial_grass_rock', 'snow_field_aerial', 'aerial_beach_01', 'grass_ground', 'dry_mud_field_001']
KEEP_HUE = [0.25, 0.3, 0.45, 0.2, 0.5, 0.45, 0.4]
src = sys.argv[1]
detail, relief = [], []
for name, hue in zip(LAYERS, KEEP_HUE):
    rgb = (np.asarray(Image.open(f'{src}/{name}_Diffuse.jpg').convert('RGB'), np.float32) / 255) ** 2.2
    ratio = rgb / rgb.mean((0, 1))
    luma = rgb.mean(2, keepdims=True)
    ratio = ratio * hue + luma / luma.mean() * (1 - hue)
    # Large soft blotches would show the tiling, so take most of them out.
    small = Image.fromarray(np.uint8(np.clip(ratio * 100, 0, 255))).resize((8, 8), Image.BOX).resize((1024, 1024), Image.BICUBIC)
    ratio /= 0.35 + 0.65 * np.maximum(np.asarray(small, np.float32) / 100, 0.25)
    ratio /= ratio.mean((0, 1))
    detail.append(np.uint8(np.clip(ratio * 128, 0, 255)))
    n = np.asarray(Image.open(f'{src}/{name}_nor_gl.jpg').convert('RGB'), np.uint8).copy()
    n[..., 2] = np.asarray(Image.open(f'{src}/{name}_Rough.jpg').convert('L'))
    relief.append(n)
Image.fromarray(np.concatenate(detail)).save('public/ground/detail.jpg', quality=88)
Image.fromarray(np.concatenate(relief)).save('public/ground/relief.jpg', quality=90)
