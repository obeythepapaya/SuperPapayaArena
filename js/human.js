'use strict';
// The connected body: ONE skin over the fighter's joints (js/humandata.js), clothes cut out of that same skin and moved a little outward, so
// everything bends together. The joints are the ones every pose already turns (legs, knees, upper body, head, arms, elbows), plus hands and feet.
const Human = (() => {
  const D = HUMAN_DATA, J = D.joints, V = (a) => new THREE.Vector3(...a);
  const KINDS = new Set(['raider', 'knight', 'ranger', 'mage', 'rogue']); // who has the new body so far
  // where the joints sit in the game (before MODEL_S)
  const P = { hipX: 0.115, hipY: 1.03, thigh: 0.48, shin: 0.461, ankle: 0.089, shX: 0.243, shY: 1.585, shZ: -0.03, armA: 0.325, armW: 0.272, headY: 1.86, sink: 0.074 }; // (sink: how much lower the head sits than the scan had it. user, 2026-12-30: "the neck is so long")
  const grip = {}; // the middle of the fist, seen from the wrist
  // Longer legs and arms (user, 2026-12-30: legs a little longer than the average are liked best, the arms were 5% short): every pose stays as it is worked out; the whole figure is drawn LEGS larger, and what is above the belt,
  // with weapon and all, as much smaller again round the belt. So the feet stand where the pose puts them and the hands keep their grips. ARMS = the arms alone, hands and weapons keep their size. SIZE = how large the figure is drawn
  const LEGS = 1.06, ARMS = 1.06, SIZE = LEGS * 0.985;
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
  const lods = D.lods.map((txt, lod) => { const she = new DataView(Uint8Array.from(atob(HUMAN_SHE.lods[lod]), c => c.charCodeAt(0)).buffer); // (humanshe.js: how far each point goes to be the real woman of the set)
    const raw = Uint8Array.from(atob(txt), c => c.charCodeAt(0)), dv = new DataView(raw.buffer), n = dv.getUint32(0, true), t = dv.getUint32(4, true); let o = 8;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), ao = new Float32Array(n), si = [], sw = [], idx = new Array(t), r = [], main = [];
    for (let i = 0; i < n * 3; i++, o += 2) pos[i] = dv.getInt16(o, true) / 14000; for (let i = 0; i < n * 3; i++) nor[i] = dv.getInt8(o++) / 127; for (let i = 0; i < n; i++) ao[i] = raw[o++] / 255;
    for (let i = 0; i < n; i++, o += 4) si.push([...raw.subarray(o, o + 4)]); for (let i = 0; i < n; i++, o += 4) { const w = [...raw.subarray(o, o + 4)], s = w.reduce((a, b) => a + b) || 1; sw.push(w.map(x => x / s)); }
    if (o % 2) o++; for (let i = 0; i < t; i++, o += 2) idx[i] = dv.getUint16(o, true);
    // what lies between the neck and the point of the shoulder belongs to the chest: hung on the arm it was turned up beside the neck as soon as the arm went down, and everybody stood with the shoulders at the ears (seen with the arms down, 2026-12-30; dev/human/she.py does the same)
    { const iC = D.bones.indexOf('chest'); for (let i = 0; i < n; i++) { const x = Math.abs(pos[i * 3]), y = pos[i * 3 + 1]; if (y < 1.44 || x > 0.225) continue; const ss = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, k = 1 - (1 - ss((x - 0.115) / 0.11)) * ss((y - 1.44) / 0.10); let m = 0; for (let j = 0; j < 4; j++) if (D.bones[si[i][j]].startsWith('uarm') && sw[i][j]) { m += sw[i][j] * (1 - k); sw[i][j] *= k; } if (m <= 0) continue; let c = si[i].findIndex((b, j) => b === iC && sw[i][j]); if (c < 0) { c = sw[i].findIndex(v => !v); if (c < 0) c = sw[i].indexOf(Math.min(...sw[i])); si[i][c] = iC; } sw[i][c] += m; const t = sw[i].reduce((a, b) => a + b); sw[i] = sw[i].map(v => v / t); } }
    const p = new THREE.Vector3(), q = new THREE.Vector3(), w = {}; const L = { n, idx, v: [] };
    for (let i = 0; i < n; i++) {
      q.set(0, 0, 0); const part = {}; for (let k = 0; k < 4; k++) if (sw[i][k]) { p.fromArray(pos, i * 3).applyMatrix4(inv[si[i][k]]).applyMatrix4(rest[si[i][k]]); q.addScaledVector(p, sw[i][k]); const b = D.bones[si[i][k]].replace(/[LR]$/, ''); part[b] = (part[b] || 0) + sw[i][k]; }
      L.v.push({ p: [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], n: [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], ao: ao[i], w: si[i].map((b, k) => [b, sw[i][k]]).filter(x => x[1]), r: [q.x, q.y, q.z], part, she: [0, 2, 4].map(k => she.getInt16(i * 6 + k, true) / 14000) });
    }
    // the flanks belong to the chest: the scan hung them half on the upper arm, so with a raised arm the whole side of the trunk went out with it like a wing (seen in the T-pose, 2026-12-30). The skin stays where it is with the arms down
    { const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, c = D.bones.indexOf('chest'), lin = inv.map((m, b) => new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().multiplyMatrices(rest[b], m)).invert()), d = new THREE.Vector3();
      for (const v of L.v) { const u = v.w.find(x => D.bones[x[0]].startsWith('uarm')); if (!u || !(v.part.chest > 0.04) || v.part.farm) continue; const k = sm(1.57, 1.36, v.r[1]) * sm(0.250, 0.165, Math.abs(v.r[0])) * sm(0.98, 0.62, u[1]); if (k <= 0) continue; const g = u[1] * k * 0.8, q = v.w.find(x => x[0] === c); v.w = v.w.map(x => (x === u ? [x[0], x[1] - g] : x === q ? [x[0], x[1] + g] : x)); if (!q) { if (v.w.length > 3) continue; v.w.push([c, g]); }
        for (let t = 0; t < 4; t++) { const at = new THREE.Vector3(); for (const [b, w] of v.w) at.addScaledVector(p.set(...v.p).applyMatrix4(inv[b]).applyMatrix4(rest[b]), w); at.set(v.r[0] - at.x, v.r[1] - at.y, v.r[2] - at.z); for (const [b, w] of v.w) { d.copy(at).applyMatrix3(lin[b]); v.p = [v.p[0] + d.x * w, v.p[1] + d.y * w, v.p[2] + d.z * w]; } } } }
    return L;
  });
  // the forearm twists along its whole length, like a real one: two helper joints between the elbow and the wrist
  const TW = ['tw1L', 'tw2L', 'tw1R', 'tw2R'], nB = D.bones.length;
  for (const t of TW) { const i = D.bones.indexOf('farm' + t[3]); inv.push(inv[i]); rest.push(rest[i]); }
  for (const L of lods) for (const v of L.v) {
    const w = []; for (const [b, x] of v.w) { const n = D.bones[b]; if (!n.startsWith('farm')) { w.push([b, x]); continue; } const t = clamp((P.shY - P.armA - v.r[1]) / P.armW, 0, 1) * 2, k = nB + (n[4] === 'L' ? 0 : 2); if (t < 1) w.push([b, x * (1 - t)], [k, x * t]); else w.push([k, x * (2 - t)], [k + 1, x * (t - 1)]); }
    w.sort((a, b) => b[1] - a[1]); w.length = Math.min(4, w.length); const s = w.reduce((a, b) => a + b[1], 0); v.w = w.map(([b, x]) => [b, x / s]);
  }
  // at the belt the skin belongs to the hips alone, a hand's width higher to the chest: a turned chest or a lifted leg no longer drags the waist through belt and coat
  { const iH = D.bones.indexOf('hips'), iC = D.bones.indexOf('chest'), mine = new Set(['hips', 'chest', 'thighL', 'thighR']), up = (a, b, y) => { const t = clamp((y - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    for (const L of lods) for (const v of L.v) { const y = v.r[1], k = up(1.0, 1.08, y) * (1 - (window.OLDSPINE ? up(1.22, 1.34, y) : up(1.40, 1.48, y))); if (k <= 0) continue; const w = new Map(); let s = 0; for (const [b, x] of v.w) if (mine.has(D.bones[b])) { s += x * k; w.set(b, x * (1 - k)); } else w.set(b, x); const c = window.OLDSPINE ? up(1.11, 1.3, y) : up(1.05, 1.44, y);
      w.set(iH, (w.get(iH) || 0) + s * (1 - c)); w.set(iC, (w.get(iC) || 0) + s * c); const l = [...w].filter(q => q[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), t = l.reduce((a, q) => a + q[1], 0); v.w = l.map(([b, x]) => [b, x / t]); } }
  // the seat stays on the pelvis (user, 2026-12-31: "the butt is just weird looking"): the scan hung it and the waistband on the thigh, so with every raised leg the whole cheek was dragged down and blown up into a ball. Now only the skin below the cheek goes along with the leg, in front the fold runs softly from the groin to below the waistband.
  // [where the thigh has half of it, how far it runs out above and below], in front, at the side, behind. The skin lies where it lay while the legs hang straight
  if (!window.OLDSEAT) { const iH = D.bones.indexOf('hips'), T = { L: D.bones.indexOf('thighL'), R: D.bones.indexOf('thighR') }, F = [0.955, 0.055], S = [0.930, 0.075], B = [0.875, 0.080], ss = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, lin = inv.map((m, b) => new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().multiplyMatrices(rest[b], m)).invert()), p = new THREE.Vector3(), d = new THREE.Vector3();
    for (const L of lods) for (const v of L.v) { const [x, y, z] = v.r; if (y < 0.76 || y > 1.10 || (v.part.uarm || 0) + (v.part.farm || 0) + (v.part.hand || 0) > 0.01) continue; const has = v.w.filter(e => e[0] === iH || e[0] === T.L || e[0] === T.R), sum = has.reduce((a, e) => a + e[1], 0); if (sum < 0.01) continue;
      const sd = x > 0 ? 1 : -1, dx = (Math.abs(x) - P.hipX), l = Math.hypot(dx, z) || 1, nz = z / l, q = nz > 0 ? F : B, k = nz * nz, yc = lerp(S[0], q[0], k), h = lerp(S[1], q[1], k), mid = ss(Math.abs(x) / 0.062), was = has.reduce((a, e) => a + (e[0] === iH ? 0 : e[1]), 0) / sum, front = ss((nz + 0.35) / 1.10), th = lerp(ss((yc + h - y) / (2 * h)) * lerp(ss((0.90 - y) / 0.05), 1, mid), lerp(was, ss((1.075 - y) / 0.19), 0.75) * (1 - 0.8 * ss((y - 0.985) / 0.05)) * lerp(ss((0.90 - y) / 0.05), 1, ss(Math.abs(x) / 0.085)), front);
      const W = v.w.filter(e => !has.includes(e)); if (th < 0.999) W.push([iH, sum * (1 - th)]); if (th > 0.001) W.push([sd > 0 ? T.L : T.R, sum * th]); v.w = W.sort((a, b) => b[1] - a[1]).slice(0, 4);
      for (let t = 0; t < 4; t++) { const at = new THREE.Vector3(); for (const [b, w] of v.w) at.addScaledVector(p.set(...v.p).applyMatrix4(inv[b]).applyMatrix4(rest[b]), w); at.set(v.r[0] - at.x, v.r[1] - at.y, v.r[2] - at.z); for (const [b, w] of v.w) { d.copy(at).applyMatrix3(lin[b]); v.p = [v.p[0] + d.x * w, v.p[1] + d.y * w, v.p[2] + d.z * w]; } } } }
  const mix = (a, b, t) => { const l = (x, y) => x.map((v, i) => v + (y[i] - v) * t), w = new Map(); for (const [k, v] of a.w) w.set(k, v * (1 - t)); for (const [k, v] of b.w) w.set(k, (w.get(k) || 0) + v * t); const W = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), s = W.reduce((x, y) => x + y[1], 0);
    return { p: l(a.p, b.p), n: l(a.n, b.n), ao: a.ao + (b.ao - a.ao) * t, w: W.map(([k, v]) => [k, v / s]), r: l(a.r, b.r), part: t < 0.5 ? a.part : b.part }; };
  // Where two joints share the skin, half of it goes to the helper between them, which makes only half the turn (HELP below): shoulder, elbow, hip, knee, wrist and ankle stay round in every pose instead of caving in (user, 2026-12-30: "fix the joints to make it look natural", "the t pose feels odd")
  const HALF = (() => { const l = [], i = (n) => [...D.bones, ...TW].indexOf(n); ['L', 'R'].forEach((s, k) => [['uarm', 'farm'], ['thigh', 'shin'], ['chest', 'uarm'], ['hips', 'thigh'], ['tw2', 'hand'], ['shin', 'foot']].forEach(([a, b], j) => l.push([i(a === 'chest' || a === 'hips' ? a : a + s), i(b + s), nB + TW.length + k * 6 + j]))); return l; })();
  // ... and the upper arm turns around itself along its whole length, like a real one (user, 2026-12-31, on the bare body: "my arm is twisted like crazy"): the skin at the shoulder does not turn at all, half way down it turns by half, at the elbow all of it. Two more helpers for each arm, behind all others (ARM_AT)
  let ARM_AT = 0; const spread = (w, v) => { let q = w; for (const [n, k] of [['uarmL', 0], ['uarmR', 1]]) { const b = D.bones.indexOf(n), e = q.find(x => x[0] === b); if (!e || !ARM_AT) continue; const t = clamp((P.shY - v.r[1]) / P.armA, 0, 1), s = t * t * (3 - 2 * t) * 2, a = ARM_AT + k * 2; q = q.filter(x => x !== e); if (s < 1) q.push([a, e[1] * (1 - s)], [a + 1, e[1] * s]); else q.push([a + 1, e[1] * (2 - s)], [b, e[1] * (s - 1)]); } if (q === w) return w; q = q.filter(e => e[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = q.reduce((a, e) => a + e[1], 0); return q.map(e => [e[0], e[1] / s]); };
  const eased = (w) => { if (w.length < 2) return w; let q = w; for (const [a, b, h] of HALF) { const x = q.find(e => e[0] === a), y = q.find(e => e[0] === b); if (!x || !y) continue; const m = Math.min(x[1], y[1]); if (m < 0.02) continue; q = q.map(e => (e === x || e === y ? [e[0], e[1] - m] : e)); q.push([h, 2 * m]); } if (q === w) return w; q = q.filter(e => e[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = q.reduce((a, e) => a + e[1], 0); return q.map(e => [e[0], e[1] / s]); };
  // A piece of the skin: everywhere field(v) > 0, cut cleanly at 0, moved out by off(v); with a rim that closes the gap to the skin below
  function cut(L, field, off, uv, rim) {
    // (a field may give a list: every one of them must be > 0, and each is cut on its own, so a band thinner than the triangles stays whole)
    const pool = L.v.slice(), F = L.v.map(v => { const q = field(v); return Array.isArray(q) ? q : [q]; }), on = new Map(), P = [], N = [], C = [], U = [], SI = [], SW = [], I = [], map = new Map(), low = new Map(), mid = new Map(), nf = F[0].length;
    const push = (v, o) => { const l = Math.hypot(...v.n) || 1, d = o == null ? off(v, L) : o, k = P.length / 3; if (d.p) { P.push(...d.p); N.push(...d.n); } else for (let i = 0; i < 3; i++) { P.push(v.p[i] + v.n[i] / l * d); N.push(v.n[i] / l); } const c = lerp(0.5, 1, Math.pow(v.ao, 0.8)) * (d.c || 1); C.push(c, c, c); U.push(...uv(v)); const W4 = spread(eased(v.w), v); for (let i = 0; i < 4; i++) { SI.push(W4[i] ? W4[i][0] : 0); SW.push(W4[i] ? W4[i][1] : 0); } return k; };
    const at = (i) => { let k = map.get(i); if (k == null) map.set(i, k = push(pool[i])); return k; }, under = (i) => { let k = low.get(i); if (k == null) low.set(i, k = push(pool[i], -0.004)); return k; };
    // the edge of a piece has corners of its own: it faces along the limb, and is one plain color (the weave smeared across it looked like stripes)
    const edge = (...q) => { const p = (i, j) => P[q[i] * 3 + j], u = [0, 1, 2].map(j => p(1, j) - p(0, j)), w = [0, 1, 2].map(j => p(2, j) - p(0, j)), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); if (l < 1e-9) return; const k = P.length / 3;
      for (const i of q) { for (let j = 0; j < 3; j++) { P.push(P[i * 3 + j]); N.push(n[j] / l); C.push(C[i * 3 + j] * (rim === true ? 1.35 : rim)); } U.push(0.37, 0.41); for (let j = 0; j < 4; j++) { SI.push(SI[i * 4 + j]); SW.push(SW[i * 4 + j]); } } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const between = (a, b, k) => { const key = k + ':' + (a < b ? a + '_' + b : b + '_' + a); let m = mid.get(key); if (m == null) { const t = F[a][k] / (F[a][k] - F[b][k]); m = pool.length; pool.push(mix(pool[a], pool[b], t)); F.push(F[a].map((x, q) => (q === k ? 0 : x + (F[b][q] - x) * t))); const s = new Set([k]), A = on.get(a), B = on.get(b); if (A && B) for (const q of A) if (B.has(q)) s.add(q); on.set(m, s); mid.set(key, m); } return m; };
    for (let i = 0; i < L.idx.length; i += 3) {
      let poly = [L.idx[i], L.idx[i + 1], L.idx[i + 2]];
      for (let k = 0; k < nf && poly.length > 2; k++) { const ins = poly.map(q => F[q][k] > 0 || (on.has(q) && on.get(q).has(k))); if (ins.every(Boolean)) continue; const out = []; for (let q = 0; q < poly.length; q++) { const a = poly[q], b = poly[(q + 1) % poly.length], A = ins[q], B = ins[(q + 1) % poly.length]; if (A) out.push(a); if (A !== B) { const m = between(a, b, k); if (out[out.length - 1] !== m) out.push(m); } } if (out.length > 1 && out[0] === out[out.length - 1]) out.pop(); poly = out; }
      if (poly.length < 3) continue; for (let q = 1; q < poly.length - 1; q++) I.push(at(poly[0]), at(poly[q]), at(poly[q + 1]));
      if (rim) for (let q = 0; q < poly.length; q++) { const a = poly[q], b = poly[(q + 1) % poly.length], A = on.get(a), B = on.get(b); if (A && B) for (const k of A) if (B.has(k)) { edge(at(b), at(a), under(a), under(b)); break; } }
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
  // ---- the female body: the same skin on the same joints (so every pose, every piece of clothing and the shape that gets hit stay as they are), given another build.
  // Where a cut runs is still asked of the plain body (v.r); only where the skin lies changes.
  const along = (l, y) => { let i = 0; while (i < l.length - 2 && l[i + 1][0] < y) i++; const a = l[i], b = l[i + 1]; return lerp(a[1], b[1], smooth01((y - a[0]) / (b[0] - a[0]))); };
  const FEM = {
    x: [[0.8, 1.01], [0.93, 1.09], [1.02, 1.07], [1.11, 0.83], [1.2, 0.63], [1.29, 0.65], [1.42, 0.73], [1.55, 0.74], [1.66, 0.70], [1.735, 0.76], [1.79, 0.87], [1.87, 0.94], [2.0, 0.95]],
    z: [[0.85, 0.92], [0.97, 0.95], [1.06, 0.90], [1.2, 0.72], [1.32, 0.74], [1.5, 0.76], [1.66, 0.74], [1.75, 0.92], [1.86, 0.96], [2.0, 0.96]],
    leg: [[0.1, 0.86], [0.2, 0.75], [0.38, 0.82], [0.55, 0.77], [0.75, 0.88], [0.95, 0.99]], arm: [[1.0, 0.80], [1.05, 0.68], [1.2, 0.66], [1.28, 0.65], [1.45, 0.60], [1.6, 0.65]] // (wide hips, small waist, strong legs, fuller chest: the user's own build, 2026-12-30; slimmer all over, then narrower shoulders, neck and waist: "Increase features that make female look more female", user, 2026-12-30)
  };
  // muscles (user, 2026-12-30: "able bodies, and peak physique but not too drastic"): shoulders, chest, back, arms, thighs and calves come out a little, k = how much. All joints straight, arms down
  function muscle(v, k, kl) { const [x, y, z] = v.r, s = x > 0 ? 1 : -1, ax = Math.abs(x), w = v.part, aw = clamp((w.uarm || 0) + (w.farm || 0), 0, 1), lw = clamp((w.thigh || 0) + (w.shin || 0), 0, 1), tw = clamp(1 - aw - lw - (w.head || 0) - (w.hand || 0) - (w.foot || 0), 0, 1), g = (a, b) => Math.exp(-a * a - b * b), f = smooth01((z + 0.01) / 0.06), b = 1 - smooth01((z + 0.06) / 0.06); let X = 0, Y = 0, Z = 0;
    if (tw > 0) { Z += tw * k * f * ((kl > 0.9 ? -0.015 : 0) * g((ax - 0.085) / 0.045, (y - 1.412) / 0.034) + 0.011 * g((ax - 0.085) / 0.065, (y - 1.470) / 0.050) - 0.003 * g((ax - 0.07) / 0.07, (y - 1.362) / 0.020) - 0.004 * g(ax / 0.014, (y - 1.42) / 0.06) + 0.004 * g((ax - 0.035) / 0.028, (y - 1.20) / 0.11));
      Z -= tw * k * b * (0.004 * g((ax - 0.075) / 0.05, (y - 1.46) / 0.07) - 0.006 * g(ax / 0.016, (y - 1.30) / 0.16) + 0.005 * g((ax - 0.045) / 0.025, (y - 1.17) / 0.09)); X += s * tw * k * 0.004 * g((ax - 0.17) / 0.06, (y - 1.40) / 0.075); { const h = Math.exp(-Math.pow((y - 1.48) / 0.12, 2)); Z -= tw * Math.min(0, z) * 0.20 * h; X -= tw * x * 0.085 * h; } Y += k * 0.015 * tw * Math.exp(-Math.pow((ax - 0.120) / 0.066, 2)) * smooth01((y - 1.535) / 0.05); } // (chest, stomach; back, spine, lower back; the wings of the back; from the neck to the shoulder)
    if (aw > 0) { const cx = s * P.shX, cz = P.shZ, dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1, nx = dx / l, nz = dz / l, out = nx * s, r = aw * k * (0.012 * Math.exp(-Math.pow((y - 1.515) / 0.055, 2)) * (0.75 + 0.05 * Math.max(0, out)) + 0.011 * Math.exp(-Math.pow((y - 1.395) / 0.050, 2)) * Math.max(0, nz) + 0.011 * Math.exp(-Math.pow((y - 1.425) / 0.058, 2)) * Math.max(0, -nz) + 0.008 * Math.exp(-Math.pow((y - 1.195) / 0.042, 2)) * (0.5 + 0.5 * Math.abs(out))); X += nx * r; Z += nz * r; Y += aw * k * 0.004 * Math.exp(-Math.pow((y - 1.60) / 0.03, 2)); }
    if (lw > 0 || y < 1.02) { const q = Math.max(lw, tw * smooth01((1.02 - y) / 0.10)), cx = s * P.hipX, dx = x - cx, l = Math.hypot(dx, z) || 1, nx = dx / l, nz = z / l, out = nx * s, r = q * kl * (0.012 * Math.exp(-Math.pow((y - 0.79) / 0.095, 2)) * Math.max(0, nz * 0.8 + out * 0.5) + 0.007 * Math.exp(-Math.pow((y - 0.635) / 0.032, 2)) * Math.max(0, nz * 0.8 - out * 0.6) + 0.009 * Math.exp(-Math.pow((y - 0.77) / 0.085, 2)) * Math.max(0, -nz) + 0.013 * Math.exp(-Math.pow((y - 0.375) / 0.062, 2)) * Math.max(0, -nz * 0.9 + 0.25 * Math.abs(out)) + 0.004 * Math.exp(-Math.pow((y - 0.34) / 0.08, 2)) * Math.max(0, nz)); X += nx * r; Z += nz * r; Z -= tw * kl * b * 0.007 * g((ax - 0.085) / 0.055, (y - 0.965) / 0.055); }
    return [X, Y, Z]; }
  // ---- set right by the measures of real people (user, 2026-12-30: "the proportions of the chest, breast and legs are far off. Please look at human average distances. This is for both genders"):
  // averages of 1986 women and 4082 men (ANSUR II, NATICK/TR-15/007), in percent of the height; dev/anthro.code measures ours the same way. The models of the set are too wide and too flat, with thin lower legs.
  // x, z: width and depth of the trunk by height, leg, arm: thickness, bust: how far the breast comes down
  const REAL = {
    // and from the average toward what people like to see (user, 2026-12-30: "people like cool looking people. Instead look at people preference measurements ... What a guy would want for a girl and what girl wants for a guy"):
    // Crossley, Cornelissen, Tovee 2012 (PLoS ONE): his ideal of her: waist 0.73 of the hips, 0.69 of the bust, slim; her ideal of him: waist 0.86 of the hips, 0.77 of the chest, fit; wide shoulders over the waist. Fighters: firm, not thin
    1: { x: [[0.80, 0.95], [0.95, 0.94], [1.05, 0.96], [1.16, 0.985], [1.26, 1.00], [1.36, 0.96], [1.44, 0.94], [1.54, 0.94], [1.64, 1.0], [2.0, 1.0]], z: [[0.80, 1.06], [0.94, 1.12], [1.06, 1.03], [1.16, 0.96], [1.26, 0.97], [1.34, 1.02], [1.42, 1.11], [1.55, 1.02], [1.66, 1.0], [2.0, 1.0]], leg: [[0.06, 1.0], [0.12, 0.99], [0.22, 1.0], [0.37, 1.06], [0.52, 0.99], [0.66, 1.0], [0.86, 0.98]], arm: [[1.0, 0.98], [1.05, 0.96], [1.2, 0.95], [1.35, 0.94], [1.50, 0.90], [1.62, 0.92]], bust: -0.070, round: [0.083, 1.462, 0.122, 0.0716, 0.0762, 0.109], seat: [0.086, 0.925, -0.066, 0.092, 0.150, 0.094], less: [0.25, 0.25] }, // (user, 2026-12-30, from the numbered pictures: "do 2" = a quarter less, chest and seat)
    2: { x: [[0.80, 0.93], [0.95, 0.91], [1.05, 0.94], [1.16, 0.965], [1.26, 1.00], [1.36, 0.99], [1.44, 0.96], [1.54, 0.95], [1.64, 1.0], [2.0, 1.0]], z: [[0.80, 1.05], [0.94, 1.08], [1.06, 1.02], [1.16, 0.99], [1.26, 1.01], [1.34, 1.03], [1.42, 1.09], [1.55, 1.04], [1.66, 1.0], [2.0, 1.0]], leg: [[0.06, 1.0], [0.13, 1.08], [0.25, 1.06], [0.38, 1.12], [0.52, 1.04], [0.66, 1.06], [0.86, 1.02]], arm: [[1.0, 1.0], [1.06, 1.0], [1.18, 1.06], [1.28, 1.0], [1.40, 1.07], [1.52, 1.0], [1.62, 0.96]], bust: 0 } };
  // how far a point of the breast lies higher than in the scan (what is cut at a height has to know)
  const rise = (v, fem) => { if (fem) return herUp(v.r[1]); const R = REAL[2]; return R.bust ? -R.bust * smooth01((v.r[2] - 0.03) / 0.06) * Math.exp(-Math.pow((v.r[1] - 1.42) / 0.085, 2)) : 0; };
  const run = new Map(), flow = (l, y) => { let f = run.get(l); if (!f) run.set(l, f = pch(l)); return f(y); };
  function real(v, d, R) { const x = v.r[0] + d[0], y = v.r[1] + d[1], z = v.r[2] + d[2], s = x > 0 ? 1 : -1, w = v.part, aw = clamp((w.uarm || 0) + (w.farm || 0) + (w.hand || 0), 0, 1), lw = clamp((w.thigh || 0) + (w.shin || 0) + (w.foot || 0), 0, 1), hd = w.head || 0;
    let X = x * flow(R.x, y), Z = z * flow(R.z, y), Yy = y; if (R.bust) { const b = smooth01((z - 0.03) / 0.06) * (1 - aw); Yy -= R.bust * b * Math.exp(-Math.pow((y - 1.42) / 0.085, 2)); }
    if (R.round) { // two round forms with a dip between them (user, 2026-12-30: "I still don't really see any fullness": pushed forward it had only become pointed, and the middle stood as far out as the breast)
      const [cx, cy, cz, rx, ry, rz] = R.round, fr = smooth01((z - 0.03) / 0.05) * (1 - aw), dy = Yy - cy, u = (Math.abs(X) - cx) / rx, v2 = dy / (dy > 0 ? ry * 1.12 : ry), q = 1 - u * u - v2 * v2, dip = Math.exp(-Math.pow(X / 0.024, 2) - Math.pow(dy / 0.075, 2)); Z -= fr * 0.030 * dip;
      if (q > 0) { const b = cz - 0.055 * smooth01((dy - 0.042) / 0.052) + rz * Math.sqrt(q), /* (it runs out into the chest at the top, without a step) */ h = clamp(0.5 + (b - Z) / 0.028, 0, 1); Z = lerp(Z, lerp(Z, b, h) + 0.014 * h * (1 - h), fr); } }
    if (lw > 0) { const q = (w.foot || 0) > 0.6 ? 1 : flow(R.leg, y), c = s * P.hipX, u = smooth01((y - 0.74) / 0.14), cz = -0.012 * smooth01((0.62 - y) / 0.3); X = lerp(X, c + (x - c) * q * (1 - 0.05 * u), lw); Z = lerp(Z, lerp(cz + (z - cz) * q, z * flow(R.z, y), u), lw); }
    if (aw > 0) { const q = (w.hand || 0) > 0.5 ? 1 : flow(R.arm, y), c = s * P.shX; X = lerp(X, c + (x - c) * q, aw); Z = lerp(Z, P.shZ + (z - P.shZ) * q, aw); }
    { const g = lerp(1 / LEGS, 1, smooth01((y - 1.02) / 0.30)), c = s * P.hipX; if (!((w.foot || 0) > 0.6)) { X = lerp(X * g, c + (X - c) * g, lw); Z *= g; } } // (longer, not thicker)
    if (R.seat) { const [cx, cy, cz, rx, ry, rz] = R.seat, fr = smooth01((-z - 0.015) / 0.05) * (1 - aw), dy = Yy - cy, u = (Math.abs(X) - cx) / rx, v2 = dy / (dy > 0 ? ry * 1.25 : ry), q = 1 - u * u - v2 * v2; if (q > 0) { const b = cz + 0.045 * smooth01((Math.abs(dy) - ry * 0.55) / (ry * 0.6)) - rz * Math.sqrt(q), h = clamp(0.5 + (Z - b) / 0.030, 0, 1); Z = lerp(Z, lerp(Z, b, h) - 0.015 * h * (1 - h), fr); } } // (rounded behind, the same way)
    if (R.less) { // chest and seat stand out this much less than built: what is beyond the plain line of the trunk is taken back by a share
      const [kb, ks] = R.less, el = (a, b) => a * Math.sqrt(Math.max(0, 1 - (X / b) * (X / b)));
      if (Z > 0.03 && kb) { const m = smooth01((Yy - 1.32) / 0.06) * (1 - smooth01((Yy - 1.50) / 0.09)) * (1 - aw), o = Z - el(0.180, 0.205); if (o > 0) Z -= kb * o * m; }
      if (Z < -0.02 && ks) { const m = smooth01((Yy - 0.79) / 0.07) * (1 - smooth01((Yy - 1.05) / 0.08)) * (1 - aw), o = -Z - el(0.100, 0.215); if (o > 0) Z += ks * o * m; } }
    return [lerp(X, x, hd) - v.r[0], lerp(Yy, y, hd) - v.r[1], lerp(Z, z, hd) - v.r[2]]; }
  // Since 2026-12-30 her body is the real female body of the set, not his squeezed by the numbers above (user: "The main body is still messed up. It looks very off to a normal human"); only the face still comes from here
  // ---- her shape (user, 2026-12-31: "the base model ... looks cheap ... basically the curves need to look natural and not deformed", then a picture: "body type like this" = tall, slender, trained, long legs, a clear and rather high waist, softly flared hips). The body of the scan as it is, only drawn slimmer along curves that run through (pch): the tables before (along) came to a stand at every number, which made dents, and balls set on chest and seat made them pointed. Measured with dev/bodymeasure.code, tried with dev/bodylab
  const pch = (l) => { const n = l.length, h = [], s = [], m = []; for (let i = 0; i < n - 1; i++) { h[i] = l[i + 1][0] - l[i][0]; s[i] = (l[i + 1][1] - l[i][1]) / h[i]; } m[0] = 0; m[n - 1] = 0; for (let i = 1; i < n - 1; i++) m[i] = s[i - 1] * s[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / s[i - 1] + (h[i] + 2 * h[i - 1]) / s[i]); return (y) => { if (y <= l[0][0]) return l[0][1]; if (y >= l[n - 1][0]) return l[n - 1][1]; let i = 0; while (y > l[i + 1][0]) i++; const t = (y - l[i][0]) / h[i], a = t * t, b = a * t; return (2 * b - 3 * a + 1) * l[i][1] + (b - 2 * a + t) * h[i] * m[i] + (3 * a - 2 * b) * l[i + 1][1] + (b - a) * h[i] * m[i + 1]; }; };
  const st = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * t * (t * (6 * t - 15) + 10); }, G2 = (x, s) => Math.exp(-(x / s) * (x / s));
  const HER = {
    up: 0.034, // the crotch, the hips and the waist sit this much higher: longer legs
    x: pch([[0.78, 0.88], [0.88, 0.95], [0.96, 0.965], [1.04, 0.925], [1.12, 0.90], [1.24, 0.91], [1.34, 0.915], [1.46, 0.915], [1.58, 0.93], [1.68, 0.95], [1.74, 1]]),
    z: pch([[0.78, 0.88], [0.94, 0.95], [1.06, 0.90], [1.16, 0.85], [1.26, 0.87], [1.38, 0.915], [1.50, 0.93], [1.62, 0.95], [1.74, 1]]),
    cz: pch([[0.78, 0.018], [0.94, -0.013], [1.02, -0.008], [1.10, 0.036], [1.18, 0.062], [1.28, 0.070], [1.36, 0.066], [1.46, 0.052], [1.58, 0.013], [1.68, 0.0]]),
    lx: pch([[0.10, 0.117], [0.26, 0.133], [0.38, 0.131], [0.50, 0.130], [0.62, 0.120], [0.78, 0.127], [0.90, 0.114]]), lz: pch([[0.10, 0.0], [0.18, -0.017], [0.30, -0.030], [0.40, -0.027], [0.52, -0.006], [0.62, 0.004], [0.78, 0.018], [0.90, 0.005]]),
    /* (arms and legs 15% fuller, the waist 5%: user, 2026-12-31, "the girl looks a little to slim") */ leg: pch([[0.07, 0.96], [0.13, 0.92], [0.20, 0.94], [0.36, 0.97], [0.46, 0.95], [0.56, 0.95], [0.64, 1.00], [0.72, 1.05], [0.82, 1.055], [0.92, 1.00]]), calf: 0.004,
    arm: pch([[0.98, 0.94], [1.04, 0.92], [1.18, 0.97], [1.27, 0.97], [1.40, 0.965], [1.52, 0.97], [1.62, 0.97]]),
    edge: pch([[0.80, 0.196], [0.86, 0.198], [0.90, 0.200], [0.94, 0.204], [0.98, 0.200], [1.02, 0.191], [1.06, 0.180], [1.10, 0.158], [1.14, 0.150], [1.18, 0.139]]), out: pch([[0.80, 0.193], [0.86, 0.200], [0.92, 0.203], [0.97, 0.201], [1.02, 0.192], [1.06, 0.179], [1.10, 0.166], [1.14, 0.154], [1.18, 0.145]]),
    belly: 0.016, bust: 0.012, seat: 0.006
  };
  const herUp = (y) => HER.up * st(0.62, 0.90, y) * (1 - st(1.16, 1.46, y));
  const WAISTLINE = -0.12; // (23.3 inches at 5'8", chosen by the user from five: "lets try 1", 2026-12-31; number 2 was -0.06)
  const h0 = (v) => v.part.head || 0, BACK_OUT = pch([[1.03, 0], [1.10, 0.0065], [1.16, 0.0215], [1.22, 0.0355], [1.28, 0.0380], [1.34, 0.0280], [1.40, 0.0165], [1.46, 0.0080], [1.53, 0]]);
  function herForm(v, d) {
    const w = v.part, x = v.r[0] + d[0], y = v.r[1] + d[1], z = v.r[2] + d[2], s = x > 0 ? 1 : -1, aw = clamp((w.uarm || 0) + (w.farm || 0) + (w.hand || 0), 0, 1), hand = w.hand || 0, foot = w.foot || 0, ax = Math.abs(x);
    // trunk
    const cz = HER.cz(y), f = st(-0.02, 0.10, z - cz), b = st(-0.02, 0.10, cz - z); let X = x * HER.x(y), Z = cz + (z - cz) * HER.z(y), Y = y;
    Z -= HER.belly * f * G2(y - 1.12, 0.075) * G2(ax, 0.12); Z += HER.bust * f * G2(ax - 0.080, 0.055) * G2(y - 1.44, y < 1.44 ? 0.045 : 0.075); Z -= HER.seat * b * G2(ax - 0.085, 0.06) * G2(y - 0.97, 0.07);
    { const o = HER.out(y), a = Math.abs(X), k = st(0.055, 0.15, a) * (1 - aw) * st(0.80, 0.90, y) * (1 - st(1.10, 1.17, y)), e = HER.edge(y); X = s * lerp(a, a * o / e, k); }
    // legs, each about its own middle
    const L = 1 - st(0.80, 0.98, y), q = HER.leg(y), c = s * HER.lx(y), lz = HER.lz(y); X = lerp(X, c + (x - c) * q, L); Z = lerp(Z, lz + (z - lz) * q, L);
    Y += herUp(y);
    // arms, each about its bone
    if (aw > 0) { const k = hand > 0.5 ? 0.95 : HER.arm(y), ac = s * P.shX, az = P.shZ + 0.004; X = lerp(X, ac + (x - ac) * k, aw); Z = lerp(Z, az + (z - az) * k, aw); Y = lerp(Y, y, aw); }
    if (foot > 0.5) { X = x; Y = y; Z = z; }
    // (how wide the waist is, against the shape above: 0 = as it is, -0.05 = 5% slimmer. To choose from: dev/waists.code)
    { const k = (window.WAIST ?? WAISTLINE) * Math.exp(-Math.pow((Y - 1.235) / 0.115, 2)) * (1 - aw) * (1 - L); if (k) { X *= 1 + k; Z = cz + (Z - cz) * (1 + k * 0.85); } }
    // the small of her back: it caved in by 3.5 inches between shoulder blades and seat, twice what a back does (his: 1.6), and the chest looked like a block set on the hips (user, 2026-12-31, with pictures: "something here looks off", "that doesnt look natural"). The back comes out to an even curve, the belly goes a third of the way with it, so the waist stays slim
    if (!window.OLDBACK && aw < 1 && h0(v) < 1) Z -= BACK_OUT(Y) * lerp(0.34, 1, st(-0.05, 0.09, cz - z)) * (1 - aw) * (1 - L);
    const h = w.head || 0; return [lerp(X, x, h) - v.r[0], lerp(Y, y, h) - v.r[1], lerp(Z, z, h) - v.r[2]];
  }
  const herShape = (v) => (window.BODYLAB ? window.BODYLAB(v, v.she) : herForm(v, v.she)); // (BODYLAB: dev/bodylab.code tries other shapes)
  function femme(v) { const h = smooth01(((v.part.head || 0) - 0.35) / 0.4); if (h <= 0) return herShape(v); const o = femmeOld(v); return herShape(v).map((q, i) => lerp(q, o[i], h)); }
  function femmeOld(v) { // -> how far this point moves, all joints straight
    const [x, y, z] = v.r, s = x > 0 ? 1 : -1, w = v.part, aw = clamp((w.uarm || 0) + (w.farm || 0) + (w.hand || 0), 0, 1), lw = clamp((w.thigh || 0) + (w.shin || 0) + (w.foot || 0), 0, 1), hd = w.head || 0;
    let X = x * along(FEM.x, y), Z = 0.0 + z * along(FEM.z, y), Yy = y;
    const k = y - 1.47, bx = (Math.abs(x) - 0.082) / 0.062, bust = Math.exp(-bx * bx * 0.9 - (k > 0 ? k * k / 0.0052 : k * k / 0.0027)) * smooth01((z - 0.01) / 0.09) * (1 - aw); Z += bust * 0.058; X += s * bust * 0.005; Yy -= bust * 0.006;
    Z -= smooth01((-z - 0.01) / 0.08) * Math.exp(-Math.pow((y - 0.96) / 0.075, 2)) * 0.014 * Math.exp(-Math.pow((Math.abs(x) - 0.09) / 0.07, 2)); // seat
    if (hd > 0.4) { const u = y - P.headY, f = smooth01((z - 0.03) / 0.06); // face: softer jaw and brow, smaller nose
      X *= 1 - 0.085 * smooth01((-0.055 - u) / 0.06); X *= 1 - 0.14 * smooth01((0.026 - Math.abs(x)) / 0.012) * Math.exp(-Math.pow((u + 0.036) / 0.018, 2)) * f; Yy += smooth01((-0.075 - u) / 0.05) * 0.009 * f; Z -= f * (0.0055 * Math.exp(-Math.pow((u - 0.034) / 0.016, 2)) - 0.0012 * smooth01((0.014 - Math.abs(x)) / 0.01) * Math.exp(-Math.pow((u + 0.026) / 0.022, 2)) + 0.0045 * Math.exp(-Math.pow((u + 0.064) / 0.02, 2)) * smooth01((0.05 - Math.abs(x)) / 0.03)); Yy += f * (0.0055 * Math.exp(-Math.pow((u + 0.08) / 0.02, 2)) * smooth01((0.066 - Math.abs(x)) / 0.045) + 0.0015 * Math.exp(-Math.pow((u + 0.042) / 0.012, 2)) * smooth01((0.022 - Math.abs(x)) / 0.01)); Z += f * 0.0035 * Math.exp(-Math.pow((u + 0.08) / 0.012, 2)) * smooth01((0.034 - Math.abs(x)) / 0.02);
      const e = Math.exp(-(Math.pow((Math.abs(x) - 0.039) / 0.03, 2) + Math.pow((u - 0.005) / 0.017, 2)) * 0.9) * smooth01(z / 0.05), t = 1 - Math.min(1, e * 1.35); X = lerp(x, X, t); Yy = lerp(y, Yy, t); Z = lerp(z, Z, t); } // (the lids stay on the eyes)
    if (lw > 0) { const q = along(FEM.leg, y), c = s * P.hipX; X = lerp(X, c + (x - c) * q + s * 0.006 * smooth01((y - 0.6) / 0.3), lw); Z = lerp(Z, z * q, lw * 0.8); }
    if (aw > 0) { const q = w.hand > 0.6 ? 0.84 : along(FEM.arm, y), c = s * P.shX; X = lerp(X, s * (P.shX - 0.016 * smooth01((y - 1.3) / 0.25)) + (x - c) * q, aw); Z = lerp(Z, P.shZ + (z - P.shZ) * q, aw); if (w.hand > 0.3) { X = lerp(X, x, w.hand); Z = lerp(Z, z, w.hand); } }
    const u = muscle(v, 0.55, 0.85); return [X - x + u[0], Yy - y + u[1], Z - z + u[2]];
  }
  const lin = back.map(m => new THREE.Matrix3().setFromMatrix4(m)), backAll = (i) => lin[i];
  const normals = (L, key) => { const N = L.v.map(() => [0, 0, 0]), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let i = 0; i < L.idx.length; i += 3) { const [p, q, r] = [0, 1, 2].map(j => L.v[L.idx[i + j]][key]); a.fromArray(q).sub(c.fromArray(p)); b.fromArray(r).sub(c); a.cross(b); for (let j = 0; j < 3; j++) { const n = N[L.idx[i + j]]; n[0] += a.x; n[1] += a.y; n[2] += a.z; } } return N.map(n => { const l = Math.hypot(...n) || 1; return n.map(x => x / l); }); };
  // cheeks, temples and forehead are smoothed: no bones and folds showing through. Eyes, nose and mouth keep their shape. (M: point -> its place)
  function calm(L, M) {
    const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    const near = L.v.map(() => new Set()); for (let i = 0; i < L.idx.length; i += 3) for (let j = 0; j < 3; j++) { near[L.idx[i + j]].add(L.idx[i + (j + 1) % 3]); near[L.idx[i + j]].add(L.idx[i + (j + 2) % 3]); }
    const soft = L.soft || L.v.map(v => { if (!M.has(v) || v.part.head < 0.8) return 0; const [x, y, z] = v.r, u = y - P.headY, ax = Math.abs(x), e = Math.hypot((ax - 0.039) / 0.03, (u - 0.004) / (u < 0.004 ? 0.0135 : 0.021)), n = Math.hypot(ax / 0.02, (u + 0.018) / 0.036), m = Math.hypot(ax / 0.0235, (u + 0.082) / 0.015), ear = sm((z - 0.012) / 0.02); return 0.6 * ear * sm((e - 1) / 0.3) * sm((n - 1) / 0.5) * sm((m - 0.85) / 0.35) * sm((0.12 + u) / 0.02); });
    L.soft = soft; for (let t = 0; t < (L.v.length > 3000 ? 22 : 7); t++) { const N = L.v.map((v, i) => { if (!soft[i] || !near[i].size) return null; const a = [0, 0, 0]; let c = 0; for (const j of near[i]) { const o = M.get(L.v[j]); if (o) { c++; for (let k = 0; k < 3; k++) a[k] += o[k]; } } const o = M.get(v); return c ? o.map((p, k) => p + (a[k] / c - p) * soft[i]) : null; }); N.forEach((n, i) => { if (n) M.set(L.v[i], n); }); }
  }
  // ---- the head is cut in bolder shapes, to go with the painted helmets and shoulders: larger eyes, full round cheeks, a soft brow, a small nose, a clear jaw
  const EYE = 1.38, EYEZ = 0.0045; // how much larger, how much deeper
  for (const L of lods) {
    const n0 = normals(L, 'p'), d = new THREE.Vector3(), q = new THREE.Vector3(), M = new Map(), sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, bell = (a, m, w) => Math.exp(-Math.pow((a - m) / w, 2));
    for (const v of L.v) {
      const h = v.part.head || 0; if (h < 0.4) continue; const [x, y, z] = v.r, u = y - P.headY, ax = Math.abs(x), s = x < 0 ? -1 : 1, f = sm((z - 0.02) / 0.06); let X = 0, Yy = 0, Z = 0;
      Z += f * (0.0035 * bell(u, 0.031, 0.012) * sm((0.066 - ax) / 0.02) + 0.0015 * bell(ax, 0, 0.012) * bell(u, -0.02, 0.024) + 0.005 * bell(u, -0.106, 0.018) * bell(ax, 0, 0.03) + 0.0065 * bell(ax, 0.047, 0.02) * bell(u, -0.046, 0.024) + 0.0025 * bell(ax, 0, 0.022) * bell(u, -0.083, 0.01)); // brow, nose, chin, cheeks, lips
      X += s * (f * -0.0022 * bell(ax, 0.016, 0.008) * bell(u, -0.04, 0.014) + 0.0075 * bell(u, -0.056, 0.03) * sm((ax - 0.03) / 0.035) * sm((z + 0.02) / 0.05) + 0.004 * bell(u, 0.03, 0.024) * sm((ax - 0.05) / 0.02) * sm((z + 0.01) / 0.05) + 0.004 * sm((-0.06 - u) / 0.04) * sm((ax - 0.02) / 0.04) * sm((z + 0.03) / 0.05)); // nostrils, cheeks, temples, jaw
      Yy += f * (0.0012 * bell(ax, 0.028, 0.014) * bell(u, -0.08, 0.014) + 0.05 * Math.max(0, -0.045 - u)); // the corners of the mouth up, a shorter lower face
      Z -= f * 0.003 * bell(u, -0.018, 0.006) * bell(ax, 0.039, 0.02); // (no bags under the eyes)
      Z -= f * 0.0035 * bell(u, -0.066, 0.022) * sm((0.05 - ax) / 0.03); // (the mouth less far out than the nose)
      for (const e of D.eyes) { const dx = x - e[0], dy = y - e[1], dz = z - (e[2] - 0.035), r = Math.hypot(dx, dy, dz), k = (EYE - 1) * (1 - sm((r - 0.019) / 0.034)); if (k > 0) { const o = 1 - k / (EYE - 1); X = X * o + dx * k; Yy = Yy * o + dy * k; Z = Z * o + dz * k - EYEZ * (1 - sm((r - 0.02) / 0.03)); } }
      M.set(v, [x + X, y + Yy, z + Z]);
    }
    calm(L, M);
    for (const v of L.v) v.s = M.get(v);
    for (const v of L.v) {
      const o = M.get(v); if (!o) continue; const X = o[0] - v.r[0], Yy = o[1] - v.r[1], Z = o[2] - v.r[2], h = v.part.head;
      const k = sm((h - 0.4) / 0.4); q.set(0, 0, 0); for (const [b, w] of v.w) { d.set(X * k, Yy * k, Z * k).applyMatrix3(backAll(b)); q.addScaledVector(d, w); } v.p = [v.p[0] + q.x, v.p[1] + q.y, v.p[2] + q.z];
    }
    const n1 = normals(L, 'p'); L.v.forEach((v, i) => { if ((v.part.head || 0) < 0.4) return; const s = Math.min(1, L.soft[i] * 1.9), n = v.n.map((x, j) => lerp(x + n1[i][j] - n0[i][j], n1[i][j], s)), l = Math.hypot(...n) || 1; v.n = n.map(x => x / l); });
  }
  // a finer skin: every edge of the near model that is longer than `len` gets a point in its middle, set on the curve that the two normals ask for (PN triangles), so outlines are round close up. Not in the head (its own mesh) and not in the fingers
  function finer(L, len) {
    const V = L.v.slice(), I = [], E = new Map(), n0 = V.length; const mid = (a, b) => { const k = a < b ? a * 70000 + b : b * 70000 + a, had = E.get(k); if (had !== undefined) return had; const A = V[a], B = V[b]; let i = -1;
      if ((A.part.head || 0) < 0.4 && (B.part.head || 0) < 0.4) { const e = [0, 1, 2].map(j => B.p[j] - A.p[j]); if (Math.hypot(...e) > len) { const wa = e[0] * A.n[0] + e[1] * A.n[1] + e[2] * A.n[2], wb = -(e[0] * B.n[0] + e[1] * B.n[1] + e[2] * B.n[2]), mix = (x, y) => x.map((q, j) => (q + y[j]) / 2), n = mix(A.n, B.n), l = Math.hypot(...n) || 1, W = new Map(); for (const [b1, w] of A.w) W.set(b1, (W.get(b1) || 0) + w / 2); for (const [b1, w] of B.w) W.set(b1, (W.get(b1) || 0) + w / 2);
        let w = [...W].sort((x, y) => y[1] - x[1]).slice(0, 4); const sum = w.reduce((x, y) => x + y[1], 0); w = w.map(([b1, q]) => [b1, q / sum]); const part = {}; for (const Q of [A, B]) for (const N in Q.part) part[N] = (part[N] || 0) + Q.part[N] / 2;
        const off = [0, 1, 2].map(j => -(wa * A.n[j] + wb * B.n[j]) / 8), m = Math.hypot(...off), lim = m > len * 0.35 ? len * 0.35 / m : 1; i = V.length; V.push({ p: mix(A.p, B.p).map((q, j) => q + off[j] * lim), n: n.map(q => q / l), ao: (A.ao + B.ao) / 2, w, r: mix(A.r, B.r), part, she: mix(A.she, B.she), s: A.s && B.s ? mix(A.s, B.s) : undefined }); } } E.set(k, i); return i; };
    for (let t = 0; t < L.idx.length; t += 3) { const q = [L.idx[t], L.idx[t + 1], L.idx[t + 2]], m = [mid(q[0], q[1]), mid(q[1], q[2]), mid(q[2], q[0])], c = m.filter(x => x >= 0).length;
      if (!c) I.push(...q); else if (c === 3) I.push(q[0], m[0], m[2], m[0], q[1], m[1], m[2], m[1], q[2], m[0], m[1], m[2]); else if (c === 1) { const s = m.findIndex(x => x >= 0), a = q[s], b = q[(s + 1) % 3], d = q[(s + 2) % 3]; I.push(a, m[s], d, m[s], b, d); } else { const s = m.findIndex(x => x < 0), a = q[s], b = q[(s + 1) % 3], d = q[(s + 2) % 3], mb = m[(s + 1) % 3], md = m[(s + 2) % 3]; /* (the edge a-b stays whole) */ I.push(mb, d, md, a, b, mb, a, mb, md); } }
    return { ...L, v: V, idx: I, n: V.length };
  }
  const skinned = (v) => { const q = new THREE.Vector3(), o = new THREE.Vector3(); for (const [b, w] of v.w) o.addScaledVector(q.fromArray(v.p).applyMatrix4(inv[b]).applyMatrix4(rest[b]), w); return [o.x, o.y, o.z]; }; // (where it lies with all joints straight)
  const at0 = (v) => herForm(v, v.she).map((q, i) => v.r[i] + q);
  let lodsF = null; const female = () => lodsF || (lodsF = lods.map(L => {
    const d = new THREE.Vector3(), e = new THREE.Vector3(), at = new Map(), F = new Map(L.v.map(v => { const m = femme(v); if (v.s) at.set(v, v.s.map((q, i) => q + m[i])); return [v, m]; })); calm(L, at); for (const [v, q] of at) if (v.part.head > 0.8) F.set(v, q.map((x, i) => x - v.s[i]));
    const M = { ...L, v: L.v.map(v => { const m = F.get(v); e.set(0, 0, 0); for (const [b, w] of v.w) { d.fromArray(m).applyMatrix3(backAll(b)); e.addScaledVector(d, w); } return { ...v, p: [v.p[0] + e.x, v.p[1] + e.y, v.p[2] + e.z] }; }) };
    // her chest hangs on the ribs, not on the arms: with the arms straight out they pulled its sides far outward (seen in the T-pose, 2026-12-31)
    { const iC = D.bones.indexOf('chest'); for (const v of M.v) { const u = v.w.filter(q => (D.bones[q[0]] || '').startsWith('uarm')); if (!u.length) continue; const [x, y, z] = at0(v), U = u.reduce((a, q) => a + q[1], 0), k = st(-0.05, 0.05, z) * st(1.22, 1.32, y) * (1 - st(1.46, 1.60, y)) * (1 - st(0.165, 0.215, Math.abs(x))) * (1 - st(0.70, 0.97, U)); if (k <= 0.001) continue; const was = skinned(v);
      const W = new Map(v.w); let g = 0; for (const [b, w] of u) { g += w * k; W.set(b, w * (1 - k)); } W.set(iC, (W.get(iC) || 0) + g); let l = [...W].filter(q => q[1] > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = l.reduce((a, q) => a + q[1], 0); v.w = l.map(([b, w]) => [b, w / s]); v.part = { ...v.part, uarm: (v.part.uarm || 0) * (1 - k), chest: (v.part.chest || 0) + g };
      for (let t = 0; t < 4; t++) { const now = skinned(v); d.set(was[0] - now[0], was[1] - now[1], was[2] - now[2]); e.set(0, 0, 0); const o = d.clone(); for (const [b, w] of v.w) e.addScaledVector(d.copy(o).applyMatrix3(backAll(b)), w); v.p = [v.p[0] + e.x, v.p[1] + e.y, v.p[2] + e.z]; } } } // (with the arms down it lies exactly where it was)
    const n0 = normals(L, 'p'), n1 = normals(M, 'p'); M.v.forEach((v, i) => { const s = Math.min(1, (L.soft[i] || 0) * 1.9), n = v.n.map((x, j) => lerp(x + n1[i][j] - n0[i][j], n1[i][j], s)), l = Math.hypot(...n) || 1; v.n = n.map(x => x / l); }); return M.v.length > 3000 ? finer(M, 0.017) : M;
  }));
  // ---- a third build: an athletic man. The scan is stocky, a barrel without a waist (seen in the T-pose, user, 2026-12-30); this one has broad shoulders over a narrow waist, and leaner limbs. 0 = the man of the scan (heavy armor), 1 = the woman, 2 = this one
  const FIT = { x: [[0.8, 0.86], [0.93, 0.84], [1.02, 0.82], [1.11, 0.73], [1.2, 0.68], [1.29, 0.74], [1.42, 0.83], [1.55, 0.92], [1.66, 0.92], [1.76, 1.0], [2.0, 1.0]], z: [[0.85, 0.87], [0.97, 0.84], [1.06, 0.80], [1.2, 0.74], [1.32, 0.75], [1.44, 0.78], [1.55, 0.86], [1.66, 0.92], [1.76, 1.0], [2.0, 1.0]], leg: [[0.1, 0.74], [0.2, 0.66], [0.36, 0.77], [0.47, 0.68], [0.55, 0.69], [0.75, 0.70], [0.95, 0.77]], arm: [[1.0, 0.92], [1.05, 0.84], [1.2, 0.84], [1.28, 0.82], [1.45, 0.80], [1.6, 0.87]] };
  const MANLY = 0.42; function lean(v) { return real(v, leanOld(v).map(q => q * MANLY), REAL[2]); } // (since 2026-12-30 nearly the man of the set as he is, only a little fitter)
  function leanOld(v) { const [x, y, z] = v.r, s = x > 0 ? 1 : -1, w = v.part, aw = clamp((w.uarm || 0) + (w.farm || 0) + (w.hand || 0), 0, 1), lw = clamp((w.thigh || 0) + (w.shin || 0) + (w.foot || 0), 0, 1); if ((w.head || 0) > 0.6) return [0, 0, 0]; let X = x * along(FIT.x, y), Z = z * along(FIT.z, y);
    if (lw > 0) { const q = w.foot > 0.5 ? 1 : along(FIT.leg, y), c = s * P.hipX; X = lerp(X, c + (x - c) * q, lw); Z = lerp(Z, z * q, lw); } if (aw > 0) { const q = w.hand > 0.6 ? 1 : along(FIT.arm, y), c = s * P.shX; X = lerp(X, c + (x - c) * q, aw); Z = lerp(Z, P.shZ + (z - P.shZ) * q, aw); } const h = w.head || 0, u = muscle(v, 1, 1); return [(X - x) * (1 - h) + u[0], u[1], (Z - z) * (1 - h) + u[2]]; }
  let lodsA = null; const athlete = () => lodsA || (lodsA = lods.map(L => { const d = new THREE.Vector3(), e = new THREE.Vector3(), M = { ...L, v: L.v.map(v => { const m = lean(v); e.set(0, 0, 0); for (const [b, w] of v.w) { d.fromArray(m).applyMatrix3(backAll(b)); e.addScaledVector(d, w); } return { ...v, p: [v.p[0] + e.x, v.p[1] + e.y, v.p[2] + e.z] }; }) }; const n0 = normals(L, 'p'), n1 = normals(M, 'p'); M.v.forEach((v, i) => { const n = v.n.map((x, j) => x + n1[i][j] - n0[i][j]), l = Math.hypot(...n) || 1; v.n = n.map(x => x / l); }); return M; }));
  const build = (k) => (k === 2 ? athlete() : k ? female() : lods);
  const smooth01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const cache = {}, join = (l) => { // several cuts of the same material in one mesh
    if (l.length === 1) return l[0]; const g = new THREE.BufferGeometry(), I = []; let base = 0; for (const q of l) { for (const i of q.index.array) I.push(i + base); base += q.attributes.position.count; }
    for (const n of ['position', 'normal', 'color', 'uv', 'skinIndex', 'skinWeight']) { const a = l.map(q => q.attributes[n]), T = a[0].array.constructor, o = new T(a.reduce((x, q) => x + q.array.length, 0)); let k = 0; for (const q of a) { o.set(q.array, k); k += q.array.length; } g.setAttribute(n, new THREE.BufferAttribute(o, a[0].itemSize)); }
    g.setIndex(I); g.boundingSphere = l[0].boundingSphere; return g;
  }, UNDER = /^(mx_)?(slimsuit|mailsuit|rdsuit|lightsuit|bodice|trunk|sleeve|hose|hips)/, /* (on the simple model for far away the plates are coarse and cut through what lies under them: dark holes in belly and back. There it lies deeper) */
    piece = (key, list, fem) => cache[key] || (cache[key] = build(+fem).map((L, far) => join(list.map(c => (far && UNDER.test(key) ? cut(L, c[0], (v, l) => c[1](v, l) - 0.011, ...c.slice(2)) : cut(L, ...c))))));
  const flat = (k) => (v) => [(v.r[0] + v.r[2] * 0.8) * k, v.r[1] * k];
  // the face is painted from the front: head space, x and y from -0.16 to 0.16
  const faceUv = (v) => { const u = clamp(0.5 + v.r[0] / 0.32, 0.01, 0.99); return !(v.part.head > 0.5) ? [u, 0.01] : [v.n[2] > -0.1 ? u : v.r[0] < 0 ? 0.03 : 0.97, clamp(0.5 + (v.r[1] - P.headY) / 0.32, 0.01, 0.99)]; } // (the edges of the picture are plain skin: neck, arms and the back of the head);
  // In big planes: warm light on forehead, nose and cheekbones, violet under the cheeks and round the eyes, no pores. (It is laid over the color of the skin.)
  function facePaint(hair, stub, fem) {
    return Tex.make('face_' + (stub ? 1 : 0) + (fem ? 'f' : ''), 512, 512, (g, w) => {
      const X = (x) => (0.5 + x / 0.32) * w, Y = (y) => (0.5 - y / 0.32) * w, S = w / 0.32, base = '#ebe1da', VI = 'rgba(112,62,120,', WA = 'rgba(214,82,58,', LI = 'rgba(255,250,232,';
      const soft = (x, y, r, c, a, ky) => { g.save(); g.translate(X(x), Y(y)); g.scale(1, ky || 1); const q = g.createRadialGradient(0, 0, 0, 0, 0, r * S); q.addColorStop(0, c + a + ')'); q.addColorStop(0.55, c + a * 0.62 + ')'); q.addColorStop(1, c + '0)'); g.fillStyle = q; g.fillRect(-r * S, -r * S, 2 * r * S, 2 * r * S); g.restore(); };
      const line = (pts, c, wd) => { g.strokeStyle = c; g.lineWidth = wd * S; g.beginPath(); g.moveTo(X(pts[0][0]), Y(pts[0][1])); if (pts.length === 3) g.quadraticCurveTo(X(pts[1][0]), Y(pts[1][1]), X(pts[2][0]), Y(pts[2][1])); else g.lineTo(X(pts[1][0]), Y(pts[1][1])); g.stroke(); };
      g.fillStyle = base; g.fillRect(0, 0, w, w); g.lineCap = 'round'; g.lineJoin = 'round';
      const down = g.createLinearGradient(0, Y(0.07), 0, Y(-0.13)); down.addColorStop(0, LI + '.55)'); down.addColorStop(0.45, LI + '0)'); down.addColorStop(0.6, VI + '0)'); down.addColorStop(1, VI + '.16)'); g.fillStyle = down; g.fillRect(0, 0, w, w);
      for (const s of [-1, 1]) {
        soft(s * 0.076, -0.03, 0.022, VI, fem ? 0.08 : 0.14, 1.9); soft(s * 0.039, 0.011, 0.034, 'rgba(140,66,80,', fem ? 0.2 : 0.3, 0.55); // the side of the face, round the eye
        soft(s * 0.05, -0.036, 0.033, 'rgba(232,92,84,', fem ? 0.34 : 0.24, 0.8); g.filter = 'blur(5px)'; line([[s * 0.036, -0.022], [s * 0.05, -0.02], [s * 0.063, -0.014]], LI + '.32)', 0.012); // rosy cheek, a soft light on it
        line([[s * 0.0135, 0.012], [s * 0.012, -0.012], [s * 0.017, -0.036]], VI + '.13)', 0.007); g.filter = 'none'; soft(s * 0.0085, -0.0465, 0.0065, 'rgba(110,44,50,', 0.6, 0.55);
      }
      soft(0, -0.036, 0.02, WA, 0.2); g.filter = 'blur(4px)'; line([[0, 0.014], [0, -0.03]], LI + '.55)', 0.0065); line([[-0.03, 0.052], [0, 0.058], [0.026, 0.052]], LI + '.35)', 0.016); line([[-0.012, -0.112], [0.012, -0.112]], LI + '.3)', 0.01); g.filter = 'none';
      if (stub) { soft(0, -0.12, 0.07, 'rgba(70,58,92,', 0.3, 0.7); soft(0, -0.062, 0.03, 'rgba(70,58,92,', 0.2, 0.4); }
      soft(0, -0.1, 0.02, VI, 0.22, 0.4); // under the lip
      const lips = (c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(X(-0.031), Y(-0.081)); g.quadraticCurveTo(X(-0.012), Y(-0.069 + k), X(0), Y(-0.0735 + k)); g.quadraticCurveTo(X(0.012), Y(-0.069 + k), X(0.031), Y(-0.081)); g.quadraticCurveTo(X(0), Y(-0.1 - k), X(-0.031), Y(-0.081)); g.fill(); };
      lips(fem ? 'rgba(204,58,78,.68)' : 'rgba(178,88,80,.46)', fem ? 0.0028 : 0); line([[-0.011, -0.0885], [0.009, -0.0885]], fem ? 'rgba(255,190,180,.7)' : 'rgba(255,214,196,.42)', 0.0036); line([[-0.0275, -0.0796], [0, -0.0822], [0.0275, -0.0796]], 'rgba(96,30,42,.7)', 0.002);
      for (const s of [-1, 1]) { // a dark line along the lashes, a thin one below, the fold of the lid
        line([[s * 0.0215, 0.003], [s * 0.038, 0.0175], [s * 0.0575, 0.0045]], 'rgba(36,14,26,.95)', fem ? 0.0058 : 0.0044); if (fem) { line([[s * 0.054, 0.007], [s * 0.066, 0.0125]], 'rgba(36,14,26,.95)', 0.004); soft(s * 0.045, 0.0165, 0.022, 'rgba(168,60,112,', 0.36, 0.45); }
        line([[s * 0.026, -0.0085], [s * 0.041, -0.0125], [s * 0.054, -0.006]], fem ? 'rgba(150,60,70,.2)' : 'rgba(110,46,52,.3)', 0.0018); soft(s * 0.04, -0.02, 0.018, LI, 0.4, 0.5); line([[s * 0.024, 0.0145], [s * 0.04, 0.0265], [s * 0.059, 0.0145]], 'rgba(120,56,74,.36)', 0.0022);
      }
      for (let i = 0; i < 46; i++) { const x = rand(-0.1, 0.1), y = rand(-0.13, 0.08), l = rand(0.012, 0.03); line([[x, y], [x + l / 2, y + 0.004], [x + l, y]], (Math.random() < 0.5 ? LI : VI) + '.03)', rand(0.004, 0.01)); }
      // towards the ears and the neck the paint runs out, so the skin behind joins on without a seam
      const [er, eg, eb] = [235, 225, 218], out = (x0, y0, x1, y1) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, `rgba(${er},${eg},${eb},0)`); q.addColorStop(1, base); g.fillStyle = q; }; out(X(0.066), 0, X(0.081), 0); g.fillRect(X(0.066), 0, w, w); out(X(-0.066), 0, X(-0.081), 0); g.fillRect(0, 0, X(-0.066), w); out(0, Y(-0.112), 0, Y(-0.132)); g.fillRect(0, Y(-0.112), w, w);
      g.fillStyle = base; g.fillRect(0, 0, 24, 24);
    });
  }
  function eyeTex(c) { return Tex.make('eye_' + c, 256, 128, (g, w, h) => { const x = w * 0.25, y = h / 2, dot = (r, c, dx, dy) => { g.fillStyle = c; g.beginPath(); g.arc(x + (dx || 0), y + (dy || 0), r, 0, TAU); g.fill(); }; g.fillStyle = '#fbf3ea'; g.fillRect(0, 0, w, h); { const q = g.createLinearGradient(0, h * 0.28, 0, h * 0.52); q.addColorStop(0, 'rgba(70,36,86,.9)'); q.addColorStop(1, 'rgba(70,36,86,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h * 0.55); }
    dot(30, '#22121c'); dot(26.5, c); { const q = g.createLinearGradient(0, y - 26, 0, y + 26); q.addColorStop(0, 'rgba(20,8,30,.75)'); q.addColorStop(0.5, 'rgba(20,8,30,0)'); q.addColorStop(0.62, 'rgba(255,255,220,0)'); q.addColorStop(1, 'rgba(255,255,220,.55)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, 26.5, 0, TAU); g.fill(); } dot(13, '#0a0508'); dot(6.5, '#fff', 9, -9); dot(3, 'rgba(255,255,255,.7)', -8, 10); }); }

  // between every two joints sits a helper that makes half the turn (elbow, knee, shoulder, hip, wrist, ankle, waist): the skin of the bodies in models/ (Tools/ModelMaker/jopt.py) holds on to it there, so a
  // bent limb keeps its thickness instead of folding flat. The order is the one of jbin.py: [joint above, joint below, where it sits in the model]
  const HELP = (() => { const l = [], i = (n) => [...D.bones, ...TW].indexOf(n); for (const s of ['L', 'R']) for (const [a, b, at] of [['uarm', 'farm', 'elbow'], ['thigh', 'shin', 'knee'], ['chest', 'uarm', 'shoulder'], ['hips', 'thigh', 'hip'], ['tw2', 'hand', 'wrist'], ['shin', 'foot', 'ankle']]) l.push([i(a === 'chest' || a === 'hips' ? a : a + s), i(b + s), J[at + s]]); l.push([0, 1, [0, 1.15, 0]]); return l; })(), HAT = nB + TW.length; if (typeof Tails !== 'undefined') Tails.at(HAT + HELP.length); const NT = typeof Tails !== 'undefined' ? Tails.COUNT : 0, extra = Array(HELP.length + NT + 4).fill(0); ARM_AT = HAT + HELP.length + NT; // (behind them the links of coats and ribbons: tails.js)
  const HT = { y: new THREE.Vector3(0, 1, 0), a: new THREE.Quaternion(), b: new THREE.Quaternion(), m: new THREE.Matrix4(), A: new THREE.Matrix4(), B: new THREE.Matrix4(), s: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Vector3() }, unscaled = (m, q) => { const e = m.elements, t = HT.m.elements; for (let c = 0; c < 3; c++) { const o = c * 4, l = 1 / (Math.hypot(e[o], e[o + 1], e[o + 2]) || 1); t[o] = e[o] * l; t[o + 1] = e[o + 1] * l; t[o + 2] = e[o + 2] * l; } return q.setFromRotationMatrix(HT.m); };
  // How far an upper arm is turned around itself (rad, inward +), in whatever direction it points: against the way it would hang there by itself. Measured from a place in front of the body, so the one direction where this means nothing lies up behind the back, where no arm goes. (limits.js, too)
  const TURN0 = [1, -1].map(s => { const d = new THREE.Vector3(s * 0.45, -0.68, 0.58).normalize(); return { d, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d) }; }), TQ = { s: new THREE.Quaternion(), u: new THREE.Vector3(), r: new THREE.Quaternion() };
  function armTurn(Q, s) { const N = TURN0[s > 0 ? 0 : 1]; TQ.u.set(0, -1, 0).applyQuaternion(Q); TQ.s.setFromUnitVectors(N.d, TQ.u).multiply(N.q).invert().multiply(Q); return -s * wrapAngle(2 * Math.atan2(TQ.s.y, TQ.s.w)); }
  // the point of the elbow: halfway between the two bones the skin cut straight across the corner, and a bent arm looked sawn off (user, 2026-12-31: "the boxy elbows"). The more it bends, the further the bone stands out
  const TIP = ['L', 'R'].map(k => [new THREE.Vector3(...J['elbow' + k]).sub(new THREE.Vector3(...J['shoulder' + k])).normalize(), new THREE.Vector3(...J['elbow' + k]).sub(new THREE.Vector3(...J['wrist' + k])).normalize()]), TP = new THREE.Vector3(), TR = new THREE.Vector3();
  const LIFT = 0.045; function turnHalf() {
    THREE.Skeleton.prototype.update.call(this); const M = this.boneMatrices, { a, b, A, B, p, q } = HT;
    // the upper arm without its turn, and with half of it
    const own = this.owner; for (let k = 0; k < 2; k++) { const arm = k ? own.armR : own.armL, s = k ? -1 : 1, i = D.bones.indexOf(k ? 'uarmR' : 'uarmL'), th = -s * armTurn(arm.quaternion, s); for (let j = 0; j < 2; j++) { TQ.r.setFromAxisAngle(HT.y, -th * (1 - j * 0.5)); A.copy(arm.matrixWorld).multiply(HT.m.makeRotationFromQuaternion(TQ.r)).multiply(inv[i]).toArray(M, (ARM_AT + k * 2 + j) * 16); } }
    for (let i = 0; i < HELP.length; i++) { const [x, y0, at] = HELP[i], y = i % 6 === 2 && i < 12 ? ARM_AT + (i > 5 ? 2 : 0) : y0; A.fromArray(M, x * 16); B.fromArray(M, y * 16); p.set(at[0], at[1], at[2]).applyMatrix4(A); q.set(at[0], at[1], at[2]).applyMatrix4(B); unscaled(A, a); unscaled(B, b); const tip = i % 6 === 0 && i < 12 && !window.OLDELBOW; if (tip) { const t = TIP[i / 6], k = own.look && own.look.body === 1 ? 0.018 : 0.024; TP.copy(t[0]).applyQuaternion(a).add(TR.copy(t[1]).applyQuaternion(b)).multiplyScalar(0.5); TP.multiplyScalar(k * Math.min(1, TP.length() * 1.15) * Math.hypot(M[x * 16], M[x * 16 + 1], M[x * 16 + 2])); } b.multiply(a.invert()); if (b.w < 0) b.set(-b.x, -b.y, -b.z, -b.w); b.w += 1; b.normalize(); // half of the turn from one to the other
      A.premultiply(HT.m.makeRotationFromQuaternion(b)); B.premultiply(HT.m.makeRotationFromQuaternion(b.conjugate())); const e = A.elements, f = B.elements; for (let k = 0; k < 11; k++) e[k] = (e[k] + f[k]) / 2; const o = (HAT + i) * 16; let X = (p.x + q.x) / 2, Y = (p.y + q.y) / 2, Z = (p.z + q.z) / 2; if (tip) { X += TP.x; Y += TP.y; Z += TP.z; } if (i % 6 === 2) { const a4 = M[x * 16 + 4], a5 = M[x * 16 + 5], a6 = M[x * 16 + 6], c = (a4 * M[y * 16 + 4] + a5 * M[y * 16 + 5] + a6 * M[y * 16 + 6]) / ((Math.hypot(a4, a5, a6) * Math.hypot(M[y * 16 + 4], M[y * 16 + 5], M[y * 16 + 6])) || 1), up = LIFT * clamp(1 - c, 0, 1.3); X += a4 * up; Y += a5 * up; Z += a6 * up; } /* (the shoulder comes up with the raised arm, like a real one: no step beside the neck) */ e[12] = X - e[0] * at[0] - e[4] * at[1] - e[8] * at[2]; e[13] = Y - e[1] * at[0] - e[5] * at[1] - e[9] * at[2]; e[14] = Z - e[2] * at[0] - e[6] * at[1] - e[10] * at[2]; e[3] = e[7] = e[11] = 0; e[15] = 1; A.toArray(M, o); }
    if (NT) Tails.step(this); Self.turn(this);
  }
  // the joints of a fighter; what other code uses stays the same: legL/R, armL/R with userData.low and userData.anchor, head
  const BACK = -0.024; // the head sits further back, over the shoulders, not out in front of them (user, 2026-12-30: "that head is so far off"; measured 9 cm in front of the shoulder joints)
  const hipIn = (f) => f.look && f.look.body === 1 ? 0.017 : 0.021; // (and the legs: real hips are narrower, 21.7 and 19.6% of the height)
  const shIn = (f) => f.look && f.look.body === 1 ? P.shX - HUMAN_SHE.shoulder + 0.021 : 0.036; // how much further in the shoulders sit than in the scan (user, 2026-12-30: "the back also looks way too bulky": 29 and 32% of the height across the shoulders, real bodies have 25 and 28)
  const sink = (f) => f.look && f.look.body === 1 ? 0.004 : -0.010; // (since the real bodies are in, 2026-12-30: where it sits on them, 7 inches from the shoulder line to the eyes) how much lower the head sits than the scan had it: here and in Guard.neck, which puts it there again every picture (user, 2026-12-30: "the neck is still too low"; that one still had the old depth)
  function joints(f, body, up) {
    const G3 = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }, B = { hips: body, chest: up };
    B.head = f.head = G3(up, 0, P.headY - sink(f), BACK); // (a longer neck again, for the woman most: user, 2026-12-30, "the neck, head, body placement looks off")
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const l = f['leg' + s] = B['thigh' + s] = G3(body, k * (P.hipX - hipIn(f)), P.hipY, 0); l.rotation.order = 'YXZ'; B['shin' + s] = l.userData.low = G3(l, 0, -P.thigh, 0); B['foot' + s] = l.userData.foot = G3(l.userData.low, 0, -P.shin, 0);
      const a = f['arm' + s] = B['uarm' + s] = G3(up, k * (P.shX - shIn(f)), P.shY, P.shZ); B['farm' + s] = a.userData.low = G3(a, 0, -P.armA, 0); const h = B['hand' + s] = a.userData.hand = G3(a.userData.low, 0, -P.armW, 0); B['tw1' + s] = G3(a.userData.low, 0, 0, 0); B['tw2' + s] = G3(a.userData.low, 0, 0, 0); a.userData.tw = [B['tw1' + s], B['tw2' + s]]; a.userData.rest = a.position.clone(); a.userData.turn = [0, 0]; /* (where a shaft lies in the hand: the hollow of the closed fist, measured on both bodies. It was two inches further out, at the fingertips, and every hand lay on its weapon instead of closing round it: user, 2026-12-31, "not even gripping properly") */ const she = f.look && f.look.body === 1, gp = window.GRIP_ ? new THREE.Vector3(k * GRIP_[0], GRIP_[1], GRIP_[2] ?? grip[s].z) : new THREE.Vector3(k * (she ? 0.008 : 0.010), she ? -0.086 : -0.095, grip[s].z); a.userData.grip = gp; a.userData.anchor = G3(h, gp.x, gp.y, gp.z); a.scale.setScalar(ARMS); h.scale.setScalar(1 / ARMS);
    }
    f.armLen = [P.armA * ARMS, P.armW * ARMS]; if (f.upper) f.upper.scale.setScalar(1 / LEGS); f.skel = new THREE.Skeleton([...D.bones, ...TW].map(b => B[b]).concat(extra.map(() => new THREE.Object3D())), inv.concat(extra.map(() => new THREE.Matrix4()))); f.skel.update = turnHalf; f.skel.owner = f; return B;
  }
  function wear(f, geos, mat) {
    mat.vertexColors = true; f.skins = f.skins || [[], []];
    geos.forEach((g, i) => { const m = new THREE.SkinnedMesh(g, mat); m.castShadow = m.receiveShadow = true; m.bind(f.skel, new THREE.Matrix4()); m.layers.mask = i ? 0 : 1; f.group.add(m); f.skins[i].push(m); });
  }
  // ---------- the closed fist: with a weapon in hand the fingers lie round its handle (fistdata.js); void and ice keep the hand as it was ----------
  // Only the shape of the hand is exchanged, everything else of the body is shared. Called every picture, does something only when the weapon or the clothes change
  const FISTS = {}, shut = new WeakMap(), FIRM = { gsword: 1, gaxe: 1, hammer: 1, spear: 1, sns: 1, hatchet: 1, fire: 1, life: 1 };
  const fistOf = (k) => FISTS[k] || (FISTS[k] = (() => { const d = FIST_DATA[k], a = new Int16Array(Uint8Array.from(atob(d.v), c => c.charCodeAt(0)).buffer), n = a.length / 6, l = Math.hypot(1, d.t); return { a: Float32Array.from(a, v => v / 1e5), n, g: d.g, ax: new THREE.Vector3(0, d.t / l, 1 / l) }; })());
  function closed(g, kind, fem) {
    let c = shut.get(g); if (!c) shut.set(g, c = {}); const key = kind + (fem ? 1 : 0); if (c[key]) return c[key]; const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(g.index); for (const s of g.groups) q.addGroup(s.start, s.count, s.materialIndex); q.boundingSphere = g.boundingSphere; q.boundingBox = g.boundingBox; q.userData = g.userData; c[key] = q;
    const P0 = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight; if (!P0 || !SI) return q; const pos = P0.clone(), moved = new Set(), v = new THREE.Vector3(), d = new THREE.Vector3(), I = g.index.array;
    for (const s of ['R', 'L']) { const b = D.bones.indexOf('hand' + s), F = fistOf(key + s), A = F.a, toBind = new THREE.Matrix3().setFromMatrix4(inv[b].clone().invert());
      for (let i = 0; i < P0.count; i++) { let w = 0; for (let j = 0; j < 4; j++) if (SI.array[i * 4 + j] === b) w += SW.array[i * 4 + j]; if (w < 0.5) continue; v.fromBufferAttribute(P0, i).applyMatrix4(inv[b]); let sum = 0; d.set(0, 0, 0); const near3 = [];
        for (let k = 0; k < F.n; k++) { const e = (A[k * 6] - v.x) ** 2 + (A[k * 6 + 1] - v.y) ** 2 + (A[k * 6 + 2] - v.z) ** 2; if (near3.length < 3 || e < near3[2][0]) { near3.push([e, k]); near3.sort((x, y) => x[0] - y[0]); if (near3.length > 3) near3.pop(); } }
        for (const [e, k] of near3) { const u = 1 / (e + 1e-9) ** 1.5; sum += u; d.x += A[k * 6 + 3] * u; d.y += A[k * 6 + 4] * u; d.z += A[k * 6 + 5] * u; } d.divideScalar(sum); if (d.lengthSq() < 1e-9) continue; d.applyMatrix3(toBind); pos.setXYZ(i, P0.getX(i) + d.x, P0.getY(i) + d.y, P0.getZ(i) + d.z); moved.add(i); } }
    if (!moved.size) return q; const nor = g.attributes.normal.clone(), N = new Map(), a = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), at = (i) => { const k = [P0.getX(i), P0.getY(i), P0.getZ(i)].map(x => Math.round(x * 2e4)).join(); let o = N.get(k); if (!o) N.set(k, o = [new THREE.Vector3(), new THREE.Vector3()]); return o; };
    for (let t = 0; t < I.length; t += 3) { if (!moved.has(I[t]) && !moved.has(I[t + 1]) && !moved.has(I[t + 2])) continue; [P0, pos].forEach((p, j) => { a.fromBufferAttribute(p, I[t]); e1.fromBufferAttribute(p, I[t + 1]).sub(a); e2.fromBufferAttribute(p, I[t + 2]).sub(a); e1.cross(e2); for (let k = 0; k < 3; k++) at(I[t + k])[j].add(e1); }); }
    for (const i of moved) { const [n0, n1] = at(i); if (n0.lengthSq() < 1e-20 || n1.lengthSq() < 1e-20) continue; e1.copy(n0).normalize(); e2.copy(n1).normalize(); v.fromBufferAttribute(g.attributes.normal, i); v.add(e2).sub(e1); if (v.lengthSq() < 0.04) v.copy(e2); v.normalize(); nor.setXYZ(i, v.x, v.y, v.z); }
    q.setAttribute('position', pos); q.setAttribute('normal', nor); return q;
  }
  function fists(f) {
    if (typeof FIST_DATA === 'undefined' || !f.skins || !f.armR || !f.armR.userData.grip) return; const kind = f.wid === 'musket' ? 'gun' : FIRM[f.wid] ? 'firm' : '', n = f.skins[0].length + f.skins[1].length; if (f._fist === kind && f._fistN === n) return; f._fist = kind; f._fistN = n; const fem = f.look && f.look.body === 1;
    for (const l of f.skins) for (const m of l) { if (m.userData.open && m.geometry !== m.userData.shut) m.userData.open = null; const g = m.userData.open || (m.userData.open = m.geometry); m.geometry = m.userData.shut = kind ? closed(g, kind, fem) : g; }
    for (const s of ['R', 'L']) { const U = f['arm' + s].userData; if (!U.grip0) U.grip0 = U.grip.clone(); if (kind) { const F = fistOf(kind + (fem ? 1 : 0) + s); U.grip.set(...F.g); U.gax = F.ax; } else { U.grip.copy(U.grip0); U.gax = null; } U.anchor.position.copy(U.grip); }
  }
  function near(f, on) { if (f.skins && f._near !== on) { f._near = on; f.skins.forEach((l, i) => l.forEach(m => { m.layers.mask = (i === 0) === on ? 1 : 0; })); } }
  // ---- the shape of the trunk, for the arms to go around: how far it reaches from its middle, in 32 directions, every 3 cm up. Taken from the whole surface of the two bodies as they are drawn (user, 2026-12-31: "the arms go into the belly"). Before, all skin that hangs partly on a thigh or an upper arm
  // was left out, so her hips and flanks were two inches too narrow on each side and arms in the body counted as beside it; and the man's was that of the scan, not of the lean build
  const TN = 32, T0 = 0.84, TK = 24, trunk = [0, 1].map(fem => { const L = lods[0], S = Array.from({ length: TK + 1 }, () => new Array(TN).fill(0)), C = new Array(TK + 1).fill(0), lo = new Array(TK + 1).fill(9), hi = new Array(TK + 1).fill(-9), n = 5;
    const ok = L.v.map(v => { const p = v.part, arm = (p.uarm || 0) + (p.farm || 0) + (p.hand || 0); return !(p.head > 0.3) && arm < 0.55 && !(p.shin || p.foot); }), P3 = L.v.map((v, i) => { if (!ok[i]) return null; const m = fem ? herForm(v, v.she) : lean(v); return [v.r[0] + m[0], v.r[1] + m[1], v.r[2] + m[2]]; });
    const each = (fn) => { for (let t = 0; t < L.idx.length; t += 3) { const a = P3[L.idx[t]], b = P3[L.idx[t + 1]], d = P3[L.idx[t + 2]]; if (!a || !b || !d || Math.max(a[1], b[1], d[1]) < T0 - 0.02) continue; for (let u = 0; u <= n; u++) for (let w = 0; w <= n - u; w++) { const q = 1 - (u + w) / n, y = a[1] * q + (b[1] * u + d[1] * w) / n, k = Math.round((y - T0) / 0.03); if (k >= 0 && k <= TK) fn(k, a[0] * q + (b[0] * u + d[0] * w) / n, a[2] * q + (b[2] * u + d[2] * w) / n); } } };
    each((k, x, z) => { if (Math.abs(x) < 0.06) { lo[k] = Math.min(lo[k], z); hi[k] = Math.max(hi[k], z); } }); for (let k = 0; k <= TK; k++) C[k] = hi[k] > lo[k] ? (hi[k] + lo[k]) / 2 : k ? C[k - 1] : 0; { const c = C.slice(); for (let k = 1; k < TK; k++) C[k] = (c[k - 1] + 2 * c[k] + c[k + 1]) / 4; }
    each((k, x, z) => { const a = (Math.round(Math.atan2(x, z - C[k]) / TAU * TN) + TN) % TN; S[k][a] = Math.max(S[k][a], Math.hypot(x, z - C[k])); });
    for (let k = 0; k <= TK; k++) { const s = S[k]; for (let r = 0; r < 8 && s.some(q => !q); r++) { const o = s.slice(); for (let i = 0; i < TN; i++) if (!o[i]) s[i] = Math.max(o[(i + 1) % TN], o[(i + TN - 1) % TN]); } if (s.some(q => !q)) S[k] = k ? S[k - 1].slice() : new Array(TN).fill(0.15); } return { S, C }; });
  // how deep a point (in the space of the chest) is inside the trunk; negative = outside
  function depth(fem, x, y, z) {
    if (y > 1.66) return 0.125 - Math.hypot(x, (y - 1.87) * 0.85, z - 0.035); // the head
    const h = (y - T0) / 0.03; if (h < 0 || h > TK - 1.5) return -1; const { S, C } = trunk[fem ? 1 : 0], k = Math.floor(h), t = h - k, zz = z - lerp(C[k], C[k + 1], t), a = (Math.atan2(x, zz) / TAU * TN + TN) % TN, i = Math.floor(a) % TN, j = (i + 1) % TN, u = a - Math.floor(a), A = S[k], B = S[k + 1];
    return lerp(lerp(A[i], A[j], u), lerp(B[i], B[j], u), t) - Math.hypot(x, zz);
  }
  // where a point of the body ends up, all joints straight (the final shape: clothes are cut by this)
  const at = (v, fem) => (fem === 1 ? herForm(v, v.she) : lean(v)).map((q, i) => v.r[i] + q);
  return { helpers: () => ({ HELP, HAT, ARM_AT }), at, again: () => { lodsF = null; for (const k in cache) delete cache[k]; }, D, P, KINDS, lods, inv, rest, back, shape: (fem) => build(+fem)[0], depth, smooth01, boot, piece, flat, faceUv, facePaint, eyeTex, EYE, EYEZ, joints, sink, shIn, hipIn, BACK, LEGS, ARMS, SIZE, rise, wear, near, fists, armTurn, has: (k) => KINDS.has(k) };
})();

// ---------- the hand turns so that the fist closes around what it holds, and the arm reaches so that the wrist fits ----------
{
  const old = Fighter.prototype.armTo, oldAim = Fighter.prototype.aimHeld3, T = { q: new THREE.Quaternion(), n: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3(), g: new THREE.Vector3(), s: new THREE.Vector3(), r: new THREE.Quaternion(), b4: new THREE.Quaternion() }, UPY = new THREE.Vector3(0, 1, 0), AXX = new THREE.Vector3(1, 0, 0), ZZ = new THREE.Vector3(0, 0, 1);
  // the positions set by hand in dev/tuner.html (SAVED_POSES in swing.js): where the weapon is and where the hands lie on it, while nothing is being struck; the man takes the woman's where he has none
  const applySavedPose = (f) => {
    f._elSwing = null; f._musketY = null; f._handFlip = null; f._gripRoll = null;
    if (f._tuneLive && f._tuneLive.on && f._tuneLive.S) {
      const s = f._tuneLive.S;
      f.hold.position.set(s.x, s.y, s.z); f.hold.rotation.set(-s.pitch, s.yaw, s.roll, 'XYZ'); f.hold.quaternion.setFromEuler(f.hold.rotation);
      if (f.twohand) { f.gripAt = s.gR; f.gripL = s.gL; if (f.wid === 'musket') f._gl = s.gL; }
      if (s.elR || s.elL) f._elSwing = [s.elR || 0, s.elL || 0];
      if (s.flipR || s.flipL) f._handFlip = [s.flipR ? 1 : 0, s.flipL ? 1 : 0];
      if (f.wid === 'musket' && (s.myR != null || s.myL != null)) f._musketY = [s.myR ?? 0.003, s.myL ?? -0.005];
      if (f.wid === 'sns' && f.shield && s.sx != null) for (const c of f.shield.children) if (c.userData.boards) c.position.set(s.sx, s.sy, s.sz);
      return;
    }
    // a place set by hand comes and goes softly: with the first picture of a blow the greatsword's point jumped 24 inches, the hand of the sword 7 (user, 2026-12-31: "bugs with some of the weapons, stutters")
    const A = typeof SAVED_POSES === 'undefined' ? null : SAVED_POSES[f.wid], H = f.hold, s = f._sp || (f._sp = { w: 0, p: new THREE.Vector3(), q: new THREE.Quaternion(), t: -9, g: null, u: 0, uv: 0, wid: '', P: new THREE.Vector3(), Q: new THREE.Quaternion() }); if (!A) { s.w = 0; s.wid = f.wid; f._shA = null; return; }
    const off = f.act || f._roll || f.has('down') || f._prone > 0.05, bk = f.look && f.look.body === 1 ? 'woman' : 'man', bt = A[bk] || A.woman, spd = f.mvV ? Math.hypot(f.mvV.x, f.mvV.z) : 0, mode = f.blocking || (f.aiming && f.wid === 'hatchet') ? 'block' : spd > 3.2 ? 'run' : spd > 0.6 ? 'walk' : 'stand';
    const p = off || !bt ? null : bt[mode] || (mode === 'run' ? bt.walk || bt.stand : mode === 'walk' ? bt.run || bt.stand : null), dt = G.time - s.t, fresh = s.wid !== f.wid || !(dt >= 0 && dt < 0.2);
    if (dt !== 0 || fresh) { s.t = G.time; s.wid = f.wid; const to = p && p.hold ? 1 : 0, was = s.w; s.r = fresh ? to : clamp((s.r || 0) + (to ? dt / 0.34 : -dt / 0.13), 0, 1); s.w = s.r * s.r * (3 - 2 * s.r); /* (back to it in a third of a second, out of it in an eighth) */
      if (to) { T.e = T.e || new THREE.Euler(); T.a.set(p.hold[0], p.hold[1], p.hold[2]); T.q.setFromEuler(T.e.set(-p.hold[4], p.hold[3], p.hold[5] || 0, 'XYZ')); const k = fresh || was < 0.02 ? 1 : 1 - Math.exp(-dt * 13); s.p.lerp(T.a, k); s.q.slerp(T.q, k); if (p.grips) s.g = s.g && k < 1 ? [lerp(s.g[0], p.grips[0], k), lerp(s.g[1], p.grips[1], k)] : p.grips.slice(); else s.g = null; }
      if (s.w > 0) { s.P.copy(s.p); s.Q.copy(s.q); { const o = 24, x = s.u - (f.wid === 'sns' && p ? f._ap || 0 : 0), j = (s.uv + o * x) * clamp(dt, 0, 0.05), e = Math.exp(-o * clamp(dt, 0, 0.05)); s.u += (x + j) * e - x; s.uv = (s.uv - o * j) * e; if (fresh) s.u = s.uv = 0; } const u = s.u; if (Math.abs(u) > 1e-4) { s.P.y += u * 0.085; s.P.z += u * 0.15; s.Q.premultiply(T.q.setFromAxisAngle(AXX, u * 0.05)); } /* (sword and shield: the arm pumps with the run round the place set by hand: walktune.js) */
        s.P.lerp(H.position, 1 - s.w); s.Q.slerp(H.quaternion, 1 - s.w); } }
    if (f.shield) { const ar = s.ar || (s.ar = [0, 0, 0, 0, 0]), want = p && p.arm, k = fresh ? 1 : 1 - Math.exp(-clamp(dt, 0, 0.1) * 13); if (dt !== 0 || fresh) for (let i = 0; i < 5; i++) ar[i] = lerp(ar[i], want ? want[i] || 0 : p ? 0 : ar[i], k); f._shA = s.w > 0 && ar.some(x => Math.abs(x) > 1e-4) ? (f._shA0 || (f._shA0 = [0, 0, 0, 0, 0])).map((_, i) => ar[i] * s.w) : null; } /* (arm: how far the shield arm is moved from where it would be [right-left, up, forward, turn, tip], set by hand in the walk tuner) */
    if (s.w <= 0) return; H.position.copy(s.P); H.quaternion.copy(s.Q);
    if (s.g && f.twohand && f.grips) { f.gripAt = lerp(f.gripAt ?? f.grips[0], s.g[0], s.w); f.gripL = lerp(f.gripL ?? f.grips[1], s.g[1], s.w); if (f.wid === 'musket') f._gl = f.gripL; }
    if (!p) return; if (p.elbows) f._elSwing = p.elbows;
    if (p.flip) f._handFlip = p.flip;
    if (p.roll) f._gripRoll = p.roll;
    if (p.musketY) f._musketY = p.musketY;
    if (p.shield && f.wid === 'sns' && f.shield) for (const c of f.shield.children) if (c.userData.boards) c.position.set(p.shield[0], p.shield[1], p.shield[2]);
  };
  // how uncomfortable a hand is on its forearm: the forearm turns about 80 degrees either way, the wrist bends 60 toward the palm or the back of the hand and about 30 sideways (a shaft lies slanted in the palm, so a little more here)
  const ease = (q, sg) => { const tw = wrapAngle(2 * Math.atan2(q.y, q.w)), c = Math.cos(tw / 2), s = -Math.sin(tw / 2), X = c * q.x + s * q.z, Y = c * q.y + s * q.w, Z = c * q.z - s * q.x, W = c * q.w - s * q.y, dx = -2 * (X * Y - W * Z), dy = -(1 - 2 * (X * X + Z * Z)), dz = -2 * (Y * Z + W * X), fl = Math.atan2(dx, -dy), sd = Math.atan2(dz, Math.hypot(dx, dy)), o = (v, m) => { const e = Math.max(0, Math.abs(v) - m); return e * e * 6 + e; }; return o(tw, 1.35) + o(fl, 1.0) + o(sd, 0.6) + 0.12 * (tw * tw * 0.5 + fl * fl + sd * sd); };
  Fighter.prototype.armTo = function (arm, x, y, z) {
    const D = arm.userData, h = D.hand; if (!h) return old.call(this, arm, x, y, z);
    const lay = () => T.n.copy(this.upper.quaternion).multiply(arm.quaternion).multiply(D.low.quaternion), ax = this._shaft && !(this.twohand && this._prone > 0.05) && (arm === this.armR || (this.twohand && !(this._one > 0.4))) ? this._shaft : null; // (_one: this hand has let go)
    // the shoulder reaches forward a little when the grip is far; still too far: the hand sits further along the shaft
    arm.position.copy(D.rest); const most = (this.armLen[0] + this.armLen[1]) * 0.985, far = (px, py, pz) => { T.a.set(px, py - WAIST, pz).applyQuaternion(T.q.copy(this.upper.quaternion).invert()); T.a.y += WAIST; T.a.sub(D.rest); return T.a.length(); };
    const old0 = T.o0 = D.turn[0], old1 = D.turn[1], step = clamp(G.time - (D.at || 0), 0, 0.1) * 22 + (this.act ? 0.05 : 0.02); if (D.at !== G.time) { D.at = G.time; }
    // a gun is not held like a staff: the left hand lies under the barrel with its palm up, the right one round the grip behind the trigger (musket.js: gunHands says how each hand lies on it). The hand is laid there first, the arm comes to it
    const cr = ax && this.twohand && this._cradle ? this._cradle[arm === this.armR ? 'R' : 'L'] : null;
    if (cr) {
      // How far a wrist bends and a forearm turns is the limit (user, 2026-12-30: "use realistic arm movements for limits and how things should move"): the hand may lie anywhere round the shaft, and a little askew on it, and takes the place where forearm and wrist are at ease
      // it is decided once in a picture and glides there (armTo is called several times a picture: deciding every time threw the hand back and forth. user, 2026-12-30: "the right arm is stuttering like crazy"); another place is only taken when it is clearly better
      const N = D.nat || (D.nat = { a: 0, b: 0, ta: 0, tb: 0, va: 0, vb: 0, at: -9 }), dtN = G.time - N.at, first = dtN !== 0, fresh = first && !(dtN > 0 && dtN < 0.15); N.at = G.time; const Q = T.c || (T.c = new THREE.Quaternion()), sg = arm === this.armR ? 1 : -1; let sl = 0, d = 0;
      const put = () => { Q.copy(this.hold.quaternion).multiply(T.r.setFromAxisAngle(ZZ, N.a)).multiply(cr).multiply(T.b4.setFromAxisAngle(AXX, N.b)); T.g.copy(D.grip).applyQuaternion(Q); let wx = x - T.g.x, wy = y - T.g.y, wz = z - T.g.z; sl = 0; arm.position.copy(D.rest); d = far(wx, wy, wz); const lim = most + 0.05;
        if (d > lim) { T.s.copy(ax).applyQuaternion(T.q.copy(this.upper.quaternion).invert()); const b = T.a.dot(T.s), q = b * b - d * d + lim * lim, t = q < 0 ? -b : b > 0 ? -b + Math.sqrt(q) : -b - Math.sqrt(q); sl = clamp(t, -0.4, 0.4); wx += ax.x * sl; wy += ax.y * sl; wz += ax.z * sl; d = far(wx, wy, wz); }
        if (d > most) arm.position.addScaledVector(T.a, Math.min(0.085, d - most) / d); old.call(this, arm, wx, wy, wz); };
      if (first) { const most2 = (arm === this.armL ? this._cradle.freeL : 0) || this._cradle.free || 7; put(); const F = (T.f1 || (T.f1 = new THREE.Quaternion())).copy(lay().invert()).multiply(this.hold.quaternion), q = T.q2 || (T.q2 = new THREE.Quaternion()), rate = (a, b) => ease(q.copy(F).multiply(T.r.setFromAxisAngle(ZZ, a)).multiply(cr).multiply(T.b4.setFromAxisAngle(AXX, b)), sg) + 0.10 * a * a + 0.16 * b * b;
        let low = 1e9, ba = 0, bb = 0; for (let m = -most2; m <= most2; m++) for (let n = -1; n <= 1; n++) { const a = m * 0.28, b = n * 0.42, c = rate(a, b); if (c < low) { low = c; ba = a; bb = b; } }
        const key = this.act ? this.act.n + 9 : this.aiming ? 1 : this.charging || this.prep ? 2 : 0; if (key !== N.key) { N.key = key; N.kt = G.time; N.left = this.act ? 9 : 2; } if (fresh || (N.left > 0 && low < rate(N.ta, N.tb) - 0.4 && G.time - (N.since ?? -9) > (this.act ? 0.08 : 0.25) && (this.act || G.time - N.kt < 1))) { if (ba !== N.ta || bb !== N.tb) { N.since = G.time; N.left--; } N.ta = ba; N.tb = bb; } /* (once in a stance it stays: hand and forearm follow each other and would go round in circles) */ /* (the forearm follows the hand and the hand the forearm: without a clear margin the two chase each other) */
        if (fresh) { N.a = N.ta; N.b = N.tb; N.va = N.vb = 0; } else { const o = this.act ? 20 : 13, e = Math.exp(-o * dtN); let x = N.a - N.ta, r = (N.va + o * x) * dtN; N.a = N.ta + (x + r) * e; N.va = (N.va - o * r) * e; x = N.b - N.tb; r = (N.vb + o * x) * dtN; N.b = N.tb + (x + r) * e; N.vb = (N.vb - o * r) * e; } }
      put(); h.quaternion.copy(lay().invert()).multiply(Q); const ph = wrapAngle(2 * Math.atan2(h.quaternion.y, h.quaternion.w)); D.turn[0] = clamp(ph, -1.9, 1.9); D.turn[1] = 0; D.rev = false; D.slid = sl; D.tw[0].rotation.y = ph / 2; D.tw[1].rotation.y = ph; (D.miss || (D.miss = new THREE.Vector3())).set(0, 0, 0); return;
    }
    // a hand that holds nothing is simply the end of the forearm: one step, one answer. Worked out in rounds like a hand on a shaft it swung to and fro between two places, 3 to 5 inches from one picture to the next (user, 2026-12-31: "bugs with some of the weapons, stutters")
    if (!ax && arm === this.armL && !this.shield && !this.gun && !this.act && !window.OLDFREE && !this.handPot.visible && (this.twohand ? this._one > 0.4 : this.wid === 'hatchet')) { const L0 = this.armLen, L1 = T.len || (T.len = [0, 0]); L1[0] = L0[0]; L1[1] = L0[1] + Math.abs(D.grip.y); const d = far(x, y, z), m2 = (L1[0] + L1[1]) * 0.985; if (d > m2) arm.position.addScaledVector(T.a, Math.min(0.085, d - m2) / d); this.armLen = L1; try { old.call(this, arm, x, y, z); } finally { this.armLen = L0; } const p = clamp(0, old0 - step, old0 + step), b = clamp(0, old1 - step, old1 + step); D.rev = false; D.turn[0] = p; D.turn[1] = b; D.slid = 0; D.tw[0].rotation.y = p / 2; D.tw[1].rotation.y = p; h.quaternion.setFromAxisAngle(UPY, p).multiply(T.b4.setFromAxisAngle(AXX, b)); (D.miss || (D.miss = new THREE.Vector3())).set(0, 0, 0); return; }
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
      if (Math.abs(p) > (D.rev ? 65 : this.act ? 120 : 145) / 57.3 && flat >= 0.2) { p += p > 0 ? -Math.PI : Math.PI; q = -q; T.f = true; } else T.f = false; // (held the other way round when the arm cannot turn that far)
      p = clamp(p, -1.9, 1.9); q = clamp(q, -0.95, 0.95); { const s1 = this.twohand || this.act || this.blocking ? step : step * lerp(0.12, 1, clamp((flat - 0.2) / 0.45, 0, 1)); phi = clamp(p, old0 - s1, old0 + s1); } /* (a handle almost in line with the forearm: which way round the hand is turned hardly matters there and changes from one picture to the next, so it goes slowly) */ beta = clamp(q, old1 - step, old1 + step);
    }
    { const m = D.miss || (D.miss = new THREE.Vector3()); lay(); m.set(0, -this.armLen[1], 0).applyQuaternion(T.n); T.s.set(0, -this.armLen[0], 0).applyQuaternion(T.q.copy(this.upper.quaternion).multiply(arm.quaternion)); m.add(T.s); T.s.copy(arm.position); T.s.y -= WAIST; T.s.applyQuaternion(this.upper.quaternion); T.s.y += WAIST; m.add(T.s); // where the wrist is
      T.g.copy(D.grip).applyQuaternion(T.r.setFromAxisAngle(UPY, phi).multiply(T.b4.setFromAxisAngle(AXX, beta))).applyQuaternion(T.n); m.add(T.g); m.x -= x; m.y -= y; m.z -= z; if (slid) m.addScaledVector(ax, -slid); m.negate(); }
    D.rev = !!ax && T.f; D.turn[0] = phi; D.turn[1] = beta; D.slid = slid; D.tw[0].rotation.y = phi / 2; D.tw[1].rotation.y = phi; h.quaternion.setFromAxisAngle(UPY, phi).multiply(T.b4.setFromAxisAngle(AXX, beta));
  };
  // A hand that reached for nothing in this picture: its wrist goes back to straight. Without this it started each picture from what the limits had made of it in the last one, wound itself up to the end of its range,
  // flipped over (60 to 90 degrees from one picture to the next) and began again: the shaking left hand of the void gauntlet (user, 2026-12-31)
  Fighter.prototype.easeWrists = function (dt) {
    for (const arm of [this.armR, this.armL]) { const D = arm.userData; if (!D.hand || !D.turn || D.at === G.time) continue; const st = Math.min(dt, 0.1) * 22; D.turn[0] -= clamp(D.turn[0], -st, st); D.turn[1] -= clamp(D.turn[1], -st, st); D.hand.quaternion.setFromAxisAngle(UPY, D.turn[0]).multiply(T.b4.setFromAxisAngle(AXX, D.turn[1])); D.tw[0].rotation.y = D.turn[0] / 2; D.tw[1].rotation.y = D.turn[0]; }
  };
  Fighter.prototype.aimHeld3 = function (obj, arm, q) {
    const h = arm.userData.hand; if (!h) return oldAim.call(this, obj, arm, q);
    obj.quaternion.copy(this.upper.quaternion).multiply(arm.quaternion).multiply(arm.userData.low.quaternion).multiply(h.quaternion).invert().multiply(q);
  };
  // An arm would cut through the chest or the head (seen last frame): the shoulders turn along with the weapon, as in a real swing, and the hands go out a little.
  const K = { q: new THREE.Quaternion(), e: new THREE.Euler(), g: [new THREE.Vector3(), new THREE.Vector3()], p: new THREE.Vector3(), v: new THREE.Vector3(), o: new THREE.Vector3(), s: new THREE.Vector3(), u: new THREE.Vector3(), f: new THREE.Vector3(), out: new THREE.Vector3(), h0: new THREE.Vector3(), h1: new THREE.Vector3(), h2: new THREE.Vector3() }, TURNS = [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75], SWING = [0, -0.7, 0.7, -1.4, 1.4], PUSH = [0, 0.05, 0.1, 0.16, 0.22];
  // how deep this arm would sit in the body with its hand at [g] (body space) and the chest turned by K.q, the elbow at its best
  function cuts(f, arm, g, fem) {
    const S = arm.userData.rest, A = f.armLen[0], B = f.armLen[1] + 0.06, v = K.v.copy(g); v.y -= WAIST; v.applyQuaternion(K.q); v.y += WAIST; v.sub(S); let d = v.length(); if (d < 0.05) return 0.3; v.divideScalar(d); const over = Math.max(0, d - A - B); d = clamp(d, 0.12, (A + B) * 0.995);
    const ca = clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1), sa = Math.sqrt(1 - ca * ca), o = K.o.set(S.x > 0 ? 0.55 : -0.55, -1, -0.45); o.addScaledVector(v, -o.dot(v)).normalize(); const s = K.s.crossVectors(v, o); let low = 9;
    for (const w of SWING) { const u = K.u.copy(v).multiplyScalar(ca).addScaledVector(o, sa * Math.cos(w)).addScaledVector(s, sa * Math.sin(w)), h = K.f.copy(v).multiplyScalar(d).addScaledVector(u, -A), dep = (a, b) => H3.depth(fem, S.x + u.x * a + h.x * b, S.y + u.y * a + h.y * b, S.z + u.z * a + h.z * b); const bad = Math.max(dep(A * 0.65, 0) + 0.065, dep(A, 0) + 0.06, dep(A, 0.45) + 0.055, dep(A, 0.9) + 0.05, 0); if (bad < low) low = bad; if (!low) break; }
    return low + over * 0.6;
  }
  const H3 = Human;
  Fighter.prototype.turnIn = function () {
    const busy = !!(this.act || this.charging || this.prep); // (drawing back for a heavy is part of the blow: held to the small turn of standing, the chest went the other way and the left arm straight through the belly. user, 2026-12-30: "body and arm just like mess up and phase through")
    if (this._prone > 0.02) { this._ti = this._to = 0; return; }
    const U = this.upper.rotation, h = this.hold, dt = clamp(G.time - (this._tiT || 0), 0, 0.05), fem = this.look && this.look.body === 1, both = this.twohand && !this.handPot.visible && !(this._one > 0.4) && !(this.free && (this.free.L || this.free.R)); this._tiT = G.time;
    const bad = Math.max(this.armR.userData.bad || 0, both ? this.armL.userData.bad || 0 : 0), N = this._tn || (this._tn = { c: [], w: '', a: false, v: 0, u: 0 }); let best = 0, out = 0; // (at rest the weapon goes further out before the chest turns further from the face than a neck can: user, 2026-12-30)
    if ((bad > 0.03 || Math.abs(this._ti || 0) > 0.02 || this._to > 0.01) && !this.has('down') && !(this._near === false && !this.isPlayer)) {
      const gs = this.twohand && this.grips ? this.grips : [0], n = both ? 2 : 1; let low = 1e9; K.out.set(0, 0, 1).applyQuaternion(this.upper.quaternion); K.out.y = 0; K.out.normalize();
      const up = 1 - Math.exp(-dt * 14), dn = 1 - Math.exp(-dt * 1.1), nP = busy ? 5 : 3; let j = 0; if (N.w !== this.wid || N.a !== !!busy) { N.w = this.wid; N.a = !!busy; N.c.length = 0; }
      for (let pi = 0; pi < nP; pi++) { const push = PUSH[pi]; for (let i = 0; i < n; i++) K.g[i].set(0, 0, i ? (this.gripL ?? gs[1]) : this.twohand ? (this.gripAt ?? gs[0]) : 0).applyQuaternion(h.quaternion).add(h.position).addScaledVector(K.out, push);
        for (const w of TURNS) { K.q.setFromEuler(K.e.set(U.x, U.y + w, U.z, U.order)).invert(); let c = cuts(this, this.armR, K.g[0], fem); if (n > 1) c = Math.max(c, cuts(this, this.armL, K.g[1], fem)) + 0; const m = N.c[j], x = c * 24; N.c[j++] = m === undefined || busy ? x : lerp(m, x, x > m ? up : dn); } }
      // carried along, each way to stand is judged by its worst moment of the last strides: the chest turns once and stays, instead of a little with every step
      const nW = TURNS.length, cost = (i) => N.c[i] + Math.abs(TURNS[i % nW]) * 0.3 + Math.abs(TURNS[i % nW] - (this._ti || 0)) * 0.2 + PUSH[(i / nW) | 0] * (busy ? 0.9 : 1.6) + (busy ? 0 : 14 * Math.max(0, Math.abs(this.body.rotation.y + U.y + TURNS[i % nW]) - 0.62)); let bi = 0; for (let i = 0; i < j; i++) { const c = cost(i); if (c < low) { low = c; bi = i; } }
      best = TURNS[bi % nW]; out = PUSH[(bi / nW) | 0];
    } else if (N.c.length) N.c.length = 0;
    { const o = busy ? 42 : 11, e = Math.exp(-o * dt); let d = (this._ti || 0) - best, q = (N.v + o * d) * dt; this._ti = best + (d + q) * e; N.v = (N.v - o * q) * e; d = (this._to || 0) - out; q = (N.u + o * d) * dt; this._to = Math.max(0, out + (d + q) * e); N.u = (N.u - o * q) * e; } // (its speed never jumps either)
    if (Math.abs(this._ti) < 0.0005 && this._to < 0.0005) return;
    if (this._to > 0.0005) h.position.addScaledVector(K.out.set(0, 0, 1).applyQuaternion(this.upper.quaternion), this._to); U.y += this._ti; this.head.rotation.y = clamp(this.head.rotation.y - this._ti * 0.85, -1, 1);
  };
  const reach = Fighter.prototype.reachGrips;
  Fighter.prototype.reachGrips = function () {
    if (!this.skel) return reach.call(this);
    applySavedPose(this); if (typeof WalkTune !== 'undefined') WalkTune.hold(this); if (typeof Inertia !== 'undefined') Inertia.hold(this);
    if (!this.gun && (this.twohand || MELEE[this.wid]) && this.alive) this.turnIn();
    this._shaft = (this._sh3 || (this._sh3 = new THREE.Vector3())).set(0, 0, 1).applyQuaternion(this.hold.quaternion);
    reach.call(this);
    // still out of reach (a very long swing): the weapon itself comes to the hands, so they never let go of it
    const P0 = K.h0.copy(this.hold.position), md = clamp(G.time - (this._msT || 0), 0, 0.2), mk = 1 - Math.exp(-md * 30); this._msT = G.time;
    if (this.twohand && this.grips && !(this.free && (this.free.R || this.free.L))) for (let i = 0; i < 9; i++) { const a = this.armR.userData.miss, b = this.armL.userData.miss, m = this.handPot.visible || this._one > 0.05 || a.lengthSq() > b.lengthSq() ? a : b; if (m.length() < 0.012) break; this.hold.position.sub(m); reach.call(this); }
    // (outside a blow that comes and goes gently: at the edge of the reach it would tremble from frame to frame)
    { const d = K.h1.copy(this.hold.position).sub(P0), e = this._ms || (this._ms = d.clone()); const held = this._palm > 0.02, e0 = this._ms0 || (this._ms0 = d.clone()); if (this.gun && !(this._prone > 0 && this._prone < 1)) { e.copy(d); e0.copy(d); } else if (this.act && !held) { /* (in a blow too, only quicker: with both arms at the end of their reach the weapon flickered by a hand's width from picture to picture. User, 2026-12-27: "the hammer is kinda glitchy") */ const q = 1 - Math.exp(-md * 60); e0.lerp(d, q); e.lerp(e0, q); if (K.h2.copy(d).sub(e).lengthSq() > 2.5e-7) { this.hold.position.copy(P0).add(e); reach.call(this); } } else { e0.copy(e); e.lerp(d, held ? mk * 0.22 : mk); if (K.h2.copy(d).sub(e).lengthSq() > 2.5e-7) { this.hold.position.copy(P0).add(e); reach.call(this); } } }
    this._shaft = null;
    // feet stay level on the ground as far as an ankle allows
    const air = this._roll || this.has('down') || this.yOff > 0.1; const tp = this._toe; for (const l of [this.legL, this.legR]) { const t = l.rotation.x + l.userData.low.rotation.x; l.userData.foot.rotation.x = air ? 0.35 : clamp(-(t + this.body.rotation.x * 0.8) * (this.act ? 0.85 : 0.96) + (tp && !this.act ? tp[l === this.legL ? 0 : 1] : 0), this.act ? -0.75 : -0.92, 0.85); }
  };
}

// ---------- outfits on the new body ----------
Fighter.prototype.buildHuman = function (kit, kind) {
  const { body, up, skin, cloth, cloth2, armor, leather, dark, gold, tc } = kit, H = Human, self = this; H.joints(this, body, up); const hy = H.P.headY, main = this.wids[0];
  const KN = kind === 'knight', RG = kind === 'ranger', MG = kind === 'mage', RD = kind === 'raider', RO = kind === 'rogue', FE = this.look.body === 1, VO = MG && main === 'void';
  const mat = (c, o) => { const m = stdMat(c, o); self.mats.push(m); return m; }, grain = (m, t, b) => { m.map = t; m.bumpMap = t; m.bumpScale = b; return m; };
  const put = (geo, m, p, x, y, z, o) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; q.userData.noLine = true; q.position.set(x || 0, y || 0, z || 0); if (o) { if (o.s) q.scale.set(...o.s); if (o.r) q.rotation.set(...o.r); } p.add(q); return q; };
  grain(cloth, Tex.cloth(), 0.0005); grain(cloth2, Tex.cloth(), 0.0005); grain(leather, Tex.leather(), 0.0016); grain(dark, Tex.leather(), 0.0014); grain(armor, Tex.metal(), 0.0012);
  for (const m of [cloth, cloth2]) { m.color.convertSRGBToLinear().multiplyScalar(Gfx.real ? 0.42 : 0.9); if (Gfx.real) { const l = (m.color.r + m.color.g * 2 + m.color.b) / 4; m.color.lerp(new THREE.Color(l, l, l), 0.3); m.roughness = 0.95; } } // the same blue or red as the cape
  const own = (m, c) => { const q = m.clone(); if (c != null) q.color.setHex(c); self.mats.push(q); return q; }; // (skinned pieces have their own material: switching one back and forth costs time)
  const dy = (k, c) => dyeOf(this, k, c), hairC = Pieces.hair(this.look), hairM = grain(mat(hairC, { roughness: 0.62 }), Tex.locks(), 0.0012), hairP = grain(mat(hairC, { roughness: 0.62 }), Tex.locks(), 0.0012), fur = grain(mat(RD ? 0xc08a48 : 0xe8eef4, { roughness: 1 }), Tex.fur(), 0.005);
  const el = MG && this.look.skin !== 'std' ? SKINS[this.look.skin].fx : ELEMENT[main] || ELEMENT[this.wids.find(w => ELEMENT[w])] || 0xd8b25a, trim = MG ? mat(el, { roughness: 0.45, metalness: 0.35, emissive: el }) : gold; if (MG) { trim.color.convertSRGBToLinear(); trim.emissive.convertSRGBToLinear(); trim.emissiveIntensity = 0.5; } kit.trim = trim;
  const S = own(skin); S.map = H.facePaint(Tex.css(hairC, 0.8), FE ? 0 : 1, FE); S.roughness = 0.6; S.color.multiplyScalar(1.1); this.head.scale.setScalar(1.07); S.userData.skinM = skin.userData.skinM = true; this.fxMats = [cloth, cloth2, armor, skin, leather, S];
  // ---- where a point of the skin is: r = the place with all joints straight; part = which joints move it ----
  const p = (v, n) => v.part[n] || 0, leg = (v) => p(v, 'thigh') + p(v, 'shin') + p(v, 'foot'), arm = (v) => p(v, 'uarm') + p(v, 'farm') + p(v, 'hand'), fore = (v) => p(v, 'farm') + p(v, 'hand'), low = (v) => leg(v) + p(v, 'hips'), hd = (v) => p(v, 'head');
  const Y = (v) => v.r[1], hx = (v) => v.r[0], hY = (v) => v.r[1] - hy, hz = (v) => v.r[2], wob = (v, a, k) => Math.sin(v.r[0] * k + v.r[2] * k * 1.7) * a, mn = Math.min, mx = Math.max, abs = Math.abs;
  const kneeY = H.P.hipY - H.P.thigh, elbowY = H.P.shY - H.P.armA, wristY = elbowY - H.P.armW;
  const bd = (v, y, h) => [h - Y(v) + y, h + Y(v) - y], strip = (v, w) => [w - hx(v), w + hx(v)];
  const boots = (top) => (v) => mn(top - Y(v), leg(v) - 0.5), shoe = (d) => (v, Q) => H.boot(v, Q, d);
  const wear = (key, list, m) => { if (FE && !list.some(c => c !== beard)) return; H.wear(this, H.piece(kind + key + (MG ? main : '') + (FE ? 'F' : ''), FE ? list.filter(c => c !== beard) : list, FE), m); if (!this.fxMats.includes(m)) this.fxMats.push(m); };
  const scalp = [(v) => mn(hd(v) - 0.5, hY(v) - (FE ? 0.08 - clamp((0.082 - hz(v)) * 1.5, 0, 0.19) : 0.075 - clamp((0.075 - hz(v)) * 1.25, 0, 0.155)) + wob(v, 0.0015, 40)), (v) => 0.014 + 0.0075 * abs(Math.sin(Math.atan2(hx(v), hY(v) + 0.03) * 7 + hz(v) * 9)), H.flat(4), true]; // (thick locks, combed back)
  const brow = [(v) => { const a = abs(hx(v)), t = (a - 0.013) / 0.053, m = 0.0295 + Math.sin(clamp(t, 0, 1) * 2.3) * (FE ? 0.0065 : 0.0045) + (FE ? 0.0055 : 0.0015), h = (FE ? 0.0036 : 0.0054) * (1.1 - 0.62 * clamp(t, 0, 1)); return [m + h - hY(v), hY(v) - m + h, a - 0.013, 0.066 - a, hz(v) - 0.03]; }, () => (FE ? 0.0035 : 0.0055), H.flat(0.4), true];
  const beard = [(v) => mn(hd(v) - 0.35, -0.066 + mx(0, abs(hx(v)) - 0.03) * 0.75 - hY(v) + (hz(v) > 0.05 && abs(hx(v)) < 0.036 ? 0.013 : 0), hz(v) - 0.03 + wob(v, 0.002, 70), Math.hypot(hx(v) * 0.62, (hY(v) + 0.083) * 1.6) - 0.0225, hY(v) + 0.165), (v) => 0.007 + clamp((-0.072 - hY(v)) * 0.42, 0, 0.026) + 0.0032 * Math.sin(hx(v) * 170 + hY(v) * 30), H.flat(5), true];
  const mask = [(v) => mn(hd(v) - 0.3, -0.022 - hY(v) - mx(0, 0.06 - hz(v)) * 0.15, hz(v) + 0.02, hY(v) + 0.2), () => 0.01, H.flat(1.5), true];
  const headSkin = (v) => mx(hd(v) - 0.12, Y(v) - 1.6 - arm(v)), hands = (v) => fore(v) - 0.2 + mn(0, wristY + 0.09 - Y(v)) * 20;
  const cone = (r, h, n) => new THREE.ConeGeometry(r, h, n || 6), tor = (R, r, a, b, c) => new THREE.TorusGeometry(R, r, a || 6, b || 26, c || TAU), cy = (a, b, h, s, open) => new THREE.CylinderGeometry(a, b, h, s || 14, 1, !!open), sp = (r, a, b, ...k) => new THREE.SphereGeometry(r, a || 14, b || 10, ...k), la = Shape3.lathe, bx = (a, b, c) => new THREE.BoxGeometry(a, b, c);
  // long hair, for the female body: one tapering lock after another along a curve, fastened to the head
  const along2 = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * 0.8, u.getX(i) * 1.6); }; // (the strokes of the hair run down the lock)
  const lock = (pts, r, wide, k0) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => new V3(...q))), 18, 1, 7), P = g.attributes.position, c = new V3(), path = g.parameters.path, a = new V3(); for (let i = 0; i <= 18; i++) { const t = i / 18, q = r * (lerp(k0 ?? 0.55, 1, mn(1, t * 4)) * (t > 0.55 ? Math.pow(mx(0, 1 - (t - 0.55) / 0.45), 0.6) : 1) * (1 + 0.1 * Math.sin(t * 40)) + 0.03); path.getPointAt(t, c); for (let j = 0; j <= 7; j++) { const n = i * 8 + j; a.fromBufferAttribute(P, n).sub(c).multiplyScalar(q); P.setXYZ(n, c.x + a.x * (wide || 1), c.y + a.y, c.z + a.z); } } g.computeVertexNormals(); along2(g); return g; };
  const hairF = (how) => { if (!FE) return; const hd3 = this.head, both = (f) => { f(1); f(-1); };
    if (how === 'tail') { put(lock([[0, 0.07, -0.1], [0, 0.085, -0.165], [0, -0.03, -0.2], [0.005, -0.2, -0.195], [-0.005, -0.36, -0.215]], 0.047, 1.15), hairP, hd3); both((s) => put(lock([[s * 0.02, 0.06, -0.11], [s * 0.05, 0.03, -0.17], [s * 0.035, -0.12, -0.2], [s * 0.02, -0.26, -0.2]], 0.026), hairP, hd3)); put(tor(0.026, 0.009), gold, hd3, 0, 0.078, -0.135, { r: [0.5, 0, 0] }); }
    if (how === 'braid') { // three strands, one over the other
      for (let k = 0; k < 3; k++) { const pts = []; for (let i = 0; i <= 44; i++) { const t = i / 44, a = TAU * (t * 3.1 + k / 3), q = 1 - 0.38 * t; pts.push(new V3(Math.sin(a) * 0.021 * q, -0.115 - t * 0.38, -0.15 - Math.sin(mn(1, t * 1.6) * 1.6) * 0.075 + Math.sin(a * 2) * 0.012 * q)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.0195, 6), P = g.attributes.position, c = new V3(), v = new V3(); for (let i = 0; i <= 60; i++) { g.parameters.path.getPointAt(i / 60, c); for (let j = 0; j <= 6; j++) { const n = i * 7 + j; v.fromBufferAttribute(P, n).sub(c).multiplyScalar(1 - 0.4 * i / 60).add(c); P.setXYZ(n, v.x, v.y, v.z); } } along2(g); put(g, hairP, hd3); } put(cy(0.016, 0.018, 0.022, 10), gold, hd3, 0, -0.505, -0.232); put(cone(0.017, 0.07, 7), hairP, hd3, 0, -0.55, -0.232, { r: [Math.PI, 0, 0] }); }
    if (how === 'front' || how === 'tail' || how === 'hat') { const z = how === 'front' ? 0.09 : 0.062, x = how === 'front' ? 0.066 : 0.077; both((s) => { put(lock([[s * (x - 0.03), 0.075, z + 0.005], [s * (x + 0.004), 0.03, z], [s * (x + 0.012), -0.06, z - 0.004], [s * (x + 0.006), -0.15, z + 0.002], [s * (x + 0.012), how === 'tail' ? -0.19 : -0.23, z + 0.018]], 0.0135, 1, 0.7), hairP, hd3); }); }
    if (how === 'hat') both((s) => { put(lock([[s * 0.03, 0.02, -0.1], [s * 0.055, -0.06, -0.125], [s * 0.06, -0.17, -0.135], [s * 0.05, -0.32, -0.19]], 0.042, 1.1, 0.8), hairP, hd3); put(lock([[0, 0.02, -0.105], [0, -0.08, -0.135], [0, -0.2, -0.15], [0, -0.37, -0.21]], 0.04, 1.2, 0.8), hairP, hd3); }); };
  const eyes = () => { const et = H.eyeTex(['#3f93cc', '#a0622a', '#5f9a3c'][this.id % 3]), eg = sp(0.0158 * H.EYE, 18, 14), em = new THREE.MeshStandardMaterial({ map: et, roughness: 0.16, metalness: 0, envMapIntensity: 0.5, emissive: 0xffffff, emissiveMap: et, emissiveIntensity: 0.1 }); this.eyeM = em; for (const e of H.D.eyes) { const q = new THREE.Mesh(eg, em); q.position.set(e[0], e[1] - hy, e[2] - 0.035 - H.EYEZ); this.head.add(q); } };
  const hanging = (key, col, tr, em, folds, two) => { if (this.look.skin !== 'std') { key += '_' + this.look.skin; if (tr === 0xd8b25a) tr = SKINS[this.look.skin].gold; } const m = new THREE.MeshStandardMaterial({ map: Tex.hanging(key, col, tr, em, folds), side: two ? THREE.DoubleSide : THREE.FrontSide, roughness: 0.88, envMapIntensity: 0.3 }); this.mats.push(m); this.fxMats.push(m); return m; };
  this.legR3 = KN ? [0.132, 0.112, 0.09] : RD ? [FE ? 0.136 : 0.126, 0.112, 0.09] : RG ? [FE ? 0.13 : 0.125, 0.106, 0.088] : FE ? [0.13, 0.095, 0.075] : null;
  const Y0 = Cloth.Y0; let sp0 = null; // (how far the belt reaches: all cloth below starts from it)
  const belt = (off, c) => { const m = own(leather, c), key = kind + 'belt' + (MG ? main : '') + (FE ? 'F' : ''); H.wear(this, H.piece(key, [[(v) => [...bd(v, 1.085, 0.024), 0.5 - arm(v)], off, H.flat(1.4), true]], FE), m); this.fxMats.push(m); sp0 = Cloth.span(H.piece(key)[0]); };
  const buckle = () => { put(bx(0.075, 0.062, 0.016), gold, body, 0, 1.085, sp0.z1 + 0.002); put(bx(0.045, 0.036, 0.02), dark, body, 0, 1.085, sp0.z1 + 0.003); };
  const mkSkirt = (y1, r1, gap, col) => { // cloth that gives way to the legs
    const n = 9, prof = Array.from({ length: n }, (_, i) => { const q = i / (n - 1), d = q * (Y0 - y1), k = clamp((d - 0.05) / 0.3, 0, 1); const R = mx(0.236, lerp(0.2, r1, Math.pow(q, 0.85))); return [Y0 - d, 0.03 * mn(1, d / 0.12), k * k * (3 - 2 * k), R, R * lerp(0.84, 0.94, q)]; });
    const g = Cloth.ring(sp0, prof, 26, gap), m = hanging(`skirt_${kind}_${main}_${tc}`, col, MG ? el : 0xd8b25a, null, 13, true); for (let i = 0, u = g.attributes.uv; i < u.count; i++) u.setY(i, 1 - u.getY(i));
    this.skirt = new THREE.Mesh(g, m); this.skirtC = Cloth.add(this, this.skirt, { rows: n, cols: 26, gap });
  };
  const mkPanel = (w, h, m, z) => { // a strip of cloth in front
    const g = new THREE.PlaneGeometry(w, h, 4, 8), a = g.attributes.position, s = sp0; m.side = THREE.DoubleSide; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i) + Y0 - h / 2, d = Y0 - y; a.setXYZ(i, x, y, z(d, x, s)); } this.panel = new THREE.Mesh(g, m); Cloth.add(this, this.panel, { wave: 0.4, out: 0.03 });
  };
  const mkCape = (w, h, off, o) => {
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 8, 12).translate(0, -h / 2, 0), hanging(`cape_${kind}_${MG ? main : ''}_${tc}`, tc, MG ? el : 0xd8b25a, EMBLEMS[MG ? main : kind] || EMBLEMS.ranger, 5, true));
    this.capeC = { w, off, x: 0.17, y: 1.66, drop: 0.035, z: 0.125 + off, side: 0.098 + off, wrap: 1.1, ...o }; cape.castShadow = true; cape.frustumCulled = false; up.add(cape); this.cape = cape; const q = cape.geometry.attributes.position; this.capeX = []; this.capeY = []; for (let i = 0; i < q.count; i++) { this.capeX.push(q.getX(i)); this.capeY.push(q.getY(i)); }
    if (o && o.pins) for (const s of [-1, 1]) put(cy(0.024, 0.026, 0.014, 14), gold, up, s * this.capeC.x, this.capeC.y - this.capeC.drop + 0.004, -this.capeC.side, { r: [-0.6, 0, -s * 0.5] });
  };
  this.skirt = null;

  const onSkirt = (d, x, s) => { const a = this.skirtC.rest, n = this.skirtC.rows, t = clamp(d / (Y0 - a[(n - 1) * 3 + 1]), 0, 1) * (n - 1), j = mn(n - 2, Math.floor(t)), z = lerp(a[j * 3 + 2], a[j * 3 + 5], t - j), r = mx(0.2, z); return z - (r - Math.sqrt(r * r - x * x)) + 0.014; }; // (lies on the front of the skirt)

  this.foreOut = KN ? 0.034 : 0; if (MG) this.trimC = el;
  const PM = Paint.of(this), w = FE ? 0.88 : 1, on = (names, joint, s, k) => { for (const q of Paint.part(this, names, PM, joint, s < 0)) q.scale.setScalar(k || 1); }, sides = [[this.armL, 1], [this.armR, -1]]; // the finished pieces: helmets, shoulders, hats (paint.js)
  for (const [m, k] of [[armor, 'armor'], [gold, 'gold'], [leather, 'leather'], [dark, 'dark']]) Paint.tint(this, m, k);
  if (RD) { // ---- raider: fur, bare arms, hide kilt ----
    const L = own(leather, dy('dark', 0x33180c)), Dk = own(dark), pants = grain(mat(dy('dark', 0x5c4022), { roughness: 0.95 }), Tex.cloth(), 0.0005), vestM = grain(mat(dy('leather', 0x9a4e1e), { roughness: 0.82 }), Tex.leather(), 0.0016);
    const bt = boots(kneeY - 0.075), trousers = (v) => mn(1.12 - Y(v), low(v) - 0.25, Y(v) - (kneeY - 0.12)), brace = (v) => mn(fore(v) - 0.25, Y(v) - wristY, wristY + 0.17 - Y(v));
    const vest = (v) => mn(Y(v) - 1.03, 0.55 - arm(v), 1.62 - Y(v), 0.75 - hd(v), v.n[2] > 0 && !FE ? mx(abs(hx(v)) - 0.012 - mx(0, Y(v) - 1.2) * 0.2, 1.2 - Y(v)) : 1); // open at the chest
    const covered = (v) => mx(mn(bt(v), 1) - 0.03, trousers(v) - 0.05, mn(vest(v) - 0.06, 0.3 - arm(v)), brace(v) - 0.03);
    wear('skin', [[(v) => (covered(v) > 0 ? -covered(v) - 0.0001 : 0.0001), () => 0, H.faceUv]], S);
    wear('pants', [[(v) => mn(trousers(v), 0.9 - Y(v)), /* (what the kilt always hides is left out, so it can never come through) */ (v) => 0.014 + 0.006 * Math.sin(Y(v) * 46 + hx(v) * 30), H.flat(1), true]], pants);
    wear('boots', [[bt, (v, Q) => H.boot(v, Q, 0.012 + clamp((Y(v) - (kneeY - 0.15)) * 0.4, 0, 0.014)), H.flat(1), true]], L);
    wear('cuff', [[(v) => mn(leg(v) - 0.5, kneeY - 0.055 - Y(v) + wob(v, 0.006, 80), Y(v) - kneeY + 0.125 + wob(v, 0.012, 110)), (v) => 0.034 + wob(v, 0.005, 150), H.flat(3), true]], own(fur));
    wear('dark', [...[(v) => bd(v, 0.2, 0.014), (v) => bd(v, 0.29, 0.014), (v) => { const q = Y(v) - 0.105 + mx(0, hz(v)) * 0.2; return [0.016 - q, 0.016 + q]; }].map(f => [(v) => [leg(v) - 0.5, ...f(v)], () => 0.021, H.flat(2), true]), [brace, () => 0.009, H.flat(1.6), true]], Dk);
    wear('vest', [[vest, () => 0.014, H.flat(0.8), true]], vestM); wear('hair', [scalp, beard, brow], hairM); eyes(); hairF('braid');
    if (FE) { for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put(cy(0.004, 0.004, 0.075, 6), leather, up, 0, 1.2 + i * 0.05, 0.158 + i * 0.013, { r: [0, 0, s * 0.95] }); } // (her vest is laced up)
    else { put(cone(0.024, 0.1), hairP, this.head, 0, -0.205, 0.085, { r: [Math.PI - 0.1, 0, 0] }); put(cy(0.018, 0.018, 0.018, 10), gold, this.head, 0, -0.2, 0.086); }
    on('horn', this.head, 1); for (const [a, s] of sides) { on('rdsh', a, s, w); on('bracer', a.userData.tw[1], s, FE ? 0.86 : 1); }
    for (let i = 0; i < 30; i++) { const a = i / 30 * TAU, c = Math.cos(a), s = Math.sin(a); put(cone(0.045 + (i % 3) * 0.006, 0.17), fur, up, s * (0.2 + (i % 2) * 0.02), 1.6 + (i % 2) * 0.018 - abs(s) * 0.012, c * 0.125 - 0.03, { r: [c * 2.1, 0, -s * 2.0] }); } // fur over the shoulders
    belt(() => 0.028, dy('dark', 0x2c1f17)); put(cy(0.042, 0.046, 0.02, 16), gold, body, 0, 1.085, sp0.z1 + 0.004, { r: [Math.PI / 2, 0, 0] });
    mkSkirt(0.64, 0.297, 0, dy('leather', 0x8a4a1e)); mkPanel(0.17, 0.4, hanging(`tab_${kind}_${tc}`, tc, 0xd8b25a, null, 3), onSkirt); mkCape(0.4, 0.76, 0.05, { y: 1.615, z: 0.15, side: 0.125 }); return;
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

  if (KN) { // ---- knight: painted full plate over mail, tabard (the finished pieces: paint.js) ----
    const open = main === 'spear', EDGE = 1.8;
    const A = own(armor), mail = grain(mat(0x8a8d96, { roughness: 0.5, metalness: 0.65 }), Tex.mail(), 0.005), G = own(gold), L = own(leather); mail.color.setHex(Paint.color(this, 'mail')).convertSRGBToLinear();
    const cuir = (v) => mn(Y(v) - 1.1, 0.42 - arm(v), 1.655 - Y(v), 0.5 - hd(v)), up1 = (v) => p(v, 'uarm') + fore(v), front = (v) => H.smooth01((hz(v) + 0.01) / 0.06), bell = (x, w) => Math.exp(-x * x / (w * w)), side = (v) => abs(abs(hx(v)) - H.P.hipX);
    const chest = (v) => 0.024 - 0.012 * H.smooth01((Y(v) - 1.56) / 0.05) + front(v) * (1 - H.smooth01((Y(v) - 1.54) / 0.06)) * (0.020 * bell(hx(v), 0.03) + 0.017 * bell(abs(hx(v)) - 0.088, 0.05) * bell(Y(v) - 1.44, 0.11)), low1 = (v) => 1.275 + 0.055 * bell(hx(v), 0.05) - Y(v), low2 = (v) => 0.036 + front(v) * 0.022 * bell(hx(v), 0.028) + 0.10 * mx(0, 1.17 - Y(v));
    const shin = (v) => hz(v) > 0 ? 0.013 * bell(side(v), 0.022) : 0, arch = (v) => front(v) * 0.03 * bell(side(v), 0.05), legs3 = (v) => leg(v) - 0.65;
    wear('mail', [[(v) => mn(0.62 - hd(v), 0.5 - p(v, 'hand'), Y(v) - 0.16, mx(arm(v) - 0.25, 1.16 - Y(v), Y(v) - 1.6)), () => 0.007, H.flat(1.3), true]], mail);
    wear('plate', [
      [cuir, even(0.82, chest), H.flat(0.8), EDGE], [(v) => [Y(v) - 1.098, 0.42 - arm(v), low1(v)], even(0.82, low2), H.flat(0.8), EDGE], // breastplate with a ridge, and the plate below it that comes to a point
      [(v) => mn(up1(v) - 0.7, elbowY + 0.2 - Y(v), Y(v) - elbowY - 0.05), () => 0.016, H.flat(1), EDGE], [(v) => mn(fore(v) - 0.6, elbowY - 0.05 - Y(v), Y(v) - wristY - 0.02), () => 0.014, H.flat(1), EDGE],
      [(v) => mn(leg(v) - 0.72, kneeY + 0.34 - Y(v), Y(v) - kneeY - 0.055), (v) => 0.017 + shin(v) + mx(0, Y(v) - kneeY - 0.28) * 0.2, H.flat(1), EDGE], [(v) => mn(leg(v) - 0.6, kneeY - 0.05 + arch(v) - Y(v), Y(v) - 0.11), (v) => 0.014 + shin(v) + mx(0, Y(v) - kneeY + 0.09) * 0.25, H.flat(1), EDGE], // legs
      [boots(0.15), (v, Q) => { const u = (hz(v) + 0.05) / 0.042, q = u - Math.floor(u), b = H.boot(v, Q, 0.012 + 0.005 * q); if (b.p) b.c *= lerp(0.72, 1.2, q); return b; }, H.flat(1), true]
    ], A);
    wear('glove', [[(v) => mn(fore(v) - 0.5, wristY + 0.035 - Y(v)), () => 0.0055, H.flat(1.5), true]], L);
    wear('gold', [
      [(v) => [0.42 - arm(v), low1(v) + 0.004, 0.009 - low1(v), Y(v) - 1.1], even(0.82, (v) => low2(v) + 0.006), H.flat(1), 1.3], [(v) => [0.42 - arm(v), Y(v) - 1.098, 1.114 - Y(v)], even(0.82, (v) => low2(v) + 0.007), H.flat(1), 1.3], // along the edges of the plates
      [(v) => [0.43 - arm(v), arm(v) - 0.385, Y(v) - 1.33, 1.64 - Y(v), 0.18 - abs(hx(v))], even(0.82, (v) => chest(v) + 0.005), H.flat(1), 1.3],
      [(v) => { const q = kneeY - 0.058 + arch(v) - Y(v); return [legs3(v), q + 0.007, 0.007 - q]; }, (v) => 0.029 + shin(v), H.flat(1), 1.3], [(v) => [legs3(v), ...bd(v, kneeY + 0.066, 0.006)], (v) => 0.022 + shin(v), H.flat(1), 1.3], [(v) => [legs3(v), ...bd(v, 0.135, 0.007)], (v) => 0.021 + shin(v), H.flat(1), 1.3]
    ], G);
    wear('strap', [[(v) => [legs3(v), ...bd(v, 0.29, 0.011)], (v) => 0.019 + shin(v), H.flat(2), true], [(v) => [legs3(v), ...bd(v, kneeY + 0.22, 0.012)], (v) => 0.022 + shin(v), H.flat(2), true]], own(leather));
    for (const [a, s] of [[this.armL, 1], [this.armR, -1]]) { on('pauld', a, s, w); on('elbow', a.userData.low, s, w); on('cuff', a.userData.tw[1], s, FE ? 0.92 : 1); }
    on('knee', this.legL.userData.low, 1, FE ? 0.94 : 1); on('knee', this.legR.userData.low, -1, FE ? 0.94 : 1); on('gorget', up, 1); belt(even(0.82, 0.05)); buckle();
    { // skirt of plates, each with a golden edge
      const prof = [], ga = [], gr = G.color, ar = armor.color; for (let i = 0; i < 3; i++) { const y = Y0 - i * 0.055, x = i * 0.017; prof.push([y, x, 0], [y - 0.062, 0.022 + x, 0], [y - 0.062, 0.027 + x, 0], [y - 0.075, 0.029 + x, 0]); ga.push(0.62, 1.15, 2, 2); }
      const pm = own(armor); pm.side = THREE.DoubleSide; pm.vertexColors = true; this.fxMats.push(pm); const g = Cloth.ring(sp0, prof, 26, 0), n = g.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const q = ga[i % prof.length], c = q === 2 ? [gr.r / ar.r, gr.g / ar.g, gr.b / ar.b] : [q, q, q]; C.set(c, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      this.skirtC = Cloth.add(this, new THREE.Mesh(g, pm), { wave: 0, rows: prof.length, cols: 26, gap: 0 }); }
    mkPanel(0.2, 0.48, hanging(`tab_${kind}_${tc}`, tc, 0xd8b25a, EMBLEMS.knight, 3), (d, x, s) => s.z1 + 0.006 + 0.082 * mn(1, d / 0.18) - x * x * 1.6);
    hairF('braid'); if (open) { wear('skin', [[headSkin, () => 0, H.faceUv]], S); wear('hair', [beard, brow], hairM); eyes(); } on(open ? 'helmO' : main === 'sns' ? 'helm+plume+comb' : 'helm+wings+comb', this.head, 1);
    mkCape(0.46, 1.1, 0.055, { pins: 1 });
    return;
  }

  const slim = (v) => [leg(v) - 0.6, hz(v) - 0.012], band = (y, h, d) => [(v) => [leg(v) - 0.6, ...bd(v, y, h)], () => d, H.flat(2), true]; // a strap round each leg
  const knees = [(v) => [...slim(v), 0.062 - Math.hypot(abs(hx(v)) - H.P.hipX, (Y(v) - kneeY) * 0.85)], () => 0.022, H.flat(1), 1.2];
  if (RG) { // ---- musketeer: a short tight jacket under a leather chest piece, trousers, high boots, hat ----
    const jac = own(cloth), L = own(leather, dy('dark', 0x2a130a)), B = own(leather, dy('leather', 0x3f1c0e)), G = own(gold), trs = own(cloth2);
    const jF = (v) => mn(Y(v) - 0.985, 1.665 - Y(v) + arm(v), 0.5 - hd(v), mx(1 - fore(v) * 2, Y(v) - wristY - 0.04)), cuir = (v) => mn(Y(v) - 1.12, 0.4 - arm(v), 1.52 - Y(v) - 0.022 * Math.exp(-Math.pow(hx(v) / 0.08, 2)), 0.5 - hd(v)), cO = (d) => even(0.72, d);
    wear('skin', [[headSkin, () => 0, H.faceUv]], S); wear('hair' + this.id % 2, this.id % 2 ? [scalp, beard, brow] : [scalp, brow], hairM); eyes(); hairF('hat');
    wear('jacket', [[jF, even(0.6, folds(0.012, 0.002)), H.flat(1), true]], jac); wear('pants', [[(v) => mn(pantsF(kneeY - 0.06)(v), 1.02 - Y(v)), (v) => 0.008 + 0.0015 * Math.sin(Y(v) * 60 + hx(v) * 30), H.flat(1), true]], trs);
    wear('chest', [[cuir, cO(0.024), H.flat(0.8), 1.5], knees, [(v) => [leg(v) - 0.5, hx(v) < 0 ? 1 : -1, ...bd(v, 0.72, 0.017)], () => 0.016, H.flat(2), true], band(0.15, 0.013, 0.021), band(0.27, 0.013, 0.021)], B); // chest piece, knees, straps
    wear('gold', [[(v) => [0.4 - arm(v), Y(v) - 1.118, 1.13 - Y(v)], cO(0.0275), H.flat(1), 1.3], [(v) => [leg(v) - 0.6, ...bd(v, kneeY - 0.07, 0.006)], () => 0.0225, H.flat(1), 1.3]], G);
    wear('boots', [[boots(kneeY - 0.065), shoe(0.014), H.flat(1), true], [(v) => mn(fore(v) - 0.5, wristY + 0.06 - Y(v)), () => 0.005, H.flat(1.5), true], // boots, gloves
      [(v) => { const q = Y(v) - 1.36 - hx(v) * 0.95; return [0.019 - q, 0.019 + q, 0.5 - arm(v)]; }, cO(0.032), H.flat(1.4), true]], L); // the belt over the shoulder
    for (let i = 0; i < 6; i++) { const x = -0.125 + i * 0.043, y = 1.36 + x * 0.95, z = 0.024 + 0.152 * Math.sqrt(1 - Math.pow(x / 0.212, 2)) + 0.038; put(cy(0.0115, 0.0135, 0.056, 8), kit.wood, up, x, y - 0.008, z, { r: [0, 0, -0.1] }); put(cy(0.0095, 0.0095, 0.013, 8), gold, up, x + 0.003, y + 0.025, z); }
    put(bx(0.034, 0.085, 0.062), leather, this.legR, -0.098, -0.2, 0.004); put(bx(0.038, 0.026, 0.066), dark, this.legR, -0.099, -0.165, 0.004); // a pouch on the thigh
    belt(even(0.6, 0.026)); buckle();
    const hat = new THREE.Group(); hat.position.set(0, 0.066, 0.016); hat.rotation.set(-0.06, 0, 0.07); hat.scale.set(0.95, 0.95, 1.02); this.head.add(hat); on('hat', hat, 1); for (const [q, s] of sides) { on('rgsh', q, s, w * 0.86); on('bracer', q.userData.tw[1], s, FE ? 0.82 : 0.94); }
    this.capeC = {}; return; // (no cape: nothing to trip over)
  }

  if (MG) { // ---- mage: a tight suit with seams in the color of the element, wrapped arms, high boots, a hood ----
    const suit = own(cloth), T2 = own(trim), mant = own(cloth2), trs = own(cloth2), under = grain(mat({ fire: 0x3a1a12, ice: 0x2a3c52, void: 0x1e1430, life: 0x1e3626 }[main] || 0x2a2420, { roughness: 0.9 }), Tex.cloth(), 0.0005), Dk = own(dark); this.fxMats.push(under);
    const end = elbowY - 0.05, top = kneeY - 0.045, sF = (v) => mn(Y(v) - 0.985, 1.68 - Y(v) + arm(v), 0.55 - hd(v), mx(1 - fore(v) * 2, Y(v) - end)), wd = (v) => 0.028 + clamp(Y(v) - 1.08, 0, 0.5) * 0.13, turn = (v) => abs(Math.atan2(hx(v), hz(v)));
    const mQ = (v) => Y(v) - 1.5 + (hz(v) > 0 ? 0.055 * Math.exp(-Math.pow(hx(v) / 0.075, 2)) : 0), mD = (v) => 0.024 + clamp((1.6 - Y(v)) * 0.1, 0, 0.01), sO = (d) => even(0.6, d);
    if (VO) wear('shade', [[headSkin, () => 0, H.flat(1)]], own(dark, 0x0b0910)); else wear('skin', [[headSkin, () => 0, H.faceUv]], S);
    wear('hands', [[hands, () => 0, H.flat(1)]], own(skin, VO ? 0x3c3148 : null));
    if (VO) { const em = new THREE.MeshBasicMaterial({ color: 0xc070ff }); for (const e of H.D.eyes) { const q = new THREE.Mesh(sp(0.017, 10, 8), em); q.position.set(e[0], e[1] - hy, e[2] - 0.03); q.scale.set(1.25, 0.6, 0.8); this.head.add(q); } } else eyes();
    if (main === 'fire' || (FE && !VO)) { wear('hair', [scalp, beard, brow], hairM); if (!FE) put(cone(0.042, 0.17, 8), hairP, this.head, 0, -0.215, 0.082, { r: [Math.PI - 0.15, 0, 0] }); } else if (!VO) wear('brow', [brow], hairM);
    hairF('front');
    wear('suit', [[sF, sO((v) => 0.012 + 0.002 * Math.sin(Y(v) * 50 + hx(v) * 26)), H.flat(1), true]], suit); wear('mantle', [[(v) => mn(mQ(v), 1.7 - Y(v) + arm(v), 0.55 - hd(v), 0.45 - fore(v)), even(0.5, mD), H.flat(1)]], mant);
    wear('pants', [[(v) => mn(pantsF(top - 0.03)(v), 1.02 - Y(v)), (v) => 0.008 + 0.0015 * Math.sin(Y(v) * 60 + hx(v) * 30), H.flat(1), true]], trs);
    wear('under', [[(v) => [wd(v) - hx(v), wd(v) + hx(v), hz(v) - 0.04, Y(v) - 0.99, 1.56 - Y(v)], sO(0.0175), H.flat(1), true], [(v) => [turn(v) - 1.2, 1.95 - turn(v), 0.3 - arm(v), Y(v) - 0.99, 1.43 - Y(v)], sO(0.0165), H.flat(1), true], // down the front, and the sides: they make it slim
      [(v) => mn(fore(v) - 0.4, Y(v) - wristY - 0.012, end + 0.012 - Y(v)), (v) => 0.007 + 0.002 * abs(Math.sin((Y(v) + hx(v) * 0.35) * 110)), H.flat(1), true], ...(main === 'ice' ? [mask] : [])], under); // wrapped forearms
    wear('trim', [...[-1, 1].map(s => [(v) => { const q = s * hx(v) - wd(v); return [0.0055 - q, 0.0055 + q, hz(v) - 0.04, Y(v) - 0.99, 1.56 - Y(v)]; }, sO(0.0205), H.flat(1), true]), [(v) => { const q = mQ(v); return [q, 0.013 - q, 0.55 - hd(v), 0.45 - fore(v)]; }, even(0.5, (v) => mD(v) + 0.004), H.flat(1), true],
      [(v) => [fore(v) - 0.35, Y(v) - end + 0.002, 0.012 - Y(v) + end], () => 0.0155, H.flat(1), true], [(v) => [leg(v) - 0.6, ...bd(v, top - 0.004, 0.006)], () => 0.0195, H.flat(1), true], [(v) => [leg(v) - 0.6, abs(hx(v)) - H.P.hipX - 0.02, 0.0055 - hz(v), 0.0055 + hz(v), Y(v) - kneeY - 0.02, 0.97 - Y(v)], () => 0.0115, H.flat(1), true]], T2);
    wear('boots', [[boots(top), shoe(0.013), H.flat(1), true], knees], Dk); wear('strap', [band(0.15, 0.012, 0.02), band(0.27, 0.012, 0.02), [(v) => [leg(v) - 0.5, hx(v) > 0 ? 1 : -1, ...bd(v, 0.72, 0.015)], () => 0.016, H.flat(2), true]], own(leather));
    put(new THREE.OctahedronGeometry(0.026), trim, up, 0, 1.475, 0.186, { s: [1, 1.3, 0.55] }); belt(sO(0.026)); buckle();
    if (main === 'ice') { for (let i = 0; i < 5; i++) { const q = Math.PI + (i - 2) * 0.42; put(cone(0.02, 0.19 - abs(i - 2) * 0.04, 5), trim, up, Math.sin(q) * 0.17, 1.72, Math.cos(q) * 0.15 - 0.01, { r: [-0.55 * Math.cos(q + Math.PI), 0, -Math.sin(q) * 0.75] }); } for (let i = 0; i < 18; i++) { const q = i / 18 * TAU; put(sp(0.036, 8, 6), fur, up, Math.sin(q) * 0.135, 1.655 - 0.02 * abs(Math.sin(q)), Math.cos(q) * 0.108 - 0.004); } } // small ice crystals behind the neck, fur
    if (VO) for (const [q, s] of [[this.armL, 1], [this.armR, -1]]) for (let i = 0; i < 2; i++) put(cone(0.022 - i * 0.004, 0.15 - i * 0.04, 5), trim, q, s * (0.01 + i * 0.045), 0.1 - i * 0.04, -0.03 + i * 0.02, { r: [-0.35, 0, -s * (0.35 + i * 0.35)] }); // spikes
    { const b = this.book = new THREE.Group(); b.rotation.y = 1.95; body.add(b); put(bx(0.095, 0.115, 0.034), leather, b); put(bx(0.1, 0.014, 0.038), trim, b, 0, 0.022, 0); } // the spell book
    const h = new THREE.Group(); h.position.set(0, -0.012, 0.022); h.scale.set(0.9, 0.95, 0.96); this.head.add(h); // hood
    on(main === 'ice' ? 'hood+hoodF' : 'hood', h, 1); for (const [q, s] of sides) on('mshoul', q, s, w * 0.82);
    mkPanel(0.14, 0.27, hanging(`tab_${kind}_${main}_${tc}`, tc, el, null, 2), (d, x, s) => s.z1 - 0.002 + 0.012 * mn(1, d / 0.1) - x * x * 1.6); this.capeC = {}; return; // (no cape: nothing to trip over)
  }

  // ---- rogue: dark hood and mask, light leather ----
  const L = own(leather, dy('leather', 0x3a2a20)), sl = own(cloth2), Dk = own(dark), rv = (v) => mn(Y(v) - 1.04, 0.5 - arm(v), 1.65 - Y(v), 0.5 - hd(v));
  wear('skin', [[headSkin, () => 0, H.faceUv]], S); wear('brow', [brow], hairM); eyes(); wear('sleeve', [[(v) => mn(arm(v) - 0.25, Y(v) - wristY - 0.1), folds(0.012, 0.003), H.flat(1), true], [pantsF(kneeY - 0.12), () => 0.012, H.flat(1), true]], sl);
  wear('leather', [[rv, even(0.35, 0.018), H.flat(0.8), true], [boots(kneeY - 0.05), shoe(0.018), H.flat(1), true]], L); wear('dark', [mask, [(v) => mn(fore(v) - 0.4, wristY + 0.15 - Y(v)), () => 0.007, H.flat(1.5), true], [(v) => { const q = Y(v) - 1.36 - hx(v) * 0.95; return [0.02 - q, 0.02 + q, 0.6 - arm(v)]; }, even(0.35, 0.027), H.flat(1.4), true]], Dk);
  put(sp(0.156, 22, 14, Math.PI / 2 + 0.85, TAU - 1.7, 0, Math.PI * 0.8), dark, this.head, 0, 0.005, 0.012, { s: [0.95, 1.1, 1.1] }); dark.side = THREE.DoubleSide; belt(even(0.35, 0.03)); buckle(); mkPanel(0.17, 0.4, hanging(`tab_${kind}_${tc}`, tc, 0xd8b25a, null, 3), (d, x, s) => s.z1 - 0.004 + 0.014 * mn(1, d / 0.1) - x * x * 1.6); mkCape(0.44, 0.78, 0.035, { y: 1.65 });
};
{ const old = Fighter.prototype.buildOutfit; Fighter.prototype.buildOutfit = function (kit) { const k = this.outfit = OUTFIT[this.wids[0]] || 'knight'; return Human.has(k) ? this.buildHuman(kit, k) : old.call(this, kit); }; }
