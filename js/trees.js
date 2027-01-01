'use strict';
// The four classes and their skill trees. Every class weapon has two branches: active skills (you bring three), an upgrade
// under each skill, passives, and one capstone per branch. You have TREE_POINTS per weapon. All names are original.
//
// A node: { id, t: branch 0/1, r: row, c: column, n: name, ic: icon, d: text, and one of
//   sk: an ability            (an active skill)
//   of: a skill node's id     (an upgrade: its hooks only run for that skill)
//   nothing / cap: true       (a passive / the capstone) }
// and any of these hooks (f = the owner, e = the other one, o = hit options, c = { sk, dist, ang, blocked, dmg }):
//   mul(f, e, o, c) -> damage x    taken(f, e, o, c) -> damage taken x    hit(f, e, o, c)    use(f, ab)
//   dodge(f)    block(f, e) -> stamina cost x    heal: healing received x    lethal(f) -> true = survives
const TREE_POINTS = 19, CAP_NEEDS = 10; // (user, 2026-12-25: 19 points like theirs.) A row opens with one point in the row above it, the capstone with ten points in its branch. Rows and columns: bigtree.js
// FOCUS (user, 2026-12-22: "focus on main skills right now for all weapons till we reach fun combat"): the menu and the bots use only these
// weapons, and the trees hold only the main skills. Nothing is deleted: on = false brings everything back, with everyone's old builds.
// extras = small nodes that stay (without Throwing Grip there is no way to throw axes with the left button).
// more = the six old weapons without a tree can be picked too. (The git branch all-weapons differs from master only in this line and the version.)
const FOCUS = { on: false, weapons: ['gsword', 'hatchet', 'spear', 'sns', 'musket', 'void', 'fire', 'ice', 'gaxe', 'hammer', 'life'], extras: ['ha_grip'], more: true };
const nodeShown = (n) => !FOCUS.on || !!n.sk || FOCUS.extras.includes(n.id);
const CLASSES = [
  { id: 'hexshot', name: 'Hexshot', icon: '🎯', wids: ['musket', 'void'], role: 'Marksman · Void caller', color: '#b08cff', desc: 'Picks fights apart from range, then opens a rift blade when somebody gets close.' },
  { id: 'warbrand', name: 'Warbrand', icon: '⚜️', wids: ['gsword', 'hatchet'], role: 'Blademaster · Axe thrower', color: '#ffb35c', desc: 'Thrown axes cripple a target on the way in, the greatsword finishes it. Changes stance with its skills.' },
  { id: 'vanguard', name: 'Vanguard', icon: '🛡️', wids: ['spear', 'sns'], role: 'Skirmisher · Guardian', color: '#ffd76a', desc: 'Knocks people down with the spear and holds the line behind the shield.' },
  { id: 'frostfire', name: 'Frostfire', icon: '🔥', wids: ['fire', 'ice'], role: 'Fire mage · Frost mage', color: '#7fd4ff', desc: 'Freezes the ground, then sets it alight. Fragile, and deadly to anyone standing still.' },
  { id: 'breaker', name: 'Breaker', icon: '🔨', wids: ['gaxe', 'hammer'], role: 'Reaver · Juggernaut', color: '#ff8a5c', desc: 'Drags a group together with the great axe, then flattens it with the war hammer. Slow, but every blow counts.' },
  { id: 'dawnkeeper', name: 'Dawnkeeper', icon: '🌿', wids: ['life', 'sns'], team: true, role: 'Healer · Guardian', color: '#7fe8bd', desc: 'Keeps the team on its feet with light, and steps in front of them with the shield. Shines in a team, hard work alone.' }
];
const classWids = () => [...new Set(CLASSES.flatMap(c => c.wids))]; // (a weapon can be in two classes)
if (FOCUS.on) CLASSES.splice(0, CLASSES.length, ...CLASSES.filter(c => c.wids.every(w => FOCUS.weapons.includes(w))));
const classOf = (wids) => CLASSES.find(c => c.wids.every(w => wids.includes(w)));

// ================= helpers =================
// The three blasts of Fault Line: how far out, how wide (radius), damage. The circles overlap; everybody is hit at most once.
const RUIN = [[2.4, 3.8, 150], [6.5, 4.4, 165], [11.3, 5.2, 180]];
const DEBUFFS = ['slow', 'root', 'stun', 'rend', 'burn', 'bleed', 'poison', 'weaken', 'wither', 'chill', 'rupture'];
const debuffs = (e) => DEBUFFS.reduce((n, k) => n + (e.has(k) ? 1 : 0), 0);
const held = (e) => e.has('slow') || e.has('root') || e.has('stun');
// Takes time off the cooldowns of the weapon in hand: `s` seconds, or a share of the full cooldown when below 1 and pct is set
function cut(f, amount, pct, notAb, wid) {
  const w = wid || f.wid, c = f.cdsBy[w]; if (!c) return;
  for (const k of ['q', 'r', 'f']) { const ab = f.kit[w][k]; if (c[k] > 0 && ab !== notAb) c[k] = Math.max(0, c[k] - (pct ? ab.cd * amount : amount)); }
}
// Something that may only happen once every `s` seconds
function every(f, key, s) { f.icd = f.icd || {}; if (G.time < (f.icd[key] || -1)) return false; f.icd[key] = G.time + s; return true; }
// Once per use of a skill (a skill that hits three people still counts once)
const oncePer = (f, key) => { const a = f.act; if (!a) return every(f, key, 0.5); a.once = a.once || {}; if (a.once[key]) return false; a.once[key] = true; return true; };
function stack(f, k, t, max, data) { const s = f.st[k]; f.st[k] = Object.assign({ t, max: t, n: Math.min(max, ((s && s.t > 0 && s.n) || 0) + 1) }, data || {}); return f.st[k].n; }
const might = (f, mul, t) => { const s = f.st.might; if (!s || s.t <= 0 || s.mul <= mul) f.addStatus('might', t, { mul }); };
const haste = (f, mul, t) => f.addStatus('haste', t, { mul });
const stamina = (f, n) => { f.stamina = clamp(f.stamina + n, 0, 100); };
const extend = (e, by) => { for (const k of DEBUFFS) { const s = e.st[k]; if (s && s.t > 0 && k !== 'stun' && k !== 'root') s.t = Math.min(s.t * (1 + by), (s.max || s.t) * 1.6); } };
const pushFrom = (p, e, n) => { if (e.stands()) return; const d = new V3(e.pos.x - p.x, 0, e.pos.z - p.z); if (d.lengthSq() > 1e-3) e.knock.addScaledVector(d.normalize(), n * 3); };

// Earthroar: the sword goes down into the stone (PLANT.stab), the floor cracks at once, and the crater bursts about a second after that (PLANT.burst; half a second later than before: user, 2026-12-25)
// The first stab of Steadfast Lunge holds whoever it finds until the slash that follows has landed, and a good moment longer (user, 2027-01-01: "to basically guarantee they get hit by the next slash")
const lungeHold = (f) => { const c = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('gsword:Impale') : null, t1 = c && c.hitAt != null ? c.hitAt : 0.18, t2 = c && c.hit2 != null ? c.hit2 : 0.47, sp = (c && c.speedMul ? c.speedMul : 100) / 100; return Math.max(0.1, t2 - t1) * PACE.ability / (slowOf(f.wid, 'ability') * sp) + 0.45; };
const PLANT = { stab: 0.19, burst: 0.8125, dur: 1.1725 };
function plantSword(f, o) {
  const real = (t) => t * PACE.ability / slowOf(f.wid, 'ability'), at = f.pos.clone();
  f.addStatus('planted', real(PLANT.burst) + 0.1);
  f.startAct({ kind: 'ability', grit: true, dur: PLANT.dur, anim: 'plant', moveMul: 0, lockFace: true, range: o.r, tail: { from: PLANT.burst + 0.16, mul: 0.6 }, events: [
    { at: PLANT.stab, fn: () => { at.copy(f.pos); G.fx.crater(at, o.r, real(PLANT.burst - PLANT.stab)); Sfx3(f, 'block'); G.shakeAt(f, 0.15); } },
    { at: PLANT.burst, fn: () => { G.fx.erupt(at, o.r); if (typeof PowerSnd !== 'undefined') PowerSnd.slam(f, at); Sfx3(f, 'slam'); G.shakeAt(f, 0.42); G.aoe(f, at, o.r, o.dmg, Object.assign({ kind: 'melee' }, o.opts)); o.after(); } }] });
  return true;
}
// ================= new skills =================
const METEOR = 0.8;
const NEW = {
  gsword: [
    { name: 'Upward Rend', cd: 14, icon: '⤴️', desc: 'An uppercut at your crosshair, which it follows until it lands: whoever is close in front of you is lifted off their feet and staggered for 0.9 s, even through grit. Breaks armor for 5 s.', ai: { min: 0, max: 3.2 },
      use: (f) => abSwing(f, { anim: 'upper', cross: 3, follow: { cross: 3 }, wide: [0.15, 0.4], wind: 0.2, dur: 0.5, range: 3.2, arc: 50, lunge: 1.6, dmg: 100, grit: true, sound: 'heavySwing', opts: { rend: 5, knockUp: 6, stagger: true, launch: 0.9 } }),
      follow: { node: 'gs_sky', name: 'Skyfall', icon: '🌠', click: true, win: 1.3, max: 4, use: (f) => { f.vy = 6; abSwing(f, { anim: 'chop', wind: 0.24, dur: 0.6, range: 3.3, arc: 100, lunge: 2, dmg: 170, grit: true, sound: 'slam', opts: { heavy: true } }); } } },
    { name: 'Reaping Dash', cd: 16, icon: '🌀', desc: 'Dash 7 m through enemies as a spinning blade you can steer a little. Anyone the blade touches, from the first moment to the last, takes the full 220 damage once and is slowed by 30% for 3 s.', ai: { min: 2, max: 7 },
      use: (f) => {
        const seen = new Set(), stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('gsword:Reaping Dash') : null;
        const dR = stC && SkillTune.has(stC, 'r') ? SkillTune.m(stC, 'gsword:Reaping Dash', 'r') : DASH_SPIN.r;
        const dDist = stC && SkillTune.has(stC, 'dist') ? SkillTune.m(stC, 'gsword:Reaping Dash', 'dist') : 7;
        const dTo = stC && SkillTune.has(stC, 'dashTo') ? stC.dashTo : 0.42;
        const dDmg = stC && SkillTune.has(stC, 'dmg') ? stC.dmg : 220;
        const bd = stC ? SkillTune.band(stC, 'gsword:Reaping Dash', -2, 2) : { lo: -2, hi: 2 };
        f.startAct({ kind: 'ability', grit: true, dur: DASH_SPIN.to, anim: 'dashspin', moveMul: 0, lockFace: true, range: dDist + 1, dash: { dist: dDist, from: 0, to: dTo }, steer: 0.55, tail: { from: dTo, mul: 0.8 }, // (bends slightly with the movement keys; once the rush is over you walk on while the blade still turns)
          update() { if (f.act.t > (stC && stC.dur || DASH_SPIN.to)) return; const o = stC ? SkillTune.shiftLocal(f.pos.clone(), f, stC, 'gsword:Reaping Dash') : f.pos; for (const e of G.targets(f)) if (e.alive && !seen.has(e) && d2(e.pos, o) < dR + e.radius && e.pos.y >= o.y + Math.min(-2, bd.lo) && e.pos.y <= o.y + Math.max(2, bd.hi) && Phys.los(f.pos, e.pos)) { seen.add(e); G.damage(f, e, dDmg, { kind: 'melee', slow: { mul: 0.7, t: 3 } }); if (!f.act) return; } },
          events: [{ at: 0.02, fn: () => Sfx3(f, 'heavySwing', 1.1) }, { at: DASH_SPIN.stop, fn: () => { if (typeof PowerSnd === 'undefined' || !PowerSnd.K) Sfx3(f, 'slam', 0.55); G.shakeAt(f, 0.3); } }] }); // (what it looks like: E.dashStorm in blade.js, every screen draws its own)
        Sfx3(f, 'charge'); return true;
      } },
    { name: 'Impale', cd: 14, icon: '📍', desc: 'Lunge 2.8 m with the point first and stagger whoever it finds, then a wide swipe across everything in front of you (160 degrees). Both follow the camera. Each hit returns 15 stamina.', ai: { min: 0, max: 4.6 },
      use: (f) => abSwing(f, { anim: 'lungeswipe', hits: [0.18, 0.47], dur: 0.76, range: 3.4, arc: [40, 104], lunge: 2.8, dmg: [60, 130], grit: true, follow: {}, sound: ['stab', 'heavySwing'], opts: (i) => (i ? { heavy: true } : { stagger: true, sure: lungeHold(f), slow: { mul: 0.35, t: lungeHold(f) - 0.3 } }),
        onHit: () => stamina(f, 15) }) },
    { name: 'Earthroar', cd: 16, icon: '🦁', desc: 'Plant the sword in the ground: the floor breaks open 4 m around you, and one second later the crater bursts and staggers everyone still in it. You stand firm and take 60% less damage until it does. Pushes enemies away, or pulls them in while you are in Fury.', ai: { min: 0, max: 3.8 },
      use: (f) => { const stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('gsword:Earthroar') : null, rr = stC && SkillTune.has(stC, 'r') ? SkillTune.m(stC, 'gsword:Earthroar', 'r') : 4, pf = stC && SkillTune.has(stC, 'push') ? stC.push : 2.4, dm = stC && SkillTune.has(stC, 'dmg') ? stC.dmg : 130; return plantSword(f, { r: rr, dmg: dm, opts: { stagger: true }, after: () => { for (const e of G.enemiesOf(f)) if (d2(e.pos, f.pos) < rr + 0.4 && Phys.los(f.pos, e.pos)) pushFrom(f.pos, e, f.has('fury') ? -pf : pf); } }); } }
  ],
  hatchet: [
    { name: 'Blight Throw', cd: 14, icon: '☣️', desc: 'A small leap forward and a fouled axe out of the air: healing on the target is cut by 40% and its damage by 10% for 7 s.', ai: { min: 3, max: 18 },
      use: (f) => {
        f.startAct({ kind: 'ability', dur: 0.66, anim: 'throw', moveMul: 0, lockFace: true, range: 20, dash: { dist: 1.8, from: 0.02, to: 0.34 }, events: [{ at: 0.15, fn: () => {
          G.projectile(f, { speed: 36, dmg: pc('hatchet', 150), radius: 0.4, life: 2.4, cross: true, gravity: 2.8, color: 0x8fdc5a, model: 'axeRot', opts: { wither: 5, weaken: 5, kind: 'ranged' } }); Sfx3(f, 'javelin');
        } }] });
        f.vy = 4.4; f.yOff = Math.max(f.yOff, 0.01); return true;
      } }
  ],
  spear: [
    { name: 'Spear Wheel', cd: 12, icon: '☸️', desc: 'Spin the spear around you, hitting everyone within 3 m and slowing them by 30% for 3 s.', ai: { min: 0, max: 2.5 },
      use: (f) => abNova(f, { r: 3.1, dmg: 150, at: 0.22, dur: 0.52, color: 0xffe0a0, sound: 'heavySwing', opts: { slow: { mul: 0.7, t: 3 } } }) }
  ],
  sns: [
    { name: 'Rising Edge', cd: 13, icon: '🗡️', desc: 'A hard upward slice that cannot be interrupted.', ai: { min: 0, max: 2.7 },
      use: (f) => abSwing(f, { anim: 'rise', wind: 0.17, dur: 0.46, range: 2.8, arc: 80, lunge: 1.4, dmg: 170, grit: true, sound: 'heavySwing', opts: { stagger: true } }) },
    { name: 'Leaping Cut', cd: 14, icon: '🦅', desc: 'Leap 5.5 m and cut down. Deals +50% to enemies below 30% health.', ai: { min: 2.5, max: 6.5 },
      use: (f) => { f.startAct(leapAct(f, { dist: 5.5, r: 2.3, dmg: 140, color: 0xd8e4ff, opts: { execute: { below: 0.3, mul: 1.5 } } })); return true; } }
  ],
  musket: [
    { name: 'Overcharge', cd: 12, icon: '💣', desc: 'Pack in extra powder: your next shot deals +60%. An empty gun still has to be loaded first. The cooldown starts when you fire it; until then you can switch to your other round.', loads: 'overload', ai: { min: 5, max: 40, cond: (f) => !f.has('overload') && !f.has('emberload') },
      use: (f) => { delete f.st.emberload; f.addStatus('overload', 9999); Sfx3(f, 'reload'); G.fx.ring(f.pos, 1, ROUND.overload); return true; } },
    { name: 'Ember Load', cd: 13, icon: '🔥', desc: 'Load a burning round: your next shot sets the target on fire (30 damage a second for 6 s). An empty gun still has to be loaded first. The cooldown starts when you fire it; until then you can switch to your other round.', loads: 'emberload', ai: { min: 5, max: 40, cond: (f) => !f.has('overload') && !f.has('emberload') },
      use: (f) => { delete f.st.overload; f.addStatus('emberload', 9999); Sfx3(f, 'reload'); G.fx.ring(f.pos, 1, ROUND.emberload); return true; } },
    { name: 'Clinger Bomb', cd: 13, icon: '🧨', desc: 'Lob a bomb that sticks to whatever it touches, enemies too, and blows up 1.4 s later (3 m).', ai: { min: 2, max: 12 },
      use: (f) => abShoot(f, { anim: 'tossBomb', at: 0.24, dur: 0.54, moveMul: 0.7, sound: 'swing', range: 14, p: { speed: 19, dmg: 20, radius: 0.35, life: 1.6, gravity: 13, lift: 0.18, color: 0xff9040, scale: 1, model: 'bomb', stick: 1.4, explode: { r: 3, dmg: 200, opts: { kind: 'ranged', unblockable: true } }, opts: { kind: 'ranged' } } }) },
    { name: 'Repelling Shot', cd: 15, icon: '🫸', desc: 'Plant your feet for a quarter of a second, then fire one huge charge: it staggers the target and throws it 5 m back. Hits do not make you flinch while you brace.', ai: { min: 0, max: 9 },
      use: (f) => { Sfx3(f, 'rl_cock'); f.startAct({ kind: 'ability', grit: true, dur: BRACE.dur, anim: 'brace', moveMul: 0.12, lockFace: true, range: 25, events: [{ at: BRACE.at, fn: () => { G.hitscan(f, 120, 25, { kind: 'ranged', knock: 8, stagger: true, spread: 0.004, big: true }); f.knock.addScaledVector(fwd(f.yaw), -2.2); } }] }); return true; } }
  ],
  gaxe: [
    { name: 'Undertow', cd: 14, icon: '🌊', desc: 'One instant, violent spin that drags everyone within 3.2 m in to your feet.', ai: { min: 1, max: 3.2 },
      use: (f) => { G.fx.maelstrom(f, 3.2); return abNova(f, { r: 3.2, dmg: 130, at: 0.08, dur: 0.34, anim: 'axSpin', color: 0xd8181c, sound: 'heavySwing', opts: { slow: { mul: 0.7, t: 2 } }, after: () => reelIn(f, 3.7, 1.5) }); } }
  ],
  hammer: [
    { name: 'Gavel Fall', cd: 14, icon: '⚖️', desc: 'The heaviest blow there is: a long wind-up, then 290 damage straight down in front of you. It follows the camera until it lands.', ai: { min: 0, max: 3 },
      use: (f) => abSwing(f, { anim: 'chop', wind: 0.52, dur: 0.98, range: 3.4, arc: 80, wide: [0.2, 0.2], lunge: 2.4, dmg: 290, grit: true, follow: {}, sound: 'heavySwing', opts: { heavy: true, stagger: true }, after: () => { const p = ahead(f, 2); G.fx.crack(p, 2.3, 0xffd36b, 1.8); G.fx.rocks(p, 0.5); Sfx3(f, 'slam'); G.shakeAt(f, 0.45); } }) },
    { name: 'Fault Line', cd: 16, icon: '⛰️', desc: 'Hit the ground and it goes off three times in wide circles, 2, 7 and 11 m out, each one bigger (3.8, 4.4 and 5.2 m to every side). They run under walls. Enemies hit are staggered and deal 10% less damage for 5 s.', ai: { min: 1, max: 13 },
      use: (f) => {
        f.startAct({ kind: 'ability', grit: true, dur: 0.82, anim: 'chop', moveMul: 0.1, lockFace: true, range: 13, guide: { to: 0.36 }, snds: [swingSnd(0.4, 'heavySwing')], events: [{ at: 0.4, fn: () => {
          const stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('hammer:Fault Line') : null, gap = stC && SkillTune.has(stC, 'gap') ? stC.gap : 0.34;
          const blasts = stC ? [1, 2, 3].map((k, i) => [SkillTune.has(stC, 'f' + k) ? SkillTune.m(stC, 'hammer:Fault Line', 'f' + k) : RUIN[i][0], SkillTune.has(stC, 'r' + k) ? SkillTune.m(stC, 'hammer:Fault Line', 'r' + k) : RUIN[i][1], stC.dmg ?? RUIN[i][2]]) : RUIN;
          const from = f.pos.clone(), d = fwd(f.yaw), seen = new Set(), sk = G.curSkill;
          for (const [i, [far, r, dmg]] of blasts.entries()) G.later(i * gap, () => {
            const p = from.clone().addScaledVector(d, far); p.y = groundH(p.x, p.z); if (Math.hypot(p.x, p.z) > ARENA_R || Phys.inside(p.x, p.z, p.y + 0.5, 0)) return; // (under a wall: it comes up again behind it)
            const was = G.curSkill; G.curSkill = sk; G.fx.quake(p, r); G.fx.rocks(p, 0.95 + i * 0.3); for (let k = 0; k < 4; k++) { const a = i + k / 4 * TAU, q = new V3(p.x + Math.cos(a) * r * 0.6, p.y, p.z + Math.sin(a) * r * 0.6); q.y = groundH(q.x, q.z); G.fx.rocks(q, 0.45 + i * 0.1); } Sfx3At(p, 'sk_hmBoom' + i); G.shakeAt(f, 0.4);
            for (const e of G.targets(f)) if (!seen.has(e) && d2(e.pos, p) < r + e.radius && Math.abs(e.pos.y - p.y) < 2.2) { seen.add(e); G.damage(f, e, dmg, { kind: 'melee', stagger: true, weaken: 5 }); }
            G.curSkill = was;
          });
        } }] });
        return true;
      } }
  ],
  void: [
    { name: 'Rift Ground', cd: 18, mana: 25, icon: '🕳️', desc: 'Open an 11.5 m rift at your feet for 6 s: enemies inside take damage, you and your team deal +20%.', ai: { min: 0, max: 5 },
      use: (f) => {
        const p = f.pos.clone(); Sfx3(f, 'voidcast');
        f.startAct({ kind: 'ability', dur: 0.4, anim: 'cast2', moveMul: 0.5, range: 5, events: [{ at: 0.12, fn: () => { G.fx.rift(p, RIFT_R, 6); for (let t = 0.5; t <= 6.001; t += 0.5) G.later(t, () => {
          G.aoe(f, p, RIFT_R, 18, { unblockable: true, kind: 'magic', quiet: true, noStagger: true }); for (const a of G.alliesOf(f)) if (d2(a.pos, p) < RIFT_R && Phys.los(p, a.pos)) might(a, 1.2, 0.8);
        }); } }] });
        return true;
      } },
    { name: 'Rift Scream', cd: 18, mana: 25, icon: '😱', desc: 'A scream so loud you can see it: everyone up to 5.5 m in front of you is staggered and rooted for 1.5 s, the moment you press it. You stand still for 0.2 s while you scream.', ai: { min: 0, max: 4.4 },
      use: (f) => { f.startAct({ kind: 'ability', grit: true, dur: 0.34, hold: 0.2, anim: 'stabX', moveMul: 0.3, lockFace: true, range: 4.6, events: [{ at: 0, fn: () => { G.fx.howl(f.pos.clone(), f.yaw, 4.6 * MELEE_REACH, 80); Sfx3(f, 'voidcast'); G.shakeAt(f, 0.2); howlHit(f, 4.6, 80, 102, { kind: 'magic', root: 1.5, stagger: true }); } }] }); return true; } },
    { name: 'Open Wound', cd: 16, mana: 18, icon: '💔', desc: 'A bolt that tears the target open for 8 s: anyone on your team who hits it heals for 20% of the damage. A block does not stop it.', ai: { min: 2, max: 22 },
      use: (f) => abShoot(f, { anim: 'stabX', at: 0.16, sound: 'voidcast', p: { speed: 85, dmg: 110, radius: 0.62, life: 0.3, color: 0xe060c0, model: 'boltWound', opts: { rupture: 8, kind: 'magic', unblockable: true } } }) }
  ],
  fire: [
    { name: 'Falling Embers', cd: 18, mana: 30, icon: '🌋', desc: 'Meteors fall out of the sky onto a 4.5 m circle for 6 s: about 50% damage a second.', ai: { min: 3, max: 18 },
      use: (f) => {
        const p = f.getAimGround(18);
        f.startAct({ kind: 'ability', dur: 0.6, anim: 'cast2', moveMul: 0.25, lockFace: true, range: 18, events: [{ at: 0.26, fn: () => {
          Sfx3At(p, 'meteorCast'); G.fx.telegraph(p, 4.5, 0.5, 0xff6a00);
          // a big one lands with every beat of the damage, a small one in between; each is in the air for METEOR s before (user, 2026-12-25)
          for (let i = 1; i <= 24; i++) { const big = i % 2 === 0, at = i * 0.25, T = Math.min(METEOR, at); G.later(at - T, () => {
            const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 3.9, q = new V3(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r); q.y = groundH(q.x, q.z) + 0.15; if (!Phys.los(p, q)) return;
            G.fx.meteor(q, T, big ? 1 : 0.55); G.later(T, () => Sfx3At(q, 'boom', big ? 0.35 : 0.12)); }); }
          zone(f, p, 4.5, 6, 0xff5a1a, 0.5, () => {
            G.aoe(f, p, 4.5, 22, { unblockable: true, kind: 'magic', burn: { dps: 15, t: 2 }, quiet: true, noStagger: true });
          }, 0.25);
        } }] });
        return true;
      } }
  ],
  ice: [
    { name: 'Frost Totem', cd: 20, mana: 20, icon: '🗼', desc: 'Raise a totem for 12 s that shoots ice at the nearest enemy within 16 m and slows it. Enemies can break it with 3 to 4 hits.', ai: { min: 3, max: 15 },
      use: (f) => { f.startAct({ kind: 'ability', dur: 0.45, anim: 'cast2', moveMul: 0.4, lockFace: true, range: 14, events: [{ at: 0.18, fn: () => totemPlace(f) }] }); return true; } }
  ]
};
const SK = {}; // 'gsword:Impale' -> the ability
for (const w in NEW) NEW[w].forEach(a => { a.id = w + '_' + WEAPONS[w].pool.length; WEAPONS[w].pool.push(a); });
for (const w of WEAPON_ORDER) for (const a of WEAPONS[w].pool) { a.wid = w; SK[w + ':' + a.name] = a; }

// Skills you put on the ground: hold the key to see where (HoldCast in game.js), let go to cast. [reach, radius, color]
{
  const PLACED = { 'fire:Flame Geyser': [18, GEYSER_R, 0xff8a30], 'fire:Falling Embers': [18, 4.5, 0xff8a30], 'fire:Inferno Ring': [16, 3.5, 0xff8a30], 'ice:Blizzard Field': [16, STORM.r, 0x9fe4ff],
    'bow:Arrow Storm': [22, 4, 0xf0dca0], 'life:Hallowed Ring': [16, 4, 0x58e6b0], 'void:Collapsing Star': [15, 4, 0xb070ff] };
  for (const k in PLACED) if (SK[k]) { SK[k].place = PLACED[k]; SK[k].desc += ' Hold the key to see where, let go to cast.'; }
}

// follow-ups on older skills (pressed again after the first part)
SK['hatchet:Whirling Fury'].follow = { node: 'ha_last', name: 'Last Word', icon: '🪓', win: 1.2, max: 3, use: (f) => abSwing(f, { anim: 'chop', wind: 0.15, dur: 0.42, range: 2.7, arc: 80, lunge: 1.8, dmg: 135, grit: true, sound: 'heavySwing', opts: { heavy: true } }) };
SK['fire:Ember Dash'].follow = { node: 'fi_heat', name: 'Flashburn', icon: '💥', win: 2.6, max: 3, use: (f) => abNova(f, { r: 3, dmg: 130, at: 0.1, dur: 0.32, color: 0xff6a1a, boom: true, sound: 'boom', anim: 'cast2', opts: { burn: { dps: 25, t: 3 }, kind: 'magic' } }) };
SK['void:Withering Orb'].follow = { name: 'Detonate', icon: '💜', win: 4.2, max: 99, use: (f) => orbBoom(f),
  hold: (f) => { const p = G.projectiles.find(p => p.owner === f && p.o.back); return !!p && (p.ret ? G.alliesOf(f).some(a => a !== f && a.hp < a.maxHp * 0.7 && d2(a.pos, p.pos) < 2.5) : p.age > 0.5 && G.enemiesOf(f).some(e => d2(e.pos, p.pos) < 2.6)); } }; // (when a bot presses it)

// ================= the trees =================
const S = (id, t, c, key, x) => Object.assign({ id: SK[key].id, key: id, t, r: 0, c, sk: SK[key], n: SK[key].name, ic: SK[key].icon, d: SK[key].desc }, x || {});
const U = (id, t, c, of, n, ic, d, x) => Object.assign({ id, t, r: 1, c, of: SK[of].id, n, ic, d }, x);
const P = (id, t, c, n, ic, d, x) => Object.assign({ id, t, r: 2, c, n, ic, d }, x);
const C = (id, t, n, ic, d, x) => Object.assign({ id, t, r: 3, c: 1, cap: true, n, ic, d }, x);

const TREES = {
  // ------------------------------------------------ Greatsword
  gsword: { names: ['Fury', 'Bastion'], nodes: [
    S('', 0, 0, 'gsword:Driving Cuts'), S('', 0, 1, 'gsword:Upward Rend'), S('', 0, 2, 'gsword:Reaping Dash'),
    U('gs_noq', 0, 0, 'gsword:Driving Cuts', 'No Quarter', '☠️', 'Driving Cuts deals +30% to enemies below half health (below 75% while in Fury).', { mul: (f, e) => (e.hp < e.maxHp * (f.has('fury') ? 0.75 : 0.5) ? 1.3 : 1) }),
    U('gs_sky', 0, 1, 'gsword:Upward Rend', 'Skyfall', '🌠', 'Left click right after Upward Rend to leap after the enemy and cut them down (170 damage).', {}),
    U('gs_ada', 0, 2, 'gsword:Reaping Dash', 'Adaptive Edge', '🔀', 'Reaping Dash roots for 0.6 s while in Fury. In Guard it heals you for 20% of its damage instead.', { hit: (f, e, o, c) => { if (f.has('guard')) G.heal(f, f, c.dmg * 0.2); else if (f.has('fury') && !e.has('defiant') && every(f, 'ada' + e.id, 3)) e.addStatus('root', 0.6); } }),
    P('gs_step', 0, 0, 'Fresh Footing', '👣', 'After a roll your next three hits within 10 s deal +10% and return 10 stamina each.', { dodge: (f) => { f.st.footing = { t: 10, max: 10, n: 3 }; }, mul: (f) => (f.has('footing') ? 1.1 : 1), hit: (f) => { const s = f.st.footing; if (!s || !f.has('footing')) return; stamina(f, 10); if (--s.n <= 0) delete f.st.footing; } }),
    P('gs_shift', 0, 1, 'Heavy Momentum', '⚔️', 'Heavy hits cut 10% off your greatsword cooldowns and light hits 2%.', { hit: (f, e, o, c) => { if (!c.sk && !c.blocked && oncePer(f, 'cut')) cut(f, o.heavy ? 0.1 : 0.02, true); } }),
    P('gs_swift', 0, 2, 'Swift Hunt', '💨', 'Using a skill makes you 20% faster for 5 s (once every 10 s).', { use: (f) => { if (every(f, 'swift', 10)) haste(f, 1.2, 5); } }),
    C('gs_fury', 0, 'Path of Fury', '🔥', 'Skills of this branch put you in Fury for 10 s: +15% damage dealt and taken, and heavy attacks charge twice as fast.', { use: (f, ab) => { if (treeOf('gsword', ab) === 0) then(f, () => { delete f.st.guard; f.addStatus('fury', 10); }); } }),
    S('', 1, 0, 'gsword:Steadfast Guard'), S('', 1, 1, 'gsword:Impale'), S('', 1, 2, 'gsword:Earthroar'),
    U('gs_jag', 1, 0, 'gsword:Steadfast Guard', 'Jagged Return', '🩸', 'The counter also bleeds for 30 a second (4 s), and every hit you took while bracing makes it 20% stronger.', { mul: (f) => 1 + 0.2 * Math.min(3, (f.st.brace && f.st.brace.n) || 0), hit: (f, e) => e.addStatus('bleed', 4, { dps: 30, src: f, acc: 0 }) }),
    U('gs_rec', 1, 1, 'gsword:Impale', 'Drink Deep', '❤️', 'Impale heals you for 45 per hit and cuts 2 s off your other greatsword skills.', { hit: (f, e, o, c) => { G.heal(f, f, 45); if (oncePer(f, 'rec')) cut(f, 2, false, c.sk); } }),
    U('gs_pur', 1, 2, 'gsword:Earthroar', 'Cleansing Roar', '✨', 'Earthroar clears slows, roots, burns, bleeds and poison from you and weakens enemies (−10% damage) for 5 s.', { use: (f) => cleanse(f), hit: (f, e) => e.addStatus('weaken', 5) }),
    P('gs_wrist', 1, 0, 'Iron Wrists', '✊', 'Blocking costs 35% less stamina.', { block: () => 0.65 }),
    P('gs_answer', 1, 1, 'Answer', '↩️', 'For 3 s after blocking, your hits heal you for 15% of the damage.', { block: (f) => { f.addStatus('answer', 3); return 1; }, hit: (f, e, o, c) => { if (f.has('answer')) G.heal(f, f, c.dmg * 0.15); } }),
    P('gs_last', 1, 2, 'Last Stand', '🧱', 'Below 35% health you take 15% less damage.', { taken: (f) => (f.hp < f.maxHp * 0.35 ? 0.85 : 1) }),
    C('gs_guard', 1, 'Path of the Bastion', '🏰', 'Skills of this branch put you in Guard for 10 s: 15% less damage taken, hits heal you for 5%, and charging a heavy attack blocks from the front.', { use: (f, ab) => { if (treeOf('gsword', ab) === 1) then(f, () => { delete f.st.fury; f.addStatus('guard', 10); }); }, hit: (f, e, o, c) => { if (f.has('guard')) G.heal(f, f, c.dmg * 0.05); } })
  ] },
  // ------------------------------------------------ Hatchet
  hatchet: { names: ['Savage', 'Thrown'], nodes: [
    S('', 0, 0, 'hatchet:Bloodrage'), S('', 0, 1, 'hatchet:Savage Leap'), S('', 0, 2, 'hatchet:Whirling Fury'),
    U('ha_feed', 0, 0, 'hatchet:Bloodrage', 'Feeding Frenzy', '🍖', 'Bloodrage clears slows and roots, and every hit makes it last 0.5 s longer (12 s at most).', { use: (f) => cleanse(f, ['slow', 'root']) , any: true, hit: (f) => { const s = f.st.berserk; if (s && s.t > 0) { s.t = Math.min(12, s.t + 0.5); s.max = Math.max(s.max || 0, s.t); } } }),
    U('ha_ham', 0, 1, 'hatchet:Savage Leap', 'Hamstring', '🦵', 'Savage Leap roots for 1.3 s when it hits from behind, and deals +20% below 30% health.', { mul: (f, e) => (e.hp < e.maxHp * 0.3 ? 1.2 : 1), hit: (f, e, o, c) => { if (c.ang > Math.PI * 0.6 && !e.has('defiant') && every(f, 'ham' + e.id, 5)) e.addStatus('root', 1.3); } }),
    U('ha_last', 0, 2, 'hatchet:Whirling Fury', 'Last Word', '🪓', 'Press Whirling Fury again to end it with a heavy chop (135 damage). Its hits make you 15% faster for 4 s.', { hit: (f) => haste(f, 1.15, 4) }),
    P('ha_odds', 0, 0, 'Pack Hunter', '👥', '+10% damage for every enemy within 5 m (three at most).', { mul: (f) => 1 + 0.1 * Math.min(3, G.enemiesOf(f).filter(e => d2(e.pos, f.pos) < 5).length) }),
    P('ha_fin', 0, 1, 'Smell Blood', '👃', '+20% damage to enemies below 30% health.', { mul: (f, e) => (e.hp < e.maxHp * 0.3 ? 1.2 : 1) }),
    P('ha_desp', 0, 2, 'Desperation', '⏩', 'Below 35% health, every hit cuts 0.7 s off your hatchet cooldowns.', { hit: (f) => { if (f.hp < f.maxHp * 0.35) cut(f, 0.7); } }),
    C('ha_defy', 0, 'Not Today', '💀', 'Once per round, a blow that would kill you leaves you with 25% health and untouchable for 0.6 s.', { lethal: (f) => { if (f.defied === G.roundId) return false; f.defied = G.roundId; f.hp = f.maxHp * 0.25; f.addStatus('tomb', 0.6); G.float(f, 'NOT TODAY', 'crit'); G.fx.ring(f.pos, 2, 0xff4030); Sfx3(f, 'ironwill'); return true; } }),
    S('', 1, 0, 'hatchet:Hurl Axe'), S('', 1, 1, 'hatchet:Parting Throw'), S('', 1, 2, 'hatchet:Blight Throw'),
    U('ha_weak', 1, 0, 'hatchet:Hurl Axe', 'Weak Spot', '🎯', 'Against an enemy who already has a debuff: +25% damage and 2.5 s off its cooldown.', { mul: (f, e) => (debuffs(e) ? 1.25 : 1), hit: (f, e, o, c) => { if (c.debuffs) cutOne(f, c.sk, 2.5); } }),
    U('ha_stay', 1, 1, 'hatchet:Parting Throw', 'Keep Off', '✋', 'Parting Throw also roots for 0.9 s.', { hit: (f, e) => { if (!e.has('defiant')) e.addStatus('root', 0.9); } }),
    U('ha_mias', 1, 2, 'hatchet:Blight Throw', 'Miasma', '🌫️', 'Where Blight Throw hits, a 3 m cloud hangs for 4 s that cuts healing and damage of enemies inside.', { hit: (f, e) => { const p = e.pos.clone(); zone(f, p, 3, 4, 0x6faa3a, 0.5, () => { for (const x of G.enemiesOf(f)) if (d2(x.pos, p) < 3 && Phys.los(p, x.pos)) { x.addStatus('wither', 1.5); x.addStatus('weaken', 1.5); } }, 0.3); } }),
    P('ha_grip', 1, 0, 'Throwing Grip', '🪃', 'Hold right mouse to aim and left click to throw axes (hold left for a harder throw). Replaces blocking.', { start: (f) => { f.st.axegrip = { t: 9999, max: 9999 }; } }),
    P('ha_arm', 1, 1, 'Long Arm', '📏', 'Thrown axes deal up to +25% the farther they fly (full at 16 m).', { mul: (f, e, o, c) => (o.kind === 'ranged' ? 1 + 0.25 * clamp(c.dist / 16, 0, 1) : 1) }),
    P('ha_third', 1, 2, 'Third Time', '3️⃣', 'Every third axe that hits is a critical: +40%.', { mul: (f, e, o) => { if (o.kind !== 'ranged') return 1; f.axeN = (f.axeN || 0) + 1; if (f.axeN % 3) return 1; o.critNow = true; return 1.4; } }),
    C('ha_ling', 1, 'Lingering Harm', '🕸️', 'Thrown axes make every debuff on the target last 30% longer, and deal +15% to enemies with a debuff.', { mul: (f, e, o) => (o.kind === 'ranged' && debuffs(e) ? 1.15 : 1), hit: (f, e, o) => { if (o.kind === 'ranged') extend(e, 0.3); } })
  ] },
  // ------------------------------------------------ Spear
  spear: { names: ['Reach', 'Impaler'], nodes: [
    S('', 0, 0, 'spear:Hurl Spear'), S('', 0, 1, 'spear:Low Spin'), S('', 0, 2, 'spear:Spear Wheel'),
    U('sp_far', 0, 0, 'spear:Hurl Spear', 'Long Flight', '📏', 'Hurl Spear deals +2.5% for every meter it flies (up to +45%).', { mul: (f, e, o, c) => 1 + Math.min(0.45, c.dist * 0.025) }),
    U('sp_fin', 0, 1, 'spear:Low Spin', 'Finish Them', '🗡️', 'The stab into the ground deals +40% to enemies who are down.', { mul: (f, e) => (f.act && f.act.anim === 'gstab' && (e.has('down') || e.has('stun')) ? 1.4 : 1) }),
    U('sp_mom', 0, 2, 'spear:Spear Wheel', 'Rolling Weight', '🌬️', 'Spear Wheel pushes enemies back 3 m and returns 20 stamina per enemy hit.', { hit: (f, e) => { pushFrom(f.pos, e, 3); stamina(f, 20); } }),
    P('sp_arm', 0, 0, "At Arm's Length", '↔️', '+15% damage to enemies at least 2.6 m away.', { mul: (f, e, o, c) => (c.dist >= 2.6 ? 1.15 : 1) }),
    P('sp_ref', 0, 1, 'Long Thrusts', '⏳', 'Heavy hits cut 15% off your spear cooldowns.', { hit: (f, e, o, c) => { if (o.heavy && !c.sk && oncePer(f, 'ref')) cut(f, 0.15, true); } }),
    P('sp_prey', 0, 2, 'Downed Prey', '🐾', '+25% damage to stunned and knocked-down enemies.', { mul: (f, e) => (e.has('stun') || e.has('down') ? 1.25 : 1) }),
    C('sp_res', 0, 'Reserves', '🔋', '+25% damage while your stamina is above 95, and heavy hits return 20 stamina.', { mul: (f) => (f.stamina > 95 ? 1.25 : 1), hit: (f, e, o) => { if (o.heavy) stamina(f, 20); } }),
    S('', 1, 0, 'spear:Spear Rush'), S('', 1, 1, 'spear:Rending Flurry'), S('', 1, 2, 'spear:Pole Vault'),
    U('sp_deep', 1, 0, 'spear:Spear Rush', 'Barbed Tip', '🩸', 'Spear Rush makes the enemy bleed for 30 a second (6 s).', { hit: (f, e) => e.addStatus('bleed', 6, { dps: 30, src: f, acc: 0 }) }),
    U('sp_rup', 1, 1, 'spear:Rending Flurry', 'Torn Open', '💔', 'Every stab breaks armor (6 s), and you can roll out of the flurry after the second stab.', { use: (f) => { if (f.act) f.act.cancelAt = 0.34; }, hit: (f, e) => e.addStatus('rend', 6) }),
    U('sp_keep', 1, 2, 'spear:Pole Vault', 'Keep Moving', '🏃', 'Landing Pole Vault cuts 30% off your other spear cooldowns.', { hit: (f, e, o, c) => { if (oncePer(f, 'keep')) cut(f, 0.3, true, c.sk); } }),
    P('sp_jab', 1, 0, 'Quick Jabs', '👊', 'Every second light hit cuts 10% off your spear cooldowns.', { hit: (f, e, o, c) => { if (!c.sk && !o.heavy && oncePer(f, 'jab') && (f.jabN = (f.jabN || 0) + 1) % 2 === 0) cut(f, 0.1, true); } }),
    P('sp_scent', 1, 1, 'Blood in the Water', '🩹', '+15% damage to bleeding enemies.', { mul: (f, e) => (e.has('bleed') ? 1.15 : 1) }),
    P('sp_amb', 1, 2, 'Aggressive Footwork', '👟', 'The first skill you land within 2 s of a roll cuts 20% off your spear cooldowns.', { dodge: (f) => { f.rolledAt = G.time; }, hit: (f, e, o, c) => { if (c.sk && G.time - (f.rolledAt || -9) < 2.4) { f.rolledAt = -9; cut(f, 0.2, true, c.sk); } } }),
    C('sp_expl', 1, 'Every Opening', '🎯', '+10% damage for every debuff on the target (three at most).', { mul: (f, e) => 1 + 0.1 * Math.min(3, debuffs(e)) })
  ] },
  // ------------------------------------------------ Sword and shield
  sns: { names: ['Blade', 'Shield'], nodes: [
    S('', 0, 0, 'sns:Steel Cyclone'), S('', 0, 1, 'sns:Rising Edge'), S('', 0, 2, 'sns:Leaping Cut'),
    U('sn_tac', 0, 0, 'sns:Steel Cyclone', 'Clean Sweep', '♻️', 'Steel Cyclone cuts 2 s off its own cooldown for every enemy hit and breaks armor for 4 s.', { hit: (f, e, o, c) => { cutOne(f, c.sk, 2); e.addStatus('rend', 4); } }),
    U('sn_tct', 0, 1, 'sns:Rising Edge', 'Back in Stance', '🧠', 'Rising Edge cuts 20% off your other sword skills and deals +20% to slowed, rooted or stunned enemies.', { mul: (f, e) => (held(e) ? 1.2 : 1), hit: (f, e, o, c) => { if (oncePer(f, 'tct')) cut(f, 0.2, true, c.sk); } }),
    U('sn_cow', 0, 2, 'sns:Leaping Cut', 'No Escape', '🐌', 'Leaping Cut slows by 35% for 3 s.', { hit: (f, e) => e.addStatus('slow', 3, { mul: 0.65 }) }),
    P('sn_opp', 0, 0, 'Easy Prey', '🦊', '+15% damage to slowed, rooted or stunned enemies.', { mul: (f, e) => (held(e) ? 1.15 : 1) }),
    P('sn_conf', 0, 1, 'Unscathed', '😤', '+15% damage while you are above 90% health.', { mul: (f) => (f.hp > f.maxHp * 0.9 ? 1.15 : 1) }),
    P('sn_emp', 0, 2, 'Second Wave', '⚡', 'A heavy hit gives your next hit within 5 s +30%.', { hit: (f, e, o, c) => { if (o.heavy && !c.sk) f.addStatus('empower', 5, { mul: 1.3 }); } }),
    C('sn_lead', 0, 'Raised Banner', '🚩', 'You and allies within 15 m deal +10% damage while the sword is in your hand.', { aura: 1.1 }),
    S('', 1, 0, 'sns:Rimstrike'), S('', 1, 1, 'sns:Bulwark Charge'), S('', 1, 2, 'sns:Iron Will'),
    U('sn_conc', 1, 0, 'sns:Rimstrike', 'Rung Bell', '💫', 'After Rimstrike lands you deal +15% for 4 s and get 20 stamina back.', { hit: (f) => { might(f, 1.15, 4); stamina(f, 20); } }),
    U('sn_int', 1, 1, 'sns:Bulwark Charge', 'Loom', '😨', 'When the charge hits, everyone within 5 m is slowed by 30% and deals 10% less damage for 4 s.', { hit: (f) => { for (const e of G.enemiesOf(f)) if (d2(e.pos, f.pos) < 5 && Phys.los(f.pos, e.pos)) { e.addStatus('slow', 4, { mul: 0.7 }); e.addStatus('weaken', 4); } } }),
    U('sn_rest', 1, 2, 'sns:Iron Will', 'Second Breath', '💚', 'When Iron Will ends you heal for 15% of your health.', { use: (f) => G.later(4, () => { if (f.alive) G.heal(f, f, f.maxHp * 0.15); }) }),
    P('sn_grip', 1, 0, 'Braced Arm', '🤝', 'Blocking costs 30% less stamina.', { block: () => 0.7 }),
    P('sn_cnt', 1, 1, 'My Turn', '↩️', 'Every blocked hit gives +4% damage for 5 s (five stacks).', { block: (f) => { stack(f, 'resolve', 5, 5); return 1; } }),
    P('sn_rec', 1, 2, 'Quick Healer', '💞', 'You receive 15% more healing, and a block that holds takes 10% off the damage you take for 5 s.', { heal: 1.15, block: (f) => { f.addStatus('fortify', 5, { mul: 0.9 }); return 1; } }),
    C('sn_wall', 1, 'Shield Wall', '🧱', 'While you block, allies within 4 m take 30% less damage and you can hold the block while moving faster.', { wall: 0.7 })
  ] },
  // ------------------------------------------------ Musket
  musket: { names: ['Deadshot', 'Trapper'], nodes: [
    S('', 0, 0, 'musket:Overcharge'), S('', 0, 1, 'musket:Ember Load'), S('', 0, 2, 'musket:Deadeye'),
    U('mu_open', 0, 0, 'musket:Overcharge', 'Opening Shot', '🥇', 'An overcharged shot deals another +15% to enemies above 85% health.', { any: true, mul: (f, e, o) => (o.over && e.hp > e.maxHp * 0.85 ? 1.15 : 1) }),
    U('mu_kin', 0, 1, 'musket:Ember Load', 'Kindling', '🪵', 'Your shots deal +8% to burning enemies.', { any: true, mul: (f, e, o) => (o.kind === 'ranged' && e.has('burn') ? 1.08 : 1) }),
    U('mu_mark', 0, 2, 'musket:Deadeye', 'Dead Calm', '🎖️', 'Three hits in a row from Deadeye cut 25% off your other musket cooldowns.', { any: true, hit: (f, e, o) => { if (!f.has('stance') || o.kind !== 'ranged') return; f.eyeN = (f.eyeN || 0) + 1; if (f.eyeN % 3 === 0) cut(f, 0.25, true); } }),
    P('mu_call', 0, 0, 'Steady Breath', '🧘', 'Aiming for more than a second gives the shot +6%.', { mul: (f, e, o) => (o.shot && f.aimHeld > 1 ? 1.06 : 1) }),
    P('mu_eye', 0, 1, 'Eagle Eye', '🦅', 'Headshots deal another +8%.', { mul: (f, e, o) => (o.head ? 1.08 : 1) }),
    P('mu_far', 0, 2, 'Optimal Range', '🔭', '+5% damage to enemies at least 16 m away.', { mul: (f, e, o, c) => (c.dist >= 16 ? 1.05 : 1) }),
    C('mu_ryt', 0, 'Rhythm', '🥁', 'Every hit within 5 s of the last gives +2% damage (five stacks).', { mul: (f) => 1 + 0.02 * ((f.has('rhythm') && f.st.rhythm.n) || 0), hit: (f) => stack(f, 'rhythm', 5, 5, { pct: 2 }) }),
    S('', 1, 0, 'musket:Snare Trap'), S('', 1, 1, 'musket:Clinger Bomb'), S('', 1, 2, 'musket:Repelling Shot'),
    U('mu_scent', 1, 0, 'musket:Snare Trap', 'Twin Traps', '🐺', 'You carry two Snare Traps, and two can lie open at once. Hitting a rooted enemy heals you for 50 (once a second).', { any: true, hit: (f, e) => { if (e.has('root') && every(f, 'scent', 1)) G.heal(f, f, 50); } }),
    U('mu_tar', 1, 1, 'musket:Clinger Bomb', 'Tar', '🐌', 'The bomb slows everyone it hits by 35% for 3 s and gives you 20 stamina.', { hit: (f, e) => { e.addStatus('slow', 3, { mul: 0.65 }); stamina(f, 10); } }),
    U('mu_wind', 1, 2, 'musket:Repelling Shot', 'Winded', '😮‍💨', 'Repelling Shot takes 30 stamina from the target and slows it by 30% for 3 s.', { hit: (f, e) => { stamina(e, -30); e.staminaDelay = 1.2; e.addStatus('slow', 3, { mul: 0.7 }); } }),
    P('mu_roll', 1, 0, 'Rolling Reload', '🤸', 'A roll reloads the musket (once every 5 s).', { dodge: (f) => { if (f.reload > 0 && every(f, 'reload', 5)) { f.reload = 0; Sfx3(f, 'reload', 0.8); } } }),
    P('mu_hus', 1, 1, 'Light Feet', '💨', 'After a roll you are 15% faster for 3 s.', { dodge: (f) => haste(f, 1.15, 3) }),
    P('mu_kick', 1, 2, 'Kick Them Down', '🥾', '+6% damage to slowed, rooted or stunned enemies.', { mul: (f, e) => (held(e) ? 1.06 : 1) }),
    C('mu_let', 1, 'Marked for Death', '☠️', '+8% damage to enemies with any debuff, and those hits return 5 stamina.', { mul: (f, e) => (debuffs(e) ? 1.08 : 1), hit: (f, e, o, c) => { if (c.debuffs) stamina(f, 5); } })
  ] },
  // ------------------------------------------------ Void gauntlet
  void: { names: ['Ruin', 'Decay'], nodes: [
    S('', 0, 0, 'void:Rift Blade'), S('', 0, 1, 'void:Rift Ground'), S('', 0, 2, 'void:Rift Scream'),
    U('vo_lee', 0, 0, 'void:Rift Blade', 'Hardened Rift', '🔰', 'Drawing the Rift Blade gives 30% less damage taken for 4 s, and its cuts break armor for 3 s.', { any: true, use: (f) => f.addStatus('fortify', 4), hit: (f, e, o, c) => { if (f.has('voidblade') && !c.sk && o.kind === 'melee') e.addStatus('rend', 3); } }),
    U('vo_wit', 0, 1, 'void:Rift Ground', 'Withering Ground', '🥀', 'Enemies in the rift deal 10% less damage and heal 40% less.', { hit: (f, e) => { e.addStatus('weaken', 1.5); e.addStatus('wither', 1.5); } }),
    U('vo_ech', 0, 2, 'void:Rift Scream', 'Bone-Chilling', '🥶', 'Rift Scream roots 0.8 s longer on enemies below half health and gives you 25 stamina.', { hit: (f, e) => { stamina(f, 25); const s = e.st.root; if (s && s.t > 0 && e.hp < e.maxHp * 0.5) { s.t += 0.8; s.max = s.t; } } }),
    P('vo_pact', 0, 0, 'Dark Pact', '🤝', '+5% damage while you are above half mana.', { mul: (f) => (f.mana > 50 ? 1.05 : 1) }),
    P('vo_prox', 0, 1, 'Close Whispers', '🧲', 'Using a skill within 5 m of an enemy gives +8% damage for 5 s.', { use: (f) => { if (G.enemiesOf(f).some(e => d2(e.pos, f.pos) < 5)) might(f, 1.08, 5); } }),
    P('vo_hung', 0, 2, 'Feed the Rift', '🩸', 'You heal for 6% of the damage you deal.', { hit: (f, e, o, c) => G.heal(f, f, c.dmg * 0.06) }),
    C('vo_call', 0, 'Rift Choir', '🌌', 'Every skill hit gathers essence. At four, it bursts: you and allies within 5 m heal for 130.', { hit: (f, e, o, c) => { if (!c.sk || !every(f, 'ess' + c.sk.id, 0.45)) return; if (stack(f, 'essence', 20, 4) >= 4) { delete f.st.essence; G.fx.ring(f.pos, 5, 0xb080ff); Sfx3(f, 'heal'); for (const a of G.alliesOf(f, 5)) { G.heal(f, a, 130); sparkle(a.pos, [0xb080ff, 0xe0c8ff], 8); } } } }),
    S('', 1, 0, 'void:Withering Orb'), S('', 1, 1, 'void:Siphon Tether'), S('', 1, 2, 'void:Open Wound'),
    U('vo_det', 1, 0, 'void:Withering Orb', 'Volatile Rot', '💜', 'Blowing up the orb and its healing pool are both 40% stronger and 30% wider.', {}),
    U('vo_shk', 1, 1, 'void:Siphon Tether', 'Shackles', '⛓️', 'The tethered enemy deals 10% less damage for 5 s, and your mana comes back by 20.', { hit: (f, e) => { e.addStatus('weaken', 5); f.mana = Math.min(100, f.mana + 20); } }),
    U('vo_over', 1, 2, 'void:Open Wound', 'Spilled Life', '💞', 'When the wound closes, allies within 5 m of the enemy heal for 120.', { hit: (f, e) => G.later(8, () => { G.fx.ring(e.pos, 5, 0xe060c0); for (const a of G.alliesOf(f)) if (d2(a.pos, e.pos) < 5 && Phys.los(e.pos, a.pos)) G.heal(f, a, 120); }) }),
    P('vo_thi', 1, 0, 'Dark Thirst', '💧', 'Hits on enemies with a debuff return 4 mana.', { hit: (f, e, o, c) => { if (c.debuffs) f.mana = Math.min(100, f.mana + 4); } }),
    P('vo_ext', 1, 1, 'Long Agony', '⏱️', 'Your bolts make every debuff on the target last 15% longer.', { hit: (f, e, o, c) => { if (!c.sk && o.kind === 'magic') extend(e, 0.15); } }),
    P('vo_mend', 1, 2, 'Healing Step', '🌀', 'A roll heals you for 80 (once every 12 s).', { dodge: (f) => { if (every(f, 'mend', 12)) { G.heal(f, f, 80); sparkle(f.pos, [0xb080ff], 8); } } }),
    C('vo_gli', 1, 'Fourth Door', '👁️', 'After four skill hits, your next charged bolt that lands cuts your void cooldowns in half.', { hit: (f, e, o, c) => { if (c.sk) { if (every(f, 'gli' + c.sk.id, 0.45)) stack(f, 'glimpse', 20, 4); } else if (o.heavy && f.has('glimpse') && f.st.glimpse.n >= 4) { delete f.st.glimpse; const cd = f.cdsBy.void; for (const k in cd) cd[k] *= 0.5; G.float(f, 'FOURTH DOOR', 'crit'); } } })
  ] },
  // ------------------------------------------------ Fire staff
  fire: { names: ['Cataclysm', 'Pyre'], nodes: [
    S('', 0, 0, 'fire:Flame Geyser'), S('', 0, 1, 'fire:Falling Embers'), S('', 0, 2, 'fire:Cinder Comet'),
    U('fi_mat', 0, 0, 'fire:Flame Geyser', 'First Spark', '🧨', 'Flame Geyser deals +25% to burning enemies and returns 10 mana per enemy hit.', { mul: (f, e) => (e.has('burn') ? 1.25 : 1), hit: (f) => { f.mana = Math.min(100, f.mana + 10); } }),
    U('fi_det', 0, 1, 'fire:Falling Embers', 'Burning Will', '🗿', 'You cannot be interrupted while casting it, and it cuts healing on enemies inside by 40%.', { use: (f) => { if (f.act) f.act.grit = true; }, hit: (f, e) => e.addStatus('wither', 1.5) }),
    U('fi_cat', 0, 2, 'fire:Cinder Comet', 'Well Aimed', '🫴', 'When Cinder Comet hits, you get 15 mana back and 10% off your fire cooldowns.', { hit: (f) => { if (every(f, 'cat', 1)) { f.mana = Math.min(100, f.mana + 15); cut(f, 0.1, true); } } }),
    P('fi_foc', 0, 0, 'Ember Well', '🔮', 'Charged fireballs that hit return 8 mana.', { hit: (f, e, o, c) => { if (o.heavy && !c.sk) f.mana = Math.min(100, f.mana + 8); } }),
    P('fi_rest', 0, 1, 'Rekindle', '⏳', 'Charged fireballs that hit cut 8% off your fire cooldowns.', { hit: (f, e, o, c) => { if (o.heavy && !c.sk && every(f, 'rest', 0.3)) cut(f, 0.08, true); } }),
    P('fi_clr', 0, 2, 'Cool Head', '🧠', '+5% damage while you are above half mana.', { mul: (f) => (f.mana > 50 ? 1.05 : 1) }),
    C('fi_rune', 0, 'Runes of Ember', '🔆', 'Using a fire skill leaves a 3.5 m rune under you for 5 s: you deal +10% while standing in it.', { use: (f) => { const p = f.pos.clone(); zone(f, p, 3.5, 5, 0xffa030, 0.25, () => { if (f.alive && d2(f.pos, p) < 3.5) might(f, 1.1, 0.4); }, 0.16); } }),
    S('', 1, 0, 'fire:Combustion Wave'), S('', 1, 1, 'fire:Ember Dash'), S('', 1, 2, 'fire:Flamethrower'),
    U('fi_scr', 1, 0, 'fire:Combustion Wave', 'Charred', '🥵', 'Enemies hit deal 10% less damage for 5 s, and you shake off slows and roots.', { use: (f) => cleanse(f, ['slow', 'root']), hit: (f, e) => e.addStatus('weaken', 5) }),
    U('fi_heat', 1, 1, 'fire:Ember Dash', 'Flashburn', '💥', 'Press Ember Dash again to explode where you stand (3 m, 130 damage).', {}),
    U('fi_thr', 1, 2, 'fire:Flamethrower', 'White Heat', '☀️', 'Flamethrower deals +20% to burning enemies.', { mul: (f, e) => (e.has('burn') ? 1.2 : 1) }),
    P('fi_pyr', 1, 0, 'Fuel the Fire', '🔥', '+5% damage to burning enemies.', { mul: (f, e) => (e.has('burn') ? 1.05 : 1) }),
    P('fi_spd', 1, 1, 'Fire Walker', '💨', 'Using a fire skill makes you 14% faster for 4 s.', { use: (f) => haste(f, 1.14, 4) }),
    P('fi_smo', 1, 2, 'Smolder', '♨️', 'Fireballs stack their burn: +4 damage a second for each one (four at most).', { hit: (f, e, o, c) => { if (c.sk || o.kind !== 'magic' || o.quiet) return; const b = e.st.burn; if (!b) return; e.smoN = c.burning ? Math.min(4, (e.smoN || 0) + 1) : 1; b.dps = Math.max(b.dps, 15 + 4 * e.smoN); b.t = Math.max(b.t, 3); b.max = Math.max(b.max || 0, b.t); } }),
    C('fi_back', 1, 'Flashover', '🌋', 'A charged fireball that hits a burning enemy uses up the burn in an explosion (3 m, 60 to 140 damage).', { hit: (f, e, o, c) => { if (!o.heavy || c.sk || !c.burning) return; const n = e.smoN || 1; e.smoN = 0; delete e.st.burn; const p = e.pos.clone(); G.fx.explosion(e.chest(), 3, 0xff7a1a); Sfx3At(p, 'boom'); G.aoe(f, p, 3, 60 + 20 * n, { kind: 'magic', quiet: true }); } })
  ] },
  // ------------------------------------------------ Life staff (lifestaff.js; the upgrades under the skills: arts.js)
  life: { names: ['Mending', 'Warding'], nodes: [
    S('', 0, 0, 'life:Mending Light'), S('', 0, 1, 'life:Hallowed Ring'), S('', 0, 2, 'life:Dawnburst'),
    P('li_kind', 0, 0, 'Kind Hands', '🤲', 'Teammates below half health are healed for 15% more.', {}),
    P('li_warm', 0, 1, 'Warm Bolts', '✨', 'Your light shots heal a teammate they hit for 24.', {}),
    P('li_give', 0, 2, 'Giving Back', '💧', 'Healing a teammate gives you 4 mana (once a second).', {}),
    C('li_first', 0, 'First Light', '🌅', 'Everybody Dawnburst reaches deals 8% more damage for 4 s.', {}),
    S('', 1, 0, 'life:Warding Orb'), S('', 1, 1, 'life:Lantern'), S('', 1, 2, 'life:Lifeline'),
    P('li_side', 1, 0, 'Side by Side', '👥', '+6% damage to enemies near a teammate of yours (5 m).', { mul: (f, e) => (G.alliesOf(f).some(a => a !== f && d2(a.pos, e.pos) < 5) ? 1.06 : 1) }),
    P('li_off', 1, 1, 'Not So Close', '✋', 'Enemies who hit you up close are slowed by 25% for 2 s (once every 5 s).', { taken: (f, e, o) => { if (o.kind === 'melee' && every(f, 'lio', 5)) e.addStatus('slow', 2, { mul: 0.75 }); return 1; } }),
    P('li_quick', 1, 2, 'Quick Kindness', '⏳', 'Charged shots that hit take 6% off your life staff cooldowns.', { hit: (f, e, o, c) => { if (o.heavy && !c.sk && every(f, 'liq', 0.3)) cut(f, 0.06, true); } }),
    C('li_guard', 1, 'Watchful', '🕯️', 'A teammate within 15 m who falls below a quarter of their health takes 30% less damage for 3 s (once every 20 s).', {})
  ] },
  // ------------------------------------------------ Ice gauntlet
  ice: { names: ['Tempest', 'Builder'], nodes: [
    S('', 0, 0, 'ice:Rime Path'), S('', 0, 1, 'ice:Blizzard Field'), S('', 0, 2, 'ice:Shard Volley'),
    U('ic_spk', 0, 0, 'ice:Rime Path', 'Mighty Spike', '🗻', 'Rime Path deals +20%, and the spike throws enemies back.', { mul: () => 1.2, hit: (f, e, o) => { if (o.knockUp) pushFrom(f.pos, e, 1.4); } }),
    U('ic_pun', 0, 1, 'ice:Blizzard Field', 'Whiteout', '🌪️', 'Blizzard Field deals +20%, and another +10% for each enemy inside.', { mul: (f, e) => 1.2 + 0.1 * G.enemiesOf(f).filter(x => d2(x.pos, e.pos) < 8).length }),
    U('ic_ref', 0, 2, 'ice:Shard Volley', 'Refreshing Shards', '♻️', 'While the falling shards hit somebody, your other ice cooldowns run down 0.8 s faster every second.', { hit: (f, e, o, c) => { if (every(f, 'ref', 1)) cut(f, 0.8, false, c.sk); } }),
    P('ic_reach', 0, 0, 'Biting Cold', '🏹', 'Bolts deal +6% to enemies within 12 m.', { mul: (f, e, o, c) => (!c.sk && c.dist < 12 ? 1.06 : 1) }),
    P('ic_gath', 0, 1, 'Meltwater', '💧', 'Hits on slowed enemies return 4 mana.', { hit: (f, e, o, c) => { if (c.slowed && !o.quiet) f.mana = Math.min(100, f.mana + 4); } }),
    P('ic_crit', 0, 2, 'Brittle Bones', '❄️', '+5% damage to slowed and rooted enemies.', { mul: (f, e) => (e.has('slow') || e.has('root') ? 1.05 : 1) }),
    C('ic_ult', 0, 'Deep Winter', '🥶', 'Ice skills chill enemies for 3 s: they take +8% damage from you.', { mul: (f, e) => (e.has('chill') ? 1.08 : 1), hit: (f, e, o, c) => { if (c.sk) e.addStatus('chill', 3); } }),
    S('', 1, 0, 'ice:Frost Totem'), S('', 1, 1, 'ice:Frozen Shell'), S('', 1, 2, 'ice:Hoarfrost Burst'),
    U('ic_gre', 1, 0, 'ice:Frost Totem', 'Greater Totem', '🗼', 'The totem shoots half again as fast.', {}),
    U('ic_tomb', 1, 1, 'ice:Frozen Shell', 'Strengthened Shell', '🧊', 'Frozen Shell clears all debuffs, heals you for 90, and you take 30% less damage for 4 s after it breaks.', { use: (f) => { cleanse(f, DEBUFFS); G.heal(f, f, 90); f.addStatus('fortify', 7); } }),
    U('ic_fri', 1, 2, 'ice:Hoarfrost Burst', 'Frigid Ground', '💔', 'Hoarfrost Burst also breaks armor for 4 s and slows for 3 s.', { hit: (f, e) => { e.addStatus('rend', 4); e.addStatus('slow', 3, { mul: 0.65 }); } }),
    P('ic_quick', 1, 0, 'Skater', '⛸️', 'Using an ice skill makes you 12% faster for 4 s.', { use: (f) => haste(f, 1.12, 4) }),
    P('ic_touch', 1, 1, 'Cold Shoulder', '🖐️', 'Enemies who hit you up close are slowed by 30% for 3 s (once every 5 s).', { taken: (f, e, o) => { if (o.kind === 'melee' && every(f, 'touch', 5)) e.addStatus('slow', 3, { mul: 0.7 }); return 1; } }),
    P('ic_def', 1, 2, 'Frost Skin', '🔰', 'Using an ice skill gives 30% less damage taken for 1.5 s.', { use: (f) => f.addStatus('fortify', 1.5) }),
    C('ic_heavy', 1, 'Frozen Fast', '⛓️', 'Charged bolts root slowed enemies for 1 s (once every 4 s for each enemy).', { hit: (f, e, o, c) => { if (o.heavy && !c.sk && c.slowed && !e.has('defiant') && every(f, 'hf' + e.id, 4)) e.addStatus('root', 1); } })
  ] },
  // ------------------------------------------------ Great axe
  gaxe: { names: ['Reaper', 'Mauler'], nodes: [
    S('', 0, 0, 'gaxe:Lunging Cleave'), S('', 0, 1, 'gaxe:Twin Spin'), S('', 0, 2, "gaxe:Executioner's Chop"),
    U('ax_trail', 0, 0, 'gaxe:Lunging Cleave', 'Blood Trail', '🩸', 'The cleave also makes enemies bleed for 25 a second (4 s).', { hit: (f, e) => e.addStatus('bleed', 4, { dps: 25, src: f, acc: 0 }) }),
    U('ax_turn', 0, 1, 'gaxe:Twin Spin', 'Keep Turning', '♾️', 'Every enemy hit by a turn heals you for 15 and makes you 15% faster for 3 s.', { hit: (f) => { G.heal(f, f, 15); haste(f, 1.15, 3); } }),
    U('ax_mercy', 0, 2, "gaxe:Executioner's Chop", 'No Mercy', '☠️', 'Hitting an enemy who is left below 40% health cuts 5 s off its cooldown.', { hit: (f, e, o, c) => { if (e.hp < e.maxHp * 0.4) cutOne(f, c.sk, 5); } }),
    P('ax_scent', 0, 0, 'Fresh Scent', '👃', '+12% damage to enemies below half health, and hitting one makes you 20% faster for 3 s.', { mul: (f, e) => (e.hp < e.maxHp * 0.5 ? 1.12 : 1), hit: (f, e) => { if (e.hp < e.maxHp * 0.5) haste(f, 1.2, 3); } }),
    P('ax_frenzy', 0, 1, 'Frenzy', '😡', 'Every hit within 4 s of the last gives +3% damage (eight stacks).', { mul: (f) => 1 + 0.03 * ((f.has('rhythm') && f.st.rhythm.n) || 0), hit: (f) => stack(f, 'rhythm', 4, 8, { pct: 3 }) }),
    P('ax_drink', 0, 2, 'Hungry Edge', '❤️', 'Heavy hits heal you for 12% of the damage.', { hit: (f, e, o, c) => { if (o.heavy) G.heal(f, f, c.dmg * 0.12); } }),
    C('ax_feast', 0, 'Feast', '🍖', '+6% damage for every enemy within 6 m (three at most), and hits heal you for 5%.', { mul: (f) => 1 + 0.06 * Math.min(3, G.enemiesOf(f).filter(e => d2(e.pos, f.pos) < 6).length), hit: (f, e, o, c) => G.heal(f, f, c.dmg * 0.05) }),
    S('', 1, 0, 'gaxe:Reaping Hook'), S('', 1, 1, 'gaxe:Vortex'), S('', 1, 2, 'gaxe:Undertow'),
    U('ax_barb', 1, 0, 'gaxe:Reaping Hook', 'Barbed Edge', '🪝', 'The pull also breaks armor for 5 s.', { hit: (f, e) => e.addStatus('rend', 5) }),
    U('ax_crush', 1, 1, 'gaxe:Vortex', 'Crushing Weight', '🪐', 'The burst deals +25% and slows by 40% for 3 s.', { mul: () => 1.25, hit: (f, e) => e.addStatus('slow', 3, { mul: 0.6 }) }),
    U('ax_deep', 1, 2, 'gaxe:Undertow', 'Deep Water', '🌊', 'Undertow also roots for 0.8 s.', { hit: (f, e) => { if (!e.has('defiant')) G.later(0.3, () => { if (e.alive) e.addStatus('root', 0.8); }); } }),
    P('ax_close', 1, 0, 'Close Quarters', '🤼', '+10% damage to enemies within 2.2 m.', { mul: (f, e, o, c) => (c.dist < 2.2 ? 1.1 : 1) }),
    P('ax_hold', 1, 1, 'Firm Hold', '✊', 'Blocking costs 30% less stamina, and every blocked hit gives +5% damage for 5 s (three stacks).', { block: (f) => { stack(f, 'resolve', 5, 3, { pct: 5 }); return 0.7; } }),
    P('ax_crowd', 1, 2, 'Crowd Worker', '⏳', 'Light and heavy hits cut 0.6 s off your great axe cooldowns.', { hit: (f, e, o, c) => { if (!c.sk && oncePer(f, 'crowd')) cut(f, 0.6); } }),
    C('ax_eye', 1, 'Eye of the Storm', '🌀', 'Skills of this branch make you take 30% less damage for 2.5 s, and whoever they hit is held for a quarter of a second.', { hit: (f, e, o, c) => { if (c.sk && treeOf('gaxe', c.sk) === 1 && !e.has('defiant') && every(f, 'hold' + e.id, 2)) e.addStatus('root', 0.25); }, use: (f, ab) => { if (treeOf('gaxe', ab) === 1) then(f, () => f.addStatus('fortify', 2.5)); } })
  ] },
  // ------------------------------------------------ War hammer
  hammer: { names: ['Juggernaut', 'Crowd Breaker'], nodes: [
    S('', 0, 0, 'hammer:Sunder'), S('', 0, 1, 'hammer:Gavel Fall'), S('', 0, 2, 'hammer:Rampage'),
    U('hm_split', 0, 0, 'hammer:Sunder', 'Broken Guard', '🛡️', 'Sunder takes 25 stamina from the enemy and its damage drops by 10% for 5 s.', { hit: (f, e) => { stamina(e, -25); e.addStatus('weaken', 5); } }),
    U('hm_judge', 0, 1, 'hammer:Gavel Fall', 'Judgement', '⚖️', 'Gavel Fall deals +30% to slowed, rooted, stunned and knocked-down enemies.', { mul: (f, e) => (held(e) || e.has('down') ? 1.3 : 1) }),
    U('hm_roll', 0, 2, 'hammer:Rampage', 'Unstoppable', '🐂', 'Knocking somebody down cuts 25% off your other hammer cooldowns.', { hit: (f, e, o, c) => { if (oncePer(f, 'roll')) cut(f, 0.25, true, c.sk); } }),
    P('hm_heavy', 0, 0, 'Heavy Hitter', '💪', 'Heavy attacks deal +12%.', { mul: (f, e, o, c) => (o.heavy && !c.sk ? 1.12 : 1) }),
    P('hm_reb', 0, 1, 'Rebound', '⏳', 'Heavy hits cut 7% off your hammer cooldowns and give +15% damage for 4 s.', { hit: (f, e, o, c) => { if (o.heavy && !c.sk && oncePer(f, 'reb')) { cut(f, 0.07, true); then(f, () => might(f, 1.15, 4)); } } }),
    P('hm_mass', 0, 2, 'Mass', '🪨', 'Above 60% health you take 10% less damage.', { taken: (f) => (f.hp > f.maxHp * 0.6 ? 0.9 : 1) }),
    C('hm_jug', 0, 'Juggernaut', '🔨', 'Skills of this branch give +15% damage for 6 s.', { use: (f, ab) => { if (treeOf('hammer', ab) === 0) then(f, () => might(f, 1.15, 6)); } }),
    S('', 1, 0, 'hammer:Earthshaker'), S('', 1, 1, 'hammer:Whirlwind Smash'), S('', 1, 2, 'hammer:Fault Line'),
    U('hm_after', 1, 0, 'hammer:Earthshaker', 'Second Tremor', '🌋', 'One second later the ground shakes again in the same place: 90 damage and a slow.', { use: (f) => { const t0 = f.act ? f.act.events[0].at / (f.act.slow || 1) : 0.5, sk = G.curSkill; G.later(t0 + 1, () => { if (!f.alive) return; const p = f.pos.clone(); G.fx.quake(p, 4.2); Sfx3At(p, 'slam', 0.7); G.aoe(f, p, 4.2, 90, { kind: 'melee', slow: { mul: 0.65, t: 2 } }); }); } }),
    U('hm_clear', 1, 1, 'hammer:Whirlwind Smash', 'Elbow Room', '🌬️', 'Returns 20 stamina for every enemy hit, and slows them by 35% for 3 s.', { hit: (f, e) => { stamina(f, 20); e.addStatus('slow', 3, { mul: 0.65 }); } }),
    U('hm_fault', 1, 2, 'hammer:Fault Line', 'Buried', '⛰️', 'Rock closes around the feet: Fault Line also roots for 0.9 s.', { hit: (f, e) => { if (!e.has('defiant')) e.addStatus('root', 0.9); } }),
    P('hm_crowd', 1, 0, 'Packed Crowd', '👥', '+6% damage for every enemy within 5 m (three at most), and 10% less damage taken while two or more are there.', { mul: (f) => 1 + 0.06 * Math.min(3, G.enemiesOf(f).filter(e => d2(e.pos, f.pos) < 5).length), taken: (f) => (G.enemiesOf(f).filter(e => d2(e.pos, f.pos) < 5).length > 1 ? 0.9 : 1) }),
    P('hm_grip', 1, 1, 'Iron Grip', '✊', 'Blocking costs 35% less stamina.', { block: () => 0.65 }),
    P('hm_down', 1, 2, 'While They Are Down', '💫', '+15% damage to stunned and knocked-down enemies.', { mul: (f, e) => (e.has('stun') || e.has('down') ? 1.15 : 1) }),
    C('hm_epi', 1, 'Epicenter', '🎯', 'Enemies hit by your hammer skills deal 10% less damage for 5 s, and you heal for 35% of the damage.', { hit: (f, e, o, c) => { if (!c.sk) return; e.addStatus('weaken', 5); G.heal(f, f, c.dmg * 0.35); } })
  ] }
};
for (const w in TREES) for (const n of TREES[w].nodes) n.wid = w;
const treeOf = (w, ab) => { const n = TREES[w].nodes.find(x => x.sk === ab); return n ? n.t : -1; };
const cutOne = (f, ab, s) => { const c = f.cdsBy[ab.wid], kit = f.kit[ab.wid]; if (c) for (const k in c) if (kit[k] === ab) c[k] = Math.max(0, c[k] - s); };
// Runs `fn` once the skill has done its work (stances start then); at once for skills without a move of their own
function then(f, fn) { const a = f.act; if (!a || a.sk == null || !a.events.length) return fn(); a.then = { at: Math.max(...a.events.map(e => e.at)) + 0.02, fn }; }

// ================= rules for building a tree =================
const nodeOf = (w, id) => TREES[w] && TREES[w].nodes.find(n => n.id === id);
const spentIn = (w, ids, t) => ids.reduce((s, id) => s + (nodeOf(w, id).t === t ? 1 : 0), 0);
// '' = can be learned now, otherwise why not
function whyNot(w, ids, n) {
  if (ids.includes(n.id)) return 'Learned';
  if (!nodeShown(n)) return 'Put away for now';
  if (ids.length >= TREE_POINTS) return 'No points left';
  if (n.sk && ids.filter(i => nodeOf(w, i).sk).length >= 3) return 'You can bring three skills';
  if (n.of && !ids.includes(n.of)) return 'Needs ' + nodeOf(w, n.of).n; if (n.after && !ids.includes(n.after)) return 'Needs ' + nodeOf(w, n.after).n;
  if (!FOCUS.on && n.cap && spentIn(w, ids, n.t) < CAP_NEEDS) return `Needs ${CAP_NEEDS} points in ${TREES[w].names[n.t]}`;
  if (!FOCUS.on && n.y && !n.cap && !n.of && !ids.some(i => { const m = nodeOf(w, i); return m.t === n.t && m.y === n.y - 1; })) return `Needs a point in the row above`;
  return '';
}
// Keeps only what the rules allow, in the order it was learned (also run on what other players send)
function cleanTree(w, ids) {
  const out = []; let left = (Array.isArray(ids) ? ids : []).filter((x, i, a) => typeof x === 'string' && a.indexOf(x) === i && nodeOf(w, x)).slice(0, 60), again = true;
  while (again) { again = false; for (const id of left.slice()) if (!whyNot(w, out, nodeOf(w, id))) { out.push(id); left = left.filter(x => x !== id); again = true; } }
  return out;
}
// A sensible finished tree. main = the branch it leans on; mixed takes one skill from the other branch
function autoTree(w, main, mixed) {
  const T = TREES[w].nodes, of = (t) => T.filter(n => n.t === t), ids = [];
  const learn = (n) => { if (n && !whyNot(w, ids, n)) ids.push(n.id); };
  const sk = shuffle(of(main).filter(n => n.sk)).slice(0, mixed ? 2 : 3).concat(mixed ? shuffle(of(1 - main).filter(n => n.sk)).slice(0, 1) : []);
  sk.forEach(learn); sk.forEach(s => T.filter(n => n.of === s.id).sort((a, b) => (a.tier || 0) - (b.tier || 0)).forEach(learn));
  const pas = (t) => shuffle(of(t).filter(isPassive)).sort((a, b) => a.y - b.y), cap = of(main).find(n => n.cap), P1 = pas(main);
  for (const n of P1) { if (spentIn(w, ids, main) >= CAP_NEEDS && ids.length < TREE_POINTS) learn(cap); if (TREE_POINTS - ids.length > (mixed ? 2 : 0)) learn(n); }
  learn(cap); pas(1 - main).forEach(learn); P1.forEach(learn);
  return ids;
}
const isPassive = (n) => !n.sk && !n.of && !n.cap;
const START_BRANCH = { gsword: 0, hatchet: 1, spear: 0, sns: 1, musket: 0, void: 1, fire: 0, life: 0, ice: 0, gaxe: 0, hammer: 1 };
function starterTree(w) { // the same every time (the menu's suggestion)
  const T = TREES[w].nodes, t = START_BRANCH[w], ids = [], learn = (n) => { if (!whyNot(w, ids, n)) ids.push(n.id); };
  T.filter(n => n.t === t && n.sk).forEach(learn); T.filter(n => n.t === t && n.of).sort((a, b) => (a.tier || 0) - (b.tier || 0)).forEach(learn);
  T.filter(n => n.t === t && isPassive(n)).sort((a, b) => a.y - b.y).slice(0, 7).forEach(learn); T.filter(n => n.t === t && n.cap).forEach(learn);
  T.filter(n => n.t !== t && isPassive(n)).sort((a, b) => a.y - b.y).forEach(learn); // (two points left over: the first row of the other branch)
  return ids;
}
const treeKit = (w, ids) => { const s = ids.map(i => nodeOf(w, i)).filter(n => n.sk).map(n => n.sk); for (const n of TREES[w].nodes) { if (s.length >= 3) break; if (n.sk && !s.includes(n.sk)) s.push(n.sk); } return { q: s[0], r: s[1], f: s[2] }; };

// ================= what a tree does in a fight =================
const HOOKS = ['mul', 'taken', 'hit', 'use', 'dodge', 'block', 'lethal', 'start', 'kill', 'stopped', 'stam', 'manaR']; // (kill = took somebody down, stopped = the blow was blocked, stam / manaR = how fast stamina / mana comes back)
function treeHooks(w, ids) {
  const h = { n: new Set(ids), heal: 1, aura: 0, wall: 0, blockMove: 1 }; for (const k of HOOKS) h[k] = [];
  if (TREES[w]) for (const id of ids) {
    const n = nodeOf(w, id); if (!n || n.sk) continue;
    for (const k of HOOKS) if (n[k]) h[k].push({ fn: n[k], of: n.of && !(n.any && k !== 'use') ? nodeOf(w, n.of).sk : null });
    if (n.heal) h.heal *= n.heal; if (n.aura) h.aura = n.aura; if (n.wall) h.wall = n.wall; if (n.blockMove) h.blockMove *= n.blockMove;
  }
  return h;
}
const Tree = {
  hooks: (f, sk) => (f.hk && f.hk[sk ? sk.wid : f.wid]) || null,
  // everything that changes a hit before blocking
  mul(src, tgt, o, c) {
    let m = TREE_EDGE[c.sk ? c.sk.wid : src.wid] || 1; const h = Tree.hooks(src, c.sk);
    if (h) for (const x of h.mul) if (!x.of || x.of === c.sk) m *= x.fn(src, tgt, o, c) || 1;
    if (src.has('fury')) m *= 1.15; if (src.has('might')) m *= src.st.might.mul; if (src.has('weaken')) m *= 0.9;
    if (src.has('resolve')) m *= 1 + 0.01 * (src.st.resolve.pct || 4) * src.st.resolve.n;
    const mine = tgt.hk && tgt.hk[tgt.wid]; if (mine) for (const x of mine.taken) if (!x.of) m *= x.fn(tgt, src, o, c) || 1;
    if (tgt.has('fury')) m *= 1.15; if (tgt.has('guard')) m *= 0.85;
    let aura = 1, wall = 1;
    for (const a of G.fighters) {
      if (!a.alive || !a.hk) continue; const k = a.hk[a.wid]; if (!k) continue;
      if (k.aura && a.team === src.team && d2(a.pos, src.pos) < 15) aura = Math.max(aura, k.aura);
      if (k.wall && a !== tgt && a.team === tgt.team && a.blocking && d2(a.pos, tgt.pos) < 4) wall = Math.min(wall, k.wall);
    }
    return m * aura * wall;
  },
  hit(src, tgt, o, c) {
    if (tgt.has('brace')) tgt.st.brace.n = (tgt.st.brace.n || 0) + 1;
    if (tgt.has('rupture') && !o.quiet) G.heal(src, src, c.dmg * 0.2);
    if (c.blocked) return;
    if (o.wither) tgt.addStatus('wither', o.wither); if (o.weaken) tgt.addStatus('weaken', o.weaken); if (o.rupture) tgt.addStatus('rupture', o.rupture);
    const h = Tree.hooks(src, c.sk); if (h) for (const x of h.hit) if (!x.of || x.of === c.sk) x.fn(src, tgt, o, c);
  },
  use(f, ab) { const h = f.hk[ab.wid]; if (h) for (const x of h.use) if (!x.of || x.of === ab) x.fn(f, ab); },
  dodge(f) { const h = f.hk[f.wid]; if (h) for (const x of h.dodge) x.fn(f); },
  block(f, e, o) { let m = 1; const h = f.hk[f.wid]; if (h) for (const x of h.block) m *= x.fn(f, e, o) || 1; const s = e.hk && Tree.hooks(e, G.curSkill); if (s) for (const x of s.stopped) x.fn(e, f, o); return m; },
  kill(f, e) { const h = f && f !== e && f.alive && f.hk && f.hk[f.wid]; if (h) for (const x of h.kill) x.fn(f, e); },
  rate(f, k) { let m = 1; const h = f.hk[f.wid]; if (h) for (const x of h[k]) m *= x.fn(f) || 1; return m; },
  lethal(f) { const h = f.hk && f.hk[f.wid]; return !!h && h.lethal.some(x => x.fn(f)); },
  start(f) { f.icd = {}; f.axeN = f.eyeN = f.smoN = 0; f.defied = -1; for (const w of f.wids) { const h = f.hk[w]; if (h) for (const x of h.start) x.fn(f); } }
};

// The totem: stands for 12 s and shoots at the nearest enemy it can see
function totemPlace(f) {
  for (let i = G.hazards.length - 1; i >= 0; i--) if (G.hazards[i].type === 'totem' && G.hazards[i].owner === f) { dropMesh(G.hazards[i].mesh); G.hazards.splice(i, 1); }
  const p = f.pos.clone().addScaledVector(fwd(f.yaw), 1.4); Phys.resolve(p, 0.5); p.y = groundH(p.x, p.z);
  const mesh = G.hazardMesh('totem', p, 1, f.team); scene.add(mesh); Sfx3At(p, 'ice'); G.fx.ring(p, 1.4, 0x8fd8ff);
  const quick = f.hk.ice && f.hk.ice.n.has('ic_gre') ? 1.5 : 1;
  G.hazards.push(makePylon({ id: G.netId = (G.netId || 0) + 1, type: 'totem', owner: f, pos: p, r: 1, t: 15, max: 15, next: 0.5, gap: 1.35 / quick, mesh, sk: SK['ice:Frost Totem'] }));
}
function totemTick(h, dt) {
  h.mesh.userData.hp = h.hp; h.next -= dt; if (h.next > 0 || G.state !== 'fight' || !h.owner.alive) return;
  const from = new V3(h.pos.x, h.pos.y + 2.4, h.pos.z); let best = null, bd = 16;
  for (const e of G.enemiesOf(h.owner)) { const d = d2(e.pos, h.pos); if (d < bd && !e.has('vanish') && Phys.los(h.pos, e.pos)) { bd = d; best = e; } }
  if (!best) { h.next = 0.2; return; }
  h.next = h.gap; const tt = bd / 30, aim = best.chest(); aim.x += best.velEst.x * tt * 0.8; aim.z += best.velEst.z * tt * 0.8;
  G.projectile(h.owner, { from, dir: aim.sub(from).normalize(), speed: 30, dmg: 51, radius: 0.35, life: 0.7, color: 0x8fd8ff, color2: 0xffffff, model: 'fireball', scale: 0.8, opts: { kind: 'magic', slow: { mul: up(h.owner, 'ic_gre2') ? 0.6 : 0.75, t: 1.5 } } }); Sfx3At(h.pos, 'ice', 0.4);
}

// ================= working names (user, 2026-12-22: easier to recognize for now; to be renamed later) =================
// `key` = the lasting name that the code uses; `name` = what the player reads. Empty this list to get the old names back.
const WORK_NAMES = {
  'Driving Cuts': 'Cross Cuts', 'Upward Rend': 'Skyward Cut', 'Reaping Dash': 'Relentless Dash', 'Steadfast Guard': 'Calamity Guard', 'Impale': 'Steadfast Lunge', 'Earthroar': 'Roaring Quake',
  'Bloodrage': 'Berserk Rage', 'Savage Leap': 'Feral Windmill', 'Whirling Fury': 'Raging Flurry', 'Hurl Axe': 'Rending Toss', 'Parting Throw': 'Distancing Throw', 'Blight Throw': 'Infected Toss',
  'Hurl Spear': 'Javelin Throw', 'Low Spin': 'Low Sweep', 'Spear Wheel': 'Cyclone Spin', 'Spear Rush': 'Skewer Rush', 'Rending Flurry': 'Perforating Stabs', 'Pole Vault': 'Vault Strike',
  'Steel Cyclone': 'Whirling Edge', 'Rising Edge': 'Reverse Slice', 'Leaping Cut': 'Leaping Slash', 'Rimstrike': 'Shield Basher', 'Bulwark Charge': 'Shield Charge', 'Iron Will': 'Defiant Guard',
  'Overcharge': 'Power Round', 'Ember Load': 'Powder Burn Round', 'Deadeye': "Shooter's Focus", 'Snare Trap': 'Steel Trap', 'Clinger Bomb': 'Sticky Charge', 'Repelling Shot': 'Stopping Shot',
  'Rift Blade': 'Void Edge', 'Rift Ground': 'Oblivion Ground', 'Rift Scream': 'Petrifying Howl', 'Withering Orb': 'Orb of Rot', 'Siphon Tether': 'Tether Drain', 'Open Wound': 'Rupturing Bolt',
  'Flame Geyser': 'Fire Pillar', 'Falling Embers': 'Meteor Rain', 'Cinder Comet': 'Great Fireball', 'Combustion Wave': 'Incinerating Wave', 'Ember Dash': 'Burning Dash',
  'Rime Path': 'Ice Spike Path', 'Blizzard Field': 'Ice Blizzard', 'Shard Volley': 'Ice Shard Volley', 'Frost Totem': 'Ice Totem', 'Frozen Shell': 'Ice Tomb', 'Hoarfrost Burst': 'Wind Chill Burst',
  'Lunging Cleave': 'Reckless Charge', 'Twin Spin': 'Reaper Whirl', "Executioner's Chop": 'Execution Chop', 'Reaping Hook': 'Reaping Pull', 'Vortex': 'Blackhole Pit', 'Undertow': 'Maelstrom Pull',
  'Sunder': 'Armor Crusher', 'Gavel Fall': 'Great Gavel', 'Rampage': 'Wrecking Slam', 'Earthshaker': 'Shockwave Slam', 'Whirlwind Smash': 'Clear the Way', 'Fault Line': 'Path of Ruin'
};
{
  const keys = Object.keys(WORK_NAMES).sort((a, b) => b.length - a.length), re = keys.length ? new RegExp('\\b(' + keys.join('|') + ')\\b', 'g') : null;
  const swap = (s) => (re && s ? s.replace(re, (m) => WORK_NAMES[m]) : s);
  for (const w of WEAPON_ORDER) { WEAPONS[w].desc = swap(WEAPONS[w].desc); for (const a of new Set([...WEAPONS[w].pool, ...Object.values(WEAPONS[w].abilities)])) { if (a.key) continue; a.key = a.name; a.name = WORK_NAMES[a.name] || a.name; a.desc = swap(a.desc); } }
  for (const w in TREES) for (const n of TREES[w].nodes) { if (n.sk) { n.n = n.sk.name; n.d = n.sk.desc; } else n.d = swap(n.d); }
}
if (FOCUS.on) { // (Fury and Guard come from nodes that are put away)
  const cutText = (o, k, a, b) => { o[k] = o[k].replace(a, b); }, roar = SK['gsword:Earthroar'];
  cutText(roar, 'desc', 'Pushes enemies away, or pulls them in while you are in Fury.', 'Pushes enemies away.'); for (const n of TREES.gsword.nodes) if (n.sk === roar) n.d = roar.desc;
  for (const c of CLASSES) cutText(c, 'desc', ' Changes stance with its skills.', '');
}
