// Bakes the CC BY source models into public/models. Needs the dev server and playwright-core:
//   node tools/bake/bake_models.mjs <source-dir> [names...]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const GEAR = 'shassi|stoika|lestnica|stvorka|STVORKA';
// nose: rough [x, z] direction of the nose in the source file. length: real overall length in metres.
export const MODELS = {
  'su-34': { src: 'su34', noseX: true, nose: [0, 1], length: 23.34, cutY: -0.62, dropRed: 0.4 },
  'su-27': { src: 'su27', noseX: true, nose: [-1, 0.03], length: 21.9, drop: GEAR, dropRed: 0.6, redStores: 1, shut: { match: 'kabina_fonar', deg: -27, hingeY: 2.1 }, grade: { sat: 0.42, gain: 0.92 } },
  'mig-29': { src: 'mig29', noseX: true, nose: [-1, 0.75], length: 17.32, cutY: -0.85, redStores: 1, grade: { sat: 0.6, gain: 0.8 } },
  'mig-31': { src: 'mig31', noseX: true, nose: [-1, 0.6], length: 22.69, grade: { sat: 0.35, gain: 0.95 } },
  'su-25': { src: 'su25', noseX: true, nose: [0, 1], length: 15.53, cutY: -1.2, grade: { sat: 0.28, gain: 0.72, mix: [0.52, 0.55, 0.42], amount: 0.35 } },
  gripen: { pieces: [[-0.25, -1.95, -3.35, 0.25, -0.85, -1.6], [-1.3, -2, 0.6, 1.3, -0.55, 2.4]], canopy: 0x20262c, src: 'gripen_new', noseX: true, nose: [-1, 0], exact: true, length: 14.1, cutLow: -1.75, dropMat: '(mfd.|panel|canvasTex|weapons).png|Trans' },
  'b-2': { src: 'b2new', noseX: true, nose: [1, 0], exact: true, length: 21.03, rough: 0.6, metal: 0.15 },
  // Uploaded Sketchfab files.
  'j-35': { src: 'j35', noseX: true, nose: [0, 1], exact: true, length: 17.3, front: true, thin: [0.24, 0.001] },
  'jf-17': { src: 'jf17_ls6', noseX: true, nose: [0, 1], exact: true, length: 14.93, front: true, thin: [0.4, 0.0004] },
  'j-10c': { src: 'j10_b', noseX: true, nose: [1, 0], exact: true, length: 16.9, canopy: 0x20262c,
    // The source has the J-10A nose. The C drops the pitot boom and splitter plate for a bump intake with the
    // lower lip forward, and carries an infrared sensor ahead of the windscreen.
    cull: [[-0.12, -1.1, -9, 0.12, -0.7, -7.1], [-0.52, -1.42, -4.15, 0.52, -1.05, -3.4]],
    warp: { x: 0.8, y: [-1.24, -1.88], z0: -4.29, z1: -2.4, dz: [1.05, -0.12] },
    add: [
      { at: [0, -0.99, -6.85], size: [0.17, 0.17, 0.62], color: 0x55585c },
      { at: [0.01, -1.27, -3.05], size: [0.46, 0.27, 1.15], color: 0xaebcc4 },
      { at: [0.24, -0.44, -5.55], size: [0.12, 0.13, 0.15], color: 0x15181c, rough: 0.15 },
    ] },
  'j-20': { src: 'j20', noseX: true, nose: [0, 1], exact: true, length: 21.2, canopy: 0x2a2820, grade: { sat: 1, gain: 1.12 } },
  'fa-18': { src: 'fa18', noseX: true, nose: [1, 0], exact: true, length: 18.38 },
  'su-30': { src: 'su30aa', noseX: true, nose: [1, 0], exact: true, length: 21.94, canopy: 0x20262c },
  'tu-22m': { src: 'tu22m3', noseX: true, nose: [1, 0], exact: true, length: 42.46 },
  'tu-148': { src: 'tu148', noseX: true, nose: [0, 1], exact: true, length: 30, drop: ' (nosg|gl|gr)( |$)', tex: 2048, maps: 0, grade: { sat: 1, gain: 1.15 } },
  // Dropped: the ribs and lining inside the skin, which showed through it. Pack the result with compact_glb.py.
  'tu-95': { src: 'tu95', noseX: true, nose: [0, 1], exact: true, length: 46.2, tex: 2048, drop: 'Object_([7-9]|1[0-2]|3[2-5])( |$)', primer: [[-1.6, -5, -5, 1.6, 3, 8.5], [-1.6, -5, 8.5, 1.6, -0.3, 10], [-1.6, -5, 10, 1.6, 3, 19.5]], thin: [0.05, 0.001], maps: 256,
    // Blades go; the game draws spinning discs around the spinners.
    cull: [[-12.1, -3.24, -10], [-6.2, -3.4, -13.7], [6.2, -3.4, -13.7], [12.1, -3.24, -10]].flatMap(([x, y, z]) => [
      [x - 3.2, y - 3.2, z - 1.1, x + 3.2, y - 0.62, z + 1.1], [x - 3.2, y + 0.62, z - 1.1, x + 3.2, y + 3.2, z + 1.1],
      [x - 3.2, y - 3.2, z - 1.1, x - 0.62, y + 3.2, z + 1.1], [x + 0.62, y - 3.2, z - 1.1, x + 3.2, y + 3.2, z + 1.1]]) },
  'j-15': { pieces: [[212, 55, -296, 226, 92, -262], [355, 55, -296, 368, 92, -262], [213, 15, -282, 224, 95, -268], [357, 15, -282, 368, 95, -268], [300, 50, -596, 308, 85, -496], [276, 10, -510, 303, 90, -455]], src: 'j15', noseX: true, nose: [0, -1], exact: true, length: 22, tex: 2048, thin: [0.35, 0.0006], canopy: 0x20262c, cutLow: 25,
    keepMat: '^(auto|Body_black|material|material_2|0132_LightGray|Display_Grey|0010_Snow_1|Material_shiny12_2|CHAIR|0136_Charcoal|Suede_Brown)$' },
  'mirage-2000': { src: 'mirage2000_5f', noseX: true, nose: [0, 1], exact: true, length: 14.65, tex: 2048, thin: [0.35, 0.0004], dropMat: '^(4819122f|88c7cd7f|b11ced39|cc6e1ddd|7579038d)' },
  'mirage-4': { pieces: [[-0.4, -2.7, -4.2, 0.4, -0.83, -2]], raise: [{ box: [-0.45, -0.45, -5.95, 0.45, 0.45, -4.75], hinge: [-0.35, -4.8], deg: -32 }, { box: [-0.45, -0.4, -4.2, 0.45, 0.6, -3.2], hinge: [-0.3, -3.25], deg: -32 }], src: 'mirage4', noseX: true, nose: [-1, 0], exact: true, length: 23.5, tex: 2048, thin: [0.8, 0.0002], cutLow: -1.75, dropMat: 'Parachute|^DefaultWhite$|(accel|adi|alt|asi|clock|fuel|ka51b|throttle|pression|uhf-box|vsi).png|^Material' },
  'b-1b': { pieces: [[-0.7, 1.1, -17, 0.7, 2.95, -16.4], [-2.6, 0.8, 0, 2.6, 2.97, 3.9], [3, 1.5, 0.3, 4.4, 2.75, 1.4], [-4.4, 1.5, 0.3, -3, 2.75, 1.4]], src: 'b1b', noseX: true, nose: [0, -1], exact: true, length: 44.5, tex: 2048, dropMat: 'ES_LOD|FM_LOD|FU_LOD|Hullcock|polygon|vg_right.2|parts.1|static_prop|Lancer.3' },
  // Support aircraft. The two radar planes fly; the others stand on the apron or the deck with their wheels down.
  'units/e3a': { pieces: [[2.5, -1, 2.1, 4, 2.15, 5.1], [-4, -1, 2.1, -2.5, 2.15, 5.1], [-0.5, -0.5, -15, 0.5, 1.6, -13.6]], src: 'e3a', nose: [-1, 0], exact: true, length: 46.6, tex: 2048, maps: 512, cutLow: 0.3, thin: [0.8, 0.0002], grade: { sat: 0.9, gain: 0.82 } },
  'units/e767': { pieces: [[4.1, -0.2, 2.2, 6, 4.2, 5.1], [-6, -0.2, 2.2, -4.1, 4.2, 5.1], [-0.6, -0.1, -19.5, 0.6, 3.1, -18.1]], src: 'e767', nose: [0, -1], exact: true, length: 55.2, tex: 2048, maps: 512, cutLow: 1.4, dropMat: 'interior[.]|cockpit|inst[.]' },
  'units/e2d': { src: 'e2d', nose: [0, 1], exact: true, ground: true, length: 17.6, tex: 2048, maps: 512, thin: [0.5, 0.0004] },
  'units/p3': { src: 'p3', nose: [0, -1], exact: true, ground: true, length: 35.6, tex: 2048, maps: 512, thin: [0.6, 0.0003], grade: { sat: 1, gain: 0.85 } },
  'units/kc135': { src: 'kc135', nose: [0, 1], exact: true, ground: true, length: 41.5, tex: 2048, maps: 512, thin: [0.4, 0.0003] },
  'units/a330mrtt': { src: 'a330mrtt', nose: [0, -1], exact: true, ground: true, length: 58.8, tex: 2048, maps: 512, grade: { sat: 1, gain: 0.85 } },
  'units/c17': { src: 'c17', nose: [1, 0], exact: true, ground: true, length: 53, tex: 1024, maps: 512, thin: [0.5, 0.0003], dropMat: '^cock' },
  'units/c141': { src: 'c141', nose: [0, -1], exact: true, ground: true, length: 51.3, tex: 2048, maps: 512, dropMat: 'interior' },
  // Ships. `lower` is the depth of the keel below the painted waterline.
  'units/type055': { src: 'type055', nose: [0, 1], exact: true, length: 180, ground: true, lower: 8.3, rough: 0.65, metal: 0.12, grade: { sat: 0.8, gain: 0.72 } },
  'units/type054a': { src: 'type054a', nose: [0, -1], exact: true, length: 134, ground: true, lower: 4.9, tex: 2048, maps: 512, rough: 0.65, metal: 0.12, grade: { sat: 0.9, gain: 0.85 } },
  'units/type071': { src: 'yuzhao', nose: [0, -1], exact: true, length: 210, ground: true, lower: 6.9, tex: 2048, maps: 512, tiny: 0.01, weld: true, thin: [0.06, 0.008], rough: 0.7, metal: 0.12, grade: { sat: 0.9, gain: 0.9 } },
  'units/carrier_707': { src: 'p707', nose: [0, 1], exact: true, length: 270, ground: true, lower: 9, tex: 512, maps: 0, tiny: 0.008, weld: true, thin: [0.1, 0.003], rough: 0.75, metal: 0.1 },
  'units/zumwalt': { src: 'zumwalt', nose: [0, 1], exact: true, length: 186, ground: true, lower: 8.4, rough: 0.6, metal: 0.12, grade: { sat: 0.8, gain: 0.7 } },
  'units/hunter': { src: 'komodo', nose: [0, 1], exact: true, length: 149.6, ground: true, lower: 5.6, tex: 1024, maps: 256, thin: [0.6, 0.0004], rough: 0.65, metal: 0.12 },
  'units/degaulle': { src: 'degaulle', nose: [0, 1], exact: true, length: 261.5, ground: true, lower: 17.5, tex: 4096, rough: 0.8, metal: 0.1 },
  'units/seawolf': { src: 'seawolf', nose: [1, 0], exact: true, length: 107.6, ground: true, lower: 10.5, rough: 0.55, metal: 0.1 },
  'units/virginia': { src: 'virginia', nose: [0, -1], exact: true, length: 115, ground: true, lower: 10, rough: 0.55, metal: 0.1 },
  'units/leo2a4': { src: 'leo2a4', nose: [1, 0], exact: true, ground: true, length: 9.67, tex: 2048, rough: 0.8, metal: 0.1 },
  'units/leo2a4m': { src: 'leo2a4m', nose: [1, 0], exact: true, ground: true, length: 10, tex: 2048, rough: 0.8, metal: 0.1 },
  'units/leo2a6m': { src: 'leo2a6m', nose: [1, 0], exact: true, ground: true, length: 10.97, tex: 2048, thin: [0.6, 0.001], rough: 0.8, metal: 0.1 },
  'units/leo2rev': { src: 'leo2rev', nose: [1, 0], exact: true, ground: true, length: 10, tex: 2048, thin: [0.7, 0.001], rough: 0.8, metal: 0.1 },
  'units/ztz99a': { src: 'ztz99a', nose: [0, 1], exact: true, ground: true, length: 10.92, tex: 2048, thin: [0.3, 0.004], rough: 0.8, metal: 0.1 },
  'units/tank_m1a1': { src: 'm1a1', nose: [0, 1], exact: true, ground: true, length: 9.83, tex: 1024, thin: [0.5, 0.001], dropMat: 'screens', rough: 0.8, metal: 0.1 },
  'units/hawaii': { src: 'hawaii', nose: [-1, 0], exact: true, length: 216, ground: true, lower: 8, thin: [0.2, 0.0008], rough: 0.65, metal: 0.12, grade: { sat: 0.7, gain: 0.7 } },
  'units/carrier_us': { src: 'cvn79', nose: [0, -1], exact: true, length: 337, keepY: true, tex: 4096, rough: 0.8, metal: 0.1 },
  'units/sovremenny': { src: 'sovremenny', nose: [0, 1], exact: true, length: 156, keepY: true, tex: 2048, grade: { sat: 0.45, gain: 0.75 }, rough: 0.7, metal: 0.12 },
  'units/borei': { src: 'borei', nose: [1, 0], exact: true, length: 170, keepY: true, tex: 2048, thin: [0.4, 0.0005], rough: 0.55, metal: 0.1 },
  'units/columbia': { src: 'columbia', nose: [1, 0], exact: true, length: 171, keepY: true, tex: 2048, thin: [0.5, 0.0005], rough: 0.55, metal: 0.1 },
  'units/washington': { src: 'washington', nose: [-1, 0], exact: true, length: 116, ground: true, lower: 9.2, drop: 'POLARIS|Towed Array', tex: 1024, grade: { sat: 0.5, gain: 0.45 }, maps: 0, thin: [0.2, 0.0006], rough: 0.6, metal: 0.1 },
  'units/hq19': { src: 'hq19', nose: [0, 1], exact: true, ground: true, length: 12, tex: 2048, grade: { sat: 0.6, gain: 0.8 }, thin: [0.4, 0.002], rough: 0.8, metal: 0.1 },
  'units/arrow3': { src: 'arrow3', nose: [0, 1], exact: true, ground: true, length: 12.5, tex: 2048, thin: [0.4, 0.002], rough: 0.8, metal: 0.1 },
  'units/burke': { src: 'burke', nose: [0, 1], exact: true, length: 155.3, keepY: true, rough: 0.7, metal: 0.15, grade: { sat: 0.9, gain: 1.35 } },
  'units/lider': { src: 'lider', nose: [0, -1], exact: true, length: 190, keepY: true, lower: 2.6, thin: [0.45, 0.0006], rough: 0.65, metal: 0.12, grade: { sat: 0.8, gain: 0.33, mix: [0.94, 1, 1.06], amount: 0.5 } },
  'units/sejong': { src: 'sejong', nose: [1, 0], exact: true, length: 165.9, keepY: true, drop: 'sea_', rough: 0.65, metal: 0.12,
    // The hull number is mirrored on one side.
    blank: { match: 'hull', box: [0.68, 0.93, 0.75, 0.97], color: '#bfbfbf' }, grade: { sat: 0.45, gain: 0.37, mix: [0.94, 1, 1.06], amount: 0.5 } },
  // Ground units, support aircraft and carriers. `ground` puts the lowest point at y = 0.
  'units/tank_t90': { src: 'tank_t90', nose: [1, 0], exact: true, ground: true, length: 9.53, thin: [0.12, 0.003], rough: 0.8, metal: 0.1 },
  'units/tank_m1': { src: 'tank_m1', nose: [-1, 0], exact: true, ground: true, length: 9.77, tex: 2048, rough: 0.8, metal: 0.1 },
  'units/reaper': { src: 'reaper', nose: [1, 0], exact: true, length: 9.6, tex: 1024 },
  'units/awacs': { src: 'awacs', nose: [-1, 0.93], length: 46.6 },
  'units/sam_launcher': { src: 'buk', nose: [0, -1], exact: true, ground: true, length: 11.6, tex: 2048, rough: 0.8, metal: 0.1 },
  'units/sam_radar': { src: 'radar_van', nose: [1, 0], exact: true, ground: true, length: 7.2, tex: 512, thin: [0.12, 0.002], cull: [[-1.1, 0.9, -2.5, 1.1, 2.75, 2.8]], rough: 0.8, metal: 0.1 },
  'units/truck': { src: 'kamaz', nose: [0, 1], exact: true, ground: true, length: 7.8, tex: 1024, rough: 0.85, metal: 0.1 },
  'units/shorad': { src: 'btr', nose: [-1, 0], exact: true, ground: true, length: 7.65, tex: 1024, rough: 0.85, metal: 0.1, grade: { sat: 0.8, gain: 0.8, mix: [0.42, 0.5, 0.36], amount: 0.5 } },
  // Air defences.
  'units/hq9': { src: 'hq9', nose: [0, 1], exact: true, ground: true, length: 11.5, tex: 1024, thin: [0.22, 0.004], raise: { box: [-2, 1.72, -0.85, 2, 5, 6], hinge: [1.1, 5.2], deg: 90 }, rough: 0.8, metal: 0.1 },
  'units/hq11': { src: 'hq11', nose: [0, 1], exact: true, ground: true, length: 14.4, tex: 512, opaque: true, weld: true, thin: [0.15, 0.012], rough: 0.8, metal: 0.1 },
  'units/s400_tel': { src: 's400_tel', nose: [1, 0], exact: true, ground: true, length: 13.6, tex: 2048, rough: 0.8, metal: 0.1 },
  'units/s400_radar': { src: 's400_radar', nose: [1, 0], exact: true, ground: true, length: 13.8, tex: 2048, rough: 0.8, metal: 0.1 },
  'units/thaad': { src: 'thaad', nose: [0, 1], exact: true, ground: true, length: 11.8, tex: 1024, thin: [0.22, 0.004], rough: 0.8, metal: 0.1 },
  'units/iron_dome_truck': { src: 'iron_dome', nose: [0, 1], exact: true, ground: true, clipX: [-0.1, 9], length: 10.8, tex: 1024, thin: [0.22, 0.004], rough: 0.8, metal: 0.1 },
  'units/iron_dome': { src: 'iron_dome_system', nose: [0, 1], exact: true, ground: true, length: 7.6, tex: 1024, thin: [0.22, 0.004], rough: 0.8, metal: 0.1 },
  'units/carrier_cn': { src: 'carrier_cn', nose: [0, -1], exact: true, ground: true, length: 304.5, tex: 2048, thin: [0.45, 0.0005], rough: 0.8, metal: 0.1 },
  // Rocket artillery, missile launchers, infantry vehicles, guns, patrol ships and drones.
  'units/himars': { src: 'himars', nose: [0, -1], exact: true, ground: true, clipX: [-4, 4], length: 7.6, tex: 1024, thin: [0.4, 0.002], rough: 0.85, metal: 0.08, grade: { sat: 0.75, gain: 0.7 } },
  'units/scud': { src: 'scud', nose: [0, 1], exact: true, ground: true, length: 13.4, tex: 256, maps: 0, weld: true, thin: [0.06, 0.04], rough: 0.85, metal: 0.08, grade: { sat: 0.8, gain: 0.34, mix: [0.9, 1, 0.78], amount: 0.6 } },
  'units/bmp2': { src: 'bmp2', nose: [0, 1], exact: true, ground: true, lower: 0.16, length: 6.9, tex: 1024, thin: [0.06, 0.02], rough: 0.9, metal: 0.05, grade: { sat: 0.9, gain: 0.5, mix: [0.94, 1, 0.8], amount: 0.45 } },
  'units/boxer': { src: 'boxer', nose: [0, 1], exact: true, ground: true, length: 7.9, tex: 1024, rough: 0.85, metal: 0.08, grade: { sat: 0.85, gain: 0.8 } },
  'units/humvee': { src: 'humvee', nose: [0, 1], exact: true, ground: true, length: 4.9, tex: 1024, thin: [0.1, 0.02], rough: 0.9, metal: 0.05, grade: { sat: 0.8, gain: 0.75 } },
  'units/bofors': { src: 'bofors', nose: [0, -1], exact: true, ground: true, length: 8.2, tex: 2048, thin: [0.06, 0.02], rough: 0.85, metal: 0.1, grade: { sat: 0.8, gain: 0.8 } },
  'units/phalanx': { src: 'phalanx', nose: [0, 1], exact: true, ground: true, length: 3.9, grade: { sat: 1, gain: 0.62 }, rough: 0.7, metal: 0.1 },
  'units/corvette': { src: 'corvette', nose: [-1, 0], exact: true, length: 62, keepY: true, grade: { sat: 0.8, gain: 0.5 }, rough: 0.65, metal: 0.12 },
  'units/sinpo': { src: 'sinpo', nose: [0, 1], exact: true, length: 67, keepY: true, tex: 1024, thin: [0.5, 0.001], rough: 0.55, metal: 0.1, grade: { sat: 0.15, gain: 0.35 } },
  'units/tb2': { src: 'tb2', nose: [0, 1], exact: true, length: 6.5, tex: 1024, thin: [0.04, 0.002], rough: 0.6, metal: 0.1, grade: { sat: 0.5, gain: 0.62 } },
  // Second upload of tanks, launchers, helicopters, drones, jets and weapons.
  'units/ztz99a2': { src: 'ztz99a2', nose: [1, 0], exact: true, ground: true, length: 11, tex: 2048, thin: [0.25, 0.004], rough: 0.8, metal: 0.1 },
  'units/t80bvm': { src: 't80bvm', nose: [0, 1], exact: true, ground: true, length: 9.7, tex: 2048, maps: 128, weld: true, thin: [0.15, 0.006], rough: 0.8, metal: 0.1 },
  'units/t90a': { src: 't90a', nose: [1, 0], exact: true, ground: true, length: 9.53, tex: 2048, maps: 512, rough: 0.8, metal: 0.1 },
  'units/chall2': { src: 'chall2', nose: [0, 1], exact: true, ground: true, length: 12.3, tex: 2048, maps: 512, weld: true, thin: [0.35, 0.003], rough: 0.8, metal: 0.1 },
  'units/chall3': { src: 'chall3', nose: [0, 1], exact: true, ground: true, length: 12, tex: 2048, maps: 512, thin: [0.45, 0.003], rough: 0.8, metal: 0.1 },
  'units/merkava1b': { src: 'merkava1b', nose: [0, 1], exact: true, ground: true, length: 8.7, tex: 2048, maps: 256, weld: true, thin: [0.3, 0.003], rough: 0.8, metal: 0.1 },
  'units/merkava2d': { src: 'merkava2d', nose: [0, 1], exact: true, ground: true, length: 8.7, tex: 2048, maps: 256, weld: true, thin: [0.25, 0.003], rough: 0.8, metal: 0.1 },
  'units/altay': { src: 'altay', nose: [1, 0], exact: true, ground: true, length: 10.3, maps: 0, weld: true, thin: [0.08, 0.004], rough: 0.85, metal: 0.08, grade: { sat: 0.4, gain: 0.85 } },
  'units/iskander': { src: 'iskander', nose: [-1, 0], exact: true, ground: true, length: 13.1, tex: 1024, thin: [0.3, 0.003], rough: 0.8, metal: 0.1 },
  'units/zolfaghar': { src: 'zolfaghar', nose: [0, 1], exact: true, ground: true, length: 11.8, tex: 1024, thin: [0.4, 0.003], rough: 0.8, metal: 0.1 },
  'units/hwasong': { src: 'hwasong', nose: [-1, 0], exact: true, ground: true, length: 19, tex: 2048, maps: 1024, thin: [0.12, 0.003], rough: 0.8, metal: 0.1 },
  'units/tor': { src: 'tor', nose: [1, 0], exact: true, ground: true, length: 9.2, tex: 2048, maps: 512, rough: 0.8, metal: 0.1 },
  'units/ah64e': { src: 'ah64e', nose: [0, 1], exact: true, length: 17.8, tex: 2048, maps: 512, thin: [0.35, 0.002], rough: 0.7, metal: 0.15, rotors: [{ name: 'main', box: [-8, 0.62, -9, 8, 1.3, 5.9], hub: [0, 0.9, -1.6] }] },
  'units/z10': { src: 'z10', nose: [0, 1], exact: true, length: 14.6, tex: 2048, rough: 0.7, metal: 0.15, rotors: [{ name: 'main', box: [-8, 0.72, -7.4, 8, 1.6, 5.9], hub: [0, 0.95, -0.64] }] },
  'units/mi28nm': { src: 'mi28nm', nose: [0, 1], exact: true, length: 19.4, tex: 2048, maps: 512, thin: [0.35, 0.002], rough: 0.7, metal: 0.15, rotors: [{ name: 'main', box: [-9, 0.66, -9.8, 9, 1.05, 7.6], hub: [0, 0.83, -1] }] },
  'units/mi28n': { src: 'mi28n', nose: [1, 0], exact: true, length: 21.2, tex: 2048, maps: 512, rough: 0.7, metal: 0.15, rotors: [{ name: 'main', match: 'Helice_Ls_1_3' }, { name: 'tail', match: 'Helice_Ls_2_6' }] },
  'units/mi35': { src: 'mi35', nose: [1, 0], exact: true, length: 20.8, tex: 2048, maps: 512, rough: 0.7, metal: 0.15, rotors: [{ name: 'main', match: 'Helice_Ls_1_3' }, { name: 'tail', match: 'Helice_Ls_2_6' }] },
  'units/mi35d': { src: 'mi35d', nose: [1, 0], exact: true, length: 20.8, tex: 2048, maps: 512, rough: 0.7, metal: 0.15, rotors: [{ name: 'main', match: 'Helice_Ls_1_3' }, { name: 'tail', match: 'Helice_Ls_2_6' }] },
  'units/mi8': { src: 'mi8', nose: [1, 0], exact: true, length: 24.9, tex: 2048, maps: 512, rough: 0.7, metal: 0.15, rotors: [{ name: 'main', match: 'Helice_Ls_1_3' }, { name: 'tail', match: 'Helice_Ls_2_6' }] },
  'units/mq1': { src: 'mq1', nose: [0, 1], exact: true, length: 8.6, tex: 1024, maps: 512, thin: [0.4, 0.002], rough: 0.6, metal: 0.1 },
  'units/orion': { src: 'orion', nose: [0, 1], exact: true, length: 8.4, tex: 1024, maps: 512, thin: [0.3, 0.002], rough: 0.6, metal: 0.1 },
  'units/wingloong': { src: 'wingloong', nose: [0, 1], exact: true, length: 9.6, tex: 1024, maps: 512, thin: [0.4, 0.002], rough: 0.6, metal: 0.1 },
  'units/supercam': { src: 'supercam', nose: [1, 0], exact: true, length: 0.8, tex: 1024, maps: 512, plain: 0xb9bdc0, rough: 0.6, metal: 0.1 },
  'units/shahed136': { src: 'shahed136', nose: [1, 0], exact: true, length: 3.5, tex: 1024, maps: 512, dropMat: 'launch_rail', raise: { box: [-9, -9, -9, 9, 9, 9], hinge: [0, 0], deg: -11.3 }, rough: 0.6, metal: 0.1 },
  'units/shahed107': { src: 'shahed107', nose: [0, -1], exact: true, length: 3.4, tex: 1024, rough: 0.6, metal: 0.1 },
  'units/kj2000': { src: 'kj2000', nose: [0, 1], exact: true, length: 46.6, tex: 2048, maps: 512, cutUp: 1 },
  'su-30mkm': { src: 'su30mkm', noseX: true, nose: [0, 1], exact: true, length: 21.94, tex: 2048, maps: 512, thin: [0.2, 0.0005] },
  'f-16a': { src: 'f16a', noseX: true, nose: [0, 1], exact: true, length: 15.06, tex: 2048, maps: 512, thin: [0.2, 0.001] },
  'f-16-barak': { src: 'barak', noseX: true, nose: [0, 1], exact: true, length: 15.06, tex: 2048, maps: 512, thin: [0.27, 0.0005] },
  'tu-160': { src: 'tu160', noseX: true, nose: [0, 1], exact: true, length: 54.1, tex: 4096, cutUp: 1.3,
    cull: [[0.62, -4.7, -15.5, 0.8, -3.8, -11.7], [-0.8, -4.7, -15.5, -0.62, -3.8, -11.7], [-0.05, -5.6, -15.1, 0.05, -3.7, -13.6], [-0.65, -5.9, -15.5, 0.65, -3.8, -14.8]], grade: { sat: 1, gain: 0.86 } },
  // Third upload. The War Thunder files are dense, so most of their detail is thinned away.
  'units/patriot': { src: 'patriot', nose: [1, 0], exact: true, ground: true, length: 17.5, rough: 0.8, metal: 0.1 },
  'units/patriot_m903': { src: 'patriotwarno', nose: [1, 0], exact: true, ground: true, length: 10.5, tex: 2048, maps: 512, rough: 0.8, metal: 0.1 },
  'units/patriot_man': { src: 'patriotman', nose: [0, -1], exact: true, ground: true, length: 11.4, tex: 2048, maps: 512, drop: 'msl_|stand_|clutter|fx_flame', rough: 0.8, metal: 0.1 },
  'units/pantsir': { src: 'pantsir', nose: [0, 1], exact: true, ground: true, length: 10.6, grade: { sat: 0.75, gain: 0.55, mix: [0.95, 1, 0.8], amount: 0.4 }, rough: 0.8, metal: 0.1 },
  'units/nasams3': { src: 'nasams3', nose: [0, 1], exact: true, ground: true, length: 8.1, tex: 2048, maps: 256, weld: true, thin: [0.2, 0.003], rough: 0.8, metal: 0.1 },
  'units/nasams': { src: 'nasamsnl', nose: [-1, 0], exact: true, ground: true, length: 5.4, tex: 1024, maps: 512, rough: 0.8, metal: 0.1 },
  'units/nasams_radar': { src: 'nasamsradar', nose: [0, 1], exact: true, ground: true, length: 5.3, tex: 2048, maps: 256, weld: true, thin: [0.25, 0.003], rough: 0.8, metal: 0.1 },
  'units/buk_m3': { src: 'buk', nose: [1, 0], exact: true, ground: true, length: 9.8, tex: 2048, maps: 512, rough: 0.8, metal: 0.1 },
  'units/irist': { src: 'irist', nose: [1, 0], exact: true, ground: true, length: 11, tex: 2048, maps: 512, rough: 0.8, metal: 0.1 },
  'units/s500': { src: 's500', nose: [0, 1], exact: true, ground: true, length: 15, tex: 2048, thin: [0.4, 0.002], rough: 0.8, metal: 0.1 },
  'units/sky_sabre': { src: 'skysabre', nose: [0, 1], exact: true, ground: true, length: 11.9, tex: 1024, maps: 256, weld: true, tiny: 0.02, thin: [0.06, 0.008], rough: 0.8, metal: 0.1 },
  'units/hq17': { src: 'hq17', nose: [0, 1], exact: true, ground: true, length: 9, tex: 2048, maps: 256, weld: true, thin: [0.25, 0.003], rough: 0.8, metal: 0.1 },
  'units/fk2000': { src: 'fk2000', nose: [0, 1], exact: true, ground: true, length: 10.8, tex: 2048, maps: 256, weld: true, thin: [0.25, 0.003], rough: 0.8, metal: 0.1 },
  'units/radar_truck': { src: 'trm', nose: [0, 1], exact: true, ground: true, length: 10.3, tex: 1024, maps: 512, rough: 0.8, metal: 0.1 },
  'units/alkhalid': { src: 'alkhalid', nose: [0, 1], exact: true, ground: true, length: 10.2, tex: 2048, maps: 256, weld: true, thin: [0.25, 0.003], rough: 0.8, metal: 0.1 },
  'units/zlt11': { src: 'zlt11', nose: [0, 1], exact: true, ground: true, length: 10.2, tex: 2048, maps: 256, weld: true, thin: [0.3, 0.003], rough: 0.8, metal: 0.1 },
  'units/plz05': { src: 'plz05b', nose: [0, 1], exact: true, ground: true, length: 10.6, tex: 2048, maps: 256, weld: true, thin: [0.3, 0.003], rough: 0.8, metal: 0.1 },
  'units/m1a2sep': { src: 'm1a2sep', nose: [1, 0], exact: true, ground: true, length: 9.83, tex: 2048, maps: 256, weld: true, tiny: 0.02, thin: [0.1, 0.006], rough: 0.8, metal: 0.1 },
  'units/m728': { src: 'm728', nose: [0, 1], exact: true, ground: true, length: 8.7, tex: 2048, maps: 256, weld: true, thin: [0.3, 0.003], rough: 0.8, metal: 0.1 },
  'units/m1128': { src: 'm1128', nose: [0, 1], exact: true, ground: true, length: 8.3, tex: 2048, maps: 256, weld: true, thin: [0.25, 0.003], rough: 0.8, metal: 0.1 },
  'units/titan': { src: 'titan', nose: [0, 1], exact: true, ground: true, length: 13, tex: 1024, maps: 256, weld: true, thin: [0.25, 0.003], rough: 0.8, metal: 0.1 },
  'units/t72b3': { src: 't72b3', nose: [0, -1], exact: true, ground: true, length: 9.53, tex: 2048, maps: 512, thin: [0.8, 0.001], rough: 0.8, metal: 0.1 },
  'units/bmp3': { src: 'bmp3', nose: [1, 0], exact: true, ground: true, length: 7.4, tex: 2048, maps: 512, rough: 0.8, metal: 0.1 },
  'units/oplot': { src: 'oplot', nose: [0, 1], exact: true, ground: true, length: 9.8, tex: 2048, maps: 256, weld: true, tiny: 0.02, thin: [0.2, 0.003], rough: 0.8, metal: 0.1 },
  'units/t84': { src: 't84', nose: [0, -1], exact: true, ground: true, length: 10.1, tex: 2048, maps: 512, rough: 0.8, metal: 0.1 },
  'units/btr3': { src: 'btr3', nose: [0, 1], exact: true, ground: true, length: 8.1, tex: 2048, maps: 256, weld: true, thin: [0.35, 0.002], rough: 0.8, metal: 0.1 },
  'units/btr70': { src: 'btr70', nose: [0, -1], exact: true, ground: true, length: 7.5, tex: 2048, maps: 512, rough: 0.8, metal: 0.1 },
  'units/kozak': { src: 'kozak', nose: [0, 1], exact: true, ground: true, length: 6.1, tex: 2048, maps: 512, rough: 0.8, metal: 0.1 },
  'units/maxxpro': { src: 'maxxpro', nose: [0, -1], exact: true, ground: true, length: 7.1, tex: 1024, maps: 512, thin: [0.6, 0.001], grade: { sat: 1, gain: 0.75 }, rough: 0.8, metal: 0.1 },
  'units/humvee_ua': { src: 'humveeua', nose: [1, 0], exact: true, ground: true, length: 4.9, tex: 1024, maps: 512, rough: 0.8, metal: 0.1 },
  'units/himars_ua': { src: 'himarsua', nose: [0, -1], exact: true, ground: true, length: 7.3, tex: 2048, maps: 512, grade: { sat: 1, gain: 1.7 }, rough: 0.8, metal: 0.1 },
  'units/mrap': { src: 'truck', nose: [0, 1], exact: true, ground: true, length: 7.4, tex: 2048, maps: 256, weld: true, thin: [0.18, 0.003], rough: 0.8, metal: 0.1 },
  'units/fatah': { src: 'fatah', nose: [0, 1], exact: true, ground: true, length: 12.5, tex: 2048, maps: 512, thin: [0.1, 0.002], rough: 0.8, metal: 0.1 },
  'units/cb90': { src: 'cb90', nose: [0, 1], exact: true, ground: true, length: 15.9, lower: 0.8, thin: [0.3, 0.002], rough: 0.6, metal: 0.12 },
  'units/kilo': { src: 'kilo', nose: [-1, 0], exact: true, ground: true, length: 73.8, lower: 6.6, rough: 0.6, metal: 0.12 },
  'units/type214': { src: 'type214', nose: [0, -1], exact: true, ground: true, length: 65, lower: 6, tex: 2048, maps: 0, thin: [0.4, 0.001], rough: 0.6, metal: 0.12 },
  'units/yisunshin': { src: 'yisunshin', nose: [0, -1], exact: true, ground: true, length: 149.5, lower: 8, weld: true, thin: [0.18, 0.0006], grade: { sat: 0.7, gain: 0.72 }, rough: 0.6, metal: 0.12 },
  'units/carrier_baku': { src: 'kiev', nose: [0, -1], exact: true, ground: true, length: 273, lower: 8.5, weld: true, thin: [0.25, 0.0005], grade: { sat: 0.55, gain: 0.8 }, rough: 0.6, metal: 0.12 },
  'units/magura5': { src: 'magura5', nose: [0, 1], exact: true, ground: true, length: 5.5, lower: 0.35, grade: { sat: 0.6, gain: 0.32 }, rough: 0.6, metal: 0.12 },
  'units/magura3': { src: 'magura3', nose: [0, 1], exact: true, ground: true, length: 5.5, lower: 0.35, rough: 0.6, metal: 0.12 },
  'units/seababy': { src: 'seababy', nose: [0, 1], exact: true, ground: true, length: 6, lower: 0.45, grade: { sat: 0.6, gain: 0.3 }, rough: 0.6, metal: 0.12 },
  'units/seababy2': { src: 'seababy2', nose: [0, 1], exact: true, ground: true, length: 6, lower: 0.45, tex: 1024, maps: 512, grade: { sat: 0.8, gain: 0.8 }, rough: 0.6, metal: 0.12 },
  'units/mi8mtv': { src: 'mi8mtv', nose: [0, 1], exact: true, length: 25.1, tex: 2048, maps: 512, rough: 0.7, metal: 0.15, rotors: [{ name: 'main', box: [-13, 1.68, -14, 13, 2.35, 8.5], hub: [0.83, 1.8, -2.3] }] },
  'units/flamingo': { src: 'flamingo', nose: [1, 0], exact: true, length: 12, tex: 1024, maps: 512, rough: 0.6, metal: 0.1 },
  'units/geran5': { src: 'geran5', nose: [0, 1], exact: true, length: 6, plain: 0x4a4e52, rough: 0.6, metal: 0.1 },
  'units/fpv': { src: 'strikedrone', nose: [0, 1], exact: true, length: 0.7, tex: 1024, maps: 256, weld: true, thin: [0.3, 0.004], rough: 0.7, metal: 0.1 },
  'j-16': { src: 'j16', noseX: true, nose: [1, 0], exact: true, length: 21.94, tex: 2048, grade: { sat: 0.8, gain: 0.62 }, rough: 0.6, metal: 0.2 },
  'weapons/aim120': { src: 'aim120c', nose: [0, 1], exact: true, length: 3.66, tex: 1024, maps: 512 },
  'weapons/grom': { src: 'grom', nose: [1, 0], exact: true, length: 4.2, tex: 1024, maps: 512 },
  'weapons/kh555': { src: 'kh555', nose: [0, 1], exact: true, length: 7.1, tex: 1024, maps: 512 },
  'weapons/fab3000': { src: 'fab3000', nose: [1, 0], exact: true, length: 4.6, tex: 1024, maps: 512, thin: [0.4, 0.003] },
  'weapons/b28': { src: 'b28', nose: [1, 0], exact: true, length: 3.7, tex: 1024, maps: 512, thin: [0.4, 0.003] },
  // The missile file holds six rounds side by side; `pick` is the x range of one.
  'weapons/short': { src: 'missiles', nose: [0, 1], exact: true, pick: [11.5, 21], length: 3.0 },
  'weapons/long': { src: 'missiles', nose: [0, 1], exact: true, pick: [2.2, 11.5], length: 4.1 },
  'weapons/strake': { src: 'missiles', nose: [0, 1], exact: true, pick: [-6.5, 1.2], length: 3.4 },
  'weapons/cruise': { src: 'missiles', nose: [0, 1], exact: true, pick: [-19.5, -7], length: 4.6 },
  'weapons/medium': { src: 'missiles', nose: [0, 1], exact: true, pick: [-28.8, -20.5], length: 3.66, grade: { sat: 0.1, gain: 1.5 } },
};

// A name is skipped when its source file is not in <source-dir>.
const [dir, ...only] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
page.on('console', (m) => m.text().startsWith('lid') && console.log(m.text()));
page.on('pageerror', (e) => console.log('page error', e.message));
await page.goto('http://127.0.0.1:5173/tools/bake/bake.html');
await page.waitForFunction('window.ready');
for (const [name, cfg] of Object.entries(MODELS)) {
  if ((only.length && !only.includes(name)) || !fs.existsSync(path.join(dir, cfg.src + '.glb'))) continue;
  const src = '/' + path.relative(process.cwd(), path.join(dir, cfg.src + '.glb'));
  const { b64, info } = await page.evaluate(([u, c]) => window.bake(u, c), [src, cfg]);
  const out = path.join('public/models', name + '.glb');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  console.log(name, (fs.statSync(out).size / 1e6).toFixed(1) + 'MB', JSON.stringify(info));
}
await browser.close();
