'use strict';
// ================= crouching and lying down =================
// C crouches, Z goes flat on the ground; the same key again stands up, C out of lying = only crouched. You are slower, quieter and a smaller target.
// A roll out of lying is the same roll as always, whichever way it goes, and brings you onto your feet (user, 2026-12-31: "get rid of the prone side roll ... it should just be an actual roll").
// Anything you fight with (a blow, a skill, a block, aiming, a jump) stands you up at once and goes off right away. A stagger puts you on your feet too.
// (timing after watching how people do it in action games: down in half a second, up in less; the steps of a crouch are wide and low, a crawl goes elbow and knee)
// (user, 2026-12-31: "crouching is too fast": it was half the running speed, 2.9 m/s, a jog; now 1.7, and going down takes 0.36 s)
const DUCK = {
  speed: [1, 0.3, 0.22], turn: [1, 0.8, 0.4], loud: [1, 0.35, 0.5], cam: [0, 0.45, 0.72], back: [0, 0.2, 0.9], chest: [1.35, 0.9, 0.24],
  top: [1.82, 1.02, 0.2], melee: [0, 1.2, 0.85], // (how high the body reaches; for a blade someone lying counts as a bit higher, or a level cut could never reach them)
  down: [0.36, 0.42], up: [0.28, 0.44], rise: 0.12, snap: 0.07 // (s for each half of the way: standing <-> crouched <-> lying; snap = a blow out of it; rise = how fast you still move while you get up from lying)
};
// Z while you run: a dive forward that lands flat on the belly (user, 2026-12-25). It gets you down fast; it does not dodge anything. Diving, crouching and lying down never take stamina (user, 2026-12-26), only a roll does
const DIVE = { dur: 0.72, free: 0.62, dist: 3.9, to: 0.6, up: 4.7, run: 3.6 }, isDive = (a) => !!a && a.anim === 'dive';
const lowSm = (x, a, b) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
// What is shot or thrown goes off crouched and lying down too (user, 2026-12-31: "musket should be able to shoot prone and crouch. All range should"): every ranged weapon, light, charged and those skills that are one shot out of the hands. Whatever leaps,
// dashes, slams the ground or needs both arms over the head still brings you to your feet, and so does a guard
const LOW_SHOT = new Set(['shoot', 'cast', 'palm', 'flames', 'vOrb', 'vTether', 'vClaw', 'fHurl', 'lHurl', 'lCall', 'iFan', 'tossTrap', 'tossBomb', 'thHurl', 'thUnder']);
const lowShot = (f, a) => !!a && !a.dash && !a.jump && !a.up && (LOW_SHOT.has(a.anim) || (a.flames && f.wid === 'fire') || (isThrow(a.anim) && shoots(f)));
// Lying down only the musket shoots (user, 2026-12-31: "prone is only for musket"): everybody else comes up into the crouch and shoots from there
const shootsFlat = (f) => f.wid === 'musket', lowFor = (f, a) => (!lowShot(f, a) ? 0 : f.low === 2 && !shootsFlat(f) ? 1 : f.low);
const lowAims = (f) => shoots(f) && (rmbMode(f) === 'aim' || f.wid === 'hatchet');
// how high something is by how low you are: [standing, crouched, lying]
const lowAt = (f, h) => { const v = f._lo || 0; return v < 1 ? lerp(h[0], h[1], lowSm(v, 0, 1)) : lerp(h[1], h[2], lowSm(v, 1, 2)); };
// how low the camera and the name sit: kneeling behind the musket (Deadeye) counts as crouched (user, 2026-12-31: "should bring the screen down same height as crouch")
const lowLook = (f) => (f.low || (f.has('stance') ? 1 : 0));
Object.assign(Fighter.prototype, {
  low: 0, _lo: 0, _rise: 0, _wasLow: 0,
  goLow(n) { // n: 1 = the crouch key, 2 = the prone key
    if (isDive(this.act) && this.act.t < DIVE.free) return false; // (a dive goes its whole way)
    if (this.low === n || !(n === 1 || n === 2)) { this.low = 0; return true; }
    if (!this.alive || G.state !== 'fight' || this.has('stun') || this.has('stagger') || this.has('down') || this.has('stance') || this.has('tomb') || this.yOff > 0.05 || this.boss) return false;
    if (this.act && !['drink', 'swap'].includes(this.act.kind) && !lowShot(this, this.act) && !this.recovered() && !this.lightDone()) return false;
    if (this.act && !['drink', 'swap'].includes(this.act.kind) && !lowShot(this, this.act)) this.act = null;
    if (((this.rmb || this.aiming) && !lowAims(this)) || this.blocking || ((this.charging || this.prep) && !shoots(this))) return false; if (n === 2 && !shootsFlat(this) && (this.rmb || this.aiming || this.charging || this.prep || lowShot(this, this.act))) return false;
    if (n === 2 && !this.act && this.low === 0 && this.sp > DIVE.run && this.moveDir.lengthSq() > 0.2 && !this.has('root')) return this.dive();
    this.low = n; return true;
  },
  dive() {
    const d = this.moveDir.clone().setY(0).normalize(), to = Math.atan2(d.x, d.z); this.faceYaw = to;
    this.startAct({ kind: 'dodge', dur: DIVE.dur, anim: 'dive', moveMul: 0, f: this, update(dt) { const f = this.f; f.faceYaw = to; f.yaw += wrapAngle(to - f.yaw) * (1 - Math.exp(-dt * 16)); if (!this.down && this.t > 0.2 && f.yOff <= 0.01) { this.down = true; Sfx3(f, 'bodyFall', 0.7); G.fx.dust(f.pos); } }, dash: { dist: DIVE.dist, from: 0, to: DIVE.to, dirVec: d, ease: true } });
    this.low = 2; this.vy = DIVE.up; this.yOff = 0.01; Sfx3(this, 'jump', 0.8); if (this.mvV) this.mvV.set(0, 0, 0); return true;
  },
  // Getting up from the ground takes its time: until you stand you hardly move and cannot jump, whatever got you up (user, 2026-12-27: diving and jumping out of it again and again was faster than running). Only a roll, which costs stamina, brings you up and away at once
  riseStep(dt) {
    const a = this.act; if (this.low === 2) this._rise = 0; else if (this._wasLow === 2) { this._rise = DUCK.up[1] + (this.low ? 0 : DUCK.up[0]); this._half = this.low === 1; } else if (this._rise > 0) { if (this._half && !this.low) { this._half = false; this._rise += DUCK.up[0]; } /* (up to a crouch first, then the rest: once, however often C is pressed) */ if (!isDive(a)) this._rise -= dt; } // (the clock waits for the end of the dive)
    if (a && a.kind === 'dodge' && !isDive(a)) this._rise = 0; this._wasLow = this.low;
  },
  lowCheck() { // (every frame: what stands you up)
    if (!this.low) return; const a = this.act; if (isDive(a) && ['stun', 'stagger', 'down'].some(k => this.has(k))) this.act = null;
    if (!this.alive || G.state !== 'fight' && G.state !== 'roundEnd' || (this.yOff > 0.25 && !isDive(a)) || ((this.rmb || this.aiming) && !lowAims(this)) || this.blocking || ((this.charging || this.prep) && !shoots(this)) || (this.channeling && !(a && a.flames)) || (a && !['drink', 'swap'].includes(a.kind) && !isDive(a) && !lowShot(this, a)) || ['stun', 'stagger', 'down', 'stance', 'tomb'].some(k => this.has(k)) || this.knock.lengthSq() > 9) this.low = 0;
    else if (this.low === 2 && !shootsFlat(this) && (this.aiming || this.charging || this.prep || lowShot(this, a))) this.low = 1;
  }
});
// (what can be hit: bodyshape.js)
// ---- how it looks. First half (before the joints are smoothed): the crouch
const HUNCH = window.HU || { hips: 0.38, back: 0.31 }; // (rad; shared between hip joints and back, or the waist folds in one sharp kink at the belt: user, 2026-12-31, "check waist as well")
// how much of the body is behind a shot while you are low: 0 to 1
function lowAimStep(f, dt) { const a = f.act, on = f._lo > 0 && !f.has('stagger') && (f.aiming || f.charging || f.prep || loading(f) || f._shoulder > 0 || (f._palm || 0) > 0.25 || (lowShot(f, a) && !inTail(a))) ? 1 : 0; f._lowA = f._lo > 0 || f._lowA > 0.01 ? lerp(f._lowA || 0, on, 1 - Math.exp(-dt * (on ? 20 : 9))) : 0; }
function crouchPose(f, dt, J) {
  lowAimStep(f, dt); const aA = f._lowA || 0;
  const to = f.low, v = f._lo, hit = f.act && !['drink', 'swap'].includes(f.act.kind) && !(lowShot(f, f.act) && !(f._lo > 1 && f.low === 1)) && !(isDive(f.act) && !f.low) || f.blocking || f.aiming || f.charging || f.has('stagger');
  if (v !== to) { const half = Math.max(v, to) > 1 + 1e-6 ? 1 : 0, sec = to > v ? (isDive(f.act) ? 0.15 : DUCK.down[half]) : hit ? DUCK.snap : DUCK.up[half], n = v + Math.sign(to - v) * dt / sec; f._lo = to > v ? Math.min(to, n) : Math.max(to, n); }
  const c = f._crouch = (isDive(f.act) ? 0 : 1 - clamp((1 - (f._pf ?? 1)) / 0.9, 0, 1)) * lowSm(f._lo, 0, 1) * (1 - 0.6 * lowSm(f._lo, 1.6, 2)); if (c < 0.002) return; // (a dive goes straight out of the run, not through a crouch)
  const { b, U, LL, LR, KL, KR, go, cs, amp } = J, still = 1 - go;
  // moving: the same stride, but out of bent knees, long and close to the ground; still: the left foot in front, the right knee almost down
  const mL = LL.x * 1.05 - 0.92, mR = LR.x * 1.05 - 0.92, nL = KL.x * 0.85 + 1.42, nR = KR.x * 0.85 + 1.42;
  LL.x = lerp(LL.x, lerp(mL, -1.38, still), c); LR.x = lerp(LR.x, lerp(mR, -0.32, still), c); KL.x = lerp(KL.x, lerp(nL, 1.62, still), c); KR.x = lerp(KR.x, lerp(nR, 1.72, still), c);
  LL.z += 0.1 * c; LR.z -= 0.1 * c;
  const sy = Gait.stand(LL, LR, KL, KR) - 0.01; f._crY = f._crY == null || c < 0.05 ? sy : lerp(f._crY, sy, 1 - Math.exp(-dt * lerp(90, 2.2, go))); b.position.y = lerp(b.position.y, lerp(sy, f._crY - 0.012 * Math.cos(f.walk * 2), go), c); /* (on the move the hips glide along at one height: they went up and down by 5 inches) */ b.rotation.y -= 0.2 * c * still;
  // a slightly hunched back (user, 2026-12-31: "posture is too straight. Need that hunched back slightly"): the hips tip forward about the hip joints and go back a little, so the weight stays over the feet, and the back bends on from there; the head stays up
  { const d = HUNCH.hips * c, y = Human.P.hipY; b.rotation.x += d; b.position.z -= y * Math.sin(d) * 0.8; b.position.y += y * (1 - Math.cos(d)); LL.x -= d; LR.x -= d; }
  U.x += (HUNCH.back * (1 - 0.6 * aA) + 0.04 * cs * amp) * c; U.y += (lerp(-0.12, -0.3, still) - 0.1 * J.sn * amp) * c * (1 - aA); // (the head: Guard.eyes)
  // the shoulders come forward with the back: hands and weapon go along, or the elbows would stick out behind (70 degrees; a shoulder does about 50)
  { const z = 0.42 * Math.sin(HUNCH.back) * c, y = 0.42 * (1 - Math.cos(HUNCH.back)) * c; f.hold.position.z += z * 0.8; f.hold.position.y -= y; if (f._lt) { f._lt[2] += z; f._lt[1] -= y; } }
  if (f.shield && f._lt && !hit) { const L = f._lt, S = [0.24, 1.10, 0.56, 0.42, 0.04]; for (let i = 0; i < 5; i++) L[i] = lerp(L[i], S[i], c); } // (the shield before the left shoulder and the knee, you peer out beside it; a guard is higher and square to the front)
}
// Second half (after it): the whole body goes down on its belly. Its own clock is smooth already, so it is laid over whatever the joints do
const LOWQ = { b: new THREE.Quaternion(), l: new THREE.Quaternion(), t: new THREE.Quaternion(), e: new THREE.Euler(), p: new V3(), q: new V3(), x: new V3(1, 0, 0), y: new V3(0, 1, 0), z: new V3(0, 0, 1) };
// the way of the shot from a place on the body, seen from the body (lying down its front is the ground: the angles used standing do not work there)
function lowDir(f, from, out) { f.body.updateWorldMatrix(true, false); f.body.getWorldQuaternion(LOWQ.iq || (LOWQ.iq = new THREE.Quaternion())).invert(); f.body.worldToLocal(aimSpot(f, out)); out.x -= from[0]; out.y -= from[1]; out.z -= from[2]; return out.normalize(); }
function pronePose(f, dt, J) {
  // down over all fours: the back tips forward out of the crouch while the knees stay bent and take the weight, then the hands, and only then the legs go long. Up the same way back, so the head sinks and rises in one go
  f._pf = isDive(f.act) ? 0.1 : lerp(f._pf ?? 1, 1, 1 - Math.exp(-dt * 8)); const p = f._prone = lowSm(f._lo, f._pf, 2), dk = clamp((1 - f._pf) / 0.9, 0, 1), pl = lerp(lowSm(p, 0.1, 0.9), p, dk); if (p < 0.002) { f._crawl = f._dv = f._dp = f._dpv = 0; f._elb = null; return; }
  const dive = isDive(f.act), Q = LOWQ, { b, H, speed, M } = J, go = f._crawl = lerp(f._crawl || 0, dive ? 0 : clamp(speed / 0.9, 0, 1), 1 - Math.exp(-dt * 7)), fw = J.along < -0.1 ? -1 : 1;
  // the stride: 0.85 m for a full turn. For a bit more than half of it an arm lies still on the ground and goes back under the body, then it lifts and reaches ahead (1 = far ahead, -1 = pulled through)
  f._crT = (f._crT || 0) + dt * speed * 7.4 * fw; const air = f._dv = dive ? Math.min(1, (f._dv || 0) + dt * 10) : Math.max(0, (f._dv || 0) - dt * 5), arm = (o) => { let u = (f._crT / TAU + o) % 1; if (u < 0) u += 1; if (u < 0.55) return [1 - 2 * u / 0.55, 0]; const q = (u - 0.55) / 0.45; return [2 * lowSm(q, 0, 1) - 1, Math.sin(q * Math.PI)]; };
  const [gR, hR] = arm(0), [gL, hL] = arm(0.5), s = Math.cos(f._crT) * go, roll = 0.50 * (s - 0.5 * (1 - go)) * (1 - (dive ? 1 : f._dv || 0)), br = Math.sin(G.time * 1.7 + f.id) * (1 - go);
  // in the air the body tips with the flight, and swings level again over the landing (its own spring: the fall stops from one frame to the next, the body does not)
  { const to = dive ? clamp(-0.075 * (f.vy || 0), -0.4, 0.22) : 0, w9 = 15, x = (f._dp || 0) - to, q = ((f._dpv || 0) + w9 * x) * dt, e = Math.exp(-w9 * dt); f._dp = to + (x + q) * e; f._dpv = ((f._dpv || 0) - w9 * q) * e; }
  // the ground under chest and feet
  // It lies on the slope as it is, along and across (user, 2026-12-31, "check these with up hill and downhill": uphill it hung 15 inches in the air, downhill it was 11 inches in the ground)
  const y = f.yaw, sy = Math.sin(y), cy = Math.cos(y), h0 = groundH(f.pos.x, f.pos.z), flat = Math.abs(f.pos.y - h0) > 0.12, gh = (x, z) => (flat ? 0 : clamp(groundH(f.pos.x + x, f.pos.z + z) - h0, -0.7, 0.7)), hf = gh(sy * 0.8, cy * 0.8), hb = gh(-sy * 0.8, -cy * 0.8), hl = gh(cy * 0.35, -sy * 0.35), hr = gh(-cy * 0.35, sy * 0.35);
  { const e = f._tlP == null || p < 0.03 ? 1 : 1 - Math.exp(-dt * 16), a = Math.atan2(hf - hb, 1.6), c = Math.atan2(hl - hr, 0.7); f._tlP = lerp(f._tlP || 0, a, e); f._tlS = lerp(f._tlS || 0, c, e); } const rise = Math.tan(f._tlP), side = Math.tan(f._tlS), mid = (hf + hb + hl + hr) / 4 / MODEL_S;
  const G0 = Q.g || (Q.g = new THREE.Quaternion()), GI = Q.gi || (Q.gi = new THREE.Quaternion()); G0.setFromUnitVectors(Q.y, Q.q.set(-side, 1, -rise).normalize()); GI.copy(G0).invert(); // (from level ground to this one)
  Q.b.setFromEuler(Q.e.set(1.5 + f._dp, 0, 0)).multiply(Q.t.setFromAxisAngle(Q.y, roll)).multiply(Q.t.setFromAxisAngle(Q.z, 0.1 * s)).premultiply(G0); // (the hip of the leg that is drawn up comes off the ground)
  // on the way: where hips and ankles are now (crouched), seen from the fighter
  const way = p < 0.999 && dk < 0.02, A0 = f._way || (f._way = [new V3(), new V3(), new V3(), new V3(), new V3()]), ank = (leg, bq, bp, o) => { const P = Human.P, k = leg.userData.low.rotation.x; return o.set(0, -P.thigh - P.shin * Math.cos(k), -P.shin * Math.sin(k)).applyQuaternion(leg.quaternion).add(leg.position).applyQuaternion(bq).add(bp); }; if (way) { ank(f.legL, b.quaternion, b.position, A0[0]); ank(f.legR, b.quaternion, b.position, A0[1]); A0[4].set(0, 0.98, 0).applyQuaternion(b.quaternion).add(b.position); }
  const drop = lerp(p, lowSm(p, 0, 0.85), dk); b.quaternion.slerp(Q.b, drop); Q.p.set(0, 0.1 + 0.05 * Math.abs(roll) / 0.36, -0.98).applyQuaternion(G0); Q.p.y += mid; b.position.lerp(Q.p, drop);
  const Rm = (Q.rm || (Q.rm = new THREE.Matrix4())).makeRotationFromQuaternion(Q.b).elements, bx = Q.p.x, by = Q.p.y, bz = Q.p.z, wx = (k) => Rm[k * 4], wy = (k) => Rm[k * 4 + 1], wz = (k) => Rm[k * 4 + 2], gd = wy(2) - rise * wz(2) - side * wx(2);
  const gz = (x, Y, c) => (c + mid + rise * (x * wz(0) + Y * wz(1) + bz) + side * (x * wx(0) + Y * wx(1) + bx) - by - x * wy(0) - Y * wy(1)) / (Math.abs(gd) < 0.3 ? -0.3 : gd); // (how far down from the body the ground is at this place, c above it)
  const up = f.upper, lift = (-0.3 - 0.12 * (f._lowA || 0) + 0.03 * br - 0.05 * Math.abs(Math.sin(f._crT)) * go); Q.t.setFromEuler(Q.e.set(lift, -0.85 * roll, -0.16 * s)); up.quaternion.slerp(Q.t, p);
  f.head.rotation.set(lerp(f.head.rotation.x, -0.98, p), lerp(f.head.rotation.y, 0.12 * s, p), lerp(f.head.rotation.z, 0, p));
  // a knee is drawn up out to the side, then the leg pushes long; one a little drawn up while lying still. The hips roll with it, knee and foot lie on the ground, and the thigh turns out only as far as a hip does (user, 2026-12-31, "look at the prone
  // movement", joints by numbers: it turned out 87 degrees, one foot hung 8 inches up and the other was 4 inches in the floor)
  { const P = Human.P, T9 = P.thigh, C9 = P.shin, gx = wy(0) - rise * wz(0) - side * wx(0), gy = wy(1) - rise * wz(1) - side * wx(1), gl = Math.hypot(gx, gy, gd) || 1, G1 = (Q.g1 || (Q.g1 = new V3())).set(gx / gl, gy / gl, gd / gl), k0 = by - mid - rise * bz - side * bx, hi = (v) => k0 + (v.x * G1.x + v.y * G1.y + v.z * G1.z) * gl, u0 = Q.u0 || (Q.u0 = new V3()), u1 = Q.u1 || (Q.u1 = new V3()), kp = Q.kp || (Q.kp = new V3()), an = Q.an || (Q.an = new V3()), lq = Q.lq || (Q.lq = new THREE.Quaternion());
    for (const [leg, sd, u, i] of [[f.legL, 1, 0.5 + 0.5 * gR, 0], [f.legR, -1, 0.5 + 0.5 * gL, 1]]) {
      const w = lerp(sd < 0 ? 0.5 : 0.06, u, go) * (1 - 0.95 * air), out = 0.12 + 1.0 * w, on = (1 - air); let kn = 0.04 + 1.6 * w;
      lq.setFromAxisAngle(Q.z, sd * out); u0.set(0, -1, 0).applyQuaternion(lq); const s0 = u0.dot(G1), h = hi(kp.copy(leg.position).addScaledVector(u0, T9)), s1 = clamp(s0 - (h - 0.075) / (T9 * gl) * on, -0.55, 0.55); u1.copy(u0).addScaledVector(G1, -s0).normalize().multiplyScalar(Math.sqrt(1 - s1 * s1)).addScaledVector(G1, s1); lq.premultiply(Q.t.setFromUnitVectors(u0, u1)); kp.copy(leg.position).addScaledVector(u1, T9);
      const foot = (t9, k9) => { an.set(0, -Math.cos(k9), -Math.sin(k9)).applyAxisAngle(Q.y, sd * t9).applyQuaternion(lq).multiplyScalar(C9).add(kp); return hi(an); }; // (how high the ankle is with the thigh turned out by t9 and the knee bent by k9)
      let a = 0.35, c = 1.12; for (let n = 0; n < 9; n++) { const m = (a + c) / 2; if (foot(m, kn) > 0.085) a = m; else c = m; } const tu = lerp(0.35, lerp(0.8, (a + c) / 2, lowSm(kn, 0.25, 0.65)), on); if (on > 0.5 && foot(tu, kn) > 0.17) { let a = 0.04, c = kn; for (let n = 0; n < 8; n++) { const m = (a + c) / 2; if (foot(tu, m) > 0.17) c = m; else a = m; } kn = lerp(kn, a, (on - 0.5) * 2); }
      if (way) { foot(tu, kn); A0[2 + i].copy(an).applyQuaternion(Q.b).add(Q.p); } /* (where this ankle will lie) */ Q.l.copy(lq).multiply(Q.t.setFromAxisAngle(Q.y, sd * tu)); leg.quaternion.slerp(Q.l, pl); const lo = leg.userData.low.rotation; lo.x = lerp(lo.x, kn, pl); (f._pft || (f._pft = [0, 0]))[i] = lerp(0.80, 0.15, lowSm(w, 0.1, 0.8)); // (lying, the foot is stretched out; drawn up it lies on its inner edge: footlock.js)
    } }
  // on the way down (and up) whatever is lowest touches the ground: first the knee, then the hands, then the chest; nobody hangs in the air
  if (way) { // the hips sink evenly and the feet slide back over the ground to where they come to lie; the body is not lifted over straight legs any more (it hopped by a foot. 2026-12-31)
    const h1 = Q.q.set(0, 0.98, 0).applyQuaternion(Q.b).add(Q.p).y, hw = lerp(A0[4].y, h1, lowSm(p, 0, 1)), S = f.group.scale.y; b.position.y += hw - Q.q.set(0, 0.98, 0).applyQuaternion(b.quaternion).add(b.position).y;
    f.group.updateMatrixWorld(true); const low = f.upper.localToWorld(Q.q.set(0, 0.42, 0)), over = (low.y - (flat ? h0 : groundH(low.x, low.z))) / S - 0.16; if (over < 0) { b.position.y -= over; f.group.updateMatrixWorld(true); }
    if (typeof FootLock !== 'undefined' && FootLock.legTo) for (let turn = 0; turn < 2; turn++) { [f.legL, f.legR].forEach((leg, i) => { const u = lowSm(p, i ? 0.02 : 0.10, i ? 0.80 : 0.92), t9 = Q.w9 || (Q.w9 = new V3()); t9.lerpVectors(A0[i], A0[2 + i], u); t9.y += 0.05 * Math.sin(Math.PI * u); FootLock.legTo(f, leg, f.group.localToWorld(t9)); });
      if (turn) break; f.group.updateMatrixWorld(true); let dip = 0; for (const l of [f.legL, f.legR]) { const k = l.userData.low.getWorldPosition(Q.q); dip = Math.max(dip, 0.065 - (k.y - (flat ? h0 : groundH(k.x, k.z))) / S); } f._dip = lerp(f._dip || 0, Math.max(0, dip), 1 - Math.exp(-dt * 22)); if (f._dip < 0.002) break; b.position.y += Math.min(f._dip, 0.2); f.group.updateMatrixWorld(true); } // (nor does a knee go into the ground)
  } else if (p < 0.999) {
    f.group.updateMatrixWorld(true); const y0 = f.group.position.y, S = f.group.scale.y; const ov = (v, r) => v.y - r * S - (flat ? 0 : clamp(groundH(v.x, v.z) - h0, -0.7, 0.7)); let m = 9; for (const l of [f.legL, f.legR]) m = Math.min(m, ov(l.userData.foot.getWorldPosition(Q.q), 0.085), ov(l.userData.low.getWorldPosition(Q.q), 0.075));
    m = Math.min(m, ov(b.localToWorld(Q.q.set(0, 0.98, 0)), 0.14), ov(up.localToWorld(Q.q.set(0, 0.42, 0)), 0.17)) - y0; const w = lowSm(p, 0, 0.12) * (1 - lowSm(p, 0.88, 1)); b.position.y -= clamp(m / S, -0.4, 0.5) * w;
  }
  // hands and elbows lie on the ground: one arm reaches ahead while the other, planted, pulls the body past it (user, 2026-12-25: "that needs work, how the weapons are being held")
  const dn = 0.55 * Math.sin(Math.PI * clamp(p, 0, 1)), hp = p, sh = (arm) => { Q.q.copy(arm.position); Q.q.y -= WAIST; Q.q.applyQuaternion(up.quaternion); return [Q.q.x, Q.q.y + WAIST, Q.q.z]; };
  const hand = (sd, arm, g, h, rest) => { const o = sh(arm), Y = o[1] + lerp(rest, 0.35 + 0.2 * g, go), x = sd * lerp(0.2, 0.25, go), P = [x, Y, gz(x, Y, 0.06 + 0.09 * h * go)], ex = sd * 0.42, eY = o[1] + 0.40 * (Y - o[1]);
    const A = [sd * 0.17, o[1] + 0.5, o[2] + 0.06], T = P.map((v, n) => lerp(v, A[n], air)); T[1] -= dn * 0.45; T[2] += dn; return { hand: T, elbow: [ex, eY, gz(ex, eY, -0.12)] }; };
  const aR = hand(-1, f.armR, gR, hR, 0.34), aL = hand(1, f.armL, gL, hL, 0.26), R = aR.hand, Lh = aL.hand, mix = (a, c) => a.map((v, n) => lerp(v, c[n], hp)); f._elb = { R: aR.elbow, L: aL.elbow };
  // a thing lying in the hand: its length along `d` (body space), its local y toward `y`
  const lay = (d, y) => { Q.p.set(d[0], d[1], d[2]).normalize(); Q.q.set(y[0], y[1], y[2]).addScaledVector(Q.p, -(y[0] * Q.p.x + y[1] * Q.p.y + y[2] * Q.p.z)).normalize(); (Q.r || (Q.r = new V3())).crossVectors(Q.q, Q.p); return Q.l.setFromRotationMatrix((Q.m || (Q.m = new THREE.Matrix4())).makeBasis(Q.r, Q.q, Q.p)); };
  // shooting: the chest up on the elbows, the gun or the staff at the right shoulder along the line of the shot, both hands on it
  const pa = lowSm(f._lowA || 0, 0, 1) * hp, axe = f.wid === 'hatchet' && f.aiming, hurl = !!f.act && !!(TOSS[f.act.anim] || isThrow(f.act.anim)) || axe, sw = f.act && f.act.events && f.act.events.length ? clamp(f.act.t / Math.max(0.05, f.act.events[0].at), 0, 1.6) : axe ? 0.55 : 0, S0 = sh(f.armR); let aimD = null, aimU = null, handR = null;
  if (pa > 0.004) { aimD = lowDir(f, S0, Q.ad || (Q.ad = new V3())); aimU = (Q.au || (Q.au = new V3())).set(0, 1, 0).applyQuaternion(Q.iq || (Q.iq = new THREE.Quaternion())); f._elb = { R: [S0[0] - 0.16, S0[1] + 0.16, gz(S0[0] - 0.16, S0[1] + 0.16, 0.04)], L: [0.12, S0[1] + 0.34, gz(0.12, S0[1] + 0.34, 0.04)] };
    { const len = f.gun ? 1.45 : 1.1, G9 = Q.g9 || (Q.g9 = new V3()); G9.set(wy(0) - rise * wz(0) - side * wx(0), wy(1) - rise * wz(1) - side * wx(1), gd); const g2 = G9.length() || 1, hgt = (x, y, z) => by - mid - rise * bz - side * bx + x * G9.x + y * G9.y + z * G9.z, tip = hgt(S0[0] + aimD.x * len, S0[1] + aimD.y * len, S0[2] + aimD.z * len); if (tip < 0.09) aimD.addScaledVector(G9, (0.09 - tip) / (len * g2 * g2)).normalize(); } // (the barrel lies on the hill, it does not go into it)
    if (hurl) { const v = clamp(sw, 0, 1), k = v < 0.55 ? lowSm(v, 0, 0.55) : 1 - lowSm(v, 0.55, 1), fw = v < 0.55 ? -0.10 * k : lerp(0.48, -0.10, k), u9 = 0.10 + 0.26 * k; handR = [S0[0] + aimD.x * fw + aimU.x * u9, S0[1] + aimD.y * fw + aimU.y * u9, S0[2] + aimD.z * fw + aimU.z * u9]; } }
  if (f.twohand) {
    const g = f.grips || [0.2, -0.2], at = (z) => { Q.p.set(0, 0, z).applyQuaternion(H.quaternion).add(H.position); return [Q.p.x, Q.p.y, Q.p.z]; }, r0 = at(g[0]), l0 = at(g[1]);
    if (f.gun) { // lying still the gun is ready: butt in the shoulder, barrel ahead, a little lower than for aiming. Crawling it is carried in the right hand along the forearm, the muzzle ahead, and the left arm is free to pull (user, 2026-12-31: "improve the
      // animation when prone with the musket". It lay across both arms, stood on end while crawling, and had to turn by 90 degrees for every shot)
      const iq = (Q.iq2 || (Q.iq2 = new THREE.Quaternion())).copy(Q.b).invert(), ax = (o, x, y, z) => o.set(x, y, z).applyQuaternion(G0).applyQuaternion(iq), F9 = ax(Q.f9 || (Q.f9 = new V3()), 0, 0, 1), U9 = ax(Q.u9 || (Q.u9 = new V3()), 0, 1, 0), L9 = ax(Q.l9 || (Q.l9 = new V3()), 1, 0, 0), SR = sh(f.armR), cw = f._cw9 = lerp(f._cw9 ?? 0, go > 0.35 && !(f._lowA > 0.3) ? 1 : 0, 1 - Math.exp(-dt * 8)), q9 = Q.q9 || (Q.q9 = new THREE.Quaternion()), dr = Q.d9 || (Q.d9 = new V3());
      dr.copy(F9).addScaledVector(L9, 0.05).addScaledVector(U9, -0.045 + 0.012 * br).normalize(); q9.copy(lay([dr.x, dr.y, dr.z], [U9.x, U9.y, U9.z])); const p9 = [0, 1, 2].map(n => SR[n] + [L9.x, L9.y, L9.z][n] * 0.05 + [U9.x, U9.y, U9.z][n] * -0.055 + [dr.x, dr.y, dr.z][n] * STOCK);
      dr.copy(F9).addScaledVector(L9, 0.10 + 0.05 * s).addScaledVector(U9, 0.10 - 0.06 * hR).normalize(); const z9 = 0.20, c9 = [0, 1, 2].map(n => R[n] + [U9.x, U9.y, U9.z][n] * 0.045 - [dr.x, dr.y, dr.z][n] * z9); q9.slerp(lay([dr.x, dr.y, dr.z], [U9.x, U9.y, U9.z]), cw); H.quaternion.slerp(q9, hp); H.position.lerp(Q.p.set(...p9.map((v, n) => lerp(v, c9[n], cw))), hp);
      f._elb = { R: [SR[0] - 0.15, SR[1] + 0.12, gz(SR[0] - 0.15, SR[1] + 0.12, 0.04)].map((v, n) => lerp(v, aR.elbow[n], cw)), L: [0.13, SR[1] + 0.32, gz(0.13, SR[1] + 0.32, 0.04)].map((v, n) => lerp(v, aL.elbow[n], cw)) };
      f.gripAt = lerp(GUN_GRIP[0], z9, cw); f.gripL = GUN_GRIP[1];
    } else { // everything else long goes on the back, slanting past the head, so both hands are free
      const len = f.tipMark && f.tipMark.position ? Math.max(0.4, Math.min(1.9, Math.abs(f.tipMark.position.z) || 1)) : 1, dir = Q.t.setFromEuler(Q.e.set(-Math.PI / 2 + 0.1, 0, 0)).premultiply(Q.l.setFromAxisAngle(Q.z, 0.62));
      Q.q.set(0.16, 1.26 - Math.min(0.5, len * 0.32) - WAIST, -0.24).applyQuaternion(up.quaternion); const mx = Q.q.x, my = Q.q.y + WAIST, mz = Q.q.z; H.quaternion.slerp(Q.b.copy(up.quaternion).multiply(dir), hp); H.position.lerp(Q.p.set(mx, my, mz), hp);
    }
    if (pa > 0.004 && !hurl) { // (into the shoulder; the shot pushes it back)
      const kc = f.gun ? (f._gunUp ? f._gunUp.kick : 0) : (f._kick || 0) * 0.6, pl9 = f.gun ? 0 : f._staffSw || 0, fw = f.gun ? STOCK - 0.11 * kc : 0.30 - 0.12 * kc - 0.16 * pl9, dn9 = f.gun ? -0.01 : -0.05 + 0.10 * pl9, sx = f.gun ? 0.05 : -0.03, q = lay([aimD.x + aimU.x * 0.16 * (f.gun ? kc : 0), aimD.y + aimU.y * 0.16 * (f.gun ? kc : 0), aimD.z + aimU.z * 0.16 * (f.gun ? kc : 0)], [aimU.x, aimU.y, aimU.z]), F9k = (Q.fk || (Q.fk = new V3())).set(0, 0, 1).applyQuaternion(G0); H.quaternion.slerp(q, pa);
      H.position.lerp(Q.p.set(S0[0] + sx + aimD.x * fw + aimU.x * dn9, S0[1] + aimD.y * fw + aimU.y * dn9, S0[2] + aimD.z * fw + aimU.z * dn9), pa); if (f.gun) { f.gripAt = lerp(f.gripAt, GUN_GRIP[0], pa); up.quaternion.multiply(Q.t.setFromAxisAngle(Q.x, -0.09 * kc)); f.head.rotation.x -= 0.09 * kc; b.position.addScaledVector(F9k, -0.045 * kc); /* (lying the whole body takes the blow: it is pushed back a hand's breadth and the barrel jumps) */ } }
    const cwL = f.gun ? lowSm(f._cw9 || 0, 0.02, 0.9) * (1 - pa) : 0; if (f.gun && !hurl) { const l1 = at(f.gripL); f.free = { R: null, L: cwL > 0.01 ? l1.map((v, n) => lerp(v, Lh[n], cwL * hp)) : null }; gunHands(f, true, lerp(f._mgun ? clamp(f._mgun.w, 0, 1) : 0, 1, hp)); }
    const fr = hurl ? 1 : 1 - pa, mx = (a, c) => a.map((v, n) => lerp(v, c[n], hp * fr)); if (!f.gun || hurl) f.free = !hurl && pa > 0.8 ? { R: null, L: null } : { R: hurl && handR ? R.map((v, n) => lerp(v, handR[n], pa)) : mx(r0, R), L: mx(l0, Lh) }; if (f.gun) { { const on = !hurl && loading(f) ? 1 : 0, l9 = f._ldP = lerp(f._ldP || 0, on, 1 - Math.exp(-dt * (on ? 11 : 9))); if (l9 > 0.01) { f.head.rotation.x += 0.34 * l9 * hp; f.head.rotation.y -= 0.18 * l9 * hp; } } /* (the eyes go down to the breech) */ if (hurl) gunHands(f, false, 1);
      if (!hurl && loading(f)) { f._pouch = [S0[0] - 0.13, S0[1] - 0.12, gz(S0[0] - 0.13, S0[1] - 0.12, 0.09)]; f.free = { R: breechHand(f, loadClock(f)), L: null }; f._elb.R = [S0[0] - 0.36, S0[1] + 0.02, gz(S0[0] - 0.36, S0[1] + 0.02, -0.10)]; } /* (loading while you lie: the same from above, the pouch at the side) */ }
  } else if (M && handR) { // a thrown axe: up beside the head and forward along the line
    const back = sw < 0.55 ? 1 : 1 - lowSm(sw, 0.55, 1), q = lay([aimD.x * (1 - back) + aimU.x * (0.3 + back), aimD.y * (1 - back) + aimU.y * (0.3 + back), aimD.z * (1 - back) + aimU.z * (0.3 + back)], [aimD.x, aimD.y, aimD.z]); H.quaternion.slerp(q, hp); H.position.lerp(Q.p.set(handR[0], handR[1], handR[2]), hp); const L = f._lh; for (let n = 0; n < 3; n++) L[n] = lerp(L[n], Lh[n], hp);
  } else if (M) { // a sword or an axe lies flat along the ground, pointing ahead and a little out; the shield slants over the other arm
    const tx = R[0] - 0.3, tY = R[1] + 0.74, q = lay([tx - R[0], tY - R[1], gz(tx, tY, 0.05) - R[2] - 0.02], [-1, 0, 0]); H.quaternion.slerp(q, hp); H.position.lerp(Q.p.set(R[0], R[1], R[2]), hp);
    const L = f._lh; for (let n = 0; n < 3; n++) L[n] = lerp(L[n], Lh[n], hp); L[3] = lerp(L[3], 0.12, hp); L[4] = lerp(L[4], 2.35, hp);
  } else { const kR = f.armR.quaternion.clone(), kL = f.armL.quaternion.clone(), eR = f.armR.userData.low.rotation.x, eL = f.armL.userData.low.rotation.x; f.armTo(f.armR, R[0], R[1], R[2]); f.armTo(f.armL, Lh[0], Lh[1], Lh[2]); f.armR.quaternion.copy(kR.slerp(f.armR.quaternion, hp)); f.armL.quaternion.copy(kL.slerp(f.armL.quaternion, hp)); f.armR.userData.low.rotation.x = lerp(eR, f.armR.userData.low.rotation.x, hp); f.armL.userData.low.rotation.x = lerp(eL, f.armL.userData.low.rotation.x, hp); }
}
