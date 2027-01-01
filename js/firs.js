'use strict';
// ================= real fir trees (user, 2026-12-24: the places like the new fighters) =================
// A trunk with bark and whorls of branches: every branch is a bent card with a photo-like fir branch on it (tex/branch.webp, two of them side by side).
// The light falls on the tree as on one soft body (normals point away from its middle), inside it is dark, the wind moves the tips. Snow lies on top where a tree wants it.
const Firs = (() => {
  const on = typeof Gfx !== 'undefined' && Gfx.real && typeof Surf !== 'undefined' && Surf.on; let tex = null; const geos = {}, U = { uFt: { value: 0 } };
  const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const map = () => { if (tex) return tex; tex = new THREE.TextureLoader().load('tex/branch.webp?v=1'); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4; return tex; };
  // one tree, 1 high. fine = whorls, arms on each, how many pieces a branch has along its length
  function geo(seed, far) {
    const key = seed + (far ? 'f' : ''); if (geos[key]) return geos[key]; const R = rng(seed * 7919 + 13), P = [], N = [], T = [], C = [], I = [], W = far ? 11 : 24, SEG = far ? 1 : 3, UPR = new V3(0, 1, 0);
    for (let w = 0; w < W; w++) {
      const k = Math.pow((w + 0.5 * R()) / W, 0.92), y = 0.23 + 0.735 * k, n = Math.max(3, Math.round(lerp(far ? 5 : 6, 3, k))), a0 = R() * TAU, len0 = (0.235 * Math.pow(1 - k, 0.8) + 0.035);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i + 0.35 * (R() - 0.5)) / n * TAU, L = len0 * (0.70 + 0.5 * R()), yb = y + (R() - 0.5) * 0.045 * (1 - k), wd = L * (far ? 1.15 : 0.92), out = new V3(Math.sin(a), 0, Math.cos(a)), side = new V3(Math.cos(a), 0, -Math.sin(a)), rise = lerp(-0.18, 0.75, Math.pow(k, 1.6)) + 0.12 * (R() - 0.5), sag = lerp(0.42, 0.1, k), u0 = R() < 0.5 ? 0 : 0.5, b = P.length / 3, fold = 0.16 + 0.1 * R();
        for (let s = 0; s <= SEG; s++) { const t = s / SEG, r = t * L, yy = yb + r * rise - sag * L * t * t + (0.10 * L * t * t * t);
          for (const q of far ? [-1, 1] : [-1, 0, 1]) { const x = q * wd * 0.5, p = new V3().copy(out).multiplyScalar(r).addScaledVector(side, x); p.y = yy - Math.abs(q) * wd * fold * 0.5; const nn = new V3(p.x, 0.10 + 0.12 * k, p.z).normalize().lerp(UPR, 0.35).normalize(); P.push(p.x, p.y, p.z); N.push(nn.x, nn.y, nn.z); T.push(u0 + (q + 1) * 0.25 * 0.98 + 0.005, 0.01 + t * 0.985); C.push(0.30 + 0.70 * Math.pow(clamp(Math.hypot(p.x, p.z) / (len0 * 0.95), 0, 1), 0.9), t); } }
        const m = far ? 2 : 3; for (let s = 0; s < SEG; s++) for (let q = 0; q < m - 1; q++) { const c = b + s * m + q; I.push(c, c + 1, c + m, c + m, c + 1, c + m + 1); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('fk', new THREE.Float32BufferAttribute(C, 2)); g.setIndex(I); g.computeBoundingSphere(); return (geos[key] = g);
  }
  const SWAY = `
#ifdef USE_INSTANCING
 { vec3 ip = instanceMatrix[3].xyz; float wv = sin(uFt * 1.1 + ip.x * 0.3 + ip.z * 0.2) * 0.6 + sin(uFt * 2.3 + ip.x + position.y * 6.0) * 0.4; transformed.xz += vec2(0.8, 0.5) * wv * 0.0045 * position.y * position.y * 2.0; transformed.y += sin(uFt * 2.9 + position.x * 40.0 + ip.z) * 0.0022 * fk.y; }
#endif`;
  const mats = {}; function mat(snow, dk) { // (snow on it, how bright)
    if (mats[snow]) return mats[snow]; const m = new THREE.MeshStandardMaterial({ map: map(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72, metalness: 0 }); m.userData.env = 0.8; m.userData.air = true;
    m.onBeforeCompile = (s) => { s.uniforms.uFt = U.uFt; s.uniforms.uSn = { value: snow }; s.uniforms.uDk = { value: dk };
      s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec2 fk; uniform float uFt; varying vec2 vFk; varying vec3 vFw; varying float vFi;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFk = fk; vFi = 0.5; vFw = position;\n#ifdef USE_INSTANCING\n vFi = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.73); vFw = (instanceMatrix * vec4(position, 1.0)).xyz;\n#endif' + SWAY);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uSn, uDk; varying vec2 vFk; varying vec3 vFw; varying float vFi;\nvoid main() {')
        // (far away the needles would melt away: the smaller the picture, the fuller it counts)
        .replace('#include <map_fragment>', '#include <map_fragment>\n { vec2 q = vUv * vec2(1024.0, 512.0); float lod = 0.5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))) + 1e-6); diffuseColor.a *= 1.0 + max(0.0, lod) * 0.32; diffuseColor.a *= smoothstep(0.7, 2.6, length(vViewPosition) + 0.9 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5)); float sn = uSn * smoothstep(0.62, 0.95, 0.30 * vFk.y + 0.30 * sin(vFw.x * 1.9 + vFw.y * 2.7) * sin(vFw.z * 2.1 - vFw.y * 1.3) + 0.18 * vFi + 1.6 * dot(diffuseColor.rgb, vec3(0.4, 0.8, 0.4))); diffuseColor.rgb *= mix(vec3(0.80, 0.88, 0.72), vec3(1.15, 1.08, 0.86), vFi) * vFk.x * uDk; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.77, 0.84) * (0.45 + 0.55 * vFk.x), sn); }')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.35; material.specularF90 = 0.06;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); };
    m.customProgramCacheKey = () => 'fir'; return (mats[snow] = m);
  }
  // the shadow has the needles, too, and sways along
  function depth() { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: map(), alphaTest: 0.35, side: THREE.DoubleSide }); d.onBeforeCompile = (s) => { s.uniforms.uFt = U.uFt; s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec2 fk; uniform float uFt;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>' + SWAY); }; return d; }
  // list: [x, y (ground), z, turn, height in m, width factor]; far = the light ones that nobody comes near
  function plant(root, list, bark, far, snow) {
    const kinds = far ? [1, 2] : [1, 2, 3], out = [], by = []; kinds.forEach((s, i) => { const l = list.filter((_, k) => k % kinds.length === i); if (!l.length) return;
      const q = many(root, geo(s, far), mat(snow || 0, far ? 0.5 : 0.85), l.map(([x, y, z, a, h, w]) => [x, y, z, a, h * (w || 1), h, h * (w || 1)]), !far); q.userData.air = true; if (!far) { q.customDepthMaterial = depth(); q.receiveShadow = true; } else q.receiveShadow = false; out.push(q); by[i] = q; });
    const tr = new THREE.CylinderGeometry(0.004, 0.03, 0.98, far ? 4 : 8, 1, true); tr.translate(0, 0.47, 0); const tm = many(root, tr, bark, list.map(([x, y, z, a, h]) => [x, y, z, a, h, h, h]), !far); out.parts = (k) => [[by[k % kinds.length], Math.floor(k / kinds.length)], [tm, k]]; return out; // (parts: which copies tree number k is made of: siege.js cuts them down)
  }
  return { on, plant, tick: (t) => { U.uFt.value = t % 3600; } };
})();
// ================= real boulders: the shapes are in rocks.js, the surface is the same rock the mountains are made of =================
const Rocks = (() => {
  const geos = {}, bytes = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0)), on = Firs.on && typeof ROCKS !== 'undefined';
  function geo(n) { if (geos[n]) return geos[n]; const [R, p, a, i] = ROCKS[n], P = new Int16Array(bytes(p).buffer), A = bytes(a), g = new THREE.BufferGeometry(), v = new Float32Array(P.length), c = new Float32Array(P.length); for (let k = 0; k < P.length; k++) { v[k] = P[k] / 32000 * R; const s = A[k / 3 | 0] / 255; c[k] = 0.25 + 0.75 * s; }
    g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(i).buffer), 1)); g.computeVertexNormals(); g.computeBoundingSphere(); return (geos[n] = g); }
  const mat = (o) => Paint.world(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95 }), { tex: ['rock', 2.6, 1.5, 0.7], ...o });
  // kinds: names in ROCKS, taken in turn. list as for many()
  const lay = (root, kinds, m, list, cast) => kinds.map((n, i) => { const l = list.filter((_, k) => k % kinds.length === i); return l.length ? many(root, geo(n), m, l, cast) : null; });
  return { on, geo, mat, lay, has: (n) => on && !!ROCKS[n] };
})();
