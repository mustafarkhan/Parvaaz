import fs from 'node:fs';
import path from 'node:path';

const RAW_DIR = '/tmp/parvaaz_raw';
fs.mkdirSync(RAW_DIR, { recursive: true });

const EF_BASE = 'https://raw.githubusercontent.com/Harim-99/2024-Theta-HackaTon/8d97faf815f5fcd7f9b3c442fb42d1214a209b81/frontend/public/models/gltf';
const RF_BASE = 'https://raw.githubusercontent.com/ahadsts9901/threejs-with-nextjs/17fc9f3a7da095f33031f2adde81c2e0142952a6/public/dassault_rafale_m_-_fighter_jet_-_free';
const J20_BASE = 'https://raw.githubusercontent.com/h0rnb1ll/mighty-dragon/08f3f109b7f1747860e1fcb5b33daef73db14713/PackageSources/SimObjects/Airplanes/hbl-aircraft-j20';
const TAC_BASE = 'https://raw.githubusercontent.com/Vyrtuoz/Tacview/master/3D%20Models/Data/Meshes';

const FILES = [
  // 1. Eurofighter Typhoon (bohmerang Sketchfab PBR)
  { dest: 'ef/scene.gltf', url: `${EF_BASE}/scene.gltf` },
  { dest: 'ef/scene.bin', url: `${EF_BASE}/scene.bin` },
  { dest: 'ef/Airframe_baseColor.png', url: `${EF_BASE}/textures/Airframe_baseColor.png` },
  { dest: 'ef/Airframe_metallicRoughness.png', url: `${EF_BASE}/textures/Airframe_metallicRoughness.png` },
  { dest: 'ef/Airframe_normal.png', url: `${EF_BASE}/textures/Airframe_normal.png` },

  // 2. Dassault Rafale M (bohmerang Sketchfab PBR)
  { dest: 'rafale/scene.gltf', url: `${RF_BASE}/scene.gltf` },
  { dest: 'rafale/scene.bin', url: `${RF_BASE}/scene.bin` },
  { dest: 'rafale/Rafale-airframe_baseColor.png', url: `${RF_BASE}/textures/Rafale-airframe_baseColor.png` },
  { dest: 'rafale/Rafale-airframe_metallicRoughness.png', url: `${RF_BASE}/textures/Rafale-airframe_metallicRoughness.png` },
  { dest: 'rafale/Rafale-airframe_normal.png', url: `${RF_BASE}/textures/Rafale-airframe_normal.png` },

  // 3. Chengdu J-20 Mighty Dragon (h0rnb1ll MSFS 2020 PBR)
  { dest: 'j20/J20B.gltf', url: `${J20_BASE}/model.j20b/J20B.gltf` },
  { dest: 'j20/J20B.bin', url: `${J20_BASE}/model.j20b/J20B.bin` },
  { dest: 'j20/J20B_FUSLAGE_ALBD.PNG', url: `${J20_BASE}/texture/J20B_FUSLAGE_ALBD.PNG` },
  { dest: 'j20/J20B_FUSLAGE_NORM.PNG', url: `${J20_BASE}/texture/J20B_FUSLAGE_NORM.PNG` },
  { dest: 'j20/J20_FUSLAGE_ALBD.PNG', url: `${J20_BASE}/texture/J20_FUSLAGE_ALBD.PNG` },
  { dest: 'j20/J20_FUSLAGE_NORM.PNG', url: `${J20_BASE}/texture/J20_FUSLAGE_NORM.PNG` },
  { dest: 'j20/J20_FUSLAGE_COMP.PNG', url: `${J20_BASE}/texture/J20_FUSLAGE_COMP.PNG` },
  { dest: 'j20/J20_FUSLAGE_EMIS.PNG', url: `${J20_BASE}/texture/J20_FUSLAGE_EMIS.PNG` },
  { dest: 'j20/J20_BODY_DECAL.PNG', url: `${J20_BASE}/texture/J20_BODY_DECAL.PNG` },
  { dest: 'j20/J20_ENG_ALBD.PNG', url: `${J20_BASE}/texture/J20_ENG_ALBD.PNG` },
  { dest: 'j20/J20_ENG_NORM.PNG', url: `${J20_BASE}/texture/J20_ENG_NORM.PNG` },
  { dest: 'j20/J20_ENG_COMP.PNG', url: `${J20_BASE}/texture/J20_ENG_COMP.PNG` },
  { dest: 'j20/J20_ENG_EMIS.PNG', url: `${J20_BASE}/texture/J20_ENG_EMIS.PNG` },
  { dest: 'j20/J20_VC_DECAL_ALBD.PNG', url: `${J20_BASE}/texture/J20_VC_DECAL_ALBD.PNG` },

  // 4. Authentic 3D Artist OBJ Meshes (JF-17, J-10, J-20 ref, AWACS, Reaper UAV, S-400/SA-10, TEL, SHORAD, Abrams, T-80/90)
  { dest: 'obj/jf17.obj', url: `${TAC_BASE}/FixedWing.JF-17.obj` },
  { dest: 'obj/j10.obj', url: `${TAC_BASE}/FixedWing.J-10.obj` },
  { dest: 'obj/j20_ref.obj', url: `${TAC_BASE}/FixedWing.J-20.obj` },
  { dest: 'obj/awacs.obj', url: `${TAC_BASE}/FixedWing.A-50.obj` },
  { dest: 'obj/reaper.obj', url: `${TAC_BASE}/FixedWing.MQ-9.obj` },
  { dest: 'obj/sam_radar.obj', url: `${TAC_BASE}/AntiAircraft.SAM.SA-10.76N6.obj` },
  { dest: 'obj/sam_launcher.obj', url: `${TAC_BASE}/AntiAircraft.SAM.Launcher.obj` },
  { dest: 'obj/shorad.obj', url: `${TAC_BASE}/AntiAircraft.AAA.ZSU-23-4.obj` },
  { dest: 'obj/tel_truck.obj', url: `${TAC_BASE}/Vehicle.Truck.TEL.CJ-10.obj` },
  { dest: 'obj/tank_m1.obj', url: `${TAC_BASE}/Vehicle.Tank.M1.obj` },
  { dest: 'obj/tank_t90.obj', url: `${TAC_BASE}/Vehicle.Tank.T-80U.obj` },
];

async function fetchOne(item) {
  const outPath = path.join(RAW_DIR, item.dest);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 200) {
    return `[CACHED] ${item.dest}`;
  }
  const res = await fetch(item.url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${item.url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  return `[OK] ${item.dest} (${(buf.length / 1024).toFixed(1)} KB)`;
}

const concurrency = 6;
let idx = 0;
async function worker() {
  while (idx < FILES.length) {
    const cur = FILES[idx++];
    const msg = await fetchOne(cur);
    console.log(msg);
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));
console.log('All authentic 3D aircraft & ground unit source files downloaded!');
