import type { BlocId, TheaterId, WarSide, WarTheaterId } from '../types/sim';

/**
 * Units of both sides as encyclopedias list them: name, equipment and home base or port. Which of them stands on which
 * front of the game is the game's own choice, and so is which Pakistani regiment drives which tank, as that is not
 * published. Sources are listed in ATTRIBUTION.md.
 */
export interface UnitName {
  side: WarSide;
  arm: 'armour' | 'air' | 'navy' | 'missile';
  name: string;
  /** What it uses, as the game's labels spell it: the first match in a label makes it one of theirs. */
  uses: string[];
  /** For the reader. */
  with: string;
  /** Home airfield, spelled as in AIR_BASES where that map shows it. */
  base?: string;
  /** Fronts it stands on. Left out, it comes to all of them. */
  fronts?: WarTheaterId[];
}

const NORTH: WarTheaterId[] = ['kashmir', 'kargil', 'poonch'];
const PUNJAB: WarTheaterId[] = ['sialkot', 'lahore', 'jhelum'];
const SOUTH: WarTheaterId[] = ['sutlej', 'thar'];
const SEA: WarTheaterId[] = ['sircreek', 'mumbai', 'karachi'];
const CAPITALS: WarTheaterId[] = ['islamabad', 'delhi'];

const armour = (side: WarSide, tank: string, fronts: WarTheaterId[], ...names: string[]): UnitName[] =>
  names.map((name) => ({ side, arm: 'armour', name, uses: [tank], with: tank, fronts }));
const wing = (side: WarSide, plane: string, uses: string[], ...all: Array<[name: string, base: string]>): UnitName[] =>
  all.map(([name, base]) => ({ side, arm: 'air', name, uses, with: plane, base }));

export const UNITS: UnitName[] = [
  // Indian Armoured Corps
  ...armour('india', 'T-90', [...PUNJAB, ...CAPITALS], '6TH LANCERS', '14TH HORSE (SCINDE HORSE)', '45TH CAVALRY'),
  ...armour('india', 'T-90', [...SOUTH, ...SEA], '12TH ARMOURED REGIMENT', '19TH ARMOURED REGIMENT', '73RD ARMOURED REGIMENT'),
  ...armour('india', 'T-90', NORTH, '13TH ARMOURED REGIMENT', '54TH ARMOURED REGIMENT'),
  ...armour('india', 'T-72', [...PUNJAB, ...CAPITALS], '17TH HORSE (POONA HORSE)', '3RD CAVALRY', '16TH LIGHT CAVALRY'),
  ...armour('india', 'T-72', [...SOUTH, ...SEA], '7TH LIGHT CAVALRY', '20TH LANCERS', '51ST ARMOURED REGIMENT'),
  ...armour('india', 'T-72', NORTH, '8TH LIGHT CAVALRY', '63RD CAVALRY'),
  ...armour('india', 'ARJUN', [...NORTH, ...PUNJAB, ...SOUTH, ...SEA, ...CAPITALS], '43RD ARMOURED REGIMENT', '75TH ARMOURED REGIMENT'),
  // Pakistan Armoured Corps
  ...armour('pakistan', 'AL-KHALID', PUNJAB, 'GUIDES CAVALRY', '11TH CAVALRY (FF)', '25TH CAVALRY'),
  ...armour('pakistan', 'AL-KHALID', [...SOUTH, ...SEA], '6TH LANCERS', '15TH LANCERS', '24TH CAVALRY (FF)'),
  ...armour('pakistan', 'AL-KHALID', [...NORTH, ...CAPITALS], '13TH LANCERS', '12TH CAVALRY (FF)'),
  ...armour('pakistan', 'HAIDER', [...PUNJAB, ...NORTH, ...CAPITALS], '26TH CAVALRY', '28TH CAVALRY'),
  ...armour('pakistan', 'HAIDER', [...SOUTH, ...SEA], '5TH HORSE (PROBYN\'S)', '38TH CAVALRY'),
  ...armour('pakistan', 'T-80UD', [...PUNJAB, ...NORTH, ...CAPITALS], '19TH LANCERS', '20TH LANCERS', '4TH CAVALRY'),
  ...armour('pakistan', 'T-80UD', [...SOUTH, ...SEA], '22ND CAVALRY', '27TH CAVALRY', '51ST LANCERS'),

  // Indian Air Force. No squadron has the Su-57.
  ...wing('india', 'Su-30MKI', ['SU-30'], ['NO. 220 DESERT TIGERS', 'HALWARA'], ['NO. 221 VALIANTS', 'HALWARA'], ['NO. 15 FLYING LANCERS', 'SIRSA'], ['NO. 31 LIONS', 'JODHPUR'], ['NO. 4 OORIALS', 'UTTARLAI'], ['NO. 20 LIGHTNINGS', 'PUNE'], ['NO. 30 RHINOS', 'PUNE'], ['NO. 222 TIGERSHARKS', 'THANJAVUR']),
  ...wing('india', 'Rafale', ['RAFALE'], ['NO. 17 GOLDEN ARROWS', 'AMBALA'], ['NO. 101 FALCONS', 'HASIMARA']),
  ...wing('india', 'Tejas', ['TEJAS'], ['NO. 18 FLYING BULLETS', 'NALIYA'], ['NO. 45 FLYING DAGGERS', 'SULUR']),
  ...wing('india', 'Mirage 2000', ['MIRAGE 2000'], ['NO. 1 TIGERS', 'GWALIOR'], ['NO. 7 BATTLE AXES', 'GWALIOR'], ['NO. 9 WOLFPACK', 'GWALIOR']),
  ...wing('india', 'MiG-29UPG', ['MIG-29'], ['NO. 28 FIRST SUPERSONICS', 'ADAMPUR'], ['NO. 47 BLACK ARCHERS', 'ADAMPUR'], ['NO. 223 TRIDENTS', 'SRINAGAR']),
  ...wing('india', 'Jaguar', ['JAGUAR'], ['NO. 5 TUSKERS', 'AMBALA'], ['NO. 14 BULLS', 'AMBALA'], ['NO. 6 DRAGONS', 'JAMNAGAR'], ['NO. 224 WARLORDS', 'JAMNAGAR']),
  ...wing('india', 'AH-64E Apache', ['AH-64'], ['NO. 125 GLADIATORS', 'PATHANKOT'], ['NO. 137 VULCANS', 'PATHANKOT']),
  ...wing('india', 'Prachand', ['PRACHAND'], ['NO. 143 DHANUSH', 'JODHPUR']),
  ...wing('india', 'Mi-35', ['MI-35'], ['NO. 104 FIREBIRDS', 'SURATGARH']),
  ...wing('india', 'Mi-17', ['MI-17'], ['NO. 153 DARING DRAGONS', 'UDHAMPUR'], ['NO. 154 SNOW LEOPARDS', 'SRINAGAR'], ['NO. 107 DESERT HAWKS', 'JODHPUR'], ['NO. 130 CONDORS', 'LEH']),
  ...wing('india', 'Chinook', ['CHINOOK'], ['NO. 126 FEATHERWEIGHTS', 'CHANDIGARH']),
  ...wing('india', 'A-50EI Phalcon', ['A-50'], ['NO. 50 SQUADRON', 'AGRA']),
  ...wing('india', 'Netra', ['NETRA'], ['NO. 200 SQUADRON', 'BATHINDA']),
  ...wing('india', 'Heron', ['HERON'], ['3005 SQUADRON', 'AWANTIPUR'], ['3001 SQUADRON', 'BATHINDA'], ['3004 SQUADRON', 'NALIYA']),

  // Pakistan Air Force. No squadron has the J-35 or the LDMF.
  ...wing('pakistan', 'J-10CE', ['J-10'], ['NO. 15 COBRAS', 'MINHAS']),
  ...wing('pakistan', 'JF-17', ['JF-17'], ['NO. 16 BLACK PANTHERS', 'MINHAS'], ['NO. 14 TAIL CHOPPERS', 'RAFIQUI'], ['NO. 26 BLACK SPIDERS', 'PESHAWAR'], ['NO. 2 MINHASIANS', 'MASROOR'], ['NO. 8 HAIDERS', 'MASROOR'], ['NO. 28 PHOENIXES', 'KHALID']),
  ...wing('pakistan', 'F-16C', ['F-16C'], ['NO. 5 FALCONS', 'SHAHBAZ']),
  ...wing('pakistan', 'F-16A', ['F-16A'], ['NO. 9 GRIFFINS', 'MUSHAF'], ['NO. 11 ARROWS', 'SHAHBAZ'], ['NO. 19 SHERDILS', 'BHOLARI']),
  ...wing('pakistan', 'Mirage III', ['MIRAGE III'], ['NO. 7 BANDITS', 'MASROOR'], ['NO. 22 GHAZIS', 'MASROOR']),
  ...wing('pakistan', 'Mirage 5', ['MIRAGE 5'], ['NO. 25 EAGLES', 'RAFIQUI'], ['NO. 27 ZARRARS', 'RAFIQUI'], ['NO. 50 SAF SHIKAN', 'RAFIQUI']),
  ...wing('pakistan', 'Saab 2000 Erieye', ['ERIEYE'], ['NO. 3 ANGELS', 'MINHAS'], ['NO. 53 HAWKS', 'BHOLARI']),
  ...wing('pakistan', 'Falcon DA-20', ['DA-20'], ['NO. 24 BLINDERS', 'MUSHAF']),
  ...wing('pakistan', 'Y-8', ['Y-8'], ['NO. 4 KARAKORAM EAGLES', 'MASROOR']),
  // No squadron has been named for the HAVA SOJ jammer, the KJ-500, the CH-4B or the Shahpar.
  ...wing('pakistan', 'Akinci', ['AKINCI'], ['NO. 65 KNIGHTS', 'MURID']),
  ...wing('pakistan', 'Bayraktar TB2', ['TB2'], ['NO. 64 SQUADRON', 'MURID']),
  ...wing('pakistan', 'Wing Loong II', ['WING LOONG'], ['NO. 63 HARRIERS', 'MIANWALI']),

  // Navies
  { side: 'india', arm: 'navy', name: 'WESTERN FLEET', uses: ['DESTROYER', 'FRIGATE', 'LANDING SHIP', 'CARRIER'], with: 'Carriers, Kolkata and Visakhapatnam class destroyers, Nilgiri and Talwar class frigates', base: 'MUMBAI', fronts: SEA },
  { side: 'india', arm: 'navy', name: '22ND MISSILE VESSEL SQUADRON', uses: ['VEER'], with: 'Veer class missile boats', base: 'MUMBAI', fronts: SEA },
  { side: 'india', arm: 'navy', name: '12TH SUBMARINE SQUADRON', uses: ['SINDHU'], with: 'Sindhughosh class submarines', base: 'MUMBAI', fronts: SEA },
  { side: 'india', arm: 'navy', name: 'WESTERN SUBMARINES', uses: ['KALVARI'], with: 'Kalvari class submarines', base: 'MUMBAI', fronts: SEA },
  { side: 'pakistan', arm: 'navy', name: '25TH DESTROYER SQUADRON', uses: ['TUGHRIL', 'TAIMUR'], with: 'Tughril class frigates', base: 'KARACHI', fronts: SEA },
  { side: 'pakistan', arm: 'navy', name: '18TH DESTROYER SQUADRON', uses: ['ZULFIQUAR'], with: 'Zulfiquar class frigates', base: 'KARACHI', fronts: SEA },
  { side: 'pakistan', arm: 'navy', name: '9TH AUXILIARY SQUADRON', uses: ['MOAWIN'], with: 'Fleet tankers Moawin and Nasr', base: 'KARACHI', fronts: SEA },
  { side: 'pakistan', arm: 'navy', name: '10TH PATROL SQUADRON', uses: ['AZMAT'], with: 'Azmat and Jurrat class missile boats', base: 'KARACHI', fronts: SEA },
  { side: 'pakistan', arm: 'navy', name: 'SUBMARINE FORCE', uses: ['HANGOR', 'SHUSHUK', 'AGOSTA'], with: 'Hangor and Khalid class submarines', base: 'KARACHI', fronts: SEA },

  // Missiles
  { side: 'pakistan', arm: 'missile', name: 'ARMY ROCKET FORCE', uses: ['FATAH'], with: 'Fatah-II ballistic and Fatah-4 cruise missiles' },
  { side: 'pakistan', arm: 'missile', name: 'STRATEGIC FORCES COMMAND', uses: ['SHAHEEN', 'GHAZNAVI', 'ABDALI', 'NASR', 'ABABEEL', 'BABUR MISSILE'], with: 'Shaheen, Ghaznavi, Abdali, Nasr and Babur missiles' },
  { side: 'india', arm: 'missile', name: 'STRATEGIC FORCES COMMAND', uses: ['PRITHVI', 'AGNI', 'SHAURYA'], with: 'Prithvi, Agni and Shaurya missiles' },
  { side: 'india', arm: 'missile', name: 'MISSILE REGIMENTS', uses: ['BRAHMOS', 'PRALAY'], with: 'BrahMos and Pralay missiles' },
];

/** The unit a tank, aircraft or ship belongs to on this front. n tells one from the next, so that they share the regiments. */
export function unitOf(side: WarSide, front: WarTheaterId, label: string, n: number): UnitName | null {
  const all = UNITS.filter((u) => u.side === side && (!u.fronts || u.fronts.includes(front)) && u.uses.some((w) => label.includes(w)));
  return all.length ? all[n % all.length] : null;
}

/** Answers already given, as the display asks for them in every frame. */
const known = new Map<string, string>();

/** The name of the unit that something in the game belongs to, or '' in the world war and for whatever has none. */
export function unitName(side: BlocId, front: TheaterId | undefined, label: string, id: string): string {
  if ((side !== 'india' && side !== 'pakistan') || !front) return '';
  const key = `${side} ${front} ${label} ${id}`;
  let name = known.get(key);
  if (name === undefined) known.set(key, (name = unitOf(side, front as WarTheaterId, label, Number(id.replace(/\D/g, '')))?.name ?? ''));
  return name;
}

/** The units of an arm that a front can meet. Squadrons fly to every front, so only the armour and the ships differ. */
export const unitsOn = (side: WarSide, front: WarTheaterId, arm: UnitName['arm']): UnitName[] => UNITS.filter((u) => u.side === side && u.arm === arm && (!u.fronts || u.fronts.includes(front)));
/** Squadrons that live on an airfield of the map. */
export const squadronsAt = (side: WarSide, base: string): UnitName[] => UNITS.filter((u) => u.arm === 'air' && u.side === side && u.base === base);

/** "3RD CAVALRY" as it is written in a sentence. */
export const readable = (name: string): string =>
  name
    .toLowerCase()
    .replace(/(^|[\s(])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
    .replace('(Ff)', '(FF)');
