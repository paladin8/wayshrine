const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("wayshrineDesktop", {
  getFullscreen: () => ipcRenderer.invoke("wayshrine:get-fullscreen"),
  setFullscreen: (fullscreen) => ipcRenderer.send("wayshrine:set-fullscreen", fullscreen),
  onFullscreenChanged: (listener) => {
    const receive = (_event, fullscreen) => listener(fullscreen);
    ipcRenderer.on("wayshrine:fullscreen-changed", receive);
    return () => {
      ipcRenderer.removeListener("wayshrine:fullscreen-changed", receive);
    };
  },
  enterSeed: (label, text) => ipcRenderer.invoke("wayshrine:steam-seed-keyboard", label, text),
  quit: () => ipcRenderer.send("wayshrine:quit"),
  saveBeforeClose: (save) => {
    ipcRenderer.on("wayshrine:close-requested", async () => {
      const failure = await save();
      ipcRenderer.send("wayshrine:close-result", failure);
    });
    ipcRenderer.send("wayshrine:close-ready");
  },
  loadSteamSaves: () => ipcRenderer.invoke("wayshrine:steam-saves"),
  writeSteamSaves: (snapshot) => ipcRenderer.invoke("wayshrine:steam-save", snapshot),
  reportSteamAchievements: (ids) => ipcRenderer.send("wayshrine:steam-achievements", ids),
  /** Steam's language for this game ("english", "japanese"), or null outside Steam. */
  steamLanguage: () => ipcRenderer.sendSync("wayshrine:steam-language"),
  /** Saves a photo-mode PNG into the Pictures folder and resolves with the folder's display name. */
  savePhoto: (name, data) => ipcRenderer.invoke("wayshrine:save-photo", name, data),
});
