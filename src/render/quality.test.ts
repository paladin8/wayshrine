import { describe, expect, it } from "vitest";
import { createFrameGovernor, createFrameLimiter, frameRateLimit, governorMinFps, renderQuality, startingPixelRatio, type DeviceTraits } from "./quality";

const desktop: DeviceTraits = { devicePixelRatio: 2, coarsePointer: false, cores: 8, memoryGb: 8 };
const phone: DeviceTraits = { devicePixelRatio: 3, coarsePointer: true, cores: 8, memoryGb: 8 };
const lowPhone: DeviceTraits = { devicePixelRatio: 2.6, coarsePointer: true, cores: 4, memoryGb: 2 };

describe("renderQuality", () => {
  it("keeps the full budget on desktop", () => {
    const q = renderQuality(desktop);
    expect(startingPixelRatio(q, desktop)).toBe(2);
    expect(q.shadowMapSize).toBe(2048);
  });

  it("starts a known low-memory desktop with the medium graphics budget", () => {
    expect(renderQuality({ ...desktop, memoryGb: 4 }).tier).toBe("phone");
  });

  it("caps phones lower, and low-end phones lowest", () => {
    expect(startingPixelRatio(renderQuality(phone), phone)).toBe(1.25);
    expect(startingPixelRatio(renderQuality(lowPhone), lowPhone)).toBe(1);
    expect(renderQuality(phone).shadowMapSize).toBe(1024);
    expect(renderQuality(lowPhone).shadowMapSize).toBe(512);
  });

  it("never raises a screen's own ratio", () => {
    const old = { ...desktop, devicePixelRatio: 1 };
    expect(startingPixelRatio(renderQuality(old), old)).toBe(1);
  });

  it("treats unknown cores and memory as capable", () => {
    const unknown = { ...phone, cores: 0, memoryGb: 0 };
    expect(renderQuality(unknown).maxPixelRatio).toBe(1.25);
  });
});

describe("createFrameGovernor", () => {
  const run = (fps: number, seconds: number, start = 2, floor = 1): number[] => {
    const applied: number[] = [];
    const g = createFrameGovernor(start, floor, (pr) => applied.push(pr));
    for (let t = 0; t <= seconds * 1000; t += 1000 / fps) g.frame(t + 1);
    return applied;
  };

  it("leaves a smooth game alone", () => {
    expect(run(60, 20)).toEqual([]);
  });

  it("steps down while the frame rate stays low, then stops at the floor", () => {
    expect(run(25, 40)).toEqual([1.75, 1.5, 1.25, 1]);
  });

  it("waits out start-up and a single slow stretch", () => {
    expect(run(25, 7)).toEqual([]);
    expect(run(25, 10)).toEqual([]);
  });

  it("responds sooner to sustained slow rendering on a phone", () => {
    const applied: number[] = [];
    const g = createFrameGovernor(1.25, 0.75, (pr) => applied.push(pr), undefined, "phone");
    for (let t = 1; t < 5500; t += 40) g.frame(t);
    expect(applied).toEqual([]);
    for (let t = 5521; t < 7000; t += 40) g.frame(t);
    expect(applied).toEqual([1]);
  });

  it("ignores single long hitches", () => {
    const applied: number[] = [];
    const g = createFrameGovernor(2, 1, (pr) => applied.push(pr));
    let t = 1;
    for (let i = 0; i < 600; i++) {
      t += i % 120 === 0 ? 900 : 1000 / 60;
      g.frame(t);
    }
    expect(applied).toEqual([]);
  });
});

describe("frame-rate cap", () => {
  it("keeps automatic touch frame rates within the device budget", () => {
    expect(frameRateLimit("auto", desktop)).toBe(0);
    expect(frameRateLimit("auto", phone)).toBe(60);
    expect(frameRateLimit("auto", lowPhone)).toBe(30);
    expect(frameRateLimit(120, lowPhone)).toBe(120);
    expect(frameRateLimit(0, lowPhone)).toBe(0);
  });

  /** Frames drawn in `seconds` on a display refreshing at `hz` (with a little timestamp jitter) under `cap`. */
  const drawn = (hz: number, cap: number, seconds = 10): number => {
    const limiter = createFrameLimiter(cap);
    let count = 0;
    for (let i = 0; i < hz * seconds; i++) {
      const jitter = ((i * 7919) % 11) / 10 - 0.5;
      if (limiter.ready(1000 + (i * 1000) / hz + jitter)) count++;
    }
    return count / seconds;
  };

  it("draws every frame without a cap", () => {
    expect(drawn(144, 0)).toBe(144);
  });

  it("holds high-refresh displays close to the cap", () => {
    for (const [hz, cap] of [[144, 60], [240, 120], [120, 30], [165, 60]] as const) {
      expect(drawn(hz, cap)).toBeGreaterThan(cap * 0.93);
      expect(drawn(hz, cap)).toBeLessThanOrEqual(cap + 1);
    }
  });

  it("does not halve a display that already matches the cap", () => {
    expect(drawn(60, 60)).toBeGreaterThan(59);
  });

  it("restarts its schedule after a stall instead of drawing a burst", () => {
    const limiter = createFrameLimiter(60);
    expect(limiter.ready(0)).toBe(true);
    expect(limiter.ready(5000)).toBe(true);
    expect(limiter.ready(5007)).toBe(false);
  });

  it("keeps the governor from treating a low cap as a slow device", () => {
    const applied: number[] = [];
    const g = createFrameGovernor(2, 1, (pr) => applied.push(pr), () => governorMinFps(30));
    for (let t = 0; t <= 40_000; t += 1000 / 30) g.frame(t + 1);
    expect(applied).toEqual([]);
    expect(governorMinFps(0)).toBe(40);
    expect(governorMinFps(120)).toBe(40);
  });
});
