'use strict';
// ================= the realistic characters: whole bodies with real cloth, leather and steel on them (models/, made with Tools/ModelMaker) =================
// One body and one head per fighter, each a single mesh on the same joints as always (human.js), so every move, weapon and effect works as before.
// What is team cloth, skin or hair is marked in a small picture of its own (_k) and dyed here; skins color the metal and the leather.
const Real = (() => {
  const on = typeof Gfx !== 'undefined' && Gfx.real, V = 12, files = {}, WAIT = new Set();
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
  // the skin of the neck runs out in loose flaps over the armor: what lies under or outside the collar (below) is taken off; braids and helmets stay
  const skinAt = (k) => { const c = document.createElement('canvas'), w = c.width = c.height = 256, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(k.image, 0, 0, w, w); const d = x.getImageData(0, 0, w, w).data; return (u, v) => d[(Math.min(255, Math.max(0, v * w | 0)) * w + Math.min(255, Math.max(0, u * w | 0))) * 4 + 1] > 60; };
  function neck(g, name, skin) {
    const p = g.attributes.position, u = g.attributes.uv, I = g.index.array, bare = /^h(sn|gs)/.test(name), off = new Uint8Array(p.count);
    // off: 1 = under the collar, 2 = a flap standing out around it (one such corner is enough)
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z - 0.015); if (name[0] === 'b') { off[i] = y > 1.625 && z < 0 && Math.abs(x) < 0.18 && r > 0.07 ? 2 : 0; continue; }
      const mine = bare ? r < 0.14 && z < 0.07 : skin(u.getX(i), u.getY(i)); off[i] = !mine ? 0 : (y < 1.688 && r > 0.086) || (y < 1.75 && z < 0.045 && r > 0.094) ? 2 : y < 1.688 ? 1 : 0; }
    const J = []; for (let i = 0; i < I.length; i += 3) { const a = off[I[i]], b = off[I[i + 1]], c = off[I[i + 2]]; if ((a && b && c) || a === 2 || b === 2 || c === 2) continue; J.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(new THREE.BufferAttribute(new I.constructor(J), 1));
  }
  // the coat hangs right beside the hand, and some of its edge was tied to the forearm: a raised arm drew it out into long black strips. What lies away from the arm belongs to the hips and thighs again;
  // a triangle still stretched between the two is taken off
  const HANG = [[0.45, 1.04, 0.08], [0.35, 1.29, 0], [0.53, 0.89, 0.13]]; // hand, elbow, fingertips as the model is made
  function sleeve(g) {
    const p = g.attributes.position, S = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, D = Human.D.bones, I = g.index.array, arm = D.map(n => /farm|hand|uarm/.test(n)), leg = D.map(n => /hips|thigh|shin/.test(n)), hips = D.indexOf('hips'), side = [D.indexOf('thighL'), D.indexOf('thighR')], A = new Float32Array(p.count), L = new Float32Array(p.count);
    const far = (x, y, z, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t); };
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i); if (y > 1.2) continue; let a = 0, l = 0; for (let k = i * 4; k < i * 4 + 4; k++) { if (arm[S[k]]) a += W[k]; else if (leg[S[k]]) l += W[k]; }
      if (a > 0) { const x = p.getX(i), z = p.getZ(i), d = Math.min(far(Math.abs(x), y, z, HANG[0], HANG[1]), far(Math.abs(x), y, z, HANG[0], HANG[2])); // (the glove's own cuff is up to 9 cm out)
        if (d > (l > 25 ? 0.075 : 0.1)) { let best = -1; for (let k = i * 4; k < i * 4 + 4; k++) if (arm[S[k]]) { if (best < 0) best = k; else W[k] = 0; } W[best] = a; S[best] = y < 0.98 ? side[x > 0 ? 0 : 1] : hips; l += a; a = 0; } }
      A[i] = a / 255; L[i] = l / 255;
    }
    const J = []; for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (Math.max(A[a], A[b], A[c]) > 0.35 && Math.max(L[a], L[b], L[c]) > 0.35) continue; J.push(a, b, c); }
    g.setIndex(new THREE.BufferAttribute(new I.constructor(J), 1));
  }
  // -> { geo: [near, far], c, n, m, k } once it is there; asked for twice, loaded once
  function load(name) {
    if (files[name]) return files[name].wait; const e = files[name] = { ready: null }, get = (tries) => Promise.all([fetch(`models/${name}.bin?v=${V}`).then(r => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); }), ...['c', 'n', 'm', 'k'].map((s, i) => tex(`models/${name}_${s}.webp?v=${V}`, i === 0))]).catch(x => { if (tries > 0) return new Promise(r => setTimeout(r, 900)).then(() => get(tries - 1)); throw x; });
    // (one that comes while people are fighting is made ready in small bites, a picture apart, so nobody feels it: warm.js)
    const rest = () => (G.state === 'fight' && typeof Warm !== 'undefined' ? Warm.soon() : null);
    return (e.wait = get(3).then(async ([b, c, n, m, k]) => { for (const t of [c, n, m, k]) if (rest()) await Warm.soon(t); const dv = new DataView(b), raw = new Uint8Array(b), [g, q] = mesh(dv, raw, 8); await rest(); const [g2] = mesh(dv, raw, q); await rest(); if (name === 'w_gsword') { point(g); point(g2); } if (SLIM[name]) { slim(g, SLIM[name]); slim(g2, SLIM[name]); } if (/^(h|b_mage)/.test(name)) { const sk = skinAt(k); neck(g, name, sk); await rest(); neck(g2, name, sk); } if (/^[bs]_/.test(name)) { await rest(); sleeve(g); await rest(); sleeve(g2); } return (e.ready = { geo: [g, g2], c, n, m, k }); }));
  }
  // ---- the material: color, normals, shade, smoothness, metal; the marked places take their dye ----
  const WHITE = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })(), BLACK = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })(), FLAT = (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  function material(f, d) { // d: { team, tone, hair, armor, leather: linear colors or null }
    const m = new THREE.MeshStandardMaterial({ map: WHITE, normalMap: FLAT, roughnessMap: WHITE, metalnessMap: WHITE, roughness: 1, metalness: 1, envMapIntensity: 1 }); m.normalScale.set(1, -1);
    const U = m.userData.real = { uK: { value: BLACK }, uAO: { value: WHITE }, uTeam: { value: d.team }, uTone: { value: d.tone }, uHair: { value: d.hair }, uArm: { value: d.armor || new THREE.Color(1, 1, 1) }, uLea: { value: d.leather || new THREE.Color(1, 1, 1) }, uDye: { value: new THREE.Vector2(d.armor ? 1 : 0, d.leather ? 1 : 0) }, uGlow: { value: d.glow || new THREE.Color(0, 0, 0) }, uSet: { value: d.glow ? 1 : 0 } };
    m.userData.paint = { v: new THREE.Vector4(0, 1, 1, 1) }; // (paint.js leaves it alone, poise.js puts its waves on top)
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform sampler2D uK, uAO; uniform vec3 uTeam, uTone, uHair, uArm, uLea; uniform vec2 uDye; uniform vec3 uGlow; uniform float uSet;\nvoid main() {')
        .replace('#include <map_fragment>', `#include <map_fragment>
 vec3 rk = texture2D(uK, vUv).rgb, ra = texture2D(uAO, vUv).rgb; vec3 rg = uGlow * rk.r * uSet; rk *= 1.0 - uSet; { vec3 c0 = diffuseColor.rgb; float l0 = dot(c0, vec3(0.3, 0.59, 0.11));
   vec3 c1 = mix(c0, mix(c0, uArm * min(l0 * 2.6, 1.3), 0.8), uDye.x * ra.b * (1.0 - rk.r)); float br = (1.0 - ra.b) * (1.0 - max(rk.r, max(rk.g, rk.b))) * smoothstep(0.10, 0.35, (c0.r - c0.b) / max(c0.r, 0.001)); c1 = mix(c1, uLea * min(l0 * 9.0, 1.6), uDye.y * br * 0.75);
   c1 = mix(c1, uTeam * clamp(l0 * 9.0, 0.10, 1.7), rk.r); c1 *= 1.0 + ra.b * 1.1 * (1.0 - uDye.x); c1 = mix(c1, pow(c0, vec3(0.88)) * uTone * 1.22, rk.g); c1 = mix(c1, uHair * clamp(l0 * 9.0, 0.1, 3.0), rk.b); diffuseColor.rgb = c1; }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += rg;') // (a skin's glowing seams and eyes)
        .replace('#include <aomap_fragment>', ` { float ao = mix(ra.r, 1.0, rk.g * 0.55); reflectedLight.indirectDiffuse *= 1.0 + rk.g * 0.7; reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= 0.55 + 0.45 * ao; float nv = saturate(dot(geometry.normal, geometry.viewDir)); reflectedLight.indirectSpecular *= saturate(pow(nv + ao, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + ao) * ao; }`)
        .replace('#include <output_fragment>', ` { float pr = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); vec3 pu = inverseTransformDirection(normal, viewMatrix); outgoingLight += (diffuseColor.rgb * 0.5 + 0.04) * vec3(0.75, 0.84, 1.0) * (pr * pr * pr * pr * 0.40 * (0.5 + 0.5 * pu.y)); }\n#include <output_fragment>`); };
    m.customProgramCacheKey = () => 'real4'; f.mats.push(m); if (f.fxMats && !f.fxMats.includes(m)) f.fxMats.push(m); return m;
  }
  function dress(m, e) { m.map = e.c; m.normalMap = e.n; m.roughnessMap = m.metalnessMap = e.m; m.userData.real.uK.value = e.k; m.userData.real.uAO.value = e.m; }
  // ---- one model onto a fighter's joints; it appears when it has come down the line ----
  const EMPTY = new THREE.BufferGeometry(); EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); EMPTY.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.4);
  const STAND = new THREE.MeshStandardMaterial({ color: 0x08090c, roughness: 0.65, metalness: 0 }); STAND.envMapIntensity = 0.35;
  function put(f, name, m) {
    f.skins = f.skins || [[], []]; const pair = [0, 1].map(i => { const q = new THREE.SkinnedMesh(EMPTY, m); q.castShadow = q.receiveShadow = true; q.bind(f.skel, new THREE.Matrix4()); q.layers.mask = i ? 0 : 1; q.visible = false; f.group.add(q); f.skins[i].push(q); return q; }); f._near = undefined;
    const go = (e) => { m.color.setHex(0xffffff); m.metalness = m.roughness = 1; dress(m, e); pair.forEach((q, i) => { q.material = m; q.geometry = e.geo[i]; q.visible = true; }); };
    if (files[name] && files[name].ready) { go(files[name].ready); return pair; }
    // (never invisible: until the files are there, an armor of the same sort that is already here stands in; with none, a plain dark figure)
    const like = Object.keys(files).find(n => files[n].ready && n[0] === name[0] && (name[0] === 'h' || n.slice(-1) === name.slice(-1))); if (like && 'bsh'.includes(name[0])) { go(files[like].ready); load(name).then(go, () => {}); return pair; }
    const part = name[0] === 'h' ? 'plainH' : 'plain'; pair.forEach((q, i) => { q.geometry = Human.piece(part + (f.look.body ? 'F' : ''), [[part === 'plainH' ? (v) => v.r[1] - 1.66 : () => 1, () => 0.012, Human.flat(1)]], f.look.body === 1)[i]; q.material = STAND; q.visible = true; });
    load(name).then(go, () => {});
    return pair;
  }
  // ---- fetched quietly ahead of time, one file after another, while nothing is being played (only into the browser's own store) ----
  let busy = false; async function ahead(names) {
    if (!on || busy || (navigator.connection && navigator.connection.saveData)) return; busy = true;
    for (const n of names) for (const s of ['.bin', '_c.webp', '_n.webp', '_m.webp', '_k.webp']) { if (files[n]) break; while (G.state === 'fight') await new Promise(r => setTimeout(r, 4000)); try { await (await fetch(`models/${n}${s}?v=${V}`, { priority: 'low' })).arrayBuffer(); } catch (e) { busy = false; return; } }
    busy = false;
  }
  return { on, V, load, ahead, material, dress, put, lin, files, has: (n) => !!(files[n] && files[n].ready) };
})();

// ---------- the weapons: real steel and wood in place of the painted pieces, in the same spot (Paint.part hangs them up) ----------
if (Real.on) {
  const ARMS = {}; Real.arms = (list) => { for (const n of list) ARMS[n] = 1; }; Real.arms(['gsword', 'sns', 'shield', 'spear', 'hatchet', 'hatchetH', 'gaxe', 'gaxeH', 'hammer', 'musket', 'fire', 'pot']);
  const old = Paint.part; Paint.part = function (f, names, mat, joint, flip) {
    const out = old.call(this, f, names, mat, joint, flip), n = names; if (typeof n !== 'string' || !ARMS[n] || flip || !f.look) return out;
    const sk = f.look.skin !== 'std' ? SKINS[f.look.skin] : null, mm = f.realArms || (f.realArms = {}), white = new THREE.Color(1, 1, 1);
    const m = mm[n] || (mm[n] = Real.material(f, { team: Real.wool(TEAM_COLORS[f.team]), tone: white, hair: white, armor: sk ? Real.lin(sk.steel || sk.armor) : null, leather: sk ? Real.lin(sk.leather) : null }));
    const go = (e) => { if (m.map !== e.c) Real.dress(m, e); out.forEach((q, i) => { q.geometry = e.geo[i]; q.material = m; }); };
    const e = Real.files['w_' + n]; if (e && e.ready) go(e.ready); else Real.load('w_' + n).then(go, () => {}); return out;
  };
}

// ---------- outfits: which body, which head ----------
{
  const TONE0 = Real.lin(0xc69472), KIND = { knight: 1, raider: 1, ranger: 1, mage: 1, rogue: 1 };
  const HEAD = { gsword: ['hgs_m'], sns: ['hsn_m'], spear: ['hsp_m', 'hsp_f'], void: ['hvo_m'], raider: ['hrd_m', 'hrd_f'], ranger: ['hrg_m', 'hrg_f'], mage: ['hmg_m', 'hmg_f'], rogue: ['hro_m', 'hro_f'], knight: ['hsp_m', 'hsp_f'] };
  // the two team colors as dyed wool: deep, a little worn, still told apart at once
  const wool = Real.wool = (tc) => { const c = Real.lin(tc), h = {}; c.getHSL(h); return c.setHSL(h.h, Math.min(h.s, 0.72), Math.min(h.l, 0.27)); };
  // the shop's skins that are a whole armor of their own, helmet and all: skin -> which bodies there are (models/s_<skin>_<m|f>)
  Real.sets = { ember: 'mf', night: 'mf', venom: 'mf', oath: 'mf', thorn: 'mf', rose: 'mf', papaya: 'mf', ghost: 'mf', frost: 'mf', tide: 'mf' }; Real.set = (f) => { const s = f.look.skin, h = Real.sets[s]; return h ? `s_${s}_${f.look.body === 1 && h.includes('f') ? 'f' : 'm'}` : null; };
  Real.names = (f) => { const full = Real.set(f); if (full) return [full]; const w = f.wids[0], k = OUTFIT[w] || 'knight', fe = f.look.body === 1, h = HEAD[w] || HEAD[k]; return [`b_${k === 'rogue' ? 'ranger' : k}_${fe ? 'f' : 'm'}`, h[fe ? h.length - 1 : 0]]; };
  // ---- the cloak: thick wool with a woven border, in the team's color (models/cloak_*.webp); it hangs and swings as before (cloth.js) ----
  let cloakT = null; const cloakTex = () => cloakT || (cloakT = ['c', 'n'].map((k, i) => { const t = new THREE.TextureLoader().load(`models/cloak_${k}.webp?v=${Real.V}`); t.encoding = i ? THREE.LinearEncoding : THREE.sRGBEncoding; t.anisotropy = 4; return t; }));
  function cloak(f, up, w, h, off, o, team, trim) {
    const [c, n] = cloakTex(), m = new THREE.MeshStandardMaterial({ map: c, normalMap: n, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 }); m.normalScale.set(0.9, 0.9);
    m.userData.paint = { v: new THREE.Vector4(0, 1, 1, 1) }; const U = { uTeam: { value: team }, uTrim: { value: trim } };
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 uTeam, uTrim;\nvoid main() {').replace('#include <map_fragment>', `#include <map_fragment>
 { vec3 c0 = diffuseColor.rgb; float l0 = dot(c0, vec3(0.3, 0.59, 0.11)), g = smoothstep(0.35, 0.65, (c0.r - c0.b) / max(c0.r, 0.001)); diffuseColor.rgb = mix(uTeam * clamp(l0 * 3.4, 0.10, 1.6), uTrim * clamp(l0 * 4.0, 0.1, 1.8), g); if (!gl_FrontFacing) diffuseColor.rgb *= 0.55; }`); };
    m.customProgramCacheKey = () => 'cloak1'; f.mats.push(m); f.fxMats.push(m);
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 10, 14).translate(0, -h / 2, 0), m); f.capeC = { w, off, x: 0.17, y: 1.66, drop: 0.035, z: 0.125 + off, side: 0.098 + off, wrap: 1.1, ...o };
    cape.castShadow = true; cape.frustumCulled = false; up.add(cape); f.cape = cape; const q = cape.geometry.attributes.position; f.capeX = []; f.capeY = []; for (let i = 0; i < q.count; i++) { f.capeX.push(q.getX(i)); f.capeY.push(q.getY(i)); }
  }
  // ---- the collar: cloth wound around the neck, tucked into the armor. The skin of the neck ends in a torn edge there, seen as soon as the back bends (user, 2026-12-24)
  //   rings from the bottom up: height, half width, half depth, middle (front +), how much it follows the head
  const RINGS = [[1.585, 0.1, 0.084, 0.0, 0], [1.62, 0.107, 0.095, 0.002, 0.03], [1.645, 0.104, 0.098, 0.006, 0.08], [1.662, 0.1, 0.098, 0.01, 0.14], [1.678, 0.092, 0.092, 0.013, 0.2], [1.694, 0.093, 0.093, 0.016, 0.28], [1.71, 0.088, 0.089, 0.019, 0.38], [1.724, 0.085, 0.087, 0.021, 0.46], [1.734, 0.079, 0.081, 0.022, 0.52], [1.73, 0.07, 0.072, 0.022, 0.52], [1.7, 0.066, 0.068, 0.018, 0.34]], collars = {};
  function collarGeo(fe) {
    if (collars[fe]) return collars[fe]; const n = 28, P = [], U = [], SI = [], SW = [], I = [], iC = Human.D.bones.indexOf('chest'), iH = Human.D.bones.indexOf('head'), s = fe ? 0.92 : 1;
    RINGS.forEach(([y, rx, rz, z0, h], r) => { for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = Math.cos(a), q = Math.sin(a), wind = r > 1 && r < 9 ? 1 + 0.035 * Math.sin(a * 2 + r * 1.9) + 0.02 * Math.sin(a * 5 + r * 2.7) : 1; P.push(q * rx * s * wind, y - (r > 1 ? 0.012 * c : 0) + (r > 1 && r < 9 ? 0.004 * Math.sin(a * 3 + r) : 0), z0 + c * rz * s * wind + 0.035 * h); U.push(i / n * 5, r * 0.22); SI.push(iC, iH, 0, 0); SW.push(1 - h, h, 0, 0); if (i < n && r < RINGS.length - 1) { const o = r * (n + 1) + i; I.push(o, o + 1, o + n + 1, o + 1, o + n + 2, o + n + 1); } } });
    const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.computeVertexNormals();
    { const N = g.attributes.normal; for (let r = 0; r < RINGS.length; r++) { const a = r * (n + 1), b = a + n, v = [0, 1, 2].map(k => N.array[a * 3 + k] + N.array[b * 3 + k]), l = Math.hypot(...v) || 1; for (const i of [a, b]) N.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); } } // (no seam at the front)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.4); return (collars[fe] = g);
  }
  function collar(f, color) {
    const m = new THREE.MeshStandardMaterial({ map: Tex.cloth(), bumpMap: Tex.cloth(), bumpScale: 0.0016, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.5 }); m.color.copy(color); f.mats.push(m); f.fxMats.push(m);
    const g = collarGeo(f.look.body === 1 ? 1 : 0); [0, 1].forEach(i => { const q = new THREE.SkinnedMesh(g, m); q.castShadow = q.receiveShadow = true; q.bind(f.skel, new THREE.Matrix4()); q.layers.mask = i ? 0 : 1; f.group.add(q); f.skins[i].push(q); }); f._near = undefined;
  }
  const CAPE = { knight: [0.5, 1.08, 0.075, { x: 0.18, y: 1.665 }], raider: [0.44, 0.86, 0.1, { y: 1.56, z: 0.2, side: 0.15 }], ranger: [0.44, 0.92, 0.07, { y: 1.645 }], mage: [0.46, 1.0, 0.07, { y: 1.65 }], rogue: [0.42, 0.74, 0.07, { y: 1.645 }] };
  Fighter.prototype.buildReal = function (kit, kind) {
    const { body, up, tc, leather, armor, cloth, cloth2, skin } = kit, main = this.wids[0], KN = kind === 'knight', MG = kind === 'mage', sk = this.look.skin !== 'std' ? SKINS[this.look.skin] : null;
    Human.joints(this, body, up); this.fxMats = [cloth, cloth2, armor, skin, leather]; this.foreOut = KN ? 0.034 : 0.01; this.legR3 = [0.15, 0.12, 0.1]; this.skirt = null;
    const el = sk ? sk.fx : ELEMENT[main] || ELEMENT[this.wids.find(w => ELEMENT[w])] || 0xd8b25a; if (MG) this.trimC = el;
    const team = wool(tc), tone = Real.lin(TONES[this.look.tone]); tone.r /= TONE0.r; tone.g /= TONE0.g; tone.b /= TONE0.b;
    const dye = { team, tone, hair: Real.lin(HAIRS[this.look.hair]), armor: sk && sk.armor != null ? Real.lin(sk.armor) : null, leather: sk && sk.leather != null ? Real.lin(sk.leather) : null };
    if (Real.set(this)) { const g = Real.lin(sk.fx).multiplyScalar(1.7); dye.armor = dye.leather = null; dye.glow = g; kind = 'knight'; }
    Real.names(this).forEach((n) => Real.put(this, n, Real.material(this, dye)));
    if (!Real.set(this)) collar(this, kind === 'ranger' || MG ? team.clone() : Real.lin(kind === 'raider' ? 0x5a4130 : 0x534b45));
    const [w, h, off, o] = CAPE[kind]; cloak(this, up, w, h, off, o, team, Real.lin(MG ? el : sk && sk.gold != null ? sk.gold : 0xa98444));
  };
  // what the menu fetches: first what you wear yourself, then what everybody else may come in
  if (Real.on) addEventListener('load', () => setTimeout(() => { const l = Look.parse(Purse.look), me = []; try { me.push(...Real.names({ wids: G.playerWeapons || ['gsword', 'sns'], look: l })); } catch (e) { } const arms = ['gsword', 'sns', 'shield', 'spear', 'hatchet', 'hatchetH', 'gaxe', 'gaxeH', 'hammer', 'musket', 'fire', 'pot'].map(n => 'w_' + n), all = ['knight', 'raider', 'ranger', 'mage'].flatMap(k => ['m', 'f'].map(x => `b_${k}_${x}`)), heads = Object.values(HEAD).flat().filter(n => !n.startsWith('hro')); Real.ahead([...new Set([...me, ...arms, ...all, ...heads])]); }, 2500));
  const old = Fighter.prototype.buildOutfit; Fighter.prototype.buildOutfit = function (kit) { const k = OUTFIT[this.wids[0]] || 'knight'; if (!Real.on || !KIND[k] || this.beast) return old.call(this, kit); this.outfit = k; return this.buildReal(kit, k); };
}
