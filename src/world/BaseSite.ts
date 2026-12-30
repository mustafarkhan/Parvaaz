export interface BaseSite {
  x: number;
  z: number;
  /** Height of the runway. */
  groundM: number;
  /** Take-off direction, over the lower ground. */
  headingDeg: number;
  /** Steepest rise of the land, in degrees, off the take-off end and off the other end. */
  aheadDeg: number;
  behindDeg: number;
}

const DEG = Math.PI / 180;

/** Looks for flat ground with a clear way in and out, preferring sites near `centre`. */
export function findBaseSite(height: (x: number, z: number) => number, waterLevelM: number, centre: [number, number] = [0, 3200], reachM = 13000): BaseSite {
  const [x, z] = centre;
  return (
    search(height, waterLevelM, 50, centre, reachM) ??
    search(height, waterLevelM, 160, centre, reachM) ??
    search(height, waterLevelM, 160, centre, reachM * 3) ?? { x, z, groundM: height(x, z), headingDeg: 0, aheadDeg: 0, behindDeg: 0 }
  );
}

/** How steeply, in degrees, the land climbs above a runway of this height in one direction. */
function rise(height: (x: number, z: number) => number, x: number, z: number, deg: number, groundM: number): number {
  const fx = Math.sin(deg * DEG);
  const fz = -Math.cos(deg * DEG);
  let worst = 0;
  for (let d = 900; d <= 8000; d += 150) {
    for (const side of [-70, 0, 70]) worst = Math.max(worst, (height(x + fx * d - fz * side, z + fz * d + fx * side) + 25 - groundM) / (d - 500));
  }
  return Math.atan(worst) / DEG;
}

/** An airstrip at a chosen place in steep country. It is dug in half way, so neither side of it is a cliff. */
export function valleySite(height: (x: number, z: number) => number, x: number, z: number, headingDeg: number): BaseSite {
  const fx = Math.sin(headingDeg * DEG);
  const fz = -Math.cos(headingDeg * DEG);
  let lo = Infinity;
  let hi = -Infinity;
  for (let s = -1080; s <= 1080; s += 120) {
    for (let side = -240; side <= 240; side += 60) {
      const y = height(x + fx * s - fz * side, z + fz * s + fx * side);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  }
  const groundM = (lo + hi) / 2;
  return { x, z, groundM, headingDeg, aheadDeg: rise(height, x, z, headingDeg, groundM), behindDeg: rise(height, x, z, headingDeg + 180, groundM) };
}

function search(height: (x: number, z: number) => number, waterLevelM: number, unevenM: number, [cx, cz]: [number, number], reachM: number): BaseSite | null {
  let best: BaseSite | null = null;
  let bestScore = Infinity;
  for (let x = cx - reachM; x <= cx + reachM; x += 500) {
    for (let z = cz - reachM; z <= cz + reachM; z += 500) {
      for (let deg = 0; deg < 180; deg += 15) {
        const fx = Math.sin(deg * DEG);
        const fz = -Math.cos(deg * DEG);
        let lo = Infinity;
        let hi = -Infinity;
        for (let s = -1000; s <= 1000 && hi - lo < unevenM; s += 250) {
          for (const side of [-90, 90]) {
            const y = height(x + fx * s - fz * side, z + fz * s + fx * side);
            lo = Math.min(lo, y);
            hi = Math.max(hi, y);
          }
        }
        if (lo <= waterLevelM + 4 || hi - lo >= unevenM) continue;
        const rough = (hi - lo) / 10 + (Math.hypot(x - cx, z - cz) / 1000) * 0.25;
        if (rough >= bestScore) continue;
        const a = rise(height, x, z, deg, hi);
        const b = rise(height, x, z, deg + 180, hi);
        const score = rough + Math.max(0, Math.max(a, b) - 3) * 1.5 + Math.max(0, Math.min(a, b) - 3) * 4;
        if (score >= bestScore) continue;
        bestScore = score;
        best = { x, z, groundM: hi, headingDeg: a <= b ? deg : deg + 180, aheadDeg: Math.min(a, b), behindDeg: Math.max(a, b) };
      }
    }
  }
  return best;
}
