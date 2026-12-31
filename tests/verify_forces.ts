/** Ground war, flak and shoulder missiles, sea and undersea units, sonar, torpedoes, drone wingmen and missions in phases. */
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { BLOCS, BLOC_IDS, shipOf } from '../src/combat/Blocs';
import { DifficultyId } from '../src/combat/Difficulty';
import { WORLD_MISSIONS as MISSION_SCENARIOS } from '../src/combat/Missions';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { hiddenUnderwater } from '../src/combat/WarForces';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { FlightState, MunitionEntity, VectorEntity, WarForceCounts } from '../src/types/sim';
import { decodeHeights, sampleHeights } from '../src/world/RealTerrain';
import { THEATERS } from '../src/world/TheaterWorld';

let seed = 11;
Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
let passed = 0;
let failed = 0;
const check = (ok: boolean, label: string, detail: string | number) => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};

type Ground = (x: number, z: number) => number;
const DT = 1 / 30;
/** The measured landscapes the game uses. */
const REAL = Object.fromEntries(
  (['alpine', 'pacific'] as const).map((id) => [id, decodeHeights(new Uint8Array(gunzipSync(readFileSync(`public/terrain/${id}.height`))))])
);
const LAND: Ground = (x, z) => 100 + 18 * Math.sin(x / 900) * Math.cos(z / 1100);
const SEA: Ground = () => -200;

class Field {
  d = new TacticalDirector(new THREE.Scene());
  p: FlightState;
  said: string[] = [];
  shots: MunitionEntity[] = [];
  constructor(public ground: Ground, public water: number, level: DifficultyId = 'real') {
    const f = new F22FlightModel();
    f.applyAircraftSpec('f15');
    f.resetSortie(new THREE.Vector3(0, 9000, 60000), 0, 240);
    this.p = f.state;
    this.d.setDifficulty(level);
    const push = this.d.pushRadio.bind(this.d);
    this.d.pushRadio = (who, text, ...rest) => {
      this.said.push(`${who}: ${text}`);
      push(who, text, ...rest);
    };
    this.d.activeScenario = MISSION_SCENARIOS.find((s) => s.id === 'first_solo')!;
  }
  spawn(n: WarForceCounts): this {
    this.d.war.spawn(n, new THREE.Vector3(0, 1500, 0), 0, this.ground, this.water);
    return this;
  }
  /** Moves the player to a spot and holds the jet there, flying north. */
  hold(x: number, y: number, z: number, speed = 200): this {
    this.p.position.set(x, y, z);
    this.p.velocity.set(0, 0, -speed);
    this.p.altitudeAglM = y - this.ground(x, z);
    return this;
  }
  run(sec: number, each?: () => void): this {
    for (let t = 0; t < sec; t += DT) {
      this.d.step(DT, this.p, false, false, false, false, () => {}, this.ground, this.water);
      for (const m of this.d.munitions) if (m.age <= DT * 1.5) this.shots.push(m);
      each?.();
    }
    return this;
  }
  all(is: (v: VectorEntity) => boolean): VectorEntity[] {
    return this.d.vectors.filter((v) => v.alive && is(v));
  }
  battery(): VectorEntity {
    return this.d.spawnVector({ callsign: 'GUARDIAN', typeLabel: 'BATTERY', faction: 'friendly', kind: 'sam', ncwNodeRole: 'friendly_sam', position: new THREE.Vector3(0, this.ground(0, 0) + 4, 0), headingDeg: 0, speedMps: 0 });
  }
}
const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

{
  // Air defence
  const f = new Field(LAND, 0).spawn({ manpadTeams: 1 });
  const team = f.all((v) => v.kind === 'manpad')[0];
  f.hold(team.position.x, team.position.y + 1500, team.position.z + 1500).run(14);
  const shot = f.shots.find((m) => m.ownerId === team.id);
  check(shot?.kind === 'AIM9X' && (shot.maxSpeedMps ?? 0) < 800, 'A missile team fires a heat seeker at a low jet', shot?.kind ?? 'no shot');
  check(!f.said.some((s) => s.startsWith('RWR')) && f.said.some((s) => s.includes('Smoke in the air')), 'It is called by eye, not by the warning receiver', f.said.at(-1) ?? '');
  const g = new Field(LAND, 0).spawn({ manpadTeams: 1 });
  const t2 = g.all((v) => v.kind === 'manpad')[0];
  g.hold(t2.position.x, t2.position.y + 5200, t2.position.z).run(20);
  check(!g.d.munitions.some((m) => m.ownerId === t2.id), 'A jet at 5 km height is out of its reach', 'no shot');
}
{
  /** Straight and level over the guns, or weaving. */
  const losses = (height: number, weave: boolean): number => {
    const f = new Field(LAND, 0).spawn({ flakGuns: 3 });
    const gun = f.all((v) => v.kind === 'aaa')[0].position.clone();
    f.hold(gun.x, gun.y + height, gun.z).run(14, () => f.p.position.set(gun.x, 9000, 60000));
    f.hold(gun.x, gun.y + height, gun.z + 3500);
    let t = 0;
    f.run(34, () => {
      t += DT;
      if (weave) f.p.velocity.set(Math.sin(t * 0.9) * 170, Math.cos(t * 1.4) * 60, -190);
      f.p.position.addScaledVector(f.p.velocity, DT);
    });
    return f.p.maxHp - f.p.hp;
  };
  const straight = losses(2600, false);
  const high = losses(4300, false);
  const weaving = losses(2600, true);
  check(weaving < straight, 'and a weaving one takes less', `${weaving.toFixed(0)} against ${straight.toFixed(0)} hp`);
  check(straight > 5, 'Flak wears down a jet that flies straight at 2.6 km', `${straight.toFixed(0)} hp in one pass`);
  check(high === 0, 'Above 3.6 km the flak cannot reach', `${high} hp`);
}
{
  // Artillery and ballistic missiles
  const f = new Field(LAND, 0);
  const b = f.battery();
  b.hp = b.maxHp = 5000;
  f.spawn({ rocketLaunchers: 1 });
  const seen = new Set<string>();
  const falls: number[] = [];
  const last = new Map<string, THREE.Vector3>();
  f.run(70, () => {
    for (const m of f.d.munitions) if (m.kind === 'ROCKET') { seen.add(m.id); last.set(m.id, m.position.clone()); }
    for (const [id, p] of last) if (!f.d.munitions.some((m) => m.id === id)) { falls.push(flat(p, b.position)); last.delete(id); }
  });
  const rockets = seen.size;
  check(rockets >= 6 && falls.length >= 6 && Math.max(...falls) < 160, 'A rocket salvo comes down around its target', `${rockets} rockets, worst miss ${Math.round(Math.max(...falls))} m`);
  check(b.hp < 5000, 'and hurts it', `${Math.round(5000 - b.hp)} damage`);

  const g = new Field(LAND, 0);
  const site = g.battery();
  g.spawn({ ballisticLaunchers: 1 });
  let peak = 0;
  g.run(230, () => { for (const m of g.d.munitions) if (m.kind === 'BALLISTIC') peak = Math.max(peak, m.position.y); });
  check(g.said.some((s) => s.includes('30 seconds')) && g.said.some((s) => s.includes('Ballistic missile launch')), 'A ballistic launch is announced, then happens', `peak ${Math.round(peak)} m`);
  check(!site.alive, 'An undefended battery is lost to it', `alive ${site.alive}`);
  let saved = 0;
  for (let i = 0; i < 6; i++) {
    const h = new Field(LAND, 0);
    const s = h.battery();
    h.d.spawnVector({ callsign: 'SENTINEL', typeLabel: 'THAAD', faction: 'friendly', kind: 'sam', missileShield: 'high', position: new THREE.Vector3(1900, 104, 1200), headingDeg: 0, speedMps: 0 });
    h.spawn({ ballisticLaunchers: 1 }).run(200);
    if (s.alive) saved++;
  }
  check(saved >= 3, 'The high missile shield usually stops it', `${saved} of 6`);
  const k = new Field(LAND, 0);
  const s2 = k.battery();
  k.spawn({ ballisticLaunchers: 1 });
  k.run(60);
  k.d.damageVector(k.all((v) => v.kind === 'ballistic')[0], 500, k.p.position, 'TEST', true);
  k.run(170);
  check(s2.alive, 'Destroying the launcher in time stops the launch', 'battery alive');
}
{
  // Tank battle
  const f = new Field(LAND, 0).spawn({ friendlyArmor: 4 });
  for (let i = 0; i < 4; i++) f.d.spawnVector({ callsign: `T${i}`, typeLabel: 'T-90M', faction: 'hostile', kind: 'tank', position: new THREE.Vector3(-500 + i * 200, 103, -7500), headingDeg: 180, speedMps: 10 });
  const start = f.all((v) => v.kind === 'tank').length;
  let floating = 0;
  f.run(0.1);
  f.run(420, () => { for (const v of f.all((x) => x.kind === 'tank')) floating = Math.max(floating, Math.abs(v.position.y - 2.5 - f.ground(v.position.x, v.position.z))); });
  const left = f.all((v) => v.kind === 'tank').length;
  check(left < start, 'Tanks close in and fight each other', `${start} at first, ${left} after 7 min`);
  check(floating < 0.1, 'Vehicles stay on the ground', `${floating.toFixed(2)} m off`);
  const c = new Field(LAND, 0);
  c.battery();
  c.spawn({ convoyTrucks: 6, ifvs: 3 });
  const lead = c.all((v) => v.slot === 0)[0];
  const from = lead.position.clone();
  c.run(120);
  check(c.all((v) => v.kind === 'truck').length === 6 && c.all((v) => v.kind === 'ifv').length === 3, 'A convoy has its trucks and armed escorts', '6 + 3');
  check(flat(from, lead.position) > 900, 'and drives towards the front', `${Math.round(flat(from, lead.position))} m in 2 min`);
}
{
  // Hidden submarines, sonobuoys and torpedoes
  const f = new Field(SEA, 0).spawn({ attackSubs: 1, alliedShips: 1 });
  const sub = f.all((v) => v.shipClass === 'submarine')[0];
  f.hold(sub.position.x, 400, sub.position.z + 900).run(3);
  check(Boolean(sub.submerged) && hiddenUnderwater(sub) && !f.d.radar.getTrack(sub.id), 'A deep submarine is on no sensor', `depth ${sub.depthM} m`);
  f.d.radar.mode = 'SEA';
  f.d.cycleTarget(f.p);
  check(f.d.lockedTargetId !== sub.id, 'and cannot be locked', `${f.d.lockedTargetId}`);
  f.p.velocity.set(0, 0, 0);
  f.d.war.dropSonobuoy(f.p);
  f.run(26);
  const track1 = f.d.radar.getTrack(sub.id);
  const err1 = track1 ? flat(track1.position, sub.position) : NaN;
  check(track1?.source === 'sonar', 'One sonobuoy gives a rough contact', `${Math.round(err1)} m off`);
  f.hold(sub.position.x + 700, 400, sub.position.z);
  f.p.velocity.set(0, 0, 0);
  f.d.war.dropSonobuoy(f.p);
  f.run(26);
  const track2 = f.d.radar.getTrack(sub.id);
  const err2 = track2 ? flat(track2.position, sub.position) : NaN;
  check(err2 <= 60, 'Two fix the position', `${Math.round(err2)} m off`);
  let hit = false;
  for (let n = 0; n < 3 && sub.alive; n++) {
    f.hold(sub.position.x + 900, 300, sub.position.z + 500);
    f.d.war.dropTorpedo(f.p);
    f.run(100);
    hit = !sub.alive;
  }
  check(hit && f.d.kills === 1, 'A homing torpedo sinks it and counts as a kill', `${3 - f.d.war.torpedoesLeft} dropped`);
  check(f.d.war.buoysLeft === 10, 'Buoys are used up', f.d.war.buoysLeft);
  f.d.rearmPlayer();
  check(f.d.war.buoysLeft === 12 && f.d.war.torpedoesLeft === 3, 'and rearming brings them back', f.d.war.buoysLeft);
  const g = new Field(LAND, 0);
  g.hold(0, 400, 0);
  check(!g.d.war.dropSonobuoy(g.p) && !g.d.war.dropTorpedo(g.p), 'Neither works over land', g.said.at(-1) ?? '');
}
{
  let up = 0;
  let shots = 0;
  let hurt = 0;
  for (let k = 0; k < 4; k++) {
    const f = new Field(SEA, 0).spawn({ attackSubs: 1, alliedShips: 1 });
    const sub = f.all((v) => v.shipClass === 'submarine')[0];
    let seen = false;
    f.run(480, () => (seen ||= !sub.submerged));
    up += Number(seen);
    shots += new Set(f.shots.filter((m) => m.ownerId === sub.id).map((m) => m.id)).size;
    const ship = f.d.vectors.find((v) => v.callsign === 'RESOLUTE');
    hurt += 720 - Math.max(0, ship?.hp ?? 0);
  }
  check(up === 4, 'With nobody near, a submarine comes to periscope depth', `${up} of 4`);
  check(shots >= 8, 'and attacks the ships with missiles or torpedoes', `${shots} shots by 4 boats in 8 min`);
  check(hurt > 0, 'which do damage', `${Math.round(hurt)} in all`);
}
{
  // Sea drones and missile boats
  let hits = 0;
  let left = 0;
  for (let k = 0; k < 4; k++) {
    const f = new Field(SEA, 0).spawn({ seaDrones: 4, alliedShips: 1 }).run(480);
    hits += f.said.filter((x) => x.includes('Sea drone hit')).length;
    left += f.all((v) => v.shipClass === 'sea_drone').length;
  }
  check(hits > 0 && hits < 13 && left === 0, 'Sea drones run in; guns stop some, others hit', `${hits} hits by 16 drones`);
  const g = new Field(SEA, 0).spawn({ missileBoats: 2, alliedShips: 1 });
  const seen = new Set<string>();
  g.run(300, () => { for (const m of g.d.munitions) if (m.munitionCode === 'AGM-158C') seen.add(m.id); });
  check(seen.size >= 3, 'Missile boats fire sea skimmers', `${seen.size} missiles`);
  const boat = g.all((v) => v.shipClass === 'missile_boat')[0];
  check(Math.abs(boat.position.y) < 0.01, 'and stay on the water', boat.position.y);
  const h = new Field(SEA, 0).spawn({ underwaterDrones: 1, alliedShips: 1 });
  const victim = h.all((v) => v.faction === 'friendly')[0];
  h.run(700);
  check(h.all((v) => v.shipClass === 'uuv').length === 0, 'An underwater drone reaches the ship or is sunk by it', `ship ${Math.round(victim.hp)} of ${victim.maxHp}`);
}
{
  // Drones
  const f = new Field(LAND, 0).spawn({ reconDrones: 1 });
  const eye = f.all((v) => v.role === 'recon')[0];
  f.hold(eye.position.x, eye.position.y, eye.position.z + 4000).run(2);
  check(f.d.playerExposedSec > 0, 'A spotter drone gives the player away', f.d.playerExposedSec.toFixed(1));
  f.d.damageVector(eye, 500, f.p.position, 'TEST', true);
  f.run(4);
  check(f.d.playerExposedSec === 0, 'until it is shot down', f.d.playerExposedSec);
  const g = new Field(LAND, 0);
  g.hold(0, 2500, 0, 260).spawn({ loyalWingmen: 2 });
  g.run(60, () => g.p.position.addScaledVector(g.p.velocity, DT));
  const gaps = g.all((v) => v.role === 'loyal').map((v) => v.position.distanceTo(g.p.position));
  check(gaps.length === 2 && Math.max(...gaps) < 160 && Math.min(...gaps) > 30, 'Unmanned wingmen hold formation', gaps.map((x) => `${Math.round(x)} m`).join(', '));
  g.d.spawnVector({ callsign: 'BANDIT', typeLabel: 'SU-35S', faction: 'hostile', kind: 'fighter', aircraftGlbKey: 'su35', position: g.p.position.clone().add(new THREE.Vector3(0, 0, -11000)), headingDeg: 180, speedMps: 240 });
  let fired = 0;
  const ids = new Set<string>();
  g.run(25, () => {
    g.p.position.addScaledVector(g.p.velocity, DT);
    for (const m of g.d.munitions) if (m.faction === 'friendly' && !ids.has(m.id)) { ids.add(m.id); fired++; }
  });
  check(fired >= 1, 'and fire at enemy fighters', `${fired} missiles`);
}
{
  // Helicopters
  const f = new Field(LAND, 0);
  const b = f.battery();
  b.hp = b.maxHp = 5000;
  b.adsBaseRangeM = 0;
  f.spawn({ attackHelos: 2 });
  let low = Infinity;
  let high = 0;
  let steep = 0;
  f.run(1);
  const up = new THREE.Vector3();
  f.run(200, () => {
    for (const v of f.all((x) => x.kind === 'helo')) {
      const h = v.position.y - f.ground(v.position.x, v.position.z);
      low = Math.min(low, h);
      high = Math.max(high, h);
      steep = Math.max(steep, up.set(0, 1, 0).applyQuaternion(v.quaternion).angleTo(new THREE.Vector3(0, 1, 0)));
    }
  });
  check(low > 20 && high < 160, 'Gunships fly low without touching the ground', `${Math.round(low)} to ${Math.round(high)} m`);
  check(steep > 0.05 && steep < 0.8, 'and lean the way a helicopter does', `${Math.round((steep * 180) / Math.PI)} degrees at most`);
  check(b.hp < 5000, 'Their rockets hurt the battery', `${Math.round(5000 - b.hp)} damage in 200 s`);
  const gunship = f.all((x) => x.kind === 'helo')[0];
  const to = b.position.clone().sub(gunship.position).setY(0).normalize();
  f.hold(gunship.position.x + to.x * 2500, gunship.position.y + 500, gunship.position.z + to.z * 2500).run(30);
  check(f.shots.some((m) => m.kind === 'AIM9X' && f.d.vectors.some((v) => v.id === m.ownerId && v.kind === 'helo')), 'and they shoot back at a jet in front of them', f.said.at(-1) ?? '');

  const g = new Field(LAND, 0);
  g.battery().adsBaseRangeM = 0;
  g.spawn({ transportHelos: 1 });
  let touched = false;
  g.run(330, () => (touched ||= g.all((v) => v.role === 'transport').some((v) => v.position.y - g.ground(v.position.x, v.position.z) < 5)));
  const teams = g.all((v) => v.kind === 'manpad');
  check(touched && teams.length === 1, 'A transport lands and leaves a missile team', `${teams.length} team`);
  const h = new Field(LAND, 0);
  h.battery().adsBaseRangeM = 0;
  h.spawn({ transportHelos: 1 }).run(20);
  h.d.damageVector(h.all((v) => v.role === 'transport')[0], 500, h.p.position, 'TEST', true);
  h.run(200);
  check(h.all((v) => v.kind === 'manpad').length === 0, 'Shot down on the way, it lands nobody', 'no team');

  const k = new Field(LAND, 0).spawn({ friendlyHelos: 2 });
  for (let i = 0; i < 2; i++) k.d.spawnVector({ callsign: `T${i}`, typeLabel: 'T-90A MBT', faction: 'hostile', kind: 'tank', position: new THREE.Vector3(i * 60, 103, -6000), headingDeg: 180, speedMps: 0 });
  k.run(300);
  check(k.all((v) => v.kind === 'tank' && v.faction === 'hostile').length < 2, 'Allied gunships destroy tanks', `${k.all((v) => v.kind === 'tank').length} of 2 left`);
}
{
  // The big warheads
  const drop = (code: 'B28FI' | 'GBU-53', side: number) => {
    const f = new Field(LAND, 0);
    const tank = f.d.spawnVector({ callsign: 'T', typeLabel: 'T-90A MBT', faction: 'hostile', kind: 'tank', position: new THREE.Vector3(side, 103, 0), headingDeg: 0, speedMps: 0 });
    f.d.munitions.push({ id: 'bomb', kind: 'AGM65', munitionCode: code, ownerId: 'player', faction: 'player', position: new THREE.Vector3(0, 400, 0), prevPosition: new THREE.Vector3(0, 400, 0), velocity: new THREE.Vector3(0, -200, 0), quaternion: new THREE.Quaternion(), targetId: null, pitbull: true, datalinkSupported: false, damage: 2400, age: 2, maxLifetime: 60, motorBurnTime: 0, alive: true });
    f.run(5);
    return !tank.alive;
  };
  check(drop('B28FI', 600) && !drop('GBU-53', 600), 'The B28 destroys a tank 600 m away, an ordinary bomb does not', 'as expected');
}
{
  // Every mission, every pair of sides, on its real landscape
  const bad: string[] = [];
  let units = 0;
  // Missions against the enemy's own base need the real layout; verify_strikes flies those.
  for (const s of MISSION_SCENARIOS.filter((m) => !m.briefing)) {
    const id = s.theater ?? 'alpine';
    const t = THEATERS[id];
    const ground: Ground = (x, z) => sampleHeights(REAL[id], x, z);
    for (const side of BLOC_IDS) {
      const f = new Field(ground, t.waterLevelM);
      f.d.side = side;
      f.d.enemy = BLOC_IDS[(BLOC_IDS.indexOf(side) + 1) % 4];
      f.p.position.set(...t.spawnPos);
      f.d.startScenario(s.id, f.p.position, t.spawnHeadingDeg, ground, t.waterLevelM);
      units += f.d.vectors.length;
      const w = s.forces ?? {};
      const want: Array<[number | undefined, (v: VectorEntity) => boolean, string]> = [
        [w.attackSubs, (v) => v.shipClass === 'submarine' && v.depthM !== undefined, 'subs'],
        [w.seaDrones, (v) => v.shipClass === 'sea_drone', 'sea drones'],
        [w.missileBoats, (v) => v.shipClass === 'missile_boat', 'boats'],
        [w.ballisticLaunchers, (v) => v.kind === 'ballistic' && v.faction === 'hostile', 'launchers'],
        [w.flakGuns, (v) => v.kind === 'aaa', 'flak'],
        [w.loyalWingmen, (v) => v.role === 'loyal', 'wingmen'],
        [(w.attackHelos ?? 0) + (w.transportHelos ?? 0) + (w.friendlyHelos ?? 0), (v) => v.kind === 'helo', 'helicopters'],
      ];
      for (const [n, is, name] of want) if ((n ?? 0) !== f.all(is).length) bad.push(`${s.id}/${side} ${name}`);
      if (s.goal && s.goal.targets.length > 0 && f.d.objectiveTotal === 0) bad.push(`${s.id}/${side} no targets`);
      for (const v of f.d.vectors) if (v.isGround && ground(v.position.x, v.position.z) < t.waterLevelM) bad.push(`${s.id} ${v.callsign} in the water`);
      if (side === 'nato') {
        f.run(4);
        if (f.d.vectors.some((v) => !Number.isFinite(v.position.x + v.position.y + v.position.z))) bad.push(`${s.id} bad position`);
      }
    }
  }
  check(bad.length === 0, 'Every mission sets up its forces for every side', bad.slice(0, 5).join('; ') || `${units} units`);
}
{
  // Phases
  for (const id of ['iron_valley', 'tidebreaker', 'grand_operation']) {
    const s = MISSION_SCENARIOS.find((m) => m.id === id)!;
    const theater = s.theater ?? 'alpine';
    const t = THEATERS[theater];
    const ground: Ground = (x, z) => sampleHeights(REAL[theater], x, z);
    const f = new Field(ground, t.waterLevelM);
    f.p.position.set(...t.spawnPos);
    f.d.startScenario(id, f.p.position, t.spawnHeadingDeg, ground, t.waterLevelM);
    const texts: string[] = [];
    for (let k = 0; k < 6 && !f.d.missionWon; k++) {
      texts.push(`${f.d.goalText} [${f.d.objectiveTotal}]`);
      if (f.d.objectiveTotal === 0) break;
      for (const v of f.all((x) => Boolean(x.objective))) f.d.damageVector(v, 9999, f.p.position, 'TEST', true);
      f.p.position.y = 9000;
      f.run(0.2);
    }
    check(f.d.missionWon && texts.length === s.goal!.stages!.length + 1, `${id} runs through its phases and is won`, texts.join(' | '));
  }
  const f = new Field(SEA, 0);
  f.d.startScenario('wolfpack', new THREE.Vector3(0, 1500, 0), 0, SEA, 0);
  f.d.damageVector(f.d.vectors.find((v) => v.callsign === 'RESOLUTE')!, 9999, f.p.position, 'TEST', false);
  f.run(0.2);
  check(f.d.missionLost, 'Losing the destroyer loses the submarine hunt', f.d.lossCause);
}
{
  const missing = BLOC_IDS.flatMap((id) => [
    ...[...Object.values(BLOCS[id].ships), BLOCS[id].war.missileBoat, BLOCS[id].war.seaDrone].flat().flatMap((t) => (t.model ? [`units/${t.model}`] : [])),
    ...BLOCS[id].parked.map((name) => `units/${name}`),
    BLOCS[id].deckJet,
  ]).filter((name) => !existsSync(`public/models/${name}.glb`));
  check(missing.length === 0, 'Every ship class, parked plane and deck jet has its model file', missing.join(', ') || 'all present');
  check(shipOf('nato', 'destroyer', 1).label !== shipOf('nato', 'destroyer', 0).label && shipOf('world', 'carrier').label === BLOCS.world.ships.landing[0].label, 'Ship classes take turns, and a navy without a carrier sends its landing ship', shipOf('nato', 'destroyer', 1).label);
}
{
  // Cruise missiles fired at the base, with and without the low layer.
  const lost = (guarded: boolean) => {
    let n = 0;
    for (let i = 0; i < 12; i++) {
      const h = new Field(LAND, 0);
      const s = h.battery();
      if (guarded) h.d.spawnVector({ callsign: 'SHIELD', typeLabel: 'HQ-11 POINT DEFENCE', faction: 'friendly', kind: 'sam', missileShield: 'low', position: new THREE.Vector3(1000, 104, 700), headingDeg: 0, speedMps: 0 });
      const from = h.d.spawnVector({ callsign: 'T', typeLabel: 'TANK', faction: 'hostile', kind: 'tank', position: new THREE.Vector3(0, 104, -14000), headingDeg: 0, speedMps: 0 });
      const hp = s.hp;
      h.d.launchSeaSkimmer(from, s, 120);
      h.run(70);
      if (s.hp < hp) n++;
    }
    return n;
  };
  const open = lost(false);
  const guarded = lost(true);
  check(open >= 9 && guarded <= open * 0.6, 'The low missile shield also stops cruise missiles', `${open} of 12 hit without it, ${guarded} with it`);
}
{
  const w = MISSION_SCENARIOS.length;
  const missing = BLOC_IDS.flatMap((b) => BLOCS[b].missileForce.concat(BLOCS[b].war.ballistic));
  check(w > 0 && ['SHAHEEN-III', 'ABABEEL', 'GHAURI', 'NASR', 'GHAZNAVI', 'FATAH-II'].every((n) => missing.some((l) => l.startsWith(n))), 'Pakistan has its ballistic missile launchers', BLOCS.china_pak.missileForce.length);
  check(BLOCS.china_pak.highShieldLabel.includes('HQ-19') && Boolean(BLOCS.china_pak.outerShieldLabel?.includes('HQ-26')), 'HQ-19 and HQ-26 guard its base', BLOCS.china_pak.outerShieldLabel ?? 'none');
}

console.log(`\nFORCES SUMMARY: ${passed} PASSED, ${failed} FAILED`);
process.exit(failed ? 1 : 0);
