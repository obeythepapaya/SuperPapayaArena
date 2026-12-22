'use strict';
// The places you can fight in. Each builder fills its own group and returns
//   { R, ground(x, z), obstacles, spawns(team, i), menu, ring, sun, update(dt, t) }.
//   temple  "Temple of the Ember": a round cobblestone temple hall (1v1, 2v2, 3v3, free for all, practice)
//   crags   "Greyhorn Pass": hills, ledges and a gully in the mountains (crags.js)
//   war     "The Ashen Front": a big outdoor battlefield (team war)
const MAPS = {};
function useMap(scene, id) {
  let M = MAPS[id];
  if (!M) {
    const root = new THREE.Group(); scene.add(root);
    M = MAPS[id] = (id === 'war' ? buildWar : id === 'crags' ? buildCrags : buildTemple)(root); M.id = id; M.root = root;
    root.traverse(o => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && o.material.envMapIntensity === 1) o.material.envMapIntensity = o.material.metalness > 0.4 ? 0.9 : 0.25; });
  }
  for (const k in MAPS) MAPS[k].root.visible = k === id;
  Phys.obstacles = M.obstacles; ARENA_R = M.R; WALL_R = M.R + 0.9; groundH = M.ground; scene.fog = M.fog; scene.environment = M.env || null; if (typeof Sfx !== 'undefined' && Sfx.setRoom && Sfx.roomId !== id) Sfx.setRoom(id);
  return M;
}

// ---------- shared building blocks ----------
const stone = (o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.93 }, o)); if (m.map) { m.bumpMap = m.map; m.bumpScale = 0.035; } if (o.color != null && !o.map) m.color.convertSRGBToLinear().multiplyScalar(1.3); m.envMapIntensity = 0.25; return m; }; // (a color as you see it in a paint program)
const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
function put(root, geo, mat, x, y, z, ry) { const m = shadowed(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); if (ry) m.rotation.y = ry; root.add(m); return m; }
// many copies of one shape in a single draw: list of [x, y, z, turnY, scaleX, scaleY, scaleZ, tiltX, tiltZ]
function many(root, geo, mat, list, cast) {
  const im = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); o.rotation.order = 'YXZ';
  list.forEach((a, i) => { o.position.set(a[0], a[1], a[2]); o.rotation.set(a[7] || 0, a[3] || 0, a[8] || 0); o.scale.set(a[4] ?? 1, a[5] ?? a[4] ?? 1, a[6] ?? a[4] ?? 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.castShadow = cast !== false; im.receiveShadow = true; im.frustumCulled = false; root.add(im); return im;
}
function envOf(sky, ground) {
  if (typeof renderer === 'undefined' || !renderer) return null;
  const es = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 12), sky); es.add(dome);
  const gd = new THREE.Mesh(new THREE.CircleGeometry(500, 24), new THREE.MeshBasicMaterial({ color: ground })); gd.rotation.x = -Math.PI / 2; gd.position.y = -6; es.add(gd);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(es, 0.03, 0.1, 1000).texture; pm.dispose(); return t;
}
function skyMat(top, mid, bot, sunDir, glow, clouds) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, bot: { value: new THREE.Color(bot) }, sun: { value: sunDir.clone().normalize() }, glow: { value: glow }, cl: { value: clouds || 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top, mid, bot, sun; uniform float glow, cl, t; varying vec3 vP;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*ns(p); p = p*2.03+7.1; a *= 0.5; } return s; }
      void main(){ vec3 d = normalize(vP); float h = d.y; vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h*2.0,0.0,1.0),0.6)) : mix(mid, bot, clamp(-h*5.0,0.0,1.0));
        float s = max(dot(d, sun), 0.0); c += vec3(1.0,0.7,0.4) * (pow(s, 600.0)*2.0*(1.0-cl) + pow(s, 9.0)*glow);
        if (cl > 0.0 && h > 0.01) { vec2 q = d.xz/(h+0.16)*1.1 + t*0.006; float k = fb(q + fb(q*1.7)); float m = smoothstep(0.36,0.72,k) * smoothstep(0.01,0.16,h) * cl;
          vec3 under = mix(vec3(0.16,0.17,0.2), vec3(0.95,0.5,0.26), pow(s,3.0)*0.75 + 0.1*(1.0-h)); c = mix(c, mix(under*1.25, under*0.6, smoothstep(0.5,0.85,k)), m); }
        gl_FragColor = vec4(c,1.0); }`
  });
}
function sunLight(root, color, power, pos, half) {
  const s = new THREE.DirectionalLight(color, power); s.position.copy(pos); s.castShadow = true; s.shadow.mapSize.set(2048, 2048);
  const c = s.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = pos.length() + half * 2; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.05; root.add(s, s.target); return s;
}
function flicker(M, dt, t) {
  for (const tc of M.torches) tc.light.intensity = tc.base * (0.85 + Math.sin(t * 13 + tc.base * 7 + tc.light.position.x) * 0.08 + Math.random() * 0.1);
  for (const f of M.flames) { f.scale.y = f.userData.s * (0.85 + Math.sin(t * 17 + f.position.x) * 0.12 + Math.random() * 0.08); f.rotation.y += dt * 2; }
}
function fireAt(M, root, x, y, z, s, power, reach) { M.flames.push(makeFlame(root, x, y, z, s)); if (power) { const l = new THREE.PointLight(0xff8a3a, power, reach, 2); l.position.set(x, y + 0.7, z); root.add(l); M.torches.push({ light: l, base: power }); } }

// ---------- textures ----------
// Rounded cobbles, each a little dome with a lit and a dark side; the edges wrap, so it repeats without a seam
function cobbleTex(rep, n, tones, gap) {
  return makeTex(512, (g, s) => {
    g.fillStyle = gap || '#26221d'; g.fillRect(0, 0, s, s); speckle(g, s, 5000, 0.35, 0.08); const c = s / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const cx = (x + 0.5 + (y % 2 ? 0.5 : 0) + rand(-0.09, 0.09)) * c, cy = (y + 0.5 + rand(-0.08, 0.08)) * c, rx = c * rand(0.47, 0.55), ry = c * rand(0.45, 0.53), tn = pick(tones), v = rand(0.82, 1.14), sh = Array.from({ length: 9 }, () => rand(0.88, 1.06));
      for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
        const px = cx + ox, py = cy + oy; if (px < -c || px > s + c || py < -c || py > s + c) continue;
        const col = (k) => `rgb(${tn.map(q => Math.min(255, q * v * k) | 0).join()})`, gr = g.createRadialGradient(px - rx * 0.3, py - ry * 0.35, rx * 0.1, px, py, rx * 1.1);
        gr.addColorStop(0, col(1.14)); gr.addColorStop(0.65, col(1)); gr.addColorStop(1, col(0.66)); g.fillStyle = gr; g.beginPath();
        for (let i = 0; i <= 9; i++) { const a = i / 9 * TAU, k = sh[i % 9], b = (i - 0.5) / 9 * TAU, kb = (k + sh[(i + 8) % 9]) / 2 * 1.05; if (!i) g.moveTo(px + Math.cos(a) * rx * k, py + Math.sin(a) * ry * k); else g.quadraticCurveTo(px + Math.cos(b) * rx * kb, py + Math.sin(b) * ry * kb, px + Math.cos(a) * rx * k, py + Math.sin(a) * ry * k); }
        g.fill();
      }
    }
    speckle(g, s, 7000, 0.16, 0.07);
  }, rep);
}
// big dressed blocks for the temple walls
function ashlarTex(rx, ry, base) {
  return makeTex(512, (g, s) => {
    g.fillStyle = '#2c2721'; g.fillRect(0, 0, s, s); const rows = 6, ch = s / rows;
    for (let y = 0; y < rows; y++) for (let x = -1; x < 4; x++) {
      const w = s / 4, px = x * w + (y % 2) * w / 2, v = rand(0.84, 1.12), q = (k) => `rgb(${base.map(b => b * v * k | 0).join()})`;
      for (const ox of [0, s]) { g.fillStyle = q(1); g.fillRect(px + ox + 2, y * ch + 2, w - 4, ch - 4); g.fillStyle = q(1.16); g.fillRect(px + ox + 2, y * ch + 2, w - 4, 4); g.fillStyle = q(0.72); g.fillRect(px + ox + 2, y * ch + ch - 7, w - 4, 5); }
    }
    speckle(g, s, 9000, 0.17, 0.06);
  }, rx, ry);
}
function glassTex(cols) { // a tall window: leaded diamonds around a flame
  return makeTex(256, (g, s) => {
    g.fillStyle = '#0d0b0a'; g.fillRect(0, 0, s, s);
    for (let y = -1; y < 13; y++) for (let x = -1; x < 7; x++) { const w = s / 6, h = s / 12, cx = (x + (y % 2 ? 0.5 : 0) + 0.5) * w, cy = (y + 0.5) * h; g.fillStyle = pick(cols); g.globalAlpha = rand(0.6, 1); g.beginPath(); g.moveTo(cx, cy - h * 0.92); g.lineTo(cx + w * 0.46, cy); g.lineTo(cx, cy + h * 0.92); g.lineTo(cx - w * 0.46, cy); g.fill(); }
    g.globalAlpha = 1;
    for (const [k, c] of [[1, '#0d0b0a'], [0.88, '#ff9a3c'], [0.55, '#ffe9a8']]) { g.fillStyle = c; g.beginPath(); g.moveTo(128, 128 - 74 * k); g.bezierCurveTo(128 + 66 * k, 128 - 6 * k, 128 + 48 * k, 128 + 60 * k, 128, 128 + 60 * k); g.bezierCurveTo(128 - 48 * k, 128 + 60 * k, 128 - 66 * k, 128 - 6 * k, 128, 128 - 74 * k); g.fill(); }
  }, 1);
}
function clothTex(col) { // a hanging banner: gold border, a flame in a ring
  return makeTex(256, (g, s) => {
    g.fillStyle = col; g.fillRect(0, 0, s, s); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${rand(0, 0.12)})`; g.fillRect(rand(0, s), 0, rand(1, 6), s); }
    g.strokeStyle = '#d9b25c'; g.lineWidth = 9; g.strokeRect(12, 6, s - 24, s - 12); g.lineWidth = 7; g.beginPath(); g.ellipse(128, 110, 58, 26, 0, 0, TAU); g.stroke();
    g.fillStyle = '#e8c66a'; g.beginPath(); g.moveTo(128, 90); g.bezierCurveTo(160, 108, 152, 128, 128, 128); g.bezierCurveTo(104, 128, 96, 108, 128, 90); g.fill();
  }, 1);
}
const lathe = (pts, n) => { // (stone courses follow the real height, not the number of points in the outline)
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n || 16), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, p.getY(i) / 13); return g;
};

// ================= Temple of the Ember =================
function buildTemple(root) {
  const R = 37, H = 13, obstacles = [], M = { R, obstacles, torches: [], flames: [], ring: 8.5, menu: [25, 8.5, 2.5] };
  M.ground = (x, z) => { const r = Math.sqrt(x * x + z * z); return r < 5 ? 1 : r < 8.5 ? (8.5 - r) / 3.5 : 0; };
  const sunDir = new V3(16, 58, -22), sky = skyMat(0x3a6fb5, 0xcfe0ee, 0x5a5148, sunDir, 0.3, 0);
  M.env = envOf(skyMat(0xffe3b8, 0x9a7a58, 0x4a3c30, sunDir, 0.5, 0), 0x51463a); M.fog = new THREE.Fog(0x4a3b2e, 45, 170);
  root.add(new THREE.Mesh(new THREE.SphereGeometry(600, 24, 12), sky)); root.children[0].renderOrder = -1;
  root.add(new THREE.HemisphereLight(0xffdcb4, 0x4a3a2c, 0.4)); M.sun = sunLight(root, 0xffdca6, 0.85, sunDir, 42);
  const fill = new THREE.DirectionalLight(0x8fa6ff, 0.2); fill.position.set(-30, 24, 40); root.add(fill);

  const blockWall = stone({ map: ashlarTex(34, 4, [112, 97, 78]) }), column = stone({ map: ashlarTex(1.5, 3.4, [128, 112, 90]) }), cover = stone({ map: ashlarTex(1.6, 0.8, [122, 107, 86]) }), trim = stone({ color: 0x83715a }), dark = stone({ color: 0x5b5147, flatShading: true }), bronze = new THREE.MeshStandardMaterial({ color: 0x8a6230, roughness: 0.42, metalness: 0.8 }), iron = new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.5, metalness: 0.7 });

  // ---- floor: cobblestone, with two rings and a processional path of dressed stone ----
  const cob = stone({ map: cobbleTex(13, 12, [[104, 95, 83], [92, 85, 76], [114, 101, 83], [86, 83, 80], [100, 85, 69]], '#39322a') }); cob.bumpScale = 0.07;
  const flat = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; root.add(m); return m; };
  flat(new THREE.CircleGeometry(39.5, 72), cob, 0);
  const slab = stone({ map: flagstoneTex(1), color: 0xb9aa92 }), planar = (geo, k) => { const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / k, p.getY(i) / k); return geo; };
  for (const [a, b] of [[12.4, 13.6], [24.6, 26]]) flat(planar(new THREE.RingGeometry(a, b, 96), 5), slab, 0.012);
  for (const s of [1, -1]) { const g = planar(new THREE.PlaneGeometry(4.6, 29), 5), m = flat(g, slab, 0.008); m.position.z = s * 23; }
  const thin = stone({ color: 0x6d4f2c }); for (const r of [12.3, 13.6, 24.5, 26]) flat(new THREE.RingGeometry(r, r + 0.12, 96), thin, 0.016);

  // ---- the dais with its great fire ----
  const dg = new THREE.CylinderGeometry(5, 8.5, 1, 56, 1); { const p = dg.attributes.position, u = dg.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 5, p.getZ(i) / 5); }
  put(root, dg, slab, 0, 0.5, 0);
  const rune = flat(new THREE.RingGeometry(3.2, 3.5, 64), new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.7 }), 1.015); M.rune = rune;
  put(root, lathe([[0, 0], [0.75, 0], [0.7, 0.12], [0.3, 0.25], [0.24, 0.55], [0.85, 0.95], [0.9, 1.05], [0.7, 1]], 20), bronze, 0, 1, 0); obstacles.push({ t: 'c', x: 0, z: 0, r: 0.85, h: 2.2 }); fireAt(M, root, 0, 1.95, 0, 1.8, 2.6, 20);

  // ---- round wall, pilasters, windows, cornices ----
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(38.7, 38.7, H, 80, 1, true), blockWall); blockWall.side = THREE.DoubleSide; wall.position.y = H / 2; wall.receiveShadow = true; root.add(wall);
  const ringOf = (r0, r1, y0, y1, mat) => { const m = new THREE.Mesh(lathe([[r0, y0], [r1, y0], [r1, y1], [r0, y1], [r0, y0]], 80), mat); mat.side = THREE.DoubleSide; m.receiveShadow = true; root.add(m); return m; };
  const trim2 = stone({ color: 0x75654f }); ringOf(37.9, 38.8, 0, 0.9, trim2); ringOf(37.8, 38.8, 9.6, 10.1, trim2); ringOf(37.3, 38.9, H - 0.7, H + 0.4, trim2);
  const N = 24, at = (i, r) => { const a = (i / N) * TAU; return [Math.sin(a) * r, Math.cos(a) * r, a]; }, pil = [], caps = [], glassA = [], glassB = [], frames = [];
  for (let i = 0; i < N; i++) { const [x, z, a] = at(i + 0.5, 38.35); pil.push([x, H / 2, z, a]); caps.push([x, H - 1, z, a], [x, 0.55, z, a]); if (i % 12) { const [wx, wz, wa] = at(i, 38.45); (i % 2 ? glassA : glassB).push([wx, 5.7, wz, wa + Math.PI]); frames.push([wx, 5.7, wz, wa + Math.PI]); } }
  many(root, new THREE.BoxGeometry(1.5, H, 1), column, pil, false); many(root, new THREE.BoxGeometry(2, 0.9, 1.5), trim, caps, false);
  const arch = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h - w * 1.3); s.quadraticCurveTo(w, h - w * 0.35, 0, h); s.quadraticCurveTo(-w, h - w * 0.35, -w, h - w * 1.3); s.lineTo(-w, -h); return s; };
  const pane = new THREE.ShapeGeometry(arch(1.35, 3.1), 8); { const p = pane.attributes.position, u = pane.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 2.7 + 0.5, p.getY(i) / 6.2 + 0.5); }
  many(root, pane, new THREE.MeshBasicMaterial({ map: glassTex(['#c8642a', '#e09a3a', '#a83a2a', '#7a2a30', '#e8c070']), side: THREE.DoubleSide }), glassA, false);
  many(root, pane, new THREE.MeshBasicMaterial({ map: glassTex(['#2f6a9a', '#4a9ab0', '#2a4a8a', '#5a7ab8', '#a8d0d8']), side: THREE.DoubleSide }), glassB, false);
  const fr = arch(1.75, 3.5); fr.holes.push(arch(1.35, 3.1)); many(root, new THREE.ExtrudeGeometry(fr, { depth: 0.35, bevelEnabled: false }), trim, frames, false);

  // ---- colonnade and the domed roof with an open eye ----
  const colGeo = lathe([[1.15, 0], [1.15, 0.35], [0.95, 0.6], [0.86, 0.8], [0.74, H - 1.5], [0.8, H - 1.3], [1.1, H - 0.8], [1.2, H - 0.6]], 18), cols = [], blocks = [];
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, x = Math.sin(a) * 31, z = Math.cos(a) * 31; cols.push([x, 0, z, a]); blocks.push([x, H - 0.35, z, a]); obstacles.push({ t: 'c', x, z, r: 0.98, h: H }); }
  many(root, colGeo, column, cols); many(root, new THREE.BoxGeometry(2.6, 0.6, 2.6), trim, blocks);
  ringOf(30, 32, H - 0.05, H + 1.3, stone({ color: 0x7a6952 }));
  const coffer = makeTex(256, (g, s) => { g.fillStyle = '#8f7d64'; g.fillRect(0, 0, s, s); g.fillStyle = '#5a4c3b'; g.fillRect(26, 26, s - 52, s - 52); g.fillStyle = '#6f5f4a'; g.fillRect(50, 50, s - 100, s - 100); g.fillStyle = '#c79a4a'; g.beginPath(); g.arc(128, 128, 20, 0, TAU); g.fill(); speckle(g, s, 3000, 0.2, 0.06); }, 36, 9);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(39, 72, 18, 0, TAU, 0.18, Math.PI / 2 - 0.18), new THREE.MeshStandardMaterial({ map: coffer, side: THREE.BackSide, roughness: 1, emissive: 0x3a2a1a, emissiveIntensity: 0.4, emissiveMap: coffer })); dome.scale.y = 0.5; dome.position.y = H; root.add(dome);
  const eyeR = Math.sin(0.18) * 39, eyeY = H + Math.cos(0.18) * 19.5; const lip = new THREE.Mesh(new THREE.TorusGeometry(eyeR, 0.5, 8, 48), bronze); lip.rotation.x = Math.PI / 2; lip.position.y = eyeY; root.add(lip);
  // the shaft of daylight, with dust in it
  const lean = sunDir.clone().multiplyScalar(-eyeY / sunDir.y), shaftMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n; varying vec3 v; varying float y; void main(){ y = uv.y; n = normalize(normalMatrix*normal); vec4 p = modelViewMatrix*vec4(position,1.0); v = normalize(p.xyz); gl_Position = projectionMatrix*p; }', fragmentShader: 'varying vec3 n; varying vec3 v; varying float y; void main(){ float k = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(1.0,0.86,0.62, k*k*0.13*(0.25+0.75*y)); }' });
  const sg = new THREE.CylinderGeometry(eyeR, eyeR * 1.15, eyeY, 40, 1, true); { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.5 - p.getY(i) / eyeY; p.setX(i, p.getX(i) + lean.x * k); p.setZ(i, p.getZ(i) + lean.z * k); } } const shaft = new THREE.Mesh(sg, shaftMat); shaft.position.y = eyeY / 2; shaft.renderOrder = 2; root.add(shaft);
  const pool = flat(new THREE.CircleGeometry(eyeR * 1.15, 40), new THREE.MeshBasicMaterial({ color: 0xffdca0, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }), 0.03); pool.position.x = lean.x; pool.position.z = lean.z;
  const mote = new Float32Array(420 * 3); for (let i = 0; i < 420; i++) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * 11; mote[i * 3] = Math.cos(a) * d + lean.x * 0.6; mote[i * 3 + 1] = rand(0.5, 16); mote[i * 3 + 2] = Math.sin(a) * d + lean.z * 0.6; }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mote, 3)); const motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: 0xffe2b0, size: 0.05, transparent: true, opacity: 0.6, depthWrite: false })); motes.frustumCulled = false; root.add(motes);

  // ---- the two bronze gates, with their teams' banners ----
  const doorTex = makeTex(256, (g, s) => { g.fillStyle = '#7a5528'; g.fillRect(0, 0, s, s); for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) { g.fillStyle = '#5a3d1c'; g.fillRect(x * 128 + 14, y * 64 + 8, 100, 48); g.fillStyle = '#93692f'; g.fillRect(x * 128 + 22, y * 64 + 14, 84, 36); g.fillStyle = '#c99a4a'; for (const [a, b] of [[14, 8], [114, 8], [14, 56], [114, 56]]) { g.beginPath(); g.arc(x * 128 + a, y * 64 + b, 5, 0, TAU); g.fill(); } } g.fillStyle = '#1a1108'; g.fillRect(126, 0, 4, s); }, 1);
  const flag = [clothTex('#2456b0'), clothTex('#a82a22')].map(map => new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.85 }));
  for (const s of [1, -1]) {
    put(root, new THREE.BoxGeometry(6, 8, 0.5), new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.45, metalness: 0.55 }), 0, 4, s * 38.3);
    for (const x of [-3.8, 3.8]) { put(root, new THREE.BoxGeometry(1.6, 9.4, 1.4), column, x, 4.7, s * 38); put(root, new THREE.BoxGeometry(2, 0.6, 1.8), trim, x, 9.6, s * 38); }
    put(root, new THREE.BoxGeometry(9.8, 1.5, 1.3), trim, 0, 8.9, s * 38);
    const list = []; for (const i of [1, 2, 3, 4, 5]) for (const q of [1, -1]) { const a = (s > 0 ? 0 : Math.PI) + q * (i - 0.5) / 12 * TAU * 0.999 + q * TAU / 24; if (Math.cos(a) * s > 0.12) list.push([Math.sin(a) * 31, 9.3, Math.cos(a) * 31, a]); }
    many(root, new THREE.PlaneGeometry(1.9, 5), flag[s > 0 ? 0 : 1], list);
  }

  // ---- four great pillars around the dais (one has fallen) ----
  [45, 135, 225, 315].forEach((deg, i) => {
    const a = deg * Math.PI / 180, x = Math.sin(a) * 14.6, z = Math.cos(a) * 14.6, h = i === 2 ? 3.2 : 8;
    put(root, new THREE.BoxGeometry(3.2, 0.6, 3.2), dark, x, 0.3, z); obstacles.push({ t: 'b', x, z, hx: 1.6, hz: 1.6, h: 0.6 });
    put(root, new THREE.CylinderGeometry(1.1, 1.3, h, 18), column, x, h / 2 + 0.5, z); obstacles.push({ t: 'c', x, z, r: 1.32, h: h + 0.5 });
    if (i === 2) { const c = put(root, new THREE.CylinderGeometry(1.1, 1.1, 3.6, 18), column, x + 3, 0.95, z - 1.4); c.rotation.set(0, 0.6, Math.PI / 2); for (const k of [-1, 0, 1]) obstacles.push({ t: 'c', x: x + 3 + k * 0.99, z: z - 1.4 - k * 0.68, r: 1.1, h: 2 }); }
    else { put(root, new THREE.BoxGeometry(3, 0.7, 3), trim, x, h + 0.85, z); put(root, lathe([[0, 0], [0.5, 0], [0.4, 0.2], [1, 0.7], [1.05, 0.8]], 16), bronze, x, h + 1.2, z); fireAt(M, root, x, h + 1.85, z, 1.3, i === 0 ? 0 : 1.5, 19); }
  });
  // ---- cover: carved screens in front of each gate, low walls at the sides ----
  for (const s of [1, -1]) {
    put(root, new THREE.BoxGeometry(8.4, 2.4, 1), cover, 0, 1.2, s * 18); put(root, new THREE.BoxGeometry(9, 0.3, 1.4), trim, 0, 2.55, s * 18); for (const x of [-4.4, 4.4]) { put(root, new THREE.BoxGeometry(1, 3, 1.4), column, x, 1.5, s * 18); put(root, new THREE.SphereGeometry(0.42, 14, 10), bronze, x, 3.35, s * 18); }
    obstacles.push({ t: 'b', x: 0, z: s * 18, hx: 4.9, hz: 0.7, h: 2.7 });
    for (const q of [1, -1]) { const h = q > 0 ? 3 : 2.4; put(root, new THREE.BoxGeometry(1.1, h, 5.2), cover, s * 21.6, h / 2, q * 4.5); put(root, new THREE.BoxGeometry(1.4, 0.25, 5.5), trim, s * 21.6, h + 0.1, q * 4.5); obstacles.push({ t: 'b', x: s * 21.6, z: q * 4.5, hx: 0.65, hz: 2.7, h: h + 0.2 }); }
  }
  // ---- tombs and urns ----
  const urn = lathe([[0, 0], [0.42, 0], [0.38, 0.14], [0.78, 0.75], [0.8, 1.05], [0.5, 1.45], [0.4, 1.6], [0.56, 1.78], [0.45, 1.78]], 18), urns = [];
  for (const [x, z] of [[9.5, 24.5], [-9.5, -24.5], [-28, 14.5], [28, -14.5], [27.2, 12.4], [-27.2, -12.4]]) { urns.push([x, 0, z, 0]); obstacles.push({ t: 'c', x, z, r: 0.84, h: 1.78 }); } many(root, urn, stone({ color: 0x8f6a4a }), urns);
  for (const [x, z] of [[-10.2, 24.5], [10.2, -24.5], [18, 19], [-18, -19]]) { put(root, new THREE.BoxGeometry(2.9, 1, 1.4), cover, x, 0.5, z); put(root, new THREE.BoxGeometry(3.2, 0.28, 1.7), trim, x, 1.12, z); put(root, new THREE.CylinderGeometry(0.36, 0.36, 2.2, 10), trim, x, 1.25, z).rotation.z = Math.PI / 2; obstacles.push({ t: 'b', x, z, hx: 1.6, hz: 0.85, h: 1.5 }); }
  // ---- two stone guardians against the side walls ----
  for (const s of [1, -1]) {
    const g = new THREE.Group(), st = stone({ color: 0x8a7a63 }), add = (geo, x, y, z) => { const m = shadowed(new THREE.Mesh(geo, st)); m.position.set(x, y, z); g.add(m); return m; };
    add(new THREE.BoxGeometry(3.6, 1.5, 3.2), 0, 0.75, 0); add(lathe([[1.25, 0], [1.1, 0.4], [0.75, 2.6], [0.95, 3.6], [1.05, 4], [0.35, 4.5], [0, 4.5]], 14), 0, 1.5, 0); add(lathe([[0.5, 0], [0.55, 0.4], [0.42, 0.85], [0, 1.15]], 12), 0, 5.85, 0.08);
    for (const q of [1, -1]) { add(new THREE.SphereGeometry(0.52, 12, 10), q * 0.95, 5.35, 0); const arm = add(new THREE.CylinderGeometry(0.28, 0.24, 2, 10), q * 0.62, 4.45, 0.62); arm.rotation.set(-0.7, 0, q * -0.42); }
    add(new THREE.BoxGeometry(0.42, 3.6, 0.12), 0, 2.35, 1.35); add(new THREE.BoxGeometry(1.5, 0.22, 0.24), 0, 4.1, 1.35); add(new THREE.CylinderGeometry(0.1, 0.1, 0.7, 8), 0, 4.5, 1.35);
    g.position.set(s * 35.4, 0, 0); g.rotation.y = -s * Math.PI / 2; root.add(g); obstacles.push({ t: 'c', x: s * 35.6, z: 0, r: 2.1, h: 6.5 });
  }
  // ---- standing braziers ----
  const stand = lathe([[0, 0], [0.42, 0], [0.12, 0.2], [0.1, 1.7], [0.42, 2.05], [0.46, 2.2]], 12), stands = [];
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, x = Math.sin(a) * 28.2, z = Math.cos(a) * 28.2; stands.push([x, 0, z, 0]); obstacles.push({ t: 'c', x, z, r: 0.3, h: 2.2 }); fireAt(M, root, x, 2.05, z, 0.75, i % 4 === 1 ? 1.4 : 0, 17); } many(root, stand, iron, stands);
  const rub = []; for (let i = 0; i < 26; i++) { const a = rand(0, TAU), d = rand(10, 36), x = Math.sin(a) * d, z = Math.cos(a) * d; rub.push([x, 0.05, z, rand(0, 6), rand(0.1, 0.24), undefined, undefined, rand(0, 3)]); } many(root, new THREE.DodecahedronGeometry(1), dark, rub);

  M.spawns = (team, i) => { const s = team ? -1 : 1, x = [0, -4, 4][i % 3]; return { p: new V3(x * s, 0, s * (x ? 30 : 32)), yaw: team ? 0 : Math.PI }; };
  M.update = (dt, t) => { flicker(M, dt, t); rune.material.opacity = 0.45 + Math.sin(t * 2) * 0.2; motes.rotation.y = t * 0.02; motes.position.y = Math.sin(t * 0.3) * 0.4; };
  return M;
}

// ================= The Ashen Front =================
function buildWar(root) {
  const R = 80, obstacles = [], M = { R, obstacles, torches: [], flames: [], ring: 15, menu: [50, 16, 3] }, top = 1.8;
  M.ground = (x, z) => { const r = Math.sqrt(x * x + z * z); return r < 15 ? top : r < 29 ? top * (29 - r) / 14 : 0; };
  const far = (x, z) => { const r = Math.hypot(x, z); return r < 82 ? M.ground(x, z) : (r - 82) * 0.16 + Math.sin(x * 0.07) * Math.cos(z * 0.06) * Math.min(5, (r - 82) * 0.2); };
  const sunDir = new V3(-62, 34, 26), sky = skyMat(0x3d4a5c, 0xe09a62, 0x54463a, sunDir, 0.55, 0.92), sm = new THREE.Mesh(new THREE.SphereGeometry(620, 32, 16), sky); sm.renderOrder = -1; root.add(sm);
  M.env = envOf(sky, 0x40392e); M.fog = new THREE.Fog(0x8d6b56, 75, 430);
  root.add(new THREE.HemisphereLight(0xc6cfe6, 0x5c4a36, 0.46)); M.sun = sunLight(root, 0xffbf8a, 1.7, sunDir, 34); const fill = new THREE.DirectionalLight(0x8fa8ff, 0.3); fill.position.set(40, 20, -40); root.add(fill);

  // ---- the ground: trampled grass, mud where armies met ----
  const gg = new THREE.RingGeometry(0.01, 260, 128, 104), p = gg.attributes.position, uv = gg.attributes.uv, col = new Float32Array(p.count * 3), G1 = new THREE.Color(0.78, 0.7, 0.62), MUD = new THREE.Color(0.62, 0.4, 0.34), DRY = new THREE.Color(1.15, 0.84, 0.62), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = -p.getY(i), r = Math.hypot(x, z); const w = r > 95 ? 1 : 1; x *= w; z *= w; p.setXYZ(i, x, far(x, z), z); uv.setXY(i, x / 5, z / 5); const n = Math.sin(x * 0.21 + 1) * Math.cos(z * 0.17) + Math.sin(x * 0.07 - z * 0.09) * 0.8; c.copy(G1).lerp(DRY, clamp(n * 0.5 + 0.3, 0, 1)).lerp(MUD, clamp(1.15 - Math.abs(x + Math.sin(z * 0.1) * 6) / 25 + n * 0.22, 0, 0.95) * (r < 90 ? 1 : 0)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  // (the ring's points lie sparse near the middle; the mound is flat there, so it still fits the ground you walk on)
  gg.setAttribute('color', new THREE.BufferAttribute(col, 3)); const ix = gg.index; for (let i = 0; i < ix.count; i += 3) { const a = p, A = ix.getX(i), B = ix.getX(i + 1), C = ix.getX(i + 2), ny = (a.getZ(B) - a.getZ(A)) * (a.getX(C) - a.getX(A)) - (a.getX(B) - a.getX(A)) * (a.getZ(C) - a.getZ(A)); if (ny < 0) { ix.setX(i + 1, C); ix.setX(i + 2, B); } } gg.computeVertexNormals();
  const land = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: grassTex(1), vertexColors: true, roughness: 1, envMapIntensity: 0.2 })); land.receiveShadow = true; root.add(land);

  const brick = stone({ map: brickTex(2, 1) }), brickT = stone({ map: brickTex(3, 2, true) }), rock = stone({ color: 0x5e5852, flatShading: true }), wood = new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.95 }), char = stone({ color: 0x2c2622 }), steel = new THREE.MeshStandardMaterial({ color: 0x9a9ea6, roughness: 0.4, metalness: 0.75 });
  const wallAt = (x, z, hx, hz, h, mat) => { const g = M.ground(x, z); put(root, new THREE.BoxGeometry(hx * 2, h + 0.4, hz * 2), mat || brick, x, g + h / 2 - 0.2, z); obstacles.push({ t: 'b', x, z, hx, hz, h: g + h }); };
  const rubble = []; const debris = (x, z, n, s) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), d = rand(0.2, s), qx = x + Math.cos(a) * d, qz = z + Math.sin(a) * d; rubble.push([qx, M.ground(qx, qz) + 0.05, qz, rand(0, 6), rand(0.12, 0.34), undefined, undefined, rand(0, 3)]); } };

  // ---- the broken keep on the mound, the middle everyone wants ----
  for (const x of [-9.5, 9.5]) for (const z of [-9.5, 9.5]) { const h = x * z > 0 ? 7 : 4.2; put(root, new THREE.CylinderGeometry(1.9, 2.15, h, 16), brickT, x, top + h / 2, z); if (h > 5) many(root, new THREE.BoxGeometry(0.8, 0.8, 0.6), brickT, Array.from({ length: 6 }, (_, i) => [x + Math.sin(i / 6 * TAU) * 1.6, top + h + 0.3, z + Math.cos(i / 6 * TAU) * 1.6, i / 6 * TAU])); obstacles.push({ t: 'c', x, z, r: 2.15, h: top + h }); debris(x, z, 9, 4); }
  for (const s of [1, -1]) for (const q of [1, -1]) { wallAt(q * 5.4, s * 9.5, 2.2, 0.55, q * s > 0 ? 3.2 : 1.5, brickT); wallAt(s * 9.5, q * 5.4, 0.55, 2.2, q * s > 0 ? 1.5 : 2.8, brickT); }
  put(root, lathe([[0, 0], [1.1, 0], [0.9, 0.3], [0.5, 0.5], [0.45, 1], [1, 1.4], [1.05, 1.55]], 16), rock, 0, top, 0); obstacles.push({ t: 'c', x: 0, z: 0, r: 1.05, h: top + 1.6 }); fireAt(M, root, 0, top + 1.4, 0, 1.9, 2.6, 24);

  // ---- barricades of sharpened stakes and shield walls between the lines ----
  const stakes = [], beams = [], barr = (x, z) => { const g = M.ground(x, z); beams.push([x, g + 0.75, z, 0, 1, 1, 1, 0, Math.PI / 2]); for (let i = -4; i <= 4; i++) for (const s of [1, -1]) stakes.push([x + i * 0.72, g + 0.72, z, 0, 1, 1, 1, s * 0.75]); obstacles.push({ t: 'b', x, z, hx: 3.2, hz: 0.5, h: g + 1.4 }); };
  for (const s of [1, -1]) for (const [x, z] of [[-13, 45], [13, 45], [0, 35], [-31, 38], [30, 40], [-22, 27], [22, 27]]) barr(x * s, z * s);
  many(root, new THREE.CylinderGeometry(0.02, 0.09, 2.3, 6), wood, stakes); many(root, new THREE.CylinderGeometry(0.11, 0.11, 6.4, 7), wood, beams);

  // ---- west: a burnt wood with boulders ---- (every place is mirrored, so both teams get the same)
  const trunks = [], crowns = [], bare = [], bould = [];
  const spots = [[-40, 6], [-47, 13], [-55, 5], [-62, 15], [-51, 22], [-41, 23], [-60, 27], [-68, 6], [-46, 32], [-56, 37], [-66, 33], [-37, 14], [-70, 20], [-50, 45]];
  spots.forEach(([x, z], i) => { for (const s of [1, -1]) { const k = 1 + (i * 37 % 10) / 16; trunks.push([x, 2.6 * k, z * s, i, k]); if (i % 3 === 1) bare.push([x, 4.2 * k, z * s, i, k]); else crowns.push([x, 6 * k, z * s, i, k], [x, 8 * k, z * s, i + 1, k * 0.74], [x, 9.7 * k, z * s, i + 2, k * 0.48]); obstacles.push({ t: 'c', x, z: z * s, r: 0.5 * k, h: 8 }); } });
  for (const [x, z, r] of [[-34, 0, 1.6], [-45, 0, 1.2], [-59, 0, 1.9], [-53, 14, 1.1], [-66, 41, 1.6], [-32, 18, 1.1], [38, 9, 1.1], [68, 28, 1.7], [-8, 57, 1.2], [9, 56, 1]]) for (const s of z ? [1, -1] : [1]) { bould.push([x, M.ground(x, z) + r * 0.55, z * s, x, r * 1.1, r * 0.95]); obstacles.push({ t: 'c', x, z: z * s, r: r * 1.06, h: r * 1.45 }); }
  const bark = stone({ color: 0x3f3026 }), leaf = stone({ color: 0x2b3520, flatShading: true });
  // ---- east: a ruined village with a chapel ----
  for (const s of [1, -1]) {
    wallAt(46, s * 15, 4.5, 0.45, 3.4); wallAt(41.9, s * 19.2, 0.45, 3.8, 2.6); wallAt(50.1, s * 17.4, 0.45, 2, 3); wallAt(47.8, s * 23, 2.7, 0.45, 1.5); debris(46, s * 19, 16, 4);
    wallAt(62, s * 31, 3.8, 0.45, 2.8); wallAt(58.6, s * 34.4, 0.45, 3, 3.6); wallAt(65.4, s * 33, 0.45, 1.6, 1.4); debris(62, s * 34, 12, 4); for (const [x, z, t] of [[46, 18.5, 0.45], [61.5, 34, -0.5]]) { const b = put(root, new THREE.BoxGeometry(0.3, 0.3, 7), char, x, 1.5, z * s, t * s); b.rotation.x = 0.35; }
    wallAt(62, s * 6.2, 6, 0.5, s > 0 ? 5.4 : 3); fireAt(M, root, 47.5, 0.05, s * 18.8, 1.5, s > 0 ? 2 : 0, 20);
  }
  wallAt(68, 0, 0.5, 6.2, 7.5); { const t = put(root, new THREE.CylinderGeometry(1.6, 1.8, 11, 14), brickT, 56.5, 5.5, 8.6); t.castShadow = true; obstacles.push({ t: 'c', x: 56.5, z: 8.6, r: 1.8, h: 11 }); obstacles.push({ t: 'c', x: 56.5, z: -8.6, r: 1.8, h: 2.4 }); put(root, new THREE.CylinderGeometry(1.7, 1.8, 2.4, 14), brickT, 56.5, 1.2, -8.6); }
  // ---- carts ----
  const wheel = new THREE.TorusGeometry(0.62, 0.09, 6, 18), wheels = [];
  for (const s of [1, -1]) for (const [x, z] of [[33, 27], [-20, 52]]) { const X = x * s, Z = z * s, b = put(root, new THREE.BoxGeometry(2, 0.18, 3.4), wood, X, 0.85, Z); b.rotation.x = 0.16; for (const q of [1, -1]) { put(root, new THREE.BoxGeometry(0.1, 0.6, 3.3), wood, X + q, 1.2, Z).rotation.x = 0.16; wheels.push([X + q * 1.18, 0.62, Z - 0.5, Math.PI / 2]); } obstacles.push({ t: 'b', x: X, z: Z, hx: 1.3, hz: 1.7, h: 1.5 }); } many(root, wheel, wood, wheels);

  // ---- the two camps ----
  const tentGeo = lathe([[2.5, 0], [2.3, 1.5], [0.05, 3.6]], 10), pal = [], swords = [], hafts = [], poles = [], flags = [[], []];
  for (const s of [1, -1]) {
    const tm = s > 0 ? 0 : 1, canvas = stone({ color: tm ? 0xa8584c : 0x5f78a8, flatShading: true, side: THREE.DoubleSide }), tents = [];
    for (const [x, z] of [[25, 67], [-25, 67], [33, 60], [-33, 60], [18, 74.5], [-18, 74.5]]) { tents.push([x, 0, z * s, x]); obstacles.push({ t: 'c', x, z: z * s, r: 2.45, h: 3.4 }); } many(root, tentGeo, canvas, tents);
    for (const x of [-15, 15]) { // siege engines
      const z = 57 * s, g = new THREE.Group(), A = (w, h, d, X, Y, Z, rx) => { const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood)); m.position.set(X, Y, Z); if (rx) m.rotation.x = rx; g.add(m); }; for (const q of [1, -1]) { A(0.28, 0.3, 4, q * 0.9, 0.5, 0); A(0.24, 2.6, 0.24, q * 0.9, 1.6, 0.3, 0.2); for (const k of [1.3, -1.3]) { const w = new THREE.Mesh(wheel, wood); w.rotation.y = Math.PI / 2; w.position.set(q * 1.15, 0.62, k); g.add(w); } } A(2.1, 0.24, 0.24, 0, 2.7, 0.55); A(0.22, 0.22, 4.4, 0, 2.1, -0.5, -0.75); g.position.set(x, 0, z); g.rotation.y = s > 0 ? Math.PI : 0; root.add(g); obstacles.push({ t: 'c', x, z, r: 1.9, h: 3 });
    }
    for (const x of [-9, 9, -27, 27]) { const z = 61 * s; poles.push([x, 3.6, z, 0]); flags[tm].push([x + 0.95, 5.4, z, 0]); obstacles.push({ t: 'c', x, z, r: 0.2, h: 7 }); }
    fireAt(M, root, 0, 0.1, 61 * s, 1.2, 1.7, 18); obstacles.push({ t: 'c', x: 0, z: 61 * s, r: 0.8, h: 0.6 }); many(root, new THREE.CylinderGeometry(0.12, 0.12, 1.5, 6), char, [0, 1, 2, 3].map(i => [0, 0.18, 61 * s, i * 0.8, 1, 1, 1, Math.PI / 2]));
    for (let i = -42; i <= 42; i++) { const a = i * 0.0115 * 1.12; pal.push([Math.sin(a) * 81, 1.5, Math.cos(a) * 81 * s, a, 1, rand(0.9, 1.15), 1]); }
  }
  const palG = lathe([[0.42, -1.9], [0.42, 1.4], [0.02, 2.1]], 7); many(root, palG, wood, pal);
  const cloth = ['#2456b0', '#a82a22'].map(k => new THREE.MeshStandardMaterial({ map: clothTex(k), side: THREE.DoubleSide, roughness: 0.85 })), polesLater = () => { many(root, new THREE.CylinderGeometry(0.06, 0.09, 7.2, 6), wood, poles); flags.forEach((l, i) => many(root, new THREE.PlaneGeometry(1.7, 3), cloth[i], [...l, ...torn[i]])); };
  // ---- what the fighting left behind ----
  const scorch = makeTex(128, (g, s) => { g.clearRect(0, 0, s, s); for (let i = 0; i < 40; i++) { const a = rand(0, TAU), d = rand(0, 26), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = rand(10, 34), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(14,10,8,.3)'); q.addColorStop(1, 'rgba(14,10,8,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); } }, 1), burnt = [], embers = [], torn = [[], []];
  for (const [x, z, r] of [[-7, 40, 3], [9, 30, 2.4], [-18, 34, 2.8], [20, 51, 3.2], [-28, 45, 2.4], [35, 14, 3], [-30, 8, 3.4], [6, 52, 2.2], [27, 34, 2.6], [40, 30, 3], [-12, 60, 2.2], [54, 16, 3.6]]) for (const s of [1, -1]) { burnt.push([x * s, 0.03 + M.ground(x, z), z * s, rand(0, 6), r]); embers.push([x * s, z * s]); }
  const bg = new THREE.PlaneGeometry(2.6, 2.6); bg.rotateX(-Math.PI / 2); many(root, bg, new THREE.MeshBasicMaterial({ map: scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), burnt, false);
  embers.forEach(([x, z], i) => { if (i % 3 === 0) M.flames.push(makeFlame(root, x, M.ground(x, z), z, rand(0.7, 1.2))); });
  for (const s of [1, -1]) for (const [x, z] of [[-6, 23], [16, 38], [-26, 31], [37, 42], [-9, 49]]) { poles.push([x * s, 2, z * s, 0, 1, 0.75, 1, 0.12, s * 0.1]); torn[s > 0 ? 0 : 1].push([x * s + 0.85, 3.5, z * s, 0, 1, 0.8, 1, 0.12, s * 0.1]); }
  for (let i = 0; i < 90; i++) { const x = rand(-34, 34), z = rand(-56, 56); if (Math.hypot(x, z) > 74 || obstacles.some(o => o.t === 'c' ? Math.hypot(x - o.x, z - o.z) < o.r + 0.4 : Math.abs(x - o.x) < o.hx + 0.4 && Math.abs(z - o.z) < o.hz + 0.4)) continue; const y = M.ground(x, z); if (i % 2) swords.push([x, y + 0.42, z, rand(0, 6), 1, 1, 1, rand(-0.35, 0.35), rand(-0.3, 0.3)]); else hafts.push([x, y + 0.7, z, rand(0, 6), 1, 1, 1, rand(-0.6, 0.6), rand(-0.5, 0.5)]); }
  { const s = new THREE.Shape(); [[-0.035, -0.6], [0.035, -0.6], [0.035, 0.3], [0.19, 0.3], [0.19, 0.36], [0.03, 0.36], [0.03, 0.6], [-0.03, 0.6], [-0.03, 0.36], [-0.19, 0.36], [-0.19, 0.3], [-0.035, 0.3]].forEach((q, i) => i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])); many(root, new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), steel, swords); } many(root, new THREE.CylinderGeometry(0.025, 0.03, 1.7, 6), wood, hafts);
  many(root, new THREE.CylinderGeometry(0.24, 0.42, 5.4, 8), bark, trunks); many(root, new THREE.ConeGeometry(2.6, 3.6, 8), leaf, crowns); many(root, new THREE.CylinderGeometry(0.05, 0.22, 4, 6), bark, bare); many(root, new THREE.DodecahedronGeometry(1, 1), rock, bould); many(root, new THREE.DodecahedronGeometry(1), rock, rubble);
  polesLater();
  // ---- grass, the hills around, the ridges far away ----
  const blade = new THREE.BufferGeometry(); { const v = [], n = []; for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, x = Math.cos(a), z = Math.sin(a), h = 0.28 + (k % 3) * 0.08; v.push(x * 0.05 - z * 0.03, 0, z * 0.05 + x * 0.03, x * 0.05 + z * 0.03, 0, z * 0.05 - x * 0.03, x * 0.2, h, z * 0.2); for (let j = 0; j < 3; j++) n.push(0, 1, 0); } blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); }
  const tufts = []; for (let i = 0; i < 5200; i++) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * 92, x = Math.cos(a) * d, z = Math.sin(a) * d; if (d < 13 || Math.abs(x) < 9 && Math.random() < 0.85) continue; tufts.push([x, far(x, z), z, a, rand(0.7, 1.6)]); }
  many(root, blade, stone({ color: 0x6f6a3c, side: THREE.DoubleSide }), tufts, false);
  const ot = [], oc = []; for (let i = 0; i < 150; i++) { const a = rand(0, TAU), r = rand(90, 190), x = Math.sin(a) * r, z = Math.cos(a) * r, k = rand(0.8, 1.7), y = far(x, z); ot.push([x, y + 2 * k, z, 0, k]); oc.push([x, y + 5.4 * k, z, a, k], [x, y + 7.6 * k, z, a, k * 0.7]); } many(root, new THREE.CylinderGeometry(0.24, 0.42, 5.4, 6), bark, ot, false); many(root, new THREE.ConeGeometry(2.6, 3.8, 7), leaf, oc, false);
  const ridge = stone({ color: 0x514a48, flatShading: true }), hills = []; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + rand(-0.1, 0.1), r = rand(300, 400), h = rand(40, 100); hills.push([Math.sin(a) * r, h / 2 - 8, Math.cos(a) * r, rand(0, 6), rand(60, 110), h, rand(60, 110)]); } many(root, new THREE.ConeGeometry(1, 1, 9, 3), ridge, hills, false);

  // ---- smoke over the front, sparks, and burning shots crossing the sky ----
  const st = makeTex(128, (g, s) => { g.clearRect(0, 0, s, s); for (let i = 0; i < 26; i++) { const x = rand(34, 94), y = rand(34, 94), r = rand(14, 32), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.22)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); } }, 1);
  const puffs = []; for (const [x, z, s] of [[47, 19, 1], [47, -19, 1], [-100, 60, 2.4], [110, -70, 2.6], [30, 125, 2.4], [-40, -130, 2.6]]) for (let i = 0; i < 7; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color: 0x3a332e, transparent: true, depthWrite: false, opacity: 0, rotation: rand(0, 6) })); m.userData = { x, z, s, k: i / 7 }; root.add(m); puffs.push(m); }
  const spk = new Float32Array(260 * 3); for (let i = 0; i < 260; i++) { spk[i * 3] = rand(-60, 60); spk[i * 3 + 1] = rand(0, 12); spk[i * 3 + 2] = rand(-60, 60); } const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(spk, 3)); const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffa050, size: 0.07, transparent: true, opacity: 0.8, depthWrite: false })); sparks.frustumCulled = false; root.add(sparks);
  const shots = [0, 1].map(i => { const f = makeFlame(root, 0, -50, 0, 3.2); f.userData = { s: 1, t: -3 - i * 5 }; return f; });

  M.spawns = (team, i) => { const s = team ? -1 : 1; return { p: new V3(((i % 5) - 2 + (i % 10 > 4 ? 0.5 : 0)) * 3.6 * s, 0, s * (65 + Math.floor((i % 10) / 5) * 3)), yaw: team ? 0 : Math.PI }; };
  M.update = (dt, t) => {
    flicker(M, dt, t); sky.uniforms.t.value = t;
    for (const m of puffs) { const u = m.userData; u.k = (u.k + dt * 0.055) % 1; const k = u.k; m.position.set(u.x + k * k * 16 * u.s, 1 + k * 24 * u.s, u.z + k * 5); m.scale.setScalar((3 + k * 13) * u.s); m.material.opacity = Math.min(1, k * 6) * (1 - k) * 0.6; }
    const a = sg.attributes.position; for (let i = 0; i < 260; i++) { let y = a.getY(i) + dt * (0.5 + (i % 7) * 0.12); if (y > 12) y = 0; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t + i) * dt * 0.5); } a.needsUpdate = true;
    shots.forEach((f, i) => { const u = f.userData; u.t += dt / 5; if (u.t > 1) { u.t = -rand(0.8, 2.4); u.x = rand(-60, 60); u.d = Math.random() < 0.5 ? 1 : -1; } f.visible = u.t > 0 && u.x != null; if (f.visible) f.position.set(u.x + u.t * 14, Math.sin(u.t * Math.PI) * 46 + 4, u.d * (130 - 260 * u.t)); });
    // the sun's shadow box goes along with whoever the camera follows (in steps, so the shadows don't crawl)
    const f = G.camSubject || (G.war && G.state !== 'menu' ? { pos: G.filmAt || camera.position } : null); if (f && M.sun) { const q = 68 / 2048 * 16, x = Math.round(f.pos.x / q) * q, z = Math.round(f.pos.z / q) * q; M.sun.target.position.set(x, 0, z); M.sun.position.set(x + sunDir.x, sunDir.y, z + sunDir.z); }
  };
  return M;
}
