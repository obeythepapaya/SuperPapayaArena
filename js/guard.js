'use strict';
// How a block looks (user, 2026-12-24: "way too basic, looked almost like no block"). Every weapon is brought up crosswise between you and the enemy, so it is seen from the front, the side
// and from behind: the greatsword flat before the brow with a hand on the blade, axe, hammer and spear barred across with both hands wide apart, mages behind a ward of their element.
// Looks only: what a block stops and costs is in poise.js. Our own poses.
const Guard = (() => {
  // hold = the weapon: x (left +), y, z, turned to the left, tipped up, 0, twist of the chest, bend forward. grip = the hands along it [right, left]. left = the free hand. hands = bare hands [right, left].
  // pace = how quickly it gets there (a heavy head is not whipped across)
  // feet, low, wide, turn, lean, chest: the stance (gait.js)
  const G0 = { feet: [0.33, -0.41], low: 0.19, wide: 0.17, turn: -0.3, lean: 0.14, chest: 0.09, nod: 0 }; // (clearly on your feet: a guard is not a crouch)
  const LOOK = {
    sns: { feet: [0.3, -0.33], hold: [-0.44, 1.14, -0.04, 0.2, 0.5, 0, -0.18, 0.06], left: [0.1, 1.48, 0.52, 0.12, 0.06], low: 0.15, turn: -0.44 }, // (the shield is what you see; the sword waits at the hip)
    gsword: { pace: 36, hold: [-0.34, 1.76, 0.42, 1.5, -0.14, 0, 0.1, 0.02], grip: [0.02, 0.68] }, // (user, 2026-12-31: "when she blocks, her left hand does grab the blade to block": out of the low guard the left hand, already the front one, slides on to the blade)
    gaxe: { pace: 29, hold: [0.02, 1.76, 0.48, -1.5, 0.1, 0, 0.08, 0.04], grip: [0.36, -0.36] },
    hammer: { pace: 27, hold: [0.02, 1.62, 0.5, -1.46, 0.3, 0, 0.08, 0.05], grip: [0.34, -0.32] },
    spear: { pace: 36, hold: [-0.02, 1.62, 0.5, 1.44, 0.24, 0, 0.06, 0.04], grip: [-0.34, 0.36] },
    hatchet: { hold: [-0.2, 1.7, 0.42, 1.42, 0.22, 0, 0.04, 0.04], left: [0.3, 1.72, 0.36], low: 0.14 },
    flail: { hold: [-0.44, 1.2, 0.14, 0.3, 0.3, 0, -0.12, 0.05], left: [0.3, 1.56, 0.44, 0.3, 0.04], low: 0.13, turn: -0.3 },
    rapier: { hold: [-0.2, 1.4, 0.45, 0.9, 0.7, 0, 0, 0.04], left: [0.24, 1.36, 0.1] },
    fire: { staff: [0, 1.4, 0.48, 1.38, 0.42], grip: [-0.34, 0.34], fx: 1 }, life: { staff: [0, 1.4, 0.48, 1.38, 0.42], grip: [-0.34, 0.34], fx: 1 },
    life: { staff: [0, 1.4, 0.48, 1.38, 0.42], grip: [-0.34, 0.34], fx: 1 },
    ice: { hands: [[-0.06, 1.5, 0.5], [0.12, 1.24, 0.4]], fx: 2 },
    void: { hands: [[-0.16, 1.5, 0.46], [0.14, 1.3, 0.36]], fx: 3 }
  };
  for (const w in LOOK) LOOK[w] = { ...G0, ...LOOK[w] };
  const of = (f) => LOOK[f.wid] || G0;
  function pose(f, P) { // P: {setP, left, H, U, head}
    const L = of(f), h = f.blockHit || 0, b = Math.sin(G.time * 2.1) * 0.006;
    if (L.hold && P.M) { const v = L.hold; P.setP(v[0], v[1] + b + 0.02 * h, v[2] - 0.15 * h, v[3], v[4], v[5], v[6], v[7]); }
    if (L.left) P.left(L.left[0], L.left[1] + b + 0.02 * h, L.left[2] - 0.13 * h, L.left[3], L.left[4]);
    if (L.staff) { const v = L.staff; P.H.position.set(v[0], v[1] + b, v[2] - 0.13 * h); P.H.rotation.set(-v[4], v[3], 0); f.gripAt = L.grip[0]; f.gripL = L.grip[1]; }
    P.head.rotation.x += L.nod;
  }
  // crouched or behind a guard the back is bent, but the eyes stay on the enemy: the head sits upright on the neck, not pushed forward with the chin on the ground (user, 2026-12-24)
  const E = { b: new THREE.Quaternion(), h: new THREE.Quaternion(), e: new THREE.Euler() };
  function eyes(f, k, turn) {
    if (k < 0.004) return; const dip = lerp(0.09, 0.02, f._proud || 0) + 0.16 * (f.blockHit || 0) + (window.NOD ?? 0.36) * (f._crouch || 0) * (1 - (f._lowA || 0)); /* (crouched the head sinks forward with the round back and looks up from under the brow; held level the neck was bent back by 45 degrees: user, 2026-12-31, "too upright") */ E.b.copy(f.body.quaternion).multiply(f.upper.quaternion).invert();
    E.h.setFromEuler(E.e.set(dip, turn, 0)); E.b.multiply(E.h); f.head.quaternion.slerp(E.b, Math.min(1, k));
  }
  // the head turns on the neck, not about its own middle: bent back or down it swings around the top of the spine and the throat stays whole
  const NK = [0, 1.71, 0.005], HD = [0, Human.P.headY - NK[1], -NK[2]];
  function neck(f) { if (!f.skel) return; const h = f.head; h.position.set(HD[0], HD[1] - Human.sink(f), HD[2]).applyQuaternion(h.quaternion); h.position.x += NK[0]; h.position.y += NK[1]; h.position.z += NK[2] + Human.BACK; }
  // bare hands: the glove up before the face, the other hand behind it
  const hv = new THREE.Vector3();
  function hands(f, dt) {
    const L = of(f), to = f.blocking && L.hands ? 1 : 0, w = 26, x = (f._gh || 0) - to, v = f._gv || 0, q = (v + w * x) * dt, e = Math.exp(-w * dt), k = f._gh = clamp(to + (x + q) * e, 0, 1); f._gv = (v - w * q) * e; if (k < 0.004 || !L.hands || f._roll || f.act) { if (!f.blocking) f._gh = f._gv = 0; return; }
    [[f.armR, L.hands[0]], [f.armL, L.hands[1]]].forEach(([arm, q]) => { const S = arm.userData, a = S.gq || (S.gq = [new THREE.Quaternion(), new THREE.Quaternion()]); a[0].copy(arm.quaternion); const e = S.low.rotation.x;
      f.armTo(arm, q[0], q[1], q[2] - 0.12 * (f.blockHit || 0)); a[1].copy(arm.quaternion); arm.quaternion.copy(a[0]).slerp(a[1], k); S.low.rotation.x = lerp(e, S.low.rotation.x, k); });
  }

  // ---- what is seen in the air: steel catches the light once as it comes up and rings where it is struck; the wards of the mages stand as long as the guard does
  const RGB = [[1.0, 0.93, 0.78], [1.0, 0.52, 0.12], [0.55, 0.86, 1.0], [0.62, 0.3, 1.0]]; let geo = null;
  function make(f) {
    if (!geo) { const n = 20, m = 10, p = [], q = [], ix = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / m * 2 - 1, a = u * 0.98; p.push(Math.sin(a) * 0.86, 1.22 + v * 0.8, Math.cos(a) * 0.86); q.push(u, v); if (i < n && j < m) { const o = j * (n + 1) + i; ix.push(o, o + 1, o + n + 1, o + 1, o + n + 2, o + n + 1); } }
      geo = new THREE.BufferGeometry(); geo.setIndex(ix); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('q', new THREE.Float32BufferAttribute(q, 2)); }
    const m = new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uUp: { value: 0 }, uIn: { value: 0 }, uHit: { value: 9 }, uT: { value: 0 }, uC: { value: new THREE.Vector3() } }, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 q; varying vec2 vQ; void main() { vQ = q; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vQ; uniform float uK, uUp, uIn, uHit, uT; uniform vec3 uC;
float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec2 p = vQ; float r = length(p * vec2(1.0, 0.98)); if (r > 1.0) discard;
  float rim = smoothstep(0.86, 0.95, r) * smoothstep(1.0, 0.965, r), soft = smoothstep(1.0, 0.7, r), al = 0.0, hot = 0.0;
  if (uK < 0.5) { float x = p.x + p.y * 0.35 + 1.5 - uIn * 0.21; float v = exp(-x * x * 60.0) * soft * 0.55 * step(uIn, 14.0), ln = 0.5 + 0.5 * sin(p.y * 26.0 - uT * 1.6); al = v + 0.05 * soft + rim * 0.8 + pow(r, 5.0) * smoothstep(1.0, 0.95, r) * (0.1 + 0.1 * ln); hot = v + rim * 0.35; } // (steel: one glint runs across)
  else if (uK < 1.5) { float n = ns(vec2(p.x * 4.0, p.y * 3.2 - uT * 2.6)) * 0.6 + ns(vec2(p.x * 9.0, p.y * 7.0 - uT * 4.4)) * 0.4; float up = 0.5 - p.y * 0.5, fl = smoothstep(0.42, 0.62, n * 0.62 + up * 0.3 + r * r * 0.22), in_ = smoothstep(0.52, 0.72, n * 0.62 + up * 0.3 + r * r * 0.22); al = 0.03 * soft + fl * (0.16 + 0.42 * r * r) * smoothstep(1.0, 0.86, r) + in_ * 0.3 * soft + rim * 0.5; hot = in_ * 0.7 + rim * 0.2; }
  else if (uK < 2.5) { vec2 g = p * vec2(3.4, 3.0), i = floor(g), f = fract(g); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); vec2 c = o + vec2(h2(i + o), h2(i + o + 7.7)) - f; float d = dot(c, c); if (d < a) { b = a; a = d; id = h2(i + o + 3.1); } else if (d < b) b = d; }
    float crack = smoothstep(0.09, 0.0, sqrt(b) - sqrt(a)); al = (0.15 + 0.2 * id) * smoothstep(1.0, 0.94, r) + crack * 0.5 * soft + rim * 0.85; hot = crack * 0.6 + rim * 0.6 + id * 0.25; }
  else { float an = atan(p.y, p.x), sw = 0.5 + 0.5 * sin(an * 3.0 + r * 9.0 - uT * 3.4); al = 0.2 * soft + pow(sw, 4.0) * 0.4 * soft * smoothstep(0.1, 0.5, r) + rim * 0.85; hot = rim * 0.5 + pow(sw, 8.0) * 0.5; }
  float ring = smoothstep(0.17, 0.0, abs(r - uHit * 4.2)) * exp(-uHit * 6.0), core = exp(-uHit * 10.0) * smoothstep(0.9, 0.0, r);
  float open = smoothstep(0.0, 0.25, uUp * 1.3 - r); al = al * open * min(1.0, uUp * 1.4) + ring * 0.8 + core * 0.7;
  if (al < 0.004) discard; al = min(al, 0.92); float solid = uK < 0.5 ? 0.35 : uK < 1.5 ? 0.6 : uK < 2.5 ? 0.75 : 0.6; gl_FragColor = vec4(al * mix(uC * (uK > 2.5 ? 0.75 : 0.95), vec3(1.0, 0.97, 0.92), clamp(hot * 0.6 + ring * 0.6 + core, 0.0, 1.0)), al * solid); }` });
    const v = f.guardArc = new THREE.Mesh(geo, m); v.visible = false; v.renderOrder = 3; v.frustumCulled = false; f.group.add(v); return v;
  }
  function fx(f, dt) {
    const on = f.alive && f.blocking, S = f._gd || (f._gd = { on: false, up: 0, t: 9, hit: 9, last: 0 }), k = of(f).fx || 0;
    if (on && !S.on) S.t = 0; S.on = on; S.t += dt; S.hit += dt; const h = f.blockHit || 0; if (h > S.last + 0.05) S.hit = 0; S.last = h;
    S.up = clamp(S.up + (on ? dt / 0.13 : -dt / 0.16), 0, 1); const show = f.alive && !f.has('vanish') && f._near !== false && (S.up > 0 || S.hit < 0.45); let v = f.guardArc;
    if (!show) { if (v) v.visible = false; return; } if (!v) v = make(f); const u = v.material.uniforms, c = RGB[k];
    v.visible = true; u.uK.value = k; u.uUp.value = S.up; u.uIn.value = S.t * 60; u.uHit.value = S.hit; u.uT.value = G.time % 500; u.uC.value.set(c[0], c[1], c[2]); const s = 1 - 0.06 * Math.exp(-S.hit * 12); v.scale.set(s, 1, s);
  }
  return { make, of, pose, hands, fx, eyes, neck, LOOK };
})();
for (const w in Guard.LOOK) if (MELEE[w] && Guard.LOOK[w].hold) { MELEE[w].guard = Guard.LOOK[w].hold; if (MELEE[w].grip && Guard.LOOK[w].grip) MELEE[w].grip[1] = Guard.LOOK[w].grip; }
