import type { WarSide, WarTheaterId } from '../types/sim';

export type FormationKind = 'strike' | 'armour' | 'holding' | 'mountain' | 'artillery' | 'missile' | 'airdefence' | 'commando';

/** What a kind of formation is, and what it brings to the mission it is committed to. */
export const FORMATION_KINDS: Record<FormationKind, { label: string; effect: string; land: boolean }> = {
  strike: { label: 'STRIKE CORPS', effect: 'Three more tanks and an attack helicopter', land: true },
  armour: { label: 'ARMOUR', effect: 'Three more tanks', land: true },
  holding: { label: 'HOLDING CORPS', effect: 'One more tank and a rocket battery', land: true },
  mountain: { label: 'MOUNTAIN TROOPS', effect: 'One flak gun and one missile team fewer in every phase', land: true },
  artillery: { label: 'ARTILLERY', effect: 'Two more rocket batteries', land: true },
  missile: { label: 'MISSILE FORCE', effect: 'Two more ballistic missiles and a salvo of cruise missiles', land: false },
  airdefence: { label: 'AIR DEFENCE', effect: 'Two more salvos of long-range interceptors', land: false },
  commando: { label: 'COMMANDOS', effect: 'One missile battery fewer where there are several', land: true },
};

export interface Formation {
  id: string;
  side: WarSide;
  name: string;
  kind: FormationKind;
  /** Garrison town of the headquarters, rounded to a tenth of a degree. Left out where none has been published. */
  seat?: { name: string; lat: number; lon: number };
  /** The divisions and brigades it is known for. */
  parts: string;
  /** Fronts of the game it stands on. */
  fronts: WarTheaterId[];
}

/**
 * Both armies as encyclopedias and newspapers describe them. Garrison towns only, no unit positions. Which front a
 * formation fights on is the game's own choice, and so is what it does there. Sources are listed in ATTRIBUTION.md.
 */
export const FORMATIONS: Formation[] = [
  { id: 'pk_1', side: 'pakistan', name: 'I CORPS', kind: 'strike', seat: { name: 'Mangla', lat: 33.1, lon: 73.6 }, parts: '6th Armoured, 17th Infantry, 37th Mechanised', fronts: ['jhelum', 'sialkot'] },
  { id: 'pk_2', side: 'pakistan', name: 'II CORPS', kind: 'strike', seat: { name: 'Multan', lat: 30.2, lon: 71.5 }, parts: '1st Armoured, 40th Infantry', fronts: ['sutlej', 'thar'] },
  { id: 'pk_31', side: 'pakistan', name: 'XXXI CORPS', kind: 'armour', seat: { name: 'Bahawalpur', lat: 29.4, lon: 71.7 }, parts: '26th Mechanised, 14th and 35th Infantry', fronts: ['sutlej', 'thar'] },
  { id: 'pk_10', side: 'pakistan', name: 'X CORPS', kind: 'mountain', seat: { name: 'Rawalpindi', lat: 33.6, lon: 73.1 }, parts: '12th, 19th and 23rd Infantry, Force Command Northern Areas', fronts: ['poonch', 'kashmir', 'kargil', 'islamabad'] },
  { id: 'pk_30', side: 'pakistan', name: 'XXX CORPS', kind: 'holding', seat: { name: 'Gujranwala', lat: 32.2, lon: 74.2 }, parts: '8th and 15th Infantry', fronts: ['sialkot'] },
  { id: 'pk_4', side: 'pakistan', name: 'IV CORPS', kind: 'holding', seat: { name: 'Lahore', lat: 31.5, lon: 74.4 }, parts: '10th and 11th Infantry', fronts: ['lahore'] },
  { id: 'pk_5', side: 'pakistan', name: 'V CORPS', kind: 'holding', seat: { name: 'Karachi', lat: 24.9, lon: 67.1 }, parts: '25th Mechanised, 16th and 18th Infantry', fronts: ['karachi', 'sircreek'] },
  { id: 'pk_rocket', side: 'pakistan', name: 'ARMY ROCKET FORCE', kind: 'missile', parts: 'Fatah rockets and missiles, a command announced in 2025', fronts: ['delhi', 'mumbai', 'jhelum', 'sutlej'] },
  { id: 'pk_ad', side: 'pakistan', name: 'ARMY AIR DEFENCE', kind: 'airdefence', parts: '3rd and 4th Air Defence Divisions', fronts: ['islamabad', 'karachi'] },
  { id: 'pk_ssg', side: 'pakistan', name: 'SPECIAL SERVICE GROUP', kind: 'commando', seat: { name: 'Tarbela', lat: 34.1, lon: 72.7 }, parts: 'Commando battalions', fronts: ['poonch', 'islamabad'] },
  { id: 'in_1', side: 'india', name: 'I CORPS', kind: 'strike', seat: { name: 'Mathura', lat: 27.5, lon: 77.7 }, parts: '4th RAPID, 6th Mountain, 42nd Artillery', fronts: ['delhi', 'jhelum'] },
  { id: 'in_2', side: 'india', name: 'II CORPS KHARGA', kind: 'strike', seat: { name: 'Ambala', lat: 30.4, lon: 76.8 }, parts: '1st Armoured, 14th RAPID, 22nd Infantry, 40th Artillery', fronts: ['delhi', 'sutlej'] },
  { id: 'in_21', side: 'india', name: 'XXI CORPS SUDARSHAN CHAKRA', kind: 'strike', seat: { name: 'Bhopal', lat: 23.3, lon: 77.4 }, parts: '31st Armoured, 36th RAPID, 54th Infantry, 41st Artillery', fronts: ['thar', 'sircreek'] },
  { id: 'in_33', side: 'india', name: '33RD ARMOURED DIVISION', kind: 'armour', seat: { name: 'Hisar', lat: 29.1, lon: 75.7 }, parts: 'Three armoured brigades', fronts: ['sutlej'] },
  { id: 'in_10', side: 'india', name: 'X CORPS CHETAK', kind: 'armour', seat: { name: 'Bathinda', lat: 30.2, lon: 74.9 }, parts: '16th Infantry, 18th and 24th RAPID, 6th Independent Armoured Brigade', fronts: ['sutlej'] },
  { id: 'in_11', side: 'india', name: 'XI CORPS VAJRA', kind: 'holding', seat: { name: 'Jalandhar', lat: 31.3, lon: 75.6 }, parts: '7th, 9th and 15th Infantry', fronts: ['lahore'] },
  { id: 'in_9', side: 'india', name: 'IX CORPS RISING STAR', kind: 'holding', seat: { name: 'Yol', lat: 32.2, lon: 76.4 }, parts: '26th and 29th Infantry', fronts: ['sialkot'] },
  { id: 'in_12', side: 'india', name: 'XII CORPS KONARK', kind: 'holding', seat: { name: 'Jodhpur', lat: 26.3, lon: 73 }, parts: '11th and 12th Infantry', fronts: ['thar', 'sircreek'] },
  { id: 'in_14', side: 'india', name: 'XIV CORPS FIRE AND FURY', kind: 'mountain', seat: { name: 'Leh', lat: 34.2, lon: 77.6 }, parts: '3rd Infantry, 8th Mountain', fronts: ['kargil'] },
  { id: 'in_15', side: 'india', name: 'XV CORPS CHINAR', kind: 'mountain', seat: { name: 'Srinagar', lat: 34.1, lon: 74.8 }, parts: '19th and 28th Infantry', fronts: ['kashmir'] },
  { id: 'in_16', side: 'india', name: 'XVI CORPS WHITE KNIGHT', kind: 'mountain', seat: { name: 'Nagrota', lat: 32.8, lon: 74.9 }, parts: '10th RAPID, 25th and 39th Infantry', fronts: ['poonch', 'jhelum'] },
  { id: 'in_rocket', side: 'india', name: 'MISSILE AND ROCKET REGIMENTS', kind: 'missile', parts: 'BrahMos, Prithvi and Pinaka regiments of the artillery', fronts: ['islamabad', 'karachi', 'jhelum', 'sutlej'] },
  { id: 'in_ad', side: 'india', name: 'ARMY AIR DEFENCE', kind: 'airdefence', parts: 'Akash and MRSAM regiments', fronts: ['delhi', 'mumbai'] },
  { id: 'in_bhairav', side: 'india', name: 'BHAIRAV BATTALIONS', kind: 'commando', parts: 'Light raiding battalions, raised from 2025', fronts: ['poonch', 'islamabad'] },
];

export const formation = (id: string | null | undefined): Formation | undefined => FORMATIONS.find((f) => f.id === id);
export const formationsOn = (side: WarSide, front: WarTheaterId): Formation[] => FORMATIONS.filter((f) => f.side === side && f.fronts.includes(front));
