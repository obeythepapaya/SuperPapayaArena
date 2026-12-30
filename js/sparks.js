'use strict';
// Sparks, embers and dust. Each used to be an object of its own (a fire skill sent over 500 of them to the graphics card one by one); now each of the three kinds is drawn all at once.
// They look and fly exactly as before: G.fx.particle and G.fx.spark are called the same way.
const Sparks = (() => {
  const MAX = 700, kinds = {}; let last = null;
  // o: per piece how much is still to be seen
  const seen = (m, key) => { const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { if (old) old(s); s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float iO; varying float vO;\nvoid main() { vO = iO;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vO;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= vO;'); }; m.customProgramCacheKey = () => key; m.userData.keep = true; return m; };
  function pool(fx, k) {
    const mt = k === 'glow' ? fx.mat(0xffffff, 1) : fx.mat(0xffffff, 1, false); if (k === 'line') mt.toneMapped = false; if (k === 'dust') mt.map = fx.soft('ball'); if (k === 'glow') mt.map = fx.soft('point'); if (k === 'glow') mt.color.setRGB(1, 1, 1);
    const g = (k !== 'line' ? new THREE.PlaneGeometry(2, 2) : new THREE.SphereGeometry(1, 10, 8)), o = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iO', o); g.userData.keep = true;
    const q = new THREE.InstancedMesh(g, seen(mt, 'sparks' + k), MAX); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage); q.frustumCulled = false; q.count = 0; q.visible = false; q.renderOrder = k === 'dust' ? 0 : 1; q.userData.air = true;
    return { k, q, o, list: [] };
  }
  const of = (fx) => { if (last !== fx) { last = fx; for (const k of ['glow', 'line', 'dust']) { kinds[k] = pool(fx, k); fx.scene.add(kinds[k].q); } } return kinds; };
  const C = new THREE.Color();
  function add(fx, k, x) { const P = of(fx)[k]; if (P.list.length >= MAX) P.list.shift(); C.setHex(x.color); if (k === 'glow') C.convertSRGBToLinear(); x.r = C.r; x.g = C.g; x.b = C.b; P.list.push(x); }
  const hidden = (fx) => typeof scene !== 'undefined' && fx.scene !== scene; // (warm.js plays some effects where nobody sees them)
  Effects.prototype.particle = function (pos, vel, color, size, life, grav, additive) {
    if (hidden(this)) return; const dust = additive === false; if (dust) size *= 2.2; add(this, dust ? 'dust' : 'glow', { x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, color, size: dust ? size * 0.85 : size, life, max: life, grav: grav || 0, o: dust ? 0.34 : 1 });
  };
  Effects.prototype.spark = function (pos, v, color, size, life) { if (hidden(this)) return; add(this, 'line', { x: pos.x, y: pos.y, z: pos.z, vx: v.x, vy: v.y, vz: v.z, color, size, life, max: life }); };
  function step(dt) {
    const drag = Math.exp(-2.5 * dt), e = typeof camera !== 'undefined' && camera ? camera.matrixWorld.elements : null;
    for (const k in kinds) { const P = kinds[k], L = P.list, M = P.q.instanceMatrix.array, K = P.q.instanceColor.array, O = P.o.array; let n = 0;
      for (let i = 0; i < L.length; i++) { const x = L[i]; x.life -= dt; if (x.life <= 0) continue; L[n] = x; const p = 1 - x.life / x.max, j = n * 16;
        if (k === 'line') { x.vy -= 14 * dt; x.vx *= drag; x.vy *= drag; x.vz *= drag; } else x.vy -= x.grav * dt;
        x.x += x.vx * dt; x.y += x.vy * dt; x.z += x.vz * dt; let o;
        if (k === 'line') { // stretched along its own path
          const sp = Math.hypot(x.vx, x.vy, x.vz), i1 = 1 / Math.max(sp, 1e-3), zx = x.vx * i1, zy = x.vy * i1, zz = x.vz * i1, nr = e ? clamp((Math.hypot(x.x - e[12], x.y - e[13], x.z - e[14]) - 0.6) / 2.4, 0.05, 1) : 1, s = x.size * 0.6 * (1 - p) * nr, l = s + sp * 0.026 * nr; let ax, ay, az; if (Math.abs(zy) < 0.95) { ax = zz; ay = 0; az = -zx; } else { ax = 0; ay = -zz; az = zy; } const h = 1 / (Math.hypot(ax, ay, az) || 1); ax *= h; ay *= h; az *= h;
          M[j] = ax * s; M[j + 1] = ay * s; M[j + 2] = az * s; M[j + 4] = (zy * az - zz * ay) * s; M[j + 5] = (zz * ax - zx * az) * s; M[j + 6] = (zx * ay - zy * ax) * s; M[j + 8] = zx * l; M[j + 9] = zy * l; M[j + 10] = zz * l; o = Math.min(1, (1 - p) * 2);
        } else if (k === 'dust') { const s = x.size * (1 + p * 0.6), near = e ? clamp((Math.hypot(x.x - e[12], x.y - e[13], x.z - e[14]) - 1.2) / 2.2, 0, 1) : 1; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) M[j + c * 4 + r] = (e ? e[c * 4 + r] : c === r ? 1 : 0) * s; o = x.o * (1 - p) * near; }
        else { const far = e ? Math.hypot(x.x - e[12], x.y - e[13], x.z - e[14]) : 5, s = Math.min(x.size, 0.075) * 1.5 * (1 - p * 0.5) * Math.min(1, far / 3.2); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) M[j + c * 4 + r] = (e ? e[c * 4 + r] : c === r ? 1 : 0) * s; o = 1 - p; } // (points of light with a hot middle that never grow big in front of the camera; they were plain round balls: user, 2026-12-29)
        M[j + 3] = M[j + 7] = M[j + 11] = 0; M[j + 12] = x.x; M[j + 13] = x.y; M[j + 14] = x.z; M[j + 15] = 1; K[n * 3] = x.r; K[n * 3 + 1] = x.g; K[n * 3 + 2] = x.b; O[n] = o; n++; }
      L.length = n; P.q.count = n; P.q.visible = n > 0; if (!n) continue; for (const [a, z] of [[P.q.instanceMatrix, 16], [P.q.instanceColor, 3], [P.o, 1]]) { a.updateRange.offset = 0; a.updateRange.count = n * z; a.needsUpdate = true; } }
  }
  const up = Effects.prototype.update, cl = Effects.prototype.clear;
  Effects.prototype.update = function (dt) { up.call(this, dt); if (last === this) step(dt); };
  Effects.prototype.clear = function () { cl.call(this); for (const k in kinds) { kinds[k].list.length = 0; kinds[k].q.count = 0; kinds[k].q.visible = false; } };
  // one speck of each kind, really drawn, far too small to see: the first real ones do not make the card stop (warm.js)
  const warm = () => { const p = G.player.pos; for (const k of ['glow', 'line', 'dust']) for (let i = 0; i < 3; i++) add(G.fx, k, { x: p.x, y: p.y + 1, z: p.z, vx: 0, vy: 0, vz: 0, color: 0xffffff, size: 1e-5, life: 0.3, max: 0.3, grav: 0, o: 0.01 }); };
  return { of, warm, kinds, get count() { return Object.values(kinds).reduce((a, P) => a + P.list.length, 0); } };
})();
