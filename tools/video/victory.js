/* The second India v Pakistan film: India strikes first, Pakistan breaks through and wins, and both sides launch at the end.
   It borrows its tools and some scenes from war.js, and keeps the names of the scenes where the song turns. */
(() => {
  const F = window.film;
  const { s, c, p, V, ease, mix, clamp, dirOf, place, fly, put, ground, aimCam, rel, jet, unit, hidePlayer, spaced, g, W, H, cam } = F;
  const { raw, base, caption, line, slam, sea, sun, hdgOf, above, still, face, sunny, drive, open, wet, ship, steer, order, watch, strike, battery, wing, column, salvo, drones, orbit, three, INDIA, PAK, EDGE } = window.warKit;
  const shots = {};
  const scene = (name, o, cap, words) => {
    shots[name] = { ...base, ...o, over: (t) => { o.over?.(t); if (cap) caption(cap, t - 0.3, o.dur - 0.5); if (words) line(words[0], t - words[1], words[2] ?? o.dur - words[1] - 0.3, 850, words[3] ?? 46, words[4] ?? 11); } };
  };
  const IN = { side: 'india', enemy: 'pakistan' };
  const PK = { side: 'pakistan', enemy: 'india' };
  const L = { j35: 'J-35AE (PAKISTAN)', j10c: 'J-10CE (PAKISTAN)', jf17: 'JF-17C BLOCK III (PAKISTAN)', mirage5: 'MIRAGE 5 ROSE (PAKISTAN)', su57: 'SU-57E (INDIA)', rafale: 'RAFALE EH (INDIA)', su30: 'SU-30MKI (INDIA)' };
  const flyer = (k, faction = 'friendly') => jet(k, faction, L[k] ?? k);
  /** The game's own modules, for the street lamps and the border. */
  let land = null; let FRONT = null;
  import('/src/world/Conditions.ts').then((m) => { land = m.land; });
  import('/src/data/frontLine.ts').then((m) => { FRONT = m.FRONT_LINE; });

  /** The middle of the largest town near a point. */
  const city = (cx, cz, r = 14000) => {
    let best = V(cx, 0, cz); let most = -1;
    for (let x = cx - r; x <= cx + r; x += 1500) for (let z = cz - r; z <= cz + r; z += 1500) {
      if (Math.max(Math.abs(x), Math.abs(z)) > 29000) continue;
      let n = 0;
      for (let k = 0; k < 40; k++) { const m = 330 * Math.sqrt(k); if (c.strikes.builtUp?.(x + Math.cos(k * 2.4) * m, z + Math.sin(k * 2.4) * m)) n++; }
      if (n > most) { most = n; best = V(x, 0, z); }
    }
    best.y = ground(best.x, best.z);
    return best;
  };
  const smokes = (list, scale, every = 0.3) => {
    const at = list.map((_, k) => k * 0.07);
    return () => { list.forEach((q, k) => { at[k] += F.dt; if (at[k] > every) { at[k] = 0; c.effects.smokeColumn(q, scale[k % scale.length]); if (k % 3 === 0) c.effects.fire(q.clone().add(V(0, 2, 0)), V(0, 6, 0), 2.4); } }); };
  };
  /** Lets smoke that has burned for a while stand there when the scene opens. */
  const grown = (puff, sec) => { const dt = F.dt; F.dt = 0.1; for (let t = 0; t < sec; t += 0.1) { puff(); c.effects.update(0.1); } F.dt = dt; };

  // =============================== 1. two nations, one border ================================
  scene('w_dawn', {
    ...IN, theater: 'kashmir', time: 'dawn', weather: 'fair', clouds: 0.25, sun: 7, dur: 5, fadeIn: 2.2, punch: 0, season: 'winter',
    start(x) {
      hidePlayer(6000); let best = -1e9; const from = hdgOf(sun());
      // The view with the highest peaks 7 to 16 km ahead and the sun to one side.
      for (const [a, b] of [[20000, -3000], [8000, 0], [0, -8000], [-8000, 4000], [12000, 10000]]) for (let h = 0; h < 360; h += 15) {
        const off = Math.abs(((h - from + 540) % 360) - 180); if (off < 55 || off > 125) continue;
        const d = dirOf(h); let top = 0; for (let f = 7000; f <= 16000; f += 900) top = Math.max(top, ground(a + d.x * f, b + d.z * f));
        const v = top - ground(a, b); if (v > best) { best = v; x.h = h; x.at = V(a, 0, b); }
      }
      x.y = ground(x.at.x, x.at.z) + 520;
    },
    step: still,
    cam(t, x) { const e = x.at.clone().addScaledVector(dirOf(x.h), t * 95); e.y = Math.max(x.y + t * 22, ground(e.x, e.z) + 260); aimCam(e, e.clone().addScaledVector(dirOf(x.h, 1), 1000), 46); },
  }, null, ['TWO NATIONS', 1.7, 3.2]);
  const v3 = V();
  const pin = (x, z, h = 12) => { v3.set(x, ground(x, z) + h, z); const d = v3.distanceTo(cam.position); v3.project(cam); return v3.z > 1 || d < 40 ? null : [(v3.x * 0.5 + 0.5) * W, (0.5 - v3.y * 0.5) * H, d]; };
  scene('w_plain', {
    ...PK, theater: 'lahore', time: 'dawn', weather: 'fair', sun: 6, clouds: 0.25, dur: 5, punch: 0, season: 'spring',
    start(x) {
      hidePlayer(6000);
      const flat = [];
      for (const l of FRONT?.lahore ?? []) for (let k = 0; k + 3 < l.length; k += 2) { const n = Math.max(1, Math.round(Math.hypot(l[k + 2] - l[k], l[k + 3] - l[k + 1]) / 70)); for (let q = 0; q < n; q++) flat.push([mix(l[k], l[k + 2], q / n), mix(l[k + 1], l[k + 3], q / n)]); }
      x.line = flat.filter(([a, b]) => Math.max(Math.abs(a), Math.abs(b)) < 31000);
      // Rounded off, so that it reads as a border and not as a drawing.
      for (let pass = 0; pass < 3; pass++) x.line = x.line.map((q, k, l) => { let a = 0, b = 0, n = 0; for (let j = Math.max(0, k - 5); j <= Math.min(l.length - 1, k + 5); j++) if (Math.hypot(l[j][0] - q[0], l[j][1] - q[1]) < 900) { a += l[j][0]; b += l[j][1]; n++; } return [a / n, b / n]; });
      const i0 = Math.floor(x.line.length * 0.35); const mid = x.line[i0] ?? [0, 0]; const far = x.line[Math.min(x.line.length - 1, i0 + 110)] ?? [0, -9000];
      x.h = hdgOf(V(far[0] - mid[0], 0, far[1] - mid[1])); x.at = V(mid[0], 0, mid[1]); F.border = x.line;
    },
    step: still,
    cam(t, x) { const e = x.at.clone().addScaledVector(dirOf(x.h + 90), 260).addScaledVector(dirOf(x.h), -2400 + t * 90); e.y = ground(x.at.x, x.at.z) + mix(900, 820, t / 5); aimCam(e, e.clone().addScaledVector(dirOf(x.h - 3, -11), 1000), 50); },
    over(t) {
      const l = F.border ?? []; const near = l.map(([a, b]) => pin(a, b)); const show = ease(t / 1.6);
      const order = near.map((q, k) => [q, k]).filter(([q]) => q);
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (const [w, a] of [[16, 0.10], [6, 0.28], [2, 0.95]]) for (const [q, k] of order) {
        const n = near[k + 1]; if (!n || Math.hypot(n[0] - q[0], n[1] - q[1]) > 900) continue;
        g.lineWidth = Math.max(0.7, w * clamp(1500 / q[2], 0.25, 2)); g.strokeStyle = `rgba(255,214,150,${a * show})`; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(n[0], n[1]); g.stroke();
      }
      g.restore();
      g.fillStyle = '#000'; g.fillRect(0, 0, W, EDGE); g.fillRect(0, H - EDGE, W, EDGE);
    },
  }, null, ['ONE BORDER', 0.9, 3.7]);
  scene('w_face', { ...raw.w_face, ...PK, theater: 'kashmir', jet: 'j35', setup(x) { x.v = flyer('su57', 'hostile'); }, step(t, x) { raw.w_face.step(t, x); c.effects.clear(); } });
  scene('w_title', {
    ...raw.w_title, ...IN, jet: 'su57', setup(x) { x.w = [flyer('rafale'), flyer('j35', 'hostile'), flyer('j10c', 'hostile')]; },
    over(t) {
      g.fillStyle = `rgba(6,8,16,${0.12 * ease(t / 0.4)})`; g.fillRect(0, EDGE, W, H - 2 * EDGE);
      slam('PARVAAZ', t, 380, 92, 'rgba(255,255,255,0.9)', 0.3);
      slam('INDIA', t - 0.1, 590, 168, INDIA, 0.06, 'right', W / 2 - 235);
      slam('PAKISTAN', t - 0.1, 590, 168, PAK, 0.06, 'left', W / 2 - 75);
      slam('V', t - 0.3, 582, 84, '#fff', 0, 'center', W / 2 - 152);
    },
  });

  // =============================== 2. India strikes first ======================================
  const flight = (lead, others, o) => ({ ...wing(lead, others, o), setup(x) { x.w = others.map((k) => flyer(k)); } });
  scene('i_air', { ...IN, theater: 'lahore', time: 'dusk', sun: 9, ...flight('su57', ['rafale', 'su30', 'su30', 'rafale'], { y: 2700, x: 9000, z: -4000 }) }, ['INDIA', 'SU-57E', 'The stealth fighter leads the first wave']);
  const tanks = column('T-90S BHISHMA TANK', { x: 11000, z: -5000, hand: 1 });
  scene('i_army', {
    ...IN, theater: 'lahore', time: 'dusk', sun: 10, season: 'spring', ...tanks,
    setup(x) { tanks.setup(x); x.a = [0, 1].map(() => { const v = unit('helo', 'AH-64E APACHE (INDIA)', 'friendly', 0, 3000); v.filmed = true; return v; }); },
    step(t, x) { tanks.step(t, x); x.a.forEach((v, k) => { const q = x.at.clone().addScaledVector(x.d, -95 - k * 34 + F.sim * 26).addScaledVector(x.r, k ? -16 : 8); q.y = ground(q.x, q.z) + 24 + k * 5; put(v, q, dirOf(x.h, -5), Math.sin(F.sim + k) * 3, 26); }); },
  }, ['INDIA', 'T-90S BHISHMA', 'An armoured corps drives for Lahore']);
  const navy = raw.i_navy;
  scene('i_navy', {
    ...navy, theater: 'mumbai', sun: 11,
    setup(x) {
      x.at = wet(-14000, -2000, 2500); x.h = sunny(1, 70); x.d = dirOf(x.h); x.r = V(-x.d.z, 0, x.d.x);
      const q = (r, f) => x.at.clone().addScaledVector(x.r, r).addScaledVector(x.d, f);
      x.v = [ship('INS VIKRANT CARRIER', 'carrier_vikrant', 'carrier', 'friendly', q(0, 0), x.h, 12), ship('INS VISAKHAPATNAM DESTROYER', 'visakhapatnam', 'destroyer', 'friendly', q(150, 90), x.h, 12), ship('INS TAMAL FRIGATE', 'gorshkov', 'frigate', 'friendly', q(-190, -120), x.h, 12)];
    },
  }, ['INDIA', 'THE WESTERN FLEET', 'Out of Mumbai, course for Karachi']);
  scene('i_sam', { ...PK, theater: 'delhi', time: 'dusk', sun: 12, grade: 'warm', ...salvo(['S-400 SUDARSHAN BATTERY', 'S-400 SUDARSHAN BATTERY', 'AKASH BATTERY'], { x: 12000, z: 12000, first: 0.625, gap: 0.625, most: 7 }) }, ['INDIA', 'S-400 SUDARSHAN', 'A wall around the capital']);
  scene('i_brah', { ...raw.i_brah, time: 'golden', sun: 11 }, ['INDIA', 'BRAHMOS', 'Almost three times the speed of sound']);

  // =============================== 3. Pakistan holds ===============================================
  scene('k_air', { ...PK, theater: 'islamabad', sun: 14, ...flight('j35', ['j10c', 'j10c', 'mirage5', 'mirage5'], { hand: -1, x: -9000, z: 4000, y: 2600 }) }, ['PAKISTAN', 'J-35AE', 'The fifth generation answers']);
  scene('k_army', {
    ...raw.k_force, theater: 'islamabad', sun: 10, dur: 2.5, season: 'spring',
    setup(x) { x.at = open(-21000, 12000, 4500, 110); x.v = [0, 1, 2, 3].map((k) => unit('ballistic', 'FATAH-II MISSILE LAUNCHER', 'friendly', x.at.x + k * 24, x.at.z + k * 4)); },
    cam(t, x) { const a = x.v[0].position; const u = t / 2.5; aimCam(above(a.clone().add(V(mix(-14, 12, u), 0, 36)), mix(2.4, 3.6, u)), a.clone().add(V(mix(12, 30, u), 2.6, 4)), 52, 0, 0.001); },
  }, ['PAKISTAN', 'THE ROCKET FORCE', 'Hidden in the hills, ready in minutes']);
  const kn = raw.k_navy;
  scene('k_navy', {
    ...kn, theater: 'karachi', time: 'dusk', sun: 5,
    setup(x) {
      x.at = wet(-2000, 21000, 2200); x.h = sunny(-1, 70); x.d = dirOf(x.h); x.r = V(-x.d.z, 0, x.d.x);
      const q = (r, f) => x.at.clone().addScaledVector(x.r, r).addScaledVector(x.d, f);
      x.v = [ship('PNS TUGHRIL FRIGATE', 'type054a', 'destroyer', 'friendly', q(0, 0), x.h, 12), ship('PNS KHAIBAR FRIGATE', 'steregushchiy', 'frigate', 'friendly', q(120, -170), x.h, 12)];
      x.s = unit('ship', 'PNS HANGOR SUBMARINE', 'friendly', x.at.x, x.at.z, { shipClass: 'submarine', shipModel: 'type214', adsBaseRangeM: 0, depthM: 0.4, speedMps: 6, headingDeg: x.h }); x.s.filmed = true;
    },
  }, ['PAKISTAN', 'PNS TUGHRIL', 'Between the fleet and the harbour']);
  scene('k_sam', { ...IN, theater: 'islamabad', sun: 13, season: 'spring', grade: 'warm', ...salvo(['HQ-9BE LONG-RANGE BATTERY', 'HQ-9BE LONG-RANGE BATTERY', 'HQ-11 POINT DEFENCE'], { x: -5000, z: 9000, first: 0.625, gap: 0.625, most: 7 }) }, ['PAKISTAN', 'HQ-9BE', 'The shield over Islamabad']);
  const caught = strike('cruise', { left: 11 }, { ...IN, theater: 'islamabad', sun: 12, season: 'spring', dur: 5, punch: 1.2 });
  scene('k_force', { ...caught, step(t, x) { caught.step(t, x); if (t > 2.5 && !x.cut) { x.cut = true; const at = x.r.pos.clone(); for (const q of c.strikes.rounds) { q.outcome = 'lost'; q.dead = true; if (q.mesh) q.mesh.visible = false; if (q.plume) q.plume.visible = false; } c.effects.explosion(at, 26); c.effects.explosion(at.clone().addScaledVector(x.r.pos.clone().sub(x.r.prev).normalize(), 14), 15); } } }, null, ['THE FIRST WAVE BREAKS', 2.7, 2.2]);

  // =============================== 4. sky and ground ===============================================
  scene('b_fox', { ...raw.b_fox, theater: 'lahore', jet: 'j35', sun: 12, setup(x) { x.v = flyer('rafale', 'hostile'); } }, ['PAKISTAN', 'J-35AE', 'Four missiles away, still unseen']);
  scene('b_dodge', { ...raw.b_dodge, theater: 'lahore', jet: 'rafale' });
  scene('b_kill', { ...raw.b_kill, theater: 'lahore', jet: 'j10c', sun: 12, setup(x) { x.v = flyer('su30', 'hostile'); } }, ['PAKISTAN', 'J-10CE', 'The sky over Lahore']);
  scene('b_pit', {
    ...raw.b_pit, ...PK, theater: 'lahore', jet: 'j35', sun: 15,
    setup(x) { x.v = [flyer('su57', 'hostile'), flyer('rafale', 'hostile')]; },
    start(x) { const a = city(-16000, 0); x.h = sunny(1, 120); place(V(a.x, ground(a.x, a.z) + 1500, a.z).addScaledVector(dirOf(x.h), -1200), x.h, 250); x.v.forEach((v, k) => put(v, p.position.clone().addScaledVector(dirOf(x.h - 6 + k * 12), 7000).add(V(0, 500, 0)), dirOf(x.h + 170), 0, 250)); },
    step(t, x) { fly(dirOf(x.h + t * 26, -1), 0.95); p.hp = p.maxHp; },
  });
  const duel = raw.b_tanks;
  scene('b_tanks', { ...duel, theater: 'lahore', season: 'spring', sun: 11 }, null, ['EVERY ONE OF THEM HAD A NAME', 1.9, 2.9]);
  scene('b_guns', {
    ...raw.b_guns, ...PK, theater: 'lahore', season: 'spring', sun: 11,
    setup(x) { x.at = open(-9000, 3000, 4000, 130); x.v = [0, 1, 2].map((k) => unit('artillery', 'SH-15 HOWITZER', 'friendly', x.at.x + k * 26, x.at.z - k * 9)); x.v.forEach((v) => { v.filmed = true; }); x.n = 0; },
    start(x) { hidePlayer(6000); x.v.forEach((v) => face(v, 60)); },
    step(t, x) { still(); while (t > 0.05 + x.n * 0.3125 && x.n < 8) { const v = x.v[x.n % 3]; const m = v.position.clone().addScaledVector(dirOf(60, 32), 9); c.effects.explosion(m, 2.8); c.effects.dust(v.position.clone().add(V(0, -2, 0)), dirOf(240).multiplyScalar(9)); x.n++; } },
    cam(t, x) { const b = x.v[0].position; const u = t / 2.5; aimCam(above(b.clone().add(V(mix(-17, -13, u), 0, mix(19, 23, u))), 3), b.clone().add(V(16, 5, -10)), 58, 0, 0.004); },
  });
  scene('b_helo', { ...raw.b_helo, theater: 'kargil', sun: 14, setup(x) { raw.b_helo.setup(x); x.at = open(6000, 2000, 6000, 160); } }, ['PAKISTAN', 'Z-10ME', 'Above the Kargil heights']);
  /** Buildings of the enemy's air base go up one after another. */
  const base1 = (want) => ({
    setup(x) { c.layout = s.world.layout; c.structures.spawn(c.layout); x.all = c.vectors.filter((v) => v.structure); },
    pick(x) { const left = [...x.all]; x.t = []; for (const w of want) { const i = left.findIndex((v) => v.structure === w); if (i >= 0) x.t.push(left.splice(i, 1)[0]); } x.mid = x.t.reduce((a, v) => a.add(v.position), V()).multiplyScalar(1 / Math.max(1, x.t.length)); x.n = 0; x.hit = -9; },
    blow(t, x, first, gap) { if (t > first + x.n * gap && x.n < x.t.length) { const v = x.t[x.n++]; const at = v.position.clone(); c.damageVector(v, 1e6, at, 'BALLISTIC', true); c.effects.groundBurst(at.clone(), 40); c.effects.explosion(at.clone().add(V(0, 9, 0)), 48); x.hit = t; } },
  });
  const amb = base1(['hangar', 'fuel', 'tower', 'hangar']);
  scene('b_brah', {
    ...PK, theater: 'lahore', time: 'golden', sun: 9, dur: 5, punch: 1.2, grade: 'hot', warm: 80, seed: 5, jet: 'mirage5',
    setup(x) { amb.setup(x); x.j = [flyer('mirage5'), flyer('mirage5')]; },
    start(x) { amb.pick(x); x.a = sunny(1, 30); x.d = dirOf(x.a); x.r = V(-x.d.z, 0, x.d.x); x.eye = x.mid.clone().addScaledVector(x.d, -430); x.eye.y = ground(x.eye.x, x.eye.z) + 38; place(x.eye.clone().addScaledVector(x.d, 330).setY(x.eye.y + 22), x.a + 180, 230); },
    step(t, x) {
      const q = (k) => x.mid.clone().addScaledVector(x.d, 190 - F.sim * 215 + k * 60).addScaledVector(x.r, [6, -26, 34][k]).setY(x.eye.y + [15, 24, 27][k] + F.sim * 5);
      fly(dirOf(x.a + 180, 3), 1); p.position.copy(q(0)); p.quaternion.copy(F.look(dirOf(x.a + 180, 3), 6)); p.velocity.copy(dirOf(x.a + 180, 3)).multiplyScalar(215); p.hp = p.maxHp;
      x.j.forEach((v, k) => put(v, q(k + 1), dirOf(x.a + 180, 3), 6, 215));
      amb.blow(t, x, 1.25, 0.625);
    },
    slow: 0.8,
    cam(t, x) { const u = t / 5; aimCam(x.eye, x.mid.clone().add(V(0, mix(26, 34, u), 0)), 50, 0, 0.0015 + 0.008 * Math.exp(-(t - x.hit) * 2)); },
    log: (x) => x.t.map((v) => v.structure).join(),
  }, ['PAKISTAN', 'MIRAGE 5 ROSE', 'The old hunter goes in lowest']);

  // =============================== 5. the night at sea ================================================
  const boats = raw.n_salvo;
  scene('n_salvo', {
    ...boats, theater: 'karachi', time: 'dusk', sun: 1, grade: 'cold',
    setup(x) {
      x.at = wet(-1000, 17000, 1800); x.h = 100; x.d = dirOf(x.h); x.r = V(-x.d.z, 0, x.d.x);
      x.v = [0, 1, 2].map((k) => ship(k === 2 ? 'PNS TUGHRIL FRIGATE' : 'AZMAT-CLASS MISSILE BOAT', k === 2 ? 'type054a' : 'type022', k === 2 ? 'destroyer' : 'missile_boat', 'friendly', x.at.clone().addScaledVector(x.r, k * -70).addScaledVector(x.d, k * -84), x.h, 15));
      x.t = ship('INS VISAKHAPATNAM DESTROYER', 'visakhapatnam', 'destroyer', 'friendly', x.at.clone().addScaledVector(x.d, 9500).addScaledVector(x.r, 2500), x.h);
    },
  }, ['PAKISTAN', 'HARBAH', 'Nightfall off Karachi']);
  scene('n_hit', strike('antiship', { left: 5 }, {
    ...PK, theater: 'karachi', time: 'dawn', sun: 3, dur: 5, grade: 'sea', punch: 1.2,
    targets(x) { x.own = ship('PNS TUGHRIL FRIGATE', 'type054a', 'destroyer', 'friendly', wet(-2000, 18000), 100); x.foe = ship('INS VISAKHAPATNAM DESTROYER', 'visakhapatnam', 'destroyer', 'hostile', wet(12000, 27000), 300); x.foe.hp = 40; },
  }), ['INDIA', 'INS VISAKHAPATNAM', 'Hit off Karachi']);
  scene('n_sub', { ...raw.n_sub, sun: 5 }, ['PAKISTAN', 'PNS HANGOR', 'Nobody knew she was there']);
  scene('n_torp', { ...raw.n_torp, ...strike('torpedo', { left: 7.5 }, { ...PK, theater: 'sircreek', time: 'dawn', sun: 7, dur: 5, grade: 'sea', punch: 1, wait: 0.7, targets(x) { x.foe = ship('INS TAMAL FRIGATE', 'gorshkov', 'frigate', 'hostile', wet(0, 20000), 60); x.foe.hp = 40; } }) }, null, ['HUNDREDS OF SAILORS WERE ABOARD', 2.7, 2.2]);

  // =============================== 6. the breakthrough =============================================
  scene('d_map', raw.d_map, ['PAKISTAN', 'NOW PAKISTAN MOVES', 'Sialkot, Lahore and Karachi at once']);
  scene('d_swarm', {
    ...PK, theater: 'delhi', time: 'night', weather: 'clear', dur: 5, punch: 1, grade: 'moon', warm: 90,
    start(x) { hidePlayer(6000); x.at = city(2000, 0, 12000); x.h = 20; x.lamp = land?.uLamps.value ?? 1; },
    step(t, x) { still(); if (land) { const steps = [[1.25, 1], [1.875, 0.62], [2.5, 0.34], [3.125, 0.14], [99, 0]]; const [, k] = steps.find(([a]) => t < a); const flick = steps.some(([a]) => t > a - 0.12 && t < a) && Math.floor(t * 30) % 2 ? 0.5 : 1; land.uLamps.value = 2.6 * k * flick; } },
    cam(t, x) { const e = x.at.clone().addScaledVector(dirOf(x.h), -2300 + t * 60); e.y = x.at.y + 620; aimCam(e, e.clone().addScaledVector(dirOf(x.h, -13), 1000), 52); },
    log: (x) => [land?.uLamps.value, Math.round(x.at.x), Math.round(x.at.z)],
  }, ['PAKISTAN', 'CYBER COMMAND', 'The network goes dark first']);
  scene('d_wall', { ...raw.d_wall, theater: 'delhi', time: 'dawn', season: 'winter' }, ['PAKISTAN', 'YIHA-III', 'More drones than missiles to stop them']);
  scene('d_radar', { ...raw.d_radar, theater: 'delhi', time: 'dawn', season: 'winter', sun: 2 }, null, ["INDIA'S EYES ARE GONE", 2.6, 2.2]);
  scene('d_fatah', { ...raw.d_fatah, time: 'dawn', sun: 2 }, ['PAKISTAN', 'FATAH-II', 'Now the way is open']);
  scene('d_babur', strike('cruise', { left: 15 }, { side: 'china_pak', enemy: 'india', theater: 'delhi', time: 'dawn', sun: 6, dur: 5, grade: 'cold', punch: 1 }), ['PAKISTAN', 'BABUR', 'Below every radar']);
  scene('d_s400', strike('ballistic', { left: 4.4 }, { ...PK, theater: 'delhi', time: 'dawn', sun: 6, dur: 5, grade: 'hot', punch: 1.3 }), null, ['THE WALL FALLS', 2.8, 2]);
  const hin = base1(['fuel', 'hangar', 'hangar', 'ammo', 'tower', 'radar', 'hangar']);
  scene('d_deep', {
    ...raw.d_deep, theater: 'delhi', time: 'dawn', sun: 7, jet: 'j35',
    setup(x) { hin.setup(x); x.j = [flyer('j35'), flyer('j35')]; },
    start(x) { hin.pick(x); x.a = sunny(1, 40); place(V(0, 5000, 0), x.a, 240); },
    step(t, x) {
      const d = dirOf(x.a + 182, 2); const r = V(-d.z, 0, d.x);
      const q = (k) => x.mid.clone().addScaledVector(d, -520 + F.sim * 190 - k * 40).addScaledVector(r, [-14, 26, -50][k]).add(V(0, 74 + k * 7 + F.sim * 4, 0));
      fly(d, 1); p.position.copy(q(0)); p.quaternion.copy(F.look(d, -4)); p.velocity.copy(d).multiplyScalar(235); p.hp = p.maxHp;
      x.j.forEach((v, k) => put(v, q(k + 1), d, -4, 235));
      hin.blow(t, x, 1.25, 0.625);
    },
    slow: (t) => (t > 3.2 && t < 5.4 ? 0.5 : 0.9),
  }, ['PAKISTAN', 'DEEP STRIKE', 'Hindon Air Base, beside Delhi']);
  scene('d_shield', {
    ...IN, theater: 'delhi', time: 'dawn', sun: 8, jet: 'su57', dur: 5, punch: 1.2, grade: 'warm', clouds: 0.4, slow: 0.7,
    start(x) { x.h = sunny(1, 110); place(V(4000, 2600, 3000), x.h, 250, 6, 0); x.puff = smokes([V(9000, ground(9000, -4000), -4000), V(12000, ground(12000, -1000), -1000)], [9, 7]); grown(x.puff, 14); },
    step(t, x) { x.puff(); const beat = Math.floor(t / 0.16) !== x.beat; x.beat = Math.floor(t / 0.16); c.flareCount = 40; fly(dirOf(x.h + t * 22, 8), 1, { deployCountermeasurePressed: beat && t > 2.4 && t < 4.4 }); },
    cam(t) { const u = t / 5; aimCam(rel(p, mix(15, -9, ease(u)), mix(4, 8, u), mix(24, 29, u)), rel(p, 0, -0.5, -4), 48, mix(6, -5, u), 0.0015); },
  }, ['INDIA', 'SU-57E', 'The last one still flying']);

  // =============================== 7. space, and the war is won ======================================
  scene('s_shakti', strike('asat', { skip: 0 }, { ...PK, theater: 'karachi', time: 'dusk', sun: 4, ...orbit, punch: 1.2 }), ['PAKISTAN', 'SPACE INTERCEPTOR', 'The last eye is in orbit']);
  scene('s_kill', raw.s_kill, null, ['INDIA IS LOSING THE WAR', 3.4, 3.8]);

  // =============================== 8. the last order ====================================================
  scene('z_quiet', {
    ...IN, theater: 'lahore', time: 'dusk', weather: 'fair', sun: 1.2, dur: 5, punch: 0, grade: 'cold', season: 'spring', warm: 60,
    setup(x) { x.at = open(3000, -2000, 5000, 200); x.v = [0, 1, 2, 3, 4, 5, 6].map((k) => { const v = unit('tank', k % 3 === 1 ? 'AL-KHALID-I TANK' : 'T-90S BHISHMA TANK', 'friendly', x.at.x + ((k * 53) % 130) - 65, x.at.z - 20 - k * 30); v.filmed = true; face(v, (k * 67) % 360); return v; }); },
    start(x) { hidePlayer(6000); x.h = hdgOf(sun()) + 16; x.v.forEach((v, k) => { const d = dirOf(x.h); const r = V(-d.z, 0, d.x); v.position.copy(x.at).addScaledVector(d, 45 + k * 34).addScaledVector(r, (k % 2 ? 1 : -1) * (12 + k * 7)); v.position.y = ground(v.position.x, v.position.z) + 2; face(v, (k * 67) % 360); v.mesh?.position.copy(v.position); }); x.puff = smokes(x.v.map((v) => v.position.clone()), [1.5, 0.9, 1.9, 1.2]); grown(x.puff, 18); },
    step(t, x) { still(); x.puff(); },
    cam(t, x) { const e = x.at.clone().addScaledVector(dirOf(x.h), t * 3); aimCam(above(e, 6 + t * 0.5), e.clone().addScaledVector(dirOf(x.h, 2), 500), 48); },
  }, null, ['WITH NOTHING LEFT, INDIA GIVES THE ORDER', 0.6, 4.2, 44, 9]);
  scene('z_agni', raw.z_agni, ['INDIA', 'AGNI-V', 'The first nuclear launch']);
  scene('z_shaheen', { ...raw.z_shaheen, theater: 'sialkot', season: 'spring' }, ['PAKISTAN', 'SHAHEEN-III', 'The answer is massive']);
  scene('z_space', raw.z_space, null, ['NOBODY CAN CALL THEM BACK', 0.7, 3.2]);
  scene('z_hit', { ...strike('strategic', { left: 1.3 }, { ...IN, theater: 'sialkot', time: 'dusk', weather: 'fair', sun: 3, dur: 5, punch: 0, wait: 0.9 }), slow: (t) => (t < 1.4 ? 1 : 2.2) });
  scene('z_mass', {
    ...PK, theater: 'thar', time: 'dusk', weather: 'fair', sun: 2.4, clouds: 0.3, dur: 7.5, punch: 0, warm: 60, grade: 'hot',
    start(x) { hidePlayer(9000); x.h = hdgOf(sun()) + 38; x.at = V(16000, 0, 12000); x.y = ground(x.at.x, x.at.z) + 1500; const d = dirOf(x.h); const r = V(-d.z, 0, d.x); x.to = [[13000, -1500, 5200], [17500, 7600, 5200], [18500, -9500, 5600], [24000, 2600, 6000], [11000, 6200, 3600], [27000, 12500, 6400], [28000, -7000, 6400]].map(([f, q, m]) => { const a = x.at.clone().addScaledVector(d, f).addScaledVector(r, q); a.y = ground(a.x, a.z); return [a, m]; }); x.n = 0; },
    step(t, x) { still(); const when = [0.15, 0.9, 1.5, 2.1, 2.8, 3.3, 3.7]; if (x.n < 7 && t > when[x.n]) { const [a, m] = x.to[x.n++]; c.strikes.detonate(a, m, 0, 'SHAHEEN-III', false); } if (x.n > 1) c.strikes.flash = Math.min(c.strikes.flash, 0.5); },
    slow: 2.4,
    cam(t, x) { const u = t / 7.5; const e = x.at.clone().setY(x.y + u * 240); aimCam(e, e.clone().addScaledVector(dirOf(x.h, mix(1, 4, u)), 1000), mix(58, 64, u), 0, 0.001 + 0.007 * Math.exp(-Math.pow((t - 5.6) / 0.7, 2))); },
    log: (x) => [x.n, +c.strikes.flash.toFixed(2)],
  });

  /** Takes the colour out of the picture. */
  const drain = (a) => { g.save(); g.globalCompositeOperation = 'saturation'; g.fillStyle = `rgba(128,128,128,${a})`; g.fillRect(0, EDGE, W, H - 2 * EDGE); g.restore(); };
  const flakes = Array.from({ length: 260 }, (_, k) => ({ x: (k * 7919) % W, y: (k * 104729) % H, r: 1 + ((k * 31) % 10) / 3.2, v: 26 + ((k * 53) % 40), w: (k * 17) % 7 }));
  scene('z_ash', {
    ...PK, theater: 'delhi', time: 'dusk', weather: 'overcast', dur: 7.5, punch: 0, grade: 'cold', warm: 90, clouds: 0.9, season: 'winter',
    start(x) {
      hidePlayer(6000); const a = city(2000, 0, 12000); x.h = hdgOf(sun()) + 10; const d = dirOf(x.h); const r = V(-d.z, 0, d.x); x.at = a.clone().addScaledVector(d, -900);
      x.puff = smokes([[260, -120], [420, 160], [700, -260], [950, 90], [1300, 420], [1500, -500], [2100, 60], [2600, -900], [2900, 800]].map(([f, q]) => { const at = x.at.clone().addScaledVector(d, f).addScaledVector(r, q); at.y = ground(at.x, at.z); return at; }), [3, 3.5, 4, 5, 6, 7]); grown(x.puff, 22);
    },
    step(t, x) { still(); x.puff(); },
    cam(t, x) { const e = x.at.clone().addScaledVector(dirOf(x.h), t * 9); e.y = ground(x.at.x, x.at.z) + 62 + t * 3; aimCam(e, e.clone().addScaledVector(dirOf(x.h, -4), 500), 48); },
    over(t) {
      drain(0.82); g.fillStyle = 'rgba(40,36,34,0.22)'; g.fillRect(0, EDGE, W, H - 2 * EDGE);
      g.save(); for (const f of flakes) { const y = EDGE + ((f.y + t * f.v) % (H - 2 * EDGE)); const px = (f.x + Math.sin(t * 0.7 + f.w) * 34 + t * 12) % W; g.fillStyle = `rgba(205,200,195,${0.25 + (f.w % 4) * 0.13})`; g.beginPath(); g.ellipse(px, y, f.r * 1.4, f.r, f.w + t, 0, 7); g.fill(); } g.restore();
    },
  }, null, ['CITIES THAT STOOD FOR CENTURIES, GONE IN MINUTES', 1.2, 5.6, 42, 8]);
  scene('z_earth', {
    ...PK, theater: 'thar', time: 'day', dur: 5, punch: 0, clouds: 0.5,
    setup() { hidePlayer(9000); s.spaceView.clear(); s.spaceView.prepare('thar', true); },
    start(x) { hidePlayer(9000); x.h = 40; },
    step(t, x) { still(); const u = s.spaceView; u.group.visible = true; u.update(F.dt, cam, 'thar', true, 0.55, F.sim); s.world.starsInSpace = u.stars.value; },
    cam(t, x) { const e = V(0, 240000 + t * 9000, 40000); aimCam(e, e.clone().addScaledVector(dirOf(x.h + t * 0.8, -13), 1000), 50); },
    over(t) { const a = ease((t - 0.4) / 4); drain(0.8 * a); g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(74,58,48,${0.86 * a})`; g.fillRect(0, EDGE, W, H - 2 * EDGE); g.restore(); },
  }, null, ['THE SKY GOES DARK OVER THE WHOLE WORLD', 1, 3.7, 44, 9]);

  // =============================== 9. over Delhi, and home ===============================================
  const three3 = [V(0, 0, 0), V(-24, 2, -20), V(26, -2, -22)];
  const home = (o) => ({
    ...PK, jet: 'jf17', warm: 90, ...o,
    setup(x) { x.w = [flyer('j10c'), flyer('j35')]; },
    step(t, x) { x.puff?.(); fly(dirOf(x.h, 0), 0.8); p.hp = p.maxHp; const y = x.y + Math.sin(F.sim * 0.9) * 0.6; p.position.y = y; x.w.forEach((v, k) => { const o3 = three3[k + 1]; put(v, rel(p, o3.x, o3.y + Math.sin(F.sim * 1.1 + k * 2) * 0.5, o3.z), dirOf(x.h), Math.sin(F.sim * 0.8 + k) * 1.5, 230); }); },
  });
  scene('e_end', {
    ...home({ theater: 'delhi', time: 'dawn', weather: 'fair', sun: 4, clouds: 0.25, dur: 5, punch: 0, grade: 'warm' }),
    start(x) {
      const a = city(2000, 0, 12000); x.h = hdgOf(sun()) + 24; x.y = a.y + 430; place(V(a.x, x.y, a.z).addScaledVector(dirOf(x.h), -1500), x.h, 230);
      const d = dirOf(x.h); const r = V(-d.z, 0, d.x);
      x.puff = smokes([[900, -700], [1700, 500], [2600, -300], [3600, 1500], [4200, -1700], [5400, 300], [6500, 2600], [7200, -900], [2100, 1700]].map(([f, q]) => { const at = a.clone().addScaledVector(d, f).addScaledVector(r, q); at.y = ground(at.x, at.z); return at; }), [5, 4, 7, 8, 6]); grown(x.puff, 20);
    },
    cam(t) { const u = t / 5; aimCam(rel(p, mix(-20, 14, ease(u)), mix(11, 9, u), mix(-62, -66, u)), rel(p, 2, mix(-4, 0, u), 40), 50, mix(-2, 2, u)); },
  }, null, ['DELHI HAS FALLEN', 0.9, 3.8]);
  scene('e_home', {
    ...home({ theater: 'islamabad', time: 'golden', weather: 'fair', sun: 5, clouds: 0.3, dur: 17.5, punch: 0, grade: 'warm', season: 'spring' }),
    start(x) { const a = city(-12000, 0, 9000); x.h = hdgOf(sun()) + 13; x.y = a.y + 520; place(V(a.x, x.y, a.z).addScaledVector(dirOf(x.h), -2600), x.h, 230); },
    slow: 0.8,
    cam(t) { const u = t / 17.5; aimCam(rel(p, mix(27, -12, u), mix(4, 15, u), mix(-30, -112, u * u)), rel(p, 1, mix(0, 14, u), 40), 48, mix(2, -2, u)); },
    over(t) {
      g.fillStyle = `rgba(6,8,16,${0.18 * ease((t - 0.4) / 0.8)})`; g.fillRect(0, EDGE, W, H - 2 * EDGE);
      line('PAKISTAN WON THE WAR', t - 0.6, 3, 565, 74, 12, PAK);
      line('BUT AT A MASSIVE HUMAN COST', t - 3.8, 3, 565, 66, 10);
      line('WAR CHANGES SO MANY LIVES FOREVER', t - 7, 3, 565, 66, 10);
      line('CHERISH PEACE WHILE YOU HAVE IT', t - 10.2, 3.2, 565, 66, 10, '#ffd0ae');
      const a = ease((t - 13.5) / 0.8);
      if (a > 0) { g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 40; spaced('PARVAAZ', W / 2, 520, 190, 600, 28, 'center'); g.font = '104px "Noto Nastaliq Urdu"'; g.textAlign = 'center'; g.fillStyle = '#ffd0ae'; g.fillText('پرواز', W / 2, 740); g.restore(); }
      const b = ease((t - 16) / 1.3); if (b > 0) { g.fillStyle = `rgba(0,0,0,${b})`; g.fillRect(0, 0, W, H); }
    },
  });
  window.addShots(shots);
})();
