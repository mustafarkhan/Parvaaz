import type { AircraftId, BlocId } from '../types/sim';

export type NationId =
  | 'usa' | 'uk' | 'france' | 'germany' | 'italy' | 'spain' | 'turkey' | 'sweden' | 'greece' | 'poland'
  | 'russia' | 'india' | 'iran' | 'nkorea'
  | 'china' | 'pakistan'
  | 'japan' | 'skorea' | 'australia' | 'israel' | 'saudi' | 'uae' | 'egypt' | 'brazil' | 'ukraine' | 'malaysia' | 'taiwan' | 'vietnam';

export interface Nation {
  name: string;
  /** As written in brackets behind the type of a unit. */
  label: RegExp;
  /** Painted on the side of the body, and on the fin. */
  force: string;
  serial: string;
  number: string;
  /** Colour of the lettering. */
  ink: string;
}

const INK = '#23282c';
export const NATIONS: Record<NationId, Nation> = {
  usa: { name: 'United States', label: /\((USA|US)\)/, force: 'U.S. AIR FORCE', serial: 'AF 90-481', number: '481', ink: INK },
  uk: { name: 'United Kingdom', label: /\(UK\)/, force: 'ROYAL AIR FORCE', serial: 'ZK 348', number: '348', ink: INK },
  france: { name: 'France', label: /\(FRANCE\)/, force: "ARMÉE DE L'AIR", serial: '118-EF', number: '46', ink: INK },
  germany: { name: 'Germany', label: /\(GERMANY\)/, force: 'LUFTWAFFE', serial: '31+17', number: '3117', ink: INK },
  italy: { name: 'Italy', label: /\(ITALY\)/, force: 'AERONAUTICA MILITARE', serial: 'MM 7324', number: '36-12', ink: INK },
  spain: { name: 'Spain', label: /\(SPAIN\)/, force: 'EJÉRCITO DEL AIRE', serial: 'C.16-42', number: '11-22', ink: INK },
  turkey: { name: 'Türkiye', label: /\(T(Ü|U)RK(İ|I)YE\)/, force: 'TÜRK HAVA KUVVETLERİ', serial: '93-0682', number: '682', ink: INK },
  sweden: { name: 'Sweden', label: /\(SWEDEN\)/, force: 'FLYGVAPNET', serial: '39 179', number: '179', ink: INK },
  greece: { name: 'Greece', label: /\(GREECE\)/, force: 'ΠΟΛΕΜΙΚΗ ΑΕΡΟΠΟΡΙΑ', serial: '539', number: '539', ink: INK },
  poland: { name: 'Poland', label: /\(POLAND\)/, force: 'SIŁY POWIETRZNE', serial: '4052', number: '4052', ink: INK },
  russia: { name: 'Russia', label: /\(RUSSIA\)/, force: 'ВКС РОССИИ', serial: 'RF-95813', number: '08', ink: '#a32626' },
  india: { name: 'India', label: /\(INDIA\)/, force: 'INDIAN AIR FORCE', serial: 'SB 042', number: '042', ink: INK },
  iran: { name: 'Iran', label: /\(IRAN\)/, force: 'I.R.I.A.F.', serial: '3-6049', number: '49', ink: INK },
  nkorea: { name: 'North Korea', label: /\(NORTH KOREA\)/, force: '조선인민군', serial: '550', number: '550', ink: '#a32626' },
  china: { name: 'China', label: /\(CHINA\)/, force: '中国空军', serial: '78231', number: '78231', ink: '#c0a23a' },
  pakistan: { name: 'Pakistan', label: /\(PAKISTAN\)/, force: 'PAKISTAN AIR FORCE', serial: '22-106', number: '106', ink: INK },
  japan: { name: 'Japan', label: /\(JAPAN\)/, force: '航空自衛隊', serial: '89-8705', number: '705', ink: INK },
  skorea: { name: 'South Korea', label: /\(SOUTH KOREA\)/, force: '대한민국 공군', serial: '02-018', number: '018', ink: INK },
  australia: { name: 'Australia', label: /\(AUSTRALIA\)/, force: 'ROYAL AUSTRALIAN AIR FORCE', serial: 'A44-213', number: '213', ink: INK },
  israel: { name: 'Israel', label: /\(ISRAEL\)/, force: 'חיל האוויר', serial: '542', number: '542', ink: INK },
  saudi: { name: 'Saudi Arabia', label: /\(SAUDI ARABIA\)/, force: 'القوات الجوية الملكية السعودية', serial: '1024', number: '1024', ink: '#1c5a35' },
  uae: { name: 'United Arab Emirates', label: /\(UAE\)/, force: 'UAE AIR FORCE', serial: '3042', number: '3042', ink: INK },
  egypt: { name: 'Egypt', label: /\(EGYPT\)/, force: 'EGYPTIAN AIR FORCE', serial: '9354', number: '9354', ink: INK },
  brazil: { name: 'Brazil', label: /\(BRAZIL\)/, force: 'FORÇA AÉREA BRASILEIRA', serial: 'FAB 4101', number: '4101', ink: INK },
  ukraine: { name: 'Ukraine', label: /\(UKRAINE\)/, force: 'ПОВІТРЯНІ СИЛИ', serial: '39', number: '39', ink: '#1f4f94' },
  malaysia: { name: 'Malaysia', label: /\(MALAYSIA\)/, force: 'TUDM', serial: 'M52-05', number: '05', ink: INK },
  taiwan: { name: 'Taiwan', label: /\(TAIWAN\)/, force: 'ROCAF', serial: '6672', number: '6672', ink: INK },
  vietnam: { name: 'Vietnam', label: /\(VIETNAM\)/, force: 'KHÔNG QUÂN VIỆT NAM', serial: '8583', number: '8583', ink: '#a32626' },
};

/** The countries of each side. The first one owns whatever carries no country in its name. */
export const MEMBERS: Record<BlocId, NationId[]> = {
  china_pak: ['china', 'pakistan'],
  nato: ['usa', 'uk', 'france', 'germany', 'italy', 'spain', 'turkey', 'sweden', 'greece', 'poland'],
  russia: ['russia', 'india', 'iran', 'nkorea'],
  world: ['australia', 'japan', 'skorea', 'israel', 'saudi', 'uae', 'egypt', 'brazil', 'ukraine', 'malaysia', 'taiwan', 'vietnam'],
  india: ['india'],
  pakistan: ['pakistan'],
};

/** Who flies each jet, the best known first. Jets that are not listed belong to one country only. */
const OPERATORS: Partial<Record<AircraftId, NationId[]>> = {
  j20: ['china'], j35: ['china', 'pakistan'], j15: ['china'], j16: ['china'], h6k: ['china'], h20: ['china'],
  j10c: ['china', 'pakistan'],
  jf17: ['pakistan'],
  f16: ['usa', 'turkey', 'greece', 'poland', 'pakistan', 'uae', 'egypt', 'skorea', 'taiwan', 'israel'],
  f16a: ['taiwan', 'pakistan'],
  f16i: ['israel'],
  f15: ['usa', 'skorea', 'japan', 'israel', 'saudi'],
  f35: ['usa', 'uk', 'italy', 'japan', 'skorea', 'australia', 'israel'],
  fa18: ['usa', 'australia'],
  f14: ['usa', 'iran'],
  eurofighter: ['uk', 'germany', 'italy', 'spain', 'saudi'],
  rafale: ['france', 'greece', 'india', 'egypt', 'uae'],
  gripen: ['sweden', 'brazil'],
  mirage2000: ['france', 'greece', 'india', 'uae', 'taiwan'],
  mirage4: ['france'],
  mirage5: ['pakistan'],
  ldmf: ['pakistan'],
  kf21: ['skorea'],
  su30: ['russia', 'india', 'china', 'vietnam'],
  su35: ['russia', 'china'],
  su27: ['russia', 'china', 'ukraine'],
  su30mkm: ['malaysia'],
  su25: ['russia', 'ukraine'],
  su57: ['russia', 'india'], su34: ['russia'], mig31: ['russia'], tu22m: ['russia'], tu95: ['russia'], tu148: ['russia'], tu160: ['russia'],
  mig29: ['russia', 'india', 'iran', 'nkorea', 'ukraine', 'poland'],
  mig21: ['nkorea', 'india'],
  tejas: ['india'],
};

/** The countries of a side that fly this jet, the usual one first. */
export function flownBy(side: BlocId, id: AircraftId): NationId[] {
  const all = OPERATORS[id] ?? ['usa'];
  const ours = all.filter((n) => MEMBERS[side].includes(n));
  return ours.length ? ours : [all[0]];
}

/** Units whose name gives the country away without naming it. */
const BY_TYPE: Array<[RegExp, NationId]> = [[/E-767/, 'japan'], [/PREDATOR ISR/, 'uae'], [/PHALCON|NETRA|HERON|DRISHTI|GLOBAL 5000|MKI/, 'india'], [/ERIEYE|KJ-500|HAVA SOJ|DA-20|SHAHPAR|YIHA/, 'pakistan']];

/** The country a unit belongs to, from its label, and otherwise from its side. */
export function nationOf(label: string, side: BlocId, id?: AircraftId): NationId {
  const named = (Object.keys(NATIONS) as NationId[]).find((n) => NATIONS[n].label.test(label));
  if (named) return named;
  const typed = BY_TYPE.find(([re]) => re.test(label))?.[1];
  if (typed && MEMBERS[side].includes(typed)) return typed;
  if (/BAYRAKTAR|KIZILELMA/.test(label)) return side === 'nato' ? 'turkey' : side === 'world' ? 'ukraine' : MEMBERS[side][0];
  return id ? flownBy(side, id)[0] : MEMBERS[side][0];
}

interface Export {
  name: string;
  shortName: string;
  flag: string;
  description: string;
}
/** Jets that go by another name in the country that buys them. */
const EXPORTS: Partial<Record<AircraftId, Partial<Record<NationId, Export>>>> = {
  j35: {
    pakistan: {
      name: 'SHENYANG J-35AE',
      shortName: 'J-35AE',
      flag: 'PAK',
      description: 'The export J-35 in the colours of the Pakistan Air Force: a twin-engine stealth fighter with a very small frontal radar cross-section, PL-15 missiles in its bays and a panoramic glass cockpit. The PL-17 under its wings, against radar planes, is a possible future fit.',
    },
  },
  su30: {
    india: {
      name: 'SUKHOI SU-30MKI FLANKER-H',
      shortName: 'SU-30MKI',
      flag: 'IND',
      description: 'The Indian Su-30, built by HAL: a two-seat Flanker with canards and thrust-vectoring engines, Astra missiles for the air and BrahMos for ships.',
    },
  },
  su57: {
    india: {
      name: 'SUKHOI SU-57E FELON',
      shortName: 'SU-57E',
      flag: 'IND',
      description: 'The export Su-57 in the colours of the Indian Air Force: a stealth fighter with thrust-vectoring engines, cheek radars beside the main one and long-range R-37M missiles.',
    },
  },
};

export function exportOf(id: AircraftId, nation: NationId): Export | undefined {
  return EXPORTS[id]?.[nation];
}

/** The jet under the name that it has in this country. */
export function specIn<T extends { id: AircraftId; name: string; shortName: string }>(spec: T, nation: NationId): T {
  const sold = exportOf(spec.id, nation);
  return sold ? { ...spec, name: sold.name, shortName: sold.shortName } : spec;
}
