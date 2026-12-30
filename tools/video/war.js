/* The war film: India against Pakistan, seen from both sides. 96 beats a minute, so a beat is 0.625 and a bar 2.5 seconds. */
(() => {
  const F = window.film;
  const { s, c, p, V, ease, mix, clamp, dirOf, place, fly, put, ground, aimCam, rel, look, jet, unit, hidePlayer, setCtrl, spaced, g, W, H, cam } = F;
  const EDGE = 132;
  const INDIA = '#ff9a3c';
  const PAK = '#4ddb8f';
  const RED = '#ff5a3c';
  const sea = () => s.world.currentTheater.waterLevelM;
  const sun = () => s.world.sunDirection.clone();
  const hdgOf = (d) => (Math.atan2(d.x, -d.z) * 180) / Math.PI;
  const above = (v, h) => { v.y = Math.max(v.y, ground(v.x, v.z) + h); return v; };
  const still = () => { setCtrl({}); s.aircraftMesh.root.visible = false; p.hp = p.maxHp; };
  const lock = (v, slot) => { c.setMasterModeSlot(slot); c.missileCooldown = 0; c.lockedTargetId = v.id; c.radarLockProgress = 1; };
  const face = (v, hdg) => { v.courseRad = (hdg * Math.PI) / 180; v.quaternion.copy(look(dirOf(hdg))); };
  /** Heading with the sun ahead on one side, so that the camera sees lit metal. */
  const sunny = (side = 1, off = 62) => hdgOf(sun()) - side * off;
  if (s.show) s.show.mode = 'off';

  // Units marked `filmed` are moved by the film alone.
  const own = c.war.updateVector.bind(c.war);
  c.war.updateVector = (v, ...a) => (v.filmed ? true : own(v, ...a));

  const drive = (v, hdg, speed) => {
    v.position.addScaledVector(dirOf(hdg), speed * F.dt);
    v.position.y = ground(v.position.x, v.position.z) + (v.ride ?? 2.5);
    v.mesh?.position.copy(v.position); v.mesh?.quaternion.copy(v.quaternion);
    v.dustAt = (v.dustAt ?? Math.random() * 0.3) + F.dt;
    if (v.dustAt > 0.2) { v.dustAt = 0; c.effects.dust(v.position.clone().add(V(0, -2, 0)).addScaledVector(dirOf(hdg), -4), dirOf(hdg).multiplyScalar(speed * 0.6)); }
  };

  // --- places ------------------------------------------------------------------
  /** Level open ground without houses, in the sun. */
  const open = (cx, cz, radius = 2600, clear = 90) => {
    const h = s.world.sampleHeight;
    let best = null; let low = Infinity;
    for (let k = 0; k < 1100; k++) {
      const r = radius * Math.sqrt(k / 1100);
      const [x, z] = [cx + Math.cos(k * 2.39996) * r, cz + Math.sin(k * 2.39996) * r];
      const y = h(x, z);
      if (y < sea() + 3) continue;
      let bad = 0;
      for (let q = 0; q < 8; q++) {
        const [a, b] = [x + Math.cos(q * 0.785) * clear, z + Math.sin(q * 0.785) * clear];
        bad = Math.max(bad, Math.abs(h(a, b) - y));
        if (c.strikes.builtUp?.(a, b)) bad += 40;
      }
      if (c.strikes.builtUp?.(x, z)) bad += 60;
      const cost = bad + (r / radius) * 6;
      if (cost < low) { low = cost; best = V(x, y, z); }
    }
    best ??= V(cx, h(cx, cz), cz);
    glade = { x: best.x, z: best.z, r: 260 };
    return best;
  };
  /** No trees within this circle, so that nothing stands in front of the camera. */
  let glade = null;
  const trees = c.clearTrees.bind(c);
  c.clearTrees = (eye) => { trees(eye); const list = c.terrain?.uClear.value; if (glade && list) list[list.length - 1].set(glade.x, glade.z, glade.r); };
  /** Open water with room on all sides. */
  const wet = (cx, cz, clear = 1500) => {
    const h = s.world.sampleHeight;
    for (let k = 0; k < 4000; k++) {
      const r = 420 * Math.sqrt(k);
      const [x, z] = [cx + Math.cos(k * 2.39996) * r, cz + Math.sin(k * 2.39996) * r];
      if (h(x, z) > sea() - 8) continue;
      let ok = true;
      for (let q = 0; q < 8 && ok; q++) ok = h(x + Math.cos(q * 0.785) * clear, z + Math.sin(q * 0.785) * clear) < sea() - 4;
      if (ok) return V(x, sea(), z);
    }
    return V(cx, sea(), cz);
  };
  const ship = (label, model, cls, faction, at, hdg, speed = 0) => { const v = unit('ship', label, faction, at.x, at.z, { shipClass: cls, shipModel: model, adsBaseRangeM: 0, speedMps: speed, headingDeg: hdg }); steer(v, hdg); return v; };
  const steer = (v, hdg) => { v.steerRad = v.courseRad = (hdg * Math.PI) / 180; v.fireCooldown = 999; v.strikeTimer = 999; };
  const meadow = () => { const h = s.world.layout.homeBase; const m = c.strikes.flatSpot(h.x, h.z, 'ballistic'); return V(m.x, ground(m.x, m.z), m.z); };

  // --- words ---------------------------------------------------------------------
  const inOut = (t, dur, k = 0.3) => ease(t / k) * ease((dur - t) / k);
  const shade = (a, h = 380) => {
    const l = g.createLinearGradient(0, H - EDGE - h, 0, H - EDGE);
    l.addColorStop(0, 'rgba(0,0,0,0)');
    l.addColorStop(1, `rgba(0,0,0,${a})`);
    g.fillStyle = l;
    g.fillRect(0, H - EDGE - h, W, h);
  };
  /** Side, name and one line about it, at the lower left. */
  const caption = ([side, name, detail], t, dur) => {
    const a = inOut(t, dur, 0.22);
    if (a <= 0) return;
    const color = side.startsWith('INDIA') ? INDIA : side.startsWith('PAK') ? PAK : RED;
    g.save();
    g.globalAlpha = a;
    shade(0.66);
    g.shadowColor = 'rgba(0,0,0,0.85)';
    g.shadowBlur = 20;
    const x = 110 - 36 * (1 - ease(t / 0.3));
    g.fillStyle = color;
    g.fillRect(x, H - 306, 7, 140 * ease(t / 0.35));
    spaced(side, x + 30, H - 280, 28, 600, 6, 'left', color);
    spaced(name, x + 30, H - 218, 62, 600, 4);
    spaced(detail, x + 32, H - 174, 30, 500, 1.4, 'left', 'rgba(255,255,255,0.92)');
    g.restore();
  };
  /** One quiet line in the middle. */
  const line = (text, t, dur, y = 850, size = 46, gap = 12, color = '#fff') => {
    const a = inOut(t, dur, 0.7);
    if (a <= 0) return;
    g.save();
    g.globalAlpha = a;
    g.shadowColor = 'rgba(0,0,0,0.9)';
    g.shadowBlur = 26;
    spaced(text, W / 2, y, size, 500, gap + 10 * (1 - ease(t / 1.6)), 'center', color);
    g.restore();
  };
  const slam = (text, t, y, size, color = '#fff', gap = 0.09, align = 'center', x = W / 2) => {
    if (t <= 0) return;
    const k = 1 + 0.8 * Math.exp(-t * 15) + t * 0.008;
    g.save();
    g.globalAlpha = clamp(t / 0.08, 0, 1);
    g.shadowColor = 'rgba(0,0,0,0.85)';
    g.shadowBlur = 44;
    g.translate(x, y);
    g.scale(k, k);
    spaced(text, 0, 0, size, 600, size * gap, align, color);
    g.restore();
  };

  const base = { warm: 46, clouds: 0.35, flash: false, blur: true, grade: 'warm', punch: 0.8, season: 'winter' };
  const shots = {};
  const raw = {};
  const scene = (name, o, cap) => { raw[name] = o; shots[name] = { ...base, ...o, over: cap ? (t) => { o.over?.(t); caption(cap, t - 0.3, o.dur - 0.5); } : o.over }; };
  const IN = { side: 'india', enemy: 'pakistan' };
  const PK = { side: 'pakistan', enemy: 'india' };

  // --- strikes, flown by the game's own strike command and strike camera ---------------
  const order = (kind, { skip = 0, left = null, massive = false } = {}) => {
    const k = c.strikes;
    k.reset();
    k.nuclear = massive ? 'massive' : 'briefed';
    k.stock[kind] = 9;
    k.selected = kind;
    if (k.launch() === 'confirm') k.launch();
    const r = k.rounds[0];
    if (!r) throw new Error(`${kind} did not launch`);
    k.defend = () => {};
    k.enemy.reset();
    const h = s.world.sampleHeight.bind(s.world);
    const to = left === null ? skip : r.totalSec - left;
    while (r.age < to && !r.dead) k.step(0.05, p, h, sea());
    return r;
  };
  const watch = (r) => {
    s.strikeCam.watch(r);
    s.spaceView.clear();
    if (r.kind === 'asat') s.spaceView.place(r.to);
    if (['asat', 'strategic', 'sealaunch'].includes(r.kind)) s.spaceView.prepare(s.world.currentTheater.id, true);
  };
  const strike = (kind, how, o) => ({
    warm: 60, ...o,
    setup(x) { c.layout = s.world.layout; const e = c.layout.enemyBase; if (o.targets) o.targets(x); else x.park = battery(e.x, e.z, o.side); hidePlayer(9000); },
    start(x) { hidePlayer(9000); o.begin?.(x); x.r = order(kind, how); watch(x.r); },
    step(t, x) {
      still();
      const m = s.strikeCam;
      if (!x.near && (m.shot === 'impact' || m.shot === 'meet') && !x.r.dead) { x.near = true; const h = s.world.sampleHeight.bind(s.world); while (x.r.totalSec - x.r.age > (o.wait ?? 0.9) && !x.r.dead) c.strikes.step(0.02, p, h, sea()); }
      o.also?.(t, x);
    },
    log: (x) => [x.r.name, x.r.target.label, x.r.outcome ?? 'flying', Math.round(x.r.pos.y), c.strikes.rounds.length, s.strikeCam.shot],
  });
  /** A battery of the other side with its vehicles, near a point. */
  const battery = (cx, cz, side, n = 5, far = 2600) => {
    const at = open(cx + 1500, cz + 1200, far);
    const [sam, tank, truck] = side === 'pakistan' ? ['S-400 SUDARSHAN BATTERY', 'T-90S BHISHMA TANK', 'STALLION SUPPLY TRUCK'] : ['HQ-9BE LONG-RANGE BATTERY', 'AL-KHALID-I TANK', 'ARMY SUPPLY TRUCK'];
    const list = [unit('sam', sam, 'hostile', at.x, at.z)];
    for (let k = 0; k < n; k++) list.push(unit(k % 3 === 2 ? 'tank' : 'truck', k % 3 === 2 ? tank : truck, 'hostile', at.x + 55 + (k % 3) * 34, at.z - 40 + Math.floor(k / 3) * 46));
    list.forEach((v) => { v.radarEmitting = false; });
    return { at, list };
  };

  // =============================== 1. before the storm ===============================
  scene('w_dawn', {
    ...IN, theater: 'poonch', time: 'dawn', weather: 'fair', clouds: 0.3, dur: 5, fadeIn: 2.2, punch: 0, jet: 'tejas',
    start(x) { hidePlayer(6000); const b = s.world.layout.enemyBase; const h = s.world.layout.homeBase; x.at = V((b.x + h.x) / 2, 0, (b.z + h.z) / 2); x.h = hdgOf(sun()) + 24; x.y = ground(x.at.x, x.at.z) + 950; },
    step: still,
    cam(t, x) { const e = x.at.clone().addScaledVector(dirOf(x.h), t * 85); e.y = Math.max(x.y - t * 18, ground(e.x, e.z) + 260); aimCam(e, e.clone().addScaledVector(dirOf(x.h, -7), 1000), 46); },
    over: (t) => line('TWO NATIONS', t - 1.7, 3.2),
  });
  scene('w_plain', {
    ...IN, theater: 'sialkot', time: 'dawn', weather: 'fair', sun: 3.5, clouds: 0.3, dur: 5, punch: 0, season: 'spring',
    start(x) { hidePlayer(6000); x.h = hdgOf(sun()) - 22; x.at = open(-9000, 5000, 3500, 130).addScaledVector(dirOf(x.h), -350); },
    step: still,
    cam(t, x) { const e = x.at.clone().addScaledVector(dirOf(x.h), t * 60); e.y = ground(e.x, e.z) + mix(110, 60, ease(t / 5)); aimCam(e, e.clone().addScaledVector(dirOf(x.h, -5), 1000), 44); },
    over: (t) => line('ONE SKY', t - 0.8, 3.8),
  });
  scene('w_face', {
    ...IN, theater: 'poonch', sun: 9, dur: 5, jet: 'rafale', punch: 0.5, clouds: 0.45, grade: 'warm',
    setup(x) { x.v = jet('j10c', 'friendly', 'J-10CE'); },
    start(x) {
      x.h = sunny(1, 90); x.d = dirOf(x.h); place(V(0, 5600, 3000), x.h, 270); x.v.hp = 9999;
      x.side = V().crossVectors(x.d, V(0, 1, 0)).normalize();
      x.mid = p.position.clone().addScaledVector(x.d, 330);
      x.e = x.mid.clone().addScaledVector(x.d, 330).addScaledVector(x.side, 7).add(V(0, 14, 0));
    },
    slow: (t) => (t < 1.05 ? 0.95 : t < 1.2 ? mix(0.95, 0.07, ease((t - 1.05) / 0.15)) : t < 4.2 ? 0.07 : mix(0.07, 0.9, ease((t - 4.2) / 0.3))),
    step(t, x) { fly(x.d, 1); x.e.addScaledVector(x.d, -270 * F.dt); put(x.v, x.e, x.d.clone().negate(), 62, 270); },
    cam(t, x) { aimCam(x.mid.clone().addScaledVector(x.side, mix(62, 46, t / 5)).add(V(0, 5, 0)), x.mid.clone().addScaledVector(x.side, 3).add(V(0, 7, 0)), 54, mix(-5, 5, t / 5)); },
  });
  scene('w_title', {
    ...IN, theater: 'sircreek', sun: 6, dur: 5, jet: 'su30', punch: 1.6, clouds: 0.5,
    setup(x) { x.w = [jet('rafale', 'friendly'), jet('j10c', 'friendly'), jet('jf17', 'friendly')]; },
    start(x) { x.h = hdgOf(sun()) + 8; place(V(0, 2300, 9000), x.h, 235); x.at = [V(-20, -1, -16), V(78, 0, 0), V(98, -1, -16)]; },
    step(t, x) { fly(dirOf(x.h, 0), 0.9); x.w.forEach((v, k) => put(v, rel(p, x.at[k].x, x.at[k].y + Math.sin(F.sim * 1.1 + k * 2) * 0.4, x.at[k].z), dirOf(x.h), Math.sin(F.sim * 0.8 + k) * 1.5, 235)); },
    cam(t) { const u = t / 5; aimCam(rel(p, mix(34, 44, u), mix(9, 14, u), mix(-105, -125, u)), rel(p, 39, 14, 60), 48, mix(-2, 2, u)); },
    over(t) {
      g.fillStyle = `rgba(6,8,16,${0.34 * ease(t / 0.4)})`; g.fillRect(0, EDGE, W, H - 2 * EDGE);
      slam('PARVAAZ', t, 380, 92, 'rgba(255,255,255,0.9)', 0.3);
      slam('INDIA', t - 0.1, 590, 168, INDIA, 0.06, 'right', W / 2 - 235);
      slam('PAKISTAN', t - 0.1, 590, 168, PAK, 0.06, 'left', W / 2 - 75);
      slam('V', t - 0.3, 582, 84, '#fff', 0, 'center', W / 2 - 152);
      line('FLY EITHER SIDE', t - 0.9, 3.9, 700, 40, 12);
    },
  });

  // =============================== 2. India ===============================================
  const wing = (lead, others, o) => ({
    jet: lead, dur: 5, clouds: 0.4, punch: 1.2,
    setup(x) { x.w = others.map((k) => jet(k, 'friendly')); },
    start(x) { x.h = sunny(o.hand ?? 1, o.off ?? 66); place(V(o.x ?? 0, o.y ?? 5200, o.z ?? 4000), x.h, 240); x.at = [V(-19, -1.5, -14), V(19, -1.5, -14), V(-38, -3, -28), V(38, -3, -28)]; },
    step(t, x) { fly(dirOf(x.h, 0), 0.9); x.w.forEach((v, q) => put(v, rel(p, x.at[q].x, x.at[q].y + Math.sin(F.sim * 1.2 + q * 2) * 0.4, x.at[q].z), dirOf(x.h), Math.sin(F.sim + q) * 1.5, 240)); },
    cam(t) { const m = o.hand ?? 1; const u = t / 5; aimCam(rel(p, m * mix(30, 13, u), mix(2, 8, u), mix(24, 33, u)), rel(p, 0, -4, -13), 50, m * mix(5, -2, u)); },
    ...o.more,
  });
  scene('i_air', { ...IN, theater: 'poonch', sun: 17, ...wing('rafale', ['su30', 'tejas', 'mirage2000', 'mig29'], {}) }, ['INDIA', 'THE AIR FORCE', 'Rafale, Su-30MKI, Tejas, Mirage 2000 and MiG-29']);
  const column = (label, o) => ({
    dur: 5, warm: 60, punch: 1, grade: 'hot',
    setup(x) { x.at = open(o.x, o.z, 3500, 160); x.v = [0, 1, 2, 3, 4, 5].map((k) => { const v = unit('tank', label, 'friendly', x.at.x, x.at.z); v.filmed = true; return v; }); },
    start(x) { hidePlayer(6000); x.h = sunny(o.hand, 70); x.d = dirOf(x.h); x.r = V(-x.d.z, 0, x.d.x); x.v.forEach((v, k) => { v.position.copy(x.at).addScaledVector(x.d, -k * 25).addScaledVector(x.r, (k % 2) * 13); face(v, x.h); }); },
    step(t, x) { still(); x.v.forEach((v) => { drive(v, x.h, 11); }); },
    cam(t, x) { const u = t / 5; const a = x.v[0].position; aimCam(above(a.clone().addScaledVector(x.d, mix(26, 13, u)).addScaledVector(x.r, o.hand * mix(9, 15, u)), mix(1.6, 3.6, u)), a.clone().addScaledVector(x.d, -16).add(V(0, 0.6, 0)), 46, 0, 0.0025); },
  });
  scene('i_army', { ...IN, theater: 'thar', sun: 13, ...column('T-90S BHISHMA TANK', { x: 6000, z: 4000, hand: 1 }) }, ['INDIA', 'THE STRIKE CORPS', 'T-90S Bhishma tanks cross the Thar']);
  scene('i_navy', {
    ...IN, theater: 'sircreek', sun: 12, dur: 5, jet: 'mig29', grade: 'sea', punch: 1.2, warm: 60, clouds: 0.35,
    setup(x) {
      x.at = wet(3000, 25000); x.h = sunny(1, 70); x.d = dirOf(x.h); x.r = V(-x.d.z, 0, x.d.x);
      const q = (r, f) => x.at.clone().addScaledVector(x.r, r).addScaledVector(x.d, f);
      x.v = [ship('INS VIKRANT CARRIER', 'carrier_vikrant', 'carrier', 'friendly', q(0, 0), x.h, 12), ship('INS VISAKHAPATNAM DESTROYER', 'visakhapatnam', 'destroyer', 'friendly', q(150, 90), x.h, 12), ship('TALWAR-CLASS FRIGATE', 'gorshkov', 'frigate', 'friendly', q(-190, -120), x.h, 12)];
    },
    start(x) { place(x.at.clone().addScaledVector(x.d, -640).addScaledVector(x.r, 60).setY(sea() + 120), x.h, 170); },
    step(t, x) { x.v.forEach((v) => steer(v, x.h)); fly(dirOf(x.h, 0.5), 0.85); },
    cam(t, x) { const u = t / 5; const b = x.v[0].position; aimCam(b.clone().addScaledVector(x.d, mix(330, 270, u)).addScaledVector(x.r, mix(235, 280, u)).setY(sea() + mix(12, 52, ease(u))), b.clone().addScaledVector(x.d, 60).addScaledVector(x.r, 40).setY(sea() + 30), 52, -2, 0.0015); },
  }, ['INDIA', 'THE FLEET', 'INS Vikrant and INS Visakhapatnam lead it out']);
  // Batteries fire as the enemy of the other side, because the game only draws that launch in full.
  const salvo = (labels, o) => ({
    dur: 5, warm: 66, punch: 1.2, clouds: 0.3,
    setup(x) { x.at = open(o.x, o.z, 3500, 120); x.b = labels.map((l, k) => unit('sam', l, 'hostile', x.at.x + k * 46, x.at.z - k * 26)); x.b.forEach((v) => { v.radarEmitting = false; }); },
    start(x) { hidePlayer(6000); p.position.set(x.at.x + 2500, x.at.y + 6200, x.at.z - 9000); x.n = 0; },
    step(t, x) { still(); if (t > (o.first ?? 0.5) + x.n * (o.gap ?? 0.42) && x.n < (o.most ?? 9)) { c.launchSam(x.b[x.n % x.b.length], 'player'); x.n++; } },
    cam(t, x) { const u = t / 5; const b = x.b[1 % x.b.length].position; aimCam(above(b.clone().add(V(mix(-44, -34, u), 0, mix(52, 60, u))), 3), b.clone().add(V(6, mix(7, 34, ease((t - 0.4) / 2.6)), 0)), mix(48, 64, ease(t / 3)), -3, 0.003); },
    log: () => c.munitions.length,
  });
  scene('i_sam', { ...PK, theater: 'thar', sun: 15, grade: 'warm', ...salvo(['S-400 SUDARSHAN BATTERY', 'S-400 SUDARSHAN BATTERY', 'AKASH BATTERY'], { x: 9000, z: 9000 }) }, ['INDIA', 'THE S-400 SHIELD', 'With Barak-8 and Akash batteries underneath']);
  scene('i_brah', strike('cruise', { skip: 0 }, {
    ...IN, theater: 'sircreek', sun: 16, az: 320, dur: 5, grade: 'sea', clouds: 0.3, punch: 1.2, slow: 0.5,
    targets(x) { const at = wet(3000, 25000); x.own = ship('INS VISAKHAPATNAM DESTROYER', 'visakhapatnam', 'destroyer', 'friendly', at, 300); const e = c.layout.enemyBase; x.park = battery(e.x, e.z, 'india'); },
  }), ['INDIA', 'BRAHMOS', 'From the fleet to targets deep inland']);

  // =============================== 3. Pakistan =============================================
  scene('k_air', { ...PK, theater: 'poonch', sun: 14, ...wing('j10c', ['jf17', 'jf17', 'f16', 'f16a'], { hand: -1, x: -4000, z: -3000 }) }, ['PAKISTAN', 'THE AIR FORCE', 'J-10C, JF-17 Block III and F-16']);
  scene('k_army', { ...PK, theater: 'sialkot', sun: 13, season: 'spring', ...column('AL-KHALID-I TANK', { x: -4000, z: 2500, hand: -1 }), dur: 2.5 }, ['PAKISTAN', 'THE ARMOUR', 'Al-Khalid tanks move up']);
  scene('k_navy', {
    ...PK, theater: 'sircreek', sun: 12, dur: 5, grade: 'sea', punch: 1.2, warm: 60, clouds: 0.35, jet: 'jf17',
    setup(x) {
      x.at = wet(-12000, 14000); x.h = sunny(-1, 70); x.d = dirOf(x.h); x.r = V(-x.d.z, 0, x.d.x);
      const q = (r, f) => x.at.clone().addScaledVector(x.r, r).addScaledVector(x.d, f);
      x.v = [ship('PNS TUGHRIL FRIGATE', 'type054a', 'destroyer', 'friendly', q(0, 0), x.h, 12), ship('PNS BABUR FRIGATE', 'steregushchiy', 'frigate', 'friendly', q(120, -170), x.h, 12)];
      x.s = unit('ship', 'PNS HANGOR SUBMARINE', 'friendly', x.at.x, x.at.z, { shipClass: 'submarine', shipModel: 'type214', adsBaseRangeM: 0, depthM: 0.4, speedMps: 6, headingDeg: x.h }); x.s.filmed = true;
    },
    start(x) { place(x.at.clone().addScaledVector(x.d, -760).addScaledVector(x.r, 30).setY(sea() + 90), x.h, 190); x.u = x.at.clone().addScaledVector(x.r, -78).addScaledVector(x.d, 40); },
    step(t, x) {
      x.v.forEach((v) => steer(v, x.h)); fly(dirOf(x.h, 0.5), 0.85);
      x.u.addScaledVector(x.d, 6 * F.dt); put(x.s, x.u.clone().setY(sea() - mix(4.5, 0.6, ease(t / 3))), x.d, 0, 6);
    },
    cam(t, x) { const u = t / 5; const b = x.v[0].position; aimCam(b.clone().addScaledVector(x.d, mix(170, 135, u)).addScaledVector(x.r, mix(-128, -150, u)).setY(sea() + mix(7, 24, ease(u))), b.clone().addScaledVector(x.d, 14).addScaledVector(x.r, -16).setY(sea() + 13), 48, 2, 0.0015); },
  }, ['PAKISTAN', 'THE NAVY', 'PNS Tughril above, a Hangor submarine below']);
  scene('k_sam', { ...IN, theater: 'sialkot', sun: 15, season: 'spring', grade: 'warm', ...salvo(['HQ-9BE LONG-RANGE BATTERY', 'HQ-19 BATTERY', 'HQ-11 POINT DEFENCE'], { x: -7000, z: 3500 }) }, ['PAKISTAN', 'HQ-9, HQ-19 AND HQ-11', 'Three layers over the bases']);
  scene('k_force', {
    ...PK, theater: 'sialkot', sun: 11, season: 'spring', dur: 5, warm: 70, grade: 'hot', punch: 1.2,
    setup(x) { x.at = open(-9000, 5000, 3500, 130); x.v = ['SHAHEEN-III', 'ABABEEL', 'FATAH-II', 'NASR'].map((n, k) => unit('ballistic', `${n} MISSILE LAUNCHER`, 'friendly', x.at.x + k * 24, x.at.z + k * 4)); },
    start(x) { hidePlayer(6000); x.v.forEach((v) => face(v, 158)); },
    step: still,
    cam(t, x) { const a = x.v[0].position; const u = ease(t / 5); aimCam(above(a.clone().add(V(mix(-16, 52, u), 0, 36)), mix(2.6, 5, u)), a.clone().add(V(mix(8, 62, u), 2.4, 4)), 52, 0, 0.001); },
  }, ['PAKISTAN', 'THE MISSILE FORCE', 'Shaheen-III, Ababeel, Fatah-II and Nasr']);

  // =============================== 4. the battle ============================================
  scene('b_fox', {
    ...PK, theater: 'poonch', sun: 16, jet: 'j10c', dur: 5, punch: 1.3, grade: 'cold', slow: 0.42,
    setup(x) { x.v = jet('rafale', 'hostile', 'RAFALE EH (INDIA)'); },
    start(x) { x.h = sunny(-1, 40); place(V(0, 5600, 4000), x.h, 270); put(x.v, p.position.clone().addScaledVector(dirOf(x.h), 9000), dirOf(x.h + 180), 0, 250); x.v.hp = 9999; x.n = 0; },
    step(t, x) { const go = t > 0.5 + x.n * 0.625 && x.n < 4; if (go) { lock(x.v, 1); x.n++; } fly(dirOf(x.h, 0), 0.95, { launchMissilePressed: go }); },
    cam(t) { const u = t / 5; aimCam(rel(p, mix(12, 7, u), mix(1.5, 3.6, u), mix(-17, -23, u)), rel(p, 0, 0.5, 40), 56, 5, 0.002); },
    log: () => c.munitions.filter((m) => m.ownerId === 'player').length,
  }, ['PAKISTAN', 'FIRE FIRST', 'J-10C, with missiles from beyond sight']);
  scene('b_dodge', {
    ...IN, theater: 'poonch', sun: 12, jet: 'su30', dur: 2.5, punch: 1.2, grade: 'cold', slow: 0.6,
    start(x) { x.h = sunny(1, 120); place(V(0, 5200, 3000), x.h, 250, 12, 0); },
    step(t, x) { const beat = Math.floor(t / 0.13) !== x.beat; x.beat = Math.floor(t / 0.13); c.flareCount = 40; fly(dirOf(x.h, 34), 1, { deployCountermeasurePressed: beat && t > 0.05 }); },
    cam(t) { const u = t / 2.5; aimCam(rel(p, mix(7, -6, u), mix(9, 5, u), mix(-34, -42, u)), rel(p, 0, -1, -7), 56, mix(6, -6, u), 0.0015); },
  }, ['INDIA', 'BREAK THE LOCK', 'Su-30MKI, flares and hard turns']);
  scene('b_kill', {
    ...PK, theater: 'poonch', sun: 15, jet: 'jf17', dur: 5, punch: 1.2, grade: 'hot',
    setup(x) { x.v = jet('mirage2000', 'hostile'); },
    start(x) { x.h = sunny(-1, 150); x.d = dirOf(x.h); place(V(0, 5400, 4000), x.h, 270); x.v.hp = 1e6; x.pos = p.position.clone().addScaledVector(x.d, 150).add(V(0, 8, 0)); },
    slow: (t) => (t > 1.25 && t < 4.7 ? 0.3 : 1),
    step(t, x) {
      if (x.v.alive) { x.pos.copy(p.position).addScaledVector(x.d, 150).add(V(0, 8, 0)); put(x.v, x.pos, x.d, 28, 268); }
      if (F.sim > 1.25 && !x.dead) { x.dead = true; x.v.hp = 1; c.damageVector(x.v, 500, p.position, 'GUN', true); }
      fly(x.dead ? dirOf(x.h, 9) : x.d, 1, { fireGun: F.sim > 0.35 && F.sim < 1.25 });
    },
    cam(t, x) {
      if (!x.dead) x.eye = x.pos.clone().addScaledVector(x.d, 34).add(V(10, 5, 0));
      const at = x.dead ? p.position.clone().addScaledVector(x.d, 6) : x.pos;
      x.aim = x.aim && x.dead ? x.aim.lerp(at, 0.06) : x.pos.clone();
      aimCam(x.eye, x.aim, 56, 7, x.dead ? 0.01 * Math.exp(-(t - 1.25) * 1.5) : 0.002);
    },
  }, ['PAKISTAN', 'DOGFIGHT', 'JF-17, guns, close in']);
  scene('b_pit', {
    ...IN, theater: 'poonch', sun: 20, jet: 'rafale', view: 'cockpit', hud: true, bars: true, grade: undefined, dur: 2.5, punch: 0.6, warm: 60,
    setup(x) { x.v = [jet('j10c', 'hostile', 'J-10CE'), jet('jf17', 'hostile', 'JF-17C')]; },
    start(x) { x.h = sunny(1, 120); place(V(0, 5600, 3600), x.h, 250); x.v.forEach((v, k) => put(v, p.position.clone().addScaledVector(dirOf(x.h - 6 + k * 12), 7000).add(V(0, 500, 0)), dirOf(x.h + 170), 0, 250)); lock(x.v[0], 1); },
    step(t, x) { fly(dirOf(x.h + t * 16, 1), 0.95); },
  }, ['INDIA', 'YOU ARE IN THE SEAT', 'Rafale, with a working cockpit']);
  const ARMY = { theater: 'thar', sun: 12, dur: 5, warm: 70, punch: 1.2, grade: 'hot', seed: 6 };
  scene('b_tanks', {
    ...IN, ...ARMY,
    setup(x) {
      x.at = open(-1000, -1500, 3500, 260);
      x.own = [0, 1, 2, 3].map((k) => unit('tank', 'T-90S BHISHMA TANK', 'friendly', x.at.x + k * 22 - 36, x.at.z - k * 17));
      x.foe = [0, 1, 2, 3].map((k) => unit('tank', 'AL-KHALID-I TANK', 'hostile', x.at.x + k * 34 - 40, x.at.z - 190 - (k % 2) * 24));
      [...x.own, ...x.foe].forEach((v) => { v.filmed = true; });
    },
    start(x) { hidePlayer(6000); x.n = 0; x.own.forEach((v) => face(v, 0)); x.foe.forEach((v) => face(v, 180)); },
    step(t, x) {
      still();
      x.own.forEach((v) => { if (v.alive) drive(v, 0, 9); });
      x.foe.forEach((v) => { if (v.alive) drive(v, 180, 7); });
      if (t > 0.6 + x.n * 0.3125 && x.n < 13) {
        const ours = x.n % 2 === 0; const live = [x.own, x.foe].map((l) => l.filter((v) => v.alive));
        const from = live[ours ? 0 : 1][x.n % live[ours ? 0 : 1].length]; const to = live[ours ? 1 : 0][(x.n * 3) % live[ours ? 1 : 0].length];
        if (from && to) {
          const d = to.position.clone().sub(from.position).normalize();
          c.effects.explosion(from.position.clone().addScaledVector(d, 7), 3.5);
          const kill = [4, 7, 10].includes(x.n);
          c.effects.groundBurst(to.position.clone().add(kill ? V() : V(9 - x.n, -2, 10)), 6);
          if (kill && live[ours ? 1 : 0].length > 1) c.damageVector(to, 9999, from.position, 'GUN', true);
        }
        x.n++;
      }
    },
    cam(t, x) { const a = x.own[0].position; const u = t / 5; aimCam(above(a.clone().add(V(mix(-13, -8, u), 0, mix(18, 25, u))), mix(3.4, 6, u)), a.clone().add(V(34, 0, -90)), 52, 0, 0.003); },
    log: (x) => [...x.own, ...x.foe].map((v) => +v.alive).join(''),
  }, ['INDIA AND PAKISTAN', 'ARMOUR AGAINST ARMOUR', 'T-90S and Al-Khalid in the open desert']);
  scene('b_guns', {
    ...IN, ...ARMY, dur: 2.5,
    setup(x) {
      x.at = open(6000, 4000, 3500, 130);
      x.v = [0, 1, 2].map((k) => unit('artillery', 'BM-21 GRAD ROCKET LAUNCHER', 'friendly', x.at.x + k * 26, x.at.z - k * 9)); x.v.forEach((v) => { v.filmed = true; });
      x.t = V(x.at.x + 2500, x.at.y, x.at.z - 9500); x.n = 0;
    },
    start(x) { hidePlayer(6000); x.v.forEach((v) => face(v, hdgOf(x.t.clone().sub(v.position)))); },
    step(t, x) { still(); while (t > 0.12 + x.n * 0.09 && x.n < 26) { c.war.lob(x.v[x.n % 3], x.t.clone().add(V((x.n * 37) % 300, 0, (x.n * 61) % 300)), 'ROCKET'); x.n++; } },
    cam(t, x) { const b = x.v[0].position; const u = t / 2.5; aimCam(above(b.clone().add(V(mix(-34, -30, u), 0, mix(26, 34, u))), 5), b.clone().add(V(16, mix(8, 18, ease(u)), -10)), 62, 0, 0.004); },
    log: () => c.munitions.length,
  }, ['INDIA', 'ROCKET ARTILLERY', 'A full salvo in seconds']);
  scene('b_helo', {
    ...PK, ...ARMY, sun: 10, grade: 'warm',
    setup(x) { x.v = ['Z-10ME ATTACK HELICOPTER', 'MI-35M HIND', 'Z-10ME ATTACK HELICOPTER', 'MI-35M HIND'].map((l) => { const v = unit('helo', l, 'friendly', 0, 3000); v.filmed = true; return v; }); x.at = open(-9000, -8000, 3500, 200); },
    start(x) { hidePlayer(6000); x.h = hdgOf(sun()) + 28; x.d = dirOf(x.h); x.r = V(-x.d.z, 0, x.d.x); x.y = x.v.map(() => null); x.n = 0; },
    step(t, x) {
      still();
      x.v.forEach((v, k) => {
        const q = x.at.clone().addScaledVector(x.d, -104 - [0, 22, 40, 66][k] + F.sim * 27).addScaledVector(x.r, [7, -20, 24, -6][k]);
        let top = 0; for (const a of [0, 25, 60, 110]) top = Math.max(top, ground(q.x + x.d.x * a, q.z + x.d.z * a));
        const want = Math.max(top, x.at.y) + 9 + k * 2.5; x.y[k] = x.y[k] === null ? want : x.y[k] + (want - x.y[k]) * Math.min(1, F.dt * 1.5);
        q.y = x.y[k] + Math.sin(F.sim * 1.7 + k * 2) * 0.5;
        put(v, q, dirOf(x.h, -7), Math.sin(F.sim * 1.1 + k) * 4, 27);
        v.dustAt = (v.dustAt ?? k * 0.05) + F.dt;
        if (v.dustAt > 0.12) { v.dustAt = 0; c.effects.dust(V(q.x, ground(q.x, q.z) + 1, q.z), x.r.clone().multiplyScalar(Math.random() < 0.5 ? 9 : -9)); }
      });
      while (t > 1.4 + x.n * 0.14 && x.n < 14) { const v = x.v[x.n % 2]; c.war.lob(v, x.at.clone().addScaledVector(x.d, 1500 + x.n * 20), 'ROCKET', true); x.n++; }
    },
    cam(t, x) { const at = above(x.at.clone().addScaledVector(x.r, -3), 5); aimCam(at, x.v[0].position.clone().lerp(x.v[2].position, 0.45), mix(36, 62, ease(t / 3.8)), -3, 0.002 + 0.006 * Math.exp(-Math.pow((t - 3.9) / 0.6, 2))); },
  }, ['PAKISTAN', 'GUNSHIPS', 'Z-10ME and Mi-35M, right on the sand']);
  scene('b_brah', strike('cruise', { left: 5.4 }, { ...IN, theater: 'sialkot', sun: 18, season: 'spring', dur: 5, punch: 1.2 }), ['INDIA', 'BRAHMOS ARRIVES', 'A battery near Sialkot is hit']);

  // =============================== 5. the sea ================================================
  scene('n_salvo', {
    ...PK, theater: 'sircreek', time: 'dusk', sun: 5, dur: 5, punch: 1.2, grade: 'sea', warm: 60, clouds: 0.4,
    setup(x) {
      x.at = wet(-12000, 14000); x.h = sunny(-1, 70); x.d = dirOf(x.h); x.r = V(-x.d.z, 0, x.d.x);
      x.v = [0, 1, 2].map((k) => ship('AZMAT-CLASS MISSILE BOAT', 'type022', 'missile_boat', 'friendly', x.at.clone().addScaledVector(x.r, k * -62).addScaledVector(x.d, k * -70), x.h, 19));
      x.v.forEach((v) => { v.faction = 'friendly'; });
      x.t = ship('INS VISAKHAPATNAM DESTROYER', 'visakhapatnam', 'destroyer', 'friendly', x.at.clone().addScaledVector(x.d, 9500).addScaledVector(x.r, 2500), x.h);
    },
    start(x) { hidePlayer(1500); p.position.copy(x.at).add(V(0, 1500, 5000)); x.n = 0; },
    step(t, x) { still(); x.v.forEach((v) => steer(v, x.h)); if (t > 0.5 + x.n * 0.625 && x.n < 7) { c.launchSeaSkimmer(x.v[x.n % 3], x.t, 1); x.n++; } },
    cam(t, x) { const u = t / 5; const b = x.v[0].position; aimCam(b.clone().addScaledVector(x.d, mix(84, 58, u)).addScaledVector(x.r, mix(52, 60, u)).setY(sea() + mix(6, 12, u)), b.clone().addScaledVector(x.d, -14).addScaledVector(x.r, -20).setY(sea() + mix(6, 14, u)), 54, -2, 0.003); },
    log: () => c.munitions.length,
  }, ['PAKISTAN', 'MISSILE BOATS', 'Azmat class, fast and hard to hit']);
  scene('n_hit', strike('antiship', { left: 5 }, {
    ...IN, theater: 'sircreek', time: 'golden', sun: 9, dur: 5, grade: 'sea', punch: 1.2,
    targets(x) { x.own = ship('INS VISAKHAPATNAM DESTROYER', 'visakhapatnam', 'destroyer', 'friendly', wet(3000, 25000), 300); x.foe = ship('PNS TUGHRIL FRIGATE', 'type054a', 'destroyer', 'hostile', wet(-12000, 14000), 40); x.foe.hp = 40; },
  }), ['INDIA', 'BRAHMOS AT SEA', 'Two missiles, low over the waves']);
  scene('n_sub', strike('subcruise', { skip: 0 }, { ...PK, theater: 'sircreek', time: 'dawn', sun: 7, dur: 5, grade: 'sea', punch: 1, slow: 0.42 }), ['PAKISTAN', 'BABUR-3', 'A submarine fires from below the surface']);
  scene('n_torp', strike('torpedo', { left: 7.5 }, {
    ...PK, theater: 'sircreek', time: 'dawn', sun: 9, dur: 5, grade: 'sea', punch: 1, wait: 0.7,
    targets(x) { x.foe = ship('INS RAJPUT-CLASS DESTROYER', 'kresta', 'destroyer', 'hostile', wet(0, 20000), 60); x.foe.hp = 40; },
  }), ['PAKISTAN', 'TORPEDO RUN', 'The Hangor boats strike from the deep']);

  // =============================== 6. breaking through ========================================
  scene('d_map', {
    ...PK, theater: 'sialkot', time: 'dusk', dur: 2.5, jet: 'jf17', hud: true, bars: true, map: true, view: 'chase', punch: 1, grade: 'cold', season: 'spring', warm: 60,
    setup(x) {
      const e = s.world.layout.enemyBase; const h = s.world.layout.homeBase; c.layout = s.world.layout;
      c.structures.spawn(c.layout);
      [['sam', 'S-400 SUDARSHAN BATTERY', 'hostile', e.x - 6000, e.z + 1500], ['sam', 'AKASH BATTERY', 'hostile', e.x - 9500, e.z - 4000], ['ballistic', 'FATAH-II MISSILE LAUNCHER', 'friendly', h.x + 3500, h.z - 1500], ['ballistic', 'SHAHEEN-III MISSILE LAUNCHER', 'friendly', h.x + 1500, h.z - 5000]].forEach((a) => unit(...a));
      x.j = ['rafale', 'su30'].map((k) => jet(k)); x.f = [jet('j10c', 'friendly', 'J-10CE')];
      [['TALON 1', 'RAFALE'], ['TALON 2', 'SU-30MKI']].forEach(([n, m], k) => { x.j[k].callsign = n; x.j[k].typeLabel = m; }); x.f[0].callsign = 'SHAHEEN 1';
    },
    start(x) { place(V(-9000, 2600, 3500), 85, 230); x.j.forEach((v, k) => put(v, V(6000 + k * 2500, 4200, -5500 + k * 6000), dirOf(265), 0, 250)); put(x.f[0], V(-8000, 3000, -2500), dirOf(85), 0, 250); },
    step() { fly(dirOf(85, 0), 0.8); p.hp = p.maxHp; },
  }, ['PAKISTAN', 'YOU GIVE THE ORDER', 'Pick the target on the map and the missile force fires']);
  const drones = (n, faction) => Array.from({ length: n }, (_, k) => { const v = c.spawnVector({ callsign: `D${k}`, typeLabel: 'YIHA-III, IN THE SHAPE OF A SHAHED-136', faction, kind: 'drone', aircraftGlbKey: 'b2', raidTargetId: 'x', position: V(0, 5000, 0), headingDeg: 0, speedMps: 60 }); v.filmed = true; v.raidTargetId = undefined; v.mesh?.scale.setScalar(1.7); v.fireCooldown = 999; return v; });
  scene('d_swarm', {
    ...PK, theater: 'sialkot', time: 'dusk', sun: 3, dur: 5, punch: 1.2, season: 'spring', clouds: 0.4, warm: 60,
    setup(x) { x.v = drones(18, 'friendly'); x.at = open(2000, 1000, 3000, 200); },
    start(x) { hidePlayer(6000); x.h = hdgOf(sun()) + 150; x.d = dirOf(x.h); x.r = V(-x.d.z, 0, x.d.x); x.y = ground(x.at.x, x.at.z) + 62; x.o = x.v.map((_, k) => V((((k * 37) % 19) - 9) * 3.6, (((k * 23) % 11) - 5) * 1.9, -(k * 7) + 20)); },
    step(t, x) { still(); x.v.forEach((v, k) => { const o = x.o[k]; const q = x.at.clone().addScaledVector(x.d, o.z + F.sim * 46).addScaledVector(x.r, o.x + Math.sin(F.sim * 0.7 + k) * 1.5); q.y = x.y + o.y + Math.sin(F.sim * 1.3 + k * 2) * 0.8; put(v, q, x.d, Math.sin(F.sim + k) * 5, 46); }); },
    cam(t, x) { const u = t / 5; const q = x.at.clone().addScaledVector(x.d, F.sim * 46 + mix(56, 40, u)).addScaledVector(x.r, mix(-13, 7, u)); q.y = x.y + mix(-7, 5, u); aimCam(q, x.at.clone().addScaledVector(x.d, F.sim * 46 - 60).setY(x.y + 1), 50, mix(-3, 3, u), 0.0015); },
    log: (x) => x.v.slice(0, 6).map((v) => [v.alive, v.mesh?.visible, v.mesh?.parent ? 1 : 0, v.mesh?.children.length, v.mesh?.scale.x, Math.round(v.mesh?.position.distanceTo(cam.position))].join()),
  }, ['PAKISTAN', 'THE DRONES GO FIRST', 'Yiha-III in swarms, low across the border']);
  scene('d_wall', {
    ...PK, theater: 'sialkot', time: 'dusk', weather: 'fair', sun: 1.6, clouds: 0.3, dur: 5, punch: 1.2, grade: 'cold', season: 'spring', warm: 70, seed: 3,
    setup(x) {
      x.at = open(12000, -4000, 3500, 160);
      x.b = [['sam', 'S-400 SUDARSHAN BATTERY'], ['sam', 'AKASH BATTERY'], ['aaa', 'L/70 FLAK GUN'], ['shorad', 'TUNGUSKA GUN-MISSILE SYSTEM'], ['aaa', 'L/70 FLAK GUN']].map(([k, l], i) => { const v = unit(k, l, 'hostile', x.at.x + [0, 62, 22, 44, 84][i], x.at.z + [0, -28, 30, 26, 20][i]); v.radarEmitting = false; return v; });
      x.v = drones(16, 'friendly');
    },
    start(x) { hidePlayer(6000); x.y = x.at.y + 215; x.o = x.v.map((_, k) => V(-110 + ((k * 97) % 330), ((k * 41) % 110), -430 - ((k * 61) % 330))); x.n = x.m = x.k = 0; },
    step(t, x) {
      still();
      x.v.forEach((v, k) => { if (!v.alive) return; v.hp = 500; const o = x.o[k]; put(v, V(x.at.x + o.x, x.y + o.y - F.sim * 9, x.at.z + o.z + F.sim * 34), dirOf(180, -8), 0, 52); });
      const live = x.v.filter((v) => v.alive);
      if (t > 0.25 + x.n * 0.33 && x.n < 13 && live.length) { c.launchSam(x.b[x.n % 2], live[(x.n * 5) % live.length].id); x.n++; }
      while (t > x.k * 0.045 && live.length) { const from = x.b[2 + (x.k % 3)]; const to = live[Math.floor(x.k / 9) % live.length].position; c.spawnTracerBurst(from, to.clone().add(V(Math.sin(x.k * 1.7) * 26, Math.cos(x.k * 2.3) * 20, 0))); x.k++; }
      if (t > 0.9 + x.m * 0.3125 && x.m < 11 && live.length > 5) { const v = live[(x.m * 7) % live.length]; x.m++; v.hp = 1; c.damageVector(v, 900, x.at, 'SAM', false); c.effects.explosion(v.position.clone(), 24); }
    },
    cam(t, x) { const u = t / 5; aimCam(above(x.at.clone().add(V(mix(-52, -40, u), 0, mix(118, 104, u))), 3.4), x.at.clone().add(V(48, mix(70, 104, ease(u)), -170)), 62, -2, 0.004); },
    log: (x) => [x.v.filter((v) => v.alive).length, c.munitions.length],
  }, ['INDIA', 'THE WALL OF FIRE', 'S-400, Akash, Tunguska and flak answer at once']);
  scene('d_radar', {
    ...PK, theater: 'sialkot', time: 'dusk', weather: 'fair', sun: 1, clouds: 0.3, dur: 5, punch: 1.2, grade: 'cold', season: 'spring', warm: 70,
    setup(x) {
      x.at = open(14000, -5500, 3000, 130); x.t = unit('c2_radar', 'IACCS SWORDFISH RADAR C2', 'hostile', x.at.x, x.at.z); x.q = [0, 1, 2].map((k) => unit('truck', 'STALLION SUPPLY TRUCK', 'hostile', x.at.x - 28 - k * 15, x.at.z + 20 + k * 6));
      x.v = drones(4, 'friendly');
    },
    start(x) { hidePlayer(6000); x.hit = 0; x.v.forEach((v, k) => { v.hp = 1e5; v.t0 = [1.5, 2.5, 3.1, 3.75][k]; v.to = [x.t.position, x.q[0].position, x.q[2].position, x.t.position][k].clone(); }); },
    step(t, x) {
      still();
      x.v.forEach((v, k) => {
        if (!v.alive) return;
        const left = v.t0 - t; const d = dirOf(20 + k * 9, -24);
        put(v, v.to.clone().addScaledVector(d, -Math.max(0, left) * 95), d, 0, 95);
        if (left <= 0) { v.hp = 1; c.damageVector(v, 1e6, v.to, 'GUN', false); c.effects.groundBurst(v.to.clone(), 17); c.effects.explosion(v.to.clone().add(V(0, 5, 0)), 22); x.hit = t; if (k === 1) c.damageVector(x.q[0], 9999, v.to, 'GUN', true); if (k === 2) c.damageVector(x.q[2], 9999, v.to, 'GUN', true); if (k === 3) c.damageVector(x.t, 9999, v.to, 'GUN', true); }
      });
    },
    cam(t, x) { const u = t / 5; aimCam(above(x.at.clone().add(V(mix(58, 66, u), 0, mix(62, 76, u))), mix(5, 9, u)), x.at.clone().add(V(-8, mix(15, 11, u), 0)), 50, 2, 0.002 + (x.hit ? 0.014 * Math.exp(-(t - x.hit) * 2.2) : 0)); },
  }, ['PAKISTAN', 'THROUGH THE GAP', 'The radar goes, and the shield is blind']);
  scene('d_fatah', {
    ...PK, theater: 'sialkot', time: 'dusk', weather: 'fair', sun: 0.6, clouds: 0.3, dur: 5, punch: 1.4, grade: 'cold', season: 'spring', warm: 70,
    slow: 0.55,
    setup(x) { x.at = open(-9000, 5000, 3500, 130); x.v = [0, 1, 2, 3, 4].map((k) => { const v = unit('ballistic', 'FATAH-II MISSILE LAUNCHER', 'friendly', x.at.x + k * 46, x.at.z - k * 34); v.filmed = true; return v; }); x.n = 0; },
    start(x) { hidePlayer(6000); x.v.forEach((v) => face(v, 80)); },
    step(t, x) { still(); if (t > 0.3 + x.n * 0.625 && x.n < 7) { const v = x.v[(x.n * 2) % 5]; c.war.lob(v, x.at.clone().add(V(24000, 0, -9000 + x.n * 900)), 'BALLISTIC'); c.effects.launchBlast(v.position.clone()); x.n++; } },
    cam(t, x) { const u = t / 5; const b = x.v[1].position; aimCam(above(b.clone().add(V(mix(-78, -66, u), 0, mix(84, 96, u))), 3.4), b.clone().add(V(24, mix(10, 58, ease((t - 0.4) / 3)), -20)), mix(50, 66, ease(t / 3)), -2, 0.006); },
    log: () => c.munitions.map((m) => [m.kind, Math.round(m.position.y)].join(':')).join(' '),
  }, ['PAKISTAN', 'FATAH-II, ALL AT ONCE', 'More missiles than any shield can stop']);
  scene('d_babur', strike('cruise', { left: 14 }, { ...PK, theater: 'poonch', time: 'dawn', sun: 7, dur: 5, grade: 'cold', punch: 1 }), ['PAKISTAN', 'BABUR', 'It hides behind the ridges all the way in']);
  scene('d_s400', strike('ballistic', { left: 4.4 }, { ...PK, theater: 'thar', time: 'dusk', sun: 4, dur: 5, grade: 'hot', punch: 1.3 }), ['PAKISTAN', 'THE S-400 IS DOWN', 'Straight onto the battery']);
  scene('d_deep', {
    ...PK, theater: 'thar', time: 'dusk', sun: 5, dur: 7.5, punch: 1.4, grade: 'hot', warm: 80, seed: 5,
    setup(x) { c.layout = s.world.layout; c.structures.spawn(c.layout); x.all = c.vectors.filter((v) => v.structure); x.b = c.layout.enemyBase; },
    start(x) {
      hidePlayer(6000);
      const want = ['fuel', 'hangar', 'hangar', 'ammo', 'tower', 'radar', 'hangar'];
      const left = [...x.all]; x.t = [];
      for (const w of want) { const i = left.findIndex((v) => v.structure === w); if (i >= 0) x.t.push(left.splice(i, 1)[0]); }
      x.mid = x.t.reduce((a, v) => a.add(v.position), V()).multiplyScalar(1 / Math.max(1, x.t.length)); x.n = 0; x.hit = -9;
      x.a = sunny(1, 40);
    },
    step(t, x) {
      still();
      if (t > 0.9 + x.n * 0.625 && x.n < x.t.length) { const v = x.t[x.n++]; const at = v.position.clone(); c.damageVector(v, 1e6, at, 'BALLISTIC', true); c.effects.groundBurst(at.clone(), 40); c.effects.explosion(at.clone().add(V(0, 9, 0)), 48); x.hit = t; }
    },
    cam(t, x) { const u = t / 7.5; const d = dirOf(x.a + t * 3); aimCam(above(x.mid.clone().addScaledVector(d, -mix(420, 330, ease(u))), mix(66, 96, u)), x.mid.clone().add(V(0, mix(12, 34, u), 0)), 48, 0, 0.0015 + 0.008 * Math.exp(-(t - x.hit) * 2)); },
    log: (x) => [x.t.map((v) => v.structure).join(), Math.round(x.mid.x), Math.round(x.mid.z)],
  }, ['PAKISTAN', 'DEEP STRIKE', 'Hangars, fuel and radar, far behind the front']);
  scene('d_shield', {
    ...PK, theater: 'sialkot', time: 'night', weather: 'clear', dur: 5, warm: 70, grade: 'moon', season: 'spring', punch: 1.2,
    setup(x) { x.at = open(-14000, 6500, 3000, 130); x.b = unit('sam', 'HQ-19 BATTERY', 'friendly', x.at.x, x.at.z, { missileShield: 'high' }); x.f = unit('ballistic', 'PRALAY MISSILE LAUNCHER', 'hostile', x.at.x + 17000, x.at.z - 5000); },
    start(x) {
      hidePlayer(6000); x.b.roundsLeft = 8; x.b.pointDefenceCooldown = 0.6;
      for (const o of [0, 700, -800]) c.war.lob(x.f, x.b.position.clone().add(V(500 + o, 0, 900)), 'BALLISTIC');
      x.m = c.munitions.filter((q) => q.kind === 'BALLISTIC');
      for (const [k, m] of x.m.entries()) { const skip = 39 - k; m.position.addScaledVector(m.velocity, skip); m.position.y -= 0.5 * 9.81 * skip * skip; m.velocity.y -= 9.81 * skip; m.age = skip; m.prevPosition.copy(m.position); }
    },
    step(t, x) { still(); x.b.pointDefenceCooldown = Math.min(x.b.pointDefenceCooldown, 0.7); },
    cam(t, x) { const b = x.b.position; const i = c.interceptors[0]; const far = i ? i.mesh.position.distanceTo(b) : x.far ?? 0; x.far = Math.max(x.far ?? 0, far); aimCam(above(b.clone().add(V(-34, 0, 44)), 3), b.clone().add(V(8, mix(9, 60, ease((t - 0.8) / 2.2)), -14)), mix(54, 72, ease((t - 0.8) / 2)), 0, 0.003 + 0.006 * Math.exp(-Math.abs(t - 1))); },
    log: (x) => [c.interceptors.length, x.m.map((m) => [m.alive, Math.round(m.position.y)].join()).join(' ')],
  }, ['PAKISTAN', 'INDIA ANSWERS WITH PRALAY', 'HQ-19 interceptors climb to meet it']);

  // =============================== 7. space ======================================================
  const orbit = { targets() {}, dur: 5 };
  scene('s_shakti', strike('asat', { skip: 0 }, { ...IN, theater: 'thar', time: 'dusk', sun: 4, ...orbit, punch: 1.2 }), ['INDIA', 'SHAKTI', 'A missile that reaches for orbit']);
  scene('s_kill', strike('asat', { left: 3.6 }, { ...PK, theater: 'thar', time: 'day', ...orbit, dur: 7.5, wait: 2.2, punch: 0.8 }), ['PAKISTAN', 'WAR IN SPACE', 'India\'s eye in orbit goes dark']);

  // =============================== 8. the last order =================================================
  const three = (side) => () => { const e = c.layout.enemyBase; for (const [a, b] of [[0, 0], [7000, -3000], [-7000, 4000]]) battery(e.x + a, e.z + b, side, 2); };
  scene('z_quiet', {
    ...IN, theater: 'poonch', time: 'night', weather: 'clear', dur: 5, punch: 0, grade: 'moon', clouds: 0.25,
    start(x) { hidePlayer(6000); x.at = V(-1500, 0, 3500); x.h = 320; x.y = ground(x.at.x, x.at.z) + 900; },
    step: still,
    cam(t, x) { const e = x.at.clone().addScaledVector(dirOf(x.h), t * 40); e.y = Math.max(x.y, ground(e.x, e.z) + 260); aimCam(e, e.clone().addScaledVector(dirOf(x.h, mix(-6, 7, ease(t / 5))), 1000), 50); },
    over: (t) => line('THEN COMES THE ORDER NOBODY WANTS', t - 0.6, 4.2, 850, 44, 9),
  });
  scene('z_agni', strike('strategic', { skip: 0 }, { ...IN, theater: 'thar', time: 'dusk', weather: 'fair', sun: 0.8, clouds: 0.25, grade: 'cold', dur: 5, punch: 0.6 }), ['INDIA', 'AGNI-V', 'Thermonuclear, out of the silo']);
  scene('z_shaheen', strike('strategic', { skip: 0, massive: true }, { ...PK, theater: 'thar', time: 'dusk', weather: 'fair', sun: 0.8, clouds: 0.25, grade: 'cold', dur: 5, punch: 0.6, targets: three('pakistan') }), ['PAKISTAN', 'SHAHEEN-III', 'Thermonuclear, three at once']);
  scene('z_space', strike('strategic', { skip: 29.2, massive: true }, { ...PK, theater: 'thar', time: 'dawn', dur: 5, punch: 0.4, targets: three('pakistan') }), ['BOTH SIDES', 'ABOVE THE WORLD', 'Nothing can call them back']);
  scene('z_hit', strike('strategic', { left: 2.6, massive: true }, { ...PK, theater: 'thar', time: 'dusk', sun: 3, dur: 12.5, punch: 0, targets: three('pakistan') }));
  shots.z_hit.over = (t) => line('NOBODY WINS THIS ONE', t - 9.7, 2.7, 850, 46, 12);

  // =============================== 9. the sky again ====================================================
  scene('e_end', {
    ...PK, theater: 'sircreek', time: 'dawn', sun: 5, dur: 12.5, jet: 'jf17', punch: 0.4, clouds: 0.5, warm: 60,
    setup(x) { x.w = jet('tejas', 'friendly'); },
    start(x) { x.h = hdgOf(sun()) + 10; place(V(-9000, 2300, 12000), x.h, 220); },
    step(t, x) { fly(dirOf(x.h, 1), 0.85); put(x.w, rel(p, 27, -1 + Math.sin(F.sim) * 0.5, -6), dirOf(x.h, 1), Math.sin(F.sim * 0.8) * 1.5, 220); },
    cam(t) { const u = t / 12.5; aimCam(rel(p, mix(8, 18, u), mix(3, 13, u), mix(-34, -96, ease(u))), rel(p, 13, mix(3, 17, u), 30), 46, mix(-2, 2, u)); },
    over(t) {
      g.fillStyle = `rgba(6,8,16,${0.3 * ease((t - 1.8) / 0.8)})`; g.fillRect(0, EDGE, W, H - 2 * EDGE);
      const a = ease((t - 2.2) / 1.2);
      if (a > 0) {
        g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 40;
        spaced('PARVAAZ', W / 2, 430, 190, 600, 28, 'center');
        g.globalAlpha = a * ease((t - 3.6) / 0.9);
        spaced('INDIA', W / 2 - 70, 520, 50, 600, 9, 'right', INDIA); spaced('V', W / 2, 517, 34, 500, 0, 'center'); spaced('PAKISTAN', W / 2 + 56, 520, 50, 600, 9, 'left', PAK);
        g.globalAlpha = a * ease((t - 5) / 0.9);
        spaced(`${window.WAR_MISSIONS ?? 16} MISSIONS.  AIR, LAND, SEA, SPACE.  CHOOSE YOUR SIDE.`, W / 2, 610, 34, 500, 5, 'center', 'rgba(255,255,255,0.94)');
        g.globalAlpha = a * ease((t - 6.2) / 1);
        g.font = '104px "Noto Nastaliq Urdu"'; g.textAlign = 'center'; g.fillStyle = '#ffd0ae'; g.fillText('پرواز', W / 2, 850);
        g.restore();
      }
      const b = ease((t - 10.6) / 1.7); if (b > 0) { g.fillStyle = `rgba(0,0,0,${b})`; g.fillRect(0, 0, W, H); }
    },
  });
  window.addShots(shots);
  // The second film is built from the same tools.
  window.warKit = { raw, base, caption, line, slam, inOut, sea, sun, hdgOf, above, still, face, sunny, drive, open, wet, ship, steer, order, watch, strike, battery, wing, column, salvo, drones, orbit, three, INDIA, PAK, RED, EDGE };
})();
