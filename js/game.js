'use strict';
// Papaya Arena: main loop, combat rules, rounds, camera, input and HUD.
const G = {
  fighters: [], projectiles: [], hazards: [], timers: [], state: 'menu', prevState: null, time: 0,
  scores: [0, 0], round: 1, roundId: 0, roundTime: 0, stateT: 0, diff: 'normal', playerWeapons: ['gsword', 'hatchet'], teamSize: 3,
  camYaw: Math.PI, camPitch: 0.22, camDist: 4.8, camD: 4.8, zoomT: 0, shake: 0, player: null, playerTarget: null, specIdx: 0, hitStop: 0,
  ROUND_LEN: 150, WIN_ROUNDS: 3, sens: 1, fov: 70, loadout: {}
};
let renderer, scene, camera;
const $ = (id) => document.getElementById(id);

// 3D sound at a fighter / at a spot (the panner does distance and direction)
function Sfx3(f, name, vol) { Sfx3At(f.pos, name, vol); }
function Sfx3At(p, name, vol) { if (camera) Sfx.play(skillSound(name), vol ?? 1, p); } // (a skill has its own sound: skillfx.js)

// settings remembered in this browser
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem('emberfall.settings') || '{}');
    if (s.sens) G.sens = s.sens; if (s.fov) G.fov = s.fov; if (Number.isFinite(s.cam) && s.cam !== 5.8) G.camDist = clamp(s.cam, ...CAM_ZOOM); if (s.vol != null) Sfx.volume = s.vol; if (Number.isFinite(s.bass)) Sfx.bass = clamp(s.bass, -12, 6); if (s.spk) Sfx.spk = s.spk; if (s.music != null) Music.volume = s.music; if (Number.isFinite(s.crowd)) Crowd.volume = clamp(s.crowd, 0, 2); if (s.gfx) Perf.set(s.gfx);
    const ob = (x) => (x && typeof x === 'object' ? x : {}), full = { loadout: ob(s.loadout), treeSeen: ob(s.treeSeen) };
    if (FOCUS.on) { G.fullBuild = full; const b = ob(s.focusBuild || JSON.parse(JSON.stringify(full))); G.loadout = ob(b.loadout); G.treeSeen = ob(b.treeSeen); } else { G.loadout = full.loadout; G.treeSeen = full.treeSeen; } // (the full builds wait untouched until everything comes back)
    if (!FOCUS.on && s.focusBuild) G.focusBuild = s.focusBuild;
    if (s.weapons && s.weapons.length === 2 && s.weapons.every(w => WEAPONS[w] && (!FOCUS.on || FOCUS.more || FOCUS.weapons.includes(w)))) G.playerWeapons = s.weapons;
    if (s.name) Net.name = String(s.name).slice(0, 16); if (s.hideIp === false) Net.hideIp = false;
    if (s.diff) G.diff = s.diff; if (s.teamSize != null) G.teamSize = s.teamSize; if (s.map === 'crags' || s.map === 'shrine') G.mapPick = s.map;
  } catch (e) { }
}
function saveSettings() {
  Net.gearChanged();
  try { localStorage.setItem('emberfall.settings', JSON.stringify({ name: Net.name, hideIp: Net.hideIp, ...(FOCUS.on ? { ...G.fullBuild, focusBuild: { loadout: G.loadout, treeSeen: G.treeSeen } } : { loadout: G.loadout, treeSeen: G.treeSeen, focusBuild: G.focusBuild }), sens: G.sens, fov: G.fov, cam: Math.round(G.camDist * 100) / 100, vol: Sfx.volume, bass: Sfx.bass, spk: Sfx.spk, music: Music.volume, crowd: Crowd.volume, gfx: Perf.mode, look: G.look || (Gfx.real ? 'real' : 'paint'), weapons: G.playerWeapons, diff: G.diff, teamSize: G.teamSize, map: G.mapPick })); } catch (e) { }
}

// ================= combat API (used by weapons.js) =================
G.curSkill = null; // the skill whose hit, shot or timer is running right now (so its upgrades know it is theirs)
G.later = (delay, fn) => { const sk = G.curSkill; G.timers.push({ t: G.time + delay, fn: sk ? () => { G.curSkill = sk; fn(); G.curSkill = null; } : fn, round: G.roundId }); };
G.enemiesOf = (f) => G.fighters.filter(e => e.alive && e.team !== f.team);
G.pylons = (f) => G.hazards.filter(h => h.pylon && h.team !== f.team && h.alive);
// Blows on Frozen Shell land on the ice. When it gives way you stand in the open, and it does not burst.
function hurtShell(src, tgt, amt, o) {
  const s = tgt.st.tomb, d = Math.max(1, Math.round(amt * (src.dmgMul || 1))), at = tgt.chest(); s.hp = Math.max(0, s.hp - d); s.n = Math.ceil(s.hp / SHELL_HP * 100);
  G.float(tgt, String(d), 'blocked', src); G.fx.burst(at, 0xbfe8ff, 8, 4); if (!o.quiet) Sfx3(tgt, s.hp > 0 ? 'pylonHit' : 'pylonBreak', 0.8); if (src === G.player) { G.hitmarker((o.kind === 'ranged' || o.kind === 'magic' ? HIT.FAR : 0) | HIT.SHIELD, tgt); G.playerTarget = tgt; G.playerTargetT = G.time; }
  if (s.hp <= 0) { delete tgt.st.tomb; for (const k of ['q', 'r', 'f']) delete tgt.st['fu_' + k]; if (tgt.act && tgt.act.kind === 'stance') tgt.act = null; G.float(tgt, 'ICE BROKEN', 'crit'); G.fx.burst(at, 0xffffff, 22, 6); }
  return false; // (none of the blow's other effects get through)
}
G.targets = (f) => G.enemiesOf(f).concat(G.pylons(f)); // everything an attack can hit
G.shakeAt = (f, amt) => { if (f && f.act && f.act._st && typeof SkillTune !== 'undefined' && SkillTune.has(f.act._st, 'shakeMul')) amt *= f.act._st.shakeMul / 100; if (camera && camera.position.distanceTo(f.pos) < 12) G.shake = Math.min(1, G.shake + amt); };

G.onAttackStart = (f, act) => {
  for (const e of G.fighters) {
    if (!e.alive || e.team === f.team || !e.ctrl) continue;
    const d = d2(f.pos, e.pos); const r = act.range || 3;
    if (d > r + 2) continue;
    const ang = Math.abs(wrapAngle(yawTo(f.pos, e.pos) - f.yaw));
    if (ang < (r > 8 ? 0.35 : 0.9) || d < 1.5) e.ctrl.threat(f, act);
  }
};

// a spell burns, freezes or drains: by the weapon in hand, or the other one if they have swapped while it flew
const SPELL_HIT = { fire: 'hitFire', ice: 'hitIce', void: 'hitVoid' }, spellHit = (f) => SPELL_HIT[f.wid] || SPELL_HIT[Object.keys(f.kit || {}).find(w => SPELL_HIT[w])] || 'hitMagic';
const HIT_SOUND = { gsword: 'hitGreat', gaxe: 'hitGaxe', sns: 'hitSword', hatchet: 'hitAxe', spear: 'hitSpear', rapier: 'hitSpear', daggers: 'hitSpear', hammer: 'hitHammer', flail: 'hitHammer' };
// Calamity Guard: nothing from in front gets through while it is up (as wide as a block)
const guarded = (tgt, src) => tgt.has('brace') && !!tgt.act && tgt.act.kind === 'stance' && Math.abs(wrapAngle(yawTo(tgt.pos, src.pos) - tgt.yaw)) < Math.PI * 0.42;
// (G.hitWhat: what this blow is, for the list you see when you fall: readfight.js)
const whatHit = (src, o) => o.what || (G.curSkill && G.curSkill.id) || ((o.hard || o.heavy || (src && src.act && src.act.kind === 'heavy')) ? 'heavy' : 'light');
// what kind of damage it is; stands beside the number (user, 2026-12-31: "I only need to see damage and damage type when they pop up. Slash, crush, thrust, void, ice"). Weapons deal one of three: thrust = stabs, shots and whatever is thrown, thin hits; slash = cuts; crush = the hammer and flat hits (shield, ground slams). Magic has its own
const DTYPE = { sns: 'Slash', gsword: 'Slash', hatchet: 'Slash', gaxe: 'Slash', spear: 'Thrust', hammer: 'Crush', musket: 'Thrust', void: 'Void', fire: 'Fire', ice: 'Ice', life: 'Life', burn: 'Fire', bleed: 'Bleed', poison: 'Poison', ballista: 'Thrust',
  sns_0: 'Crush', sns_3: 'Crush', sns_5: 'Thrust', gsword_0: 'Crush', gsword_8: 'Thrust', gsword_9: 'Crush', spear_1: 'Crush', spear_3: 'Crush', spear_6: 'Slash', hatchet_2: 'Thrust', hatchet_5: 'Thrust', hatchet_7: 'Thrust', hatchet_8: 'Thrust', gsword_4: 'Slash', hammer_3: 'Crush', musket_8: 'Crush' }, MAGIC_W = ['fire', 'ice', 'void', 'life'];
const typeHit = (src, o, what) => { if (DTYPE[what]) return DTYPE[what]; const sk = /^([a-z]+)_\d+$/.exec(what || ''); if (sk && DTYPE[sk[1]]) return DTYPE[sk[1]]; if (!src) return ''; if (src.beast) return 'Slash'; if (o.kind === 'magic' && !MAGIC_W.includes(src.wid)) return DTYPE[Object.keys(src.kit || {}).find(w => MAGIC_W.includes(w))] || ''; if (o.kind === 'ranged' && src.wid !== 'hammer') return DTYPE[src.wid] === 'Slash' ? 'Thrust' : DTYPE[src.wid] || 'Thrust'; const an = o.kind === 'melee' && src.act ? src.act.anim || '' : ''; return /^(thrust|poke|stab|gstab)/.test(an) ? 'Thrust' : /^(bash|shbang|shcharge|shswipe)$/.test(an) ? 'Crush' : DTYPE[src.wid] || ''; };
G.damage = (src, tgt, amt, o) => { o = (typeof SkillTune !== 'undefined' ? SkillTune.patchDamage(src, tgt, o || {}) : (o || {})); const was = G.hitSrc, w = G.hitWhat, ty = G.hitType; G.hitSrc = src; G.hitWhat = whatHit(src, o); G.hitType = typeHit(src, o, G.hitWhat); try { return strike(src, tgt, amt, o); } finally { G.hitSrc = was; G.hitWhat = w; G.hitType = ty; } };
// everything a melee weapon deals: lights, heavies, skills, throws, bleeding (user, 2026-12-30: "nerf melee by like 50% they do insane damage"). Cinderhorn and the ballista are not weapons
const VOID_CUT = 0.75; // (it dealt 107 a second standing still, the musket 69 from the hip and 107 aimed. user: "even VG does a ton more than musket")
const MELEE_CUT = 0.65 /* (halved on 2026-12-30, then +30% on 2026-12-31: "give melees 30% damage boost") */, meleeCut = (f, o) => (f.boss || o.what === 'ballista' ? 1 : MELEE_WIDS.has(f.wid) ? MELEE_CUT : f.wid === 'void' ? VOID_CUT : 1), MELEE_WIDS = new Set(['gsword', 'sns', 'hatchet', 'spear', 'gaxe', 'hammer']);
function strike(src, tgt, amt, o) {
  if (tgt.pylon) return hurtPylon(src, tgt, amt);
  if (!tgt.alive || !src || tgt.team === src.team || G.state !== 'fight') return false;
  if (src.safeT > G.time) src.safeT = 0; // (attacking ends your own protection)
  if (tgt.safeT > G.time) { G.float(tgt, 'PROTECTED', 'dodge'); return false; }
  if (tgt.has('tomb') && tgt.st.tomb.hp > 0) return hurtShell(src, tgt, amt, o);
  if (tgt.has('tomb')) { G.float(tgt, 'IMMUNE', 'dodge'); return false; }
  if (tgt.untouchable && tgt.untouchable()) { G.float(tgt, 'DODGE', 'dodge'); return false; }
  if (guarded(tgt, src)) {
    tgt.st.brace.n = (tgt.st.brace.n || 0) + 1; G.float(tgt, 'GUARDED', 'blocked'); if (!o.quiet) Sfx3(tgt, 'block'); G.fx.burst(tgt.chest().addScaledVector(fwd(tgt.yaw), 0.6), 0x8fd0ff, 6, 3);
    if (src.has('vanish')) delete src.st.vanish; return false;
  }
  if (tgt.has('riposte')) {
    delete tgt.st.riposte; if (tgt.act && tgt.act.kind === 'stance') tgt.act = null;
    G.float(tgt, 'PARRY!', 'crit'); Sfx3(tgt, 'parry');
    tgt.yaw = tgt.faceYaw = yawTo(tgt.pos, src.pos);
    if (d2(tgt.pos, src.pos) < 6) {
      src.addStatus('stun', 1.2); G.float(src, 'STUNNED', 'stun', tgt); src.cry('Daze'); G.fx.slash(tgt, 3, 100, 0xffffff);
      const sk0 = G.curSkill; G.curSkill = null; G.damage(tgt, src, 150, { kind: 'melee' }); G.curSkill = sk0;
    }
    return false;
  }
  const ang = Math.abs(wrapAngle(yawTo(tgt.pos, src.pos) - tgt.yaw));
  const frontal = ang < Math.PI * 0.42;
  const c = { sk: G.curSkill, dist: d2(src.pos, tgt.pos), ang, blocked: false, dmg: 0, debuffs: debuffs(tgt), burning: tgt.has('burn'), slowed: tgt.has('slow') };
  const far = o.kind === 'ranged' || o.kind === 'magic' ? HIT.FAR : 0; let mark = far;
  let dmg = amt * (src.dmgMul || 1) * Tree.mul(src, tgt, o, c) * meleeCut(src, o);
  const emp = src.st.empower;
  let crit = !!(o.critNow || o.head); o.critNow = false;
  if (emp && emp.t > 0) { dmg *= emp.mul; delete src.st.empower; crit = true; }
  if (src.wid === 'daggers' && o.kind === 'melee' && ang > Math.PI * 0.65) { dmg *= 1.25; crit = true; } // backstab
  else if (o.kind === 'melee' && !tgt.pylon && ang > Math.PI * 0.65) dmg *= 1.1; // (from behind: +10%, user, 2026-12-25)
  if ((tgt.blocking || (tgt.charging && tgt.has('guard') && tgt.stamina > 0)) && frontal && !o.unblockable) { // (in Guard a heavy attack being charged blocks too)
    const ease = Tree.block(tgt, src, o);
    tgt.blockHit = 1;
    // heavy attacks crush guards
    tgt.stamina -= Math.min(GUARD_MOST, guardCost(src, tgt, amt, o) * ease); // (poise.js)
    tgt.staminaDelay = 0.8;
    if (o.heavy && o.kind === 'melee') { const pb = new V3(tgt.pos.x - src.pos.x, 0, tgt.pos.z - src.pos.z); if (pb.lengthSq() > 1e-4) tgt.knock.addScaledVector(pb.normalize(), 2.4); } // a heavy blow pushes the guard back
    Sfx3(tgt, 'block'); if (!o.quiet && Movie.meets(src, tgt, o)) Sfx3(tgt, 'mt_shield', o.heavy ? 1.15 : 0.85); G.fx.burst(tgt.chest().addScaledVector(fwd(tgt.yaw), 0.5), 0xfff2c0, 6, 3);
    if (tgt.stamina <= 0) { tgt.stamina = 0; tgt.blocking = false; tgt.rmb = false; tgt.addStatus('stun', 1.1); G.float(tgt, 'GUARD BREAK', 'crit'); Sfx3(tgt, 'guardBreak'); tgt.cry('Stag'); }
    // no health lost, and nothing of the blow sticks
    if (!o.quiet) G.float(tgt, 'BLOCKED', 'blocked', src); Net.rec('hit', src, tgt, 2, 0, far | HIT.SHIELD); if (o.kind === 'melee' && !o.quiet) jolt(src, tgt, true, 0); if (src === G.player) { G.hitmarker(far | HIT.SHIELD, tgt); G.playerTarget = tgt; G.playerTargetT = G.time; }
    if (tgt === G.player) G.shake = Math.min(1, G.shake + 0.08); if (src.has('vanish')) delete src.st.vanish; return true;
  }
  if (tgt.has('defiant')) dmg *= 0.5;
  if (tgt.has('planted')) dmg *= 0.4; if (tgt.has('fortify')) dmg *= tgt.st.fortify.mul || 0.7; if (tgt.has('lifeline')) dmg = lifeShare(tgt, dmg); if (tgt.has('rend')) dmg *= tgt.st.rend.mul || 1.2; if (src.has('berserk')) dmg *= 1.2;
  if (src.has('focusbuff') && o.kind === 'ranged') dmg *= 1.25;
  if (o.execute && tgt.hp < tgt.maxHp * o.execute.below) { dmg *= o.execute.mul; crit = true; }
  dmg = Math.max(1, Math.round(dmg));
  tgt.hp -= dmg; if (!tgt.boss) src.stats.dmg += dmg; tgt.hurtBy[src.id] = src.lastDealtT = G.time; tgt.flash = 1; tgt.lastHitBy = src; tgt.lastDmgT = G.time; if (dmg >= 20) unclimb(tgt);
  // light and heavy attacks never stop somebody who is charging a heavy, not even the ones that stun (hammer, sword and shield); staggers from skills and hard CC from skills do (user, 2026-12-25)
  const plain = tgt.charging && !G.curSkill && !o.launch && (o.basic || (!!src.act && (src.act.kind === 'light' || src.act.kind === 'heavy')));
  if (plain && o.stun) o = { ...o, stun: 0, knockdown: false };
  // hard CC: stun, knockdown, launch. Only that gets through grit. All of it counts together, so nobody can be locked down: the first in full, the second half, then nothing for 7 s. A launch does nothing to somebody still up from the last one (user, 2026-12-25)
  const grit = tgt.hasGrit(), dr0 = tgt.st.stunDR, ccN = dr0 && dr0.t > 0 ? dr0.n : 0, aloft = G.time < (tgt._upT || 0) || (tgt._upT > 0 && tgt.yOff > 0.3), lift = !!o.launch && !aloft && ccN < 2, hard = lift || (!!o.stun && ccN < 2);
  // impact: a melee hit nudges the target back a little (not through grit)
  if (o.kind === 'melee' && !grit && !o.knock) { const pd = new V3(tgt.pos.x - src.pos.x, 0, tgt.pos.z - src.pos.z); if (pd.lengthSq() > 1e-4) tgt.knock.addScaledVector(pd.normalize(), o.heavy ? 3.2 : 1.6); }
  G.float(tgt, (crit ? '✦' : '') + dmg, crit ? 'crit' : src === G.player ? 'mine' : tgt === G.player ? 'taken' : 'other', src);
  { const big = (amt >= 140 || o.stun || o.heavy) ? 1 : 0; mark = far | (big && !o.quiet ? HIT.BIG : 0) | (o.quiet ? HIT.QUIET : 0) | (crit ? HIT.CRIT : 0) | (tgt.hp <= 0 ? HIT.KILL : 0); Net.rec('hit', src, tgt, 0, big, mark); if (!o.quiet) jolt(src, tgt, false, big); }
  const pwr = !o.quiet && o.kind === 'melee' && typeof PowerSnd !== 'undefined' && PowerSnd.hit(src, tgt); // (powersnd.js: a skill lands harder than a light attack)
  if (!o.quiet) Sfx3(tgt, o.kind === 'melee' ? HIT_SOUND[src.wid] || 'hit' : o.kind === 'magic' ? spellHit(src) : o.kind === 'ranged' ? (src.wid === 'musket' || src.wid === 'blunder' ? 'hitBullet' : src.wid === 'hatchet' || src.wid === 'spear' ? 'hitStick' : 'hitPierce') : 'hit', pwr ? 0.3 : 0.85);
  if (!o.quiet) { const m = Movie.meets(src, tgt, o); if (m) Sfx3(tgt, 'mt_' + m, o.heavy || amt >= 140 ? 1.1 : 0.85); } // (what it hit: movie.js)
  if (!o.quiet && o.kind === 'melee' && (crit || o.heavy || amt >= 140) && !Movie.meets(src, tgt, o)) Sfx3(tgt, 'hitCrunch', 0.75); // (you hear a big one)
  { const g = o.kind === 'melee' && !o.quiet && src.act && src.act.glow && !src.act.sweeps && !src.act.sweep; if (g) { const c = tgt.chest(); G.fx.hitStar(c.addScaledVector(new V3(src.pos.x - c.x, 0, src.pos.z - c.z).normalize(), HIT_R), src.act.glow, big2(amt, o) ? 1.3 : 0.9); } } // (skills that do not strike along a path; the others: swing.js)
  if (src === G.player) { G.hitmarker(mark, tgt); G.playerTarget = tgt; G.playerTargetT = G.time; if (amt >= 140 || o.stun || o.heavy) G.hitStop = Math.max(G.hitStop, o.stun ? 0.09 : 0.06); else if (o.kind === 'melee') G.hitStop = Math.max(G.hitStop, 0.025); }
  if (tgt === G.player && !src.bear) { G.shake = Math.min(1, G.shake + 0.3); G.hurtFlash(src, dmg); }
  if (src.has('vanish')) delete src.st.vanish;
  if (tgt.has('defiant') && (o.kind === 'melee' || o.stagger) && !o.noStagger) tgt.gritHolds();
  if (!tgt.has('defiant')) {
    // flinch or stagger, or grit that shrugs it off: poise.js
    // a light attack only does damage: it stops nothing, unless a skill or its buff makes it stagger (user, 2026-12-25)
    const poke = !G.curSkill && !o.stagger && !o.sure && !o.launch && !!src.act && src.act.kind === 'light';
    const soft = tgt.charging && !o.launch && !o.stun && !o.sure && !(o.stagger || (o.heavy && o.kind === 'melee')); // (a skill that only makes you flinch does not stop a charge either)
    if ((o.kind === 'melee' || o.stagger || (o.kind === 'magic' && o.heavy)) && !o.noStagger && !poke && !plain && !soft) {
      tgt._stunNow = !!o.stun && ccN < 2;
      if (lift) { const t = o.launch * (ccN ? 0.5 : 1); tgt.takeStagger(true, t, src, true); tgt._upT = G.time + t; tgt.st.stunDR = { t: 7, n: ccN + 1 }; } else if (o.launch && aloft) { /* still up: only the damage */ } else if (grit) { if (!hard) tgt.gritHolds(); } else if (o.sure) tgt.takeStagger(true, o.sure); else { if (o.launch) G.float(tgt, 'IMMUNE', 'dodge'); tgt.takeStagger(!o.launch && !!(o.stagger || (o.heavy && o.kind === 'melee')), 0, src); }
    }
    tgt._stunNow = false;
    if (o.stun) {
      // the same kind of control in a row gets shorter, then the target is briefly immune
      const dr = tgt.st.stunDR; const n = dr && dr.t > 0 ? dr.n : 0;
      if (n >= 2) G.float(tgt, 'IMMUNE', 'dodge');
      else {
        const dur = o.stun * (n === 0 ? 1 : 0.5);
        tgt.addStatus('stun', dur); Sfx3(tgt, 'stun', 0.5); tgt.st.stunDR = { t: 7, n: n + 1 };
        if (o.knockdown) { tgt.addStatus('down', dur); G.float(tgt, 'KNOCKED DOWN', 'crit'); Sfx3(tgt, 'bodyFall'); } else G.float(tgt, 'STUNNED', 'stun');
        if (!lift) tgt.cry('Daze');
      }
    }
    if (!o.quiet) Cry.hurt(tgt, dmg);
    if (o.root) {
      const dr = tgt.st.rootDR; const n = dr && dr.t > 0 ? dr.n : 0;
      if (n >= 2) G.float(tgt, 'IMMUNE', 'dodge');
      else { tgt.addStatus('root', o.root * (n === 0 ? 1 : 0.5)); tgt.st.rootDR = { t: 7, n: n + 1 }; }
    }
    if (o.knock && (!grit || hard)) { const dir = new V3(tgt.pos.x - src.pos.x, 0, tgt.pos.z - src.pos.z); if (dir.lengthSq() < 1e-4) dir.copy(fwd(src.yaw)); tgt.knock.addScaledVector(dir.normalize(), o.knock * 3); }
    if (o.knockUp && (o.launch ? lift : !aloft && (!grit || hard))) { tgt.vy = o.knockUp * (o.launch && ccN ? 0.7 : 1); tgt.yOff = Math.max(tgt.yOff, 0.05); }
  }
  {
    if (o.slow) tgt.addStatus('slow', o.slow.t, { mul: o.slow.mul });
    if (o.rend) rend(tgt, o.rendBy || 20, o.rend);
    if (src.has('venomblade') && o.kind === 'melee') tgt.addStatus('poison', 4, { dps: 25, src, acc: 0 });
    if (o.lifesteal) G.heal(src, src, dmg * o.lifesteal);
    if (o.poison) tgt.addStatus('poison', o.poison.t, { dps: o.poison.dps, src, acc: 0 });
    if (o.burn) tgt.addStatus('burn', o.burn.t, { dps: o.burn.dps, src, acc: (tgt.st.burn && tgt.st.burn.acc) || 0 });
    if (o.bleed) tgt.addStatus('bleed', o.bleed.t, { dps: o.bleed.dps, src, acc: (tgt.st.bleed && tgt.st.bleed.acc) || 0 });
  }
  c.dmg = dmg; c.crit = crit; Tree.hit(src, tgt, o, c);
  G.practiceHit(src, tgt, dmg);
  if (!o.quiet) Oomph.hit(src, tgt, amt >= 140 || o.stun || o.heavy);
  if (tgt.alive && tgt.hp <= 0 && !Tree.lethal(tgt) && !Fair.dies(tgt, src)) G.kill(tgt, src);
  return true;
}

G.dot = (src, tgt, amt, kind) => { if (tgt.pylon) return;
  if (!tgt.alive || G.state !== 'fight' || !src || tgt.has('tomb') || tgt.safeT > G.time || (tgt.untouchable && tgt.untouchable()) || guarded(tgt, src)) return;
  const dmg = Math.max(1, Math.round(amt * (tgt.has('defiant') ? 0.5 : 1) * (src.dmgMul || 1) * ((kind || 'bleed') === 'bleed' ? meleeCut(src, {}) : 1)));
  tgt.hp -= dmg; if (!tgt.boss) src.stats.dmg += dmg; tgt.hurtBy[src.id] = src.lastDealtT = G.time; tgt.lastDmgT ??= G.time;
  { const w = G.hitWhat, ty = G.hitType; G.hitWhat = kind || 'bleed'; G.hitType = !kind && MAGIC_W.includes(src.wid) ? DTYPE[src.wid] : DTYPE[G.hitWhat] || typeHit(src, { kind: 'magic' }, G.hitWhat); G.float(tgt, String(dmg), kind === 'burn' ? 'burn' : 'bleed', src); G.hitWhat = w; G.hitType = ty; }
  G.practiceHit(src, tgt, dmg);
  if (tgt.hp <= 0 && !Tree.lethal(tgt)) G.kill(tgt, src);
};

G.kill = (tgt, src, noPoint) => {
  tgt.alive = false; tgt.hp = 0; tgt.act = null; tgt.healing = null; tgt.st = {}; tgt.blocking = tgt.aiming = tgt.channeling = false;
  tgt.stats.deaths++; if (src && src !== tgt && !tgt.boss) src.stats.kills++;
  if (!tgt.boss) for (const f of G.fighters) if (f !== src && f.team !== tgt.team && G.time - (tgt.hurtBy[f.id] ?? -99) < 10) f.stats.assists++; // assist = you hurt it in its last 10 seconds
  Sfx3(tgt, 'death');
  G.fx.burst(tgt.chest(), tgt.beast ? 0xff7a2a : TEAM_COLORS[tgt.team], 18, 5);
  G.feed(src, tgt); Tree.kill(src, tgt);
  if (G.jeddy) { if (tgt.bear) Jeddy.killed(tgt); else Jeddy.lost(); return; }
  if (G.warm) { if (src && src.team !== tgt.team) G.scores[src.team]++; if (tgt === G.player) { G.specIdx = 0; G.msg('YOU DIED', `Back in ${WARM_BACK} s`, 2.5); } return; }
  if (G.war) { if (!noPoint) Cinder.point(src, tgt); if (tgt === G.player) { G.specIdx = 0; G.msg('YOU DIED', `Back at your camp in ${WAR.respawn} s`, 3); } return; }
  if (tgt === G.player) { G.specIdx = 0; G.msg('YOU DIED', G.ffa ? 'Spectating · click for the next fighter' : 'Spectating your team', 2.5); }
};

// Give up (Free For All Teams only, from the pause menu): you fall and come back at your camp. Whoever hurt you in the last 10 seconds gets the kill.
G.giveUp = (f) => {
  if (!emptyWar() || !f || !f.alive || f.gone || G.state !== 'fight') return;
  const by = G.fighters.filter(e => e.team !== f.team && !e.gone && G.time - (f.hurtBy[e.id] ?? -99) < 10).sort((a, b) => f.hurtBy[b.id] - f.hurtBy[a.id])[0];
  G.kill(f, by || null, !by); // (nobody did it: no point for the other team)
};

// What a blow does to the bodies (looks only, on every screen): the one who is hit is thrown away from the side it came from,
// and a weapon that meets a shield bounces off it. The movement itself is in Fighter.animate.
function jolt(src, tgt, blocked, big) {
  if (!src || src === tgt || !tgt.pos) return;
  let x = tgt.pos.x - src.pos.x, z = tgt.pos.z - src.pos.z; const l = Math.hypot(x, z) || 1, s = Math.sin(tgt.yaw), c = Math.cos(tgt.yaw); x /= l; z /= l;
  if (!blocked) tgt.jolt = { t: big ? -0.055 : 0, f: x * s + z * c, s: x * c - z * s, a: (big ? 1 : 0.55) * (tgt.has('defiant') ? 0.3 : 1) };
  else if (l < 5 && src.act && MELEE[src.wid]) src.bounce = 1;
}

const big2 = (amt, o) => amt >= 140 || !!(o.stun || o.heavy || o.launch);
// ---------- hitboxes ----------
// Every fighter is a vertical capsule (a pill shape): radius 0.42, from ankles to the top of the head.
// Knocked down, it is low and flat; mid-roll it is shorter.
const HIT_R = 0.483; // (0.42 at the old size, 15 % more like the models)
const MELEE_REACH = 1.2; // melee reach bonus (user: longer melee range), also stretches the swing visuals
G.capsule = (e) => {
  if (e.cap) return e.cap; // (a pylon)
  let top = 1.82 * MODEL_S;
  if (e.has('down')) top = 0.55 * MODEL_S; else if (e.act && e.act.anim === 'roll') top = 1.2 * MODEL_S; else if (e.has('stance')) top = 1.4 * MODEL_S; // (kneeling: the head is lower)
  return { x: e.pos.x, z: e.pos.z, y0: e.pos.y + 0.15 * MODEL_S, y1: e.pos.y + top, r: HIT_R };
};
// Ray (origin o, unit dir) against a capsule: distance along the ray where it enters, or -1.
G.rayCapsule = (o, dir, c, pad) => {
  const r = c.r + (pad || 0);
  const ox = o.x - c.x, oz = o.z - c.z;
  const a = dir.x * dir.x + dir.z * dir.z;
  let best = -1;
  if (a > 1e-8) {
    const b = ox * dir.x + oz * dir.z, cc = ox * ox + oz * oz - r * r, disc = b * b - a * cc;
    if (disc >= 0) {
      const s = Math.sqrt(disc);
      for (const t of [(-b - s) / a, (-b + s) / a]) {
        if (t < 0) continue;
        const y = o.y + dir.y * t;
        if (y >= c.y0 && y <= c.y1) { best = t; break; }
      }
    }
  }
  // the rounded ends (top and bottom spheres)
  for (const yc of [c.y0, c.y1]) {
    const px = o.x - c.x, py = o.y - yc, pz = o.z - c.z;
    const b = px * dir.x + py * dir.y + pz * dir.z, cc = px * px + py * py + pz * pz - r * r, disc = b * b - cc;
    if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t >= 0 && (best < 0 || t < best)) best = t; }
  }
  return best;
};
// Segment p0->p1 (a projectile's path this frame) against a capsule, with the projectile's own radius.
G.segCapsule = (p0, p1, c, pr) => {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (L < 1e-6) { const yy = clamp(p0.y, c.y0, c.y1); return Math.hypot(p0.x - c.x, p0.y - yy, p0.z - c.z) < c.r + pr; }
  const t = G.rayCapsule(p0, new V3(dx / L, dy / L, dz / L), c, pr);
  return t >= 0 && t <= L;
};
// Did something thrown (an axe, a javelin, later an arrow; never magic or a bomb) hit the head? Where its path comes closest to the body decides.
function headHit(from, p, e) {
  if (!p.o.opts || p.o.opts.kind !== 'ranged' || p.o.explode || p.o.trap || p.o.stick || e.pylon || e.has('down')) return false;
  const h = G.capsule(e).head; if (!h) return false; const x = p.pos.x - from.x, y = p.pos.y - from.y, z = p.pos.z - from.z, k = clamp(((h.x - from.x) * x + (h.y - from.y) * y + (h.z - from.z) * z) / Math.max(1e-6, x * x + y * y + z * z), 0, 1);
  return Math.hypot(from.x + x * k - h.x, from.y + y * k - h.y, from.z + z * k - h.z) < h.r + Math.min(0.1, p.o.radius * 0.3);
}
// Does a swing (sector of radius `range`, total angle `arc`) reach this fighter's body?
G.inSwing = (f, e, range, arc) => {
  const stC = typeof SkillTune !== 'undefined' ? (SkillTune.forAct(f.act) || SkillTune.active) : null, stK = stC ? (SkillTune.keyOf(f.act) || SkillTune.activeKey) : null;
  const c = G.capsule(e), o = stC ? SkillTune.shiftLocal(f.pos.clone(), f, stC, stK) : f.pos;
  const d = d2(o, e.pos);
  range *= MELEE_REACH; // all melee swings and melee abilities reach a bit further
  if (stC && (stK === 'spear:Rending Flurry' || stK === 'sns:Rimstrike') && SkillTune.has(stC, 'range')) range = SkillTune.m(stC, stK, 'range');
  if (stC && (stK === 'spear:Spear Rush' || stK === 'spear:Pole Vault' || stK === 'sns:Bulwark Charge' || stK === 'gaxe:Lunging Cleave') && SkillTune.has(stC, 'hitR')) range = SkillTune.m(stC, stK, 'hitR');
  if (stC && (stK === 'spear:Rending Flurry' || stK === 'sns:Rimstrike') && SkillTune.has(stC, 'arc')) arc = stC.arc;
  if (stC && (stK === 'spear:Spear Rush' || stK === 'spear:Pole Vault' || stK === 'sns:Bulwark Charge' || stK === 'gaxe:Lunging Cleave') && SkillTune.has(stC, 'hitArc')) arc = stC.hitArc;
  const bd = stC ? SkillTune.band(stC, stK, 0.1, 2.4) : { lo: 0.1, hi: 2.4 };
  if (d - c.r > range) return false;
  // vertical: a swing sweeps from the shins to above the head
  if ((c.my1 ?? c.y1) < o.y + bd.lo || c.y0 > o.y + bd.hi) return false;
  if (d < 0.8) return true; // hugging: always hit
  const half = arc * Math.PI / 360 + Math.asin(Math.min(1, c.r / d)); // the body's edge counts, not just its middle
  return Math.abs(wrapAngle(yawTo(o, e.pos) - f.yaw)) <= half;
};
// is an enemy pylon standing between f and e? (then the blow hits the pylon, not e)
G.shielded = (f, e) => {
  if (e.pylon) return false; const x = e.pos.x - f.pos.x, z = e.pos.z - f.pos.z, L = x * x + z * z; if (L < 1e-6) return false;
  return G.pylons(f).some(h => { const a = h.pos.x - f.pos.x, b = h.pos.z - f.pos.z, k = (a * x + b * z) / L; return k > 0 && k < 1 && Math.hypot(a - x * k, b - z * k) < PYLON.r * 0.8 && Math.abs(h.pos.y - f.pos.y) < 2; });
};
G.melee = (f, range, arc, dmg, o, onHit) => {
  const stC = typeof SkillTune !== 'undefined' ? (SkillTune.forAct(f.act) || SkillTune.active) : null, stK = stC ? (SkillTune.keyOf(f.act) || SkillTune.activeKey) : null;
  if (stC && SkillTune.has(stC, 'dmg')) dmg = stC.dmg;
  let n = 0;
  for (const e of G.targets(f)) {
    if (!e.alive || !G.inSwing(f, e, range, arc)) continue;
    if (!Phys.los(f.pos, e.pos) || G.shielded(f, e)) continue;
    if (G.damage(f, e, dmg, o)) {
      n++; if (onHit) onHit(e);
      // sparks where the blade meets the body
      const contact = e.chest().addScaledVector(new V3(f.pos.x - e.pos.x, 0, f.pos.z - e.pos.z).normalize(), HIT_R);
      if (!o || !o.quiet) G.fx.burst(contact, e.blocking ? 0xfff2c0 : 0xff7060, 5, 3);
    }
    if (o && o.max && n >= o.max) break;
  }
  return n;
};
G.aoe = (f, p, r, dmg, o) => {
  const stC = typeof SkillTune !== 'undefined' ? (SkillTune.forAct(f.act) || SkillTune.active) : null, stK = stC ? (SkillTune.keyOf(f.act) || SkillTune.activeKey) : null;
  let cp = p, bd = { lo: -3, hi: 3 };
  if (stC && stK !== 'hammer:Fault Line') {
    if (SkillTune.has(stC, 'r')) r = SkillTune.m(stC, stK, 'r');
    if (SkillTune.has(stC, 'dmg')) dmg = stC.dmg;
    if (SkillTune.has(stC, 'knock') && o) o = Object.assign({}, o, { knock: stC.knock });
    cp = SkillTune.shiftLocal(p.clone(), f, stC, stK);
    if (SkillTune.has(stC, 'yLow') || SkillTune.has(stC, 'yHigh')) bd = SkillTune.band(stC, stK, -3, 3);
  }
  let n = 0;
  for (const e of G.targets(f)) {
    if (!e.alive) continue;
    if (d2(cp, e.pos) > r + e.radius) continue;
    if (stC && (SkillTune.has(stC, 'yLow') || SkillTune.has(stC, 'yHigh'))) { const ec = G.capsule(e); if ((ec.my1 ?? ec.y1) < cp.y + bd.lo || ec.y0 > cp.y + bd.hi) continue; }
    else if (Math.abs(e.pos.y - cp.y) > 3) continue;
    if (!(o && o.through) && !Phys.blast(cp, e.pos)) continue; // walls and hills give cover from blasts (through: a skill made to ignore them)
    if (G.damage(f, e, dmg, o)) n++;
  }
  return n;
};
G.firstEnemyNear = (f, r, arc) => {
  let best = null, bd = 1e9;
  for (const e of G.targets(f)) {
    const d = d2(f.pos, e.pos);
    if (d >= bd || !G.inSwing(f, e, r, arc) || !Phys.los(f.pos, e.pos)) continue;
    best = e; bd = d;
  }
  return best;
};

// is this shot a light or heavy attack (not a skill)? then a block stops all of it
const basicShot = (f) => !G.curSkill && !!f.act && (f.act.kind === 'light' || f.act.kind === 'heavy');
G.hitscan = (f, dmg, range, o) => {
  if (basicShot(f)) { o.basic = true; o.hard = f.act.kind === 'heavy'; }
  const ray = gunRay(f), o0 = ray.o, dir = ray.dir;
  if (o.spread) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * o.spread, s = new V3(-dir.z, 0, dir.x).normalize(), u = new V3().crossVectors(s, dir); dir.addScaledVector(s, Math.cos(a) * r).addScaledVector(u, Math.sin(a) * r).normalize(); } // (evenly within a round cone)
  let tEnd = range, hit = null;
  tEnd = Phys.ray3(o0, dir, range).t; // walls, crates and the ground stop the ball
  for (const e of G.targets(f)) {
    const t = G.rayCapsule(o0, dir, G.capsule(e), 0.04);
    if (t >= 0 && t < tEnd) { tEnd = t; hit = e; }
  }
  const end = o0.clone().addScaledVector(dir, tEnd);
  const tip = f.tipPos(); const rc = o.over ? ROUND.overload : o.burn && f.wid === 'musket' ? ROUND.emberload : 0; G.fx.tracer(tip, end, rc); G.fx.shot(tip, dir, o.big ? 2 : 1, rc); if (o.big) { G.fx.ring(f.pos, 1.3, 0xffffff); G.fx.dust(f.pos.clone()); }
  G.fx.burst(end, hit ? 0xff5040 : 0xd8c8a0, 6, 3);
  Sfx3(f, o.over ? 'gunHeavy' : o.burn ? 'gunEmber' : f.has('stance') ? 'gunRapid' : o.shot && f.aimHeld > 0.45 ? 'gunAimed' : 'gunshot');
  f.kick = o.over ? 1.9 : o.burn ? 1.25 : 1; // (a heavier charge throws the gun back harder)
  if (f === G.player) G.shake = Math.min(1, G.shake + (o.over || o.big ? 0.34 : 0.12));
  if (hit) {
    if (o.falloff && tEnd > 20) dmg *= lerp(1, 0.7, clamp((tEnd - 20) / 25, 0, 1)); // long shots lose punch
    const cap = G.capsule(hit);
    if (o.kind === 'ranged' && !hit.pylon && !hit.has('down') && G.rayHead(o0, dir, cap, 0.04)) { o.head = true; dmg *= 1.3; G.float(hit, 'HEADSHOT', 'crit', f); }
    G.damage(f, hit, Math.round(dmg), o);
  }
};

G.projectile = (f, o) => {
  const stC = typeof SkillTune !== 'undefined' ? (SkillTune.forAct(f.act) || SkillTune.active) : null, stK = stC ? (SkillTune.keyOf(f.act) || SkillTune.activeKey) : null;
  if (stC && (stK === 'spear:Hurl Spear' || stK === 'hatchet:Hurl Axe' || stK === 'hatchet:Parting Throw' || stK === 'hatchet:Blight Throw')) {
    o = { ...o, opts: { ...o.opts } };
    if (SkillTune.has(stC, 'speed')) o.speed = SkillTune.m(stC, stK, 'speed');
    if (SkillTune.has(stC, 'radius')) o.radius = SkillTune.m(stC, stK, 'radius');
    if (SkillTune.has(stC, 'gravity')) o.gravity = stC.gravity;
    if (SkillTune.has(stC, 'life')) o.life = stC.life;
    if (SkillTune.has(stC, 'dmg')) o.dmg = stC.dmg;
    if (SkillTune.has(stC, 'knock')) o.opts.knock = stC.knock;
  }
  if (basicShot(f)) { const hard = f.act.kind === 'heavy'; o = { ...o, opts: { ...o.opts, basic: true, hard } }; if (o.explode) o.explode = { ...o.explode, opts: { ...o.explode.opts, basic: true, hard } }; }
  const hr = o.from ? null : handRay(f), dir = o.dir ? o.dir.clone() : hr ? hr.dir.clone() : f.aimDir.clone(); if (o.lift) { dir.y += o.lift; dir.normalize(); }
  if (o.yawOff) dir.applyAxisAngle(UP, o.yawOff);
  const p = o.from ? o.from.clone() : hr ? hr.o : f.chest().addScaledVector(dir, 0.7); // (out of the hand: handcast.js)
  if (!hr) { const c = f.chest(); if (!Phys.clear(c, p)) p.copy(c); } // (pressed against a wall: the shot can't start on the other side)
  const mesh = G.fx.projMesh(o); mesh.position.copy(p); scene.add(mesh);
  // a thrown axe flies along the crosshair's own line, not just toward the point behind it: it leaves the hand, comes onto that line within the first 7 m
  // and from there only falls below it (o.gravity)
  const vel = dir.clone().multiplyScalar(o.speed); let join = null;
  if (o.lob && f.aimPoint) { // thrown in a small arc that comes down exactly where the crosshair is (o.lob = how far at most)
    const to = f.aimPoint.clone().sub(p); if (to.length() > o.lob) to.setLength(o.lob); const T = Math.max(0.1, to.length() / o.speed); vel.copy(to).divideScalar(T); vel.y += 0.5 * (o.gravity || 0) * T; dir.copy(to).normalize();
  } else if (o.cross && f.aimRay) {
    const ray = f.aimRay, far = f.aimPoint.clone().sub(p).dot(ray);
    if (far > 1.2) { const T = Math.min(far, 7) / o.speed, side = f.aimPoint.clone().addScaledVector(ray, -far).sub(p).divideScalar(T); dir.copy(ray); vel.copy(ray).multiplyScalar(o.speed).add(side); join = { t: T, v: side }; }
  } else if (o.cross && o.gravity && f.ctrl && f.ctrl.target) { vel.y += o.gravity * d2(f.pos, f.ctrl.target.pos) / (2 * o.speed); } // (bots aim over the drop)
  const pr = { join, id: G.netId = (G.netId || 0) + 1, owner: f, pos: p, vel, o, sk: G.curSkill, life: o.life, mesh, hit: new Set(), trail: 0 };
  G.projectiles.push(pr);
  for (const e of G.fighters) {
    if (!e.ctrl || !e.alive || e.team === f.team) continue;
    const to = e.chest().sub(p); const along = to.dot(dir);
    if (along > 0 && along < o.speed * o.life) {
      const perp = to.clone().addScaledVector(dir, -along).length();
      if (perp < 1.6) e.ctrl.threat(f, { range: along + 2, proj: true });
    }
  }
};
// What a hazard looks like (also built on friends' screens in multiplayer)
G.hazardMesh = (type, p, r, team) => {
  if (type === 'fire') {
    if (!Dye.now) return FxLight.patch(p, r); // (light.js)
    const mesh = landMesh(p, 0.01, r * 1.08, G.fx.mat(0xff5210, 0.9), 0.05, false, 32); mesh.material.map = G.fx.soft('swirl');
    return mesh;
  }
  if (type === 'totem') {
    const t = new THREE.Group(); t.position.copy(p);
    const ice = new THREE.MeshStandardMaterial({ color: 0x4a9fd8, emissive: 0x0a3a66, emissiveIntensity: 0.6, flatShading: true, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 });
    for (const [x, y, z, h, w, a, b] of [[0, 0.8, 0, 1.6, 0.26, 0, 0], [0.24, 0.45, 0.06, 0.9, 0.17, 0.1, -0.35], [-0.22, 0.4, 0.1, 0.8, 0.16, 0.2, 0.38], [0.02, 0.4, -0.24, 0.8, 0.16, -0.4, 0]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 6), ice); m.position.set(x, y, z); m.rotation.set(a, 0, b); t.add(m); }
    const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), G.fx.mat(0xd8f4ff, 0.95)); eye.position.y = 1.8; t.add(eye); eye.onBeforeRender = () => { eye.rotation.y = performance.now() / 400; eye.position.y = 1.8 + Math.sin(performance.now() / 350) * 0.05; };
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.8, 28), G.fx.mat(TEAM_COLORS[team], 0.6)); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; t.add(ring); pylonLook(t, team);
    return t;
  }
  const g = trapMesh(type === 'trapshut'); g.position.copy(p); groundLean(p.x, p.z, g.quaternion); if (type === 'trapshut') return g;
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.72, 24), G.fx.mat(TEAM_COLORS[team], 0.6)); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; g.add(glow);
  return g;
};
// fire flicker (looks only)
G.hazardFx = (h, dt) => {
  if (h.type !== 'fire') return;
  if (h.mesh.userData.burn) h.mesh.userData.burn(h.t, dt); else { h.mesh.material.opacity = (0.75 + Math.random() * 0.2) * Math.min(1, h.t); h.mesh.lay(1, h.turn = (h.turn || 0) + dt * 0.6); }
  if (Math.random() < dt * 9 * h.r) G.fx.particle(new V3(h.pos.x + rand(-h.r, h.r) * 0.6, h.pos.y, h.pos.z + rand(-h.r, h.r) * 0.6), new V3(0, rand(1, 2.5), 0), pick([0xff7a1a, 0xffb040]), 0.1, 0.5, -1);
};
G.firePatch = (owner, pos, r, dur, dps) => {
  const p = new V3(pos.x, groundH(pos.x, pos.z) + 0.05, pos.z);
  const skin = owner.look && owner.look.skin !== 'std' ? owner.look.skin : null, mesh = Dye.with(skin, () => G.hazardMesh('fire', p, r, owner.team)); scene.add(mesh);
  G.hazards.push({ id: G.netId = (G.netId || 0) + 1, type: 'fire', owner, skin, pos: p, r, t: dur, max: dur, dps, tick: 0.25, mesh });
};
// ================= UI helpers =================
G.float = (f, text, cls, src) => {
  src = src || G.hitSrc || null; // (whose blow this word belongs to)
  const num = cls !== 'heal' && /^✦?\d+$/.test(text); if (num) Net.rec('fl', f, text, cls, src || null, f.human ? G.hitWhat || '' : '', G.hitType || ''); else Net.rec('fl', f, text, cls, src || null);
  if (num && f === G.player) Recap.add(src, parseInt(text.replace('✦', ''), 10), G.hitWhat);
  if (!G.player || !Nums.mine(f, src) || !Opt.shows(f, text, cls)) return; // (other people's fights show no numbers: hitfeel.js)
  if (text === 'EXHAUSTED' && f !== G.player) return; // a friend's own warning
  if (num) Nums.add(f, text.replace('✦', ''), cls, G.hitType || (src && DTYPE[src.wid]) || ''); else if (Opt.v.words === 'on' || (G.war && /wood|potion|BOLTS|HANDS/.test(text))) Nums.add(f, text, cls); // (words, blocks, dodges and healing only for who asks for them)
};
// Blood at the left and right edge of the screen while you are below 15% health (drawn once, then only shown or hidden)
const LOW_HP = 0.15;
function paintBlood() {
  const c = $('blood'), g = c.getContext('2d'), W = c.width, H = c.height, rnd = (a, b) => a + Math.random() * (b - a);
  for (const s of [0, 1]) {
    g.save(); if (s) { g.translate(W, 0); g.scale(-1, 1); }
    const l = g.createLinearGradient(0, 0, W * 0.2, 0); l.addColorStop(0, 'rgba(120,4,6,.75)'); l.addColorStop(0.35, 'rgba(120,4,6,.28)'); l.addColorStop(1, 'rgba(120,4,6,0)'); g.fillStyle = l; g.fillRect(0, 0, W * 0.2, H);
    for (let n = 0; n < 70; n++) { // blots, dense and big at the edge, small and few further in
      const d = Math.pow(Math.random(), 2.4), x = d * W * 0.15, y = rnd(0, H), r = rnd(8, 34) * (1 - d * 0.8), b = g.createRadialGradient(x, y, 0, x, y, r);
      b.addColorStop(0, `rgba(${Math.round(rnd(90, 150))},3,5,${rnd(0.35, 0.7).toFixed(2)})`); b.addColorStop(0.7, 'rgba(105,2,4,.3)'); b.addColorStop(1, 'rgba(90,0,2,0)');
      g.fillStyle = b; g.beginPath(); g.ellipse(x, y, r, r * rnd(0.7, 1.5), 0, 0, TAU); g.fill();
    }
    for (let n = 0; n < 9; n++) { const x = rnd(2, W * 0.055), y = rnd(0, H * 0.7), h = rnd(40, 150), w = rnd(1.5, 4), q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, 'rgba(115,2,4,0)'); q.addColorStop(1, 'rgba(125,3,5,.7)'); g.fillStyle = q; g.fillRect(x - w / 2, y, w, h); g.fillStyle = 'rgba(125,3,5,.7)'; g.beginPath(); g.arc(x, y + h, w * 0.9, 0, TAU); g.fill(); } // drips
    g.restore();
  }
}
G.hurtFlash = (src, dmg) => { Again.go($('hurt'), 'on', 0.5); Sting.hit(src, dmg || 80); };
G.feed = (src, tgt) => {
  Net.rec('feed', src || null, tgt);
  const el = document.createElement('div'); el.className = 'feedItem';
  if (G.jeddy) { const l = document.querySelectorAll('.feedItem'); for (let i = 4; i < l.length; i++) l[i].remove(); } // (bears go by the dozen)
  const sn = src ? `<span style="color:${cssOf(src)}">${src.name}</span> ${src.beast ? '' : wIc(src.wid)}` : '';
  el.innerHTML = `${sn} ☠ <span style="color:${cssOf(tgt)}">${tgt.name}</span>`;
  if (tgt === G.player) Recap.show(src);
  $('feed').prepend(el); setTimeout(() => el.remove(), 6000);
};
let msgTimer = 0;
G.msg = (big, sub, dur) => { $('bigMsg').textContent = big || ''; $('subMsg').textContent = sub || ''; $('center').classList.add('show'); msgTimer = dur || 2; };

// ================= setup =================
function init() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.debug.checkShaderErrors = /[?&]shaders\b/.test(location.search); /* (asking after errors makes the page wait for every new shader; ?shaders in the address = ask) */
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  $('game').appendChild(renderer.domElement); Gfx.init(renderer);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1500);
  G.map = useMap(scene, 'temple');
  G.fx = new Effects(scene);
  window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });
  setupInput(); setupMenu();
  // menu backdrop: a few fighters sparring
  G.fighters = [];
  requestAnimationFrame(loop);
}

// ================= menu =================
// Two weapon slots: click a slot, then the weapon for it (treeui.js)
G.pickSlot = 0;
function refreshCards() { TreeUI.render(); }
// the match settings in one line; click it for the buttons
function modeSum() {
  const pick = (c) => { const e = document.querySelector(c + '.sel'); return e ? e.textContent : ''; };
  $('modeSum').innerHTML = `${pick('.modeBtn')} <s>·</s> ${pick('.mapBtn')} <s>·</s> ${pick('.diffBtn')} bots <u>${$('modeSlotGear').classList.contains('shut') ? 'Change' : 'Done'}</u>`;
}
// The menu (user, 2026-12-27): it opens on three big buttons (pgHome): play, class, settings (user, 2026-12-30). PLAY leads to the game modes (pgModes), with your class shown over them; the class has a page of its own (pgGear with G.step = 'class'). PLAY asks once more whether that is the class you want (askClass), until you tick that away.
// The same page is the weapons of a lobby, a queue or a running war; with G.step = 'bots' it is only the settings of a match against bots.
function showPage(id) {
  LookUI.page(id); if (id === 'pgHome' || id === 'pgModes') G.menuRoot = id; if (id !== 'pgModes') $('modeMsg').textContent = ''; for (const p of ['pgHome', 'pgModes', 'pgOnline', 'pgGear', 'pgWeapons', 'pgLook', 'pgMast']) $(p).classList.toggle('hidden', p !== id);
  const qd = Net.queued; if (!['pgGear', 'pgWeapons'].includes(id) || G.world || G.state === 'matchEnd' || (Net.active && !qd)) G.step = ''; const cls = G.step === 'class', bots = G.step === 'bots'; $('pgGear').classList.toggle('pickCls', cls); $('pgGear').classList.toggle('botsOnly', bots); if (bots) $('modeSlotGear').classList.remove('shut'); (bots ? $('clsSlotGear') : $('clsSlotHome')).appendChild($('myCls'));
  const online = Net.active || id === 'pgOnline';
  $(id === 'pgOnline' ? 'modeSlotOnline' : 'modeSlotGear').appendChild($('modeRow'));
  $('modeRow').style.display = id === 'pgOnline' ? (Net.isHost ? '' : 'none') : (Net.active || Net.looking || G.quickPick || cls ? 'none' : '');
  const war = G.world || (G.warPick && !qd), seek = G.quickPick && !Net.active && !Net.looking && !war, name = qd ? 'Your class' : war ? (G.empty ? 'Free For All Teams' : 'Open war') : G.quickPick === 1 ? '1v1 Duels' : G.quickPick === 3 ? '3v3 Arena' : Masteries.open ? 'Your masteries' : Net.active && !qd ? 'Your weapons' : cls ? 'Choose your class' : 'Practice and bots';
  $('gearT').textContent = name; $('startBtn').style.display = Net.active || Net.looking || war || G.quickPick || cls ? 'none' : ''; if (war) $('modeRow').style.display = 'none';
  $('warGo').style.display = $('warNote').style.display = id === 'pgGear' && (war || seek) ? '' : 'none'; $('warGo').textContent = G.world ? 'BACK TO THE FIGHT' : war ? 'JOIN THE BATTLE' : G.quickPick === 1 ? 'FIND A DUEL' : 'FIND A MATCH';
  $('gearBack').innerHTML = Masteries.open || G.world ? '&larr; Back to the fight' : G.state === 'matchEnd' ? '&larr; Back to the results' : Net.active && !qd ? '&larr; Back to the lobby' : '&larr; Back';
  document.querySelectorAll('.modeBtn[data-n="0"]').forEach(b => b.style.display = online ? 'none' : '');
  $('modeSum').style.display = $('modeRow').style.display; $('modeFold').style.display = Net.isHost ? '' : 'none'; modeSum();
  $('menu').classList.toggle('gear', (id === 'pgGear' && G.step !== 'bots') || id === 'pgWeapons' || id === 'pgMast');
  if (id === 'pgGear' && !bots) { TreeUI.pick = false; MyClasses.ask = MyClasses.edit = ''; if (G.menuPage !== 'pgWeapons') { TreeUI.look = null; TreeUI.premade(false); } refreshCards(); }
  G.menuPage = id; $('menu').scrollTop = 0; Fit.run();
  if (id === 'pgOnline') Net.openList();
}
function setupMenu() {
  loadSettings(); LookUI.init(); MasterUI.init(); MyClasses.init(); MenuBack.init(); $('wepBack').onclick = () => showPage('pgGear');
  refreshCards();
  const sel = (cls, attr, val) => document.querySelectorAll(cls).forEach(x => x.classList.toggle('sel', x.dataset[attr] === String(val)));
  document.querySelectorAll('.diffBtn').forEach(b => b.onclick = () => { G.diff = b.dataset.d; sel('.diffBtn', 'd', G.diff); saveSettings(); });
  document.querySelectorAll('.modeBtn').forEach(b => b.onclick = () => { G.teamSize = +b.dataset.n; sel('.modeBtn', 'n', G.teamSize); saveSettings(); });
  document.querySelectorAll('.mapBtn').forEach(b => b.onclick = () => { G.mapPick = b.dataset.m; sel('.mapBtn', 'm', G.mapPick); saveSettings(); }); sel('.mapBtn', 'm', G.mapPick || 'temple');
  sel('.diffBtn', 'd', G.diff); sel('.modeBtn', 'n', G.teamSize);
  $('modeRow').addEventListener('click', modeSum); $('modeSum').onclick = () => { $('modeSlotGear').classList.toggle('shut'); modeSum(); }; modeSum();
  for (const id of ['sens', 'sens2']) { $(id).value = G.sens; $(id).oninput = (e) => { G.sens = parseFloat(e.target.value); $('sens').value = $('sens2').value = G.sens; saveSettings(); }; }
  { const e = $('ads'), n = $('adsN'), put = () => { e.value = Opt.v.aim; n.textContent = Math.round(Opt.v.aim * 100) + '%'; }; e.oninput = () => { Opt.v.aim = parseFloat(e.value); Opt.save(); put(); }; Opt.adsPut = put; }
  for (const id of ['vol', 'vol2']) { $(id).value = Sfx.volume; $(id).oninput = (e) => { Sfx.setVolume(parseFloat(e.target.value)); $('vol').value = $('vol2').value = Sfx.volume; saveSettings(); }; }
  $('lookSel').value = Gfx.real ? 'real' : 'paint'; $('lookSel').onchange = (e) => { G.look = e.target.value; saveSettings(); location.reload(); }; // (the whole look is built at the start: load afresh)
  for (const id of ['gfx', 'gfx2']) { $(id).value = Perf.mode; $(id).onchange = (e) => { Perf.set(e.target.value); $('gfx').value = $('gfx2').value = Perf.mode; saveSettings(); }; }
  for (const id of ['spk', 'spk2']) {
    $(id).value = Sfx.spk; $(id).onchange = (e) => { Sfx.setSpeakers(e.target.value); $('spk').value = $('spk2').value = Sfx.spk; saveSettings(); };
    $(id + 'T').onclick = () => { Sfx.testRound((n) => { $(id + 'T').textContent = n || 'Test'; }); };
  }
  for (const id of ['mus', 'mus2']) { $(id).value = Music.volume; $(id).oninput = (e) => { Music.setVolume(parseFloat(e.target.value)); $('mus').value = $('mus2').value = Music.volume; saveSettings(); if (G.state === 'menu' || G.state === 'matchEnd') Music.start(); }; }
  { const show = () => { for (const id of ['bas', 'bas2']) { $(id).value = Sfx.bass; $(id + 'N').textContent = Sfx.bass ? (Sfx.bass > 0 ? '+' : '−') + Math.abs(Sfx.bass) + ' dB' : 'normal'; } }; show(); for (const id of ['bas', 'bas2']) $(id).oninput = (e) => { Sfx.setBass(parseFloat(e.target.value)); show(); saveSettings(); }; }
  for (const id of ['crw', 'crw2']) { $(id).value = Crowd.volume; $(id).oninput = (e) => { Crowd.volume = parseFloat(e.target.value); $('crw').value = $('crw2').value = Crowd.volume; saveSettings(); }; }
  // the title music starts with your first click or key (browsers only allow sound after one)
  const kick = () => { if (G.state === 'menu' || G.state === 'matchEnd') Music.start(); };
  document.addEventListener('pointerdown', kick); document.addEventListener('keydown', kick);
  $('fov').value = G.fov; $('fov').oninput = (e) => { G.fov = parseFloat(e.target.value); saveSettings(); };
  $('startBtn').onclick = () => { Sfx.init(); if (Net.active) return; startMatch(); };
  const calm = () => { Sfx.init(); if (Net.queued) return; if (G.warPick) { Net.leave(); G.warPick = false; } G.quickPick = 0; $('warMsg').textContent = ''; }; // (still looking for the war, and now something else)
  $('goJeddy').onclick = () => { calm(); if (!Net.active) Jeddy.start(); };
  $('goBots').onclick = () => { calm(); G.step = 'bots'; showPage('pgGear'); };
  $('clsNext').onclick = () => { Sfx.init(); if (Masteries.open) return Masteries.back(); showPage(G.menuRoot || 'pgHome'); };
  $('goModes').onclick = () => { Sfx.init(); showPage('pgModes'); }; $('modesBack').onclick = () => { calm(); showPage('pgHome'); }; $('mastGo').onclick = () => { Sfx.init(); Masteries.enter(); }; $('goClass').onclick = () => $('clsChange').click();
  $('goHow').onclick = () => { const b = $('howBox'), open = b.classList.toggle('hidden'); $('goHow').setAttribute('aria-expanded', String(!open)); if (!open) b.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
  $('preBtn').onclick = () => { Sfx.init(); Sfx.play('tick', 0.5); TreeUI.premade(!$('classes').classList.contains('open')); };
  // the list of weapons lies over the page: a click beside it closes it (Escape: pages.js)
  const shutLists = (e) => { if ($('pgGear').classList.contains('hidden')) return; const at = e.target; if (TreeUI.pick && !(at.closest && at.closest('#wBox'))) { TreeUI.pick = false; refreshCards(); } };
  document.addEventListener('pointerdown', shutLists); $('clsChange').onclick = () => { calm(); G.step = 'class'; showPage('pgGear'); };
  // "make sure you pick your class": over every PLAY button of the main menu, with a box to be rid of it for good
  const askClass = (go) => {
    let no = false; try { no = localStorage.getItem('emberfall.clsAsk') === 'no'; } catch (e) { } if (no) return go(); const box = $('clsAsk'); $('clsAskB').innerHTML = $('myClsB').innerHTML; $('clsAskNo').checked = false; box.classList.remove('hidden');
    const shut = () => { box.classList.add('hidden'); document.removeEventListener('keydown', key, true); if ($('clsAskNo').checked) try { localStorage.setItem('emberfall.clsAsk', 'no'); } catch (e) { } }, key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } };
    document.addEventListener('keydown', key, true); $('clsAskGo').onclick = () => { shut(); go(); }; $('clsAskCh').onclick = () => { shut(); $('clsChange').click(); }; box.onclick = (e) => { if (e.target === box) shut(); }; $('clsAskGo').focus();
  };
  for (const [id, m] of [['goDuel', 1], ['goArena', 3]]) $(id).onclick = () => { if (Net.queued) return Net.stopFinding(); calm(); askClass(() => Net.findMatch(m)); };
  $('goWar').onclick = () => { if (Net.queued) return Net.stopFinding(); calm(); askClass(() => { G.warPick = true; G.empty = false; Net.crowdStart(true); Net.joinWar(); }); };
  $('goEmpty').onclick = () => { if (Net.queued) return Net.stopFinding(); calm(); askClass(() => { G.warPick = true; G.empty = true; Net.crowdStart(true); Net.joinWar(); }); };
  $('warGo').onclick = () => { Sfx.init(); if (G.world) resume(); else if (G.quickPick) Net.findMatch(G.quickPick); else Net.joinWar(); };
  $('warGear').onclick = () => { $('pause').classList.add('hidden'); $('menu').classList.remove('hidden'); showPage('pgGear'); }; // (the war goes on meanwhile)
  $('goOnline').onclick = () => { calm(); if (!Net.active) { G.teamSize = 3; document.querySelectorAll('.modeBtn').forEach(x => x.classList.toggle('sel', x.dataset.n === '3')); } showPage('pgOnline'); };
  $('endLeave').onclick = () => { Net.leave(); toMenu(); };
  $('onlineBack').onclick = () => { if (Net.active) Net.leave(); showPage('pgModes'); };
  $('gearBack').onclick = () => { if (Masteries.open) return Masteries.back(); if (G.world) return resume(); if (G.state === 'matchEnd') { $('menu').classList.add('hidden'); $('endScreen').classList.remove('hidden'); return; } if (Net.queued) return showPage(G.menuRoot || 'pgHome'); const bots = G.step !== 'class'; G.quickPick = 0; if (G.warPick) Net.leave(); G.warPick = false; showPage(Net.active ? 'pgOnline' : bots ? 'pgModes' : G.menuRoot || 'pgHome'); };
  $('mpGear').onclick = () => showPage('pgGear');
  $('mpStartBtn').onclick = () => { Sfx.init(); if (!Net.isHost) return; if (G.teamSize === 3 && $('mpFill').checked) Net.findForLobby(); else startMatch(); };
  $('rematchBtn').onclick = () => { Sfx.init(); if (Net.isClient) return; G.soloQuick = G.soloMatch || 0; G.jeddyNext = !!G.jeddy; startMatch(); G.soloQuick = 0; }; // (a duel or 3v3 against bots stays one)
  $('menuBtn').onclick = () => { if (!Net.q) return toMenu(); $('endScreen').classList.add('hidden'); $('menu').classList.remove('hidden'); showPage('pgGear'); }; // (after a quick match the next one starts by itself)
  $('giveUp').onclick = () => { resume(); if (Net.isClient) Net.giveUp(); else G.giveUp(G.player); };
  $('quitBtn').onclick = () => { if (G.warm) { /* back to the waiting room, the search goes on */ } else if (Net.isClient || G.world || Net.q || Net.looking) Net.leave(); toMenu(); };
  $('resumeBtn').onclick = () => resume();
  Opt.init(); Net.setupMenu();
  showPage('pgHome');
}
function toMenu() {
  const warm = G.warm; G.warm = 0;
  GameChat.close(); HoldCast.stop(); const w = G.world, qd = Net.queued; G.world = false; if (!qd) G.warPick = G.empty = false; Masteries.open = false; showBoard(false);
  const k = G.quickPick; if (!Net.q && !Net.looking) G.quickPick = 0; showPage(Net.q || Net.looking || qd ? G.menuRoot || 'pgModes' : Net.active ? 'pgOnline' : G.jeddy ? 'pgModes' : w || k || G.practice === undefined ? 'pgHome' : (G.step = 'bots', 'pgGear'));
  G.netPaused = false; if (Net.isHost && G.state !== 'menu' && !warm) Net.backToLobby();
  clearArena(); for (const f of G.fighters) dropFighter(f); G.fighters = []; G.player = null; Jeddy.stop(); G.jeddy = false;
  G.state = 'menu'; Music.start(); $('menu').classList.remove('hidden'); $('hud').classList.add('hidden'); $('endScreen').classList.add('hidden'); $('pause').classList.add('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

const BOT_NAMES = ['Aldric', 'Mira', 'Thorne', 'Isolde', 'Garrick', 'Sable', 'Rowan', 'Veyra', 'Bram', 'Kael', 'Lyra', 'Dorn', 'Ysolt', 'Corvin', 'Hale', 'Brynn', 'Orrin', 'Talia', 'Wulfric', 'Edda', 'Joren', 'Sunniva', 'Osric', 'Maelle'];

// Team war: 10 against 10 on the big battlefield. The fallen come back at their camp; most kills wins.
const WAR = { size: 10, kills: 75, time: 720, respawn: 5, safe: 3 };
// The open war (online, always on): the first team to 100 kills wins, 15 seconds of score board, then the next one starts by itself.
const WORLD = { kills: 100, time: 1800, pause: 15 };
// Free For All Teams (user, 2026-12-22; first called the empty war, G.empty): the same without kill goal or clock, and only a few bots until players come (fewBots in net.js). Vacant places are fighters that are `gone`: never alive, drawn, listed or revived.
const EMPTY = { kills: 1e9, time: 3.6e6 }, emptyWar = () => !!(G.world && G.empty);
const vacant = (team) => { const f = new Fighter(team, ['gsword', 'hatchet'], '', false); f.gone = true; return f; };
const warName = () => emptyWar() ? 'FREE FOR ALL TEAMS' : G.world ? 'THE OPEN WAR' : 'TEAM WAR';
const warGoal = () => emptyWar() ? EMPTY.kills : G.world ? WORLD.kills : WAR.kills, warTime = () => emptyWar() ? EMPTY.time : G.world ? WORLD.time : WAR.time;
const warRules = () => emptyWar() ? `Two teams, no end: players come and go · you come back ${WAR.respawn} s after you fall` : `First team to ${warGoal()} kills · you come back ${WAR.respawn} s after you fall`;
const campOf = (t) => G.flip ? 1 - t : t; // (whoever took the war over from a red host sees the camps the other way round)
// Put another fighter in someone's place: a player for a bot, a bot for a player, or the same player with new weapons
function replaceFighter(i, f, keep) {
  const o = G.fighters[i]; if (keep) f.stats = o.stats;
  dropFighter(o); o.alive = false; o.ctrl = null; o.act = null;
  G.fighters[i] = f; scene.add(f.group); if (G.player === o) G.player = f; if (G.playerTarget === o) G.playerTarget = null;
  for (const e of G.fighters) { if (e.softTarget === o) e.softTarget = null; if (e.ctrl && e.ctrl.target === o) e.ctrl.target = null; }
  buildHud();
}
function newWar() {
  for (const f of G.fighters.slice()) Net.regear(f);
  for (const f of G.fighters) { f.stats = { kills: 0, deaths: 0, assists: 0, dmg: 0, heal: 0 }; f.hurtBy = {}; }
  G.scores = [0, 0]; startRound();
}
const WARM_BACK = 3; // (s until you are back in a warm-up)
function respawn(f) {
  if (G.world) f = Net.regear(f);
  const s = G.map.spawns(campOf(f.team), Math.floor(Math.random() * (G.warm ? 3 : 10))); f.reset(s.p, s.yaw); f.safeT = G.time + WAR.safe; if (f.ctrl) f.ctrl.reset();
  if (f === G.player) { G.camYaw = s.yaw; G.camPitch = 0.22; G.playerTarget = null; mouse.l = false; }
}
function endWar() {
  const w = G.scores[0] === G.scores[1] ? -1 : G.scores[0] > G.scores[1] ? 0 : 1, why = G.roundTime <= 0 ? 'time up: most kills' : '';
  G.state = 'roundEnd'; G.stateT = 4; if (Net.isHost) Net.roundEnd(w, why); showRoundEnd(w, why);
}
function startMatch() {
  G.warm = G.warmNext || 0; G.warmNext = 0; if (G.warm) G.netPaused = false; $('pause').classList.add('hidden'); // (G.warm = 1 or 3: a warm-up while the search goes on, net.js)
  Purse.reset();
  for (const f of G.fighters) dropFighter(f);
  G.fighters = []; Jeddy.stop(); G.jeddy = !!G.jeddyNext; G.jeddyNext = false;
  const names = shuffle(BOT_NAMES.slice());
  const quick = G.warm || (Net.q ? Net.q.mode : G.soloQuick || 0), n = G.jeddy ? 1 : G.world ? WAR.size : quick || G.teamSize; G.flip = false; G.soloMatch = Net.q ? 0 : quick;
  G.practice = n === 0; G.noCds = false; G.dpsLog = []; G.dpsTotal = 0;
  G.ffa = n === 8; // free-for-all: 8 fighters, everyone on their own
  G.war = n === WAR.size; G.map = useMap(scene, G.war || G.jeddy ? 'war' : quick ? 'temple' : G.mapPick || 'temple');
  const p = new Fighter(0, G.jeddy ? Jeddy.WIDS.slice() : G.playerWeapons.slice(), Net.isHost ? Net.name : G.jeddy ? 'Jeddy' : 'You', true); G.player = p; p.human = true;
  const allies = [], enemies = [];
  if (G.jeddy) enemies.push(...Jeddy.make()); // (jeddy.js)
  else if (G.ffa) {
    // free-for-all: you are team 0, every friend and bot gets a team of their own
    const fr = Net.isHost ? Net.friendFighters(true) : [];
    enemies.push(...fr);
    const used = new Set([G.playerWeapons[0], ...fr.map(f => f.wids[0])]);
    for (let t = 1 + fr.length; t < 8; t++) enemies.push(new Fighter(t, botLoadout(used.size >= WEAPON_ORDER.length ? new Set() : used), names.pop(), false));
  } else if (Net.isHost) {
    // online: friends take their team's places, bots fill the rest
    G.practice = false;
    const fr = Net.friendFighters();
    allies.push(...fr.filter(f => f.team === 0)); enemies.push(...fr.filter(f => f.team === 1));
    const size = Math.max(n || 1, allies.length + 1, enemies.length);
    const used = new Set([G.playerWeapons[0], ...allies.map(f => f.wids[0])]);
    while (allies.length + 1 < size) allies.push(emptyWar() ? vacant(0) : new Fighter(0, botLoadout(used), names.pop(), false));
    const used2 = new Set(enemies.map(f => f.wids[0]));
    while (enemies.length < size) enemies.push(emptyWar() ? vacant(1) : new Fighter(1, botLoadout(used2), names.pop(), false));
  } else if (emptyWar()) { // (no connection: alone on the field)
    for (let i = 1; i < n; i++) allies.push(vacant(0)); for (let i = 0; i < n; i++) enemies.push(vacant(1));
  } else if (G.practice) {
    enemies.push(new Fighter(1, ['sns'], 'Training Dummy', false), new Fighter(1, ['ice'], COOL_NAME(false), false)); enemies[1].coolDummy = true; G.coolBeam(enemies[1]); enemies.push(new BeastFighter(), Tour.add()); // (beast.js, tourbot.js)
  } else {
    const used = new Set([G.playerWeapons[0]]);
    for (let i = 1; i < n; i++) allies.push(new Fighter(0, botLoadout(used), names.pop(), false));
    const used2 = new Set();
    for (let i = 0; i < n; i++) enemies.push(new Fighter(1, botLoadout(used2), names.pop(), false));
  }
  if (G.war) enemies.push(Cinder.add()); // (always the last one)
  G.fighters = [p, ...allies, ...enemies];
  for (const f of G.fighters) { scene.add(f.group); if (!f.isPlayer && !f.ctrl && !f.gone) { if (f.boss) new WarMind(f); else if (f.beast) new BeastMind(f, BEAST_AT()); else if (f.tour) new TourMind(f); else if (G.practice) new Dummy(f); else new Bot(f, G.world || quick ? 'normal' : G.diff); } }
  $('dps').classList.toggle('hidden', !G.practice);
  G.scores = G.ffa ? new Array(8).fill(0) : [0, 0]; G.round = 1; Music.stop();
  $('menu').classList.add('hidden'); $('endScreen').classList.add('hidden'); $('hud').classList.remove('hidden');
  buildHud();
  if (Net.isHost) Net.sendStart();
  startRound();
  lockPointer();
}
// A bot's two weapons: a main weapon nobody else on its team uses, usually paired melee + ranged.
// Free-for-all spawns: eight places in a ring around the middle, each facing the center
function ffaSpawns() {
  const out = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + Math.PI; let p = null;
    for (const r of [22, 20, 24, 18, 26, 12, 10]) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (!Phys.inside(x, z, groundH(x, z) + 0.5, 0.7)) { p = new V3(x, 0, z); break; } }
    if (!p) p = new V3(Math.sin(a) * 9, 0, Math.cos(a) * 9);
    out.push({ p, yaw: yawTo(p, new V3(0, 0, 0)) });
  }
  return out;
}
function botLoadout(used) {
  const solo = !G.world && G.teamSize < 2, CL = solo ? CLASSES.filter(c => !c.team) : CLASSES, all = [...new Set(CL.flatMap(c => c.wids))]; // (no healer among the bots when nobody is there to be healed)
  if (Math.random() < 0.7) {
    const free = CL.filter(c => !c.wids.some(w => used.has(w))), c = pick(free.length ? free : CL);
    c.wids.forEach(w => used.add(w)); return Math.random() < 0.5 ? c.wids.slice() : c.wids.slice().reverse();
  }
  const main = pick(all.filter(w => !used.has(w)).length ? all.filter(w => !used.has(w)) : all); used.add(main);
  return [main, pick(all.filter(w => w !== main))];
}
// Takes something out of the world and gives its shapes back to the graphics card (every match used to leave its fighters behind in memory).
// A shape that others still use is simply sent to the card again when it is next drawn.
function dropMesh(m) { if (!m) return; scene.remove(m); m.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.skeleton) o.skeleton.dispose(); }); }
function dropFighter(f) { f.dropped = true; if (typeof BloodEyes !== 'undefined') BloodEyes.drop(f); dropMesh(f.group); if (f.trail) dropMesh(f.trail.mesh); dropMesh(f.hbox); }
function clearArena() {
  for (const p of G.projectiles) dropMesh(p.mesh);
  for (const h of G.hazards) dropMesh(h.mesh);
  G.projectiles = []; G.hazards = []; G.timers = []; G.fx.clear();
  Nums.clear(); IceBars.clear(); Sting.clear(); Catches.clear(); Recap.clear();
}
function startRound() {
  if (Net.q) Net.seatWaiting();
  showBoard(false);
  clearArena(); G.roundId++;
  const idx = [0, 0]; // (1v1 uses the middle spawn)
  const ring = G.ffa ? ffaSpawns() : null;
  Cinder.froze = null; if (!G.jeddy) G.fighters.forEach((f, i) => {
    if (f.boss) { Cinder.start(f); return; }
    if (ring) { const s = ring[i % ring.length]; f.reset(s.p, s.yaw); }
    else { const s = G.map.spawns(campOf(f.team), idx[f.team]++); f.reset(s.p, s.yaw); }
    f.safeT = 0;
    if (f.ctrl) f.ctrl.reset();
  });
  if (G.practice) { const d = G.fighters[1]; d.reset(new V3(0, 0, -10), 0); const c = G.fighters[2]; if (c) c.reset(new V3(...COOL_AT), 0); const m = G.fighters[3]; if (m && m.beast) { m.reset(m.ctrl.home, -2.2); m.ctrl.reset(); } const s = Tour.bot(); if (s) s.reset(new V3(...Tour.AT), 0); G.player.reset(new V3(0, 0, -16.2), 0); } if ($('tour')) Tour.card();
  G.camYaw = G.player.yaw; G.camPitch = 0.22; G.playerTarget = null;
  G.roundTime = G.war ? warTime() : G.ROUND_LEN; G.state = 'countdown'; G.stateT = 3.5; G.lastTick = 4;
  if (G.jeddy) { Jeddy.place(); G.camYaw = G.player.yaw; }
  else if (G.practice) { G.camYaw = 0; G.msg('PRACTICE', 'Nothing here hurts you, not even the beast · hit the Cooldown Dummy in the blue light on your right to turn cooldowns off, or the Switch Weapons bot in the gold light on your left to try every weapon · Esc to leave', 3.4); }
  else if (G.war) G.msg(warName(), warRules(), 3.4);
  else if (G.warm) { G.stateT = 1; G.lastTick = 0; G.msg('WARM-UP', 'Nothing counts, you come back when you fall · the match starts when everyone is here', 4); }
  else G.msg('ROUND ' + G.round, G.ffa ? `Free for all · last one standing · first to ${G.WIN_ROUNDS}` : `${G.scores[0]} - ${G.scores[1]}  ·  first to ${G.WIN_ROUNDS}`, 3.4);
  if (Net.isHost) Net.roundStart();
}
// Training dummy: stands still, faces you, heals back to full 3 s after you stop hitting it, never dies.
class Dummy {
  constructor(f) { this.f = f; f.ctrl = this; f.isDummy = true; this.target = null; }
  reset() { }
  threat() { }
  update() {
    const f = this.f; f.moveDir.set(0, 0, 0); f.rmb = false;
    if (G.player) f.faceYaw = yawTo(f.pos, G.player.pos);
    if (G.time - (f.lastHitT || 0) > 3 && f.hp < f.maxHp) { f.hp = f.maxHp; f.st = {}; }
  }
}
// The cooldown dummy: hit it and your skills have no cooldown, hit it again and they are back to normal. (A skill that hits several times counts once.)
// It stands in view from where you start, but far enough from the training dummy (21 m, off to the side) that nothing you do to one reaches the other, under a column of light: blue = normal, green = no cooldowns.
const COOL_AT = [-14, 0, 6], COOL_COL = (on) => (on ? 0x40ff80 : 0x58a8ff), COOL_NAME = (on) => 'Cooldown Dummy: ' + (on ? 'COOLDOWNS OFF' : 'hit me');
G.coolHit = (d) => {
  const was = d.coolT; d.coolT = G.time; if (was != null && G.time - was < 1) return;
  G.noCds = !G.noCds; d.name = COOL_NAME(G.noCds); if (d.beam) d.beam.material.uniforms.c.value.setHex(COOL_COL(G.noCds)); const el = document.querySelector('#pl_' + d.id + ' .plName'); if (el) el.textContent = d.name;
  G.msg(G.noCds ? 'COOLDOWNS OFF' : 'COOLDOWNS ON', G.noCds ? 'Hit the dummy again for normal cooldowns' : 'Back to normal', 1.8); G.fx.ring(d.pos, 1.8, COOL_COL(G.noCds)); Sfx.play('tick', 1);
};
G.coolBeam = (d) => {
  const m = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(COOL_COL(false)) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float h; void main() { h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float h; uniform vec3 c; void main() { gl_FragColor = vec4(c, 0.42 * pow(1.0 - h, 1.6)); }' });
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 9, 32, 1, true), m); b.position.y = 4.5; d.group.add(b); d.beam = b;
};
G.noCooldowns = (f) => { for (const w in f.cdsBy) for (const k in f.cdsBy[w]) f.cdsBy[w][k] = 0; };
// practice: the dummy can't die, and the damage meter records your hits
G.practiceHit = (src, tgt, dmg) => {
  if (!G.practice) return;
  if (tgt.tour) { tgt.lastHitT = G.time; tgt.hp = tgt.maxHp; if (src === G.player) Tour.hit(tgt); return; }
  if (tgt.coolDummy) { tgt.lastHitT = G.time; tgt.hp = Math.max(tgt.hp, 1); if (src === G.player) G.coolHit(tgt); return; }
  if (src === G.player) { G.dpsLog.push({ t: G.time, d: dmg }); G.dpsTotal += dmg; G.lastHitDmg = dmg; }
  if (tgt.isDummy) { tgt.lastHitT = G.time; if (tgt.hp <= 0) tgt.hp = tgt.maxHp; }
};
function endRound(winner, why) {
  G.state = 'roundEnd'; G.stateT = 4;
  if (winner >= 0) G.scores[winner]++;
  if (Net.isHost) Net.roundEnd(winner, why);
  showRoundEnd(winner, why);
}
function showRoundEnd(winner, why) {
  Sfx.play('round', 1);
  const mine = G.player ? G.player.team : 0;
  const wf = G.fighters.find(f => f.team === winner);
  const name = G.ffa ? (winner === mine ? 'YOU' : winner >= 0 && wf ? wf.name.toUpperCase() : 'NOBODY') : winner === 0 ? 'YOUR TEAM' : winner === 1 ? 'ENEMY TEAM' : 'NOBODY';
  const matchOver = G.war || G.scores.some(s => s >= G.WIN_ROUNDS);
  if (G.war) G.msg(winner === mine ? 'THE FIELD IS YOURS' : winner >= 0 ? 'THE FIELD IS LOST' : 'DRAW', `${G.scores[0]} - ${G.scores[1]}${why ? ' · ' + why : ''}`, 3.8);
  else G.msg(winner === mine ? 'ROUND WON' : winner >= 0 ? 'ROUND LOST' : 'DRAW', `${name} ${G.ffa && winner === mine ? 'take' : 'takes'} round ${G.round}${why ? ' · ' + why : ''}`, 3.8);
  $('bigMsg').className = winner === mine ? 'win' : winner >= 0 ? 'lose' : '';
  if (matchOver && G.world && !emptyWar()) { const n = Purse.earn(winner === mine, true); if (n) setTimeout(() => G.msg('', `+${n} seeds for this war`, 2.5), 4200); }
  if (matchOver) G.stateT = G.world ? WORLD.pause : 3;
  G.lastWin = winner === mine ? 'Your team won' : winner >= 0 ? 'The enemy team won' : 'A draw';
  setTimeout(() => { if (G.state === 'roundEnd') { $('board').classList.add('low'); showBoard(true); } }, 900); // the numbers so far, until the next round
}
function endButtons() { $('rematchBtn').style.display = Net.isClient || Net.q ? 'none' : ''; $('endWait').style.display = Net.isClient || Net.q ? '' : 'none'; $('endLeave').style.display = Net.q ? '' : 'none'; $('endWait').textContent = 'Waiting for the host to start the next match…'; }
function endMatch(draw) { // draw: why nobody won (somebody left a duel and did not come back)
  GameChat.close(); HoldCast.stop(); G.state = 'matchEnd'; G.netPaused = false; showBoard(false); $('pause').classList.add('hidden');
  if (Net.isHost) Net.matchEnd(); Net.duelOver();
  endButtons(); Recap.clear();
  if (document.pointerLockElement) document.exitPointerLock();
  const mine = G.player ? G.player.team : 0, top = Math.max(...G.scores.filter((s, t) => t !== mine), 0);
  const won = !draw && G.scores[mine] > top;
  $('endTitle').textContent = draw ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT'; $('endTitle').className = draw ? '' : won ? 'win' : 'lose';
  $('endScore').textContent = G.ffa ? `You ${G.scores[mine]} – best of the rest ${top}` : `${G.scores[0]} – ${G.scores[1]}`; if (draw) $('endScore').textContent = draw;
  $('endTable').innerHTML = scoreTable(); { const n = G.jeddy ? 0 : Purse.earn(won, true); $('endSeeds').innerHTML = n ? `<i class="seed"></i>+${n} seeds <small>(${Purse.seeds} in all)</small>` : ''; $('endMast').innerHTML = G.jeddy ? '' : Mastery.endHtml(); }
  $('endScreen').classList.remove('hidden');
  Sfx.play(won ? 'win' : 'lose', 1);
  setTimeout(() => { if (G.state === 'matchEnd') Music.start(); }, 2500);
}
// Everyone's numbers, team by team (free-for-all: one list, best first)
function scoreTable() {
  const max = Math.max(1, ...G.fighters.map(f => f.stats.dmg)), mine = G.player ? G.player.team : 0;
  const row = (f) => { const s = f.stats; return `<tr class="${f === G.player ? 'me' : ''}${f.alive ? '' : ' dead'}"><td class="sbW">${f.wids.map((w, i) => wIc(w, i === f.wi ? '' : 'off')).join('')}</td><td class="sbN">${f.name}${Mastery.badge(Mastery.best(f))}</td><td class="sbK">${s.kills}</td><td>${s.deaths}</td><td>${s.assists}</td><td class="sbD"><i style="width:${s.dmg / max * 100}%"></i><b>${Math.round(s.dmg).toLocaleString('en-US')}</b></td><td>${Math.round(s.heal).toLocaleString('en-US')}</td></tr>`; };
  const head = (name, team, list) => `<tbody style="--t:${TEAM_CSS[team]}"><tr class="sbT"><th colspan="2">${name}</th><th>Kills</th><th>Deaths</th><th>Assists</th><th>Damage</th><th>Healing</th></tr>${list.map(row).join('')}</tbody>`;
  const best = (a, b) => b.stats.kills - a.stats.kills || b.stats.dmg - a.stats.dmg, all = G.fighters.filter(f => !f.gone && !f.boss).sort(best);
  if (G.ffa) return head('Free for all', mine, all);
  return [0, 1].map(t => head(t === mine ? 'Your team' : 'Enemy team', t, all.filter(f => f.team === t))).join('');
}
function showBoard(on) { const b = $('board'); if (on) b.innerHTML = `${G.world && G.state === 'roundEnd' ? `<div class="bdH"><b>${G.lastWin} ${G.scores[0]} - ${G.scores[1]}</b> · next war in <span id="bdT">${Math.max(0, Math.ceil(G.stateT))}</span> s</div>` : ''}<table class="sb">${scoreTable()}</table>`; b.classList.toggle('big', !!G.war); b.classList.toggle('hidden', !on); }

// ================= input =================
const HEAVY = { from: 0.22, full: 0.82 }; // how long the button is held (s): from here a light heavy attack, from there the full one, which comes by itself
const keys = {}; const mouse = { l: false, r: false, lDown: 0, lAt: 0, again: false };
function lockPointer() { const c = renderer.domElement; if (c.requestPointerLock) { try { const r = c.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { } } }
function playing() { return G.state === 'fight' || G.state === 'countdown' || G.state === 'roundEnd'; }
function pause() { if (!playing() || G.netPaused) return; Masteries.btn(); $('quitBtn').textContent = G.warm ? 'Back to the search' : 'Leave match'; mouse.r = false; if (Net.active || G.world) { G.netPaused = true; $('warGear').style.display = G.world ? '' : 'none'; $('giveUp').style.display = emptyWar() ? '' : 'none'; $('pause').classList.remove('hidden'); mouse.l = mouse.r = false; for (const k in keys) keys[k] = false; return; } G.prevState = G.state; G.state = 'paused'; $('warGear').style.display = 'none'; $('pause').classList.remove('hidden'); mouse.l = mouse.r = false; for (const k in keys) keys[k] = false; }
function resume() { if (Masteries.open) return Masteries.back(); if (G.netPaused) { G.netPaused = false; if (G.world) { $('menu').classList.add('hidden'); Net.applyGear(); } $('pause').classList.add('hidden'); lockPointer(); return; } if (G.state !== 'paused') return; G.state = G.prevState; $('pause').classList.add('hidden'); lockPointer(); }
// Chat during an online match: Enter opens the box, Enter sends (or closes it when empty), Esc or a click goes back to the fight.
// You can still look around while typing; your keys only write. Lines fade after a while and come back when the box is open.
const GameChat = {
  on: false, esc: -1e9,
  add(from, text) {
    const f = G.fighters.find(x => x.name === from), d = document.createElement('div'), b = document.createElement('b'), log = $('gLog');
    b.textContent = from + ': '; if (f) b.style.color = TEAM_CSS[f.team]; d.append(b, text); // (as plain text: nobody can slip code in)
    log.appendChild(d); while (log.children.length > 30) log.firstChild.remove(); log.scrollTop = log.scrollHeight;
    setTimeout(() => d.classList.add('old'), 12000); if (f !== G.player) Sfx.play('pick', 0.6);
  },
  clear() { $('gLog').innerHTML = ''; this.close(); },
  open() {
    if (this.on) return; if (!Net.active) { G.msg('', 'Chat works in online matches', 1.6); return; }
    this.on = true; HoldCast.stop(); for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; if (G.player) G.player.charging = false; showBoard(false);
    $('gchat').classList.add('open'); $('gIn').value = ''; $('gIn').focus(); $('gLog').scrollTop = $('gLog').scrollHeight;
  },
  close() { if (!this.on) return; this.on = false; $('gchat').classList.remove('open'); $('gIn').blur(); },
  setup() {
    const i = $('gIn');
    i.addEventListener('keydown', (e) => {
      e.stopPropagation(); if (e.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); Net.chat(i.value); this.close(); } else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); this.esc = performance.now(); this.close(); }
    });
    i.addEventListener('keyup', (e) => e.stopPropagation());
    i.addEventListener('blur', () => this.close());
  }
};
// Skills you put on the ground: hold the key and a circle shows where it will go, let go to cast there. A quick tap casts at once.
// Right mouse puts it away. You can walk, roll and hit while you hold it.
const HoldCast = {
  k: null, mesh: null, key: '',
  down(k) {
    const f = G.player, ab = f.kit[f.wid][k]; this.stop(); if (ab.holdAim && f.alive) { this.thr = k; return f.press('ability', k); } // (javelin: held to aim, thrown when you let go)
    if (!ab.place || Opt.v.quick || !f.alive || f.has('fu_' + k) || waitFor(f, k) > QUEUE.cd || lacksMana(f, ab)) return f.press('ability', k);
    this.k = k; this.draw();
  },
  up(k) { if (this.thr === k) { this.thr = null; if (G.player) G.player.press('release', k); return; } if (this.k !== k) return; this.stop(); if (G.player && G.state === 'fight' && !G.netPaused) G.player.press('ability', k); },
  stop() { this.k = null; this.clear(); if (this.thr) { const k = this.thr; this.thr = null; if (G.player && G.state === 'fight') G.player.press('release', k + 'x'); } }, // (x: called off)
  clear() { if (this.mesh) { scene.remove(this.mesh); this.mesh.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); this.mesh = null; } this.key = ''; document.querySelectorAll('.slot.aim').forEach(s => s.classList.remove('aim')); },
  draw() { // (every frame)
    if (!this.k) return; const f = G.player; if (!f || !f.alive || G.netPaused || G.state !== 'fight') return this.stop();
    const ab = f.kit[f.wid][this.k]; if (!ab.place) return this.clear(); // (switched weapon while holding)
    const [reach, r, col] = ab.place, p = f.getAimGround(reach), key = ab.id + p.x.toFixed(2) + ',' + p.z.toFixed(2); if (key === this.key) return;
    this.clear(); this.key = key; const g = this.mesh = new THREE.Group(), mat = (o) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
    g.add(landMesh(p, 0.01, r, mat(0.28), 0.11, false, 40), landMesh(p, r - 0.16, r, mat(0.95), 0.13, false, 60), landMesh(p, 0.01, 0.16, mat(0.9), 0.13, true, 12)); scene.add(g); const s = $('slot_' + this.k); if (s) s.classList.add('aim');
  }
};
let zoomSave = 0;
function setupInput() {
  GameChat.setup();
  const down = (e, code) => { // [code]: what this key does (options.js), whatever key it is
    if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
    if (code === 'Tab') { e.preventDefault(); if (G.player && playing()) { keys.Tab = true; $('board').classList.remove('low'); showBoard(true); } }
    if (e.repeat) return;
    if (code) keys[code] = true;
    const f = G.player;
    if (e.code === 'Escape') { if (G.state === 'paused' || G.netPaused) resume(); return; }
    if (G.netPaused) return;
    if ((code === 'Enter' || code === 'NumpadEnter') && playing()) { e.preventDefault(); keys[code] = false; GameChat.open(); return; }
    if (code === 'KeyH' && G.player) { G.showHitboxes = !G.showHitboxes; G.msg('', G.showHitboxes ? `Hitboxes shown (${Keys.label('KeyH')} to hide)` : 'Hitboxes hidden', 1.2); return; }
    if (!f || G.state !== 'fight') return;
    if (code === 'KeyQ') HoldCast.down('q');
    else if (code === 'KeyR') HoldCast.down('r');
    else if (code === 'KeyF') HoldCast.down('f');
    else if (code === 'KeyE') f.press('potion');
    else if (code === 'KeyT' && G.practice) { G.dpsLog = []; G.dpsTotal = 0; G.lastHitDmg = 0; }
    else if (code === 'Digit1') f.press('swap', Opt.v.swap === 'two' ? 0 : undefined); // 1 = switch to your other weapon, or (Settings, Keys) 1 and 2 = one key for each weapon
    else if (code === 'Digit2') { if (Opt.v.swap === 'two') f.press('swap', 1); }
    else if (code === 'KeyC') f.press('low', 1); // crouch
    else if (code === 'KeyZ') f.press('low', 2); // flat on the ground
    else if (code === 'KeyG') f.press('use', 1); // wood, herbs, ballistas in the big wars (siege.js)
    else if (code === 'Space') { if (f.tryJump()) Sfx3(f, 'jump'); }
    else if (code === 'ShiftLeft' || code === 'ShiftRight') { f.press('dodge', (G.keyDir && G.keyDir.lengthSq() > 0.01 ? G.keyDir : fwd(G.camYaw).negate()).clone()); }
  };
  const up = (e, code) => { keys[code] = false; const hk = { KeyQ: 'q', KeyR: 'r', KeyF: 'f' }[code]; if (hk) HoldCast.up(hk); if (code === 'KeyG' && G.player && G.war) G.player.press('use', 0); if (code === 'Tab' && !(G.world && G.state === 'roundEnd')) showBoard(false); };
  document.addEventListener('keydown', (e) => down(e, Keys.of(e.code))); document.addEventListener('keyup', (e) => up(e, Keys.of(e.code)));
  // the wheel button and the two buttons at the side of the mouse can be keys as well
  const extra = (e, go) => { if (![1, 3, 4].includes(e.button) || !document.pointerLockElement || GameChat.on) return; e.preventDefault(); const c = 'Mouse' + e.button, a = Keys.of(c); if (a !== c) go(e, a); };
  document.addEventListener('mousedown', (e) => extra(e, down)); document.addEventListener('mouseup', (e) => extra(e, up));
  document.addEventListener('wheel', (e) => { if (!document.pointerLockElement || GameChat.on || !playing() || Math.abs(e.deltaY) < 1) return; G.camDist = clamp(G.camDist * (1 + clamp(e.deltaY * (e.deltaMode ? 33 : 1), -100, 100) * 0.0013), ...CAM_ZOOM); clearTimeout(zoomSave); zoomSave = setTimeout(saveSettings, 800); }, { passive: true }); // the wheel moves the camera in and out
  const c = renderer.domElement;
  c.addEventListener('mousedown', (e) => {
    GameChat.close();
    if (!document.pointerLockElement) { if (playing()) lockPointer(); return; }
    if (e.button === 0) { mouse.l = true; mouse.lDown = mouse.lAt = G.time; mouse.again = false; if (G.player && G.player.alive && G.player.W.autoFire) G.player.tryLight(); }
    if (e.button === 2) { mouse.r = Opt.v.toggle ? !mouse.r : true; HoldCast.stop(); }
    if (G.player && !G.player.alive && e.button === 0) G.specIdx++;
  });
  document.addEventListener('mouseup', (e) => {
    if (e.button === 0 && mouse.l) {
      mouse.l = false; const f = G.player;
      if (f && f.alive && G.state === 'fight' && !f.W.autoFire) {
        // a short click is a light one. Held longer it is a heavy: as strong as it was charged; let go while another blow is still going, a light heavy follows it
        const held = G.time - mouse.lDown, busy = !!f.act && !opened(f.act); if (G.time - mouse.lAt < HEAVY.from && !mouse.again) f.tryLight(G.time - mouse.lAt); else if (!busy) { if (!mouse.again || f.charging) f.press('heavy', (held - HEAVY.from) / (HEAVY.full - HEAVY.from)); } else if (!mouse.again) f.press('heavy', 0);
      }
      if (f) f.charging = false;
    }
    if (e.button === 2 && !Opt.v.toggle) mouse.r = false;
  });
  // every movement of the mouse says which buttons are really down: a release the browser swallowed (two buttons at once, a gesture) can't leave you slowed
  document.addEventListener('mousemove', (e) => { if (mouse.r && !(e.buttons & 2) && !Opt.v.toggle) mouse.r = false; if (mouse.l && !(e.buttons & 1)) { mouse.l = false; if (G.player) G.player.charging = false; } });
  addEventListener('blur', () => { mouse.l = mouse.r = false; if (G.player) G.player.charging = false; });
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousemove', (e) => {
    if (!document.pointerLockElement) return;
    const sens = 0.0024 * lerp(1, Opt.v.aim, G.zoomT) * (G.sens || 1); // (aiming has a speed of its own, and it comes and goes exactly with the zoom: it used to jump from 60 to 100 percent in one picture when you switched from the musket to the gauntlet with the right button held, while the view was still close; user, 2026-12-30: "it causes the mouse sensitivty to shoot up")
    G.camYaw -= e.movementX * sens;
    G.camPitch = clamp(G.camPitch + e.movementY * sens * (Opt.v.invert ? -1 : 1), -0.55, 1.15);
  });
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) return; if (GameChat.on) GameChat.close(); else if (playing() && !(performance.now() - GameChat.esc < 400)) pause(); }); // (Esc while typing only closes the chat; a click takes the mouse back)
}

// A body gathers speed: from standing to a run in a tenth of a second, a stop a little quicker, and a change of direction goes through the middle instead of flipping over in one picture (user, 2026-12-28: "top of the line movement").
// s = [sideways, forward] as it is now (0 to 1), x, z = where the keys want it. It goes out over the net like this, so host and guest move by the same numbers
const GATHER = { go: 10.5, stop: 13, turn: 15 };
function gather(s, x, z, dt) { const dx = x - s[0], dz = z - s[1], d = Math.hypot(dx, dz); if (d < 1e-4) { s[0] = x; s[1] = z; return s; } const k = Math.min(1, (x || z ? s[0] * x + s[1] * z < 0.55 && s[0] * s[0] + s[1] * s[1] > 0.2 ? GATHER.turn : GATHER.go : GATHER.stop) * dt / d); s[0] += dx * k; s[1] += dz * k; return s; }
function playerControl(dt) {
  const f = G.player; if (!f || !f.alive) return;
  if (G.netPaused) { f.moveDir.set(0, 0, 0); f.rmb = false; if (Net.isClient) Net.sendInput(f, false); return; }
  const fw = fwd(G.camYaw), rt = new V3(-Math.cos(G.camYaw), 0, Math.sin(G.camYaw));
  const mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), mz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const mv = new V3().addScaledVector(fw, mz).addScaledVector(rt, mx);
  if (mv.lengthSq() > 0) mv.normalize(); G.keyDir = mv;
  { const l = mx && mz ? Math.SQRT1_2 : 1, s = gather(f._gath || (f._gath = [0, 0]), mx * l, mz * l, dt); f.moveDir.set(0, 0, 0).addScaledVector(rt, s[0]).addScaledVector(fw, s[1]); } // (as seen from the camera: turning the view turns the run with it at once)
  // your character faces where you walk (never walks backwards); attacking, blocking, aiming or casting turns it to the crosshair
  f.aimYaw = G.camYaw;
  const busy = (f.act && !['swap', 'drink', 'dodge'].includes(f.act.kind)) || mouse.r || mouse.l || f.blocking || f.aiming || f.channeling || f.charging || f.manning;
  if (busy) f.faceYaw = G.camYaw; else if (mv.lengthSq() > 0.01) f.faceYaw = Math.atan2(mv.x, mv.z);
  computeAim(f);
  f.rmb = mouse.r; if (mouse.r && !G._mr) G._mrAt = G.time; G._mr = mouse.r;
  if (!f.W.autoFire && mouse.l) { // Held = always charging: whatever you are doing, the charge begins the moment you are free, and after a full heavy the next one is charged (user, 2026-12-26). Only time you really spend charging counts
    const act = f.act && !opened(f.act); if ((act || G.time < f._swEnd) && G.time - mouse.lAt > HEAVY.from) mouse.lDown = G.time - HEAVY.from - 0.001; const held = G.time - mouse.lDown; if (f.charging && f.has('fury')) mouse.lDown -= dt; f.charging = held > HEAVY.from && !act && !(G.time < f._swEnd) && !f.has('stun') && !f.has('stagger'); if (f.has('stagger') || (f.axeCd > 0 && shotWaits(f))) { mouse.lDown = G.time; f.charging = false; } } // (a hit you have no grit for starts the charge over)
  if (f.charging && mouse.l && mouse.r && G._mrAt >= mouse.lDown && f.canFeint()) { mouse.l = false; f.feint(); } // (block pressed while you charge: called off, the guard comes up)
  if (f.charging && mouse.l && G.time - mouse.lDown >= HEAVY.full) { f.charging = false; f.press('heavy', 1); mouse.lDown = G.time; mouse.again = true; } // fully charged: it strikes by itself (and still held, the next one is charged after it)
  f.prep = mouse.l && !f.W.autoFire && !f.act; // the weapon goes back the moment the button is pressed
  if (Net.isClient) { Net.sendInput(f, mouse.l); return; } // a friend's screen: the host runs the fight
  if (f.W.autoFire && mouse.l) f.tryLight();
}
// Where the crosshair points: first enemy, obstacle or ground along the camera ray.
function computeAim(f) {
  const cd = new V3(); camera.getWorldDirection(cd);
  const o = camera.position.clone();
  const eye = o.clone(); o.addScaledVector(cd, Math.max(0, G.camD - 0.6)); // (what is between the camera and you is not what you aim at)
  let tEnd = 90; let best = null, bestAng = 0.2;
  const see = Phys.ray3(o, cd, 90); tEnd = see.t;
  for (const e of G.fighters) {
    if (!e.alive || e.team === f.team) continue;
    const c = e.chest();
    const t = G.rayCapsule(o, cd, G.capsule(e), 0);
    if (t >= 0 && t < tEnd) tEnd = t;
    // soft target for abilities (closest to crosshair)
    const ang = c.sub(eye).normalize().angleTo(cd);
    if (ang < bestAng && (e.pos.x - f.pos.x) * cd.x + (e.pos.z - f.pos.z) * cd.z > -1 && !e.has('vanish') && Phys.los(f.pos, e.pos)) { bestAng = ang; best = e; }
  }
  // placed skills land where the crosshair meets the ground; a wall in the way: at the foot of that wall
  if (!f.groundAim) f.groundAim = new V3();
  const g = f.groundAim; g.copy(o).addScaledVector(cd, see.what === 'side' ? Math.max(0, tEnd - 0.4) : tEnd); g.y = groundH(g.x, g.z);
  const gr = Math.hypot(g.x, g.z), glim = ARENA_R - 0.3;
  if (gr > glim) { g.x *= glim / gr; g.z *= glim / gr; g.y = groundH(g.x, g.z); }
  const pt = o.addScaledVector(cd, tEnd);
  f.aimPoint.copy(pt);
  const ch = f.chest();
  const dir = pt.clone().sub(ch);
  if (dir.length() < 2) dir.copy(cd);
  f.aimDir.copy(dir.normalize()); (f.aimRay || (f.aimRay = new V3())).copy(cd);
  f.softTarget = best;
}
Fighter.prototype.getAimTarget = function (maxD) {
  if (this.isPlayer) {
    const t = this.softTarget;
    if (t && t.alive && d2(this.pos, t.pos) <= maxD) return t;
    let best = null, bd = maxD;
    for (const e of G.enemiesOf(this)) { if (e.has('vanish')) continue; const d = d2(this.pos, e.pos); if (d < bd && Math.abs(wrapAngle(yawTo(this.pos, e.pos) - (this.aimYaw ?? this.yaw))) < 0.35 && Phys.los(this.pos, e.pos)) { bd = d; best = e; } }
    return best;
  }
  const t = this.ctrl && this.ctrl.target;
  return t && t.alive && d2(this.pos, t.pos) <= maxD && Phys.los(this.pos, t.pos) ? t : null;
};
Fighter.prototype.getAimGround = function (maxD) {
  const p = this.isPlayer ? (this.groundAim || this.aimPoint).clone() : (this.ctrl && this.ctrl.target ? this.ctrl.target.pos.clone().addScaledVector(this.ctrl.target.velEst, 0.5) : this.pos.clone().addScaledVector(fwd(this.yaw), 8));
  const dx = p.x - this.pos.x, dz = p.z - this.pos.z; const d = Math.hypot(dx, dz);
  if (d > maxD) { p.x = this.pos.x + dx / d * maxD; p.z = this.pos.z + dz / d * maxD; }
  Phys.resolve(p, 0.1); p.y = groundH(p.x, p.z);
  return p;
};

// ================= camera =================
const CAM_ZOOM = [2.4, 9]; // (m behind you; the mouse wheel goes from one to the other)
// How far from a the way is free in this direction: walls, crates and pillars, and the drawn things that are not in the list of obstacles
function camFree(a, d, L) { return L < 1e-3 ? 0 : Math.max(0, Phys.ray3(a, d, L + 0.25).t - 0.25); }
// The same for what is drawn but has no place in the list (tops of pillars, branches). The ground itself is left out: ray3 knows it.
function camSeen(a, d, L) {
  const M = G.map; if (!M || L < 1e-3) return L;
  if (!M.camSolid) { // every piece once, with the ball it fits in, so only the few near you are looked at
    const list = M.camSolid = [], m4 = new THREE.Matrix4(); M.root.updateMatrixWorld(true);
    M.root.traverse(o => {
      if (!o.isMesh || !o.visible || o.userData.air || (o.material.transparent && o.material.opacity < 0.9) || o.material.isShaderMaterial || o.material.blending === THREE.AdditiveBlending) return;
      const g = o.geometry.userData.hit || o.geometry; if ((g.index ? g.index.count : g.attributes.position.count) / 3 >= 1500) return; if (!g.boundingSphere) g.computeBoundingSphere();
      const add = (mw) => { const q = new THREE.Mesh(g, CAM_MAT); q.matrixWorld.copy(mw); const b = g.boundingSphere.clone().applyMatrix4(mw); list.push({ inv: q.matrixWorld.clone().invert().elements, p: g.attributes.position, ix: g.index ? g.index.array : null, n: g.index ? g.index.count : g.attributes.position.count, c: b.center, r: b.radius }); };
      if (o.isInstancedMesh) for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, m4); add(m4.premultiply(o.matrixWorld)); } else add(o.matrixWorld);
    });
  }
  let t = L + 0.25; for (const o of M.camSolid) { // (only who the way itself touches; three.js' own search left so much rubbish behind that clearing it away cost whole pictures)
    const x = o.c.x - a.x, y = o.c.y - a.y, z = o.c.z - a.z, k = Math.max(0, Math.min(t, x * d.x + y * d.y + z * d.z)), u = x - d.x * k, v = y - d.y * k, w = z - d.z * k; if (u * u + v * v + w * w > o.r * o.r) continue; t = camTri(o, a, d, t); }
  return Math.max(0, Math.min(L, t - 0.25));
}
// the nearest triangle (either side) of a piece on the way from a in direction d, if it is nearer than far
function camTri(o, a, d, far) {
  const m = o.inv, ox = m[0] * a.x + m[4] * a.y + m[8] * a.z + m[12], oy = m[1] * a.x + m[5] * a.y + m[9] * a.z + m[13], oz = m[2] * a.x + m[6] * a.y + m[10] * a.z + m[14], dx = m[0] * d.x + m[4] * d.y + m[8] * d.z, dy = m[1] * d.x + m[5] * d.y + m[9] * d.z, dz = m[2] * d.x + m[6] * d.y + m[10] * d.z, P = o.p, ix = o.ix;
  const raw = !P.isInterleavedBufferAttribute && !P.normalized ? P.array : null, sz = P.itemSize;
  for (let i = 0; i < o.n; i += 3) {
    const i0 = ix ? ix[i] : i, i1 = ix ? ix[i + 1] : i + 1, i2 = ix ? ix[i + 2] : i + 2; let ax, ay, az, bx, by, bz, cx, cy, cz;
    if (raw) { const p = i0 * sz, q = i1 * sz, r = i2 * sz; ax = raw[p]; ay = raw[p + 1]; az = raw[p + 2]; bx = raw[q]; by = raw[q + 1]; bz = raw[q + 2]; cx = raw[r]; cy = raw[r + 1]; cz = raw[r + 2]; } else { ax = P.getX(i0); ay = P.getY(i0); az = P.getZ(i0); bx = P.getX(i1); by = P.getY(i1); bz = P.getZ(i1); cx = P.getX(i2); cy = P.getY(i2); cz = P.getZ(i2); }
    const ex = bx - ax, ey = by - ay, ez = bz - az, fx = cx - ax, fy = cy - ay, fz = cz - az, px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz; if (det > -1e-14 && det < 1e-14) continue;
    const s = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * s; if (u < 0 || u > 1) continue; const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, v = (dx * qx + dy * qy + dz * qz) * s; if (v < 0 || u + v > 1) continue;
    const t = (fx * qx + fy * qy + fz * qz) * s; if (t >= 0 && t < far) far = t;
  }
  return far;
}
const CAM_MAT = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); // (both sides: from under a tree its branches count too)
function updateCamera(dt) {
  let f = G.player; if (G.state !== 'menu') LookUI.off(); // (a match begins while you stand in the showroom)
  if (G.state === 'menu') {
    if (LookUI.frame(dt)) return;
    const t = G.time * 0.05;
    const [mr, mh, ml] = G.map.menu; camera.position.set(Math.sin(t) * mr, mh, Math.cos(t) * mr);
    camera.lookAt(0, ml, 0); camera.fov = 55; camera.updateProjectionMatrix();
    return;
  }
  if (!f) return;
  if (!f.alive) {
    const mates = G.fighters.filter(x => x.alive && (G.ffa || x.team === f.team));
    if (mates.length) f = mates[G.specIdx % mates.length];
  }
  const zoom = f === G.player && (f.aiming || (f.act && f.act.anim === 'jvAim')) && f.alive ? 1 : 0;
  G.zoomT = lerp(G.zoomT, zoom, Math.min(1, dt * 10));
  G.camGo = lerp(G.camGo || G.camDist, G.camDist, 1 - Math.exp(-dt * 12)); // (the wheel's steps run into each other)
  G.camLow = lerp(G.camLow || 0, DUCK.back[f.alive ? lowLook(f) : 0], 1 - Math.exp(-dt * 7)); const dist = lerp(G.camGo + G.camLow, Math.min(G.camGo, 2.3), G.zoomT); // (lying: a little further back and above, your legs point at the camera)
  let shoulder = lerp(lerp(0.7, 0.45, clamp((G.camGo - 4) / 5, 0, 1)), 0.62, G.zoomT);
  camera.fov = lerp(G.fov, G.fov * 0.6, G.zoomT); camera.updateProjectionMatrix();
  const raw = new V3(f.pos.x, f.pos.y + (1.65 - DUCK.cam[f.alive ? lowLook(f) : 0]) * MODEL_S + 0.1, f.pos.z);
  // It is fixed to the spot the game counts with, never to the body: whatever the body does (trailing, leaning, stopping) stays in the body and does not move the camera (user, 2026-12-31; the body itself is kept over the spot: ownPlace in fighter.js)
  // the camera eases after its subject (smooths knockbacks and dashes); snaps when it changes who it follows
  if (!G.camFollow || G.camSubject !== f || G.camFollow.distanceTo(raw) > 6) G.camFollow = raw.clone();
  else { G.camK = lerp(G.camK || 20, f.act && f.act.dash || f._lo > 0 && !f.act ? 12 : 20, Math.min(1, dt * 9)); // sideways it stays with you: you keep your place on the screen when you go left and right (user, 2026-12-26); forward and back too (user, 2026-12-27, their clips: "fixed camera position"): running you stay as large as standing; only up and down it is soft
    const D = raw.clone().sub(G.camFollow), R = new V3(-Math.cos(G.camYaw), 0, Math.sin(G.camYaw)), s = D.dot(R), ks = G.camKS = lerp(G.camKS || 110, G.camK < 16 ? 60 : 110, Math.min(1, dt * 9)); D.addScaledVector(R, -s); const up = D.y; D.y = 0; G.camFollow.addScaledVector(D, 1 - Math.exp(-dt * (G.camK < 16 ? G.camK * 2 : ks * 0.6))).addScaledVector(R, s * (1 - Math.exp(-dt * ks))); G.camFollow.y += up * (1 - Math.exp(-dt * G.camK)); }
  G.camSubject = f;
  const target = G.camFollow.clone();
  const cp = Math.cos(G.camPitch), sp = Math.sin(G.camPitch);
  const dir = new V3(Math.sin(G.camYaw) * cp, -sp, Math.cos(G.camYaw) * cp);
  const right = new V3(-Math.cos(G.camYaw), 0, Math.sin(G.camYaw));
  // walls: first the step to the side, then the way back, for the middle and the edges of the picture. In at once, out again gently.
  const back = dir.clone().negate(), upv = new V3().crossVectors(right, dir).normalize(); if (upv.y < 0) upv.negate();
  const from = target.clone(), sd = camFree(target, right, shoulder); shoulder = Math.min(shoulder, sd); from.addScaledVector(right, shoulder);
  let free = camFree(from, back, dist);
  for (const [x, y] of [[-0.32, 0], [0.32, 0], [0, 0.2], [0, -0.2]]) { const q = from.clone().addScaledVector(right, x).addScaledVector(upv, y); if (Phys.inside(q.x, q.z, q.y, 0)) continue; free = Math.min(free, camFree(q, back, dist)); }
  free = Math.min(free, camSeen(from, back, free));
  { const c = target.clone().setY(target.y - 0.45), v = from.clone().addScaledVector(back, free).sub(c), L = v.length(); if (L > 0.5) free *= Math.min(1, camSeen(c, v.divideScalar(L), L) / L); } // (and the line from the camera to your chest)
  free = Math.max(0.15, free); G.camD = free < G.camD ? free : lerp(G.camD, free, 1 - Math.exp(-dt * 7)); if (!(G.camD >= 0.15)) G.camD = free;
  if (G.camCut !== f) { G.camCut = f; G.camD = free; }
  camera.position.copy(from).addScaledVector(back, G.camD);
  { const low = groundH(camera.position.x, camera.position.z) + 0.25; if (camera.position.y < low) camera.position.y = low; }
  f.camFade = clamp((G.camD - 0.45) / 0.9, 0.12, 1); // too close to see past yourself: you turn see-through
  if (G.shake > 0) { camera.position.x += rand(-1, 1) * G.shake * 0.12 * Opt.v.shake; camera.position.y += rand(-1, 1) * G.shake * 0.12 * Opt.v.shake; G.shake = Math.max(0, G.shake - dt * 3); }
  camera.lookAt(camera.position.clone().add(dir));
}

// ================= HUD =================
// ---------- buffs and debuffs ----------
// Every status as a box: icon, what it does in numbers (the % effect), a countdown and a draining bar.
// good = buff (green border), bad = debuff (red border). tip = the full meaning, shown in the target frame.
const FX = {
  stun:      { icon: '💫', name: 'Stunned', bad: true, tip: () => 'cannot act' },
  down:      { icon: '⤵️', name: 'Knocked down', bad: true, tip: () => 'cannot act' },
  stagger:   { icon: '💢', name: 'Staggered', bad: true, val: () => '-70%', tip: () => 'move speed, attack interrupted' },
  root:      { icon: '⛓', name: 'Rooted', bad: true, val: () => '-100%', tip: () => 'move speed' },
  slow:      { icon: '🐌', name: 'Slowed', bad: true, val: s => `-${Math.round((1 - s.mul) * 100)}%`, tip: s => `${Math.round((1 - s.mul) * 100)}% slower` },
  exhaust:   { icon: '🥵', name: 'Exhausted', bad: true, val: () => '', tip: () => 'no roll, no block and a little slower until your stamina is full again' },
  burn:      { icon: '🔥', name: 'Burning', bad: true, val: s => `${Math.round(s.dps)}/s`, tip: s => `${Math.round(s.dps)} damage per second` },
  bleed:     { icon: '🩸', name: 'Bleeding', bad: true, val: s => `${Math.round(s.dps)}/s`, tip: s => `${Math.round(s.dps)} damage per second` },
  poison:    { icon: '☠️', name: 'Poisoned', bad: true, val: s => `${Math.round(s.dps)}/s`, tip: s => `${Math.round(s.dps)} damage per second` },
  rend:      { icon: '💔', name: 'Armor broken', bad: true, val: s => `+${Math.round(((s.mul || 1.2) - 1) * 100)}%`, tip: s => `${Math.round(((s.mul || 1.2) - 1) * 100)}% more damage taken` },
  brace:     { icon: '🛡', name: 'Calamity Guard', val: () => 'immune', tip: () => 'no damage from in front' },
  defiant:   { icon: '🗿', name: 'Unbreakable', val: () => '-50%', tip: () => 'half damage taken, no stuns/roots/knockback' },
  planted:   { icon: '🗡️', name: 'Standing firm', val: () => '-60%', tip: () => '60% less damage taken' },
  lifeline:  { icon: '🔗', name: 'On a lifeline', val: () => '-20%', tip: () => 'A teammate takes a fifth of the damage for you' },
  lifegiver: { icon: '🔗', name: 'Holding a lifeline', val: () => '', tip: () => 'You take a fifth of the damage meant for your teammate' },
  fortify:   { icon: '🔰', name: 'Fortified', val: s => `-${Math.round((1 - (s.mul || 0.7)) * 100)}%`, tip: s => `${Math.round((1 - (s.mul || 0.7)) * 100)}% less damage taken` },
  berserk:   { icon: '😡', name: 'Frenzy', val: () => '+20%', tip: () => '20% more damage' },
  focusbuff: { icon: '👁', name: 'Focused', val: () => '+25%', tip: () => '25% more ranged damage' },
  empower:   { icon: '⚡', name: 'Empowered', val: s => `+${Math.round((s.mul - 1) * 100)}%`, tip: s => `next hit +${Math.round((s.mul - 1) * 100)}% damage` },
  vanish:    { icon: '👻', name: 'Invisible', val: () => '+30%', tip: () => 'hidden from enemies, 30% faster' },
  stance:    { icon: '◎', name: 'Deadeye', val: (s) => s.n + ' left', tip: () => 'shots without reload; roll to get out' },
  riposte:   { icon: '↺', name: 'Counter stance', val: () => 'parry', tip: () => 'the next hit is countered' },
  tomb:      { icon: '⛄', name: WORK_NAMES['Frozen Shell'] || 'Frozen Shell', val: (s) => (s && s.n ? s.n + '%' : '-100%'), tip: () => 'nothing gets through until the ice breaks' },
  voidblade: { icon: '🗡', name: 'Rift Blade', val: () => 'leech', tip: () => 'melee attacks heal you, until a skill takes your last mana or you press the skill again', noTimer: true },
  fury:      { icon: '🔥', name: 'Fury', val: () => '+15%', tip: () => '15% more damage dealt and taken, heavy attacks charge twice as fast' },
  guard:     { icon: '🏰', name: 'Guard', val: () => '-15%', tip: () => '15% less damage taken, hits heal you, charging a heavy attack blocks' },
  might:     { icon: '💪', name: 'Might', val: s => `+${Math.round((s.mul - 1) * 100)}%`, tip: s => `${Math.round((s.mul - 1) * 100)}% more damage` },
  haste:     { icon: '💨', name: 'Haste', val: s => `+${Math.round((s.mul - 1) * 100)}%`, tip: s => `${Math.round((s.mul - 1) * 100)}% faster` },
  overload:  { icon: '💣', name: WORK_NAMES['Overcharge'] || 'Overcharged', val: () => '+50%', tip: () => 'the next shot deals 50% more', noTimer: true },
  emberload: { icon: '🔥', name: WORK_NAMES['Ember Load'] || 'Ember round', val: () => 'burn', tip: () => 'the next shot sets the target on fire', noTimer: true },
  answer:    { icon: '↩️', name: 'Answer', val: () => 'heal', tip: () => 'hits heal you for 15%' },
  resolve:   { icon: '🛡', name: 'My Turn', val: s => `+${(s.pct || 4) * s.n}%`, tip: s => `${(s.pct || 4) * s.n}% more damage` },
  footing:   { icon: '👣', name: 'Fresh footing', val: s => s.n, tip: s => `next ${s.n} hits: +10% damage and 10 stamina each` },
  rhythm:    { icon: '🥁', name: 'On a Roll', val: s => `+${(s.pct || 2) * s.n}%`, tip: s => `${(s.pct || 2) * s.n}% more damage` },
  essence:   { icon: '🌌', name: 'Void essence', val: s => `${s.n}/4`, tip: () => 'at four: heals you and allies nearby' },
  glimpse:   { icon: '👁️', name: 'Glimpse', val: s => `${s.n}/4`, tip: () => 'at four: a charged bolt halves your cooldowns' },
  weaken:    { icon: '🥀', name: 'Weakened', bad: true, val: () => '-10%', tip: () => '10% less damage dealt' },
  wither:    { icon: '☣️', name: 'Withered', bad: true, val: () => '-30%', tip: () => '30% less healing received' },
  chill:     { icon: '🥶', name: 'Chilled', bad: true, val: () => '+8%', tip: () => '8% more damage from the frost mage' },
  rupture:   { icon: '💔', name: 'Open wound', bad: true, val: () => 'leech', tip: () => 'whoever hits this heals for 20%' },
  poise:     { icon: '〰️', name: 'Grit', val: () => 'steady', tip: () => 'hits cannot interrupt you' },
  venomblade:{ icon: '🐍', name: 'Venom Edge', val: () => '25/s', tip: () => 'melee hits poison for 25/s' }
};
function fxList(f) {
  const out = [];
  for (const k in FX) {
    const s = f.st[k]; if (!s || s.t <= 0 || (k === 'brace' && !(f.act && f.act.kind === 'stance'))) continue;
    const d = FX[k];
    out.push({ k, icon: d.icon, name: d.name, bad: !!d.bad, val: d.val ? d.val(s) : '', tip: d.tip ? d.tip(s) : '', t: s.t, max: d.noTimer ? 0 : (s.max || s.t) });
  }
  // stun / root immunity after repeated control
  for (const [k, nm] of [['stunDR', 'Stun immune'], ['rootDR', 'Root immune']]) { const s = f.st[k]; if (s && s.t > 0 && s.n >= 2) out.push({ k, icon: '🛡', name: nm, bad: false, val: 'immune', tip: 'repeated control has no effect', t: s.t, max: 7 }); }
  if (f.healing) out.push({ k: 'potion', icon: '🧪', name: 'Potion', bad: false, val: `+${Math.round(f.healing.rate)}/s`, tip: `healing ${Math.round(f.healing.left)} more`, t: f.healing.left / f.healing.rate, max: 1.2 });
  return out.sort((a, b) => a.bad - b.bad || b.max - a.max);
}
// Draws the boxes into `el`. size: 'big' (your HUD / target frame) or 'small' (nameplates). Only rebuilt when something changed.
function fxRender(el, f, size) {
  if (!el) return; if (!el._fxInit) { el._fxInit = true; el.classList.add('fxrow', size); } // add, never replace: nameplates find this box by its own class
  const list = f.alive ? fxList(f) : [], big = size === 'big'; let key = ''; for (const x of list) key += x.k + (x.bad ? '-' : '+') + (x.val ? 'v' : '') + (x.max > 0 ? 't' : '') + ' ';
  const secs = (x) => (x.max > 0 && big ? (x.t < 1 ? x.t.toFixed(1) : String(Math.ceil(x.t))) : ''), step = big ? 2 : 5, pct = (x) => (x.max > 0 ? Math.ceil(clamp(x.t / x.max, 0, 1) * 100 / step) * step : 100);
  // (the boxes stay, only their number and bar move on. They used to be built anew in every picture, for everybody: the browser painted for up to a quarter of the time in a big fight. User, 2026-12-27: stutters)
  if (el._fxKey !== key) { el._fxKey = key; el.innerHTML = list.map(x => `<div class="fx ${x.bad ? 'bad' : 'good'}" title="${x.name}: ${x.tip}"><span class="fxi">${x.icon}</span>${x.val ? `<span class="fxv">${x.val}</span>` : ''}${x.max > 0 && big ? `<span class="fxt">${secs(x)}</span>` : ''}<i style="width:${pct(x)}%"></i></div>`).join(''); el._fxB = [...el.children].map(d => ({ v: d.querySelector('.fxv'), t: d.querySelector('.fxt'), i: d.lastChild })); return; }
  for (let i = 0; i < list.length; i++) { const x = list[i], o = el._fxB[i]; if (o.v) setTxt(o.v, x.val); if (o.t) setTxt(o.t, secs(x)); setPct(o.i, 'width', pct(x)); }
}
// The display is painted by the browser itself, and it paints whatever is written, also if it is the same as before: so nothing is written that has not changed
function setTxt(el, v) { v = String(v); if (el.textContent !== v) el.textContent = v; }
function setPct(el, prop, v, fine = 1) { v = Math.round(v * fine) / fine; const k = '_p' + prop; if (el[k] === v) return; el[k] = v; el.style[prop] = v + '%'; }
// Target frame (top of the screen): the enemy under your crosshair, else the last one you hit (for 6 s)
function updateTargetFrame(f) {
  let t = f.softTarget && f.softTarget.alive ? f.softTarget : null;
  if (!t && G.playerTarget && G.playerTarget.alive && G.time - (G.playerTargetT || 0) < 6) t = G.playerTarget;
  const box = $('tgt');
  if (!t || (t.has('vanish') && t.team !== f.team) || !f.alive) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  if (box._who !== t) {
    box._who = t;
    $('tgName').innerHTML = `<span style="color:${cssOf(t)}">${t.name}</span> <span class="tgw">${t.beast ? '' : t.wids.map((w, i) => `<span class="${i === t.wi ? 'on' : ''}">${wIc(w)}${Mastery.badge(Mastery.of(t, w))}</span>`).join('')}</span>`;
  }
  $('tgName').querySelectorAll('.tgw > span').forEach((s, i) => s.classList.toggle('on', i === t.wi));
  setPct($('tgFill'), 'width', t.hp / t.maxHp * 100, 4);
  setPct($('tgChip'), 'width', (t.chip ?? t.hp) / t.maxHp * 100, 4);
  setTxt($('tgHp'), `${Math.ceil(t.hp)} / ${t.maxHp} · ${d2(f.pos, t.pos).toFixed(0)} m${t.beast ? '' : ' · 🧪' + t.potions}`);
  fxRender($('tgFx'), t, 'big');
  const list = fxList(t);
  setTxt($('tgTips'), list.map(x => `${x.name}${x.tip ? ': ' + x.tip : ''}`).join('  ·  '));
}

// The weapon in hand changed: redraw the ability slots and the weapon pair
G.onSwap = () => showSwapPop();
// Weapon pictures: each weapon model is drawn once into a small image (cached), for the swap pop-up
const WeaponPics = (() => {
  let r = null, sc = null, cam = null; const cache = {};
  function get(f, w = f.wid) {
    if (w in cache) return cache[w];
    try {
      if (!r) {
        r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(160, 160); r.outputEncoding = THREE.sRGBEncoding;
        sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x554433, 1.3));
        const d = new THREE.DirectionalLight(0xffffff, 1.3); d.position.set(2, 3, 5); sc.add(d);
        cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50); cam.position.set(0, 0, 10);
      }
      // each piece (a dagger, a sword, a shield) is laid diagonally along its longest side, side by side
      const outer = new THREE.Group(); let n = 0;
      if (f.wsets[w].roots.some(q => q.userData.skin)) return (cache[w] = null); // (a gauntlet is part of the hand: its drawn picture is used)
      for (const root of f.wsets[w].roots) {
        const c = root.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1); c.visible = true; c.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(c), sz = bb.getSize(new V3()); if (sz.lengthSq() < 1e-6) continue;
        const ax = sz.x >= sz.y && sz.x >= sz.z ? new V3(1, 0, 0) : sz.y >= sz.z ? new V3(0, 1, 0) : new V3(0, 0, 1);
        const piv = new THREE.Group(); piv.add(c); c.position.copy(bb.getCenter(new V3()).negate());
        piv.quaternion.setFromUnitVectors(ax, new V3(1, 1, 0.2).normalize().multiplyScalar(w === 'hatchet' ? -1 : 1)); if (w === 'hatchet') piv.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(ax, Math.PI / 2)); // (its blade to the side, not edge-on)
        piv.position.set(-n * 0.26, n * 0.26, 0); outer.add(piv); n++;
      }
      sc.add(outer); outer.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(outer), ctr = box.getCenter(new V3()), sz = box.getSize(new V3());
      outer.position.sub(ctr);
      const h = Math.max(sz.x, sz.y) * 0.56; cam.left = -h; cam.right = h; cam.top = h; cam.bottom = -h; cam.updateProjectionMatrix();
      r.render(sc, cam); cache[w] = r.domElement.toDataURL(); sc.remove(outer);
    } catch (e) { cache[w] = null; }
    return cache[w];
  }
  return { get };
})();
// Swapping weapons: a picture of the weapon now in hand pops up beside your character and fades
function showSwapPop() {
  const f = G.player, el = $('swapPop'); if (!f || !el) return;
  const pic = WeaponPics.get(f);
  el.innerHTML = (pic ? `<img src="${pic}" alt="">` : `<span class="spIc">${f.W.icon}</span>`) + `<span class="spNm">${f.W.name}</span>`;
  Again.go(el, 'on', 1.25);
  G.swapPopT = 1.2; placeSwapPop();
}
function placeSwapPop() {
  const f = G.player, el = $('swapPop'); if (!f || !el) return;
  const rt = new V3().setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize(); // the screen's right
  const s = screenOf(f.chest().addScaledVector(rt, 0.75).add(new V3(0, 0.25, 0)));
  if (s) { el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; }
}
function buildSlots() {
  const f = G.player, W = f.W;
  const wp = (w) => { const p = WeaponPics.get(f, w); return p ? `<img src="${p}" alt="">` : wIc(w); };
  $('weapName').innerHTML = `<div class="wBig" title="${W.name}">${wp(f.wid)}</div>`;
  const o = f.wids[1 - f.wi]; $('altRow').innerHTML = o ? `<span class="wk" title="Switch weapons">${Keys.label(Opt.v.swap === 'two' && !f.wi ? 'Digit2' : 'Digit1')}</span><div class="aW" title="${WEAPONS[o].name}">${wp(o)}</div>${['q', 'r', 'f'].map(k => `<div class="aS" id="alt_${k}" style="--w:${WEAPONS[o].color || '#a08050'}" title="${f.kit[o][k].name}"><span>${f.kit[o][k].icon}</span><b></b></div>`).join('')}` : ''; // (your other weapon, small: its skills and what they still have to wait)
  $('mpBar').style.display = f.wids.some(w => WEAPONS[w].mana) ? '' : 'none';
  const slots = $('slots'); slots.innerHTML = '';
  for (const k of ['q', 'r', 'f']) {
    const ab = f.kit[f.wid][k];
    const s = document.createElement('div'); s.className = 'slot'; s.id = 'slot_' + k; s.style.setProperty('--w', W.color || '#a08050');
    s.innerHTML = `<div class="sIcon">${ab.icon}</div><div class="sKey">${Keys.label('Key' + k.toUpperCase())}</div><div class="sCd"></div><div class="sCdT"></div><div class="sUp"></div>${usesOf(f, ab) > 1 ? '<div class="sCount"></div>' : ''}<div class="tip"><b>${ab.name}</b>${ab.mana ? ` · ${ab.mana} mana` : ''} · ${ab.cd}s<br>${ab.desc}</div>`;
    slots.appendChild(s);
  }
  const pot = document.createElement('div'); pot.className = 'slot pot'; pot.id = 'slot_e';
  pot.innerHTML = `<div class="sIcon">🧪</div><div class="sKey">${Keys.label('KeyE')}</div><div class="sCd"></div><div class="sCdT"></div><div class="sCount"></div><div class="tip"><b>Health Potion</b> · 12s<br>Heals 35% of your health over 1.2 s. 3 per round.</div>`;
  $('potRow').replaceChildren(pot);
}
function buildHud() {
  buildSlots();
  const mk = (team, el) => {
    el.innerHTML = '';
    for (const f of G.fighters.filter(x => !x.gone && !x.bear && (G.ffa ? (team === 0 ? x === G.player : x !== G.player) : x.team === team))) {
      const r = document.createElement('div'); r.className = 'tm'; r.id = 'tm_' + f.id;
      r.innerHTML = `<div class="tmName"><span class="tmIcon"></span> ${f.name}</div><div class="tmBar"><div class="tmFill" style="background:${TEAM_CSS[f.team]}"></div></div>`;
      el.appendChild(r);
    }
  };
  mk(0, $('teamL')); mk(1, $('teamR')); Faces.build(); $('hud').classList.toggle('war', !!G.war);
  const plates = $('plates'); plates.innerHTML = '';
  for (const f of G.fighters) {
    if (f === G.player || f.gone) continue;
    const p = document.createElement('div'); p.className = 'plate' + (f.beast ? ' beast' : ''); p.id = 'pl_' + f.id;
    const mana = f.wids.some(w => WEAPONS[w].mana);
    p.innerHTML = `<div class="plTop"><span class="plIcon"></span><div class="plCol"><div class="plName" style="color:${cssOf(f)}">${f.name}${Mastery.badge(Mastery.best(f))}</div><div class="plBar"><div class="plHeal"></div><div class="plChip"></div><div class="plFill" style="background:${cssOf(f)}"></div></div><div class="plMini st"><i></i></div>${mana ? '<div class="plMini mp"><i></i></div>' : ''}</div></div><div class="plPots"><i></i><i></i><i></i></div><div class="plSt"></div>`;
    plates.appendChild(p);
  }
}
const _proj = new V3();
function screenOf(p) { _proj.copy(p).project(camera); if (_proj.z > 1) return null; return { x: (_proj.x * 0.5 + 0.5) * window.innerWidth, y: (-_proj.y * 0.5 + 0.5) * window.innerHeight }; }
const plateScale = (e) => clamp(1.25 - (camera.position.distanceTo(e.pos) - G.camD + 4) / 50, 0.6, 1.1) * Math.max(1, HudEdit.unit() * 0.8); // (a name plate gets smaller with the distance)
let hudSlow = 0;
addEventListener('blur', () => HoldCast.stop());
// The stamina bar is yellow at any height. Run it down to 0 and it turns grey, and stays grey until it is full again (user, 2026-12-24)
const staminaSpent = (f) => { if (f.stamina <= 0.5) f._spent = true; else if (f.stamina >= 99.5) f._spent = false; };
function updateHud(dt) {
  HoldCast.draw(); for (const q of G.fighters) staminaSpent(q); // (also those who are off the screen)
  Again.update(dt); const f = G.player; if (!f) return;
  if (!G.bloodDone) { G.bloodDone = true; paintBlood(); } $('blood').classList.toggle('on', f.alive && f.hp > 0 && f.hp < f.maxHp * LOW_HP);
  setPct($('hpFill'), 'width', f.hp / f.maxHp * 100, 5);
  setPct($('hpChip'), 'width', (f.chip ?? f.hp) / f.maxHp * 100, 5);
  setTxt($('hpTxt'), HudEdit.num('hpBar', Math.ceil(f.hp), f.maxHp)); setTxt($('stTxt'), HudEdit.num('stBar', Math.floor(f.stamina), 100)); setTxt($('mpTxt'), HudEdit.num('mpBar', Math.floor(f.mana), 100));
  setPct($('healFill'), 'width', f.healing ? Math.min(f.maxHp, f.hp + f.healing.left) / f.maxHp * 100 : 0, 5);
  setPct($('stFill'), 'width', f.stamina, 5);
  $('stFill').classList.toggle('spent', !!f._spent);
  setPct($('manaFill'), 'width', f.mana, 5); { const on = !!f.channeling && f.wid === 'void'; if (on !== G._bleeds) { G._bleeds = on; $('hpBar').classList.toggle('bleeds', on); $('mpBar').classList.toggle('fills', on); } }
  for (const k of ['q', 'r', 'f']) {
    const ab = f.kit[f.wid][k]; const s = $('slot_' + k);
    const cd = waitFor(f, k), many = usesOf(f, ab) > 1; if (many) { const c = s.querySelector('.sCount'); if (c) setTxt(c, usesLeft(f, k)); }
    s.classList.toggle('nomana', lacksMana(f, ab));
    if (cd > 0) s._cd = true; else if (s._cd) { s._cd = false; Again.go(s, 'back', 0.65); } s.classList.toggle('ready', cd <= 0); s.classList.toggle('queued', f.lineKeys().includes(k)); s.classList.toggle('loaded', !!(ab.loads && f.has(ab.loads)));
    const fu = ab.follow && f.has('fu_' + k) && !(ab.follow.wait && f.act && f.act.t < ab.follow.wait); const lit = !!fu || bladeOut(f, ab); if (s._fu !== lit) { s._fu = lit; s.classList.toggle('follow', lit); /* (lit up: press it again) */ s.querySelector('.sIcon').innerHTML = fu ? ab.follow.icon : ab.icon; }
    setPct(s.querySelector('.sCd'), 'height', fu ? 0 : cd / ab.cd * 100); setTxt(s.querySelector('.sCdT'), fu || !(cd > 0) ? '' : cd < 1 ? cd.toFixed(1) : Math.ceil(cd));
    s.classList.toggle('cool', cd > 0 && !fu);
  }
  const ps = $('slot_e');
  setPct(ps.querySelector('.sCd'), 'height', f.potionCd / 12 * 100);
  setTxt(ps.querySelector('.sCdT'), f.potionCd > 0 ? Math.ceil(f.potionCd) : '');
  setTxt(ps.querySelector('.sCount'), f.potions);
  ps.classList.toggle('drinking', !!f.healing);
  const ow = f.wids[1 - f.wi]; if (ow) for (const k of ['q', 'r', 'f']) { const el = $('alt_' + k), c = f.cdsBy[ow][k]; if (!el) continue; const x = c > 0 ? String(Math.ceil(c)) : ''; if (el._x !== x) { el._x = x; el.lastChild.textContent = x; el.classList.toggle('cool', c > 0); if (c > 0) el._cd = true; else if (el._cd) { el._cd = false; Again.go(el, 'back', 0.65); } } }
  ps.classList.toggle('empty', f.potions <= 0); ps.classList.toggle('cool', f.potionCd > 0);
  // charge bar
  const ch = $('charge');
  if (f.charging) { ch.style.display = 'block'; $('chargeFill').style.width = clamp((G.time - mouse.lDown - HEAVY.from) / (HEAVY.full - HEAVY.from), 0, 1) * 100 + '%'; } else ch.style.display = 'none';
  const axeWait = f.axeCd > 0 && shotWaits(f);
  $('reload').style.display = ((f.W.autoFire && f.reload > 0) || axeWait) && f.alive ? 'block' : 'none'; if (axeWait) $('reloadFill').style.width = clamp(1 - f.axeCd / (castMode(f) ? CAST_WAIT : AXE_WAIT).quick, 0, 1) * 100 + '%';
  if (f.W.autoFire) $('reloadFill').style.width = (1 - f.reload / (f.W.reloadTime || RELOAD)) * 100 + '%';
  { const n = f.alive && f.has('stance') ? f.st.stance.n || 0 : 0, el = $('shots'); if (el._n !== n) { el._n = n; el.style.display = n ? 'flex' : 'none'; el.innerHTML = n ? `<b>${n}</b>` + Array.from({ length: FOCUS_SHOTS }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('') : ''; } } // (rounds left while kneeling)
  { const g = $('guardmark').classList; g.toggle('on', !!f.blocking); g.toggle('low', f.stamina < 30); g.toggle('hit', f.blockHit > 0.4); } // two brackets round the crosshair while your guard is up (red: it is about to break)
  $('cross').classList.toggle('blocked', gunBlocked(f)); $('cross').classList.toggle('ads', f.aiming);
  $('cross').classList.toggle('steady', f.aiming && f.aimHeld > 0.45);
  { const el = $('gunwide'), on = f.alive && f.wid === 'musket' && !f.has('stance'), s = on ? gunSpread(f) : 0, r = s > 0.004 ? Math.tan(s) / Math.tan(camera.fov / 114.6) * innerHeight / 2 : 0; G._gw = r ? lerp(G._gw || r, r, 0.35) : 0; const px = Math.round(G._gw); if (el._r !== px) { el._r = px; el.style.display = px ? 'block' : 'none'; el.style.setProperty('--r', px + 'px'); } } // (how far off the ball can go: musket.js)
  // big warning text only for what stops you acting; everything else is in the buff/debuff boxes
  const sts = [];
  if (f.has('down')) sts.push('KNOCKED DOWN'); else if (f.has('stun')) sts.push('STUNNED');
  if (f.reeling()) sts.push('STAGGERED'); if (f.has('root')) sts.push('ROOTED'); if (f.has('exhaust')) sts.push('EXHAUSTED');
  setTxt($('myStatus'), sts.join(' · '));
  fxRender($('myFx'), f, 'big');
  updateTargetFrame(f);
  // timer & score
  const t = Math.max(0, Math.ceil(G.roundTime));
  setTxt($('timer'), G.practice || G.warm || emptyWar() ? '∞' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
  if (G.practice) { const now = G.time; G.dpsLog = G.dpsLog.filter(x => now - x.t < 5); const s = G.dpsLog.reduce((a, x) => a + x.d, 0); const span = G.dpsLog.length ? Math.max(1, now - G.dpsLog[0].t) : 1; $('dps').innerHTML = `<b>DPS</b> ${Math.round(s / span)} · <b>last hit</b> ${G.lastHitDmg || 0} · <b>total</b> ${Math.round(G.dpsTotal)} <span class="rs">(T resets)</span>`; }
  $('timer').classList.toggle('low', t <= 20 && G.state === 'fight');
  if (G.ffa) { const mine = f.team; setTxt($('sBlue'), G.scores[mine] || 0); setTxt($('sRed'), Math.max(0, ...G.scores.filter((s, t) => t !== mine))); }
  else { setTxt($('sBlue'), G.scores[0]); setTxt($('sRed'), G.scores[1]); }
  setTxt($('roundNum'), G.world && G.state === 'roundEnd' ? `NEXT WAR IN ${Math.max(0, Math.ceil(G.stateT))}` : emptyWar() ? (n => n > 1 ? n + ' PLAYERS HERE' : 'WAITING FOR PLAYERS')(G.fighters.filter(x => x.human).length) : G.war ? 'FIRST TO ' + warGoal() : G.warm ? 'WARM-UP' : G.jeddy ? 'BEARS EVERYWHERE' : 'ROUND ' + G.round); if (G.world && G.state === 'roundEnd' && $('bdT')) $('bdT').textContent = Math.max(0, Math.ceil(G.stateT));
  // nameplates
  for (const e of G.fighters) {
    if (e === G.player || e.gone) continue;
    const el = $('pl_' + e.id);
    const hidden = !e.alive || (G.war && d2(e.pos, camera.position) > 48) || (e.boss && e.asleep) || (e.has('vanish') && e.team !== G.player.team) || Storm.hides(e);
    const s = hidden ? null : screenOf(new V3(e.pos.x, e.pos.y + (e.plateY || (2.35 - DUCK.cam[lowLook(e)] * 1.3) * MODEL_S), e.pos.z));
    const dist = camera.position.distanceTo(e.pos);
    if (!s || dist > 60) { el.style.display = 'none'; continue; }
    el.style.display = 'block'; el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%,-100%) scale(${plateScale(e)})`;
    const pb = el._pb || (el._pb = { f: el.querySelector('.plFill'), c: el.querySelector('.plChip'), h: el.querySelector('.plHeal'), s: el.querySelector('.plSt'), st: el.querySelector('.plMini.st i'), mp: el.querySelector('.plMini.mp i'), pots: [...el.querySelectorAll('.plPots i')] }); setPct(pb.f, 'width', e.hp / e.maxHp * 100, 2);
    setPct(pb.c, 'width', (e.chip ?? e.hp) / e.maxHp * 100, 2);
    setPct(pb.h, 'width', e.healing ? Math.min(e.maxHp, e.hp + e.healing.left) / e.maxHp * 100 : 0, 1);
    pb.pots.forEach((x, i) => x.classList.toggle('used', i >= e.potions));
    fxRender(pb.s, e, 'small'); el.classList.toggle('grit', e.hasGrit()); el.classList.toggle('reel', e.reeling());
    el.classList.toggle('targeted', e === f.softTarget);
    { setPct(pb.st, 'width', e.stamina); pb.st.classList.toggle('spent', !!e._spent); } if (pb.mp) setPct(pb.mp, 'width', e.mana);
    if (el._w !== e.wid) { el._w = e.wid; el.querySelector('.plIcon').innerHTML = wIc(e.wid) + e.wids.filter(w => w !== e.wid).map(w => wIc(w, 'sm')).join(''); } // the weapon in hand, and small: the other one it carries
  }
  if (G.swapPopT > 0) { G.swapPopT -= dt; placeSwapPop(); }
  Nums.update(dt); IceBars.update(); Sting.update(dt); Catches.update(dt); Recap.update(dt); if (QuickArm.on) QuickArm.tick(dt);
  hudSlow -= dt; if (hudSlow > 0) return; hudSlow = 0.1;
  for (const e of G.fighters) {
    if (G.war) break; if (e.gone || e.boss || e.bear) continue; const r = $('tm_' + e.id);
    r.querySelector('.tmFill').style.width = (e.hp / e.maxHp * 100) + '%'; if (r._w !== e.wid) { r._w = e.wid; r.querySelector('.tmIcon').innerHTML = wIc(e.wid); }
    r.classList.toggle('dead', !e.alive);
  }
  Faces.update();
  drawMinimap();
}
function drawMinimap() {
  if ($('minimap').style.visibility === 'hidden') return;
  const c = $('minimap'), g = c.getContext('2d'), S = c.width, k = S / 2 / (ARENA_R + 1.5), dot = G.war ? 2.6 : 3.5;
  g.clearRect(0, 0, S, S);
  g.save(); g.translate(S / 2, S / 2);
  g.fillStyle = 'rgba(12,12,12,0.55)'; g.fillRect(-S / 2, -S / 2, S, S); g.beginPath(); g.rect(-S / 2, -S / 2, S, S); g.clip();
  // map is drawn with -z up so the blue gate is at the bottom
  const X = (x) => -x * k, Y = (z) => -z * k;
  if (G.map.mini) g.drawImage(G.map.mini, -ARENA_R * k, -ARENA_R * k, ARENA_R * 2 * k, ARENA_R * 2 * k);
  g.fillStyle = G.map.mini ? 'rgba(30,24,20,0.85)' : 'rgba(160,140,110,0.8)';
  for (const o of Phys.obstacles) {
    if (o.t === 'c') { g.beginPath(); g.arc(X(o.x), Y(o.z), Math.max(1.5, o.r * k), 0, TAU); g.fill(); }
    else g.fillRect(X(o.x) - o.hx * k, Y(o.z) - o.hz * k, o.hx * 2 * k, o.hz * 2 * k);
  }
  if (G.war && G.map.lair) { const b = G.fighters[G.fighters.length - 1], up = b && b.boss && b.alive, q = up ? b.pos : G.map.lair, x = X(q.x), y = Y(q.z), s = up ? 5.5 : 4; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.fillStyle = up ? '#ff8a3a' : 'rgba(30,20,14,.7)'; g.fill(); g.strokeStyle = up ? '#ffe0b0' : 'rgba(255,150,80,.7)'; g.lineWidth = 1; g.stroke(); } // (Cinderhorn: bright while it is awake)
  g.strokeStyle = 'rgba(160,140,110,0.6)'; g.beginPath(); g.arc(0, 0, G.map.ring * k, 0, TAU); g.stroke();
  for (const f of G.fighters) {
    if (!f.alive) continue;
    if (f.has('vanish') && f.team !== G.player.team || Storm.hides(f)) continue;
    if (f.boss) continue; g.fillStyle = TEAM_CSS[f.team];
    if (f === G.player) {
      g.save(); g.translate(X(f.pos.x), Y(f.pos.z)); g.rotate(-f.yaw + Math.PI); g.fillStyle = '#fff';
      g.beginPath(); g.moveTo(0, -6); g.lineTo(4.5, 5); g.lineTo(-4.5, 5); g.closePath(); g.fill(); g.restore();
    } else { g.beginPath(); g.arc(X(f.pos.x), Y(f.pos.z), dot, 0, TAU); g.fill(); }
  }
  g.restore();
}

// ================= main loop =================
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop); if (window.gpuHold) { last = now; return; } // (the message about the graphics card is up: nothing is drawn behind it, or its buttons would not even react; gpucheck.js)
  G.lastRaf = performance.now();
  stepFrame(now);
}
function stepFrame(now) {
  if (now <= last) return; // (two pictures at the same moment: no time went by, so nothing moves. Dividing by that time once broke fighters for good: they went invisible)
  Perf.frame(now - last);
  G.realDt = clamp((now - last) / 1000, 0, 0.4); let dt = clamp((now - last) / 1000, 0, 0.05); last = now; // (never backwards)
  // hit-stop: the world nearly freezes for a few hundredths of a second when a big hit lands
  if (G.hitStop > 0) { G.hitStop -= dt; if (!Net.active) dt *= 0.12; } // (no hit-stop online: it would slow the fight for everyone)
  if (G.state !== 'paused') G.time += dt;
  update(G.state === 'paused' ? 0 : dt);
  { const s = G.state !== 'menu' && G.camSubject; Sfx.listen(camera, s ? { x: s.pos.x, y: s.pos.y + 1.65, z: s.pos.z } : null); }
  Crowd.update(dt); Perf.detail(); Gfx.render();
}
function update(dt) {
  G.map.update(dt, G.time);
  if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) $('center').classList.remove('show'); }
  Purse.tick(dt); Tex.tidy(performance.now());
  if (Net.isClient && G.state !== 'menu' && G.state !== 'matchEnd') { Net.clientUpdate(dt); return; }
  if (G.state === 'menu' || G.state === 'paused' || G.state === 'matchEnd') { G.fx.update(dt); updateCamera(dt); if (G.state !== 'menu') updateHud(0); return; }
  if (!(G.state === 'countdown' && typeof Warm !== 'undefined' && Warm.wait(G.realDt))) G.stateT -= G.state === 'countdown' ? G.realDt : dt; // (the countdown goes by the clock: slow pictures while things still load used to stretch its seconds. user, 2026-12-27)
  if (G.state === 'countdown') {
    const n = Math.ceil(G.stateT);
    if (n < G.lastTick && n > 0 && n <= 3) { G.lastTick = n; Sfx.play('tick', 1); $('bigMsg').className = ''; G.msg(String(n), 'Get ready', 1); }
    if (G.stateT <= 0) { G.state = 'fight'; G.msg('FIGHT!', '', 1); Sfx.play('round', 1); }
  }
  if (G.state === 'fight') {
    playerControl(dt);
    for (const f of G.fighters) if (f.ctrl) { if (G.war && Perf.fast && !f.human && !f.boss) { f._think = (f._think || 0) + dt; if ((Perf.beat + f.id) % 2) continue; const t = f._think; f._think = 0; f.ctrl.update(t); } else f.ctrl.update(dt); if (!f.human && !f.boss && !f.beast) { const s = gather(f._gath || (f._gath = [0, 0]), f.moveDir.x, f.moveDir.z, dt); f.moveDir.set(s[0], 0, s[1]); } } // (on a fast screen the bots of a war think 72 times a second, in turns)
    if (G.warm || G.jeddy) { /* no clock */ } else if (!G.practice) G.roundTime -= dt;
    else { const pl = G.player; if (pl.potions < 3 && pl.potionCd <= 0) pl.potions = 3; if (pl.hp < pl.maxHp * 0.3) pl.hp = pl.maxHp; if (G.noCds) G.noCooldowns(pl); }
  } else if (G.player) { G.player.moveDir.set(0, 0, 0); for (const f of G.fighters) { f.moveDir.set(0, 0, 0); f.rmb = false; } }
  for (const f of G.fighters) if (!f.gone) f.update(dt);
  if (G.jeddy) Jeddy.draw(dt);
  updateProjectiles(dt); updateHazards(dt);
  for (let i = G.timers.length - 1; i >= 0; i--) { const t = G.timers[i]; if (t.round !== G.roundId) { G.timers.splice(i, 1); continue; } if (G.time >= t.t) { G.timers.splice(i, 1); t.fn(); } }
  G.fx.update(dt);
  if (G.state === 'fight') {
    if (G.jeddy) Jeddy.tick(dt);
    else if (G.warm) { for (const f of G.fighters) if (!f.alive && f.deathT >= WARM_BACK) respawn(f); }
    else if (G.war) {
      for (const f of G.fighters) if (!f.alive && !f.gone && !f.boss && f.deathT >= WAR.respawn) respawn(f); Cinder.tick(dt);
      if (G.world) Net.worldTick(); if (G.scores[0] >= warGoal() || G.scores[1] >= warGoal() || G.roundTime <= 0) endWar();
    } else if (G.ffa) {
      const left = G.fighters.filter(f => f.alive);
      if (left.length <= 1) endRound(left.length ? left[0].team : -1);
      else if (G.roundTime <= 0) { left.sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp); endRound(left[0].team, 'time up: most health left'); }
    } else {
    const alive = [0, 1].map(t => G.fighters.filter(f => f.team === t && f.alive).length);
    if (alive[0] === 0 || alive[1] === 0) endRound(alive[0] === 0 && alive[1] === 0 ? -1 : alive[0] === 0 ? 1 : 0);
    else if (G.roundTime <= 0) {
      const hp = [0, 1].map(t => G.fighters.filter(f => f.team === t && f.alive).reduce((s, f) => s + f.hp / f.maxHp, 0));
      endRound(Math.abs(hp[0] - hp[1]) < 0.01 ? -1 : hp[0] > hp[1] ? 0 : 1, 'time up: more health left');
    }
    }
  } else if (G.state === 'roundEnd' && G.stateT <= 0) {
    if (G.jeddy) Jeddy.end(); else if (G.world) newWar(); else if (G.war || G.scores.some(s => s >= G.WIN_ROUNDS)) endMatch();
    else { G.round++; startRound(); }
  }
  drawHitboxes();
  updateCamera(dt);
  updateHud(dt);
  if (Net.isHost) Net.hostTick(dt);
}
// Nose along the flight, never rolled to the side: a thrown axe always turns end over end upright, whichever way you face
function flyTurn(m, v) { m.rotation.set(-Math.atan2(v.y, Math.hypot(v.x, v.z)), Math.atan2(v.x, v.z), 0, 'YXZ'); }
function updateProjectiles(dt) {
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const p = G.projectiles[i]; p.life -= dt; G.curSkill = p.sk || null; G.actor = p.owner;
    if (p.stuck) { // a bomb that has landed: it rides along on whoever it hit, blinking
      if (p.stuck.on) { const e = p.stuck.on; if (e.alive) p.pos.copy(e.chest()).addScaledVector(fwd(e.yaw + p.stuck.ang), 0.34); else p.stuck.on = null; } // on the outside, where it hit
      const beat = Math.max(0, Math.sin((1.6 - p.life) * (1.6 - p.life) * 22)); p.mesh.position.copy(p.pos); p.mesh.scale.setScalar(1 + 0.18 * beat); if (p.mesh.userData.glow) p.mesh.userData.glow.material.opacity = 0.25 + 0.7 * beat;
    } else {
    if (p.o.back) orbFly(p, dt);
    p.vel.y -= (p.o.gravity || 0) * dt;
    var prev = p.pos.clone();
    let wall = false; { const L = p.vel.length() * dt; if (L > 1e-5) { const q = p.o.back ? {} : Phys.ray3(prev, p.vel.clone().multiplyScalar(dt / L), L); if (q.what) { wall = true; p.pos.addScaledVector(p.vel, dt * Math.max(0, q.t - 0.04) / L); } else p.pos.addScaledVector(p.vel, dt); } }
    if (p.join && !wall && (p.join.t -= dt) <= 0) { p.vel.sub(p.join.v); p.pos.addScaledVector(p.join.v, p.join.t); p.join = null; } // (on the crosshair's line now)
    p.mesh.position.copy(p.pos); p.wall = wall;
    if (!isBall(p.o.model)) flyTurn(p.mesh, p.vel);
    else { p.trail -= dt; if (p.trail <= 0) { p.trail = 0.02; Net.mute++; G.fx.particle(p.pos, new V3(rand(-0.5, 0.5), rand(0, 1), rand(-0.5, 0.5)), pick([p.o.color, p.o.color2 || 0xffb040]), (p.o.model === 'bomb' ? 0.045 : 0.1) * (p.o.scale || 1), 0.3, -1); Net.mute--; } }
    }
    let dead = p.life <= 0;
    if (p.stuck) { if (!dead) continue; }
    if (!dead && !p.o.back && (p.wall || p.pos.y < groundH(p.pos.x, p.pos.z))) { dead = true; if (!p.wall) p.snag = prev; p.wall = true; }
    if (dead && p.o.trap) { p.o.trap = false; G.trapLand(p.owner, prev, p.sk); dropMesh(p.mesh); G.projectiles.splice(i, 1); continue; }
    if (dead && p.o.stick && !p.stuck && p.life > -1) { dead = false; p.stuck = { on: null }; p.life = p.o.stick; p.vel.set(0, 0, 0); p.pos.copy(prev); Sfx3At(p.pos, 'trapSet'); continue; }
    if ((!dead || (p.wall && p.life > 0)) && !p.ret) { // (someone right in front of the wall still gets hit; an orb on its way back heals instead: orbFly)
      const seen = Fair.begin(p.owner, Fair.SHOT); // (a guest's shot meets the others where that guest saw them: fair.js)
      for (const e of G.targets(p.owner).sort((a, b) => d2(a.pos, prev) - d2(b.pos, prev))) { // (nearest first)
        if (!e.alive || p.hit.has(e) || (e.pylon && p.o.trap)) continue; const far = p.o.back && !Phys.clear(p.pos, e.chest()); if (far) continue; // (the big orb reaches nobody behind a wall)
        // the whole path flown this frame is tested, so a fast projectile can't skip through someone
        if (G.segCapsule(prev, p.pos, G.capsule(e), p.o.radius * 0.8)) {
          p.hit.add(e); if (p.o.trap) { if (G.trapHit(p, e)) { dead = true; break; } continue; }
          { const hd = headHit(prev, p, e); if (hd) G.float(e, 'HEADSHOT', 'crit', p.owner); const did = G.damage(p.owner, e, hd ? Math.round(p.o.dmg * 1.3) : p.o.dmg, hd ? Object.assign({}, p.o.opts, { head: true }) : p.o.opts || {}); if (did && !(e.blockHit > 0.99) && (THROWN[p.o.model] || p.o.model === 'javelin')) G.fx.hitStar(p.pos, THROWN[p.o.model] ? THROWN[p.o.model].streak : 0xffe9b0, 0.95); if (did && p.o.onHit) p.o.onHit(e); }
          if (p.o.stick) { p.stuck = { on: e, ang: yawTo(e.pos, prev) - e.yaw }; p.life = p.o.stick; p.vel.set(0, 0, 0); Sfx3At(p.pos, 'trapSet'); break; }
          if (e.pylon && p.o.back) { p.held = true; break; } // (the pylon is solid: the orb sticks to it like to a wall)
          if (!p.o.pierce || e.pylon) { dead = true; break; }
        }
      }
      Fair.end(seen);
      if (p.o.onFriend && !dead) for (const a of G.fighters) if (a !== p.owner && a.alive && a.team === p.owner.team && !p.hit.has(a) && G.segCapsule(prev, p.pos, G.capsule(a), p.o.radius + 0.15)) { p.hit.add(a); dead = true; p.o.onFriend(a); break; } // (the life staff's shots stop at a teammate)
    }
    if (dead) {
      if (p.snag) p.pos.copy(p.snag); // (it goes off in front of the wall, not in it)
      if (p.o.onEnd) p.o.onEnd(p.pos);
      if (p.o.explode) { G.fx.explosion(p.pos, p.o.explode.r, p.o.color); Sfx3At(p.pos, p.o.scale > 2 ? 'meteor' : 'boom'); G.aoe(p.owner, p.pos, p.o.explode.r, p.o.explode.dmg, Object.assign({ kind: 'magic' }, p.o.explode.opts || {})); G.shakeAt(p.owner, 0); if (camera.position.distanceTo(p.pos) < 14) G.shake = Math.min(1, G.shake + 0.3); }
      else G.fx.burst(p.pos, p.o.color, 8, 3);
      dropMesh(p.mesh); G.projectiles.splice(i, 1);
    }
  }
  G.curSkill = G.actor = null;
}
function updateHazards(dt) {
  for (let i = G.hazards.length - 1; i >= 0; i--) {
    const h = G.hazards[i]; h.t -= dt;
    let remove = h.t <= 0; G.curSkill = h.sk || null; G.actor = h.owner || null;
    if (h.type === 'totem') { totemTick(h, dt); if (!h.owner.alive) remove = true; }
    if (h.type === 'fire') {
      Net.mute++; G.hazardFx(h, dt); Net.mute--;
      h.tick -= dt;
      if (h.tick <= 0 && G.state === 'fight') { h.tick = 0.5; for (const e of G.fighters) if (e.alive && e.team !== h.owner.team && d2(e.pos, h.pos) < h.r + e.radius * 0.5 && Phys.los(h.pos, e.pos)) { const by = e.fireBy || (e.fireBy = new Map()); if (G.time - (by.get(h.owner) ?? -9) < 0.45) continue; by.set(h.owner, G.time); G.dot(h.owner, e, h.dps * 0.5, 'burn'); } } // (patches of one trail lie over each other: they burn as one fire)
    } else if (h.type === 'trapshut') { if (!h.on.alive || !h.on.has('root')) h.t = Math.min(h.t, 0.25);
    } else if (h.type === 'trap') {
      h.arm -= dt;
      if (h.arm <= 0 && G.state === 'fight') {
        for (const e of G.fighters) {
          if (e.alive && e.team !== h.owner.team && d2(e.pos, h.pos) < h.r) {
            if (!G.damage(h.owner, e, 90, { root: TRAP.root, kind: 'ranged', unblockable: true })) continue;
            G.trapSnap(h.owner, e); remove = true; break;
          }
        }
      }
    }
    if (remove) { dropMesh(h.mesh); G.hazards.splice(i, 1); }
  }
  G.curSkill = G.actor = null;
}

window.addEventListener('load', init);

// H: show every fighter's real hit capsule as a wireframe (the exact shape attacks are tested against)
function drawHitboxes() {
  for (const f of G.fighters) {
    if (f.gone) continue; if (!f.hbox) {
      f.hbox = new THREE.Mesh(new THREE.CapsuleGeometry(HIT_R, 1, 4, 12), new THREE.MeshBasicMaterial({ color: TEAM_COLORS[f.team], wireframe: true, transparent: true, opacity: 0.6, depthTest: false }));
      f.hbox.renderOrder = 10; scene.add(f.hbox);
    }
    const show = !!G.showHitboxes && f.alive && G.state !== 'menu';
    f.hbox.visible = show;
    if (!show) continue;
    const c = G.capsule(f); const len = Math.max(0.01, c.y1 - c.y0);
    f.hbox.position.set(c.x, (c.y0 + c.y1) / 2, c.z);
    f.hbox.scale.set(1, len, 1); // the cylinder part stretches; the round caps stay HIT_R
    f.hbox.geometry.dispose(); f.hbox.geometry = new THREE.CapsuleGeometry(HIT_R, len, 4, 12); f.hbox.scale.set(1, 1, 1);
  }
}

// ---------- healing and allies (support weapons) ----------
G.alliesOf = (f, range) => G.fighters.filter(a => a.alive && a.team === f.team && (range == null || d2(a.pos, f.pos) <= range));
G.heal = (src, tgt, amt) => {
  if (!tgt.alive || G.state !== 'fight') return 0;
  if (tgt.has('wither')) amt *= 0.7; if (tgt.hk) amt *= tgt.hk[tgt.wid].heal;
  const before = tgt.hp; tgt.hp = Math.min(tgt.maxHp, tgt.hp + amt);
  const got = tgt.hp - before; if (src) src.stats.heal += got;
  if (got >= 1) { tgt.healAcc = (tgt.healAcc || 0) + got; if (tgt.healAcc >= 20) { G.float(tgt, '+' + Math.round(tgt.healAcc), 'heal', src); tgt.healAcc = 0; } }
  return got;
};
