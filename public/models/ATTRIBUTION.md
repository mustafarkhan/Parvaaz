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

## 6. Sketchfab models under CC BY 4.0
Used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), obtained through the
[Objaverse](https://huggingface.co/datasets/allenai/objaverse) dataset. Changed by `tools/bake/bake_models.mjs`:
turned to a common heading, scaled to real length, landing gear and ground equipment removed, colours adjusted,
parts merged.

| File | Title | Author |
|---|---|---|
| `su-27.glb` | [Su27](https://sketchfab.com/3d-models/su27-1e4d5f1551a94e75b407bb5119fca8c2) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `su-34.glb` | [Su34](https://sketchfab.com/3d-models/su34-1c94f436be51453fa598e9eab50eb0a7) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `su-25.glb` | [SU-25](https://sketchfab.com/3d-models/su-25-9ef5e164315b4375b207b0102b0cc288) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `mig-29.glb` | [Mig29](https://sketchfab.com/3d-models/mig29-824b341826474fa483dcbc0fa3b15fb0) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `mig-31.glb` | [Mig31](https://sketchfab.com/3d-models/mig31-61911bc14a1445359e2f1847717b4bb6) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `tu-22m.glb` | [TU26](https://sketchfab.com/3d-models/tu26-52e40c8b03224f1bbba836965520a362) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `gripen.glb` | [Jas39](https://sketchfab.com/3d-models/jas39-6a6bbbdd608b4980950835d2c72e3858) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `mirage-2000.glb` | [Mirage2000](https://sketchfab.com/3d-models/mirage2000-3efefc5b6230418eb5d39a4afcb95657) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `b-2.glb` | [B2](https://sketchfab.com/3d-models/b2-a9be2ca923aa44809194613209810d06) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `units/burke.glb` | [1:1 Low poly US NAVY DDG-51 USS Arleigh Burke.](https://sketchfab.com/3d-models/11-low-poly-us-navy-ddg-51-uss-arleigh-burke-17be09c31c6047e4a5969b68c29eba03) | [Yi Tsung Lee](https://sketchfab.com/WTigerTw) |
| `weapons/*.glb` | [Missiles](https://sketchfab.com/3d-models/missiles-37899978144a45d0bd03c3538957b145) | [Civorsky](https://sketchfab.com/civorsky) |

## 7. Terrain (`public/terrain`)
- **Colour:** [Sentinel-2 cloudless](https://s2maps.eu) by [EOX IT Services GmbH](https://eox.at) (contains modified
  Copernicus Sentinel data 2016), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Resampled and cropped.
- **Elevation:** [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) by Mapzen/Tilezen. Sources include
  EU-DEM (produced using Copernicus data and information funded by the European Union), and SRTM, 3DEP, GMTED2010
  (courtesy of the U.S. Geological Survey) and ETOPO1 (U.S. National Oceanic and Atmospheric Administration).
  Full list: [Tilezen attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Resampled, with
  heights shifted so lakes and seas meet the game's water level.
