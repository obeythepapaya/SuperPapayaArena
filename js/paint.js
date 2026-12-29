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
  // the same as real things take it: metal is all metal and mirrors the room, leather and wood shine a little where they are worn (gfx.js, user 2026-12-24)
  const REAL = typeof Gfx !== 'undefined' && Gfx.real, SURF_R = [[0.92, 0.36], [1, 0.27], [1, 0.22], [0, 0.58], [0, 0.8], [0, 0.85], [0.1, 0.08], [0, 1], [0.85, 0.5], [0, 0.55], [0.05, 0.07], [0.9, 0.46], [0, 1], [0, 0.85], [0, 0.85], [0.95, 0.33],
    [0, 0.8], [0, 0.74], [0, 0.55], [0, 0.6], [0, 0.9], [0.95, 0.36], [0.9, 0.46], [0, 0.86], [0, 0.6], [0, 0.78], [0, 0.7]];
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
  // (the realistic one: small cushions that thin out upward, never a whole stone in one green)
  const MOSSR = `
 { vec3 mq = abs(inverseTransformDirection(normalize(vNormal), viewMatrix)); vec2 mp = mq.y > 0.7 ? vPB.xz : vec2(mq.x > mq.z ? vPB.z : vPB.x, vPB.y); float m1 = texture2D(uBrush, vPB.xz * 0.05 + vPB.y * 0.05).r, m2 = texture2D(uG1, mp * 0.33).a, m3 = texture2D(uG1, mp * 1.7 + 0.3).a, lo = 1.0 - smoothstep(0.05, 0.55 + 0.9 * m2, vPB.y), mm = smoothstep(0.02, 0.20, m1 * 0.42 + m2 * 0.45 + m3 * 0.40 - 0.80 + 0.20 * lo) * lo * MOSS;
   diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.016, 0.022, 0.007), vec3(0.070, 0.080, 0.022), m3), mm); roughnessFactor = mix(roughnessFactor, 0.95, mm); }`;
  // ---- the realistic look: the grain of the thing itself (Gfx.grains) leans the light, darkens the hollows and changes how smooth it is ----
  const TRI = `uniform sampler2D uG1; uniform sampler2D uG2; uniform vec4 uGr; varying vec3 vPN;
 void tri(sampler2D t, vec3 p, vec3 w, out vec3 g, out vec2 h) { vec4 a = texture2D(t, p.zy), b = texture2D(t, p.xz), c = texture2D(t, p.xy); g = w.x * vec3(0.0, a.g - 0.5, a.r - 0.5) + w.y * vec3(b.r - 0.5, 0.0, b.g - 0.5) + w.z * vec3(c.r - 0.5, c.g - 0.5, 0.0); h = w.x * a.ba + w.y * b.ba + w.z * c.ba; }
 vec3 lean(vec3 sp, vec3 n, vec2 d, float fd) { vec3 x = dFdx(sp), y = dFdy(sp), a = cross(y, n), b = cross(n, x); float e = dot(x, a) * fd; vec3 v = sign(e) * (d.x * a + d.y * b); return normalize(abs(e) * n - v); }
`; // (uGr: size, depth, how much darker in the hollows, how much the smoothness changes)
  const REALW = `
 { vec3 pUp = inverseTransformDirection(normal, viewMatrix), w = pow(abs(pUp), vec3(4.0)); w /= w.x + w.y + w.z; float mt = smoothstep(0.3, 0.6, metalnessFactor); vec3 g, g2; vec2 h, h2; tri(uG1, vPB * uGr.x, w, g, h); tri(uG1, vPB.zxy * uGr.x * 0.23, w.zxy, g2, h2); g += g2.yzx * 0.8; g *= 2.0 * uGr.y * (1.0 - 0.75 * mt);
   float big = texture2D(uG1, vPB.xz * 0.031 + vPB.y * 0.023).a; diffuseColor.rgb *= mix(1.0, (0.62 + 0.76 * h.x) * (0.72 + 0.56 * h2.x) * (0.80 + 0.40 * big), uGr.z * (1.0 - 0.6 * mt)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), 0.10 + 0.16 * h2.y);
   roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.62 + 0.76 * h2.y, uGr.w), 0.06, 1.0); normal = normalize((viewMatrix * vec4(normalize(pUp - (g - dot(g, pUp) * pUp)), 0.0)).xyz); }`;
  const REALF = (pal) => `
 { vec3 w = pow(abs(normalize(vPN)) + 1e-3, vec3(4.0)); w /= w.x + w.y + w.z; float mt = smoothstep(0.3, 0.6, metalnessFactor); vec3 g; vec2 h; ${pal ? 'vec3 g1; vec2 q1; tri(uG1, vPB * 2.3, w, g, h); tri(uG2, vPB * 3.4, w, g1, q1); g = mix(g1, g * 0.55, mt); h = mix(q1, h, mt);' : 'tri(uG1, vPB * uGr.x, w, g, h);'} g *= 2.0 * uGr.y; vec2 dH = vec2(dot(g, dFdx(vPB)), dot(g, dFdy(vPB)));
   normal = lean(-vViewPosition, normal, dH, faceDirection); diffuseColor.rgb *= mix(1.0, 0.66 + 0.68 * h.x, uGr.z * (1.0 - 0.7 * mt)); roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.55 + 0.9 * h.y, uGr.w), 0.06, 1.0); }`;
  const ENDR = `
 { float pr = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); vec3 pu = inverseTransformDirection(normal, viewMatrix); outgoingLight += (diffuseColor.rgb * 0.5 + 0.05) * vec3(0.72, 0.82, 1.0) * (pr * pr * pr * pr * 0.42 * (0.5 + 0.5 * pu.y)); }
#include <output_fragment>`; // (a little light from behind on every edge, so nobody melts into the background)
  // ---- the same with real surfaces (surf.js): uTx = layer, metres per picture, depth of the relief, how much the hollows darken ----
  const SX = REAL && typeof Surf !== 'undefined' && Surf.on, LIT = `
 normal = normalize((viewMatrix * vec4(normalize(pUp - (g - dot(g, pUp) * pUp) * 2.0 * uTx.z), 0.0)).xyz); float big = texture2D(uG1, vPB.xz * 0.031 + vPB.y * 0.023).a; diffuseColor.rgb *= (0.72 + 0.56 * big) * mix(1.0, 0.45 + 1.0 * sc.a, uTx.w); roughnessFactor = clamp(roughnessFactor * (1.16 - 0.34 * sc.a) * (0.86 + 0.28 * big), 0.08, 1.0); }`;
  // snow that lies on top: where it is flat enough and high enough above the valley (SNOW: from which height)
  const SNOW = `
{ vec3 q = inverseTransformDirection(normal, viewMatrix), qf = inverseTransformDirection(normalize(vNormal), viewMatrix); float sb = texture2D(uG1, vPB.xz * 0.09).a, sk = smoothstep(0.62, 0.80, q.y * 0.35 + qf.y * 0.65 + (sb - 0.5) * 0.5) * smoothstep(0.0, 1.0, vPB.y - SNOWH); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.64, 0.70), sk); normal = normalize(mix(normal, normalize(vNormal), sk * 0.7)); roughnessFactor = mix(roughnessFactor, 0.8, sk); }`;
  const SURFW = `
 { vec3 pUp = inverseTransformDirection(normal, viewMatrix), g, sp = vPB / uTx.y; vec4 sc; sTri(sp, dFdx(sp), dFdy(sp), pUp, uTx.x, sc, g); diffuseColor.rgb *= sc.rgb;` + LIT;
  // round: a wall that runs round the middle; its picture runs along with it
  const SURFR = `
 { vec3 pUp = inverseTransformDirection(normal, viewMatrix), g, rd = normalize(vec3(vPB.x, 0.0, vPB.z)), tg = vec3(rd.z, 0.0, -rd.x), sp = vec3(vSu * uRound, vPB.y / uTx.y, length(vPB.xz) / uTx.y); vec4 sc; sTri(sp, dFdx(sp), dFdy(sp), vec3(dot(pUp, tg), pUp.y, dot(pUp, rd)), uTx.x, sc, g); g = tg * g.x + vec3(0.0, g.y, 0.0) + rd * g.z; diffuseColor.rgb *= sc.rgb;` + LIT;
  // the finished pieces: every paint has its own surface, or none
  const SURFK = `
 { vec3 pUp = inverseTransformDirection(normal, viewMatrix), dx = dFdx(vPB), dy = dFdy(vPB); vec2 ly = uLay[pk]; if (ly.x >= 0.0) { vec4 sc; vec3 g; sTri(vPB / ly.y, dx / ly.y, dy / ly.y, pUp, ly.x, sc, g); diffuseColor.rgb *= sc.rgb;` + LIT + `
 else { vec3 w = pow(abs(pUp), vec3(4.0)); w /= w.x + w.y + w.z; vec3 g; vec2 h; tri(uG1, vPB * 1.3, w, g, h); normal = normalize((viewMatrix * vec4(normalize(pUp - (g - dot(g, pUp) * pUp) * 0.35), 0.0)).xyz); diffuseColor.rgb *= 0.75 + 0.5 * h.x; roughnessFactor = clamp(roughnessFactor * (0.75 + 0.5 * h.y), 0.08, 1.0); } }`;
  // the land: up to five surfaces on one spot; where two meet, the higher stones stick out of the lower earth
  const SURFG = `
 { vec3 pUp = inverseTransformDirection(normal, viewMatrix), dx = dFdx(vPB), dy = dFdy(vPB); float W[5] = float[5](max(0.0, 1.0 - vSpl.x - vSpl.y - vSpl.z - vSpl.w), vSpl.x, vSpl.y, vSpl.z, vSpl.w); vec4 C[5]; vec3 D[5]; float top = 0.0;
   for (int i = 0; i < 5; i++) if (W[i] > 0.03) { vec2 ly = uLand[i]; vec4 c; vec3 d; if (i == 3) { sTri(vPB / ly.y, dx / ly.y, dy / ly.y, pUp, ly.x, c, d); vec4 c2; vec3 d2; sTri(vPB.zyx / ly.y * 0.23, dx.zyx / ly.y * 0.23, dy.zyx / ly.y * 0.23, pUp.zyx, ly.x, c2, d2); c.rgb *= 0.45 + 1.1 * c2.a; d += d2.zyx * 1.4; } else { vec2 u = vPB.xz / ly.y; u += 0.05 * sin(vPB.zx * 0.7); vec4 q = textureGrad(uSB, vec3(u, ly.x), dx.xz / ly.y, dy.xz / ly.y); c = vec4(textureGrad(uSA, vec3(u, ly.x), dx.xz / ly.y, dy.xz / ly.y).rgb, q.b); d = vec3(q.r - 0.502, 0.0, q.g - 0.502); } C[i] = c; D[i] = d; W[i] += c.a * 0.55 * smoothstep(0.0, 0.25, W[i]); top = max(top, W[i]); } else W[i] = 0.0;
   vec4 sc = vec4(0.0); vec3 g = vec3(0.0); float sum = 0.0, wet = 0.0; for (int i = 0; i < 5; i++) { float k = max(0.0, W[i] - top + 0.22); if (W[i] <= 0.0 || k <= 0.0) continue; sc += C[i] * k; g += D[i] * k; sum += k; if (i == 2) wet += k; } sc /= sum; g /= sum; wet /= sum; roughnessFactor *= 1.0 - 0.45 * wet; diffuseColor.rgb *= sc.rgb * (1.0 - 0.3 * wet);` + LIT;
  // the floor of the temple (tex/templeA + B, made by dev/style/tfloor.py): one quarter, the rest is its mirror image. A: color of the slab, a = way to the next joint; B: number of the slab, cracks, brass or stone, broken corners.
  // Every slab is cut from another place of the same stone and lies a hair crooked, its edges are worn round, dirt sits in the joints
  const SURFF = `
 { vec3 pUp = inverseTransformDirection(normal, viewMatrix), g; vec2 fs = vec2(vPB.x < 0.0 ? -1.0 : 1.0, vPB.z < 0.0 ? -1.0 : 1.0), fu = abs(vPB.xz) / 38.4, fx = dFdx(vPB.xz), fy = dFdy(vPB.xz), gx = fx * fs / 38.4, gy = fy * fs / 38.4; float fw = max(length(fx), length(fy));
   vec4 fa = textureGrad(uFA, fu, gx, gy), fb = textureGrad(uFB, fu, gx, gy), fi = texelFetch(uFB, ivec2(fu * vec2(textureSize(uFB, 0))), 0); float h1 = fract(sin(fi.r * 255.0 * 12.9898 + fs.x * 1.7 + fs.y * 3.1) * 43758.5453), h2 = fract(h1 * 57.31), h3 = fract(h1 * 91.7), an = h1 * 6.2832; mat2 rt = mat2(cos(an), -sin(an), sin(an), cos(an));
   vec2 su = rt * vPB.xz / uTx.y + vec2(h2, h3), sx = rt * fx / uTx.y, sy = rt * fy / uTx.y; vec4 cA = textureGrad(uSA, vec3(su, uTx.x), sx, sy), cB = textureGrad(uSB, vec3(su, uTx.x), sx, sy), sc = vec4(cA.rgb / uFM, cB.b); vec2 ld = (cB.rg - 0.502) * rt; float gr = texture2D(uG1, vPB.xz * 0.61).a, gb = texture2D(uG1, vPB.xz * 0.047).a;
   float br = smoothstep(0.5 - min(0.3, fw * 12.0), 0.5 + min(0.3, fw * 12.0), fb.b) * (1.0 - smoothstep(0.03, 0.09, fw)), dj = fa.a * 0.32 + ((sc.a - 0.5) * 0.016 + (gr - 0.5) * 0.014) * (1.0 - br), ho = (fb.a * 255.0 - 128.0) * 0.0025 + (gb - 0.42) * 0.5 + (sc.a - 0.5) * 0.05, cd = h2 > 0.42 ? fb.g * 0.08 + (gr - 0.5) * 0.004 : 1.0; g = vec3(ld.x, 0.0, ld.y) * (1.0 - 0.8 * br); g.xz += (vec2(h2, h3) - 0.5) * 0.012;
   if (fw < 0.05) { if (dj < 0.07) { vec2 e = vec2(1.5 / 2048.0, 0.0), q = vec2(textureGrad(uFA, fu + e.xy, gx, gy).a - textureGrad(uFA, fu - e.xy, gx, gy).a, textureGrad(uFA, fu + e.yx, gx, gy).a - textureGrad(uFA, fu - e.yx, gx, gy).a) * fs; g.xz += q / (length(q) + 0.004) * (br > 0.5 ? 0.10 * smoothstep(0.045, 0.0, dj) : 0.42 * smoothstep(0.055, 0.004, dj) * (0.5 + gr)); } if (ho < 0.05 && ho > -0.03) { vec2 q = vec2(dFdx(ho), dFdy(ho)); vec2 w = (q.x * vec2(fx.x, fx.y) + q.y * vec2(fy.x, fy.y)); g.xz += w / (length(w) + 1e-5) * 0.38; } }
   float jw = 0.0105, jo = (1.0 - smoothstep(jw - fw * 0.5, jw + fw * 0.6 + 0.004, dj)) * min(1.0, 0.03 / fw), ck = (1.0 - smoothstep(0.002, 0.006 + fw, cd)) * min(1.0, 0.010 / fw), hl = 1.0 - smoothstep(-0.012, 0.004 + fw, ho), dirt = (1.0 - smoothstep(0.0, 0.05 + 0.20 * gb, dj)) * smoothstep(0.30, 0.65, gr) * (1.0 - br);
   vec3 col = pow(fa.rgb, vec3(2.2)) * mix(vec3(1.0), sc.rgb, 0.85), dk = textureGrad(uSA, vec3(vPB.xz / 2.4, uFD), fx / 2.4, fy / 2.4).rgb; col *= 1.0 - 0.50 * dirt; col = mix(col, dk * 0.30, max(jo, ck * 0.85)); col = mix(col, dk * 0.55, hl); g = mix(g, vec3(ld.x, 0.0, ld.y) * 1.6, hl);
   vec2 mk = texture2D(uMk, vec2(vPB.x, vPB.z) / 76.8 + 0.5).rg; if (mk.x + mk.y > 0.01) { float nz = gr * 0.55 + sc.a * 0.45, b1 = smoothstep(0.62, 0.30, nz + (1.0 - mk.x) * 0.75), b2 = smoothstep(0.95, 0.25, nz * 0.5 + (1.0 - mk.y) * 1.05); col = mix(col, dk * 0.34, b1 * 0.85 * step(0.02, mk.x)); col *= 1.0 - 0.80 * b2 * step(0.02, mk.y); dirt = max(dirt, max(b1, b2)); g += vec3(ld.x, 0.0, ld.y) * b1 * 2.0; br *= 1.0 - 0.6 * max(b1, b2); } // (what the fight has left behind: alive.js)
   metalnessFactor = br * 0.92 * (1.0 - jo); roughnessFactor = mix(roughnessFactor * (0.80 + 0.30 * h3), 0.36 + 0.3 * gr, br); roughnessFactor = mix(roughnessFactor, 0.95, max(max(jo, hl), max(ck, dirt * 0.8))); diffuseColor.rgb *= col * mix(1.0, 1.6, br);` + LIT;
  // Time on stone: broad stains, dark runs down the walls, dirt gathered at the foot, dust in patches on the ground that takes its shine away. Nothing real is the same color all over (user, 2026-12-28: "i need realism graphics")
  const AGE = `\n { vec3 aP = vPB; float aA = ageN(aP * 0.24) * 0.62 + ageN(aP * 0.8 + 3.0) * 0.38, aB = ageN(aP * vec3(1.9, 0.3, 1.9) + 7.0), aC = ageN(aP * 3.4 + 1.7), aUp = step(0.7, abs(normalize(cross(dFdx(aP), dFdy(aP))).y)), aLow = 1.0 - smoothstep(0.0, 1.3 + 2.2 * aA, aP.y);
    float aD = clamp(mix(smoothstep(0.46, 0.78, aB) * 0.55 + aLow * 0.7, smoothstep(0.40, 0.70, aA) * 0.85, aUp) + smoothstep(0.50, 0.80, aA) * 0.35, 0.0, 1.0) * (0.72 + 0.5 * aC);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.40, 0.37, 0.34), min(1.0, aD) * 0.85) * (0.80 + 0.42 * ageN(aP * 0.09 + 11.0)); roughnessFactor = clamp(roughnessFactor + aD * 0.4, 0.05, 1.0); }\n`;
  const AGEN = 'uniform sampler2D uAgeT;\nfloat ageN(vec3 p) { return texture2D(uAgeT, (p.xz + p.y * vec2(0.73, 0.41)) / 16.0).r; }\n'; // (soft noise out of a small picture: worked out anew for every dot it cost half a millisecond at 4K)
  let ageT = null; const ageTex = () => { if (ageT) return ageT; const n = 128, c = 16, k = n / c, v = Array.from({ length: c * c }, () => Math.random()), d = new Uint8Array(n * n * 4), S1 = (x) => x * x * (3 - 2 * x); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = Math.floor(x / k), j = Math.floor(y / k), a = S1(x / k - i), b = S1(y / k - j), g = (p, q) => v[(q % c) * c + (p % c)]; d.fill(Math.round(255 * lerp(0.5, lerp(lerp(g(i, j), g(i + 1, j), a), lerp(g(i, j + 1), g(i + 1, j + 1), a), b), 0.82)), (y * n + x) * 4, (y * n + x) * 4 + 4); } ageT = new THREE.DataTexture(d, n, n); ageT.wrapS = ageT.wrapT = THREE.RepeatWrapping; ageT.magFilter = THREE.LinearFilter; ageT.minFilter = THREE.LinearMipmapLinearFilter; ageT.generateMipmaps = true; ageT.needsUpdate = true; return ageT; };
  function patch(s, m) {
    const o = m.userData.paint; s.uniforms.uBrush = { value: brush() }; s.uniforms.uPaint = { value: o.v };
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vPB;' + (REAL ? ' varying vec3 vPN;' : '') + (o.pal ? ' attribute vec4 paintK; varying vec3 vPK;' : '') + '\nvoid main() {\n vPB = position;' + (REAL ? ' vPN = normal;' : '') + (o.world ? '\n { vec4 wp = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n wp = instanceMatrix * wp;\n#endif\n vPB = (modelMatrix * wp).xyz; }' : '') + (o.pal ? ' vPK = vec3(paintK.x, paintK.y / 255.0, paintK.z / 255.0);' : ''));
    let f = s.fragmentShader.replace('void main() {', HEAD + (REAL ? TRI : '') + (o.pal ? `varying vec3 vPK; uniform vec3 uPal[${IDS.length}]; uniform vec2 uSurf[${IDS.length}];\n` : '') + 'void main() {').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (REAL ? (o.tex ? (o.floor ? SURFF : o.land ? SURFG : o.pal ? SURFK : o.round ? SURFR : SURFW) : o.world ? REALW : REALF(o.pal)) : BODY) + (o.moss ? (REAL ? MOSSR : MOSS).replace('MOSS', o.moss.toFixed(2)) : '') + (REAL && o.tex && o.snow !== undefined ? SNOW.replace('SNOWH', '(' + o.snow.toFixed(2) + ')') : '')); if (!o.world) f = f.replace('#include <output_fragment>', REAL ? ENDR : END); if (REAL) { const G = Gfx.grains(), q = o.grain ?? (o.world ? 0 : 2); s.uniforms.uG1 = { value: G && G[o.pal && !o.world ? 1 : q] }; s.uniforms.uG2 = { value: G && G[3] }; s.uniforms.uGr = { value: o.gr }; }
    if (o.tex) { Surf.make(); s.uniforms.uSA = { value: Surf.A }; s.uniforms.uSB = { value: Surf.B }; s.uniforms.uTx = { value: o.tex }; if (o.lay) s.uniforms.uLay = { value: o.lay }; if (o.land) s.uniforms.uLand = { value: o.land }; if (o.round) s.uniforms.uRound = { value: o.round }; if (o.floor) { s.uniforms.uFA = { value: Surf.plan('templeA') }; s.uniforms.uFB = { value: Surf.plan('templeB') }; s.uniforms.uFM = { value: Surf.mean(o.floor) }; s.uniforms.uFD = { value: Surf.layer('dirt') }; s.uniforms.uMk = { value: Alive.Marks.tex }; }
      f = f.replace('void main() {', Surf.GLSL + 'uniform vec4 uTx;' + (o.lay ? ` uniform vec2 uLay[${IDS.length}];` : '') + (o.land ? ' uniform vec2 uLand[5]; varying vec4 vSpl;' : '') + (o.round ? ' uniform float uRound; varying float vSu;' : '') + (o.floor ? ' uniform highp sampler2D uFA, uFB; uniform sampler2D uMk; uniform vec3 uFM; uniform float uFD;' : '') + '\nvoid main() {'); if (o.land || o.round) s.vertexShader = s.vertexShader.replace('void main() {', (o.land ? 'attribute vec4 spl; varying vec4 vSpl;' : 'varying float vSu;') + '\nvoid main() {\n' + (o.land ? ' vSpl = spl;' : ' vSu = uv.x;')); }
    if (o.pal) { s.uniforms.uPal = { value: o.pal }; s.uniforms.uSurf = { value: o.surf };
      f = f.replace('#include <color_fragment>', `int pk = int(vPK.x + 0.5); vec3 pc = uPal[pk]; float glowK = pk == 7 || pk == 12 ? 1.0 : 0.0; { float ao = smoothstep(0.15, 0.95, vPK.y); ${REAL ? 'pc *= mix(vec3(0.24, 0.23, 0.26), vec3(1.0), ao); pc = mix(pc, uPal[pk] * 1.10 + 0.012, step(0.5, vPK.z) * uPaint.w * 0.6 * smoothstep(0.42, 0.72, texture2D(uBrush, vPB.xy * 0.7 + vPB.zz * vec2(0.73, 0.41)).r));' : 'pc *= mix(vec3(0.17, 0.17, 0.34), vec3(1.0), ao); pc = mix(pc, uPal[pk] * 1.35 + vec3(0.20, 0.18, 0.15), step(0.5, vPK.z) * uPaint.w);'} } diffuseColor.rgb *= pc;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uSurf[pk].y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uSurf[pk].x;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uPal[pk] * glowK * 1.7;'); }
    if (REAL && o.world && o.tex && !o.land && o.snow === undefined) s.uniforms.uAgeT = { value: ageTex() }; if (REAL && o.world && o.tex && !o.land && o.snow === undefined) f = f.replace('void main() {', AGEN + 'void main() {').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + AGE);
    s.fragmentShader = f;
  }
  // an ordinary material, painted (a grit or rage effect may wrap itself around this later: poise.js)
  function on(m, o) { o = o || {}; m.userData.paint = { v: new THREE.Vector4(o.stroke ?? 0.34, o.size ?? 2.3, o.shade ?? 1, o.edge ?? 1), grain: o.grain, gr: new THREE.Vector4(...(o.gr || [5, 0.12, 0.2, 0.3])) }; m.onBeforeCompile = (s) => patch(s, m); m.customProgramCacheKey = () => 'paint'; m.needsUpdate = true; return m; }
  // the same for the places: the strokes lie in the world, so they never repeat from one block to the next
  function world(m, o) { o = o || {}; on(m, { stroke: 0.42, size: 0.33, shade: 0.9, gr: [0.3, 0.26, 0.26, 0.5], ...o }); m.userData.paint.world = true; m.userData.paint.moss = o.moss || 0; m.userData.paint.snow = o.snow; let k = 'paintW' + (o.moss || 0) + 's' + o.snow;
    if (SX && o.tex) { const p = m.userData.paint, [n, sz, depth, hol] = [].concat(o.tex), z = sz || Surf.size(n); Surf.need(n); p.tex = new THREE.Vector4(Surf.layer(n), z, depth ?? 1, hol ?? 0.5); m.map = m.bumpMap = null; if (o.tint) m.color.setRGB(...o.tint); else m.color.setRGB(1, 1, 1); if (o.round) { p.round = Math.round(o.round / z); k += 'r'; } if (o.land) { Surf.need(...o.land); p.land = o.land.map(q => new THREE.Vector2(Surf.layer(q), Surf.size(q) * (o.big || 1))); k += 'l'; } if (o.floor) { p.floor = [].concat(o.tex)[0]; Surf.need('dirt'); k += 'f'; } k += 't'; m.envMapIntensity = o.env ?? 0.6; m.roughness = o.rough ?? 0.85; }
    m.customProgramCacheKey = () => k; return m; }
  // the one material of all the finished pieces of a place, and many copies of a piece in one draw: list as in many()
  const LAND = { stone: 0xa8763f, trimst: 0xc4935a, clay: 0xc4602a, leaf: 0x3f8a2c, bark: 0x5e3c26, bronze: 0xb8742a, bronze2: 0x7c4420, rock: 0x8d8478, snow: 0xeef4ff, pine: 0x2f6a3c, snowy: 0x2f6a3c, iron: 0x3c3a4c, ember: 0xff7a1c, white: 0xf6ead0, gold: 0xf2a01c, wood: 0x8a5228, dark: 0x2a1c26 };
  function place(colors, o) { o = o || {}; const m = kit({ mats: [] }, { ...LAND, ...colors }), p = m.userData.paint; p.world = true; p.moss = o.moss || 0; p.v.set(o.stroke ?? 0.42, o.size ?? 0.33, 0.9, o.edge ?? 0.55); m.envMapIntensity = 0.3; p.gr = new THREE.Vector4(...(o.gr || [0.32, 0.24, 0.24, 0.5])); let k = 'paintkitW' + p.moss;
    // o.tex: { stone: 'stone', rock: ['rock', 4] }: what each paint is made of; its color is then what it should look like on the whole
    if (SX && o.tex) { p.tex = new THREE.Vector4(0, 1, o.depth ?? 1, o.hol ?? 0.5); p.lay = IDS.map((id, i) => { const q = o.tex[id]; if (!q) return new THREE.Vector2(-1, 1); const [n, sz] = [].concat(q); Surf.need(n); const c = Surf.mean(n); p.pal[i].setRGB(p.pal[i].r / c.r, p.pal[i].g / c.g, p.pal[i].b / c.b); return new THREE.Vector2(Surf.layer(n), sz || Surf.size(n)); }); m.envMapIntensity = 0.6; k += 't'; }
    m.customProgramCacheKey = () => k; return m; }
  // air = only for the eye: shots and the camera pass through
  function prop(root, name, mat, list, cast, air) { const q = many(root, geo(name, false), mat, list, cast); if (air) q.userData.air = true; return q; }
  // the one material of all the finished pieces of a fighter. colors: { armor: 0x.., gold: .. }
  function kit(f, colors) {
    const pal = IDS.map(k => new THREE.Color(colors[k] ?? 0x808080).convertSRGBToLinear()), m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.4, envMapIntensity: REAL ? 1 : 0.6 });
    m.userData.paint = { v: new THREE.Vector4(0.34, 2.3, 1, 1), gr: new THREE.Vector4(2.3, 0.32, 0.35, 0.45), pal, surf: (REAL ? SURF_R : SURF).map(q => new THREE.Vector2(...q)) }; m.onBeforeCompile = (s) => patch(s, m); m.customProgramCacheKey = () => 'paintkit'; f.mats.push(m); return m;
  }
  // a finished piece on a joint: the fine one near the camera, the light one far away (Human.near)
  function part(f, names, mat, joint, flip) {
    const out = [0, 1].map((far) => { const q = new THREE.Mesh(geo(names, far, flip), mat); q.castShadow = q.receiveShadow = true; q.userData.whole = true; q.layers.mask = far ? 0 : 1; joint.add(q); if (!f.skins) f.skins = [[], []]; f.skins[far].push(q); return q; }); f._near = undefined; return out;
  }
  // the colors of a fighter's painted things: their skin's, or bright steel, warm gold and brown leather
  const PLAIN = { armor: 0x86a9cd, gold: 0xf2a01c, steel: 0xbad5f0, leather: 0x6a3318, dark: 0x1d1826, mail: 0x6a7488, wood: 0x9c6638, brew: 0xe0202c, iron: 0x566273, white: 0xf2ead8 };
  const color = (f, k) => { const s = f.look && f.look.skin !== 'std' && SKINS[f.look.skin]; return s && s[k === 'mail' ? 'armor' : k] != null ? s[k === 'mail' ? 'armor' : k] : PLAIN[k]; };
  function of(f) { // (one for everything on this fighter)
    if (f.paintM) return f.paintM; const c = {}; for (const k in PLAIN) c[k] = color(f, k); const tc = TEAM_COLORS[f.team], q = new THREE.Color(tc); c.team = REAL ? q.clone().lerp(new THREE.Color(0x3a3634), 0.3).multiplyScalar(0.72).getHex() : tc; c.team2 = new THREE.Color(tc).multiplyScalar(0.42).getHex(); c.trim = f.trimC ?? c.gold; c.ember = glowOf(f, 0xff6a1a); c.gem = q.clone().lerp(new THREE.Color(0xffffff), 0.12).getHex(); c.rune = glowOf(f, 0x58c8ff);
    const m = f.paintM = kit(f, c); if (f.fxMats && !f.fxMats.includes(m)) f.fxMats.push(m); return m;
  }
  // what flies through the air has no owner to ask for colors: one material for all of it; a tint for the poisoned or burning ones
  const flying = {}; function loose(tint, glow) {
    const k = tint + '_' + glow; if (flying[k]) return flying[k]; const m = kit({ mats: [] }, { ...PLAIN, steel: tint || PLAIN.steel, team: 0x8a2f24, team2: 0x4a1a14, gem: 0xf0c060, rune: 0xffffff, trim: PLAIN.gold, ember: 0xff6a1a }); if (glow) { m.emissive.setHex(glow); m.emissiveIntensity = 0.12; } return (flying[k] = m);
  }
  function thrown(names, tint, glow) { const q = new THREE.Mesh(geo(names, false), loose(tint, glow)); q.castShadow = true; return q; }
  // a plain material in one of these paints
  function tint(f, m, k) { m.color.setHex(color(f, k)).convertSRGBToLinear(); m.metalness = (REAL ? SURF_R : SURF)[IDS.indexOf(k)][0]; m.roughness = (REAL ? SURF_R : SURF)[IDS.indexOf(k)][1]; if (m.metalness) { m.map = m.bumpMap = null; m.envMapIntensity = 0.6; } return m; }
  // everything on a fighter that has no painted look yet gets it (fighter.js, when the model is done)
  function all(f) { for (const m of new Set([...f.mats, ...(f.fxMats || [])])) if (m.isMeshStandardMaterial && !(m.userData.paint && m.userData.paint.v.isVector4)) on(m, m.userData.skinM ? { stroke: 0.16, shade: 0.72, grain: 3, gr: [9, 0.05, 0.05, 0.25] } : null); }
  return { on, world, place, prop, all, of, thrown, part, geo, color, tint, IDS };
})();
