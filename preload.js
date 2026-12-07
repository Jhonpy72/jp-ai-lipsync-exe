const { contextBridge, ipcRenderer } = require("electron");

const changeListeners = [];

ipcRenderer.on("storage:changed", (_event, changes) => {
  changeListeners.forEach((fn) => {
    try {
      fn(changes, "local");
    } catch (_) {}
  });
});

contextBridge.exposeInMainWorld("chrome", {
  storage: {
    local: {
      get: (keys, callback) => {
        ipcRenderer.invoke("storage:get", keys).then((res) => {
          if (typeof callback === "function") callback(res);
        });
      },
      set: (items, callback) => {
        ipcRenderer.invoke("storage:set", items).then(() => {
          if (typeof callback === "function") callback();
        });
      },
      remove: (keys, callback) => {
        ipcRenderer.invoke("storage:remove", keys).then(() => {
          if (typeof callback === "function") callback();
        });
      }
    },
    onChanged: {
      addListener: (fn) => {
        if (typeof fn === "function") changeListeners.push(fn);
      }
    }
  },
  runtime: {
    sendMessage: (msg, callback) => {
      if (msg && msg.type === "DOWNLOAD_MP4") {
        ipcRenderer.invoke("download:mp4", msg).then((res) => {
          if (typeof callback === "function") callback(res);
        });
      }
    }
  }
});
