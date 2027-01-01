'use strict';
// ================= the musket's own things: loading it, the steel trap and the sticky bomb =================
// The whole reload hangs on ONE clock: seconds since the shot (RELOAD - f.reload). The hands, the gun and the sounds all read
// it, and it ends with the click in the moment the gun can fire again.
// It is loaded from above, right before the face (user, 2026-12-31: "reload it on top, pretty close to where your head is ... instead of putting a stick down the musket"): the gun stays at the shoulder, the right hand throws the steel block on top open, the spent
// case and smoke come out, a new round from the pouch goes in under the thumb, the block snaps shut, and the hand is back at the grip. And while you load you are a little slower on your feet ("slight movement speed penalty")
const LOAD = { down: 0.16, reach: 0.30, open: 0.40, pouch: 0.62, over: 0.84, push: 0.95, shut: 1.08, up: 1.22, cock: 1.24, ready: RELOAD - 0.03, slow: 0.85 };
const loadClock = (f) => (f.wid === 'musket' && f.reload > 0 && (!f.has('stance') || f.st.stance.n >= FOCUS_SHOTS) ? RELOAD - f.reload : -1);
// from when to when the gun is down to be loaded (a skill shot, or the round being fired, keeps it at the shoulder)
const loading = (f) => { const t = loadClock(f), a = f.act; return t >= LOAD.down && t < LOAD.up + 0.07 && !(a && ['ability', 'dodge', 'drink'].includes(a.kind)); };
const LOAD_CUES = [[LOAD.open - 0.07, 'rl_open', 1.0], [LOAD.pouch - 0.02, 'rl_paper', 0.6], [LOAD.push - 0.02, 'rl_ram', 0.55], [LOAD.shut - 0.02, 'rl_cock', 1.0], [LOAD.shut, 'rl_open', 0.55], [LOAD.ready, 'rl_ready', 0.9]];
function loadSounds(f, was) { // `was` = the clock a frame ago
  const t = loadClock(f), t1 = t < 0 ? (f.reload <= 0 && was > LOAD.cock ? RELOAD : -1) : t; if (t1 < 0 || was < 0 || t1 < was || !f.alive) return;
  for (const [at, name, vol] of LOAD_CUES) if (was < at && t1 >= at) Sfx3(f, name, vol);
  if (was < LOAD.open && t1 >= LOAD.open && f.breech && f.breech.visible) { const p = f.breech.localToWorld(new V3(0, 0.03, -0.05)), r = new V3(-Math.cos(f.yaw), 0, Math.sin(f.yaw)), v = f.velEst || r; Net.mute++; G.fx.particle(p, new V3(r.x * 1.1 + v.x, 1.7, r.z * 1.1 + v.z), 0xb98a42, 0.02, 0.5, 9, false); for (let i = 0; i < 3; i++) G.fx.particle(p, new V3(rand(-0.2, 0.2) + v.x * 0.5, rand(0.35, 0.7), rand(-0.2, 0.2) + v.z * 0.5), 0xb8b2a8, 0.05, 0.45, -0.4, false); Net.mute--; } // (the spent case and a breath of smoke)
}
Object.assign(SOUNDS, {
  rl_open: (S, d, t) => { S.nz(d, t, 0.03, { f0: 3200, q: 3, vol: 0.35, attack: 0.001 }); S.osc(d, t, 0.03, { f0: 900, f1: 600, vol: 0.14, type: 'square', lp: 3000, attack: 0.001 }); S.osc(d, t + 0.05, 0.06, { f0: 190, f1: 110, vol: 0.2, attack: 0.002 }); },
  rl_pour: (S, d, t) => { S.nz(d, t, 0.14, { f0: 5200, f1: 3600, q: 0.9, vol: 0.24, attack: 0.03 }); },
  rl_ram: (S, d, t) => { S.nz(d, t - 0.09 > 0 ? t : t, 0.05, { f0: 1500, f1: 700, q: 2, vol: 0.28, attack: 0.002 }); S.osc(d, t, 0.07, { f0: 270, f1: 140, vol: 0.32, attack: 0.002 }); S.osc(d, t, 0.04, { f0: 1250, f1: 1000, vol: 0.06, type: 'triangle', attack: 0.001 }); },
  rl_cock: (S, d, t) => { for (const k of [0, 0.045]) { S.nz(d, t + k, 0.02, { f0: 2700, q: 3, vol: 0.32, attack: 0.001 }); S.osc(d, t + k, 0.025, { f0: 1100, f1: 800, vol: 0.12, type: 'square', lp: 3500, attack: 0.001 }); } },
  rl_ready: (S, d, t) => { S.nz(d, t, 0.03, { f0: 3800, q: 2, vol: 0.5, attack: 0.001 }); S.osc(d, t, 0.05, { f0: 1500, f1: 1050, vol: 0.18, type: 'square', lp: 4500, attack: 0.001 }); }
});
for (const k of ['rl_open', 'rl_pour', 'rl_ram', 'rl_cock', 'rl_ready']) SOUNDS[k].reverb = 0.2;

// ================= what the hands do =================
// Places are in body space (x: + = left, y up, z forward). f.free = { R or L: [x, y, z] } is a hand that is not on the gun this frame.
const mixAt = (keys, t) => { // keys: [time, x, y, z ...] with a soft step between them
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const a = keys[i - 1], b = keys[i], k = (t - a[0]) / (b[0] - a[0]), s = k * k * (3 - 2 * k); return a.slice(1).map((v, j) => lerp(v, b[j + 1], s)); }
  return keys[keys.length - 1].slice(1);
};
// the gun: x, y, z, pitch, yaw. Butt low, barrel upright in front of you
const GUN_SIZE = 0.72; // (the model is longer than its own muzzle point: over seven feet of gun, and no arm got past the trigger guard. Now it is as long as a musket is)
const GUN_CARRY = [-0.02, 1.33, 0.22, 0.84, 1.02]; // (at the shoulder, the barrel down to the left: carryGun below)
function loadPose(f, U) {
  const t = loadClock(f), k = lowEase(t, LOAD.down, LOAD.reach) * (1 - lowEase(t, LOAD.shut + 0.04, LOAD.up + 0.07)), jolt = Math.max(0, 1 - Math.abs(t - LOAD.open) / 0.06) + 1.3 * Math.max(0, 1 - Math.abs(t - LOAD.shut) / 0.05);
  f._gunUp = { kick: recoil(t, f.kick) * (1 - k), big: false, wind: 0, now: 0, load: k, jolt }; f.gripL = GUN_GRIP[1] + 0.03; f.gripAt = GUN_GRIP[0]; const po = lowEase(t, LOAD.open, LOAD.pouch - 0.02) * (1 - lowEase(t, LOAD.pouch + 0.05, LOAD.over)), re = lowEase(t, LOAD.reach - 0.12, LOAD.open) * (1 - lowEase(t, LOAD.open, LOAD.pouch)), pr = lowEase(t, LOAD.over - 0.05, LOAD.push) * (1 - lowEase(t, LOAD.shut - 0.05, LOAD.up)); // (the shoulder goes along: forward to throw the block open, back and down to the pouch, over the gun to press the round in, a jolt as it shuts)
  U.y = -0.34 + 0.12 * re - 0.20 * po + 0.10 * pr; U.z = 0.075 * po - 0.03 * pr; U.x = 0.13 + 0.05 * po + 0.05 * pr + 0.045 * jolt; f.head.rotation.x = 0.3 * k; f._cheek = 0.12;
}
// the blow of the shot: hard back within two hundredths of a second, then the shoulder pushes the gun forward again, a hair too far, and it comes to rest (about 0.45 s; it was over in a tenth, as if the gun weighed nothing)
const recoil = (t, k) => (t > 0 && t < 0.7 ? Math.min(1, t / 0.022) * Math.exp(-t * 6.2) * Math.cos(t * 5.2) * (k || 1) : 0);
const lowEase = (x, a, b) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
// The hinged block on top of the gun, the open chamber under it and the round (our own; places seen along the gun: x left, y up, z to the muzzle)
const BREECH = { z: 0.285, y: 0.032, len: 0.115, tilt: 0.055 };
function breechOf(f) {
  if (f.breech) return f.breech; const steel = new THREE.MeshStandardMaterial({ color: 0x1f1f21, roughness: 0.62, metalness: 0.45, envMapIntensity: 0.22 }), dark = new THREE.MeshStandardMaterial({ color: 0x0b0a0a, roughness: 0.9 }), brass = new THREE.MeshStandardMaterial({ color: 0x5f4315, roughness: 0.5, metalness: 0.55, envMapIntensity: 0.3 }), lead = new THREE.MeshStandardMaterial({ color: 0x2e2c2b, roughness: 0.7, metalness: 0.3, envMapIntensity: 0.2 }), g = f.breech = new THREE.Group(), L = BREECH.len, M = (geo, m, x, y, z, p) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = false; (p || g).add(q); return q; };
  g.position.set(0, BREECH.y, BREECH.z); g.rotation.x = BREECH.tilt; const h = g.userData.lid = new THREE.Group(); g.add(h); const body = new THREE.CylinderGeometry(0.0155, 0.0155, L, 14, 1, false, -Math.PI / 2, Math.PI); body.rotateX(Math.PI / 2); body.rotateZ(0);
  M(new THREE.BoxGeometry(0.027, 0.012, L), steel, 0, 0.002, -L / 2, h); const top = M(new THREE.CylinderGeometry(0.0135, 0.0135, L, 12), steel, 0, 0.007, -L / 2, h); top.rotation.x = Math.PI / 2; const kn = M(new THREE.CylinderGeometry(0.0045, 0.006, 0.022, 8), steel, -0.021, 0.006, -L + 0.016, h); kn.rotation.z = Math.PI / 2;
  const pin = M(new THREE.CylinderGeometry(0.006, 0.006, 0.040, 8), steel, 0, 0.004, 0.002); pin.rotation.z = Math.PI / 2; g.userData.slot = M(new THREE.BoxGeometry(0.021, 0.004, L - 0.012), dark, 0, 0.0065, -L / 2);
  const r = g.userData.round = new THREE.Group(); f.hold.add(r); const c = M(new THREE.CylinderGeometry(0.0075, 0.0078, 0.046, 10), brass, 0, 0, 0, r); c.rotation.x = Math.PI / 2; const b = M(new THREE.ConeGeometry(0.0070, 0.022, 10), lead, 0, 0, 0.034, r); b.rotation.x = Math.PI / 2; for (const m of [steel, dark, brass, lead]) if (f.fxMats) f.fxMats.push(m); f.hold.add(g); return g;
}
// once a picture: the block, and the round as the hand brings it
function breechStep(f) {
  const g = breechOf(f), on = f.wid === 'musket' && !f.has('vanish'), t = on && loading(f) ? loadClock(f) : -1; g.visible = on; const open = t < 0 ? 0 : lowEase(t, LOAD.open - 0.09, LOAD.open) * (1 - lowEase(t, LOAD.shut - 0.09, LOAD.shut)); g.userData.lid.rotation.x = 2.05 * open; g.userData.slot.visible = open > 0.02;
  const r = g.userData.round; r.visible = t > LOAD.pouch - 0.03 && t < LOAD.shut - 0.02; if (r.visible) { const p = handOnBreech(f, t, true); r.position.set(p[0], p[1], p[2]); r.rotation.set(p[3], 0, 0); }
}
// Where the right hand is while loading, seen along the gun; pouch = the belt, in the same view. inner: the round in its fingers instead of the hand itself
const HK = { grip: [-0.012, -0.03, 0.035], knob: [-0.030, 0.052, 0.185], flip: [-0.030, 0.105, 0.300], over: [-0.022, 0.085, 0.215], press: [-0.018, 0.052, 0.228], lid: [-0.018, 0.125, 0.330], down: [-0.020, 0.058, 0.215] };
const handOnBreech = (() => { const v = new THREE.Vector3(), q = new THREE.Quaternion(); return (f, t, inner) => {
  const P = f._prone > 0.05 && f._pouch || [-0.235, 0.98, 0.10]; v.set(P[0], P[1], P[2]).sub(f.hold.position).applyQuaternion(q.copy(f.hold.quaternion).invert()); const po = [v.x, v.y, v.z];
  const flat = f._prone > 0.3, side = [-0.115, 0.03, 0.17]; // (lying, the hand comes back from the side, low, not over the head)
  const h = mixAt([[LOAD.down, ...HK.grip], [LOAD.reach, ...HK.knob], [LOAD.open, ...HK.flip], ...(flat ? [[LOAD.open + 0.10, ...side]] : []), [LOAD.pouch, ...po], ...(flat ? [[LOAD.over - 0.08, ...side]] : []), [LOAD.over, ...HK.over], [LOAD.push, ...HK.press], [LOAD.shut - 0.08, ...HK.lid], [LOAD.shut, ...HK.down], [LOAD.up, ...HK.grip]], t);
  if (!inner) return h; const k = lowEase(t, LOAD.over - 0.06, LOAD.push); return [lerp(h[0] + 0.012, 0, k), lerp(h[1] - 0.030, 0.040, k), lerp(h[2] + 0.012, 0.226, k), lerp(0.5, 0, k)]; // (into the chamber)
}; })();
const breechHand = (() => { const v = new THREE.Vector3(); return (f, t) => { const h = handOnBreech(f, t), P = f.hold; v.set(h[0], h[1], h[2]).applyQuaternion(P.quaternion).add(P.position); return [v.x, v.y, v.z]; }; })();

// Throwing: the gun goes to the left hand, the right hand throws. The bomb goes overarm, the trap flat from across the body.
const TOSS = {
  tossBomb: { wind: [-0.46, 1.86, -0.3], out: [-0.2, 1.72, 0.58], down: [0.0, 1.02, 0.5], uy: [-0.6, 0.5], ux: [-0.22, 0.34], ready: [-0.3, 1.2, 0.3] },
  tossTrap: { wind: [0.34, 1.08, 0.16], out: [-0.3, 1.28, 0.6], down: [-0.68, 1.3, 0.12], uy: [0.75, -0.45], ux: [0.2, 0.12], ready: [-0.1, 1.05, 0.38] }
};
function tossPose(f, a, U) {
  const q = TOSS[a.anim], at = a.events.length ? a.events[0].at : 0.24, t = a.t, H = f.hold, k = clamp(t / 0.1, 0, 1) * (1 - clamp((t - a.dur + 0.14) / 0.14, 0, 1));
  const w = at * 0.62, seg = (x, y, u) => { const s = u * u * (3 - 2 * u); return x.map((v, i) => lerp(v, y[i], s)); };
  const hand = t < w ? seg(q.ready, q.wind, t / w) : t < at ? q.wind.map((v, i) => lerp(v, q.out[i], Math.pow((t - w) / (at - w), 1.5))) : seg(q.out, q.down, clamp((t - at) / 0.16, 0, 1));
  const tw = t < w ? q.uy[0] * (t / w) : t < at ? lerp(q.uy[0], q.uy[1], (t - w) / (at - w)) : q.uy[1] * (1 - clamp((t - at - 0.1) / (a.dur - at - 0.1), 0, 1));
  const be = t < w ? q.ux[0] * (t / w) : t < at ? lerp(q.ux[0], q.ux[1], (t - w) / (at - w)) : q.ux[1] * (1 - clamp((t - at - 0.1) / (a.dur - at - 0.1), 0, 1));
  H.position.set(lerp(GUN_CARRY[0], 0.38, k), lerp(GUN_CARRY[1], 0.86, k), lerp(GUN_CARRY[2], 0.08, k) + 1.1 * k * (1 - k)); H.rotation.set(lerp(GUN_CARRY[3], -0.75, k) - 3.0 * k * (1 - k), /* (it passes upright in front of the body, not through the coat) */ lerp(GUN_CARRY[4], -0.15, k), 0);
  U.y = tw; U.x = be; f.free.R = k > 0.3 || t < 0.1 ? hand : null;
}
// What is in the throwing hand until it leaves it
function tossHeld(f) {
  const a = f.act, on = a && TOSS[a.anim] && a.t < (a.events.length ? a.events[0].at : 0.24) ? a.anim : '';
  if (!f.tossM && !on) return;
  if (!f.tossM) { f.tossM = {}; for (const k in TOSS) { const g = k === 'tossBomb' ? bombMesh(1) : trapMesh(false); if (k === 'tossTrap') { g.scale.setScalar(0.8); g.position.set(0, -0.1, 0.2); } else g.position.set(0, -0.08, 0.05); f.armR.userData.anchor.add(g); f.tossM[k] = g; } }
  for (const k in f.tossM) f.tossM[k].visible = k === on;
}

// ================= the things themselves =================
const IRON = () => new THREE.MeshStandardMaterial({ color: 0x565b64, metalness: 0.7, roughness: 0.42 });
// A steel trap: two toothed jaws on a spring plate. shut = it snaps closed as it appears (round the leg it caught)
function trapMesh(shut) {
  const g = new THREE.Group(), iron = IRON(), rust = new THREE.MeshStandardMaterial({ color: 0x6b4a34, metalness: 0.4, roughness: 0.7 }), R = 0.36, jaws = [];
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 12), rust); plate.position.y = 0.03; g.add(plate);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.025, 0.07), iron); bar.position.y = 0.02; g.add(bar);
  for (const s of [1, -1]) { const sp = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 6, 12), iron); sp.position.set(s * 0.42, 0.05, 0); sp.rotation.y = Math.PI / 2; g.add(sp); }
  for (const s of [1, -1]) {
    const j = new THREE.Group(); j.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.024, 6, 18, Math.PI), iron));
    for (let i = 1; i < 9; i++) { const a = i / 9 * Math.PI, c = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.12, 5), iron); c.position.set(Math.cos(a) * R, Math.sin(a) * R, -s * 0.06); c.rotation.x = -s * Math.PI / 2; j.add(c); }
    j.position.y = 0.05; g.add(j); jaws.push([j, s]);
  }
  const set = (deg) => { for (const [j, s] of jaws) j.rotation.x = s * deg; }; set(1.5);
  if (shut) { const t0 = performance.now(); plate.onBeforeRender = () => { const k = clamp((performance.now() - t0) / 70, 0, 1); set(lerp(1.5, 0.2, k * k)); }; }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
// A round iron bomb with a burning fuse; the light in it beats faster as it is about to go off (updateProjectiles)
function bombMesh(s) {
  const g = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), new THREE.MeshStandardMaterial({ color: 0x2b2d33, metalness: 0.6, roughness: 0.42 })); g.add(ball);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.014, 6, 20), new THREE.MeshStandardMaterial({ color: 0xc9983e, metalness: 0.8, roughness: 0.3 })); band.rotation.x = Math.PI / 2; g.add(band);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, k = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 5), IRON()); k.position.set(Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14); k.rotation.z = -Math.PI / 2; k.rotation.order = 'YXZ'; k.rotation.y = -a; g.add(k); } // the hooks that make it stick
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), new THREE.MeshStandardMaterial({ color: 0xd9c79a, roughness: 0.9 })); fuse.position.set(0.02, 0.16, 0); fuse.rotation.z = -0.3; g.add(fuse);
  const spark = G.fx.puff(0xffc060, 0.95), core = G.fx.puff(0xffffff, 0.95); spark.position.set(0.035, 0.21, 0); core.position.copy(spark.position); spark.scale.setScalar(0.16); core.scale.setScalar(0.06); g.add(spark, core);
  const glow = g.userData.glow = G.fx.puff(0xff3a18, 0.0); glow.scale.setScalar(0.62); g.add(glow);
  spark.onBeforeRender = () => { spark.scale.setScalar(0.13 + Math.random() * 0.08); }; g.scale.setScalar(s); return g;
}
const isBall = (m) => m === 'fireball' || m === 'bomb' || m === 'orb' || m === 'orbHeal'; // (flies with a trail, and does not turn its nose into the wind)

// ================= the steel trap =================
const TRAP = { fly: 80, root: 3, air: 1.5, wait: 25, arm: 0.3 };
const trapMax = (f) => (f.hk && f.hk.musket && f.hk.musket.n.has('mu_scent') ? 2 : 1);
G.throwTrap = (f) => {
  G.projectile(f, { speed: 14, dmg: TRAP.fly, radius: 0.55, life: 4, gravity: 12, lob: 7, color: 0xc0c8d0, model: 'trap', trap: true, opts: { root: TRAP.air, kind: 'ranged' } }); Sfx3(f, 'swing', 0.8);
};
// it lands where it hit something: open, and ready a moment later
G.trapLand = (owner, at, sk) => {
  const mine = G.hazards.filter(h => h.type === 'trap' && h.owner === owner); while (mine.length >= trapMax(owner)) { const h = mine.shift(); dropMesh(h.mesh); G.hazards.splice(G.hazards.indexOf(h), 1); }
  const p = at.clone(); Phys.resolve(p, 0.4); p.y = groundH(p.x, p.z); const g = G.hazardMesh('trap', p, 1.1, owner.team); scene.add(g);
  G.hazards.push({ id: G.netId = (G.netId || 0) + 1, type: 'trap', sk, owner, pos: p, r: 1.1, t: TRAP.wait, arm: TRAP.arm, mesh: g }); const s0 = G.curSkill; G.curSkill = sk; Sfx3At(p, 'trapSet'); G.curSkill = s0; G.fx.dust(p);
};
G.trapSnap = (owner, e) => {
  const p = new V3(e.pos.x, groundH(e.pos.x, e.pos.z), e.pos.z), g = G.hazardMesh('trapshut', p, 0.5, owner.team); scene.add(g);
  G.hazards.push({ id: G.netId = (G.netId || 0) + 1, type: 'trapshut', owner, on: e, pos: p, r: 0.5, t: e.has('root') ? e.st.root.t : 0.6, mesh: g });
  G.fx.burst(p.clone().setY(p.y + 0.35), 0xffe0a0, 12, 4); Sfx3(e, 'trapSnap'); G.float(e, 'TRAPPED', 'crit', owner);
};
// the trap in the air met somebody. true = it is used up
G.trapHit = (p, e) => {
  if (!G.damage(p.owner, e, p.o.dmg, p.o.opts)) return false; // rolled through it: it flies on
  if (e.blockHit === 1) { p.o.trap = false; G.trapLand(p.owner, e.pos.clone().addScaledVector(p.owner.pos.clone().sub(e.pos).setY(0).normalize(), 1.4), p.sk); return true; } // off a shield: it drops in front of it, open
  G.trapSnap(p.owner, e); p.o.trap = false; return true;
};
// ================= skills with more than one use =================
// The cooldown of such a skill counts every use that is still to come back: with two uses it can be pressed while at most one is missing.
const usesOf = (f, ab) => (ab.uses ? ab.uses(f) : 1);
const usesLeft = (f, k) => { const ab = f.kit[f.wid][k]; return Math.max(0, Math.floor(usesOf(f, ab) - f.cds[k] / ab.cd + 1e-6)); };
const waitFor = (f, k) => { const ab = f.kit[f.wid][k]; return Math.max(0, f.cds[k] - ab.cd * (usesOf(f, ab) - 1)); };

// ================= the gun at the shoulder =================
// Butt in the shoulder, cheek on the stock, eyes along the barrel. The gun turns about the butt, so it stays in the shoulder looking up and down.
const BUTT = [-0.125, 1.61, -0.005], STOCK = 0.355; // (the pad of the stock in the hollow of the shoulder, not on top of it. user, 2026-12-30: "when aiming, it should be butt of stock just like shooting a gun")
// where that hollow is right now: it goes with the shoulder, however the chest is turned
const BUTT_IN = window.GUNB || [0.078, 0.088, 0.080], buttAt = (() => { const v = new THREE.Vector3(), o = [0, 0, 0]; return (f) => { if (!f.skel || f.wid !== 'musket') return BUTT; v.copy(f.armR.userData.rest || f.armR.position); v.y -= WAIST; v.applyQuaternion(f.upper.quaternion); o[0] = v.x + BUTT_IN[0]; o[1] = v.y + WAIST + BUTT_IN[1]; o[2] = v.z + BUTT_IN[2]; return o; }; })();
// Carried the way the user showed it (clip, 2026-12-30): the butt stays up at the right shoulder, the barrel points down to the left in front of the body, walking too. To shoot it swings up round the shoulder, once, and drops again. So everything between carrying and aiming is one turn about the butt
const LOWGUN = window.LOWG || { yaw: 0.62, pitch: 0.74, runYaw: 0.80, runPitch: 0.56, at: [-0.05, -0.07, 0.05] }; // (user, 2026-12-30: "hold the musket like a human": the butt before the armpit, the barrel down and a little to the left, the hands before the ribs. It lay right across the chest and the arm was folded round it)
const carryGun = (() => { const P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'); return (f, dt, g, off) => {
  const H = f.hold, s = f._mgun || (f._mgun = { w: 0, v: 0, c: 0, run: 0, at: -9 }), fresh = G.time - s.at > 0.2; if (dt > 0) s.at = G.time; const ok = !off && !!f._gunOk; if (fresh) { s.c = ok ? 1 : 0; s.w = g ? 1 : 0; s.v = 0; }
  dt = Math.min(dt, 0.05); { const o = ok ? 17 : 27, to = ok ? 1 : 0, x = s.c - to, r = ((s.cv || 0) + o * x) * dt, e = Math.exp(-o * dt); if (fresh) s.cv = 0; else { s.c = clamp(to + (x + r) * e, 0, 1); s.cv = ((s.cv || 0) - o * r) * e; } if (!ok && s.c < 0.004) s.c = s.cv = 0; } // (it gathers speed and slows down: hands and gun set off at full speed before)
  { const to = g ? 1 : 0, o = g ? (g.now ? 30 : 20) : 13, n = Math.max(1, Math.ceil(dt * 240)); for (let i = 0; i < n; i++) { s.v += (-2 * 0.80 * o * s.v - o * o * (s.w - to)) * dt / n; s.w += s.v * dt / n; } if (g && g.now > s.w) { s.w = g.now; s.v = Math.max(s.v, 0); } } // (up fast, a hair too far and back; down in peace)
  const k = f._lineK = lerp(f._lineK || 0, g ? g.kick : 0, 1 - Math.exp(-dt * 40)), big = g && g.big, wd = g ? g.wind : 0, w = clamp(s.w, 0, 1), u = 1 - w, v = f._v3 || 0; f._lineW = w * s.c; if (!s.c) { f._lineK = 0; return; }
  const sp = f.vel ? Math.hypot(f.vel.x, f.vel.z) : f.mvV ? f.mvV.length() : 0; s.run = lerp(s.run, clamp((sp - 2.6) / 2.6, 0, 1), 1 - Math.exp(-dt * 8)); const B = buttAt(f), step = Math.sin(f.walk || 0), bob = Math.cos((f.walk || 0) * 2), m = clamp(sp / 3, 0, 1) * u, br = Math.sin(G.time * 1.7 + f.id) * 0.012 * u;
  const bx = B[0] + LOWGUN.at[0] * u, by = B[1] + LOWGUN.at[1] * u + k * 0.03 - 0.03 * wd + bob * 0.008 * m, bz0 = B[2] + LOWGUN.at[2] * u, l = STOCK - k * (big ? 0.26 : 0.15) - 0.05 * wd;
  if (g && g.load != null) { const L = f._lineG || (f._lineG = [0, 0]), e = 1 - Math.exp(-dt * 14); L[0] += (0.20 - L[0]) * e; L[1] += (0.12 + f.body.rotation.x - L[1]) * e; const o = f._soft || (f._soft = { v: [0, 0], n: [0, 0], at: -1 }); o.v[0] = L[0]; o.v[1] = L[1]; o.at = o.slow = G.time; } else if (g || !f._lineG) f._lineG = aimSoft(f, B[0], B[1], B[2], w < 0.02); const [ay, ap] = f._lineG, over = s.w - w, cy = lerp(LOWGUN.yaw, LOWGUN.runYaw, s.run) + step * 0.05 * m, cp = -lerp(LOWGUN.pitch, LOWGUN.runPitch, s.run) + bob * 0.03 * m + br, y = lerp(cy, ay, w), p = lerp(cp, ap, w) + over * 0.8, dx = Math.sin(y) * Math.cos(p), dy = Math.sin(p), dz = Math.cos(y) * Math.cos(p);
  let bz = bz0; if (u > 0.02) { Q.copy(f.upper.quaternion).invert(); const fem = f.look && f.look.body === 1; let need = 0; for (const t of [0.12, 0.22, 0.32, 0.42]) { P.set(bx + dx * t, by + dy * t - WAIST, bz + dz * t).applyQuaternion(Q); P.y += WAIST; need = Math.max(need, Human.depth(fem, P.x, P.y, P.z) + 0.062); } s.push = lerp(s.push || 0, clamp(need, 0, 0.16), 1 - Math.exp(-dt * 20)); bz += s.push * u; } // (in front of the chest, not through it)
  s.ld = lerp(s.ld || 0, g && g.load ? g.load : 0, 1 - Math.exp(-dt * 16)); if (s.ld < 0.004) s.ld = 0; const jl = g && g.jolt ? g.jolt : 0;
  P.set(bx + dx * l + 0.03 * s.ld, by + dy * l - 0.075 * s.ld - 0.012 * jl, bz + dz * l + 0.02 * s.ld); Q.setFromEuler(E.set(-p - k * (big ? 0.6 : 0.3) + 0.02 * jl, y, -0.42 * s.ld)); /* (loading, the gun leans over to the face, so that you look into it) */ if (s.c > 0.996) { H.position.copy(P); H.quaternion.copy(Q); } else { H.position.lerp(P, s.c); H.quaternion.slerp(Q, s.c); }
}; })();
// How the hands lie on the gun: where the palm faces, seen along the barrel (x: + = left, y: up), and how far the fingers turn toward the muzzle. (user, 2026-12-30: "left arm, the hand should be under barrel")
const GUN_HAND = window.GUNH || { aim: { L: [-0.10, 1, 0.95], R: [1, 0.1, 0.9] }, carry: { L: [-0.85, 0.65, 0.80], R: [1, -0.05, 0.9] } }; // (the right hand comes from behind and below, its fingers forward to the trigger. From above, as it was, the elbow had to stand up beside the shoulder)
const gunHands = (() => {
  const S = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3(), F = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  return (f, on, k) => { if (!on) { f._cradle = null; return; } const C = f._cradle = f._cradleQ || (f._cradleQ = { freeL: 1, free: 3, L: new THREE.Quaternion(), R: new THREE.Quaternion() }); // (freeL: the left hand stays under the barrel, whatever is easier for the wrist)
    for (const n of ['L', 'R']) { const a = GUN_HAND.carry[n], b = GUN_HAND.aim[n], t = lerp(a[2], b[2], k), sg = n === 'L' ? 1 : -1; p.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k), 0).normalize(); F.crossVectors(S, p).multiplyScalar(sg * Math.cos(t)).addScaledVector(S, Math.sin(t)); X.copy(p).multiplyScalar(-sg); Y.copy(F).negate(); Z.crossVectors(X, Y); C[n].setFromRotationMatrix(M.makeBasis(X, Y, Z)); } };
})();
// the left hand on a spear: under the shaft, its palm up, as the user showed it; the right one holds from above
const spearHands = (f, on) => { if (!on) { f._cradle = null; return; } const C = f._cradleS || (f._cradleS = { L: null, R: null }); if (!C.L) { const S = new THREE.Vector3(0, 0, 1), lie = (sg, px, py, t) => { const p = new THREE.Vector3(px, py, 0).normalize(), F = new THREE.Vector3().crossVectors(S, p).multiplyScalar(sg * Math.cos(t)).addScaledVector(S, Math.sin(t)), X = p.clone().multiplyScalar(-sg), Y = F.negate(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, new THREE.Vector3().crossVectors(X, Y))); }; C.free = 3; C.L = lie(1, 0.45, 1, 0.35); C.R = lie(-1, 1, -0.5, 0.2); } f._cradle = C; };
// the cheek comes down to the stock and the eye behind the sights, whichever way the gun points
const cheekDown = (() => { const d = new THREE.Vector3(), q2 = new THREE.Quaternion(), q = new THREE.Quaternion(), u = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'); return (f) => { const to = f.wid === 'musket' && f.skel && f._cradle ? (f._gunK || 0) * (loading(f) ? 0.45 : 1) : 0, C = f._chk || (f._chk = { k: to, v: 0, t: G.time }), dt = clamp(G.time - C.t, 0, 0.05); C.t = G.time; { const x = C.k - to, r = (C.v + 26 * x) * dt, e = Math.exp(-26 * dt); C.k = clamp(to + (x + r) * e, 0, 1); C.v = (C.v - 26 * r) * e; } const k = C.k; if (k < 0.01) return; /* (the cheek comes to the stock and leaves it like a head with weight) */ u.copy(f.upper.quaternion); const p = f._mgun && f._lineG ? clamp(f._lineG[1], -0.7, 0.7) : 0; q.setFromEuler(e.set((CHEEK[0] - p * 0.28) * k, 0, CHEEK[1] * k)); { const l = f._mgun ? f._mgun.ld || 0 : 0; if (l) q.multiply(q2.setFromEuler(e.set(0.42 * l, -0.16 * l, 0))); } /* (loading: the eyes go down into the open breech) */ f.head.quaternion.premultiply(u).premultiply(q).premultiply(u.invert()); f.head.position.add(d.set(-0.030, -0.052 + Math.min(0, p) * 0.07, 0.048 - p * 0.05).multiplyScalar(k).applyQuaternion(u)); }; })(), CHEEK = window.CHK || [0.20, 0.30]; // (the head comes forward and down onto the comb: it turns about its own middle, so tilting alone never brought the eye to the sights)
const GUN_GRIP = window.GUNG || [0.012, 0.37];
function shoulderPose(f, a, pitch, kick, kt, U) {
  f._gunUp = { kick, big: a && a.anim === 'brace', wind: a && a.anim === 'brace' && kt < 0 ? clamp(a.t / a.events[0].at, 0, 1) : 0, now: a && a.anim === 'shoot' && a.events.length ? clamp((a.t + 1 / 60) / Math.max(a.events[0].at, 1 / 60), 0, 1) : 0 }; // (pointGun in handcast.js lines it up with the crosshair)
  const H = f.hold, big = a && a.anim === 'brace', w = big ? clamp(a.t / a.events[0].at, 0, 1) : 0, c = Math.cos(pitch), s = Math.sin(pitch), back = kick * (big ? 0.26 : 0.15), l = STOCK - back - (big && kt < 0 ? 0.05 * w : 0);
  H.position.set(BUTT[0], BUTT[1] + s * l + kick * 0.03 - (big && kt < 0 ? 0.03 * w : 0), BUTT[2] + c * l); H.rotation.set(-pitch - kick * (big ? 0.6 : 0.3), 0.015, 0); f.gripL = GUN_GRIP[1]; f.gripAt = GUN_GRIP[0];
  U.y = -0.5 - kick * 0.14; U.x = 0.15 - kick * (big ? 0.42 : 0.2) - pitch * 0.25 + (big && kt < 0 ? 0.12 * w : 0); f.head.rotation.x = 0.2 - pitch * 0.55; f._cheek = 0.34; // (cheek to the stock)
}
// Stopping Shot: feet wide apart, weight low, then the blast shoves the whole body back a step
const BRACE = { at: 0.25, dur: 0.72 };
function bracePose(a, b, LL, LR, KL, KR) {
  const at = a.events[0].at, w = clamp(a.t / (at * 0.7), 0, 1), k = w * w * (3 - 2 * w) * (1 - clamp((a.t - a.dur + 0.18) / 0.18, 0, 1)), q = a.t - at, j = q > 0 ? Math.min(1, q / 0.03) * Math.exp(-q * 5) : 0;
  LL.x = lerp(LL.x, -0.72 + 0.12 * j, k); LR.x = lerp(LR.x, 0.52, k); LL.z = lerp(LL.z, 0.3, k); LR.z = lerp(LR.z, -0.34, k); LL.y = LR.y = 0; KL.x = lerp(KL.x, 0.72, k); KR.x = lerp(KR.x, 0.1 + 0.3 * j, k); b.position.y = lerp(b.position.y, -0.17 - 0.05 * j, k); b.position.z -= 0.13 * j; b.rotation.x -= 0.13 * j;
}
// Where a musket ball starts and which way it goes: from the gun at the shoulder to the point under the crosshair. (Not from the chest: what the barrel clears, the ball clears.)
// From the hip the ball goes anywhere within a cone of 4.6 degrees; aiming draws it together within 0.45 s until it is exact; Shooter's Focus is exact (user, 2026-12-31: "musket not aimed down impacts accuracy significantly")
// Sure to hit only up to 7 feet; from there on it falls off as before (user, same day: "cut that down to 7 feet for 100 and keep the decay"): the cone is HIP_AT wide already where the ball starts
const HIP = 0.08, HIP_AT = 0.2, STEADY = 0.45, gunSpread = (f) => { if (f.has('stance')) return 0.002; const u = f.aiming ? clamp((f.aimHeld || 0) / STEADY, 0, 1) : 0; const d = f.aimPoint ? Math.max(1.2, Math.hypot(f.aimPoint.x - f.pos.x, f.aimPoint.z - f.pos.z)) : 20; return lerp(HIP + HIP_AT / d, 0.002, u * u * (3 - 2 * u)); };
const GUN_H = [1.42, 1.22, 0.40]; // (how high the barrel is: standing, crouched, lying)
function gunRay(f) {
  const c = f.chest(); if (f.wid !== 'musket') return handRay(f) || { o: c, dir: f.aimDir.clone(), far: 60 };
  const y = f.aimYaw != null && f.isPlayer ? f.aimYaw : f.faceYaw ?? f.yaw, o = new V3(f.pos.x - Math.cos(y) * 0.11, f.pos.y + (f.has('stance') ? 1.07 : lowAt(f, GUN_H)), f.pos.z + Math.sin(y) * 0.11);
  if (!Phys.clear(c, o)) o.copy(c); const far = Math.max(2, f.aimPoint ? f.aimPoint.distanceTo(c) : 20), dir = c.addScaledVector(f.aimDir, far).sub(o); return { o, far: dir.length(), dir: dir.normalize() };
}
// Something solid close in front of the barrel, nearer than what the crosshair is on (or right at the muzzle)
function gunBlocked(f) { if (!f.alive || !shoots(f)) return false; const r = gunRay(f), t = Phys.ray3(r.o, r.dir, r.far + 0.2).t; return t < r.far - 0.7 && t < 14 || t < (f.wid === 'musket' ? 1.3 : 0.3); }
// The round in the gun shows on the barrel: green = burning powder, bright red = the heavy charge
const ROUND = { overload: 0xff2a0c, emberload: 0x2fd048 };
function gunGlow(f) {
  const k = f.has('overload') ? 'overload' : f.has('emberload') ? 'emberload' : ''; let g = f.glowG; if (!g && !k) return;
  if (!g) {
    g = f.glowG = new THREE.Group(); f.hold.add(g); const m = (add) => { const q = G.fx.mat(0xffffff, 0.8, add); q.side = THREE.DoubleSide; return q; };
    g.core = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.037, 1.16, 10, 1, true), m(false)); g.core.rotation.x = Math.PI / 2; g.core.position.z = 0.69;
    g.halo = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.2, 10, 1, true), m(false)); g.halo.rotation.x = Math.PI / 2; g.halo.position.z = 0.69;
    g.lock = G.fx.puff(0xffffff, 0.9, undefined, false); g.lock.position.set(0, 0.03, 0.1); g.tip = G.fx.puff(0xffffff, 0.9, undefined, false); g.tip.position.z = 1.28; g.add(g.core, g.halo, g.lock, g.tip); g.traverse(o => { o.castShadow = false; o.userData.noLine = true; });
  }
  g.visible = !!k && !f.has('vanish'); if (!g.visible) return;
  const p = 0.5 + 0.5 * Math.sin(G.time * (k === 'overload' ? 11 : 6)); for (const q of [g.core, g.halo, g.lock, g.tip]) q.material.color.setHex(ROUND[k]);
  g.core.material.opacity = 0.42 + 0.12 * p; g.halo.material.opacity = 0.07 + 0.08 * p; g.lock.scale.setScalar(0.16 + 0.04 * p); g.tip.scale.setScalar(0.18 + 0.06 * p);
}
