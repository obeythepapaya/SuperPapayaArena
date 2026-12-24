'use strict';
// ================= the last made tones replaced (user: "some of the sounds still sound cheap") =================
// Made by SoundMaker/design_sounds4.py with the bigger sound model, which also made the main blows, swings, blocks and spells again (same names as before).
// Wind-ups are air, wood and leather: no growls. Loudest at the moment the made one was, so a skill is read as early as before.
Object.assign(Samples.sets, { w_great: 5, w_axe: 5, w_gaxe: 4, w_hammer: 5, w_spear: 5, w_sword: 5, w_ball: 4, w_stick: 4, w_crunch: 4, hit_flesh: 5, hit_armor: 4, w_block: 5, block_shield: 4, w_parry: 4, w_break: 3, swing_great: 5, swing_big: 4, swing_light: 5, a_axe: 4, a_hammer: 4, a_thrust: 5, throw_axe: 3, b_fall: 4, slam: 4, fire_cast: 4, fire_boom: 4, ice_spike: 4, ice_break: 4, i_crack: 4, void_orb: 3, void_boom: 3, musket: 4, musket_heavy: 4,
  n_tick: 2, n_round: 2, n_win: 1, n_lose: 1, n_lift: 3, n_leap: 3, n_pole: 3, n_ready: 3, n_scrape: 3, n_wheel: 3, n_spin: 3, n_pit: 2, n_suck: 3, n_fault: 3, n_lava: 2, n_ignite: 3, n_meteor: 2, n_gale: 3 });
{
  const put = (...a) => Samples.put(...a), LV = { // (measured against the made ones with dev/sfxlevel.js; the four of the match a little up: a drum needs more than a beep to be noticed)
    tick: 0.5, round: 0.9, win: 0.5, lose: 0.6, pick: 0.38, sk_roarUp: 0.22, sk_axUp: 0.22, sk_hmUp: 0.22, sk_leap: 0.2, sk_pounce: 0.22, sk_hmLeap: 0.2, sk_vault: 0.27, sk_draw: 0.065, sk_scrape: 0.2, sk_wheel: 0.125, cyclone: 1.4,
    sk_pit: 0.58, sk_suck: 0.11, sk_hmFault: 1.7, sk_bubble: 0.34, sk_cometUp: 0.33, sk_inhaleFire: 0.07, meteorCast: 0.29, sk_wind: 0.042 };
  const use = (n, set, keep, add) => Samples.use(n, set, keep, add, n, LV[n] || 1), one = (n, set, keep, o) => use(n, set, keep, (S, d, t) => put(S, d, t, set, o));
  // ---- the match: a wooden drum counts down, a gong and a drum open the fight
  SOUNDS.pick = Object.assign((S, d, t) => SOUNDS.tick(S, d, t), SOUNDS.tick); // (choosing a skill, a chat line: a soft knock on wood, the drum is for the countdown)
  one('pick', 'n_pole', 0, { rate: 1.25, vol: 0.5 }); one('tick', 'n_tick', 0); one('round', 'n_round', 0); one('win', 'n_win', 0); one('lose', 'n_lose', 0);
  // ---- something heavy goes up
  one('sk_roarUp', 'n_lift', 0, { rate: 0.95, peak: 0.25 }); one('sk_axUp', 'n_lift', 0, { rate: 1, peak: 0.25 }); one('sk_hmUp', 'n_lift', 0, { rate: 0.84, peak: 0.28 });
  // ---- off the ground
  one('sk_leap', 'n_leap', 0, { rate: 0.95, peak: 0.26 }); one('sk_pounce', 'n_leap', 0, { rate: 1.12, peak: 0.16 }); one('sk_hmLeap', 'n_leap', 0, { rate: 0.82, peak: 0.3 });
  use('sk_vault', 'n_pole', 0, (S, d, t) => { put(S, d, t, 'n_pole'); put(S, d, t + 0.06, 'n_leap', { peak: 0.2, vol: 0.8 }); });
  // ---- the spear
  one('sk_draw', 'n_ready', 0); one('sk_scrape', 'n_scrape', 0.15, { peak: 0.14 }); one('sk_wheel', 'n_wheel', 0.1); one('cyclone', 'n_spin', 0, { peak: 0.12 });
  // ---- the black hole of the great axe
  one('sk_pit', 'n_pit', 0.4); one('sk_suck', 'n_suck', 0.15, { peak: 0.2 });
  // ---- the ground tears open
  use('sk_hmFault', 'n_fault', 0.3, (S, d, t) => { put(S, d, t, 'slam', { rate: 0.95, vol: 0.7 }); put(S, d, t + 0.03, 'n_fault'); });
  // ---- fire and cold are gathered
  one('sk_bubble', 'n_lava', 0.2); one('sk_cometUp', 'n_ignite', 0.15, { rate: 0.85, peak: 0.32 }); one('sk_inhaleFire', 'n_ignite', 0, { rate: 1.12, peak: 0.2 }); one('meteorCast', 'n_meteor', 0.2); one('sk_wind', 'n_gale', 0, { peak: 0.22 });
}
