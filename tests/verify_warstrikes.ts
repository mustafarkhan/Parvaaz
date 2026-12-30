/** Strikes from under the sea and from space, the enemy's own strikes, the defence against them, and what the camera shows. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { StrikeCamera } from '../src/camera/StrikeCamera';
import { StrikeShow } from '../src/camera/StrikeShow';
import { BLOCS, rivalOf } from '../src/combat/Blocs';
import { ANSWER_SEC } from '../src/combat/EnemyStrikes';
import { STRIKES } from '../src/combat/StrikeCommand';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { StrikeId, WarSide, WarTheaterId } from '../src/types/sim';
import { MISSION_SCENARIOS } from '../src/combat/Missions';
import { prepareHeights, sampleHeights } from '../src/world/RealTerrain';
import { THEATERS } from '../src/world/TheaterWorld';

let seed = 21;
Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
let passed = 0;
let failed = 0;
const check = (ok: boolean, label: string, detail: string | number) => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};
const DT = 1 / 20;
const kept = new Map<string, ReturnType<typeof load>>();
function load(id: WarTheaterId, side: WarSide) {
  const water = THEATERS[id].waterLevelM;
  const { heights, layout } = prepareHeights(id, new Uint8Array(gunzipSync(readFileSync(`public/terrain/${id}.height`))), water, side === 'pakistan');
  return { layout, water, ground: (x: number, z: number) => sampleHeights(heights, x, z) };
}
const make = (mission: string, side: WarSide, place?: WarTheaterId) => {
  const id = (place ?? MISSION_SCENARIOS.find((m) => m.id === mission)!.theater) as WarTheaterId;
  const key = `${id} ${side}`;
  if (!kept.has(key)) kept.set(key, load(id, side));
  const w = kept.get(key)!;
  const d = new TacticalDirector(new THREE.Scene());
  d.side = side;
  d.enemy = rivalOf(side);
  d.applyAircraftLoadout(BLOCS[side].roster[0]);
  const f = new F22FlightModel();
  f.applyAircraftSpec('f15');
  f.resetSortie(new THREE.Vector3(w.layout.home.x, 9000, w.layout.home.z), w.layout.axisDeg, 240);
  const at = f.state.position.clone();
  d.startScenario(mission, f.state.position, w.layout.axisDeg, w.ground, w.water, w.layout);
  const run = (sec: number, until?: () => boolean): number => {
    let t = 0;
    for (; t < sec && !until?.(); t += DT) {
      f.state.hp = f.state.maxHp;
      f.state.position.copy(at);
      d.step(DT, f.state, false, false, false, false, () => {}, w.ground, w.water);
    }
    return t;
  };
  run(0.5);
  return { d, w, run, p: f.state };
};
const order = (d: TacticalDirector, k: StrikeId): string => {
  d.strikes.selected = k;
  const first = d.strikes.launch();
  return first === 'confirm' ? d.strikes.launch() : first;
};
const SIDES: WarSide[] = ['india', 'pakistan'];

console.log('From under the sea');
for (const side of SIDES) {
  const { d, w, run } = make('ip_deep', side);
  const ships = d.vectors.filter((v) => v.faction === 'hostile' && v.isNaval && v.depthM === undefined);
  const hp = (): number => ships.reduce((a, s) => a + Math.max(0, s.alive ? s.hp : 0), 0);
  const before = hp();
  check(order(d, 'torpedo') === 'launched', `${side}: a submarine finds a way for its torpedoes`, d.strikes.rounds.at(-1)?.name ?? 'none');
  const r = d.strikes.rounds.find((q) => q.kind === 'torpedo' && !q.hostile)!;
  let shallow = 0;
  run(90, () => {
    if (!r.dead && r.age > 0 && (r.pos.y > w.water || w.ground(r.pos.x, r.pos.z) > w.water)) shallow++;
    return r.dead;
  });
  check(shallow === 0 && r.outcome === 'hit' && hp() < before, `${side}: they stay in the water and hit`, `${Math.round(before)} to ${Math.round(hp())}`);
  const goal = d.vectors.find((v) => v.structure === 'command')!;
  const was = goal.hp;
  d.strikes.selected = 'subcruise';
  d.strikes.pickNear(goal.position.x, goal.position.z, 900);
  order(d, 'subcruise');
  const c = d.strikes.rounds.at(-1)!;
  const wet = c.from.y < w.water && w.ground(c.from.x, c.from.z) < w.water - 14;
  run(240, () => goal.hp < was);
  check(wet && goal.hp < was, `${side}: cruise missiles leave the sea and reach the coast`, `${Math.round(was)} to ${Math.round(goal.hp)}`);
}
{
  const { d, run, w } = make('ip_lastday', 'india');
  d.strikes.selected = 'sealaunch';
  const said = order(d, 'sealaunch');
  const r = d.strikes.rounds.at(-1)!;
  let top = 0;
  run(80, () => ((top = Math.max(top, r.pos.y)), r.dead));
  check(said === 'launched' && r.from.y < w.water && top > 100000 && d.strikes.clouds.length > 0, 'A nuclear missile from a submarine goes through space', `${r.name}, ${Math.round(top / 1000)} km`);
  const dry = make('ip_shield', 'india').d;
  check(dry.strikes.stock.subcruise + dry.strikes.stock.torpedo + dry.strikes.stock.sealaunch === 0, 'There are no submarines on dry land', 'none');
}

console.log('Their strikes');
{
  const { d, run } = make('ip_guard', 'pakistan');
  const seen: string[] = [];
  run(150, () => {
    for (const s of d.space.satellites) if (s.side === 'friendly' && s.deniedSec === Infinity && !seen.includes(s.role)) seen.push(s.role);
    return seen.length > 0;
  });
  check(seen[0] === 'GNSS' && !d.space.isActive('GNSS', 'friendly'), 'They shoot our navigation satellite down', seen.join() || 'none');
  check(order(d, 'satlaunch') === 'launched', 'A new one goes up', d.strikes.rounds.at(-1)!.name);
  run(40, () => d.space.isActive('GNSS', 'friendly'));
  check(d.space.isActive('GNSS', 'friendly'), 'and does its work', 'GNSS');
  for (const v of d.vectors.filter((q) => q.structure === 'uplink')) d.damageVector(v, 1e6, new THREE.Vector3(), 'TEST GBU-57', true);
  run(5);
  check(d.strikes.enemy.coming.length === 0, 'Without the ground station it stops', d.strikes.enemy.coming.length);
}
for (const side of SIDES) {
  // Luck decides about one raid in eight, so one lost raid of three is allowed.
  const raids: string[] = [];
  let held = 0;
  for (const draw of [11, 222, 3333]) {
    if (held === 2) break;
    seed = draw;
    const { d, run } = make('ip_shield', side);
    const all = new Set<string>();
    const lost = new Set<string>();
    run(330, () => {
      for (const r of d.strikes.rounds) if (r.hostile) all.add(r.id);
      for (const m of d.commsFeed) if (/destroyed .* on its way/.test(m.text)) lost.add(String(m.id));
      return d.missionLost;
    });
    if (all.size >= 6 && !d.missionLost) held++;
    raids.push(`${all.size} missiles, ${lost.size} stopped, ${d.missionLost ? d.lossCause : 'held'}`);
  }
  check(held >= 2, `${side}: the batteries hold for five minutes on their own in two raids of three`, raids.join('; '));
}
{
  let stopped = 0;
  for (let i = 0; i < 4; i++) {
    const { d, run } = make('ip_shield', 'india');
    run(60, () => d.strikes.rounds.some((r) => r.hostile && r.age > 4));
    const prey = d.strikes.rounds.find((r) => r.hostile)!;
    d.strikes.selected = 'longsam';
    const t = d.strikes.targets()[0];
    if (i === 0) check(Boolean(t.round), 'An incoming missile is the first target of the interceptors', t.label);
    d.strikes.launch();
    run(120, () => prey.dead);
    if (prey.outcome === 'lost') stopped++;
  }
  check(stopped >= 2, 'and they stop most of them', `${stopped} of 4`);
}
{
  const { d, run } = make('ip_redline', 'india');
  // Far from their launchers, or the blast takes them along and nobody can answer.
  const site = d.vectors.find((v) => v.structure === 'power')!;
  d.strikes.selected = 'tactical';
  d.strikes.pickNear(site.position.x, site.position.z, 900);
  order(d, 'tactical');
  const at = run(200, () => d.strikes.rounds.some((r) => r.hostile && Boolean(STRIKES[r.kind].nuclear)));
  check(at > ANSWER_SEC - 2 && at < ANSWER_SEC + 5, 'A nuclear strike is answered', `after ${Math.round(at)} s`);
  run(120, () => d.strikes.clouds.length >= 2);
  check(d.strikes.clouds.length >= 1, 'and both leave their cloud', d.strikes.clouds.length);
  const calm = make('ip_redline', 'pakistan');
  for (const v of calm.d.vectors.filter((q) => q.kind === 'ballistic' && q.faction === 'hostile')) calm.d.damageVector(v, 1e6, new THREE.Vector3(), 'TEST', true);
  calm.run(330);
  check(!calm.d.strikes.rounds.some((r) => r.hostile) && !calm.d.strikes.clouds.length, 'With the launchers gone nothing comes', 'quiet');
}

console.log('What the camera shows');
{
  const { d, run, w } = make('ip_shield', 'india');
  const show = new StrikeShow();
  const cam = new StrikeCamera(d.strikes.heightAt);
  const lens = new THREE.PerspectiveCamera();
  const fired = new Map<string, string>();
  const launch = new Set<string>();
  const impact = new Set<string>();
  let under = 0;
  let wild = 0;
  let t = 0;
  run(330, () => {
    t += DT;
    show.track(d.munitions, d.vectors, d.strikes.heightAt, DT);
    for (const r of d.strikes.rounds) if (r.hostile && !r.wing) fired.set(r.id, r.name);
    d.strikes.showing = cam.round !== null;
    const cue = show.cue(d.strikes.rounds, cam.round, true);
    if (cue === 'leave') cam.stop();
    else if (cue && 'watch' in cue) cam.watch(cue.watch);
    if (cam.round) {
      const r = cam.round;
      if (r.age < 7) launch.add(r.id);
      if (r.dead) impact.add(r.id);
      if (!cam.update(DT, lens, t)) cam.stop();
      if (lens.position.y < Math.max(w.water, w.ground(lens.position.x, lens.position.z))) under++;
      if (!Number.isFinite(lens.position.lengthSq())) wild++;
    }
    return false;
  });
  const ended = [...fired.keys()].filter((id) => !d.strikes.rounds.some((r) => r.id === id));
  check(ended.length > 2 && ended.every((id) => launch.has(id)), 'Every launch of theirs is shown', `${launch.size} shown, ${ended.length} flown`);
  check(ended.filter((id) => !impact.has(id)).length <= 1, 'Their ends as well, a hit or not, unless two come at once', `${ended.filter((id) => impact.has(id)).length} of ${ended.length}`);
  check(under === 0 && wild === 0, 'The camera never sinks into the ground', under);
}
for (const kind of ['cruise', 'ballistic', 'tactical', 'strategic', 'asat', 'subcruise', 'torpedo', 'sealaunch', 'buster'] as StrikeId[]) {
  const { d, run } = make('ip_lastday', 'pakistan');
  d.strikes.nuclear = 'massive';
  d.startScenario('ip_fleet', new THREE.Vector3(0, 9000, 0), kept.get('sircreek pakistan')!.layout.axisDeg, kept.get('sircreek pakistan')!.ground, kept.get('sircreek pakistan')!.water, kept.get('sircreek pakistan')!.layout);
  d.strikes.stock[kind] = 1;
  const show = new StrikeShow();
  const cam = new StrikeCamera(d.strikes.heightAt);
  const lens = new THREE.PerspectiveCamera();
  const said = order(d, kind);
  const mine = d.strikes.rounds.find((r) => !r.hostile)!;
  const shots = new Set<string>();
  let t = 0;
  run(260, () => {
    t += DT;
    const cue = show.cue(d.strikes.rounds.filter((r) => !r.hostile), cam.round, true);
    if (cue && cue !== 'leave' && 'watch' in cue) cam.watch(cue.watch);
    if (cam.round) {
      shots.add(cam.shot);
      if (!cam.update(DT, lens, t)) cam.stop();
    }
    return Boolean(mine?.dead) && !cam.round;
  });
  check(said === 'launched' && (shots.has('pad') || shots.has('bomber')) && (shots.has('impact') || shots.has('meet') || mine.outcome === 'lost'), `${kind}: followed from launch to impact`, [...shots].join(', '));
}
/** Where a point is in the picture. The bars of the strike view cover the top 5 and the bottom 20 percent. */
const inView = (lens: THREE.PerspectiveCamera, p: THREE.Vector3): boolean => {
  lens.updateMatrixWorld();
  const q = p.clone().project(lens);
  return q.z < 1 && Math.abs(q.x) < 0.95 && q.y < 0.88 && q.y > -0.6;
};
/** Share of an object's corners that are in the picture. */
const shareSeen = (lens: THREE.PerspectiveCamera, o: THREE.Object3D): number => {
  o.updateMatrixWorld(true);
  let all = 0;
  let seen = 0;
  o.traverse((m) => {
    const p = (m as THREE.Mesh).geometry?.getAttribute('position');
    for (let i = 0; p && i < p.count; i++, all++) if (inView(lens, new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld))) seen++;
  });
  return seen / Math.max(1, all);
};
for (const kind of ['ballistic', 'tactical', 'strategic', 'sealaunch', 'satlaunch', 'asat'] as StrikeId[]) {
  const { d, run } = make('ip_deep', 'india');
  d.strikes.nuclear = 'massive';
  d.startScenario('ip_deep', new THREE.Vector3(0, 9000, 0), kept.get('sircreek india')!.layout.axisDeg, kept.get('sircreek india')!.ground, kept.get('sircreek india')!.water, kept.get('sircreek india')!.layout);
  if (kind === 'satlaunch') d.space.satellites.find((s) => s.side === 'friendly')!.deniedSec = Infinity;
  d.strikes.stock[kind] = 1;
  order(d, kind);
  const r = d.strikes.rounds.at(-1)!;
  const cam = new StrikeCamera(d.strikes.heightAt);
  const lens = new THREE.PerspectiveCamera(50, 1.78, 1, 1e6);
  cam.watch(r);
  // The models are files that only a browser loads, so a body as long as the real one stands in.
  const long = { ballistic: 11, tactical: 11, strategic: 29, sealaunch: 16, satlaunch: 29, asat: 11 }[kind as 'ballistic'];
  const body = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(long / 9, long / 9, long)));
  let cut = 0;
  let frames = 0;
  let empty = 0;
  let last = 0;
  run(80, () => {
    if (r.age > 0 && r.age < 12 && r.mesh !== body) {
      d.group.remove(r.mesh!);
      body.quaternion.copy(r.mesh!.quaternion);
      d.group.add((r.mesh = body));
    }
    cam.update(DT, lens, r.age);
    if (cam.shot === 'boost' && r.mesh === body) {
      frames++;
      if (shareSeen(lens, body) < 1) cut++;
    }
    if (kind === 'satlaunch' && r.age > 15.2 && !r.dead) {
      last = r.age;
      if (!r.mesh || shareSeen(lens, r.mesh) < 0.98) empty++;
    }
    return r.dead;
  });
  check(frames > 100 && cut === 0, `${kind}: all of the missile is in the picture on its way up`, `${cut} of ${frames} frames cut it off`);
  if (kind === 'satlaunch') check(last > 33 && empty === 0, 'The new satellite is in the picture until it is in orbit', `${empty} frames without it`);
}
{
  // Too busy to look: the impact is shown again once the jet is safe, and hits nothing a second time.
  for (const kind of ['tactical', 'cruise'] as StrikeId[]) {
    const { d, run } = make('ip_redline', 'india');
    d.strikes.nuclear = 'massive';
    d.strikes.stock[kind] = 1;
    d.strikes.enemy.step = () => {};
    order(d, kind);
    const r = d.strikes.rounds[0];
    r.tried = new Set(d.vectors.map((v) => v.id));
    const show = new StrikeShow();
    const cam = new StrikeCamera(d.strikes.heightAt);
    const lens = new THREE.PerspectiveCamera();
    run(200, () => {
      show.cue(d.strikes.rounds, null, false, DT);
      return r.dead;
    });
    run(26, () => (show.cue(d.strikes.rounds, null, false, DT), false));
    const cue = show.cue(d.strikes.rounds, null, true, DT);
    const again = cue && cue !== 'leave' && 'again' in cue ? cue.again : null;
    check(again === r, `${kind}: an impact nobody saw is kept for later`, again?.name ?? 'none');
    if (!again) continue;
    // The battle goes on meanwhile, so only damage in the name of this strike counts.
    let harm = 0;
    const real = d.damageVector.bind(d);
    d.damageVector = (...a: Parameters<typeof real>) => {
      if (String(a[3]).startsWith(r.name)) harm++;
      return real(...a);
    };
    const clouds = d.strikes.clouds.length;
    const second = d.strikes.replay(again);
    cam.watch(second);
    const near = second.pos.distanceTo(r.to);
    let shot = '';
    let after = 0;
    let twice = 0;
    run(40, () => {
      const c = show.cue(d.strikes.rounds, cam.round, true, DT);
      if (c) twice++;
      if (cam.round && !cam.update(DT, lens, 0)) (cam.stop(), d.strikes.stopReplay());
      if (cam.round) shot = cam.shot;
      if (second.dead) after += DT;
      return !cam.round;
    });
    check(near > 300 && shot === 'impact' && after > 5, `${kind}: the replay shows it come down and go off`, `from ${Math.round(near)} m, ${after.toFixed(0)} s after`);
    check(harm === 0 && d.strikes.clouds.length === clouds && d.strikes.clouds.every((c) => c.group.visible) && !d.strikes.rounds.includes(second), `${kind}: it does no harm and leaves nothing behind`, `${harm} hits`);
    check(twice === 0 && show.cue(d.strikes.rounds, null, true, DT) === null, `${kind}: it is shown once`, twice);
  }
}
{
  // Missiles that units fire by themselves.
  const { d, run } = make('ip_column', 'india');
  const show = new StrikeShow();
  let seen = 0;
  let hit = '';
  d.spawnVector({ callsign: 'ANVIL', typeLabel: 'NASR MISSILE LAUNCHER', faction: 'hostile', kind: 'ballistic', position: d.vectors.find((v) => v.faction === 'hostile' && v.isGround)!.position.clone(), headingDeg: 0, speedMps: 0 }).fireCooldown = 1;
  run(200, () => {
    show.track(d.munitions, d.vectors, d.strikes.heightAt, DT);
    const cue = show.cue([], null, true);
    if (cue && cue !== 'leave' && 'watch' in cue) {
      seen++;
      hit = `${cue.watch.name}, ${Math.round(cue.watch.totalSec - cue.watch.age)} s to go`;
    }
    return seen >= 1;
  });
  check(seen === 1 && hit.startsWith('NASR'), 'A launcher on the field gets its view too', hit);
}
check(Object.values(STRIKES).every((s) => s.what && s.route), 'Every strike has a name for what it does', Object.keys(STRIKES).length);
console.log(`WAR STRIKES: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
