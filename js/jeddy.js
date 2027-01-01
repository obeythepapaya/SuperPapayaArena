'use strict';
// ================= Jeddy Mode (user, 2026-12-30: "just so many dang bears everywhere. it a joke so it neds to be funny ... BEARS EVERYWHERE!") =================
// You: sword and shield, spear, 10,000 health. They: bears. They roar all the time, hit for 1, and for every one you beat two more fall out of the sky (user: "every bear u kill 2 come lol"). It ends when you do.
// All bears are drawn together (one call for each part of the body), so a field full of them costs hardly more than one.
const Jeddy = (() => {
  const MOST = 40, FIRST = 12, HP = 10000, BEST = 'papaya.bears';
  const NAMES = ['Bear', 'Another Bear', 'Also a Bear', 'Bearnard', 'Bearbara', 'Still a Bear', 'Barry', 'Definitely Not a Bear', 'Bear Again', 'Kevin', 'Two Raccoons in a Coat', 'Bear With Me', 'Big Bear', 'Angry Dog?', 'Bearnadette', 'More Bear', 'Gary the Bear', 'That Bear From Before', 'Unbearable', 'Sir Growls-a-Lot', 'Bearthday Boy', 'Oh No', 'Your Uncle', 'Bjorn', 'Robeart', 'Alibearto', 'Tax Bear', 'Bear (Large)', 'Bear (Extra Large)', 'Teddy, but Angry'];
  const WORDS = ['ROAR!', 'RAAAWR!', 'GRRRAAAH!', 'RAWR!', 'ROOOAAAR!', 'RAAAAAAAH!', 'BEAR!', 'HONEY?!', 'GRRR!', 'rawr'];
  const SAYS = { 5: ['BEARS EVERYWHERE!', 'For every bear you beat, two more come'], 15: ['WAIT', 'There are more bears than before'], 30: ['YOU ARE MAKING IT WORSE', 'It was twelve bears. It was fine'], 50: ['WHO KEEPS LETTING THEM IN', ''], 75: ['PLEASE STOP BEATING THE BEARS', 'They have families. Big families'], 100: ['100 BEARS', 'This is bearly a game any more'], 150: ['UNBEARABLE', ''], 200: ['THE BEARS HAVE FILED A COMPLAINT', ''], 300: ['300 BEARS', 'Go outside. Actually, do not. Bears'], 500: ['500 BEARS', 'You are the bear now'] };
  const COATS = [0x5c4330, 0x46321f, 0x7a5c3e, 0x2b2623, 0x664a33, 0x523d2b, 0xd9d4c8];
  // ---------- the shape: rings around a line, with a rough coat
  const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  function mix(parts) { // [{ pos, col, idx }] -> one geometry
    const P = [], C = [], I = []; for (const p of parts) { const o = P.length / 3; P.push(...p.P); C.push(...p.C); for (const i of p.I) I.push(i + o); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.userData.keep = true; return g;
  }
  let salt = 0;
  function loft(rings, up, seg, col, fur = 0.02) { // rings: [along, x, off, rx, ry]; up: the line goes upwards (legs) instead of forwards
    const P = [], C = [], I = [], n = rings.length; salt += 77;
    rings.forEach(([a, x, o, rx, ry], i) => { for (let k = 0; k < seg; k++) { const t = k / seg * TAU, r = 1 + (rnd(salt + i * 31 + k) - 0.5) * fur * 8 * Math.min(1, rx * 6), u = x + Math.cos(t) * rx * r, v = o + Math.sin(t) * ry * r; if (up) P.push(u, a, -v); else P.push(u, v, a); const s = (0.8 + 0.4 * rnd(salt + i * 17 + k * 3)) * (0.72 + 0.28 * (up ? 1 : 0.5 + 0.5 * Math.sin(t))), c = col(i, t); C.push(c[0] * s, c[1] * s, c[2] * s); } });
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg, c = a + seg, d = b + seg; I.push(a, b, c, b, d, c); } return { P, C, I };
  }
  function ball(x, y, z, r, c, sy = 1, sz = 1) { const g = new THREE.SphereGeometry(r, 14, 10), p = g.attributes.position, P = [], C = [], I = [...g.index.array]; for (let i = 0; i < p.count; i++) { P.push(p.getX(i) + x, p.getY(i) * sy + y, p.getZ(i) * sz + z); C.push(...c); } return { P, C, I }; }
  const W = () => [1, 1, 1], TAN = [1.5, 1.5, 1.45];
  function shapes() {
    const body = mix([loft([[-0.98, 0, 0.02, 0.02, 0.02], [-0.94, 0, 0.02, 0.2, 0.2], [-0.8, 0, 0, 0.39, 0.4], [-0.55, 0, -0.01, 0.48, 0.48], [-0.25, 0, -0.05, 0.5, 0.5], [0.05, 0, -0.04, 0.49, 0.49], [0.3, 0, 0.06, 0.46, 0.53], [0.5, 0, 0.1, 0.41, 0.49], [0.7, 0, 0.09, 0.32, 0.39], [0.88, 0, 0.09, 0.25, 0.3], [0.98, 0, 0.1, 0.1, 0.12]], 0, 22, W, 0.022), ball(0, 0.16, -0.98, 0.11, [0.9, 0.9, 0.9])]);
    const head = mix([loft([[-0.2, 0, 0, 0.05, 0.05], [-0.16, 0, 0.01, 0.2, 0.2], [-0.02, 0, 0.03, 0.29, 0.27], [0.12, 0, 0.03, 0.28, 0.25], [0.25, 0, -0.01, 0.2, 0.18], [0.36, 0, -0.04, 0.145, 0.115], [0.5, 0, -0.045, 0.125, 0.095], [0.58, 0, -0.045, 0.08, 0.065], [0.6, 0, -0.045, 0.02, 0.02]], 0, 18, (i) => (i > 4 ? TAN : i === 4 ? [1.35, 1.28, 1.2] : W()), 0.012), ball(0.21, 0.25, -0.03, 0.095, [0.85, 0.85, 0.85], 1, 0.6), ball(-0.21, 0.25, -0.03, 0.095, [0.85, 0.85, 0.85], 1, 0.6), ball(0.215, 0.25, 0.015, 0.055, TAN, 1, 0.6), ball(-0.215, 0.25, 0.015, 0.055, TAN, 1, 0.6)]);
    const jaw = mix([loft([[-0.02, 0, 0, 0.1, 0.05], [0.14, 0, -0.01, 0.12, 0.05], [0.28, 0, 0, 0.1, 0.045], [0.36, 0, 0.005, 0.03, 0.02]], 0, 12, () => TAN, 0.006)]);
    const leg = mix([loft([[0.18, 0, 0, 0.05, 0.05], [0.12, 0, 0, 0.17, 0.21], [-0.1, 0, 0, 0.18, 0.21], [-0.35, 0, 0.01, 0.135, 0.15], [-0.6, 0, 0, 0.13, 0.14], [-0.68, 0, -0.05, 0.155, 0.2], [-0.76, 0, -0.06, 0.15, 0.2], [-0.78, 0, -0.06, 0.03, 0.04]], 1, 14, (i) => (i > 3 ? [0.7, 0.68, 0.66] : W()), 0.012)]);
    // (these keep their own colours whatever the coat: eyes that look two ways at once, nose, teeth, tongue, claws)
    const wh = [0.95, 0.95, 0.92], bk = [0.012, 0.01, 0.01], face = mix([ball(0.135, 0.13, 0.2, 0.075, wh), ball(-0.135, 0.13, 0.2, 0.075, wh), ball(0.16, 0.145, 0.262, 0.032, bk), ball(-0.125, 0.115, 0.266, 0.032, bk), ball(0, 0, 0.6, 0.055, bk, 0.75, 0.7), ...[-1, 1].flatMap(s => [ball(s * 0.075, -0.13, 0.5, 0.02, wh, 2.6), ball(s * 0.085, -0.12, 0.4, 0.014, wh, 2)])]);
    const gob = mix([ball(0, 0.035, 0.18, 0.075, [0.55, 0.05, 0.06], 0.3, 1.9), ...[-1, 1].flatMap(s => [ball(s * 0.07, 0.065, 0.29, 0.016, wh, 2.4), ball(s * 0.085, 0.055, 0.19, 0.012, wh, 2)])]);
    const claw = mix([-0.09, -0.03, 0.03, 0.09].map(x => ball(x, -0.755, 0.265, 0.018, [0.05, 0.045, 0.04], 0.8, 2.4)));
    const disc = (y, r, h, c) => loft([[y, 0, 0, 0.001, 0.001], [y + 0.001, 0, 0, r, r], [y + h, 0, 0, r, r], [y + h + 0.001, 0, 0, 0.001, 0.001]], 1, 18, () => c, 0);
    const hat = mix([disc(0.27, 0.23, 0.025, [0.02, 0.02, 0.025]), disc(0.29, 0.14, 0.27, [0.02, 0.02, 0.025]), disc(0.3, 0.145, 0.05, [0.5, 0.02, 0.03])]);
    const crown = mix([disc(0.25, 0.19, 0.1, [0.9, 0.6, 0.12]), ...[0, 1, 2, 3, 4, 5].map(i => ball(Math.cos(i * TAU / 6) * 0.18, 0.4, Math.sin(i * TAU / 6) * 0.18, 0.035, [0.9, 0.6, 0.12], 2.4))]);
    return { body, head, jaw, leg, face, gob, claw, hat, crown };
  }
  let geo = null, inst = null, on = null;
  const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.3 }), hard = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0, envMapIntensity: 0.5 });
  // the coat: strands that run along the body, lighter at the tips, a soft edge against the light
  fur.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vO;\nvoid main() {\n vO = position;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vO;
float fh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float fn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(fh(i), fh(i + vec3(1, 0, 0)), f.x), mix(fh(i + vec3(0, 1, 0)), fh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(fh(i + vec3(0, 0, 1)), fh(i + vec3(1, 0, 1)), f.x), mix(fh(i + vec3(0, 1, 1)), fh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
void main() {`).replace('#include <color_fragment>', `#include <color_fragment>
 vec3 fp = vO + (fn(vO * 5.0) - 0.5) * 0.16; float f1 = fn(fp * vec3(75.0, 75.0, 15.0)), f2 = fn(fp * vec3(24.0, 24.0, 6.0)), f3 = fn(vO * 3.5); diffuseColor.rgb *= (0.35 + 0.85 * f1) * (0.6 + 0.65 * f2) * (0.75 + 0.5 * f3);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + (vec3(fn(fp * vec3(75.0, 75.0, 15.0) + 9.0), fn(fp * vec3(60.0, 60.0, 13.0) + 31.0), 0.5) - 0.5) * 0.9);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.35 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);');
  }; fur.customProgramCacheKey = () => 'bear';
  function make() {
    geo = geo || shapes(); inst = {}; const add = (k, m, n) => { const x = inst[k] = new THREE.InstancedMesh(geo[k], m, n); x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; scene.add(x); };
    for (const k of ['body', 'head', 'jaw']) add(k, fur, MOST); add('leg', fur, MOST * 4); for (const k of ['face', 'gob', 'hat', 'crown']) add(k, hard, MOST); add('claw', hard, MOST * 4); for (const k of ['gob', 'claw', 'face']) inst[k].castShadow = false;
  }
  // ---------- one bear: a fighter to everything that hits it
  const no = new THREE.Matrix4().makeScale(0, 0, 0), col = new THREE.Color();
  class Bear extends Fighter {
    constructor(i) { super(1, ['gaxe'], 'Bear', false); this.i = i; this.beast = this.bear = true; this.ctrl = { reset() { }, threat() { }, update() { } }; const s = this; this.cap = { get r() { return 0.5 * s.big; }, get y0() { return s.pos.y + 0.1; }, get y1() { return s.pos.y + 1.45 * s.big; }, get x() { return s.pos.x; }, get z() { return s.pos.z; } }; this.fresh(); }
    buildModel() {
      const g = this.group = new THREE.Group(), o = (p, x, y, z) => { const q = new THREE.Object3D(); q.position.set(x, y, z); p.add(q); return q; }; this.mats = []; this.fxMats = [];
      this.root = o(g, 0, 0, 0); this.hip = o(this.root, 0, 0.55, -0.6); this.tr = o(this.hip, 0, 0.35, 0.6); this.hd = o(this.tr, 0, 0.2, 0.98); this.jw = o(this.hd, 0, -0.12, 0.14);
      this.legs = [[0.3, 0.52], [-0.3, 0.52]].map(([x, z]) => o(this.tr, x, -0.12, z)).concat([[0.29, 0], [-0.29, 0]].map(([x, z]) => o(this.root, x, 0.78, -0.6 + z))); this.ring = o(g, 0, 0, 0); this.stars = o(g, 0, 0, 0); this.rootFx = o(g, 0, 0, 0); this.aura = o(g, 0, 0, 0); this.blob = o(g, 0, 0, 0);
    }
    setOpacity() { } showFlash() { } tryDodge() { } tryLight() { } animate() { }
    chest() { return new V3(this.pos.x, this.pos.y + 0.9 * this.big, this.pos.z); }
    // a new bear: another size, coat and name
    fresh() {
      const r = Math.random(); this.king = r < 0.05; this.cub = r > 0.84; this.big = this.king ? 2.1 : this.cub ? 0.55 : rand(0.9, 1.35); this.hat = !this.king && Math.random() < 0.16; this.radius = 0.62 * this.big; this.maxHp = this.hp = this.king ? 1500 : this.cub ? 160 : Math.round(330 * this.big); this.plateY = 1.75 * this.big;
      this.name = this.king ? 'KING BEAR' : this.cub ? pick(['Tiny Bear', 'Smol Bear', 'Baby Bear', 'Pocket Bear']) : pick(NAMES); this.coat = this.king ? 0x4d3826 : pick(COATS); this.speed = rand(4, 5.8) * (this.cub ? 1.2 : this.king ? 0.75 : 1); this.roarT = this.hitT = -1; this.nextRoar = rand(0.2, 4); this.nextHit = 0; this.sq = 0; this.ph = rand(0, 6); this.go = 0; this.spin = null; this.wob = rand(0, 6); this.st = {}; this.knock.set(0, 0, 0); this.vy = 0; this.yOff = 0; this.alive = true; this.deathT = 0; this.act = null; this.hurtBy = {};
      const n = document.querySelector('#pl_' + this.id + ' .plName'); if (n) n.textContent = this.name; if (inst) for (const [k, m] of [['body', 1], ['head', 1], ['jaw', 1], ['leg', 4]]) { for (let j = 0; j < m; j++) inst[k].setColorAt(this.i * m + j, col.setHex(this.coat).convertSRGBToLinear()); inst[k].instanceColor.needsUpdate = true; }
    }
    put(far, sky) { // somewhere around you, never inside a wall
      const p = G.player.pos; for (let i = 0; i < 30; i++) { const a = rand(0, TAU), r = rand(far[0], far[1]), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (Math.hypot(x, z) > ARENA_R - 2 || Phys.inside(x, z, groundH(x, z) + 0.5, 0.8)) continue; this.pos.set(x, groundH(x, z) + sky, z); break; }
      this.yOff = sky; this.vy = 0; this.yaw = this.faceYaw = yawTo(this.pos, p); this.prevPos.copy(this.pos);
    }
    roar() { if (this.roarT >= 0) return; this.roarT = 0; this.nextRoar = rand(2.5, 7); if (G.time - on.said > 0.2 && d2(this.pos, G.player.pos) < 32) { on.said = G.time; Sfx.play(this.king ? 'bearBig' : this.cub ? 'bearTiny' : 'bearRoar', 0.75, this.chest()); if (d2(this.pos, G.player.pos) < 14) G.float(this, this.cub ? 'rawr!' : this.king ? 'ROOOOOAAAAAR!!!' : pick(WORDS), 'dodge', G.player); } }
    update(dt) {
      const p = G.player, y0 = groundH(this.pos.x, this.pos.z);
      if (!this.alive) { // off it goes
        this.deathT += dt; const s = this.spin || (this.spin = this.leave()); this.pos.addScaledVector(s.v, dt); s.v.y -= 9 * dt; s.a += dt * s.w; if (this.deathT > 1.7) this.out = true; return;
      }
      for (const k in this.st) { const s = this.st[k]; if (!(s.t > 0)) continue; s.t -= dt; if (s.dps && s.src) { s.acc = (s.acc || 0) + s.dps * dt; if (s.acc >= 12) { const d = s.acc; s.acc = 0; G.dot(s.src, this, d, k); if (!this.alive) return; } } }
      if (this.hp < (this.was || 0)) this.sq = 1; this.was = this.hp; this.sq = Math.max(0, this.sq - dt * 3.2); this.flash = 0;
      const d = d2(this.pos, p.pos), stuck = this.has('stun') || this.has('down') || this.yOff > 0.3, fight = G.state === 'fight' && p.alive, reach = 1.5 * this.big + 0.65; let mx = 0, mz = 0, sp = 0;
      if (this.yOff > 0 || this.vy > 0) { this.vy -= 24 * dt; this.yOff += this.vy * dt; if (this.yOff <= 0) { if (this.vy < -9) { this.sq = 1.6; G.fx.dust && G.fx.dust(new V3(this.pos.x, y0 + 0.1, this.pos.z)); Sfx.play('beastStep', 1, this.pos.clone()); this.nextRoar = 0.25; } this.yOff = 0; this.vy = 0; } }
      if (this.roarT >= 0 && (this.roarT += dt) > 1.35) this.roarT = -1; if (this.hitT >= 0) { const w = this.hitT; this.hitT += dt; if (w < 0.28 && this.hitT >= 0.28 && fight && d < reach + 0.5 && !stuck) this.bite(p); if (this.hitT > 0.6) this.hitT = -1; }
      this.nextRoar -= dt; this.nextHit -= dt; if (!stuck && this.nextRoar < 0 && G.state !== 'countdown' || (!p.alive && this.roarT < 0 && Math.random() < dt * 2)) this.roar();
      if (!stuck) {
        const w = wrapAngle(yawTo(this.pos, p.pos) - this.yaw); this.yaw = this.faceYaw = wrapAngle(this.yaw + clamp(w * 6, -4.5, 4.5) * dt);
        if (fight && this.roarT < 0) { if (d > reach) { sp = this.speed * (this.has('slow') ? this.st.slow.mul || 0.6 : 1) * (this.has('root') ? 0 : 1); mx = Math.sin(this.yaw + Math.sin(G.time * 1.3 + this.wob) * 0.4) * sp; mz = Math.cos(this.yaw + Math.sin(G.time * 1.3 + this.wob) * 0.4) * sp; } else if (this.nextHit < 0 && this.hitT < 0) { this.hitT = 0; this.nextHit = rand(0.9, 1.8); } }
      }
      for (const e of on.bears) { if (e === this || !e.alive) continue; const x = this.pos.x - e.pos.x, z = this.pos.z - e.pos.z, m = (this.radius + e.radius) * 1.15, q = x * x + z * z; if (q < m * m && q > 1e-5) { const l = Math.sqrt(q), k = (m - l) * 5 / l; mx += x * k; mz += z * k; } }
      const K = this.knock; this.pos.x += (mx + K.x) * dt; this.pos.z += (mz + K.z) * dt; K.multiplyScalar(Math.exp(-dt * 6)); Phys.resolve(this.pos, this.radius, y0 + 0.05); this.pos.y = groundH(this.pos.x, this.pos.z) + this.yOff; this.go = lerp(this.go, sp > 0 ? 1 : 0, 1 - Math.exp(-dt * 8)); this.ph += dt * (6 + sp * 1.5) * (0.4 + 0.6 * this.go) / Math.sqrt(this.big);
      this.velEst.set(mx, 0, mz); this.prevPos.copy(this.pos);
    }
    bite(p) { G.damage(this, p, 1, { kind: 'bear', noStagger: true, quiet: true }); Sfx.play('beastStep', 0.6, this.chest()); } // (one point of damage, and no push)
    leave() { const p = G.player.pos, a = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + rand(-0.4, 0.4), f = rand(8, 15); Sfx.play(this.cub ? 'bearTiny' : 'bearBye', 0.6, this.chest()); return { v: new V3(Math.sin(a) * f, rand(13, 20), Math.cos(a) * f), a: 0, w: rand(9, 17) * pick([-1, 1]) }; }
    pose(dt) {
      const g = this.group, R = this.root, s = Math.sin(this.ph), go = this.go, r = this.roarT < 0 ? 0 : Math.min(1, this.roarT / 0.22) * Math.min(1, (1.35 - this.roarT) / 0.25), h = this.hitT < 0 ? 0 : Math.sin(Math.min(1, this.hitT / 0.6) * Math.PI), air = this.yOff > 0.3 || !this.alive ? 1 : 0, t = G.time * 22 + this.wob, down = this.has('down') ? 1 : 0;
      g.position.copy(this.pos); g.rotation.set(0, this.yaw, 0); const q = this.sq * Math.sin(this.sq * 9) * 0.32; g.scale.set(this.big * (1 + q), this.big * (1 - q), this.big * (1 + q));
      R.position.set(0, go * Math.abs(s) * 0.2, 0); R.rotation.set(this.spin ? this.spin.a : 0, 0, down * 1.5 + Math.sin(this.ph * 0.5) * 0.07 * go); if (this.spin) R.position.y = 0;
      this.hip.rotation.set(-r * 0.95 - h * 0.3 + s * 0.16 * go, r * Math.sin(t) * 0.03, 0); this.hd.rotation.set(r * 0.45 + 0.12 - s * 0.14 * go - h * 0.2, Math.sin(G.time * 1.7 + this.wob) * 0.22 * (1 - r), r * Math.sin(t * 1.3) * 0.09 + (this.has('stun') ? Math.sin(G.time * 6) * 0.4 : 0)); this.jw.rotation.x = 0.12 + r * (0.75 + 0.1 * Math.sin(t)) + h * 0.5 + air * 0.6;
      const L = this.legs, f = air ? Math.sin(t * 0.8) * 1.1 : 0; L[0].rotation.x = -Math.sin(this.ph + 0.4) * 0.75 * go - r * 0.5 - h * 1.3 + f; L[1].rotation.x = -s * 0.75 * go - r * (0.8 + 0.25 * Math.sin(t * 0.5)) - h * 0.4 - f; L[2].rotation.x = Math.sin(this.ph + 0.5) * 0.7 * go + f; L[3].rotation.x = s * 0.7 * go - f; L[0].rotation.z = r * 0.35; L[1].rotation.z = -r * 0.35;
      g.updateWorldMatrix(false, true); const i = this.i, I = inst, M = (k, j, o) => I[k].setMatrixAt(j, o || no); M('body', i, this.tr.matrixWorld); M('head', i, this.hd.matrixWorld); M('face', i, this.hd.matrixWorld); M('jaw', i, this.jw.matrixWorld); M('gob', i, this.jw.matrixWorld); M('hat', i, this.hat && this.hd.matrixWorld); M('crown', i, this.king && this.hd.matrixWorld); for (let j = 0; j < 4; j++) { M('leg', i * 4 + j, L[j].matrixWorld); M('claw', i * 4 + j, L[j].matrixWorld); }
    }
    hide() { for (const k in inst) { const n = k === 'leg' || k === 'claw' ? 4 : 1; for (let j = 0; j < n; j++) inst[k].setMatrixAt(this.i * n + j, no); } }
  }
  const put = (rate, peak) => Object.assign((S, d, t) => Samples.put(S, d, t, 'bs_roar', { rate: rate * rand(0.9, 1.12), peak }), { reverb: 0.4, ref: 5 }); Object.assign(SOUNDS, { bearRoar: put(1.25, 0.42), bearBig: put(0.72, 0.6), bearTiny: put(2.3, 0.26), bearBye: put(1.8, 0.3) });
  return {
    WIDS: ['sns', 'spear'], start() { G.jeddyNext = true; startMatch(); },
    make() { make(); on = { bears: [], owed: 0, kills: 0, said: 0, at: 0 }; for (let i = 0; i < MOST; i++) on.bears.push(new Bear(i)); return on.bears; },
    place() { // you in the middle, twelve bears around you, the others wait
      const p = G.player; p.maxHp = p.hp = HP; p.chip = HP; let at = null; for (let r = 0; r < 20 && !at; r += 1.5) for (let a = 0; a < TAU && !at; a += 0.6) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (!Phys.inside(x, z, groundH(x, z) + 0.5, 1)) at = new V3(x, 0, z); } p.reset(at || new V3(), 0);
      on.owed = on.kills = 0; G.scores = [0, FIRST]; G.roundTime = 0; on.bears.forEach((b, i) => { b.fresh(); if (i < FIRST) b.put([8, 17], 0); else { b.alive = false; b.idle = true; } }); G.msg('JEDDY MODE', 'BEARS EVERYWHERE!', 3.4);
    },
    killed(b) { on.kills++; on.owed += 2; if (SAYS[on.kills]) G.msg(...SAYS[on.kills], 2.6); },
    tick(dt) {
      G.roundTime += dt; on.at -= dt; for (const b of on.bears) if (b.out) { b.out = false; b.idle = true; }
      if (on.owed > 0 && on.at < 0) { const b = on.bears.find(x => x.idle); if (b) { b.idle = false; on.owed--; on.at = 0.12; b.fresh(); b.put([5, 18], rand(14, 22)); } }
      G.scores[0] = on.kills; G.scores[1] = on.bears.filter(b => b.alive).length;
    },
    draw(dt) {
      if (!on) return; const c = camera.position, p = G.player.pos, dx = p.x - c.x, dz = p.z - c.z, L = Math.hypot(dx, dz) || 1; // (a bear between the camera and you is not drawn: you have to see what hugs you)
      const inWay = (b) => { const x = b.pos.x - c.x, z = b.pos.z - c.z, k = (x * dx + z * dz) / L, s = Math.abs(x * dz - z * dx) / L; return b.alive && b.yOff < 2 && k > -1.6 * b.big && k < L + 0.1 && s < 0.45 + 0.75 * b.big; };
      for (const b of on.bears) if (b.idle || inWay(b)) b.hide(); else b.pose(dt); for (const k in inst) inst[k].instanceMatrix.needsUpdate = true; },
    lost() { G.state = 'roundEnd'; G.stateT = 4.5; G.msg('THE BEARS WIN', `${on.kills} bears went flying first`, 4); for (const b of on.bears) if (b.alive) b.nextRoar = rand(0, 1); },
    end() { let best = 0; try { best = +localStorage.getItem(BEST) || 0; if (on.kills > best) localStorage.setItem(BEST, on.kills); } catch (e) { } const n = on.kills; endMatch(`${n} bears went flying · ${n > best ? 'your new record!' : 'your record: ' + best}`); $('endTitle').textContent = 'THE BEARS WIN'; $('endTitle').className = 'lose'; $('endTable').innerHTML = ''; },
    stop() { if (inst) for (const k in inst) { scene.remove(inst[k]); inst[k].dispose(); } inst = on = null; }, get on() { return on; }
  };
})();
