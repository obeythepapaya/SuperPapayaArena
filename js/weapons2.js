'use strict';
// Ten more weapons: Great Hammer, Great Axe, Greatsword, Hatchet, Flail & Shield, Bow, Blunderbuss,
// Life Staff, Ice Gauntlet, Void Gauntlet. Same structure as weapons.js. All ability names are original.

Object.assign(SWING_SOUND, { hammer: 'heavySwing', gaxe: 'heavySwing', gsword: 'slash', hatchet: 'dagger', flail: 'slash', void: 'rapier' });

// A circle on the ground that lasts `dur` seconds and calls fn(p) every `tick` seconds.
function zone(f, p, r, dur, color, tick, fn, op) {
  G.fx.zone(p, r, dur, color, op);
  for (let t = tick; t <= dur + 1e-3; t += tick) G.later(t, () => fn(p));
}
// The most hurt teammate (or yourself) within range
function hurtAlly(f, range) {
  let best = null, bf = 2;
  for (const a of G.alliesOf(f, range)) { const fr = a.hp / a.maxHp; if (fr < bf) { bf = fr; best = a; } }
  return best;
}
const allyHurt = (thr) => (f) => G.alliesOf(f, 14).some(a => a.hp < a.maxHp * thr);
function sparkle(pos, colors, n) { for (let i = 0; i < n; i++) G.fx.particle(new V3(pos.x + rand(-0.5, 0.5), pos.y + rand(0.2, 1.6), pos.z + rand(-0.5, 0.5)), new V3(0, rand(1, 2.2), 0), pick(colors), rand(0.05, 0.09), rand(0.5, 0.9), 0); }
// A charge: dash forward, the first enemy touched takes the hit
function chargeAct(f, o) {
  let hit = false;
  return { kind: 'ability', grit: true, dur: o.dur || 0.5, anim: o.anim || 'sweep', moveMul: 0, lockFace: true, range: o.dist + 1, dash: { dist: o.dist, from: 0, to: o.to || 0.4 },
    update() {
      if (hit) return;
      const e = G.firstEnemyNear(f, 1.5, 100);
      if (e) { hit = true; f.act.dash.stopped = true; G.fx.slash(f, 3, 120, 0xffffff); G.damage(f, e, o.dmg, Object.assign({ kind: 'melee' }, o.opts)); G.fx.burst(e.chest(), 0xfff2c0, 12, 5); G.shakeAt(f, 0.3); }
    } };
}
// A leap that lands with an area hit
// The end of Steadfast Guard: one full turn with the blade out, all the way round (by itself when the brace is over, or at once when the skill is pressed again)
function guardSpin(f) {
  const sk = G.curSkill || (f.act && f.act.sk); for (const k of ['q', 'r', 'f']) if (f.kit[f.wid][k] === sk) delete f.st['fu_' + k];
  delete f.st.defiant; if (f.st.brace) f.st.brace.t = 1; // (the hits it took still count for the blow)
  const stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('gsword:Steadfast Guard') : null;
  const gR = stC && SkillTune.has(stC, 'r') ? SkillTune.m(stC, 'gsword:Steadfast Guard', 'r') : WHIRL.r;
  const gDur = stC && SkillTune.has(stC, 'spinDur') ? stC.spinDur : WHIRL.dur;
  const gDmg = stC && SkillTune.has(stC, 'dmg') ? stC.dmg : 200;
  const seen = new Set(); // the blade cuts each enemy as it comes past them, all the way round
  f.startAct({ kind: 'ability', grit: true, dur: WHIRL.dur, anim: 'gspin', moveMul: 0, guide: { to: WHIRL.to }, lockFace: true, range: gR, tail: { from: WHIRL.to, mul: 1 }, snds: [swingSnd(0.15, 'heavySwing')],
    update() {
      const th = whirlAngle(f.act ? f.act.t : 0); if (th == null) return;
      for (const e of G.enemiesOf(f)) {
        if (seen.has(e) || d2(e.pos, f.pos) > gR + e.radius || Math.abs(e.pos.y - f.pos.y) > 2 || !Phys.los(f.pos, e.pos)) continue;
        let a = wrapAngle(yawTo(f.pos, e.pos) - f.yaw); if (a < WHIRL.a0) a += TAU; if (th < a) continue;
        seen.add(e); G.damage(f, e, gDmg, { kind: 'melee', knock: 3, heavy: true }); if (!f.act) return;
      }
    },
    events: [{ at: WHIRL.to, fn: () => { G.fx.ring(f.pos, gR, 0x5ab4ff); G.fx.dust(f.pos); } }] }); if (f.act) f.act.slow *= WHIRL.dur / Math.max(0.2, gDur); // (a shorter spin is a quicker one: it used to be cut off half way round)
  f.act.sk = sk;
}
function leapAct(f, o) { // (k = how long it takes: 1 = as usual, 0.85 = a tad faster)
  const stC = typeof SkillTune !== 'undefined' ? SkillTune.active : null, stK = stC ? SkillTune.activeKey : null;
  if (stC && stK === 'sns:Leaping Cut') {
    if (SkillTune.has(stC, 'dist')) o.dist = SkillTune.m(stC, stK, 'dist');
    if (SkillTune.has(stC, 'vy')) o.vy = stC.vy;
    if (SkillTune.has(stC, 'r')) o.r = SkillTune.m(stC, stK, 'r');
    if (SkillTune.has(stC, 'dmg')) o.dmg = stC.dmg;
  }
  const k = o.k || 1; return { kind: 'ability', grit: true, dur: 0.78 * k, anim: 'leap', moveMul: 0, lockFace: true, range: o.dist + 1, dash: { dist: o.dist, from: o.now ? 0 : 0.05, to: 0.56 * k }, events: [ // (now: off the ground the moment the key is pressed)
    { at: o.now ? 0 : 0.06, fn: () => { f.vy = o.vy || 7.5 * k; } },
    { at: 0.58 * k, fn: () => { if (f.shield) G.fx.leapLand(f, o.r); else { G.fx.ring(f.pos, o.r, o.color || 0xe0c080); G.fx.dust(f.pos); } G.aoe(f, f.pos, o.r, o.dmg, Object.assign({ kind: 'melee' }, o.opts)); Sfx3(f, 'slam'); G.shakeAt(f, 0.3); } }] };
}
// Straight up, a moment in the air, then down hard: `hit` runs as the blow lands. up = [start (s), speed], fall = when it comes down, at = the blow
function jumpSlam(f, o) {
  const stC = typeof SkillTune !== 'undefined' ? SkillTune.active : null, stK = stC ? SkillTune.activeKey : null;
  if (stC && (stK === "gaxe:Executioner's Chop" || stK === 'hammer:Earthshaker')) {
    if (SkillTune.has(stC, 'dist')) o.dist = SkillTune.m(stC, stK, 'dist');
    if (SkillTune.has(stC, 'vy')) o.up = [o.up[0], stC.vy];
    if (SkillTune.has(stC, 'hitAt')) o.at = stC.hitAt;
    if (SkillTune.has(stC, 'dur')) o.dur = stC.dur;
  }
  let rose = false, fell = false;
  f.startAct({ kind: 'ability', jump: true, grit: o.grit !== false, dur: o.dur, anim: 'leap', moveMul: o.moveMul || 0, lockFace: true, range: o.range, dash: o.dist ? { dist: o.dist, from: o.up[0], to: o.at } : undefined, guide: { to: o.at }, snds: [swingSnd(o.at, 'heavySwing')],
    update() {
      const s = f.act.t; if (!rose && s >= o.up[0]) { rose = true; f.vy = o.up[1]; f.yOff = Math.max(f.yOff, 0.01); G.fx.dust(f.pos); }
      if (!fell && s >= o.fall) { fell = true; f.vy = -16; }
    },
    events: [{ at: o.at, fn: o.hit }] });
  return true;
}
const VOID_EDGE = 1.6; // how far the blade of the void gauntlet cuts (times MELEE_REACH), a little past its drawn point
function shot(f, o) { G.projectile(f, Object.assign({ radius: 0.36, life: 1.1, model: 'fireball', opts: { kind: 'magic' } }, o)); }

// ============================== GREAT HAMMER ==============================
// `after` once the last blow of a leap has landed
function landing(act, fn) { const e = act.events[act.events.length - 1], g = e.fn; e.fn = () => { g(); fn(); }; return act; }
const ahead = (f, d) => { const dir = fwd(f.yaw), c = f.chest(), p = f.pos.clone().addScaledVector(dir, Math.max(0, Math.min(d, Phys.ray3(c, dir, d + 0.3, true).t - 0.3))); // (never on the other side of a wall)
  p.y = groundH(p.x, p.z); return p; };
// Drags an enemy to arm's length of point p (harder the farther away it is)
function dragTo(p, e, stop) {
  if (e.stands()) return; const d = d2(p, e.pos); e.knock.set(0, 0, 0);
  if (d > stop) e.knock.addScaledVector(new V3(p.x - e.pos.x, 0, p.z - e.pos.z).normalize(), (d - stop) * 5);
}
// Everybody within r who can be seen comes in to arm's length
const reelIn = (f, r, stop) => { for (const e of G.enemiesOf(f)) if (d2(e.pos, f.pos) < r && Phys.los(f.pos, e.pos)) dragTo(f.pos, e, stop); };
WEAPONS.hammer = {
  id: 'hammer', name: 'War Hammer', role: 'Juggernaut', pref: 1.8, atk: 2.4, rmb: 'block', hpMul: 1.32, speed: 0.98, icon: '🔨', color: '#c8b08a',
  desc: 'Slow, crushing blows. Earthshaker jumps and stuns everyone around you, Fault Line blows up the ground further and further out, Rampage flattens whoever is in front.',
  rmbText: 'Block',
  light(f) { lightAct(f); },
  heavy(f, c) { f.startAct(meleeAct(f, { kind: 'heavy', dmg: 244 + 66 * c, wind: 0.4, dur: 1.02, anim: 'chop', range: 3.1, arc: 80, lunge: 1.5, opts: { stun: 0.6 } })); },
  abilities: {
    q: { name: 'Earthshaker', cd: 16, icon: '🌋', desc: 'Jump up and come down on the ground with your whole weight: everyone within 4 m is stunned for 1.2 s.', ai: { min: 0, max: 3.8 },
      use(f) {
        return jumpSlam(f, { dur: 0.86, up: [0.08, 7.5], fall: 0.44, at: 0.5, moveMul: 0.4, range: 4, hit: () => {
          G.fx.quake(f.pos.clone(), 4.2); G.fx.rocks(ahead(f, 1.2), 0.4); Sfx3(f, 'slam'); G.shakeAt(f, 0.55);
          G.aoe(f, f.pos, 4.2, 170, { stun: 1.2, kind: 'melee' });
        } });
      } },
    r: { name: 'Sunder', cd: 12, icon: '⚒', desc: 'A full swing into the ribs that breaks armor: the target takes 20% more damage for 6 s and is slowed.', ai: { min: 0, max: 3 },
      use(f) { return abSwing(f, { anim: 'sweep', wind: 0.3, dur: 0.74, range: 3.2, arc: 110, lunge: 1.8, dmg: 190, grit: true, sound: 'heavySwing', opts: { rend: 6, stagger: true, slow: { mul: 0.7, t: 2 } }, onHit: (e) => G.fx.shards(e.chest(), f.yaw) }); } },
    f: { name: 'Rampage', cd: 15, icon: '🐂', desc: 'Step in and drive the hammer into the ground at their feet: everyone within 2.4 m of the blow is knocked down for 1 s.', ai: { min: 0, max: 3.6 },
      use(f) {
        f.startAct({ kind: 'ability', grit: true, dur: 0.76, anim: 'chop', moveMul: 0.1, lockFace: true, range: 3.8, dash: { dist: 1.8, from: 0.06, to: 0.34 }, guide: { to: 0.34 }, snds: [swingSnd(0.36, 'heavySwing')], events: [{ at: 0.36, fn: () => {
          const p = ahead(f, 1.6); G.fx.crack(p, 2.5, 0xffa040, 1.6); G.fx.rocks(p, 0.5); Sfx3(f, 'slam'); G.shakeAt(f, 0.4);
          G.aoe(f, p, 2.4, 190, { kind: 'melee', heavy: true, stun: 1, knockdown: true });
        } }] });
        return true;
      } }
  }
};

// ============================== GREAT AXE ==============================
// The end of Lunging Cleave: ripped up from low on the right to high on the left (user, 2027-01-01), as soon as somebody is in reach (or at the end of the run)
function cleave(f) {
  const sk = f.act && f.act.sk, glow = f.act && f.act.glow, stC = f.act && f.act._st;
  const prev = typeof SkillTune !== 'undefined' ? SkillTune.active : null, prevK = typeof SkillTune !== 'undefined' ? SkillTune.activeKey : null;
  if (stC) { SkillTune.active = stC; SkillTune.activeKey = 'gaxe:Lunging Cleave'; }
  abSwing(f, { anim: 'haul', wind: 0.19, dur: 0.72, range: 3.2, arc: 130, wide: [0.7, 0.7], lunge: 0.5, dmg: pc('gaxe', 120), grit: true, sound: 'heavySwing', opts: { stagger: true } });
  if (f.act) { f.act.sk = sk; f.act.glow = glow; if (stC) SkillTune.patchAct(f, f.act, 'gaxe:Lunging Cleave', stC); }
  if (stC) { SkillTune.active = prev; SkillTune.activeKey = prevK; }
}
// The gravity ball: flies to where you aimed and hangs there. p = its middle
const GRAV = { r: 3.5, far: 16, low: 1.5, speed: 24, life: 3 }; // (life = it blows up this long after it has opened, always: user, 2027-01-01)
const HUMS = [[0, 'holeHum', 1.4], [0.4, 'holeHum2', 1.15], [0.66, 'holeHum3', 0.85], [0.86, 'holeHum4', 9]]; // the nearer the burst, the higher, faster and louder it hums: [from how near on, sound, s until the next]
const puckAt = (f) => { const p = f.pos.clone().addScaledVector(fwd(f.yaw), 1.5); p.y = Math.max(f.pos.y, groundH(p.x, p.z)) + 0.36; return p; }; // (where the axe meets it)
// Where it goes: along the crosshair to the ground or a wall, past whoever stands in between. You place it, it does not stick to a fighter (user, 2027-01-01: "it shouldnt be a lock on, you decide where it goes")
const pitAt = (f) => { const p = f.aimPoint.clone(), r = f.aimRay; if (!r) return p; const o = p.clone().addScaledVector(r, -0.05), h = Phys.ray3(o, r, 40); return o.addScaledVector(r, Math.max(0, h.t - (h.what === 'side' ? 0.4 : 0))); };
function gravityBall(f) {
  const stC = typeof SkillTune !== 'undefined' ? (SkillTune.forAct(f.act) || SkillTune.rawCfg('gaxe:Vortex')) : null;
  const G_ = stC ? { r: SkillTune.has(stC, 'r') ? SkillTune.m(stC, 'gaxe:Vortex', 'r') : GRAV.r, far: SkillTune.has(stC, 'far') ? SkillTune.m(stC, 'gaxe:Vortex', 'far') : GRAV.far, low: SkillTune.has(stC, 'low') ? SkillTune.m(stC, 'gaxe:Vortex', 'low') : GRAV.low, speed: SkillTune.has(stC, 'speed') ? SkillTune.m(stC, 'gaxe:Vortex', 'speed') : GRAV.speed, life: stC.life ?? GRAV.life, dmg: stC.dmg ?? 150 } : Object.assign({ dmg: 150 }, GRAV);
  const own = f.isPlayer || f.human, from = f.chest(), tg = f.ctrl && f.ctrl.target, to = own ? pitAt(f) : tg ? tg.chest() : from.clone().addScaledVector(fwd(f.yaw), 8);
  const d = to.sub(from), L = Math.min(G_.far, d.length() || 1); d.normalize();
  const go = Math.max(0.3, Math.min(L, Phys.ray3(from, d, L + 0.5).t - 0.5)), p = from.clone().addScaledVector(d, go); // (stops short of walls and of the ground)
  const lim = Math.hypot(p.x, p.z) / (ARENA_R - 0.5); if (lim > 1) { p.x /= lim; p.z /= lim; } p.y = Math.max(p.y, groundH(p.x, p.z) + G_.low);
  const fly = Math.max(0.12, go / G_.speed), sk = G.curSkill; let over = false;
  Sfx3(f, 'holeHit'); let hum = -1, humT = 0; const sing = (t, k) => { let i = 0; while (i < 3 && k >= HUMS[i + 1][0]) i++; if (i > hum || t >= humT) { hum = i; humT = t + HUMS[i][2]; Sfx3At(p, HUMS[i][1]); } }; G.fx.gravBall(puckAt(f), p, G_.r, fly, G_.life); G.fx.burst(puckAt(f), 0xc0a0ff, 14, 7); G.shakeAt(f, 0.2);
  const inside = () => G.enemiesOf(f).filter(e => e.alive && e.chest().distanceTo(p) < G_.r + e.radius && Phys.clear(p, e.chest()));
  const pop = () => {
    over = true; const was = G.curSkill; G.curSkill = sk; G.fx.gravPop(p, G_.r); if (typeof PowerSnd !== 'undefined' && PowerSnd.K) Sfx3At(p, 'pw_gaPit', PowerSnd.K); else Sfx3At(p, 'holePop');
    for (const e of inside()) { if (!G.damage(f, e, G_.dmg, { kind: 'magic', stagger: true, knock: 0.01, unblockable: true }) || !e.alive || e.stands()) continue; dragTo(p, e, 0.5); const up = p.y - e.chest().y; if (up > 0.4) { e.vy = clamp(up * 3, 2.5, 7); e.yOff = Math.max(e.yOff, 0.05); } }
    G.curSkill = was;
  };
  for (let t = 0.1; t < G_.life + 0.05; t += 0.1) G.later(fly + t, () => {
    if (over) return;
    for (const e of inside()) { if (e.has('tomb')) continue; e.addStatus('slow', Math.max(0.25, (e.has('slow') && e.st.slow.t) || 0), { mul: Math.min(0.55, (e.has('slow') && e.st.slow.mul) || 1) }); }
    if (t > G_.life - 0.05) pop(); else if (typeof PowerSnd !== 'undefined' && PowerSnd.K) { if (hum < 0) { hum = 0; PowerSnd.life = G_.life - t; Sfx3At(p, 'pw_gaVoid', PowerSnd.K); } } else sing(t, t / G_.life);
  });
}
// Reap: the axe shoots out low along the ground, as far as a roll goes, hooks everybody in front of you and drags them a few feet back, staggered.
// It follows the ground, not the crosshair's height; somebody who is up in the air (a jump, a ledge) is not caught. A block saves you from the drag.
const reapFar = (f) => { const stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('gaxe:Reaping Hook') : null; if (stC && SkillTune.has(stC, 'far')) return SkillTune.m(stC, 'gaxe:Reaping Hook', 'far'); return up(f, 'ax_barb') ? 8 : REAP.far; };
const REAP = { far: 5.8, back: 2, near: 1.6, at: 0.3, wide: 0.95, high: 0.75 };
function reapPull(f) {
  const stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('gaxe:Reaping Hook') : null, R_ = stC ? { far: reapFar(f), wide: SkillTune.has(stC, 'halfW') ? SkillTune.m(stC, 'gaxe:Reaping Hook', 'halfW') : REAP.wide, high: SkillTune.has(stC, 'high') ? SkillTune.m(stC, 'gaxe:Reaping Hook', 'high') : REAP.high, back: SkillTune.has(stC, 'back') ? SkillTune.m(stC, 'gaxe:Reaping Hook', 'back') : REAP.back, near: SkillTune.has(stC, 'near') ? SkillTune.m(stC, 'gaxe:Reaping Hook', 'near') : REAP.near, at: stC.hitAt ?? REAP.at, dmg: stC.dmg ?? pc('gaxe', 90) } : Object.assign({ dmg: pc('gaxe', 90) }, REAP);
  f.startAct({ kind: 'ability', grit: true, dur: stC && stC.dur || 0.86, anim: 'reapone', moveMul: 0.2, lockFace: true, range: R_.far, guide: { to: R_.at }, snds: [swingSnd(R_.at, 'heavySwing')], events: [{ at: R_.at, fn: () => {
    const d = fwd(f.yaw), o = stC ? SkillTune.shiftLocal(f.pos.clone(), f, stC, 'gaxe:Reaping Hook') : f.pos, len = Math.max(1, reapRoom(f, d)); G.fx.reap(f, d, len); let n = 0;
    for (const e of G.targets(f)) {
      const x = e.pos.x - o.x, z = e.pos.z - o.z, along = x * d.x + z * d.z, side = Math.abs(x * d.z - z * d.x); if (along < -0.2 || along > R_.far + e.radius || side > R_.wide + e.radius) continue;
      if (!e.pylon && e.pos.y - groundH(e.pos.x, e.pos.z) > R_.high) continue; if (Math.abs(e.pos.y - o.y) > 2.5 || !Phys.los(f.pos, e.pos) || G.shielded(f, e)) continue;
      const near = Math.hypot(x, z); if (G.damage(f, e, R_.dmg, { kind: 'melee', stagger: true })) { n++; if (e.alive && !e.pylon && !e.blocking) dragTo(f.pos, e, up(f, 'ax_barb') ? R_.near : Math.max(R_.near, near - R_.back)); }
    }
    if (n) G.shakeAt(f, 0.2);
  } }] });
  return true;
}
// how far the axe can slide before a wall stops it
function reapRoom(f, d) { const far = reapFar(f); for (let l = 0.8; l <= far; l += 0.3) if (!Phys.los(f.pos, new V3(f.pos.x + d.x * l, groundH(f.pos.x + d.x * l, f.pos.z + d.z * l), f.pos.z + d.z * l))) return l; return far; }
WEAPONS.gaxe = {
  id: 'gaxe', name: 'Great Axe', role: 'Reaver', pref: 1.9, atk: 2.5, rmb: 'block', hpMul: 1.22, speed: 1.03, icon: '🪓', color: '#d0a070',
  desc: 'Wide sweeps that hit groups. Lunging Cleave closes the gap, Vortex holds enemies in a ball in the air and Reaping Hook rakes them back to you.',
  rmbText: 'Block',
  light(f) { lightAct(f); },
  heavy(f, c) { f.startAct(meleeAct(f, { kind: 'heavy', dmg: 160 + 46 * c, wind: 0.3, dur: 0.8, anim: 'sweep', range: 3.2, arc: 160, lunge: 1.3, opts: { knock: 2 } })); },
  abilities: {
    q: { name: 'Lunging Cleave', cd: 13, icon: '➤', desc: 'Run up to 8 m with the axe trailing behind you, then chop down diagonally through everyone in front, slowing them by 40%.', ai: { min: 3, max: 9 },
      use(f) {
        let t0 = false; const p0 = f.pos.clone(), go = () => { if (t0 || !f.act) return; t0 = true; f._ran = d2(p0, f.pos); if (f.act.dash) f.act.dash.stopped = true; f.act.then = { at: 0, fn: () => cleave(f) }; };
        f.startAct({ kind: 'ability', grit: true, dur: 0.6, anim: 'axdrag', moveMul: 0, lockFace: true, range: 9, dash: { dist: 8, from: 0, to: 0.46 }, update() { if (f.act.t > 0.03 && G.firstEnemyNear(f, 1.9, 130)) go(); }, events: [{ at: 0.47, fn: go }] });
        Sfx3(f, 'charge'); return true;
      } },
    r: { name: 'Vortex', cd: 18, icon: '🌀', desc: 'A black hole forms at your feet and you slap it off the ground with the axe to where you aim, up to 16 m away. It stays in the air where you threw it, never lower than chest height. It slows whoever is inside by 45%. Three seconds after it has opened it blows up. Its hum climbs and gets louder just before.', ai: { min: 3, max: 14 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.78, anim: 'puck', moveMul: 0.3, lockFace: true, range: 16, guide: { to: 0.34 }, snds: [swingSnd(0.34, 'heavySwing')], events: [{ at: 0.34, fn: () => gravityBall(f) }] });
        G.fx.gravPuck(f, 0.34 / slowOf(f.wid, 'ability'));
        return true;
      } },
    f: { name: 'Reaping Hook', cd: 15, icon: '🪝', desc: 'The axe shoots out low along the ground, as far as a dodge roll (5.8 m), and drags everyone in front of you 2 m back toward you, staggered. Jumping or blocking saves them from the drag.', ai: { min: 1.5, max: 5.4 },
      use(f) {
        return reapPull(f);
      } }
  }
};

// ============================== GREATSWORD ==============================
WEAPONS.gsword = {
  id: 'gsword', name: 'Greatsword', role: 'Blademaster', pref: 2, atk: 2.6, rmb: 'block', hpMul: 1.17, speed: 1.03, icon: '⚜️', color: '#cfd6e6',
  desc: 'A long two-handed blade. Rising Crash crashes down from a leap, Steadfast Guard absorbs hits then counters, Driving Cuts chains three cuts.',
  rmbText: 'Block',
  light(f) { lightAct(f); },
  heavy(f, c) { f.startAct(meleeAct(f, { kind: 'heavy', dmg: 160 + 46 * c, wind: 0.32, dur: 0.82, anim: 'chop', range: 3.3, arc: 90, lunge: 1.8 })); },
  abilities: {
    q: { name: 'Rising Crash', cd: 14, icon: '⤴', desc: 'Leap 5 m and crash down, hitting and slowing everyone where you land.', ai: { min: 3, max: 6.5 },
      use(f) { f.startAct(leapAct(f, { dist: 5.5, r: 2.7, dmg: 180, color: 0xd8e4ff, opts: { slow: { mul: 0.6, t: 2.5 } } })); return true; } },
    r: { name: 'Steadfast Guard', quick: true, cd: 16, icon: '🛡', desc: 'Stand your ground for 1.5 s and turn with the camera: attacks from in front do nothing to you. Then whirl round once and cut everyone around you. Press it again to spin early, or roll out of it without the spin.', ai: { min: 0, max: 3.5 },
      use(f) {
        f.addStatus('defiant', 1.6); f.st.brace = { t: 1.7, max: 1.7, n: 0 };
        f.startAct({ kind: 'stance', dur: 1.5, anim: 'parry', moveMul: 0, guide: { to: 1.5 }, events: [{ at: 1.42, fn: () => guardSpin(f) }] });
        Sfx3(f, 'ironwill'); return true;
      }, follow: { early: true, wait: 0.25, name: 'Guard Spin', icon: '🌀', win: 1.42, max: 3.4, hold: (f) => f.act && f.act.t > 0.5 && f.st.brace && f.st.brace.n > 0, use: (f) => guardSpin(f) } },
    f: { name: 'Driving Cuts', cd: 14, icon: '⚔', desc: 'Advance with three slashes where you look: turn the camera to turn the blade, use the movement keys to go another way, roll out at any time. The last one roots enemies for 0.8 s.', ai: { min: 2, max: 6 },
      use(f) {
        abSwing(f, { anim: 'sweep', hits: [0.17, 0.4, 0.66], dur: 0.88, range: 3.3, arc: 130, dmg: [85, 95, 120], grit: true, free: true, follow: {}, sound: 'heavySwing', opts: (i) => (i === 2 ? { root: 0.8, heavy: true } : {}) });
        f.act.moveMul = 0; f.act.range = 7; f.act.dash = { dist: 5.5, from: 0, to: 0.7, dir: fwd(f.yaw), speed: 5.5 / 0.7 };
        return true;
      } }
  }
};

// ============================== HATCHET ==============================
// Throwing Grip: c = 0 a quick throw, up to 1 a full charge (harder, faster, flatter)
// A pause between throws against spamming (from one throw to the next, s): 40 % fewer axes than without it; you can move and roll meanwhile. A bar under the crosshair shows it.
const AXE_WAIT = { quick: 0.78, hard: 0.95 }, axeMode = (f) => f.wid === 'hatchet' && f.has('axegrip') && f.rmb;
// The mages' basic shots have a pause too, a little longer than the axes' (the shots hit harder for it). Same clock and same bar.
const CAST_WAIT = { quick: 0.92, hard: 1.15 }, castMode = (f) => f.wid === 'fire' || f.wid === 'ice' || (f.wid === 'void' && !f.has('voidblade'));
const shotWaits = (f) => axeMode(f) || castMode(f);
function castWait(f, hard, c) { // true = not yet
  if (f.axeCd > 0) { if (f.axeCd < 0.25 && (hard || !(f.isPlayer || f.human))) f.ibuf = { type: hard ? 'heavy' : 'light', arg: c, until: G.time + f.axeCd + 0.05 }; return true; }
  f.axeCd = hard ? CAST_WAIT.hard : CAST_WAIT.quick; f._cdHard = !!hard; return false;
}
function axeThrow(f, c) {
  if (f.axeCd > 0) { if (f.axeCd < 0.25 && (c || !(f.isPlayer || f.human))) f.ibuf = { type: c ? 'heavy' : 'light', arg: (c - 0.4) / 0.6, until: G.time + f.axeCd + 0.05 }; return; } // (a hard throw let go a little early goes as soon as it can)
  f.axeCd = c ? AXE_WAIT.hard : AXE_WAIT.quick; f._cdHard = !!c;
  const at = (c ? 0.1 : 0.08) + 0.07 * (1 - clamp((f.aimHeld || 0) / 0.16, 0, 1)); // (thrown the moment you press right mouse: the arm has to go back first)
  f.startAct({ kind: c ? 'heavy' : 'light', dur: (c ? 0.42 : 0.37) + at, anim: 'thAxe', moveMul: 0.65, lockFace: true, range: 20, events: [{ at, fn: () => {
    G.projectile(f, { speed: 34 + 9 * c, dmg: 72 + 78 * c, radius: 0.3, life: 2.4, cross: true, gravity: 3.3 - 1.6 * c, color: 0xd6dbe2, model: 'axe', opts: { kind: 'ranged', heavy: c > 0 } }); Sfx3(f, 'javelin', 0.8);
  } }] });
}
WEAPONS.hatchet = {
  id: 'hatchet', name: 'Hatchet', role: 'Berserker', pref: 1.35, atk: 1.7, rmb: 'block', hpMul: 1.08, speed: 1.1, icon: '⚒️', color: '#e08a6a',
  desc: 'Fast and relentless. Bloodrage makes you stronger, faster and heals you, Savage Leap pounces and Hurl Axe breaks armor from range.',
  rmbText: 'Block',
  light(f) {
    if (f.has('axegrip') && f.rmb) return axeThrow(f, 0);
    lightAct(f);
  },
  heavy(f, c) { if (f.has('axegrip') && f.rmb) return axeThrow(f, 0.4 + 0.6 * c); f.startAct(meleeAct(f, { kind: 'heavy', dmg: 122 + 34 * c, wind: 0.22, dur: 0.66, anim: 'slash', range: 2.5, arc: 90, lunge: 2 })); },
  abilities: {
    q: { name: 'Bloodrage', cd: 20, icon: '🩸', desc: 'Let the beast out: for 8 s you glow red, deal +20% damage, run 20% faster and heal a little every second.', ai: { min: 0, max: 8 },
      use(f) {
        f.addStatus('berserk', 8); G.fx.roarWave(f.pos, 3.2, 0xff2814); G.fx.burst(f.chest(), 0xff2a18, 22, 6); Sfx3(f, 'ironwill');
        for (let i = 1; i <= 8; i++) G.later(i, () => { if (f.alive) G.heal(f, f, 30); });
        return true;
      } },
    r: { name: 'Savage Leap', cd: 13, icon: '🐺', desc: 'Swing the axe round like a windmill, twice, pushing forward each time (5 m in all). Both hits stagger, the second also slows. You are a little slower while the axe comes to rest.', ai: { min: 0.5, max: 5.5 },
      use(f) {
        abSwing(f, { anim: 'mill', hits: [0.3, 0.72], dur: 1.12, range: 2.8, arc: 80, dmg: [100, 120], grit: true, follow: {}, wide: [0.12, 0.2], sound: 'heavySwing', opts: (i) => ({ stagger: true, sure: STAGGER.full, ...(i ? { slow: { mul: 0.6, t: 2 } } : {}) }) });
        const a = f.act, step = (dist, from, to) => ({ dist, from, to, dir: fwd(f.yaw), speed: dist / (to - from) }); a.moveMul = 0; a.range = 5.5;
        a.dash = step(3, 0.04, 0.3); a.then = { at: 0.42, fn: () => { if (f.act === a) a.dash = step(2, 0.42, 0.7); } }; a.tail = { from: 0.84, mul: 0.6 };
        G.later(0.77 * PACE.ability / slowOf(f.wid, 'ability'), () => { if (f.act !== a || !f.alive) return; const p = ahead(f, 1.25); G.fx.crack(p, 1.25, 0xff9a50, 2.4, 0.7); G.fx.dust(p); G.shakeAt(f, 0.16); }); // (the second one ends in the floor)
        return true;
      } },
    f: { name: 'Hurl Axe', cd: 10, icon: '🪃', desc: 'Throw your axe. The target is slowed and takes 20% more damage for 5 s.', ai: { min: 4, max: 18 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.64, anim: 'throw', moveMul: 0.6, lockFace: true, range: 20, events: [{ at: 0.19, fn: () => {
          G.projectile(f, { speed: 38, dmg: 170, radius: 0.36, life: 2.4, cross: true, gravity: 2.8, color: 0xffc048, model: 'axeBig', opts: { rend: 5, slow: { mul: 0.7, t: 2 }, kind: 'ranged' } }); Sfx3(f, 'javelin');
        } }] });
        return true;
      } }
  }
};

// ============================== FLAIL & SHIELD ==============================
WEAPONS.flail = {
  id: 'flail', name: 'Flail & Shield', role: 'Warden', pref: 1.9, atk: 2.5, rmb: 'block', strongBlock: true, hpMul: 1.2, speed: 1.04, icon: '⛓️', color: '#f0d890',
  desc: 'A protector. The shield blocks nearly everything, Smiting Chain heals your team as it hits, and Warding Aura hardens allies.',
  rmbText: 'Block (strong)',
  light(f) {
    const s = [{ dmg: 80, anim: 'slash' }, { dmg: 80, anim: 'slash2' }, { dmg: 108, wind: 0.2, dur: 0.58, anim: 'slash', lunge: 1.6 }][f.nextCombo(3)];
    f.startAct(meleeAct(f, Object.assign({ wind: 0.15, dur: 0.46, lunge: 1, range: 2.6, arc: 100 }, s)));
  },
  heavy(f, c) { f.startAct(meleeAct(f, { kind: 'heavy', dmg: 165 + 60 * c, wind: 0.26, dur: 0.72, anim: 'slash', range: 2.7, arc: 90, lunge: 2, opts: { stun: 0.4 } })); },
  abilities: {
    q: { name: 'Smiting Chain', cd: 13, icon: '✨', desc: 'A holy strike that also heals you and allies within 6 m.', ai: { min: 0, max: 3 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.6, anim: 'slash', moveMul: 0.3, lockFace: true, range: 3, events: [{ at: 0.25, fn: () => {
          G.fx.slash(f, 2.9, 120, 0xffe9a0); Sfx3(f, 'slash'); G.melee(f, 2.9, 120, 150, { kind: 'melee' });
          G.fx.ring(f.pos, 6, 0xffe9a0); Sfx3(f, 'heal');
          for (const a of G.alliesOf(f, 6)) { G.heal(f, a, 130); sparkle(a.pos, [0xffe9a0, 0x9dffb0], 8); }
        } }] });
        return true;
      } },
    r: { name: 'Warding Aura', cd: 20, icon: '🔰', desc: 'You and allies within 7 m take 30% less damage for 6 s.', ai: { min: 0, max: 14, noLos: true, cond: allyHurt(0.75) },
      use(f) { G.fx.ring(f.pos, 7, 0x6aa8ff); Sfx3(f, 'ironwill'); for (const a of G.alliesOf(f, 7)) a.addStatus('fortify', 6); return true; } },
    f: { name: 'Arcane Burst', cd: 15, icon: '💠', desc: 'Blast everyone around you back and cleanse your burns, bleeds, poison, slows and roots.', ai: { min: 0, max: 3.2 },
      use(f) {
        f.startAct({ kind: 'ability', grit: true, dur: 0.55, anim: 'spin', moveMul: 0.4, lockFace: true, range: 3.5, events: [{ at: 0.22, fn: () => {
          G.fx.ring(f.pos, 3.6, 0x9fc8ff); G.fx.explosion(f.chest(), 2.2, 0x6aa8ff); Sfx3(f, 'voidcast');
          G.aoe(f, f.pos, 3.6, 130, { knock: 3.5, kind: 'magic' });
          for (const k of ['burn', 'bleed', 'poison', 'slow', 'root', 'rend']) delete f.st[k];
        } }] });
        return true;
      } }
  }
};

// ============================== BOW ==============================
WEAPONS.bow = {
  id: 'bow', name: 'Bow', role: 'Ranger', pref: 16, atk: 40, rmb: 'aim', hpMul: 0.9, speed: 1.02, projSpeed: 55, icon: '🏹', color: '#a8d08a',
  desc: 'Arrows fly in an arc, so lead your target. Venom Arrow poisons, Arrow Storm rains on an area and Leaping Shot gets you out of trouble.',
  rmbText: 'Aim (zoom)',
  light(f) {
    f.startAct({ kind: 'light', dur: 0.5, anim: 'shoot', moveMul: 0.6, lockFace: true, range: 40, events: [{ at: 0.22, fn: () => {
      G.projectile(f, { speed: 55, dmg: 95, radius: 0.3, life: 1.0, color: 0xd8c9a0, model: 'javelin', gravity: 3, opts: { kind: 'ranged' } }); Sfx3(f, 'arrow');
    } }] });
  },
  heavy(f, c) {
    f.startAct({ kind: 'heavy', dur: 0.5, anim: 'shoot', moveMul: 0.4, lockFace: true, range: 45, events: [{ at: 0.12, fn: () => {
      G.projectile(f, { speed: 72, dmg: 140 + 90 * c, radius: 0.3, life: 1.0, color: 0xd8c9a0, model: 'javelin', gravity: 2, opts: { kind: 'ranged', stagger: true } }); Sfx3(f, 'arrow');
    } }] });
  },
  abilities: {
    q: { name: 'Venom Arrow', cd: 12, icon: '☠', desc: 'An arrow that poisons the target for 6 s.', ai: { min: 5, max: 32 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.5, anim: 'shoot', moveMul: 0.5, lockFace: true, range: 35, events: [{ at: 0.2, fn: () => {
          G.projectile(f, { speed: 60, dmg: 100, radius: 0.32, life: 1.0, color: 0x7dff5a, model: 'javelin', gravity: 2.5, opts: { poison: { dps: 30, t: 6 }, kind: 'ranged' } }); Sfx3(f, 'arrow');
        } }] });
        return true;
      } },
    r: { name: 'Arrow Storm', cd: 16, icon: '🌧', desc: 'Arrows rain on the target area for 2.5 s, damaging and slowing.', ai: { min: 5, max: 22 },
      use(f) {
        const p = f.getAimGround(22);
        f.startAct({ kind: 'ability', dur: 0.6, anim: 'shoot', moveMul: 0.3, lockFace: true, range: 22, events: [{ at: 0.25, fn: () => {
          Sfx3(f, 'arrow'); G.fx.telegraph(p, 4, 0.6, 0xd8c9a0);
          G.later(0.6, () => zone(f, p, 4, 2.5, 0xd8c9a0, 0.5, () => {
            Sfx3At(p, 'arrow', 0.6);
            for (let i = 0; i < 10; i++) { const a = Math.random() * TAU, rr = Math.random() * 4; G.fx.particle(new V3(p.x + Math.cos(a) * rr, p.y + 6, p.z + Math.sin(a) * rr), new V3(0, -22, 0), 0xe8dcc0, 0.05, 0.28, 0, false); }
            G.aoe(f, p, 4, 55, { unblockable: true, kind: 'ranged', slow: { mul: 0.6, t: 1 }, noStagger: true });
          }, 0.12));
        } }] });
        return true;
      } },
    f: { name: 'Leaping Shot', cd: 12, icon: '↩', desc: 'Spring 5 m backward and fire a hard-hitting arrow as you go.', ai: { min: 0, max: 5 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.5, anim: 'shoot', moveMul: 0, lockFace: true, iframes: [0, 0.2], range: 12, dash: { dist: 5.5, from: 0, to: 0.3, dirVec: fwd(f.faceYaw).negate() }, events: [
          { at: 0.02, fn: () => { f.vy = 4.5; Sfx3(f, 'dodge'); } },
          { at: 0.28, fn: () => { G.projectile(f, { speed: 60, dmg: 150, radius: 0.32, life: 0.8, color: 0xd8c9a0, model: 'javelin', gravity: 2, opts: { knock: 2, kind: 'ranged' } }); Sfx3(f, 'arrow'); } }] });
        return true;
      } }
  }
};

// ============================== BLUNDERBUSS ==============================
WEAPONS.blunder = {
  id: 'blunder', name: 'Blunderbuss', role: 'Brawler', pref: 5.5, atk: 8.5, rmb: 'block', autoFire: true, reloadTime: 0.95, hpMul: 1.05, speed: 1.03, icon: '💣', color: '#d0b890',
  desc: 'A short-range scattergun: every enemy in the cone is hit. Net Shot roots, Blast Jump throws you clear and Mortar Volley lobs bombs.',
  rmbText: 'Block',
  light(f) {
    if (f.reload > 0) return;
    f.startAct({ kind: 'light', dur: 0.3, anim: 'shoot', moveMul: 0.6, lockFace: true, range: 9, events: [{ at: 0.03, fn: () => {
      G.fx.cone(f, 9, 26, 0xffc070); Sfx3(f, 'shotgun', 0.8); G.fx.shot(f.tipPos(), f.aimDir, 1.5); if (f === G.player) G.shake = Math.min(1, G.shake + 0.15);
      for (const e of G.targets(f)) if (G.inSwing(f, e, 9, 26) && Phys.los(f.pos, e.pos) && !G.shielded(f, e)) G.damage(f, e, Math.round(lerp(150, 85, clamp(d2(f.pos, e.pos) / 9, 0, 1))), { kind: 'ranged', basic: true });
      f.reload = 0.95;
    } }] });
  },
  heavy(f) { this.light(f); },
  abilities: {
    q: { name: 'Net Shot', cd: 14, icon: '🕸', desc: 'Fire a weighted net. The enemy it hits is rooted for 2 s.', ai: { min: 3, max: 14 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.4, anim: 'shoot', moveMul: 0.4, lockFace: true, range: 16, events: [{ at: 0.1, fn: () => {
          G.projectile(f, { speed: 30, dmg: 60, radius: 0.55, life: 0.6, color: 0xb8b0a0, model: 'knife', opts: { root: 2, kind: 'ranged' } }); Sfx3(f, 'trapSet');
        } }] });
        return true;
      } },
    r: { name: 'Blast Jump', cd: 13, icon: '🚀', desc: 'Fire at your feet: enemies in front are blasted and you are thrown 6 m backward.', ai: { min: 0, max: 4 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.5, anim: 'shoot', moveMul: 0, lockFace: true, range: 6, events: [{ at: 0.05, fn: () => {
          G.fx.cone(f, 6, 60, 0xff9040); G.fx.dust(f.pos); Sfx3(f, 'shotgun'); G.fx.shot(f.tipPos(), f.aimDir, 1.5); G.shakeAt(f, 0.3);
          G.melee(f, 6, 60, 150, { knock: 3, kind: 'ranged' });
          f.knock.addScaledVector(fwd(f.yaw), -30); f.vy = 6; f.yOff = Math.max(f.yOff, 0.02);
        } }] });
        return true;
      } },
    f: { name: 'Mortar Volley', cd: 16, icon: '🎇', desc: 'Lob three bombs in an arc. Each explodes on landing.', ai: { min: 6, max: 20 },
      use(f) {
        const ev = [0.15, 0.35, 0.55].map((at, i) => ({ at, fn: () => {
          const save = f.aimDir.clone(); f.aimDir.y = Math.max(f.aimDir.y, 0) + 0.42; f.aimDir.normalize();
          G.projectile(f, { speed: 19, dmg: 50, radius: 0.5, life: 3, gravity: 14, color: 0x4a4038, color2: 0xff9040, model: 'fireball', scale: 1.5, yawOff: (i - 1) * 0.13, explode: { r: 2.6, dmg: 110, opts: { kind: 'ranged' } }, opts: { kind: 'ranged' } });
          f.aimDir.copy(save); Sfx3(f, 'shotgun', 0.5); G.fx.shot(f.tipPos(), f.aimDir, 1.5);
        } }));
        f.startAct({ kind: 'ability', dur: 0.75, anim: 'shoot', moveMul: 0.3, lockFace: true, range: 20, events: ev });
        return true;
      } }
  }
};

// ============================== LIFE STAFF ==============================
WEAPONS.life = {
  id: 'life', name: 'Life Staff', role: 'Healer', pref: 12, atk: 28, rmb: 'channel', mana: true, hpMul: 0.95, speed: 1.0, projSpeed: 32, icon: '💚', color: '#7dff95',
  desc: 'Keeps the team alive. Hold right mouse to mend the most hurt ally nearby, drop a Verdant Circle, or burst-heal everyone with Radiant Burst.',
  rmbText: 'Mend the most hurt ally (uses mana)',
  light(f) {
    f.startAct({ kind: 'light', dur: 0.5, anim: 'cast', moveMul: 0.6, lockFace: true, range: 28, events: [{ at: 0.17, fn: () => {
      shot(f, { speed: 32, dmg: 55, color: 0x7dff95, color2: 0xffffff }); f.mana = Math.min(100, f.mana + 4); Sfx3(f, 'heal', 0.5);
    } }] });
  },
  heavy(f, c) {
    f.startAct({ kind: 'heavy', dur: 0.6, anim: 'cast', moveMul: 0.4, lockFace: true, range: 28, events: [{ at: 0.15, fn: () => {
      shot(f, { speed: 28, dmg: 90 + 40 * c, radius: 0.5, scale: 1.6, color: 0x7dff95, color2: 0xffffff }); Sfx3(f, 'heal', 0.7);
    } }] });
  },
  channel(f, dt) {
    if (f.mana <= 1) return false;
    const t = hurtAlly(f, 14); if (!t || t.hp >= t.maxHp) return false;
    f.mana -= 20 * dt;
    f.chanTick = (f.chanTick || 0) - dt;
    if (f.chanTick <= 0) { f.chanTick = 0.25; G.heal(f, t, 24); sparkle(t.pos, [0x7dff95, 0xd0ffd8], 3); if (t !== f) G.fx.tracer(f.tipPos(), t.chest()); Sfx3(f, 'heal', 0.35); }
    return true;
  },
  abilities: {
    q: { name: 'Verdant Circle', cd: 18, mana: 30, icon: '⭕', desc: 'A circle of light for 6 s. Allies standing in it are healed.', ai: { min: 0, max: 99, noLos: true, cond: allyHurt(0.75) },
      use(f) {
        const h = hurtAlly(f, 16); const p = f.isPlayer ? f.getAimGround(16) : (h || f).pos.clone();
        f.startAct({ kind: 'ability', dur: 0.5, anim: 'cast2', moveMul: 0.3, lockFace: true, events: [{ at: 0.2, fn: () => {
          Sfx3At(p, 'heal');
          zone(f, p, 3.6, 6, 0x5aff8a, 0.5, () => { for (const a of G.alliesOf(f)) if (d2(a.pos, p) < 3.6 && Phys.los(p, a.pos)) { G.heal(f, a, 30); sparkle(a.pos, [0x7dff95], 2); } });
        } }] });
        return true;
      } },
    r: { name: 'Radiant Burst', cd: 20, mana: 35, icon: '🌟', desc: 'Instantly heal yourself and every ally within 9 m.', ai: { min: 0, max: 99, noLos: true, cond: allyHurt(0.55) },
      use(f) {
        G.fx.ring(f.pos, 9, 0x9dffb0); G.fx.explosion(f.chest(), 2, 0x7dff95); Sfx3(f, 'heal', 1.2);
        for (const a of G.alliesOf(f, 9)) { G.heal(f, a, 230); sparkle(a.pos, [0x7dff95, 0xffffff], 12); }
        return true;
      } },
    f: { name: 'Guardian Light', cd: 16, mana: 20, icon: '🕊', desc: 'Heal the most hurt ally within 16 m and shield them: 30% less damage for 5 s.', ai: { min: 0, max: 99, noLos: true, cond: allyHurt(0.7) },
      use(f) {
        const t = hurtAlly(f, 16) || f;
        G.heal(f, t, 140); t.addStatus('fortify', 5); sparkle(t.pos, [0x6aa8ff, 0xffffff], 14); G.fx.ring(t.pos, 1.6, 0x6aa8ff);
        if (t !== f) G.fx.tracer(f.tipPos(), t.chest()); Sfx3(f, 'heal');
        return true;
      } }
  }
};

// ============================== ICE GAUNTLET ==============================
const STORM = { r: 7 }; // the blizzard's radius (was 4: three characters wider all round)
const SHELL_HP = 400; // what the block of ice holds before it breaks open
WEAPONS.ice = {
  id: 'ice', name: 'Ice Gauntlet', role: 'Frost Mage', pref: 12, atk: 28, rmb: 'block', mana: true, hpMul: 0.92, speed: 0.98, projSpeed: 34, icon: '❄️', color: '#8fd8ff',
  desc: 'Controls space. Rime Path digs through the ground and shoots up where you want, Blizzard Field slows everyone inside, and Frozen Shell makes you untouchable.',
  rmbText: 'Block (weak)',
  light(f) {
    if (castWait(f, 0)) return;
    f.startAct({ kind: 'light', dur: 0.45, anim: 'palm', moveMul: 0.6, lockFace: true, range: 28, events: [{ at: 0.15, fn: () => {
      shot(f, { speed: 34, dmg: 102, model: 'icebolt', color: 0x8fd8ff, color2: 0xffffff, opts: { slow: { mul: 0.85, t: 1.5 }, kind: 'magic' } }); f.mana = Math.min(100, f.mana + 4); Sfx3(f, 'ice', 0.6);
    } }] });
  },
  heavy(f, c) {
    if (castWait(f, 1, c)) return;
    f.startAct({ kind: 'heavy', dur: 0.6, anim: 'palm', moveMul: 0.4, lockFace: true, range: 28, events: [{ at: 0.2, fn: () => {
      shot(f, { speed: 30, dmg: 127 + 41 * c, radius: 0.5, scale: 1.7, model: 'icebolt', color: 0x8fd8ff, color2: 0xffffff, opts: { slow: { mul: 0.65, t: 2 }, kind: 'magic' } }); Sfx3(f, 'ice');
    } }] });
  },
  abilities: {
    q: { name: 'Rime Path', cd: 13, mana: 25, icon: '🧊', desc: 'Kneel with your hand on the ground: ice digs forward under it, up to 13 m. Press again to pull it up wherever it is: one huge spike, 250 damage, throws enemies up, staggers them even through grit and roots them. You stay where you are until it stands. By itself it comes up at the end of the way or at a wall. Getting hit out of it stops the ice.', ai: { min: 0.5, max: 11 },
      use: (f) => moleStart(f),
      follow: { early: true, quick: true, wait: 0.1, name: 'Pull up the spike', icon: '🗻', win: 1.6, max: 99, hold: (f) => moleNear(f), use: (f) => moleUp(f) } },
    r: { name: 'Blizzard Field', cd: 18, mana: 30, icon: '🌨', desc: 'A storm of ice for 5 s at the target spot, 7 m to every side: enemies inside are damaged and slowed by half.', ai: { min: 3, max: 16 },
      use(f) {
        const p = f.getAimGround(16);
        f.startAct({ kind: 'ability', dur: 0.5, anim: 'stabX', moveMul: 0.3, lockFace: true, range: 16, events: [{ at: 0.2, fn: () => {
          Sfx3At(p, 'ice');
          G.fx.blizzard(p, STORM.r, 5, f);
          for (let t = 0.5; t <= 5.001; t += 0.5) G.later(t, () => G.aoe(f, p, STORM.r, 20, { unblockable: true, kind: 'magic', slow: { mul: 0.5, t: 1 }, quiet: true, noStagger: true }));
        } }] });
        return true;
      } },
    f: { name: 'Frozen Shell', cd: 22, icon: '⛄', desc: 'Encase yourself in ice for 3 s: nothing gets to you and mana returns. The ice itself can take 400 damage: enemies can hack it open, and then it does nothing to them. Left whole it bursts at the end, damaging and rooting enemies nearby. Press again after 0.2 s (or roll) to break out early, without the burst.', ai: { min: 0, max: 99, noLos: true, cond: (f) => f.hp < f.maxHp * 0.4 },
      use(f) {
        f.addStatus('tomb', 3, { hp: SHELL_HP, n: 100 }); for (const k of ['burn', 'bleed', 'poison']) delete f.st[k];
        Sfx3(f, 'ice');
        f.startAct({ kind: 'stance', dur: 3, anim: 'parry', moveMul: 0, update(dt) { f.mana = Math.min(100, f.mana + 14 * dt); },
          onEnd() { delete f.st.tomb; for (const k of ['q', 'r', 'f']) delete f.st['fu_' + k]; G.fx.explosion(f.chest(), 3, 0x8fd8ff); Sfx3(f, 'pylonBreak', 0.9); G.aoe(f, f.pos, 3, 120, { kind: 'magic', root: 1 }); } });
        return true;
      }, follow: { early: true, wait: 0.2, name: 'Break out', icon: '⛏', win: 3, max: 3, hold: () => false, use: (f) => { delete f.st.tomb; G.fx.burst(f.chest(), 0xdff4ff, 18, 5); Sfx3(f, 'pylonBreak', 0.6); return true; } } }
  }
};

// ============================== VOID GAUNTLET ==============================
WEAPONS.void = {
  id: 'void', name: 'Void Gauntlet', role: 'Void Caller', pref: 10, atk: 24, rmb: 'block', mana: true, hpMul: 1.0, speed: 1.0, projSpeed: 30, icon: '🔮', color: '#b080ff',
  desc: 'Half caster, half duelist. Rift Blade turns your attacks into life-stealing sword cuts, Withering Orb weakens all it passes and Siphon Tether drains a target.',
  rmbText: 'Blood for mana: health turns into mana while you hold it. With Rift Blade drawn: block',
  channel(f, dt) { return bloodMana(f, dt); },
  light(f) {
    if (f.has('voidblade')) {
      const i = f.nextCombo(2);
      const a = meleeAct(f, { as: 'rift', kind: 'light', dmg: 105, wind: 0.14, dur: 0.42, anim: i ? 'slash2' : 'slash', moveMul: 0.4, range: 3.1, arc: 100, lunge: 1.1, sound: 'riftCut' }); a.sweep.onHit = () => G.heal(f, f, 21); f.startAct(a);
      return;
    }
    if (castWait(f, 0)) return;
    f.startAct({ kind: 'light', dur: 0.48, anim: 'palm', moveMul: 0.6, lockFace: true, range: 24, events: [{ at: 0.16, fn: () => {
      shot(f, { speed: 30, dmg: 102, model: 'voidbolt', color: 0xa060ff, color2: 0x301050 }); f.mana = Math.min(100, f.mana + 4); Sfx3(f, 'voidcast', 0.5);
    } }] });
  },
  heavy(f, c) {
    if (f.has('voidblade')) {
      const a = meleeAct(f, { as: 'rift', kind: 'heavy', dmg: 131 + 44 * c, wind: 0.24, dur: 0.65, anim: 'thrust', moveMul: 0.3, range: 3.3, arc: 70, lunge: 2.4, sound: 'riftThrust' }); a.sweep.onHit = () => G.heal(f, f, 35); f.startAct(a);
      return;
    }
    if (castWait(f, 1, c)) return;
    f.startAct({ kind: 'heavy', dur: 0.6, anim: 'palm', moveMul: 0.4, lockFace: true, range: 24, events: [{ at: 0.2, fn: () => {
      shot(f, { speed: 27, dmg: 127 + 41 * c, radius: 0.5, scale: 1.7, model: 'voidbolt', color: 0xa060ff, color2: 0x301050 }); Sfx3(f, 'voidcast');
    } }] });
  },
  abilities: {
    q: { name: 'Rift Blade', cd: 20, mana: 25, icon: '🗡', desc: 'Your attacks become sword cuts of void energy that heal you for part of the damage, and right mouse blocks. Holding it costs no mana. It stays until a skill takes you down to 0 mana: with the blade out you can cast even without enough mana, but that empties you and the blade is gone. Press again to put it away and shoot again: the cooldown starts when the blade is gone.', ai: { min: 0, max: 12 },
      use(f) { f.addStatus('voidblade', 9999); G.fx.ring(f.pos, 1.5, 0xb080ff); Sfx3(f, 'voidcast'); return true; } },
    r: { name: 'Withering Orb', cd: 14, mana: 25, icon: '🟣', desc: 'A huge slow orb that flies about 11 m where you look, up or down too. It goes through enemies and blocks: each one is slowed and takes 20% more damage for 6 s. Ground and walls stop it: it sticks there until its time is up. Then it comes back green to the spot where you cast it and sinks into the ground: a 6.5 m pool that heals only you and your team by 32 a second for 4.5 s. Press again to blow it up early (4 m, 120 damage), or to drop the pool where the green orb is.', ai: { min: 3, max: 18 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.4, anim: 'stabX', moveMul: 0.3, lockFace: true, range: 20, events: [{ at: 0, fn: () => {
          const lane = orbLane(f); shot(f, { lane, from: lane.hand, dir: lane.dir, model: 'orb', back: true, speed: ORB.speed, dmg: 95, radius: ORB.hit, life: 6, pierce: true, scale: 4, color: 0x8040e0, color2: 0x200838, opts: { rend: 6, slow: { mul: 0.7, t: 2 }, kind: 'magic', unblockable: true } }); Sfx3(f, 'voidcast');
        } }] });
        return true;
      } },
    f: { name: 'Siphon Tether', cd: 16, mana: 20, icon: '🧿', desc: 'Fire a line that reaches 13 m almost at once. The first enemy it hits is bound: they are rooted for 1 s, then you drain their health into yours for 4 s. A block does not stop it.', ai: { min: 0, max: 12 },
      use(f) {
        // (an aimed shot, but so fast that it lands almost at once; a block does not stop it, a roll does)
        f.startAct({ kind: 'ability', dur: 0.45, anim: 'stabX', moveMul: 0.3, lockFace: true, range: 13, events: [{ at: 0.18, fn: () => {
          Sfx3(f, 'voidcast');
          shot(f, { model: 'boltTether', speed: 85, life: 13 / 85, radius: 0.65, dmg: 60, color: 0xff60d0, opts: { kind: 'magic', root: 1, unblockable: true }, onHit: (t) => {
            G.fx.tether(f, t, 4);
            for (let i = 1; i <= 8; i++) G.later(i * 0.5, () => {
              if (!f.alive || !t.alive || d2(f.pos, t.pos) > 16) return;
              G.dot(f, t, 24, 'bleed'); G.heal(f, f, 24); sparkle(f.pos, [0xb080ff], 2);
            });
          } });
        } }] });
        return true;
      } }
  }
};

WEAPON_ORDER.push('hammer', 'gaxe', 'gsword', 'hatchet', 'flail', 'bow', 'blunder', 'life', 'ice', 'void');
