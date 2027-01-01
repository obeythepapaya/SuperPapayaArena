'use strict';
// Smooth as silk (user, 2026-12-25): when one move cuts into another (a skill out of a swing, a roll, a guard, a weapon change), the new move's first pose used to be there within one frame.
// Here legs and hips keep going from where they really are, with the speed they had, and are with the new move about a tenth of a second later. Looks only: timing and hits are untouched.
// (hands: settleArms in fighter.js; the weapon itself: the smoothing at the end of the pose)
{
  // The old move is carried on with the speed it had (dying away), the new one is faded in over TAKE seconds on a curve that starts and ends flat: a leg gathers speed and gives it up again, it is never yanked.
  const DIE = 14, QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), VA = new THREE.Vector3();
  const log = (q, o) => { const s = q.w < 0 ? -1 : 1, x = q.x * s, y = q.y * s, z = q.z * s, n = Math.hypot(x, y, z), a = 2 * Math.atan2(n, q.w * s), k = n > 1e-6 ? a / n : 2; return o.set(x * k, y * k, z * k); };
  const exp = (v, o) => { const a = v.length(); if (a < 1e-6) return o.identity(); VA.copy(v).divideScalar(a); return o.setFromAxisAngle(VA, a); };
  const node = () => ({ q: new THREE.Quaternion(), w: new THREE.Vector3(), x: new THREE.Quaternion(), v: new THREE.Vector3(), t: new THREE.Vector3() });
  // from a towards b by k; which way round is chosen once (first) and kept, also when a spin takes the two more than half a turn apart
  const glide = (n, a, b, k, first) => {
    if (first || !n.lb) { n.lb = n.lb || new THREE.Quaternion(); n.s = a.dot(b) < 0 ? -1 : 1; } else if (n.lb.dot(b) < 0) n.s = -n.s; n.lb.copy(b);
    const s = n.s, c = clamp(a.dot(b) * s, -0.9995, 1), th = Math.acos(c); let p = 1 - k, q = k; if (c < 0.9999) { const m = Math.sin(th); p = Math.sin(p * th) / m; q = Math.sin(k * th) / m; } q *= s;
    return a.set(a.x * p + b.x * q, a.y * p + b.y * q, a.z * p + b.z * q, a.w * p + b.w * q).normalize();
  };
  const fade = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
  Fighter.prototype.flowBody = function (dt) {
    const F = this._flw || (this._flw = { key: '', on: false, t: -9, L: node(), R: node(), B: node(), at: 0, k: [0, 1, 2, 3].map(() => ({ last: 0, w: 0, x: 0, v: 0 })) });
    const a = this.act, b = this.body, key = (a ? a.n : 0) + (this.blocking ? 'b' : '') + (this._reel ? 'r' : '') + this.wid, off = !this.alive || !this.skel || this._prone > 0 || this.has('down') || (a && a.anim === 'climb') || dt <= 0;
    const fresh = G.time - F.t > 0.1, began = key !== F.key && !fresh && !off; F.key = key; F.t = G.time; if (began) { F.on = true; F.at = 0; } else F.at += dt; if (off || fresh || (this._mld && !window.NOMELD)) F.on = false; // (meld.js does this now, for every joint; this only keeps count for the roll. It could take the long way round: a whole somersault after a leap)
    const TAKE = a && a.kind === 'dodge' ? 0.11 : 0.14; if (F.at >= TAKE) F.on = false; const lows = [this.legL.userData.low.rotation, this.legR.userData.low.rotation], inv = 1 / Math.max(dt, 0.004), k = fade((F.at + dt) / TAKE), run = (1 - Math.exp(-DIE * (F.at + dt))) / DIE;
    const turn = (o, n, use) => {
      if (began) { n.x.copy(n.q); n.v.copy(n.w).clampLength(0, 15); }
      if (F.on && use) { QA.copy(o.quaternion); QB.copy(exp(n.t.copy(n.v).multiplyScalar(run), QB)).multiply(n.x); o.quaternion.copy(glide(n, QB, QA, k, began)); }
      log(QB.copy(n.q).invert().premultiply(o.quaternion), n.w).multiplyScalar(fresh ? 0 : inv); n.q.copy(o.quaternion); };
    const slide = (get, put, n, use, most) => { const now = get(); if (began) { n.x = clamp(n.last, now - most, now + most); n.v = clamp(n.w, -15, 15); } if (F.on && use) put(lerp(n.x + n.v * run, now, k)); const v = get(); n.w = fresh ? 0 : (v - n.last) * inv; n.last = v; };
    turn(this.legL, F.L, true); turn(this.legR, F.R, true); lows.forEach((r, i) => slide(() => r.x, (v) => { r.x = Math.max(0, v); }, F.k[i], true, 2.4));
    const hips = !this._roll && this.yOff < 0.05; turn(b, F.B, hips); slide(() => b.position.y, (v) => { b.position.y = v; }, F.k[2], hips, 0.6); slide(() => b.position.z, (v) => { b.position.z = v; }, F.k[3], hips, 0.6);
  };
  // Follow-through (user, 2026-12-26: "I don't want it to instantly go back to just running … an animation to follow through with the body movement"). Once a blow or a throw has gone, its end and the run
  // overlap: hips and feet already turn into the way you go while chest and arm still swing out, and the weapon goes straight on to where it is carried. Looks only: hits, aim, timing and speed are untouched.
  //   tail  0 to 1: how far the end of a blow has come (0 while anything else is wanted: another blow, a guard, an aimed shot)     y  how far the body has turned ahead into the run
  //   u  how much of that the chest holds back     s  seconds since the last fighting move     h  1 right after one, dying away: the chest and the weapon come along late
  const ENDS = { light: 1, heavy: 1, ability: 1 };
  Fighter.prototype.follow = function (dt, easy) {
    const F = this._ft || (this._ft = { tail: 0, y: 0, v: 0, u: 0, uv: 0, s: 9, h: 0, easy: true }), a = this.act, V = this._mv; let T = 0;
    if (a && ENDS[a.kind] && a.events && a.events.length && !a.flames && !a.stuck && !this.aiming && !this.blocking && !this.charging && !this.prep && !this.buffer && !this.line.length && !this.has('stagger') && !this.has('down') && !this.has('stun') && !(this === G.player && mouse.l)) {
      let l = a.dash ? a.dash.to || 0 : 0; for (const e of a.events) if (e.at > l) l = e.at; l += 0.09; if (a.t > l) { T = clamp((a.t - l) / Math.max(0.1, a.dur - l), 0, 1); T = T * T * (3 - 2 * T); }
    }
    F.tail = T; const sp = V ? Math.hypot(V.x, V.z) : 0;
    if (T > 0 && !this.gun && (this.isPlayer || this.human) && sp > 1) { let d = wrapAngle(Math.atan2(V.x, V.z) - this.yaw); if (Math.abs(d) > 2.5 && F.y) d = Math.sign(F.y) * Math.abs(d); const to = T * 0.6 * clamp(d, -1.5, 1.5), x = F.y - to, q = (F.v + 16 * x) * dt, e = Math.exp(-16 * dt); F.y = to + (x + q) * e; F.v = (F.v - 16 * q) * e; }
    else if (F.y || F.v) { this._vo = wrapAngle(this._vo + F.y); this._vv += F.v; F.y = F.v = 0; }
    { const to = T > 0 ? F.y * 0.5 : 0, x = F.u - to, q = (F.uv + 13 * x) * dt, e = Math.exp(-13 * dt); F.u = to + (x + q) * e; F.uv = (F.uv - 13 * q) * e; }
    if (easy && !F.easy) this._vw = 12; F.easy = easy; F.s = easy ? F.s + dt : 0; F.h = a && ENDS[a.kind] ? 1 : F.h * Math.exp(-dt * 6); return F;
  };
  // Into a roll: hips and back come from where they were, with the speed they had, and go over into the somersault (turned about the feet they stood on, not about the belly)
  Fighter.prototype.flowRoll = function (a, dt) {
    const w = this._rw || (this._rw = { n: 0, t: 0, g: null, q: new THREE.Quaternion(), w: new THREE.Vector3(), p: new THREE.Vector3(), v: new THREE.Vector3(), now: new THREE.Quaternion(), at: new THREE.Vector3() }), F = this._flw;
    if (w.n !== a.n) { w.n = a.n; w.t = 0; const m = !window.NOMELD && this._mld; if (m && G.time - m.b.at < 0.1) { w.q.copy(m.b.s); w.w.copy(m.b.sv).clampLength(0, 15); w.p.set(0, m.bp.s.y, m.bp.s.z); w.v.set(0, clamp(m.bp.sv.y, -3, 3), clamp(m.bp.sv.z, -3, 3)); m.b.on = m.bp.on = false; } else if (F && G.time - F.t < 0.1) { w.q.copy(F.B.q); w.w.copy(F.B.w).clampLength(0, 15); w.p.set(0, F.k[2].last, F.k[3].last); w.v.set(0, clamp(F.k[2].w, -3, 3), clamp(F.k[3].w, -3, 3)); } else { w.q.identity(); w.w.set(0, 0, 0); w.p.set(0, 0, 0); w.v.set(0, 0, 0); } }
    w.t += dt; const k = fade(w.t / 0.12), run = (1 - Math.exp(-DIE * w.t)) / DIE; glide(w, exp(w.at.copy(w.w).multiplyScalar(run), w.now).multiply(w.q), QA.identity(), k, w.t <= dt); w.at.copy(w.v).multiplyScalar(run).add(w.p).multiplyScalar(1 - k); return w;
  };
  // A weapon change: the new weapon comes into view in the hand that is already there, and goes to its place from it
  Fighter.prototype.flowSwap = function (H) {
    const w = this._fwid; this._fwid = this.wid; if (!w || w === this.wid || !this._prev || !this._handAt || !this.alive) return;
    const p = VA.set(0, 0, this.twohand && this.grips ? this.gripAt ?? this.grips[0] : 0).applyQuaternion(H.quaternion).negate().add(this._handAt), P = this._prev; if (p.distanceTo(H.position) > 1.6) return;
    P[21] = p.x; P[22] = p.y; P[23] = p.z; P[15] = H.rotation.x; P[16] = H.rotation.y; P[17] = H.rotation.z; if (this._wv) for (const i of [15, 16, 17, 21, 22, 23]) this._wv[i] = 0;
  };
  Fighter.prototype.flowHand = function () { const D = this.armR.userData; if (!this.skel || !this.armLen) return; const o = this._handAt || (this._handAt = new THREE.Vector3()); o.set(0, -this.armLen[1], 0).applyQuaternion(D.low.quaternion); o.y -= this.armLen[0]; o.applyQuaternion(this.armR.quaternion).add(this.armR.position); o.y -= WAIST; o.applyQuaternion(this.upper.quaternion); o.y += WAIST; };
}
