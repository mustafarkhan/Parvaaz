/** Real weapon ranges, each jet's radar, the ground radars that share their picture, and reloading. */
import * as THREE from 'three';
import { PLAYABLE_AIRCRAFT } from '../src/aircraft/AircraftRegistry';
import { AutoReload, reloadHint, roundsLeft } from '../src/combat/Reload';
import { DIFFICULTIES } from '../src/combat/Difficulty';
import { RadarEnvironment, RadarSystem } from '../src/combat/RadarSystem';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { AIR_DEFENCE, fitOf, radarOf, radarRange } from '../src/data/radars';
import { armsIn, pickArms } from '../src/data/nationalArms';
import { realRange, realWeapon, rowName, weaponFacts } from '../src/data/realWeapons';
import { AircraftId, FlightState, MunitionCode, VectorEntity } from '../src/types/sim';
import { MUNITION_REGISTRY } from '../src/weapons/WeaponRegistry';

let passed = 0;
let failed = 0;
const check = (ok: boolean, label: string, detail: string | number) => {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label} (${detail})`);
  ok ? passed++ : failed++;
};

console.log('Weapons');
const codes = Object.keys(MUNITION_REGISTRY) as MunitionCode[];
const bare = codes.filter((c) => realWeapon(c).km === null && !realWeapon(c).note);
check(!bare.length, 'Every weapon has a real range or says why not', bare.join(', ') || codes.length);
const short = codes.filter((c) => (realWeapon(c).km ?? Infinity) < MUNITION_REGISTRY[c].maxRangeKm);
check(!short.length, 'No weapon flies further here than in reality', short.join(', ') || 'none');
check(!realWeapon('PL-15', 'pakistan').name.includes('PL-15E') && realRange(realWeapon('PL-15', 'pakistan')) === '200 km', 'Pakistan flies the PL-15', weaponFacts('PL-15', 'pakistan'));
check(realWeapon('PL-15', 'china').km === 200, 'China flies its own', realRange(realWeapon('PL-15', 'china')));

const slots = ['slot1', 'slot2', 'slot3', 'slot4'] as const;
const kinds = { slot1: 'AIM120', slot2: 'AIM9X', slot3: 'AGM65', slot4: 'AGM88' };
const wrong: string[] = [];
for (const j of Object.values(PLAYABLE_AIRCRAFT)) for (const nation of ['', 'india', 'pakistan']) {
  const a = armsIn(j, nation);
  for (const s of slots) if (!a.compatibleWeapons[s].includes(a.defaultWeapons[s]) || a.compatibleWeapons[s].some((c) => MUNITION_REGISTRY[c].slotType !== kinds[s])) wrong.push(`${j.id} ${nation} ${s}`);
}
check(!wrong.length, 'Every loadout fits its rail, in every country', wrong.join(', ') || 'all');
const mki = armsIn(PLAYABLE_AIRCRAFT.su30, 'india');
check(mki.defaultWeapons.slot1 === 'ASTRA' && mki.defaultWeapons.slot4 === 'RUDRAM-1', 'The Su-30MKI carries Astra and Rudram', Object.values(mki.defaultWeapons).join(', '));
check(!armsIn(PLAYABLE_AIRCRAFT.su30, 'russia').compatibleWeapons.slot1.includes('ASTRA'), 'The Russian Su-30 does not', 'R-77M');
check(pickArms(mki, { slot1: 'R-37M', slot3: 'BRAHMOS-A' }).slot1 === 'ASTRA' && pickArms(mki, { slot3: 'BRAHMOS-A' }).slot3 === 'BRAHMOS-A', 'A weapon that this country lacks gives way to its own', 'ASTRA');

for (const id of ['j35', 'ldmf'] as const) {
  const j = armsIn(PLAYABLE_AIRCRAFT[id], 'pakistan');
  check(j.defaultWeapons.slot1 === 'PL-15' && pickArms(j, { slot1: 'PL-17' }).slot1 === 'PL-17', `Pakistan's ${j.shortName} can take the PL-17 against radar planes`, j.compatibleWeapons.slot1.join(', '));
}
check(/possible future fit/i.test(weaponFacts('PL-17', 'pakistan')) && !/future/.test(weaponFacts('PL-17', 'china')), 'The game says that this fit is not confirmed', weaponFacts('PL-17', 'pakistan'));

/** Radar planes have 280 health, and a close hit does the full damage. */
const oneHit = codes.filter((c) => MUNITION_REGISTRY[c].slotType === 'AIM120' && MUNITION_REGISTRY[c].damage >= 280);
check(oneHit.join() === 'PL-17', 'One PL-17 brings down a radar plane, no other long-range missile does', oneHit.join(', '));
const row = (['RUDRAM-1', 'R-73E', 'R-77', 'FAB-3000', 'PL-15'] as const).map((c) => rowName(realWeapon(c).name));
check(row.join() === 'RUDRAM-1,R-73E,R-77,FAB-3000,15', 'The row in flight keeps names readable', row.join(', '));

console.log('Radars');
const env = (more: Partial<RadarEnvironment> = {}): RadarEnvironment =>
  ({ power: 1, ewMode: 'STBY', awacsOnline: false, jtac: null, jammers: [], waterLevelM: 0, sampleTerrain: () => 0, ...more }) as unknown as RadarEnvironment;
const reach = (id: AircraftId, jam: number, nation = '') => {
  const r = new RadarSystem();
  r.fit(fitOf(radarOf(id, nation)));
  return r.detectionRangeM(3, jam, env());
};
const ids = Object.keys(PLAYABLE_AIRCRAFT) as AircraftId[];
check(ids.every((id) => radarOf(id) && (radarOf(id).type === 'none' || radarRange(radarOf(id)))), 'Every jet has a radar type', ids.length);
check(reach('jf17', 0) > reach('mig21', 0), 'The JF-17 sees further than the MiG-21', `${Math.round(reach('jf17', 0) / 1000)} and ${Math.round(reach('mig21', 0) / 1000)} km`);
check(reach('jf17', 0.8) / reach('jf17', 0) > reach('mig21', 0.8) / reach('mig21', 0), 'An active array keeps more of its range when jammed', 'share left');
check(radarOf('f16', 'pakistan').type === 'mech' && radarOf('tejas', 'india').type === 'aesa', 'Pakistani F-16 and Indian Tejas have their own radars', radarOf('f16', 'pakistan').name!);

console.log('Ground radars');
const jet = (rcs: number, at: [number, number, number]): VectorEntity =>
  ({ id: 'x', faction: 'hostile', alive: true, rcs, position: new THREE.Vector3(...at), velocity: new THREE.Vector3(0, 0, 200), isGround: false, isNaval: false, submerged: false }) as unknown as VectorEntity;
const battery = { ...jet(3, [0, 0, 0]), id: 'sam', faction: 'friendly', ncwNodeRole: 'friendly_sam' } as VectorEntity;
/** The player flies away from it all, so only the ground can see the target. */
const player = { position: new THREE.Vector3(0, 6000, 90000), quaternion: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), velocity: new THREE.Vector3(0, 0, 250) } as unknown as FlightState;
const seen = (side: 'pakistan' | 'india', target: VectorEntity, more: { alive?: boolean; hill?: boolean } = {}) => {
  const r = new RadarSystem();
  r.reset();
  r.ground = AIR_DEFENCE[side].radars;
  const e = env({ sampleTerrain: (_x: number, z: number) => (more.hill && z < -4000 && z > -6000 ? 9000 : 0) });
  for (let t = 0; t < 4; t += 0.1) r.update(0.1, player, [target, { ...battery, alive: more.alive ?? true }], null, e);
  return r.getTrack('x');
};
for (const side of ['pakistan', 'india'] as const) {
  const t = seen(side, jet(5, [0, 6000, -25000]));
  check(t !== null && t.source === 'datalink', `${side}: the ground picture reaches the jet`, t?.source ?? 'nothing');
  check(seen(side, jet(5, [0, 3000, -25000]), { hill: true }) === null, `${side}: a mountain hides the target`, 'hidden');
}
check(seen('pakistan', jet(0.01, [0, 9000, -20000])) !== null, 'Long waves find a stealth jet that a normal radar would miss', 'YLC-8E');
const s400 = AIR_DEFENCE.india.radars.filter((g) => g.battery);
check(s400.length === 1 && s400[0].name.startsWith('S-400'), 'The battery radar goes with the battery', s400[0].name);
{
  const r = new RadarSystem();
  r.ground = AIR_DEFENCE.india.radars;
  r.update(0.6, player, [{ ...battery, alive: false }], null, env());
  check(r.groundOnline.length === 2, 'Without the battery two radars are left', r.groundOnline.length);
  r.reset();
  check(!r.ground.length, 'The next mission starts without them', r.ground.length);
}

console.log('Reloading');
{
  const d = new TacticalDirector(new THREE.Scene());
  d.applyAircraftLoadout('jf17');
  const auto = new AutoReload();
  const wait = (sec: number) => {
    let n = 0;
    for (let t = 0; t < sec; t += 0.1) if (auto.due(0.1, d)) n++;
    return n;
  };
  const mode = (id: keyof typeof DIFFICULTIES) => Object.assign(d, { difficulty: DIFFICULTIES[id] });
  mode('amateur');
  d.selectedWeapon = 'AIM120';
  check(wait(5) === 0, 'Nothing happens while there are weapons left', roundsLeft(d) ?? 'none');
  d.aim120Count = 0;
  check(wait(5) === 1, 'An empty rail is filled once, after a moment', reloadHint(d));
  auto.on = false;
  check(wait(20) === 0, 'Switched off, it stays empty', 'off');
  auto.on = true;
  mode('real');
  check(wait(20) === 0 && reloadHint(d) === '[R] Reload', 'In REAL the pilot has to press the key', reloadHint(d));
  d.aim120Count = 0;
  check(d.requestRearm({ damage: {}, hp: 1, maxHp: 100 } as unknown as FlightState) && d.aim120Count > 0, 'Which works anywhere', d.aim120Count);
  d.aim120Count = 0;
  mode('battlespace');
  check(wait(20) === 0, 'And in BATTLESPACE at home', reloadHint(d));
  d.selectedWeapon = 'GUN';
  check(roundsLeft(d) !== undefined, 'The gun counts too', roundsLeft(d) ?? 'none');
}
console.log(`RADARS AND WEAPONS: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
