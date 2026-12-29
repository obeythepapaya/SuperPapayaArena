'use strict';
// The looks of the great axe and the war hammer: cracked ground, rock, the turning blade, the pit, the hook and its chain.
Object.assign(Effects.prototype, {
  // Broken floor: dark cracks with light in them, lying on the ground, that cool down and fade
  crack(p, r, color, dur, lit = 0) { // (lit = how long the light in them takes to go out, for cracks that stay on after it: those are fine lines, or they would look like branches lying there)
    if (!this._crack) {
      const seeds = []; for (let i = 0; i < 19; i++) { let a = i / 19 * TAU + rand(-0.13, 0.13), d = 6; const L = rand(150, 246), l = [[a, d]]; while (d < L) { d += rand(16, 38); a += rand(-0.13, 0.13); l.push([a, d]); if (Math.random() < 0.3) seeds.push([[a, d], [a + rand(-0.4, 0.4), d + rand(20, 46)]]); } seeds.push(l); }
      const mk = (w, blur, col) => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.lineJoin = 'round'; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = blur; for (const l of seeds) for (let i = 1; i < l.length; i++) { const [a0, d0] = l[i - 1], [a1, d1] = l[i]; g.lineWidth = Math.max(1, w * (1 - d1 / 290)); g.beginPath(); g.moveTo(256 + Math.cos(a0) * d0, 256 + Math.sin(a0) * d0); g.lineTo(256 + Math.cos(a1) * d1, 256 + Math.sin(a1) * d1); g.stroke(); } return new THREE.CanvasTexture(c); };
      this._crack = [mk(9, 2, '#0c0704'), mk(5, 9, '#fff'), mk(3.6, 1, '#0c0704')];
    }
    const y = groundH(p.x, p.z), turn = rand(0, TAU);
    [[0xffffff, 0.92, false], [color, 1, true]].forEach(([c, o, add], i) => {
      const m = this.mat(c, o, add); m.map = this._crack[lit && !i ? 2 : i]; const q = new THREE.Mesh(groundRing({ x: p.x, z: p.z }, 0.01, r, 12, 40), m); q.rotation.x = -Math.PI / 2; q.position.set(p.x, y + 0.05 + i * 0.012, p.z);
      const uv = q.geometry.attributes.uv, c1 = Math.cos(turn), s1 = Math.sin(turn); for (let k = 0; k < uv.count; k++) { const u = uv.getX(k) - 0.5, v = uv.getY(k) - 0.5; uv.setXY(k, 0.5 + u * c1 - v * s1, 0.5 + u * s1 + v * c1); }
      this.add(q, dur, (e, u) => { const t = u * dur; m.opacity = o * (i ? Math.max(0, 1 - t / (lit || dur / 1.5)) : u > 0.6 ? (1 - u) / 0.4 : 1) * Math.min(1, t / 0.05); }, true);
    });
  },
  // A burning rock comes down out of the sky, all of them on the same slant, and bursts where it lands (dur = s in the air, k = size)
  meteor(p, dur, k) {
    if (!this._metG) {
      const g = this._metG = new THREE.IcosahedronGeometry(0.42, 1), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), s = 0.84 + 0.3 * Math.abs(Math.sin(x * 9.1 + y * 6.7) * Math.cos(z * 8.3 - y * 4.1)); a.setXYZ(i, x * s, y * s, z * s); } g.computeVertexNormals();
      this._metM = new THREE.MeshStandardMaterial({ color: 0x2a1a12, emissive: 0xff4408, emissiveIntensity: 0.55, roughness: 0.95, flatShading: true }); this._metM.userData.keep = true;
      this._metT = new THREE.ConeGeometry(0.4, 1, 10, 1, true); this._metT.translate(0, 0.5, 0);
    }
    const S = 13, from = new V3(p.x - 4.6, p.y + S, p.z - 3.2), way = p.clone().sub(from), dir = way.clone().normalize(), back = dir.clone().negate();
    const g = new THREE.Group(), rock = new THREE.Mesh(this._metG, this._metM), halo = this.puff(0xff6a14, 0.9), hot = this.puff(0xffd890, 0.8), t1 = new THREE.Mesh(this._metT, this.mat(0xff5a10, 0.55)), t2 = new THREE.Mesh(this._metT, this.mat(0xffc45a, 0.8));
    rock.rotation.set(rand(0, 6), rand(0, 6), 0); rock.scale.setScalar(k); halo.scale.setScalar(0.95 * k); hot.scale.setScalar(0.5 * k); t1.scale.set(1.25 * k, 4.2 * k, 1.25 * k); t2.scale.set(0.75 * k, 2.5 * k, 0.75 * k); t1.quaternion.setFromUnitVectors(UP, back); t2.quaternion.copy(t1.quaternion); g.add(t1, t2, halo, hot, rock);
    const sp = rand(5, 9); let due = 0, done = false; g.position.copy(from);
    this.add(g, dur, (e, u, dt) => {
      g.position.copy(from).addScaledVector(way, 0.7 * u + 0.3 * u * u); rock.rotation.x += sp * dt; rock.rotation.y += sp * 0.6 * dt; t1.scale.y = 4.2 * k * (0.9 + 0.2 * Math.random());
      for (due += dt * 34 * k; due > 1; due--) this.particle(g.position.clone().add(new V3(rand(-0.2, 0.2) * k, rand(-0.1, 0.3) * k, rand(-0.2, 0.2) * k)), back.clone().multiplyScalar(rand(1, 3)), pick([0xff7a1a, 0xffb040, 0xff4a00]), rand(0.05, 0.12) * k, 0.4, 0);
      if (u < 1 || done) return; done = true; Net.mute++; try { // (every screen draws the landing by itself)
        this.explosion(p, 1.5 * k, 0xff6a1a); for (let i = 0; i < 6 * k; i++) this.particle(p, new V3(rand(-3, 3), rand(3, 6), rand(-3, 3)), pick([0x3a2a20, 0x6a5040]), rand(0.04, 0.09), 0.6, 13, false);
      } finally { Net.mute--; }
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
    const y = groundH(p.x, p.z), at = { x: p.x, z: p.z }, dur = wait + 1.5, stay = wait + 3.8, lay = (ri, ro, m, up, n) => { const q = new THREE.Mesh(groundRing(at, ri, ro, n || 1, 72), m); q.rotation.x = -Math.PI / 2; q.position.set(p.x, y + up, p.z); return q; };
    const dm = this.mat(0x0b0705, 0, false), gm = this.mat(0xff9a30, 0), em = this.mat(0xffdc8a, 0), late = (t) => (t < wait ? 1 : Math.max(0, 1 - (t - wait) / 1.5)), pop = (t) => Math.min(1, t / 0.07);
    this.add(lay(0.01, r, dm, 0.035, 12), dur, (e, u) => { const t = u * dur; dm.opacity = 0.5 * pop(t) * late(t); }, true);
    this.crack(p, r, 0xffa030, stay, wait + 1.3); this.crack(p, r * 0.97, 0xffd070, wait + 0.5, wait + 0.6); // (the broken floor stays a while after the burst, dark, its light going out)
    this.add(lay(0.01, r, gm, 0.055, 12), wait + 0.12, (e, u) => { gm.opacity = 0.05 + 0.26 * u * u; }, true); // (the warning: it gets brighter up to the burst)
    this.add(lay(r - 0.13, r, em, 0.09), dur, (e, u) => { const t = u * dur; em.opacity = (t < wait ? 0.75 + 0.25 * Math.sin(t * 30) : 0.9 * late(t)) * pop(t); }, true);
    if (!this._slabM) { this._slabM = [0x2b251e, 0x352e26, 0x211c17].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true })); this._slabG = new THREE.BoxGeometry(1, 1, 1); this._slabM.forEach(m => (m.userData.keep = true)); }
    const g = new THREE.Group(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + rand(-0.12, 0.12), d = r * rand(0.93, 1.02), q = new THREE.Mesh(this._slabG, this._slabM[i % 3]), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; q.scale.set(rand(0.4, 0.75), 0.14, rand(0.3, 0.5)); q.rotation.set(-rand(0.35, 0.7), a, rand(-0.15, 0.15), 'YXZ'); q.position.set(x, groundH(x, z) + 0.08, z); q.castShadow = true; g.add(q); }
    this.add(g, stay, (e, u) => { const t = u * stay; g.position.y = -0.35 * (1 - pop(t)) + (t > wait ? 0.12 * Math.exp(-(t - wait) * 7) : 0) - (t > stay - 0.6 ? (t - stay + 0.6) * 0.7 : 0); }, true);
    for (let i = 0; i < 12; i++) { const a = rand(0, TAU), d = r * rand(0.1, 0.6); this.particle(new V3(p.x + Math.sin(a) * d, y + 0.1, p.z + Math.cos(a) * d), new V3(Math.sin(a) * 1.5, rand(2, 4), Math.cos(a) * 1.5), pick([0x8d8272, 0xb8ab94, 0x6f6658]), rand(0.05, 0.11), 0.6, 12, false); }
    this.dust(p);
  },
  // Roaring Quake goes off: the waves of a quake, and a moment later the floor itself: light shoots up through the cracks round the fighter and slabs are thrown out (never on the fighter: you should see them kneel in it)
  erupt(p, r) {
    this.quake(p, r); const y = groundH(p.x, p.z), D = 0.09;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + rand(-0.2, 0.2), d = r * (i % 2 ? 0.82 : 0.5) * rand(0.92, 1.08), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, y0 = groundH(x, z), h = rand(1.7, 2.7) * (i % 2 ? 0.75 : 1), wait = D + (i % 2 ? 0.07 : 0), L = wait + 0.42;
      const jm = this.wall(this.mat(i % 2 ? 0xff7a1c : 0xffa040, 0)), jet = new THREE.Mesh(this._jetG || (this._jetG = new THREE.CylinderGeometry(0.34, 0.13, 1, 10, 1, true)), jm); jet.rotation.set(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3); jet.position.set(x, y0, z);
      this.add(jet, L, (e, u) => { const t = (u * L - wait) / 0.42; jet.visible = t > 0; if (t <= 0) return; const s = h * (1 - Math.pow(1 - Math.min(1, t * 2.2), 3)); jet.scale.set(1 + t * 0.7, Math.max(0.01, s), 1 + t * 0.7); jet.position.y = y0 + s / 2; jm.opacity = 1 - t * t; });
      if (!this._slabM) continue; // (the crater before it makes them)
      const q = new THREE.Mesh(this._chunkG || (this._chunkG = new THREE.DodecahedronGeometry(0.6, 0)), this._slabM[i % 3]), v = new V3(Math.sin(a) * rand(0.8, 2), rand(4.2, 6.4), Math.cos(a) * rand(0.8, 2)), wx = rand(-9, 9), wz = rand(-9, 9), sz = rand(0.13, 0.27), T = D + v.y / 6.5 + 0.1; q.scale.set(sz * 1.3, sz * 0.65, sz); q.castShadow = true;
      this.add(q, T + 0.25, (e, u) => { const t = u * (T + 0.25) - D; q.visible = t > 0; if (t <= 0) return; q.position.set(x + v.x * t, Math.max(y0 - 0.3, y0 + v.y * t - 6.5 * t * t), z + v.z * t); q.rotation.set(wx * t, a, wz * t); });
    }
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + rand(-0.3, 0.3), d = r * rand(0.5, 0.85), m = this.puff(pick([0x8d8272, 0x9c917f, 0x6f6658]), 0, 'blast', false), up = rand(1.2, 2.2), s0 = rand(0.35, 0.6), gx = Math.sin(a), gz = Math.cos(a); m.position.set(p.x + gx * d, y + 0.2, p.z + gz * d);
      this.add(m, 0.85, (e, u, dt) => { const t = Math.max(0, u - 0.1) / 0.9; m.position.x += gx * 0.7 * dt; m.position.z += gz * 0.7 * dt; m.position.y += up * (1 - t) * dt; m.scale.setScalar(s0 + 1.1 * t); m.material.opacity = 0.6 * Math.min(1, t * 9) * (1 - t); }); }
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
  whirl(f, r, t0, t1, n, color, pull, h) { // (h = how high the arc runs, for a weapon swung overhead; then without the ring on the ground)
    if (!f) return; const k = slowOf(f.wid, 'ability'), a0 = t0 / k, a1 = t1 / k, L = a1 + 0.22, g = new THREE.Group(), guest = Net.active && !Net.isHost; let my = null;
    const strip = (ri, ro, yy, len) => { const N = 48, pos = [], uv = [], ix = []; for (let i = 0; i <= N; i++) { const a = -len + len * i / N, s = Math.sin(a), c = Math.cos(a); pos.push(s * ri, yy, c * ri, s * ro, yy, c * ro); uv.push(0, i / N, 1, i / N); if (i < N) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aQ', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); return geo; };
    // fine strands of torn air that hang behind the blade, each on its own way (blade.js); it was one flat disc of light
    const Y0 = h || 0.95, tint = new THREE.Color(color).lerp(new THREE.Color(0xffd9a0), 0.3), ms = Array.from({ length: 11 }, (_, i) => { const R = i ? r * rand(0.58, 1.02) : r, w = i ? r * rand(0.05, 0.17) : r * 0.34, m = BladeFX.arcMat(), U = m.uniforms, q = new THREE.Mesh(strip(R - w, R, Y0 + (i ? rand(-0.24, 0.26) : 0), i ? rand(1.9, 4.6) : 4.0), m), v = i ? rand(0.45, 0.95) : 1.15; U.uC.value.copy(tint).multiplyScalar(i ? rand(0.6, 1) : 1); U.uH.value = 1; U.uL.value = 1; U.uA.value = r * 4; q.rotation.set(i ? rand(-0.10, 0.10) : 0, i ? -rand(0, 0.7) : 0, i ? rand(-0.10, 0.10) : 0); q.frustumCulled = false; q.renderOrder = 2; g.add(q); return [U, v]; });
    const em = spinAir(color, r, pull), eu = em.uniforms, edge = landMesh(f.pos, 0.01, r, em, 0.05, true), all = new THREE.Group(); all.add(g, edge); edge.visible = !h; // (heavy.js)
    let end = null;
    this.add(all, L, (e, u) => {
      const t = u * L; if (!my) my = f.act; if (end == null && (!f.alive || (!guest && f.act !== my && t < a1 - 0.05))) end = t; // (the move was broken off)
      g.position.copy(f.pos); const x = clamp((t - a0) / (a1 - a0), 0, 1), s = spinK(x); g.rotation.y = f.yaw - 1 + s * TAU * n + 0.4; const o = end != null ? 0 : Math.min(1, Math.max(0, t - a0) / 0.06) * (t > a1 ? Math.max(0, 1 - (t - a1) / 0.2) : 1);
      for (const [U, q] of ms) U.uK.value = q * o; if (!h) { eu.uK.value = o; eu.uT.value = t; eu.uW.value = g.rotation.y; eu.uC.value.x = f.pos.x; eu.uC.value.y = f.pos.z; edge.at(f.pos.x, f.pos.z); }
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
  // A black hole: a heart no light leaves, a thin bright ring bent round it that always faces you, and a tilted disk of hot matter spinning into it.  set(size, time, opacity)
  blackHole() {
    const g = new THREE.Group(), quad = this.quad || (this.quad = new THREE.PlaneGeometry(2, 2)), V = 'varying vec2 u; void main() { u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    const mk = (f, blend) => new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, o: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: blend, vertexShader: V, fragmentShader: 'varying vec2 u; uniform float t, o;' + f });
    const heart = new THREE.Mesh(new THREE.SphereGeometry(0.6, 28, 20), new THREE.MeshBasicMaterial({ color: 0x000000 })), dm = mk('void main() { float r = length(u), a = atan(u.y, u.x); if (r > 1.0 || r < 0.3) discard; float k = (r - 0.3) / 0.7, s = 0.5 + 0.5 * sin(a * 3.0 - 9.0 / r + t * 9.0), q = 0.5 + 0.5 * sin(a * 7.0 - 16.0 / r + t * 13.0), l = pow(1.0 - k, 1.5) * (0.45 + 0.75 * s * s + 0.35 * q); vec3 c = mix(vec3(1.0, 0.86, 0.62), mix(vec3(1.0, 0.42, 0.16), vec3(0.5, 0.2, 1.0), smoothstep(0.25, 0.8, k)), smoothstep(0.0, 0.35, k)); gl_FragColor = vec4(c * 1.35, o * min(1.0, l * 1.5) * smoothstep(1.0, 0.8, r)); }', THREE.AdditiveBlending);
    const rm = mk('void main() { float r = length(u), e = exp(-pow((r - 0.47) / 0.035, 2.0)), h = exp(-pow((r - 0.47) / 0.17, 2.0)) * step(0.42, r); gl_FragColor = vec4(mix(vec3(0.62, 0.36, 1.0), vec3(1.0, 0.93, 0.8), e), o * (e + 0.55 * h)); }', THREE.AdditiveBlending), sm4 = mk('void main() { float r = length(u); gl_FragColor = vec4(0.02, 0.0, 0.06, o * 0.75 * smoothstep(1.0, 0.25, r)); }', THREE.NormalBlending);
    const disk = new THREE.Mesh(quad, dm), ring = new THREE.Mesh(quad, rm), dark = new THREE.Mesh(quad, sm4); disk.scale.setScalar(2); disk.rotation.set(-1.25, 0.28, 0); ring.scale.setScalar(1.36); dark.scale.setScalar(1.9); dark.renderOrder = 1; heart.renderOrder = 2; ring.renderOrder = 3; disk.renderOrder = 4;
    for (const q of [ring, dark]) q.onBeforeRender = (r, sc, cam) => { q.quaternion.copy(cam.quaternion); q.updateMatrixWorld(true); q.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, q.matrixWorld); };
    g.add(dark, heart, ring, disk); g.set = (k, t, o) => { g.scale.setScalar(k); for (const m of [dm, rm, sm4]) { m.uniforms.t.value = t; m.uniforms.o.value = o; } }; return g;
  },
  // It gathers on the ground in front of whoever is about to slap it away (`wait` s)
  gravPuck(f, wait) {
    if (!f) return; const g = this.blackHole(); let n = 0;
    this.add(g, wait, (e, u, dt) => {
      if (!f.alive || (u < 0.9 && !(f.act && f.act.anim === 'puck') && u > 0.25)) { e.life = 0; return; } // (interrupted)
      const p = puckAt(f); g.position.copy(p); g.set(0.42 * Math.min(1, u * 1.6), u * wait, 1);
      for (n += dt; n > 0.02; n -= 0.02) { const a = rand(0, TAU), v = new V3(Math.cos(a), rand(0, 0.8), Math.sin(a)); this.particle(p.clone().addScaledVector(v, 0.9), v.multiplyScalar(-0.9 / 0.2), pick([0xb090ff, 0xffb070, 0xe8dcff]), rand(0.02, 0.05), 0.2, 0); }
    }, true);
  },
  // The gravity ball: a black hole in a shell of bent light as wide as it reaches, dust falling in. It flies from `from` to p, then hangs there.
  gravBall(from, p, r, fly, stay) {
    const g = new THREE.Group(), L = fly + stay, hole = this.blackHole(); g.userData.at = p.clone(); let t0 = 0;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({ uniforms: { o: { value: 0 }, t: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 n, v, q; void main() { q = position; n = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.0); v = -m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec3 n, v, q; uniform float o, t; void main() { float ndv = abs(dot(normalize(n), normalize(v))), e = 1.0 - ndv; float rim = smoothstep(0.32, 0.78, e) * smoothstep(0.995, 0.80, e); float a = atan(q.x, q.z), w = 0.5 + 0.5 * sin(a * 3.0 + q.y * 9.0 - t * 5.0); gl_FragColor = vec4(mix(vec3(0.32, 0.12, 0.92), vec3(0.78, 0.62, 1.0), e), o * (0.02 + 0.24 * rim + 0.07 * w * rim)); }' }));
    g.add(shell, hole); FxLight.add(() => g.position, 0x8a48ff, 3.6, r + 2.5, L, (u) => Math.min(1, u * L * 3) * Math.min(1, (1 - u) * 8));
    this.add(g, L, (e, u, dt) => {
      if (g.userData.over) { e.life = 0; return; } const t = u * L, k = clamp(t / fly, 0, 1), s = t < fly ? 0 : 1 - Math.pow(1 - Math.min(1, (t - fly) / 0.22), 3), out = Math.min(1, (L - t) / 0.15);
      g.position.lerpVectors(from, p, k); g.position.y += Math.sin(k * Math.PI) * 0.5 + (k >= 1 ? Math.sin(t * 2.6) * 0.06 : 0);
      shell.scale.setScalar(0.4 + (r - 0.4) * s); shell.material.uniforms.o.value = out * (0.4 + 0.6 * s); shell.material.uniforms.t.value = t; hole.set(0.42 + 0.58 * s + 0.03 * Math.sin(t * 11), t, out);
      for (t0 += dt; t0 > 0.035; t0 -= 0.035) { const a = rand(0, TAU), b = rand(-1, 1), c = Math.sqrt(1 - b * b), v = new V3(Math.cos(a) * c, b, Math.sin(a) * c), R = s > 0.5 ? r * rand(0.6, 1) : 0.7; this.particle(g.position.clone().addScaledVector(v, R), v.multiplyScalar(-R / 0.5), pick([0xb090ff, 0x8a5cff, 0xe8dcff]), rand(0.03, 0.08), 0.45, 0); }
    }, true);
  },
  // ... and its end: everything rushes into the middle, then a burst
  gravPop(p, r) {
    for (const e of this.list) if (e.m.userData.at && e.m.userData.at.distanceTo(p) < 0.3) e.m.userData.over = true;
    const m = this.mat(0xb48cff, 0.9), q = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), m); q.position.copy(p); this.add(q, 0.16, (e, u) => { q.scale.setScalar(Math.max(0.05, r * (1 - u * u))); m.opacity = 0.15 + 0.5 * u; }, true);
    for (let i = 0; i < 36; i++) { const a = rand(0, TAU), b = rand(-1, 1), c = Math.sqrt(1 - b * b), v = new V3(Math.cos(a) * c, b, Math.sin(a) * c); this.particle(p.clone().addScaledVector(v, r), v.multiplyScalar(-r / 0.24), pick([0xe8dcff, 0xb090ff]), rand(0.05, 0.1), 0.24, 0); }
    this.explosion(p, r * 0.6, 0x8a5cff);
  },
  // Reap: a ghost of the axe's head shoots out along the ground and is dragged back, with claws of light behind it, scraping up dust and sparks
  reap(f, d, len) {
    if (!f) return; const L = 0.42, g = new THREE.Group(), m = this.mat(0xffb070, 0), w = this.mat(0xffffff, 0), k = this.mat(0xff8a40, 0), s = new THREE.Shape(); s.absarc(0, 0, 0.95, -1.15, 1.15, false); s.absarc(-0.42, 0, 0.98, 0.95, -0.95, true);
    const geo = new THREE.ShapeGeometry(s, 20), a = new THREE.Mesh(geo, m), b = new THREE.Mesh(geo, w); for (const q of [a, b]) { q.rotation.x = -Math.PI / 2; q.rotation.z = Math.PI / 2 + Math.PI; q.position.z = -0.3; } b.scale.setScalar(0.92); b.position.y = 0.01; g.add(a, b);
    const tail = [-0.55, 0, 0.55].map(x => { const q = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 1), k); q.position.x = x; g.add(q); return q; });
    this.add(g, L, (e, u) => { const o = u < 0.28 ? 1 - Math.pow(1 - u / 0.28, 2) : 1 - Math.pow((u - 0.28) / 0.72, 1.4) * 0.75, z = 1 + (len - 1.2) * o, h = Math.max(0.1, Math.min(2.4, z - 0.8) * (u < 0.28 ? 0.5 : 1)), px = f.pos.x + d.x * z, pz = f.pos.z + d.z * z, y0 = groundTop(px, pz), y1 = groundTop(px - d.x * 0.8, pz - d.z * 0.8); g.position.set(px, y0 + 0.14, pz); g.quaternion.setFromUnitVectors(new V3(0, 0, 1), new V3(d.x, clamp((y0 - y1) / 0.8, -0.7, 0.7), d.z).normalize()); if ((g.dust = (g.dust || 0) + 1) % 2 === 0 && u < 0.85) { this.particle(new V3(px + rand(-0.6, 0.6), y0 + 0.06, pz + rand(-0.6, 0.6)), new V3(rand(-0.7, 0.7), rand(0.6, 1.8), rand(-0.7, 0.7)), pick([0xb8a488, 0x9a8468, 0xffc070]), rand(0.04, 0.09), 0.45, 3); } const y = Math.min(1, u / 0.08) * (u > 0.75 ? (1 - u) / 0.25 : 1); m.opacity = 0.75 * y; w.opacity = 0.55 * y; k.opacity = 0.5 * y; for (const q of tail) { q.scale.z = h; q.position.z = u < 0.28 ? -h / 2 - 0.3 : h / 2 + 0.2; } }, true);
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
