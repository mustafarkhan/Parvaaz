import { PLAYABLE_AIRCRAFT } from '../aircraft/AircraftRegistry';
import { exportOf, flownBy, NATIONS, NationId } from '../aircraft/Nations';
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
  SeasonId,
  WeatherId, StartId } from '../types/sim';
import { BLOC_IDS, BLOCS, isWarSide, WAR_SIDES } from '../combat/Blocs';
import { IndoPakWar } from '../combat/IndoPakWar';
import { SEASONS, TIMES, WEATHER, weatherFor } from '../world/Conditions';
import { MUNITION_REGISTRY } from '../weapons/WeaponRegistry';
import { armsIn } from '../data/nationalArms';
import { radarOf, radarRange, RADAR_TYPES } from '../data/radars';
import { realRange, realWeapon, weaponFacts } from '../data/realWeapons';
import { isWarTheater, type BattleLayout } from '../world/BattleLayout';
import { THEATERS } from '../world/TheaterWorld';
import { showBriefing } from './Briefing';
import { MapView, TheatreMap } from './TheatreMap';

export class TacticalMapModal {
  private readonly modalEl: HTMLElement;
  private readonly mapCanvas: HTMLCanvasElement;
  private readonly mapCtx: CanvasRenderingContext2D;
  private readonly coordsEl: HTMLElement;

  private view: MapView | null = null;
  private nextDrawMs = 0;
  private side: BlocId = 'nato';
  private enemy: BlocId = 'russia';
  private time: TimeId = 'day';
  private weather: WeatherId = 'fair';
  private season: SeasonId = 'summer';
  private land: TheaterId = 'alpine';

  public onSelectAircraft?: (id: AircraftId) => void;
  private nation: NationId = 'usa';
  public onSelectNation?: (nation: NationId) => void;
  public onSelectLoadoutSlot?: (slot: 1 | 2 | 3 | 4, code: MunitionCode) => void;
  public onApplyLoadoutPreset?: (selection: CustomLoadoutSelection) => void;
  public onSelectTheater?: (id: TheaterId) => void;
  public onSelectScenario?: (scenarioId: string) => void;
  public onSelectWar?: (indoPak: boolean) => void;
  public onOpenWarRoom?: () => void;
  /** Decides which missions of the India v Pakistan war are won, and which are open. */
  public war?: IndoPakWar;
  public onSelectSides?: (side: BlocId, enemy: BlocId) => void;
  public onToggleAutoReload?: (enabled: boolean) => void;
  public onToggleVoiceRadio?: (enabled: boolean) => void;
  public onSelectConditions?: (time: TimeId, weather: WeatherId, season: SeasonId) => void;
  public onSelectStart?: (start: StartId) => void;
  public onSelectDifficulty?: (id: DifficultyId) => void;
  public onSelectQuality?: (tier: QualityTier) => void;
  public onResumeSortie?: () => void;

  constructor(private readonly map: TheatreMap) {
    this.modalEl = document.getElementById('tactical-modal')!;
    this.mapCanvas = document.getElementById('tactical-map-canvas') as HTMLCanvasElement;
    this.mapCtx = this.mapCanvas.getContext('2d')!;
    this.coordsEl = document.getElementById('map-coords')!;

    this.bindMapAndPills();
    this.showSides(this.side, this.enemy);
    this.showConditions(this.time, this.weather, this.season, this.land);
  }

  public showDifficulty(id: DifficultyId): void {
    document.querySelectorAll<HTMLElement>('#difficulty-group .ac-pill').forEach((b) => b.classList.toggle('active', b.dataset.level === id));
  }

  /** Your side on the left, the three possible opponents on the right. */
  public showSides(side: BlocId, enemy: BlocId): void {
    this.side = side;
    this.enemy = enemy;
    const own = isWarSide(side);
    const sides = own ? WAR_SIDES : BLOC_IDS;
    this.fillPills('war-pills', 'coalition-tab', [['world', 'WORLD WAR', 'Four blocs against each other'], ['indopak', 'INDIA v PAKISTAN', 'A war of its own: four real fronts, five domains']], own ? 'indopak' : 'world', (id) => this.onSelectWar?.(id === 'indopak'));
    document.getElementById('btn-war-room')!.classList.toggle('hidden', !own);
    this.fillPills('coalition-tabs', 'coalition-tab', sides.map((id) => [id, BLOCS[id].short, BLOCS[id].members]), side, (id) =>
      this.onSelectSides?.(id as BlocId, this.enemy)
    );
    this.fillPills('enemy-tabs', 'coalition-tab enemy', sides.filter((id) => id !== side).map((id) => [id, BLOCS[id].short, BLOCS[id].members]), enemy, (id) =>
      this.onSelectSides?.(this.side, id as BlocId)
    );
    document.getElementById('side-members')!.textContent = BLOCS[side].members;
    document.getElementById('enemy-members')!.textContent = BLOCS[enemy].members;
  }

  public showConditions(time: TimeId, weather: WeatherId, season: SeasonId, land: TheaterId): void {
    this.time = time;
    this.weather = weather;
    this.season = season;
    this.land = land;
    this.fillPills('season-pills', 'ac-pill', (Object.keys(SEASONS) as SeasonId[]).map((id) => [id, SEASONS[id].label, '']), season, (id) =>
      this.onSelectConditions?.(this.time, this.weather, id as SeasonId)
    );
    this.fillPills('tod-pills', 'ac-pill', (Object.keys(TIMES) as TimeId[]).map((id) => [id, TIMES[id].label, '']), time, (id) =>
      this.onSelectConditions?.(id as TimeId, this.weather, this.season)
    );
    const items = (Object.keys(WEATHER) as WeatherId[]).map((id) => {
      const w = weatherFor(id, land, season);
      return [id, w.label, w.summary];
    });
    this.fillPills('weather-pills', 'ac-pill', items, weather, (id) => this.onSelectConditions?.(this.time, id as WeatherId, this.season));
  }

  /** The countries of the chosen side that fly this jet. */
  public showNations(nations: NationId[], active: NationId): void {
    this.nation = active;
    document.getElementById('nation-row')!.classList.toggle('hidden', nations.length < 2);
    this.fillPills('nation-pills', 'ac-pill', nations.map((id) => [id, NATIONS[id].name.toUpperCase(), `Fly in the colours of ${NATIONS[id].name}`]), active, (id) => this.onSelectNation?.(id as NationId));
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

  /** Why the crew would not change the weapons or the jet, or nothing. */
  public showLoadoutNote(text: string): void {
    const note = document.getElementById('loadout-note');
    if (note) note.textContent = text;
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
    const spec = armsIn(PLAYABLE_AIRCRAFT[activeAircraft], this.nation);
    const titleEl = document.getElementById('hangar-jet-title');
    const roleEl = document.getElementById('hangar-jet-role');
    const descEl = document.getElementById('hangar-jet-desc');
    const sold = exportOf(activeAircraft, this.nation);
    if (titleEl) titleEl.textContent = sold?.name ?? spec.name;
    if (roleEl) roleEl.textContent = `${sold?.flag ?? spec.originFlag} // ${spec.roleTag}`;
    if (descEl) descEl.textContent = sold?.description ?? spec.description;

    // 1. Aircraft of the chosen side
    const jetList = document.getElementById('aircraft-list')!;
    jetList.innerHTML = '';
    for (const id of BLOCS[this.side].roster) {
      const j = PLAYABLE_AIRCRAFT[id];
      const as = id === activeAircraft ? sold : exportOf(id, flownBy(this.side, id)[0]);

      const row = document.createElement('div');
      row.className = `jet-card ${id === activeAircraft ? 'active' : ''}`;
      row.innerHTML = `
        <div>
          <div class="jet-card-name">${as?.name ?? j.name}</div>
          <div class="jet-card-role">${j.roleTag}</div>
        </div>
        <span class="jet-flag">${as?.flag ?? j.originFlag}</span>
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
      // Not where the name promises a weapon that this country does not have.
      if (!(['slot1', 'slot2', 'slot3', 'slot4'] as const).every((s) => spec.compatibleWeapons[s].includes(preset.selection[s]))) continue;
      const pBtn = document.createElement('button');
      pBtn.className = 'preset-btn';
      pBtn.textContent = preset.name;
      pBtn.addEventListener('click', () => {
        this.onApplyLoadoutPreset?.(preset.selection);
      });
      presetEl.appendChild(pBtn);
    }

    const selContainer = document.getElementById('loadout-selectors')!;
    selContainer.innerHTML = '';
    const details = document.getElementById('armory-details')!;
    details.innerHTML = '';
    const about = (what: string, facts: string): void => {
      const line = document.createElement('p');
      const name = document.createElement('strong');
      name.textContent = what;
      line.append(name, ` ${facts}`);
      details.appendChild(line);
    };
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
      lbl.textContent = realWeapon(sd.val, this.nation).future ? `${sd.label} · POSSIBLE FUTURE FIT` : sd.label;
      const sel = document.createElement('select');
      for (const code of sd.options) {
        const m = MUNITION_REGISTRY[code];
        const opt = document.createElement('option');
        opt.value = code;
        const real = realWeapon(code, this.nation);
        opt.textContent = `${real.name} · ${real.km === null ? `${m.maxRangeKm} km in game` : realRange(real)}`;
        if (code === sd.val) opt.selected = true;
        sel.appendChild(opt);
      }
      sel.addEventListener('change', () => {
        const chosen = sel.value as MunitionCode;
        this.onSelectLoadoutSlot?.(sd.slot, chosen);
      });
      const facts = weaponFacts(sd.val, this.nation);
      sel.title = facts;
      about(realWeapon(sd.val, this.nation).name, facts);
      wrap.append(lbl, sel);
      selContainer.appendChild(wrap);
    }

    const metaEl = document.getElementById('avionics-meta');
    if (metaEl) {
      const radar = radarOf(activeAircraft, this.nation);
      const kind = RADAR_TYPES[radar.type];
      const range = radarRange(radar);
      metaEl.innerHTML = `RADAR: <strong>${radar.name ?? spec.radarName}</strong><br/>EW SUITE: <strong>${spec.ewSuiteName}</strong> • GUN: ${spec.gunLabel}`;
      about('Radar', `${kind.label}${range ? `, ${range}` : ''}. ${radar.note ? `${radar.note}. ` : ''}${kind.does}`);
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
      poonch: 'LINE OF CONTROL',
      sialkot: 'SIALKOT',
      thar: 'THAR',
      sircreek: 'SIR CREEK',
      kashmir: 'KASHMIR VALLEY',
      kargil: 'KARGIL',
      lahore: 'LAHORE',
      islamabad: 'ISLAMABAD',
      delhi: 'DELHI',
      mumbai: 'MUMBAI',
      karachi: 'KARACHI',
      jhelum: 'JHELUM',
      sutlej: 'SUTLEJ',
    };
    const own = isWarSide(this.side) ? this.side : null;
    for (const id of (Object.keys(THEATERS) as TheaterId[]).filter((t) => isWarTheater(t) === Boolean(own))) {
      const btn = document.createElement('button');
      btn.className = `theater-pill ${id === activeTheater ? 'active' : ''}`;
      btn.textContent = shortLabels[id];
      if (own) btn.title = 'Fly over it freely';
      btn.addEventListener('click', () => {
        this.onSelectTheater?.(id);
      });
      theaterList.appendChild(btn);
    }

    // 6. NCW & EW Mission Cards
    const missionList = document.getElementById('mission-list')!;
    missionList.innerHTML = '';
    for (const m of MISSION_SCENARIOS.filter((s) => Boolean(s.war) === Boolean(own) || s.id === 'free_mach_run')) {
      const open = !own || !this.war || this.war.isOpen(own, m.id);
      const won = Boolean(own && this.war?.of(own).won.includes(m.id));
      const card = document.createElement('div');
      card.className = `select-card ${m.id === activeScenarioId ? 'active' : ''}`;
      card.innerHTML = `
        <div class="card-title-row">
          <span class="card-title">${m.title}</span>
          <span class="card-tag">${won ? 'WON' : open ? m.tag : 'LOCKED'}</span>
        </div>
        <div class="card-desc">${m.description}</div>
      `;
      card.classList.toggle('locked', !open);
      if (open) card.addEventListener('click', () => {
        this.onSelectScenario?.(m.id);
      });
      missionList.appendChild(card);
    }
  }

  private bindMapAndPills(): void {
    this.mapCanvas.addEventListener('mousemove', (e) => {
      if (!this.view) return;
      const rect = this.mapCanvas.getBoundingClientRect();
      const at = this.map.toWorld(this.view, ((e.clientX - rect.left) / rect.width) * this.mapCanvas.width, ((e.clientY - rect.top) / rect.height) * this.mapCanvas.height);
      this.coordsEl.textContent = `${(-at.z / 1000).toFixed(1)} N  ${(at.x / 1000).toFixed(1)} E`;
    });

    document.getElementById('btn-war-room')?.addEventListener('click', () => this.onOpenWarRoom?.());
    document.getElementById('btn-resume')?.addEventListener('click', () => {
      this.onResumeSortie?.();
    });

    document.getElementById('chk-auto-reload')?.addEventListener('change', (e) => {
      this.onToggleAutoReload?.((e.target as HTMLInputElement).checked);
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

  /** Writes the briefing for the chosen mission. */
  public brief(combat: TacticalDirector, layout: BattleLayout): void {
    const side = WAR_SIDES.find((s) => s === combat.side);
    showBriefing(combat.activeScenario, layout, combat, side && this.war?.committed(side));
    this.nextDrawMs = 0;
  }

  public render(theaterId: TheaterId, layout: BattleLayout, player: FlightState, combat: TacticalDirector): void {
    const now = performance.now();
    if (!this.isOpen() || now < this.nextDrawMs) return;
    this.nextDrawMs = now + 200;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(this.mapCanvas.clientWidth * dpr);
    const h = Math.round(this.mapCanvas.clientHeight * dpr);
    if (!w || !h) return;
    if (this.mapCanvas.width !== w || this.mapCanvas.height !== h) {
      this.mapCanvas.width = w;
      this.mapCanvas.height = h;
    }
    this.view = this.map.fit(layout, 0, 0, w, h);
    this.map.draw(this.mapCtx, this.view, theaterId, layout, combat, player, { text: 10 * dpr });
  }
}
