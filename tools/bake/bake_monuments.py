"""Where the monuments stand on the India vs Pakistan maps: src/data/monuments.ts.

Usage: python3 tools/bake/bake_monuments.py      (after tools/models/build.py)
Places and directions: outlines of the buildings in Overture Maps (OpenStreetMap contributors, ODbL) and the coordinates in
their Wikipedia articles. These are world-famous sights, so unlike military places they are not rounded.
"""
import json, math, os, struct
from south_asia_theatres import THEATRES

# model: (theatre, name on the map, who runs the place, latitude, longitude, the way its front looks)
PLACES = {
    'faisal_mosque': ('islamabad', 'FAISAL MOSQUE', 'pakistan', 33.72975, 73.0374, 75),
    'pakistan_monument': ('islamabad', 'PAKISTAN MONUMENT', 'pakistan', 33.69338, 73.06835, 130),
    'parliament_islamabad': ('islamabad', 'PARLIAMENT HOUSE', 'pakistan', 33.73015, 73.09697, 238),
    'supreme_court_islamabad': ('islamabad', 'SUPREME COURT', 'pakistan', 33.72782, 73.09845, 238),
    'aiwan_e_sadr': ('islamabad', 'AIWAN-E-SADR', 'pakistan', 33.73204, 73.09827, 238),
    'centaurus': ('islamabad', 'THE CENTAURUS', 'pakistan', 33.70789, 73.04987, 148),
    'badshahi_mosque': ('lahore', 'BADSHAHI MOSQUE', 'pakistan', 31.58809, 74.30995, 79),
    'minar_e_pakistan': ('lahore', 'MINAR-E-PAKISTAN', 'pakistan', 31.5925, 74.3095, 170),
    'wazir_khan_mosque': ('lahore', 'WAZIR KHAN MOSQUE', 'pakistan', 31.58321, 74.32361, 90),
    'jahangir_tomb': ('lahore', "JAHANGIR'S TOMB", 'pakistan', 31.62258, 74.30315, 270),
    'lahore_fort': ('lahore', 'LAHORE FORT', 'pakistan', 31.58853, 74.31262, 259),
    'wagah_gate': ('lahore', 'WAGAH-ATTARI GATE', 'both', 31.60463, 74.57309, 83),
    'golden_temple': ('lahore', 'GOLDEN TEMPLE', 'india', 31.619967, 74.876541, 302.5),
    'durgiana_temple': ('lahore', 'DURGIANA TEMPLE', 'india', 31.62722, 74.867418, 315),
    'khalsa_college': ('lahore', 'KHALSA COLLEGE', 'india', 31.633879, 74.835608, 181),
    'jallianwala_bagh': ('lahore', 'JALLIANWALA BAGH', 'india', 31.620552, 74.880317, 0),
    'mazar_e_quaid': ('karachi', 'MAZAR-E-QUAID', 'pakistan', 24.87536, 67.04077, 262),
    'habib_bank_plaza': ('karachi', 'HABIB BANK PLAZA', 'pakistan', 24.84989, 67.0055, 354),
    'teen_talwar': ('karachi', 'TEEN TALWAR', 'pakistan', 24.83383, 67.0337, 160),
    'mohatta_palace': ('karachi', 'MOHATTA PALACE', 'pakistan', 24.81427, 67.03266, 72),
    'frere_hall': ('karachi', 'FRERE HALL', 'pakistan', 24.84748, 67.03291, 153),
    'empress_market': ('karachi', 'EMPRESS MARKET', 'pakistan', 24.86253, 67.02951, 152),
    'masjid_e_tooba': ('karachi', 'MASJID-E-TOOBA', 'pakistan', 24.84329, 67.05414, 258),
    'kmc_building': ('karachi', 'KARACHI MUNICIPAL BUILDING', 'pakistan', 24.85555, 67.00762, 151),
    'port_trust_karachi': ('karachi', 'KARACHI PORT TRUST', 'pakistan', 24.84733, 66.9931, 105),
    'st_patricks_cathedral': ('karachi', "ST PATRICK'S CATHEDRAL", 'pakistan', 24.86189, 67.03502, 245),
    'bahria_icon': ('karachi', 'BAHRIA ICON TOWER', 'pakistan', 24.81163, 67.02866, 46),
    'clock_tower_sialkot': ('sialkot', 'CLOCK TOWER, SIALKOT', 'pakistan', 32.516128, 74.556312, 0),
    'sialkot_cathedral': ('sialkot', 'HOLY TRINITY CATHEDRAL', 'pakistan', 32.520181, 74.564274, 6),
    'teja_singh_temple': ('sialkot', 'TEJA SINGH TEMPLE', 'pakistan', 32.490865, 74.545025, 180),
    'bahu_fort': ('sialkot', 'BAHU FORT', 'india', 32.72613, 74.88026, 288),
    'raghunath_temple': ('sialkot', 'RAGHUNATH TEMPLE', 'india', 32.73046, 74.86196, 205),
    'mangla_fort': ('jhelum', 'MANGLA FORT', 'pakistan', 33.1105, 73.64733, 180),
    'poonch_fort': ('poonch', 'POONCH FORT', 'india', 33.76759, 74.0905, 180),
    'clock_tower_srinagar': ('kashmir', 'LAL CHOWK, SRINAGAR', 'india', 34.07127, 74.81061, 62),
    'hazratbal': ('kashmir', 'HAZRATBAL SHRINE', 'india', 34.128994, 74.842528, 73.4),
    'shankaracharya': ('kashmir', 'SHANKARACHARYA TEMPLE', 'india', 34.078963, 74.843601, 90),
    'jamia_masjid_srinagar': ('kashmir', 'JAMIA MASJID, SRINAGAR', 'india', 34.098454, 74.809661, 149.8),
    'khanqah_e_moula': ('kashmir', 'KHANQAH-E-MOULA', 'india', 34.091291, 74.807852, 90),
    'hari_parbat': ('kashmir', 'HARI PARBAT FORT', 'india', 34.105823, 74.816226, 0),
    'charar_e_sharif': ('kashmir', 'CHARAR-E-SHARIF', 'india', 33.86242, 74.76688, 75),
    'kargil_memorial': ('kargil', 'KARGIL WAR MEMORIAL', 'india', 34.43402, 75.80769, 0),
    'longewala_memorial': ('thar', 'LONGEWALA WAR MEMORIAL', 'india', 27.52339, 70.15608, 90),
    'koteshwar_temple': ('sircreek', 'KOTESHWAR TEMPLE', 'india', 23.68772, 68.52767, 100),
    'india_gate': ('delhi', 'INDIA GATE', 'india', 28.61293, 77.22949, 92),
    'red_fort': ('delhi', 'RED FORT', 'india', 28.6559, 77.23873, 272),
    'qutub_minar': ('delhi', 'QUTUB MINAR', 'india', 28.52442, 77.18545, 0),
    'lotus_temple': ('delhi', 'LOTUS TEMPLE', 'india', 28.55336, 77.25862, 57),
    'rashtrapati_bhavan': ('delhi', 'RASHTRAPATI BHAVAN', 'india', 28.61433, 77.19963, 94),
    'south_block': ('delhi', 'SOUTH BLOCK', 'india', 28.61406, 77.20584, 94),
    'north_block': ('delhi', 'NORTH BLOCK', 'india', 28.61406, 77.20584, 94),
    'old_parliament': ('delhi', 'OLD PARLIAMENT HOUSE', 'india', 28.61717, 77.20815, 94),
    'new_parliament': ('delhi', 'PARLIAMENT HOUSE', 'india', 28.6171, 77.20998, 94),
    'jama_masjid_delhi': ('delhi', 'JAMA MASJID', 'india', 28.65069, 77.23338, 85),
    'humayuns_tomb': ('delhi', "HUMAYUN'S TOMB", 'india', 28.59329, 77.25065, 269),
    'akshardham': ('delhi', 'AKSHARDHAM', 'india', 28.61253, 77.27734, 151),
    'gateway_of_india': ('mumbai', 'GATEWAY OF INDIA', 'india', 18.92196, 72.83456, 142),
    'taj_hotel': ('mumbai', 'TAJ MAHAL PALACE', 'india', 18.92188, 72.83314, 114),
    'sea_link': ('mumbai', 'BANDRA-WORLI SEA LINK', 'india', 19.0364, 72.8172, 13.3),
    'csmt': ('mumbai', 'CHHATRAPATI SHIVAJI TERMINUS', 'india', 18.93992, 72.836, 264),
    'bombay_high_court': ('mumbai', 'BOMBAY HIGH COURT', 'india', 18.93109, 72.83035, 278),
    'rajabai_tower': ('mumbai', 'RAJABAI CLOCK TOWER', 'india', 18.9297, 72.8301, 278),
    'haji_ali': ('mumbai', 'HAJI ALI DARGAH', 'india', 18.98274, 72.80889, 0),
    'mumbai_city_hall': ('mumbai', 'MUMBAI CITY HALL', 'india', 18.94068, 72.83428, 148),
    'prince_of_wales_museum': ('mumbai', 'CSMVS MUSEUM', 'india', 18.92689, 72.83265, 219),
    'antilia': ('mumbai', 'ANTILIA', 'india', 18.96808, 72.80959, 298),
}


# Its straight part: houses keep clear of that, and not of the whole box around its bend. Haji Ali without its causeway.
PLOTS = {'gateway_of_india': [-93, 78, -35, 168, 26], 'sea_link': [-28, 28, -300, 2250, 126], 'haji_ali': [-38, 68, -60, 124, 32]}
# Only this part is cleared of mapped houses: the rest of the fort stands among its own.
BARE = {'lahore_fort': [-32, 32, -16, 26]}
# Height of the quay above the sea, for those on the waterfront. The ground behind is cut down to it.
QUAYS = {'gateway_of_india': 4.5, 'taj_hotel': 4.5, 'haji_ali': 3.5}

# On a hilltop that keeps its shape: the model has deep foundations and follows the slope by itself
HILLTOPS = ('hari_parbat', 'shankaracharya')


def bounds(name):
    if name in PLOTS:
        return PLOTS[name]
    b = open(os.path.join('public/models/monuments', name + '.glb'), 'rb').read()
    j = json.loads(b[20:20 + struct.unpack('<I', b[12:16])[0]])
    lo, hi = [1e9] * 3, [-1e9] * 3
    for m in j['meshes']:
        for p in m['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            lo, hi = [min(x, y) for x, y in zip(lo, a['min'])], [max(x, y) for x, y in zip(hi, a['max'])]
    return [round(v) for v in (lo[0], hi[0], lo[2], hi[2], hi[1])]


out = {}
for model, (theatre, name, side, lat, lon, faces) in PLACES.items():
    la, lo, _ = THEATRES[theatre]
    x, z = (lon - lo) * 111320 * math.cos(math.radians(la)), (la - lat) * 111132
    x0, x1, z0, z1, top = bounds(model)
    out.setdefault(theatre, []).append(f"    {{ model: '{model}', name: {json.dumps(name)}, side: '{side}', x: {x:.0f}, z: {z:.0f}, facesDeg: {faces}, plot: [{x0}, {x1}, {z0}, {z1}], topM: {top}{f', quayM: {QUAYS[model]}' if model in QUAYS else ''}{', hilltop: true' if model in HILLTOPS else ''}{f', bare: {BARE[model]}' if model in BARE else ''} }},")
with open('src/data/monuments.ts', 'w') as g:
    g.write("""import type { TheaterId, WarSide } from '../types/sim';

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
""")
    for k, v in out.items():
        g.write(f"  {k}: [\n" + '\n'.join(v) + "\n  ],\n")
    g.write("""};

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
""")
print(sum(map(len, out.values())), 'monuments')
