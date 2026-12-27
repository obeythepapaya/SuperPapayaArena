'use strict';
// ================= crouching and lying down =================
// C crouches, Z goes flat on the ground; the same key again stands up, C out of lying = only crouched. You are slower, quieter and a smaller target.
// Lying down, a roll to the left or right goes flat along the ground and you stay lying (user, 2026-12-24); a roll forward or back brings you onto your feet.
// Anything you fight with (a blow, a skill, a block, aiming, a jump) stands you up at once and goes off right away. A stagger puts you on your feet too.
// (timing after watching how people do it in action games: down in half a second, up in less; the steps of a crouch are wide and low, a crawl goes elbow and knee)
const DUCK = {
  speed: [1, 0.5, 0.22], turn: [1, 0.8, 0.4], loud: [1, 0.35, 0.5], cam: [0, 0.45, 0.72], back: [0, 0.2, 0.9], chest: [1.35, 0.9, 0.24],
  top: [1.82, 1.02, 0.2], melee: [0, 1.2, 0.85], // (how high the body reaches; for a blade someone lying counts as a bit higher, or a level cut could never reach them)
  down: [0.24, 0.34], up: [0.2, 0.4], rise: 0.12, snap: 0.07 // (s for each half of the way: standing <-> crouched <-> lying; snap = a blow out of it; rise = how fast you still move while you get up from lying)
};
// Z while you run: a dive forward that lands flat on the belly (user, 2026-12-25). It gets you down fast; it does not dodge anything. Diving, crouching and lying down never take stamina (user, 2026-12-26), only a roll does
const DIVE = { dur: 0.72, free: 0.62, dist: 3.9, to: 0.6, up: 4.7, run: 3.6 }, isDive = (a) => !!a && a.anim === 'dive';
const FLAT = { cost: 30, dur: 0.64, safe: 0.64, free: 0.5, dist: 2.5, to: 0.56 }, flatRoll = (a) => !!a && a.anim === 'flatroll';
const lowSm = (x, a, b) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
Object.assign(Fighter.prototype, {
  low: 0, _lo: 0, _rise: 0, _wasLow: 0,
  goLow(n) { // n: 1 = the crouch key, 2 = the prone key
    if (isDive(this.act) && this.act.t < DIVE.free) return false; // (a dive goes its whole way)
    if (this.low === n || !(n === 1 || n === 2)) { this.low = 0; return true; }
    if (!this.alive || G.state !== 'fight' || this.has('stun') || this.has('stagger') || this.has('down') || this.has('stance') || this.has('tomb') || this.yOff > 0.05 || this.boss) return false;
    if (this.act && !['drink', 'swap'].includes(this.act.kind) && !this.recovered() && !this.lightDone()) return false;
    if (this.act && !['drink', 'swap'].includes(this.act.kind)) this.act = null;
    if (this.rmb || this.blocking || this.aiming || this.charging || this.prep) return false;
    if (n === 2 && !this.act && this.low === 0 && this.sp > DIVE.run && this.moveDir.lengthSq() > 0.2 && !this.has('root')) return this.dive();
    this.low = n; return true;
  },
  dive() {
    const d = this.moveDir.clone().setY(0).normalize(), to = Math.atan2(d.x, d.z); this.faceYaw = to;
    this.startAct({ kind: 'dodge', dur: DIVE.dur, anim: 'dive', moveMul: 0, f: this, update(dt) { const f = this.f; f.faceYaw = to; f.yaw += wrapAngle(to - f.yaw) * (1 - Math.exp(-dt * 16)); if (!this.down && this.t > 0.2 && f.yOff <= 0.01) { this.down = true; Sfx3(f, 'bodyFall', 0.7); G.fx.dust(f.pos); } }, dash: { dist: DIVE.dist, from: 0, to: DIVE.to, dirVec: d, ease: true } });
    this.low = 2; this.vy = DIVE.up; this.yOff = 0.01; Sfx3(this, 'jump', 0.8); if (this.mvV) this.mvV.set(0, 0, 0); return true;
  },
  flatDodge(dir) { // -> true = it was one. Left and right are meant as you look, whichever way the body lies just now
    if (this.low !== 2 || this._lo < 1.6) return false; const look = Math.atan2(this.aimDir.x, this.aimDir.z), way = Math.atan2(dir.x, dir.z), off = wrapAngle(way - look); if (dir.lengthSq() < 0.01 || Math.abs(Math.sin(off)) < 0.6) return false;
    if (this.act && !['swap', 'drink'].includes(this.act.kind) && (!this.recovered() || (this.act.kind === 'dodge' && this.act.t < (flatRoll(this.act) ? FLAT.to : ROLL.to)))) return false;
    const l = way + Math.PI / 2, r = way - Math.PI / 2, near = (x) => Math.abs(wrapAngle(x - this.yaw)) + 0.3 * Math.abs(wrapAngle(x - look)), to = wrapAngle(near(l) < near(r) ? l : r); // (the body turns until it lies across the way it rolls)
    this.payRoll(FLAT.cost); this.faceYaw = to;
    this.startAct({ kind: 'dodge', dur: FLAT.dur, anim: 'flatroll', moveMul: 0, iframes: [0, FLAT.safe], update(dt) { this.f.faceYaw = to; this.f.yaw += wrapAngle(to - this.f.yaw) * (1 - Math.exp(-dt * 12)); }, f: this, dash: { dist: FLAT.dist, from: 0, to: FLAT.to, dirVec: new V3(dir.x, 0, dir.z).normalize(), ease: true } });
    if (this.mvV) this.mvV.set(0, 0, 0); Sfx3(this, 'roll', 0.6); Tree.dodge(this); return true;
  },
  // Getting up from the ground takes its time: until you stand you hardly move and cannot jump, whatever got you up (user, 2026-12-27: diving and jumping out of it again and again was faster than running). Only a roll, which costs stamina, brings you up and away at once
  riseStep(dt) {
    const a = this.act; if (this.low === 2) this._rise = 0; else if (this._wasLow === 2) { this._rise = DUCK.up[1] + (this.low ? 0 : DUCK.up[0]); this._half = this.low === 1; } else if (this._rise > 0) { if (this._half && !this.low) { this._half = false; this._rise += DUCK.up[0]; } /* (up to a crouch first, then the rest: once, however often C is pressed) */ if (!isDive(a)) this._rise -= dt; } // (the clock waits for the end of the dive)
    if (a && a.kind === 'dodge' && !isDive(a)) this._rise = 0; this._wasLow = this.low;
  },
  lowCheck() { // (every frame: what stands you up)
    if (!this.low) return; const a = this.act; if (isDive(a) && ['stun', 'stagger', 'down'].some(k => this.has(k))) this.act = null;
    if (!this.alive || G.state !== 'fight' && G.state !== 'roundEnd' || (this.yOff > 0.25 && !isDive(a)) || this.rmb || this.blocking || this.aiming || this.charging || this.prep || this.channeling || (a && !['drink', 'swap'].includes(a.kind) && !flatRoll(a) && !isDive(a)) || ['stun', 'stagger', 'down', 'stance', 'tomb'].some(k => this.has(k)) || this.knock.lengthSq() > 9) this.low = 0;
  }
});
// (what can be hit: bodyshape.js)
// ---- how it looks. First half (before the joints are smoothed): the crouch
function crouchPose(f, dt, J) {
  const to = f.low, v = f._lo, hit = f.act && !['drink', 'swap'].includes(f.act.kind) && !(isDive(f.act) && !f.low) || f.blocking || f.aiming || f.charging || f.has('stagger');
  if (v !== to) { const half = Math.max(v, to) > 1 + 1e-6 ? 1 : 0, sec = to > v ? (isDive(f.act) ? 0.15 : DUCK.down[half]) : hit ? DUCK.snap : DUCK.up[half], n = v + Math.sign(to - v) * dt / sec; f._lo = to > v ? Math.min(to, n) : Math.max(to, n); }
  const c = f._crouch = (isDive(f.act) ? 0 : 1 - clamp((1 - (f._pf ?? 1)) / 0.9, 0, 1)) * lowSm(f._lo, 0, 1) * (1 - 0.6 * lowSm(f._lo, 1.6, 2)); if (c < 0.002) return; // (a dive goes straight out of the run, not through a crouch)
  const { b, U, LL, LR, KL, KR, go, cs, amp } = J, still = 1 - go;
  // moving: the same stride, but out of bent knees, long and close to the ground; still: the left foot in front, the right knee almost down
  const mL = LL.x * 1.05 - 0.92, mR = LR.x * 1.05 - 0.92, nL = KL.x * 0.85 + 1.42, nR = KR.x * 0.85 + 1.42;
  LL.x = lerp(LL.x, lerp(mL, -1.38, still), c); LR.x = lerp(LR.x, lerp(mR, -0.32, still), c); KL.x = lerp(KL.x, lerp(nL, 1.62, still), c); KR.x = lerp(KR.x, lerp(nR, 1.72, still), c);
  LL.z += 0.1 * c; LR.z -= 0.1 * c;
  b.position.y = lerp(b.position.y, Gait.stand(LL, LR, KL, KR) - 0.01, c); b.rotation.x += 0.1 * c; b.rotation.y -= 0.2 * c * still;
  U.x += (0.3 + 0.04 * cs * amp) * c; U.y += (-0.3 - 0.1 * J.sn * amp) * c; // (the head: Guard.eyes)
  if (f.shield && f._lt && !hit) { const L = f._lt, S = [0.24, 1.14, 0.44, 0.42, 0.04]; for (let i = 0; i < 5; i++) L[i] = lerp(L[i], S[i], c); } // (the shield before the left shoulder and the knee, you peer out beside it; a guard is higher and square to the front)
}
// Second half (after it): the whole body goes down on its belly. Its own clock is smooth already, so it is laid over whatever the joints do
const LOWQ = { b: new THREE.Quaternion(), l: new THREE.Quaternion(), t: new THREE.Quaternion(), e: new THREE.Euler(), p: new V3(), q: new V3(), x: new V3(1, 0, 0), y: new V3(0, 1, 0), z: new V3(0, 0, 1) };
function pronePose(f, dt, J) {
  // down over all fours: the back tips forward out of the crouch while the knees stay bent and take the weight, then the hands, and only then the legs go long. Up the same way back, so the head sinks and rises in one go
  f._pf = isDive(f.act) ? 0.1 : lerp(f._pf ?? 1, 1, 1 - Math.exp(-dt * 8)); const p = f._prone = lowSm(f._lo, f._pf, 2), dk = clamp((1 - f._pf) / 0.9, 0, 1), pl = lerp(lowSm(p, 0.4, 1), p, dk); if (p < 0.002) { f._crawl = f._dv = f._dp = f._dpv = 0; f._elb = null; return; }
  const ra = flatRoll(f.act) && f.act.t < FLAT.to ? f.act : null; f._flat = ra ? Math.min(1, (f._flat || 0) + dt * 9) : Math.max(0, (f._flat || 0) - dt * 6);
  const dive = isDive(f.act), Q = LOWQ, { b, H, speed, M } = J, go = f._crawl = lerp(f._crawl || 0, ra || dive ? 0 : clamp(speed / 0.9, 0, 1), 1 - Math.exp(-dt * 7)), fw = J.along < -0.1 ? -1 : 1;
  // the stride: 0.85 m for a full turn. For a bit more than half of it an arm lies still on the ground and goes back under the body, then it lifts and reaches ahead (1 = far ahead, -1 = pulled through)
  f._crT = (f._crT || 0) + dt * speed * 7.4 * fw; const air = f._dv = dive ? Math.min(1, (f._dv || 0) + dt * 10) : Math.max(0, (f._dv || 0) - dt * 5), arm = (o) => { let u = (f._crT / TAU + o) % 1; if (u < 0) u += 1; if (u < 0.55) return [1 - 2 * u / 0.55, 0]; const q = (u - 0.55) / 0.45; return [2 * lowSm(q, 0, 1) - 1, Math.sin(q * Math.PI)]; };
  const [gR, hR] = arm(0), [gL, hL] = arm(0.5), s = Math.cos(f._crT) * go, br = Math.sin(G.time * 1.7 + f.id) * (1 - go);
  // in the air the body tips with the flight, and swings level again over the landing (its own spring: the fall stops from one frame to the next, the body does not)
  { const to = dive ? clamp(-0.075 * (f.vy || 0), -0.4, 0.22) : 0, w9 = 15, x = (f._dp || 0) - to, q = ((f._dpv || 0) + w9 * x) * dt, e = Math.exp(-w9 * dt); f._dp = to + (x + q) * e; f._dpv = ((f._dpv || 0) - w9 * q) * e; }
  // the ground under chest and feet
  const y = f.yaw, sx = Math.sin(y) * 0.8, sz = Math.cos(y) * 0.8, h0 = groundH(f.pos.x, f.pos.z), flat = Math.abs(f.pos.y - h0) > 0.12, hf = flat ? 0 : clamp(groundH(f.pos.x + sx, f.pos.z + sz) - h0, -0.6, 0.6), hb = flat ? 0 : clamp(groundH(f.pos.x - sx, f.pos.z - sz) - h0, -0.6, 0.6), tilt = Math.atan2(hf - hb, 1.6);
  const fl = lowSm(f._flat, 0, 1); Q.b.setFromEuler(Q.e.set(lerp(1.5, 1.58, fl) - tilt + f._dp, 0, 0)).multiply(Q.t.setFromAxisAngle(Q.y, 0.2 * s)).multiply(Q.t.setFromAxisAngle(Q.z, 0.1 * s)); // (hips roll and swing from side to side)
  const drop = lerp(p, lowSm(p, 0, 0.85), dk); b.quaternion.slerp(Q.b, drop); Q.p.set(0, 0.1 + (hf + hb) / 2 / MODEL_S, -0.98); b.position.lerp(Q.p, drop);
  const ay = Q.q.set(0, 1, 0).applyQuaternion(Q.b).y, ayz = Q.q.z, az = Q.q.set(0, 0, 1).applyQuaternion(Q.b).y, ax = Q.q.set(1, 0, 0).applyQuaternion(Q.b).y, by = Q.p.y, mid = (hf + hb) / 2 / MODEL_S, rise = Math.tan(tilt);
  const gz = (x, Y, c) => (c + mid + rise * (Y * ayz - 0.98) - by - Y * ay - x * ax) / (Math.abs(az) < 0.3 ? -0.3 : az); // (how far down from the body the ground is at this place, c above it)
  const up = f.upper, lift = lerp(-0.3 + 0.03 * br - 0.05 * Math.abs(Math.sin(f._crT)) * go, 0.03, fl); Q.t.setFromEuler(Q.e.set(lift, -0.16 * s, -0.16 * s)); up.quaternion.slerp(Q.t, p);
  f.head.rotation.set(lerp(f.head.rotation.x, lerp(-0.98, -0.05, fl), p), lerp(f.head.rotation.y, 0.12 * s, p), lerp(f.head.rotation.z, 0, p));
  // a knee is drawn up out to the side, then the leg pushes long; one a little drawn up while lying still
  for (const [leg, side, u] of [[f.legL, 1, 0.5 + 0.5 * gR], [f.legR, -1, 0.5 + 0.5 * gL]]) {
    const w = lerp(side < 0 ? 0.55 : 0.06, u, go) * (1 - 0.9 * f._flat) * (1 - 0.95 * air), out = 0.14 + 0.85 * w; // Rz(out) after a turn about its own length, so that the knee folds along the ground and not up into the air
    Q.l.setFromAxisAngle(Q.z, side * out).multiply(Q.t.setFromAxisAngle(Q.y, side * lerp(0.35, 1.5, lowSm(w, 0, 0.45)))).premultiply(Q.t.setFromAxisAngle(Q.x, -0.04)); leg.quaternion.slerp(Q.l, pl);
    const lo = leg.userData.low.rotation; lo.x = lerp(lo.x, 0.04 + 1.4 * w, pl);
  }
  // on the way down (and up) whatever is lowest touches the ground: first the knee, then the hands, then the chest; nobody hangs in the air
  if (p < 0.999) {
    f.group.updateMatrixWorld(true); const y0 = f.group.position.y, S = MODEL_S; let m = 9; for (const l of [f.legL, f.legR]) m = Math.min(m, l.userData.foot.getWorldPosition(Q.q).y - 0.085 * S, l.userData.low.getWorldPosition(Q.q).y - 0.075 * S);
    m = Math.min(m, b.localToWorld(Q.q.set(0, 0.98, 0)).y - 0.14 * S, up.localToWorld(Q.q.set(0, 0.42, 0)).y - 0.17 * S) - y0; const w = lowSm(p, 0, 0.12) * (1 - lowSm(p, 0.88, 1)); b.position.y -= clamp(m / S, -0.4, 0.5) * w;
  }
  // hands and elbows lie on the ground: one arm reaches ahead while the other, planted, pulls the body past it (user, 2026-12-25: "that needs work, how the weapons are being held")
  const dn = 0.55 * Math.sin(Math.PI * clamp(p, 0, 1)), hp = p, sh = (arm) => { Q.q.copy(arm.position); Q.q.y -= WAIST; Q.q.applyQuaternion(up.quaternion); return [Q.q.x, Q.q.y + WAIST, Q.q.z]; };
  const hand = (sd, arm, g, h, rest) => { const o = sh(arm), Y = o[1] + lerp(rest, 0.3 + 0.2 * g, go), x = sd * lerp(0.2, 0.25, go), P = [x, Y, gz(x, Y, 0.06 + 0.09 * h * go)], ex = sd * 0.5, eY = o[1] + 0.45 * (Y - o[1]);
    const A = [sd * 0.17, o[1] + 0.5, o[2] + 0.06], T = P.map((v, n) => lerp(v, A[n], air)); T[1] -= dn * 0.45; T[2] += dn; return { hand: T, elbow: [ex, eY, gz(ex, eY, 0.05)] }; };
  const aR = hand(-1, f.armR, gR, hR, 0.34), aL = hand(1, f.armL, gL, hL, 0.26), R = aR.hand, Lh = aL.hand, mix = (a, c) => a.map((v, n) => lerp(v, c[n], hp)); f._elb = { R: aR.elbow, L: aL.elbow };
  // a thing lying in the hand: its length along `d` (body space), its local y toward `y`
  const lay = (d, y) => { Q.p.set(d[0], d[1], d[2]).normalize(); Q.q.set(y[0], y[1], y[2]).addScaledVector(Q.p, -(y[0] * Q.p.x + y[1] * Q.p.y + y[2] * Q.p.z)).normalize(); (Q.r || (Q.r = new V3())).crossVectors(Q.q, Q.p); return Q.l.setFromRotationMatrix((Q.m || (Q.m = new THREE.Matrix4())).makeBasis(Q.r, Q.q, Q.p)); };
  if (f.twohand) {
    const g = f.grips || [0.2, -0.2], at = (z) => { Q.p.set(0, 0, z).applyQuaternion(H.quaternion).add(H.position); return [Q.p.x, Q.p.y, Q.p.z]; }, r0 = at(g[0]), l0 = at(g[1]);
    if (f.gun) { // the musket lies across both forearms, under the chin, and swings with them
      const d = [Lh[0] - R[0], (Lh[1] - R[1]) * 0.55, (Lh[2] - R[2]) * 0.5], c = [(R[0] + Lh[0]) / 2, (R[1] + Lh[1]) / 2 - 0.03, Math.min(R[2], Lh[2]) - 0.06], q = lay(d, [0, 0.35, -1]); Q.p.multiplyScalar(-0.12); const px = c[0] + Q.p.x, py = c[1] + Q.p.y, pz = c[2] + Q.p.z;
      H.quaternion.slerp(q, hp); H.position.lerp(Q.p.set(px, py, pz), hp);
    } else { // everything else long goes on the back, slanting past the head, so both hands are free
      const len = f.tipMark && f.tipMark.position ? Math.max(0.4, Math.min(1.9, Math.abs(f.tipMark.position.z) || 1)) : 1, dir = Q.t.setFromEuler(Q.e.set(-Math.PI / 2 + 0.1, 0, 0)).premultiply(Q.l.setFromAxisAngle(Q.z, 0.62));
      Q.q.set(0.16, 1.26 - Math.min(0.5, len * 0.32) - WAIST, -0.24).applyQuaternion(up.quaternion); const mx = Q.q.x, my = Q.q.y + WAIST, mz = Q.q.z; H.quaternion.slerp(Q.b.copy(up.quaternion).multiply(dir), hp); H.position.lerp(Q.p.set(mx, my, mz), hp);
    }
    f.free = { R: mix(r0, R), L: mix(l0, Lh) };
  } else if (M) { // a sword or an axe lies flat along the ground, pointing ahead and a little out; the shield slants over the other arm
    const tx = R[0] - 0.3, tY = R[1] + 0.74, q = lay([tx - R[0], tY - R[1], gz(tx, tY, 0.05) - R[2] - 0.02], [-1, 0, 0]); H.quaternion.slerp(q, hp); H.position.lerp(Q.p.set(R[0], R[1], R[2]), hp);
    const L = f._lh; for (let n = 0; n < 3; n++) L[n] = lerp(L[n], Lh[n], hp); L[3] = lerp(L[3], 0.12, hp); L[4] = lerp(L[4], 2.35, hp);
  } else { const kR = f.armR.quaternion.clone(), kL = f.armL.quaternion.clone(), eR = f.armR.userData.low.rotation.x, eL = f.armL.userData.low.rotation.x; f.armTo(f.armR, R[0], R[1], R[2]); f.armTo(f.armL, Lh[0], Lh[1], Lh[2]); f.armR.quaternion.copy(kR.slerp(f.armR.quaternion, hp)); f.armL.quaternion.copy(kL.slerp(f.armL.quaternion, hp)); f.armR.userData.low.rotation.x = lerp(eR, f.armR.userData.low.rotation.x, hp); f.armL.userData.low.rotation.x = lerp(eL, f.armL.userData.low.rotation.x, hp); }
  // rolling over sideways: once round its own length, a little higher while it lies on the shoulder; arms and legs stay long
  if (ra) { const y = f.yaw, d = ra.dash && ra.dash.dir, side = d && d.x * Math.cos(y) - d.z * Math.sin(y) < 0 ? -1 : 1, u = clamp(ra.t / FLAT.to, 0, 1), th = Math.PI * 2 * (0.6 * u + 0.4 * u * u * (3 - 2 * u)), sn = Math.sin(th / 2), hy = 0.17;
    Q.t.setFromAxisAngle(Q.z, -side * th); Q.p.copy(b.position); Q.p.y -= hy; Q.p.applyQuaternion(Q.t); b.position.set(Q.p.x, Q.p.y + hy + 0.11 * Math.abs(Math.sin(th)) + (f._press ? 0.05 : 0.01) * sn * sn, Q.p.z); b.quaternion.premultiply(Q.t); }
}
