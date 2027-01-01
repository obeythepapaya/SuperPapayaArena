'use strict';
// ================= the whole body behind a blow (user, 2026-12-27) =================
// The blade's path stays the one in swing.js (what you see is what hits). This is only the body under it: the hips turn first, the shoulders come after, the weight goes from the back foot onto the front one, the knees take it.
// It lies on top of the finished pose, after the smoothing: the hips turn over feet that stay where they are, and the weapon is turned back by as much, so its path does not change by an inch.
//   key = [how far the hips turn (+ = to the left), how far the trunk bends to the side (+ = to the right), weight (+ = onto the front foot, m), how deep the knees go]
const BodySwing = {
  KEYS: {
    gsA: { w: [-0.62, 0.12, -0.08, 0.35], m: [0.12, -0.02, 0.06, 0.8], e: [0.7, -0.16, 0.13, 1.1] },
    gsB: { w: [0.66, -0.16, -0.05, 1.05], m: [-0.1, 0.02, 0.06, 0.85], e: [-0.62, 0.14, 0.11, 0.55] },
    gsC: { w: [-0.34, 0.05, -0.11, 0.15], m: [0.06, 0, 0.08, 0.8], e: [0.28, -0.05, 0.19, 1.4] },
    axA: { w: [-0.6, 0.12, -0.1, 0.55], m: [0.12, -0.02, 0.07, 0.95], e: [0.62, -0.14, 0.16, 1.2] },
    axB: { w: [0.6, -0.14, -0.02, 1.15], m: [-0.1, 0.02, 0.07, 0.95], e: [-0.6, 0.14, 0.13, 0.85] },
    axC: { w: [-0.36, 0.06, -0.13, 0.2], m: [0.06, 0, 0.09, 0.9], e: [0.26, -0.05, 0.2, 1.35] },
    // the war hammer: the slowest and the deepest
    hmA: { w: [-0.74, 0.16, -0.12, 0.7], m: [0.12, -0.02, 0.08, 1.0], e: [0.8, -0.2, 0.17, 1.4] },
    hmB: { w: [-0.42, 0.07, -0.15, 0.2], m: [0.06, 0, 0.1, 1.0], e: [0.32, -0.06, 0.23, 1.8] },
    // thrusts: the hips drive the back hand forward, the weight goes a long way onto the front foot
    stabH: { w: [-0.82, 0.08, -0.22, 1.35], m: [0.12, 0, 0.12, 1.2], e: [0.64, -0.06, 0.32, 1.85] },
    spA: { w: [-0.42, 0.04, -0.12, 0.75], m: [0.22, 0, 0.12, 0.9], e: [0.34, -0.03, 0.18, 1.0] },
    spB: { w: [-0.44, 0.05, -0.12, 0.8], m: [0.24, 0, 0.12, 0.85], e: [0.36, -0.04, 0.18, 0.95] },
    spC: { w: [-0.58, 0.06, -0.18, 1.1], m: [0.28, 0, 0.18, 1.15], e: [0.46, -0.05, 0.27, 1.45] },
    // sword and shield: the shield is up in front while the sword goes back, and opens to the side as it comes through
    snA: { w: [-0.52, 0.1, -0.08, 0.4], m: [0.1, -0.02, 0.06, 0.8], e: [0.6, -0.14, 0.14, 1.1], L: [[0.2, 1.34, 0.4], [0.5, 1.16, -0.06]] },
    snB: { w: [0.6, -0.14, -0.04, 1.05], m: [-0.1, 0.02, 0.06, 0.85], e: [-0.54, 0.12, 0.1, 0.55], L: [[0.46, 1.12, 0.02], [0.24, 1.32, 0.4]] },
    snC: { w: [-0.42, 0.06, -0.12, 0.25], m: [0.08, 0, 0.08, 0.9], e: [0.34, -0.06, 0.22, 1.5], L: [[0.16, 1.42, 0.42], [0.48, 1.1, -0.08]] },
    // one hand on the weapon: the free arm is the counterweight, out in front while the axe goes back, thrown behind as it comes through (L = where that hand is, wound up and at the end)
    haA: { w: [-0.6, 0.12, -0.08, 0.45], m: [0.12, -0.02, 0.06, 0.85], e: [0.72, -0.18, 0.14, 1.2], L: [[0.26, 1.36, 0.44], [0.56, 1.12, -0.32]] },
    haB: { w: [0.68, -0.16, -0.04, 1.15], m: [-0.1, 0.02, 0.06, 0.9], e: [-0.62, 0.14, 0.1, 0.6], L: [[0.55, 1.1, -0.26], [0.3, 1.3, 0.42]] },
    haC: { w: [-0.62, 0.1, -0.09, 0.75], m: [0.12, -0.02, 0.06, 1.0], e: [0.74, -0.14, 0.14, 1.3], L: [[0.26, 1.3, 0.44], [0.58, 1.1, -0.32]] },
    haD: { w: [-0.4, 0.06, -0.12, 0.2], m: [0.08, 0, 0.08, 0.9], e: [0.36, -0.06, 0.2, 1.5], L: [[0.2, 1.5, 0.44], [0.52, 1.04, -0.34]] }
  },
  // the same for the skills and heavy attacks of a weapon, by the path they use (studied 2026-12-27: in the best of them the whole body coils low, then opens; ours stood nearly upright)
  SKILL: { gsword: {
    // (user, 2027-01-01: the greatsword's skills with more weight: wound up lower, the whole body thrown after the blade, caught deep)
    sweep: { w: [-0.74, 0.16, -0.13, 1.1], m: [0.12, -0.02, 0.09, 1.1], e: [0.78, -0.18, 0.20, 1.55] },
    sweep2: { w: [0.62, -0.15, -0.07, 1.15], m: [-0.1, 0.02, 0.07, 0.95], e: [-0.60, 0.13, 0.13, 1.0] },
    chop: { w: [-0.34, 0.05, -0.11, 0.3], m: [0.06, 0, 0.08, 0.85], e: [0.28, -0.05, 0.19, 1.4] },
    upper: { w: [-0.62, 0.14, -0.12, 2.05], m: [0, 0, 0.12, 1.1], e: [0.42, -0.08, 0.12, 0.05], f: [-0.3, 0.08, -0.05, 0.75] }, // (f: the weight of the blade settles over the shoulder, the knees give)
    poke: { w: [-0.68, 0.08, -0.18, 1.25], m: [0.12, 0, 0.14, 1.2], e: [0.5, -0.05, 0.28, 1.65] }
  }, hammer: {
    sweep: { w: [-0.74, 0.16, -0.12, 0.95], m: [0.12, -0.02, 0.08, 1.0], e: [0.8, -0.2, 0.17, 1.4] },
    // the slams end down over the hammer
    chop: { w: [-0.42, 0.07, -0.16, 0.35], m: [0.06, 0, 0.1, 1.1], e: [0.3, -0.06, 0.24, 2.0] },
    throw: { w: [-0.62, 0.12, -0.15, 0.55], m: [0.12, 0, 0.08, 0.85], e: [0.56, -0.12, 0.22, 1.4], L: [[0.2, 1.5, 0.5], [0.54, 1.06, -0.3]] }
  }, gaxe: {
    sweep: { w: [-0.68, 0.14, -0.1, 0.85], m: [0.12, -0.02, 0.07, 0.95], e: [0.74, -0.16, 0.14, 1.25] },
    sweep2: { w: [0.68, -0.16, -0.05, 1.05], m: [-0.1, 0.02, 0.07, 0.95], e: [-0.66, 0.14, 0.12, 0.9] },
    chop: { w: [-0.38, 0.06, -0.13, 0.35], m: [0.06, 0, 0.09, 0.9], e: [0.3, -0.05, 0.21, 1.6] },
    cleave: { w: [-0.66, 0.14, -0.13, 0.45], m: [0.1, -0.02, 0.09, 1.0], e: [0.62, -0.16, 0.22, 1.6] },
    haul: { w: [-0.72, 0.16, -0.10, 1.35], m: [0.1, 0, 0.09, 1.1], e: [0.62, -0.14, 0.14, 0.45] },
    // reached out over the front knee, then hauled back with the hips
    reap: { w: [-0.4, 0.08, -0.1, 0.85], m: [0.4, -0.08, 0.24, 1.6], e: [-0.42, 0.08, -0.1, 1.0] },
    // the slap shot
    puck: { w: [-0.78, 0.14, -0.1, 0.9], m: [0.1, 0, 0.09, 1.2], e: [0.8, -0.18, 0.15, 0.85] }
  }, spear: {
    sweep: { w: [-0.62, 0.12, -0.09, 0.85], m: [0.1, -0.02, 0.06, 0.9], e: [0.66, -0.14, 0.13, 1.15] },
    sweep2: { w: [0.62, -0.14, -0.05, 0.95], m: [-0.1, 0.02, 0.06, 0.9], e: [-0.6, 0.12, 0.1, 0.9] },
    poke: { w: [-0.62, 0.06, -0.14, 0.6], m: [0.08, 0, 0.09, 0.95], e: [0.48, -0.05, 0.22, 1.25] },
    throw: { w: [-0.6, 0.12, -0.15, 0.55], m: [0.12, 0, 0.08, 0.85], e: [0.56, -0.12, 0.24, 1.45], L: [[0.2, 1.5, 0.52], [0.54, 1.06, -0.3]] }
  }, sns: {
    slash: { w: [-0.56, 0.12, -0.1, 0.7], m: [0.12, -0.02, 0.06, 0.9], e: [0.62, -0.14, 0.14, 1.15], L: [[0.2, 1.34, 0.4], [0.5, 1.16, -0.06]] },
    slash2: { w: [0.58, -0.14, -0.04, 0.95], m: [-0.1, 0.02, 0.06, 0.9], e: [-0.54, 0.12, 0.1, 0.8], L: [[0.46, 1.12, 0.02], [0.24, 1.32, 0.4]] },
    chop1: { w: [-0.42, 0.06, -0.12, 0.3], m: [0.08, 0, 0.08, 0.9], e: [0.34, -0.06, 0.22, 1.5], L: [[0.16, 1.42, 0.42], [0.48, 1.1, -0.08]] },
    thrust: { w: [-0.58, 0.06, -0.14, 0.6], m: [0.08, 0, 0.09, 0.95], e: [0.46, -0.05, 0.21, 1.25] },
    rise1: { w: [-0.64, 0.14, -0.1, 1.75], m: [0, 0, 0.08, 1.0], e: [0.44, -0.1, 0.08, 0.15], f: [-0.3, 0.08, -0.04, 0.65], L: [[0.24, 1.2, 0.36], [0.5, 1.14, -0.1]] },
    shswipe: { w: [0.78, -0.12, -0.1, 1.2], m: [-0.1, 0, 0.07, 0.95], e: [-0.64, 0.12, 0.16, 1.05] }
  }, hatchet: {
    slash: { w: [-0.6, 0.12, -0.1, 0.75], m: [0.12, -0.02, 0.06, 0.9], e: [0.7, -0.16, 0.14, 1.2], L: [[0.26, 1.34, 0.44], [0.56, 1.12, -0.32]] },
    slash2: { w: [0.62, -0.15, -0.04, 1.0], m: [-0.1, 0.02, 0.06, 0.9], e: [-0.6, 0.13, 0.1, 0.85], L: [[0.55, 1.1, -0.26], [0.3, 1.3, 0.4]] },
    chop1: { w: [-0.4, 0.06, -0.12, 0.3], m: [0.08, 0, 0.08, 0.9], e: [0.36, -0.06, 0.2, 1.5], L: [[0.2, 1.5, 0.44], [0.52, 1.04, -0.34]] },
    mill: { w: [-0.46, 0.1, -0.08, 0.35], m: [0.08, 0, 0.08, 0.95], e: [0.38, -0.08, 0.19, 1.5], L: [[0.24, 1.44, 0.42], [0.54, 1.06, -0.34]] },
    // thrown: the hip opens, the axe leaves off the front foot, the free arm goes back
    thAxe: { w: [-0.42, 0.08, -0.07, 0.4], m: [0.1, 0, 0.03, 0.5], e: [0.42, -0.07, 0.05, 0.55], L: [[0.24, 1.5, 0.58], [0.44, 1.2, 0.02]] },
    thHurl: { w: [-0.6, 0.12, -0.14, 0.5], m: [0.12, 0, 0.07, 0.8], e: [0.54, -0.12, 0.13, 1.0], L: [[0.22, 1.5, 0.5], [0.54, 1.06, -0.34]] },
    thSpin: { w: [-0.6, 0.12, -0.1, 0.5], m: [0.1, 0, 0.06, 0.7], e: [0.6, -0.14, 0.15, 1.1], L: [[0.24, 1.44, 0.5], [0.54, 1.08, -0.3]] },
    thUnder: { w: [-0.5, 0.12, -0.08, 1.1], m: [0.06, 0, 0.06, 0.7], e: [0.42, -0.1, 0.1, 0.3], L: [[0.28, 1.3, 0.46], [0.52, 1.2, -0.24]] }
  }, fire: {
    // the staff in both hands: every fireball is thrown from the hips, in turns over the shoulder and from the side; the charged one is wound up low beside the back leg (studied 2026-12-27)
    castA: { w: [-0.6, 0.12, -0.12, 0.55], m: [0.06, -0.02, 0.06, 0.8], e: [0.5, -0.12, 0.18, 1.15] },
    castB: { w: [-0.72, -0.08, -0.1, 0.8], m: [0.1, 0.02, 0.06, 0.9], e: [0.58, 0.08, 0.17, 1.05] },
    castH: { w: [-0.8, 0.2, -0.17, 1.7], m: [0.1, 0, 0.08, 1.2], e: [0.62, -0.12, 0.24, 1.4] },
    fUplift: { w: [-0.46, 0.14, 0.05, 2.1], m: [0, 0, 0.08, 1.2], e: [0.3, -0.06, -0.02, 0.25], f: [0.1, 0, 0, 0.5] },
    fSky: { w: [-0.3, 0.06, -0.06, 0.4], m: [0, 0, 0, 0.3], e: [0.3, -0.06, 0.12, 0.9] },
    fHurl: { w: [-0.72, 0.16, -0.18, 1.0], m: [0.1, 0, 0.08, 1.0], e: [0.62, -0.16, 0.26, 1.6] },
    fSlam: { w: [-0.3, 0, -0.04, 0.2], m: [0, 0, 0.04, 0.9], e: [0.2, 0, 0.08, 1.5] }
  }, ice: {
    // the bare hands: the same body behind every spell (2026-12-28). A shot goes from the back foot through the hip into the palm, in turns from both sides
    castA: { w: [-0.56, 0.1, -0.12, 0.6], m: [0.08, -0.02, 0.06, 0.8], e: [0.5, -0.1, 0.2, 1.2] },
    castB: { w: [-0.34, -0.12, -0.06, 1.0], m: [0.1, 0.02, 0.07, 0.9], e: [0.62, 0.08, 0.17, 0.95] },
    castH: { w: [-0.78, 0.16, -0.2, 1.7], m: [0.1, 0, 0.08, 1.2], e: [0.62, -0.12, 0.28, 1.6] },
    iWave: { w: [-0.5, 0.12, -0.1, 1.9], m: [0.05, 0, 0.08, 1.2], e: [0.4, -0.08, 0.14, 0.5] },
    iSky: { w: [-0.16, 0, -0.08, 0.1], m: [0, 0, 0.02, 0.5], e: [0.16, 0, 0.16, 1.6] },
    iFan: { w: [-0.72, 0.14, -0.08, 0.9], m: [0, 0, 0.04, 1.0], e: [0.7, -0.14, 0.12, 1.2] },
    iTotem: { w: [-0.2, 0, 0.06, 2.0], m: [0, 0, 0.05, 1.5], e: [0.14, 0, -0.04, 0.3] },
    iSlam: { w: [-0.2, 0, -0.05, 0.1], m: [0, 0, 0.08, 1.1], e: [0.16, 0, 0.14, 1.7] }
  }, void: {
    castA: { w: [-0.6, 0.12, -0.12, 0.7], m: [0.08, -0.02, 0.06, 0.8], e: [0.54, -0.12, 0.2, 1.2] },
    castB: { w: [-0.36, -0.12, -0.06, 1.0], m: [0.1, 0.02, 0.07, 0.9], e: [0.66, 0.1, 0.17, 1.0] },
    castH: { w: [-0.82, 0.18, -0.2, 1.8], m: [0.1, 0, 0.08, 1.2], e: [0.66, -0.14, 0.28, 1.6] },
    vOpen: { w: [-0.1, 0, 0.1, 1.5], m: [0, 0, 0.04, 1.2], e: [0.12, 0, -0.04, 0.9] },
    vScream: { w: [0.16, 0, -0.12, 1.9], m: [0, 0, 0.06, 1.1], e: [-0.1, 0, 0.22, 1.0] },
    vOrb: { w: [-0.8, 0.16, -0.16, 1.4], m: [0.08, 0, 0.08, 1.1], e: [0.48, -0.1, 0.26, 1.4] },
    vTether: { w: [0.4, -0.06, 0.1, 0.6], m: [0, 0, 0.06, 0.8], e: [-0.62, 0.14, -0.16, 1.5] },
    vClaw: { w: [-0.7, 0.18, -0.12, 0.6], m: [0.1, -0.04, 0.08, 1.0], e: [0.74, -0.2, 0.22, 1.6] }
  } },
  // the staff's shots have no path: this is called from the arm (handcast.js). load = how far a charged one is wound up while you hold it
  /* (the life staff is held and swung like the fire staff) */
  staff(f, a, at, side, load) {
    if (a) return this.aim(f, a.kind === 'heavy' ? 'castH' : side > 0 ? 'castA' : 'castB', a.t, at, a.dur) || 0;
    const w = (this.SKILL[f.wid] || this.SKILL.fire).castH.w, q = f._bsT || (f._bsT = [0, 0, 0, 0]); for (let i = 0; i < 4; i++) q[i] = w[i] * load; f._bsN = G.time; return q[3];
  },
  more(f) { const L = MLIGHT[f.wid]; return L && this.KEYS[L.s[0].anim] ? 0.94 : 0.6; }, // (in a chain the blade goes straight on into the next blow; the others still come a little way back up first)
  LEAD: 0.045, // (the hips are this much ahead of the blade, in the move's own clock)
  at(K, t, at, dur, cut, out, next, F) {
    const [s0, s1] = swingWindow(at, cut), ease = (k) => k * k * (3 - 2 * k), mix = (a, b, k) => { for (let i = 0; i < 4; i++) out[i] = a[i] + (b[i] - a[i]) * k; };
    if (t < s0) { const k = ease(clamp(t / Math.max(0.01, s0), 0, 1)); for (let i = 0; i < 4; i++) out[i] = F[i] + (K.w[i] - F[i]) * k; }
    else if (t < s1) { const u = (t - s0) / (s1 - s0); if (u < 0.5) mix(K.w, K.m, u * 2); else mix(K.m, K.e, u * 2 - 1); }
    else if (K.f && !next) { const u = clamp((t - s1) / Math.max(0.05, dur - s1), 0, 1); if (u < 0.5) mix(K.e, K.f, ease(u * 2)); else { const k = ease(clamp((u - 0.6) / 0.4, 0, 1)); for (let i = 0; i < 4; i++) out[i] = K.f[i] * (1 - k); } }
    else { const k = ease(clamp(((t - s1) / Math.max(0.05, dur - s1) - 0.3) / 0.7, 0, 1)); for (let i = 0; i < 4; i++) out[i] = lerp(K.e[i], next ? next.w[i] * 0.94 : 0, k); }
    return out;
  },
  // the free hand of a one-handed weapon (out = its place, from wherever the pose put it)
  hand(f, name, t, at, dur, cut, out) {
    const K = this.KEYS[name] || (this.SKILL[f.wid] && this.SKILL[f.wid][name]), L = K && K.L; if (!L) return; const [s0, s1] = swingWindow(at, cut), ease = (k) => k * k * (3 - 2 * k), a = f.act, M = a && a.more && MLIGHT[f.wid], N = M && this.KEYS[M.s[f.combo % M.s.length].anim], T = N && N.L ? N.L[0] : null;
    for (let i = 0; i < 3; i++) { const r = out[i]; out[i] = t < s0 ? lerp(r, L[0][i], ease(clamp(t / Math.max(0.01, s0), 0, 1))) : t < s1 ? lerp(L[0][i], L[1][i], (t - s0) / (s1 - s0)) : lerp(L[1][i], T ? lerp(r, T[i], 0.6) : r, ease(clamp(((t - s1) / Math.max(0.05, dur - s1) - 0.3) / 0.7, 0, 1))); }
  },
  T: [0, 0, 0, 0],
  // what the body should do now (called while a move with a path runs; else it goes back to nothing)
  aim(f, name, t, at, dur, cut) { const K = this.KEYS[name] || (this.SKILL[f.wid] && this.SKILL[f.wid][name]); if (!K) return 0; const F = f._bsF || (f._bsF = [0, 0, 0, 0]); if (f._bsK !== f._fromKey) { f._bsK = f._fromKey; const on = f._bs && G.time - (f._bsN || -9) < 0.2; for (let i = 0; i < 3; i++) F[i] = on ? f._bs.x[i] : 0; F[3] = on ? f._bsT[3] : 0; } /* (it starts from where the last blow left the body) */ let next = null; const a = f.act, L = a && a.more && MLIGHT[f.wid]; if (L) next = this.KEYS[L.s[f.combo % L.s.length].anim]; const q = f._bsT || (f._bsT = [0, 0, 0, 0]); this.at(K, t + this.LEAD, at, dur, cut, q, next, F); f._bsN = G.time; return q[3]; },
  put(f, dt, b, U, H, LL, LR) {
    const B = f._bs || (f._bs = { x: [0, 0, 0], v: [0, 0, 0] }), on = f._bsN === G.time && !f._roll && !f.has('down') && !(f.yOff > 0.05), T = on ? f._bsT : this.T, w = on ? 40 : 14, e = Math.exp(-w * dt); // (a soft spring: no joint is ever yanked)
    for (let i = 0; i < 3; i++) { const d = B.x[i] - T[i], q = (B.v[i] + w * d) * dt; B.x[i] = T[i] + (d + q) * e; B.v[i] = (B.v[i] - w * q) * e; }
    f._hip = 0; if (f._roll || Math.abs(B.x[0]) + Math.abs(B.x[1]) + Math.abs(B.x[2]) < 0.002) return;
    const run = 1 - 0.55 * clamp((f._mv ? f._mv.sp - 2 : 0) / 3, 0, 1), h = f._hip = B.x[0] * run, c = Math.cos(h), s = Math.sin(h), x = H.position.x, z = H.position.z - B.x[2]; // (on the run the legs keep running: less of it)
    b.rotation.y += h; b.position.z += B.x[2]; U.y -= h; U.z += B.x[1]; LL.y -= h; LR.y -= h; { const k = 0.125 * s, m = B.x[2] * 1.05; LL.x += m - k; LR.x += m + k; } /* (the hip joints move forward and back with the turn: the feet do not) */ H.position.x = x * c - z * s; H.position.z = x * s + z * c; H.rotation.y -= h;
  }
};
{ const S = BodySwing.SKILL.sns, free = { L: [[0.24, 1.36, 0.42], [0.54, 1.12, -0.22]] }; BodySwing.SKILL.void = { ...BodySwing.SKILL.void, slash: { ...S.slash, ...free }, slash2: { ...S.slash2, L: [[0.52, 1.1, -0.2], [0.28, 1.3, 0.4]] }, thrust: { ...S.thrust, ...free } }; } // (the void blade: a sword in one hand, the free arm is the counterweight)
{ const F = BodySwing.SKILL.fire; BodySwing.SKILL.life = { ...F, lHurl: F.fHurl, lCall: F.fHurl, lSlam: F.fSlam, lSet: F.fSlam }; } // (the life staff: the same two hands on the same long wood)
