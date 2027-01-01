'use strict';
// ================= the realistic characters: whole bodies with real cloth, leather and steel on them (models/, made with Tools/ModelMaker) =================
// One body and one head per fighter, each a single mesh on the same joints as always (human.js), so every move, weapon and effect works as before.
// What is team cloth, skin or hair is marked in a small picture of its own (_k) and dyed here; skins color the metal and the leather.
const Real = (() => {
  const on = typeof Gfx !== 'undefined' && Gfx.real, V = 51, files = {}, WAIT = new Set();
  const TXT = new THREE.TextureLoader();
  // ---- files ----
  function mesh(dv, raw, o) { // -> geometry; o = where it starts
    const n = dv.getUint32(o, true), t = dv.getUint32(o + 4, true); let q = o + 8; const pad = () => { q = o + Math.ceil((q - o) / 4) * 4; };
    const P = new Float32Array(n * 3), U = new Float32Array(n * 2), N = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++, q += 2) P[i] = dv.getInt16(q, true) / 14000; for (let i = 0; i < n * 2; i++, q += 2) U[i] = dv.getUint16(q, true) / 65535; pad();
    const big = n >= 65536, I = new (big ? Uint32Array : Uint16Array)(t * 3); for (let i = 0; i < t * 3; i++, q += big ? 4 : 2) I[i] = big ? dv.getUint32(q, true) : dv.getUint16(q, true); pad();
    for (let i = 0; i < n * 3; i++) N[i] = dv.getInt8(q++) / 127; const SI = raw.slice(q, q + n * 4); q += n * 4; const SW = raw.slice(q, q + n * 4); q += n * 4; pad();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.4); return [g, q];
  }
  // (on Medium and Low the pictures are taken at half their size: a quarter of the memory)
  const HALF = (() => { try { return ['1', '2'].includes(String(JSON.parse(localStorage.getItem('emberfall.settings') || '{}').gfx)); } catch (e) { return false; } })();
  const half = (t) => { const i = t.image, c = document.createElement('canvas'); c.width = i.width >> 1; c.height = i.height >> 1; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); t.image = c; };
  const tex = (url, srgb) => new Promise((ok, no) => TXT.load(url, t => { if (HALF && t.image.width > 512) half(t); t.flipY = false; t.anisotropy = 4; t.encoding = srgb ? THREE.sRGBEncoding : THREE.LinearEncoding; ok(t); }, undefined, no));
  // the greatsword came with its last inch bent over sideways like a hook: that inch is turned forward again into a short straight point
  function point(g) {
    const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (z < 1.88 || (z < 1.9 && x < 0.012)) continue; const u = clamp(x / 0.17, 0, 1), k = 0.32 * (1 - u); p.setXYZ(i, -(z - 1.915 - 0.025 * u) * k, p.getY(i) * (1 - u), 1.888 + 0.02 * u); if (n) n.setXYZ(i, -n.getZ(i), n.getY(i), n.getX(i)); }
    p.needsUpdate = true; if (n) n.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
  }
  // heads and stocks came out far too heavy: [from here on along the shaft, how wide, how tall]
  const SLIM = { w_hammer: [1.08, 0.8, 0.62], w_gaxeH: [1.0, 0.85, 0.8], w_musket: [-9, 0.8, 0.76] };
  function slim(g, [z0, kx, ky]) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { if (p.getZ(i) < z0) continue; p.setX(i, p.getX(i) * kx); p.setY(i, p.getY(i) * ky); if (n) { const x = n.getX(i) / kx, y = n.getY(i) / ky, z = n.getZ(i), l = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l); } } g.computeBoundingBox(); g.computeBoundingSphere(); }
  // Handles as thick as a hand can hold, 1.4 inches, where a hand may lie (they were 1.6 to 3.4): [from, to, over how much it runs out at either end, radius]. The rest of the weapon stays as it is, and a third of the relief of the wood and the wrapping (user, 2026-12-31: "palm and inner fingers around the handle")
  const GRIPS = { w_spear: [-0.95, 1.30, 0.06, 0.12, 0.0196], w_gsword: [-0.175, 0.235, 0.03, 0.05, 0.0186], w_gaxe: [-0.42, 0.80, 0.10, 0.10, 0.0194], w_hammer: [-0.46, 0.92, 0.10, 0.12, 0.0194], w_sns: [-0.095, 0.092, 0.015, 0.02, 0.0182], w_hatchet: [-0.10, 0.14, 0.03, 0.07, 0.0250], w_fire: [-0.80, 0.80, 0.14, 0.16, 0.0178], life: [-0.80, 0.80, 0.14, 0.16, 0.0178] };
  function handle(g, name) {
    const S = GRIPS[name]; if (!S || g.userData.handle) return g; g.userData.handle = true; const [z0, z1, f0, f1, R] = S, p = g.attributes.position, n = g.attributes.normal, I = g.index ? g.index.array : null, N = 1 + Math.ceil((z1 - z0) / 0.02), L = Array.from({ length: N }, () => ({ s: 0, x: 0, y: 0, r: 0, e: [] })), at = (k) => z0 + k * (z1 - z0) / (N - 1), sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    // the real outline at every inch: where the triangles cross that height, weighted by length
    for (let t = 0, m = I ? I.length : p.count; t < m; t += 3) { const v = [0, 1, 2].map(k => (I ? I[t + k] : t + k)), z = v.map(i => p.getZ(i)), lo = Math.min(...z), hi = Math.max(...z); for (let k = Math.max(0, Math.ceil((lo - z0) / (z1 - z0) * (N - 1))); k < N && at(k) <= hi; k++) { const c = []; for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) if ((z[a] < at(k)) !== (z[b] < at(k))) { const u = (at(k) - z[a]) / (z[b] - z[a]); c.push([lerp(p.getX(v[a]), p.getX(v[b]), u), lerp(p.getY(v[a]), p.getY(v[b]), u)]); } if (c.length === 2) { const l = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]); L[k].s += l; L[k].x += l * (c[0][0] + c[1][0]) / 2; L[k].y += l * (c[0][1] + c[1][1]) / 2; L[k].e.push([(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2, l]); } } }
    for (const q of L) if (q.s) { q.x /= q.s; q.y /= q.s; for (const [x, y, l] of q.e) q.r += l * Math.hypot(x - q.x, y - q.y) / q.s; } const ok = L.filter(q => q.s); if (!ok.length) return g; L.forEach((q, i) => { if (!q.s) L[i] = ok.reduce((a, b) => (Math.abs(L.indexOf(b) - i) < Math.abs(L.indexOf(a) - i) ? b : a)); });
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i), w = sm((z - z0 + f0) / f0) * sm((z1 + f1 - z) / f1); if (w <= 0) continue; const k = clamp((z - z0) / (z1 - z0), 0, 1) * (N - 1), a = L[Math.floor(k)], b = L[Math.min(N - 1, Math.floor(k) + 1)], u = k % 1, cx = lerp(a.x, b.x, u), cy = lerp(a.y, b.y, u), r = Math.max(0.004, lerp(a.r, b.r, u)), x = p.getX(i) - cx, y = p.getY(i) - cy, l = Math.hypot(x, y); if (l < 1e-5) { p.setX(i, lerp(p.getX(i), 0, w)); p.setY(i, lerp(p.getY(i), 0, w)); continue; }
      const to = (l < r * 0.6 ? l / r : 1 + 0.33 * clamp(l / r - 1, -0.35, 0.35)) * R; p.setX(i, lerp(p.getX(i), x / l * to, w)); p.setY(i, lerp(p.getY(i), y / l * to, w)); if (n) { const nz = n.getZ(i), h = Math.sqrt(Math.max(0, 1 - nz * nz)), nx = lerp(n.getX(i), x / l * h, 0.5 * w), ny = lerp(n.getY(i), y / l * h, 0.5 * w), m = Math.hypot(nx, ny, nz) || 1; n.setXYZ(i, nx / m, ny / m, nz / m); } }
    p.needsUpdate = true; if (n) n.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
  // the skin of the neck runs out in loose flaps over the armor: what lies under or outside the collar (below) is taken off; braids and helmets stay
  const skinAt = (k) => { const c = document.createElement('canvas'), w = c.width = c.height = 256, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(k.image, 0, 0, w, w); const d = x.getImageData(0, 0, w, w).data; return (u, v) => d[(Math.min(255, Math.max(0, v * w | 0)) * w + Math.min(255, Math.max(0, u * w | 0))) * 4 + 1] > 60; };
  function neck(g, name, skin) {
    const p = g.attributes.position, u = g.attributes.uv, I = g.index.array, bare = /^h(sn|gs)/.test(name), off = new Uint8Array(p.count);
    // off: 1 = under the collar, 2 = a flap standing out around it (one such corner is enough)
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z - 0.015); if (name[0] === 'b') { off[i] = y > 1.625 && z < 0 && Math.abs(x) < 0.18 && r > 0.07 ? 2 : 0; continue; }
      const mine = bare ? r < 0.14 && z < 0.07 : skin(u.getX(i), u.getY(i)); off[i] = !mine ? 0 : (y < 1.688 && r > 0.086) || (y < 1.75 && z < 0.045 && r > 0.094) ? 2 : y < 1.688 ? 1 : 0; }
    const J = []; for (let i = 0; i < I.length; i += 3) { const a = off[I[i]], b = off[I[i + 1]], c = off[I[i + 2]]; if ((a && b && c) || a === 2 || b === 2 || c === 2) continue; J.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(new THREE.BufferAttribute(new I.constructor(J), 1));
  }
  // -> { geo: [near, far], c, n, m, k } once it is there; asked for twice, loaded once
  function load(name) {
    if (files[name]) return files[name].wait; const e = files[name] = { ready: null }, get = (tries) => Promise.all([fetch(`models/${name}.bin?v=${V}`).then(r => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); }).then(b => { shape(b); return b; }), ...['c', 'n', 'm', 'k'].map((s, i) => tex(`models/${name}_${s}.webp?v=${V}${i === 0 && (name === 'hmg_f' || name === 'hrg_m') ? 'b' : ''}`, i === 0))]).catch(x => { if (tries > 0) return new Promise(r => setTimeout(r, 900)).then(() => get(tries - 1)); throw x; });
    // (the shape comes well before its pictures: until those are there it stands in plain dark steel)
    let mk = null; const shape = (b) => { if (mk || name[0] === 'w') return; mk = true; if (G.state === 'fight') return; const dv = new DataView(b), raw = new Uint8Array(b), [g, q] = mesh(dv, raw, 8); mk = [g, mesh(dv, raw, q)[0]]; if (e.early) e.early.forEach(x => x(mk)); e.shape = mk; };
    // (one that comes while people are fighting is made ready in small bites, a picture apart, so nobody feels it: warm.js)
    const rest = () => (G.state === 'fight' && typeof Warm !== 'undefined' ? Warm.soon() : null);
    return (e.wait = get(3).then(async ([b, c, n, m, k]) => { for (const t of [c, n, m, k]) if (rest()) await Warm.soon(t); let g, g2; if (Array.isArray(mk)) [g, g2] = mk; else { const dv = new DataView(b), raw = new Uint8Array(b), r = mesh(dv, raw, 8); g = r[0]; await rest(); g2 = mesh(dv, raw, r[1])[0]; await rest(); } if (name === 'w_gsword') { point(g); point(g2); } if (SLIM[name]) { slim(g, SLIM[name]); slim(g2, SLIM[name]); } if (GRIPS[name]) { handle(g, name); await rest(); handle(g2, name); } if (/^(h|b_mage)/.test(name) && !OPEN(name)) { const sk = skinAt(k); neck(g, name, sk); await rest(); neck(g2, name, sk); } return (e.ready = { geo: [g, g2], c, n, m, k }); }));
  }
  // ---- the material: color, normals, shade, smoothness, metal; the marked places take their dye ----
  const WHITE = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })(), BLACK = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })(), FLAT = (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const FILL = { value: Weather.on ? 0.07 : 0.09 }; // (a soft light from where you look, so nobody is a dark shape in the shade)
  const PORE = { value: 0.4 }; // (how much of the fine skin is seen: pores, freckles, small folds; 'Skin detail' in the picture settings. The shape of the face stays)
  const SOFT = { value: 0.85 }; // (how softly the light lies on skin: it goes round the face, the shaded side stays readable. User, 2026-12-31: the soft look of the preview pictures, not the hard shadows)
  const DIM = { value: 1 }; // (the room of looks has brighter lamps)
  const OPEN = (n) => /^h(sp|rd|rg|mg)_[mf]$/.test(n); // (heads with an open face: painted skin on a clean head, hair made of strips; Tools/ModelMaker/fmake.py)
  // What a thing is made of, seen from near (user, 2026-12-28: "the character graphics need to improve 10 fold ... uncharted 3 level minimum"): weave in the cloth, grain and creases in leather, scratches and dull spots on steel, pores in the skin,
  // dirt where nobody polishes, mud on the boots. It lies on the body as it stands in its first pose (vOb), so it never swims; it fades out with the distance
  const NEAR = `
 float dK = 1.0 - smoothstep(3.0, 13.0, vViewPosition.z), mM = clamp(metalnessFactor * 1.15, 0.0, 1.0) * (1.0 - rk.g) * (1.0 - rk.b), mS = rk.g, mC = max(rk.r, 0.0) * (1.0 - mM), mL = (1.0 - mM) * (1.0 - mS) * (1.0 - rk.b) * (1.0 - mC);
 { vec3 oa = abs(vOn); vec2 q = oa.x > oa.y && oa.x > oa.z ? vOb.zy : oa.y > oa.z ? vOb.xz : vOb.xy; vec4 gM = texture2D(uGm, q * 3.1), gC = texture2D(uGc, q * 7.0), gL = texture2D(uGl, q * 5.5), gS = texture2D(uGl, q * 19.0), gW = texture2D(uGm, q * 0.9 + 0.37);
   vec2 tilt = (gM.rg - 0.5) * mM * 0.75 + (gC.rg - 0.5) * mC * 1.7 + (gL.rg - 0.5) * mL * 1.5 + (gS.rg - 0.5) * mS * 0.42; vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 qx = dFdx(q), qy = dFdy(q); float dt = qx.x * qy.y - qx.y * qy.x; vec3 T = (px * qy.y - py * qx.y) * sign(dt), B = (py * qx.x - px * qy.x) * sign(dt); if (abs(dt) > 1e-12) normal = normalize(normal + (normalize(T + 1e-9) * tilt.x + normalize(B + 1e-9) * tilt.y) * dK);
   float worn = smoothstep(0.44, 0.70, gW.a), low = LOWK * (1.0 - smoothstep(0.02, 0.42, vOb.y)), cav = 1.0 - ra.r;
   roughnessFactor = clamp(roughnessFactor + mM * ((gM.a - 0.5) * 0.45 + worn * 0.26 - 0.03) + mL * (0.10 - gL.b * 0.30) + mC * 0.2 - mS * 0.06 * gS.b, 0.13, 1.0);
   diffuseColor.rgb *= mix(1.0, 0.70 + 0.6 * gC.b, mC * dK) * mix(1.0, 0.70 + 0.55 * gL.b, mL * dK) * mix(1.0, 0.90 + 0.18 * gS.b, mS * dK);
   diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.46, 0.42), clamp(worn * (0.55 * mM + 0.45 * mC + 0.35 * mL) + cav * 0.75 * (1.0 - mS), 0.0, 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.060, 0.046, 0.034), low * (0.35 + 0.5 * gL.a) * (1.0 - mS)); roughnessFactor = mix(roughnessFactor, 0.95, low * 0.5);
   // skin: blood under it where it is thin and in the folds, never white
   { float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.80, 0.69, 0.61), vec3(0.86, 0.58, 0.47), clamp(cav * 1.4 + (gW.a - 0.45) * 0.9, 0.0, 1.0)), mS); roughnessFactor = mix(roughnessFactor, clamp(0.50 - 0.14 * gS.b + 0.1 * gW.a, 0.3, 0.7), mS); } }`;
  function material(f, d) { // d: { team, tone, hair, armor, leather: linear colors or null }
    const m = new THREE.MeshStandardMaterial({ map: WHITE, normalMap: FLAT, roughnessMap: WHITE, metalnessMap: WHITE, roughness: 1, metalness: 1, envMapIntensity: 1 }); m.normalScale.set(1, -1); if (Weather.on) m.defines.WEAR_RK = ''; // (its own picture says what is skin and hair)
    const U = m.userData.real = { uK: { value: BLACK }, uAO: { value: WHITE }, uTeam: { value: d.team }, uTone: { value: d.tone }, uHair: { value: d.hair }, uArm: { value: d.armor || new THREE.Color(1, 1, 1) }, uLea: { value: d.leather || new THREE.Color(1, 1, 1) }, uDye: { value: new THREE.Vector2(d.armor ? 1 : 0, d.leather ? 1 : 0) }, uGlow: { value: d.glow || new THREE.Color(0, 0, 0) }, uSet: { value: d.glow ? 1 : 0 }, uFill: FILL, uPore: PORE, uSoft: SOFT, uDim: DIM }; { const G = Gfx.grains(); if (G) { U.uGm = { value: G[1] }; U.uGc = { value: G[2] }; U.uGl = { value: G[3] }; } } const fine = !!U.uGm; if (fine && d.team) { const l = (d.team.r * 0.3 + d.team.g * 0.6 + d.team.b * 0.1) * 0.8; U.uTeam.value = d.team.clone().lerp(new THREE.Color(l, l, l), 0.28).multiplyScalar(0.72); }
    if (d.lite) for (const k in d.lite) U[k] = { value: d.lite[k] };
    if (d.open && !d.skin) { m.side = THREE.DoubleSide; m.alphaToCoverage = true; } // (d.skin: bare skin of the body, the very same as on the face; plate.js)
    m.userData.paint = { v: new THREE.Vector4(0, 1, 1, 1) }; // (paint.js leaves it alone, poise.js puts its waves on top)
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); if (fine) s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vOb, vOn;\nvoid main() {\n vOb = position; vOn = normal;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'float eM = 0.0; uniform sampler2D uK, uAO; uniform vec3 uTeam, uTone, uHair, uArm, uLea; uniform vec2 uDye; uniform vec3 uGlow; uniform float uSet, uFill, uPore, uSoft, uDim;\nvoid main() {')
        .replace('#include <map_fragment>', `#include <map_fragment>
 vec3 rk = texture2D(uK, vUv).rgb, ra = texture2D(uAO, vUv).rgb; vec3 rg = uGlow * rk.r * uSet; rk *= 1.0 - uSet; { vec3 c0 = diffuseColor.rgb; float l0 = dot(c0, vec3(0.3, 0.59, 0.11));
   vec3 c1 = mix(c0, mix(c0, uArm * min(l0 * 2.6, 1.3), 0.8), uDye.x * ra.b * (1.0 - rk.r)); float br = (1.0 - ra.b) * (1.0 - max(rk.r, max(rk.g, rk.b))) * smoothstep(0.10, 0.35, (c0.r - c0.b) / max(c0.r, 0.001)); c1 = mix(c1, uLea * min(l0 * 9.0, 1.6), uDye.y * br * 0.75);
   c1 = mix(c1, uTeam * clamp(l0 * 9.0, 0.10, 1.7), rk.r); c1 *= 1.0 + ra.b * 1.1 * (1.0 - uDye.x); { vec3 sk = pow(c0, vec3(0.88)) * uTone * 1.22; float sl = dot(sk, vec3(0.3, 0.59, 0.11)); sk = mix(sk, max(vec3(sl) + (sk - sl) * 1.14, vec3(0.0)) * 0.60, uSoft); c1 = mix(c1, sk * uDim, rk.g); } c1 = mix(c1, uHair * clamp(l0 * 8.0, 0.22, 1.75), rk.b); diffuseColor.rgb = c1; ${d.gain ? 'diffuseColor.rgb = mix(pow(c1, vec3(0.80)) * 1.25, c1, max(rk.g, rk.b));' : ''} }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.72), rk.b);' + (d.open && !d.skin ? '\n eM = step(0.5, vUv.x) * step(0.5, vUv.y) * max(step(0.7783, vUv.y), step(vUv.x, 0.6645) * step(vUv.y, 0.6265)); rk.b = max(rk.b, eM);' : '')) // (hair is not polished clay)
        .replace('#include <emissivemap_fragment>', (fine ? NEAR.replace('LOWK', d.held ? '0.0' : '1.0').replace('mS * 0.42', d.skin ? 'mS * 0.12 * uPore' : d.open ? 'mS * 0.20 * uPore' : 'mS * 0.42').replace('clamp(0.50 - 0.14 * gS.b', d.skin ? 'clamp(0.60 - 0.10 * gS.b' : 'clamp(0.50 - 0.14 * gS.b') + (d.held ? '\n diffuseColor.rgb *= 1.0 + 0.9 * mM; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.42, 0.43), mM * 0.30); roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.85, mM), 0.16, 1.0);' : '') : '') + '\n#include <emissivemap_fragment>\n totalEmissiveRadiance += rg;') // (a skin's glowing seams and eyes)
        .replace('#include <aomap_fragment>', ` { float ao = mix(ra.r, 1.0, rk.g * 0.78); reflectedLight.indirectDiffuse *= 1.0 + rk.g * (0.7 + 1.5 * uSoft); reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= 0.55 + 0.45 * ao; float nv = saturate(dot(geometry.normal, geometry.viewDir)); reflectedLight.indirectSpecular *= saturate(pow(nv + ao, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + ao) * ao; }`)
        .replace('#include <output_fragment>', ` { float pr = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); vec3 pu = inverseTransformDirection(normal, viewMatrix); outgoingLight += diffuseColor.rgb * vec3(1.0, 0.97, 0.92) * (1.0 - pr) * (0.6 + 0.4 * pu.y) * uFill * (1.0 - 0.45 * ra.b) * mix(1.0, mix(0.5, 2.2, uSoft), rk.g) * (1.0 - 0.7 * eM); outgoingLight += (diffuseColor.rgb * 0.5 + 0.04) * vec3(0.75, 0.84, 1.0) * (pr * pr * pr * pr * 0.40 * (0.5 + 0.5 * pu.y)) * (1.0 - eM) * (1.0 - 0.75 * rk.g * uSoft); ${fine ? 'outgoingLight += diffuseColor.rgb * (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * 0.0 + diffuseColor.rgb * mC * pr * pr * pr * 0.55; outgoingLight += diffuseColor.rgb * vec3(0.9, 0.28, 0.14) * mS * pr * pr * 0.22;' : ''} }\n#include <output_fragment>`);
      // a skin on an outfit of cloth and leather: jacket and sleeves in its first color, what is below the belt in its second, embroidery and buckles in its bright one, softly glowing; the team's cloth stays the team's
      if (d.lite) { s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vUp;\nvoid main() {\n vUp = max(smoothstep(0.96, 1.0, position.y), smoothstep(0.27, 0.31, abs(position.x)) * smoothstep(0.7, 0.75, position.y));'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vUp; uniform vec3 uCoat, uLow, uEmb, uShine;\nvoid main() {')
        .replace('diffuseColor.rgb = c1;', 'float lk = (1.0 - rk.g) * (1.0 - rk.b) * (1.0 - rk.r); c1 = mix(c1, mix(uLow, uCoat, vUp) * clamp(sqrt(l0 * 22.0), 0.3, 1.5), lk * 0.88); c1 = mix(c1, uEmb * clamp(l0 * 5.0, 0.4, 1.4), ra.b * lk); rg = uShine * ra.b * lk * clamp(l0 * 4.0, 0.0, 1.0); diffuseColor.rgb = c1;'); } // (what follows it, the gain, stays: with the bracket in the search text nothing was found, and no robe or coat ever took a color)
      if (fine) s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vOb, vOn; uniform sampler2D uGm, uGc, uGl;\nvoid main() {');
      if (d.open) s.fragmentShader = s.fragmentShader
        // the fine skin softer or sharper: what is only a little lighter or darker than round it; brows, lips and lashes stay sharp
        .replace('#include <map_fragment>', d.skin ? '#include <map_fragment>' : '#include <map_fragment>\n { vec3 sf = texture2D(map, vUv, 2.4).rgb, df = diffuseColor.rgb - sf; float dl = abs(dot(df, vec3(0.3, 0.6, 0.1))) / (dot(sf, vec3(0.3, 0.6, 0.1)) + 0.02); diffuseColor.rgb = sf + df * mix(1.0, mix(uPore, 1.0, smoothstep(0.22, 0.55, dl)), texture2D(uK, vUv).g); }')
        // hair strips: the strands' edges are soft (the smoothing of the picture does it), lit like one round head of hair, whichever side you see
        .replace('#include <alphatest_fragment>', d.skin ? 'float hStrip = 0.0, hA = 1.0;' : 'float hStrip = step(0.5, vUv.x) * step(0.7783, vUv.y), hA = clamp((diffuseColor.a - 0.34) / max(fwidth(diffuseColor.a), 0.02) + 0.5, 0.0, 1.0); hA = mix(1.0, hA, hStrip); if (hA < 0.06) discard;' + (d.bald ? '' : d.hood ? ' if (hStrip > 0.5 && vOb.z < 0.055) discard;' : '')) /* (under a hood only the hair around the face is drawn: the rest would come through the cloth) */
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('texture2D( normalMap, vUv )', 'mix(texture2D(normalMap, vUv, 2.2), texture2D(normalMap, vUv), max(uPore, 1.0 - rk.g))') + '\n if (hStrip > 0.5) normal = normalize(vNormal);')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
 #if NUM_DIR_LIGHTS > 0
 { vec3 L = directionalLights[0].direction, V = normalize(vViewPosition), lit = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.02));
   if (hStrip > 0.5) { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec2 ux = dFdx(vUv), uy = dFdy(vUv); vec3 T = normalize((dy * ux.x - dx * uy.x) * sign(ux.x * uy.y - ux.y * uy.x) + 1e-7), H = normalize(L + V); float g = dot(diffuseColor.rgb, vec3(0.4));
     float a1 = dot(normalize(T + normal * (0.10 + g)), H), a2 = dot(normalize(T - normal * 0.12), H); reflectedLight.directSpecular = lit * (pow(sqrt(max(1.0 - a1 * a1, 0.0)), 90.0) * 0.035 + pow(sqrt(max(1.0 - a2 * a2, 0.0)), 26.0) * diffuseColor.rgb * 0.38) * (0.35 + 9.0 * g); reflectedLight.indirectSpecular *= 0.08; }
   else if (rk.g > 0.3) { float w = dot(normal, L); { vec3 fl = diffuseColor.rgb * directionalLights[0].color * 0.3183; float sh = w > 0.06 ? clamp(dot(reflectedLight.directDiffuse, vec3(0.333)) / max(dot(fl, vec3(0.333)) * w, 1e-4), 0.0, 1.0) : 1.0, wr = max(0.0, (w + 0.55) / 1.55); vec3 soft = fl * (wr * mix(0.45, 0.78, sh)) * mix(vec3(1.06, 0.97, 0.92), vec3(1.0), smoothstep(0.0, 0.6, w)); reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, soft, uSoft * rk.g); reflectedLight.directSpecular *= 1.0 - 0.55 * uSoft * rk.g; reflectedLight.indirectSpecular *= 1.0 - 0.40 * uSoft * rk.g; float el = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 1e-3), lm = mix(1.0, 1.0 / sqrt(1.0 + el * el * 0.60), uSoft * rk.g); reflectedLight.directDiffuse *= lm; reflectedLight.indirectDiffuse *= lm; } /* (in very bright light a face never burns out) */ reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.30, 0.16) * directionalLights[0].color * exp(-w * w * 14.0) * 0.10 * rk.g; } }
 #endif`)
        .replace('#include <output_fragment>', '#include <output_fragment>\n gl_FragColor.a = hA * opacity;'); };
    m.customProgramCacheKey = () => (d.skin ? 'real17s' : d.open ? 'real17o' : d.lite ? 'real10l' : d.held ? 'real11h' : 'real10') + (fine ? 'f' : '') + (d.gain ? 'g' : '') + (d.hood ? 'h' : '') + (d.bald ? 'b' : ''); f.mats.push(m); if (f.fxMats && !f.fxMats.includes(m)) f.fxMats.push(m); return m;
  }
  function dress(m, e) { m.map = e.c; m.normalMap = e.n; m.roughnessMap = m.metalnessMap = e.m; m.userData.real.uK.value = e.k; m.userData.real.uAO.value = e.m; }
  // ---- one model onto a fighter's joints; it appears when it has come down the line ----
  const EMPTY = new THREE.BufferGeometry(); EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); EMPTY.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.4);
  const STAND = new THREE.MeshStandardMaterial({ color: 0x08090c, roughness: 0.65, metalness: 0 }); STAND.envMapIntensity = 0.35; const STEEL = new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: 0.5, metalness: 0.7 }); STEEL.envMapIntensity = 0.7;
  function put(f, name, m) {
    if (typeof Plate !== 'undefined' && Plate.has(name)) return Plate.wear(f, name); // (a harness made of real plates: plate.js)
    f.skins = f.skins || [[], []]; const pair = [0, 1].map(i => { const q = new THREE.SkinnedMesh(EMPTY, m); q.castShadow = q.receiveShadow = true; q.bind(f.skel, new THREE.Matrix4()); q.layers.mask = i ? 0 : 1; q.visible = false; f.group.add(q); f.skins[i].push(q); return q; }); f._near = undefined;
    const go = (e) => { m.color.setHex(0xffffff); m.metalness = m.roughness = 1; dress(m, e); pair.forEach((q, i) => { q.material = m; q.geometry = f.bareNeck && name[0] === 'h' ? Neck.cut(e, i) : e.geo[i]; q.visible = true; }); };
    if (files[name] && files[name].ready) { go(files[name].ready); return pair; }
    // (never invisible: until the files are there, an armor of the same sort that is already here stands in; with none, a plain dark figure)
    const like = Object.keys(files).find(n => files[n].ready && n[0] === name[0] && (name[0] === 'h' || n.slice(-1) === name.slice(-1))); if (like && 'bsh'.includes(name[0])) { go(files[like].ready); load(name).then(go, () => {}); return pair; }
    if (f.bareNeck && name[0] === 'h') { const fem = f.look.body === 1 ? 1 : 2, sk = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, envMapIntensity: 0.5 }); sk.color.copy(lin(TONES[f.look.tone])).multiplyScalar(0.62); f.mats.push(sk); pair.forEach((q, i) => { q.geometry = Human.piece('bareH' + ['', 'F', 'A'][fem], [[(v) => Math.max(v.r[1] - 1.70, Neck.inside(v, fem)), () => 0.001, Human.flat(1)]], fem)[i]; q.material = sk; q.visible = true; }); load(name).then(go, () => {}); return pair; } // (a bare throat: until the head is there one in the color of the skin, not a black one)
    const part = name[0] === 'h' ? 'plainH' : 'plain'; pair.forEach((q, i) => { q.geometry = Human.piece(part + (f.look.body ? 'F' : ''), [[part === 'plainH' ? (v) => v.r[1] - 1.66 : () => 1, () => 0.012, Human.flat(1)]], f.look.body === 1)[i]; q.material = STAND; q.visible = true; });
    load(name).then(go, () => {}); const e = files[name], steel = (s) => { if (e.ready) return; pair.forEach((q, i) => { q.geometry = s[i]; q.material = STEEL; }); }; if (e.shape) steel(e.shape); else (e.early = e.early || []).push(steel);
    return pair;
  }
  // ---- fetched quietly ahead of time, one file after another, while nothing is being played (only into the browser's own store) ----
  let busy = false; async function ahead(names) {
    if (!on || busy || (navigator.connection && navigator.connection.saveData)) return; busy = true;
    for (const n of names) for (const s of ['.bin', '_c.webp', '_n.webp', '_m.webp', '_k.webp']) { if (files[n]) break; while (G.state === 'fight') await new Promise(r => setTimeout(r, 4000)); try { await (await fetch(`models/${n}${s}?v=${V}`, { priority: 'low' })).arrayBuffer(); } catch (e) { busy = false; return; } }
    busy = false;
  }
  return { handle, on, V, OPEN, FILL, PORE, SOFT, DIM, load, ahead, material, dress, put, lin, files, has: (n) => !!(files[n] && files[n].ready) };
})();

// ---------- the weapons: real steel and wood in place of the painted pieces, in the same spot (Paint.part hangs them up) ----------
if (Real.on) {
  const ARMS = {}; Real.arms = (list) => { for (const n of list) ARMS[n] = 1; }; Real.arms(['gsword', 'sns', 'shield', 'spear', 'hatchet', 'hatchetH', 'gaxe', 'gaxeH', 'hammer', 'musket', 'fire', 'pot']);
  const old = Paint.part; Paint.part = function (f, names, mat, joint, flip) {
    const out = old.call(this, f, names, mat, joint, flip), n = names; if (typeof n !== 'string' || !ARMS[n] || flip || !f.look || Real.noArm === n) return out;
    const sk = f.look.skin !== 'std' ? SKINS[f.look.skin] : null, mm = f.realArms || (f.realArms = {}), white = new THREE.Color(1, 1, 1);
    const m = mm[n] || (mm[n] = Real.material(f, { held: 1, team: Real.wool(TEAM_COLORS[f.team]).clone().multiplyScalar(0.45), tone: white, hair: white, armor: sk ? Real.lin(sk.steel || sk.armor) : null, leather: sk ? Real.lin(sk.leather) : null }));
    const go = (e) => { if (m.map !== e.c) Real.dress(m, e); out.forEach((q, i) => { q.geometry = e.geo[i]; q.material = m; }); };
    const e = Real.files['w_' + n]; if (e && e.ready) go(e.ready); else Real.load('w_' + n).then(go, () => {}); return out;
  };
}

// ---------- outfits: which body, which head ----------
{
  // the skin of the neck as this head is painted, before the tone is laid on: bare shoulders and arms take theirs from it, so head and body are one person (user, 2026-12-30: "it still looks messed up": tan neck on pale shoulders)
  const necks = {}; Real.neckSkin = (name) => { if (necks[name]) return necks[name]; const e = Real.files[name] && Real.files[name].ready; if (!e || !e.c || !e.c.image) return null;
    const px = (t) => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(t.image, 0, 0, 256, 256); const d = x.getImageData(0, 0, 256, 256).data; return (u, v, k) => d[(clamp(v * 256 | 0, 0, 255) * 256 + clamp(u * 256 | 0, 0, 255)) * 4 + k] / 255; };
    const c = px(e.c), k = px(e.k), p = e.geo[0].attributes.position, u = e.geo[0].attributes.uv, o = [0, 0, 0], q = new THREE.Color(); let n = 0;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 1.70 || y > 1.84) continue; const a = u.getX(i), b = u.getY(i); if (k(a, b, 1) < 0.6 || k(a, b, 2) > 0.2) continue; q.setRGB(c(a, b, 0), c(a, b, 1), c(a, b, 2)).convertSRGBToLinear(); o[0] += q.r; o[1] += q.g; o[2] += q.b; n++; }
    return n > 20 ? (necks[name] = new THREE.Color(o[0] / n, o[1] / n, o[2] / n)) : null; };
  const TONE0 = Real.lin(0xc69472), KIND = { knight: 1, raider: 1, ranger: 1, mage: 1, rogue: 1 };
  const HEAD = { gsword: ['hgs_m'], sns: ['hsn_m'], spear: ['hsp_m', 'hsp_f'], void: ['hvo_m'], raider: ['hrd_m', 'hrd_f'], ranger: ['hrg_m', 'hrg_f'], mage: ['hmg_m', 'hmg_f'], rogue: ['hro_m', 'hro_f'], knight: ['hsp_m', 'hsp_f'] };
  // the two team colors as dyed wool: deep, a little worn, still told apart at once
  const wool = Real.wool = (tc) => { const c = Real.lin(tc), h = {}; c.getHSL(h); return c.setHSL(h.h, Math.min(h.s, 0.72), Math.min(h.l, 0.27)); };
  // the shop's skins that are a whole armor of their own, helmet and all: skin -> which bodies there are (models/s_<skin>_<m|f>)
  Real.sets = { ember: 'mf', night: 'mf', venom: 'mf', oath: 'mf', thorn: 'mf', rose: 'mf', papaya: 'mf', ghost: 'mf', frost: 'mf', tide: 'mf' }; // (user 2026-12-26: armor belongs to the melee weapons. Magic and musket wear cloth and leather, also with a skin: the same outfit in the skin's colors)
  const LIGHT = { ranger: 1, mage: 1, rogue: 1 }; Real.main = (f) => (f.look && f.look.as && !f.look.gear && OUTFITS[f.look.as] ? OUTFITS[f.look.as].w : f.wids[0]); /* (the weapon whose clothes are worn) */ Real.light = (f) => !!LIGHT[OUTFIT[Real.main(f)]]; // (user 2026-12-30: any skin on any weapon. Only without a skin the clothes go with the weapon)
  Real.set = (f) => { const s = f.look.skin, h = Real.sets[s]; return h ? `s_${s}_${f.look.body === 1 && h.includes('f') ? 'f' : 'm'}` : null; };
  Real.names = (f) => { const full = Real.set(f); if (full) return [full]; const w = Real.main(f), k = OUTFIT[w] || 'knight', fe = f.look.body === 1, h = HEAD[w] || HEAD[k]; return [`b_${k === 'rogue' ? 'ranger' : w === 'void' ? 'void' : k}_${fe ? 'f' : 'm'}`, h[fe ? h.length - 1 : 0]]; };
  // ---- the cloak: thick wool with a woven border, in the team's color (models/cloak_*.webp); it hangs and swings as before (cloth.js) ----
  let cloakT = null; const cloakTex = () => cloakT || (cloakT = ['c', 'n'].map((k, i) => { const t = new THREE.TextureLoader().load(`models/cloak_${k}.webp?v=${Real.V}`); t.encoding = i ? THREE.LinearEncoding : THREE.sRGBEncoding; t.anisotropy = 4; return t; }));
  function cloak(f, up, w, h, off, o, team, trim) {
    const [c, n] = cloakTex(), m = new THREE.MeshStandardMaterial({ map: c, normalMap: n, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 }); m.normalScale.set(1.3, 1.3); team = team.clone(); { const l = team.r * 0.3 + team.g * 0.6 + team.b * 0.1; team.lerp(new THREE.Color(l, l, l), 0.22).multiplyScalar(0.62); trim = trim.clone().multiplyScalar(0.6); }
    const own = Pieces.color(f.look, 'cloth'); m.userData.paint = { v: new THREE.Vector4(0, 1, 1, 1) }; const U = { uTeam: { value: team }, uTrim: { value: trim }, uLin: { value: own != null ? Real.lin(own) : team.clone() } }; f.capeU = U; // (uLin = the lining: your own cloth color. Outside the cloak is always the team's)
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
 { float pl = length(mvPosition.xyz); vec4 pb = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(0.045, pl * 0.02) / max(pl, 0.05)), 1.0); gl_Position.z = pb.z / pb.w * gl_Position.w; }`); /* (over the tips of the plates under it) */ s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 uTeam, uTrim, uLin;\nvoid main() {').replace('#include <map_fragment>', `#include <map_fragment>
 { vec3 c0 = diffuseColor.rgb; float l0 = dot(c0, vec3(0.3, 0.59, 0.11)), g = smoothstep(0.35, 0.65, (c0.r - c0.b) / max(c0.r, 0.001)); diffuseColor.rgb = mix((gl_FrontFacing ? uLin : uTeam) * clamp(pow(l0 * 3.0, 1.35), 0.05, 1.3), uTrim * clamp(l0 * 4.0, 0.1, 1.8), g); if (!gl_FrontFacing) diffuseColor.rgb *= 0.6; diffuseColor.rgb *= 0.34; }`); };
    m.customProgramCacheKey = () => 'cloak5'; f.mats.push(m); f.fxMats.push(m);
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 18, 24).translate(0, -h / 2, 0), m); f.capeC = { w, off, x: 0.17, y: 1.66, drop: 0.035, z: 0.125 + off, side: 0.098 + off, wrap: 1.1, ...o };
    cape.castShadow = true; cape.frustumCulled = false; up.add(cape); f.cape = cape; const q = cape.geometry.attributes.position; f.capeX = []; f.capeY = []; for (let i = 0; i < q.count; i++) { f.capeX.push(q.getX(i)); f.capeY.push(q.getY(i)); }
  }
  // ---- the collar: cloth wound around the neck, tucked into the armor. The skin of the neck ends in a torn edge there, seen as soon as the back bends (user, 2026-12-24)
  //   rings from the bottom up: height, half width, half depth, middle (front +), how much it follows the head
  const RINGS = [[1.585, 0.1, 0.084, 0.0, 0], [1.62, 0.107, 0.095, 0.002, 0.03], [1.645, 0.104, 0.098, 0.006, 0.08], [1.662, 0.1, 0.098, 0.01, 0.14], [1.678, 0.092, 0.092, 0.013, 0.2], [1.694, 0.093, 0.093, 0.016, 0.28], [1.71, 0.088, 0.089, 0.019, 0.38], [1.724, 0.085, 0.087, 0.021, 0.46], [1.734, 0.079, 0.081, 0.022, 0.52], [1.73, 0.07, 0.072, 0.022, 0.52], [1.7, 0.066, 0.068, 0.018, 0.34]], collars = {};
  function collarGeo(fe) {
    if (collars[fe]) return collars[fe]; const n = 28, P = [], U = [], SI = [], SW = [], I = [], iC = Human.D.bones.indexOf('chest'), iH = Human.D.bones.indexOf('head'), s = fe ? 0.92 : 1;
    RINGS.forEach(([y, rx, rz, z0, h], r) => { for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = Math.cos(a), q = Math.sin(a), wind = r > 1 && r < 9 ? 1 + 0.035 * Math.sin(a * 2 + r * 1.9) + 0.02 * Math.sin(a * 5 + r * 2.7) : 1; P.push(q * rx * s * wind, y - (r > 1 ? 0.012 * c : 0) + (r > 1 && r < 9 ? 0.004 * Math.sin(a * 3 + r) : 0), z0 + Human.BACK * Math.min(1, 0.25 + 2.5 * h) + c * rz * s * wind + 0.035 * h); U.push(i / n * 5, r * 0.22); SI.push(iC, iH, 0, 0); SW.push(1 - h, h, 0, 0); if (i < n && r < RINGS.length - 1) { const o = r * (n + 1) + i; I.push(o, o + 1, o + n + 1, o + 1, o + n + 2, o + n + 1); } } });
    const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.computeVertexNormals();
    { const N = g.attributes.normal; for (let r = 0; r < RINGS.length; r++) { const a = r * (n + 1), b = a + n, v = [0, 1, 2].map(k => N.array[a * 3 + k] + N.array[b * 3 + k]), l = Math.hypot(...v) || 1; for (const i of [a, b]) N.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); } } // (no seam at the front)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.4); return (collars[fe] = g);
  }
  function collar(f, color) {
    const m = new THREE.MeshStandardMaterial({ map: Tex.cloth(), bumpMap: Tex.cloth(), bumpScale: 0.0016, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.5 }); m.color.copy(color); f.mats.push(m); f.fxMats.push(m);
    const g = collarGeo(f.look.body === 1 ? 1 : 0); [0, 1].forEach(i => { const q = new THREE.SkinnedMesh(g, m); q.castShadow = q.receiveShadow = true; q.bind(f.skel, new THREE.Matrix4()); q.layers.mask = i ? 0 : 1; f.group.add(q); f.skins[i].push(q); }); f._near = undefined;
  }
  const CAPE = { knight: [0.5, 1.08, 0.075, { x: 0.18, y: 1.665 }], raider: [0.44, 0.86, 0.1, { y: 1.56, z: 0.2, side: 0.15 }], ranger: [0.44, 0.92, 0.07, { y: 1.645 }], mage: [0.46, 1.0, 0.07, { y: 1.65 }], rogue: [0.42, 0.74, 0.07, { y: 1.645 }] };
  // robes and coats in your own colors: coat, what is under it, the embroidery (null = as they are woven)
  const WOVEN = { ranger: [0x5e4a3a, 0x3a3e48, 0xa98444], mage: [0x3c3a48, 0x33241c, 0xd8b25a], rogue: [0x3a3230, 0x2a221e, 0xa98444] };
  Real.clothDye = (f, out) => { const l = f.look, c = Pieces.color, co = c(l, 'cloth') ?? c(l, 'metal'), le = c(l, 'leather'), ed = c(l, 'edge'); if (co == null && le == null && ed == null) { if (!out) return null; } const w = WOVEN[OUTFIT[Real.main(f)]] || WOVEN.mage; if (out) { out.uCoat.copy(Real.lin(co ?? w[0])).multiplyScalar(0.62); out.uLow.copy(Real.lin(le ?? w[1])).multiplyScalar(0.75); out.uEmb.copy(Real.lin(ed ?? w[2])); out.uShine.setRGB(0, 0, 0); } return true; };
  Fighter.prototype.buildReal = function (kit, kind) {
    const { body, up, tc, leather, armor, cloth, cloth2, skin } = kit, main = Real.main(this), KN = kind === 'knight', MG = kind === 'mage', sk = this.look.skin !== 'std' ? SKINS[this.look.skin] : null;
    Human.joints(this, body, up); this.fxMats = [cloth, cloth2, armor, skin, leather]; this.foreOut = KN ? 0.034 : 0.01; this.legR3 = [0.15, 0.12, 0.1]; this.skirt = null;
    const el = sk ? sk.fx : ELEMENT[this.wids.find(w => ELEMENT[w])] || ELEMENT[main] || 0xd8b25a; if (MG) this.trimC = el;
    const team = wool(tc), tone = Real.lin(TONES[this.look.tone]); tone.r /= TONE0.r; tone.g /= TONE0.g; tone.b /= TONE0.b;
    const dye = { team, tone, hair: Real.lin(Pieces.hair(this.look)), armor: sk && sk.armor != null ? Real.lin(sk.armor) : null, leather: sk && sk.leather != null ? Real.lin(sk.leather) : null };
    if (Real.set(this)) { const g = Real.lin(sk ? sk.fx : 0xffffff).multiplyScalar(1.7); dye.armor = dye.leather = null; dye.glow = g; kind = 'knight'; }
    const own = Real.light(this) && !Real.set(this) ? Real.clothDye(this) : null, lite = own ? (this.liteU = { uCoat: new THREE.Color(), uLow: new THREE.Color(), uEmb: new THREE.Color(), uShine: new THREE.Color() }) : null; if (lite) { Real.clothDye(this, lite); dye.armor = dye.leather = null; }
    Real.names(this).forEach((n) => { const op = Real.OPEN(n), hs = op ? Self.style(this, n) : 0; Real.put(this, n, Real.material(this, Real.OPEN(n) ? { ...dye, glow: null, open: true, bald: true } : lite && n[0] === 'b' ? { ...dye, lite, gain: 1 } : { ...dye, gain: /^(b_|h)(mage|void|ranger|rogue|vo|mg|rg|ro)/.test(n) ? 1 : 0 })); if (op) Hair.wear(this, hs, n, dye.hair); });
    if (!Real.set(this)) collar(this, kind === 'ranger' || MG ? team.clone() : Real.lin(kind === 'raider' ? 0x5a4130 : 0x534b45));
    const cp = Real.capeOf ? Real.capeOf(this, CAPE[kind]) : CAPE[kind]; if (!cp) { this.capeC = {}; return; } const [w, h, off, o] = cp; cloak(this, up, w, h, off, o, team, Real.lin(MG ? el : Pieces.color(this.look, 'edge') ?? (sk && sk.gold != null ? sk.gold : 0xa98444)));
  };
  // what the menu fetches: first what you wear yourself, then what everybody else may come in
  if (Real.on) addEventListener('load', () => setTimeout(() => { const l = Look.parse(Purse.look), me = []; try { me.push(...Real.names({ wids: G.playerWeapons || ['gsword', 'sns'], look: l })); } catch (e) { } const arms = ['gsword', 'sns', 'shield', 'spear', 'hatchet', 'hatchetH', 'gaxe', 'gaxeH', 'hammer', 'musket', 'fire', 'pot'].map(n => 'w_' + n), all = ['knight', 'raider', 'ranger', 'mage', 'void'].flatMap(k => ['m', 'f'].map(x => `b_${k}_${x}`)), heads = Object.values(HEAD).flat().filter(n => !n.startsWith('hro')); Real.ahead([...new Set([...me, ...arms, ...all, ...heads])]); }, 2500));
  const old = Fighter.prototype.buildOutfit; Fighter.prototype.buildOutfit = function (kit) { const k = Real.on && this.look && Real.set(this) ? 'knight' : OUTFIT[Real.main(this)] || 'knight'; if (!Real.on || !KIND[k] || this.beast) return old.call(this, kit); this.outfit = k; return this.buildReal(kit, k); };
}
