/* The shots of the demo video. Each one stages a real scene in the game and films it. */
(() => {
  const { litSpot, s, c, p, V, ease, mix, clamp, dirOf, place, fly, put, ground, aimCam, rel, jet, unit, mine, hidePlayer, setCtrl, DT, spaced, g, W, H } = window.film;

  /** Launches one missile at a target the radar already holds. */
  const shootAt = (v, slot) => {
    c.setMasterModeSlot(slot);
    c.missileCooldown = 0;
    c.lockedTargetId = v.id;
    c.radarLockProgress = 1;
    setCtrlFire();
  };
  let fireNext = false;
  const setCtrlFire = () => (fireNext = true);
  const pilot = (dir, throttle, extra = {}) => {
    fly(dir, throttle, { launchMissilePressed: fireNext, ...extra });
    fireNext = false;
  };
  const orbit = (body, az, el, dist) => rel(body, Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);

  window.addShots({
    // ---- opening ------------------------------------------------------------
    open: {
      theater: 'alpine', sun: 15, az: 132, clouds: 0.4, jet: 'f22', dur: 6, fadeIn: 1.6, flash: false,
      start() { place(V(0, 4700, 6000), 20, 240); },
      step(t) { fly(dirOf(20 - t * 2, 0.5), 0.92); },
      cam(t) {
        const u = ease(t / 6);
        const at = orbit(p, mix(0.25, 1.75, u), mix(0.05, 0.16, u), mix(75, 19, ease(t / 5)));
        aimCam(at, rel(p, 0, 0.5, 1), 46);
      },
    },
    dusk: {
      theater: 'pacific', sun: 7, az: 205, clouds: 0.45, jet: 'j20', dur: 4, flash: false,
      start() { place(V(0, 1500, 4000), 60, 240); },
      step(t) { fly(dirOf(60 + t * 5, 1.5), 0.8); },
      cam(t) { aimCam(orbit(p, mix(2.5, 1.5, t / 4), mix(0.04, 0.2, t / 4), mix(34, 24, t / 4)), rel(p, 0, 0, 2), 38); },
    },
    cockpit: {
      theater: 'alpine', sun: 20, az: 132, clouds: 0.35, jet: 'f16', view: 'cockpit', dur: 4, flash: false, hud: true,
      start() { place(V(0, ground(0, 3600) + 700, 3600), 0, 250); },
      step(t) { fly(t < 0.6 ? dirOf(0, 0) : dirOf(0 + (t - 0.6) * 46, -4), 0.9); },
    },
    title: {
      theater: 'alpine', sun: 12, az: 70, clouds: 0.5, jet: 'f22', dur: 5, flash: false, fadeOut: 0.35,
      start() { place(V(0, 4900, 3000), 20, 240); },
      step() { fly(dirOf(20, 1), 0.95); },
      cam(t) { aimCam(rel(p, mix(-9, 9, t / 5), 5, mix(-36, -54, t / 5)), rel(p, 0, mix(11, 13, t / 5), 40), 46); },
      over(t) {
        const a = ease((t - 0.5) / 0.7);
        g.save();
        g.globalAlpha = a;
        g.shadowColor = 'rgba(0,0,0,0.65)';
        g.shadowBlur = 40;
        spaced('PARVAAZ', W / 2, 560, 190, 700, mix(64, 44, ease(t / 5)), 'center');
        g.globalAlpha = ease((t - 1.3) / 0.7);
        spaced('AIR  ·  LAND  ·  SEA  ·  SPACE', W / 2, 640, 34, 500, 9, 'center', 'rgba(255,255,255,0.92)');
        g.restore();
      },
    },
    // ---- air to air ---------------------------------------------------------
    launch: {
      theater: 'alpine', sun: 24, az: 132, clouds: 0.4, jet: 'f15', dur: 3, title: 'AIR TO AIR', sub: 'Radar missiles, heat seekers and guns',
      setup(x) { x.v = jet('su35'); },
      start(x) {
        place(V(0, 5200, 4000), 20, 270);
        put(x.v, p.position.clone().addScaledVector(dirOf(20), 9000), dirOf(200), 0, 250);
        x.v.hp = 9999;
        x.done = 0;
      },
      step(t, x) {
        if ((t > 0.55 && x.done === 0) || (t > 1.35 && x.done === 1)) { shootAt(x.v, 1); x.done++; }
        pilot(dirOf(20, 0), 0.92);
      },
      cam(t) { aimCam(rel(p, mix(25, 21, t / 3), mix(-4.5, 4, t / 3), mix(18, -26, ease(t / 3))), rel(p, 0, -1.5, mix(2, 13, ease(t / 2.4))), 58, -4); },
    },
    seeker: {
      theater: 'alpine', sun: 24, az: 132, clouds: 0.4, jet: 'f15', dur: 4.5,
      setup(x) { x.v = jet('su57'); },
      start(x) {
        place(V(0, 5200, 4000), 20, 270);
        put(x.v, p.position.clone().addScaledVector(dirOf(20), 1750).add(V(0, 120, 0)), dirOf(335), -35, 250);
        x.v.hp = 40;
        x.fired = false;
        x.last = null;
      },
      step(t, x) {
        if (!x.fired) { shootAt(x.v, 2); x.fired = true; }
        pilot(dirOf(20, 0), 0.92);
      },
      cam(t, x) {
        const m = mine();
        if (m && m.alive) {
          const d = m.velocity.clone().normalize();
          const side = V().crossVectors(d, V(0, 1, 0)).normalize();
          const dist = x.v.position.distanceTo(m.position);
          x.pos = m.position.clone().addScaledVector(d, -15).addScaledVector(side, 7).add(V(0, 3, 0));
          x.dir = d;
          x.kill = t;
          aimCam(x.pos, dist < 900 ? x.v.position : m.position.clone().addScaledVector(d, 60), 50, 0, 0.0015);
        } else if (x.pos) {
          const w = c.wrecks[0]?.mesh.position ?? x.v.position;
          if (!x.back) { x.back = true; x.pos.addScaledVector(x.dir, -75); }
          x.pos.addScaledVector(x.dir, 150 * DT);
          x.pos.addScaledVector(V(1, 0.4, 0), 20 * DT);
          const d = x.pos.distanceTo(w);
          aimCam(x.pos, w, clamp(5200 / d, 20, 55), 0, 0.004 * Math.exp(-(t - x.kill) * 2));
        }
      },
      log: (x) => [Math.round(mine()?.position.distanceTo(x.v.position) ?? -1), x.v.alive],
    },
    guns: {
      theater: 'alpine', sun: 14, az: 132, clouds: 0.35, jet: 'rafale', view: 'chase', dur: 4, hud: true, seed: 3,
      setup(x) { x.v = jet('mig29', 'hostile', 'MIG-29S FULCRUM'); },
      start(x) {
        place(V(0, 4300, 3500), 350, 265);
        x.v.hp = 100000;
        x.dir = dirOf(350, 0);
        x.pos = p.position.clone().addScaledVector(x.dir, 230).add(V(0, 12, 0));
        x.h = 350;
        x.dead = false;
        c.setMasterModeSlot(1);
      },
      step(t, x) {
        x.dir = dirOf(350 + Math.sin(t * 1.5) * 2.2, 1);
        if (x.v.alive) { x.pos.addScaledVector(x.dir, 262 * DT); put(x.v, x.pos, x.dir, 24, 262); }
        c.lockedTargetId = x.v.alive ? x.v.id : null;
        c.radarLockProgress = 1;
        const range = x.pos.distanceTo(p.position);
        const lead = x.pos.clone().addScaledVector(x.dir, 0).sub(p.position).normalize();
        fly(x.dead ? dirOf(350, 3) : lead, range > 300 ? 1 : 0.8, { fireGun: t > 1 && t < 2.6 });
        if (t > 2.4 && !x.dead) { x.dead = true; x.v.hp = 1; c.damageVector(x.v, 500, p.position, 'GUN', true); }
      },
    },
    // ---- surface to air -----------------------------------------------------
    s400: {
      theater: 'canyon', sun: 30, az: 160, clouds: 0.3, dur: 3.5, title: 'GROUND TO AIR', sub: 'S-400, HQ-9 and Patriot against Iron Dome and THAAD',
      setup(x) { x.b = unit('sam', 'S-400 TRIUMF (SA-21)', 'hostile', 300, 2000); },
      start(x) {
        hidePlayer(ground(300, 2000) + 5200);
        p.position.set(300, ground(300, 2000) + 5200, -7000);
        x.n = 0;
      },
      step(t, x) {
        setCtrl({});
        s.aircraftMesh.root.visible = false;
        if ((t > 0.7 && x.n === 0) || (t > 1.9 && x.n === 1)) { x.n++; c.launchSam(x.b, 'player'); }
      },
      cam(t, x) {
        const b = x.b.position;
        const at = b.clone().add(V(-46, 0, 58));
        at.y = Math.max(ground(at.x, at.z) + 3.2, b.y - 1);
        aimCam(at, b.clone().add(V(0, mix(12, 40, ease((t - 0.8) / 1.6)), -10)), mix(52, 66, ease((t - 0.8) / 1.6)), 0, t > 0.7 ? 0.004 * Math.exp(-(t - 0.7)) : 0);
      },
    },
    defend: {
      theater: 'alpine', sun: 17, az: 132, clouds: 0.35, jet: 'f16', dur: 4, seed: 5,
      setup(x) { x.b = unit('sam', 'S-400 TRIUMF (SA-21)', 'hostile', 300, -7000); },
      start(x) {
        place(V(0, 4600, 3000), 40, 270, 0, 60);
        c.launchSam(x.b, 'player');
        const m = c.munitions[c.munitions.length - 1];
        m.position.copy(p.position).add(V(-900, -500, -1500));
        m.prevPosition.copy(m.position);
        m.velocity.copy(p.position.clone().sub(m.position).normalize().multiplyScalar(760));
        m.age = 6;
        x.m = m;
      },
      step(t, x) {
        fly(dirOf(40 + t * 62, 8), 1, { deployCountermeasurePressed: t > 0.35 && Math.floor(t / 0.16) !== Math.floor((t - DT) / 0.16) && t < 2.6 });
        if (x.m.alive && t > 0.9) x.m.missed = true;
        p.hp = p.maxHp;
        c.flareCount = 40;
      },
      cam(t) { aimCam(rel(p, mix(-15, 11, ease(t / 4)), mix(5, 8, t / 4), mix(19, 25, t / 4)), rel(p, 0, 0, -6), 60, 0, 0.002); },
    },
    dome: {
      theater: 'canyon', sun: 30, az: 160, clouds: 0.3, dur: 3.5,
      setup(x) { x.b = unit('sam', 'IRON DOME BATTERY', 'friendly', 300, 2000, { missileShield: 'low' }); x.e = unit('sam', 'HQ-9B LONG-RANGE ADS', 'hostile', 300, -9000); },
      start(x) {
        hidePlayer(5000);
        x.n = 0;
        x.b.roundsLeft = 20;
        for (let k = 0; k < 4; k++) {
          c.launchSam(x.e, 'player');
          const m = c.munitions[c.munitions.length - 1];
          m.position.set(300 + (k - 1.5) * 500, x.b.position.y + 1900 + k * 130, -800 - k * 420);
          m.prevPosition.copy(m.position);
          m.velocity.set(0, -60, 420);
          m.age = 5;
          m.motorBurnTime = 30;
        }
        p.position.set(300, x.b.position.y + 1500, 6000);
      },
      step(t, x) { setCtrl({}); s.aircraftMesh.root.visible = false; x.b.pointDefenceCooldown = Math.min(x.b.pointDefenceCooldown, 0.45); },
      cam(t, x) {
        const b = x.b.position;
        const at = b.clone().add(V(-52, 0, 74));
        at.y = Math.max(ground(at.x, at.z) + 3, b.y - 1);
        aimCam(at, b.clone().add(V(-6, mix(14, 62, ease(t / 2.2)), -30)), 62, 0, 0.0015);
      },
    },
    crash: {
      theater: 'alpine', sun: 24, az: 132, clouds: 0.2, dur: 4.6, flash: false,
      setup(x) { x.v = jet('su35'); },
      start(x) {
        hidePlayer(7000);
        x.at = litSpot(-1500, 1500, 4000, 0.45);
        put(x.v, x.at.clone().add(V(-330, 330, 60)), V(1, -0.75, -0.18).normalize(), 40, 235);
        c.damageVector(x.v, 500, p.position, 'AIM-120D', true);
        x.look = x.v.position.clone();
      },
      step() { setCtrl({}); s.aircraftMesh.root.visible = false; },
      cam(t, x) {
        const w = c.wrecks[0]?.mesh.position;
        if (w) x.look.copy(w);
        const at = x.at.clone().add(V(70, 0, 150));
        at.y = Math.max(ground(at.x, at.z) + 9, x.at.y + 26);
        aimCam(at, x.look, 26, 0, w ? 0.0006 : 0.003);
      },
    },
    // ---- air to ground ------------------------------------------------------
    strike: {
      theater: 'canyon', sun: 30, az: 160, clouds: 0.3, jet: 'a10', dur: 4.5, title: 'AIR TO GROUND', sub: 'Guided missiles, bombs and the 30 mm gun',
      setup(x) { x.v = [0, 1, 2].map((k) => unit('tank', 'T-90M PRORYV MBT', 'hostile', 300 + k * 34, 2000 - k * 26)); },
      start(x) {
        const b = x.v[1].position;
        place(b.clone().add(V(-20, 190, 800)), 1.5, 205, -7);
        c.setWeaponForSlot(3, 'AGM-65');
        x.n = 0;
      },
      step(t, x) {
        fly(dirOf(1.5, t < 2.4 ? -7 : 12), 1);
        if (t > 0.15 + x.n * 0.35 && x.n < 3) {
          const v = x.v[x.n++];
          c.setMasterModeSlot(3); c.missileCooldown = 0; c.lockedTargetId = v.id; c.radarLockProgress = 1;
          s.inputs.poll = ((o) => () => { s.inputs.poll = o; return { ...o(), launchMissilePressed: true }; })(s.inputs.poll);
        }
      },
      cam(t, x) {
        const b = x.v[1].position;
        const at = b.clone().add(V(62, 0, -84));
        at.y = Math.max(ground(at.x, at.z) + 5, b.y + 5);
        const k = ease((t - 2.2) / 1.4);
        aimCam(at, b.clone().add(V(-10, mix(9, 46, k), 40)), mix(48, 74, k), 0, 0.0015 + (t > 2 ? 0.004 * Math.exp(-(t - 2)) : 0));
      },
      log: (x) => x.v.map((v) => v.alive),
    },
    // ---- sea ----------------------------------------------------------------
    salvo: {
      theater: 'pacific', sun: 18, az: 112, clouds: 0.4, jet: 'tu22m', dur: 3, title: 'AIR TO SEA', sub: 'Sea-skimming missiles against warships',
      setup(x) { x.v = unit('ship', 'TYPE 052D DESTROYER', 'hostile', 2500, -9000, { shipClass: 'destroyer' }); },
      start(x) { place(V(2500, 620, 5000), 0, 240); x.n = 0; },
      step(t, x) {
        fly(dirOf(0, 0), 0.8);
        if (t > 0.5 + x.n * 0.55 && x.n < 4) { x.n++; c.setMasterModeSlot(3); c.missileCooldown = 0; c.lockedTargetId = x.v.id; c.radarLockProgress = 1; fly(dirOf(0, 0), 0.8, { launchMissilePressed: true }); }
      },
      cam(t) { aimCam(rel(p, mix(40, 36, t / 3), mix(-9, -11, t / 3), mix(34, 6, ease(t / 3))), rel(p, 0, -3, mix(-4, 14, ease(t / 3))), 54, -3); },
    },
    skim: {
      theater: 'pacific', sun: 18, az: 112, clouds: 0.4, jet: 'f15', dur: 5, flash: false, seed: 9,
      setup(x) { x.v = unit('ship', 'TYPE 052D DESTROYER', 'hostile', 2500, -4000, { shipClass: 'destroyer' }); x.w = unit('ship', 'FRIGATE', 'hostile', 3300, -4700, { shipClass: 'frigate' }); },
      start(x) {
        const water = s.world.currentTheater.waterLevelM;
        put(x.v, V(2500, water, -4000), dirOf(70), 0, 8);
        x.v.speedMps = 8;
        x.v.pointDefenceCooldown = 99; x.w.pointDefenceCooldown = 99;
        x.v.hp = 200;
        place(V(2500, water + 700, -400), 0, 250);
        c.setWeaponForSlot(3, 'AGM-158C');
        c.setMasterModeSlot(3); c.missileCooldown = 0; c.lockedTargetId = x.v.id; c.radarLockProgress = 1;
        fly(dirOf(0, 0), 0.8, { launchMissilePressed: true });
        x.first = true;
      },
      step(t, x) {
        if (x.first) {
          const m = mine();
          if (m) {
            const water = s.world.currentTheater.waterLevelM;
            m.position.set(2480, water + 16, -4000 + 930);
            m.prevPosition.copy(m.position);
            m.velocity.set(0, 0, -285);
            m.age = 12;
            x.m = m;
            x.first = false;
          }
        }
        fly(dirOf(0, 0), 0.8);
        x.v.pointDefenceCooldown = 99;
      },
      cam(t, x) {
        const m = x.m;
        if (m && m.alive) {
          const near = ease((560 - m.position.distanceTo(x.v.position)) / 300);
          const chase = m.position.clone().add(V(4.5, 2.6, 13));
          x.pos = chase;
          x.hit = t;
          aimCam(chase, m.position.clone().add(V(0, 1.5, -60)), mix(52, 58, near), 0, 0.0025);
        } else if (m) {
          const at = x.v.position.clone().add(V(70 + (t - x.hit) * 8, 17, 165));
          aimCam(at, x.v.position.clone().add(V(0, 22, 0)), 52, 0, 0.006 * Math.exp(-(t - x.hit) * 1.6));
        } else aimCam(V(2484, s.world.currentTheater.waterLevelM + 18, -3057), V(2480, s.world.currentTheater.waterLevelM + 16, -3200), 52);
      },
      log: (x) => [x.m && x.m.alive, Math.round(x.m ? x.m.position.distanceTo(x.v.position) : 0), Math.round(x.v.hp)],
    },
    navy: {
      theater: 'pacific', sun: 18, az: 112, clouds: 0.4, jet: 'j10c', dur: 4, title: 'SEA TO AIR', sub: 'Warship missiles and close-in guns',
      setup(x) { x.v = unit('ship', 'ADMIRAL GORSHKOV FRIGATE', 'hostile', 2500, -4000, { shipClass: 'destroyer' }); x.w = unit('ship', 'FRIGATE', 'hostile', 2150, -4700, { shipClass: 'frigate' }); },
      start(x) {
        const water = s.world.currentTheater.waterLevelM;
        put(x.v, V(2500, water, -4000), dirOf(75), 0, 8);
        put(x.w, V(2150, water, -4600), dirOf(75), 0, 8);
        place(V(3900, water + 420, -5200), 285, 260);
        x.n = 0;
      },
      step(t, x) {
        fly(dirOf(285 - t * 14, 3), 1);
        p.hp = p.maxHp;
        x.v.fireCooldown = 99;
        if (t > 0.4 + x.n * 0.8 && x.n < 4) { x.n++; c.launchSam(x.n % 2 ? x.v : x.w, 'player'); }
      },
      log: (x) => [x.n, c.munitions.filter((m) => m.kind === 'SAM').map((m) => m.position.y | 0), c.effects.count],
      cam(t, x) {
        const at = x.v.position.clone().add(V(128 - t * 5, 11, 92));
        aimCam(at, x.v.position.clone().add(V(0, mix(20, 44, ease(t / 3)), 0)), 60, 0, 0.002);
      },
    },
    // ---- damage -------------------------------------------------------------
    hit: {
      theater: 'alpine', sun: 17, az: 132, clouds: 0.35, jet: 'f16', view: 'chase', dur: 4, hud: true, seed: 5,
      setup(x) { x.b = jet('su57', 'hostile', 'SU-57 FELON'); },
      start(x) {
        place(V(0, 4600, 3000), 20, 265);
        put(x.b, V(-900, 4900, 6000), dirOf(10), 0, 250);
        c.launchHostileMissile(x.b, 'player', 3000);
        const m = c.munitions[c.munitions.length - 1];
        m.position.copy(p.position).addScaledVector(dirOf(20), -760).add(V(-160, 60, 0));
        m.prevPosition.copy(m.position);
        m.velocity.copy(dirOf(26).multiplyScalar(900));
        m.age = 4;
      },
      step(t, x) {
        fly(dirOf(20 + Math.sin(t * 1.4) * 3, 1), 0.9);
        if (p.hp < p.maxHp && !x.done) {
          x.done = true;
          Object.assign(p.damage, { engine: 0.42, leftWing: 0.5, controls: 0.7, leakKgS: 8, fireSec: 14 });
          p.hp = p.maxHp * 0.46;
        }
      },
    },
    lost: {
      theater: 'alpine', sun: 17, az: 132, clouds: 0.3, jet: 'su27', dur: 4, flash: false,
      start(x) {
        x.at = litSpot(1500, 0, 4500, 0.4);
        place(x.at.clone().add(V(-420, 330, -60)), 82, 215, -30, 40);
        p.hp = 0;
        x.look = p.position.clone();
        c.playerDown = true;
      },
      cam(t, x) {
        x.look.copy(p.position);
        const at = x.at.clone().add(V(95, 0, 160));
        at.y = Math.max(ground(at.x, at.z) + 9, x.at.y + 28);
        aimCam(at, x.look, 46, 0, p.crashed ? 0.004 : 0);
      },
    },
    levels: {
      theater: 'alpine', sun: 20, az: 132, clouds: 0.4, jet: 'mirage2000', dur: 6, flash: false,
      setup(x) { x.w = []; },
      start(x) {
        place(V(0, 5000, 3000), 20, 245);
        x.slots = [V(-24, -2, -20), V(26, 1, -24)];
      },
      step(t, x) {
        fly(dirOf(20, 0), 0.85);
        x.w.forEach((v, k) => put(v, rel(p, x.slots[k].x, x.slots[k].y + Math.sin(t * 1.3 + k * 2) * 0.5, x.slots[k].z), dirOf(20), Math.sin(t + k) * 2, 245));
      },
      cam(t) { aimCam(rel(p, mix(20, 24, t / 6), mix(2, 5, t / 6), mix(12, -6, t / 6)), rel(p, mix(2, 0, t / 6), 0.5, mix(-7, -8, t / 6)), 50, 0); },
      over(t) {
        const k0 = ease(t / 0.4);
        const dark = g.createLinearGradient(0, 0, W * 0.75, 0);
        dark.addColorStop(0, `rgba(0,0,0,${0.62 * k0})`);
        dark.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = dark;
        g.fillRect(0, 132, W, H - 264);
        const rows = [
          ['AMATEUR', 'Forgiving. Learn to fly and fight.', '#7fe0a0'],
          ['REAL', 'Every hit matters. Two spare jets.', '#ffc46b'],
          ['BATTLESPACE', 'Full air defence network. One life.', '#ff6b5c'],
        ];
        rows.forEach(([name, sub, color], k) => {
          const a = ease((t - 0.3 - k) / 0.22);
          g.save();
          g.globalAlpha = a;
          g.shadowColor = 'rgba(0,0,0,0.7)';
          g.shadowBlur = 20;
          const y = 380 + k * 165;
          spaced(name, 150 - (1 - a) * 60, y, 92, 700, 14, 'left', color);
          spaced(sub, 153 - (1 - a) * 60, y + 42, 30, 500, 1.5, 'left', 'rgba(255,255,255,0.9)');
          g.restore();
        });
      },
    },
    finale: {
      theater: 'pacific', sun: 12, az: 196, clouds: 0.4, jet: 'f22', dur: 8, flash: false, fadeOut: 1.6,
      setup(x) { x.w = ['f35', 'su57', 'rafale', 'j10c'].map((k) => jet(k, 'friendly')); },
      start(x) {
        place(V(0, 1700, 4000), 62, 235);
        x.slots = [V(-19, -1, -15), V(19, -1, -15), V(-38, -2, -31), V(38, -2, -31)];
      },
      step(t, x) {
        fly(dirOf(62, 0.5), 0.85);
        x.w.forEach((v, k) => put(v, rel(p, x.slots[k].x, x.slots[k].y + Math.sin(t * 1.1 + k * 2) * 0.4, x.slots[k].z), dirOf(62), Math.sin(t * 0.8 + k) * 1.5, 235));
      },
      cam(t) { aimCam(rel(p, mix(14, -6, t / 8), mix(9, 16, t / 8), mix(-62, -92, t / 8)), rel(p, 0, 12, 60), 48, 0); },
      over(t) {
        const a = ease((t - 1.6) / 0.8);
        g.save();
        g.globalAlpha = a;
        g.shadowColor = 'rgba(0,0,0,0.65)';
        g.shadowBlur = 40;
        spaced('PARVAAZ', W / 2, 440, 190, 700, mix(64, 48, ease((t - 1.6) / 6)), 'center');
        g.globalAlpha = ease((t - 2.6) / 0.8);
        spaced('26 AIRCRAFT   ·   3 LEVELS   ·   ONE BATTLESPACE', W / 2, 505, 32, 600, 8, 'center');
        g.restore();
      },
    },
  });

  // --- one second for each jet -------------------------------------------------
  const parade = [
    ['f35', 'F-35 LIGHTNING II', 'alpine', 24, 132, 20], ['su57', 'SU-57 FELON', 'alpine', 24, 132, 200], ['rafale', 'RAFALE F4', 'alpine', 24, 132, 60], ['j10c', 'J-10C', 'alpine', 24, 132, 340],
    ['gripen', 'GRIPEN', 'alpine', 24, 132, 100], ['mig31', 'MIG-31', 'alpine', 24, 132, 20], ['eurofighter', 'TYPHOON', 'alpine', 24, 132, 200], ['su35', 'SU-35S', 'alpine', 24, 132, 60],
  ];
  parade.forEach(([id, name, theater, sun, az, hdg], k) => {
    const big = id === 'b2' ? 2 : id === 'mig31' ? 1.25 : 1;
    window.addShots({
      [`jet${k + 1}`]: {
        theater, sun, az, clouds: 0.4, jet: id, dur: 1.5, warm: 34,
        start() { place(V(0, 5100, 4000), hdg, 250, 0, k % 2 ? 24 : -24); },
        step(t) { fly(dirOf(hdg + (k % 2 ? 4 : -4) * t, 0), 0.95); },
        cam(t) {
          // Always from the sunny side.
          const sunSide = Math.sin(((az - hdg) * Math.PI) / 180) >= 0 ? 1 : -1;
          const u = t / 1.5;
          const views = [
            [rel(p, sunSide * mix(17, 13, u), 3.5, mix(17, 11, u)), 1],
            [rel(p, sunSide * mix(13, 17, u), mix(7, 5, u), mix(-15, -9, u)), 0],
            [rel(p, sunSide * mix(19, 17, u), mix(-1.5, 2, u), mix(-6, 7, u)), 0],
          ];
          const [at, f] = views[k % 3];
          at.sub(p.position).multiplyScalar(big).add(p.position);
          aimCam(at, rel(p, 0, -0.6, f), 44, (k % 2 ? 1 : -1) * 5);
        },
        over(t) {
          g.save();
          g.globalAlpha = ease(t / 0.15);
          g.shadowColor = 'rgba(0,0,0,0.75)';
          g.shadowBlur = 18;
          spaced(name, W - 120, 890, 60, 700, 6, 'right');
          g.restore();
        },
      },
    });
  });
})();
