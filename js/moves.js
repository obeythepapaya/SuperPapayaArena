'use strict';
// Recorded walking, jogging and sprinting laid under our own fighters (Universal Animation Library by Quaternius, CC0; numbers in js/movesdata.js). Looks only.
// It takes over the legs, the hips and the sway of the chest while you move: forward, and (2026-12-25) to the side and backward behind a block or an aimed shot too. The feet then step along the way you go while the
// knees stay turned half to the enemy; backward the same stride runs in reverse, toes first; both with shorter steps. Weapons and blows stay ours (js/gait.js).
// ?own in the address = our own strides, to compare.
const Moves = (() => {
  const N = 32, K = { jog: 0.84, sprint: 0.84, walk: 1 }, BOB = { walk: 0.8, jog: 0.34, sprint: 0.36 }, W = [['walk', 0], ['jog', 0], ['sprint', 0]], sm = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  for (const k in MOVE_DATA) { const c = MOVE_DATA[k]; c.mid = c.f.reduce((s, r) => s + r[1], 0) / N; }
  const R = new Float32Array(38), T = new Float32Array(38), v = new V3(), h = new V3(), d = new V3(), x = new V3(), y = new V3(), z = new V3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m = new THREE.Matrix4();
  const mix = (s, c = 1, e = 1) => { const j = sm(s, 1.5, 3.4) * lerp(0.5, 1, e), p = 0.8 * sm(s, 5, 8); K.walk = c * lerp(1.2, 1, e); K.jog = K.sprint = lerp(0.5, 0.86, clamp((s - 3) / 3, 0, 1)) * c; W[0][1] = 1 - j; W[1][1] = j * (1 - p); W[2][1] = j * p; };
  const M = {
    on: !/[?&]own\b/.test(location.search),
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
        T[1] = c.mid + (T[1] - c.mid) * BOB[n] * (n === 'walk' ? 1 : K[n] / 0.86); T[14] = (T[14] - T[2]) * K[n]; T[19] = (T[19] - T[2]) * K[n]; for (let j = 0; j < 38; j++) R[j] += T[j] * w; }
      return R;
    },
    // hips and chest, before the joints are softened
    body(f, speed, W3, b, U) {
      const k = f._mvk || 0; if (!k) return; const S = Gait.of(f), D = M.read(f.walk, speed, f._mvs, f._mvw), e = f._mvw, two = (f.twohand ? 0.6 : 1) * lerp(0.45, 1, e), c = lerp(0.35, 1, e);
      b.rotation.x += (D[3] * 0.18) * k * c; b.rotation.y += D[4] * k * c; const tl = D[5] * k * 0.6; b.rotation.z += tl; b.position.x += D[0] * k * 0.55 + 1.03 * Math.sin(tl); // (the hips tip where they are: turned about the ground, as it was, the whole trunk swayed 12 cm and the head 16 cm with every stride. user, 2026-12-29: "a little too wobbly")
      U.x += (D[6] > 1 ? 0 : 0) + clamp(D[6], -0.3, 0.3) * 0.12 * k; U.y += clamp(D[7], -1, 1) * 0.36 * two * k; U.z += clamp(D[8], -0.5, 0.5) * 0.3 * k;
      const low = (f._grd || 0) * 0.045 + S.crouch * 0.3 + W3.round * 0.12 + W3.cut * 0.16 + W3.off * 0.02; b.position.y = lerp(b.position.y, D[1] - low - 1.03 * Math.cos(b.rotation.x) * Math.cos(b.rotation.z), k);
    },
    // the feet, after it: each ankle goes to its place over the ground and thigh and knee follow from there
    feet(f, speed, V, b) {
      const k = f._mvk || 0; if (!k || f._roll) return; const D = M.read(f.walk, speed, f._mvs, f._mvw), P = Human.P, dr = V.dr || 0, sh = Math.sin(dr), ch = Math.cos(dr), flat = Math.max(0.35, Math.cos(dr - V.hip)), toe = f._toe || (f._toe = [0, 0]); q2.copy(b.quaternion).invert();
      v.set(0, P.hipY, 0).applyQuaternion(b.quaternion).add(b.position); const cx = v.x * 0.6, cz = v.z * 0.75;
      for (const [leg, s, o, i] of [[f.legL, 1, 12, 0], [f.legR, -1, 17, 1]]) {
        h.set(s * P.hipX, P.hipY, 0).applyQuaternion(b.quaternion).add(b.position); const ax = D[o] * 0.95 + s * Gait.of(f).wide, az = D[o + 2], ay = Math.max(P.ankle, D[o + 1]), pv = Gait.pivotFoot(f, s); // (turning right round one foot stands: gait.js)
        d.set(cx + ax * ch + az * sh, ay, cz - ax * sh + az * ch); if (pv) { d.x = lerp(d.x, pv.x, pv.k); d.y = lerp(d.y, P.ankle, pv.k); d.z = lerp(d.z, pv.z, pv.k); } d.sub(h); let l = d.length(); const mx = P.thigh + P.shin - 0.004; d.multiplyScalar(1 / l); l = Math.min(l, mx);
        const A = Math.acos(clamp((P.thigh * P.thigh + l * l - P.shin * P.shin) / (2 * P.thigh * l), -1, 1)), kn = Math.PI - Math.acos(clamp((P.thigh * P.thigh + P.shin * P.shin - l * l) / (2 * P.thigh * P.shin), -1, 1)), py = V.hip + clamp(D[o + 4], -0.4, 0.4) + s * 0.06;
        y.copy(d).negate(); z.set(Math.sin(py), 0, Math.cos(py)); x.crossVectors(y, z).normalize(); z.crossVectors(x, y); q.setFromRotationMatrix(m.makeBasis(x, y, z)).multiply(LEGQ.setFromAxisAngle(AXX, -A)).premultiply(q2);
        leg.quaternion.slerp(q, k); const lo = leg.userData.low.rotation; lo.x = lerp(lo.x, kn, k); toe[i] = lerp(toe[i], D[o + 3] * flat, k);
      }
    },
    // a free left arm swings as recorded, elbow bent: the hand's place goes into f._lh, the elbow's way into f._fe (armTo in fighter.js)
    arm(f, speed) {
      const melee = MELEE[f.wid], free = melee && !f.twohand ? (f.shield ? 0 : 1) : f._one || 0, k = f._fk = (f._mvk || 0) * free * f._mvw; if (k < 0.003 || !f._lh) { f._fk = 0; return; }
      const D = M.read(f.walk, speed, f._mvs, f._mvw), A = f.armLen || [0.325, 0.272], miss = clamp(D[7], -1, 1) * 1.05, e = f._fe || (f._fe = new V3());
      e.set(0, -1, 0).applyQuaternion(q.set(D[25], D[26], D[27], D[28]).normalize()); e.x *= 0.55; e.applyAxisAngle(AYY, miss).normalize();
      h.set(D[22] * 0.45, D[23], D[24] * 0.9).applyAxisAngle(AYY, miss).multiplyScalar(A[0] + A[1]).add(f.armL.position); h.y -= WAIST; h.applyQuaternion(f.upper.quaternion); h.y += WAIST;
      const L = f._lh; L[0] = lerp(L[0], h.x, k); L[1] = lerp(L[1], h.y, k); L[2] = lerp(L[2], h.z, k);
    }
  };
  const LEGQ = new THREE.Quaternion(), AXX = new V3(1, 0, 0), AYY = new V3(0, 1, 0);
  return M;
})();
