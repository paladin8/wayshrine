const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { savePhoto } = require("./photos.cjs");
const { MIN_SIZE, createWindowStateFile, parseWindowState, placeWindow } = require("./window-state.cjs");

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const temporaryFolder = (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "wayshrine-shell-test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
};

test("saves photos without overwriting and rejects bad names or data", (t) => {
  const folder = path.join(temporaryFolder(t), "Wayshrine");
  const first = savePhoto(folder, "wayshrine-moss-12-20261205-120000.png", PNG);
  const second = savePhoto(folder, "wayshrine-moss-12-20261205-120000.png", new Uint8Array(PNG).buffer);
  assert.equal(path.basename(first), "wayshrine-moss-12-20261205-120000.png");
  assert.equal(path.basename(second), "wayshrine-moss-12-20261205-120000 (2).png");
  assert.deepEqual(fs.readFileSync(second), PNG);
  assert.equal(path.basename(savePhoto(folder, "わび-1.png", PNG)), "わび-1.png");
  for (const name of ["../escape.png", "a/b.png", "photo.jpg", ".hidden.png", "", 7]) {
    assert.throws(() => savePhoto(folder, name, PNG), /Invalid photo name/);
  }
  assert.throws(() => savePhoto(folder, "x.png", Buffer.from("not a png")), /Invalid photo data/);
});

test("parses stored window state defensively", () => {
  assert.deepEqual(parseWindowState("{bad"), { bounds: null, maximized: false, fullscreen: false });
  assert.deepEqual(parseWindowState('{"bounds":{"x":1,"y":2,"width":0,"height":5},"fullscreen":"yes"}'), { bounds: null, maximized: false, fullscreen: false });
  assert.deepEqual(
    parseWindowState('{"bounds":{"x":-5,"y":20,"width":1600,"height":900},"maximized":true,"fullscreen":true}'),
    { bounds: { x: -5, y: 20, width: 1600, height: 900 }, maximized: true, fullscreen: true },
  );
});

test("places the window on a connected display at a size that fits", () => {
  const laptop = { x: 0, y: 0, width: 1440, height: 875 };
  const monitor = { x: 1440, y: 0, width: 2560, height: 1415 };
  assert.deepEqual(placeWindow(parseWindowState("null"), [laptop]), { width: 1280, height: 800 });
  const onMonitor = { bounds: { x: 1600, y: 100, width: 2000, height: 1200 }, maximized: false, fullscreen: false };
  assert.deepEqual(placeWindow(onMonitor, [laptop, monitor]), { width: 2000, height: 1200, x: 1600, y: 100 });
  // The monitor was unplugged: keep a fitting size and let the system choose where.
  assert.deepEqual(placeWindow(onMonitor, [laptop]), { width: 1440, height: 875 });
  const tiny = { bounds: { x: 10, y: 10, width: 200, height: 100 }, maximized: false, fullscreen: false };
  assert.deepEqual(placeWindow(tiny, [laptop]), { width: MIN_SIZE.width, height: MIN_SIZE.height, x: 10, y: 10 });
});

test("writes the window state atomically and reads it back", (t) => {
  const folder = temporaryFolder(t);
  const store = createWindowStateFile(folder);
  assert.deepEqual(store.load(), { bounds: null, maximized: false, fullscreen: false });
  const state = { bounds: { x: 40, y: 50, width: 1366, height: 768 }, maximized: false, fullscreen: true };
  store.save(state);
  assert.deepEqual(fs.readdirSync(folder), ["window-state.json"]);
  assert.deepEqual(createWindowStateFile(folder).load(), state);
});
