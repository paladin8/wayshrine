import { OUTPUT_GAIN } from "./mix";
import { TRACKS, type TrackId, type TrackInfo } from "./tracks";

/** The slice of HTMLAudioElement the manager uses, so tests can substitute a fake. */
export interface AudioPlayer {
  volume: number;
  currentTime: number;
  loop?: boolean;
  onended: ((event: Event) => unknown) | null;
  play(): Promise<void> | void;
  pause(): void;
}
export type PlayerFactory = (url: string) => AudioPlayer;

export interface MusicOptions {
  readonly tracks?: Readonly<Record<string, TrackInfo>>;
  readonly createPlayer?: PlayerFactory;
  /** Seconds to fade a track in or out when the track changes. */
  readonly fadeSeconds?: number;
  /**
   * Fixed attenuation under the player's volume setting. The tracks are mastered hot
   * (about -15 LUFS), so the slider's full range maps to a comfortable level.
   */
  readonly gain?: number;
  /** Seconds the music takes to move between ducked and normal level. */
  readonly duckSeconds?: number;
  /** Seconds the music takes to come back up after a duck (default: the same as `duckSeconds`). */
  readonly duckReleaseSeconds?: number;
}

/**
 * A track change in stages rather than a crossfade: the outgoing track fades out over `out` seconds, the music
 * rests for `gap` seconds, then the new track starts from its beginning and fades in over `in` seconds.
 */
export interface Transition {
  readonly out: number;
  readonly gap: number;
  readonly in: number;
}

export interface MusicStatus {
  readonly track: TrackId | null;
  /** True once a user gesture has allowed playback. */
  readonly unlocked: boolean;
  readonly muted: boolean;
  readonly volume: number;
  /** Current ducking multiplier in [0, 1] (1 = not ducked). */
  readonly duck: number;
  /** Tracks currently audible or fading, newest last. */
  readonly voices: ReadonlyArray<{ readonly id: string; readonly level: number }>;
}

export interface Music {
  /** Call from a user gesture (key, click): browsers block audio before one. */
  unlock(): void;
  /**
   * Switches tracks: a crossfade over `fade` seconds, or a staged `Transition`; with an optional cut for
   * outgoing voices that are already ducked.
   */
  setTrack(id: TrackId, fade?: number | Transition, outgoing?: "crossfade" | "cut"): void;
  /** Master volume in [0, 1]. */
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  /** Wants the music at this fraction of its level (e.g. under a stinger); 1 releases. Eased in `update`. */
  setDuck(level: number): void;
  /** Advances fades and ducking; call once per frame. */
  update(dtSeconds: number): void;
  /** Playback position in seconds once the selected track starts advancing. */
  playbackTime(id: TrackId): number | null;
  status(): MusicStatus;
}

interface Voice {
  readonly id: TrackId;
  readonly player: AudioPlayer;
  /** The track's own level relative to the others. */
  readonly trackGain: number;
  /** Fade level in [0, 1]. */
  level: number;
  target: 0 | 1;
}

/** The tracks are mastered loud, so the default mix adds another 0.5 multiplier. */
export const DEFAULT_GAIN = 0.5 * OUTPUT_GAIN;

const defaultFactory: PlayerFactory = (url) => {
  const audio = new Audio(url);
  audio.preload = "auto";
  return audio;
};

/** The outgoing track fades over this share of the fade time; the incoming one takes all of it. */
const FADE_OUT_SHARE = 0.4;

/**
 * Background music loops in the player and crossfades when the track changes.
 * Nothing plays until `unlock()`.
 */
export function createMusic(options: MusicOptions = {}): Music {
  const tracks = options.tracks ?? TRACKS;
  const createPlayer = options.createPlayer ?? defaultFactory;
  const defaultFade = options.fadeSeconds ?? 3;
  let inSeconds = defaultFade;
  let outSeconds = defaultFade * FADE_OUT_SHARE;
  /** Seconds until the selected track starts, during a staged transition's fade-out and rest. */
  let startIn: number | null = null;
  const gain = options.gain ?? DEFAULT_GAIN;
  const duckSeconds = options.duckSeconds ?? 0.8;
  const duckReleaseSeconds = options.duckReleaseSeconds ?? duckSeconds;

  let voices: Voice[] = [];
  let desired: TrackId | null = null;
  let unlocked = false;
  let muted = false;
  let volume = 0.5;
  let duck = 1;
  let duckTarget = 1;

  const apply = (v: Voice): void => {
    v.player.volume = muted ? 0 : volume * gain * v.trackGain * duck * v.level;
  };

  const start = (id: TrackId): void => {
    const info = tracks[id];
    if (!info) throw new Error(`unknown track: ${id}`);
    const player = createPlayer(info.url);
    player.loop = info.loop ?? true;
    const voice: Voice = { id, player, trackGain: info.gain ?? 1, level: 0, target: 1 };
    if (!player.loop) {
      player.onended = () => {
        voices = voices.filter((v) => v !== voice);
      };
    }
    apply(voice);
    voices.push(voice);
    // Autoplay can still be refused (e.g. the gesture was too old); retry on the next unlock().
    Promise.resolve(voice.player.play()).catch(() => {
      if (!voices.includes(voice)) return;
      voices = voices.filter((x) => x !== voice);
      unlocked = false;
    });
  };

  /** Fades out whatever is playing and starts the selected track, now or after `delay` seconds. */
  const begin = (delay = 0): void => {
    if (!unlocked || desired === null) return;
    for (const v of voices) v.target = 0;
    startIn = delay > 0 ? delay : null;
    if (startIn === null) start(desired);
  };

  return {
    unlock() {
      if (unlocked) return;
      unlocked = true;
      if (!voices.some((v) => v.id === desired && v.target === 1)) begin();
    },
    setTrack(id, fade, outgoing = "crossfade") {
      if (id === desired) return;
      if (outgoing === "cut") {
        for (const voice of voices) voice.player.pause();
        voices = [];
      }
      const staged = typeof fade === "object" ? fade : null;
      inSeconds = Math.max(0.1, staged ? staged.in : typeof fade === "number" ? fade : defaultFade);
      outSeconds = Math.max(0.1, staged ? staged.out : inSeconds * FADE_OUT_SHARE);
      desired = id;
      // A staged change waits for the loudest outgoing voice to fade out, then rests, before starting.
      const loudest = Math.max(0, ...voices.map((v) => v.level));
      begin(staged ? loudest * outSeconds + staged.gap : 0);
    },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, v));
      voices.forEach(apply);
    },
    setMuted(m) {
      muted = m;
      voices.forEach(apply);
    },
    setDuck(level) {
      duckTarget = Math.min(1, Math.max(0, level));
    },
    update(elapsed) {
      const dt = Math.max(0, elapsed);
      const delta = duckTarget - duck;
      const maxMove = dt / (delta > 0 ? duckReleaseSeconds : duckSeconds);
      duck = Math.abs(delta) <= maxMove ? duckTarget : duck + Math.sign(delta) * maxMove;
      if (startIn !== null) {
        startIn -= dt;
        if (startIn <= 0) {
          startIn = null;
          if (unlocked && desired !== null) start(desired);
        }
      }
      const step = dt / inSeconds;
      // In a crossfade the outgoing track leaves faster than the new one arrives, so the two overlap less.
      const outStep = dt / outSeconds;
      for (const v of voices) {
        v.level = v.target === 1 ? Math.min(1, v.level + step) : Math.max(0, v.level - outStep);
        apply(v);
      }
      for (const v of voices) {
        if (v.target === 0 && v.level === 0) {
          v.player.pause();
        }
      }
      voices = voices.filter((v) => !(v.target === 0 && v.level === 0));
    },
    playbackTime(id) {
      const playing = voices.find((v) => v.id === id && v.target === 1);
      const time = playing?.player.currentTime ?? 0;
      return time > 0 ? time : null;
    },
    status: () => ({
      track: desired,
      unlocked,
      muted,
      volume,
      duck,
      voices: voices.map((v) => ({ id: v.id, level: v.level })),
    }),
  };
}
