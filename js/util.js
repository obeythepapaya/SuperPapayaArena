'use strict';
// Small helpers shared by every file.
const V3 = THREE.Vector3;
const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function wrapAngle(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
// Yaw convention: forward = (sin yaw, 0, cos yaw); models face +z.
function fwd(yaw) { return new V3(Math.sin(yaw), 0, Math.cos(yaw)); }
function yawTo(from, to) { return Math.atan2(to.x - from.x, to.z - from.z); }
function d2(a, b) { const dx = a.x - b.x, dz = a.z - b.z; return Math.sqrt(dx * dx + dz * dz); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- Procedural textures (no image files needed) ----------
function makeTex(size, draw, rx, ry) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx || 1, ry || rx || 1);
  t.anisotropy = 8;
  t.encoding = THREE.sRGBEncoding;
  return t;
}
function speckle(g, s, n, dark, light) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${Math.random() * dark})` : `rgba(255,255,255,${Math.random() * light})`;
    const w = 1 + Math.random() * 3;
    g.fillRect(Math.random() * s, Math.random() * s, w, w);
  }
}
// ---- painted stone: every block has a lit and a shaded side, broad strokes of warm and violet, and a bright worn edge ----
const PAINTED = { lit: [255, 226, 168], shade: [88, 54, 96], gap: '#372a3c' };
function mixRgb(a, b, k) { return a.map((v, i) => v + (b[i] - v) * k); }
function paintBlock(g, x, y, w, h, r, base, k) {
  k = k || {}; const v = rand(0.86, 1.1), t = mixRgb(base, Math.random() < 0.3 ? PAINTED.shade : PAINTED.lit, rand(0, 0.16)).map(q => q * v), css = (c, a) => `rgba(${c.map(q => clamp(q, 0, 255) | 0).join()},${a ?? 1})`;
  const path = () => { const j = () => rand(-0.25, 0.25) * r; g.beginPath(); g.moveTo(x + r, y + j() * 0.4); g.lineTo(x + w - r, y + j() * 0.4); g.quadraticCurveTo(x + w, y, x + w + j() * 0.4, y + r); g.lineTo(x + w + j() * 0.4, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h + j() * 0.4); g.lineTo(x + r, y + h + j() * 0.4); g.quadraticCurveTo(x, y + h, x + j() * 0.4, y + h - r); g.lineTo(x + j() * 0.4, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); };
  g.save(); path(); const q = g.createLinearGradient(x, y, x + w * 0.12, y + h); q.addColorStop(0, css(mixRgb(t, PAINTED.lit, 0.2))); q.addColorStop(0.5, css(t)); q.addColorStop(1, css(mixRgb(t, PAINTED.shade, 0.34))); g.fillStyle = q; g.fill(); g.clip();
  const n = k.strokes ?? 6; g.lineCap = 'round'; for (let i = 0; i < n; i++) { const l = w * rand(0.2, 0.55), px = x + rand(0, w), py = y + rand(0, h), up = Math.random() < 0.5; g.strokeStyle = css(up ? PAINTED.lit : PAINTED.shade, rand(0.06, 0.17)); g.lineWidth = h * rand(0.1, 0.28); g.beginPath(); g.moveTo(px - l / 2, py + h * 0.1); g.quadraticCurveTo(px, py - h * 0.12, px + l / 2, py + rand(-0.1, 0.1) * h); g.stroke(); }
  const e = k.edge || 5; g.lineWidth = e * 2; g.strokeStyle = css(PAINTED.shade, 0.5); g.beginPath(); g.moveTo(x + w, y + r); g.lineTo(x + w, y + h); g.lineTo(x + r, y + h); g.stroke();
  g.strokeStyle = css(mixRgb(t, PAINTED.lit, 0.7), 0.85); g.lineWidth = e; g.beginPath(); g.moveTo(x + e * 0.5, y + h - r); g.lineTo(x + e * 0.5, y + r); g.quadraticCurveTo(x + e * 0.4, y + e * 0.4, x + r, y + e * 0.5); g.lineTo(x + w - r, y + e * 0.5); g.stroke();
  if (Math.random() < 0.3) { g.strokeStyle = css(PAINTED.shade, 0.55); g.lineWidth = e * 0.45; let a = x + rand(0.2, 0.8) * w, b = y + (Math.random() < 0.5 ? 0 : h * 0.55); g.beginPath(); g.moveTo(a, b); for (let i = 0; i < 3; i++) { a += rand(-0.08, 0.08) * w; b += rand(0.08, 0.18) * h; g.lineTo(a, b); } g.stroke(); } // a crack
  g.restore();
}
// rows of blocks that run on over the edge of the picture without a seam. base = the color, n = blocks in a row, odd = how uneven they are
function blocksTex(S, rows, n, base, rx, ry, k) {
  k = k || {}; return makeTex(S, (g, s) => {
    g.fillStyle = k.gap || PAINTED.gap; g.fillRect(0, 0, s, s); const ch = s / rows, m = k.joint ?? 3;
    for (let y = 0; y < rows; y++) {
      const cut = [0]; for (let i = 1; i < n; i++) cut.push((i + rand(-0.5, 0.5) * (k.odd ?? 0.4)) / n); const off = ((y % 2) * 0.5 / n + (k.odd ? rand(-0.12, 0.12) / n : 0)) * s;
      cut.forEach((c, i) => { const x0 = c * s + off, x1 = (i + 1 < n ? cut[i + 1] : 1) * s + off, seed = []; for (const o of x1 > s ? [0, -s] : x0 < 0 ? [0, s] : [0]) { // (the same block at both ends)
        const R = Math.random; let q = 0; Math.random = () => (seed[q] ?? (seed[q] = R())) + 0 * q++; paintBlock(g, x0 + o + m, y * ch + m, x1 - x0 - m * 2, ch - m * 2, k.round ?? 9, base, k); Math.random = R; } });
    }
    if (k.moss) for (let i = 0; i < 260; i++) { const y = s - Math.pow(Math.random(), 2) * s * 0.3; g.fillStyle = `rgba(${70 + Math.random() * 40 | 0},${120 + Math.random() * 40 | 0},50,${Math.random() * 0.3})`; g.beginPath(); g.ellipse(Math.random() * s, y, 4 + Math.random() * 9, 3 + Math.random() * 5, 0, 0, 7); g.fill(); }
  }, rx, ry);
}
function flagstoneTex(rep) { return blocksTex(1024, 6, 4, [196, 160, 116], rep, rep, { odd: 0.9, round: 16, edge: 6, joint: 5, strokes: 8 }); }
function brickTex(rx, ry, tint) { return blocksTex(512, 6, 4, tint ? [176, 142, 112] : [158, 136, 122], rx, ry, { odd: 0.5, round: 9, edge: 4, joint: 3, moss: true }); }
// broad strokes of a few greens
function grassTex(rep) {
  return makeTex(512, (g, s) => {
    g.fillStyle = '#6f8436'; g.fillRect(0, 0, s, s); g.lineCap = 'round';
    for (let i = 0; i < 1500; i++) { const c = pick(['#5c7530', '#83973c', '#a3a748', '#4d6a34', '#748a38', '#8f8a4a']), x = Math.random() * s, y = Math.random() * s, a = rand(-0.5, 0.5) - 1.57, l = rand(8, 26); g.strokeStyle = c; g.globalAlpha = rand(0.15, 0.55); g.lineWidth = rand(3, 9); for (const ox of [0, -s, s]) for (const oy of [0, -s, s]) { if (x + ox < -40 || x + ox > s + 40 || y + oy < -40 || y + oy > s + 40) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
    g.globalAlpha = 1;
  }, rep);
}
function sandTex(rep) {
  return makeTex(256, (g, s) => {
    g.fillStyle = '#8b7556'; g.fillRect(0, 0, s, s);
    speckle(g, s, 8000, 0.2, 0.12);
  }, rep);
}
function woodTex() { // planks
  return makeTex(256, (g, s) => {
    g.fillStyle = '#2c1a20'; g.fillRect(0, 0, s, s); const n = 4, h = s / n;
    for (let i = 0; i < n; i++) paintBlock(g, -20, i * h + 2, s + 40, h - 4, 4, [150, 92, 48], { edge: 4, strokes: 3 });
    for (let i = 0; i < 46; i++) { const y = Math.random() * s; g.strokeStyle = Math.random() < 0.6 ? `rgba(70,34,30,${rand(0.1, 0.4)})` : `rgba(240,180,110,${rand(0.08, 0.22)})`; g.lineWidth = rand(1, 3); g.beginPath(); g.moveTo(-5, y); g.bezierCurveTo(s * 0.3, y + rand(-7, 7), s * 0.7, y + rand(-7, 7), s + 5, y); g.stroke(); }
  }, 1);
}

