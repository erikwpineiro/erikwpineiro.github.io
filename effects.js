/* effects.js — ambient FX for the cafe room: mug steam + window snow.
   Loaded after app.js; reuses the engine's camera globals (cam, scaleNow, W, H, bg).
   Everything lives in world space (image pixels), so effects stay glued to the
   room through camera zooms and parallax. */
(() => {
  "use strict";
  if (typeof reduced !== "undefined" && reduced) return; // respect prefers-reduced-motion

  // ---------- seeded RNG (deterministic look, same trick as Avatar Road) ----------
  let _seed = 0x5eed1234;
  const rnd = () => ((_seed = (_seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

  // ---------- world anchors (measured on background.png, 2400x1792) ----------
  const EMIT = { x: 1563, y: 1222 };             // mug rim
  const PANES = [
    { x0: 872,  y0: 196, x1: 1186, y1: 952 },   // left glass (edges measured off the art)
    { x0: 1216, y0: 196, x1: 1584, y1: 952 },   // right glass (mullion excluded)
  ];
  // head+shoulders silhouette (widened around ear/glasses after leak scan);
  // flakes that land on him get repainted over with the room art
  const SIL = [
    [1075,598],[1150,588],[1205,598],[1248,628],[1278,676],[1292,712],[1276,768],
    [1250,833],[1232,872],[1265,856],[1330,850],[1400,860],[1452,882],[1482,930],[1512,968],[1540,1012],
    [868,1012],[868,975],[930,930],[975,888],[952,854],[1012,846],[1054,868],
    [1040,830],[1025,763],[1026,688],[1040,638],
  ];

  // ---------- soft steam sprite (rendered once, blitted per particle) ----------
  const SPR = 96;
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = SPR;
  {
    const g = sprite.getContext("2d");
    const grad = g.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2);
    grad.addColorStop(0.0, "rgba(255,250,240,0.80)");
    grad.addColorStop(0.45, "rgba(255,248,235,0.30)");
    grad.addColorStop(1.0, "rgba(255,248,235,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, SPR, SPR);
  }

  // ---------- steam: visible cozy plume ----------
  const steam = [];
  let spawnAcc = 0;
  const RATE = 14; // puffs per second (~60 alive at once)
  function spawnPuff() {
    steam.push({
      x: EMIT.x + (rnd() - 0.5) * 12,
      y: EMIT.y + (rnd() - 0.5) * 4,
      vy: -(26 + rnd() * 14),          // world px/s upward
      age: 0,
      life: 3.2 + rnd() * 1.8,
      phase: rnd() * Math.PI * 2,
      freq: 1.2 + rnd() * 0.8,
      sway: 3 + rnd() * 4,             // sine sway, grows with age
      r0: 6 + rnd() * 3,
    });
  }

  // ---------- snow: ~105 flakes split across the two panes ----------
  const flakes = [];
  {
    const totalArea = PANES.reduce((a, q) => a + (q.x1 - q.x0) * (q.y1 - q.y0), 0);
    for (const p of PANES) {
      const n = Math.round(105 * ((p.x1 - p.x0) * (p.y1 - p.y0)) / totalArea);
      for (let i = 0; i < n; i++) {
        flakes.push({
          pane: p,
          x: p.x0 + 6 + rnd() * (p.x1 - p.x0 - 12),
          y: p.y0 + rnd() * (p.y1 - p.y0),
          vy: 14 + rnd() * 20,
          amp: 4 + rnd() * 10,          // horizontal drift
          freq: 0.5 + rnd() * 0.7,
          phase: rnd() * Math.PI * 2,
          r: 1.8 + rnd() * 2,           // WORLD px -> scales with zoom
          a: 0.35 + rnd() * 0.5,
        });
      }
    }
  }

  // ---------- pendant lamp occluder: located by scanning the art once ----------
  // (the bulb hangs in front of the glass; flakes must not draw over it)
  let lampBox = null, scanned = false;
  function scanLamp() {
    scanned = true;
    const RX = 1230, RY = 100, RW = 330, RH = 420, K = 0.5;
    try {
      const c = document.createElement("canvas");
      c.width = RW * K; c.height = RH * K;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(bg, RX, RY, RW, RH, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        if (d[i] > d[i + 2] + 50 && d[i] > 120) {   // warm bulb against dusk sky
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      if (x1 >= 0) {
        const M = 28; // margin around the glow
        lampBox = { x0: RX + x0 / K - M, y0: RY + y0 / K - M, x1: RX + x1 / K + M, y1: RY + y1 / K + M };
      }
    } catch (e) { /* canvas tainted or whatever -> fallback */ }
    if (!lampBox) lampBox = { x0: 1310, y0: 240, x1: 1450, y1: 430 };
  }

  // ---------- ambient: hanging plant (sheared, feathered copy of the art) ----------
  const PLANT = { x0: 450, y0: 220, x1: 735, y1: 805 };
  let plantCanvas = null;
  function buildPlant() {
    const w = PLANT.x1 - PLANT.x0, h = PLANT.y1 - PLANT.y0;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.drawImage(bg, PLANT.x0, PLANT.y0, w, h, 0, 0, w, h);
    // feather the edges so the shear never shows a seam against the wall
    const m = document.createElement("canvas");
    m.width = w; m.height = h;
    const mg = m.getContext("2d");
    mg.filter = "blur(9px)";
    mg.fillStyle = "#fff";
    mg.fillRect(16, 16, w - 32, h - 32);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(m, 0, 0);
    plantCanvas = c;
  }
  function drawPlant(c2, ts, X, Y, s) {
    if (!plantCanvas) buildPlant();
    const w = (PLANT.x1 - PLANT.x0) * s, h = (PLANT.y1 - PLANT.y0) * s;
    const sx = X(PLANT.x0), sy = Y(PLANT.y0);
    if (sx > W + 40 || sx + w < -40 || sy > H + 40 || sy + h < -40) return;
    // two detuned sines -> irregular, almost-imperceptible sway; shear grows
    // with distance below the hanger so the cord stays put
    const k = (Math.sin(ts * 0.45) + 0.5 * Math.sin(ts * 0.23 + 1.7)) * 0.010;
    c2.save();
    c2.translate(sx, sy);
    c2.transform(1, 0, k, 1, 0, 0);
    c2.drawImage(plantCanvas, 0, 0, w, h);
    c2.restore();
  }

  // ---------- ambient: lamp glow breathing (all four lamps, detuned periods) ----------
  const GLOWS = [
    { x: 615,  y: 1105, r: 175, maxA: 0.09, T: 6.1, ph: 0.0 },  // desk lamp
    { x: 2041, y: 843,  r: 195, maxA: 0.08, T: 4.7, ph: 2.1 },  // floor lamp
    { x: 800,  y: 132,  r: 95,  maxA: 0.09, T: 5.8, ph: 4.0 },  // pendant left of window
    // window pendant is appended at runtime from the scanned bulb box
  ];
  function drawGlows(c2, ts, X, Y, s) {
    const list = lampBox ? GLOWS.concat([{
      x: (lampBox.x0 + lampBox.x1) / 2,
      y: (lampBox.y0 + lampBox.y1) / 2,
      r: Math.max(lampBox.x1 - lampBox.x0, lampBox.y1 - lampBox.y0) * 0.72,
      maxA: 0.10, T: 5.3, ph: 1.1,
    }]) : GLOWS;
    c2.save();
    c2.globalCompositeOperation = "screen";
    for (const g of list) {
      const a = g.maxA * (0.5 + 0.5 * Math.sin((Math.PI * 2 * ts) / g.T + g.ph));
      if (a <= 0.004) continue;
      const sx = X(g.x), sy = Y(g.y), r = g.r * s;
      if (sx < -r || sx > W + r || sy < -r || sy > H + r) continue;
      c2.globalAlpha = a;
      c2.drawImage(sprite, sx - r, sy - r, r * 2, r * 2);
    }
    c2.restore();
  }

  // ---------- ambient: laptop screen flicker (cool spill on the desk) ----------
  const coolSprite = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = SPR;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2);
    grad.addColorStop(0.0, "rgba(185,212,255,0.75)");
    grad.addColorStop(0.5, "rgba(185,212,255,0.22)");
    grad.addColorStop(1.0, "rgba(185,212,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, SPR, SPR);
    return c;
  })();
  function drawFlicker(c2, ts, X, Y, s) {
    // two incommensurate sines -> irregular, screen-ish shimmer
    const v = 0.5 + 0.5 * Math.sin(ts * 6.7 + 2.1) * Math.sin(ts * 2.9 + 0.6);
    const a = 0.015 + 0.05 * v;
    const sx = X(1190), sy = Y(1400), r = 260 * s;   // spill in front of the lid
    if (sx < -r || sx > W + r || sy < -r || sy > H + r) return;
    c2.save();
    c2.globalCompositeOperation = "screen";
    c2.globalAlpha = a;
    c2.drawImage(coolSprite, sx - r, sy - r, r * 2, r * 2);
    c2.restore();
  }

  // ---------- ambient: dust motes drifting in the lamp light ----------
  const DUST_ZONES = [
    { x0: 470,  y0: 980,  x1: 790,  y1: 1260 },  // desk lamp glow
    { x0: 1930, y0: 700,  x1: 2160, y1: 960 },   // floor lamp glow
  ];
  const dust = [];
  for (let i = 0; i < 22; i++) {
    const z = DUST_ZONES[i % DUST_ZONES.length];
    dust.push({
      z,
      x: z.x0 + rnd() * (z.x1 - z.x0),
      y: z.y0 + rnd() * (z.y1 - z.y0),
      vx: (rnd() - 0.5) * 6,
      vy: -(2 + rnd() * 5),           // slow thermal rise inside the glow
      ph: rnd() * Math.PI * 2,
      tw: 1.5 + rnd() * 2.5,          // twinkle rate
      r: 0.9 + rnd() * 1.1,
      a: 0.12 + rnd() * 0.2,
    });
  }
  function drawDust(c2, ts, dt, X, Y, s) {
    c2.save();
    c2.globalCompositeOperation = "screen";
    c2.fillStyle = "#ffe9c4";
    for (const p of dust) {
      p.x += (p.vx + Math.sin(ts * 0.4 + p.ph) * 3) * dt;
      p.y += p.vy * dt;
      if (p.y < p.z.y0 - 20 || p.x < p.z.x0 - 20 || p.x > p.z.x1 + 20) {
        p.x = p.z.x0 + rnd() * (p.z.x1 - p.z.x0);   // respawn at the bottom
        p.y = p.z.y1 + rnd() * 15;
      }
      const sx = X(p.x), sy = Y(p.y);
      if (sx < -4 || sx > W + 4 || sy < -4 || sy > H + 4) continue;
      const tw = 0.65 + 0.35 * Math.sin(ts * p.tw + p.ph);
      c2.globalAlpha = p.a * tw;
      c2.beginPath();
      c2.arc(sx, sy, Math.max(p.r * s, 0.5), 0, 6.2832);
      c2.fill();
    }
    c2.restore();
  }

  // ---------- frame ----------
  let lastT = 0;
  function draw(c, t, px, py) {
    if (!bg.complete || !bg.naturalWidth) return;
    if (!scanned) scanLamp();
    const dt = lastT ? Math.min((t - lastT) / 1000, 0.05) : 0.016;
    lastT = t;
    const s = scaleNow();
    const ox = W / 2 - (cam.x + px) * s;   // matches app.js drawImage offset exactly
    const oy = H / 2 - (cam.y + py) * s;
    const X = (wx) => wx * s + ox;
    const Y = (wy) => wy * s + oy;
    const time = t / 1000;

    // ----- snow: clipped to the two panes -----
    c.save();
    c.beginPath();
    for (const p of PANES) c.rect(X(p.x0), Y(p.y0), (p.x1 - p.x0) * s, (p.y1 - p.y0) * s);
    c.clip();
    c.fillStyle = "#eef2ff";
    for (const f of flakes) {
      f.y += f.vy * dt;
      if (f.y > f.pane.y1) {  // respawn at top
        f.y = f.pane.y0;
        f.x = f.pane.x0 + 6 + rnd() * (f.pane.x1 - f.pane.x0 - 12);
      }
      const sx = X(f.x + Math.sin(time * f.freq + f.phase) * f.amp);
      const sy = Y(f.y);
      if (sx < -4 || sx > W + 4 || sy < -4 || sy > H + 4) continue;  // viewport cull
      c.globalAlpha = f.a;
      c.beginPath();
      c.arc(sx, sy, Math.max(f.r * s, 0.6), 0, 6.2832);
      c.fill();
    }
    c.globalAlpha = 1;
    c.restore();

    // ----- repaint the room over flakes that landed on him / the lamp -----
    const repaint = (pathFn) => {
      c.save();
      c.beginPath();
      pathFn();
      c.clip();
      c.drawImage(bg, ox, oy, IMG_W * s, IMG_H * s);
      c.restore();
    };
    repaint(() => {
      SIL.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))));
      c.closePath();
    });
    repaint(() => c.rect(X(lampBox.x0), Y(lampBox.y0), (lampBox.x1 - lampBox.x0) * s, (lampBox.y1 - lampBox.y0) * s));
    // window sill / bottom frame strip — flakes must never pool on it
    repaint(() => c.rect(X(850), Y(948), 755 * s, 76 * s));

    // ----- ambient layer: plant sway, lamp breathing, laptop flicker -----
    const ts = t / 1000;
    drawPlant(c, ts, X, Y, s);
    drawGlows(c, ts, X, Y, s);
    drawFlicker(c, ts, X, Y, s);
    drawDust(c, ts, dt, X, Y, s);

    // ----- steam: soft sprites, screen blend -----
    spawnAcc += RATE * dt;
    while (spawnAcc >= 1) { spawnAcc -= 1; if (steam.length < 80) spawnPuff(); }
    for (let i = steam.length - 1; i >= 0; i--) {
      const p = steam[i];
      p.age += dt;
      if (p.age >= p.life) { steam.splice(i, 1); continue; }
      p.vy -= 4 * dt;                       // gentle buoyancy
      p.y += p.vy * dt;
      const swayX = Math.sin(p.age * p.freq + p.phase) * p.sway * (1 + p.age * 0.6);
      const sx = X(p.x + swayX);
      const sy = Y(p.y);
      if (sx < -80 || sx > W + 80 || sy < -80 || sy > H + 80) continue;
      const k = p.age / p.life;
      const r = (p.r0 + p.age * 9) * s;     // grows as it rises
      const a = Math.min(p.age / 0.5, 1) * Math.pow(1 - k, 1.4) * 0.55;
      c.save();
      c.globalCompositeOperation = "screen";
      c.globalAlpha = a;
      c.drawImage(sprite, sx - r, sy - r, r * 2, r * 2);
      c.restore();
    }
  }

  window.CafeFX = { draw };
})();
