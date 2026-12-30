'use strict';
// How a fighter walks and runs. Looks only: speed, turning and hits know nothing of this.
//
// One stride of one leg goes from 0 (the heel lands in front) over about 0.38 running / 0.6 walking (the toes push off behind) to 1. The other leg is
// half a stride behind. Walking and running have their own curves; in between they are mixed. On top of that every weapon has its own way to move.
const Gait = (() => {
  const D = Math.PI / 180;
  // ten moments of a stride, in degrees: hip (+ = leg in front), knee (+ = bent), and how far the toes point down
  const CURVE = {
    run: { hip: [42, 29, 9, -14, -24, -15, 12, 40, 53, 51], knee: [17, 31, 34, 25, 20, 60, 102, 102, 64, 24], // (the standing foot goes back as fast as the ground does, or it skates)
      toe: [-8, 0, 0, 12, 38, 34, 18, 4, -4, -10] },
    walk: { hip: [31, 23, 12, 0, -12, -18, -8, 15, 32, 34], knee: [5, 17, 15, 8, 6, 15, 44, 62, 42, 11], toe: [-12, 0, 0, 2, 12, 26, 18, 4, -6, -12] }
  };
  const at = (c, u) => { const x = (u - Math.floor(u)) * 10, i = Math.floor(x), t = x - i, a = c[(i + 9) % 10], b = c[i % 10], d = c[(i + 1) % 10], e = c[(i + 2) % 10]; return (b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)))) * D; }; // (a smooth line through the ten)
  // The ways to move:
  //   cad  how quick the steps are (a heavy weapon: fewer, longer ones)   len  how long   crouch  how low   lean  how far forward
  //   sway  the hips from side to side   twist  the shoulders against the hips   bob  up and down   arm  how much a free arm swings   wide  feet apart
  //   one  running, the right hand carries it alone and the left arm swings along (hold: the staff's place then: x, y, z, tilt, roll)
  //   run, walk: where the weapon is carried on the way, a pose as in swing.js; pump: how it moves with the steps [x, y, z, yaw, pitch]
  const BASE = { cad: 1, len: 1, crouch: 0.06, lean: 0.07, sway: 0.03, twist: 0.2, bob: 1, arm: 1, wide: 0, roll: 0.012, out: 0.06 }; // (roll: the shoulders tip with every step; out: how far the free arm swings away from the body. User's clip against ours, 2026-12-29: the arms far out, the trunk alive)
  const STYLE = {
    // upright at the right shoulder in both hands, and there it stays: walking, running, circling, the body moves under a quiet blade (after the user's own clips, 2026-12-27; before, over the shoulder)
    gsword: { cad: 0.92, len: 1.06, crouch: 0.08, lean: 0.115, sway: 0.035, twist: 0.24, bob: 1.05, roll: 0.02, run: [-0.39, 1.16, 0.21, 0.1, 1.74, 0, -0.14, 0.05], walk: [-0.31, 1.16, 0.23, 0.1, 1.56, 0, -0.12, 0.04], pump: [0.012, 0.022, 0.018, 0.02, 0.03] },
    // slanting across the body in both hands, a wide prowling run
    gaxe: { cad: 0.94, len: 1.04, crouch: 0.13, lean: 0.18, sway: 0.05, twist: 0.24, bob: 1, wide: 0.05, roll: 0.02, run: [0.02, 1.2, 0.34, -1.15, 0.66, 0, -0.06, 0.1], walk: [0.02, 1.19, 0.32, -0.8, 0.72, 0, -0.06, 0.05], pump: [0.015, 0.02, 0.035, 0.07, 0.04] },
    // the weight on the shoulder: heavy, stamping, rolling from side to side
    hammer: { cad: 0.86, len: 1.0, crouch: 0.09, lean: 0.12, sway: 0.055, twist: 0.18, bob: 1.1, wide: 0.05, roll: 0.02, run: [-0.18, 1.3, 0.36, 0.35, 2.05, 0, -0.16, 0.09], walk: [0, 1.2, 0.32, -0.4, 0.95, 0, -0.08, 0.04], pump: [0.012, 0.045, 0.02, 0.03, 0.1] },
    // level at the hip, point forward, light quick feet
    spear: { cad: 1.05, len: 1, crouch: 0.08, lean: 0.15, sway: 0.025, twist: 0.2, bob: 0.9, run: [-0.27, 1.14, 0.03, 0.45, 0.11, 0, -0.56, 0.06], walk: [-0.24, 1.1, 0.04, 0.4, 0.2, 0, -0.45, 0.04], pump: [0.006, 0.02, 0.03, 0.03, 0.03] },
    // behind the shield, the sword low and back
    sns: { cad: 1, len: 0.98, crouch: 0.1, lean: 0.14, sway: 0.03, twist: 0.15, bob: 0.95, run: [-0.51, 1.04, -0.02, -0.5, -0.32, 0, -0.3, 0.07], walk: [-0.41, 1.06, 0.2, 0.1, 0.35, 0, -0.2, 0.03], pump: [0.01, 0.03, 0.11, 0.08, 0.1] },
    // a hunter: low, leaning far forward, arms pumping
    hatchet: { cad: 1.08, len: 1.04, crouch: 0.12, lean: 0.22, sway: 0.03, twist: 0.3, bob: 0.95, arm: 1.35, roll: 0.02, out: 0.3, run: [-0.7, 1.08, 0.1, 0.12, 1.08, 0, -0.06, 0.08], walk: [-0.5, 1.04, 0.2, 0.12, 1.22, 0, -0.03, 0.08], pump: [0.025, 0.035, 0.15, 0.07, 0.16] },
    // the gun across the chest, short even steps, the body quiet
    musket: { cad: 1.08, len: 0.93, crouch: 0.1, lean: 0.1, sway: 0.02, twist: 0.12, bob: 0.7, pump: [0.014, 0.022, 0.012, 0.05, 0.04] },
    // the staff swings along at the side
    fire: { cad: 0.98, len: 1, crouch: 0.05, lean: 0.09, sway: 0.03, twist: 0.2, bob: 0.9, one: 1, hold: [-0.4, 1.17, 0.36, -0.64, 0.1], pump: [0.01, 0.02, 0.07, 0.03, 0.05] }, life: { cad: 0.98, len: 1, crouch: 0.05, lean: 0.09, sway: 0.03, twist: 0.2, bob: 0.9, one: 1, hold: [-0.4, 1.17, 0.36, -0.64, 0.1], pump: [0.01, 0.02, 0.07, 0.03, 0.05] }, // (in front of the hip, elbow bent, the flame ahead: user, 2026-12-25)
    // upright and gliding, the arms trailing behind
    ice: { cad: 0.96, len: 1.05, crouch: 0.05, lean: 0.13, sway: 0.022, twist: 0.14, bob: 0.6, arm: 0.45, glide: 1 },
    // hunched and stalking, the claw held ready
    void: { cad: 1.02, len: 1.03, crouch: 0.15, lean: 0.21, sway: 0.045, twist: 0.2, bob: 0.75, arm: 0.6, wide: 0.03, claw: 1 }
  };
  for (const k in STYLE) STYLE[k] = { ...BASE, ...STYLE[k] };
  const of = (f) => STYLE[f.wid] || BASE, THIGH = 0.48, SHIN = 0.42, O = [{}, {}], W7 = [0.06, 0.13, 0.195, 0.23, 0.195, 0.13, 0.06];
  // how high the hips are over the lower foot
  const stand = (LL, LR, KL, KR) => Math.max(THIGH * Math.cos(LL.x) + SHIN * Math.cos(LL.x + KL.x), THIGH * Math.cos(LR.x) + SHIN * Math.cos(LR.x + KR.x)) - THIGH - SHIN;
  // walk = the stride as an angle (a foot lands at 90 and at 270 degrees); go, run = 0 to 1; amp = how much of a full stride
  function legs(f, walk, go, run, amp, back, LL, LR, KL, KR) {
    const S = of(f), u = walk / TAU - 0.75, toe = f._toe || (f._toe = [0, 0]), c = S.crouch * go * (0.6 + 0.4 * run), k = amp * S.len * (1 - 0.2 * back);
    for (const [i, s] of [[0, 0], [1, 0.5]]) { const o = O[i], m = (n) => lerp(at(CURVE.walk[n], u + s), at(CURVE.run[n], u + s), run); o.h = m('hip') * k; o.k = m('knee') * lerp(1, k, 0.6) * Math.min(1, amp * 1.6); toe[i] = m('toe') * go * (1 - 1.3 * back); }
    LL.x = -O[0].h - c; LR.x = -O[1].h - c; KL.x = O[0].k + c * 1.9; KR.x = O[1].k + c * 1.9;
    // the hips come down on a landing foot, rise over it and, running, leave the ground for a moment. Spread over a good part of the step: the bare curve drops an inch within one frame as the weight changes feet, and a big weapon jerks with it
    let y = 0; for (let n = -3; n <= 3; n++) { const v = u + n * 0.043, w = W7[n + 3], h = (((v * 2) % 1) + 1) % 1, s = [0, 0, 0, 0];
      for (const [i, q] of [[0, 0], [1, 0.5]]) { s[i] = -lerp(at(CURVE.walk.hip, v + q), at(CURVE.run.hip, v + q), run) * k - c; s[i + 2] = lerp(at(CURVE.walk.knee, v + q), at(CURVE.run.knee, v + q), run) * lerp(1, k, 0.6) * Math.min(1, amp * 1.6) + c * 1.9; }
      y += w * (Math.max(THIGH * Math.cos(s[0]) + SHIN * Math.cos(s[0] + s[2]), THIGH * Math.cos(s[1]) + SHIN * Math.cos(s[1] + s[3])) - THIGH - SHIN) * lerp(1, S.bob, 0.5) + w * (h > 0.7 ? Math.sin((h - 0.7) / 0.3 * Math.PI) : 0) * 0.045 * run * S.bob * amp; }
    return y;
  }
  // ---- the body above the legs (user, 2026-12-24: natural and loose instead of stiff, like a film). Measured on people: the hips move about 5 cm from side to side and tip 7 to 9 degrees
  // in all, the shoulders work against them, and the shock of a landing foot runs up to the head a moment later. No two steps are quite alike, and nobody stands dead still.
  //   m: sn, cs = where the stride is, go, run, idle, landed = a foot has just come down, busy = fighting or aiming (then the body holds itself), hip = the way the feet point
  const near0 = (t, i) => Math.sin(t * 1.31 + i) * 0.5 + Math.sin(t * 2.17 + i * 2.3) * 0.3 + Math.sin(t * 3.7 + i * 4.1) * 0.2;
  function loose(f, dt, m, b, U, LL, LR, KL, KR) {
    const S = of(f), B = f._loose || (f._loose = { q: 1, v: 1, vt: 1, k: 0, kv: 0, s: 0, sv: 0, n: 0, l: 0, z: 0, zv: 0 }), h = Math.min(dt, 0.034), A = m.go * (0.62 + 0.38 * m.run) * (1 - 0.8 * (f._mvk || 0)), w = clamp(0.75 + S.sway * 8.3, 0.9, 1.4), t = G.time, id = f.id * 1.7;
    B.q = lerp(B.q, m.busy ? 0.3 : 1, 1 - Math.exp(-dt * 9)); const q = B.q; if (m.landed) { B.vt = rand(0.82, 1.18); B.kv += A * (0.5 + 0.95 * m.run) * w * rand(0.75, 1.25) * S.bob; B.sv += (m.sn > 0 ? 1 : -1) * A * (0.35 + 0.5 * m.run) * rand(0.6, 1.4); } B.v = lerp(B.v, B.vt, 1 - Math.exp(-dt * 8));
    B.kv += (-404 * B.k - 12.5 * B.kv) * h; B.k += B.kv * h; B.sv += (-250 * B.s - 9.5 * B.sv) * h; B.s += B.sv * h; B.n = lerp(B.n, B.k, 1 - Math.exp(-dt * 32)); // (springs: the shock goes through the body and dies away)
    // standing: the weight rests on one leg, then on the other
    const stand = Math.tanh(2.4 * Math.sin(t * 0.43 + id) + 0.8 * Math.sin(t * 0.19 + id * 2)) * m.idle * (m.busy ? 0.35 : 0.6); B.l = lerp(B.l, stand, 1 - Math.exp(-dt * 3));
    const c = m.cs * A * B.v * w * q, list = c * 0.066 + B.l * 0.05, shift = c * lerp(0.032, 0.02, m.run) + B.l * 0.034, pel = m.sn * A * (0.085 + 0.05 * m.run) * (0.5 + 0.5 * q);
    const zq = (B.zv + 26 * (B.z - list)) * h, ze = Math.exp(-26 * h); B.z = list + (B.z - list + zq) * ze; B.zv = (B.zv - 26 * zq) * ze; // (the tilt as it will really be: the body's joints follow a little late)
    b.position.x += shift + 0.95 * B.z; b.rotation.z += list; b.rotation.y += pel; b.position.y -= B.k * 0.34; b.rotation.x += near0(t, id) * 0.012 * m.go * q;
    const keep = -(B.z + shift / 0.9) * Math.cos(m.hip); LL.z += keep; LR.z += keep; // (the hips move over the feet, the feet stay on their line)
    if (B.l > 0) { KR.x += 0.2 * B.l; LR.x -= 0.1 * B.l; } else { KL.x -= 0.2 * B.l; LL.x += 0.1 * B.l; }
    U.y += -pel - Math.sin(m.walk - 0.25 * (1 - 2 * m.back)) * A * S.twist * (0.85 + 0.35 * m.run) * (1 - 0.7 * m.back) * (0.35 + 0.65 * q) + near0(t * 0.8, id + 3) * (0.018 + 0.016 * m.go) * q;
    U.z += Math.sin(m.walk - 0.6) * A * S.roll * (0.4 + 0.6 * m.run) * (1 - 0.7 * m.back) * (0.25 + 0.75 * q); U.z += -(MELEE[f.wid] ? list : B.z) * 1.1 + B.s * (MELEE[f.wid] ? 0.55 : 0.3) * q + near0(t * 0.9, id + 6) * 0.016 * q; U.x += B.k * 0.95 * (0.4 + 0.6 * q);
    return B;
  }
  // ---- standing ready to fight (user, 2026-12-24: "a bad ass look, like they are prepared to fight, not overly exaggerated") and braced behind a block
  //   feet: how far the left one stands in front and the right one behind, low = how far the hips sink, wide, turn = the left shoulder comes forward, lean, chest
  //   hold = where the weapon is, a pose as in swing.js; left = the free hand or the shield; staff, gun = x, y, z, pitch, yaw, roll; arms = turns of the arms [right x, z, elbow, left x, z, elbow]
  const STAND = { feet: [0.17, -0.25], low: 0.05, wide: 0.1, turn: -0.26, lean: 0.05, chest: 0.05 };
  const READY = {
    gsword: { feet: [0.25, -0.31], low: 0.105, wide: 0.15, turn: -0.44, hold: [-0.29, 1.17, 0.27, 0.1, 1.46, 0, -0.13, 0.05] }, // (user's clips, 2026-12-27: side-on and deep, the sword upright at the right shoulder)
    gaxe: { feet: [0.2, -0.27], low: 0.07, wide: 0.13, hold: [0.0, 1.14, 0.36, -0.5, 0.42, 0, -0.1, 0.08] },
    hammer: { feet: [0.19, -0.27], low: 0.065, wide: 0.14, hold: [-0.14, 1.3, 0.38, 0.3, 2.2, 0, -0.18, 0.06] },
    spear: { feet: [0.22, -0.3], low: 0.075, turn: -0.34, hold: [-0.24, 1.1, 0.16, 0.5, 0.1, 0, -0.24, 0.07] },
    sns: { feet: [0.2, -0.24], low: 0.055, turn: -0.4, hold: [-0.42, 1.08, 0.04, 0.16, 0.6, 0, -0.14, 0.05], left: [0.31, 1.17, 0.36, 0.58, 0.05] }, // (the shield on the forearm before the left shoulder, facing the enemy: user, 2026-12-25)
    hatchet: { feet: [0.14, -0.14], low: 0.115, wide: 0.33, turn: -0.16, hold: [-0.52, 1.03, 0.25, 0.12, 1.3, 0, 0.05, 0.13], left: [0.5, 1.05, 0.28] }, // (user's picture, 2026-12-26: wide on bent knees, both hands low and well away from the body, the axe upright)
    musket: { feet: [0.18, -0.25], low: 0.045, turn: -0.34, gun: [-0.16, 1.17, 0.24, -0.12, 0.62] },
    fire: { turn: -0.24, staff: [-0.16, 1.17, 0.34, -0.42, 0.3, 0.12] }, life: { turn: -0.24, staff: [-0.16, 1.17, 0.34, -0.42, 0.3, 0.12] },
    ice: { turn: -0.3, arms: [-0.75, -0.2, -0.95, -0.35, 0.3, -0.85] },
    void: { feet: [0.2, -0.27], low: 0.075, wide: 0.12, turn: -0.3, chest: 0.1, arms: [-0.8, -0.35, -1.0, -0.2, 0.42, -0.9] }
  };
  for (const k in READY) READY[k] = { ...STAND, ...READY[k] };
  const GUARD = { ...STAND, feet: [0.24, -0.33], low: 0.1, wide: 0.12, turn: -0.12, lean: 0.1, chest: 0.05 }, GUARDS = { sns: { ...GUARD, feet: [0.27, -0.31], low: 0.11, turn: -0.42, lean: 0.13, chest: 0.12 } };
  // ---- weight: a stop takes a braking step (front foot out, hips down, body back), a start pushes off low, turning right round sinks onto the foot (as studied, 2026-12-24; looks only)
  const env = (t, a, b, c) => smooth(t / a) * (1 - smooth((t - b) / (c - b))), smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  function weight(f, V, dt) {
    const w = f._wgt || (f._wgt = { stop: 0, off: 0, round: 0, cut: 0, ts: 9, to: 9, tr: 9, tc: 9, ck: 0, ran: 0, stood: 1 }), v = f.velEst, s = Math.hypot(v.x, v.z), on = f._easy && !f.low && f.yOff < 0.05 && s < 12;
    w.ts += dt; w.to += dt; w.tr += dt; w.tc += dt;
    if (!on) { w.ts = w.to = w.tr = w.tc = 9; w.ran = 0; w.stood = 0; }
    else {
      if (s < 1) { if (w.ran > 0.16) w.ts = 0; w.ran = 0; w.stood = Math.min(1, w.stood + dt * 6); }
      else if (s > 3.5) { if (w.stood > 0.5) w.to = 0; w.stood = 0; w.ran = Math.min(1, w.ran + dt); if (V.x * v.x + V.z * v.z < -4 && w.tr > 0.35) { w.tr = 0; w.to = 9; }
        // a sharp corner at a run: down into a long low lunge the new way and up again (studied 2026-12-25: 0.1 s down, about 0.3 s in all)
        const vs = Math.hypot(V.x, V.z), co = vs > 3 ? (V.x * v.x + V.z * v.z) / (vs * s) : 1; if (co < 0.72 && w.tc > 0.38 && w.to > 0.3) { w.tc = 0; w.ck = co < 0.3 ? 1 : 0.65; } }
      if (s > 1) w.ts = 9;
    }
    const go = (n, to, k) => { w[n] += (to - w[n]) * (1 - Math.exp(-dt * k)); }; go('stop', env(w.ts, 0.06, 0.13, 0.52), 24); go('off', env(w.to, 0.05, 0.1, 0.45), 20); go('round', env(w.tr, 0.05, 0.1, 0.36), 24); go('cut', w.ck * env(w.tc, 0.08, 0.17, 0.46), 26); return w;
  }
  // ---- turning right round at a run (user, 2026-12-29: "our looks wonky on the 180 switch"; their clip: she drops low WHILE she turns, one foot planted wide where she was running to, and pushes off from it. Ours spun
  // upright with a leg in the air and ducked when it was all over). The outer foot stands on one spot of the ground, the hips sink with the turn and are up again when it is done, the trunk leans the new way; the stride goes on from that foot
  const PV = { R: 0.46, low: 0.18, lean: 0.24 };
  function pivot(f, dt, V) { // -> how much of it there is, 0 to 1
    const p = f._pv || (f._pv = { on: false, k: 0, t: 9, x: 0, z: 0, r0: 1, s: 1 }), d = wrapAngle(f.faceYaw - f.seenYaw), r = Math.abs(d), ok = f.alive && f._easy && f.yOff < 0.05 && !f._lo && !f._roll; p.t += dt;
    if (!p.on && ok && r > 1.9 && p.t > 0.25 && Math.hypot(V.x, V.z) > 3) { const l = Math.hypot(V.x, V.z), g = f.group.position; p.on = true; p.t = 0; p.s = Math.sign(d) || 1; p.r0 = r; p.x = g.x + V.x / l * PV.R; p.z = g.z + V.z / l * PV.R; }
    if (p.on && (!ok || r < 0.1 || p.t > 0.5)) p.on = false; const u = 1 - r / p.r0, to = p.on ? smooth(p.t / 0.05) * (1 - smooth((u - 0.68) / 0.3)) : 0; p.k += (to - p.k) * (1 - Math.exp(-dt * (to > p.k ? 42 : 24))); if (p.k < 0.004) p.k = 0; return p.k;
  }
  // the trunk and the stride during it; the feet themselves are put down in moves.js (feet), by exact reach
  function pivotBody(f, dt, yaw, b, U) {
    const p = f._pv, k = p ? p.k : 0; if (!k) return; const n = f.faceYaw - yaw; b.rotation.x += PV.lean * k * Math.cos(n); b.rotation.z -= PV.lean * k * Math.sin(n); b.position.y -= PV.low * k; U.x += 0.10 * k;
    if (k > 0.4) f.walk += wrapAngle(TAU * (p.s > 0 ? 0.62 : 0.12) - f.walk) * (1 - Math.exp(-dt * 26)); // (out of it he pushes off with the foot that stands)
  }
  // where a foot stands during it (side: 1 left, -1 right), as seen from the fighter; null: not turning
  const PO = { k: 0, x: 0, z: 0 }; function pivotFoot(f, side) {
    const p = f._pv; if (!p || !p.k) return null; const g = f.group.position, sy = Math.sin(f.seenYaw), cy = Math.cos(f.seenYaw); let wx = (p.x - g.x) / MODEL_S, wz = (p.z - g.z) / MODEL_S; const l = Math.hypot(wx, wz), m = clamp(l, 0.2, 0.6) / (l || 1); wx *= m; wz *= m;
    const x = wx * cy - wz * sy, z = wx * sy + wz * cy, outer = side < 0 === p.s > 0; PO.k = p.k; PO.x = outer ? x : -x * 0.28 + side * 0.09; PO.z = outer ? z : -z * 0.28; return PO;
  }
  const BR = { feet: [0, 0] };
  function brace(f, R, w, ld) { const k = w.stop, l = ld * ld * (3 - 2 * ld); if (k < 0.004 && l < 0.004) return R; for (const n in R) if (n !== 'feet') BR[n] = R[n]; BR.hold = R.hold; BR.left = R.left; BR.staff = R.staff; BR.gun = R.gun; BR.arms = R.arms; BR.feet[0] = R.feet[0] + 0.15 * k; BR.feet[1] = R.feet[1] - 0.04 * k; BR.low = R.low + 0.1 * k + 0.24 * l; BR.lean = R.lean - 0.2 * k + 0.1 * l; BR.chest = R.chest + 0.07 * k; return BR; }
  const ready = (f) => READY[f.wid] || STAND, guard = (f) => GUARDS[f.wid] || GUARD;
  // both feet flat on their places, the hips [low] deeper: thigh and knee follow from it. Mixes into the legs by k, gives the height of the hips
  function plant(R, k, y, LL, LR, KL, KR, g) {
    if (k < 0.002) return y; const h0 = (THIGH + SHIN) * 0.995 - R.low, dn = g ? Math.min(0, g[0], g[1]) : 0;
    for (const [L, K, z, s] of [[LL, KL, R.feet[0], 1], [LR, KR, R.feet[1], -1]]) { const h = h0 + dn - (g ? g[s > 0 ? 0 : 1] : 0), d = Math.min(THIGH + SHIN - 0.002, Math.hypot(z, h)), a = Math.atan2(z, h) + Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1)), n = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1));
      L.x = lerp(L.x, -a, k); K.x = lerp(K.x, n, k); L.y = lerp(L.y, -R.turn * (s > 0 ? 0.9 : 0.1) - (s > 0 ? 0 : 0.3), k); L.z = lerp(L.z, s * R.wide, k); }
    return lerp(y, h0 + dn - THIGH - SHIN, k);
  }
  // how much higher or lower than under the hips the ground is where each foot stands (on a hillside no foot hangs in the air)
  function footing(f, R, yaw, dt) {
    const g = f._ftg || (f._ftg = [0, 0]), p = f.pos, y0 = groundH(p.x, p.z), e = 1 - Math.exp(-dt * 14);
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, a = yaw + R.turn + (i ? -0.1 * R.turn - 0.3 : -0.9 * R.turn), z = R.feet[i], x = s * (0.12 + R.wide * 0.9), b = yaw + R.turn; let d = groundH(p.x + Math.sin(a) * z + Math.cos(b) * x, p.z + Math.cos(a) * z - Math.sin(b) * x) - y0; if (!(Math.abs(d) < 0.4)) d = 0; g[i] += (clamp(d, -0.26, 0.26) - g[i]) * e; }
    return g;
  }
  // ---- the step into a swing (2026-12-24): the foot in front stays where it is on the ground, the one behind swings through and lands in front together with the blow, so a combo walks forward left, right, left.
  //   Called after the smoothing. P = the joints as shown last frame (left thigh 0, right thigh 3, left knee 24, right knee 25); f._lg.F = which leg lands in front (1 = left)
  const zOf = (t, k) => -(THIGH * Math.sin(t) + SHIN * Math.sin(t + k));
  function stepSide(f, a, P) { const w = f._lg || (f._lg = { a: null, k: 0, F: 1, adv: 0, z: [0, 0], at: 0, land: 0 });
    if (w.a !== a) { const l = f.body.rotation.x, zl = zOf(P[0] + l, P[24]), zr = zOf(P[3] + l, P[25]); w.a = a; w.F = zl > zr ? -1 : 1; w.z[0] = zl; w.z[1] = zr; w.x = f.pos.x; w.y = f.pos.z; w.land = null; w.k = 0; } return w.F; }
  function step(f, a, dt, LL, LR, KL, KR, b) { const w = f._lg; if (!w || w.a !== a) return; const T = a.dash.to, t = a.t, air = 0.86 * T, on = smooth(t / Math.min(0.09, T * 0.5)) * (1 - smooth((t - T - 0.04) / 0.32)); if (on < 0.004) return;
    const D = a.dash.dir, adv = clamp(((f.pos.x - w.x) * D.x + (f.pos.z - w.y) * D.z) / MODEL_S, 0, 3), u = smooth(t / air), reach = Math.min(0.5, 0.2 + a.dash.dist * 0.25);
    if (t >= air && w.land == null) w.land = adv;
    const zf = w.land == null ? lerp(w.z[w.F > 0 ? 0 : 1], reach, u) : Math.max(0.3, reach - (adv - w.land)), yf = w.land == null ? 0.13 * Math.sin(Math.PI * clamp(t / air, 0, 1)) : 0; // the foot that steps
    const z0 = w.z[w.F > 0 ? 1 : 0] - adv, zb = z0 > -0.4 ? z0 : -0.4 - 0.18 * (1 - Math.exp((z0 + 0.4) / 0.18)), yb = 0.075 * smooth((-0.25 - zb) / 0.33); // the foot that stays: it goes back under the body, up onto the toes, and is pulled along at the very end
    const h0 = THIGH + SHIN + b.position.y, h = lerp(h0, Math.min(h0, 0.77), smooth(t / T)), lean = b.rotation.x; // (the hips sink evenly, never with a drop)
    for (const [L, K, z, y] of w.F > 0 ? [[LL, KL, zf, yf], [LR, KR, zb, yb]] : [[LR, KR, zf, yf], [LL, KL, zb, yb]]) { const v = h - y, d = Math.min(THIGH + SHIN - 0.002, Math.hypot(z, v)), th = Math.atan2(z, v) + Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1)), n = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1));
      L.x = lerp(L.x, -th - lean, on); K.x = lerp(K.x, n, on); L.y = lerp(L.y, 0, on); }
    b.position.y = lerp(b.position.y, h - THIGH - SHIN, on); f._prev[0] = LL.x; f._prev[3] = LR.x; f._prev[1] = LL.y; f._prev[4] = LR.y; f._prev[24] = KL.x; f._prev[25] = KR.x; f._prev[19] = b.position.y;
  }
  return { pivot, pivotBody, pivotFoot, step, stepSide, CURVE, of, legs, loose, stand, STYLE, weight, brace, ready, guard, plant, footing };
})();
