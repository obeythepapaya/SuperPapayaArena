'use strict';
// ================= momentum between one movement and the next =================
// (user, 2026-12-31: "make sure you go from the standing / walking, transitioning into those skill / light / heavys / jumps / crouch / dolphin dive flawlessly. with every weapon")
// Whatever a pose asks for, the weapon and the legs cannot change their speed from one picture to the next by more than a body could. What they are behind by is made up within about a fifth of a second. In the blow itself the weapon is free: it lands where and when it always did. Looks only.
// Checked by dev/strict.code.
const Inertia = (() => {
  const V = THREE.Vector3, Q = THREE.Quaternion, ID = new Q(), a = new V(), b = new V(), q = new Q(), r = new Q(), IN = 1 / 39.37, I = { on: !/[?&]noinertia\b/.test(location.search) };
  const mk = () => ({ t: -9, n: 0, d1: new V(), d2: new V(), o: new V(), v: new V(), T: new V() }), mq = () => ({ t: -9, n: 0, d1: new Q(), d2: new Q(), o: new Q() });
  // a place: at most [lim] meters of change of speed in a picture of a sixtieth of a second
  function place(s, p, dt, lim, w) {
    if (!(G.time - s.t < 0.12)) s.n = 0; s.t = G.time; const k = dt * 60; if (s.n < 2) { s.d2.copy(s.n ? s.d1 : p); s.d1.copy(p); s.o.set(0, 0, 0); s.v.set(0, 0, 0); s.n++; return; }
    a.copy(s.v).addScaledVector(s.o, w).multiplyScalar(dt); const e = Math.exp(-w * dt); b.copy(s.o); s.o.add(a).multiplyScalar(e); s.v.addScaledVector(a, -w).multiplyScalar(e); // (what it is behind by, going to nothing without a jerk)
    s.T.copy(p); p.add(s.o); a.copy(s.d1).multiplyScalar(2).sub(s.d2); /* (where it would go on to by itself; an uneven picture counts as an even one) */ const d = p.distanceTo(a), m = lim * Math.max(k, k * k); if (d > m) { p.sub(a).multiplyScalar(m / d).add(a); s.o.copy(p).sub(s.T); s.v.copy(s.o).sub(b).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 6); }
    if (s.o.length() > 0.45) { s.o.setLength(0.45); p.copy(s.T).add(s.o); } s.d2.copy(s.d1); s.d1.copy(p);
  }
  // a direction: at most [lim] radians
  function turn(s, x, dt, lim, w) {
    if (!(G.time - s.t < 0.12)) s.n = 0; s.t = G.time; const k = dt * 60; if (s.n < 2) { s.d2.copy(s.n ? s.d1 : x); s.d1.copy(x); s.o.identity(); s.n++; return; }
    s.o.slerp(ID, 1 - Math.exp(-w * 0.62 * dt)); q.copy(x); x.premultiply(s.o); r.copy(s.d2).invert().premultiply(s.d1).multiply(s.d1); // (the same turn once more)
    const d = r.angleTo(x), m = lim * Math.max(k, k * k); if (d > m) { r.slerp(x, m / d); x.copy(r); s.o.copy(x).multiply(q.invert()); } s.d2.copy(s.d1); s.d1.copy(x);
  }
  const num = (s, x, dt, lim, w) => { if (!(G.time - s.t < 0.12)) s.n = 0; s.t = G.time; const k = dt * 60; if (s.n < 2) { s.d2 = s.n ? s.d1 : x; s.d1 = x; s.o = 0; s.n++; return x; } s.o *= Math.exp(-w * 0.62 * dt); let y = x + s.o; const p = 2 * s.d1 - s.d2, m = lim * Math.max(k, k * k); if (Math.abs(y - p) > m) { y = p + Math.sign(y - p) * m; s.o = y - x; } s.d2 = s.d1; s.d1 = y; return y; };
  // how free it is now: 1 = at rest, more inside a move, no limit in the blow itself
  const free = (f) => { const c = f._sw, x = f.act; if (!x) return 1; if (x.kind === 'swap' || x.kind === 'drink') return 1; if (c && c.at != null) { const [s0, s1] = swingWindow(c.at, c.cut); const d = c.t < s0 ? s0 - c.t : c.t > s1 ? c.t - s1 : 0; return lerp(4, 1.35, clamp(d / 0.12, 0, 1)); } return 1.35; };
  const ok = (f) => I.on && f.skel && f.alive && !f.beast && !f.boss && f._near !== false && !f.has('down') && !(f._tuneLive && f._tuneLive.on);
  // the weapon, right before the hands take hold of it: so the hands come along and stay on it
  I.hold = (f) => {
    const s = f._inH || (f._inH = { p: mk(), q: mq(), a: { t: -9, n: 0 }, b: { t: -9, n: 0 }, t: -9, wid: '' }); if (!ok(f) || f.gun || !(f.twohand || MELEE[f.wid])) { s.p.n = s.q.n = 0; s.t = G.time; return; }
    const dt = clamp(G.time - s.t, 0, 0.1); if (dt < 0.002) { if (s.D) { f.hold.position.copy(s.D); f.hold.quaternion.copy(s.E); } return; } s.t = G.time; if (s.wid !== f.wid) { s.wid = f.wid; s.p.n = s.q.n = s.a.n = s.b.n = 0; }
    const k = free(f) * (f._roll ? 1.9 : 1); place(s.p, f.hold.position, dt, 1.9 * IN * k, 15); turn(s.q, f.hold.quaternion, dt, 0.088 * k, 15);
    if (f.twohand && f.grips) { f.gripAt = num(s.a, f.gripAt ?? f.grips[0], dt, 1.3 * IN * k, 15); f.gripL = num(s.b, f.gripL ?? f.grips[1], dt, 1.3 * IN * k, 15); }
    (s.D || (s.D = new V())).copy(f.hold.position); (s.E || (s.E = new Q())).copy(f.hold.quaternion);
  };
  // the legs, after the feet have found their places
  I.legs = (f, dt) => {
    const s = f._inL || (f._inL = [mq(), mq(), { t: -9, n: 0 }, { t: -9, n: 0 }]); if (!ok(f)) { for (const x of s) x.n = 0; return; } if (!(dt >= 0.002)) return; const k = f._roll || (f.act && f.act.anim === 'dive') ? 2.1 : f.act ? 1.45 : 1;
    [f.legL, f.legR].forEach((l, i) => { turn(s[i], l.quaternion, dt, 0.085 * k, 19); const lo = l.userData.low.rotation; lo.x = Math.max(0, num(s[i + 2], lo.x, dt, 0.13 * k, 19)); });
  };
  return I;
})();
