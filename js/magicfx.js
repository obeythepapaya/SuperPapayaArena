'use strict';
// ================= ice and void (user, 2026-12-28: "bump up the graphics heavily ... ice and void gauntlet") =================
// Ice that is clear, hard and lit from inside; a storm you can see turning; and a void orb that swallows the light: black in the middle, a bright edge, everything around it drawn in.
const MagicFX = (() => {
  const N3 = `float h3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float n3(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
  // the ice itself: a standard surface (sun, fires and shadows act on it) with a cold light inside, cracks running through it and bright edges
  function ice() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.0, flatShading: true, transparent: true, opacity: 0.93, side: THREE.DoubleSide, envMapIntensity: 2.2 });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vIp;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\n vIp = position;\n#ifdef USE_INSTANCING\n vIp += instanceMatrix[3].xyz * 0.37;\n#else\n vIp += modelMatrix[3].xyz * 0.37;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vIp;\n' + N3 + '\nvoid main() {').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 q = vIp * vec3(9.0, 5.0, 9.0); float a = n3(q), c = (1.0 - smoothstep(0.0, 0.045, abs(n3(q * 0.8 + 7.3) - 0.5))) + 0.7 * (1.0 - smoothstep(0.0, 0.03, abs(n3(q * 1.9 + 2.1) - 0.5))); float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.4);
          totalEmissiveRadiance += vec3(0.02, 0.16, 0.42) * (0.35 + 0.9 * a) + vec3(0.42, 0.78, 1.0) * c * 0.5 + vec3(0.55, 0.88, 1.0) * fr * 0.95; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.92, 1.0), c * 0.4); diffuseColor.a = clamp(diffuseColor.a * (0.72 + 0.28 * fr + 0.25 * c), 0.0, 1.0); }`);
    }; m.customProgramCacheKey = () => 'ice1'; return m;
  }
  // the orb: k = 0 void, 1 healing
  let orbM = null; function orb(heal, tint) {
    if (!orbM) { orbM = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uD: { value: new THREE.Color() } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec3 vP, vN, vV; void main() { vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: N3 + `varying vec3 vP, vN, vV; uniform float uT; uniform vec3 uA, uB, uD; void main() { vec3 n = normalize(vN), v = normalize(vV); float f = clamp(dot(n, v), 0.0, 1.0), r = sqrt(1.0 - f * f); // (r: 0 in the middle, 1 at the edge)
        vec2 p = n.xy + vec2(1e-4, 0.0); float a = atan(p.y, p.x), w = a + 3.2 * log(r + 0.08) - uT * 2.6; vec3 q = vec3(cos(w) * 1.7, sin(w) * 1.7, r * 3.0 - uT * 0.7); float s = n3(q * 1.3) * 0.6 + n3(q * 3.1 + 4.0) * 0.4; // everything runs round and inward
        float arm = smoothstep(0.42, 0.78, s) * smoothstep(0.22, 0.62, r), edge = pow(r, 7.0), hor = smoothstep(0.30, 0.42, r) * (1.0 - smoothstep(0.42, 0.58, r));
        vec3 c = uD * (0.3 + 0.7 * r) + uA * arm * 1.5 + uB * hor * (0.5 + s) * 0.9 + mix(uA, uB, 0.55) * edge * 2.2; float al = 0.97 * (1.0 - smoothstep(0.9, 1.0, r)) + edge * 0.5; gl_FragColor = vec4(c * al, al); }` }); orbM.userData.keep = true; }
    const m = orbM.clone(), U = m.uniforms; m.userData = {}; U.uA.value.setHex(heal ? 0x20d070 : tint || 0x7a28ff); U.uB.value.setHex(heal ? 0xd8ffd0 : 0xf0b8ff); U.uD.value.setHex(heal ? 0x02180c : 0x040008); return m;
  }
  let ballG = null, shardG = null; const ball = () => ballG || (ballG = new THREE.SphereGeometry(1, 32, 22), ballG.userData.keep = true, ballG);
  // a splinter of ice, long and sharp at both ends (along z)
  function shard() { if (shardG) return shardG; const v = [], c = [], R = [[-0.75, 0], [-0.2, 0.15], [0.25, 0.12], [1, 0]], P = (j, i) => { const a = (i + (j % 2) * 0.5) / 5 * TAU, r = R[j][1] * (1 + 0.2 * Math.sin(i * 2.3)); return [Math.cos(a) * r, Math.sin(a) * r, R[j][0]]; }, put = (...l) => { for (const q of l) { v.push(...q); const k = clamp((q[2] + 0.75) / 1.75, 0, 1); c.push(0.05 + 0.6 * k, 0.3 + 0.6 * k, 0.65 + 0.35 * k); } }; for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) { const p = P(j, i), q = P(j, i + 1), r = P(j + 1, i), s = P(j + 1, i + 1); if (j) put(p, q, r); if (j < 2) put(q, s, r); } shardG = new THREE.BufferGeometry(); shardG.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); shardG.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); shardG.computeVertexNormals(); shardG.userData.keep = true; return shardG; }
  return { ice, orb, ball, shard };
})();
Object.assign(Effects.prototype, {
  voidOrb(heal) {
    const g = new THREE.Group(), t0 = performance.now(), R = 0.825, m = MagicFX.orb(heal), q = new THREE.Mesh(MagicFX.ball(), m); q.scale.setScalar(R); g.add(q);
    const halo = this.puff(heal ? 0x40ff90 : 0x7a30ff, 0.5); halo.scale.setScalar(1.75); halo.renderOrder = -1; g.add(halo); const swirl = [0, 1].map(i => { const w = this.mat(heal ? 0x60ffa0 : i ? 0xe090ff : 0x8038ff, 0.55); w.map = this.soft('swirl'); const d = new THREE.Mesh(new THREE.RingGeometry(R * 0.98, R * (1.42 + i * 0.22), 48, 2), w); d.rotation.x = -1.15 + i * 0.5; d.rotation.y = i * 0.5; g.add(d); return d; }); // (what it pulls in turns round it in two flat rings)
    const under = new THREE.Mesh(new THREE.CircleGeometry(1.06, 28), this.mat(heal ? 0x03301a : 0x0a0118, 0.6, false)); under.rotation.x = -Math.PI / 2; under.position.y = -0.8; g.add(under);
    q.onBeforeRender = () => { const u = (performance.now() - t0) / 1000; m.uniforms.uT.value = u; swirl[0].rotation.z = -u * 3.1; swirl[1].rotation.z = u * 2.3; g.scale.setScalar(ORB.size * Math.min(1, 0.2 + u * 2.6)); }; g.scale.setScalar(ORB.size * 0.2); return g;
  },
  // cold smoke that stays low and rolls outward
  frostMist(p, r, n = 6) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), d = rand(0.1, 0.5) * r, m = this.puff(pick([0xcfeaff, 0xa8d8f4, 0xe8f6ff]), 0.0, 'blast', false), v = new V3(Math.cos(a) * r * 0.7, 0.12, Math.sin(a) * r * 0.7), s0 = rand(0.22, 0.4); m.position.set(p.x + Math.cos(a) * d, p.y + 0.3, p.z + Math.sin(a) * d); this.add(m, rand(0.7, 1.2), (e, u, dt) => { m.position.addScaledVector(v, dt); v.multiplyScalar(Math.exp(-1.8 * dt)); const z = s0 * (1 + 2.2 * Math.sqrt(u)); m.scale.set(z * 1.5, z * 0.7, 1); m.position.y = Math.max(m.position.y, groundH(m.position.x, m.position.z) + z * 0.55); m.material.opacity = 0.3 * Math.min(1, u * 6) * (1 - u); }); } }
});
{ // the shots of both gauntlets: a splinter of ice with a cold trail, a small dark star
  const old = Effects.prototype.projMesh; Effects.prototype.projMesh = function (o) {
    const s = o.scale || 1; if (o.model === 'voidbolt') { const g = new THREE.Group(), m = MagicFX.orb(false, o.color === 0xa060ff ? 0 : o.color), q = new THREE.Mesh(MagicFX.ball(), m), halo = this.puff(o.color, 0.8), t0 = performance.now() - Math.random() * 4000; q.scale.setScalar(0.21 * s); halo.scale.setScalar(0.62 * s); halo.renderOrder = -1; q.onBeforeRender = () => { m.uniforms.uT.value = (performance.now() - t0) / 400; }; g.add(halo, q); return g; }
    if (o.model === 'icebolt') { const g = new THREE.Group(), halo = this.puff(o.color, 0.7), core = this.puff(0xffffff, 0.5); halo.scale.setScalar(0.5 * s); core.scale.setScalar(0.16 * s); g.add(halo, core); for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(MagicFX.shard(), MagicFX.ice()), a = i / 3 * TAU; c.scale.setScalar((i ? 0.26 : 0.46) * s); c.rotation.set(Math.random() * 6, a * 2.1, a); g.add(c); } let r0 = performance.now(); halo.userData.spin = 1; const br = halo.onBeforeRender; halo.onBeforeRender = (...z) => { br(...z); const u = (performance.now() - r0) / 1000; for (let i = 2; i < 5; i++) { g.children[i].rotation.z = u * (9 + i * 2); g.children[i].rotation.x = u * (5 + i); } }; return g; }
    return old.call(this, o);
  };
}
{ // charging a shot: it grows in the open palm, a splinter of ice or a small dark star (before, only the clothes changed color)
  const old = Fighter.prototype.showGrit; Fighter.prototype.showGrit = function (dt) {
    old.call(this, dt); const w = this.wid, on = this.alive && this.charging && (w === 'ice' || (w === 'void' && !this.has('voidblade'))), P = this._pc; if (!on && !(P && P.k > 0)) return; if (!P && !(this.armR && this.armR.userData.anchor)) return;
    let p = P; if (!p || p.w !== w) { if (p) p.g.parent.remove(p.g); const g = new THREE.Group(), m = w === 'ice' ? MagicFX.ice() : MagicFX.orb(false), q = new THREE.Mesh(w === 'ice' ? MagicFX.shard() : MagicFX.ball(), m), h = G.fx.puff(w === 'ice' ? 0x8fdcff : 0x8a3cff, 0.5); h.renderOrder = -1; g.add(h, q); g.position.set(0, -0.17, 0); this.armR.userData.anchor.add(g); p = this._pc = { w, g, m, q, h, k: 0 }; }
    const c = clamp((G.time - (this.chargeStart || G.time) - 0.12) / 0.7, 0, 1), to = on ? 0.25 + 0.75 * c : 0; p.k += (to - p.k) * (1 - Math.exp(-dt * (on ? 14 : 30))); if (!on && p.k < 0.03) p.k = 0; p.g.visible = p.k > 0; const s = p.k * (w === 'ice' ? 0.30 : 0.13); p.q.scale.setScalar(s); p.h.scale.setScalar(p.k * 0.30); p.q.rotation.set(G.time * 2.1, G.time * (3 + 9 * c), 0); if (p.m.uniforms) p.m.uniforms.uT.value = G.time * (1.5 + 2.5 * c);
    if (on && c > 0.05 && Math.random() < dt * 26) { const at = p.g.getWorldPosition(new V3()), a = rand(0, TAU), b = rand(-1, 1), d = new V3(Math.cos(a), b, Math.sin(a)).multiplyScalar(rand(0.22, 0.4)); Net.mute++; G.fx.particle(at.clone().add(d), d.clone().multiplyScalar(-3.2), w === 'ice' ? pick([0xbfeaff, 0x7fd0ff]) : pick([0xb070ff, 0xe0a0ff]), 0.03, 0.3, 0); Net.mute--; }
  };
}
