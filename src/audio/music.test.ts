import { describe, expect, it } from "vitest";
import { createMusic, type AudioPlayer } from "./music";

class FakePlayer implements AudioPlayer {
  volume = 1;
  currentTime = 0;
  loop = false;
  onended: (() => void) | null = null;
  playing = false;
  plays = 0;
  reject = false;
  constructor(readonly url: string) {}
  play() {
    this.plays++;
    if (this.reject) return Promise.reject(new Error("blocked"));
    this.playing = true;
    return Promise.resolve();
  }
  pause() {
    this.playing = false;
  }
}

const tracks = { a: { url: "a.mp3" }, b: { url: "b.mp3", loop: false } } as never;

function setup(opts: { release?: number; fade?: number; gain?: number } = {}) {
  const made: FakePlayer[] = [];
  const music = createMusic({
    tracks,
    fadeSeconds: opts.fade ?? 2,
    gain: opts.gain ?? 1,
    duckSeconds: 1,
    duckReleaseSeconds: opts.release,
    createPlayer: (url) => {
      const p = new FakePlayer(url);
      made.push(p);
      return p;
    },
  });
  return { music, made };
}

const run = (music: ReturnType<typeof setup>["music"], seconds: number) => {
  for (let t = 0; t < seconds; t += 0.1) music.update(0.1);
};
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("music", () => {
  it("plays nothing until unlocked", () => {
    const { music, made } = setup();
    music.setTrack("a" as never);
    run(music, 5);
    expect(made).toHaveLength(0);
  });

  it("starts the chosen track on unlock and fades it in to the master volume", () => {
    const { music, made } = setup();
    music.setVolume(0.6);
    music.setTrack("a" as never);
    music.unlock();
    expect(made).toHaveLength(1);
    expect(made[0]!.playing).toBe(true);
    expect(made[0]!.volume).toBe(0);
    run(music, 1);
    expect(made[0]!.volume).toBeGreaterThan(0.2);
    expect(made[0]!.volume).toBeLessThan(0.4);
    run(music, 2);
    expect(made[0]!.volume).toBeCloseTo(0.6);
  });

  it("starts immediately when a track is chosen after unlock", () => {
    const { music, made } = setup();
    music.unlock();
    expect(made).toHaveLength(0);
    music.setTrack("a" as never);
    expect(made).toHaveLength(1);
  });

  it("mutes without stopping playback, and restores", () => {
    const { music, made } = setup();
    music.setTrack("a" as never);
    music.unlock();
    run(music, 3);
    music.setMuted(true);
    expect(made[0]!.volume).toBe(0);
    expect(made[0]!.playing).toBe(true);
    music.setMuted(false);
    expect(made[0]!.volume).toBeGreaterThan(0);
  });

  it("clamps the volume", () => {
    const { music } = setup();
    music.setVolume(3);
    expect(music.status().volume).toBe(1);
    music.setVolume(-1);
    expect(music.status().volume).toBe(0);
  });

  it("crossfades to a new track and stops the old one", () => {
    const { music, made } = setup();
    music.setTrack("a" as never);
    music.unlock();
    run(music, 3);
    music.setTrack("b" as never);
    expect(made).toHaveLength(2);
    run(music, 0.5);
    expect(made[0]!.playing).toBe(true);
    expect(made[0]!.volume).toBeLessThan(0.5);
    expect(made[1]!.volume).toBeGreaterThan(0);
    run(music, 2);
    expect(made[0]!.playing).toBe(false);
    expect(made[1]!.volume).toBeCloseTo(0.5);
    expect(music.status().voices).toHaveLength(1);
  });

  it("stages a transition: fades the old track out, rests, then starts the new one from the top and fades it in", () => {
    const { music, made } = setup();
    const steps = (n: number) => { for (let i = 0; i < n; i++) music.update(0.1); };
    music.setTrack("a" as never);
    music.unlock();
    run(music, 3);
    music.setTrack("b" as never, { out: 1, gap: 0.5, in: 2 });
    expect(made).toHaveLength(1);
    steps(5); // 0.5 s: halfway out
    expect(made[0]!.volume).toBeCloseTo(0.25);
    steps(6); // 1.1 s: faded out and stopped, resting; the new track has not started
    expect(made[0]!.playing).toBe(false);
    expect(made).toHaveLength(1);
    expect(music.playbackTime("b" as never)).toBeNull();
    steps(5); // 1.6 s: started after the 0.5 s rest
    expect(made).toHaveLength(2);
    expect(made[1]!.volume).toBeLessThan(0.1);
    steps(10); // a second into its 2 s fade-in
    expect(made[1]!.volume).toBeGreaterThan(0.2);
    expect(made[1]!.volume).toBeLessThan(0.32);
    steps(12);
    expect(made[1]!.volume).toBeCloseTo(0.5);
    expect(music.status().voices.map(({ id }) => id)).toEqual(["b"]);
  });

  it("starts a staged transition after only the rest when nothing is playing", () => {
    const { music, made } = setup();
    music.unlock();
    music.setTrack("a" as never, { out: 4, gap: 0.5, in: 2 });
    expect(made).toHaveLength(0);
    run(music, 0.6);
    expect(made).toHaveLength(1);
  });

  it("cuts the old track before releasing the duck into the next one", () => {
    const { music, made } = setup();
    music.setTrack("a" as never);
    music.unlock();
    run(music, 3);
    music.setDuck(0);
    run(music, 1.1);
    expect(made[0]!.volume).toBe(0);

    music.setTrack("b" as never, 0.1, "cut");
    expect(made[0]!.playing).toBe(false);
    expect(music.status().voices.map(({ id }) => id)).toEqual(["b"]);
    music.setDuck(1);
    music.update(0.1);
    expect(made[1]!.volume).toBeGreaterThan(0);
  });

  it("ignores a request for the track already playing", () => {
    const { music, made } = setup();
    music.setTrack("a" as never);
    music.unlock();
    music.setTrack("a" as never);
    expect(made).toHaveLength(1);
  });

  it("enables native looping when a track starts", () => {
    const { music, made } = setup();
    music.setTrack("a" as never);
    music.unlock();
    expect(made[0]!.loop).toBe(true);
    expect(made[0]!.onended).toBeNull();
  });

  it("reports one-shot playback time, plays it once, and can return to the looping theme", () => {
    const { music, made } = setup();
    music.setTrack("a" as never);
    music.unlock();
    music.setTrack("b" as never, 0.8);
    const track = made[1]!;
    expect(track.loop).toBe(false);
    expect(music.playbackTime("b" as never)).toBeNull();
    track.currentTime = 12.32;
    expect(music.playbackTime("b" as never)).toBe(12.32);
    expect(music.playbackTime("a" as never)).toBeNull();
    track.onended?.();
    music.setTrack("b" as never);
    expect(made).toHaveLength(2);
    expect(music.playbackTime("b" as never)).toBeNull();
    music.setTrack("a" as never);
    expect(made[2]!.loop).toBe(true);
    expect(made[2]!.playing).toBe(true);
  });

  it("retries on the next gesture if the browser refuses autoplay", async () => {
    const { music, made } = setup();
    music.setTrack("a" as never);
    const origPlay = FakePlayer.prototype.play;
    FakePlayer.prototype.play = function () {
      (this as FakePlayer).reject = true;
      return origPlay.call(this);
    };
    music.unlock();
    await flush();
    FakePlayer.prototype.play = origPlay;
    expect(music.status().unlocked).toBe(false);
    music.unlock();
    await flush();
    expect(music.status().unlocked).toBe(true);
    expect(made).toHaveLength(2);
    expect(made[1]!.playing).toBe(true);
  });

  it("scales the volume by a fixed gain", () => {
    const { music, made } = setup({ gain: 0.5 });
    music.setVolume(0.8);
    music.setTrack("a" as never);
    music.unlock();
    run(music, 5);
    expect(made[0]!.volume).toBeCloseTo(0.4);
  });

  it("applies the output trim without changing the music slider value", () => {
    const made: FakePlayer[] = [];
    const music = createMusic({ tracks, fadeSeconds: 1, createPlayer: (u) => (made[made.length] = new FakePlayer(u)) });
    music.setVolume(0.5);
    music.setTrack("a" as never);
    music.unlock();
    run(music, 2);
    expect(music.status().volume).toBe(0.5);
    expect(made[0]!.volume).toBeCloseTo(0.125);
    music.setVolume(1);
    expect(made[0]!.volume).toBeCloseTo(0.25);
  });

  it("eases the music down and back up when ducked", () => {
    const { music, made } = setup();
    music.setVolume(1);
    music.setTrack("a" as never);
    music.unlock();
    run(music, 3);
    music.setDuck(0.2);
    run(music, 0.5);
    const mid = made[0]!.volume;
    expect(mid).toBeLessThan(1);
    expect(mid).toBeGreaterThan(0.2);
    run(music, 2);
    expect(made[0]!.volume).toBeCloseTo(0.2);
    music.setDuck(1);
    run(music, 2);
    expect(made[0]!.volume).toBeCloseTo(1);
  });

  it("crossfades over a custom duration when one is given", () => {
    const { music, made } = setup({ fade: 2 });
    music.setVolume(1);
    music.unlock();
    music.setTrack("a" as never);
    run(music, 3);
    music.setTrack("b" as never, 10);
    run(music, 5);
    // The old track leaves in 40% of the fade; the new one takes all of it.
    expect(made[0]!.volume).toBeCloseTo(0, 1);
    expect(made[1]!.volume).toBeCloseTo(0.5, 1);
  });

  it("fades the outgoing track out faster than the incoming one fades in", () => {
    const { music, made } = setup({ fade: 4 });
    music.setVolume(1);
    music.unlock();
    music.setTrack("a" as never);
    run(music, 5);
    music.setTrack("b" as never);
    run(music, 1.5);
    expect(made[0]!.volume).toBeLessThan(made[1]!.volume);
    run(music, 0.5);
    expect(made[0]!.playing).toBe(false);
    expect(made[1]!.playing).toBe(true);
  });

  it("can come back up from a duck more slowly than it goes down", () => {
    const { music, made } = setup({ release: 6 });
    music.setVolume(1);
    music.setTrack("a" as never);
    music.unlock();
    run(music, 3);
    music.setDuck(0);
    run(music, 1.2);
    expect(made[0]!.volume).toBeCloseTo(0);
    music.setDuck(1);
    run(music, 3);
    expect(made[0]!.volume).toBeCloseTo(0.5, 1);
    run(music, 3.5);
    expect(made[0]!.volume).toBeCloseTo(1);
  });
});
