'use strict';
// ================= the fire staff's fire (user, 2026-12-27: every skill compared with a real one) =================
// One kind of flame for all of it: tongues that race along, white-hot where they come out, orange, then dark red where they tear apart. The jet of the flamethrower, the pillar and the rolling ring of the wave are made of it.
// Looks only; the Burning Dash has its own (fireshell.js).
const FireFX = (() => {
  const VERT = `attribute vec2 fsX; varying vec3 vP; varying vec2 vX; varying vec3 vN, vV; uniform float uT, uOut, uKind, uLen;
    void main() {
      vec3 p = position; vX = fsX; float b = fsX.x, a = atan(p.y, p.x);
      if (uKind < 0.5) { vP = vec3(cos(a), sin(a), p.z * 5.0); float w = sin(a * 4.0 + uT * 13.0 + b * 9.0 + fsX.y * 2.0) * 0.5 + sin(a * 3.0 - uT * 19.0 + b * 14.0) * 0.5; p.xy *= 1.0 + w * (0.05 + 0.15 * b); p.xy += vec2(sin(uT * 15.0 + b * 7.0), cos(uT * 12.0 + b * 6.0)) * 0.09 * b; p.y += 0.16 * b * b; }
      else { a = atan(p.z, p.x); vP = vec3(cos(a), sin(a), p.y * (uKind < 1.5 ? 5.0 : 1.6)); float w = sin(a * 5.0 + uT * 11.0 + b * 8.0 + fsX.y * 2.0) * 0.5 + sin(a * 3.0 - uT * 16.0 + b * 11.0) * 0.5; p.xz *= 1.0 + w * (0.03 + 0.12 * b); }
      vec4 v = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`;
  const FRAG = `varying vec3 vP; varying vec2 vX; varying vec3 vN, vV; uniform float uT, uOut, uKind, uSee, uLen; uniform vec3 uLo, uMid, uHot;
    float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float n3(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main() {
      float b = vX.x; vec3 q;
      if (uKind < 0.5) q = vec3(vP.xy * 1.7, vP.z * uLen * 0.16 - uT * 11.0 + vX.y * 5.3);        // the jet: racing away from the staff
      else if (uKind < 1.5) q = vec3(vP.xy * 2.2, vP.z * 0.62 - uT * 8.0 + vX.y * 5.3);           // the pillar: racing up
      else { float c = cos(uT * 7.0 + b * 1.1 + vX.y), s = sin(uT * 7.0 + b * 1.1 + vX.y); q = vec3(mat2(c, -s, s, c) * vP.xy * 3.4, vP.z * 1.1 - uT * 2.0 + vX.y * 5.3); } // the ring: racing round
      float n = n3(q) * 0.6 + n3(q * vec3(2.5, 2.5, 1.9)) * 0.4, rim = 1.0 - abs(dot(normalize(vN), normalize(vV))), core = uKind < 0.5 ? 1.0 - smoothstep(0.0, 0.95, b) : 1.0 - smoothstep(0.0, 0.7, b);
      float f = clamp((uKind < 0.5 ? 0.3 : 0.2) + core * 0.5 + (1.0 - rim) * 0.16 + (n - 0.45) * 1.9 - b * 0.12, 0.0, 1.0), e = b * (uKind < 0.5 ? 0.5 : 0.52) + uOut * 0.9;
      float cut = smoothstep(e - 0.18, e + 0.08, n + core * 0.45);
      vec3 c = mix(uLo, uMid, smoothstep(0.05, 0.42, f)); c = mix(c, uHot, smoothstep(0.42, 0.78, f)); c = mix(c, vec3(1.0, 0.96, 0.82), smoothstep(0.78, 1.0, f));
      float soft = smoothstep(0.0, uKind < 0.5 ? 0.22 : 0.35, abs(dot(normalize(vN), normalize(vV)))), a = (0.2 + 0.8 * smoothstep(0.05, 0.6, f)) * cut * mix(uKind < 0.5 ? 0.3 : 0.35, 1.0, soft) * (uKind < 0.5 ? 1.0 - smoothstep(0.7, 1.0, b) : uKind > 1.5 ? 1.0 - smoothstep(0.45, 1.0, b) : 1.0) * (1.0 - uOut * uOut) * uSee * (vX.y > 0.5 ? 0.95 : 0.8);
      gl_FragColor = vec4(c * a * 1.45, a * 0.8); }`;
  let base = null; const geos = {};
  const lin = (c) => new THREE.Color(c), dyed = (c) => (typeof Dye !== 'undefined' && Dye.now ? Dye.of(c, Dye.now) : c);
  function mat(kind, tint) { // (tint = the colour of a skin's effects, else fire)
    if (!base) { base = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uOut: { value: 0 }, uKind: { value: 0 }, uSee: { value: 1 }, uLen: { value: 6 }, uLo: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHot: { value: new THREE.Color() } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); base.forceSinglePass = true; base.userData.keep = true; }
    const m = base.clone(), U = m.uniforms; m.userData = {}; m.forceSinglePass = true; U.uKind.value = kind; U.uT.value = rand(0, 20);
    if (tint == null || tint === FIRE) { U.uLo.value.setRGB(0.4, 0.035, 0); U.uMid.value.setRGB(1, 0.26, 0.02); U.uHot.value.setRGB(1, 0.66, 0.16); } else { const c = lin(tint); U.uMid.value.copy(c); U.uLo.value.copy(c).multiplyScalar(0.35); U.uHot.value.copy(c).lerp(new THREE.Color(1, 1, 1), 0.5); }
    return m;
  }
  const FIRE = 0xff6a1a;
  // a tube: rows of [how far along 0..1, radius]; layers [radius ×, length ×]; axis z (the jet) or y (pillar, ring)
  function tube(name, rows, layers, axis, N = 24) {
    if (geos[name]) return geos[name]; const p = [], x = [], ix = [];
    layers.forEach(([r, l], n) => { const b = p.length / 3; rows.forEach(([d, R], i) => { for (let k = 0; k <= N; k++) { const a = k / N * TAU, c = Math.cos(a) * R * r, s = Math.sin(a) * R * r; axis === 'z' ? p.push(c, s, d * l) : p.push(c, d * l, s); x.push(i / (rows.length - 1), n); } }); for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < N; k++) { const q = b + i * (N + 1) + k; ix.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); } });
    const g = geos[name] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('fsX', new THREE.Float32BufferAttribute(x, 2)); g.setIndex(ix); g.computeVertexNormals(); g.userData.keep = true; return g;
  }
  const jetGeo = () => tube('jet', [[0, 0.035], [0.04, 0.05], [0.1, 0.09], [0.2, 0.17], [0.32, 0.29], [0.46, 0.45], [0.6, 0.62], [0.74, 0.79], [0.87, 0.93], [1, 1]], [[1, 1], [0.55, 0.86]], 'z');
  const pillarGeo = () => tube('pillar', [[0, 1], [0.08, 0.86], [0.2, 0.76], [0.35, 0.72], [0.5, 0.71], [0.65, 0.73], [0.82, 0.78], [1, 0.86]], [[1, 1], [0.6, 1.12]], 'y', 32);
  const ringGeo = () => tube('ring', [[0, 1], [0.25, 1.02], [0.5, 1.06], [0.75, 1.12], [1, 1.2]], [[1, 1], [0.86, 0.7]], 'y', 56);
  const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; return o; };
  return { mat, mesh, jetGeo, pillarGeo, ringGeo, dyed, FIRE };
})();
Object.assign(Effects.prototype, {
  // The flamethrower: one narrow jet out of the head of the staff that opens wide, as long as it reaches, and spreads where a wall stops it. (called every picture it burns; without a fighter: only for the warm-up)
  flame(f, dt) {
    const a = f && f.act; if (f && (f._jet && f._jet.life > 0)) return; const m = FireFX.mesh(FireFX.jetGeo(), FireFX.mat(0, f ? glowOf(f, FireFX.FIRE) : null)), U = m.material.uniforms, at = new V3(), dir = new V3(), aim = new V3(), col = f ? [glowOf(f, 0xff7a1a), glowOf(f, 0xffb040), glowOf(f, 0xff4a00)] : null; let len = 0, out = 0, acc = 0, puf = 0, t = 0; m.rotation.order = 'YXZ';
    if (f) U.uSee.value = f === G.player ? 0.85 : 1; // (you look along your own jet: whoever stands in it stays visible)
    const e = { life: 9e9, max: 9e9, m, own: false, upd: (e, p, d) => {
      if (!f) { e.life = 0; return; } t += d; U.uT.value += d; const on = f.alive && f.act && f.act.n === a.n && f.act.anim === a.anim;
      if (on) { at.copy(f.tipPos()); const y = f.isPlayer && f.aimYaw != null ? f.aimYaw : f.faceYaw ?? f.yaw, s = clamp(f.aimDir.y || 0, -0.7, 0.7), c = Math.sqrt(1 - s * s); aim.set(Math.sin(y) * c, s, Math.cos(y) * c); if (len) dir.lerp(aim, 1 - Math.exp(-d * 22)).normalize(); else dir.copy(aim);
        const full = FLAMES.reach * (f.act.far || a.far || 1) - 0.75, hit = Phys.ray3(at, dir, full, true).t; len = Math.min(lerp(len, full, 1 - Math.exp(-d * 13)), Math.max(0.5, hit)); if (hit < full - 0.1) e.wall = true; else e.wall = false; }
      else { out += d / 0.2; at.addScaledVector(dir, d * 7); U.uOut.value = Math.min(1, out); if (out >= 1) { e.life = 0; return; } }
      const w = 0.42 + len * 0.215; m.position.copy(at); m.rotation.set(-Math.asin(clamp(dir.y, -1, 1)), Math.atan2(dir.x, dir.z), 0); m.scale.set(w, w * 0.78, len); U.uLen.value = len;
      if (!on) return;
      for (acc += d * 26; acc > 1; acc--) { const v = dir.clone().multiplyScalar(rand(9, 14)); v.x += rand(-2, 2); v.y += rand(-0.8, 2.2); v.z += rand(-2, 2); this.particle(at, v, col[(Math.random() * 3) | 0], rand(0.025, 0.055), rand(0.3, 0.6), -1.5); }
      // where it ends: rolling balls of fire that go dark
      for (puf += d * (e.wall ? 20 : 12); puf > 1; puf--) { const q = this.puff(col[(Math.random() * 3) | 0], 0.6, 'blast'), v = dir.clone().multiplyScalar(e.wall ? -1 : rand(1.5, 4)), s0 = rand(0.25, 0.45); v.x += rand(-1.6, 1.6); v.y += rand(0.6, 2.2); v.z += rand(-1.6, 1.6); q.position.copy(at).addScaledVector(dir, len * rand(0.8, 0.98)); q.position.x += rand(-0.5, 0.5) * w; q.position.y += rand(-0.1, 0.4) * w; q.position.z += rand(-0.5, 0.5) * w; const gy = groundH(q.position.x, q.position.z); this.add(q, rand(0.28, 0.45), (g, u, h) => { q.position.addScaledVector(v, h); const z = s0 + u * 0.7; q.scale.setScalar(z); q.position.y = Math.max(q.position.y, gy + z * 0.8); /* (never cut by the floor) */ q.material.opacity = 0.5 * (1 - u) * U.uSee.value; }); }
    } };
    this.scene.add(m); this.list.push(e); if (f) f._jet = e; else { e.life = e.max = 0.1; m.position.copy(G.player.pos); } return m;
  },
  // The pillar: fire that shoots up out of the ground, burns for a moment and tears apart; the ground stays black (k = how much wider than 2.6 m)
  pillar(p, k) {
    k = k || 1; const y = groundH(p.x, p.z), m = FireFX.mesh(FireFX.pillarGeo(), FireFX.mat(1, FireFX.dyed(FireFX.FIRE))), U = m.material.uniforms, R = 2.75 * k; m.position.set(p.x, y - 0.1, p.z);
    this.add(m, 0.95, (e, q, dt) => { const t = q * 0.95, up = 1 - Math.pow(1 - clamp(t / 0.16, 0, 1), 3); U.uT.value += dt; U.uOut.value = q < 0.42 ? 0 : (q - 0.42) / 0.58; m.scale.set(R * (0.8 + 0.2 * up - 0.14 * q), 7.2 * up, R * (0.8 + 0.2 * up - 0.14 * q)); m.rotation.y += dt * 1.6; });
    const hot = this.puff(0xffd890, 0.9); hot.position.set(p.x, y + 0.6, p.z); this.add(hot, 0.3, (e, q) => { hot.scale.set(2.4 * k, 1.5 * k, 1); hot.material.opacity = 0.85 * (1 - q); });
    for (let i = 0; i < 26; i++) this.particle(new V3(p.x + rand(-2, 2) * k, y + 0.3, p.z + rand(-2, 2) * k), new V3(rand(-1, 1), rand(6, 14), rand(-1, 1)), pick([0xff7a1a, 0xffb040, 0xff4a00]), rand(0.04, 0.1), rand(0.5, 0.9), 6);
    this.ring(new V3(p.x, y, p.z), 2.7 * k, 0xff6a00); this.scorch(p, 2.5 * k, 4.5);
  },
  // Burnt ground: soft black, ragged, a few embers that go out. No edge and no light, so nobody takes it for danger
  scorch(p, r, dur) {
    if (!this._scorch) {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), o = g.createRadialGradient(128, 128, 8, 128, 128, 118); o.addColorStop(0, 'rgba(14,9,6,.86)'); o.addColorStop(0.5, 'rgba(18,12,8,.7)'); o.addColorStop(0.8, 'rgba(24,16,10,.3)'); o.addColorStop(1, 'rgba(24,16,10,0)'); g.fillStyle = o; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 90; i++) { const a = rand(0, TAU), d = rand(50, 112), s = rand(4, 17), b = g.createRadialGradient(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 0, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, s); g.globalCompositeOperation = i % 3 ? 'source-over' : 'destination-out'; b.addColorStop(0, 'rgba(15,10,7,.45)'); b.addColorStop(1, 'rgba(15,10,7,0)'); g.fillStyle = b; g.fillRect(0, 0, 256, 256); }
      this._scorch = new THREE.CanvasTexture(c);
    }
    const mt = this.mat(0xffffff, 0, false); mt.map = this._scorch; const m = landMesh(p, 0.01, r, mt, 0.035); m.lay(1, rand(0, TAU)); let acc = 0;
    this.add(m, dur, (e, q, dt) => { mt.opacity = 0.85 * Math.min(1, q * dur / 0.15) * (q > 0.6 ? (1 - q) / 0.4 : 1); if (q < 0.5 && (acc += dt * 7) > 1) { acc = 0; const a = rand(0, TAU), d = Math.sqrt(Math.random()) * r * 0.75, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; this.particle(new V3(x, groundH(x, z) + 0.08, z), new V3(rand(-0.2, 0.2), rand(0.5, 1.4), rand(-0.2, 0.2)), 0xff7a2a, rand(0.015, 0.035), rand(0.5, 1), -0.3); } }, true);
  },
  // The wave: a wall of fire that races round and rolls outward from the staff
  fireRing(p, r) {
    const y = groundH(p.x, p.z), m = FireFX.mesh(FireFX.ringGeo(), FireFX.mat(2, FireFX.dyed(FireFX.FIRE))), U = m.material.uniforms; m.position.set(p.x, y - 0.05, p.z); U.uSee.value = 0.95;
    this.add(m, 0.52, (e, q, dt) => { const g = 1 - Math.pow(1 - Math.min(1, q / 0.62), 2.2), s = Math.max(0.2, (r - 0.25) * g); U.uT.value += dt; U.uOut.value = q < 0.45 ? 0 : (q - 0.45) / 0.55; m.scale.set(s, 1.25 - 0.45 * q, s); });
    const hot = this.puff(0xffd890, 0.8), glow = this.puff(0xff6a1a, 0.7, 'blast'); hot.position.set(p.x, y + 0.5, p.z); glow.position.copy(hot.position); this.add(hot, 0.16, (e, q) => { hot.scale.set(0.5 + q, 0.4 + 0.5 * q, 1); hot.material.opacity = 0.8 * (1 - q); }); this.add(glow, 0.26, (e, q) => { glow.scale.set(0.7 + 1.4 * q, 0.5 + 0.6 * q, 1); glow.material.opacity = 0.6 * (1 - q); });
    for (let i = 0; i < 26; i++) { const a = rand(0, TAU), c = Math.cos(a), s = Math.sin(a), v = r * rand(1.4, 2.6); this.particle(new V3(p.x + c * 0.7, y + rand(0.1, 0.8), p.z + s * 0.7), new V3(c * v - s * 3, rand(0.6, 3), s * v + c * 3), pick([0xff7a1a, 0xffb040, 0xffe08a]), rand(0.025, 0.06), rand(0.3, 0.6), 3); }
    this.scorch(p, r * 0.8, 2.6);
  }
});
