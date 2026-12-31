import { StrikeId, StructureType, VectorEntity } from '../types/sim';
import { EW_CALLSIGN, hiddenUnderwater } from './WarForces';
import { STRIKE_IDS } from './StrikeCommand';
import type { TacticalDirector } from './TacticalDirector';

/** Who sees, who decides, who shoots, and who keeps them running. */
export type NodeRole = 'see' | 'decide' | 'shoot' | 'supply';
export type NodeState = 'up' | 'weak' | 'down';

export interface NetNode {
  id: string;
  side: 'own' | 'foe';
  role: NodeRole;
  name: string;
  /** How many of a group are left, or what it is doing right now. */
  detail: string;
  state: NodeState;
  /** What it does, and what its side has lost or would lose with it. */
  does: string;
  loss: string;
  /** What a strike on it would be aimed at. */
  aimId: string | null;
  /** Members that shows how much of a group is left. */
  left: number;
  of: number;
}

export interface NetEdge {
  from: string;
  to: string;
  /** What travels along it. */
  carries: string;
  state: 'live' | 'weak' | 'cut';
}

export interface NetworkPicture {
  nodes: NetNode[];
  edges: NetEdge[];
}

interface Group {
  id: string;
  side: 'own' | 'foe';
  role: NodeRole;
  name: string;
  does: string;
  loss: string;
  /** The group is named after its own type when it has a single member. */
  is: (v: VectorEntity) => boolean;
  building?: StructureType;
}

const at = (type: StructureType) => (v: VectorEntity): boolean => v.structure === type;

const GROUPS: Group[] = [
  { id: 'ewr', side: 'foe', role: 'see', name: 'Early warning radar', does: 'Sees you from 45 km and sends fighters towards you.', loss: 'Their fighters no longer know where you are.', is: at('radar'), building: 'radar' },
  { id: 'eyes', side: 'foe', role: 'see', name: 'Radar plane', does: 'Looks down into every valley and guides their fighters.', loss: 'Low flying hides you again.', is: (v) => v.kind === 'awacs' && !v.ewJammingActive },
  { id: 'uplink', side: 'foe', role: 'see', name: 'Satellite station', does: 'Receives the pictures of their spy satellite, and jams your satellites.', loss: 'Their satellites are blind for good, and the jamming of yours stops.', is: at('uplink'), building: 'uplink' },
  { id: 'c2', side: 'foe', role: 'decide', name: 'Command radar', does: 'Joins all batteries into one picture.', loss: 'Every battery is on its own: shorter reach, slower fire.', is: (v) => v.ncwNodeRole === 'iads_c2' },
  { id: 'command', side: 'foe', role: 'decide', name: 'Command centre', does: 'Gives every battery and fighter its orders.', loss: 'Every battery is on its own: shorter reach, slower fire.', is: at('command'), building: 'command' },
  { id: 'sams', side: 'foe', role: 'shoot', name: 'Missile batteries', does: 'Shoot at you, and at your cruise missiles and bombers.', loss: 'The sky over their base is open.', is: (v) => v.kind === 'sam' && !v.isNaval },
  { id: 'shorad', side: 'foe', role: 'shoot', name: 'Short-range defence', does: 'Guards columns and bases against low fliers.', loss: 'You can attack from low down.', is: (v) => v.kind === 'shorad' || v.kind === 'aaa' || v.kind === 'manpad' },
  { id: 'fighters', side: 'foe', role: 'shoot', name: 'Fighters', does: 'Come for you, or for your base.', loss: 'The air is yours until the next wave.', is: (v) => v.kind === 'fighter' },
  { id: 'ships', side: 'foe', role: 'shoot', name: 'Warships', does: 'Fire long-range missiles with their own radars.', loss: 'The sea is yours.', is: (v) => Boolean(v.isNaval) },
  { id: 'rockets', side: 'foe', role: 'shoot', name: 'Ballistic missiles', does: 'Bombard your base from far away.', loss: 'Your base is safe from them.', is: (v) => v.kind === 'ballistic' },
  { id: 'silo', side: 'foe', role: 'shoot', name: 'Missile silo', does: 'Holds a missile that can end the war.', loss: 'That missile will never fly.', is: at('silo'), building: 'silo' },
  { id: 'jammers', side: 'foe', role: 'shoot', name: 'Jammers', does: 'Fill your radar with noise.', loss: 'Your radar sees its full range again.', is: (v) => Boolean(v.ewJammingActive) && v.kind !== 'fighter' },
  { id: 'power', side: 'foe', role: 'supply', name: 'Power station', does: 'Feeds the radars of all land batteries.', loss: 'Their radars reach a quarter less far.', is: at('power'), building: 'power' },
  { id: 'ammo', side: 'foe', role: 'supply', name: 'Ammunition store', does: 'Fills the launchers.', loss: 'Their batteries have half their missiles left.', is: at('ammo'), building: 'ammo' },
  { id: 'fuel', side: 'foe', role: 'supply', name: 'Fuel depot', does: 'Fuels their jets.', loss: 'One fighter fewer in every wave.', is: at('fuel'), building: 'fuel' },
  { id: 'refinery', side: 'foe', role: 'supply', name: 'Oil refinery', does: 'Makes the fuel for their air force.', loss: 'One fighter fewer in every wave.', is: at('refinery'), building: 'refinery' },
  { id: 'hangar', side: 'foe', role: 'supply', name: 'Hangars', does: 'Shelter the next wave.', loss: 'One fighter fewer in every wave.', is: at('hangar'), building: 'hangar' },
  { id: 'tower', side: 'foe', role: 'supply', name: 'Control tower', does: 'Sends the jets off in order.', loss: 'One fighter fewer in every wave.', is: at('tower'), building: 'tower' },
  { id: 'underground', side: 'foe', role: 'supply', name: 'Underground complex', does: 'Hides what they do not want you to hit. Only a bunker buster reaches it.', loss: 'The mountain has fallen in on them.', is: at('underground'), building: 'underground' },

  { id: 'awacs', side: 'own', role: 'see', name: 'Radar plane', does: 'Shows you every aircraft for hundreds of kilometres.', loss: 'You see only what your own radar sees.', is: (v) => v.ncwNodeRole === 'awacs' },
  { id: 'noise', side: 'own', role: 'shoot', name: 'Jamming plane', does: 'Fills the radars of their batteries with noise, so that they reach less far.', loss: 'Their batteries see their full range again.', is: (v) => v.callsign === EW_CALLSIGN && Boolean(v.ewJammingActive) },
  { id: 'ears', side: 'own', role: 'see', name: 'Listening plane', does: 'Hears every radar that is switched on, even behind a hill.', loss: 'You hear only the radars in your own line of sight.', is: (v) => v.callsign === EW_CALLSIGN && !v.ewJammingActive },
  { id: 'jtac', side: 'own', role: 'see', name: 'Forward observer', does: 'Finds ground targets and marks them with a laser.', loss: 'You have to find and mark ground targets yourself.', is: (v) => v.ncwNodeRole === 'jtac' },
  { id: 'patriot', side: 'own', role: 'shoot', name: 'Air defence battery', does: 'Shoots down missiles and jets that come for your base.', loss: 'Your base has no shield.', is: (v) => v.ncwNodeRole === 'friendly_sam' },
  { id: 'fleet', side: 'own', role: 'shoot', name: 'Fleet', does: 'Launches cruise missiles and guards the carrier.', loss: 'Strikes have to come from land.', is: (v) => Boolean(v.isNaval) },
];

/** Never proposes a nuclear weapon. */
const PREFER: Partial<Record<string, StrikeId[]>> = {
  underground: ['buster'],
  command: ['buster', 'ballistic', 'cruise'],
  silo: ['buster', 'ballistic', 'cruise'],
};
const USUAL: StrikeId[] = ['cruise', 'subcruise', 'ballistic', 'antiship', 'torpedo', 'longsam', 'asat', 'buster'];

/** Both sides as networks: who tells whom what, and which connections are broken. */
export class BattleNetwork {
  /** The most of each group ever seen in this mission. */
  private readonly most = new Map<string, number>();

  constructor(private readonly d: TacticalDirector) {}

  public reset(): void {
    this.most.clear();
  }

  public picture(): NetworkPicture {
    const d = this.d;
    const nodes = new Map<string, NetNode>();
    const add = (n: NetNode): void => void nodes.set(n.id, n);
    for (const g of GROUPS) {
      const members = d.vectors.filter((v) => v.alive && v.faction === (g.side === 'own' ? 'friendly' : 'hostile') && !hiddenUnderwater(v) && g.is(v));
      const lost = g.building ? d.structures.isLost(g.building) : false;
      const of = Math.max(this.most.get(g.id) ?? 0, members.length, lost ? 1 : 0);
      this.most.set(g.id, of);
      if (!of) continue;
      const n = members.length;
      const single = of === 1 && members[0] && !g.building;
      add({
        id: g.id, side: g.side, role: g.role, does: g.does, loss: g.loss, left: n, of,
        name: single ? members[0].typeLabel.replace(/ \(.*\)/, '') : g.name,
        detail: n === 0 ? 'Destroyed' : of > 1 ? `${n} of ${of} left` : single ? g.name : 'Working',
        state: n === 0 ? 'down' : n < of ? 'weak' : 'up',
        aimId: g.side === 'foe' ? (members[0]?.id ?? null) : null,
      });
    }
    for (const s of d.space.satellites) {
      const dead = !Number.isFinite(s.deniedSec);
      const over = d.space.isOverhead(s);
      const foe = s.side === 'hostile';
      const text: Record<typeof s.role, [string, string, string]> = {
        ISR: ['Spy satellite', 'Photographs the ground each time it passes and passes on what stands there.', foe ? 'They no longer get your position from orbit.' : 'No more target photographs.'],
        SBIRS: ['Missile warning', 'Sees the flame of every missile launch.', 'You are warned later of missiles.'],
        GNSS: ['Navigation', 'Guides your satellite bombs to within three metres.', 'Satellite bombs miss by 70 metres.'],
        SATCOM: ['Data relay', 'Carries the picture of the radar plane beyond the horizon.', 'Far from the radar plane you lose its picture.'],
      };
      add({
        id: s.id, side: foe ? 'foe' : 'own', role: 'see', name: s.role === 'ISR' && d.space.satellites.some((o) => o !== s && o.side === s.side && o.role === 'ISR') ? s.name : text[s.role][0], does: `${s.name}. ${text[s.role][1]}`, loss: text[s.role][2], left: dead ? 0 : 1, of: 1,
        detail: dead ? 'Destroyed' : s.deniedSec > 0 ? `Jammed, ${Math.ceil(s.deniedSec)} s` : over ? 'Overhead' : `Back in ${Math.round(d.space.secondsToPass(s))} s`,
        state: dead ? 'down' : s.deniedSec > 0 || !over ? 'weak' : 'up',
        aimId: foe && !dead ? s.id : null,
      });
    }
    d.radar.ground.forEach((g, i) => {
      const up = !g.battery || d.radar.batteryUp;
      add({
        id: `gradar${i}`, side: 'own', role: 'see', name: g.name, does: `${g.what}, with a published range of ${g.km} km. ${g.echo < 0.2 ? 'Long waves find small echoes from further away.' : 'Sees whatever flies above the hills near your base.'}`,
        loss: g.battery ? 'Its picture is gone together with the battery.' : '', detail: up ? 'Shares its picture' : 'Destroyed', state: up ? 'up' : 'down', aimId: null, left: up ? 1 : 0, of: 1,
      });
    });
    add({ id: 'you', side: 'own', role: 'decide', name: d.playerSpec.shortName, detail: 'You', state: d.playerDown ? 'down' : d.playerRadarJammedLevel > 0.35 ? 'weak' : 'up', does: 'Everything they see ends up on your displays.', loss: '', aimId: null, left: 1, of: 1 });
    add({ id: 'strike', side: 'own', role: 'shoot', name: 'Strike command', detail: `${STRIKE_IDS.reduce((n, k) => n + d.strikes.stock[k], 0)} strikes ready`, state: STRIKE_IDS.some((k) => d.strikes.stock[k] > 0) ? 'up' : 'down', does: 'Fires what you order with [0].', loss: 'Nothing left to order.', aimId: null, left: 1, of: 1 });

    const edges: NetEdge[] = [];
    const link = (from: string, to: string, carries: string, live = true, weak = false): void => {
      const a = nodes.get(from);
      const b = nodes.get(to);
      if (!a || !b) return;
      const cut = !live || a.state === 'down' || b.state === 'down';
      edges.push({ from, to, carries, state: cut ? 'cut' : weak || a.state === 'weak' ? 'weak' : 'live' });
    };
    const linked = d.hostileIadsLinked;
    const spy = d.space.satellites.find((s) => s.side === 'hostile');
    if (spy) link(spy.id, nodes.has('uplink') ? 'uplink' : 'c2', 'photographs');
    link('uplink', 'command', 'photographs');
    link('ewr', 'command', 'radar picture');
    link('eyes', 'command', 'radar picture');
    link('eyes', 'fighters', 'targets');
    link('ewr', 'fighters', 'targets');
    link('command', 'c2', 'orders', linked);
    for (const to of ['sams', 'shorad', 'fighters', 'jammers']) link('c2', to, 'targets', linked);
    for (const to of ['ships', 'rockets', 'silo']) link('command', to, 'orders');
    link('power', 'sams', 'electricity');
    link('power', 'c2', 'electricity');
    link('ammo', 'sams', 'missiles');
    for (const from of ['fuel', 'refinery', 'hangar', 'tower']) link(from, 'fighters', from === 'fuel' || from === 'refinery' ? 'fuel' : 'jets');

    const relay = d.space.satellites.find((s) => s.role === 'SATCOM' && s.side === 'friendly');
    if (relay) link('awacs', relay.id, 'radar picture');
    if (relay) link(relay.id, 'you', 'radar picture', d.friendlyAwacsOnline);
    link('jtac', 'you', 'laser marks', d.friendlyJtacOnline);
    for (const s of d.space.satellites) if (s.side === 'friendly' && s.role !== 'SATCOM') link(s.id, 'you', s.role === 'GNSS' ? 'position' : s.role === 'SBIRS' ? 'launch warnings' : 'photographs');
    d.radar.ground.forEach((g, i) => {
      link(`gradar${i}`, 'you', 'radar picture');
      link(`gradar${i}`, 'patriot', 'targets');
    });
    link('you', 'strike', 'orders');
    link('awacs', 'patriot', 'targets');
    link('awacs', 'fleet', 'targets');
    return { nodes: [...nodes.values()], edges };
  }

  /** What the player's strikes could do to a node: the weapon to use, or null. */
  public weaponFor(node: NetNode): StrikeId | null {
    if (!node.aimId) return null;
    const s = this.d.strikes;
    return [...(PREFER[node.id] ?? []), ...USUAL].find((k) => s.stock[k] > 0 && ((k !== 'cruise' && k !== 'subcruise') || node.id !== 'underground') && s.targets(k).some((t) => t.id === node.aimId)) ?? null;
  }
}
