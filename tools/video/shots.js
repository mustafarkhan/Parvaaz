/* Runs inside the game page. Takes over the clock, the controls and the camera. */
(() => {
  const s = window.__sim;
  const c = s.combat;
  const p = s.flight.state;
  const Vec = p.position.constructor;
  const Quat = p.quaternion.constructor;
  const V = (x = 0, y = 0, z = 0) => new Vec(x, y, z);
  const UP = V(0, 1, 0);
  const W = 1920;
  const H = 1080;
  const FPS = 60;
  const DT = 1 / FPS;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const ease = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
  const mix = (a, b, k) => a + (b - a) * k;

  // --- clock ---------------------------------------------------------------
  const raf = window.requestAnimationFrame.bind(window);
  const realNow = performance.now.bind(performance);
  let pending = null;
  let frozen = false;
  let clock = 0;
  window.requestAnimationFrame = (fn) => {
    if (!frozen) return raf(fn);
    pending = fn;
    return 0;
  };
  performance.now = () => (frozen ? clock : realNow());
  const freeze = async () => {
    if (frozen) return;
    clock = realNow();
    frozen = true;
    while (!pending) await sleep(5);
  };
  const frame = (dt) => {
    clock += dt * 1000;
    const fn = pending;
    pending = null;
    fn(clock);
  };

  // --- pilot ---------------------------------------------------------------
  const idle = {
    pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, throttleDirect: 0.8, airbrake: false, fireGun: false, launchMissilePressed: false,
    deployCountermeasurePressed: false, cycleTargetPressed: false, mouseAimWorldDir: null, mouseActive: false, freeLookYaw: 0, freeLookPitch: 0,
  };
  let ctrl = { ...idle };
  s.inputs.poll = () => ctrl;
  const dirOf = (hdg, pitch = 0) => {
    const h = (hdg * Math.PI) / 180;
    const e = (pitch * Math.PI) / 180;
    return V(Math.sin(h) * Math.cos(e), Math.sin(e), -Math.cos(h) * Math.cos(e));
  };
  const look = (dir, bank = 0) => {
    const cam = s.cameraRig.camera;
    const m = cam.matrix.clone().lookAt(V(), dir, UP);
    const q = new Quat().setFromRotationMatrix(m);
    return q.multiply(new Quat().setFromAxisAngle(V(0, 0, 1), (-bank * Math.PI) / 180));
  };
  const place = (pos, hdg, speed, pitch = 0, bank = 0) => {
    s.flight.resetSortie(pos, hdg, speed);
    const d = dirOf(hdg, pitch);
    p.quaternion.copy(look(d, bank));
    p.velocity.copy(d).multiplyScalar(speed);
    s.aircraftMesh.clearTrails();
  };
  const fly = (dir, throttle = 0.8, extra = {}) => { ctrl = { ...idle, mouseActive: true, mouseAimWorldDir: dir, throttleDirect: throttle, ...extra }; };
  const put = (v, pos, dir, bank = 0, speed = v.speedMps) => {
    v.position.copy(pos);
    v.quaternion.copy(look(dir, bank));
    v.velocity.copy(dir).multiplyScalar(speed);
    if (v.mesh) { v.mesh.position.copy(pos); v.mesh.quaternion.copy(v.quaternion); }
  };
  const ground = (x, z) => Math.max(s.world.currentTheater.waterLevelM, s.world.sampleHeight(x, z));

  // --- camera --------------------------------------------------------------
  let shotCam = null;
  let shotT = 0;
  const cam = s.cameraRig.camera;
  const update = s.cameraRig.update.bind(s.cameraRig);
  s.cameraRig.update = (...a) => { if (shotCam) shotCam(shotT); else update(...a); };
  s.cameraRig.watchLoss = () => { if (shotCam) shotCam(shotT); };
  const aimCam = (pos, at, fov, roll = 0, shake = 0) => {
    const t = shotT;
    const wob = V(Math.sin(t * 7.1) + Math.sin(t * 13.7), Math.cos(t * 8.3) + Math.sin(t * 17.1), 0).multiplyScalar(0.0011 + shake);
    cam.position.copy(pos);
    cam.quaternion.copy(look(at.clone().sub(pos).normalize(), roll));
    cam.quaternion.multiply(new Quat(wob.x, wob.y, 0, 1).normalize());
    cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  };
  /** A point fixed to a body: right, up, forward. */
  const rel = (body, r, u, f) => V(r, u, -f).applyQuaternion(body.quaternion).add(body.position);

  // --- picture -------------------------------------------------------------
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d');
  const FONT = '"Saira Semi Condensed", "Avenir Next Condensed", sans-serif';
  // Several moments of each frame are blended here, as a real camera shutter would.
  const acc = document.createElement('canvas');
  acc.width = W;
  acc.height = H;
  const ag = acc.getContext('2d');
  const grain = document.createElement('canvas');
  grain.width = grain.height = 512;
  {
    const q = grain.getContext('2d');
    const px = q.createImageData(512, 512);
    for (let i = 0; i < px.data.length; i += 4) { px.data[i] = px.data[i + 1] = px.data[i + 2] = Math.random() * 255; px.data[i + 3] = 255; }
    q.putImageData(px, 0, 0);
  }
  const GRADES = {
    moon: ['brightness(1.45) contrast(1.05) saturate(0.95)', 'rgba(10,60,110,0.25)', 'rgba(30,90,120,0.15)'],
    gloom: ['brightness(1.7) contrast(1.05) saturate(0.85)', 'rgba(20,60,90,0.25)', 'rgba(30,60,80,0.2)'],
    warm: ['contrast(1.1) saturate(1.12)', 'rgba(20,60,110,0.30)', 'rgba(255,120,40,0.26)'],
    cold: ['contrast(1.14) saturate(0.9)', 'rgba(10,60,110,0.42)', 'rgba(30,90,120,0.22)'],
    sea: ['contrast(1.12) saturate(1.06)', 'rgba(255,150,70,0.16)', 'rgba(0,90,100,0.42)'],
    hot: ['contrast(1.16) saturate(1.18)', 'rgba(150,40,20,0.22)', 'rgba(255,90,20,0.30)'],
  };
  const spaced = (text, x, y, size, weight, gap, align = 'left', color = '#fff') => {
    g.font = `${weight} ${size}px ${FONT}`;
    g.letterSpacing = `${gap}px`;
    g.fillStyle = color;
    g.textAlign = 'left';
    const w = g.measureText(text).width - gap;
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    g.fillText(text, x0, y);
    g.letterSpacing = '0px';
    return w;
  };
  const caption = (title, sub, t, dur) => {
    const a = ease(t / 0.35) * ease((dur - t) / 0.35);
    g.save();
    g.globalAlpha = a;
    g.shadowColor = 'rgba(0,0,0,0.75)';
    g.shadowBlur = 18;
    const x = 120 - 24 * (1 - ease(t / 0.5));
    g.fillStyle = '#ff9d3c';
    g.fillRect(x, 812, 5, 86);
    spaced(title, x + 26, 860, 58, 700, 6);
    spaced(sub, x + 28, 896, 27, 500, 1.5, 'left', 'rgba(255,255,255,0.88)');
    g.restore();
  };
  const compose = (shot, t) => {
    g.globalAlpha = 1;
    const grade = GRADES[shot.grade];
    // Each cut lands with a short push in and a shudder.
    const kick = shot.punch === undefined ? 0 : shot.punch * Math.exp(-t * 9);
    const zoom = 1 + kick * 0.09;
    const src = acc;
    g.save();
    if (grade) g.filter = grade[0];
    g.translate(W / 2 + Math.sin(t * 90) * kick * 14, H / 2 + Math.cos(t * 77) * kick * 10);
    g.scale(zoom, zoom);
    g.drawImage(src, -W / 2, -H / 2, W, H);
    g.restore();
    if (grade) {
      const l = g.createLinearGradient(0, 0, 0, H);
      l.addColorStop(0, grade[1]);
      l.addColorStop(1, grade[2]);
      g.globalCompositeOperation = 'soft-light';
      g.fillStyle = l;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 0.055;
      g.globalCompositeOperation = 'overlay';
      const n = Math.floor(t * 24);
      g.translate(-((n * 197) % 512), -((n * 331) % 512));
      g.fillStyle = g.createPattern(grain, 'repeat');
      g.fillRect(0, 0, W + 512, H + 512);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      if (shot.glitch && t < 0.085) {
        for (let k = 0; k < 9; k++) {
          const y = ((k * 7919 + n * 104729) % 97) / 97 * H;
          g.drawImage(out, 0, y, W, 34, ((k * 53) % 11 - 5) * 26, y, W, 34);
        }
      }
    }
    if (shot.hud) g.drawImage(document.getElementById('hud-canvas'), 0, 0, W, H);
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.42)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
    if (!shot.hud || shot.bars) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, 132);
      g.fillRect(0, H - 132, W, 132);
    }
    if (shot.title) caption(shot.title, shot.sub, t, shot.dur);
    shot.over?.(t);
    const black = Math.max(shot.fadeIn ? 1 - ease(t / shot.fadeIn) : 0, shot.fadeOut ? 1 - ease((shot.dur - t) / shot.fadeOut) : 0);
    if (black > 0) { g.fillStyle = `rgba(0,0,0,${black})`; g.fillRect(0, 0, W, H); }
    const white = shot.flash === false ? 0 : Math.max(0, 0.32 - t * 2.4);
    if (white > 0 && !shot.fadeIn) { g.fillStyle = `rgba(255,255,255,${white})`; g.fillRect(0, 0, W, H); }
  };

  // --- stage ---------------------------------------------------------------
  const clear = () => {
    c.activeScenario = { ...c.activeScenario, id: 'free_mach_run', respawnWaves: false, title: '' };
    c.clearAllEntities();
    s.strikeCam.stop();
    c.fires = [];
    c.playerDown = false;
    c.missionLost = false;
    c.lockedTargetId = null;
    c.radarLockProgress = 0;
    c.ewMode = 'STBY';
    c.hostileCounterspaceTimer = 999;
    c.commsFeed.length = 0;
    c.war.reset();
    c.war.ground = s.world.sampleHeight;
    c.war.water = s.world.currentTheater.waterLevelM;
    c.rearmPlayer();
    s.sortieSeq++;
  };
  const jet = (glb, faction = 'hostile', label = glb) => {
    const v = c.spawnVector({ callsign: 'X', typeLabel: label, faction, kind: 'fighter', aircraftGlbKey: glb, position: V(0, 5000, 0), headingDeg: 0, speedMps: 250 });
    v.fireCooldown = 999;
    v.flaresLeft = 0;
    return v;
  };
  const unit = (kind, label, faction, x, z, extra = {}) => {
    const v = c.spawnVector({ callsign: 'U', typeLabel: label, faction, kind, position: V(x, kind === 'ship' ? s.world.currentTheater.waterLevelM : ground(x, z) + 4, z), headingDeg: 0, speedMps: 0, ...extra });
    v.fireCooldown = 999;
    v.strikeTimer = 999;
    return v;
  };
  const mine = () => c.munitions.filter((m) => m.ownerId === 'player' && m.kind !== 'FLARE' && m.kind !== 'BULLET').pop();
  const hidePlayer = (y = 9000) => { place(V(0, y, 40000), 0, 250); s.aircraftMesh.root.visible = false; };

  // The detailed terrain normally follows the player's jet. In the film it follows the camera.
  const worldUpdate = s.world.update.bind(s.world);
  s.world.update = (eye, jetPos, time) => worldUpdate(eye, shotCam ? eye : jetPos, time);

  /** A gently sloping spot in direct sunlight near the given point. */
  const litSpot = (cx, cz, radius, maxSlope = 0.35) => {
    const sun = s.world.sunDirection;
    const h = s.world.sampleHeight;
    let best = null;
    let score = -Infinity;
    for (let k = 0; k < 900; k++) {
      const r = radius * Math.sqrt(k / 900);
      const x = cx + Math.cos(k * 2.39996) * r;
      const z = cz + Math.sin(k * 2.39996) * r;
      const y = h(x, z);
      if (y < s.world.currentTheater.waterLevelM + 12) continue;
      const gx = (h(x + 40, z) - h(x - 40, z)) / 80;
      const gz = (h(x, z + 40) - h(x, z - 40)) / 80;
      const slope = Math.hypot(gx, gz);
      if (slope > maxSlope) continue;
      let shade = false;
      for (let d = 60; d < 9000 && !shade; d *= 1.18) shade = y + 6 + sun.y * d < h(x + sun.x * d, z + sun.z * d);
      if (shade) continue;
      const light = V(-gx, 1, -gz).normalize().dot(sun);
      const v = light * 2 - slope - r / radius * 0.4;
      if (v > score) { score = v; best = V(x, y, z); }
    }
    return best ?? V(cx, h(cx, cz), cz);
  };

  window.film = { litSpot, s, c, p, V, UP, clamp, ease, mix, dirOf, look, place, fly, put, ground, aimCam, rel, spaced, g, W, H, DT, dt: DT, sim: 0, FONT, clear, jet, unit, mine, hidePlayer, cam, setCtrl: (o) => (ctrl = { ...idle, ...o }) };
  const shots = {};
  window.filmShots = shots;
  window.addShots = (o) => Object.assign(shots, o);

  /** Everything that a shot is made of, as text, to tell whether it changed since it was filmed. */
  const scriptOf = (shot) => {
    const text = JSON.stringify(shot, (_, v) => (typeof v === 'function' ? v.toString() : v));
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
    return h.toString(36);
  };
  window.filmList = () => Object.fromEntries(Object.entries(shots).map(([name, shot]) => [name, { script: scriptOf(shot), place: `${shot.theater} ${shot.side ?? 'nato'}` }]));

  let stage = '';
  const setStage = async ({ theater, sun, az: azimuth, clouds, side = 'nato', enemy = 'russia', time = 'day', weather = 'fair', season = 'summer' }) => {
    // Choosing sides also picks the ships and jets of the home base, so the landscape is set up again.
    if (stage !== theater + side) {
      frozen = false;
      s.lastFrameMs = realNow();
      if (pending) { const f = pending; pending = null; raf(f); }
      s.chooseSides(side, enemy);
      s.loadTheaterAndSortie(theater, 'free_mach_run');
      for (let i = 0; i < 400 && !s.ready; i++) await sleep(100);
      await sleep(400);
      stage = theater + side;
    }
    s.chooseSides(side, enemy);
    s.world.currentTheater.sunAzimuthDeg = azimuth ?? s.world.currentTheater.sunAzimuthDeg;
    s.setConditions(time, weather, season);
    if (sun !== undefined) s.world.setSky(sun, clouds);
  };

  const draw = s.composer.render.bind(s.composer);
  window.filmShot = async (name, mode, stills = []) => {
    const shot = shots[name];
    if (!shot) throw new Error(`no shot ${name}`);
    let seed = shot.seed ?? 7;
    Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    await setStage(shot);
    s.nightVision = Boolean(shot.nightVision);
    c.showFullBattlespaceMap = Boolean(shot.map);
    s.composer.render = draw;
    // A draft shows timing and camera work in a fraction of the time.
    const draft = mode === 'draft';
    s.applyGraphicsQuality(draft ? 'balanced' : 'ultra');
    if (draft) s.picture.go(3);
    s.lowerResolutionIfSlow = () => {};
    s.combat.setDifficulty(shot.level ?? 'real');
    s.flight.rules = { ...c.difficulty, groundAvoidance: 'none', overstress: false };
    if (shot.jet) s.selectPlayableAircraft(shot.jet);
    clear();
    ctrl = { ...idle };
    shotCam = null;
    s.cameraRig.setMode(shot.view ?? 'chase');
    const ctx = {};
    shot.setup?.(ctx);
    // Let models and textures arrive while the world runs normally.
    for (let i = 0; i < (shot.warm ?? 26); i++) { if (frozen) frame(DT); p.hp = p.maxHp; p.position.y = Math.max(p.position.y, 4000); await sleep(i < 8 ? 60 : 16); }
    await s.modelsArrived();
    await freeze();
    seed = shot.seed ?? 7;
    shotT = 0;
    shotCam = shot.cam ? (t) => shot.cam(t, ctx) : null;
    c.munitions.forEach((m) => m.mesh && c.group.remove(m.mesh));
    c.munitions.length = 0;
    c.effects.clear();
    s.flight.ground.reset();
    s.baseOps.reset(true);
    p.gearDown = false;
    p.onGround = false;
    s.aircraftMesh.root.visible = true;
    window.film.sim = 0;
    window.film.dt = DT;
    shot.start?.(ctx);
    for (let i = 0; i < 40; i++) {
      frame(0.00001);
      if (i % 10 === 0) await sleep(20);
    }
    const n = Math.round(shot.dur * FPS);
    let encoder = null;
    const chunks = [];
    let meta = null;
    if (mode === 'shoot' || draft) {
      encoder = new VideoEncoder({
        output: (ch, m) => {
          const d = new Uint8Array(ch.byteLength);
          ch.copyTo(d);
          chunks.push({ d, key: ch.type === 'key', ts: ch.timestamp });
          if (m?.decoderConfig?.description && !meta) meta = { ...m.decoderConfig, description: Array.from(new Uint8Array(m.decoderConfig.description)) };
        },
        error: (e) => console.error(e),
      });
      encoder.configure({ codec: 'avc1.640033', width: W, height: H, bitrate: 13_000_000, framerate: FPS, latencyMode: 'quality', avc: { format: 'avc' } });
    }
    const cells = 8;
    const sheet = document.createElement('canvas');
    sheet.width = 480 * 4;
    sheet.height = 270 * 2;
    const sg = sheet.getContext('2d');
    let cell = 0;
    const log = [];
    for (let i = 0; i < n; i++) {
      shotT = i * DT;
      const rate = typeof shot.slow === 'function' ? shot.slow(shotT) : shot.slow ?? 1;
      const wanted = draft ? i % 2 === 0 : encoder || i % 3 === 0;
      // The shutter is open for the second half of the frame. A check only draws every third frame, once.
      const parts = shot.blur && encoder && !draft ? [0.5, 0.125, 0.125, 0.125, 0.125] : [1];
      let drawn = 0;
      for (const [k, part] of parts.entries()) {
        const step = DT * rate * part;
        shotT = i * DT + parts.slice(0, k).reduce((a, x) => a + x, 0) * DT;
        window.film.dt = step;
        window.film.sim += step;
        shot.step?.(shotT, ctx);
        const show = wanted && (parts.length === 1 || k > 0);
        s.composer.render = show ? draw : () => {};
        frame(step);
        if (!show) continue;
        ag.globalAlpha = 1 / ++drawn;
        ag.drawImage(document.getElementById('sim-canvas'), 0, 0, W, H);
      }
      shotT = i * DT;
      if (encoder || i % 3 === 0) compose(shot, shotT);
      for (const st of stills) if (i === Math.round((st * FPS) / 3) * 3) await saveFile(`${name}-${st}.jpg`, out.toDataURL('image/jpeg', 0.9).split(',')[1], false);
      if (shot.log && i % 30 === 0) log.push(shot.log(ctx));
      if (i >= ((cell + 0.5) * n) / cells && cell < cells) {
        sg.drawImage(out, (cell % 4) * 480, Math.floor(cell / 4) * 270, 480, 270);
        cell++;
      }
      if (encoder) {
        const vf = new VideoFrame(out, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
        encoder.encode(vf, { keyFrame: i % 120 === 0 });
        vf.close();
        while (encoder.encodeQueueSize > 6) await sleep(2);
      } else if (i % 20 === 0) await sleep(0);
    }
    const b64 = (u8) => { let t = ''; for (let i = 0; i < u8.length; i += 32768) t += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(t); };
    await saveFile(`${name}.jpg`, sheet.toDataURL('image/jpeg', 0.86).split(',')[1], false);
    if (encoder) {
      await encoder.flush();
      encoder.close();
      const total = chunks.reduce((a, k) => a + k.d.length, 0);
      const all = new Uint8Array(total);
      let o = 0;
      const index = chunks.map((k) => { all.set(k.d, o); o += k.d.length; return [k.d.length, k.key ? 1 : 0]; });
      for (let i = 0; i < total; i += 3 * 1048576) await saveFile(`${name}.h264`, b64(all.subarray(i, Math.min(total, i + 3 * 1048576))), i > 0);
      await saveFile(`${name}.json`, btoa(JSON.stringify({ meta, index, frames: n, script: draft ? 'draft' : scriptOf(shot) })), false);
      return { frames: n, mb: +(total / 1e6).toFixed(1), log };
    }
    return { frames: n, log };
  };
})();
