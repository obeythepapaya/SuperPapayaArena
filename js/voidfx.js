'use strict';
// The void gauntlet's own looks: the orb that goes out and comes back, the scream's shockwave, the open wound.

// ---- Withering Orb: a big ball that flies where you look, up or down too, and comes back the way it went. It goes through people, never through ground or walls:
// there it sticks until its time out is over, then it heads back (user, 2026-12-25) ----
const HOWL = { run: 0.12 }; // what you see of the scream's first pulse: seconds from the caster to the edge (it hits at once)
const howlFront = (t, r) => 0.9 + (r - 0.9) * (1 - Math.pow(1 - clamp(t / HOWL.run, 0, 1), 1.3)); // how far it has come
// the whole cone is hit in the same instant, each one once (a roll through it works)
function howlHit(f, range, arc, dmg, o) {
  const me = { pos: f.pos.clone(), yaw: f.yaw }, r = range * MELEE_REACH, seen = new Set();
  const step = () => { if (!f.alive) return; for (const e of G.targets(f)) if (!seen.has(e) && d2(me.pos, e.pos) - e.radius <= r + 0.2 && G.inSwing(me, e, range, arc) && Phys.los(me.pos, e.pos)) { if (G.damage(f, e, dmg, o)) { seen.add(e); G.fx.burst(e.chest(), 0xd8b0ff, 8, 3); } } };
  step(); G.later(0.06, step); // (a moment later once more: for whoever was just rolling in)
}
const ORB = { size: 2, hit: 3.27, out: 1.12, hang: 0.03, speed: 14, back: 12, high: 1.7, rest: 1.45, wall: 1.2, boom: 120, boomR: 4, pool: { r: 6.5, t: 4.5, heal: 16 } }; // seconds out, seconds hanging, m/s at the start, m/s back; its middle over your feet at the start, over the ground it lies on, and from the wall it sticks to; blown up: damage and reach; the healing pool: size, seconds, healing every half second
// It turns green: from here on it hurts nobody; where it ends (with you, or where you press again) it sinks into the ground and heals. (A new number, so that friends' screens draw it anew.)
function orbTurn(p) {
  if (p.ret) return; p.ret = true; p.retT = 0; p.hit.clear(); p.o = Object.assign({}, p.o, { model: 'orbHeal', color: 0x40e080, color2: 0xc8ffd8 }); p.id = 'h' + p.id;
  dropMesh(p.mesh); p.mesh = G.fx.projMesh(p.o); p.mesh.position.copy(p.pos); scene.add(p.mesh); G.fx.burst(p.pos, 0x60ff9a, 14, 4); Sfx3At(p.pos, 'heal', 0.6);
}
const orbKey = (f, p) => ['q', 'r', 'f'].find(k => f.kit.void && f.kit.void[k] === p.sk);
const orbUp = (f) => !!(f.hk.void && f.hk.void.n.has('vo_det'));
function orbPool(f, at) {
  const P = ORB.pool, up2 = f.hk.void && f.hk.void.n.has('vo_det2'), up = orbUp(f), r = P.r * (up ? 1.3 : 1), n = P.heal * (up ? 1.4 : 1), p = new V3(at.x, groundH(at.x, at.z), at.z); G.fx.healPool(p, r, P.t); Sfx3At(p, 'heal');
  for (let t = 0.25; t < P.t; t += 0.5) G.later(t, () => { for (const a of G.alliesOf(f)) if (d2(a.pos, p) < r && Phys.los(p, a.pos)) { G.heal(f, a, n); if (up2) cleanse(a, ['burn', 'bleed', 'poison', 'slow']); } });
}
// pressed again: it goes off where it is. Purple on the way out (damage), green on the way back (the healing pool)
function orbBoom(f) {
  for (const p of G.projectiles) if (p.owner === f && p.o.back && p.life > 0) {
    const up = orbUp(f);
    if (p.ret) orbPool(f, p.pos); else p.o = Object.assign({}, p.o, { explode: { r: ORB.boomR * (up ? 1.3 : 1), dmg: ORB.boom * (up ? 1.4 : 1), opts: { kind: 'magic', unblockable: true } } });
    p.life = 0;
  }
}
// Where it starts (a little over the hand, so that the big ball clears the floor) and the way it takes: to what is under the crosshair. Ground there: it comes to lie on that spot
function orbLane(f) {
  const h = handRay(f) || { o: f.chest(), dir: f.aimDir.clone(), far: 20 }, at = new V3(h.o.x, f.pos.y + ORB.high, h.o.z); if (!Phys.clear(h.o, at)) at.copy(h.o);
  const to = h.o.clone().addScaledVector(h.dir, h.far), g = groundH(to.x, to.z), up = to.y - g, spot = up < 0.35 ? Math.hypot(to.x - at.x, to.z - at.z) - 0.4 : 1e9; if (up < 0.35) to.y = g + ORB.rest; else if (up < ORB.high) to.y = g + ORB.high; // (spot: how far it is to the ground you aim at; before that it rolls over low steps and bumps) (aimed at somebody's body: level over the ground, through them and on)
  const dir = to.sub(at); if (dir.lengthSq() < 0.01) dir.copy(h.dir); return { hand: h.o, at, spot, dir: dir.normalize() };
}
// The ground under it is a little too high: a step or a bump (it rolls over that), or a real slope (it stops)?
function orbBump(p, lane) {
  if (Math.hypot(p.at.x - lane.at.x, p.at.z - lane.at.z) >= lane.spot) return false; const h = Math.hypot(lane.dir.x, lane.dir.z), a = p.at, g = (t) => groundH(a.x + lane.dir.x / h * t, a.z + lane.dir.z / h * t); if (h < 0.5) return false;
  return g(1.2) - g(0) < 0.75 && g(0.25) + ORB.rest - a.y < 0.75;
}
// how far it can go along d before it touches something (at most L)
function orbFree(a, d, L) {
  let best = Math.max(0, Math.min(L, Phys.ray3(a, d, L + ORB.wall, true).t - ORB.wall));
  const n = Math.max(1, Math.ceil(best / 0.1)), gap = (t) => a.y + d.y * t - groundH(a.x + d.x * t, a.z + d.z * t) - ORB.rest; let g0 = gap(0);
  for (let i = 1; i <= n; i++) { const t = best * i / n, g = gap(t); if (g < 0 && g < g0 - 1e-5) return g0 > 0 ? best * (i - 1 + g0 / (g0 - g)) / n : best * (i - 1) / n; g0 = g; } // (already low, but on its way up: it may go)
  return best;
}
function orbFly(p, dt) {
  const f = p.owner, home = p.home || (p.home = f.pos.clone()), lane = p.o.lane; p.age = (p.age || 0) + dt; // (home: where it was cast; it goes back there, not after you)
  if (!p.at) { p.at = lane.at.clone(); p.off = p.pos.clone().sub(p.at); } // (at: where it is on its way; off: from the hand up onto that way, in the first moment)
  if (!p.ret) {
    const u = clamp(p.age / ORB.out, 0, 1), s = ORB.speed * (1 - u * u * u) * dt;
    if (!p.held && s > 0) { let go = orbFree(p.at, lane.dir, s); p.at.addScaledVector(lane.dir, go); if (Math.hypot(p.at.x - lane.at.x, p.at.z - lane.at.z) >= lane.spot + 0.4) go = 0; // (there: it lies on the spot you aimed at)
      if (go < s - 1e-4 && orbBump(p, lane)) { const a = p.at.clone(), l = s - go; if (Phys.ray3(a, lane.dir, l + ORB.wall, true).t >= l + ORB.wall - 1e-3) { a.addScaledVector(lane.dir, l); a.y = Math.max(a.y, groundH(a.x, a.z) + ORB.rest); p.at.copy(a); go = s; } }
      if (go < s - 1e-4) { p.held = true; G.fx.burst(p.at, 0x9a50ff, 10, 3); Sfx3At(p.at, 'holePop', 0.35); } }
    if (p.age >= ORB.out + ORB.hang) orbTurn(p);
  } else {
    p.retT += dt; const d = lane.at.clone().sub(p.at), l = d.length(), s = Math.min(l, ORB.back * Math.min(1, 0.35 + p.retT / 0.18) * dt); if (l > 1e-4) p.at.addScaledVector(d, s / l); p.at.y = Math.max(p.at.y, Math.min(lane.at.y, groundH(p.at.x, p.at.z) + ORB.rest)); // (the way it came, so nothing is in between)
    if (l < 1.3 || !f.alive) { p.life = 0; if (f.alive) orbPool(f, home); }
  }
  if (p.life <= 0) { const k = orbKey(f, p); if (k) delete f.st['fu_' + k]; }
  p.vel.copy(p.at).addScaledVector(p.off, Math.max(0, 1 - p.age / 0.15)).sub(p.pos).divideScalar(Math.max(dt, 1e-3));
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
    const sm = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Vector3(p.x, p.z, r) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vW; uniform float uT, uK; uniform vec3 uC; float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); } float n2(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() { vec2 d = vW - uC.xy; float l = length(d) / uC.z; vec2 q = vW * 0.9; vec2 w = vec2(n2(q + uT * 0.22), n2(q.yx + 5.2 - uT * 0.18)); float a = n2(q * 1.7 + w * 2.6 + vec2(0.0, uT * 0.3)), b = n2(q * 3.6 - w * 2.0 - uT * 0.24); float vein = pow(1.0 - abs(a * 2.0 - 1.0), 7.0) + 0.55 * pow(1.0 - abs(b * 2.0 - 1.0), 9.0), edge = smoothstep(0.72, 0.99, l) * (0.55 + 0.75 * n2(vec2(atan(d.y, d.x) * 6.0, uT * 0.9))), deep = smoothstep(1.0, 0.94, l);
          vec3 c = vec3(0.02, 0.17, 0.09) * (0.5 + 0.7 * a) + vec3(0.16, 0.78, 0.40) * vein * (0.45 + 0.35 * l) + vec3(0.72, 1.0, 0.70) * pow(vein, 3.0) * 0.45 + vec3(0.22, 0.9, 0.5) * edge * 0.6; float al = deep * (0.40 + 0.25 * vein + 0.3 * edge) * uK; gl_FragColor = vec4(c * deep * uK, al); }` });
    const bed = lay(groundRing(at, 0.01, r, 16, 56), sm, 0.055), rim = lay(groundRing(at, r - 0.07, r, 1, 72), this.mat(0x9dffc0, 0), 0.085), wm = this.mat(0x40f090, 0); this.wall(wm); // (living light in veins on the ground; it was one flat green sheet: user, 2026-12-29)
    const n = rim.geometry.index.count / 6; let t0 = 0;
    this.add(bed, dur, (e, u) => { sm.uniforms.uT.value = u * dur; sm.uniforms.uK.value = fade(u); }, true);
    this.add(rim, dur, (e, u) => { rim.material.opacity = 0.95 * fade(u); rim.geometry.setDrawRange(0, Math.max(0, Math.ceil(n * (1 - u))) * 6); }, true);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.6, 48, 1, true), wm); w.position.set(p.x, y + 0.3, p.z);
    this.add(w, dur, (e, u, dt) => { wm.opacity = 0.22 * fade(u); if (u > 0.9) return; for (t0 += dt; t0 > 0.035; t0 -= 0.035) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * r * 0.95; this.particle(new V3(p.x + Math.cos(a) * d, y + 0.08, p.z + Math.sin(a) * d), new V3(0, rand(0.8, 1.8), 0), pick([0x6aff9a, 0xc8ffd8, 0x2ad47a]), rand(0.025, 0.055), rand(0.6, 1.1), 0); } }, true);
  },
  // The scream: sound you can see. Curved pulses of pressure leave the mouth one after the other, like ")))", trembling as they grow, until the edge
  // of the reach; the same beat runs over the floor as ripples. The first pulse is the one that hits (howlFront).
  howl(pos, yaw, r, arc) {
    const a = arc * Math.PI / 180, y = groundH(pos.x, pos.z), RUN = HOWL.run, N = 3, GAP = 0.075, UP = 1.45;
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
            vec3 c = mix(vec3(0.44, 0.06, 1.0), vec3(1.0, 0.42, 0.95), clamp(rings * 0.55 + rim * 0.6 + side * 0.7, 0.0, 1.0));
            gl_FragColor = vec4(c, clamp((0.03 + rings * 0.09 * (0.35 + d) + rim * 0.22 + side * 0.85) * edge, 0.0, 0.9) * power);
          }` });
      const w = new THREE.Mesh(this._pulseG, m), U = m.uniforms, late = k * GAP, L = RUN + late + 0.16, strong = k ? 0.85 - 0.09 * k : 1; w.frustumCulled = false; w.renderOrder = 9 - k; w.rotation.y = yaw; w.position.set(pos.x, y, pos.z);
      this.add(w, L, (e, q) => { const t = q * L - late; w.visible = t > 0; if (t <= 0) return; const x = clamp(t / RUN, 0, 1), end = clamp((t - RUN) / 0.16, 0, 1); U.R.value = Math.max(0.45, howlFront(t, r) - 0.45 * (1 - x)) + 0.25 * end; U.time.value = t + k; U.amp.value = 0.05 + 0.05 * x; U.power.value = strong * Math.min(1, t / 0.04) * (1 - 0.25 * x) * (1 - end); }, false);
    }
    // the floor: ripples running outward inside the exact area that gets hit
    const LONG = RUN + N * GAP + 0.35, fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { front: { value: 0 }, r: { value: r }, time: { value: 0 }, fade: { value: 1 }, half_: { value: a / 2 }, yaw: { value: yaw - Math.PI / 2 } },
      vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float front, r, time, fade, half_, yaw; varying vec2 q;
        float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); } float n2(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() { float d = length(q), g = abs(mod(atan(q.y, q.x) - yaw + 9.42477796, 6.28318531) - 3.14159265); if (d > front) discard; float in_ = (half_ - g) * d; // (dust and shadow pressed off the floor in torn waves; it was a grid of lines)
          float n = n2(q * 2.3) * 0.6 + n2(q * 6.1 + 3.0) * 0.4, ang = atan(q.y, q.x), ray = n2(vec2(ang * 26.0, d * 0.7 - time * 3.0)), tail = exp(-(front - d) * 0.55), wv = pow(0.5 + 0.5 * sin(d * 5.2 - time * 34.0 + n * 2.6), 4.0) * tail, crest = exp(-pow((front - d) / 0.20, 2.0)), soft = smoothstep(0.0, 0.42, in_ - 0.25 * n + 0.08), line = smoothstep(0.07, 0.02, in_) + (front >= r - 0.01 ? smoothstep(r - 0.09, r - 0.04, d) : 0.0);
          vec3 c = vec3(0.05, 0.02, 0.10) + vec3(0.16, 0.03, 0.42) * n + vec3(0.62, 0.16, 1.0) * wv * (0.7 + 1.1 * ray) + vec3(1.0, 0.36, 0.92) * crest * (0.8 + 0.8 * ray) + vec3(0.80, 0.30, 1.0) * line; float a = max(soft * (0.55 + 0.5 * wv + 0.7 * crest + 0.2 * ray), line * 0.6) * smoothstep(0.3, 1.1, d) * fade; gl_FragColor = vec4(c, clamp(a, 0.0, 0.9)); }` });
    const floor = new THREE.Mesh(groundRing(pos, 0.3, r, 14, 30, yaw - Math.PI / 2 - a / 2, a), fm); floor.rotation.x = -Math.PI / 2; floor.position.set(pos.x, y + 0.06, pos.z); fm.uniforms.half_.value = a / 2;
    // (the slice is already turned to the right side, so its angle is measured from its own middle: uniform yaw. It used to stand in the text of the shader, and every scream built a new one: 1/20 s)
    this.add(floor, LONG, (e, q) => { const t = q * LONG; fm.uniforms.front.value = howlFront(t, r); fm.uniforms.time.value = t; fm.uniforms.fade.value = Math.min(1, (1 - q) / 0.35); }, true);
    // grit shaken off the floor
    const grit = (n, s) => { for (let i = 0; i < n; i++) { const v = fwd(yaw + rand(-0.48, 0.48) * a), x = pos.x + v.x * s, z = pos.z + v.z * s; this.particle(new V3(x, Math.max(y, groundH(x, z)) + 0.05, z), new V3(v.x * rand(2, 5), rand(0.6, 1.8), v.z * rand(2, 5)), pick([0xc070ff, 0x8a3cff, 0xff5ad8]), rand(0.03, 0.055), rand(0.25, 0.4), 6); } };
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

// ---------- the blade and mana ----------
// Holding the blade costs nothing and mana comes back as always. Only skills can end it: with the blade out a void skill may take your last mana
// even when it costs more than you have; that leaves you at 0, and at 0 the blade is gone.
const lacksMana = (f, ab) => !!ab.mana && f.mana < ab.mana && !(f.has('voidblade') && ab.wid === 'void' && ab.key !== 'Rift Blade' && f.mana >= 1) && !bladeOut(f, ab);
function bladeMana(f) { if (f.mana <= 0) { f.mana = 0; bladeAway(f); } }
// Pressed again the blade is put away: back to shooting, and only now its cooldown starts (user, 2026-12-23). The same when the last mana ends it.
const BLADE_MIN = 0.5; // seconds it is out before a second press counts (a double tap does not put it away again)
function bladeOut(f, ab) { return ab.key === 'Rift Blade' && f.has('voidblade'); }
const bladeFresh = (f) => f.st.voidblade.max - f.st.voidblade.t < BLADE_MIN;
function bladeAway(f) {
  delete f.st.voidblade; const K = f.kit.void; for (const k in K) if (K[k] && K[k].key === 'Rift Blade') f.cdsBy.void[k] = K[k].cd;
  G.fx.burst(f.chest(), 0xb080ff, 12, 3); Sfx3(f, 'voidcast', 0.4);
}
const RIFT_R = 4.5 + 7; // the torn ground: its old radius and four character lengths more
// ---------- right mouse without the blade: health into mana ----------
const BLOOD = { hp: 0.045, mana: 22, stop: 0.12 }; // a second: this share of your full health for this much mana; it never takes the last 12 %
function bloodMana(f, dt) {
  const full = f.mana >= 100, dry = f.hp <= f.maxHp * BLOOD.stop, fresh = !f._bloodAt || G.time - f._bloodAt > 0.1; f._bloodAt = G.time;
  if (full || dry) { if (fresh) G.float(f, full ? 'MANA FULL' : 'TOO LITTLE LIFE', 'dodge'); return false; } // (pressed for nothing: it says why)
  f.hp = Math.max(f.maxHp * BLOOD.stop, f.hp - f.maxHp * BLOOD.hp * dt); f.mana = Math.min(100, f.mana + BLOOD.mana * dt);
  f.chanTick = (f.chanTick || 0) - dt;
  if (f.chanTick <= 0) { f.chanTick = 0.62; Sfx3(f, 'drain'); } // (what it looks like: bleedPose in handcast.js)
  return true;
}

// ================= the Rift Blade: two curved prongs of light out of one fist =================
// Each prong is a thin lens: deep color in the middle, nearly white along its edges, with streaks of energy running up it. (x = width, z = along the blade)
const RIFT = { len: 1.36, out: [[0.02, 0.05], [0.1, 0.075], [0.158, 0.2], [0.17, 0.42], [0.15, 0.72], [0.105, 1.05], [0.04, 1.36]], inn: [[0.012, 0.1], [0.045, 0.125], [0.062, 0.24], [0.072, 0.44], [0.07, 0.72], [0.058, 1.03], [0.04, 1.36]] };
let riftTex = null;
function riftStreaks() { // (one small picture for all blades, tiled along the prong)
  if (riftTex) return riftTex; const c = document.createElement('canvas'); c.width = 32; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, 32, 128);
  for (let i = 0; i < 26; i++) { const x = (i * 7.3) % 32, y = (i * 37) % 128, h = 18 + (i * 13) % 34, v = i % 3 ? 255 : 90; for (const o of [0, -128]) { const q = g.createLinearGradient(0, y + o, 0, y + o + h); q.addColorStop(0, `rgba(${v},${v},${v},0)`); q.addColorStop(0.5, `rgba(${v},${v},${v},.55)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(x, y + o, 1.6 + i % 3, h); } }
  riftTex = new THREE.CanvasTexture(c); riftTex.wrapS = riftTex.wrapT = THREE.RepeatWrapping; return riftTex;
}
function riftProng(side, long, fat, thick, inner, edge) { // fat = how far it is blown up round its middle line (the glow), inner/edge = colors
  const N = 26, M = 6, line = (l) => new THREE.CatmullRomCurve3(l.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(N), A = line(RIFT.out), B = line(RIFT.inn), P = [], C = [], U = [], I = [], c = new THREE.Color();
  for (const up of [1, -1]) { const at = P.length / 3; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = j / M, e = Math.abs(2 * u - 1), k = 0.5 + (u - 0.5) * fat, a = A[i], b = B[i]; P.push(side * lerp(b.x, a.x, k), up * thick * (1 - e * e) * Math.min(1, (N - i) / 5 + 0.1), lerp(b.z, a.z, k) * long); c.copy(inner).lerp(edge, Math.pow(e, thick > 0.02 ? 3 : 7)); C.push(c.r, c.g, c.b); U.push(u, i / N * 2.2); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = at + i * (M + 1) + j, r = q + M + 1; up * side > 0 ? I.push(q, r, q + 1, q + 1, r, r + 1) : I.push(q, q + 1, r, q + 1, r + 1, r); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
function buildRiftBlade(f, s) {
  const base = new THREE.Color(glowOf(f, 0x9a4dff)), deep = base.clone().multiplyScalar(0.55), white = base.clone().lerp(new THREE.Color(0xffffff), 0.72), none = new THREE.Color(0), fire = s.userData.fire = new THREE.Group(); s.add(fire);
  const map = s.userData.map = riftStreaks(); // (one for all: every blade runs at the same pace)
  const put = (g, m, order) => { const q = new THREE.Mesh(g, m); q.renderOrder = order; fire.add(q); return q; };
  const body = new THREE.MeshBasicMaterial({ vertexColors: true, map, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false }), halo = s.userData.halo = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const [side, long] of [[1, 1], [-1, 0.93]]) { put(riftProng(side, long, 1, 0.013, deep, white), body, 2); put(riftProng(side, long, 2.1, 0.03, base.clone().multiplyScalar(0.7), none), halo, 3); }
  // what the hand holds: a dark grip through the fist and a small crescent the light comes out of
  const dark = new THREE.MeshStandardMaterial({ color: 0x17111f, roughness: 0.35, metalness: 0.75 }), lit = new THREE.MeshBasicMaterial({ color: white }); f.mats.push(dark);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.17, 10), dark); grip.rotation.x = Math.PI / 2; grip.position.z = -0.015; s.add(grip);
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.015, 8, 20, Math.PI * 0.8), dark); guard.rotation.set(Math.PI / 2, 0, 0); guard.rotation.z = Math.PI * 0.1; guard.position.z = 0.075; guard.scale.set(1.1, 0.55, 1); s.add(guard);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), lit); spark.position.z = 0.1; spark.scale.set(1.5, 0.7, 1); s.add(spark);
}
// every frame: it shoots out of the fist when drawn, and the energy keeps running up it
function riftGlow(f, dt) {
  const s = f.vblade, on = f.has('voidblade'), d = s.userData; if (!on) { s.visible = false; d.out = 0; return; } s.visible = true; if (!d.fire) return;
  d.out = Math.min(1, (d.out || 0) + dt / 0.16); const k = 1 - Math.pow(1 - d.out, 3); d.fire.scale.set(0.35 + 0.65 * k, 1, Math.max(0.02, k)); d.map.offset.y = -G.time * 1.7 % 1; d.halo.opacity = (0.24 + 0.05 * Math.sin(G.time * 23) + 0.03 * Math.sin(G.time * 41)) * (1 + (1 - d.out) * 1.2);
}
