/* The complete demo: every kind of attack in the game, one domain after the other. Strikes are flown by the game's own strike command and strike camera. */
(() => {
  const F = window.film;
  const { litSpot, s, c, p, V, ease, mix, clamp, dirOf, place, ground, aimCam, look, jet, unit, hidePlayer, setCtrl, spaced, g, W, H } = F;
  const base = { warm: 34, clouds: 0.35, flash: false, blur: true, grade: 'warm', punch: 0.8 };
  const sea = () => s.world.currentTheater.waterLevelM;
  const SEA = [2500, -4000];
  const above = (v, h) => { v.y = Math.max(v.y, ground(v.x, v.z) + h); return v; };
  const still = () => { setCtrl({}); s.aircraftMesh.root.visible = false; };

  const caption = (route, name, detail, t, dur) => {
    const a = clamp(t / 0.2, 0, 1) * clamp((dur - t) / 0.2, 0, 1);
    if (a <= 0) return;
    g.save();
    g.globalAlpha = a;
    const l = g.createLinearGradient(0, H - 500, 0, H - 132);
    l.addColorStop(0, 'rgba(0,0,0,0)');
    l.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = l;
    g.fillRect(0, H - 500, W, 368);
    g.shadowColor = 'rgba(0,0,0,0.85)';
    g.shadowBlur = 20;
    const x = 110 - 40 * (1 - ease(t / 0.25));
    g.fillStyle = '#ff5a1f';
    g.fillRect(x, H - 306, 7, 140);
    spaced(route, x + 30, H - 280, 28, 600, 5, 'left', '#ff9a5a');
    spaced(name, x + 30, H - 218, 62, 600, 4);
    spaced(detail, x + 32, H - 174, 30, 500, 1.4, 'left', 'rgba(255,255,255,0.92)');
    g.restore();
  };
  const shots = {};
  /** A scene from an earlier film under a new caption. */
  const again = (name, from, dur, cap, extra = {}) => { shots[name] = { ...window.filmShots[from], ...extra, over: (t) => caption(...cap, t - 0.3, dur - 0.1) }; };
  const scene = (name, o, cap) => { shots[name] = { ...base, ...o, over: cap ? (t) => caption(...cap, t - 0.25, o.dur - 0.4) : o.over }; };

  /** The open grass beside the home base where the launchers stand. */
  const meadow = () => { const h = s.world.layout.homeBase; const m = c.strikes.flatSpot(h.x, h.z, 'ballistic'); return V(m.x, ground(m.x, m.z), m.z); };

  // --- strikes ---------------------------------------------------------------
  const park = (x, z, n = 6) => {
    const at = litSpot(x, z, 1600, 0.12);
    const list = [unit('sam', 'MIM-104 PATRIOT PAC-3', 'hostile', at.x, at.z)];
    for (let k = 0; k < n; k++) list.push(unit(k % 3 === 2 ? 'truck' : 'tank', k % 3 === 2 ? 'HUMVEE SUPPLY CAR' : 'M1A2 SEPV2 ABRAMS TANK', 'hostile', at.x + 60 + (k % 3) * 46, at.z - 50 + Math.floor(k / 3) * 52));
    list.forEach((v) => { v.radarEmitting = false; });
    return { at, list };
  };
  /** Orders a strike and joins it `skip` seconds after launch, or `left` seconds before it arrives. */
  const order = (kind, { skip = 0, left = null, massive = false } = {}) => {
    const k = c.strikes;
    k.reset();
    k.nuclear = massive ? 'massive' : 'briefed';
    k.stock[kind] = 9;
    k.selected = kind;
    if (k.launch() === 'confirm') k.launch();
    const r = k.rounds[0];
    if (!r) throw new Error(`${kind} did not launch`);
    // The batteries under fire hold still, so that the scene always shows the arrival.
    k.defend = () => {};
    const h = s.world.sampleHeight.bind(s.world);
    const to = left === null ? skip : r.totalSec - left;
    while (r.age < to && !r.dead) k.step(0.05, p, h, sea());
    s.strikeCam.watch(r);
    if (kind === 'asat') s.spaceView.place(r.to);
    if (kind === 'asat' || kind === 'strategic') s.spaceView.prepare(s.world.currentTheater.id, false);
    return r;
  };
  const strike = (kind, how, o) => ({
    theater: 'alpine', side: 'china_pak', enemy: 'nato', sun: 24, az: 150, warm: 60, ...o,
    setup(x) { c.layout = s.world.layout; const e = c.layout.enemyBase; o.targets ? o.targets(x) : (x.park = park(e.x, e.z)); hidePlayer(9000); },
    start(x) { hidePlayer(9000); o.begin?.(x); x.r = order(kind, how); },
    step(t, x) {
      still(); p.hp = p.maxHp;
      // Nobody wants to wait on an empty horizon: once the camera stands at the target, the round is nearly there.
      const cam = s.strikeCam;
      if (!x.near && (cam.shot === 'impact' || cam.shot === 'meet') && !x.r.dead) { x.near = true; const h = s.world.sampleHeight.bind(s.world); while (x.r.totalSec - x.r.age > (o.wait ?? 0.9) && !x.r.dead) c.strikes.step(0.02, p, h, sea()); }
    },
    log: (x) => [x.where, x.r.kind, x.r.outcome ?? 'flying', Math.round(x.r.pos.y), c.strikes.rounds.length],
  });
  const warship = (label, model, faction, x, z, extra = {}) => unit('ship', label, faction, x, z, { shipClass: 'destroyer', shipModel: model, adsBaseRangeM: 0, ...extra });

  // --- the title -------------------------------------------------------------
  scene('p_title', {
    theater: 'alpine', side: 'china_pak', sun: 9, az: 132, jet: 'j20', dur: 5, grade: 'cold', punch: 1.2,
    start(x) { x.h = 300; place(V(0, 4300, 0), x.h, 240); },
    step(t, x) { F.fly(dirOf(x.h, 1), 0.85); },
    cam(t) { aimCam(F.rel(p, mix(-27, -20, t / 5), mix(5, 3, t / 5), mix(29, 22, t / 5)), F.rel(p, 0, 5.4, 0), 44); },
    over: (t) => {
      const a = ease((t - 0.4) / 0.5) * clamp((4.8 - t) / 0.3, 0, 1);
      g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 40;
      spaced('PARVAAZ', W / 2, 400, 170, 600, 26, 'center');
      spaced('EVERY DOMAIN. EVERY WEAPON.', W / 2, 490, 44, 500, 9, 'center', '#ff9a5a');
      g.restore();
    },
  });

  // --- air --------------------------------------------------------------------
  again('p_a2a', 'd_fox', 4.8, ['AIR TO AIR', 'RADAR MISSILES', 'Fired from beyond sight'], {
    // From behind the wing and slowed down, so that the missiles can be seen all the way out.
    side: 'china_pak', enemy: 'nato', jet: 'jf17', az: 330, sun: 20, slow: 0.4,
    cam(t) { aimCam(F.rel(p, mix(11, 7, t / 5.2), mix(1.5, 3.5, t / 5.2), mix(-17, -22, t / 5.2)), F.rel(p, 0, 0.5, 40), 56, 5, 0.002); },
  });
  again('p_dodge', 'd_dodge', 3.6, ['AIR TO AIR', 'BREAK THE LOCK', 'Flares, chaff and hard turns']);
  again('p_a2g', 'f_hog', 3.6, ['AIR TO GROUND', 'CLOSE SUPPORT', 'Stop the column']);
  scene('p_bust', strike('buster', { left: 6.5 }, { dur: 8, grade: 'cold' }), ['AIR TO GROUND', 'BUNKER BUSTER', 'An H-20 bomber on call']);
  again('p_a2s', 'g_strike', 4.8, ['AIR TO SEA', 'ANTI-SHIP MISSILES', 'Low over the waves']);

  again('p_swarm', 'i_swarm', 4.8, ['AIR DEFENCE', 'DRONE SWARMS', 'Stop them before they get through']);

  // --- ground ------------------------------------------------------------------
  again('p_g2a', 'e_sam', 3.6, ['GROUND TO AIR', 'LONG-RANGE BATTERY', 'Missiles linked by radar']);
  again('p_flak', 'e_flak', 4.8, ['GROUND TO AIR', 'FLAK', 'Guns that fill the sky']);
  again('p_tanks', 'f_tanks', 4.8, ['GROUND TO GROUND', 'TANK BATTLES', 'Armour fights on its own']);
  again('p_rocket', 'f_grad', 3.6, ['GROUND TO GROUND', 'ROCKET ARTILLERY', 'Salvos across the valley']);

  // --- ballistic -----------------------------------------------------------------
  scene('p_force', {
    theater: 'alpine', side: 'china_pak', enemy: 'nato', sun: 20, az: 150, dur: 6.2, warm: 70, grade: 'cold',
    setup(x) {
      x.at = meadow();
      x.v = ['SHAHEEN-III', 'ABABEEL', 'GHAURI', 'NASR'].map((n, k) => unit('ballistic', `${n} MISSILE LAUNCHER (PAKISTAN)`, 'friendly', x.at.x + k * 21, x.at.z + k * 5));
    },
    start(x) { hidePlayer(6000); x.v.forEach((v) => { v.quaternion.copy(look(dirOf(160))); }); },
    step: still,
    cam(t, x) { const a = x.v[0].position; const u = ease(t / 6.2); aimCam(above(a.clone().add(V(mix(-12, 50, u), 0, 33)), 4.4), a.clone().add(V(mix(6, 58, u), 1.5, 4)), 52, 0, 0.001); },
    log: (x) => x.v.length,
  }, ['GROUND TO GROUND', 'PAKISTAN\'S MISSILE FORCE', 'Shaheen-III, Ababeel, Ghauri and Nasr']);
  scene('p_fatah', strike('ballistic', { skip: 0 }, { dur: 7.4 }), ['BALLISTIC', 'FATAH-II', 'Watch it from the launcher to the target']);
  scene('p_fatah2', strike('ballistic', { left: 3.4 }, { dur: 5.2 }), ['BALLISTIC', 'TERMINAL DIVE', 'Straight down on the battery']);
  scene('p_shield', {
    theater: 'alpine', side: 'china_pak', enemy: 'nato', sun: 22, az: 150, dur: 6.2, warm: 70, grade: 'cold',
    setup(x) {
      x.at = meadow();
      x.b = unit('sam', 'HQ-26 BATTERY', 'friendly', x.at.x, x.at.z, { missileShield: 'high' });
      x.f = unit('ballistic', 'ATACMS MISSILE LAUNCHER', 'hostile', x.at.x + 5000, x.at.z - 17000);
    },
    start(x) {
      hidePlayer(6000);
      x.b.roundsLeft = 8; x.b.pointDefenceCooldown = 0.7;
      c.war.lob(x.f, x.b.position.clone().add(V(500, 0, 900)), 'BALLISTIC');
      const m = (x.m = c.munitions.find((q) => q.kind === 'BALLISTIC'));
      const skip = 40;
      m.position.addScaledVector(m.velocity, skip); m.position.y -= 0.5 * 9.81 * skip * skip; m.velocity.y -= 9.81 * skip; m.age = skip; m.prevPosition.copy(m.position);
    },
    step: still,
    cam(t, x) {
      const b = x.b.position; const i = c.interceptors[0];
      if (i) x.see = i.mesh.position.clone();
      const aim = x.see ?? b.clone().add(V(0, 9, 0)); const far = x.see ? x.see.distanceTo(b) : 0;
      aimCam(above(b.clone().add(V(-30, 0, 40)), 3), b.clone().add(V(0, 8, 0)).lerp(aim, 0.9), mix(56, 30, clamp(far / 4000, 0, 1)), 0, 0.004 * Math.exp(-far / 300));
    },
    log: (x) => [c.interceptors.length, x.m.alive, Math.round(x.m.position.y)],
  }, ['MISSILE DEFENCE', 'HQ-26 BATTERY', 'Layers with the HQ-19 and HQ-11 guard the base']);

  // --- cruise and sea --------------------------------------------------------------
  scene('p_babur', strike('cruise', { skip: 0 }, { dur: 5.2 }), ['CRUISE', 'BABUR', 'Off the launcher and down into the valleys']);
  scene('p_babur2', strike('cruise', { left: 9 }, { dur: 5.2 }), ['CRUISE', 'BELOW THE RADAR', 'It follows the ground all the way in']);
  again('p_s2s', 'g_boats', 4.8, ['SEA TO SEA', 'MISSILE BOATS', 'Fast, small and dangerous']);
  const fleet = { theater: 'pacific', side: 'nato', enemy: 'russia', sun: 24, az: 35, grade: 'sea' };
  scene('p_nsm', strike('antiship', { left: 4.2 }, {
    ...fleet, az: 125, dur: 7,
    targets(x) { x.own = warship('ARLEIGH BURKE DESTROYER', 'burke', 'friendly', SEA[0], SEA[1]); // The camera stands on the far side of the arrival, so the direction of the attack decides where the sun is.
      const wet = (a, b) => [-1500, -700, 0, 700, 1500].every((d) => s.world.sampleHeight(a + d, b) < sea() && s.world.sampleHeight(a, b + d) < sea());
      const [fx, fz] = [[0, 21000], [-21000, 0], [21000, 0], [15000, 15000], [-15000, 15000]].map(([a, b]) => [SEA[0] + a, SEA[1] + b]).find(([a, b]) => wet(a, b)) ?? [SEA[0] + 2500, SEA[1] - 21000];
      x.where = [fx, fz]; x.foe = warship('SOVREMENNY DESTROYER', 'sovremenny', 'hostile', fx, fz); },
  }), ['SEA TO SEA', 'SHIP KILLERS', 'Two missiles, one warship']);
  scene('p_s2a', strike('longsam', { skip: 0 }, {
    ...fleet, dur: 6.4,
    targets(x) { x.own = warship('ARLEIGH BURKE DESTROYER', 'burke', 'friendly', SEA[0], SEA[1]); },
    // It arrives only now, or the destroyer would deal with it before the scene begins.
    begin(x) { x.foe = jet('su35', 'hostile', 'SU-35S'); x.foe.position.set(SEA[0] + 1500, 3200, SEA[1] - 7000); },
  }), ['SEA TO AIR', 'SM-6', 'The fleet clears the sky for you']);
  scene('p_s2g', strike('cruise', { skip: 0 }, {
    ...fleet, dur: 5.2,
    targets(x) { x.own = warship('ARLEIGH BURKE DESTROYER', 'burke', 'friendly', SEA[0], SEA[1]); const e = c.layout.enemyBase; x.park = park(e.x, e.z); },
  }), ['SEA TO GROUND', 'TOMAHAWK', 'From the fleet to targets inland']);
  again('p_sub', 'h_torp', 6, ['UNDER THE SEA', 'TORPEDO AWAY', 'It searches, turns and homes in by itself']);

  // --- space ------------------------------------------------------------------------
  const orbit = { targets() {}, dur: 5.2 };
  scene('p_asat', strike('asat', { skip: 0 }, orbit), ['GROUND TO SPACE', 'DN-3', 'Blind the enemy from the ground up']);
  scene('p_sm3', strike('asat', { skip: 0 }, {
    ...fleet, dur: 5.2,
    targets(x) { x.own = warship('ARLEIGH BURKE DESTROYER', 'burke', 'friendly', SEA[0], SEA[1]); },
  }), ['SEA TO SPACE', 'SM-3', 'A destroyer reaches for orbit']);
  scene('p_asat2', strike('asat', { left: 4 }, { ...orbit, dur: 7.4 }), ['IN SPACE', 'SATELLITE KILL', 'Their spy satellite is gone']);

  const three = () => { const e = c.layout.enemyBase; for (const [a, b] of [[0, 0], [9000, -3000], [-9000, 4000]]) park(e.x + a, e.z + b, 2); };
  // --- nuclear ------------------------------------------------------------------------
  scene('p_nasr', strike('tactical', { skip: 0 }, { dur: 5.2 }), ['NUCLEAR, TACTICAL', 'NASR', 'Released only when you choose it in the briefing']);
  scene('p_nasr2', strike('tactical', { left: 1.2 }, { dur: 10 }), ['NUCLEAR, TACTICAL', 'BATTLEFIELD WARHEAD', 'Light first, then the blast wave']);
  scene('p_mass', strike('strategic', { skip: 0, massive: true }, { dur: 7.4, targets: three }), ['NUCLEAR, MASSIVE', 'ONE ORDER, THREE MISSILES', 'Every side has its own arsenal']);
  scene('p_mass2', strike('strategic', { skip: 27, massive: true }, { dur: 5.2 }), ['THROUGH SPACE', 'THERMONUCLEAR', 'Warheads free above the world']);
  scene('p_mass3', strike('strategic', { left: 3, massive: true }, { dur: 13 }), ['NUCLEAR, MASSIVE', 'THERMONUCLEAR STRIKE', 'The last resort']);

  scene('p_end', {
    theater: 'alpine', side: 'china_pak', sun: 7, az: 132, jet: 'jf17', dur: 9, grade: 'warm', punch: 0.8,
    start(x) { x.h = 120; place(V(0, 4300, 0), x.h, 240); },
    step(t, x) { F.fly(dirOf(x.h, 2), 0.85); },
    cam(t) { aimCam(F.rel(p, mix(14, 30, t / 9), mix(3, 9, t / 9), mix(-24, -52, t / 9)), F.rel(p, 0, mix(5, 13, t / 9), 8), 46); },
    over: (t) => {
      const a = ease((t - 0.6) / 0.6) * clamp((8.1 - t) / 0.6, 0, 1);
      g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 40;
      spaced('PARVAAZ', W / 2, 400, 150, 600, 24, 'center');
      spaced('AIR. LAND. SEA. SPACE.', W / 2, 484, 42, 500, 9, 'center', '#ff9a5a');
      g.restore();
      if (t > 7.8) { g.fillStyle = `rgba(0,0,0,${clamp((t - 7.8) / 0.6, 0, 1)})`; g.fillRect(0, 0, W, H); }
    },
  });
  window.addShots(shots);
})();
