'use strict';
// ================= shots leave from the hand =================
// Everything you shoot or throw starts where the picture shows it: at the end of the arm that is held out straight, or along the staff. So you can
// peek round a corner little by little: what the hand clears, the shot clears. (The musket has its own numbers: gunRay in musket.js.)
// weapon: [to the right, up, forward along the aim], in metres from the feet
const HAND_AT = { ice: [0.17, 1.3, 0.57], void: [0.17, 1.3, 0.57], fire: [0.16, 1.16, 0.75], life: [0.16, 1.16, 0.75], bow: [0.08, 1.33, 0.55], blunder: [0.11, 1.4, 0.6], hatchet: [0.24, 1.5, 0.45], daggers: [0.2, 1.3, 0.5], spear: [0.22, 1.5, 0.55] };
const HAND_H = { ice: [1, 0.82, 0.32], void: [1, 0.82, 0.32], fire: [1, 0.68, 0.26], life: [1, 0.68, 0.26] }, HAND_L = [1, 0.75, 0.32]; // (of that height, crouched and lying)
const aimYawOf = (f) => (f.aimYaw != null && f.isPlayer ? f.aimYaw : f.faceYaw ?? f.yaw);
function handRay(f) {
  const h = HAND_AT[f.wid]; if (!h) return null; const y = aimYawOf(f), c = f.chest(), s = new V3(f.pos.x - Math.cos(y) * h[0], f.pos.y + h[1] * lowAt(f, HAND_H[f.wid] || HAND_L), f.pos.z + Math.sin(y) * h[0]);
  if (!Phys.clear(c, s)) s.copy(c); const far = Math.max(2, f.aimPoint && (f.isPlayer || f.human) ? f.aimPoint.distanceTo(c) : f.ctrl && f.ctrl.target ? d2(f.pos, f.ctrl.target.pos) : 20), to = c.clone().addScaledVector(f.aimDir, far);
  const d = to.clone().sub(s).normalize(), o = s.clone().addScaledVector(d, h[2]); if (!Phys.clear(s, o)) o.copy(s); // (the hand is never on the other side of a wall)
  const dir = to.sub(o); return { o, far: dir.length(), dir: dir.normalize() };
}
// does the crosshair get the red cross for this weapon right now?
const shoots = (f) => f.wid === 'musket' || f.wid === 'blunder' || f.wid === 'bow' || f.wid === 'fire' || f.wid === 'life' || f.wid === 'ice' || (f.wid === 'void' && !f.has('voidblade')) || (f.wid === 'hatchet' && f.has('axegrip'));

// ---------- the arm itself ----------
// _palm = how far the arm is out (0..1): up while a button is held or a shot is on its way, out for a moment after it, then it sinks again
const palmSm = (x, a, b) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const PALM = { hold: 0.75, up: 20, down: 5.5 }, REACH_OUT = new Set(['vOrb', 'vTether', 'vClaw', 'iFan', 'fHurl', 'lHurl', 'lCall']); // (these wind up in their own way, and are straight at the moment of the shot)
const isPalm = (f) => (f.wid === 'ice' || f.wid === 'void') && !f.has('voidblade'), isStaff = (f) => f.wid === 'fire' || f.wid === 'life';
function palmPose(f, dt, P) { // P: the pose of this frame {U, H, aL, eL, head}; returns how far the feet are planted
  const g = isPalm(f), s = isStaff(f), a = f.act; f._bleed = lerp(f._bleed || 0, g && f.wid === 'void' && f.channeling && !a ? 1 : 0, 1 - Math.exp(-dt * 11)); if (f._bleed < 0.004) f._bleed = 0;
  f._palmDeep = 0; f._staffSw = 0; if (!g && !s) { f._palm = 0; return 0; }
  f._load = lerp(f._load || 0, f.charging ? 1 : 0, 1 - Math.exp(-dt * (f.charging ? 9 : 14))); // (a charged shot: the whole body drawn back and low while you hold it)
  const jet = s && a && a.flames, at = a && a.events && a.events.length ? a.events[0].at : 0, own = a && (a.anim === 'palm' || jet || (s && a.anim === 'cast')), low = s && isStaff(f) && (f.charging || (a && a.kind === 'heavy')), out = a && REACH_OUT.has(a.anim) && a.t > at - 0.09 && a.t < at + (a.anim === 'vOrb' ? 0.3 : 0.1);
  if (own || ((f.prep || f.charging) && !a)) f._palmT = PALM.hold; else f._palmT = Math.max(0, (f._palmT || 0) - dt);
  const dy = wrapAngle(aimYawOf(f) - (f.seenYaw ?? f.yaw)), want = f.alive && !f.blocking && (!f.channeling || jet) && !f._roll && !f.has('down') && !f.has('stun') && (out || own || (!a && f._palmT > 0)) && Math.abs(dy) < 1.5 ? 1 : 0;
  f._palm = lerp(f._palm || 0, want, 1 - Math.exp(-dt * (want ? PALM.up : a || f.blocking ? 16 : PALM.down))); if (f._palm < 0.004) { f._palm = 0; f._kick = 0; return 0; }
  const w = f._palm, pitch = Math.asin(clamp(f.aimDir.y || 0, -0.9, 0.9)), k = own || out ? a.t - at : 9, big = a && a.kind === 'heavy' ? 1.5 : 1;
  // the elbow draws back a little, snaps straight as the shot goes, is thrown up by it and settles
  // (as mages in action games do it, studied 2026-12-24: the body coils and sinks, everything goes into the shot in a tenth of a second, and it stays there for a moment)
  if (a && own && f._pullN !== a.n) { f._pullN = a.n; f._pull0 = f._load; } // (a charged one is wound up already: it only goes forward from there)
  const u = own && k < 0 ? clamp(a.t / Math.max(at, 0.05), 0, 1) : 0, wound = own && a.kind === 'heavy' && f._pull0 > 0.35, pull = wound ? (k < 0 ? lerp(f._pull0 * 0.9, 1, palmSm(u, 0, 0.3)) * (1 - Math.pow(palmSm(u, 0.25, 1), 1.3)) : 0) : Math.max(own && k < 0 ? (u < 0.5 ? palmSm(u, 0, 0.5) : 1 - Math.pow((u - 0.5) / 0.5, 2)) : 0, f._load * (own ? (k < 0 ? 0.95 * (1 - Math.max(0, u - 0.5) * 2) : 0) : 0.9)), into = own && k >= 0 ? 1 - palmSm(k, 0.16, Math.max(0.3, a.dur - at)) : 0, kick = k >= 0 && k < 0.7 ? Math.min(1, k / 0.03) * Math.exp(-k * 8.5) * Math.cos(k * 8) * big : 0; f._kick = kick;
  const charge = jet ? 0.014 * Math.sin(G.time * 61) + 0.008 * Math.sin(G.time * 37) : 0; // (a jet pushes back: the staff trembles in the hands)
  if (g) { // (the hips and the weight: from both sides in turns)
    if (a && own && f._swN !== a.n) { f._swN = a.n; f._swS = -(f._swS || 1); } f._staffDp = a ? own ? BodySwing.staff(f, a, at, f._swS || 1, 0) : 0 : f._load > 0.02 ? BodySwing.staff(f, null, 0, 1, f._load) : 0;
    f._palmAt = [0, 0.2 * Math.max(0, kick - 0.35) + charge, 0.6 - 0.27 * pull - 0.12 * Math.max(0, kick)];
    P.U.y += (0.42 - 0.85 * pull + 0.16 * into * big - 0.16 * kick) * w; P.U.x += (0.05 - 0.1 * pull + 0.17 * into * big - 0.09 * kick) * w; P.U.z += -0.03 * w; // the shoulder goes into the shot
    P.aL.x = lerp(P.aL.x, 0.42 - 1.35 * pull + 0.35 * into + 0.25 * kick, w); P.aL.z = lerp(P.aL.z, 0.3 + 0.3 * into, w); P.eL.x = lerp(P.eL.x, -1.45 + 0.7 * Math.max(pull, into), w); // the other arm draws back as a counterweight
  } else {
    const H = P.H, l = (o, key, v) => { o[key] = lerp(o[key], v, w); }; // the staff comes down level, along the aim
    l(H.position, 'x', -0.25); if (a && own && f._swN !== a.n) { f._swN = a.n; f._swS = -(f._swS || 1); } const side = a && a.kind === 'light' ? f._swS || 1 : 1; f._staffSw = pull; f._staffSd = side; f._staffLow = low; if (f.wid === 'fire' && !jet) { const d = a ? own ? BodySwing.staff(f, a, at, side, 0) : 0 : f._load > 0.02 ? BodySwing.staff(f, null, 0, 1, f._load) : 0; f._staffDp = d; } else f._staffDp = 0; // (whipped over the shoulder, then from the side, in turns)
    l(H.position, 'y', (jet ? 1.22 : 1.25) + Math.sin(pitch) * 0.12 + (low ? -0.24 * pull : 0.12 * pull * side)); l(H.position, 'z', 0.47 - (low ? 0.36 : 0.26) * pull + 0.1 * into - 0.13 * kick); /* (before the belly and an arm's length out: at the shoulder the back arm had to fold up beside the head. user, 2026-12-31: joints) */ // (the jet comes from the hip, both hands behind it)
    l(H.rotation, 'x', -pitch - 0.16 * kick - charge); l(H.rotation, 'y', clamp(dy, -1.2, 1.2)); P.U.y += (0.25 - 0.8 * pull + 0.2 * into * big) * w; P.U.x += (0.05 - 0.12 * pull + 0.2 * into * big - 0.07 * kick) * w;
  }
  f._palmDeep = Math.max((0.6 * pull + (jet ? 1.05 : 0.55) * into) * Math.min(1.3, big), f._staffDp || 0) * w; return Math.max(0.55, pull, into) * w;
}
// ---------- the weapon points at what is under the crosshair ----------
// Worked out after the pose has settled, from the real place of the shoulder, so that the barrel, the staff or the arm is on the very line the shot takes
// (user, 2026-12-23). Up close the turn has a limit, or the gun would stand across the body.
const LINE = { yaw: 0.62, pitch: 0.95, e: new THREE.Euler(0, 0, 0, 'YXZ') }, LV = { a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion() };
function aimSpot(f, out) { // the same point the shots go to (gunRay, handRay)
  const c = f.chest(), own = f.isPlayer || (f.human && !Net.isClient), t = f.ctrl && f.ctrl.target;
  return out.copy(f.aimDir).multiplyScalar(own ? Math.max(2, f.aimPoint.distanceTo(c)) : t ? Math.max(2, d2(f.pos, t.pos)) : 16).add(c);
}
// from (x, y, z) in body space: how far to turn (to the left +) and to look up
function aimFrom(f, x, y, z, out) {
  f.body.updateWorldMatrix(true, false); const v = f.body.worldToLocal(aimSpot(f, LV.a)); v.x -= x; v.y -= y; v.z -= z; const h = Math.hypot(v.x, v.z);
  out[0] = clamp(Math.atan2(v.x, v.z), -LINE.yaw, LINE.yaw); out[1] = clamp(Math.atan2(v.y, h), -LINE.pitch, LINE.pitch); return out;
}
// the same, but it glides: the point under the crosshair jumps when it slides off somebody onto the wall behind, the arm does not
function aimSoft(f, x, y, z, fresh) {
  const o = f._soft || (f._soft = { v: [0, 0], n: [0, 0], at: -1 }); aimFrom(f, x, y, z, o.n); const k = fresh || G.time - o.at > 0.2 || G.time < o.at ? 1 : 1 - Math.exp(-(G.time - o.at) * lerp(6, 26, clamp((G.time - (o.slow ?? -9)) / 0.35, 0, 1))); o.at = G.time; /* (slow: right after loading it swings back to the line in peace) */
  o.v[0] = lerp(o.v[0], o.n[0], k); o.v[1] = lerp(o.v[1], o.n[1], k); return o.v;
}
const turnTo = (o, key, v, w) => { o[key] += wrapAngle(v - o[key]) * w; };
function pointGun(f, dt) {
  const H = f.hold, g = f._gunUp; f._gunUp = null; const off = !f.alive || f._roll || f.has('down') || (f.act && f.act.kind === 'climb');
  if (f.wid === 'musket' && f.skel) { carryGun(f, dt, g, off); breechStep(f); if (g && g.load != null && !(f._prone > 0.05)) f.free.R = breechHand(f, loadClock(f)); return; } // (musket.js)
  if (f.gun) { // the musket at the shoulder: it turns about its butt
    const BUTT = buttAt(f), was = f._lineW || 0; f._lineW = off ? 0 : Math.max(g ? g.now : 0, lerp(f._lineW || 0, g ? 1 : 0, 1 - Math.exp(-dt * (g ? 16 : 13)))); if (f._lineW < 0.004) { f._lineW = 0; f._lineK = 0; return; }
    const k = f._lineK = lerp(f._lineK || 0, g ? g.kick : 0, 1 - Math.exp(-dt * 40)), big = g && g.big, wd = g ? g.wind : 0, w = f._lineW, l = STOCK - k * (big ? 0.26 : 0.15) - 0.05 * wd, by = BUTT[1] + k * 0.03 - 0.03 * wd;
    if (g || !f._lineG) f._lineG = aimSoft(f, BUTT[0], by, BUTT[2], !was); const [y, p] = f._lineG, c = Math.cos(p) * l; if (!g) return pointBack(f, H, w);
    H.position.x = lerp(H.position.x, BUTT[0] + Math.sin(y) * c, w); H.position.y = lerp(H.position.y, by + Math.sin(p) * l, w); H.position.z = lerp(H.position.z, BUTT[2] + Math.cos(y) * c, w);
    turnTo(H.rotation, 'x', -p - k * (big ? 0.6 : 0.3), w); turnTo(H.rotation, 'y', y, w); turnTo(H.rotation, 'z', 0, w); f._lineH = [H.position.x, H.position.y, H.position.z, H.rotation.x, H.rotation.y]; return;
  }
  f._lineW = 0; if (off) return; if (f._prone > 0.05) { f._pointW = f._point = 0; return; } // (lying down: low.js)
  if (f._palm > 0 && isStaff(f)) { const [y, p] = aimSoft(f, H.position.x, H.position.y, H.position.z), k = f._kick || 0; const q = f._staffSw || 0, up = f._staffSd > 0; const lo = f._staffLow; turnTo(H.rotation, 'x', -p - 0.16 * k + (lo ? q * 0.5 : -q * (up ? 2.0 : 0.25)), f._palm); turnTo(H.rotation, 'y', y - q * (lo ? 2.15 : up ? 0.35 : 1.7), f._palm); } // (lo: the charged one, its head low behind you)
  // throwing: the free hand points at the target until the weapon leaves, and the throwing arm swings along that line
  const a = f.act, th = a && isThrow(a.anim) && a.events.length, at = th ? a.events[0].at : 0, tw = th ? clamp(a.t / 0.08, 0, 1) * (1 - clamp((a.t - at - 0.04) / 0.2, 0, 1)) : 0, want = f._point || (th && a.t < at) ? 1 : 0; f._point = 0;
  f._pointW = lerp(f._pointW || 0, want, 1 - Math.exp(-dt * (want ? 18 : 12))); if (f._pointW < 0.01) f._pointW = 0;
  if (tw > 0) {
    const [y, p] = aimSoft(f, -0.22, 1.565, 0.03), v = LV.b.copy(H.position); v.x += 0.22; v.y -= 1.565; v.z -= 0.03; LV.q.setFromEuler(LINE.e.set(-p * tw, y * tw, 0)); v.applyQuaternion(LV.q);
    H.position.set(v.x - 0.22, v.y + 1.565, v.z + 0.03); H.rotation.y += y * tw; H.rotation.x -= p * tw;
    if (f.wid === 'spear') { const [y2, p2] = aimFrom(f, H.position.x, H.position.y, H.position.z, [0, 0]); turnTo(H.rotation, 'x', -p2, tw); turnTo(H.rotation, 'y', y2, tw); turnTo(H.rotation, 'z', 0, tw); } // (a spear flies the way it is held: level over the shoulder, point first)
  }
  if (f._pointW > 0) { const [y, p] = aimFrom(f, 0.2, 1.53, 0.05, [0, 0]), R = f.wid === 'hatchet' ? 0.7 : 0.56, c = Math.cos(p) * R, l = f._lh, w = f._pointW; /* (side-on the shoulder comes along: the arm is really straight) */ l[0] = lerp(l[0], 0.2 + Math.sin(y) * c, w); l[1] = lerp(l[1], 1.53 + Math.sin(p) * R, w); l[2] = lerp(l[2], 0.05 + Math.cos(y) * c, w); if (f.twohand && f.free) f.free.L = l.slice(0, 3); }
}
// coming down from the shoulder: from where it was, not from where the crosshair is now
function pointBack(f, H, w) { const q = f._lineH; if (!q) return; H.position.x = lerp(H.position.x, q[0], w); H.position.y = lerp(H.position.y, q[1], w); H.position.z = lerp(H.position.z, q[2], w); turnTo(H.rotation, 'x', q[3], w); turnTo(H.rotation, 'y', q[4], w); }
// Blood for mana: the gauntlet is held out beside you, its claw turned back at you, and drinks the life out of your own body; the other hand is pressed on the heart, the body gives way
function bleedPose(f, dt, P) {
  const w = f._bleed; if (!w) return 0; const t = G.time, beat = Math.pow(0.5 + 0.5 * Math.sin(t * 9), 2), sway = Math.sin(t * 1.9) * 0.008; f._beat = beat; // (no trembling: a held hand is steady, only the heart is felt a little. user, 2026-12-31)
  P.U.x += (0.24 + 0.018 * beat) * w; P.U.y += (-0.22 + sway) * w; P.U.z += -0.07 * w; P.head.rotation.x = lerp(P.head.rotation.x, 0.22 - 0.03 * beat, w); P.head.rotation.z += 0.09 * w;
  f._bleedAt = [[-0.5, 1.56 + 0.006 * beat + sway, 0.27], [0, 1.26, 0.205 + 0.005 * beat]];
  if (!f._life && w > 0.05 && f.alive && !f.has('vanish')) lifeStream(f);
  if (f.has('vanish')) return 0.7 * w; f._bleedT = (f._bleedT || 0) - dt; if (f._bleedT > 0 || w < 0.5) return 0.7 * w; f._bleedT = 0.016;
  Net.mute++; const h = f.armR.userData.anchor.getWorldPosition(new V3()), c = f.chest(), d = fwd(f.yaw), from = c.addScaledVector(d, 0.16).add(new V3(rand(-0.13, 0.13), rand(-0.3, 0.12), rand(-0.13, 0.13))), life = rand(0.2, 0.32);
  if (Math.random() < 0.35) G.fx.particle(from, h.clone().sub(from).divideScalar(life), 0xff1838, rand(0.012, 0.024), life, 0); // from the heart into the gauntlet
  if (Math.random() < 0.2) G.fx.particle(h, new V3(rand(-0.5, 0.5), rand(0.2, 1), rand(-0.5, 0.5)), 0xa060ff, 0.025, 0.35, -1);
  Net.mute--; return 0.7 * w;
}
// The life itself: streams of blood that leave the back, the shoulders and the hips, swing out round your side and are sucked into the claw. One mesh for the
// dark blood and one for its glowing core, seven streams each. Lumps run along them to the hand, faster with every heartbeat.
const LIFE_FROM = [[-0.2, 1.36, -0.27], [0.12, 1.4, -0.27], [-0.02, 1.16, -0.31], [-0.17, 0.92, -0.3], [0.14, 0.84, -0.3], [0.05, 1.3, 0.2], [0.24, 1.08, -0.1]]; // to the right, up, forward (m)
function lifeStream(f) {
  const N = 16, S = LIFE_FROM.length, fx = G.fx, g = new THREE.Group(), v = (n) => Array.from({ length: n }, () => new V3()), [h, a, b, c, p, q, d, look, last] = v(9);
  const mk = (col, wide, op, add) => { const geo = new THREE.BufferGeometry(), pos = new Float32Array(S * N * 6), ix = []; for (let s = 0; s < S; s++) for (let i = 0; i < N - 1; i++) { const k = (s * N + i) * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(ix); const m = new THREE.Mesh(geo, fx.mat(col, op, add)); m.frustumCulled = false; g.add(m); return { m, pos, geo, wide, op }; };
  const R = [mk(0x3a0008, 0.15, 0.95, false), mk(0xc4061c, 0.05, 0.9, true)], claw = fx.puff(0xff1838, 0.9), heart = fx.puff(0x7a0014, 0.7); g.add(claw, heart); Net.mute++; let run = 0;
  f._life = fx.add(g, 1, (e, u, dt) => {
    const w = f._bleed || 0; if (!w || !f.alive || f.has('vanish') || !g.parent) { e.life = 0; f._life = null; return; } e.life = 1; // (it lives as long as you hold it)
    const beat = f._beat || 0, y = f.seenYaw ?? f.yaw, sn = Math.sin(y), cs = Math.cos(y), at = (o, r, up, fw) => o.set(f.pos.x - cs * r + sn * fw, f.pos.y + f.yOff + up, f.pos.z + sn * r + cs * fw); run += dt * (1.5 + 1.1 * beat);
    f.armR.userData.anchor.getWorldPosition(h);
    for (let s = 0; s < S; s++) {
      const [r, up, fw] = LIFE_FROM[s], ph = s * 2.4; at(a, r, up, fw); at(b, r + 0.3 + 0.08 * Math.sin(ph), up - 0.02 + 0.07 * Math.cos(ph), fw - 0.12); at(c, 0.72, 1.36 + 0.16 * Math.sin(ph * 1.7), 0.0); // out of the body, out to the side, into the claw
      for (let i = 0; i < N; i++) {
        const k = i / (N - 1), j = 1 - k; p.set(0, 0, 0).addScaledVector(a, j * j * j).addScaledVector(b, 3 * j * j * k).addScaledVector(c, 3 * j * k * k).addScaledVector(h, k * k * k);
        const arc = Math.sin(k * Math.PI), sw = k * 7 - run * 5 + ph; p.x += Math.sin(sw) * 0.03 * arc; p.y += Math.cos(sw * 0.9) * 0.035 * arc; p.z += Math.cos(sw) * 0.03 * arc;
        if (i) d.copy(p).sub(last); else d.copy(b).sub(a); last.copy(p); look.copy(camera.position).sub(p); q.crossVectors(d, look).normalize();
        const lump = Math.pow(0.5 + 0.5 * Math.sin((k * 1.6 - run + s * 0.37) * TAU), 3), fat = Math.min(1, k * 7) * (1 - 0.55 * k) * (0.38 + 0.75 * lump) * w;
        for (const l of R) { const z = l.wide * 0.5 * fat; l.pos.set([p.x + q.x * z, p.y + q.y * z, p.z + q.z * z, p.x - q.x * z, p.y - q.y * z, p.z - q.z * z], (s * N + i) * 6); }
      }
    }
    for (const l of R) { l.geo.attributes.position.needsUpdate = true; l.m.material.opacity = l.op * w; }
    claw.position.copy(h); claw.scale.setScalar(0.2 + 0.1 * beat); claw.material.opacity = 0.85 * w; at(heart.position, 0, 1.28, -0.12); heart.scale.setScalar(0.42 + 0.06 * beat); heart.material.opacity = (0.3 + 0.25 * beat) * w;
  }, true);
  Net.mute--;
}
// after the pose has settled: the hand goes exactly where it has to be
const PQ = { a: new THREE.Quaternion(), b: new THREE.Quaternion(), p: new THREE.Vector3() };
function armOut(f, arm, x, y, z, w) {
  const low = arm.userData.low; PQ.a.copy(arm.quaternion); PQ.p.copy(arm.position); const e = low.rotation.x; f.armTo(arm, x, y, z); if (w > 0.995) return;
  PQ.b.copy(arm.quaternion); arm.quaternion.copy(PQ.a).slerp(PQ.b, w); arm.position.lerp(PQ.p, 1 - w); low.rotation.x = lerp(e, low.rotation.x, w);
}
{
  const old = Fighter.prototype.reachGrips;
  Fighter.prototype.reachGrips = function () {
    old.call(this); if (!this.alive || (this.act && this.act.kind === 'climb')) return;
    if (this._palm > 0 && isPalm(this)) { const L = this._palmAt[2], s = LV.b.copy(this.armR.position); s.y -= WAIST; s.applyQuaternion(this.upper.quaternion); s.y += WAIST; if (this._prone > 0.05) { const d = lowDir(this, [s.x, s.y, s.z], PQ.d || (PQ.d = new THREE.Vector3())); armOut(this, this.armR, s.x + d.x * L, s.y + d.y * L, s.z + d.z * L, this._palm); return; } const [y, p0] = aimSoft(this, s.x, s.y, s.z), p = p0 + this._palmAt[1], c = Math.cos(p) * L; armOut(this, this.armR, s.x + Math.sin(y) * c, s.y + Math.sin(p) * L, s.z + Math.cos(y) * c, this._palm); }
    if (this._bleed > 0) { const [r, l] = this._bleedAt; armOut(this, this.armR, ...r, this._bleed); if (!this.handPot.visible) armOut(this, this.armL, ...l, this._bleed); }
    if (this.gemGlow && isPalm(this)) this.gemGlow.scale.setScalar(1 + Math.sin(G.time * 8) * 0.15 + 2.2 * Math.max(0, this._kick || 0) * this._palm + (this.charging ? 0.7 : 0) + this._bleed * (0.8 + 1.4 * (this._beat || 0)));
  };
}
