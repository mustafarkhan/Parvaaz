import * as THREE from 'three';
import type { AircraftId, BlocId } from '../types/sim';
import { PLAYABLE_AIRCRAFT } from './AircraftRegistry';
import { insigniaSheet, SHEET, SPAN } from './Insignia';
import { flownBy, NationId, nationOf } from './Nations';

/** Metres in the frame of the jet: nose towards -z, right wing towards +x. */
interface Spots {
  /** Out along the wing, back along the body, radius. On both wings, above and below. */
  wing?: [x: number, z: number, r: number];
  /** On both sides: back along the body, height, then radius or half the height. */
  body?: Spot;
  fin?: Spot;
  serial?: Spot;
  number?: Spot;
  words?: Spot;
  /** Markings of the model's own country, to be painted over: z, then x or y, then half the size along each. */
  cover?: Array<['top' | 'side', number, number, number, number]>;
  /** Ahead of this the nose is a radome. */
  radomeZ?: number;
  /** Bare metal in front of the nozzles, in metres. */
  metal?: number;
  /** How much of the light and dark of the model's own paint shows through, 1 when left out. */
  grain?: number;
  /** Below this brightness a part is no paint, such as a tyre. */
  dark?: number;
  /** The model's own finish is so glossy that colours drown in the sky; paint over it is matt. */
  matt?: boolean;
  /** Bare metal this far around the middle of a nozzle, when the size of its flame does not tell. */
  metalR?: number;
  /** The cockpit ends here. Behind it everything is paint. */
  cabinEndZ?: number;
  /** Material of a canopy that is no glass in the file. */
  canopy?: string;
}
type Spot = [z: number, y: number, size: number];

const JETS: Partial<Record<AircraftId, Spots>> = {
  j10c: { wing: [3.1, 3.94, 0.38], body: [5.39, -0.17, 0.24], fin: [7.11, 2.18, 0.22], serial: [6.53, 1.52, 0.1], number: [-4.41, -0.2, 0.14], cover: [['top', 3.94, 3.1, 0.28, 0.79], ['side', 5.39, -0.17, 0.86, 0.24], ['side', 6.28, 1.56, 0.76, 0.31]], radomeZ: -5.86, metal: 1.45, cabinEndZ: -2.8 },
  j35: { wing: [3.17, 2.87, 0.38], body: [-1.5, -0.58, 0.24], fin: [5.6, 1.32, 0.23], serial: [5.25, 0.72, 0.11], number: [-5.34, -0.37, 0.16], cover: [['top', 2.87, 3.17, 0.3, 0.8], ['top', -2.8, 0.47, 0.85, 0.2], ['side', -2.78, 0.58, 0.85, 0.25], ['side', -5.34, -0.37, 0.45, 0.25], ['side', -1.6, -0.6, 0.65, 0.18], ['side', 5.76, 1.48, 0.6, 0.25], ['side', 5.28, 0.8, 0.55, 0.5]], metal: 0.6 },
  su57: { wing: [5.75, 4.95, 0.42], fin: [6.8, 1.12, 0.24], serial: [6.75, 0.5, 0.13], number: [-5.9, -0.1, 0.17], cover: [['top', 4.95, 5.99, 0.6, 0.6], ['top', -3.65, 0.57, 0.55, 0.25], ['side', -3.65, 0.56, 0.55, 0.3], ['side', 6.8, 1.06, 0.55, 0.5], ['side', 6.85, 0.41, 0.65, 0.28]], metal: 4.2, metalR: 0.66, grain: 0.12, matt: true },
  rafale: { wing: [4.69, 3.86, 0.31], body: [-0.76, 0.2, 0.21], fin: [6, 2.03, 0.24], serial: [5.38, 1.24, 0.12], number: [-4.28, 0.14, 0.1], cover: [['top', 3.86, 4.69, 0.38, 0.38], ['top', 4, 4.86, 0.31, 0.31], ['side', -0.76, 0.17, 0.21, 0.21], ['side', 5.38, 0.14, 0.28, 0.17]], metal: 0.8 },
  eurofighter: { wing: [3.94, 3.67, 0.35], body: [-1.28, -0.86, 0.24], fin: [6.05, 0.97, 0.24], serial: [5.6, 0.14, 0.12], number: [-5.01, -0.97, 0.1], cover: [['top', 3.67, 3.94, 0.41, 0.41], ['side', -1.28, -0.86, 0.83, 0.24], ['side', 6.05, 1.04, 0.76, 0.76]], metal: 0.9 },
  su35: { wing: [5.66, 4.18, 0.44], fin: [6.16, 2.1, 0.39], serial: [5.97, 1.08, 0.15], number: [-6.02, 0.69, 0.22], cover: [['top', 4.18, 5.66, 0.53, 0.53], ['side', -6.02, 0.69, 0.87, 0.48], ['side', 6.31, 2, 0.58, 0.58]], radomeZ: -8.15, metal: 4.2, grain: 0.3 },
  f15: { wing: [4.93, 3.41, 0.39], body: [-4.01, -0.32, 0.3], fin: [7.44, 2.38, 0.32], serial: [7.14, 1.35, 0.17], number: [-7.44, -0.32, 0.13], cover: [['top', 3.41, 4.93, 0.47, 0.47], ['side', 7.36, 1.95, 1.8, 1.46]], metal: 2.0 },
  f16: { wing: [3.61, 2.63, 0.31], body: [4.21, 0.36, 0.2], fin: [6.55, 2.31, 0.24], serial: [5.93, 1.56, 0.12], number: [-4.85, -0.02, 0.1], cover: [['top', 2.63, 3.61, 0.38, 0.41], ['top', 4.32, 0.58, 0.34, 0.27], ['side', 4.32, 0.22, 0.41, 0.24], ['side', 6.21, 2.04, 0.96, 0.69]], radomeZ: -5.54, metal: 1.2 },
  su30: { wing: [5.23, 4.28, 0.43], fin: [6.08, 2.24, 0.38], serial: [5.7, 1.24, 0.14], number: [-6.7, -0.42, 0.17], cover: [['top', 4.28, 5.23, 0.52, 0.52], ['side', 6.18, 2.28, 0.57, 0.57]], radomeZ: -7.99, metal: 1.9, grain: 0.35, matt: true, canopy: 'skin_1' },
  su27: { wing: [5.46, 4.75, 0.43], fin: [6.5, 0.95, 0.4], serial: [5.98, -0.14, 0.17], number: [-5.79, -0.43, 0.19], cover: [['top', 4.75, 5.46, 0.62, 0.62], ['side', -5.79, -0.43, 0.76, 0.43], ['side', 6.26, 0.47, 0.95, 1.23]], radomeZ: -7.4, metal: 1.4 },
  su25: { wing: [5.28, 1.1, 0.45], fin: [4.98, 1.28, 0.3], serial: [4.88, 0.34, 0.13], number: [-3.46, -1.55, 0.18], cover: [['top', 1.1, 5.28, 0.53, 0.53], ['side', -3.46, -1.55, 0.54, 0.37], ['side', 5.01, 1.28, 0.5, 0.5]] },
  mig29: { wing: [4.62, 3.87, 0.34], fin: [6, 0.9, 0.28], serial: [5.55, -0.08, 0.15], number: [-5.25, -0.75, 0.11], cover: [['top', 3.87, 4.62, 0.45, 0.45], ['side', 6.08, 0.9, 0.49, 0.49], ['side', 5.63, -0.08, 0.83, 0.41]], radomeZ: -6.08, metal: 1.0 },
  fa18: { wing: [5.65, 2.96, 0.36], body: [-4.34, -1.19, 0.32], fin: [5.77, 1.19, 0.34], serial: [5.38, 0.2, 0.16], number: [-6.69, -1.08, 0.12], cover: [['top', 2.96, 5.65, 0.44, 0.44], ['top', 4.12, 4.08, 0.28, 0.52], ['top', -3, 0, 0.96, 0.72], ['side', -3.58, -1.12, 1.35, 0.56], ['side', 5.38, 0.72, 1.91, 1.43]], metal: 1.4 },
  gripen: { wing: [2.9, 3.42, 0.27], body: [-3.42, -1.28, 0.24], fin: [5.1, 0.86, 0.21], serial: [5.04, 0.27, 0.12], number: [-4.58, -1.37, 0.09], cover: [['top', 3.42, 2.96, 0.4, 0.43], ['side', -3.42, -1.28, 0.37, 0.37], ['side', -2.14, -1.28, 0.61, 0.31], ['side', 5.04, 0.58, 0.55, 0.31]], metal: 0.6 },
  mirage2000: { wing: [2.85, 3.52, 0.29], body: [5.93, -1.05, 0.25], fin: [5.55, 0.57, 0.24], serial: [5.01, -0.07, 0.11], number: [-3.97, -1.02, 0.1], cover: [['top', 3.52, 2.85, 0.35, 0.35], ['side', 5.93, -1.05, 0.32, 0.32], ['side', 5.39, 0.38, 0.7, 0.7], ['side', 5.14, -0.07, 0.95, 0.25]], radomeZ: -5.39, metal: 1.1, grain: 0.5 },
  ldmf: { wing: [2.9, 2.6, 0.38], body: [2.4, -0.38, 0.22], fin: [5.32, 0.99, 0.13], serial: [5.1, 0.7, 0.06], number: [-4.55, -0.12, 0.15], radomeZ: -5.1, metal: 0.92, metalR: 0.66 },
  mirage5: { wing: [2.62, 4.12, 0.36], body: [4.3, -0.72, 0.27], fin: [6.08, 0.85, 0.28], serial: [5.85, 0.22, 0.12], number: [-4.6, -1.08, 0.15], cover: [['top', 4.25, 2.6, 0.7, 1.45], ['top', 1.65, 1.5, 0.7, 0.7], ['top', 1.6, 1.0, 3.5, 0.12], ['side', -1.35, -0.72, 1.3, 0.65], ['side', 1.4, -0.45, 0.8, 0.35], ['side', 6, 0.95, 2, 0.9], ['side', -3.7, -0.8, 1, 0.45], ['side', 1, -1.0, 2, 0.25]], radomeZ: -5.4, metal: 0.05, grain: 0.5, cabinEndZ: -2.35 },
  f14: { wing: [4.18, 5.46, 0.41], body: [-3.72, -0.83, 0.29], fin: [7.66, 1.24, 0.33], serial: [7.24, 0.21, 0.17], number: [-6.95, -0.5, 0.19], cover: [['top', 5.46, 4.18, 0.46, 0.46], ['top', 5.17, 2.57, 0.66, 0.5], ['side', 7.66, 1.32, 2.07, 1.41], ['side', 5.05, -1.32, 0.7, 0.33], ['side', 4.88, -1.9, 0.7, 0.29], ['side', -6.95, -0.5, 0.54, 0.41], ['side', -3.72, -0.83, 0.37, 0.33]], metal: 1.4 },
  mig21: { wing: [2.9, 2.05, 0.34], fin: [6.08, 0.85, 0.26], serial: [5.63, 0.14, 0.12], number: [-4.95, -0.75, 0.17], cover: [['side', -4.95, -0.75, 0.89, 0.41], ['side', 6.15, 1.64, 0.96, 0.31]], radomeZ: -6.83, metal: 0.7, grain: 0.4, dark: 0.004 },
  f35: { wing: [4.11, 2.77, 0.39], body: [-1.03, -0.27, 0.21], fin: [5.85, 1.42, 0.25], serial: [5.29, 0.54, 0.11], number: [-5.32, -0.37, 0.11], metal: 0.9 },
  f16a: { wing: [2.48, 2.06, 0.29], body: [1.96, -0.72, 0.2], fin: [6.13, 1.31, 0.23], serial: [5.55, 0.59, 0.11], number: [-4.63, -0.85, 0.1], cover: [['top', 1.99, 2.48, 0.39, 0.39], ['side', 6.04, 1.31, 1.47, 1.04]], radomeZ: -5.81, metal: 1.2 },
  j16: { wing: [5.13, 2.99, 0.43], fin: [6.04, 1.05, 0.33], serial: [5.8, 0, 0.14], number: [-6.08, -1.05, 0.19] },
  b52: { wing: [18.97, 3.54, 0.96], body: [-9.46, -3.68, 0.95] },
  b1b: { wing: [15.79, 3.54, 0.63], body: [-8.68, -1.93, 0.67] },
};

/** Radar planes, transports, drones and helicopters, by file name in public/models/units. */
const UNITS: Record<string, Spots> = {
  a50: { wing: [21.11, 2.18, 1.31], body: [11.81, -3.33, 0.76], fin: [15.6, 1.51, 0.91], cover: [['top', 2.18, 21.11, 1.96, 1.96], ['top', 3.7, 24.81, 1.74, 1.74], ['side', 15.6, 1.51, 1.97, 1.97]] },
  awacs: { wing: [12.57, 2.13, 1.16], body: [9.24, -3.18, 0.91], fin: [16.96, 1.51, 0.83], words: [-12.42, -3.48, 0.61], cover: [['top', 2.13, 12.57, 2.32, 2.9], ['side', -12.42, -3.48, 5.45, 1.06], ['side', 9.24, -3.18, 2.12, 1.36], ['side', 15.6, -0.61, 1.51, 0.76]] },
  e767: { wing: [14.37, 3.28, 1.23], body: [13.28, -3.05, 0.9], fin: [23.32, 3.95, 0.81], serial: [22.25, 1.44, 0.45], words: [-17.94, -2.33, 0.54], cover: [['side', -18.84, -2.33, 3.95, 0.9], ['side', 13.28, -3.05, 1.61, 0.9], ['side', 22.78, 2.87, 3.05, 3.05]] },
  reaper: { wing: [5.55, 0.29, 0.38], body: [2.5, 0.09, 0.16], fin: [3.43, 0.94, 0.12], cover: [['top', 0.29, 3.83, 0.48, 0.57], ['side', -3.9, -0.25, 0.44, 0.16], ['side', 2.5, 0.09, 0.22, 0.22], ['side', 3.49, 1.09, 0.47, 0.37], ['side', 3.28, -0.56, 0.37, 0.31]] },
  mq1: { wing: [4.76, 0.25, 0.25], body: [1.62, 0.31, 0.17], cover: [['side', 1.62, 0.31, 0.28, 0.17]] },
  wingloong: { wing: [4.54, 0.6, 0.24], body: [2.75, -0.25, 0.16], fin: [3.96, 0.78, 0.11], cover: [['side', 2.75, -0.25, 0.5, 0.16]] },
  tb2: { wing: [3.77, -0.51, 0.29], fin: [2.79, 0.38, 0.12], cover: [['top', -0.51, 2.49, 0.29, 1.28], ['side', 2.79, 0.38, 0.25, 0.21]] },
  c17: { wing: [17.35, -2, 1.33], body: [8.1, 4.8, 0.86], fin: [18.26, 12.38, 0.86], words: [-14.8, 5.6, 0.52], cover: [['top', -2, 17.79, 2.22, 3.78], ['side', -19.46, 5.49, 4.13, 1.03], ['side', 8.1, 4.8, 1.38, 1.03], ['side', 17.23, 11.35, 5.51, 2.76]] },
  p3: { wing: [12.27, -5.39, 0.9], body: [2.89, 3.04, 0.69], fin: [9.72, 6.97, 0.58], serial: [9.49, 5.12, 0.35], words: [-5.79, 4.43, 0.35], cover: [['top', -5.39, 12.57, 1.2, 1.2], ['top', -5.24, 7.78, 1.2, 2.1], ['side', 4.28, 3.04, 3.24, 0.93], ['side', 9.6, 6.51, 2.08, 2.78]] },
  a330mrtt: { wing: [19.29, 2.06, 1.54], body: [-20.07, 4.94, 1.15], fin: [23.89, 13.35, 0.96], words: [-6.69, 6.66, 0.57], cover: [['side', -20.07, 4.94, 1.34, 1.34], ['side', 23.51, 13.16, 1.91, 1.72]] },
  ah64e: { body: [3.47, -1.44, 0.29] },
  z10me: { body: [3.32, -0.38, 0.24] },
  z10: { body: [3.08, -0.47, 0.24] },
  mi35: { body: [2.03, -0.34, 0.41] },
  mi8: { body: [0.16, -0.81, 0.57] },
  mi8mtv: { body: [-0.16, -0.98, 0.65] },
  seahawk: { body: [4.17, -1.16, 0.39] },
  v22: { body: [3.88, -0.67, 0.4], fin: [8.97, 1.21, 0.3] },
  kizilelma: { wing: [2.97, 1.98, 0.4], fin: [5.92, 1.64, 0.17] },
};

/** Whose colours the model's own skin shows. Anything else is painted over. */
const NATIVE: Partial<Record<string, NationId>> = {
  j35: 'china', su57: 'russia', jf17: 'pakistan', rafale: 'france', eurofighter: 'uk', f15: 'usa', f16: 'usa', f35: 'usa', fa18: 'usa', f14: 'usa', b52: 'usa', b1b: 'usa',
  su30: 'russia', su35: 'russia', su27: 'russia', su25: 'russia', mig29: 'russia', gripen: 'sweden', mirage2000: 'france', f16a: 'taiwan', j16: 'china',
  a50: 'russia', c17: 'usa', p3: 'usa', mq1: 'usa', wingloong: 'china', a330mrtt: 'australia', tb2: 'ukraine', mi8mtv: 'russia',
};
/** Models that show their own country's paint, but not its insignia. */
const UNMARKED = new Set(['f35', 'j16', 'b52', 'b1b']);

interface Paint {
  pattern?: 'plain' | 'blobs' | 'pixels' | 'saddle';
  /** Upper colours, the first one covers most. */
  top: [string, string?, string?];
  belly: string;
  /** Size of the patches in metres. */
  patchM?: number;
  radome?: string;
  /** Colour of the tip of the fin. */
  finCap?: string;
}

const GREYS: Paint = { top: ['#7d868d'], belly: '#98a1a7' };
const PAINTS: Partial<Record<NationId, Paint & { on?: Partial<Record<string, Paint>> }>> = {
  usa: GREYS,
  uk: { top: ['#858d91'], belly: '#8f979b' },
  germany: { top: ['#8c979e'], belly: '#98a2a8' },
  italy: { top: ['#87939b'], belly: '#949fa6' },
  spain: { top: ['#8a9499'], belly: '#97a0a4' },
  turkey: { pattern: 'saddle', top: ['#626b73', '#7d868d'], belly: '#929ba1' },
  greece: { pattern: 'blobs', top: ['#5c7284', '#7b8b97', '#4d5f70'], belly: '#8a98a2', patchM: 3.6 },
  poland: { pattern: 'saddle', top: ['#5f6870', '#7a838a'], belly: '#8f989e' },
  india: {
    top: ['#838f99'], belly: '#9aa5ad',
    on: {
      su57: { pattern: 'saddle', top: ['#50637a', '#74869a'], belly: '#97a5b0', radome: '#c9ced1' },
      su30: { top: ['#74869a'], belly: '#8b9cab', radome: '#c9ced1' },
      mig29: { pattern: 'blobs', top: ['#8494a0', '#69798a'], belly: '#9caab4', patchM: 4 },
      mirage2000: { pattern: 'blobs', top: ['#8996a0', '#6b7d8c'], belly: '#a3adb4', patchM: 5 },
      mig21: { pattern: 'plain', top: ['#8d979d'], belly: '#a3abb0', radome: '#4f5a56' },
      a50: { top: ['#a9b0b4'], belly: '#b4babd' }, c17: { top: ['#787f84'], belly: '#848b90' },
    },
  },
  iran: {
    pattern: 'blobs', top: ['#a08a68', '#6f5a41', '#5a6647'], belly: '#a9aca6', patchM: 3.4,
    on: { mig29: { pattern: 'blobs', top: ['#7f93a3', '#5d7388'], belly: '#9db0bd', patchM: 3.6 } },
  },
  nkorea: { pattern: 'blobs', top: ['#5d6b4e', '#7b7357'], belly: '#9fb2bd', patchM: 4 },
  china: {
    top: ['#77858f'], belly: '#8d9aa3',
    on: { j10c: { top: ['#919da4'], belly: '#9ca7ad', radome: '#4a5054' }, su30: { top: ['#6b7f90'], belly: '#8a9ba8', radome: '#3c4348' }, su35: { top: ['#6a7681'], belly: '#8494a0' }, su27: { top: ['#75889a'], belly: '#93a4b1', radome: '#5b666e' } },
  },
  pakistan: {
    pattern: 'saddle', top: ['#6b757d', '#828c93'], belly: '#99a2a8', finCap: '#17563a',
    on: { p3: { top: ['#8b9499'], belly: '#969ea3' }, a330mrtt: { top: ['#b9bfc2'], belly: '#aab1b5' }, awacs: { top: ['#8f989d'], belly: '#99a1a6' }, wingloong: { top: ['#9aa2a6'], belly: '#a2aaae' }, j10c: { pattern: 'saddle', top: ['#646f78', '#727e87'], belly: '#94a0a8', finCap: '#17563a' }, mirage5: { pattern: 'blobs', top: ['#73808a', '#55626d'], belly: '#949fa6', patchM: 4.4, finCap: '#17563a' }, ldmf: { pattern: 'saddle', top: ['#59636b', '#6d777f'], belly: '#808a91', radome: '#4d565d', finCap: '#17563a' }, j35: { pattern: 'saddle', top: ['#59636b', '#6d777f'], belly: '#808a91', finCap: '#17563a' } },
  },
  japan: { top: ['#737e88'], belly: '#8b959d', on: { f15: { pattern: 'saddle', top: ['#6c7883', '#848f98'], belly: '#8f9aa2' }, e767: { top: ['#a3aaae'], belly: '#a3aaae' } } },
  skorea: { top: ['#737d85'], belly: '#8b949a', on: { f15: { top: ['#50575d'], belly: '#565d63' } } },
  australia: { pattern: 'saddle', top: ['#6d777f', '#818a91'], belly: '#929ba1', on: { p3: { top: ['#878f94'], belly: '#90989c' }, c17: { top: ['#787f84'], belly: '#848b90' } } },
  israel: { pattern: 'blobs', top: ['#b39b78', '#8c6f50', '#8a9672'], belly: '#a6b3ba', patchM: 4.2, on: { f35: { top: ['#6c747a'], belly: '#767e84' } } },
  saudi: { pattern: 'plain', top: ['#8b949a'], belly: '#979fa4', on: { f15: { top: ['#6e7980'], belly: '#7f8a91' } } },
  uae: { pattern: 'saddle', top: ['#7a838a', '#929a9f'], belly: '#a3abaf', on: { mirage2000: { pattern: 'blobs', top: ['#8f9698', '#a39a84'], belly: '#aab0b0', patchM: 4 } } },
  egypt: { top: ['#89919a'], belly: '#99a1a8', on: { f16: { pattern: 'saddle', top: ['#6b7379', '#8a9298'], belly: '#99a1a6' } } },
  brazil: { pattern: 'saddle', top: ['#67726f', '#7b8683'], belly: '#8a9591' },
  ukraine: { pattern: 'pixels', top: ['#8c969c', '#6c8296', '#b2b9bc'], belly: '#a3b3bf', patchM: 2.2 },
  malaysia: { top: ['#58636b'], belly: '#6d787f' },
  taiwan: { pattern: 'saddle', top: ['#6f7a83', '#87919a'], belly: '#97a1a8' },
  vietnam: { pattern: 'blobs', top: ['#5b7a98', '#7e9bb2', '#48627c'], belly: '#a6bccb', patchM: 3.8 },
};

const DECALS = 6;
const COVERS = 8;
const GLSL = /* glsl */ `
  varying vec3 vLivPos;
  varying vec3 vLivNormal;
  uniform sampler2D uLivSheet;
  uniform bool uLivPaint;
  uniform int uLivPattern;
  uniform vec3 uLivTop[3];
  uniform vec3 uLivBelly;
  uniform vec4 uLivRadome;
  uniform vec4 uLivCap;
  uniform vec4 uLivForm;
  uniform vec4 uLivEye;
  uniform vec4 uLivNozzle;
  /** Middle along z and across, then half the size. */
  uniform vec4 uLivAt[${DECALS}];
  uniform vec4 uLivRect[${DECALS}];
  /** 0 above and below the wing, 1 on the sides and readable, 2 on the sides with its left edge to the nose. */
  uniform int uLivWay[${DECALS}];
  uniform vec4 uLivCover[${COVERS}];
  uniform int uLivCoverWay[${COVERS}];

  float livHash(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float livNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(
      mix(mix(livHash(i), livHash(i + e.yxx), f.x), mix(livHash(i + e.xyx), livHash(i + e.yyx), f.x), f.y),
      mix(mix(livHash(i + e.xxy), livHash(i + e.yxy), f.x), mix(livHash(i + e.xyy), livHash(i + e.yyy), f.x), f.y),
      f.z
    );
  }
  float livLight(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

  /** Upper colours in the scheme of the country. */
  vec3 livScheme(vec3 p) {
    if (uLivPattern == 0) return uLivTop[0];
    if (uLivPattern == 3) {
      // A darker back that narrows towards the wing tips and the nose.
      float edge = 1.9 + 0.5 * sin(p.z * 0.9) - smoothstep(0.0, 1.0, (-p.z - 3.0) / 6.0) * 1.4;
      return mix(uLivTop[0], uLivTop[1], smoothstep(-0.12, 0.12, abs(p.x) - edge));
    }
    if (uLivPattern == 2) p = (floor(p / 0.28) + 0.5) * 0.28;
    vec3 q = p / uLivForm.x + 7.3;
    float a = livNoise(q) * 0.75 + livNoise(q * 2.3 + 4.1) * 0.25;
    float b = livNoise(q * 1.1 + 19.7) * 0.75 + livNoise(q * 2.7 + 2.9) * 0.25;
    float soft = uLivPattern == 2 ? 0.001 : 0.012;
    vec3 c = mix(uLivTop[0], uLivTop[1], smoothstep(-soft, soft, a - 0.52));
    return mix(c, uLivTop[2], smoothstep(-soft, soft, b - 0.6));
  }
`;

const PAINT_GLSL = /* glsl */ `
  {
    vec3 livP = vLivPos;
    vec3 livDx = dFdx(livP), livDy = dFdy(livP);
    // Some models have surfaces turned inside out: the normal always belongs to the side that is seen.
    vec3 livN = normalize(vLivNormal);
    if (dot(livN, cross(livDx, livDy)) < 0.0) livN = -livN;
    bool livIsTop = abs(livN.y) > 0.55;
    // Only the outer face of a side: the inner faces of twin fins stay clean.
    bool livIsSide = abs(livN.x) > 0.42 && (livN.x * livP.x > 0.0 || abs(livP.x) < 0.22);
    float livCovered = 0.0;
    for (int i = 0; i < ${COVERS}; i++) {
      vec4 c = uLivCover[i];
      if (c.z <= 0.0) continue;
      bool top = uLivCoverWay[i] == 0;
      if (top ? !livIsTop : abs(livN.x) < 0.3) continue;
      vec2 d = abs(vec2(livP.z, top ? abs(livP.x) : livP.y) - c.xy) - c.zw;
      livCovered = max(livCovered, 1.0 - smoothstep(-0.03, 0.02, max(d.x, d.y)));
    }
    float livGrain = 1.0;
    float livKeep = 0.0;
    vec3 livOwn = diffuse;
    float livSoftLight = livLight(diffuse);
    #ifdef USE_MAP
      vec2 livSize = vec2(textureSize(map, 0));
      vec3 livSoft = textureLod(map, vMapUv, max(0.0, log2(max(livSize.x, livSize.y) / 48.0))).rgb * diffuse;
      livSoftLight = livLight(livSoft);
      livGrain = clamp(livLight(diffuseColor.rgb) / max(livSoftLight, 0.004), 0.45, 1.6);
      livGrain = mix(1.0, livGrain, uLivForm.y);
    #endif
    if (uLivPaint) {
      // Tyres, pipes and the seat are no paint.
      livKeep = 1.0 - smoothstep(uLivForm.z * 0.6, uLivForm.z, livSoftLight);
      vec3 eye = (livP - uLivEye.xyz) / vec3(0.44, 0.65, 1.2);
      livKeep = max(livKeep, step(livP.z, uLivEye.w) * (1.0 - smoothstep(0.8, 1.0, length(eye))));
      livKeep *= 1.0 - livCovered;
      livGrain = mix(livGrain, 1.0, livCovered);
      livKeep = max(livKeep, smoothstep(-0.05, 0.05, livP.z - uLivNozzle.z) * (1.0 - smoothstep(uLivNozzle.w, uLivNozzle.w + 0.15, length(vec2(abs(livP.x) - uLivNozzle.x, livP.y - uLivNozzle.y)))));
      vec3 c = livScheme(livP);
      float up = livN.y + clamp((livP.y - uLivForm.w) * 1.4, -0.7, 0.7);
      c = mix(uLivBelly, c, smoothstep(-0.08, 0.04, up));
      if (livP.y > uLivCap.w) c = uLivCap.rgb;
      if (livP.z < uLivRadome.w) c = uLivRadome.rgb;
      diffuseColor.rgb = mix(c * livGrain, diffuseColor.rgb, livKeep);
    }
    for (int i = 0; i < ${DECALS}; i++) {
      vec4 at = uLivAt[i];
      if (at.z <= 0.0) continue;
      bool top = uLivWay[i] == 0;
      if (top ? !livIsTop : !livIsSide) continue;
      float s = livP.x < 0.0 ? -1.0 : 1.0;
      float across = top ? s * livP.x : livP.z;
      vec2 d = vec2(across - at.x, (top ? -livP.z : livP.y) - at.y) / at.zw;
      if (max(abs(d.x), abs(d.y)) > 1.0) continue;
      float flip = top ? s * sign(livN.y) : uLivWay[i] == 1 ? -s : 1.0;
      vec2 k = vec2(flip * 0.5, 0.5) * uLivRect[i].zw;
      vec2 gx = (top ? vec2(s * livDx.x, -livDx.z) : livDx.zy) / at.zw * k;
      vec2 gy = (top ? vec2(s * livDy.x, -livDy.z) : livDy.zy) / at.zw * k;
      vec4 mark = textureGrad(uLivSheet, uLivRect[i].xy + (vec2(d.x * flip, d.y) * 0.5 + 0.5) * uLivRect[i].zw, gx, gy);
      diffuseColor.rgb = diffuseColor.rgb * (1.0 - mark.a) + mark.rgb * mix(1.0, livGrain, 0.5);
    }
    #ifdef LIVERY_TONED
      // The panel detail that follows darkens light colours; this undoes it.
      if (uLivPaint) diffuseColor.rgb /= max(0.3, 1.0 - 1.3 * livLight(diffuseColor.rgb));
    #endif
  }
`;

/** The colours above are as seen in daylight photographs; paint itself reflects less than that. */
const linear = (hex: string): THREE.Vector3 => {
  const c = new THREE.Color(hex).multiplyScalar(0.72);
  return new THREE.Vector3(c.r, c.g, c.b);
};
const vec4 = (c: THREE.Vector3, w: number): THREE.Vector4 => new THREE.Vector4(c.x, c.y, c.z, w);

function markUniforms(spots: Spots, nation: NationId): Record<string, THREE.IUniform> {
  const at: THREE.Vector4[] = [];
  const rect: THREE.Vector4[] = [];
  const way: number[] = [];
  const put = (cell: keyof typeof SHEET, w: number, x: number, y: number, hw: number, hh: number): void => {
    const [cx, cy, cw, ch] = SHEET[cell];
    at.push(new THREE.Vector4(x, y, hw, hh));
    rect.push(new THREE.Vector4(cx / 1024, 1 - (cy + ch) / 1024, cw / 1024, ch / 1024));
    way.push(w);
  };
  const { wing, body, fin, serial, number, words } = spots;
  // A cell is drawn with a small margin, and insignia with bars are wider than their middle.
  const span = (SPAN[nation] ?? 1) * (512 / 480);
  if (wing) put('roundel', 0, wing[0], -wing[1], wing[2] * span, wing[2] * span);
  if (body) put('roundel', 2, body[0], body[1], body[2] * span, body[2] * span);
  if (fin) put('flash', 2, fin[0], fin[1], fin[2] * 1.62, fin[2] * 1.62);
  if (serial) put('serial', 1, serial[0], serial[1], serial[2] * 5.6, serial[2] * 1.4);
  if (number) put('number', 1, number[0], number[1], number[2] * 5.6, number[2] * 1.4);
  if (words) put('words', 1, words[0], words[1], words[2] * 11.2, words[2] * 1.4);
  while (at.length < DECALS) {
    at.push(new THREE.Vector4());
    rect.push(new THREE.Vector4());
    way.push(0);
  }
  return { uLivSheet: { value: insigniaSheet(nation) }, uLivAt: { value: at }, uLivRect: { value: rect }, uLivWay: { value: way } };
}

function paintUniforms(id: string, spots: Spots, nation: NationId, painted: boolean): Record<string, THREE.IUniform> {
  const jet = id in PLAYABLE_AIRCRAFT ? PLAYABLE_AIRCRAFT[id as AircraftId] : null;
  const scheme = PAINTS[nation];
  const paint: Paint = scheme?.on?.[id] ?? scheme ?? GREYS;
  const cover = (spots.cover ?? []).map(([, a, b, c, d]) => new THREE.Vector4(a, b, c, d));
  const coverWay = (spots.cover ?? []).map(([side]) => (side === 'top' ? 0 : 1));
  while (cover.length < COVERS) {
    cover.push(new THREE.Vector4());
    coverWay.push(0);
  }
  const [a, b = a, c = a] = paint.top;
  const pipe = jet?.nozzles[0];
  const cap = paint.finCap && spots.fin && jet ? spots.fin[1] + spots.fin[2] * 1.9 : 1e4;
  return {
    uLivPaint: { value: painted },
    uLivPattern: { value: ['plain', 'blobs', 'pixels', 'saddle'].indexOf(paint.pattern ?? 'plain') },
    uLivTop: { value: [linear(a), linear(b), linear(c)] },
    uLivBelly: { value: linear(paint.belly) },
    uLivRadome: { value: vec4(linear(paint.radome ?? '#5d666c'), spots.radomeZ ?? -1e4) },
    uLivCap: { value: vec4(linear(paint.finCap ?? '#000000'), cap) },
    uLivForm: { value: new THREE.Vector4(paint.patchM ?? 3, spots.grain ?? 0.8, spots.dark ?? 0.02, (spots.number ?? spots.body ?? [0, 0])[1]) },
    uLivEye: { value: jet ? new THREE.Vector4(...jet.cockpitEye, spots.cabinEndZ ?? 1e4) : new THREE.Vector4(0, 0, 0, -1e4) },
    uLivNozzle: { value: pipe ? new THREE.Vector4(Math.abs(pipe.x), pipe.y, pipe.z - (spots.metal ?? 0.6), spots.metalR ?? 0.34 * pipe.radiusScale + 0.35) : new THREE.Vector4(0, 0, 1e4, 0) },
    uLivCover: { value: cover },
    uLivCoverWay: { value: coverWay },
  };
}

const liveries = new Map<string, Record<string, THREE.IUniform>>();
const materials = new Map<string, THREE.MeshStandardMaterial>();
const originals = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();

function paintMaterial(src: THREE.MeshStandardMaterial, uniforms: Record<string, THREE.IUniform>, frame: THREE.Matrix4, key: string, matt = false): THREE.MeshStandardMaterial {
  let mat = materials.get(key);
  if (mat) return mat;
  mat = src.clone();
  mat.userData = { ...src.userData };
  if (matt) {
    mat.roughnessMap = mat.metalnessMap = null;
    mat.roughness = 0.68;
    mat.metalness = 0.1;
  }
  const base = src.customProgramCacheKey();
  mat.customProgramCacheKey = () => `${base}|livery`;
  mat.onBeforeCompile = (shader, renderer) => {
    src.onBeforeCompile(shader, renderer);
    const toned = 'uTone' in shader.uniforms;
    if (toned && uniforms.uLivPaint.value) shader.uniforms.uTone = { value: new THREE.Vector4(1, 1, 1, 1) };
    Object.assign(shader.uniforms, uniforms, { uLivFrame: { value: frame } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uLivFrame;\nvarying vec3 vLivPos;\nvarying vec3 vLivNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLivPos = (uLivFrame * vec4(position, 1.0)).xyz;\nvLivNormal = mat3(uLivFrame) * normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${toned ? '#define LIVERY_TONED\n' : ''}${GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${PAINT_GLSL}`);
  };
  materials.set(key, mat);
  return mat;
}

/** From the model's own axes to the frame of the jet. Other aircraft have that frame already. */
function frameOf(id: string): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  if (!(id in PLAYABLE_AIRCRAFT)) return m;
  const spec = PLAYABLE_AIRCRAFT[id as AircraftId];
  return m.makeRotationY(Math.PI / 2).scale(new THREE.Vector3().setScalar(spec.scale)).setPosition(0, spec.yOffset, spec.zOffset);
}

/** How this aircraft comes to look like one of the country: its own skin, painted over, only marked, or not at all. */
export function liveryKind(id: string, nation: NationId): 'own' | 'painted' | 'marked' | 'none' {
  const spots = JETS[id as AircraftId] ?? UNITS[id];
  if (!spots) return 'none';
  if (NATIVE[id] === nation) return UNMARKED.has(id) ? 'marked' : 'own';
  return id in JETS || PAINTS[nation]?.on?.[id] || spots.cover ? 'painted' : 'marked';
}

/**
 * Paints one aircraft in the colours of a country. `model` is the scene of its file or a copy of it, and `id` its
 * AircraftId or the name of its file. Call it again to change the country.
 */
export function dress(model: THREE.Object3D, id: string, nation: NationId): void {
  const spots = JETS[id as AircraftId] ?? UNITS[id];
  if (!spots) return;
  const kind = liveryKind(id, nation);
  const plain = kind === 'own';
  const livery = `${id}|${nation}`;
  let uniforms = liveries.get(livery);
  if (!plain && !uniforms) liveries.set(livery, (uniforms = { ...markUniforms(spots, nation), ...paintUniforms(id, spots, nation, kind === 'painted') }));

  const visit = (o: THREE.Object3D, parent: THREE.Matrix4): void => {
    if (o !== model) {
      if (/landing(on|off)|pilot|seat/i.test(o.name)) return;
      o.updateMatrix();
    }
    const at = o === model ? parent : parent.clone().multiply(o.matrix);
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      if (!originals.has(mesh)) originals.set(mesh, mesh.material);
      const own = originals.get(mesh)!;
      const wear = (m: THREE.Material): THREE.Material => {
        const std = m as THREE.MeshStandardMaterial;
        if (plain || !std.isMeshStandardMaterial || std.transparent || std.name === spots.canopy || /glass|hud|cockpit/i.test(`${std.name} ${o.name} ${o.parent?.name}`)) return m;
        return paintMaterial(std, uniforms!, at, `${livery}|${std.uuid}|${at.elements.map((v) => v.toFixed(3)).join()}`, spots.matt);
      };
      mesh.material = Array.isArray(own) ? own.map(wear) : wear(own);
    }
    for (const c of o.children) visit(c, at);
  };
  visit(model, frameOf(id));
}

/** The AircraftId whose model is public/models/<file>.glb. */
export function jetOfFile(file: string): AircraftId | undefined {
  return (Object.keys(PLAYABLE_AIRCRAFT) as AircraftId[]).find((id) => PLAYABLE_AIRCRAFT[id].glbUrl.split('?')[0].endsWith(`/${file}.glb`));
}

/** For aircraft parked on a base or a ship of this side: paints the model as soon as it arrives. */
export function parkedLivery(file: string, side: BlocId): (model: THREE.Object3D) => void {
  const jet = jetOfFile(file);
  const id = jet ?? file.replace('units/', '');
  return (model) => dress(model, id, jet ? flownBy(side, jet)[0] : nationOf('', side));
}

interface Flying {
  mesh?: THREE.Object3D | null;
  typeLabel: string;
  faction: string;
  aircraftGlbKey?: AircraftId;
}

/** Gives every aircraft in the air the colours of the country in its name, once its model has arrived. */
export class LiveryTracker {
  private done = new WeakSet<THREE.Object3D>();
  private wait = 0;

  /** After the player picks another country. */
  public reset(): void {
    this.done = new WeakSet();
    this.wait = 0;
  }

  /** `scene` holds jets that are only looked at, such as a bomber, with their type in userData.jet. */
  public update(dt: number, units: Flying[], scene: THREE.Object3D, side: BlocId, enemy: BlocId, player: NationId): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.2;
    for (const u of units) {
      if (!u.mesh || this.done.has(u.mesh)) continue;
      const found = this.modelIn(u);
      if (!found) continue;
      this.done.add(u.mesh);
      const [model, id] = found;
      const nation = u.typeLabel.endsWith('WINGMAN') && u.aircraftGlbKey ? player : nationOf(u.typeLabel, u.faction === 'hostile' ? enemy : side, u.aircraftGlbKey);
      dress(model, id, nation);
    }
    for (const mesh of scene.children) {
      const jet = mesh.userData.jet as AircraftId | undefined;
      if (!jet || this.done.has(mesh)) continue;
      const found = this.modelIn({ mesh, aircraftGlbKey: jet });
      if (!found) continue;
      this.done.add(mesh);
      dress(found[0], jet, flownBy(side, jet)[0]);
    }
  }

  private modelIn(u: Pick<Flying, 'mesh' | 'aircraftGlbKey'>): [THREE.Object3D, string] | null {
    let found: [THREE.Object3D, string] | null = null;
    u.mesh!.traverse((o) => {
      if (found) return;
      if (o.userData.airframe && u.aircraftGlbKey) found = [o, u.aircraftGlbKey];
      else if (o.name.startsWith('unit_glb_') && o.name.slice(9) in UNITS) found = [o, o.name.slice(9)];
    });
    return found;
  }
}
