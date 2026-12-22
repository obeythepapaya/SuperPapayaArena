'use strict';
// Terrain: one place that knows the ground and the walls. Shots, blasts and skills ask here what is in the way,
// and everything drawn on the ground is laid over the real ground (steps, slopes, hills) and stops at walls.
// Skills go through walls only when they are made to (see "through" in G.aoe, and Fault Line).

// The first thing a ray meets within maxT: ground, wall, pillar or crate, each with its real height. dir has length 1.
// {t, what: 'ground' | 'side' | 'top' | null}
Phys.ray3 = function (a, dir, maxT, noGround) {
  let best = maxT, what = null; const h = Math.hypot(dir.x, dir.z);
  if (h > 1e-5) {
    for (const o of this.obstacles) {
      let t0, t1;
      if (o.t === 'c') {
        const fx = a.x - o.x, fz = a.z - o.z, b = (fx * dir.x + fz * dir.z) / h, c = fx * fx + fz * fz - o.r * o.r, disc = b * b - c;
        if (disc <= 0) continue; const q = Math.sqrt(disc); t0 = (-b - q) / h; t1 = (-b + q) / h;
      } else {
        t0 = -1e9; t1 = 1e9;
        for (const [p, d, c, s] of [[a.x, dir.x, o.x, o.hx], [a.z, dir.z, o.z, o.hz]]) {
          if (Math.abs(d) < 1e-8) { if (p < c - s || p > c + s) { t1 = -1; break; } continue; }
          const u = (c - s - p) / d, v = (c + s - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
        }
        if (t0 > t1) continue;
      }
      if (t1 <= 0 || t0 >= best) continue;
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
  const m = new THREE.Mesh(geo, mat), c = { x: p.x, z: p.z }; m.frustumCulled = false; let lim = free ? null : Phys.reach(p, r, seg), ls = -1, la = 0;
  m.lay = (s, a = 0) => {
    if (s === ls && a === la) return; const move = s !== ls; ls = s; la = a;
    for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= seg; i++, k++) {
      const an = i / seg * TAU, cs = Math.cos(an), sn = Math.sin(an); let d = (r0 + (r - r0) * j / n) * s;
      if (lim && lim[i] < r * s) d = thin ? d * lim[i] / (r * s) : Math.min(d, lim[i]);
      if (move) { const x = c.x + cs * d, z = c.z + sn * d; pos[k * 3] = x; pos[k * 3 + 1] = groundTop(x, z) + lift; pos[k * 3 + 2] = z; }
      const u = d / (r * s || 1) * 0.5; uv[k * 2] = 0.5 + Math.cos(an + a) * u; uv[k * 2 + 1] = 0.5 + Math.sin(an + a) * u;
    }
    if (move) geo.attributes.position.needsUpdate = true; geo.attributes.uv.needsUpdate = true;
  };
  m.at = (x, z, s = 1) => { c.x = x; c.z = z; ls = -1; m.lay(s, la); };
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
