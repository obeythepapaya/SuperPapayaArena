'use strict';
// The connected body: ONE skin over the fighter's joints (js/humandata.js), clothes cut out of that same skin and moved a little outward, so
// everything bends together. The joints are the ones every pose already turns (legs, knees, upper body, head, arms, elbows), plus hands and feet.
const Human = (() => {
  const D = HUMAN_DATA, J = D.joints, V = (a) => new THREE.Vector3(...a);
  const KINDS = new Set(['raider', 'knight', 'ranger', 'mage', 'rogue']); // who has the new body so far
  // where the joints sit in the game (before MODEL_S)
  const P = { hipX: 0.115, hipY: 1.03, thigh: 0.48, shin: 0.461, ankle: 0.089, shX: 0.22, shY: 1.585, shZ: -0.03, armA: 0.325, armW: 0.272, headY: 1.86 };
  const grip = {}; // the middle of the fist, seen from the wrist
  // from the model's space into the space of each joint
  const inv = (() => {
    const list = [], frame = (o, down, front, len) => { // y points back up the limb; [len] = the length it gets in the game
      const y = down.clone().negate().normalize(), z = front.clone().addScaledVector(y, -front.dot(y)).normalize(), x = new THREE.Vector3().crossVectors(y, z);
      const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(o).invert(); return len ? new THREE.Matrix4().makeScale(1, len / down.length(), 1).multiply(m) : m;
    };
    const F = new THREE.Vector3(0, 0, 1), sub = (a, b) => V(J[a]).sub(V(J[b]));
    const M = { hips: new THREE.Matrix4().makeTranslation(0, P.hipY - J.hipL[1], 0), chest: new THREE.Matrix4(), head: new THREE.Matrix4().makeTranslation(0, -P.headY, -0.035) };
    for (const s of ['L', 'R']) {
      M['uarm' + s] = frame(V(J['shoulder' + s]), sub('elbow' + s, 'shoulder' + s), F, P.armA); M['farm' + s] = frame(V(J['elbow' + s]), sub('wrist' + s, 'elbow' + s), F, P.armW);
      M['hand' + s] = frame(V(J['wrist' + s]), V(J['down' + s]), V(J['lat' + s])); grip[s] = V(J['grip' + s]).applyMatrix4(M['hand' + s]);
      M['thigh' + s] = frame(V(J['hip' + s]), sub('knee' + s, 'hip' + s), F, P.thigh); M['shin' + s] = frame(V(J['knee' + s]), sub('ankle' + s, 'knee' + s), F, P.shin);
      const out = s === 'L' ? 1 : -1; M['foot' + s] = new THREE.Matrix4().makeRotationY(-0.2 * out).multiply(new THREE.Matrix4().makeTranslation(...J['ankle' + s].map(v => -v)));
    }
    for (const b of D.bones) list.push(M[b]); return list;
  })();
  // every joint with all turns at zero: to say "the forearm from here to there" when cutting clothes
  const rest = D.bones.map((b) => { const s = b.endsWith('L') ? 1 : -1, t = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
    return { hips: t(0, 0, 0), chest: t(0, 0, 0), head: t(0, P.headY, 0), uarm: t(s * P.shX, P.shY, P.shZ), farm: t(s * P.shX, P.shY - P.armA, P.shZ), hand: t(s * P.shX, P.shY - P.armA - P.armW, P.shZ), thigh: t(s * P.hipX, P.hipY, 0), shin: t(s * P.hipX, P.hipY - P.thigh, 0), foot: t(s * P.hipX, P.ankle, 0) }[b.replace(/[LR]$/, '')]; });
  const lods = D.lods.map((txt) => {
    const raw = Uint8Array.from(atob(txt), c => c.charCodeAt(0)), dv = new DataView(raw.buffer), n = dv.getUint32(0, true), t = dv.getUint32(4, true); let o = 8;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), ao = new Float32Array(n), si = [], sw = [], idx = new Array(t), r = [], main = [];
    for (let i = 0; i < n * 3; i++, o += 2) pos[i] = dv.getInt16(o, true) / 14000; for (let i = 0; i < n * 3; i++) nor[i] = dv.getInt8(o++) / 127; for (let i = 0; i < n; i++) ao[i] = raw[o++] / 255;
    for (let i = 0; i < n; i++, o += 4) si.push([...raw.subarray(o, o + 4)]); for (let i = 0; i < n; i++, o += 4) { const w = [...raw.subarray(o, o + 4)], s = w.reduce((a, b) => a + b) || 1; sw.push(w.map(x => x / s)); }
    if (o % 2) o++; for (let i = 0; i < t; i++, o += 2) idx[i] = dv.getUint16(o, true);
    const p = new THREE.Vector3(), q = new THREE.Vector3(), w = {}; const L = { n, idx, v: [] };
    for (let i = 0; i < n; i++) {
      q.set(0, 0, 0); const part = {}; for (let k = 0; k < 4; k++) if (sw[i][k]) { p.fromArray(pos, i * 3).applyMatrix4(inv[si[i][k]]).applyMatrix4(rest[si[i][k]]); q.addScaledVector(p, sw[i][k]); const b = D.bones[si[i][k]].replace(/[LR]$/, ''); part[b] = (part[b] || 0) + sw[i][k]; }
      L.v.push({ p: [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], n: [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], ao: ao[i], w: si[i].map((b, k) => [b, sw[i][k]]).filter(x => x[1]), r: [q.x, q.y, q.z], part });
    }
    return L;
  });
  // the forearm twists along its whole length, like a real one: two helper joints between the elbow and the wrist
  const TW = ['tw1L', 'tw2L', 'tw1R', 'tw2R'], nB = D.bones.length;
  for (const t of TW) { const i = D.bones.indexOf('farm' + t[3]); inv.push(inv[i]); rest.push(rest[i]); }
  for (const L of lods) for (const v of L.v) {
    const w = []; for (const [b, x] of v.w) { const n = D.bones[b]; if (!n.startsWith('farm')) { w.push([b, x]); continue; } const t = clamp((P.shY - P.armA - v.r[1]) / P.armW, 0, 1) * 2, k = nB + (n[4] === 'L' ? 0 : 2); if (t < 1) w.push([b, x * (1 - t)], [k, x * t]); else w.push([k, x * (2 - t)], [k + 1, x * (t - 1)]); }
    w.sort((a, b) => b[1] - a[1]); w.length = Math.min(4, w.length); const s = w.reduce((a, b) => a + b[1], 0); v.w = w.map(([b, x]) => [b, x / s]);
  }
  const mix = (a, b, t) => { const l = (x, y) => x.map((v, i) => v + (y[i] - v) * t), w = new Map(); for (const [k, v] of a.w) w.set(k, v * (1 - t)); for (const [k, v] of b.w) w.set(k, (w.get(k) || 0) + v * t); const W = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), s = W.reduce((x, y) => x + y[1], 0);
    return { p: l(a.p, b.p), n: l(a.n, b.n), ao: a.ao + (b.ao - a.ao) * t, w: W.map(([k, v]) => [k, v / s]), r: l(a.r, b.r), part: t < 0.5 ? a.part : b.part }; };
  // A piece of the skin: everywhere field(v) > 0, cut cleanly at 0, moved out by off(v); with a rim that closes the gap to the skin below
  function cut(L, field, off, uv, rim) {
    // (a field may give a list: every one of them must be > 0, and each is cut on its own, so a band thinner than the triangles stays whole)
    const pool = L.v.slice(), F = L.v.map(v => { const q = field(v); return Array.isArray(q) ? q : [q]; }), on = new Map(), P = [], N = [], C = [], U = [], SI = [], SW = [], I = [], map = new Map(), low = new Map(), mid = new Map(), nf = F[0].length;
    const push = (v, o) => { const l = Math.hypot(...v.n) || 1, d = o == null ? off(v, L) : o, k = P.length / 3; if (d.p) { P.push(...d.p); N.push(...d.n); } else for (let i = 0; i < 3; i++) { P.push(v.p[i] + v.n[i] / l * d); N.push(v.n[i] / l); } const c = lerp(0.5, 1, Math.pow(v.ao, 0.8)) * (d.c || 1); C.push(c, c, c); U.push(...uv(v)); for (let i = 0; i < 4; i++) { SI.push(v.w[i] ? v.w[i][0] : 0); SW.push(v.w[i] ? v.w[i][1] : 0); } return k; };
    const at = (i) => { let k = map.get(i); if (k == null) map.set(i, k = push(pool[i])); return k; }, under = (i) => { let k = low.get(i); if (k == null) low.set(i, k = push(pool[i], -0.004)); return k; };
    const between = (a, b, k) => { const key = k + ':' + (a < b ? a + '_' + b : b + '_' + a); let m = mid.get(key); if (m == null) { const t = F[a][k] / (F[a][k] - F[b][k]); m = pool.length; pool.push(mix(pool[a], pool[b], t)); F.push(F[a].map((x, q) => (q === k ? 0 : x + (F[b][q] - x) * t))); const s = new Set([k]), A = on.get(a), B = on.get(b); if (A && B) for (const q of A) if (B.has(q)) s.add(q); on.set(m, s); mid.set(key, m); } return m; };
    for (let i = 0; i < L.idx.length; i += 3) {
      let poly = [L.idx[i], L.idx[i + 1], L.idx[i + 2]];
      for (let k = 0; k < nf && poly.length > 2; k++) { const ins = poly.map(q => F[q][k] > 0 || (on.has(q) && on.get(q).has(k))); if (ins.every(Boolean)) continue; const out = []; for (let q = 0; q < poly.length; q++) { const a = poly[q], b = poly[(q + 1) % poly.length], A = ins[q], B = ins[(q + 1) % poly.length]; if (A) out.push(a); if (A !== B) { const m = between(a, b, k); if (out[out.length - 1] !== m) out.push(m); } } if (out.length > 1 && out[0] === out[out.length - 1]) out.pop(); poly = out; }
      if (poly.length < 3) continue; for (let q = 1; q < poly.length - 1; q++) I.push(at(poly[0]), at(poly[q]), at(poly[q + 1]));
      if (rim) for (let q = 0; q < poly.length; q++) { const a = poly[q], b = poly[(q + 1) % poly.length], A = on.get(a), B = on.get(b); if (A && B) for (const k of A) if (B.has(k)) { I.push(at(b), at(a), under(a), at(b), under(a), under(b)); break; } }
    }
    const g = new THREE.BufferGeometry(), put = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); put('position', P, 3); put('normal', N, 3); put('color', C, 3); put('uv', U, 2); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(SI, 4)); put('skinWeight', SW, 4); g.setIndex(I);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.4); return g;
  }
  // a boot has no toes: the front of the foot is moved onto a smooth rounded shape
  const back = rest.map((b, i) => new THREE.Matrix4().multiplyMatrices(rest[i], inv[i]).invert());
  for (const L of lods) { L.foot = {}; for (const s of ['L', 'R']) { const f = L.v.filter(v => v.part.foot > 0.9 && (v.r[0] > 0) === (s === 'L') && v.r[2] > 0.05), x = f.map(v => v.r[0]); L.foot[s] = { x: (Math.min(...x) + Math.max(...x)) / 2, z: Math.max(...f.map(v => v.r[2])) }; } }
  function boot(v, L, d) {
    const l = Math.hypot(...v.n) || 1, k = smooth01(((v.part.foot || 0) - 0.85) / 0.15) * smooth01((v.r[2] - 0.0) / 0.07); if (k <= 0) return d;
    const s = v.r[0] > 0 ? 'L' : 'R', F = L.foot[s], i = D.bones.indexOf('foot' + s), end = F.z + 0.022, t = clamp(v.r[2] / F.z, 0, 1), z = t * end, tip = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.55) / 0.45), 2.4)));
    const w = 0.066 * lerp(0.85, 1.06, Math.sin(Math.min(1, t * 1.35) * Math.PI / 2)) * tip, h = lerp(0.13, 0.088, Math.pow(t, 0.7)) * lerp(0.62, 1, tip), cy = h * 0.42 - 0.004;
    let a = Math.atan2((v.r[1] - cy) / h, (v.r[0] - F.x) / Math.max(w, 0.02)); const c = Math.cos(a), q = Math.sin(a), x = F.x + w * Math.sign(c) * Math.pow(Math.abs(c), 0.75), y = Math.max(-0.006, cy + h * 0.58 * Math.sign(q) * Math.pow(Math.abs(q), 0.8));
    const T = new THREE.Vector3(x, y, z).applyMatrix4(back[i]), n = new THREE.Vector3(c / Math.max(w, 0.02), q / h, Math.max(0, t - 0.6) * 60).normalize().transformDirection(back[i]), p = [0, 1, 2].map(j => lerp(v.p[j] + v.n[j] / l * d, T.getComponent(j), k)), m = new THREE.Vector3(...v.n).divideScalar(l).lerp(n, k).normalize();
    return { p, n: m.toArray(), c: lerp(1, y < 0.012 ? 0.3 : 1, k) }; // (a dark sole)
  }
  const smooth01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const cache = {}, join = (l) => { // several cuts of the same material in one mesh
    if (l.length === 1) return l[0]; const g = new THREE.BufferGeometry(), I = []; let base = 0; for (const q of l) { for (const i of q.index.array) I.push(i + base); base += q.attributes.position.count; }
    for (const n of ['position', 'normal', 'color', 'uv', 'skinIndex', 'skinWeight']) { const a = l.map(q => q.attributes[n]), T = a[0].array.constructor, o = new T(a.reduce((x, q) => x + q.array.length, 0)); let k = 0; for (const q of a) { o.set(q.array, k); k += q.array.length; } g.setAttribute(n, new THREE.BufferAttribute(o, a[0].itemSize)); }
    g.setIndex(I); g.boundingSphere = l[0].boundingSphere; return g;
  }, piece = (key, list) => cache[key] || (cache[key] = lods.map(L => join(list.map(c => cut(L, ...c)))));
  const flat = (k) => (v) => [(v.r[0] + v.r[2] * 0.8) * k, v.r[1] * k];
  // the face is painted from the front: head space, x and y from -0.16 to 0.16
  const faceUv = (v) => (v.part.head > 0.5 && v.n[2] > -0.1 ? [clamp(0.5 + v.r[0] / 0.32, 0.01, 0.99), clamp(0.5 + (v.r[1] - P.headY) / 0.32, 0.01, 0.99)] : [0.02, 0.98]);
  function facePaint(hair, stub) {
    return Tex.make('face_' + hair + stub, 512, 512, (g, w) => {
      const X = (x) => (0.5 + x / 0.32) * w, Y = (y) => (0.5 - y / 0.32) * w, S = w / 0.32, soft = (x, y, r, c, ky) => { g.save(); g.translate(X(x), Y(y)); g.scale(1, ky || 1); const q = g.createRadialGradient(0, 0, 0, 0, 0, r * S); q.addColorStop(0, c); q.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(-r * S, -r * S, 2 * r * S, 2 * r * S); g.restore(); };
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, w);
      for (const s of [-1, 1]) { soft(s * 0.06, -0.035, 0.04, 'rgba(205,95,75,.22)'); soft(s * 0.039, 0.004, 0.03, 'rgba(110,55,45,.34)', 0.6); soft(s * 0.012, -0.045, 0.012, 'rgba(90,35,30,.45)', 0.6); }
      soft(0, -0.036, 0.026, 'rgba(205,90,70,.24)');
      if (stub) { g.save(); soft(0, -0.115, 0.075, 'rgba(60,48,44,.3)', 0.8); soft(0.06, -0.085, 0.045, 'rgba(60,48,44,.22)', 1.3); soft(-0.06, -0.085, 0.045, 'rgba(60,48,44,.22)', 1.3); soft(0, -0.062, 0.03, 'rgba(60,48,44,.24)', 0.4); g.restore(); }
      g.fillStyle = 'rgba(150,78,68,.32)'; g.beginPath(); g.moveTo(X(-0.032), Y(-0.081)); g.quadraticCurveTo(X(-0.012), Y(-0.069), X(0), Y(-0.073)); g.quadraticCurveTo(X(0.012), Y(-0.069), X(0.032), Y(-0.081)); g.quadraticCurveTo(X(0), Y(-0.099), X(-0.032), Y(-0.081)); g.fill();
      g.strokeStyle = 'rgba(80,36,30,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(-0.033), Y(-0.0815)); g.quadraticCurveTo(X(0), Y(-0.079), X(0.033), Y(-0.0815)); g.stroke();
      for (const s of [-1, 1]) { g.strokeStyle = 'rgba(30,18,14,.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(s * 0.022), Y(0.004)); g.quadraticCurveTo(X(s * 0.038), Y(0.0165), X(s * 0.057), Y(0.004)); g.stroke();
        g.strokeStyle = hair; g.lineWidth = 1.5; for (let i = 0; i < 90; i++) { const t = i / 89, x = lerp(0.014, 0.064, t), y = 0.021 + Math.sin(t * 2.5) * 0.0085 + (Math.random() - 0.5) * 0.007 * (1 - t * 0.6); g.beginPath(); g.moveTo(X(s * x), Y(y)); g.lineTo(X(s * (x + 0.006)), Y(y + 0.003 - t * 0.004)); g.stroke(); } }
      for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(120,60,45,.05)' : 'rgba(255,240,225,.06)'; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); }
      g.fillStyle = '#fff'; g.fillRect(0, 0, 24, 24);
    });
  }
  function eyeTex(c) { return Tex.make('eye_' + c, 256, 128, (g, w, h) => { g.fillStyle = '#c4b9ad'; g.fillRect(0, 0, w, h); { const q = g.createLinearGradient(0, h * 0.3, 0, h * 0.5); q.addColorStop(0, 'rgba(40,25,20,.75)'); q.addColorStop(1, 'rgba(40,25,20,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h * 0.5); } const x = w * 0.25, y = h / 2; g.save(); g.translate(x, y); g.scale(1, 1); g.fillStyle = '#1a1412'; g.beginPath(); g.ellipse(0, 0, 26, 26, 0, 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, 23, 23, 0, 0, TAU); g.fill(); g.fillStyle = '#080606'; g.beginPath(); g.ellipse(0, 0, 11, 11, 0, 0, TAU); g.fill(); g.restore(); }); }

  // the joints of a fighter; what other code uses stays the same: legL/R, armL/R with userData.low and userData.anchor, head
  function joints(f, body, up) {
    const G3 = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }, B = { hips: body, chest: up };
    B.head = f.head = G3(up, 0, P.headY, 0);
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const l = f['leg' + s] = B['thigh' + s] = G3(body, k * P.hipX, P.hipY, 0); l.rotation.order = 'YXZ'; B['shin' + s] = l.userData.low = G3(l, 0, -P.thigh, 0); B['foot' + s] = l.userData.foot = G3(l.userData.low, 0, -P.shin, 0);
      const a = f['arm' + s] = B['uarm' + s] = G3(up, k * P.shX, P.shY, P.shZ); B['farm' + s] = a.userData.low = G3(a, 0, -P.armA, 0); const h = B['hand' + s] = a.userData.hand = G3(a.userData.low, 0, -P.armW, 0); B['tw1' + s] = G3(a.userData.low, 0, 0, 0); B['tw2' + s] = G3(a.userData.low, 0, 0, 0); a.userData.tw = [B['tw1' + s], B['tw2' + s]]; a.userData.rest = a.position.clone(); a.userData.turn = [0, 0]; a.userData.grip = grip[s]; a.userData.anchor = G3(h, grip[s].x, grip[s].y, grip[s].z);
    }
    f.armLen = [P.armA, P.armW]; f.skel = new THREE.Skeleton([...D.bones, ...TW].map(b => B[b]), inv); return B;
  }
  function wear(f, geos, mat) {
    mat.vertexColors = true; f.skins = f.skins || [[], []];
    geos.forEach((g, i) => { const m = new THREE.SkinnedMesh(g, mat); m.castShadow = m.receiveShadow = true; m.bind(f.skel, new THREE.Matrix4()); m.layers.mask = i ? 0 : 1; f.group.add(m); f.skins[i].push(m); });
  }
  function near(f, on) { if (f.skins && f._near !== on) { f._near = on; f.skins.forEach((l, i) => l.forEach(m => { m.layers.mask = (i === 0) === on ? 1 : 0; })); } }
  return { D, P, KINDS, lods, boot, piece, flat, faceUv, facePaint, eyeTex, joints, wear, near, has: (k) => KINDS.has(k) };
})();

// ---------- the hand turns so that the fist closes around what it holds, and the arm reaches so that the wrist fits ----------
{
  const old = Fighter.prototype.armTo, oldAim = Fighter.prototype.aimHeld3, T = { q: new THREE.Quaternion(), n: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3(), g: new THREE.Vector3(), s: new THREE.Vector3(), r: new THREE.Quaternion(), b4: new THREE.Quaternion() }, UPY = new THREE.Vector3(0, 1, 0), AXX = new THREE.Vector3(1, 0, 0);
  Fighter.prototype.armTo = function (arm, x, y, z) {
    const D = arm.userData, h = D.hand; if (!h) return old.call(this, arm, x, y, z);
    const lay = () => T.n.copy(this.upper.quaternion).multiply(arm.quaternion).multiply(D.low.quaternion), ax = this._shaft && (arm === this.armR || this.twohand) ? this._shaft : null;
    // the shoulder reaches forward a little when the grip is far; still too far: the hand sits further along the shaft
    arm.position.copy(D.rest); const most = (this.armLen[0] + this.armLen[1]) * 0.985, far = (px, py, pz) => { T.a.set(px, py - WAIST, pz).applyQuaternion(T.q.copy(this.upper.quaternion).invert()); T.a.y += WAIST; T.a.sub(D.rest); return T.a.length(); };
    const old0 = T.o0 = D.turn[0], old1 = D.turn[1], step = clamp(G.time - (D.at || 0), 0, 0.1) * 22 + (this.act ? 0.05 : 0.02); if (D.at !== G.time) { D.at = G.time; }
    let phi = old0, beta = old1, slid = 0;
    for (let i = 0; i < 4; i++) {
      T.g.copy(D.grip).applyQuaternion(h.quaternion.copy(T.r.setFromAxisAngle(UPY, phi)).multiply(T.b4.setFromAxisAngle(AXX, beta))); lay(); T.g.applyQuaternion(T.n); let wx = x - T.g.x, wy = y - T.g.y, wz = z - T.g.z;
      let d = far(wx, wy, wz); const lim = most + 0.085;
      if (ax && this.twohand && d > lim) { // nearest place on the shaft that the hand reaches
        T.s.copy(ax).applyQuaternion(T.q.copy(this.upper.quaternion).invert()); const b = T.a.dot(T.s), c = d * d - lim * lim, q = b * b - c, t = q < 0 ? -b : b > 0 ? -b + Math.sqrt(q) : -b - Math.sqrt(q); slid = clamp(t, -0.4, 0.4); wx += ax.x * slid; wy += ax.y * slid; wz += ax.z * slid; d = far(wx, wy, wz);
      }
      arm.position.copy(D.rest); if (d > most) arm.position.addScaledVector(T.a, Math.min(0.085, d - most) / d);
      old.call(this, arm, wx, wy, wz); if (!ax) { phi = clamp(0, old0 - step, old0 + step); beta = clamp(0, old1 - step, old1 + step); continue; }
      lay(); T.s.copy(ax).applyQuaternion(T.n.invert()); const flat = Math.hypot(T.s.x, T.s.z); let p = flat < 0.2 ? old0 : Math.atan2(T.s.x, T.s.z), q = -Math.asin(clamp(T.s.y, -1, 1));
      if (Math.abs(p) > (D.rev ? 65 : 120) / 57.3 && flat >= 0.2) { p += p > 0 ? -Math.PI : Math.PI; q = -q; T.f = true; } else T.f = false; // (held the other way round when the arm cannot turn that far)
      p = clamp(p, -1.9, 1.9); q = clamp(q, -0.95, 0.95); phi = clamp(p, old0 - step, old0 + step); beta = clamp(q, old1 - step, old1 + step);
    }
    { const m = D.miss || (D.miss = new THREE.Vector3()); lay(); m.set(0, -this.armLen[1], 0).applyQuaternion(T.n); T.s.set(0, -this.armLen[0], 0).applyQuaternion(T.q.copy(this.upper.quaternion).multiply(arm.quaternion)); m.add(T.s); T.s.copy(arm.position); T.s.y -= WAIST; T.s.applyQuaternion(this.upper.quaternion); T.s.y += WAIST; m.add(T.s); // where the wrist is
      T.g.copy(D.grip).applyQuaternion(T.r.setFromAxisAngle(UPY, phi).multiply(T.b4.setFromAxisAngle(AXX, beta))).applyQuaternion(T.n); m.add(T.g); m.x -= x; m.y -= y; m.z -= z; if (slid) m.addScaledVector(ax, -slid); m.negate(); }
    D.rev = !!ax && T.f; D.turn[0] = phi; D.turn[1] = beta; D.slid = slid; D.tw[0].rotation.y = phi / 2; D.tw[1].rotation.y = phi; h.quaternion.setFromAxisAngle(UPY, phi).multiply(T.b4.setFromAxisAngle(AXX, beta));
  };
  Fighter.prototype.aimHeld3 = function (obj, arm, q) {
    const h = arm.userData.hand; if (!h) return oldAim.call(this, obj, arm, q);
    obj.quaternion.copy(this.upper.quaternion).multiply(arm.quaternion).multiply(arm.userData.low.quaternion).multiply(h.quaternion).invert().multiply(q);
  };
  const reach = Fighter.prototype.reachGrips;
  Fighter.prototype.reachGrips = function () {
    if (!this.skel) return reach.call(this);
    this._shaft = (this._sh3 || (this._sh3 = new THREE.Vector3())).set(0, 0, 1).applyQuaternion(this.hold.quaternion);
    reach.call(this);
    // still out of reach (a very long swing): the weapon itself comes to the hands, so they never let go of it
    if (this.twohand && this.grips && !(this.free && (this.free.R || this.free.L))) for (let i = 0; i < 9; i++) { const a = this.armR.userData.miss, b = this.armL.userData.miss, m = this.handPot.visible || a.lengthSq() > b.lengthSq() ? a : b; if (m.length() < 0.012) break; this.hold.position.sub(m); reach.call(this); }
    this._shaft = null;
    // feet stay level on the ground as far as an ankle allows
    const air = this._roll || this.has('down') || this.yOff > 0.1; for (const l of [this.legL, this.legR]) { const t = l.rotation.x + l.userData.low.rotation.x; l.userData.foot.rotation.x = air ? 0.35 : clamp(-t * 0.85, -0.55, 0.75); }
  };
}

// ---------- outfits on the new body ----------
Fighter.prototype.buildHuman = function (kit, kind) {
  const { body, up, skin, cloth, cloth2, armor, leather, dark, gold, tc } = kit, H = Human, self = this; H.joints(this, body, up); const hy = H.P.headY, main = this.wids[0];
  const KN = kind === 'knight', RG = kind === 'ranger', MG = kind === 'mage', RD = kind === 'raider', RO = kind === 'rogue', VO = MG && main === 'void';
  const mat = (c, o) => { const m = stdMat(c, o); self.mats.push(m); return m; }, grain = (m, t, b) => { m.map = t; m.bumpMap = t; m.bumpScale = b; return m; };
  const put = (geo, m, p, x, y, z, o) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; q.userData.noLine = true; q.position.set(x || 0, y || 0, z || 0); if (o) { if (o.s) q.scale.set(...o.s); if (o.r) q.rotation.set(...o.r); } p.add(q); return q; };
  grain(cloth, Tex.cloth(), 0.0015); grain(cloth2, Tex.cloth(), 0.0015); grain(leather, Tex.leather(), 0.0016); grain(dark, Tex.leather(), 0.0014); grain(armor, Tex.metal(), 0.0012);
  for (const m of [cloth, cloth2]) m.color.convertSRGBToLinear().multiplyScalar(0.9); // the same blue or red as the cape
  const own = (m, c) => { const q = m.clone(); if (c != null) q.color.setHex(c); self.mats.push(q); return q; }; // (skinned pieces have their own material: switching one back and forth costs time)
  const hairC = [0x2b2018, 0x5a3a1e, 0x8a6a3a, 0x1c1a1a, 0x6e6a64][this.id % 5], hairM = grain(mat(hairC, { roughness: 0.95 }), Tex.fur(), 0.004), hairP = grain(mat(hairC, { roughness: 0.95 }), Tex.fur(), 0.006), fur = grain(mat(RD ? 0x8a7358 : 0xe8eef4, { roughness: 1 }), Tex.fur(), 0.012);
  const el = ELEMENT[main] || ELEMENT[this.wids.find(w => ELEMENT[w])] || 0xd8b25a, trim = MG ? mat(el, { roughness: 0.45, metalness: 0.35, emissive: el }) : gold; if (MG) { trim.color.convertSRGBToLinear(); trim.emissive.convertSRGBToLinear(); trim.emissiveIntensity = 0.5; } kit.trim = trim;
  const S = own(skin); S.map = H.facePaint(Tex.css(hairC, 0.8), 1); S.roughness = 0.58; this.fxMats = [cloth, cloth2, armor, skin, leather, S];
  // ---- where a point of the skin is: r = the place with all joints straight; part = which joints move it ----
  const p = (v, n) => v.part[n] || 0, leg = (v) => p(v, 'thigh') + p(v, 'shin') + p(v, 'foot'), arm = (v) => p(v, 'uarm') + p(v, 'farm') + p(v, 'hand'), fore = (v) => p(v, 'farm') + p(v, 'hand'), low = (v) => leg(v) + p(v, 'hips'), hd = (v) => p(v, 'head');
  const Y = (v) => v.r[1], hx = (v) => v.r[0], hY = (v) => v.r[1] - hy, hz = (v) => v.r[2], wob = (v, a, k) => Math.sin(v.r[0] * k + v.r[2] * k * 1.7) * a, mn = Math.min, mx = Math.max, abs = Math.abs;
  const kneeY = H.P.hipY - H.P.thigh, elbowY = H.P.shY - H.P.armA, wristY = elbowY - H.P.armW;
  const bd = (v, y, h) => [h - Y(v) + y, h + Y(v) - y], strip = (v, w) => [w - hx(v), w + hx(v)];
  const boots = (top) => (v) => mn(top - Y(v), leg(v) - 0.5), shoe = (d) => (v, Q) => H.boot(v, Q, d);
  const wear = (key, list, m) => { H.wear(this, H.piece(kind + key + (MG ? main : ''), list), m); if (!this.fxMats.includes(m)) this.fxMats.push(m); };
  const scalp = [(v) => mn(hd(v) - 0.5, hY(v) - (0.075 - clamp((0.075 - hz(v)) * 1.25, 0, 0.155)) + wob(v, 0.003, 90)), (v) => 0.011 + 0.006 * Math.sin(hx(v) * 130) * Math.cos(hz(v) * 70), H.flat(4), true];
  const beard = [(v) => mn(hd(v) - 0.35, -0.066 + mx(0, abs(hx(v)) - 0.03) * 0.75 - hY(v) + (hz(v) > 0.05 && abs(hx(v)) < 0.036 ? 0.013 : 0), hz(v) - 0.03 + wob(v, 0.002, 70), Math.hypot(hx(v) * 0.62, (hY(v) + 0.083) * 1.6) - 0.0225, hY(v) + 0.165), (v) => 0.004 + clamp((-0.075 - hY(v)) * 0.3, 0, 0.018) + 0.0015 * Math.sin(hx(v) * 260), H.flat(5), true];
  const mask = [(v) => mn(hd(v) - 0.3, -0.022 - hY(v) - mx(0, 0.06 - hz(v)) * 0.15, hz(v) + 0.02, hY(v) + 0.2), () => 0.01, H.flat(1.5), true];
  const headSkin = (v) => mx(hd(v) - 0.12, Y(v) - 1.6 - arm(v)), hands = (v) => fore(v) - 0.2 + mn(0, wristY + 0.09 - Y(v)) * 20;
  const cone = (r, h, n) => new THREE.ConeGeometry(r, h, n || 6), tor = (R, r, a, b, c) => new THREE.TorusGeometry(R, r, a || 6, b || 26, c || TAU), cy = (a, b, h, s, open) => new THREE.CylinderGeometry(a, b, h, s || 14, 1, !!open), sp = (r, a, b, ...k) => new THREE.SphereGeometry(r, a || 14, b || 10, ...k), la = Shape3.lathe, bx = (a, b, c) => new THREE.BoxGeometry(a, b, c);
  const eyes = () => { const eg = sp(0.0158, 16, 12), em = new THREE.MeshStandardMaterial({ map: H.eyeTex(['#5a7f9c', '#6b4a2a', '#5d7a4a'][this.id % 3]), roughness: 0.12, metalness: 0, envMapIntensity: 0.6 }); this.eyeM = em; for (const e of H.D.eyes) { const q = new THREE.Mesh(eg, em); q.position.set(e[0], e[1] - hy, e[2] - 0.035); this.head.add(q); } };
  const hanging = (key, col, tr, em, folds, two) => { const m = new THREE.MeshStandardMaterial({ map: Tex.hanging(key, col, tr, em, folds), side: two ? THREE.DoubleSide : THREE.FrontSide, roughness: 0.88, envMapIntensity: 0.3 }); this.mats.push(m); this.fxMats.push(m); return m; };
  const mkSkirt = (y1, r1, gap, col) => { // cloth that gives way to the legs (moveSkirt)
    const y0 = 1.1, g = la(Array.from({ length: 9 }, (_, i) => { const q = i / 8; return [mx(0.2 + 0.066 * mn(1, q * (y0 - y1) * 5.6), lerp(0.2, r1, Math.pow(q, 0.8))), lerp(y0, y1, q)]; }), 26, gap, TAU - gap * 2), m = hanging(`skirt_${kind}_${main}_${tc}`, col, MG ? el : 0xd8b25a, null, 13, true);
    for (let i = 0, u = g.attributes.uv; i < u.count; i++) u.setY(i, 1 - u.getY(i)); const s = this.skirt = new THREE.Mesh(g, m); s.scale.z = 0.92; s.castShadow = true; body.add(s); s.userData.rest = Float32Array.from(g.attributes.position.array); s.userData.y0 = y0; s.userData.len = y0 - y1; s.userData.hip = 0.09;
  };
  const mkCape = (w, h, out, z, y) => {
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 6, 9).translate(0, -h / 2, 0), hanging(`cape_${kind}_${MG ? main : ''}_${tc}`, tc, MG ? el : 0xd8b25a, EMBLEMS[MG ? main : kind] || EMBLEMS.ranger, 5, true));
    this.capeOut = out; cape.position.set(0, y || 1.6, z); cape.castShadow = true; up.add(cape); this.cape = cape; const q = cape.geometry.attributes.position; this.capeX = []; this.capeY = []; for (let i = 0; i < q.count; i++) { this.capeX.push(q.getX(i)); this.capeY.push(q.getY(i)); }
  };
  const belt = (m) => { put(tor(0.2, 0.019, 7), m, body, 0, 1.085, -0.012, { r: [Math.PI / 2, 0, 0], s: [1.03, 0.9, 1.7] }); };
  const buckle = () => { put(bx(0.075, 0.062, 0.02), gold, body, 0, 1.085, 0.186); put(bx(0.045, 0.036, 0.024), dark, body, 0, 1.085, 0.187); };
  this.skirt = null;

  if (RD) { // ---- raider: fur, bare arms, hide kilt ----
    const L = own(leather, 0x35261c), Dk = own(dark), pants = grain(mat(0x4a4038, { roughness: 0.95 }), Tex.cloth(), 0.0015), vestM = grain(mat(0x6a452a, { roughness: 0.82 }), Tex.leather(), 0.0016);
    const bt = boots(kneeY - 0.075), trousers = (v) => mn(1.12 - Y(v), low(v) - 0.25, Y(v) - (kneeY - 0.12)), brace = (v) => mn(fore(v) - 0.25, Y(v) - wristY, wristY + 0.17 - Y(v));
    const vest = (v) => mn(Y(v) - 1.03, 0.55 - arm(v), 1.62 - Y(v), 0.75 - hd(v), v.n[2] > 0 ? mx(abs(hx(v)) - 0.012 - mx(0, Y(v) - 1.2) * 0.2, 1.2 - Y(v)) : 1); // open at the chest
    const covered = (v) => mx(mn(bt(v), 1) - 0.03, trousers(v) - 0.05, mn(vest(v) - 0.06, 0.3 - arm(v)), brace(v) - 0.03);
    wear('skin', [[(v) => (covered(v) > 0 ? -covered(v) - 0.0001 : 0.0001), () => 0, H.faceUv]], S);
    wear('pants', [[trousers, (v) => 0.014 + 0.006 * Math.sin(Y(v) * 46 + hx(v) * 30), H.flat(1), true]], pants);
    wear('boots', [[bt, (v, Q) => H.boot(v, Q, 0.012 + clamp((Y(v) - (kneeY - 0.15)) * 0.4, 0, 0.014)), H.flat(1), true]], L);
    wear('cuff', [[(v) => mn(leg(v) - 0.5, kneeY - 0.055 - Y(v) + wob(v, 0.006, 80), Y(v) - kneeY + 0.125 + wob(v, 0.012, 110)), (v) => 0.034 + wob(v, 0.005, 150), H.flat(3), true]], own(fur));
    wear('dark', [...[(v) => bd(v, 0.2, 0.014), (v) => bd(v, 0.29, 0.014), (v) => { const q = Y(v) - 0.105 + mx(0, hz(v)) * 0.2; return [0.016 - q, 0.016 + q]; }].map(f => [(v) => [leg(v) - 0.5, ...f(v)], () => 0.021, H.flat(2), true]), [brace, () => 0.009, H.flat(1.6), true]], Dk);
    wear('vest', [[vest, () => 0.014, H.flat(0.8), true]], vestM); wear('hair', [scalp, beard], hairM); eyes();
    put(cone(0.024, 0.1), hairP, this.head, 0, -0.205, 0.085, { r: [Math.PI - 0.1, 0, 0] }); put(cy(0.018, 0.018, 0.018, 10), gold, this.head, 0, -0.2, 0.086); put(sp(0.05, 12, 10), hairP, this.head, 0, 0.05, -0.12, { s: [1, 0.9, 1] }); put(tor(0.024, 0.008), leather, this.head, 0, 0.045, -0.092);
    for (let i = 0; i < 30; i++) { const a = i / 30 * TAU, c = Math.cos(a), s = Math.sin(a); put(cone(0.045 + (i % 3) * 0.006, 0.17), fur, up, s * (0.2 + (i % 2) * 0.02), 1.6 + (i % 2) * 0.018 - abs(s) * 0.012, c * 0.125 - 0.03, { r: [c * 2.1, 0, -s * 2.0] }); } // fur over the shoulders
    belt(leather); put(cy(0.042, 0.046, 0.022, 16), gold, body, 0, 1.085, 0.185, { r: [Math.PI / 2, 0, 0] }); put(bx(0.17, 0.4, 0.012), hanging(`tab_${kind}_${tc}`, tc, 0xd8b25a, null, 3), body, 0, 0.88, 0.262, { r: [-0.06, 0, 0] });
    mkSkirt(0.64, 0.297, 0, 0x5e4a34); mkCape(0.4, 0.75, 0.1, -0.19); return;
  }

  // a jacket or breastplate is smoother than the body under it: pulled part of the way onto an even shape
  const torso = [[1.0, 0.2, 0.15, 0.01], [1.1, 0.186, 0.135, 0.02], [1.23, 0.184, 0.135, 0.03], [1.35, 0.2, 0.15, 0.024], [1.47, 0.212, 0.158, 0.016], [1.57, 0.2, 0.14, -0.002], [1.66, 0.13, 0.11, -0.012], [1.75, 0.09, 0.09, 0]];
  const even = (k, d) => (v) => {
    const y = Y(v), dd = typeof d === 'function' ? d(v) : d, q = k * clamp(1 - arm(v) * 2.4, 0, 1) * clamp(1 - leg(v) * 1.6, 0, 1); if (q <= 0) return dd; let i = 0; while (i < torso.length - 2 && torso[i + 1][0] < y) i++; const A = torso[i], C = torso[i + 1], t = clamp((y - A[0]) / (C[0] - A[0]), 0, 1), rx = lerp(A[1], C[1], t), rz = lerp(A[2], C[2], t), cz = lerp(A[3], C[3], t);
    const a = Math.atan2((hz(v) - cz) / rz, hx(v) / rx), tx = Math.cos(a) * rx, tz = cz + Math.sin(a) * rz, l = Math.hypot(...v.n) || 1, e = new THREE.Vector3(Math.cos(a) / rx, 0, Math.sin(a) / rz).normalize(), m = new THREE.Vector3(...v.n).divideScalar(l).lerp(e, q * 0.9).normalize();
    return { p: [v.p[0] + (tx - hx(v)) * q + m.x * dd, v.p[1] + m.y * dd, v.p[2] + (tz - hz(v)) * q + m.z * dd], n: m.toArray() };
  };
  const folds = (d, a) => (v) => d + a * Math.sin(Y(v) * 52 + hx(v) * 24 + hz(v) * 31) * (0.4 + 0.6 * Math.exp(-Math.pow((Y(v) - elbowY) / 0.07, 2)));
  const pantsF = (top) => (v) => mn(1.14 - Y(v), low(v) - 0.25, Y(v) - top);

  if (KN) { // ---- knight: full plate over mail, tabard ----
    const open = main === 'spear', A = own(armor), mail = grain(mat(0x8a8d96, { roughness: 0.5, metalness: 0.65 }), Tex.mail(), 0.005), mailP = own(mail), G = own(gold);
    const cuir = (v) => mn(Y(v) - 1.1, 0.42 - arm(v), 1.655 - Y(v), 0.5 - hd(v)), ringY = (y, h) => (v) => [...bd(v, y, h), 0.42 - arm(v)], up1 = (v) => p(v, 'uarm') + fore(v);
    wear('mail', [[(v) => mn(0.62 - hd(v), 0.5 - p(v, 'hand'), Y(v) - 0.16, mx(arm(v) - 0.25, 1.16 - Y(v), Y(v) - 1.6)), () => 0.007, H.flat(1.3), true]], mail);
    wear('plate', [
      [cuir, even(0.8, (v) => 0.026 + 0.012 * mx(0, 1 - abs(hx(v)) / 0.05) * (hz(v) > 0 ? 1 : 0)), H.flat(0.8), true], // breastplate with a ridge
      [(v) => mn(up1(v) - 0.7, elbowY + 0.2 - Y(v), Y(v) - elbowY - 0.05), () => 0.016, H.flat(1), true], [(v) => mn(fore(v) - 0.6, elbowY - 0.05 - Y(v), Y(v) - wristY - 0.02), (v) => 0.013 + mx(0, wristY + 0.09 - Y(v)) * 0.32, H.flat(1), true], // arm plates, flared at the wrist
      [(v) => mn(fore(v) - 0.5, wristY + 0.035 - Y(v)), () => 0.0055, H.flat(1.5), true], // steel gloves
      [(v) => mn(leg(v) - 0.72, kneeY + 0.34 - Y(v), Y(v) - kneeY - 0.055), (v) => 0.017 + mx(0, Y(v) - kneeY - 0.28) * 0.2, H.flat(1), true], [(v) => mn(leg(v) - 0.6, kneeY - 0.05 - Y(v), Y(v) - 0.11), (v) => 0.013 + mx(0, Y(v) - kneeY + 0.09) * 0.25, H.flat(1), true], // legs
      [boots(0.15), (v, Q) => H.boot(v, Q, 0.012 + 0.004 * Math.sin(hz(v) * 110)), H.flat(1), true]
    ], A);
    wear('gold', [[ringY(1.125, 0.014), even(0.8, 0.034), H.flat(1), true], [(v) => [leg(v) - 0.6, ...bd(v, kneeY - 0.062, 0.008)], () => 0.027, H.flat(1), true], [(v) => [fore(v) - 0.6, ...bd(v, wristY + 0.028, 0.007)], () => 0.036, H.flat(1), true]], G);
    for (const [a, s] of [[this.armL, 1], [this.armR, -1]]) { // shoulder plates, one over the other; elbow cops
      put(sp(0.108, 18, 10, 0, TAU, 0, Math.PI * 0.5), armor, a, s * 0.012, 0.0, 0.0, { r: [0, 0, -s * 0.5], s: [1.05, 0.92, 1.08] }); put(tor(0.108, 0.007, 5, 24), gold, a, s * 0.012, -0.002, 0, { r: [Math.PI / 2, s * 0.5, 0], s: [1.05, 1.08, 1] });
      for (let i = 0; i < 2; i++) put(la([[0.1 - i * 0.01, -0.105 - i * 0.045], [0.106 - i * 0.01, -0.035 - i * 0.045]], 16, s > 0 ? -0.2 : -2.94, 3.14), armor, a, s * 0.004, 0, 0);
      const e = a.userData.low; put(sp(0.062, 14, 10), armor, e, 0, 0, -0.012, { s: [1, 1.05, 1.05] }); put(cy(0.042, 0.028, 0.012, 12), armor, e, s * 0.06, 0, 0, { r: [0, 0, Math.PI / 2] });
    }
    for (const [l, s] of [[this.legL, 1], [this.legR, -1]]) { const k = l.userData.low; put(sp(0.082, 16, 10), armor, k, 0, 0.005, 0.012, { s: [0.98, 1, 1.02] }); put(cy(0.05, 0.036, 0.012, 12), armor, k, s * 0.082, 0.005, 0, { r: [0, 0, Math.PI / 2] }); }
    for (let i = 0; i < 3; i++) put(la([[0.24 + i * 0.016, 0.955 - i * 0.05], [0.214 + i * 0.016, 1.03 - i * 0.05]], 26), armor, body, 0, 0.055, -0.005, { s: [1, 1, 0.86] }); // skirt of plates
    put(la([[0.13, 1.635], [0.104, 1.68], [0.092, 1.745], [0.104, 1.752]], 20), armor, up, 0, 0, -0.004); belt(leather); buckle();
    const tab = hanging(`tab_${kind}_${tc}`, tc, 0xd8b25a, EMBLEMS.knight, 3); put(bx(0.2, 0.46, 0.012), tab, body, 0, 0.83, 0.238, { r: [-0.05, 0, 0] });
    // ---- helm ----
    const h = new THREE.Group(); h.position.set(0, -0.005, 0.026); h.scale.set(0.97, 1, 1.07); this.head.add(h);
    if (open) { wear('skin', [[headSkin, () => 0, H.faceUv]], S); wear('hair', [beard], hairM); eyes();
      put(la([[0.13, 0.03], [0.134, 0.06], [0.12, 0.125], [0.07, 0.175], [0.0, 0.205]], 24), armor, h); put(tor(0.133, 0.01, 6, 28), gold, h, 0, 0.04, 0, { r: [Math.PI / 2, 0, 0] }); put(bx(0.02, 0.085, 0.01), armor, h, 0, 0.0, 0.136);
      put(la([[0.19, -0.21], [0.145, -0.13], [0.126, -0.03], [0.127, 0.045]], 24, 0.66, TAU - 1.32), mailP, h, 0, 0, -0.004); mailP.side = THREE.DoubleSide;
    } else {
      put(la([[0.108, -0.155], [0.13, -0.1], [0.134, 0.03], [0.135, 0.07], [0.118, 0.13], [0.072, 0.176], [0, 0.192]], 26), armor, h);
      put(la([[0.094, -0.135], [0.142, -0.07], [0.15, -0.01], [0.142, 0.012]], 20, -1.25, 2.5), armor, h, 0, 0, 0.006); put(la([[0.145, 0.042], [0.149, 0.07], [0.13, 0.125]], 20, -1.25, 2.5), armor, h, 0, 0, 0.004); put(la([[0.139, 0.006], [0.139, 0.046]], 18, -1.0, 2.0), dark, h, 0, 0, 0.002);
      for (const s of [-1, 1]) { put(cy(0.02, 0.02, 0.018, 12), gold, h, s * 0.139, 0.03, 0.02, { r: [0, 0, Math.PI / 2] }); for (let i = 0; i < 4; i++) put(sp(0.006, 6, 5), dark, h, s * (0.026 + i * 0.019), -0.045, 0.15 - i * 0.0085); }
      if (main === 'sns') for (let i = 0; i < 9; i++) { const a = -0.5 + i * 0.27; put(cone(0.038, 0.15), cloth, h, 0, 0.05 + Math.cos(a) * 0.155, -Math.sin(a) * 0.165, { r: [-a, 0, 0], s: [0.55, 1, 1.2] }); } // plume
      else { put(Shape3.blade([[0, 0.006, 0.006], [0.1, 0.012, 0.03], [0.26, 0.008, 0.012]]), gold, h, 0, 0.192, 0.1, { r: [0, Math.PI, 0] }); for (const s of [-1, 1]) put(Shape3.blade([[0, 0.03, 0.008], [0.12, 0.024, 0.006], [0.2, 0, 0]]), armor, h, s * 0.137, 0.07, -0.03, { r: [-1.95, s * 0.35, 0] }); } // crest and wings
    }
    mkCape(0.46, 1.08, 0.13, -0.2, 1.62); return;
  }

  if (RG) { // ---- ranger: long coat, wide hat, cartridge belt, tall boots ----
    const coat = own(cloth), shirt = grain(mat(0xd9ccb0, { roughness: 0.9 }), Tex.cloth(), 0.0015), shirtP = own(shirt), L = own(leather, 0x22150d), trs = own(cloth2), gap = (v) => 0.03 + mx(0, Y(v) - 1.2) * 0.11;
    const cF = (v) => mn(Y(v) - 1.04, 1.66 - Y(v) + arm(v), 0.5 - hd(v), mx(1 - fore(v) * 2, Y(v) - wristY - 0.05), hz(v) > 0.03 && arm(v) < 0.3 ? abs(hx(v)) - gap(v) : 1), cOff = even(0.55, folds(0.022, 0.004));
    wear('skin', [[headSkin, () => 0, H.faceUv]], S); wear('hair' + this.id % 2, this.id % 2 ? [scalp, beard] : [scalp], hairM); eyes();
    wear('shirt', [[(v) => mn(Y(v) - 1.04, 1.67 - Y(v), 0.3 - arm(v), hz(v) + 0.0, 0.2 - abs(hx(v))), even(0.4, 0.01), H.flat(1), true]], shirt);
    wear('coat', [[cF, cOff, H.flat(1), true]], coat);
    wear('lapel', [[(v) => [cF(v), gap(v) + 0.034 - hx(v), gap(v) + 0.034 + hx(v), hz(v) - 0.03, 0.3 - arm(v)], even(0.55, 0.03), H.flat(1), true], [(v) => [Y(v) - wristY - 0.05, fore(v) - 0.6, wristY + 0.125 - Y(v)], () => 0.031, H.flat(1), true], [pantsF(kneeY - 0.045), (v) => 0.011 + 0.004 * Math.sin(Y(v) * 46 + hx(v) * 30), H.flat(1), true]], trs);
    wear('boots', [[boots(kneeY - 0.02), shoe(0.013), H.flat(1), true], [(v) => [leg(v) - 0.5, ...bd(v, kneeY - 0.055, 0.045)], (v) => 0.026 + mx(0, Y(v) - kneeY + 0.09) * 0.2, H.flat(1), true], // boots with a turned-down top
      [(v) => mn(fore(v) - 0.5, wristY + 0.07 - Y(v)), (v) => 0.005 + mx(0, Y(v) - wristY) * 0.1, H.flat(1.5), true], // gloves
      [(v) => { const q = Y(v) - 1.36 - hx(v) * 0.95; return [0.021 - q, 0.021 + q, 0.6 - arm(v)]; }, even(0.5, 0.037), H.flat(1.4), true]], L); // the belt over the shoulder
    for (let i = 0; i < 6; i++) { const x = -0.13 + i * 0.045, y = 1.36 + x * 0.95, z = 0.02 + 0.152 * Math.sqrt(1 - Math.pow(x / 0.215, 2)) + 0.046; put(cy(0.0145, 0.017, 0.066, 8), kit.wood, up, x, y - 0.012, z, { r: [0, 0, -0.1] }); put(cy(0.012, 0.012, 0.015, 8), dark, up, x + 0.004, y + 0.027, z); }
    put(la([[0.112, 1.63], [0.1, 1.69], [0.118, 1.755]], 20, 0.6, TAU - 1.2), cloth, up, 0, 0, -0.006); cloth.side = THREE.DoubleSide; put(sp(0.05, 12, 8), shirtP, up, 0, 1.635, 0.085, { s: [1.1, 0.8, 0.6] }); put(cone(0.045, 0.12, 8), shirtP, up, 0, 1.575, 0.128, { r: [-0.15, 0, 0], s: [1, 1, 0.4] }); // collar and neck cloth
    put(cone(0.036, 0.19, 10), kit.wood, body, -0.25, 0.98, 0.06, { r: [0.5, 0, 2.4] }); belt(leather); buckle(); // powder horn
    const hat = new THREE.Group(); hat.position.set(0, 0.068, 0.02); hat.rotation.set(-0.08, 0, 0.1); this.head.add(hat);
    const bg = la([[0.27, 0.012], [0.22, -0.012], [0.15, -0.004], [0.126, 0.012], [0.122, 0.1], [0.108, 0.145], [0.06, 0.158], [0, 0.152]], 28), bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = bp.getZ(i), r = Math.hypot(x, z); if (r > 0.14) bp.setY(i, bp.getY(i) + (x > 0 ? x * x * 2.6 : x * x * 0.4) - z * z * 0.5); } bg.computeVertexNormals();
    leather.side = THREE.DoubleSide; put(bg, leather, hat, 0, 0, 0, { s: [0.98, 1, 1.06] }); put(cy(0.127, 0.129, 0.034, 24, true), cloth, hat, 0, 0.032, 0, { s: [0.98, 1, 1.06] }); put(bx(0.03, 0.04, 0.012), gold, hat, 0.088, 0.035, 0.097, { r: [0, 0.75, 0] });
    for (let i = 0; i < 6; i++) put(cone(0.03 - i * 0.002, 0.12, 5), i < 2 ? cloth : fur, hat, 0.128 + i * 0.006, 0.07 + i * 0.035, 0.03 - i * 0.06, { r: [-1.0 - i * 0.13, 0, 0], s: [0.3, 1, 1] });
    mkSkirt(0.46, 0.34, 0.42, tc); mkCape(0.44, 0.62, 0.1, -0.2, 1.62); return;
  }

  if (MG) { // ---- mage: robe, mantle, deep hood, trim in the color of the element ----
    const robe = own(cloth), T2 = own(trim), mant = own(cloth2), under = grain(mat({ fire: 0x3a1a12, ice: 0x2a3c52, void: 0x1e1430, life: 0x1e3626 }[main] || 0x2a2420, { roughness: 0.9 }), Tex.cloth(), 0.0015), Dk = own(dark); this.fxMats.push(under);
    const wide = main === 'fire' || main === 'life', end = wide ? wristY + 0.015 : elbowY - 0.12, flare = (v) => 0.015 + (fore(v) > 0.3 ? Math.pow(clamp((elbowY + 0.03 - Y(v)) / (elbowY + 0.03 - end), 0, 1), 1.6) * (wide ? 0.062 : 0.035) : 0), sleeve = (v) => mx(1 - fore(v) * 2, Y(v) - end);
    const rF = (v) => mn(Y(v) - 1.04, 1.68 - Y(v) + arm(v), 0.55 - hd(v), sleeve(v)), mF = (v) => mn(Y(v) - 1.485 + wob(v, 0.004, 30), 1.7 - Y(v) + arm(v), 0.55 - hd(v)), mD = (v) => 0.03 + clamp((1.6 - Y(v)) * 0.16, 0, 0.022), pan = (v) => [...strip(v, 0.057), hz(v) - 0.05, Y(v) - 1.05, 1.56 - Y(v)];
    if (VO) wear('shade', [[headSkin, () => 0, H.flat(1)]], own(dark, 0x0b0910)); else wear('skin', [[headSkin, () => 0, H.faceUv]], S);
    wear('hands', [[hands, () => 0, H.flat(1)]], own(skin, VO ? 0x3c3148 : null));
    if (VO) { const em = new THREE.MeshBasicMaterial({ color: 0xc070ff }); for (const e of H.D.eyes) { const q = new THREE.Mesh(sp(0.017, 10, 8), em); q.position.set(e[0], e[1] - hy, e[2] - 0.03); q.scale.set(1.25, 0.6, 0.8); this.head.add(q); } } else eyes();
    if (main === 'fire') { wear('hair', [scalp, beard], hairM); put(cone(0.042, 0.17, 8), hairP, this.head, 0, -0.215, 0.082, { r: [Math.PI - 0.15, 0, 0] }); }
    wear('robe', [[rF, even(0.5, (v) => flare(v) + 0.004 * Math.sin(Y(v) * 40 + hx(v) * 26)), H.flat(1), true]], robe); wear('mantle', [[mF, even(0.4, mD), H.flat(1), true]], mant);
    wear('under', [[pan, even(0.5, 0.027), H.flat(1), true], [(v) => mn(fore(v) - 0.45, Y(v) - wristY - 0.015, elbowY - Y(v)), () => 0.007, H.flat(1), true], [(v) => [0.8 - Y(v), low(v) - 0.25, Y(v) - kneeY + 0.14], () => 0.012, H.flat(1), true], ...(main === 'ice' ? [mask] : [])], under);
    wear('trim', [...[-1, 1].map(s => [(v) => [0.007 - s * hx(v) + 0.057, 0.007 + s * hx(v) - 0.057, hz(v) - 0.05, Y(v) - 1.05, 1.56 - Y(v)], even(0.5, 0.031), H.flat(1), true]), [(v) => { const q = Y(v) - 1.485 + wob(v, 0.004, 30); return [q, 0.016 - q, 0.55 - hd(v)]; }, even(0.4, (v) => mD(v) + 0.005), H.flat(1), true], [(v) => [fore(v) - 0.4, Y(v) - end, 0.018 - Y(v) + end], (v) => flare(v) + 0.005, H.flat(1), true]], T2);
    wear('boots', [[boots(kneeY - 0.1), shoe(0.012), H.flat(1), true]], Dk);
    put(new THREE.OctahedronGeometry(0.03), trim, up, 0, 1.6, 0.172, { s: [1, 1.3, 0.6] }); belt(leather); buckle();
    if (main === 'ice') { for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.36; put(cone(0.028, 0.28 - abs(i - 3) * 0.05, 5), trim, up, Math.sin(a) * 0.2, 1.78, Math.cos(a) * 0.17 - 0.01, { r: [-0.55 * Math.cos(a + Math.PI), 0, -Math.sin(a) * 0.75] }); } for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; put(sp(0.046, 8, 6), fur, up, Math.sin(a) * 0.15, 1.665 - 0.02 * abs(Math.sin(a)), Math.cos(a) * 0.12 - 0.004); } } // ice crystals behind the neck, fur
    if (VO) for (const [a, s] of [[this.armL, 1], [this.armR, -1]]) for (let i = 0; i < 3; i++) put(cone(0.028 - i * 0.004, 0.22 - i * 0.05, 5), trim, a, s * (0.0 + i * 0.045), 0.13 - i * 0.045, -0.03 + i * 0.025, { r: [-0.35, 0, -s * (0.35 + i * 0.35)] }); // spikes
    put(bx(0.13, 0.15, 0.045), leather, body, 0.225, 0.96, -0.09, { r: [0, 0.7, 0.05] }); put(bx(0.136, 0.018, 0.05), trim, body, 0.225, 0.99, -0.09, { r: [0, 0.7, 0.05] }); // the spell book
    const op = main === 'ice' ? 0.98 : 0.88, h = new THREE.Group(); h.position.set(0, -0.012, 0.022); h.scale.set(0.93, 0.97, 1.0); this.head.add(h); cloth.side = THREE.DoubleSide; // hood
    put(sp(0.172, 26, 16, Math.PI / 2 + op, TAU - op * 2, 0, Math.PI * 0.84), cloth, h, 0, 0.015, -0.014, { s: [0.98, 1.16, 1.12] }); put(cone(0.1, 0.24, 14), cloth, h, 0, 0.13, -0.165, { r: [-1.05, 0, 0], s: [0.9, 1, 0.9] });
    { const edge = (s, th) => { const ph = Math.PI / 2 + s * op, R = 0.175; return new V3(-R * Math.cos(ph) * Math.sin(th) * 0.98, 0.015 + R * Math.cos(th) * 1.16, -0.014 + R * Math.sin(ph) * Math.sin(th) * 1.12); }, pts = [];
      for (let i = 9; i >= 0; i--) pts.push(edge(-1, 0.05 + i * 0.28)); for (let i = 0; i <= 9; i++) pts.push(edge(1, 0.05 + i * 0.28));
      if (main === 'ice') for (const q of pts) put(sp(0.03, 7, 5), fur, h, q.x, q.y, q.z); else put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.0085, 6), trim, h); }
    mkSkirt(0.13, 0.38, 0, tc); mkCape(0.5, 1.4, 0.13, -0.215, 1.62); return;
  }

  // ---- rogue: dark hood and mask, light leather ----
  const L = own(leather, 0x3a2a20), sl = own(cloth2), Dk = own(dark), rv = (v) => mn(Y(v) - 1.04, 0.5 - arm(v), 1.65 - Y(v), 0.5 - hd(v));
  wear('skin', [[headSkin, () => 0, H.faceUv]], S); eyes(); wear('sleeve', [[(v) => mn(arm(v) - 0.25, Y(v) - wristY - 0.1), folds(0.012, 0.003), H.flat(1), true], [pantsF(kneeY - 0.12), () => 0.012, H.flat(1), true]], sl);
  wear('leather', [[rv, even(0.35, 0.018), H.flat(0.8), true], [boots(kneeY - 0.05), shoe(0.012), H.flat(1), true]], L); wear('dark', [mask, [(v) => mn(fore(v) - 0.4, wristY + 0.15 - Y(v)), () => 0.007, H.flat(1.5), true], [(v) => { const q = Y(v) - 1.36 - hx(v) * 0.95; return [0.02 - q, 0.02 + q, 0.6 - arm(v)]; }, even(0.35, 0.027), H.flat(1.4), true]], Dk);
  put(sp(0.156, 22, 14, Math.PI / 2 + 0.85, TAU - 1.7, 0, Math.PI * 0.8), dark, this.head, 0, 0.005, 0.012, { s: [0.95, 1.1, 1.1] }); dark.side = THREE.DoubleSide; belt(leather); buckle(); put(bx(0.17, 0.38, 0.012), hanging(`tab_${kind}_${tc}`, tc, 0xd8b25a, null, 3), body, 0, 0.88, 0.2, { r: [-0.05, 0, 0] }); mkCape(0.44, 0.75, 0.06, -0.19);
};
{ const old = Fighter.prototype.buildOutfit; Fighter.prototype.buildOutfit = function (kit) { const k = this.outfit = OUTFIT[this.wids[0]] || 'knight'; return Human.has(k) ? this.buildHuman(kit, k) : old.call(this, kit); }; }
