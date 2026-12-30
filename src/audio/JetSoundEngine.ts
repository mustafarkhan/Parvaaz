import * as THREE from 'three';
import { CameraMode, FlightState, WeaponType } from '../types/sim';

export class JetSoundEngine {
  public muted = false;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous F119 Engine & Aero Nodes
  private turbineOsc1: OscillatorNode | null = null;
  private turbineOsc2: OscillatorNode | null = null;
  private turbineFilter: BiquadFilterNode | null = null;
  private turbineGain: GainNode | null = null;

  private subRumbleFilter: BiquadFilterNode | null = null;
  private subRumbleGain: GainNode | null = null;

  private roarFilter: BiquadFilterNode | null = null;
  private roarGain: GainNode | null = null;

  private abFilter: BiquadFilterNode | null = null;
  private abGain: GainNode | null = null;

  private aeroWindFilter: BiquadFilterNode | null = null;
  private aeroWindGain: GainNode | null = null;

  // Vulcan 20mm Rotary Cannon Continuous Loop while firing
  private gunOsc: OscillatorNode | null = null;
  private gunNoiseGain: GainNode | null = null;
  private gunToneGain: GainNode | null = null;
  private wasFiringGun = false;

  // AIM-9X Seeker Growl / Lock Tone
  private seekerOsc: OscillatorNode | null = null;
  private seekerModOsc: OscillatorNode | null = null;
  private seekerModGain: GainNode | null = null;
  private seekerGain: GainNode | null = null;

  private prevAbActive = false;
  private warningTimer = 0;

  /** Builds the engine sounds ahead of time. Browsers keep them silent until the player presses something. */
  public prepare(): void {
    if (!this.ctx) this.build();
  }

  public ensureStarted(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    this.build();
  }

  private build(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;

    // Subtle master compressor to keep afterburner + cannon punchy without clipping
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 12;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;

    this.masterGain.connect(comp);
    comp.connect(ctx.destination);

    // Build 3-second seamless pink-ish broadband noise buffer
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 3;
    const buf = ctx.createBuffer(1, length, sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 0.22;
    }
    this.noiseBuffer = buf;

    const createLoopNoise = (): AudioBufferSourceNode => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.start();
      return src;
    };

    // 1. Twin F119 Compressor Core Whine
    this.turbineOsc1 = ctx.createOscillator();
    this.turbineOsc2 = ctx.createOscillator();
    this.turbineOsc1.type = 'sawtooth';
    this.turbineOsc2.type = 'triangle';
    this.turbineFilter = ctx.createBiquadFilter();
    this.turbineFilter.type = 'bandpass';
    this.turbineFilter.Q.value = 7.5;
    this.turbineGain = ctx.createGain();
    this.turbineGain.gain.value = 0.03;

    this.turbineOsc1.connect(this.turbineFilter);
    this.turbineOsc2.connect(this.turbineFilter);
    this.turbineFilter.connect(this.turbineGain);
    this.turbineGain.connect(this.masterGain);
    this.turbineOsc1.start();
    this.turbineOsc2.start();

    // 2. Sub-Bass Combustion Rumble
    const subNoise = createLoopNoise();
    this.subRumbleFilter = ctx.createBiquadFilter();
    this.subRumbleFilter.type = 'lowpass';
    this.subRumbleFilter.frequency.value = 95;
    this.subRumbleGain = ctx.createGain();
    this.subRumbleGain.gain.value = 0.15;
    subNoise.connect(this.subRumbleFilter);
    this.subRumbleFilter.connect(this.subRumbleGain);
    this.subRumbleGain.connect(this.masterGain);

    // 3. Jet Shear Exhaust Roar
    const roarNoise = createLoopNoise();
    this.roarFilter = ctx.createBiquadFilter();
    this.roarFilter.type = 'bandpass';
    this.roarFilter.frequency.value = 320;
    this.roarFilter.Q.value = 0.75;
    this.roarGain = ctx.createGain();
    this.roarGain.gain.value = 0.12;
    roarNoise.connect(this.roarFilter);
    this.roarFilter.connect(this.roarGain);
    this.roarGain.connect(this.masterGain);

    // 4. Afterburner Supersonic Tear / Crackle
    const abNoise = createLoopNoise();
    this.abFilter = ctx.createBiquadFilter();
    this.abFilter.type = 'highpass';
    this.abFilter.frequency.value = 720;

    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 128) - 1;
      curve[i] = Math.tanh(x * 3.4);
    }
    shaper.curve = curve;

    this.abGain = ctx.createGain();
    this.abGain.gain.value = 0;
    abNoise.connect(this.abFilter);
    this.abFilter.connect(shaper);
    shaper.connect(this.abGain);
    this.abGain.connect(this.masterGain);

    // 5. Airframe Dynamic Pressure Wind & High-AoA Vortex Buffet
    const windNoise = createLoopNoise();
    this.aeroWindFilter = ctx.createBiquadFilter();
    this.aeroWindFilter.type = 'bandpass';
    this.aeroWindFilter.frequency.value = 480;
    this.aeroWindFilter.Q.value = 1.4;
    this.aeroWindGain = ctx.createGain();
    this.aeroWindGain.gain.value = 0.04;
    windNoise.connect(this.aeroWindFilter);
    this.aeroWindFilter.connect(this.aeroWindGain);
    this.aeroWindGain.connect(this.masterGain);

    // 6. M61A2 20mm Vulcan 6,000 RPM (100 Hz impulse saw + blast noise)
    this.gunOsc = ctx.createOscillator();
    this.gunOsc.type = 'sawtooth';
    this.gunOsc.frequency.value = 102; // 6,120 RPM!
    this.gunToneGain = ctx.createGain();
    this.gunToneGain.gain.value = 0;
    this.gunOsc.connect(this.gunToneGain);
    this.gunToneGain.connect(this.masterGain);
    this.gunOsc.start();

    const gunNoise = createLoopNoise();
    const gunBand = ctx.createBiquadFilter();
    gunBand.type = 'bandpass';
    gunBand.frequency.value = 1150;
    gunBand.Q.value = 1.2;
    this.gunNoiseGain = ctx.createGain();
    this.gunNoiseGain.gain.value = 0;
    gunNoise.connect(gunBand);
    gunBand.connect(this.gunNoiseGain);
    this.gunNoiseGain.connect(this.masterGain);

    // 7. AIM-9X IR Seeker Growl / Lock Tone
    this.seekerOsc = ctx.createOscillator();
    this.seekerOsc.type = 'square';
    this.seekerOsc.frequency.value = 140;
    this.seekerModOsc = ctx.createOscillator();
    this.seekerModOsc.type = 'sawtooth';
    this.seekerModOsc.frequency.value = 34;
    this.seekerModGain = ctx.createGain();
    this.seekerModGain.gain.value = 65;
    this.seekerModOsc.connect(this.seekerModGain);
    this.seekerModGain.connect(this.seekerOsc.frequency);

    const seekerLP = ctx.createBiquadFilter();
    seekerLP.type = 'lowpass';
    seekerLP.frequency.value = 1700;
    this.seekerGain = ctx.createGain();
    this.seekerGain.gain.value = 0;
    this.seekerOsc.connect(seekerLP);
    seekerLP.connect(this.seekerGain);
    this.seekerGain.connect(this.masterGain);
    this.seekerOsc.start();
    this.seekerModOsc.start();
  }

  public setGunFrequency(freqHz: number): void {
    if (this.gunOsc && this.ctx) {
      this.gunOsc.frequency.setTargetAtTime(freqHz, this.ctx.currentTime, 0.02);
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.ensureStarted();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  public update(
    dt: number,
    state: FlightState,
    cameraMode: CameraMode,
    firingGun: boolean,
    selectedWeapon: WeaponType,
    hasRadarLock: boolean,
    incomingMissileThreat: boolean
  ): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const inCockpit = cameraMode !== 'chase';

    // 1. F119 Spool Whine
    const baseFreq = Math.max(70, 510 + (state.engineRpm - 0.6) * 1650);
    this.turbineOsc1!.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.turbineOsc2!.frequency.setTargetAtTime(baseFreq * 1.498, now, 0.05); // 5th harmonic turbine stage
    this.turbineFilter!.frequency.setTargetAtTime(baseFreq * 1.25, now, 0.05);
    const running = state.crashed ? 0 : state.engineRpm < 0.4 ? 0.3 : 1;
    const whineVol = running * (inCockpit ? 0.032 : 0.048) * (0.5 + state.throttle * 0.7);
    this.turbineGain!.gain.setTargetAtTime(whineVol, now, 0.05);

    // 2. Exhaust Roar & Sub-Bass Rumble (muffled inside pressurized canopy, roaring outside!)
    const subVol = running * (inCockpit ? 0.24 : 0.42) * (0.28 + state.throttle * 0.55 + state.afterburner * 0.65);
    this.subRumbleGain!.gain.setTargetAtTime(subVol, now, 0.06);

    const roarCutoff = inCockpit ? 210 + state.throttle * 190 : 320 + state.throttle * 440;
    const roarVol = running * (inCockpit ? 0.10 : 0.28) * (0.25 + state.throttle * 0.75 + state.afterburner * 0.4);
    this.roarFilter!.frequency.setTargetAtTime(roarCutoff, now, 0.06);
    this.roarGain!.gain.setTargetAtTime(roarVol, now, 0.06);

    // 3. Afterburner Ignition Thump + Supersonic Tear
    const abActive = state.throttle > 0.82;
    if (abActive && !this.prevAbActive) {
      this.triggerAfterburnerThump();
    }
    this.prevAbActive = abActive;

    const abVol = (inCockpit ? 0.075 : 0.24) * state.afterburner;
    this.abGain!.gain.setTargetAtTime(abVol, now, 0.04);

    // 4. Transonic Sonic Boom Pulse
    if (state.sonicBoomPulse > 0.92) {
      this.triggerSonicBoom();
    }

    // 5. Dynamic Pressure Wind + High-AoA / High-G Airframe Buffet
    const qNorm = THREE.MathUtils.clamp(state.dynamicPressure / 55000, 0, 1.3);
    const alphaDeg = Math.abs(THREE.MathUtils.radToDeg(state.alphaRad));
    const buffet = THREE.MathUtils.clamp(Math.max((alphaDeg - 14) / 18, (state.gLoad - 5.8) / 3.5), 0, 1);
    const buffetFlutter = 1.0 + buffet * 0.38 * Math.sin(now * 82);

    this.aeroWindFilter!.frequency.setTargetAtTime(
      (inCockpit ? 340 : 540) + qNorm * 520 - buffet * 180,
      now,
      0.05
    );
    this.aeroWindGain!.gain.setTargetAtTime(
      state.crashed ? 0 : (0.03 + qNorm * 0.11 + buffet * 0.16) * buffetFlutter,
      now,
      0.04
    );

    // 6. M61A2 20mm Vulcan BRRRT
    if (firingGun) {
      this.gunToneGain!.gain.setTargetAtTime(0.16, now, 0.01);
      this.gunNoiseGain!.gain.setTargetAtTime(0.22, now, 0.01);
    } else if (this.wasFiringGun) {
      this.gunToneGain!.gain.setTargetAtTime(0, now, 0.025);
      this.gunNoiseGain!.gain.setTargetAtTime(0, now, 0.025);
      this.triggerVulcanSpindown();
    }
    this.wasFiringGun = firingGun;

    // 7. AIM-9X Seeker Growl / Solid Lock Tone
    if (selectedWeapon === 'AIM9X') {
      if (hasRadarLock) {
        this.seekerOsc!.frequency.setTargetAtTime(960, now, 0.02);
        this.seekerModGain!.gain.setTargetAtTime(4, now, 0.02);
        this.seekerGain!.gain.setTargetAtTime(0.035, now, 0.03);
      } else {
        this.seekerOsc!.frequency.setTargetAtTime(145, now, 0.03);
        this.seekerModGain!.gain.setTargetAtTime(70, now, 0.03);
        this.seekerGain!.gain.setTargetAtTime(0.016, now, 0.04);
      }
    } else {
      this.seekerGain!.gain.setTargetAtTime(0, now, 0.03);
    }

    // 8. Cockpit Avionics Warning Beeper (RWR Missile Threat / Pull Up / Stall)
    this.warningTimer -= dt;
    if (this.warningTimer <= 0) {
      if (incomingMissileThreat) {
        this.playAvionicsBeep(1380, 0.08, 0.07);
        this.warningTimer = 0.16;
      } else if (state.pullUpWarning) {
        this.playAvionicsBeep(880, 0.14, 0.065);
        this.warningTimer = 0.28;
      } else if (state.overGWarning) {
        this.playAvionicsBeep(660, 0.10, 0.045);
        this.warningTimer = 0.42;
      }
    }
  }

  public triggerAfterburnerThump(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public triggerSonicBoom(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, now);
    lp.frequency.exponentialRampToValueAtTime(70, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.62);
  }

  private triggerVulcanSpindown(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.16);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public triggerMissileLaunch(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.85);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.92);
  }

  public triggerFlarePop(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public triggerExplosion(distanceM: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const atten = THREE.MathUtils.clamp(1800 / Math.max(250, distanceM), 0.06, 0.55);
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + 0.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.92);
  }

  public playAvionicsBeep(freqHz: number, durSec: number, gainVal = 0.05): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freqHz;
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + durSec);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + durSec + 0.01);
  }
}
