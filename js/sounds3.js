'use strict';
// ================= the second big round of recorded sounds: the musket is really loaded, and what was still a made tone gets steel, breath and weight =================
// (loads after musket.js, because it lays its takes over the reload sounds made there; how to add one: Samples.use in samples.js)
Object.assign(Samples.sets, { rl_open: 3, rl_paper: 3, rl_powder: 3, rl_rod: 3, rl_ram: 4, rl_cock: 3, rl_ready: 3, gr_m: 5, gr_f: 5, v_bolt: 4, v_drain: 3, v_blade: 2, v_chain: 3, v_rip: 3, v_ground: 2, i_storm: 2, i_freeze: 3, i_bolt: 4, h_warm: 3, s_brace: 3, s_charge: 3, t_set: 3, t_snap: 3, bow: 3, knives: 3, smoke: 3, s_dig: 2 });
{
  // loudness against the sound it replaces, measured with dev/sfxlevel.js
  const LV3 = { rl_open: 0.35, rl_paper: 0.29, rl_pour: 0.29, rl_rod: 0.53, rl_ram: 0.58, rl_cock: 0.32, rl_ready: 0.46, sk_powder: 1.34, sk_flint: 0.22, reload: 0.15, focus: 0.23, gruntM: 0.29, gruntF: 0.22, stagger: 0.68, jump: 0.2, voidcast: 0.34, drain: 0.29, sk_riftBlade: 0.51, sk_riftGround: 1.06, sk_tether: 0.28, sk_rip: 0.22, sk_chain: 0.3, hook: 0.21, sk_bolt: 0.61, ice: 0.57, sk_blizzard: 0.07, sk_rime: 0.24, sk_shell: 1.54, sk_totem: 0.24, iceDig: 0.41, trapSet: 0.24, sk_trap: 1.18, trapSnap: 1.8, arrow: 0.22, knives: 0.15, vanish: 0.24, shadow: 0.31, heal: 0.26, ironwill: 0.49, sk_will: 0.68, sk_guard: 1.8, grit: 0.6, charge: 0.29, sk_bulwark: 1.35, sk_rush: 1.26, sk_axRun: 1.36 };
  const put = (...a) => Samples.put(...a), use3 = (n, set, keep, add) => Samples.use(n, set, keep, add, n + '#', LV3[n]);
  const from = (name, base, o) => { const old = SOUNDS[base]; SOUNDS[name] = Object.assign((S, d, t) => old(S, d, t), old, o); }; // (until the files are there it sounds like this one)
  // ---- loading the musket, on the clock of LOAD in musket.js: grab it and open the lock, bite the paper, powder and ball, rod out, twice down, hammer back, ready
  from('rl_paper', 'rl_pour'); from('rl_rod', 'rl_open');
  use3('rl_open', 'rl_open', 0, (S, d, t) => put(S, d, t, 'rl_open'));
  use3('rl_paper', 'rl_paper', 0, (S, d, t) => put(S, d, t, 'rl_paper'));
  use3('rl_pour', 'rl_powder', 0, (S, d, t) => put(S, d, t, 'rl_powder'));
  use3('rl_rod', 'rl_rod', 0, (S, d, t) => put(S, d, t, 'rl_rod'));
  use3('rl_ram', 'rl_ram', 0, (S, d, t) => put(S, d, t, 'rl_ram'));
  use3('rl_cock', 'rl_cock', 0, (S, d, t) => put(S, d, t, 'rl_cock'));
  use3('rl_ready', 'rl_ready', 0, (S, d, t) => put(S, d, t, 'rl_ready'));
  use3('sk_powder', 'rl_powder', 0.15, (S, d, t) => { put(S, d, t, 'rl_powder'); put(S, d, t + 0.24, 'rl_ram', { rate: 0.92 }); put(S, d, t + 0.44, 'rl_ram', { rate: 0.84 }); }); // (a double charge, rammed down)
  use3('sk_flint', 'rl_cock', 0.35, (S, d, t) => { put(S, d, t, 'rl_open'); put(S, d, t + 0.2, 'rl_cock'); });
  use3('reload', 'rl_ram', 0, (S, d, t) => { put(S, d, t, 'rl_open'); put(S, d, t + 0.12, 'rl_ram', { rate: 1.08 }); });
  use3('focus', 'rl_cock', 0, (S, d, t) => put(S, d, t, 'rl_cock', { rate: 0.92 }));
  // ---- voices: only for a full stagger (poise.js), never for a plain hit
  from('gruntM', 'land', { reverb: 0.15 }); from('gruntF', 'land', { reverb: 0.15 });
  use3('gruntM', 'gr_m', 0, (S, d, t) => put(S, d, t, 'gr_m')); use3('gruntF', 'gr_f', 0, (S, d, t) => put(S, d, t, 'gr_f'));
  use3('stagger', 's_brace', 0.12, (S, d, t) => { put(S, d, t, 's_brace'); put(S, d, t + 0.13, 'b_step', { rate: 0.85, vol: 0.6 }); put(S, d, t + 0.31, 'b_step', { rate: 0.95, vol: 0.45 }); put(S, d, t + 0.1, 'armor', { vol: 0.5 }); }); // (the blow, and two stumbling steps)
  // ---- armor and will
  for (const [n, r] of [['ironwill', 0.92], ['sk_will', 1.05], ['sk_guard', 0.96], ['grit', 1.12]]) use3(n, 's_brace', 0.2, (S, d, t) => { put(S, d, t, 's_brace', { rate: r }); put(S, d, t + 0.02, 'armor', { rate: r, vol: 0.45 }); });
  for (const [n, r] of [['charge', 1], ['sk_bulwark', 0.9], ['sk_rush', 1.08], ['sk_axRun', 0.86]]) use3(n, 's_charge', 0.3, (S, d, t) => { put(S, d, t, 's_charge', { rate: r }); put(S, d, t + 0.05, 'armor', { rate: 0.9, vol: 0.4 }); });
  use3('jump', 'cloth', 0.25, (S, d, t) => { put(S, d, t, 'cloth'); put(S, d, t, 'b_step', { rate: 0.9, vol: 0.5 }); });
  // ---- void
  use3('voidcast', 'v_bolt', 0.15, (S, d, t) => put(S, d, t, 'v_bolt'));
  from('drain', 'voidcast', { ref: 6, reverb: 0.3 }); use3('drain', 'v_drain', 0, (S, d, t) => put(S, d, t, 'v_drain'));
  use3('sk_riftBlade', 'v_blade', 0.2, (S, d, t) => { put(S, d, t, 'v_blade'); put(S, d, t, 'draw', { rate: 0.66, vol: 0.45 }); });
  use3('sk_riftGround', 'v_ground', 0.25, (S, d, t) => put(S, d, t, 'v_ground', { peak: 0.3 }));
  use3('sk_tether', 'v_chain', 0.2, (S, d, t) => { put(S, d, t, 'v_chain'); put(S, d, t + 0.2, 'v_drain', { rate: 1.1, vol: 0.5 }); });
  use3('sk_rip', 'v_rip', 0.15, (S, d, t) => put(S, d, t, 'v_rip'));
  use3('sk_chain', 'v_chain', 0.2, (S, d, t) => put(S, d, t, 'v_chain', { rate: 0.85 })); use3('hook', 'v_chain', 0.2, (S, d, t) => put(S, d, t, 'v_chain', { rate: 0.95 }));
  // ---- ice
  use3('sk_bolt', 'i_bolt', 0.1, (S, d, t) => put(S, d, t, 'i_bolt')); use3('ice', 'i_bolt', 0.1, (S, d, t) => put(S, d, t, 'i_bolt', { rate: 0.94 }));
  use3('sk_blizzard', 'i_storm', 0.25, (S, d, t) => { put(S, d, t, 'i_storm', { peak: 0.35 }); put(S, d, t + 0.05, 'i_freeze', { vol: 0.4 }); });
  use3('sk_rime', 'i_freeze', 0.25, (S, d, t) => put(S, d, t, 'i_freeze', { rate: 1.1 })); use3('sk_shell', 'i_freeze', 0.2, (S, d, t) => { put(S, d, t, 'i_freeze', { rate: 0.85 }); put(S, d, t + 0.05, 'i_crack', { rate: 0.8, vol: 0.6 }); });
  use3('sk_totem', 'i_freeze', 0.25, (S, d, t) => { put(S, d, t, 'i_freeze'); put(S, d, t + 0.1, 'ice_spike', { rate: 1.1, vol: 0.5, len: 0.8 }); });
  use3('iceDig', 's_dig', 0.3, (S, d, t) => put(S, d, t, 's_dig'));
  // ---- traps, bows, knives, smoke, healing hands
  use3('trapSet', 't_set', 0, (S, d, t) => put(S, d, t, 't_set')); use3('sk_trap', 't_set', 0.15, (S, d, t) => put(S, d, t, 't_set', { rate: 0.92 })); use3('trapSnap', 't_snap', 0.1, (S, d, t) => put(S, d, t, 't_snap'));
  use3('arrow', 'bow', 0.15, (S, d, t) => put(S, d, t, 'bow')); use3('knives', 'knives', 0.15, (S, d, t) => put(S, d, t, 'knives'));
  use3('vanish', 'smoke', 0.25, (S, d, t) => put(S, d, t, 'smoke')); use3('shadow', 'smoke', 0.3, (S, d, t) => { put(S, d, t, 'smoke', { rate: 1.15 }); put(S, d, t, 'swing_light', { rate: 0.8, vol: 0.5 }); });
  use3('heal', 'h_warm', 0.2, (S, d, t) => put(S, d, t, 'h_warm'));
}
