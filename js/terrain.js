'use strict';
// Terrain: one place that knows the ground and the walls. Shots, blasts and skills ask here what is in the way,
// and everything drawn on the ground is laid over the real ground (steps, slopes, hills) and stops at walls.
// Skills go through walls only when they are made to (see "through" in G.aoe, and Fault Line).

// The first thing a ray meets within maxT: ground, wall, pillar or crate, each with its real height. dir has length 1.
// {t, what: 'ground' | 'side' | 'top' | null}
// What you walk into is a plain box or a round pillar (map.js), but a shot meets the shape that is really drawn there: over a low wall, past the
// neck of an urn or through the gap of a broken pillar the way is free. FIT = how far past the plain shape its drawn parts are still looked at.
const FIT = { side: 0.35, top: 0.45 };
// The drawn triangles of one obstacle, collected once: [corner, two edges] each. null = nothing is drawn there, the plain shape counts
Phys.shape = function (o) {
  if (o.tri !== undefined) return o.tri; const M = this.map; if (!M || !M.root) return null;
  if (!M.solid) { // every solid piece of the map with the ball it fits in
    M.solid = []; M.root.updateMatrixWorld(true); const m4 = new THREE.Matrix4();
    M.root.traverse(q => {
      if (!q.isMesh || q.userData.air) return; const m = Array.isArray(q.material) ? q.material[0] : q.material, g = q.geometry.userData.hit || q.geometry; // (a fluted column counts as a plain round one)
      if (!m || (m.transparent && m.opacity < 0.9) || m.isShaderMaterial || m.alphaTest > 0 || m.blending === THREE.AdditiveBlending || (m.side === THREE.DoubleSide && /Plane|Shape/.test(g.type))) return; // (cloth, leaves and fire let a shot through)
      if (!g.boundingSphere) g.computeBoundingSphere(); const add = (w) => { const b = g.boundingSphere.clone().applyMatrix4(w); if (q.castShadow || q.userData.solid || b.radius > 0.4) M.solid.push({ g, m: w, c: b.center, r: b.radius }); };
      if (q.isInstancedMesh) for (let k = 0; k < q.count; k++) { q.getMatrixAt(k, m4); add(new THREE.Matrix4().multiplyMatrices(q.matrixWorld, m4)); } else add(q.matrixWorld.clone());
    });
  }
  const R = o.t === 'c' ? [o.r, o.r] : [o.hx, o.hz], X = R[0] + FIT.side, Z = R[1] + FIT.side, H = o.h + FIT.top, out = [], a = new V3(), b = new V3(), c = new V3();
  for (const s of M.solid) {
    if (Math.abs(s.c.x - o.x) > X + s.r || Math.abs(s.c.z - o.z) > Z + s.r || s.c.y - s.r > H) continue;
    const P = s.g.attributes.position, I = s.g.index, n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(s.m); b.fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(s.m); c.fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(s.m);
      if (Math.min(a.x, b.x, c.x) > o.x + X || Math.max(a.x, b.x, c.x) < o.x - X || Math.min(a.z, b.z, c.z) > o.z + Z || Math.max(a.z, b.z, c.z) < o.z - Z || Math.min(a.y, b.y, c.y) > H) continue;
      if (a.y < groundH(a.x, a.z) + 0.06 && b.y < groundH(b.x, b.z) + 0.06 && c.y < groundH(c.x, c.z) + 0.06) continue; // the floor itself
      out.push(a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, c.x - a.x, c.y - a.y, c.z - a.z);
    }
  }
  if (!out.length) return (o.tri = null);
  // laid out in layers of a metre: a shot only looks at the layers it flies through
  const T = new Float32Array(out), rows = []; let y0 = 1e9; for (let i = 0; i < out.length; i += 9) y0 = Math.min(y0, out[i + 1], out[i + 1] + out[i + 4], out[i + 1] + out[i + 7]);
  for (let i = 0; i < out.length; i += 9) { const p = out[i + 1], q = p + out[i + 4], r = p + out[i + 7]; for (let k = Math.floor(Math.min(p, q, r) - y0), n = Math.floor(Math.max(p, q, r) - y0); k <= n; k++) { const l = rows[k] || (rows[k] = []); for (let j = 0; j < 9; j++) l.push(out[i + j]); } }
  T.y0 = y0; T.rows = Array.from(rows, l => (l ? new Float32Array(l) : null)); return (o.tri = T);
};
// the first drawn triangle between t0 and t1 along the ray; [up] says whether it faces upward
const TRI = { t: 0, up: false };
function triHit(S, a, d, t0, t1) {
  let best = t1, k = -1, T = null; const p0 = a.y + d.y * t0 - S.y0, p1 = a.y + d.y * t1 - S.y0, r1 = Math.min(S.rows.length - 1, Math.floor(Math.max(p0, p1) + 0.01));
  for (let r = Math.max(0, Math.floor(Math.min(p0, p1) - 0.01)); r <= r1; r++) { const L = S.rows[r]; if (!L) continue; const i = rowHit(L, a, d, t0, best); if (i >= 0) { best = TRI.t; k = i; T = L; } }
  if (k < 0) return false; const nx = T[k + 4] * T[k + 8] - T[k + 5] * T[k + 7], ny = T[k + 5] * T[k + 6] - T[k + 3] * T[k + 8], nz = T[k + 3] * T[k + 7] - T[k + 4] * T[k + 6];
  TRI.t = best; TRI.up = Math.abs(ny) > 0.6 * Math.hypot(nx, ny, nz); return true;
}
function rowHit(T, a, d, t0, t1) {
  let best = t1, k = -1;
  for (let i = 0; i < T.length; i += 9) {
    const e1x = T[i + 3], e1y = T[i + 4], e1z = T[i + 5], e2x = T[i + 6], e2y = T[i + 7], e2z = T[i + 8];
    const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-9 && det < 1e-9) continue;
    const f = 1 / det, sx = a.x - T[i], sy = a.y - T[i + 1], sz = a.z - T[i + 2], u = (sx * px + sy * py + sz * pz) * f; if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * f; if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * f; if (t >= t0 && t < best) { best = t; k = i; }
  }
  if (k >= 0) TRI.t = best; return k;
}
Phys.ray3 = function (a, dir, maxT, noGround) {
  let best = maxT, what = null; const h = Math.hypot(dir.x, dir.z);
  if (h > 1e-5) {
    for (const o of this.obstacles) {
      let t0, t1; const T = this.shape(o), m = T ? FIT.side : 0;
      if (o.t === 'c') {
        const fx = a.x - o.x, fz = a.z - o.z, b = (fx * dir.x + fz * dir.z) / h, c = fx * fx + fz * fz - (o.r + m) * (o.r + m), disc = b * b - c;
        if (disc <= 0) continue; const q = Math.sqrt(disc); t0 = (-b - q) / h; t1 = (-b + q) / h;
      } else {
        t0 = -1e9; t1 = 1e9;
        for (const [p, d, c, s] of [[a.x, dir.x, o.x, o.hx + m], [a.z, dir.z, o.z, o.hz + m]]) {
          if (Math.abs(d) < 1e-8) { if (p < c - s || p > c + s) { t1 = -1; break; } continue; }
          const u = (c - s - p) / d, v = (c + s - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
        }
        if (t0 > t1) continue;
      }
      if (t1 <= 0 || t0 >= best) continue;
      if (T) { // the drawn shape decides
        const lo = Math.max(0, t0), hi = Math.min(best, t1), top = o.h + FIT.top; if (lo >= hi || (a.y + dir.y * lo > top && a.y + dir.y * hi > top)) continue;
        if (triHit(T, a, dir, lo, hi)) { best = TRI.t; what = TRI.up && dir.y < 0 ? 'top' : 'side'; } continue;
      }
      if (t0 < 0 && a.y <= o.h) continue; // starts inside it: ignored
      if (t0 >= 0 && a.y + dir.y * t0 <= o.h) { best = t0; what = 'side'; } // into its side
      else if (dir.y < 0) { const t = (o.h - a.y) / dir.y; if (t >= 0 && t < t1 && t < best) { best = t; what = 'top'; } } // down onto its top
    }
    const b = (a.x * dir.x + a.z * dir.z) / h, c = a.x * a.x + a.z * a.z - WALL_R ** 2, disc = b * b - c;
    if (disc >= 0) { const t = (-b + Math.sqrt(disc)) / h; if (t >= 0 && t < best) { best = t; what = 'side'; } }
  }
  if (!noGround) { // the ground: walk along the ray, then close in on the exact place
    const under = (t) => a.y + dir.y * t - groundH(a.x + dir.x * t, a.z + dir.z * t), step = 0.4 / Math.max(h, 0.2);
    if (under(0) > 0) for (let t = 0; t < best;) {
      const n = Math.min(best, t + step);
      if (under(n) < 0) { let lo = t, hi = n; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (under(m) < 0) hi = m; else lo = m; } best = lo; what = 'ground'; break; }
      t = n; if (n >= best) break;
    }
  }
  return { t: best, what };
};
// Is the way free between two points in the air?
Phys.clear = function (a, b) {
  const d = new V3(b.x - a.x, b.y - a.y, b.z - a.z), L = d.length(); if (L < 1e-4) return true;
  return !this.ray3(a, d.divideScalar(L), L - 1e-3).what;
};
// Can what happens at a reach somebody at b? (both are places on the ground: chest to chest, or over a low wall head to head)
const CHEST = 1.35, HEAD = 1.8;
Phys.los = function (a, b) {
  return this.clear({ x: a.x, y: a.y + CHEST, z: a.z }, { x: b.x, y: b.y + CHEST, z: b.z }) || this.clear({ x: a.x, y: a.y + HEAD, z: a.z }, { x: b.x, y: b.y + HEAD, z: b.z });
};
// The same for a blast: it can go off in the air or on the floor
Phys.blast = function (p, e) { return this.los({ x: p.x, y: Math.max(groundH(p.x, p.z), p.y - CHEST), z: p.z }, e); };
// How far an area spreads from its middle in each of n directions before a wall or a rise stops it (the same test as the damage)
Phys.reach = function (p, r, n) {
  const y = groundH(p.x, p.z), k = [p.x, y, p.z, r, n, G.map && G.map.id].join(); if (this._rk === k) return this._rv;
  const out = new Float32Array(n + 1), a = { x: p.x, y: y + CHEST, z: p.z }, d = new V3();
  for (let i = 0; i <= n; i++) {
    const an = i / n * TAU, x = p.x + Math.cos(an) * r, z = p.z + Math.sin(an) * r;
    d.set(x - p.x, groundH(x, z) - y, z - p.z); const L = d.length(); d.divideScalar(L); out[i] = this.ray3(a, d, L).t / L * r;
  }
  this._rk = k; return this._rv = out;
};
// highest ground in a small cross round a place (so nothing sinks into the edge of a step)
const groundTop = (x, z) => Math.max(groundH(x, z), groundH(x + 0.12, z), groundH(x - 0.12, z), groundH(x, z + 0.12), groundH(x, z - 0.12));
// the way the ground leans, as a turn for flat things that lie on it
const LEAN = new V3();
function groundLean(x, z, q) { return q.setFromUnitVectors(UP, LEAN.set(groundH(x - 0.5, z) - groundH(x + 0.5, z), 1, groundH(x, z - 0.5) - groundH(x, z + 0.5)).normalize()); }

// A disc or ring that lies on the ground. It follows every bump, and ends where a wall stands.
//   .lay(s, a)  draw it at size s (0..1) and turned by a;  .at(x, z)  move it
// free = don't look for walls (for things that move along with somebody)
function landMesh(p, r0, r, mat, lift, free, seg = 60) {
  const thin = r0 > r * 0.75, n = thin ? 1 : Math.max(3, Math.ceil((r - r0) / 0.3)), N = (n + 1) * (seg + 1), pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), ix = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(ix);
  const m = new THREE.Mesh(geo, mat), c = { x: p.x, z: p.z }; m.frustumCulled = false; let lim = free ? null : Phys.reach(p, r, seg), ls = -1, la = 0; const py = p.y != null ? p.y + 0.05 : -1e9; // (cast on top of a wall it lies up there)
  const turn = landMesh.n = (landMesh.n || 0) + 1; let put = 0;
  // A ring that grows is laid anew in every picture. The ground under it stays the same, so from the third time on its height is taken from a table, measured once along every ray (in a fight with a lot of fire this alone was 15% of all the work; stress test, 2026-12-29)
  let ua = 0, wasClip = false, first = true; const CS = new Float64Array(seg + 1), SN = new Float64Array(seg + 1); for (let i = 0; i <= seg; i++) { CS[i] = Math.cos(i / seg * TAU); SN[i] = Math.sin(i / seg * TAU); }
  let tab = null, moved = 0; const K = Math.max(5, Math.ceil(r / 0.22)), high = (x, z) => Math.max(groundTop(x, z), Phys.floor(x, z, py)) + lift;
  const table = () => { tab = new Float32Array((K + 1) * (seg + 1)); for (let i = 0; i <= seg; i++) { const an = i / seg * TAU, cs = Math.cos(an), sn = Math.sin(an); for (let q = 0; q <= K; q++) { const d = r * q / K; tab[i * (K + 1) + q] = high(c.x + cs * d, c.z + sn * d); } } };
  const from = (i, d) => { const u = Math.min(K, d / r * K), q = Math.min(K - 1, Math.floor(u)), o = i * (K + 1) + q, A = tab[o], B = tab[o + 1]; return Math.abs(A - B) > 0.12 ? (u - q < 0.02 ? A : Math.max(A, B)) : A + (B - A) * (u - q); }; // (at a step it stays on the upper side, so nothing sinks in)
  m.lay = (s, a = 0) => {
    if (s === ls && a === la) return; if (ls >= 0 && G.war && Perf.fast && (Perf.beat + turn) % 2 && put) { put = 0; return; } put = 1; /* (a ring that spreads or turns: every second picture will do in a big fight on a fast screen) */ const move = s !== ls; ls = s; la = a; if (move && !free && !tab && ++moved === 3) table();
    const R = r * s || 1; let clip = false; if (lim) for (let i = 0; i <= seg; i++) if (lim[i] < R) { clip = true; break; } const uvs = a !== ua || clip || wasClip || first; ua = a; wasClip = clip; first = false; // (nothing in the way and not turned: the picture on it stays as it is)
    for (let i = 0; i <= seg; i++) { const cs = CS[i], sn = SN[i], l = clip ? lim[i] : R, cu = uvs ? Math.cos(i / seg * TAU + a) : 0, su = uvs ? Math.sin(i / seg * TAU + a) : 0;
      for (let j = 0; j <= n; j++) { const k = j * (seg + 1) + i; let d = (r0 + (r - r0) * j / n) * s; if (l < R) d = thin ? d * l / R : Math.min(d, l);
        if (move) { const x = c.x + cs * d, z = c.z + sn * d; pos[k * 3] = x; pos[k * 3 + 1] = tab ? from(i, d) : high(x, z); pos[k * 3 + 2] = z; }
        if (uvs) { const u = d / R * 0.5; uv[k * 2] = 0.5 + cu * u; uv[k * 2 + 1] = 0.5 + su * u; } } }
    if (move) geo.attributes.position.needsUpdate = true; if (uvs) geo.attributes.uv.needsUpdate = true;
  };
  m.at = (x, z, s = 1) => { tab = null; moved = -1e9; c.x = x; c.z = z; ls = -1; m.lay(s, la); };
  m.lay(1); return m;
}
// A low wall of light round an area, standing on the ground and pressed against what is in its way. .lay(size, height, turn)
function landFence(p, r, h, mat, seg = 60) {
  const pos = new Float32Array((seg + 1) * 6), nor = new Float32Array((seg + 1) * 6), uv = new Float32Array((seg + 1) * 4), ix = [], lim = Phys.reach(p, r, seg);
  for (let i = 0; i < seg; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(ix);
  if (mat.map) mat.map.wrapS = THREE.RepeatWrapping;
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; let last = '';
  m.lay = (s, k = 1, turn = 0) => {
    const key = s + ',' + k, move = key !== last; last = key;
    for (let i = 0; i <= seg; i++) {
      const an = i / seg * TAU, cs = Math.cos(an), sn = Math.sin(an), a = i * 6;
      if (move) { const d = Math.min(r * s, lim[i]), x = p.x + cs * d, z = p.z + sn * d, y = groundH(x, z); pos.set([x, y, z, x, y + h * k, z], a); nor.set([cs, 0, sn, cs, 0, sn], a); }
      uv.set([i / seg + turn, 0, i / seg + turn, 1], i * 4);
    }
    if (move) { geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true; } geo.attributes.uv.needsUpdate = true;
  };
  m.lay(1); return m;
}
// A crack: a thin strip that runs over the ground from p in direction an (ends at a wall)
function landStrip(p, an, len, w, mat, lift) {
  const n = Math.max(2, Math.ceil(len / 0.3)), pos = [], ix = [], cs = Math.cos(an), sn = Math.sin(an), y = groundH(p.x, p.z);
  len = Math.min(len, Phys.ray3({ x: p.x, y: y + CHEST, z: p.z }, new V3(cs, 0, sn), len, true).t);
  for (let i = 0; i <= n; i++) { const d = len * i / n, k = w / 2 * (1 - 0.7 * i / n); for (const s of [k, -k]) { const x = p.x + cs * d - sn * s, z = p.z + sn * d + cs * s; pos.push(x, groundTop(x, z) + lift, z); } if (i < n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(ix); const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; return m;
}
