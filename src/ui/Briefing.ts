import { NUCLEAR_LEVELS, STRIKE_IDS, STRIKES } from '../combat/StrikeCommand';
import { SHOW_MODES, type ShowMode } from '../camera/StrikeShow';
import type { TacticalDirector } from '../combat/TacticalDirector';
import { MissionBriefing, MissionScenario, NuclearLevel, WarForceCounts } from '../types/sim';
import { Formation, FORMATION_KINDS, formationsOn } from '../data/formations';
import { readable, unitsOn } from '../data/units';
import { isSeaTheater, isWarTheater, type BattleLayout } from '../world/BattleLayout';
import { WAR_SIDES } from '../combat/Blocs';

const FORCE_NAMES: Array<[keyof WarForceCounts, string, string]> = [
  ['flakGuns', 'flak gun', 'flak guns'],
  ['manpadTeams', 'shoulder missile team', 'shoulder missile teams'],
  ['rocketLaunchers', 'rocket launcher', 'rocket launchers'],
  ['ballisticLaunchers', 'ballistic missile launcher', 'ballistic missile launchers'],
  ['ifvs', 'fighting vehicle', 'fighting vehicles'],
  ['jammingPlanes', 'electronic warfare plane', 'electronic warfare planes'],
  ['reconDrones', 'spotter drone', 'spotter drones'],
  ['attackHelos', 'attack helicopter', 'attack helicopters'],
  ['transportHelos', 'transport helicopter', 'transport helicopters'],
  ['missileBoats', 'missile boat', 'missile boats'],
  ['seaDrones', 'sea drone', 'sea drones'],
  ['attackSubs', 'attack submarine', 'attack submarines'],
  ['underwaterDrones', 'underwater drone', 'underwater drones'],
];

/** Counts the enemy as the mission will place it, over all its phases. */
function threatsOf(m: MissionScenario): string {
  const parts: string[] = [];
  const say = (n: number | undefined, one: string, many: string): void => {
    if (n) parts.push(`${n} ${n === 1 ? one : many}`);
  };
  const all = [m, ...(m.goal?.stages ?? [])];
  const sum = (get: (s: (typeof all)[number]) => number | undefined): number => all.reduce((a, s) => a + (get(s) ?? 0), 0);
  say(sum((s) => s.initialHostileFighters), 'fighter', 'fighters');
  say(sum((s) => s.initialDrones), 'armed drone', 'armed drones');
  say(sum((s) => s.raiderDrones), 'attack drone', 'attack drones');
  say(sum((s) => s.initialSamSites), 'missile battery', 'missile batteries');
  say(sum((s) => s.initialGroundArmor), 'armoured vehicle', 'armoured vehicles');
  say(sum((s) => s.initialShips), 'warship', 'warships');
  for (const [key, one, many] of FORCE_NAMES) say(sum((s) => s.forces?.[key]), one, many);
  if (all.some((s) => s.hasEwJammer)) parts.push('a radar jammer');
  if (m.hostileAwacs) parts.push('a radar plane');
  return parts.length ? `${parts.join(', ')}.` : 'None expected.';
}

export function briefingOf(m: MissionScenario): MissionBriefing & { forces: string } {
  const forces = threatsOf(m);
  const ew = m.forces?.friendlyJammers ? 'An electronic warfare plane of your own stays behind you.' : '';
  if (m.briefing) return { ...m.briefing, support: [m.briefing.support, ew].filter(Boolean).join(' '), forces };
  const goal = m.goal;
  const steps = goal ? [goal.text, ...(goal.stages ?? []).map((s) => s.text)] : m.id === 'free_mach_run' ? ['Fly anywhere, and try every weapon and strike on the enemy base'] : ['Hold the sector, wave after wave', 'Rearm with [R] when you are clear'];
  return {
    situation: m.description,
    steps,
    threats: goal?.protect ? `If the ${goal.protect === 'friendly_ship' ? 'ship' : 'battery'} you protect is lost, the mission is lost.` : m.hasIadsC2 ? 'Their batteries share one radar picture. Destroy the command radar and each is on its own.' : '',
    support: ew,
    forces,
  };
}

const el = (id: string): HTMLElement => document.getElementById(id)!;

/** Whose divisions stand where, in the India v Pakistan war. */
export function formationLine(m: MissionScenario, combat: Pick<TacticalDirector, 'side' | 'enemy'>, committed?: Formation): string {
  const front = m.theater;
  if (m.war !== 'indopak' || !front || !isWarTheater(front)) return '';
  const enemy = WAR_SIDES.find((s) => s === combat.enemy);
  const own = WAR_SIDES.find((s) => s === combat.side);
  if (!enemy || !own) return '';
  const name = (f: Formation): string => `${f.name} (${f.parts})`;
  const foe = formationsOn(enemy, front).map(name);
  const ours = formationsOn(own, front).map((f) => f.name);
  // A few names of each arm. The war room has them all.
  const foeUnits = (isSeaTheater(front) ? (['navy', 'armour'] as const) : (['armour'] as const)).flatMap((arm) => unitsOn(enemy, front, arm).filter((_, i) => i % 2 === 0).slice(0, 3)).map((u) => `${readable(u.name)} (${u.with})`);
  const idle = committed && FORMATION_KINDS[committed.kind].land && isSeaTheater(front);
  return [
    foe.length ? `Facing you: ${foe.join('; ')}.` : '',
    ours.length ? `On your side: ${ours.join(', ')}.` : '',
    foeUnits.length ? `Units reported: ${foeUnits.join(', ')}.` : '',
    committed ? (idle ? `${committed.name} cannot help at sea.` : `${committed.name} is committed: ${FORMATION_KINDS[committed.kind].effect.toLowerCase()}.`) : 'No formation is committed. Choose one in the war room.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Fills the briefing board: situation, tasks in order, enemy, distance, time and strikes. */
export function showBriefing(m: MissionScenario, layout: BattleLayout, combat: TacticalDirector, committed?: Formation): void {
  el('brief-formations').textContent = formationLine(m, combat, committed);
  const b = briefingOf(m);
  el('brief-title').textContent = m.title.split(' // ')[0];
  el('brief-tag').textContent = m.title.split(' // ')[1] ?? m.tag;
  el('brief-situation').textContent = b.situation;
  el('brief-steps').replaceChildren(
    ...b.steps.map((s) => {
      const li = document.createElement('li');
      li.textContent = s;
      return li;
    })
  );
  el('brief-forces').textContent = b.forces;
  el('brief-threats').textContent = b.threats;
  const km = Math.round(layout.distanceM / 1000);
  // Both sides fly at each other at about 250 m/s.
  const min = Math.round((layout.distanceM / 500 / 60) * 2) / 2;
  const contact = `First contact in about ${min} minutes.`;
  const start = layout.carrier ? 'Carrier' : Math.hypot(layout.home.x - layout.homeBase.x, layout.home.z - layout.homeBase.z) > 5000 ? 'Your fleet' : layout.homeName;
  el('brief-route').textContent = layout.homeAfar && !layout.carrier ? `You come from ${layout.homeName}, beyond the map. ${km} km from here to ${layout.enemyName}. ${contact}`
    : layout.enemyAfar ? `The enemy comes from ${layout.enemyName}, beyond the map. ${contact}` : `${start} to ${layout.enemyName}: ${km} km. ${contact}`;
  const strikes = STRIKE_IDS.filter((k) => combat.strikes.stock[k] > 0).map((k) => {
    const row = document.createElement('span');
    row.className = STRIKES[k].nuclear ? 'strike-chip nuclear' : 'strike-chip';
    row.textContent = `${combat.strikes.stock[k]} × ${combat.strikes.nameOf(k)}`;
    row.title = `${STRIKES[k].what}, ${STRIKES[k].route.toLowerCase()}`;
    return row;
  });
  el('brief-strikes').replaceChildren(...strikes);
  document.querySelectorAll<HTMLElement>('#nuclear-pills .ac-pill').forEach((p) => p.classList.toggle('active', p.dataset.nuclear === combat.strikes.nuclear));
  el('brief-support').textContent = b.support;
}

/** The four choices of nuclear release, under the strikes in the briefing. */
export function bindNuclearChoice(choose: (level: NuclearLevel) => void): void {
  el('nuclear-pills').replaceChildren(
    ...(Object.keys(NUCLEAR_LEVELS) as NuclearLevel[]).map((id) => {
      const pill = document.createElement('button');
      pill.className = 'ac-pill';
      pill.dataset.nuclear = id;
      pill.textContent = NUCLEAR_LEVELS[id].label;
      pill.title = NUCLEAR_LEVELS[id].summary;
      pill.addEventListener('click', () => choose(id));
      return pill;
    })
  );
}

/** Which strikes the camera shows by itself. */
export function bindShowChoice(choose: (mode: ShowMode) => void, now: ShowMode): void {
  const row = el('show-pills');
  row.replaceChildren(
    ...(Object.keys(SHOW_MODES) as ShowMode[]).map((id) => {
      const pill = document.createElement('button');
      pill.className = id === now ? 'ac-pill active' : 'ac-pill';
      pill.textContent = SHOW_MODES[id].label;
      pill.title = SHOW_MODES[id].summary;
      pill.addEventListener('click', () => {
        for (const p of row.children) p.classList.toggle('active', p === pill);
        choose(id);
      });
      return pill;
    })
  );
}
