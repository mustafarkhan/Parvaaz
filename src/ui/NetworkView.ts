import type { NetEdge, NetNode, NetworkPicture, NodeRole } from '../combat/Network';
import { AIR_DEFENCE } from '../data/radars';
import { isWarSide } from '../combat/Blocs';
import type { TacticalDirector } from '../combat/TacticalDirector';

const FONT = '"Saira Semi Condensed", "Inter", -apple-system, sans-serif';
const COLOURS = { own: { up: '#7fd4ff', weak: '#ffc861', down: '#8b98a0' }, foe: { up: '#ff7d82', weak: '#ffc861', down: '#8b98a0' } };
const CUT = 'rgba(150, 164, 172, 0.35)';

export interface Placed extends NetNode {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Both networks as a diagram: what they see with on the left, who decides in the middle, who shoots on the right. */
export class NetworkView {
  private placed: Placed[] = [];
  public chosen: string | null = null;

  public hit(x: number, y: number): Placed | null {
    return this.placed.find((n) => x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h) ?? null;
  }

  public draw(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, net: NetworkPicture, combat: TacticalDirector, timeSec: number): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
    const split = Math.round(h * 0.66);
    this.placed = [...this.place(net.nodes.filter((n) => n.side === 'foe'), x, y + 44, w, split - 56), ...this.place(net.nodes.filter((n) => n.side === 'own'), x, y + split + 34, w, h - split - 44)];
    const by = new Map(this.placed.map((n) => [n.id, n]));

    ctx.fillStyle = 'rgba(127, 212, 255, 0.045)';
    ctx.fillRect(x, y + split, w, h - split);
    const head = (text: string, note: string, hy: number, col: string): void => {
      ctx.font = `700 15px ${FONT}`;
      ctx.fillStyle = col;
      ctx.fillText(text, x + 18, hy);
      const tw = ctx.measureText(text).width;
      ctx.font = `500 12px ${FONT}`;
      ctx.fillStyle = 'rgba(220, 233, 240, 0.85)';
      ctx.fillText(note, x + 30 + tw, hy, w - tw - 230);
    };
    const linked = combat.hostileIadsLinked;
    head('THEIR NETWORK', linked ? 'Joined up. Break the command radar or the command centre and every battery fights alone.' : net.nodes.some((q) => q.id === 'c2' || (q.id === 'command' && q.state === 'down')) ? 'Broken. Their batteries fight alone, with shorter reach and slower fire.' : 'No command radar here, so every battery fights alone.', y + 28, linked ? COLOURS.foe.up : '#8ff0b0');
    const net2 = isWarSide(combat.side) && combat.radar.ground.length ? AIR_DEFENCE[combat.side] : null;
    const plane = combat.friendlyAwacsOnline ? 'The radar plane shares its picture with you.' : net2 ? 'No picture from the radar plane.' : 'No picture from the radar plane. You see only with your own radar.';
    head('YOUR NETWORK', net2 ? `${net2.link}: ${net2.about} ${plane}` : plane, y + split + 24, COLOURS.own.up);

    const near = this.chosen;
    for (const e of net.edges) this.edge(ctx, e, by, timeSec, !near || e.from === near || e.to === near);
    for (const n of this.placed) this.node(ctx, n, n.id === near);
    ctx.restore();
  }

  private place(nodes: NetNode[], x: number, y: number, w: number, h: number): Placed[] {
    const out: Placed[] = [];
    const pad = 18;
    const supply = nodes.filter((n) => n.role === 'supply');
    const strip = supply.length ? 58 : 0;
    const boxW = Math.min(196, (w - pad * 2) / 3 - 34);
    const columns: NodeRole[] = ['see', 'decide', 'shoot'];
    columns.forEach((role, c) => {
      const list = nodes.filter((n) => n.role === role);
      // Too many for one readable column: two narrower ones, which still end well before the middle.
      const cols = c === 0 && (h - strip) / list.length < 32 ? 2 : 1;
      const wide = cols === 2 ? Math.min(158, (w - pad * 2 - boxW) / 4 - 16) : boxW;
      const room = (h - strip) / Math.max(1, Math.ceil(list.length / cols));
      const boxH = Math.min(44, room - 6);
      list.forEach((n, i) => out.push({ ...n, x: x + pad + ((w - pad * 2 - boxW) * c) / 2 + (i % cols) * (wide + 10), y: y + room * Math.floor(i / cols) + (room - boxH) / 2, w: wide, h: boxH }));
    });
    const sw = (w - pad * 2) / Math.max(1, supply.length);
    supply.forEach((n, i) => out.push({ ...n, x: x + pad + sw * i, y: y + h - 42, w: sw - 8, h: 42 }));
    return out;
  }

  private edge(ctx: CanvasRenderingContext2D, e: NetEdge, by: Map<string, Placed>, t: number, bright: boolean): void {
    const a = by.get(e.from);
    const b = by.get(e.to);
    if (!a || !b) return;
    // Out of the side that faces the other one.
    const upward = a.role === 'supply';
    const same = a.role === b.role;
    const right = b.x > a.x;
    const p0 = upward ? [a.x + a.w / 2, a.y] : same ? [a.x + a.w / 2, a.y < b.y ? a.y + a.h : a.y] : [right ? a.x + a.w : a.x, a.y + a.h / 2];
    const p3 = upward ? [b.x + b.w / 2 + (a.x - b.x) * 0.06, b.y + b.h] : same ? [b.x + b.w / 2, a.y < b.y ? b.y : b.y + b.h] : [right ? b.x : b.x + b.w, b.y + b.h / 2];
    const bend = Math.abs(p3[0] - p0[0]) * 0.45;
    const p1 = upward ? [p0[0], p0[1] - 34] : same ? p0 : [p0[0] + (right ? bend : -bend), p0[1]];
    const p2 = upward ? [p3[0], p3[1] + 34] : same ? p3 : [p3[0] - (right ? bend : -bend), p3[1]];
    const cut = e.state === 'cut';
    ctx.globalAlpha = bright ? 1 : 0.22;
    ctx.strokeStyle = cut ? CUT : e.state === 'weak' ? 'rgba(255, 200, 97, 0.6)' : a.side === 'own' ? 'rgba(127, 212, 255, 0.55)' : 'rgba(255, 125, 130, 0.5)';
    ctx.lineWidth = cut ? 1 : 1.6;
    ctx.setLineDash(cut ? [3, 6] : []);
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
    ctx.stroke();
    ctx.setLineDash([]);
    const on = (u: number, k: number): number => (1 - u) ** 3 * p0[k] + 3 * (1 - u) ** 2 * u * p1[k] + 3 * (1 - u) * u * u * p2[k] + u ** 3 * p3[k];
    if (cut) {
      const mx = on(0.5, 0);
      const my = on(0.5, 1);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mx - 4, my - 4);
      ctx.lineTo(mx + 4, my + 4);
      ctx.moveTo(mx + 4, my - 4);
      ctx.lineTo(mx - 4, my + 4);
      ctx.stroke();
    } else {
      // Messages on their way.
      ctx.fillStyle = '#ffffff';
      const speed = e.state === 'weak' ? 0.16 : 0.34;
      for (let i = 0; i < 2; i++) {
        const u = (t * speed + i / 2 + a.y * 0.013) % 1;
        ctx.globalAlpha = (bright ? 0.95 : 0.2) * Math.sin(Math.PI * u);
        ctx.beginPath();
        ctx.arc(on(u, 0), on(u, 1), 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private node(ctx: CanvasRenderingContext2D, n: Placed, chosen: boolean): void {
    const col = COLOURS[n.side][n.state];
    ctx.fillStyle = 'rgba(6, 14, 22, 0.96)';
    ctx.fillRect(n.x, n.y, n.w, n.h);
    ctx.fillStyle = chosen ? 'rgba(255, 242, 176, 0.14)' : n.state === 'down' ? 'rgba(139, 152, 160, 0.06)' : n.side === 'own' ? 'rgba(127, 212, 255, 0.1)' : 'rgba(255, 125, 130, 0.1)';
    ctx.fillRect(n.x, n.y, n.w, n.h);
    ctx.strokeStyle = chosen ? '#fff2b0' : col;
    ctx.globalAlpha = chosen ? 1 : 0.55;
    ctx.lineWidth = chosen ? 1.8 : 1;
    ctx.strokeRect(n.x + 0.5, n.y + 0.5, n.w - 1, n.h - 1);
    ctx.globalAlpha = 1;
    ctx.fillStyle = col;
    // The bar shows how much of the group is left.
    ctx.fillRect(n.x, n.y + n.h * (1 - n.left / n.of), 3, n.h * (n.left / n.of));
    const roomy = n.h >= 24;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = n.state === 'down' ? '#a9b5bc' : '#ffffff';
    const low = n.h < 34;
    const ty = roomy ? n.y + n.h / 2 - (low ? 1 : 3) : n.y + n.h / 2 + 4;
    ctx.fillText(n.name, n.x + 11, ty, n.w - (roomy ? 20 : 92));
    if (n.state === 'down') {
      const tw = Math.min(ctx.measureText(n.name).width, n.w - 20);
      ctx.fillRect(n.x + 11, ty - 5, tw, 1.2);
    }
    ctx.font = `500 11px ${FONT}`;
    ctx.fillStyle = col;
    if (roomy) ctx.fillText(n.detail, n.x + 11, n.y + n.h / 2 + (low ? 10 : 12), n.w - 20);
    else {
      ctx.textAlign = 'right';
      ctx.fillText(n.detail, n.x + n.w - 8, ty, 78);
      ctx.textAlign = 'left';
    }
  }
}
