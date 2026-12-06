const fs = require("node:fs");
const path = require("node:path");

const FILE_NAME = "window-state.json";
const DEFAULT_SIZE = { width: 1280, height: 800 };
const MIN_SIZE = { width: 960, height: 600 };

const isInt = (v) => Number.isSafeInteger(v);

/** Reads a stored window state, keeping only well-formed fields. Anything damaged falls back to the defaults. */
function parseWindowState(json) {
  let raw;
  try {
    raw = JSON.parse(json);
  } catch {
    return { bounds: null, maximized: false, fullscreen: false };
  }
  const b = raw?.bounds;
  const bounds = b && [b.x, b.y, b.width, b.height].every(isInt) && b.width > 0 && b.height > 0
    ? { x: b.x, y: b.y, width: b.width, height: b.height }
    : null;
  return { bounds, maximized: raw?.maximized === true, fullscreen: raw?.fullscreen === true };
}

/**
 * The size and position to open at. A saved position is kept only while the window's centre is still on one of
 * the displays (a monitor may have been unplugged); the size is clamped to fit the largest display.
 */
function placeWindow(state, workAreas) {
  const largest = workAreas.reduce(
    (best, a) => (a.width * a.height > best.width * best.height ? a : best),
    { width: DEFAULT_SIZE.width, height: DEFAULT_SIZE.height },
  );
  const size = state.bounds ?? DEFAULT_SIZE;
  const width = Math.max(MIN_SIZE.width, Math.min(size.width, largest.width));
  const height = Math.max(MIN_SIZE.height, Math.min(size.height, largest.height));
  const placement = { width, height };
  const b = state.bounds;
  if (b) {
    const cx = b.x + width / 2;
    const cy = b.y + height / 2;
    const onScreen = workAreas.some((a) => cx >= a.x && cx < a.x + a.width && cy >= a.y && cy < a.y + a.height);
    if (onScreen) Object.assign(placement, { x: b.x, y: b.y });
  }
  return placement;
}

/** The window state file in the user data folder, written atomically. Device-local: Steam Cloud does not sync it. */
function createWindowStateFile(userData) {
  const filename = path.join(userData, FILE_NAME);
  let last = null;
  return {
    load() {
      try {
        const text = fs.readFileSync(filename, "utf8");
        last = text;
        return parseWindowState(text);
      } catch {
        return parseWindowState("null");
      }
    },
    save(state) {
      const text = JSON.stringify(state);
      if (text === last) return;
      try {
        fs.mkdirSync(userData, { recursive: true });
        const temporary = `${filename}.tmp`;
        fs.writeFileSync(temporary, text);
        fs.renameSync(temporary, filename);
        last = text;
      } catch (error) {
        console.warn("Could not save the window state.", error.message);
      }
    },
  };
}

module.exports = { MIN_SIZE, createWindowStateFile, parseWindowState, placeWindow };
