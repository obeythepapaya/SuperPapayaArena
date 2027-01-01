'use strict';
// Recorded walking, jogging and sprinting laid under our own fighters (Universal Animation Library by Quaternius, CC0; numbers in js/movesdata.js). Looks only.
// It takes over the legs, the hips and the sway of the chest while you move: forward, and (2026-12-25) to the side and backward behind a block or an aimed shot too. The feet then step along the way you go while the
// knees stay turned half to the enemy; backward the same stride runs in reverse, toes first; both with shorter steps. Weapons and blows stay ours (js/gait.js).
// ?own in the address = our own strides, to compare.
const Moves = (() => {
  const N = 32, K = { jog: 0.84, sprint: 0.84, walk: 1 }, BOB = { walk: 0.8, jog: 1, sprint: 1 }, W = [['walk', 0], ['jog', 0], ['sprint', 0]], sm = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  // the recorded run holds its poses: the foot behind hangs in the air for a third of the stride, shoots forward within a few frames and hangs again in front. The way of the foot through the air stays as it was, but it travels there evenly
  // (user, 2026-12-30: "walking very clean and fresh"). KEEP = how much of the old timing is left
  const KEEP = { walk: 0.55, jog: 0.28, sprint: 0.28 }; for (const k in KEEP) { const c = MOVE_DATA[k]; if (!c || c.even) continue; c.even = true; const F0 = c.f.map(r => r.slice());
    for (const o of [12, 17]) { const z = F0.map(r => r[o + 2] - r[2]); let lo = 0, off = 0; for (let i = 0; i < N; i++) if (z[i] > z[(i + 31) % N] - 0.012 && z[i] - z[(i + 1) % N] > 0.028 && F0[i][o + 1] < 0.2) { lo = i; break; } // (the first moment of the stand: from here the foot goes back with the ground)
      while (z[(lo + 31) % N] - z[lo] > 0.028 && F0[(lo + 31) % N][o + 1] < 0.2) lo = (lo + 31) % N; let n = 1; while (n < 24 && z[(lo + n - 1) % N] - z[(lo + n) % N] > 0.02 && F0[(lo + n) % N][o + 1] < 0.24) n++; off = Math.max(1, n - 1); const m = N - off, at = (x) => { const i = Math.floor(x), t = x - i, a = F0[(lo + off + i) % N], b = F0[(lo + off + i + 1) % N]; return [a, b, t]; };
      const len = [0]; for (let i = 0; i < m; i++) { const [a, b] = at(i); len.push(len[i] + Math.hypot((b[o + 2] - b[2]) - (a[o + 2] - a[2]), (b[o + 1] - a[o + 1]) * 0.7) + 0.012); } const all = len[m];
      for (let i = 1; i < m; i++) { const u = i / m, want = lerp(all * u, len[i], KEEP[k]); let j = 0; while (j < m - 1 && len[j + 1] < want) j++; const [a, b, t] = at(j + clamp((want - len[j]) / (len[j + 1] - len[j]), 0, 0.9999)), r = c.f[(lo + off + i) % N]; for (let q = 0; q < 5; q++) r[o + q] = lerp(a[o + q], b[o + q], t); r[o + 2] += r[2] - lerp(a[2], b[2], t); } } }
  // ---- the run, made anew (user, 2026-12-31: "she moves and walks like an alien, kinda freaky"). The recorded one sank deep, took steps of 7.6 ft and, with its feet held down, dragged them: the standing knee was never straighter than 33 degrees.
  // Now by the measures of real runners at this speed: 175 steps a minute, the foot lands a little in front of the hips and stands still on its ball while the body goes over it, the heel comes up behind, the leg opens at the push and folds in the air, the hips spring 2 inches.
  // Heights and lengths in the model's own measure; the chest and the arms are still the recorded ones
  const RUN = Object.assign({ len: 4.05, land: 0.30, stand: 0.205, hip: 1.0, spring: 0.027, air: [[0.29, -0.47, 0.265, 1.28], [0.38, -0.435, 0.425, 1.60], [0.48, -0.28, 0.505, 1.56], [0.58, -0.04, 0.465, 1.25], [0.68, 0.20, 0.38, 0.74], [0.77, 0.375, 0.285, 0.24], [0.86, 0.465, 0.195, -0.08], [0.935, 0.455, 0.125, -0.14]] }, window.RUN_ || {});
  { const r = 0.148, ph = 0.49, ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, K0 = [];
    const down = (u) => { const th = u < 0.03 ? -0.10 * (1 - u / 0.03) : 1.02 * ease((u - RUN.stand * 0.42) / (RUN.stand * 0.62)), b = RUN.land + 0.13 - RUN.len * u; return [u, b - r * Math.cos(ph + Math.max(0, th)), 0.019 + r * Math.sin(ph + Math.max(0, th)) + Math.max(0, -th) * 0.03, th]; }; // (heel, then flat, then up onto the ball, which does not move on the ground)
    for (let i = 0; i <= 8; i++) K0.push(down(RUN.stand * i / 8)); K0.push(...RUN.air); const n = K0.length, at = (u, j) => { let i = 0; while (i < n - 1 && K0[i + 1][0] <= u) i++; const g = (k) => { const q = K0[((k % n) + n) % n], o = Math.floor(k / n); return [q[0] + o, q[j]]; }, [x0, y0] = g(i - 1), [x1, y1] = g(i), [x2, y2] = g(i + 1), [x3, y3] = g(i + 2), h = x2 - x1, m1 = ((y2 - y1) / h * (x1 - x0) + (y1 - y0) / (x1 - x0) * h) / (x2 - x0), m2 = ((y3 - y2) / (x3 - x2) * h + (y2 - y1) / h * (x3 - x2)) / (x3 - x1), s = (u - x1) / h, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * y1 + (s3 - 2 * s2 + s) * h * m1 + (3 * s2 - 2 * s3) * y2 + (s3 - s2) * h * m2; };
    for (const k of ['jog', 'sprint']) { const C0 = MOVE_DATA[k], src = MOVE_DATA.jog.f0 || (MOVE_DATA.jog.f0 = MOVE_DATA.jog.f.map(r => r.slice())); C0.len = RUN.len; C0.f = src.map((row, i) => { const r = row.slice(), u = i / N; r[1] = RUN.hip + RUN.spring * Math.cos(2 * TAU * (u - (RUN.stand + 0.5) / 2)); r[2] = 0; for (const [o, s] of [[12, 0], [17, 0.5]]) { const v = (u + s) % 1; r[o + 1] = at(v, 2); r[o + 2] = at(v, 1); r[o + 3] = at(v, 3); r[o + 4] *= 0.5; } return r; }); } }
  for (const k in MOVE_DATA) { const c = MOVE_DATA[k]; c.mid = c.f.reduce((s, r) => s + r[1], 0) / N; }
  const R = new Float32Array(38), T = new Float32Array(38), v = new V3(), h = new V3(), d = new V3(), x = new V3(), y = new V3(), z = new V3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m = new THREE.Matrix4();
  const mix = (s, c = 1, e = 1) => { const j = sm(s, 2.4, 4.8) * lerp(0.6, 1, e), p = 0.35 * sm(s, 5, 8); M.lift = lerp(0.62, 1, j); M.up = 0; M.run = j; /* (user, 2026-12-30: "I think the walking is extremely exaggerated": the feet come up little more than half as high as recorded, slow steps are a real walk, and the run is a jog, not a sprint) */ K.walk = c * lerp(1.2, 1, e) * lerp(1, 1.42, sm(s, 1.2, 2.6)); /* (faster walking: longer steps, not more of them) */ K.jog = K.sprint = lerp(0.62, 1, clamp((s - 3) / 2.8, 0, 1)) * c; /* (slower: shorter steps, hardly fewer) */ W[0][1] = 1 - j; W[1][1] = j * (1 - p); W[2][1] = j * p; };
  // ready for a fight, not out for a stroll (user, 2026-12-30: "the walking animation looks like sheldon cooper instead of prepped up for fighting"): the hips lower so that the knees stay bent, the feet apart, the weight a little forward. low, wide in m; lean, chest in radians
  const FIGHT = { low: 0.08, wide: 0.045, lean: 0.15, chest: 0.12 };
  const MID = () => W.reduce((h, [n, w]) => h + MOVE_DATA[n].mid * w, 0); // (how high the hips are over a whole stride)
  const V_BACK = (f) => (f._mv && f._mv.bk) || 0;
  const M = {
    FIGHT, liftBy: 1, on: !/[?&]own\b/.test(location.search),
    // how much of it is seen: 0 to 1
    weight(f, V, speed, dt) {
      const calm = f._easy, fight = !f.act || f.act.flames, ok = M.on && (calm || (fight && !f.has('stagger') && !f.has('down'))) && f.yOff < 0.05 && !f._roll && !f.boss && !f.beast && !(f._lo > 0.05), to = ok ? sm(speed, 0.5, 1.6) : 0;
      f._mvw = lerp(f._mvw ?? 1, calm ? 1 : 0, 1 - Math.exp(-dt * 10)); f._mvs = 1 - 0.2 * Math.abs(Math.sin(V.dr || 0)) - 0.18 * V.bk; // (calm or fighting; shorter steps to the side and backward)
      f._mvk = lerp(f._mvk || 0, to, 1 - Math.exp(-dt * (to > (f._mvk || 0) ? 9 : 16))); if (f._mvk < 0.003) f._mvk = 0; return f._mvk;
    },
    // how fast the stride turns so that a standing foot stays where it is
    rate(f, speed, own) { const k = f._mvk || 0; if (!k) return own; mix(speed, f._mvs, f._mvw); let l = 0; for (const [n, w] of W) l += w * MOVE_DATA[n].len * K[n]; return lerp(own, speed * TAU / (l * MODEL_S), k); },
    read(walk, speed, c, e) { // (e = 1 calm, 0 fighting: then there is more of the walk in it, each foot stands longer and nothing bounces)
      mix(speed, c, e); let u = (walk / TAU - 0.75) % 1; if (u < 0) u += 1; const t = u * N, i = Math.floor(t) % N, a = t - Math.floor(t); R.fill(0);
      for (const [n, w] of W) { if (w < 0.002) continue; const c = MOVE_DATA[n], A = c.f[i], B = c.f[(i + 1) % N], P = c.f[(i + N - 1) % N], C = c.f[(i + 2) % N]; for (let j = 0; j < 38; j++) T[j] = B[j] === A[j] ? A[j] : A[j] + 0.5 * a * (B[j] - P[j] + a * (2 * P[j] - 5 * A[j] + 4 * B[j] - C[j] + a * (3 * (A[j] - B[j]) + C[j] - P[j])));
        T[1] = c.mid + (T[1] - c.mid) * BOB[n] * (n === 'walk' ? 1 : K[n]); T[14] = (T[14] - T[2]) * K[n]; T[19] = (T[19] - T[2]) * K[n]; for (let j = 0; j < 38; j++) R[j] += T[j] * w; }
      return R;
    },
    // hips and chest, before the joints are softened
    body(f, speed, W3, b, U) {
      const k = f._mvk || 0; if (!k) return; const sf = 1 - 0.82 * (f._stif || 0), S = Gait.of(f), D = M.read(f.walk, speed, f._mvs, f._mvw), e = f._mvw, two = (f.twohand ? 0.6 : 1) * lerp(0.45, 1, e), c = lerp(0.35, 1, e);
      b.rotation.x += (D[3] * 0.18) * k * c * sf; b.rotation.y += D[4] * k * c * sf; const tl = D[5] * k * 0.6 * sf; b.rotation.z += tl; b.position.x += D[0] * k * 0.55 * sf + 1.03 * Math.sin(tl); // (the hips tip where they are: turned about the ground, as it was, the whole trunk swayed 12 cm and the head 16 cm with every stride. user, 2026-12-29: "a little too wobbly")
      U.x += (D[6] > 1 ? 0 : 0) + clamp(D[6], -0.3, 0.3) * 0.12 * k; U.y += clamp(D[7], -1, 1) * 0.36 * two * k * sf; U.z += clamp(D[8], -0.5, 0.5) * 0.3 * k * sf;
      { const r = 1 - 0.55 * V_BACK(f); b.rotation.x += (FIGHT.lean + 0.065 * (M.run || 0)) * k * r * sf; /* (a runner leans into it) */ U.x += FIGHT.chest * k * sf; } const low = FIGHT.low + (f._grd || 0) * 0.045 + S.crouch * 0.3 + (W3.round * 0.12 + W3.cut * 0.16) * Gait.FIRM + W3.off * 0.02; b.position.y = lerp(b.position.y, lerp(MID(speed), D[1], 0.12 + 0.88 * sf) + (M.up || 0) - low - 1.03 * Math.cos(b.rotation.x) * Math.cos(b.rotation.z), k);
    },
    // the feet, after it: each ankle goes to its place over the ground and thigh and knee follow from there
    feet(f, speed, V, b) {
      const k = f._mvk || 0; if (!k || f._roll) return; const D = M.read(f.walk, speed, f._mvs, f._mvw), P = Human.P, dr = V.dr || 0, sh = Math.sin(dr), ch = Math.cos(dr), flat = Math.max(0.35, Math.cos(dr - V.hip)), toe = f._toe || (f._toe = [0, 0]); q2.copy(b.quaternion).invert();
      v.set(0, P.hipY, 0).applyQuaternion(b.quaternion).add(b.position); const cx = v.x * 0.6, cz = v.z * 0.75;
      for (const [leg, s, o, i] of [[f.legL, 1, 12, 0], [f.legR, -1, 17, 1]]) {
        h.set(s * (P.hipX - Human.hipIn(f)), P.hipY, 0).applyQuaternion(b.quaternion).add(b.position); const ax = D[o] * 0.95 + s * (Gait.of(f).wide + FIGHT.wide), az = D[o + 2], ay = P.ankle + Math.max(0, D[o + 1] - P.ankle) * M.lift * M.liftBy, pv = Gait.pivotFoot(f, s); // (turning right round one foot stands: gait.js)
        d.set(cx + ax * ch + az * sh, ay, cz - ax * sh + az * ch); if (pv) { d.x = lerp(d.x, pv.x, pv.k); d.y = lerp(d.y, P.ankle, pv.k); d.z = lerp(d.z, pv.z, pv.k); } d.sub(h); let l = d.length(); const mx = P.thigh + P.shin - 0.004; d.multiplyScalar(1 / l); if (window.OLDREACH) l = Math.min(l, mx); else { const p0 = mx * 0.90; if (l > p0) l = p0 + (mx * 0.992 - p0) * (1 - Math.exp(-(l - p0) / (mx * 0.992 - p0))); } /* (the leg comes to its full length softly: it ran into a hard stop, and the knee snapped, twice in every stride. user, 2026-12-31: "the walk may look jittery") */
        const A = Math.acos(clamp((P.thigh * P.thigh + l * l - P.shin * P.shin) / (2 * P.thigh * l), -1, 1)), kn = Math.PI - Math.acos(clamp((P.thigh * P.thigh + P.shin * P.shin - l * l) / (2 * P.thigh * P.shin), -1, 1)), py = V.hip + clamp(D[o + 4], -0.4, 0.4) + s * 0.06;
        y.copy(d).negate(); z.set(Math.sin(py), 0, Math.cos(py)); x.crossVectors(y, z).normalize(); z.crossVectors(x, y); q.setFromRotationMatrix(m.makeBasis(x, y, z)).multiply(LEGQ.setFromAxisAngle(AXX, -A)).premultiply(q2);
        leg.quaternion.slerp(q, k); const lo = leg.userData.low.rotation; lo.x = lerp(lo.x, kn, k); toe[i] = lerp(toe[i], D[o + 3] * flat, k);
      }
    },
    // a free left arm swings as recorded, elbow bent: the hand's place goes into f._lh, the elbow's way into f._fe (armTo in fighter.js)
    arm(f, speed) {
      const melee = MELEE[f.wid], free = melee && !f.twohand ? (f.shield ? 0 : 1) : f._one || 0, k = f._fk = (f._mvk || 0) * free * f._mvw; if (k < 0.003 || !f._lh) { f._fk = 0; return; }
      const D = AVG.fill(0); for (const [o, w] of SOFT) { const q = M.read(f.walk + o, speed, f._mvs, f._mvw); for (let j = 22; j < 29; j++) D[j] += q[j] * w; D[7] += q[7] * w; } /* (the recorded arm whips through in three pictures at a run: the middle of a short stretch of the swing, nothing comes late) */ const A = f.armLen || [0.325, 0.272], miss = clamp(D[7], -1, 1) * 1.05, e = f._fe || (f._fe = new V3());
      e.set(0, -1, 0).applyQuaternion(q.set(D[25], D[26], D[27], D[28]).normalize()); e.x *= 0.55; e.applyAxisAngle(AYY, miss).normalize();
      h.set(D[22] * 0.45, D[23], D[24] * 0.9).applyAxisAngle(AYY, miss).multiplyScalar(A[0] + A[1]).add(f.armL.position); h.y -= WAIST; h.applyQuaternion(f.upper.quaternion); h.y += WAIST;
      const L = f._lh; L[0] = lerp(L[0], h.x, k); L[1] = lerp(L[1], h.y, k); L[2] = lerp(L[2], h.z, k);
    }
  };
  const AVG = new Array(38).fill(0), SOFT = [[-0.66, 0.11], [-0.33, 0.23], [0, 0.32], [0.33, 0.23], [0.66, 0.11]], LEGQ = new THREE.Quaternion(), AXX = new V3(1, 0, 0), AYY = new V3(0, 1, 0);
  return M;
})();
