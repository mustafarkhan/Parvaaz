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

## 3. Ground units, support aircraft and carriers — CC BY 4.0
Used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), obtained through the
[Objaverse](https://huggingface.co/datasets/allenai/objaverse) dataset. None of their pages mentions another game as the
source. Changed by `tools/bake/bake_models.mjs`: turned to a common heading, scaled, textures reduced, parts merged, dense
meshes thinned.

| File | Title | Author |
|---|---|---|
| `units/tank_t90.glb` | [T-90](https://sketchfab.com/models/9bb8af8876a6478aa92089eff058d4db) | [alexxx_xarchenko](https://sketchfab.com/alexxx_xarchenko) |
| `units/tank_m1.glb` | [M1 Abrams](https://sketchfab.com/models/2577a4eccbc74b2da6dba5bfd09b7511) | [Artem.Goyko](https://sketchfab.com/Artem.Goyko) |
| `units/reaper.glb` | [MQ-9 Reaper](https://sketchfab.com/models/eff549610fee4f20904f7b388a3a0830) | [TVHowell](https://sketchfab.com/TVHowell) |
| `units/awacs.glb` | [E3d](https://sketchfab.com/models/72e914f9064546f7a0185bc2e80185e4) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `units/sam_launcher.glb` | [BUK Missile System](https://sketchfab.com/models/7663f9fca2ce485da8c0fafcf2d40d10) | [azlan](https://sketchfab.com/azlan) |
| `units/sam_radar.glb` | [Anti-aircraft gun fire control radar vehicle](https://sketchfab.com/models/7605ca0df95544b9a0584e1f91413703) | [lizhiqiang89](https://sketchfab.com/lizhiqiang89) |
| `units/truck.glb` | [Kamaz 5330](https://sketchfab.com/models/e86a62f4b8c84e03b2c6e32c51474bc7) | [davidbroutian](https://sketchfab.com/davidbroutian) |
| `units/shorad.glb` | [BTR 80](https://sketchfab.com/models/004c8509eb1e4aad8093eba9b4707e79), repainted; the gun and missile turret is first-party | [davidbroutian](https://sketchfab.com/davidbroutian) |
| `units/lider.glb` | [Lider-class Destroyer](https://sketchfab.com/models/dc650194765848f2a9cf5def8518ec73), repainted grey | [DenisGLabrecque](https://sketchfab.com/DenisGLabrecque) |
| `units/sejong.glb` | [Sejong the Great](https://sketchfab.com/models/53fe4b88a9df4fefb5c1fe40df02666f), sea removed, repainted, hull number painted out | [snrnsrk5](https://sketchfab.com/snrnsrk5) |
| `units/carrier_us.glb` | [Gerald Ford Aircraft Carrier](https://sketchfab.com/models/324120997379466caad30917911bcd8b) | [Uxxman](https://sketchfab.com/Uxxman) |
| `units/carrier_cn.glb` | [Aircraft carrier](https://sketchfab.com/models/d82f913d5d3e47129ad5676856b7b41b) | [huangzf](https://sketchfab.com/huangzf) |

### Air defences
Turned, scaled, thinned and stored with smaller textures by `tools/bake/bake_models.mjs`. The HQ-9 launch tubes are raised to firing position.

| File | Title | Author | Licence |
|---|---|---|---|
| `units/hq9.glb` | [china hq 9 defence system](https://sketchfab.com/3d-models/china-hq-9-defence-system-cc99a75021604283b6ecc2289d8b6a4e) | [Chenzoss](https://sketchfab.com/Chenzoss) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `units/thaad.glb` | [Terminal High Altitude Area Defense (THAAD)](https://sketchfab.com/3d-models/terminal-high-altitude-area-defense-thaad-4ab96bf250e64f3c92c74feb835dd4a9) | [Chenzoss](https://sketchfab.com/Chenzoss) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `units/iron_dome.glb` | [Iron Dome Missile Defense System](https://sketchfab.com/3d-models/iron-dome-missile-defense-system-4c9aab0f3c014274b921e0a8c3638eee) | [Chenzoss](https://sketchfab.com/Chenzoss) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `units/iron_dome_truck.glb` | [Iron Dome Launcher](https://sketchfab.com/3d-models/iron-dome-launcher-2a93a9f06f5c47f78763dd2093741941) | [Chenzoss](https://sketchfab.com/Chenzoss) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `units/s400_tel.glb` | [S-400 Triumf TEL](https://sketchfab.com/3d-models/s-400-triumf-tel-russian-army-warno-mod-c7431d16f35f460f824d147924bb724c) | [rran81](https://sketchfab.com/rran81) | Sketchfab [Free Standard](https://sketchfab.com/licenses) |
| `units/s400_radar.glb` | [S-400 92N6 Radar](https://sketchfab.com/3d-models/s-400-92n6-radar-russian-army-warno-mod-5325327e833041a6a606a67a7915dded) | [rran81](https://sketchfab.com/rran81) | Sketchfab [Free Standard](https://sketchfab.com/licenses) |
| `units/hq11.glb` | [HQ-11](https://sketchfab.com/3d-models/hq-11-4ed5556d3ea64463b9a8b4483e9a6059) | [billsnavycareer](https://sketchfab.com/billsnavycareer) | see below |

**Do not share `hq11.glb`:** its page says the model comes from War Thunder, so the uploader's CC BY label does not
cover it. Replace it before any public release. The Free Standard files may be used in a game but not handed out on
their own, so keep them out of a public repository.

## 4. First-party
- All shaders,
  audio synthesis, terrain and code in this repository.

## Rebuilding
`node tools/fetch_authentic_assets.mjs` (downloads sources to `/tmp/parvaaz_raw`) then
`python3 tools/pack_authentic_glbs.py` (packs the aircraft of section 1 and writes a QA sheet). These scripts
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

## Ground textures

`public/ground/` is packed by `tools/bake/bake_ground.py` from five Poly Haven scans, all CC0:
Aerial Rocks 02, Aerial Grass Rock, Snow Field Aerial and Aerial Beach 01 (Rob Tuytel), and
Cliff Side (James Ray Cock, Jenelle van Heerden, Dario Barresi).
