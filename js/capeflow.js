'use strict';
// ================= capes that really flow (user, 2026-12-31: "make the capes ... really flow ... kind of all over, you know what I mean? Like super badass") =================
// Until now a cape was three stiff lengths swinging behind each other (cloth.js, still used for everybody far away). Here it is cloth: a net of points in the WORLD, with weight, pulled by the shoulders, carried by the air
// you run through and by the draught of the place. So it streams out behind a runner, swings round after a turn, whips in a blow, flies up in a jump and sinks down again in folds.
// It cannot go through the back, the arms, the legs, the skirt, the weapon on the back or the ground: the same measures as before (Cloth.keep). Only looks; nothing here touches the fight.
const CapeFlow = (() => {
  const C = 9, R = 13, N = C * R, on = !/[?&]stiffcape\b/.test(location.search);
  const O = { g: 12.5, drag: 0.80, face: 1.55, flutter: 0.85, long: 1.13, wide: 0.62, iter: 4, bend: 0.20, calm: 3.4, stiff: 0.55 }; // (weight; how much the air takes along: every thread, and the broad side; how lively; longer and wider than the old one; rounds; how much it dislikes sharp folds)
  const V3_ = THREE.Vector3, P = new V3_(), M = new THREE.Matrix4(), MI = new THREE.Matrix4(), W = new V3_(), A = new V3_(), B = new V3_(), NN = new V3_();
  // what holds what: [i, j, how firmly]; the lengths come with each cape
  const L = []; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = r * C + c; if (c < C - 1) L.push([i, i + 1, 1]); if (r < R - 1) L.push([i, i + C, 1]); if (c < C - 1 && r < R - 1) { L.push([i, i + C + 1, 0.45]); L.push([i + 1, i + C, 0.45]); } if (c < C - 2) L.push([i, i + 2, -1]); if (r < R - 2) L.push([i, i + 2 * C, 0]); }
  const LI = Int16Array.from(L.flatMap(l => [l[0], l[1]])), LK = Float32Array.from(L.map(l => l[2])), LN = L.length;
  // the place on the flat cloth of every point: u = -1..1 across, d = metres down
  const flat = (K, u, d) => [u * K.w / 2 * (1 + d * O.wide), -d];
  // the line it is fastened along, seen from the upper body (as in cloth.js)
  const edge = (K, u, o) => { const t = u * K.wrap; return o.set(K.x * Math.sin(t) / Math.sin(K.wrap), K.y - K.drop * u * u, lerp(-K.z, -K.side, Math.pow(Math.abs(u), 1.6))); };
  function make(f, K, len, sc) {
    const s = { p: new Float32Array(N * 3), v: new Float32Array(N * 3), q: new Float32Array(N * 3), ln: new Float32Array(LN), top: new Float32Array(R), gr: new Uint8Array(N), duck: 0, len, sc, K, seed: f.id * 7.3 }; const F = Array.from({ length: N }, (_, i) => flat(K, (i % C) / (C - 1) * 2 - 1, Math.floor(i / C) / (R - 1) * len));
    for (let k = 0; k < LN; k++) { const a = F[LI[k * 2]], b = F[LI[k * 2 + 1]]; s.ln[k] = Math.hypot(a[0] - b[0], a[1] - b[1]) * sc; } for (let r = 0; r < R; r++) s.top[r] = r / (R - 1) * len * sc * 1.03; return s;
  }
  // hanging straight down from where the shoulders are now
  function lay(s, K) { for (let i = 0; i < N; i++) { const u = (i % C) / (C - 1) * 2 - 1, d = Math.floor(i / C) / (R - 1) * s.len, g = Math.min(1, d / 0.25); edge(K, u, P); const x = lerp(P.x, flat(K, u, d)[0], g); P.set(x, P.y - d * 0.985, lerp(P.z, -K.z - 0.05 - d * 0.10, g)).applyMatrix4(M); s.p[i * 3] = P.x; s.p[i * 3 + 1] = P.y; s.p[i * 3 + 2] = P.z; } s.v.fill(0); }
  const noise = (x) => Math.sin(x) * 0.6 + Math.sin(x * 2.17 + 1.3) * 0.3 + Math.sin(x * 4.3 + 0.4) * 0.18;
  function step(f, s, h, w, live, iter) {
    const p = s.p, v = s.v, q = s.q, K = s.K, t = G.time + s.seed; q.set(p);
    // the fastened edge goes with the shoulders
    for (let c = 0; c < C; c++) { edge(K, c / (C - 1) * 2 - 1, P).applyMatrix4(M); const i = c * 3; p[i] = q[i] + (P.x - q[i]) * live; p[i + 1] = q[i + 1] + (P.y - q[i + 1]) * live; p[i + 2] = q[i + 2] + (P.z - q[i + 2]) * live; }
    for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) {
      const i = r * C + c, i3 = i * 3, a = (c ? i - 1 : i) * 3, b = (c < C - 1 ? i + 1 : i) * 3, d = (i - C) * 3, e = (r < R - 1 ? i + C : i) * 3, dn = r / (R - 1);
      const ax = q[b] - q[a], ay = q[b + 1] - q[a + 1], az = q[b + 2] - q[a + 2], bx = q[e] - q[d], by = q[e + 1] - q[d + 1], bz = q[e + 2] - q[d + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      // the air against this bit of cloth: gusts that run down it, stronger the faster it blows
      const g1 = noise(t * (2.6 + w.sp * 0.55) - dn * 4.2 + c * 0.55), g2 = noise(t * 1.7 + c * 1.1 - dn * 2.4 + 5), k = O.flutter * (0.25 + 0.55 * w.sp), rx = w.x - v[i3] + w.sx * g2 * k * 0.55, ry = w.y - v[i3 + 1] + g1 * k * 0.55, rz = w.z - v[i3 + 2] + w.sz * g2 * k * 0.55, fn = (rx * nx + ry * ny + rz * nz) * O.face + g1 * k * 1.7 * dn;
      let vx = v[i3] + (rx * O.drag + nx * fn) * h, vy = v[i3 + 1] + (ry * O.drag * 0.75 + ny * fn - O.g) * h, vz = v[i3 + 2] + (rz * O.drag + nz * fn) * h; { const kd = Math.min(0.5, O.calm * h); vx -= (vx - w.bx) * kd; vy -= (vy - w.by) * kd; vz -= (vz - w.bz) * kd; const up = q[i3 + 1] - q[c * 3 + 1] + 0.12; if (up > 0) vy -= Math.min(1, up * 4) * 26 * h; } /* (thick wool swings out and settles; it does not turn over your head) */ const sp = Math.hypot(vx, vy, vz); if (sp > 15) { const m = 15 / sp; vx *= m; vy *= m; vz *= m; }
      p[i3] = q[i3] + vx * h; p[i3 + 1] = q[i3 + 1] + vy * h; p[i3 + 2] = q[i3 + 2] + vz * h;
    }
    for (let it = 0; it < iter; it++) {
      for (let k = 0; k < LN; k++) {
        const i = LI[k * 2], j = LI[k * 2 + 1], a = i * 3, b = j * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, L0 = s.ln[k], soft = LK[k]; let st = soft > 0 ? soft : soft < 0 ? O.stiff : O.bend; if (soft <= 0 && l > L0) continue; if (soft === 1 && l < L0) st *= s.gr[i] || s.gr[j] ? 0.06 : 0.9; /* (what lies on the ground folds up, it does not stand there like a board: user, 2026-12-31, "cape to be set properly as well") */ // (a skip-one thread only keeps it from folding sharply)
        const m = (l - L0) / l * st; if (i < C) { if (j < C) continue; p[b] -= dx * m; p[b + 1] -= dy * m; p[b + 2] -= dz * m; } else { const n = m * 0.5; p[a] += dx * n; p[a + 1] += dy * n; p[a + 2] += dz * n; p[b] -= dx * n; p[b + 1] -= dy * n; p[b + 2] -= dz * n; }
      }
      // never longer than it is, measured from the shoulder above it
      for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) { const a = c * 3, b = (r * C + c) * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz), mx = s.top[r] * 1.02; if (l > mx) { const m = mx / l; p[b] = p[a] + dx * m; p[b + 1] = p[a + 1] + dy * m; p[b + 2] = p[a + 2] + dz * m; } }
    }
    // out of the body, off the ground
    const gy = f.pos.y; s.gr.fill(0);
    for (let i = C; i < N; i++) { const a = i * 3, u = (i % C) / (C - 1) * 2 - 1, d = Math.floor(i / C) / (R - 1) * s.len; P.set(p[a], p[a + 1], p[a + 2]).applyMatrix4(MI); const x = P.x, y = P.y, z = P.z; Cloth.keep(f, P, u, d); if (x !== P.x || y !== P.y || z !== P.z) { P.applyMatrix4(M); p[a] = P.x; p[a + 1] = P.y; p[a + 2] = P.z; q[a] = lerp(q[a], p[a], 0.10 + 0.85 * s.duck); q[a + 1] = lerp(q[a + 1], p[a + 1], p[a + 1] > q[a + 1] ? 0.04 + 0.92 * s.duck : 0.04); q[a + 2] = lerp(q[a + 2], p[a + 2], 0.10 + 0.85 * s.duck); /* (duck: the back that bends down lays the cloth over itself, it does not throw it) (it slides down off the body, it does not stick) */ }
      if (p[a + 1] < gy + 0.85) { const r1 = groundH(p[a], p[a + 2]), fl = (Math.abs(r1 - gy) < 0.8 ? r1 : gy) + 0.025; if (p[a + 1] < fl + 0.03) s.gr[i] = 1; if (p[a + 1] < fl) { p[a + 1] = fl; q[a] = lerp(q[a], p[a], 0.3); q[a + 2] = lerp(q[a + 2], p[a + 2], 0.3); } } }
    const ih = 1 / h; for (let i = C * 3; i < N * 3; i++) v[i] = (p[i] - q[i]) * ih * 0.997; if (s.duck > 0.02) for (let i = C; i < N; i++) { const a = i * 3; if (v[a + 1] > 0) v[a + 1] *= 1 - 0.5 * s.duck; v[a + 1] -= 16 * s.duck * h; v[a] -= (v[a] - w.bx) * 0.06 * s.duck; v[a + 2] -= (v[a + 2] - w.bz) * 0.06 * s.duck; } // (it falls down heavily and swings little)
  }
  const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  // the seen cloth: softly through the points of the net, with the small deep folds of heavy wool on top
  function show(f, s, lite) {
    const ge = f.cape.geometry, at = ge.attributes.position, a = at.array, K = s.K, X = f.capeX, Y = f.capeY, p = s.p, n = at.count, G1 = show.g || (show.g = new Float32Array(R * 3)), len0 = s.len0; let col = null, cu = -9;
    for (let k = 0; k < n; k++) {
      const u = clamp(X[k] / K.w * 2, -1, 1), dn = clamp(-Y[k] / len0, 0, 1), fx = (u + 1) / 2 * (C - 1), fy = dn * (R - 1), i = Math.min(C - 2, Math.floor(fx)), j = Math.min(R - 2, Math.floor(fy)), tx = fx - i, ty = fy - j; P.set(0, 0, 0);
      const i0 = Math.max(0, i - 1), i2 = i + 1, i3 = Math.min(C - 1, i + 2), rr = show.r || (show.r = [0, 0, 0, 0]); rr[0] = Math.max(0, j - 1); rr[1] = j; rr[2] = j + 1; rr[3] = Math.min(R - 1, j + 2); for (let e = 0; e < 3; e++) { const q = show.q || (show.q = [0, 0, 0, 0]); for (let r = 0; r < 4; r++) { const b = rr[r] * C; q[r] = cr(p[(b + i0) * 3 + e], p[(b + i) * 3 + e], p[(b + i2) * 3 + e], p[(b + i3) * 3 + e], tx); } P.setComponent(e, cr(q[0], q[1], q[2], q[3], ty)); }
      P.applyMatrix4(MI); const fd = (Math.cos(u * 9.4 + f.id) + 0.5 * Math.cos(u * 17.3 + dn * 1.7 + f.id * 2)) * 0.011 * Math.min(1, dn * 2); P.z -= fd + 0.004 * dn; if (dn > 0.03 && !(lite && k % 3)) Cloth.keep(f, P, u, dn * s.len, true); a[k * 3] = P.x; a[k * 3 + 1] = P.y; a[k * 3 + 2] = P.z;
    }
    at.needsUpdate = true; normals(ge, a);
  }
  // the same as computeVertexNormals, on the bare numbers (a third of the time)
  function normals(ge, a) { const no = ge.attributes.normal, b = no.array, ix = ge.index.array; b.fill(0); for (let i = 0; i < ix.length; i += 3) { const p = ix[i] * 3, q = ix[i + 1] * 3, r = ix[i + 2] * 3, x1 = a[r] - a[q], y1 = a[r + 1] - a[q + 1], z1 = a[r + 2] - a[q + 2], x2 = a[p] - a[q], y2 = a[p + 1] - a[q + 1], z2 = a[p + 2] - a[q + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; b[p] += x; b[p + 1] += y; b[p + 2] += z; b[q] += x; b[q + 1] += y; b[q + 2] += z; b[r] += x; b[r + 1] += y; b[r + 2] += z; } for (let i = 0; i < b.length; i += 3) { const l = 1 / (Math.sqrt(b[i] * b[i] + b[i + 1] * b[i + 1] + b[i + 2] * b[i + 2]) || 1); b[i] *= l; b[i + 1] *= l; b[i + 2] *= l; } no.needsUpdate = true; }
  const wind = { x: 0, y: 0, z: 0, sx: 0, sz: 0, sp: 0, bx: 0, by: 0, bz: 0 };
  function run(f, dt) {
    const K = f.capeC; if (!on || !K || !K.w || !f.cape || !f.capeX || !f.capeX.length || f._near === false || !(dt >= 0)) { f._cflow = null; return false; }
    // what it may cost: your own and the ones close by in full; from 7 m on fewer rounds; from 20 m on (on Low: everybody but you) the old simple one
    const mine = f === G.player, low = Perf.LEVELS[Perf.level].name === 'Low', far = Math.hypot(camera.position.x - f.pos.x, camera.position.z - f.pos.z); if (!mine && (low || far > (f._cflow ? 21 : 19))) { f._cflow = null; return false; } const lite = low || (!mine && far > (f._cfl ? 6.5 : 7.5)); f._cfl = lite; if (lite && f._cflow && dt > 1e-4 && dt < 0.021) { f._cfa = (f._cfa || 0) + dt; f._cfo = !f._cfo; if (f._cfo) return true; dt = f._cfa; f._cfa = 0; } else if (dt > 1e-4) { dt += f._cfa || 0; f._cfa = 0; } // (further off it is worked out for every second picture; in between it goes with the shoulders)
    const U = f.upper; U.updateWorldMatrix(true, false); M.copy(U.matrixWorld); MI.copy(M).invert(); const sc = Math.hypot(M.elements[0], M.elements[1], M.elements[2]), len0 = -Math.min(...(K.len ? [-K.len] : f.capeY)); K.len = len0;
    let s = f._cflow; if (!s || s.K !== K || Math.abs(s.sc - sc) > 0.02) { s = f._cflow = make(f, K, len0 * O.long, sc); s.len0 = len0; Cloth.keep.ready(f); lay(s, K); s.x = f.pos.x; s.y = f.pos.y; s.z = f.pos.z; }
    if (Math.hypot(f.pos.x - s.x, f.pos.y - s.y, f.pos.z - s.z) > 1.4) lay(s, K); s.x = f.pos.x; s.y = f.pos.y; s.z = f.pos.z; Cloth.keep.ready(f);
    // crouching down and coming up, the whole cape goes along with the shoulders: heavy wool, it does not stay up in the air like a parachute (user, 2026-12-31: "cape to be set properly as well")
    { const y = M.elements[13] - f.pos.y - (f.yOff || 0), d = s.hy == null ? 0 : y - s.hy, k = Math.min(1, (f._crouch || 0) * 5) * 0.92; s.hy = y; const cc = f._crouch || 0; if (dt > 1e-4) { s.duck = Math.abs(cc - (s.cc ?? cc)) > 1e-4 ? 1 : (s.duck || 0) * Math.exp(-dt * 3.5); s.cc = cc; } if (k > 0 && Math.abs(d) < 0.3) for (let i = C; i < N; i++) if (!s.gr[i] || d > 0) s.p[i * 3 + 1] += d * k * (d > 0 && s.gr[i] ? 0.2 : 1); }
    if (dt > 1e-4) { const D = Math.min(dt, 0.05), n = Math.max(1, Math.ceil(D / (lite ? 0.0175 : 0.0125))), h = D / n, map = G.map && G.map.id, out = map && map !== 'temple', b = out ? 1.8 : 0.45, w1 = G.time * 0.31, gust = 0.75 + 0.5 * Math.sin(G.time * 0.7) * Math.sin(G.time * 0.23 + 1) + 0.25 * Math.sin(G.time * 1.9 + 2);
      wind.x = Math.cos(w1 * 0.35) * b * gust; wind.z = Math.sin(w1 * 0.35 + 0.6) * b * gust; wind.y = 0.15 * b; const m = f._cfv || (f._cfv = { x: f.pos.x, z: f.pos.z, v: 0 }), sp = Math.min(12, Math.hypot(f.pos.x - m.x, f.pos.z - m.z) / D); { const j = 1 - Math.exp(-D * 14), g = (x, o) => clamp(x / D, -11, 11) * j + (o || 0) * (1 - j); m.bx = g(f.pos.x - m.x, m.bx); m.bz = g(f.pos.z - m.z, m.bz); m.by = g(f.pos.y + (f.yOff || 0) - (m.y ?? f.pos.y), m.by); m.y = f.pos.y + (f.yOff || 0); wind.bx = m.bx; wind.by = m.by; wind.bz = m.bz; } m.x = f.pos.x; m.z = f.pos.z; m.v = lerp(m.v, sp, 1 - Math.exp(-D * 8)); wind.sp = Math.hypot(wind.x, wind.z) * 0.6 + m.v; const l = Math.hypot(M.elements[0], M.elements[2]) || 1; wind.sx = M.elements[0] / l; wind.sz = M.elements[2] / l;
      for (let i = 0; i < n; i++) step(f, s, h, wind, 1 / (n - i), lite ? 3 : O.iter); let bad = false; for (let i = 0; i < 9; i++) if (!Number.isFinite(s.p[(i * 13 % N) * 3 + 1])) bad = true; if (bad) { lay(s, K); } }
    show(f, s, lite); return true;
  }
  return { on, O, run, get size() { return [C, R]; } };
})();
{ const old = Cloth.cape; Cloth.cape = function (f, speed) { let ok = false; try { ok = CapeFlow.run(f, f._cfdt ?? 0); } catch (e) { if (!CapeFlow.err) { CapeFlow.err = e; console.warn('cape', e); } } if (!ok) old(f, speed); }; const sk = Cloth.skirts; Cloth.skirts = function (f, dt, speed) { f._cfdt = dt; sk(f, dt, speed); }; }
