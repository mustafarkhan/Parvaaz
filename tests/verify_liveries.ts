/** Every aircraft wears the colours of the country that flies it. */
import * as THREE from 'three';
import { PLAYABLE_AIRCRAFT } from '../src/aircraft/AircraftRegistry';
import { dress, jetOfFile, liveryKind, LiveryTracker } from '../src/aircraft/Livery';
import { specIn, flownBy, MEMBERS, NationId, nationOf, NATIONS } from '../src/aircraft/Nations';
import { BLOCS } from '../src/combat/Blocs';
import { AircraftId, BlocId } from '../src/types/sim';

let failed = 0;
let passed = 0;
const check = (ok: boolean, label: string, detail: string | number): void => {
  console.log(`  ${ok ? '✅ PASS' : '❌ FAIL'}: ${label} (${detail})`);
  if (ok) passed++;
  else failed++;
};
// Enough of a canvas for the insignia to be drawn on.
const pen = new Proxy({}, { get: () => () => undefined, set: () => true });
(globalThis as Record<string, unknown>).document = { createElement: () => ({ getContext: () => pen }) };

console.log('Countries');
const sides = Object.keys(BLOCS) as BlocId[];
const lost: string[] = [];
const foreign: string[] = [];
const bare: string[] = [];
let looks = 0;
/** Jets whose own skin shows the only country that flies them. */
const ownSkin = (id: AircraftId, n: NationId): boolean => liveryKind(id, n) === 'none' && flownBy('nato', id)[0] === flownBy('russia', id)[0] && flownBy('nato', id)[0] === n;
for (const side of sides) {
  for (const f of BLOCS[side].fighters) {
    const named = /\(([^)]*)\)$/.exec(f.label)?.[1];
    const n = nationOf(f.label, side, f.glb);
    if (named && !NATIONS[n].label.test(f.label)) lost.push(f.label);
    if (!MEMBERS[side].includes(n)) foreign.push(`${side}: ${f.label}`);
    if (liveryKind(f.glb, n) === 'none' && !ownSkin(f.glb, n)) bare.push(f.label);
  }
  for (const id of BLOCS[side].roster) for (const n of flownBy(side, id)) {
    looks++;
    if (liveryKind(id, n) === 'none' && !ownSkin(id, n)) bare.push(`${id} ${n}`);
  }
}
check(lost.length === 0, 'Every country in the name of a fighter is known', lost.join() || 'all');
check(foreign.length === 0, 'Every fighter belongs to a country of its side', foreign.join() || 'all');
check(bare.length === 0, 'Every jet of every side can wear the colours of each country that flies it', bare.join() || `${looks} combinations`);
const helos = sides.flatMap((s) => [...BLOCS[s].war.attackHelo, ...BLOCS[s].war.transportHelo].map((l) => [s, l] as const));
const stray = helos.filter(([s, l]) => /\(/.test(l) && !NATIONS[nationOf(l, s)].label.test(l));
check(stray.length === 0, 'So are the countries of the helicopters', stray.join() || helos.length);
check(nationOf('MIG-29 FULCRUM', 'india', 'mig29') === 'india' && nationOf('X', 'pakistan', 'jf17') === 'pakistan' && nationOf('A-50EI PHALCON AWACS', 'india') === 'india', 'India and Pakistan fly under their own flags in their own war', 'MiG-29, JF-17, A-50EI');
check(sides.every((s) => jetOfFile(BLOCS[s].deckJet)), 'The jets on the decks and the bases are recognised', sides.map((s) => jetOfFile(BLOCS[s].deckJet)).join());

const buys: Array<[BlocId, AircraftId, string]> = [['pakistan', 'j35', 'J-35AE'], ['pakistan', 'mirage5', 'MIRAGE 5'], ['pakistan', 'ldmf', 'LDMF'], ['india', 'su57', 'SU-57E']];
check(buys.every(([s, id, name]) => BLOCS[s].roster.includes(id) && BLOCS[s].fighters.some((f) => f.glb === id && nationOf(f.label, s, id) === s) && specIn(PLAYABLE_AIRCRAFT[id], flownBy(s, id)[0]).shortName === name && liveryKind(id, s as NationId) === 'painted'), 'Pakistan flies the J-35AE, the Mirage 5 and the LDMF, India the Su-57E, in their own paint', buys.map((b) => b[2]).join());

console.log('Paint');
const jet = (): [THREE.Group, THREE.Mesh, THREE.Mesh] => {
  const model = new THREE.Group();
  model.userData.airframe = true;
  const skin = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'skin_0' }));
  const glass = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'glass_0', transparent: true }));
  model.add(skin, glass);
  return [model, skin, glass];
};
const [model, skin, glass] = jet();
const own = skin.material;
const clear = glass.material;
dress(model, 'rafale', 'india');
const indian = skin.material;
check(indian !== own && glass.material === clear, 'Paint goes on the skin, not on the glass', 'Rafale of India');
dress(model, 'rafale', 'greece');
check(skin.material !== indian && skin.material !== own, 'Another country, another paint', 'Rafale of Greece');
dress(model, 'rafale', 'france');
check(skin.material === own, 'Its own country keeps the skin of the model', 'Rafale of France');

const copy = model.clone(true);
dress(model, 'rafale', 'india');
check((copy.children[0] as THREE.Mesh).material === own, 'Copies of one model can fly for different countries', 'Rafale');

const tracker = new LiveryTracker();
const late = new THREE.Group();
const unit = (typeLabel: string, faction: string, mesh: THREE.Object3D, key: AircraftId) => ({ typeLabel, faction, mesh, aircraftGlbKey: key });
const [a, aSkin] = jet();
const [b, bSkin] = jet();
const [c, cSkin] = jet();
const groups = [a, b].map((m) => new THREE.Group().add(m));
const units = [unit('F-16V VIPER (TÜRKIYE)', 'hostile', late, 'f16'), unit('F-16 WINGMAN', 'friendly', groups[0], 'f16'), unit('F-16V VIPER (TÜRKIYE)', 'hostile', groups[1], 'f16')];
const plain = [aSkin.material, bSkin.material, cSkin.material];
tracker.update(1, units, new THREE.Group(), 'pakistan', 'nato', 'pakistan');
check(aSkin.material !== plain[0] && bSkin.material !== plain[1], 'Wingmen and enemies are painted', 2);
late.add(c);
tracker.update(1, units, new THREE.Group(), 'pakistan', 'nato', 'pakistan');
check(cSkin.material !== plain[2], 'A model that arrives late is painted when it does', 1);
check(Object.keys(PLAYABLE_AIRCRAFT).length > 0 && Object.values(NATIONS).every((n) => n.force && n.serial && n.number), 'Every country has its lettering', Object.keys(NATIONS).length);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
