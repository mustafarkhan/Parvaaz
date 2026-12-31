import * as THREE from 'three';
import { STRIKES } from '../combat/StrikeCommand';
import type { TacticalDirector } from '../combat/TacticalDirector';
import { hiddenUnderwater } from '../combat/WarForces';
import { FlightState, StructureType, TheaterId, VectorEntity } from '../types/sim';
import { FRONT_LINE } from '../data/frontLine';
import { WAR_TOWNS } from '../data/warTowns';
import { MONUMENTS } from '../data/monuments';
import { AIRPORT_CODES, isSeaTheater, isWarTheater, type BattleLayout } from '../world/BattleLayout';
import { getRealTerrain } from '../world/RealTerrain';
import { REAL_TERRAIN_SIZE_M } from '../world/TerrainGrid';
import { sampleTheaterTerrainHeight, THEATERS } from '../world/TheaterWorld';

/** A unit's name without its brackets, cut after a whole word where it is long. */
const shortLabel = (name: string): string => name.replace(/ \(.*\)/, '').replace(/^(.{8,23}\S)\s.*$/, (all, head: string) => (all.length > 24 ? head : all));

/** A window onto the theatre, north up. */
export interface MapView {
  x: number;
  y: number;
  w: number;
  h: number;
  /** World point in the middle, and metres from left to right. */
  cx: number;
  cz: number;
  spanM: number;
}

const FONT = '"Saira Semi Condensed", "Inter", -apple-system, sans-serif';
const PX = 1024;
const FRIEND = '#7fd4ff';
const FOE = '#ff6a6f';
const SITE_LABEL: Partial<Record<StructureType, string>> = { command: 'COMMAND', power: 'POWER', refinery: 'REFINERY', silo: 'SILO', uplink: 'SAT STATION', underground: 'UNDERGROUND' };

/** The chart used by the briefing, the hangar and the display in flight: satellite picture, relief, bases, forces and strikes. */
export class TheatreMap {
  private readonly charts = new Map<string, HTMLCanvasElement>();

  /** Shows both sides' bases with a margin around them. */
  public fit(layout: BattleLayout, x: number, y: number, w: number, h: number): MapView {
    const pts = [layout.home, ...(layout.homeAfar ? [] : [layout.homeBase]), layout.enemyFrom, ...layout.sites];
    const xs = pts.map((p) => p.x);
    const zs = pts.map((p) => p.z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const spanM = Math.max(x1 - x0 + 12000, ((z1 - z0 + 11000) * w) / h);
    // Slides back over the measured ground where it is wide enough to fill the frame.
    const slide = (mid: number, span: number): number => {
      const room = Math.max(0, (REAL_TERRAIN_SIZE_M - span) / 2);
      return THREE.MathUtils.clamp(mid, -room, room);
    };
    return { x, y, w, h, cx: slide((x0 + x1) / 2, spanM), cz: slide((z0 + z1) / 2, (spanM * h) / w), spanM };
  }

  public toMap(v: MapView, wx: number, wz: number): { x: number; y: number } {
    const k = v.w / v.spanM;
    return { x: v.x + v.w / 2 + (wx - v.cx) * k, y: v.y + v.h / 2 + (wz - v.cz) * k };
  }

  public toWorld(v: MapView, px: number, py: number): { x: number; z: number } {
    const k = v.spanM / v.w;
    return { x: v.cx + (px - v.x - v.w / 2) * k, z: v.cz + (py - v.y - v.h / 2) * k };
  }

  /** Open sea carries on beyond the measured square in the same colour. */
  private edgeColour(c: HTMLCanvasElement): string {
    const [r, g, b] = c.getContext('2d', { willReadFrequently: true })!.getImageData(2, 2, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  }

  /** Satellite colour, darkened, with the hills shaded from the north-west and height lines every 250 m. */
  private chart(id: TheaterId): HTMLCanvasElement {
    const real = getRealTerrain(id);
    const key = `${id}-${Boolean(real)}`;
    const made = this.charts.get(key);
    if (made) return made;
    const c = document.createElement('canvas');
    c.width = c.height = PX;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    if (real) ctx.drawImage(real.landTexture.image as CanvasImageSource, 0, 0, PX, PX);
    const img = ctx.getImageData(0, 0, PX, PX);
    const water = THEATERS[id].waterLevelM;
    const step = REAL_TERRAIN_SIZE_M / PX;
    const heights = new Float32Array(PX * PX);
    for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) heights[j * PX + i] = sampleTheaterTerrainHeight(id, (i + 0.5 - PX / 2) * step, (j + 0.5 - PX / 2) * step);
    for (let j = 0; j < PX; j++)
      for (let i = 0; i < PX; i++) {
        const n = j * PX + i;
        const at = n * 4;
        const h = heights[n];
        const px = img.data;
        px[at + 3] = 255;
        if (h <= water) {
          const deep = Math.min(1, (water - h) / 260);
          px[at] = 13 - 7 * deep;
          px[at + 1] = 42 - 20 * deep;
          px[at + 2] = 62 - 24 * deep;
          continue;
        }
        const dx = h - heights[n - (i > 0 ? 1 : 0)];
        const dz = h - heights[n - (j > 0 ? PX : 0)];
        const shade = THREE.MathUtils.clamp(0.78 + ((dx + dz) / step) * 0.95, 0.28, 1.5);
        const line = Math.floor(h / 250) !== Math.floor(heights[n - (i > 0 ? 1 : 0)] / 250) || Math.floor(h / 250) !== Math.floor(heights[n - (j > 0 ? PX : 0)] / 250) ? 16 : 0;
        const grey = real ? px[at] * 0.3 + px[at + 1] * 0.55 + px[at + 2] * 0.15 : 90;
        // Half the colour is kept, so forest, rock and snow still tell apart.
        const tone = (v: number, tint: number): number => Math.min(255, (18 + (v * 0.5 + grey * 0.5) * 0.58 * tint) * shade + line);
        px[at] = tone(real ? px[at] : 90, 0.94);
        px[at + 1] = tone(real ? px[at + 1] : 100, 1);
        px[at + 2] = tone(real ? px[at + 2] : 90, 1.04);
      }
    ctx.putImageData(img, 0, 0);
    this.charts.set(key, c);
    return c;
  }

  public draw(ctx: CanvasRenderingContext2D, v: MapView, id: TheaterId, layout: BattleLayout, combat: TacticalDirector, player: FlightState, opts: { plan?: boolean; text?: number } = {}): void {
    const k = v.w / v.spanM;
    const size = opts.text ?? 11;
    const taken: Array<[number, number, number, number]> = [];
    const label = (text: string, x: number, y: number, col: string, weight = 600, px = size, always = false, shifts = [0]): void => {
      ctx.font = `${weight} ${px}px ${FONT}`;
      const w = ctx.measureText(text).width;
      // Right of the symbol if there is room, else left of it.
      const spots = [[x + 9, y + px * 0.36], [x - 9 - w, y + px * 0.36], [x - w / 2, y - 9], [x - w / 2, y + 10 + px]].flatMap(([lx, ly]) => shifts.map((s) => [lx, ly + s]));
      const boxOf = ([lx, ly]: number[]): [number, number, number, number] => [lx - 2, ly - px, w + 4, px + 3];
      const inside = (b: number[]): boolean => b[0] > v.x && b[0] + b[2] < v.x + v.w && b[1] > v.y && b[1] + b[3] < v.y + v.h;
      const clash = (b: number[]): boolean => taken.some((t) => b[0] < t[0] + t[2] && t[0] < b[0] + b[2] && b[1] < t[1] + t[3] && t[1] < b[1] + b[3]);
      // A name that must be there takes the first place on the map if none is free.
      const spot = spots.find((q) => inside(boxOf(q)) && !clash(boxOf(q))) ?? (always ? (spots.find((q) => inside(boxOf(q))) ?? spots[0]) : undefined);
      if (spot) {
        const [lx, ly] = spot;
        taken.push(boxOf(spot));
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(3, 9, 15, 0.82)';
        ctx.strokeText(text, lx, ly);
        ctx.fillStyle = col;
        ctx.fillText(text, lx, ly);
      }
    };
    /** Names are written after all symbols are drawn, so that none lands on another's symbol. */
    const names: Array<() => void> = [];
    const later = (...a: Parameters<typeof label>): void => void names.push(() => label(...a));
    const AROUND = [0, -14, 14, -28, 28];
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();
    const chart = this.chart(id);
    ctx.fillStyle = isSeaTheater(id) ? this.edgeColour(chart) : '#0b1216';
    ctx.fillRect(v.x, v.y, v.w, v.h);
    const corner = this.toMap(v, -REAL_TERRAIN_SIZE_M / 2, -REAL_TERRAIN_SIZE_M / 2);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(chart, corner.x, corner.y, REAL_TERRAIN_SIZE_M * k, REAL_TERRAIN_SIZE_M * k);

    // A 10 km grid.
    ctx.strokeStyle = 'rgba(190, 225, 245, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let g = -60000; g <= 60000; g += 10000) {
      const p = this.toMap(v, g, g);
      ctx.moveTo(p.x, v.y);
      ctx.lineTo(p.x, v.y + v.h);
      ctx.moveTo(v.x, p.y);
      ctx.lineTo(v.x + v.w, p.y);
    }
    ctx.stroke();

    const at = (o: { x: number; z: number }) => this.toMap(v, o.x, o.z);
    if (isWarTheater(id)) {
      // The border, or the Line of Control where there is no agreed one.
      ctx.setLineDash([2, 5]);
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(255, 240, 214, 0.8)';
      ctx.beginPath();
      for (const line of FRONT_LINE[id])
        for (let i = 0; i < line.length; i += 2) {
          const p = this.toMap(v, line[i], line[i + 1]);
          if (i) ctx.lineTo(p.x, p.y);
          else ctx.moveTo(p.x, p.y);
        }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = 'butt';
      ctx.lineWidth = 1;
    }
    const home = at(layout.home);
    const foe = at(layout.enemyFrom);
    // The line between the two sides carries the distance.
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.moveTo(home.x, home.y);
    ctx.lineTo(foe.x, foe.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Reach of the enemy batteries, and of jammers.
    for (const u of combat.vectors) {
      if (!u.alive || hiddenUnderwater(u) || (u.kind !== 'sam' && u.kind !== 'shorad' && !u.ewJammingActive)) continue;
      const p = at(u.position);
      const own = u.faction === 'friendly';
      const reach = (u.ewJammingActive ? (u.ewJamRadiusM ?? 18000) : combat.getEffectiveAdsRangeM(u)) * k;
      ctx.beginPath();
      ctx.arc(p.x, p.y, reach, 0, Math.PI * 2);
      ctx.fillStyle = u.ewJammingActive ? 'rgba(214, 120, 255, 0.05)' : own ? 'rgba(110, 200, 255, 0.05)' : 'rgba(255, 70, 80, 0.07)';
      ctx.fill();
      ctx.setLineDash(u.ewJammingActive ? [4, 4] : []);
      ctx.strokeStyle = u.ewJammingActive ? 'rgba(214, 140, 255, 0.4)' : own ? 'rgba(127, 212, 255, 0.35)' : 'rgba(255, 106, 111, 0.5)';
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (!opts.plan) {
      ctx.lineWidth = 1;
      for (const l of combat.links) {
        const a = at(l.a);
        const b = at(l.b);
        ctx.strokeStyle = l.kind === 'own' ? 'rgba(127, 212, 255, 0.3)' : l.kind === 'foe' ? 'rgba(255, 106, 111, 0.26)' : 'rgba(224, 130, 255, 0.55)';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    const base = (o: { x: number; z: number; headingDeg: number }, name: string, col: string): void => {
      const p = at(o);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(4, 11, 18, 0.8)';
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.rotate(THREE.MathUtils.degToRad(o.headingDeg));
      ctx.fillStyle = col;
      ctx.fillRect(-1.6, -11.5, 3.2, 23);
      ctx.restore();
      taken.push([p.x - 11, p.y - 11, 22, 22]);
      later(AIRPORT_CODES[name] ? `${name} (${AIRPORT_CODES[name]})` : name, p.x + 3, p.y, col, 700, size + 1, true, AROUND);
    };
    /** A country beyond the edge of the map: an arrow towards it, at the place where it comes in. */
    const beyond = (from: { x: number; z: number }, to: { x: number; z: number }, name: string, col: string): void => {
      const p = at(from);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(to.z - from.z, to.x - from.x));
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-6, 8);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-6, -8);
      ctx.fill();
      ctx.restore();
      taken.push([p.x - 11, p.y - 11, 22, 22]);
      later(name, p.x + 3, p.y, col, 700, size + 1, true, AROUND);
    };
    if (!layout.homeAfar) base(layout.homeBase, layout.homeName, FRIEND);
    else if (!layout.carrier) beyond(layout.home, layout.homeBase, layout.homeName, FRIEND);
    if (layout.enemyAfar) beyond(layout.enemyFrom, layout.enemyBase, layout.enemyName, FOE);
    else base(layout.enemyBase, layout.enemyName, FOE);
    if (layout.carrier) {
      const p = at(layout.carrier);
      ctx.fillStyle = FRIEND;
      ctx.beginPath();
      ctx.moveTo(p.x - 11, p.y - 3);
      ctx.lineTo(p.x + 11, p.y - 3);
      ctx.lineTo(p.x + 7, p.y + 4);
      ctx.lineTo(p.x - 7, p.y + 4);
      ctx.fill();
      ctx.fillRect(p.x + 1, p.y - 8, 4, 5);
      taken.push([p.x - 12, p.y - 9, 24, 14]);
      later('CARRIER', p.x + 4, p.y, FRIEND, 700, size + 1, true, AROUND);
    }
    const mid = { x: (home.x + foe.x) / 2, y: (home.y + foe.y) / 2 };
    if (!layout.enemyAfar && (layout.carrier || !layout.homeAfar)) later(`${Math.round(layout.distanceM / 1000)} KM`, mid.x, mid.y, '#ffffff', 700, size + 2);

    const target = combat.strikes.target;
    for (const s of layout.sites) {
      const p = at(s);
      const lost = combat.structures.isDestroyed(s.type);
      const unit = combat.vectors.find((u) => u.structure === s.type && u.alive);
      if (!unit && !lost && !opts.plan) continue;
      ctx.strokeStyle = lost ? 'rgba(200, 210, 215, 0.6)' : FOE;
      ctx.fillStyle = 'rgba(4, 11, 18, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.fillRect(p.x - 5, p.y - 5, 10, 10);
      ctx.strokeRect(p.x - 5, p.y - 5, 10, 10);
      ctx.beginPath();
      if (lost) {
        ctx.moveTo(p.x - 7, p.y - 7);
        ctx.lineTo(p.x + 7, p.y + 7);
        ctx.moveTo(p.x + 7, p.y - 7);
        ctx.lineTo(p.x - 7, p.y + 7);
        ctx.stroke();
      } else {
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fillStyle = FOE;
        ctx.fill();
      }
      if (unit?.objective) this.mark(ctx, p);
      taken.push([p.x - 6, p.y - 6, 12, 12]);
      later(SITE_LABEL[s.type] ?? s.type.toUpperCase(), p.x, p.y, lost ? '#9fb0b8' : unit?.objective ? '#ffd873' : '#ffc4c4', 600, size - 0.5);
    }

    const said = new Set<string>();
    const order = (u: VectorEntity): number => (u.objective ? 0 : u.faction === 'hostile' ? 1 : 2);
    for (const u of [...combat.vectors].sort((a, b) => order(a) - order(b))) {
      if (!u.alive || u.structure || u.kind === 'decoy' || hiddenUnderwater(u)) continue;
      const p = this.toMap(v, u.position.x + (u.submerged ? (u.contactOffset?.x ?? 0) : 0), u.position.z + (u.submerged ? (u.contactOffset?.z ?? 0) : 0));
      if (p.x < v.x || p.y < v.y || p.x > v.x + v.w || p.y > v.y + v.h) continue;
      const own = u.faction === 'friendly';
      ctx.strokeStyle = ctx.fillStyle = own ? FRIEND : FOE;
      ctx.lineWidth = 1.6;
      if (u.isGround || u.isNaval) {
        // Own forces are rectangles and the enemy's are diamonds, as on a real chart. Ships are filled.
        ctx.beginPath();
        if (own) ctx.rect(p.x - 4, p.y - 3, 8, 6);
        else {
          ctx.moveTo(p.x, p.y - 4.6);
          ctx.lineTo(p.x + 4.6, p.y);
          ctx.lineTo(p.x, p.y + 4.6);
          ctx.lineTo(p.x - 4.6, p.y);
          ctx.closePath();
        }
        if (u.isNaval) ctx.fill();
        ctx.stroke();
      } else this.plane(ctx, p.x, p.y, Math.atan2(u.velocity.x, -u.velocity.z), u.kind === 'awacs' ? 7 : 5.4);
      if (u.objective) this.mark(ctx, p);
      taken.push([p.x - 4, p.y - 4, 8, 8]);
      const named = u.objective || u.isNaval || u.kind === 'sam' || u.kind === 'awacs' || u.kind === 'c2_radar' || u.kind === 'ballistic' || (!own && u.kind === 'fighter');
      // A column of ten tanks needs its name once.
      const crowd = u.kind === 'tank' || u.kind === 'ifv' || u.kind === 'truck' || u.kind === 'artillery' || u.kind === 'shorad';
      if (crowd && said.has(u.kind)) continue;
      if (crowd) said.add(u.kind);
      if (named && !opts.plan) later(shortLabel(u.typeLabel), p.x, p.y, own ? '#bfe8ff' : u.objective ? '#ffd873' : '#ffc4c4', 500, size - 1);
    }

    // Sights that everyone knows, each with a small diamond that no name covers.
    const sights = (MONUMENTS[id] ?? []).map((m) => ({ name: m.name, p: this.toMap(v, m.x, m.z) }));
    ctx.fillStyle = '#ffe9b0';
    for (const { p } of sights) {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 4);
      ctx.lineTo(p.x + 3.4, p.y);
      ctx.lineTo(p.x, p.y + 4);
      ctx.lineTo(p.x - 3.4, p.y);
      ctx.fill();
      taken.push([p.x - 3.4, p.y - 4, 6.8, 8]);
    }

    names.forEach((write) => write());

    // The cities, larger and a little to the side where a base covers them, then the sights, then the smaller towns where there is room left.
    const towns = isWarTheater(id) ? WAR_TOWNS[id] : [];
    let room = Math.min(16, Math.round((v.w * v.h) / (size * size * 220)));
    const town = ([name, x, z, big]: (typeof towns)[number]): void => {
      if (room <= 0) return;
      const p = this.toMap(v, x, z);
      const before = taken.length;
      label(name, p.x - 9, p.y, 'rgba(236, 240, 232, 0.85)', big >= 4 ? 700 : 500, size - (big >= 4 ? 0.5 : 2), false, big >= 4 ? [0, -16, 16, -30, 30] : [0]);
      if (taken.length > before) room--;
    };
    towns.filter((t) => t[3] >= 4).forEach(town);
    for (const { name, p } of sights) label(name, p.x - 1, p.y, 'rgba(255, 233, 176, 0.92)', 500, size - 2);
    towns.filter((t) => t[3] < 4).forEach(town);

    for (const r of combat.strikes.rounds) {
      if (r.dead || r.age < 0) continue;
      const a = at(r.from);
      const b = at(r.to);
      const p = at((r.kind === 'strategic' || r.kind === 'sealaunch') && !r.hostile ? { x: THREE.MathUtils.lerp(r.from.x, r.to.x, r.age / r.totalSec), z: THREE.MathUtils.lerp(r.from.z, r.to.z, r.age / r.totalSec) } : r.pos);
      const col = r.hostile ? '#ff5a63' : STRIKES[r.kind].nuclear ? '#ffb04a' : '#fff2b0';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      if (STRIKES[r.kind].nuclear) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, STRIKES[r.kind].blastM * k, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 150, 50, 0.16)';
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
      label(`${r.name}  ${Math.ceil(combat.strikes.etaOf(r))} s`, p.x, p.y, col, 600, size - 0.5);
    }

    if (target && !opts.plan && combat.strikes.stock[combat.strikes.selected] > 0 && STRIKES[combat.strikes.selected].aim !== 'space' && STRIKES[combat.strikes.selected].aim !== 'orbit') {
      const p = at(target.position);
      const spec = STRIKES[combat.strikes.selected];
      ctx.strokeStyle = '#fff2b0';
      ctx.lineWidth = 1.6;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(p.x + sx * 12, p.y + sy * 7);
        ctx.lineTo(p.x + sx * 12, p.y + sy * 12);
        ctx.lineTo(p.x + sx * 7, p.y + sy * 12);
        ctx.stroke();
      }
      if (spec.nuclear) {
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, spec.blastM * k, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (!opts.plan) {
      const me = at(player.position);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(3, 9, 15, 0.9)';
      this.plane(ctx, me.x, me.y, THREE.MathUtils.degToRad(player.headingDeg), 9, true);
    }

    // Scale and north.
    const km = v.spanM > 70000 ? 20 : v.spanM > 30000 ? 10 : v.spanM > 14000 ? 5 : 2;
    const sx = v.x + 12;
    const sy = v.y + v.h - 12;
    ctx.fillStyle = 'rgba(3, 9, 15, 0.6)';
    ctx.fillRect(sx - 6, sy - 17, km * 1000 * k + 12, 24);
    ctx.fillStyle = '#eaf4fa';
    ctx.fillRect(sx, sy - 1, km * 1000 * k, 2);
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.fillText(`${km} KM`, sx, sy - 5);
    ctx.beginPath();
    ctx.moveTo(v.x + v.w - 18, v.y + 11);
    ctx.lineTo(v.x + v.w - 13, v.y + 24);
    ctx.lineTo(v.x + v.w - 23, v.y + 24);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillText('N', v.x + v.w - 18, v.y + 36);
    ctx.restore();
  }

  private plane(ctx: CanvasRenderingContext2D, x: number, y: number, turn: number, r: number, outline = false): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.beginPath();
    for (const [px, py] of [[0, -1.25], [0.2, -0.3], [1, 0.35], [0.2, 0.3], [0.18, 0.8], [0.5, 1.1], [-0.5, 1.1], [-0.18, 0.8], [-0.2, 0.3], [-1, 0.35], [-0.2, -0.3]]) ctx.lineTo(px * r, py * r);
    ctx.closePath();
    if (outline) {
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fill();
    ctx.restore();
  }

  /** A gold ring around what the mission is about. */
  private mark(ctx: CanvasRenderingContext2D, p: { x: number; y: number }): void {
    ctx.save();
    ctx.strokeStyle = '#ffd873';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
