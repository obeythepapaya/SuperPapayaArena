'use strict';
// Walls, pillars and sight lines of the place you fight in (the places themselves: arenas.js, which sets these three)
let ARENA_R = 37;     // how far from the middle a fighter's center can go
let WALL_R = 37.9;    // the inner face of the outer wall
let groundH = () => 0; // height of the ground at (x, z)

// Colliders. 'c' = circle {x,z,r}, 'b' = axis-aligned box {x,z,hx,hz}. h = height (projectiles above it pass over).
const Phys = {
  obstacles: [],
  // y = how high the feet are: what you stand on, or are above, doesn't push you away
  resolve(p, rad, y) {
    for (const o of this.obstacles) {
      if (y != null && o.top != null && y >= o.top - 0.35) continue;
      if (o.t === 'c') {
        const dx = p.x - o.x, dz = p.z - o.z; const d = Math.hypot(dx, dz); const m = o.r + rad;
        if (d < m && d > 1e-5) { p.x = o.x + dx / d * m; p.z = o.z + dz / d * m; }
      } else {
        const cx = clamp(p.x, o.x - o.hx, o.x + o.hx), cz = clamp(p.z, o.z - o.hz, o.z + o.hz);
        const dx = p.x - cx, dz = p.z - cz; const d = Math.hypot(dx, dz);
        if (d < rad) {
          if (d > 1e-5) { p.x = cx + dx / d * rad; p.z = cz + dz / d * rad; }
          else {
            const px = o.hx - Math.abs(p.x - o.x), pz = o.hz - Math.abs(p.z - o.z);
            if (px < pz) p.x = o.x + Math.sign(p.x - o.x || 1) * (o.hx + rad);
            else p.z = o.z + Math.sign(p.z - o.z || 1) * (o.hz + rad);
          }
        }
      }
    }
    const r = Math.hypot(p.x, p.z), lim = ARENA_R - rad;
    if (r > lim) { p.x *= lim / r; p.z *= lim / r; }
  },
  // 2D ray (dx,dz normalized) against obstacles and the outer wall; returns the distance to the first hit.
  rayT(ax, az, dx, dz, maxT) {
    let best = maxT;
    for (const o of this.obstacles) {
      if (o.h < 1) continue; // low things (pillar bases) block walking, not sight or shots
      if (o.t === 'c') {
        const fx = ax - o.x, fz = az - o.z;
        const b = fx * dx + fz * dz, c = fx * fx + fz * fz - o.r * o.r;
        if (c < 0) continue; // starting inside: ignore
        const disc = b * b - c;
        if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t >= 0 && t < best) best = t; }
      } else {
        let tmin = 0, tmax = best, miss = false;
        for (const ax2 of [0, 1]) {
          const a0 = ax2 ? az : ax, d = ax2 ? dz : dx, c = ax2 ? o.z : o.x, h = ax2 ? o.hz : o.hx;
          if (Math.abs(d) < 1e-8) { if (a0 < c - h || a0 > c + h) { miss = true; break; } }
          else {
            let t1 = (c - h - a0) / d, t2 = (c + h - a0) / d; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
            tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) { miss = true; break; }
          }
        }
        if (!miss && tmin < best && !(tmin === 0 && Math.abs(ax - o.x) < o.hx && Math.abs(az - o.z) < o.hz)) best = tmin;
      }
    }
    // outer wall circle (from inside)
    const b = ax * dx + az * dz, c = ax * ax + az * az - WALL_R ** 2;
    const disc = b * b - c;
    if (disc >= 0) { const t = -b + Math.sqrt(disc); if (t >= 0 && t < best) best = t; }
    return best;
  },
  los(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z; const L = Math.hypot(dx, dz);
    if (L < 1e-4) return true;
    return this.rayT(a.x, a.z, dx / L, dz / L, L) >= L - 1e-3;
  },
  inside(x, z, y, pad) {
    for (const o of this.obstacles) {
      if (y > o.h) continue;
      if (o.t === 'c') { if (Math.hypot(x - o.x, z - o.z) < o.r + pad) return true; }
      else if (Math.abs(x - o.x) < o.hx + pad && Math.abs(z - o.z) < o.hz + pad) return true;
    }
    return Math.hypot(x, z) > WALL_R;
  }
};

// A fire: soft tongues of flame that always face you, over a warm glow (the group's height flickers, M.update)
let flameMaps = null;
function makeFlame(scene, x, y, z, s) {
  if (!flameMaps) {
    const tongue = (stops, lean) => makeTex(128, (g, S) => {
      g.clearRect(0, 0, S, S); g.filter = 'blur(3px)';
      for (const [k, dx, h, col] of stops) { const c = 64 + dx, w = 30 * k, top = 122 - 112 * h, gr = g.createLinearGradient(0, 122, 0, top); gr.addColorStop(0, col[0]); gr.addColorStop(0.55, col[1]); gr.addColorStop(1, col[2]); g.fillStyle = gr; g.beginPath(); g.moveTo(c + lean * 10, top); g.bezierCurveTo(c + w * 0.35, top + 40 * h, c + w * 1.25, 88, c + w * 0.55, 120); g.quadraticCurveTo(c, 127, c - w * 0.55, 120); g.bezierCurveTo(c - w * 1.25, 88, c - w * 0.2, top + 46 * h, c + lean * 10, top); g.fill(); }
      g.filter = 'none';
    }, 1);
    const O = ['rgba(255,120,30,.95)', 'rgba(240,80,16,.8)', 'rgba(190,40,8,0)'], Y = ['rgba(255,214,120,1)', 'rgba(255,160,50,.9)', 'rgba(255,110,20,0)'], C = ['rgba(255,250,220,1)', 'rgba(255,226,140,.9)', 'rgba(255,180,70,0)'];
    flameMaps = [tongue([[1, 0, 0.95, O], [0.7, -17, 0.62, O], [0.7, 18, 0.7, O], [0.72, 2, 0.7, Y], [0.4, 1, 0.42, C]], 0.6), tongue([[1, 0, 0.8, O], [0.6, 15, 0.9, O], [0.7, -16, 0.72, O], [0.66, -3, 0.62, Y], [0.4, -1, 0.36, C]], -0.7)];
    flameMaps.push(makeTex(64, (g, S) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,140,50,.5)'); q.addColorStop(1, 'rgba(255,100,20,0)'); g.fillStyle = q; g.fillRect(0, 0, S, S); }, 1));
  }
  const g = new THREE.Group(), add = (map, w, h, py, op, blend) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: op, depthWrite: false, blending: blend || THREE.NormalBlending, fog: false })); sp.center.set(0.5, py); sp.scale.set(w * s, h * s, 1); sp.position.y = -0.06 * s; g.add(sp); return sp; };
  const glow = add(flameMaps[2], 2.6, 2.6, 0.36, 0.8, THREE.AdditiveBlending), a = add(flameMaps[0], 0.95, 1.5, 0.03, 1), b = add(flameMaps[1], 0.9, 1.35, 0.03, 0.9), off = Math.random() * 9;
  b.onBeforeRender = () => { const t = performance.now() / 1000 + off, k = 0.5 + 0.5 * Math.sin(t * 9); const n = g.userData.near ?? 1; glow.material.opacity = 0.8 * n; a.material.opacity = (0.55 + 0.45 * k) * n; b.material.opacity = Math.max(0.01, (1 - 0.5 * k) * n); a.scale.x = 0.95 * s * (1 + 0.12 * Math.sin(t * 13)); b.scale.x = -0.9 * s * (1 + 0.12 * Math.sin(t * 11 + 2)); };
  g.position.set(x, y, z); g.userData.s = 1; scene.add(g);
  return g;
}
