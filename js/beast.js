'use strict';
// ================= Cinderhorn: the antlered beast of the training ground (user's picture, 2026-12-23) =================
// It prowls its own corner, watches you, roars now and then and swipes at the air when you come close. It never hurts anybody and never dies: a big, moving target.
// The shape is made by dev/beast/make.py (models/beast.gz, loaded only when you go to Practice). Everything it does is worked out here, on every picture: four planted feet, a spine that follows them.
const Beast = (() => {
  const SIZE = 1.12; let data = null, wait = null; // (metres of the model to metres of the game)
  const load = () => wait || (wait = fetch('models/beast.gz?v=1').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(z => { const h = new Uint8Array(z, 0, 2); return h[0] === 31 && h[1] === 139 ? new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : z; }).then(b => { // (some servers unpack it themselves)
    const d = new DataView(b), L = d.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, L))), n = H.n, t = H.t; let o = 8 + L; const raw = new Uint8Array(b);
    const get = (count, cols, wide, to) => { const N = count * cols; for (let c = 0, i = 0; c < cols; c++) for (let k = 0, v = 0; k < count; k++, i++) { let q = 0; for (let w = 0; w < wide; w++) q |= raw[o + i + N * w] << (8 * w); v = (v + q) | 0; to[k * cols + c] = v; } o += N * wide; return to; }; // (every number is the step from the one before)
    const P16 = get(n, 3, 2, new Int16Array(n * 3)), P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = P16[i] / 8000;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(get(t, 3, 4, new Uint32Array(t * 3)), 1));
    for (const [k, C, s, norm] of [['normal', Int8Array, 3, true], ['color', Uint8Array, 3, true], ['beastX', Uint8Array, 4, true], ['skinIndex', Uint8Array, 4, false], ['skinWeight', Uint8Array, 4, true]]) g.setAttribute(k, new THREE.BufferAttribute(get(n, s, 1, new C(n * s)), s, norm));
    g.boundingSphere = new THREE.Sphere(new V3(0, 1.4, 0), 3.2); g.userData.keep = true; return (data = { g, bones: H.bones });
  }).catch(() => { wait = null; return null; }));
  // skin with a short coat, rock, and cracks with fire behind them that breathes
  function material() {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.3 }); Paint.on(m, { stroke: 0.26, size: 1.7, shade: 0.82, edge: 1 }); const paint = m.onBeforeCompile, U = m.userData.u = { uT: { value: 0 }, uHeat: { value: 1 }, uWind: { value: new V3() } };
    m.onBeforeCompile = (s) => {
      paint(s); Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 beastX; varying vec4 vBX; uniform float uT; uniform vec3 uWind;\nvoid main() {\n vBX = beastX;')
        .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n { float k = beastX.z; k *= k; transformed += k * (uWind + vec3(sin(uT * 2.1 + position.z * 5.0 + position.x * 3.0), 0.35 * sin(uT * 2.7 + position.x * 7.0), cos(uT * 1.7 + position.y * 6.0)) * 0.022); }');
      s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec4 vBX; uniform float uT; uniform float uHeat;
vec3 bh(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
float cracks(vec3 p) { vec3 i = floor(p), f = p - i; float a = 9.0, b = 9.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(x, y, z), r = g + bh(i + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
void main() {`)
        .replace('#include <color_fragment>', `#include <color_fragment>
 diffuseColor.rgb = pow(diffuseColor.rgb, vec3(2.2)); float bG = min(vBX.y * 2.0, 1.0), bEye = step(1.6, vBX.y * 2.008), bC = 1.0, bN = texture2D(uBrush, vPB.zy * vec2(1.3, 3.6) + vPB.x * 1.9).r - 0.5, bN2 = texture2D(uBrush, vPB.xy * 6.5 + vPB.z * 5.1).r - 0.5;
 diffuseColor.rgb *= (0.42 + 0.58 * smoothstep(0.1, 0.9, vBX.w)) * (1.0 + bN * 0.75 + bN2 * 0.6);
 if (bG > 0.04 && bEye < 0.5) { vec3 q = vPB * 7.5 + (texture2D(uBrush, vPB.zy * 0.9).r - 0.5) * 1.3; bC = cracks(q); }
 float bL = bG * (1.0 - smoothstep(0.0, 0.03 + 0.06 * bG, bC)), bH = bG * (1.0 - smoothstep(0.0, 0.42, bC)); diffuseColor.rgb *= 1.0 - 0.45 * bH;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.5, vBX.x);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 { float pl = 0.72 + 0.28 * sin(uT * 1.6 - vPB.z * 2.2 + vPB.y * 1.5) + 0.12 * sin(uT * 7.0 + vPB.x * 9.0); totalEmissiveRadiance += (vec3(2.1, 0.42, 0.045) * bL * bL + vec3(0.6, 0.045, 0.006) * bH * 0.36) * pl * uHeat + mix(vec3(0.5, 0.0, 0.0), vec3(1.7, 0.05, 0.008), pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0)) * bEye * (0.7 + 0.3 * uHeat); }`).replace('vec3(0.46, 0.62, 0.92)', 'vec3(0.62, 0.42, 0.36) * (0.35 + 0.65 * smoothstep(0.02, 0.2, diffuseColor.r))');
    };
    m.customProgramCacheKey = () => 'beast'; return m;
  }
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), eul = new THREE.Euler();
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, bump = (t, a, b, c, d) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));

  class Rig {
    constructor() {
      const B = this.B = {}, list = [], root = this.root = new THREE.Group(); this.rest = {}; for (const [n, p, at] of data.bones) { const b = B[n] = new THREE.Bone(); b.name = n; const r = this.rest[n] = new V3(...at); const par = p < 0 ? null : data.bones[p][0]; b.position.copy(r); if (par) { b.position.sub(this.rest[par]); B[par].add(b); } else root.add(b); b.home = b.position.clone(); b.par = par; list.push(b); }
      this.mat = material(); this.skel = new THREE.Skeleton(list, list.map(b => new THREE.Matrix4().makeTranslation(-this.rest[b.name].x, -this.rest[b.name].y, -this.rest[b.name].z)));
      const m = this.mesh = new THREE.SkinnedMesh(data.g, this.mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); m.bind(this.skel, new THREE.Matrix4());
      this.W = {}; for (const n in B) this.W[n] = { p: new V3(), q: new THREE.Quaternion() }; // (each bone's place in the beast's own space, worked out along the way)
      this.legs = [['thighL', 'shankL', 'metaL', 'toesL', 0], ['uarmL', 'farmL', 'handL', 'fingL', 0.25], ['thighR', 'shankR', 'metaR', 'toesR', 0.5], ['uarmR', 'farmR', 'handR', 'fingR', 0.75]].map(([a, b, c, d, ph]) => ({ a, b, c, d, ph, fore: a[0] === 'u', side: a.endsWith('L') ? 1 : -1, foot: new V3(), lift: 0 }));
      this.ph = 0; this.go = 0; this.turn = 0; this.look = [0, 0]; this.sway = [0, 0]; this.jaw = 0; this.heat = 1; this.t = Math.random() * 9;
    }
    fk(n) { const b = this.B[n], w = this.W[n], p = b.par && this.W[b.par]; if (p) { w.p.copy(b.position).applyQuaternion(p.q).add(p.p); w.q.copy(p.q).multiply(b.quaternion); } else { w.p.copy(b.position); w.q.copy(b.quaternion); } return w; }
    rot(n, x, y, z) { this.B[n].quaternion.setFromEuler(eul.set(x, y, z, 'YXZ')); this.fk(n); }
    aim(n, child, to) { // turns a bone so that its child comes to lie at `to`
      const b = this.B[n], w = this.W[n], r = Rig.r.copy(this.B[child].home).normalize(), d = Rig.d.copy(to).sub(w.p).normalize(); q1.copy(this.W[b.par].q); r.applyQuaternion(q1); q2.setFromUnitVectors(r, d); w.q.copy(q2).multiply(q1); b.quaternion.copy(q1).invert().multiply(w.q); this.fk(child);
    }
    two(n, m, e, to, pole) { // shoulder or hip, elbow or knee, wrist or hock: bends towards the pole
      const s = this.fk(n).p, A = this.B[m].home.length(), B = this.B[e].home.length(), D = Rig.a.copy(to).sub(s), L = clamp(D.length(), Math.abs(A - B) + 0.02, (A + B) * 0.997); D.normalize(); const c = (A * A + L * L - B * B) / (2 * A * L), h = Math.sqrt(Math.max(0, 1 - c * c)) * A, P = Rig.b.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
      const k = Rig.c.copy(s).addScaledVector(D, c * A).addScaledVector(P, h), T = Rig.e.copy(s).addScaledVector(D, L); this.aim(n, m, k); this.aim(m, e, T);
    }
    // o: speed (m/s forward), turn (rad/s), look [side, up] in radians, roar and swipe = seconds since they began (or -1), side of the swipe, ground(x, z) = height there in the beast's own space, down 0..1
    pose(dt, o) {
      const B = this.B, R = this.rest, t = (this.t += dt), k = (r) => 1 - Math.exp(-dt * r); this.go += (clamp(Math.abs(o.speed) / 0.9 + Math.abs(o.turn) * 0.7, 0, 1) - this.go) * k(6); this.turn += (o.turn - this.turn) * k(5); const go = this.go, back = o.speed < -0.05 ? -1 : 1, STR = 0.62 + 0.1 * clamp(Math.abs(o.speed), 0, 3), D = 0.66;
      this.ph = (this.ph + back * dt * Math.max(Math.abs(o.speed), Math.abs(this.turn) * 0.62) * D / STR + 1) % 1; const ph = this.ph * TAU, br = Math.sin(t * 1.5), roar = o.roar >= 0 ? o.roar : -1, inn = roar < 0 ? 0 : bump(roar, 0, 0.55, 0.62, 0.85), out = roar < 0 ? 0 : bump(roar, 0.62, 0.86, 2.0, 2.7), sw = o.swipe >= 0 ? o.swipe : -1, up = sw < 0 ? 0 : bump(sw, 0, 0.42, 0.44, 0.62), hit = sw < 0 ? 0 : bump(sw, 0.42, 0.58, 0.72, 1.15), down = o.down || 0;
      for (let i = 0; i < 2; i++) this.look[i] += (clamp(o.look[i], -[0.95, 0.4][i], [0.95, 0.4][i]) - this.look[i]) * k(3.2);
      // ---- the feet: each stays where it stands while the body passes over it, then swings forward low over the ground
      for (const l of this.legs) {
        const p = ((this.ph + l.ph) % 1 + 1) % 1, stand = p < D, u = stand ? p / D : (p - D) / (1 - D), e = u * u * (3 - 2 * u), z = stand ? 0.5 - u : -0.5 + e, r = R[l.fore ? l.d : l.d], yaw = this.turn * z * 0.5 * go; l.lift = stand ? 0 : Math.sin(u * Math.PI) * go; l.u = u; l.stand = stand; if (stand && l.was === false && go > 0.35 && this.onStep) this.onStep(l); l.was = stand;
        const f = l.foot.set(r.x * (l.fore ? 0.86 : 0.95), r.y, r.z + z * STR * go * back + (l.fore ? 0.02 : 0));
        if (!o.at) { if (yaw) f.applyAxisAngle(Y, yaw); }
        else { // (a paw on the ground stays exactly where it came down; in the air it goes from there to where the next step will need it)
          const [wx, wz, wy] = o.at, S = SIZE, c = Math.cos(wy), s = Math.sin(wy), out = (v) => [wx + (v.x * c + v.z * s) * S, wz + (v.z * c - v.x * s) * S], into = (q) => { const x = (q[0] - wx) / S, y = (q[1] - wz) / S; return [x * c - y * s, x * s + y * c]; };
          if (!l.w || Math.hypot(l.w[0] - wx, l.w[1] - wz) > 4) l.w = l.s = out(f);
          const lead = clamp(this.turn * 0.5 * D * STR / Math.max(0.35, Math.abs(o.speed), Math.abs(this.turn) * 0.62), -0.6, 0.6) * go;
          if (stand) { f.applyAxisAngle(Y, lead * (1 - 2 * u)); const q = into(l.w), nx = f.x, nz = f.z, dx = q[0] - nx, dz = q[1] - nz, m = Math.hypot(dx, dz), most = 0.42; f.x = q[0]; f.z = q[1]; if (m > most) { f.x = nx + dx / m * most; f.z = nz + dz / m * most; l.w = out(f); } l.s = l.w; }
          else { f.z = r.z + 0.5 * STR * go * back + (l.fore ? 0.02 : 0); f.applyAxisAngle(Y, lead); const q = into(l.s); f.x = lerp(q[0], f.x, e); f.z = lerp(q[1], f.z, e); l.w = out(f); }
        }
        f.y = r.y + o.ground(f.x, f.z) + l.lift * (l.fore ? 0.2 : 0.13);
      }
      // ---- the trunk: carried by the feet, breathing, coiling back for a roar and thrown forward with it
      const g = this.legs, hy = (g[0].foot.y + g[2].foot.y) / 2 - R.toesL.y, sy = (g[1].foot.y + g[3].foot.y) / 2 - R.fingL.y, slope = Math.atan2(sy - hy, 1.1), bob = Math.sin(ph * 2) * 0.018 * go, sag = -0.05 * go - 0.02 - 0.5 * down;
      B.hips.position.copy(B.hips.home); B.hips.position.y += (hy * 0.8 + sy * 0.2) + sag + bob + br * 0.006 - inn * 0.1 - up * 0.04; B.hips.position.z += -inn * 0.14 + out * 0.09 - up * 0.08 + hit * 0.1; B.hips.position.x = Math.sin(ph) * 0.028 * go;
      this.rot('hips', -slope * 0.8 - inn * 0.1 + out * 0.06 - up * 0.05, Math.sin(ph) * 0.06 * go + this.turn * -0.05, Math.sin(ph) * 0.045 * go);
      this.rot('spine', -inn * 0.1 + out * 0.05 + br * 0.008 - up * 0.1 + hit * 0.06, this.turn * 0.12 - Math.sin(ph) * 0.05 * go + o.side * (hit * 0.16 - up * 0.14), -Math.sin(ph) * 0.04 * go); this.rot('chest', -inn * 0.12 + out * 0.1 + br * 0.012 - up * 0.1 + hit * 0.12, this.turn * 0.12 - Math.sin(ph) * 0.05 * go + o.side * (hit * 0.2 - up * 0.16), -Math.sin(ph + 0.6) * 0.045 * go - o.side * up * 0.08);
      const nod = Math.sin(ph * 2 + 0.7) * 0.03 * go, tr = out * (Math.sin(t * 41) * 0.012 + Math.sin(t * 27) * 0.012), low = 0.12 + 0.1 * go;
      this.rot('neck', low - this.look[1] * 0.5 + nod + slope * 0.4 - inn * 0.3 + out * 0.1 + hit * 0.08, this.look[0] * 0.5 + tr, 0); this.rot('head', -low * 0.5 - this.look[1] * 0.5 - nod + slope * 0.4 - inn * 0.12 - out * 0.16 + br * 0.01, this.look[0] * 0.5, tr + Math.sin(t * 0.7) * 0.03 + o.side * hit * 0.1);
      const jaw = 0.1 + 0.035 * br + inn * 0.16 + out * (0.62 + 0.05 * Math.sin(t * 33)) + hit * 0.28 + (o.pant || 0); this.jaw += (jaw - this.jaw) * k(22); this.rot('jaw', this.jaw, 0, 0);
      // ---- the tail follows late, like a whip
      const ty = -this.turn * 0.24 + Math.sin(ph) * 0.07 * go + Math.sin(t * 0.9) * 0.07; this.sway[0] += (ty - this.sway[0]) * k(4); for (let i = 0; i < 6; i++) this.rot('tail' + i, 0.03 * Math.sin(t * 1.3 - i * 0.6) - out * 0.07 + (i < 2 ? 0.04 : -0.02), this.sway[0] + Math.sin(t * 1.15 - i * 0.75) * (0.035 + 0.02 * i), 0);
      // ---- legs onto their feet
      for (const l of g) {
        const f = l.foot;
        if (l.fore) {
          const mine = o.side === l.side, U = mine ? up : 0, S = mine ? hit : 0, free = Math.max(U, S), li = l.lift, d = Rig.f.copy(B[l.d].home), pitch = li * 0.75 - (l.stand ? Math.max(0, l.u - 0.7) * 1.1 * go * back : 0); d.applyAxisAngle(X, pitch); const w = Rig.g.copy(f).sub(d);
          if (free > 0) { w.lerp(Rig.h.set(l.side * 0.98, 1.72, 0.86), U * (1 - S)); w.lerp(Rig.h.set(-l.side * 0.18, 0.78, 1.18), S * 0.92); }
          this.two(l.a, l.b, l.c, w, Rig.i.set(l.side * 0.5, 0.05 - free * 1.5, -1 + free * 0.5)); const c = this.W[l.c]; q2.setFromAxisAngle(X, pitch - U * 0.9 + S * 0.55); if (free > 0) q2.premultiply(q1.setFromAxisAngle(Y, -l.side * S * 0.7)); c.q.copy(q2); B[l.c].quaternion.copy(this.W[l.b].q).invert().multiply(q2); this.fk(l.d);
          B[l.d].quaternion.setFromAxisAngle(X, li * 0.5 - pitch * 0.6 - U * 0.5 + S * 0.35); this.fk(l.d);
        } else {
          const tip = (l.stand ? Math.max(0, l.u - 0.62) * 1.5 * back : l.lift * 0.55) * go, d = Rig.f.copy(B[l.d].home).applyAxisAngle(X, tip); const w = Rig.g.copy(f).sub(d); this.two(l.a, l.b, l.c, w, Rig.i.set(l.side * 0.22, 0.1, 1)); this.aim(l.c, l.d, f);
          q2.setFromAxisAngle(X, l.stand ? 0 : l.lift * 0.5); B[l.d].quaternion.copy(this.W[l.c].q).invert().multiply(q2);
        }
      }
      this.heat += (1 + inn * 0.6 + out * 1.5 + hit * 0.5 + (o.hurt || 0) * 1.1 - this.heat) * k(7); const u = this.mat.userData.u; u.uT.value = t; u.uHeat.value = this.heat; u.uWind.value.set(-this.turn * 0.05, bob * 0.6, -clamp(o.speed, 0, 3) * 0.035 - out * 0.06);
    }
  }
  for (const k of 'abcdefghir') Rig[k] = new V3();
  return { load, Rig, SIZE, get ready() { return !!data; } };
})();

// A fighter to everything that hits it, a beast to the eye
class BeastFighter extends Fighter {
  constructor(team = 1, hp = 3000) { // (team 2 = the one in the wars: beastwar.js)
    super(team, ['gaxe'], 'Cinderhorn', false); this.beast = true; this.boss = team === 2; this.radius = 0.95; this.plateY = 3.35; this.maxHp = this.hp = hp; this.roarT = this.swipeT = -1; this.side = 1;
    const hide = new THREE.Group(); hide.visible = false; for (const o of [...this.group.children]) if (![this.ring, this.stars, this.rootFx, this.aura, this.blob].includes(o)) hide.add(o); this.group.add(hide); if (this.trail) this.trail.mesh.visible = false;
    this.ring.scale.setScalar(2.3); this.blob.scale.setScalar(2.6); this.stars.position.y = 3.3; this.rootFx.scale.setScalar(2); this.aura.scale.multiplyScalar(1.9);
    const self = this, sp = new V3(); this.cap = { r: 0.72, get y0() { return self.pos.y + 0.12; }, get y1() { return self.pos.y + (self.has('down') ? 1.5 : 2.15); }, get x() { return self.mid(sp).x; }, get z() { return self.mid(sp).z; } };
    Beast.load().then(ok => { if (this.dropped) return; if (!ok) { this.gone = true; this.alive = false; this.group.visible = false; return; } const rig = this.rig = new Beast.Rig(); rig.root.scale.setScalar(Beast.SIZE / MODEL_S); this.group.add(rig.root); rig.onStep = (l) => this.step(l); if (this.boss) rig.mesh.frustumCulled = true; this.setOpacity(1); });
  }
  // long as it is, shots meet the part of its back that is nearest to the line they fly along
  mid(o) { const p = G.actor && G.actor !== this && G.actor.aimDir ? G.actor : G.player, s = Math.sin(this.yaw), c = Math.cos(this.yaw); let k = 0; if (p && p.aimDir) { const dx = p.aimDir.x, dz = p.aimDir.z, L = Math.hypot(dx, dz) || 1, nx = dz / L, nz = -dx / L, e = s * nx + c * nz, w = (p.pos.x - this.pos.x) * nx + (p.pos.z - this.pos.z) * nz; if (Math.abs(e) > 0.12) k = clamp(w / e, -0.75, 0.85); } return o.set(this.pos.x + s * k, 0, this.pos.z + c * k); }
  chest() { return new V3(this.pos.x + Math.sin(this.yaw) * 0.3, this.pos.y + 1.55, this.pos.z + Math.cos(this.yaw) * 0.3); }
  tryDodge() { } tryLight() { }
  step(l) { if (G.state !== 'fight') return; const y = this.yaw, w = Beast.SIZE, x = l.foot.x * w, z = l.foot.z * w, p = new V3(this.pos.x + x * Math.cos(y) + z * Math.sin(y), 0, this.pos.z - x * Math.sin(y) + z * Math.cos(y)); p.y = groundH(p.x, p.z) + 0.03; Net.mute++; try { Sfx.play('beastStep', l.fore ? 0.8 : 0.55, p); } finally { Net.mute--; } } // (every screen hears its own steps)
  roar() { if (this.roarT >= 0 || this.has('stun')) return; this.roarT = 0; Sfx.play('beastRoar', 1, this.chest()); }
  swipe() { if (this.roarT >= 0 || this.swipeT >= 0 || this.has('stun')) return; this.swipeT = 0; this.side = -this.side; Sfx.play('beastGrowl', 0.7, this.chest()); }
  setOpacity(o) { super.setOpacity(o); if (this.rig) { this.rig.mat.opacity = o; this.rig.mat.transparent = o < 1; } }
  animate(dt) {
    this.mend(); const g = this.group; g.position.copy(this.pos); this.seenYaw = this.yaw; g.rotation.set(0, this.yaw, 0); this.showFlash(dt); if (this.jolt) { this.hurt = Math.min(1, (this.hurt || 0) + this.jolt.a * 0.8); this.jolt = null; } this.hurt = Math.max(0, (this.hurt || 0) - dt * 2.4);
    this.stars.visible = this.has('stun'); this.stars.rotation.y += dt * 4; this.rootFx.visible = this.has('root'); this.aura.visible = false; const R = this.rig; if (!R) return; if (this.boss && this._far && d2(this.pos, camera.position) > 75) { this._by = null; if (this.roarT >= 0 && (this.roarT += dt) > 2.8) this.roarT = -1; if (this.swipeT >= 0 && (this.swipeT += dt) > 1.2) this.swipeT = -1; return; } this._far = true; // (too far off to see how it moves)
    if (this.roarT >= 0 && (this.roarT += dt) > 2.8) this.roarT = -1; if (this.swipeT >= 0) { const was = this.swipeT; this.swipeT += dt; if (was < 0.44 && this.swipeT >= 0.44 && !Net.isClient) Sfx.play('hamSwing', 0.8, this.chest()); if (this.swipeT > 1.2) this.swipeT = -1; }
    this.look3(dt, 0);
  }
  look3(dt, dead) { // the whole body for this picture
    const R = this.rig; if (!R) return;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), v = this.velEst, still = v.length() > 20, sp = still ? 0 : v.x * s + v.z * c, tn = this._by == null ? 0 : clamp(wrapAngle(this.yaw - this._by) / Math.max(dt, 0.004), -3, 3); this._by = this.yaw; const p = dead ? null : this.boss ? this.foe || G.player : G.player, S = Beast.SIZE, at = p && p.alive ? wrapAngle(yawTo(this.pos, p.pos) - this.yaw) : 0, d = p ? d2(this.pos, p.pos) : 99, sees = Math.abs(at) < 1.9 && d < 17;
    if (R.mat.emissive) { const f = this.flash * this.flash * 0.05; R.mat.emissive.setRGB(f, f * 0.42, f * 0.2); }
    this._sp = lerp(this._sp || 0, sp / S, 1 - Math.exp(-dt * 10)); // (in lengths of the beast)
    this.dn = lerp(this.dn || 0, dead || this.has('down') ? 1 : 0, 1 - Math.exp(-dt * (dead ? 3.5 : 8)));
    R.pose(dt, { at: [this.pos.x, this.pos.z, this.yaw], speed: this.has('stun') ? 0 : this._sp, turn: tn, look: sees ? [at, clamp(Math.atan2(p.pos.y + 1.2 - this.pos.y - 1.75, Math.max(1, d)), -0.4, 0.4)] : [0, 0], roar: this.roarT, swipe: this.swipeT, side: this.side, hurt: this.hurt, down: this.dn, pant: this.hurt * 0.3, ground: (x, z) => (groundH(this.pos.x + (x * c + z * s) * S, this.pos.z + (z * c - x * s) * S) - this.pos.y) / S });
    if (!dead && R.heat > 0.4 && Math.random() < dt * (5 + 14 * (R.heat - 1))) { const k = rand(-0.9, 0.6), a = rand(-0.25, 0.25); G.fx.particle(new V3(this.pos.x + s * k + c * a, this.pos.y + rand(1.7, 2.3), this.pos.z + c * k - s * a), new V3(rand(-0.3, 0.3), rand(0.5, 1.4), rand(-0.3, 0.3)), pick([0xff6a1a, 0xffa040, 0xff3a10]), 0.035, rand(0.7, 1.5), -0.4); }
  }
}
// what it does with its day
class BeastMind extends Dummy {
  constructor(f, home) { super(f); this.home = home; this.reset(); }
  reset() { this.to = null; this.rest = 1.5; this.nextRoar = 5; this.near = false; this.calm = 0; }
  update(dt) {
    const f = this.f, p = G.player; f.rmb = false; f.moveDir.set(0, 0, 0); if (!(dt > 0)) dt = 1 / 60;
    if (G.time - (f.lastHitT || -9) > 3 && f.hp < f.maxHp) { f.hp = f.maxHp; f.st = {}; } if (G.state !== 'fight' || f.has('stun')) return;
    // (turning in rad/s: a heavy animal gathers and loses its turn)
    const d = p && p.alive ? d2(f.pos, p.pos) : 99, turnTo = (yaw, w0) => { const w = wrapAngle(yaw - f.yaw); this.w = lerp(this.w || 0, clamp(w * 2.2, -w0, w0), 1 - Math.exp(-dt * 5)); f.faceYaw = f.yaw = wrapAngle(f.yaw + this.w * dt); return Math.abs(w); }; this.nextRoar -= dt; this.rest -= dt; this.calm -= dt;
    if (f.roarT >= 0 || f.swipeT >= 0) { if (d < 14) turnTo(yawTo(f.pos, p.pos), 0.4); return; }
    if (d < 11 && !this.near) { this.near = true; if (this.nextRoar < 12) { this.nextRoar = rand(16, 26); f.roar(); return; } } if (d > 15) this.near = false;
    if (d < 7.5) { // you are its business now: it turns to you, and swipes at the air if you stand right in front of it
      this.to = null; const w = turnTo(yawTo(f.pos, p.pos), 1.5); if (w < 0.5 && this.nextRoar < 0) { this.nextRoar = rand(16, 26); f.roar(); } else if (d < 3.4 && w < 0.6 && this.calm < 0) { this.calm = rand(3, 5.5); f.swipe(); } return;
    }
    if (this.nextRoar < 0 && d < 24) { this.nextRoar = rand(18, 30); f.roar(); return; }
    if (this.rest > 0) { this.w = 0; return; } if (!this.to) { for (let i = 0; i < 12 && !this.to; i++) { const a = rand(0, TAU), r = rand(1.5, 4.6), x = this.home.x + Math.sin(a) * r, z = this.home.z + Math.cos(a) * r; if (Math.hypot(x - f.pos.x, z - f.pos.z) > 2.5 && !Phys.inside(x, z, groundH(x, z) + 0.5, 1.3) && Math.abs(groundH(x, z) - f.pos.y) < 1.1) this.to = new V3(x, 0, z); } this.since = 0; if (!this.to) { this.rest = 2; return; } }
    this.since += dt; if (d2(f.pos, this.to) < 0.9 || this.since > 9) { this.to = null; this.rest = rand(0.6, 3.2); return; }
    const w = turnTo(yawTo(f.pos, this.to), 1.1); f.moveDir.copy(fwd(f.yaw)).multiplyScalar(0.33 * clamp(1.35 - w, 0.12, 1));
  }
}
// where it lives: free, as flat as can be, clear of the two dummies
const BEAST_AT = () => {
  const free = (x, z) => [0, 1, 2, 3, 4, 5, 6, 7].every(i => !Phys.inside(x + Math.sin(i * TAU / 8) * 1.8, z + Math.cos(i * TAU / 8) * 1.8, groundH(x, z) + 0.5, 0.6)), steep = (x, z) => { let a = 1e9, b = -1e9; for (let i = 0; i < 9; i++) { const r = i ? 3 : 0, h = groundH(x + Math.sin(i * TAU / 8) * r, z + Math.cos(i * TAU / 8) * r); a = Math.min(a, h); b = Math.max(b, h); } return b - a; };
  let best = null, bs = 1e9; for (const r of [13, 11, 15, 9, 17]) for (let i = 0; i < 24; i++) { const a = Math.PI / 2 - 0.25 + i * TAU / 24, x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.hypot(x, z + 10) < 11 || Math.hypot(x - COOL_AT[0], z - COOL_AT[2]) < 12 || Math.hypot(x, z + 16) < 12 || !free(x, z)) continue; const s = steep(x, z) + r * 0.004; if (s < bs - 0.12) { bs = s; best = [x, z]; } }
  return new V3(best ? best[0] : 13, 0, best ? best[1] : 3);
};
// its voice: made by SoundMaker/design_beast.py (own sets, so they are only there once somebody has heard a sound at all)
Object.assign(Samples.sets, { bs_roar: 3, bs_growl: 3, bs_step: 4 });
Object.assign(SOUNDS, {
  beastRoar: Object.assign((S, d, t) => Samples.put(S, d, t, 'bs_roar', { peak: 0.86 }), { reverb: 0.7, ref: 6 }),
  beastGrowl: Object.assign((S, d, t) => Samples.put(S, d, t, 'bs_growl'), { reverb: 0.4, ref: 4 }),
  beastStep: Object.assign((S, d, t) => Samples.put(S, d, t, 'bs_step'), { reverb: 0.3, ref: 3 })
});
