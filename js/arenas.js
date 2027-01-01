'use strict';
// The places you can fight in. Each builder fills its own group and returns
//   { R, ground(x, z), obstacles, spawns(team, i), menu, ring, sun, update(dt, t) }.
//   temple  "Temple of the Ember": a round cobblestone temple hall (1v1, 2v2, 3v3, free for all, practice)
//   crags   "Greyhorn Pass": hills, ledges and a gully in the mountains (crags.js)
//   war     "Greyhorn Valley": the mountain pass once more, but bigger: the place of the wars (user, 2026-12-24)
//   front   "The Ashen Front": the battlefield the wars had before that (not used any more)
const MAPS = {};
function useMap(scene, id) {
  let M = MAPS[id];
  if (!M) {
    const root = new THREE.Group(); scene.add(root);
    M = MAPS[id] = (id === 'war' ? (r) => buildCrags(r, true) : id === 'front' ? buildWar : id === 'crags' ? buildCrags : id === 'shrine' ? Shrine.build : buildTemple)(root); M.id = id; M.root = root;
    root.traverse(o => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && o.material.envMapIntensity === 1) o.material.envMapIntensity = o.material.metalness > 0.4 ? 0.9 : 0.25; });
    // the realistic look: the light between things comes from the place itself (it is what the armor mirrors, too), the lamps that stood in for it go down
    if (Gfx.real && M.film) { const L = M.film; M.update(0.016, 1); M.env = Gfx.mirrorOf(root, L.at, L.blur) || M.env; const seen = new Set(); root.traverse(o => { if (o.isHemisphereLight) o.intensity *= L.hemi; else if (o.isDirectionalLight) o.intensity *= o.castShadow ? L.sun : L.fill; const m = o.material; if (m && m.isMeshStandardMaterial && !seen.has(m)) { seen.add(m); m.envMapIntensity = L.env * (m.userData.env || 1); } }); if (L.sunC) M.sun.color.setHex(L.sunC); }
  }
  for (const k in MAPS) MAPS[k].root.visible = k === id;
  if (typeof Dressing !== 'undefined') Dressing.light(M); Phys.obstacles = M.obstacles; Phys.map = M; ARENA_R = M.R; WALL_R = M.R + 0.9; groundH = M.ground; scene.fog = M.fog; scene.environment = M.env || null; if (typeof Sfx !== 'undefined' && Sfx.setRoom && Sfx.roomId !== id) Sfx.setRoom(id);
  return M;
}

// ---------- shared building blocks ----------
const stone = (o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.93 }, o)); if (m.map) { m.bumpMap = m.map; m.bumpScale = 0.035; } if (o.color != null && !o.map) m.color.convertSRGBToLinear().multiplyScalar(1.3); m.envMapIntensity = 0.25; return m; }; // (a color as you see it in a paint program)
const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
function put(root, geo, mat, x, y, z, ry) { const m = shadowed(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); if (ry) m.rotation.y = ry; root.add(m); return m; }
// many copies of one shape in a single draw: list of [x, y, z, turnY, scaleX, scaleY, scaleZ, tiltX, tiltZ]
function many(root, geo, mat, list, cast) {
  const im = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); o.rotation.order = 'YXZ';
  list.forEach((a, i) => { o.position.set(a[0], a[1], a[2]); o.rotation.set(a[7] || 0, a[3] || 0, a[8] || 0); o.scale.set(a[4] ?? 1, a[5] ?? a[4] ?? 1, a[6] ?? a[4] ?? 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.castShadow = cast !== false; im.receiveShadow = true; im.frustumCulled = false; root.add(im); return im;
}
function envOf(sky, ground) {
  if (typeof renderer === 'undefined' || !renderer) return null;
  const es = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 12), sky); es.add(dome);
  const gd = new THREE.Mesh(new THREE.CircleGeometry(500, 24), new THREE.MeshBasicMaterial({ color: ground })); gd.rotation.x = -Math.PI / 2; gd.position.y = -6; es.add(gd);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(es, 0.03, 0.1, 1000).texture; pm.dispose(); return t;
}
function skyMat(top, mid, bot, sunDir, glow, clouds, day) { // (day: white clouds in the sun instead of heavy ones)
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, bot: { value: new THREE.Color(bot) }, sun: { value: sunDir.clone().normalize() }, glow: { value: glow }, cl: { value: clouds || 0 }, t: { value: 0 }, day: { value: day ? 1 : 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top, mid, bot, sun; uniform float glow, cl, t, day; varying vec3 vP;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*ns(p); p = p*2.03+7.1; a *= 0.5; } return s; }
      void main(){ vec3 d = normalize(vP); float h = d.y; vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h*2.0,0.0,1.0),0.6)) : mix(mid, bot, clamp(-h*5.0,0.0,1.0));
        float s = max(dot(d, sun), 0.0); c += vec3(1.0,0.7,0.4) * (pow(s, 600.0)*2.0*(1.0-cl) + pow(s, 9.0)*glow);
        if (day > 0.5 && h > 0.0) { vec2 q = d.xz / (h + 0.22) * 1.25 + t * 0.004, w = vec2(fb(q * 0.8 + 3.1), fb(q * 0.8 + 9.7)); float k = fb(q * 1.1 + w * 1.6), k2 = fb((q + sun.xz * 0.10) * 1.1 + w * 1.6), m = smoothstep(0.50, 0.74, k) * smoothstep(0.02, 0.14, h) * cl, sh = clamp(0.5 + (k - k2) * 5.0, 0.0, 1.0);
          float hi = smoothstep(0.45, 0.8, fb(q * vec2(0.5, 2.2) + w)) * 0.35 * smoothstep(0.05, 0.4, h); c = mix(c, vec3(0.93, 0.95, 0.98), hi * (1.0 - m)); c = mix(c, mix(vec3(0.62, 0.68, 0.77), vec3(1.0, 0.985, 0.95), sh) * (1.0 + 0.25 * pow(s, 6.0)), m * 0.94); }
        else if (cl > 0.0 && h > 0.01) { vec2 q = d.xz/(h+0.16)*1.1 + t*0.006; float k = fb(q + fb(q*1.7)); float m = smoothstep(0.36,0.72,k) * smoothstep(0.01,0.16,h) * cl;
          vec3 under = mix(vec3(0.16,0.17,0.2), vec3(0.95,0.5,0.26), pow(s,3.0)*0.75 + 0.1*(1.0-h)); c = mix(c, mix(under*1.25, under*0.6, smoothstep(0.5,0.85,k)), m); }
        gl_FragColor = vec4(c,1.0); }`
  });
}
function sunLight(root, color, power, pos, half) {
  const s = new THREE.DirectionalLight(color, power); s.position.copy(pos); s.castShadow = true; s.shadow.mapSize.set(2048, 2048);
  const c = s.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = pos.length() + half * 2; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.05; root.add(s, s.target); return s;
}
// All the fires of a place in one draw: glow and both tongues on one card each, all cards in one go (it was four pictures a fire, 84 in the temple). Handled like the groups of makeFlame: position, scale.y, userData.near
function flameSet(root, max, low) { // (low: they stand on the ground, so their glow ends above it)
  makeFlame(new THREE.Group(), 0, 0, 0, 1); // (paints the pictures, once)
  const g = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), way = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), list = []; at.setUsage(THREE.DynamicDrawUsage); way.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1.3, -0.936, 0, 1.3, -0.936, 0, 1.3, 1.664, 0, -1.3, 1.664, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aAt', at); g.setAttribute('aWay', way); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ uniforms: { tA: { value: flameMaps[0] }, tB: { value: flameMaps[1] }, tG: { value: flameMaps[2] }, uT: { value: 0 }, uLow: { value: low ? 1 : 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec4 aAt; attribute vec3 aWay; varying vec2 vP; varying vec2 vW; void main() { vP = position.xy; vW = aWay.yz; vec4 v = viewMatrix * vec4(aAt.xyz - vec3(0.0, 0.06 * aAt.w, 0.0), 1.0); v.xy += position.xy * aAt.w * vec2(1.0, aWay.x); gl_Position = projectionMatrix * v; }',
    fragmentShader: `const float Ruin = ${Ruins.on ? '1.0' : '0.0'}; uniform sampler2D tA, tB, tG; uniform float uT, uLow; varying vec2 vP, vW; vec4 card(sampler2D t, vec2 p, float w, float h) { vec2 q = vec2(p.x / w + 0.5, p.y / h + 0.03); vec2 e = step(vec2(0.0), q) * step(q, vec2(1.0)); return texture2D(t, clamp(q, 0.0, 1.0)) * e.x * e.y; }
      void main() { float t = uT + vW.x, k = 0.5 + 0.5 * sin(t * 9.0); vec4 g = texture2D(tG, vec2(vP.x / 2.6 + 0.5, vP.y / 2.6 + 0.36)), a = card(tA, vP, 0.95 * (1.0 + 0.12 * sin(t * 13.0)), 1.5), b = card(tB, vP, -0.9 * (1.0 + 0.12 * sin(t * 11.0 + 2.0)), 1.35); a.a *= 0.55 + 0.45 * k; b.a *= 1.0 - 0.5 * k;
        vec3 c = (Ruin > 0.5 ? mix(g.rgb, vec3(g.r, g.r * 0.46, g.r * 0.16), 0.75) * 0.52 : g.rgb * 0.8) * g.a * mix(1.0, smoothstep(0.02, 0.55, vP.y), uLow); float al = 0.0; c = c * (1.0 - a.a) + a.rgb * a.a; al = a.a; c = c * (1.0 - b.a) + b.rgb * b.a; al = al * (1.0 - b.a) + b.a; gl_FragColor = vec4(c, al) * vW.y;\n#include <encodings_fragment>\n }` }); m.userData.raw = true; // (its pictures are light already, gfx.js leaves it alone)
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.air = true; root.add(mesh);
  return { list, add(x, y, z, s) { const o = { position: new V3(x, y, z), scale: { y: 1 }, rotation: { y: 0 }, userData: { s: 1, near: 1 }, size: s, off: Math.random() * 9 }; list.push(o); g.instanceCount = list.length; return o; },
    tick(t) { m.uniforms.uT.value = t % 1000; list.forEach((o, i) => { at.setXYZW(i, o.position.x, o.position.y, o.position.z, o.size); way.setXYZ(i, o.scale.y, o.off, o.userData.near); }); at.needsUpdate = way.needsUpdate = true; } };
}
function flicker(M, dt, t) {
  const A = typeof Alive !== 'undefined'; for (const tc of M.torches) tc.light.intensity = tc.base * (A && tc.of ? Alive.fire(tc.of, t) : 1) * (0.85 + Math.sin(t * 13 + tc.base * 7 + tc.light.position.x) * 0.08 + Math.random() * 0.1);
  for (const f of M.flames) { const q = clamp((Math.hypot(camera.position.x - f.position.x, camera.position.y - f.position.y - 0.5, camera.position.z - f.position.z) - 1.2) / 3.3, 0, 1); f.userData.near = q * q * (3 - 2 * q); /* (a fire right at the camera would paint the whole picture orange) */ f.scale.y = f.userData.s * (A ? Alive.fire(f, t) : 1) * (0.85 + Math.sin(t * 17 + f.position.x) * 0.12 + Math.random() * 0.08); f.rotation.y += dt * 2; } if (M.fset) M.fset.tick(t);
}
function fireAt(M, root, x, y, z, s, power, reach) { M.flames.push(M.fset ? M.fset.add(x, y, z, s) : makeFlame(root, x, y, z, s)); if (power) { const l = new THREE.PointLight(0xff8a3a, power, reach, 2); l.position.set(x, y + 0.7, z); root.add(l); M.torches.push({ light: l, base: power, of: M.flames[M.flames.length - 1] }); } }

// ---------- textures ----------
// The floor of the temple. Every slab is one even color with a thin worn edge; three layers, each drawn over the one before: slabs, inlay, gold lines.
function templeFloor(root, M) {
  const real = Gfx.real && Surf.on, K = (h) => new THREE.Color(h).convertSRGBToLinear(), [SAND, SAND2, PALE, CLAY, DUSK, GOLD] = (real ? [0x7c7266, 0x71685e, 0x8e8476, 0x5a2a22, 0x35343a, 0x8a6a34] : [0x80644d, 0x745944, 0x91765a, 0x743826, 0x453a50, 0xa06a1c]).map(K), layers = [0, 1, 2].map(() => ({ p: [], c: [], i: [] })), c = new THREE.Color();
  // a face between two edges, each a list of [x, z]; the height follows the ground
  const strip = (L, A, B, col, k) => { const l = layers[L], b = l.p.length / 3; c.copy(col).multiplyScalar(k || 1); for (const q of [A, B]) for (const [x, z] of q) { l.p.push(x, M.ground(x, z) + 0.014 + L * 0.004, z); l.c.push(c.r, c.g, c.b); } for (let i = 0; i < A.length - 1; i++) l.i.push(b + i, b + A.length + i, b + i + 1, b + i + 1, b + A.length + i, b + A.length + i + 1); };
  const arc = (r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [Math.sin(a) * r, Math.cos(a) * r]; });
  const ring = (L, r0, r1, a0, a1, col, k) => { const n = Math.max(1, Math.ceil((a1 - a0) * 19)); strip(L, arc(r0, a0, a1, n), arc(r1, a0, a1, n), col, k); };
  const piece = (r0, r1, a0, a1, col, k) => { const g = 0.035, e = 0.075, in0 = g / r0, in1 = (g + e) / r0; ring(0, r0 + g, r1 - g, a0 + in0, a1 - in0, col, k * 1.22); ring(1, r0 + g + e, r1 - g - e, a0 + in1, a1 - in1, col, k); }; // (a bright edge, the face inside it)
  const field = (radii, n, cols) => radii.slice(0, -1).forEach((r0, j) => { for (let i = 0; i < n; i++) piece(r0, radii[j + 1], (i + (j % 2) / 2) / n * TAU, (i + 1 + (j % 2) / 2) / n * TAU, cols[j % cols.length], rand(0.97, 1.03)); });
  field([1.0, 3.1], 8, [real ? SAND : PALE]); field([3.6, 5, 8.5], 16, real ? [SAND2, SAND] : [SAND, PALE]); field([8.6, 12.2], 24, [SAND]); field([13.8, 19, 24.4], 24, [SAND, SAND2]); field([26.2, 31.5, 37.9], 36, [SAND, SAND2]);
  const tri = (L, P, col, k) => strip(L, [P[0], P[1]], [P[2], P[2]], col, k), at = (r, a) => [Math.sin(a) * r, Math.cos(a) * r];
  // two bands of pointed stones between gold lines
  for (const [r0, r1, n] of [[12.2, 13.8, 36], [24.4, 26.2, 72]]) { ring(0, r0, r1, 0, TAU, DUSK); const m = (r0 + r1) / 2, h = (r1 - r0) / 2 - 0.22, w = Math.PI / n * 0.78; for (let i = 0; i < n; i++) { const a = i / n * TAU; strip(1, [at(m, a - w), at(m + h, a)], [at(m - h, a), at(m, a + w)], i % 3 ? PALE : CLAY); } for (const r of [r0, r1]) ring(2, r - 0.07, r + 0.07, 0, TAU, GOLD); }
  // the star: twelve long rays, each with a light and a dark half, every second one shorter
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, R = i % 2 ? 20.6 : 23.9, w = i % 2 ? 0.085 : 0.115, r0 = 13.9, m = lerp(r0, R, 0.22), T = at(R, a), B = at(r0, a), l = at(m, a - w), q = at(m, a + w), col = i % 2 ? DUSK : CLAY, line = (A, C) => { const dx = C[0] - A[0], dz = C[1] - A[1], s = 0.05 / Math.hypot(dx, dz), x = -dz * s, z = dx * s; strip(2, [[A[0] + x, A[1] + z], [C[0] + x, C[1] + z]], [[A[0] - x, A[1] - z], [C[0] - x, C[1] - z]], GOLD); };
    strip(1, [B, T], [l, l], col, 1.14); strip(1, [q, q], [B, T], col, 0.86); for (const [A, C] of [[B, l], [l, T], [T, q], [q, B]]) line(A, C); }
  // the way to each gate: broad slabs between two gold lines, a diamond in every second one
  for (const s of [1, -1]) { const box = (L, x0, x1, z0, z1, col, k) => strip(L, [[x0, s * z0], [x1, s * z0]], [[x0, s * z1], [x1, s * z1]], col, k); box(1, -2.3, 2.3, 8.55, 37.9, DUSK, 0.62);
    for (let i = 0; i < 9; i++) { const z0 = 8.6 + i * 3.25, z1 = Math.min(37.9, z0 + 3.2), m = (z0 + z1) / 2; box(2, -2.14, 2.14, z0 + 0.04, z1 - 0.02, PALE, 1.16); box(2, -2.06, 2.06, z0 + 0.12, z1 - 0.1, PALE, rand(0.97, 1.02)); if (i % 2) { const d = (k, col, f) => strip(2, [[-k, s * m], [0, s * (m + k)]], [[0, s * (m - k)], [k, s * m]], col, f); d(0.86, GOLD, 1); d(0.76, CLAY, 1); d(0.36, PALE, 1.1); } }
    for (const q of [1, -1]) box(2, q * 2.24 - 0.07, q * 2.24 + 0.07, 8.55, 37.9, GOLD); }
  // one mesh, painted in order like a picture: it is tested against the things standing on it, never against itself, so nothing flickers
  const p = [], c3 = [], I = []; for (const l of layers) { const b = p.length / 3; for (const v of l.p) p.push(v); for (const v of l.c) c3.push(v); for (let k = 0; k < l.i.length; k += 3) { const [q, r, s] = [0, 1, 2].map(j => l.i[k + j] * 3), up = (l.p[r + 2] - l.p[q + 2]) * (l.p[s] - l.p[q]) - (l.p[r] - l.p[q]) * (l.p[s + 2] - l.p[q + 2]) >= 0; I.push(l.i[k] + b, l.i[k + (up ? 1 : 2)] + b, l.i[k + (up ? 2 : 1)] + b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c3, 3)); g.setIndex(I); g.computeVertexNormals();
  const q = new THREE.Mesh(g, Paint.world(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: Gfx.real ? 0.5 : 0.85, envMapIntensity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { stroke: 0.12, size: 0.12, gr: [0.17, 0.2, 0.32, 0.7], tex: ['marble', 5.2, 0.3, 0.3], tint: [1.38, 1.5, 1.68], rough: 0.52 })); q.receiveShadow = true; q.renderOrder = 1; q.userData.air = true; root.add(q);
}
// The floor in the realistic look: one even skin over the ground; slabs, joints, brass, cracks and worn edges come from two pictures (paint.js SURFF)
function stoneFloor(root, M) {
  const rs = [0, 1.5, 3, 4.2, 4.7, 4.85, 5, 5.15, 5.3, 5.8, 6.75, 7.7, 8.2, 8.35, 8.5, 8.65, 8.8, 9.6, 12, 16, 22, 30, 39.3], n = 96, p = [], ix = [], hat = (r) => { let s = 0; for (let k = -4; k <= 4; k++) s += M.ground(Math.max(0, r + k * 0.07), 0); return s / 9; }; // (the two bends of the dais rubbed round)
  for (const r of rs) for (let j = 0; j <= n; j++) { const a = j / n * TAU; p.push(Math.sin(a) * r, hat(r) + 0.014, Math.cos(a) * r); }
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; if (i) ix.push(a, b, a + 1); ix.push(b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const N = []; for (const r of rs) { const s = (hat(r + 0.05) - hat(Math.max(0, r - 0.05))) / 0.1, l = Math.hypot(1, s); for (let j = 0; j <= n; j++) { const a = j / n * TAU; N.push(-Math.sin(a) * s / l, 1 / l, -Math.cos(a) * s / l); } } g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  const q = new THREE.Mesh(g, Paint.world(new THREE.MeshStandardMaterial({ roughness: 0.5 }), { floor: true, tex: ['floor', 2.2, 0.62, 0.42], tint: [1.12, 1.10, 1.07], rough: 0.80 })); q.receiveShadow = true; root.add(q); return q;
}
// big dressed blocks for the temple walls
function ashlarTex(rx, ry, base) { return blocksTex(1024, 6, 4, base, rx, ry, { odd: 0.7, round: 12, edge: 5, joint: 4, strokes: 8 }); }
function glassTex(cols) { // a tall window: leaded diamonds around a flame
  if (Gfx.real && Surf.on) return Surf.pic(cols[0] === '#c8642a' ? 'glassA' : 'glassB', cols[0]);
  return makeTex(256, (g, s) => {
    g.fillStyle = '#0d0b0a'; g.fillRect(0, 0, s, s);
    for (let y = -1; y < 13; y++) for (let x = -1; x < 7; x++) { const w = s / 6, h = s / 12, cx = (x + (y % 2 ? 0.5 : 0) + 0.5) * w, cy = (y + 0.5) * h; g.fillStyle = pick(cols); g.globalAlpha = rand(0.6, 1); g.beginPath(); g.moveTo(cx, cy - h * 0.92); g.lineTo(cx + w * 0.46, cy); g.lineTo(cx, cy + h * 0.92); g.lineTo(cx - w * 0.46, cy); g.fill(); }
    g.globalAlpha = 1;
    for (const [k, c] of [[1, '#0d0b0a'], [0.88, '#ff9a3c'], [0.55, '#ffe9a8']]) { g.fillStyle = c; g.beginPath(); g.moveTo(128, 128 - 74 * k); g.bezierCurveTo(128 + 66 * k, 128 - 6 * k, 128 + 48 * k, 128 + 60 * k, 128, 128 + 60 * k); g.bezierCurveTo(128 - 48 * k, 128 + 60 * k, 128 - 66 * k, 128 - 6 * k, 128, 128 - 74 * k); g.fill(); }
  }, 1);
}
function clothTex(col) { // a hanging banner: gold border, a flame in a ring
  if (Gfx.real && Surf.on) return Surf.pic(col === '#2456b0' ? 'flagB' : 'flagR', col);
  return makeTex(256, (g, s) => {
    g.fillStyle = col; g.fillRect(0, 0, s, s); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${rand(0, 0.12)})`; g.fillRect(rand(0, s), 0, rand(1, 6), s); }
    g.strokeStyle = '#d9b25c'; g.lineWidth = 9; g.strokeRect(12, 6, s - 24, s - 12); g.lineWidth = 7; g.beginPath(); g.ellipse(128, 110, 58, 26, 0, 0, TAU); g.stroke();
    g.fillStyle = '#e8c66a'; g.beginPath(); g.moveTo(128, 90); g.bezierCurveTo(160, 108, 152, 128, 128, 128); g.bezierCurveTo(104, 128, 96, 108, 128, 90); g.fill();
  }, 1);
}
// broad strokes in grey, laid over the colors of the ground
function strokeTex() { return makeTex(512, (g, s) => { g.fillStyle = '#d2d2d2'; g.fillRect(0, 0, s, s); g.lineCap = 'round'; for (let i = 0; i < 900; i++) { const v = Math.random() < 0.55 ? 255 : 120, x = Math.random() * s, y = Math.random() * s, a = rand(-0.7, 0.7), l = rand(10, 46); g.strokeStyle = `rgba(${v},${v},${v + (v < 200 ? 26 : 0)},${rand(0.06, 0.26)})`; g.lineWidth = rand(4, 15); for (const ox of [0, -s, s]) for (const oy of [0, -s, s]) { if (x + ox < -60 || x + ox > s + 60 || y + oy < -60 || y + oy > s + 60) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5, y + oy + Math.sin(a) * l * 0.5 - 5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } } }, 1); }
// a few plain boxes in one: [width, height, depth, x, middle y, z]. What a shot meets where the drawn wall is made of single stones
function boxesGeo(l) { const P = [], I = []; for (const [w, h, d, x, y, z] of l) { const p = new THREE.BoxGeometry(w, h, d).translate(x || 0, y, z || 0), b = P.length / 3; P.push(...p.attributes.position.array); for (const i of p.index.array) I.push(i + b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; }
// slabs along the top of a wall; their upper side is the height you stand on
function copeOn(list, x, z, hx, hz, top) { const along = hx > hz, L = (along ? hx : hz) * 2 + 0.16, n = Math.max(1, Math.round(L / 1.35)), w = L / n, d = (along ? hz : hx) * 2 + 0.2; for (let i = 0; i < n; i++) { const q = -L / 2 + (i + 0.5) * w; list.push([x + (along ? q : 0), top - 0.1, z + (along ? 0 : q), along ? 0 : Math.PI / 2, w - 0.025, 0.2, d + rand(-0.04, 0.04)]); } }
// a hanging cloth with folds
function clothGeo(w, h) { const g = new THREE.PlaneGeometry(w, h, 14, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w, v = 0.5 - p.getY(i) / h; p.setZ(i, (Math.sin(u * 17 + v * 1.3) * 0.075 + Math.sin(u * 7 - v * 3) * 0.05) * (0.25 + v)); p.setX(i, p.getX(i) * (1 - 0.05 * v)); } g.computeVertexNormals(); return g; }
// five blades of grass
function bladeGeo(h0, dh, wide) { const g = new THREE.BufferGeometry(), v = [], n = []; for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, x = Math.cos(a), z = Math.sin(a), h = h0 + (k % 3) * dh, w = wide || 0.03; v.push(x * 0.05 - z * w, 0, z * 0.05 + x * w, x * 0.05 + z * w, 0, z * 0.05 - x * w, x * 0.2, h, z * 0.2); for (let j = 0; j < 3; j++) n.push(0, 1, 0); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; }
// a tuft of thin blades that bend over, each its own way
function tuftGeo() { const v = [], n = [], ix = []; let q = 5; const R = () => ((q = (q * 16807) % 2147483647) / 2147483647); for (let k = 0; k < 16; k++) { const a = R() * TAU, b = a + (R() - 0.5), h = 0.09 + R() * 0.17, o = 0.04 + R() * 0.12, w = 0.0035 + R() * 0.003, x0 = Math.cos(a) * R() * 0.06, z0 = Math.sin(a) * R() * 0.06, c = v.length / 3; for (let i = 0; i < 4; i++) { const u = i / 3, x = x0 + Math.cos(b) * o * u * u, z = z0 + Math.sin(b) * o * u * u, y = h * (u - 0.22 * u * u * u), s = w * (1 - u * u * 0.96); v.push(x - Math.sin(b) * s, y, z + Math.cos(b) * s, x + Math.sin(b) * s, y, z - Math.cos(b) * s); n.push(0, 1, 0, 0, 1, 0); if (i) { const e = c + i * 2; ix.push(e - 2, e - 1, e, e - 1, e + 1, e); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g; }
const lathe = (pts, n) => { // (stone courses follow the real height, not the number of points in the outline)
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n || 16), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, p.getY(i) / 13); return g;
};

// ================= Temple of the Ember =================
function buildTemple(root) {
  const R = 37, H = 13, obstacles = [], M = { R, obstacles, torches: [], flames: [], ring: 8.5, menu: [25, 8.5, 2.5], shade: [0, 0] }; M.fset = flameSet(root, 64);
  M.film = { at: [9, 3.2, 9], env: 0.58, hemi: 0.78, sun: 1.75, sunC: 0xc4d8ff, fill: 1.5, rays: 0.0068, rayC: [0.60, 0.76, 1.0], ex: 1.30, sat: 1.02, con: 0.4, haze: 0.0065, fall: 0.05, hc: 0x1e2c44, sc: 0x000000, vig: 0.62, glow: 0.85, from: 1.1, ao: 1, mirror: 1, floor: 0.02, sky: 0.62 }; // (gfx.js)
  M.ground = (x, z) => { const r = Math.sqrt(x * x + z * z); return r < 5 ? 1 : r < 8.5 ? (8.5 - r) / 3.5 : 0; };
  const sunDir = new V3(9, 60, -13), sky = skyMat(0x16264a, 0x5a7cb0, 0x2a2c38, sunDir, 0.25, 0);
  M.env = envOf(skyMat(0xffe3b8, 0x9a7a58, 0x4a3c30, sunDir, 0.5, 0), 0x51463a); M.fog = new THREE.Fog(0x1c2840, 50, 190);
  root.add(new THREE.Mesh(new THREE.SphereGeometry(600, 24, 12), sky)); root.children[0].renderOrder = -1;
  root.add(new THREE.HemisphereLight(0x9db8ea, 0x3c3a50, 0.5)); M.sun = sunLight(root, 0xffdca6, 1.0, sunDir, 42);
  const fill = new THREE.DirectionalLight(0x86a4ff, 0.3); fill.position.set(-30, 24, 40); root.add(fill);

  const real = Gfx.real && Surf.on, blockWall = real ? stone({}) : stone({ map: ashlarTex(34, 4, [166, 112, 66]) }), look = [real ? { team: 0x1c3566, team2: 0xa4917a, stone: 0xa3978a, trimst: 0xb3a797, rock: 0x7d7a74, clay: 0x8a4a30, bronze: 0x9a6a34, bronze2: 0x5e4028, leaf: 0x3a5a28, wood: 0x4e3826, gold: 0xc89038 } : {}, { moss: real ? 0.7 : 0.8, hol: 0.55, depth: 0.75, tex: { stone: 'stone', trimst: ['stone', 2.7], rock: 'rock', wood: 'wood', clay: ['stone', 1.1], team: ['stone', 1.6], team2: ['stone', 2.9] } }], P = Paint.place(...look), bronze = new THREE.MeshStandardMaterial({ color: 0x8a6230, roughness: 0.42, metalness: 0.8 }); Paint.world(blockWall, { moss: 0.8, tex: ['wall', 4.2, 1.2, 0.6], round: TAU * 38.7, ...(real ? { tint: [0.10, 0.095, 0.09] } : {}) });

  // ---- floor: big smooth slabs in rings around the fire, a star inlaid in the middle field, a way to each gate ----
  const flat = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; root.add(m); return m; };
  const slab = Paint.world(stone({ color: 0x3c2e2e }), { stroke: 0.2, tex: ['stone', 2.4, 0.8], tint: [0.32, 0.3, 0.3], rough: 0.7 }); if (!real) { flat(new THREE.CircleGeometry(39.5, 72), slab, 0); templeFloor(root, M); } else stoneFloor(root, M);

  // ---- the dais with its great fire ----
  const dg = new THREE.CylinderGeometry(5, 8.5, 1, 56, 1); { const p = dg.attributes.position, u = dg.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 5, p.getZ(i) / 5); }
  if (!real) put(root, dg, slab, 0, 0.5, 0);
  const rune = flat(new THREE.RingGeometry(3.2, 3.5, 64), new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.7 }), 1.015); M.rune = rune;
  Paint.prop(root, 'bowl', P, [[0, 1, 0]]).geometry.userData.hit = lathe([[0.74, 0], [0.7, 0.08], [0.28, 0.16], [0.22, 0.45], [0.7, 0.78], [0.93, 1], [0, 1]], 12); obstacles.push({ t: 'c', x: 0, z: 0, r: 0.85, h: 2.2 }); fireAt(M, root, 0, 1.95, 0, 2.1, real ? 3.4 : 6.0, 18);

  // ---- round wall, pilasters, windows, cornices ----
  const wr = 39.35, wall = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, H, 80, 1, true), blockWall); blockWall.side = THREE.DoubleSide; wall.position.y = H / 2; wall.receiveShadow = true; root.add(wall);
  const trimT = blocksTex(512, 1, 4, [160, 114, 70], 1, 1, { odd: 0.5, round: 9, edge: 4, joint: 1.5, strokes: 5, gap: '#5a3c3a' }), ringOf = (r0, r1, y0, y1, blocks) => { const map = trimT.clone(), h = y1 - y0; map.needsUpdate = true; map.repeat.set(blocks || 38, 13 / h * 0.93); map.offset.set(0, 0.035 - y0 / h * 0.93); const mat = real ? Paint.world(stone({}), { tex: ['stone', 2.7, 0.7, 0.5], round: TAU * r0, tint: [0.62, 0.55, 0.46] }) : Paint.world(stone({ map })), m = new THREE.Mesh(lathe([[r0, y0], [r1, y0], [r1, y1], [r0, y1], [r0, y0]], 80), mat); mat.side = THREE.DoubleSide; m.receiveShadow = true; root.add(m); return m; };
  const N = 24, at = (i, r) => { const a = (i / N) * TAU; return [Math.sin(a) * r, Math.cos(a) * r, a]; }, pil = [], glassA = [], glassB = [], segA = [], segB = [], segG = [];
  for (let i = 0; i < N; i++) { const [x, z, a] = at(i + 0.5, 38.35); pil.push([x, 0, z, a + Math.PI]); { const [sx, sz, sa] = at(i, 38.45); (i % 12 === 0 ? segG : i % 4 === 1 || i % 4 === 2 ? segA : segB).push([sx, 0, sz, sa + Math.PI, 1]); } if (i % 12) { const [wx, wz, wa] = at(i, 39.02); (i % 2 ? glassA : glassB).push([wx, 5.7, wz, wa + Math.PI]); } }
  Paint.prop(root, 't_pilaster', P, pil, false); for (const [n, l] of [['t_wallA', segA], ['t_wallB', segB], ['t_wallG', segG]]) Paint.prop(root, n, P, l, false).geometry.userData.hit = boxesGeo([[10.1, 13, 0.6, 0, 6.5, -0.15]]);
  const arch = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h - w * 1.3); s.quadraticCurveTo(w, h - w * 0.35, 0, h); s.quadraticCurveTo(-w, h - w * 0.35, -w, h - w * 1.3); s.lineTo(-w, -h); return s; };
  const pane = new THREE.ShapeGeometry(arch(1.35, 3.1), 8); { const p = pane.attributes.position, u = pane.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / (real ? 3.36 : 2.7) + 0.5, p.getY(i) / (real ? 6.7 : 6.2) + (real ? 0.512 : 0.5)); }
  many(root, pane, new THREE.MeshBasicMaterial({ map: glassTex(['#c8642a', '#e09a3a', '#a83a2a', '#7a2a30', '#e8c070']), side: THREE.DoubleSide }), glassA, false);
  many(root, pane, new THREE.MeshBasicMaterial({ map: glassTex(['#2f6a9a', '#4a9ab0', '#2a4a8a', '#5a7ab8', '#a8d0d8']), side: THREE.DoubleSide }), glassB, false);
  // the windows glow, and lay their colors on the floor in front of them
  { const g = new THREE.PlaneGeometry(4.2, 9.5, 8, 10).rotateX(-Math.PI / 2), p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const k = 0.5 - p.getZ(i) / 9.5, w = Math.sin(clamp(k, 0, 1) * Math.PI) ** 1.6 * Math.max(0, Math.cos(p.getX(i) / 4.2 * Math.PI)) ** 1.3; c.push(w, w, w); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    for (const [list, odd] of [[glassA, 1], [glassB, 0]]) { const im = root.children.filter(o => o.isInstancedMesh && o.geometry === pane)[odd ? 0 : 1], map = im.material.map; im.material.color.setScalar(real ? 1.75 : 2.1); const at2 = list.map(q => { const l = Math.hypot(q[0], q[2]), r = 32.2; return [q[0] / l * r, 0.045, q[2] / l * r, Math.atan2(q[0], q[2])]; }); const m2 = many(root, g, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), at2, false); m2.receiveShadow = false; m2.userData.air = true; m2.renderOrder = 1; } }

  // ---- colonnade and the domed roof with an open eye ----
  const cols = [];
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, x = Math.sin(a) * 31, z = Math.cos(a) * 31; cols.push([x, 0, z, a]); obstacles.push({ t: 'c', x, z, r: 0.98, h: H }); }
  const colHit = lathe([[1.1, 0], [1.1, 0.35], [1, 0.6], [0.92, 0.86], [0.79, 10.75], [0.9, 10.9], [1.1, 12], [1.3, 12.25], [1.3, 13]], 16); if (Ruins.on) for (let n = 0; n < 3; n++) Ruins.put(root, Ruins.column(n), P, cols.filter((_, i) => i % 3 === n).map((q, i) => [q[0], q[1], q[2], q[3] + i * Math.PI / 2]), colHit); else Paint.prop(root, 't_column', P, cols).geometry.userData.hit = colHit; // (ruins.js)
  Paint.prop(root, 't_arch', P, Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [Math.sin(a) * 31, 0, Math.cos(a) * 31, a + Math.PI]; }), false).userData.air = true;
  const coffer = Gfx.real && Surf.on ? Surf.pic('coffer', '#4a4038', 32, 8) : makeTex(256, (g, s) => { // deep panels with golden roses
    paintBlock(g, 0, 0, s, s, 2, [188, 148, 102], { edge: 5 }); const well = (d, c, k) => { g.fillStyle = c; g.fillRect(d, d, s - 2 * d, s - 2 * d); g.lineWidth = k; g.strokeStyle = 'rgba(48,28,66,.8)'; g.beginPath(); g.moveTo(d, s - d); g.lineTo(d, d); g.lineTo(s - d, d); g.stroke(); g.strokeStyle = 'rgba(255,224,164,.8)'; g.beginPath(); g.moveTo(s - d, d); g.lineTo(s - d, s - d); g.lineTo(d, s - d); g.stroke(); };
    well(28, '#8a6452', 9); well(56, '#5e4058', 8); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.fillStyle = i % 2 ? '#d88a20' : '#f2ae38'; g.beginPath(); g.ellipse(128 + Math.cos(a) * 25, 128 + Math.sin(a) * 25, 19, 11, a, 0, 7); g.fill(); } g.fillStyle = '#ffd872'; g.beginPath(); g.arc(128, 128, 13, 0, 7); g.fill();
  }, 36, 9);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(39, 72, 18, 0, TAU, 0.3, Math.PI / 2 - 0.3), new THREE.MeshStandardMaterial({ map: coffer, side: THREE.BackSide, roughness: 1, emissive: Gfx.real && Surf.on ? 0x6a7ca0 : 0x4a3430, emissiveIntensity: 0.34, emissiveMap: coffer })); dome.scale.y = 0.5; dome.position.y = H; if (!real) root.add(dome); else { const PD = Paint.place({ team: 0x23478c, trimst: 0xa89c8c, gold: 0xe0a848 }, { hol: 0.55, depth: 0.75, tex: { trimst: ['stone', 2.7], team: ['stone', 1.6] } }); PD.userData.env = 1.5; PD.userData.paint.surf[1].set(0.3, 0.5); if (Ruins.on) { PD.userData.paint.pal[Paint.IDS.indexOf('team')].multiplyScalar(0.62); PD.userData.paint.pal[1].multiplyScalar(0.66); } /* (gilded stone, not solid metal: that only mirrored the dark) */ Paint.prop(root, 't_coffer', PD, Array.from({ length: 32 }, (_, i) => [0, 0, 0, i / 32 * TAU, 3]), false).userData.air = true; } // (the ceiling: 256 sunk fields, each with a golden rose)
  const eyeR = Math.sin(0.3) * 39, eyeY = H + Math.cos(0.3) * 19.5;
  { const lid = new THREE.Mesh(new THREE.RingGeometry(eyeR, 60, 64), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })); lid.rotation.x = -Math.PI / 2; lid.position.y = eyeY; lid.castShadow = true; lid.userData.air = true; root.add(lid); } // (the roof keeps the sun out: it comes in through the open eye only. user, 2026-12-28: the arena "heavily" better)
  const lip = new THREE.Mesh(new THREE.TorusGeometry(eyeR, 0.5, 8, 48), bronze); lip.rotation.x = Math.PI / 2; lip.position.y = eyeY; root.add(lip);
  // the shaft of daylight, with dust in it
  const lean = sunDir.clone().multiplyScalar(-eyeY / sunDir.y), shaftMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n; varying vec3 v; varying float y; void main(){ y = uv.y; n = normalize(normalMatrix*normal); vec4 p = modelViewMatrix*vec4(position,1.0); v = normalize(p.xyz); gl_Position = projectionMatrix*p; }', fragmentShader: 'varying vec3 n; varying vec3 v; varying float y; void main(){ float k = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(0.66,0.8,1.0, k*k*0.13*(0.25+0.75*y)); }' });
  const sg = new THREE.CylinderGeometry(eyeR, eyeR * 1.15, eyeY, 40, 1, true); { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.5 - p.getY(i) / eyeY; p.setX(i, p.getX(i) + lean.x * k); p.setZ(i, p.getZ(i) + lean.z * k); } } const shaft = new THREE.Mesh(sg, shaftMat); shaft.position.y = eyeY / 2; shaft.renderOrder = 2; root.add(shaft);
  M.shaft = shaft;
  const pool = flat(((g) => { g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count * 3 }, (_, i) => (i < 3 ? 1 : 0)), 3)); return g; })(new THREE.CircleGeometry(eyeR * 1.4, 40)), new THREE.MeshBasicMaterial({ color: 0xa8c8ff, vertexColors: true, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }), 0.03); pool.position.x = lean.x; pool.position.z = lean.z;
  const mote = new Float32Array(1100 * 3); for (let i = 0; i < 1100; i++) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * 11; mote[i * 3] = Math.cos(a) * d + lean.x * 0.6; mote[i * 3 + 1] = rand(0.5, 16); mote[i * 3 + 2] = Math.sin(a) * d + lean.z * 0.6; }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mote, 3)); const motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: makeTex(32, (g, s) => { g.clearRect(0, 0, s, s); const q = g.createRadialGradient(16, 16, 0, 16, 16, 15); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.4, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); }, 1), color: 0xcfe0ff, size: 0.05, transparent: true, opacity: 0.5, depthWrite: false })); motes.frustumCulled = false; root.add(motes);

  // ---- a great ring of bronze with fires on it, on chains over the middle ----
  { const y = 10.6, r = 7.4, dark = new THREE.MeshStandardMaterial({ color: 0x6a4a26, roughness: 0.38, metalness: 0.9 }), t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.13, 10, 72), dark), t2 = new THREE.Mesh(new THREE.TorusGeometry(r - 0.55, 0.05, 8, 72), dark), cup = [], bar = [], chain = []; for (const q of [t, t2]) { q.rotation.x = Math.PI / 2; q.position.y = y; q.castShadow = true; q.userData.air = true; root.add(q); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r; cup.push([x, y + 0.2, z, a]); bar.push([Math.sin(a) * (r - 0.3), y, Math.cos(a) * (r - 0.3), a]); M.flames.push(M.fset.add(x, y + 0.42, z, 0.62)); }
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU, dx = Math.sin(a), dz = Math.cos(a), top = eyeY - 1, R1 = eyeR + 0.1, len = Math.hypot(top - y, R1 - r); chain.push([dx * (r + R1) / 2, (y + top) / 2, dz * (r + R1) / 2, a, 1, len, 1, Math.atan2(R1 - r, top - y)]); }
    many(root, new THREE.CylinderGeometry(0.26, 0.12, 0.3, 14), dark, cup).userData.air = true; many(root, new THREE.BoxGeometry(0.06, 0.06, 0.6), dark, bar, false).userData.air = true; many(root, new THREE.CylinderGeometry(0.045, 0.045, 1, 6), dark, chain).userData.air = true; }

  // ---- the two bronze gates, with their teams' banners ----
  const flag = (Ruins.on ? ['#2456b0', '#a82a22', '#2456b0', '#a82a22'] : ['#2456b0', '#a82a22']).map((c, i) => new THREE.MeshStandardMaterial({ map: clothTex(c), side: THREE.DoubleSide, roughness: 0.85, ...(Ruins.on ? { alphaMap: Ruins.torn(i), alphaTest: 0.5, color: 0xc2b8a8 } : {}) })); flag.forEach(m => { Paint.world(m, { size: 0.8 }); if (real) Alive.cloth(m); }); const rods = []; // (torn and faded: ruins.js)
  Paint.prop(root, 'gate', P, [[0, 0, 38.52, Math.PI], [0, 0, -38.52, 0]]); Paint.prop(root, 't_gate', P, [[0, 0, 38.3, Math.PI], [0, 0, -38.3, 0]], false);
  for (const s of [1, -1]) {
    const list = []; for (const i of [1, 2, 3, 4, 5]) for (const q of [1, -1]) { const a = (s > 0 ? 0 : Math.PI) + q * (i - 0.5) / 12 * TAU * 0.999 + q * TAU / 24; if (Math.cos(a) * s > 0.12) list.push([Math.sin(a) * 31, 9.3, Math.cos(a) * 31, a]); }
    if (Ruins.on) for (const n of [0, 1]) { const m = flag[(s > 0 ? 0 : 1) + 2 * n]; many(root, clothGeo(1.9, 5), m, list.filter((_, i) => i % 2 === n)); } else many(root, clothGeo(1.9, 5), flag[s > 0 ? 0 : 1], list); rods.push(...list.map(q => [q[0], 11.8, q[2], q[3] + Math.PI]));
  }

  Paint.prop(root, 'banner', P, rods, false, true);

  // ---- four great pillars around the dais (one has fallen) ----
  const drums = [], stands4 = [], stump = [], bowls = [], rubs = []; [45, 135, 225, 315].forEach((deg, i) => {
    const a = deg * Math.PI / 180, x = Math.sin(a) * 14.6, z = Math.cos(a) * 14.6, h = i === 2 ? 3.2 : 8;
    (i === 2 ? stump : stands4).push([x, 0, z, i * Math.PI / 2, 1]); if (i === 2) rubs.push([x + 1.9, 0, z + 0.6, 1, 1], [x + 3.4, 0, z - 0.2, 4, 1.1], [x - 0.9, 0, z - 1.9, 2, 0.8]); obstacles.push({ t: 'b', x, z, hx: 1.6, hz: 1.6, h: 0.6, top: 0.6 });
    obstacles.push({ t: 'c', x, z, r: 1.32, h: h + 0.5, top: i === 2 ? h + 0.5 : undefined });
    if (i === 2) { for (let k = 0; k < 3; k++) { const d = -1.8 + 1.2 * k; drums.push([x + 3 - Math.cos(0.6) * d, 1.02 + k * 0.02, z - 1.4 + Math.sin(0.6) * d, 0.6, 0.92, 1.18, 0.92, 0, Math.PI / 2]); } for (const k of [-1, 0, 1]) obstacles.push({ t: 'c', x: x + 3 + k * 0.99, z: z - 1.4 - k * 0.68, r: 1.1, h: 2, top: 2 }); }
    else { bowls.push([x, h + 1.2, z, 0]); fireAt(M, root, x, h + 1.85, z, 1.3, i === 0 ? 0 : 6.5, 17); }
  }); const shaftHit = (h, top) => lathe([[1.6, 0], [1.6, 0.6], [1.27, 0.62], [top ? 1.07 : 1.2, h], ...(top ? [[1.4, h + 0.35], [1.5, h + 0.4], [1.5, h + 0.7], [0, h + 0.7]] : [[0, h]])], 18); const drumHit = new THREE.CylinderGeometry(1.17, 1.17, 1, 18).translate(0, 0.5, 0); if (Ruins.on) { stands4.forEach((q, i) => Ruins.put(root, Ruins.pillar(i), P, [q], shaftHit(8.5, true))); Ruins.put(root, Ruins.stump(), P, stump, shaftHit(3.68)); drums.forEach((q, i) => Ruins.put(root, Ruins.drum(i), P, [q], drumHit)); } else { Paint.prop(root, 't_pillar', P, stands4).geometry.userData.hit = shaftHit(8.5, true); Paint.prop(root, 't_stump', P, stump).geometry.userData.hit = shaftHit(3.68); Paint.prop(root, 't_drum', P, drums).geometry.userData.hit = drumHit; } Paint.prop(root, 'bowl', P, bowls);
  // ---- cover: carved screens in front of each gate, low walls at the sides ----
  const sideA = [], sideB = []; for (const s of [1, -1]) {
    obstacles.push({ t: 'b', x: 0, z: s * 18, hx: 4.9, hz: 0.7, h: 2.7, top: 2.7 });
    for (const q of [1, -1]) { const h = q > 0 ? 3 : 2.4; (q > 0 ? sideA : sideB).push([s * 21.6, 0, q * 4.5, s * Math.PI / 2]); obstacles.push({ t: 'b', x: s * 21.6, z: q * 4.5, hx: 0.65, hz: 2.7, h: h + 0.2, top: h + 0.22 }); }
  }
  const as = (q, l) => { q.geometry.userData.hit = boxesGeo(l); };
  as(Paint.prop(root, 't_screen', P, [[0, 0, 18, 0], [0, 0, -18, Math.PI]]), [[7.8, 2.4, 0.95, 0, 1.2], [8, 0.26, 1.27, 0, 2.53], ...[-4.35, 4.35].flatMap(x => [[1, 2.75, 1.3, x, 1.375], [1.2, 0.18, 1.5, x, 2.84], [0.6, 0.72, 0.6, x, 3.28]])]);
  as(Paint.prop(root, 't_sideA', P, sideA), [[5.2, 3, 1.05, 0, 1.5], [5.4, 0.26, 1.36, 0, 3.13]]); as(Paint.prop(root, 't_sideB', P, sideB), [[5.2, 2.4, 1.05, 0, 1.2], [5.4, 0.26, 1.36, 0, 2.53]]);
  // ---- tombs and urns ----
  const urns = [], tombs = [], candles = [];
  for (const [x, z] of [[9.5, 24.5], [-9.5, -24.5], [-28, 14.5], [28, -14.5], [27.2, 12.4], [-27.2, -12.4]]) { urns.push([x, 0, z, x]); obstacles.push({ t: 'c', x, z, r: 0.84, h: 1.78 }); } Paint.prop(root, 'urn', P, urns).geometry.userData.hit = lathe([[0.44, 0], [0.42, 0.12], [0.74, 0.62], [0.82, 0.95], [0.76, 1.16], [0.37, 1.56], [0.52, 1.78], [0, 1.75]], 14);
  for (const [x, z] of [[-10.2, 24.5], [10.2, -24.5], [18, 19], [-18, -19]]) { tombs.push([x, 0, z, 0]); candles.push([x - 1.15, 1.38, z + 0.2, x], [x + 1.25, 1.24, z - 0.45, z]); obstacles.push({ t: 'b', x, z, hx: 1.6, hz: 0.85, h: 1.5, top: 1.5 }); }
  // ---- two stone guardians against the side walls ----
  const guards = []; for (const s of [1, -1]) { guards.push([s * 35.6, 0, 0, -s * Math.PI / 2]); obstacles.push({ t: 'c', x: s * 35.6, z: 0, r: 2.1, h: 6.5 }); for (const q of [-1.5, -0.9, 0.8, 1.45]) candles.push([s * (33.75 + Math.abs(q) * 0.1), 0, q, q * 5]); }
  Paint.prop(root, 'statue', P, guards).geometry.userData.hit = lathe([[2.6, 0], [2.6, 0.36], [1.85, 0.7], [1.85, 1.58], [1, 1.6], [1, 5.6]], 4).rotateY(Math.PI / 4); as(Paint.prop(root, 't_tomb', P, tombs), [[2.95, 0.47, 1.5, 0, 0.235], [2.74, 0.5, 1.3, 0, 0.72], [3.15, 0.26, 1.68, 0, 1.1], [2.7, 0.16, 1.25, 0, 1.3]]); Paint.prop(root, 'candles', P, candles, false, true);
  // ---- standing braziers ----
  const stands = [];
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, x = Math.sin(a) * 28.2, z = Math.cos(a) * 28.2; stands.push([x, 0, z, 0]); obstacles.push({ t: 'c', x, z, r: 0.3, h: 2.2 }); fireAt(M, root, x, 2.05, z, 0.75, i % 4 === 1 ? 6.5 : 0, 15); } Paint.prop(root, 'brazier', P, stands).geometry.userData.hit = lathe([[0.46, 0], [0.24, 0.16], [0.08, 0.5], [0.08, 1.6], [0.36, 1.88], [0.47, 2.12], [0, 2.1]], 8);
  const rub = []; for (let i = 0; i < 12; i++) { const a = rand(0, TAU), d = rand(34, 37), x = Math.sin(a) * d, z = Math.cos(a) * d; rub.push([x, 0.05, z, rand(0, 6), rand(0.1, 0.24), undefined, undefined, rand(0, 3)]); } const rq = Paint.prop(root, 'rockB', P, rub); rq.userData.air = true; for (const s of [1, -1]) rubs.push([s * 4.9, 0, s * 17.1, s, 0.6], [s * 21, 0, s * 7.6, 1 + s, 0.6], [s * -36.2, 0, s * 9, 2 + s, 0.8]); Paint.prop(root, 't_rubble', P, rubs).userData.air = true;
  // ---- what grew here since: ivy over the walls and up the columns, grass between the stones ----
  const iv = [], up = [], gr = []; for (const s of [1, -1]) { iv.push([s * 3.1, 2.62, s * 18.68, s > 0 ? 0 : Math.PI, 1], [s * -2.2, 2.62, s * 17.32, s > 0 ? Math.PI : 0, 1.15], [s * 20.88, 3.2, s * 5.6, -s * Math.PI / 2, 1.2], [s * 22.32, 2.6, s * -4.2, s * Math.PI / 2, 1.1], [s * 22.32, 3.2, s * 3.4, s * Math.PI / 2, 1.3]); }
  for (const i of [1, 4, 6, 9]) { const c = cols[i], a = i * 1.9; up.push([c[0] + Math.sin(a) * 0.9, 0.3, c[2] + Math.cos(a) * 0.9, a, 0.9, 1.5, 0.9]); }
  for (const i of [3, 8, 14, 19]) { const [x, z, a] = at(i, 38.6); up.push([x, 0.1, z, a + Math.PI, 1.7, 1.5, 1.2]); }
  const PL = Paint.place(...look); PL.side = THREE.DoubleSide; Paint.prop(root, real ? 't_ivyA' : 'ivyA', PL, iv, real, true); Paint.prop(root, real ? 't_ivyB' : 'ivyB', PL, up, real, true);
  if (Ruins.on) { Ruins.build(root, P, PL, cols, [...stands4, ...stump]); for (const k of ['iron', 'bronze', 'bronze2']) { const f = P.userData.paint.surf[Paint.IDS.indexOf(k)]; f.set(k === 'iron' ? 0.45 : 0.6, 0.55); } } // (old metal, dull with soot: all mirror, it was black against the light)
  for (let i = 0; i < 520; i++) { const a = rand(0, TAU), r = Math.random() < 0.6 ? pick([12.3, 13.7, 24.5, 26.1]) + rand(-0.12, 0.12) : Math.random() < 0.5 ? rand(36.6, 37.7) : rand(36.4, 37.7), x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.abs(x) < 2.3) continue; gr.push([x, 0, z, a * 7, rand(0.45, 1)]); } many(root, real ? tuftGeo() : bladeGeo(0.24, 0.08, 0.018), stone({ color: real ? 0x56682c : 0x6f9a34, side: THREE.DoubleSide }), gr, false).userData.air = true;

  // the sun comes in through the eye of the roof only: what stands outside its pool has no sun to keep off anybody, so it is left out of the shadow picture
  if (real) root.traverse(o => { if (!o.isInstancedMesh || !o.castShadow) return; const e = new THREE.Matrix4(); let near = false; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, e); if (Math.hypot(e.elements[12] - lean.x, e.elements[14] - lean.z) < eyeR + 6.2) near = true; } o.castShadow = near; });
  M.P = P; if (real) { Alive.build(M, root); Dressing.build(M, root); }
  M.spawns = (team, i) => { const s = team ? -1 : 1, x = [0, -4, 4][i % 3]; return { p: new V3(x * s, 0, s * (x ? 30 : 32)), yaw: team ? 0 : Math.PI }; };
  M.update = (dt, t) => { if (real) { Alive.tick(M, dt, t); Dressing.tm.value = t % 600; } flicker(M, dt, t); rune.material.opacity = 0.45 + Math.sin(t * 2) * 0.2; motes.rotation.y = t * 0.02; motes.position.y = Math.sin(t * 0.3) * 0.4; shaft.visible = !(Gfx.real && Perf.LEVELS[Perf.level].mirror); }; // (the painted beam only where the real ones are not drawn)
  return M;
}

// Cinderhorn's hollow (beastwar.js): burnt ground with fire in the cracks, old ribs, and a ring of rocks that is open to both sides
function beastLair(M, root, at, R) {
  const N = 1024, U = N / 512, draw = (fire) => makeTex(N, (g, s) => {
    let q = 11; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647); g.clearRect(0, 0, s, s); const c = s / 2;
    if (!fire) { for (let i = 0; i < 170; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * c * 0.8, x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, r = Math.min((40 + rnd() * 50) * U, c - d), k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(38,20,16,.2)'); k.addColorStop(1, 'rgba(38,20,16,0)'); g.fillStyle = k; g.fillRect(0, 0, s, s); } }
    q = 23; for (let i = 0; i < 9; i++) { let a = i / 9 * TAU + rnd() * 0.5, x = c + Math.cos(a) * 26 * U, y = c + Math.sin(a) * 26 * U; const branch = (x, y, a, w, n) => { while (n-- > 0 && w > 0.5) { a += (rnd() - 0.5) * 1.2; const l = (9 + rnd() * 14) * U, X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; if (Math.hypot(X - c, Y - c) > c * 0.7) return; g.lineCap = 'round'; for (const [k, col] of fire ? [[3.4, 'rgba(255,70,10,.10)'], [1.9, 'rgba(255,90,20,.35)'], [0.8, 'rgba(255,190,90,.95)']] : [[2.6, 'rgba(10,5,5,.75)']]) { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); } if (rnd() < 0.3) branch(X, Y, a + (rnd() < 0.5 ? 0.9 : -0.9), w * 0.65, n * 0.6 | 0); x = X; y = Y; w *= 0.93; } }; branch(x, y, a, 3.4 * U, 16); }
  }, 1);
  const geo = new THREE.PlaneGeometry(R * 2.1, R * 2.1, 40, 40); geo.rotateX(-Math.PI / 2); { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, M.ground(at.x + p.getX(i), at.z + p.getZ(i))); } // (laid over the ground)
  const flat = (map, o, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, ...o })); m.position.set(at.x, y, at.z); m.renderOrder = 1; root.add(m); return m; };
  flat(draw(false), {}, 0.035); M.lava = flat(draw(true), { blending: THREE.AdditiveBlending, fog: false }, 0.045).material;
  const bone = Paint.world(stone({ color: 0xcbb894 })), ribs = [], rib = new THREE.TorusGeometry(1, 0.075, 5, 12, 2.1);
  for (const s of [1, -1]) { for (let i = 0; i < 5; i++) ribs.push([at.x - 5.4 + i * 0.75, M.ground(at.x - 5.4 + i * 0.75, at.z + s * 6.6) + 0.1, at.z + s * 6.6, Math.PI / 2 + 0.08 * i, 0.75 + 0.35 * Math.sin((i + 0.6) * 0.6), 0.8 + 0.4 * Math.sin((i + 0.6) * 0.6), 1, 0, s * 0.12]); for (const [x, z, k] of [[6.4, 8.6, 0.55], [-9.4, 4.2, 0.6]]) M.flames.push(makeFlame(root, at.x + x, M.ground(at.x + x, at.z + z * s), at.z + z * s, k)); }
  many(root, rib, bone, ribs);
}
// ================= The Ashen Front =================
function buildWar(root) {
  const R = 80, obstacles = [], M = { R, obstacles, torches: [], flames: [], ring: 15, menu: [50, 16, 3] }, top = 1.8;
  M.ground = (x, z) => { const r = Math.sqrt(x * x + z * z); return r < 15 ? top : r < 29 ? top * (29 - r) / 14 : 0; };
  const far = (x, z) => { const r = Math.hypot(x, z); return r < 82 ? M.ground(x, z) : (r - 82) * 0.16 + Math.sin(x * 0.07) * Math.cos(z * 0.06) * Math.min(5, (r - 82) * 0.2); };
  const sunDir = new V3(-62, 34, 26), sky = skyMat(0x3d4a5c, 0xe09a62, 0x54463a, sunDir, 0.55, 0.92), sm = new THREE.Mesh(new THREE.SphereGeometry(620, 32, 16), sky); sm.renderOrder = -1; root.add(sm);
  M.env = envOf(sky, 0x40392e); M.fog = new THREE.Fog(0x8d6b56, 75, 430);
  root.add(new THREE.HemisphereLight(0xc6cfe6, 0x6a4a5a, 0.55)); M.sun = sunLight(root, 0xffbf8a, 1.7, sunDir, 34); const fill = new THREE.DirectionalLight(0x8fa8ff, 0.3); fill.position.set(40, 20, -40); root.add(fill);

  // ---- the ground: trampled grass, mud where armies met ----
  const gg = new THREE.RingGeometry(0.01, 260, 128, 104), p = gg.attributes.position, uv = gg.attributes.uv, col = new Float32Array(p.count * 3), G1 = new THREE.Color(0.98, 0.9, 0.66), MUD = new THREE.Color(0.95, 0.44, 0.5), DRY = new THREE.Color(1.5, 0.98, 0.7), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = -p.getY(i), r = Math.hypot(x, z); const w = r > 95 ? 1 : 1; x *= w; z *= w; p.setXYZ(i, x, far(x, z), z); uv.setXY(i, x / 5, z / 5); const n = Math.sin(x * 0.21 + 1) * Math.cos(z * 0.17) + Math.sin(x * 0.07 - z * 0.09) * 0.8; c.copy(G1).lerp(DRY, clamp(n * 0.5 + 0.3, 0, 1)).lerp(MUD, clamp(1.15 - Math.abs(x + Math.sin(z * 0.1) * 6) / 25 + n * 0.22, 0, 0.95) * (r < 90 ? 1 : 0)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  // (the ring's points lie sparse near the middle; the mound is flat there, so it still fits the ground you walk on)
  gg.setAttribute('color', new THREE.BufferAttribute(col, 3)); const ix = gg.index; for (let i = 0; i < ix.count; i += 3) { const a = p, A = ix.getX(i), B = ix.getX(i + 1), C = ix.getX(i + 2), ny = (a.getZ(B) - a.getZ(A)) * (a.getX(C) - a.getX(A)) - (a.getX(B) - a.getX(A)) * (a.getZ(C) - a.getZ(A)); if (ny < 0) { ix.setX(i + 1, C); ix.setX(i + 2, B); } } gg.computeVertexNormals();
  const land = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: grassTex(1), vertexColors: true, roughness: 1, envMapIntensity: 0.2 })); Paint.world(land.material, { size: 0.12, stroke: 0.7 }); land.receiveShadow = true; root.add(land);

  const brick = stone({ map: brickTex(2, 1) }), brickT = stone({ map: brickTex(3, 2, true) }), P = Paint.place({ rock: 0x84746a, stone: 0x8a786c, trimst: 0xa89078 }, { edge: 0.3 }), rock = Paint.world(stone({ color: 0x84746a, flatShading: true })), slabs = [], wood = new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.95 }), char = stone({ color: 0x2c2622 }), steel = new THREE.MeshStandardMaterial({ color: 0x9a9ea6, roughness: 0.4, metalness: 0.75 }); [brick, brickT, wood, char].forEach(m => Paint.world(m));
  const wallAt = (x, z, hx, hz, h, mat) => { const g = M.ground(x, z); put(root, new THREE.BoxGeometry(hx * 2, h + 0.4, hz * 2), mat || brick, x, g + h / 2 - 0.21, z); copeOn(slabs, x, z, hx, hz, g + h); obstacles.push({ t: 'b', x, z, hx, hz, h: g + h, top: g + h }); };
  const rubble = []; const debris = (x, z, n, s) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), d = rand(0.2, s), qx = x + Math.cos(a) * d, qz = z + Math.sin(a) * d; rubble.push([qx, M.ground(qx, qz) + 0.05, qz, rand(0, 6), rand(0.12, 0.34), undefined, undefined, rand(0, 3)]); } };

  // ---- the broken keep on the mound, the middle everyone wants ----
  for (const x of [-9.5, 9.5]) for (const z of [-9.5, 9.5]) { const h = x * z > 0 ? 7 : 4.2; put(root, new THREE.CylinderGeometry(1.9, 2.15, h, 16), brickT, x, top + h / 2, z); if (h > 5) many(root, new THREE.BoxGeometry(0.8, 0.8, 0.6), brickT, Array.from({ length: 6 }, (_, i) => [x + Math.sin(i / 6 * TAU) * 1.6, top + h + 0.3, z + Math.cos(i / 6 * TAU) * 1.6, i / 6 * TAU])); obstacles.push({ t: 'c', x, z, r: 2.15, h: top + h }); debris(x, z, 9, 4); }
  for (const s of [1, -1]) for (const q of [1, -1]) { wallAt(q * 5.4, s * 9.5, 2.2, 0.55, q * s > 0 ? 3.2 : 1.5, brickT); wallAt(s * 9.5, q * 5.4, 0.55, 2.2, q * s > 0 ? 1.5 : 2.8, brickT); }
  put(root, lathe([[0, 0], [1.1, 0], [0.9, 0.3], [0.5, 0.5], [0.45, 1], [1, 1.4], [1.05, 1.55]], 16), rock, 0, top, 0); obstacles.push({ t: 'c', x: 0, z: 0, r: 1.05, h: top + 1.6 }); fireAt(M, root, 0, top + 1.4, 0, 1.9, 2.6, 24);

  // ---- barricades of sharpened stakes and shield walls between the lines ----
  const stakes = [], beams = [], barr = (x, z) => { const g = M.ground(x, z); beams.push([x, g + 0.75, z, 0, 1, 1, 1, 0, Math.PI / 2]); for (let i = -4; i <= 4; i++) for (const s of [1, -1]) stakes.push([x + i * 0.72, g + 0.72, z, 0, 1, 1, 1, s * 0.75]); obstacles.push({ t: 'b', x, z, hx: 3.2, hz: 0.5, h: g + 1.4 }); };
  for (const s of [1, -1]) for (const [x, z] of [[-13, 45], [13, 45], [0, 35], [-31, 38], [30, 40], [-22, 27], [22, 27]]) barr(x * s, z * s);
  many(root, new THREE.CylinderGeometry(0.02, 0.09, 2.3, 6), wood, stakes); many(root, new THREE.CylinderGeometry(0.11, 0.11, 6.4, 7), wood, beams);

  // ---- west: a burnt wood with boulders ---- (every place is mirrored, so both teams get the same)
  const trunks = [], crowns = [], bare = [], bould = [];
  const spots = [[-40, 6], [-47, 13], [-45, 19.5], [-62, 17], [-51, 22], [-41, 23], [-60, 27], [-75, 13], [-46, 32], [-56, 37], [-66, 33], [-37, 14], [-70, 20], [-50, 45]];
  spots.forEach(([x, z], i) => { for (const s of [1, -1]) { const k = 1 + (i * 37 % 10) / 16; trunks.push([x, 2.6 * k, z * s, i, k]); if (i % 3 === 1) bare.push([x, 4.2 * k, z * s, i, k]); else crowns.push([x, 7.5 * k, z * s, i, 2.7 * k, 6.6 * k, 2.7 * k]); obstacles.push({ t: 'c', x, z: z * s, r: 0.5 * k, h: 8 }); } });
  for (const [x, z, r] of [[-34, 0, 1.6], [-45, 0, 1.2], [-50, 7.5, 1.5], [-55.5, 11.8, 1.2], [-63.5, 11.8, 1.9], [-70.5, 7.8, 1.7], [-73.5, 0, 2.2], [-66, 41, 1.6], [-32, 18, 1.1], [38, 9, 1.1], [68, 28, 1.7], [-8, 57, 1.2], [9, 56, 1]]) for (const s of z ? [1, -1] : [1]) { bould.push([x, M.ground(x, z) + r * 0.55, z * s, x, r * 1.1, r * 0.95]); obstacles.push({ t: 'c', x, z: z * s, r: r * 1.06, h: r * 1.45 }); }
  const bark = Paint.world(stone({ color: 0x5a3a2a })), leaf = Paint.place({ pine: 0x4e6428, snowy: 0x6a8030 });
  M.lair = new V3(-60, 0, 0); beastLair(M, root, M.lair, 11);
  // ---- east: a ruined village with a chapel ----
  for (const s of [1, -1]) {
    wallAt(46, s * 15, 4.5, 0.45, 3.4); wallAt(41.9, s * 19.2, 0.45, 3.8, 2.6); wallAt(50.1, s * 17.4, 0.45, 2, 3); wallAt(47.8, s * 23, 2.7, 0.45, 1.5); debris(46, s * 19, 16, 4);
    wallAt(62, s * 31, 3.8, 0.45, 2.8); wallAt(58.6, s * 34.4, 0.45, 3, 3.6); wallAt(65.4, s * 33, 0.45, 1.6, 1.4); debris(62, s * 34, 12, 4); for (const [x, z, t] of [[46, 18.5, 0.45], [61.5, 34, -0.5]]) { const b = put(root, new THREE.BoxGeometry(0.3, 0.3, 7), char, x, 1.5, z * s, t * s); b.rotation.x = 0.35; }
    wallAt(62, s * 6.2, 6, 0.5, s > 0 ? 5.4 : 3); fireAt(M, root, 47.5, 0.05, s * 18.8, 1.5, s > 0 ? 2 : 0, 20);
  }
  wallAt(68, 0, 0.5, 6.2, 7.5); { const t = put(root, new THREE.CylinderGeometry(1.6, 1.8, 11, 14), brickT, 56.5, 5.5, 8.6); t.castShadow = true; obstacles.push({ t: 'c', x: 56.5, z: 8.6, r: 1.8, h: 11 }); obstacles.push({ t: 'c', x: 56.5, z: -8.6, r: 1.8, h: 2.4, top: 2.4 }); put(root, new THREE.CylinderGeometry(1.7, 1.8, 2.4, 14), brickT, 56.5, 1.2, -8.6); }
  // ---- carts ----
  const wheel = new THREE.TorusGeometry(0.62, 0.09, 6, 18), wheels = [];
  for (const s of [1, -1]) for (const [x, z] of [[33, 27], [-20, 52]]) { const X = x * s, Z = z * s, b = put(root, new THREE.BoxGeometry(2, 0.18, 3.4), wood, X, 0.85, Z); b.rotation.x = 0.16; for (const q of [1, -1]) { put(root, new THREE.BoxGeometry(0.1, 0.6, 3.3), wood, X + q, 1.2, Z).rotation.x = 0.16; wheels.push([X + q * 1.18, 0.62, Z - 0.5, Math.PI / 2]); } obstacles.push({ t: 'b', x: X, z: Z, hx: 1.3, hz: 1.7, h: 1.5, top: 1.1 }); } many(root, wheel, wood, wheels);

  // ---- the two camps ----
  const pal = [], swords = [], hafts = [], poles = [], flags = [[], []];
  for (const s of [1, -1]) {
    const tm = s > 0 ? 0 : 1, canvas = Paint.place({ team: tm ? 0xb8382c : 0x2f62b8, white: 0xe8d4b0 }), tents = [];
    for (const [x, z] of [[25, 67], [-25, 67], [33, 60], [-33, 60], [18, 74.5], [-18, 74.5]]) { tents.push([x, 0, z * s, Math.atan2(-x, -z * s)]); obstacles.push({ t: 'c', x, z: z * s, r: 2.45, h: 3.4 }); } Paint.prop(root, 'tent', canvas, tents);
    for (const x of [-15, 15]) { // siege engines
      const z = 57 * s, g = new THREE.Group(), A = (w, h, d, X, Y, Z, rx) => { const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood)); m.position.set(X, Y, Z); if (rx) m.rotation.x = rx; g.add(m); }; for (const q of [1, -1]) { A(0.28, 0.3, 4, q * 0.9, 0.5, 0); A(0.24, 2.6, 0.24, q * 0.9, 1.6, 0.3, 0.2); for (const k of [1.3, -1.3]) { const w = new THREE.Mesh(wheel, wood); w.rotation.y = Math.PI / 2; w.position.set(q * 1.15, 0.62, k); g.add(w); } } A(2.1, 0.24, 0.24, 0, 2.7, 0.55); A(0.22, 0.22, 4.4, 0, 2.1, -0.5, -0.75); g.position.set(x, 0, z); g.rotation.y = s > 0 ? Math.PI : 0; root.add(g); obstacles.push({ t: 'c', x, z, r: 1.9, h: 3 });
    }
    for (const x of [-9, 9, -27, 27]) { const z = 61 * s; poles.push([x, 3.6, z, 0]); flags[tm].push([x + 0.95, 5.4, z, 0]); obstacles.push({ t: 'c', x, z, r: 0.2, h: 7 }); }
    fireAt(M, root, 0, 0.1, 61 * s, 1.2, 1.7, 18); obstacles.push({ t: 'c', x: 0, z: 61 * s, r: 0.8, h: 0.6 }); many(root, new THREE.CylinderGeometry(0.12, 0.12, 1.5, 6), char, [0, 1, 2, 3].map(i => [0, 0.18, 61 * s, i * 0.8, 1, 1, 1, Math.PI / 2]));
    for (let i = -42; i <= 42; i++) { const a = i * 0.0115 * 1.12; pal.push([Math.sin(a) * 81, 1.5, Math.cos(a) * 81 * s, a, 1, rand(0.9, 1.15), 1]); }
  }
  const palG = lathe([[0.42, -1.9], [0.42, 1.4], [0.02, 2.1]], 7); many(root, palG, wood, pal);
  const cloth = ['#2456b0', '#a82a22'].map(k => new THREE.MeshStandardMaterial({ map: clothTex(k), side: THREE.DoubleSide, roughness: 0.85 })), polesLater = () => { many(root, new THREE.CylinderGeometry(0.06, 0.09, 7.2, 6), wood, poles); flags.forEach((l, i) => many(root, clothGeo(1.7, 3), cloth[i], [...l, ...torn[i]])); };
  // ---- what the fighting left behind ----
  const scorch = makeTex(128, (g, s) => { g.clearRect(0, 0, s, s); for (let i = 0; i < 40; i++) { const a = rand(0, TAU), d = rand(0, 26), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = rand(10, 34), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(40,22,30,.13)'); q.addColorStop(1, 'rgba(40,22,30,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); } }, 1), burnt = [], embers = [], torn = [[], []];
  for (const [x, z, r] of [[-7, 40, 3], [9, 30, 2.4], [-18, 34, 2.8], [20, 51, 3.2], [-28, 45, 2.4], [35, 14, 3], [-30, 8, 3.4], [6, 52, 2.2], [27, 34, 2.6], [40, 30, 3], [-12, 60, 2.2], [54, 16, 3.6]]) for (const s of [1, -1]) { burnt.push([x * s, 0.03 + M.ground(x, z), z * s, rand(0, 6), r]); embers.push([x * s, z * s]); }
  const bg = new THREE.PlaneGeometry(2.6, 2.6); bg.rotateX(-Math.PI / 2); many(root, bg, new THREE.MeshBasicMaterial({ map: scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), burnt, false);
  embers.forEach(([x, z], i) => { if (i % 3 === 0) M.flames.push(makeFlame(root, x, M.ground(x, z), z, rand(0.7, 1.2))); });
  for (const s of [1, -1]) for (const [x, z] of [[-6, 23], [16, 38], [-26, 31], [37, 42], [-9, 49]]) { poles.push([x * s, 2, z * s, 0, 1, 0.75, 1, 0.12, s * 0.1]); torn[s > 0 ? 0 : 1].push([x * s + 0.85, 3.5, z * s, 0, 1, 0.8, 1, 0.12, s * 0.1]); }
  for (let i = 0; i < 90; i++) { const x = rand(-34, 34), z = rand(-56, 56); if (Math.hypot(x, z) > 74 || obstacles.some(o => o.t === 'c' ? Math.hypot(x - o.x, z - o.z) < o.r + 0.4 : Math.abs(x - o.x) < o.hx + 0.4 && Math.abs(z - o.z) < o.hz + 0.4)) continue; const y = M.ground(x, z); if (i % 2) swords.push([x, y + 0.42, z, rand(0, 6), 1, 1, 1, rand(-0.35, 0.35), rand(-0.3, 0.3)]); else hafts.push([x, y + 0.7, z, rand(0, 6), 1, 1, 1, rand(-0.6, 0.6), rand(-0.5, 0.5)]); }
  { const s = new THREE.Shape(); [[-0.035, -0.6], [0.035, -0.6], [0.035, 0.3], [0.19, 0.3], [0.19, 0.36], [0.03, 0.36], [0.03, 0.6], [-0.03, 0.6], [-0.03, 0.36], [-0.19, 0.36], [-0.19, 0.3], [-0.035, 0.3]].forEach((q, i) => i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])); many(root, new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), steel, swords); } many(root, new THREE.CylinderGeometry(0.025, 0.03, 1.7, 6), wood, hafts);
  many(root, new THREE.CylinderGeometry(0.24, 0.42, 5.4, 8), bark, trunks); Paint.prop(root, 'pine', leaf, crowns); many(root, new THREE.CylinderGeometry(0.05, 0.22, 4, 6), bark, bare); Paint.prop(root, 'rockA', P, bould); Paint.prop(root, 'rockB', P, rubble);
  polesLater(); cloth.forEach(m => Paint.world(m, { size: 0.8 })); Paint.prop(root, 'slab', P, slabs);
  // ---- grass, the hills around, the ridges far away ----
  const blade = bladeGeo(0.28, 0.08);
  const tufts = []; for (let i = 0; i < 5200; i++) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * 92, x = Math.cos(a) * d, z = Math.sin(a) * d; if (d < 13 || Math.abs(x) < 9 && Math.random() < 0.85 || Math.hypot(x + 60, z) < 9.5) continue; tufts.push([x, far(x, z), z, a, rand(0.7, 1.6)]); }
  many(root, blade, stone({ color: 0x8c8a34, side: THREE.DoubleSide }), tufts, false);
  const ot = [], oc = []; for (let i = 0; i < 150; i++) { const a = rand(0, TAU), r = rand(90, 190), x = Math.sin(a) * r, z = Math.cos(a) * r, k = rand(0.8, 1.7), y = far(x, z); ot.push([x, y + 2 * k, z, 0, k]); oc.push([x, y + 6.2 * k, z, a, 2.6 * k, 6.4 * k, 2.6 * k]); } many(root, new THREE.CylinderGeometry(0.24, 0.42, 5.4, 6), bark, ot, false); Paint.prop(root, 'pine', leaf, oc, false);
  const ridge = Paint.world(stone({ color: 0x6a5668, flatShading: true }), { size: 0.02, stroke: 0.7 }), hills = []; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + rand(-0.1, 0.1), r = rand(300, 400), h = rand(40, 100); hills.push([Math.sin(a) * r, h / 2 - 8, Math.cos(a) * r, rand(0, 6), rand(60, 110), h, rand(60, 110)]); } const mg = new THREE.ConeGeometry(1, 1, 13, 5), mp = mg.attributes.position; for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), y = mp.getY(i), z = mp.getZ(i), a = Math.round(Math.atan2(x, z) * 13 / TAU + 13) % 13, h = Math.round((y + 0.5) * 5), k = 0.78 + 0.42 * Math.abs(Math.sin(a * 2.7 + h * 1.9)); mp.setXYZ(i, x * k + (h > 3 ? 0.06 : 0), h > 0 && h < 5 ? y + 0.07 * Math.sin(a * 4.1 + h * 3.3) : y, z * k); } mg.computeVertexNormals(); many(root, mg, ridge, hills, false);

  // ---- smoke over the front, sparks, and burning shots crossing the sky ----
  const st = makeTex(128, (g, s) => { g.clearRect(0, 0, s, s); for (let i = 0; i < 26; i++) { const x = rand(34, 94), y = rand(34, 94), r = rand(14, 32), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.22)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); } }, 1);
  const puffs = []; for (const [x, z, s] of [[47, 19, 1], [47, -19, 1], [-100, 60, 2.4], [110, -70, 2.6], [30, 125, 2.4], [-40, -130, 2.6]]) for (let i = 0; i < 7; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color: 0x3a332e, transparent: true, depthWrite: false, opacity: 0, rotation: rand(0, 6) })); m.userData = { x, z, s, k: i / 7 }; root.add(m); puffs.push(m); }
  const spk = new Float32Array(260 * 3); for (let i = 0; i < 260; i++) { spk[i * 3] = rand(-60, 60); spk[i * 3 + 1] = rand(0, 12); spk[i * 3 + 2] = rand(-60, 60); } const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(spk, 3)); const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffa050, size: 0.07, transparent: true, opacity: 0.8, depthWrite: false })); sparks.frustumCulled = false; root.add(sparks);
  const shots = [0, 1].map(i => { const f = makeFlame(root, 0, -50, 0, 3.2); f.userData = { s: 1, t: -3 - i * 5 }; return f; });

  M.spawns = (team, i) => { const s = team ? -1 : 1; return { p: new V3(((i % 5) - 2 + (i % 10 > 4 ? 0.5 : 0)) * 3.6 * s, 0, s * (65 + Math.floor((i % 10) / 5) * 3)), yaw: team ? 0 : Math.PI }; };
  M.update = (dt, t) => {
    flicker(M, dt, t); sky.uniforms.t.value = t; M.lava.opacity = 0.62 + 0.22 * Math.sin(t * 1.3) + 0.08 * Math.sin(t * 3.7);
    for (const m of puffs) { const u = m.userData; u.k = (u.k + dt * 0.055) % 1; const k = u.k; m.position.set(u.x + k * k * 16 * u.s, 1 + k * 24 * u.s, u.z + k * 5); m.scale.setScalar((3 + k * 13) * u.s); m.material.opacity = Math.min(1, k * 6) * (1 - k) * 0.6; }
    const a = sg.attributes.position; for (let i = 0; i < 260; i++) { let y = a.getY(i) + dt * (0.5 + (i % 7) * 0.12); if (y > 12) y = 0; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t + i) * dt * 0.5); } a.needsUpdate = true;
    shots.forEach((f, i) => { const u = f.userData; u.t += dt / 5; if (u.t > 1) { u.t = -rand(0.8, 2.4); u.x = rand(-60, 60); u.d = Math.random() < 0.5 ? 1 : -1; } f.visible = u.t > 0 && u.x != null; if (f.visible) f.position.set(u.x + u.t * 14, Math.sin(u.t * Math.PI) * 46 + 4, u.d * (130 - 260 * u.t)); });
    // the sun's shadow box goes along with whoever the camera follows (in steps, so the shadows don't crawl)
    const f = G.camSubject || (G.war && G.state !== 'menu' ? { pos: G.filmAt || camera.position } : null); if (f && M.sun) { const q = 68 / 2048 * 16, x = Math.round(f.pos.x / q) * q, z = Math.round(f.pos.z / q) * q; M.sun.target.position.set(x, 0, z); M.sun.position.set(x + sunDir.x, sunDir.y, z + sunDir.z); }
  };
  return M;
}
