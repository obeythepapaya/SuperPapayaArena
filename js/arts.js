'use strict';
// The skill rework (branch new-combat, 2026-12-24): every skill has a clear job, a real cooldown and TWO upgrades you choose in the tree.
// Damage is written as a share of the weapon's own light attack: pc('sns', 145) = 145 % of a sword cut. The names, looks and sounds are ours.
// Loaded right after trees.js: it changes the skills there in place (`art`), swaps the upgrades under them (`ups`) and gives the passives our own names.
const LIGHT = { sns: 98, spear: 95, hatchet: 78, gaxe: 105, hammer: 165, gsword: 105, musket: 80, fire: 96, life: 88, ice: 102, void: 102 };
const pc = (w, p) => Math.round(LIGHT[w] * p / 100);
const UP_OF = { gs: 'gsword', ha: 'hatchet', sp: 'spear', sn: 'sns', mu: 'musket', vo: 'void', fi: 'fire', li: 'life', ic: 'ice', ax: 'gaxe', hm: 'hammer' };
const up = (f, id) => { const h = f.hk && f.hk[UP_OF[id.slice(0, 2)]]; return !!(h && h.n.has(id)); };
// Changes a skill and what its node says. (key = the lasting name)
function art(key, o) { const ab = SK[key]; Object.assign(ab, o); for (const n of TREES[ab.wid].nodes) if (n.sk === ab) { n.d = ab.desc; n.ic = ab.icon; } }
// The two upgrades under a skill, one below the other: the second needs the first. null = the one that is there stays
function ups(key, ...list) {
  const ab = SK[key], T = TREES[ab.wid].nodes, s = T.find(n => n.sk === ab); let before = null;
  list.forEach((u, i) => {
    let n = T.find(x => x.of === s.id && (x.tier || 0) === i);
    if (u) { const [id, name, icon, desc, hooks] = u; const m = Object.assign({ id, t: s.t, r: 1, c: s.c, of: s.id, n: name, ic: icon, d: desc, wid: ab.wid }, hooks || {}); if (n) T.splice(T.indexOf(n), 1, m); else T.splice(T.indexOf(s) + 1, 0, m); n = m; }
    n.tier = i; if (before) n.after = before.id; before = n;
  });
}
const said = (w, id, name, desc) => { const n = nodeOf(w, id); if (name) n.n = name; if (desc) n.d = desc; };

// ---- small helpers
const rend = (e, pct, t) => { const s = e.st.rend, m = 1 + pct / 100; if (s && s.t > 0 && (s.mul || 1.2) > m) return; e.addStatus('rend', t, { mul: m }); }; // (a weaker one never replaces a stronger one)
const armor = (f, pct, t) => { const s = f.st.fortify, m = 1 - pct / 100; if (s && s.t > 0 && (s.mul || 0.7) < m) return; f.addStatus('fortify', t, { mul: m }); };
const slowed = (e, pct, t) => e.addStatus('slow', t, { mul: 1 - pct / 100 }); // (the strongest and the longest count: addStatus)
const steady = (f, t) => f.addStatus('poise', t); // hits cannot interrupt you
const behind = (c) => c.ang > Math.PI * 0.6;
// A leap comes down in front of the enemy you jump at instead of flying past
const leapTo = (f, far) => { let L = far; for (const e of G.enemiesOf(f)) { const d = d2(f.pos, e.pos); if (d < far + 1 && Math.abs(wrapAngle(yawTo(f.pos, e.pos) - f.faceYaw)) < 0.45 && !e.has('vanish')) L = Math.min(L, Math.max(0.8, d - 1.2)); } return L; };
const mana = (f, n) => { f.mana = Math.min(100, f.mana + n); };
// Everybody within `r` around you, at `at` seconds. (abNova with a choice about grit, and the feet stay planted)
function ringHit(f, o) {
  f.startAct({ kind: 'ability', grit: !!o.grit, dur: o.dur, anim: o.anim, heft: o.heft, moveMul: o.moveMul ?? 0.2, lockFace: true, range: o.r, events: [{ at: o.at, fn: () => {
    G.fx.ring(f.pos, o.r, o.color); Sfx3(f, o.sound || 'slam'); G.shakeAt(f, 0.25); G.aoe(f, f.pos, o.r, o.dmg, Object.assign({ kind: 'melee' }, o.opts)); if (o.after) o.after();
  } }] });
  return true;
}

// ================================================ Sword and shield
const realT = (f, s) => s * pace({ kind: 'ability', slow: slowOf(f.wid, 'ability') }); // seconds you really wait -> the move's own clock
art('sns:Steel Cyclone', { cd: 15, desc: 'One full spin with the blade out: 145% damage to everyone within 2 m.',
  use: (f) => ringHit(f, { r: 2, dmg: pc('sns', 145), at: 0.15, dur: 0.46, heft: 0.33, anim: 'spin', moveMul: 0.5, color: 0xd8e4ff, sound: 'cyclone' }) && (G.fx.whirl(f, 2, 0.07, 0.34, 1, 0xd8e4ff, false, 1.15), true) });
ups('sns:Steel Cyclone',
  ['sn_tac', 'Loose Plates', '💔', 'Enemies hit take 5% more damage for 10 s.', { hit: (f, e) => rend(e, 5, 10) }],
  ['sn_tac2', 'Again', '♻️', 'Every enemy hit takes 10% off its cooldown.', { hit: (f, e, o, c) => cutOne(f, c.sk, c.sk.cd * 0.1) }]);
art('sns:Rising Edge', { cd: 20, desc: 'Coil low, then one hard upward slice: 175% damage and a stagger.',
  use: (f) => abSwing(f, { anim: 'rise', wind: 0.27, dur: 0.8, range: 2.9, arc: 80, lunge: 1.6, dmg: pc('sns', 175), grit: up(f, 'sn_tct'), sound: 'heavySwing', opts: { stagger: true } }) });
ups('sns:Rising Edge',
  ['sn_tct', 'Sure Footing', '🗿', 'Nothing can interrupt the slice.', {}],
  ['sn_tct2', 'Second Plan', '🧠', 'If it hits, your other sword and shield skills come back 25% sooner.', { hit: (f, e, o, c) => { if (oncePer(f, 'tct')) cut(f, 0.25, true, c.sk); } }]);
art('sns:Leaping Cut', { cd: 18, desc: 'Leap up to 7.5 m and cut down for 140% damage.', ai: { min: 2.5, max: 8.3 },
  use: (f) => { f.startAct(leapAct(f, { now: true, k: 0.5, vy: 5.3, dist: leapTo(f, 7.5), r: 2.3, dmg: pc('sns', 140), color: 0xd8e4ff })); return true; } });
ups('sns:Leaping Cut',
  ['sn_cow', 'Last Breath', '💀', '+50% damage to enemies below 30% health.', { mul: (f, e) => (e.hp < e.maxHp * 0.3 ? 1.5 : 1) }],
  ['sn_cow2', 'No Way Out', '🐌', 'Slows by 25% for 3 s. From behind: by 50% for 8 s.', { hit: (f, e, o, c) => (behind(c) ? slowed(e, 50, 8) : slowed(e, 25, 3)) }]);
art('sns:Rimstrike', { cd: 25, desc: 'Swing the shield across the enemy in front: 50% damage and a 2 s stun.',
  use: (f) => abSwing(f, { anim: 'shswipe', wind: 0.25, dur: 0.7, range: 1.2, arc: 80, lunge: 0.8, dmg: pc('sns', 50), color: 0xffe0a0, sound: 'block', opts: { stun: 2 } }) });
ups('sns:Rimstrike',
  ['sn_conc', 'Ringing Ears', '💫', 'The stun lasts half a second longer.', { hit: (f, e) => { const s = e.st.stun; if (s && s.t > 0.9) { s.t += 0.5; s.max = s.t; } } }],
  ['sn_conc2', 'Follow Me', '💪', 'For 4 s after it lands you deal 15% more damage, and you get 20 stamina back.', { hit: (f) => { might(f, 1.15, 4); stamina(f, 20); } }]);
art('sns:Bulwark Charge', { cd: 20, desc: 'Brace behind the shield for half a second (you can still turn), then shoot forward up to 7 m. The first enemy you meet takes 125% damage and is thrown back 3 m.',
  use(f) {
    let hit = false; const stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('sns:Bulwark Charge') : null, R = realT(f, stC && SkillTune.has(stC, 'brace') ? stC.brace : 0.5), cDur = stC && SkillTune.has(stC, 'chargeDur') ? stC.chargeDur : 0.4, cDist = stC && SkillTune.has(stC, 'dist') ? SkillTune.m(stC, 'sns:Bulwark Charge', 'dist') : 7, cDmg = stC && SkillTune.has(stC, 'dmg') ? stC.dmg : pc('sns', 125), cKnock = stC && SkillTune.has(stC, 'knock') ? stC.knock : 5; Sfx3(f, 'grit', 0.7); // (R: the moment you let go, on the move's own clock)
    f.startAct({ kind: 'ability', grit: true, dur: R + cDur + 0.18, anim: 'shcharge', moveMul: 0, lockFace: true, range: cDist + 1, dash: { dist: cDist, from: R, to: R + cDur }, events: [{ at: R, fn: () => { Sfx3(f, 'charge'); G.fx.dust(f.pos); G.shakeAt(f, 0.12); } }], update(dt) {
      const a = f.act; if (!a) return; if (a.t < R) { f.yaw += turnStep(wrapAngle((f.isPlayer || f.human ? f.aimYaw ?? f.faceYaw : f.faceYaw) - f.yaw), dt, f.isPlayer || f.human ? 20 : 3); a.dash.dir = fwd(f.yaw); return; }
      if (hit || a.t > a.dash.to + 0.05) return; const e = G.firstEnemyNear(f, 0.8, 100);
      if (e) { hit = true; f.act.dash.stopped = true; G.damage(f, e, cDmg, { knock: cKnock, stagger: true, kind: 'melee' }); G.fx.burst(e.chest(), 0xfff2c0, 12, 5); G.shakeAt(f, 0.3); }
    } });
    return true;
  } });
{
  const round = (f, fn) => { for (const e of G.enemiesOf(f)) if (d2(e.pos, f.pos) < 5 && Phys.los(f.pos, e.pos)) fn(e); };
  ups('sns:Bulwark Charge',
    ['sn_int', 'Shaken', '😨', 'When you hit somebody, everyone within 5 m deals 10% less damage for 4 s.', { hit: (f) => round(f, e => e.addStatus('weaken', 4)) }],
    ['sn_int2', 'Weak Knees', '🐌', 'They are also slowed by 30% for 4 s.', { hit: (f) => round(f, e => slowed(e, 30, 4)) }]);
}
art('sns:Iron Will', { cd: 45, desc: 'Stand still for half a second and bang the sword on your shield; a stagger or a stun stops you. Then for 8 s you take 30% less damage and hits cannot interrupt you.', ai: { min: 0, max: 7, cond: (f) => f.hp < f.maxHp * 0.85 },
  use(f) {
    const stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('sns:Iron Will') : null, R = realT(f, stC && SkillTune.has(stC, 'brace') ? stC.brace : 0.5), bang = (v) => () => { Sfx3(f, 'shieldBang', v); G.fx.burst(f.chest().addScaledVector(fwd(f.yaw), 0.5), 0xffe2a0, 7, 3); };
    f.startAct({ kind: 'ability', dur: R + 0.12, anim: 'shbang', moveMul: 0, lockFace: true, range: 7, events: [{ at: R * 0.3, fn: bang(0.75) }, { at: R * 0.66, fn: bang(1) }, { at: R, fn: () => {
      armor(f, up(f, 'sn_rest') && f.hp > f.maxHp * 0.5 ? 50 : 30, 8); steady(f, 8); G.fx.ring(f.pos, 1.6, 0xffd36b); Sfx3(f, 'ironwill'); f.grunt(0.8); } }] });
    return true;
  } });
ups('sns:Iron Will',
  ['sn_rest', 'Fresh Wall', '🧱', 'Used above half health it stops 50% instead.', {}],
  ['sn_rest2', 'Second Heart', '💚', 'When it ends you heal for 15% of your health.', { use: (f) => G.later(8, () => { if (f.alive) G.heal(f, f, f.maxHp * 0.15); }) }]);

// ================================================ Spear
// Held: the spear is drawn back and you walk as slowly as with an aimed musket; it flies when the key is let go (user, 2026-12-25). The cooldown starts with the throw.
// Rolling or right mouse calls it off and costs nothing; being knocked out of it costs the cooldown
function javelinAim(f) {
  const sk = G.curSkill, k = ['q', 'r', 'f'].find(x => f.kit[f.wid][x] === sk), wid = f.wid, held = () => !!(f.keyHeld && f.keyHeld[k]); if (!held()) return javelin(f, 0.31);
  const act = { kind: 'ability', free: true, dur: 9, anim: 'jvAim', moveMul: 0.5, lockFace: true, range: 25, guide: { to: 99 }, events: [], update() {
    if (f.act !== act) return; f.cdsBy[wid][k] = sk.cd; if (f.offAim) { f.offAim = false; f.act = null; return; } if (held() && act.t < act.dur - 0.1) return;
    m.done = true; const was = G.curSkill; G.curSkill = sk; javelin(f, Math.max(0.16, 0.31 - act.t * 0.6)); f.act.sk = sk; plantAct(f.act, sk, f); G.curSkill = was;
  } }; f.offAim = false; f.startAct(act); const m = f.aimJ = { act, k, wid }; return true;
}
function aimWatch(f) { const m = f.aimJ; if (f.act === m.act) return; f.aimJ = null; if (!m.done && !f.has('stun') && !f.has('stagger') && !f.has('down')) f.cdsBy[m.wid][m.k] = 0; }
function javelin(f, at) {
    f.startAct({ kind: 'ability', dur: at + 0.41, anim: 'throw', moveMul: 0.3, lockFace: true, range: 25, events: [{ at, fn: () => {
      G.projectile(f, { speed: 34, dmg: pc('spear', 125), radius: 0.35, life: 1.0, color: 0xd8c9a0, model: 'javelin', gravity: 4, opts: Object.assign({ stagger: true, knock: 2, kind: 'ranged' }, up(f, 'sp_far') ? { stun: 1.2, knockdown: true } : {}) }); Sfx3(f, 'javelin');
    } }] });
    return true;
}
art('spear:Hurl Spear', { cd: 15, holdAim: true, desc: 'Throw a spear: 125% damage, and whoever it hits is staggered. Hold the key to aim first (you walk slowly), let go to throw; right mouse or a roll calls it off.', use: javelinAim });
ups('spear:Hurl Spear',
  ['sp_far', 'Off Their Feet', '🌪️', 'The spear knocks the enemy down for 1.2 s.', {}],
  ['sp_far2', 'Long Flight', '📏', '+2.5% damage for every meter it flies (up to +50%), and a throw from 12 m or more takes 30% off its cooldown.', { mul: (f, e, o, c) => 1 + Math.min(0.5, c.dist * 0.025), hit: (f, e, o, c) => { if (c.dist >= 12) cutOne(f, c.sk, c.sk.cd * 0.3); } }]);
art('spear:Low Spin', { cd: 10, desc: 'Crouch and sweep the shaft across the ground: 75% damage to everyone within 2.4 m, and they are knocked down for 1 s. Then you drive the spear into the ground where you look: 130 damage to everyone within 1.1 m of it.',
  use: (f) => {
    ringHit(f, { r: 2.4, dmg: pc('spear', 75), at: 0.24, dur: 0.66, anim: 'lowspin', color: 0xe0c080, grit: up(f, 'sp_fin2'), opts: { stun: 1, knockdown: true } });
    f.act.still = true; f.act.then = { at: 0.44, fn: () => groundStab(f, true) }; return true; // (the stab always follows now, where the camera looks: user, 2027-01-01. You stand still for all of it, the stab too: user, 2026-12-25)
  } });
ups('spear:Low Spin',
  ['sp_fin', 'Pin Them', '🗡️', 'The stab into the ground deals 40% more to enemies who are down.', { mul: (f, e) => (f.act && f.act.anim === 'gstab' && (e.has('down') || e.has('stun')) ? 1.4 : 1) }],
  ['sp_fin2', 'Rooted Feet', '🗿', 'Nothing can interrupt the sweep.', {}]);
art('spear:Spear Wheel', { cd: 12, desc: 'Whirl the spear overhead: 120% damage to everyone within 2.2 m. They are pushed 3 m away and slowed by 50% for 3 s.',
  use: (f) => { ringHit(f, { r: 2.2, dmg: pc('spear', 120), at: 0.17, dur: 0.5, heft: 0.36, anim: 'wheel', color: 0xffe0a0, sound: 'heavySwing', grit: up(f, 'sp_mom2'), opts: { knock: 4, slow: { mul: 0.5, t: 3 } } }); G.fx.whirl(f, 2.2, 0.1, 0.36, 1.4, 0xbfe6ff, false, 1.7); return true; } });
ups('spear:Spear Wheel',
  ['sp_mom', 'Fresh Wind', '🌬️', 'Every enemy hit gives you 25 stamina.', { hit: (f) => stamina(f, 25) }],
  ['sp_mom2', 'Unstopped', '🗿', 'Nothing can interrupt the whirl.', {}]);
art('spear:Spear Rush', { cd: 15, desc: 'Both feet planted, then a leap after the one you look at, up to 7.5 m, with one big thrust, and down on both feet again. The first enemy in the way takes 125% damage, and they bleed for 10% a second (10 s).',
  use: (f) => { // (one long flat jump, not a run: user, 2026-12-25)
    const stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('spear:Spear Rush') : null;
    const T0 = realT(f, stC && SkillTune.has(stC, 'dashFrom') ? stC.dashFrom : 0.12), T1 = realT(f, stC && SkillTune.has(stC, 'dashTo') ? stC.dashTo : 0.78), srDist = stC && SkillTune.has(stC, 'dist') ? SkillTune.m(stC, 'spear:Spear Rush', 'dist') : 7.5, srH = stC && SkillTune.has(stC, 'leapH') ? SkillTune.m(stC, 'spear:Spear Rush', 'leapH') : 0.5, srDmg = stC && SkillTune.has(stC, 'dmg') ? stC.dmg : pc('spear', 125), srK = stC && SkillTune.has(stC, 'knock') ? stC.knock : 1.5; let hit = false, off = false;
    f.startAct({ kind: 'ability', grit: true, dur: T1 + 0.2, anim: 'splunge', moveMul: 0, lockFace: true, range: srDist + 1, dash: { dist: srDist, from: T0, to: T1 }, update() {
      const a = f.act; if (!a || a.t < T0) return; if (!off) { off = true; Sfx3(f, 'charge'); Sfx3(f, 'jump', 0.8); G.fx.dust(f.pos); }
      if (a.t > T1) return; const nr = a.dash.stopped ? null : G.targets(f).find(x => { const dx = x.pos.x - f.pos.x, dz = x.pos.z - f.pos.z, m = Math.hypot(dx, dz); return x.alive && m < 1.9 && dx * a.dash.dir.x + dz * a.dash.dir.z > m * 0.5; }); if (nr) a.dash.stopped = true;
      f.vy = 0; f.yOff = Math.max(0.03, srH * Math.sin(Math.PI * Math.pow(clamp((a.t - T0) / (T1 - T0), 0, 1), 0.85))); // (at most half a metre up)
      if (hit) return;
      const e = a.t < T0 + (T1 - T0) * 0.4 ? null : G.firstEnemyNear(f, 1.75, 80); if (!e) return; hit = true; /* (the thrust lands on the way, the leap still carries you up to them: it is there to close the gap. user, 2027-01-01) */ G.fx.thrust(f, 2.6, 0xffe0a0, true, 0); Sfx3(f, 'stab'); G.damage(f, e, srDmg, { kind: 'melee', knock: srK, bleed: { dps: pc('spear', 10), t: 10 } }); G.fx.burst(e.chest(), 0xfff2c0, 12, 5); G.shakeAt(f, 0.3);
    } }); leapTrack(f.act, T1, srDist + 1.5); return true; } });
ups('spear:Spear Rush',
  ['sp_deep', 'Open Vein', '🩸', 'The bleeding is 60% stronger.', { hit: (f, e) => e.addStatus('bleed', 10, { dps: pc('spear', 16), src: f, acc: 0 }) }],
  ['sp_deep2', 'Hunter', '🐾', '+25% damage to enemies below half health, and hitting one makes you 20% faster for 4 s.', { mul: (f, e) => (e.hp < e.maxHp * 0.5 ? 1.25 : 1), hit: (f, e) => { if (e.hp < e.maxHp * 0.5) haste(f, 1.2, 4); } }]);
art('spear:Rending Flurry', { cd: 14, desc: 'Three fast stabs, 70% damage each. With every stab you step forward to where you look. Every one opens the armor: 5% more damage taken for 10 s, 15% after all three.',
  use(f) {
    const n = up(f, 'sp_rup2') ? 4 : 3, ev = [];
    for (let i = 0; i < n; i++) ev.push({ at: 0.18 + i * 0.17, fn: () => {
      G.fx.slash(f, bladeR(f), 26, 0xffd0d0); Sfx3(f, 'stab', 0.8);
      G.melee(f, bladeR(f), 35, pc('spear', 70), { kind: 'melee', rend: 10, rendBy: 5 * (Math.min(i, 2) + 1) });
    } });
    f.startAct({ kind: 'ability', dur: 0.18 + n * 0.17 + 0.26, anim: 'pokes', moveMul: 0.25, lockFace: true, range: 3.8, events: ev, update(dt) { // (a step into every stab, toward where you look right then)
      const a = f.act, own = f.isPlayer || f.human; if (!a || a.t > ev[n - 1].at + 0.02) return; f.yaw += turnStep(wrapAngle((own ? f.aimYaw ?? f.faceYaw : f.faceYaw) - f.yaw), dt, own ? 20 : 3);
      const i = ev.findIndex(e => a.t < e.at + 0.02), s = ev[i].at - 0.13; if (a.t < s) return; if (!a.dash || a.dash.i !== i) { const stD = typeof SkillTune !== 'undefined' && a._st && SkillTune.has(a._st, 'step') ? SkillTune.m(a._st, 'spear:Rending Flurry', 'step') : 0.9; a.dash = { i, dist: stD, from: s, to: ev[i].at + 0.02, speed: stD / Math.max(0.05, ev[i].at + 0.02 - s) }; }
      const d = a.dash; d.dir = fwd(f.yaw); d.speed = G.targets(f).some(e => { const x = e.pos.x - f.pos.x, z = e.pos.z - f.pos.z, m = Math.hypot(x, z); return m < 1.35 && x * d.dir.x + z * d.dir.z > m * 0.5; }) ? 0 : d.dist / Math.max(0.05, d.to - d.from);
    } }); return true;
  } });
ups('spear:Rending Flurry',
  ['sp_rup', 'Light Hands', '🤸', 'You can roll out of it after the second stab.', { use: (f) => { if (f.act) f.act.cancelAt = 0.38; } }],
  ['sp_rup2', 'One More', '4️⃣', 'A fourth stab.', {}]);
art('spear:Pole Vault', { cd: 15, desc: 'Vault up to 6.5 m on the spear and kick the first enemy you reach: 75% damage and a 1.5 s stun. Nobody else is hit.',
  use(f) {
    let hit = false; const stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('spear:Pole Vault') : null, vVy = stC && SkillTune.has(stC, 'vy') ? stC.vy : 7.5, vDmg = stC && SkillTune.has(stC, 'dmg') ? stC.dmg : pc('spear', 75), vHit = stC && SkillTune.has(stC, 'hitAt') ? stC.hitAt : 0.26, vTo = stC && SkillTune.has(stC, 'dashTo') ? stC.dashTo : 0.56, vDist = stC && SkillTune.has(stC, 'dist') ? SkillTune.m(stC, 'spear:Pole Vault', 'dist') : 6.5; // (only the one the kick meets, no blow on the ground: user, 2026-12-25)
    f.startAct({ kind: 'ability', grit: true, dur: 0.8, anim: 'vault', moveMul: 0, lockFace: true, range: vDist + 0.5, dash: { dist: leapTo(f, vDist), from: 0.05, to: vTo }, events: [{ at: 0.06, fn: () => { f.vy = vVy; } }, { at: vTo + 0.02, fn: () => {} }], update() {
      const a = f.act; if (hit || !a || a.t < vHit || a.t > vTo + 0.1) return; const e = G.firstEnemyNear(f, 1.25, 100); if (!e) return; hit = true; a.dash.stopped = true;
      G.damage(f, e, vDmg, { stun: 1.5, kind: 'melee' }); Sfx3(f, 'kick'); G.fx.burst(e.chest(), 0xfff2c0, 10, 5); G.shakeAt(f, 0.25);
    } }); leapTrack(f.act, vTo, vDist + 1.3, vDist);
    return true;
  } });
ups('spear:Pole Vault',
  ['sp_keep', 'Keep Going', '🏃', 'If it hits, your other spear skills come back 30% sooner.', { hit: (f, e, o, c) => { if (oncePer(f, 'keep')) cut(f, 0.3, true, c.sk); } }],
  ['sp_keep2', 'Point First', '⚡', 'Your next hit deals 30% more damage.', { hit: (f) => f.addStatus('empower', 4, { mul: 1.3 }) }]);

// ================================================ Hatchet
art('hatchet:Bloodrage', { cd: 30, desc: 'Let the beast out: for 12 s you glow red and deal 20% more damage.',
  use(f) { f.addStatus('berserk', 12); G.fx.roarWave(f.pos, 3.2, 0xff2814); G.fx.burst(f.chest(), 0xff2a18, 26, 6); const sk = G.curSkill; G.later(0.20, () => { if (!f.alive) return; const was = G.curSkill; G.curSkill = sk; Sfx3(f, 'ironwill'); G.curSkill = was; }); return true; /* (the scream comes as the arms fly open, not with the breath before it) */ } });
ups('hatchet:Bloodrage',
  ['ha_feed', 'Off the Leash', '💨', 'You also run 20% faster, and slows and roots fall off you.', { use: (f) => { cleanse(f, ['slow', 'root']); haste(f, 1.2, 12); } }],
  ['ha_feed2', 'Thick Blood', '❤️', 'You heal 25 every second while it lasts.', { use: (f) => { for (let i = 1; i <= 12; i++) G.later(i, () => { if (f.alive && f.has('berserk')) G.heal(f, f, 25); }); } }]);
{
  const mill = SK['hatchet:Savage Leap'].use, wild = SK['hatchet:Whirling Fury'].use;
  art('hatchet:Savage Leap', { cd: 12, desc: 'Swing the axe round like a windmill, twice, pushing forward each time (5 m in all): 115% and 130% damage. Both hits stagger, the second also slows.',
    use: (f) => { const ok = mill(f); if (ok && f.act && f.act.sweeps) f.act.sweeps.forEach((s, i) => { s.dmg = pc('hatchet', i ? 130 : 115); }); return ok; } });
  art('hatchet:Whirling Fury', { cd: 15, desc: 'Four fast swipes in a row, left and right, where you look: 90% damage each. You keep moving, and can roll out at any time.',
    use: (f) => { const ok = wild(f); if (ok && f.act && f.act.sweeps) f.act.sweeps.forEach(s => { s.dmg = pc('hatchet', 90); }); return ok; } });
}
ups('hatchet:Savage Leap',
  ['ha_ham', 'Smell of Blood', '👃', '+20% damage to enemies below 30% health.', { mul: (f, e) => (e.hp < e.maxHp * 0.3 ? 1.2 : 1) }],
  ['ha_ham2', 'Cut the Tendon', '🦵', 'From behind it roots for 2 s.', { hit: (f, e, o, c) => { if (behind(c) && !e.has('defiant') && every(f, 'ham' + e.id, 5)) e.addStatus('root', 2); } }]);
ups('hatchet:Whirling Fury',
  ['ha_quick', 'Faster Still', '💨', 'Its hits make you 20% faster for 6 s.', { hit: (f) => haste(f, 1.2, 6) }],
  ['ha_last', 'One for the Road', '🪓', 'Press it again to end with a heavy chop (135 damage).', {}]);
art('hatchet:Hurl Axe', { cd: 15, desc: 'Throw your axe on the move: 150% damage, and the target takes 10% more damage for 10 s.',
  use(f) {
    f.startAct({ kind: 'ability', dur: 0.56, anim: 'throw', moveMul: 0.85, lockFace: true, range: 20, events: [{ at: 0.11, fn: () => {
      G.projectile(f, { speed: 38, dmg: pc('hatchet', 150), radius: 0.36, life: 2.4, cross: true, gravity: 2.8, color: 0xffc048, model: 'axeBig', opts: { kind: 'ranged', rend: 10, rendBy: 10 } }); Sfx3(f, 'javelin');
    } }] });
    return true;
  } });
ups('hatchet:Hurl Axe',
  ['ha_weak', 'Sore Spot', '🎯', '+25% damage against an enemy who already has a debuff.', { mul: (f, e) => (debuffs(e) ? 1.25 : 1) }],
  ['ha_weak2', 'Heavy Head', '🐌', 'It also slows by 30% for 3 s, and hitting an enemy with a debuff takes 2.5 s off its cooldown.', { hit: (f, e, o, c) => { slowed(e, 30, 3); if (c.debuffs) cutOne(f, c.sk, 2.5); } }]);
{
  const back = SK['hatchet:Parting Throw'], was = back.use;
  art('hatchet:Parting Throw', { cd: 15, desc: 'Jump back 5 m and throw an axe on the way: 130% damage, and the target is slowed by 20% for 3 s. Hold W to keep running forward and only throw.', use: was });
}
ups('hatchet:Parting Throw',
  ['ha_stay', 'Stay There', '✋', 'The slow is 45%.', { hit: (f, e) => slowed(e, 45, 3) }],
  ['ha_stay2', 'Gone', '💨', 'If it hits, you are 20% faster for 3 s and get 20 stamina back.', { hit: (f) => { haste(f, 1.2, 3); stamina(f, 20); } }]);
art('hatchet:Blight Throw', { cd: 15, desc: 'A small leap forward and a fouled axe out of the air: 150% damage. For 5 s the target heals 30% less and deals 10% less damage.' });
ups('hatchet:Blight Throw',
  ['ha_mias', 'Bad Air', '🌫️', 'Where it hits, a 3 m cloud hangs for 4 s: enemies inside take 20 damage a second, heal less and deal less damage.', { hit: (f, e) => { const p = e.pos.clone(); zone(f, p, 3, 4, 0x6faa3a, 0.5, () => { for (const x of G.enemiesOf(f)) if (d2(x.pos, p) < 3 && Phys.los(p, x.pos)) { x.addStatus('wither', 1.5); x.addStatus('weaken', 1.5); G.dot(f, x, 10, 'poison'); } }, 0.3); } }],
  ['ha_mias2', 'Deep Rot', '☣️', 'The sickness lasts 5 s longer.', { hit: (f, e) => { e.addStatus('wither', 10); e.addStatus('weaken', 10); } }]);

// ================================================ Greatsword (its skills stay as they are)
ups('gsword:Driving Cuts', null, ['gs_noq2', 'Find the Rhythm', '🥁', 'When the second cut lands, your other greatsword skills come back 20% sooner.', { hit: (f, e, o, c) => { const a = f.act; if (a && a.t > 0.32 && oncePer(f, 'noq')) cut(f, 0.2, true, c.sk); } }]);
ups('gsword:Upward Rend', null, ['gs_sky2', 'Light Feet', '💨', 'A hit makes you 20% faster for 4 s and gives 15 stamina back.', { hit: (f) => { haste(f, 1.2, 4); stamina(f, 15); } }]);
ups('gsword:Reaping Dash', null, ['gs_ada2', 'Long Cut', '🩸', 'Whoever the blade touches bleeds for 20 a second (5 s).', { hit: (f, e) => e.addStatus('bleed', 5, { dps: 20, src: f, acc: 0 }) }]);
ups('gsword:Steadfast Guard', null, ['gs_jag2', 'Patience', '⏳', 'Every hit you took while bracing takes 1.5 s off your other greatsword skills.', { hit: (f, e, o, c) => { if (oncePer(f, 'jag')) cut(f, 1.5 * Math.min(4, (f.st.brace && f.st.brace.n) || 0), false, c.sk); } }]);
ups('gsword:Impale', null, ['gs_rec2', 'Split Mail', '💔', 'Enemies hit take 10% more damage for 6 s.', { hit: (f, e) => rend(e, 10, 6) }]);
ups('gsword:Earthroar', null, ['gs_pur2', 'Hold the Hill', '🧱', 'For 5 s after it you take 20% less damage.', { use: (f) => then(f, () => armor(f, 20, 5)) }]);

// ================================================ Great axe
art('gaxe:Lunging Cleave', { cd: 20, desc: 'Run up to 8 m with the axe dragging over the ground behind you, then rip it up from low on the right to high on the left through everyone in front: 120% damage and a stagger.' });
ups('gaxe:Lunging Cleave',
  ['ax_trail', 'Run-up', '🏃', 'The farther you ran, the harder it hits: up to +40%.', { mul: (f) => 1 + 0.4 * clamp((f._ran || 0) / 7, 0, 1) }],
  ['ax_trail2', 'Hobble', '🐌', 'It slows by 40% for 3 s and makes enemies bleed for 15 a second (4 s).', { hit: (f, e) => { slowed(e, 40, 3); e.addStatus('bleed', 4, { dps: 15, src: f, acc: 0 }); } }]);
art('gaxe:Twin Spin', { cd: 28, desc: 'Spin like a top for 3 s with the axe held out while you steer where you go: eight blows, each hits everyone around you. You can roll out of it.',
  use: (f) => { // (user, 2027-01-01: "it needs to last longer for the animation, like 3 seconds ... pretty fast spinning like a bey blade"). Times here are real seconds
    const K = 'gaxe:Twin Spin', c = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg(K) : null, v = (id, d) => (c && c[id] != null ? c[id] : d), long = v('spinFor', 3), gap = v('gapR', 0.37), r = c && c.r != null ? SkillTune.m(c, K, 'r') : 2.3, dmg = v('dmg', 33), ev = [];
    for (let t = 0.24; t < long - 0.08; t += gap) ev.push({ at: realT(f, t), fn: () => { G.aoe(f, f.pos, r, dmg, { kind: 'melee', knock: 0.01 }); /* (the blows do not push people out of it) */ G.shakeAt(f, 0.10); } });
    G.fx.whirl(f, r, 0.04, long * slowOf(f.wid, 'ability'), BEY.turns(long), 0xff7a50);
    f.startAct({ kind: 'ability', grit: true, dur: realT(f, long + 0.28), anim: 'bey', moveMul: 1, free: true, lockFace: true, range: r, heft: 0, snds: ev.map(e => swingSnd(e.at, 'heavySwing')), events: ev }); return true;
  } });
ups('gaxe:Twin Spin', null, ['ax_turn2', 'Feed It', '♻️', 'Every hit takes 1 s off its cooldown.', { hit: (f, e, o, c) => cutOne(f, c.sk, 1) }]);
art("gaxe:Executioner's Chop", { cd: 25, desc: 'Jump high, up to 3.5 m forward, and slam the axe down on everyone within 2.2 m of where it lands: 200% damage.',
  use: (f) => jumpSlam(f, { dur: 0.98, up: [0.1, 9.2], fall: 0.48, at: 0.55, dist: 3.5, range: 5, grit: up(f, 'ax_mercy2'), hit: () => {
    const stC = typeof SkillTune !== 'undefined' ? SkillTune.forAct(f.act) : null, impF = stC && SkillTune.has(stC, 'impactFwd') ? SkillTune.m(stC, "gaxe:Executioner's Chop", 'impactFwd') : 1.4; const p = ahead(f, impF); G.fx.crack(p, 2.3, 0xff4030, 3.2, 1); G.fx.rocks(p, 0.4); G.fx.dust(p); if (typeof PowerSnd !== 'undefined' && PowerSnd.K) Sfx3(f, 'pw_gaLand', PowerSnd.K); else Sfx3(f, 'slam', 0.8); G.shakeAt(f, 0.4); G.aoe(f, p, 2.2, pc('gaxe', 200), { kind: 'melee', heavy: true });
  } }) });
ups("gaxe:Executioner's Chop",
  ['ax_mercy', 'No Mercy', '☠️', '+30% damage to enemies below half health.', { mul: (f, e) => (e.hp < e.maxHp * 0.5 ? 1.3 : 1) }],
  ['ax_mercy2', 'Never Mind Them', '🗿', 'Nothing can interrupt the jump, and hitting an enemy who is left below 30% health takes 8 s off its cooldown.', { hit: (f, e, o, c) => { if (e.hp < e.maxHp * 0.3) cutOne(f, c.sk, 8); } }]);
art('gaxe:Reaping Hook', { cd: 18, desc: 'One hand takes the axe by its end, throws it out 5.8 m along the ground, hooks everyone in front of you and hauls them in: 90% damage and a stagger. Jumping or blocking saves them from the drag.' });
ups('gaxe:Reaping Hook',
  ['ax_barb', 'Longer Chain', '📏', 'It reaches 8 m, and pulls them right to your feet.', {}],
  ['ax_barb2', 'Taste', '❤️', 'It heals you for 30% of its damage, and enemies hit take 10% more damage for 5 s.', { hit: (f, e, o, c) => { G.heal(f, f, c.dmg * 0.3); rend(e, 10, 5); } }]);
ups('gaxe:Vortex', null, ['ax_crush2', 'Heavy Air', '🥀', 'Whoever is caught in the burst deals 10% less damage and takes 10% more for 5 s.', { hit: (f, e) => { e.addStatus('weaken', 5); rend(e, 10, 5); } }]);
SK['gaxe:Vortex'].cd = 22; SK['gaxe:Vortex'].desc = 'A black hole forms at your feet and you slap it off the ground with the axe to where your crosshair meets the ground, up to 16 m away. Three seconds after it has opened it blows up. Until then everyone inside is slowed by 45%; a roll gets you out.';
art('gaxe:Undertow', { cd: 20, desc: 'One instant, violent spin that drags everyone within 2.4 m in to your feet: 110% damage.',
  use: (f) => { const stC = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('gaxe:Undertow') : null, rr = stC && SkillTune.has(stC, 'r') ? SkillTune.m(stC, 'gaxe:Undertow', 'r') : 2.4, pr = Math.max(rr + 0.5, stC && SkillTune.has(stC, 'pullR') ? SkillTune.m(stC, 'gaxe:Undertow', 'pullR') : 0), nr = stC && SkillTune.has(stC, 'near') ? SkillTune.m(stC, 'gaxe:Undertow', 'near') : 1; /* (whoever it hits is pulled, and right up to you: with a wider spin the pull had stayed short. user, 2027-01-01) */ G.fx.maelstrom(f, rr); return abNova(f, { r: rr, dmg: pc('gaxe', 110), at: 0.08, dur: 0.34, anim: 'axSpin', color: 0xd8181c, sound: 'heavySwing', opts: { slow: { mul: 0.7, t: 2 } }, after: () => reelIn(f, pr, nr) }); } });
ups('gaxe:Undertow', null, ['ax_deep2', 'Drink', '❤️', 'You heal 50 for every enemy it drags in.', { hit: (f) => G.heal(f, f, 50) }]);

// ================================================ War hammer
art('hammer:Sunder', { cd: 12, desc: 'A full swing into the ribs: 140% damage and a stagger. The target takes 10% more damage for 6 s.',
  use: (f) => abSwing(f, { anim: 'sweep', wind: 0.32, dur: 0.86, range: 3.2, arc: 110, lunge: 1.8, dmg: pc('hammer', 140), grit: true, sound: 'heavySwing', opts: { stagger: true }, onHit: (e) => { G.fx.shards(e.chest(), f.yaw); if (!up(f, 'hm_split')) rend(e, 10, 6); } }) });
ups('hammer:Sunder',
  ['hm_split', 'Broken Plates', '💔', 'It is 20% more damage for 10 s instead.', { hit: (f, e) => rend(e, 20, 10) }],
  ['hm_split2', 'First Word', '🥇', '+25% damage to enemies above 90% health.', { mul: (f, e) => (e.hp > e.maxHp * 0.9 ? 1.25 : 1) }]);
art('hammer:Gavel Fall', { cd: 22, desc: 'The heaviest blow there is: a long wind-up, then 170% damage straight down in front of you. It follows the camera until it lands.',
  use: (f) => abSwing(f, { anim: 'chop', wind: 0.52, dur: 1.12, range: 3.4, arc: 80, wide: [0.2, 0.2], lunge: 2.4, dmg: pc('hammer', 170), grit: true, follow: {}, sound: 'heavySwing', opts: { heavy: true, stagger: true }, after: () => { const p = ahead(f, 2); G.fx.crack(p, 2.3, 0xffd36b, 3.4, 1.1); G.fx.dust(p); G.fx.rocks(p, 0.5); Sfx3(f, 'slam'); G.shakeAt(f, 0.45); } }) });
ups('hammer:Gavel Fall',
  ['hm_judge', 'Final Say', '⚖️', '+20% damage to enemies below 30% health, and to anyone stunned or on the ground.', { mul: (f, e) => (e.hp < e.maxHp * 0.3 || e.has('stun') || e.has('down') ? 1.2 : 1) }],
  ['hm_judge2', 'Next Case', '💨', 'A hit makes you 30% faster for 3 s and takes 25 stamina from the enemy.', { hit: (f, e) => { haste(f, 1.3, 3); stamina(e, -25); } }]);
{
  const ram = (f) => {
    const r = up(f, 'hm_roll2') ? 3.4 : 2.4;
    f.startAct({ kind: 'ability', grit: true, dur: 0.88, anim: 'chop', moveMul: 0.1, lockFace: true, range: 3.8, dash: { dist: 1.8, from: 0.06, to: 0.34 }, guide: { to: 0.34 }, snds: [swingSnd(0.36, 'heavySwing')], events: [{ at: 0.36, fn: () => {
      const stC = typeof SkillTune !== 'undefined' ? SkillTune.forAct(f.act) : null, impF = stC && SkillTune.has(stC, 'impactFwd') ? SkillTune.m(stC, 'hammer:Rampage', 'impactFwd') : 1.6; const p = ahead(f, impF); G.fx.crack(p, r, 0xffa040, 3.2, 1); G.fx.ring(p, r, 0xffb060); G.fx.rocks(p, 0.5); G.fx.dust(p); Sfx3(f, 'slam'); G.shakeAt(f, 0.4); G.aoe(f, p, r, pc('hammer', 125), { kind: 'melee', heavy: true, stun: 1, knockdown: true });
    } }] });
    return true;
  };
  art('hammer:Rampage', { cd: 15, desc: 'Step in and drive the hammer into the ground at their feet: 125% damage, and everyone within 2.4 m of the blow is knocked down for 1 s.', use: ram });
}
ups('hammer:Rampage',
  ['hm_roll', 'Dust Yourself Off', '🧱', 'If it hits you take 20% less damage for 7 s.', { hit: (f) => armor(f, 20, 7) }],
  ['hm_roll2', 'Bigger Crater', '⭕', 'It reaches 1 m farther to every side.', {}]);
art('hammer:Earthshaker', { cd: 20, desc: 'Jump up, turn the hammer over so its head points down, and ram it into the ground right under you: 80% damage to everyone within 4 m, and a 1.5 s stun.',
  use: (f) => jumpSlam(f, { dur: 0.96, up: [0.08, 7.5], fall: 0.44, at: 0.5, moveMul: 0.4, range: 4, hit: () => { G.fx.quake(f.pos.clone(), 4.2); { const p = ahead(f, 0.45); G.fx.crack(p, 2.6, 0xffa040, 3.2, 1); G.fx.rocks(p, 0.6); G.fx.dust(p); } Sfx3(f, 'slam', 1.2); G.shakeAt(f, 0.85); G.aoe(f, f.pos, 4.2, pc('hammer', 80), { stun: 1.5, kind: 'melee' }); } }) });
ups('hammer:Earthshaker', null, ['hm_after2', 'Soft Knees', '🥀', 'Everyone hit deals 10% less damage and is slowed by 20% for 6 s.', { hit: (f, e) => { e.addStatus('weaken', 6); slowed(e, 20, 6); } }]);
art('hammer:Whirlwind Smash', { cd: 15, desc: 'One wide swing across everything in front of you: 115% damage, and everyone it hits is thrown 4 m back.',
  use: (f) => abSwing(f, { anim: 'sweep', wind: 0.32, dur: 0.9, range: 3.5, arc: 200, lunge: 0.8, dmg: pc('hammer', 115), grit: true, follow: {}, sound: 'heavySwing', opts: Object.assign({ knock: 7, heavy: true, stagger: true }, up(f, 'hm_clear2') ? { stun: 0.9, knockdown: true } : {}) }) });
ups('hammer:Whirlwind Smash',
  ['hm_clear', 'Elbow Room', '🌬️', 'Gives 20 stamina for every enemy hit, and slows them by 35% for 3 s.', { hit: (f, e) => { stamina(f, 20); slowed(e, 35, 3); } }],
  ['hm_clear2', 'Down You Go', '💫', 'It also knocks them down for 0.9 s.', {}]);
art('hammer:Fault Line', { cd: 22, desc: 'Hit the ground and it goes off three times in wide circles, 2, 7 and 11 m out, each one bigger. They run under walls. 110% damage and a stagger; everybody is hit once.' });
RUIN.forEach(r => { r[2] = pc('hammer', 110); });
ups('hammer:Fault Line',
  ['hm_fault', 'Buried', '⛰️', 'Rock closes around the feet: it also roots for 1 s.', { hit: (f, e) => { if (!e.has('defiant')) e.addStatus('root', 1); } }],
  ['hm_fault2', 'Wide Crack', '⏳', 'Every enemy hit takes 10% off its cooldown and deals 10% less damage for 5 s.', { hit: (f, e, o, c) => { cutOne(f, c.sk, c.sk.cd * 0.1); e.addStatus('weaken', 5); } }]);

// ================================================ Musket
art('musket:Overcharge', { cd: 13, desc: 'Pack in extra powder: your next shot deals 50% more. An empty gun still has to be loaded first. The cooldown starts when you fire it; until then you can switch to your other round.' });
ups('musket:Overcharge',
  ['mu_open', 'Opening Shot', '🥇', 'Another +10% to enemies above 85% health.', { any: true, mul: (f, e, o) => (o.over && e.hp > e.maxHp * 0.85 ? 1.1 : 1) }],
  ['mu_open2', 'Proud of It', '💪', 'If it hits you deal 10% more damage for 5 s. A headshot also takes 15% off its cooldown.', { any: true, hit: (f, e, o) => { if (!o.over) return; might(f, 1.1, 5); if (o.head) cutOne(f, SK['musket:Overcharge'], SK['musket:Overcharge'].cd * 0.15); } }]);
art('musket:Ember Load', { cd: 15, desc: 'Load a burning round: your next shot sets the target on fire (20 damage a second for 9 s). An empty gun still has to be loaded first. The cooldown starts when you fire it; until then you can switch to your other round.' });
ups('musket:Ember Load', null, ['mu_kin2', 'Choke', '🥵', 'The burning enemy also deals 10% less damage and heals 30% less for 6 s.', { any: true, hit: (f, e, o) => { if (o.burn) { e.addStatus('weaken', 6); e.addStatus('wither', 6); } } }]);
ups('musket:Deadeye', null, ['mu_mark2', 'Dug In', '🧱', 'While you kneel you take 25% less damage and hits do not make you flinch.', { use: (f) => { armor(f, 25, 5); steady(f, 5); } }]);
art('musket:Snare Trap', { cd: 20, desc: 'Throw a steel trap. It snaps shut on an enemy it hits in the air (rooted 1.5 s), or lies open where it lands until somebody steps in it (rooted 3 s).' }); // (TRAP.root: musket.js)
ups('musket:Snare Trap', ['mu_scent', 'Twin Traps', '🐺', 'You carry two traps, and two can lie open at once.', {}], ['mu_scent2', 'Easy Prey', '🎯', 'Whoever is caught takes 20% more damage for 3 s.', { hit: (f, e) => rend(e, 20, 3) }]);
art('musket:Clinger Bomb', { cd: 14, desc: 'Lob a bomb that sticks to whatever it touches, enemies too, and blows up 2 s later: 235% damage within 3 m.',
  use: (f) => { const T = realT(f, 0.5); return abShoot(f, { anim: 'tossBomb', at: T * 0.5, dur: T, stuck: true, moveMul: 0.6, sound: 'swing', range: 14, p: { speed: 19, dmg: 10, radius: 0.35, life: 1.6, gravity: 13, lift: 0.18, color: 0xff9040, scale: 1, model: 'bomb', stick: 2, explode: { r: up(f, 'mu_tar2') ? 4 : 3, dmg: pc('musket', 235), opts: { kind: 'ranged', unblockable: true } }, opts: { kind: 'ranged' } } }); } });
ups('musket:Clinger Bomb', ['mu_tar', 'Tar', '🐌', 'It slows everyone it hits by 30% for 3 s.', { hit: (f, e) => slowed(e, 30, 3) }], ['mu_tar2', 'More Powder', '⭕', 'The blast reaches 4 m.', {}]);
art('musket:Repelling Shot', { cd: 18, desc: 'Plant your feet for a quarter of a second, then fire one huge charge: 150% damage, it staggers the target and throws it 5 m back. Hits do not make you flinch while you brace.' });
ups('musket:Repelling Shot', ['mu_wind', 'Winded', '🐌', 'The target is slowed by 30% for 4 s and loses 30 stamina.', { hit: (f, e) => { stamina(e, -30); e.staminaDelay = 1.2; slowed(e, 30, 4); } }], ['mu_wind2', 'Break Away', '💨', 'You run 25% faster for 4 s.', { use: (f) => then(f, () => haste(f, 1.25, 4)) }]);

// ================================================ Fire staff
art('fire:Flame Geyser', { cd: 12, desc: 'After a short warning, flames erupt at the target spot: 170% damage, and everyone there is thrown into the air and staggered. Hold the key to see where, let go to cast.',
  use(f) {
    const p = f.getAimGround(18);
    f.startAct({ kind: 'ability', dur: 0.6, anim: 'cast2', moveMul: 0.3, lockFace: true, range: 18, events: [{ at: 0.2, fn: () => {
      G.fx.telegraph(p, GEYSER_R, 0.6, 0xff6a00);
      G.later(0.6, () => { G.fx.pillar(p, GEYSER_R / 2.6); Sfx3At(p, 'geyser'); G.aoe(f, p, GEYSER_R, pc('fire', 170), { stagger: true, launch: 0.8, knockUp: 7, kind: 'magic', unblockable: true }); });
    } }] });
    return true;
  } });
ups('fire:Flame Geyser', ['fi_mat', 'Fresh Target', '🥇', '+30% damage to enemies above 85% health.', { mul: (f, e) => (e.hp > e.maxHp * 0.85 ? 1.3 : 1) }], ['fi_mat2', 'Fed Fire', '💧', '+15% damage to burning enemies, and 10 mana back for every enemy hit.', { mul: (f, e) => (e.has('burn') ? 1.15 : 1), hit: (f) => mana(f, 10) }]);
ups('fire:Falling Embers', ['fi_det', 'Calm Hands', '🗿', 'You cannot be interrupted while casting it, and enemies inside heal 30% less.', { use: (f) => { if (f.act) f.act.grit = true; }, hit: (f, e) => e.addStatus('wither', 1.5) }], ['fi_det2', 'Fallout', '🐌', 'Enemies inside are slowed by 20%.', { hit: (f, e) => slowed(e, 20, 1) }]);
art('fire:Cinder Comet', { cd: 15, desc: 'Hurl a huge fireball that sinks a little as it flies: 140% damage to everyone within 4 m of where it bursts, and the ground there burns for 6 s.',
  use(f) {
    f.startAct({ kind: 'ability', dur: 0.8, anim: 'cast2', moveMul: 0.2, lockFace: true, range: 25, events: [{ at: 0.34, fn: () => {
      const t = up(f, 'fi_cat') ? 9 : 6; let lit = false;
      G.projectile(f, { speed: 22, dmg: 20, radius: 0.75, life: 1.8, cross: true, gravity: 2.2, color: 0xff3a00, model: 'fireball', scale: 2.8, explode: { r: 4, dmg: pc('fire', 140), opts: { burn: { dps: 20, t: 3 }, kind: 'magic' } }, opts: { kind: 'magic' }, onEnd: (at) => { if (!lit) { lit = true; G.firePatch(f, at, 3, t, 34); } } }); Sfx3(f, 'meteorCast');
    } }] });
    return true;
  } });
ups('fire:Cinder Comet', ['fi_cat', 'Slow Burn', '⏱️', 'The ground burns for 9 s.', {}], ['fi_cat2', 'Well Aimed', '🫴', 'When it hits you get 15 mana back and 10% off your fire cooldowns.', { hit: (f) => { if (every(f, 'cat', 1)) { mana(f, 15); cut(f, 0.1, true); } } }]);
{
  const wave = (f, dmg, r = 3.8) => { G.fx.ring(f.pos, r, 0xff6a1a); G.fx.fireRing(f.pos, r); Sfx3(f, 'boom'); G.shakeAt(f, 0.25); G.aoe(f, f.pos, r, dmg, { knock: 4, stagger: true, burn: { dps: 20, t: 4 }, kind: 'magic' }); };
  art('fire:Combustion Wave', { cd: 14, desc: 'Erupt in flame: 130% damage to everyone within 3.8 m. They burn and are thrown back 3 m.',
    use: (f) => { const two = up(f, 'fi_scr2'), ev = [{ at: 0.24, fn: () => wave(f, pc('fire', 130)) }]; if (two) ev.push({ at: 0.56, fn: () => wave(f, pc('fire', 65), 5.6) }); f.startAct({ kind: 'ability', grit: true, dur: two ? 0.86 : 0.66, anim: 'cast2', moveMul: 0.3, lockFace: true, range: 3.8, events: ev }); return true; } });
}
ups('fire:Combustion Wave', ['fi_scr', 'Smoke in Their Eyes', '🥵', 'Enemies hit deal 10% less damage for 5 s.', { hit: (f, e) => e.addStatus('weaken', 5) }], ['fi_scr2', 'Backfire', '🔁', 'A second, weaker wave (65%) follows at once and rolls out to 5.6 m, over the ones the first threw back.', {}]);
SK['fire:Ember Dash'].cd = 18;
ups('fire:Ember Dash', null, ['fi_heat2', 'Dry Wood', '💨', 'You shake off slows and roots, and run 20% faster for 4 s after it.', { use: (f) => { cleanse(f, ['slow', 'root']); G.later(1.2, () => { if (f.alive) haste(f, 1.2, 4); }); } }]);
art('fire:Flamethrower', { cd: 10, mana: 10, desc: 'Pour fire out in front of you for as long as your mana lasts (18 a second): 80% damage a second to everyone within 6.5 m, and it burns. You can walk and turn while it burns. Press again, roll or use something else to stop.' });
ups('fire:Flamethrower', ['fi_thr', 'White Heat', '☀️', '+25% damage.', { mul: () => 1.25 }], ['fi_thr2', 'Long Tongue', '📏', 'It reaches 8.5 m.', {}]);

// ================================================ Ice gauntlet
ups('ice:Rime Path', null, ['ic_spk2', 'Straight Up', '♻️', 'If the spike hits, your other ice skills come back 15% sooner.', { hit: (f, e, o, c) => { if (o.knockUp && oncePer(f, 'spk')) cut(f, 0.15, true, c.sk); } }]);
SK['ice:Blizzard Field'].cd = 20;
ups('ice:Blizzard Field', null, ['ic_pun2', 'Numb', '🥀', 'Enemies inside deal 10% less damage and heal 30% less.', { hit: (f, e) => { e.addStatus('weaken', 1.2); e.addStatus('wither', 1.2); } }]);
SK['ice:Shard Volley'].cd = 18;
ups('ice:Shard Volley', null, ['ic_ref2', 'Long Fall', '⏱️', 'The wall stands for 6.5 s.', {}]);
art('ice:Frost Totem', { cd: 20, desc: 'Raise a totem for 15 s that shoots ice at the nearest enemy within 16 m: 50% damage a shot, and it slows. Enemies can break it with 3 to 4 hits.' });
ups('ice:Frost Totem', null, ['ic_gre2', 'Deep Cold', '🐌', 'Its shots slow by 40% instead of 25%.', {}]);
SK['ice:Frozen Shell'].cd = 26;
ups('ice:Frozen Shell', ['ic_tomb', 'Thaw', '🧊', 'It clears every debuff, and you take 25% less damage for 3 s after it.', { use: (f) => { cleanse(f, DEBUFFS); armor(f, 25, 6); } }], ['ic_tomb2', 'Still Water', '💚', 'You heal 40 every second inside.', { use: (f) => { for (let i = 1; i <= 3; i++) G.later(i - 0.1, () => { if (f.alive && f.has('tomb')) G.heal(f, f, 40); }); } }]);
art('ice:Hoarfrost Burst', { cd: 15, mana: 10, ai: { min: 0, max: 4.2 }, use: (f) => flameStart(f, GALE), follow: { early: true, wait: FLAMES.wait, name: 'Stop', icon: '✋', win: FLAMES.dur, max: -1, hold: () => false, use: () => { } },
  desc: 'Pour freezing wind out in front of you for as long as your mana lasts (18 a second): it drives everyone within 7.5 m back, hardest right in front of you, and deals 40% damage a second. You can walk and turn. Press again, roll or use something else to stop.' });
ups('ice:Hoarfrost Burst', ['ic_fri', 'Thin Ice', '💔', 'Enemies hit take 10% more damage and are slowed by 35% for 4 s.', { hit: (f, e) => { rend(e, 10, 4); slowed(e, 35, 4); } }], ['ic_fri2', 'Skate Away', '⛸️', 'You run 25% faster for 3 s.', { use: (f) => then(f, () => haste(f, 1.25, 3)) }]);

// ================================================ Void gauntlet
ups('void:Rift Blade', ['vo_lee', 'Hard Edge', '🔰', 'Its cuts open armor: 5% more damage taken for 6 s. Drawing it gives 20% less damage taken for 4 s.', { any: true, use: (f) => armor(f, 20, 4), hit: (f, e, o, c) => { if (f.has('voidblade') && !c.sk && o.kind === 'melee') rend(e, 5, 6); } }], ['vo_lee2', 'Thirsty Edge', '🩸', 'Every cut gives you 5 mana.', { any: true, hit: (f, e, o, c) => { if (f.has('voidblade') && !c.sk && o.kind === 'melee') mana(f, 5); } }]);
SK['void:Rift Ground'].cd = 20;
ups('void:Rift Ground', ['vo_wit', 'Dead Ground', '🥀', 'Enemies in the rift deal 10% less damage and heal 30% less.', { hit: (f, e) => { e.addStatus('weaken', 1.5); e.addStatus('wither', 1.5); } }], ['vo_wit2', 'Home', '💧', 'You get 5 mana every second while you stand in it.', { use: (f) => { const p = f.pos.clone(); for (let i = 1; i <= 6; i++) G.later(i, () => { if (f.alive && d2(f.pos, p) < RIFT_R) mana(f, 5); }); } }]);
SK['void:Rift Scream'].cd = 20;
ups('void:Rift Scream', ['vo_ech', 'Cold Fear', '🥶', 'The root lasts 1 s longer on enemies below half health.', { hit: (f, e) => { const s = e.st.root; if (s && s.t > 0 && e.hp < e.maxHp * 0.5) { s.t += 1; s.max = s.t; } } }], ['vo_ech2', 'Out of Breath', '🔋', 'You get 25 stamina for every enemy hit.', { hit: (f) => stamina(f, 25) }]);
ups('void:Withering Orb', null, ['vo_det2', 'Clean Water', '✨', 'Your team also loses burns, bleeds, poison and slows in the pool.', {}]);
ups('void:Siphon Tether', null, ['vo_shk2', 'Tight Leash', '💔', 'The enemy on the line takes 10% more damage for 5 s.', { hit: (f, e) => rend(e, 10, 5) }]);
ups('void:Open Wound', null, ['vo_over2', 'It Will Not Close', '☣️', 'The enemy heals 30% less while the wound is open.', { hit: (f, e) => e.addStatus('wither', 8) }]);

// ================================================ life staff (what they do: lifestaff.js)
ups('life:Mending Light', ['li_share', 'Share the Light', '🫶', 'If the one you heal is still below 60%, the most hurt teammate within 7 m of them heals 85, too.', {}], ['li_touch', 'Light Touch', '🪶', 'It also takes slows, burns, bleeds and poison away.', {}]);
ups('life:Hallowed Ring', ['li_soil', 'Good Soil', '🔋', 'Everybody of yours inside gets 10 stamina back every second.', {}], ['li_stand', 'Stand Your Ground', '🧱', 'Everybody of yours inside takes 10% less damage.', {}]);
ups('life:Dawnburst', ['li_day', 'Make Room', '🌬️', 'Enemies within 5 m are pushed back.', {}], ['li_again', 'It Was Needed', '♻️', 'Every teammate below half health it reaches takes 2.5 s off your other life staff cooldowns.', {}]);
ups('life:Warding Orb', ['li_thick', 'Thick Light', '🛡️', 'The ward on a teammate lasts 7 s.', {}], ['li_both', 'Give and Take', '🤝', 'Whoever it hits, you take 20% less damage for 3 s, too.', {}]);
ups('life:Lantern', ['li_bright', 'Bright Flame', '🔆', 'It reaches 5.2 m.', {}], ['li_walk', 'Light the Way', '👣', 'You and your teammates near it run 12% faster.', {}]);
ups('life:Lifeline', ['li_bond', 'Strong Bond', '🔗', 'It lasts 6 s.', {}], ['li_breath', 'Breathe Together', '🫁', 'While it holds you both get 16 stamina back every second.', {}]);

// ================================================ our own names for passives and capstones (they were hidden until now)
for (const [w, id, name] of [['sns', 'sn_opp', 'Easy Mark'], ['sns', 'sn_conf', 'Unhurt'], ['sns', 'sn_emp', 'Wind It Up'], ['sns', 'sn_lead', 'On Me!'], ['sns', 'sn_grip', 'Strong Arm'], ['sns', 'sn_cnt', 'My Turn'], ['sns', 'sn_rec', 'Good Blood'], ['sns', 'sn_wall', 'Moving Wall'],
  ['spear', 'sp_arm', 'Keep Your Distance'], ['spear', 'sp_ref', 'Long Swing'], ['spear', 'sp_prey', 'While They Lie There'], ['spear', 'sp_res', 'Deep Lungs'], ['spear', 'sp_jab', 'Busy Point'], ['spear', 'sp_scent', 'Red Trail'], ['spear', 'sp_amb', 'Roll and Strike'], ['spear', 'sp_expl', 'Every Crack'],
  ['hatchet', 'ha_odds', 'More of Them'], ['hatchet', 'ha_desp', 'Back to the Wall'], ['hatchet', 'ha_defy', 'Not Today'], ['hatchet', 'ha_ling', 'Bad Splinters'], ['musket', 'mu_call', 'Hold Your Breath'], ['musket', 'mu_far', 'Far Away'], ['musket', 'mu_ryt', 'On a Roll'], ['musket', 'mu_roll', 'Rolling Reload'], ['musket', 'mu_hus', 'Quick Heels'], ['musket', 'mu_kick', 'Sitting Duck'], ['musket', 'mu_let', 'Dirty Tricks'],
  ['void', 'vo_prox', 'Too Close'], ['void', 'vo_call', 'Gathered Dark'], ['void', 'vo_thi', 'Mana Thief'], ['void', 'vo_ext', 'It Lingers'], ['void', 'vo_mend', 'Healing Roll'], ['void', 'vo_gli', 'Fourth Door'],
  ['fire', 'fi_foc', 'Warm Hands'], ['fire', 'fi_rest', 'Quick Kindling'], ['fire', 'fi_clr', 'Full Jug'], ['fire', 'fi_rune', 'Ember Rune'], ['fire', 'fi_pyr', 'Fan the Flames'], ['fire', 'fi_spd', 'Hot Feet'], ['fire', 'fi_smo', 'Pile It On'], ['fire', 'fi_back', 'Blow It Up'],
  ['ice', 'ic_reach', 'Close Cold'], ['ice', 'ic_gath', 'Meltwater'], ['ice', 'ic_crit', 'Brittle'], ['ice', 'ic_ult', 'To the Bone'], ['ice', 'ic_quick', 'Sliding Start'], ['ice', 'ic_touch', 'Cold Skin'], ['ice', 'ic_def', 'Ice Coat'], ['ice', 'ic_heavy', 'Frozen Boots'],
  ['gaxe', 'ax_scent', 'Chase'], ['gaxe', 'ax_frenzy', 'Keep Swinging'], ['gaxe', 'ax_feast', 'Big Appetite'], ['gaxe', 'ax_close', 'In Their Face'], ['gaxe', 'ax_crowd', 'Hard Worker'], ['gaxe', 'ax_eye', 'Calm Middle'],
  ['hammer', 'hm_heavy', 'Big Arms'], ['hammer', 'hm_reb', 'Swing Back'], ['hammer', 'hm_mass', 'Solid'], ['hammer', 'hm_jug', 'Rolling Boulder'], ['hammer', 'hm_crowd', 'Many Heads'], ['hammer', 'hm_epi', 'Ground Zero']]) said(w, id, name);
for (const w in TREES) for (const n of TREES[w].nodes) n.d = n.d.replace(/heal(s?) 40% less/g, 'heal$1 30% less').replace(/cuts healing on enemies inside by 40%/g, 'cuts healing on enemies inside by 30%');
for (const [w, id, name] of [['hatchet', 'ha_fin', 'Last Swing'], ['void', 'vo_over', 'Spilled Life'], ['void', 'vo_det', 'Rotten Core'], ['void', 'vo_shk', 'Short Chain'], ['void', 'vo_pact', 'Full Well'], ['ice', 'ic_pun', 'Hard Weather'], ['ice', 'ic_ref', 'Cold Focus'], ['ice', 'ic_spk', 'Tall Spike'], ['ice', 'ic_gre', 'Bigger Ice'],
  ['gaxe', 'ax_crush', 'Dead Weight'], ['gsword', 'gs_noq', 'No Rest'], ['gsword', 'gs_pur', 'Shake It Off'], ['gsword', 'gs_jag', 'Thorns'], ['gsword', 'gs_ada', 'Read the Fight'], ['gsword', 'gs_last', 'Cornered']]) said(w, id, name);
Object.assign(TREES.spear, { names: ['Reach', 'Piercer'] }); Object.assign(TREES.musket, { names: ['Deadshot', 'Hunter'] }); Object.assign(TREES.void, { names: ['Ruin', 'Rot'] }); Object.assign(TREES.ice, { names: ['Storm', 'Shaper'] });
Object.assign(TREES.gaxe, { names: ['Harvest', 'Grinder'] }); Object.assign(TREES.hammer, { names: ['Avalanche', 'Earthquake'] });
