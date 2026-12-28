import { AircraftId, BlocId } from '../types/sim';
import type { ShipModelId } from './ShipModels';

export interface BlocFighter {
  glb: AircraftId;
  label: string;
  rwr: string;
  hasEscortEw?: boolean;
}

/** Names of the units added by WarForces. The label also picks the model. */
export interface WarLabels {
  rockets: string;
  ballistic: string;
  manpad: string;
  flak: string;
  ifv: string;
  truck: string;
  missileBoat: string;
  seaDrone: string;
  attackSub: string;
  uuv: string;
  recon: string;
  loyal: string;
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
  raiderDroneLabel: string;
  c2Label: string;
  ewLabel: string;
  longSamLabel: string;
  longSamRangeM: number;
  medSamLabel: string;
  medSamRangeM: number;
  shoradLabel: string;
  /** Batteries that shoot down missiles: near the ground, and high up. */
  lowShieldLabel: string;
  highShieldLabel: string;
  tankLabel: string;
  /** Fleets with a `carrier` sail it as the protected ship instead of `landing`. */
  ships: Record<'destroyer' | 'frigate' | 'landing', string> & { carrier?: string };
  war: WarLabels;
  /** Real models; a ship without one is built from parts. */
  carrierModel?: ShipModelId;
  destroyerModel?: ShipModelId;
  frigateModel?: ShipModelId;
  submarine: { label: string; model: ShipModelId };
  /** Jet parked on the deck of the home carrier. */
  deckJet: string;
}

export const BLOCS: Record<BlocId, BlocConfig> = {
  china_pak: {
    id: 'china_pak',
    name: 'CHINA, PAKISTAN & ALLIES',
    short: 'CHN/PAK',
    members: 'China, Pakistan and their allies',
    roster: ['j20', 'j35', 'j10c', 'jf17', 'f16', 'su35', 'su30', 'su27'],
    fighters: [
      { glb: 'j20', label: 'J-20A (CHINA)', rwr: '20', hasEscortEw: true },
      { glb: 'j10c', label: 'J-10CE (PAKISTAN)', rwr: '10', hasEscortEw: true },
      { glb: 'j35', label: 'J-35 (CHINA)', rwr: 'J5' },
      { glb: 'jf17', label: 'JF-17C (PAKISTAN)', rwr: 'JF' },
      { glb: 'su35', label: 'SU-35S (CHINA)', rwr: '35', hasEscortEw: true },
      { glb: 'su30', label: 'SU-30MKK (CHINA)', rwr: '30' },
      { glb: 'f16', label: 'F-16C (PAKISTAN)', rwr: '16' },
    ],
    awacsLabel: 'KJ-500 AWACS',
    uavLabel: 'WING LOONG II ISR',
    strikeDroneLabel: 'GJ-11 SHARP SWORD UCAV',
    raiderDroneLabel: 'ASN-301 ATTACK DRONE',
    c2Label: 'JY-27A VHF ANTI-STEALTH C2',
    ewLabel: 'JN-1101 BROADBAND EW',
    longSamLabel: 'HQ-9B LONG-RANGE ADS',
    longSamRangeM: 20500,
    medSamLabel: 'HQ-11 (FM-3000) MEDIUM SAM',
    medSamRangeM: 13800,
    shoradLabel: 'PGZ-09 / HQ-17A SHORAD',
    lowShieldLabel: 'HQ-11 POINT DEFENCE',
    highShieldLabel: 'HQ-19 BATTERY',
    tankLabel: 'ZTZ-99A MAIN BATTLE TANK',
    ships: { destroyer: 'TYPE 052D DESTROYER', frigate: 'TYPE 054A FRIGATE', landing: 'TYPE 075 LANDING SHIP', carrier: 'TYPE 001 CARRIER LIAONING' },
    war: {
      rockets: 'PHL-11 ROCKET LAUNCHER', ballistic: 'DF-15B MISSILE LAUNCHER', manpad: 'QW-2 MISSILE TEAM', flak: 'TYPE 59 FLAK GUN',
      ifv: 'ZBD-04 FIGHTING VEHICLE', truck: 'DONGFENG SUPPLY TRUCK', missileBoat: 'TYPE 022 MISSILE BOAT', seaDrone: 'JARI SEA DRONE',
      attackSub: 'HANGOR-CLASS SUBMARINE', uuv: 'HSU-001 UNDERWATER DRONE', recon: 'BZK-005 SPOTTER DRONE', loyal: 'FH-97A',
    },
    submarine: { label: 'TYPE 094 SUBMARINE', model: 'borei' },
    deckJet: 'j-35',
  },
  nato: {
    id: 'nato',
    name: 'NATO',
    short: 'NATO',
    members: 'USA, UK, France, Germany, Italy, Türkiye, Sweden and the rest of NATO',
    roster: ['f22', 'f35', 'f15', 'f16', 'fa18', 'a10', 'b2', 'eurofighter', 'rafale', 'gripen', 'mirage2000'],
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
    raiderDroneLabel: 'LUCAS ATTACK DRONE',
    c2Label: 'AN/MPQ-65 PATRIOT C2',
    ewLabel: 'SCORPIUS-G DRFM EW',
    longSamLabel: 'MIM-104F PATRIOT PAC-3',
    longSamRangeM: 21000,
    medSamLabel: 'IRIS-T SLM / NASAMS-3',
    medSamRangeM: 14000,
    shoradLabel: 'SKYRANGER 30 SHORAD',
    lowShieldLabel: 'NASAMS-3 POINT DEFENCE',
    highShieldLabel: 'THAAD BATTERY',
    tankLabel: 'M1A2 SEPv3 / LEOPARD 2A8',
    ships: { destroyer: 'ARLEIGH BURKE DESTROYER', frigate: 'FREMM FRIGATE', landing: 'MISTRAL LANDING SHIP', carrier: 'NIMITZ-CLASS CARRIER' },
    carrierModel: 'carrier_us',
    destroyerModel: 'burke',
    war: {
      rockets: 'M142 HIMARS', ballistic: 'HIMARS ATACMS LAUNCHER', manpad: 'STINGER MISSILE TEAM', flak: 'CENTURION PHALANX GUN',
      ifv: 'BOXER FIGHTING VEHICLE', truck: 'M1165 HUMVEE', missileBoat: 'SKJOLD MISSILE BOAT', seaDrone: 'GARC SEA DRONE',
      attackSub: 'TYPE 212 SUBMARINE', uuv: 'ORCA UNDERWATER DRONE', recon: 'BAYRAKTAR TB2 SPOTTER DRONE', loyal: 'YFQ-42A',
    },
    submarine: { label: 'COLUMBIA-CLASS SUBMARINE', model: 'columbia' },
    deckJet: 'fa-18',
  },
  russia: {
    id: 'russia',
    name: 'RUSSIA, INDIA, IRAN & NORTH KOREA',
    short: 'RUS/IND',
    members: 'Russia, India, Iran, North Korea and their allies',
    roster: ['su57', 'su35', 'su30', 'su27', 'su34', 'su25', 'mig29', 'mig31', 'tu22m', 'tu95', 'tu148', 'rafale', 'mirage2000'],
    fighters: [
      { glb: 'su57', label: 'SU-57 (RUSSIA)', rwr: '57', hasEscortEw: true },
      { glb: 'su30', label: 'SU-30MKI (INDIA)', rwr: '30', hasEscortEw: true },
      { glb: 'su35', label: 'SU-35S (RUSSIA)', rwr: '35', hasEscortEw: true },
      { glb: 'mig29', label: 'MIG-29 (NORTH KOREA)', rwr: '29' },
      { glb: 'rafale', label: 'RAFALE (INDIA)', rwr: 'RF', hasEscortEw: true },
      { glb: 'mig29', label: 'MIG-29 (IRAN)', rwr: '29' },
      { glb: 'mig31', label: 'MIG-31BM (RUSSIA)', rwr: '31', hasEscortEw: true },
      { glb: 'mirage2000', label: 'MIRAGE 2000I (INDIA)', rwr: 'M2' },
      { glb: 'su34', label: 'SU-34 (RUSSIA)', rwr: '34', hasEscortEw: true },
    ],
    awacsLabel: 'A-50U AWACS',
    uavLabel: 'ORION ISR',
    strikeDroneLabel: 'S-70 OKHOTNIK UCAV',
    raiderDroneLabel: 'SHAHED-136 ATTACK DRONE',
    c2Label: '91N6E BIG-BIRD C2',
    ewLabel: '1L267 KRASUKHA-4 EW',
    longSamLabel: 'S-400 TRIUMF (SA-21)',
    longSamRangeM: 21500,
    medSamLabel: 'BUK-M3 (SA-17)',
    medSamRangeM: 14200,
    shoradLabel: 'PANTSIR-S1 (SA-22)',
    lowShieldLabel: 'PANTSIR-SM POINT DEFENCE',
    highShieldLabel: 'S-400 / 40N6 BATTERY',
    tankLabel: 'T-90M PRORYV MBT',
    ships: { destroyer: 'LIDER-CLASS DESTROYER', frigate: 'SOVREMENNY-CLASS DESTROYER', landing: 'IVAN GREN LANDING SHIP', carrier: 'KUZNETSOV-CLASS CARRIER' },
    destroyerModel: 'lider',
    frigateModel: 'sovremenny',
    war: {
      rockets: 'BM-21 GRAD ROCKET LAUNCHER', ballistic: 'HWASONG MISSILE LAUNCHER', manpad: 'IGLA-S MISSILE TEAM', flak: 'S-60 FLAK GUN',
      ifv: 'BMP-2 FIGHTING VEHICLE', truck: 'URAL SUPPLY TRUCK', missileBoat: 'KARAKURT MISSILE BOAT', seaDrone: 'IRANIAN SEA DRONE',
      attackSub: 'KILO-CLASS SUBMARINE', uuv: 'POSEIDON UNDERWATER DRONE', recon: 'MOHAJER-6 SPOTTER DRONE', loyal: 'CATS WARRIOR',
    },
    submarine: { label: 'BOREI-CLASS SUBMARINE', model: 'borei' },
    deckJet: 'su-27',
  },
  world: {
    id: 'world',
    name: 'REST OF THE WORLD',
    short: 'WORLD',
    members: 'Japan, South Korea, Australia, Israel, Saudi Arabia, UAE, Egypt, Brazil, Ukraine and others',
    roster: ['f35', 'f15', 'f16', 'fa18', 'eurofighter', 'rafale', 'gripen', 'mirage2000', 'mig29', 'su27', 'su30', 'su25'],
    fighters: [
      { glb: 'f35', label: 'F-35A (JAPAN)', rwr: '35' },
      { glb: 'f15', label: 'F-15K (SOUTH KOREA)', rwr: '15', hasEscortEw: true },
      { glb: 'fa18', label: 'F/A-18F (AUSTRALIA)', rwr: '18', hasEscortEw: true },
      { glb: 'rafale', label: 'RAFALE (EGYPT)', rwr: 'RF', hasEscortEw: true },
      { glb: 'eurofighter', label: 'TYPHOON (SAUDI ARABIA)', rwr: 'EF', hasEscortEw: true },
      { glb: 'gripen', label: 'GRIPEN (BRAZIL)', rwr: '39' },
      { glb: 'f16', label: 'F-16E (UAE)', rwr: '16' },
      { glb: 'su27', label: 'SU-27 (UKRAINE)', rwr: '27' },
    ],
    awacsLabel: 'E-767 AWACS',
    uavLabel: 'HERON TP ISR',
    strikeDroneLabel: 'MQ-28 GHOST BAT UCAV',
    raiderDroneLabel: 'HAROP ATTACK DRONE',
    c2Label: 'GREEN PINE RADAR C2',
    ewLabel: 'GROUND EW JAMMER',
    longSamLabel: 'PATRIOT PAC-3 MSE',
    longSamRangeM: 20800,
    medSamLabel: 'KM-SAM CHEONGUNG II',
    medSamRangeM: 14000,
    shoradLabel: 'K30 BIHO SHORAD',
    lowShieldLabel: 'IRON DOME BATTERY',
    highShieldLabel: 'ARROW-3 BATTERY',
    tankLabel: 'K2 BLACK PANTHER MBT',
    ships: { destroyer: 'SEJONG THE GREAT DESTROYER', frigate: 'MOGAMI-CLASS FRIGATE', landing: 'IZUMO-CLASS HELICOPTER CARRIER' },
    destroyerModel: 'sejong',
    war: {
      rockets: 'HIMARS ROCKET LAUNCHER', ballistic: 'HYUNMOO MISSILE LAUNCHER', manpad: 'CHIRON MISSILE TEAM', flak: 'BOFORS FLAK GUN',
      ifv: 'BOXER CRV FIGHTING VEHICLE', truck: 'HUMVEE SUPPLY CAR', missileBoat: 'GUMDOKSURI MISSILE BOAT', seaDrone: 'MAGURA V5 SEA DRONE',
      attackSub: 'SOSEONGNI-CLASS SUBMARINE', uuv: 'GHOST SHARK UNDERWATER DRONE', recon: 'BAYRAKTAR TB2 SPOTTER DRONE', loyal: 'MQ-28 GHOST BAT',
    },
    submarine: { label: 'TAIGEI-CLASS SUBMARINE', model: 'washington' },
    deckJet: 'f-35',
  },
};

export const BLOC_IDS = Object.keys(BLOCS) as BlocId[];

/** The enemy to face when the chosen one turns out to be the player's own side. */
export function rivalOf(side: BlocId): BlocId {
  return side === 'russia' ? 'nato' : 'russia';
}
