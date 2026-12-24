'use strict';
// "Greyhorn Pass": a small valley high in the mountains (1v1, 2v2, 3v3, free for all, practice). The hilly one:
// two tall hills, two ledges with a steep front and a ramp behind, and a gully with a stream across the middle.
// Every place exists twice (turned round the middle), so both teams get the same.
// big = the one of the wars (10 against 10): the same valley with more hills around it, camps farther out, and Cinderhorn's hollow at the west edge, as far from one camp as from the other.
function buildCrags(root, big) {
  const R = big ? 64 : 47, CAMP = big ? 54 : 38, LAIR = [-50, 0], inLair = (x, z, r) => big && Math.hypot(x - LAIR[0], z - LAIR[1]) < r, obstacles = [], M = { R, obstacles, torches: [], flames: [], ring: 0, menu: big ? [54, 24, 1] : [40, 20, 1] };
  const sm = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const HILLS = [[21, -11, 7.6, 7.8]], LEDGES = [[17, 21, 3.8, 8.5]], WATER = big ? 0.3 : 0.25; // x, z, height, size
  if (big) { HILLS.push([43, 23, 5.4, 6.2], [43, -23, 5.4, 6.2], [-4, 33, 2.2, 5]); LEDGES.push([-23, 40, 3.2, 7]); }
  const streamZ = M.stream = (x) => WATER * x + 3 * Math.sin(x * 0.12);
  // ---- the shape of the land ----
  const shape = (x, z) => {
    let h = 0.75 * Math.cos(0.17 * x + 0.09 * z) * Math.cos(0.13 * z - 0.08 * x) + 0.3 * Math.cos(0.31 * x - 0.27 * z);
    for (const s of [1, -1]) {
      for (const H of HILLS) { const dx = x - H[0] * s, dz = z - H[1] * s; h += H[2] * Math.exp(-(dx * dx + dz * dz) / (2 * H[3] * H[3])); }
      for (const LEDGE of LEDGES) { const dx = x - LEDGE[0] * s, dz = z - LEDGE[1] * s, r = Math.hypot(dx, dz) || 1e-6, back = (dx * 0.62 + dz * 0.78) * s / r, w = lerp(2.6, 9, sm(-0.1, 0.9, back)); // (steep towards the middle, a ramp on the side away from it)
      h += LEDGE[2] * (1 - sm(LEDGE[3] - w * 0.75, LEDGE[3] + w * 0.25, r)); }
    }
    const c = z - streamZ(x); h -= 2.7 * Math.exp(-c * c / 13);
    const f0 = big ? 10 : 5, f1 = big ? 18 : 12, flat = Math.max(1 - sm(f0, f1, Math.hypot(x, z - CAMP)), 1 - sm(f0, f1, Math.hypot(x, z + CAMP))); h = lerp(h, 0.6, flat); if (big) h = lerp(h, -0.4, 1 - sm(8.5, 14.5, Math.hypot(x - LAIR[0], z - LAIR[1]))); return h; // (level ground where the teams start)
  };
  const crag = (x, z) => Math.abs(Math.sin(x * 0.045 + 1.3 * Math.sin(z * 0.03))) * 0.6 + Math.abs(Math.sin(z * 0.052 - 1.1 * Math.sin(x * 0.037))) * 0.6;
  // real ridges: noise that is sharp on top, bent by itself, finer and finer (only outside the valley, where nobody walks)
  const hs = (i, j) => { let q = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; q = Math.imul(q ^ q >>> 13, 1274126177); return ((q ^ q >>> 16) >>> 0) / 4294967296; }, vn = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = sm(0, 1, x - i), b = sm(0, 1, z - j); return lerp(lerp(hs(i, j), hs(i + 1, j), a), lerp(hs(i, j + 1), hs(i + 1, j + 1), a), b); };
  const peaks = (x, z) => { const wx = x + 26 * (vn(x / 60 + 7, z / 60) - 0.5), wz = z + 26 * (vn(x / 60, z / 60 + 31) - 0.5); let s = 0, a = 0.55, f = 1 / 125, w = 1; for (let k = 0; k < 5; k++) { let n = 1 - Math.abs(2 * vn(wx * f + k * 17.3, wz * f - k * 9.1) - 1); n *= n * w; w = clamp(n * 1.7, 0, 1); s += n * a; a *= 0.42; f *= 2.13; } return s; };
  const land = (x, z) => { const r = Math.hypot(x, z), o = r - R; let h = shape(x, z); if (o > -7) h += 0.05 * Math.min(8, o + 7) ** 2; if (o > 0.4) { h = lerp(h, 4, sm(10, 40, o)) + 7 * sm(0.4, 5, o) * (0.75 + 0.25 * Math.sin(x * 0.4) * Math.cos(z * 0.37)) + Math.max(0, o - 4) * (Gfx.real ? 0.14 + 0.62 * peaks(x, z) : 0.2 + 0.42 * crag(x, z)) * sm(4, 40, o); if (o > 210) h -= (o - 210) * 0.5; } return h; };
  // The ground you walk on is the ground you see: heights on a grid, and between them the very triangles that are drawn
  const C = big ? 0.68 : 0.6, N = big ? 208 : 178, half = N * C / 2, H = new Float32Array((N + 1) * (N + 1)); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = land(i * C - half, j * C - half);
  M.ground = (x, z) => {
    const u = clamp((x + half) / C, 0, N - 1e-3), v = clamp((z + half) / C, 0, N - 1e-3), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (N + 1) + i;
    return a + b <= 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + N + 1] - H[k]) * b : H[k + N + 2] + (H[k + N + 1] - H[k + N + 2]) * (1 - a) + (H[k + 1] - H[k + N + 2]) * (1 - b);
  };
  const g0 = M.ground;
  M.film = { at: [0, 5, 14], env: 0.85, hemi: 0.2, sun: 2.0, fill: 0.2, ex: 0.72, sat: 0.9, con: 0.2, haze: 0.0052, fall: 0.03, hc: 0xa8bccd, sc: 0x5a4022, vig: 0.4, glow: 0.4, from: 1.8, ao: 1, sky: 1.3 }; // (gfx.js)

  // ---- light: a cold clear morning ----
  const sunDir = new V3(-44, 40, 30), sky = Gfx.real ? skyMat(0x5580b0, 0xc8d8e4, 0x8fa0ae, sunDir, 0.4, 1, true) : skyMat(0x2f62a8, 0xc4dcee, 0x8fa0ae, sunDir, 0.45, 0.45), dome = new THREE.Mesh(new THREE.SphereGeometry(640, 32, 16), sky); dome.renderOrder = -1; root.add(dome);
  M.env = envOf(sky, 0x6f7a80); M.fog = new THREE.Fog(0xb4c8d8, 70, 520);
  root.add(new THREE.HemisphereLight(0xcfe2ff, 0x6a5a7a, 0.6)); M.sun = sunLight(root, 0xffe6c4, 1.45, sunDir, 34); const fill = new THREE.DirectionalLight(0x9fc0ff, 0.25); fill.position.set(40, 25, -40); root.add(fill);

  // ---- the ground: grass in the low places, bare rock where it is steep, snow on top ----
  const grain = strokeTex();
  const K = (h) => new THREE.Color(h).convertSRGBToLinear(), GR = K(Gfx.real ? 0x5a7230 : 0x6f9434), DRY = K(Gfx.real ? 0x8f8044 : 0xb09a44), ROCK = K(Gfx.real ? 0x857c74 : 0x9a8a84), DARK = K(Gfx.real ? 0x5c5550 : 0x625470), SNOW = K(Gfx.real ? 0xd3dae4 : 0xeef4ff), GRAVEL = K(0x9a8468), PATH = K(0xb88a54);
  const tint = (x, z, c) => {
    const e = 0.7, r = Math.hypot(x, z), h = land(x, z), sl = Math.hypot(land(x + e, z) - land(x - e, z), land(x, z + e) - land(x, z - e)) / (2 * e), n = Math.sin(x * 0.41 + 2 * Math.sin(z * 0.23)) * Math.cos(z * 0.37 - Math.sin(x * 0.19)), n2 = Math.sin(x * 1.7 + z * 0.9) * Math.sin(z * 1.9 - x * 0.6);
    c.copy(GR).lerp(DRY, clamp(0.45 + n * 0.5 + n2 * 0.15, 0, 1)); c.lerp(PATH, 0.75 * (1 - sm(1.2, 3.2, Math.abs(x + 5 * Math.sin(z * 0.16)) + n2 * 0.5)) * (r < R ? 1 : 0)); c.lerp(GRAVEL, r < R + 6 ? 1 - sm(1.4, 3.4, Math.abs(z - streamZ(x)) + n2 * 0.4) : 0);
    const snow = sm(3.4, 5, h + n * 0.9 + n2 * 0.3); c.lerp(SNOW, r < R + 2 ? snow * 0.95 : 0); const st = sm(0.52, 0.85, sl + n2 * 0.08); if (st > 0) c.lerp(n2 > 0 ? ROCK : DARK, st);
    if (r > R + 2) { c.lerp(n2 > 0.1 ? ROCK : DARK, 0.6 * sm(2, 8, r - R)); c.lerp(SNOW, sm(14, 34, h + n * 6) * (1 - 0.75 * sm(0.8, 1.35, sl))); }
    return c;
  };
  // the same as shares of real surfaces: earth, gravel, rock, snow (what is left is grass); the color is then only a slight tint over them
  const real = Gfx.real && typeof Surf !== 'undefined' && Surf.on, shade = (x, z, c) => { if (!real) return tint(x, z, c); const n = Math.sin(x * 0.41 + 2 * Math.sin(z * 0.23)) * Math.cos(z * 0.37 - Math.sin(x * 0.19)), n2 = Math.sin(x * 0.13 - z * 0.07); return c.setRGB(1 + 0.1 * n, 1 + 0.05 * n2, 1 - 0.1 * n); }, splat = (x, z) => {
    const e = 0.7, r = Math.hypot(x, z), h = land(x, z), sl = Math.hypot(land(x + e, z) - land(x - e, z), land(x, z + e) - land(x, z - e)) / (2 * e), n = Math.sin(x * 0.41 + 2 * Math.sin(z * 0.23)) * Math.cos(z * 0.37 - Math.sin(x * 0.19)), n2 = Math.sin(x * 1.7 + z * 0.9) * Math.sin(z * 1.9 - x * 0.6); let S = [0, 0, 0, 0];
    const over = (i, k) => { k = clamp(k, 0, 1); S = S.map(v => v * (1 - k)); S[i] += k; };
    over(0, 0.35 * sm(0.45, 0.95, n + n2 * 0.4)); over(0, 0.95 * (1 - sm(1.1, 3.2, Math.abs(x + 5 * Math.sin(z * 0.16)) + n2 * 0.6)) * (r < R ? 1 : 0)); over(1, r < R + 6 ? 1 - sm(1.3, 3.2, Math.abs(z - streamZ(x)) + n2 * 0.5) : 0);
    over(2, sm(0.46, 0.8, sl + n2 * 0.1)); if (r > R + 2) over(2, 0.75 * sm(4, 16, r - R + n * 5)); over(3, r < R + 2 ? sm(3.9, 5.6, h + n * 0.9 + n2 * 0.4) * (1 - sm(0.6, 1.0, sl)) * 0.9 : sm(14, 38, h + n * 7 + n2 * 2) * (1 - 0.85 * sm(0.85, 1.6, sl + n2 * 0.15)));
    return S;
  };
  const c = new THREE.Color(), gmat = new THREE.MeshStandardMaterial({ map: grain, vertexColors: true, roughness: 1, envMapIntensity: 0.2 });
  {
    const n1 = N + 1, pos = new Float32Array(n1 * n1 * 3), uv = new Float32Array(n1 * n1 * 2), col = new Float32Array(n1 * n1 * 3), spl = new Float32Array(n1 * n1 * 4), ix = [];
    for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++, k++) {
      const x = i * C - half, z = j * C - half; pos[k * 3] = x; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = z; uv[k * 2] = x / 4; uv[k * 2 + 1] = z / 4; const r = Math.hypot(x, z); if (r < R + 6) { shade(x, z, c); col.set([c.r, c.g, c.b], k * 3); if (real) spl.set(splat(x, z), k * 4); }
      if (i < N && j < N && r < R + 4.5) ix.push(k, k + n1, k + 1, k + 1, k + n1, k + n1 + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(ix); if (real) g.setAttribute('spl', new THREE.BufferAttribute(spl, 4)); g.computeVertexNormals(); const m = new THREE.Mesh(g, gmat); m.receiveShadow = true; m.userData.air = true; root.add(m); // (air: not one of the things to hide behind, Phys knows the ground by its height)
    // the mountains around it, all the way to the horizon
    const A = Gfx.real ? 320 : 200, rs = [R + 3]; while (rs[rs.length - 1] < 420) rs.push(rs[rs.length - 1] + Math.max(1.3, (rs[rs.length - 1] - R) * (Gfx.real ? 0.05 : 0.085))); const p2 = [], u2 = [], c2 = [], i2 = [], s2 = [];
    rs.forEach((r, j) => { for (let i = 0; i <= A; i++) { const a = i / A * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r; p2.push(x, land(x, z) - (j ? 0 : 0.5), z); u2.push(x / 9, z / 9); shade(x, z, c); c2.push(c.r, c.g, c.b); if (real) s2.push(...splat(x, z)); if (i < A && j < rs.length - 1) { const k = j * (A + 1) + i; i2.push(k, k + A + 1, k + 1, k + 1, k + A + 1, k + A + 2); } } });
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2)); o.setAttribute('color', new THREE.Float32BufferAttribute(c2, 3)); o.setIndex(i2); if (real) o.setAttribute('spl', new THREE.Float32BufferAttribute(s2, 4)); o.computeVertexNormals(); const om = gmat.clone(), LAY = ['grass', 'dirt', 'gravel', 'rock', 'snow']; om.flatShading = !real; Paint.world(gmat, { size: 0.16, stroke: 0.6, grain: 4, gr: [0.2, 0.25, 0.2, 0.3], tex: ['grass', 1, 1.3, 0.6], land: LAY, rough: 0.95, env: 0.5 }); Paint.world(om, { size: 0.03, stroke: 0.7, grain: 4, gr: [0.04, 0.4, 0.3, 0.3], tex: ['grass', 1, 1.6, 0.6], land: LAY, big: 3.2, rough: 0.95, env: 0.5 }); const far = new THREE.Mesh(o, om); far.userData.air = true; root.add(far);
  }
  // ---- the stream ----
  const water = makeTex(128, (g, s) => { g.fillStyle = '#3f9cc8'; g.fillRect(0, 0, s, s); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(225,248,255,${Math.random() * 0.75})`; g.lineWidth = 1 + Math.random() * 2; const y = Math.random() * s, x = Math.random() * s, l = 15 + Math.random() * 40; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + rand(-5, 5), x + l, y); g.stroke(); } }, 1);
  {
    const pos = [], uv = [], ix = []; let k = 0; for (let x = -R - 4; x <= R + 4; x += 0.5, k++) { const z = streamZ(x), dz = 0.25 + 0.36 * Math.cos(x * 0.12), L = Math.hypot(1, dz), w = (real ? 1.15 : 0.85) + 0.2 * Math.sin(x * 0.7); for (const s of [1, -1]) { const X = x - dz / L * w * s, Z = z + w / L * s; pos.push(X, land(X, Z) + 0.07, Z); uv.push(x / 3, s); } if (k) { const a = k * 2 - 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const wm = real ? new THREE.MeshStandardMaterial({ color: 0x0e1f1d, transparent: true, opacity: 0.8, roughness: 0.06, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: water, transparent: true, opacity: 0.8, roughness: 0.15, side: THREE.DoubleSide, envMapIntensity: 0.9 });
    // clear, dark, running: two layers of ripples against each other, white water at the banks and where it falls
    if (real) { wm.userData.env = 1.0; wm.onBeforeCompile = (s) => { s.uniforms.uW = { value: Gfx.grains()[0] }; s.uniforms.uWt = M.waterT = { value: 0 }; s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vWu; varying vec3 vWp;\nvoid main() {\n vWu = uv; vWp = position;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform sampler2D uW; uniform float uWt; varying vec2 vWu; varying vec3 vWp;\nvoid main() {\n vec2 wa = vec2(vWu.x * 0.55 + uWt * 0.16, vWu.y * 0.24), wb = vec2(vWu.x * 1.25 + uWt * 0.30, vWu.y * 0.5 + 0.3); vec4 w1 = texture2D(uW, wa), w2 = texture2D(uW, wb);')
        .replace('#include <color_fragment>', 'float bank = smoothstep(0.55, 1.0, abs(vWu.y)), foam = smoothstep(0.76, 0.95, w1.b * 0.55 + w2.b * 0.45 + bank * 0.24 + 0.10 * w1.a); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.80, 0.82), foam * 0.75); diffuseColor.a = mix(mix(diffuseColor.a, 0.35, bank), 0.92, foam);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4((w1.r + w2.r - 1.0) * 0.9, 0.0, (w1.g + w2.g - 1.0) * 0.9, 0.0)).xyz); roughnessFactor = mix(roughnessFactor, 0.7, foam);'); }; }
    const m = new THREE.Mesh(g, wm); m.receiveShadow = true; root.add(m);
  }

  // ---- things to hide behind ----
  const P = Paint.place(real ? { rock: 0x64615b, stone: 0x7c776e, trimst: 0x9c958a } : { rock: 0x94867e, stone: 0x9a8a80, trimst: 0xb8a690 }, { edge: 0.3, depth: 1.5, hol: 0.7, tex: { rock: ['rock', 3.4], stone: 'stone', trimst: 'stone', wood: 'wood' } }), rock = Paint.world(stone({ color: 0x94867e, flatShading: true }), { tex: ['rock', 3, 1.5, 0.7] }), brick = real ? stone({}) : stone({ map: brickTex(2, 1) }), brickT = real ? stone({}) : stone({ map: brickTex(3, 2, true) }), wood = new THREE.MeshStandardMaterial({ map: real ? null : woodTex(), roughness: 0.95 }), bark = Paint.world(stone({ color: 0x5e3c26 }), { tex: ['bark', 1.6, 1.6, 0.7] }), slabs = []; Paint.world(brick, { moss: 0.7, tex: ['wall', 2.9, 1.4, 0.7], tint: [0.8, 0.86, 0.95] }); Paint.world(brickT, { moss: 0.7, tex: ['wall', 2.9, 1.4, 0.7], tint: [0.8, 0.86, 0.95] }); Paint.world(wood, { tex: ['wood', 1.2] });
  const low = (x, z, r) => { let m = 1e9; for (let i = 0; i < 8; i++) m = Math.min(m, g0(x + Math.cos(i / 8 * TAU) * r, z + Math.sin(i / 8 * TAU) * r)); return m; };
  const bould = [], caps = [], trunks = [], crowns = [], stones = [];
  const both = (list, fn) => { for (const q of list) for (const s of [1, -1]) if (!inLair(q[0] * s, q[1] * s, 11.5)) fn(q[0] * s, q[1] * s, q, s); }, more = (l) => (big ? l : []); // (more: only on the big one)
  both([[8, 14, 1.5], [-5, 9.5, 1.2], [13, -2.5, 1.5], [-18, 3, 1.3], [-31, 4, 1.9], [34, -3, 1.5], [6, 25, 1.4], [-6, 30, 1.1], [29, 26, 1.8], [38, 14, 1.8], [-37, 19, 1.6], [-26, 33, 1.5], [17, 35, 1.3], ...more([[47, 12, 1.6], [53, -12, 1.7], [31, 38, 1.8], [-36, 42, 1.6], [8, 42, 1.3], [-9, 44, 1.2], [50, 33, 1.7], [-52, 30, 1.6], [38, -30, 1.4], [56, 3, 1.5]])], (x, z, [, , r]) => { const y = low(x, z, r * 0.7); bould.push([x, y + r * 0.5, z, x, r * 1.12, r * 0.98, r * 1.08]); if (y > 1.4) caps.push([x, y + r * 0.86, z, x, r * 0.85, r * 0.62, r * 0.82]); obstacles.push({ t: 'c', x, z, r: r * 1.03, h: y + r * 1.4 }); });
  const wallAt = (x, z, hx, hz, h, mat) => { const y = Math.min(low(x, z, Math.max(hx, hz)), g0(x, z)), t = g0(x, z) + h; put(root, new THREE.BoxGeometry(hx * 2, t - y + 0.4, hz * 2), mat || brick, x, (t + y - 0.4) / 2, z); copeOn(slabs, x, z, hx, hz, t); obstacles.push({ t: 'b', x, z, hx, hz, h: t, top: t }); };
  both([[0, 18, 2.3, 0.45, 1.5], [16, 18, 2.6, 0.45, 1.4], [21, 23, 0.45, 2.2, 2.7], [31, 14, 0.45, 2.4, 2.4], [-8, 15, 2, 0.45, 2.6], [-11, 27, 0.45, 2, 1.4], ...more([[13, 45, 2.4, 0.45, 1.5], [-20, 33.5, 2.4, 0.45, 1.4], [27, 31, 0.45, 2.3, 2.5], [39, 6, 0.45, 2.4, 1.5], [44, 27, 2.2, 0.45, 2.4], [0, 41, 2.6, 0.45, 1.5]])], (x, z, q) => wallAt(x, z, q[2], q[3], q[4]));
  both([[23, -13]], (x, z, q, s) => { const y = low(x, z, 1.7), t = g0(x, z) + (s > 0 ? 5.2 : 5.2); put(root, new THREE.CylinderGeometry(1.6, 1.85, t - y, 14), brickT, x, (t + y) / 2, z); many(root, new THREE.BoxGeometry(0.7, 0.8, 0.5), brickT, [0, 1, 2, 3, 5].map(i => [x + Math.sin(i / 7 * TAU) * 1.35, t + 0.3, z + Math.cos(i / 7 * TAU) * 1.35, i / 7 * TAU])); obstacles.push({ t: 'c', x, z, r: 1.85, h: t }); });
  both([[3.5, -6], [8, -5.2], [-9, 7], [32, 2], [-14, 20], ...more([[46, -15], [51, 20], [-30, 37], [22, 48]])], (x, z, q, s) => { const h = 2.1 + Math.abs(x * 7 % 9) / 10; const y = low(x, z, 0.5); stones.push([x, y + h / 2 - 0.1, z, x + z, 1, h + 0.3, 1, 0.07 * s, 0.05]); obstacles.push({ t: 'c', x, z, r: 0.6, h: y + h }); });
  both([[-28, 12], [-33, 13], [-30, 25], [-41, 8], [-20, 36], [-13, 40], [33, 20], [41, 4], [30, 33], [22, 39], [-39, 27], [43, -8], [10, 33], [-24, 28], [36, -12], [-17, 24], ...more([[-34, 34], [-45, 35], [-40, 45], [-28, 50], [37, 45], [44, 38], [30, 52], [54, 24], [57, -6], [58, 12], [48, -32], [55, -20], [-49, 22], [-57, 18], [35, 33], [-25, 57], [25, 56], [-15, 34]])], (x, z) => { const i = Math.abs(x * 3 + z) | 0, k = 1 + (i * 37 % 10) / 18, y = low(x, z, 0.4); trunks.push([x, y + 1.6 * k, z, i, k]); crowns.push([x, y + 4.5 * k, z, i, 2.05 * k, 5.9 * k, 2.05 * k]); obstacles.push({ t: 'c', x, z, r: 0.45 * k, h: y + 7 }); });
  const deco = []; for (let i = 0; i < (big ? 420 : 260); i++) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * R, x = Math.cos(a) * d, z = Math.sin(a) * d, nearS = Math.abs(z - streamZ(x)) < 3; if (inLair(x, z, 10) || !nearS && Math.random() < 0.55) continue; deco.push([x, g0(x, z) + 0.03, z, a, rand(0.08, nearS ? 0.3 : 0.2)]); }
  // the rim: broken cliffs, so it is plain to see where the valley ends
  const RIM = big ? 100 : 74; for (let i = 0; i < RIM; i++) { const a = i / RIM * TAU + rand(-0.03, 0.03), r = R + rand(2.4, 3.4), x = Math.sin(a) * r, z = Math.cos(a) * r, s = rand(1.7, 2.7), h = rand(1.6, 3.4), y = g0(Math.sin(a) * (R + 0.5), Math.cos(a) * (R + 0.5)); bould.push([x, y + h * 0.35, z, a * 5, s, h, s * 0.9, rand(-0.2, 0.2), rand(-0.2, 0.2)]); if (i % 2) caps.push([x, y + h * 0.75, z, a * 5, s * 0.72, h * 0.7, s * 0.68]); }
  for (let i = 0; i < 170; i++) { const a = rand(0, TAU), r = R + rand(7, 60), x = Math.sin(a) * r, z = Math.cos(a) * r, k = rand(0.8, 1.6), y = land(x, z); trunks.push([x, y + 1.6 * k, z, 0, k]); crowns.push([x, y + 4.5 * k, z, a, 2.05 * k, 5.9 * k, 2.05 * k]); }
  Paint.prop(root, 'slab', P, slabs);
  if (Rocks.on) { const bm = Rocks.mat({ snow: big ? 1.6 : 1.3, moss: 0.5 }), inn = bould.slice(0, -RIM), rim = bould.slice(-RIM), have = (...l) => l.filter(Rocks.has), T = (l, k) => l.map(q => { const w = [...q]; w[4] *= k; w[5] *= k * 1.35; w[6] *= k; return w; });
    Rocks.lay(root, ['rockA'], bm, T(inn, 1.06)); Rocks.lay(root, have('rockA', 'rockB', 'rockA', 'rockC'), bm, T(rim, 1.15)); Rocks.lay(root, ['rockAf'], bm, deco, false);
    if (Rocks.has('rockB')) Rocks.lay(root, ['rockB'], bm, stones.map(q => [q[0], q[1], q[2], q[3], 0.78, q[5] * 0.5, 0.78, q[7], q[8]])); else many(root, new THREE.CylinderGeometry(0.42, 0.62, 1, 5), rock, stones); }
  else { for (const [n, i] of [['rockA', 0], ['rockB', 1]]) Paint.prop(root, n, P, bould.filter((_, k) => k % 2 === i)); Paint.prop(root, 'rockB', Paint.place({ rock: 0xeef4ff }), caps, false); many(root, new THREE.CylinderGeometry(0.42, 0.62, 1, 5), rock, stones); Paint.prop(root, 'rockA', P, deco, false); }
  if (real && Firs.on) { const near = trunks.length - 170, T = trunks.map(([x, y, z, a, k], i) => [x, y - 1.6 * k - 0.15, z, i * 2.4, 8.6 * k, 0.95 + (i * 7 % 5) * 0.07]); Firs.plant(root, T.slice(0, near), bark, false, 0.35); Firs.plant(root, T.slice(near), bark, true, 0.18); }
  else many(root, new THREE.CylinderGeometry(0.2, 0.36, 3.6, 7), bark, trunks), Paint.prop(root, 'pine', Paint.place({ pine: 0x2c6e4a, snowy: 0xe4eefa }), crowns);
  // grass
  const blade = bladeGeo(0.24, 0.07);
  const tufts = []; for (let i = 0; i < (big ? 5600 : 3600); i++) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * R, x = Math.cos(a) * d, z = Math.sin(a) * d, y = g0(x, z); if (y > 3.6 || inLair(x, z, 9.5) || Math.abs(z - streamZ(x)) < 2 || Math.abs(x + 5 * Math.sin(z * 0.16)) < 2 || Math.abs(g0(x + 0.5, z) - g0(x - 0.5, z)) + Math.abs(g0(x, z + 0.5) - g0(x, z - 0.5)) > 0.7) continue; tufts.push([x, y, z, a, rand(0.7, 1.5)]); } const old = !Gfx.meadow || !Gfx.real || !Gfx.on; if (old) many(root, blade, stone({ color: 0x86a83a, side: THREE.DoubleSide }), tufts, false);
  else { const n = N + 1, gr = new Float32Array(n * n), col = new Float32Array(n * n * 3); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const x = i * C - half, z = j * C - half, y = H[k]; if (Math.hypot(x, z) > R + 6) continue; tint(x, z, c); col.set([c.r, c.g, c.b], k * 3); const sl = Math.abs(g0(x + 0.5, z) - g0(x - 0.5, z)) + Math.abs(g0(x, z + 0.5) - g0(x, z - 0.5)); gr[k] = (1 - sm(2.7, 3.8, y)) * (1 - sm(0.45, 0.85, sl)) * sm(1.3, 2.6, Math.abs(z - streamZ(x))) * sm(1.2, 2.8, Math.abs(x + 5 * Math.sin(z * 0.16))) * (inLair(x, z, 9.5) ? 0 : 1); } Gfx.meadow(root, { n, half, step: C, H, col, grass: gr }, 17000, 34); }
  // ---- where the teams start: a fire and two banners each ----
  const cloth = ['#2456b0', '#a82a22'].map(k => new THREE.MeshStandardMaterial({ map: clothTex(k), side: THREE.DoubleSide, roughness: 0.85 })); cloth.forEach(m => Paint.world(m, { size: 0.8 }));
  for (const s of [1, -1]) {
    const F = (CAMP + 5.5) * s, B = (CAMP + 2) * s; fireAt(M, root, 0, g0(0, F), F, 1.1, 1.4, 14); obstacles.push({ t: 'c', x: 0, z: F, r: 0.7, h: g0(0, F) + 0.6 });
    for (const q of big ? [-11.5, 11.5] : [-7.5, 7.5]) { const y = g0(q, B); put(root, new THREE.CylinderGeometry(0.06, 0.09, 5.4, 6), wood, q, y + 2.6, B); put(root, clothGeo(1.4, 2.5), cloth[s > 0 ? 0 : 1], q + 0.8, y + 3.9, B); obstacles.push({ t: 'c', x: q, z: B, r: 0.2, h: y + 5.3 }); }
    if (big) { const tents = []; for (const [x, z] of [[14.5, CAMP + 1], [-14.5, CAMP + 1], [7, CAMP + 6.8], [-7, CAMP + 6.8]]) { const y = low(x, z * s, 1.8); tents.push([x, y, z * s, Math.atan2(-x, -(z - CAMP + 8) * s)]); obstacles.push({ t: 'c', x, z: z * s, r: 2.45, h: y + 3.4 }); } Paint.prop(root, 'tent', Paint.place({ team: s > 0 ? 0x2f62b8 : 0xb8382c, white: 0xe8d4b0 }), tents); }
  }
  if (big) {
    M.lair = new V3(LAIR[0], 0, LAIR[1]); M.lane = 32; beastLair(M, root, M.lair, 9.5);
    // its ring of rocks, open to the middle and to both camps
    const ring = []; for (const [dx, dz, r] of [[-10.8, 0, 1.9], [-7.6, 7.8, 1.7], [-7.6, -7.8, 1.7], [2.2, 11, 1.5], [2.2, -11, 1.5], [9.6, 6.2, 1.2], [9.6, -6.2, 1.2]]) { const x = LAIR[0] + dx, z = LAIR[1] + dz, y = low(x, z, r * 0.7); ring.push([x, y + r * 0.8, z, dx + dz, r * 1.5, r * 2.5, r * 1.5, dz * 0.012, dx * 0.012]); obstacles.push({ t: 'c', x, z, r: r * 0.9, h: y + r * 1.9 }); }
    if (Rocks.has('rockB')) Rocks.lay(root, ['rockB'], Rocks.mat({ moss: 0.5, snow: 1.6 }), ring.map(q => [q[0], q[1], q[2], q[3], q[4] * 0.62, q[5] * 0.54, q[6] * 0.62, q[7], q[8]])); else many(root, new THREE.CylinderGeometry(0.42, 0.62, 1, 5), rock, ring);
  }
  // ---- snow in the wind ----
  const fl = new Float32Array(420 * 3); for (let i = 0; i < 420; i++) { fl[i * 3] = rand(-45, 45); fl[i * 3 + 1] = rand(0, 16); fl[i * 3 + 2] = rand(-45, 45); } const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fl, 3)); const flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.75, depthWrite: false })); flakes.frustumCulled = false; root.add(flakes);

  // the little map shows the hills: light = high, dark = low
  M.mini = document.createElement('canvas'); M.mini.width = M.mini.height = 96; { const g = M.mini.getContext('2d'), im = g.createImageData(96, 96); for (let j = 0; j < 96; j++) for (let i = 0; i < 96; i++) { const x = -(i / 95 * 2 - 1) * R, z = -(j / 95 * 2 - 1) * R, k = (j * 96 + i) * 4, v = clamp((g0(x, z) + 2.5) / 9, 0, 1), l = clamp((g0(x - 0.8, z) - g0(x + 0.8, z)) * 0.18, -0.2, 0.2); im.data[k] = 40 + 165 * v + 130 * l; im.data[k + 1] = 50 + 160 * v + 130 * l; im.data[k + 2] = 55 + 165 * v + 130 * l; im.data[k + 3] = Math.hypot(x, z) < R ? 190 : 0; } g.putImageData(im, 0, 0); }

  if (big) M.spawns = (team, i) => { const s = team ? -1 : 1, x = ((i % 5) - 2 + (i % 10 > 4 ? 0.5 : 0)) * 3.4; return { p: new V3(x * s, 0, s * (CAMP - 3 + Math.floor((i % 10) / 5) * 3)), yaw: team ? 0 : Math.PI }; };
  else M.spawns = (team, i) => { const s = team ? -1 : 1, x = [0, -3.5, 3.5][i % 3]; return { p: new V3(x * s, 0, s * (x ? 37 : 39)), yaw: team ? 0 : Math.PI }; };
  M.update = (dt, t) => {
    flicker(M, dt, t); sky.uniforms.t.value = t; water.offset.x = -t * 0.22 % 1; if (M.waterT) M.waterT.value = t % 600; if (real) Firs.tick(t);
    const a = fg.attributes.position; for (let i = 0; i < 420; i++) { let y = a.getY(i) - dt * (0.7 + (i % 5) * 0.15), x = a.getX(i) + dt * (1.6 + Math.sin(t * 0.7 + i) * 0.8); if (y < -2) y = 16; if (x > 45) x = -45; a.setY(i, y); a.setX(i, x); } a.needsUpdate = true;
    const p = G.filmAt || (G.state !== 'menu' && G.camSubject ? G.camSubject.pos : { x: 0, z: 0 }), q = 68 / 2048 * 16, x = Math.round(p.x / q) * q, z = Math.round(p.z / q) * q; if (big) { flakes.position.set(x, 0, z); if (M.lava) M.lava.opacity = 0.75 + 0.18 * Math.sin(t * 1.3) + 0.07 * Math.sin(t * 3.7); } M.sun.target.position.set(x, 0, z); M.sun.position.set(x + sunDir.x, sunDir.y, z + sunDir.z);
  };
  return M;
}
