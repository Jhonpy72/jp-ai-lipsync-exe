// Desktop & Standalone Fallback Shim (Active only if preload/extension chrome API is absent)
if (typeof window.chrome === "undefined" || !window.chrome.storage) {
  const _listeners = [];
  window.chrome = {
    storage: {
      local: {
        get(keys, cb) {
          const res = {};
          const list = Array.isArray(keys) ? keys : typeof keys === "string" ? [keys] : Object.keys(keys || {});
          list.forEach((k) => {
            const raw = localStorage.getItem("jp_lipsync_" + k);
            if (raw !== null) {
              try { res[k] = JSON.parse(raw); } catch (_) { res[k] = raw; }
            }
          });
          if (cb) setTimeout(() => cb(res), 0);
        },
        set(items, cb) {
          const changes = {};
          Object.keys(items || {}).forEach((k) => {
            localStorage.setItem("jp_lipsync_" + k, JSON.stringify(items[k]));
            changes[k] = { newValue: items[k] };
          });
          _listeners.forEach((fn) => { try { fn(changes, "local"); } catch (_) {} });
          if (cb) setTimeout(() => cb(), 0);
        },
        remove(keys, cb) {
          const list = Array.isArray(keys) ? keys : [keys];
          list.forEach((k) => localStorage.removeItem("jp_lipsync_" + k));
          if (cb) setTimeout(() => cb(), 0);
        }
      },
      onChanged: {
        addListener(fn) { _listeners.push(fn); }
      }
    },
    runtime: {
      sendMessage(msg) {
        if (msg && msg.type === "DOWNLOAD_MP4" && msg.url) {
          const a = document.createElement("a");
          a.href = msg.url;
          a.download = msg.filename || ("jp-ai-lipsync-" + Date.now() + ".mp4");
          a.target = "_blank";
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
      }
    }
  };
}

// Jp Ai LipSync v2.8 — Full-Tab Direct Workspace + Smart Auto-Queue for Peak Traffic Free-Tier

const POLICY_URL = "https://api.newportai.com/api/file/v1/get_policy";
const UPLOAD_FINISH_URL = "https://api.newportai.com/api/file/v1/policy_upload_finish";
const SUBMIT_URL = "https://api.newportai.com/api/async/lipsync";
const POLL_URL = "https://api.newportai.com/api/getAsyncResult";

const PRICE_PER_SEC_BASE = 0.0075;

const state = {
  apiKey: "",
  savedKeys: [],
  videoFile: null,
  videoBlobUrl: "",
  uploadedVideoUrl: "",
  uploadedVideoWithKey: "",
  videoDuration: 0,

  audioFile: null,
  audioBlobUrl: "",
  uploadedAudioUrl: "",
  uploadedAudioWithKey: "",
  audioDuration: 0,

  outputVideoUrl: "",
  videoEnhance: 0,
  isProcessing: false,
  cancelRequested: false,
  jsonLog: {
    code: 0,
    message: "Ready — pilih Reference Media & Initial Audio lalu klik Run"
  }
};

const els = {
  btnToggleApiMenu: document.getElementById("btnToggleApiMenu"),
  apiDot: document.getElementById("apiDot"),
  btnQuickKeyStatus: document.getElementById("btnQuickKeyStatus"),
  manualApiMenu: document.getElementById("manualApiMenu"),
  apiSavedBadge: document.getElementById("apiSavedBadge"),
  btnCloseApiMenu: document.getElementById("btnCloseApiMenu"),
  inputManualApiKey: document.getElementById("inputManualApiKey"),
  btnShowHideKey: document.getElementById("btnShowHideKey"),
  savedKeysSection: document.getElementById("savedKeysSection"),
  savedKeysList: document.getElementById("savedKeysList"),
  btnSaveApiKey: document.getElementById("btnSaveApiKey"),
  btnClearApiKey: document.getElementById("btnClearApiKey"),

  toastBar: document.getElementById("toastBar"),

  // Video Upload & Player
  videoUploadStatus: document.getElementById("videoUploadStatus"),
  videoDropEmpty: document.getElementById("videoDropEmpty"),
  videoLoadedWrap: document.getElementById("videoLoadedWrap"),
  refVideo: document.getElementById("refVideo"),
  btnChangeVideo: document.getElementById("btnChangeVideo"),
  btnDeleteVideo: document.getElementById("btnDeleteVideo"),
  fileVideoInput: document.getElementById("fileVideoInput"),

  // Audio Upload & Player
  audioUploadStatus: document.getElementById("audioUploadStatus"),
  audioDropEmpty: document.getElementById("audioDropEmpty"),
  audioLoadedWrap: document.getElementById("audioLoadedWrap"),
  audioDashedBox: document.getElementById("audioDashedBox"),
  audioWaveIcon: document.getElementById("audioWaveIcon"),
  audioFileName: document.getElementById("audioFileName"),
  btnPlayAudio: document.getElementById("btnPlayAudio"),
  iconPlayAudio: document.getElementById("iconPlayAudio"),
  iconPauseAudio: document.getElementById("iconPauseAudio"),
  initAudio: document.getElementById("initAudio"),
  btnChangeAudio: document.getElementById("btnChangeAudio"),
  btnDeleteAudio: document.getElementById("btnDeleteAudio"),
  fileAudioInput: document.getElementById("fileAudioInput"),

  // Smart Audio Trim
  audioTrimBox: document.getElementById("audioTrimBox"),
  chkAutoTrimAudio: document.getElementById("chkAutoTrimAudio"),
  trimLabelText: document.getElementById("trimLabelText"),
  trimStartWrap: document.getElementById("trimStartWrap"),
  inputTrimStartSec: document.getElementById("inputTrimStartSec"),

  // Dimensions & Other Params
  paramWidth: document.getElementById("paramWidth"),
  paramHeight: document.getElementById("paramHeight"),
  btnToggleEnhance: document.getElementById("btnToggleEnhance"),
  enhanceChipText: document.getElementById("enhanceChipText"),

  // Bottom Buttons
  btnResetInputs: document.getElementById("btnResetInputs"),
  btnRun: document.getElementById("btnRun"),
  runBtnLabel: document.getElementById("runBtnLabel"),
  runCostText: document.getElementById("runCostText"),
  progressBarWrap: document.getElementById("progressBarWrap"),
  progressText: document.getElementById("progressText"),
  btnCancelJob: document.getElementById("btnCancelJob"),

  // Output
  outputLabel: document.getElementById("outputLabel"),
  btnDownloadMp4: document.getElementById("btnDownloadMp4"),
  queueAlertBox: document.getElementById("queueAlertBox"),
  queueAlertTitle: document.getElementById("queueAlertTitle"),
  queueAlertDesc: document.getElementById("queueAlertDesc"),
  errorAlertBox: document.getElementById("errorAlertBox"),
  errorAlertTitle: document.getElementById("errorAlertTitle"),
  errorAlertDesc: document.getElementById("errorAlertDesc"),
  panePreview: document.getElementById("panePreview"),
  outputEmptyPlaceholder: document.getElementById("outputEmptyPlaceholder"),
  outVideo: document.getElementById("outVideo"),
  outputOverlay: document.getElementById("outputOverlay"),
  overlayTitle: document.getElementById("overlayTitle"),
  overlaySub: document.getElementById("overlaySub"),

  // Compare Modal
  btnCompare: document.getElementById("btnCompare"),
  compareModal: document.getElementById("compareModal"),
  btnCloseCompare: document.getElementById("btnCloseCompare"),
  cmpRef: document.getElementById("cmpRef"),
  cmpOut: document.getElementById("cmpOut"),
  btnPlayBoth: document.getElementById("btnPlayBoth")
};

let toastTimer = null;
function showToast(text) {
  els.toastBar.textContent = text;
  els.toastBar.classList.remove("hidden");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toastBar.classList.add("hidden"), 3500);
}

function showQueueBanner(title, desc) {
  els.queueAlertTitle.textContent = title || "Menunggu Antrean Server (Auto-Queue)";
  els.queueAlertDesc.textContent = desc || "";
  els.queueAlertBox.classList.remove("hidden");
}

function clearQueueBanner() {
  els.queueAlertBox.classList.add("hidden");
}

function showErrorBanner(title, desc) {
  els.errorAlertTitle.textContent = title || "Proses LipSync Gagal";
  els.errorAlertDesc.textContent = desc || "";
  els.errorAlertBox.classList.remove("hidden");
}

function clearErrorBanner() {
  els.errorAlertBox.classList.add("hidden");
}

function setChipStatus(chipEl, mode, text) {
  if (!mode) {
    chipEl.classList.add("hidden");
    return;
  }
  chipEl.className = `upload-chip ${mode}`;
  chipEl.textContent = text;
  chipEl.classList.remove("hidden");
}

function maskKeyPreview(key) {
  if (!key) return "";
  const t = key.trim();
  if (t.length <= 8) return "••••••••";
  return `••••${t.slice(-4)}`;
}

function renderSavedKeysChips() {
  els.savedKeysList.innerHTML = "";
  if (!state.savedKeys || state.savedKeys.length === 0) {
    els.savedKeysSection.classList.add("hidden");
    return;
  }
  els.savedKeysSection.classList.remove("hidden");
  state.savedKeys.forEach((k, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const isActive = k === state.apiKey;
    btn.className = "saved-key-chip" + (isActive ? " active-key" : "");
    btn.textContent = `Key #${idx + 1} (${maskKeyPreview(k)})` + (isActive ? " ✓" : "");
    btn.addEventListener("click", () => {
      applySelectedKey(k);
    });
    els.savedKeysList.appendChild(btn);
  });
}

function applySelectedKey(newKey) {
  const clean = String(newKey || "").replace(/^Bearer\s+/i, "").trim();
  if (!clean) return;
  const changed = state.apiKey !== clean;
  state.apiKey = clean;
  if (!state.savedKeys.includes(clean)) {
    state.savedKeys.unshift(clean);
    state.savedKeys = state.savedKeys.slice(0, 8);
  }
  // If key changed, invalidate cached OSS upload URLs bound to another account so fresh upload runs cleanly
  if (changed) {
    if (state.uploadedVideoWithKey && state.uploadedVideoWithKey !== clean) {
      state.uploadedVideoUrl = "";
    }
    if (state.uploadedAudioWithKey && state.uploadedAudioWithKey !== clean) {
      state.uploadedAudioUrl = "";
    }
  }
  chrome.storage.local.set({
    manualNewportApiKey: clean,
    savedNewportApiKeys: state.savedKeys
  }, () => {
    updateApiKeyUI();
    showToast(`API Key aktif: ${maskKeyPreview(clean)}`);
    if (state.videoFile && !state.uploadedVideoUrl) triggerBackgroundPreUpload("video");
    if (state.audioFile && !state.uploadedAudioUrl && !shouldTrimAudioNow()) triggerBackgroundPreUpload("audio");
  });
}

function updateApiKeyUI() {
  const hasKey = Boolean(state.apiKey && state.apiKey.trim().length > 0);
  if (hasKey) {
    els.apiDot.classList.remove("unset");
    els.apiDot.classList.add("saved");
    els.apiSavedBadge.textContent = "Tersimpan";
    els.apiSavedBadge.classList.remove("badge-empty");
    els.apiSavedBadge.classList.add("badge-saved");
    els.btnQuickKeyStatus.textContent = `Key: Aktif (${maskKeyPreview(state.apiKey)})`;
    els.inputManualApiKey.value = state.apiKey;
  } else {
    els.apiDot.classList.add("unset");
    els.apiDot.classList.remove("saved");
    els.apiSavedBadge.textContent = "Belum Tersimpan";
    els.apiSavedBadge.classList.add("badge-empty");
    els.apiSavedBadge.classList.remove("badge-saved");
    els.btnQuickKeyStatus.textContent = "Key: Belum diisi";
    els.inputManualApiKey.value = "";
  }
  renderSavedKeysChips();
}

function openApiMenu(open) {
  const shouldOpen = typeof open === "boolean" ? open : els.manualApiMenu.classList.contains("hidden");
  els.manualApiMenu.classList.toggle("hidden", !shouldOpen);
  els.btnToggleApiMenu.classList.toggle("open", shouldOpen);
  if (shouldOpen) setTimeout(() => els.inputManualApiKey.focus(), 40);
}

els.btnToggleApiMenu.addEventListener("click", () => openApiMenu());
els.btnQuickKeyStatus.addEventListener("click", () => openApiMenu(true));
els.btnCloseApiMenu.addEventListener("click", () => openApiMenu(false));

els.btnShowHideKey.addEventListener("click", () => {
  const isPass = els.inputManualApiKey.type === "password";
  els.inputManualApiKey.type = isPass ? "text" : "password";
  els.btnShowHideKey.textContent = isPass ? "Sembunyikan" : "Lihat";
});

function saveManualKeyAction() {
  const raw = els.inputManualApiKey.value.replace(/^Bearer\s+/i, "").trim();
  if (!raw) {
    showToast("Masukkan API Key terlebih dahulu.");
    return;
  }
  applySelectedKey(raw);
  openApiMenu(false);
}

els.btnSaveApiKey.addEventListener("click", saveManualKeyAction);
els.inputManualApiKey.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    saveManualKeyAction();
  }
});

els.btnClearApiKey.addEventListener("click", () => {
  const removed = state.apiKey;
  state.savedKeys = state.savedKeys.filter((k) => k !== removed);
  state.apiKey = state.savedKeys[0] || "";
  els.inputManualApiKey.value = state.apiKey;
  chrome.storage.local.set({
    manualNewportApiKey: state.apiKey,
    savedNewportApiKeys: state.savedKeys
  }, () => {
    updateApiKeyUI();
    showToast("API Key dihapus.");
  });
});

function sanitizeFileName(originalName, fallbackExt) {
  const raw = String(originalName || `media.${fallbackExt}`).trim();
  const lastDot = raw.lastIndexOf(".");
  let base = lastDot > 0 ? raw.slice(0, lastDot) : raw;
  let ext = lastDot > 0 ? raw.slice(lastDot + 1).toLowerCase() : fallbackExt;
  base = base.replace(/[^a-zA-Z0-9_-]/g, "_").replace(/_+/g, "_").slice(0, 32) || "media";
  ext = ext.replace(/[^a-z0-9]/g, "") || fallbackExt;
  return `${Date.now()}_${base}.${ext}`;
}

async function uploadToOfficialCloud(fileObj, kindLabel = "media") {
  const defaultExt = kindLabel === "video" ? "mp4" : "mp3";
  const safeName = sanitizeFileName(fileObj.name, defaultExt);

  if (state.apiKey && state.apiKey.trim().length > 5) {
    try {
      const policyRes = await fetch(POLICY_URL, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${state.apiKey.trim()}`
        },
        body: JSON.stringify({ scene: "Dream-CN" })
      });
      const policyJson = await policyRes.json();

      if (policyRes.ok && policyJson.code === 0 && policyJson.data && policyJson.data.host) {
        const pd = policyJson.data;
        let hostUrl = String(pd.host).trim();
        if (!hostUrl.startsWith("http")) hostUrl = "https://" + hostUrl;
        hostUrl = hostUrl.replace(/^http:\/\//i, "https://");

        let finalKey = pd.key || `tmp/${safeName}`;
        let isExactKey = false;
        try {
          const decoded = JSON.parse(atob(pd.policy));
          if (Array.isArray(decoded.conditions)) {
            for (const cond of decoded.conditions) {
              if (Array.isArray(cond) && cond[0] === "eq" && cond[1] === "$key") {
                finalKey = cond[2];
                isExactKey = true;
              } else if (cond && typeof cond === "object" && typeof cond.key === "string") {
                finalKey = cond.key;
                isExactKey = true;
              }
            }
          }
        } catch (_) {}

        if (finalKey.includes("${filename}")) {
          finalKey = finalKey.replace("${filename}", safeName);
        } else if (!isExactKey) {
          if (!/\.[a-z0-9]{2,5}$/i.test(finalKey)) {
            finalKey = finalKey.replace(/\/?$/, "/") + safeName;
          }
        }

        const fd = new FormData();
        fd.append("policy", pd.policy);
        fd.append("OSSAccessKeyId", pd.OSSAccessKeyId);
        fd.append("signature", pd.signature);
        fd.append("key", finalKey);
        if (pd.callback) {
          fd.append("callback", pd.callback);
        } else {
          fd.append("success_action_status", "200");
        }
        if (pd["x-oss-security-token"]) {
          fd.append("x-oss-security-token", pd["x-oss-security-token"]);
        }
        fd.append("file", fileObj, safeName);

        const ossRes = await fetch(hostUrl, {
          method: "POST",
          body: fd
        });

        let ossJson = null;
        try {
          ossJson = await ossRes.json();
        } catch (_) {}

        if (ossRes.ok) {
          if (ossJson && ossJson.data && ossJson.data.url && String(ossJson.data.url).startsWith("http")) {
            return ossJson.data.url;
          }
          const reqId = (ossJson && ossJson.data && ossJson.data.reqId) || (ossJson && ossJson.reqId) || pd.reqId;
          if (reqId) {
            const finRes = await fetch(UPLOAD_FINISH_URL, {
              method: "POST",
              credentials: "include",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${state.apiKey.trim()}`
              },
              body: JSON.stringify({ reqId })
            });
            const finJson = await finRes.json();
            if (finRes.ok && finJson.code === 0 && finJson.data && finJson.data.url) {
              return finJson.data.url;
            }
          }
        }
      } else if (policyJson && (policyJson.code === 401 || policyJson.code === 10001 || /invalid.*key|unauthorized/i.test(policyJson.message || ""))) {
        throw new Error(`API Key ditolak (${policyJson.message || "Unauthorized"}). Periksa kembali API Key Anda.`);
      }
    } catch (err) {
      if (/API Key ditolak/i.test(err.message)) throw err;
    }
  }

  const cleanFile = new File([fileObj], safeName, {
    type: fileObj.type || (kindLabel === "video" ? "video/mp4" : "audio/mpeg")
  });

  try {
    const fdUguu = new FormData();
    fdUguu.append("files[]", cleanFile, safeName);
    const rU = await fetch("https://uguu.se/upload", { method: "POST", body: fdUguu });
    if (rU.ok) {
      const jU = await rU.json();
      if (jU && jU.files && jU.files[0] && jU.files[0].url) {
        return jU.files[0].url;
      }
    }
  } catch (_) {}

  try {
    const fdTmp = new FormData();
    fdTmp.append("file", cleanFile, safeName);
    const rT = await fetch("https://tmpfiles.org/api/v1/upload", { method: "POST", body: fdTmp });
    if (rT.ok) {
      const jT = await rT.json();
      if (jT && jT.data && jT.data.url) {
        return jT.data.url.replace("tmpfiles.org/", "tmpfiles.org/dl/").replace("http://", "https://");
      }
    }
  } catch (_) {}

  throw new Error("Gagal mengunggah file media ke server Cloud. Periksa koneksi internet & API Key Anda.");
}

async function trimAudioFileToWav(sourceFile, startSec, targetDurationSec) {
  const arrayBuf = await sourceFile.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuf = await ctx.decodeAudioData(arrayBuf);
    const sr = audioBuf.sampleRate;
    const safeStart = Math.max(0, Math.min(startSec || 0, Math.max(0, audioBuf.duration - 1)));
    const safeDur = Math.max(1, Math.min(targetDurationSec, audioBuf.duration - safeStart));

    const startSample = Math.floor(safeStart * sr);
    const numSamples = Math.floor(safeDur * sr);
    const numChannels = Math.min(2, audioBuf.numberOfChannels || 1);

    const bytesPerSample = 2;
    const blockAlign = numChannels * bytesPerSample;
    const dataSize = numSamples * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    function writeStr(offset, str) {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    }

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, sr * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, dataSize, true);

    const chanData = [];
    for (let c = 0; c < numChannels; c++) {
      chanData.push(audioBuf.getChannelData(c));
    }

    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      for (let c = 0; c < numChannels; c++) {
        let sample = chanData[c][startSample + i] || 0;
        sample = Math.max(-1, Math.min(1, sample));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }

    return new File([buffer], `trimmed_${Date.now()}.wav`, { type: "audio/wav" });
  } finally {
    ctx.close().catch(() => {});
  }
}

function shouldTrimAudioNow() {
  return (
    state.videoDuration > 0 &&
    state.audioDuration > state.videoDuration + 1.5 &&
    els.chkAutoTrimAudio &&
    els.chkAutoTrimAudio.checked
  );
}

function formatTimeShort(sec) {
  if (!isFinite(sec) || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function refreshTrimAndCostUI() {
  if (state.videoFile && state.audioFile && state.videoDuration > 0 && state.audioDuration > state.videoDuration + 1.5) {
    els.audioTrimBox.classList.remove("hidden");
    els.trimLabelText.textContent = `Potong otomatis audio (${formatTimeShort(state.audioDuration)}) mengikuti durasi video (${formatTimeShort(state.videoDuration)})`;
    els.trimStartWrap.classList.toggle("hidden", !els.chkAutoTrimAudio.checked);
  } else {
    els.audioTrimBox.classList.add("hidden");
  }

  let billableSec = 0;
  if (state.audioDuration > 0) {
    billableSec = shouldTrimAudioNow() ? state.videoDuration : state.audioDuration;
  } else if (state.videoDuration > 0) {
    billableSec = state.videoDuration;
  }

  if (billableSec > 0) {
    const estCost = billableSec * PRICE_PER_SEC_BASE;
    els.runCostText.textContent = `$${estCost.toFixed(4)}`;
  } else {
    els.runCostText.textContent = "";
  }
}

els.chkAutoTrimAudio.addEventListener("change", () => {
  state.uploadedAudioUrl = "";
  refreshTrimAndCostUI();
});
els.inputTrimStartSec.addEventListener("input", () => {
  state.uploadedAudioUrl = "";
});

async function triggerBackgroundPreUpload(kind) {
  if (!state.apiKey) return;
  const activeKeySnapshot = state.apiKey;
  if (kind === "video" && state.videoFile) {
    const currentFile = state.videoFile;
    setChipStatus(els.videoUploadStatus, "uploading", "Uploading...");
    try {
      const url = await uploadToOfficialCloud(currentFile, "video");
      if (state.videoFile === currentFile) {
        state.uploadedVideoUrl = url;
        state.uploadedVideoWithKey = activeKeySnapshot;
        setChipStatus(els.videoUploadStatus, "ready", "✓ Uploaded");
        renderJson();
      }
    } catch (_) {
      if (state.videoFile === currentFile) {
        setChipStatus(els.videoUploadStatus, "local", "Siap Upload saat Run");
      }
    }
  } else if (kind === "audio" && state.audioFile && !shouldTrimAudioNow()) {
    const currentFile = state.audioFile;
    setChipStatus(els.audioUploadStatus, "uploading", "Uploading...");
    try {
      const url = await uploadToOfficialCloud(currentFile, "audio");
      if (state.audioFile === currentFile) {
        state.uploadedAudioUrl = url;
        state.uploadedAudioWithKey = activeKeySnapshot;
        setChipStatus(els.audioUploadStatus, "ready", "✓ Uploaded");
        renderJson();
      }
    } catch (_) {
      if (state.audioFile === currentFile) {
        setChipStatus(els.audioUploadStatus, "local", "Siap Upload saat Run");
      }
    }
  }
}

// VIDEO UPLOAD HANDLERS
els.videoDropEmpty.addEventListener("click", () => els.fileVideoInput.click());
els.btnChangeVideo.addEventListener("click", () => els.fileVideoInput.click());

els.fileVideoInput.addEventListener("change", (e) => {
  const f = e.target.files && e.target.files[0];
  if (f) handleSelectVideoFile(f);
});

function handleSelectVideoFile(file) {
  clearErrorBanner();
  clearQueueBanner();
  if (state.videoBlobUrl) URL.revokeObjectURL(state.videoBlobUrl);
  state.videoFile = file;
  state.videoBlobUrl = URL.createObjectURL(file);
  state.uploadedVideoUrl = "";
  state.videoDuration = 0;

  els.refVideo.src = state.videoBlobUrl;
  els.videoDropEmpty.classList.add("hidden");
  els.videoLoadedWrap.classList.remove("hidden");

  if (state.apiKey) {
    triggerBackgroundPreUpload("video");
  } else {
    setChipStatus(els.videoUploadStatus, "local", file.name.slice(0, 20));
  }
  renderJson();
}

els.refVideo.addEventListener("loadedmetadata", () => {
  state.videoDuration = els.refVideo.duration || 0;
  refreshTrimAndCostUI();
});

function deleteVideoAction() {
  if (state.videoBlobUrl) URL.revokeObjectURL(state.videoBlobUrl);
  state.videoBlobUrl = "";
  state.videoFile = null;
  state.uploadedVideoUrl = "";
  state.videoDuration = 0;
  els.fileVideoInput.value = "";
  els.refVideo.pause();
  els.refVideo.removeAttribute("src");
  els.refVideo.load();
  els.videoLoadedWrap.classList.add("hidden");
  els.videoDropEmpty.classList.remove("hidden");
  setChipStatus(els.videoUploadStatus, null, "");
  refreshTrimAndCostUI();
  renderJson();
}

els.btnDeleteVideo.addEventListener("click", deleteVideoAction);

[els.videoDropEmpty, els.videoLoadedWrap].forEach((zone) => {
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    els.videoDropEmpty.classList.add("drag-over");
  });
  zone.addEventListener("dragleave", () => els.videoDropEmpty.classList.remove("drag-over"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    els.videoDropEmpty.classList.remove("drag-over");
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && f.type.startsWith("video/")) handleSelectVideoFile(f);
  });
});

// AUDIO UPLOAD & PLAYER HANDLERS
els.audioDropEmpty.addEventListener("click", () => els.fileAudioInput.click());
els.btnChangeAudio.addEventListener("click", () => els.fileAudioInput.click());

els.fileAudioInput.addEventListener("change", (e) => {
  const f = e.target.files && e.target.files[0];
  if (f) handleSelectAudioFile(f);
});

function handleSelectAudioFile(file) {
  clearErrorBanner();
  clearQueueBanner();
  els.initAudio.pause();
  if (state.audioBlobUrl) URL.revokeObjectURL(state.audioBlobUrl);
  state.audioFile = file;
  state.audioBlobUrl = URL.createObjectURL(file);
  state.uploadedAudioUrl = "";
  state.audioDuration = 0;

  els.initAudio.src = state.audioBlobUrl;
  els.audioFileName.textContent = file.name;
  els.audioDropEmpty.classList.add("hidden");
  els.audioLoadedWrap.classList.remove("hidden");
  setChipStatus(els.audioUploadStatus, "local", "Memeriksa durasi...");
  renderJson();
}

els.initAudio.addEventListener("loadedmetadata", () => {
  state.audioDuration = els.initAudio.duration || 0;
  refreshTrimAndCostUI();
  if (state.apiKey && !shouldTrimAudioNow()) {
    triggerBackgroundPreUpload("audio");
  } else {
    setChipStatus(
      els.audioUploadStatus,
      "ready",
      shouldTrimAudioNow() ? "✓ Auto-Trim Aktif" : `${formatTimeShort(state.audioDuration)}`
    );
  }
});

function deleteAudioAction() {
  els.initAudio.pause();
  if (state.audioBlobUrl) URL.revokeObjectURL(state.audioBlobUrl);
  state.audioBlobUrl = "";
  state.audioFile = null;
  state.uploadedAudioUrl = "";
  state.audioDuration = 0;
  els.fileAudioInput.value = "";
  els.initAudio.removeAttribute("src");
  els.audioLoadedWrap.classList.add("hidden");
  els.audioDropEmpty.classList.remove("hidden");
  els.audioTrimBox.classList.add("hidden");
  setChipStatus(els.audioUploadStatus, null, "");
  refreshTrimAndCostUI();
  renderJson();
}

els.btnDeleteAudio.addEventListener("click", deleteAudioAction);

[els.audioDropEmpty, els.audioDashedBox].forEach((zone) => {
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    els.audioDropEmpty.classList.add("drag-over");
  });
  zone.addEventListener("dragleave", () => els.audioDropEmpty.classList.remove("drag-over"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    els.audioDropEmpty.classList.remove("drag-over");
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && (f.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg)$/i.test(f.name))) {
      handleSelectAudioFile(f);
    }
  });
});

els.btnPlayAudio.addEventListener("click", () => {
  if (!els.initAudio.src) return;
  if (els.initAudio.paused) {
    els.initAudio.play().catch(() => {});
  } else {
    els.initAudio.pause();
  }
});

els.initAudio.addEventListener("play", () => {
  els.iconPlayAudio.classList.add("hidden");
  els.iconPauseAudio.classList.remove("hidden");
  els.audioWaveIcon.classList.add("playing");
});
els.initAudio.addEventListener("pause", () => {
  els.iconPlayAudio.classList.remove("hidden");
  els.iconPauseAudio.classList.add("hidden");
  els.audioWaveIcon.classList.remove("playing");
});
els.initAudio.addEventListener("ended", () => {
  els.iconPlayAudio.classList.remove("hidden");
  els.iconPauseAudio.classList.add("hidden");
  els.audioWaveIcon.classList.remove("playing");
});

function buildVideoParamsObject() {
  return {
    video_width: Math.max(0, parseInt(els.paramWidth.value, 10) || 0),
    video_height: Math.max(0, parseInt(els.paramHeight.value, 10) || 0),
    video_enhance: state.videoEnhance
  };
}

function updateEnhanceUI() {
  els.enhanceChipText.textContent = `video_enhance: ${state.videoEnhance}`;
  els.btnToggleEnhance.classList.toggle("active-enhance", state.videoEnhance === 1);
  if (chrome && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ lipsyncEnhance: state.videoEnhance });
  }
}

els.btnToggleEnhance.addEventListener("click", () => {
  state.videoEnhance = state.videoEnhance === 1 ? 0 : 1;
  updateEnhanceUI();
  renderJson();
});

[els.paramWidth, els.paramHeight].forEach((inp) => {
  inp.addEventListener("input", renderJson);
});

els.btnResetInputs.addEventListener("click", () => {
  clearErrorBanner();
  clearQueueBanner();
  deleteVideoAction();
  deleteAudioAction();
  els.paramWidth.value = 0;
  els.paramHeight.value = 0;
  state.videoEnhance = 0;
  updateEnhanceUI();
  renderJson();
  showToast("Input dikembalikan ke pengaturan awal.");
});

els.btnCancelJob.addEventListener("click", () => {
  state.cancelRequested = true;
  showToast("Membatalkan antrean...");
});

function renderJson() {
  // Preview-only mode (JSON button & pane removed)
}

function setBusy(busy, title = "", sub = "") {
  state.isProcessing = busy;
  els.btnRun.disabled = busy;
  els.runBtnLabel.textContent = busy ? "Running..." : "Run";

  if (busy) {
    els.progressBarWrap.classList.remove("hidden");
    els.progressText.textContent = title;
    els.outputOverlay.classList.remove("hidden");
    els.overlayTitle.textContent = title;
    els.overlaySub.textContent = sub;
  } else {
    els.progressBarWrap.classList.add("hidden");
    els.outputOverlay.classList.add("hidden");
  }
}

function isServerBusyOrQueueError(msg, httpStatus, code) {
  const m = String(msg || "");
  return (
    httpStatus === 429 ||
    httpStatus === 503 ||
    httpStatus === 502 ||
    code === 429 ||
    /service busy|free-tier|queued|peak traffic|too many|rate limit|busy|try again|concurren/i.test(m)
  );
}

function explainServerError(rawMessage, code) {
  const m = String(rawMessage || "");
  if (/balance|credit|insufficient|quota|money|point/i.test(m)) {
    return `Saldo kredit API pada Key (${maskKeyPreview(state.apiKey)}) tidak mencukupi (${m}). Silakan ganti ke API Key lain pada Menu API Key.`;
  }
  if (/face|detect|avatar|person/i.test(m)) {
    return `Wajah tidak terdeteksi jelas di dalam video (${m}). Pastikan wajah subjek menghadap kamera dan terlihat jelas sejak detik awal.`;
  }
  if (/10192|illegal param|param/i.test(m) || code === 10192) {
    return `Parameter ditolak oleh server (${m}). Pastikan Video width & height bernilai 0 atau ukuran piksel standar.`;
  }
  return m || "Terjadi kendala saat memproses tugas di server.";
}

async function sleepInterruptible(ms) {
  const step = 250;
  let elapsed = 0;
  while (elapsed < ms) {
    if (state.cancelRequested) throw new Error("Proses dibatalkan oleh pengguna.");
    await new Promise((r) => setTimeout(r, Math.min(step, ms - elapsed)));
    elapsed += step;
  }
}

// RUN LIPSYNC JOB WITH SMART AUTO-QUEUE FOR FREE-TIER PEAK TRAFFIC
els.btnRun.addEventListener("click", async () => {
  if (state.isProcessing) return;
  state.cancelRequested = false;
  clearErrorBanner();
  clearQueueBanner();

  if (!state.apiKey && els.inputManualApiKey.value.trim()) {
    applySelectedKey(els.inputManualApiKey.value);
  }

  if (!state.apiKey) {
    openApiMenu(true);
    showToast("Masukkan API Key terlebih dahulu lalu klik Simpan API Key.");
    return;
  }

  if (!state.videoFile && !state.uploadedVideoUrl) {
    showToast("Upload Reference Media (video wajah) terlebih dahulu.");
    return;
  }

  if (!state.audioFile && !state.uploadedAudioUrl) {
    showToast("Upload Initial Audio (MP3/WAV) terlebih dahulu.");
    return;
  }

  try {
    let finalVideoUrl = state.uploadedVideoUrl;
    if (!finalVideoUrl) {
      setBusy(true, "Mengunggah Video...", state.videoFile.name);
      setChipStatus(els.videoUploadStatus, "uploading", "Uploading...");
      finalVideoUrl = await uploadToOfficialCloud(state.videoFile, "video");
      state.uploadedVideoUrl = finalVideoUrl;
      state.uploadedVideoWithKey = state.apiKey;
      setChipStatus(els.videoUploadStatus, "ready", "✓ Uploaded");
    }

    let finalAudioUrl = state.uploadedAudioUrl;
    if (!finalAudioUrl) {
      let audioToUpload = state.audioFile;
      if (shouldTrimAudioNow()) {
        const startOffset = Math.max(0, parseFloat(els.inputTrimStartSec.value) || 0);
        setBusy(true, "Menyesuaikan durasi audio ke video...", `Memotong ${formatTimeShort(state.videoDuration)} mulai detik ke-${startOffset}`);
        audioToUpload = await trimAudioFileToWav(state.audioFile, startOffset, state.videoDuration);
      }

      setBusy(true, "Mengunggah Audio...", audioToUpload.name);
      setChipStatus(els.audioUploadStatus, "uploading", "Uploading...");
      finalAudioUrl = await uploadToOfficialCloud(audioToUpload, "audio");
      state.uploadedAudioUrl = finalAudioUrl;
      state.uploadedAudioWithKey = state.apiKey;
      setChipStatus(els.audioUploadStatus, "ready", "✓ Uploaded");
    }

    const payload = {
      srcVideoUrl: finalVideoUrl,
      audioUrl: finalAudioUrl,
      videoParams: buildVideoParamsObject()
    };

    // Smart Auto-Queue Submission Loop (Handles "Service busy. Free-tier requests may be queued during peak traffic")
    let taskId = "";
    const maxSubmitRetries = 50; // Up to ~5 minutes automatic queue waiting
    for (let qAttempt = 1; qAttempt <= maxSubmitRetries; qAttempt++) {
      if (state.cancelRequested) throw new Error("Proses antrean dibatalkan oleh pengguna.");

      if (qAttempt === 1) {
        setBusy(true, "Mengirim tugas LipSync...", "POST /api/async/lipsync");
      } else {
        setBusy(
          true,
          `Mengantre slot server Free-tier (Percobaan #${qAttempt})...`,
          "Otomatis mencoba kembali setiap 6 detik hingga slot GPU terbuka"
        );
      }

      const submitRes = await fetch(SUBMIT_URL, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${state.apiKey.trim()}`
        },
        body: JSON.stringify(payload)
      });

      let submitJson = {};
      try {
        submitJson = await submitRes.json();
      } catch (_) {}

      state.jsonLog = submitJson;
      renderJson();

      const extractedTaskId =
        (submitJson && submitJson.data && (submitJson.data.taskId || submitJson.data.task_id)) ||
        submitJson.taskId ||
        "";

      // If server returned a taskId (even alongside a queue notice), accept it and start polling!
      if (extractedTaskId) {
        taskId = extractedTaskId;
        clearQueueBanner();
        break;
      }

      const errMsg = submitJson.message || submitJson.msg || "";
      if (isServerBusyOrQueueError(errMsg, submitRes.status, submitJson.code) && qAttempt < maxSubmitRetries) {
        showQueueBanner(
          `Server Sedang Padat — Mengantre Otomatis (Percobaan #${qAttempt}/${maxSubmitRetries})`,
          `Server NewportAI membatasi antrean akun Free-tier (${maskKeyPreview(state.apiKey)}) pada jam sibuk ("${errMsg}"). Jangan tutup tab ini — ekstensi otomatis mengirim ulang setiap 6 detik sampai masuk antrean! (Atau ganti ke API Key berbayar Anda seperti ••••4fb6 di Menu API Key agar langsung diproses tanpa antre).`
        );
        await sleepInterruptible(6000);
        continue;
      }

      throw new Error(explainServerError(errMsg, submitJson.code));
    }

    if (!taskId) {
      throw new Error("Server masih penuh setelah batas waktu antrean. Silakan coba lagi atau gunakan API Key akun yang sudah top-up.");
    }

    els.outputLabel.textContent = `Task: ${String(taskId).slice(0, 12)}...`;

    // Poll /api/getAsyncResult with resilience against temporary busy/queued responses
    for (let attempt = 1; attempt <= 240; attempt++) {
      await sleepInterruptible(3500);

      let pollRes;
      let pollJson = {};
      try {
        pollRes = await fetch(POLL_URL, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${state.apiKey.trim()}`
          },
          body: JSON.stringify({ taskId })
        });
        pollJson = await pollRes.json();
      } catch (_) {
        // Temporary network glitch during polling — keep polling
        continue;
      }

      state.jsonLog = pollJson;
      renderJson();

      if (pollJson.code !== undefined && pollJson.code !== 0) {
        const pollMsg = pollJson.message || pollJson.msg || "";
        if (isServerBusyOrQueueError(pollMsg, pollRes ? pollRes.status : 200, pollJson.code)) {
          setBusy(true, `Menunggu giliran antrean Free-tier (${Math.round(attempt * 3.5)}s)...`, `Task ID: ${String(taskId).slice(0, 14)}`);
          continue;
        }
        throw new Error(explainServerError(pollMsg, pollJson.code));
      }

      const d = pollJson.data || {};
      const taskObj = d.task || d;
      const status = Number(taskObj.status !== undefined ? taskObj.status : d.status || 0);

      const statusText =
        status === 1
          ? "Dalam antrean server..."
          : status === 2
          ? "Merender gerakan bibir AI..."
          : "Memeriksa hasil...";

      setBusy(true, `${statusText} (${Math.round(attempt * 3.5)}s)`, `Task ID: ${String(taskId).slice(0, 14)}`);

      const resultVideoUrl =
        (Array.isArray(d.videos) && d.videos[0] && (d.videos[0].videoUrl || d.videos[0].url)) ||
        d.videoUrl ||
        (d.output && d.output.video_url) ||
        "";

      if (status === 3 || resultVideoUrl) {
        if (!resultVideoUrl) {
          throw new Error("Status selesai namun URL video tidak ditemukan.");
        }
        clearQueueBanner();
        clearErrorBanner();
        state.outputVideoUrl = resultVideoUrl;
        els.outputEmptyPlaceholder.classList.add("hidden");
        els.outVideo.src = resultVideoUrl;
        els.outVideo.classList.remove("hidden");
        els.outVideo.play().catch(() => {});
        els.outputLabel.textContent = "Example 01 (Completed)";
        els.btnDownloadMp4.classList.remove("hidden");
        setBusy(false);
        showToast("LipSync selesai! Video berhasil dibuat.");
        return;
      }

      if (status === 4 || status === -1 || status > 3) {
        const rawReason =
          taskObj.reason || taskObj.errorMsg || taskObj.failReason || taskObj.message || d.reason || pollJson.message || `Task gagal di server (status ${status}).`;
        throw new Error(explainServerError(rawReason, pollJson.code));
      }
    }

    throw new Error("Waktu tunggu habis (timeout).");
  } catch (err) {
    setBusy(false);
    clearQueueBanner();
    state.jsonLog = { ...(state.jsonLog || {}), clientError: err.message };
    renderJson();
    showErrorBanner("Proses LipSync Terhenti", err.message);
    showToast("Proses dihentikan — lihat keterangan pada kartu Output.");
  }
});

// Download Output MP4
els.btnDownloadMp4.addEventListener("click", () => {
  if (!state.outputVideoUrl) return;
  const filename = `jp-ai-lipsync-${Date.now()}.mp4`;
  chrome.runtime.sendMessage({
    type: "DOWNLOAD_MP4",
    url: state.outputVideoUrl,
    filename
  });
});

// Compare Modal
els.btnCompare.addEventListener("click", () => {
  if (els.refVideo.currentSrc) els.cmpRef.src = els.refVideo.currentSrc;
  if (els.outVideo.currentSrc) els.cmpOut.src = els.outVideo.currentSrc;
  els.compareModal.classList.remove("hidden");
});

els.btnCloseCompare.addEventListener("click", () => {
  els.cmpRef.pause();
  els.cmpOut.pause();
  els.compareModal.classList.add("hidden");
});

els.btnPlayBoth.addEventListener("click", () => {
  els.cmpRef.currentTime = 0;
  els.cmpOut.currentTime = 0;
  els.cmpRef.play().catch(() => {});
  els.cmpOut.play().catch(() => {});
});

// Init Stored Settings
function initStoredSettings() {
  chrome.storage.local.get(["manualNewportApiKey", "savedNewportApiKeys", "lipsyncEnhance"], (res) => {
    if (res) {
      if (Array.isArray(res.savedNewportApiKeys)) {
        state.savedKeys = res.savedNewportApiKeys;
      }
      if (res.lipsyncEnhance === 0 || res.lipsyncEnhance === 1) {
        state.videoEnhance = res.lipsyncEnhance;
      }
      updateEnhanceUI();

      if (res.manualNewportApiKey) {
        state.apiKey = res.manualNewportApiKey;
        if (!state.savedKeys.includes(state.apiKey)) {
          state.savedKeys.unshift(state.apiKey);
        }
      } else {
        openApiMenu(true);
      }
    }
    updateApiKeyUI();
    renderJson();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.manualNewportApiKey) {
      state.apiKey = changes.manualNewportApiKey.newValue || "";
      updateApiKeyUI();
    }
  });
}

updateEnhanceUI();
initStoredSettings();
