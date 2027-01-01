'use strict';
// Who can be knocked out of what they are doing: staggers, grit and blocking.
//   (a light attack: damage only, it stops nothing, unless a buff makes it stagger: user, 2026-12-25)
//   flinch   a skill that does not stagger or a charged spell: 0.22 s, stops attacks without grit, casts and drinking; you can still roll out of it
//   stagger  a heavy attack or a skill that says so: 1 s, stops everything, no roll until it is over (when two opponents do it by turns: 0.6 s the second time, then only flinches for 5 s)
//   grit     no flinch and no stagger while it lasts. Only HARD CC cancels what you are doing: a stun, a knockdown, a launch (roots hold your feet, damage still counts), and pushes and pulls do not move you: many skills until their last blow has landed, heavy attacks only with the bonus for it (grit.js),
//            or while a skill or bonus gives it
const STAGGER = { flinch: 0.22, full: 1, again: 0.6, memory: 5 }; // (0.75 and 0.45 until 2026-12-30: whoever struck needs that long to recover from a heavy attack, so both were free at the same moment and it felt like nothing. Now the one who struck is about a quarter of a second ahead. Still shorter than a real stun. 0.5 and 0.3 until 2026-12-27; user: "stagger needs to last longer". On the user's clips somebody hit reels for 0.6 to 0.65 s; ours adds the moment it takes to step in with the slower light attacks)
// Blocking (right mouse), only from the front (user, 2026-12-23): a block takes no damage at all, it costs stamina: [stamina lost per point of damage].
// Every blow, shot and shockwave that comes at you is stopped, skills too, with everything it would have done to you. What goes off on the spot you stand on is not
// (marked `unblockable`): burning ground, pillars, storms, falling ice, the black hole, a bomb stuck to you, a trap; and the orb, the tether and the rupturing bolt.
const BLOCK = { sns: 0.07, flail: 0.07, gsword: 0.1, hammer: 0.1, gaxe: 0.11, spear: 0.12, rapier: 0.13, hatchet: 0.13, daggers: 0.14, blunder: 0.14, ice: 0.14, fire: 0.14, life: 0.14, void: 0.14 };
const BLOCK_SHOT = 1.25; // stamina a stopped shot costs, compared with a blow of the same size
const BLOCK_HEAVY = 1.8; // skills that hit hard cost this much more stamina
// A heavy ATTACK costs a block twice what it did before (user), and the size of the weapon counts for every blow on a block, light or heavy.
const GUARD_HEAVY = 2, WEIGHT = { hammer: 1.2, gaxe: 1.15, gsword: 1.1, flail: 1.05, spear: 1, sns: 1, hatchet: 1, rapier: 0.85, daggers: 0.7 };
const GUARD_MOST = 85; // no single blow breaks a guard that was full
function guardCost(src, tgt, amt, o) {
  const hard = o.basic ? !!o.hard : o.kind === 'melee' && !G.curSkill && !!src.act && src.act.kind === 'heavy';
  const k = o.basic ? BLOCK_SHOT * (hard ? GUARD_HEAVY : 1) : hard ? BLOCK_HEAVY * GUARD_HEAVY : o.heavy ? BLOCK_HEAVY : 1;
  return amt * (BLOCK[tgt.wid] || 0.14) * k * (o.kind === 'melee' ? WEIGHT[src.wid] || 1 : 1);
}
for (const w in BLOCK) if (WEAPONS[w]) WEAPONS[w].rmbText = `Block: no damage from the front, only stamina (a 100 hit costs ${Math.round(BLOCK[w] * 100)}, heavy attacks far more). What goes off on top of you still hurts: burning ground, falling ice, traps, orbs`;
if (WEAPONS.void) WEAPONS.void.rmbText = 'The gauntlet drinks your life while you hold it: 4.5% of your health a second becomes 22 mana, and you walk at less than half speed. With ' + (WORK_NAMES['Rift Blade'] || 'Rift Blade') + ' drawn it blocks instead: ' + WEAPONS.void.rmbText.replace('Block: ', '');
if (WEAPONS.hatchet) WEAPONS.hatchet.rmbText += '. With Throwing Grip on: aims your throws instead, no blocking';
const GRIT_SKILLS = new Set(['Driving Cuts', 'Upward Rend', 'Reaping Dash', 'Steadfast Guard', 'Impale', 'Earthroar', 'Savage Leap', 'Whirling Fury', 'Spear Rush', 'Pole Vault', 'Leaping Cut', 'Bulwark Charge', 'Rift Scream', 'Combustion Wave']);
// until when a move holds: its last blow has landed or its rush is over; getting the weapon back up is the moment to punish
const gritEnd = (a) => { const e = a.events && a.events.length ? Math.max(...a.events.map(x => x.at)) + 0.06 : 0, d = a.dash ? a.dash.to : 0; return Math.max(e, d) || a.dur; };

// skills waiting in line (s): how long one waits, at most while a swing or a stagger holds it up, how much cooldown may be left once the move you are in is over, and how many can wait
const QUEUE = { hold: 1, most: 2.5, cd: 1.5, many: 3 };

Fighter.prototype.hasGrit = function () {
  if (Net.isClient) return !!this.netGrit;
  if (this.has('defiant') || this.has('poise')) return true;
  if (this.charging && !this.aiming && this.heavyGrit() === 'all' && G.time - (this.chargeStart || 0) < 2.2) return true;
  const a = this.act; return !!(a && a.grit && a.t <= gritEnd(a));
};
// cannot be pushed, pulled or lifted right now: grit stands firm (user, 2026-12-25), unless hard CC just broke it
Fighter.prototype.stands = function () { return this.has('defiant') || this.has('tomb') || this.untouchable() || (!this.has('stun') && !this.has('down') && this.hasGrit()); };
Fighter.prototype.reeling = function () { const s = this.st.stagger; return !!(s && s.t > 0 && s.n === 2); };

Fighter.prototype.grunt = function (vol) { this._gruntT = G.time; Sfx3(this, this.look && this.look.body === 1 ? 'gruntF' : 'gruntM', vol); };

Fighter.prototype.takeStagger = function (big, fixed, src, up) { // fixed = always this long (a launch). src = who did it
  if (this.act && this.act.kind === 'dodge' && this.untouchable()) return; const tgt = this; let dur = fixed || STAGGER.flinch;
  if (big && !fixed) {
    // only a second opponent's staggers get shorter: one fighter's own second blow (a hatchet that staggers twice) counts in full (user, 2026-12-25)
    const m = tgt.st.stagDR, on = m && m.t > 0, n = on ? m.n : 0, by = on ? m.by : [], id = src ? src.id : -1, two = by.some(x => x !== id); if (!by.includes(id)) by.push(id);
    if (two && n >= 2) big = false; else { dur = two ? STAGGER.again : STAGGER.full; tgt.st.stagDR = { t: STAGGER.memory, max: STAGGER.memory, n: n + 1, by }; }
  }
  const a = tgt.act; let lost = tgt.charging || !!tgt.prep;
  if (a && ['light', 'heavy', 'ability', 'drink', 'swap'].includes(a.kind) && (big || a.kind === 'light' || a.kind === 'heavy' || !(a.dash && a.t < a.dash.to))) { lost = lost || !a.events || !a.events.length || !a.events.every(e => e.done); tgt.act = null; tgt.buffer = null; } // (lost: it had not done its work yet)
  tgt.charging = false;
  // nothing cuts a stagger short: a shorter one on top leaves the time that was left, and a flinch never turns it into something you can roll out of
  const s = tgt.st.stagger, left = s && s.t > 0 ? s.t : 0; if (big) tgt.addStatus('stagger', Math.max(dur, s && s.n === 2 ? left : 0), { n: 2 }); else if (!(left > dur || (left && s.n === 2))) tgt.addStatus('stagger', dur, { n: 1 });
  if (up) { G.float(tgt, 'LAUNCHED', 'air'); tgt.cry('Air'); }
  else if (big && !tgt.has('stun') && !tgt._stunNow) { G.float(tgt, 'STAGGERED', 'stag'); Sfx3(tgt, 'stagger', 0.8); tgt.cry('Stag'); } // (ccfeel.js; a blow that stuns says only that)
  else if (lost && !tgt._stunNow) Cry.cut(tgt);
};
// a hit that grit shrugs off
Fighter.prototype.gritHolds = function () {
  const tgt = this; G.fx.gritHit(tgt); if (G.time - (tgt._gritT || -9) < 0.5) return; tgt._gritT = G.time;
  G.float(tgt, 'GRIT', 'grit'); Sfx3(tgt, 'grit', 0.8);
};

// ================= the look: glowing grey-white waves that run up the body =================
const VEIL = { glow: 0.85, from: 0.07, size: 0.36, speed: 9 }; // the bubble at the grip: strength, first and full radius (m), how fast it swells
const GRIT_GLSL = 'float gW(vec3 p, float t) { return sin(p.y * 17.0 - t * 11.0 + sin(p.x * 6.0 + t * 2.6) * 1.1 + sin(p.z * 7.0 - t * 2.1) * 1.0); }';
Fighter.prototype.makeGrit = function () {
  const U = this.gritU = { uGrit: { value: 0 }, uGT: { value: 0 }, uRage: { value: 0 }, uWard: { value: new THREE.Vector4() } }; this.gritK = 0; this.gritPulse = 0;
  for (const m of new Set(this.fxMats)) { // on the clothes and the armor themselves (no extra drawing)
    const pt = m.userData.paint && m.userData.paint.v.isVector4 ? m.onBeforeCompile : null, pk = pt ? m.customProgramCacheKey() : ''; // (painted: that look stays underneath)
    m.onBeforeCompile = (s) => {
      if (pt) pt(s);
      s.uniforms.uGrit = U.uGrit; s.uniforms.uGT = U.uGT; s.uniforms.uRage = U.uRage; s.uniforms.uWard = U.uWard;
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vGW;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vGW; uniform float uGrit; uniform float uGT; uniform float uRage; uniform vec4 uWard; ${GRIT_GLSL}\nvoid main() {`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (uGrit > 0.01) { float gr = 1.0 - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += vec3(0.72, 0.77, 0.84) * uGrit * (smoothstep(0.80, 1.0, gW(vGW, uGT)) * (0.012 + 0.34 * gr * gr) + gr * gr * gr * 0.30); }\n if (uRage > 0.01) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.03, 0.015) * (0.25 + dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1))), min(0.2, uRage * 0.2)); float rr = 1.0 - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += vec3(1.0, 0.02, 0.005) * uRage * (0.018 + 1.5 * rr * rr * rr + (0.03 + 0.5 * rr) * smoothstep(0.35, 1.0, sin(vGW.y * 9.0 - uGT * 7.0 + sin(vGW.x * 5.0 + uGT * 2.0)))); }\n if (uWard.w > 0.01) { float wr = 1.0 - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += uWard.rgb * uWard.w * (1.5 * wr * wr * wr + (0.05 + 0.5 * wr) * smoothstep(0.55, 1.0, sin(vGW.y * 5.0 - uGT * 6.0 + sin(vGW.x * 4.0 + vGW.z * 3.0) * 0.6))); }');
    };
    m.customProgramCacheKey = () => 'gritwaves4' + pk; m.needsUpdate = true;
  }
  // a light bubble that starts where the hand holds the weapon and swells just a little, waves rolling out from the grip (user's wish)
  const sm = new THREE.ShaderMaterial({ uniforms: { uGrit: U.uGrit, uGT: U.uGT, uVeil: { value: VEIL.glow } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vL; varying float vF; void main() { vL = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; vec4 n = projectionMatrix * vec4(mv.xyz * max(0.2, 1.0 - 0.6 / length(mv.xyz)), 1.0); gl_Position.z = n.z / n.w * gl_Position.w; }', // (counts as 0.6 m nearer: seen over the fighter's own body, not through walls)
    fragmentShader: `varying vec3 vL; varying float vF; uniform float uGrit; uniform float uGT; uniform float uVeil;
void main() { float r = sqrt(max(0.0, 1.0 - vF * vF)); float w = sin(r * 13.0 - uGT * 12.0 + sin(vL.x * 4.0 + uGT * 2.6) * 0.7 + sin(vL.y * 5.0 - uGT * 2.1) * 0.7);
  float a = (smoothstep(0.35, 1.0, w) * (0.25 + 0.45 * r) + pow(r, 6.0) * 0.5) * (1.0 - smoothstep(0.95, 1.0, r)) * min(uGrit, 1.5) * uVeil; gl_FragColor = vec4(vec3(0.80, 0.85, 0.92) * a, a); }` });
  const v = this.gritVeil = new THREE.Mesh(Fighter.veilGeo || (Fighter.veilGeo = new THREE.SphereGeometry(1, 24, 18)), sm); v.visible = false; this.gritR = 0; this.armR.userData.anchor.add(v);
};
// Bloodrage: the fighter swells up and burns red along every edge, waves of it running up the body (not filled in flat: the armor stays readable; 2026-12-27), red sparks rising off them, until it is over
function rageSize(f, dt) {
  const s = f.st.berserk, on = f.alive && s && s.t > 0; f._rageT = on ? (f._rageT || 0) + dt : 0; f._rage = lerp(f._rage || 0, on ? 1 : 0, 1 - Math.exp(-dt * (on ? 9 : 5))); if (f._rage < 0.004) f._rage = 0;
  return 1 + f._rage * (0.06 + (on ? 0.09 * Math.exp(-Math.pow((f._rageT - 0.45) / 0.3, 2)) : 0));
}
function showRage(f, dt) {
  const k = f._rage || 0, hide = f.has('vanish') ? 0.1 : 1; f.gritU.uRage.value = k * hide * (0.8 + 0.2 * Math.sin(G.time * 9) + 0.9 * Math.max(0, 1 - f._rageT) * (f._rageT > 0 ? 1 : 0));
  if (k < 0.5 || hide < 1 || !f.alive) return; f._rageP = (f._rageP || 0) + dt; if (f._rageP < 0.06) return; f._rageP = 0;
  G.fx.particle(new V3(f.pos.x + rand(-0.4, 0.4), f.pos.y + rand(0.1, 1.5), f.pos.z + rand(-0.4, 0.4)), new V3(rand(-0.3, 0.3), rand(1.2, 2.4), rand(-0.3, 0.3)), pick([0xff2010, 0xff4020, 0xc01008]), rand(0.02, 0.045), rand(0.4, 0.75), 0);
}
Fighter.prototype.showGrit = function (dt) {
  this.showShield(dt); Guard.fx(this, dt); this.showWhirl(dt); this.showIceBlock(dt);
  if (!this.gritU) return; showRage(this, dt); if (typeof BloodEyes !== 'undefined') BloodEyes.step(this, dt); const on = this.alive && this.hasGrit(), a = this.act;
  this.gritK += ((on ? 1 : 0) - this.gritK) * (1 - Math.exp(-dt * (on ? 24 : 30))); this.gritPulse = on ? Math.max(0, this.gritPulse - dt * 3.2) : 0;
  const k = this.gritK + this.gritPulse * 0.7; this.gritU.uGrit.value = k < 0.02 ? 0 : k * (this.has('vanish') ? 0.1 : 1); this.gritU.uGT.value = G.time % 1000;
  // the bubble: only during a grit attack (charging it, a heavy, a skill), gone the moment its grit ends; grit from a buff shows on the armor alone
  const v = this.gritVeil, hit = on && (this.charging || !!(a && ['heavy', 'ability', 'stance'].includes(a.kind)));
  v.visible = hit; if (!hit) { this.gritR = 0; return; }
  this.gritR += (1 - this.gritR) * (1 - Math.exp(-dt * VEIL.speed)); v.scale.setScalar(VEIL.from + (VEIL.size - VEIL.from) * this.gritR + this.gritPulse * 0.06);
};
Object.assign(SOUNDS, {
  // grit: a dull knock on plate with a low hum behind it.  stagger: the wind knocked out, a boot scraping back
  grit: (S, d, t) => { S.osc(d, t, 0.16, { f0: 210, f1: 120, vol: 0.5, attack: 0.002 }); S.osc(d, t, 0.32, { f0: 620, f1: 575, vol: 0.13, type: 'triangle', attack: 0.002 }); S.osc(d, t, 0.26, { f0: 1015, f1: 960, vol: 0.06, type: 'triangle' }); S.nz(d, t, 0.05, { f0: 1500, q: 0.8, vol: 0.4, attack: 0.001 }); },
  stagger: (S, d, t) => { S.osc(d, t, 0.2, { f0: 150, f1: 46, vol: 0.65, attack: 0.003 }); S.nz(d, t, 0.13, { f0: 900, f1: 260, type: 'lowpass', vol: 0.6, attack: 0.003 }); S.nz(d, t + 0.1, 0.24, { f0: 1700, f1: 700, q: 0.9, vol: 0.22, attack: 0.05 }); }
});

// ================= Steadfast Guard: a blue shield of light in front of the fighter for as long as the brace holds =================
// It unfolds from the middle, ripples when a hit lands on it and bursts outward as the counter slash goes off. Friends' screens know the stance and the number of hits, so they see the same.
const SHIELD = { r: 1.05, half: 0.8, low: 0.12, high: 2.05, in: 0.14, out: 0.24, until: 1.42 };
Fighter.prototype.makeShield = function () {
  if (!Fighter.shieldGeo) {
    const g = new THREE.PlaneGeometry(2, 2, 28, 12), p = g.attributes.position, q = []; // a plate bent around the fighter
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), a = x * SHIELD.half; q.push(x, y); p.setXYZ(i, Math.sin(a) * SHIELD.r, (SHIELD.low + SHIELD.high) / 2 + y * (SHIELD.high - SHIELD.low) / 2, Math.cos(a) * SHIELD.r + (y < 0 ? y * 0.12 : 0)); }
    g.setAttribute('q', new THREE.Float32BufferAttribute(q, 2)); Fighter.shieldGeo = g;
  }
  const m = new THREE.ShaderMaterial({ uniforms: { uIn: { value: 0 }, uOut: { value: 0 }, uHit: { value: 9 }, uT: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 q; varying vec2 vQ; void main() { vQ = q; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vQ; uniform float uIn; uniform float uOut; uniform float uHit; uniform float uT;
float hexEdge(vec2 p) { p = abs(p); return max(dot(p, vec2(0.5, 0.8660254)), p.x); }
void main() {
  vec2 p = vQ; float low = clamp((0.05 - p.y) / 0.99, 0.0, 1.0);
  float wide = 0.92 * (1.0 - pow(low, 2.1)), top = 0.86 + 0.08 * (1.0 - smoothstep(0.0, 0.5, abs(p.x)));
  float d = min(wide - abs(p.x), (top - p.y) * 1.1); if (d < 0.0) discard; // inside a knight's shield: straight top, pointed foot
  float open = smoothstep(0.0, 0.18, uIn * 1.5 - length(p)); if (open < 0.01) discard;
  float rim = 1.0 - smoothstep(0.035, 0.075, d), halo = exp(-d * 7.0), line = smoothstep(0.018, 0.0, abs(d - 0.15));
  vec2 s = vec2(1.0, 1.7320508), h = p * vec2(4.6, 5.4); vec2 a = mod(h, s) - s * 0.5, b = mod(h - s * 0.5, s) - s * 0.5; vec2 c = dot(a, a) < dot(b, b) ? a : b;
  float cell = smoothstep(0.42, 0.5, hexEdge(c)), sweep = pow(0.5 + 0.5 * sin(p.y * 3.2 + p.x * 1.4 - uT * 5.0), 6.0);
  float cross_ = smoothstep(0.03, 0.0, abs(p.x)) + smoothstep(0.03, 0.0, abs(p.y - 0.22)); cross_ = min(1.0, cross_) * step(0.15, d);
  float ring = smoothstep(0.16, 0.0, abs(length(p - vec2(0.0, 0.15)) - uHit * 3.4)) * exp(-uHit * 4.0), flash = exp(-uHit * 9.0);
  float al = 0.2 + 0.16 * halo + rim * 0.75 + line * 0.35 + cell * (0.16 + 0.4 * sweep) + cross_ * 0.28 + sweep * 0.08 + ring * 0.8 + flash * 0.3;
  vec3 col = mix(vec3(0.10, 0.42, 1.0), vec3(0.62, 0.88, 1.0), clamp(rim * 0.8 + line * 0.4 + cell * 0.3 + cross_ * 0.4 + ring + flash * 0.5, 0.0, 1.0));
  gl_FragColor = vec4(col, min(al, 0.95) * open * (1.0 - uOut) * (1.0 - uOut)); }` });
  const v = this.guardFx = new THREE.Mesh(Fighter.shieldGeo, m); v.visible = false; v.renderOrder = 3; v.userData.n = 0; this.group.add(v); return v;
};
Fighter.prototype.showShield = function (dt) {
  const a = this.act, on = this.alive && !!a && a.kind === 'stance' && a.t < SHIELD.until && this.has('brace'); let v = this.guardFx;
  if (!on && !(v && v.visible)) return; if (!v) v = this.makeShield();
  const u = v.material.uniforms, n = on ? this.st.brace.n || 0 : v.userData.n;
  if (on && (!v.visible || u.uOut.value > 0)) { u.uIn.value = 0; u.uOut.value = 0; u.uHit.value = 9; v.userData.n = n; v.visible = true; }
  if (n > v.userData.n) u.uHit.value = 0; v.userData.n = n; u.uHit.value += dt; u.uT.value = G.time % 1000;
  if (on) u.uIn.value = Math.min(1, u.uIn.value + dt / SHIELD.in);
  else if (!this.alive || (u.uOut.value += dt / SHIELD.out) >= 1) { v.visible = false; u.uOut.value = 0; return; }
  const k = 1 + u.uOut.value * 0.35 + 0.05 * Math.exp(-u.uHit.value * 10); v.scale.set(k, 1 + u.uOut.value * 0.12, k);
};

// ================= the Guard Spin: a blue streak that follows the blade round =================
Fighter.prototype.makeWhirl = function () {
  const R = WHIRL.r / MODEL_S;
  if (!Fighter.whirlGeo) { const a = new THREE.RingGeometry(R * 0.28, R, 72, 6); a.rotateX(-Math.PI / 2); Fighter.whirlGeo = [a, new THREE.CylinderGeometry(R * 0.985, R * 0.985, 0.36, 72, 4, true)]; }
  const m = new THREE.ShaderMaterial({ uniforms: { uHead: { value: 0 }, uFade: { value: 0 }, uR: { value: R } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; uniform float uHead; uniform float uFade; uniform float uR;
void main() {
  float a = atan(vP.x, vP.z), back = mod(uHead - a, 6.2831853); if (back > uHead - (${WHIRL.a0.toFixed(2)})) discard; // (nothing where the blade has not been yet)
  float r = length(vP.xz) / uR, tail = pow(max(0.0, 1.0 - back / 4.4), 1.6), up = 1.0 - smoothstep(0.0, 0.18, abs(vP.y));
  float lines = 0.55 + 0.45 * sin(r * 46.0 + sin(back * 1.7) * 1.5), edge = smoothstep(0.86, 0.985, r), head = exp(-back * 7.0);
  float al = tail * up * (0.22 * smoothstep(0.28, 0.7, r) * (0.6 + lines * 0.6) + edge * 0.6 + head * 0.55) * uFade; if (al < 0.004) discard;
  gl_FragColor = vec4(mix(vec3(0.12, 0.46, 1.0), vec3(0.80, 0.94, 1.0), clamp(edge * 0.6 + head * 0.8, 0.0, 1.0)), min(al, 0.92)); }` });
  const w = this.whirlFx = new THREE.Group(); for (const g of Fighter.whirlGeo) { const x = new THREE.Mesh(g, m); x.renderOrder = 3; w.add(x); } w.userData.u = m.uniforms; w.position.y = 1.12; w.rotation.x = 0.05; w.visible = false; this.group.add(w); return w;
};
Fighter.prototype.showWhirl = function (dt) {
  const a = this.act, th = this.alive && a && a.anim === 'gspin' ? whirlAngle(a.t) : null; let w = this.whirlFx;
  if (th == null && !(w && w.visible)) return; if (!w) w = this.makeWhirl(); const u = w.userData.u;
  if (th != null && a.t < WHIRL.to) { w.visible = true; u.uFade.value = 1; } else u.uFade.value -= dt / 0.22;
  if (th != null) u.uHead.value = th;
  if (u.uFade.value <= 0 || !this.alive) { w.visible = false; u.uFade.value = 0; }
};

// ================= Frozen Shell: you stand inside a real block of ice =================
Fighter.prototype.makeIceBlock = function () {
  const g = new THREE.Group(), geo = new THREE.BoxGeometry(1.5, 2.25, 1.4, 3, 4, 3).toNonIndexed(), P = geo.attributes.position, seen = {};
  for (let i = 0; i < P.count; i++) { // chipped, never a perfect box; wider at the foot
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = [x, y, z].map(v => v.toFixed(2)).join(), j = seen[k] || (seen[k] = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]), w = 1.08 - 0.09 * (y / 1.125) - (Math.abs(x) > 0.7 && Math.abs(z) > 0.65 ? 0.13 : 0);
    P.setXYZ(i, x * w + j[0] * 0.15, y + j[1] * 0.14, z * w + j[2] * 0.15);
  }
  geo.computeVertexNormals();
  { const n = geo.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = clamp((geo.attributes.position.getY(i) + 1.1) / 2.2, 0, 1); c.set([0.12 + 0.3 * k, 0.38 + 0.32 * k, 0.62 + 0.3 * k], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  const im = MagicFX.ice(); im.opacity = 0.62; im.depthWrite = false; const ice = new THREE.Mesh(geo, im);
  const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 14), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }));
  ice.position.y = lines.position.y = 1.08; ice.renderOrder = 3; lines.renderOrder = 4; g.add(ice, lines);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, h = 0.35 + Math.random() * 0.5, cg = new THREE.ConeGeometry(0.17, h, 5), c = new THREE.Mesh((cg.setAttribute('color', new THREE.Float32BufferAttribute(new Array(cg.attributes.position.count * 3).fill(0.7), 3)), cg), ice.material); c.position.set(Math.cos(a) * 0.88, h / 2 - 0.04, Math.sin(a) * 0.84); c.rotation.set(Math.sin(a) * 0.4, a, -Math.cos(a) * 0.4); g.add(c); }
  g.visible = false; this.group.add(g); return this.iceFx = g;
};
// white cracks over the block, more of them the less it can still take
Fighter.prototype.crackIce = function (g, left) {
  let c = g.userData.cracks; if (!c) {
    const v = []; for (let i = 0; i < 26; i++) { // each one a jagged line on one of the four sides
      const side = i % 4, w = side % 2 ? 0.7 : 0.74, put = (u, y) => (side === 0 ? [u, y, w] : side === 1 ? [w + 0.08, y, u] : side === 2 ? [u, y, -w] : [-w - 0.08, y, u]); let u = rand(-0.5, 0.5), y = rand(0.5, 1.7);
      for (let k = 0; k < 4; k++) { const u2 = clamp(u + rand(-0.3, 0.3), -0.68, 0.68), y2 = clamp(y + rand(-0.4, 0.4), 0.1, 2.05); v.push(...put(u, y), ...put(u2, y2)); u = u2; y = y2; }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); c = g.userData.cracks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false })); c.renderOrder = 5; g.add(c);
  }
  c.geometry.setDrawRange(0, left >= 1 ? 0 : Math.ceil((1 - left) * 26) * 8); c.visible = left < 1;
};
Fighter.prototype.showIceBlock = function (dt) {
  const on = this.alive && this.act && this.act.anim === 'iShell'; let g = this.iceFx;
  if (!on) { if (g && g.visible) { g.visible = false; for (let i = 0; i < 16; i++) { const a = Math.random() * TAU; G.fx.particle(new V3(this.pos.x + Math.cos(a) * 0.6, this.pos.y + rand(0.2, 2), this.pos.z + Math.sin(a) * 0.6), new V3(Math.cos(a) * rand(3, 6), rand(1, 4), Math.sin(a) * rand(3, 6)), pick([0xffffff, 0xbfe8ff, 0x8fd0f4]), rand(0.09, 0.2), rand(0.5, 0.8), 12); } } return; }
  if (!g) g = this.makeIceBlock(); g.visible = true;
  { const s = this.st.tomb, left = s && s.n ? s.n / 100 : 1; if (g.userData.left !== left) { if (g.userData.left > left) g.userData.hit = 1; g.userData.left = left; const [ice, lines] = g.children; ice.material.opacity = 0.34 + 0.28 * left; lines.material.opacity = 0.6 + 0.4 * (1 - left); this.crackIce(g, left); } g.userData.hit = Math.max(0, (g.userData.hit || 0) - dt * 6); }
  const t = this.act.t, k = 1 - Math.pow(1 - clamp(t / 0.22, 0, 1), 3), left = this.act.dur - t, sh = Math.max(left < 0.45 ? (0.45 - left) * 0.07 : 0, (g.userData.hit || 0) * 0.05); // (it trembles just before it bursts)
  g.scale.set(0.75 + 0.25 * k, k, 0.75 + 0.25 * k); g.position.x = Math.sin(G.time * 70) * sh; g.position.z = Math.cos(G.time * 83) * sh;
};

// What the right mouse button does right now: the void gauntlet has nothing to block with until its blade is out
const rmbMode = (f) => (f.wid === 'void' && !f.has('voidblade') ? 'channel' : f.W.rmb);
