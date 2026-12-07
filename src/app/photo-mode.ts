import { PHOTO_LIMITS, type PhotoCamera, type PhotoCapture } from "../render";
import type { Messages } from "./i18n";
import type { Move } from "./input/actions";
import { setText, UI_FONT } from "./style";

/** The elevation of the isometric view, radians. */
export const ISO_PITCH = Math.atan(1 / Math.SQRT2);
const SIZE_DEFAULT = 16;
/** A narrow lens, so the view starts out looking like the isometric one. */
const FOV_DEFAULT = PHOTO_LIMITS.fovMin;
/** Where the camera glides to on opening: a wider lens, nearer the ground, looking out over the land. */
const START_PITCH = 0.21;
const START_FOV = 40;
const START_SIZE = 13;
/** The glide from the game's view to the starting view is slower than ordinary camera moves. */
const GLIDE_SECONDS = 1.4;
const GLIDE_SMOOTHING = 3.5;
/** How far the pivot may wander from the traveller, in world units. */
const PAN_RADIUS = 120;
/** Camera values ease toward their targets at this rate, per second. */
const SMOOTHING = 12;
const IDLE_SECONDS = 4;
const TOAST_SECONDS = 2.4;

interface Pose {
  yaw: number;
  pitch: number;
  size: number;
  fov: number;
  panX: number;
  panZ: number;
}

/** The game's own view: photo mode opens from here and returns here. */
const home = (): Pose => ({ yaw: 0, pitch: ISO_PITCH, size: SIZE_DEFAULT, fov: FOV_DEFAULT, panX: 0, panZ: 0 });
const start = (): Pose => ({ yaw: 0, pitch: START_PITCH, size: START_SIZE, fov: START_FOV, panX: 0, panZ: 0 });

/** Held-input from a gamepad, in the same ranges the game reads them. */
export interface PhotoPadInput {
  readonly pan: Move;
  readonly look: Move;
  /** -1 (out) to 1 (in). */
  readonly zoom: number;
}

export interface PhotoModeOptions {
  /** Whether photo mode may start now: no dialog, restoration or ride in progress. */
  canOpen(): boolean;
  /** Called as it opens, so held movement keys do not carry on. */
  onOpen(): void;
  /** Mute stays available while the other keys belong to the camera. */
  toggleMute(): void;
  /** A PNG of the next frame, or null if it could not be made. */
  capture(): Promise<PhotoCapture | null>;
  /** Start of the saved file's name. */
  fileStem(): string;
  /**
   * Saves the PNG straight into a folder (the desktop builds) and resolves with that folder's display name.
   * Without it, the browser downloads the file.
   */
  save?(name: string, blob: Blob): Promise<string | null>;
  messages(): Messages["photo"];
  /** Whether touch is the device in use, so the hint describes gestures. */
  touch(): boolean;
  /** A photo was saved: the game counts it. */
  onCaptured(landmarkId: string | undefined): void;
  /** Shows the camera's pitch, lens and so on in a corner, for sharing a view. */
  debug?: boolean;
}

export interface PhotoMode {
  /** True from the moment it opens until the camera has settled back. The traveller does not walk meanwhile. */
  readonly active: boolean;
  open(): void;
  /** Opens it if nothing else is going on: the camera button and the controller's stick click. */
  request(): void;
  /** Eases the camera home and hands control back. */
  close(): void;
  capture(): void;
  /** Steps the lens wider (+1) or narrower (-1). */
  lens(direction: number): void;
  update(dt: number, pad: PhotoPadInput | null): void;
  camera(): PhotoCamera | undefined;
}

const CSS = `
.photo-mode > *:not(canvas):not(.photo-ui){visibility:hidden !important}
.photo-ui{position:fixed;inset:0;pointer-events:none;z-index:30;display:none;font-family:${UI_FONT};color:#fff}
.photo-mode .photo-ui{display:block}
.photo-readout{position:absolute;top:12px;left:12px;font:12px/1.55 ui-monospace,Menlo,Consolas,monospace;white-space:pre;background:rgba(30,24,20,.72);padding:6px 10px;border-radius:8px}
.photo-open{position:fixed;bottom:56px;right:calc(26px + var(--corner-map-size,0px));width:34px;height:34px;box-sizing:border-box;padding:0;display:flex;align-items:center;justify-content:center;border-radius:50%;border:1px solid #2a242422;background:#fffaf0cc;color:#2a2424;cursor:pointer;pointer-events:auto}
.photo-open:hover{background:#fffaf0}
.photo-open[hidden]{display:none}
body:has(.map-zoom.alone) .photo-open{right:14px}
/* Touch controls carry their own photo button. */
.touch-device .photo-open{display:none}
@media (pointer:coarse){.photo-open{width:42px;height:42px;bottom:60px}}
.photo-mode canvas{touch-action:none}
.photo-flash{position:absolute;inset:0;background:#fff;opacity:0;transition:opacity .5s ease-out}
.photo-flash.on{opacity:.8;transition:none}
.photo-bar{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px;max-width:calc(100% - 24px);transition:opacity .7s}
.photo-bar.idle:not(:hover){opacity:0}
.photo-toast{min-height:20px;font-size:13px;text-shadow:0 1px 4px rgba(0,0,0,.6);opacity:0;transition:opacity .3s}
.photo-toast.on{opacity:1}
.photo-hint{font-size:12px;letter-spacing:.02em;text-align:center;background:rgba(30,24,20,.62);padding:6px 14px;border-radius:14px}
.photo-buttons{display:flex;gap:8px;pointer-events:auto}
.photo-buttons button{white-space:nowrap;font:inherit;font-size:13px;color:#fff;background:rgba(30,24,20,.72);border:1px solid rgba(255,255,255,.28);border-radius:16px;padding:8px 16px;cursor:pointer}
.photo-buttons button:hover{background:rgba(60,48,40,.85)}
.photo-buttons button.primary{background:#f2ede0;color:#2a201b;border-color:#f2ede0}
.photo-buttons button.primary:hover{background:#fff}
@media (pointer:coarse){.photo-buttons button{min-height:44px;font-size:14px}}
@media (max-height:440px){.photo-bar{bottom:10px;gap:6px}.photo-hint{font-size:11px;padding:4px 12px}}
`;

export function createPhotoMode(container: HTMLElement, options: PhotoModeOptions): PhotoMode {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const ui = document.createElement("div");
  ui.className = "photo-ui";
  const flash = document.createElement("div");
  flash.className = "photo-flash";
  const bar = document.createElement("div");
  bar.className = "photo-bar";
  const toast = document.createElement("div");
  toast.className = "photo-toast";
  toast.setAttribute("role", "status");
  const hint = document.createElement("div");
  hint.className = "photo-hint";
  const buttons = document.createElement("div");
  buttons.className = "photo-buttons";
  const makeButton = (className: string, onClick: () => void): HTMLButtonElement => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.tabIndex = -1;
    button.addEventListener("mousedown", (e) => e.preventDefault()); // keep keyboard focus off the buttons
    button.addEventListener("click", onClick);
    return button;
  };
  const shutter = makeButton("primary", () => capture());
  const traveller = makeButton("", () => (hidden = !hidden));
  const done = makeButton("", () => close());
  buttons.append(shutter, traveller, done);
  bar.append(toast, hint, buttons);
  ui.append(flash, bar);
  // The camera button that opens photo mode, above the map's zoom button.
  const openButton = document.createElement("button");
  openButton.type = "button";
  openButton.className = "photo-open";
  openButton.tabIndex = -1;
  openButton.hidden = true;
  openButton.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  openButton.addEventListener("mousedown", (e) => e.preventDefault());
  openButton.addEventListener("click", () => request());
  container.appendChild(openButton);
  // In debug mode, the pose in numbers, always shown, so a screenshot says how the view was made.
  const readout = options.debug ? document.createElement("div") : null;
  if (readout) {
    readout.className = "photo-readout";
    ui.append(readout);
  }
  container.appendChild(ui);

  let active = false;
  let closing = false;
  let hidden = false;
  /** Seconds left of the slow glide after opening. */
  let glide = 0;
  let idle = 0;
  let toastLeft = 0;
  let busy = false;
  const target = home();
  const cur = home();
  const held = new Set<string>();
  let drag: { id: number; pan: boolean; x: number; y: number } | null = null;

  const clampTarget = (): void => {
    target.pitch = Math.min(PHOTO_LIMITS.pitchMax, Math.max(PHOTO_LIMITS.pitchMin, target.pitch));
    target.size = Math.min(PHOTO_LIMITS.sizeMax, Math.max(PHOTO_LIMITS.sizeMin, target.size));
    target.fov = Math.min(PHOTO_LIMITS.fovMax, Math.max(PHOTO_LIMITS.fovMin, target.fov));
    const radius = Math.hypot(target.panX, target.panZ);
    if (radius > PAN_RADIUS) {
      target.panX *= PAN_RADIUS / radius;
      target.panZ *= PAN_RADIUS / radius;
    }
  };
  /** Ground directions of screen-right and screen-up for the camera as it is now. */
  const axes = (): { rx: number; rz: number; fx: number; fz: number } => {
    const azimuth = Math.PI / 4 + cur.yaw;
    return { rx: Math.cos(azimuth), rz: -Math.sin(azimuth), fx: -Math.sin(azimuth), fz: -Math.cos(azimuth) };
  };
  const say = (text: string): void => {
    setText(toast, text);
    toast.classList.add("on");
    toastLeft = TOAST_SECONDS;
  };
  const wake = (): void => {
    idle = 0;
    bar.classList.remove("idle");
  };

  function request(): void {
    if (!active && options.canOpen()) open();
  }

  function open(): void {
    if (active) return;
    Object.assign(cur, home());
    Object.assign(target, start());
    glide = GLIDE_SECONDS;
    hidden = false;
    held.clear();
    drag = null;
    touches.clear();
    pinch = null;
    active = true;
    closing = false;
    container.classList.add("photo-mode");
    wake();
    options.onOpen();
  }

  function close(): void {
    if (!active || closing) return;
    closing = true;
    drag = null;
    held.clear();
    container.classList.remove("photo-mode");
    Object.assign(target, home(), { yaw: Math.round(cur.yaw / (2 * Math.PI)) * 2 * Math.PI });
  }

  function capture(): void {
    if (!active || closing || busy) return;
    busy = true;
    wake();
    void options
      .capture()
      .then(async (photo) => {
        if (!photo) {
          say(options.messages().failed);
          return;
        }
        const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "").replace("T", "-");
        const stem = options.fileStem().replace(/[^\p{L}\p{N}._-]+/gu, "-");
        const name = `${stem}-${stamp}.png`;
        let folder: string | null = null;
        if (options.save) {
          folder = await options.save(name, photo.blob);
        } else {
          const url = URL.createObjectURL(photo.blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = name;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
        }
        flash.classList.add("on");
        requestAnimationFrame(() => requestAnimationFrame(() => flash.classList.remove("on")));
        const m = options.messages();
        say(folder ? m.savedIn(folder) : m.saved);
        options.onCaptured(photo.landmarkId);
      })
      .catch(() => say(options.messages().failed))
      .finally(() => {
        busy = false;
      });
  }

  // Capture phase, so while photo mode owns the keyboard nothing else (the options dialog, walking, acting) sees keys.
  window.addEventListener("keydown", (e) => {
    const from = e.target;
    if (from instanceof HTMLInputElement || from instanceof HTMLTextAreaElement || from instanceof HTMLSelectElement) return;
    if (!active) {
      if (e.code === "KeyP" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && options.canOpen()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        open();
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || /^F\d+$/.test(e.code)) return; // browser and desktop shortcuts keep working
    e.preventDefault();
    e.stopImmediatePropagation();
    if (closing) return;
    wake();
    if (e.repeat) {
      held.add(e.code);
      return;
    }
    switch (e.code) {
      case "Escape":
      case "KeyP":
        close();
        return;
      case "Enter":
      case "Space":
      case "KeyC":
        capture();
        return;
      case "KeyH":
        hidden = !hidden;
        return;
      case "KeyR":
        Object.assign(target, start(), { yaw: Math.round(cur.yaw / (2 * Math.PI)) * 2 * Math.PI });
        return;
      case "KeyN":
        options.toggleMute();
        return;
    }
    held.add(e.code);
  }, true);
  window.addEventListener("keyup", (e) => held.delete(e.code));
  window.addEventListener("blur", () => {
    held.clear();
    drag = null;
  });

  // Touch: one finger orbits, two fingers pinch to zoom and drag to move.
  const touches = new Map<number, { x: number; y: number }>();
  let pinch: { distance: number; x: number; y: number } | null = null;
  const pinchNow = (): { distance: number; x: number; y: number } => {
    const [a, b] = [...touches.values()] as [{ x: number; y: number }, { x: number; y: number }];
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  /** Grab the ground: it follows the pointer, so the pivot moves the other way. */
  const panBy = (dx: number, dy: number): void => {
    const perPixel = cur.size / Math.max(1, container.clientHeight);
    const { rx, rz, fx, fz } = axes();
    const ahead = (dy * perPixel) / Math.sin(cur.pitch);
    target.panX += -rx * dx * perPixel + fx * ahead;
    target.panZ += -rz * dx * perPixel + fz * ahead;
  };
  container.addEventListener("pointerdown", (e) => {
    if (!active || closing || !(e.target instanceof HTMLCanvasElement)) return;
    e.preventDefault();
    wake();
    e.target.setPointerCapture(e.pointerId);
    if (e.pointerType === "touch") {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        drag = null;
        pinch = pinchNow();
        return;
      }
      if (touches.size > 2) return;
    }
    drag = { id: e.pointerId, pan: e.button === 1 || e.button === 2 || e.shiftKey, x: e.clientX, y: e.clientY };
  });
  container.addEventListener("pointermove", (e) => {
    if (!active) return;
    wake();
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size === 2) {
      const now = pinchNow();
      target.size *= pinch.distance / Math.max(1, now.distance);
      panBy(now.x - pinch.x, now.y - pinch.y);
      pinch = now;
      clampTarget();
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.pan) panBy(dx, dy);
    else {
      target.yaw -= dx * 0.006;
      target.pitch += dy * 0.005;
    }
    clampTarget();
  });
  const release = (e: PointerEvent): void => {
    touches.delete(e.pointerId);
    if (pinch && touches.size < 2) {
      pinch = null;
      // The finger left behind carries on as an orbit, without a jump.
      const [id, rest] = [...touches.entries()][0] ?? [];
      drag = id === undefined || !rest ? null : { id, pan: false, x: rest.x, y: rest.y };
      return;
    }
    if (drag && drag.id === e.pointerId) drag = null;
  };
  container.addEventListener("pointerup", release);
  container.addEventListener("pointercancel", release);
  container.addEventListener("contextmenu", (e) => {
    if (active) e.preventDefault();
  });
  container.addEventListener("wheel", (e) => {
    if (!active) return;
    e.preventDefault();
    if (closing) return;
    wake();
    const lines = e.deltaMode === 1 ? 33 : 1;
    target.size *= Math.exp(Math.max(-120, Math.min(120, e.deltaY * lines)) * 0.0015);
    clampTarget();
  }, { passive: false });

  const key = (...codes: string[]): number => (codes.some((c) => held.has(c)) ? 1 : 0);

  return {
    get active() {
      return active;
    },
    open,
    request,
    close,
    capture,
    update(dt, pad) {
      openButton.hidden = active || !options.canOpen();
      if (!openButton.hidden) {
        const label = options.messages().open;
        if (openButton.title !== label) {
          openButton.title = label;
          openButton.setAttribute("aria-label", label);
        }
      }
      if (!active) return;
      const text = options.messages();
      setText(hint, options.touch() ? text.hintTouch : text.hint);
      setText(shutter, text.capture);
      setText(traveller, hidden ? text.showTraveller : text.hideTraveller);
      setText(done, text.exit);
      if (readout) {
        const deg = (rad: number): string => ((rad * 180) / Math.PI).toFixed(1);
        const distance = cur.size / (2 * Math.tan((cur.fov * Math.PI) / 360));
        setText(readout, [
          `pitch  ${deg(cur.pitch)}°`,
          `yaw    ${deg(cur.yaw)}°`,
          `lens   ${cur.fov.toFixed(1)}° fov`,
          `size   ${cur.size.toFixed(1)}  (distance ${distance.toFixed(1)})`,
          `pan    ${cur.panX.toFixed(1)}, ${cur.panZ.toFixed(1)}`,
        ].join("\n"));
      }
      if (toastLeft > 0 && (toastLeft -= dt) <= 0) toast.classList.remove("on");
      if (!closing) {
        if (!drag && held.size === 0 && !(pad && (pad.look.right || pad.look.up || pad.pan.right || pad.pan.up || pad.zoom))) {
          if ((idle += dt) > IDLE_SECONDS) bar.classList.add("idle");
        } else wake();
        const yaw = key("ArrowRight") - key("ArrowLeft") + (pad?.look.right ?? 0);
        const pitch = key("ArrowUp") - key("ArrowDown") + (pad?.look.up ?? 0);
        const zoom = key("Equal", "NumpadAdd", "PageUp") - key("Minus", "NumpadSubtract", "PageDown") + (pad?.zoom ?? 0);
        const lens = key("KeyQ") - key("KeyE");
        const right = key("KeyD") - key("KeyA") + (pad?.pan.right ?? 0);
        const ahead = key("KeyW") - key("KeyS") + (pad?.pan.up ?? 0);
        target.yaw -= yaw * 1.5 * dt;
        target.pitch += pitch * 0.9 * dt;
        target.size *= Math.exp(-zoom * 1.1 * dt);
        target.fov *= Math.exp(lens * 0.8 * dt);
        if (right !== 0 || ahead !== 0) {
          const { rx, rz, fx, fz } = axes();
          // Fast enough to cross the view in a second or two, and Shift for a long way.
          const speed = (6 + cur.size * 0.9) * (key("ShiftLeft", "ShiftRight") ? 3 : 1) * dt;
          target.panX += (rx * right + fx * ahead) * speed;
          target.panZ += (rz * right + fz * ahead) * speed;
        }
        clampTarget();
      }
      // The glide eases off to ordinary camera speed, so a drag during it is not sluggish.
      const rate = glide > 0 ? GLIDE_SMOOTHING + (SMOOTHING - GLIDE_SMOOTHING) * (1 - glide / GLIDE_SECONDS) ** 2 : SMOOTHING;
      glide = Math.max(0, glide - dt);
      const k = 1 - Math.exp(-rate * dt);
      cur.yaw += (target.yaw - cur.yaw) * k;
      cur.pitch += (target.pitch - cur.pitch) * k;
      cur.size += (target.size - cur.size) * k;
      cur.fov += (target.fov - cur.fov) * k;
      cur.panX += (target.panX - cur.panX) * k;
      cur.panZ += (target.panZ - cur.panZ) * k;
      if (closing && Math.abs(target.yaw - cur.yaw) < 0.003 && Math.abs(target.pitch - cur.pitch) < 0.003
          && Math.abs(target.size - cur.size) < 0.03 && Math.abs(target.fov - cur.fov) < 0.05 && Math.hypot(target.panX - cur.panX, target.panZ - cur.panZ) < 0.03) {
        active = false;
        closing = false;
      }
    },
    lens(direction) {
      if (!active || closing) return;
      wake();
      target.fov *= Math.exp(direction * 0.25);
      clampTarget();
    },
    camera() {
      return active ? { yaw: cur.yaw, pitch: cur.pitch, size: cur.size, fov: cur.fov, panX: cur.panX, panZ: cur.panZ, hideTraveller: hidden } : undefined;
    },
  };
}
