import * as THREE from 'three';

export interface LandingLine {
  /** Where the wheels should meet the ground, in runway coordinates. */
  x: number;
  z: number;
  headingDeg: number;
  glideDeg: number;
}

export interface LaunchPoint {
  x: number;
  z: number;
  headingDeg: number;
  /** A steam catapult, a ski-jump with the brakes held to full power, or a plain runway. */
  kind: 'catapult' | 'ramp' | 'runway';
}

interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h: number;
}

export interface RunwaySpec {
  name: string;
  kind: 'base' | 'carrier';
  origin: THREE.Vector3;
  /** Direction of the runway's own north. Points are given in runway coordinates, headings are true headings. */
  yawDeg?: number;
  /** Edge of the hard surface, counter-clockwise or clockwise. */
  outline: Array<[number, number]>;
  /** Level ground around a runway, below its surface. */
  verge?: { halfX: number; halfZ: number; drop: number };
  /** Height above the level part at a distance along the deck. */
  rise?: (z: number) => number;
  obstacles: Box[];
  landings: LandingLine[];
  launch: LaunchPoint;
  /** Distance of each arrestor wire before (negative) or behind (positive) the landing point, along the landing. */
  wires?: number[];
}

/** Steering information for an approach. */
export interface LandingGuide {
  runway: Runway;
  line: LandingLine;
  touch: THREE.Vector3;
  /** Distance to go along the approach. Negative once past the landing point. */
  alongM: number;
  /** Positive when the jet is right of the line. */
  rightM: number;
  /** Angle seen from the landing point, minus the wanted angle. Positive is high. */
  highDeg: number;
  offDeg: number;
}

const DEG = Math.PI / 180;

/** Something with wheels can stand on: an air base runway or a carrier's flight deck. */
export class Runway {
  private readonly cos: number;
  private readonly sin: number;

  constructor(public readonly spec: RunwaySpec) {
    this.cos = Math.cos((spec.yawDeg ?? 0) * DEG);
    this.sin = Math.sin((spec.yawDeg ?? 0) * DEG);
  }

  private local(x: number, z: number): [number, number] {
    const dx = x - this.spec.origin.x;
    const dz = z - this.spec.origin.z;
    return [dx * this.cos + dz * this.sin, dz * this.cos - dx * this.sin];
  }

  /** World height of the surface at a point, or null beside it. */
  public surface(x: number, z: number): { y: number; paved: boolean; slope: number } | null {
    const { origin, outline, verge, rise } = this.spec;
    const [lx, lz] = this.local(x, z);
    let inside = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [xi, zi] = outline[i];
      const [xj, zj] = outline[j];
      if (zi > lz !== zj > lz && lx < ((xj - xi) * (lz - zi)) / (zj - zi) + xi) inside = !inside;
    }
    if (inside) return { y: origin.y + (rise?.(lz) ?? 0), paved: true, slope: rise ? (rise(lz - 1) - rise(lz + 1)) / 2 : 0 };
    if (verge && Math.abs(lx) < verge.halfX && Math.abs(lz) < verge.halfZ) return { y: origin.y - verge.drop, paved: false, slope: 0 };
    return null;
  }

  /** True inside a tower, a shelter or a ship's island. */
  public hits(p: THREE.Vector3): boolean {
    const { origin, obstacles } = this.spec;
    const [x, z] = this.local(p.x, p.z);
    const y = p.y - origin.y;
    return obstacles.some((b) => x > b.x0 - 4 && x < b.x1 + 4 && z > b.z0 - 4 && z < b.z1 + 4 && y < b.h && y > -20);
  }

  public worldPoint(x: number, z: number): THREE.Vector3 {
    const { origin, rise } = this.spec;
    return new THREE.Vector3(origin.x + x * this.cos - z * this.sin, origin.y + (rise?.(z) ?? 0), origin.z + x * this.sin + z * this.cos);
  }

  /** Position of a point along and across a landing line, seen from the landing point. */
  public along(line: LandingLine, p: THREE.Vector3): { along: number; right: number } {
    const at = this.worldPoint(line.x, line.z);
    const dx = p.x - at.x;
    const dz = p.z - at.z;
    const h = line.headingDeg * DEG;
    return { along: dx * Math.sin(h) - dz * Math.cos(h), right: dx * Math.cos(h) + dz * Math.sin(h) };
  }

  public guide(p: THREE.Vector3, headingDeg: number): LandingGuide {
    let best: LandingGuide | null = null;
    let bestScore = Infinity;
    for (const line of this.spec.landings) {
      const { along, right } = this.along(line, p);
      const touch = this.worldPoint(line.x, line.z);
      const turn = Math.abs(((headingDeg - line.headingDeg + 540) % 360) - 180);
      // The end that lies ahead in the direction of flight is the one to use.
      const score = turn + (along > 0 ? 120 : 0);
      if (score >= bestScore) continue;
      bestScore = score;
      const dist = Math.max(1, Math.hypot(along, right));
      best = {
        runway: this,
        line,
        touch,
        alongM: -along,
        rightM: right,
        // The path is for the wheels, which hang below the middle of the jet.
        highDeg: Math.atan2(p.y - touch.y - 2.6, dist) / DEG - line.glideDeg,
        offDeg: Math.atan2(right, Math.max(1, -along)) / DEG,
      };
    }
    return best!;
  }
}
