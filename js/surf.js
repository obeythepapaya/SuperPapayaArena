'use strict';
// ================= real surfaces for the places (user, 2026-12-24: "move towards the environment next") =================
// Stone, rock, grass, earth, snow and wood as pictures like photographs (tex/, made by Tools/ModelMaker/tiles.py + tilepack.py), all in two stacks of
// pictures on the graphics card: A = color, B = which way it leans and how high it is. A material says which layer it wants (Paint: o.tex); until the
// pictures have arrived every layer is one even color, so a place can always be built at once.
const Surf = (() => {
  const L = { floor: [0xb6ad9c, 2.2], wall: [0xb3a38e, 2.6], stone: [0xbcb1a0, 1.7], marble: [0x646464, 1.6], rock: [0x5b5852, 5], grass: [0x55602e, 2.6], dirt: [0x6a5440, 2.4], gravel: [0x646361, 2.0], snow: [0xc1c5ce, 4], moss: [0x4a5a28, 2.2], wood: [0x625647, 1.5], bark: [0x645548, 1.4], roof: [0x6f6c66, 2.4] }, N = Object.keys(L), S = 1024; // (color until it is here, how many metres one picture covers)
  const on = typeof Gfx !== 'undefined' && Gfx.real; let A = null, B = null, asked = {}, left = 0; const wait = [];
  const layer = (k) => N.indexOf(k), size = (k) => L[k][1];
  function make() {
    if (A || !on) return !!A; const n = N.length, a = new Uint8Array(S * S * 4 * n), b = new Uint32Array(S * S * n).fill(0xff808080), c = new THREE.Color(); const a32 = new Uint32Array(a.buffer);
    N.forEach((k, i) => { const h = L[k][0]; a32.fill((0xff000000 | ((h & 255) << 16) | (h & 0xff00) | (h >> 16)) >>> 0, i * S * S, (i + 1) * S * S); });
    const mk = (d, srgb) => { const t = new THREE.DataArrayTexture(d, S, S, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (srgb) t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; renderer.initTexture(t); t.image = { width: S, height: S, depth: n, data: null }; return t; };
    A = mk(a, true); B = mk(new Uint8Array(b.buffer), false); return true;
  }
  // the pictures a place needs, each asked for once
  function need(...names) {
    if (!on || !make()) return; const gl = renderer.getContext();
    for (const k of names) { if (asked[k]) continue; asked[k] = 1; for (const [t, s] of [[A, 'c'], [B, 'd']]) { left++; fetch(`tex/${k}_${s}.webp?v=6`).then(r => (r.ok ? r.blob() : Promise.reject(r.status))).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(im => {
      const w = renderer.properties.get(t).__webglTexture; renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, w); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer(k), S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); t.userData = t.userData || {}; clearTimeout(t._mip); t._mip = setTimeout(() => { renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, w); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }, 30); im.close();
    }).catch(() => { }).finally(() => { if (!--left) setTimeout(() => wait.splice(0).forEach(f => f()), 60); }); } }
  }
  // two pictures that hold measures, not colors to look at (the floor of the temple): taken as they are
  const plans = {}; function plan(name) { if (plans[name]) return plans[name]; const c = document.createElement('canvas'); c.width = c.height = 4; const t = new THREE.Texture(c); t.flipY = false; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; left++;
    fetch(`tex/${name}.webp?v=4`).then(r => (r.ok ? r.blob() : Promise.reject(r.status))).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(im => { t.dispose(); t.image = im; t.needsUpdate = true; renderer.initTexture(t); }).catch(() => { }).finally(() => { if (!--left) setTimeout(() => wait.splice(0).forEach(f => f()), 60); }); return (plans[name] = t); }
  const mean = (k) => new THREE.Color(L[k][0]).convertSRGBToLinear();
  const ready = () => new Promise(r => (left ? wait.push(r) : r()));
  // the part of the shader all of them share. sp: from the two sides a surface looks at most (or from its own uv)
  const GLSL = `
uniform highp sampler2DArray uSA, uSB;
vec2 sAx(vec3 p, int i) { return i == 0 ? vec2(p.z, -p.y) : i == 1 ? p.xz : vec2(p.x, -p.y); }
vec3 sGr(vec2 g, int i) { return i == 0 ? vec3(0.0, -g.y, g.x) : i == 1 ? vec3(g.x, 0.0, g.y) : vec3(g.x, -g.y, 0.0); }
// col: color, a: height; g: which way it leans (world)
void sTri(vec3 p, vec3 dx, vec3 dy, vec3 n, float l, out vec4 col, out vec3 g) {
  vec3 a = abs(n); int i = a.x > a.y && a.x > a.z ? 0 : a.y > a.z ? 1 : 2, k = a.x < a.y && a.x < a.z ? 0 : a.y < a.z ? 1 : 2, m = 3 - i - k;
  float w = clamp((a[m] / a[i] - 0.72) / 0.28, 0.0, 1.0) * 0.5;
  vec2 u = sAx(p, i), ux = sAx(dx, i), uy = sAx(dy, i); vec4 c = textureGrad(uSA, vec3(u, l), ux, uy), d = textureGrad(uSB, vec3(u, l), ux, uy); g = sGr(d.rg - 0.502, i); col = vec4(c.rgb, d.b);
  if (w > 0.0) { u = sAx(p, m) + 0.37; ux = sAx(dx, m); uy = sAx(dy, m); c = textureGrad(uSA, vec3(u, l), ux, uy); d = textureGrad(uSB, vec3(u, l), ux, uy); float q = clamp(w + (d.b - col.a) * w * 1.6, 0.0, 1.0); g = mix(g, sGr(d.rg - 0.502, m), q); col = mix(col, vec4(c.rgb, d.b), q); }
}
`;
  // one plain picture (banner, window, ceiling): an even color until it is here
  const pics = {}; function pic(name, hex, nx, ny) { const k = name + (nx || ''); if (pics[k]) return pics[k]; const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = hex; g.fillRect(0, 0, 4, 4); const t = new THREE.Texture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; if (nx) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(nx, ny); } t.needsUpdate = true;
    const im = new Image(); im.onload = () => { t.dispose(); t.image = im; t.needsUpdate = true; }; im.src = `tex/${name}.webp?v=2`; return (pics[k] = t); }
  return { pic, plan, on, need, ready, mean, layer, size, GLSL, names: N, get A() { return A; }, get B() { return B; }, make };
})();
