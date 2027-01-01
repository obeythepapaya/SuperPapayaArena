'use strict';
// The six weapons. Each has light attacks (combo), a charged heavy, a right-mouse action and three abilities (Q, R, F).
// Ability fields: cd (s), mana, ai {min,max range for bots, cond}, use(f) -> true if it went off.

// A melee swing as an action. o: dmg, range, arc (deg), wind (s until the hit), dur, anim, lunge (m), opts (damage effects)
// How long before the hit each swing sound starts, so that it is loudest as the blade lands
const SWING_LEAD = { heavySwing: 0.1, slash: 0.06, stab: 0.045, dagger: 0.03, rapier: 0.04 };
const swingSnd = (at, name, vol) => ({ at: Math.max(0, at - (SWING_LEAD[name] || 0)), hit: at, lead: SWING_LEAD[name] || 0, name, vol: vol ?? 1 });
// The slow two-handers (and the spear) step further into their swing: the whole body goes with the weight, and somebody backing off is still in reach (2026-12-24)
const STEP_IN = { gsword: 1.6, gaxe: 1.55, hammer: 1.85, sns: 1.35, spear: 1.7, hatchet: 1.2 }; // (longer since the reach fits the weapons: you step in instead of hitting past the metal)
function meleeAct(f, o) {
  const at = o.wind || 0.14, path = swingName(o.as || f.wid, o.anim || 'slash'), opts = Object.assign({ kind: 'melee', heavy: o.kind === 'heavy' }, o.opts || {});
  const act = {
    kind: o.kind || 'light', dur: o.dur || 0.45, anim: o.anim || 'slash', moveMul: o.moveMul ?? 0.3, lockFace: true, range: o.range,
    events: [{ at, fn: () => {
      if (path) return; // the blade itself hits, along its path (swing.js)
      G.fx.slash(f, o.range, o.arc, o.color || 0xffffff);
      G.melee(f, o.range, o.arc, o.dmg, opts);
    } }]
  };
  act.snds = [swingSnd(at, o.sound || (o.kind === 'heavy' ? 'heavySwing' : SWING_SOUND[f.wid] || 'slash'), 0.9)];
  if (o.last) act.last = true; if (o.cut) act.cut = o.cut;
  if (path) act.sweep = { at, dmg: o.dmg, arc: o.arc, opts, cut: o.cut, hit: new Set() };
  if (o.lunge) act.dash = { dist: o.lunge * (STEP_IN[f.wid] || 1), from: o.cut ? at * 0.3 : 0, to: at + 0.04, near: 1.25 };
  return act;
}

// The light attacks of the melee weapons (user, 2026-12-27: "light attacks do need to take longer, look at the video"; the ranged ones stay as they are).
// Measured picture by picture on the user's own clips: with a hatchet the blow lands 0.33 s after it starts, the next one 0.70 to 0.80 s later, and after the last one of a chain it is 1.03 s.
// hit = seconds until the blade passes straight ahead, next = until the next attack can start, both in real seconds. The heavier the weapon, the longer; and since a blow takes about twice as long as before, it hurts more (about 30 %: bot duels against the ranged weapons, dev/duel.code). cut = how quick the blade itself is (it did not change).
const MLIGHT = {
  hatchet: { cut: 0.06, base: { lunge: 0.9, range: 2.4, arc: 100, moveMul: 0.5 }, s: [
    { dmg: 104, anim: 'haA', hit: 0.33, next: 0.75 }, { dmg: 104, anim: 'haB', hit: 0.33, next: 0.79 }, { dmg: 112, anim: 'haC', hit: 0.33, next: 0.81 }, { dmg: 142, anim: 'haD', hit: 0.37, next: 1.07 }] },
  sns: { cut: 0.077, base: { range: 2.6, arc: 110 }, s: [
    { dmg: 126, anim: 'snA', hit: 0.33, next: 0.79, lunge: 1.1 }, { dmg: 132, anim: 'snB', hit: 0.33, next: 0.81, lunge: 1.1 }, { dmg: 168, anim: 'snC', hit: 0.38, next: 1.07, lunge: 1.8 }] },
  spear: { cut: 0.088, base: { range: 3.7, arc: 40, lunge: 0.6 }, s: [
    { dmg: 130, anim: 'spA', hit: 0.34, next: 0.81 }, { dmg: 130, anim: 'spB', hit: 0.34, next: 0.83 }, { dmg: 176, anim: 'spC', hit: 0.39, next: 1.09, lunge: 1.5 }] },
  gsword: { cut: 0.088, base: { lunge: 1, range: 3.2, arc: 120 }, s: [
    { dmg: 136, anim: 'gsA', hit: 0.39, next: 0.93 }, { dmg: 142, anim: 'gsB', hit: 0.39, next: 0.95 }, { dmg: 184, anim: 'gsC', hit: 0.44, next: 1.19, lunge: 1.6 }] },
  gaxe: { cut: 0.093, base: { lunge: 1.2, range: 3.1, arc: 140 }, s: [
    { dmg: 138, anim: 'axA', hit: 0.42, next: 1.0 }, { dmg: 144, anim: 'axB', hit: 0.42, next: 1.02 }, { dmg: 180, anim: 'axC', hit: 0.47, next: 1.25, lunge: 1.6 }] },
  hammer: { cut: 0.1, base: { range: 3.0, arc: 100, lunge: 1 }, s: [
    { dmg: 222, anim: 'hmA', hit: 0.5, next: 1.2 }, { dmg: 248, anim: 'hmB', hit: 0.54, next: 1.34 }] }
};
function lightAct(f) {
  const L = MLIGHT[f.wid], n = L.s.length, i = f.nextCombo(n), s = L.s[i], k = slowOf(f.wid, 'light') / PACE.light; // (k: the move's own clock against real time)
  f.startAct(meleeAct(f, { ...L.base, ...s, wind: s.hit * k, dur: s.next * k, cut: L.cut, last: i === n - 1 && n > 2 }));
}

const WEAPONS = {};
const RELOAD = 1.4; // musket reload (s)
const FOCUS_SHOTS = 5; // Shooter's Focus: rounds you get while kneeling
const SWING_SOUND = { sns: 'slash', spear: 'stab', daggers: 'dagger', rapier: 'rapier' };

WEAPONS.sns = {
  id: 'sns', name: 'Sword & Shield', role: 'Tank / Bruiser', pref: 1.6, atk: 2.1, rmb: 'block', strongBlock: true, hpMul: 1.2, speed: 1.07, icon: '🛡️', color: '#9fb6e0',
  desc: 'A sturdy frontliner. The shield blocks almost everything from the front, Bulwark Charge stuns and Steel Cyclone punishes crowds.',
  rmbText: 'Block (strong)',
  light(f) { lightAct(f); },
  heavy(f, c) {
    f.startAct(meleeAct(f, { kind: 'heavy', dmg: 148 + 40 * c, wind: 0.22, dur: 0.76, anim: 'thrust', range: 2.8, arc: 70, lunge: 2.4, opts: { stun: 0.45 } }));
  },
  abilities: {
    q: { name: 'Bulwark Charge', cd: 14, icon: '⛨', desc: 'Charge forward behind your shield. The first enemy hit is stunned for 1 s.', ai: { min: 2.5, max: 8 },
      use(f) {
        let hit = false;
        f.startAct({ kind: 'ability', grit: true, dur: 0.5, anim: 'bash', moveMul: 0, lockFace: true, range: 8, dash: { dist: 7.5, from: 0, to: 0.4 },
          update() {
            if (hit) return;
            const e = G.firstEnemyNear(f, 1.4, 100);
            if (e) { hit = true; f.act.dash.stopped = true; G.damage(f, e, 120, { stun: 1.0, knock: 2, kind: 'melee' }); G.fx.burst(e.chest(), 0xfff2c0, 12, 5); G.shakeAt(f, 0.3); }
          } });
        Sfx3(f, 'charge'); return true;
      } },
    r: { name: 'Steel Cyclone', cd: 10, icon: '🌀', desc: 'Spin with your blade, hitting everyone around you twice. The second hit knocks back.', ai: { min: 0, max: 2.3 },
      use(f) {
        f.startAct({ kind: 'ability', grit: true, dur: 0.55, anim: 'spin', moveMul: 0.5, lockFace: true, range: 3, events: [0.16, 0.36].map((at, i) => ({ at, fn: () => {
          G.fx.ring(f.pos, 3.1, 0xd8e4ff); Sfx3(f, 'cyclone'); G.aoe(f, f.pos, 3.1, 95, i ? { knock: 3, kind: 'melee' } : { kind: 'melee' });
        } })) });
        return true;
      } },
    f: { name: 'Iron Will', cd: 22, icon: '🗿', desc: 'For 4 s you take half damage and cannot be stunned, rooted or knocked back.', ai: { min: 0, max: 7, cond: (f) => f.hp < f.maxHp * 0.75 },
      use(f) { f.addStatus('defiant', 4); G.fx.ring(f.pos, 1.6, 0xffd36b); Sfx3(f, 'ironwill'); return true; } }
  }
};

WEAPONS.spear = {
  id: 'spear', name: 'Spear', role: 'Skirmisher', pref: 2.35, atk: 2.9, rmb: 'block', hpMul: 1.15, speed: 1.08, icon: '🔱', color: '#d8c38a',
  desc: 'Long reach. Poke from a safe distance, throw a spear to knock targets down and vault in for a stunning kick.',
  rmbText: 'Block',
  light(f) { lightAct(f); },
  heavy(f, c) {
    f.startAct(meleeAct(f, { kind: 'heavy', dmg: 156 + 42 * c, wind: 0.28, dur: 0.8, anim: 'stabH', range: 4.5, arc: 34, lunge: 1.5, opts: { knock: 3, slow: { mul: 0.6, t: 2 } } })); // (user, 2026-12-29: "Spear heavy is a stab." It was a wide sweep)
  },
  abilities: {
    q: { name: 'Hurl Spear', cd: 15, icon: '➶', desc: 'Throw a spear. The first enemy hit is knocked down (stunned 1.2 s).', ai: { min: 4, max: 22 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.62, anim: 'throw', moveMul: 0.3, lockFace: true, range: 25, events: [{ at: 0.31, fn: () => {
          G.projectile(f, { speed: 34, dmg: 190, radius: 0.35, life: 1.0, color: 0xd8c9a0, model: 'javelin', gravity: 4, opts: { stun: 1.2, knock: 2, knockdown: true, kind: 'ranged' } });
          Sfx3(f, 'javelin');
        } }] });
        return true;
      } },
    r: { name: 'Pole Vault', cd: 14, icon: '⤴', desc: 'Leap forward on your spear and kick down, stunning enemies where you land.', ai: { min: 3, max: 7.5 },
      use(f) {
        f.startAct({ kind: 'ability', grit: true, dur: 0.78, anim: 'leap', moveMul: 0, lockFace: true, range: 7, dash: { dist: 6.5, from: 0.05, to: 0.56 }, events: [
          { at: 0.06, fn: () => { f.vy = 7.5; } },
          { at: 0.58, fn: () => { G.fx.ring(f.pos, 2.5, 0xe0c080); G.fx.dust(f.pos); G.aoe(f, f.pos, 2.5, 140, { stun: 1.0, kind: 'melee' }); Sfx3(f, 'slam'); } }] });
        return true;
      } },
    f: { name: 'Rending Flurry', cd: 12, icon: '✴', desc: 'Four rapid stabs that make the target bleed for 4 s.', ai: { min: 0, max: 3.7 },
      use(f) {
        const ev = [];
        for (let i = 0; i < 4; i++) ev.push({ at: 0.14 + i * 0.15, fn: () => {
          G.fx.slash(f, 3.7, 26, 0xffd0d0); Sfx3(f, 'stab', 0.8);
          G.melee(f, 3.8, 35, 64, { bleed: { dps: 30, t: 4 }, kind: 'melee' });
        } });
        f.startAct({ kind: 'ability', dur: 0.85, anim: 'pokes', moveMul: 0.2, lockFace: true, range: 3.8, events: ev });
        return true;
      } }
  }
};

WEAPONS.musket = {
  id: 'musket', name: 'Musket', role: 'Marksman', pref: 17, atk: 45, rmb: 'aim', autoFire: true, reloadTime: RELOAD, hpMul: 0.85, speed: 0.97, icon: '🎯', color: '#c9a77a', projSpeed: 0,
  desc: 'Long-range sharpshooter. Hold right mouse to aim for heavy hits. Snare traps and a point-blank blast keep divers off you.',
  rmbText: 'Aim down sights (+50% damage, exact; from the hip the ball strays)',
  light(f) {
    if (f.reload > 0) return;
    const stance = f.has('stance'), ads = f.aiming;
    const aimed = ads && f.aimHeld > 0.45; // an aimed shot needs a moment of steady aim
    const dmg = stance ? 96 : aimed ? 138 : 88;
    f.startAct({ kind: 'light', dur: stance ? 0.3 : 0.3, anim: 'shoot', moveMul: 1, lockFace: true, range: 45, events: [{ at: ads || stance || f._shoulder > 0.05 ? 0.02 : 0.075, fn: () => { /* (from the hip the barrel swings up first) */
      const over = f.has('overload'), ember = f.has('emberload'); delete f.st.overload; delete f.st.emberload; // a round loaded by a skill
      if (over || ember) for (const k of ['q', 'r', 'f']) { const ab = f.kit.musket[k]; if (ab.loads === (over ? 'overload' : 'emberload')) f.cdsBy.musket[k] = ab.cd; } // (its cooldown starts now)
      G.hitscan(f, dmg * 0.75 * (over ? 1.5 : 1), 60, Object.assign({ kind: 'ranged', shot: true, over, spread: gunSpread(f), falloff: true }, ember ? { burn: { dps: 20, t: 9 } } : {}));
      if (over || ember) { G.fx.burst(f.tipPos(), over ? ROUND.overload : ROUND.emberload, 18, 5); if (over) G.shakeAt(f, 0.2); }
      f.reload = stance ? 0.36 : RELOAD;
      if (stance && f.has('stance') && --f.st.stance.n <= 0) { delete f.st.stance; f.reload = RELOAD; } // (the last round: up again, and load)
    } }] });
  },
  heavy(f) { this.light(f); },
  abilities: {
    q: { name: 'Scatter Blast', cd: 12, icon: '💥', desc: 'A shotgun blast in a cone in front of you that knocks enemies back.', ai: { min: 0, max: 6 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.45, anim: 'shoot', moveMul: 0.3, lockFace: true, range: 7, events: [{ at: 0.06, fn: () => {
          G.fx.cone(f, 7, 55, 0xffb060); Sfx3(f, 'shotgun'); G.fx.shot(f.tipPos(), f.aimDir, 1.5); G.shakeAt(f, 0.25);
          G.melee(f, 7, 55, 200, { knock: 5, kind: 'ranged' });
        } }] });
        return true;
      } },
    r: { name: 'Snare Trap', cd: 16, icon: '⛓', desc: 'Throw a steel trap. It snaps shut on an enemy it hits in the air (rooted 1.5 s), or lies open where it lands until somebody steps in it (rooted 2 s).', ai: { min: 1.5, max: 7 }, uses: (f) => trapMax(f),
      use(f) { const T = realT(f, 0.5); f.startAct({ kind: 'ability', dur: T, anim: 'tossTrap', moveMul: 0.6, stuck: true, lockFace: true, range: 8, events: [{ at: T * 0.5, fn: () => G.throwTrap(f) }] }); return true; } },
    f: { name: 'Deadeye', cd: 20, icon: '◎', desc: 'Kneel down: 5 rapid shots without reloading, within 5 s. A gun that is not loaded yet is loaded first. You cannot walk; a roll takes you out of it at any time.', ai: { min: 7, max: 38 },
      use(f) { f.addStatus('stance', 5 + f.reload, { n: FOCUS_SHOTS }); Sfx3(f, 'focus'); return true; } }
  }
};

WEAPONS.daggers = {
  id: 'daggers', name: 'Daggers', role: 'Assassin', pref: 1.5, atk: 2.2, rmb: 'block', hpMul: 1.0, speed: 1.12, icon: '🗡️', color: '#b9c2d4',
  desc: 'A fast assassin. Shade Step blinks behind your target, Knife Fan slows, and Fade turns you invisible for a crushing opener.',
  rmbText: 'Block (weak)',
  light(f) {
    const s = [{ dmg: 60, anim: 'stabR' }, { dmg: 60, anim: 'stabL' }, { dmg: 65, anim: 'stabR' }, { dmg: 92, anim: 'stabX', wind: 0.14, dur: 0.42 }][f.nextCombo(4)];
    f.startAct(meleeAct(f, Object.assign({ wind: 0.09, dur: 0.27, lunge: 0.8, range: 2.2, arc: 95, moveMul: 0.55 }, s)));
  },
  heavy(f, c) {
    f.startAct(meleeAct(f, { kind: 'heavy', dmg: 120 + 50 * c, wind: 0.2, dur: 0.55, anim: 'stabX', range: 2.4, arc: 70, lunge: 2, opts: { bleed: { dps: 25, t: 4 } } }));
  },
  abilities: {
    q: { name: 'Shade Step', cd: 12, icon: '👣', desc: 'Blink behind your target (or 7 m forward). Your next hit deals +50% damage.', ai: { min: 3, max: 11 },
      use(f) {
        const t = f.getAimTarget(11);
        G.fx.smoke(f.pos);
        if (t) {
          const b = fwd(t.yaw).multiplyScalar(-1.3);
          f.pos.set(t.pos.x + b.x, f.pos.y, t.pos.z + b.z);
          f.yaw = f.faceYaw = yawTo(f.pos, t.pos);
        } else {
          f.pos.add(fwd(f.faceYaw).multiplyScalar(7));
        }
        Phys.resolve(f.pos, f.radius);
        G.fx.smoke(f.pos); Sfx3(f, 'shadow');
        f.addStatus('empower', 3, { mul: 1.5 });
        return true;
      } },
    r: { name: 'Knife Fan', cd: 9, icon: '✦', desc: 'Throw three knives in a fan. Each slows the enemy it hits for 2 s.', ai: { min: 3, max: 14 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.4, anim: 'throw', moveMul: 0.5, lockFace: true, range: 15, events: [{ at: 0.14, fn: () => {
          for (const a of [-0.2, 0, 0.2]) G.projectile(f, { speed: 36, dmg: 85, radius: 0.32, life: 0.5, color: 0xcfd6e0, model: 'knife', yawOff: a, opts: { slow: { mul: 0.65, t: 2 }, kind: 'ranged' } });
          Sfx3(f, 'knives');
        } }] });
        return true;
      } },
    f: { name: 'Fade', cd: 22, icon: '👻', desc: 'Turn invisible for 3 s and move 30% faster. Your first hit deals double damage.', ai: { min: 4, max: 16, cond: (f) => f.hp > f.maxHp * 0.35 },
      use(f) { f.addStatus('vanish', 3); f.addStatus('empower', 4, { mul: 2 }); G.fx.smoke(f.pos); Sfx3(f, 'vanish'); return true; } }
  }
};

// Where you look: the crosshair's point as seen from your body; straight down the camera when that point is too close or off to the side
function lookYaw(f) {
  if (!f.isPlayer || f.aimYaw == null) return f.yaw;
  const d = f.aimDir, y = Math.atan2(d.x, d.z); return Math.hypot(d.x, d.z) > 0.25 && Math.abs(wrapAngle(y - f.aimYaw)) < 0.5 ? y : f.aimYaw;
}
const EMBER = { wait: 0.25, run: 1, dist: 16, turn: 2.6, pace: 0.85 / 1.2 }; // s of gathering, s of rushing, m, rad/s you can bend it; pace = the fire staff's skill clock (PACE, WEAPON_PACE)
const FLAMES = { dur: 99, mana: 18, bot: 2.4, wait: 0.35, reach: 6.5, arc: 40, dmg: 16, gap: 0.2 }; // s (it burns until the mana is gone: user, 2026-12-25), mana a second, s a bot keeps at it, s before you can stop it, m, degrees, damage every `gap` s
// The flamethrower: fire pours out where you aim while you walk slowly. Its key again, another skill, a switch or a roll ends it; so does a full stagger
// (o: another stream of the same kind, see GALE)
function flameStart(f, o) {
  let tick = 0, bl = 0;
  f.startAct({ kind: 'stance', loose: FLAMES.wait, flames: true, // (no mana comes back while it burns: `channeling`)
    dur: FLAMES.dur, anim: 'flames', moveMul: 1, range: o ? o.reach : FLAMES.reach, far: o ? 1 : up(f, 'fi_thr2') ? 1.31 : 1, update(dt) {
    if (f.reeling()) { f.act = null; return; }
    f.mana = Math.max(0, f.mana - FLAMES.mana * dt); if (f.mana <= 0 || (!f.isPlayer && !f.human && f.act.t > FLAMES.bot)) { f.act.dur = f.act.t; return; }
    if (o) { o.each(f, dt); tick -= dt; if (tick <= 0) { tick += FLAMES.gap; G.melee(f, o.reach, o.arc, o.dmg, { kind: 'magic', quiet: true, noStagger: true }); } bl -= dt; if (bl <= 0) { bl += o.every; Sfx3(f, o.snd, o.vol); } o.look(f, dt); return; }
    tick -= dt; if (tick <= 0) { tick += FLAMES.gap; Sfx3(f, 'flame', 0.8); G.melee(f, FLAMES.reach * f.act.far, FLAMES.arc, FLAMES.dmg, { kind: 'magic', burn: { dps: 20, t: 2 }, quiet: true, noStagger: true }); }
    G.fx.flame(f, dt);
  }, onEnd() { unlight(f); } });
  f.flameA = f.act; return true;
}
// however it ended (a roll, a stun, a switch): the lit key goes back to normal
function flameWatch(f) { if (f.act === f.flameA) return; f.flameA = null; unlight(f); }
function unlight(f) { for (const w of f.wids) for (const k of ['q', 'r', 'f']) if (f.kit[w][k].follow && f.kit[w][k].follow.name === 'Stop') delete f.st['fu_' + k]; }
// Wind Chill Burst (user, 2026-12-25: "like the flamethrower, but designed to push people back"): freezing wind out of both palms. Hardly any damage, but whoever stands in it
// is driven back the whole time, hardest right in front of you. Grit stands firm, a root holds the feet, a guard takes half of it
const GALE = { reach: 7.5, arc: 55, dmg: 8, every: 0.9, snd: 'sk_wind', vol: 1, near: 8.5, far: 5,
  each(f, dt) { for (const e of G.targets(f)) {
    if (!e.alive || e.pylon || e.boss || !e.knock || e.stands() || e.has('root') || !G.inSwing(f, e, GALE.reach, GALE.arc) || !Phys.los(f.pos, e.pos) || G.shielded(f, e)) continue;
    const d = new V3(e.pos.x - f.pos.x, 0, e.pos.z - f.pos.z), l = d.length(); if (l < 0.05) d.copy(fwd(f.yaw)); else d.divideScalar(l);
    const want = lerp(GALE.near, GALE.far, clamp((l - 2) / (GALE.reach - 2), 0, 1)) * (e.blocking ? 0.5 : 1), now = e.knock.dot(d); if (now < want) e.knock.addScaledVector(d, (want - now) * (1 - Math.exp(-14 * dt)));
  } },
  look(f, dt) { G.fx.gale(f, dt); } };
const FIRE_DROP = 7.5, GEYSER_R = 3.4; // how fast a fireball sinks (m/s2; an axe: 3.3), and how wide the pillar burns
WEAPONS.fire = {
  id: 'fire', name: 'Fire Staff', role: 'Mage', pref: 13, atk: 30, rmb: 'block', mana: true, hpMul: 0.87, speed: 0.97, icon: '🔥', color: '#ff8a3c', projSpeed: 30,
  desc: 'Burst caster. Fireballs set targets alight, Flame Geyser erupts under enemies and Ember Dash leaves a burning trail.',
  rmbText: 'Block (weak)',
  light(f) {
    if (castWait(f, 0)) return;
    f.startAct({ kind: 'light', dur: 0.5, anim: 'cast', moveMul: 0.6, lockFace: true, range: 30, events: [{ at: 0.17, fn: () => {
      G.projectile(f, { speed: 30, dmg: 96, radius: 0.38, life: 1.1, cross: true, gravity: FIRE_DROP, color: 0xff7a1a, model: 'fireball', opts: { burn: { dps: 15, t: 2 }, kind: 'magic' } });
      f.mana = Math.min(100, f.mana + 4); Sfx3(f, 'fireball', 0.8);
    } }] });
  },
  heavy(f, c) {
    if (castWait(f, 1, c)) return;
    f.startAct({ kind: 'heavy', dur: 0.6, anim: 'cast', moveMul: 0.4, lockFace: true, range: 30, events: [{ at: 0.15, fn: () => {
      G.projectile(f, { speed: 26, dmg: 125 + 40 * c, radius: 0.55, life: 1.3, cross: true, gravity: FIRE_DROP, color: 0xff5a00, model: 'fireball', scale: 1.8, explode: { r: 2.2, dmg: 45 }, opts: { burn: { dps: 25, t: 3 }, kind: 'magic' } });
      Sfx3(f, 'fireballBig');
    } }] });
  },
  abilities: {
    q: { name: 'Flame Geyser', cd: 12, mana: 30, icon: '♨', desc: 'After a short warning, flames erupt at the target spot, launching and stunning enemies.', ai: { min: 2, max: 18 },
      use(f) {
        const p = f.getAimGround(18);
        f.startAct({ kind: 'ability', dur: 0.5, anim: 'cast2', moveMul: 0.3, lockFace: true, range: 18, events: [{ at: 0.2, fn: () => {
          G.fx.telegraph(p, GEYSER_R, 0.6, 0xff6a00);
          G.later(0.6, () => { G.fx.pillar(p, GEYSER_R / 2.6); Sfx3At(p, 'geyser'); G.aoe(f, p, GEYSER_R, 210, { stun: 1.0, knockUp: 7, knockdown: true, kind: 'magic', unblockable: true }); });
        } }] });
        return true;
      } },
    r: { name: 'Ember Dash', cd: 14, mana: 20, icon: '💨', desc: 'Gather heat for a quarter second, then rush 16 m where you look, leaving a trail of fire that burns enemies. You steer it by looking, a little slower than you normally turn.', ai: { min: 0, max: 4 },
      use(f) {
        const flee = f.ctrl && f.ctrl.target, E = EMBER, from = E.wait * E.pace, to = from + E.run * E.pace; // (written in the move's own clock)
        const dir = flee ? new V3(f.pos.x - f.ctrl.target.pos.x, 0, f.pos.z - f.ctrl.target.pos.z).normalize().applyAxisAngle(UP, rand(-0.6, 0.6)) : fwd(lookYaw(f));
        let last = null;
        f.startAct({ kind: 'ability', dur: to + 0.06, anim: 'dash', moveMul: 0, lockFace: true, iframes: [from, from + 0.18], dash: { dist: E.dist, from, to, dirVec: dir },
          update(dt) {
            const a = f.act, d = a && a.dash; if (!d) return;
            if (!flee) { const c = wrapAngle(lookYaw(f) - Math.atan2(d.dir.x, d.dir.z)), m = a.t < from ? 20 : E.turn; d.dir.applyAxisAngle(UP, clamp(c, -m * dt, m * dt)); }
            f.yaw = f.faceYaw = Math.atan2(d.dir.x, d.dir.z);
            if (a.t < from) { G.fx.particle(new V3(f.pos.x + rand(-0.7, 0.7), f.pos.y + 0.1, f.pos.z + rand(-0.7, 0.7)), new V3(0, rand(2, 4), 0), pick([0xff7a1a, 0xffb040]), 0.12, 0.3, -1); return; }
            if (a.t < to && (!last || d2(last, f.pos) > 1.2)) { last = f.pos.clone(); G.firePatch(f, f.pos, 1.3, 3, 110); }
          },
          events: [{ at: from, fn: () => Sfx3(f, 'fireDash') }] });
        f.yaw = f.faceYaw = Math.atan2(dir.x, dir.z);
        return true;
      } },
    f: { name: 'Cinder Comet', cd: 16, mana: 35, icon: '☄', desc: 'Hurl a huge fireball that explodes, burning everyone nearby for 4 s.', ai: { min: 5, max: 25 },
      use(f) {
        f.startAct({ kind: 'ability', dur: 0.7, anim: 'cast2', moveMul: 0.2, lockFace: true, range: 25, events: [{ at: 0.34, fn: () => {
          G.projectile(f, { speed: 22, dmg: 110, radius: 0.75, life: 1.6, color: 0xff3a00, model: 'fireball', scale: 2.8, explode: { r: 4, dmg: 150, opts: { burn: { dps: 40, t: 4 } } }, opts: { kind: 'magic' } });
          Sfx3(f, 'meteorCast');
        } }] });
        return true;
      } }
  }
};

WEAPONS.rapier = {
  id: 'rapier', name: 'Rapier', role: 'Duelist', pref: 2.3, atk: 3.0, rmb: 'block', hpMul: 1.1, speed: 1.1, icon: '⚔️', color: '#e4d6b0',
  desc: 'An elegant duelist. Parry counters any attack, Lunge crosses the field in an instant and Crimson Flourish bleeds.',
  rmbText: 'Block',
  light(f) {
    const s = [{ dmg: 71 }, { dmg: 71 }, { dmg: 98, wind: 0.16, dur: 0.46, lunge: 1.4 }][f.nextCombo(3)];
    f.startAct(meleeAct(f, Object.assign({ wind: 0.11, dur: 0.34, anim: 'thrust', lunge: 0.9, range: 3.0, arc: 45 }, s)));
  },
  heavy(f, c) {
    f.startAct(meleeAct(f, { kind: 'heavy', dmg: 150 + 60 * c, wind: 0.25, dur: 0.6, anim: 'thrust', range: 3.2, arc: 40, lunge: 3 }));
  },
  abilities: {
    q: { name: 'Crimson Flourish', cd: 12, icon: '❋', desc: 'Three quick slashes. Every enemy hit bleeds for 5 s.', ai: { min: 0, max: 3 },
      use(f) {
        const ev = [0.12, 0.27, 0.42].map((at, i) => ({ at, fn: () => {
          G.fx.slash(f, 3, 120, 0xffb0b0); Sfx3(f, 'rapier', 0.9);
          G.melee(f, 3.1, 120, i === 2 ? 80 : 60, { bleed: { dps: 30, t: 5 }, kind: 'melee' });
        } }));
        f.startAct({ kind: 'ability', dur: 0.62, anim: 'slash2', moveMul: 0.3, lockFace: true, range: 3.1, events: ev });
        return true;
      } },
    r: { name: 'Parry', cd: 14, icon: '↺', desc: 'Stand ready for 1 s. If anything hits you, you take no damage, stun the attacker and strike back.', ai: { min: 0, max: 4, reactive: true },
      use(f) { f.addStatus('riposte', 1.0); f.startAct({ kind: 'stance', dur: 1.0, anim: 'parry', moveMul: 0, events: [] }); Sfx3(f, 'parryReady'); return true; } },
    f: { name: 'Lunge', cd: 13, icon: '➹', desc: 'Lunge 8 m forward, striking the first enemy in your path for big damage.', ai: { min: 3, max: 9 },
      use(f) {
        let hit = false;
        f.startAct({ kind: 'ability', grit: true, dur: 0.5, anim: 'thrust', moveMul: 0, lockFace: true, range: 9, dash: { dist: 8.5, from: 0, to: 0.36 },
          update() {
            if (hit) return;
            const e = G.firstEnemyNear(f, 1.5, 80);
            if (e) { hit = true; f.act.dash.stopped = true; G.damage(f, e, 200, { knock: 2, kind: 'melee' }); G.fx.burst(e.chest(), 0xffffff, 12, 5); }
          } });
        Sfx3(f, 'lunge');
        return true;
      } }
  }
};

const WEAPON_ORDER = ['sns', 'spear', 'musket', 'daggers', 'fire', 'rapier'];
