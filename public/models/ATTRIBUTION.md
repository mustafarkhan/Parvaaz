# 3D Asset Attribution & Licensing

> [!WARNING]
> Several assets below are third-party works. Their licenses (or lack of a stated license) may restrict
> redistribution and commercial use. Verify each source's terms before making this repository public or
> shipping a commercial build.

> [!CAUTION]
> **Do not distribute `j-20.glb`, `j-35.glb` or `jf-17.glb`.** Their Sketchfab pages carry Creative Commons licences,
> but the uploaders say the models come from other games: Modern Warships (`j-20.glb`) and War Thunder (`j-35.glb`,
> `jf-17.glb`). An uploader cannot license another company's work, so these must be replaced before the game is shared.

## 1. Sketchfab PBR aircraft by `bohmerang` — CC BY-NC-SA 4.0 (non-commercial)
Created by **[bohmerang](https://sketchfab.com/bohmerang)** under
**[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)**:

| File | Aircraft | Notes |
|---|---|---|
| `f-22.glb` | F-22 Raptor | original |
| `f-35.glb` | F-35 Lightning II | original |
| `f-15.glb` | F-15 Eagle | original |
| `f-16.glb` | F-16 Fighting Falcon | original |
| `a-10.glb` | A-10 Thunderbolt II | original |
| `su-57.glb` | Su-57 Felon | original |
| `su-35.glb` | Su-35 Flanker-E | original |
| `eurofighter.glb` | Eurofighter Typhoon | repacked, textures downsampled to 1024² (obtained via `Harim-99/2024-Theta-HackaTon`) |
| `rafale.glb` | Dassault Rafale M | repacked, textures downsampled to 1024² (obtained via `ahadsts9901/threejs-with-nextjs`) |

## 2. Chengdu J-20 by `42manako` — CC BY-NC 4.0 (non-commercial)
- `j-20.glb` — [Chengdu J-20](https://sketchfab.com/3d-models/chengdu-j-20-224b80788fd84ca2aff5cd0ec824f784) by
  [42manako](https://sketchfab.com/42manako) under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).
  Changed by `tools/bake/bake_models.mjs`: scaled to real length, brightened, canopy tinted.

## 3. Tacview 3D object meshes (`Vyrtuoz/Tacview` data repository)
Repacked into glTF with crease-angle normals and PBR materials:
- `units/awacs.glb` (A-50), `units/reaper.glb` (MQ-9), `units/sam_radar.glb` (SA-10 76N6),
  `units/sam_launcher.glb` (SAM launcher), `units/shorad.glb` (ZSU-23-4), `units/tel_truck.glb` (CJ-10 TEL),
  `units/tank_m1.glb` (M1), `units/tank_t90.glb` (T-80U mesh used for T-90M / ZTZ-99A)
- **License: governed by Tacview's terms — verify before public/commercial redistribution.**

## 4. First-party
- All shaders,
  audio synthesis, terrain and code in this repository.

## Rebuilding
`node tools/fetch_authentic_assets.mjs` (downloads sources to `/tmp/parvaaz_raw`) then
`python3 tools/pack_authentic_glbs.py` (packs the aircraft and units of sections 1 to 3 and writes a QA sheet). These scripts
also rebuild older `j-20.glb`, `j-35.glb`, `j-10c.glb` and `jf-17.glb` files: run `tools/bake/bake_models.mjs` afterwards.
- Warship models (`src/combat/ShipModels.ts`), smoke and explosion effects, and `public/clouds/blue_noise_128.bin`
  (`tools/bake_blue_noise.py`).

## 5. Cloud volumes
- `public/clouds/shape.bin`, `shape_detail.bin`, `local_weather.png` and `turbulence.png` come from
  [`@takram/three-clouds`](https://github.com/takram-design-engineering/three-geospatial) (MIT).

## 6. Sketchfab models under CC BY 4.0
Used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), obtained through the
[Objaverse](https://huggingface.co/datasets/allenai/objaverse) dataset, or directly from Sketchfab for the last four. Changed by `tools/bake/bake_models.mjs`:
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
| `j-35.glb` | [J-35 Blue Shark with PL-12A](https://sketchfab.com/3d-models/j-35-blue-shark-with-pl-12a-b0bd012bc5f2433da52aa0ee8069ab64) | [Jeyhun1985](https://sketchfab.com/Jeyhun1985) |
| `jf-17.glb` | [JF-17 Thunder with LS-6](https://sketchfab.com/3d-models/jf-17-thunder-with-ls-6-10ee4421a360468ebc21c65bdb780c06) | [Jeyhun1985](https://sketchfab.com/Jeyhun1985) |
| `j-10c.glb` | [Chengdu J10 "Vigorous Dragon"](https://sketchfab.com/3d-models/chengdu-j10-vigorous-dragon-34f51c64fb0245aa8da8336e5346adcf) | [andertan](https://sketchfab.com/andertan) |
| `su-30.glb` | [Sukhoi Su-30 flanker c](https://sketchfab.com/3d-models/sukhoi-su-30-flanker-c-92ca062c90fd45ffb6ce8144dc46004a) | [andertan](https://sketchfab.com/andertan) |

`j-35.glb` and `jf-17.glb` are also thinned to fewer triangles. `j-10c.glb` has its nose changed from the J-10A to the
J-10C: pitot boom and splitter plate removed, bump intake and infrared sensor added.

## 7. Terrain (`public/terrain`)
- **Colour:** [Sentinel-2 cloudless](https://s2maps.eu) by [EOX IT Services GmbH](https://eox.at) (contains modified
  Copernicus Sentinel data 2016), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Resampled and cropped.
- **Elevation:** [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) by Mapzen/Tilezen. Sources include
  EU-DEM (produced using Copernicus data and information funded by the European Union), and SRTM, 3DEP, GMTED2010
  (courtesy of the U.S. Geological Survey) and ETOPO1 (U.S. National Oceanic and Atmospheric Administration).
  Full list: [Tilezen attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Resampled, with
  heights shifted so lakes and seas meet the game's water level.
