const { app, BrowserWindow, Menu, dialog, net, protocol, screen } = require("electron");
const { createReadStream } = require("node:fs");
const { stat } = require("node:fs/promises");
const path = require("node:path");
const { Readable } = require("node:stream");
const { pathToFileURL } = require("node:url");
const { savePhoto } = require("./photos.cjs");
const { enableSteamOverlay, startSteam } = require("./steam.cjs");
const { MIN_SIZE, createWindowStateFile, placeWindow } = require("./window-state.cjs");

const SCHEME = "app";
const HOST = "wayshrine";
const AUDIO_TYPES = new Map([[".mp3", "audio/mpeg"], [".wav", "audio/wav"]]);

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
}]);

// Chromium's file fetch does not expose byte ranges to the custom scheme.
async function serveAudio(file, request, mime) {
  const { size } = await stat(file);
  const headers = new Headers({ "Content-Type": mime, "Accept-Ranges": "bytes" });
  const range = request.headers.get("range");
  if (!range || request.method === "HEAD") {
    headers.set("Content-Length", String(size));
    const body = request.method === "HEAD" ? null : Readable.toWeb(createReadStream(file));
    return new Response(body, { headers });
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
  const end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (!Number.isSafeInteger(start) || start > end) {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { headers, status: 416 });
  }

  headers.set("Content-Length", String(end - start + 1));
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  const body = Readable.toWeb(createReadStream(file, { start, end }));
  return new Response(body, { headers, status: 206 });
}

function handleGameFiles(request) {
  const url = new URL(request.url);
  if (url.host !== HOST) return new Response(null, { status: 404 });
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405 });
  }

  let requested;
  try {
    requested = decodeURIComponent(url.pathname.slice(1));
  } catch {
    return new Response(null, { status: 400 });
  }
  const root = path.join(process.resourcesPath, "dist");
  const file = path.resolve(root, requested || "index.html");
  const relative = path.relative(root, file);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative) || requested.includes("\0")) {
    return new Response(null, { status: 404 });
  }
  const audioType = AUDIO_TYPES.get(path.extname(file));
  const response = audioType
    ? serveAudio(file, request, audioType)
    : net.fetch(pathToFileURL(file).href, { method: request.method });
  return response.catch(() => new Response(null, { status: 404 }));
}

function isGameUrl(url) {
  const { protocol, host } = new URL(url);
  return protocol === `${SCHEME}:` && host === HOST;
}

/** Where photo mode saves on the desktop: a Wayshrine folder in the system Pictures folder. */
function photoFolder() {
  try {
    return path.join(app.getPath("pictures"), "Wayshrine");
  } catch {
    return path.join(app.getPath("userData"), "Photos");
  }
}

/** A folder as the player would name it: relative to their home folder when it is inside it. */
function displayFolder(folder) {
  const relative = path.relative(app.getPath("home"), folder);
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? relative : folder;
}

/**
 * The desktop builds have no menu bar, so the default menu's reload, developer tools and zoom shortcuts are gone.
 * macOS keeps a minimal menu: its app menu holds Quit (Cmd+Q), and text fields need the Edit menu for copy and paste.
 */
function installMenu() {
  if (process.platform !== "darwin") {
    Menu.setApplicationMenu(null);
    return;
  }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: "appMenu", submenu: [{ role: "about" }, { type: "separator" }, { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" }, { role: "quit" }] },
    { role: "editMenu", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    { role: "windowMenu", submenu: [{ role: "minimize" }, { role: "togglefullscreen" }] },
  ]));
}

function createWindow(steam, windowState) {
  const saved = windowState.load();
  const window = new BrowserWindow({
    ...placeWindow(saved, screen.getAllDisplays().map((display) => display.workArea)),
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    fullscreen: saved.fullscreen,
    backgroundColor: "#18171a",
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.cjs") },
  });
  if (saved.maximized && !saved.fullscreen) window.maximize();
  const rememberWindow = () => {
    if (window.isDestroyed() || window.isMinimized()) return;
    windowState.save({ bounds: window.getNormalBounds(), maximized: window.isMaximized(), fullscreen: window.isFullScreen() });
  };
  let rememberTimer;
  const rememberSoon = () => {
    clearTimeout(rememberTimer);
    rememberTimer = setTimeout(rememberWindow, 500);
  };
  for (const name of ["resize", "move", "maximize", "unmaximize"]) window.on(name, rememberSoon);
  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event, destination) => {
    if (!isGameUrl(destination)) event.preventDefault();
  });

  // Accept desktop commands only from this window's top-level game page.
  const fromGame = ({ senderFrame }) => senderFrame?.parent === null && isGameUrl(senderFrame.url);
  contents.ipc.handle("wayshrine:get-fullscreen", (event) => fromGame(event) && window.isFullScreen());
  contents.ipc.on("wayshrine:set-fullscreen", (event, fullscreen) => {
    if (fromGame(event) && typeof fullscreen === "boolean") window.setFullScreen(fullscreen);
  });
  contents.ipc.on("wayshrine:quit", (event) => {
    if (fromGame(event)) finishClose(true);
  });
  contents.ipc.handle("wayshrine:steam-saves", (event) => {
    if (!fromGame(event)) return null;
    if (!steam && (process.env.SteamAppId || process.env.SteamGameId || process.env.WAYSHRINE_STEAM_APP_ID)) {
      throw new Error("Steamworks could not initialize");
    }
    return steam?.save.read() ?? null;
  });
  contents.ipc.handle("wayshrine:steam-save", (event, snapshot) => {
    if (!fromGame(event)) return false;
    return steam?.save.write(snapshot) ?? false;
  });
  contents.ipc.handle("wayshrine:steam-seed-keyboard", (event, label, text) => {
    if (!fromGame(event) || typeof label !== "string" || typeof text !== "string") return null;
    return steam?.enterText(label.slice(0, 160), text.slice(0, 64)) ?? null;
  });
  contents.ipc.on("wayshrine:steam-achievements", (event, ids) => {
    if (fromGame(event)) steam?.awards.report(ids);
  });
  const sendFullscreen = (fullscreen) => {
    if (!contents.isDestroyed()) contents.send("wayshrine:fullscreen-changed", fullscreen);
  };
  window.on("enter-full-screen", () => {
    sendFullscreen(true);
    rememberWindow();
  });
  window.on("leave-full-screen", () => {
    sendFullscreen(false);
    rememberSoon();
  });
  contents.ipc.handle("wayshrine:save-photo", (event, name, data) => {
    if (!fromGame(event)) return null;
    const folder = photoFolder();
    savePhoto(folder, name, data);
    return displayFolder(folder);
  });
  contents.ipc.on("wayshrine:steam-language", (event) => {
    event.returnValue = fromGame(event) ? steam?.language ?? null : null;
  });
  contents.on("before-input-event", (event, input) => {
    if (input.key !== "F11" || input.type !== "keyDown") return;
    event.preventDefault();
    if (!input.isAutoRepeat) window.setFullScreen(!window.isFullScreen());
  });
  let closing = false;
  let canSave = false;
  let closeRequested = false;
  let quitAfterSave = false;

  function finishClose(quit) {
    closing = true;
    if (quit) app.quit();
    else window.close();
  }

  function saveBeforeClose(event, quit) {
    if (closing || !canSave) return;
    event.preventDefault();
    quitAfterSave ||= quit;
    if (closeRequested) return;
    closeRequested = true;
    contents.send("wayshrine:close-requested");
  }

  contents.ipc.on("wayshrine:close-ready", (event) => {
    if (fromGame(event)) canSave = true;
  });
  contents.ipc.on("wayshrine:close-result", async (event, failure) => {
    if (!fromGame(event) || !closeRequested || closing) return;
    if (failure === null) {
      finishClose(quitAfterSave);
      return;
    }
    const { message, stay, discard } = failure ?? {};
    if (![message, stay, discard].every((label) => typeof label === "string")) {
      closeRequested = false;
      quitAfterSave = false;
      return;
    }
    const { response } = await dialog.showMessageBox(window, {
      type: "warning",
      title: "Wayshrine",
      message,
      buttons: [stay, discard],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (response === 1 && !window.isDestroyed()) {
      finishClose(quitAfterSave);
      return;
    }
    closeRequested = false;
    quitAfterSave = false;
  });

  function clearCloseRequest() {
    canSave = false;
    closeRequested = false;
    quitAfterSave = false;
  }

  contents.on("did-start-navigation", (details) => {
    if (details.isMainFrame && !details.isSameDocument) clearCloseRequest();
  });
  contents.on("render-process-gone", clearCloseRequest);
  const beforeQuit = (event) => saveBeforeClose(event, true);
  app.on("before-quit", beforeQuit);
  window.once("closed", () => app.off("before-quit", beforeQuit));
  window.on("close", (event) => {
    clearTimeout(rememberTimer);
    rememberWindow();
    saveBeforeClose(event, false);
    if (!event.defaultPrevented) closing = true;
  });
  void window.loadURL(`${SCHEME}://${HOST}/`).catch((error) => {
    // Closing or replacing the startup page can cancel its load.
    if (closing || error.code === "ERR_ABORTED") return;
    console.error(error);
    app.exit(1);
  });
}

if (process.env.SteamAppId) enableSteamOverlay(process.resourcesPath);

void app.whenReady().then(() => {
  protocol.handle(SCHEME, handleGameFiles);
  installMenu();
  const windowState = createWindowStateFile(app.getPath("userData"));
  // Steam Auto-Cloud has no XDG config root, so on Linux its override maps to LinuxHome + ".config"; use that path
  // even when XDG_CONFIG_HOME points elsewhere.
  const steamSaveRoot = process.platform === "linux" ? path.join(app.getPath("home"), ".config", "Wayshrine") : app.getPath("userData");
  const steam = startSteam(steamSaveRoot, process.resourcesPath, require("./package.json").steamAppId);
  if (steam && !app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  app.on("second-instance", () => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window) createWindow(steam, windowState);
    else {
      if (window.isMinimized()) window.restore();
      window.focus();
    }
  });
  createWindow(steam, windowState);
});

// A game quits with its window on every platform, macOS included, so Steam sees it exit and syncs saves.
app.on("window-all-closed", () => app.quit());
