'use strict';
// ================= light around a fighter: the potion at work, and the wards (user, 2026-12-29: the old see-through eggs and green dots "let's cook") =================
// Potion: thin ribbons and fine sparks that wind up the body. Ward: a skin of light you only see along its edge, clear in the middle, so the fighter stays readable. One mesh, one draw; the light on the armor itself is in poise.js.
const Ward = (() => {
  let geo = null; function build() {
    const P = [], K = [], I = [], add = (p, k) => { P.push(...p); K.push(...k); return P.length / 3 - 1; };
    { const nu = 40, nv = 26; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu * TAU, e = j / nv * Math.PI; add([Math.sin(a) * Math.sin(e), Math.cos(e), Math.cos(a) * Math.sin(e)], [0, 0, 0, 0]); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } }
    for (let r = 0; r < 4; r++) { const n = 44; let b = 0; for (let i = 0; i <= n; i++) { const q = add([0, 0, 0], [1, i / n, -1, r]); add([0, 0, 0], [1, i / n, 1, r]); if (!i) b = q; } for (let i = 0; i < n; i++) { const a = b + i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
    for (let m = 0; m < 44; m++) { const s = (m * 0.618034) % 1, b = add([-1, -1, 0], [2, s, m, 0]); add([1, -1, 0], [2, s, m, 0]); add([-1, 1, 0], [2, s, m, 0]); add([1, 1, 0], [2, s, m, 0]); I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new V3(0, 1, 0), 1.6); g.userData.keep = true; return g;
  }
  const VS = `attribute vec4 aK; varying vec4 vK; varying vec3 vP; varying vec2 vS; varying float vR, vD; uniform float uT, uKind;
    vec3 path(float h, float r) { float a = r * 1.5708 + h * 5.4 + uT * 2.4, d = 0.44 + 0.10 * sin(h * 5.0 + r * 1.9 + uT) + 0.10 * (1.0 - h); return vec3(sin(a) * d, 0.05 + h * 1.95, cos(a) * d); }
    void main() { vK = aK; vS = vec2(0.0); vP = position; vR = 0.0; vec4 v; float my = step(0.5, aK.x) * step(0.5, uKind) + step(aK.x, 0.5) * step(uKind, 0.5);
      if (aK.x < 0.5) { vec3 e = vec3(0.60, 1.04, 0.60); v = modelViewMatrix * vec4(position * e + vec3(0.0, 1.06, 0.0), 1.0); vR = 1.0 - abs(dot(normalize(normalMatrix * (position / e)), normalize(v.xyz))); }
      else if (aK.x < 1.5) { v = modelViewMatrix * vec4(path(aK.y, aK.w), 1.0); vec4 w = modelViewMatrix * vec4(path(aK.y + 0.02, aK.w), 1.0); vec2 t = normalize(w.xy - v.xy + 1e-5); v.xy += vec2(-t.y, t.x) * aK.z * 0.060 * sin(3.1416 * aK.y); vS = vec2(aK.z, aK.y); }
      else { float h = fract(aK.y * 7.13 + uT * (0.35 + 0.4 * aK.y)), a = aK.z * 2.399 + h * 3.0 + uT * 0.8, d = 0.36 + 0.34 * fract(aK.y * 13.7); v = modelViewMatrix * vec4(sin(a) * d, 0.1 + h * 2.1, cos(a) * d, 1.0); v.xy += position.xy * (0.020 + 0.022 * fract(aK.y * 31.0)) * sin(3.1416 * h); vS = position.xy; }
      vD = -v.z; gl_Position = my > 0.5 ? projectionMatrix * v : vec4(2.0, 2.0, 2.0, 1.0); }`;
  const FS = `varying vec4 vK; varying vec3 vP; varying vec2 vS; varying float vR, vD; uniform float uT, uKind, uK; uniform vec3 uA, uB;
    float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float n2(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
    void main() { vec3 c; float a;
      if (vK.x < 0.5) { float w = atan(vP.x, vP.z), n = n2(vec2(cos(w) * 3.0 + 7.0, vP.y * 3.5 - uT * 1.5)) * 0.6 + n2(vec2(sin(w) * 7.0 + 9.0, vP.y * 8.0 - uT * 2.6)) * 0.4, line = pow(vR, 9.0) * (1.0 - smoothstep(0.985, 1.0, vR)), veil = pow(vR, 3.2) * smoothstep(0.42, 0.78, n);
        a = (line * 2.6 * smoothstep(0.40, 0.72, n) + veil * 0.75) * smoothstep(-0.98, -0.55, vP.y); c = mix(uA, uB, line * 0.7); }
      else if (vK.x < 1.5) { float t = fract(vS.y * 0.8 - uT * 0.85 + vK.w * 0.29), s = vS.x * vS.x, core = exp(-s * 26.0), run = pow(t, 2.6) * smoothstep(1.0, 0.94, t); a = (core + 0.26 * exp(-s * 4.0) * (1.0 - s)) * run * sin(3.1416 * vS.y); c = mix(uA, uB, core * run); }
      else { float s = dot(vS, vS); a = max(0.0, exp(-s * 4.5) - 0.011) * (0.65 + 0.35 * sin(uT * 9.0 + vK.z * 2.0)); c = mix(uA, uB, exp(-s * 12.0)); a *= 1.3; }
      a *= uK * smoothstep(0.7, 1.9, vD); if (a < 0.003) discard; a = min(a, 1.0); gl_FragColor = vec4(c * a, a * 0.45); }`; // (gone when the camera is right inside it)
  function mesh() {
    const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uKind: { value: 0 }, uK: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); m.forceSinglePass = true;
    const g = geo || (geo = build()), o = new THREE.Mesh(g, m); o.visible = false; o.renderOrder = 3; o.userData.k = 0; return o;
  }
  // kinds: [heals?, body color, edge color, strength]
  const LOOK = { heal: [1, 0x3fae3a, 0xf4ffb8, 3.2], riposte: [0, 0xaeb9c6, 0xffffff, 1.0], gold: [0, 0xd8922e, 0xffe9b0, 1.1], guard: [0, 0x2c6fd8, 0xbfe0ff, 1.15], tomb: [0, 0x4aa8e8, 0xe0f6ff, 1.6] };
  for (const k in LOOK) { LOOK[k][1] = new THREE.Color(LOOK[k][1]).convertSRGBToLinear(); LOOK[k][2] = new THREE.Color(LOOK[k][2]).convertSRGBToLinear(); }
  // once a picture for every fighter: which light, how strong; it swells and fades, it never pops
  function show(f, dt, tomb) {
    const o = f.aura, u = o.material.uniforms, on = !f.alive ? null : tomb ? 'tomb' : f.has('riposte') ? (f.has('defiant') ? 'gold' : 'riposte') : f.has('fortify') ? (f.has('defiant') ? 'gold' : 'guard') : f.healing ? 'heal' : null, d = o.userData;
    if (on && on !== d.on && (d.k < 0.25 || !d.on)) d.on = on; const same = on && on === d.on; d.k += ((same ? 1 : 0) - d.k) * (1 - Math.exp(-dt * (same ? 11 : on ? 14 : 5))); if (!same && d.k < 0.02) { d.k = 0; d.on = on; }
    const L = LOOK[d.on], hide = f.has('vanish') ? 0.1 : 1; o.visible = !!L && d.k > 0.01; const G2 = f.gritU; if (G2 && G2.uWard) G2.uWard.value.w = o.visible ? d.k * hide * (L[0] ? 0.3 : 0.4) : 0;
    if (!o.visible) return; u.uT.value = (G.time + f.id * 1.7) % 1000; u.uKind.value = L[0]; u.uK.value = d.k * L[3] * hide; u.uA.value.copy(L[1]); u.uB.value.copy(L[2]); if (G2 && G2.uWard) { const w = G2.uWard.value; w.x = L[1].r; w.y = L[1].g; w.z = L[1].b; }
  }
  return { mesh, show, LOOK };
})();
// ================= the shadow a fighter throws by firelight (user's New World clips: everybody stands on a clear shadow; ours had only a dark dot in the shade) =================
// One soft picture of a body lying on the floor, away from the great fire; same single quad as the dot it replaces. Only where the map names its fire (M.shade).
const FireShade = (() => {
  const L = 2.5, W = 1.7, FOOT = 0.62; let tex = null, geo = null;
  function make() {
    const c = document.createElement('canvas'), w = c.width = 128, h = c.height = 256, g = c.getContext('2d'), y = (m) => h - (m + FOOT) / (L + FOOT) * h, x = (m) => w / 2 + m / W * w;
    const part = (blur, a, draw) => { g.save(); g.filter = `blur(${blur}px)`; g.globalAlpha = a; g.fillStyle = '#000'; g.beginPath(); draw(); g.fill(); g.restore(); };
    part(9, 0.7, () => g.ellipse(x(0), y(0.02), w * 0.27, h * 0.085, 0, 0, 7)); part(4, 0.8, () => g.ellipse(x(0), y(0), w * 0.17, h * 0.045, 0, 0, 7)); // (where the feet are)
    part(6, 0.7, () => { g.moveTo(x(-0.2), y(0)); g.lineTo(x(-0.24), y(0.95)); g.lineTo(x(0.24), y(0.95)); g.lineTo(x(0.2), y(0)); }); part(9, 0.5, () => g.ellipse(x(0), y(1.15), w * 0.19, h * 0.17, 0, 0, 7)); part(10, 0.3, () => g.ellipse(x(0), y(1.85), w * 0.10, h * 0.055, 0, 0, 7));
    tex = new THREE.CanvasTexture(c); geo = new THREE.PlaneGeometry(W, L + FOOT).translate(0, (L - FOOT) / 2, 0); geo.userData.keep = true;
  }
  const N = new V3(), UP = new V3(0, 0, 1);
  // the ring under a fighter lies on the slope instead of cutting into it
  function lay(f) { const r = f.ring; if (!r || !r.visible) return; const x = f.pos.x, z = f.pos.z, q = 0.5; let a = groundH(x + q, z) - groundH(x - q, z), c = groundH(x, z + q) - groundH(x, z - q); if (Math.abs(a) > 0.7 || Math.abs(c) > 0.7) a = c = 0; const t = r.userData.t || (r.userData.t = [0, 0]); t[0] += (a - t[0]) * 0.25; t[1] += (c - t[1]) * 0.25; if (Math.abs(t[0]) + Math.abs(t[1]) < 0.004 && !r.userData.tilt) return; r.userData.tilt = true; const w = f.group.rotation.y, s = Math.sin(w), k = Math.cos(w); N.set(-t[0] * k + t[1] * s, 1, -t[0] * s - t[1] * k).normalize(); r.quaternion.setFromUnitVectors(UP, N); }
  return { put(f) { lay(f); const b = f.blob, s = G.map && G.map.shade; if (!b) return; if (!b.userData.dot) b.userData.dot = [b.geometry, b.material.map];
    if (!s) { if (b.userData.fire) { [b.geometry, b.material.map] = b.userData.dot; b.rotation.set(-Math.PI / 2, 0, 0); b.userData.fire = false; } return; }
    if (!tex) make(); if (!b.userData.fire) { b.geometry = geo; b.material.map = tex; b.rotation.order = 'YXZ'; b.userData.fire = true; }
    const dx = f.pos.x - s[0], dz = f.pos.z - s[1], d = Math.max(0.3, Math.hypot(dx, dz)), x = f.pos.x + dx / d * 1.8, z = f.pos.z + dz / d * 1.8; b.rotation.y = Math.atan2(dx, dz) + Math.PI - f.group.rotation.y; b.rotation.x = -Math.PI / 2 + Math.atan2(groundH(x, z) - groundH(f.pos.x, f.pos.z), 1.8); b.material.opacity = 0.96 - 0.22 * clamp((d - 8) / 26, 0, 1); } };
})();
