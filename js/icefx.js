'use strict';
// The ice gauntlet's own skills: the ice that digs through the ground and shoots up as one big spike, and the wall of falling shards.
// Also here: the pylon is solid (nobody walks through it, and an enemy's blow or shot ends at it).

const MOLE = { touch: 0.22, from: 1.3, max: 13, speed: 12.5, pop: 250, r: 1.9, graze: 30 }; // where it starts, how far it digs, m/s; the spike: damage and reach; what passing under somebody does
const HAIL = { ahead: 2.6, wide: 6.5, deep: 0.65, wait: 0.3, dur: 4, first: 70, tick: 18, stun: 1 }; // the wall: distance in front of you, width, half its depth, s before it bites, s it lasts, damage of walking in, damage every half second inside

// ---- Rime Path: kneel, hand on the ground, and the ice digs forward until you call it up ----
function moleStart(f) {
  const y = lookYaw(f), was = f.aimYaw; f.yaw = y; if (was != null) f.aimYaw = f.faceYaw = y; // (where you look, not where the body happens to walk)
  const d = fwd(y), p0 = f.pos.clone(), sk = G.curSkill, grazed = new Set(); let next = 0;
  const m = f.mole = { d: MOLE.from, p: ahead(f, MOLE.from) }; let down = false;
  f.startAct({ kind: 'stance', dur: (MOLE.max - MOLE.from) / MOLE.speed + 0.25 + MOLE.touch, anim: 'iMole', moveMul: 0, lockFace: true, range: 11, update(dt) {
    if (f.mole !== m || !f.act || f.act.t < MOLE.touch) return; // (nothing happens before the hand is on the ground: user, 2026-12-26)
    if (!down) { down = true; Sfx3(f, 'ice'); const h = ahead(f, 0.55); G.fx.iceCrust(h, f.yaw); G.fx.burst(h, 0xdff4ff, 8, 3); }
    if (m.up && f.act.t >= MOLE.touch + 0.03) { moleUp(f); return; } // (pressed again; a very early press waits for the hand to be down)
    const n = m.d + MOLE.speed * dt, q = p0.clone().addScaledVector(d, n); q.y = groundH(q.x, q.z);
    const stop = n >= MOLE.max || Math.hypot(q.x, q.z) > ARENA_R - 0.4 || !Phys.clear({ x: m.p.x, y: m.p.y + 0.5, z: m.p.z }, { x: q.x, y: q.y + 0.5, z: q.z }); // (it follows the ground up and down; walls end it)
    if (stop) { moleUp(f); return; }
    m.d = n; m.p.copy(q);
    if (m.d >= next) { next = m.d + 0.62; G.fx.iceCrust(q, f.yaw); Sfx3At(q, 'iceDig', 0.7); }
    const was = G.curSkill; G.curSkill = sk; for (const e of G.targets(f)) if (!e.pylon && !grazed.has(e) && d2(e.pos, q) < 0.8 + e.radius && Math.abs(e.pos.y - q.y) < 1) { grazed.add(e); G.damage(f, e, MOLE.graze, { kind: 'magic', slow: { mul: 0.6, t: 1.5 }, noStagger: true, quiet: true }); } G.curSkill = was;
  } });
  m.act = f.act; m.sk = sk; if (was != null) f.aimYaw = was;
  return true;
}
const moleOver = (f, m) => { f.mole = null; for (const w in f.kit) for (const k of ['q', 'r', 'f']) if (f.kit[w][k] === m.sk) delete f.st['fu_' + k]; };
// Knocked out of it (stagger, stun, knockdown): the spike shoots up where the ice was at that moment (user, 2026-12-25). Rolling, switching weapons or crouching out of it calls it off
function moleWatch(f) {
  const m = f.mole, out = f.has('stun') || f.has('down') || f.reeling(); if (f.act === m.act && !out) return; moleOver(f, m); if (!out) return; if (f.act === m.act) f.act = null; molePop(f, m);
}
// the spike itself; once called nothing stops it any more
function molePop(f, m) {
  G.later(0.05, () => {
    const p = m.p, was = G.curSkill, who = G.actor; G.curSkill = m.sk; G.actor = f; G.fx.megaSpike(p, f.yaw); Sfx3At(p, 'iceSpike'); G.shakeAt(f, 0.15);
    for (const e of G.targets(f)) if (d2(e.pos, p) < MOLE.r + e.radius && Math.abs(e.pos.y - p.y) < 2.6 && Phys.los(p, e.pos)) G.damage(f, e, MOLE.pop, { unblockable: true, kind: 'magic', heavy: true, stagger: true, launch: 0.8, knockUp: 9.5, root: 1.2 });
    G.curSkill = was; G.actor = who;
  });
}
// Pressed again, or at the end of the way: the hand comes up and so does the spike
function moleUp(f) {
  const m = f.mole; if (!m) return; const sk = m.sk; moleOver(f, m);
  f.startAct({ kind: 'ability', dur: 0.5, anim: 'iPull', moveMul: 0, tail: { from: 0.34, mul: 0.6 }, // (you stay planted until the spike stands)
    lockFace: true, range: 11, events: [{ at: 0.05, fn: () => {} }] });
  f.act.sk = sk; molePop(f, m);
}
const moleNear = (f) => !!f.mole && G.enemiesOf(f).some(e => d2(e.pos, f.mole.p) < MOLE.r * 0.75);

// ---- Shard Volley: a wall of falling ice, across your view ----
// how far the wall gets to the left and right of its middle before something solid stops it
function hailEnds(p, yaw) {
  const s = new V3(Math.cos(yaw), 0, -Math.sin(yaw)), a = { x: p.x, y: groundH(p.x, p.z) + CHEST, z: p.z }, h = HAIL.wide / 2;
  return [Phys.ray3(a, s.clone().negate(), h, true).t, Phys.ray3(a, s, h, true).t, s];
}
function hailStart(f) {
  const p = ahead(f, HAIL.ahead), yaw = f.yaw, sk = G.curSkill, [L, R, s] = hailEnds(p, yaw), d = fwd(yaw), seen = new Map(), t0 = G.time;
  const dur = up(f, 'ic_ref2') ? 6.5 : HAIL.dur; G.fx.hail(p, yaw, dur); Sfx3At(p, 'ice'); let snd = 0;
  const step = () => {
    if (!f.alive) return; const t = G.time - t0;
    if (t >= snd) { snd = t + 0.3; const k = rand(-L, R); Sfx3At(new V3(p.x + s.x * k, p.y, p.z + s.z * k), 'hailFall', 0.8); } // (you hear it along its whole width)
    for (const e of G.targets(f)) {
      const x = e.pos.x - p.x, z = e.pos.z - p.z, k = x * s.x + z * s.z, w = x * d.x + z * d.z; if (Math.abs(w) > HAIL.deep + e.radius || k < -L - e.radius || k > R + e.radius || Math.abs(e.pos.y - p.y) > 3) continue;
      const last = seen.get(e); if (last == null) { if (G.damage(f, e, HAIL.first, { unblockable: true, kind: 'magic', stun: HAIL.stun, slow: { mul: 0.6, t: 2 } })) seen.set(e, G.time); else seen.set(e, G.time - 0.25); }
      else if (G.time - last >= 0.5) { seen.set(e, G.time); G.damage(f, e, HAIL.tick, { unblockable: true, kind: 'magic', slow: { mul: 0.6, t: 1 }, quiet: true, noStagger: true }); }
    }
  };
  const go = () => { const was = G.curSkill; G.curSkill = sk; step(); G.curSkill = was; if (G.time - t0 < dur) G.later(0.05, go); }; G.later(HAIL.wait, go);
}

// ---- the pylon is solid ----
const solidPylons = () => (Net.isClient && Net.pylons ? Net.pylons() : G.hazards.filter(h => h.type === 'totem' && h.t > 0));
Phys.pylons = function (p, rad) {
  for (const h of solidPylons()) { const dx = p.x - h.pos.x, dz = p.z - h.pos.z, d = Math.hypot(dx, dz), m = rad + PYLON.r; if (d >= m || p.y > h.pos.y + PYLON.tall) continue; if (d > 1e-4) { p.x = h.pos.x + dx / d * m; p.z = h.pos.z + dz / d * m; } else p.x += m; }
};
// ================= looks =================
let iceGeo = null, iceMat = null;
// one crystal: six sides, a waist and a point; blue at the foot, nearly white at the tip. 1 m tall, stands on its foot
function crystalGeo() {
  if (iceGeo) return iceGeo; const N = 6, rows = [[0, 0.85], [0.3, 1], [0.72, 0.66], [1, 0]], pos = [], col = [], a = new THREE.Color(0x0b4a86).convertSRGBToLinear(), b = new THREE.Color(0x9adcf6).convertSRGBToLinear(), c = new THREE.Color();
  const P = (j, i) => { const an = (i + (j % 2) * 0.22) / N * TAU, r = rows[j][1] * 0.2 * (1 + 0.16 * Math.sin(i * 2.4 + j)); return [Math.cos(an) * r, rows[j][0], Math.sin(an) * r]; };
  const put = (...v) => { for (const q of v) { pos.push(...q); c.copy(a).lerp(b, Math.pow(q[1], 1.3)); col.push(c.r, c.g, c.b); } };
  for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const p = P(j, i), q = P(j, i + 1), r = P(j + 1, i), s = P(j + 1, i + 1); put(p, r, q); if (j < 2) put(q, r, s); }
  iceGeo = new THREE.BufferGeometry(); iceGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); iceGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); iceGeo.computeVertexNormals(); return iceGeo;
}
// one fang: 1 m tall, thick at the gum, leans a little forward (+z) with only a hint of a bend, into a needle point; a sharp ridge runs down the inside
let fangGeo_ = null;
function fangGeo() {
  if (fangGeo_) return fangGeo_; const N = 9, R = 13, pos = [], col = [], a = new THREE.Color(0x02153c).convertSRGBToLinear(), m = new THREE.Color(0x2277c4).convertSRGBToLinear(), b = new THREE.Color(0xeafaff).convertSRGBToLinear(), c = new THREE.Color();
  const mid = (y) => 0.17 * y + 0.1 * Math.pow(y, 2.2), P = (j, i) => {
    const y = j / R, an = (i % N) / N * TAU, r = 0.165 * Math.pow(1 - y, 0.72) * (1 + 0.1 * Math.sin((i % N) * 2.3 + j * 0.35)) * (j === 0 ? 1.12 : 1), cs = Math.cos(an), sn = Math.sin(an), keel = 1 + 0.55 * Math.pow(Math.max(0, cs), 6), s = Math.atan(0.17 + 0.22 * Math.pow(y, 1.2)); // (s: rings stay square to the bend)
    return [sn * r * 0.82, y - Math.sin(s) * cs * r * keel * 0.6, mid(y) + Math.cos(s) * cs * r * keel, y];
  };
  const put = (...v) => { for (const q of v) { pos.push(q[0], q[1], q[2]); const y = q[3]; if (y < 0.55) c.copy(a).lerp(m, Math.pow(y / 0.55, 1.6)); else c.copy(m).lerp(b, (y - 0.55) / 0.45); col.push(c.r, c.g, c.b); } };
  for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const p = P(j, i), q = P(j, i + 1), r = P(j + 1, i), s = P(j + 1, i + 1); put(p, q, r); if (j < R - 1) put(q, s, r); }
  fangGeo_ = new THREE.BufferGeometry(); fangGeo_.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fangGeo_.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); fangGeo_.computeVertexNormals(); return fangGeo_;
}
const crystalMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x0a3a66, emissiveIntensity: 0.4, roughness: 0.12, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.94, side: THREE.DoubleSide });
Object.assign(Effects.prototype, {
  // the ground breaks open a little and small ice stands up where the digger is
  iceCrust(p, yaw) {
    const g = new THREE.Group(), m = crystalMat(), n = 5, s = fwd(yaw + Math.PI / 2), d = fwd(yaw), it = [];
    for (let i = 0; i < n; i++) { const k = (i - 2) / 2, x = p.x + s.x * k * 0.42 + d.x * rand(-0.28, 0.28), z = p.z + s.z * k * 0.42 + d.z * rand(-0.28, 0.28), c = new THREE.Mesh(crystalGeo(), m), h = rand(0.26, 0.48) * (1.25 - Math.abs(k) * 0.55); c.position.set(x, groundH(x, z) - 0.05, z); c.rotation.set(rand(-0.25, 0.25) + d.z * 0.45, rand(0, 6), -d.x * 0.45 - k * 0.3); g.add(c); it.push([c, h]); }
    this.add(g, 1.5, (e, u) => { const up = Math.min(1, u * 1.5 / 0.09), out = u > 0.75 ? (1 - u) / 0.25 : 1; for (const [c, h] of it) c.scale.set(h * 1.5, Math.max(0.01, h * up * out), h * 1.5); }, false);
    const fm = this.mat(0xcfeeff, 0.55); fm.map = this.soft('swirl'); const fl = landMesh(p, 0.01, 0.8, fm, 0.05, true, 20); this.add(fl, 1.5, (e, u) => { fm.opacity = 0.55 * (1 - u); }, true);
    for (let i = 0; i < 7; i++) this.particle(new V3(p.x + rand(-0.4, 0.4), p.y + 0.1, p.z + rand(-0.4, 0.4)), new V3(rand(-1.2, 1.2) + d.x * 1.5, rand(1.2, 3), rand(-1.2, 1.2) + d.z * 1.5), i % 2 ? 0xdff4ff : 0x8a7f70, rand(0.04, 0.09), rand(0.3, 0.5), 9, i % 2 > 0);
  },
  // the big one: a huge fang rips out of the ground, angled a little forward, smaller fangs on both sides of it, broken ice at the gum
  megaSpike(p, yaw) {
    const g = new THREE.Group(), m = crystalMat(), it = [], d = fwd(yaw), s = fwd(yaw + Math.PI / 2);
    // side, forward: where it stands; h height; w thickness; turn: which way it hooks; lean: outward
    const fang = (k, f, h, w, turn, lean, wait) => { const x = p.x + s.x * k + d.x * f, z = p.z + s.z * k + d.z * f, c = new THREE.Mesh(fangGeo(), m); c.position.set(x, groundH(x, z) - 0.12, z); c.rotation.order = 'YXZ'; c.rotation.set(0, yaw + turn, lean); c.castShadow = true; g.add(c); it.push([c, h, w, wait]); };
    fang(0, -0.25, 4.7, 0.88, 0, 0, 0);
    for (const q of [-1, 1]) { fang(q * 0.75, -0.1, 2.8, 0.84, q * 0.3, -q * 0.16, 0.03); fang(q * 1.3, 0.2, 1.7, 0.9, q * 0.55, -q * 0.26, 0.06); fang(q * 0.45, 0.62, 1.15, 1.2, q * 0.35, -q * 0.15, 0.05); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rand(-0.2, 0.2), r = rand(0.6, 1.0), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, c = new THREE.Mesh(crystalGeo(), m); c.position.set(x, groundH(x, z) - 0.08, z); c.rotation.set(Math.sin(a) * 0.75, rand(0, 6), -Math.cos(a) * 0.75); g.add(c); it.push([c, rand(0.45, 0.8), 1.5, 0.02]); }
    this.add(g, 1.15, (e, u) => { const t = u * 1.15, out = u > 0.78 ? (1 - u) / 0.22 : 1; for (const [c, h, w, wait] of it) { const q = Math.max(0, t - wait), k = q < 0.09 ? q / 0.09 * 1.14 : 1.14 - 0.14 * Math.min(1, (q - 0.09) / 0.08), y = Math.max(0.01, h * k * (0.35 + 0.65 * out)); c.scale.set(h * w * Math.min(1, k + 0.15), y, Math.max(0.01, h * w * Math.min(1.14, k + 0.05))); } m.opacity = 0.96 * out; });
    this.ring(p, MOLE.r, 0x9fe4ff); const y = p.y; const fm = this.mat(0xbfe8ff, 0.8); fm.map = this.soft('wave'); const fl = landMesh(p, 0.01, MOLE.r + 0.35, fm, 0.06); this.add(fl, 1.1, (e, u) => { fm.opacity = 0.8 * (1 - u); }, true);
    for (let i = 0; i < 34; i++) { const a = rand(0, TAU), s = rand(1, 4.5); this.particle(new V3(p.x + Math.cos(a) * 0.5, y + rand(0.2, 1.6), p.z + Math.sin(a) * 0.5), new V3(Math.cos(a) * s, rand(3, 8), Math.sin(a) * s), pick([0xd8f4ff, 0x8fd8ff, 0xffffff, 0x9a8f80]), rand(0.05, 0.12), rand(0.5, 0.9), 11); }
  },
  // shards of ice raining down in a line across the way
  hail(p, yaw, dur) {
    const [L, R, s] = hailEnds(p, yaw), d = fwd(yaw), W = L + R, N = Math.round(13 * W), M = new THREE.InstancedMesh(crystalGeo(), crystalMat(), N), o = new THREE.Object3D(), top = 3.6, it = []; M.frustumCulled = false;
    const spot = (q) => { q.k = rand(-L, R); q.w = rand(-1, 1) * HAIL.deep; q.x = p.x + s.x * q.k + d.x * q.w; q.z = p.z + s.z * q.k + d.z * q.w; q.g = groundH(q.x, q.z); }; for (let i = 0; i < N; i++) { const q = { h: rand(0, top), v: rand(9, 14), l: rand(0.45, 0.95), r: rand(0, 6), a: rand(-0.12, 0.12) }; spot(q); it.push(q); }
    this.add(M, dur, (e, u, dt) => {
      const t = u * dur, live = dur - t; let n = 0;
      for (const q of it) {
        q.h -= q.v * dt; if (q.h < 0) { if (Math.random() < 0.14) this.particle(new V3(q.x, q.g + 0.08, q.z), new V3(rand(-1.6, 1.6), rand(1, 2.6), rand(-1.6, 1.6)), 0xd8f4ff, rand(0.03, 0.07), 0.3, 9); q.h += top; spot(q); }
        const show = q.h > top - t * 13 && q.h < live * 13 ? 1 : 0; // (it starts at the top and the last shards still land)
        o.position.set(q.x, q.g + q.h + q.l, q.z); o.rotation.set(Math.PI + q.a, q.r, q.a); const w = show * q.l * 0.48; o.scale.set(w, show * q.l, w); o.updateMatrix(); M.setMatrixAt(n++, o.matrix);
      }
      M.instanceMatrix.needsUpdate = true; if (u >= 1) M.dispose();
    });
    // the frozen strip under it shows exactly where it bites
    const n = Math.max(2, Math.ceil(W / 0.3)), strip = (w0, w1, mat, lift) => { const pos = [], uv = [], ix = []; for (let i = 0; i <= n; i++) { const k = -L + W * i / n; for (const [j, w] of [[0, w0], [1, w1]]) { const x = p.x + s.x * k + d.x * w, z = p.z + s.z * k + d.z * w; pos.push(x, groundTop(x, z) + lift, z); uv.push(i / n * W / 2, j); } if (i < n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; return m; };
    const D = HAIL.deep, fade = (u) => Math.min(1, u * dur / 0.2) * (u > 0.9 ? (1 - u) / 0.1 : 1);
    const bm = this.mat(0x5aa8dc, 0, false), em = this.mat(0xc8f0ff, 0); this.add(strip(-D, D, bm, 0.05), dur, (e, u) => { bm.opacity = 0.5 * fade(u); }, true); for (const w of [-D, D - 0.08]) this.add(strip(w, w + 0.08, em, 0.07), dur, (e, u) => { em.opacity = 0.95 * fade(u); }, true);
  }
});
