'use strict';
// Every throw has its own body movement and its own thing in the air, so you can read which one is coming:
//   Hurl Axe      big, straight over the head, leaning into it; a large axe with a gold streak
//   Parting Throw over the shoulder while jumping back; blue streak
//   (every axe turns end over end, upright: user's wish)
//   Blight Throw  a full turn in the air, then down; a green axe dripping rot
//   Bleeding Toss from below; a red streak
// Hand poses as in Fighter.animate: [x, y, z, yaw, pitch (0 = blade forward, half a turn = back), roll, twist, bend].
// wu = wound up, rel = the moment it leaves the hand, fin = where the arm ends up
const THROWS = {
  thAxe: { wu: [-0.33, 2.0, -0.33, -0.06, 2.75, 0, -1.02, -0.12], rel: [-0.2, 1.56, 0.64, 0.05, 0.1, 0, 0.42, 0.1], fin: [-0.02, 1.2, 0.6, 0.2, -0.55, 0, 0.62, 0.17] },
  thHurl: { wu: [-0.14, 2.02, -0.34, 0, 2.7, 0, -0.3, -0.34], rel: [-0.16, 1.34, 0.68, 0, 0, 0, 0.25, 0.42], fin: [0.02, 1.0, 0.56, 0.15, -0.85, 0, 0.5, 0.4] },
  thSpin: { wu: [-0.4, 1.9, -0.2, -0.2, 2.3, 0, -0.5, -0.12], rel: [-0.2, 1.4, 0.64, 0, 0, 0, 0.45, 0.3], fin: [0.2, 0.95, 0.45, 0.6, -0.8, 0, 0.7, 0.45], turn: 1 },
  thUnder: { wu: [-0.5, 0.8, -0.42, -0.1, -2.2, 0, -0.55, 0.32], rel: [-0.3, 1.28, 0.62, 0, 0.3, 0, 0.35, -0.05], fin: [-0.1, 1.8, 0.42, 0, 1.5, 0, 0.5, -0.2] }
};
// The axe leaves in the middle of the arm's way forward (while the hand is fastest), not once the arm is stretched out: the arm swings on without it.
const LET_GO = 0.6; for (const q of Object.values(THROWS)) q.rel = q.wu.map((v, i) => v + (q.rel[i] - v) * LET_GO);
// (user, 2026-12-29: "the throwing arm looks bad"; their clip: side-on, the free arm straight at the target, the axe hand high behind the head, elbow up; and the back stays straight after it)
// right mouse held with Throwing Grip: the arm is back, the axe hangs behind the head (user, 2026-12-26); a hard throw being charged goes further back still
const AXE_AIM = [-0.34, 1.97, -0.27, -0.06, 2.55, 0, -0.92, -0.06], AXE_LOAD = [-0.33, 2.0, -0.38, -0.06, 2.95, 0, -1.12, -0.16];
// after a throw the hand goes down to the belt for the next axe and comes up with it (AXE_NEXT = seconds before it can fly)
const AXE_BELT = [-0.27, 1.02, 0.16, 0.1, 0.35, 0, 0.12, 0.14], AXE_NEXT = 0.3;
const isThrow = (anim) => anim === 'throw' || anim in THROWS;
// k0 = 0..1 up to the release, t after it in seconds
// (the further the arm still is from being wound up, the more of the time goes into that; held behind the head already, it all goes into the throw)
const WU = new Array(8);
function throwPose(q, from, rest, t, at, dur, mix, P) {
  const far = clamp((Math.hypot(from[0] - q.wu[0], from[1] - q.wu[1], from[2] - q.wu[2]) + 0.25 * Math.abs(from[4] - q.wu[4])) / 0.7, 0, 1), W = 0.02 + 0.56 * far, up = 1 - 0.5 * far; // (up: out of a low hold the arm does not go all the way back, there is no time for it)
  const k = clamp(t / Math.max(0.05, at), 0, 1), ez = (x) => x * x * (3 - 2 * x);
  if (k < W) mix(from, q.wu, up * ez(k / W), P); else if (k < 1) { mix(from, q.wu, up, WU); mix(WU, q.rel, Math.pow((k - W) / (1 - W), 1.4), P); }
  else { const f = t - at, back = Math.max(0.08, dur - at - 0.16); if (f < 0.12) mix(q.rel, q.fin, 1 - Math.pow(1 - f / 0.12, 2), P); else mix(q.fin, rest, ez(clamp((f - 0.16) / back, 0, 1)), P); }
  return k;
}
// The thick part of the head round the shaft: the thrower sees the axe from behind, edge on, and without it that is just a stick
const flyingAxe = (tint, glow) => { const m = Paint.thrown('hatchet+hatchetH', tint, glow); m.rotation.set(-Math.PI / 2, Math.PI, 0, 'YXZ'); m.position.y = -0.3; return m; }; // (upright, the edge to the front)
// The axes in the air. The group flies along +z. (rate = radians per ms: slow enough to see head and handle trade places)
const THROWN = {
  axeBig: { s: 1.01, streak: 0xffc048, len: 4.6, w: 0.5, rate: 0.015 },
  axeFlat: { s: 0.72, streak: 0x5ab8ff, len: 4, w: 0.55, rate: 0.018 },
  axeRot: { s: 0.81, streak: 0x6fe03a, len: 4, w: 0.46, rate: 0.016, tint: 0x5f9a3a, drip: true },
  axeBleed: { s: 0.72, streak: 0xff3a34, len: 3.8, w: 0.4, rate: 0.017, tint: 0xb04a44 }
};
Object.assign(Effects.prototype, {
  // a streak behind something that flies along +z; it grows out of the hand instead of starting behind the thrower
  streak(color, len, w) {
    if (!this._streak) { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 128, 0); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = l; g.fillRect(0, 0, 128, 32); g.globalCompositeOperation = 'destination-in'; const v = g.createLinearGradient(0, 0, 0, 32); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.5, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = v; g.fillRect(0, 0, 128, 32); this._streak = new THREE.CanvasTexture(c); }
    const g = new THREE.Group(), from = new V3(), now = new V3(); let on = false; g.scale.z = 0.01;
    for (const a of [0, Math.PI / 2]) { const m = this.mat(color, 0.85); m.map = this._streak; const q = new THREE.Mesh(new THREE.PlaneGeometry(1, w), m); q.geometry.translate(-0.5, 0, 0); q.rotation.set(a, -Math.PI / 2, 0, 'YXZ'); g.add(q); q.onBeforeRender = () => { g.getWorldPosition(now); if (!on) { on = true; from.copy(now); } g.scale.z = clamp(now.distanceTo(from) + 0.5, 0.3, len); }; }
    return g;
  },
  thrownAxe(model) {
    const q = THROWN[model], g = new THREE.Group(), tilt = new THREE.Group(), ax = new THREE.Group(), t0 = performance.now();
    const shaft = flyingAxe(q.tint, q.streak); ax.add(shaft);
    shaft.onBeforeRender = () => { ax.rotation.x = (performance.now() - t0) * q.rate; };
    const blur = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.34, 24), this.mat(q.streak, 0.24)); blur.rotation.y = Math.PI / 2;
    tilt.add(ax, blur); tilt.scale.setScalar(q.s); g.add(tilt, this.streak(q.streak, q.len, q.w));
    if (q.drip) for (let i = 0; i < 5; i++) { const b = this.puff(i % 2 ? 0x9cff4a : 0x4f9a24, 0.85), n = i; b.scale.setScalar(0.16 - i * 0.02); const face = b.onBeforeRender; b.onBeforeRender = (...x) => { const u = (performance.now() - t0) / 1000; b.position.set(Math.sin(u * 13 + n * 2) * 0.12, -0.08 - 0.09 * n + Math.cos(u * 11 + n) * 0.06, -0.35 - n * 0.4); face(...x); }; g.add(b); }
    return g;
  },
  // Siphon Tether: one unbroken line from the caster's hand to the victim until the time is up (or one of them is dead). Beads of life run
  // along it to the caster. Under the victim a dark ring whose bright edge runs out with the time. Out of reach (16 m) it goes thin and drains nothing.
  tether(f, t, dur) {
    if (!f || !t) return;
    const N = 22, layers = [[0x1a0420, 0.17, 0.62, false, 0], [0xff4fd0, 0.085, 0.95, true, 0], [0xffd8f6, 0.03, 1, true, 0], [0xb060ff, 0.035, 0.85, true, 1], [0xb060ff, 0.035, 0.85, true, -1]];
    const g = new THREE.Group(), a = new V3(), b = new V3(), d = new V3(), side = new V3(), up = new V3(), p = new V3(), q = new V3(), look = new V3();
    const rib = layers.map(([col, w, op, add, wave]) => {
      const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 6), ix = []; for (let i = 0; i < N - 1; i++) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(ix); const m = new THREE.Mesh(geo, this.mat(col, op, add)); m.frustumCulled = false; g.add(m); return { m, pos, geo, w, op, wave };
    });
    const beads = [0, 1, 2, 3, 4].map(() => { const m = this.puff(0xffb0ee, 1); g.add(m); return m; });
    const foot = new THREE.Group(), dark = new THREE.Mesh(new THREE.CircleGeometry(1.15, 40), this.mat(0x0d0214, 0.72, false)), rim = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.13, 64), this.mat(0xff5ad6, 1)); dark.rotation.x = rim.rotation.x = -Math.PI / 2; rim.position.y = 0.015; rim.rotation.z = Math.PI / 2; foot.add(dark, rim); g.add(foot);
    let w = 0; const n = rim.geometry.index.count / 6;
    const e0 = this.add(g, dur, (e, u, dt) => {
      if (!f.alive || !t.alive) { e.life = Math.min(e.life, 0); return; }
      const el = u * dur, on = 1, near = d2(f.pos, t.pos) <= 16; w += ((near ? 1 : 0.35) - w) * Math.min(1, dt * 10);
      const hand = f.armR && f.armR.userData.anchor; if (hand) hand.getWorldPosition(a); else a.copy(f.chest()); b.copy(t.chest());
      d.copy(b).sub(a); const len = d.length() || 1; d.divideScalar(len); side.crossVectors(d, UP).normalize(); up.crossVectors(side, d);
      const at = (s, wave, out) => { const arc = Math.sin(s * Math.PI), ph = s * len * 1.7 + el * 9; out.copy(a).addScaledVector(d, s * len).addScaledVector(UP, -0.12 * arc); if (wave) out.addScaledVector(side, Math.cos(ph) * 0.13 * arc * wave).addScaledVector(up, Math.sin(ph) * 0.13 * arc * wave); else out.addScaledVector(up, Math.sin(ph * 0.5) * 0.03 * arc); return out; };
      for (const r of rib) {
        for (let i = 0; i < N; i++) { at(i / (N - 1) * on, r.wave, p); look.copy(camera.position).sub(p); q.crossVectors(d, look).normalize().multiplyScalar(r.w * 0.5 * (0.5 + 0.5 * w)); r.pos.set([p.x + q.x, p.y + q.y, p.z + q.z, p.x - q.x, p.y - q.y, p.z - q.z], i * 6); }
        r.geo.attributes.position.needsUpdate = true; r.m.material.opacity = r.op * (0.3 + 0.7 * w);
      }
      beads.forEach((m, i) => { const s = 1 - ((el * 0.9 + i / beads.length) % 1); m.visible = near && on >= 1; at(s, 0, m.position); m.scale.setScalar(0.17 + 0.05 * Math.sin(el * 20 + i)); });
      const gx = t.pos.x, gz = t.pos.z; foot.position.set(gx, groundH(gx, gz) + 0.06, gz); foot.quaternion.setFromUnitVectors(UP, look.set(groundH(gx - 0.5, gz) - groundH(gx + 0.5, gz), 1, groundH(gx, gz - 0.5) - groundH(gx, gz + 0.5)).normalize()); rim.geometry.setDrawRange(0, Math.max(0, Math.ceil(n * (1 - u))) * 6);
    }, true);
    return e0;
  },
  // Rift Ground: the floor torn open. Nearly black inside so it stands out on pale stone, violet cracks, a hard bright edge, dark flames along the rim
  rift(p, r, dur) {
    const y = groundH(p.x, p.z), fade = (q) => Math.min(1, q * dur / 0.25) * (q > 0.92 ? (1 - q) / 0.08 : 1);
    if (!this._rift) {
      const mk = (fn) => { const c = document.createElement('canvas'); c.width = c.height = 512; fn(c.getContext('2d')); return new THREE.CanvasTexture(c); };
      const cracks = (g) => { for (let i = 0; i < 17; i++) { let a = i / 17 * TAU + rand(-0.12, 0.12), d = rand(24, 60); g.beginPath(); g.moveTo(256 + Math.cos(a) * d, 256 + Math.sin(a) * d); while (d < 238) { d += rand(14, 34); a += rand(-0.17, 0.17); g.lineTo(256 + Math.cos(a) * d, 256 + Math.sin(a) * d); } g.lineWidth = rand(2, 6); g.stroke(); } };
      this._rift = [mk(g => { const l = g.createRadialGradient(256, 256, 0, 256, 256, 256); l.addColorStop(0, 'rgba(2,0,8,.97)'); l.addColorStop(0.7, 'rgba(14,3,32,.94)'); l.addColorStop(0.96, 'rgba(30,8,62,.9)'); l.addColorStop(1, 'rgba(30,8,62,0)'); g.fillStyle = l; g.fillRect(0, 0, 512, 512); }),
        mk(g => { g.lineCap = 'round'; g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 14; cracks(g); })];
    }
    // (the floor has steps and slopes: every ring of the disc lies on the ground under it)
    const bm = this.mat(0xffffff, 0, false), cm = this.mat(0xa850ff, 0); bm.map = this._rift[0]; cm.map = this._rift[1];
    const base = landMesh(p, 0.01, r, bm, 0.05), veins = landMesh(p, 0.01, r, cm, 0.065), edge = landMesh(p, r - 0.13, r, this.mat(0xd08cff, 0), 0.08), wm = this.mat(0x7a2cff, 0); this.wall(wm);
    const wall = landFence(p, r, 0.75, wm), lim = Phys.reach(p, r, 60); let wt = 0;
    this.add(base, dur, (e, q) => { base.lay(Math.min(1, 0.15 + q * dur / 0.25)); bm.opacity = fade(q); }, true);
    this.add(veins, dur, (e, q) => { cm.opacity = fade(q) * (0.72 + 0.28 * Math.sin(q * dur * 6)); veins.lay(Math.min(1, 0.15 + q * dur / 0.25)); }, true);
    this.add(edge, dur, (e, q) => { edge.material.opacity = 0.95 * fade(q); }, true);
    let t0 = 0; this.add(wall, dur, (e, q, dt) => {
      wm.opacity = 0.75 * fade(q); wt += dt * 0.11; wall.lay(1, 1, wt); if (q > 0.92) return;
      for (t0 += dt; t0 > 0.07; t0 -= 0.07) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * r * 0.95; if (d > lim[Math.floor(a / TAU * 60)]) continue; this.particle(new V3(p.x + Math.cos(a) * d, groundH(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d) + 0.1, p.z + Math.sin(a) * d), new V3(0, rand(0.9, 2), 0), pick([0xb060ff, 0x7a2cff, 0xe0a0ff]), rand(0.04, 0.08), rand(0.6, 1), 0); }
    }, true);
  }
});
