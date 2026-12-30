/** Everything that makes the picture cheaper, from full quality down to what an old laptop on battery can keep smooth. */
export interface PictureLevel {
  /** Share of the sharpness that the player's choice of quality allows. */
  sharpness: number;
  /** Sharpness of the clouds, against that of the picture. */
  clouds: number;
  /** Steps along each ray through the clouds, and towards the sun. */
  cloudSteps: number;
  cloudSunSteps: number;
}

export const PICTURE_LEVELS: readonly PictureLevel[] = [
  { sharpness: 1, clouds: 1, cloudSteps: 500, cloudSunSteps: 2 },
  { sharpness: 0.85, clouds: 0.9, cloudSteps: 400, cloudSunSteps: 2 },
  { sharpness: 0.72, clouds: 0.8, cloudSteps: 300, cloudSunSteps: 2 },
  { sharpness: 0.6, clouds: 0.75, cloudSteps: 220, cloudSunSteps: 1 },
  { sharpness: 0.5, clouds: 0.7, cloudSteps: 180, cloudSunSteps: 1 },
  { sharpness: 0.42, clouds: 0.65, cloudSteps: 150, cloudSunSteps: 1 },
];

/** Below this the picture gets cheaper. */
const TOO_SLOW_FPS = 40;
/** The last step looks soft, so it is only taken when the game would be hard to fly without it. */
const LAST_STEP_FPS = 26;
/** Screens show 60 pictures a second at least, so this means that there is time to spare. */
const FAST_FPS = 56;
const LOOK_MS = 1000;
const SETTLE_MS = 700;

/**
 * Keeps the game smooth by trading sharpness for speed, and gives it back when the computer has time to spare.
 * A step up that turns out too slow is undone, and tried again only after a longer and longer wait.
 */
export class PictureQuality {
  private frames: number[] = [];
  private since = 0;
  private settledAt = 0;
  private lastMs = 0;
  private fastMs = 0;
  private waitMs = 3000;
  private triedUpAt = -Infinity;

  constructor(public level: number, private readonly apply: (level: PictureLevel, index: number) => void) {
    this.level = Math.min(PICTURE_LEVELS.length - 1, Math.max(0, Math.round(level) || 0));
  }

  /** Call once for each picture shown, with the clock in milliseconds. */
  public frame(nowMs: number): void {
    const took = nowMs - this.lastMs;
    this.lastMs = nowMs;
    // A pause, such as a tab in the background, says nothing about speed.
    if (took <= 0 || took > 1000 || nowMs < this.settledAt) {
      this.frames.length = 0;
      this.since = nowMs;
      return;
    }
    this.frames.push(took);
    if (nowMs - this.since < LOOK_MS || this.frames.length < 5) return;
    // Without the slowest one, so that a single hitch does not count.
    const slowest = Math.max(...this.frames);
    const fps = (1000 * (this.frames.length - 1)) / (this.frames.reduce((sum, t) => sum + t, 0) - slowest);
    const lookedMs = nowMs - this.since;
    this.frames.length = 0;
    this.since = nowMs;

    const last = PICTURE_LEVELS.length - 1;
    if (this.level < last && fps < (this.level === last - 1 ? LAST_STEP_FPS : TOO_SLOW_FPS)) {
      if (nowMs - this.triedUpAt < 15000) this.waitMs = Math.min(this.waitMs * 2, 240000);
      else this.waitMs = Math.max(this.waitMs, 8000);
      this.fastMs = 0;
      this.go(Math.min(this.level + (fps < 22 ? 2 : 1), last), nowMs);
      return;
    }
    this.fastMs = fps >= FAST_FPS ? this.fastMs + lookedMs : 0;
    if (this.level > 0 && this.fastMs >= this.waitMs) {
      this.fastMs = 0;
      this.triedUpAt = nowMs;
      this.go(this.level - 1, nowMs);
    }
  }

  /** Goes to a level at once. */
  public go(level: number, nowMs = this.lastMs): void {
    this.level = level;
    this.settledAt = nowMs + SETTLE_MS;
    this.apply(PICTURE_LEVELS[level], level);
  }
}
