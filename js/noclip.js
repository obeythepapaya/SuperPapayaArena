'use strict';
// ================= weapons stay outside the body =================
// Every frame, after the pose and before the arms reach for the grips: where the weapon's line would run through the chest, the head or a leg, the
// weapon is moved out by exactly that much, and the hands come along. Only what you see moves; hits are measured from the fighter as before.
{
  const T = { u: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), n: new THREE.Vector3(), f: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Vector3(), w: new THREE.Vector3(), m: new THREE.Matrix4(), k: new THREE.Quaternion() };
  // from where to where the weapon reaches along its own line, seen from the hand
  const spanOf = (f) => {
    const s = f.wsets[f.wid]; if (s.span) return s.span; const root = f.twohand ? s.roots.find(r => r.parent === f.hold) : s.blade || s.roots[0]; if (!root) return (s.span = [0, 0]);
    let z0 = 9, z1 = -9, g0 = 9, g1 = -9, gw = 0; const m = new THREE.Matrix4(), v = new THREE.Vector3(); root.updateWorldMatrix(true, true); T.m.copy(f.twohand ? f.hold.matrixWorld : root.matrixWorld).invert();
    root.traverse(o => { const P = o.isMesh && o.geometry.attributes.position; if (!P || (o.material && o.material.transparent)) return; m.multiplyMatrices(T.m, o.matrixWorld); for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i).applyMatrix4(m); const wide = Math.hypot(v.x, v.y); if (wide > 0.12) { gw = Math.max(gw, wide); g0 = Math.min(g0, v.z); g1 = Math.max(g1, v.z); continue; } z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); } });
    return (s.span = z0 > z1 ? [0, 0] : [z0, z1, g0, g1, Math.min(0.1, gw * 0.55)]); // (from, to; from where to where it is wide, like a cross guard or an axe head, and how much more room that needs)
  };
  // the weapon's line against one round bar a-b: out by what is missing, and to [side] when it runs right through the middle
  // [tilt]: how much of it is done by turning the weapon in the hands instead of moving them (only far from the hands, where a small turn is enough)
  const push = (h, u, z0, z1, a, b, r, side, tilt, Q) => {
    const d = T.n.copy(b).sub(a), L = d.lengthSq(), w = T.p.copy(h).sub(a); let s, t; const e = d.dot(u), c = d.dot(w), g = u.dot(w), D = L - e * e;
    s = D > 1e-5 ? clamp((e * c - g * L) / D, z0, z1) : z0; t = clamp((c + s * e) / (L || 1), 0, 1); s = clamp(t * e - g, z0, z1); t = clamp((c + s * e) / (L || 1), 0, 1);
    const o = w.addScaledVector(u, s).addScaledVector(d, -t), k = o.length(); if (k >= r) return;
    const m = 1 - k / r; o.multiplyScalar(1 / r).addScaledVector(side, m * 1.2); const l = o.length() || 1; o.divideScalar(l); // (the closer to the middle, the more it goes by the fixed side: never a jump)
    const out = r - k * Math.max(0, lerp(1, o.dot(side), m)), far = Math.abs(s), by = far > 0.25 ? tilt * Math.min(1, (far - 0.25) / 0.2) : 0; h.addScaledVector(o, out * (1 - by)); if (!by) return;
    T.w.copy(u).addScaledVector(o, clamp(out * by / s, -0.5, 0.5)).normalize(); T.k.setFromUnitVectors(u, T.w); Q.premultiply(T.k); u.copy(T.w);
  };
  // the weapon and the skirt: its lower end stays in front of (or beside) the cloth instead of standing in it. Partly the hands move, partly the weapon turns; eased, because cloth moves
  const D = new THREE.Vector3(), TT = new THREE.Vector3();
  const skirtOff = (f, H, Q, u, z0, z1) => {
    const o = f._so || (f._so = { d: new THREE.Vector3(), t: new THREE.Vector3(), at: 0 }), e = u.y * z1 < u.y * z0 ? z1 : z0; D.set(0, 0, 0); TT.set(0, 0, 0); let nd = 0, nt = 0;
    if (f.skirtC && !f._roll && e * u.y < 0) { const hl = Math.hypot(H.x, H.z) || 1;
      for (let i = 0; i <= 8; i++) { const s = e * i / 8, x = H.x + u.x * s, y = H.y + u.y * s, z = H.z + u.z * s; if (y > 1.05) continue; const R = Cloth.reach(f, x, y, z); if (!R) continue; const r = Math.hypot(x, z) || 0.01; let need = R + 0.05 - r; if (need <= 0) continue;
        let dx = x / r + H.x / hl * 0.8, dz = z / r + H.z / hl * 0.8; const l = Math.hypot(dx, dz) || 1, far = Math.abs(s); dx /= l; dz /= l; need /= Math.max(0.6, (dx * x + dz * z) / r); const k = far < 0.2 ? 1 : 0.45, mv = Math.min(need * k, 0.24); if (mv > nt) { nt = mv; TT.set(dx * mv, 0, dz * mv); } const n = far < 0.2 ? 0 : (need - mv) * Math.abs(e) / far; if (n > nd) { nd = n; D.set(dx * n, 0, dz * n); } } }
    const k = 1 - Math.exp(-clamp(G.time - o.at, 0, 0.1) * 32); o.at = G.time; o.d.lerp(D, k); o.t.lerp(TT, k); H.add(o.t); if (o.d.lengthSq() < 1e-6 || Math.abs(e) < 0.2) return;
    T.w.copy(u).multiplyScalar(e).add(o.d).normalize(); if (e < 0) T.w.negate(); T.k.setFromUnitVectors(u, T.w); Q.premultiply(T.k); u.copy(T.w);
  };
  // What the legs and the body push the weapon away by comes and goes gently, never from one frame to the next (else the weapon flickers on the run): two easings in a row, quick in a blow
  const V0 = new THREE.Vector3(), QB = new THREE.Quaternion();
  const glide = (f, H, Q) => {
    let o = f._ng; if (!o || o.w !== f.wid || G.time - o.at > 0.25 || G.time < o.at) o = f._ng = { w: f.wid, at: G.time, p1: new THREE.Vector3(), p2: new THREE.Vector3(), q1: new THREE.Quaternion(), q2: new THREE.Quaternion(), e: new THREE.Vector3(), r: new THREE.Quaternion(), fresh: 1 };
    V0.copy(H).sub(HP); QB.copy(QP).invert().premultiply(Q); if (QB.w < 0) QB.set(-QB.x, -QB.y, -QB.z, -QB.w);
    // carried along, it keeps the room that the furthest knee of the stride needs, instead of being pushed out and coming back with every step
    const w = !f.act ? (f._prone > 0 ? 20 : 34) : f._roll ? 26 : f._blow ? 90 : 65; if (f.act || f._prone > 0 || o.fresh) { o.e.copy(V0); o.r.copy(QB); } else { const dt = clamp(G.time - o.at, 0, 0.1), up = 1 - Math.exp(-dt * 40), slow = 1 - Math.exp(-dt * 0.9), le = o.e.length(), lr = Math.hypot(o.r.x, o.r.y, o.r.z); o.e.lerp(V0, le > 1e-4 && V0.dot(o.e) / le < le ? slow : up); o.r.slerp(QB, lr > 1e-4 && (QB.x * o.r.x + QB.y * o.r.y + QB.z * o.r.z) / lr < lr ? slow : up); V0.copy(o.e); QB.copy(o.r); }
    const k = o.fresh ? 1 : 1 - Math.exp(-(G.time - o.at) * w); o.at = G.time; o.fresh = 0;
    o.p1.lerp(V0, k); o.p2.lerp(o.p1, k); o.q1.slerp(QB, k); o.q2.slerp(o.q1, k); H.copy(HP).add(o.p2); Q.copy(QP).premultiply(o.q2);
  }, HP = new THREE.Vector3(), QP = new THREE.Quaternion();
  const old = Fighter.prototype.reachGrips;
  Fighter.prototype.reachGrips = function () {
    const a = this.act, M = MELEE[this.wid];
    if (this.alive && this.skel && (this.twohand || (M && this.blade)) && !(a && a.kind === 'climb')) {
      const [z0, z1, g0, g1, gw] = spanOf(this); if (z1 > z0) {
        const H = this.hold.position, Q = this.hold.quaternion, u = T.u.set(0, 0, 1).applyQuaternion(this.hold.quaternion), U = this.upper, at = (o, y, z) => o.set(0, y - WAIST, z || 0).applyQuaternion(U.quaternion).add(U.position), f = T.f.set(0, 0, 1).applyQuaternion(U.quaternion);
        HP.copy(H); QP.copy(Q); if (!(this._prone > 0.02)) skirtOff(this, H, Q, u, z0, z1); // (lying down it is on the back: what kept it off the body fades out)
        const set = !a && !this.blocking && !this.charging && !!(Gait.READY[this.wid] || {}).firm; // (a hold taken from the map of the body itself is already clear of it: these thick bars turned the spear 30 degrees away from a hip it did not touch, and the front arm through the belly. user, 2026-12-31)
        for (let i = 0; i < (set || this._prone > 0.02 || (this.free && this.free.R) || (this.wid === 'musket' && this._mgun && this._mgun.c > 0.3) ? 0 : 2); i++) { // (the stock of an aimed gun belongs against the shoulder and the cheek) // (not while the gun hangs in the left hand)
          push(H, u, z0, z1, at(T.a, 1.02), at(T.b, 1.5), 0.185, f, 0, Q);
          push(H, u, z0, z1, at(T.a, 1.76, 0.01), at(T.b, 1.93, 0.01), 0.15, T.q.set(-0.8, 0.5, 0.35).applyQuaternion(U.quaternion).normalize(), 0, Q);
          // the fists themselves stay in front of the chest, the throat and the face, not only the shaft between them (user, 2026-12-30: "need to prevent arm clipping chest")
          if (this.twohand && this.grips && !this.gun && !(this.free && this.free.L)) for (const g of this._one > 0.4 ? [this.gripAt ?? this.grips[0]] : [this.gripAt ?? this.grips[0], this.gripL ?? this.grips[1]]) { push(H, u, g, g, at(T.a, 1.02), at(T.b, 1.5), 0.235, f, 0, Q); push(H, u, g, g, at(T.a, 1.5), at(T.b, 1.9, 0.02), 0.19, f, 0, Q); }
          if (gw && g1 > g0) push(H, u, g0, g1, at(T.a, 1.76, 0.01), at(T.b, 1.93, 0.01), 0.15 + gw, T.q.set(-0.8, 0.5, 0.35).applyQuaternion(U.quaternion).normalize(), 0, Q);
          if (this.twohand && Math.abs(u.y) > 0.6 && H.z > 0.1) for (const l of [this.legL, this.legR]) { // a staff held upright in front of the body: its foot stays in front of a knee that swings forward
            T.b.set(0, -0.42, 0).applyQuaternion(l.quaternion).add(l.position); const t = (T.b.y - H.y) / u.y; if (t < z0 || t > z1) continue; const dx = H.x + u.x * t - T.b.x, need = T.b.z + Math.sqrt(Math.max(0, 0.0121 - dx * dx)) * 1.15 - (H.z + u.z * t), soft = clamp((0.15 - Math.abs(dx)) / 0.06, 0, 1);
            if (need > 0 && soft > 0) { T.w.copy(u); T.w.z += need * soft / t; T.w.normalize(); T.k.setFromUnitVectors(u, T.w); Q.premultiply(T.k); u.copy(T.w); }
          }
          for (const l of [this.legL, this.legR]) { T.a.set(0, -0.06, 0).applyQuaternion(l.quaternion).add(l.position); T.b.set(0, -0.46, 0).applyQuaternion(l.quaternion).add(l.position); push(H, u, z0, z1, T.a, T.b, 0.105, T.q.set(l === this.legL ? 0.5 : -0.5, 0, 0.8).normalize(), 0.9, Q); }
        }
        if (!(this.wid === 'musket' && (this._prone > 0.02 || this._mgun && this._mgun.c > 0.5))) { glide(this, H, Q); if (this.meldN) this.meldN(); } // (carried and aimed, the musket has its own soft way about the shoulder)
      }
    }
    old.call(this);
  };
}
