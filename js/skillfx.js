'use strict';
// What makes every skill recognizable, for the player who uses it and for everyone who sees or hears it coming.
// One entry per skill of the eight tree weapons (key = the ability's id):
//   col   its color (the glint on the weapon as it starts, the runes under a mage)
//   pose  its own body movement instead of the shared one (the poses themselves are in Fighter.animate)
//   flo   for skills that work at once: a short gesture you can keep running through [pose, seconds]
//   cue   a sound the moment it starts, before anything can hit
//   map   its own sounds in place of the shared ones, so they play exactly when the shared one would have
const SKILLFX = {
  gsword_2: { col: 0xffc26a, hit: true, map: { heavySwing: 'sk_cuts' } },
  gsword_6: { col: 0x9fe0ff, hit: true, map: { heavySwing: 'sk_rend' } },
  gsword_7: { col: 0xff9a50, map: { charge: 'sk_reap' } },
  gsword_1: { col: 0x5ab4ff, map: { ironwill: 'sk_guard', heavySwing: 'sk_counter' } },
  gsword_8: { col: 0xff6a5a, hit: true, map: { stab: 'sk_impale' } },
  gsword_9: { col: 0xffd36b, small: true, cue: 'sk_roarUp', map: { slam: 'sk_earth' } },
  hatchet_0: { col: 0xff4030, small: true, flo: ['rage', 1.15], map: { ironwill: 'sk_blood' } },
  hatchet_1: { col: 0xff8a4a, hit: true, cue: 'sk_pounce' },
  hatchet_3: { col: 0xffb070, hit: true, map: { dagger: 'sk_whirl' } },
  hatchet_2: { col: 0xffc048, small: true, pose: 'thHurl', map: { javelin: 'sk_axe' } },
  hatchet_5: { col: 0xff3a34, small: true, pose: 'thUnder' },
  hatchet_7: { col: 0x5ab8ff, small: true, pose: 'thAxe', map: { javelin: 'sk_axeFast' } },
  hatchet_8: { col: 0x8aff5a, small: true, pose: 'thSpin', map: { javelin: 'sk_axeRot' } },
  spear_0: { col: 0xffe9b0, small: true, cue: 'sk_draw', map: { javelin: 'sk_spearThrow' } },
  spear_3: { col: 0xd8b070, hit: true, pose: 'lowspin', cue: 'sk_scrape' },
  spear_6: { col: 0xa0e8ff, hit: true, pose: 'wheel', cue: 'sk_wheel', map: { heavySwing: 'sk_wheelHit' } },
  spear_5: { col: 0xffd76a, hit: true, map: { charge: 'sk_rush' } },
  spear_2: { col: 0xff7060, hit: true, map: { stab: 'sk_flurry' } },
  spear_1: { col: 0xbfffb0, hit: true, cue: 'sk_vault' },
  sns_1: { col: 0xcfe4ff, hit: true, map: { cyclone: 'sk_cyclone' } },
  sns_6: { col: 0xffffff, hit: true, map: { heavySwing: 'sk_edge' } },
  sns_7: { col: 0xffb050, hit: true, cue: 'sk_leap', map: { slam: 'sk_leapHit' } },
  sns_3: { col: 0xffd36b, hit: true, map: { block: 'sk_gong' } },
  sns_0: { col: 0x7fb4ff, hit: true, map: { charge: 'sk_bulwark' } },
  sns_2: { col: 0xffe07a, small: true, flo: ['will', 0.55], map: { ironwill: 'sk_will' } },
  musket_6: { col: 0xff0a1e, flo: ['ram', 0.6], map: { reload: 'sk_powder' } },
  musket_7: { col: 0x2cff4a, flo: ['flint', 0.5], map: { reload: 'sk_flint' } },
  musket_2: { col: 0x9fffe0, flo: ['brace', 0.35], map: { focus: 'sk_deadeye' } },
  musket_1: { col: 0xc0c8d0, map: { trapSet: 'sk_trap' } },
  musket_8: { col: 0xffe04a, map: { swing: 'sk_fuse', trapSet: 'sk_ticking' } },
  musket_9: { col: 0xffffff, map: { gunshot: 'sk_repel' } },
  void_0: { col: 0xc060ff, flo: ['unsheathe', 0.5], map: { voidcast: 'sk_riftBlade' } },
  void_6: { col: 0x7030d0, pose: 'vOpen', map: { voidcast: 'sk_riftGround' } },
  void_7: { col: 0xb080ff, pose: 'vScream', map: { voidcast: 'sk_scream' } },
  void_1: { col: 0x8a50ff, pose: 'vOrb', map: { voidcast: 'sk_orb', meteor: 'sk_voidBoom', boom: 'sk_voidBoom' } },
  void_2: { col: 0xff60d0, pose: 'vTether', map: { voidcast: 'sk_tether' } },
  void_8: { col: 0xe060c0, pose: 'vClaw', map: { voidcast: 'sk_rip' } },
  fire_0: { small: true, col: 0xff5a10, pose: 'fUplift', cue: 'sk_bubble' },
  fire_6: { small: true, col: 0xffb040, pose: 'fSky', map: { meteorCast: 'sk_embers' } },
  fire_2: { small: true, col: 0xff3a10, pose: 'fHurl', cue: 'sk_cometUp', map: { meteorCast: 'sk_comet' } },
  fire_4: { small: true, col: 0xff8a2a, pose: 'fSlam', cue: 'sk_inhaleFire', map: { boom: 'sk_combust' } },
  fire_1: { col: 0xffd060, cue: 'sk_inhaleFire', map: { fireDash: 'sk_emberDash' } },
  fire_5: { small: true, col: 0xff8a2a, cue: 'sk_inhaleFire' },
  life_0: { small: true, col: 0x46e0a8, pose: 'lCall' }, life_1: { small: true, col: 0x46e0a8, pose: 'lSet' }, life_2: { small: true, col: 0xffe3a0, pose: 'lHurl' }, life_3: { small: true, col: 0xffd98a }, life_4: { small: true, col: 0xffe3a0, pose: 'lSlam' }, life_5: { small: true, col: 0x46e0a8 },
  ice_0: { col: 0x8fd8ff, map: { ice: 'sk_rime' } },
  ice_1: { col: 0xd0ecff, pose: 'iSky', cue: 'sk_wind', map: { ice: 'sk_blizzard' } },
  ice_3: { col: 0xa8f0ff, pose: 'iFan', map: { ice: 'sk_shards' } },
  ice_6: { col: 0x60a8ff, pose: 'iTotem', map: { ice: 'sk_totem' } },
  ice_2: { col: 0xbfe8ff, pose: 'iShell', map: { ice: 'sk_shell' } },
  ice_4: { col: 0xbfe6ff, pose: 'iWind' },
  gaxe_0: { col: 0xff9a50, hit: true, map: { charge: 'sk_axRun', heavySwing: 'sk_axCleave' } },
  gaxe_3: { col: 0xff7a50, hit: true, map: { heavySwing: 'sk_axTurn' } },
  gaxe_5: { col: 0xff3a30, hit: true, cue: 'sk_axUp', map: { heavySwing: 'sk_axFall' } },
  gaxe_2: { col: 0xffa060, hit: true, map: { heavySwing: 'sk_axCleave' } },
  gaxe_1: { col: 0x9a6aff, small: true, map: { voidcast: 'sk_pit' } },
  gaxe_6: { col: 0xd8181c, hit: true, cue: 'sk_suck', map: { heavySwing: 'sk_axCleave' } },
  hammer_1: { col: 0xc8d4e6, hit: true, map: { heavySwing: 'sk_hmBreak' } },
  hammer_6: { col: 0xffd36b, hit: true, cue: 'sk_hmUp', map: { slam: 'sk_hmGavel' } },
  hammer_2: { col: 0xffa040, hit: true, cue: 'sk_hmLeap', map: { slam: 'sk_hmLand' } },
  hammer_0: { col: 0xe0a060, hit: true, cue: 'sk_hmUp', map: { slam: 'sk_hmQuake' } },
  hammer_4: { col: 0xffd8a0, hit: true, map: { heavySwing: 'sk_hmTurn' } },
  hammer_7: { col: 0xc08a50, hit: true, cue: 'sk_hmUp', map: { slam: 'sk_hmFault' } }
};
const POSE_COL = {}; for (const k in SKILLFX) if (SKILLFX[k].pose) POSE_COL[SKILLFX[k].pose] = SKILLFX[k].col; // (friends' screens only know the pose)
// Called right after a skill has started
function skillTell(f, ab, second) {
  const s = SKILLFX[ab.id]; if (!s || f.has('vanish')) return;
  // hit: the light belongs to the blow, not to the start of the move (user, 2026-12-27: a big star at the start hid the fighter). At the start only a small glint, so the other one can still read what is coming; where the blade lands: hitStar (swing.js)
  const k = s.hit || s.small ? 0.42 : 1; if (s.hit && f.act) f.act.glow = s.col;
  if (second) { G.fx.tell(f, '', 0.25, s.col, k); return; } // (the second press has its own swing and sound; the color says which skill it belongs to)
  if (typeof PowerSnd !== 'undefined') PowerSnd.start(f);
  if (s.pose && f.act) f.act.anim = s.pose;
  if (s.cue) Sfx3(f, s.cue); if (ab.key === 'Lunging Cleave') { Sfx3(f, 'sk_scrape', 0.9); G.later(0.22, () => { if (f.act && f.act.anim === 'axdrag') Sfx3(f, 'sk_scrape', 0.8); }); } // (the axe over the stone)
  if (f.act && TOSS[f.act.anim]) return; // (you see the thing in the hand: no flash on the gun)
  G.fx.tell(f, s.flo ? s.flo[0] : '', s.flo ? s.flo[1] * 1.25 : 0.35, s.col, k);
}
// A buff shows an emblem under whoever gets it, on every screen by itself (they all know who has what): shield = protected, arrows up = stronger or faster
const BUFF_MARK = { brace: ['shield', 0x6aa8ff], defiant: ['shield', 0xffd36b], fortify: ['shield', 0x6aa8ff], guard: ['shield', 0x6aa8ff], riposte: ['shield', 0xf2f6ff], berserk: ['power', 0xff4a30], fury: ['power', 0xff6a2a], overload: ['power', 0xffb03a], emberload: ['power', 0xff6a2a], focusbuff: ['power', 0xa8f08a], venomblade: ['power', 0x7dff5a], voidblade: ['eye', 0xc090ff] };
function buffMark(f) {
  const had = f._bm || (f._bm = {}); let show = null; for (const k in BUFF_MARK) { const on = f.has(k); if (on && had[k] === false) show = k; had[k] = on; }
  if (show && G.time - (f._bmAt ?? -9) > 1.2 && !f.has('vanish') && G.state === 'fight') { f._bmAt = G.time; G.fx.sigil(f, BUFF_MARK[show][1], 1.3, BUFF_MARK[show][0]); }
}
const skillSound = (name) => { const s = G.curSkill && SKILLFX[G.curSkill.id]; return (s && s.map && s.map[name]) || name; };

// ================= the sounds =================
{
  const rr = (a, b) => a + Math.random() * (b - a);
  const N = (S, d, t, dur, f0, f1, vol, attack, q, type) => S.nz(d, t, dur, { f0, f1, vol, attack: attack ?? 0.004, q: q ?? 1, type: type || 'bandpass' });
  const O = (S, d, t, dur, f0, f1, vol, type, attack, lp) => S.osc(d, t, dur, { f0, f1, vol, type: type || 'sine', attack: attack ?? 0.004, lp });
  // heavy steel: low partials that beat against each other and a scrape of noise (it rings like a big blade, not like a bell)
  const steel = (S, d, t, f, dur, vol) => { f *= 0.62; [[1, 1], [1.012, 0.8], [2.41, 0.5], [3.9, 0.22]].forEach(([m, v]) => O(S, d, t, dur * 0.8 / Math.sqrt(m), f * m, f * m * 0.985, vol * v, 'sine', 0.002)); N(S, d, t, Math.min(0.16, dur * 0.4), f * 7, f * 4, vol * 1.6, 0.002, 2.2); };
  // a hit with weight: a knock you hear, a punch you feel, and bass under it
  const thud = (S, d, t, f, vol) => { const h = S.hot(d, 1.5, 0.95); O(S, h, t, 0.17, f * 1.9, f * 0.55, vol * 0.9, 'sine', 0.0015); N(S, h, t, 0.1, f * 9, f * 2, vol * 0.8, 0.0015, 0.9, 'lowpass'); if (vol > 0.4) { S.sub(d, t, 0.2 + vol * 0.2, f * 0.95, Math.max(27, f * 0.42), vol * 0.8); if (vol > 0.8) S.far_(d, vol * 0.4); } };
  // ice breaking: cracks and splinters of noise with only a little ring in them
  const glass = (S, d, t, n, gap, lo, hi, vol) => { for (let i = 0; i < n; i++) { const f = rr(lo, hi) * 0.62, q = t + i * gap * rr(0.6, 1.4); N(S, d, q, rr(0.02, 0.07), f * 1.5, f * 0.7, vol * rr(2.2, 4.2), 0.0008, 2.2); if (i % 3 === 0) O(S, d, q, rr(0.05, 0.12), f, f * 0.98, vol * 0.45, 'triangle', 0.001); } };
  const crackle = (S, d, t, n, span, lo, hi, vol) => { for (let i = 0; i < n; i++) N(S, d, t + Math.random() * span, rr(0.012, 0.035), rr(lo, hi), undefined, vol * rr(0.4, 1), 0.001, 2.5); };
  const growl = (S, d, t, dur, f0, f1, vol, attack) => { for (const k of [1, 1.013, 1.5]) O(S, d, t, dur, f0 * k, f1 * k, vol * (k > 1.2 ? 0.5 : 1), 'sawtooth', attack ?? 0.05, 700); N(S, d, t, dur, f0 * 6, f1 * 6, vol * 0.8, attack ?? 0.05, 2); };
  const whup = (S, d, t, n, gap, f, vol) => { for (let i = 0; i < n; i++) N(S, d, t + i * gap, gap * 1.5, f * 0.7, f * 1.5, vol * (1 - i / n * 0.6), gap * 0.5, 1.6); }; // something turning in the air
  // 1st, 2nd, 3rd... time a sound comes within `win` seconds
  const nth = {}; const count = (k, t, win) => { const o = nth[k] || (nth[k] = { t: -99, n: 0 }); o.n = t >= o.t && t - o.t < win ? o.n + 1 : 0; o.t = t; return o.n; };
  const boomAt = (S, d, t, i) => { thud(S, d, t, 96 - i * 12, 1.1 + i * 0.12); N(S, d, t, 0.6 + i * 0.12, 700 - i * 120, 60, 0.8, 0.003, 1, 'lowpass'); crackle(S, d, t + 0.04, 12, 0.5, 600, 2200, 0.2); };
  Object.assign(SOUNDS, {
    // ---- greatsword: big air and brass ----
    sk_cuts: (S, d, t) => { const n = Math.min(2, count('cuts', t, 0.7)), k = [1, 1.18, 0.72][n]; N(S, d, t, 0.32, 260 * k, 1900 * k, 0.85, 0.1, 1); O(S, d, t + 0.06, 0.22, 120 * k, 62 * k, 0.28); steel(S, d, t + 0.1, 520 * k, n === 2 ? 0.7 : 0.25, n === 2 ? 0.1 : 0.05); },
    sk_rend: (S, d, t) => { N(S, d, t, 0.36, 220, 3400, 0.9, 0.12, 1.3); O(S, d, t + 0.02, 0.36, 180, 720, 0.16, 'triangle', 0.1); steel(S, d, t + 0.12, 940, 0.5, 0.09); },
    sk_reap: (S, d, t) => { whup(S, d, t, 5, 0.085, 900, 0.75); O(S, d, t, 0.45, 95, 190, 0.22, 'sawtooth', 0.1, 600); },
    sk_guard: (S, d, t) => { steel(S, d, t, 330, 0.8, 0.16); O(S, d, t + 0.04, 0.9, 147, 147, 0.2, 'sawtooth', 0.08, 700); O(S, d, t + 0.04, 0.9, 220, 220, 0.13, 'sawtooth', 0.08, 800); },
    sk_counter: (S, d, t) => { N(S, d, t, 0.4, 180, 1500, 1.1, 0.06, 0.8); thud(S, d, t + 0.05, 110, 0.6); steel(S, d, t + 0.04, 440, 0.9, 0.14); },
    sk_impale: (S, d, t) => { const out = count('impale', t, 0.6); N(S, d, t, 0.2, out ? 4200 : 1400, out ? 1300 : 4600, 0.6, 0.05, 5); if (out) { N(S, d, t + 0.03, 0.16, 900, 300, 0.6, 0.01, 1); steel(S, d, t + 0.06, 1180, 0.45, 0.07); } else thud(S, d, t + 0.06, 150, 0.4); },
    sk_roarUp: (S, d, t) => { growl(S, d, t, 0.45, 70, 150, 0.2, 0.25); },
    sk_earth: (S, d, t) => { thud(S, d, t, 95, 1.1); growl(S, d, t, 0.8, 120, 48, 0.24, 0.02); N(S, d, t + 0.03, 0.9, 420, 60, 0.7, 0.02, 1, 'lowpass'); crackle(S, d, t + 0.05, 9, 0.4, 700, 2400, 0.16); },
    // ---- hatchets: wood, breath and turning axes ----
    // a beast let loose: a breath in, then a rough roar that opens up and sinks away (two voices close together make it rattle), and its breath after it
    sk_blood: (S, d, t) => {
      N(S, d, t, 0.2, 500, 1500, 0.4, 0.14, 1.2); O(S, d, t + 0.14, 0.2, 88, 46, 0.4);
      const h = S.hot(d, 2.2, 0.8), r = t + 0.16; for (const [m, v] of [[1, 1], [1.23, 0.9], [1.52, 0.6], [2.04, 0.4]]) { O(S, h, r, 0.32, 105 * m, 215 * m, 0.17 * v, 'sawtooth', 0.05, 1300); O(S, h, r + 0.24, 0.95, 215 * m, 82 * m, 0.17 * v, 'sawtooth', 0.06, 1000); }
      N(S, d, r, 1.1, 900, 420, 0.8, 0.12, 1.1); N(S, d, r + 0.05, 0.8, 2300, 1100, 0.3, 0.1, 1.4); for (let i = 0; i < 9; i++) N(S, d, r + 0.55 + i * 0.055, 0.05, 520 - i * 25, 300, 0.45 * (1 - i / 11), 0.004, 1.5);
    },
    sk_pounce: (S, d, t) => { growl(S, d, t, 0.2, 170, 240, 0.14, 0.03); N(S, d, t + 0.05, 0.36, 500, 1500, 0.35, 0.15, 0.9); },
    sk_whirl: (S, d, t) => { const n = Math.min(4, count('whirl', t, 0.4)), k = 1 + n * 0.16; N(S, d, t, 0.13, 700 * k, 2600 * k, 0.75, 0.05, 1.8); },
    sk_axe: (S, d, t) => { whup(S, d, t, 6, 0.075, 820, 0.7); thud(S, d, t, 150, 0.2); },
    sk_axeFast: (S, d, t) => { whup(S, d, t, 7, 0.05, 1300, 0.6); N(S, d, t, 0.18, 1500, 500, 0.25, 0.02, 1); },
    sk_axeRot: (S, d, t) => { whup(S, d, t, 5, 0.09, 560, 0.7); for (let i = 0; i < 7; i++) { const f = rr(180, 420); O(S, d, t + i * 0.055, 0.07, f, f * 1.9, 0.16, 'sine', 0.01); } },
    // ---- spear: a long shaft and a whistle ----
    sk_draw: (S, d, t) => { for (let i = 0; i < 5; i++) O(S, d, t + i * 0.035, 0.03, 190 + i * 24, 170 + i * 24, 0.13, 'sawtooth', 0.004, 1200); },
    sk_spearThrow: (S, d, t) => { N(S, d, t, 0.14, 500, 1800, 0.7, 0.02, 1); O(S, d, t + 0.02, 0.55, 1750, 950, 0.09, 'triangle', 0.05); N(S, d, t + 0.02, 0.5, 2600, 1300, 0.35, 0.06, 7); },
    sk_scrape: (S, d, t) => { N(S, d, t, 0.42, 1500, 3000, 0.3, 0.12, 0.8); crackle(S, d, t + 0.04, 12, 0.34, 900, 3200, 0.22); O(S, d, t + 0.1, 0.25, 90, 60, 0.25, 'sine', 0.08); },
    sk_wheel: (S, d, t) => { whup(S, d, t, 9, 0.052, 1050, 0.5); O(S, d, t, 0.5, 210, 330, 0.09, 'triangle', 0.1); },
    sk_wheelHit: (S, d, t) => { N(S, d, t, 0.26, 800, 3200, 0.7, 0.03, 1.4); steel(S, d, t, 780, 0.35, 0.07); },
    sk_rush: (S, d, t) => { for (let i = 0; i < 4; i++) thud(S, d, t + i * 0.085, 120 + i * 14, 0.34); N(S, d, t, 0.48, 700, 4200, 0.45, 0.3, 4); },
    sk_flurry: (S, d, t) => { const n = Math.min(3, count('flurry', t, 0.4)), k = 1 + n * 0.14; N(S, d, t, 0.13, 1300 * k, 4300 * k, 0.95, 0.045, 2.2); O(S, d, t + 0.03, 0.07, 620 * k, 480 * k, 0.09, 'triangle'); },
    sk_vault: (S, d, t) => { O(S, d, t, 0.16, 150, 90, 0.4, 'triangle'); O(S, d, t + 0.06, 0.32, 190, 520, 0.14, 'triangle', 0.05); N(S, d, t + 0.1, 0.4, 500, 1700, 0.35, 0.2, 1); },
    // ---- sword and shield: bells and plates ----
    sk_cyclone: (S, d, t) => { const n = Math.min(1, count('cyc', t, 0.6)); N(S, d, t, 0.26, 600 + n * 300, 3400 + n * 900, 0.75, 0.06, 1.5); steel(S, d, t + 0.04, n ? 1240 : 930, 0.4, 0.07); },
    sk_edge: (S, d, t) => { N(S, d, t, 0.24, 900, 5200, 0.8, 0.09, 1.8); O(S, d, t + 0.05, 0.45, 1100, 2200, 0.08, 'triangle', 0.05); steel(S, d, t + 0.1, 1480, 0.6, 0.06); },
    sk_leap: (S, d, t) => { N(S, d, t, 0.5, 350, 1400, 0.4, 0.3, 0.9); O(S, d, t, 0.12, 110, 70, 0.3); steel(S, d, t + 0.08, 1100, 0.3, 0.04); },
    sk_leapHit: (S, d, t) => { thud(S, d, t, 105, 0.9); steel(S, d, t, 610, 0.7, 0.14); N(S, d, t, 0.35, 900, 120, 0.7, 0.003, 1, 'lowpass'); },
    sk_gong: (S, d, t) => { [[196, 1], [277, 0.7], [415, 0.6], [622, 0.4], [933, 0.25]].forEach(([f, v]) => O(S, d, t, 1.1, f, f * 0.985, 0.17 * v, 'sine', 0.002)); thud(S, d, t, 160, 0.7); N(S, d, t, 0.05, 2600, undefined, 0.5, 0.001, 1); },
    sk_bulwark: (S, d, t) => { for (let i = 0; i < 4; i++) { thud(S, d, t + i * 0.1, 88, 0.5); steel(S, d, t + i * 0.1 + 0.03, 420 + i * 30, 0.1, 0.05); } O(S, d, t, 0.45, 82, 123, 0.2, 'sawtooth', 0.2, 500); },
    sk_will: (S, d, t) => { steel(S, d, t, 700, 0.5, 0.13); steel(S, d, t + 0.17, 700, 0.9, 0.17); [131, 196, 262].forEach((f, i) => O(S, d, t + 0.17, 0.95, f, f, 0.13 - i * 0.02, 'triangle', 0.05)); },
    // ---- musket ----
    sk_powder: (S, d, t) => { N(S, d, t, 0.24, 5200, 3600, 0.25, 0.05, 0.8); for (const k of [0.24, 0.4]) thud(S, d, t + k, 190, 0.45); O(S, d, t + 0.4, 0.4, 80, 240, 0.2, 'sawtooth', 0.25, 600); O(S, d, t + 0.72, 0.1, 480, 480, 0.12, 'square', 0.002, 2500); },
    sk_flint: (S, d, t) => { for (const k of [0, 0.13]) { N(S, d, t + k, 0.05, 5200, 7500, 0.6, 0.002, 2); O(S, d, t + k, 0.03, 2400, 1700, 0.12, 'square', 0.001, 5000); } N(S, d, t + 0.17, 0.6, 2400, 900, 0.32, 0.04, 0.6); crackle(S, d, t + 0.2, 10, 0.45, 1800, 5200, 0.2); },
    sk_deadeye: (S, d, t) => { O(S, d, t, 0.04, 1500, 900, 0.2, 'square', 0.001, 4000); O(S, d, t + 0.05, 0.9, 1318, 1318, 0.07, 'sine', 0.2); O(S, d, t + 0.05, 0.9, 1976, 1976, 0.04, 'sine', 0.3); for (const k of [0.1, 0.24, 0.62, 0.76]) O(S, d, t + k, 0.12, 62, 42, 0.45); },
    sk_trap: (S, d, t) => { for (let i = 0; i < 5; i++) O(S, d, t + i * 0.04, 0.025, 1300 + i * 130, 1000, 0.16, 'square', 0.001, 3500); steel(S, d, t + 0.22, 560, 0.35, 0.16); thud(S, d, t + 0.22, 170, 0.35); },
    sk_fuse: (S, d, t) => { N(S, d, t, 0.2, 500, 1700, 0.45, 0.06, 1.2); N(S, d, t, 0.7, 6200, 4800, 0.2, 0.02, 1); },
    sk_ticking: (S, d, t) => { thud(S, d, t, 210, 0.3); let k = 0.12, g = 0.24; while (k < 1.36) { O(S, d, t + k, 0.035, 2100, 2000, 0.17, 'square', 0.001, 5000); k += g; g = Math.max(0.05, g * 0.84); } N(S, d, t, 1.35, 5600, 7000, 0.12, 0.05, 1); },
    sk_repel: (S, d, t) => { SOUNDS.shotgun(S, d, t); O(S, d, t, 0.3, 95, 36, 0.8, 'sine', 0.002); N(S, d, t + 0.03, 0.3, 500, 2200, 0.4, 0.1, 0.8); },
    gunAimed: (S, d, t) => { SOUNDS.gunshot(S, d, t); N(S, d, t, 0.045, 3800, 2400, 1.5, 0.0008, 1); N(S, d, t + 0.05, 0.75, 1900, 320, 0.26, 0.02, 0.6); },
    gunHeavy: (S, d, t) => { SOUNDS.gunshot(S, d, t); O(S, d, t, 0.42, 110, 30, 1.0, 'sine', 0.002); N(S, d, t + 0.01, 0.7, 900, 80, 0.7, 0.004, 1, 'lowpass'); },
    gunEmber: (S, d, t) => { SOUNDS.gunshot(S, d, t); N(S, d, t + 0.02, 0.55, 3000, 900, 0.5, 0.02, 0.7); crackle(S, d, t + 0.05, 10, 0.4, 1800, 5600, 0.22); },
    gunRapid: (S, d, t) => { N(S, d, t, 0.018, 3000, undefined, 1.9, 0.0006, 1, 'highpass'); N(S, d, t, 0.055, 2500, 900, 2.1, 0.001, 0.5); O(S, d, t, 0.09, 380, 80, 1.1, 'triangle', 0.001); O(S, d, t + 0.13, 0.03, 1700, 1200, 0.12, 'square', 0.001, 4500); N(S, d, t + 0.02, 0.25, 1100, 200, 0.3, 0.004, 1, 'lowpass'); },
    // ---- great axe: a long blade, breath and chain ----
    sk_axRun: (S, d, t) => { for (let i = 0; i < 4; i++) thud(S, d, t + i * 0.11, 100 + i * 8, 0.42); growl(S, d, t, 0.42, 90, 170, 0.18, 0.2); N(S, d, t, 0.45, 2600, 3800, 0.16, 0.2, 5); },
    sk_axCleave: (S, d, t) => { N(S, d, t, 0.38, 190, 1500, 1.0, 0.13, 0.9); O(S, d, t + 0.06, 0.26, 105, 52, 0.34); steel(S, d, t + 0.13, 610, 0.5, 0.08); },
    sk_axTurn: (S, d, t) => { const n = Math.min(3, count('axt', t, 0.5)), q = 1 + n * 0.14; N(S, d, t, 0.26, 260 * q, 1500 * q, 0.9, 0.11, 1.2); O(S, d, t + 0.05, 0.15, 110 * q, 70 * q, 0.25); },
    sk_axUp: (S, d, t) => { growl(S, d, t, 0.42, 62, 118, 0.2, 0.25); steel(S, d, t + 0.05, 820, 0.4, 0.05); },
    sk_axFall: (S, d, t) => { N(S, d, t, 0.3, 2800, 240, 0.9, 0.12, 1.1); thud(S, d, t + 0.14, 100, 0.9); steel(S, d, t + 0.14, 390, 0.7, 0.12); },
    sk_chain: (S, d, t) => { N(S, d, t, 0.18, 700, 2400, 0.55, 0.03, 1.2); for (let i = 0; i < 12; i++) O(S, d, t + 0.02 + i * 0.028, 0.03, rr(1700, 3400), undefined, 0.12, 'square', 0.001, 5200); steel(S, d, t + 0.3, 720, 0.25, 0.1); },
    sk_pit: (S, d, t) => { O(S, d, t, 2.4, 44, 96, 0.5, 'sine', 0.3); O(S, d, t, 2.4, 66, 150, 0.16, 'sawtooth', 0.4, 420); N(S, d, t, 2.5, 220, 1500, 0.45, 1.6, 2.5); },
    sk_suck: (S, d, t) => { N(S, d, t, 0.34, 2600, 420, 0.45, 0.2, 1.6); },
    // ---- war hammer: weight, stone and an anvil ----
    sk_hmUp: (S, d, t) => { growl(S, d, t, 0.45, 55, 95, 0.2, 0.28); N(S, d, t, 0.42, 160, 420, 0.4, 0.3, 1); },
    sk_hmBreak: (S, d, t) => { N(S, d, t, 0.34, 170, 1000, 0.95, 0.14, 0.9); steel(S, d, t + 0.15, 300, 0.7, 0.2); crackle(S, d, t + 0.16, 8, 0.22, 2200, 5200, 0.22); },
    sk_hmGavel: (S, d, t) => { thud(S, d, t, 78, 1.5); steel(S, d, t, 210, 1.1, 0.22); N(S, d, t + 0.01, 0.6, 700, 70, 0.9, 0.003, 1, 'lowpass'); crackle(S, d, t + 0.04, 12, 0.4, 600, 2200, 0.2); },
    sk_hmLeap: (S, d, t) => { growl(S, d, t, 0.25, 110, 170, 0.18, 0.04); N(S, d, t + 0.05, 0.5, 260, 900, 0.45, 0.35, 0.9); },
    sk_hmLand: (S, d, t) => { thud(S, d, t, 88, 1.3); thud(S, d, t + 0.09, 66, 0.6); N(S, d, t, 0.5, 900, 90, 0.8, 0.003, 1, 'lowpass'); steel(S, d, t, 270, 0.6, 0.1); },
    sk_hmQuake: (S, d, t) => { for (let i = 0; i < 3; i++) thud(S, d, t + i * 0.14, 86 - i * 12, 1.2 - i * 0.3); N(S, d, t, 1.1, 380, 50, 0.9, 0.01, 1, 'lowpass'); crackle(S, d, t + 0.05, 16, 0.7, 500, 1900, 0.2); },
    sk_hmTurn: (S, d, t) => { N(S, d, t, 0.5, 130, 900, 1.1, 0.2, 0.8); O(S, d, t + 0.1, 0.35, 84, 46, 0.45, 'sine', 0.05); },
    sk_hmBoom0: (S, d, t) => boomAt(S, d, t, 0), sk_hmBoom1: (S, d, t) => boomAt(S, d, t, 1), sk_hmBoom2: (S, d, t) => boomAt(S, d, t, 2), // (each one deeper)
    sk_hmFault: (S, d, t) => { thud(S, d, t, 92, 1.0); for (let i = 0; i < 9; i++) { thud(S, d, t + i * 0.05, 130 - i * 6, 0.34); N(S, d, t + i * 0.05, 0.12, 900, 300, 0.4, 0.003, 1.2); } crackle(S, d, t + 0.05, 22, 0.8, 500, 2400, 0.22); },
    // ---- void: detuned, sucking inward ----
    sk_riftBlade: (S, d, t) => { N(S, d, t, 0.4, 900, 6500, 0.45, 0.3, 3); for (const f of [110, 111.5, 165]) O(S, d, t + 0.3, 0.8, f, f, 0.16, 'sawtooth', 0.03, 900); steel(S, d, t + 0.32, 870, 0.7, 0.09); },
    sk_riftGround: (S, d, t) => { O(S, d, t, 1.1, 150, 32, 0.7, 'sine', 0.02); O(S, d, t, 1.0, 98, 49, 0.25, 'sawtooth', 0.05, 380); N(S, d, t + 0.05, 1.0, 200, 520, 0.5, 0.35, 3); },
    sk_inhale: (S, d, t) => { growl(S, d, t, 0.3, 70, 190, 0.2, 0.2); N(S, d, t, 0.22, 500, 3000, 0.35, 0.19, 2); },
    // "WAAAH": a closed, dark start that opens at once into a wide, hoarse cry and sinks away
    sk_scream: (S, d, t) => {
      for (const k of [1, 1.018, 1.5]) { const v = k > 1.2 ? 0.07 : 0.14; O(S, d, t, 0.13, 210 * k, 470 * k, v, 'sawtooth', 0.02, 900); O(S, d, t + 0.05, 0.75, 500 * k, 235 * k, v, 'sawtooth', 0.04, 2600); }
      N(S, d, t, 0.14, 380, 1150, 0.7, 0.03, 4); N(S, d, t + 0.06, 0.7, 1200, 760, 0.8, 0.03, 3.5); N(S, d, t + 0.06, 0.6, 2700, 1900, 0.32, 0.03, 3); O(S, d, t, 0.5, 125, 42, 0.5);
      for (let i = 0; i < 6; i++) O(S, d, t + 0.07 + i * 0.065, 0.09, 150 - i * 9, 80, 0.26 - i * 0.03, 'triangle', 0.008); // one beat for each pulse you see
    },
    sk_orb: (S, d, t) => { for (let i = 0; i < 6; i++) O(S, d, t + i * 0.13, 0.13, 92, 78, 0.42 * (1 - i * 0.12), 'sawtooth', 0.05, 520); O(S, d, t, 0.8, 330, 220, 0.09, 'sine', 0.1); },
    sk_tether: (S, d, t) => { N(S, d, t, 0.16, 900, 5000, 0.5, 0.02, 3); for (let i = 0; i < 8; i++) O(S, d, t + 0.05 + i * 0.045, 0.05, 420 + i * 70, 400 + i * 70, 0.12, 'square', 0.003, 1800); O(S, d, t + 0.1, 0.8, 146, 146, 0.18, 'triangle', 0.1); },
    sk_rip: (S, d, t) => { for (let i = 0; i < 12; i++) N(S, d, t + i * 0.014, 0.018, 1600 + i * 210, undefined, 0.75, 0.001, 1.5); O(S, d, t, 0.35, 880, 180, 0.14, 'sawtooth', 0.01, 2400); N(S, d, t + 0.15, 0.3, 700, 260, 0.4, 0.02, 1); },
    // ---- fire: breath, rumble, crackle ----
    sk_bubble: (S, d, t) => { for (let i = 0; i < 11; i++) { const f = rr(70, 130) + i * 9; O(S, d, t + i * 0.065, 0.07, f, f * 1.8, 0.3, 'sine', 0.012); } N(S, d, t, 0.75, 130, 700, 0.5, 0.6, 2, 'lowpass'); },
    sk_embers: (S, d, t) => { [0, 0.16, 0.34].forEach((k, i) => O(S, d, t + k, 0.5, 1900 - i * 260, 520 - i * 60, 0.075, 'sine', 0.05)); N(S, d, t, 0.9, 700, 2000, 0.3, 0.3, 1); crackle(S, d, t, 12, 0.8, 1500, 4500, 0.2); },
    sk_cometUp: (S, d, t) => { N(S, d, t, 0.36, 120, 1500, 0.8, 0.32, 3, 'lowpass'); O(S, d, t, 0.36, 60, 130, 0.35, 'sawtooth', 0.3, 400); },
    sk_comet: (S, d, t) => { N(S, d, t, 0.8, 1700, 260, 0.9, 0.02, 0.7); thud(S, d, t, 120, 0.7); O(S, d, t, 0.8, 150, 60, 0.3, 'sawtooth', 0.02, 500); crackle(S, d, t + 0.05, 8, 0.6, 1200, 3600, 0.2); },
    sk_inhaleFire: (S, d, t) => { N(S, d, t, 0.25, 2600, 500, 0.4, 0.21, 1.2); },
    sk_combust: (S, d, t) => { O(S, d, t, 0.5, 130, 34, 1.0, 'sine', 0.003); N(S, d, t, 0.75, 1800, 90, 1.0, 0.008, 0.8, 'lowpass'); N(S, d, t + 0.02, 0.4, 700, 2600, 0.5, 0.1, 0.8); },
    sk_emberDash: (S, d, t) => { N(S, d, t, 0.45, 500, 3200, 0.7, 0.08, 0.8); O(S, d, t, 0.25, 240, 90, 0.25, 'triangle', 0.01); crackle(S, d, t + 0.08, 16, 0.75, 1600, 5600, 0.24); },
    sk_bolt: (S, d, t) => { N(S, d, t, 0.03, 4200, undefined, 0.9, 0.001, 1, 'highpass'); O(S, d, t, 0.28, 1500, 260, 0.2, 'sawtooth', 0.002, 4200); N(S, d, t, 0.4, 3600, 1300, 0.6, 0.004, 1.2); },
    // ---- ice: glass, wind and stone-hard cracks ----
    sk_rime: (S, d, t) => { const n = Math.min(6, count('rime', t, 0.3)), k = 1 + n * 0.13; N(S, d, t, 0.05, 2600 * k, 1500 * k, 0.9, 0.001, 2); O(S, d, t, 0.09, 330 * k, 140 * k, 0.3, 'triangle', 0.001); glass(S, d, t + 0.02, 3, 0.03, 2600 * k, 4200 * k, 0.07); },
    sk_wind: (S, d, t) => { N(S, d, t, 0.3, 400, 900, 0.35, 0.22, 5); },
    sk_blizzard: (S, d, t) => { N(S, d, t, 1.7, 520, 1150, 0.7, 0.35, 7); N(S, d, t + 0.1, 1.6, 900, 640, 0.5, 0.5, 9); glass(S, d, t + 0.15, 12, 0.11, 3000, 5600, 0.035); },
    sk_shards: (S, d, t) => { [0, 0.045, 0.09].forEach((k, i) => { O(S, d, t + k, 0.26, 2350 + i * 420, 2300 + i * 420, 0.13, 'triangle', 0.001); N(S, d, t + k, 0.14, 3200, 6200, 0.4, 0.015, 3); }); },
    sk_totem: (S, d, t) => { if (count('totem', t, 1.6)) { O(S, d, t, 0.16, 2700, 2100, 0.1, 'triangle', 0.001); N(S, d, t, 0.1, 4200, 6000, 0.25, 0.01, 3); return; } N(S, d, t, 0.55, 260, 620, 0.8, 0.12, 2.5); crackle(S, d, t, 9, 0.45, 900, 2600, 0.25); thud(S, d, t + 0.45, 120, 0.6); O(S, d, t + 0.45, 0.8, 392, 392, 0.12, 'triangle', 0.01); },
    sk_shell: (S, d, t) => { if (count('shell', t, 3.4)) { N(S, d, t, 0.3, 5200, 1600, 0.9, 0.001, 1); glass(S, d, t, 22, 0.022, 1800, 6000, 0.1); thud(S, d, t, 130, 0.6); return; } for (let i = 0; i < 9; i++) O(S, d, t + i * 0.035, 0.2, 900 + i * 260, 900 + i * 260, 0.07, 'triangle', 0.002); N(S, d, t, 0.35, 1200, 5200, 0.4, 0.25, 2); thud(S, d, t + 0.33, 200, 0.6); O(S, d, t + 0.33, 1.0, 523, 523, 0.08, 'sine', 0.01); },
    iceDig: (S, d, t) => { const k = rand(0.85, 1.2); N(S, d, t, 0.12, 900 * k, 380 * k, 0.55, 0.004, 1.6); crackle(S, d, t, 4, 0.12, 1400 * k, 3200 * k, 0.16); thud(S, d, t, 95 * k, 0.28); },
    iceSpike: (S, d, t) => { thud(S, d, t, 62, 1.15); N(S, d, t, 0.34, 420, 2400, 1.0, 0.004, 1.1); N(S, d, t + 0.02, 0.16, 5200, 1700, 0.8, 0.001, 1); glass(S, d, t + 0.05, 16, 0.024, 1500, 5200, 0.13); O(S, d, t, 0.3, 180, 720, 0.25, 'triangle', 0.004); },
    hailFall: (S, d, t) => { for (let i = 0; i < 5; i++) { const q = t + i * 0.055 + rand(0, 0.03), k = rand(0.8, 1.3); O(S, d, q, 0.07, 3100 * k, 2500 * k, 0.09, 'triangle', 0.001); N(S, d, q, 0.05, 4600 * k, 2600 * k, 0.4, 0.001, 2); } N(S, d, t, 0.32, 2600, 1500, 0.22, 0.08, 1); },
    pylonHit: (S, d, t) => { thud(S, d, t, 210, 0.5); glass(S, d, t, 7, 0.02, 1900, 4800, 0.12); N(S, d, t, 0.12, 4200, 2200, 0.7, 0.001, 1.2); },
    pylonBreak: (S, d, t) => { N(S, d, t, 0.4, 5200, 900, 1.0, 0.001, 0.8); glass(S, d, t, 26, 0.022, 1500, 6200, 0.13); thud(S, d, t, 120, 0.8); O(S, d, t, 0.5, 520, 130, 0.14, 'triangle'); },
    sk_hoar: (S, d, t) => { O(S, d, t, 0.4, 170, 42, 0.8, 'sine', 0.002); N(S, d, t, 0.5, 6500, 1500, 0.6, 0.003, 1.2); crackle(S, d, t + 0.03, 16, 0.5, 1800, 5200, 0.3); glass(S, d, t + 0.05, 8, 0.05, 2200, 4600, 0.07); }
  });
  // levels, from measuring each one, so that no skill is lost in the noise of a fight and none drowns the others
  const LV = { cuts: 1.4, rend: 1.8, reap: 1.6, guard: 0.83, counter: 0.73, impale: 1.1, roarUp: 0.83, earth: 0.62, blood: 0.88, pounce: 1.3, whirl: 6.4, axe: 2.5, axeFast: 6.5, axeRot: 1.6, draw: 3.6, spearThrow: 4.9, scrape: 0.94, wheel: 2.7, wheelHit: 5.1, rush: 0.62, flurry: 3.7, vault: 0.8, cyclone: 4.4, edge: 3.5, leap: 1.3, leapHit: 0.83, gong: 0.62, bulwark: 0.62, will: 0.77, powder: 0.62, flint: 3, deadeye: 0.97, trap: 0.99, fuse: 3.5, ticking: 1.2, riftBlade: 0.8, riftGround: 0.62, inhale: 4.6, scream: 0.78, orb: 0.93, tether: 1, rip: 2.8, bubble: 0.62, embers: 3.4, cometUp: 0.62, comet: 0.68, inhaleFire: 6, combust: 0.62, emberDash: 1.8, bolt: 2.1, rime: 3.2, wind: 6.5, blizzard: 3.7, shards: 3, totem: 0.69, shell: 0.62, hoar: 0.62 };
  for (const k in LV) SOUNDS['sk_' + k].gain = LV[k];
  SOUNDS.sk_repel.gain = SOUNDS.gunAimed.gain = 0.8; SOUNDS.gunHeavy.gain = 0.76;
  for (const k in SOUNDS) if (k.startsWith('sk_') || k.startsWith('gun')) { SOUNDS[k].reverb = SOUNDS[k].reverb ?? 0.5; SOUNDS[k].ref = SOUNDS[k].ref ?? 5; } // (skills carry further than swings: hearing one is half of dodging it)
  for (const k of ['gunAimed', 'gunHeavy', 'gunEmber', 'gunRapid', 'sk_repel']) { SOUNDS[k].reverb = 0.9; SOUNDS[k].ref = 11; }
}
