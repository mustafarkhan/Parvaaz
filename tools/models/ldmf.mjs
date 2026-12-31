// Builds public/models/ldmf.glb: node tools/models/ldmf.mjs
//
// AVIC's Light Dual-Mode Fighter, modelled from scratch after the published size (14 m long, 9.4 m across) and photographs
// of the scale model at Zhuhai 2026. Nothing is taken from another model. Metres; nose towards -z, right wing towards +x.
import { writeFileSync } from 'node:fs';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const add = (a, b, s = 1) => a.map((v, i) => v + b[i] * s);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((v) => v / (Math.hypot(...a) || 1));
/** Larger of two heights, with a soft fillet of about k metres where they meet. */
const smax = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (a - b)) / k);
  return mix(b, a, h) + k * h * (1 - h);
};
/** A smooth curve through [z, value] pairs that never overshoots them. */
function curve(...pts) {
  const n = pts.length;
  const d = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]));
  const m = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (z) => {
    if (z <= pts[0][0]) return pts[0][1];
    if (z >= pts[n - 1][0]) return pts[n - 1][1];
    const i = pts.findIndex((p) => p[0] > z) - 1;
    const h = pts[i + 1][0] - pts[i][0];
    const t = (z - pts[i][0]) / h;
    return pts[i][1] * (1 + 2 * t) * (1 - t) ** 2 + h * m[i] * t * (1 - t) ** 2 + pts[i + 1][1] * t * t * (3 - 2 * t) + h * m[i + 1] * t * t * (t - 1);
  };
}
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));

const MATERIALS = {
  skin_paint: { color: [0.2, 0.225, 0.245], metal: 0.2, rough: 0.6 },
  skin_dark: { color: [0.006, 0.0065, 0.007], metal: 0.1, rough: 0.7 },
  skin_nozzle: { color: [0.085, 0.078, 0.072], metal: 0.4, rough: 0.45 },
  skin_cabin: { color: [0.03, 0.034, 0.03], metal: 0, rough: 0.85 },
  skin_helmet: { color: [0.42, 0.42, 0.4], metal: 0, rough: 0.4 },
  skin_sensor: { color: [0.008, 0.007, 0.012], metal: 0.3, rough: 0.12 },
  glass_canopy: { color: [0.08, 0.09, 0.1], metal: 0.1, rough: 0.1, alpha: 0.35 },
};
const faces = Object.fromEntries(Object.keys(MATERIALS).map((k) => [k, []]));
const flip = (p) => [-p[0], p[1], p[2]];
const area2 = (a, b, c) => Math.hypot(...cross(add(b, a, -1), add(c, a, -1)));

/** Keeps triangles; with `mirror` the left half too. Faces turn outwards from `inside(centre)` when that is given. */
function put(material, triangles, { mirror = false, inside = null } = {}) {
  for (let [a, b, c] of triangles) {
    if (area2(a, b, c) < 1e-7) continue;
    if (inside) {
      const m = [0, 1, 2].map((i) => (a[i] + b[i] + c[i]) / 3);
      const n = cross(add(b, a, -1), add(c, a, -1));
      const o = add(m, inside(m), -1);
      if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) [b, c] = [c, b];
    }
    faces[material].push([a, b, c]);
    if (mirror) faces[material].push([flip(a), flip(c), flip(b)]);
  }
}
/** Triangles between rows of points. */
function skin(rows, keep = () => true) {
  const out = [];
  for (let i = 0; i + 1 < rows.length; i++)
    for (let k = 0; k + 1 < rows[i].length; k++) {
      if (!keep(i, k)) continue;
      const [a, b, c, d] = [rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]];
      out.push([a, b, c], [a, c, d]);
    }
  return out;
}
const fan = (ring, centre) => ring.map((p, i) => [centre, p, ring[(i + 1) % ring.length]]);
const axis = (y) => (m) => [0, y, m[2]];

// ---------------------------------------------------------------------------------------------------- body

const CANOPY = [-4.95, -2.5];
const LIP = -2.95;
const TAIL = 4.95;

/** The central body: nose, cockpit, spine and engine. */
const top = curve([-7, -0.06], [-6.5, 0.07], [-5.9, 0.2], [-5.1, 0.34], [-4.2, 0.43], [-3, 0.47], [0, 0.46], [3, 0.5], [TAIL, 0.6]);
const wide = curve([-7, 0], [-6.5, 0.15], [-5.9, 0.3], [-5.1, 0.46], [-4.2, 0.56], [-3, 0.61], [-1.2, 0.72], [1, 0.95], [3, 0.92], [TAIL, 0.62]);
const edge = curve([-7, -0.08], [-5.1, -0.02], [-3.6, 0.05], [0, 0], [TAIL, 0]);
const low = curve([-7, -0.09], [-6.5, -0.2], [-5.9, -0.32], [-5.1, -0.48], [-4.2, -0.62], [-3, -0.72], [-1, -0.8], [TAIL, -0.6]);
/** Canopy, and behind it the fairing that carries its shape into the back. */
const domeTop = curve([CANOPY[0], 0.37], [-4.5, 0.66], [-4.1, 0.82], [-3.7, 0.9], [-3.2, 0.9], [CANOPY[1], 0.82], [-1.4, 0.7], [0.2, 0.6], [2, 0.55], [TAIL, 0.6]);
const domeWide = curve([CANOPY[0], 0.02], [-4.6, 0.25], [-4.1, 0.38], [-3.5, 0.43], [CANOPY[1], 0.43], [-1, 0.62], [1, 0.85], [3, 0.82], [TAIL, 0.6]);
const bell = (x, w, p = 0.62) => Math.max(0, 1 - (x / w) ** 2) ** p;
const plainTop = (x, z) => edge(z) + (top(z) - edge(z)) * bell(x, wide(z) || 1e-6);
const domeAt = (x, z) => {
  const sill = plainTop(domeWide(z), z) - 0.01;
  return sill + (domeTop(z) - sill) * bell(x, domeWide(z), 0.58);
};
const spine = (x, z) => (Math.abs(x) >= domeWide(z) || z < CANOPY[0] ? plainTop(x, z) : smax(plainTop(x, z), domeAt(x, z), mix(0.02, 0.3, clamp((z + 2.5) / 2))));

/** From an edge round a corner to the middle of the belly. `r` is how far the corner is cut, 1 for a full curve. */
function underside([ex, ey], [cx, cy], by, r, n) {
  const a = [mix(ex, cx, 1 - r), mix(ey, cy, 1 - r)];
  const b = [cx * (1 - r), mix(cy, by, r)];
  const flat = Math.max(1, Math.round(n * (1 - r) * 0.5));
  const arc = n - 2 * flat;
  return [
    ...steps(0, 1, flat).map((t) => [mix(ex, a[0], t), mix(ey, a[1], t)]),
    ...steps(0, 1, arc).slice(1).map((t) => [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * cx + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * cy + t * t * b[1]]),
    ...steps(0, 1, flat).slice(1).map((t) => [mix(b[0], 0, t), mix(b[1], by, t)]),
  ];
}

const SILL = 10;
/** Nose and cockpit. Its first columns lie below the canopy, so that the opening gets a clean edge. */
const noseZ = [...steps(-7, -5.1, 16), ...steps(-5.1, CANOPY[0], 2).slice(1), ...steps(CANOPY[0], CANOPY[1], 26).slice(1), ...steps(CANOPY[1], -1.2, 8).slice(1)];
const noseRow = (z) => {
  const w = wide(z);
  const s = Math.min(domeWide(z), w * 0.95);
  const over = [...steps(0, s, SILL), ...steps(0, 1, 14).slice(1).map((t) => mix(s, w, Math.sin((t * Math.PI) / 2)))];
  const open = z < CANOPY[1] - 1e-6;
  return [
    ...over.map((x) => [x, open ? plainTop(x, z) : spine(x, z), z]),
    ...underside([w, edge(z)], [w * 0.82, low(z) * 0.98], low(z), 1, 16).slice(1).map(([x, y]) => [x, y, z]),
  ];
};
const inCanopy = (z) => z >= CANOPY[0] - 1e-6 && z < CANOPY[1] - 1e-6;
put('skin_paint', skin(noseZ.map(noseRow), (i, k) => !(inCanopy(noseZ[i]) && k < SILL)), { mirror: true, inside: axis(0) });

/** The wide body from the intakes back: a shoulder on each side, walls that slope in, and a flat belly. */
const shoulder = curve([LIP, 1.18], [-2, 1.36], [-0.75, 1.6], [3.45, 1.6], [4.05, 1.42], [4.5, 1.05], [TAIL, 0.63]);
const shoulderY = curve([LIP, 0.2], [-0.75, 0.02], [3.45, -0.02], [TAIL, 0]);
const shelf = curve([LIP, 0.42], [-1, 0.4], [2, 0.4], [4, 0.3], [TAIL, 0.1]);
const cornerX = curve([LIP, 1.06], [-0.5, 1.12], [3, 1.05], [4.2, 0.95], [TAIL, 0.56]);
const cornerY = curve([LIP, -0.62], [-0.5, -0.84], [2, -0.84], [TAIL, -0.6]);
const belly = curve([LIP, -0.7], [-1, -0.88], [2, -0.88], [TAIL, -0.61]);
const round = curve([LIP, 0.22], [3, 0.35], [TAIL, 1]);
const N = 30, M = 18;
const shelfAt = (x, z) => shoulderY(z) + (shelf(z) - shoulderY(z)) * (1 - (x / shoulder(z)) ** 1.5);
function bodyRow(z, inset = 0) {
  const w = shoulder(z) - inset;
  const upper = steps(0, 1, N).map((t) => {
    const x = w * Math.sin((t * Math.PI) / 2) ** 0.9;
    const own = x < wide(z) ? spine(x, z) : -1;
    const sunk = mix(0.025, -0.004, clamp((z - LIP) / 0.8));
    return [x, smax(own - sunk, shelfAt(x, z), 0.34 * clamp((z - LIP) / 1.6, 0.03)) - inset, z];
  });
  const under = underside([w, upper[N][1]], [cornerX(z) - inset * 0.6, cornerY(z) + inset], belly(z) + inset, round(z), M);
  return [...upper, ...under.slice(1).map(([x, y]) => [x, y, z])];
}
/** The outer corner of an intake reaches further forward than its inner edge. */
const rake = (p) => 0.42 * (1 - clamp((p[0] - 0.55) / 0.57)) + 0.1 * clamp(-p[1] / 0.6);
const raked = (row, f) => row.map((p) => [p[0], p[1], p[2] + rake(p) * f]);
const bodyZ = [...steps(LIP, -1.6, 12), ...steps(-1.6, 3.4, 26).slice(1), ...steps(3.4, TAIL, 14).slice(1)];
const bodyRows = bodyZ.map((z) => raked(bodyRow(z), clamp((-1.6 - z) / (-1.6 - LIP))));
put('skin_paint', skin(bodyRows), { mirror: true, inside: axis(-0.1) });

// Intakes: a thin lip, then a dark duct around the body.
const ductZ = steps(LIP, -1.35, 6);
const duct = ductZ.map((z, i) => raked(bodyRow(z, 0.045 + 0.05 * (i / 6)), clamp((-1.6 - z) / (-1.6 - LIP))));
const outer = (k) => bodyRows[0][k][0] > 0.4 && k < N + M;
put('skin_paint', skin([bodyRows[0], duct[0]], (_, k) => outer(k)), { mirror: true });
put('skin_dark', skin(duct, (_, k) => outer(k)), { mirror: true });
put('skin_dark', fan(duct[6], [0, -0.1, ductZ[6]]), { mirror: true });

// The bump on the body that keeps slow air out of each intake.
const bump = steps(0, 1, 18).map((u) =>
  steps(0, 1, 14).map((v) => {
    const z = mix(-3.95, -1.9, u);
    const y = mix(-0.6, 0.34, v);
    const near = noseRow(z).slice(SILL).reduce((best, p) => (Math.abs(p[1] - y) < Math.abs(best[1] - y) ? p : best));
    const rise = Math.sin(Math.PI * clamp(u * 1.05) ** 1.25) ** 1.5 * Math.sin(Math.PI * v) ** 1.2;
    return [near[0] - 0.02 + 0.2 * rise, y, z];
  })
);
put('skin_paint', skin(bump), { mirror: true, inside: axis(-0.1) });

// ---------------------------------------------------------------------------------------------------- tail booms, engine

const boomIn = curve([2.6, 0.5], [4.4, 0.72], [7, 0.86]);
const boomOut = curve([2.6, 1.3], [4.05, 1.41], [7, 1.4]);
const boomTop = curve([2.6, 0.1], [4.2, 0.19], [5.4, 0.14], [7, -0.05]);
const boomLow = curve([2.6, -0.6], [4.2, -0.56], [5.4, -0.36], [7, -0.12]);
const boomZ = steps(2.6, 7, 22);
const boom = boomZ.map((z) => {
  const [a, b, t, l] = [boomIn(z), boomOut(z), boomTop(z), boomLow(z)];
  const mid = mix(t, l, 0.35);
  // The edge at the back is cut at an angle.
  const ring = [[a, t - 0.02], [mix(a, b, 0.3), t], [mix(a, b, 0.65), t - 0.02], [b, mid], [mix(a, b, 0.62), l], [mix(a, b, 0.2), l], [a, mix(t, l, 0.7)], [a, t - 0.02]];
  return ring.map(([x, y]) => [x, y, z - 0.3 * clamp((z - 5) / 2) * ((x - a) / (b - a))]);
});
const boomMid = (m) => [mix(boomIn(m[2]), boomOut(m[2]), 0.5), mix(boomTop(m[2]), boomLow(m[2]), 0.45), m[2]];
put('skin_paint', skin(boom), { mirror: true, inside: boomMid });
put('skin_paint', fan(boom[22].slice(0, 7), boom[22].slice(0, 7).reduce((s, p) => add(s, p, 1 / 7), [0, 0, 0])), { mirror: true });

const PETALS = 14;
const ring = (r, z, zig = 0) => steps(0, PETALS * 4, PETALS * 4).map((i) => {
  const a = (i / (PETALS * 4)) * Math.PI * 2;
  const saw = 1 - Math.abs(((i % 4) / 2) - 1);
  const ridge = 1 - 0.022 * (1 - saw) * (zig ? 1 : 0);
  return [Math.cos(a) * r * ridge, Math.sin(a) * r * ridge, z - zig * (1 - saw)];
});
put('skin_nozzle', skin([ring(0.63, TAIL - 0.35), ring(0.625, TAIL), ring(0.605, TAIL + 0.03, 0.001), ring(0.585, TAIL + 0.4, 0.001), ring(0.525, 5.98, 0.13)]), { inside: axis(0) });
put('skin_nozzle', skin([ring(0.525, 5.98, 0.13), ring(0.505, 5.96, 0.13)]));
put('skin_dark', skin([ring(0.505, 5.96, 0.13), ring(0.46, 5.5, 0.001), ring(0.54, 4.8)]));
put('skin_dark', fan(ring(0.54, 4.8).slice(0, -1), [0, 0, 4.8]));

// ---------------------------------------------------------------------------------------------------- wings and tails

const CHORD = 16;
/** A thin wing between two edges. Each end is [front, back]; `thick` is a share of the chord. */
function blade([rf, rb], [tf, tb], thick, spans = 8) {
  const up = unit(cross(add(rb, rf, -1), add(tf, rf, -1)));
  const rows = steps(0, 1, spans).map((s) => {
    const f = rf.map((v, i) => mix(v, tf[i], s));
    const b = rb.map((v, i) => mix(v, tb[i], s));
    const chord = Math.hypot(...add(b, f, -1));
    const side = (q) => steps(0, 1, CHORD).map((t) => {
      const c = (1 - Math.cos(t * Math.PI)) / 2;
      const h = 0.5 * thick * chord * Math.min(1, 2.9 * (Math.sqrt(c) * 0.9 - c * 0.45) ) * (1 - c ** 3) + 0.004;
      return f.map((v, i) => mix(v, b[i], c) + up[i] * h * q);
    });
    return [...side(1), ...side(-1).reverse()];
  });
  rows.forEach((r) => r.push(r[0]));
  const mid = (m) => {
    // Middle of the blade at this place: drop the height above its plane.
    const h = add(m, rf, -1).reduce((s, v, i) => s + v * up[i], 0);
    return add(m, up, -h);
  };
  put('skin_paint', skin(rows), { mirror: true, inside: mid });
  const tip = rows[spans];
  const n = CHORD * 2 + 1;
  put('skin_paint', steps(0, CHORD - 1, CHORD - 1).flatMap((k) => [[tip[k], tip[k + 1], tip[n - k - 1]], [tip[k + 1], tip[n - k - 2], tip[n - k - 1]]]), { mirror: true });
  return { up, at: (s, c, q) => {
    const row = rf.map((v, i) => mix(mix(v, tf[i], s), mix(rb[i], tb[i], s), c));
    const chord = Math.hypot(...add(rb.map((v, i) => mix(v, tb[i], s)), rf.map((v, i) => mix(v, tf[i], s)), -1));
    const h = 0.5 * thick * chord * Math.min(1, 2.9 * (Math.sqrt(c) * 0.9 - c * 0.45)) * (1 - c ** 3) + 0.004;
    return add(row, up, h * q);
  } };
}
const wing = blade([[1.4, 0.01, -0.96], [1.4, 0.01, 3.4]], [[4.7, -0.1, 3.3], [4.55, -0.1, 4.24]], 0.042, 10);
const tail = blade([[1.36, -0.13, 3.98], [1.36, -0.13, 6.68]], [[2.98, -0.17, 5.82], [2.9, -0.17, 6.42]], 0.034, 6);
const fin = blade([[1.0, 0, 3.7], [1.0, 0, 5.3]], [[1.99, 1.45, 5.32], [1.95, 1.4, 6.12]], 0.045, 7);

// ---------------------------------------------------------------------------------------------------- cockpit

const glassRow = (z, grow = 0) => steps(0, Math.PI, 24).map((a) => {
  const w = domeWide(z);
  const x = Math.cos(a) * w;
  return [x * (1 + grow), Math.max(domeAt(x, z), plainTop(w, z)) + grow * 0.3, z];
});
put('glass_canopy', skin(steps(CANOPY[0], CANOPY[1], 28).map((z) => glassRow(z))), { inside: axis(0.2) });
// Frame along the sill and at the back.
const hoop = (z0, z1) => put('skin_paint', skin([z0, z1].map((z) => glassRow(z, 0.012))), { inside: axis(0.2) });
hoop(CANOPY[1] - 0.05, CANOPY[1] + 0.03);
const sill = steps(CANOPY[0], CANOPY[1], 28).map((z) => {
  const w = domeWide(z);
  const y = plainTop(w, z);
  return [[w + 0.035, plainTop(w + 0.035, z) + 0.006, z], [w + 0.008, y + 0.03, z], [w - 0.03, y - 0.01, z]];
});
put('skin_paint', skin(sill), { mirror: true });
// The tub: walls down from the sill, and a wall behind the seat.
const floor = -0.25;
put('skin_cabin', skin(steps(CANOPY[0], CANOPY[1], 28).map((z) => {
  const w = domeWide(z) - 0.02;
  return [[w, plainTop(w, z), z], [w * 0.9, floor, z], [0, floor, z]];
})), { mirror: true });
put('skin_cabin', skin([glassRow(CANOPY[1] - 0.01), glassRow(CANOPY[1] - 0.01).map(([x, , z]) => [x, floor, z])]));
function box(material, [x, y, z], [w, h, d], tilt = 0) {
  const p = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => {
    const [b, c] = [(j * h) / 2, (k * d) / 2];
    return [x + (i * w) / 2, y + b * Math.cos(tilt) - c * Math.sin(tilt), z + b * Math.sin(tilt) + c * Math.cos(tilt)];
  })));
  const quads = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  put(material, quads.flatMap(([a, b, c, d]) => [[p[a], p[b], p[c]], [p[a], p[c], p[d]]]), { inside: () => [x, y, z] });
}
function ball(material, [x, y, z], [rx, ry, rz], n = 14) {
  put(material, skin(steps(0, Math.PI, n).map((a) => steps(0, Math.PI * 2, n * 2).map((b) => [x + rx * Math.sin(a) * Math.cos(b), y + ry * Math.cos(a), z + rz * Math.sin(a) * Math.sin(b)]))), { inside: () => [x, y, z] });
}
box('skin_cabin', [0, 0.3, -3.23], [0.42, 1.0, 0.14], 0.3);
box('skin_cabin', [0, 0.72, -3.1], [0.26, 0.2, 0.16], 0.3);
ball('skin_cabin', [0, 0.26, -3.45], [0.22, 0.3, 0.15]);
ball('skin_helmet', [0, 0.66, -3.42], [0.115, 0.13, 0.14]);
ball('skin_sensor', [0, 0.65, -3.49], [0.095, 0.07, 0.1]);
box('skin_cabin', [0, 0.38, -4.22], [0.5, 0.24, 0.34], -0.2);
box('skin_sensor', [0, 0.36, -4.03], [0.44, 0.2, 0.02], -0.2);

// The window of the targeting camera under the nose.
const eots = [[0, low(-4.75) + 0.02, -4.78], [0.15, low(-4.6) + 0.03, -4.55], [0.13, low(-4.2) + 0.02, -4.2], [0, low(-4.1) - 0.01, -4.08]];
const eotsTip = [0, low(-4.45) - 0.11, -4.42];
put('skin_sensor', [0, 1, 2].map((i) => [eots[i], eots[i + 1], eotsTip]), { mirror: true, inside: () => [0, -0.4, -4.4] });

// ---------------------------------------------------------------------------------------------------- lines of doors and flaps

/** Points of the wide body by place along its outline and z. k runs over its columns. */
const onBody = (k, z) => {
  const row = bodyRow(z);
  const i = Math.min(row.length - 2, Math.floor(k));
  return row[i].map((v, j) => mix(v, row[i + 1][j], k - i));
};
/** Column of the underside at this distance from the middle. */
const columnAt = (x, z) => {
  const row = bodyRow(z);
  for (let i = row.length - 1; i > N; i--) if (row[i - 1][0] >= x) return i - (x - row[i][0]) / (row[i - 1][0] - row[i][0] || 1);
  return N;
};
/** A dark strip along a path of points that lie on a surface with these normals. */
function line(points, normal, width = 0.014, lift = 0.005) {
  const rows = points.map((p, i) => {
    const along = unit(add(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)], -1));
    const n = normal(p);
    const out = unit(cross(n, along));
    return [add(add(p, n, lift), out, width / 2), add(add(p, n, lift), out, -width / 2)];
  });
  put('skin_dark', skin(rows), { mirror: true });
}
const path = (corners, at, step = 0.12) => corners.slice(1).flatMap((c, i) => {
  const a = corners[i];
  const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / step));
  return steps(0, 1, n).slice(i ? 1 : 0).map((t) => at(mix(a[0], c[0], t), mix(a[1], c[1], t)));
});
/** The two short ends of a door are saw-toothed, so that radar waves bounce away. */
const teeth = (a, b, z, d, n) => steps(0, n * 2, n * 2).map((i) => [mix(a, b, i / (n * 2)), z + (i % 2 ? d : 0)]);
const door = (x0, x1, z0, z1, n) => [...teeth(x0, x1, z0, -0.16, n), ...teeth(x1, x0, z1, 0.16, n), [x0, z0]];
const under = (x, z) => onBody(columnAt(x, z), z);
const down = () => [0, -1, 0];
line(path(door(0.3, 0.56, -0.9, 2.85, 1), under), down);
line(path(door(0.56, 0.82, -0.9, 2.85, 1), under), down);
// The bay behind each intake opens on the sloping wall.
const wall = (h, z) => {
  const s = onBody(N, z), c = [cornerX(z), cornerY(z)];
  return [mix(s[0], c[0], h), mix(s[1], c[1], h), z];
};
const wallNormal = unit([0.88, -0.46, 0]);
line(path(door(0.14, 0.6, -1.3, 1.75, 2), wall), () => wallNormal);
// Nose wheel and main wheels.
const underNose = (x, z) => {
  const row = noseRow(z);
  const i = row.findLastIndex((p) => p[0] >= x);
  const [a, b] = [row[i], row[Math.min(i + 1, row.length - 1)]];
  return [x, mix(a[1], b[1], clamp((a[0] - x) / (a[0] - b[0] || 1))), z];
};
line(path([[0.001, -4], [0.17, -3.85], [0.17, -2.65], [0.001, -2.5]], underNose), down);
// Saw-toothed joint of the radome.
const around = (t, z) => {
  const row = noseRow(z);
  const far = row.reduce((l, p, i) => [...l, i ? l[i - 1] + Math.hypot(...add(p, row[i - 1], -1)) : 0], []);
  const d = t * far.at(-1);
  const k = Math.max(1, far.findIndex((v) => v >= d - 1e-9));
  return row[k - 1].map((v, j) => mix(v, row[k][j], clamp((d - far[k - 1]) / (far[k] - far[k - 1] || 1))));
};
line(path(steps(0, 24, 24).map((i) => [i / 24, i % 2 ? -5.05 : -5.13]), around, 0.03), (p) => unit([p[0], p[1] + 0.05, -0.25]), 0.012);
for (const q of [1, -1]) {
  const n = () => wing.up.map((v) => v * q);
  const flat = (b, s, c) => b.at(s, c, q);
  line(path([[0.07, 0.8], [0.97, 0.76]], (s, c) => flat(wing, s, c), 0.06), n, 0.018);
  line(path([[0.52, 0.78], [0.52, 0.98]], (s, c) => flat(wing, s, c), 0.05), n);
  line(path([[0.07, 0.8], [0.07, 0.98]], (s, c) => flat(wing, s, c), 0.05), n);
  line(path([[0.08, 0.07], [0.95, 0.16]], (s, c) => flat(wing, s, c), 0.06), n, 0.012);
  const m = () => fin.up.map((v) => v * q);
  line(path([[0.2, 0.98], [0.2, 0.7], [0.82, 0.62], [0.82, 0.98]], (s, c) => flat(fin, s, c), 0.06), m, 0.014);
}

// ---------------------------------------------------------------------------------------------------- file

/** Shared normals across soft edges only. */
function finish(tris, soft = Math.cos((38 * Math.PI) / 180)) {
  const key = (p) => p.map((v) => Math.round(v * 2e4)).join();
  const flat = tris.map(([a, b, c]) => cross(add(b, a, -1), add(c, a, -1)));
  const at = new Map();
  tris.forEach((t, i) => t.forEach((p) => {
    const k = key(p);
    if (!at.has(k)) at.set(k, []);
    at.get(k).push(i);
  }));
  const pos = [], nor = [], idx = [], known = new Map();
  tris.forEach((t, i) => {
    const own = unit(flat[i]);
    for (const p of t) {
      const k = key(p);
      let n = [0, 0, 0];
      for (const j of at.get(k)) {
        const u = unit(flat[j]);
        if (u[0] * own[0] + u[1] * own[1] + u[2] * own[2] > soft) n = add(n, flat[j]);
      }
      n = unit(n);
      const id = `${k}|${n.map((v) => Math.round(v * 200)).join()}`;
      if (!known.has(id)) {
        known.set(id, pos.length / 3);
        // Game models point their nose along +x.
        pos.push(-p[2], p[1], p[0]);
        nor.push(-n[2], n[1], n[0]);
      }
      idx.push(known.get(id));
    }
  });
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) };
}

const chunks = [];
let size = 0;
const gltf = { asset: { version: '2.0', generator: 'tools/models/ldmf.mjs' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
const store = (data, type, componentType, target, range) => {
  gltf.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.byteLength, target });
  chunks.push(Buffer.from(data.buffer));
  size += data.byteLength;
  gltf.accessors.push({ bufferView: gltf.bufferViews.length - 1, componentType, count: data.length / (type === 'VEC3' ? 3 : 1), type, ...range });
  return gltf.accessors.length - 1;
};
let count = 0;
for (const [name, m] of Object.entries(MATERIALS)) {
  const { pos, nor, idx } = finish(faces[name]);
  count += idx.length / 3;
  const span = [0, 1, 2].map((i) => pos.filter((_, k) => k % 3 === i)).map((v) => v.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [1e9, -1e9]));
  gltf.materials.push({ name, doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [...m.color, m.alpha ?? 1], metallicFactor: m.metal, roughnessFactor: m.rough }, ...(m.alpha ? { alphaMode: 'BLEND' } : {}) });
  gltf.meshes.push({ name, primitives: [{ attributes: { POSITION: store(pos, 'VEC3', 5126, 34962, { min: span.map((s) => s[0]), max: span.map((s) => s[1]) }), NORMAL: store(nor, 'VEC3', 5126, 34962) }, indices: store(idx, 'SCALAR', 5125, 34963), material: gltf.materials.length - 1 }] });
  gltf.scenes[0].nodes.push(gltf.nodes.length);
  gltf.nodes.push({ name: `ldmf_${name}`, mesh: gltf.meshes.length - 1 });
}
gltf.buffers.push({ byteLength: size });
const json = Buffer.from(JSON.stringify(gltf));
const text = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
const head = Buffer.alloc(20), mid = Buffer.alloc(8);
[0x46546c67, 2, 28 + text.length + size, text.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
mid.writeUInt32LE(size, 0);
mid.writeUInt32LE(0x004e4942, 4);
writeFileSync(new URL('../../public/models/ldmf.glb', import.meta.url), Buffer.concat([head, text, mid, ...chunks]));
console.log(`ldmf.glb: ${count} triangles, ${(size / 1e6).toFixed(2)} MB`);
