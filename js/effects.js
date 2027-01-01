'use strict';
// Short-lived visual effects. Everything fades and is removed by update().
// Whatever hangs in the air between the camera and your fighter fades away, so no blast ever hides the enemy from you (New World's fights drown in their own effects). uNearK = up to how far (m), follows the camera
const NEARK = { value: 2.5 }, NEARF = 'gl_FragColor.a *= smoothstep(uNearK * 0.25, uNearK, 1.0 / gl_FragCoord.w); ';
const PLAIN = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <premultiplied_alpha_fragment>', NEARF + '\n#include <premultiplied_alpha_fragment>').replace('void main() {', 'uniform float uNearK;\nvoid main() {'); sh.uniforms.uNearK = NEARK; };
const PLAINKEY = () => 'nearplain';
const GLOW = (sh) => { sh.uniforms.uNearK = NEARK; sh.fragmentShader = sh.fragmentShader.replace('#include <premultiplied_alpha_fragment>', NEARF + 'gl_FragColor = vec4(gl_FragColor.rgb * gl_FragColor.a * uGlowK, gl_FragColor.a * 0.7);').replace('void main() {', 'uniform float uGlowK, uNearK;\nvoid main() {'); sh.uniforms.uGlowK = Gfx.GLOWK; };
const GLOWKEY = () => 'glow';
class Effects {
  constructor(scene) {
    this.scene = scene; this.list = [];
    this.sph = new THREE.SphereGeometry(1, 10, 8); this.sph.userData.keep = true;
    this.flameAcc = 0;
  }
  mat(color, op, additive) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op ?? 1, depthWrite: false, side: THREE.DoubleSide });
    m.forceSinglePass = true; // (light has no back and front: once is enough, it used to be drawn twice)
    if (additive === false) { m.onBeforeCompile = PLAIN; m.customProgramCacheKey = PLAINKEY; return m; }
    // a glow that keeps its color on a bright floor: it adds light, but also covers most of what is behind it (plain adding turned every spell white)
    m.color.convertSRGBToLinear(); // (so orange stays orange on screen)
    m.toneMapped = false; m.premultipliedAlpha = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.onBeforeCompile = GLOW; m.customProgramCacheKey = GLOWKEY;
    return m;
  }
  // soft light maps: 'wave' = a ring that glows at its edge and fades inward, 'fan' = the same but broader, 'wall' = bright at the ground, gone at the top
  // a standing wall of light: fades out toward its sides, so it reads as a round glow and not as a box
  wall(m) {
    m.map = this.soft('wall'); const glow = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      glow(s);
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vSide;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vSide = abs(dot(normalize(normalMatrix * normal), normalize(mvPosition.xyz)));');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vSide;\nvoid main() {').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= smoothstep(0.02, 0.9, vSide);');
    };
    m.customProgramCacheKey = () => 'glowwall'; return m;
  }
  soft(kind) {
    const T = this._soft || (this._soft = {}); if (T[kind]) return T[kind];
    const c = document.createElement('canvas'); c.width = kind === 'wall' ? 256 : 256; c.height = kind === 'wall' ? 64 : 256; const g = c.getContext('2d');
    if (kind === 'wall') {
      const l = g.createLinearGradient(0, 64, 0, 0); l.addColorStop(0, 'rgba(255,255,255,.95)'); l.addColorStop(0.25, 'rgba(255,255,255,.4)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 256, 64);
      g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 46; i++) { const x = Math.random() * 256, h = 20 + Math.random() * 44; g.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.35})`; g.beginPath(); g.moveTo(x - 5, 0); g.lineTo(x + 5, 0); g.lineTo(x, h); g.fill(); }
    } else if (kind === 'swirl') { // slow smoke-like arms for ground zones
      for (let k = 0; k < 260; k++) {
        const q = Math.random(), r0 = 122 * Math.sqrt(q), an = Math.random() * 6.283 + r0 * 0.02, x = 128 + Math.cos(an) * r0, y = 128 + Math.sin(an) * r0, z = 8 + Math.random() * 22;
        const l = g.createRadialGradient(x, y, 0, x, y, z); l.addColorStop(0, `rgba(255,255,255,${0.05 + 0.16 * Math.pow(q, 1.5)})`); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(x - z, y - z, z * 2, z * 2);
      }
      g.globalCompositeOperation = 'destination-in'; const l = g.createRadialGradient(128, 128, 0, 128, 128, 127); l.addColorStop(0, 'rgba(0,0,0,.55)'); l.addColorStop(0.9, 'rgba(0,0,0,1)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(0, 0, 256, 256);
    } else if (kind === 'blast') { // a ragged fireball
      for (let k = 0; k < 90; k++) {
        const r0 = 78 * Math.sqrt(Math.random()), an = Math.random() * 6.283, x = 128 + Math.cos(an) * r0, y = 128 + Math.sin(an) * r0, z = 16 + Math.random() * 30;
        const l = g.createRadialGradient(x, y, 0, x, y, z); l.addColorStop(0, 'rgba(255,255,255,.3)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(x - z, y - z, z * 2, z * 2);
      }
    } else if (kind === 'blade' || kind === 'edge') { // swing trails: nothing at the inside, brightest just before the tip, soft at the very rim
      const l = g.createRadialGradient(128, 128, 0, 128, 128, 127), st = kind === 'blade' ? [[0, 0], [0.5, 0], [0.75, 0.22], [0.93, 0.7], [1, 0]] : [[0, 0], [0.86, 0], [0.95, 1], [1, 0]];
      st.forEach(([p, a]) => l.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = l; g.fillRect(0, 0, 256, 256);
    } else if (kind === 'point') { // a spark: a hot middle, a faint glow round it
      const l = g.createRadialGradient(128, 128, 0, 128, 128, 127); [[0, 1], [0.16, 0.95], [0.3, 0.36], [0.6, 0.08], [1, 0]].forEach(([p, a]) => l.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = l; g.fillRect(0, 0, 256, 256);
    } else if (kind === 'ray') { // a ray of light: thin, soft at both ends
      const im = g.createImageData(256, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const u = Math.abs(x - 127.5) / 127.5, v = Math.abs(y - 127.5) / 127.5, a = Math.pow(1 - u, 2.2) * Math.exp(-Math.pow(v / (0.10 + 0.5 * Math.pow(1 - u, 2)), 2) * 2.2); im.data.fill(255, (y * 256 + x) * 4, (y * 256 + x) * 4 + 3); im.data[(y * 256 + x) * 4 + 3] = 255 * a; } g.putImageData(im, 0, 0);
    } else if (kind === 'shock') { // a push along the ground: a thin torn front, next to nothing behind it
      const im = g.createImageData(256, 256), nz = (a, k) => Math.sin(a * 7 + k) * 0.5 + Math.sin(a * 17 + k * 2.3) * 0.3 + Math.sin(a * 41 + k * 1.7) * 0.2; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const dx = (x - 127.5) / 127.5, dy = (y - 127.5) / 127.5, l = Math.hypot(dx, dy), a = Math.atan2(dy, dx), e = 0.93 + 0.022 * nz(a, 1), f = Math.exp(-Math.pow((l - e) / (l > e ? 0.018 : 0.034), 2)), t = l < e ? Math.pow(Math.max(0, 1 - (e - l) / 0.42), 2.4) * (0.09 + 0.12 * nz(a, 4)) : 0, i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = 255 * clamp(f * (0.75 + 0.35 * nz(a, 7)) + t, 0, 1); } g.putImageData(im, 0, 0);
    } else if (kind === 'ball') {
      const l = g.createRadialGradient(128, 128, 0, 128, 128, 127); [[0, 1], [0.22, 0.85], [0.5, 0.28], [1, 0]].forEach(([p, a]) => l.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = l; g.fillRect(0, 0, 256, 256);
    } else {
      const l = g.createRadialGradient(128, 128, 0, 128, 128, 127), st = kind === 'fan' ? [[0, 0], [0.35, 0.08], [0.8, 0.6], [0.95, 0.85], [1, 0]] : [[0, 0], [0.55, 0.02], [0.82, 0.22], [0.94, 0.95], [1, 0]];
      st.forEach(([p, a]) => l.addColorStop(p, `rgba(255,255,255,${a})`)); g.fillStyle = l; g.fillRect(0, 0, 256, 256);
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return (T[kind] = t);
  }
  // grit takes a blow: the waves on the armor flare up for a moment (poise.js), a few grey sparks
  gritHit(f) { f.gritPulse = 1; this.burst(f.chest(), 0xdbe3ec, 5, 2.5); }
  // a soft round light that always faces the camera (kind 'ball' or 'blast'); scale 1 = 1 m radius
  puff(color, op, kind, additive) {
    const mt = this.mat(color, op, additive); mt.map = this.soft(kind || 'ball');
    const m = new THREE.Mesh(this.quad || (this.quad = new THREE.PlaneGeometry(2, 2)), mt), turn = kind === 'blast' ? rand(0, 6) : 0;
    m.onBeforeRender = (r, sc, cam) => { m.quaternion.copy(cam.quaternion); if (turn) m.rotateZ(turn); m.updateMatrixWorld(true); };
    return m;
  }
  add(m, life, upd, ownGeo) { this.scene.add(m); this.list.push({ m, life, max: life, upd, own: ownGeo }); return m; }
  kill(e) { this.scene.remove(e.m); e.m.traverse(o => { if (o.material && !o.material.userData.keep) o.material.dispose(); if (e.own && o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); }); }
  update(dt) {
    { const p = typeof G !== 'undefined' && G.player, c = typeof camera !== 'undefined' && camera; if (p && c) NEARK.value = clamp(Math.hypot(c.position.x - p.pos.x, c.position.y - p.pos.y - 1.3, c.position.z - p.pos.z) * 0.72, 0.5, 4); }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]; e.life -= dt;
      const p = 1 - Math.max(0, e.life) / e.max;
      if (e.upd) e.upd(e, p, dt);
      if (e.life <= 0) { this.kill(e); this.list.splice(i, 1); }
    }
    if (this.list.length > 600) { const ex = this.list.splice(0, this.list.length - 600); ex.forEach(e => this.kill(e)); }
  }
  clear() { this.list.forEach(e => this.kill(e)); this.list = []; }

  particle(pos, vel, color, size, life, grav, additive) {
    // dust and debris are soft puffs, sparks and embers small bright beads
    if (additive === false) { size *= 2.2; const r = color >> 16 & 255, g = color >> 8 & 255, b = color & 255; if (Math.max(r, g, b) - Math.min(r, g, b) < 70) { color = (r * 0.62 | 0) << 16 | (g * 0.62 | 0) << 8 | (b * 0.62 | 0); if (grav > 8) size *= 0.5; } } // (dust and stone have the color of the floor, not of cotton)
    const m = additive === false ? this.puff(color, 0.55, 'ball', false) : new THREE.Mesh(this.sph, this.mat(color, 1, additive)); const o0 = m.material.opacity;
    m.position.copy(pos); m.scale.setScalar(size); const v = vel.clone();
    this.add(m, life, (e, p, dt) => { v.y -= (grav || 0) * dt; m.position.addScaledVector(v, dt); m.material.opacity = o0 * (1 - p); m.scale.setScalar(size * (additive === false ? 1 + p * 0.6 : 1 - p * 0.5)); });
  }
  // a thin streak flying along its own path, stretched by its speed
  spark(pos, v, color, size, life) {
    const mt = this.mat(color, 1, false); mt.toneMapped = false;
    const m = new THREE.Mesh(this.sph, mt), z = this._z || (this._z = new V3(0, 0, 1)), d = new V3(); m.position.copy(pos);
    const put = () => { const sp = v.length(); m.quaternion.setFromUnitVectors(z, d.copy(v).divideScalar(Math.max(sp, 1e-3))); return sp; };
    const s0 = put(); m.scale.set(size, size, size + s0 * 0.018);
    this.add(m, life, (e, p, dt) => { v.y -= 14 * dt; v.multiplyScalar(Math.exp(-2.5 * dt)); m.position.addScaledVector(v, dt); const sp = put(), k = 1 - p; m.scale.set(size * k, size * k, size * k + sp * 0.018); m.material.opacity = Math.min(1, k * 2); });
  }
  burst(pos, color, n, speed) {
    for (let i = 0; i < (n || 10); i++) {
      const v = new V3(rand(-1, 1), rand(0.2, 1.2), rand(-1, 1)).normalize().multiplyScalar((speed || 4) * rand(0.4, 1));
      this.spark(pos, v.multiplyScalar(1.35), color, rand(0.014, 0.03), rand(0.18, 0.42));
    }
  }
  // A melee hit's shape follows the move: a crescent that sweeps the way the weapon swings (diagonal slashes,
  // a vertical arc for overhead chops, a low arc for sweeps, a full circle for spins) or a piercing streak for stabs.
  slash(f, range, arc, color) {
    range *= (typeof MELEE_REACH === "number" ? MELEE_REACH : 1);
    const a = f.act, an = a && ({ wheel: 'spin', lowspin: 'spin', dashspin: 'spin' }[a.anim] || a.anim), heavy = !!(a && a.kind === 'heavy');
    // which hit of a multi-hit move this is (alternates the side)
    const hi = a && a.events ? Math.max(0, a.events.filter(e => e.at <= a.t + 1e-4).length - 1) : 0;
    const alt = hi % 2 === 1;
    if (['thrust', 'poke', 'pokes', 'stabH', 'spA', 'spB', 'spC', 'stabR', 'stabL', 'stabX'].includes(an) && arc <= 60) return this.thrust(f, range, color, heavy, an === 'stabX' ? 0 : an === 'stabL' || (an === 'pokes' && alt) ? 1 : an === 'stabR' ? -1 : 0);
    if (an === 'stabX') { this.thrust(f, range, color, heavy, 1); return this.thrust(f, range, color, heavy, -1); }
    let tilt = 0, dir = 1, y = 1.05, r = range;
    if (arc >= 300 || an === 'spin') { tilt = 0; y = 0.85; dir = alt ? -1 : 1; arc = 360; }
    else if (an === 'slash' || an === 'haA' || an === 'snA') { tilt = alt ? -0.45 : 0.45; dir = alt ? -1 : 1; }
    else if (an === 'slash2' || an === 'haB' || an === 'snB') { tilt = alt ? 0.4 : -0.4; dir = alt ? 1 : -1; }
    else if (an === 'chop' || an === 'hmB' || an === 'axC' || an === 'haD' || an === 'snC' || an === 'gsC' || an === 'leap' || an === 'drop' || an === 'cast2') { tilt = Math.PI / 2; dir = 1; y = 1.25; r = Math.min(range, 2.4); arc = Math.max(arc, 110); }
    else if (an === 'sweep' || an === 'hmA' || an === 'axA' || an === 'axB' || an === 'haC' || an === 'gsA' || an === 'gsB') { tilt = 0.08; y = 0.5; dir = alt ? 1 : -1; }
    else if (an === 'shswipe') return this.bashWave(f, range);
    else if (an === 'parry' || an === 'bash') { tilt = 0.2; dir = -1; }
    this.arcSweep(f, r, arc, color || 0xffffff, tilt, dir, y, heavy);
  }
  arcSweep(f, range, arcDeg, color, tilt, dir, y, heavy) {
    const a = clamp(arcDeg, 12, 360) * Math.PI / 180, SEG = 40;
    const outer = new THREE.Group(); outer.position.set(f.pos.x, f.pos.y + y * MODEL_S, f.pos.z); outer.rotation.y = f.yaw - Math.PI / 2;
    const tg = new THREE.Group(); tg.rotation.x = tilt; outer.add(tg);
    const flat = new THREE.Group(); flat.rotation.x = -Math.PI / 2; flat.scale.y = dir; tg.add(flat);
    // a comet: bright where the blade is now, thinning out behind it
    const geo = new THREE.RingGeometry(range * 0.5, range * 1.03, SEG, 1, -a / 2, a), NV = geo.attributes.position.count, col4 = new Float32Array(NV * 4).fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(col4, 4));
    const mk = (kind, op, col) => { const mt = this.mat(col, op); mt.map = this.soft(kind); mt.vertexColors = true; const m = new THREE.Mesh(geo, mt); flat.add(m); return m; };
    const o1 = heavy ? 0.75 : 0.5, o2 = heavy ? 0.8 : 0.6, body = mk('blade', o1, color), edge = mk('edge', o2, 0xffffff), dur = heavy ? 0.3 : 0.22;
    this.add(outer, dur, (e, p) => {
      const head = Math.min(1, p / 0.42) * SEG, len = SEG * 0.7, fade = p < 0.42 ? 1 : 1 - (p - 0.42) / 0.58; // the swing travels across the arc, then fades
      for (let v = 0; v < NV; v++) { const back = head - v % (SEG + 1); col4[v * 4 + 3] = back < 0 ? 0 : Math.pow(Math.max(0, 1 - back / len), 1.4) * Math.min(1, back / 1.5 + 0.2); }
      geo.attributes.color.needsUpdate = true;
      body.material.opacity = o1 * fade; edge.material.opacity = o2 * fade;
      outer.scale.setScalar(0.94 + p * 0.08);
    }, true);
    if (heavy) this.burst(new V3(f.pos.x, f.pos.y + 1, f.pos.z).addScaledVector(fwd(f.yaw), range * 0.7), color, 8, 4);
  }
  // A stab: a bright streak that shoots forward to the tip, with a small shock ring where it ends. side: -1 right hand, 1 left, 0 middle
  thrust(f, range, color, heavy, side) {
    const fw = fwd(f.yaw), rt = new V3(-Math.cos(f.yaw), 0, Math.sin(f.yaw));
    const from = f.chest().addScaledVector(rt, -(side || 0) * 0.22); from.y -= 0.1;
    const len = range * 0.95, w = heavy ? 0.16 : 0.1;
    const streak = new THREE.Mesh(new THREE.ConeGeometry(w, len, 8, 1, true), this.mat(color || 0xffffff, 0.8));
    streak.quaternion.setFromUnitVectors(UP, fw.clone().negate()); // the wide end at the tip
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 5, 1, true), this.mat(0xffffff, 1));
    core.quaternion.copy(streak.quaternion);
    const tip = from.clone().addScaledVector(fw, len);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 20), this.mat(color || 0xffffff, 0.9));
    ring.position.copy(tip); ring.quaternion.setFromUnitVectors(new V3(0, 0, 1), fw);
    const dur = heavy ? 0.26 : 0.18;
    const place = (m, k) => { m.scale.y = Math.max(0.01, k); m.position.copy(from).addScaledVector(fw, len * k / 2); };
    this.add(streak, dur, (e, p) => { const k = Math.min(1, p / 0.35); place(streak, k); streak.material.opacity = 0.8 * (p < 0.35 ? 1 : 1 - (p - 0.35) / 0.65); }, true);
    this.add(core, dur, (e, p) => { const k = Math.min(1, p / 0.35); place(core, k); core.material.opacity = p < 0.35 ? 1 : 1 - (p - 0.35) / 0.65; }, true);
    this.add(ring, dur + 0.05, (e, p) => { ring.visible = p > 0.3; ring.scale.setScalar(1 + p * (heavy ? 5 : 3)); ring.material.opacity = 0.9 * (1 - p); }, true);
  }
  // Under a fighter who casts or gets a buff: a bright emblem that stands up out of the floor at the edge of a thin ring (user, 2026-12-26: the old circle of runes looked like a skill going off there).
  // The rule: an emblem = something on this fighter; a filled circle without one = the ground is dangerous. flame, frost, eye = a mage casting; shield = protected; power = stronger or faster
  emblemTex(kind) {
    const T = this._emb || (this._emb = {}); if (T[kind]) return T[kind]; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), P = (d, f) => { const p = new Path2D(d); if (f) g.fill(p); else g.stroke(p); };
    g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 8;
    for (const blur of [16, 0]) { g.shadowColor = '#fff'; g.shadowBlur = blur; g.globalAlpha = blur ? 0.75 : 1;
      if (kind === 'flame') { P('M66 14C72 36 98 48 96 80C94 102 80 114 64 114C46 114 32 102 32 82C32 66 42 58 46 44C54 50 56 56 56 62C64 50 68 34 66 14Z', 1); g.globalCompositeOperation = 'destination-out'; g.shadowBlur = 0; g.globalAlpha = 1; if (!blur) P('M65 70C70 80 79 84 78 95C77 103 71 107 64 107C56 107 50 102 50 94C50 85 61 82 65 70Z', 1); g.globalCompositeOperation = 'source-over'; }
      else if (kind === 'frost') for (let i = 0; i < 6; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 3); P('M0 0V-50M0 -30L-13 -43M0 -30L13 -43'); g.restore(); }
      else if (kind === 'leaf') { P('M64 118V58'); P('M64 74C40 76 22 62 18 34C46 32 62 48 64 74Z', 1); P('M64 58C66 34 82 18 110 16C110 44 92 60 64 58Z', 1); }
      else if (kind === 'eye') { P('M12 64Q64 14 116 64Q64 114 12 64Z'); P('M64 40Q76 64 64 88Q52 64 64 40Z', 1); }
      else if (kind === 'shield') { P('M64 14L104 28V62C104 88 86 106 64 116C42 106 24 88 24 62V28Z'); P('M64 34V94M44 56H84'); }
      else { g.lineWidth = 13; P('M28 62L64 26L100 62'); P('M28 100L64 64L100 100'); } }
    return (T[kind] = new THREE.CanvasTexture(c));
  }
  sigil(f, color, dur, kind) {
    kind = kind || (f.wid === 'fire' ? 'flame' : f.wid === 'ice' ? 'frost' : f.wid === 'life' ? 'leaf' : 'eye'); const N = 6, R = 1.0;
    if (!this._embG) { // the picture six times behind itself, the back ones darker: it stands there like something cut out of light, a hand thick
      const p = [], u = [], c = [], ix = []; for (let i = 0; i < N; i++) { const z = (i / (N - 1) - 1) * 0.16, a = i === N - 1 ? 1 : 0.35 + 0.25 * i / N; for (const [x, y] of [[-1, 0], [1, 0], [1, 2], [-1, 2]]) { p.push(x * 0.5, y * 0.5, z); u.push((x + 1) / 2, y / 2); c.push(a, a, a); } const k = i * 4; ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
      const g = this._embG = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix);
      this._embR = new THREE.RingGeometry(0.965, 1, 64).rotateX(-Math.PI / 2); this._embQ = new THREE.PlaneGeometry(1, 1);
    }
    const g = new THREE.Group(), flat = new THREE.Group(), post = new THREE.Group(), ring = new THREE.Mesh(this._embR, this.mat(color, 0, false)), dark = new THREE.Mesh(this._embQ, this.mat(0x05040a, 0, false)), em = new THREE.Mesh(this._embG, this.mat(color, 0, false)), glow = new THREE.Mesh(this._embQ, this.mat(color, 0)), hot = new THREE.Mesh(this._embQ, this.mat(0xffffff, 0));
    dark.material.map = glow.material.map = this.soft('ball'); em.material.map = hot.material.map = this.emblemTex(kind); em.material.vertexColors = true; for (const m of [ring, em]) m.material.toneMapped = false;
    dark.scale.setScalar(1.75); dark.position.set(0, 0.5, -0.2); glow.scale.setScalar(1.5); glow.position.set(0, 0.5, -0.19); hot.position.set(0, 0.5, 0.004); [dark, glow, em, hot].forEach((m, i) => { m.renderOrder = 2 + i; }); flat.add(ring); post.add(dark, glow, em, hot); g.add(flat, post);
    const life = clamp(dur || 0.6, 0.6, 1.4);
    this.add(g, life, (e, p) => {
      const x = f.pos.x, z = f.pos.z, y = groundH(x, z), cx = camera.position.x - x, cz = camera.position.z - z, l = Math.hypot(cx, cz) || 1, t = p * life, on = Math.min(1, t / 0.08), off = p < 0.72 ? 1 : (1 - p) / 0.28, up = 1 - Math.pow(1 - Math.min(1, t / 0.2), 3), k = on * off * (f.alive ? 1 : 0);
      g.position.set(x, y + 0.05, z); groundLean(x, z, flat.quaternion); flat.scale.setScalar(R * (0.7 + 0.3 * up)); post.position.set(cx / l * R * 0.92, groundH(x + cx / l * R * 0.92, z + cz / l * R * 0.92) - y + 0.02 + 0.06 * up, cz / l * R * 0.92); post.rotation.y = Math.atan2(cx, cz); post.scale.set(0.62, 0.62 * Math.max(0.05, up), 0.62); // (on the near side of the ring for whoever looks, so the legs never hide it)
      ring.material.opacity = 0.6 * k; dark.material.opacity = 0.36 * k; em.material.opacity = 0.62 * k; glow.material.opacity = 0.09 * k * (0.85 + 0.15 * Math.sin(t * 12)); hot.material.opacity = 0.05 * k + 0.35 * k * Math.max(0, 1 - t / 0.18);
    }, true);
  }
  // a ball of light growing between the hands while casting
  // a skill starting: a glint in the skill's color on the weapon, and the gesture of a skill that works at once
  tell(f, pose, dur, color, k = 1) {
    if (pose) f.flo = { pose, t: 0, dur };
    const core = this.puff(0xffffff, 0.95), halo = this.puff(color, 0.95), g = new THREE.Group(), v = new V3(); g.add(core, halo);
    const palm = f.wid === 'void' || f.wid === 'ice' || isStaff(f); if (f.wid === 'musket') k *= 0.45; if (palm) { k *= 0.5; const w = this.mat(color, 0.9); w.map = this.soft('swirl'); const d = new THREE.Mesh(this._pq || (this._pq = new THREE.PlaneGeometry(2, 2)), w); d.onBeforeRender = () => {}; g.add(d); g.userData.sw = d; } const rays = (palm ? [] : [0, 1]).map(i => { const m = new THREE.Mesh(this.ray1 || (this.ray1 = new THREE.PlaneGeometry(1, 0.09)), this.mat(color, 0.9)); m.material.map = this.soft('ray'); m.userData.a = i * Math.PI / 2 + 0.4; g.add(m); return m; });
    this.add(g, Math.max(0.24, dur * 0.7), (e, p) => {
      if (f.wid === 'void' || f.wid === 'ice') { f.armR.userData.anchor.getWorldPosition(v); } else if (f.tipMark && MELEE[f.wid]) f.tipMark.getWorldPosition(v); else v.copy(f.tipPos());
      g.position.copy(v); const s = Math.sin(Math.PI * Math.min(1, p * 1.05)); core.scale.setScalar((0.05 + 0.22 * s) * k); halo.scale.setScalar((0.1 + 0.75 * s) * k);
      if (palm) { const d = g.userData.sw; d.quaternion.copy(camera.quaternion); d.rotateZ(-p * 7); d.scale.setScalar((0.08 + 0.62 * s) * k); d.material.opacity = s; halo.scale.multiplyScalar(0.8); } // (light that turns into the palm)
      for (const m of rays) { m.quaternion.copy(camera.quaternion); m.rotateZ(m.userData.a + p * 0.8); m.scale.set((0.2 + 1.15 * s) * k, 1, 1); m.material.opacity = 0.9 * s; }
    });
  }
  // the light of a skill at the spot where its blade lands: there at once, gone in a sixth of a second (k = size)
  hitStar(p, color, k = 1) {
    const core = this.puff(0xffffff, 1), halo = this.puff(color, 0.9), g = new THREE.Group(), turn = rand(0, 3); g.position.copy(p); g.add(core, halo);
    const rays = [0, 1, 2].map(i => { const m = new THREE.Mesh(this.ray1 || (this.ray1 = new THREE.PlaneGeometry(1, 0.09)), this.mat(i ? color : 0xffffff, 0.95)); m.material.map = this.soft('ray'); m.userData.a = turn + i * 1.05; m.userData.l = i ? 0.75 : 1.25; g.add(m); return m; });
    this.add(g, 0.17, (e, u) => {
      const s = (0.55 + 0.45 * Math.min(1, u / 0.18)) * (1 - u * u); core.scale.setScalar(0.34 * k * s); halo.scale.setScalar(0.95 * k * s); core.material.opacity = 1 - u; halo.material.opacity = 0.9 * (1 - u);
      for (const m of rays) { m.quaternion.copy(camera.quaternion); m.rotateZ(m.userData.a); m.scale.set(m.userData.l * k * (0.7 + 0.8 * u), 1 - 0.7 * u, 1); m.material.opacity = 0.95 * (1 - u); }
    });
  }
  handOrb(f, color, dur) {
    if (f.wid === 'fire' && FIERY(color | 0x001800)) color = 0xff7e26; // (fire, not a red lamp)
    const m = this.puff(0xffffff, 0.75), halo = this.puff(color, 0.8);
    const g = new THREE.Group(); g.add(m, halo);
    const life = clamp(dur || 0.5, 0.25, 1);
    this.add(g, life, (e, p) => {
      const pm = isPalm(f), at = pm ? f.armR.userData.anchor.getWorldPosition(new V3()) : isStaff(f) ? f.tipPos().addScaledVector(fwd(f.yaw), f.wid === 'fire' ? -0.35 : -0.45) : f.hold ? f.hold.getWorldPosition(new V3()) : f.chest(); at.addScaledVector(pm ? f.aimDir : fwd(f.yaw), pm ? 0.14 : 0.35);
      g.position.copy(at);
      const s = p < 0.6 ? p / 0.6 : 1 - (p - 0.6) / 0.4;
      m.scale.setScalar(0.06 + 0.1 * s); halo.scale.setScalar(0.16 + 0.34 * s);
    });
  }
  cone(f, range, arc, color) {
    const a = arc * Math.PI / 180;
    const g = new THREE.CircleGeometry(range, 24, f.yaw - Math.PI / 2 - a / 2, a), mt = this.mat(color, 0.5); mt.map = this.soft('fan');
    const m = new THREE.Mesh(g, mt);
    m.rotation.x = -Math.PI / 2; m.position.set(f.pos.x, f.pos.y + 1.1, f.pos.z);
    this.add(m, 0.25, (e, p) => { m.material.opacity = 0.5 * (1 - p); m.scale.setScalar(0.5 + 0.5 * Math.sqrt(p)); }, true);
    for (let i = 0; i < 16; i++) {
      const v = fwd(f.yaw + rand(-a / 2, a / 2)).multiplyScalar(rand(8, 16)); v.y = rand(-0.5, 1.5);
      this.particle(f.chest().addScaledVector(fwd(f.yaw), 0.8), v, Math.random() < 0.75 ? color : 0xb0a898, 0.06, 0.35, 2);
    }
  }
  ring(pos, r, color) {
    const mt = this.mat(color, 0.6); mt.map = this.soft('shock');
    const gy = groundH(pos.x, pos.z), turn = rand(0, 6);
    if (pos.y - gy > 0.7) { // in the air
      const m = new THREE.Mesh(new THREE.CircleGeometry(r * 1.06, 48), mt); m.rotation.x = -Math.PI / 2; m.rotation.z = turn; m.position.set(pos.x, pos.y + 0.08, pos.z);
      this.add(m, 0.42, (e, p) => { m.scale.setScalar(0.25 + 0.75 * (1 - Math.pow(1 - p, 3))); mt.opacity = 0.6 * (1 - p) * (1 - p * 0.4); }, true);
    } else {
      const m = landMesh(pos, 0.01, r * 1.06, mt, 0.08); m.lay(0.25, turn);
      this.add(m, 0.42, (e, p) => { m.lay(0.25 + 0.75 * (1 - Math.pow(1 - p, 3)), turn); mt.opacity = 0.6 * (1 - p) * (1 - p * 0.4); }, true);
    }
    if (r >= 2.2) {
      // a shockwave: a low, torn wall of force rolling outward with dust, and cracks in the ground
      const wm = this.mat(color, 0.4); this.wall(wm);
      const wall = landFence(pos, r, 0.55, wm), wt = rand(0, 1); wall.lay(0.1, 1, wt);
      this.add(wall, 0.36, (e, p) => { wall.lay(0.1 + 0.9 * (1 - Math.pow(1 - p, 2.4)), 1 - p * 0.6, wt); wm.opacity = 0.4 * (1 - p); }, true);
      for (let i = 0; i < 9; i++) { const an = i / 9 * TAU + rand(-0.3, 0.3), v = new V3(Math.cos(an), 0.16, Math.sin(an)).multiplyScalar(r * rand(1.6, 2.4)); this.particle(new V3(pos.x + Math.cos(an) * 0.5, gy + 0.12, pos.z + Math.sin(an) * 0.5), v, 0x8d7f6c, rand(0.07, 0.15), rand(0.3, 0.5), 0.4, false); }
      this.cracks(pos, r * 0.85); // (blade.js)
    } else {
      // a buff: a column of light rising around the fighter
      const col = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.7, 2.4, 24, 1, true), this.wall(this.mat(color, 0.55)));
      col.position.set(pos.x, gy + 1.2, pos.z);
      this.add(col, 0.6, (e, p) => { col.scale.set(1 - p * 0.3, 0.3 + p, 1 - p * 0.3); col.position.y = gy + 1.2 * (0.3 + p); col.material.opacity = 0.17 * (1 - p); }, true);
      for (let i = 0; i < 10; i++) { const an = i / 10 * TAU; this.particle(new V3(pos.x + Math.cos(an) * r * 0.6, gy + 0.2, pos.z + Math.sin(an) * r * 0.6), new V3(-Math.sin(an) * 1.5, rand(2, 3.5), Math.cos(an) * 1.5), color, 0.06, 0.6, 0); }
    }
  }
  explosion(pos, r, color) {
    const m = this.puff(color, 0.95, 'blast'), m2 = this.puff(color, 0.6, 'blast'), core = this.puff(0xfff4d8, 1);
    for (const x of [m, m2, core]) x.position.copy(pos);
    this.add(m2, 0.55, (e, p) => { m2.scale.setScalar(0.4 + r * 1.25 * (1 - Math.pow(1 - p, 3))); m2.material.opacity = 0.6 * (1 - p) * (1 - p); });
    this.add(m, 0.4, (e, p) => { m.scale.setScalar(0.4 + r * (1 - Math.pow(1 - p, 3))); m.material.opacity = 0.95 * (1 - p); });
    this.add(core, 0.18, (e, p) => { core.scale.setScalar(0.3 + r * 0.7 * Math.sqrt(p)); core.material.opacity = 1 - p; });
    this.burst(pos, color, 22, 9);
    this.smoke(pos, 6);
    this.ring(new V3(pos.x, groundH(pos.x, pos.z), pos.z), r, color);
  }
  tracer(a, b, col) {
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 5, 1, true), this.mat(col || 0xffe2a0, 0.9)); if (col) m.scale.set(2.2, 1, 2.2);
    m.position.copy(a).lerp(b, 0.5);
    m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
    this.add(m, 0.12, (e, p) => { m.material.opacity = 0.9 * (1 - p); }, true);
    const flash = new THREE.Mesh(this.sph, this.mat(col || 0xffd080, 1)); flash.position.copy(a);
    this.add(flash, 0.08, (e, p) => { flash.scale.setScalar(0.25 * (1 - p) + 0.05); flash.material.opacity = 1 - p; });
    this.smoke(a, 3, 0.15);
  }
  // a gun going off: a star of flame at the barrel for two or three frames, then smoke rolling forward
  shot(a, dir, size, col) {
    size = size || 1; const d = dir.clone().normalize();
    for (let i = 0; i < 2; i++) { const c = new THREE.Mesh(this.cone1 || (this.cone1 = new THREE.ConeGeometry(0.5, 1, 7, 1, true)), this.mat(i ? 0xfff4d0 : col || 0xffa040, 1)), L = (i ? 0.45 : 0.8) * size, w = (i ? 0.13 : 0.24) * size;
      c.quaternion.setFromUnitVectors(UP, d); this.add(c, 0.07, (e, p) => { const k = 0.6 + 0.4 * Math.sqrt(p); c.scale.set(w * k, L * k, w * k); c.position.copy(a).addScaledVector(d, L * k * 0.5); c.material.opacity = 1 - p * p; }); }
    const g = this.puff(col || 0xffc070, 0.9); g.position.copy(a); this.add(g, 0.09, (e, p) => { g.scale.set(1.5 * size, 1.5 * size, 1); g.material.opacity = 0.9 * (1 - p); });
    for (let i = 0; i < 6; i++) this.particle(a, d.clone().multiplyScalar(rand(5, 11)).add(new V3(rand(-1.4, 1.4), rand(-0.6, 1.6), rand(-1.4, 1.4))), col || 0xffc860, 0.05, rand(0.12, 0.24), 4);
    for (let i = 0; i < 7; i++) {
      const m = this.puff(pick([0x8a857c, 0x9a958a, 0x6a665f]), 0.4, 'blast', false), v = d.clone().multiplyScalar(rand(0.8, 3.4)).add(new V3(rand(-0.3, 0.3), rand(0.1, 0.5), rand(-0.3, 0.3))), s0 = rand(0.16, 0.3) * size;
      m.position.copy(a).addScaledVector(d, rand(0, 0.35));
      this.add(m, rand(0.5, 1.0), (e, p, q) => { m.position.addScaledVector(v, q); v.multiplyScalar(Math.exp(-3 * q)); m.scale.setScalar(s0 * (1 + 2.6 * Math.sqrt(p))); m.material.opacity = 0.4 * (1 - p) * (1 - p); });
    }
  }
  telegraph(p, r, dur, color) {
    const disc = landMesh(p, 0.01, r, this.mat(color, 0.2), 0.06), edge = landMesh(p, r - 0.12, r, this.mat(color, 0.9), 0.07), fill = landMesh(p, 0.01, r, this.mat(color, 0.35), 0.08);
    this.add(disc, dur, (e, q) => { disc.material.opacity = 0.15 + 0.25 * Math.abs(Math.sin(q * 12)); }, true);
    this.add(edge, dur, null, true);
    fill.lay(0.02); this.add(fill, dur, (e, q) => fill.lay(Math.max(0.02, q)), true);
  }
  pillar(p, k) { // (k = how much wider than 2.6 m)
    k = k || 1;
    const y = groundH(p.x, p.z);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(2.1 * k, 2.6 * k, 7, 24, 1, true), this.mat(0xff5a10, 0.95)); this.wall(col.material);
    col.position.set(p.x, y + 3.5, p.z);
    this.add(col, 0.8, (e, q) => { col.scale.set(1 - q * 0.3, Math.min(1, q * 5), 1 - q * 0.3); col.position.y = y + 3.5 * Math.min(1, q * 5); col.material.opacity = 0.75 * (1 - q); col.rotation.y += 0.2; }, true);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(1.1 * k, 1.6 * k, 8, 16, 1, true), this.mat(0xffc04a, 0.95)); this.wall(inner.material); const hot = this.puff(0xffd890, 0.9); hot.position.set(p.x, y + 0.6, p.z); this.add(hot, 0.45, (e, q) => { hot.scale.set(2.6 * k, 1.6 * k, 1); hot.material.opacity = 0.9 * (1 - q); });
    inner.position.set(p.x, y + 4, p.z);
    this.add(inner, 0.6, (e, q) => { inner.scale.y = Math.min(1, q * 6); inner.material.opacity = 0.8 * (1 - q); }, true);
    for (let i = 0; i < 30; i++) this.particle(new V3(p.x + rand(-2, 2) * k, y + 0.3, p.z + rand(-2, 2) * k), new V3(rand(-1, 1), rand(6, 14), rand(-1, 1)), pick([0xff7a1a, 0xffb040, 0xff4a00]), rand(0.08, 0.2), rand(0.5, 0.9), 6);
    this.ring(new V3(p.x, y, p.z), 2.7 * k, 0xff6a00);
  }
  flame(f, dt) {
    this.flameAcc += dt * 55;
    const from = f.tipPos();
    while (this.flameAcc > 1) {
      this.flameAcc -= 1;
      const v = fwd(f.yaw + rand(-0.32, 0.32)).multiplyScalar(rand(8, 12) * ((f.act && f.act.far) || 1)); v.y = f.aimDir.y * 8 + rand(-0.6, 1.2);
      const color = pick([0xff7a1a, 0xffb040, 0xff4a00, 0xffe08a]);
      const m = new THREE.Mesh(this.sph, this.mat(color, 0.9)); m.position.copy(from); const s0 = rand(0.06, 0.12);
      this.add(m, rand(0.45, 0.6), (e, p, d) => { m.position.addScaledVector(v, d); v.y += 2 * d; m.scale.setScalar(s0 + p * 0.55); m.material.opacity = 0.9 * (1 - p); });
    }
  }
  // freezing wind out of the palms: pale rolling air, thin white streaks and a little snow
  gale(f, dt) {
    this.galeAcc = (this.galeAcc || 0) + dt * 46; const from = f.chest().addScaledVector(fwd(f.yaw), 0.75);
    while (this.galeAcc > 1) {
      this.galeAcc -= 1; const v = fwd(f.yaw + rand(-0.4, 0.4)).multiplyScalar(rand(11, 15)); v.y = clamp(f.aimDir.y, -0.5, 0.5) * 9 + rand(-1.1, 1.3); const at = from.clone().add(new V3(rand(-0.18, 0.18), rand(-0.2, 0.2), rand(-0.18, 0.18))), u = Math.random();
      if (u < 0.5) { const m = this.puff(pick([0x9fdcff, 0xc8ecff, 0x7cc4f0]), 0.5, 'blast', u < 0.2), s0 = rand(0.14, 0.24); m.position.copy(at); this.add(m, rand(0.42, 0.56), (e, p, d) => { m.position.addScaledVector(v, d); m.scale.setScalar(s0 + p * 0.95); m.material.opacity = 0.42 * (1 - p) * Math.min(1, p * 8); }); }
      else if (u < 0.85) this.streakAir(at, v.multiplyScalar(1.25), rand(0.5, 1.1), rand(0.3, 0.42));
      else this.particle(at, v.multiplyScalar(0.8), 0xffffff, rand(0.03, 0.055), 0.5, 2);
    }
  }
  streakAir(at, v, len, life) { // (one thin line of moving air)
    const m = new THREE.Mesh(this.sph, this.mat(0xeaf8ff, 0.75)); m.position.copy(at); m.quaternion.setFromUnitVectors(this._z || (this._z = new V3(0, 0, 1)), v.clone().normalize());
    this.add(m, life, (e, p, d) => { m.position.addScaledVector(v, d); m.scale.set(0.018, 0.018, len * Math.min(1, p * 5) * 0.5); m.material.opacity = 0.75 * (1 - p); });
  }
  smoke(pos, n, size) {
    for (let i = 0; i < (n || 10); i++) {
      const m = this.puff(pick([0x4a4642, 0x5a554e, 0x35312e]), 0.5, 'blast', false);
      m.position.set(pos.x + rand(-0.4, 0.4), pos.y + rand(0.2, 1.6), pos.z + rand(-0.4, 0.4));
      const v = new V3(rand(-1, 1), rand(0.5, 1.6), rand(-1, 1)); const s0 = (size || 0.35) * rand(1.1, 2);
      this.add(m, rand(0.6, 1.0), (e, p, d) => { m.position.addScaledVector(v, d); m.scale.setScalar(s0 * (1 + p * 1.5)); m.material.opacity = 0.5 * (1 - p); });
    }
  }
  dust(pos) {
    this.smoke(pos, 4, 0.3);
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * TAU;
      this.particle(new V3(pos.x, pos.y + 0.1, pos.z), new V3(Math.cos(a) * rand(3, 6), rand(0.5, 2), Math.sin(a) * rand(3, 6)), 0x9a8a70, rand(0.1, 0.2), 0.5, 3, false);
    }
  }
  heal(f) { // (the light itself: ward.js; here only the first warm breath of it at the chest)
    const m = this.puff(0x5ad86a, 0.0), t = f.chest(); m.position.copy(t); this.add(m, 0.45, (e, p) => { m.position.copy(f.chest(t)); m.scale.setScalar(0.35 + 0.75 * p); m.material.opacity = 0.34 * Math.sin(Math.PI * Math.min(1, p * 1.2)) ** 2; });
  }
  // a glowing circle on the ground for `dur` seconds (ability zones)
  zone(p, r, dur, color, op) {
    const o0 = Math.min(1, (op ?? 0.22) * 3.4);
    const disc = landMesh(p, 0.01, r, this.mat(color, o0), 0.07); disc.material.map = this.soft('swirl');
    this.add(disc, dur, (e, q) => { disc.material.opacity = o0 * (q > 0.85 ? (1 - q) / 0.15 : 1) * (0.88 + 0.12 * Math.sin(G.time * 5)); disc.lay(1, G.time * 0.35); }, true);
    const edge = landMesh(p, r - 0.07, r, this.mat(color, 0.8), 0.08);
    this.add(edge, dur, (e, q) => { edge.material.opacity = 0.8 * (q > 0.85 ? (1 - q) / 0.15 : 1); }, true);
  }
  // A blizzard: the ground freezes white, snow is driven round and down hard, mist rolls along the ground and shards of ice hit it
  blizzard(p, r, dur) {
    const y = groundH(p.x, p.z), fade = (q) => Math.min(1, q * dur / 0.35) * (q > 0.88 ? (1 - q) / 0.12 : 1);
    if (!this._frost) {
      const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), gr = g.createRadialGradient(256, 256, 20, 256, 256, 256);
      gr.addColorStop(0, 'rgba(236,248,255,.92)'); gr.addColorStop(0.62, 'rgba(176,220,248,.8)'); gr.addColorStop(0.9, 'rgba(228,244,255,.86)'); gr.addColorStop(1, 'rgba(228,244,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 26; i++) { let a = i / 26 * TAU + rand(-0.1, 0.1), d = rand(10, 60), x = 256 + Math.cos(a) * d, z = 256 + Math.sin(a) * d; g.beginPath(); g.moveTo(x, z); while (d < 236) { d += rand(18, 40); a += rand(-0.16, 0.16); x = 256 + Math.cos(a) * d; z = 256 + Math.sin(a) * d; g.lineTo(x, z); } g.strokeStyle = i % 3 ? 'rgba(255,255,255,.75)' : 'rgba(80,150,205,.55)'; g.lineWidth = rand(1, 3); g.stroke(); }
      for (let i = 0; i < 260; i++) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * 244; g.fillStyle = `rgba(255,255,255,${rand(0.3, 0.9)})`; g.beginPath(); g.arc(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, rand(1, 4.5), 0, TAU); g.fill(); }
      this._frost = new THREE.CanvasTexture(c);
    }
    const fm = this.mat(0xffffff, 0, false); fm.map = this._frost; const disc = landMesh(p, 0.01, r * 1.04, fm, 0.06), lim = Phys.reach(p, r, 72), free = (a, d) => d < lim[Math.floor((((a % TAU) + TAU) % TAU) / TAU * 72)]; disc.lay(0.3);
    this.add(disc, dur, (e, q) => { disc.lay(0.3 + 0.7 * Math.min(1, q * dur / 0.35)); fm.opacity = 0.5 * fade(q); }, true);
    const edge = landMesh(p, r - 0.1, r, this.mat(0xeaf8ff, 0), 0.08);
    this.add(edge, dur, (e, q) => { edge.material.opacity = 0.9 * fade(q); }, true);
    // the storm itself: two walls of driven snow and cold smoke racing round against each other (magicfx.js)
    for (const [k, h, sp, op] of [[1.0, 4.4, 1, 0.5], [0.62, 5.6, -1, 0.34]]) { const m = FireFX.mesh(FireFX.ringGeo(), FireFX.mat(2, 0x8cc4ee)), U = m.material.uniforms; U.uLo.value.set(0x24506e).multiplyScalar(0.6); U.uHot.value.set(0xe6f6ff); m.scale.set(r * k * 0.94 * sp, h, r * k * 0.94); m.position.set(p.x, y - 0.1, p.z); U.uSee.value = 0; this.add(m, dur, (e, q, dt) => { U.uT.value += dt * 1.15; U.uSee.value = op * fade(q); m.rotation.y -= dt * 2.2 * sp; }); }
    // the snow: one set of streaks, each on its own way round and down
    // (a cold grey-blue veil turning behind it, so white snow reads against a warm sky and pale stone)
    for (const [k, h, op, sp] of [[1, 4.6, 0.15, 1.1], [0.72, 3.6, 0.1, -1.7]]) {
      const vm = this.mat(0x6d93b4, 0, false); this.wall(vm); const veil = landFence(p, r * k, h, vm); let vt = 0;
      this.add(veil, dur, (e, q, dt) => { vt -= sp * dt / TAU; veil.lay(1, 1, vt); vm.opacity = op * fade(q); }, true);
    }
    const wide = Math.min(1.7, r * r / 16), N = Math.round(560 * wide), pos = new Float32Array(N * 6), fl = []; for (let i = 0; i < N; i++) fl.push({ a: rand(0, TAU), d: Math.sqrt(Math.random()) * r, h: rand(0, 5), v: rand(11, 19), w: rand(2.8, 5.2) });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const lm = new THREE.LineBasicMaterial({ color: 0xd4ecfb, transparent: true, opacity: 0, depthWrite: false }), snow = new THREE.LineSegments(geo, lm); snow.frustumCulled = false; snow.position.set(p.x, y, p.z);
    this.add(snow, dur, (e, q, dt) => {
      for (let i = 0; i < N; i++) { const s = fl[i]; s.h -= s.v * dt; s.a += s.w * dt * (1.3 - 0.6 * s.d / r); if (s.h < 0) { s.h = rand(4.2, 5.4); s.a = rand(0, TAU); s.d = Math.sqrt(Math.random()) * r; }
        const k = i * 6, x = Math.cos(s.a) * s.d, z = Math.sin(s.a) * s.d; let l = 0.024; if (!free(s.a, s.d)) { pos.fill(0, k, k + 6); pos[k + 1] = pos[k + 4] = -50; continue; } const s_h = s.h + groundH(p.x + x, p.z + z) - y; pos[k] = x; pos[k + 1] = s_h; pos[k + 2] = z; pos[k + 3] = x + Math.sin(s.a) * s.d * s.w * l; pos[k + 4] = s_h + s.v * l; pos[k + 5] = z - Math.cos(s.a) * s.d * s.w * l; }
      geo.attributes.position.needsUpdate = true; lm.opacity = 0.09 * fade(q);
    }, true);
    // flakes, mist and shards
    let t0 = 0, t1 = 0; const drive = new THREE.Group();
    this.add(drive, dur * 0.94, (e, q, dt) => {
      for (t0 += dt; t0 > 0.045 / wide; t0 -= 0.045 / wide) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * r; if (!free(a, d)) continue; const y = groundH(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d), tan = new V3(-Math.sin(a), 0, Math.cos(a)); this.particle(new V3(p.x + Math.cos(a) * d, y + rand(1.6, 4), p.z + Math.sin(a) * d), tan.clone().multiplyScalar(rand(4, 7)).setY(-rand(5, 8)), 0xffffff, rand(0.07, 0.14), 0.5, 0); if (Math.random() < 0.16) { const b = rand(0, TAU); this.particle(new V3(p.x + Math.cos(b) * r * 0.8, y + 0.35, p.z + Math.sin(b) * r * 0.8), new V3(-Math.sin(b) * 4, 0.25, Math.cos(b) * 4), 0xe4f3fc, rand(0.35, 0.6), 0.7, 0, false); } }
      for (t1 += dt; t1 > 0.24 / wide; t1 -= 0.24 / wide) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * r * 0.85; if (!free(a, d + 0.3)) continue; const y = groundH(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d), q2 = new V3(p.x + Math.cos(a) * d, y, p.z + Math.sin(a) * d); this.spike(q2, rand(0.35, 0.75)); this.burst(new V3(q2.x, y + 0.2, q2.z), 0xe8f8ff, 3, 2.5); }
    });
  }
  // an ice spike rising out of the ground
  spike(p, h) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.45, h, 5), new THREE.MeshStandardMaterial({ color: 0x4a9fd8, emissive: 0x0a3a66, emissiveIntensity: 0.6, roughness: 0.12, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.9 }));
    sp.position.set(p.x, p.y + h / 2, p.z); sp.rotation.y = Math.random() * 3;
    this.add(sp, 0.9, (e, q) => { sp.scale.y = Math.min(1, q * 8); sp.position.y = p.y + h / 2 * sp.scale.y; sp.material.opacity = 0.85 * (q > 0.6 ? (1 - q) / 0.4 : 1); }, true);
  }
  projMesh(o) {
    const g = new THREE.Group(); const s = o.scale || 1;
    if (o.model === 'fireball') {
      const halo = this.puff(o.color, 0.75), glow = this.puff(o.color, 1, 'blast'), core = this.puff(0xffffff, 0.95);
      halo.scale.setScalar(0.85 * s); glow.scale.setScalar(0.5 * s); core.scale.setScalar(0.2 * s); g.add(halo, glow, core);
    } else if (o.model === 'bomb') { g.add(bombMesh(s)); g.userData.glow = g.children[0].userData.glow;
    } else if (o.model === 'trap') { const tr = trapMesh(false), t0 = performance.now(); tr.scale.setScalar(0.9); g.add(tr, this.streak(0xc8d4e2, 2, 0.3)); tr.children[0].onBeforeRender = () => { tr.rotation.y = (performance.now() - t0) * 0.016; }; // spinning flat
    } else if (BOLTS[o.model]) { g.add(this.fastBolt(o.model));
    } else if (o.model === 'orb' || o.model === 'orbHeal') { g.add(this.voidOrb(o.model === 'orbHeal'));
    } else if (THROWN[o.model]) { g.add(this.thrownAxe(o.model));
    } else if (o.model === 'bolt') { g.add(Siege.bolt()); // (out of a ballista: siege.js)
    } else if (o.model === 'javelin') {
      const m = Paint.thrown('spear'); m.position.z = -0.95; g.add(m);
    } else if (o.model === 'axe') { // end over end
      const ax = new THREE.Group(), shaft = flyingAxe(); ax.add(shaft);
      const t0 = performance.now(); shaft.onBeforeRender = () => { ax.rotation.x = (performance.now() - t0) * 0.017; };
      const blur = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.34, 20), this.mat(0xdfe6ee, 0.16)); blur.rotation.y = Math.PI / 2; blur.material.side = THREE.DoubleSide; g.add(blur); g.add(ax);
    } else {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.36), new THREE.MeshStandardMaterial({ color: 0xd6dbe2, metalness: 0.9, roughness: 0.2 })); g.add(blade);
      const glint = new THREE.Mesh(this.sph, this.mat(0xffffff, 0.4)); glint.scale.setScalar(0.08); g.add(glint);
    }
    return g;
  }
}
