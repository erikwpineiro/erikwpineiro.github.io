/* ============================================================
   No-scroll portfolio.
   One still painting, a virtual camera, hotspot anchors and
   content panels. No libraries; hash-routed; reduced-motion safe.
   ============================================================ */
"use strict";

/* ---- Anchor map: world coords are PIXELS in background.png ---- */
const SECTIONS = {
  about:   { x: 1160, y: 1000, zoom: 1.8 },   // person at desk — dot on chest, below the face
  career:  { x: 2210, y: 560,  zoom: 1.9 },   // corkboard
  contact: { x: 790,  y: 1300, zoom: 2.2 },   // phone on desk
  reading: { x: 300,  y: 800,  zoom: 1.8 },   // bookshelf
  camera:  { x: 1620, y: 560,  zoom: 2.2 },   // camera on shelf (biased left so it clears the panel)
};
const HOME = { x: 1200, y: 900 };
const MUG  = { x: 1560, y: 1263 };   // future steam emitter (phase 2)
const DESKTOP_PANEL_W = 420;

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g,
  (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

const canvas = $("#scene");
const ctx = canvas.getContext("2d");
const panel = $("#panel");
const panelBody = $("#panel-body");
const hotspotsEl = $("#hotspots");

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let W = 0, H = 0, DPR = 1, cover = 1;
let IMG_W = 2400, IMG_H = 1792;
let content = null;
let active = null;
const cam = { x: HOME.x, y: HOME.y, z: 1 };
let camTarget = { ...cam };

/* Format cascade: WebP first (browsers since 2020), JPG fallback. */
const bg = new Image();
bg.onerror = () => { if (bg.src.indexOf(".webp") !== -1) bg.src = "background-1800.jpg"; };
bg.src = "background-2400.webp";
bg.onload = () => { IMG_W = bg.naturalWidth; IMG_H = bg.naturalHeight; resize(); };

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cover = Math.max(W / IMG_W, H / IMG_H);
}
window.addEventListener("resize", resize);
resize();

/* ---- camera maths ---- */
const scaleNow = () => cover * cam.z;

function clampCam(c, freeW) {
  /* When a panel is open, the image only needs to cover the FREE area —
     the part behind the panel is invisible, so the camera may pan further
     toward the panel edge. This lets edge anchors (e.g. the corkboard)
     still land beside the panel instead of being shoved off-screen. */
  const fw = freeW || W;
  const s = cover * c.z;
  const hw = fw / (2 * s), hh = H / (2 * s);
  c.x = Math.min(Math.max(c.x, hw), IMG_W - hw);
  c.y = Math.min(Math.max(c.y, hh), IMG_H - hh);
  return c;
}

function worldToScreen(wx, wy) {
  const s = scaleNow();
  return { x: (wx - cam.x) * s + W / 2, y: (wy - cam.y) * s + H / 2 };
}



function goTo(id) {
  active = SECTIONS[id] ? id : null;
  const isCam = active === "camera";
  document.body.classList.toggle("panel-open", !!active && !isCam);
  $$(".hotspot").forEach((b) => {
    b.classList.toggle("active", b.dataset.id === active);
    b.classList.toggle("dimmed", !!active && b.dataset.id !== active);
  });
  $$("#nav-links a").forEach((a) =>
    a.classList.toggle("active", a.dataset.id === active));

  if (isCam) {
    /* Camera Roll: no shelf fly-to, no side panel. The room eases back
       toward home behind the veil while the other camera materializes. */
    camTarget = clampCam({ ...HOME, z: 1 });
    panel.setAttribute("aria-hidden", "true");
    openCamRoll();
    return;
  }
  closeCamRoll();
  if (!active) {
    camTarget = clampCam({ ...HOME, z: 1 });
  } else {
    const a = SECTIONS[active];
    const z = a.zoom;
    const s = cover * z;
    const desktop = W >= 900;
    const freeW = desktop ? W - DESKTOP_PANEL_W : W;
    /* Ask for the anchor at 55% across the free area; clampCam keeps the
       image covering that same free area (not the full viewport). */
    const desiredX = desktop ? freeW * 0.55 : W * 0.5;
    const desiredY = desktop ? H * 0.46 : H * 0.30;
    camTarget = clampCam({
      x: a.x - (desiredX - W / 2) / s,
      y: a.y - (desiredY - H / 2) / s,
      z,
    }, freeW);
  }
  if (reduced) { cam.x = camTarget.x; cam.y = camTarget.y; cam.z = camTarget.z; }
  panel.setAttribute("aria-hidden", active ? "false" : "true");
  if (active && content) renderPanel(active);
}

/* ---- panels ---- */
function renderSectionBody(sec) {
  const frag = document.createDocumentFragment();
  if (sec.body) sec.body.forEach((line) =>
    frag.appendChild(Object.assign(document.createElement("p"),
      { className: line.startsWith("(") ? "panel-kicker" : "", textContent: line })));
  if (sec.note) frag.appendChild(Object.assign(document.createElement("p"),
    { className: "panel-note", textContent: sec.note }));
  if (sec.items && sec.items.length) {
    const ul = document.createElement("ul");
    ul.className = "panel-items";
    sec.items.forEach((it) => {
      const li = document.createElement("li");
      if (it.when)   li.appendChild(Object.assign(document.createElement("div"), { className: "pi-when",  textContent: it.when }));
      if (it.role)   li.appendChild(Object.assign(document.createElement("div"), { className: "pi-role",  textContent: it.role }));
      if (it.title)  li.appendChild(Object.assign(document.createElement("div"), { className: "pi-title", textContent: it.title }));
      if (it.desc)   li.appendChild(Object.assign(document.createElement("p"),   { className: "pi-desc",  textContent: it.desc }));
      if (it.note)   li.appendChild(Object.assign(document.createElement("p"),   { className: "pi-note",  textContent: it.note }));
      ul.appendChild(li);
    });
    frag.appendChild(ul);
  }
  if (sec.cta) {
    const a = document.createElement("a");
    a.className = "panel-cta";
    a.href = sec.cta.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = sec.cta.label + " \u2197";
    frag.appendChild(a);
  }
  return frag;
}

function renderPanel(id) {
  const sec = content.sections[id];
  $("#panel-kicker").textContent = sec.sub || "";
  $("#panel-title").textContent = sec.title || sec.label;
  panelBody.replaceChildren(renderSectionBody(sec));
}

/* ---- hotspots ---- */
function buildHotspots() {
  Object.keys(SECTIONS).forEach((id) => {
    const sec = content.sections[id] || {};
    const b = document.createElement("button");
    b.className = "hotspot";
    b.dataset.id = id;
    b.type = "button";
    b.setAttribute("aria-label", sec.label || id);
    b.innerHTML = '<span class="hs-dot" aria-hidden="true"></span>' +
                  '<span class="hs-label">' + esc(sec.label || id) + "</span>";
    b.addEventListener("click", (e) => { e.stopPropagation(); nav(id); });
    hotspotsEl.appendChild(b);
  });
}

function updateHotspots() {
  $$(".hotspot").forEach((b) => {
    const a = SECTIONS[b.dataset.id];
    const p = worldToScreen(a.x, a.y);
    const visible = p.x > -40 && p.x < W + 40 && p.y > -40 && p.y < H + 40;
    b.style.transform = "translate(" + p.x + "px," + p.y + "px)";
    b.classList.toggle("offscreen", !visible);
  });
}

/* ---- navigation (hash-routed, back-button friendly) ---- */
function nav(id) {
  if ((id || null) === active) return;
  if (id) history.pushState({ id }, "", "#" + id);
  else    history.pushState(null, "", location.pathname + location.search);
  goTo(id);
}

window.addEventListener("popstate", (e) =>
  goTo(e.state && e.state.id && SECTIONS[e.state.id] ? e.state.id : null));

$("#panel-close").addEventListener("click", () => nav(null));
$("#brand").addEventListener("click", (e) => { e.preventDefault(); nav(null); });
canvas.addEventListener("click", () => { if (active) nav(null); });
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && active) nav(null);
  if (camRoll.open) {
    if (e.key === "ArrowRight") camRollStep(1);
    if (e.key === "ArrowLeft")  camRollStep(-1);
  }
});

/* ---- Camera Roll: a different camera comes into view ---- */
const camRoll = {
  el: $("#camroll"),
  layers: [$("#camroll-photo"), $("#camroll-photo2")],  // double-buffered
  cap: $("#camroll-cap"), count: $("#camroll-count"), exif: $("#camroll-exif"),
  open: false, idx: 0, timers: [], touchX: null,
  cache: Object.create(null),
};
const camRollList = () =>
  ((content && content.sections && content.sections.camera) || {}).photos || [];
const pad3 = (n) => String(n + 1).padStart(3, "0");

/* Deterministic fake EXIF per photo — same file always reads the same values. */
const EXIF_F = ["f/1.8", "f/2.0", "f/2.8", "f/4.0", "f/5.6"];
const EXIF_S = ["1/60", "1/125", "1/250", "1/500", "1/1000"];
const EXIF_I = ["100", "200", "400", "800"];
function exifFor(src) {
  let h = 0;
  for (let i = 0; i < src.length; i++) h = (h * 31 + src.charCodeAt(i)) >>> 0;
  return EXIF_F[h % 5] + " \u00b7 " + EXIF_S[(h >>> 3) % 5] +
         " \u00b7 ISO " + EXIF_I[(h >>> 6) % 4];
}
function exifFlash(src) {
  const el = camRoll.exif;
  el.textContent = exifFor(src);
  el.classList.remove("flash");
  void el.offsetWidth; /* restart the animation */
  el.classList.add("flash");
  if (reduced) camRoll.timers.push(setTimeout(() => el.classList.remove("flash"), 1600));
}

/* Double-buffered crossfade: the incoming photo fades in on top of the
   current one, so a slow load never blanks the screen. Everything is
   preloaded the moment the camera opens, so browsing is instant. */
function camRollPreload() {
  camRollList().forEach((ph) => {
    const src = typeof ph === "string" ? ph : ph.src;
    if (camRoll.cache[src]) return;
    camRoll.cache[src] = false;                 // in-flight marker
    const im = new Image();
    im.onload = () => { camRoll.cache[src] = true; };
    im.onerror = () => { delete camRoll.cache[src]; };
    im.src = src;
  });
}

function camRollShow(i) {
  const list = camRollList();
  if (!list.length) return;
  camRoll.idx = ((i % list.length) + list.length) % list.length;
  const ph = list[camRoll.idx];
  const src = typeof ph === "string" ? ph : ph.src;
  const cap = typeof ph === "string" ? "" : (ph.cap || "");
  camRoll.cap.textContent = cap;
  camRoll.count.textContent = pad3(camRoll.idx) + " / " + pad3(list.length - 1);
  exifFlash(src);
  const ready = () => {
    const [a, b] = camRoll.layers;             // whichever is NOT showing wins
    const incoming = a.classList.contains("on") ? b : a;
    const outgoing = incoming === a ? b : a;
    incoming.src = src;
    incoming.alt = cap || "Photo " + (camRoll.idx + 1) + " of " + list.length;
    /* Two fixed z slots: the incoming layer always sits above the
       outgoing one while it fades, and below the LCD overlays (z 5+). */
    incoming.style.zIndex = "2";
    outgoing.style.zIndex = "1";
    /* Fade in only after the pixels are actually decoded, so the
       crossfade never runs against a half-painted image. */
    const go = () => requestAnimationFrame(() => {
      incoming.classList.add("on");
      setTimeout(() => outgoing.classList.remove("on"), reduced ? 0 : 320);
    });
    if (incoming.decode) incoming.decode().then(go, go);
    else go();
  };
  if (camRoll.cache[src] === true || camRoll.cache[src] === undefined) {
    const im = new Image();
    im.onload = ready; im.onerror = ready;
    im.src = src;
  } else if (camRoll.cache[src] === false) {
    /* Still downloading: poll briefly, then show anyway. */
    let n = 0;
    const t = setInterval(() => {
      if (camRoll.cache[src] === true || ++n > 40) { clearInterval(t); ready(); }
    }, 50);
    camRoll.timers.push(t);
  } else {
    ready();
  }
}
function camRollStep(d) { camRollShow(camRoll.idx + d); }

function openCamRoll() {
  if (camRoll.open) return;
  camRoll.open = true;
  const el = camRoll.el;
  el.hidden = false;
  el.classList.remove("hiding");
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("shown")));
  camRollPreload();
  camRollShow(0);
  const boot = () => { el.classList.add("booting", "powered"); };
  if (reduced) boot();
  else { camRoll.timers.push(setTimeout(boot, 750)); }
  $("#camroll-close").focus({ preventScroll: true });
}

function closeCamRoll() {
  if (!camRoll.open) return;
  camRoll.open = false;
  camRoll.timers.forEach(clearTimeout); camRoll.timers = [];
  const el = camRoll.el;
  el.classList.remove("powered", "booting", "exif-pin");
  $("#ctl-info").setAttribute("aria-pressed", "false");
  camRoll.layers.forEach((l) => l.classList.remove("on"));
  el.classList.add("hiding");
  const done = () => { el.hidden = true; el.classList.remove("shown", "hiding"); };
  if (reduced) done();
  else camRoll.timers.push(setTimeout(done, 480));
}

$("#camroll-close").addEventListener("click", () => nav(null));
$("#camroll-veil").addEventListener("click", () => nav(null));
$("#camroll-prev").addEventListener("click", (e) => { e.stopPropagation(); camRollStep(-1); });
$("#camroll-next").addEventListener("click", (e) => { e.stopPropagation(); camRollStep(1); });

/* Physical controls on the camera body */
$("#ctl-prev").addEventListener("click", (e) => { e.stopPropagation(); camRollStep(-1); });
$("#ctl-next").addEventListener("click", (e) => { e.stopPropagation(); camRollStep(1); });
$("#ctl-info").addEventListener("click", (e) => {
  e.stopPropagation();
  const on = camRoll.el.classList.toggle("exif-pin");
  e.currentTarget.setAttribute("aria-pressed", String(on));
  if (on && !camRoll.exif.textContent) {
    const list = camRollList();
    const ph = list[camRoll.idx];
    if (ph) camRoll.exif.textContent = exifFor(typeof ph === "string" ? ph : ph.src);
  }
});
$("#ctl-off").addEventListener("click", (e) => { e.stopPropagation(); nav(null); });
camRoll.el.addEventListener("touchstart", (e) => {
  camRoll.touchX = e.touches[0].clientX;
}, { passive: true });
camRoll.el.addEventListener("touchend", (e) => {
  if (camRoll.touchX === null) return;
  const dx = e.changedTouches[0].clientX - camRoll.touchX;
  camRoll.touchX = null;
  if (Math.abs(dx) > 48) camRollStep(dx < 0 ? 1 : -1);
}, { passive: true });

/* ---- render loop ---- */
let last = performance.now();
let running = true;
let rafId = 0;
function ensureLoop() { if (!rafId) rafId = requestAnimationFrame(loop); }
document.addEventListener("visibilitychange", () => {
  running = !document.hidden;
  if (running) { last = performance.now(); ensureLoop(); }
});

function loop(t) {
  rafId = 0;
  if (!running) return;
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (!reduced) {
    const k = 1 - Math.exp(-dt * 4.5);
    cam.x += (camTarget.x - cam.x) * k;
    cam.y += (camTarget.y - cam.y) * k;
    cam.z += (camTarget.z - cam.z) * k;
  } else {
    cam.x = camTarget.x; cam.y = camTarget.y; cam.z = camTarget.z;
  }
  ctx.clearRect(0, 0, W, H);
  if (bg.complete && bg.naturalWidth) {
    const s = scaleNow();
    const px = reduced ? 0 : parallax.x / cam.z;
    const py = reduced ? 0 : parallax.y / cam.z;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bg, W / 2 - (cam.x + px) * s, H / 2 - (cam.y + py) * s, IMG_W * s, IMG_H * s);
    if (window.CafeFX) CafeFX.draw(ctx, t, px, py);
  }
  updateHotspots();
  ensureLoop();
}

/* ---- pointer parallax (desktop only, skipped for reduced motion) ---- */
const parallax = { x: 0, y: 0 };
if (window.matchMedia("(pointer: fine)").matches && !reduced) {
  window.addEventListener("pointermove", (e) => {
    parallax.x = (e.clientX / W - 0.5) * 14;   // world px-ish, tiny
    parallax.y = (e.clientY / H - 0.5) * 10;
  });
}

/* ---- boot ---- */
function bootError(msg) {
  const d = document.createElement("div");
  d.className = "boot-error";
  d.innerHTML = msg;
  document.body.appendChild(d);
}

(async function boot() {
  if (location.protocol === "file:") {
    bootError("<strong>This page must be served over HTTP.</strong><br>"
      + "Browsers block fetch() on file:// URLs. Run this in Terminal:<br>"
      + "<code>cd cafe &amp;&amp; python3 -m http.server 8000</code><br>"
      + "then open <code>http://localhost:8000</code>");
    return;
  }
  try {
    const res = await fetch("content.json", { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    content = await res.json();
  } catch (err) {
    console.error("Failed to load content.json", err);
    bootError("<strong>content.json failed to load</strong> ("
      + esc(err.message) + "). The room still renders, but nav and panels are unavailable.");
    ensureLoop();
    return;
  }
  document.title = content.meta.title;
  const md = document.querySelector('meta[name="description"]');
  if (md) md.setAttribute("content", content.meta.description);
  {
    const name = content.meta.title.split("\u2014")[0].trim();
    const slug = name.toLowerCase().replace(/\s+/g, "-");
    $("#brand").innerHTML =
      '<span class="prompt">~/</span>' + slug + '<span class="cursor"></span>';
  }

  const navLinks = $("#nav-links");
  Object.keys(SECTIONS).forEach((id) => {
    const a = document.createElement("a");
    a.href = "#" + id;
    a.dataset.id = id;
    a.textContent = (content.sections[id] || {}).label || id;
    a.addEventListener("click", (e) => { e.preventDefault(); nav(id); });
    navLinks.appendChild(a);
  });

  buildHotspots();
  const initial = location.hash.replace("#", "");
  goTo(SECTIONS[initial] ? initial : null);
})();

/* Start rendering immediately — the room appears even before (or without) content. */
ensureLoop();
