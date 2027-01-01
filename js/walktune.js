'use strict';
// ================= the walk, adjustable (user, 2026-12-31: "its wonky ... i need to make it look a lot more professional ... the back isnt positioned properly. arms are floppy and need stiffness") =================
// Set by hand in dev/walk.html and saved below, for woman and man, walking and running apart; one weapon can have its own, otherwise 'all' counts. Looks only: how fast one moves is not touched.
// It lies on top of moves.js and movestyles.js, so with every value at its start the walk is exactly what it was.
//   lean  whole body forward (degrees)   back  upper back forward (+) or straightened (-)   head  chin down (+)   side  left shoulder forward   height  hips up or down (inches)
//   twist, hips, sway, bob  how much of the shoulder turn, hip turn, rocking and bouncing is left (1 = as it was)   firm  0 to 1: arms and weapon held still, as one with the chest   follow  0 to 1: the weapon goes with the chest
//   swing  how far a free arm swings   step  length of the steps (shorter = quicker, the feet keep their hold on the ground)   lift  how high the feet come   wide  feet apart (inches)
//   join  0 to 1: how much the hips turn along with the shoulders (they had stood up to 50 degrees apart, all of it wrung out of the short waist: user, 2026-12-31, "something here looks off", "that doesnt look natural")   tuck  the pelvis comes up under the back, which takes the hollow out of it (degrees)
//   arms  sword and shield: how much both arms pump with the run, up in front and down behind, each against the leg on its side (user, 2026-12-31: "usually left and right arm go up and down, not about side to side. im not really seeing any of that")
const WalkTune = (() => {
  const ZERO = { lean: 0, back: 0, head: 0, side: 0, height: 0, twist: 1, hips: 1, sway: 1, bob: 1, firm: 0, follow: 0, swing: 1, step: 1, lift: 1, wide: 0, join: 0.55, tuck: 5, arms: 1 }, KEYS = Object.keys(ZERO), IN = 1 / 39.37, D = Math.PI / 180;
  const Q0 = new THREE.Quaternion(), QI = new THREE.Quaternion(), ID = new THREE.Quaternion(), P = new THREE.Vector3(), XX = new THREE.Vector3(1, 0, 0), W = { ZERO, KEYS, live: null, off: false };
  const slot = (f, mode) => { const b = f.look && f.look.body === 1 ? 'woman' : 'man', o = (w) => SAVED_WALK[w] && (SAVED_WALK[w][b] || SAVED_WALK[w].woman); const t = o(f.wid) || o('all'); return t ? t[mode] || t[mode === 'run' ? 'walk' : 'run'] : null; };
  // what counts now: between the walk and the run it goes over softly
  const now = (f, speed) => { const n = f._wt || (f._wt = { ...ZERO }); if (W.off || !f.skel || f.beast || f.boss) { Object.assign(n, ZERO); return n; } const L = W.live && f === G.player ? W.live : null, a = L || slot(f, 'walk') || ZERO, b = L || slot(f, 'run') || ZERO; let u = clamp((speed - 2.4) / 2.4, 0, 1); u = u * u * (3 - 2 * u); for (const k of KEYS) n[k] = lerp(a[k] ?? ZERO[k], b[k] ?? ZERO[k], u); return n; };
  const weight = Moves.weight, body = Moves.body, feet = Moves.feet, arm = Moves.arm;
  Moves.weight = (f, V, speed, dt) => { const n = now(f, speed), r = weight(f, V, speed, dt); f._mvs *= n.step; return r; };
  Moves.body = (f, speed, W3, b, U) => {
    const n = f._wt; if (!n) return body(f, speed, W3, b, U); const uy = U.y, uz = U.z, by = b.rotation.y, bz = b.rotation.z, px = b.position.x; body(f, speed, W3, b, U); const k = f._mvk || 0; if (!k) { f._wtY = null; return; }
    U.y = uy + (U.y - uy) * n.twist; U.z = uz + (U.z - uz) * n.sway; b.rotation.y = by + (b.rotation.y - by) * n.hips; b.rotation.z = bz + (b.rotation.z - bz) * n.sway; b.position.x = px + (b.position.x - px) * n.sway;
    { const t = clamp(f._wtTw || 0, -0.9, 0.9) * n.join * k; b.rotation.y += t; U.y -= t; const c = n.tuck * D * k, x0 = b.rotation.x; b.rotation.x -= c; U.x += c; b.position.z += 1.03 * (Math.sin(x0) - Math.sin(b.rotation.x)); } // (the legs are set after this, so the feet stay where they are)
    const mid = f._wtY = lerp(f._wtY ?? b.position.y, b.position.y, 0.05); b.position.y = lerp(b.position.y, mid + (b.position.y - mid) * n.bob, k) + n.height * IN * k; const bk = 1 - 0.6 * ((f._mv && f._mv.bk) || 0); b.rotation.x += n.lean * D * k * bk; U.x += n.back * D * k; const s = n.side * D * k * (f.act || f.blocking ? 0.3 : 1); b.rotation.y -= s * 0.45; U.y -= s * 0.55; if (f.head) f.head.rotation.y += s * 0.9;
  };
  Moves.feet = (f, speed, V, b) => { const n = f._wt; if (!n) return feet(f, speed, V, b); const g = Gait.of, S0 = g(f), w = S0.wide, d = n.wide * IN * 0.5; let S1 = f._wtS; if (d) { S1 = f._wtS = Object.assign(S1 || {}, S0); S1.wide = w + d; Gait.of = () => S1; } const read = Moves.liftBy; W.lift = n.lift; try { feet(f, speed, V, b); } finally { Gait.of = g; W.lift = 1; Moves.liftBy = read; } };
  Moves.arm = (f, speed) => { arm(f, speed); const n = f._wt; if (n && f._fk) f._fk *= clamp(n.swing * (1 - 0.85 * n.firm), 0, 1.3); };
  // the arms: what makes the weapon nod, lag and tremble while one walks is taken back by `firm`
  for (const name of ['weigh', 'alive']) { const old = Gait[name]; Gait[name] = function (f, dt, a3, a4) { const H = f.hold, n = f._wt, q = n ? n.firm * (f._mvk || 0) : 0; if (q < 0.01 || !H) return old.apply(this, arguments); P.copy(H.position); Q0.copy(H.quaternion); old.apply(this, arguments); H.position.lerp(P, q); H.quaternion.slerp(Q0, q); }; }
  const of = Gait.of; Gait.of = (f) => { const S = of(f), n = f._wt; if (!n || !(n.firm > 0.01) || !S.pump) return S; const o = f._wtP || (f._wtP = {}); if (f._wtP0 !== S) { for (const k in o) delete o[k]; f._wtP0 = S; } Object.assign(o, S); o.pump = S.pump.map(v => v * (1 - n.firm)); return o; };
  // right before the hands take hold: the weapon goes along with the swing of the chest, so that shoulders, arms and weapon are one; stiff arms do the same
  W.hold = (f) => {
    const n = f._wt, U = f.upper, k = f._mvk || 0; if (!n || !U) return; const m = f._wtQ || (f._wtQ = U.quaternion.clone()), dt = clamp(G.time - (f._wtT ?? G.time), 0, 0.1); f._wtT = G.time; m.slerp(U.quaternion, 1 - Math.exp(-dt * 0.6));
    const g = (1 - (1 - n.follow) * (1 - n.firm)) * k * (f.act || f.blocking || f._roll || f.gun ? 0 : 1); if (g > 0.01 && f.twohand) { QI.copy(U.quaternion).multiply(Q0.copy(m).invert()); Q0.copy(ID).slerp(QI, g); const H = f.hold; P.copy(H.position); P.y -= WAIST; P.applyQuaternion(Q0); P.y += WAIST; H.position.copy(P); H.quaternion.premultiply(Q0); }
  };
  // (how far the chest is turned against the hips in the finished pose, without what the hips have already taken over: for the next picture)
  W.wrung = (f, dt) => { const n = f._wt, k = f._mvk || 0; if (!n || !f.upper) return; const r = f.upper.rotation.y, all = n.join * k < 0.95 ? r / (1 - n.join * k) : r; f._wtTw = k < 0.02 ? 0 : lerp(f._wtTw || 0, clamp(all, -0.9, 0.9), 1 - Math.exp(-dt * 7)); };
  // where the arms are in their swing: +1 = the sword hand in front (the left leg is), -1 = the shield in front. Read off the real feet, so arms and legs cannot drift apart. Not while striking, blocking, or going sideways
  W.pump = (f, speed, dt) => {
    const n = f._wt, k = f._mvk || 0, to = n && !f.act && !f.blocking && !f._roll && !f.aiming && !f.charging ? 1 : 0, e = f._wtA = lerp(f._wtA ?? to, to, 1 - Math.exp(-dt * (to ? 6 : 18))); if (!n || !k || e < 0.01) return 0;
    const d = dt > 0 ? clamp(wrapAngle(f.walk - (f._wtL ?? f.walk)) / dt, -16, 16) : 0; f._wtL = f.walk; const g = f._wtG = lerp(f._wtG ?? d, d, 0.15); /* (the hands come after what they are told by about 0.09 s: they are told that much earlier) */ const D = Moves.read(f.walk + g * 0.09, speed, f._mvs, f._mvw), way = f._mv && Math.abs(Math.cos(f._mv.dr || 0)); return clamp((D[14] - D[19]) / 0.62, -1.15, 1.15) * n.arms * k * e * lerp(0.35, 1, way ?? 1) * lerp(0.55, 1, clamp((speed - 2) / 3, 0, 1)); };
  // (after the eyes have found the enemy: they set the head anew)
  W.head = (f) => { const n = f._wt, k = f._mvk || 0; if (n && n.head && k > 0.01 && f.head && !f._roll) f.head.quaternion.multiply(Q0.setFromAxisAngle(XX, n.head * D * k)); };
  return W;
})();
/* === SAVED_WALK_START === */
const SAVED_WALK = {"all": {"woman": {"walk": {"lean": 2.0, "back": -2.0, "head": 0.0, "side": -10.0, "height": 0.0, "twist": 0.8, "hips": 1.0, "sway": 0.35, "bob": 0.75, "firm": 0.35, "follow": 0.6, "swing": 0.9, "step": 0.91, "lift": 1.0, "wide": 0.0, "join": 0.6, "tuck": 6.0, "arms": 1.0}, "run": {"lean": 2.0, "back": -2.0, "head": 0.0, "side": -10.0, "height": 0.0, "twist": 0.8, "hips": 1.0, "sway": 0.35, "bob": 0.75, "firm": 0.35, "follow": 0.6, "swing": 0.9, "step": 0.91, "lift": 1.0, "wide": 0.0, "join": 0.6, "tuck": 6.0, "arms": 1.0}}, "man": {"walk": {"lean": 2.0, "back": -2.0, "head": 0.0, "side": -10.0, "height": 0.0, "twist": 0.8, "hips": 1.0, "sway": 0.35, "bob": 0.75, "firm": 0.35, "follow": 0.6, "swing": 0.9, "step": 0.91, "lift": 1.0, "wide": 0.0, "join": 0.6, "tuck": 6.0, "arms": 1.0}, "run": {"lean": 2.0, "back": -2.0, "head": 0.0, "side": -10.0, "height": 0.0, "twist": 0.8, "hips": 1.0, "sway": 0.35, "bob": 0.75, "firm": 0.35, "follow": 0.6, "swing": 0.9, "step": 0.91, "lift": 1.0, "wide": 0.0, "join": 0.6, "tuck": 6.0, "arms": 1.0}}}};
/* === SAVED_WALK_END === */
