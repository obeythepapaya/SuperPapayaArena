'use strict';
// ================= the painted look: light from above with violet shade under it, broad brush strokes, bright edges =================
// Two halves. Paint.on(material) gives any ordinary material of the game that look. Paint.part(...) hangs a finished piece on a joint (a greatsword,
// a helmet, a shoulder: js/paintdata.js): steel, gold, leather and gems are ONE mesh with one material, so a whole helmet is a single draw call.
const Paint = (() => {
  const IDS = ['armor', 'gold', 'steel', 'leather', 'dark', 'team', 'gem', 'rune', 'mail', 'wood', 'brew', 'iron', 'ember', 'team2', 'white', 'trim',
    'stone', 'trimst', 'clay', 'leaf', 'bark', 'bronze', 'bronze2', 'rock', 'snow', 'pine', 'snowy']; // (from stone on: the places, js/mapdata.js; snowy = the tops of the pines)
  // how each paint takes the light: how much of a metal, how rough
  const SURF = [[0.42, 0.4], [0.5, 0.34], [0.5, 0.3], [0, 0.8], [0, 0.9], [0, 0.85], [0.1, 0.12], [0, 1], [0.3, 0.6], [0, 0.75], [0.05, 0.1], [0.45, 0.42], [0, 1], [0, 0.85], [0, 0.9], [0.35, 0.4],
    [0, 0.9], [0, 0.88], [0, 0.72], [0, 0.8], [0, 0.9], [0.5, 0.38], [0.45, 0.46], [0, 0.92], [0, 0.7], [0, 0.9], [0, 0.85]];
  const geos = {}, load = (key) => {
    // (every number is the step from the one before, low bytes first, then the high ones)
    const here = PAINT_DATA[key] ? 6000 : 2000, raw = Uint8Array.from(atob(PAINT_DATA[key] || MAP_DATA[key]), c => c.charCodeAt(0)), dv = new DataView(raw.buffer), n = dv.getUint32(0, true), t = dv.getUint32(4, true), P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Uint8Array(n * 4), I = new Uint16Array(t); let o = 8;
    const wide = (n, to) => { for (let i = 0, v = 0; i < n; i++) { v = (v + raw[o + i] + raw[o + n + i] * 256) & 65535; to(i, v); } o += n * 2; }; for (let k = 0; k < 3; k++) wide(n, (i, v) => { P[i * 3 + k] = (v > 32767 ? v - 65536 : v) / here; });
    for (let k = 0; k < 3; k++) for (let i = 0, v = 0; i < n; i++) { v = (v + raw[o++]) & 255; N[i * 3 + k] = (v > 127 ? v - 256 : v) / 127; } for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) K[i * 4 + k] = raw[o++]; wide(t, (i, v) => { I[i] = v; });
    return { P, N, K, I };
  };
  // several parts as one, and the mirror image for the other side; made once and shared by everybody
  function geo(names, far, flip) {
    const key = names + (far ? '_f' : '') + (flip ? '_m' : ''); if (geos[key]) return geos[key];
    const L = names.split('+').map(k => load(k + (far ? '_f' : ''))), n = L.reduce((a, q) => a + q.P.length / 3, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Uint8Array(n * 4), I = []; let b = 0;
    for (const q of L) { P.set(q.P, b * 3); N.set(q.N, b * 3); K.set(q.K, b * 4); for (let i = 0; i < q.I.length; i += 3) I.push(q.I[i] + b, q.I[i + (flip ? 2 : 1)] + b, q.I[i + (flip ? 1 : 2)] + b); b += q.P.length / 3; }
    if (flip) for (let i = 0; i < n * 3; i += 3) { P[i] = -P[i]; N[i] = -N[i]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('paintK', new THREE.BufferAttribute(K, 4)); g.setIndex(I); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.keep = true; return (geos[key] = g);
  }
  // soft blotches with a hint of strokes, the same at every edge so that it can be laid side by side
  let brushT = null; const brush = () => {
    if (brushT) return brushT; const S = 128, H = new Float32Array(S * S), cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), d = g.createImageData(S, S); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 420; i++) { const x = rnd() * S, y = rnd() * S, a = 0.9 + (rnd() - 0.5) * 0.9, l = 9 + rnd() * 20, w = 3 + rnd() * 6, v = (rnd() - 0.5) * 0.5, c = Math.cos(a), s = Math.sin(a), R = Math.ceil(l + 3); for (let q = -R; q <= R; q++) for (let p = -R; p <= R; p++) { const u = (p * c + q * s) / l, z = (-p * s + q * c) / w, k = 1 - u * u - z * z; if (k <= 0) continue; const j = ((Math.floor(y + q) % S + S) % S) * S + ((Math.floor(x + p) % S + S) % S); H[j] += v * Math.min(1, k * 2.4); } }
    let m = 0; for (const v of H) m += v * v; m = Math.sqrt(m / H.length); for (let i = 0; i < H.length; i++) { const v = clamp(128 + H[i] / m * 46, 0, 255); d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; } g.putImageData(d, 0, 0);
    brushT = new THREE.CanvasTexture(cv); brushT.wrapS = brushT.wrapT = THREE.RepeatWrapping; return brushT;
  };
  const HEAD = 'varying vec3 vPB; uniform sampler2D uBrush; uniform vec4 uPaint;\n';
  // (uPaint: strength of the strokes, size of the strokes, strength of the shade, strength of the bright edges)
  const BODY = `
 { vec3 pUp = inverseTransformDirection(normal, viewMatrix); float br = texture2D(uBrush, vPB.xy * uPaint.y + vPB.zz * vec2(0.73, 0.41) * uPaint.y).r - 0.5;
   float pf = 0.5 + pUp.y * 0.34 + br * uPaint.x; vec3 sh = mix(vec3(0.36, 0.38, 0.66), vec3(1.0), smoothstep(0.10, 0.58, pf)); sh = mix(sh, vec3(1.45, 1.36, 1.14), smoothstep(0.62, 1.0, pf));
   diffuseColor.rgb *= mix(vec3(1.0), sh, uPaint.z) * (1.0 - 0.42 * smoothstep(0.3, 0.5, metalnessFactor) * smoothstep(-0.25, 0.55, br * 0.9 - pUp.y)); }`; // (metal turns dark towards the ground)
  const END = `
 { float pr = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); vec3 pu = inverseTransformDirection(normal, viewMatrix); float ps = smoothstep(0.80, 0.965, dot(normal, vec3(-0.352, 0.624, 0.697))) * smoothstep(0.3, 0.5, metalnessFactor); outgoingLight += (diffuseColor.rgb * 0.9 + 0.10) * ps * 0.5; outgoingLight += diffuseColor.rgb * vec3(0.05, 0.05, 0.09) + vec3(0.46, 0.62, 0.92) * (pr * pr * pr * 0.13 * (0.55 + 0.45 * pu.y)); }
#include <output_fragment>`;
  // (moss creeps up from the floor, in patches)
  const MOSS = `
 { float ms = texture2D(uBrush, vPB.xz * 0.045 + vPB.y * 0.03).r + br * 0.16; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.20, 0.035) * (0.9 + br * 0.6), MOSS * smoothstep(0.54, 0.72, ms) * (1.0 - smoothstep(0.0, 1.5, vPB.y))); }`.replace('{ float ms', '{ float br = texture2D(uBrush, vPB.xy * uPaint.y + vPB.zz * vec2(0.73, 0.41) * uPaint.y).r - 0.5; float ms');
  function patch(s, m) {
    const o = m.userData.paint; s.uniforms.uBrush = { value: brush() }; s.uniforms.uPaint = { value: o.v };
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vPB;' + (o.pal ? ' attribute vec4 paintK; varying vec3 vPK;' : '') + '\nvoid main() {\n vPB = position;' + (o.world ? '\n { vec4 wp = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n wp = instanceMatrix * wp;\n#endif\n vPB = (modelMatrix * wp).xyz; }' : '') + (o.pal ? ' vPK = vec3(paintK.x, paintK.y / 255.0, paintK.z / 255.0);' : ''));
    let f = s.fragmentShader.replace('void main() {', HEAD + (o.pal ? `varying vec3 vPK; uniform vec3 uPal[${IDS.length}]; uniform vec2 uSurf[${IDS.length}];\n` : '') + 'void main() {').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + BODY + (o.moss ? MOSS.replace('MOSS', o.moss.toFixed(2)) : '')); if (!o.world) f = f.replace('#include <output_fragment>', END);
    if (o.pal) { s.uniforms.uPal = { value: o.pal }; s.uniforms.uSurf = { value: o.surf };
      f = f.replace('#include <color_fragment>', `int pk = int(vPK.x + 0.5); vec3 pc = uPal[pk]; float glowK = pk == 7 || pk == 12 ? 1.0 : 0.0; { float ao = smoothstep(0.15, 0.95, vPK.y); pc *= mix(vec3(0.17, 0.17, 0.34), vec3(1.0), ao); pc = mix(pc, uPal[pk] * 1.35 + vec3(0.20, 0.18, 0.15), step(0.5, vPK.z) * uPaint.w); } diffuseColor.rgb *= pc;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uSurf[pk].y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uSurf[pk].x;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uPal[pk] * glowK * 1.7;'); }
    s.fragmentShader = f;
  }
  // an ordinary material, painted (a grit or rage effect may wrap itself around this later: poise.js)
  function on(m, o) { o = o || {}; m.userData.paint = { v: new THREE.Vector4(o.stroke ?? 0.34, o.size ?? 2.3, o.shade ?? 1, o.edge ?? 1) }; m.onBeforeCompile = (s) => patch(s, m); m.customProgramCacheKey = () => 'paint'; m.needsUpdate = true; return m; }
  // the same for the places: the strokes lie in the world, so they never repeat from one block to the next
  function world(m, o) { o = o || {}; on(m, { stroke: 0.42, size: 0.33, shade: 0.9, ...o }); m.userData.paint.world = true; m.userData.paint.moss = o.moss || 0; const k = 'paintW' + (o.moss || 0); m.customProgramCacheKey = () => k; return m; }
  // the one material of all the finished pieces of a place, and many copies of a piece in one draw: list as in many()
  const LAND = { stone: 0xa8763f, trimst: 0xc4935a, clay: 0xc4602a, leaf: 0x3f8a2c, bark: 0x5e3c26, bronze: 0xb8742a, bronze2: 0x7c4420, rock: 0x8d8478, snow: 0xeef4ff, pine: 0x2f6a3c, snowy: 0x2f6a3c, iron: 0x3c3a4c, ember: 0xff7a1c, white: 0xf6ead0, gold: 0xf2a01c, wood: 0x8a5228, dark: 0x2a1c26 };
  function place(colors, o) { o = o || {}; const m = kit({ mats: [] }, { ...LAND, ...colors }), p = m.userData.paint; p.world = true; p.moss = o.moss || 0; p.v.set(o.stroke ?? 0.42, o.size ?? 0.33, 0.9, o.edge ?? 0.55); m.envMapIntensity = 0.3; const k = 'paintkitW' + p.moss; m.customProgramCacheKey = () => k; return m; }
  // air = only for the eye: shots and the camera pass through
  function prop(root, name, mat, list, cast, air) { const q = many(root, geo(name, false), mat, list, cast); if (air) q.userData.air = true; return q; }
  // the one material of all the finished pieces of a fighter. colors: { armor: 0x.., gold: .. }
  function kit(f, colors) {
    const pal = IDS.map(k => new THREE.Color(colors[k] ?? 0x808080).convertSRGBToLinear()), m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.4, envMapIntensity: 0.6 });
    m.userData.paint = { v: new THREE.Vector4(0.34, 2.3, 1, 1), pal, surf: SURF.map(q => new THREE.Vector2(...q)) }; m.onBeforeCompile = (s) => patch(s, m); m.customProgramCacheKey = () => 'paintkit'; f.mats.push(m); return m;
  }
  // a finished piece on a joint: the fine one near the camera, the light one far away (Human.near)
  function part(f, names, mat, joint, flip) {
    const out = [0, 1].map((far) => { const q = new THREE.Mesh(geo(names, far, flip), mat); q.castShadow = q.receiveShadow = true; q.userData.whole = true; q.layers.mask = far ? 0 : 1; joint.add(q); if (!f.skins) f.skins = [[], []]; f.skins[far].push(q); return q; }); f._near = undefined; return out;
  }
  // the colors of a fighter's painted things: their skin's, or bright steel, warm gold and brown leather
  const PLAIN = { armor: 0x86a9cd, gold: 0xf2a01c, steel: 0xbad5f0, leather: 0x6a3318, dark: 0x1d1826, mail: 0x6a7488, wood: 0x9c6638, brew: 0xe0202c, iron: 0x566273, white: 0xf2ead8 };
  const color = (f, k) => { const s = f.look && f.look.skin !== 'std' && SKINS[f.look.skin]; return s && s[k === 'mail' ? 'armor' : k] != null ? s[k === 'mail' ? 'armor' : k] : PLAIN[k]; };
  function of(f) { // (one for everything on this fighter)
    if (f.paintM) return f.paintM; const c = {}; for (const k in PLAIN) c[k] = color(f, k); const tc = TEAM_COLORS[f.team], q = new THREE.Color(tc); c.team = tc; c.team2 = new THREE.Color(tc).multiplyScalar(0.5).getHex(); c.trim = f.trimC ?? c.gold; c.ember = glowOf(f, 0xff6a1a); c.gem = q.clone().lerp(new THREE.Color(0xffffff), 0.12).getHex(); c.rune = glowOf(f, 0x58c8ff);
    const m = f.paintM = kit(f, c); if (f.fxMats && !f.fxMats.includes(m)) f.fxMats.push(m); return m;
  }
  // what flies through the air has no owner to ask for colors: one material for all of it; a tint for the poisoned or burning ones
  const flying = {}; function loose(tint, glow) {
    const k = tint + '_' + glow; if (flying[k]) return flying[k]; const m = kit({ mats: [] }, { ...PLAIN, steel: tint || PLAIN.steel, team: 0x8a2f24, team2: 0x4a1a14, gem: 0xf0c060, rune: 0xffffff, trim: PLAIN.gold, ember: 0xff6a1a }); if (glow) { m.emissive.setHex(glow); m.emissiveIntensity = 0.12; } return (flying[k] = m);
  }
  function thrown(names, tint, glow) { const q = new THREE.Mesh(geo(names, false), loose(tint, glow)); q.castShadow = true; return q; }
  // a plain material in one of these paints
  function tint(f, m, k) { m.color.setHex(color(f, k)).convertSRGBToLinear(); m.metalness = SURF[IDS.indexOf(k)][0]; m.roughness = SURF[IDS.indexOf(k)][1]; if (m.metalness) { m.map = m.bumpMap = null; m.envMapIntensity = 0.6; } return m; }
  // everything on a fighter that has no painted look yet gets it (fighter.js, when the model is done)
  function all(f) { for (const m of new Set([...f.mats, ...(f.fxMats || [])])) if (m.isMeshStandardMaterial && !(m.userData.paint && m.userData.paint.v.isVector4)) on(m, m.userData.skinM ? { stroke: 0.16, shade: 0.72 } : null); }
  return { on, world, place, prop, all, of, thrown, part, geo, color, tint, IDS };
})();
