import type { WarSide } from '../types/sim';

export type WarPlaceKind = 'port' | 'space' | 'radar' | 'dam' | 'power' | 'refinery';

/**
 * Landmarks for the big map, all of them known from any encyclopedia or atlas. Rounded to a tenth of a degree, about
 * 10 km, on purpose: they give the map its bearings and are no more exact than that. None of them is a target. What the
 * missions attack is made up: its plan, its guards and its place, with only the name of a real town nearby.
 */
export const WAR_PLACES: Array<{ side: WarSide; kind: WarPlaceKind; name: string; lat: number; lon: number; note: string }> = [
  { side: 'india', kind: 'port', name: 'KARWAR', lat: 14.8, lon: 74.1, note: 'Naval base' },
  { side: 'india', kind: 'port', name: 'KOCHI', lat: 10, lon: 76.3, note: 'Southern naval command' },
  { side: 'india', kind: 'port', name: 'VISAKHAPATNAM', lat: 17.7, lon: 83.3, note: 'Eastern naval command' },
  { side: 'india', kind: 'port', name: 'KANDLA', lat: 23, lon: 70.2, note: 'Cargo port on the Gulf of Kutch' },
  { side: 'pakistan', kind: 'port', name: 'ORMARA', lat: 25.2, lon: 64.7, note: 'Naval base' },
  { side: 'pakistan', kind: 'port', name: 'GWADAR', lat: 25.1, lon: 62.3, note: 'Deep-water port' },
  { side: 'pakistan', kind: 'port', name: 'PORT QASIM', lat: 24.8, lon: 67.3, note: 'Cargo port east of Karachi' },
  { side: 'india', kind: 'space', name: 'SRIHARIKOTA', lat: 13.7, lon: 80.2, note: 'Launch site of the space programme' },
  { side: 'pakistan', kind: 'space', name: 'SONMIANI', lat: 25.4, lon: 66.6, note: 'Launch site for research rockets' },
  { side: 'pakistan', kind: 'radar', name: 'SAKESAR', lat: 32.5, lon: 71.9, note: 'Hilltop radar station of the Salt Range since the 1950s' },
  { side: 'pakistan', kind: 'radar', name: 'BADIN', lat: 24.7, lon: 68.8, note: 'Radar station attacked by Canberras in 1965' },
  { side: 'india', kind: 'radar', name: 'AMRITSAR', lat: 31.6, lon: 74.9, note: 'Radar station attacked by Sabres in 1965' },
  { side: 'pakistan', kind: 'dam', name: 'TARBELA', lat: 34.1, lon: 72.7, note: 'Great dam on the Indus' },
  { side: 'pakistan', kind: 'dam', name: 'MANGLA', lat: 33.1, lon: 73.6, note: 'Great dam on the Jhelum' },
  { side: 'india', kind: 'dam', name: 'BHAKRA', lat: 31.4, lon: 76.4, note: 'Great dam on the Sutlej' },
  { side: 'india', kind: 'dam', name: 'SALAL', lat: 33.1, lon: 74.8, note: 'Dam on the Chenab' },
  { side: 'india', kind: 'dam', name: 'SARDAR SAROVAR', lat: 21.8, lon: 73.7, note: 'Great dam on the Narmada' },
  { side: 'pakistan', kind: 'power', name: 'HUB', lat: 24.9, lon: 66.7, note: 'Power stations west of Karachi' },
  { side: 'pakistan', kind: 'power', name: 'GUDDU', lat: 28.4, lon: 69.7, note: 'Gas power station on the Indus' },
  { side: 'india', kind: 'power', name: 'MUNDRA', lat: 22.8, lon: 69.5, note: 'Coal power stations on the coast' },
  { side: 'pakistan', kind: 'refinery', name: 'MUZAFFARGARH', lat: 30.1, lon: 71.2, note: 'Refinery in the middle of the country' },
  { side: 'india', kind: 'refinery', name: 'JAMNAGAR', lat: 22.3, lon: 69.9, note: 'The largest refinery in the world' },
  { side: 'india', kind: 'refinery', name: 'PANIPAT', lat: 29.4, lon: 76.9, note: 'Refinery north of Delhi' },
];
