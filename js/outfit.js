'use strict';
// What a fighter looks like. The main weapon (slot 1) decides the outfit, so you can tell a class from its outline:
//   knight    greatsword, spear, sword & shield (and the other heavy weapons): full plate, visored helm, tabard
//   ranger    musket (bow, blunderbuss): long coat, wide hat with a feather, cartridge belt, tall boots
//   mage      fire staff, ice and void gauntlet: robe, long cloak, deep hood, trim in the color of the element
//   raider    hatchets: fur, bare arms, hide kilt      rogue   daggers: dark hood and mask
// Every joint's parts are welded together per material at the end (bakeParts), so a detailed fighter costs fewer draw calls than the old plain one.
const OUTFIT = { musket: 'ranger', bow: 'ranger', blunder: 'ranger', fire: 'mage', ice: 'mage', void: 'mage', life: 'mage', hatchet: 'raider', gaxe: 'raider', daggers: 'rogue', rapier: 'ranger' };
const ELEMENT = { fire: 0xff7a22, ice: 0x9fe4ff, void: 0xb070ff, life: 0x7dffa0 };

// ---------- painted textures (small, drawn once, shared by everyone) ----------
const Tex = {
  c: {},
  make(key, w, h, draw, rep) {
    if (this.c[key]) return this.c[key];
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; return (this.c[key] = t);
  },
  // now and then: painted capes, skirts and faces that nobody wears any more leave the graphics card (they are painted again when needed)
  tidy(now) {
    if (now < (this.at || 0)) return; this.at = now + 45000; const extra = Object.keys(this.c).filter(k => /^(cape|skirt|tab|face|eye)_/.test(k)); if (extra.length < 50) return;
    const worn = new Set(), see = (o) => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) for (const k of ['map', 'bumpMap', 'emissiveMap']) if (m[k]) worn.add(m[k]); }; for (const f of [...G.fighters, G.show]) if (f) f.group.traverse(o => { if (o.material) see(o); });
    for (const k of extra) if (!worn.has(this.c[k])) { this.c[k].dispose(); delete this.c[k]; }
  },
  noise(g, w, h, lo, hi) { const d = g.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = lo + Math.random() * (hi - lo); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); },
  cloth() { return this.make('cloth', 128, 128, (g, w, h) => { this.noise(g, w, h, 196, 238); for (let i = 0; i < w; i += 4) { g.fillStyle = i % 8 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.08)'; g.fillRect(i, 0, 2, h); g.fillRect(0, i, w, 2); } }, 7); },
  leather() { return this.make('leather', 128, 128, (g, w, h) => { this.noise(g, w, h, 190, 230); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,220'},.13)`; g.beginPath(); const x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); g.lineTo(x + rand(-9, 9), y + rand(-9, 9)); g.stroke(); } }, 2); },
  metal() { return this.make('metal', 128, 128, (g, w, h) => { this.noise(g, w, h, 226, 248); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${Math.random() < 0.6 ? '30,30,36' : '255,255,255'},${rand(0.06, 0.22)})`; g.lineWidth = rand(0.4, 1.3); g.beginPath(); const x = Math.random() * w, y = Math.random() * h, a = Math.random() * TAU, l = rand(4, 26); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }, 1); },
  locks() { return this.make('locks', 128, 128, (g, w, h) => { g.fillStyle = '#cfc6c0'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; g.filter = 'blur(1.6px)'; for (let i = 0; i < 46; i++) { const up = i % 5 < 3, x = Math.random() * w, y = Math.random() * h, l = rand(70, 120), k = rand(-3, 3); g.strokeStyle = up ? `rgba(255,240,214,${rand(0.12, 0.34)})` : `rgba(92,66,104,${rand(0.08, 0.24)})`; g.lineWidth = rand(4, 13); for (const ox of [0, -w, w]) for (const oy of [0, -h]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + k, y + oy + l / 2, x + ox, y + oy + l); g.stroke(); } } }, 2); }, // hair: smooth shining strands, few and wide
  fur() { return this.make('fur', 128, 128, (g, w, h) => { g.fillStyle = '#bdb4b0'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; for (let i = 0; i < 150; i++) { const up = Math.random() < 0.5, x = Math.random() * w, y = Math.random() * h, l = rand(26, 64), k = rand(-7, 7); g.strokeStyle = up ? `rgba(255,244,222,${rand(0.15, 0.5)})` : `rgba(92,70,104,${rand(0.12, 0.42)})`; g.lineWidth = rand(2, 7); for (const ox of [0, -w, w]) for (const oy of [0, -h]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + k, y + oy + l / 2, x + ox + k * 0.4, y + oy + l); g.stroke(); } } }, 2); }, // broad strokes along the hair
  mail() { return this.make('mail', 64, 64, (g, w, h) => { g.fillStyle = '#4a4a4e'; g.fillRect(0, 0, w, h); for (let y = 0; y < h + 8; y += 8) for (let x = 0; x < w + 8; x += 8) { g.strokeStyle = '#c4c6cc'; g.lineWidth = 1.6; g.beginPath(); g.arc(x + (y % 16 ? 4 : 0), y, 3.6, 0, TAU); g.stroke(); } }, 4); },
  css(hex, k) { const c = new THREE.Color(hex); if (k != null) c.multiplyScalar(k); return `rgb(${[c.r, c.g, c.b].map(v => Math.round(clamp(v, 0, 1) * 255)).join(',')})`; },
  // a hanging piece of cloth in the team color: folds, worn lower edge, a border and an emblem
  hanging(key, col, trim, emblem, folds) {
    return this.make(key, 256, 256, (g, w, h) => {
      g.fillStyle = this.css(col); g.fillRect(0, 0, w, h);
      for (let i = 0; i < folds; i++) { const x = (i + 0.5) / folds * w, r = w / folds * 0.5; const gr = g.createLinearGradient(x - r, 0, x + r, 0); gr.addColorStop(0, 'rgba(0,0,0,.38)'); gr.addColorStop(0.45, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(0,0,0,.38)'); g.fillStyle = gr; g.fillRect(x - r, 0, r * 2, h); }
      const dn = g.createLinearGradient(0, 0, 0, h); dn.addColorStop(0, 'rgba(0,0,0,.25)'); dn.addColorStop(0.3, 'rgba(0,0,0,0)'); dn.addColorStop(1, 'rgba(20,12,4,.45)'); g.fillStyle = dn; g.fillRect(0, 0, w, h);
      const t = this.css(trim); g.fillStyle = t; g.fillRect(0, h - 20, w, 7); g.fillRect(0, h - 9, w, 3);
      g.globalAlpha = 0.9; for (let i = 0; i < 16; i++) { g.save(); g.translate((i + 0.5) / 16 * w, h - 30); g.rotate(Math.PI / 4); g.fillRect(-3, -3, 6, 6); g.restore(); } g.globalAlpha = 1;
      if (emblem) { g.strokeStyle = g.fillStyle = t; g.lineWidth = 6; g.save(); g.translate(w / 2, h * 0.46); emblem(g); g.restore(); }
      for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${rand(0.03, 0.12)})`; g.fillRect(Math.random() * w, Math.random() * h, rand(1, 3), rand(1, 7)); }
    });
  }
};
const EMBLEMS = {
  knight: (g) => { g.fillRect(-5, -44, 10, 88); g.fillRect(-30, -20, 60, 10); g.beginPath(); g.arc(0, 0, 40, 0, TAU); g.stroke(); },
  fire: (g) => { g.beginPath(); g.moveTo(0, -46); g.bezierCurveTo(34, -14, 34, 34, 0, 40); g.bezierCurveTo(-34, 34, -30, 0, -14, -12); g.bezierCurveTo(-10, 4, 2, -10, 0, -46); g.stroke(); },
  ice: (g) => { for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.fillRect(-3, -44, 6, 44); g.fillRect(-13, -30, 26, 4); g.restore(); } },
  void: (g) => { g.beginPath(); g.ellipse(0, 0, 44, 22, 0, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); },
  ranger: (g) => { g.save(); g.rotate(0.6); g.fillRect(-3, -44, 6, 88); g.restore(); g.save(); g.rotate(-0.6); g.fillRect(-3, -44, 6, 88); g.restore(); }
};

// ---------- shapes ----------
const Shape3 = {
  lathe(pts, seg, start, len) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg || 18, start || 0, len == null ? TAU : len); },
  // a blade along +z with a diamond section: stations = [z, half width, half thickness]
  blade(st) {
    const v = [], ring = ([z, w, t]) => [[w, 0, z], [0, t, z], [-w, 0, z], [0, -t, z]];
    for (let i = 0; i < st.length - 1; i++) { const a = ring(st[i]), b = ring(st[i + 1]); for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; v.push(...a[k], ...a[n], ...b[k], ...a[n], ...b[n], ...b[k]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
  },
  // a curved shield: rows from top to bottom, width by [f]
  shield(f, h, bend, back) {
    const R = 14, C = 12, v = [], uv = [], ix = [];
    for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) { const u = c / C * 2 - 1, x = u * f(r / R); v.push(x, h * (0.45 - r / R), -x * x * bend - (back ? 0.03 : 0)); uv.push(c / C, 1 - r / R); }
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const a = r * (C + 1) + c, b = a + C + 1; if (back) ix.push(a, a + 1, b, a + 1, b + 1, b); else ix.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
};

// Welds all parts that hang on the same joint and share a material into one mesh, plus one thin dark outline per joint.
function bakeParts(root, solid, outlineMat, skip) {
  const jobs = [];
  (function walk(o, joint, mat4) {
    for (const c of o.children.slice()) {
      if (skip.has(c) || c.userData.whole) continue;
      if (c.isMesh) { c.updateMatrix(); const m = mat4.clone().multiply(c.matrix); if (solid.has(c.material)) jobs.push([joint, c, m]); walk(c, joint, m); }
      else walk(c, c, new THREE.Matrix4());
    }
  })(root, root, new THREE.Matrix4());
  const by = new Map();
  for (const j of jobs) { let mm = by.get(j[0]); if (!mm) by.set(j[0], mm = new Map()); let l = mm.get(j[1].material); if (!l) mm.set(j[1].material, l = []); l.push(j); }
  const weld = (list, out) => {
    const P = [], N = [], U = [], I = []; let base = 0; const v = new V3(), nm = new THREE.Matrix3();
    for (const [, mesh, m] of list) {
      const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; nm.getNormalMatrix(m); const flip = m.determinant() < 0;
      g.computeBoundingSphere(); const c = g.boundingSphere.center, k = out ? 1 + Math.min(0.09, 0.0085 / Math.max(0.02, g.boundingSphere.radius)) : 1;
      for (let i = 0; i < p.count; i++) {
        v.set(p.getX(i), p.getY(i), p.getZ(i)); if (out) v.sub(c).multiplyScalar(k).add(c); v.applyMatrix4(m); P.push(v.x, v.y, v.z);
        v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      }
      const id = g.index, cnt = id ? id.count : p.count;
      for (let i = 0; i < cnt; i += 3) { const a = id ? id.getX(i) : i, b = id ? id.getX(i + 1) : i + 1, d = id ? id.getX(i + 2) : i + 2; if (flip) I.push(base + a, base + d, base + b); else I.push(base + a, base + b, base + d); }
      base += p.count;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
  };
  let calls = 0;
  for (const [joint, mm] of by) {
    const all = [];
    for (const [mat, list] of mm) { const m = new THREE.Mesh(weld(list), mat); m.castShadow = true; m.receiveShadow = true; joint.userData.baked = joint.userData.baked || []; joint.userData.baked.push(m); all.push(...list.filter(j => !j[1].userData.noLine)); calls++; }
    if (all.length) { const o = new THREE.Mesh(weld(all, true), outlineMat); o.userData.isOutline = true; joint.userData.baked.push(o); calls++; }
  }
  for (const [, mesh] of jobs) { if (mesh.children.some(c => !solid.has(c.material))) { mesh.userData.keep = true; } }
  for (const [, mesh] of jobs) { const p = mesh.parent; if (p) { for (const c of mesh.children.slice()) if (!c.isMesh || !solid.has(c.material)) { c.applyMatrix4(mesh.matrix); p.add(c); } p.remove(mesh); mesh.geometry.dispose(); } }
  for (const joint of by.keys()) for (const m of joint.userData.baked) joint.add(m);
  return calls;
}

// ---------- the body ----------
Fighter.prototype.buildOutfit = function (kit) {
  const { body, up, skin, cloth, cloth2, armor, leather, dark, gold, tc } = kit, self = this;
  const main = this.wids[0], kind = this.outfit = OUTFIT[main] || 'knight';
  const KN = kind === 'knight', RG = kind === 'ranger', MG = kind === 'mage', RD = kind === 'raider', RO = kind === 'rogue';
  const mat = (c, o) => { const m = stdMat(c, o); self.mats.push(m); return m; };
  const grain = (m, t, b) => { m.map = t; m.bumpMap = t; m.bumpScale = b; };
  grain(cloth, Tex.cloth(), 0.0015); grain(cloth2, Tex.cloth(), 0.0015); grain(leather, Tex.leather(), 0.005); grain(dark, Tex.leather(), 0.004); grain(armor, Tex.metal(), 0.002);
  const mail = mat(0x9a9ca4, { roughness: 0.5, metalness: 0.65 }); grain(mail, Tex.mail(), 0.006);
  const fur = mat(RD ? 0x8a7358 : 0xe8eef4, { roughness: 1 }); grain(fur, Tex.fur(), 0.012);
  const el = ELEMENT[main] || ELEMENT[this.wids.find(w => ELEMENT[w])] || 0xd8b25a;
  const trim = MG ? mat(el, { roughness: 0.45, metalness: 0.35, emissive: el }) : gold; if (MG) trim.emissiveIntensity = 0.35;
  const under = mat(MG ? { fire: 0x3a1a12, ice: 0x2a3c52, void: 0x1e1430, life: 0x1e3626 }[main] || 0x2a2420 : RG ? 0xd9ccb0 : 0x2f2a26, { roughness: 0.9 }); grain(under, Tex.cloth(), 0.0015);
  this.fxMats = [cloth, cloth2, armor, skin, leather, under];
  const put = (geo, m, p, x, y, z, o) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; q.position.set(x || 0, y || 0, z || 0); if (o) { if (o.s) q.scale.set(...o.s); if (o.r) q.rotation.set(...o.r); } p.add(q); return q; };
  const cy = (a, b, h, s, open) => new THREE.CylinderGeometry(a, b, h, s || 14, 1, !!open);
  const sp = (r, a, b, ...k) => new THREE.SphereGeometry(r, a || 14, b || 10, ...k);
  const la = Shape3.lathe;
  // ---- legs ----
  const mkLeg = (x) => {
    const p = new THREE.Group(); p.position.set(x, 0.95, 0); p.rotation.order = 'YXZ'; const s = Math.sign(x);
    const k = p.userData.low = new THREE.Group(); k.position.y = -0.47; p.add(k);
    const trousers = KN ? mail : MG ? under : RD ? leather : cloth2;
    put(cy(0.104, 0.074, 0.48), trousers, p, 0, -0.23, 0); put(sp(0.076), trousers, k, 0, 0, 0.005); put(cy(0.074, 0.056, 0.3), trousers, k, 0, -0.14, -0.006);
    if (KN) {
      put(la([[0.082, -0.4], [0.094, -0.3], [0.112, -0.12], [0.116, -0.04]], 14, -1.9, 3.8), armor, p, 0, 0, 0.004); // cuisse
      put(sp(0.094, 14, 10, 0, TAU, 0, Math.PI * 0.55), armor, k, 0, 0.0, 0.012, { r: [1.35, 0, 0], s: [1, 1.15, 1] }); // knee cop with a wing
      put(cy(0.055, 0.04, 0.012, 10), armor, k, s * 0.088, 0, 0.0, { r: [0, 0, Math.PI / 2] }); put(new THREE.TorusGeometry(0.09, 0.007, 5, 18), gold, k, 0, -0.055, 0.004, { r: [Math.PI / 2, 0, 0] });
      put(la([[0.07, -0.43], [0.066, -0.36], [0.083, -0.2], [0.09, -0.12], [0.08, -0.06]], 14), armor, k, 0, 0, -0.004); // greave
      for (let i = 0; i < 4; i++) put(sp(0.072 - i * 0.007, 12, 8), armor, k, 0, -0.435, 0.02 + i * 0.044, { s: [0.95, 0.62, 0.7] }); // sabaton, plate over plate
      put(sp(0.05), armor, k, 0, -0.44, -0.035, { s: [1.1, 0.7, 1] });
    } else {
      const tall = RG ? 0.02 : -0.08, bm = MG ? dark : leather;
      put(la([[0.06, -0.45], [0.066, -0.38], [0.08, -0.2], [0.088, tall - 0.04], [0.09, tall - 0.02]], 14), bm, k); put(la([[0.09, tall - 0.02], [0.104, tall - 0.03], [0.1, tall - 0.11]], 14), RD ? fur : bm, k); // boot with a turned-down top
      put(sp(0.076, 12, 8), bm, k, 0, -0.43, 0.06, { s: [0.92, 0.6, 1.75] }); put(new THREE.BoxGeometry(0.12, 0.025, 0.24), dark, k, 0, -0.468, 0.045);
      if (!MG) { put(new THREE.TorusGeometry(0.072, 0.009, 5, 16), dark, k, 0, -0.33, 0, { r: [Math.PI / 2, 0, 0] }); put(new THREE.BoxGeometry(0.03, 0.03, 0.012), gold, k, 0, -0.33, 0.075); }
    }
    body.add(p); return p;
  };
  this.legL = mkLeg(0.12); this.legR = mkLeg(-0.12);
  put(cy(0.2, 0.165, 0.2, 16), KN ? mail : cloth2, body, 0, 1.0, 0, { s: [1, 1, 0.7] });
  // ---- torso ----
  const T = [1, 1, 0.7];
  put(la([[0.17, 1.06], [0.182, 1.14], [0.215, 1.28], [0.246, 1.45], [0.246, 1.56], [0.2, 1.64], [0.075, 1.7]], 20), KN ? mail : RG ? under : RD || RO ? leather : cloth, up, 0, 0, 0, { s: T });
  if (KN) {
    put(la([[0.188, 1.1], [0.2, 1.17], [0.232, 1.29], [0.262, 1.41], [0.266, 1.49], [0.245, 1.585], [0.18, 1.65], [0.1, 1.69]], 24), armor, up, 0, 0, 0, { s: [1, 1, 0.74] }); // cuirass
    put(la([[0.208, 1.12], [0.213, 1.16], [0.206, 1.2]], 24), gold, up, 0, 0, 0, { s: [1, 1, 0.74] });
    put(Shape3.blade([[0, 0.012, 0.012], [0.2, 0.018, 0.022], [0.44, 0.01, 0.01]]), armor, up, 0, 1.16, 0.165, { r: [-Math.PI / 2 + 0.06, 0, 0] }); // the ridge down the middle
    for (const s of [-1, 1]) put(new THREE.TorusGeometry(0.1, 0.008, 5, 16, 2.2), gold, up, s * 0.11, 1.49, 0.168, { r: [0, s * 0.35, s > 0 ? -0.3 : 1.24] });
    put(la([[0.115, 1.655], [0.095, 1.7], [0.086, 1.765], [0.1, 1.775]], 16), armor, up); // gorget
    for (let i = 0; i < 3; i++) put(la([[0.232 + i * 0.016, 0.925 - i * 0.055], [0.212 + i * 0.016, 0.995 - i * 0.055]], 22), armor, body, 0, 0.06, 0, { s: [1, 1, 0.76] }); // skirt of plates
  } else if (RG) {
    put(la([[0.196, 1.06], [0.206, 1.16], [0.236, 1.3], [0.266, 1.46], [0.264, 1.56], [0.21, 1.655], [0.1, 1.69]], 22, 0.32, TAU - 0.64), cloth, up, 0, 0, 0, { s: [1, 1, 0.74] }); // the coat, open in front
    for (const s of [-1, 1]) { put(new THREE.BoxGeometry(0.055, 0.44, 0.014), gold, up, s * 0.083, 1.38, 0.176, { r: [-0.06, s * 0.35, s * 0.05] }); put(new THREE.BoxGeometry(0.075, 0.42, 0.014), cloth2, up, s * 0.098, 1.38, 0.174, { r: [-0.06, s * 0.4, s * 0.05] }); for (let i = 0; i < 4; i++) put(sp(0.011, 8, 6), gold, up, s * 0.115, 1.24 + i * 0.09, 0.176); }
    put(la([[0.1, 1.665], [0.105, 1.72], [0.128, 1.795]], 16, 0.55, TAU - 1.1), cloth, up); // stand-up collar
    put(sp(0.055, 10, 8), under, up, 0, 1.655, 0.1, { s: [1.1, 0.8, 0.6] }); put(new THREE.ConeGeometry(0.05, 0.13, 8), under, up, 0, 1.59, 0.155, { s: [1, 1, 0.4] }); // neck cloth
    // cartridge belt over the shoulder: a row of wooden powder flasks
    const st = new THREE.Group(); up.add(st); st.position.set(0, 1.4, 0); st.rotation.z = 0.66;
    put(new THREE.TorusGeometry(0.292, 0.018, 5, 30), leather, st, 0, 0, 0, { r: [Math.PI / 2, 0, 0], s: [0.95, 0.7, 1.9] });
    for (let i = 0; i < 7; i++) { const a = 0.55 + i * 0.34; put(cy(0.016, 0.019, 0.075, 8), kit.wood, st, Math.cos(a) * 0.293, -0.045, Math.sin(a) * 0.218); put(cy(0.013, 0.013, 0.016, 8), dark, st, Math.cos(a) * 0.293, 0.0, Math.sin(a) * 0.218); }
    put(new THREE.ConeGeometry(0.038, 0.2, 10), kit.wood, body, -0.23, 0.98, 0.06, { r: [0.5, 0, 2.4] }); // powder horn
  } else if (MG) {
    put(la([[0.19, 1.05], [0.2, 1.16], [0.226, 1.3], [0.256, 1.46], [0.256, 1.56], [0.2, 1.65], [0.09, 1.7]], 22), cloth, up, 0, 0, 0, { s: [1, 1, 0.74] });
    put(new THREE.BoxGeometry(0.13, 0.54, 0.012), under, up, 0, 1.37, 0.18, { r: [-0.07, 0, 0] }); for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.014, 0.54, 0.016), trim, up, s * 0.069, 1.37, 0.181, { r: [-0.07, 0, 0] });
    put(la([[0.375, 1.47], [0.355, 1.56], [0.27, 1.66], [0.13, 1.72], [0.1, 1.76]], 24), cloth2, up, 0, 0, 0, { s: [1, 1, 0.72] }); // mantle over the shoulders
    put(la([[0.379, 1.464], [0.3815, 1.474], [0.376, 1.49]], 24), trim, up, 0, 0, 0, { s: [1, 1, 0.725] });
    put(new THREE.OctahedronGeometry(0.036), trim, up, 0, 1.66, 0.168, { s: [1, 1.3, 0.6] });
    if (main === 'ice') { for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.36; put(new THREE.ConeGeometry(0.03, 0.3 - Math.abs(i - 3) * 0.05, 5), trim, up, Math.sin(a) * 0.23, 1.8, Math.cos(a) * 0.17, { r: [-0.55 * Math.cos(a + Math.PI), 0, -Math.sin(a) * 0.75] }); } for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; put(sp(0.05, 8, 6), fur, up, Math.sin(a) * 0.17, 1.7, Math.cos(a) * 0.125); } } // ice crystals behind the neck, fur
    if (main === 'void') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(new THREE.ConeGeometry(0.03 - i * 0.004, 0.24 - i * 0.05, 5), trim, up, s * (0.26 + i * 0.045), 1.69 - i * 0.05, -0.06 + i * 0.03, { r: [-0.35, 0, -s * (0.5 + i * 0.35)] }); // spikes
    put(new THREE.BoxGeometry(0.14, 0.16, 0.05), leather, body, 0.2, 0.95, -0.08, { r: [0, 0.6, 0.05] }); put(new THREE.BoxGeometry(0.146, 0.02, 0.055), trim, body, 0.2, 0.98, -0.08, { r: [0, 0.6, 0.05] }); // the spell book
  } else {
    put(la([[0.19, 1.08], [0.2, 1.17], [0.232, 1.3], [0.262, 1.45], [0.262, 1.55], [0.2, 1.64]], 20), leather, up, 0, 0, 0, { s: [1, 1, 0.73] });
    for (const s of RO ? [1] : [-1, 1]) put(new THREE.TorusGeometry(0.29, 0.02, 5, 28), dark, up, 0, 1.4, 0, { r: [Math.PI / 2, s * 0.66, 0], s: [0.96, 0.7, 1.7] });
    if (RD) { put(cy(0.05, 0.05, 0.02, 12), gold, up, 0, 1.4, 0.2, { r: [Math.PI / 2, 0, 0] }); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; put(new THREE.ConeGeometry(0.068, 0.17, 5), fur, up, Math.sin(a) * 0.265, 1.63 + (i % 2) * 0.02, Math.cos(a) * 0.175, { r: [Math.cos(a) * 2.25, 0, -Math.sin(a) * 2.25] }); } } // fur over the shoulders
  }
  { const tm = new THREE.MeshStandardMaterial({ map: Tex.hanging(`tab_${kind}_${tc}`, tc, 0xd8b25a, KN ? EMBLEMS.knight : null, 3), roughness: 0.88, envMapIntensity: 0.3 }); this.mats.push(tm); this.fxMats.push(tm); kit.tabard = tm; }
  if (!MG && !RG) for (const z of [1, -1]) put(new THREE.BoxGeometry(KN ? 0.22 : 0.18, KN ? 0.5 : 0.4, 0.014), kit.tabard, body, 0, KN ? 0.8 : 0.86, z * (KN ? 0.205 : 0.16), { r: [z * -0.05, 0, 0] }); // tabard in the team's color
  put(new THREE.TorusGeometry(0.2, 0.026, 7, 24), leather, body, 0, 1.09, 0, { r: [Math.PI / 2, 0, 0], s: [1.02, 0.76, 1.5] }); put(new THREE.BoxGeometry(0.085, 0.075, 0.03), gold, body, 0, 1.09, 0.158); put(new THREE.BoxGeometry(0.05, 0.042, 0.034), dark, body, 0, 1.09, 0.16);
  // ---- skirt of the robe / tails of the coat / kilt: cloth that gives way to the legs (moved in animate) ----
  if (MG || RG || RD) {
    const y0 = 1.1, y1 = MG ? 0.13 : RG ? 0.46 : 0.62, gap = RG ? 0.42 : 0, g = la(Array.from({ length: 8 }, (_, i) => { const q = i / 7; return [lerp(0.205, MG ? 0.4 : RG ? 0.37 : 0.31, Math.pow(q, 0.8)), lerp(y0, y1, q)]; }), 26, gap, TAU - gap * 2);
    const m = new THREE.MeshStandardMaterial({ map: Tex.hanging(`skirt_${kind}_${main}_${tc}`, RD ? 0x5e4a34 : tc, MG ? el : 0xd8b25a, null, 13), side: THREE.DoubleSide, roughness: 0.88, envMapIntensity: 0.3 });
    for (let i = 0, u = g.attributes.uv; i < u.count; i++) u.setY(i, 1 - u.getY(i));
    const s = this.skirt = new THREE.Mesh(g, m); s.scale.z = 0.8; s.castShadow = true; this.mats.push(m); this.fxMats.push(m); body.add(s); s.userData.rest = Float32Array.from(g.attributes.position.array); s.userData.y0 = y0; s.userData.len = y0 - y1;
  } else this.skirt = null;
  // ---- cloak ----
  {
    const [w, h] = MG ? [0.66, 1.42] : KN ? [0.5, 1.08] : RG ? [0.6, 0.6] : [0.44, 0.75];
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 6, 9).translate(0, -h / 2, 0), new THREE.MeshStandardMaterial({ map: Tex.hanging(`cape_${kind}_${MG ? main : ''}_${tc}`, Gfx.real ? new THREE.Color(tc).lerp(new THREE.Color(0x26262a), 0.42).multiplyScalar(0.62).getHex() : tc, Gfx.real ? new THREE.Color(MG ? el : 0xd8b25a).lerp(new THREE.Color(0x3a3028), 0.35).getHex() : MG ? el : 0xd8b25a, EMBLEMS[MG ? main : kind] || EMBLEMS.ranger, 5), side: THREE.DoubleSide, roughness: 0.96, envMapIntensity: 0.18, color: 0xffffff }));
    this.mats.push(cape.material); this.fxMats.push(cape.material); cape.position.set(0, 1.67, KN ? -0.205 : -0.2); cape.castShadow = true; up.add(cape); this.cape = cape;
    const p = cape.geometry.attributes.position; this.capeX = []; this.capeY = []; for (let i = 0; i < p.count; i++) { this.capeX.push(p.getX(i)); this.capeY.push(p.getY(i)); }
  }
  // ---- head ----
  put(cy(0.055, 0.066, 0.15, 12), skin, up, 0, 1.72, 0);
  const head = this.head = new THREE.Group(); head.position.y = 1.86; up.add(head);
  const face = !(main === 'void' && MG), eyes = new THREE.MeshBasicMaterial({ color: MG && main === 'void' ? 0xd8a8ff : 0x15110d }), white = new THREE.MeshBasicMaterial({ color: 0xcfc6ba });
  const fm = face ? skin : dark;
  put(sp(0.12, 18, 14), fm, head, 0, 0.02, 0, { s: [0.9, 1.1, 1] }); put(sp(0.088), fm, head, 0, -0.062, 0.024, { s: [0.92, 0.85, 1] });
  if (face) {
    put(new THREE.ConeGeometry(0.02, 0.062, 6), skin, head, 0, -0.004, 0.121, { r: [0.35, 0, 0] }); put(sp(0.013, 8, 6), skin, head, 0, -0.03, 0.128); put(new THREE.BoxGeometry(0.05, 0.007, 0.01), dark, head, 0, -0.068, 0.108);
    for (const s of [-1, 1]) { put(sp(0.03, 8, 6), skin, head, s * 0.108, 0, 0, { s: [0.45, 1, 0.8] }); put(new THREE.BoxGeometry(0.045, 0.011, 0.016), dark, head, s * 0.042, 0.052, 0.111, { r: [0, 0, -s * 0.12] }); put(sp(0.028, 8, 6), skin, head, s * 0.055, -0.022, 0.09); }
  }
  for (const s of [-1, 1]) { if (face) { const w = new THREE.Mesh(sp(0.0165, 8, 6), white); w.position.set(s * 0.042, 0.027, 0.102); head.add(w); } const e = new THREE.Mesh(sp(face ? 0.0095 : 0.017, 8, 6), eyes); e.position.set(s * 0.042, 0.027, face ? 0.1145 : 0.115); if (!face) e.scale.set(1.3, 0.55, 0.6); head.add(e); }
  const hairM = mat([0x2b2018, 0x5a3a1e, 0x8a6a3a, 0x1c1a1a, 0x6e6a64][this.id % 5], { roughness: 0.95 }); grain(hairM, Tex.fur(), 0.008);
  if (!MG) put(sp(0.127, 14, 10, 0, TAU, 0, Math.PI * 0.55), hairM, head, 0, 0.03, -0.012, { r: [-0.25, 0, 0], s: [0.95, 1.05, 1.02] });
  if (KN) {
    if (main === 'spear') { // open helm with a nose guard and mail down to the shoulders
      put(la([[0.146, 0.02], [0.148, 0.06], [0.128, 0.135], [0.07, 0.2], [0.012, 0.235]], 20), armor, head); put(new THREE.TorusGeometry(0.147, 0.011, 6, 26), gold, head, 0, 0.035, 0, { r: [Math.PI / 2, 0, 0] }); put(new THREE.BoxGeometry(0.02, 0.1, 0.012), armor, head, 0, -0.005, 0.148);
      put(la([[0.2, -0.2], [0.155, -0.13], [0.14, -0.03], [0.142, 0.04]], 20, 0.62, TAU - 1.24), mail, head, 0, 0, -0.005);
    } else { // closed helm: visor with an eye slit and breathing holes
      put(la([[0.115, -0.15], [0.138, -0.1], [0.142, 0.03], [0.143, 0.07], [0.124, 0.14], [0.075, 0.19], [0.0, 0.205]], 22), armor, head);
      put(la([[0.1, -0.13], [0.15, -0.07], [0.158, -0.01], [0.15, 0.012]], 16, -1.25, 2.5), armor, head, 0, 0, 0.006); put(la([[0.153, 0.042], [0.157, 0.07], [0.136, 0.13]], 16, -1.25, 2.5), armor, head, 0, 0, 0.004);
      const slit = put(la([[0.147, 0.006], [0.147, 0.046]], 16, -1.0, 2.0), dark, head, 0, 0, 0.002); slit.userData.noLine = true;
      for (const s of [-1, 1]) { put(cy(0.02, 0.02, 0.018, 10), gold, head, s * 0.147, 0.03, 0.02, { r: [0, 0, Math.PI / 2] }); for (let i = 0; i < 4; i++) put(sp(0.0065, 6, 5), dark, head, s * (0.028 + i * 0.02), -0.045, 0.158 - i * 0.009); }
      if (main === 'sns') for (let i = 0; i < 9; i++) { const a = -0.5 + i * 0.27; put(new THREE.ConeGeometry(0.038, 0.15, 6), cloth, head, 0, 0.06 + Math.cos(a) * 0.16, -Math.sin(a) * 0.17, { r: [-a, 0, 0], s: [0.55, 1, 1.2] }); } // plume
      else { put(Shape3.blade([[0, 0.006, 0.006], [0.1, 0.012, 0.03], [0.26, 0.008, 0.012]]), gold, head, 0, 0.205, 0.1, { r: [0, Math.PI, 0] }); for (const s of [-1, 1]) put(Shape3.blade([[0, 0.03, 0.008], [0.12, 0.024, 0.006], [0.2, 0, 0]]), armor, head, s * 0.145, 0.07, -0.03, { r: [-1.95, s * 0.35, 0] }); } // crest and wings
    }
  } else if (RG) { // wide hat, one side pinned up, with a feather
    const hat = new THREE.Group(); hat.position.set(0, 0.075, -0.005); hat.rotation.set(-0.08, 0, 0.1); head.add(hat);
    const bg = la([[0.27, 0.012], [0.22, -0.012], [0.15, -0.004], [0.126, 0.012], [0.122, 0.1], [0.108, 0.145], [0.06, 0.158], [0, 0.152]], 28), bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = bp.getZ(i), r = Math.hypot(x, z); if (r > 0.14) bp.setY(i, bp.getY(i) + (x > 0 ? x * x * 2.6 : x * x * 0.4) - z * z * 0.5); } bg.computeVertexNormals();
    leather.side = THREE.DoubleSide; put(bg, leather, hat); put(cy(0.127, 0.129, 0.034, 24, true), cloth, hat, 0, 0.032, 0); put(new THREE.BoxGeometry(0.03, 0.04, 0.012), gold, hat, 0.09, 0.035, 0.092, { r: [0, 0.75, 0] });
    for (let i = 0; i < 6; i++) put(new THREE.ConeGeometry(0.03 - i * 0.002, 0.12, 5), i < 2 ? cloth : fur, hat, 0.128 + i * 0.006, 0.07 + i * 0.035, 0.03 - i * 0.06, { r: [-1.0 - i * 0.13, 0, 0], s: [0.3, 1, 1] });
    if (this.id % 2) { put(sp(0.07, 10, 8), hairM, head, 0, -0.105, 0.055, { s: [0.8, 0.75, 0.75] }); for (const s of [-1, 1]) put(sp(0.026, 8, 6), hairM, head, s * 0.024, -0.05, 0.112, { s: [1.3, 0.45, 0.6] }); }
  } else if (MG) { // deep hood
    const op = main === 'ice' ? 0.98 : 0.88; cloth.side = THREE.DoubleSide;
    put(sp(0.172, 22, 14, Math.PI / 2 + op, TAU - op * 2, 0, Math.PI * 0.84), cloth, head, 0, 0.015, -0.014, { s: [0.98, 1.16, 1.12] }); put(new THREE.ConeGeometry(0.1, 0.24, 12), cloth, head, 0, 0.13, -0.165, { r: [-1.05, 0, 0], s: [0.9, 1, 0.9] });
    { // the edge of the hood: fur on the ice mage, a sewn border on the others
      const edge = (s, th) => { const ph = Math.PI / 2 + s * op, R = 0.175; return new V3(-R * Math.cos(ph) * Math.sin(th) * 0.98, 0.015 + R * Math.cos(th) * 1.16, -0.014 + R * Math.sin(ph) * Math.sin(th) * 1.12); }, pts = [];
      for (let i = 9; i >= 0; i--) pts.push(edge(-1, 0.05 + i * 0.28)); for (let i = 0; i <= 9; i++) pts.push(edge(1, 0.05 + i * 0.28));
      if (main === 'ice') for (const p of pts) { put(sp(0.032, 7, 5), fur, head, p.x, p.y, p.z); } else put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.0085, 6), trim, head);
    }
    if (main === 'fire') { put(sp(0.078, 10, 8), hairM, head, 0, -0.125, 0.06, { s: [0.85, 1.25, 0.7] }); put(new THREE.ConeGeometry(0.05, 0.17, 8), hairM, head, 0, -0.225, 0.075, { r: [Math.PI - 0.15, 0, 0] }); } else if (main === 'ice') put(la([[0.1, -0.13], [0.118, -0.07], [0.112, -0.015]], 14, -1.3, 2.6), under, head, 0, 0, 0.012);
  } else if (RO) { put(sp(0.156, 20, 12, Math.PI / 2 + 0.85, TAU - 1.7, 0, Math.PI * 0.8), dark, head, 0, 0.02, -0.012, { s: [1, 1.12, 1.08] }); dark.side = THREE.DoubleSide; put(la([[0.1, -0.13], [0.118, -0.07], [0.114, -0.012]], 14, -1.3, 2.6), dark, head, 0, 0, 0.012); }
  else { // raider: braided beard, headband
    put(new THREE.TorusGeometry(0.119, 0.013, 6, 22), leather, head, 0, 0.082, 0, { r: [Math.PI / 2 - 0.1, 0, 0], s: [0.95, 1.05, 1] }); put(sp(0.078, 10, 8), hairM, head, 0, -0.1, 0.05, { s: [0.95, 0.95, 0.8] }); put(new THREE.ConeGeometry(0.03, 0.15, 6), hairM, head, 0, -0.2, 0.085, { r: [Math.PI - 0.1, 0, 0] }); put(cy(0.02, 0.02, 0.02, 8), gold, head, 0, -0.2, 0.086);
    put(sp(0.07, 10, 8), hairM, head, 0, 0.0, -0.105, { s: [1.1, 1.6, 0.7] }); for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.012, 0.07, 0.006), cloth, head, s * 0.066, -0.012, 0.097, { r: [0, s * 0.5, 0] }); // war paint
  }
  // ---- arms (the hand stays at -0.63 for the grips) ----
  const mkArm = (x) => {
    const p = new THREE.Group(); p.position.set(x, 1.6, 0); const s = Math.sign(x), e = p.userData.low = new THREE.Group(); e.position.y = -ARM_A; p.add(e);
    const sl = KN ? mail : RD ? skin : RG ? cloth : MG ? cloth : cloth2, glove = KN ? armor : RG || RO ? leather : MG ? under : skin;
    put(sp(0.078), sl, p, 0, -0.01, 0); put(cy(0.07, RD ? 0.062 : 0.058, 0.3), sl, p, 0, -0.16, 0); put(sp(0.06), sl, e, 0, 0, 0); put(cy(0.058, 0.043, 0.26), KN || RD ? sl : MG ? under : sl, e, 0, -0.13, 0);
    if (KN) {
      const pd = sp(0.128, 16, 10, 0, TAU, 0, Math.PI * 0.52); put(pd, armor, p, s * 0.012, 0.012, 0, { r: [0, 0, -s * 0.35], s: [1.08, 0.86, 1.12] });
      for (let i = 0; i < 3; i++) put(la([[0.114 - i * 0.012, -0.1 - i * 0.05], [0.12 - i * 0.012, -0.03 - i * 0.05]], 16, s > 0 ? -0.25 : -2.9, 3.14), armor, p, s * 0.006, 0, 0); // shoulder plates, one over the other
      put(new THREE.TorusGeometry(0.128, 0.008, 5, 20), gold, p, s * 0.012, 0.004, 0, { r: [Math.PI / 2, s * 0.35, 0], s: [1.08, 1.12, 1] });
      put(la([[0.064, -0.27], [0.074, -0.2], [0.074, -0.13]], 14), armor, p); put(sp(0.072, 12, 9), armor, e, 0, 0, -0.012, { s: [1, 0.95, 1] }); put(cy(0.045, 0.03, 0.012, 10), armor, e, s * 0.066, 0, 0, { r: [0, 0, Math.PI / 2] });
      put(la([[0.052, -0.235], [0.056, -0.17], [0.069, -0.08], [0.066, -0.05]], 14), armor, e); put(la([[0.052, -0.26], [0.078, -0.175]], 14), armor, e); // arm guard, flared glove
    } else if (RG) { put(sp(0.1, 14, 8, 0, TAU, 0, Math.PI / 2), cloth2, p, s * 0.01, 0.0, 0, { r: [0, 0, -s * 0.4], s: [1.05, 0.55, 1.1] }); put(la([[0.066, -0.17], [0.088, -0.1], [0.082, -0.09], [0.062, -0.1]], 16), gold, e); put(la([[0.05, -0.26], [0.08, -0.17]], 14), leather, e); }
    else if (MG) { const short = main !== 'fire' && main !== 'life', by = short ? -0.09 : -0.22, br = short ? 0.09 : 0.118; put(la([[br, by], [0.074, -0.02], [0.064, 0.02]], 16), cloth, e); put(la([[br + 0.003, by - 0.004], [br, by + 0.022]], 16), trim, e); if (!short) for (let i = 0; i < 3; i++) put(new THREE.TorusGeometry(0.051 - i * 0.002, 0.006, 5, 14), trim, e, 0, -0.17 - i * 0.03, 0, { r: [Math.PI / 2, 0, 0] }); }
    else { put(la([[0.048, -0.25], [0.056, -0.17], [0.064, -0.07]], 14), leather, e); for (const y of [-0.1, -0.2]) put(new THREE.TorusGeometry(0.058, 0.007, 5, 14), dark, e, 0, y, 0, { r: [Math.PI / 2, 0, 0] }); if (RD) put(la([[0.07, -0.19], [0.073, -0.15]], 14), gold, p); }
    // a hand closed around what it holds
    put(new THREE.BoxGeometry(0.07, 0.07, 0.05), glove, e, 0, -0.285, 0); for (let i = 0; i < 4; i++) { const zx = -0.026 + i * 0.0175; put(cy(0.0105, 0.0095, 0.05, 6), glove, e, zx, -0.335, 0.012, { r: [-0.45, 0, 0] }); put(cy(0.0095, 0.008, 0.036, 6), glove, e, zx, -0.343, 0.038, { r: [-2.0, 0, 0] }); } put(cy(0.0125, 0.01, 0.06, 6), glove, e, -s * 0.042, -0.3, 0.03, { r: [-0.9, 0, s * 0.35] });
    const anchor = new THREE.Group(); anchor.position.y = -ARM_B; e.add(anchor); p.userData.anchor = anchor; up.add(p); return p;
  };
  this.armL = mkArm(0.33); this.armR = mkArm(-0.33);
};
// The skirt hangs on the legs: its front lies along the leg that is forward, its back along the one behind; curled up (rolling, kneeling) it wraps around both.
Fighter.prototype.moveSkirt = function (dt, speed) {
  const s = this.skirt; if (!s) return; const r = s.userData.rest, p = s.geometry.attributes.position, a = p.array, y0 = s.userData.y0;
  const t1 = -this.legL.rotation.x, t2 = -this.legR.rotation.x, s1 = t1 - this.legL.userData.low.rotation.x, s2 = t2 - this.legR.userData.low.rotation.x, lf = t1 >= t2;
  const k = this._sk || (this._sk = [0, 0, 0, 0, 0]), e = 1 - Math.exp(-dt * 24), tuck = clamp((Math.min(t1, t2) - 0.35) / 0.8, 0, 1), kn = 0.4 + 0.6 * tuck;
  const f1 = Math.max(0, lf ? t1 : t2), b0 = lf ? t2 : t1, b1 = b0 < 0 ? b0 : b0 * tuck, want = [f1, lerp(f1, Math.max(-0.2, lf ? s1 : s2), kn), b1, lerp(b1, Math.min(b1, lf ? s2 : s1), kn), tuck];
  for (let i = 0; i < 5; i++) k[i] = lerp(k[i], want[i], e);
  const ph = G.time * (4 + speed) + this.id, sq = 1 - 0.55 * k[4], H0 = s.userData.hip || 0.15; // (how far below the belt the legs turn)
  for (let i = 0; i < a.length; i += 3) {
    const x = r[i], y = r[i + 1], z = r[i + 2], R = Math.hypot(x, z) || 1, c = z / R, w = 0.5 + 0.5 * clamp(c * 1.6, -1, 1), d = y0 - y, an = Math.atan2(x, z);
    const A = lerp(k[2], k[0], w), B = lerp(k[3], k[1], w), hip = Math.min(d, H0), th = clamp(d - H0, 0, 0.47), sh = Math.max(0, d - H0 - 0.47), q = sh > 0 ? B : A * Math.min(1, th / 0.12);
    const wave = Math.sin(an * 4 + ph) * 0.014 * d, off = (z * s.scale.z) * (1 - (1 - sq) * Math.min(1, d * 1.5)) + wave;
    a[i] = x * (1 - (1 - sq) * Math.min(1, d * 1.5) * 0.7) + wave * 0.6;
    a[i + 1] = y0 - hip - Math.cos(A) * th - Math.cos(B) * sh + Math.sin(q) * off;
    a[i + 2] = (Math.sin(A) * th + Math.sin(B) * sh + Math.cos(q) * off) / s.scale.z;
  }
  p.needsUpdate = true; if (this.id % 2 === Math.floor(G.time * 60) % 2) s.geometry.computeVertexNormals();
};

// ---------- the weapons of the eight skill trees ----------
{
  const oldExtra = Fighter.prototype.buildExtra;
  Fighter.prototype.buildExtra = function (w, set, R, L, hold, m) {
    const self = this, put = (geo, mt, p, x, y, z, o) => { const q = new THREE.Mesh(geo, mt); q.castShadow = true; q.position.set(x || 0, y || 0, z || 0); if (o) { if (o.s) q.scale.set(...o.s); if (o.r) q.rotation.set(...o.r); } p.add(q); return q; };
    const rod = (r0, r1, z0, z1, mt, p, seg) => put(new THREE.CylinderGeometry(r1, r0, z1 - z0, seg || 10), mt, p, 0, 0, (z0 + z1) / 2, { r: [Math.PI / 2, 0, 0] });
    const mark = (p, zt, zb) => { const t = new THREE.Object3D(); t.position.z = zt; p.add(t); const b = new THREE.Object3D(); b.position.z = zb; p.add(b); set.tip = t; set.base = b; };
    const glow = (c, o) => new THREE.MeshBasicMaterial({ color: glowOf(this, c), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
    const muzzle = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); set.muzzle = g; };
    const mat = (c, o) => { const x = stdMat(c, o); self.mats.push(x); return x; };
    const oneHand = () => { const s = new THREE.Group(); s.rotation.x = Math.PI / 2 - 0.35; R.add(s); set.blade = s; return s; };
    const wraps = (p, r, z0, z1, n, mt) => { for (let i = 0; i < n; i++) put(new THREE.TorusGeometry(r, 0.006, 4, 12), mt, p, 0, 0, lerp(z0, z1, i / (n - 1)), { r: [0, 0.18, 0] }); };
    const B = Shape3.blade, ball = (r, a, b) => new THREE.SphereGeometry(r, a || 10, b || 8);
    if (!m.steel.map) { m.steel.map = Tex.metal(); m.wood.map = Tex.leather(); m.wood.bumpMap = Tex.leather(); m.wood.bumpScale = 0.003; }
    const part = (names, p) => Paint.part(this, names, Paint.of(this), p);
    switch (w) {
      // the shapes themselves are made in Blender (js/paintdata.js), in one painted material per fighter
      case 'gsword': set.twohand = true; set.edge = new THREE.Group(); hold.add(set.edge); part('gsword', set.edge); set.grips = [0.15, -0.09]; set.holdTilt = -0.8; mark(hold, 1.9, 0.4); return true;
      case 'gaxe': case 'hammer': // a long haft; the head of the axe turns with the swing
        set.twohand = true; if (w === 'hammer') { set.edge = new THREE.Group(); hold.add(set.edge); part(w, set.edge); } else { part(w, hold); set.edge = new THREE.Group(); hold.add(set.edge); part('gaxeH', set.edge); } /* (the hammer turns as a whole: its flat face leads the blow, not its side. user, 2027-01-01) */ set.grips = [0.26, -0.24]; set.holdTilt = -0.95; mark(hold, 1.6, 0.9); return true;
      case 'sns': {
        const s = oneHand(); part('sns', s); mark(s, 1.05, 0.25); const sh = new THREE.Group(); L.add(sh); set.shield = sh; for (const q of part('shield', sh)) { q.position.set(0.04, 0, 0.085); q.userData.boards = true; } /* (in front of the fist. The one rule for every shield there will ever be: the BAR lies at 0, 0, 0 of this group, upright, and never moves, because the fist is laid round it; a skin or a saved place only moves the boards. The bar's own mark is lost when parts are welded together, so it moved along and the fist closed 3.6 inches beside it. user, 2026-12-31: "the grip is critical cause we will use this stuff for skins") */
        if (this.skel) { sh.userData.bar = new THREE.Vector3(0, 1, 0); const bar = (r, l, x, y, z, rx, mt) => { put(new THREE.CylinderGeometry(r, r, l, 14), mt, sh, x, y, z, { r: [rx, 0, 0] }).userData.bar = true; }; const hide = mat(0x4a3322, { roughness: 0.85, metalness: 0 }), iron = mat(0x34363b, { roughness: 0.5, metalness: 0.75 }); hide.map = Tex.leather(); bar(0.0192, 0.15, 0, 0, 0, 0, hide); for (const y of [-0.078, 0.078]) { bar(0.0215, 0.012, 0, y, 0, 0, iron); bar(0.009, 0.092, 0, y, 0.046, Math.PI / 2, iron); } } /* (what the left fist holds: a wrapped bar on two irons behind the boards. The fist had held nothing) */ return true;
      }
      case 'hatchet': { const s = oneHand(); part('hatchet', s); const hd = set.edge = new THREE.Group(); s.add(hd); part('hatchetH', hd); mark(s, 0.62, 0.15); return true; }
      case 'spear': set.twohand = true; part('spear', hold); set.grips = [-0.1, 0.3]; mark(hold, 2.0, 1.35); return true;
      case 'musket': set.twohand = true; part('musket', hold); set.roots[set.roots.length - 1].scale.setScalar(GUN_SIZE); set.grips = [0.092, 0.41]; muzzle(hold, 0, 0, 1.25); return true;
      case 'life': {
        set.twohand = true; for (const q of part('life', hold)) if (q.geometry.attributes.position) Real.handle(q.geometry, 'life'); const gl = LifeFX.gem(glowOf(this, 0x46e0a8)); gl.position.z = 1.165; hold.add(gl, LifeFX.crystal(glowOf(this, 0x46e0a8))); set.gemGlow = gl; muzzle(hold, 0, 0, 1.28); set.grips = [-0.1, 0.3]; set.holdTilt = -1.15; return true; // (js/lifedata.js, lifefx.js)
      }
      case 'fire': {
        set.twohand = true; part('fire', hold);
        const fl = staffFlame(glowOf(this, 0xff6a00)); fl.position.z = 1.2; hold.add(fl); set.gemGlow = fl; // (a real flame, light.js)
        muzzle(hold, 0, 0, 1.25); set.grips = [-0.1, 0.3]; set.holdTilt = -1.15; return true;
      }
      case 'ice': case 'void': {
        // FULL-ARM takeover from shoulder to fingertips: Ice = rich translucent glacier plates, frost spires & giant sculpted crystal fist; Void = parasitic obsidian alien chitin, wet tendrils, glowing slit-pupil eye & curved horror claws
        const I = w === 'ice', c = I ? 0x3fd0ff : 0xb028ff;
        const plate = mat(I ? 0x1b6ea6 : 0x0b0412, { emissive: I ? 0x041d38 : 0x0d021a, roughness: I ? 0.11 : 0.19, metalness: I ? 0.22 : 0.58, flatShading: I, ...(I ? { transparent: true, opacity: 0.92 } : {}) });
        const core = mat(c, { emissive: I ? 0x1fb8f5 : 0x8d0eff, roughness: 0.12, metalness: 0.05, flatShading: I }); core.emissiveIntensity = I ? 0.65 : 0.98;
        const edge = I ? mat(0x9bdbf5, { emissive: 0x11456b, roughness: 0.26, metalness: 0.15, flatShading: true }) : mat(0x1b0b29, { emissive: 0x090212, roughness: 0.28, metalness: 0.56 });
        if (this.skel) { buildGauntlet(this, w, set, plate, core, edge); muzzle(R, 0, -0.07, 0); }
        else {
        for (const a of [R]) {
          const g = new THREE.Group(); a.add(g); const s = a === R ? -1 : 1; g.scale.setScalar(1.12);
          put(Shape3.lathe([[0.05, 0.02], [0.06, 0.08], [0.076, 0.17], [0.1, 0.25], [0.094, 0.255], [0.07, 0.17]], 16), plate, g); for (const [r, y] of [[0.101, 0.25], [0.071, 0.14], [0.058, 0.045]]) put(new THREE.TorusGeometry(r, 0.0075, 6, 20), edge, g, 0, y, 0, { r: [Math.PI / 2, 0, 0] });
          put(new THREE.BoxGeometry(0.1, 0.085, 0.066), plate, g, 0, -0.012, 0); put(B([[0, 0.05, 0.012], [0.09, 0.042, 0.018], [0.12, 0, 0.004]]), edge, g, 0, 0.05, -0.036, { r: [Math.PI / 2, 0, 0] });
          for (let i = 0; i < 4; i++) { const x = -0.037 + i * 0.0245; put(ball(0.0165, 8, 6), edge, g, x, -0.058, -0.016); put(new THREE.CylinderGeometry(0.0145, 0.0135, 0.05, 7), plate, g, x, -0.082, -0.002, { r: [-0.35, 0, 0] }); if (I) put(new THREE.CylinderGeometry(0.0125, 0.009, 0.042, 7), plate, g, x, -0.117, 0.018, { r: [-0.8, 0, 0] }); else put(new THREE.ConeGeometry(0.0125, 0.105, 6), edge, g, x, -0.14, 0.026, { r: [Math.PI - 0.55, 0, 0] }); }
          put(new THREE.CylinderGeometry(0.016, 0.012, 0.07, 7), plate, g, -s * 0.062, -0.035, 0.03, { r: [-0.7, 0, s * 0.4] });
          if (I) for (const [x, y, z, h, rx, rz] of [[s * 0.06, 0.2, -0.03, 0.26, -0.5, -s * 0.75], [s * 0.075, 0.13, 0.02, 0.19, 0.2, -s * 1.0], [s * 0.03, 0.17, -0.07, 0.21, -1.0, -s * 0.3], [s * 0.055, 0.08, -0.045, 0.13, -0.6, -s * 1.05]]) put(new THREE.CylinderGeometry(0.001, 0.03, h, 5), core, g, x, y, z, { r: [rx, 0.4, rz] });
          else { put(ball(0.031, 14, 10), core, g, 0, 0.0, -0.036, { s: [1, 1, 0.6] }); for (let i = 0; i < 3; i++) put(new THREE.ConeGeometry(0.018, 0.12 - i * 0.02, 5), edge, g, s * (0.07 + i * 0.006), 0.21 - i * 0.055, -0.02, { r: [-0.4, 0, -s * 0.95] }); for (const x of [-0.03, 0.03]) put(B([[0, 0.005, 0.005], [0.17, 0.003, 0.003]]), core, g, x, 0.21, -0.074, { r: [Math.PI / 2 - 0.16, 0, 0] }); }
          const h = new THREE.Mesh(ball(0.12, 12, 8), glow(c, 0.22)); h.position.y = -0.05; a.add(h); if (a === R) set.gemGlow = h;
        }
        muzzle(R, 0, -0.1, 0.2);
        }
        if (!I) { const s = oneHand(); buildRiftBlade(this, s); s.visible = false; set.vblade = s; mark(s, 1.3, 0.2); }
        return true;
      }
    }
    return oldExtra.call(this, w, set, R, L, hold, m);
  };
}

// ---------- weapon pictures for the bars, the scoreboard and the menus ----------
const WICON = {
  gsword: ['#e8d9a8', '<path d="M26.5 3 29 5.5 14.5 20.5 11.5 17.500Z" fill="#f2f4f8"/><path d="M7.5 15.5 16.5 24.5" stroke="#ffd873" stroke-width="3" stroke-linecap="round"/><path d="M11.5 20.5 5.5 26.5" stroke="#b98a4a" stroke-width="3" stroke-linecap="round"/><circle cx="4.8" cy="27.2" r="2.2" fill="#ffd873"/>'],
  gaxe: ['#ff8a5c', '<path d="M6 29 21 6" stroke="#c98d52" stroke-width="3" stroke-linecap="round"/><path d="M17 5C24 2 30 7 29.500 17 25 13 21 13 16.500 15.500L13.500 11.500Z" fill="#f2f4f8"/><path d="M15.500 5.500C11 3.500 7 5.500 5.500 10.500 9 9.500 11 10.500 12.500 12Z" fill="#b8c0cc"/>'],
  hammer: ['#e0c08a', '<path d="M6 28 17 13" stroke="#c98d52" stroke-width="3.2" stroke-linecap="round"/><path d="M12 5.500 25.500 15.500 21 21.500 7.500 11.500Z" fill="#8b94a3"/><path d="M12 5.500 15.500 8 11 14 7.500 11.500ZM22 13 25.500 15.500 21 21.500 17.500 19Z" fill="#f2f4f8"/>'],
  hatchet: ['#ff9a4a', '<path d="M7 28 19 7" stroke="#c98d52" stroke-width="3" stroke-linecap="round"/><path d="M15.5 6.5 21 3.500C27 5 29.5 10 28 17 24.5 13.5 21 13 17.5 14.500L14 12.500Z" fill="#f2f4f8"/><path d="M14 6 9.5 6.5 12 10Z" fill="#cfd6df"/>'],
  spear: ['#9ddc7a', '<path d="M4 28 21 11" stroke="#c98d52" stroke-width="2.6" stroke-linecap="round"/><path d="M29 3 26 13 21.5 12.5 19.5 10.5 19 6Z" fill="#f2f4f8"/><path d="M16.5 11 21 15.5" stroke="#ff6a5a" stroke-width="2.6" stroke-linecap="round"/>'],
  sns: ['#7fb4ff', '<path d="M29 3 14 18" stroke="#f2f4f8" stroke-width="3" stroke-linecap="round"/><path d="M4 9 12 6.5 20 9V17C20 23 16 27 12 29 8 27 4 23 4 17Z" fill="#4f86d8" stroke="#ffd873" stroke-width="1.8"/><path d="M12 9V26M6.5 15H17.5" stroke="#ffd873" stroke-width="2"/>'],
  musket: ['#d8b98a', '<path d="M12 18 29 6" stroke="#cfd6df" stroke-width="2.8" stroke-linecap="round"/><path d="M2.5 24 11 16.5 17 13.5 18.5 16 13 20.5 7 28.500Z" fill="#b5713a"/><path d="M12.5 15 11.5 11.5 15 12.500Z" fill="#cfd6df"/><path d="M13 21.500Q15.5 24 17 19" stroke="#ffd873" stroke-width="1.5" fill="none"/>'],
  fire: ['#ff7a2a', '<path d="M5 29 16 16" stroke="#a8683a" stroke-width="3" stroke-linecap="round"/><path d="M20 2C27 7 29 13 25 17.5 22 21 15.5 20.5 14.5 15.5 14 12 16.5 10.5 17 8 18.8 9 19.6 10.2 19.8 11.5 21.3 9 21.2 5.5 20 2Z" fill="#ff8a2a"/><path d="M20.5 11.500C23.5 14 22.5 18 19.5 18 17 18 16.5 15.5 18 14Z" fill="#ffe08a"/>'],
  ice: ['#7fdcff', '<path d="M9 30V21L5 15 7.5 13.5 10.5 17V7.500H13.500V14H14.500V5H17.500V14H18.500V6.500H21.500V15H22.500V10H25.500V21L22 25.500V30Z" fill="#bfeaff"/><g stroke="#1f6fa8" stroke-width="1.7" stroke-linecap="round"><path d="M17 17.500V26.500M13.1 19.8 20.9 24.200M20.9 19.8 13.1 24.2"/></g>'],
  void: ['#b070ff', '<path d="M9 30V21L4.5 14 8 14 10.5 17 10 6 13.5 13.500H14.500L16 3 17.5 13.500H18.500L22 5 21.5 15H22.500L27 9 25.5 21 22 25.500V30Z" fill="#b98aff"/><ellipse cx="16.8" cy="21.5" rx="5" ry="3.4" fill="#1a0a2e"/><circle cx="16.8" cy="21.5" r="1.7" fill="#f0c8ff"/>']
};
// pictures of the real weapons for the menus, made from the game's own models
const wPic = (w) => `<img class="wpic" src="img/w_${w}.webp?v=1" alt="" draggable="false">`;
const wIc = (w, cls) => { const i = WICON[w]; return i ? `<span class="wic ${cls || ''}" style="--w:${i[0]}" title="${WEAPONS[w].name}"><svg viewBox="0 0 32 32" fill="none">${i[1]}</svg></span>` : `<span class="wic em ${cls || ''}" style="--w:${WEAPONS[w].color || '#ccc'}" title="${WEAPONS[w].name}">${WEAPONS[w].icon}</span>`; };

// ---------- hide the real right arm & its armor piece on EVERY skin when Ice or Void Gauntlet replaces it ----------
const _noArmCache = new WeakMap();
function maskRightArm(f, on) {
  if (!f.skel || !f.armR) return;
  const armBones = new Set();
  const addB = (obj) => { const idx = f.skel.bones.indexOf(obj); if (idx >= 0) armBones.add(idx); };
  addB(f.armR);
  if (f.armR.userData.low) addB(f.armR.userData.low);
  if (f.armR.userData.tw) { addB(f.armR.userData.tw[0]); addB(f.armR.userData.tw[1]); }
  if (f.armR.userData.hand) addB(f.armR.userData.hand); const share = f.skel.bones.map((_, b) => (typeof Gauntlet !== 'undefined' ? Gauntlet.parts(f.skel)[b].reduce((a, [k, y]) => a + (armBones.has(k) ? y : 0), 0) : armBones.has(b) ? 1 : 0)); // (the helper joints of elbow, shoulder and wrist too: specks of bare skin stayed there)
  const wRoots = new Set();
  if (f.wsets) for (const k in f.wsets) for (const r of f.wsets[k].roots) wRoots.add(r);
  const inW = (obj) => { for (let p = obj; p; p = p.parent) if (wRoots.has(p)) return true; return false; };
  // Hide/restore any rigid armor pieces attached directly to the right arm bones (pauldrons, elbow guards, bracers)
  for (const joint of [f.armR, f.armR.userData.low, f.armR.userData.tw && f.armR.userData.tw[0], f.armR.userData.tw && f.armR.userData.tw[1], f.armR.userData.hand]) {
    if (!joint) continue;
    for (const c of joint.children) {
      if (wRoots.has(c) || c === f.armR.userData.low || c === f.armR.userData.hand || c === f.armR.userData.anchor) continue;
      if (f.armR.userData.tw && (c === f.armR.userData.tw[0] || c === f.armR.userData.tw[1])) continue;
      if (on) { if (c.visible && !c.userData._armHid) { c.visible = false; c.userData._armHid = true; } }
      else if (c.userData._armHid) { c.visible = true; delete c.userData._armHid; }
    }
  }
  // Mask triangles belonging to the right arm on every SkinnedMesh of the fighter (works for Raven, Seraph, Wraith, Halo, Knight, Mage, Raider, Ranger, and bare underwear!)
  if (!f.skins) return;
  for (const list of f.skins) for (const m of list) {
    if (!m || inW(m) || !m.geometry) continue;
    if (!on) {
      if (m.userData._armFull && m.geometry === m.userData._armCut) {
        m.geometry = m.userData._armFull;
        delete m.userData._armFull; delete m.userData._armCut;
      }
      continue;
    }
    const g0 = m.geometry === m.userData._armCut ? m.userData._armFull : m.geometry;
    if (m.userData._armFull === g0 && m.geometry === m.userData._armCut) continue;
    const si = g0.attributes && g0.attributes.skinIndex, sw = g0.attributes && g0.attributes.skinWeight;
    if (!si || !sw) continue;
    let cut = _noArmCache.get(g0);
    if (!cut) {
      const idx = g0.index, nVert = g0.attributes.position.count;
      const isArm = new Uint8Array(nVert);
      for (let v = 0; v < nVert; v++) {
        let wArm = 0;
        for (let k = 0; k < 4; k++) wArm += sw.array[v * 4 + k] * (share[si.array[v * 4 + k]] || 0);
        if (wArm > 0.42) isArm[v] = wArm > 0.62 ? 2 : 1;
      }
      const keep = [];
      if (idx) {
        const arr = idx.array;
        for (let t = 0; t < arr.length; t += 3) {
          const a = arr[t], b = arr[t + 1], c = arr[t + 2];
          if (isArm[a] + isArm[b] + isArm[c] < 2) keep.push(a, b, c);
        }
        if (keep.length < arr.length) {
          cut = g0.clone();
          cut.setIndex(keep);
        }
      } else {
        for (let t = 0; t < nVert; t += 3) {
          if (isArm[t] + isArm[t + 1] + isArm[t + 2] < 2) keep.push(t, t + 1, t + 2);
        }
        if (keep.length < nVert) {
          cut = g0.clone();
          cut.setIndex(keep);
        }
      }
      if (!cut) cut = g0;
      _noArmCache.set(g0, cut);
    }
    if (cut !== g0) {
      m.userData._armFull = g0;
      m.userData._armCut = cut;
      m.geometry = cut;
    }
  }
}

// ---------- FULL-ARM gauntlets (shoulder -> upper arm -> forearm -> oversized fist / alien claw) ----------
function gauntletTick(f, dt) {
  const fx = f.gauntFx; if (!fx) return;
  maskRightArm(f, true);
  const t = G.time + (f.id || 0) * 1.7;
  if (fx.core) fx.core.emissiveIntensity = fx.baseE + Math.sin(t * (fx.ice ? 2.2 : 3.6)) * (fx.ice ? 0.14 : 0.28);
  if (fx.eye) {
    const bl = Math.pow(Math.max(0, Math.sin(t * 0.52)), 26);
    fx.eye.scale.set(1, Math.max(0.16, 1 - bl * 0.86), 1 + Math.sin(t * 2.9) * 0.05);
  }
  if (fx.motes) fx.motes.forEach((m, i) => {
    const a = t * m.sp + m.ph;
    m.o.position.set(m.cx + Math.cos(a) * m.r, m.cy + Math.sin(a * 1.3 + i) * m.bob, m.cz + Math.sin(a) * m.r);
    m.o.rotation.x += dt * m.rx; m.o.rotation.y += dt * m.ry;
  });
  if (fx.halo) fx.halo.opacity = (fx.ice ? 0.09 : 0.14) + 0.03 * Math.sin(t * 3.4);
  if (fx.tendrils) fx.tendrils.forEach((q, i) => {
    q.rotation.z = q.userData.rz + Math.sin(t * 2.4 + i * 1.4) * 0.045;
    q.rotation.x = q.userData.rx + Math.cos(t * 1.9 + i * 1.9) * 0.035;
  });
}
function buildGauntlet(f, w, set, plate, core, edge) {
  const I = w === 'ice', FE = f.look.body === 1, sc = FE ? 0.90 : 1.0;
  const arm = f.armR, A = Human.P.armA, W = Human.P.armW; // 0.325 upper, 0.272 fore
  const upG = new THREE.Group(), loG = new THREE.Group(), haG = new THREE.Group();
  arm.add(upG); arm.userData.tw[0].add(loG); arm.userData.hand.add(haG);
  set.roots.push(upG, loG, haG);
  const put = (geo, mt, par, x, y, z, r, s) => {
    const q = new THREE.Mesh(geo, mt); q.castShadow = true; q.position.set(x, y, z);
    if (r) q.rotation.set(r[0], r[1], r[2]); if (s) q.scale.set(s[0], s[1], s[2]); par.add(q); return q;
  };
  const tube = (pts, r0, seg, mt, par, taper) => {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    const g = new THREE.TubeGeometry(c, seg || 14, r0, 7, false);
    if (taper) {
      const pos = g.attributes.position, n = pos.count, v = new THREE.Vector3(), p0 = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const u = Math.min(1, Math.floor(i / 8) / (seg || 14));
        const k = lerp(1, taper, u);
        c.getPointAt(u, p0); v.fromBufferAttribute(pos, i).sub(p0).multiplyScalar(k).add(p0);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
    }
    const q = new THREE.Mesh(g, mt); q.castShadow = true; par.add(q); return q;
  };
  const motes = [], tendrils = [];
  const mkMote = (par, cx, cy, cz, r, sz, mt, sp, bob, ph) => {
    const o = new THREE.Mesh(new THREE.OctahedronGeometry(sz, 0), mt); par.add(o);
    motes.push({ o, cx, cy, cz, r, sp, bob, ph, rx: 1.4, ry: 1.9 });
  };
  // Now that the real right arm & its armor are HIDDEN, these sleek anatomical proportions ARE the arm itself!
  const rU = 0.056 * sc, rE = 0.048 * sc, rW = 0.036 * sc;
  const darkIron = new THREE.MeshStandardMaterial({ color: I ? 0x1b2e40 : 0x13061d, roughness: 0.30, metalness: 0.86, flatShading: I });
  const frost = new THREE.MeshStandardMaterial({ color: 0xaadff5, emissive: 0x154b70, emissiveIntensity: 0.16, roughness: 0.30, metalness: 0.10, flatShading: true });
  const deepIce = new THREE.MeshStandardMaterial({ color: 0x0d4269, emissive: 0x03182e, roughness: 0.14, metalness: 0.25, flatShading: true });
  const darkVein = new THREE.MeshStandardMaterial({ color: 0x1a0629, emissive: 0x260542, emissiveIntensity: 0.35, roughness: 0.20, metalness: 0.45 });
  const boneHorn = new THREE.MeshStandardMaterial({ color: 0x624580, emissive: 0x160526, roughness: 0.38, metalness: 0.28 });
  const slitBlack = new THREE.MeshBasicMaterial({ color: 0x030006 });
  const irisHot = new THREE.MeshBasicMaterial({ color: 0xe05cff });
  f.mats.push(darkIron, frost, deepIce, darkVein, boneHorn, slitBlack, irisHot);

  if (I) {
    // ================= ICE GAUNTLET: Glacier-bound full arm + MASSIVE sculpted faceted ice fist =================
    // 1) Shoulder cap sealing cleanly into torso socket + 4 sweeping translucent spires
    put(new THREE.SphereGeometry(rU * 1.48, 7, 5), deepIce, upG, 0.004 * sc, 0.008, 0, [0, 0.2, 0.56], [1.15, 0.95, 1.1]);
    put(new THREE.SphereGeometry(rU * 1.30, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.52), frost, upG, -0.018 * sc, 0.028, 0, [0, 0.5, 0.52], [0.98, 0.72, 1.02]);
    for (const [x, y, z, h, r, rx, rz, mt] of [
      [-rU * 1.12, 0.082, -0.015, 0.21, 0.028, -0.22, 0.68, core],
      [-rU * 0.96, 0.052,  0.048, 0.145, 0.022,  0.30, 0.88, plate],
      [-rU * 1.08, 0.032, -0.064, 0.165, 0.024, -0.54, 0.82, frost],
      [-rU * 0.52, 0.098, -0.036, 0.135, 0.020, -0.42, 0.40, edge]
    ]) put(new THREE.ConeGeometry(r, h, 5), mt, upG, x, y, z, [rx, 0.4, rz]);

    // 2) Sleek sculpted upper-arm glacier limb + overlapping crystal plates
    put(new THREE.CylinderGeometry(rU * 1.12, rE * 1.08, A * 1.02, 7, 1), deepIce, upG, 0, -A * 0.50, 0);
    for (const [y, rt, rb, tilt, mt] of [
      [-0.085, rU * 1.28, rU * 1.12, 0.10, plate],
      [-0.170, rU * 1.20, rE * 1.14, 0.05, edge],
      [-0.255, rE * 1.22, rE * 1.09, -0.04, plate]
    ]) put(new THREE.CylinderGeometry(rt, rb, 0.074, 7, 1), mt, upG, 0, y, 0, [0, 0.35, tilt]);
    for (const y of [-0.11, -0.23]) put(new THREE.TorusGeometry(rU * 1.10, 0.007, 5, 12), darkIron, upG, 0, y, 0, [Math.PI / 2, 0, 0]);
    put(new THREE.BoxGeometry(0.015, 0.24, 0.018), core, upG, -rU * 1.20, -0.17, 0.004, [0, 0, 0.02]);
    for (const [y, z, h, rz] of [[-0.145, -0.018, 0.105, 2.25], [-0.225, 0.018, 0.090, 2.38]])
      put(new THREE.ConeGeometry(0.017, h, 5), frost, upG, -rU * 1.24, y, z, [0.15, 0.3, rz]);

    // 3) Jagged glacier elbow joint
    put(new THREE.SphereGeometry(rE * 1.18, 7, 5), deepIce, loG, 0, 0.0, 0);
    put(new THREE.OctahedronGeometry(rE * 1.15, 0), plate, loG, -rE * 0.54, -0.005, -rE * 0.26, [0.2, 0.4, 0.45], [0.95, 1.12, 1.12]);
    put(new THREE.ConeGeometry(0.024, 0.135, 5), core, loG, -rE * 1.04, 0.048, -rE * 0.40, [-0.42, 0.2, 0.92]);
    put(new THREE.ConeGeometry(0.018, 0.095, 5), frost, loG, -rE * 0.85, -0.025, -rE * 0.60, [-0.62, 0.2, 1.12]);

    // 4) Sleek tapered forearm ice limb (flaring dramatically into the giant fist!)
    put(new THREE.CylinderGeometry(rE * 1.16, rW * 1.38, W * 1.04, 7, 1), deepIce, loG, 0, -W * 0.50, 0);
    for (const [u, len, ex, mt] of [[0.18, 0.080, 0.012, plate], [0.48, 0.086, 0.018, edge], [0.78, 0.092, 0.024, plate]]) {
      const y = -W * u, rad = lerp(rE, rW * 1.25, u) * 1.14 + ex;
      put(new THREE.CylinderGeometry(rad, rad * 1.08, len, 7, 1), mt, loG, 0, y, 0, [0, 0.3 * u, 0.04]);
    }
    for (const y of [-0.072, -0.175]) put(new THREE.TorusGeometry(lerp(rE, rW * 1.25, -y / W) * 1.18, 0.007, 5, 12), darkIron, loG, 0, y, 0, [Math.PI / 2, 0, 0]);
    put(new THREE.BoxGeometry(0.016, W * 0.88, 0.020), core, loG, -rE * 1.24, -W * 0.49, 0.002, [0, 0, -0.02]);
    for (const [a, y, h, r, tilt] of [
      [0.06, -0.08, 0.165, 0.023, 2.38],
      [0.54, -0.115, 0.13, 0.018, 2.48],
      [-0.50, -0.11, 0.135, 0.019, 2.45],
      [0.14, -0.185, 0.115, 0.016, 2.35],
      [-0.22, -0.22, 0.085, 0.013, 2.32]
    ]) {
      const rad = lerp(rE, rW * 1.25, -y / W) * 1.16;
      const g = new THREE.Group(); g.position.set(-Math.cos(a) * rad, y, Math.sin(a) * rad); g.rotation.y = a; loG.add(g);
      put(new THREE.ConeGeometry(r, h, 5), a === 0.06 || a === 0.14 ? core : frost, g, -h * 0.24, h * 0.34, 0, [0, 0.35, tilt - Math.PI]);
    }

    // 5) *** THE BIG SCULPTED ICE FIST *** (~1.8x hand size — unmistakably HUGE next to the sleek frost arm!)
    put(new THREE.CylinderGeometry(rW * 1.48, rW * 1.98, 0.062, 7, 1), darkIron, haG, -0.002, -0.010, 0);
    put(new THREE.CylinderGeometry(rW * 1.56, rW * 2.02, 0.044, 7, 1), edge, haG, -0.003, -0.026, 0);
    put(new THREE.CylinderGeometry(0.076 * sc, 0.082 * sc, 0.110 * sc, 6, 1), deepIce, haG, -0.008 * sc, -0.086 * sc, 0.004, [0, 0.52, 0], [0.96, 1.0, 1.06]);
    put(new THREE.OctahedronGeometry(0.080 * sc, 1), plate, haG, -0.018 * sc, -0.084 * sc, 0.004, [0.18, 0.22, 0.12], [0.94, 0.94, 1.06]);
    put(new THREE.OctahedronGeometry(0.041 * sc, 0), darkIron, haG, -0.082 * sc, -0.078 * sc, 0.004, [0, 0, 0], [0.42, 1.28, 1.0]);
    put(new THREE.OctahedronGeometry(0.030 * sc, 0), core, haG, -0.092 * sc, -0.078 * sc, 0.004, [0, 0, 0], [0.42, 1.22, 0.94]);
    for (let i = 0; i < 4; i++) {
      const z = (0.050 - i * 0.033) * sc, len = [0.076, 0.086, 0.080, 0.066][i] * sc;
      put(new THREE.OctahedronGeometry(0.025 * sc, 0), i % 2 ? deepIce : frost, haG, -0.050 * sc, -0.144 * sc, z, [0.2, 0.15, 0.3], [1.18, 0.88, 0.92]);
      put(new THREE.BoxGeometry(0.036 * sc, len, 0.025 * sc), i === 1 ? edge : plate, haG, -0.016 * sc, -0.166 * sc, z, [0, 0, -0.78]);
      put(new THREE.ConeGeometry(0.013 * sc, (0.066 + (i === 1 ? 0.026 : 0)) * sc, 5), i === 1 || i === 2 ? core : frost, haG, -0.074 * sc, -0.149 * sc, z, [0, 0, 1.72]);
    }
    put(new THREE.BoxGeometry(0.044 * sc, 0.070 * sc, 0.040 * sc), frost, haG, 0.036 * sc, -0.106 * sc, 0.066 * sc, [-0.55, 0.25, -0.35]);
    put(new THREE.ConeGeometry(0.017 * sc, 0.058 * sc, 5), deepIce, haG, 0.024 * sc, -0.135 * sc, 0.080 * sc, [2.1, 0, -0.6]);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.115 * sc, 12, 8), new THREE.MeshBasicMaterial({ color: 0x38c8ff, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.set(-0.026 * sc, -0.096 * sc, 0.004); haG.add(halo); set.gemGlow = halo;
    for (let i = 0; i < 4; i++) mkMote(haG, -0.02 * sc, -0.096 * sc, 0, 0.122 * sc, 0.012 * sc, i % 2 ? core : frost, 1.45 + i * 0.2, 0.04, i * 1.57);
    for (let i = 0; i < 2; i++) mkMote(loG, -0.01 * sc, -W * (0.35 + i * 0.35), 0, 0.092 * sc, 0.011 * sc, core, -1.2 - i * 0.3, 0.025, i * 3.14);
    f.gauntFx = set.gauntFx = { ice: true, core, baseE: 0.65, halo: halo.material, motes };
  } else {
    // ================= VOID GAUNTLET: Alien symbiote / cosmic horror full-arm takeover =================
    // 1) Asymmetric hunched alien shoulder parasite fusing straight into the torso socket + creeping neck tendrils
    put(new THREE.SphereGeometry(rU * 1.46, 12, 8), plate, upG, 0.006 * sc, 0.010, -0.004, [0.05, 0.1, 0.56], [1.18, 0.92, 1.14]);
    for (const [tz, tx, ty] of [[0.032, 0.068, 0.045], [-0.035, 0.078, 0.058], [0.0, 0.055, 0.074]])
      tube([[-rU * 0.62, 0.025, tz], [-0.005, 0.066, tz * 0.9], [tx, ty, tz * 0.45]], 0.014 * sc, 10, darkVein, upG, 0.22);
    for (const [pts, r0, mt] of [
      [[[-rU * 0.88, 0.04, -0.01], [-rU * 1.72, 0.11, -0.04], [-rU * 2.15, 0.20, -0.10]], 0.020 * sc, boneHorn],
      [[[-rU * 0.82, 0.02, -0.045], [-rU * 1.52, 0.068, -0.095], [-rU * 1.85, 0.13, -0.16]], 0.016 * sc, boneHorn],
      [[[-rU * 0.78, 0.03, 0.038], [-rU * 1.45, 0.08, 0.055], [-rU * 1.72, 0.15, 0.025]], 0.015 * sc, plate]
    ]) tube(pts, r0, 12, mt, upG, 0.12);

    // 2) Sleek dark glossy alien obsidian upper arm + split bone ribs + wriggling tendrils + organic glowing veins
    put(new THREE.CylinderGeometry(rU * 1.08, rE * 1.04, A * 1.02, 12, 1), plate, upG, 0, -A * 0.50, 0);
    for (const [y, tilt, s] of [[-0.085, 0.18, 1.16], [-0.155, -0.12, 1.12], [-0.225, 0.14, 1.10], [-0.285, -0.08, 1.08]])
      put(new THREE.TorusGeometry(lerp(rU, rE, -y / A) * s, 0.0095 * sc, 6, 14), edge, upG, 0, y, 0, [Math.PI / 2 + tilt, 0, 0.10]);
    tube([[-rU * 1.14, -0.04, 0.005], [-rU * 1.18, -0.12, -0.018], [-rE * 1.15, -0.21, 0.020], [-rE * 1.14, -0.29, -0.008]], 0.0095 * sc, 14, core, upG, 0.85);
    for (let i = 0; i < 4; i++) {
      const a0 = i * Math.PI * 0.5 + 0.3, pts = [];
      for (let k = 0; k <= 5; k++) {
        const u = k / 5, a = a0 + u * 2.1 * (i % 2 ? 1 : -1), rr = lerp(rU, rE, u) * 1.16;
        pts.push([Math.cos(a) * rr, -0.03 - u * (A - 0.03), Math.sin(a) * rr]);
      }
      const td = tube(pts, 0.009 * sc, 14, i % 2 ? darkVein : boneHorn, upG, 0.45); td.userData = { rx: 0, rz: 0 }; tendrils.push(td);
    }

    // 3) Alien elbow joint carapace + curved bone spur
    put(new THREE.SphereGeometry(rE * 1.18, 10, 8), plate, loG, 0, 0, 0);
    tube([[-rE * 0.65, -0.01, -0.02], [-rE * 1.56, 0.055, -0.06], [-rE * 1.96, 0.14, -0.11]], 0.018 * sc, 12, boneHorn, loG, 0.12);

    // 4) Sleek dark segmented alien forearm + glowing branching rift veins + curved spines + living tendrils
    put(new THREE.CylinderGeometry(rE * 1.12, rW * 1.24, W * 1.04, 12, 1), plate, loG, 0, -W * 0.50, 0);
    for (const [u, len, ex, tilt] of [[0.16, 0.066, 0.012, 0.14], [0.40, 0.070, 0.016, -0.10], [0.64, 0.066, 0.014, 0.11], [0.86, 0.058, 0.012, -0.06]]) {
      const y = -W * u, rad = lerp(rE, rW, u) * 1.14 + ex;
      put(new THREE.CylinderGeometry(rad, rad * 0.94, len, 10, 1), edge, loG, 0, y, 0, [tilt, 0.4 * u, 0.05]);
    }
    tube([[-rE * 1.18, -0.02, 0.012], [-rE * 1.20, -0.09, -0.015], [-lerp(rE, rW, 0.62) * 1.22, -0.17, 0.022], [-rW * 1.30, -0.25, -0.004]], 0.0105 * sc, 16, core, loG, 0.72);
    tube([[-rE * 1.12, -0.05, -0.028], [-lerp(rE, rW, 0.45) * 1.18, -0.13, -0.042], [-rW * 1.22, -0.22, -0.022]], 0.0075 * sc, 12, core, loG, 0.55);
    for (const [y, h, dz] of [[-0.075, 0.15, -0.005], [-0.145, 0.125, 0.012], [-0.21, 0.10, -0.010]]) {
      const rad = lerp(rE, rW, -y / W) * 1.16;
      tube([[-rad, y, dz], [-rad - h * 0.46, y + h * 0.34, dz - 0.016], [-rad - h * 0.64, y + h * 0.76, dz - 0.036]], 0.0135 * sc, 10, boneHorn, loG, 0.10);
    }
    for (let i = 0; i < 3; i++) {
      const a0 = i * 2.1, pts = [];
      for (let k = 0; k <= 5; k++) {
        const u = k / 5, a = a0 + u * 3.0, rr = lerp(rE, rW, u) * 1.20;
        pts.push([Math.cos(a) * rr, -0.02 - u * (W - 0.01), Math.sin(a) * rr]);
      }
      const td = tube(pts, 0.008 * sc, 14, darkVein, loG, 0.38); td.userData = { rx: 0, rz: 0 }; tendrils.push(td);
    }

    // 5) *** ALIEN MAW-EYE & SLEEK CURVED HORROR CLAWS *** (completely replaces the real right hand!)
    put(new THREE.CylinderGeometry(rW * 1.24, rW * 1.48, 0.046, 10, 1), darkVein, haG, -0.004, -0.010, 0);
    put(new THREE.SphereGeometry(0.056 * sc, 12, 8), plate, haG, -0.012 * sc, -0.066 * sc, 0.002, null, [0.95, 1.18, 1.12]);
    for (const s of [-1, 1])
      put(new THREE.TorusGeometry(0.030 * sc, 0.0095 * sc, 8, 14, Math.PI), darkVein, haG, -0.054 * sc, -0.066 * sc, 0.002 + s * 0.003, [0, Math.PI / 2, s > 0 ? 0 : Math.PI], [1.22, 0.88, 1]);
    const eye = new THREE.Group(); eye.position.set(-0.056 * sc, -0.066 * sc, 0.002); haG.add(eye);
    put(new THREE.SphereGeometry(0.025 * sc, 14, 10), core, eye, 0, 0, 0, null, [0.40, 1.16, 0.90]);
    put(new THREE.SphereGeometry(0.017 * sc, 10, 8), irisHot, eye, -0.005 * sc, 0, 0, null, [0.35, 1.05, 0.80]);
    put(new THREE.BoxGeometry(0.014 * sc, 0.042 * sc, 0.0055 * sc), slitBlack, eye, -0.012 * sc, 0, 0);
    for (let i = 0; i < 4; i++) {
      const z = (0.038 - i * 0.025) * sc, len = [0.122, 0.144, 0.132, 0.106][i] * sc;
      put(new THREE.OctahedronGeometry(0.014 * sc, 0), boneHorn, haG, -0.034 * sc, -0.110 * sc, z);
      tube([[-0.034 * sc, -0.112 * sc, z], [-0.010 * sc, -0.112 * sc - len * 0.56, z * 1.10], [0.030 * sc, -0.112 * sc - len * 0.98, z * 0.96]], 0.0115 * sc, 10, i === 1 || i === 2 ? boneHorn : plate, haG, 0.08);
    }
    tube([[0.024 * sc, -0.078 * sc, 0.054 * sc], [0.044 * sc, -0.118 * sc, 0.074 * sc], [0.024 * sc, -0.165 * sc, 0.056 * sc]], 0.011 * sc, 10, boneHorn, haG, 0.08);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.086 * sc, 12, 8), new THREE.MeshBasicMaterial({ color: 0x9820ff, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.set(-0.054 * sc, -0.066 * sc, 0.002); haG.add(halo); set.gemGlow = halo;
    for (let i = 0; i < 3; i++) mkMote(haG, -0.04 * sc, -0.072 * sc, 0, 0.098 * sc, 0.010 * sc, core, -1.9 - i * 0.35, 0.035, i * 2.09);
    for (let i = 0; i < 2; i++) mkMote(upG, -0.01 * sc, -0.12 - i * 0.12, 0, 0.096 * sc, 0.010 * sc, core, 1.4 + i * 0.4, 0.03, i * 3.14);
    f.gauntFx = set.gauntFx = { ice: false, core, baseE: 0.98, eye, halo: halo.material, motes, tendrils };
  }
}
const mn3 = (...a) => Math.min(...a);
