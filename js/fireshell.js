'use strict';
// The fire staff's Burning Dash (user, 2026-12-27: "you are the rocket, with flames around you, like coming down from space"): a shell of fire like on something that falls through the air from space.
// A white-hot nose right in front of you, flames that peel back along your sides, and a tail that streams out behind and breaks up. Looks only: every screen makes it for itself from the move it sees (watch is called in Fighter.animate).
const FireShell = (() => {
  let geo = null, mat = null;
  // a drop lying along z: [z, radius]; three of them inside each other. fsX = [how far back 0..1, which layer]
  const DROP = [[1.28, 0], [1.25, 0.16], [1.17, 0.32], [1.02, 0.5], [0.8, 0.66], [0.5, 0.78], [0.12, 0.84], [-0.35, 0.82], [-0.9, 0.74], [-1.5, 0.62], [-2.15, 0.48], [-2.8, 0.33], [-3.4, 0.18], [-3.9, 0.03]];
  function build() {
    const p = [], x = [], ix = [], N = 28; [[1, 1, 0], [0.8, 0.86, 1], [1.22, 1.12, 2]].forEach(([r, l, n]) => { const b = p.length / 3; DROP.forEach(([z, R], i) => { for (let k = 0; k <= N; k++) { const a = k / N * TAU; p.push(Math.cos(a) * R * r, Math.sin(a) * R * r, (z > 0 ? z * (1 + (l - 1) * 0.4) : z * l)); x.push(i / (DROP.length - 1), n); } });
      for (let i = 0; i < DROP.length - 1; i++) for (let k = 0; k < N; k++) { const q = b + i * (N + 1) + k; ix.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); } });
    geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('fsX', new THREE.Float32BufferAttribute(x, 2)); geo.setIndex(ix); geo.computeVertexNormals(); geo.boundingSphere = new THREE.Sphere(new V3(0, 0, -1.3), 4); geo.userData.keep = true;
    mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uK: { value: 0 }, uOut: { value: 0 }, uOwn: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, // (its red smoke takes light away, the fire adds: it stands out on pale stone too)
      vertexShader: `attribute vec2 fsX; varying vec3 vP, vN, vV; varying float vB, vL; uniform float uT, uK, uOut;
        void main() {
          vec3 p = position; vB = fsX.x; vL = fsX.y; float b = vB * vB, a = atan(p.y, p.x); vP = vec3(cos(a), sin(a), p.z);
          float w = sin(a * 5.0 + uT * 9.0 + p.z * 3.0 + vL * 2.1) * 0.5 + sin(a * 3.0 - uT * 14.0 + p.z * 5.0) * 0.5; p.xy *= 1.0 + w * (0.04 + 0.34 * b);
          p.xy += vec2(sin(uT * 17.0 + p.z * 2.4), cos(uT * 13.0 + p.z * 2.0)) * 0.11 * b; // the tail lashes
          p.z = p.z > 0.0 ? p.z : p.z * mix(0.12, 1.0, uK) * (1.0 + 0.1 * sin(uT * 23.0)); p.xy *= mix(1.35, 1.0, uK); p.z += uOut * 1.6; p.xy *= 1.0 + uOut * 0.5;
          vec4 v = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec3 vP, vN, vV; varying float vB, vL; uniform float uT, uK, uOut, uOwn;
        float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n3(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main() {
          vec3 q = vec3(vP.xy * 2.4, vP.z * 0.85) + vec3(0.0, vL * 7.3, uT * 8.5); // long streaks that race backward
          float n = n3(q) * 0.6 + n3(q * vec3(2.6, 2.6, 1.9)) * 0.4, rim = 1.0 - abs(dot(normalize(vN), normalize(vV))), nose = 1.0 - smoothstep(0.0, 0.34, vB);
          float f = clamp(0.2 + nose * 0.6 + rim * 0.4 + (n - 0.45) * 2.0 - vB * 0.12, 0.0, 1.0);
          float cut = smoothstep(vB * 0.56 + uOut * 0.9 - 0.2, vB * 0.56 + uOut * 0.9 + 0.06, n + 0.2 * rim + nose * 0.5); // the further back, the more it is torn into tongues
          vec3 c = mix(vec3(0.40, 0.03, 0.0), vec3(1.0, 0.25, 0.02), smoothstep(0.05, 0.4, f)); c = mix(c, vec3(1.0, 0.66, 0.16), smoothstep(0.4, 0.75, f)); c = mix(c, vec3(1.0, 0.96, 0.8), smoothstep(0.75, 1.0, f));
          float see = mix(1.0, mix(0.85, 0.42, smoothstep(0.25, 0.7, vB)), uOwn); // (you look through your own tail: it must not hide where you fly)
          float a = (0.22 + 0.78 * smoothstep(0.05, 0.6, f)) * cut * (vL > 1.5 ? 0.6 : 0.95) * smoothstep(0.0, 0.35, uK) * (1.0 - uOut * uOut) * see; gl_FragColor = vec4(c * a * 1.55, a * 0.82); }`
    }); mat.userData.keep = true;
  }
  function make(f) { // (without a fighter: only for the warm-up)
    if (!geo) build(); const m = new THREE.Mesh(geo, mat.clone()), U = m.material.uniforms, act = f && f.act, at = new V3(), v = new V3(); m.material.userData = {}; m.frustumCulled = false; m.renderOrder = 3; let t = 0, out = 0, dir = f ? f.yaw : 0, go = 0; if (f) at.copy(f.group.position); U.uOwn.value = f && f === G.player ? 1 : 0; if (!f) U.uK.value = 1;
    G.fx.add(m, 3, (e, p, dt) => {
      if (!f) return; t += dt; U.uT.value = t; const on = f.alive && f.act === act && act.t < act.dur - 0.05, run = on && act.dash && act.t >= (act.dash.from ?? 0.18); go = lerp(go, run ? 1 : 0, 1 - Math.exp(-dt * (run ? 14 : 5)));
      if (on) { at.copy(f.group.position); dir += wrapAngle(f.yaw - dir) * (1 - Math.exp(-dt * 18)); U.uK.value = clamp(t / 0.22, 0, 1) * (0.25 + 0.75 * go); } else { out += dt / 0.3; at.x += Math.sin(dir) * dt * 9 * (1 - out); at.z += Math.cos(dir) * dt * 9 * (1 - out); U.uOut.value = Math.min(1, out); if (out >= 1) e.life = 0; }
      m.position.set(at.x, at.y + lerp(1.0, 1.12, go), at.z); m.rotation.y = dir;
      if (go > 0.4 && Math.random() < dt * 110) { const a = rand(0, TAU), r = rand(0.3, 0.85); v.set(at.x + Math.cos(dir) * Math.cos(a) * r - Math.sin(dir) * rand(0, 2.4), at.y + 1.1 + Math.sin(a) * r, at.z - Math.sin(dir) * Math.cos(a) * r - Math.cos(dir) * rand(0, 2.4)); G.fx.particle(v.clone(), new V3(-Math.sin(dir) * rand(1, 4) + rand(-1, 1), rand(-0.3, 1.6), -Math.cos(dir) * rand(1, 4) + rand(-1, 1)), pick([0xff7a1a, 0xffb040, 0xffe6a8]), rand(0.04, 0.1), rand(0.25, 0.55), 1); }
    }); return m;
  }
  return { make, watch(f) { const a = f.act; if (!a || a.anim !== 'dash' || a.kind !== 'ability' || f.wid !== 'fire' || f._fsN === a.n) return; f._fsN = a.n; if (a.t < a.dur - 0.2) make(f); } };
})();
