'use strict';
// ================= weight: what a heavy weapon does to the floor (user, 2026-12-29: great axe and war hammer after spear and sword and shield) =================
// As in the user's videos: nothing during the swing, then one short burst. Stone breaks, dust runs along the ground, chips fly; no glass walls, no lightning lines, no cotton balls.
{
  const E = Effects.prototype, zoneFire = E.zone, STONE = [0x1c1713, 0x15110e, 0x26201a], DUST = [0x3b332a, 0x2d2720, 0x494036];
  const out = (t) => 1 - (1 - t) * (1 - t);
  // a floor broken into crooked slabs: k = the cracks, rim = the edges that catch the light, e1/e2 = how far to the next crack
  const CRACKED = `vec2 q = vW.xz - uC.xy; float l = length(q) / uC.z, n = n2(vW.xz * 2.1) * 0.6 + n2(vW.xz * 5.7) * 0.4; vec2 wq = vW.xz + (vec2(n2(vW.xz * 1.3), n2(vW.xz * 1.3 + 9.1)) - 0.5) * 0.9 + (n - 0.5) * 0.22; float a = atan(q.y, q.x) + (n2(vW.xz * 1.1 + 3.0) - 0.5) * 1.7 * l + (n - 0.5) * 0.45 * l; vec2 dir = vec2(cos(a), sin(a)); float reach = uT * (0.55 + 0.52 * n2(dir * 2.3 + uC.x)), in1 = 1.0 - smoothstep(reach - 0.10, reach, l);
      float e1 = plate(dir * 1.75 + uC.xy), e2 = plate(wq * 1.35), e3 = plate(wq * 1.35 + vec2(0.05, 0.03)), m2 = smoothstep(0.92, 0.30, l + (n - 0.5) * 0.5); float c1 = 1.0 - smoothstep(0.0, (0.020 + 0.055 * (1.0 - l)) * (0.35 + 1.2 * n), e1), c2 = (1.0 - smoothstep(0.0, 0.035 + 0.045 * n, e2)) * m2, k = max(c1, c2) * in1, rim = clamp((e3 - e2) * 11.0, -1.0, 1.0) * exp(-e2 * 6.0) * m2 * in1 * (1.0 - k); // (rim: one side of every slab catches the light, the other lies in shade)
`;
  // broken floor with heat in the cracks that cools down (color = of the heat, lit = how long it glows)
  E.crack = function (p, r, color, dur, lit = 0) {
    const m = groundFx('hot', `${CRACKED}      float h = uG * smoothstep(0.80, 0.05, l + (n - 0.5) * 0.45), g = max(exp(-e1 * 16.0), exp(-e2 * 14.0) * m2) * in1, al = min(0.94, k * 0.92 + (1.0 - smoothstep(0.1, 0.95, l)) * 0.22 * n * in1 + abs(rim) * 0.30) * uK; vec3 c = mix(vec3(0.15, 0.125, 0.10), vec3(0.02, 0.017, 0.014), clamp(k * 1.5, 0.0, 1.0)) * al + vec3(0.62, 0.54, 0.44) * max(rim, 0.0) * 0.32 * uK + (uH * (k * 1.15 + g * 0.22) + vec3(1.0, 0.8, 0.5) * k * k * h * 0.8) * h * uK; gl_FragColor = vec4(c, al);`, { uH: { value: new THREE.Color(color) }, uG: { value: 1 } }), U = m.uniforms, L = Math.min(0.75, lit || dur / 1.5); U.uC.value.set(p.x, p.z, r); const d = landMesh(p, 0.01, r, m, 0.045); d.lay(1);
    this.add(d, dur, (e, q) => { const t = q * dur; U.uT.value = 1.06 * out(Math.min(1, t / 0.15)); U.uK.value = q > 0.7 ? (1 - q) / 0.3 : 1; U.uG.value = Math.pow(Math.max(0, 1 - t / L), 1.6); }, true);
    if (!this._still) this.impact(p, r, color);
  };
  // the burst itself: a flash low over the ground, the air pushed away, dust running outward, chips
  E.impact = function (p, r, color, k = 1) {
    const y = groundH(p.x, p.z), at = new V3(p.x, y + 0.48, p.z); FxLight.add(at, new THREE.Color(color).lerp(new THREE.Color(0xfff0d0), 0.55).getHex(), 5.5 * k, r + 2.5, 0.24); Storm.push(at.clone(), r * 0.72, 0.22, 0.26, 0xffdba8);
    const core = this.puff(0xfff2dc, 0.9); core.position.copy(at); this.add(core, 0.10, (e, u) => { core.scale.setScalar(0.38 + 0.45 * u); core.material.opacity = 0.78 * Math.min(1, k * 1.1) * (1 - u); });
    for (let i = 0; i < 12; i++) { const v = fwd(rand(0, TAU)); this.spark(new V3(p.x, y + 0.15, p.z), v.multiplyScalar(rand(4, 11)).setY(rand(1.5, 6)), i % 3 ? 0xffc88a : 0xfff4e0, 0.013, rand(0.2, 0.42)); }
    this.roll(p, r, 9); this.chips(p, r * 0.35, 7, 0.09);
  };
  // dust that runs along the floor from the middle outward and thins out
  E.roll = function (p, r, n) {
    const y = groundH(p.x, p.z); for (let i = 0; i < n; i++) { const a = i / n * TAU + rand(-0.25, 0.25), c = Math.cos(a), s = Math.sin(a), m = this.puff(pick(DUST), 0, 'blast', false), far = r * rand(0.75, 1.02), s0 = rand(0.14, 0.23) + r * 0.025, L = rand(0.55, 0.88), up = rand(0.08, 0.22);
      this.add(m, L, (e, u) => { const d = 0.25 + (far - 0.25) * out(Math.min(1, u * 1.5)); m.position.set(p.x + c * d, y + up + 0.26 * u, p.z + s * d); m.scale.setScalar(s0 * (1 + 1.8 * u)); m.material.opacity = 0.22 * Math.min(1, u * 12) * Math.pow(1 - u, 1.35); }); }
  };
  // broken slabs of floor pushed up and outward (replaces the old tall cones and white smoke)
  E.rocks = function (p, h) {
    if (!this._slabRockG) {
      const g = new THREE.BoxGeometry(0.9, 0.28, 0.62, 2, 1, 2), a = g.attributes.position;
      for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), j = 0.78 + 0.38 * Math.abs(Math.sin(x * 7.3 + z * 5.1 + y * 9.7)); a.setXYZ(i, x * j, y * (y > 0 ? 0.75 + 0.4 * Math.abs(Math.cos(x * 4.9 - z * 6.2)) : 1), z * j); }
      g.computeVertexNormals(); g.userData.keep = true; this._slabRockG = g;
      this._slabRockM = STONE.map(c => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.94, metalness: 0.04, flatShading: true }); m.userData.keep = true; return m; });
    }
    const y = groundH(p.x, p.z), n = 5;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rand(-0.35, 0.35), d = 0.22 + h * rand(0.18, 0.42), k = (i ? rand(0.55, 0.92) : 1.05) * Math.min(1.15, h), tilt = rand(0.35, 0.85);
      const q = new THREE.Mesh(this._slabRockG, this._slabRockM[i % 3]), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y0 = groundH(x, z);
      q.scale.set(k * rand(0.75, 1.15), k * rand(0.7, 1.35), k * rand(0.7, 1.1)); q.rotation.set(Math.sin(a) * tilt, -a + rand(-0.3, 0.3), -Math.cos(a) * tilt); q.castShadow = true;
      this.add(q, 0.92, (e, u) => { const s = u < 0.09 ? out(u / 0.09) : u > 0.56 ? 1 - Math.pow((u - 0.56) / 0.44, 1.6) : 1; q.position.set(x, y0 - 0.22 * k + 0.34 * k * s, z); }, true);
    }
    this.chips(p, 0.45 * h + 0.2, 5, 0.055 * Math.min(1.3, h)); this.roll(p, 0.9 + h * 0.5, 4);
  };
  // Reaping Pull: a claw of torn air that stands up from the floor (seen from behind it is a wide hook, not a flat line), shoots out, bites, and rakes everything back; furrows stay in the stone
  E.reap = function (f, d, len) {
    if (!f) return; const L = 0.52, OUT = 0.24, g = new THREE.Group(), S2 = 44, A = 1.25, yaw = Math.atan2(d.x, d.z), y0 = groundTop(f.pos.x, f.pos.z), parts = [];
    for (const [r0, r1, tint, k0, tilt, lag, high] of [[0.86, 1.22, 0xffe2c8, 1.9, 0.80, 0, 0.86], [1.10, 1.30, 0xffffff, 1.6, 0.72, 0, 0.88], [0.70, 1.16, 0xd8382c, 1.0, 0.92, 0.30, 0.84], [0.62, 1.08, 0xa81c1c, 0.8, 1.02, 0.62, 0.80]]) {
      const geo = new THREE.RingGeometry(r0, r1, S2, 1, -A, A * 2), n = geo.attributes.position.count, q = new Float32Array(n * 2); for (let v = 0; v < n; v++) { q[v * 2] = v > S2 ? 1 : 0; q[v * 2 + 1] = 1 - Math.abs((v % (S2 + 1)) / S2 * 2 - 1); }
      geo.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); geo.rotateX(-Math.PI / 2); geo.rotateY(-Math.PI / 2); const m = BladeFX.arcMat(), U = m.uniforms; U.uC.value.setHex(tint); U.uA.value = 3.6; U.uH.value = 1; U.uL.value = 1.25; U.uK.value = 0;
      const me = new THREE.Mesh(geo, m); me.position.y = high; me.rotation.x = tilt; me.frustumCulled = false; me.renderOrder = 3; g.add(me); parts.push([me, U, k0, lag]);
    }
    g.rotation.y = yaw; g.scale.setScalar(1.1); const pt = new V3(f.pos.x, y0 + 0.6, f.pos.z); FxLight.add(pt, 0xffc09a, 3.2, 3.6, L, (u) => Math.sin(Math.PI * Math.min(1, u * 1.05)));
    // the furrows: five thin scratches, for a moment hot where the steel bit
    const gl = Math.max(2, len), geo = new THREE.PlaneGeometry(2.1, gl, 6, 18); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, gl / 2); const P = geo.attributes.position, c = Math.cos(yaw), sn = Math.sin(yaw); for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, groundTop(f.pos.x + x * c + z * sn, f.pos.z - x * sn + z * c) - y0 + 0.05); }
    const fm = groundFx('furrow', `float u = (vS.x * 2.0 - 1.0) * 2.5, v = 1.0 - vS.y, n = n2(vW.xz * 4.0) * 0.55 + n2(vW.xz * 13.0) * 0.45, id = floor(u + 0.5), x = u - id + (n2(vec2(v * 4.0, id * 3.7)) - 0.5) * 0.13, on = step(abs(id), 2.0), from = 0.16 + 0.22 * h2(vec2(id, 4.0)), to = min(uR, 0.84 + 0.14 * h2(vec2(id, 9.0)));
      float w = 0.075 * (0.4 + 0.9 * n) * smoothstep(from, from + 0.25, v) * smoothstep(to + 0.01, to - 0.10, v), k = on * (1.0 - smoothstep(w * 0.55, w + 0.02, abs(x))) * step(0.004, w), lip = on * (1.0 - smoothstep(0.0, 0.05, abs(x - w - 0.05))) * step(0.02, w), dust = on * exp(-abs(x) * 5.0) * step(0.02, w) * n * 0.35; float al = min(0.92, k * 0.9 + lip * 0.30 + dust * 0.6) * uK;
      gl_FragColor = vec4(mix(vec3(0.30, 0.25, 0.20), vec3(0.025, 0.02, 0.018), k) * al + (vec3(1.0, 0.46, 0.18) * k * uG * uG * 0.55 + vec3(0.55, 0.47, 0.38) * lip * 0.25) * uK, al);`, { uR: { value: 0 }, uG: { value: 1 } }), F = fm.uniforms, fu = new THREE.Mesh(geo, fm); fu.position.set(f.pos.x, y0, f.pos.z); fu.rotation.y = yaw; fu.frustumCulled = false; const FL = 1.7;
    this.add(fu, FL, (e, q) => { const t = q * FL; F.uR.value = out(Math.min(1, t / (L * OUT))); F.uG.value = Math.pow(Math.max(0, 1 - t / 0.3), 1.6); F.uK.value = q > 0.55 ? (1 - q) / 0.45 : 1; }, true);
    const way = (u) => (u < OUT ? out(u / OUT) : 1 - Math.pow((u - OUT) / (1 - OUT), 1.5) * 0.82); let bit = false, tick = 0;
    this.add(g, L, (e, u, dt) => {
      const z = 0.9 + (len - 0.9) * way(u), px = f.pos.x + d.x * z, pz = f.pos.z + d.z * z, y = groundTop(px, pz), back = u >= OUT, fade = Math.min(1, u / 0.05) * (u > 0.74 ? (1 - u) / 0.26 : 1); g.position.set(px, y, pz); pt.set(px, y + 0.6, pz);
      for (const [me, U, k0, lag] of parts) { me.position.z = back ? lag * 1.25 : -lag * 1.25; U.uK.value = k0 * fade; }
      if (back && !bit) { bit = true; Storm.push(new V3(px, y + 0.6, pz), 1.3, 0.18, 0.35, 0xffd8b8); this.chips({ x: px, z: pz }, 0.8, 7, 0.07); for (let i = 0; i < 12; i++) this.spark(new V3(px + rand(-0.8, 0.8) * d.z, y + 0.1, pz - rand(-0.8, 0.8) * d.x), new V3(-d.x * rand(3, 9) + rand(-2, 2), rand(1.5, 5), -d.z * rand(3, 9) + rand(-2, 2)), i % 3 ? 0xffb070 : 0xffffff, 0.013, rand(0.18, 0.36)); }
      for (tick += dt; tick > 0.022 && u < 0.85; tick -= 0.022) { const o = rand(-0.95, 0.95), x = px + o * d.z, zz = pz - o * d.x, k = back ? -1 : 1, m = this.puff(pick(DUST), 0, 'blast', false), s0 = rand(0.12, 0.2); m.position.set(x, groundTop(x, zz) + 0.1, zz); this.add(m, rand(0.35, 0.55), (e2, q) => { m.position.x += d.x * k * dt * 1.6; m.position.z += d.z * k * dt * 1.6; m.scale.setScalar(s0 * (1 + 1.8 * q)); m.material.opacity = 0.26 * Math.min(1, q * 9) * (1 - q); }); this.spark(new V3(x, groundTop(x, zz) + 0.06, zz), new V3(d.x * k * rand(1, 4) + rand(-1, 1), rand(0.8, 2.6), d.z * k * rand(1, 4) + rand(-1, 1)), 0xffa860, 0.010, rand(0.12, 0.26)); }
    }, true);
  };
  // Maelstrom Pull (Undertow): devastating bloody vortex implosion — distinct from Reaper Whirl's orange blade tornado
  E.maelstrom = function (f, r) {
    if (!f) return; const p = f.pos.clone(), y = groundH(p.x, p.z), dur = 0.68, hitAt = 0.08 * (typeof PACE !== 'undefined' ? PACE.ability : 1) / slowOf(f.wid, 'ability');
    // Swirling abyssal crimson-and-black suction floor racing INWARD to the caster's feet
    const fm = groundFx('mael', `vec2 q = vW.xz - uC.xy; float l = length(q) / uC.z, a = atan(q.y, q.x), n = n2(vW.xz * 2.1) * 0.6 + n2(vW.xz * 5.4) * 0.4, tw = log(max(l, 0.05)) * 4.2 + uT * 21.0;
      float s1 = 0.5 + 0.5 * sin(a * 3.0 + tw + n * 0.8), s2 = 0.5 + 0.5 * sin(a * 5.0 + tw * 1.7 + n * 1.3), env = smoothstep(0.06, 0.30, l) * smoothstep(1.0, 0.70, l + (n - 0.5) * 0.25), st = (pow(s1, 46.0) + 0.7 * pow(s2, 60.0)) * env * smoothstep(0.22, 0.62, n + 0.12), sh = pow(s1, 4.0) * env;
      float wv = exp(-pow((l - uW) / 0.045, 2.0)) * smoothstep(0.1, 0.3, l) * smoothstep(1.0, 0.9, l) * (0.4 + 0.6 * n), pit = (1.0 - smoothstep(0.0, 0.42, l)) * 0.5;
      float al = min(0.85, sh * 0.42 + pit + st * 0.35 + wv * 0.3) * uK; vec3 c = vec3(0.045, 0.006, 0.008) * al + (vec3(0.85, 0.10, 0.09) * st * 0.75 + vec3(1.0, 0.72, 0.62) * st * st * 0.45 + vec3(1.0, 0.45, 0.36) * wv * 0.55) * uK; gl_FragColor = vec4(c, al);`, { uW: { value: 1 } }), U = fm.uniforms; U.uC.value.set(p.x, p.z, r + 0.2);
    const disc = landMesh(p, 0.01, r + 0.2, fm, 0.055); disc.lay(1);
    this.add(disc, dur, (e, q) => { const t = q * dur; U.uT.value = t; U.uW.value = Math.max(0, 1 - t / 0.2); U.uK.value = Math.min(1, t / 0.03) * (q > 0.52 ? (1 - q) / 0.48 : 1); disc.at(f.pos.x, f.pos.z); U.uC.value.set(f.pos.x, f.pos.z, r + 0.2); }, true);
    // Steep conical crimson-black ribbons ripping upward round the caster (totally different silhouette from Reaper Whirl's flat rings)
    const g = new THREE.Group(), ribbons = [];
    for (let i = 0; i < 6; i++) {
      const rr = r * (0.45 + 0.1 * i), geo = new THREE.RingGeometry(rr * 0.72, rr, 44, 1, 0, TAU * 0.68), n = geo.attributes.position.count, q = new Float32Array(n * 2);
      for (let v = 0; v < n; v++) { q[v * 2] = v > 44 ? 1 : 0; q[v * 2 + 1] = (v % 45) / 44; }
      geo.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); geo.rotateX(-Math.PI / 2);
      const m = BladeFX.arcMat(), u = m.uniforms; u.uC.value.setHex(i % 2 ? 0xffc8b4 : 0xc01a1c); // (torn air with blood in it, not one red cloud) u.uH.value = 1; u.uL.value = 0.85; u.uA.value = r * 4.2;
      const me = new THREE.Mesh(geo, m); me.position.y = 0.35 + i * 0.28; me.rotation.set(rand(-0.28, 0.28), i * 1.05, rand(-0.28, 0.28)); me.frustumCulled = false; me.renderOrder = 3; g.add(me); ribbons.push([me, u, i]);
    }
    const lp = new V3(); FxLight.add(() => lp.set(f.pos.x, groundH(f.pos.x, f.pos.z) + 1.0, f.pos.z), 0xff6a50, 2.6, r + 1.5, 0.40, (u) => Math.min(1, u * 10) * (1 - u * u));
    let burst = false, suck = 0;
    this.add(g, 0.44, (e, q, dt) => {
      const t = q * 0.44; g.position.copy(f.pos);
      for (const [me, u, i] of ribbons) { const sc = t < hitAt ? 1.22 - out(t / hitAt) * 0.62 : 0.60 + out(Math.min(1, (t - hitAt) / 0.14)) * 0.58; me.scale.setScalar(sc); me.rotation.y -= dt * (26 + i * 4.5); u.uK.value = (i % 2 ? 0.85 : 0.95) * Math.min(1, t / 0.025) * (q > 0.48 ? (1 - q) / 0.52 : 1); }
      // Continuous inward suction of blood drops + embers before the crump
      for (suck += dt; suck > 0.012 && t < hitAt + 0.06; suck -= 0.012) { const a = rand(0, TAU), d = r * rand(0.65, 1.05), sx = f.pos.x + Math.cos(a) * d, sz = f.pos.z + Math.sin(a) * d, sy = groundH(sx, sz) + rand(0.25, 1.15); this.particle(new V3(sx, sy, sz), new V3(-Math.cos(a) * d * 7.5, rand(0.2, 1.2), -Math.sin(a) * d * 7.5), pick([0x9e0a10, 0xd81820, 0x3b0408]), rand(0.035, 0.08), 0.18, 2, false); }
      if (!burst && t >= hitAt) {
        burst = true; const cp = f.pos.clone(); cp.y = groundH(cp.x, cp.z);
        const st = this._still; this._still = true; this.crack(cp, r * 0.8, 0xff5038, 1.8, 0.4); this._still = st; this.chips(cp, 0.7, 6, 0.07); // (the axe drags them in, it does not blow the floor up)
        FxLight.add(new V3(cp.x, cp.y + 1.1, cp.z), 0xffb090, 5, r + 1.5, 0.18);
        G.shakeAt(f, 0.46);
        // Bloody detonation spray arcing outward & falling back onto the arena stone
        for (let i = 0; i < 14; i++) { const a = rand(0, TAU), sp = rand(3, 8); this.particle(new V3(cp.x + Math.cos(a) * 0.45, cp.y + rand(0.4, 1.1), cp.z + Math.sin(a) * 0.45), new V3(Math.cos(a) * sp, rand(2.2, 6.8), Math.sin(a) * sp), pick([0x7a060a, 0xb81016, 0xe8241e, 0x3d0406]), rand(0.04, 0.095), rand(0.38, 0.72), 12, false); }
        for (let i = 0; i < 10; i++) { const a = rand(0, TAU); this.spark(new V3(cp.x, cp.y + 0.5, cp.z), new V3(Math.cos(a) * rand(6, 14), rand(1.5, 6), Math.sin(a) * rand(6, 14)), i % 2 ? 0xff3628 : 0xffd0c0, 0.016, rand(0.18, 0.40)); }
      }
    }, true);
  };
  // Armor Crusher impact: steel sparks + flash on top of armor shards
  const shards0 = E.shards;
  E.shards = function (p, yaw) { FxLight.add(p.clone(), 0xe0ecf8, 4.5, 3.6, 0.18); Storm.push(p.clone(), 1.2, 0.16, 0.24, 0xd8e4f0); for (let i = 0; i < 10; i++) this.spark(p.clone(), fwd(yaw + rand(-1.1, 1.1)).multiplyScalar(rand(3, 9)).setY(rand(1, 5)), i % 2 ? 0xffe4b0 : 0xd6e2f0, 0.013, rand(0.16, 0.34)); return shards0.call(this, p, yaw); };
  // pieces of the floor thrown up, tumbling, that fall back
  E.chips = function (p, r, n, size) {
    if (!this._stoneM) { this._stoneM = STONE.map(c => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 1.0, metalness: 0, flatShading: true }); m.userData.keep = true; return m; }); this._stoneG = new THREE.DodecahedronGeometry(0.6, 0); this._stoneG.userData.keep = true; }
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), c = Math.cos(a), s = Math.sin(a), x = p.x + c * r * rand(0.2, 1), z = p.z + s * r * rand(0.2, 1), y = groundH(x, z), q = new THREE.Mesh(this._stoneG, this._stoneM[i % 3]), sz = size * rand(0.5, 1.5), v = rand(1, 3.2), vy = rand(2.6, 5.2), wx = rand(-12, 12), wz = rand(-12, 12), T = vy / 6.2 + 0.12; q.scale.set(sz * 1.3, sz * 0.7, sz);
      this.add(q, T, (e, u) => { const t = u * T; q.position.set(x + c * v * t, y + 0.05 + vy * t - 6.2 * t * t, z + s * v * t); q.rotation.set(wx * t, a, wz * t); }); }
  };
  E.dust = function (p) { this.roll({ x: p.x, z: p.z }, 1.25, 7); this.chips(p, 0.35, 3, 0.045); };
  // the ground goes off: the floor heaves up in a ring that runs out to the real edge of the blow, dust on top of it
  E.quake = function (p, r) {
    const y = groundH(p.x, p.z), st = this._still; this._still = true; this.crack(p, r, 0xffa050, 2.0, 0.8); this._still = st; this.impact(p, r, 0xffc070, 1.25);
    const m = groundFx('heave', `vec2 q = vW.xz - uC.xy; float l = length(q) / uC.z, n = n2(vW.xz * 2.4) * 0.6 + n2(vW.xz * 6.3) * 0.4, b = uT - l + (n - 0.5) * 0.16, f = smoothstep(0.0, 0.035, b) * exp(-max(0.0, b) * 9.0), tail = smoothstep(0.0, 0.1, b) * exp(-max(0.0, b) * 2.6) * n; float al = min(0.85, f * (0.35 + 0.6 * n) + tail * 0.32) * uK * smoothstep(1.02, 0.94, l); gl_FragColor = vec4((mix(vec3(0.20, 0.17, 0.135), vec3(0.62, 0.50, 0.34), f * n)) * al, al);`), U = m.uniforms; U.uC.value.set(p.x, p.z, r); const d = landMesh(p, 0.01, r, m, 0.06); d.lay(1);
    this.add(d, 0.6, (e, u) => { U.uT.value = 1.12 * out(Math.min(1, u / 0.62)); U.uK.value = u > 0.55 ? (1 - u) / 0.45 : 1; }, true);
    this.roll(p, r, 8); this.chips(p, r * 0.75, 10, 0.12);
  };
  // Roaring Quake crater: fractured dark floor with thin molten fissures that brighten until the burst (replaces the flat solid orange disc + domino boxes)
  E.crater = function (p, r, wait) {
    const y = groundH(p.x, p.z), stay = wait + 3.6;
    const m = groundFx('craterfx', `${CRACKED}
      float h = uG * smoothstep(1.05, 0.10, l + (n - 0.5) * 0.45), g = max(exp(-e1 * 15.0), exp(-e2 * 13.0) * m2) * in1, edge = smoothstep(0.945, 0.975, l) * (1.0 - smoothstep(0.985, 1.0, l)) * uP * (0.45 + 0.75 * n);
      float al = min(0.94, k * 0.92 + (1.0 - smoothstep(0.2, 0.98, l)) * (0.18 + 0.20 * n) * in1 + abs(rim) * 0.28 + edge * 0.7) * uK;
      vec3 c = mix(vec3(0.12, 0.095, 0.075), vec3(0.02, 0.016, 0.013), clamp(k * 1.5, 0.0, 1.0)) * al + (vec3(0.60, 0.50, 0.40) * max(rim, 0.0) * 0.30 + vec3(1.0, 0.40, 0.09) * (k * 1.1 + g * 0.26) * h + vec3(1.0, 0.78, 0.42) * k * k * h * h * 0.6 + vec3(1.0, 0.55, 0.20) * edge * 0.75) * uK;
      gl_FragColor = vec4(c, al);`, { uG: { value: 0.2 }, uP: { value: 1 } }), U = m.uniforms; U.uC.value.set(p.x, p.z, r);
    const d = landMesh(p, 0.01, r, m, 0.045); d.lay(1);
    this.add(d, stay, (e, q) => { const t = q * stay, pop = Math.min(1, t / 0.08), late = t < wait ? 1 : Math.max(0, 1 - (t - wait) / 1.5); U.uT.value = 1.06 * out(Math.min(1, t / 0.16)); U.uG.value = t < wait ? 0.28 + 1.05 * Math.pow(t / wait, 2) : Math.max(0, 1.33 * Math.pow(1 - (t - wait) / 1.5, 1.7)); U.uP.value = t < wait ? 0.65 + 0.35 * Math.sin(t * 28) : late; U.uK.value = pop * (q > 0.72 ? (1 - q) / 0.28 : 1); }, true);
    if (!this._slabRockG) this.rocks({ x: 9999, z: 9999, y: 0 }, 0.01);
    const g = new THREE.Group(), N = 14;
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU + rand(-0.14, 0.14), d1 = r * rand(0.92, 1.02), x = p.x + Math.sin(a) * d1, z = p.z + Math.cos(a) * d1, k = rand(0.45, 0.72);
      const q = new THREE.Mesh(this._slabRockG, this._slabRockM[i % 3]); q.scale.set(k * rand(0.8, 1.25), k * rand(0.65, 1.15), k * rand(0.7, 1.05)); q.rotation.set(-rand(0.28, 0.62), a + rand(-0.2, 0.2), rand(-0.18, 0.18), 'YXZ'); q.position.set(x, groundH(x, z) + 0.02, z); q.castShadow = true; g.add(q);
    }
    this.add(g, stay, (e, u) => { const t = u * stay, pop = out(Math.min(1, t / 0.1)); g.position.y = -0.26 * (1 - pop) + (t > wait ? 0.09 * Math.exp(-(t - wait) * 7) : 0) - (t > stay - 0.6 ? (t - stay + 0.6) * 0.5 : 0); }, true);
    FxLight.add({ x: p.x, y: y + 0.55, z: p.z }, 0xff8a2c, 3.6, r + 2.5, wait, (u) => 0.35 + 0.9 * u * u);
    this.roll(p, r * 0.75, 7); this.chips(p, r * 0.45, 6, 0.055);
  };
  // Roaring Quake burst: sparks, heated heave ring, dark stone slabs — no solid cylinder tubes
  E.erupt = function (p, r) {
    this.quake(p, r); const y = groundH(p.x, p.z);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU + rand(-0.18, 0.18), d = r * (i % 2 ? 0.78 : 0.46) * rand(0.92, 1.08), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, y0 = groundH(x, z);
      for (let j = 0; j < 2; j++) this.spark(new V3(x, y0 + 0.12, z), new V3(Math.sin(a) * rand(1, 3.5), rand(5, 11), Math.cos(a) * rand(1, 3.5)), j ? 0xffb858 : 0xfff2d2, 0.015, rand(0.22, 0.45));
    }
    this.rocks(ahead ? { x: p.x, y, z: p.z } : p, 0.75);
  };
  // ground that hurts or helps for a while (poison, embers, a rune): murk that drifts slowly over the floor with a thin torn edge exactly at its reach, a little mist over it (it was a flat disc of color)
  E.zone = function (p, r, dur, color, op) {
    if (FIERY(color)) return zoneFire.call(this, p, r, dur, color, op); // (burning ground: light.js)
    const m = groundFx('zonefx', `vec2 q = vW.xz - uC.xy, w = vW.xz; float l = length(q) / uC.z, wp = n2(w * 0.9 + uT * 0.16), a1 = n2(w * 1.5 + wp * 1.5 + vec2(uT * 0.13, -uT * 0.10)), a2 = n2(w * 4.6 - wp * 2.2 + uT * 0.22), cl = smoothstep(0.34, 0.78, a1 * 0.64 + a2 * 0.36), v = pow(1.0 - abs(2.0 * a1 - 1.0), 7.0) * (0.4 + 0.8 * a2), in1 = 1.0 - smoothstep(0.975, 1.0, l), edge = smoothstep(0.945, 0.975, l) * in1 * (0.45 + 0.75 * a2), fall = exp(-(1.0 - l) * 7.0) * 0.45 * in1;
      float al = min(0.88, ((cl * 0.62 + 0.14) * uO + fall * 0.35) * in1 + edge * 0.65) * uK; gl_FragColor = vec4(uH * uH * (0.10 + 0.42 * cl) * al + uH * (v * 0.30 * uO * in1 + fall * 0.22 * (0.4 + a2) + edge * 0.80) * uK, al);`, { uH: { value: new THREE.Color(color) }, uO: { value: clamp((op ?? 0.22) * 3.6, 0.45, 1) } }), U = m.uniforms; U.uC.value.set(p.x, p.z, r); const d = landMesh(p, 0.01, r, m, 0.06); d.lay(1);
    this.add(d, dur, (e, u) => { const t = u * dur; U.uT.value = t + 3; U.uK.value = Math.min(1, t / 0.18) * (u > 0.85 ? (1 - u) / 0.15 : 1); }, true);
    const tint = new THREE.Color(color).multiplyScalar(0.55).getHex(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + rand(-0.3, 0.3), k = r * rand(0.25, 0.75), x = p.x + Math.cos(a) * k, z = p.z + Math.sin(a) * k, y = groundTop(x, z), q = this.puff(tint, 0, 'blast', false), ph = rand(0, 6), s0 = rand(0.55, 0.9); this.add(q, dur, (e, u) => { const t = u * dur; q.position.set(x + 0.3 * Math.sin(t * 0.7 + ph), y + s0 * 0.85 + 0.10 * Math.sin(t * 0.9 + ph * 2), z + 0.3 * Math.cos(t * 0.6 + ph)); q.scale.setScalar(s0 * (1 + 0.15 * Math.sin(t + ph))); q.material.opacity = 0.13 * Math.min(1, t / 0.5) * (u > 0.8 ? (1 - u) / 0.2 : 1); }); }
  };
  // Non-cracking shockwave for roar/buff skills (so screaming in Berserk Rage doesn't shatter temple stone)
  E.roarWave = function (pos, r, color) {
    const gy = groundH(pos.x, pos.z), m = groundFx('roarfx', `vec2 q = vW.xz - uC.xy; float l = length(q) / uC.z, b = abs(l - uT), n = n2(vW.xz * 3.0 + uT * 2.0); float w = exp(-b * b * 620.0) * (0.25 + 1.0 * n * n), in_ = smoothstep(uT, uT - 0.45, l) * smoothstep(0.35, 0.75, n) * 0.30 * (1.0 - l); float al = min(0.85, w * 0.75 + in_) * uK; gl_FragColor = vec4(uH * (w * 1.45 + in_), al);`, { uH: { value: new THREE.Color(color) } }), U = m.uniforms; U.uC.value.set(pos.x, pos.z, r);
    const d = landMesh(pos, 0.01, r, m, 0.055); d.lay(1);
    this.add(d, 0.48, (e, q) => { U.uT.value = out(q); U.uK.value = 1 - Math.pow(q, 1.5); }, true);
    FxLight.add({ x: pos.x, y: gy + 0.9, z: pos.z }, color, 5.5, r + 2.5, 0.45);
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + rand(-0.2, 0.2); this.spark(new V3(pos.x + Math.cos(a) * 0.4, gy + 0.4, pos.z + Math.sin(a) * 0.4), new V3(Math.cos(a) * rand(2.5, 6), rand(2, 5.5), Math.sin(a) * rand(2.5, 6)), i % 2 ? color : 0xffe0b0, 0.012, rand(0.2, 0.45)); }
  };
}
// the floor under a full spin: streaks of air the blade drags round over the ground (it was a thick ring of color); pull: they run inward
const spinAir = (color, r, pull) => { const m = groundFx('spinair', `vec2 q = vW.xz - uC.xy; float l = length(q) / uC.z, a = atan(q.x, q.y), n = n2(vW.xz * 1.9 + uT) * 0.6 + n2(vW.xz * 5.2) * 0.4, d = fract((uW - a) / 6.2831853), lead = exp(-d * 2.6), fw = clamp(fwidth(l) * 16.0, 0.0, 1.0); float s1 = 0.5 + 0.5 * sin(a * 2.0 + l * 34.0 + uP * uT * 26.0 + n * 0.6), s2 = 0.5 + 0.5 * sin(a * 3.0 + l * 71.0 + uP * uT * 38.0 + n * 0.9); float st = mix(pow(s1, 9.0) + 0.55 * pow(s2, 10.0), 0.25, fw), env = smoothstep(0.10, 0.45, l) * smoothstep(1.0, 0.86, l + (n - 0.5) * 0.16); float v = st * env * mix(lead, 0.35 + 0.65 * lead, uP) * smoothstep(0.25, 0.7, n + 0.2), dust = env * n * 0.10 * lead; gl_FragColor = vec4((uH * v * 0.85 + vec3(0.30, 0.26, 0.21) * dust) * uK, min(0.6, v * 0.30 + dust) * uK);`, { uH: { value: new THREE.Color(color).lerp(new THREE.Color(0xfff0dc), 0.45) }, uW: { value: 0 }, uP: { value: pull ? 1 : 0 } }); m.uniforms.uC.value.z = r; return m; };
