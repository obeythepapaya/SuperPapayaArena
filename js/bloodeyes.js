'use strict';
// Berserk Rage: both eyes burn red, and each drags a thin line of red light behind it for as long as the rage lasts (user, 2027-01-01: "eyes turn / have red glow with line following them like bloodlust")
const BloodEyes = (() => {
  const N = 16, LONG = 0.42, v = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Quaternion();
  const VS = 'attribute vec2 aE; varying vec2 vE; void main() { vE = aE; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';
  const FS = 'varying vec2 vE; uniform float uK, uT; void main() { float u = vE.x, w = abs(vE.y); float a; vec3 col; if (u < -0.5) { float r = length(vec2(u + 2.0, vE.y)); if (r > 1.0) discard; float h = exp(-r * r * 26.0), g = pow(1.0 - r, 2.2); col = vec3(1.0, 0.03, 0.01) * g * 0.9 + vec3(1.0, 0.45, 0.30) * h * 1.6; a = 1.0; } else { float e = pow(1.0 - w, 1.5), fl = 0.75 + 0.25 * sin(u * 23.0 - uT * 31.0); col = mix(vec3(1.0, 0.16, 0.07), vec3(0.55, 0.0, 0.01), u) * e * pow(1.0 - u, 1.25) * fl * 1.25; a = 1.0; } gl_FragColor = vec4(col * uK, a * uK); }';
  function make(f) {
    const pos = new Float32Array(2 * (4 + N * 2) * 3), e = [], ix = []; let b = 0;
    for (let k = 0; k < 2; k++) { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) e.push(-2 + x, y); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); b += 4; for (let i = 0; i < N; i++) { const u = i / (N - 1); e.push(u, -1, u, 1); if (i < N - 1) { const o = b + i * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } b += N * 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(e, 2)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS.replace('u < -0.5', 'u < -0.0001'), uniforms: { uK: { value: 0 }, uT: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.frustumCulled = false; m.renderOrder = 7; m.visible = false; return { m, h: [[], []] };
  }
  const E = Human.D.eyes, hy = Human.P.headY;
  return {
    step(f, dt) {
      if (!f.wids || !f.head || !f.wids.includes('hatchet')) return; const o = f._be || (f._be = make(f)), M = o.m, k = f.alive && !f.has('vanish') ? (f._rage || 0) : 0, home = f.group.parent; if (!home) { if (M.parent) M.parent.remove(M); return; } if (M.parent !== home) home.add(M);
      M.visible = k > 0.02; if (!M.visible) { o.h[0].length = o.h[1].length = 0; return; } M.material.uniforms.uK.value = k; M.material.uniforms.uT.value = G.time % 100;
      const P = M.geometry.attributes.position, hel = f.look && f.look.skin !== 'std' ? 0.030 : 0.012; let b = 0; f.head.updateWorldMatrix(true, false); f.head.getWorldQuaternion(q);
      for (let j = 0; j < 2; j++) {
        const sd = j ? 1 : -1, H = o.h[j], ey = E[0]; v.set(sd * Math.abs(ey[0]), ey[1] - hy, ey[2] + hel); f.head.localToWorld(v); for (const p of H) { p.a += dt; p.y += dt * 0.16; } H.unshift({ x: v.x, y: v.y, z: v.z, a: 0 }); while (H.length > 2 && H[H.length - 1].a > LONG) H.pop();
        // the eye itself: a small star that faces the camera
        c.copy(camera.position).sub(v).normalize(); s.set(0, 1, 0).cross(c).normalize(); d.crossVectors(c, s); const R = 0.075 * (0.9 + 0.1 * Math.sin(G.time * 37 + j)), x0 = v.x + c.x * 0.02, y0 = v.y + c.y * 0.02, z0 = v.z + c.z * 0.02; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.setXYZ(b++, x0 + (s.x * x + d.x * y) * R, y0 + (s.y * x + d.y * y) * R, z0 + (s.z * x + d.z * y) * R);
        // the line behind it
        let n = 0; const back = d.set(0, 0, -1).applyQuaternion(q), at = (t, out) => { while (n < H.length - 2 && H[n + 1].a < t) n++; const A = H[n], B = H[Math.min(n + 1, H.length - 1)], w = B.a > A.a ? clamp((t - A.a) / (B.a - A.a), 0, 1) : 0; return out.set(A.x + (B.x - A.x) * w, A.y + (B.y - A.y) * w, A.z + (B.z - A.z) * w).addScaledVector(back, t * 0.42); }, A = new THREE.Vector3(), B = new THREE.Vector3(), W = new THREE.Vector3(), last = H[H.length - 1].a;
        for (let i = 0; i < N; i++) { const t = Math.min(last, LONG) * i / (N - 1); at(t, A); if (i < N - 1) { const keep = n; at(Math.min(last, LONG) * (i + 1) / (N - 1), B); n = keep; W.copy(B).sub(A); } c.copy(camera.position).sub(A); W.normalize(); s.crossVectors(W, c); if (s.lengthSq() < 1e-8) s.set(0, 1, 0); s.normalize().multiplyScalar(0.013 * (1 - 0.6 * i / (N - 1))); P.setXYZ(b++, A.x - s.x, A.y - s.y, A.z - s.z); P.setXYZ(b++, A.x + s.x, A.y + s.y, A.z + s.z); }
      }
      P.needsUpdate = true;
    },
    drop(f) { if (f._be) { if (f._be.m.parent) f._be.m.parent.remove(f._be.m); f._be.m.geometry.dispose(); f._be.m.material.dispose(); f._be = null; } }
  };
})();
