import { StructureType, TheaterId, WarSide, WarTheaterId } from '../types/sim';
import { FRONT_LINE } from '../data/frontLine';
import { atMonument, MONUMENTS } from '../data/monuments';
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
  /** The base lies in its own country, beyond the edge of the map. Nothing of it is drawn, and sorties start in the air. */
  homeAfar: boolean;
  carrier: { x: number; z: number } | null;
  enemyBase: BaseSite;
  enemyName: string;
  enemyAfar: boolean;
  /** Where the enemy comes from: its base, or the edge of the map towards it, or its fleet. */
  enemyFrom: { x: number; z: number };
  theater: TheaterId;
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

/** A country without land on this map: where its own land begins, far outside, and where its jets or ships come onto the map. */
interface Afar {
  afar: [x: number, z: number];
  station: [x: number, z: number];
}

interface Region {
  home: Place | Afar;
  homeName: string;
  enemy: Place | Afar;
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
  poonch: { home: [24600, 26900], homeName: 'RAJOURI AIRPORT', enemy: [-23300, -25600], enemyName: 'RAWALAKOT AIRPORT', carrier: null, enemyDepthM: 15000 },
  sialkot: { home: [22300, -8570], homeName: 'JAMMU AIRPORT', enemy: [-22100, 8500], enemyName: 'SIALKOT AIRPORT', carrier: null, enemyDepthM: 15000 },
  thar: { home: [20000, 15000], homeName: 'RAMGARH FORWARD STRIP', enemy: [-24000, -21500], enemyName: 'DAHARKI FORWARD STRIP', carrier: null, enemyDepthM: 15000 },
  sircreek: { home: [25500, 8000], homeName: 'KORI CREEK FORWARD BASE', enemy: [-21000, -26500], enemyName: 'INDUS DELTA FORWARD BASE', carrier: [2000, 26000], enemyDepthM: 23000, otherStation: { at: [-21000, -2000], enemyDepthM: 35000 } },
  // Srinagar's own airfield, and Haveli across the Line of Control. That side is all ridges, so its strip lies in a valley chosen by hand.
  kashmir: { home: [22000, -1500], homeName: 'SRINAGAR AIR BASE', enemy: [-28100, 4500, 230], enemyName: 'HAVELI FORWARD STRIP', carrier: null, enemyDepthM: 15000 },
  kargil: { home: [19000, 4000], homeName: 'KARGIL AIRPORT', enemy: [-14000, -25500], enemyName: 'GULTARI FORWARD STRIP', carrier: null, enemyDepthM: 15000 },
  lahore: { home: [18700, -12200], homeName: 'AMRITSAR AIRPORT', enemy: [-18600, 8700], enemyName: 'LAHORE AIRPORT', carrier: null, enemyDepthM: 15000 },
  // Around the capitals and on the other side's coast the attacker has no land. It comes from its own country or its fleet.
  islamabad: { home: { afar: [88000, -14000], station: [31500, -10000] }, homeName: 'SRINAGAR AIR BASE', enemy: [-7500, 7000], enemyName: 'NUR KHAN AIR BASE', carrier: null, enemyDepthM: 15000 },
  delhi: { home: [20300, -9700], homeName: 'HINDON AIR BASE', enemy: { afar: [-88000, -60000], station: [-29500, -15000] }, enemyName: 'MUSHAF AIR BASE', carrier: null, enemyDepthM: 15000 },
  mumbai: { home: [7200, -15400], homeName: 'SANTACRUZ AIRPORT', enemy: { afar: [-90000, -60000], station: [-24000, 24000] }, enemyName: 'PAKISTAN FLEET', carrier: [-20000, -20000], enemyDepthM: 16000, otherStation: { at: [-24000, 24000], enemyDepthM: 25000 } },
  // Mangla's own airfield below the great dam, and a strip across the Line of Control in the first hills.
  jhelum: { home: [25500, -16500], homeName: 'NAUSHERA FORWARD STRIP', enemy: [-28500, -3300], enemyName: 'MANGLA AIRPORT', carrier: null, enemyDepthM: 15000 },
  sutlej: { home: [27500, 4000], homeName: 'SRI GANGANAGAR STRIP', enemy: [-28500, -7500], enemyName: 'BAHAWALNAGAR AIRPORT', carrier: null, enemyDepthM: 15000 },
  karachi: { home: { afar: [52000, 76000], station: [8000, 27500] }, homeName: 'INDIAN FLEET', enemy: [-16300, -10400], enemyName: 'MASROOR AIR BASE', carrier: [8000, 27500], enemyDepthM: 23000 },
};
/** Call signs of the real airports, as on any aviation chart (OurAirports, public domain). The forward strips are made up and have none. */
export const AIRPORT_CODES: Record<string, string> = {
  'SRINAGAR AIR BASE': 'VISR', 'JAMMU AIRPORT': 'VIJU', 'SIALKOT AIRPORT': 'OPST', 'RAWALAKOT AIRPORT': 'OPRT', 'RAJOURI AIRPORT': 'RJI', 'KARGIL AIRPORT': 'VI65', 'AMRITSAR AIRPORT': 'VIAR', 'LAHORE AIRPORT': 'OPLA',
  'NUR KHAN AIR BASE': 'OPRN', 'HINDON AIR BASE': 'VIDX', 'MUSHAF AIR BASE': 'OPSR', 'SANTACRUZ AIRPORT': 'VABB', 'MANGLA AIRPORT': 'OPMA', 'BAHAWALNAGAR AIRPORT': 'OPBR', 'MASROOR AIR BASE': 'OPMR',
};
export const WAR_THEATERS: WarTheaterId[] = ['kargil', 'kashmir', 'poonch', 'islamabad', 'jhelum', 'sialkot', 'lahore', 'sutlej', 'delhi', 'thar', 'karachi', 'sircreek', 'mumbai'];
/** Theatres with open sea, for ships and submarines. */
export const isSeaTheater = (id: TheaterId): boolean => id === 'pacific' || id === 'sircreek' || id === 'mumbai' || id === 'karachi';
export const isWarTheater = (id: TheaterId): id is WarTheaterId => (WAR_THEATERS as TheaterId[]).includes(id);

/** The same land with the bases swapped. The carrier is India's: Pakistan has none and flies from the shore. */
function fromOtherSide(r: Region): Region {
  return { ...r, home: r.enemy, homeName: r.enemyName, enemy: r.home, enemyName: r.homeName, carrier: null, station: r.otherStation?.at, enemyDepthM: r.otherStation?.enemyDepthM ?? r.enemyDepthM };
}
const isAfar = (p: Place | Afar): p is Afar => !Array.isArray(p);

/** Whether two points lie on opposite sides of a line that crosses the map. */
function crosses(lines: number[][], ax: number, az: number, bx: number, bz: number): boolean {
  const turn = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number): boolean => (qx - px) * (rz - pz) > (qz - pz) * (rx - px);
  let odd = false;
  for (const l of lines)
    for (let i = 0; i + 3 < l.length; i += 2)
      if (turn(ax, az, bx, bz, l[i], l[i + 1]) !== turn(ax, az, bx, bz, l[i + 2], l[i + 3]) && turn(l[i], l[i + 1], l[i + 2], l[i + 3], ax, az) !== turn(l[i], l[i + 1], l[i + 2], l[i + 3], bx, bz)) odd = !odd;
  return odd;
}

/** Whose land a point on one of the India v Pakistan maps is, by who runs it today. */
export function landOf(id: WarTheaterId, x: number, z: number): WarSide {
  const { home, enemy } = REGIONS[id];
  if (isAfar(home)) return onMap(x, z) ? 'pakistan' : 'india';
  if (isAfar(enemy)) return onMap(x, z) ? 'india' : 'pakistan';
  return crosses(FRONT_LINE[id], home[0], home[1], x, z) ? 'pakistan' : 'india';
}
const onMap = (x: number, z: number): boolean => Math.max(Math.abs(x), Math.abs(z)) <= REAL_TERRAIN_SIZE_M / 2;

/** The same, with a strip along the border that belongs to nobody. */
export function safelyOn(side: WarSide, id: WarTheaterId, x: number, z: number, marginM: number): boolean {
  for (let k = 0; k < 9; k++) {
    const r = k ? marginM : 0;
    if (landOf(id, x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r) !== side) return false;
  }
  return true;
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
  const place = (p: Place | Afar): BaseSite => (isAfar(p) ? { x: p.afar[0], z: p.afar[1], groundM: height(...p.afar), headingDeg: 0, aheadDeg: 0, behindDeg: 0 } : site(p));
  const homeBase = place(r.home);
  const enemyBase = place(r.enemy);
  const enemyFrom = isAfar(r.enemy) ? { x: r.enemy.station[0], z: r.enemy.station[1] } : { x: enemyBase.x, z: enemyBase.z };
  const station = r.station ?? (isAfar(r.home) ? r.home.station : null);
  const carrier = r.carrier ? { x: r.carrier[0], z: r.carrier[1] } : null;
  const home = carrier ?? (station ? { x: station[0], z: station[1] } : null) ?? { x: homeBase.x, z: homeBase.z };
  const dx = enemyFrom.x - home.x;
  const dz = enemyFrom.z - home.z;
  const distanceM = Math.hypot(dx, dz);
  return {
    home, homeBase, homeName: r.homeName, homeAfar: isAfar(r.home), carrier, enemyBase, enemyName: r.enemyName, enemyAfar: isAfar(r.enemy), enemyFrom, theater: id,
    sites: (isAfar(r.enemy) ? [] : findSites(height, waterLevelM, enemyBase, isWarTheater(id) ? (x, z) => safelyOn(swapped ? 'india' : 'pakistan', id, x, z, 1000) && !atMonument(id, x, z, 900) && !inRiver(id, x, z) : () => true)).map((s) => ({ ...s, town: townNear(id, s.x, s.z) })),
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

/** Rivers in the mapped cities. The measured heights show their beds as level ground, but they hold water. */
const RIVERS: Partial<Record<TheaterId, number[][]>> = {
  // The Tawi at Jammu, and its two arms below the city
  sialkot: [
    [26667, -16710, 26221, -14838, 26408, -13902, 26221, -12966, 25472, -12452, 23366, -11843, 21026, -11679, 18919, -11047, 17514, -11258, 15408, -11094],
    [23366, -11843, 22196, -10907, 21026, -9573, 19387, -8473, 17514, -7233, 15408, -6062],
    // Its canals run side by side through the city
    [23450, -12950, 23100, -12200],
  ],
};

function inRiver(id: TheaterId, x: number, z: number): boolean {
  return (RIVERS[id] ?? []).some((line) => {
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, az, bx, bz] = line.slice(i, i + 4);
      const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      if (Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) < 480) return true;
    }
    return false;
  });
}

/** Spreads the targets over the most level ground around the enemy base, clear of its runway's approaches. */
function findSites(height: Height, waterLevelM: number, base: BaseSite, allowed: (x: number, z: number) => boolean): TargetSite[] {
  const spots: Array<{ x: number; z: number; score: number; groundM: number }> = [];
  const h = base.headingDeg * DEG;
  for (let x = base.x - 12000; x <= base.x + 12000; x += 500) {
    for (let z = base.z - 12000; z <= base.z + 12000; z += 500) {
      const away = Math.hypot(x - base.x, z - base.z);
      const aside = Math.abs((x - base.x) * Math.cos(h) + (z - base.z) * Math.sin(h));
      if (away < 2600 || away > 12000 || aside < 1000) continue;
      // Only the measured ground can be levelled, and only it is on the map.
      if (Math.max(Math.abs(x), Math.abs(z)) > REAL_TERRAIN_SIZE_M / 2 - 1500 || !allowed(x, z)) continue;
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

/** Levels the measured ground under both air bases, every target and the monuments, so buildings stand on it and jets can taxi. */
export function levelGround(heights: Float32Array, layout: BattleLayout, height: Height, waterLevelM: number): void {
  for (const m of MONUMENTS[layout.theater] ?? []) {
    if (m.hilltop) continue;
    const a = m.facesDeg * DEG;
    const [x0, x1, z0, z1] = m.plot;
    const at = (px: number, pz: number): [number, number] => [m.x + px * Math.cos(a) - pz * Math.sin(a), m.z + px * Math.sin(a) + pz * Math.cos(a)];
    const spots = [[(x0 + x1) / 2, (z0 + z1) / 2], [x0 - 30, z0 - 30], [x1 + 30, z0 - 30], [x0 - 30, z1 + 30], [x1 + 30, z1 + 30]].map(([px, pz]) => at(px, pz));
    // On the waterfront the shore stays as it is.
    const high = spots.map(([x, z]) => height(x, z));
    if (m.quayM !== undefined) level(heights, ...spots[0], m.facesDeg, (x1 - x0) / 2 + 10, (z1 - z0) / 2 + 10, 120, waterLevelM + m.quayM, true);
    if (m.quayM !== undefined || Math.min(...high) < waterLevelM + 3) continue;
    level(heights, ...spots[0], m.facesDeg, (x1 - x0) / 2 + 40, (z1 - z0) / 2 + 40, 160, high.reduce((sum, y) => sum + y, 0) / high.length);
  }
  for (const b of [...(layout.homeAfar ? [] : [layout.homeBase]), ...(layout.enemyAfar ? [] : [layout.enemyBase])]) level(heights, b.x, b.z, b.headingDeg, BASE_PAD.halfX, BASE_PAD.halfZ, BASE_PAD.runOutM, b.groundM);
  for (const s of layout.sites) level(heights, s.x, s.z, 0, SITE_PAD.half, SITE_PAD.half, SITE_PAD.runOutM, s.groundM);
}

function level(heights: Float32Array, cx: number, cz: number, headingDeg: number, halfX: number, halfZ: number, runOutM: number, groundM: number, cutOnly = false): void {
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
      if (cutOnly && heights[i] < groundM) continue;
      heights[i] = groundM + (heights[i] - groundM) * out * out * (3 - 2 * out);
    }
  }
}
