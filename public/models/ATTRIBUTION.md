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
- `ldmf.glb`, AVIC's LDMF concept, built from scratch by `tools/models/ldmf.mjs` after its published size and photographs of
  the scale model at Zhuhai 2026. No other model was used.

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
| `units/arrow3.glb` | [Israels Arrow-3 Missile Defense System](https://sketchfab.com/3d-models/israels-arrow-3-missile-defense-system-8da85bde4ad34980befc9f8dbd148b08) | [Chenzoss](https://sketchfab.com/Chenzoss) |
| `j-15.glb` | [PLA Navy Shenyang J-15](https://sketchfab.com/3d-models/pla-navy-shenyang-j-15-f2bf5c1e2e654ee6819b696b6095a552) | [42manako](https://sketchfab.com/42manako) |
| `mirage-2000.glb` | [Mirage 2000-5F with SAMP type 25](https://sketchfab.com/3d-models/mirage-2000-5f-with-samp-type-25-02586a14267a4ddb9bf3e16cb5a7239c) | [Jeyhun1985](https://sketchfab.com/Jeyhun1985) |
| `mirage-4.glb` | [Mirage IV](https://sketchfab.com/3d-models/mirage-iv-a7cc1b4d6be342268d622ba8d9a1116f) | [helijah](https://sketchfab.com/helijah) |
| `mirage-5.glb` | [Dassault Mirage 5](https://sketchfab.com/3d-models/dassault-mirage-5-f0773e28da464309957c942543564305) | [helijah](https://sketchfab.com/helijah) |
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

### Second upload (tanks, launchers, helicopters, drones, jets and weapons)
Resized, turned and lightened for the game. Rows with a remark must be replaced or cleared before any public release:
several models come out of other games, and three licences do not allow commercial use or changed copies.

| File | Title | Author | Licence | Remark |
|---|---|---|---|---|
| `f-16-barak.glb` | [F-16C Barak II](https://sketchfab.com/3d-models/f-16c-barak-ii-254d71878cd24eb0915c0bb04147bcba) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `f-16a.glb` | [F-16A MLU with GBU-12 Paveway II](https://sketchfab.com/3d-models/f-16a-mlu-with-gbu-12-paveway-ii-e843cee9ca974ed4ad85bcd0f94aa482) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `su-30mkm.glb` | [Su-30MKM with R-73 and R-77](https://sketchfab.com/3d-models/su-30mkm-with-r-73-and-r-77-85d5fcdaa995450bbcc2fe998f8fceb3) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `tu-160.glb` | [Tupolev TU-160](https://sketchfab.com/3d-models/tupolev-tu-160-d3af9e67f8024dcc9b23a3e91d492e40) | KOG_THORNS | CC-BY-4.0 |  |
| `units/ah64e.glb` | [AH-64E with AGM-114K Hellfire](https://sketchfab.com/3d-models/ah-64e-with-agm-114k-hellfire-735514a9dcbd4ab99a661212adeb0f02) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/altay.glb` | [Altay main battle tank (FBX)](https://sketchfab.com/3d-models/altay-main-battle-tank-fbx-84e0469f7d114099a00ff5696b883652) | Jeyhun1985 | CC-BY-4.0 |  |
| `units/chall2.glb` | [Challenger 2 CUP 2019](https://sketchfab.com/3d-models/challenger-2-cup-2019-75a2493648c84723afc33538dbd6bf3f) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/chall3.glb` | [Challenger 3 TD MBT](https://sketchfab.com/3d-models/challenger-3-td-mbt-4deed3c5fafc4b7cbecc8fd51a4c7142) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/hwasong.glb` | [Hwasong-16B Missile](https://sketchfab.com/3d-models/hwasong-16b-missile-fce7af188e2a443dba02f5bdc77b4d1a) | Chenzoss | CC-BY-4.0 |  |
| `units/iskander.glb` | [Chinese 9K720 Iskander TELAR](https://sketchfab.com/3d-models/chinese-9k720-iskander-telar-1fff10b191114e638a1a261e70480fb1) | 42manako | CC-BY-4.0 | uploader says it is not their model |
| `units/kj2000.glb` | [KJ-2000 AWACS](https://sketchfab.com/3d-models/kj-2000-awacs-b0eb176b53554f16b27994b7289ab9e2) | SB-129 | CC-BY-4.0 |  |
| `units/merkava1b.glb` | [Merkava Mk.1B](https://sketchfab.com/3d-models/merkava-mk1b-3d79a0c72aba4d619a19032d6151354a) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/merkava2d.glb` | [Merkava Mk.2D](https://sketchfab.com/3d-models/merkava-mk2d-0f354a57f4fe4902bd7f48a9f3ec793d) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/mi28n.glb` | [Mi-28N Havoc – Russian Army (WARNO mod)](https://sketchfab.com/3d-models/mi-28n-havoc-russian-army-warno-mod-ab362e565a814494b72d4ab875211e3f) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/mi28nm.glb` | [Mil Mi-28NM Havoc](https://sketchfab.com/3d-models/mil-mi-28nm-havoc-45781f565fa646d9bfddc8e6b5d3627e) | VTX | CC-BY-NC-SA-4.0 | War Thunder, non-commercial |
| `units/mi35.glb` | [Mi-35M Hind AT – Russian Army (WARNO mod)](https://sketchfab.com/3d-models/mi-35m-hind-at-russian-army-warno-mod-779496769860426e88f3bde2900865c0) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/mi35d.glb` | [Mi-35M Hind Desant – Russian Army (WARNO mod)](https://sketchfab.com/3d-models/mi-35m-hind-desant-russian-army-warno-mod-07ea47e84bed4cb8a875af624a554e81) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/mi8.glb` | [Mi-8AMTSh Transport – Russian Army (WARNO mod)](https://sketchfab.com/3d-models/mi-8amtsh-transport-russian-army-warno-mod-ec83834c3e014968b1a4ccbbd88131cb) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/mq1.glb` | [MQ-1 Predator UCAV](https://sketchfab.com/3d-models/mq-1-predator-ucav-7f70ef747e6d4c27a9555cfff0671923) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/orion.glb` | [Orion UCAV](https://sketchfab.com/3d-models/orion-ucav-ff30b27a524547d9a6f6099ec91f8928) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/shahed107.glb` | [Shahed-107](https://sketchfab.com/3d-models/shahed-107-78fd1e14eb7d473a8b86147f12f968ca) | Ph4n1omch1ik | CC-BY-4.0 |  |
| `units/shahed136.glb` | [Shahed 136](https://sketchfab.com/3d-models/shahed-136-bfc7a02b26814f51a265e57fcf2babc6) | harry | CC-BY-NC-ND-4.0 | non-commercial, no derivatives |
| `units/supercam.glb` | [Supercam UAV – Russian Army (WARNO mod)](https://sketchfab.com/3d-models/supercam-uav-russian-army-warno-mod-bb283fae4de44cf0a46f75932864b78f) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/t80bvm.glb` | [T-80BVM Main Battle Tank](https://sketchfab.com/3d-models/t-80bvm-main-battle-tank-19afe7688e5e41329ab62652bdd8d0d2) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/t90a.glb` | [T-90A MBT – Russian Army (WARNO mod)](https://sketchfab.com/3d-models/t-90a-mbt-russian-army-warno-mod-1e34c6f534c149c18e752ac4a2c50faa) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/tor.glb` | [Tor-M2 SAM – Russian Army (WARNO mod)](https://sketchfab.com/3d-models/tor-m2-sam-russian-army-warno-mod-0fc2b4788fc8478fa0f6aa5d6ff862e0) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/wingloong.glb` | [Wing Loong I UCAV](https://sketchfab.com/3d-models/wing-loong-i-ucav-66de1923f02144d9abfdb2ea9db2b159) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/z10.glb` | [Changhe Z-10W](https://sketchfab.com/3d-models/changhe-z-10w-617cb4a91dfd4eaaa59161e06691df7f) | 42manako | CC-BY-4.0 | Battlefield 3 |
| `units/zolfaghar.glb` | [Iranian Zolfaghar TELAR](https://sketchfab.com/3d-models/iranian-zolfaghar-telar-8c147470b49b44edb48623d2268843e1) | 42manako | CC-BY-4.0 | uploader says it is not their model |
| `units/ztz99a2.glb` | [ZTZ-99A2](https://sketchfab.com/3d-models/ztz-99a2-6d0a293a050347fe81c405b7c0f21e64) | 42manako | CC-BY-4.0 | uploader says it is not their model |
| `weapons/aim120.glb` | [AIM-120C AMRAAM](https://sketchfab.com/3d-models/aim-120c-amraam-838fa923340a4d108e05c99bf0146ff6) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `weapons/b28.glb` | [B28FI thermonuclear bomb](https://sketchfab.com/3d-models/b28fi-thermonuclear-bomb-58780e51d08e42cfb60bab9e40c1877d) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `weapons/fab3000.glb` | [FAB-3000 UMPK](https://sketchfab.com/3d-models/fab-3000-umpk-007e1f87d3b340f2aa30e507716e5805) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `weapons/grom.glb` | [Grom-E1 missile](https://sketchfab.com/3d-models/grom-e1-missile-e09c38bbed05442da26fde02631507a6) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `weapons/kh555.glb` | [Russian X-555 air-launched cruise missile](https://sketchfab.com/3d-models/russian-x-555-air-launched-cruise-missile-204c992ab27c4c1cad6a60b7c20b8c01) | Dmitriy Mitroshin | CC-BY-NC-4.0 | non-commercial |

### Third upload (air defences, vehicles, ships, sea drones, drones and the J-16)
Turned, scaled, thinned and stored with smaller textures by `tools/bake/bake_models.mjs`. Files with a remark must be replaced or cleared
before the game is shared; so must those under the Sketchfab Standard licence that name another game.

| File | Title | Author | Licence | Remark |
|---|---|---|---|---|
| `j-16.glb` | [Shenyang J16 "Hidden Dragon"](https://sketchfab.com/3d-models/shenyang-j16-hidden-dragon-2b950f910677457fbb52b6096f81e70b) | andertan | CC-BY-4.0 |  |
| `units/alkhalid.glb` | [Al-Khalid-I (War Thunder)](https://sketchfab.com/3d-models/al-khalid-i-war-thunder-b4c1fa65ea4843ad83e9222646d96f2c) | KojfDiscord | CC-BY-4.0 | War Thunder |
| `units/bmp3.glb` | [BMP-3M ERA](https://sketchfab.com/3d-models/bmp-3m-era-f1188395505e47bda8c0f8423e80ff0b) | 42manako | CC-BY-NC-4.0 | non-commercial |
| `units/btr3.glb` | [Azov Brigade BTR-3E](https://sketchfab.com/3d-models/azov-brigade-btr-3e-733e259cdf3d478aaacb6861cd2470b5) | 42manako | CC-BY-NC-4.0 | non-commercial |
| `units/btr70.glb` | [BTR-70 - Ukraine [Remastered]](https://sketchfab.com/3d-models/btr-70-ukraine-remastered-1a81072834df40799127923570d68d51) | unhappy_nation | CC-BY-4.0 |  |
| `units/buk_m3.glb` | [Buk-M3 SAM TELAR – Russian Army (WARNO mod)](https://sketchfab.com/3d-models/buk-m3-sam-telar-russian-army-warno-mod-c7c46493b92a4ff080edd24b5b5d2efc) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/carrier_baku.glb` | [Russian Aircraft Carrier(Project 11434.2)](https://sketchfab.com/3d-models/russian-aircraft-carrierproject-114342-0d41e29946d44a068e1d5d66c3d118df) | KoreanNavy | CC-BY-4.0 |  |
| `units/cb90.glb` | [Stridsbåt 90H](https://sketchfab.com/3d-models/stridsbat-90h-6a0f2f0d2c984e92ab8972ace9443154) | gogiart | CC-BY-4.0 |  |
| `units/fatah.glb` | [Fatah-III/HD-1C Supersonic Cruise Missile](https://sketchfab.com/3d-models/fatah-iiihd-1c-supersonic-cruise-missile-4a2070901bd14fb28b2873312e6ad243) | Chenzoss | CC-BY-4.0 |  |
| `units/fk2000.glb` | [FK-2000 (War Thunder) Sky Odyssey](https://sketchfab.com/3d-models/fk-2000-war-thunder-sky-odyssey-bb0bff1ea377409291c45e192e5085da) | KojfDiscord | CC-BY-4.0 | War Thunder |
| `units/flamingo.glb` | [Missile fp-5 flamingo 3d model](https://sketchfab.com/3d-models/missile-fp-5-flamingo-3d-model-d638fc564342416baa4480ed1900d407) | rombic991 | CC-BY-4.0 |  |
| `units/fpv.glb` | [UAV Strike Drone (War Thunder) Line Of Contact](https://sketchfab.com/3d-models/uav-strike-drone-war-thunder-line-of-contact-5856657e53474cc98d5575f2d3b3eafe) | KojfDiscord | CC-BY-4.0 | War Thunder |
| `units/geran5.glb` | [Geran5 - Drone](https://sketchfab.com/3d-models/geran5-drone-3d33b44ab2da4aa493d0e3c5ba440b13) | D3buff | SKETCHFAB Standard |  |
| `units/himars_ua.glb` | [Ukrainian M142 HIMARS](https://sketchfab.com/3d-models/ukrainian-m142-himars-95d255cd685e4cc5afc35ba5f58679d4) | 42manako | CC-BY-4.0 |  |
| `units/hq17.glb` | [Chinese HQ-17](https://sketchfab.com/3d-models/chinese-hq-17-50e0f40db03444178598e336ae675fad) | 42manako | CC-BY-4.0 | War Thunder |
| `units/humvee_ua.glb` | [Ukrainian M998 Humvee pickup](https://sketchfab.com/3d-models/ukrainian-m998-humvee-pickup-f4890c76df644017932502a0812fd32a) | 42manako | CC-BY-NC-4.0 | non-commercial |
| `units/irist.glb` | [IRIS-T SLM SAM – Bundeswehr (WARNO mod)](https://sketchfab.com/3d-models/iris-t-slm-sam-bundeswehr-warno-mod-0c304c4c15414e5db7b2a2b4179300eb) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/kilo.glb` | [Kilo Class Submarine](https://sketchfab.com/3d-models/kilo-class-submarine-b7b2b557ebfa422b961d44b546369b08) | Art Blender | CC-BY-4.0 |  |
| `units/kozak.glb` | [Ukrainian Kozak-5 (Kursk operation)](https://sketchfab.com/3d-models/ukrainian-kozak-5-kursk-operation-66e0dce99ab449d1b10bef7186fafcaa) | 42manako | CC-BY-4.0 |  |
| `units/m1128.glb` | [M1128 (War Thunder)](https://sketchfab.com/3d-models/m1128-war-thunder-7efd27b25516495ba044ee7dbdbfedcc) | KojfDiscord | CC-BY-4.0 | War Thunder |
| `units/m1a2sep.glb` | [M1A2 SEPV2 Abrams Main Battle Tank DC](https://sketchfab.com/3d-models/m1a2-sepv2-abrams-main-battle-tank-dc-bcc1741c924d4c259dbc801de9b5c1bb) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/m728.glb` | [M728 CEV (War Thunder)](https://sketchfab.com/3d-models/m728-cev-war-thunder-acfe2cfe16444c09b7e069a318fc3e65) | KojfDiscord | CC-BY-4.0 | War Thunder |
| `units/magura3.glb` | [Magura V3 USV](https://sketchfab.com/3d-models/magura-v3-usv-6bc5ecf549274d21902e812af87dfd3e) | 42manako | CC-BY-NC-4.0 | non-commercial |
| `units/magura5.glb` | [Magura V5 USV](https://sketchfab.com/3d-models/magura-v5-usv-f0058b5a8d7f4dd3b8911f2aad3adcfc) | 42manako | CC-BY-NC-4.0 | non-commercial |
| `units/maxxpro.glb` | [Ukrainian Maxxpro MRAP (winter)](https://sketchfab.com/3d-models/ukrainian-maxxpro-mrap-winter-96e1077637f545d8bed38bf3d45f1455) | 42manako | CC-BY-NC-4.0 | non-commercial |
| `units/mi8mtv.glb` | [Hv-8MTV (Heliborne)](https://sketchfab.com/3d-models/hv-8mtv-heliborne-42ec8334cd0a413c9b39f9a0d1ca2478) | KojfDiscord | CC-BY-4.0 | Heliborne |
| `units/mrap.glb` | [Military Truck](https://sketchfab.com/3d-models/military-truck-59fff20210b74783ba0a433c5d9ddcb3) | pranavranjan2212 | CC-BY-4.0 |  |
| `units/nasams.glb` | [NASAMS Launcher – Dutch Army (WARNO mod)](https://sketchfab.com/3d-models/nasams-launcher-dutch-army-warno-mod-f05692a0ec1b4176a427f8dcf78bb719) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/nasams3.glb` | [US NASAMS 3 (TEL) (War Thunder) Line of Contact](https://sketchfab.com/3d-models/us-nasams-3-tel-war-thunder-line-of-contact-3cd0c368823c420c9a2c5d7c49cdd5e6) | KojfDiscord | CC-BY-4.0 | War Thunder |
| `units/nasams_radar.glb` | [US NASAMS 3 (TADS) (War Thunder) Line of Contact](https://sketchfab.com/3d-models/us-nasams-3-tads-war-thunder-line-of-contact-79039efeee784a6fbe0492343e5c3e4b) | KojfDiscord | CC-BY-4.0 | War Thunder |
| `units/oplot.glb` | [Ukrainian BM Oplot-T (War Thunder) Tusk Force](https://sketchfab.com/3d-models/ukrainian-bm-oplot-t-war-thunder-tusk-force-5b68157188ba4ffaa77fa82cb0589609) | KojfDiscord | CC-BY-4.0 | War Thunder |
| `units/pantsir.glb` | [96K6 Pantsir-S2](https://sketchfab.com/3d-models/96k6-pantsir-s2-758055e673b543bd9ec3f504c8d60e8b) | 42manako | CC-BY-4.0 |  |
| `units/patriot.glb` | [MIM-104 Patriot Surface-To-Air Missile (SAM)](https://sketchfab.com/3d-models/mim-104-patriot-surface-to-air-missile-sam-7a64d0af78514a159877edab1ab2bccb) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/patriot_m903.glb` | [MIM-104 Patriot Launcher – US Army (WARNO mod)](https://sketchfab.com/3d-models/mim-104-patriot-launcher-us-army-warno-mod-f30ef54c005a4677a8694c34a2d3a5a1) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/patriot_man.glb` | [Patriot Launcher (MAN 8x8) with PAC-2 Missiles](https://sketchfab.com/3d-models/patriot-launcher-man-8x8-with-pac-2-missiles-c02eb6f436074d62a6d24ac8dc79f04b) | xFORTUNAx | CC-BY-4.0 |  |
| `units/plz05.glb` | [PLZ05 SHP](https://sketchfab.com/3d-models/plz05-shp-ad33b2870d0448e682c3fd8453edc7be) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/radar_truck.glb` | [Renault TRM Radar Truck](https://sketchfab.com/3d-models/renault-trm-radar-truck-1ad95e5724624a3bba7d36a686817efc) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/s500.glb` | [s500 air defence system](https://sketchfab.com/3d-models/s500-air-defence-system-cbfb9c898ebb4560ac2fdca792d6b6ee) | Chenzoss | CC-BY-4.0 |  |
| `units/seababy.glb` | [Sea Baby USV](https://sketchfab.com/3d-models/sea-baby-usv-d44b9927625f433c9260249008e7cc18) | 42manako | CC-BY-NC-4.0 | non-commercial |
| `units/seababy2.glb` | [Seababy USV drone](https://sketchfab.com/3d-models/seababy-usv-drone-45596e0d0226454ab3c8df670fb8156e) | 𝙁𝙇𝙄𝙂𝙃𝙏𝘾𝙇𝙐𝘽 | CC-BY-4.0 |  |
| `units/sky_sabre.glb` | [Sky Sabre SAM](https://sketchfab.com/3d-models/sky-sabre-sam-461cd7f020814360a2a48b4715ac792c) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/t72b3.glb` | [T-72B3 Main Battle Tank](https://sketchfab.com/3d-models/t-72b3-main-battle-tank-dfe130dfce724c30958cec51f2bd86b7) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/t84.glb` | [T-84BM with cope cage armor](https://sketchfab.com/3d-models/t-84bm-with-cope-cage-armor-a65fb99334d24373982c70dbc27c3255) | 42manako | CC-BY-NC-4.0 | non-commercial |
| `units/titan.glb` | [Titan Armored Vehicle Launcher Bridge](https://sketchfab.com/3d-models/titan-armored-vehicle-launcher-bridge-452aec166dd54f03b1183291b182a712) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/type214.glb` | [KoreaNavy -Son Won il- Class(Type214) Submarine](https://sketchfab.com/3d-models/koreanavy-son-won-il-classtype214-submarine-d89f6a3cfc2d46ae9464b6527ac1221f) | Artech | CC-BY-4.0 |  |
| `units/yisunshin.glb` | [Yi Sun-shin class destroyer](https://sketchfab.com/3d-models/yi-sun-shin-class-destroyer-63796a140a5f4280b7a2201a5f531ed2) | KoreanNavy | CC-BY-4.0 |  |
| `units/zlt11.glb` | [Chinese ZLT-11](https://sketchfab.com/3d-models/chinese-zlt-11-48bbc0e9092045c0a990ef7afdab4a49) | 42manako | CC-BY-4.0 | War Thunder |

### Fourth upload

| File | Source | Author | Licence | Remark |
|---|---|---|---|---|
| `b-52.glb` | [Boeing B-52 Stratofortress](https://sketchfab.com/3d-models/boeing-b-52-stratofortress-38b0c64bd552431394efa8625d7f5144) | bohmerang | CC-BY-4.0 |  |
| `f-14.glb` | [F-14 Tomcat Top Gun (Gear UP) Downloadable](https://sketchfab.com/3d-models/f-14-tomcat-top-gun-gear-up-downloadable-9d2d0c87539046aa8c2198fcc47cdcf8) | dwsd | CC-BY-4.0 |  |
| `h-6k.glb` | [Chinese H-6K](https://sketchfab.com/3d-models/chinese-h-6k-3a6f25b90d5e42e092379ca2f9602a67) | 42manako | CC-BY-4.0 |  |
| `kf-21.glb` | [KF-21A Boramae Fighter Jet](https://sketchfab.com/3d-models/kf-21a-boramae-fighter-jet-f4f82afcfe5a41bfab790418f9b94ba2) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `typhoon.glb` | [Eurofighter Typhoon FGR4 – RAF (WARNO mod)](https://sketchfab.com/3d-models/eurofighter-typhoon-fgr4-raf-warno-mod-4997977a4eaf4eea970a50f36f401d58) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/a50.glb` | [Beriev A50](https://sketchfab.com/3d-models/beriev-a50-e0a7e6d5dfe54ce986870103fb9916c0) | MaX3Dd | CC-BY-4.0 |  |
| `units/bavar373.glb` | [bavar-373 air defense system](https://sketchfab.com/3d-models/bavar-373-air-defense-system-a49d3fb48c354888a593b418f86db77d) | Chenzoss | CC-BY-4.0 |  |
| `units/carrier_qe.glb` | [HMS Queen Elizabeth R08 Aircraft Carrier](https://sketchfab.com/3d-models/hms-queen-elizabeth-r08-aircraft-carrier-b7394547685749ae9e1c48afe29586ab) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/carrier_vikrant.glb` | [ins vikrant aircraft carrier](https://sketchfab.com/3d-models/ins-vikrant-aircraft-carrier-7fc21f7a6d6e4fc5ade592f5f4eec0a0) | Chenzoss | CC-BY-4.0 |  |
| `units/crotale.glb` | [Crotale NG SAM – French Army (WARNO mod)](https://sketchfab.com/3d-models/crotale-ng-sam-french-army-warno-mod-c656347ad30e411bb59dd065869ad20a) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/gorshkov.glb` | [Admiral Gorshkov-class frigate](https://sketchfab.com/3d-models/admiral-gorshkov-class-frigate-ce703cd12a544ae581d53af40a61e433) | 42manako | CC-BY-4.0 |  |
| `units/griffon.glb` | [VBMR Griffon Command – French Army (WARNO mod)](https://sketchfab.com/3d-models/vbmr-griffon-command-french-army-warno-mod-200a7bd974d841c88a1cc7b5704f88db) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/hq2_truck.glb` | [Shaanxi SX2190 Missile Launcher](https://sketchfab.com/3d-models/shaanxi-sx2190-missile-launcher-a3cb343f3bf8486c8a0482df5b753c38) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/iskander_cn.glb` | [Chinese 9K720 Iskander TELAR](https://sketchfab.com/3d-models/chinese-9k720-iskander-telar-1fff10b191114e638a1a261e70480fb1) | 42manako | CC-BY-4.0 |  |
| `units/jiangwei.glb` | [Jiangwei-class frigate Luoyang](https://sketchfab.com/3d-models/jiangwei-class-frigate-luoyang-f7cc3dc91c084674863b4f9c36a7048a) | 42manako | CC-BY-4.0 |  |
| `units/leclerc.glb` | [Leclerc AZUR](https://sketchfab.com/3d-models/leclerc-azur-b6a58cbe330342adb615a11850e745d8) | Jeyhun1985 | CC-BY-4.0 |  |
| `units/mhx.glb` | [MH-X Silent Hawk](https://sketchfab.com/3d-models/mh-x-silent-hawk-a2e8172a314b4a9595a26cb77301b717) | 42manako | CC-BY-4.0 |  |
| `units/mohajer6.glb` | [Qods Mohajer-6 - Iranian Surveillance UAV drone](https://sketchfab.com/3d-models/qods-mohajer-6-iranian-surveillance-uav-drone-454fa50f1c95418ca25e54d44148bb33) | 𝙁𝙇𝙄𝙂𝙃𝙏𝘾𝙇𝙐𝘽 | CC-BY-4.0 |  |
| `units/sampt.glb` | [SAMP/T Mamba SAM – French Army (WARNO mod)](https://sketchfab.com/3d-models/sampt-mamba-sam-french-army-warno-mod-c261b0c9b9ca4a5f9e8df569f9e294a4) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/sapsan.glb` | [Sapsan Grim-2 Ukraine](https://sketchfab.com/3d-models/sapsan-grim-2-ukraine-6839433ac06b41f0beb07d3e52e0c9ab) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/satan_silo.glb` | [Strategic nuclear missile R-36M (SS-18 Satan)](https://sketchfab.com/3d-models/strategic-nuclear-missile-r-36m-ss-18-satan-de83c0d0a16144efa499b44975740d58) | Bogdan Kuznetsov | CC-BY-4.0 |  |
| `units/sh15.glb` | [SU-15_self-propelled_howitzer](https://sketchfab.com/3d-models/su-15-self-propelled-howitzer-2bef90c3d4494b9d84d96313a57e6d4d) | ahsan78600 | CC-BY-4.0 |  |
| `units/spetsnaz.glb` | [Modern Spetsnaz urban CSS ct team](https://sketchfab.com/3d-models/modern-spetsnaz-urban-css-ct-team-ff3911326bfd4ef9ad18c81c75032320) | Someone | CC-BY-4.0 | Counter-Strike: Source |
| `units/spetsnaz_b.glb` | [Modern Spetsnaz urban CSS ct team](https://sketchfab.com/3d-models/modern-spetsnaz-urban-css-ct-team-ff3911326bfd4ef9ad18c81c75032320) | Someone | CC-BY-4.0 | Counter-Strike: Source |
| `units/tiger.glb` | [Tiger HAD AA – French Army (WARNO mod)](https://sketchfab.com/3d-models/tiger-had-aa-french-army-warno-mod-3532451a867343a2973b902ae12a5e3e) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/type45.glb` | [TYPE-45 DESTROYER CLASS](https://sketchfab.com/3d-models/type-45-destroyer-class-a471949e73d04c838416fca2f7813c8e) | nazidefenseforceofficial | CC-BY-4.0 |  |
| `units/vanguard.glb` | [HMS Vanguard S28](https://sketchfab.com/3d-models/hms-vanguard-s28-806c645990fc4157a10eda10bc4e1895) | SB-129 | CC-BY-4.0 |  |
| `units/visakhapatnam.glb` | [INS Visakhapatnam](https://sketchfab.com/3d-models/ins-visakhapatnam-6f1e468e925848f98bc5104e0fd1f8ea) | TopNotch Assets | CC-BY-4.0 |  |
| `units/y20.glb` | [Xi'an Y-20](https://sketchfab.com/3d-models/xian-y-20-1df63a1d32cc4e9289c63c8b8c735d28) | 42manako | CC-BY-4.0 |  |
| `units/z10me.glb` | [Changhe Z-10](https://sketchfab.com/3d-models/changhe-z-10-519df675d6c9482f8caae4b9ed6fa90a) | 42manako | CC-BY-4.0 |  |
| `units/z8.glb` | [Changhe Z-8 gunship](https://sketchfab.com/3d-models/changhe-z-8-gunship-e4f032a020654ec6b07acc61b63b85ae) | 42manako | CC-BY-4.0 |  |
| `units/zemledeliye.glb` | [Russian Zemledeliye remote minelayer](https://sketchfab.com/3d-models/russian-zemledeliye-remote-minelayer-6be85fe9a34941f1b37cae5dd21fdb81) | 42manako | CC-BY-4.0 |  |
| `weapons/fateh110.glb` | [Missile FATEH 110](https://sketchfab.com/3d-models/missile-fateh-110-5da58f2682aa4d07bd030fc5f77652a0) | ahmagh2e | CC-BY-4.0 |  |
| `weapons/fattah.glb` | [Supersonic missile](https://sketchfab.com/3d-models/supersonic-missile-6d4775247d89404797d72c84310837c9) | Chenzoss | CC-BY-4.0 |  |
| `weapons/fp7.glb` | [FP-7 Ukrainian ballistic missile / Fire Point](https://sketchfab.com/3d-models/fp-7-ukrainian-ballistic-missile-fire-point-df2ecd133bcc4d58923d077c34b07c36) | xFORTUNAx | CC-BY-4.0 |  |
| `weapons/kheibar.glb` | [kheibar shekan](https://sketchfab.com/3d-models/kheibar-shekan-33caeda50fbd487ab84f58d052da5bb8) | Chenzoss | CC-BY-4.0 |  |
| `weapons/prsm.glb` | [PrSM Precision Strike Missile (Low Poly)](https://sketchfab.com/3d-models/prsm-precision-strike-missile-low-poly-75065b2372e04c5a8c7266730c84e5be) | xFORTUNAx | CC-BY-4.0 |  |
| `weapons/satan.glb` | [Strategic nuclear missile R-36M (SS-18 Satan)](https://sketchfab.com/3d-models/strategic-nuclear-missile-r-36m-ss-18-satan-de83c0d0a16144efa499b44975740d58) | Bogdan Kuznetsov | CC-BY-4.0 |  |

### Fifth upload

| File | Source | Author | Licence | Remark |
|---|---|---|---|---|
| `mig-21.glb` | [MIG-21 Fishbed - cold war era fighter - free](https://sketchfab.com/3d-models/mig-21-fishbed-cold-war-era-fighter-free-18927e007c3b47ed9e676f88b4adb578) | NETRUNNER_pl | CC-BY-4.0 |  |
| `units/c17_raf.glb` | [Boeing C-17 Globemaster III — ZZ173](https://sketchfab.com/3d-models/boeing-c-17-globemaster-iii-zz173-b7812b066c82482e92b8cf8bf1ac82a0) | mgg8 | CC0-1.0 |  |
| `units/fuel_truck.glb` | [Fuel Truck](https://sketchfab.com/3d-models/fuel-truck-443da3cd0f4547c980e52168bfbe7b76) | simonthedigger | CC-BY-4.0 | Oil company's name and logo painted over |
| `units/gepard.glb` | [Low poly Flakpanzer gepard](https://sketchfab.com/3d-models/low-poly-flakpanzer-gepard-43d276c929184ad6822d9b868e1dbd26) | SIpriv | CC-BY-4.0 |  |
| `units/harop.glb` | [Israeli IAI UAV Harop](https://sketchfab.com/3d-models/israeli-iai-uav-harop-de1e70c0ec6245d58fb4837c9ade2dee) | 𝙁𝙇𝙄𝙂𝙃𝙏𝘾𝙇𝙐𝘽 | CC-BY-4.0 |  |
| `units/k2.glb` | [K-2 Black Panther tank](https://sketchfab.com/3d-models/k-2-black-panther-tank-8f79997ad7e14deea07a5a60c8af5308) | pejucho | CC-BY-4.0 | Camouflage paint added |
| `units/kresta.glb` | [Kresta II-class cruiser](https://sketchfab.com/3d-models/kresta-ii-class-cruiser-31c75184266a47dd8e111115b791ce96) | SB-129 | CC-BY-4.0 |  |
| `units/m109.glb` | [M109G Paladin SPH](https://sketchfab.com/3d-models/m109g-paladin-sph-eb61e654b2ef430797152248aa2b7db5) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `units/m2.glb` | [M2 Bradley IFV](https://sketchfab.com/3d-models/m2-bradley-ifv-ab022158ab5f4fbfa55d4142db7595ab) | 42manako | CC-BY-4.0 | Model by Alec Moody |
| `units/m2a3.glb` | [M2A3 Bradley IFV – US Army (WARNO mod)](https://sketchfab.com/3d-models/m2a3-bradley-ifv-us-army-warno-mod-0d9012d6ee0545d5854e9b30ce27a544) | rran81 | SKETCHFAB Standard | WARNO mod |
| `units/perry.glb` | [USS Oliver Hazard Perry FFG-7](https://sketchfab.com/3d-models/uss-oliver-hazard-perry-ffg-7-71b9c67448164fdeb5740ad6b3e1fa69) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/seahawk.glb` | [SH-60B Seahawk Helicopter](https://sketchfab.com/3d-models/sh-60b-seahawk-helicopter-558373489bc145e292342efbe4b982ed) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/soldier.glb` | [Modern soldier in full tactical gear](https://sketchfab.com/3d-models/modern-soldier-in-full-tactical-gear-26e91ab322844a1ba7d5233d89a8dbc1) | Chenzoss | CC-BY-4.0 | Arms posed for the launcher |
| `units/soldier_b.glb` | [Modern soldier in full tactical gear](https://sketchfab.com/3d-models/modern-soldier-in-full-tactical-gear-26e91ab322844a1ba7d5233d89a8dbc1) | Chenzoss | CC-BY-4.0 | Arms posed for the launcher |
| `units/steregushchiy.glb` | [STEREGUSHCHIY CLASS CORVETTE](https://sketchfab.com/3d-models/steregushchiy-class-corvette-9f9362ac4a6944498762b135e308d2b9) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/v22.glb` | [Bell Boeing V-22 Osprey Military Helicopter](https://sketchfab.com/3d-models/bell-boeing-v-22-osprey-military-helicopter-cf00a682505f479a903e9600cce051f7) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/workshop.glb` | [Aircraft Hangar](https://sketchfab.com/3d-models/aircraft-hangar-a5b17ba2e3494873abd313f720097614) | jimbogies | CC-BY-4.0 | Outer skin only |
| `weapons/fab250.glb` | [FAB-250 M62 bomb](https://sketchfab.com/3d-models/fab-250-m62-bomb-55b7447db0604e26b20fda21c0dc232a) | Jeyhun1985 | CC-BY-4.0 | War Thunder |
| `weapons/stinger.glb` | [FIM-92 Stinger MANPADS Launcher and Missile](https://sketchfab.com/3d-models/fim-92-stinger-manpads-launcher-and-missile-f03b574e2907406399925efb401b0073) | xFORTUNAx | CC-BY-4.0 |  |
| `weapons/stinger_tube.glb` | [FIM-92 Stinger MANPADS Launcher and Missile](https://sketchfab.com/3d-models/fim-92-stinger-manpads-launcher-and-missile-f03b574e2907406399925efb401b0073) | xFORTUNAx | CC-BY-4.0 |  |

### Sixth upload

| File | Source | Author | Licence | Remark |
|---|---|---|---|---|
| `h-20.glb` | [Xian-H20](https://sketchfab.com/3d-models/xian-h20-0f33efdf96514152b2aa8ebd03a1a747) | SB-129 | CC-BY-4.0 |  |
| `tejas.glb` | [HAL Tejas — LA-5017](https://sketchfab.com/3d-models/hal-tejas-la-5017-bd69f4f4ffe34ac59f2b2b2abd0f9b2e) | mgg8 | CC0-1.0 | Wheels removed |
| `units/ammo_stack.glb` | [Ammunition Depot — Intact and Destroyed](https://sketchfab.com/3d-models/ammunition-depot-intact-and-destroyed-977c9860b6684739be3b1dbcbc5319f4) | xFORTUNAx | CC-BY-4.0 | One stack out of the depot |
| `units/ammo_store.glb` | [Ammunition Depot — Intact and Destroyed](https://sketchfab.com/3d-models/ammunition-depot-intact-and-destroyed-977c9860b6684739be3b1dbcbc5319f4) | xFORTUNAx | CC-BY-4.0 | One store out of the whole depot |
| `units/ammo_store_ruin.glb` | [Ammunition Depot — Intact and Destroyed](https://sketchfab.com/3d-models/ammunition-depot-intact-and-destroyed-977c9860b6684739be3b1dbcbc5319f4) | xFORTUNAx | CC-BY-4.0 | The same store destroyed |
| `units/container_ship.glb` | [Container Ship](https://sketchfab.com/3d-models/container-ship-4f7cf10593824061bfe2e36ffd823cde) | LavaWave | CC-BY-4.0 | Containers added in the game |
| `units/control_tower.glb` | [Air Traffic Control Tower](https://sketchfab.com/3d-models/air-traffic-control-tower-84f215391662453680e646649d42b264) | abass20 | CC-BY-4.0 |  |
| `units/grad.glb` | [БМ-21 "Град" ( BM-21 Grad )](https://sketchfab.com/3d-models/21-bm-21-grad-c90559a30e6a414d993a0d3bdf6c5ff8) | Basic Hsu | CC-BY-4.0 | Colours toned down |
| `units/guardhouse.glb` | [Ammunition Depot — Intact and Destroyed](https://sketchfab.com/3d-models/ammunition-depot-intact-and-destroyed-977c9860b6684739be3b1dbcbc5319f4) | xFORTUNAx | CC-BY-4.0 | One building out of the depot |
| `units/kizilelma.glb` | [Bayraktar Kizilelma](https://sketchfab.com/3d-models/bayraktar-kizilelma-2288d14ca2e84a519e5430c8187ddd25) | Kellot | CC-BY-4.0 | Wheels removed |
| `units/mistral.glb` | [MISTRAL CLASS LHD](https://sketchfab.com/3d-models/mistral-class-lhd-200f78ee68b44788833f097b88d5aad3) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/oil_rig.glb` | [Oil Rig - Low Poly](https://sketchfab.com/3d-models/oil-rig-low-poly-9bbb61d0e1434d9f8dba7a0ecf28a2fe) | Benkos | CC-BY-4.0 |  |
| `units/okhotnik.glb` | [Sukhoi S-70 Okhotnik](https://sketchfab.com/3d-models/sukhoi-s-70-okhotnik-e646ec35becb401faa772070b9a18280) | Muhamad Mirza Arrafi | CC-BY-4.0 |  |
| `units/radar_tower.glb` | [Radar Tower](https://sketchfab.com/3d-models/radar-tower-35805104b7e5440ba5e719005b39b4d2) | Sergey Tor | SKETCHFAB Standard | **Sketchfab Standard licence, not Creative Commons: replace before any public release** |
| `units/reactor.glb` | [Chernobyl Nuclear Power Plant Simplified](https://sketchfab.com/3d-models/chernobyl-nuclear-power-plant-simplified-dc8d54211f3b464ead6f03d6ea3b1c13) | ml64 | CC-BY-4.0 | One reactor unit out of the whole plant |
| `units/seat.glb` | [Fighter Jet Ejection Seat](https://sketchfab.com/3d-models/fighter-jet-ejection-seat-d7ba3a2437d64dfe8309f4a557db8cd7) | k.botond431 | CC-BY-4.0 |  |
| `units/shelter.glb` | [Hardened Aircraft Shelter HAS -DRAFT-](https://sketchfab.com/3d-models/hardened-aircraft-shelter-has-draft-ccc398978c0f4bb3955ada9d9a1dcf3c) | samuelbrunner | CC-BY-4.0 | Floor plate removed |
| `units/silo_field.glb` | [Missile Silo](https://sketchfab.com/3d-models/missile-silo-3d4cef0317034c109f11c10d4c60dcc0) | MikeLuxton | CC-BY-4.0 | Hatch and pad only, colours removed |
| `units/substation.glb` | [Electrical Substation [Drone Scan]](https://sketchfab.com/3d-models/electrical-substation-drone-scan-fd01521490ec4cabba4c89d113fdde23) | MrUnity | CC-BY-4.0 |  |
| `units/tanker.glb` | [Tanker Ship](https://sketchfab.com/3d-models/tanker-ship-96ebf61af42b4062ae98a6ad848e1a25) | KoreanNavy | CC-BY-4.0 |  |
| `units/tent.glb` | [Military Tent](https://sketchfab.com/3d-models/military-tent-d0d6d9a9f5ab4939932dd27bbaa5ca7d) | Khata | CC-BY-4.0 |  |
| `units/tug.glb` | [Aircraft_Tug](https://sketchfab.com/3d-models/aircraft-tug-ac1c0a974a734864a27fe84dbbcb0de8) | Chukk007 | CC-BY-4.0 |  |
| `units/type022.glb` | [Type 22 missile boat](https://sketchfab.com/3d-models/type-22-missile-boat-d90464e6ca2e4d23a7a5a9865d220945) | dannzjs | CC-BY-4.0 | Colours toned down |
| `weapons/agm158.glb` | [Agm-158 - wings extended](https://sketchfab.com/3d-models/agm-158-wings-extended-1b1f0f509249401297057ee97b511ee0) | samadsamadi | CC-BY-4.0 | Painted grey |
| `weapons/igla.glb` | [9K338 Igla-S MANPADS and 9M342 missile](https://sketchfab.com/3d-models/9k338-igla-s-manpads-and-9m342-missile-c6915db171ee4bcf8438074c3ddece91) | xFORTUNAx | CC-BY-4.0 |  |
| `weapons/igla_tube.glb` | [9K338 Igla-S MANPADS and 9M342 missile](https://sketchfab.com/3d-models/9k338-igla-s-manpads-and-9m342-missile-c6915db171ee4bcf8438074c3ddece91) | xFORTUNAx | CC-BY-4.0 |  |
| `weapons/jdam.glb` | [GBU-31 JDAM Bomb - Low Poly, Textured](https://sketchfab.com/3d-models/gbu-31-jdam-bomb-low-poly-textured-8dedf70020a540558b75e21eb78870dd) | xFORTUNAx | CC-BY-4.0 |  |
| `weapons/mop.glb` | [GBU-57 MOP Bunker Buster Bomb — Low Poly](https://sketchfab.com/3d-models/gbu-57-mop-bunker-buster-bomb-low-poly-828796e58bc244b9b4e3093c27e06668) | xFORTUNAx | CC-BY-4.0 |  |
| `units/satellite.glb` | [Space Satellite](https://sketchfab.com/3d-models/space-satellite-4e6485de34914ba4a493211f33616182) | assetfactory | SKETCHFAB Standard | **Sketchfab Standard licence, not Creative Commons: replace before any public release** |
| `weapons/brahmos.glb` | [BrahMos missile](https://sketchfab.com/3d-models/brahmos-missile-11c2fead2d564384b93527e6871211ed) | Chenzoss | CC-BY-4.0 | Garbled lettering painted over |
| `weapons/tomahawk.glb` | [Raytheon BGM-109 Tomahawk Cruise Missile](https://sketchfab.com/3d-models/raytheon-bgm-109-tomahawk-cruise-missile-39519498b28840709b054299a3ead92d) | mookiezi | CC-BY-4.0 | Launch booster removed, maker name painted over |
| `../textures/crater_a.webp`, `../textures/crater_b.webp` | [Bomb Craters Pack](https://sketchfab.com/3d-models/bomb-craters-pack-dd2790b20cc84d779c59cf031ce5351c) | Blenderust | CC-BY-4.0 | Two of its crater pictures, recoloured and cut to a soft edge |

## 7. Terrain (`public/terrain`)
- **Colour:** [Sentinel-2 cloudless](https://s2maps.eu) by [EOX IT Services GmbH](https://eox.at) (contains modified
  Copernicus Sentinel data 2016), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Resampled and cropped.
- **Elevation:** [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) by Mapzen/Tilezen. Sources include
  EU-DEM (produced using Copernicus data and information funded by the European Union), and SRTM, 3DEP, GMTED2010
  (courtesy of the U.S. Geological Survey) and ETOPO1 (U.S. National Oceanic and Atmospheric Administration).
  Full list: [Tilezen attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Resampled, with
  heights shifted so lakes and seas meet the game's water level.
- **India v Pakistan fronts** (`poonch`, `sialkot`, `thar`, `sircreek`, `kashmir`, `kargil`, `lahore`, `islamabad`, `delhi`, `mumbai`, `karachi`, `jhelum`, `sutlej`;
  listed in `tools/bake/south_asia_theatres.py`, packed by `tools/bake/bake_south_asia.py`): elevation from the same
  Terrain Tiles; colour from the [ESA WorldCover](https://esa-worldcover.org) 2021 Sentinel-2 composite, © ESA WorldCover project,
  contains modified Copernicus Sentinel data (2021), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Resampled, cropped and recoloured.
  In `kashmir` and `kargil` the snow above the snow line is redrawn, because the composite has gaps and hard edges there. Lakes and broad rivers are painted blue, because the composite shows them as dark as woods.

In the India v Pakistan war the game paints Indian roundels over the French and Russian markings of the Rafale, Mirage 2000,
Su-30 and MiG-29 (`src/aircraft/Markings.ts`). The model files themselves are unchanged.

## Map of the subcontinent (`src/data/southAsia.ts`)

Borders, coast and rivers from [Natural Earth](https://www.naturalearthdata.com), air base positions from
[OurAirports](https://ourairports.com/data/), both public domain. Packed by `tools/bake/bake_south_asia_map.py`.

Landmarks (`src/data/warPlaces.ts`) and army formations (`src/data/formations.ts`) are typed in by hand from encyclopedias and
newspapers. Positions are rounded to a tenth of a degree. What the missions attack, its plan and its guards are made up.
Sources: [Structure of the Pakistan Army](https://en.wikipedia.org/wiki/Structure_of_the_Pakistan_Army),
[I Corps (Pakistan)](https://en.wikipedia.org/wiki/I_Corps_(Pakistan)),
[ThePrint on Pakistan's corps](https://theprint.in/defence/mapping-pakistan-armys-corps-commands-their-strategic-roles-from-rawalpindi-to-loc/2628655),
[Army Rocket Force Command](https://www.wikiwand.com/en/articles/Army_Rocket_Force_Command),
[ThePrint on India's strike corps](https://theprint.in/defence/indias-strike-corps-to-be-split-into-integrated-battle-groups-govt-approves-1st-in-china-focused-17-msc/2826115),
[II Corps (India)](https://en.wikipedia.org/wiki/II_Corps_(India)), [XXI Corps (India)](https://en.wikipedia.org/wiki/XXI_Corps_(India)),
[33rd Armoured Division](https://en.wikipedia.org/wiki/33rd_Armoured_Division_(India)),
[PAF Base Sakesar](https://en.wikipedia.org/wiki/PAF_Base_Sakesar),
[the Badin raid of 1965](https://www.tribuneindia.com/news/archive/16-squadron-badin-radar-raid-653654) and
[the Amritsar radar in 1965](https://salute.co.in/saving-fish-oil-battle-of-amritsar-radar-1965/).

## Ground textures

`public/ground/` is packed by `tools/bake/bake_ground.py` from seven [Poly Haven](https://polyhaven.com) scans, all CC0:
Aerial Rocks 02, Aerial Grass Rock, Snow Field Aerial and Aerial Beach 01 (Rob Tuytel),
Grass Ground (Charlotte Baglioni), Dry Mud Field 001 (Rob Tuytel, Rico Cilliers), and
Cliff Side (James Ray Cock, Jenelle van Heerden, Dario Barresi).

## Fonts

`public/fonts/` holds Saira Semi Condensed under the SIL Open Font Licence 1.1 (`public/fonts/OFL.txt`).

## Towns, roads and railways

`public/towns/` holds building outlines, roads and railways © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Packed by `tools/bake/bake_towns.py`:
each outline is reduced to a box with a heading and a number of storeys.

The India v Pakistan fronts come from the [Overture Maps Foundation](https://overturemaps.org), release 2026-12-16.0, under the same
licence. Its buildings combine OpenStreetMap with outlines by Google and Microsoft. Packed by `tools/bake/bake_towns_overture.py`.

Islamabad with Rawalpindi, Lahore, Amritsar, Delhi, Mumbai, Karachi, Sialkot, Jammu and Srinagar have ground plans of their own, `public/towns/*.plan`, with every mapped street, building, stream and
park, packed by `tools/bake/bake_city_plan.py` (buildings and lanes on military ground are left out). Besides Overture Maps it uses:

- Heights of buildings, and blocks of houses where no outline is mapped: [Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal/), Google, 2023, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Trees: [Global Canopy Height](https://registry.opendata.aws/dataforgood-fb-forests/), Meta and World Resources Institute, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Lawns: the ESA WorldCover photo named above. Woods around Srinagar: the [ESA WorldCover](https://esa-worldcover.org) 2021 land cover map, © ESA WorldCover project, contains modified Copernicus Sentinel data (2021), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Town names in `src/data/warTowns.ts` come from the same release and are made by `tools/bake/bake_place_names.py`. The border and the Line of Control on each front, in `src/data/frontLine.ts`, are made from it
by `tools/bake/bake_front_line.py`. They show who runs a place today and take no position on any claim. Airport codes: [OurAirports](https://ourairports.com/data/), public domain.

## The Earth from space

`public/earth/` is cut by `tools/bake/bake_earth.py` from NASA's
[Blue Marble Next Generation](https://visibleearth.nasa.gov/collection/1484/blue-marble) (R. Stöckli, NASA Earth Observatory), public domain.

## Built for this game: Indian and Pakistani equipment

These files are our own work, made from nothing but code in `tools/models` (`python tools/models/build.py`, with Blender's `bpy`). No downloaded model is in them. Sizes and shapes follow published dimensions and public photographs (Wikipedia, Wikimedia Commons, Quwa, Press Information Bureau of India, ISPR).

- Launchers: `pinaka`, `akash`, `mrsam`, `brahmos_tel`, `pralay`, `prithvi`, `agni_p`, `agni_1`, `shaurya`, `spyder`, `smerch`, `hq19`, `hq16`, `a100`, `nasr`, `babur_tel`, `fatah4`, `shaheen1`, `ghaznavi`, `abdali`, `shaheen3`
- Vehicles and guns: `haider`, `arjun`, `k9`, `tunguska`, `talha`, `t72m1`, `t80ud`, `gdf`
- Ships and submarines: `nilgiri`, `milgem`, `talwar`, `jalashwa`, `kalvari`, `hangor`, `khalid`, `arihant`
- Aircraft: `heron_mq1` (Heron), `akinci_reaper` (Akinci), `erieye_awacs` (Saab 2000 Erieye), `netra_awacs` (Netra), `prachand_tiger` (Prachand), `dhruv_mi8` (Dhruv), `cobra_tiger` (AH-1F), `chinook_mi8` (CH-47)
- Radar planes and electronic warfare aircraft: `hava_soj_awacs` (Global 6000 with HAVA SOJ), `falcon20_awacs` (Falcon DA-20), `y8ew_awacs` (Y-8), `kj500_awacs` (KJ-500), `global_elint_awacs` (Global 5000)
- Drones: `shahpar2_mq1` (Shahpar-II), `shahpar3_mq1` (Shahpar-III), `ch4_mq1` (CH-4B), `yiha3_harop` (YIHA-III), `mq9b_reaper` (MQ-9B), `hermes900_mq1` (Drishti-10)
- Submarine: `aridhaman`

The second word in an aircraft's file name tells the game that it flies. `ababeel` has no published photograph from close by and shares the Shaheen-III's launcher.

## Monuments

The 66 models in `public/models/monuments/` are our own work too, made by `tools/models/monuments.py` after public photographs (Wikimedia Commons, looked at and not copied), mapped outlines and published dimensions, and simplified. Their places and directions come from the Overture Maps release named below (OpenStreetMap contributors, ODbL) and are written to `src/data/monuments.ts` by `tools/bake/bake_monuments.py`.

## Units

`src/data/units.ts` names regiments, squadrons and ships from the public lists on Wikipedia: Indian Army Armoured Corps, Pakistan Army Armoured Corps, List of Indian Air Force squadrons, List of Pakistan Air Force squadrons, and the articles on both navies. Which regiment stands on which front, and which tank a Pakistani regiment drives, is made up for the game.

What is in service, on trials or only on order follows, as of December 2026: Wikipedia (List of active Pakistan Air Force aircraft, INS Aridhaman), Quwa (Hangor class, Pakistan's electronic warfare aircraft), Defensehere (Global 6000 with HAVA SOJ), defence.in (India's request for three signals and jamming aircraft). The game writes "on order", "converting", "prototype" or "on trials" next to a type that is not in service. How far a jamming plane reaches, and where it flies, is made up for the game.

## Weapon ranges and radars

`src/data/realWeapons.ts` and `src/data/radars.ts` hold published figures, shown next to the game's own shorter ranges. Most are claims by makers or estimates, and none has been tested independently.

- Weapons: Wikipedia (PL-15, Astra, AIM-120, AIM-54, AIM-9, AASM, BrahMos, List of missiles of Pakistan and the articles on the other missiles), Quwa (CM-400AKG), globalmilitary.net (PL-10), Safran (AASM), The War Zone and globalsecurity.org (PL-17).
- Pakistan's PL-15 is shown as the version China flies. Most published sources name the export PL-15E, 145 km. The PL-17 on Pakistan's J-35AE and LDMF is a possible future fit: it has only been seen on the Chinese J-16, it is too long for the bays of a J-35, so it is meant to hang under the wings, and no sale to Pakistan has been announced.
- Which country hangs what on which jet (`src/data/nationalArms.ts`): Wikipedia (HAL Tejas, Rudram, H-4 SOW, PAC JF-17, Mirage 5, List of missiles of Pakistan). SAAW, AIM-9M, and the MiG-29 and MiG-21 lists were not checked against a source. Stand-ins are named at the top of that file.
- Aircraft radars: Quwa and GlobalSecurity.org (KLJ-7A), Wikipedia (Bars, Irbis-E, HAL Tejas), Defense Industry Daily (AN/APG-68(V)9 for Pakistan).
- Ground radars and links: GlobalSecurity.org (YLC-8E, 91N6E), Wikipedia (HQ-9, Link-17, List of Indian military radars, Air Force Network). That Pakistan has the YLC-8E is reported, not confirmed.
- Chinese satellite and air defence support for Pakistan: The Japan Times, 19 May 2025, quoting an Indian research group; Air & Space Forces Magazine, May 2025.
- Commonly quoted figures that were not checked against a source here: AGM-65G, GBU-31, GBU-53, LS-6, FAB kits, Kh-38MLE, Kh-555, Kh-35U, Kh-31PD, AGM-158C, Marte ER, SPEAR, CM-400AKG (240 km), and the radars of the F-14, Gripen, Su-27, MiG-21, MiG-29 and MiG-31.
