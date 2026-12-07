/**
 * How much rendering a device can afford.
 *
 * Phones and tablets have dense screens and small, heat-limited GPUs, so they start at a lower pixel
 * ratio and with smaller shadow maps. Any device that still can't hold a steady frame rate steps its
 * pixel ratio down while it plays (see `createFrameGovernor`).
 */
export type QualityTier = "desktop" | "phone" | "low";
/** A tier, or "auto" to detect it and let the frame governor adjust. */
export type QualityChoice = QualityTier | "auto";

/** Auto avoids rendering at the panel's full refresh rate on touch-first devices. */
export function frameRateLimit(choice: number | "auto", device: DeviceTraits): number {
  if (choice !== "auto") return choice;
  if (!device.coarsePointer) return 0;
  return renderQuality(device).tier === "low" ? 30 : 60;
}

export interface RenderQuality {
  readonly tier: QualityTier;
  /** Starting pixel ratio cap; the screen's own ratio applies when it is lower. */
  readonly maxPixelRatio: number;
  /** The governor never steps below this. */
  readonly minPixelRatio: number;
  readonly shadowMapSize: number;
}

export interface DeviceTraits {
  readonly devicePixelRatio: number;
  /** Touch is the primary input (phones and tablets). */
  readonly coarsePointer: boolean;
  /** Logical cores; 0 when unknown. */
  readonly cores: number;
  /** Approximate RAM in GB (Chromium only); 0 when unknown. */
  readonly memoryGb: number;
}

export function browserTraits(): DeviceTraits {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    devicePixelRatio: window.devicePixelRatio || 1,
    coarsePointer: window.matchMedia?.("(pointer: coarse)").matches ?? false,
    cores: nav.hardwareConcurrency || 0,
    memoryGb: nav.deviceMemory ?? 0,
  };
}

export const QUALITY_TIERS: Readonly<Record<QualityTier, RenderQuality>> = {
  desktop: { tier: "desktop", maxPixelRatio: 2, minPixelRatio: 1, shadowMapSize: 2048 },
  phone: { tier: "phone", maxPixelRatio: 1.25, minPixelRatio: 0.75, shadowMapSize: 1024 },
  low: { tier: "low", maxPixelRatio: 1, minPixelRatio: 0.75, shadowMapSize: 512 },
};

export function renderQuality(device: DeviceTraits): RenderQuality {
  if (!device.coarsePointer) {
    const limited = (device.cores > 0 && device.cores <= 2) || (device.memoryGb > 0 && device.memoryGb <= 4);
    return limited ? QUALITY_TIERS.phone : QUALITY_TIERS.desktop;
  }
  const lowEnd = (device.cores > 0 && device.cores <= 4) || (device.memoryGb > 0 && device.memoryGb <= 2);
  return lowEnd ? QUALITY_TIERS.low : QUALITY_TIERS.phone;
}

/** What the renderer is doing now, for the debug panel. */
export interface QualityState {
  readonly choice: QualityChoice;
  readonly tier: QualityTier;
  readonly pixelRatio: number;
  readonly shadowMapSize: number;
}

export function startingPixelRatio(quality: RenderQuality, device: DeviceTraits): number {
  return Math.max(quality.minPixelRatio, Math.min(device.devicePixelRatio, quality.maxPixelRatio));
}

/** Frames slower than this are a hitch (loading, a tab switch) and are left out of the average. */
const HITCH_MS = 250;
/** Sustained frame rate below which the pixel ratio steps down. */
const MIN_FPS = 40;
const WINDOW_MS = 3000;
/** Start-up and the first model loads are slow on every device; don't judge them. */
const WARMUP_MS = 5000;
/** Consecutive slow windows needed before a step, so one heavy moment doesn't cost resolution for good. */
const SLOW_WINDOWS = 2;
const STEP = 0.25;

/**
 * The frame rate below which the governor counts a window as slow. A cap holds the frame rate down on purpose,
 * so under a cap only falling clearly short of it counts.
 */
export function governorMinFps(cap: number): number {
  return cap > 0 ? Math.min(MIN_FPS, cap * 0.85) : MIN_FPS;
}

/**
 * Watches frame times and lowers the pixel ratio, one step at a time, while the average frame rate
 * stays below `minFps()` (normally `MIN_FPS`) for `SLOW_WINDOWS` windows in a row. It never raises it again, so the
 * picture can't flicker between two sizes.
 */
export function createFrameGovernor(
  start: number,
  floor: number,
  apply: (pixelRatio: number) => void,
  minFps: () => number = () => MIN_FPS,
  tier: QualityTier = "desktop",
) {
  const warmup = tier === "desktop" ? WARMUP_MS : 2500;
  const interval = tier === "desktop" ? WINDOW_MS : 1750;
  let current = start;
  let startedAt = 0;
  let slow = 0;
  let last = 0;
  let windowStart = 0;
  let frames = 0;
  let busy = 0;
  return {
    /** Call once per drawn frame with `performance.now()`. */
    frame(now: number): void {
      if (current <= floor) return;
      if (startedAt === 0) startedAt = now;
      if (last === 0 || now - startedAt < warmup) {
        last = windowStart = now;
        return;
      }
      const dt = now - last;
      last = now;
      if (dt > HITCH_MS) return;
      frames++;
      busy += dt;
      if (now - windowStart < interval) return;
      const fps = (frames * 1000) / busy;
      slow = frames > 0 && fps < minFps() ? slow + 1 : 0;
      if (slow >= SLOW_WINDOWS) {
        slow = 0;
        current = Math.max(floor, Math.round((current - STEP) * 100) / 100);
        apply(current);
      }
      windowStart = now;
      frames = 0;
      busy = 0;
    },
    /** Restart measuring, e.g. after the page was hidden. */
    reset(): void {
      last = 0;
      slow = 0;
      frames = 0;
      busy = 0;
    },
    pixelRatio: (): number => current,
  };
}

/** Slack for animation-frame timestamps, which jitter by a millisecond or so around the display's interval. */
const LIMITER_SLACK_MS = 2;

/**
 * Holds drawing to a frame-rate cap by skipping animation frames. With no cap (0) every frame is drawn, so the
 * display's refresh rate decides.
 */
export function createFrameLimiter(cap = 0) {
  let next = 0;
  return {
    setCap(fps: number): void {
      cap = fps > 0 ? fps : 0;
      next = 0;
    },
    /** Whether to draw on the animation frame stamped `now` (ms). */
    ready(now: number): boolean {
      if (cap <= 0) return true;
      const interval = 1000 / cap;
      if (next !== 0 && now < next - LIMITER_SLACK_MS) return false;
      // Keep to the schedule when on time; after a stall (a hidden tab, a long frame) start it again from now.
      next = next !== 0 && now - next < interval ? next + interval : now + interval;
      return true;
    },
  };
}
