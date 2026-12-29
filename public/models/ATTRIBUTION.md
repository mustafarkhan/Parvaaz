# 3D Asset Attribution & Licensing

> [!WARNING]
> Several assets below are third-party works. Their licenses (or lack of a stated license) may restrict
> redistribution and commercial use. Verify each source's terms before making this repository public or
> shipping a commercial build.

> [!CAUTION]
> **Do not distribute `j-20.glb`, `j-35.glb`, `jf-17.glb`, `units/sovremenny.glb` or `units/ztz99a.glb`.** Their Sketchfab pages carry Creative Commons licences,
> but the uploaders say the models come from other games: Modern Warships (`j-20.glb`) and War Thunder (`j-35.glb`,
> `jf-17.glb`). An uploader cannot license another company's work, so these must be replaced before the game is shared.
> The page of `units/ztz99a.glb` says it is War Thunder's model. The page of `units/sovremenny.glb` is likewise flagged as taken from another game.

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
[Objaverse](https://huggingface.co/datasets/allenai/objaverse) dataset, or directly from Sketchfab for the later ones. Changed by `tools/bake/bake_models.mjs`:
turned to a common heading, scaled to real length, landing gear and ground equipment removed, colours adjusted,
parts merged.

| File | Title | Author |
|---|---|---|
| `su-27.glb` | [Su27](https://sketchfab.com/3d-models/su27-1e4d5f1551a94e75b407bb5119fca8c2) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `su-34.glb` | [Su34](https://sketchfab.com/3d-models/su34-1c94f436be51453fa598e9eab50eb0a7) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `su-25.glb` | [SU-25](https://sketchfab.com/3d-models/su-25-9ef5e164315b4375b207b0102b0cc288) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `mig-29.glb` | [Mig29](https://sketchfab.com/3d-models/mig29-824b341826474fa483dcbc0fa3b15fb0) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `mig-31.glb` | [Mig31](https://sketchfab.com/3d-models/mig31-61911bc14a1445359e2f1847717b4bb6) | [manilov.ap](https://sketchfab.com/manilov.ap) |
| `units/burke.glb` | [1:1 Low poly US NAVY DDG-51 USS Arleigh Burke.](https://sketchfab.com/3d-models/11-low-poly-us-navy-ddg-51-uss-arleigh-burke-17be09c31c6047e4a5969b68c29eba03) | [Yi Tsung Lee](https://sketchfab.com/WTigerTw) |
| `weapons/*.glb` | [Missiles](https://sketchfab.com/3d-models/missiles-37899978144a45d0bd03c3538957b145) | [Civorsky](https://sketchfab.com/civorsky) |
| `j-35.glb` | [J-35 Blue Shark with PL-12A](https://sketchfab.com/3d-models/j-35-blue-shark-with-pl-12a-b0bd012bc5f2433da52aa0ee8069ab64) | [Jeyhun1985](https://sketchfab.com/Jeyhun1985) |
| `jf-17.glb` | [JF-17 Thunder with LS-6](https://sketchfab.com/3d-models/jf-17-thunder-with-ls-6-10ee4421a360468ebc21c65bdb780c06) | [Jeyhun1985](https://sketchfab.com/Jeyhun1985) |
| `j-10c.glb` | [Chengdu J10 "Vigorous Dragon"](https://sketchfab.com/3d-models/chengdu-j10-vigorous-dragon-34f51c64fb0245aa8da8336e5346adcf) | [andertan](https://sketchfab.com/andertan) |
| `fa-18.glb` | [Boeing F/A-18E/F "Super Hornet"](https://sketchfab.com/3d-models/boeing-fa-18ef-super-hornet-f71e9fea01e24fea9b1b380161d21d38) | [andertan](https://sketchfab.com/andertan) |
| `tu-148.glb` | [TU-148 Long Range Interceptor](https://sketchfab.com/3d-models/tu-148-long-range-interceptor-b9e7a67cf726485da1493545fccce557) | [Tim Samedov](https://sketchfab.com/citizensnip) |
| `tu-95.glb` | [Tu-95M with RDS-37](https://sketchfab.com/3d-models/tu-95m-with-rds-37-ffac9bf027094f85a877a231941baa4f) | [Jeyhun1985](https://sketchfab.com/Jeyhun1985) |
| `units/hawaii.glb` | [USS Hawaii CSGN-01 "Strike Cruiser 2000"](https://sketchfab.com/3d-models/uss-hawaii-csgn-01-strike-cruiser-2000-606c7b3fd1b9474ab68447141f26d801) | [Pippa](https://sketchfab.com/Planetrix23) |
| `units/carrier_us.glb` | [USS John F. Kennedy CVN-79 Aircraft Carrier](https://sketchfab.com/3d-models/uss-john-f-kennedy-cvn-79-aircraft-carrier-0fdb3a3c113e4be9bce3a66794e54338) | [Muhamad Mirza Arrafi](https://sketchfab.com/MirzaArrafiERV_45) |
| `units/sovremenny.glb` | [Sovremenny-class destroyer](https://sketchfab.com/3d-models/sovremenny-class-destroyer-bff5725e43b44a7595827c50b0b5f5cd) | [42manako](https://sketchfab.com/42manako) |
| `units/borei.glb` | [Borei-Class Submarine](https://sketchfab.com/3d-models/borei-class-submarine-80a428b3d5024006b509ef1bcf013bd4) | [Anonuser383583934](https://sketchfab.com/TnTmachine2011) |
| `units/columbia.glb` | [Columbia-class Submarine (SSBN-826)](https://sketchfab.com/3d-models/columbia-class-submarine-ssbn-826-c20eba8d112a4260b076036012fda80a) | [Anonuser383583934](https://sketchfab.com/TnTmachine2011) |
| `units/washington.glb` | [SSBN 598 George Washington](https://sketchfab.com/3d-models/ssbn-598-george-washington-ea9853857fbe4ccfb2d5c0786ae51130) | [Jeyhun1985](https://sketchfab.com/Jeyhun1985) |
| `units/hq19.glb` | [hq 19 air defence system](https://sketchfab.com/3d-models/hq-19-air-defence-system-a1e765bed9814e7cafda462e9dfd8c68) | [Chenzoss](https://sketchfab.com/Chenzoss) |
| `units/arrow3.glb` | [Israels Arrow-3 Missile Defense System](https://sketchfab.com/3d-models/israels-arrow-3-missile-defense-system-8da85bde4ad34980befc9f8dbd148b08) | [Chenzoss](https://sketchfab.com/Chenzoss) |
| `j-15.glb` | [PLA Navy Shenyang J-15](https://sketchfab.com/3d-models/pla-navy-shenyang-j-15-f2bf5c1e2e654ee6819b696b6095a552) | [42manako](https://sketchfab.com/42manako) |
| `mirage-2000.glb` | [Mirage 2000-5F with SAMP type 25](https://sketchfab.com/3d-models/mirage-2000-5f-with-samp-type-25-02586a14267a4ddb9bf3e16cb5a7239c) | [Jeyhun1985](https://sketchfab.com/Jeyhun1985) |
| `mirage-4.glb` | [Mirage IV](https://sketchfab.com/3d-models/mirage-iv-a7cc1b4d6be342268d622ba8d9a1116f) | [helijah](https://sketchfab.com/helijah) |
| `b-1b.glb` | [Rockwell B-1B Lancer](https://sketchfab.com/3d-models/rockwell-b-1b-lancer-d32a5cbbd16f4521bdd37e8b4b1c79bc) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `gripen.glb` | [JAS39  Gripen](https://sketchfab.com/3d-models/jas39-gripen-a2b70c2f92af45d18d95f02b60621dbf) | [helijah](https://sketchfab.com/helijah) |
| `units/e3a.glb` | [Boeing E-3A Sentry AWACS](https://sketchfab.com/3d-models/boeing-e-3a-sentry-awacs-ea83f2a9677d42dab9b3f53eddd3562e) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/e767.glb` | [Boeing E-767 AWACS U.S Air Force](https://sketchfab.com/3d-models/boeing-e-767-awacs-us-air-force-d42fbeda1ab343239958694e69633ca2) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/e2d.glb` | [Grumman E-2D Advanced Hawkeye](https://sketchfab.com/3d-models/grumman-e-2d-advanced-hawkeye-0082cf8f15044cfd80ebd4e11b96789d) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/p3.glb` | [Lockheed P-3 Orion VP-11](https://sketchfab.com/3d-models/lockheed-p-3-orion-vp-11-66f5f500267e43cbaee979abe76b1407) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/kc135.glb` | [Boeing KC-135R Stratotanker](https://sketchfab.com/3d-models/boeing-kc-135r-stratotanker-86f1e11310e546db9bf323fa1a62f069) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/a330mrtt.glb` | [Airbus A330 MRTT (Multi Role Tanker Transport)](https://sketchfab.com/3d-models/airbus-a330-mrtt-multi-role-tanker-transport-7c9813a7ba594fc8b466b5d1d65c06e4) | [Muhamad Mirza Arrafi](https://sketchfab.com/MirzaArrafiERV_45) |
| `units/c17.glb` | [Boeing C-17B Globemaster III](https://sketchfab.com/3d-models/boeing-c-17b-globemaster-iii-2f58a20aa82f404889ff8870f14ddd67) | [Muhamad Mirza Arrafi](https://sketchfab.com/MirzaArrafiERV_45) |
| `units/c141.glb` | [Lockheed C-141 Starlifter](https://sketchfab.com/3d-models/lockheed-c-141-starlifter-26e2f284ce584d65aebc1e77722af458) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/type055.glb` | [Type-055 Destroyer](https://sketchfab.com/3d-models/type-055-destroyer-f0a96b2475da407eb6ea2b430ba9ea85) | [SB-129](https://sketchfab.com/hrd4588) |
| `units/type054a.glb` | [Type-054A Class Frigate](https://sketchfab.com/3d-models/type-054a-class-frigate-948cca64a5274644a35e4600e023d61d) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/type071.glb` | [Yuzhao-class landing ship Kunlun Shan](https://sketchfab.com/3d-models/yuzhao-class-landing-ship-kunlun-shan-a8cff1cad4604e32849f7ffe453866ea) | [42manako](https://sketchfab.com/42manako) |
| `units/carrier_707.glb` | [Chinese PLAN Project.707 Aircraft Carrier](https://sketchfab.com/3d-models/chinese-plan-project707-aircraft-carrier-820264d6859141339bdb216606b7791f) | [全斗焕](https://sketchfab.com/lxyun_2) |
| `units/zumwalt.glb` | [USS Zumwalt (DDG-1000)](https://sketchfab.com/3d-models/uss-zumwalt-ddg-1000-f521d9c702284768adeeddef199389a0) | [yakudami](https://sketchfab.com/yakudami) |
| `units/hunter.glb` | [Komodo class Frigate](https://sketchfab.com/3d-models/komodo-class-frigate-8b0eb13533cb489a9eb5e359a001a52c) | [Muhamad Mirza Arrafi](https://sketchfab.com/MirzaArrafiERV_45) |
| `units/degaulle.glb` | [Charles De Gaulle Aircraft Carrier](https://sketchfab.com/3d-models/charles-de-gaulle-aircraft-carrier-4ed9674d1adf406bb1b358dd4a8c93a1) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/seawolf.glb` | [USS Seawolf (SSN-21)](https://sketchfab.com/3d-models/uss-seawolf-ssn-21-90ebfc165a6148e38cb2d7245dc2cd48) | [SB-129](https://sketchfab.com/hrd4588) |
| `units/virginia.glb` | [USS Virginia SSN-774](https://sketchfab.com/3d-models/uss-virginia-ssn-774-339f9731013e4b41b87557f261a9892f) | [KoreanNavy](https://sketchfab.com/KoreanNavy) |
| `units/leo2a4.glb` | [Leopard 2A4 Main Battle Tank](https://sketchfab.com/3d-models/leopard-2a4-main-battle-tank-99122ebcf2154a74ad6556b6f20ccb9c) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/leo2a4m.glb` | [Leopard 2A4M Main Battle Tank](https://sketchfab.com/3d-models/leopard-2a4m-main-battle-tank-80b589fc9c0b4720888b40d01d6e5153) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/leo2a6m.glb` | [Leopard 2A6M Main Battle Tank](https://sketchfab.com/3d-models/leopard-2a6m-main-battle-tank-5129ec92ef914b3ea98abcee57e40562) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/leo2rev.glb` | [Leopard 2 MBT Revolution](https://sketchfab.com/3d-models/leopard-2-mbt-revolution-45311f1c3626462784cd84ec40a82f4b) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |
| `units/ztz99a.glb` | [Chinese ZTZ-99A](https://sketchfab.com/3d-models/chinese-ztz-99a-4599114a3a8946fa9e7c3ab8386739de), taken from War Thunder: do not distribute | [42manako](https://sketchfab.com/42manako) |
| `units/tank_m1a1.glb` | [M1A1 Abrams Main Battle Tank](https://sketchfab.com/3d-models/m1a1-abrams-main-battle-tank-1529f5d842cb4f578aa8cb672524f044) | [Muhamad Mirza Arrafi](https://sketchfab.com/nazidefenseforceofficial) |

The ribs and lining inside `tu-95.glb` are removed, along with its propeller blades, which the game draws itself.

`j-35.glb` and `jf-17.glb` are also thinned to fewer triangles. `j-10c.glb` has its nose changed from the J-10A to the
J-10C: pitot boom and splitter plate removed, bump intake and infrared sensor added.

### Under the Sketchfab Standard licence
These three are not Creative Commons. The [Sketchfab Standard licence](https://sketchfab.com/licenses) allows use inside a
game, but not passing on the model files themselves. The titles name the game WARNO, so check where they come from
before any release.

| File | Title | Author |
|---|---|---|
| `su-30.glb` | [Su-30SM Air-to-Air, Russian Air Force (WARNO)](https://sketchfab.com/3d-models/su-30sm-air-to-air-russian-air-force-warno-a4add4bd6da340d19ff5f2bd34a64f45) | [rran81](https://sketchfab.com/rran81) |
| `tu-22m.glb` | [Tu-22M3 Backfire, Russian Air Force (WARNO)](https://sketchfab.com/3d-models/tu-22m3-backfire-russian-air-force-warno-64df56ecff0945a9b6419083c4ee48fb) | [rran81](https://sketchfab.com/rran81) |
| `b-2.glb` | [B-2 Spirit Bomber – USAF (WARNO mod)](https://sketchfab.com/3d-models/b-2-spirit-bomber-usaf-warno-mod-43ecd061a9384ba5ab46f8228e98e2f3) | [rran81](https://sketchfab.com/rran81) |

Ground, sea and drone units added on the `DEVELOPMENT` branch, all CC BY 4.0 through Objaverse:

| File | Title | Author |
|---|---|---|
| `units/himars.glb` | [M142 HIMARS](https://sketchfab.com/3d-models/53c53a112c674d29a2afdbddbe3cecb5) | Denys.Cherkasov |
| `units/scud.glb` | [Desert SCUD Missile Launcher](https://sketchfab.com/3d-models/fe6d547e73694367ab47f663413dd5d1) | JacobGroneman |
| `units/bmp2.glb` | [BMP-2 photogrammetry 3D scan](https://sketchfab.com/3d-models/fe516c430c3849fd995c9c8b89d587d1) | pervonharke |
| `units/humvee.glb` | [HMMWV M998 Humvee (photo scan)](https://sketchfab.com/3d-models/20eb10c39cb44cce9f2498d586d75769) | pervonharke |
| `units/boxer.glb` | [Infantry Fighting Vehicle - IFV](https://sketchfab.com/3d-models/b269c080bfef4203bc4e25b554b01709) | tomm8 |
| `units/bofors.glb` | [Mobile Anti Aircraft Gun 40mm](https://sketchfab.com/3d-models/2ca7a58415fb472399716013d4d34785) | artfletch |
| `units/phalanx.glb` | [Phalanx CIWS (Close-in Weapons System)](https://sketchfab.com/3d-models/6c038d4e66634fc4832be5b2d8697a0d) | DenisGLabrecque |
| `units/corvette.glb` | [Sumter Class Coastal Patrol Frigate](https://sketchfab.com/3d-models/da2da0b5a510491eaefb5594396591b4) | Planetrix23 |
| `units/sinpo.glb` | [Sinpo-class submarine](https://sketchfab.com/3d-models/88c903a4cc814abebf26ee8804eae199) | ArtBlender |
| `units/tb2.glb` | [Bayraktar TB2 Military Ukrainian Navi](https://sketchfab.com/3d-models/0f888399a49444ad84cc8d6b89b449e7) | idmental.id |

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

## Fonts

`public/fonts/` holds Saira Semi Condensed under the SIL Open Font Licence 1.1 (`public/fonts/OFL.txt`).
