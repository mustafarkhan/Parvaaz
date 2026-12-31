import type { TheaterId, WarSide } from '../types/sim';

/**
 * Made by tools/bake/bake_monuments.py. Famous sights at their real places, from Overture Maps and OpenStreetMap (ODbL).
 * They are there to know a city by. Nothing in the game may be aimed at them, and no unit stands on them.
 */
export interface Monument {
  /** public/models/monuments/<model>.glb */
  model: string;
  name: string;
  side: WarSide | 'both';
  /** Metres east and south of the middle of the map. */
  x: number;
  z: number;
  facesDeg: number;
  /** What it covers in its own axes: x from, x to, z from, z to. The front is towards -z. */
  plot: [number, number, number, number];
  topM: number;
  /** On the waterfront: how high the quay is above the sea. */
  quayM?: number;
  /** It stands on a hill that is not to be levelled. */
  hilltop?: boolean;
  /** The part of the plot without mapped houses, if not all of it. */
  bare?: [number, number, number, number];
}

export const MONUMENTS: Partial<Record<TheaterId, Monument[]>> = {
  islamabad: [
    { model: 'faisal_mosque', name: "FAISAL MOSQUE", side: 'pakistan', x: -13210, z: -5529, facesDeg: 75, plot: [-79, 114, -205, 80], topM: 90 },
    { model: 'pakistan_monument', name: "PAKISTAN MONUMENT", side: 'pakistan', x: -10343, z: -1487, facesDeg: 130, plot: [-62, 62, -150, 77], topM: 28 },
    { model: 'parliament_islamabad', name: "PARLIAMENT HOUSE", side: 'pakistan', x: -7691, z: -5573, facesDeg: 238, plot: [-61, 61, -75, 60], topM: 49 },
    { model: 'supreme_court_islamabad', name: "SUPREME COURT", side: 'pakistan', x: -7554, z: -5314, facesDeg: 238, plot: [-68, 65, -90, 95], topM: 50 },
    { model: 'aiwan_e_sadr', name: "AIWAN-E-SADR", side: 'pakistan', x: -7571, z: -5783, facesDeg: 238, plot: [-96, 96, -52, 52], topM: 61 },
    { model: 'centaurus', name: "THE CENTAURUS", side: 'pakistan', x: -12055, z: -3099, facesDeg: 148, plot: [-92, 92, -42, 42], topM: 110 },
  ],
  lahore: [
    { model: 'badshahi_mosque', name: "BADSHAHI MOSQUE", side: 'pakistan', x: -27501, z: 1324, facesDeg: 79, plot: [-94, 95, -133, 74], topM: 65 },
    { model: 'minar_e_pakistan', name: "MINAR-E-PAKISTAN", side: 'pakistan', x: -27544, z: 833, facesDeg: 170, plot: [-48, 48, -48, 48], topM: 70 },
    { model: 'wazir_khan_mosque', name: "WAZIR KHAN MOSQUE", side: 'pakistan', x: -26206, z: 1866, facesDeg: 90, plot: [-26, 26, -45, 42], topM: 35 },
    { model: 'jahangir_tomb', name: "JAHANGIR'S TOMB", side: 'pakistan', x: -28146, z: -2509, facesDeg: 270, plot: [-50, 50, -50, 50], topM: 34 },
    { model: 'lahore_fort', name: "LAHORE FORT", side: 'pakistan', x: -27248, z: 1275, facesDeg: 259, plot: [-341, 201, -52, 478], topM: 32, bare: [-32, 32, -16, 26] },
    { model: 'wagah_gate', name: "WAGAH-ATTARI GATE", side: 'both', x: -2551, z: -515, facesDeg: 83, plot: [-52, 81, -123, 123], topM: 125 },
    { model: 'golden_temple', name: "GOLDEN TEMPLE", side: 'india', x: 26220, z: -2219, facesDeg: 302.5, plot: [-110, 111, -168, 134], topM: 44 },
    { model: 'durgiana_temple', name: "DURGIANA TEMPLE", side: 'india', x: 25355, z: -3025, facesDeg: 315, plot: [-89, 93, -111, 71], topM: 21 },
    { model: 'khalsa_college', name: "KHALSA COLLEGE", side: 'india', x: 22339, z: -3765, facesDeg: 181, plot: [-75, 82, -26, 99], topM: 36 },
    { model: 'jallianwala_bagh', name: "JALLIANWALA BAGH", side: 'india', x: 26578, z: -2284, facesDeg: 0, plot: [-105, 104, -87, 91], topM: 15 },
  ],
  karachi: [
    { model: 'mazar_e_quaid', name: "MAZAR-E-QUAID", side: 'pakistan', x: -5985, z: -8375, facesDeg: 262, plot: [-86, 86, -237, 74], topM: 47 },
    { model: 'habib_bank_plaza', name: "HABIB BANK PLAZA", side: 'pakistan', x: -9550, z: -5544, facesDeg: 354, plot: [-24, 24, -24, 24], topM: 112 },
    { model: 'teen_talwar', name: "TEEN TALWAR", side: 'pakistan', x: -6700, z: -3760, facesDeg: 160, plot: [-9, 9, -9, 9], topM: 26 },
    { model: 'mohatta_palace', name: "MOHATTA PALACE", side: 'pakistan', x: -6805, z: -1586, facesDeg: 72, plot: [-20, 20, -19, 14], topM: 26 },
    { model: 'frere_hall', name: "FRERE HALL", side: 'pakistan', x: -6780, z: -5277, facesDeg: 153, plot: [-7, 26, -18, 21], topM: 35 },
    { model: 'empress_market', name: "EMPRESS MARKET", side: 'pakistan', x: -7123, z: -6949, facesDeg: 152, plot: [-40, 39, -38, 33], topM: 43 },
    { model: 'masjid_e_tooba', name: "MASJID-E-TOOBA", side: 'pakistan', x: -4634, z: -4811, facesDeg: 258, plot: [-51, 44, -63, 44], topM: 37 },
    { model: 'kmc_building', name: "KARACHI MUNICIPAL BUILDING", side: 'pakistan', x: -9335, z: -6173, facesDeg: 151, plot: [-50, 44, -23, 32], topM: 49 },
    { model: 'port_trust_karachi', name: "KARACHI PORT TRUST", side: 'pakistan', x: -10803, z: -5260, facesDeg: 105, plot: [-59, 69, -27, 32], topM: 45 },
    { model: 'st_patricks_cathedral', name: "ST PATRICK'S CATHEDRAL", side: 'pakistan', x: -6566, z: -6878, facesDeg: 245, plot: [-14, 13, -64, 23], topM: 32 },
    { model: 'bahria_icon', name: "BAHRIA ICON TOWER", side: 'pakistan', x: -7209, z: -1292, facesDeg: 46, plot: [-28, 79, -28, 38], topM: 286 },
  ],
  sialkot: [
    { model: 'clock_tower_sialkot', name: "CLOCK TOWER, SIALKOT", side: 'pakistan', x: -4097, z: 10654, facesDeg: 0, plot: [-8, 8, -8, 8], topM: 29 },
    { model: 'sialkot_cathedral', name: "HOLY TRINITY CATHEDRAL", side: 'pakistan', x: -3350, z: 10204, facesDeg: 6, plot: [-29, 29, -15, 13], topM: 39 },
    { model: 'teja_singh_temple', name: "TEJA SINGH TEMPLE", side: 'pakistan', x: -5155, z: 13462, facesDeg: 180, plot: [-12, 12, -21, 13], topM: 26 },
    { model: 'bahu_fort', name: "BAHU FORT", side: 'india', x: 26280, z: -12683, facesDeg: 288, plot: [-74, 66, -68, 71], topM: 22 },
    { model: 'raghunath_temple', name: "RAGHUNATH TEMPLE", side: 'india', x: 24564, z: -13165, facesDeg: 205, plot: [-31, 31, -33, 31], topM: 34 },
  ],
  jhelum: [
    { model: 'mangla_fort', name: "MANGLA FORT", side: 'pakistan', x: -30118, z: -10057, facesDeg: 180, plot: [-81, 81, -52, 51], topM: 33 },
  ],
  poonch: [
    { model: 'poonch_fort', name: "POONCH FORT", side: 'india', x: 3754, z: -16402, facesDeg: 180, plot: [-58, 58, -49, 49], topM: 23 },
  ],
  kashmir: [
    { model: 'clock_tower_srinagar', name: "LAL CHOWK, SRINAGAR", side: 'india', x: 25442, z: -10143, facesDeg: 62, plot: [-6, 6, -6, 6], topM: 28 },
    { model: 'hazratbal', name: "HAZRATBAL SHRINE", side: 'india', x: 28388, z: -16558, facesDeg: 73.4, plot: [-51, 52, -29, 22], topM: 42 },
    { model: 'shankaracharya', name: "SHANKARACHARYA TEMPLE", side: 'india', x: 28487, z: -10998, facesDeg: 90, plot: [-25, 24, -20, 27], topM: 24, hilltop: true },
    { model: 'jamia_masjid_srinagar', name: "JAMIA MASJID, SRINAGAR", side: 'india', x: 25354, z: -13164, facesDeg: 149.8, plot: [-61, 60, -62, 60], topM: 40 },
    { model: 'khanqah_e_moula', name: "KHANQAH-E-MOULA", side: 'india', x: 25187, z: -12368, facesDeg: 90, plot: [-18, 18, -20, 18], topM: 40 },
    { model: 'hari_parbat', name: "HARI PARBAT FORT", side: 'india', x: 25960, z: -13983, facesDeg: 0, plot: [-80, 62, -135, 111], topM: 20, hilltop: true },
    { model: 'charar_e_sharif', name: "CHARAR-E-SHARIF", side: 'india', x: 21405, z: 13067, facesDeg: 75, plot: [-27, 33, -34, 24], topM: 38 },
  ],
  kargil: [
    { model: 'kargil_memorial', name: "KARGIL WAR MEMORIAL", side: 'india', x: -13046, z: 14000, facesDeg: 0, plot: [-60, 60, -105, 65], topM: 31 },
  ],
  thar: [
    { model: 'longewala_memorial', name: "LONGEWALA WAR MEMORIAL", side: 'india', x: -1375, z: -8156, facesDeg: 90, plot: [-55, 55, -45, 45], topM: 27 },
  ],
  sircreek: [
    { model: 'koteshwar_temple', name: "KOTESHWAR TEMPLE", side: 'india', x: 21197, z: -18639, facesDeg: 100, plot: [-23, 23, -37, 37], topM: 31 },
  ],
  delhi: [
    { model: 'india_gate', name: "INDIA GATE", side: 'india', x: 7768, z: 786, facesDeg: 92, plot: [-20, 20, -161, 15], topM: 42 },
    { model: 'red_fort', name: "RED FORT", side: 'india', x: 8671, z: -3990, facesDeg: 272, plot: [-427, 533, -66, 496], topM: 41 },
    { model: 'qutub_minar', name: "QUTUB MINAR", side: 'india', x: 3464, z: 10622, facesDeg: 0, plot: [-116, 11, -166, 72], topM: 73 },
    { model: 'lotus_temple', name: "LOTUS TEMPLE", side: 'india', x: 10614, z: 7406, facesDeg: 57, plot: [-68, 68, -65, 69], topM: 35 },
    { model: 'rashtrapati_bhavan', name: "RASHTRAPATI BHAVAN", side: 'india', x: 4850, z: 630, facesDeg: 94, plot: [-106, 97, -218, 96], topM: 66 },
    { model: 'south_block', name: "SOUTH BLOCK", side: 'india', x: 5457, z: 660, facesDeg: 94, plot: [42, 195, -171, 193], topM: 59 },
    { model: 'north_block', name: "NORTH BLOCK", side: 'india', x: 5457, z: 660, facesDeg: 94, plot: [-195, -42, -171, 193], topM: 59 },
    { model: 'old_parliament', name: "OLD PARLIAMENT HOUSE", side: 'india', x: 5682, z: 315, facesDeg: 94, plot: [-90, 90, -99, 90], topM: 43 },
    { model: 'new_parliament', name: "PARLIAMENT HOUSE", side: 'india', x: 5861, z: 322, facesDeg: 94, plot: [-98, 98, -113, 73], topM: 39 },
    { model: 'jama_masjid_delhi', name: "JAMA MASJID", side: 'india', x: 8148, z: -3411, facesDeg: 85, plot: [-77, 77, -86, 56], topM: 55 },
    { model: 'humayuns_tomb', name: "HUMAYUN'S TOMB", side: 'india', x: 9835, z: 2968, facesDeg: 269, plot: [-56, 56, -56, 56], topM: 52 },
    { model: 'akshardham', name: "AKSHARDHAM", side: 'india', x: 12443, z: 830, facesDeg: 151, plot: [-71, 71, -60, 67], topM: 46 },
  ],
  mumbai: [
    { model: 'gateway_of_india', name: "GATEWAY OF INDIA", side: 'india', x: 3639, z: 3116, facesDeg: 142, plot: [-93, 78, -35, 168], topM: 26, quayM: 4.5 },
    { model: 'taj_hotel', name: "TAJ MAHAL PALACE", side: 'india', x: 3489, z: 3125, facesDeg: 114, plot: [-79, 80, -35, 46], topM: 80, quayM: 4.5 },
    { model: 'sea_link', name: "BANDRA-WORLI SEA LINK", side: 'india', x: 1811, z: -9602, facesDeg: 13.3, plot: [-28, 28, -300, 2250], topM: 126 },
    { model: 'csmt', name: "CHHATRAPATI SHIVAJI TERMINUS", side: 'india', x: 3790, z: 1120, facesDeg: 264, plot: [-55, 55, -102, 111], topM: 59 },
    { model: 'bombay_high_court', name: "BOMBAY HIGH COURT", side: 'india', x: 3195, z: 2102, facesDeg: 278, plot: [-78, 85, -32, 35], topM: 48 },
    { model: 'rajabai_tower', name: "RAJABAI CLOCK TOWER", side: 'india', x: 3169, z: 2256, facesDeg: 278, plot: [-22, 31, -12, 21], topM: 85 },
    { model: 'haji_ali', name: "HAJI ALI DARGAH", side: 'india', x: 936, z: -3638, facesDeg: 0, plot: [-38, 68, -60, 124], topM: 32, quayM: 3.5 },
    { model: 'mumbai_city_hall', name: "MUMBAI CITY HALL", side: 'india', x: 3609, z: 1036, facesDeg: 148, plot: [-50, 47, -45, 39], topM: 70 },
    { model: 'prince_of_wales_museum', name: "CSMVS MUSEUM", side: 'india', x: 3438, z: 2568, facesDeg: 219, plot: [-41, 39, -24, 23], topM: 43 },
    { model: 'antilia', name: "ANTILIA", side: 'india', x: 1010, z: -2009, facesDeg: 298, plot: [-35, 33, -29, 28], topM: 171 },
  ],
};

/** Is this point on the grounds of a monument, or within so many metres of them? houses: asked for a mapped house, which may stand on some. */
export function atMonument(id: TheaterId | undefined, x: number, z: number, m = 0, houses = false): boolean {
  return Boolean(id && MONUMENTS[id]?.some((o) => {
    const a = (o.facesDeg * Math.PI) / 180;
    const [dx, dz] = [x - o.x, z - o.z];
    const px = dx * Math.cos(a) + dz * Math.sin(a);
    const pz = dz * Math.cos(a) - dx * Math.sin(a);
    const [x0, x1, z0, z1] = (houses && o.bare) || o.plot;
    return px > x0 - m && px < x1 + m && pz > z0 - m && pz < z1 + m;
  }));
}
