const { app, BrowserWindow, ipcMain, session, shell } = require("electron");
const path = require("path");
const fs = require("fs");

let mainWindow = null;
let pendingDownloadFilename = null;

function getStorageFilePath() {
  return path.join(app.getPath("userData"), "jp-ai-lipsync-storage.json");
}

function readStorageData() {
  try {
    const file = getStorageFilePath();
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, "utf-8"));
    }
  } catch (_) {}
  return {};
}

function writeStorageData(data) {
  try {
    const file = getStorageFilePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf-8");
  } catch (_) {}
}

function setupNetworkHeadersAndDownloads() {
  const ses = session.defaultSession;

  // Equivalent to Chrome Extension rules.json (Origin & Referer for NewportAI API & Alibaba Cloud OSS)
  ses.webRequest.onBeforeSendHeaders(
    {
      urls: [
        "*://*.newportai.com/*",
        "*://*.aliyuncs.com/*"
      ]
    },
    (details, callback) => {
      const headers = { ...details.requestHeaders };
      headers["Origin"] = "https://api.newportai.com";
      if (details.url.includes("aliyuncs.com")) {
        headers["Referer"] = "https://api.newportai.com/";
      } else {
        headers["Referer"] = "https://api.newportai.com/api-docs/lipsync";
      }
      callback({ requestHeaders: headers });
    }
  );

  // Native Windows Save-As dialog for Download MP4 button
  ses.on("will-download", (_event, item) => {
    if (pendingDownloadFilename) {
      try {
        const downloadsDir = app.getPath("downloads");
        if (typeof item.setSaveDialogOptions === "function") {
          item.setSaveDialogOptions({
            title: "Simpan Video Hasil Jp Ai LipSync",
            defaultPath: path.join(downloadsDir, pendingDownloadFilename),
            filters: [{ name: "MP4 Video", extensions: ["mp4"] }]
          });
        }
      } catch (_) {}
      pendingDownloadFilename = null;
    }
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 860,
    minWidth: 880,
    minHeight: 620,
    title: "Jp Ai LipSync",
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, "app", "index.html"));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });
}

ipcMain.handle("storage:get", (_event, keys) => {
  const store = readStorageData();
  if (!keys) return store;
  const result = {};
  if (Array.isArray(keys)) {
    keys.forEach((k) => {
      if (store[k] !== undefined) result[k] = store[k];
    });
  } else if (typeof keys === "string") {
    if (store[keys] !== undefined) result[keys] = store[keys];
  } else if (typeof keys === "object") {
    Object.keys(keys).forEach((k) => {
      result[k] = store[k] !== undefined ? store[k] : keys[k];
    });
  }
  return result;
});

ipcMain.handle("storage:set", (_event, items) => {
  const store = readStorageData();
  const changes = {};
  Object.keys(items || {}).forEach((k) => {
    const oldVal = store[k];
    store[k] = items[k];
    changes[k] = { oldValue: oldVal, newValue: items[k] };
  });
  writeStorageData(store);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("storage:changed", changes);
  }
  return true;
});

ipcMain.handle("storage:remove", (_event, keys) => {
  const store = readStorageData();
  const list = Array.isArray(keys) ? keys : [keys];
  const changes = {};
  list.forEach((k) => {
    if (store[k] !== undefined) {
      changes[k] = { oldValue: store[k], newValue: undefined };
      delete store[k];
    }
  });
  writeStorageData(store);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("storage:changed", changes);
  }
  return true;
});

ipcMain.handle("download:mp4", (_event, payload) => {
  if (mainWindow && !mainWindow.isDestroyed() && payload && payload.url) {
    pendingDownloadFilename = payload.filename || `jp-ai-lipsync-${Date.now()}.mp4`;
    mainWindow.webContents.downloadURL(payload.url);
    return { ok: true };
  }
  return { ok: false };
});

app.whenReady().then(() => {
  setupNetworkHeadersAndDownloads();
  createMainWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
