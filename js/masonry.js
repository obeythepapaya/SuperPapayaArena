'use strict';
// Walls and towers laid stone by stone (user, 2026-12-30: "focus on the map being the graphics update ... textures, improvements, lightings"). Every stone is a worn block of its own: other lengths, other heights, a little out of line,
// other shades, chipped edges, dark joints between them. All stones of a place are one draw.
const Masonry = (() => {
  const h = (i) => { const x = Math.sin(i * 91.7 + 17.3) * 43758.5453; return x - Math.floor(x); };
  let G = null; function block() { // a cube of size 1 with rounded, chipped edges
    if (G) return G; const E = [-0.5, -0.425, 0, 0.425, 0.5], P = [], I = [], key = new Map();
    const at = (x, y, z) => { const k = x + ',' + y + ',' + z; if (key.has(k)) return key.get(k); const v = [E[x], E[y], E[z]], n = v.filter(q => Math.abs(q) === 0.5).length, s = h(x * 25 + y * 5 + z), k2 = n >= 2 ? 0.88 + 0.05 * s - (n === 3 ? 0.05 : 0) - (s > 0.8 ? 0.07 : 0) : 1; const w = v.map((q, i) => q * (n >= 2 ? k2 : 1) + (h(x * 7 + y * 31 + z * 13 + i * 3) - 0.5) * 0.035); key.set(k, P.length / 3); P.push(...w); return P.length / 3 - 1; };
    for (const [f, m] of [[(a, b) => [4, a, b], 0], [(a, b) => [0, a, b], 1], [(a, b) => [b, 4, a], 0], [(a, b) => [b, 0, a], 1], [(a, b) => [a, b, 4], 0], [(a, b) => [a, b, 0], 1]]) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const q = [at(...f(a, b)), at(...f(a + 1, b)), at(...f(a + 1, b + 1)), at(...f(a, b + 1))]; I.push(...(m ? [q[0], q[2], q[1], q[0], q[3], q[2]] : [q[0], q[1], q[2], q[0], q[2], q[3]])); }
    G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(I); G.computeVertexNormals(); return G;
  }
  // list: [x, y, z, turn, width, height, depth, shade, lean, roll]
  function wall(L, core, x, z, hx, hz, y0, top, seed) {
    const along = hx > hz, len = (along ? hx : hz) * 2, th = (along ? hz : hx) * 2, n = Math.max(2, Math.round((top - y0) / 0.36)), hh = (top - y0) / n; let q = seed || 1; const r = () => h(q++ * 1.37 + x * 3.1 + z * 7.7);
    core.push([x, (y0 + top) / 2 - 0.05, z, 0, (along ? len : th) - 0.13, top - y0 - 0.12, (along ? th : len) - 0.13]);
    for (let j = 0; j < n; j++) { const last = j === n - 1; for (let s = -len / 2 - (j % 2 ? 0.12 + 0.12 * r() : 0); s < len / 2 - 0.05;) { let w = 0.46 + 0.52 * r(); const a = Math.max(s, -len / 2 - 0.03); let b = s + w; if (len / 2 - b < 0.3) b = len / 2 + 0.03; w = b - a; const m = (a + b) / 2, up = last ? (r() - 0.45) * 0.14 : 0, out = (r() - 0.5) * 0.05; s = b; if (last && r() < 0.13) continue; // (here and there one has fallen off the top)
      L.push([x + (along ? m : out), y0 + (j + 0.5) * hh + up / 2, z + (along ? out : m), (along ? 0 : Math.PI / 2) + (r() - 0.5) * 0.03, w - 0.014, hh - 0.014 + up, th + 0.02 + (r() - 0.5) * 0.09, 0.72 + 0.5 * r(), (r() - 0.5) * 0.025, (r() - 0.5) * 0.02]); } }
  }
  function tower(L, core, x, z, r0, r1, y0, top, seed) {
    const n = Math.round((top - y0) / 0.42), hh = (top - y0) / n; let q = seed || 1; const r = () => h(q++ * 1.61 + x * 1.3 + z * 2.9); core.push([x, (y0 + top) / 2 - 0.3, z, 0, r1 * 1.34, top - y0 - 0.6, r1 * 1.34]);
    for (let j = 0; j < n + 3; j++) { const R = lerp(r0, r1, Math.min(1, j / n)) + (j === n - 1 ? 0.12 : 0), k = 13, off = (j % 2) * 0.5 + 0.13 * r(); for (let i = 0; i < k; i++) { const a = (i + off) / k * TAU, gone = 0.5 + 0.5 * Math.sin(a + x); if (j >= n && (j - n > 2.6 * gone * gone || (i % 2 && j > n))) continue; const slit = (j % 7 === 4 && i % 5 === 1); if (slit) continue; const w = TAU * R / k; L.push([x + Math.sin(a) * (R - 0.27), y0 + (j + 0.5) * hh, z + Math.cos(a) * (R - 0.27), a, w - 0.012, hh - 0.012, 0.56 + (r() - 0.5) * 0.09, 0.7 + 0.5 * r(), (r() - 0.5) * 0.03, (r() - 0.5) * 0.02]); } }
  }
  function rubble(L, x, z, spread, count, ground, seed) { let q = seed; const r = () => h(q++ * 2.3 + x + z * 5.1); for (let i = 0; i < count; i++) { const a = r() * TAU, d = spread * (0.45 + 0.55 * r()), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, s = 0.2 + 0.24 * r(); L.push([X, ground(X, Z) + s * 0.12, Z, r() * 6, s * 1.6, s, s * 1.2, 0.65 + 0.5 * r(), (r() - 0.5) * 0.9, (r() - 0.5) * 0.9]); } }
  function lay(root, L, core, mat) {
    const m = new THREE.InstancedMesh(block(), mat, L.length), o = new THREE.Object3D(), c = new THREE.Color(); o.rotation.order = 'YXZ';
    L.forEach((b, i) => { o.position.set(b[0], b[1], b[2]); o.rotation.set(b[8] || 0, b[3], b[9] || 0); o.scale.set(b[4], b[5], b[6]); o.updateMatrix(); m.setMatrixAt(i, o.matrix); const t = h(i * 3.3); m.setColorAt(i, c.setRGB(b[7] * (0.98 + 0.08 * t), b[7], b[7] * (1.02 - 0.12 * t))); });
    m.receiveShadow = true; m.userData.solid = true; m.frustumCulled = false; root.add(m); // (their shadow: one plain block for each wall, below)
    const k = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x0d0b09, roughness: 1, envMapIntensity: 0.1 }), core.length); core.forEach((b, i) => { o.position.set(b[0], b[1], b[2]); o.rotation.set(0, b[3], 0); o.scale.set(b[4], b[5], b[6]); o.updateMatrix(); k.setMatrixAt(i, o.matrix); }); k.receiveShadow = true; k.castShadow = true; k.frustumCulled = false; k.userData.air = true; root.add(k); return m;
  }
  return { wall, tower, rubble, lay };
})();
