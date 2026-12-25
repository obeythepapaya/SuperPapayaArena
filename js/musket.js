'use strict';
// ================= the musket's own things: loading it, the steel trap and the sticky bomb =================
// The whole reload hangs on ONE clock: seconds since the shot (RELOAD - f.reload). The hands, the gun and the sounds all read
// it, and it ends with the click in the moment the gun can fire again.
const LOAD = { down: 0.22, pouch: 0.34, pour: 0.5, rod: 0.62, ram: [0.8, 1.0], up: 1.08, cock: 1.24, ready: RELOAD - 0.03 };
const loadClock = (f) => (f.wid === 'musket' && f.reload > 0 && (!f.has('stance') || f.st.stance.n >= FOCUS_SHOTS) ? RELOAD - f.reload : -1);
// from when to when the gun is down to be loaded (a skill shot, or the round being fired, keeps it at the shoulder)
const loading = (f) => { const t = loadClock(f), a = f.act; return t >= LOAD.down && t < LOAD.up + 0.08 && !(a && ['ability', 'dodge', 'drink'].includes(a.kind)); };
const LOAD_CUES = [[LOAD.down, 'rl_open', 0.8], [LOAD.pouch + 0.02, 'rl_paper', 0.6], [LOAD.pour - 0.02, 'rl_pour', 0.7], [LOAD.rod + 0.04, 'rl_rod', 0.6], [LOAD.ram[0], 'rl_ram', 0.8], [LOAD.ram[1], 'rl_ram', 0.95], [LOAD.cock, 'rl_cock', 0.7], [LOAD.ready, 'rl_ready', 0.9]];
function loadSounds(f, was) { // `was` = the clock a frame ago
  const t = loadClock(f), t1 = t < 0 ? (f.reload <= 0 && was > LOAD.cock ? RELOAD : -1) : t; if (t1 < 0 || was < 0 || t1 < was || !f.alive) return;
  for (const [at, name, vol] of LOAD_CUES) if (was < at && t1 >= at) Sfx3(f, name, vol);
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
const GUN_LOAD = [0.06, 0.64, 0.42, -1.45, 0.12], GUN_CARRY = [-0.2, 1.16, 0.22, -0.26, 0.62];
function loadPose(f, U) {
  const t = loadClock(f), H = f.hold, r = LOAD.ram, end = LOAD.up + 0.08;
  const g = mixAt([[LOAD.down, -0.14, 1.6, 0.34, -0.2, 0.08], [LOAD.pouch, ...GUN_LOAD], [LOAD.up - 0.06, ...GUN_LOAD], [LOAD.up, -0.1, 1.0, 0.44, -0.95, 0.35], [end, ...GUN_CARRY]], t); // (up and forward first, so that the butt comes round the coat and not through it)
  const jolt = Math.max(0, 1 - Math.abs(t - r[0]) / 0.05) + Math.max(0, 1 - Math.abs(t - r[1]) / 0.05);
  H.position.set(g[0], g[1] - 0.03 * jolt, g[2]); H.rotation.set(g[3], g[4], 0);
  const top = (z) => { const v = new V3(0, 0, z).applyQuaternion(new THREE.Quaternion().setFromEuler(H.rotation)).add(H.position); return [v.x, v.y, v.z]; };
  const hi = 1.36, lo = 1.05; // the rod hand, along the barrel
  const along = t < LOAD.rod ? 1.24 : mixAt([[LOAD.rod, 1.2], [r[0] - 0.09, hi], [r[0], lo], [r[1] - 0.09, hi], [r[1], lo], [LOAD.up, 1.2]], t)[0];
  const m = top(along), pouch = [0.27, 0.98, 0.14], k = t < LOAD.pouch ? 0 : clamp((t - LOAD.pouch) / (LOAD.pour - LOAD.pouch), 0, 1), s = k * k * (3 - 2 * k);
  f.free.L = t > LOAD.up ? null : pouch.map((v, i) => lerp(v, m[i], s)); f.gripAt = 0.36;
  U.x = 0.1 + 0.05 * jolt; U.y = 0.1; f.head.rotation.x = 0.3;
  const rod = rodOf(f); rod.visible = t > LOAD.rod - 0.04 && t < LOAD.up; rod.position.z = along - 0.02;
}
function rodOf(f) {
  if (f.rod) return f.rod;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 6), new THREE.MeshStandardMaterial({ color: 0xb98a52, roughness: 0.6 })), tip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8), new THREE.MeshStandardMaterial({ color: 0xd8b25a, roughness: 0.3, metalness: 0.8 }));
  tip.position.y = 0.31; m.add(tip); m.rotation.x = Math.PI / 2; f.rod = new THREE.Group(); f.rod.add(m); m.position.z = -0.1; f.hold.add(f.rod); f.rod.visible = false; return f.rod;
}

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
const BUTT = [-0.135, 1.742, 0.035], STOCK = 0.47;
function shoulderPose(f, a, pitch, kick, kt, U) {
  f._gunUp = { kick, big: a && a.anim === 'brace', wind: a && a.anim === 'brace' && kt < 0 ? clamp(a.t / a.events[0].at, 0, 1) : 0, now: a && a.anim === 'shoot' && a.events.length ? clamp((a.t + 1 / 60) / Math.max(a.events[0].at, 1 / 60), 0, 1) : 0 }; // (pointGun in handcast.js lines it up with the crosshair)
  const H = f.hold, big = a && a.anim === 'brace', w = big ? clamp(a.t / a.events[0].at, 0, 1) : 0, c = Math.cos(pitch), s = Math.sin(pitch), back = kick * (big ? 0.26 : 0.15), l = STOCK - back - (big && kt < 0 ? 0.05 * w : 0);
  H.position.set(BUTT[0], BUTT[1] + s * l + kick * 0.03 - (big && kt < 0 ? 0.03 * w : 0), BUTT[2] + c * l); H.rotation.set(-pitch - kick * (big ? 0.6 : 0.3), 0.015, 0); f.gripL = 0.3; f.gripAt = -0.06;
  U.y = -0.5 - kick * 0.14; U.x = 0.1 - kick * (big ? 0.42 : 0.2) - pitch * 0.25 + (big && kt < 0 ? 0.12 * w : 0); f.head.rotation.x = 0.06 - pitch * 0.55; f._cheek = 0.2; // (cheek to the stock)
}
// Stopping Shot: feet wide apart, weight low, then the blast shoves the whole body back a step
const BRACE = { at: 0.25, dur: 0.72 };
function bracePose(a, b, LL, LR, KL, KR) {
  const at = a.events[0].at, w = clamp(a.t / (at * 0.7), 0, 1), k = w * w * (3 - 2 * w) * (1 - clamp((a.t - a.dur + 0.18) / 0.18, 0, 1)), q = a.t - at, j = q > 0 ? Math.min(1, q / 0.03) * Math.exp(-q * 5) : 0;
  LL.x = lerp(LL.x, -0.72 + 0.12 * j, k); LR.x = lerp(LR.x, 0.52, k); LL.z = lerp(LL.z, 0.3, k); LR.z = lerp(LR.z, -0.34, k); LL.y = LR.y = 0; KL.x = lerp(KL.x, 0.72, k); KR.x = lerp(KR.x, 0.1 + 0.3 * j, k); b.position.y = lerp(b.position.y, -0.17 - 0.05 * j, k); b.position.z -= 0.13 * j; b.rotation.x -= 0.13 * j;
}
// Where a musket ball starts and which way it goes: from the gun at the shoulder to the point under the crosshair. (Not from the chest: what the barrel clears, the ball clears.)
function gunRay(f) {
  const c = f.chest(); if (f.wid !== 'musket') return handRay(f) || { o: c, dir: f.aimDir.clone(), far: 60 };
  const y = f.aimYaw != null && f.isPlayer ? f.aimYaw : f.faceYaw ?? f.yaw, o = new V3(f.pos.x - Math.cos(y) * 0.11, f.pos.y + (f.has('stance') ? 1.07 : 1.42), f.pos.z + Math.sin(y) * 0.11);
  if (!Phys.clear(c, o)) o.copy(c); const far = Math.max(2, f.aimPoint ? f.aimPoint.distanceTo(c) : 20), dir = c.addScaledVector(f.aimDir, far).sub(o); return { o, far: dir.length(), dir: dir.normalize() };
}
// Something solid close in front of the barrel, nearer than what the crosshair is on (or right at the muzzle)
function gunBlocked(f) { if (!f.alive || !shoots(f)) return false; const r = gunRay(f), t = Phys.ray3(r.o, r.dir, r.far + 0.2).t; return t < r.far - 0.7 && t < 14 || t < (f.wid === 'musket' ? 1.3 : 0.3); }
// The round in the gun shows on the barrel: green = burning powder, bright red = the heavy charge
const ROUND = { overload: 0xff0008, emberload: 0x00e020 };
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
  g.core.material.opacity = 0.85 + 0.15 * p; g.halo.material.opacity = 0.16 + 0.2 * p; g.lock.scale.setScalar(0.16 + 0.04 * p); g.tip.scale.setScalar(0.18 + 0.06 * p);
}
