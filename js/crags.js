'use strict';
// "Greyhorn Pass": a small valley high in the mountains (1v1, 2v2, 3v3, free for all, practice). The hilly one:
// two tall hills, two ledges with a steep front and a ramp behind, and a gully with a stream across the middle.
// Every place exists twice (turned round the middle), so both teams get the same.
function buildCrags(root) {
  const R = 47, obstacles = [], M = { R, obstacles, torches: [], flames: [], ring: 0, menu: [40, 20, 1] };
  const sm = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const HILL = [21, -11, 7.6, 7.8], LEDGE = [17, 21, 3.8, 8.5]; // x, z, height, size
  const streamZ = (x) => 0.25 * x + 3 * Math.sin(x * 0.12);
  // ---- the shape of the land ----
  const shape = (x, z) => {
    let h = 0.75 * Math.cos(0.17 * x + 0.09 * z) * Math.cos(0.13 * z - 0.08 * x) + 0.3 * Math.cos(0.31 * x - 0.27 * z);
    for (const s of [1, -1]) {
      let dx = x - HILL[0] * s, dz = z - HILL[1] * s; h += HILL[2] * Math.exp(-(dx * dx + dz * dz) / (2 * HILL[3] * HILL[3]));
      dx = x - LEDGE[0] * s; dz = z - LEDGE[1] * s; const r = Math.hypot(dx, dz) || 1e-6, back = (dx * 0.62 + dz * 0.78) * s / r, w = lerp(2.6, 9, sm(-0.1, 0.9, back)); // (steep towards the middle, a ramp on the side away from it)
      h += LEDGE[2] * (1 - sm(LEDGE[3] - w * 0.75, LEDGE[3] + w * 0.25, r));
    }
    const c = z - streamZ(x); h -= 2.7 * Math.exp(-c * c / 13);
    const flat = Math.max(1 - sm(5, 12, Math.hypot(x, z - 38)), 1 - sm(5, 12, Math.hypot(x, z + 38))); return lerp(h, 0.6, flat); // (level ground where the teams start)
  };
  const crag = (x, z) => Math.abs(Math.sin(x * 0.045 + 1.3 * Math.sin(z * 0.03))) * 0.6 + Math.abs(Math.sin(z * 0.052 - 1.1 * Math.sin(x * 0.037))) * 0.6;
  const land = (x, z) => { const r = Math.hypot(x, z), o = r - R; let h = shape(x, z); if (o > -7) h += 0.05 * Math.min(8, o + 7) ** 2; if (o > 0.4) { h = lerp(h, 4, sm(10, 40, o)) + 7 * sm(0.4, 5, o) * (0.75 + 0.25 * Math.sin(x * 0.4) * Math.cos(z * 0.37)) + Math.max(0, o - 4) * (0.2 + 0.42 * crag(x, z)) * sm(4, 40, o); if (o > 210) h -= (o - 210) * 0.5; } return h; };
  // The ground you walk on is the ground you see: heights on a grid, and between them the very triangles that are drawn
  const C = 0.6, N = 178, half = N * C / 2, H = new Float32Array((N + 1) * (N + 1)); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = land(i * C - half, j * C - half);
  M.ground = (x, z) => {
    const u = clamp((x + half) / C, 0, N - 1e-3), v = clamp((z + half) / C, 0, N - 1e-3), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (N + 1) + i;
    return a + b <= 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + N + 1] - H[k]) * b : H[k + N + 2] + (H[k + N + 1] - H[k + N + 2]) * (1 - a) + (H[k + 1] - H[k + N + 2]) * (1 - b);
  };
  const g0 = M.ground;

  // ---- light: a cold clear morning ----
  const sunDir = new V3(-44, 40, 30), sky = skyMat(0x2f62a8, 0xc4dcee, 0x8fa0ae, sunDir, 0.45, 0.45), dome = new THREE.Mesh(new THREE.SphereGeometry(640, 32, 16), sky); dome.renderOrder = -1; root.add(dome);
  M.env = envOf(sky, 0x6f7a80); M.fog = new THREE.Fog(0xb4c8d8, 70, 520);
  root.add(new THREE.HemisphereLight(0xcfe2ff, 0x6a6458, 0.55)); M.sun = sunLight(root, 0xffe6c4, 1.45, sunDir, 34); const fill = new THREE.DirectionalLight(0x9fc0ff, 0.25); fill.position.set(40, 25, -40); root.add(fill);

  // ---- the ground: grass in the low places, bare rock where it is steep, snow on top ----
  const grain = makeTex(256, (g, s) => { g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, s, s); for (let i = 0; i < 7000; i++) { const v = Math.random() < 0.5 ? 255 : 90; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.32})`; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1 + Math.random() * 3); } }, 1);
  const K = (h) => new THREE.Color(h).convertSRGBToLinear(), GR = K(0x6d7a45), DRY = K(0x9a8a58), ROCK = K(0x77736f), DARK = K(0x4e4b4a), SNOW = K(0xeef4fa), GRAVEL = K(0x7c7466), PATH = K(0x8a7354);
  const tint = (x, z, c) => {
    const e = 0.7, r = Math.hypot(x, z), h = land(x, z), sl = Math.hypot(land(x + e, z) - land(x - e, z), land(x, z + e) - land(x, z - e)) / (2 * e), n = Math.sin(x * 0.41 + 2 * Math.sin(z * 0.23)) * Math.cos(z * 0.37 - Math.sin(x * 0.19)), n2 = Math.sin(x * 1.7 + z * 0.9) * Math.sin(z * 1.9 - x * 0.6);
    c.copy(GR).lerp(DRY, clamp(0.45 + n * 0.5 + n2 * 0.15, 0, 1)); c.lerp(PATH, 0.75 * (1 - sm(1.2, 3.2, Math.abs(x + 5 * Math.sin(z * 0.16)) + n2 * 0.5)) * (r < R ? 1 : 0)); c.lerp(GRAVEL, r < R + 6 ? 1 - sm(1.4, 3.4, Math.abs(z - streamZ(x)) + n2 * 0.4) : 0);
    const snow = sm(3.4, 5, h + n * 0.9 + n2 * 0.3); c.lerp(SNOW, r < R + 2 ? snow * 0.95 : 0); const st = sm(0.52, 0.85, sl + n2 * 0.08); if (st > 0) c.lerp(n2 > 0 ? ROCK : DARK, st);
    if (r > R + 2) { c.lerp(n2 > 0.1 ? ROCK : DARK, 0.6 * sm(2, 8, r - R)); c.lerp(SNOW, sm(14, 34, h + n * 6) * (1 - 0.75 * sm(0.8, 1.35, sl))); }
    return c;
  };
  const c = new THREE.Color(), gmat = new THREE.MeshStandardMaterial({ map: grain, vertexColors: true, roughness: 1, envMapIntensity: 0.2 });
  {
    const n1 = N + 1, pos = new Float32Array(n1 * n1 * 3), uv = new Float32Array(n1 * n1 * 2), col = new Float32Array(n1 * n1 * 3), ix = [];
    for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++, k++) {
      const x = i * C - half, z = j * C - half; pos[k * 3] = x; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = z; uv[k * 2] = x / 4; uv[k * 2 + 1] = z / 4; const r = Math.hypot(x, z); if (r < R + 6) { tint(x, z, c); col.set([c.r, c.g, c.b], k * 3); }
      if (i < N && j < N && r < R + 4.5) ix.push(k, k + n1, k + 1, k + 1, k + n1, k + n1 + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, gmat); m.receiveShadow = true; root.add(m);
    // the mountains around it, all the way to the horizon
    const A = 200, rs = [R + 3]; while (rs[rs.length - 1] < 420) rs.push(rs[rs.length - 1] + Math.max(1.3, (rs[rs.length - 1] - R) * 0.085)); const p2 = [], u2 = [], c2 = [], i2 = [];
    rs.forEach((r, j) => { for (let i = 0; i <= A; i++) { const a = i / A * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r; p2.push(x, land(x, z) - (j ? 0 : 0.5), z); u2.push(x / 9, z / 9); tint(x, z, c); c2.push(c.r, c.g, c.b); if (i < A && j < rs.length - 1) { const k = j * (A + 1) + i; i2.push(k, k + A + 1, k + 1, k + 1, k + A + 1, k + A + 2); } } });
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2)); o.setAttribute('color', new THREE.Float32BufferAttribute(c2, 3)); o.setIndex(i2); o.computeVertexNormals(); const om = gmat.clone(); om.flatShading = true; root.add(new THREE.Mesh(o, om));
  }
  // ---- the stream ----
  const water = makeTex(128, (g, s) => { g.fillStyle = '#5f93ab'; g.fillRect(0, 0, s, s); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(235,248,255,${Math.random() * 0.5})`; g.lineWidth = 1 + Math.random() * 2; const y = Math.random() * s, x = Math.random() * s, l = 15 + Math.random() * 40; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + rand(-5, 5), x + l, y); g.stroke(); } }, 1);
  {
    const pos = [], uv = [], ix = []; let k = 0; for (let x = -R - 4; x <= R + 4; x += 0.5, k++) { const z = streamZ(x), dz = 0.25 + 0.36 * Math.cos(x * 0.12), L = Math.hypot(1, dz), w = 0.85 + 0.2 * Math.sin(x * 0.7); for (const s of [1, -1]) { const X = x - dz / L * w * s, Z = z + w / L * s; pos.push(X, land(X, Z) + 0.07, Z); uv.push(x / 3, s); } if (k) { const a = k * 2 - 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: water, transparent: true, opacity: 0.8, roughness: 0.15, side: THREE.DoubleSide, envMapIntensity: 0.9 })); m.receiveShadow = true; root.add(m);
  }

  // ---- things to hide behind ----
  const rock = stone({ color: 0x77736f, flatShading: true }), cap = stone({ color: 0xe8f0f6, flatShading: true }), brick = stone({ map: brickTex(2, 1) }), brickT = stone({ map: brickTex(3, 2, true) }), wood = new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.95 }), bark = stone({ color: 0x4a372a }), leaf = stone({ color: 0x33503c, flatShading: true });
  const low = (x, z, r) => { let m = 1e9; for (let i = 0; i < 8; i++) m = Math.min(m, g0(x + Math.cos(i / 8 * TAU) * r, z + Math.sin(i / 8 * TAU) * r)); return m; };
  const bould = [], caps = [], trunks = [], crowns = [], tops = [], stones = [];
  const both = (list, fn) => { for (const q of list) for (const s of [1, -1]) fn(q[0] * s, q[1] * s, q, s); };
  both([[8, 14, 1.5], [-5, 9.5, 1.2], [13, -2.5, 1.5], [-18, 3, 1.3], [-31, 4, 1.9], [34, -3, 1.5], [6, 25, 1.4], [-6, 30, 1.1], [29, 26, 1.8], [38, 14, 1.8], [-37, 19, 1.6], [-26, 33, 1.5], [17, 35, 1.3]], (x, z, [, , r]) => { const y = low(x, z, r * 0.7); bould.push([x, y + r * 0.5, z, x, r * 1.12, r * 0.98, r * 1.08]); if (y > 1.4) caps.push([x, y + r * 0.86, z, x, r * 0.85, r * 0.62, r * 0.82]); obstacles.push({ t: 'c', x, z, r: r * 1.03, h: y + r * 1.4 }); });
  const wallAt = (x, z, hx, hz, h, mat) => { const y = Math.min(low(x, z, Math.max(hx, hz)), g0(x, z)), t = g0(x, z) + h; put(root, new THREE.BoxGeometry(hx * 2, t - y + 0.4, hz * 2), mat || brick, x, (t + y - 0.4) / 2, z); obstacles.push({ t: 'b', x, z, hx, hz, h: t }); };
  both([[0, 18, 2.3, 0.45, 1.5], [16, 18, 2.6, 0.45, 1.4], [21, 23, 0.45, 2.2, 2.7], [31, 14, 0.45, 2.4, 2.4], [-8, 15, 2, 0.45, 2.6], [-11, 27, 0.45, 2, 1.4]], (x, z, q) => wallAt(x, z, q[2], q[3], q[4]));
  both([[23, -13]], (x, z, q, s) => { const y = low(x, z, 1.7), t = g0(x, z) + (s > 0 ? 5.2 : 5.2); put(root, new THREE.CylinderGeometry(1.6, 1.85, t - y, 14), brickT, x, (t + y) / 2, z); many(root, new THREE.BoxGeometry(0.7, 0.8, 0.5), brickT, [0, 1, 2, 3, 5].map(i => [x + Math.sin(i / 7 * TAU) * 1.35, t + 0.3, z + Math.cos(i / 7 * TAU) * 1.35, i / 7 * TAU])); obstacles.push({ t: 'c', x, z, r: 1.85, h: t }); });
  both([[3.5, -6], [8, -5.2], [-9, 7], [32, 2], [-14, 20]], (x, z, q, s) => { const h = 2.1 + Math.abs(x * 7 % 9) / 10; const y = low(x, z, 0.5); stones.push([x, y + h / 2 - 0.1, z, x + z, 1, h + 0.3, 1, 0.07 * s, 0.05]); obstacles.push({ t: 'c', x, z, r: 0.6, h: y + h }); });
  both([[-28, 12], [-33, 13], [-30, 25], [-41, 8], [-20, 36], [-13, 40], [33, 20], [41, 4], [30, 33], [22, 39], [-39, 27], [43, -8], [10, 33], [-24, 28], [36, -12], [-17, 24]], (x, z) => { const i = Math.abs(x * 3 + z) | 0, k = 1 + (i * 37 % 10) / 18, y = low(x, z, 0.4); trunks.push([x, y + 1.6 * k, z, i, k]); for (const [a, b] of [[3.1, 1], [5, 0.76], [6.7, 0.5]]) { crowns.push([x, y + a * k, z, i + a, k * b]); tops.push([x, y + (a + 0.55 * b) * k, z, i + a, k * b * 0.8]); } obstacles.push({ t: 'c', x, z, r: 0.45 * k, h: y + 7 }); });
  const deco = []; for (let i = 0; i < 260; i++) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * R, x = Math.cos(a) * d, z = Math.sin(a) * d, nearS = Math.abs(z - streamZ(x)) < 3; if (!nearS && Math.random() < 0.55) continue; deco.push([x, g0(x, z) + 0.03, z, a, rand(0.08, nearS ? 0.3 : 0.2)]); }
  // the rim: broken cliffs, so it is plain to see where the valley ends
  for (let i = 0; i < 74; i++) { const a = i / 74 * TAU + rand(-0.03, 0.03), r = R + rand(2.4, 3.4), x = Math.sin(a) * r, z = Math.cos(a) * r, s = rand(1.7, 2.7), h = rand(1.6, 3.4), y = g0(Math.sin(a) * (R + 0.5), Math.cos(a) * (R + 0.5)); bould.push([x, y + h * 0.35, z, a * 5, s, h, s * 0.9, rand(-0.2, 0.2), rand(-0.2, 0.2)]); if (i % 2) caps.push([x, y + h * 0.75, z, a * 5, s * 0.72, h * 0.7, s * 0.68]); }
  for (let i = 0; i < 170; i++) { const a = rand(0, TAU), r = R + rand(7, 60), x = Math.sin(a) * r, z = Math.cos(a) * r, k = rand(0.8, 1.6), y = land(x, z); trunks.push([x, y + 1.6 * k, z, 0, k]); for (const [q, b] of [[3.1, 1], [5, 0.76], [6.7, 0.5]]) { crowns.push([x, y + q * k, z, a, k * b]); tops.push([x, y + (q + 0.55 * b) * k, z, a, k * b * 0.8]); } }
  many(root, new THREE.DodecahedronGeometry(1, 1), rock, bould); many(root, new THREE.DodecahedronGeometry(1, 1), cap, caps, false); many(root, new THREE.CylinderGeometry(0.42, 0.62, 1, 5), rock, stones); many(root, new THREE.DodecahedronGeometry(1), rock, deco, false);
  many(root, new THREE.CylinderGeometry(0.2, 0.36, 3.6, 7), bark, trunks); many(root, new THREE.ConeGeometry(2, 3, 8), leaf, crowns); many(root, new THREE.ConeGeometry(1.75, 2.2, 8), cap, tops, false);
  // grass
  const blade = new THREE.BufferGeometry(); { const v = [], n = []; for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, x = Math.cos(a), z = Math.sin(a), h = 0.24 + (k % 3) * 0.07; v.push(x * 0.05 - z * 0.03, 0, z * 0.05 + x * 0.03, x * 0.05 + z * 0.03, 0, z * 0.05 - x * 0.03, x * 0.2, h, z * 0.2); for (let j = 0; j < 3; j++) n.push(0, 1, 0); } blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); }
  const tufts = []; for (let i = 0; i < 3600; i++) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * R, x = Math.cos(a) * d, z = Math.sin(a) * d, y = g0(x, z); if (y > 3.6 || Math.abs(z - streamZ(x)) < 2 || Math.abs(x + 5 * Math.sin(z * 0.16)) < 2 || Math.abs(g0(x + 0.5, z) - g0(x - 0.5, z)) + Math.abs(g0(x, z + 0.5) - g0(x, z - 0.5)) > 0.7) continue; tufts.push([x, y, z, a, rand(0.7, 1.5)]); } many(root, blade, stone({ color: 0x7d8650, side: THREE.DoubleSide }), tufts, false);
  // ---- where the teams start: a fire and two banners each ----
  const cloth = ['#2456b0', '#a82a22'].map(k => new THREE.MeshStandardMaterial({ map: clothTex(k), side: THREE.DoubleSide, roughness: 0.85 }));
  for (const s of [1, -1]) { fireAt(M, root, 0, g0(0, 43.5 * s), 43.5 * s, 1.1, 1.4, 14); obstacles.push({ t: 'c', x: 0, z: 43.5 * s, r: 0.7, h: g0(0, 43.5 * s) + 0.6 }); for (const q of [-7.5, 7.5]) { const y = g0(q, 40 * s); put(root, new THREE.CylinderGeometry(0.06, 0.09, 5.4, 6), wood, q, y + 2.6, 40 * s); put(root, new THREE.PlaneGeometry(1.4, 2.5), cloth[s > 0 ? 0 : 1], q + 0.8, y + 3.9, 40 * s); obstacles.push({ t: 'c', x: q, z: 40 * s, r: 0.2, h: y + 5.3 }); } }
  // ---- snow in the wind ----
  const fl = new Float32Array(420 * 3); for (let i = 0; i < 420; i++) { fl[i * 3] = rand(-45, 45); fl[i * 3 + 1] = rand(0, 16); fl[i * 3 + 2] = rand(-45, 45); } const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fl, 3)); const flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.75, depthWrite: false })); flakes.frustumCulled = false; root.add(flakes);

  // the little map shows the hills: light = high, dark = low
  M.mini = document.createElement('canvas'); M.mini.width = M.mini.height = 96; { const g = M.mini.getContext('2d'), im = g.createImageData(96, 96); for (let j = 0; j < 96; j++) for (let i = 0; i < 96; i++) { const x = -(i / 95 * 2 - 1) * R, z = -(j / 95 * 2 - 1) * R, k = (j * 96 + i) * 4, v = clamp((g0(x, z) + 2.5) / 9, 0, 1), l = clamp((g0(x - 0.8, z) - g0(x + 0.8, z)) * 0.18, -0.2, 0.2); im.data[k] = 40 + 165 * v + 130 * l; im.data[k + 1] = 50 + 160 * v + 130 * l; im.data[k + 2] = 55 + 165 * v + 130 * l; im.data[k + 3] = Math.hypot(x, z) < R ? 190 : 0; } g.putImageData(im, 0, 0); }

  M.spawns = (team, i) => { const s = team ? -1 : 1, x = [0, -3.5, 3.5][i % 3]; return { p: new V3(x * s, 0, s * (x ? 37 : 39)), yaw: team ? 0 : Math.PI }; };
  M.update = (dt, t) => {
    flicker(M, dt, t); sky.uniforms.t.value = t; water.offset.x = -t * 0.22 % 1;
    const a = fg.attributes.position; for (let i = 0; i < 420; i++) { let y = a.getY(i) - dt * (0.7 + (i % 5) * 0.15), x = a.getX(i) + dt * (1.6 + Math.sin(t * 0.7 + i) * 0.8); if (y < -2) y = 16; if (x > 45) x = -45; a.setY(i, y); a.setX(i, x); } a.needsUpdate = true;
    const p = G.filmAt || (G.state !== 'menu' && G.camSubject ? G.camSubject.pos : { x: 0, z: 0 }), q = 68 / 2048 * 16, x = Math.round(p.x / q) * q, z = Math.round(p.z / q) * q; M.sun.target.position.set(x, 0, z); M.sun.position.set(x + sunDir.x, sunDir.y, z + sunDir.z);
  };
  return M;
}
