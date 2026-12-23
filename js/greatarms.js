'use strict';
// The looks of the great axe and the war hammer: cracked ground, rock, the turning blade, the pit, the hook and its chain.
Object.assign(Effects.prototype, {
  // Broken floor: dark cracks with light in them, lying on the ground, that cool down and fade
  crack(p, r, color, dur) {
    if (!this._crack) {
      const seeds = []; for (let i = 0; i < 19; i++) { let a = i / 19 * TAU + rand(-0.13, 0.13), d = 6; const L = rand(150, 246), l = [[a, d]]; while (d < L) { d += rand(16, 38); a += rand(-0.13, 0.13); l.push([a, d]); if (Math.random() < 0.3) seeds.push([[a, d], [a + rand(-0.4, 0.4), d + rand(20, 46)]]); } seeds.push(l); }
      const mk = (w, blur, col) => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.lineJoin = 'round'; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = blur; for (const l of seeds) for (let i = 1; i < l.length; i++) { const [a0, d0] = l[i - 1], [a1, d1] = l[i]; g.lineWidth = Math.max(1, w * (1 - d1 / 290)); g.beginPath(); g.moveTo(256 + Math.cos(a0) * d0, 256 + Math.sin(a0) * d0); g.lineTo(256 + Math.cos(a1) * d1, 256 + Math.sin(a1) * d1); g.stroke(); } return new THREE.CanvasTexture(c); };
      this._crack = [mk(9, 2, '#0c0704'), mk(5, 9, '#fff')];
    }
    const y = groundH(p.x, p.z), turn = rand(0, TAU);
    [[0xffffff, 0.92, false], [color, 1, true]].forEach(([c, o, add], i) => {
      const m = this.mat(c, o, add); m.map = this._crack[i]; const q = new THREE.Mesh(groundRing({ x: p.x, z: p.z }, 0.01, r, 12, 40), m); q.rotation.x = -Math.PI / 2; q.position.set(p.x, y + 0.05 + i * 0.012, p.z);
      const uv = q.geometry.attributes.uv, c1 = Math.cos(turn), s1 = Math.sin(turn); for (let k = 0; k < uv.count; k++) { const u = uv.getX(k) - 0.5, v = uv.getY(k) - 0.5; uv.setXY(k, 0.5 + u * c1 - v * s1, 0.5 + u * s1 + v * c1); }
      this.add(q, dur, (e, u) => { const t = u * dur; m.opacity = o * (i ? Math.max(0, 1 - u * 1.5) : u > 0.6 ? (1 - u) / 0.4 : 1) * Math.min(1, t / 0.05); }, true);
    });
  },
  // Slabs of stone that burst out of the floor, stand a moment and sink back
  rocks(p, h) {
    const y = groundH(p.x, p.z), n = 5; if (!this._rockM) this._rockM = [0x2a231b, 0x1e1915, 0x352c23];
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rand(-0.4, 0.4), d = i ? rand(0.25, 0.6) : 0, k = (i ? rand(0.55, 0.85) : 1.15) * h, m = new THREE.MeshStandardMaterial({ color: pick(this._rockM), roughness: 0.95, flatShading: true });
      const q = new THREE.Mesh(new THREE.ConeGeometry(0.34 * h + 0.08, 1.5 * k, 5), m); q.castShadow = true; q.rotation.set(Math.sin(a) * d * 0.9, rand(0, TAU), -Math.cos(a) * d * 0.9); const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      this.add(q, 1.0, (e, u) => { const s = u < 0.09 ? u / 0.09 : u > 0.62 ? 1 - (u - 0.62) / 0.38 : 1; q.position.set(x, y - 0.75 * k + 1.35 * k * s, z); }, true);
    }
    for (let i = 0; i < 6; i++) this.particle(new V3(p.x, y + 0.2, p.z), new V3(rand(-2.4, 2.4), rand(2.5, 5), rand(-2.4, 2.4)), pick([0x8d8272, 0xb8ab94]), rand(0.05, 0.1), 0.6, 12, false);
    this.smoke(new V3(p.x, y + 0.2, p.z), 1, 0.5);
  },
  // A crater: a sunken dark floor with a sharp glowing rim and broken slabs along it, cracks running through it; the light in it swells until it bursts after `wait` s
  crater(p, r, wait) {
    const y = groundH(p.x, p.z), at = { x: p.x, z: p.z }, dur = wait + 1.5, lay = (ri, ro, m, up, n) => { const q = new THREE.Mesh(groundRing(at, ri, ro, n || 1, 72), m); q.rotation.x = -Math.PI / 2; q.position.set(p.x, y + up, p.z); return q; };
    const dm = this.mat(0x0b0705, 0, false), gm = this.mat(0xff9a30, 0), em = this.mat(0xffdc8a, 0), late = (t) => (t < wait ? 1 : Math.max(0, 1 - (t - wait) / 1.5)), pop = (t) => Math.min(1, t / 0.07);
    this.add(lay(0.01, r, dm, 0.035, 12), dur, (e, u) => { const t = u * dur; dm.opacity = 0.5 * pop(t) * late(t); }, true);
    this.crack(p, r, 0xffa030, dur); this.crack(p, r * 0.97, 0xffd070, dur);
    this.add(lay(0.01, r, gm, 0.055, 12), wait + 0.12, (e, u) => { gm.opacity = 0.05 + 0.26 * u * u; }, true); // (the warning: it gets brighter up to the burst)
    this.add(lay(r - 0.13, r, em, 0.09), dur, (e, u) => { const t = u * dur; em.opacity = (t < wait ? 0.75 + 0.25 * Math.sin(t * 30) : 0.9 * late(t)) * pop(t); }, true);
    if (!this._slabM) { this._slabM = [0x2b251e, 0x352e26, 0x211c17].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true })); this._slabG = new THREE.BoxGeometry(1, 1, 1); this._slabM.forEach(m => (m.userData.keep = true)); }
    const g = new THREE.Group(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + rand(-0.12, 0.12), d = r * rand(0.93, 1.02), q = new THREE.Mesh(this._slabG, this._slabM[i % 3]), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; q.scale.set(rand(0.4, 0.75), 0.14, rand(0.3, 0.5)); q.rotation.set(-rand(0.35, 0.7), a, rand(-0.15, 0.15), 'YXZ'); q.position.set(x, groundH(x, z) + 0.08, z); q.castShadow = true; g.add(q); }
    this.add(g, dur, (e, u) => { const t = u * dur; g.position.y = -0.35 * (1 - pop(t)) - (t > dur - 0.5 ? (t - dur + 0.5) * 0.8 : 0); }, true);
    for (let i = 0; i < 12; i++) { const a = rand(0, TAU), d = r * rand(0.1, 0.6); this.particle(new V3(p.x + Math.sin(a) * d, y + 0.1, p.z + Math.cos(a) * d), new V3(Math.sin(a) * 1.5, rand(2, 4), Math.cos(a) * 1.5), pick([0x8d8272, 0xb8ab94, 0x6f6658]), rand(0.05, 0.11), 0.6, 12, false); }
    this.dust(p);
  },
  // Three waves that roll out to the real edge of the blow, over broken ground
  quake(p, r) {
    const y = groundH(p.x, p.z); this.crack(p, r, 0xffb060, 1.8); this.dust(p);
    for (let k = 0; k < 3; k++) {
      const wm = this.mat(k ? 0xd8b080 : 0xffe0b0, 0); this.wall(wm); const w = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), wm), d = k * 0.12, L = 0.36 + d;
      this.add(w, L, (e, u) => { const t = (u * L - d) / 0.36; w.visible = t > 0; if (t <= 0) return; const s = 0.4 + (r - 0.4) * (1 - Math.pow(1 - t, 2)), h = 0.95 - 0.2 * k; w.scale.set(s, h, s); w.position.set(p.x, y + h / 2, p.z); wm.opacity = 0.95 * (1 - t * t); }, true);
    }
    const em = this.mat(0xffc880, 0), edge = new THREE.Mesh(groundRing({ x: p.x, z: p.z }, r - 0.12, r, 1, 64), em); edge.rotation.x = -Math.PI / 2; edge.position.set(p.x, y + 0.08, p.z); this.add(edge, 1.1, (e, u) => { em.opacity = u < 0.2 ? 0 : 0.85 * (1 - u) / 0.8; }, true);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rand(-0.2, 0.2), d = r * rand(0.5, 0.9), q = new V3(p.x + Math.cos(a) * d, y, p.z + Math.sin(a) * d); q.y = groundH(q.x, q.z); for (let j = 0; j < 2; j++) this.particle(new V3(q.x, q.y + 0.1, q.z), new V3(rand(-0.6, 0.6), rand(3, 5), rand(-0.6, 0.6)), pick([0x8d8272, 0xb8ab94, 0x6f6658]), rand(0.07, 0.13), 0.7, 13, false); }
  },
  // The blade going round: a bright arc chasing itself at the real reach, `n` turns between t0 and t1 (seconds of the move, before its pace). pull = rings that close in
  whirl(f, r, t0, t1, n, color, pull) {
    if (!f) return; const k = slowOf(f.wid, 'ability'), a0 = t0 / k, a1 = t1 / k, L = a1 + 0.22, g = new THREE.Group(), guest = Net.active && !Net.isHost; let my = null;
    if (!this._arc) { const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d'), l = x.createLinearGradient(0, 0, 256, 0); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.6, 'rgba(255,255,255,.3)'); l.addColorStop(0.9, 'rgba(255,255,255,.75)'); l.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = l; x.fillRect(0, 0, 256, 32); this._arc = new THREE.CanvasTexture(c); }
    const strip = (ri, ro, yy, len) => { const N = 40, pos = [], uv = [], ix = []; for (let i = 0; i <= N; i++) { const a = -len + len * i / N, s = Math.sin(a), c = Math.cos(a); pos.push(s * ri, yy, c * ri, s * ro, yy, c * ro); uv.push(i / N, 0, i / N, 1); if (i < N) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); return geo; };
    const ms = [[r * 0.5, r, 0.95, 4.2, color, 0.6], [r * 0.93, r, 0.96, 3.2, 0xffffff, 0.8]].map(([ri, ro, y, len, c, o]) => { const m = this.mat(c, o); m.map = this._arc; const q = new THREE.Mesh(strip(ri, ro, y, len), m); q.frustumCulled = false; g.add(q); return [m, o]; });
    const em = this.mat(color, 0), edge = landMesh(f.pos, r - 0.1, r, em, 0.3, true), all = new THREE.Group(); all.add(g, edge);
    const rings = pull ? [0, 1, 2].map(() => { const m = this.mat(color, 0), q = landMesh(f.pos, r * 0.93, r, m, 0.2, true); all.add(q); return [q, m]; }) : [];
    let end = null;
    this.add(all, L, (e, u) => {
      const t = u * L; if (!my) my = f.act; if (end == null && (!f.alive || (!guest && f.act !== my && t < a1 - 0.05))) end = t; // (the move was broken off)
      g.position.copy(f.pos); const x = clamp((t - a0) / (a1 - a0), 0, 1), s = x * x * (3 - 2 * x); g.rotation.y = f.yaw - 1 + s * TAU * n + 0.4; const o = end != null ? 0 : Math.min(1, Math.max(0, t - a0) / 0.06) * (t > a1 ? Math.max(0, 1 - (t - a1) / 0.2) : 1);
      for (const [m, q] of ms) m.opacity = q * o; em.opacity = 0.8 * o; edge.at(f.pos.x, f.pos.z);
      rings.forEach(([q, m], i) => { const c = (t * 2.6 + i / 3) % 1; q.at(f.pos.x, f.pos.z, Math.max(0.1, 1 - c)); m.opacity = 0.8 * o * Math.sin(c * Math.PI); });
    }, true);
  },
  // The pit: a black funnel with arms that turn inward, a bright rim where it starts to pull, dust drawn to the middle
  vortex(p, r, dur) {
    if (!this._pit) {
      const mk = (fn) => { const c = document.createElement('canvas'); c.width = c.height = 512; fn(c.getContext('2d')); return new THREE.CanvasTexture(c); };
      this._pit = [mk(g => { const l = g.createRadialGradient(256, 256, 0, 256, 256, 256); l.addColorStop(0, 'rgba(0,0,0,1)'); l.addColorStop(0.45, 'rgba(8,3,24,.94)'); l.addColorStop(0.92, 'rgba(24,12,60,.72)'); l.addColorStop(1, 'rgba(24,12,60,0)'); g.fillStyle = l; g.fillRect(0, 0, 512, 512); }),
        mk(g => { g.lineCap = 'round'; for (let k = 0; k < 5; k++) for (let i = 0; i < 60; i++) { const u = i / 60, a = k / 5 * TAU + u * 3.6, d = 244 * (1 - u) + 14, a2 = k / 5 * TAU + (u + 1 / 60) * 3.6, e = 244 * (1 - u - 1 / 60) + 14; g.strokeStyle = `rgba(255,255,255,${0.25 + 0.75 * u})`; g.lineWidth = 4 + 20 * (1 - u); g.beginPath(); g.moveTo(256 + Math.cos(a) * d, 256 + Math.sin(a) * d); g.lineTo(256 + Math.cos(a2) * e, 256 + Math.sin(a2) * e); g.stroke(); } })];
    }
    const y = groundH(p.x, p.z), fade = (u) => Math.min(1, u * dur / 0.2) * (u > 0.94 ? (1 - u) / 0.06 : 1), at = { x: p.x, z: p.z }, geo = groundRing(at, 0.01, r, 20, 64), base = Array.from(geo.attributes.uv.array);
    const put = (q, h) => { q.rotation.x = -Math.PI / 2; q.position.set(p.x, y + h, p.z); return q; }, bm = this.mat(0xffffff, 0, false), sm2 = this.mat(0x9a6aff, 0), em = this.mat(0xcdb4ff, 0); bm.map = this._pit[0]; sm2.map = this._pit[1];
    this.add(put(new THREE.Mesh(groundRing(at, 0.01, r, 20, 64), bm), 0.05), dur, (e, u) => { bm.opacity = fade(u); }, true);
    this.add(put(new THREE.Mesh(geo, sm2), 0.07), dur, (e, u) => { sm2.opacity = 0.95 * fade(u); const a = -u * dur * 5.2, c = Math.cos(a), s = Math.sin(a), v = geo.attributes.uv; for (let i = 0; i < v.count; i++) { const q = base[i * 2] - 0.5, w = base[i * 2 + 1] - 0.5; v.setXY(i, 0.5 + q * c - w * s, 0.5 + q * s + w * c); } v.needsUpdate = true; }, true);
    this.add(put(new THREE.Mesh(groundRing(at, r - 0.13, r, 1, 72), em), 0.09), dur, (e, u) => { em.opacity = 0.95 * fade(u); }, true);
    let t0 = 0; const ball = this.puff(0x6a30e0, 0.8), core = this.puff(0x05010c, 1, undefined, false); core.scale.setScalar(0.8);
    this.add(core, dur, (e, u) => { core.position.set(p.x, y + 0.7, p.z); core.material.opacity = fade(u); }, true);
    this.add(ball, dur, (e, u, dt) => {
      ball.position.set(p.x, y + 0.7, p.z); ball.scale.setScalar(1.1 + 0.18 * Math.sin(u * dur * 14)); ball.material.opacity = 0.8 * fade(u); if (u > 0.9) return;
      for (t0 += dt; t0 > 0.03; t0 -= 0.03) { const a = rand(0, TAU), d = r * rand(0.6, 1), v = new V3(-Math.cos(a) - Math.sin(a) * 0.9, 0.2, -Math.sin(a) + Math.cos(a) * 0.9).multiplyScalar(d / 0.55); this.particle(new V3(p.x + Math.cos(a) * d, y + rand(0.1, 0.9), p.z + Math.sin(a) * d), v, pick([0xb090ff, 0x8a5cff, 0xe8dcff]), rand(0.04, 0.09), 0.5, 0); }
    }, true);
  },
  // Links from the axe to the one who was caught, taut until they are here
  chain(f, t, dur) {
    if (!f || !t) return; const g = new THREE.Group(), N = 26, m = new THREE.MeshStandardMaterial({ color: 0xaab2be, metalness: 0.8, roughness: 0.35 }), geo = new THREE.TorusGeometry(0.075, 0.02, 5, 10), a = new V3(), b = new V3(), q = new THREE.Quaternion(), X = new V3(1, 0, 0), tw = new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2);
    const ls = []; for (let i = 0; i < N; i++) { const l = new THREE.Mesh(geo, m); l.scale.set(1.5, 1, 1); l.frustumCulled = false; g.add(l); ls.push(l); } const claw = this.hookMesh(); g.add(claw);
    this.add(g, dur, (e, u) => { if (!t.alive || !f.alive) { e.life = Math.min(e.life, 0); return; } a.copy(f.chest()).addScaledVector(fwd(f.yaw), 0.5); b.copy(t.chest()); const d = b.clone().sub(a), len = d.length() || 1, n = Math.min(N, Math.max(2, Math.floor(len / 0.19))); d.divideScalar(len); q.setFromUnitVectors(X, d); claw.position.copy(b); claw.quaternion.setFromUnitVectors(new V3(0, 0, 1), d); ls.forEach((l, i) => { l.visible = i < n; l.position.copy(a).addScaledVector(d, len * i / n); l.quaternion.copy(q); if (i % 2) l.quaternion.multiply(tw); }); }, true);
  },
  hookMesh() {
    const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0xd6dbe2, metalness: 0.85, roughness: 0.3 });
    for (let i = 0; i < 3; i++) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.034, 6, 14, 3.4), m), o = new THREE.Group(); h.rotation.set(0, Math.PI / 2, -0.35); h.position.y = 0.17; o.rotation.z = i / 3 * TAU; o.add(h); g.add(o); }
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 7), m); s.rotation.x = Math.PI / 2; s.position.z = -0.1; g.add(s); return g;
  },
  // Plates of armor flying off
  shards(p, yaw) { for (let i = 0; i < 12; i++) { const v = fwd(yaw + rand(-0.9, 0.9)).multiplyScalar(rand(2, 5)); v.y = rand(1.5, 4.5); this.particle(p.clone(), v, pick([0xd6dbe2, 0x9aa4b4, 0xffd873]), rand(0.06, 0.13), 0.75, 12, false); } this.burst(p, 0xffffff, 8, 5); }
});
{
  const old = Effects.prototype.projMesh;
  Effects.prototype.projMesh = function (o) {
    if (o.model !== 'axHook') return old.call(this, o);
    const g = new THREE.Group(), from = new V3(), at = new V3(); g.add(this.hookMesh()); let on = false; // the chain runs out behind it
    const m = new THREE.MeshStandardMaterial({ color: 0xaab2be, metalness: 0.8, roughness: 0.35 }), geo = new THREE.TorusGeometry(0.075, 0.02, 5, 10), ls = []; for (let i = 0; i < 46; i++) { const l = new THREE.Mesh(geo, m); l.scale.set(1.5, 1, 1); l.position.z = -0.3 - i * 0.19; l.rotation.set(0, Math.PI / 2, 0); if (i % 2) l.rotateX(Math.PI / 2); l.visible = false; l.frustumCulled = false; g.add(l); ls.push(l); }
    g.children[0].children[3].onBeforeRender = () => { g.getWorldPosition(at); if (!on) { on = true; from.copy(at); } const d = at.distanceTo(from); ls.forEach((l, i) => { l.visible = i * 0.19 < d; }); };
    g.add(this.streak(0xdfe8f4, 3, 0.35)); return g;
  };
}
