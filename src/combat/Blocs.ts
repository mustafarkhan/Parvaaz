import { AircraftId, BlocId, TheaterId, WarSide } from '../types/sim';
import type { ShipModelId } from './ShipModels';

export interface BlocFighter {
  glb: AircraftId;
  label: string;
  rwr: string;
  hasEscortEw?: boolean;
}

/** One class of ship a navy sails; without a model it is built from parts. */
export interface ShipType {
  label: string;
  model?: ShipModelId;
}

/** Names of the units added by WarForces. The label also picks the model. */
export interface WarLabels {
  /** Rocket launchers and guns. Lists take turns. */
  rockets: string[];
  ballistic: string[];
  manpad: string;
  flak: string;
  ifv: string[];
  truck: string[];
  missileBoat: ShipType[];
  seaDrone: ShipType[];
  uuv: string;
  recon: string[];
  /** Attack helicopters, and those that carry troops. */
  attackHelo: string[];
  transportHelo: string[];
  loyal: string;
}

/** A plane that fills radars with noise, or one that only listens to them. */
export interface EwPlane {
  label: string;
  jams: boolean;
}

/** One side of the war. The same forces are used whether the bloc is the player's own or the enemy. */
export interface BlocConfig {
  id: BlocId;
  name: string;
  short: string;
  members: string;
  /** Aircraft a pilot of this side may fly. */
  roster: AircraftId[];
  /** Fighters its air forces send up, with the country that flies them. */
  fighters: BlocFighter[];
  awacsLabel: string;
  uavLabel: string;
  strikeDroneLabel: string;
  raiderDroneLabels: string[];
  c2Label: string;
  ewLabel: string;
  longSamLabel: string;
  longSamRangeM: number;
  /** Batteries take turns. The label also picks the model. */
  medSamLabels: string[];
  medSamRangeM: number;
  /** Waves alternate between these. */
  shoradLabels: string[];
  /** Batteries that shoot down missiles: near the ground, and high up. */
  lowShieldLabel: string;
  highShieldLabel: string;
  /** A second battery against ballistic missiles, for a side that has one. */
  outerShieldLabel?: string;
  /** Launchers of its own missile force, standing at home. */
  missileForce: string[];
  /** Tanks take turns along the line. The label also picks the model. */
  tanks: string[];
  /** The classes of each kind take turns. Fleets with a `carrier` mostly sail it as the protected ship instead of `landing`. */
  ships: Record<'destroyer' | 'frigate' | 'landing' | 'attackSub', ShipType[]> & { carrier?: ShipType[] };
  war: WarLabels;
  /** The plane that jams or listens for this side, if it has one. */
  ewPlane?: EwPlane;
  submarine: { label: string; model: ShipModelId };
  /** Jet parked on the deck of the home carrier. */
  deckJet: string;
  /** Transports, tankers and patrol planes parked at the home air base. */
  parked: string[];
}

export const BLOCS: Record<BlocId, BlocConfig> = {
  china_pak: {
    id: 'china_pak',
    name: 'CHINA, PAKISTAN & ALLIES',
    short: 'CHN/PAK',
    members: 'China, Pakistan and their allies',
    roster: ['j20', 'j35', 'j15', 'j10c', 'jf17', 'ldmf', 'j16', 'h6k', 'h20', 'f16', 'mirage5', 'su35', 'su30', 'su27'],
    fighters: [
      { glb: 'j20', label: 'J-20A (CHINA)', rwr: '20', hasEscortEw: true },
      { glb: 'j10c', label: 'J-10CE (PAKISTAN)', rwr: '10', hasEscortEw: true },
      { glb: 'j35', label: 'J-35 (CHINA)', rwr: 'J5' },
      { glb: 'j15', label: 'J-15 (CHINA)', rwr: 'J1', hasEscortEw: true },
      { glb: 'jf17', label: 'JF-17C (PAKISTAN)', rwr: 'JF' },
      { glb: 'j16', label: 'J-16 (CHINA)', rwr: 'J6', hasEscortEw: true },
      { glb: 'su35', label: 'SU-35S (CHINA)', rwr: '35', hasEscortEw: true },
      { glb: 'su30', label: 'SU-30MKK (CHINA)', rwr: '30' },
      { glb: 'f16', label: 'F-16C (PAKISTAN)', rwr: '16' },
    ],
    awacsLabel: 'KJ-2000 AWACS',
    uavLabel: 'WING LOONG I ISR',
    strikeDroneLabel: 'GJ-11 SHARP SWORD UCAV',
    raiderDroneLabels: ['ASN-301 ATTACK DRONE'],
    c2Label: 'JY-27A VHF ANTI-STEALTH C2',
    ewLabel: 'JN-1101 BROADBAND EW',
    longSamLabel: 'HQ-9B LONG-RANGE ADS',
    longSamRangeM: 20500,
    medSamLabels: ['HQ-11 (FM-3000) MEDIUM SAM', 'HQ-2 BATTERY (PAKISTAN)'],
    medSamRangeM: 13800,
    shoradLabels: ['HQ-17A MISSILE CARRIER', 'FK-2000 GUN-MISSILE SYSTEM'],
    lowShieldLabel: 'HQ-11 POINT DEFENCE',
    highShieldLabel: 'HQ-19 BATTERY',
    outerShieldLabel: 'HQ-26 BATTERY',
    missileForce: ['SHAHEEN-III MISSILE LAUNCHER (PAKISTAN)', 'ABABEEL MISSILE LAUNCHER (PAKISTAN)', 'GHAURI MISSILE LAUNCHER (PAKISTAN)', 'NASR MISSILE LAUNCHER (PAKISTAN)'],
    tanks: ['ZTZ-99A MAIN BATTLE TANK', 'AL-KHALID-I TANK (PAKISTAN)', 'ZTZ-99A2 MAIN BATTLE TANK'],
    ships: {
      destroyer: [{ label: 'TYPE 055 DESTROYER', model: 'type055' }],
      frigate: [{ label: 'TYPE 054A FRIGATE', model: 'type054a' }, { label: 'TYPE 053H3 FRIGATE', model: 'jiangwei' }],
      landing: [{ label: 'TYPE 071 LANDING SHIP', model: 'type071' }, { label: 'CONTAINER SHIP WITH HIDDEN MISSILES', model: 'container_ship' }],
      carrier: [{ label: 'TYPE 001 CARRIER LIAONING' }, { label: 'PROJECT 707 CARRIER', model: 'carrier_707' }],
      attackSub: [{ label: 'HANGOR-CLASS SUBMARINE', model: 'hangor' }],
    },
    war: {
      rockets: ['PLZ-05 HOWITZER', 'SH-15 HOWITZER (PAKISTAN)', 'PHL-11 ROCKET LAUNCHER'], ballistic: ['SHAHEEN-I MISSILE LAUNCHER (PAKISTAN)', 'FATAH-II MISSILE LAUNCHER (PAKISTAN)', 'GHAZNAVI MISSILE LAUNCHER (PAKISTAN)', 'DF-15B MISSILE LAUNCHER', 'GHAURI MISSILE LAUNCHER (PAKISTAN)'], manpad: 'QW-2 MISSILE TEAM', flak: 'TYPE 59 FLAK GUN',
      ifv: ['ZLT-11 ASSAULT GUN', 'ZBD-04 FIGHTING VEHICLE'], truck: ['DONGFENG SUPPLY TRUCK', 'ARMOURED SUPPLY CAR'], missileBoat: [{ label: 'TYPE 022 MISSILE BOAT', model: 'type022' }], seaDrone: [{ label: 'JARI SEA DRONE' }],
      uuv: 'HSU-001 UNDERWATER DRONE', recon: ['BZK-005 SPOTTER DRONE', 'WING LOONG I SPOTTER DRONE'], attackHelo: ['Z-10W ATTACK HELICOPTER', 'Z-10ME ATTACK HELICOPTER (PAKISTAN)', 'MI-35M HIND (PAKISTAN)'], transportHelo: ['Z-8 TRANSPORT HELICOPTER', 'MI-171 TRANSPORT HELICOPTER'], loyal: 'FH-97A',
    },
    submarine: { label: 'TYPE 094 SUBMARINE', model: 'borei' },
    deckJet: 'j-15',
    parked: ['y20', 'y20'],
  },
  nato: {
    id: 'nato',
    name: 'NATO',
    short: 'NATO',
    members: 'USA, UK, France, Germany, Italy, Türkiye, Sweden and the rest of NATO',
    roster: ['f22', 'f35', 'f15', 'f16', 'fa18', 'a10', 'f14', 'b1b', 'b2', 'b52', 'eurofighter', 'rafale', 'gripen', 'mirage2000', 'mirage4'],
    fighters: [
      { glb: 'eurofighter', label: 'TYPHOON (UK)', rwr: 'EF', hasEscortEw: true },
      { glb: 'f35', label: 'F-35A (USA)', rwr: '35' },
      { glb: 'rafale', label: 'RAFALE F4 (FRANCE)', rwr: 'RF', hasEscortEw: true },
      { glb: 'f22', label: 'F-22A (USA)', rwr: '22' },
      { glb: 'gripen', label: 'JAS 39C (SWEDEN)', rwr: '39', hasEscortEw: true },
      { glb: 'f16', label: 'F-16V (TÜRKIYE)', rwr: '16' },
      { glb: 'fa18', label: 'F/A-18F (USA)', rwr: '18', hasEscortEw: true },
      { glb: 'mirage2000', label: 'MIRAGE 2000-5 (GREECE)', rwr: 'M2' },
    ],
    awacsLabel: 'E-3G SENTRY AWACS',
    uavLabel: 'MQ-9B JTAC ISR',
    strikeDroneLabel: 'X-47B UCAV',
    raiderDroneLabels: ['LUCAS ATTACK DRONE'],
    c2Label: 'AN/MPQ-65 PATRIOT C2',
    ewLabel: 'SCORPIUS-G DRFM EW',
    longSamLabel: 'MIM-104F PATRIOT PAC-3',
    longSamRangeM: 21000,
    medSamLabels: ['IRIS-T SLM BATTERY', 'NASAMS-3 BATTERY', 'SAMP/T MAMBA BATTERY (FRANCE)', 'SKY SABRE BATTERY (UK)'],
    medSamRangeM: 14000,
    shoradLabels: ['GEPARD FLAK TANK (ROMANIA)', 'CROTALE NG (FRANCE)', 'SKYRANGER 30 SHORAD'],
    lowShieldLabel: 'NASAMS-3 POINT DEFENCE',
    highShieldLabel: 'THAAD BATTERY',
    missileForce: ['ATACMS MISSILE LAUNCHER'],
    tanks: ['LEOPARD 2A6M TANK', 'M1A2 SEPV2 ABRAMS TANK', 'LECLERC AZUR TANK (FRANCE)', 'CHALLENGER 3 TANK (UK)', 'ALTAY TANK (TÜRKIYE)', 'CHALLENGER 2 TANK (UK)', 'LEOPARD 2A4M TANK', 'M1A2 ABRAMS TANK', 'LEOPARD 2A4 TANK'],
    ships: {
      destroyer: [{ label: 'ARLEIGH BURKE DESTROYER', model: 'burke' }, { label: 'TYPE 45 DESTROYER (UK)', model: 'type45' }, { label: 'ZUMWALT-CLASS DESTROYER', model: 'zumwalt' }],
      frigate: [{ label: 'OLIVER HAZARD PERRY FRIGATE (TÜRKIYE)', model: 'perry' }],
      landing: [{ label: 'MISTRAL LANDING SHIP (FRANCE)', model: 'mistral' }],
      carrier: [{ label: 'GERALD R. FORD-CLASS CARRIER', model: 'carrier_us' }, { label: 'QUEEN ELIZABETH-CLASS CARRIER (UK)', model: 'carrier_qe' }, { label: 'CHARLES DE GAULLE CARRIER', model: 'degaulle' }],
      attackSub: [{ label: 'VIRGINIA-CLASS SUBMARINE', model: 'virginia' }, { label: 'VANGUARD-CLASS SUBMARINE (UK)', model: 'vanguard' }, { label: 'SEAWOLF-CLASS SUBMARINE', model: 'seawolf' }],
    },
    war: {
      rockets: ['M142 HIMARS', 'M109 PALADIN HOWITZER'], ballistic: ['HIMARS ATACMS LAUNCHER'], manpad: 'STINGER MISSILE TEAM', flak: 'CENTURION PHALANX GUN',
      ifv: ['M2A3 BRADLEY FIGHTING VEHICLE', 'M1128 STRYKER GUN CARRIER', 'GRIFFON TROOP CARRIER (FRANCE)', 'BOXER FIGHTING VEHICLE', 'M728 ENGINEER TANK'], truck: ['M1165 HUMVEE', 'TITAN BRIDGE LAYER (UK)', 'ARMOURED SUPPLY CAR'], missileBoat: [{ label: 'STRIDSBÅT 90H COMBAT BOAT (SWEDEN)', model: 'cb90' }, { label: 'SKJOLD MISSILE BOAT', model: 'corvette' }], seaDrone: [{ label: 'GARC SEA DRONE' }],
      uuv: 'ORCA UNDERWATER DRONE', recon: ['BAYRAKTAR TB2 SPOTTER DRONE', 'MQ-1 PREDATOR SPOTTER DRONE'], attackHelo: ['AH-64E APACHE', 'TIGER HAD ATTACK HELICOPTER (FRANCE)'], transportHelo: ['V-22 OSPREY', 'SH-60B SEAHAWK', 'MH-X SILENT HAWK', 'MI-17 TRANSPORT HELICOPTER (POLAND)'], loyal: 'KIZILELMA (TÜRKIYE)',
    },
    submarine: { label: 'COLUMBIA-CLASS SUBMARINE', model: 'columbia' },
    deckJet: 'fa-18',
    parked: ['c17', 'kc135', 'c17_raf', 'p3', 'c141'],
  },
  russia: {
    id: 'russia',
    name: 'RUSSIA, INDIA, IRAN & NORTH KOREA',
    short: 'RUS/IND',
    members: 'Russia, India, Iran, North Korea and their allies',
    roster: ['su57', 'su35', 'su30', 'su27', 'su34', 'su25', 'mig29', 'mig31', 'mig21', 'tejas', 'tu22m', 'tu95', 'tu160', 'tu148', 'f14', 'rafale', 'mirage2000'],
    fighters: [
      { glb: 'su57', label: 'SU-57 (RUSSIA)', rwr: '57', hasEscortEw: true },
      { glb: 'su30', label: 'SU-30MKI (INDIA)', rwr: '30', hasEscortEw: true },
      { glb: 'su35', label: 'SU-35S (RUSSIA)', rwr: '35', hasEscortEw: true },
      { glb: 'mig29', label: 'MIG-29 (NORTH KOREA)', rwr: '29' },
      { glb: 'tejas', label: 'TEJAS (INDIA)', rwr: 'TJ', hasEscortEw: true },
      { glb: 'rafale', label: 'RAFALE (INDIA)', rwr: 'RF', hasEscortEw: true },
      { glb: 'mig29', label: 'MIG-29 (IRAN)', rwr: '29' },
      { glb: 'mig21', label: 'MIG-21BIS (NORTH KOREA)', rwr: '21' },
      { glb: 'f14', label: 'F-14A (IRAN)', rwr: '14' },
      { glb: 'mig31', label: 'MIG-31BM (RUSSIA)', rwr: '31', hasEscortEw: true },
      { glb: 'mirage2000', label: 'MIRAGE 2000I (INDIA)', rwr: 'M2' },
      { glb: 'su34', label: 'SU-34 (RUSSIA)', rwr: '34', hasEscortEw: true },
    ],
    awacsLabel: 'A-50U AWACS',
    uavLabel: 'ORION ISR',
    strikeDroneLabel: 'S-70 OKHOTNIK UCAV',
    raiderDroneLabels: ['SHAHED-136 ATTACK DRONE', 'GERAN-5 ATTACK DRONE', 'SHAHED-107 ATTACK DRONE'],
    c2Label: '91N6E BIG-BIRD C2',
    ewLabel: '1L267 KRASUKHA-4 EW',
    longSamLabel: 'S-400 TRIUMF (SA-21)',
    longSamRangeM: 21500,
    medSamLabels: ['BUK-M3 (SA-17)', 'BAVAR-373 BATTERY (IRAN)'],
    medSamRangeM: 14200,
    shoradLabels: ['PANTSIR-S2 (SA-22)', 'TOR-M2 (SA-15)'],
    lowShieldLabel: 'PANTSIR-SM POINT DEFENCE',
    highShieldLabel: 'S-500 PROMETHEUS BATTERY',
    missileForce: ['ISKANDER-M MISSILE LAUNCHER'],
    tanks: ['T-90M PRORYV MBT', 'T-80BVM MBT', 'T-90A MBT'],
    ships: {
      destroyer: [{ label: 'LIDER-CLASS DESTROYER', model: 'lider' }, { label: 'INS VISAKHAPATNAM DESTROYER (INDIA)', model: 'visakhapatnam' }, { label: 'KRESTA II-CLASS CRUISER', model: 'kresta' }],
      frigate: [{ label: 'ADMIRAL GORSHKOV FRIGATE', model: 'gorshkov' }, { label: 'STEREGUSHCHIY-CLASS CORVETTE', model: 'steregushchiy' }, { label: 'SOVREMENNY-CLASS DESTROYER', model: 'sovremenny' }],
      landing: [{ label: 'SHADOW FLEET TANKER', model: 'tanker' }, { label: 'IVAN GREN LANDING SHIP' }],
      carrier: [{ label: 'INS VIKRAMADITYA CARRIER (INDIA)', model: 'carrier_baku' }, { label: 'INS VIKRANT CARRIER (INDIA)', model: 'carrier_vikrant' }, { label: 'KUZNETSOV-CLASS CARRIER' }],
      attackSub: [{ label: 'KILO-CLASS SUBMARINE', model: 'kilo' }, { label: 'SINPO-CLASS SUBMARINE (NORTH KOREA)', model: 'sinpo' }],
    },
    war: {
      rockets: ['ZEMLEDELIYE ROCKET LAUNCHER', 'BM-21 GRAD ROCKET LAUNCHER'], ballistic: ['HWASONG-16B MISSILE LAUNCHER', 'ISKANDER-M MISSILE LAUNCHER', 'ZOLFAGHAR MISSILE LAUNCHER', 'R-36M2 MISSILE SILO', 'KHEIBAR SHEKAN MISSILE LAUNCHER (IRAN)', 'FATTAH MISSILE LAUNCHER (IRAN)'], manpad: 'IGLA-S MISSILE TEAM', flak: 'S-60 FLAK GUN',
      ifv: ['BMP-3M FIGHTING VEHICLE', 'BTR-70 TROOP CARRIER', 'BMP-2 FIGHTING VEHICLE'], truck: ['URAL SUPPLY TRUCK'], missileBoat: [{ label: 'KARAKURT MISSILE BOAT', model: 'corvette' }], seaDrone: [{ label: 'IRANIAN SEA DRONE' }],
      uuv: 'POSEIDON UNDERWATER DRONE', recon: ['MOHAJER-6 SPOTTER DRONE', 'SUPERCAM S350 SPOTTER DRONE'], attackHelo: ['MI-28NM HAVOC', 'MI-35M HIND', 'MI-28N HAVOC'], transportHelo: ['MI-8MTV TRANSPORT HELICOPTER', 'MI-8AMTSH TRANSPORT HELICOPTER', 'MI-35M HIND TROOP CARRIER'], loyal: 'CATS WARRIOR',
    },
    submarine: { label: 'BOREI-CLASS SUBMARINE', model: 'borei' },
    deckJet: 'su-27',
    parked: [],
  },
  world: {
    id: 'world',
    name: 'REST OF THE WORLD',
    short: 'WORLD',
    members: 'Japan, South Korea, Australia, Israel, Saudi Arabia, UAE, Egypt, Brazil, Ukraine and others',
    roster: ['kf21', 'f35', 'f15', 'f16', 'fa18', 'eurofighter', 'rafale', 'gripen', 'mirage2000', 'mig29', 'su27', 'su30', 'su25', 'su30mkm', 'f16a', 'f16i'],
    fighters: [
      { glb: 'f35', label: 'F-35A (JAPAN)', rwr: '35' },
      { glb: 'kf21', label: 'KF-21A (SOUTH KOREA)', rwr: '21', hasEscortEw: true },
      { glb: 'f15', label: 'F-15K (SOUTH KOREA)', rwr: '15', hasEscortEw: true },
      { glb: 'fa18', label: 'F/A-18F (AUSTRALIA)', rwr: '18', hasEscortEw: true },
      { glb: 'rafale', label: 'RAFALE (EGYPT)', rwr: 'RF', hasEscortEw: true },
      { glb: 'eurofighter', label: 'TYPHOON (SAUDI ARABIA)', rwr: 'EF', hasEscortEw: true },
      { glb: 'gripen', label: 'GRIPEN (BRAZIL)', rwr: '39' },
      { glb: 'f16', label: 'F-16E (UAE)', rwr: '16' },
      { glb: 'su27', label: 'SU-27 (UKRAINE)', rwr: '27' },
      { glb: 'f16i', label: 'F-16C BARAK (ISRAEL)', rwr: '16', hasEscortEw: true },
      { glb: 'su30mkm', label: 'SU-30MKM (MALAYSIA)', rwr: '30' },
      { glb: 'f16a', label: 'F-16A MLU (TAIWAN)', rwr: '16' },
    ],
    awacsLabel: 'E-767 AWACS',
    uavLabel: 'RQ-1E PREDATOR ISR',
    strikeDroneLabel: 'MQ-28 GHOST BAT UCAV',
    raiderDroneLabels: ['FP-5 FLAMINGO CRUISE MISSILE (UKRAINE)', 'HAROP ATTACK DRONE', 'FPV STRIKE DRONE (UKRAINE)'],
    c2Label: 'GREEN PINE RADAR C2',
    ewLabel: 'GROUND EW JAMMER',
    longSamLabel: 'PATRIOT PAC-3 MSE',
    longSamRangeM: 20800,
    medSamLabels: ['IRIS-T SLM BATTERY (EGYPT)', 'NASAMS BATTERY (AUSTRALIA)', 'KM-SAM CHEONGUNG II'],
    medSamRangeM: 14000,
    shoradLabels: ['GEPARD FLAK TANK (UKRAINE)', 'K30 BIHO SHORAD'],
    lowShieldLabel: 'IRON DOME BATTERY',
    highShieldLabel: 'ARROW-3 BATTERY',
    missileForce: ['SAPSAN MISSILE LAUNCHER'],
    tanks: ['K2 BLACK PANTHER TANK (SOUTH KOREA)', 'M1A1 ABRAMS TANK', 'MERKAVA MK.2D TANK (ISRAEL)', 'LEOPARD 2 REVOLUTION TANK', 'BM OPLOT-T TANK (UKRAINE)', 'T-84BM TANK (UKRAINE)', 'MERKAVA MK.1B TANK (ISRAEL)', 'T-72B3 TANK (UKRAINE)'],
    ships: {
      destroyer: [{ label: 'SEJONG THE GREAT DESTROYER', model: 'sejong' }, { label: 'YI SUN-SIN DESTROYER (SOUTH KOREA)', model: 'yisunshin' }],
      frigate: [{ label: 'HUNTER-CLASS FRIGATE', model: 'hunter' }],
      landing: [{ label: 'IZUMO-CLASS HELICOPTER CARRIER' }],
      attackSub: [{ label: 'SON WON-IL-CLASS SUBMARINE', model: 'type214' }],
    },
    war: {
      rockets: ['HIMARS ROCKET LAUNCHER (UKRAINE)'], ballistic: ['SAPSAN MISSILE LAUNCHER (UKRAINE)', 'HYUNMOO MISSILE LAUNCHER'], manpad: 'CHIRON MISSILE TEAM', flak: 'BOFORS FLAK GUN',
      ifv: ['M2 BRADLEY FIGHTING VEHICLE (UKRAINE)', 'BTR-3E FIGHTING VEHICLE (UKRAINE)', 'BOXER CRV FIGHTING VEHICLE'], truck: ['MAXXPRO TROOP CAR (UKRAINE)', 'KOZAK-5 TROOP CAR (UKRAINE)', 'HUMVEE SUPPLY CAR (UKRAINE)', 'ARMOURED SUPPLY CAR'], missileBoat: [{ label: 'GUMDOKSURI MISSILE BOAT', model: 'corvette' }],
      seaDrone: [{ label: 'MAGURA V5 SEA DRONE', model: 'magura5' }, { label: 'SEA BABY SEA DRONE', model: 'seababy' }, { label: 'MAGURA V3 SEA DRONE', model: 'magura3' }, { label: 'SEA BABY SEA DRONE', model: 'seababy2' }],
      uuv: 'GHOST SHARK UNDERWATER DRONE', recon: ['BAYRAKTAR TB2 SPOTTER DRONE'], attackHelo: ['AH-64E APACHE (JAPAN)', 'MI-35M HIND (BRAZIL)'], transportHelo: ['MI-8 TRANSPORT HELICOPTER (UKRAINE)', 'V-22 OSPREY (JAPAN)', 'SH-60 SEAHAWK (AUSTRALIA)'], loyal: 'MQ-28 GHOST BAT',
    },
    submarine: { label: 'TAIGEI-CLASS SUBMARINE', model: 'washington' },
    deckJet: 'fa-18',
    parked: ['a330mrtt', 'c17', 'p3'],
  },
  india: {
    id: 'india',
    name: 'INDIA',
    short: 'INDIA',
    members: 'Indian Army, Air Force, Navy, Defence Space and Defence Cyber Agencies',
    roster: ['su57', 'rafale', 'su30', 'tejas', 'mirage2000', 'mig29'],
    fighters: [
      { glb: 'su57', label: 'SU-57E (INDIA)', rwr: '57', hasEscortEw: true },
      { glb: 'su30', label: 'SU-30MKI (INDIA)', rwr: '30', hasEscortEw: true },
      { glb: 'rafale', label: 'RAFALE EH (INDIA)', rwr: 'RF', hasEscortEw: true },
      { glb: 'tejas', label: 'TEJAS MK1A (INDIA)', rwr: 'TJ' },
      { glb: 'mirage2000', label: 'MIRAGE 2000I (INDIA)', rwr: 'M2' },
      { glb: 'mig29', label: 'MIG-29UPG (INDIA)', rwr: '29' },
    ],
    awacsLabel: 'A-50EI PHALCON AWACS',
    // India has no jamming plane in service. This one listens.
    ewPlane: { label: 'GLOBAL 5000 LISTENER', jams: false },
    uavLabel: 'HERON MK II ISR',
    strikeDroneLabel: 'HERON TP STRIKE UCAV',
    raiderDroneLabels: ['HAROP ATTACK DRONE'],
    c2Label: 'IACCS ARUDHRA RADAR C2',
    ewLabel: 'SAMYUKTA EW JAMMER',
    longSamLabel: 'S-400 SUDARSHAN BATTERY',
    longSamRangeM: 21500,
    medSamLabels: ['MRSAM (BARAK-8) BATTERY', 'AKASH BATTERY'],
    medSamRangeM: 14200,
    shoradLabels: ['TUNGUSKA GUN-MISSILE SYSTEM', 'SPYDER MISSILE CARRIER'],
    lowShieldLabel: 'AKASH POINT DEFENCE',
    highShieldLabel: 'S-400 SHIELD BATTERY',
    missileForce: ['BRAHMOS MISSILE LAUNCHER', 'PRALAY MISSILE LAUNCHER'],
    tanks: ['T-90S BHISHMA TANK', 'T-72M1 AJEYA TANK', 'ARJUN MK1 TANK'],
    ships: {
      destroyer: [{ label: 'INS VISAKHAPATNAM DESTROYER', model: 'visakhapatnam' }, { label: 'INS KOLKATA DESTROYER', model: 'visakhapatnam' }, { label: 'INS SURAT DESTROYER', model: 'visakhapatnam' }],
      frigate: [{ label: 'INS NILGIRI FRIGATE', model: 'nilgiri' }, { label: 'INS TAMAL FRIGATE', model: 'talwar' }, { label: 'INS TARAGIRI FRIGATE', model: 'nilgiri' }],
      landing: [{ label: 'INS JALASHWA LANDING SHIP', model: 'jalashwa' }],
      carrier: [{ label: 'INS VIKRANT CARRIER', model: 'carrier_vikrant' }, { label: 'INS VIKRAMADITYA CARRIER', model: 'carrier_baku' }],
      attackSub: [{ label: 'SINDHUGHOSH-CLASS SUBMARINE', model: 'kilo' }, { label: 'INS VAGSHEER SUBMARINE (KALVARI CLASS)', model: 'kalvari' }, { label: 'INS KALVARI SUBMARINE', model: 'kalvari' }],
    },
    war: {
      rockets: ['PINAKA ROCKET LAUNCHER', 'K9 VAJRA HOWITZER', 'SMERCH ROCKET LAUNCHER', 'BM-21 GRAD ROCKET LAUNCHER'], ballistic: ['PRALAY MISSILE LAUNCHER', 'BRAHMOS MISSILE LAUNCHER', 'PRITHVI-II MISSILE LAUNCHER', 'AGNI-P MISSILE LAUNCHER', 'SHAURYA MISSILE LAUNCHER', 'AGNI-I MISSILE LAUNCHER'], manpad: 'IGLA-S MISSILE TEAM', flak: 'L/70 FLAK GUN',
      ifv: ['BMP-2 SARATH FIGHTING VEHICLE'], truck: ['STALLION SUPPLY TRUCK'], missileBoat: [{ label: 'VEER-CLASS MISSILE BOAT', model: 'corvette' }], seaDrone: [{ label: 'MATANGI SEA DRONE' }],
      uuv: 'JALKAPI UNDERWATER DRONE', recon: ['HERON SPOTTER DRONE', 'DRISHTI-10 SPOTTER DRONE'], attackHelo: ['AH-64E APACHE (INDIA)', 'PRACHAND (INDIA)', 'MI-35 AKBAR (INDIA)'], transportHelo: ['MI-17V5 TRANSPORT HELICOPTER', 'DHRUV TRANSPORT HELICOPTER', 'CHINOOK TRANSPORT HELICOPTER'], loyal: 'CATS WARRIOR',
    },
    submarine: { label: 'INS ARIDHAMAN SUBMARINE', model: 'aridhaman' },
    deckJet: 'mig-29',
    parked: ['c17', 'c17'],
  },
  pakistan: {
    id: 'pakistan',
    name: 'PAKISTAN',
    short: 'PAKISTAN',
    members: 'Pakistan Army, Air Force, Navy, SUPARCO satellites and Cyber Command',
    roster: ['j35', 'ldmf', 'j10c', 'jf17', 'f16', 'f16a', 'mirage5'],
    fighters: [
      { glb: 'j35', label: 'J-35AE (PAKISTAN)', rwr: 'J5', hasEscortEw: true },
      { glb: 'j10c', label: 'J-10CE (PAKISTAN)', rwr: '10', hasEscortEw: true },
      { glb: 'jf17', label: 'JF-17C BLOCK III (PAKISTAN)', rwr: 'JF', hasEscortEw: true },
      { glb: 'ldmf', label: 'LDMF (PAKISTAN)', rwr: 'LD', hasEscortEw: true },
      { glb: 'f16', label: 'F-16C (PAKISTAN)', rwr: '16' },
      { glb: 'f16a', label: 'F-16A MLU (PAKISTAN)', rwr: '16' },
      { glb: 'mirage5', label: 'MIRAGE III EA (PAKISTAN)', rwr: 'M3' },
      { glb: 'mirage5', label: 'MIRAGE 5 ROSE (PAKISTAN)', rwr: 'M5' },
    ],
    awacsLabel: 'SAAB 2000 ERIEYE AWACS',
    ewPlane: { label: 'HAVA SOJ JAMMING PLANE', jams: true },
    uavLabel: 'WING LOONG II ISR',
    strikeDroneLabel: 'AKINCI STRIKE UCAV',
    raiderDroneLabels: ['YIHA-III ATTACK DRONE'],
    c2Label: 'YLC-8E ANTI-STEALTH C2',
    ewLabel: 'CHL-906 EW JAMMER',
    longSamLabel: 'HQ-9BE LONG-RANGE BATTERY',
    longSamRangeM: 20500,
    medSamLabels: ['LY-80 (HQ-16) BATTERY', 'HQ-16FE BATTERY'],
    medSamRangeM: 13800,
    shoradLabels: ['FM-90 (CROTALE) MISSILE CARRIER', 'OERLIKON GUN SYSTEM', 'HQ-17AE MISSILE CARRIER'],
    lowShieldLabel: 'HQ-11 POINT DEFENCE',
    // Pakistan has said that crews train on the HQ-19. No delivery has been announced.
    highShieldLabel: 'HQ-19 SHIELD BATTERY',
    missileForce: ['FATAH-4 MISSILE LAUNCHER', 'SHAHEEN-I MISSILE LAUNCHER'],
    tanks: ['AL-KHALID-I TANK', 'HAIDER (VT-4) TANK', 'T-80UD TANK'],
    ships: {
      destroyer: [{ label: 'PNS TUGHRIL FRIGATE', model: 'type054a' }, { label: 'PNS TAIMUR FRIGATE', model: 'type054a' }],
      frigate: [{ label: 'PNS BABUR FRIGATE', model: 'milgem' }, { label: 'PNS ZULFIQUAR FRIGATE', model: 'jiangwei' }, { label: 'PNS KHAIBAR FRIGATE', model: 'milgem' }],
      landing: [{ label: 'PNS MOAWIN FLEET TANKER', model: 'tanker' }],
      // Hangor was commissioned in April 2026. Her sister Shushuk was still on trials at the end of the year.
      attackSub: [{ label: 'PNS SAAD SUBMARINE (AGOSTA 90B)', model: 'khalid' }, { label: 'PNS HANGOR SUBMARINE', model: 'hangor' }, { label: 'PNS SHUSHUK, ON TRIALS', model: 'hangor' }],
    },
    war: {
      rockets: ['SH-15 HOWITZER', 'M109 HOWITZER', 'A-100 ROCKET LAUNCHER'], ballistic: ['FATAH-II MISSILE LAUNCHER', 'FATAH-4 MISSILE LAUNCHER', 'GHAZNAVI MISSILE LAUNCHER', 'ABDALI MISSILE LAUNCHER', 'NASR MISSILE LAUNCHER', 'SHAHEEN-III MISSILE LAUNCHER', 'ABABEEL MISSILE LAUNCHER', 'SHAHEEN-I MISSILE LAUNCHER'], manpad: 'ANZA MK-III MISSILE TEAM', flak: 'OERLIKON GDF FLAK GUN',
      ifv: ['TALHA TROOP CARRIER'], truck: ['ARMY SUPPLY TRUCK', 'MAXXPRO TROOP CAR'], missileBoat: [{ label: 'AZMAT-CLASS MISSILE BOAT', model: 'type022' }], seaDrone: [{ label: 'FAST ATTACK SEA DRONE' }],
      uuv: 'UNDERWATER ATTACK DRONE', recon: ['SHAHPAR-II SPOTTER DRONE', 'BAYRAKTAR TB2 SPOTTER DRONE', 'CH-4B SPOTTER DRONE', 'WING LOONG II SPOTTER DRONE'], attackHelo: ['Z-10ME ATTACK HELICOPTER', 'AH-1F COBRA (PAKISTAN)', 'MI-35M HIND'], // Pakistan has ordered no jet drone of this kind that is known.
      transportHelo: ['MI-17 TRANSPORT HELICOPTER'], loyal: 'DRONE WINGMAN (NO TYPE ORDERED)',
    },
    submarine: { label: 'PNS HANGOR SUBMARINE', model: 'hangor' },
    deckJet: 'jf-17',
    parked: ['p3', 'a330mrtt'],
  },
};

type Kit = Partial<Pick<BlocConfig, 'awacsLabel' | 'uavLabel' | 'ewPlane'>>;
const NETRA: Kit = { awacsLabel: 'NETRA MK1 AWACS' };
const FALCON: Kit = { ewPlane: { label: 'FALCON DA-20 JAMMER', jams: true } };
const Y8: Kit = { ewPlane: { label: 'Y-8 JAMMER, CONVERTING', jams: true } };
const SEAGUARDIAN: Kit = { uavLabel: 'MQ-9B SEAGUARDIAN ISR' };
const SHAHPAR: Kit = { uavLabel: 'SHAHPAR-II ISR' };
const CH4: Kit = { uavLabel: 'CH-4B ISR' };
/**
 * Radar planes, jammers and scouting drones near their real homes: Netra from Bathinda over the Punjab, sea drones over
 * the sea, Falcons from Mushaf over the Punjab, the Y-8 from Masroor over the coast. The rest of the choice is the game's own.
 */
const KITS: Partial<Record<TheaterId, Partial<Record<WarSide, Kit>>>> = {
  poonch: { india: NETRA, pakistan: SHAHPAR },
  kashmir: { pakistan: SHAHPAR },
  kargil: { pakistan: SHAHPAR },
  sialkot: { india: NETRA, pakistan: { ...FALCON, uavLabel: 'BAYRAKTAR TB2 ISR' } },
  lahore: { india: NETRA, pakistan: FALCON },
  jhelum: { india: NETRA, pakistan: FALCON },
  sutlej: { india: { ...NETRA, uavLabel: 'DRISHTI-10 ISR' }, pakistan: CH4 },
  thar: { pakistan: CH4 },
  sircreek: { india: SEAGUARDIAN, pakistan: Y8 },
  mumbai: { india: SEAGUARDIAN, pakistan: { ...Y8, ...CH4 } },
  karachi: { india: SEAGUARDIAN, pakistan: { ...Y8, ...CH4 } },
  // Neither has arrived: the KJ-500 is on order, and the Shahpar-III has not been handed over.
  islamabad: { pakistan: { awacsLabel: 'KJ-500 AWACS, ON ORDER', uavLabel: 'SHAHPAR-III, PROTOTYPE' } },
  delhi: { pakistan: { awacsLabel: 'KJ-500 AWACS, ON ORDER', uavLabel: 'AKINCI ISR' } },
};
// The map shortens a name above 24 letters and leaves out what stands in brackets, so what has not arrived says so within them.
const USUAL_KIT = Object.fromEntries((['india', 'pakistan'] as const).map((s) => [s, { awacsLabel: BLOCS[s].awacsLabel, uavLabel: BLOCS[s].uavLabel, ewPlane: BLOCS[s].ewPlane }])) as Record<WarSide, Kit>;

/** Gives India and Pakistan the planes and drones they fly on this front. Called before a mission sets up its forces. */
export function equipFor(front: TheaterId): void {
  for (const s of ['india', 'pakistan'] as const) Object.assign(BLOCS[s], USUAL_KIT[s], KITS[front]?.[s]);
}

/** The class of ship for the n-th vessel of its kind. */
export function shipOf(side: BlocId, kind: keyof BlocConfig['ships'], n = 0): ShipType {
  const list = BLOCS[side].ships[kind] ?? BLOCS[side].ships.landing;
  return list[n % list.length];
}

/** India v Pakistan is a war of its own, with its own maps and missions. */
export const WAR_SIDES: WarSide[] = ['india', 'pakistan'];
export const isWarSide = (id: BlocId): id is WarSide => id === 'india' || id === 'pakistan';
/** The sides of the world war. */
export const BLOC_IDS = (Object.keys(BLOCS) as BlocId[]).filter((id) => !isWarSide(id));

/** The enemy to face when the chosen one turns out to be the player's own side. */
export function rivalOf(side: BlocId): BlocId {
  if (isWarSide(side)) return side === 'india' ? 'pakistan' : 'india';
  return side === 'russia' ? 'nato' : 'russia';
}
