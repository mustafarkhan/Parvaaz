/* The long demo: every part of the game in turn. 100 beats a minute, so a bar is 2.4 seconds. */
(() => {
  const F = window.film;
  const { litSpot, s, c, p, V, ease, mix, clamp, dirOf, place, fly, put, ground, aimCam, rel, look, jet, unit, mine, hidePlayer, setCtrl, spaced, g, W, H } = F;
  const sea = () => s.world.currentTheater.waterLevelM;
  const sun = () => s.world.sunDirection.clone();
  const hdgOf = (d) => (Math.atan2(d.x, -d.z) * 180) / Math.PI;
  const above = (v, h) => { v.y = Math.max(v.y, ground(v.x, v.z) + h); return v; };
  const still = () => { setCtrl({}); s.aircraftMesh.root.visible = false; };
  const lock = (v, slot) => { c.setMasterModeSlot(slot); c.missileCooldown = 0; c.lockedTargetId = v.id; c.radarLockProgress = 1; };
  const home = () => s.world.runways[0];
  const face = (v, hdg) => { v.courseRad = (hdg * Math.PI) / 180; v.quaternion.copy(look(dirOf(hdg))); };
  const drive = (v, hdg, speed) => {
    v.position.addScaledVector(dirOf(hdg), speed * F.dt);
    v.dustAt = (v.dustAt ?? Math.random() * 0.3) + F.dt;
    if (v.dustAt > 0.3) { v.dustAt = 0; c.effects.dust(v.position.clone().add(V(0, -2, 0)), dirOf(hdg).multiplyScalar(speed)); }
  };
  /** Open water, away from the home fleet. */
  const SEA = [2500, -4000];

  // --- words ---------------------------------------------------------------
  const shade = (a) => {
    const l = g.createLinearGradient(0, H - 470, 0, H - 132);
    l.addColorStop(0, 'rgba(0,0,0,0)');
    l.addColorStop(1, `rgba(0,0,0,${a})`);
    g.fillStyle = l;
    g.fillRect(0, H - 470, W, 338);
  };
  const label = (big, small, t, dur) => {
    const a = clamp(t / 0.18, 0, 1) * clamp((dur - t) / 0.18, 0, 1);
    if (a <= 0) return;
    g.save();
    g.globalAlpha = a;
    shade(0.55);
    g.shadowColor = 'rgba(0,0,0,0.85)';
    g.shadowBlur = 20;
    const x = 110 - 40 * (1 - ease(t / 0.25));
    g.fillStyle = '#ff5a1f';
    g.fillRect(x, H - 262, 7, 96);
    spaced(big, x + 30, H - 212, 62, 600, 5);
    spaced(small, x + 32, H - 172, 30, 500, 1.6, 'left', 'rgba(255,255,255,0.9)');
    g.restore();
  };
  const big = (text, t, y, size, color = '#fff') => {
    const k = 1 + 0.7 * Math.exp(-t * 16);
    g.save();
    g.globalAlpha = clamp(t / 0.08, 0, 1);
    g.translate(W / 2, y);
    g.scale(k * (1 + t * 0.012), k * (1 + t * 0.012));
    g.shadowColor = 'rgba(0,0,0,0.8)';
    g.shadowBlur = 40;
    spaced(text, 0, 0, size, 600, size * 0.08, 'center', color);
    g.restore();
  };
  const line = (text, t, y, size = 34) => {
    g.save();
    g.globalAlpha = ease(t / 0.4);
    g.shadowColor = 'rgba(0,0,0,0.9)';
    g.shadowBlur = 20;
    spaced(text, W / 2, y, size, 500, 2, 'center', 'rgba(255,255,255,0.94)');
    g.restore();
  };

  const base = { warm: 30, clouds: 0.4, flash: false, blur: true, grade: 'warm', punch: 0.7 };
  const add = (o) => window.addShots(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...base, ...v }])));
  const say = (o) => { for (const [k, [a, b, from = 0.25]] of Object.entries(o)) { const shot = window.filmShots[k]; const was = shot.over; shot.over = (t) => { was?.(t); label(a, b, t - from, shot.dur - from - 0.15); }; } };

  /** Flies the approach by hand, as a pilot would: a point moving down the glide path. */
  const approach = (x, back, speed) => {
    const l = home().spec.landings[0];
    const touch = home().worldPoint(l.x, l.z);
    x.d = dirOf(l.headingDeg);
    x.l = l;
    const at = touch.clone().addScaledVector(x.d, -back);
    at.y = touch.y + s.aircraftMesh.gearHeightM + 0.3 + back * Math.tan((l.glideDeg * Math.PI) / 180);
    place(at, l.headingDeg, speed, 4);
    p.velocity.copy(x.d).multiplyScalar(speed).setY(-speed * Math.tan((l.glideDeg * Math.PI) / 180));
    p.gearDown = true;
    s.baseOps.reset(true);
    x.touch = touch;
    x.v = p.velocity.clone();
  };
  const glide = (x) => {
    if (p.onGround || x.down) { x.down = true; setCtrl({ throttleDirect: 0, airbrake: true }); return; }
    setCtrl({ throttleDirect: 0.45 });
    p.gearDown = true;
    p.velocity.copy(x.v);
    p.quaternion.copy(look(dirOf(x.l.headingDeg, 4)));
    p.angularVelocity.set(0, 0, 0);
  };

  add({
    // ---- dawn on the carrier ------------------------------------------------
    a_fleet: {
      theater: 'pacific', side: 'nato', sun: 5, az: 70, jet: 'fa18', dur: 5, fadeIn: 1.8, grade: 'sea', punch: 0,
      start() { hidePlayer(1500); }, step: still,
      cam(t) { const u = t / 5; aimCam(V(mix(250, 300, u), sea() + mix(14, 30, u), mix(1490, 1410, u)), V(mix(440, 470, u), sea() + 26, 1190), 44); },
    },
    a_deck: {
      theater: 'pacific', side: 'nato', sun: 5, az: 70, jet: 'fa18', dur: 2.8, grade: 'sea',
      start() { s.baseOps.park(home()); },
      step(t) { setCtrl({ throttleDirect: t < 1.2 ? 0.5 : 0.9 }); },
      cam(t) { const u = t / 2.8; aimCam(rel(p, mix(-7.5, -5, u), mix(0.4, 1.4, u), mix(-15, -13, u)), rel(p, 0, 0.3, 3), 46); },
    },
    a_cat: {
      theater: 'pacific', side: 'nato', sun: 5, az: 70, jet: 'fa18', dur: 5.4, grade: 'sea',
      start(x) { s.baseOps.park(home()); x.at = p.position.clone(); },
      step(t) { const up = !p.onGround && F.sim > 1; fly(dirOf(0, up ? 9 : 0), 1); if (up && t > 3.8) p.gearDown = false; },
      cam(t, x) {
        // Beside the bow. The jet comes past and climbs away.
        const at = x.at.clone().add(V(-21, 1.5, -74));
        const far = p.position.distanceTo(at);
        aimCam(at, p.position.clone().add(V(0, 0.5, 0)), clamp(2600 / Math.max(far, 20), 24, 62), 0, 0.006 * clamp(1 - far / 60, 0, 1));
      },
      log: () => [p.onGround, Math.round(p.speedTas), Math.round(p.position.y)],
    },
    a_sun: {
      theater: 'pacific', side: 'nato', sun: 5, az: 200, clouds: 0.5, jet: 'fa18', dur: 2.8,
      start(x) { x.h = hdgOf(sun()) + 62; place(V(0, 2300, 4000), x.h, 230); },
      step(t, x) { fly(dirOf(x.h - t * 4, 1), 0.85); },
      cam(t) { aimCam(p.position.clone().addScaledVector(sun(), -mix(42, 30, t / 2.8)), rel(p, 0, 0, 1), 40, mix(-6, 3, t / 2.8)); },
    },
    a_title: {
      theater: 'alpine', sun: 9, az: 40, clouds: 0.5, jet: 'f22', dur: 5, punch: 1.6,
      setup(x) { x.w = ['j20', 'su57', 'f15'].map((k) => jet(k, 'friendly')); },
      start(x) { place(V(0, 4900, 3000), 20, 250); x.at = [V(-19, -1, -14), V(19, -1, -14), V(38, -2, -28)]; },
      step(t, x) { fly(dirOf(20, 1), 1); x.w.forEach((v, k) => put(v, rel(p, x.at[k].x, x.at[k].y + Math.sin(F.sim + k * 2) * 0.4, x.at[k].z), dirOf(20, 1), 0, 250)); },
      cam(t) { aimCam(rel(p, mix(-7, 9, t / 5), 5, mix(-62, -84, t / 5)), rel(p, 2, 14, 40), 46, mix(4, -3, t / 5)); },
      over(t) {
        g.fillStyle = 'rgba(6,10,20,0.34)'; g.fillRect(0, 132, W, H - 264);
        big('PARVAAZ', t, 520, 230);
        if (t > 0.5) line('AIR   ·   LAND   ·   SEA   ·   UNDER THE SEA', t - 0.5, 620, 42);
      },
    },
    // ---- taking off and landing ----------------------------------------------
    b_run: {
      theater: 'alpine', side: 'nato', sun: 42, az: 100, jet: 'f16', dur: 5.4,
      start(x) { s.baseOps.park(home()); x.d = dirOf(home().spec.launch.headingDeg); p.position.addScaledVector(x.d, 420); s.flight.ground.held = false; p.velocity.copy(x.d).multiplyScalar(52); p.throttle = 1; p.engineRpm = 1; x.at = p.position.clone(); },
      step(t, x) { const off = !p.onGround; fly(dirOf(home().spec.launch.headingDeg, p.speedTas > 74 ? 12 : 0), 1); if (off && p.altitudeAglM > 14) p.gearDown = false; },
      cam(t, x) {
        const side = V(-x.d.z, 0, x.d.x);
        const at = x.at.clone().addScaledVector(x.d, 330).addScaledVector(side, 34).add(V(0, 1.6, 0));
        const far = p.position.distanceTo(at);
        aimCam(at, p.position.clone().add(V(0, 0.8, 0)), clamp(2300 / Math.max(far, 26), 14, 60), 0, 0.005 * clamp(1 - far / 80, 0, 1));
      },
      log: () => [p.onGround, Math.round(p.speedTas), Math.round(p.altitudeAglM), p.crashed],
    },
    b_appr: {
      theater: 'pacific', side: 'nato', sun: 12, az: 235, jet: 'f35', view: 'chase', hud: true, bars: true, dur: 4, grade: 'sea',
      start(x) { approach(x, 470, 74); }, step: (t, x) => glide(x),
      cam(t) { aimCam(rel(p, mix(-3, 2, t / 4), 6.2, -27), rel(p, 0, 1.2, 30), 56, 0, 0.001); },
      log: () => [p.onGround, Math.round(p.position.y - sea()), s.baseOps.hint],
    },
    b_trap: {
      theater: 'pacific', side: 'nato', sun: 12, az: 235, jet: 'f35', dur: 5.2, grade: 'sea',
      start(x) { approach(x, 165, 74); }, step: (t, x) => glide(x),
      cam(t, x) {
        const right = V(-x.d.z, 0, x.d.x);
        const at = x.touch.clone().addScaledVector(x.d, 74).addScaledVector(right, -24).add(V(0, 4.2, 0));
        aimCam(at, p.position.clone().add(V(0, 0.4, 0)), clamp(2300 / p.position.distanceTo(at), 20, 54), 0, x.down ? 0.0015 : 0);
      },
      log: () => [p.onGround, Math.round(p.speedTas), s.flight.ground.trapped, p.crashed],
    },
    // ---- weather and night: the same jet, six skies ------------------------------
    ...Object.fromEntries([
      ['w_dawn', 'DAWN', { time: 'dawn', az: 60 }, 'warm', true], ['w_day', 'DAY', { sun: 38, az: 120, clouds: 0.3 }, undefined], ['w_storm', 'STORM', { time: 'day', weather: 'storm', az: 120, seed: 11 }, 'gloom'],
      ['w_fog', 'FOG', { time: 'golden', weather: 'fog', az: 90 }, 'warm'], ['w_night', 'NIGHT', { time: 'night', weather: 'clear', az: 100 }, 'moon', true],
    ].map(([name, word, sky, grade, high], k) => [name, {
      theater: 'alpine', side: 'world', ...sky, grade, jet: 'rafale', dur: 2.8, punch: 1,
      start() { if (high) place(V(0, ground(0, 3600) + 520, 3600), 0, 240); else place(V(-7500, 860, 3000), 15, 240); if (name === 'w_storm') s.world.nextStrikeSec = 0.6; },
      step() { fly(dirOf(high ? 0 : 15, high ? 1 : 0), 0.95); },
      cam(t) { const u = (k + t / 2.8) / 5; aimCam(rel(p, mix(-15, 13, u), mix(3.5, 5.5, u), mix(-20, -24, u)), rel(p, 0, 1, 14), 52, mix(-5, 5, u)); },
      over(t) { label(word, ['First light, long shadows', 'Clear sky, long sight', 'Rain, lightning and hard gusts. Heat seekers are half blind', 'Hide in the mist. Cameras cannot see you', 'Stars, moonlight and dark valleys'][k], t - 0.12, 2.5); },
    }])),
    w_nvg: {
      theater: 'alpine', side: 'world', time: 'night', weather: 'clear', az: 100, nightVision: true, jet: 'f16', view: 'cockpit', hud: true, bars: true, grade: undefined, dur: 2.8, punch: 1,
      start() { place(V(0, ground(0, 3600) + 420, 3600), 0, 240); },
      step(t) { fly(dirOf(t * 14, 1), 0.95); },
      over(t) { label('NIGHT VISION', 'Goggles light up the dark ground', t - 0.12, 2.5); },
    },
    // ---- cockpit ---------------------------------------------------------------
    c_pit: {
      theater: 'alpine', sun: 38, az: 215, jet: 'fa18', view: 'cockpit', hud: true, bars: true, grade: undefined, dur: 5.2,
      setup(x) { x.v = [jet('su35', 'hostile', 'SU-35S'), jet('su30', 'hostile', 'SU-30')]; },
      start(x) {
        place(V(0, ground(0, 3600) + 900, 3600), 0, 250);
        x.v.forEach((v, k) => put(v, p.position.clone().add(V(-700 + k * 1500, 500, -7000)), dirOf(170), 0, 250));
        lock(x.v[0], 1);
      },
      step(t) { fly(dirOf(t < 0.8 ? 0 : (t - 0.8) * 9, 1), 0.9); },
    },
    // ---- in the air ----------------------------------------------------------
    d_fox: {
      theater: 'alpine', sun: 14, az: 262, jet: 'f15', dur: 5.2, punch: 1, grade: 'cold',
      setup(x) { x.v = jet('su35'); },
      start(x) { place(V(0, 5200, 4000), 20, 270); put(x.v, p.position.clone().addScaledVector(dirOf(20), 9000), dirOf(200), 0, 250); x.v.hp = 9999; x.n = 0; },
      step(t, x) { const go = t > 0.5 + x.n * 0.6 && x.n < 4; if (go) { lock(x.v, 1); x.n++; } fly(dirOf(20, 0), 0.95, { launchMissilePressed: go }); },
      cam(t) { aimCam(rel(p, mix(-15, -22, t / 5.2), mix(-5, -1, t / 5.2), mix(22, 6, t / 5.2)), rel(p, 0, -1, mix(1, 8, t / 5.2)), 60, 8, 0.0015); },
    },
    d_dodge: {
      theater: 'alpine', sun: 8, az: 132, jet: 'su30', dur: 4, punch: 1, grade: 'cold',
      start() { place(V(0, 4700, 3000), 312, 250, 12, 0); },
      slow: (t) => (t < 0.5 ? 1 : 0.6),
      step(t, x) { const beat = Math.floor(t / 0.13) !== x.beat; x.beat = Math.floor(t / 0.13); c.flareCount = 40; fly(dirOf(312, 32), 1, { deployCountermeasurePressed: beat && t > 0.35 && t < 3.2 }); },
      cam(t) { aimCam(rel(p, mix(5, -9, t / 4), mix(9, 4, t / 4), mix(-34, -44, t / 4)), rel(p, 0, -1, -7), 56, mix(6, -6, t / 4), 0.0015); },
    },
    // ---- the ground shoots back ------------------------------------------------
    e_sam: {
      theater: 'canyon', side: 'nato', sun: 32, az: 215, clouds: 0.3, dur: 4, punch: 1, grade: 'warm',
      setup(x) { x.b = [0, 1, 2].map((k) => unit('sam', 'S-400 TRIUMF (SA-21)', 'hostile', 300 + k * 52, 2000 - k * 34)); },
      start(x) { hidePlayer(6000); p.position.set(300, ground(300, 2000) + 5600, -7000); x.n = 0; },
      step(t, x) { still(); if (t > 0.3 + x.n * 0.35 && x.n < 9) c.launchSam(x.b[x.n++ % 3], 'player'); },
      cam(t, x) { const b = x.b[1].position; aimCam(above(b.clone().add(V(mix(-84, -70, t / 4), 0, 92)), 2.6), b.clone().add(V(0, mix(16, 46, ease(t / 2)), 0)), 62, -4, 0.004); },
    },
    e_flak: {
      theater: 'canyon', side: 'nato', sun: 24, az: 325, clouds: 0.35, jet: 'f16', dur: 5.2, punch: 1, grade: 'warm', seed: 4,
      setup(x) { x.b = [0, 1, 2, 3, 4, 5].map((k) => unit('aaa', 'S-60 FLAK GUN', 'hostile', -500 + (k % 3) * 420, 900 - Math.floor(k / 3) * 700)); },
      start(x) { const b = x.b[1].position; place(V(b.x + 60, b.y + 520, b.z + 1300), 0, 190); x.b.forEach((v, k) => { v.fireCooldown = 0.1 + k * 0.17; }); },
      step(t, x) { fly(dirOf(Math.sin(t * 1.3) * 14, 2), 1); p.hp = p.maxHp; p.damage.fireSec = 0; x.b.forEach((v) => { v.terrainMaskedFromPlayer = false; v.fireCooldown = Math.min(v.fireCooldown, 0.75); }); },
      cam(t) { aimCam(rel(p, mix(-17, 12, t / 5.2), mix(9, 5, t / 5.2), mix(20, 27, t / 5.2)), rel(p, 0, -3, -14), 66, 5, 0.003); },
      log: (x) => [c.war.shells.length, x.b.map((v) => Math.round(v.position.distanceTo(p.position)))[0]],
    },
    e_team: {
      theater: 'canyon', side: 'nato', sun: 14, az: 160, clouds: 0.3, jet: 'su25', dur: 4, punch: 1, grade: 'hot',
      setup(x) { x.at = litSpot(300, 2000, 1400, 0.12); x.m = unit('manpad', 'STINGER MISSILE TEAM', 'hostile', x.at.x, x.at.z); },
      start(x) { const b = x.m.position; x.d = dirOf(120); place(b.clone().addScaledVector(x.d, -300).add(V(-330, 330, -560)), 120, 175); x.n = 0; },
      step(t, x) {
        fly(dirOf(120, 2), 0.9, { deployCountermeasurePressed: t > 1.3 && Math.floor(t / 0.2) !== x.k }); x.k = Math.floor(t / 0.2);
        p.hp = p.maxHp; x.m.fireCooldown = x.n || t < 0.7 ? 9 : 0; x.m.terrainMaskedFromPlayer = false; if (t > 0.7) x.n = 1;
        face(x.m, hdgOf(p.position.clone().sub(x.m.position)));
      },
      cam(t, x) {
        const b = x.m.position; const to = p.position.clone().sub(b).normalize(); const side = V(-to.z, 0, to.x).normalize();
        aimCam(above(b.clone().addScaledVector(to.clone().setY(0).normalize(), -12).addScaledVector(side, -4), 2.4), b.clone().addScaledVector(to.clone().setY(to.y * 0.3), 60).add(V(0, -5, 0)), 66, 0, 0.002);
      },
      log: () => c.munitions.map((m) => m.kind).join(),
    },
    e_dome: { ...window.filmShots.dome, dur: 3.5 },
    // ---- the land war ----------------------------------------------------------
    f_tanks: {
      theater: 'canyon', side: 'nato', sun: 27, az: 205, clouds: 0.3, dur: 5.4, punch: 1, grade: 'hot', seed: 6,
      setup(x) {
        x.at = litSpot(300, 2000, 1800, 0.1);
        x.own = [0, 1, 2, 3].map((k) => unit('tank', 'M1A2 SEPv3 / LEOPARD 2A8', 'friendly', x.at.x + k * 24 - 36, x.at.z + (k % 2) * 16));
        x.foe = [0, 1, 2, 3].map((k) => unit('tank', 'T-90M PRORYV MBT', 'hostile', x.at.x + k * 60 - 90, x.at.z - 430 - (k % 2) * 40));
      },
      start(x) { hidePlayer(6000); p.position.set(x.at.x, x.at.y + 1800, x.at.z + 300); x.n = 0; x.own.forEach((v) => face(v, 0)); x.foe.forEach((v) => face(v, 180)); },
      step(t, x) {
        still();
        x.own.forEach((v) => { if (v.alive) drive(v, 0, 9); v.fireCooldown = 99; v.hp = 135; });
        x.foe.forEach((v) => { if (v.alive) drive(v, 180, 6); v.fireCooldown = 99; });
        if (t > 0.7 + x.n * 0.42 && x.n < 10) {
          const mineTurn = x.n % 3 !== 2; const from = (mineTurn ? x.own : x.foe.filter((v) => v.alive))[x.n % (mineTurn ? 4 : 1)];
          const to = (mineTurn ? x.foe.filter((v) => v.alive) : x.own)[0];
          if (from && to) {
            const d = to.position.clone().sub(from.position).normalize();
            c.effects.explosion(from.position.clone().addScaledVector(d, 7), 3.5);
            c.war.shells.push({ at: to.position.clone().add(mineTurn ? V() : V(9, -2, 12)), inSec: 0.28, radius: 7, damage: mineTurn ? 90 : 0, owner: from, targetId: mineTurn ? to.id : null, flak: false });
          }
          x.n++;
        }
      },
      cam(t, x) { const a = x.own[0].position; const u = t / 5.4; aimCam(above(a.clone().add(V(mix(-13, -8, u), 0, mix(17, 24, u))), mix(3.6, 5.2, u)), a.clone().add(V(34, 0, -90)), 52, 0, 0.0025); },
      log: (x) => x.foe.map((v) => v.alive),
    },
    f_grad: {
      theater: 'canyon', side: 'nato', sun: 13, az: 215, clouds: 0.3, dur: 4, punch: 1, grade: 'hot',
      setup(x) {
        x.at = litSpot(300, 2000, 1800, 0.1);
        x.v = [0, 1, 2].map((k) => unit('artillery', 'BM-21 GRAD ROCKET LAUNCHER', 'hostile', x.at.x + k * 26, x.at.z - k * 9));
        x.t = unit('tank', 'M1A2 SEPv3 / LEOPARD 2A8', 'friendly', x.at.x + 2500, x.at.z - 8500);
      },
      start(x) { hidePlayer(6000); p.position.copy(x.at).add(V(0, 2500, 3000)); x.v.forEach((v, k) => { v.fireCooldown = 0; v.salvoLeft = 9; v.strikeTimer = 0.4 + k * 0.17; face(v, hdgOf(x.t.position.clone().sub(v.position))); }); },
      step(t, x) { still(); x.v.forEach((v) => { v.fireCooldown = 9; if ((v.strikeTimer ?? 0) > 0.4) v.strikeTimer = 0.4; }); },
      cam(t, x) { const b = x.v[0].position; aimCam(above(b.clone().add(V(mix(-34, -30, t / 4), 0, mix(26, 34, t / 4))), 5), b.clone().add(V(16, mix(8, 20, ease(t / 2)), -10)), 62, 0, 0.004); },
      log: () => c.munitions.length,
    },
    f_ballistic: {
      theater: 'canyon', side: 'nato', sun: 11, az: 215, clouds: 0.2, dur: 5.2, punch: 1, grade: 'hot', slow: (t) => (t < 1 ? 1 : t < 3.6 ? mix(0.045, 0.14, ease((t - 1.4) / 2.2)) : 0.3),
      setup(x) { x.at = litSpot(300, 2000, 1800, 0.1); x.v = unit('ballistic', 'HWASONG MISSILE LAUNCHER', 'hostile', x.at.x, x.at.z); x.t = unit('tank', 'M1A2 SEPv3 / LEOPARD 2A8', 'friendly', x.at.x + 4000, x.at.z - 14000); },
      start(x) { hidePlayer(6000); p.position.copy(x.at).add(V(0, 2500, 3000)); face(x.v, 15); },
      step(t, x) { still(); if (t > 0.9 && !x.go) { x.go = true; x.v.fireCooldown = 0; } },
      cam(t, x) {
        const b = x.v.position; const m = c.munitions.find((q) => q.kind === 'BALLISTIC');
        const up = m ? Math.max(0, m.position.y - b.y) : 0;
        aimCam(above(b.clone().add(V(-32, 0, 34)), 2.6), b.clone().add(V(0, 6 + Math.min(up * 0.62, 150), m ? (m.position.z - b.z) * 0.5 : 0)), mix(50, 74, clamp(up / 160, 0, 1)), 0, m ? 0.006 * Math.exp(-(t - 0.9) * 0.8) : 0);
      },
      log: () => c.munitions.map((m) => [m.kind, Math.round(m.position.y)]),
    },
    f_hog: { ...window.filmShots.t_tanks, side: 'nato', dur: 5 },
    // ---- the sea ----------------------------------------------------------------
    g_boats: {
      theater: 'pacific', side: 'nato', sun: 9, az: 112, dur: 5.2, punch: 1, grade: 'sea',
      setup(x) {
        x.v = [0, 1, 2].map((k) => unit('ship', 'KARAKURT MISSILE BOAT', 'hostile', SEA[0] - k * 95, SEA[1] + k * 120, { shipClass: 'missile_boat', shipModel: 'corvette', adsBaseRangeM: 0, speedMps: 19, headingDeg: 60 }));
        x.t = unit('ship', 'ARLEIGH BURKE DESTROYER', 'friendly', SEA[0] + 7000, SEA[1] - 6500, { shipClass: 'destroyer', shipModel: 'burke' });
      },
      start(x) { hidePlayer(1500); p.position.set(SEA[0], sea() + 1500, SEA[1] + 5000); x.v.forEach((v, k) => { v.strikeTimer = 1 + k * 0.9; v.courseRad = 1.05; v.fireCooldown = 999; }); },
      step(t, x) { still(); x.v.forEach((v) => { v.steerRad = 1.05; v.fireCooldown = 999; if (v.strikeTimer > 3) v.strikeTimer = 999; }); },
      cam(t, x) { const b = x.v[0].position; const u = t / 5.2; aimCam(b.clone().add(V(mix(96, 66, u), mix(7, 13, u), mix(44, 60, u))), b.clone().add(V(-30, mix(6, 16, u), 20)), 54, 0, 0.002); },
      log: () => c.munitions.map((m) => m.kind).join(),
    },
    g_razor: {
      theater: 'pacific', side: 'nato', time: 'dusk', weather: 'clear', az: 112, dur: 5.2, punch: 1, grade: 'sea', seed: 5,
      setup(x) {
        x.t = unit('ship', 'ARLEIGH BURKE DESTROYER', 'friendly', SEA[0], SEA[1], { shipClass: 'destroyer', shipModel: 'burke' });
        x.v = [0, 1, 2].map((k) => unit('ship', 'IRANIAN SEA DRONE', 'hostile', SEA[0] - 72 + k * 24, SEA[1] + 128 + k * 42, { shipClass: 'sea_drone', adsBaseRangeM: 0, speedMps: 23 }));
      },
      start(x) { hidePlayer(1500); p.position.set(SEA[0], sea() + 1500, SEA[1] + 5000); face(x.t, 80); x.v.forEach((v) => { v.courseRad = 0.5; v.position.y = sea(); }); x.t.hp = 9000; x.gun = 0; },
      step(t, x) {
        still(); x.t.speedMps = 0;
        const live = x.v.filter((v) => v.alive);
        if (live.length && t > x.gun) { x.gun = t + 0.12; c.spawnTracerBurst(x.t, live[live.length - 1].position.clone().add(V(Math.sin(t * 40) * 9, 0, Math.cos(t * 31) * 9))); }
        if (!live.length || x.hit) x.hit ??= t; else if (live.length < 3) x.hit = t;
      },
      cam(t, x) {
        const v = x.v[0];
        if (v.alive) { const d = dirOf((v.courseRad * 180) / Math.PI); x.eye = v.position.clone().addScaledVector(d, -13).add(V(3, 3.8, 0)); x.aim = v.position.clone().addScaledVector(d, 40).add(V(0, 5, 0)); aimCam(x.eye, x.aim, 58, Math.sin(t * 3) * 2, 0.006); }
        else { x.eye.add(V(-6, 2.2, 12).multiplyScalar(F.dt)); aimCam(x.eye, x.aim.clone().add(V(0, 9, 0)), 60, 0, 0.012 * Math.exp(-(t - (x.hit ?? t)) * 1.3)); }
      },
      log: (x) => x.v.map((v) => [v.alive, Math.round(v.position.distanceTo(x.t.position))]),
    },
    g_strike: { ...window.filmShots.t_strait, over: undefined, side: 'nato', dur: 5.2 },
    // ---- under the sea -----------------------------------------------------------
    h_buoy: {
      theater: 'pacific', side: 'nato', sun: 12, az: 112, jet: 'fa18', dur: 4, punch: 1, grade: 'sea',
      start(x) { place(V(SEA[0], sea() + 95, SEA[1] + 2400), 20, 150); x.n = 0; },
      step(t, x) { fly(dirOf(20, 0), 0.6); p.position.y = Math.max(p.position.y, sea() + 90); if (t > 0.5 + x.n * 0.75 && x.n < 4) { x.n++; c.war.dropSonobuoy(p); } },
      cam(t) { aimCam(rel(p, mix(24, 17, t / 4), mix(3, 7, t / 4), mix(9, -24, t / 4)), rel(p, 0, mix(-3, -9, t / 4), mix(-4, -14, t / 4)), 56, -4); },
      log: () => c.war.buoys.length,
    },
    h_sub: {
      theater: 'pacific', side: 'nato', sun: 9, az: 112, dur: 4, punch: 1, grade: 'sea',
      setup(x) { x.v = unit('ship', 'KILO-CLASS SUBMARINE', 'hostile', SEA[0], SEA[1], { shipClass: 'submarine', shipModel: 'sinpo', adsBaseRangeM: 0, depthM: 0, speedMps: 7, headingDeg: 60 }); },
      start(x) { hidePlayer(1500); p.position.set(SEA[0], sea() + 1500, SEA[1] + 9000); x.v.depthM = 0.5; x.v.salvoShot = 0; x.v.phaseSec = 90; x.v.steerRad = x.v.courseRad = 1.05; },
      step(t, x) { still(); x.v.steerRad = 1.05; x.v.depthM += 1.1 * F.dt; if (t > 1.4 && Math.floor(t * 5) !== x.k) { x.k = Math.floor(t * 5); c.effects.bubbles(x.v.position.clone().setY(sea() - 1.2).addScaledVector(dirOf(60), 22 - (x.k % 5) * 11)); } },
      cam(t, x) { const b = x.v.position.clone().setY(sea()); const u = t / 4; aimCam(b.clone().addScaledVector(dirOf(60), mix(44, 30, u)).add(V(16, mix(4, 7, u), 28)), b.clone().add(V(0, 3, 0)), 46, 0, 0.002); },
      log: (x) => x.v.depthM.toFixed(1),
    },
    h_torp: {
      theater: 'pacific', side: 'nato', sun: 12, az: 112, jet: 'fa18', dur: 6.4, punch: 1, grade: 'sea', seed: 2,
      setup(x) { x.v = unit('ship', 'KILO-CLASS SUBMARINE', 'hostile', SEA[0], SEA[1], { shipClass: 'submarine', shipModel: 'sinpo', adsBaseRangeM: 0, depthM: 16, speedMps: 7, headingDeg: 60 }); },
      start(x) { place(V(SEA[0] - 120, sea() + 40, SEA[1] + 430), 10, 135); x.v.hp = 60; x.v.courseRad = x.v.steerRad = 1.05; x.v.phaseSec = 99; },
      step(t, x) {
        fly(dirOf(10, 1), 0.6);
        if (t > 0.25 && !x.go) { x.go = true; c.war.dropTorpedo(p); x.m = mine(); }
        if (x.m?.alive && x.m.pitbull && !x.wet) { x.wet = t; x.m.judgedDecoys = new Set([x.v.id]); }
        // The run under water is cut short.
        if (x.wet && t > x.wet + 0.4 && x.m.alive && !x.near) { x.near = true; const d = x.m.velocity.clone().normalize(); x.m.position.copy(x.v.position).addScaledVector(d, -46); }
        if (x.m && !x.m.alive) x.boom ??= t;
      },
      cam(t, x) {
        if (x.m?.alive && !x.wet) { const d = p.velocity.clone().setY(0).normalize(); x.eye = x.m.position.clone().addScaledVector(d, 9).add(V(d.z * -13, 2.5, d.x * 13)); aimCam(above(x.eye, 2), x.m.position, 48); }
        else if (!x.m) aimCam(rel(p, 13, -3, 12), rel(p, 0, -2, 0), 50);
        else { const b = x.v.position.clone().setY(sea()); aimCam(b.clone().add(V(95, 14, 105)), b.clone().add(V(0, x.boom ? 20 : 4, 0)), 48, 0, x.boom ? 0.01 * Math.exp(-(t - x.boom) * 1.4) : 0.001); }
      },
      log: (x) => [x.wet, x.boom, x.m?.alive],
    },
    // ---- without pilots ------------------------------------------------------------
    i_wing: {
      theater: 'alpine', side: 'nato', sun: 12, az: 132, jet: 'f35', dur: 4, punch: 1,
      setup(x) { x.w = [0, 1, 2, 3].map(() => c.spawnVector({ callsign: 'GHOST', typeLabel: 'YFQ-42A', faction: 'friendly', kind: 'fighter', role: 'loyal', position: V(0, 5000, 0), headingDeg: 20, speedMps: 250 })); },
      start(x) { place(V(0, 5000, 4000), 20, 245); x.at = [V(-19, 1, 6), V(19, 1, 6), V(-34, 2, -8), V(34, 2, -8)]; },
      step(t, x) { fly(dirOf(20, 0), 0.85); x.w.forEach((v, k) => { v.fireCooldown = 99; put(v, rel(p, x.at[k].x, x.at[k].y + Math.sin(F.sim * 1.2 + k * 2) * 0.5, x.at[k].z), dirOf(20), Math.sin(F.sim + k) * 2, 245); }); },
      cam(t) { aimCam(rel(p, mix(34, 21, t / 4), mix(8, 5, t / 4), mix(40, 33, t / 4)), rel(p, 0, -1, 0), 50, 4); },
    },
    i_swarm: {
      theater: 'canyon', side: 'nato', sun: 10, az: 160, clouds: 0.3, jet: 'f16', dur: 5.2, punch: 1, grade: 'hot', view: 'chase', hud: true, bars: true,
      setup(x) {
        x.t = unit('tank', 'M1A2 SEPv3 / LEOPARD 2A8', 'friendly', 300, 5200);
        x.v = [0, 1, 2, 3, 4, 5, 6].map((k) => c.spawnVector({ callsign: `LANCE ${k + 1}`, typeLabel: 'SHAHED-136 ATTACK DRONE', faction: 'hostile', kind: 'drone', aircraftGlbKey: 'b2', raidTargetId: x.t.id, position: V(0, 3000, 0), headingDeg: 180, speedMps: 72 }));
      },
      start(x) { x.y = ground(300, 1000) + 700; place(V(300, x.y, 2600), 0, 170); x.v.forEach((v, k) => { v.hp = 1e5; v.p0 = V(300 + (k % 2 ? 1 : -1) * (26 + ((k * 17) % 30)), x.y + 8 + ((k * 23) % 36), 1950 - k * 130); }); x.n = 0; },
      step(t, x) {
        x.v.forEach((v) => { if (v.alive) { v.p0.z += 60 * F.dt; put(v, v.p0, dirOf(180), 0, 60); } });
        const aim = x.v.find((v) => v.alive);
        c.lockedTargetId = aim?.id ?? null; c.radarLockProgress = 1; p.hp = p.maxHp;
        fly(aim ? aim.p0.clone().sub(p.position).normalize() : dirOf(0, 5), 0.6, { fireGun: t > 0.4 && t < 4.5 && Boolean(aim) });
        if (aim && t > 0.95 + x.n * 0.55 && x.n < 7) { x.n++; aim.hp = 1; c.damageVector(aim, 500, p.position, 'GUN', true); }
      },
      cam(t) { aimCam(rel(p, mix(-4, 3, t / 5.2), 5.4, -24), rel(p, 0, 1, 40), 54, 0, 0.0015); },
    },
    // ---- the picture above it all ------------------------------------------------
    j_map: {
      theater: 'pacific', side: 'china_pak', enemy: 'nato', sun: 14, az: 200, jet: 'j20', hud: true, bars: true, map: true, view: 'chase', dur: 4, punch: 1, grade: 'cold',
      setup(x) {
        x.v = [['ship', 'ARLEIGH BURKE DESTROYER', 'hostile', 9500, -12500, { shipClass: 'destroyer', shipModel: 'burke' }], ['ship', 'FREMM FRIGATE', 'hostile', 1500, -17500, { shipClass: 'frigate' }], ['ship', 'TYPE 052D DESTROYER', 'friendly', -7500, 5500, { shipClass: 'destroyer' }]].map((a) => unit(...a));
        x.j = ['f22', 'f35', 'eurofighter', 'fa18'].map((k) => jet(k)); x.f = [jet('j10c', 'friendly', 'J-10CE'), jet('j35', 'friendly', 'J-35')];
        ['BULWARK', 'LANCER', 'GREAT WALL'].forEach((n, k) => { x.v[k].callsign = n; });
        [['VIPER 1', 'F-22A'], ['VIPER 2', 'F-35A'], ['LION 1', 'TYPHOON'], ['LION 2', 'F/A-18F']].forEach(([n, m], k) => { x.j[k].callsign = n; x.j[k].typeLabel = m; });
        ['FALCON 1', 'FALCON 2'].forEach((n, k) => { x.f[k].callsign = n; });
      },
      start(x) { place(V(0, 2600, 3500), 10, 250); x.j.forEach((v, k) => put(v, V(-11500 + k * 6200, 4200, -5500 - (k % 2) * 6000), dirOf(180), 0, 250)); x.f.forEach((v, k) => put(v, V(-4200 + k * 9000, 3000, 800 - k * 1500), dirOf(10), 0, 250)); },
      step() { fly(dirOf(10, 0), 0.8); },
    },
    j_missions: {
      theater: 'pacific', side: 'russia', enemy: 'nato', sun: 8, az: 200, clouds: 0.5, jet: 'su57', dur: 7.6, punch: 1,
      start(x) { x.h = hdgOf(sun()) - 62; place(V(0, 2300, 4000), x.h, 235); },
      step(t, x) { fly(dirOf(x.h - t * 1.5, 0.5), 0.85); },
      cam(t) { aimCam(rel(p, mix(27, 23, t / 7.6), mix(2, 4, t / 7.6), mix(21, 17, t / 7.6)), rel(p, 0, 0, -15), 50, -2); },
      over(t) {
        const l = g.createLinearGradient(0, 0, W * 0.8, 0);
        l.addColorStop(0, 'rgba(0,0,0,0.78)'); l.addColorStop(0.55, 'rgba(0,0,0,0.5)'); l.addColorStop(1, 'rgba(0,0,0,0)');
        g.save(); g.globalAlpha = ease(t / 0.4); g.fillStyle = l; g.fillRect(0, 132, W, H - 264); g.restore();
        const rows = [['SCRAMBLE', 'Defend the base'], ['FLIGHT DECK', 'Launch, strike, come home'], ['IRON WEASEL', 'Break the air defences'], ['MISSILE HUNT', 'Beat the countdown'], ['IRON VALLEY', 'Tank battle'], ['WOLFPACK', 'Hunt the submarines'], ['BLACK TIDE', 'Sea drones at night'], ['TIDEBREAKER', 'Stop the invasion'], ['GRAND OPERATION', 'The whole war']];
        g.save(); g.globalAlpha = ease((t - 0.15) / 0.3); spaced(`${x20()} MISSIONS`, 130, 262, 84, 600, 8, 'left', '#ff8a4c'); g.restore();
        rows.forEach(([a, b], k) => {
          const e = ease((t - 0.6 - k * 0.3) / 0.25);
          if (e <= 0) return;
          g.save(); g.globalAlpha = e; g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 14;
          const y = 346 + k * 64;
          spaced(a, 132 - 40 * (1 - e), y, 44, 600, 4); spaced(b, 640 - 40 * (1 - e), y, 32, 500, 1, 'left', 'rgba(255,255,255,0.86)');
          g.restore();
        });
      },
    },
    j_levels: { ...window.filmShots.levels, side: 'nato', dur: 5.2 },
    // ---- ending -----------------------------------------------------------------
    z_end: {
      ...window.filmShots.t_end, side: 'nato', dur: 10, fadeOut: 1.8,
      over(t) {
        if (t < 1.2) return;
        g.fillStyle = `rgba(6,8,16,${0.42 * ease((t - 1.2) / 0.5)})`; g.fillRect(0, 132, W, H - 264);
        big('PARVAAZ', t - 1.2, 440, 230);
        if (t > 1.9) line(`26 JETS   ·   4 SIDES   ·   ${x20()} MISSIONS   ·   3 LEVELS`, t - 1.9, 545, 44);
        g.save(); g.globalAlpha = ease((t - 2.8) / 0.8); g.font = '120px "Noto Nastaliq Urdu"'; g.textAlign = 'center'; g.fillStyle = '#ff9a5c'; g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 24;
        g.fillText('پرواز', W / 2, 745); g.restore();
      },
    },
  });
  function x20() { return document.querySelectorAll('#mission-list .select-card').length; }

  // --- the four sides ------------------------------------------------------------
  [
    ['k_cn', 'CHINA, PAKISTAN & ALLIES', 'J-20   ·   J-35   ·   J-10C   ·   JF-17', ['j20', 'j35', 'j10c', 'jf17'], 'pacific', 9, 200, 'warm', 'china_pak', 'nato'],
    ['k_na', 'NATO', 'F-22   ·   F-35   ·   Typhoon   ·   Rafale', ['f22', 'f35', 'eurofighter', 'rafale'], 'alpine', 16, 132, 'cold', 'nato', 'russia'],
    ['k_ru', 'RUSSIA, INDIA, IRAN & NORTH KOREA', 'Su-57   ·   Su-35   ·   Su-30   ·   MiG-31', ['su57', 'su35', 'su30', 'mig31'], 'canyon', 14, 150, 'hot', 'russia', 'nato'],
    ['k_wo', 'THE REST OF THE WORLD', 'F-15   ·   F-16   ·   Gripen   ·   Mirage 2000', ['f15', 'f16', 'gripen', 'mirage2000'], 'alpine', 10, 70, 'warm', 'world', 'russia'],
  ].forEach(([name, title, jets, ids, theater, up, az, grade, side, enemy], k) => add({
    [name]: {
      theater, sun: up, az, grade, side, enemy, clouds: 0.45, jet: ids[0], dur: 4, punch: 1.2,
      setup(x) { x.w = ids.slice(1).map((id) => jet(id, 'friendly')); },
      start(x) { x.h = az + (k % 2 ? -75 : 75); place(V(0, theater === 'pacific' ? 1900 : 5000, 4000), x.h, 240); x.at = [V(-20, -1.5, -15), V(20, -1.5, -15), V(0, -3, -32)]; },
      step(t, x) { fly(dirOf(x.h, 0), 0.9); x.w.forEach((v, q) => put(v, rel(p, x.at[q].x, x.at[q].y + Math.sin(F.sim * 1.2 + q * 2) * 0.4, x.at[q].z), dirOf(x.h), Math.sin(F.sim + q) * 1.5, 240)); },
      cam(t) { const m = k % 2 ? 1 : -1; aimCam(rel(p, m * mix(26, 15, t / 4), mix(3, 8, t / 4), mix(30, 34, t / 4)), rel(p, 0, -4, -12), 48, m * mix(5, -2, t / 4)); },
      over(t) {
        shade(0.78);
        big(title, t, H - 232, title.length > 24 ? 84 : 120);
        if (t > 0.35) line(jets, t - 0.35, H - 166, 38);
        if (k === 0) { g.save(); g.globalAlpha = ease(t / 0.3); g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 20; spaced('CHOOSE YOUR SIDE', W / 2, 240, 58, 600, 16, 'center'); g.restore(); }
      },
    },
  }));

  say({
    a_cat: ['CATAPULT LAUNCH', 'Full power, and the carrier throws you into the air', 0.5],
    b_run: ['TAKE OFF FROM AIR BASES', 'Roll, pull up at 130 knots, wheels up'],
    b_appr: ['COME HOME', 'Follow the glide path down to the deck'],
    b_trap: ['LAND ON THE CARRIER', 'Catch one of the four wires'],
    c_pit: ['WORKING COCKPITS', 'Radar, maps, engine and weapons on live displays'],
    d_fox: ['AIR TO AIR', 'Radar missiles from beyond sight'],
    d_dodge: ['BREAK THE LOCK', 'Flares, chaff and hard turns'],
    e_sam: ['LONG-RANGE MISSILES', 'S-400, HQ-9, Patriot and more, linked by radar'],
    e_flak: ['FLAK', 'Guns that fill the sky ahead of you'],
    e_team: ['SHOULDER MISSILES', 'Small teams hiding on the ground'],
    e_dome: ['MISSILE SHIELDS', 'Batteries that shoot missiles out of the sky'],
    f_tanks: ['TANK BATTLES', 'Armour fights on its own. You turn the battle'],
    f_grad: ['ROCKET ARTILLERY', 'Find the launchers before the next salvo'],
    f_ballistic: ['BALLISTIC MISSILES', 'Destroy them before the countdown ends'],
    f_hog: ['AIR TO GROUND', 'Stop the column'],
    g_boats: ['MISSILE BOATS', 'Fast, small and dangerous to every ship'],
    g_razor: ['SEA DRONES', 'They race in low to ram the fleet'],
    g_strike: ['AIR TO SEA', 'Sea-skimming missiles against warships'],
    h_buoy: ['HUNT SUBMARINES', 'Drop buoys and listen'],
    h_sub: ['THEY DIVE', 'Once under, only sonar finds them'],
    h_torp: ['TORPEDO AWAY', 'It searches, turns and homes in by itself'],
    i_wing: ['UNMANNED WINGMEN', 'They fly with you and fight for you'],
    i_swarm: ['DRONE SWARMS', 'Shoot them down before they get through'],
    j_map: ['ONE LINKED BATTLE', 'Satellites, radar planes and ships share what they see'],
  });
})();
