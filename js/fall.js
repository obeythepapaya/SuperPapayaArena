'use strict';
// ================= how a fighter falls (2026-12-24) =================
// Before, a fallen fighter tipped over stiff like a plank with the weapon still in the hand. Now the knees give way, the body folds and goes down
// backwards or onto the face (away from who hit), comes to rest limp on the ground, and the weapon drops out of the hand and lies down beside it.
const Fall = (() => {
  // the way down in three pictures; t = when it is reached, B hips, U chest, H head, thighs and arms: [x, turn about their own length, outwards], K knees, E elbows, z = where the hips are. Left side first; mirrored for half of all falls
  const BACK = [
    { t: 0.3, B: [-0.16, 0, 0], U: [0.42, 0.14, 0.05], H: [0.45, 0.1, 0], L: [[-1.25, 0, 0.1], [-0.8, 0, -0.1]], K: [1.9, 1.6], A: [[0.1, 0, 0.25], [0.05, 0, -0.2]], E: [-0.35, -0.25], z: -0.14 },
    { t: 0.68, B: [-1.28, 0, 0.1], U: [0.2, 0.08, 0], H: [0.4, 0.1, 0], L: [[-0.95, 0.3, 0.2], [-0.4, 0, -0.12]], K: [1.25, 0.7], A: [[-0.55, 0.3, 0.8], [-0.4, -0.2, -0.55]], E: [-0.6, -0.5], z: -0.42 },
    { t: 0.92, B: [-1.5, 0, 0.06], U: [0, 0.05, 0.04], H: [-0.06, 0.55, 0], L: [[-0.1, 1.25, 0.42], [0.0, -0.35, -0.17]], K: [0.85, 0.08], A: [[0.13, 0.9, 1.2], [0.12, -0.4, -0.7]], E: [-0.85, -0.35], z: -0.5 }];
  const FRONT = [
    { t: 0.33, B: [0.12, 0, 0], U: [0.5, -0.12, 0.05], H: [0.5, 0, 0], L: [[-0.12, 0, 0.12], [0.04, 0, -0.12]], K: [1.7, 1.55], A: [[0.0, 0, 0.16], [0.05, 0, -0.14]], E: [-0.25, -0.2], z: 0.2 },
    { t: 0.7, B: [1.26, 0, -0.08], U: [0.02, -0.08, 0], H: [0.05, 0.3, 0], L: [[0.05, 0.3, 0.2], [0.0, 0, -0.12]], K: [0.6, 0.4], A: [[-0.75, 0.4, 0.8], [-0.5, -0.2, -0.4]], E: [-0.7, -0.45], z: 0.42 },
    { t: 0.92, B: [1.52, 0, -0.05], U: [-0.02, 0, -0.03], H: [-0.12, 0.95, 0], L: [[-0.03, 1.4, 0.5], [0.0, -0.3, -0.12]], K: [0.8, 0.06], A: [[-0.1, 1.45, 1.85], [-0.08, -0.6, -0.35]], E: [-1.15, -0.25], z: 0.46 }];
  const e = new THREE.Euler(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v = new V3(), w3 = new V3(), a3 = new V3(), t3 = new V3(), M = new THREE.Matrix4(), X = new V3(1, 0, 0), UP = new V3(0, 1, 0);
  const jointsOf = (f) => [f.body, f.upper, f.head, f.legL, f.legR, f.legL.userData.low, f.legR.userData.low, f.armL, f.armR, f.armL.userData.low, f.armR.userData.low, f.armL.userData.hand, f.armR.userData.hand];
  function keyed(K, m) { // -> quaternions in the order of the joints; m = mirrored
    const s = m ? -1 : 1, i = m ? 1 : 0, j = 1 - i, Q3 = (r, o) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1] * s, r[2] * s, o || 'XYZ')), bend = (x) => new THREE.Quaternion().setFromAxisAngle(X, x);
    return [Q3(K.B), Q3(K.U), Q3(K.H), Q3(K.L[i], 'XZY'), Q3(K.L[j], 'XZY'), bend(K.K[i]), bend(K.K[j]), Q3(K.A[i], 'XZY'), Q3(K.A[j], 'XZY'), bend(K.E[i]), bend(K.E[j]), bend(-0.15), bend(-0.15)];
  }
  const sets = {}; for (const [n, K] of [['back', BACK], ['front', FRONT]]) for (const m of [0, 1]) sets[n + m] = K.map(k => ({ t: k.t, z: k.z, q: keyed(k, m) }));

  // ---- the weapon: every loose piece falls by itself and lies down flat ----
  function box(o) { // its size in its own space: long side, thin side, middle
    if (o.userData.fallBox) return o.userData.fallBox; const inv = new THREE.Matrix4(), b = new THREE.Box3(), p = new V3(); o.updateWorldMatrix(true, true); inv.copy(o.matrixWorld).invert();
    o.traverse(x => { if (!x.isMesh || !x.visible || !x.layers.mask || (x.material && x.material.blending === THREE.AdditiveBlending)) return; M.multiplyMatrices(inv, x.matrixWorld); const P = x.geometry.attributes.position, k = Math.max(1, Math.floor(P.count / 500)); for (let i = 0; i < P.count; i += k) b.expandByPoint(p.fromBufferAttribute(P, i).applyMatrix4(M)); });
    if (b.isEmpty()) return null; const s = b.getSize(new V3()), d = [s.x, s.y, s.z], l = d.indexOf(Math.max(...d)), n = d.indexOf(Math.min(...d)), ax = (i) => new V3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
    if (l === n) return null; return (o.userData.fallBox = { a: ax(l), t: ax(n), mid: b.getCenter(new V3()), len: d[l] / 2, th: d[n] / 2 });
  }
  function loose(f) {
    const ws = f.wsets && f.wsets[f.wid]; if (!ws || f.wid === 'void' || f.wid === 'ice') return []; const L = ws.twohand ? [ws.roots[2]] : [ws.blade, ws.shield];
    return L.filter(o => o && o.parent).map((o, i) => { const b = box(o); return b && { o, b, at: ws.twohand ? 0.16 : i ? 0.3 : 0.12, p0: o.position.clone(), q0: o.quaternion.clone(), side: ws.twohand ? (f.id % 2 ? 1 : -1) : i ? 1 : -1 }; }).filter(Boolean);
  }
  function drop(f, d, t) {
    if (t < d.at || d.done) return; const o = d.o, b = d.b;
    if (!d.w) { o.updateWorldMatrix(true, false); const s = new V3(); d.wq = new THREE.Quaternion(); d.w = new V3(); o.matrixWorld.decompose(v, d.wq, s); d.s = s.x; d.w.copy(b.mid).applyMatrix4(o.matrixWorld);
      // where it comes to lie: long side along the ground, flat side up
      const fl = Phys.floor(f.pos.x, f.pos.z, f.pos.y), high = fl - groundH(f.pos.x, f.pos.z) > 0.12, G0 = (x, z) => (high ? fl : groundH(x, z)); const c = Math.cos(f.group.rotation.y), sn = Math.sin(f.group.rotation.y), dx = d.side * (f.twohand ? 0.62 : 0.45); d.to = new V3(d.w.x + c * dx, 0, d.w.z - sn * dx);
      a3.copy(b.a).applyQuaternion(d.wq); a3.y = 0; if (a3.lengthSq() < 0.01) a3.set(sn, 0, c); a3.normalize(); const l = b.len * d.s, h1 = G0(d.to.x + a3.x * l, d.to.z + a3.z * l), h0 = G0(d.to.x - a3.x * l, d.to.z - a3.z * l), hm = G0(d.to.x, d.to.z);
      a3.y = clamp((h1 - h0) / (2 * l), -0.8, 0.8); a3.normalize(); d.g = Math.max(hm, (h1 + h0) / 2) + b.th * d.s; t3.copy(b.t).applyQuaternion(d.wq); const up = t3.y >= 0 ? 1 : -1; t3.copy(UP).addScaledVector(a3, -a3.y).normalize().multiplyScalar(up);
      const from = new THREE.Matrix4().makeBasis(b.a, b.t, new V3().crossVectors(b.a, b.t)).transpose(), into = new THREE.Matrix4().makeBasis(a3, t3, new V3().crossVectors(a3, t3)); d.tq = new THREE.Quaternion().setFromRotationMatrix(into.multiply(from)); }
    const u = t - d.at, k = clamp(u / 0.62, 0, 1), turn = k * k * (1.6 - 0.6 * k), go = 1 - (1 - k) * (1 - k); q.copy(d.wq).slerp(d.tq, turn); a3.copy(b.a).applyQuaternion(q);
    const lean = Math.abs(a3.y) * b.len * d.s * (1 - turn * turn), hop = u > 0.62 ? Math.max(0, Math.sin((u - 0.62) * 16)) * 0.035 * Math.max(0, 1 - (u - 0.62) / 0.2) : 0, y = Math.max(d.w.y - 5.6 * u * u, d.g + lean) + hop; if (u > 2) d.done = true;
    w3.set(lerp(d.w.x, d.to.x, go), y, lerp(d.w.z, d.to.z, go)); // the middle; from there back to its own zero point, as seen from whatever it hangs on
    v.copy(b.mid).multiplyScalar(d.s).applyQuaternion(q); w3.sub(v); const P = o.parent; P.updateWorldMatrix(true, false); P.worldToLocal(o.position.copy(w3)); o.quaternion.copy(P.getWorldQuaternion(q2).invert().multiply(q)); o.updateMatrixWorld(true);
  }

  // ---- the body ----
  function start(f) {
    let away = 1, best = 14; for (const x of G.fighters) if (x !== f && x.team !== f.team && x.alive) { const d = Math.hypot(x.pos.x - f.pos.x, x.pos.z - f.pos.z); if (d < best) { best = d; away = (x.pos.x - f.pos.x) * Math.sin(f.group.rotation.y) + (x.pos.z - f.pos.z) * Math.cos(f.group.rotation.y) >= 0 ? 1 : -1; } }
    const seed = Math.abs(Math.round(f.pos.x * 3) + Math.round(f.pos.z * 5) + f.id), J = jointsOf(f), low = f._prone > 0.5; f.group.rotation.x = f.group.rotation.z = 0; f.group.position.copy(f.pos); f.group.updateMatrixWorld(true);
    const F = f._fall = { t: 0, J, q0: J.map(j => j.quaternion.clone()), p0: f.body.position.clone(), s0: f.body.scale.clone(), K: sets[(low || (away < 0) || seed % 4 === 0 ? 'front' : 'back') + (seed % 2)], back: 1, hip: new V3(0, f.legL.position.y, 0) };
    F.front = F.K === sets.front0 || F.K === sets.front1; F.h0 = F.hip.clone().applyQuaternion(f.body.quaternion).add(f.body.position); F.y = F.h0.y; F.vy0 = f.vy || 0; F.from = low ? 0.6 : 0; F.go = new V3(); { const m = f.velEst; if (m && !low && m.length() < 12) { F.go.set(m.x, 0, m.z).multiplyScalar(0.13).clampLength(0, 0.8); if (Phys.inside(f.pos.x + F.go.x, f.pos.z + F.go.z, f.pos.y + 0.3, 0.5) || Phys.inside(f.pos.x + F.go.x / 2, f.pos.z + F.go.z / 2, f.pos.y + 0.3, 0.5)) F.go.set(0, 0, 0); } } F.drops = loose(f); if (f.handPot) f.handPot.visible = false; return F; // (who was running goes on a step)
  }
  const PTS = (f) => [[f.legL.userData.foot, 0, 0.08], [f.legR.userData.foot, 0, 0.08], [f.legL.userData.low, 0, 0.075], [f.legR.userData.low, 0, 0.075], [f.body, 0.98, 0.135], [f.upper, 0.42, 0.165], [f.head, 0.12, 0.12]];
  function tick(f, dt) {
    if (f.boss || f.beast || !f.skel || !f.armLen || !f.upper) return false; const F = f._fall || start(f), J = F.J; if (F.t > 2.4) return true; const was = F.t; F.t += dt; const t = F.t + F.from, K = F.K;
    const floor = Math.max(groundH(f.pos.x, f.pos.z), Phys.floor(f.pos.x, f.pos.z, f.pos.y)); if (f.pos.y > floor) { F.dv = (F.dv ?? Math.max(-6, -F.vy0)) + 24 * dt; f.pos.y = Math.max(floor, f.pos.y - F.dv * dt); } f.yOff = f.vy = 0; // (killed in the air: down you come)
    f.group.rotation.x = 0; f.group.position.copy(f.pos).addScaledVector(F.go, 1 - Math.exp(-F.t * 5)); if (F.go.x || F.go.z) { const g = f.group.position; if (f.pos.y - groundH(f.pos.x, f.pos.z) < 0.12) g.y = groundH(g.x, g.z); } f.body.scale.set(1, 1, 1);
    let i = 0; while (i < 2 && t > K[i].t) i++; const k1 = K[i], t0 = i ? K[i - 1].t : 0, u = clamp((t - (F.from && i === 2 ? F.from : t0)) / (k1.t - (F.from && i === 2 ? F.from : t0)), 0, 1), w = i === 0 ? u * u * (2 - u) : i === 1 ? u * (0.35 + 0.65 * u) : 1 - (1 - u) * (1 - u), first = i === 0 || F.from;
    J.forEach((j, n) => j.quaternion.copy(first ? F.q0[n] : K[i - 1].q[n]).slerp(k1.q[n], w)); const z0 = first ? F.h0.z : K[i - 1].z, x = F.h0.x * Math.max(0, 1 - t * 2), z = lerp(z0, k1.z, w);
    // it gives a little when it hits the ground
    const s = t - 0.72; if (s > 0) { const r = Math.exp(-s * 8) * Math.sin(s * 19) * (F.front ? -1 : 1); f.upper.quaternion.multiply(q.setFromAxisAngle(X, r * 0.09)); f.head.quaternion.multiply(q.setFromAxisAngle(X, r * 0.16)); }
    Guard.neck(f);
    // along the slope it lies on
    const gy = f.pos.y, high = gy - groundH(f.pos.x, f.pos.z) > 0.12, Y = f.group.rotation.y, sx = Math.sin(Y) * 0.8, sz = Math.cos(Y) * 0.8, at = (px, pz) => (high ? gy : groundH(px, pz)), tilt = clamp(Math.atan2(at(f.pos.x + sx, f.pos.z + sz) - at(f.pos.x - sx, f.pos.z - sz), 1.6), -0.6, 0.6) * clamp((t - 0.36) / 0.5, 0, 1); if (tilt) f.body.quaternion.premultiply(q.setFromAxisAngle(X, -tilt));
    const put = () => { f.body.position.copy(F.hip).applyQuaternion(f.body.quaternion).negate(); f.body.position.x += x; f.body.position.y += F.y; f.body.position.z += z; f.group.updateMatrixWorld(true); }; put();
    let m = 9; for (const [o, y, r] of PTS(f)) { o.getWorldPosition(v); if (y) o.localToWorld(v.set(0, y, 0)); m = Math.min(m, v.y - r * MODEL_S - at(v.x, v.z)); }
    if (f._press && !F.front) m -= 0.03; const need = m / MODEL_S; F.vy = need > 0.002 ? (F.vy || 0) + 11 * dt : 0; const step = need > 0 ? Math.min(need, F.vy * dt + 0.012) : need * Math.min(1, F.t * 8); F.y -= step; put();
    for (const d of F.drops) drop(f, d, F.t);
    if (was + F.from < 0.72 && t >= 0.72) Sfx3(f, 'land', 0.55);
    if (F.t < 2 && f.moveSkirt) f.moveSkirt(dt, 0); return true;
  }
  function end(f) { const F = f._fall; if (!F) return; f._fall = null; F.J.forEach((j, n) => j.quaternion.copy(F.q0[n])); f.body.position.copy(F.p0); f.body.scale.copy(F.s0); for (const d of F.drops) { d.o.position.copy(d.p0); d.o.quaternion.copy(d.q0); } }
  { const old = Fighter.prototype.reset; Fighter.prototype.reset = function () { end(this); return old.apply(this, arguments); }; }
  { const old = Fighter.prototype.update; Fighter.prototype.update = function (dt) { if (this.alive && this._fall) end(this); return old.call(this, dt); }; }
  return { tick, end, start };
})();
