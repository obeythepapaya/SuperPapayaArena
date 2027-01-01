'use strict';
// ================= the weapon you are not using is carried on the body (user, 2026-12-24: "make sure the weapon on the back / hip is proper") =================
// The real model of the other weapon, hung where it belongs: two-handers, staff and musket across the back, the shield on the back, the sword in its scabbard on the left hip, the hatchet on the left hip.
// A gauntlet is part of the hand and is not carried. Back pieces turn with the shoulders, hip pieces with the hips; the cape lies under them (press). Far away in the big wars nothing is drawn.
const Stow = (() => {
  // where = the middle of the piece on the body, tip = which way its point or head looks, out = which way its flat side looks, gap = air to the body; hip = moves with the hips
  const B = (at, tip, gap) => [{ at, tip, out: [0, 0, -1], gap: gap || 0 }];
  const PLACE = {
    /* (all of it comes up over the LEFT shoulder: the camera looks past the right one, and whatever stands up there is in the way of your aim. user, 2026-12-26) */ gsword: B([0.0, 1.20, -0.165], [-0.62, -0.78, 0.04], 0.014) /* (room for the crossguard) */, gaxe: B([-0.03, 1.21, -0.165], [-0.62, -0.78, 0.0], 0.004), hammer: B([-0.03, 1.20, -0.165], [-0.62, -0.78, 0.0], 0.004) /* (user, 2026-12-31: nothing "way too far out": higher and more across the back, the head behind the hip instead of at the heels) */ /* the heavy head hangs low behind the legs, the handle comes up over the shoulder where the hand can take it, and nothing is in the way of your view (user, 2026-12-26) */, spear: B([0.0, 1.16, -0.165], [0.55, 0.83, 0.1]), fire: B([0.02, 1.08, -0.165], [0.55, 0.83, 0.1]), life: B([0.02, 1.08, -0.165], [0.55, 0.83, 0.1]), musket: B([0.02, 1.27, -0.165], [0.6, 0.8, 0.06]),
    sns: [{ at: [0.235, 0.88, -0.17], tip: [0.12, -0.62, -0.78], out: [1, 0, 0.1], hip: true, sheath: true }, { at: [0, 1.32, -0.175], tip: [0, 1, 0.05], out: [0, 0, -1], shield: true }],
    hatchet: [{ at: [0.225, 0.86, -0.1], tip: [0.06, 0.93, 0.34], out: [1, 0, 0], hip: true }]
  };
  const SMALL = { sns: 1, gsword: 0.94, gaxe: 0.88, hammer: 0.88, spear: 0.86, fire: 0.84, life: 0.84 }; // a touch smaller than in the hand, so that they clear the heels and the ground
  const M = new THREE.Matrix4(), S = new THREE.Matrix4(), v = new V3(), basis = (a, t) => { const m = new THREE.Matrix4(); return m.makeBasis(a, t, new V3().crossVectors(a, t)); };
  function shapeOf(root) { // the outline of a piece in its own space
    const P = []; root.updateMatrixWorld(true); root.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position, k = Math.max(1, Math.floor(p.count / 700)); for (let i = 0; i < p.count; i += k) P.push(new V3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); }); return P;
  }
  const ext = (P, a) => { let lo = 1e9, hi = -1e9; for (const p of P) { const d = p.dot(a); if (d < lo) lo = d; if (d > hi) hi = d; } return [lo, hi]; };
  // The back it really lies on (user, 2026-12-26: "closer to the body, not floating"). body() = the suit as it is made; rest() = the line that touches it from behind along the way the weapon hangs: [z where the weapon's middle is, how much it leans in or out]
  const body = (f) => { let b = null, n = 0; for (const m of (f.skins && f.skins[0]) || []) { const g = m.geometry, p = g && g.attributes.position; if (!p || !m.isSkinnedMesh || m === f.cape || p.count <= n) continue; if (!g.boundingBox) g.computeBoundingBox(); if (g.boundingBox.min.y < 0.6 && g.boundingBox.max.y > 1.3) { b = m; n = p.count; } } return b; };
  function rest(f, at, D, L, wide) {
    const b = body(f); if (!b) return null; const p = b.geometry.attributes.position, l = Math.hypot(D.x, D.y), dx = D.x / l, dy = D.y / l, N = 14, Z = new Array(N).fill(0), y0 = 0.98, y1 = 1.58, sOf = (y) => (y - at[1]) / dy, s0 = Math.max(-L / 2, Math.min(sOf(y0), sOf(y1))), s1 = Math.min(L / 2, Math.max(sOf(y0), sOf(y1))); if (s1 - s0 < 0.15) return null;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > -0.02) continue; const ex = p.getX(i) - at[0], ey = p.getY(i) - at[1], s = ex * dx + ey * dy; if (Math.abs(ex * dy - ey * dx) > wide || s < s0 || s > s1) continue; const k = Math.min(N - 1, Math.floor((s - s0) / (s1 - s0) * N)); if (z < Z[k]) Z[k] = z; }
    const Q = []; for (let i = 0; i < N; i++) if (Z[i] < 0) Q.push([s0 + (i + 0.5) / N * (s1 - s0), Z[i]]); if (Q.length < 4) return null; let best = null;
    for (let k = -0.22; k <= 0.221; k += 0.02) { let z = 0; for (const q of Q) z = Math.min(z, q[1] - k * q[0]); let gap = 0; for (const q of Q) gap += q[1] - (z + k * q[0]); gap += Math.abs(k) * 0.15; if (!best || gap < best[2]) best = [z, k, gap]; } return best; // (of all lines that do not cut into the back the one that lies closest)
  }
  function build(f, w) {
    const ws = f.wsets[w], spec = PLACE[w], out = { w, ws, parts: [], press: null }; if (!spec || ws.roots.some(r => r.userData.skin)) return out;
    const held = [ws.shield, ws.edge].filter(Boolean).map(o => [o, o.quaternion.clone()]); for (const [o] of held) o.quaternion.identity(); // (as they are made, not as the arm just held them)
    const wasNear = f._near; Human.near(f, true); const back = f.capeC ? -Math.max(f.capeC.z, 0.145 + f.capeC.off) - 0.012 : -0.165; out.sig = sigOf(ws, f); // (behind the cape, if there is one)
    const roots = ws.twohand ? [ws.roots[2]] : ws.roots.filter(r => { let n = 0; r.traverse(o => { if (o.isMesh) n++; }); return n > 0; }); let axis = null;
    spec.forEach((s, i) => { const src = roots[i]; if (!src) return;
      const c = new THREE.Group(), was = src.visible; src.visible = true; const cl = src.clone(true); src.visible = was; cl.position.set(0, 0, 0); cl.quaternion.identity(); cl.scale.multiplyScalar(SMALL[w] || 1); const dead = []; cl.traverse(o => { if (o === cl) return; const m = o.material; if (o.isMesh && !o.layers.test(LAY)) { dead.push(o); return; } if (o.isLight || o.isSprite || o.isPoints || !o.visible || (m && (m === f.outlineMat || m.blending === THREE.AdditiveBlending))) dead.push(o); else if (o.isMesh) { o.castShadow = false; o.layers.mask = 1; o.userData = { stow: 1 }; } }); for (const o of dead) o.parent && o.parent.remove(o); // (every piece has a fine and a light model: the fine one)
      const g = new THREE.Group(); g.add(cl); const P = shapeOf(g); if (!P.length) return;
      // its long axis: from the marks on the blade, or simply the longest side
      let a; if (s.shield) a = new V3(0, 1, 0); else if (axis) a = axis.clone(); else { const T = ws.tip && markIn(src, ws.tip), Q = ws.base && markIn(src, ws.base); a = T && Q ? T.sub(Q).normalize() : new V3(0, 0, 1); axis = a; }
      const x = Math.abs(a.x) > 0.8 ? new V3(0, 1, 0) : new V3(1, 0, 0), t1 = x.sub(a.clone().multiplyScalar(x.dot(a))).normalize(), t2 = new V3().crossVectors(a, t1), e1 = ext(P, t1), e2 = ext(P, t2), ea = ext(P, a), thin = e1[1] - e1[0] < e2[1] - e2[0], t = thin ? t1 : t2, et = thin ? e1 : e2, o2 = new V3().crossVectors(a, t), eo = ext(P, o2);
      if (s.shield) { t.copy(new V3(0, 0, 1)); o2.crossVectors(a, t); const q = ext(P, t); et[0] = q[0]; et[1] = q[1]; const r = ext(P, o2); eo[0] = r[0]; eo[1] = r[1]; }
      const D = new V3(...s.tip).normalize(), lies = s.hip ? null : rest(f, s.at, D, ea[1] - ea[0], s.shield ? 0.16 : 0.06); if (lies) D.set(D.x, D.y, lies[1] * Math.hypot(D.x, D.y)).normalize(); const N = new V3(...s.out); N.sub(D.clone().multiplyScalar(N.dot(D))).normalize();
      const mid = a.clone().multiplyScalar((ea[0] + ea[1]) / 2).addScaledVector(t, (et[0] + et[1]) / 2).addScaledVector(o2, (eo[0] + eo[1]) / 2);
      M.copy(basis(D, N)).multiply(S.copy(basis(a, t)).transpose()); g.quaternion.setFromRotationMatrix(M); const L2 = ea[1] - ea[0], mA = (ea[0] + ea[1]) / 2, em = s.hip || s.shield ? et : ext(P.filter(p => Math.abs(p.dot(a) - mA) < L2 * 0.2), t), side = N.dot(v.copy(t).applyQuaternion(g.quaternion)) > 0 ? 1 : -1, inner = side > 0 ? em[0] : em[1], c0 = (et[0] + et[1]) / 2, half = Math.abs(c0 - inner), at = new V3(s.at[0], s.at[1], s.hip ? s.at[2] : lies ? lies[0] - CLOTH : back).addScaledVector(N, half + (s.gap || 0)); // (what lies on the back is the shaft, not the head)
      if (s.sheath) sheath(f, ws, src, P, g, a, t, o2);
      g.position.copy(at).sub(v.copy(mid).applyQuaternion(g.quaternion)); c.add(g); if (!s.hip) c.position.y = -WAIST; (s.hip ? f.body : f.upper).add(c); out.parts.push(c); if (s.sheath) { c.userData.turn = [0.8, 1.04, 0.02]; out.lie = c; }
      if (s.hip) { const q = (ea[1] - ea[0]) / 2; out.hip = { a: at.clone().addScaledVector(D, -q), b: at.clone().addScaledVector(D, q), r: Math.min(0.075, Math.max(eo[1] - eo[0], et[1] - et[0]) / 2) + 0.022 }; } // (the cape goes over it, capeflow.js)
      if (!s.hip) out.press = { x: at.x, y: at.y, dx: D.x / Math.hypot(D.x, D.y), dy: D.y / Math.hypot(D.x, D.y), half: (ea[1] - ea[0]) / 2, w: s.shield ? (eo[1] - eo[0]) / 2 : 0.05, z: lies ? lies[0] - CLOTH : back, k: lies ? lies[1] : 0 };
      out.len = ea[1] - ea[0]; out.thick = half * 2;
      if (!s.hip && !s.shield && f.skel && f.buildHuman && !((Real.set && Real.set(f)) || (typeof Pieces !== 'undefined' && Pieces.now && Pieces.now(f)) || kindOf(f) === 'knight' || kindOf(f) === 'raider')) strap(f, D, at, out); // (across a breastplate the belt cut in and came out in patches: plate carries the weapon on a hook behind, only cloth and light leather wear the belt. user, 2026-12-31: check all clipping)
    });
    for (const [o, q] of held) o.quaternion.copy(q); if (wasNear === false) Human.near(f, false); return out;
  }
  const LAY = new THREE.Layers(), CLOTH = 0.014, sigOf = (ws, f) => { const b = body(f); let s = b ? b.geometry.id + ':' : ''; for (const r of ws.roots) r.traverse(o => { if (o.isMesh) s += o.geometry.id + ','; }); return s; }; // (the finished models arrive a moment later: then it is made again)
  const markIn = (src, m) => { let o = m, ok = false; const q = new THREE.Matrix4(); while (o && o !== src) { o.updateMatrix(); q.premultiply(o.matrix); o = o.parent; ok = o === src; } return ok ? new V3().setFromMatrixPosition(q).multiply(src.scale) : null; };
  // the leather belt it hangs on: over the shoulder, across the chest and round the back, cut from the body like all clothes
  const OFF = { knight: 0.046, raider: 0.034, ranger: 0.036, mage: 0.03 };
  function strap(f, D, at, out) {
    const FE = f.look && f.look.body === 1, l = Math.hypot(D.x, D.y), nx = (s0 => s0)(D.y / l), ny = -D.x / l, k = nx * at.x + ny * at.y, kind = kindOf(f), o = OFF[kind] || 0.034, wd = 0.021, part = (v, n) => v.part[n] || 0;
    const q = (v) => nx * v.r[0] + ny * v.r[1] - k, free = (v) => 0.55 - part(v, 'uarm') - part(v, 'farm') - part(v, 'hand'), head = (v) => 0.4 - part(v, 'head'), hips = (v) => v.r[1] - 1.0, key = `stow${Math.round(nx * 100)}_${Math.round(ny * 100)}_${Math.round(k * 100)}${kind}${FE ? 'F' : ''}`;
    const m = stdMat((f.look && Pieces.color(f.look, 'leather')) ?? 0x35231a, { roughness: 0.7 }); m.color.convertSRGBToLinear(); f.mats.push(m); const n = f.skins ? f.skins[0].length : 0, geos = Human.piece(key, [[(v) => [wd - q(v), wd + q(v), free(v), head(v), hips(v)], () => o, Human.flat(2), true]], FE); Human.wear(f, geos, m);
    f.skins.forEach((L, i) => { for (const x of L.slice(n)) { if (f._near === false) x.layers.mask = i ? 1 : 0; x.castShadow = false; out.parts.push(x); } });
  }
  const kindOf = (f) => { for (const k of ['knight', 'raider', 'ranger', 'mage', 'rogue']) if (f.kind === k || f.outfit === k) return k; return f._okind || 'ranger'; };
  for (const n of ['buildHuman', 'buildReal']) { const old = Fighter.prototype[n]; if (old) Fighter.prototype[n] = function (kit, kind) { this._okind = kind; return old.apply(this, arguments); }; }
  function sheath(f, ws, src, P, g, a, t, o2) { // the blade is inside: leather, a metal mouth and tip
    const b0 = markIn(src, ws.base).dot(a) - 0.1, B2 = P.filter(p => p.dot(a) > b0 + 0.2), e = ext(B2, a), et = ext(B2, t), eo = ext(B2, o2), L = e[1] - b0 + 0.03, wd = ((eo[1] - eo[0]) / 2) * 0.8, th = Math.max(0.015, (et[1] - et[0]) / 2 + 0.003), ct = (et[0] + et[1]) / 2, co = (eo[0] + eo[1]) / 2;
    g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(); g.traverse(o => { if (!o.isMesh) return; m1.multiplyMatrices(inv, o.matrixWorld); m2.copy(m1).invert(); const q = o.geometry = o.geometry.clone(); q.userData = {}; const p = q.attributes.position = q.attributes.position.clone(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m1); const u = clamp((v.dot(a) - b0) / 0.03, 0, 1); if (u > 0) { v.addScaledVector(o2, (co - v.dot(o2)) * 0.6 * u).addScaledVector(t, (ct - v.dot(t)) * 0.6 * u).addScaledVector(a, -Math.max(0, v.dot(a) - b0) * 0.06); v.applyMatrix4(m2); p.setXYZ(i, v.x, v.y, v.z); } } }); // (the blade is made slim, so that nothing of it comes through the leather)
    const box = new THREE.Group(), leather = stdMat(0x2b1b12, { roughness: 0.6 }), metal = stdMat(0xb08a4a, { roughness: 0.35, metalness: 0.8 }); leather.color.convertSRGBToLinear(); metal.color.convertSRGBToLinear(); f.mats.push(leather, metal);
    const tube = (r0, r1, h, y, m) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 12, 1), m); q.position.y = y; q.scale.set(1, 1, th / wd); box.add(q); };
    tube(wd * 0.5, wd * 1.04, L, L / 2, leather); tube(wd * 1.12, wd * 1.12, 0.05, 0.025, metal); tube(wd * 0.36, wd * 0.6, 0.09, L - 0.035, metal); tube(wd * 1.12, wd * 1.12, 0.022, 0.2, metal);
    box.quaternion.setFromRotationMatrix(basis(o2.clone(), a).multiply(new THREE.Matrix4())); box.position.copy(a).multiplyScalar(b0).addScaledVector(t, (et[0] + et[1]) / 2).addScaledVector(o2, (eo[0] + eo[1]) / 2); g.add(box);
  }
  function drop(f, on) { for (const p of on.parts) { if (p.parent) p.parent.remove(p); if (f.skins) for (const L of f.skins) { const i = L.indexOf(p); if (i >= 0) L.splice(i, 1); } p.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); }); } }
  function tick(f) {
    const w = f.wids && f.wids.length > 1 ? f.wids[1 - f.wi] : null, all = f._stow || (f._stow = {}); let on = null;
    if (w && f.wsets && f.wsets[w]) { on = all[w]; if (!on || on.ws !== f.wsets[w] || (on.parts.length && (on.n = (on.n || 0) + 1) % 45 === 0 && on.sig !== sigOf(on.ws, f))) { if (on) drop(f, on); on = all[w] = build(f, w); } }
    const show = f._near !== false || f.isPlayer; for (const k in all) for (const p of all[k].parts) p.visible = all[k] === on && show; f._press = on && show ? on.press : null; f._hipBar = on && show ? on.hip : null;
    const hip = !!(on && PLACE[w] && PLACE[w].some(s => s.hip)); if (f.hung && f._hipW !== hip) { f._hipW = hip; f.beltPots.forEach((o, i) => { const h = f.hung.find(x => x.o === o); if (h) { const t = (hip ? [0.46, 0.8, -1.83] : [1.13, 1.7, -1.83])[i]; h.sx = Math.sin(t); h.cz = Math.cos(t); } }); } // (the bottles make room)
  }
  // lying down the scabbard turns down along the leg instead of standing up in the air
  const lie = (f, on) => { const c = on.lie, p = Math.max(f._prone || 0, f._fall ? clamp((f._fall.t - 0.3) * 2.5, 0, 1) : 0); if (!c || (p < 0.002 && !c.rotation.x)) return; const [a, y, z] = c.userData.turn, r = a * p, C = Math.cos(r), S1 = Math.sin(r); c.rotation.x = p < 0.002 ? 0 : -r; c.position.set(0, y - (y * C + z * S1), z - (-y * S1 + z * C)); };
  { const old = Fighter.prototype.moveSkirt; Fighter.prototype.moveSkirt = function (dt, speed) { tick(this); const w = this.wids && this.wids.length > 1 && this._stow && this._stow[this.wids[1 - this.wi]]; if (w) lie(this, w); return old.call(this, dt, speed); }; }
  // the weapon in the hand is made ready for the back too, before the first swap (warm.js)
  const ahead = (f) => { const w = f.wids && f.wids.length > 1 && f.wids[f.wi], all = f._stow || (f._stow = {}); if (!w || !f.wsets || !f.wsets[w]) return; const was = all[w]; if (was) { if (was.ws === f.wsets[w] && was.sig === sigOf(was.ws, f)) return; drop(f, was); } /* (made before the finished models were there: made again now, not at the first switch in the fight, which stood still for 0.15 s) */ const on = all[w] = build(f, w); for (const p of on.parts) p.visible = false; };
  return { tick, PLACE, build, ahead };
})();
