import { BLOCS } from '../combat/Blocs';
import { INDO_PAK_MISSIONS } from '../combat/IndoPakMissions';
import { CAMPAIGN_INFO, CAMPAIGNS, DOMAIN_INFO, DOMAINS, FINALE_ID, FRONTS_FOR_FINALE, IndoPakWar, missionFor, REFIT_SORTIES } from '../combat/IndoPakWar';
import { Formation, FORMATION_KINDS, FormationKind, FORMATIONS } from '../data/formations';
import { AIR_BASES, BORDER, DISPUTED, LAND, RIVERS } from '../data/southAsia';
import { readable, squadronsAt, unitsOn } from '../data/units';
import { WAR_PLACES, WarPlaceKind } from '../data/warPlaces';
import { CampaignId, MissionScenario, WarDomain, WarSide, WarTheaterId } from '../types/sim';
import { WAR_THEATERS } from '../world/BattleLayout';
import { THEATERS } from '../world/TheaterWorld';

/** Every front on the big map: its name there, its name in the list, and where the ring and its label go. In the crowded
 * north the ring stands aside, with a line to the place itself. */
const FRONTS: Record<WarTheaterId, { name: string; place: string; ring?: [number, number]; left?: boolean }> = {
  kargil: { name: 'KARGIL', place: 'Kargil', ring: [30, -30] },
  kashmir: { name: 'KASHMIR VALLEY', place: 'Kashmir Valley', ring: [-24, -52], left: true },
  poonch: { name: 'LINE OF CONTROL', place: 'Line of Control', ring: [48, 6] },
  islamabad: { name: 'ISLAMABAD', place: 'Islamabad', ring: [-34, -26], left: true },
  sialkot: { name: 'SIALKOT PLAIN', place: 'Sialkot plain', ring: [40, 14] },
  jhelum: { name: 'JHELUM', place: 'Jhelum', ring: [-52, 6], left: true },
  sutlej: { name: 'SUTLEJ', place: 'Sutlej', ring: [-60, 30], left: true },
  lahore: { name: 'LAHORE FRONT', place: 'Lahore front', ring: [-34, 10], left: true },
  delhi: { name: 'DELHI', place: 'Delhi' },
  thar: { name: 'THAR DESERT', place: 'Thar desert' },
  karachi: { name: 'KARACHI', place: 'Karachi', ring: [30, 26] },
  sircreek: { name: 'SIR CREEK', place: 'Arabian Sea', ring: [-20, 40], left: true },
  mumbai: { name: 'MUMBAI', place: 'Mumbai' },
};
/** Names in the mission titles, which are written in capitals. */
const NAMES = /\b(lahore|srinagar|kargil|mumbai|karachi|islamabad|potohar|control|jhelum)\b/g;
const COLOUR: Record<WarSide, string> = { india: '#ffb066', pakistan: '#6fe0a0' };
/** What the big map can show besides the fronts. */
const LAYERS = [
  ['bases', '▲ AIR BASES'],
  ['places', '□ PORTS, RADARS, DAMS, POWER'],
  ['formations', '⊠ FORMATIONS'],
] as const;
const TABS = ['fronts', 'formations', 'units'] as const;
type Layer = (typeof LAYERS)[number][0];
/** Something on the map that says more about itself under the cursor. */
type Spot = { x: number; y: number; title: string; note: string; colour: string };
const VIEW = { west: 60.5, east: 86, south: 12.5, north: 37.3 };
const SQUEEZE = Math.cos((25.5 * Math.PI) / 180);
const FONT = '"Saira Semi Condensed", "Inter", sans-serif';

const el = (id: string): HTMLElement => document.getElementById(id)!;
const make = (tag: string, cls: string, text = ''): HTMLElement => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};

/** The war as a whole: a map of the subcontinent, the five fronts, and the missions that decide them. */
export class WarRoom {
  public onChooseSide?: (side: WarSide) => void;
  public onBrief?: (missionId: string) => void;
  public onLeave?: () => void;

  private side: WarSide = 'india';
  private picked = INDO_PAK_MISSIONS[0].id;
  private hover: WarTheaterId | null = null;
  private asked = false;
  private readonly layers = new Set<Layer>(['bases', 'places']);
  private tab: (typeof TABS)[number] = 'fronts';
  /** The missions as the country you lead flies them. */
  private missions = INDO_PAK_MISSIONS;
  private things: Spot[] = [];
  private readonly canvas = el('war-map') as HTMLCanvasElement;
  private spots: Array<{ id: WarTheaterId; x: number; y: number; r: number }> = [];

  constructor(private readonly war: IndoPakWar) {
    el('war-brief').addEventListener('click', () => this.onBrief?.(this.picked));
    el('war-layers').replaceChildren(
      ...LAYERS.map(([id, text]) => {
        const b = make('button', 'war-layer', text);
        b.dataset.layer = id;
        b.addEventListener('click', () => {
          if (!this.layers.delete(id)) this.layers.add(id);
          this.refresh();
        });
        return b;
      })
    );
    for (const id of TABS)
      el(`war-tab-${id}`).addEventListener('click', () => {
        this.tab = id;
        // Whoever looks through the formations wants to see where they are.
        if (id === 'formations') this.layers.add('formations');
        this.refresh();
      });
    this.canvas.addEventListener('mouseleave', () => el('war-tip').classList.add('hidden'));
    el('war-leave').addEventListener('click', () => this.onLeave?.());
    el('war-restart').addEventListener('click', () => {
      // The first press only asks.
      if (!this.asked) {
        this.asked = true;
        el('war-restart').textContent = 'PRESS AGAIN TO WIPE THIS WAR';
        return;
      }
      this.war.restart(this.side);
      this.show(this.side);
    });
    this.canvas.addEventListener('mousemove', (e) => {
      const at = this.frontAt(e);
      this.canvas.style.cursor = at ? 'pointer' : 'default';
      this.tip(at ? null : e);
      if (at === this.hover) return;
      this.hover = at;
      this.draw();
    });
    this.canvas.addEventListener('click', (e) => {
      const at = this.frontAt(e);
      if (!at) return;
      const here = this.missions.filter((m) => m.theater === at && this.war.isOpen(this.side, m.id));
      // Pressing the same front again goes through its missions.
      this.pick(here[(here.findIndex((m) => m.id === this.picked) + 1) % here.length].id);
    });
    window.addEventListener('resize', () => this.isOpen() && this.draw());
  }

  public isOpen(): boolean {
    return !el('war-room').classList.contains('hidden');
  }

  public close(): void {
    el('war-room').classList.add('hidden');
  }

  public show(side: WarSide): void {
    this.side = side;
    this.missions = INDO_PAK_MISSIONS.map((m) => missionFor(side, m));
    this.asked = false;
    this.picked = this.war.next(side);
    el('war-room').classList.remove('hidden');
    el('war-restart').textContent = 'START THIS WAR AGAIN';
    el('war-sides').replaceChildren(
      ...(['india', 'pakistan'] as const).map((id) => {
        const b = make('button', `war-side ${id === side ? 'active' : ''}`, `LEAD ${BLOCS[id].name}`);
        b.style.setProperty('--side', COLOUR[id]);
        b.addEventListener('click', () => this.onChooseSide?.(id));
        return b;
      })
    );
    this.refresh();
  }

  private pick(id: string): void {
    this.picked = id;
    this.refresh();
  }

  private refresh(): void {
    const { war, side } = this;
    const held = war.frontsHeld(side);
    const r = war.of(side);
    el('war-state').textContent = war.isOver(side)
      ? 'THE WAR IS OVER. BOTH SIDES HAVE SIGNED A CEASEFIRE, AND YOURS SPOKE FIRST.'
      : held >= FRONTS_FOR_FINALE
        ? `${held} OF 5 FRONTS HELD. THE LAST BATTLE IS OPEN.`
        : `${held} OF 5 FRONTS HELD. THE LAST BATTLE OPENS AT ${FRONTS_FOR_FINALE}.`;
    el('war-tally').textContent = `${r.sorties} ${r.sorties === 1 ? 'SORTIE' : 'SORTIES'} FLOWN${r.setbacks ? `. AFTER YOUR LAST DEFEAT THE ENEMY SENDS ${r.setbacks} MORE ${r.setbacks === 1 ? 'FIGHTER' : 'FIGHTERS'}` : ''}`;
    for (const id of TABS) el(`war-tab-${id}`).classList.toggle('active', id === this.tab);
    document.querySelectorAll<HTMLElement>('#war-layers .war-layer').forEach((b) => {
      const on = this.layers.has(b.dataset.layer as Layer);
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    el('war-domains').replaceChildren(
      ...(this.tab === 'fronts' ? DOMAINS.map((d) => this.domainRow(d)) : this.tab === 'units' ? this.unitRows() : [make('p', 'war-commit-note', war.hasWon(side, 'corps') ? 'One formation fights along on every sortie.' : `One formation fights along on every sortie. After a defeat it rests for ${REFIT_SORTIES}.`), ...FORMATIONS.filter((f) => f.side === side).map((f) => this.formationRow(f))])
    );
    el('war-missions').replaceChildren(...CAMPAIGNS.flatMap((c) => [this.campaignRow(c), ...this.missions.filter((m) => m.campaign === c).map((m) => this.missionRow(m))]));
    this.draw();
  }

  private domainRow(d: WarDomain): HTMLElement {
    const { won, needed } = this.war.progress(this.side, d);
    const held = won >= needed;
    const row = make('div', `war-domain ${held ? 'held' : ''}`);
    const head = make('div', 'war-domain-head');
    head.append(make('span', '', DOMAIN_INFO[d].name), make('span', 'war-domain-count', held ? 'HELD' : `${won} OF ${needed}`));
    const track = make('div', 'war-track');
    track.append(...Array.from({ length: needed }, (_, i) => make('i', i < won ? 'on' : '')));
    row.append(head, track, make('p', '', DOMAIN_INFO[d].reward));
    return row;
  }

  /** A formation of the side you lead. Pressing it commits it, pressing again sends it home. */
  private formationRow(f: Formation): HTMLElement {
    const rest = this.war.restsFor(this.side, f.id);
    const chosen = this.war.committed(this.side)?.id === f.id;
    const row = make('button', `war-formation ${chosen ? 'active' : ''}`) as HTMLButtonElement;
    row.disabled = rest > 0;
    row.setAttribute('aria-pressed', String(chosen));
    const head = make('span', 'war-formation-head');
    head.append(make('b', '', f.name), make('span', 'war-domain-count', chosen ? 'COMMITTED' : rest ? `RESTS FOR ${rest}` : ''));
    row.append(head, make('small', '', `${f.seat ? `${f.seat.name}. ` : ''}${f.parts}`), make('small', 'war-formation-effect', `${FORMATION_KINDS[f.kind].effect}${FORMATION_KINDS[f.kind].land ? ', on land' : ''}`));
    row.addEventListener('click', () => {
      this.war.commit(this.side, chosen ? null : f.id);
      this.refresh();
    });
    return row;
  }

  /** The regiments, squadrons and ships that both sides can send to the front of the picked mission. */
  private unitRows(): HTMLElement[] {
    const front = this.missions.find((m) => m.id === this.picked)?.theater as WarTheaterId;
    const rows = [make('p', 'war-commit-note', `${FRONTS[front].name}. The units and their equipment are real. Which regiment stands on this front is the game's choice, and so is the tank of a Pakistani regiment.`)];
    for (const side of [this.side, this.side === 'india' ? 'pakistan' : 'india'] as WarSide[])
      for (const [arm, title] of [['armour', 'ARMOUR AND CAVALRY'], ['navy', 'NAVY'], ['missile', 'MISSILES'], ['air', 'AIR SQUADRONS']] as const) {
        const units = unitsOn(side, front, arm);
        if (!units.length) continue;
        const row = make('div', 'war-units');
        row.style.setProperty('--side', COLOUR[side]);
        row.append(make('b', '', `${BLOCS[side].name}: ${title}`));
        for (const kit of new Set(units.map((u) => u.with))) {
          const line = make('small', '');
          const names = units.filter((u) => u.with === kit).map((u) => readable(u.name) + (u.base ? ` (${readable(u.base)})` : ''));
          line.append(make('em', '', kit), `: ${names.join(', ')}`);
          row.append(line);
        }
        rows.push(row);
      }
    return rows;
  }

  /** Name and note of whatever lies under the cursor. */
  private tip(e: MouseEvent | null): void {
    const tip = el('war-tip');
    const box = this.canvas.getBoundingClientRect();
    const k = this.canvas.width / box.width;
    const near = e && this.things.map((t) => ({ t, d: Math.hypot(t.x / k - (e.clientX - box.left), t.y / k - (e.clientY - box.top)) })).filter((q) => q.d < 11).sort((a, b) => a.d - b.d).slice(0, 3);
    tip.classList.toggle('hidden', !near?.length);
    if (!near?.length) return;
    tip.replaceChildren(
      ...near.map(({ t }) => {
        const p = make('p', '');
        const b = make('b', '', t.title);
        b.style.color = t.colour;
        p.append(b, make('span', '', t.note));
        return p;
      })
    );
    const { x, y } = near[0].t;
    tip.style.left = `${Math.min(x / k + 12, box.width - 250)}px`;
    tip.style.top = `${y / k + 12}px`;
  }

  /** The heading of a chapter, with what winning all of it brings. */
  private campaignRow(c: CampaignId): HTMLElement {
    const all = this.missions.filter((m) => m.campaign === c);
    const won = all.filter((m) => this.war.of(this.side).won.includes(m.id)).length;
    const row = make('div', `war-campaign ${won === all.length ? 'won' : ''}`);
    const head = make('div', 'war-campaign-head');
    head.append(make('span', '', CAMPAIGN_INFO[c].name), make('span', 'war-domain-count', won === all.length ? 'WON' : `${won} OF ${all.length}`));
    row.append(head, make('p', '', CAMPAIGN_INFO[c].reward));
    return row;
  }

  private missionRow(m: MissionScenario): HTMLElement {
    const open = this.war.isOpen(this.side, m.id);
    const won = this.war.of(this.side).won.includes(m.id);
    const row = make('button', `war-mission ${m.id === this.picked ? 'active' : ''} ${won ? 'won' : ''}`) as HTMLButtonElement;
    row.disabled = !open;
    const text = make('span', 'war-mission-text');
    const what = m.title.split(' // ')[1].toLowerCase().replace(NAMES, (n) => n[0].toUpperCase() + n.slice(1));
    const place = FRONTS[m.theater as WarTheaterId].place;
    const line = `${what[0].toUpperCase()}${what.slice(1)}${what.toLowerCase().includes(place.toLowerCase()) ? '' : `, ${place}`}`;
    text.append(make('b', '', m.title.split(' // ')[0]), make('small', '', open ? line : `Hold ${FRONTS_FOR_FINALE} fronts to open it`));
    row.append(make('span', 'war-mission-domain', m.domain === 'all' ? 'ALL' : DOMAIN_INFO[m.domain as WarDomain].name.split(' ')[0]), text, make('span', 'war-mission-mark', won ? 'WON' : open ? '' : 'LOCKED'));
    row.addEventListener('click', () => this.pick(m.id));
    row.addEventListener('dblclick', () => this.onBrief?.(m.id));
    return row;
  }

  private frontAt(e: MouseEvent): WarTheaterId | null {
    const box = this.canvas.getBoundingClientRect();
    const k = this.canvas.width / box.width;
    const [x, y] = [(e.clientX - box.left) * k, (e.clientY - box.top) * k];
    return this.spots.find((s) => Math.hypot(s.x - x, s.y - y) < s.r)?.id ?? null;
  }

  private draw(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const [w, h] = [Math.round(this.canvas.clientWidth * dpr), Math.round(this.canvas.clientHeight * dpr)];
    if (!w || !h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    const ctx = this.canvas.getContext('2d')!;
    const k = Math.min(w / ((VIEW.east - VIEW.west) * SQUEEZE), h / (VIEW.north - VIEW.south));
    // The land is cut off at 58 degrees east, so a wide window shows more of the east instead.
    const x0 = Math.min(w / 2 - ((VIEW.east + VIEW.west) / 2) * SQUEEZE * k, -58 * SQUEEZE * k);
    const y0 = h / 2 + ((VIEW.north + VIEW.south) / 2) * k;
    const at = (lon: number, lat: number): [number, number] => [x0 + lon * SQUEEZE * k, y0 - lat * k];
    const trace = (p: number[]): void => {
      for (let i = 0; i < p.length; i += 2) {
        const [x, y] = at(p[i], p[i + 1]);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
    };
    const lines = (all: number[][], colour: string, width: number, dash: number[] = []): void => {
      ctx.beginPath();
      all.forEach(trace);
      ctx.setLineDash(dash.map((d) => d * dpr));
      ctx.strokeStyle = colour;
      ctx.lineWidth = width * dpr;
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const write = (text: string, x: number, y: number, colour: string, px: number, weight = 600, align: CanvasTextAlign = 'left'): void => {
      ctx.font = `${weight} ${px * dpr}px ${FONT}`;
      ctx.textAlign = align;
      ctx.lineWidth = 3 * dpr;
      ctx.strokeStyle = 'rgba(4, 12, 20, 0.85)';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = colour;
      ctx.fillText(text, x, y);
    };
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#071521';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    for (let lon = 55; lon <= 100; lon += 5) trace([lon, 0, lon, 45]);
    for (let lat = 5; lat <= 40; lat += 5) trace([40, lat, 110, lat]);
    ctx.strokeStyle = 'rgba(143, 216, 255, 0.07)';
    ctx.lineWidth = dpr;
    ctx.stroke();
    for (const [who, fill, edge] of [['others', '#101f2a', 'rgba(143, 216, 255, 0.12)'], ['india', '#33281d', 'rgba(255, 176, 102, 0.4)'], ['pakistan', '#17332a', 'rgba(111, 224, 160, 0.4)']] as const) {
      ctx.beginPath();
      for (const p of LAND[who]) {
        trace(p);
        ctx.closePath();
      }
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = dpr;
      ctx.stroke();
    }
    lines(RIVERS, 'rgba(98, 160, 200, 0.35)', 1);
    lines(BORDER, 'rgba(255, 240, 220, 0.85)', 1.6);
    lines(DISPUTED, 'rgba(255, 240, 220, 0.85)', 1.6, [2, 4]);
    write('INDIA', ...at(79, 20.6), 'rgba(255, 176, 102, 0.55)', 22, 700, 'center');
    write('PAKISTAN', ...at(64.6, 27.9), 'rgba(111, 224, 160, 0.55)', 18, 700, 'center');
    write('ARABIAN SEA', ...at(65.4, 18.6), 'rgba(143, 216, 255, 0.4)', 14, 600, 'center');

    this.things = [];
    const names: Array<Spot & { always: boolean }> = [];
    const mark = (x: number, y: number, title: string, note: string, side: WarSide, label = title, always = false): void => {
      const spot = { x, y, title, note, colour: COLOUR[side] };
      this.things.push(spot);
      if (label) names.push({ ...spot, title: label, always });
    };
    if (this.layers.has('bases'))
      for (const b of AIR_BASES) {
        const [x, y] = at(b.lon, b.lat);
        ctx.fillStyle = COLOUR[b.side];
        ctx.beginPath();
        ctx.moveTo(x, y - 4 * dpr);
        ctx.lineTo(x + 3.6 * dpr, y + 3 * dpr);
        ctx.lineTo(x - 3.6 * dpr, y + 3 * dpr);
        ctx.fill();
        mark(x, y, b.name.toUpperCase(), ['Air base', ...squadronsAt(b.side, b.name.toUpperCase()).map((u) => `${readable(u.name)}, ${u.with}`)].join('. '), b.side, '');
      }
    if (this.layers.has('places'))
      for (const p of WAR_PLACES) {
        const [x, y] = at(p.lon, p.lat);
        this.symbol(ctx, p.kind, x, y, dpr, COLOUR[p.side]);
        mark(x, y, p.name, `${p.note}, position rounded`, p.side);
      }
    const ours = this.war.committed(this.side)?.id;
    if (this.layers.has('formations'))
      for (const f of FORMATIONS) {
        if (!f.seat) continue;
        const [x, y] = at(f.seat.lon, f.seat.lat);
        this.unit(ctx, f.kind, x, y, dpr, COLOUR[f.side], f.id === ours);
        mark(x, y, f.name, `${f.seat.name}, ${FORMATION_KINDS[f.kind].label.toLowerCase()}. ${f.parts}`, f.side, f.name.split(' CORPS')[0] + (f.name.includes(' CORPS') ? ' CORPS' : ''), f.id === ours);
      }

    const won = this.war.of(this.side).won;
    const target = this.missions.find((m) => m.id === this.picked)!.theater;
    this.spots = [];
    const taken: Array<[number, number, number, number]> = [];
    for (const id of WAR_THEATERS) {
      const front = FRONTS[id];
      const [px, py] = at(THEATERS[id].longitudeDeg, THEATERS[id].latitudeDeg);
      const [x, y] = [px + (front.ring?.[0] ?? 0) * dpr, py + (front.ring?.[1] ?? 0) * dpr];
      const here = this.missions.filter((m) => m.theater === id);
      const active = id === target;
      const r = 13 * dpr;
      if (front.ring) {
        const far = Math.hypot(x - px, y - py);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x + ((px - x) / far) * r, y + ((py - y) / far) * r);
        ctx.strokeStyle = 'rgba(255, 196, 196, 0.7)';
        ctx.lineWidth = 1.2 * dpr;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, py, 2.4 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = '#ffc4c4';
        ctx.fill();
      }
      // The ring has one piece for each mission, bright once it is won.
      here.forEach((m, i) => {
        const a = -Math.PI / 2 + (i / here.length) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x, y, r, a + 0.12, a + (Math.PI * 2) / here.length - 0.12);
        ctx.strokeStyle = won.includes(m.id) ? '#b9ffd8' : active || id === this.hover ? '#ffffff' : 'rgba(255, 106, 111, 0.95)';
        ctx.lineWidth = (active ? 4 : 2.6) * dpr;
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.arc(x, y, (active ? 5 : 3.5) * dpr, 0, Math.PI * 2);
      ctx.fillStyle = active ? '#ffffff' : '#ff6a6f';
      ctx.fill();
      const name = `${front.name}  ${here.filter((m) => won.includes(m.id)).length}/${here.length}`;
      write(name, x + (front.left ? -19 : 19) * dpr, y + 4 * dpr, active ? '#ffffff' : '#ffc4c4', 12.5, 700, front.left ? 'right' : 'left');
      this.spots.push({ id, x, y, r: 19 * dpr });
      const wide = ctx.measureText(name).width;
      taken.push([x - r - 3 * dpr, y - r - 3 * dpr, 2 * r + 6 * dpr, 2 * r + 6 * dpr], [front.left ? x - 19 * dpr - wide : x + 19 * dpr, y - 9 * dpr, wide, 15 * dpr]);
    }

    // The other names go where there is room. Every one of them can be read under the cursor.
    for (const n of names.sort((a, b) => Number(b.always) - Number(a.always))) {
      ctx.font = `500 ${10 * dpr}px ${FONT}`;
      const wide = ctx.measureText(n.title).width;
      const box = [[9 * dpr, 4 * dpr], [-9 * dpr - wide, 4 * dpr], [-wide / 2, 17 * dpr], [-wide / 2, -9 * dpr]]
        .map(([ox, oy]): [number, number, number, number] => [n.x + ox, n.y + oy - 9 * dpr, wide, 12 * dpr])
        // A little air on both sides, or two names read as one.
        .find((q) => q[0] > 2 && q[0] + q[2] < w - 2 && !taken.some((t) => q[0] < t[0] + t[2] + 8 * dpr && t[0] < q[0] + q[2] + 8 * dpr && q[1] < t[1] + t[3] && t[1] < q[1] + q[3]) && !this.things.some((t) => (t.x !== n.x || t.y !== n.y) && t.x > q[0] - 3 * dpr && t.x < q[0] + q[2] + 3 * dpr && t.y > q[1] - 3 * dpr && t.y < q[1] + q[3] + 3 * dpr));
      if (!box) continue;
      taken.push(box);
      write(n.title, box[0], box[1] + 9 * dpr, n.always ? '#ffffff' : 'rgba(238, 248, 255, 0.72)', 10, n.always ? 700 : 500);
    }
  }

  private symbol(ctx: CanvasRenderingContext2D, kind: WarPlaceKind, x: number, y: number, dpr: number, colour: string): void {
    const s = 4 * dpr;
    ctx.strokeStyle = ctx.fillStyle = colour;
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    if (kind === 'port') ctx.rect(x - s * 0.9, y - s * 0.9, s * 1.8, s * 1.8);
    else if (kind === 'space') ctx.arc(x, y, s * 1.1, 0, Math.PI * 2);
    else if (kind === 'radar') {
      // A dish on its mast.
      ctx.arc(x, y - s * 0.5, s, 0.1 * Math.PI, 1.1 * Math.PI);
      ctx.closePath();
      ctx.moveTo(x, y + s * 0.5);
      ctx.lineTo(x, y + s * 1.3);
    } else if (kind === 'dam') {
      ctx.arc(x, y + s * 1.4, s * 1.8, 1.2 * Math.PI, 1.8 * Math.PI);
      ctx.moveTo(x - s * 1.4, y + s * 1.1);
      ctx.lineTo(x + s * 1.4, y + s * 1.1);
    } else if (kind === 'power') {
      ctx.moveTo(x + s * 0.4, y - s * 1.3);
      ctx.lineTo(x - s * 0.7, y + s * 0.2);
      ctx.lineTo(x + s * 0.7, y - s * 0.1);
      ctx.lineTo(x - s * 0.4, y + s * 1.3);
    } else {
      ctx.moveTo(x, y - s * 1.3);
      ctx.lineTo(x + s, y + s * 0.4);
      ctx.arc(x, y + s * 0.4, s, 0, Math.PI);
      ctx.closePath();
    }
    ctx.stroke();
  }

  /** A formation in the manner of a staff map: a box, crossed for infantry, with an oval for tanks. */
  private unit(ctx: CanvasRenderingContext2D, kind: FormationKind, x: number, y: number, dpr: number, colour: string, chosen: boolean): void {
    const [a, b] = [7 * dpr, 4.6 * dpr];
    ctx.fillStyle = chosen ? '#ffffff' : 'rgba(4, 12, 20, 0.88)';
    ctx.strokeStyle = chosen ? '#0a1a26' : colour;
    ctx.lineWidth = 1.4 * dpr;
    ctx.fillRect(x - a, y - b, 2 * a, 2 * b);
    ctx.beginPath();
    ctx.rect(x - a, y - b, 2 * a, 2 * b);
    if (kind === 'strike' || kind === 'armour') {
      ctx.moveTo(x + a * 0.65, y);
      ctx.ellipse(x, y, a * 0.65, b * 0.55, 0, 0, Math.PI * 2);
    }
    if (kind !== 'armour') {
      ctx.moveTo(x - a, y - b);
      ctx.lineTo(x + a, y + b);
      ctx.moveTo(x + a, y - b);
      ctx.lineTo(x - a, y + b);
    }
    ctx.stroke();
  }
}
