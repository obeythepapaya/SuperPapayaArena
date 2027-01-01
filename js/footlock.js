'use strict';
// A foot that stands, stands (user, 2026-12-30: "the sliding feet is a buzz kill, we need them planted better as if its real"). Looks only.
// This comes last, when the whole pose is known. A foot that touches the ground is nailed to that spot of the world, rolling from the heel over the ball, whatever the body above it does: standing, running, circling, in a blow.
// When the body has gone too far for it, the foot is lifted and takes a real step to where the pose wants it; one foot at a time. It never glides over the floor and never sinks into it.
//   L (per foot): ox, oz = how far the shown foot is from the one of the pose; on = it stands; st = time since a step began, T = how long that step takes; y = lifted or lowered by
const FootLock = (() => {
  const V = V3, t = new V(), p = new V(), d = new V(), q = new THREE.Quaternion(), PT = [new V(0, 0, -0.055), new V(0, 0, 0.14)], W = [new V(), new V()];
  const F = { on: true, ease: true, near: 0.034, fast: 1.7, far: 0.15, farBlow: 0.30, lift: 0.05 };
  const fresh = () => ({ ox: 0, oz: 0, ux: 0, uz: 0, y: 0, vy: 0, on: false, px: [0, 0], pz: [0, 0], ok: false, st: 9, T: 0.2, sx: 0, sz: 0, up: 9, tight: false });
  // A leg has weight: where it would be somewhere else all at once (a step begins, a blow takes over, a roll), it goes on the way it was going and comes over within a tenth of a second
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ax = new V(), av = (q, o) => { const s = q.w < 0 ? -1 : 1, n = Math.hypot(q.x, q.y, q.z); if (n < 1e-7) return o.set(0, 0, 0); return o.set(q.x, q.y, q.z).multiplyScalar(s * 2 * Math.atan2(n, Math.abs(q.w)) / n); }, qv = (v, o) => { const l = v.length(); return l < 1e-7 ? o.identity() : o.setFromAxisAngle(ax.copy(v).divideScalar(l), l); };
  const XA = new V(1, 0, 0);
  const flow = (f, dt) => {
    const M = f._legM || (f._legM = [0, 1].map(() => ({ q: new THREE.Quaternion(), w: new V(), o: new V(), ov: new V(), k: 0, kw: 0, ko: 0, kv: 0, at: -9 }))), now = G.time, lim = 34 * dt * dt * 60 + 0.085;
    [f.legL, f.legR].forEach((leg, i) => { const m = M[i], low = leg.userData.low.rotation, live = now - m.at < 0.1 && now > m.at; m.at = now;
      if (!live) { m.q.copy(leg.quaternion); m.w.set(0, 0, 0); m.o.set(0, 0, 0); m.ov.set(0, 0, 0); m.k = low.x; m.kw = m.ko = m.kv = 0; m.tq = (m.tq || new THREE.Quaternion()).copy(leg.quaternion); m.tw = m.tw || new V(); m.tw.set(0, 0, 0); m.tk = low.x; m.tkw = 0; return; }
      // how the wanted pose moves; does it jump?
      av(qa.copy(m.tq).invert().premultiply(leg.quaternion), t); const jump = d.copy(t).addScaledVector(m.tw, -dt).length(), kd = wrapAngle(low.x - m.tk), kj = Math.abs(kd - m.tkw * dt); m.tw.copy(t).divideScalar(dt).clampLength(0, 30); m.tkw = clamp(kd / dt, -30, 30); m.tq.copy(leg.quaternion); m.tk = low.x;
      if (jump > lim) { qv(d.copy(m.w).multiplyScalar(dt), qb).multiply(m.q); av(qa.copy(leg.quaternion).invert().premultiply(qb), m.o); m.ov.copy(m.w).addScaledVector(m.tw, -1).clampLength(0, 14); if (m.o.length() > 1.6) m.o.setLength(1.6); }
      if (kj > lim) { m.ko = clamp(m.k + m.kw * dt - low.x, -1.4, 1.4); m.kv = clamp(m.kw - m.tkw, -14, 14); }
      const w = 40, e = Math.exp(-w * dt); d.copy(m.ov).addScaledVector(m.o, w).multiplyScalar(dt); m.o.add(d).multiplyScalar(e); m.ov.addScaledVector(d, -w).multiplyScalar(e); { const r = (m.kv + w * m.ko) * dt; m.ko = (m.ko + r) * e; m.kv = (m.kv - w * r) * e; }
      if (m.o.lengthSq() > 1e-7) leg.quaternion.premultiply(qv(m.o, qb)); const k0 = low.x; if (Math.abs(m.ko) > 1e-4) low.x = Math.max(0, low.x + m.ko);
      av(qa.copy(m.q).invert().premultiply(leg.quaternion), m.w).divideScalar(dt).clampLength(0, 26); m.kw = clamp(wrapAngle(low.x - m.k) / dt, -26, 26); m.q.copy(leg.quaternion); m.k = low.x; if (low.x !== k0) leg.userData.foot.rotation.x = clamp(leg.userData.foot.rotation.x - (low.x - k0) * 0.6, -1.0, 0.95);
    });
  };
  F.put = (f, dt) => { put(f, dt); if (F.on && F.ease && dt > 1e-5 && f._near !== false && !f.beast && !f.boss && f.alive) flow(f, dt); ankles(f, dt); };
  // An ankle bends about 35 degrees up and no further (user, 2026-12-31: "make sure human joints are proper. Check the numbers": crouched and in sharp turns the back foot stayed flat under a shin that leaned 57). Past that the heel
  // comes off the ground: the foot rolls up over its ball, which stays where it is, and knee and thigh follow
  const UPTO = 0.58, BZ = 0.14, bl = new V(), ha = new V();
  // the ankle to this place of the world: thigh and knee follow, the foot keeps the way it stands
  const legTo = (f, leg, at) => { const P = Human.P, T = P.thigh, C = P.shin, low = leg.userData.low, foot = leg.userData.foot, k0 = low.rotation.x; f.body.worldToLocal(at).sub(leg.position); const l = clamp(at.length(), 0.24, (T + C) * 0.985), kn = Math.PI - Math.acos(clamp((T * T + C * C - l * l) / (2 * T * C), -1, 1));
    p.set(0, -T - C * Math.cos(kn), -C * Math.sin(kn)).normalize().applyQuaternion(leg.quaternion); d.copy(at).normalize(); q.setFromUnitVectors(p, d); qa.copy(leg.quaternion).invert(); leg.quaternion.premultiply(q); qa.multiply(leg.quaternion); low.rotation.x = kn; foot.rotation.x -= kn - k0 + 2 * Math.atan2(qa.x, qa.w); };
  F.legTo = legTo;
  const ankles = (f, dt) => {
    if (f._prone > 0.02 && f._pft && !f._roll) { const p = f._prone, e = 1 - Math.exp(-dt * 20), n = f._pfn || (f._pfn = [0, 0]); [f.legL, f.legR].forEach((l, i) => { n[i] += (f._pft[i] - n[i]) * e; const r = l.userData.foot.rotation; r.x = clamp(lerp(r.x, n[i], p * p * (3 - 2 * p)), -0.58, 0.85); }); }
    const k = f._ank = clamp((f._ank ?? 1) + (!f.skel || f._roll || f._near === false || f.has('down') || f._prone > 0.05 || !f.alive || f.beast || f.boss || f.yOff > 0.1 ? -dt / 0.12 : dt / 0.12), 0, 1); if (k <= 0) return; const P = Human.P, T = P.thigh, C = P.shin;
    // crouched on a slope: each foot goes to the ground where it is, and stands along it (user, 2026-12-31: the front foot was 9 inches in the hill; everywhere else put() does this)
    const cr = (f._crouch || 0) * k; if (cr > 0.01 || f._crF) { f._crF = cr > 0.01; const gx = f.group.position.x, gz = f.group.position.z, h0 = groundH(gx, gz), sc = f.group.scale.y, a = f.seenYaw ?? f.yaw, sx = Math.sin(a) * 0.12, sz = Math.cos(a) * 0.12;
      const g = f._crG || (f._crG = [0, 0, 0, 0]), e9 = 1 - Math.exp(-dt * 22), D = [f.legL, f.legR].map((leg, i) => { const ft = leg.userData.foot; ft.updateWorldMatrix(true, false); const m = ft.matrixWorld.elements, dh = groundH(m[12], m[14]) - h0, to = Math.abs(dh) < 0.55 ? dh : 0, tl = Math.abs(dh) < 0.55 ? clamp(Math.atan2(groundH(m[12] + sx, m[14] + sz) - groundH(m[12] - sx, m[14] - sz), 0.24), -0.6, 0.6) : 0; g[i] += (to - g[i]) * e9; g[i + 2] += (tl - g[i + 2]) * e9; return m; });
      const V9 = f._mv, sp = V9 ? V9.sp : 0, mv = cr * clamp((sp - 0.25) / 0.7, 0, 1) * (f.act && f.act.dash ? 0 : 1); const lo = Math.min(g[0], g[1], 0) * 0.55 * cr; f.body.position.y += lo / sc; f.body.updateWorldMatrix(true, false); // (the hips come down a little for the lower foot)
      [f.legL, f.legR].forEach((leg, i) => { const m = D[i], ft = leg.userData.foot; t.set(m[12], m[13] + g[i] * cr, m[14]); let pw = 0;
        // on the move real steps: a foot that is down stays on its spot of the ground while the body goes over it, then it swings through low and lands in front (they slid 27 inches with every step). The stride goes with the speed: fighter.js, _crS
        if (mv > 0.001) { const l = Math.hypot(V9.x, V9.z) || 1, dx = V9.x / l, dz = V9.z / l, SD = i ? -1 : 1, fc = Math.cos(a), fs = Math.sin(a), along = dx * fs + dz * fc, W9 = 0.60, S9 = W9 * (f._crS || 1.2), ms = Math.hypot(m[4], m[5], m[6]); let u = ((f.walk - Math.PI / 2) / TAU + (i ? 0 : 0.5)) % 1; if (u < 0) u += 1; let al, up = 0;
          if (u < W9) { al = S9 * (0.5 - u / W9); const h = clamp((u / W9 - 0.70) / 0.30, 0, 1); pw = -0.55 * h * h + 0.10 * Math.max(0, 1 - u / 0.07); }
          else { const s = (u - W9) / (1 - W9), s2 = s * s, s3 = s2 * s, mm = -S9 * (1 - W9) / W9; al = S9 * (-0.5 * (2 * s3 - 3 * s2 + 1) + 0.5 * (3 * s2 - 2 * s3)) + mm * (2 * s3 - 3 * s2 + s); up = 0.10 * Math.sin(Math.PI * s); pw = lerp(-0.55, 0.10, s2 * (3 - 2 * s)); }
          const lat = 0.12 + 0.07 * (1 - Math.abs(along)), hp = Math.max(0, -pw), ab = BZ * (1 - Math.cos(hp)) + P.ankle * Math.sin(hp), x = gx + dx * al + (fc * SD * lat) + fs * (ab * ms - 0.06), z = gz + dz * al - (fs * SD * lat) + fc * (ab * ms - 0.06), dh = clamp(groundH(x, z) - h0, -0.55, 0.55), y = f.group.position.y + dh + (P.ankle * Math.cos(hp) + BZ * Math.sin(hp)) * ms + up;
          t.lerp(ha.set(x, y, z), mv); }
        legTo(f, leg, t); ft.rotation.x -= g[i + 2] * cr * (1 - mv); if (mv > 0.001) { ft.updateWorldMatrix(true, false); const e = ft.matrixWorld.elements, th = Math.asin(clamp(e[9] / (Math.hypot(e[8], e[9], e[10]) || 1), -1, 1)); ft.rotation.x += (th - pw - g[i + 2]) * mv; } }); }
    for (const leg of [f.legL, f.legR]) {
      const low = leg.userData.low, foot = leg.userData.foot; if (foot.rotation.x >= -UPTO) continue; foot.updateWorldMatrix(true, false); f.body.updateWorldMatrix(true, false);
      // everything in the plane of the leg: shin and foot as angles against the thigh; the ball of the foot in the body's space stays put
      bl.set(0, -P.ankle, BZ).applyMatrix4(foot.matrixWorld); f.body.worldToLocal(bl); const lift0 = -foot.rotation.x - UPTO; let e = 0, kn = low.rotation.x; const q0 = leg.quaternion.clone(), k0 = kn, f0 = foot.rotation.x, tilt = k0 + f0; // (how the foot stands against the thigh)
      for (let n = 0; n < 5; n++) {
        const a = clamp(e, 0, 1.1) * k; ha.set(0, P.ankle, -BZ).applyAxisAngle(XA, tilt + a).applyQuaternion(q0).add(bl); t.copy(ha).sub(leg.position); let l = clamp(t.length(), 0.24, T + C - 0.003); kn = Math.PI - Math.acos(clamp((T * T + C * C - l * l) / (2 * T * C), -1, 1));
        p.set(0, -T - C * Math.cos(kn), -C * Math.sin(kn)).normalize().applyQuaternion(q0); d.copy(t).normalize(); q.setFromUnitVectors(p, d); leg.quaternion.copy(q0).premultiply(q); const turn = 2 * Math.atan2(qa.copy(q0).invert().multiply(leg.quaternion).x, qa.w); // (how much the thigh swung forward or back)
        const now = tilt + a - kn - turn; foot.rotation.x = now; if (now >= -UPTO - 0.004 && n) break; e += Math.max(0, -UPTO - now) * 0.85; if (!n && e === 0) e = lift0;
      }
      low.rotation.x = kn;
    }
  };
  const put = (f, dt) => {
    if (!F.on || dt < 1e-5) return; const P = Human.P, S = f._plantF || (f._plantF = { w: 0, l: [fresh(), fresh()] }), a = f.act, blow = !!a && !f._easy;
    const can = f.alive && f.yOff < 0.03 && !f._roll && !f._reel && !(f._lo > 0.05) && !(f._prone > 0) && !f.has('down') && !(a && (a.jump || a.up)) && !f.boss && !f.beast && f._near !== false;
    S.k = clamp((S.k || 0) + (can ? dt / 0.12 : -dt / 0.14), 0, 1); S.w = S.k * S.k * (3 - 2 * S.k); /* (it begins and ends softly) */ if (S.w < 0.001) { S.l[0].ok = S.l[1].ok = false; return; }
    const pv = f._pv && f._pv.k > 0.02, legs = [f.legL, f.legR], run = f._mvk || 0, body = Math.hypot(f.velEst.x, f.velEst.z), rest = run < 0.05 && body < 0.4 && !blow ? clamp((f._rdy || 0) * 1.6 - 0.5, 0, 1) : 0, near = F.near + 0.12 * rest, stride = run >= 0.5 && !blow && body > 1.6, far = blow ? F.farBlow : F.far;
    // running evenly the stride sets its feet down right by itself (they slide 1 to 2 inches); pinned as well they were pulled to and fro, and feet and knees jumped twice in every stride (user, 2026-12-31: "some stutter / jitter"). Starting, stopping, turning, in a blow: pinned as before
    { const V9 = f._mv || {}, even = stride && run > 0.9 && !pv && can && !a && Math.hypot(V9.ax || 0, V9.az || 0) < 9 && Math.abs(V9.turn || 0) < 2.2; S.sd = clamp((S.sd || 0) + (even ? dt / 0.28 : -dt / 0.12), 0, 1); S.w *= 1 - S.sd * S.sd * (3 - 2 * S.sd); if (S.w < 0.001) { S.l[0].ok = S.l[1].ok = false; return; } }
    for (let i = 0; i < 2; i++) {
      const L = S.l[i], leg = legs[i], low = leg.userData.low, foot = leg.userData.foot; foot.updateWorldMatrix(true, false); const e = foot.matrixWorld.elements, sc = Math.hypot(e[4], e[5], e[6]);
      PT[0].y = PT[1].y = -P.ankle; for (let j = 0; j < 2; j++) W[j].copy(PT[j]).applyMatrix4(foot.matrixWorld); const base = f.group.position.y - groundH(f.group.position.x, f.group.position.z), y0 = W[0].y - groundH(W[0].x, W[0].z) - base, y1 = W[1].y - groundH(W[1].x, W[1].z) - base, j = y0 < y1 ? 0 : 1, y = Math.min(y0, y1);
      const mx = L.ok ? W[j].x - L.px[j] : 0, mz = L.ok ? W[j].z - L.pz[j] : 0, v = Math.hypot(mx, mz) / dt; for (let n = 0; n < 2; n++) { L.px[n] = W[n].x; L.pz[n] = W[n].z; }
      if (!L.ok || (v > 32 && can)) { /* (into a roll the foot flies off: what is left of the correction fades, it is not dropped) */ L.ok = true; L.ox = L.oz = L.ux = L.uz = 0; L.on = false; L.st = 9; continue; }
      const hinge = pv && (i === 1) === (f._pv.s > 0), reachTo = hinge ? 0.26 : stride ? 0.27 : far; /* (turning right round: the outer foot carries the weight and stays, the other one steps around it) */
      L.st += dt; if (L.on) L.up = 0; else L.up += dt; const other = S.l[1 - i], air = L.st < L.T;
      // in a stride the pose lifts and lands the foot by itself; everywhere else a low foot simply stands
      // landing out of a stride: over the last three inches the foot already slows down against the ground, it does not stop dead from one picture to the next (the knee took the jolt, with every step)
      const sh = lerp(0.085, 0.030, stride && Moves.run || 0), soft = stride && can && !L.on && !air && y < sh * sc && L.fall && v >= F.fast ? clamp((sh * sc - y) / (sh * 0.76 * sc), 0, 1) : 0; /* (a running foot already comes back with the ground by itself: caught 3 inches up, it was set down 8 inches too far back) */ L.fall = L.py != null && y < L.py - 1e-4; L.py = y; if (soft) { const c = soft * soft * (3 - 2 * soft) * 0.92; L.ox -= mx * c; L.oz -= mz * c; L.ux = L.uz = 0; }
      const touch = !air && can && y < near * sc && (L.on || v < (hinge ? 9 : stride || pv ? F.fast : 9));
      const step = (T) => { L.on = false; L.st = 0; L.T = T; L.sx = L.ox; L.sz = L.oz; };
      if (air && can) { L.sx -= mx; L.sz -= mz; /* (from its spot in the world to where the pose is by now) */ const u = clamp((L.st / L.T - 0.10) / 0.76, 0, 1), s = 1 - u * u * (3 - 2 * u); /* (first up, then over, then down) */ L.ox = L.sx * s; L.oz = L.sz * s; const o = Math.hypot(L.ox, L.oz); const cap = (blow ? 0.42 : 0.24) + 0.36 * (1 - clamp(L.st / 0.07, 0, 1)); if (o > cap) { const c = cap / o; L.ox *= c; L.oz *= c; L.sx *= c; L.sz *= c; } /* (in the air the foot comes along with the body, it does not hang behind) */ L.on = false; L.ux = L.uz = 0; }
      else if (touch) { L.ux = L.uz = 0; L.ox -= mx; L.oz -= mz; L.on = true; const o = Math.hypot(L.ox, L.oz);
        if (o > reachTo || L.tight) { if (stride || L.tight || other.st >= other.T || o > reachTo * 1.7) step(stride ? 0.13 : clamp(0.24 - body * 0.02 - o * 0.1, 0.13, 0.24)); } }
      else if (soft) L.on = false; else { L.on = false; const w = 17, ex = Math.exp(-w * dt), rx = (L.ux + w * L.ox) * dt, rz = (L.uz + w * L.oz) * dt; L.ox = (L.ox + rx) * ex; L.oz = (L.oz + rz) * ex; L.ux = (L.ux - w * rx) * ex; L.uz = (L.uz - w * rz) * ex; } // (it lets go softly: the difference fades while the foot is in the air, without a jump)
      // up and down: never into the floor, a standing foot not above it, and a foot that changes its place goes through the air
      let to = y < 0 ? -y : L.on ? -y : 0; if (L.st < L.T) to = Math.max(0, -y) + Math.max(0, F.lift * sc * (0.8 + Math.min(1, Math.hypot(L.sx, L.sz) * 2.2)) * Math.pow(Math.sin(Math.PI * clamp(L.st / L.T, 0, 1)), 0.6) - Math.max(0, y) * (blow && !a.dash && !a.stuck ? 1 : 0.6));
      else if (blow && can && !a.dash && !a.stuck && body < 1.3 && y > near * sc) to = -y; /* (a shot from where you stand: the back foot pushes off its ball, it does not hang in the air. It was 12 to 17 inches up for a third of a second, seen on the bare legs. user, 2026-12-31) */
      else if (pv && y < 0.06 && v > 2.2) to += Math.min(0.085, (v - 2.2) * 0.03) * sc;
      else if (!L.on && stride && L.up < 0.12 && y < 0.05) to += 0.028 * sc; // (pushing off, the toes come up at once instead of dragging)
      else if (!L.on && y < 0.03 && v > 1.2) to += Math.min(F.lift * sc, (v - 1.2) * 0.02) * (stride ? 0.5 : 1);
      { const w = L.st < L.T ? 85 : rest > 0 && L.on ? 22 : 38, x = L.y - to, r = (L.vy + w * x) * dt, ex = Math.exp(-w * dt); L.y = to + (x + r) * ex; L.vy = (L.vy - w * r) * ex; const lo = L.on || L.st < L.T ? -0.004 : -0.004 + (clamp((v - 1.2) * 0.012, 0, 0.036) * sc) * clamp(L.up / 0.07, 0, 1) * (can ? 1 : 0); if (y + L.y < lo) { L.y = lo - y; L.vy = Math.max(L.vy, 0); } } // (a foot on its way keeps an inch of air under it, even where the pose dips into the floor)
      const k = S.w; let dx = L.ox * k, dz = L.oz * k; const dy = L.y * k; L.tight = false; if (dx * dx + dy * dy + dz * dz < 1e-7) continue;
      // thigh and knee follow to the new place of the ankle, the foot keeps the way it stands. Out of reach, the foot comes nearer over the ground: a leg is never pulled out straight, and never kicked up
      const T = P.thigh, C = P.shin, full = T + C - 0.003, mxl = full * (1 - 0.038 * (L.on || blow ? 0 : clamp(L.st / 0.07, 0, 1))); const reach = (c) => { t.set(e[12] + dx * c, e[13] + dy, e[14] + dz * c); f.body.worldToLocal(t).sub(leg.position); return t.length(); }; let l = reach(1);
      if (L.on) { if (l > full * (blow ? 1.012 : 0.968) && Math.hypot(L.ox, L.oz) > 0.04) L.tight = true; } else if (l > mxl && reach(0) < mxl) { let lo = 0, hi = 1; for (let n = 0; n < 9; n++) { const c = (lo + hi) / 2; if (reach(c) > mxl) hi = c; else lo = c; } l = reach(lo); }
      else if (l > mxl) { const l0 = reach(0); l = l0 < l ? l0 : reach(1); }
      if (l < 0.2) continue; { const p0 = full * 0.93, p1 = full * (blow ? 0.996 : 0.985); if (l > p0) l = p0 + (p1 - p0) * (1 - Math.exp(-(l - p0) / (p1 - p0))); } /* (the last bit up to a straight leg gets slower and slower: near straight, half an inch of the foot is a hand's breadth of the knee, and it twitched) */ // (tight: the leg is stretched out, it has to step now)
      { const sd = i ? -1 : 1, mn = -0.44 * Math.abs(t.y); if (t.x * sd < mn) { t.x = mn * sd; l = Math.min(l, t.length()); } } // (one leg crosses in front of the other by some 25 degrees, not more: in sharp turns it was 46)
      const k0 = low.rotation.x, r0 = leg.rotation.x, kn = Math.PI - Math.acos(clamp((T * T + C * C - l * l) / (2 * T * C), -1, 1)); low.rotation.x = kn; p.set(0, -T - C * Math.cos(kn), -C * Math.sin(kn)).normalize().applyQuaternion(leg.quaternion); d.copy(t).normalize(); q.setFromUnitVectors(p, d); leg.quaternion.premultiply(q);
      foot.rotation.x = clamp(foot.rotation.x - (kn - k0) - wrapAngle(leg.rotation.x - r0), -1.0, 0.95);
    }
  };
  return F;
})();
