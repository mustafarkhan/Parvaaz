/** Sun and seasons, the flight paths the strike camera follows, the command network, and the real towns and roads. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { arcPoint, ArcKind, ORBIT_M } from '../src/combat/FlightProfile';
import { WORLD_MISSIONS as MISSION_SCENARIOS } from '../src/combat/Missions';
import { BattleNetwork } from '../src/combat/Network';
import { STRIKES } from '../src/combat/StrikeCommand';
import { SeasonId, TheaterId, TimeId } from '../src/types/sim';
import { TacticalDirector } from '../src/combat/TacticalDirector';
import { F22FlightModel } from '../src/physics/F22FlightModel';
import { SEASONS, sunPosition, TIMES, weatherFor } from '../src/world/Conditions';
import { prepareHeights, sampleHeights } from '../src/world/RealTerrain';
import { THEATERS } from '../src/world/TheaterWorld';
import { MONUMENTS } from '../src/data/monuments';
import { TreeCells, decodePlan, PLANNED, SECOND_CITY } from '../src/world/CityPlan';
import { decodeTowns, roadGrid } from '../src/world/Towns';
import { ROAD_CELLS } from '../src/world/RoadShader';

let failed = 0;
let passed = 0;
const check = (ok: boolean, label: string, detail: string | number) => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};
const LANDS: Array<[TheaterId, number]> = [['alpine', 46.58], ['canyon', 37.25], ['pacific', 15.15]];
const seasons = Object.keys(SEASONS) as SeasonId[];
const times = Object.keys(TIMES) as TimeId[];

console.log('Sun and seasons');
for (const [id, lat] of LANDS) {
  const at = (s: SeasonId, t: TimeId) => sunPosition(id, lat, s, t);
  check(seasons.every((s) => at(s, 'dawn').azimuthDeg < 180 && at(s, 'dusk').azimuthDeg > 180), `${id}: the sun rises in the east and sets in the west`, `${at('spring', 'dawn').azimuthDeg.toFixed(0)}° and ${at('spring', 'dusk').azimuthDeg.toFixed(0)}°`);
  check(at('summer', 'day').elevationDeg > at('winter', 'day').elevationDeg + 8, `${id}: the summer sun stands higher`, `${at('summer', 'day').elevationDeg.toFixed(0)}° against ${at('winter', 'day').elevationDeg.toFixed(0)}°`);
  check(seasons.every((s) => times.every((t) => Number.isFinite(at(s, t).azimuthDeg) && at(s, t).elevationDeg > 0)), `${id}: a sun or moon in the sky at every hour of every season`, seasons.length * times.length);
}
check(weatherFor('storm', 'alpine', 'winter').snow === 1 && weatherFor('storm', 'alpine', 'summer').rain === 1, 'A mountain storm snows in winter and rains in summer', weatherFor('storm', 'alpine', 'winter').label);
check(weatherFor('storm', 'canyon', 'summer').dust === 1, 'A desert summer storm is dust', weatherFor('storm', 'canyon', 'summer').label);
check(MISSION_SCENARIOS.filter((m) => m.season).length >= 27, 'Missions have a season of their own', MISSION_SCENARIOS.filter((m) => m.season).length);

console.log('Flight paths');
for (const [kind, sec, flat, high] of [['ballistic', 70, 45000, 10000], ['tactical', 70, 45000, 10000], ['strategic', 62, 120000, 300000], ['asat', 34, 40000, ORBIT_M * 0.98]] as Array<[ArcKind, number, number, number]>) {
  const from = new THREE.Vector3(1000, 400, -2000);
  const to = new THREE.Vector3(1000 + flat, kind === 'asat' ? ORBIT_M : 900, -2000);
  const start = arcPoint(kind, from, to, sec, 0);
  const end = arcPoint(kind, from, to, sec, sec);
  let top = 0;
  let jump = 0;
  let speed = 0;
  const prev = start.clone();
  for (let t = 0.05; t <= sec; t += 0.05) {
    const p = arcPoint(kind, from, to, sec, t);
    const v = p.distanceTo(prev) / 0.05;
    jump = Math.max(jump, Math.abs(v - speed) / 0.05);
    speed = v;
    top = Math.max(top, p.y);
    prev.copy(p);
  }
  check(start.distanceTo(from) < 1 && end.distanceTo(to) < 1, `${kind}: starts on the launcher and ends on the target`, `${end.distanceTo(to).toFixed(2)} m off`);
  check(top >= high, `${kind}: climbs as high as the real thing`, `${(top / 1000).toFixed(0)} km`);
  const early = arcPoint(kind, from, to, sec, 1.5);
  check(early.y - from.y > Math.hypot(early.x - from.x, early.z - from.z), `${kind}: leaves the ground upwards`, `${(early.y - from.y).toFixed(0)} m up after 1.5 s`);
}

console.log('Command network');
{
  const { heights, layout } = prepareHeights('pacific', new Uint8Array(gunzipSync(readFileSync('public/terrain/pacific.height'))), THEATERS.pacific.waterLevelM);
  const ground = (x: number, z: number) => sampleHeights(heights, x, z);
  const d = new TacticalDirector(new THREE.Scene());
  const f = new F22FlightModel();
  f.resetSortie(new THREE.Vector3(layout.home.x, 9000, layout.home.z), layout.axisDeg, 240);
  d.startScenario('grand_operation', f.state.position, layout.axisDeg, ground, THEATERS.pacific.waterLevelM, layout);
  const net = new BattleNetwork(d);
  const ids = (p = net.picture()) => new Set(p.nodes.map((n) => n.id));
  const first = net.picture();
  check(first.nodes.length > 15 && first.edges.every((e) => ids().has(e.from) && ids().has(e.to)), 'Every line joins two parts that exist', `${first.nodes.length} parts, ${first.edges.length} lines`);
  const foes = first.nodes.filter((n) => n.side === 'foe' && n.aimId);
  check(foes.every((n) => { const w = net.weaponFor(n); return !w || !STRIKES[w].nuclear; }), 'Never proposes a nuclear weapon by itself', foes.length);
  const command = d.vectors.find((v) => v.structure === 'command')!;
  command.alive = false;
  d.structures.onDestroyed(command, '');
  const after = net.picture();
  check(after.nodes.find((n) => n.id === 'command')?.state === 'down', 'A destroyed command centre stays on the map as destroyed', 'down');
  check(after.edges.filter((e) => e.from === 'command' || e.to === 'command').every((e) => e.state === 'cut'), 'All its lines are cut', after.edges.filter((e) => e.state === 'cut').length);
}

console.log('Towns and roads');
for (const [id] of LANDS) {
  const raw = readFileSync(`public/towns/${id}.bin`);
  const map = decodeTowns(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
  let bad = 0;
  for (let i = 0; i < map.count; i++) {
    const [x, z, w, l, , storeys] = map.houses.subarray(i * 6, i * 6 + 6);
    if (Math.abs(x) > 32000 || Math.abs(z) > 32000 || w < 1.5 || l < w - 1 || storeys < 1 || storeys > (PLANNED.includes(id) ? 60 : 15)) bad++;
  }
  check(map.count > 13000 && bad === 0, `${id}: every building lies on the map with a sensible size`, map.count);
  const grid = roadGrid(map);
  let near = 0;
  let asked = 0;
  for (const { halfM, pts } of map.roads) {
    // Half way along a stretch, the cell there must know a road that passes through this very point.
    const x = (pts[0] + pts[2]) / 2;
    const z = (pts[1] + pts[3]) / 2;
    const cx = Math.floor(((x + 32000) / 64000) * ROAD_CELLS);
    const cz = Math.floor(((z + 32000) / 64000) * ROAD_CELLS);
    const i = (cz * ROAD_CELLS + cx) * 4;
    const a = (grid[i] / 255) * Math.PI;
    const mx = ((cx + 0.5) / ROAD_CELLS) * 64000 - 32000;
    const mz = ((cz + 0.5) / ROAD_CELLS) * 64000 - 32000;
    asked++;
    if (grid[i + 2] && Math.abs((x - mx) * -Math.sin(a) + (z - mz) * Math.cos(a) - (grid[i + 1] / 255 - 0.5) * 96) < halfM + 4) near++;
  }
  check(near / asked > 0.85, `${id}: roads are drawn where they really run`, `${((near / asked) * 100).toFixed(0)} % of ${asked}`);
}

console.log('City plans');
for (const [id, name] of PLANNED.flatMap((t): Array<[TheaterId, string]> => [[t, t], ...(SECOND_CITY[t] ? [[t, SECOND_CITY[t]!] as [TheaterId, string]] : [])])) {
  const file = gunzipSync(readFileSync(`public/towns/${name}.plan`));
  const plan = decodePlan(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  const half = plan.spanM / 2;
  check(Math.max(Math.abs(plan.x), Math.abs(plan.z)) + half <= 32000, `${name}: the plan lies on the map`, `${plan.spanM / 1000} km across, ${plan.texels} texels`);
  const at = (x: number, z: number) => plan.data[Math.floor(((z - plan.z) / plan.spanM + 0.5) * plan.texels) * plan.texels + Math.floor(((x - plan.x) / plan.spanM + 0.5) * plan.texels)];
  const raw = readFileSync(`public/towns/${id}.bin`);
  const { houses, count } = decodeTowns(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
  let inside = 0;
  let roofed = 0;
  for (let i = 0; i < count; i++) {
    const [x, z, w] = houses.subarray(i * 6, i * 6 + 3);
    if (w < 8 || Math.max(Math.abs(x - plan.x), Math.abs(z - plan.z)) > half - 10) continue;
    inside++;
    if (((at(x, z) >> 8) & 15) > 5) roofed++;
  }
  check(inside > 50000 && roofed / inside > 0.9, `${name}: houses stand where the plan shows a roof`, `${((roofed / inside) * 100).toFixed(1)} % of ${inside}`);
  const sights = (MONUMENTS[id] ?? []).filter((m) => Math.max(Math.abs(m.x - plan.x), Math.abs(m.z - plan.z)) < half);
  check(sights.length > 1 && sights.every((m) => (at(m.x, m.z) & 15) !== 15), `${name}: its sights are in the plan, none in the water`, sights.map((m) => m.name).join(', '));
  // The graphics card blends four texels. Wherever that gives it a crown, the list of places for trees must have one.
  const trees = new TreeCells(plan);
  const texel = (i: number, k: number) => ((plan.data[k * plan.texels + i] >> 4) & 15) / 15;
  let missed = 0;
  let crowns = 0;
  for (let n = 0; n < 400000; n++) {
    const [u, v] = [(n * 0.754877666) % 1, (n * 0.569840296) % 1].map((q) => 1 + q * (plan.texels - 3));
    const [i, k] = [Math.floor(u), Math.floor(v)];
    const z = (texel(i, k) * (1 - u + i) + texel(i + 1, k) * (u - i)) * (1 - v + k) + (texel(i, k + 1) * (1 - u + i) + texel(i + 1, k + 1) * (u - i)) * (v - k);
    if (z < 0.06) continue;
    crowns++;
    const metres = (t: number, middle: number) => ((t + 0.5) / plan.texels - 0.5) * plan.spanM + middle;
    if (!trees.at(metres(u, plan.x), metres(v, plan.z))) missed++;
  }
  const empty = trees.cells.filter((c) => c === 0).length / trees.cells.length;
  check(missed === 0 && crowns > 10000 && empty > 0.2, `${name}: no tree of the plan is left out`, `${crowns} places with a crown, ${(empty * 100).toFixed(0)} % of the city has none`);
}
{
  let threw = false;
  try { decodeTowns(new ArrayBuffer(64)); new Uint32Array(1); decodeTowns(new Uint32Array([5, 5]).buffer); } catch { threw = true; }
  check(threw, 'A damaged town file is refused', 'throws');
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
