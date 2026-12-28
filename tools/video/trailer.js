/* The trailer: 100 beats a minute, so a beat is 36 frames and a bar is 2.4 seconds. */
(() => {
  const F = window.film;
  const { litSpot, s, c, p, V, ease, mix, clamp, dirOf, place, fly, put, ground, aimCam, rel, jet, unit, mine, hidePlayer, setCtrl, spaced, g, W, H } = F;
  const sea = () => s.world.currentTheater.waterLevelM;
  const sun = () => s.world.sunDirection.clone();
  const flat = (v) => V(v.x, 0, v.z).normalize();
  const hdgOf = (d) => (Math.atan2(d.x, -d.z) * 180) / Math.PI;
  const orbit = (body, az, el, d) => rel(body, Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
  const above = (v, h) => { v.y = Math.max(v.y, ground(v.x, v.z) + h); return v; };
  const still = () => { setCtrl({}); s.aircraftMesh.root.visible = false; };
  const lock = (v, slot) => { c.setMasterModeSlot(slot); c.missileCooldown = 0; c.lockedTargetId = v.id; c.radarLockProgress = 1; };

  /** Heavy slanted words that slam in. */
  const slam = (text, t, y = H / 2 + 50, size = 170, color = '#fff') => {
    const k = 1 + 0.9 * Math.exp(-t * 16);
    g.save();
    g.globalAlpha = clamp(t / 0.06, 0, 1);
    g.translate(W / 2, y);
    g.transform(1, 0, -0.16, 1, 0, 0);
    g.scale(k * (1 + t * 0.018), k * (1 + t * 0.018));
    g.shadowColor = 'rgba(0,0,0,0.8)';
    g.shadowBlur = 46;
    spaced(text, 0, 0, size, 600, size * 0.07, 'center', color);
    g.restore();
  };
  const label = (big, small, t, dur) => {
    const a = clamp(t / 0.12, 0, 1) * clamp((dur - t) / 0.12, 0, 1);
    g.save();
    g.globalAlpha = a;
    g.shadowColor = 'rgba(0,0,0,0.8)';
    g.shadowBlur = 20;
    const x = 110 - 40 * (1 - ease(t / 0.2));
    g.fillStyle = '#ff5a1f';
    g.fillRect(x, H - 252, 7, small ? 84 : 56);
    spaced(big, x + 28, H - 206, 56, 600, 5);
    if (small) spaced(small, x + 29, H - 172, 25, 500, 3, 'left', 'rgba(255,255,255,0.8)');
    g.restore();
  };
  const logo = (t, y, sub) => {
    slam('PARVAAZ', t, y, 230);
    g.save();
    g.globalAlpha = ease((t - 0.45) / 0.5);
    g.shadowColor = 'rgba(0,0,0,0.8)';
    g.shadowBlur = 24;
    if (sub) spaced(sub, W / 2, y + 104, 46, 600, 13, 'center', 'rgba(255,255,255,0.92)');
    g.restore();
  };
  const base = { warm: 30, clouds: 0.4, flash: false, blur: true, grade: 'warm' };
  const add = (o) => window.addShots(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...base, ...v }])));

  add({
    // ---- waking up ------------------------------------------------------------
    t_carrier: {
      theater: 'pacific', sun: 5, az: 70, jet: 'fa18', dur: 5.2, fadeIn: 1.8, grade: 'sea',
      start() { hidePlayer(1500); },
      step: still,
      cam(t) {
        const u = t / 5.2;
        aimCam(V(mix(330, 372, u), sea() + mix(17, 34, u), mix(1470, 1395, u)), V(mix(470, 500, u), sea() + mix(26, 30, u), 1200), 42);
      },
    },
    t_nozzle: {
      theater: 'alpine', sun: 9, az: 132, jet: 'su57', dur: 1.8, punch: 0.6,
      start() { place(V(0, 5000, 5000), 20, 240); },
      step() { fly(dirOf(20, 0), 1); },
      cam(t) { aimCam(rel(p, mix(5, 3.4, t / 1.8), mix(1.9, 1.2, t / 1.8), -14.5), rel(p, 0.4, 0.2, -5), 44); },
    },
    t_canopy: {
      theater: 'alpine', sun: 9, az: 132, jet: 'f22', dur: 1.8, punch: 0.6,
      start() { place(V(0, 5000, 5000), 60, 240, 0, -16); },
      step() { fly(dirOf(58, 0), 0.8); },
      cam(t) { aimCam(rel(p, mix(3.6, 4.4, t / 1.8), 2.4, mix(12.5, 10.5, t / 1.8)), rel(p, 0, 0.8, 4), 40); },
    },
    t_pit: {
      theater: 'alpine', sun: 9, az: 100, jet: 'fa18', view: 'cockpit', dur: 2.8, hud: true, bars: true, punch: 0.6,
      start() { place(V(0, ground(0, 3600) + 700, 3600), 0, 240); },
      step(t) { fly(dirOf(t < 0.5 ? 0 : (t - 0.5) * 48, 2), 0.95); },
    },
    t_silhouette: {
      theater: 'pacific', sun: 5, az: 200, clouds: 0.5, jet: 'j20', dur: 4,
      start(x) { x.h = hdgOf(sun()) + 62; place(V(0, 2300, 4000), x.h, 230); },
      step(t, x) { fly(dirOf(x.h - t * 3, 1), 0.85); },
      cam(t) {
        const at = p.position.clone().addScaledVector(sun(), -mix(46, 30, t / 4)).add(V(0, mix(-1, 1, t / 4), 0));
        aimCam(at, rel(p, 0, 0, 1), 40, mix(-6, 3, t / 4));
      },
    },
    // A jet screams straight over the lens, and the music drops.
    t_buzz: {
      theater: 'canyon', sun: 14, az: 150, jet: 'su35', dur: 2.6,
      start(x) {
        x.at = litSpot(0, 2500, 3000, 0.25).add(V(0, 5, 0));
        x.d = dirOf(20, 0);
        place(x.at.clone().addScaledVector(x.d, -430).add(V(0, 13, 0)), 20, 250);
      },
      slow: (t) => (t < 1.3 ? 1 : t < 1.7 ? mix(1, 0.28, ease((t - 1.3) / 0.4)) : t < 2.1 ? 0.28 : 1.3),
      step(t, x) { fly(x.d, 1); p.position.y = x.at.y + 11; },
      cam(t, x) {
        const to = p.position.clone();
        aimCam(above(x.at.clone().add(V(4, 0, 0)), 2.5), to, clamp(700 / to.distanceTo(x.at), 26, 84), 0, 0.012 * clamp(1 - to.distanceTo(x.at) / 140, 0, 1));
      },
    },
    t_title: {
      theater: 'alpine', sun: 7, az: 40, clouds: 0.5, jet: 'f22', dur: 3.8, punch: 1.6,
      start() { place(V(0, 4900, 3000), 20, 250); },
      step() { fly(dirOf(20, 1), 1); },
      cam(t) { aimCam(rel(p, mix(-7, 7, t / 3.8), 4, mix(-30, -50, t / 3.8)), rel(p, 0, 12, 40), 46, mix(5, -3, t / 3.8)); },
      over(t) { g.fillStyle = 'rgba(6,10,20,0.34)'; g.fillRect(0, 132, W, H - 264); logo(t, 520, 'TAKE THE SKY'); },
    },
    // ---- low and fast ------------------------------------------------------------
    t_canyon: {
      theater: 'canyon', sun: 32, az: 150, jet: 'f16', dur: 4, punch: 1,
      start(x) { x.h = 0; x.turn = 0; x.y = ground(0, 3600) + 130; x.pos = V(0, x.y, 3600); place(x.pos, 0, 270); },
      step(t, x) {
        // Follows the lowest way through, banking into each turn.
        let best = 0; let low = Infinity;
        for (let a = -60; a <= 60; a += 6) {
          const e = dirOf(x.h + a);
          let m = Math.abs(a) * 1.5;
          for (const r of [250, 500, 800, 1200]) m = Math.max(m, ground(x.pos.x + e.x * r, x.pos.z + e.z * r) + Math.abs(a) * 1.5);
          if (m < low) { low = m; best = a; }
        }
        x.turn += (clamp(best * 1.2, -34, 34) - x.turn) * Math.min(1, F.dt * 2.4);
        x.h += x.turn * F.dt;
        const d = dirOf(x.h);
        let top = 0;
        for (let q = -40; q <= 420; q += 40) for (const w of [-14, 0, 14]) top = Math.max(top, ground(x.pos.x + d.x * q + d.z * w, x.pos.z + d.z * q - d.x * w));
        const y0 = x.y;
        x.y += (top + 42 - x.y) * Math.min(1, F.dt * 1.9);
        x.pos.addScaledVector(d, 270 * F.dt); x.pos.y = x.y;
        const dir = V(d.x, F.dt > 1e-4 ? clamp((x.y - y0) / (270 * F.dt), -0.4, 0.4) : 0, d.z).normalize();
        fly(dir, 1);
        p.position.copy(x.pos); p.velocity.copy(dir).multiplyScalar(270); p.quaternion.copy(F.look(dir, x.turn * 2));
      },
      cam(t) { aimCam(above(rel(p, mix(-7, 6, t / 4), 2.6, mix(-21, -17, t / 4)), 3), rel(p, 0, 1, 30), 74, mix(-8, 8, t / 4), 0.0025); },
      log: () => Math.round(p.position.y - ground(p.position.x, p.position.z)),
    },
    t_wave: {
      theater: 'pacific', sun: 9, az: 200, jet: 'su34', dur: 3, punch: 1, grade: 'sea',
      start(x) { x.h = hdgOf(sun()) + 105; place(V(-2500, sea() + 14, 5200), x.h, 290); },
      step(t, x) { fly(dirOf(x.h, 0), 1); p.position.y = sea() + 13 + Math.sin(t * 2); p.velocity.y = 0; },
      cam(t) { aimCam(rel(p, mix(11, 5, t / 3), mix(-3, 1.5, t / 3), mix(19, 24, t / 3)), rel(p, 0, 0.6, 0), 52, -5, 0.002); },
    },
    t_merge: {
      theater: 'alpine', sun: 16, az: 132, jet: 'rafale', dur: 3, punch: 1,
      setup(x) { x.v = jet('su57', 'friendly'); },
      start(x) {
        place(V(0, 5000, 5000), 20, 280);
        x.d = dirOf(20);
        x.v.hp = 9999;
        x.side = V().crossVectors(x.d, V(0, 1, 0)).normalize();
        x.mid = p.position.clone().addScaledVector(x.d, 215);
        x.e = x.mid.clone().addScaledVector(x.d, 215).addScaledVector(x.side, 5).add(V(0, 16.5, 0));
      },
      slow: (t) => (t < 0.75 ? 0.75 : t < 1 ? mix(0.75, 0.13, ease((t - 0.75) / 0.25)) : t < 2.3 ? 0.13 : 0.8),
      step(t, x) { fly(x.d, 1); x.e.addScaledVector(x.d, -280 * F.dt); put(x.v, x.e, x.d.clone().negate(), 70, 280); },
      cam(t, x) {
        const at = x.mid.clone().addScaledVector(x.side, mix(66, 46, t / 3)).add(V(0, 3, 0));
        aimCam(at, x.mid.clone().addScaledVector(x.side, 2).add(V(0, 7, 0)), 58, mix(-7, 7, t / 3));
      },
    },
    // ---- the fight ------------------------------------------------------------
    t_fox: {
      theater: 'alpine', sun: 10, az: 132, jet: 'f15', dur: 3, punch: 1, grade: 'cold',
      setup(x) { x.v = jet('su35'); },
      start(x) { place(V(0, 5200, 4000), 20, 270); put(x.v, p.position.clone().addScaledVector(dirOf(20), 9000), dirOf(200), 0, 250); x.v.hp = 9999; x.n = 0; },
      step(t, x) {
        const go = t > 0.3 + x.n * 0.6 && x.n < 4;
        if (go) { lock(x.v, 1); x.n++; }
        fly(dirOf(20, 0), 0.95, { launchMissilePressed: go });
      },
      cam(t) { aimCam(rel(p, mix(-15, -19, t / 3), mix(-5, -2, t / 3), mix(21, 9, t / 3)), rel(p, 0, -1, mix(1, 9, t / 3)), 60, 9, 0.0015); },
    },
    t_flares: {
      theater: 'alpine', sun: 8, az: 132, jet: 'su30', dur: 4, punch: 1, grade: 'cold',
      start() { place(V(0, 4700, 3000), 312, 250, 12, 0); },
      slow: (t) => (t < 0.5 ? 1 : 0.55),
      step(t, x) {
        const beat = Math.floor(t / 0.13) !== x.beat;
        x.beat = Math.floor(t / 0.13);
        c.flareCount = 40;
        fly(dirOf(312, 32), 1, { deployCountermeasurePressed: beat && t > 0.35 && t < 3 });
      },
      cam(t) { aimCam(rel(p, mix(5, -9, t / 4), mix(9, 4, t / 4), mix(-34, -44, t / 4)), rel(p, 0, -1, -7), 56, mix(6, -6, t / 4), 0.0015); },
    },
    t_sam: {
      theater: 'canyon', sun: 11, az: 160, clouds: 0.3, dur: 4, punch: 1, grade: 'cold',
      setup(x) { x.b = [0, 1, 2].map((k) => unit('sam', 'S-400 TRIUMF (SA-21)', 'hostile', 300 + k * 52, 2000 - k * 34)); },
      start(x) { hidePlayer(6000); p.position.set(300, ground(300, 2000) + 5600, -7000); x.n = 0; },
      step(t, x) { still(); if (t > 0.3 + x.n * 0.3 && x.n < 9) c.launchSam(x.b[x.n++ % 3], 'player'); },
      cam(t, x) {
        const b = x.b[1].position;
        aimCam(above(b.clone().add(V(mix(-84, -70, t / 4), 0, 92)), 2.6), b.clone().add(V(0, mix(16, 46, ease(t / 2)), 0)), 62, -4, 0.004);
      },
    },
    t_tanks: {
      theater: 'canyon', sun: 17, az: 160, jet: 'a10', dur: 4.6, punch: 1, grade: 'hot',
      setup(x) { x.v = [0, 1, 2, 3, 4].map((k) => unit('tank', 'T-90M PRORYV MBT', 'hostile', 300 + (k % 2) * 26, 2000 - k * 30)); },
      start(x) { const b = x.v[2].position; place(b.clone().add(V(-6, 130, 700)), 1, 215, -9); x.n = 0; },
      slow: (t) => (t > 0.9 && t < 2.6 ? 0.45 : 1),
      step(t, x) {
        fly(dirOf(1, p.position.y > x.v[2].position.y + 55 ? -9 : 8), 1);
        if (F.sim > 0.75 + x.n * 0.16 && x.n < 5) c.damageVector(x.v[x.n++], 9999, p.position, 'AGM-65', true);
      },
      cam(t, x) {
        const b = x.v[2].position;
        aimCam(above(b.clone().add(V(mix(30, 40, t / 4.6), 0, -104)), 3), b.clone().add(V(0, mix(10, 32, ease((t - 1.6) / 1.6)), 10)), mix(46, 70, ease((t - 1.6) / 1.6)), 4, 0.003 + (t > 1 ? 0.008 * Math.exp(-(t - 1) * 1.2) : 0));
      },
    },
    // ---- the big ones, slowly ------------------------------------------------------------
    t_b2: {
      theater: 'pacific', sun: 7, az: 200, clouds: 0.5, jet: 'b2', dur: 5.2,
      start(x) { x.h = hdgOf(sun()) + 180; place(V(0, 2600, 4000), x.h, 200); },
      step(t, x) { fly(dirOf(x.h, 0), 0.7); },
      cam(t) { aimCam(rel(p, mix(-30, 18, t / 5.2), mix(-7, 5, t / 5.2), 44), rel(p, 0, 0, 2), 46, mix(4, -2, t / 5.2)); },
    },
    t_bear: {
      theater: 'pacific', sun: 7, az: 200, clouds: 0.5, jet: 'tu95', dur: 4,
      setup(x) { x.w = ['su35', 'su35'].map((k) => jet(k, 'friendly')); },
      start(x) { x.h = hdgOf(sun()) + 110; place(V(0, 2200, 4000), x.h, 190); x.at = [V(-44, 3, -16), V(44, 3, -16)]; },
      step(t, x) { fly(dirOf(x.h, 0), 0.75); x.w.forEach((v, k) => put(v, rel(p, x.at[k].x, x.at[k].y, x.at[k].z), dirOf(x.h), 0, 190)); },
      cam(t) { aimCam(orbit(p, mix(0.75, 1.25, t / 4), mix(0.03, 0.14, t / 4), mix(94, 78, t / 4)), rel(p, 0, 0, 0), 44, -3); },
    },
    t_strait: {
      theater: 'pacific', sun: 8, az: 112, jet: 'f15', dur: 5, punch: 1, seed: 9, grade: 'sea',
      setup(x) { x.v = unit('ship', 'TYPE 052D DESTROYER', 'hostile', 2500, -4000, { shipClass: 'destroyer' }); },
      start(x) {
        put(x.v, V(2500, sea(), -4000), dirOf(70), 0, 8);
        x.v.speedMps = 8; x.v.hp = 200; x.v.pointDefenceCooldown = 99;
        place(V(2500, sea() + 700, -400), 0, 250);
        c.setWeaponForSlot(3, 'AGM-158C');
        lock(x.v, 3);
        x.first = true;
      },
      slow: (t) => (t > 2.05 && t < 3.6 ? 0.4 : 1),
      step(t, x) {
        fly(dirOf(0, 0), 0.8, { launchMissilePressed: x.first });
        const m = mine();
        if (x.first && m) {
          x.first = false; x.m = m; m.age = 12;
          m.position.set(2480, sea() + 15, -3360); m.prevPosition.copy(m.position); m.velocity.set(0, 0, -285);
        }
        x.v.pointDefenceCooldown = 99;
      },
      cam(t, x) {
        const b = x.v.position;
        if (!x.m || x.m.alive) {
          const m = x.m?.position ?? V(2480, sea() + 15, -3360);
          x.hit = t;
          aimCam(m.clone().add(V(1.1, 1.5, 8)), m.clone().add(V(0, 3, -60)), 62, 0, 0.003);
        } else aimCam(b.clone().add(V(78, 9, 96 + (t - x.hit) * 6)), b.clone().add(V(0, 22, 0)), 60, -4, 0.012 * Math.exp(-(t - x.hit) * 1.4));
      },
      log: (x) => [x.m?.alive, +(x.hit ?? 0).toFixed(2), Math.round(x.v.hp)],
    },
    t_kill: {
      theater: 'alpine', sun: 14, az: 132, jet: 'j10c', dur: 4.2, punch: 1, grade: 'hot',
      setup(x) { x.v = jet('mig31'); },
      start(x) {
        place(V(0, 5000, 4000), 20, 270);
        x.d = dirOf(20);
        x.v.hp = 1e6;
        x.pos = p.position.clone().addScaledVector(x.d, 150).add(V(0, 8, 0));
      },
      slow: (t) => (t > 0.95 && t < 3.3 ? 0.35 : 1),
      step(t, x) {
        if (x.v.alive) { x.pos.copy(p.position).addScaledVector(x.d, 150).add(V(0, 8, 0)); put(x.v, x.pos, x.d, 28, 268); }
        if (F.sim > 0.95 && !x.dead) { x.dead = true; x.v.hp = 1; c.damageVector(x.v, 500, p.position, 'GUN', true); }
        fly(x.dead ? dirOf(20, 9) : x.d, 1, { fireGun: F.sim > 0.25 && F.sim < 0.95 });
      },
      cam(t, x) {
        // In front of the target, looking back. It explodes, and the hunter flies out of the fire.
        if (!x.dead) x.eye = x.pos.clone().addScaledVector(x.d, 34).add(V(10, 5, 0));
        const at = x.dead ? p.position.clone().addScaledVector(x.d, 6) : x.pos;
        x.aim = x.aim && x.dead ? x.aim.lerp(at, 0.06) : x.pos.clone();
        aimCam(x.eye, x.aim, 56, 7, x.dead ? 0.01 * Math.exp(-(t - 0.95) * 1.5) : 0.002);
      },
    },
    t_over: {
      theater: 'pacific', sun: 5, az: 200, jet: 'j35', dur: 3, punch: 1, grade: 'sea',
      start(x) { x.h = 0; place(V(446, sea() + 62, 2050), 0, 250); },
      step() { fly(dirOf(0, 0.6), 1); },
      cam(t) { aimCam(rel(p, mix(-7, 5, t / 3), 4.5, -24), rel(p, 0, -5, 60), 70, mix(-5, 5, t / 3), 0.002); },
    },
    // ---- ending ------------------------------------------------------------
    t_end: {
      theater: 'pacific', sun: 5, az: 200, clouds: 0.5, jet: 'jf17', dur: 7.4, fadeOut: 1.4, punch: 1.4,
      setup(x) { x.w = ['f22', 'su57', 'j20', 'rafale', 'f16', 'su35'].map((k) => jet(k, 'friendly')); },
      start(x) {
        x.h = hdgOf(sun()) + 8;
        place(V(0, 1900, 4000), x.h, 235);
        x.at = [V(-20, -1, -15), V(20, -1, -15), V(-40, -2, -31), V(40, -2, -31), V(-60, -3, -47), V(60, -3, -47)];
      },
      step(t, x) {
        fly(dirOf(x.h, 0), 0.9);
        x.w.forEach((v, k) => put(v, rel(p, x.at[k].x, x.at[k].y + Math.sin(F.sim * 1.1 + k * 2) * 0.4, x.at[k].z), dirOf(x.h), Math.sin(F.sim * 0.8 + k) * 1.5, 235));
      },
      cam(t) { aimCam(rel(p, mix(-9, 6, t / 7.4), mix(12, 22, t / 7.4), mix(-125, -165, t / 7.4)), rel(p, 0, 22, 60), 46, mix(-3, 2, t / 7.4)); },
      over(t) {
        if (t < 1.2) return;
        g.fillStyle = `rgba(6,8,16,${0.42 * ease((t - 1.2) / 0.5)})`;
        g.fillRect(0, 132, W, H - 264);
        logo(t - 1.2, 400, '26 AIRCRAFT  ·  AIR  ·  LAND  ·  SEA');
        g.save();
        g.globalAlpha = ease((t - 2.4) / 0.8);
        g.font = '120px "Noto Nastaliq Urdu"';
        g.textAlign = 'center';
        g.fillStyle = '#ff9a5c';
        g.shadowColor = 'rgba(0,0,0,0.8)';
        g.shadowBlur = 24;
        g.fillText('پرواز', W / 2, 690);
        g.restore();
      },
    },
  });

  // --- one jet on every beat ------------------------------------------------------------
  [['f35', 'F-35'], ['j20', 'J-20'], ['su57', 'SU-57'], ['f22', 'F-22'], ['jf17', 'JF-17'], ['mig31', 'MIG-31'], ['rafale', 'RAFALE'], ['su34', 'SU-34'],
    ['eurofighter', 'TYPHOON'], ['j35', 'J-35'], ['tu22m', 'TU-22M'], ['b2', 'B-2']].forEach(([id, name], k) => {
    const big = { b2: 1.9, tu22m: 2, mig31: 1.25, su34: 1.2 }[id] ?? 1;
    const hdg = [20, 200, 60, 340][k % 4];
    add({
      [`p${k + 1}`]: {
        theater: 'alpine', sun: 15, az: 132, jet: id, dur: 0.9, punch: 1.3, glitch: true, grade: k % 2 ? 'cold' : 'hot',
        start() { place(V(0, 5100, 4000), hdg, 260, 0, k % 2 ? 50 : -50); },
        step(t) { fly(dirOf(hdg + (k % 2 ? 40 : -40) * t, 2), 1); },
        cam(t) {
          const side = Math.sin(((132 - hdg) * Math.PI) / 180) >= 0 ? 1 : -1;
          const u = t / 0.9;
          const [r, h, f] = [[mix(15, 9, u), 3.5, mix(15, 13, u)], [mix(9, 14, u), 6, mix(-16, -11, u)], [mix(16, 13, u), mix(-3, -1, u), mix(2, 9, u)]][k % 3];
          aimCam(rel(p, side * r * big, h * big, f * big), rel(p, 0, 0, 0), 48, (k % 2 ? 1 : -1) * 11);
        },
        over(t) {
          g.save();
          const l = g.createLinearGradient(0, H - 420, 0, H - 132);
          l.addColorStop(0, 'rgba(0,0,0,0)');
          l.addColorStop(1, 'rgba(0,0,0,0.72)');
          g.fillStyle = l;
          g.fillRect(0, H - 420, W, 288);
          slam(name, t, H - 172, 130);
          g.restore();
        },
      },
    });
  });

  // Short lines over the pictures.
  const words = { t_canyon: ['FLY LOW'], t_merge: ['LOOK THEM IN THE EYE'], t_fox: ['FIRE FIRST'], t_flares: ['STAY ALIVE'], t_sam: ['THE GROUND SHOOTS BACK'], t_strait: ['SINK THE FLEET'] };
  for (const [name, [text]] of Object.entries(words)) add({ [name]: { ...window.filmShots[name], over: (t) => label(text, '', t - 0.35, 2) } });
})();
