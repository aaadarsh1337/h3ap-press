import { Marked } from "./vendor/marked.esm.js";
import { parseWriteupWithDeps, escapeHtml } from "./lib/parser-core.js";
import { AUTHOR_INK_PALETTE, deriveInitialSeal, resolveAuthor } from "./lib/authors.js";
import { renderWriteupBundle } from "./lib/renderer.js";
import { deleteGist, fetchGithubUser, publishUnlistedGist, toGistxyUrl } from "./lib/gist.js";

const SAMPLE_MD = `---
title: "ISOLATING CACHE-LINE CONTENTION"
subtitle: "Reducing timer jitter and verifying clean microarchitectural traces."
tags: [systems, benchmarks]
art: "blade"
---

## Problem Statement

When profiling shared-cache side channels on noisy hosts, OS scheduler migrations drown out sub-200-cycle differences.

> [!NOTE]
> Pinning the probe thread and serializing \`rdtsc\` with \`lfence\` drops p99 variance from 14.2% to 1.8%.

## Measurement Harness

\`\`\`c
static inline uint64_t rdtsc_ordered(void) {
    uint32_t lo, hi;
    __asm__ volatile("lfence\\n\\trdtsc" : "=a"(lo), "=d"(hi));
    return ((uint64_t)hi << 32) | lo;
}
\`\`\`

| Configuration | Median Hit | Median Miss | p99 Jitter |
| :--- | :--- | :--- | :--- |
| Default scheduler | 58 cycles | 240 cycles | 14.2% |
| Core-pinned + \`lfence\` | 43 cycles | 218 cycles | 1.8% |
`;

let hljsInstance = null;
let platesManifest = {};
const plateDataUris = {};
let teamRoster = [];

const state = {
  view: "home",
  docs: [],
  selectedUid: null,
  uploadedImages: new Map(),
  profile: null,
  auth: {
    isServerHost: false,
    authenticated: false,
    user: null,
    authMethods: { oauth: false, deviceFlow: false, serverEnvToken: false }
  },
  staticToken: "",
  hasPublishedCurrent: false,
  history: [],
  lastBundle: null
};

function saveHistory(entry) {
  state.history = [entry, ...state.history.filter((h) => h.id !== entry.id)].slice(0, 12);
}

let updateGistLabel = "";

function resetUploadWorkspace() {
  state.docs = [];
  state.selectedUid = null;
  state.uploadedImages.clear();
  state.lastBundle = null;
  state.hasPublishedCurrent = false;
  updateGistIdInput.value = "";
  updateGistLabel = "";
  syncUpdateBanner("");
  publishResult.style.display = "none";
  assetCount.textContent = "0 images";
  previewFrame.srcdoc = "";
  editorGrid.style.display = "none";
  publishBtn.disabled = true;
  exportHtmlBtn.disabled = true;
  if (clearDraftBtn) clearDraftBtn.disabled = true;
}

function syncUpdateBanner(label = updateGistLabel) {
  const id = updateGistIdInput.value.trim();
  if (id) {
    updateGistLabel = label || "";
    updateBanner.style.display = "";
    updateTargetText.textContent = updateGistLabel ? `${updateGistLabel} (${id.slice(0, 10)})` : id;
    publishBtn.textContent = "Save Update";
  } else {
    updateGistLabel = "";
    updateBanner.style.display = "none";
    updateTargetText.textContent = "";
    publishBtn.textContent = "Publish";
  }
}

const VIEW_PATHS = { home: "/", upload: "/upload", writeups: "/writeups" };

function viewFromPath(pathname) {
  const clean = String(pathname || "/").replace(/\/+$/, "") || "/";
  if (clean === "/upload") return "upload";
  if (clean === "/writeups") return "writeups";
  return "home";
}

function setView(viewName, updateUrl = true) {
  const valid = ["home", "upload", "writeups"].includes(viewName) ? viewName : "home";
  if (state.view === "upload" && valid !== "upload") {
    updateGistIdInput.value = "";
    syncUpdateBanner("");
    publishResult.style.display = "none";
    if (state.hasPublishedCurrent) {
      resetUploadWorkspace();
    }
  }
  state.view = valid;
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${valid}`));
  document.querySelectorAll(".nav-link[data-nav]").forEach((l) => {
    l.classList.toggle("is-active", l.dataset.nav === valid);
  });
  const targetPath = VIEW_PATHS[valid];
  if (updateUrl && state.auth.isServerHost && window.location.pathname !== targetPath) {
    history.pushState({ view: valid }, "", targetPath);
  }
  if (valid === "writeups") loadWriteupsList();
}

const navSeal = document.getElementById("navSeal");
const authBtn = document.getElementById("authBtn");

const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const newDraftBtn = document.getElementById("newDraftBtn");
const loadSampleBtn = document.getElementById("loadSampleBtn");
const clearDraftBtn = document.getElementById("clearDraftBtn");
const exportHtmlBtn = document.getElementById("exportHtmlBtn");
const publishBtn = document.getElementById("publishBtn");
const assetCount = document.getElementById("assetCount");
const editorGrid = document.getElementById("editorGrid");
const reelQueue = document.getElementById("reelQueue");
const folioTitleRow = document.getElementById("folioTitleRow");
const folioTitleInput = document.getElementById("folioTitleInput");
const metaTitle = document.getElementById("metaTitle");
const metaSubtitle = document.getElementById("metaSubtitle");
const metaAuthorInput = document.getElementById("metaAuthorInput");
const authorRosterList = document.getElementById("authorRosterList");
const metaDate = document.getElementById("metaDate");
const metaTags = document.getElementById("metaTags");
const updateGistIdInput = document.getElementById("updateGistIdInput");
const plateGrid = document.getElementById("plateGrid");
const rawMarkdownEditor = document.getElementById("rawMarkdownEditor");
const previewFrame = document.getElementById("previewFrame");
const previewMetaLabel = document.getElementById("previewMetaLabel");
const previewWarnings = document.getElementById("previewWarnings");
const publishResult = document.getElementById("publishResult");
const gistxyLink = document.getElementById("gistxyLink");
const gistRawLink = document.getElementById("gistRawLink");
const copyGistxyBtn = document.getElementById("copyGistxyBtn");
const updateBanner = document.getElementById("updateBanner");
const updateTargetText = document.getElementById("updateTargetText");
const clearUpdateBtn = document.getElementById("clearUpdateBtn");

const gistsList = document.getElementById("gistsList");
const gistsAuthNotice = document.getElementById("gistsAuthNotice");
const refreshGistsBtn = document.getElementById("refreshGistsBtn");
const writeupsLoginBtn = document.getElementById("writeupsLoginBtn");

const authDialog = document.getElementById("authDialog");
const closeAuthDialog = document.getElementById("closeAuthDialog");
const authSignedInBox = document.getElementById("authSignedInBox");
const authSignedOutBox = document.getElementById("authSignedOutBox");
const authUserSummary = document.getElementById("authUserSummary");
const logoutBtn = document.getElementById("logoutBtn");
const oauthSection = document.getElementById("oauthSection");
const deviceSection = document.getElementById("deviceSection");
const oauthSetupNotice = document.getElementById("oauthSetupNotice");
const oauthCallbackPreview = document.getElementById("oauthCallbackPreview");
const tokenFallbackDetails = document.getElementById("tokenFallbackDetails");
const startDeviceFlowBtn = document.getElementById("startDeviceFlowBtn");
const deviceCodeBox = document.getElementById("deviceCodeBox");
const deviceUserCode = document.getElementById("deviceUserCode");
const devicePollStatus = document.getElementById("devicePollStatus");
const tokenLoginForm = document.getElementById("tokenLoginForm");
const githubTokenInput = document.getElementById("githubTokenInput");

async function loadOptionalHighlightJs() {
  try {
    const mod = await import("https://cdn.jsdelivr.net/gh/highlightjs/cdn-release@11.11.1/build/es/highlight.min.js");
    hljsInstance = mod.default || mod;
    if (state.docs.length > 0) reparseAllAndPreview();
  } catch {
    // Offline fallback
  }
}

function resolveStudioUrl(relPath) {
  const cleanRel = String(relPath || "").replace(/^\.\//, "");
  const p = window.location.pathname || "/";
  if (/^\/(upload|writeups)\/?$/.test(p)) {
    return "/" + cleanRel;
  }
  return "./" + cleanRel;
}

function uint8ToBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

async function encodePublishPayload(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  if (typeof CompressionStream === "function") {
    try {
      const cs = new CompressionStream("gzip");
      const writer = cs.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
      return { gzipB64: uint8ToBase64(compressed) };
    } catch {
      // Fall through to plain base64
    }
  }
  return { payloadB64: uint8ToBase64(bytes) };
}

async function readJsonSafe(res, label = "Server") {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${label} returned an unexpected HTML/non-JSON response (HTTP ${res.status}). If the server just woke up or an image is very large, retry in a moment.`);
  }
}

async function blobToDataUri(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function fileToOptimizedDataUri(file) {
  const lower = String(file?.name || "").toLowerCase();
  const isAnimOrVector = /\.(svg|gif)$/i.test(lower) || file.type === "image/svg+xml" || file.type === "image/gif";
  const rawDataUri = await blobToDataUri(file);
  if (isAnimOrVector || file.size <= 700 * 1024) {
    return rawDataUri;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width <= maxDim && height <= maxDim && file.size <= 1.2 * 1024 * 1024) {
        return resolve(rawDataUri);
      }
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(rawDataUri);
      ctx.drawImage(img, 0, 0, width, height);
      const out = canvas.toDataURL("image/webp", 0.84);
      resolve(out && out.length < rawDataUri.length ? out : rawDataUri);
    };
    img.onerror = () => resolve(rawDataUri);
    img.src = rawDataUri;
  });
}

async function bootstrapAssetsAndAuth() {
  try {
    const [platesRes, authorsRes] = await Promise.all([
      fetch(resolveStudioUrl("plates.json")),
      fetch(resolveStudioUrl("authors.json"))
    ]);
    if (platesRes.ok) platesManifest = await readJsonSafe(platesRes, "Plates");
    if (authorsRes.ok) teamRoster = await readJsonSafe(authorsRes, "Authors");
  } catch {
    // Ignore asset bootstrap warning
  }

  await Promise.all(
    Object.entries(platesManifest).map(async ([key, info]) => {
      try {
        const res = await fetch(resolveStudioUrl(info.file));
        if (res.ok) {
          const blob = await res.blob();
          const dataUri = await blobToDataUri(blob);
          plateDataUris[key] = { key, ...info, dataUri };
        }
      } catch {
        // Skip failed plate
      }
    })
  );

  await refreshAuthState();
}

async function fetchWithWakeRetry(url, options) {
  let res = await fetch(url, options);
  if ([502, 503, 504].includes(res.status)) {
    await new Promise((r) => setTimeout(r, 1200));
    res = await fetch(url, options);
  }
  return res;
}

async function refreshAuthState() {
  let fallbackStatic = false;
  if (!window.location.protocol.startsWith("http")) {
    fallbackStatic = true;
  } else {
    try {
      const res = await fetchWithWakeRetry(resolveStudioUrl("api/auth/me"));
      if (res.ok) {
        const data = await readJsonSafe(res, "Auth status");
        state.auth = { isServerHost: true, ...data };
        if (data.authenticated && data.user) {
          const matched = teamRoster.find(
            (a) => a.handle?.toLowerCase() === data.user.handle?.toLowerCase() || a.name?.toLowerCase() === data.user.name?.toLowerCase()
          );
          state.profile = matched || {
            id: data.user.login.toLowerCase(),
            name: data.user.name,
            handle: data.user.handle,
            role: "Author",
            seal: deriveInitialSeal(data.user.name),
            accent: AUTHOR_INK_PALETTE[0]
          };
        } else {
          state.profile = null;
        }
        updateHeaderIdentity();
        return;
      }
      if (res.status >= 500) {
        state.auth.isServerHost = true;
      } else {
        fallbackStatic = true;
      }
    } catch {
      if (/^\/(upload|writeups)\/?$/.test(window.location.pathname || "")) {
        state.auth.isServerHost = true;
      } else {
        fallbackStatic = true;
      }
    }
  }
  if (fallbackStatic) {
    state.auth.isServerHost = false;
    const savedTabToken = sessionStorage.getItem("h3ap_gh_token");
    if (savedTabToken) {
      try {
        const user = await fetchGithubUser(savedTabToken);
        state.staticToken = savedTabToken;
        state.auth.authenticated = true;
        state.auth.user = user;
        state.profile = {
          id: user.login.toLowerCase(),
          name: user.name,
          handle: user.handle,
          role: "Author",
          seal: deriveInitialSeal(user.name),
          accent: AUTHOR_INK_PALETTE[0]
        };
      } catch {
        sessionStorage.removeItem("h3ap_gh_token");
      }
    }
  }
  updateHeaderIdentity();
}

function updateHeaderIdentity() {
  navSeal.textContent = "堆";
  navSeal.style.background = "#E11D2E";
  if (state.auth.authenticated && state.auth.user) {
    authBtn.textContent = state.auth.user.handle;
  } else {
    authBtn.textContent = "Sign in with GitHub";
  }
}

function getEffectiveRoster() {
  const list = [...teamRoster];
  if (state.profile && state.profile.name) {
    const exists = list.some((a) => a.id === state.profile.id || a.name.toLowerCase() === state.profile.name.toLowerCase());
    if (!exists) list.unshift(state.profile);
  }
  return list;
}

function parseDocEntry(entry) {
  const parsed = parseWriteupWithDeps(entry.rawMarkdown, { Marked, hljs: hljsInstance }, { filename: entry.filename });
  const ov = entry.overrides || {};
  if (ov.title !== undefined) parsed.meta.title = ov.title || parsed.meta.title;
  if (ov.subtitle !== undefined) parsed.meta.subtitle = ov.subtitle;
  if (ov.author !== undefined) parsed.meta.author = ov.author;
  if (ov.author_handle !== undefined) parsed.meta.author_handle = ov.author_handle;
  if (ov.author_role !== undefined) parsed.meta.author_role = ov.author_role;
  if (ov.seal !== undefined) parsed.meta.seal = ov.seal;
  if (ov.accent !== undefined) parsed.meta.accent = ov.accent;
  if (ov.date !== undefined) parsed.meta.date = ov.date;
  if (ov.tags !== undefined) parsed.meta.tags = ov.tags;
  if (ov.art !== undefined) parsed.meta.art = ov.art;
  entry.parsed = parsed;
  return entry;
}

function resolveBrowserInlineImages(html) {
  const warnings = [];
  const imgRegex = /(<img\b[^>]*\bsrc=")([^"]+)("[^>]*>)/gi;
  let updated = html;
  const seen = new Set();

  for (const m of html.matchAll(imgRegex)) {
    const rawAttr = m[2];
    if (seen.has(rawAttr)) continue;
    seen.add(rawAttr);
    const rawClean = rawAttr.replace(/&amp;/g, "&").split(/[?#]/)[0];
    let decoded = rawClean;
    try {
      decoded = decodeURIComponent(rawClean);
    } catch {
      decoded = rawClean;
    }
    if (/^(https?:|data:|blob:)/i.test(decoded)) continue;

    const normalized = decoded.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
    const baseName = normalized.split("/").pop();
    const dataUri =
      state.uploadedImages.get(decoded) ||
      state.uploadedImages.get(normalized) ||
      state.uploadedImages.get(baseName);

    if (dataUri) {
      updated = updated.replaceAll(`src="${rawAttr}"`, `src="${dataUri}"`);
    } else {
      warnings.push(`Missing image: ${decoded}`);
    }
  }
  return { html: updated, warnings };
}

function rebuildBundleAndPreview() {
  if (state.docs.length === 0) {
    state.lastBundle = null;
    editorGrid.style.display = "none";
    publishBtn.disabled = true;
    exportHtmlBtn.disabled = true;
    if (clearDraftBtn) clearDraftBtn.disabled = true;
    return;
  }

  editorGrid.style.display = "grid";
  if (clearDraftBtn) clearDraftBtn.disabled = false;
  const allWarnings = [];
  const roster = getEffectiveRoster();
  const compiledDocs = state.docs.map((entry) => {
    parseDocEntry(entry);
    const { html, warnings } = resolveBrowserInlineImages(entry.parsed.html);
    allWarnings.push(...warnings);
    return { ...entry.parsed, html };
  });

  const platesByKey = {};
  for (const doc of compiledDocs) {
    if (doc.meta.art && doc.meta.art !== "none" && plateDataUris[doc.meta.art]) {
      platesByKey[doc.meta.art] = plateDataUris[doc.meta.art];
    }
  }

  const previewBundle = renderWriteupBundle({
    writeups: compiledDocs,
    platesByKey,
    roster,
    fallbackAuthor: state.profile,
    folioTitle: folioTitleInput.value.trim() || "H3ap Folio",
    inlineAll: true
  });

  state.lastBundle = { gistBundle: previewBundle, previewBundle };
  publishBtn.disabled = false;
  exportHtmlBtn.disabled = false;
  previewFrame.srcdoc = previewBundle.standaloneHtml;
  previewMetaLabel.textContent =
    compiledDocs.length > 1
      ? `${compiledDocs.length} writeups`
      : `${compiledDocs[0].wordCount} words · ${compiledDocs[0].readingTime} min read`;
  previewWarnings.textContent = allWarnings.length > 0 ? allWarnings[0] : "";
}

function renderQueue() {
  folioTitleRow.style.display = state.docs.length > 1 ? "" : "none";
  reelQueue.style.display = state.docs.length > 1 ? "flex" : "none";
  if (state.docs.length <= 1) return;

  const roster = getEffectiveRoster();
  reelQueue.innerHTML = "";
  state.docs.forEach((entry, idx) => {
    parseDocEntry(entry);
    const author = resolveAuthor(entry.parsed.meta, roster, state.profile);
    const card = document.createElement("div");
    card.className = "queue-card" + (entry.uid === state.selectedUid ? " is-selected" : "");
    card.style.setProperty("--q-accent", author.accent);
    card.innerHTML = `
      <div>
        <div class="q-title">${String(idx + 1).padStart(2, "0")} · ${escapeHtml(entry.parsed.meta.title)}</div>
        <div class="q-sub">${escapeHtml(author.seal)} ${escapeHtml(author.name)}</div>
      </div>
      <div class="q-actions">
        <button type="button" class="q-icon-btn" data-move="-1">↑</button>
        <button type="button" class="q-icon-btn" data-move="1">↓</button>
        <button type="button" class="q-icon-btn" data-remove>×</button>
      </div>
    `;
    card.addEventListener("click", (e) => {
      if (e.target.closest("[data-remove]")) {
        state.docs.splice(idx, 1);
        if (state.selectedUid === entry.uid) state.selectedUid = state.docs[0]?.uid || null;
        reparseAllAndPreview();
        return;
      }
      const moveBtn = e.target.closest("[data-move]");
      if (moveBtn) {
        const swapIdx = idx + Number(moveBtn.dataset.move);
        if (swapIdx >= 0 && swapIdx < state.docs.length) {
          [state.docs[idx], state.docs[swapIdx]] = [state.docs[swapIdx], state.docs[idx]];
          reparseAllAndPreview();
        }
        return;
      }
      state.selectedUid = entry.uid;
      renderQueue();
      renderInspector();
    });
    reelQueue.appendChild(card);
  });
}

function renderInspector() {
  const entry = state.docs.find((d) => d.uid === state.selectedUid);
  if (!entry) return;
  parseDocEntry(entry);
  const meta = entry.parsed.meta;
  const roster = getEffectiveRoster();
  const resolved = resolveAuthor(meta, roster, state.profile);

  metaTitle.value = meta.title || "";
  metaSubtitle.value = meta.subtitle || "";
  metaDate.value = meta.date || "";
  metaTags.value = (meta.tags || []).join(", ");
  rawMarkdownEditor.value = entry.rawMarkdown;
  metaAuthorInput.value = resolved.name || "";

  authorRosterList.innerHTML = "";
  const seen = new Set();
  const candidates = [...roster];
  if (!candidates.some((a) => a.name.toLowerCase() === resolved.name.toLowerCase())) {
    candidates.unshift(resolved);
  }
  candidates.forEach((a) => {
    const key = a.name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const opt = document.createElement("option");
    opt.value = a.name;
    authorRosterList.appendChild(opt);
  });

  plateGrid.innerHTML = "";
  const plateChoices = [
    ...Object.keys(platesManifest).map((k) => ({ key: k, label: k, dataUri: plateDataUris[k]?.dataUri })),
    { key: "none", label: "none", dataUri: null }
  ];
  plateChoices.forEach((p) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "plate-option" + (meta.art === p.key ? " is-active" : "");
    btn.innerHTML = p.dataUri
      ? `<img src="${p.dataUri}" alt="${p.label}" /><span>${p.label}</span>`
      : `<div style="height:36px;display:grid;place-items:center;margin-bottom:0.2rem;color:#52525b">none</div><span>none</span>`;
    btn.addEventListener("click", () => {
      entry.overrides.art = p.key;
      reparseAllAndPreview();
    });
    plateGrid.appendChild(btn);
  });
}

function reparseAllAndPreview() {
  renderQueue();
  renderInspector();
  rebuildBundleAndPreview();
}

async function handleFiles(fileList) {
  if (state.hasPublishedCurrent) resetUploadWorkspace();
  for (const file of Array.from(fileList || [])) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".md") || lower.endsWith(".markdown") || file.type === "text/markdown") {
      const text = await file.text();
      const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      state.docs.push({ uid, filename: file.name, rawMarkdown: text, parsed: null, overrides: {} });
      state.selectedUid = uid;
    } else if (/\.(png|jpe?g|webp|gif|svg|avif)$/i.test(lower) || (file.type && file.type.startsWith("image/"))) {
      const dataUri = await fileToOptimizedDataUri(file);
      state.uploadedImages.set(file.name, dataUri);
      if (file.webkitRelativePath) {
        state.uploadedImages.set(file.webkitRelativePath.replace(/^[^/]+\//, ""), dataUri);
      }
    }
  }
  assetCount.textContent = `${state.uploadedImages.size} image${state.uploadedImages.size === 1 ? "" : "s"}`;
  setView("upload");
  reparseAllAndPreview();
}

function bindEditorInputs() {
  const getActive = () => state.docs.find((d) => d.uid === state.selectedUid);

  metaTitle.addEventListener("input", () => {
    const d = getActive();
    if (!d) return;
    d.overrides.title = metaTitle.value;
    renderQueue();
    rebuildBundleAndPreview();
  });

  metaSubtitle.addEventListener("input", () => {
    const d = getActive();
    if (!d) return;
    d.overrides.subtitle = metaSubtitle.value;
    rebuildBundleAndPreview();
  });

  metaDate.addEventListener("change", () => {
    const d = getActive();
    if (!d) return;
    d.overrides.date = metaDate.value;
    rebuildBundleAndPreview();
  });

  metaTags.addEventListener("input", () => {
    const d = getActive();
    if (!d) return;
    d.overrides.tags = metaTags.value.split(",").map((s) => s.trim()).filter(Boolean);
    rebuildBundleAndPreview();
  });

  metaAuthorInput.addEventListener("input", () => {
    const d = getActive();
    if (!d) return;
    const typed = metaAuthorInput.value.trim();
    const chosen = getEffectiveRoster().find((a) => a.name.toLowerCase() === typed.toLowerCase());
    if (chosen) {
      d.overrides.author = chosen.name;
      d.overrides.author_handle = chosen.handle;
      d.overrides.author_role = chosen.role;
      d.overrides.seal = chosen.seal;
      d.overrides.accent = chosen.accent;
    } else {
      d.overrides.author = typed || undefined;
      delete d.overrides.author_handle;
      delete d.overrides.author_role;
      delete d.overrides.seal;
      delete d.overrides.accent;
    }
    renderQueue();
    rebuildBundleAndPreview();
  });

  rawMarkdownEditor.addEventListener("input", () => {
    const d = getActive();
    if (!d) return;
    d.rawMarkdown = rawMarkdownEditor.value;
    renderQueue();
    rebuildBundleAndPreview();
  });

  folioTitleInput.addEventListener("input", () => rebuildBundleAndPreview());
}

async function loadWriteupsList() {
  gistsList.innerHTML = "";
  let remoteGists = [];
  let authed = state.auth.authenticated;

  if (state.auth.isServerHost) {
    try {
      const res = await fetchWithWakeRetry(resolveStudioUrl("api/gists"));
      if (res.ok) {
        const data = await readJsonSafe(res, "Writeups list");
        remoteGists = data.gists || [];
        authed = Boolean(data.authenticated);
      }
    } catch {
      // Ignore
    }
  } else if (state.staticToken) {
    authed = true;
    try {
      const ghRes = await fetch("https://api.github.com/gists?per_page=30", {
        headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${state.staticToken}` }
      });
      if (ghRes.ok) {
        const raw = await readJsonSafe(ghRes, "GitHub Gists");
        remoteGists = raw
          .filter((g) => g.files && g.files["index.html"])
          .map((g) => ({
            id: g.id,
            description: g.description || "Untitled Writeup",
            updatedAt: g.updated_at,
            gistUrl: g.html_url,
            gistxyUrl: toGistxyUrl(g.html_url)
          }));
      }
    } catch {
      // Ignore
    }
  }

  gistsAuthNotice.style.display = authed ? "none" : "";
  if (!authed) return;

  const merged = [...remoteGists];
  const currentOwner = state.auth.user?.login || "";
  for (const h of state.history) {
    if ((!h.owner || h.owner === currentOwner) && !merged.some((g) => g.id === h.id)) {
      merged.push(h);
    }
  }

  if (merged.length === 0) {
    gistsList.innerHTML = '<div class="quiet-notice">No writeups published yet.</div>';
    return;
  }

  merged.forEach((g) => {
    const row = document.createElement("div");
    row.className = "writeup-row";
    const dateStr = g.updatedAt ? g.updatedAt.slice(0, 10) : "Unlisted";
    const safeUrl = /^https?:\/\//i.test(String(g.gistxyUrl || "")) ? g.gistxyUrl : "#";
    const safeGistUrl = /^https?:\/\//i.test(String(g.gistUrl || "")) ? g.gistUrl : "#";
    row.innerHTML = `
      <div class="w-info">
        <div class="w-title">${escapeHtml(g.description || g.title || "Untitled Writeup")}</div>
        <div class="w-meta">${escapeHtml(dateStr)} · Raw: <a href="${escapeHtml(safeGistUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(safeGistUrl)}</a></div>
      </div>
      <div class="w-actions">
        <button type="button" class="btn-ghost" data-copy-url="${escapeHtml(safeUrl)}">Copy link</button>
        <button type="button" class="btn-ghost" data-edit-id="${escapeHtml(g.id)}">Update</button>
        <button type="button" class="btn-ghost btn-danger" data-delete-id="${escapeHtml(g.id)}">Delete</button>
        <a class="btn-primary" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">Open ↗</a>
      </div>
    `;
    row.querySelector("[data-copy-url]").addEventListener("click", async (e) => {
      await navigator.clipboard.writeText(g.gistxyUrl);
      e.target.textContent = "Copied";
      setTimeout(() => { e.target.textContent = "Copy link"; }, 1500);
    });
    row.querySelector("[data-edit-id]").addEventListener("click", () => {
      if (state.hasPublishedCurrent) resetUploadWorkspace();
      updateGistIdInput.value = g.id;
      syncUpdateBanner(g.description || g.title || "");
      setView("upload");
    });
    row.querySelector("[data-delete-id]").addEventListener("click", async (e) => {
      const title = g.description || g.title || g.id;
      if (!confirm(`Delete unlisted writeup "${title}" from GitHub Gist?`)) return;
      const btn = e.target;
      btn.disabled = true;
      btn.textContent = "Deleting...";
      try {
        if (state.auth.isServerHost) {
          const delRes = await fetch(resolveStudioUrl(`api/gists/${encodeURIComponent(g.id)}`), { method: "DELETE" });
          const data = await readJsonSafe(delRes, "Delete Gist");
          if (!delRes.ok) throw new Error(data.error || "Delete failed");
        } else if (state.staticToken) {
          await deleteGist({ token: state.staticToken, gistId: g.id });
        } else {
          throw new Error("Sign in with GitHub first.");
        }
        state.history = state.history.filter((h) => h.id !== g.id);
        await loadWriteupsList();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
        btn.textContent = "Delete";
      }
    });
    gistsList.appendChild(row);
  });
}

function setupAuthDialog() {
  let devicePollTimer = null;

  const openAuthModal = () => {
    clearInterval(devicePollTimer);
    if (state.auth.authenticated && state.auth.user) {
      authSignedInBox.style.display = "";
      authSignedOutBox.style.display = "none";
      authUserSummary.textContent = `Signed in as ${state.auth.user.name} (${state.auth.user.handle}).`;
    } else {
      authSignedInBox.style.display = "none";
      authSignedOutBox.style.display = "";
      const hasOAuth = Boolean(state.auth.authMethods?.oauth);
      const hasDevice = Boolean(state.auth.authMethods?.deviceFlow && !hasOAuth);
      oauthSection.style.display = hasOAuth ? "" : "none";
      deviceSection.style.display = hasDevice ? "" : "none";
      oauthSetupNotice.style.display = !hasOAuth && !hasDevice && state.auth.isServerHost ? "" : "none";
      if (oauthCallbackPreview) {
        oauthCallbackPreview.textContent = `${window.location.origin}/auth/github/callback`;
      }
      if (tokenFallbackDetails) {
        tokenFallbackDetails.open = !hasOAuth && !hasDevice && !state.auth.isServerHost;
      }
      deviceCodeBox.style.display = "none";
    }
    authDialog.showModal();
  };

  authBtn.addEventListener("click", openAuthModal);
  writeupsLoginBtn.addEventListener("click", openAuthModal);
  closeAuthDialog.addEventListener("click", () => {
    clearInterval(devicePollTimer);
    authDialog.close();
  });

  logoutBtn.addEventListener("click", async () => {
    if (state.auth.isServerHost) {
      await fetch(resolveStudioUrl("api/auth/logout"), { method: "POST" });
    }
    state.staticToken = "";
    sessionStorage.removeItem("h3ap_gh_token");
    await refreshAuthState();
    authDialog.close();
    if (state.view === "writeups") loadWriteupsList();
  });

  startDeviceFlowBtn.addEventListener("click", async () => {
    try {
      const res = await fetch(resolveStudioUrl("api/auth/device/start"), { method: "POST" });
      const data = await readJsonSafe(res, "Device login");
      if (!res.ok) return alert(data.error || "Unable to start GitHub login");

      deviceCodeBox.style.display = "";
      deviceUserCode.textContent = data.user_code;
      devicePollStatus.textContent = "Waiting for authorization...";

      const intervalMs = Math.max(5, Number(data.interval || 5)) * 1000;
      clearInterval(devicePollTimer);
      devicePollTimer = setInterval(async () => {
        try {
          const pollRes = await fetch(resolveStudioUrl("api/auth/device/poll"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ device_code: data.device_code })
          });
          const pollData = await readJsonSafe(pollRes, "Device login status");
          if (pollData.authenticated) {
            clearInterval(devicePollTimer);
            await refreshAuthState();
            authDialog.close();
            if (state.view === "writeups") loadWriteupsList();
          } else if (pollData.error && pollData.error !== "authorization_pending" && pollData.error !== "slow_down") {
            clearInterval(devicePollTimer);
            devicePollStatus.textContent = pollData.error;
          }
        } catch {
          // Keep polling on transient error
        }
      }, intervalMs);
    } catch (err) {
      alert(err.message || "Unable to start GitHub login");
    }
  });

  tokenLoginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const token = githubTokenInput.value.trim();
    if (!token) return;

    try {
      if (state.auth.isServerHost) {
        const res = await fetch(resolveStudioUrl("api/auth/token"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token })
        });
        const data = await readJsonSafe(res, "Token sign-in");
        if (!res.ok) return alert(data.error || "Sign-in failed");
        githubTokenInput.value = "";
        await refreshAuthState();
      } else {
        const user = await fetchGithubUser(token);
        state.staticToken = token;
        sessionStorage.setItem("h3ap_gh_token", token);
        state.auth.authenticated = true;
        state.auth.user = user;
        state.profile = {
          id: user.login.toLowerCase(),
          name: user.name,
          handle: user.handle,
          role: "Author",
          seal: deriveInitialSeal(user.name),
          accent: AUTHOR_INK_PALETTE[0]
        };
        githubTokenInput.value = "";
        updateHeaderIdentity();
      }

      authDialog.close();
      if (state.view === "writeups") loadWriteupsList();
    } catch (err) {
      alert(err.message || "Sign-in failed");
    }
  });
}

async function init() {
  localStorage.removeItem("mp_github_token");
  localStorage.removeItem("mp_author_profile");
  localStorage.removeItem("mp_gist_history");

  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      const target = el.dataset.nav;
      if (target === "upload" && state.view === "upload" && state.hasPublishedCurrent) {
        resetUploadWorkspace();
      }
      setView(target);
    });
  });

  await bootstrapAssetsAndAuth();
  loadOptionalHighlightJs();
  bindEditorInputs();
  setupAuthDialog();

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener("change", () => {
    handleFiles(fileInput.files);
    fileInput.value = "";
  });
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("is-dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("is-dragover");
    handleFiles(e.dataTransfer.files);
  });

  newDraftBtn.addEventListener("click", () => {
    if (state.hasPublishedCurrent) resetUploadWorkspace();
    const num = state.docs.length + 1;
    const uid = `${Date.now()}-${num}`;
    state.docs.push({
      uid,
      filename: `draft-${num}.md`,
      rawMarkdown: `# New Writeup\n\n## Overview\n\nStart writing...\n`,
      parsed: null,
      overrides: {}
    });
    state.selectedUid = uid;
    reparseAllAndPreview();
  });

  loadSampleBtn.addEventListener("click", () => {
    if (state.hasPublishedCurrent) resetUploadWorkspace();
    const uid = `${Date.now()}-sample`;
    state.docs.push({
      uid,
      filename: "cache-timing.md",
      rawMarkdown: SAMPLE_MD,
      parsed: null,
      overrides: {}
    });
    state.selectedUid = uid;
    reparseAllAndPreview();
  });

  clearDraftBtn.addEventListener("click", () => {
    resetUploadWorkspace();
  });

  exportHtmlBtn.addEventListener("click", () => {
    if (!state.lastBundle) return;
    const html = state.lastBundle.previewBundle.standaloneHtml;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.docs[0]?.parsed?.slug || "writeup"}.html`;
    a.click();
    URL.revokeObjectURL(url);
  });

  publishBtn.addEventListener("click", async () => {
    if (!state.lastBundle) return;
    const files = state.lastBundle.gistBundle.files;
    const enriched = state.lastBundle.gistBundle.enriched;
    const desc =
      enriched.length > 1
        ? `${folioTitleInput.value.trim() || "H3ap Folio"} (${enriched.length} writeups)`
        : `${enriched[0].title} · ${enriched[0].author.name}`;
    const gistId = updateGistIdInput.value.trim() || null;

    publishBtn.disabled = true;
    publishBtn.textContent = "Publishing...";

    try {
      let res;
      if (state.auth.isServerHost) {
        const encodedBody = await encodePublishPayload({ files, description: desc, gistId });
        const apiRes = await fetch(resolveStudioUrl("api/publish"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(encodedBody)
        });
        const data = await readJsonSafe(apiRes, "Publish");
        if (!apiRes.ok) {
          if (apiRes.status === 401) authBtn.click();
          throw new Error(data.error || `Publish failed (HTTP ${apiRes.status})`);
        }
        res = data;
      } else if (state.staticToken) {
        res = await publishUnlistedGist({ token: state.staticToken, files, description: desc, gistId });
      } else {
        authBtn.click();
        throw new Error("Sign in with GitHub first.");
      }

      state.hasPublishedCurrent = true;
      publishResult.style.display = "";
      gistxyLink.href = res.gistxyUrl;
      gistxyLink.textContent = res.gistxyUrl;
      gistRawLink.href = res.gistUrl;
      gistRawLink.textContent = res.gistUrl;
      updateGistIdInput.value = "";
      syncUpdateBanner("");
      saveHistory({
        id: res.id,
        owner: res.owner || state.auth.user?.login || "",
        description: desc,
        gistUrl: res.gistUrl,
        gistxyUrl: res.gistxyUrl,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      if (err.message !== "Sign in with GitHub first.") alert(err.message);
    } finally {
      publishBtn.disabled = false;
      syncUpdateBanner();
    }
  });

  copyGistxyBtn.addEventListener("click", async () => {
    if (!gistxyLink.textContent) return;
    await navigator.clipboard.writeText(gistxyLink.textContent);
    copyGistxyBtn.textContent = "Copied";
    setTimeout(() => { copyGistxyBtn.textContent = "Copy"; }, 1600);
  });

  updateGistIdInput.addEventListener("input", () => syncUpdateBanner());
  clearUpdateBtn.addEventListener("click", () => {
    updateGistIdInput.value = "";
    syncUpdateBanner();
  });

  refreshGistsBtn.addEventListener("click", loadWriteupsList);

  window.addEventListener("popstate", () => {
    setView(viewFromPath(window.location.pathname), false);
  });

  const initialView = viewFromPath(window.location.pathname);
  setView(initialView, false);
}

init();
