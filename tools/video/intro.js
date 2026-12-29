/* The intro film: 120 beats a minute, so a beat is 30 frames and a bar is 2 seconds. Borrows shots of the trailer and the long demo. */
(() => {
  const F = window.film;
  const { litSpot, s, c, p, V, ease, mix, clamp, dirOf, place, fly, put, ground, aimCam, rel, look, jet, unit, mine, hidePlayer, setCtrl, spaced, g, W, H, cam } = F;
  const sea = () => s.world.currentTheater.waterLevelM;
  const sun = () => s.world.sunDirection.clone();
  const hdgOf = (d) => (Math.atan2(d.x, -d.z) * 180) / Math.PI;
  const above = (v, h) => { v.y = Math.max(v.y, ground(v.x, v.z) + h); return v; };
  const still = () => { setCtrl({}); s.aircraftMesh.root.visible = false; };
  const lock = (v, slot) => { c.setMasterModeSlot(slot); c.missileCooldown = 0; c.lockedTargetId = v.id; c.radarLockProgress = 1; };
  const face = (v, hdg) => { v.courseRad = (hdg * Math.PI) / 180; v.quaternion.copy(look(dirOf(hdg))); };
  const SEA = [2500, -4000];
  const ORANGE = '#ff7a2e';
  const EDGE = 132; // black bars

  // Units marked `filmed` are moved by the film alone.
  const drive = c.war.updateVector.bind(c.war);
  c.war.updateVector = (v, ...a) => (v.filmed ? true : drive(v, ...a));

  // The big missiles smoke from the tail, not from the middle.
  const trail = c.effects.missileTrail.bind(c.effects);
  c.effects.missileTrail = (from, to, scale, on) => {
    if (scale !== 2.2) { trail(from, to, scale, on); return; }
    const m = c.munitions.find((q) => q.kind === 'BALLISTIC' && q.position.distanceTo(to) < 1);
    const back = m ? m.velocity.clone().normalize().multiplyScalar(-24) : V(0, 0, 0);
    trail(from.clone().add(back), to.clone().add(back), scale, on);
  };

  // --- words ---------------------------------------------------------------
  const soft = (a, blur = 20) => { g.globalAlpha = clamp(a, 0, 1); g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = blur; };
  const inOut = (t, dur, k = 0.2) => clamp(t / k, 0, 1) * clamp((dur - t) / k, 0, 1);
  const shade = (a, h = 380) => {
    const l = g.createLinearGradient(0, H - EDGE - h, 0, H - EDGE);
    l.addColorStop(0, 'rgba(0,0,0,0)');
    l.addColorStop(1, `rgba(0,0,0,${a})`);
    g.fillStyle = l;
    g.fillRect(0, H - EDGE - h, W, h);
  };
  /** Large words that slam in from the front. */
  const slam = (text, t, y, size, color = '#fff', gap = 0.09) => {
    if (t <= 0) return;
    const k = (1 + 0.8 * Math.exp(-t * 17)) * (1 + t * 0.012);
    g.save();
    soft(t / 0.07, 44);
    g.translate(W / 2, y);
    g.scale(k, k);
    spaced(text, 0, 0, size, 600, size * gap, 'center', color);
    g.restore();
  };
  const line = (text, t, y, size = 40, gap = 6, color = 'rgba(255,255,255,0.94)') => {
    if (t <= 0) return;
    g.save();
    soft(ease(t / 0.4));
    spaced(text, W / 2, y, size, 500, gap + 10 * (1 - ease(t / 0.9)), 'center', color);
    g.restore();
  };
  /** Name, role and up to three numbers that count up. */
  const panel = (name, role, stats, t, dur) => {
    const a = inOut(t, dur);
    if (a <= 0) return;
    g.save();
    g.globalAlpha = a;
    shade(0.72);
    soft(a);
    const e = ease(t / 0.3);
    const x = 104 - 60 * (1 - e);
    const y = H - EDGE - 118;
    g.fillStyle = ORANGE;
    g.fillRect(x, y - 78, 8, 128 * ease(t / 0.35));
    const w = spaced(name, x + 32, y, 96, 600, 5);
    spaced(role, x + 35, y + 44, 31, 500, 2.4, 'left', 'rgba(255,255,255,0.88)');
    stats.forEach(([value, unitName, what], k) => {
      const q = t - 0.3 - k * 0.14;
      if (q <= 0) return;
      const sx = W - 104 - (stats.length - 1 - k) * (stats.length > 2 ? 262 : 310);
      soft(a * ease(q / 0.2));
      const n = typeof value === 'number' ? value * (1 - Math.pow(1 - clamp(q / 0.7, 0, 1), 3)) : value;
      const text = typeof n === 'number' ? (value % 1 ? n.toFixed(String(value).split('.')[1].length) : Math.round(n).toLocaleString('en-US')) : n;
      spaced(`${text}${unitName}`, sx, y, 58, 600, 1, 'right');
      spaced(what, sx, y + 42, 25, 500, 1.6, 'right', '#ffb083');
    });
    g.restore();
    return w;
  };
  /** A thin line from a point on the machine to its name. `at` is a point in the world, dx and dy the way to the words. */
  /** A rocket flame under a missile, drawn on the picture: in slow motion the game's own is only a puff. */
  const flame = (m, tail, length, t) => {
    if (!m) return;
    const down = m.velocity.clone().normalize().negate();
    const at = (d) => { const q = m.position.clone().addScaledVector(down, d).project(cam); return [((q.x + 1) / 2) * W, ((1 - q.y) / 2) * H, q.z]; };
    const [x0, y0, z] = at(tail);
    if (z > 1) return;
    const [x1, y1] = at(tail + length * (1 + 0.05 * Math.sin(t * 61) + 0.04 * Math.sin(t * 97)));
    const len = Math.hypot(x1 - x0, y1 - y0); const w = len * 0.13;
    g.save();
    g.beginPath(); g.rect(0, EDGE, W, H - 2 * EDGE); g.clip();
    g.translate(x0, y0); g.rotate(Math.atan2(y1 - y0, x1 - x0));
    g.globalCompositeOperation = 'lighter';
    const halo = g.createRadialGradient(len * 0.25, 0, 0, len * 0.25, 0, len * 0.8);
    halo.addColorStop(0, 'rgba(255,170,80,0.55)'); halo.addColorStop(1, 'rgba(255,110,30,0)');
    g.fillStyle = halo; g.fillRect(-len, -len, len * 3, len * 2);
    for (const [k, wide, color, blur] of [[1, 1, '255,120,35', 26], [0.8, 0.72, '255,190,90', 16], [0.5, 0.45, '255,250,225', 9]]) {
      const c2 = g.createLinearGradient(0, 0, len * k, 0);
      c2.addColorStop(0, `rgba(${color},1)`); c2.addColorStop(0.5, `rgba(${color},0.8)`); c2.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = c2; g.filter = `blur(${blur}px)`;
      g.beginPath(); g.moveTo(0, -w * 0.5 * wide);
      g.bezierCurveTo(len * 0.2 * k, -w * 1.25 * wide, len * 0.6 * k, -w * 0.9 * wide, len * k, 0);
      g.bezierCurveTo(len * 0.6 * k, w * 0.9 * wide, len * 0.2 * k, w * 1.25 * wide, 0, w * 0.5 * wide);
      g.fill();
    }
    g.restore();
  };
  const call = (at, text, dx, dy, t, dur) => {
    const a = inOut(t, dur, 0.15);
    if (a <= 0) return;
    const q = at.clone().project(cam);
    if (q.z > 1 || Math.abs(q.x) > 1 || Math.abs(q.y) > 0.8) return;
    const x = ((q.x + 1) / 2) * W;
    const y = ((1 - q.y) / 2) * H;
    const k = ease(t / 0.3);
    const [ex, ey] = [x + dx * k, Math.max(y + dy * k, EDGE + 56)];
    g.save();
    soft(a, 10);
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 2.5;
    const r = 9 + 26 * Math.exp(-t * 9);
    g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    g.fillStyle = ORANGE;
    g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill();
    g.beginPath(); g.moveTo(x + (dx * 9) / Math.hypot(dx, dy), y + (dy * 9) / Math.hypot(dx, dy)); g.lineTo(ex, ey);
    const side = Math.sign(dx) || 1;
    g.font = '500 30px "Saira Semi Condensed", sans-serif';
    const tw = g.measureText(text).width + text.length * 2;
    const run = ease((t - 0.2) / 0.25) * tw;
    g.lineTo(ex + side * run, ey);
    g.stroke();
    if (t > 0.25) {
      g.globalAlpha = a * 0.42 * ease((t - 0.25) / 0.2); g.fillStyle = '#05080f'; g.shadowBlur = 0; g.fillRect(side > 0 ? ex - 6 : ex - tw - 6, ey - 44, tw + 12, 43);
      soft(a * ease((t - 0.25) / 0.2), 12); spaced(text, side > 0 ? ex + 4 : ex - 4, ey - 12, 30, 500, 2, side > 0 ? 'left' : 'right'); }
    g.restore();
  };

  const low = (text, t, y, size, gap) => { g.save(); g.globalAlpha = ease(t / 0.4); shade(0.62, 300); g.restore(); line(text, t, y, size, gap); };

  const base = { warm: 44, clouds: 0.4, flash: false, blur: true, grade: 'warm', punch: 0.7 };
  const add = (o) => window.addShots(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...base, ...v }])));
  const word = (text, from = 0) => (t) => { shade(0.6, 260); slam(text, t - from - 0.02, H - EDGE - 52, 104); };
  /** Heading that puts the sun ahead on the right, or on the left with side -1. The camera then sees the lit side. */
  const sunny = (side = 1, off = 62) => hdgOf(sun()) - side * off;

  add({
    // ---- before the title: quiet -----------------------------------------------
    i_dawn: {
      theater: 'pacific', side: 'china_pak', enemy: 'nato', sun: 4, az: 200, clouds: 0.5, jet: 'jf17', dur: 6.4, fadeIn: 2, punch: 0,
      start(x) { x.h = hdgOf(sun()) + 180; place(V(0, 1700, 4000), x.h, 210); },
      step(t, x) { fly(dirOf(x.h, 0.4), 0.8); },
      cam(t) { const u = t / 6.4; aimCam(rel(p, mix(-5, 3, u), mix(-3.5, -1, u), mix(150, 44, ease(u))), rel(p, 0, mix(9, 2.5, u), 0), 34, mix(2, -1, u)); },
      over(t) {
        g.save();
        soft(ease((t - 1.4) / 0.9) * ease((5.9 - t) / 0.5), 30);
        g.font = '150px "Noto Nastaliq Urdu"'; g.textAlign = 'center'; g.fillStyle = '#ffd0ae';
        g.fillText('پرواز', W / 2, 400);
        soft(ease((t - 2.4) / 0.7) * ease((5.9 - t) / 0.5));
        spaced('PARVAAZ  ·  URDU FOR FLIGHT', W / 2, 860, 40, 500, 9, 'center');
        g.restore();
      },
    },
    i_burn: {
      theater: 'alpine', side: 'nato', sun: 9, az: 132, jet: 'f14', dur: 2.4,
      start(x) { x.h = sunny(1, 110); place(V(0, 5000, 5000), x.h, 240); },
      step(t, x) { fly(dirOf(x.h, 0), 1); },
      cam(t) { const u = t / 2.4; aimCam(rel(p, mix(7.6, 5.2, u), mix(2.6, 1.6, u), mix(-20, -18, u)), rel(p, 0.3, -0.3, -7), 40, mix(-3, 1, u), 0.0012); },
      over: (t) => low('38 JETS', t - 0.35, 870, 62, 16),
    },
    i_glass: {
      theater: 'alpine', side: 'world', sun: 12, az: 132, jet: 'kf21', dur: 2.4,
      start(x) { x.h = sunny(1, 60); place(V(0, 5000, 5000), x.h, 240, 0, 12); },
      step(t, x) { fly(dirOf(x.h, 0), 0.8); },
      cam(t) { const u = t / 2.4; aimCam(rel(p, mix(5.4, 4.2, u), mix(3.1, 2.2, u), mix(9, 12.5, u)), rel(p, 0, 0.5, 4.6), 38, 4); },
      over: (t) => low('4 SIDES OF THE WORLD', t - 0.35, 870, 62, 16),
    },
    i_rail: {
      theater: 'alpine', side: 'nato', sun: 12, az: 132, jet: 'eurofighter', dur: 2.4,
      start(x) { x.h = sunny(1, 75); place(V(0, 5000, 5000), x.h, 240, 0, -38); },
      step(t, x) { fly(dirOf(x.h - 1, 0), 0.8); },
      cam(t) { const u = t / 2.4; aimCam(rel(p, mix(8.5, 6.4, u), mix(-3.4, -2.2, u), mix(8, 3, u)), rel(p, 1.6, -0.9, mix(1, -1.4, u)), 42, -5); },
      over: (t) => low('AIR   ·   LAND   ·   SEA', t - 0.35, 870, 62, 16),
    },
    i_eng: {
      theater: 'alpine', side: 'nato', sun: 12, az: 132, jet: 'b52', dur: 2.4,
      start(x) { x.h = sunny(1, 45); place(V(0, 5000, 5000), x.h, 200); },
      step(t, x) { fly(dirOf(x.h, 0), 0.8); },
      cam(t) { const u = t / 2.4; aimCam(rel(p, mix(33, 25, u), mix(-3.5, -2.4, u), mix(17, 14, u)), rel(p, mix(13, 9, u), -0.6, 2), 40, 3); },
      over: (t) => low('ONE SKY', t - 0.35, 870, 62, 16),
    },
    i_buzz: { ...window.filmShots.t_buzz, side: 'russia', enemy: 'nato', jet: 'su57', over: undefined },
    i_title: {
      theater: 'alpine', side: 'nato', sun: 9, az: 40, clouds: 0.5, jet: 'f14', dur: 4.4, punch: 1.8, warm: 60,
      setup(x) { x.w = ['kf21', 'j20', 'su57', 'eurofighter'].map((k) => jet(k, 'friendly')); },
      start(x) { place(V(0, 4900, 3000), 20, 250); x.at = [V(-21, -1, -16), V(21, -1, -16), V(-42, -2, -32), V(42, -2, -32)]; },
      step(t, x) { fly(dirOf(20, 1), 1); x.w.forEach((v, k) => put(v, rel(p, x.at[k].x, x.at[k].y + Math.sin(F.sim + k * 2) * 0.4, x.at[k].z), dirOf(20, 1), 0, 250)); },
      cam(t) { const u = t / 4.4; aimCam(rel(p, mix(-10, 10, u), mix(5, 9, u), mix(-66, -92, u)), rel(p, 0, 15, 40), 48, mix(4, -3, u)); },
      over(t) {
        g.fillStyle = 'rgba(6,10,20,0.36)'; g.fillRect(0, EDGE, W, H - 2 * EDGE);
        slam('PARVAAZ', t, 540, 260, '#fff', 0.1);
        const k = ease((t - 0.25) / 0.5);
        g.fillStyle = ORANGE; g.fillRect(W / 2 - 330 * k, 590, 660 * k, 5);
        line('THE WHOLE WORLD IS IN THE FIGHT', t - 0.5, 665, 44, 8);
      },
    },
  });

  // ---- one hero at a time, with its parts named ---------------------------------
  // cam: right, up and forward of the jet, from and to. calls: point on the jet, words, way to the words, start.
  const HEROES = {
    h_f14: {
      jet: 'f14', side: 'nato', theater: 'pacific', sun: 14, az: 200, grade: 'sea', name: 'F-14A TOMCAT', role: 'Carrier interceptor with six Phoenix missiles',
      stats: [[2485, ' km/h', 'TOP SPEED'], [24, '', 'TARGETS TRACKED'], [6, '', 'FIRED AT ONCE']],
      from: [19, 1.5, 19], to: [22, 5.5, 3], aim: [0, 0, 1], calls: [[[0, -0.8, 8.8], 'AWG-9 RADAR', 150, -120, 0.5], [[1.5, -1, -9], '2 AFTERBURNERS', -90, -170, 1.2]],
    },
    h_j20: {
      jet: 'j20', side: 'china_pak', theater: 'alpine', sun: 16, az: 132, grade: 'cold', name: 'J-20A MIGHTY DRAGON', role: 'China\'s stealth hunter', hand: -1,
      stats: [['PL-15', '', 'LONG-RANGE MISSILE'], [2, '', 'ENGINES']],
      from: [15, 7, 20], to: [21, 2.2, 9], aim: [0, 0, 1], calls: [[[-2.6, -0.1, 5.3], 'CANARDS', 150, -150, 1.1], [[0, -0.6, 9.6], 'AESA RADAR', -90, -120, 0.5]],
    },
    h_kf21: {
      jet: 'kf21', side: 'world', theater: 'canyon', sun: 22, az: 150, grade: 'hot', name: 'KF-21 BORAMAE', role: 'South Korea\'s first home-built fighter of its class',
      stats: [[1.81, ' MACH', 'FLOWN IN TESTS'], [4, '', 'METEOR MISSILES'], [11.2, ' m', 'WINGSPAN']],
      from: [21, 5, -4], to: [15, 2.6, 16], aim: [0, 0, 0], calls: [[[0.9, -1, 0.6], 'METEORS UNDER THE BELLY', 300, 105, 1.3], [[1.6, 2, -5.6], 'TWIN TAILS', -120, -110, 0.5]],
    },
    h_su57: {
      jet: 'su57', side: 'russia', theater: 'alpine', sun: 13, az: 70, grade: 'warm', name: 'SU-57 FELON', role: 'Russia\'s stealth fighter that turns with its engines', hand: -1,
      stats: [[284, ' kN', 'THRUST'], [14.1, ' m', 'WINGSPAN']],
      from: [16, 9, -15], to: [20, 5, 7], aim: [0, 0, 0], calls: [[[-1.4, 0, -8.4], 'THRUST VECTORING', -120, 130, 0.5], [[0, -0.2, 9], '5 RADAR ARRAYS', 120, -130, 1.5]],
    },
    h_b52: {
      jet: 'b52', side: 'nato', theater: 'alpine', sun: 14, az: 132, grade: 'cold', name: 'B-52H STRATOFORTRESS', role: 'Eight engines and no hurry', speed: 200,
      stats: [[56, ' m', 'WINGSPAN'], [31700, ' kg', 'WEAPONS']],
      from: [30, -5, 46], to: [52, 9, 30], aim: [0, 0, 0], calls: [[[10.5, -3.4, 5], 'TWIN ENGINE PODS', 120, 80, 0.6]],
    },
    h_h6k: {
      jet: 'h6k', side: 'china_pak', theater: 'pacific', sun: 9, az: 200, grade: 'sea', name: 'H-6K', role: 'China\'s ship hunter, with J-16 escort', speed: 200, hand: -1, escort: 'j16',
      stats: [[6, '', 'LARGE MISSILES'], [2, '', 'J-16 ESCORTS']],
      from: [38, 12, 24], to: [30, -4, 32], aim: [0, 0, 0], calls: [[[-7.5, -1.6, 0], 'ANTI-SHIP MISSILES', -120, 140, 0.8]],
    },
  };
  const D = 4.4;
  for (const [name, o] of Object.entries(HEROES)) {
    const hand = o.hand ?? 1;
    add({
      [name]: {
        theater: o.theater, side: o.side, enemy: o.side === 'nato' ? 'russia' : 'nato', sun: o.sun, az: o.az, clouds: 0.45, jet: o.jet, grade: o.grade, dur: D, punch: 1.3, warm: 60,
        setup(x) { x.w = o.escort ? [jet(o.escort, 'friendly'), jet(o.escort, 'friendly')] : []; },
        start(x) { x.h = sunny(hand); place(V(0, o.theater === 'pacific' ? 1700 : 5000, 4000), x.h, o.speed ?? 240, 0, (o.bank ?? 0) * -hand); },
        step(t, x) { fly(dirOf(x.h - (o.bank ? hand * t * 7 : 0), 0), o.speed ? 0.8 : 1); x.w.forEach((v, k) => put(v, rel(p, (k ? 1 : -1) * 32, 2 + Math.sin(F.sim + k * 2) * 0.5, -20), dirOf(x.h), 0, 200)); },
        cam(t) {
          // Quick at first, then it settles for the numbers.
          const u = 1 - Math.pow(1 - clamp(t / D, 0, 1), 1.7);
          const at = [0, 1, 2].map((k) => mix(o.from[k], o.to[k], u));
          aimCam(rel(p, hand * at[0], at[1], at[2]), rel(p, o.aim[0], o.aim[1] - (o.speed ? 4 : 2), o.aim[2]), 44, hand * mix(-5, 2, u));
        },
        over(t) {
          panel(o.name, o.role, o.stats, t - 0.12, D - 0.5);
          for (const [q, text, dx, dy, from] of o.calls) call(rel(p, q[0] * (o.keep ? 1 : 1), q[1], q[2]), text, dx, dy, t - from, D - from - 0.6);
        },
      },
    });
  }

  // ---- a jet on every beat ---------------------------------------------------------
  [['eurofighter', 'TYPHOON'], ['j16', 'J-16'], ['f22', 'F-22'], ['j35', 'J-35'], ['mig31', 'MIG-31'], ['rafale', 'RAFALE'], ['tu160', 'TU-160'], ['f15', 'F-15'],
    ['jf17', 'JF-17'], ['b1b', 'B-1B'], ['su30mkm', 'SU-30MKM'], ['gripen', 'GRIPEN']].forEach(([id, name], k) => {
    const size = { tu160: 2.7, b1b: 2.2, mig31: 1.25, j16: 1.2, su30mkm: 1.2, gripen: 0.85 }[id] ?? 1;
    const hand = k % 2 ? -1 : 1;
    add({
      [`r${k + 1}`]: {
        theater: 'alpine', side: 'nato', sun: 17, az: 132, jet: id, dur: 0.9, punch: 1.3, glitch: true, grade: k % 2 ? 'cold' : 'hot',
        start(x) { x.h = sunny(hand, 70); place(V(0, 5100, 4000), x.h, 260, 0, hand * 26); },
        step(t, x) { fly(dirOf(x.h + hand * 25 * t, 2), 1); },
        cam(t) {
          const u = t / 0.9;
          const [r, h, f] = [[mix(16, 10, u), 3.5, mix(15, 13, u)], [mix(11, 16, u), 6.5, mix(12, 8, u)], [mix(17, 13, u), mix(-2, 1, u), mix(6, 12, u)]][k % 3];
          aimCam(rel(p, hand * r * size, h * size, f * size), rel(p, 0, -0.8 * size, 0), 48, hand * 9);
        },
        over(t) { shade(0.75, 288); slam(name, t, H - EDGE - 46, 140); },
      },
    });
  });

  // ---- the sea ------------------------------------------------------------------------
  const ship = (label, model, cls, x, z, hdg, speed = 12) => unit('ship', label, 'friendly', x, z, { shipClass: cls, shipModel: model, adsBaseRangeM: 0, speedMps: speed, headingDeg: hdg });
  const steer = (v, hdg) => { v.steerRad = v.courseRad = (hdg * Math.PI) / 180; v.fireCooldown = 999; v.strikeTimer = 999; };
  add({
    s_qe: {
      theater: 'pacific', side: 'nato', sun: 11, az: 200, dur: 4.4, punch: 1.2, grade: 'sea', jet: 'f35', warm: 60,
      setup(x) { x.v = ship('QUEEN ELIZABETH-CLASS CARRIER (UK)', 'carrier_qe', 'carrier', SEA[0], SEA[1], 150); x.e = ship('TYPE 45 DESTROYER (UK)', 'type45', 'destroyer', SEA[0] + 60 + 260, SEA[1] + 250 + 150, 150); },
      start(x) { steer(x.v, 150); steer(x.e, 150); x.d = dirOf(150); place(x.v.position.clone().addScaledVector(x.d, -520).add(V(40, 78, 0)), 150, 190); },
      step(t, x) { steer(x.v, 150); steer(x.e, 150); fly(dirOf(150, 0.5), 0.9); },
      cam(t, x) { const u = t / 4.4; const b = x.v.position; const r = V(-x.d.z, 0, x.d.x); aimCam(b.clone().addScaledVector(x.d, mix(255, 215, u)).addScaledVector(r, mix(95, 150, u)).setY(sea() + mix(9, 40, ease(u))), b.clone().addScaledVector(x.d, 30).setY(sea() + 26), 50, -2, 0.0015); },
      over: (t) => panel('HMS QUEEN ELIZABETH', 'One of the two biggest warships the Royal Navy has ever had', [[280, ' m', 'LONG'], [65000, ' t', 'STEEL AND JETS']], t - 0.12, 3.9),
    },
    s_ind: {
      theater: 'pacific', side: 'russia', enemy: 'nato', sun: 9, az: 200, dur: 4.4, punch: 1.2, grade: 'warm', jet: 'su30', warm: 60,
      setup(x) {
        x.v = [['INS VISAKHAPATNAM DESTROYER (INDIA)', 'visakhapatnam', 'destroyer', 0, 0], ['INS VIKRANT CARRIER (INDIA)', 'carrier_vikrant', 'carrier', -250, 250], ['ADMIRAL GORSHKOV FRIGATE', 'gorshkov', 'frigate', 130, 330]]
          .map(([l, m, k, r, f]) => ship(l, m, k, SEA[0] + r, SEA[1] - f, 180));
      },
      start(x) { x.v.forEach((v) => steer(v, 180)); place(V(SEA[0] + 40, sea() + 120, SEA[1] - 900), 180, 200); },
      step(t, x) { x.v.forEach((v) => steer(v, 180)); fly(dirOf(180, 0.5), 0.9); },
      cam(t, x) { const u = t / 4.4; const b = x.v[0].position; aimCam(V(b.x + mix(120, 40, u), sea() + mix(16, 46, ease(u)), b.z + mix(150, 205, u)), V(b.x - 60, sea() + 24, b.z - 120), 52, 2, 0.0015); },
      over: (t) => panel('BATTLE GROUP', 'INS Visakhapatnam leads INS Vikrant and Admiral Gorshkov', [[262, ' m', 'INS VIKRANT']], t - 0.12, 3.9),
    },
    s_salvo: {
      theater: 'pacific', side: 'china_pak', enemy: 'nato', sun: 8, az: 112, dur: 4.4, punch: 1.2, grade: 'sea', warm: 60,
      setup(x) { x.v = ship('TYPE 055 DESTROYER', 'type055', 'destroyer', SEA[0], SEA[1], 60); x.t = unit('ship', 'ARLEIGH BURKE DESTROYER', 'hostile', SEA[0] + 7000, SEA[1] - 6500, { shipClass: 'destroyer', shipModel: 'burke' }); },
      start(x) { hidePlayer(1500); p.position.set(SEA[0], sea() + 1500, SEA[1] + 5000); steer(x.v, 60); x.n = 0; },
      step(t, x) { still(); steer(x.v, 60); if (t > 0.35 + x.n * 0.5 && x.n < 7) { x.n++; c.launchSeaSkimmer(x.v, x.t, 1); } },
      cam(t, x) { const u = t / 4.4; const b = x.v.position; aimCam(V(b.x + mix(110, 84, u), sea() + mix(8, 15, u), b.z + mix(74, 96, u)), V(b.x, sea() + mix(16, 34, ease(u)), b.z), 56, -3, 0.003); },
      over: (t) => panel('TYPE 055', 'Anti-ship salvo from a 180-metre destroyer', [[7, '', 'MISSILES IN 4 SECONDS']], t - 0.12, 3.9),
      log: () => c.munitions.length,
    },
    s_sub: {
      theater: 'pacific', side: 'nato', sun: 7, az: 112, dur: 4.4, punch: 1, grade: 'gloom', warm: 60,
      setup(x) { x.v = unit('ship', 'VANGUARD-CLASS SUBMARINE (UK)', 'friendly', SEA[0], SEA[1], { shipClass: 'submarine', shipModel: 'vanguard', adsBaseRangeM: 0, depthM: 13, speedMps: 8, headingDeg: 60 }); },
      start(x) { hidePlayer(1500); p.position.set(SEA[0], sea() + 1500, SEA[1] + 9000); x.v.filmed = true; x.at = x.v.position.clone(); x.y = 0; },
      step(t, x) {
        still(); x.at.addScaledVector(dirOf(60), 8 * F.dt); x.deep = 17 * (1 - ease(t / 3)); put(x.v, x.at.clone().setY(sea() - x.deep), dirOf(60, 7 * Math.sin(Math.min(1, t / 3) * Math.PI)), 0, 8);
        if (Math.floor(t * 9) !== x.k && t < 3) { x.k = Math.floor(t * 9); c.effects.bubbles(x.v.position.clone().setY(sea() - 0.8).addScaledVector(dirOf(60), 66 - (x.k % 9) * 15)); }
      },
      cam(t, x) { const u = t / 4.4; const b = x.v.position.clone().setY(sea()); aimCam(b.clone().addScaledVector(dirOf(60), mix(112, 92, u)).add(V(mix(20, 34, u), mix(4, 9, u), mix(40, 48, u))), b.clone().addScaledVector(dirOf(60), 12).add(V(0, 5, 0)), 44, 0, 0.002); },
      over: (t) => panel('AND BELOW THE WAVES', 'HMS Vanguard comes up', [[150, ' m', 'LONG']], t - 0.12, 3.9),
      log: (x) => x.v.position.y.toFixed(1),
    },
  });

  // ---- the land --------------------------------------------------------------------------
  add({
    l_bavar: {
      theater: 'canyon', side: 'nato', enemy: 'russia', sun: 24, az: 215, clouds: 0.3, dur: 4.4, punch: 1.2, grade: 'hot', warm: 60,
      setup(x) { x.at = litSpot(300, 2000, 1800, 0.1); x.b = [0, 1].map((k) => unit('sam', 'BAVAR-373 BATTERY (IRAN)', 'hostile', x.at.x + k * 62, x.at.z - k * 36)); },
      start(x) { hidePlayer(6000); p.position.set(x.at.x, x.at.y + 5600, x.at.z - 9000); x.n = 0; },
      step(t, x) { still(); if (t > 0.4 + x.n * 0.5 && x.n < 7) c.launchSam(x.b[x.n++ % 2], 'player'); },
      cam(t, x) { const u = t / 4.4; const b = x.b[0].position; aimCam(above(b.clone().add(V(mix(-20, -30, u), 0, mix(30, 40, u))), 4), b.clone().add(V(10, mix(2, 15, ease(t / 3)), 0)), mix(50, 66, ease(t / 2.4)), -3, 0.004); },
      over: (t) => panel('BAVAR-373', 'Iran\'s long-range shield', [[300, ' km', 'CLAIMED RANGE']], t - 0.12, 3.9),
    },
    l_silo: {
      theater: 'canyon', side: 'nato', enemy: 'russia', sun: 12, az: 215, clouds: 0.25, dur: 6.4, punch: 1.4, grade: 'hot', warm: 70,
      slow: (t) => (t < 0.9 ? 1 : t < 4 ? mix(0.03, 0.09, ease((t - 1) / 3)) : mix(0.09, 0.3, ease((t - 4) / 2))),
      setup(x) { x.at = litSpot(300, 2000, 1800, 0.1); x.v = unit('ballistic', 'R-36M2 MISSILE SILO', 'hostile', x.at.x, x.at.z); x.t = unit('tank', 'M1A2 SEPV2 ABRAMS TANK', 'friendly', x.at.x + 1500, x.at.z - 14000); c.war.lob(x.v, x.t.position.clone(), 'BALLISTIC'); },
      start(x) { hidePlayer(6000); p.position.copy(x.at).add(V(0, 2500, 3000)); face(x.v, 15); },
      step(t, x) {
        still();
        if (t > 0.8 && !x.go) { x.go = true; x.v.fireCooldown = 0; }
        const m = c.munitions.find((q) => q.kind === 'BALLISTIC');
        if (m && !x.m) { x.m = m; m.position.y = x.v.position.y - 1; m.prevPosition.copy(m.position); m.velocity.set(4, 300, -10); }
      },
      cam(t, x) {
        const b = x.v.position; const up = x.m ? Math.max(0, x.m.position.y - b.y) : 0;
        const e = above(b.clone().add(V(-46, 0, 54)), 2.4); e.y += up * 0.72;
        aimCam(e, b.clone().add(V(-12, mix(4, -9, ease((t - 0.8) / 1.6)) + up, -10)), mix(48, 58, clamp(up / 60, 0, 1)), 0, x.m ? 0.007 * Math.exp(-(t - 0.8) * 0.5) : 0.0005);
      },
      over: (t) => { flame(c.munitions.find((q) => q.kind === 'BALLISTIC'), 17, 34, t); panel('R-36M2 "SATAN"', 'The heaviest missile in any silo. Stop it before it flies', [[34, ' m', 'TALL'], [211, ' t', 'AT LAUNCH']], t - 0.12, 5.9); },
      log: () => c.munitions.map((m) => [m.kind, Math.round(m.position.y)]),
    },
    l_zem: {
      ...window.filmShots.f_grad, enemy: 'russia', dur: 2.6, punch: 1.2, warm: 60,
      setup(x) {
        x.at = litSpot(300, 2000, 1800, 0.1);
        x.v = [0, 1, 2].map((k) => unit('artillery', 'ZEMLEDELIYE ROCKET LAUNCHER', 'hostile', x.at.x + k * 24, x.at.z - k * 9));
        x.t = unit('tank', 'M1A2 SEPV2 ABRAMS TANK', 'friendly', x.at.x + 2500, x.at.z - 8500);
      },
      over: (t) => panel('ZEMLEDELIYE', 'Rockets by the dozen', [], t - 0.1, 2.2),
    },
    l_helo: {
      theater: 'canyon', side: 'nato', enemy: 'russia', sun: 17, az: 150, clouds: 0.3, dur: 4.4, punch: 1.2, grade: 'warm', warm: 70,
      setup(x) { x.v = ['AH-64E APACHE', 'TIGER HAD ATTACK HELICOPTER (FRANCE)', 'MH-X SILENT HAWK', 'AH-64E APACHE'].map((l) => { const v = unit('helo', l, 'friendly', 0, 3000); v.filmed = true; return v; }); },
      start(x) {
        hidePlayer(6000); x.at = litSpot(0, 2500, 3000, 0.2); x.h = hdgOf(sun()) + 25; x.d = dirOf(x.h); x.r = V(-x.d.z, 0, x.d.x);
        p.position.copy(x.at).add(V(0, 2500, 0));
        x.y = x.v.map(() => null);
      },
      step(t, x) {
        still();
        x.v.forEach((v, k) => {
          const q = x.at.clone().addScaledVector(x.d, -104 - [0, 22, 40, 66][k] + F.sim * 27).addScaledVector(x.r, [7, -20, 24, -6][k]);
          let top = 0; for (const a of [0, 25, 60, 110]) top = Math.max(top, ground(q.x + x.d.x * a, q.z + x.d.z * a));
          const want = Math.max(top, x.at.y) + 9 + k * 2.5; x.y[k] = x.y[k] === null ? want : x.y[k] + (want - x.y[k]) * Math.min(1, F.dt * 1.5);
          q.y = x.y[k] + Math.sin(F.sim * 1.7 + k * 2) * 0.5;
          put(v, q, dirOf(x.h, -7), Math.sin(F.sim * 1.1 + k) * 4, 27);
          v.dustAt = (v.dustAt ?? k * 0.05) + F.dt;
          if (v.dustAt > 0.16) { v.dustAt = 0; c.effects.dust(V(q.x, ground(q.x, q.z) + 1, q.z), x.r.clone().multiplyScalar(Math.random() < 0.5 ? 9 : -9)); }
        });
      },
      cam(t, x) { const at = above(x.at.clone().addScaledVector(x.r, -3), 5); aimCam(at, x.v[0].position.clone().lerp(x.v[2].position, 0.45), mix(36, 62, ease(t / 3.8)), -3, 0.002 + 0.006 * Math.exp(-Math.pow((t - 3.9) / 0.6, 2))); },
      over: (t) => panel('GUNSHIPS', 'Apache, Tiger and Silent Hawk, right on the deck', [], t - 0.12, 3.9),
      log: (x) => x.v.map((v) => Math.round(v.position.y - ground(v.position.x, v.position.z))),
    },
    l_tank: {
      ...window.filmShots.f_tanks, enemy: 'russia', dur: 4.6, warm: 70, punch: 1.2,
      setup(x) {
        x.at = litSpot(300, 2000, 1800, 0.1);
        x.own = ['LECLERC AZUR TANK (FRANCE)', 'LEOPARD 2A6M TANK', 'M1A2 SEPV2 ABRAMS TANK', 'CHALLENGER 3 TANK (UK)'].map((l, k) => unit('tank', l, 'friendly', x.at.x + k * 22 - 36, x.at.z));
        x.foe = [0, 1, 2, 3].map((k) => unit('tank', 'T-90M PRORYV MBT', 'hostile', x.at.x + k * 60 - 90, x.at.z - 430 - (k % 2) * 40));
      },
      cam(t, x) { const at = above(x.at.clone().add(V(mix(-66, -60, t / 4.6), 0, -42)), 3.6); aimCam(at, x.at.clone().add(V(-6, 2.6, -2)), mix(34, 38, t / 4.6), 0, 0.002); },
      over: (t) => panel('ARMOUR', 'Leclerc, Leopard, Abrams and Challenger in one line', [], t - 0.4, 3.7),
    },
  });

  // ---- a breath, then the fight --------------------------------------------------------------
  const cut = (shot, text, from, more = {}) => ({ ...window.filmShots[shot], over: word(text, from), dur: from + 2.2, warm: 50, ...more });
  add({
    n_moon: {
      theater: 'alpine', side: 'nato', time: 'night', weather: 'clear', az: 100, grade: 'moon', jet: 'b2', dur: 2.4,
      start() { place(V(0, ground(0, 3600) + 700, 3600), 0, 210); }, step() { fly(dirOf(0, 0), 0.75); },
      cam(t) { const u = t / 2.4; aimCam(rel(p, mix(-34, -22, u), mix(12, 9, u), mix(-34, -40, u)), rel(p, 0, 0, 10), 48, 3); },
      over: (t) => low('FLY BY MOONLIGHT', t - 0.2, 870, 56, 12),
    },
    n_storm: { ...window.filmShots.w_storm, over: (t) => low('FIGHT IN THE STORM', t - 0.2, 870, 56, 12) },
    n_pit: {
      theater: 'alpine', side: 'nato', sun: 12, az: 215, jet: 'f22', view: 'cockpit', hud: true, bars: true, grade: undefined, dur: 4.4, punch: 0.4, warm: 60,
      setup(x) { x.v = [jet('su35', 'hostile', 'SU-35S'), jet('su57', 'hostile', 'SU-57')]; },
      start(x) { place(V(0, ground(0, 3600) + 900, 3600), 0, 250); x.v.forEach((v, k) => put(v, p.position.clone().add(V(-500 + k * 1300, 500, -7000)), dirOf(170), 0, 250)); lock(x.v[0], 1); },
      step(t) { fly(dirOf(t < 0.8 ? 0 : (t - 0.8) * 10, 1), 0.95); },
      over(t) { line('THEY KNOW YOU ARE HERE', t - 1.6, 236, 56, 12); },
    },
    f_cat: cut('a_cat', 'LAUNCH', 2.3),
    f_fox: {
      theater: 'alpine', side: 'nato', sun: 12, az: 132, jet: 'f14', dur: 2.6, punch: 1.4, grade: 'cold', warm: 60,
      setup(x) { x.v = jet('tu22m'); },
      start(x) { x.h = sunny(1, 60); place(V(0, 5200, 4000), x.h, 270); put(x.v, p.position.clone().addScaledVector(dirOf(x.h), 9000), dirOf(x.h + 180), 0, 250); x.v.hp = 9999; x.n = 0; },
      step(t, x) { const go = t > 0.12 + x.n * 0.42 && x.n < 6; if (go) { lock(x.v, 1); x.n++; } fly(dirOf(x.h, 0), 0.95, { launchMissilePressed: go }); },
      cam(t) { const u = t / 2.6; aimCam(rel(p, mix(17, 24, u), mix(-3, 2, u), mix(22, 6, u)), rel(p, 0, -2, mix(3, 14, u)), 58, -7, 0.002); },
      over: word('FIRE'),
      log: () => c.munitions.filter((m) => m.ownerId === 'player').length,
    },
    f_dodge: cut('d_dodge', 'EVADE', 0.3),
    f_merge: cut('t_merge', 'CLOSE IN', 0.6, { jet: 'j10c' }),
    f_kill: cut('t_kill', 'KILL', 0.4, { jet: 'jf17' }),
    f_dome: cut('dome', 'DEFEND', 0.6),
    f_strait: cut('t_strait', 'STRIKE', 1.2),
    f_razor: cut('g_razor', 'SWARM', 2),
    f_hog: cut('t_tanks', 'DESTROY', 0.6),
    f_torp: cut('h_torp', 'HUNT', 0.1),
    z_logo: {
      theater: 'pacific', side: 'world', sun: 5, az: 200, clouds: 0.5, jet: 'jf17', dur: 10, fadeOut: 2, punch: 1.6, warm: 90,
      setup(x) { x.w = ['f14', 'kf21', 'j20', 'su57', 'f22', 'eurofighter', 'rafale', 'j35'].map((k) => jet(k, 'friendly')); },
      start(x) { x.h = hdgOf(sun()) + 8; place(V(0, 1900, 4000), x.h, 235); x.at = x.w.map((_, k) => V((k % 2 ? 1 : -1) * (Math.floor(k / 2) + 1) * 20, -(Math.floor(k / 2) + 1), -(Math.floor(k / 2) + 1) * 16)); },
      step(t, x) { fly(dirOf(x.h, 0), 0.9); x.w.forEach((v, k) => put(v, rel(p, x.at[k].x, x.at[k].y + Math.sin(F.sim * 1.1 + k * 2) * 0.4, x.at[k].z), dirOf(x.h), Math.sin(F.sim * 0.8 + k) * 1.5, 235)); },
      cam(t) { const u = t / 10; aimCam(rel(p, mix(-12, 9, u), mix(12, 26, u), mix(-128, -190, u)), rel(p, 0, 24, 60), 46, mix(-3, 2, u)); },
      over(t) {
        g.fillStyle = `rgba(6,8,16,${0.42 * ease((t - 0.1) / 0.5)})`; g.fillRect(0, EDGE, W, H - 2 * EDGE);
        slam('PARVAAZ', t, 450, 260, '#fff', 0.1);
        const k = ease((t - 0.3) / 0.5);
        g.fillStyle = ORANGE; g.fillRect(W / 2 - 330 * k, 496, 660 * k, 5);
        const n = document.querySelectorAll('#mission-list .select-card').length;
        [['38', 'JETS'], ['4', 'SIDES'], [String(n), 'MISSIONS'], ['3', 'LEVELS']].forEach(([a, b], q) => {
          const e = t - 1 - q * 0.5;
          if (e <= 0) return;
          g.save(); soft(ease(e / 0.12)); g.translate(W / 2 + (q - 1.5) * 300, 625); const z = 1 + 0.6 * Math.exp(-e * 15); g.scale(z, z);
          spaced(a, 0, 0, 92, 600, 2, 'center'); spaced(b, 0, 46, 31, 500, 5, 'center', '#ffb083'); g.restore();
        });
        g.save(); soft(ease((t - 3.6) / 0.9), 24); g.font = '96px "Noto Nastaliq Urdu"'; g.textAlign = 'center'; g.fillStyle = '#ffd0ae'; g.fillText('پرواز', W / 2, 835); g.restore();
      },
    },
  });
})();
