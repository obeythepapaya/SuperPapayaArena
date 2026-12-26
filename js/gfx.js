'use strict';
// ================= the picture (user, 2026-12-24: "more realistic graphics, 60 fps on a 3060") =================
// The fight is drawn with real light values into a picture of its own, and then finished like a photograph: soft dark where things touch, reflections in the
// polished floor, the glow of fire and magic, haze in the distance, film colors. Gfx.real = the realistic look (paint.js asks for it); everything here is
// made by the graphics card itself, nothing is loaded. Perf (perf.js) says how much of it is done.
const Gfx = (() => {
  const LIN = { value: 0 }, GLOWK = { value: 1 }; let R = null, on = false, tried = false, S = null, W = 0, H = 0, Q = null, quad = null, sc = null, cm = null, m = {}, surf = null;
  const real = (() => { try { return JSON.parse(localStorage.getItem('emberfall.settings') || '{}').look !== 'paint'; } catch (e) { return true; } })();
  // Our own small shaders (sky, domes, portals) write colors as they should look on the screen; in the new picture they have to be light instead
  const SM = THREE.ShaderMaterial.prototype; SM.onBeforeCompile = function (sh) {
    if (this.name || this.userData.raw || !/gl_FragColor/.test(sh.fragmentShader)) return; sh.uniforms.uLin = LIN; const i = sh.fragmentShader.lastIndexOf('}');
    sh.fragmentShader = 'uniform float uLin;\n' + sh.fragmentShader.slice(0, i) + '\n if (uLin > 0.0) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(2.2)) * uLin;\n}';
  }; SM.customProgramCacheKey = function () { return this.name || this.userData.raw ? 'raw' : 'lin'; };

  const VS = 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const pass = (fs, u) => { const q = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'precision highp float; varying vec2 vU;\n' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false }); q.userData.raw = true; return q; };
  const T = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, ...o });
  const draw = (mat, to) => { quad.material = mat; R.setRenderTarget(to); R.render(sc, cm); };
  const V2 = (x, y) => new THREE.Vector2(x, y);

  // ---------- the grain of things: r, g = how the surface leans, b = high or low, a = how worn. Made once, 512 dots, the same at every edge ----------
  // 0 stone, 1 metal, 2 cloth, 3 leather, 4 earth and rock
  const NOISE = `float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
   float vn(vec2 u, float n) { vec2 p = u * n, i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); vec2 j = mod(i + 1.0, n); i = mod(i, n); return mix(mix(h1(i + n), h1(vec2(j.x, i.y) + n), f.x), mix(h1(vec2(i.x, j.y) + n), h1(j + n), f.x), f.y); }
   float fb(vec2 u, float n, int o) { float s = 0.0, a = 0.5; for (int k = 0; k < 7; k++) { if (k >= o) break; s += a * vn(u + float(k) * 0.17, n); n *= 2.0; a *= 0.5; } return s; }
   float cell(vec2 u, float n) { vec2 p = u * n, i = floor(p); float d = 9.0; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 c = mod(i + vec2(x, y), n), o = vec2(x, y) + vec2(h1(c + 3.0), h1(c + 71.0)) - (p - i); d = min(d, dot(o, o)); } return sqrt(d); }`;
  const KINDS = [
    'float hgt(vec2 u) { float a = fb(u, 6.0, 7), p = smoothstep(0.32, 0.0, cell(u + 0.03 * fb(u, 16.0, 3), 34.0)) * step(0.55, vn(u, 11.0)); float r = abs(fb(u + 0.1 * fb(u, 5.0, 4), 4.0, 6) - 0.5); return a * 0.75 + 0.12 * vn(u, 128.0) - p * 0.07 - smoothstep(0.016, 0.0, r) * 0.16; } float wear(vec2 u) { return fb(u + 0.4, 5.0, 6); }',
    'float hgt(vec2 u) { float s = 0.0; for (int k = 0; k < 3; k++) { vec2 q = k == 0 ? u : k == 1 ? vec2(u.x + u.y, u.y - u.x) : vec2(u.x + 2.0 * u.y, u.y); s += smoothstep(0.86, 0.97, vn(vec2(q.x * 0.0625 * 1.0, q.y) + float(k) * 0.31, 128.0)) * smoothstep(0.45, 0.7, vn(q + float(k) * 0.2, 8.0)); } return 0.5 + 0.30 * (fb(u, 9.0, 4) - 0.5) - 0.06 * s + 0.03 * vn(u, 256.0); } float wear(vec2 u) { return fb(u + 0.7, 7.0, 6); }',
    'float hgt(vec2 u) { vec2 p = u * 96.0; float o = mod(floor(p.x) + floor(p.y), 2.0); vec2 f = fract(p) - 0.5; float t = o > 0.5 ? 1.0 - 3.0 * f.x * f.x - f.y * f.y : 1.0 - 3.0 * f.y * f.y - f.x * f.x; return 0.25 + 0.4 * t * (0.75 + 0.5 * vn(u, 64.0)) + 0.18 * fb(u, 5.0, 5); } float wear(vec2 u) { return fb(u + 0.3, 6.0, 5); }',
    'float hgt(vec2 u) { float c = cell(u + 0.012 * fb(u, 20.0, 3), 44.0), c2 = cell(u + 0.3, 96.0); return 0.35 + 0.42 * smoothstep(0.75, 0.1, c) + 0.12 * smoothstep(0.7, 0.1, c2) + 0.25 * fb(u, 5.0, 5); } float wear(vec2 u) { return fb(u + 0.9, 6.0, 6); }',
    'float hgt(vec2 u) { float a = fb(u + 0.06 * fb(u, 7.0, 4), 5.0, 7), c = cell(u + 0.05 * fb(u, 9.0, 3), 9.0); return a * 0.95 + 0.18 * c + 0.10 * vn(u, 96.0) + 0.08 * vn(u, 200.0); } float wear(vec2 u) { return fb(u + 0.2, 4.0, 6); }'];
  const POWER = [2.2, 1.1, 1.5, 1.7, 2.6];
  function grain(kind) {
    const N = 512, t = new THREE.WebGLRenderTarget(N, N, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    t.texture.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy());
    const q = pass(NOISE + KINDS[kind] + `void main() { vec2 u = vU, e = vec2(1.0 / 512.0, 0.0); float h = hgt(u); vec2 g = vec2(hgt(u + e.xy) - hgt(u - e.xy), hgt(u + e.yx) - hgt(u - e.yx)) * ${(POWER[kind] * 4).toFixed(1)}; gl_FragColor = vec4(clamp(g * 0.5 + 0.5, 0.0, 1.0), clamp(h, 0.0, 1.0), wear(u)); }`, {});
    draw(q, t); q.dispose(); return t.texture;
  }
  const grains = () => surf;

  // ---------- setting up ----------
  function init(r) {
    if (tried) return on; tried = true; R = r; if (!R.capabilities.isWebGL2) return false; const gl = R.getContext(); if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return false;
    sc = new THREE.Scene(); cm = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); quad.frustumCulled = false; sc.add(quad);
    const auto = R.shadowMap.autoUpdate, tm = R.toneMapping; R.shadowMap.autoUpdate = false; R.toneMapping = THREE.NoToneMapping; if (real) surf = KINDS.map((_, i) => grain(i)); R.setRenderTarget(null); R.shadowMap.autoUpdate = auto; R.toneMapping = tm;
    const cam = { uP: { value: V2(1, 1) }, uNF: { value: V2(0.1, 1500) } }, INV = 'uniform vec2 uP, uNF; float lin(float d) { return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); } vec3 pos(vec2 u, float z) { return vec3((u * 2.0 - 1.0) * uP * z, -z); }\n';
    // half size: how far, and which way the surface looks
    m.geo = pass(INV + `uniform sampler2D tD; uniform vec2 px; vec2 fs = vec2(0.0); vec3 at(vec2 u) { u = (floor(u * fs) + 0.5) / fs; return pos(u, lin(texture2D(tD, u).r)); } // (always the middle of a dot: on the border between two, rounding picked now one, now the other, and drew lines across the floor)
      void main() { fs = vec2(textureSize(tD, 0)); vec2 vV = vU - 0.5 / fs; vec3 p = at(vV), l = p - at(vV - vec2(px.x, 0.0)), r = at(vV + vec2(px.x, 0.0)) - p, d = p - at(vV - vec2(0.0, px.y)), t = at(vV + vec2(0.0, px.y)) - p; vec3 a = abs(l.z) < abs(r.z) ? l : r, b = abs(d.z) < abs(t.z) ? d : t; gl_FragColor = vec4(normalize(cross(a, b)), -p.z); }`, { ...cam, tD: { value: null }, px: { value: V2(0, 0) } });
    // soft dark where things touch: looks around every dot, up to about 70 cm away
    m.ao = pass(INV + `uniform sampler2D tG; uniform vec2 px; uniform float uN; float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() { vec4 g = texture2D(tG, vU); if (g.w > 70.0) { gl_FragColor = vec4(1.0, g.w, 0.0, 1.0); return; } vec3 p = pos(vU, g.w), n = g.xyz; float rad = 0.62 + g.w * 0.012, sr = min(rad / (g.w * uP.y * 2.0), 0.16), a0 = ign(gl_FragCoord.xy) * 6.2832, s = 0.0, asp = uP.y / uP.x;
        for (float i = 0.5; i < uN; i += 1.0) { float t = i / uN, a = a0 + i * 2.39996; vec2 u = vU + vec2(cos(a) * asp, sin(a)) * sr * (0.06 + 0.94 * t * t); if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) continue; vec3 v = pos(u, texture2D(tG, u).w) - p; float d2 = dot(v, v), f = max(0.0, 1.0 - d2 / (rad * rad)); s += f * f * max(0.0, (dot(v, n) - 0.0026 * g.w) / sqrt(d2 + 1e-4) - 0.10 - 0.0009 * g.w); }
        gl_FragColor = vec4(pow(clamp(1.0 - s * 3.1 / uN, 0.0, 1.0), 1.25), g.w, 0.0, 1.0); }`, { ...cam, tG: { value: null }, px: { value: V2(0, 0) }, uN: { value: 14 } });
    m.blur = pass(`uniform sampler2D tA; uniform vec2 dir; void main() { vec2 c = texture2D(tA, vU).rg; float s = c.r, w = 1.0; for (int i = 1; i < 4; i++) for (int k = -1; k < 2; k += 2) { vec2 q = texture2D(tA, vU + dir * float(i * k)).rg; float g = exp(-float(i * i) * 0.13) * max(0.0, 1.0 - abs(q.g - c.g) * 9.0 / (0.4 + 0.12 * c.g)); s += q.r * g; w += g; } gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`, { tA: { value: null }, dir: { value: V2(0, 0) } });
    // the polished floor (level ground of the temple): follows the mirrored line of sight through the picture
    m.ssr = pass(INV + `uniform sampler2D tG, tC, tS; uniform mat4 uCW; uniform mat4 uVM; uniform float uY; uniform vec2 px; float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() { gl_FragColor = vec4(0.0); vec4 g = texture2D(tG, vU); if (g.w > 60.0) return; vec3 p = pos(vU, g.w), wn = (uCW * vec4(g.xyz, 0.0)).xyz; vec3 wp = (uCW * vec4(p, 1.0)).xyz; if (wn.y < 0.96 || abs(wp.y - uY) > 0.06) return;
        vec4 gr = texture2D(tS, wp.xz * 0.21); vec3 n = normalize(vec3((0.5 - gr.r) * 0.11, 1.0, (0.5 - gr.g) * 0.11)); vec3 vn = (uVM * vec4(n, 0.0)).xyz, v = normalize(p), r = reflect(v, vn); if (r.z > 0.5) return; float fr = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(-v, vn)), 5.0);
        float st = 0.14 + g.w * 0.012, t = st * (0.4 + ign(gl_FragCoord.xy)), pt = 0.0; vec2 hit = vec2(-1.0); for (int i = 0; i < 26; i++) { vec3 q = p + r * t; if (q.z > -0.1) break; vec2 u = q.xy / (uP * -q.z) * 0.5 + 0.5; if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) break; float z = texture2D(tG, u).w, dz = -q.z - z; if (dz > 0.0 && dz < 0.5 + (t - pt) * 1.6) {
            float a = pt, b = t; for (int k = 0; k < 5; k++) { float c = (a + b) * 0.5; vec3 e = p + r * c; vec2 w = e.xy / (uP * -e.z) * 0.5 + 0.5; if (-e.z > texture2D(tG, w).w) b = c; else a = c; hit = w; } break; } pt = t; t += st; st *= 1.17; }
        if (hit.x < 0.0) return; vec2 e = smoothstep(vec2(0.0), vec2(0.09), hit) * smoothstep(vec2(0.0), vec2(0.09), 1.0 - hit); gl_FragColor = vec4(min(texture2D(tC, hit).rgb, vec3(4.0)), 1.0) * fr * e.x * e.y * exp(-pt * 0.09) * (1.25 - gr.a); }`, { ...cam, tG: { value: null }, tC: { value: null }, tS: { value: surf && surf[0] }, uCW: { value: new THREE.Matrix4() }, uVM: { value: new THREE.Matrix4() }, uY: { value: 0 }, px: { value: V2(0, 0) } });
    // glow: smaller and smaller, then back up
    m.down = pass(`uniform sampler2D tA; uniform vec2 px; uniform float uF; vec3 c(float x, float y) { vec3 q = min(texture2D(tA, vU + px * vec2(x, y)).rgb, vec3(24.0)); if (uF > 0.0) { float l = max(q.r, max(q.g, q.b)); q *= smoothstep(0.0, 1.0, (l - uF) / (uF * 0.9)) / (1.0 + 0.12 * l); } return q; }
      void main() { vec3 s = c(0.0, 0.0) * 0.125 + (c(-1.0, -1.0) + c(1.0, -1.0) + c(-1.0, 1.0) + c(1.0, 1.0)) * 0.125 + (c(-2.0, 0.0) + c(2.0, 0.0) + c(0.0, -2.0) + c(0.0, 2.0)) * 0.0625 + (c(-2.0, -2.0) + c(2.0, -2.0) + c(-2.0, 2.0) + c(2.0, 2.0)) * 0.03125; gl_FragColor = vec4(s, 1.0); }`, { tA: { value: null }, px: { value: V2(0, 0) }, uF: { value: 0 } });
    m.up = pass(`uniform sampler2D tA; uniform vec2 px; vec3 c(float x, float y) { return texture2D(tA, vU + px * vec2(x, y)).rgb; } void main() { gl_FragColor = vec4((c(0.0, 0.0) * 4.0 + (c(-1.0, 0.0) + c(1.0, 0.0) + c(0.0, -1.0) + c(0.0, 1.0)) * 2.0 + c(-1.0, -1.0) + c(1.0, -1.0) + c(-1.0, 1.0) + c(1.0, 1.0)) / 16.0, 1.0); }`, { tA: { value: null }, px: { value: V2(0, 0) } });
    m.up.blending = THREE.AdditiveBlending; m.up.transparent = true;
    // the finished picture
    m.end = pass(INV + `uniform sampler2D tC, tD, tA, tB, tR, tG; uniform vec2 px, hp; uniform float uAO, uB, uR, uEx, uSat, uCon, uHz, uHy, uVig, uSh; uniform vec3 uHc, uSc, uSun; uniform mat4 uCW; uniform vec3 uCam;
      vec3 fit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
      vec3 aces(vec3 c) { c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c; c = fit(c); return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0); }
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() { vec3 c = max(texture2D(tC, vU).rgb, vec3(0.0)); float d = texture2D(tD, vU).r, z = lin(d);
        if (uSh > 0.0) { vec3 l = texture2D(tC, vU - vec2(px.x, 0.0)).rgb + texture2D(tC, vU + vec2(px.x, 0.0)).rgb + texture2D(tC, vU - vec2(0.0, px.y)).rgb + texture2D(tC, vU + vec2(0.0, px.y)).rgb; vec3 k = c - l * 0.25; float lum = dot(c, vec3(0.3, 0.6, 0.1)) + 0.04; c = max(c + clamp(k * uSh, -lum * 0.22, lum * 0.22), vec3(0.0)); }
        if (d < 1.0) { vec3 wd = (uCW * vec4(pos(vU, z), 0.0)).xyz;
          if (uAO > 0.0) { vec2 q = vU / hp - 0.5, b = floor(q), f = q - b; float s = 0.0, w = 0.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(mod(float(i), 2.0), floor(float(i) * 0.5)); vec2 g = texture2D(tA, (b + o + 0.5) * hp).rg; vec2 e = mix(1.0 - f, f, o); float k = (e.x * e.y + 0.02) / (0.02 + abs(g.g - z)); s += g.r * k; w += k; } float a = mix(1.0, s / w, uAO * (1.0 - smoothstep(35.0, 70.0, z))); float lm = clamp(dot(c, vec3(0.33)) * 0.55, 0.0, 0.75); c *= mix(vec3(a) + vec3(0.05, 0.03, 0.02) * (1.0 - a), vec3(1.0), lm); }
          if (uR > 0.0) c += texture2D(tR, vU).rgb * uR;
          if (uHz > 0.0) { float L = length(wd), hy = uCam.y + wd.y * 0.5, den = uHz * exp(-max(0.0, hy) * uHy); float k = 1.0 - exp(-max(0.0, L - 6.0) * den); float s = pow(max(0.0, dot(wd / L, uSun)), 6.0); c = mix(c, uHc + uSc * s, k); } }
        else if (uHz > 0.0) { vec3 wd = normalize((uCW * vec4(pos(vU, 1.0), 0.0)).xyz); c = mix(c, uHc + uSc * pow(max(0.0, dot(wd, uSun)), 6.0), exp(-max(0.0, wd.y) * 9.0) * min(1.0, uHz * 70.0)); }
        c += texture2D(tB, vU).rgb * uB; vec2 v = (vU - 0.5) * vec2(1.05, 0.95); c *= uEx * (1.0 - uVig * dot(v, v)); c = aces(c / 0.6);
        float y = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(y), c, uSat); c = mix(c, c * c * (3.0 - 2.0 * c), uCon); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); gl_FragColor = vec4(c + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0); }`,
      { ...cam, tC: { value: null }, tD: { value: null }, tA: { value: null }, tB: { value: null }, tR: { value: null }, tG: { value: null }, px: { value: V2(0, 0) }, hp: { value: V2(0, 0) }, uAO: { value: 0 }, uB: { value: 0 }, uR: { value: 0 }, uEx: { value: 1.1 }, uSat: { value: 1 }, uCon: { value: 0 }, uHz: { value: 0 }, uHy: { value: 0 }, uVig: { value: 0 }, uSh: { value: 0 }, uHc: { value: new THREE.Color() }, uSc: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uCW: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() } });
    return (on = true);
  }
  function free() { if (S) { for (const k in S) if (S[k]) for (const t of [].concat(S[k])) t.dispose(); S = null; } }
  function size(L) { // (one set of pictures for this window and this level)
    const v = R.getDrawingBufferSize(new THREE.Vector2()), key = v.x + 'x' + v.y + '|' + L.name; if (S && Q === key) return; free(); Q = key; W = Math.max(2, v.x); H = Math.max(2, v.y); const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2), near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    const dt = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); S = { main: T(W, H, { samples: L.msaa, depthBuffer: true, depthTexture: dt }) }; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    if (L.ao || L.mirror) S.geo = T(hw, hh, near); if (L.ao) { S.ao = T(hw, hh, near); S.ao2 = T(hw, hh, near); } if (L.mirror) S.ssr = T(hw, hh); if (L.glow) { S.bl = []; for (let i = 0, w = hw, h = hh; i < 6 && h > 6; i++, w = Math.ceil(w / 2), h = Math.ceil(h / 2)) S.bl.push(T(w, h)); }
  }
  // how each place is lit and developed (arenas.js, crags.js give M.film; these are the plain values)
  const FILM = { ex: 1.1, sat: 1, con: 0, haze: 0, fall: 0.05, hc: 0x000000, sc: 0x000000, vig: 0, glow: 0.35, from: 1.25, ao: 1, sky: 0.62 };
  function render() {
    if (!tried) init(renderer); if (!on) { renderer.render(scene, camera); return; }
    const L = Perf.LEVELS[Perf.level], F = Object.assign({}, FILM, real && G.map && G.map.film), tm = R.toneMapping; size(L); LIN.value = F.sky; GLOWK.value = real ? 1.7 : 1;
    R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(S.main); R.render(scene, camera); const info = R.info.autoReset; R.info.autoReset = false; const au = R.shadowMap.autoUpdate, nu = R.shadowMap.needsUpdate; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false;
    const ty = Math.tan(camera.fov * Math.PI / 360) / camera.zoom, E = m.end.uniforms; E.uP.value.set(ty * camera.aspect, ty); E.uNF.value.set(camera.near, camera.far); // (shared by all)
    const D = S.main.depthTexture, C = S.main.texture, hx = S.geo ? S.geo.width : 1, hy = S.geo ? S.geo.height : 1;
    if (S.geo) { m.geo.uniforms.tD.value = D; m.geo.uniforms.px.value.set(1 / W, 1 / H); draw(m.geo, S.geo); }
    if (S.ao) { m.ao.uniforms.tG.value = S.geo.texture; m.ao.uniforms.uN.value = L.ao; draw(m.ao, S.ao); m.blur.uniforms.tA.value = S.ao.texture; m.blur.uniforms.dir.value.set(1 / hx, 0); draw(m.blur, S.ao2); m.blur.uniforms.tA.value = S.ao2.texture; m.blur.uniforms.dir.value.set(0, 1 / hy); draw(m.blur, S.ao); }
    const mir = S.ssr && real && F.mirror; if (mir) { const u = m.ssr.uniforms; u.tG.value = S.geo.texture; u.tC.value = C; u.uCW.value.copy(camera.matrixWorld); u.uVM.value.copy(camera.matrixWorldInverse); u.uY.value = F.floor || 0; draw(m.ssr, S.ssr); }
    if (S.bl) { let src = C, w = W, h = H; m.down.uniforms.uF.value = F.from; for (const t of S.bl) { m.down.uniforms.tA.value = src; m.down.uniforms.px.value.set(1 / w, 1 / h); draw(m.down, t); m.down.uniforms.uF.value = 0; src = t.texture; w = t.width; h = t.height; } const ac = R.autoClear; R.autoClear = false; for (let i = S.bl.length - 1; i > 0; i--) { m.up.uniforms.tA.value = S.bl[i].texture; m.up.uniforms.px.value.set(1 / S.bl[i].width, 1 / S.bl[i].height); draw(m.up, S.bl[i - 1]); } R.autoClear = ac; }
    E.tC.value = C; E.tD.value = D; E.tA.value = S.ao ? S.ao.texture : null; E.tB.value = S.bl ? S.bl[0].texture : null; E.tR.value = mir ? S.ssr.texture : null; E.px.value.set(1 / W, 1 / H); E.hp.value.set(1 / hx, 1 / hy); E.uAO.value = S.ao ? F.ao * (real ? 1 : 0.6) : 0; E.uB.value = S.bl ? F.glow / 3 : 0; E.uR.value = mir ? F.mirror : 0; E.uEx.value = F.ex; E.uSat.value = F.sat; E.uCon.value = F.con; E.uHz.value = F.haze; E.uHy.value = F.fall; E.uVig.value = F.vig; E.uSh.value = L.sharp || 0; E.uHc.value.set(F.hc).convertSRGBToLinear(); E.uSc.value.set(F.sc).convertSRGBToLinear();
    if (G.map && G.map.sun) E.uSun.value.copy(G.map.sun.position).normalize(); E.uCW.value.copy(camera.matrixWorld); E.uCam.value.copy(camera.position); draw(m.end, null);
    R.shadowMap.autoUpdate = au; R.shadowMap.needsUpdate = nu && !au ? false : nu; R.toneMapping = tm; R.info.autoReset = info;
  }
  // A meadow that is always around the camera: every tuft has its place in a square of P meters that repeats, the ground's own heights and colors come from two small pictures.
  // map: { n, half, step, H (heights), col (r, g, b), grass (0 to 1 for every point) }
  function meadow(root, map, count, P) {
    if (!real || !on) return null; const n = map.n, A = new Float32Array(n * n * 4), B = new Uint8Array(n * n * 4), sr = (v) => Math.round(Math.pow(clamp(v, 0, 1), 1 / 2.2) * 255);
    for (let i = 0; i < n * n; i++) { A[i * 4] = map.H[i]; A[i * 4 + 1] = map.grass[i]; for (let k = 0; k < 3; k++) B[i * 4 + k] = sr(map.col[i * 3 + k]); B[i * 4 + 3] = 255; }
    const h = new Uint16Array(A.length); for (let i = 0; i < A.length; i++) h[i] = THREE.DataUtils.toHalfFloat(A[i]); const tH = new THREE.DataTexture(h, n, n, THREE.RGBAFormat, THREE.HalfFloatType), tC = new THREE.DataTexture(B, n, n); for (const t of [tH, tC]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = [], BL = 5; for (let b = 0; b < BL; b++) { const a = b * 2.4, r = 0.03 + 0.05 * (b % 3), ln = 0.10 + 0.07 * (b % 4), ht = 0.62 + 0.38 * ((b * 7) % 5) / 4, x = Math.cos(a), z = Math.sin(a), k = v.length / 3; for (const [t, w] of [[0, 1], [0.55, 0.72], [1, 0]]) for (const s of w ? [-1, 1] : [0]) v.push(x * (r + ln * t * t) - z * s * w * 0.013, t * ht, z * (r + ln * t * t) + x * s * w * 0.013); ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix); const off = new Float32Array(count * 4); let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < count; i++) { off[i * 4] = rnd() * P; off[i * 4 + 1] = rnd() * P; off[i * 4 + 2] = rnd() * TAU; off[i * 4 + 3] = 0.55 + 0.75 * rnd() * rnd() + 0.2 * rnd(); } g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
    const mt = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }), U = { tH: { value: tH }, tC: { value: tC }, uMid: { value: new THREE.Vector3() }, uT: { value: 0 }, uMap: { value: new THREE.Vector3(map.half, map.step, n) }, uPt: { value: P } }; mt.userData.env = 0.8;
    mt.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 off; uniform sampler2D tH, tC; uniform vec3 uMid, uMap; uniform float uT, uPt; varying vec3 vGc; varying float vGh;\nvoid main() {').replace('#include <begin_vertex>', `vec2 gm = mod(off.xy - uMid.xz + uPt * 0.5, uPt) - uPt * 0.5, gw = gm + uMid.xz, gu = ((gw + uMap.x) / uMap.y + 0.5) / uMap.z; vec4 gh = texture2D(tH, gu); float ge = length(gm) / (uPt * 0.5), gk = off.w * smoothstep(0.35, 0.8, gh.g + (fract(off.z * 7.3) - 0.5) * 0.5) * (1.0 - smoothstep(0.72, 1.0, ge)); float gs = sin(off.z), gc = cos(off.z); vec3 transformed = vec3(position.x * gc - position.z * gs, position.y, position.x * gs + position.z * gc) * vec3(1.0, 0.36, 1.0) * gk;
        float wv = sin(uT * 1.7 + gw.x * 0.35 + gw.y * 0.22) * 0.5 + sin(uT * 3.1 + gw.x * 1.1 - gw.y * 0.8) * 0.25 + 0.35; transformed.xz += vec2(0.75, 0.35) * wv * position.y * position.y * 0.16 * gk; transformed += vec3(gw.x, gh.r - 0.01, gw.y); vec3 gcol = texture2D(tC, gu).rgb; vGc = pow(gcol, vec3(2.2)); vGh = position.y; vGc *= 0.75 + 0.5 * fract(off.z * 3.7); { vec2 e1 = vec2(1.0 / uMap.z, 0.0); vec3 gn = normalize(vec3(texture2D(tH, gu - e1.xy).r - texture2D(tH, gu + e1.xy).r, 2.0 * uMap.y, texture2D(tH, gu - e1.yx).r - texture2D(tH, gu + e1.yx).r)); vNormal = normalize(normalMatrix * mix(vec3(0.0, 1.0, 0.0), gn, 0.9)); }`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vGc; varying float vGh;\nvoid main() {').replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vGc * 0.55, vGc * vec3(1.35, 1.45, 0.95) + vec3(0.015, 0.02, 0.0), vGh);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.6; material.specularF90 = 0.12;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); };
    const q = new THREE.Mesh(g, mt); q.frustumCulled = false; q.receiveShadow = true; q.userData.air = true; root.add(q);
    q.onBeforeRender = () => { if (camera) { const e = camera.matrixWorld.elements; U.uMid.value.set(camera.position.x - e[8] * P * 0.34, 0, camera.position.z - e[10] * P * 0.34); } U.uT.value = G.time; g.instanceCount = Math.round(count * [1, 0.5, 0.22, 1][Perf.level]); }; return q; // (most of it lies in front of the camera)
  }
  // what a place really mirrors: the place itself, seen from somewhere in it, instead of only a painted sky
  function mirrorOf(root, at, blur) {
    if (typeof renderer === 'undefined' || !renderer || !real) return null; const s = new THREE.Scene(), par = root.parent, p0 = root.position.clone(), vis = root.visible, tm = renderer.toneMapping, l0 = LIN.value; s.add(root); root.visible = true; root.position.set(-at[0], -at[1], -at[2]); root.updateMatrixWorld(true); LIN.value = 0.62; renderer.shadowMap.needsUpdate = true;
    const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, blur ?? 0.02, 0.2, 1000).texture; pm.dispose(); LIN.value = l0; renderer.toneMapping = tm; root.position.copy(p0); root.visible = vis; if (par) par.add(root); else s.remove(root); root.updateMatrixWorld(true); renderer.shadowMap.needsUpdate = true; return t;
  }
  // does something as if the picture were being drawn right now (warm.js builds looks ahead: they depend on where they are drawn to)
  function ready(fn) { if (!tried) init(renderer); if (!on || !S) { fn(); return; } const tm = R.toneMapping, t = R.getRenderTarget(); R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(S.main); try { fn(); } finally { R.setRenderTarget(t); R.toneMapping = tm; } }
  return { init, render, ready, free, grains, mirrorOf, meadow, real, GLOWK, get on() { return on; }, get targets() { return S; } };
})();
