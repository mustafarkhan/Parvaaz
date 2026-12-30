import { StructureType, TheaterId, WarTheaterId } from '../types/sim';
import { BaseSite, findBaseSite, valleySite } from './BaseSite';
import { WAR_TOWNS } from '../data/warTowns';
import { REAL_TERRAIN_SAMPLES, REAL_TERRAIN_SIZE_M } from './TerrainGrid';

/** Something worth a strike of its own, away from the enemy's air base. */
export interface TargetSite {
  type: StructureType;
  /** The nearest town on the real map. The site itself, its plan and its guards are made up. */
  town?: string;
  x: number;
  z: number;
  groundM: number;
  headingDeg: number;
}

/** Where the two sides live. Each theatre is wide enough that a jet needs minutes, not seconds, to cross it. */
export interface BattleLayout {
  /** Where the player's side starts from: the air base, the carrier when there is one, or a station over their own fleet. */
  home: { x: number; z: number };
  homeBase: BaseSite;
  homeName: string;
  carrier: { x: number; z: number } | null;
  enemyBase: BaseSite;
  enemyName: string;
  /** Power station, refinery, silo and so on, around the enemy base. */
  sites: TargetSite[];
  /** Compass direction from home to the enemy base, and how far it is. */
  axisDeg: number;
  distanceM: number;
  /** Where the enemy's land and sea forces are measured from, as a distance from home along the axis. */
  frontM: number;
  /** Open sea for submarines and fleets. */
  sea: boolean;
}

type Height = (x: number, z: number) => number;

/** Where to look for level ground, or with a take-off direction the exact place of the runway. */
type Place = [x: number, z: number, headingDeg?: number];

interface Region {
  home: Place;
  homeName: string;
  enemy: Place;
  enemyName: string;
  carrier: [number, number] | null;
  enemyDepthM: number;
  /** Where sorties from the other side start, over their own fleet, and how far out the enemy meets them there. */
  otherStation?: { at: [number, number]; enemyDepthM: number };
  station?: [number, number];
}

const REGIONS: Record<TheaterId, Region> = {
  alpine: { home: [21500, 10000], homeName: 'EAGLE VALLEY', enemy: [-26500, -12500], enemyName: 'GRANITE FIELD', carrier: null, enemyDepthM: 15000 },
  canyon: { home: [27000, 16500], homeName: 'MESA BASE', enemy: [-21000, -5500], enemyName: 'RED DUST FIELD', carrier: null, enemyDepthM: 15000 },
  // Tinian is the home island, Saipan the enemy's. The carrier keeps well out to the south-east.
  pacific: { home: [-20500, 17000], homeName: 'TINIAN BASE', enemy: [-9000, -13000], enemyName: 'SAIPAN FIELD', carrier: [12000, 27500], enemyDepthM: 23000 },
  // As India flies them. Pakistan starts from the other end.
  poonch: { home: [21500, 20000], homeName: 'RAJOURI FIELD', enemy: [-21000, -18500], enemyName: 'RAWALAKOT FIELD', carrier: null, enemyDepthM: 15000 },
  sialkot: { home: [22300, -8570], homeName: 'JAMMU FIELD', enemy: [-22100, 8500], enemyName: 'SIALKOT FIELD', carrier: null, enemyDepthM: 15000 },
  thar: { home: [20000, 15000], homeName: 'LONGEWALA FIELD', enemy: [-24000, -21500], enemyName: 'RETI FIELD', carrier: null, enemyDepthM: 15000 },
  sircreek: { home: [25500, 8000], homeName: 'KORI CREEK BASE', enemy: [-21000, -26500], enemyName: 'INDUS DELTA BASE', carrier: [2000, 26000], enemyDepthM: 23000, otherStation: { at: [-21000, -2000], enemyDepthM: 35000 } },
  // Srinagar's own airfield, and Haveli across the Line of Control. That side is all ridges, so its strip lies in a valley chosen by hand.
  kashmir: { home: [28000, -1500], homeName: 'SRINAGAR AIR BASE', enemy: [-22100, 4500, 230], enemyName: 'HAVELI STRIP', carrier: null, enemyDepthM: 15000 },
  kargil: { home: [19000, 4000], homeName: 'KARGIL AIRFIELD', enemy: [-14000, -25500], enemyName: 'OLDING STRIP', carrier: null, enemyDepthM: 15000 },
  lahore: { home: [18700, -12200], homeName: 'AMRITSAR AIRFIELD', enemy: [-18600, 8700], enemyName: 'LAHORE AIRFIELD', carrier: null, enemyDepthM: 15000 },
  // Around the capitals and on the other side's coast an attacker needs ground to start from. Those forward strips are made up.
  islamabad: { home: [27000, -21000], homeName: 'FORWARD STRIP MURREE', enemy: [-7500, 7000], enemyName: 'NUR KHAN AIR BASE', carrier: null, enemyDepthM: 15000 },
  delhi: { home: [20300, -9700], homeName: 'HINDON AIR BASE', enemy: [-26000, 14000], enemyName: 'FORWARD STRIP JHAJJAR', carrier: null, enemyDepthM: 15000 },
  mumbai: { home: [7200, -15400], homeName: 'SANTACRUZ AIRFIELD', enemy: [10500, 27000], enemyName: 'FORWARD STRIP ALIBAG', carrier: [-20000, -20000], enemyDepthM: 23000, otherStation: { at: [-24000, 24000], enemyDepthM: 25000 } },
  // Mangla's own airfield below the great dam, and a strip across the Line of Control in the first hills.
  jhelum: { home: [25500, -16500], homeName: 'NAUSHERA STRIP', enemy: [-27000, 2500], enemyName: 'MANGLA AIRFIELD', carrier: null, enemyDepthM: 15000 },
  sutlej: { home: [23500, 9000], homeName: 'SRI GANGANAGAR STRIP', enemy: [-27000, -7000], enemyName: 'BAHAWALNAGAR AIRFIELD', carrier: null, enemyDepthM: 15000 },
  karachi: { home: [28500, 6500], homeName: 'FORWARD STRIP GHARO', enemy: [-16300, -10400], enemyName: 'MASROOR AIR BASE', carrier: [8000, 27500], enemyDepthM: 23000 },
};
export const WAR_THEATERS: WarTheaterId[] = ['kargil', 'kashmir', 'poonch', 'islamabad', 'jhelum', 'sialkot', 'lahore', 'sutlej', 'delhi', 'thar', 'karachi', 'sircreek', 'mumbai'];
/** Theatres with open sea, for ships and submarines. */
export const isSeaTheater = (id: TheaterId): boolean => id === 'pacific' || id === 'sircreek' || id === 'mumbai' || id === 'karachi';
export const isWarTheater = (id: TheaterId): id is WarTheaterId => (WAR_THEATERS as TheaterId[]).includes(id);

/** The same land with the bases swapped. The carrier is India's: Pakistan has none and flies from the shore. */
function fromOtherSide(r: Region): Region {
  return { ...r, home: r.enemy, homeName: r.enemyName, enemy: r.home, enemyName: r.homeName, carrier: null, station: r.otherStation?.at, enemyDepthM: r.otherStation?.enemyDepthM ?? r.enemyDepthM };
}
const SEARCH_M = 2500;
const DEG = Math.PI / 180;

/** Half width and half length of the levelled ground of an air base, and how far its edges run out. */
export const BASE_PAD = { halfX: 245, halfZ: 1080, runOutM: 420 };
const SITE_PAD = { half: 130, runOutM: 200 };
const SITE_TYPES: StructureType[] = ['command', 'power', 'refinery', 'silo', 'uplink', 'underground'];

export function battleLayout(id: TheaterId, height: Height, waterLevelM: number, swapped = false): BattleLayout {
  const r = swapped ? fromOtherSide(REGIONS[id]) : REGIONS[id];
  const site = ([x, z, headingDeg]: Place): BaseSite => (headingDeg === undefined ? findBaseSite(height, waterLevelM, [x, z], SEARCH_M) : valleySite(height, x, z, headingDeg));
  const homeBase = site(r.home);
  const enemyBase = site(r.enemy);
  const carrier = r.carrier ? { x: r.carrier[0], z: r.carrier[1] } : null;
  const home = carrier ?? (r.station ? { x: r.station[0], z: r.station[1] } : null) ?? { x: homeBase.x, z: homeBase.z };
  const dx = enemyBase.x - home.x;
  const dz = enemyBase.z - home.z;
  const distanceM = Math.hypot(dx, dz);
  return {
    home, homeBase, homeName: r.homeName, carrier, enemyBase, enemyName: r.enemyName,
    sites: findSites(height, waterLevelM, enemyBase).map((s) => ({ ...s, town: townNear(id, s.x, s.z) })),
    axisDeg: ((Math.atan2(dx, -dz) / DEG) + 360) % 360, distanceM, frontM: distanceM - r.enemyDepthM,
    sea: isSeaTheater(id),
  };
}

/** The town a place on one of the real fronts would be named after. */
function townNear(id: TheaterId, x: number, z: number): string | undefined {
  let best: string | undefined;
  let least = 14000;
  for (const [name, tx, tz] of isWarTheater(id) ? WAR_TOWNS[id] : []) {
    const d = Math.hypot(tx - x, tz - z);
    if (d < least) [best, least] = [name, d];
  }
  return best;
}

/** Spreads the targets over the most level ground around the enemy base, clear of its runway's approaches. */
function findSites(height: Height, waterLevelM: number, base: BaseSite): TargetSite[] {
  const spots: Array<{ x: number; z: number; score: number; groundM: number }> = [];
  const h = base.headingDeg * DEG;
  for (let x = base.x - 12000; x <= base.x + 12000; x += 500) {
    for (let z = base.z - 12000; z <= base.z + 12000; z += 500) {
      const away = Math.hypot(x - base.x, z - base.z);
      const aside = Math.abs((x - base.x) * Math.cos(h) + (z - base.z) * Math.sin(h));
      if (away < 2600 || away > 12000 || aside < 1000) continue;
      // Only the measured ground can be levelled, and only it is on the map.
      if (Math.max(Math.abs(x), Math.abs(z)) > REAL_TERRAIN_SIZE_M / 2 - 1500) continue;
      let lo = Infinity;
      let hi = -Infinity;
      let sum = 0;
      for (let k = 0; k < 17; k++) {
        const r = k === 0 ? 0 : k < 9 ? 90 : 190;
        const y = height(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r);
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
        sum += y;
      }
      if (lo < waterLevelM + 5) continue;
      spots.push({ x, z, groundM: sum / 17, score: hi - lo + away / 400 });
    }
  }
  spots.sort((a, b) => a.score - b.score);
  const found: TargetSite[] = [];
  for (const apart of [2600, 1500, 800]) {
    for (const s of spots) {
      if (found.length >= SITE_TYPES.length) return found;
      if (found.some((f) => Math.hypot(f.x - s.x, f.z - s.z) < apart)) continue;
      found.push({ type: SITE_TYPES[found.length], x: s.x, z: s.z, groundM: s.groundM, headingDeg: Math.round((Math.atan2(base.x - s.x, s.z - base.z) / DEG + 360) % 360) });
    }
  }
  return found;
}

/** Levels the measured ground under both air bases and every target, so buildings stand on it and jets can taxi. */
export function levelGround(heights: Float32Array, layout: BattleLayout): void {
  for (const b of [layout.homeBase, layout.enemyBase]) level(heights, b.x, b.z, b.headingDeg, BASE_PAD.halfX, BASE_PAD.halfZ, BASE_PAD.runOutM, b.groundM);
  for (const s of layout.sites) level(heights, s.x, s.z, 0, SITE_PAD.half, SITE_PAD.half, SITE_PAD.runOutM, s.groundM);
}

function level(heights: Float32Array, cx: number, cz: number, headingDeg: number, halfX: number, halfZ: number, runOutM: number, groundM: number): void {
  const n = REAL_TERRAIN_SAMPLES;
  const step = REAL_TERRAIN_SIZE_M / n;
  const c = Math.cos(headingDeg * DEG);
  const s = Math.sin(headingDeg * DEG);
  const reach = Math.hypot(halfX, halfZ) + runOutM;
  const index = (m: number): number => Math.round(m / step + n / 2 - 0.5);
  for (let iz = Math.max(0, index(cz - reach)); iz <= Math.min(n - 1, index(cz + reach)); iz++) {
    for (let ix = Math.max(0, index(cx - reach)); ix <= Math.min(n - 1, index(cx + reach)); ix++) {
      const dx = (ix + 0.5 - n / 2) * step - cx;
      const dz = (iz + 0.5 - n / 2) * step - cz;
      const out = Math.hypot(Math.max(0, Math.abs(dx * c + dz * s) - halfX), Math.max(0, Math.abs(dz * c - dx * s) - halfZ)) / runOutM;
      if (out >= 1) continue;
      const i = iz * n + ix;
      heights[i] = groundM + (heights[i] - groundM) * out * out * (3 - 2 * out);
    }
  }
}
