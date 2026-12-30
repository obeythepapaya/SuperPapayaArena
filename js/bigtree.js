'use strict';
// Big mastery trees (branch big-trees, 2026-12-25; user: "They gave 19 skill points, I plan to keep it the same" / "I want it like theirs"):
// 19 nodes in each branch (3 skills, 6 upgrades, 9 passives, 1 capstone), 38 for a weapon, and TREE_POINTS = 19: you can have half of it.
// Loaded right after arts.js. It adds six passives to every branch and gives every node its place: y = row (0 to 4), x = column (0 to 4).
// The kinds of bonuses and most numbers follow the genre; all names, icons and texts are ours.
// With the big trees everybody hits harder and shooters gain the most (they use their bonuses all the time). The trees keep their numbers; the weapons themselves make up for it (from bot fights, dev/simmany.html)
const TREE_EDGE = { gsword: 1.08, hammer: 1.07, sns: 1.1, spear: 1.08, gaxe: 1.07, hatchet: 1, void: 0.93, ice: 0.95, fire: 0.93, life: 0.93, musket: 1.325 }; // (musket: all its damage +20% on 2026-12-29 and another +20% on 2026-12-30, it was 0.92 and then 1.104)
{
  const L = (o, c) => !c.sk && !o.heavy && !o.quiet, H = (o, c) => !c.sk && !!o.heavy, own = (o, c) => !c.sk && !o.quiet; // a light hit, a heavy hit, either
  const low = (e, p) => e.hp < e.maxHp * p, foes = (f, r) => G.enemiesOf(f).filter(e => d2(e.pos, f.pos) < r).length, thrown = (o) => o.kind === 'ranged';
  const mul = (m, when) => ({ mul: (f, e, o, c) => (when(f, e, o, c) ? m : 1) });
  const hit = (fn) => ({ hit: fn }), kill = (fn) => ({ kill: fn }), block = (fn, m) => ({ block: (f, e, o) => { fn(f, e, o); return m || 1; } });
  // every n-th hit that counts is a critical one (no dice: you can plan it)
  const nth = (k, n, when, m) => ({ mul: (f, e, o, c) => { if (o.quiet || !when(f, e, o, c)) return 1; f[k] = (f[k] || 0) + 1; if (f[k] % n) return 1; o.critNow = true; return m || 1.4; } });
  // every n-th light hit does something (a swing through three people counts once)
  const beat = (k, n, fn) => ({ hit: (f, e, o, c) => { if (!L(o, c) || !oncePer(f, k)) return; f[k] = (f[k] || 0) + 1; if (f[k] % n === 0) fn(f, e, o, c); } });
  const one = (f, list) => { for (const k of list) if (f.has(k)) { delete f.st[k]; return true; } return false; }; // takes one debuff off
  const BAD = ['root', 'slow', 'rend', 'burn', 'bleed', 'poison', 'weaken', 'wither'], back = (f, share) => { for (const k of ['q', 'r', 'f']) if (f.kit[f.wid][k]) cutOne(f, f.kit[f.wid][k], f.kit[f.wid][k].cd * share); };
  const GOOD = ['might', 'haste', 'fortify', 'empower', 'resolve', 'fury', 'guard', 'answer', 'footing', 'poise', 'berserk'], goods = (f) => GOOD.reduce((n, k) => n + (f.has(k) ? 1 : 0), 0);
  const bleed = (f, e, dps, t) => { const b = e.st.bleed; if (!b || b.t <= 0 || b.dps <= dps) e.addStatus('bleed', t, { dps, src: f, acc: (b && b.acc) || 0 }); };
  const scorch = (f, e, dps, t) => { const b = e.st.burn; if (!b || b.t <= 0 || b.dps <= dps) e.addStatus('burn', t, { dps, src: f, acc: (b && b.acc) || 0 }); };
  const refund = (share) => ({ use: (f, ab) => { if (ab.mana) mana(f, ab.mana * share); } }), cheapRoll = (n) => ({ dodge: (f) => stamina(f, n) });
  const calm = (f, s) => G.time - (f.lastDmgT || -99) > s;

  // [id, name, icon, text, hooks]: in rows 0, 1, 2 beside the skills, then three in row 3
  const MORE = {
    gsword: [[
      ['gs_full', 'Fresh Arms', '💪', '+20% damage while you are above 90% health.', mul(1.2, (f) => f.hp > f.maxHp * 0.9)],
      ['gs_weak', 'Into the Gap', '🎯', '+10% damage to enemies with a debuff.', mul(1.1, (f, e) => debuffs(e) > 0)],
      ['gs_beat', 'Fourth Beat', '✴️', 'Every fourth hit is a critical hit: +40%.', nth('gsC', 4, (f, e, o, c) => own(o, c))],
      ['gs_enter', 'Lose Your Temper', '😠', 'A heavy hit puts you in Fury for 5 s: +15% damage dealt and taken, heavy attacks charge twice as fast.', hit((f, e, o, c) => { if (H(o, c) && !f.has('fury')) { delete f.st.guard; f.addStatus('fury', 5); } })],
      ['gs_red', 'Red Wind', '🩸', 'Critical hits give you 5 stamina and heal you for 40 (once a second).', hit((f, e, o, c) => { if (c.crit && every(f, 'gsred', 1)) { stamina(f, 5); G.heal(f, f, 40); } })],
      ['gs_next', "Who's Next", '☠️', 'Taking somebody down brings your greatsword skills back 50% sooner.', kill((f) => back(f, 0.5))]
    ], [
      ['gs_brace', 'Set Your Feet', '🦶', 'A block that holds puts you in Guard for 5 s: 15% less damage taken, and charging a heavy attack blocks.', block((f) => { if (!f.has('fury')) f.addStatus('guard', Math.max(5, (f.st.guard && f.st.guard.t) || 0)); })],
      ['gs_first', 'First One Is Free', '🎁', 'Above 90% health you take 20% less damage.', { taken: (f) => (f.hp > f.maxHp * 0.9 ? 0.8 : 1) }],
      ['gs_chip', 'Chip the Edge', '💔', 'Enemies whose blows you block take 5% more damage for 5 s.', block((f, e) => { if (d2(e.pos, f.pos) < 5) rend(e, 5, 5); })],
      ['gs_stack', 'Well Fed', '🍞', '+3% damage for every bonus on you (four at most).', { mul: (f) => 1 + 0.03 * Math.min(4, goods(f)) }],
      ['gs_open', 'Deep Cuts', '🩹', 'Heavy hits make the enemy bleed for 25 a second (6 s).', hit((f, e, o, c) => { if (H(o, c)) bleed(f, e, 25, 6); })],
      ['gs_shrug', 'Brush It Off', '🧹', 'Every third light hit takes one debuff off you.', beat('gsS', 3, (f) => one(f, BAD))]
    ]],
    hatchet: [[
      ['ha_wash', 'Spit It Out', '💦', 'Below 30% health, a hit takes burns, bleeds and poison off you (once every 20 s).', hit((f) => { if (low(f, 0.3) && every(f, 'hawash', 20)) cleanse(f, ['burn', 'bleed', 'poison']); })],
      ['ha_three', 'Count to Three', '🥁', 'Every third light hit makes your next hit 30% stronger.', beat('haT', 3, (f) => then(f, () => f.addStatus('empower', 5, { mul: 1.3 })))],
      ['ha_skin', 'Hard to Hold', '🔰', 'Every third light hit makes you take 15% less damage for 3 s.', beat('haF', 3, (f) => armor(f, 15, 3))],
      ['ha_wild', 'Wild Swing', '🌪️', 'A heavy hit gives +30% damage for 3 s.', hit((f, e, o, c) => { if (H(o, c)) then(f, () => might(f, 1.3, 3)); })],
      ['ha_run', 'After Them', '👟', 'Hitting an enemy below half health makes you 15% faster for 3 s.', hit((f, e) => { if (low(e, 0.5)) haste(f, 1.15, 3); })],
      ['ha_kill', 'Trophy', '🏆', 'Taking somebody down heals you for 15% of your health and fills your stamina.', kill((f) => { G.heal(f, f, f.maxHp * 0.15); stamina(f, 100); })]
    ], [
      ['ha_ref', 'Plenty More', '🧺', 'Axes that hit an enemy with a debuff take 5% off your hatchet cooldowns.', hit((f, e, o, c) => { if (!c.sk && thrown(o) && c.debuffs) back(f, 0.05); })],
      ['ha_wind', 'Breathe In', '🔋', 'Hits on enemies with a debuff give you 10 stamina (once every half second).', hit((f, e, o, c) => { if (c.debuffs && !o.quiet && every(f, 'hawind', 0.5)) stamina(f, 10); })],
      ['ha_easy', 'Loose Shoulder', '🤾', 'For 3 s after a roll your axes deal 10% more damage.', { dodge: (f) => { f.rolledAx = G.time; }, mul: (f, e, o) => (thrown(o) && G.time - (f.rolledAx || -9) < 3 ? 1.1 : 1) }],
      ['ha_sore', 'Same Spot', '🎯', '+10% damage to enemies with a debuff.', mul(1.1, (f, e) => debuffs(e) > 0)],
      ['ha_nick', 'Nicked Leg', '🐌', 'Hard throws slow the enemy by 20% for 2 s.', hit((f, e, o, c) => { if (thrown(o) && H(o, c)) slowed(e, 20, 2); })],
      ['ha_good', 'Good Throw', '⭐', 'Critical hits give you 10 stamina and take 0.5 s off your hatchet cooldowns.', hit((f, e, o, c) => { if (c.crit) { stamina(f, 10); cut(f, 0.5); } })]
    ]],
    spear: [[
      ['sp_heavy', 'One After the Other', '🔁', 'A heavy hit within 5 s of the last one deals 10% more damage.', { mul: (f, e, o, c) => (H(o, c) && G.time - (f.spH || -9) < 5 ? 1.1 : 1), hit: (f, e, o, c) => { if (H(o, c)) f.spH = G.time; } }],
      ['sp_breath', 'Short of Breath', '😮‍💨', 'Below half stamina it comes back 30% faster.', { stam: (f) => (f.stamina < 50 ? 1.3 : 1) }],
      ['sp_step', 'Light Step', '👣', 'Rolls cost 7 stamina less.', cheapRoll(7)],
      ['sp_tip', 'Only the Tip', '📍', 'Every fourth hit from 2.6 m or farther is a critical hit: +40%.', nth('spC', 4, (f, e, o, c) => c.dist >= 2.6)],
      ['sp_coat', 'Behind the Point', '🔰', 'A heavy hit makes you take 15% less damage for 2 s.', hit((f, e, o, c) => { if (H(o, c)) armor(f, 15, 2); })],
      ['sp_air', 'Good Lungs', '🔋', 'Critical hits give you 20 stamina.', hit((f, e, o, c) => { if (c.crit) stamina(f, 20); })]
    ], [
      ['sp_quick', 'Quick Hands', '✴️', 'Every fifth light hit is a critical hit: +40%.', nth('spL', 5, (f, e, o, c) => L(o, c))],
      ['sp_shin', 'Mind Your Shins', '🐌', 'Every third light hit slows the enemy by 30% for 2 s.', beat('spS', 3, (f, e) => slowed(e, 30, 2))],
      ['sp_wall', 'Through the Wall', '🗿', '+20% damage to enemies who cannot be interrupted right now.', mul(1.2, (f, e) => e.hasGrit && e.hasGrit())],
      ['sp_end', 'Last Push', '💀', '+15% damage to enemies below 30% health.', mul(1.15, (f, e) => low(e, 0.3))],
      ['sp_slow', 'Slow to Heal', '⏱️', 'Critical hits make every debuff on the enemy last 20% longer.', hit((f, e, o, c) => { if (c.crit) extend(e, 0.2); })],
      ['sp_red', 'Red Tip', '🩸', 'Heavy hits make the enemy bleed for 20 a second (4 s).', hit((f, e, o, c) => { if (H(o, c)) bleed(f, e, 20, 4); })]
    ]],
    sns: [[
      ['sn_eye', 'Quick Eye', '✴️', 'Every fifth hit is a critical hit: +40%.', nth('snC', 5, (f, e, o, c) => own(o, c))],
      ['sn_wash', 'Clean Blade', '✨', 'A heavy hit takes one debuff off you.', hit((f, e, o, c) => { if (H(o, c) && oncePer(f, 'snw')) one(f, BAD); })],
      ['sn_third', 'Nicked Heel', '🐌', 'Every third light hit slows the enemy by 20% for 2 s.', beat('snT', 3, (f, e) => slowed(e, 20, 2))],
      ['sn_walk', 'Walking Shield', '🚶', 'You move 33% faster while you block.', { blockMove: 1.33 }],
      ['sn_seen', 'Seen That', '👁️', 'A block that holds gives +10% damage for 8 s.', block((f) => might(f, 1.1, 8))],
      ['sn_rush', 'Good Hit', '💨', 'Critical hits make you 20% faster for 5 s.', hit((f, e, o, c) => { if (c.crit) haste(f, 1.2, 5); })]
    ], [
      ['sn_plate', 'Thick Plate', '🪖', 'You take 5% less damage from weapons.', { taken: (f, e, o) => (o.kind === 'magic' ? 1 : 0.95) }],
      ['sn_ward', 'Old Charm', '🧿', 'You take 10% less damage from magic.', { taken: (f, e, o) => (o.kind === 'magic' ? 0.9 : 1) }],
      ['sn_far', 'Rain on the Roof', '☔', 'Blocking shots and spells costs 25% less stamina.', { block: (f, e, o) => (o && o.kind !== 'melee' ? 0.75 : 1) }],
      ['sn_busy', 'Busy Shield', '♻️', 'Every blocked hit takes 3% off your sword and shield cooldowns.', block((f) => back(f, 0.03))],
      ['sn_last', 'And Stay There', '3️⃣', 'Every third light hit deals 15% more damage.', { mul: (f, e, o, c) => { if (!L(o, c)) return 1; f.snL = (f.snL || 0) + 1; return f.snL % 3 ? 1 : 1.15; } }],
      ['sn_even', 'Slow Breath', '🌬️', 'Stamina comes back 20% faster.', { stam: () => 1.2 }]
    ]],
    gaxe: [[
      ['ax_beat', 'Sixth Sense', '✴️', 'Every sixth hit is a critical hit: +50%.', nth('axC', 6, (f, e, o, c) => own(o, c), 1.5)],
      ['ax_warm', 'Warm Hands', '❤️', 'Critical hits heal you for 10% of their damage and give 10 stamina.', hit((f, e, o, c) => { if (c.crit) { G.heal(f, f, c.dmg * 0.1); stamina(f, 10); } })],
      ['ax_no', 'Do Not Do That', '😤', 'When somebody blocks your blow you deal 15% more damage for 10 s.', { stopped: (f) => might(f, 1.15, 10) }],
      ['ax_brink', 'Not Done Yet', '🩹', 'Below 30% health your hits heal you for 10% of the damage.', hit((f, e, o, c) => { if (low(f, 0.3)) G.heal(f, f, c.dmg * 0.1); })],
      ['ax_two', 'Two at Once', '💨', 'A swing that hits two enemies makes you 20% faster for 3 s.', hit((f, e, o, c) => { const a = f.act; if (c.sk || !a) return; a.two = (a.two || 0) + 1; if (a.two === 2) haste(f, 1.2, 3); })],
      ['ax_kill', 'Good Harvest', '🌾', 'Taking somebody down brings your great axe skills back 40% sooner.', kill((f) => back(f, 0.4))]
    ], [
      ['ax_wind', 'Smell of Sweat', '🔋', 'Hitting an enemy below half health gives you 40 stamina (once every 10 s).', hit((f, e) => { if (low(e, 0.5) && every(f, 'axw', 10)) stamina(f, 40); })],
      ['ax_come', 'Come Here', '🪝', 'Heavy hits pull the enemy toward you.', hit((f, e, o, c) => { if (H(o, c)) pushFrom(f.pos, e, -1.2); })],
      ['ax_rock', 'Like a Rock', '🪨', 'You take 20% less damage during your own heavy attacks.', { taken: (f) => (f.act && f.act.kind === 'heavy' ? 0.8 : 1) }],
      ['ax_many', 'The More the Better', '👥', '+10% damage while three or more enemies are within 5 m.', mul(1.1, (f) => foes(f, 5) >= 3)],
      ['ax_thick', 'Thick of It', '🛡️', '10% less damage taken while two or more enemies are within 5 m.', { taken: (f) => (foes(f, 5) >= 2 ? 0.9 : 1) }],
      ['ax_crack', 'Knock Knock', '🚪', 'Your blows take 12 more stamina from anyone who blocks them.', { stopped: (f, e) => stamina(e, -12) }]
    ]],
    hammer: [[
      ['hm_pen', 'Dents', '🔩', 'Your hits deal 5% more damage: armor does not help much against a hammer.', { mul: () => 1.05 }],
      ['hm_tire', 'Wear Them Out', '😮‍💨', 'Your skills take 15 stamina from everyone they hit.', hit((f, e, o, c) => { if (c.sk && !o.quiet) stamina(e, -15); })],
      ['hm_firm', 'No Way Past', '🗿', 'You take 20% less damage during your own heavy attacks.', { taken: (f) => (f.act && f.act.kind === 'heavy' ? 0.8 : 1) }],
      ['hm_end', 'Last Nail', '🔨', 'Heavy hits deal 15% more damage to enemies below 30% health.', mul(1.15, (f, e, o, c) => H(o, c) && low(e, 0.3))],
      ['hm_pain', 'That Hurt', '😡', 'Being hit gives you +20% damage for 2 s (once every 4 s).', { taken: (f, e, o) => { if (!o.quiet && every(f, 'hmp', 4)) might(f, 1.2, 2); return 1; } }],
      ['hm_kill', 'Next Wall', '🧱', 'Taking somebody down brings your hammer skills back 40% sooner.', kill((f) => back(f, 0.4))]
    ], [
      ['hm_push', 'Make Room', '💨', 'Hitting an enemy with a debuff makes you 15% faster for 3 s.', hit((f, e, o, c) => { if (c.debuffs) haste(f, 1.15, 3); })],
      ['hm_shake', 'Shake Your Head', '🧹', 'Every second light hit takes one debuff off you.', beat('hmS', 2, (f) => one(f, BAD))],
      ['hm_run', 'Head Down', '🐂', 'You take 10% less damage while running.', { taken: (f) => (!f.act && !f.blocking && Math.hypot(f.velEst.x, f.velEst.z) > 4 ? 0.9 : 1) }],
      ['hm_more', 'Keep Knocking', '⏳', 'Light hits on an enemy with a debuff take 7% off your hammer cooldowns.', hit((f, e, o, c) => { if (L(o, c) && c.debuffs && oncePer(f, 'hmm')) back(f, 0.07); })],
      ['hm_sore', 'Already Broken', '💔', '+15% damage to enemies with a debuff.', mul(1.15, (f, e) => debuffs(e) > 0)],
      ['hm_dizzy', 'Still Dizzy', '💫', 'Enemies you hit while they are stunned or down are slowed by 20% for 4 s.', hit((f, e) => { if (e.has('stun') || e.has('down')) slowed(e, 20, 4); })]
    ]],
    musket: [[
      ['mu_three', 'Three in a Row', '🎳', 'Every third headshot reloads the musket at once.', hit((f, e, o) => { if (!o.head) return; f.muH = (f.muH || 0) + 1; if (f.muH % 3 === 0) G.later(0.12, () => { if (f.alive && f.reload > 0) { f.reload = 0; Sfx3(f, 'reload', 0.8); } }); })],
      ['mu_cool', 'Cold Blood', '⏳', 'Headshots take 10% off your musket cooldowns.', hit((f, e, o) => { if (o.head) back(f, 0.1); })],
      ['mu_quiet', 'Long Wait', '🤫', 'The first shot after 4 s without one deals 8% more damage.', { mul: (f, e, o) => (o.shot && G.time - (f.muQ ?? -99) > 4 ? 1.08 : 1), hit: (f, e, o) => { if (o.shot) f.muQ = G.time; } }],
      ['mu_hot', 'Got One', '🔥', 'A headshot gives +8% damage for 5 s.', hit((f, e, o) => { if (o.head) might(f, 1.08, 5); })],
      ['mu_clean', 'Clean Start', '🥇', '+6% damage to enemies above 90% health.', mul(1.06, (f, e) => e.hp > e.maxHp * 0.9)],
      ['mu_kill', 'Notch in the Stock', '🪵', 'Taking somebody down reloads the musket and makes you 20% faster for 4 s.', kill((f) => { f.reload = 0; haste(f, 1.2, 4); })]
    ], [
      ['mu_fin', 'Finish the Job', '💀', '+8% damage to enemies below 30% health.', mul(1.08, (f, e) => low(e, 0.3))],
      ['mu_crack', 'Splinters', '🪚', 'Your shots take 12 more stamina from anyone who blocks them.', { stopped: (f, e) => stamina(e, -12) }],
      ['mu_step', 'Side Step', '👣', 'Rolls cost 7 stamina less.', cheapRoll(7)],
      ['mu_near', 'Too Close for Me', '🏃', 'Hitting an enemy within 8 m makes you 10% faster for 3 s.', hit((f, e, o, c) => { if (c.dist < 8) haste(f, 1.1, 3); })],
      ['mu_prey', 'On the Trail', '🐾', 'Hitting an enemy with a debuff gives +5% damage for 5 s.', hit((f, e, o, c) => { if (c.debuffs) might(f, 1.05, 5); })],
      ['mu_coat', 'Padded Coat', '🧥', 'You take 10% less damage from enemies within 4 m.', { taken: (f, e) => (d2(e.pos, f.pos) < 4 ? 0.9 : 1) }]
    ]],
    fire: [[
      ['fi_light', 'Sparks', '✨', 'Light hits burn for 8 a second (4 s).', hit((f, e, o, c) => { if (L(o, c)) scorch(f, e, 8, 4); })],
      ['fi_beat', 'Seventh Flame', '✴️', 'Every seventh hit is a critical hit: +30%.', nth('fiC', 7, (f, e, o, c) => own(o, c), 1.3)],
      ['fi_save', 'Small Fire', '🪔', 'Your fire skills give 15% of their mana back.', refund(0.15)],
      ['fi_calm', 'Undisturbed', '🧘', '+6% damage while you have not been hurt for 3 s.', mul(1.06, (f) => calm(f, 3))],
      ['fi_far', 'Long Throw', '🔭', '+5% damage to enemies at least 14 m away.', mul(1.05, (f, e, o, c) => c.dist >= 14)],
      ['fi_kill', 'More Wood', '🪵', 'Taking somebody down gives you 40 mana and takes 25% off your fire cooldowns.', kill((f) => { mana(f, 40); back(f, 0.25); })]
    ], [
      ['fi_brink', 'Cornered Fire', '😠', '+10% damage while you are below half health.', mul(1.1, (f) => low(f, 0.5))],
      ['fi_touch', 'Do Not Touch', '🥵', 'Whoever hits you up close burns for 20 a second (3 s, once every 5 s).', { taken: (f, e, o) => { if (o.kind === 'melee' && every(f, 'fit', 5)) scorch(f, e, 20, 3); return 1; } }],
      ['fi_warm', 'Warm Glow', '🔰', 'Hitting a burning enemy makes you take 15% less damage for 2 s.', hit((f, e, o, c) => { if (c.burning && !o.quiet) armor(f, 15, 2); })],
      ['fi_idle', 'Let It Rest', '💧', 'After 5 s without a skill your mana comes back three times as fast.', { use: (f) => { f.fiU = G.time; }, manaR: (f) => (G.time - (f.fiU || 0) > 5 ? 3 : 1) }],
      ['fi_ash', 'Ash in the Wound', '☣️', 'Burning enemies you hit heal 30% less for 3 s.', hit((f, e, o, c) => { if (c.burning) e.addStatus('wither', 3); })],
      ['fi_roll', 'Put It Out', '🧯', 'A roll takes burns, bleeds and poison off you and gives 10 mana (once every 8 s).', { dodge: (f) => { if (every(f, 'fir', 8)) { cleanse(f, ['burn', 'bleed', 'poison']); mana(f, 10); } } }]
    ]],
    life: [[
      ['li_calm', 'Steady Light', '🧘', '+8% healing while you have not been hurt for 3 s.', {}],
      ['li_air', 'Fresh Air', '💨', 'Using a life staff skill makes you 12% faster for 3 s.', { use: (f) => haste(f, 1.12, 3) }],
      ['li_save', 'Little Is Enough', '🫙', 'Your life staff skills give 15% of their mana back.', refund(0.15)],
      ['li_near', 'Near and Dear', '🤗', '+8% healing for teammates within 8 m.', {}],
      ['li_arm', 'Long Arm', '🔭', 'You can lock on to teammates up to 24 m away.', {}],
      ['li_relief', 'A Sigh of Relief', '😮‍💨', 'Taking somebody down gives you 30 mana and heals everybody of yours within 10 m for 60.', kill((f) => { mana(f, 30); for (const a of G.alliesOf(f, 10)) mend(f, a, 60); })]
    ], [
      ['li_bark', 'Thick Bark', '🌳', 'You take 6% less damage.', { taken: () => 0.94 }],
      ['li_step', 'Light on Your Feet', '👣', 'After a roll your heals are 10% stronger for 4 s.', { dodge: (f) => { f._rollT = G.time; } }],
      ['li_after', 'Now You', '⚔️', '+7% damage for 4 s after you healed somebody.', mul(1.07, (f) => G.time - (f._healT ?? -9) < 4)],
      ['li_even', 'Forest Air', '🍃', 'Stamina comes back 20% faster.', { stam: () => 1.2 }],
      ['li_beat', 'Seventh Seed', '✴️', 'Every seventh hit is a critical hit: +30%.', nth('liC', 7, (f, e, o, c) => own(o, c), 1.3)],
      ['li_hold', 'Nothing Gets By', '🔰', 'Blocking a blow gives you 8 mana.', block((f) => mana(f, 8))]
    ]],
    ice: [[
      ['ic_far', 'From the Peak', '🏔️', '+6% damage to enemies at least 14 m away.', mul(1.06, (f, e, o, c) => c.dist >= 14)],
      ['ic_beat', 'Seventh Flake', '✴️', 'Every seventh hit is a critical hit: +30%, and gives you 8 mana.', { mul: nth('icC', 7, (f, e, o, c) => own(o, c), 1.3).mul, hit: (f, e, o, c) => { if (c.crit) mana(f, 8); } }],
      ['ic_three', 'Drip, Drip, Drip', '💧', 'Every third light hit gives you 10 mana.', beat('icT', 3, (f) => mana(f, 10))],
      ['ic_after', 'Cold Snap', '🌬️', 'Using an ice skill gives +10% damage for 3 s.', { use: (f) => then(f, () => might(f, 1.1, 3)) }],
      ['ic_full', 'Rested', '🔋', '+5% damage while your stamina is above 95.', mul(1.05, (f) => f.stamina > 95)],
      ['ic_kill', 'Clear Sky', '🌤️', 'Taking somebody down takes 35% off your ice cooldowns.', kill((f) => back(f, 0.35))]
    ], [
      ['ic_sip', 'Melt a Little', '🥤', 'Every hit gives you 3 mana (twice a second at most).', hit((f) => { if (every(f, 'ics', 0.5)) mana(f, 3); })],
      ['ic_even', 'Mountain Air', '🌬️', 'Stamina comes back 20% faster.', { stam: () => 1.2 }],
      ['ic_cool', 'Fresh Snow', '♻️', 'Your ice skills start with 10% of their cooldown already gone.', { use: (f, ab) => G.later(0.05, () => cutOne(f, ab, ab.cd * 0.1)) }],
      ['ic_numb', 'Numb Fingers', '🧤', 'You take 12% less damage from slowed and rooted enemies.', { taken: (f, e) => (e.has('slow') || e.has('root') ? 0.88 : 1) }],
      ['ic_slip', 'Slippery', '👣', 'Rolls cost 7 stamina less and take slows off you.', { dodge: (f) => { stamina(f, 7); delete f.st.slow; } }],
      ['ic_save', 'Little by Little', '🫙', 'Your ice skills give 20% of their mana back.', refund(0.2)]
    ]],
    void: [[
      ['vo_low', 'Empty Vessel', '🫙', '+8% damage while you are below half mana.', mul(1.08, (f) => f.mana < 50)],
      ['vo_beat', 'Seventh Star', '✴️', 'Every seventh hit is a critical hit: +30%.', nth('voC', 7, (f, e, o, c) => own(o, c), 1.3)],
      ['vo_cool', 'Short Night', '⏳', 'Critical hits take 8% off your void cooldowns.', hit((f, e, o, c) => { if (c.crit) back(f, 0.08); })],
      ['vo_warm', 'What Is Yours', '❤️', 'Critical hits heal you for 60.', hit((f, e, o, c) => { if (c.crit) G.heal(f, f, 60); })],
      ['vo_bare', 'Nothing Left', '😶', '+8% damage while all three of your void skills are waiting.', mul(1.08, (f) => { const c = f.cdsBy.void; return !!c && c.q > 0 && c.r > 0 && c.f > 0; })],
      ['vo_kill', 'It Was Hungry', '🌑', 'Taking somebody down heals you for 15% of your health and gives 30 mana.', kill((f) => { G.heal(f, f, f.maxHp * 0.15); mana(f, 30); })]
    ], [
      ['vo_far', 'From the Dark', '🔭', 'Charged bolts deal 8% more damage to enemies at least 8 m away.', mul(1.08, (f, e, o, c) => H(o, c) && c.dist >= 8)],
      ['vo_save', 'Borrowed Power', '🪔', 'Your void skills give 20% of their mana back.', refund(0.2)],
      ['vo_slow', 'Heavy Limbs', '🐌', 'Charged bolts slow the enemy by 20% for 2 s.', hit((f, e, o, c) => { if (H(o, c)) slowed(e, 20, 2); })],
      ['vo_drink', 'Last Drop', '🩸', 'Below half health your charged bolts heal you for 30% of the damage.', hit((f, e, o, c) => { if (H(o, c) && low(f, 0.5)) G.heal(f, f, c.dmg * 0.3); })],
      ['vo_share', 'Enough for Two', '🤲', 'Your hits heal the most hurt ally within 12 m for 8% of the damage.', hit((f, e, o, c) => { let b = null; for (const a of G.alliesOf(f, 12)) if (a !== f && a.alive && a.hp < a.maxHp && (!b || a.hp / a.maxHp < b.hp / b.maxHp)) b = a; if (b) G.heal(f, b, c.dmg * 0.08); })],
      ['vo_soon', 'Three Troubles', '🔻', 'Hitting an enemy with two or more debuffs takes 4% off your void cooldowns (once a second).', hit((f, e, o, c) => { if (c.debuffs >= 2 && every(f, 'vos', 1)) back(f, 0.04); })]
    ]]
  };
  for (const w in MORE) MORE[w].forEach((list, t) => list.forEach(([id, n, ic, d, x]) => TREES[w].nodes.push(Object.assign({ id, t, r: 2, c: 0, n, ic, d, wid: w }, x))));
  // where everything stands: skills in the first row, their upgrades under them, two passives beside each row, three in the fourth row, the capstone at the bottom
  for (const w in TREES) for (const t of [0, 1]) {
    const own2 = TREES[w].nodes.filter(n => n.t === t), sk = own2.filter(n => n.sk), pas = own2.filter(n => !n.sk && !n.of && !n.cap), old = pas.filter(n => !MORE[w][t].some(m => m[0] === n.id)), add = pas.filter(n => !old.includes(n));
    sk.forEach((n, i) => { n.y = 0; n.x = i; for (const u of own2.filter(x => x.of === n.id)) { u.x = i; u.y = 1 + (u.tier || 0); } });
    old.forEach((n, i) => { n.y = i; n.x = 3; }); add.forEach((n, i) => { n.y = i < 3 ? i : 3; n.x = i < 3 ? 4 : [0.5, 2, 3.5][i - 3]; });
    const cap = own2.find(n => n.cap); cap.y = 4; cap.x = 2;
  }
}
