'use strict';
// ================= hanging cloth: skirts, plate skirts, front panels, capes, and what hangs on the belt =================
// Everything here starts ON the body (measured from the belt, which is cut out of the skin itself), swings with the legs, and is then pushed out of
// whatever would stick through it: legs, arms, and for the cape also the skirt under it. Only looks; no rules of the game depend on it.
const Cloth = (() => {
  const Y0 = 1.076, HIP = 0.066, V = () => new THREE.Vector3(), A = V(), B = V(), M = V(), Q = new THREE.Quaternion();
  // the outline of the worn belt, seen from above: how far it reaches at every angle (0 = front), and its front
  const N = 48, span = (geo) => {
    if (geo.userData.span) return geo.userData.span; const a = geo.attributes.position.array, R = new Array(N).fill(0); let z1 = -9;
    for (let i = 0; i < a.length; i += 3) { const x = a[i], z = a[i + 2]; z1 = Math.max(z1, z); const k = Math.round((Math.atan2(x, z) + TAU) / TAU * N) % N; R[k] = Math.max(R[k], Math.hypot(x, z)); }
    for (let i = 0; i < N; i++) if (!R[i]) { let l = 1, r = 1; while (!R[(i - l + N) % N]) l++; while (!R[(i + r) % N]) r++; R[i] = lerp(R[(i - l + N) % N], R[(i + r) % N], l / (l + r)); }
    const S = R.map((v, i) => (R[(i + N - 1) % N] + 2 * v + R[(i + 1) % N]) / 4); return (geo.userData.span = { R: S, z1 });
  };
  const atAngle = (sp, t) => { const u = ((t / TAU) % 1 + 1) % 1 * N, i = Math.floor(u); return lerp(sp.R[i % N], sp.R[(i + 1) % N], u - i); };
  // a ring of cloth from the belt down. prof: [y, how much wider than the belt, how round (0 = like the waist, 1 = an even ring), half width and half depth of that ring]
  function ring(sp, prof, seg, gap) {
    const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(0.2, p[0])), seg, gap, TAU - gap * 2), a = g.attributes.position, n = prof.length;
    for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) { const [y, w, k, rx, rz] = prof[j], t = gap + i / seg * (TAU - gap * 2), s = Math.sin(t), c = Math.cos(t), b = atAngle(sp, t) - 0.008 + w, e = k ? 1 / Math.hypot(s / rx, c / rz) : 0, R = Math.max(b, lerp(b, e, k)); a.setXYZ(i * n + j, s * R, y, c * R); }
    g.computeVertexNormals(); return g;
  }
  function add(f, mesh, o) { mesh.castShadow = true; mesh.frustumCulled = false; f.body.add(mesh); const c = { mesh, rest: Float32Array.from(mesh.geometry.attributes.position.array), wave: 1, out: 0.012, ...o }; (f.cloths || (f.cloths = [])).push(c); return c; }

  // ---------- the limbs as round bars, thicker at the top ----------
  const bar = () => ({ a: V(), d: V(), L: 1, r0: 0, r1: 0 });
  const LR3 = [0.14, 0.108, 0.092]; // (hip, knee, ankle)
  const LEGS = [bar(), bar(), bar(), bar(), bar(), bar()], ARMS = [bar(), bar(), bar(), bar()];
  function limb(top, low, l0, l1, b0, b1, r, start) { // both parts of an arm or a leg, seen from what it hangs on
    b0.a.set(0, -start, 0).applyQuaternion(top.quaternion).add(top.position); A.set(0, -l0, 0).applyQuaternion(top.quaternion).add(top.position); b0.d.copy(A).sub(b0.a); b0.L = b0.d.lengthSq(); b0.r0 = r[0]; b0.r1 = r[1];
    b1.a.copy(A); b1.d.set(0, -l1, 0).applyQuaternion(Q.copy(top.quaternion).multiply(low.quaternion)); b1.L = b1.d.lengthSq(); b1.r0 = r[1]; b1.r1 = r[2];
  }
  function groin(l, b, r) { b.a.set(0, -0.02, 0.035).applyQuaternion(l.quaternion).add(l.position); b.d.set(0, -0.23, -0.005).applyQuaternion(l.quaternion); b.L = b.d.lengthSq(); b.r0 = r[0] + 0.008; b.r1 = r[0] - 0.018; } // (the top of a thigh is deeper than it is wide)
  // p out of the bars along m (the side the cloth faces), at most [most]
  function out(p, m, bars, more, most) { // (plain numbers: this runs some thousand times a frame)
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i], a = b.a, d = b.d; let x = p.x - a.x, y = p.y - a.y, z = p.z - a.z, t = (x * d.x + y * d.y + z * d.z) / b.L; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const r = b.r0 + (b.r1 - b.r0) * t + more; x -= d.x * t; y -= d.y * t; z -= d.z * t; const w2 = x * x + y * y + z * z; if (w2 >= r * r) continue;
      let u = m.x, v = m.y, w = m.z; if (t > 0 && t < 1) { const q = (u * d.x + v * d.y + w * d.z) / b.L; u -= d.x * q; v -= d.y * q; w -= d.z * q; }
      const mm = u * u + v * v + w * w; if (mm < 0.08) continue; const wm = x * u + y * v + z * w, k = Math.min((-wm + Math.sqrt(Math.max(0, wm * wm - mm * (w2 - r * r)))) / mm, most); p.x += m.x * k; p.y += m.y * k; p.z += m.z * k;
    }
  }

  // ---------- skirts: the front lies along the leg that is forward, the back along the one behind; curled up it wraps around both ----------
  const P = V(); let most = 0.2;
  function place(k, x, y, z, ph, wv, o) { // -> P and the way the cloth faces there (M)
    const R = Math.sqrt(x * x + z * z) || 1, c = z / R, w = 0.5 + 0.5 * clamp(c * 1.6, -1, 1), d = Y0 - y, an = Math.atan2(x, z);
    const a = lerp(k[2], k[0], w), b = lerp(k[3], k[1], w), hip = Math.min(d, HIP), th = clamp(d - HIP, 0, 0.47), sh = Math.max(0, d - HIP - 0.47), q = sh > 0 ? b : a * Math.min(1, th / 0.12);
    const wave = Math.sin(an * 4 + ph) * 0.014 * d * wv, sq = 1 - 0.55 * k[4] * Math.min(1, d * 1.5), off = z * sq + wave, cq = Math.cos(q), sn = Math.sin(q);
    P.set(x * (1 - (1 - sq) * 0.7) + wave * 0.6, Y0 - hip - Math.cos(a) * th - Math.cos(b) * sh + sn * off, Math.sin(a) * th + Math.sin(b) * sh + cq * off);
    M.set(x / R, sn * c, cq * c).normalize(); if (d > 0.02) out(P, M, LEGS, o, most);
  }
  // how far out the skirt is at this angle and height (0 = no cloth there)
  function reach(f, x, y, z) {
    const s = f.skirtC; if (!s) return 0; const a = s.mesh.geometry.attributes.position.array, n = s.rows, m = s.cols; let t = Math.atan2(x, z); if (t < 0) t += TAU; const u = clamp((t - s.gap) / (TAU - s.gap * 2) * m, 0, m - 1e-4), i = Math.floor(u); let best = 0;
    for (let c = i; c <= i + 1; c++) for (let j = 0; j < n - 1; j++) { const p = (c * n + j) * 3, q = p + 3, y0 = a[p + 1], y1 = a[q + 1]; if ((y0 - y) * (y1 - y) > 0 || y0 === y1) continue; const g = (y - y0) / (y1 - y0), u1 = a[p] + (a[q] - a[p]) * g, v1 = a[p + 2] + (a[q + 2] - a[p + 2]) * g, l = Math.sqrt(u1 * u1 + v1 * v1); if (l > best) best = l; }
    return best;
  }
  function skirts(f, dt, speed) {
    const LL = f.legL, LR = f.legR; limb(LL, LL.userData.low, 0.48, 0.42, LEGS[0], LEGS[1], f.legR3 || LR3, 0.07); limb(LR, LR.userData.low, 0.48, 0.42, LEGS[2], LEGS[3], f.legR3 || LR3, 0.07); groin(LL, LEGS[4], f.legR3 || LR3); groin(LR, LEGS[5], f.legR3 || LR3);
    const t1 = -LL.rotation.x, t2 = -LR.rotation.x, s1 = t1 - LL.userData.low.rotation.x, s2 = t2 - LR.userData.low.rotation.x, lf = t1 >= t2;
    const k = f._sk || (f._sk = [0, 0, 0, 0, 0]), e = 1 - Math.exp(-dt * 24), tuck = clamp((Math.min(t1, t2) - 0.35) / 0.8, 0, 1), kn = 0.4 + 0.6 * tuck;
    const f1 = Math.max(0, lf ? t1 : t2), b0 = lf ? t2 : t1, b1 = b0 < 0 ? b0 : b0 * tuck, want = [f1, lerp(f1, Math.max(-0.2, lf ? s1 : s2), kn), b1, lerp(b1, Math.min(b1, lf ? s2 : s1), kn), f.has('down') || !f.alive ? 0.9 : tuck]; // (lying down it sinks onto the legs instead of standing open like a hoop)
    for (let i = 0; i < 5; i++) k[i] = lerp(k[i], want[i], e); const ph = G.time * (4 + speed) + f.id, odd = f.id % 2 === Math.floor(G.time * 60) % 2;
    most = f._roll ? 0.04 : f.has('down') || !f.alive ? 0.32 : 0.2; for (const c of f.cloths || []) { const r = c.rest, p = c.mesh.geometry.attributes.position, a = p.array; for (let i = 0; i < a.length; i += 3) { place(k, r[i], r[i + 1], r[i + 2], ph, c.wave, c.out); a[i] = P.x; a[i + 1] = P.y; a[i + 2] = P.z; } p.needsUpdate = true; if (odd) c.mesh.geometry.computeVertexNormals(); }
    // bottles, the spell book: they lie against the cloth
    for (const h of f.hung || []) { let R = h.r; if (f.skirtC) R = reach(f, h.sx, h.y + 0.03, h.cz) + h.fat; R = lerp(h.R || R, R, 1 - Math.exp(-dt * 20)); h.R = R; h.o.position.set(h.sx * R, h.y, h.cz * R); }
  }

  // ---------- the cape: fastened around the neck and over the shoulders, down the back, over the skirt ----------
  const BACK = [[0.9, 0.2, -0.15], [1.0, 0.2, -0.145], [1.1, 0.2, -0.115], [1.23, 0.185, -0.1], [1.35, 0.19, -0.122], [1.47, 0.21, -0.142], [1.57, 0.2, -0.145], [1.66, 0.14, -0.122], [1.75, 0.1, -0.095]]; // height, half width, back
  const backAt = (x, y) => { let i = 0; while (i < BACK.length - 2 && BACK[i + 1][0] < y) i++; const a = BACK[i], b = BACK[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), u = clamp(Math.abs(x) / lerp(a[1], b[1], t), 0, 0.98); return lerp(a[2], b[2], t) * Math.sqrt(1 - Math.pow(u, 3.4)); }; // (shoulder blades are flatter than an ellipse)
  const Z1 = new THREE.Vector3(0, 0, -1);
  // How it moves: three lengths of cloth hanging on each other, each heavier to turn and later than the one above, so a swing runs down it like a wave. Pushed by the wind of your own running, the hips,
  // every landing foot, a turn, a jump, and a roll throws it round after you. A = away from the back, S = to the side
  const KS = [85, 46, 27], TOPA = [0.8, 1.15, 1.5];
  function sway(f, dt, c, m) {
    const r = f._roll, ph = G.time * (3 + m.speed * 1.1) + f.id * 2, gust = 1 + 0.5 * Math.sin(G.time * 0.9 + f.id) + 0.3 * Math.sin(G.time * 2.3 + f.id * 3);
    // the wind comes from where you run to, not from where the shoulders point: seen from the turned shoulders it blows partly from the side
    const wa = clamp(m.along * 0.066, -0.05, 0.6) + clamp(m.acA * 0.012, -0.1, 0.25) + (m.dash ? 0.3 : 0), ws = -m.across * 0.04, tc = Math.cos(m.twist), ts = Math.sin(m.twist);
    let want = 0.1 + Math.max(-0.05, wa * tc + ws * ts) + clamp(-m.fall * 0.07, -0.1, 0.6), side = (wa * ts * 1.5 + ws * tc) + clamp(m.turn * 0.07, -0.6, 0.6) + m.step * 0.08;
    if (r) { const u = clamp(r.ang / TAU, 0, 1), k = clamp((u - 0.25) / 0.6, 0, 1), fw = r.ax > 0 ? r.ax : 0.25; want = (0.3 + 1.0 * k * k * (3 - 2 * k)) * fw + 0.1; side = r.az * 0.85; } // (it flies out behind you and comes down after you are up again)
    const n = Math.max(1, Math.ceil(dt / 0.017)), h = Math.min(dt, 0.1) / n; if (m.kick) for (let i = 0; i < 3; i++) { c.Av[i] += m.kick * (0.45 + 0.35 * i) * rand(0.6, 1.4); }
    for (let q = 0; q < n; q++) for (let i = 0; i < 3; i++) {
      const K = KS[i], C = 0.62 * Math.sqrt(K), g = Math.sin(ph - i * 1.25) * (0.012 + 0.016 * m.speed) * (0.5 + 0.3 * i) * gust, g2 = Math.sin(ph * 0.63 - i * 1.1 + 2) * (0.01 + 0.01 * m.speed) * gust;
      c.Av[i] += (K * ((i ? lerp(c.A[i - 1], want * (1 + 0.12 * i), 0.5) : want) + g - c.A[i]) - C * c.Av[i]) * h; c.A[i] += c.Av[i] * h; if (c.A[i] < -0.04) { c.A[i] = -0.04; c.Av[i] = Math.max(0, c.Av[i]); } else if (c.A[i] > TOPA[i]) { c.A[i] = TOPA[i]; c.Av[i] = Math.min(0, c.Av[i]); }
      c.Sv[i] += (K * ((i ? lerp(c.S[i - 1], side, 0.5) : side) + g2 - c.S[i]) - C * c.Sv[i]) * h; c.S[i] = clamp(c.S[i] + c.Sv[i] * h, -0.9, 0.9);
    }
    c.a = (c.A[0] + c.A[1] + c.A[2]) / 3; c.s = (c.S[0] + c.S[1] + c.S[2]) / 3;
  }
  const N1 = 12, ZZ = new Float32Array(N1 + 2), YY = new Float32Array(N1 + 2), XX = new Float32Array(N1 + 2), bend = (u, a, b, c, d) => (u < 0.33 ? lerp(a, b, u / 0.33) : u < 0.66 ? lerp(b, c, (u - 0.33) / 0.33) : lerp(c, d, (u - 0.66) / 0.34)), IB = new THREE.Quaternion();
  function cape(f, speed) {
    if (!f.cape) return; f._tw = f.upper.rotation.y + (f._roll ? 0 : f.body.rotation.y); const c = f._cape, K = f.capeC, p = f.cape.geometry.attributes.position; if (!c || !K) return;
    for (const [a, i] of [[f.armL, 0], [f.armR, 2]]) limb(a, a.userData.low, f.armLen[0], f.armLen[1], ARMS[i], ARMS[i + 1], [0.10, 0.076, 0.062], 0.05);
    const ph = G.time * (3 + speed * 1.1) + f.id * 2, am = 0.012 + speed * 0.006, U = f.upper.quaternion, up = f.upper.position; Q.copy(U).invert(); const qi = cape.q || (cape.q = new THREE.Quaternion()); qi.copy(Q);
    // the line it hangs in, from the shoulders down
    const len = K.len || (K.len = -Math.min(...f.capeY)), ds = len / N1, bq = f.body.quaternion, bp = f.body.position, low = !!f._roll || !!f._fall || f._flat > 0; if (low) IB.copy(bq).invert();
    for (let j = 1; j <= N1 + 1; j++) { const u = Math.min(1, (j - 0.5) / N1), t = bend(u, 0.3 * c.A[0], 0.75 * c.A[0], 1.05 * c.A[1], 1.35 * c.A[2]), s = bend(u, 0.1 * c.S[0], 0.4 * c.S[0], 0.75 * c.S[1], 1.15 * c.S[2]); ZZ[j] = ZZ[j - 1] + Math.sin(t) * ds; XX[j] = XX[j - 1] + Math.sin(s) * ds; YY[j] = YY[j - 1] + Math.cos(t) * Math.cos(s) * ds; }
    for (let i = 0; i < p.count; i++) {
      const u = f.capeX[i] / K.w * 2, d = Math.max(0, -f.capeY[i]), jf = Math.min(N1, d / ds), j0 = Math.floor(jf), jt = jf - j0, Zd = ZZ[j0] + (ZZ[j0 + 1] - ZZ[j0]) * jt, Yd = YY[j0] + (YY[j0 + 1] - YY[j0]) * jt, Xd = XX[j0] + (XX[j0 + 1] - XX[j0]) * jt, g = Math.min(1, d / 0.22), s = g * g * (3 - 2 * g), t = u * K.wrap;
      const x0 = K.x * Math.sin(t) / Math.sin(K.wrap), y0 = K.y - K.drop * u * u, z0 = lerp(-K.z, -K.side, Math.pow(Math.abs(u), 1.6)); // the fastened edge
      const x = lerp(x0, f.capeX[i] * (1 + d * 0.35), s) + Xd, y = y0 - Yd + (1 - s) * d * 0.06;
      P.set(x, y, lerp(z0, -K.z - 0.02 + f.capeX[i] * f.capeX[i] * 0.5, s) - Zd - Math.sin(ph - d * 5 + x * 4) * am * d * 2 + (Math.cos(u * 9.4 + f.id) + 0.45 * Math.cos(u * 17.3 + d * 1.5 + f.id * 2)) * 0.017 * Math.min(1, d * 1.5) * (0.7 + 0.5 * d)); // (deep folds from the shoulders down: heavy wool, no sheet of card)
      if (d > 0.02) {
        const W = f._press; if (W) { const ex = P.x - W.x, ey = P.y - W.y, al = Math.abs(ex * W.dx + ey * W.dy), ac = Math.abs(ex * W.dy - ey * W.dx), lim = W.z + (W.k || 0) * clamp(ex * W.dx + ey * W.dy, -W.half, W.half) - Math.max(0, ac - W.w) * 1.1 - Math.max(0, al - W.half) * 1.6; if (P.z < lim) P.z = lim; } // (the weapon on the back holds the cloth down; stow.js)
        if (y > 0.9) P.z = Math.min(P.z, backAt(x, y) - K.off); out(P, Z1, ARMS, 0.012, 0.14);
        if (y < 1.16) { // over the skirt and the legs: those live below the turned upper body
          P.y -= WAIST; P.applyQuaternion(U).add(up); const R = reach(f, P.x, P.y, P.z) || (f._capeW && P.y < 1.10 ? lerp(0.150, Math.max(f._capeW, f._coat ? Math.min(0.42, (f._tailBack || 0) + 0.035) : 0), Math.min(1, (1.10 - P.y) / 0.24)) : 0); /* (_capeW: how far the plates of a skirt stand out behind, regalia.js) */ if (R && P.z < 0) { const need = Math.sqrt(Math.max(0, (R + 0.022) * (R + 0.022) - P.x * P.x)); if (-P.z < need) P.z = -need; } out(P, Z1, LEGS, 0.03, 0.3); P.sub(up).applyQuaternion(qi); P.y += WAIST;
        }
        if (low) { P.y -= WAIST; P.applyQuaternion(U).add(up).applyQuaternion(bq).add(bp); if (P.y < 0.03) P.y = 0.03; P.sub(bp).applyQuaternion(IB).sub(up).applyQuaternion(qi); P.y += WAIST; } // (rolling over it: it lies on the ground, not in it)
      }
      p.setXYZ(i, P.x, P.y, P.z);
    }
    p.needsUpdate = true; if (f.id % 2 === Math.floor(G.time * 60) % 2) f.cape.geometry.computeVertexNormals();
  }
  // The same measures for the flowing cape (capeflow.js): p, seen from the upper body, out of everything it must not go through. fine = the seen cloth itself (only the last bit)
  const KQ = new THREE.Quaternion(), HB = [bar()]; function keep(f, p, u, d, fine) {
    const K = f.capeC, x = p.x, y = p.y; if (y > 0.9 && Math.abs(x) < 0.30) { const b = backAt(x, y) - K.off; if (p.z > b) p.z = b; } const W = f._press; if (W) { const ex = p.x - W.x, ey = p.y - W.y, al = Math.abs(ex * W.dx + ey * W.dy), ac = Math.abs(ex * W.dy - ey * W.dx), lim = W.z + (W.k || 0) * clamp(ex * W.dx + ey * W.dy, -W.half, W.half) - Math.max(0, ac - W.w) * 3.4 - Math.max(0, al - W.half) * 5; if (p.z < lim) p.z = lim; }
    if (y > 0.75) out(p, Z1, ARMS, fine ? 0.010 : 0.016, 0.16);
    if (y < 1.20) { const U = f.upper.quaternion, up = f.upper.position; p.y -= WAIST; p.applyQuaternion(U).add(up); const lo = p.y < 1.16, R = reach(f, p.x, p.y, p.z) || (f._capeW && lo ? lerp(0.172, Math.max(f._capeW + 0.05, f._coat ? Math.min(0.42, (f._tailBack || 0) + 0.035) : 0), clamp((1.13 - p.y) / 0.20, 0, 1)) : 0); if (R && Math.abs(p.x) < R + 0.02) { const need = Math.sqrt(Math.max(0, (R + 0.022) * (R + 0.022) - p.x * p.x)); if (-p.z < need && p.z < 0.12) p.z = -need; } const h = f._hipBar; if (h) { const b = HB[0]; b.a.copy(h.a); b.d.copy(h.b).sub(h.a); b.L = b.d.lengthSq(); b.r0 = b.r1 = h.r; out(p, Z1, HB, 0.008, 0.34); } out(p, Z1, LEGS, fine ? 0.026 : 0.034, 0.3); p.sub(up).applyQuaternion(KQ); p.y += WAIST; }
    return p;
  }
  keep.ready = (f) => { KQ.copy(f.upper.quaternion).invert(); for (const [a, i] of [[f.armL, 0], [f.armR, 2]]) limb(a, a.userData.low, f.armLen[0], f.armLen[1], ARMS[i], ARMS[i + 1], [0.10, 0.076, 0.062], 0.05); };
  return { Y0, span, ring, add, skirts, cape, sway, reach, keep };
})();
{ const old = Fighter.prototype.moveSkirt; Fighter.prototype.moveSkirt = function (dt, speed) { if (!this.capeC) return old.call(this, dt, speed); if (this._near === false && (this._ct = (this._ct || 0) + dt, (this._cn = (this._cn || this.id) + 1) % 3)) return; if (this._near === false) { dt = this._ct; this._ct = 0; } /* (far away: every third picture) */ Cloth.skirts(this, dt, speed); Cloth.cape(this, speed); }; }
