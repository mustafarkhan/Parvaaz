# 3D Asset Attribution & Licensing

> [!WARNING]
> Several assets below are third-party works. Their licenses (or lack of a stated license) may restrict
> redistribution and commercial use. Verify each source's terms before making this repository public or
> shipping a commercial build.

## 1. Sketchfab PBR aircraft by `bohmerang` — CC BY-NC-SA 4.0 (non-commercial)
Created by **[bohmerang](https://sketchfab.com/bohmerang)** under
**[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)**:

| File | Aircraft | Notes |
|---|---|---|
| `f-22.glb` | F-22 Raptor | original |
| `f-35.glb` | F-35 Lightning II | original |
| `f-15.glb` | F-15 Eagle | original |
| `f-16.glb` | F-16 Fighting Falcon | original; its `cockpit_2` interior mesh is reused in `jf-17.glb`, `j-10c.glb`, `j-20.glb` |
| `a-10.glb` | A-10 Thunderbolt II | original |
| `su-57.glb` | Su-57 Felon | original |
| `su-35.glb` | Su-35 Flanker-E | original |
| `eurofighter.glb` | Eurofighter Typhoon | repacked, textures downsampled to 1024² (obtained via `Harim-99/2024-Theta-HackaTon`) |
| `rafale.glb` | Dassault Rafale M | repacked, textures downsampled to 1024² (obtained via `ahadsts9901/threejs-with-nextjs`) |
| `j-35.glb` | Shenyang J-35A (derivative) | **derivative of `f-35.glb`**: lengthened, twin-nozzle aft resculpt, PLAAF re-grade (ShareAlike applies) |

## 2. Chengdu J-20B — MSFS 2020 community model (`h0rnb1ll/mighty-dragon`)
- `j-20.glb` — repacked from the GitHub repo `h0rnb1ll/mighty-dragon` (MSFS extensions stripped, DirectX→OpenGL
  normal maps, helper/FX nodes collapsed, cockpit interior added from `f-16.glb`).
- **License: not stated in the downloaded files — verify with the author before public/commercial redistribution.**

## 3. Tacview 3D object meshes (`Vyrtuoz/Tacview` data repository)
Repacked into glTF with crease-angle normals, PBR materials and (for fighters) an added canopy + cockpit:
- `jf-17.glb` (FixedWing.JF-17), `j-10c.glb` (FixedWing.J-10, 1× PN-smoothed)
- `units/awacs.glb` (A-50), `units/reaper.glb` (MQ-9), `units/sam_radar.glb` (SA-10 76N6),
  `units/sam_launcher.glb` (SAM launcher), `units/shorad.glb` (ZSU-23-4), `units/tel_truck.glb` (CJ-10 TEL),
  `units/tank_m1.glb` (M1), `units/tank_t90.glb` (T-80U mesh used for T-90M / ZTZ-99A)
- **License: governed by Tacview's terms — verify before public/commercial redistribution.**

## 4. First-party
- Procedural PBR textures for `jf-17.glb` / `j-10c.glb` (`tools/build_multinational_glbs.py`), all shaders,
  audio synthesis, terrain and code in this repository.

## Rebuilding
`node tools/fetch_authentic_assets.mjs` (downloads sources to `/tmp/parvaaz_raw`) then
`python3 tools/pack_authentic_glbs.py` (packs every `.glb` above and writes a QA sheet).
- Warship models (`src/combat/ShipModels.ts`), smoke and explosion effects, and `public/clouds/blue_noise_128.bin`
  (`tools/bake_blue_noise.py`).

## 5. Cloud volumes
- `public/clouds/shape.bin`, `shape_detail.bin`, `local_weather.png` and `turbulence.png` come from
  [`@takram/three-clouds`](https://github.com/takram-design-engineering/three-geospatial) (MIT).
