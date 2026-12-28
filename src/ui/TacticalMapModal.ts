import { hiddenUnderwater } from '../combat/WarForces';
import * as THREE from 'three';
import { PLAYABLE_AIRCRAFT } from '../aircraft/AircraftRegistry';
import { DIFFICULTIES, DifficultyId } from '../combat/Difficulty';
import { MISSION_SCENARIOS, TacticalDirector } from '../combat/TacticalDirector';
import {
  AircraftId,
  BlocId,
  CustomLoadoutSelection,
  FlightState,
  MunitionCode,
  QualityTier,
  TheaterId,
  TimeId,
  WeatherId, StartId } from '../types/sim';
import { BLOC_IDS, BLOCS } from '../combat/Blocs';
import { TIMES, WEATHER } from '../world/Conditions';
import { MUNITION_REGISTRY } from '../weapons/WeaponRegistry';
import { sampleTheaterTerrainHeight, THEATERS } from '../world/TheaterWorld';

export class TacticalMapModal {
  private readonly modalEl: HTMLElement;
  private readonly mapCanvas: HTMLCanvasElement;
  private readonly mapCtx: CanvasRenderingContext2D;
  private readonly coordsEl: HTMLElement;

  private topoOffscreen: HTMLCanvasElement;
  private cachedTheater: TheaterId | null = null;
  private cachedCenterX = Infinity;
  private cachedCenterZ = Infinity;
  private readonly mapSpanM = 40000;
  private side: BlocId = 'nato';
  private enemy: BlocId = 'russia';
  private time: TimeId = 'day';
  private weather: WeatherId = 'fair';

  public onSelectAircraft?: (id: AircraftId) => void;
  public onSelectLoadoutSlot?: (slot: 1 | 2 | 3 | 4, code: MunitionCode) => void;
  public onApplyLoadoutPreset?: (selection: CustomLoadoutSelection) => void;
  public onSelectTheater?: (id: TheaterId) => void;
  public onSelectScenario?: (scenarioId: string) => void;
  public onSelectSides?: (side: BlocId, enemy: BlocId) => void;
  public onToggleVoiceRadio?: (enabled: boolean) => void;
  public onSelectConditions?: (time: TimeId, weather: WeatherId) => void;
  public onSelectStart?: (start: StartId) => void;
  public onSelectDifficulty?: (id: DifficultyId) => void;
  public onSelectQuality?: (tier: QualityTier) => void;
  public onTeleportToWorldXZ?: (wx: number, wz: number) => void;
  public onResumeSortie?: () => void;

  constructor() {
    this.modalEl = document.getElementById('tactical-modal')!;
    this.mapCanvas = document.getElementById('tactical-map-canvas') as HTMLCanvasElement;
    this.mapCtx = this.mapCanvas.getContext('2d')!;
    this.coordsEl = document.getElementById('map-coords')!;

    this.topoOffscreen = document.createElement('canvas');
    this.topoOffscreen.width = this.mapCanvas.width;
    this.topoOffscreen.height = this.mapCanvas.height;

    this.bindMapAndPills();
    this.showSides(this.side, this.enemy);
    this.showConditions(this.time, this.weather);
  }

  public showDifficulty(id: DifficultyId): void {
    document.querySelectorAll<HTMLElement>('#difficulty-group .ac-pill').forEach((b) => b.classList.toggle('active', b.dataset.level === id));
  }

  /** Your side on the left, the three possible opponents on the right. */
  public showSides(side: BlocId, enemy: BlocId): void {
    this.side = side;
    this.enemy = enemy;
    this.fillPills('coalition-tabs', 'coalition-tab', BLOC_IDS.map((id) => [id, BLOCS[id].short, BLOCS[id].members]), side, (id) =>
      this.onSelectSides?.(id as BlocId, this.enemy)
    );
    this.fillPills('enemy-tabs', 'coalition-tab enemy', BLOC_IDS.filter((id) => id !== side).map((id) => [id, BLOCS[id].short, BLOCS[id].members]), enemy, (id) =>
      this.onSelectSides?.(this.side, id as BlocId)
    );
    document.getElementById('side-members')!.textContent = BLOCS[side].members;
    document.getElementById('enemy-members')!.textContent = BLOCS[enemy].members;
  }

  public showConditions(time: TimeId, weather: WeatherId): void {
    this.time = time;
    this.weather = weather;
    this.fillPills('tod-pills', 'ac-pill', (Object.keys(TIMES) as TimeId[]).map((id) => [id, TIMES[id].label, '']), time, (id) =>
      this.onSelectConditions?.(id as TimeId, this.weather)
    );
    this.fillPills('weather-pills', 'ac-pill', (Object.keys(WEATHER) as WeatherId[]).map((id) => [id, WEATHER[id].label, WEATHER[id].summary]), weather, (id) =>
      this.onSelectConditions?.(this.time, id as WeatherId)
    );
  }

  /** `forced` when the mission itself begins on the ground. */
  public showStart(start: StartId, carrier: boolean, forced: boolean): void {
    const items = [['base', carrier ? 'CARRIER' : 'RUNWAY', 'Begin parked and take off yourself']];
    if (!forced) items.unshift(['air', 'IN THE AIR', 'Begin in flight']);
    this.fillPills('start-pills', 'ac-pill', items, start, (id) => this.onSelectStart?.(id as StartId));
  }

  private fillPills(hostId: string, cls: string, items: string[][], active: string, onPick: (id: string) => void): void {
    document.getElementById(hostId)!.replaceChildren(
      ...items.map(([id, label, title]) => {
        const b = document.createElement('button');
        b.className = `${cls} ${id === active ? 'active' : ''}`;
        b.textContent = label;
        b.title = title;
        b.addEventListener('click', () => onPick(id));
        return b;
      })
    );
  }

  public isOpen(): boolean {
    return !this.modalEl.classList.contains('hidden');
  }

  public setOpen(open: boolean): void {
    this.modalEl.classList.toggle('hidden', !open);
    document.getElementById('flight-corner-bar')?.classList.toggle('hidden', open);
  }

  public buildHangarUi(
    activeAircraft: AircraftId,
    activeTheater: TheaterId,
    activeScenarioId: string,
    currentLoadout: CustomLoadoutSelection
  ): void {
    const spec = PLAYABLE_AIRCRAFT[activeAircraft];
    const titleEl = document.getElementById('hangar-jet-title');
    const roleEl = document.getElementById('hangar-jet-role');
    const descEl = document.getElementById('hangar-jet-desc');
    if (titleEl) titleEl.textContent = spec.name;
    if (roleEl) roleEl.textContent = `${spec.originFlag} // ${spec.roleTag}`;
    if (descEl) descEl.textContent = spec.description;

    // 1. Aircraft of the chosen side
    const jetList = document.getElementById('aircraft-list')!;
    jetList.innerHTML = '';
    for (const id of BLOCS[this.side].roster) {
      const j = PLAYABLE_AIRCRAFT[id];

      const row = document.createElement('div');
      row.className = `jet-card ${id === activeAircraft ? 'active' : ''}`;
      row.innerHTML = `
        <div>
          <div class="jet-card-name">${j.name}</div>
          <div class="jet-card-role">${j.roleTag}</div>
        </div>
        <span class="jet-flag">${j.originFlag}</span>
      `;
      row.addEventListener('click', () => {
        this.onSelectAircraft?.(id);
      });
      jetList.appendChild(row);
    }

    // 3. Compatible Airframe Armory & Loadout Customizer!
    const presetEl = document.getElementById('preset-pills')!;
    presetEl.innerHTML = '';
    for (const preset of spec.presets) {
      const pBtn = document.createElement('button');
      pBtn.className = 'preset-btn';
      pBtn.textContent = preset.name;
      pBtn.addEventListener('click', () => {
        this.onApplyLoadoutPreset?.(preset.selection);
        this.buildHangarUi(activeAircraft, activeTheater, activeScenarioId, preset.selection);
      });
      presetEl.appendChild(pBtn);
    }

    const selContainer = document.getElementById('loadout-selectors')!;
    selContainer.innerHTML = '';
    const slotDefs: Array<{ slot: 1 | 2 | 3 | 4; label: string; count: number; options: MunitionCode[]; val: MunitionCode }> = [
      { slot: 1, label: `[1] BVR (${spec.loadout.aim120}x)`, count: spec.loadout.aim120, options: spec.compatibleWeapons.slot1, val: currentLoadout.slot1 },
      { slot: 2, label: `[2] WVR (${spec.loadout.aim9x}x)`, count: spec.loadout.aim9x, options: spec.compatibleWeapons.slot2, val: currentLoadout.slot2 },
      { slot: 3, label: `[3] STRIKE (${spec.loadout.agm65}x)`, count: spec.loadout.agm65, options: spec.compatibleWeapons.slot3, val: currentLoadout.slot3 },
      { slot: 4, label: `[4] SEAD/ARM (${spec.loadout.agm88}x)`, count: spec.loadout.agm88, options: spec.compatibleWeapons.slot4, val: currentLoadout.slot4 },
    ];

    for (const sd of slotDefs) {
      const wrap = document.createElement('div');
      wrap.className = 'slot-group';
      const lbl = document.createElement('label');
      lbl.textContent = sd.label;
      const sel = document.createElement('select');
      for (const code of sd.options) {
        const m = MUNITION_REGISTRY[code];
        const opt = document.createElement('option');
        opt.value = code;
        opt.textContent = `${m.shortHud} (${m.maxRangeKm}KM)`;
        if (code === sd.val) opt.selected = true;
        sel.appendChild(opt);
      }
      sel.addEventListener('change', () => {
        const chosen = sel.value as MunitionCode;
        this.onSelectLoadoutSlot?.(sd.slot, chosen);
      });
      wrap.append(lbl, sel);
      selContainer.appendChild(wrap);
    }

    const metaEl = document.getElementById('avionics-meta');
    if (metaEl) {
      metaEl.innerHTML = `RADAR: <strong>${spec.radarName}</strong><br/>EW SUITE: <strong>${spec.ewSuiteName}</strong> • GUN: ${spec.gunLabel}`;
    }

    // 4. Animated Ace Combat Performance & EW Stat Bars
    const statsEl = document.getElementById('stat-bars')!;
    const statItems: Array<[string, number]> = [
      ['SPEED', spec.stats.speed],
      ['MOBILITY', spec.stats.mobility],
      ['STEALTH', spec.stats.stealth],
      ['AIR-TO-AIR', spec.stats.airToAir],
      ['AIR-TO-GND', spec.stats.airToGnd],
      ['EW / ECCM', spec.stats.ew],
    ];
    statsEl.innerHTML = statItems
      .map(
        ([lbl, val]) => `
        <div class="stat-row">
          <span>${lbl}</span>
          <div class="stat-track"><div class="stat-fill" style="width:${val}%"></div></div>
          <span>${val}</span>
        </div>
      `
      )
      .join('');

    // 5. Theater Selector Pills
    const theaterList = document.getElementById('theater-list')!;
    theaterList.innerHTML = '';
    const shortLabels: Record<TheaterId, string> = {
      alpine: 'ALPINE ALPS',
      canyon: 'ZION CANYON',
      pacific: 'MARIANA SEA',
    };
    for (const id of Object.keys(THEATERS) as TheaterId[]) {
      const btn = document.createElement('button');
      btn.className = `theater-pill ${id === activeTheater ? 'active' : ''}`;
      btn.textContent = shortLabels[id];
      btn.addEventListener('click', () => {
        this.onSelectTheater?.(id);
      });
      theaterList.appendChild(btn);
    }

    // 6. NCW & EW Mission Cards
    const missionList = document.getElementById('mission-list')!;
    missionList.innerHTML = '';
    for (const m of MISSION_SCENARIOS) {
      const card = document.createElement('div');
      card.className = `select-card ${m.id === activeScenarioId ? 'active' : ''}`;
      card.innerHTML = `
        <div class="card-title-row">
          <span class="card-title">${m.title}</span>
          <span class="card-tag">${m.tag}</span>
        </div>
        <div class="card-desc">${m.description}</div>
      `;
      card.addEventListener('click', () => {
        this.onSelectScenario?.(m.id);
      });
      missionList.appendChild(card);
    }
  }

  private bindMapAndPills(): void {
    const canvasToWorld = (e: MouseEvent): { wx: number; wz: number } => {
      const rect = this.mapCanvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const nz = (e.clientY - rect.top) / rect.height - 0.5;
      const aspect = this.mapCanvas.height / this.mapCanvas.width;
      return {
        wx: this.cachedCenterX + nx * this.mapSpanM,
        wz: this.cachedCenterZ + nz * this.mapSpanM * aspect,
      };
    };

    this.mapCanvas.addEventListener('mousemove', (e) => {
      const { wx, wz } = canvasToWorld(e);
      this.coordsEl.textContent = `${(-wz / 1000).toFixed(1)}N ${(wx / 1000).toFixed(1)}E`;
    });

    this.mapCanvas.addEventListener('click', (e) => {
      const { wx, wz } = canvasToWorld(e);
      this.onTeleportToWorldXZ?.(wx, wz);
    });

    document.getElementById('btn-resume')?.addEventListener('click', () => {
      this.onResumeSortie?.();
    });

    document.getElementById('chk-awacs-voice')?.addEventListener('change', (e) => {
      this.onToggleVoiceRadio?.((e.target as HTMLInputElement).checked);
    });

    document.querySelectorAll<HTMLElement>('#difficulty-group .ac-pill').forEach((btn) => {
      const id = btn.dataset.level as DifficultyId;
      btn.title = DIFFICULTIES[id].summary;
      btn.addEventListener('click', () => {
        this.showDifficulty(id);
        this.onSelectDifficulty?.(id);
      });
    });

    document.querySelectorAll('#quality-group .ac-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#quality-group .ac-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const q = ((btn as HTMLElement).dataset.q || 'balanced') as QualityTier;
        this.onSelectQuality?.(q);
      });
    });
  }

  /** Forces the terrain chart to redraw, for when better elevation data arrives. */
  public refreshTopo(): void {
    this.cachedCenterX = NaN;
  }

  private bakeTopoLayer(theaterId: TheaterId, centerX: number, centerZ: number): void {
    const w = this.topoOffscreen.width;
    const h = this.topoOffscreen.height;
    const ctx = this.topoOffscreen.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const cfg = THEATERS[theaterId];
    const spanZ = this.mapSpanM * (h / w);

    for (let py = 0; py < h; py += 2) {
      const wz = centerZ + (py / h - 0.5) * spanZ;
      for (let px = 0; px < w; px += 2) {
        const wx = centerX + (px / w - 0.5) * this.mapSpanM;
        const elev = sampleTheaterTerrainHeight(theaterId, wx, wz);

        let r: number, g: number, b: number;
        if (elev <= cfg.waterLevelM + 2) {
          r = 5;
          g = 18;
          b = 34;
        } else {
          const norm = THREE.MathUtils.clamp((elev - cfg.waterLevelM) / 2400, 0, 1);
          const contour = Math.abs((elev % 260) - 130) < 14 ? 26 : 0;
          r = Math.min(255, Math.round(10 + norm * 80 + contour * 0.4));
          g = Math.min(255, Math.round(24 + norm * 110 + contour));
          b = Math.min(255, Math.round(32 + norm * 125 + contour));
        }

        for (let dy = 0; dy < 2 && py + dy < h; dy++) {
          for (let dx = 0; dx < 2 && px + dx < w; dx++) {
            const idx = ((py + dy) * w + (px + dx)) * 4;
            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  public render(theaterId: TheaterId, player: FlightState, combat: TacticalDirector): void {
    if (!this.isOpen()) return;

    const snapX = Math.round(player.position.x / 4000) * 4000;
    const snapZ = Math.round(player.position.z / 4000) * 4000;
    if (
      theaterId !== this.cachedTheater ||
      snapX !== this.cachedCenterX ||
      snapZ !== this.cachedCenterZ
    ) {
      this.cachedTheater = theaterId;
      this.cachedCenterX = snapX;
      this.cachedCenterZ = snapZ;
      this.bakeTopoLayer(theaterId, snapX, snapZ);
    }

    const w = this.mapCanvas.width;
    const h = this.mapCanvas.height;
    const spanZ = this.mapSpanM * (h / w);
    const ctx = this.mapCtx;

    ctx.drawImage(this.topoOffscreen, 0, 0);

    const worldToMap = (wx: number, wz: number) => ({
      x: ((wx - this.cachedCenterX) / this.mapSpanM + 0.5) * w,
      y: ((wz - this.cachedCenterZ) / spanZ + 0.5) * h,
    });

    const pPt = worldToMap(player.position.x, player.position.z);

    const enemyC2 = combat.vectors.find((v) => v.alive && v.ncwNodeRole === 'iads_c2');
    if (enemyC2) {
      const c2p = worldToMap(enemyC2.position.x, enemyC2.position.z);
      ctx.strokeStyle = 'rgba(255, 59, 82, 0.42)';
      ctx.setLineDash([3, 3]);
      for (const v of combat.vectors) {
        if (v.alive && v.faction === 'hostile' && v.id !== enemyC2.id) {
          const vp = worldToMap(v.position.x, v.position.z);
          ctx.beginPath();
          ctx.moveTo(c2p.x, c2p.y);
          ctx.lineTo(vp.x, vp.y);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }

    for (const v of combat.vectors) {
      if (!v.alive || hiddenUnderwater(v)) continue;
      const pt = worldToMap(v.position.x, v.position.z);

      if (v.ewJammingActive) {
        const jr = ((v.ewJamRadiusM ?? 19000) / this.mapSpanM) * w;
        ctx.strokeStyle = 'rgba(228, 88, 255, 0.48)';
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, jr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (v.kind === 'sam') {
        const rPx = (combat.getEffectiveAdsRangeM(v) / this.mapSpanM) * w;
        ctx.strokeStyle =
          v.faction === 'friendly' ? 'rgba(88, 235, 255, 0.38)' : 'rgba(255, 110, 50, 0.52)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rPx, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle =
        v.faction === 'friendly'
          ? '#58ebff'
          : v.ewJammingActive
            ? '#e458ff'
            : v.isGround
              ? '#ffbe3d'
              : '#ff3b52';
      ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
    }

    ctx.fillStyle = '#3dff9b';
    ctx.beginPath();
    ctx.arc(pPt.x, pPt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}
