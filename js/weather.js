'use strict';
// ================= armor that belongs into this world (user, 2026-12-31: "the world looks really good in my opinion, but now it's like the armor feels like it doesn't match ... It's missing out on like the textures and whatnot") =================
// The places had real stone and wood, dirt and torch light; what the fighters wore was smooth, polished and lit by nothing around it. Everything a fighter wears or holds now goes through here, whatever it is made of and wherever it comes from:
//   steel and brass with hammer marks, scratches, tarnish and a little rust; leather with its grain and creases; woven cloth; dust and mud from the boots up; far less chrome; and the light of the very torches and bowls that light the walls.
// The material keeps its own color: tex/armor4.webp only says how it leans, how high it is and how light (steel, leather, cloth, brass; made by Tools/ModelMaker/tiles3.py + tilepack3.py).
// It lies in three's own building blocks and is switched on by a define, so it works under every look (paint.js, real.js, plate.js, poise.js) without any of them knowing.
const Weather = (() => {
  const on = typeof Gfx !== 'undefined' && Gfx.real && !/[?&]newarmor\b/.test(location.search), U = { uWx: { value: null }, uWk: { value: 1 }, uWTo: { value: null }, uWBo: { value: null }, uWTi: { value: null }, uShn: { value: 0.5 } };
  if (on) {
    const S = 512, d = new Uint8Array(S * S * 16).fill(128), t = new THREE.DataArrayTexture(d, S, S, 4); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; U.uWx.value = t;
    // (alpha is a measure here, not see-through: the picture is unpacked by the card itself, a canvas would spoil the numbers)
    fetch('tex/armor4.webp?v=1').then(r => (r.ok ? r.blob() : Promise.reject(r.status))).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(im => { const put = () => { if (typeof renderer === 'undefined' || !renderer) return setTimeout(put, 200); renderer.initTexture(t); const gl = renderer.getContext(), w = renderer.properties.get(t).__webglTexture; renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, w); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      for (let i = 0; i < 4; i++) { gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); createImageBitmap(im, 0, i * S, S, S, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(q => { renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, w); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, q); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); q.close(); }); } }; put(); }).catch(e => console.warn('armor4', e));
    const C = THREE.ShaderChunk;
    C.common += `
#ifdef WEAR
 varying vec3 vWp, vWn;
#endif
`;
    C.begin_vertex += `
#ifdef WEAR
 vWp = position; vWn = normal;
#endif
`;
    C.lights_physical_pars_fragment += `
#ifdef WEAR
 uniform highp sampler2DArray uWx; uniform float uWk, uWTi, uShn; uniform vec4 uWTo, uWBo;
 vec2 wAx(vec3 p, int i) { return i == 0 ? p.zy : i == 1 ? p.xz : p.xy; } vec3 wGr(vec2 g, int i) { return i == 0 ? vec3(0.0, g.y, g.x) : i == 1 ? vec3(g.x, 0.0, g.y) : vec3(g.x, g.y, 0.0); }
 // from the two sides a piece looks at most: x = height, y = how light (1 = middle), g = which way it leans
 vec2 wear(vec3 p, vec3 dx, vec3 dy, vec3 n, float l, out vec3 g) { vec3 a = abs(n); int i = a.x > a.y && a.x > a.z ? 0 : a.y > a.z ? 1 : 2, k = a.x < a.y && a.x < a.z ? 0 : a.y < a.z ? 1 : 2, m = 3 - i - k; float w = clamp((a[m] / max(a[i], 1e-3) - 0.70) / 0.30, 0.0, 1.0) * 0.5; vec4 c = textureGrad(uWx, vec3(wAx(p, i), l), wAx(dx, i), wAx(dy, i)); g = wGr(c.rg - 0.502, i); if (w > 0.0) { vec4 e = textureGrad(uWx, vec3(wAx(p, m) + 0.31, l), wAx(dx, m), wAx(dy, m)); g = mix(g, wGr(e.rg - 0.502, m), w); c = mix(c, e, w); } return vec2(c.b, c.a * 2.0); }
#endif
`;
    C.lights_physical_fragment = `
#ifdef WEAR
 { float wK = uWk * WEAR; if (WEAR > 0.5) { float mb = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb *= min(1.0, mix(0.50, 0.80, smoothstep(0.30, 0.62, metalnessFactor)) / max(mb, 1e-3)); } /* (nothing worn is whiter than cloth can be) */
 #ifdef WEAR_RK
   wK *= 1.0 - max(rk.g, rk.b);
 #endif
   if (wK > 0.01) { vec3 wx = dFdx(vWp), wy = dFdy(vWp), wg; float mt = smoothstep(0.30, 0.62, metalnessFactor), mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) + 1e-4, sat = (mx - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / mx, br = mt * smoothstep(0.24, 0.46, sat) * step(diffuseColor.b, diffuseColor.r), le = (1.0 - mt) * (1.0 - smoothstep(0.66, 0.82, roughnessFactor));
     float ly = mt > 0.5 ? (br > 0.5 ? 3.0 : 0.0) : le > 0.5 ? 1.0 : 2.0, sc = mt > 0.5 ? (br > 0.5 ? 4.2 : 3.1) : le > 0.5 ? 6.5 : 13.0; vec2 a = wear(vWp * sc, wx * sc, wy * sc, vWn, ly, wg); vec4 big = texture(uWx, vec3(vWp.xy * 0.83 + vWp.z * vec2(0.61, 0.37), 0.0)), mid = texture(uWx, vec3(vWp.zy * 1.9 + vWp.x * vec2(0.47, 0.83), 3.0)); float bg = big.a * 2.0, st = clamp(1.35 - bg * 0.95, 0.0, 1.0);
     if (mt > 0.5) { diffuseColor.rgb *= mix(1.0, 0.86 * pow(max(a.y, 0.05), 1.7), wK) * mix(1.0, 0.74 + 0.30 * bg, wK); float dk = clamp(st * 1.2 + (1.0 - a.y) * 1.1 - 0.12, 0.0, 1.0); roughnessFactor = mix(roughnessFactor, clamp(max(roughnessFactor, 0.30) + 0.08 + dk * 0.32 + (bg - 1.0) * 0.20 - (a.x - 0.5) * 0.18, 0.27, 0.92), wK); if (br > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.35, 0.5, 0.15)) * vec3(1.16, 0.93, 0.60), 0.45 * wK); float ru = smoothstep(0.50, 0.95, st * 0.75 + (1.0 - a.x) * 0.55 + (0.5 - mid.a) * 1.2) * (1.0 - br) * 0.60 * wK; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.052, 0.024) * (0.5 + a.x), ru); metalnessFactor *= 1.0 - 0.75 * ru; }
     else { float dp = le > 0.5 ? 1.9 : 2.3; diffuseColor.rgb *= mix(1.0, 1.34 * pow(max(a.y, 0.05), dp) * (0.72 + 0.34 * bg), wK); diffuseColor.rgb += (le > 0.5 ? vec3(0.016, 0.012, 0.008) : vec3(0.013, 0.012, 0.011)) * a.x * a.x * wK; /* (worn high spots catch the light, also on dark cloth) */ float gy = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(gy) * vec3(1.05, 1.0, 0.92), 0.12 * wK); roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor + (0.5 - a.x) * 0.35 + 0.05, 0.3, 1.0), wK); }
     { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float dt = dot(sx, R1), am = (mt > 0.5 ? 0.42 : le > 0.5 ? 0.85 : 0.70) * wK; vec2 dH = vec2(dot(wg, wx), dot(wg, wy)) * am; normal = normalize(abs(dt) * normal - sign(dt) * (dH.x * R1 + dH.y * R2)); }
 #ifdef USE_SKINNING
     float low = (1.0 - smoothstep(0.02, 0.34 + 0.42 * bg * 0.6, vWp.y)) * (0.35 + 0.65 * smoothstep(0.35, 0.65, mid.a * 0.7 + a.x * 0.35)) * wK; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.088, 0.070, 0.052) * (0.45 + 0.75 * a.y), low * 0.72); roughnessFactor = mix(roughnessFactor, 0.94, low * 0.85); metalnessFactor *= 1.0 - 0.8 * low; /* (dust and mud, from the boots up) */
 #endif
   }
   // the torches on the wall and the bowls: the same light the stone gets (dressing.js), with a shine on what is metal
   if (uWTo.w + uWBo.w > 0.0) { vec3 wo = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz, wn = inverseTransformDirection(normal, viewMatrix), wv = normalize(cameraPosition - wo); float ta = atan(wo.x, wo.z), ra2 = max(0.05, roughnessFactor * roughnessFactor); ra2 *= ra2; vec3 F0 = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor), dc = diffuseColor.rgb * (1.0 - metalnessFactor), sum = vec3(0.0);
     for (int i = 0; i < 2; i++) { vec4 q = i == 0 ? uWTo : uWBo; if (q.w <= 0.0) continue; float sp = 6.28318531 / q.z, of = i == 0 ? 0.130899694 : sp * 0.5, an = (floor((ta - of) / sp + 0.5)) * sp + of; vec3 L = vec3(sin(an) * q.x, q.y, cos(an) * q.x) - wo; float e = dot(L, L); L /= sqrt(e + 0.01); float nl = max(0.0, dot(wn, L)), nh = max(0.0, dot(wn, normalize(L + wv))), dn = nh * nh * (ra2 - 1.0) + 1.0, fl = 0.88 + 0.12 * sin(uWTi * 9.0 + an * 37.0) * sin(uWTi * 5.3 + an * 11.0); sum += (i == 0 ? vec3(1.0, 0.47, 0.17) : vec3(1.0, 0.52, 0.20)) * q.w * fl / (0.75 + e * (0.42 + 0.012 * e)) * (dc * (0.10 + 0.90 * nl) + F0 * (0.10 + min(6.0, ra2 / (12.566 * dn * dn)) * nl)); }
     totalEmissiveRadiance += sum; }
 }
#endif
` + C.lights_physical_fragment;
    // how it shines (user, 2026-12-31: "limit the level of how light shines on the armor ... makes it look a little cheap ... different light variations"): no spot may burn out. Steel has a broad quiet sheen, brass a warmer and brighter one, leather a dull gleam, cloth next to none;
    // where the big stains lie it is duller, on worn edges a little brighter, so no two plates catch the light alike
    C.lights_fragment_end += `
#ifdef WEAR
 if (WEAR > 0.5) { float mt = smoothstep(0.30, 0.62, metalnessFactor), le = (1.0 - mt) * (1.0 - smoothstep(0.66, 0.82, roughnessFactor)), mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) + 1e-4, br = mt * smoothstep(0.24, 0.46, (mx - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / mx) * step(diffuseColor.b, diffuseColor.r), va = 0.62 + 0.76 * texture(uWx, vec3(vWp.xy * 0.61 + vWp.z * vec2(0.37, 0.53), 3.0)).a, k = 0.15 + 1.7 * uShn;
   float top = mix(mix(0.05, 0.16, le), mix(0.66, 0.84, br), mt) * k * va; vec3 s1 = reflectedLight.directSpecular, s2 = reflectedLight.indirectSpecular; float l1 = max(s1.r, max(s1.g, s1.b)), l2 = max(s2.r, max(s2.g, s2.b)); reflectedLight.directSpecular = s1 * (top / (top + l1)); reflectedLight.indirectSpecular = s2 * (top * 1.6 / (top * 1.6 + l2));
   // instead of a hard flash the light runs softly over the whole plate
   
 #if NUM_DIR_LIGHTS > 0
   { float w = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * 0.3183 * mt * 0.075 * max(0.0, (w + 0.35) / 1.35); }
 #endif
 }
#endif
`;
    // whoever carries the define also needs the pictures and lamps; whatever else a look has put in there stays
    const P = THREE.MeshStandardMaterial.prototype, base = THREE.Material.prototype.onBeforeCompile; Object.defineProperty(P, 'onBeforeCompile', { configurable: true, get() { const own = this._obc || base; if (this._wrap && this._wrap.own === own) return this._wrap; const me = this, f = function (s, r) { own.call(me, s, r); if (me.defines && me.defines.WEAR !== undefined) { if (!U.uWTo.value) { U.uWTo = Dressing.T; U.uWBo = Dressing.B; U.uWTi = Dressing.tm; } Object.assign(s.uniforms, U); } }; f.own = own; f.toString = () => own.toString(); return (this._wrap = f); }, set(v) { this._obc = v; } });
  }
  // how much of it a material gets: 0 = only the light (skin, hair, eyes)
  const mark = (m, k = 1) => { if (on && m && m.isMeshStandardMaterial && (!m.defines || m.defines.WEAR === undefined || +m.defines.WEAR !== k)) { m.defines = { STANDARD: '', ...m.defines, WEAR: k.toFixed(2) }; m.needsUpdate = true; } return m; };
  // a fighter's list of materials: everything that is put into it is marked
  const list = (a) => { if (!on) return a; a.forEach((m, i) => mark(m, i ? 1 : 0)); a.push = function (...q) { for (const m of q) mark(m, m && (m.userData.skinM || m.userData.plainM) ? 0 : 1); return Array.prototype.push.apply(this, q); }; return a; };
  return { on, U, mark, list };
})();
