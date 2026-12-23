'use strict';
// The void gauntlet's own looks: the orb that goes out and comes back, the scream's shockwave, the open wound.

// ---- Withering Orb: a big ball that rolls out at chest height, slows, hangs a moment and comes back to its caster ----
const HOWL = { run: 0.12 }; // what you see of the scream's first pulse: seconds from the caster to the edge (it hits at once)
const howlFront = (t, r) => 0.9 + (r - 0.9) * (1 - Math.pow(1 - clamp(t / HOWL.run, 0, 1), 1.3)); // how far it has come
// the whole cone is hit in the same instant, each one once (a roll through it works)
function howlHit(f, range, arc, dmg, o) {
  const me = { pos: f.pos.clone(), yaw: f.yaw }, r = range * MELEE_REACH, seen = new Set();
  const step = () => { if (!f.alive) return; for (const e of G.targets(f)) if (!seen.has(e) && d2(me.pos, e.pos) - e.radius <= r + 0.2 && G.inSwing(me, e, range, arc) && Phys.los(me.pos, e.pos)) { if (G.damage(f, e, dmg, o)) { seen.add(e); G.fx.burst(e.chest(), 0xd8b0ff, 8, 3); } } };
  step(); G.later(0.06, step); // (a moment later once more: for whoever was just rolling in)
}
const ORB = { size: 2, hit: 3.27, out: 1.12, hang: 0.03, speed: 14, back: 12, high: 1.7, boom: 120, boomR: 4, pool: { r: 6.5, t: 4.5, heal: 16 } }; // seconds out, seconds hanging, m/s at the start, m/s back; blown up: damage and reach; the healing pool: size, seconds, healing every half second
// It turns green: from here on it hurts nobody; where it ends (with you, or where you press again) it sinks into the ground and heals. (A new number, so that friends' screens draw it anew.)
function orbTurn(p) {
  if (p.ret) return; p.ret = true; p.retT = 0; p.hit.clear(); p.o = Object.assign({}, p.o, { model: 'orbHeal', color: 0x40e080, color2: 0xc8ffd8 }); p.id = 'h' + p.id;
  scene.remove(p.mesh); p.mesh = G.fx.projMesh(p.o); p.mesh.position.copy(p.pos); scene.add(p.mesh); G.fx.burst(p.pos, 0x60ff9a, 14, 4); Sfx3At(p.pos, 'heal', 0.6);
}
const orbKey = (f, p) => ['q', 'r', 'f'].find(k => f.kit.void && f.kit.void[k] === p.sk);
const orbUp = (f) => !!(f.hk.void && f.hk.void.n.has('vo_det'));
function orbPool(f, at) {
  const P = ORB.pool, up = orbUp(f), r = P.r * (up ? 1.3 : 1), n = P.heal * (up ? 1.4 : 1), p = new V3(at.x, groundH(at.x, at.z), at.z); G.fx.healPool(p, r, P.t); Sfx3At(p, 'heal');
  for (let t = 0.25; t < P.t; t += 0.5) G.later(t, () => { for (const a of G.alliesOf(f)) if (d2(a.pos, p) < r && Phys.los(p, a.pos)) G.heal(f, a, n); });
}
// pressed again: it goes off where it is. Purple on the way out (damage), green on the way back (the healing pool)
function orbBoom(f) {
  for (const p of G.projectiles) if (p.owner === f && p.o.back && p.life > 0) {
    const up = orbUp(f);
    if (p.ret) orbPool(f, p.pos); else p.o = Object.assign({}, p.o, { explode: { r: ORB.boomR * (up ? 1.3 : 1), dmg: ORB.boom * (up ? 1.4 : 1), opts: { kind: 'magic' } } });
    p.life = 0;
  }
}
function orbFly(p, dt) {
  const f = p.owner; p.age = (p.age || 0) + dt; let vx, vz;
  if (!p.ret) {
    const d = p.dir || (p.dir = new V3(p.vel.x, 0, p.vel.z).normalize()), u = clamp(p.age / ORB.out, 0, 1), s = ORB.speed * (1 - u * u * u); vx = d.x * s; vz = d.z * s;
    if (p.age >= ORB.out + ORB.hang) orbTurn(p);
  } else {
    p.retT += dt; const dx = f.pos.x - p.pos.x, dz = f.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1, s = ORB.back * Math.min(1, 0.35 + p.retT / 0.18); vx = dx / l * s; vz = dz / l * s;
    if (l < 1.3 || !f.alive) { p.life = 0; if (f.alive) orbPool(f, f.pos); }
  }
  if (p.life <= 0) { const k = orbKey(f, p); if (k) delete f.st['fu_' + k]; }
  // one height all the way out, straight through slopes and walls; on the way back it comes down or up to its caster
  if (p.level == null) p.level = f.pos.y + ORB.high; if (p.ret) p.level = f.pos.y + ORB.high;
  p.vel.set(vx, clamp((p.level - p.pos.y) / Math.max(dt, 1e-3), -9, 9), vz);
}

// a ring (or a slice of one) lying on the ground, following steps and slopes; th = where the slice starts, len = how wide (radians)
function groundRing(p, r0, r, n, seg, th, len) {
  const y = groundH(p.x, p.z), geo = new THREE.RingGeometry(r0, r, seg, n, th || 0, len || TAU), v = geo.attributes.position;
  const lim = Phys.reach(p, r, 120), thin = r0 > r * 0.75;
  for (let i = 0; i < v.count; i++) {
    let x = v.getX(i), z = -v.getY(i); const d = Math.hypot(x, z), l = lim[Math.round((((Math.atan2(z, x) % TAU) + TAU) % TAU) / TAU * 120)]; // (no further than a wall lets it)
    const k = l >= r - 1e-3 ? 1 : thin ? l / r : Math.min(1, l / d); if (k < 1) { x *= k; z *= k; v.setX(i, x); v.setY(i, -z); }
    v.setZ(i, groundTop(p.x + x, p.z + z) - y);
  }
  return geo;
}

// The two shots that arrive almost at once: a bright head and a long streak, so you still see where they came from
const BOLTS = { boltTether: { c: 0xff50d0, len: 7, w: 0.42, s: 0.48 }, boltWound: { c: 0xff3f8a, len: 9, w: 0.7, s: 0.7 } };
Object.assign(Effects.prototype, {
  fastBolt(model) {
    const q = BOLTS[model], g = new THREE.Group(), halo = this.puff(q.c, 1), core = this.puff(0xffffff, 1); halo.scale.setScalar(q.s); core.scale.setScalar(q.s * 0.45);
    g.add(this.streak(q.c, q.len, q.w), this.streak(0xffe0f6, q.len * 0.8, q.w * 0.3), halo, core); return g;
  },
  voidOrb(heal) {
    const g = new THREE.Group(), t0 = performance.now(), R = 0.825;
    const core = new THREE.Mesh(new THREE.SphereGeometry(R * 0.86, 28, 20), new THREE.MeshBasicMaterial({ color: heal ? 0x0a5a30 : 0x0c0216 })); g.add(core);
    const shells = [[1, heal ? 0x40ff90 : 0xa050ff, 1, 1.7], [1.07, heal ? 0xe0ffc0 : 0xf0a0ff, 0.9, -1.1]].map(([s, c, o, sp]) => { const m = this.mat(c, o); m.map = this.soft('swirl'); m.side = THREE.FrontSide; const q = new THREE.Mesh(new THREE.SphereGeometry(R * s, 28, 20), m); q.rotation.z = 0.5 * Math.sign(sp); g.add(q); return [q, sp]; });
    const halo = this.puff(heal ? 0x40ff90 : 0x9a50ff, 0.55); halo.scale.setScalar(1.69); halo.renderOrder = -1; g.add(halo);
    const under = new THREE.Mesh(new THREE.CircleGeometry(1.06, 28), this.mat(heal ? 0x03301a : 0x14032a, 0.55, false)); under.rotation.x = -Math.PI / 2; under.position.y = -0.8; g.add(under);
    core.onBeforeRender = () => { const u = (performance.now() - t0) / 1000; for (const [q, sp] of shells) q.rotation.y = u * sp * 2; g.scale.setScalar(ORB.size * Math.min(1, 0.2 + u * 2.6)); }; g.scale.setScalar(ORB.size * 0.2);
    return g;
  },
  // The scream: the slice of ground it reaches (its real edge) lights up as walls of force roll out over it, and stays a moment
  // Green light spilled on the floor: a dark bed so it shows on pale stone, light welling up, and a rim that runs out with the time
  healPool(p, r, dur) {
    const y = groundH(p.x, p.z), at = { x: p.x, z: p.z }, fade = (u) => Math.min(1, u * dur / 0.25) * (u > 0.9 ? (1 - u) / 0.1 : 1), lay = (geo, m, h) => { const q = new THREE.Mesh(geo, m); q.rotation.x = -Math.PI / 2; q.position.set(p.x, y + h, p.z); return q; };
    const bed = lay(groundRing(at, 0.01, r, 16, 56), this.mat(0x03301a, 0, false), 0.05), gm = this.mat(0x30e080, 0); gm.map = this.soft('wave'); const glow = lay(groundRing(at, 0.01, r, 16, 56), gm, 0.065), rim = lay(groundRing(at, r - 0.14, r, 1, 72), this.mat(0x9dffc0, 0), 0.085), wm = this.mat(0x40f090, 0); this.wall(wm);
    const n = rim.geometry.index.count / 6; let t0 = 0;
    this.add(bed, dur, (e, u) => { bed.material.opacity = 0.62 * fade(u); }, true);
    this.add(glow, dur, (e, u) => { gm.opacity = (0.6 + 0.2 * Math.sin(u * dur * TAU)) * fade(u); }, true);
    this.add(rim, dur, (e, u) => { rim.material.opacity = 0.95 * fade(u); rim.geometry.setDrawRange(0, Math.max(0, Math.ceil(n * (1 - u))) * 6); }, true);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.6, 48, 1, true), wm); w.position.set(p.x, y + 0.3, p.z);
    this.add(w, dur, (e, u, dt) => { wm.opacity = 0.45 * fade(u); if (u > 0.9) return; for (t0 += dt; t0 > 0.05; t0 -= 0.05) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * r * 0.95; this.particle(new V3(p.x + Math.cos(a) * d, y + 0.08, p.z + Math.sin(a) * d), new V3(0, rand(0.8, 1.8), 0), pick([0x6aff9a, 0xc8ffd8, 0x2ad47a]), rand(0.05, 0.09), rand(0.6, 1.1), 0); } }, true);
  },
  // The scream: sound you can see. Curved pulses of pressure leave the mouth one after the other, like ")))", trembling as they grow, until the edge
  // of the reach; the same beat runs over the floor as ripples. The first pulse is the one that hits (howlFront).
  howl(pos, yaw, r, arc) {
    const a = arc * Math.PI / 180, y = groundH(pos.x, pos.z), RUN = HOWL.run, N = 7, GAP = 0.045, UP = 1.45;
    if (!this._pulseG) this._pulseG = new THREE.PlaneGeometry(2, 2, 72, 28);
    for (let k = 0; k < N; k++) {
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { R: { value: 0.5 }, half_: { value: a / 2 }, time: { value: 0 }, power: { value: 0 }, amp: { value: 0 }, up: { value: UP } },
        vertexShader: `uniform float R, half_, time, amp, up; varying vec2 q; varying float lit;
          vec3 at(vec2 p) { float g = p.x * half_, el = p.y * 0.72; float s = R + amp * (sin(p.x * 34.0 - time * 70.0) * 0.6 + sin(p.y * 21.0 + time * 58.0) * 0.4) - 0.1 * R * p.y * p.y; return vec3(sin(g) * cos(el * 0.6) * s, max(0.03, up * (1.0 - 0.12 * R / 5.5) + sin(el) * (0.32 + 0.27 * s)), cos(g) * cos(el * 0.6) * s); }
          void main() { q = position.xy; vec3 w = at(q), n = normalize(cross(at(q + vec2(0.02, 0.)) - w, at(q + vec2(0., 0.02)) - w) + 1e-5); vec4 mv = modelViewMatrix * vec4(w, 1.0); lit = 1.0 - abs(dot(normalize(normalMatrix * n), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float time, power; varying vec2 q; varying float lit;
          void main() {
            float d = length(q * vec2(1.0, 0.95)), edge = smoothstep(1.0, 0.86, d); if (edge <= 0.0) discard;
            float rings = pow(0.5 + 0.5 * sin(d * 30.0 - time * 48.0), 3.0), rim = smoothstep(0.7, 0.93, d) * edge, side = pow(lit, 2.2);
            vec3 c = mix(vec3(0.36, 0.1, 0.85), vec3(0.95, 0.86, 1.0), clamp(rings * 0.55 + rim * 0.6 + side * 0.7, 0.0, 1.0));
            gl_FragColor = vec4(c, clamp((0.07 + rings * 0.24 * (0.35 + d) + rim * 0.55 + side * 0.6) * edge, 0.0, 0.95) * power);
          }` });
      const w = new THREE.Mesh(this._pulseG, m), U = m.uniforms, late = k * GAP, L = RUN + late + 0.16, strong = k ? 0.85 - 0.09 * k : 1; w.frustumCulled = false; w.renderOrder = 9 - k; w.rotation.y = yaw; w.position.set(pos.x, y, pos.z);
      this.add(w, L, (e, q) => { const t = q * L - late; w.visible = t > 0; if (t <= 0) return; const x = clamp(t / RUN, 0, 1), end = clamp((t - RUN) / 0.16, 0, 1); U.R.value = Math.max(0.45, howlFront(t, r) - 0.45 * (1 - x)) + 0.25 * end; U.time.value = t + k; U.amp.value = 0.05 + 0.05 * x; U.power.value = strong * Math.min(1, t / 0.04) * (1 - 0.25 * x) * (1 - end); }, false);
    }
    // the floor: ripples running outward inside the exact area that gets hit
    const LONG = RUN + N * GAP + 0.35, fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { front: { value: 0 }, r: { value: r }, time: { value: 0 }, fade: { value: 1 }, half_: { value: a / 2 } },
      vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float front, r, time, fade, half_; varying vec2 q;
        void main() { float d = length(q), g = abs(atan(q.x, -q.y)); if (d > front) discard; float in_ = (half_ - g) * d;
          float w = 0.5 + 0.5 * sin(d * 13.0 - time * 62.0 + 0.35 * sin(g * 30.0 + time * 40.0)), line = max(smoothstep(0.1, 0.03, in_), front >= r - 0.01 ? smoothstep(r - 0.14, r - 0.08, d) : smoothstep(front - 0.3, front, d));
          vec3 c = mix(vec3(0.13, 0.03, 0.32), vec3(0.72, 0.42, 1.0), pow(w, 2.5)); c = mix(c, vec3(0.93, 0.8, 1.0), line); gl_FragColor = vec4(c, max(0.42 + 0.4 * pow(w, 2.5), line * 0.9) * smoothstep(0.3, 0.9, d) * fade); }` });
    const floor = new THREE.Mesh(groundRing(pos, 0.3, r, 14, 30, yaw - Math.PI / 2 - a / 2, a), fm); floor.rotation.x = -Math.PI / 2; floor.position.set(pos.x, y + 0.06, pos.z); fm.uniforms.half_.value = a / 2;
    // (the slice is already turned to the right side, so its angle is measured from its own middle)
    fm.fragmentShader = fm.fragmentShader.replace('abs(atan(q.x, -q.y))', `abs(mod(atan(q.y, q.x) - ${(yaw - Math.PI / 2).toFixed(5)} + 9.42477796, 6.28318531) - 3.14159265)`);
    this.add(floor, LONG, (e, q) => { const t = q * LONG; fm.uniforms.front.value = howlFront(t, r); fm.uniforms.time.value = t; fm.uniforms.fade.value = Math.min(1, (1 - q) / 0.35); }, true);
    // grit shaken off the floor
    const grit = (n, s) => { for (let i = 0; i < n; i++) { const v = fwd(yaw + rand(-0.48, 0.48) * a), x = pos.x + v.x * s, z = pos.z + v.z * s; this.particle(new V3(x, Math.max(y, groundH(x, z)) + 0.05, z), new V3(v.x * rand(2, 5), rand(0.6, 1.8), v.z * rand(2, 5)), pick([0xc8a0ff, 0x9a60ff]), rand(0.03, 0.055), rand(0.25, 0.4), 6); } };
    let n = 0; this.add(new THREE.Object3D(), RUN, (e, q, dt) => { for (n += dt; n > 0.03; n -= 0.03) grit(3, howlFront(q * RUN, r)); }, false);
  }
});

// ---- Open Wound: three glowing gashes that always face you, dripping, for as long as the target is torn open; they burst as it closes ----
let WOUND_TEX = null;
function woundFx(f, dt) {
  const on = f.has('rupture');
  if (!on) {
    if (f.woundM && f.woundM.visible) { f.woundM.visible = false; Net.mute++; G.fx.burst(f.chest(), 0xff5ab0, 16, 5); G.fx.ring(f.pos, 1.8, 0xe060c0); Net.mute--; }
    return;
  }
  if (!f.woundM) {
    if (!WOUND_TEX) WOUND_TEX = [16, 0].map((fat) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; if (!fat) { g.shadowColor = '#fff'; g.shadowBlur = 5; } for (const o of [-27, 0, 27]) { const w = (o ? 5 : 7) + fat * 0.4, e = (o ? 40 : 50) + fat * 0.4; g.beginPath(); g.moveTo(64 + o + e * 0.45, 64 - e); g.quadraticCurveTo(64 + o + w * 1.6, 64, 64 + o - e * 0.45, 64 + e); g.quadraticCurveTo(64 + o - w * 1.6, 64, 64 + o + e * 0.45, 64 - e); g.fill(); } return new THREE.CanvasTexture(c); });
    const g = f.woundM = new THREE.Group(), at = new V3(), one = new V3();
    [[0x1c0212, 0.85, false], [0xff3f9c, 1, true]].forEach(([c, o, add], i) => {
      const m = G.fx.mat(c, o, add); m.map = WOUND_TEX[i]; const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); q.frustumCulled = false; q.renderOrder = 5 + i;
      q.onBeforeRender = (r, s, cam) => { at.copy(f.chest()); one.copy(cam.position).sub(at).normalize(); at.addScaledVector(one, 0.5 + i * 0.01); const k = 0.95 + 0.07 * Math.sin(performance.now() / 130); q.matrixWorld.compose(at, cam.quaternion, one.set(k, k, k)); };
      g.add(q);
    });
    f.group.add(g);
  }
  f.woundM.visible = true; f.woundT = (f.woundT || 0) - dt;
  if (f.woundT <= 0) { f.woundT = 0.09; Net.mute++; G.fx.particle(f.chest().add(new V3(rand(-0.3, 0.3), rand(-0.3, 0.2), rand(-0.3, 0.3))), new V3(rand(-0.4, 0.4), 0.3, rand(-0.4, 0.4)), pick([0xff3f9c, 0xc02070]), rand(0.05, 0.08), 0.6, 7); Net.mute--; }
}

// ---------- the blade lives on mana ----------
const RIFT_BLADE = { drain: 7 }; // mana a second; none comes back while it is out. At 0 it is gone
function bladeMana(f, dt) {
  f.mana = Math.max(0, f.mana - RIFT_BLADE.drain * dt);
  if (f.mana <= 0) { delete f.st.voidblade; G.fx.burst(f.chest(), 0xb080ff, 12, 3); Sfx3(f, 'voidcast', 0.4); }
}
const RIFT_R = 4.5 + 7; // the torn ground: its old radius and four character lengths more
// ---------- right mouse without the blade: health into mana ----------
const BLOOD = { hp: 0.06, mana: 22, stop: 0.12 }; // a second: this share of your full health for this much mana; it never takes the last 12 %
function bloodMana(f, dt) {
  if (f.mana >= 100 || f.hp <= f.maxHp * BLOOD.stop) return false;
  f.hp = Math.max(f.maxHp * BLOOD.stop, f.hp - f.maxHp * BLOOD.hp * dt); f.mana = Math.min(100, f.mana + BLOOD.mana * dt);
  f.chanTick = (f.chanTick || 0) - dt;
  if (f.chanTick <= 0) { f.chanTick = 0.16; const c = f.chest(), d = fwd(f.yaw); for (let i = 0; i < 3; i++) G.fx.particle(c.clone().add(new V3(rand(-0.25, 0.25), rand(-0.3, 0.2), rand(-0.25, 0.25))), new V3(d.x * 1.6, rand(0.4, 1.4), d.z * 1.6), i ? 0xff2a50 : 0xa060ff, 0.07, 0.4, -1); if ((f.chanN = (f.chanN || 0) + 1) % 4 === 1) Sfx3(f, 'voidcast', 0.25); }
  return true;
}
