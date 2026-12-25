'use strict';
// ================= the melee weapons without a single made tone (user, 2026-12-24: "no more cheap ding bing sounds") =================
// Made by SoundMaker/design_sounds8.py from recorded takes: steel with its ring pressed down, and x_ sets for the skills that still had a clang, a gong or a singing note under them.
Object.assign(Samples.sets, { w_parry: 4, w_block: 5, block_shield: 4, x_bash: 4, x_guard: 3, x_edge: 4, x_run: 3, x_will: 3, x_clack: 5, x_dull: 3 });
{
  const put = (...a) => Samples.put(...a), LV = Samples.LV7 = {block: 2.483, guardBreak: 3.311, sk_gong: 5.433, sk_guard: 3.199, sk_bulwark: 1.884, sk_leapHit: 4.842, sk_will: 1.012, ironwill: 0.708, focus: 0.282, grit: 1.216, stun: 1.135, charge: 0.447, sk_rush: 1.862, sk_axRun: 2.113, sk_edge: 0.617, sk_whirl: 0.309, sk_cyclone: 0.569, sk_wheelHit: 0.313, sk_flurry: 0.299, sk_impale: 0.484, sk_reap: 3.467, sk_axe: 1.265, sk_axeFast: 0.458, sk_axeRot: 0.316, sk_hmGavel: 5.623, sk_hmBreak: 2.399, vanish: 0.257, shadow: 0.295, heal: 0.424}; // (as loud as before: measured with dev/newsnd.js)
  const use = Samples.use7 = {}, own = (n, set, add) => { use[n] = 1; Samples.use(n, set, 0, add, n, LV[n] || 1); }, one = (n, set, o) => own(n, set, (S, d, t) => put(S, d, t, set, o));
  // ---- shields and guards
  one('block', 'w_block'); own('guardBreak', 'w_break', (S, d, t) => { put(S, d, t, 'w_break'); put(S, d, t, 'w_block', { rate: 0.85, vol: 0.5 }); });
  own('sk_gong', 'x_bash', (S, d, t) => { put(S, d, t, 'x_bash'); put(S, d, t, 'slam', { rate: 1.15, vol: 0.3 }); });
  one('sk_guard', 'x_guard'); own('sk_bulwark', 'x_run', (S, d, t) => { put(S, d, t, 'x_run', { rate: 0.92 }); put(S, d, t, 'x_guard', { rate: 1.1, vol: 0.45 }); });
  own('sk_leapHit', 'x_bash', (S, d, t) => { put(S, d, t, 'slam', { rate: 1.1 }); put(S, d, t, 'x_bash', { vol: 0.7 }); });
  // ---- getting angry, standing firm: a fist on the breastplate, twice
  one('sk_will', 'x_will'); one('ironwill', 'x_will', { rate: 1.06 }); one('focus', 'x_will', { rate: 1.16 });
  one('grit', 'x_clack'); one('stun', 'x_dull'); if (!SOUNDS.kick) SOUNDS.kick = SOUNDS.block; one('kick', 'x_dull', { rate: 0.9 }); // (a boot in the ribs)
  if (!SOUNDS.shieldBang) SOUNDS.shieldBang = SOUNDS.block; own('shieldBang', 'x_bash', (S, d, t) => { put(S, d, t, 'x_clack', { rate: 0.9 }); put(S, d, t, 'x_bash', { rate: 1.12, vol: 0.6 }); }); // (sword on shield)
  // ---- charging: boots and armour, getting closer together
  one('charge', 'x_run'); one('sk_rush', 'x_run', { rate: 1.08 }); one('sk_axRun', 'x_run', { rate: 0.88 });
  // ---- edges through the air
  one('sk_edge', 'x_edge', { rate: 0.95, peak: 0.1 }); one('sk_whirl', 'x_edge', { rate: 1.18, peak: 0.06 }); one('sk_cyclone', 'x_edge', { rate: 0.98, peak: 0.08 });
  own('sk_wheelHit', 'x_edge', (S, d, t) => { put(S, d, t, 'swing_great', { rate: 1.15, peak: 0.07 }); put(S, d, t, 'x_edge', { rate: 0.85, peak: 0.07, vol: 0.5 }); });
  one('sk_flurry', 'a_thrust', { rate: 1.15, peak: 0.045 }); one('sk_impale', 'a_thrust', { rate: 0.95, peak: 0.06 });
  own('sk_reap', 'x_edge', (S, d, t) => { for (let i = 0; i < 4; i++) put(S, d, t + i * 0.1, 'x_edge', { rate: 0.8 + i * 0.07, peak: 0.09, vol: 0.55 + i * 0.12, len: 0.3 }); });
  one('sk_axe', 'throw_axe', { rate: 1.25 }); one('sk_axeFast', 'throw_axe', { rate: 1.5 }); own('sk_axeRot', 'throw_axe', (S, d, t) => { put(S, d, t, 'throw_axe', { rate: 1.1 }); put(S, d, t, 'v_drain', { rate: 1.25, vol: 0.25, len: 0.4 }); });
  // ---- the hammer
  own('sk_hmGavel', 'x_bash', (S, d, t) => { put(S, d, t, 'slam', { rate: 0.82 }); put(S, d, t, 'x_bash', { rate: 0.75, vol: 0.5 }); S.far_(d, 0.25); });
  own('sk_hmBreak', 'a_hammer', (S, d, t) => { put(S, d, t, 'a_hammer', { peak: 0.14, vol: 0.8 }); put(S, d, t + 0.16, 'slam', { rate: 1.1, vol: 0.6 }); put(S, d, t + 0.16, 'w_break', { vol: 0.35 }); });
  // ---- smoke and healing: only the recording
  one('vanish', 'smoke'); own('shadow', 'smoke', (S, d, t) => { put(S, d, t, 'smoke', { rate: 1.15 }); put(S, d, t, 'swing_light', { rate: 0.8, vol: 0.5 }); }); one('heal', 'h_warm');
  // (without their ring the blows were a little quieter: up again)
  for (const [n, k] of Object.entries({parry: 1.35, hitSword: 1.3, hitGreat: 1.3, hitAxe: 1.3, hitGaxe: 1.4, hitHammer: 1.4, hitSpear: 1.35, hitStick: 1.35, landed: 1.5, chargeReady: 1.15, parryReady: 1.4, swapSteel: 1.4, up_blade: 1.5, up_shield: 1.35})) if (SOUNDS[n]) SOUNDS[n].gain = (SOUNDS[n].gain || 1) * k;
}
