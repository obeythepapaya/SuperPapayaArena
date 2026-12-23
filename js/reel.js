'use strict';
// ================= staggered =================
// A flinch: a short twist away from the blow. A full stagger (the word STAGGERED, a grunt): the blow throws the chest and the arms open, one foot
// catches the fall, then the other, the knees give, and the last third is spent coming back up into a guard. It goes the way the blow pushed you.
function reelPose(f, dt, q, M) {
  const g = f.st.stagger, big = g.n === 2, sm = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, bump = (x, a, b) => (x <= a || x >= b ? 0 : Math.sin((x - a) / (b - a) * Math.PI));
  let R = f._reel; if (!R || g.t > R.last + 0.03 || (big && !R.big)) { const j = f.jolt; R = f._reel = { T: Math.max(0.1, g.t), e: 0, F: j && j.f > 0.35 ? 1 : -1, S: j && Math.abs(j.s) > 0.15 ? Math.sign(j.s) : f.id % 2 ? 1 : -1, big }; }
  R.last = g.t; R.e = R.T - g.t; const e = R.e, u = clamp(e / R.T, 0, 1), F = R.F, S = R.S, { b, U, H, aR, aL, eR, eL, LL, LR, KL, KR, L, head } = q;
  if (!big) { // flinch
    const w = Math.min(1, e / 0.04) * (1 - sm(u, 0.35, 1)); U.x += F * 0.36 * w; U.y += S * 0.34 * w; U.z -= S * 0.1 * w; b.rotation.x += F * 0.1 * w; b.position.y -= 0.05 * w; head.rotation.x = F * 0.34 * w; KL.x += 0.28 * w; KR.x += 0.28 * w;
    if (M) { H.position.y -= 0.07 * w; H.position.z -= 0.07 * w; H.rotation.y += S * 0.25 * w; } else { eR.x -= 0.35 * w; eL.x -= 0.35 * w; } return;
  }
  const hit = e < 0.05 ? e / 0.05 : Math.exp(-(e - 0.05) * 5.5), low = sm(u, 0.04, 0.28) * (1 - sm(u, 0.62, 1)), s1 = bump(u, 0.05, 0.42), s2 = bump(u, 0.36, 0.76), sway = Math.sin(e * 10.5) * low;
  // the chest is thrown, then hangs forward over the knees while the feet search for the ground
  U.x += F * 0.36 * hit + 0.26 * low * (1 - hit); U.y += S * (0.5 * hit - 0.2 * low * (1 - hit)); U.z += -S * 0.3 * hit + 0.13 * sway;
  b.rotation.x += F * 0.17 * hit + 0.04 * low; b.rotation.z += -S * 0.12 * hit + 0.07 * sway; b.position.y -= 0.12 * low + 0.03 * hit; b.position.z += F * 0.12 * hit;
  head.rotation.x = F * 0.42 * hit + 0.3 * low * (1 - hit); head.rotation.z += -S * 0.22 * hit + 0.1 * sway;
  // two stumbling steps: backward when it came from the front, forward when it came from behind (a leg swings back with +)
  const A = S > 0 ? [LR, KR, LL, KL] : [LL, KL, LR, KR], d = -F, k = 1 - sm(u, 0.7, 1);
  A[0].x += d * (0.62 * s1 + 0.3 * sm(u, 0.2, 0.4) * k); A[1].x += 0.75 * s1 + 0.24 * low; A[2].x += d * (0.58 * s2 - 0.26 * sm(u, 0.05, 0.2) * (1 - sm(u, 0.4, 0.6))); A[3].x += 0.7 * s2 + 0.26 * low;
  LL.z += 0.13 * low; LR.z -= 0.13 * low;
  // the arms fly open, then come in again
  if (M) { H.position.x -= 0.13 * hit; H.position.y += 0.05 * hit - 0.16 * low; H.position.z -= 0.13 * hit; H.rotation.y -= 0.5 * hit; H.rotation.x += 0.55 * hit + 0.3 * low; }
  else if (f.twohand) { H.position.y += 0.08 * hit - 0.13 * low; H.position.z -= 0.1 * hit; H.rotation.x -= 0.4 * hit; H.rotation.z += S * 0.3 * hit; }
  if (!f.twohand) { L[0] += 0.24 * hit; L[1] += 0.14 * hit - 0.12 * low; L[2] -= 0.18 * hit; aL.z += 0.95 * hit + 0.2 * low; aL.x -= 0.35 * hit - 0.15 * sway; eL.x -= 0.5 * hit + 0.5 * low; }
  if (!M && !f.twohand) { aR.z -= 0.95 * hit + 0.2 * low; aR.x -= 0.35 * hit + 0.15 * sway; eR.x -= 0.5 * hit + 0.5 * low; }
}
