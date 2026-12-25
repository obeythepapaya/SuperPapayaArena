'use strict';
// ================= the musket like a musket, the void dark and sinister, the ice icy (user, 2026-12-24) =================
// Made by SoundMaker/design_sounds6.py. The files of musket, void, ice and fire are new under their old names; here they are laid together again, without the made tones that used to sound along.
Object.assign(Samples.sets, { musket: 5, musket_heavy: 4, v_bolt: 5, v_drain: 4, v_blade: 3, v_chain: 4, v_rip: 4, v_ground: 3, void_orb: 3, void_boom: 3, v_scream: 3, v_hit: 4, i_bolt: 5, i_hit: 5, i_freeze: 4, ice_spike: 4, ice_break: 4, i_crack: 5, i_storm: 3, i_wind: 3, fire_cast: 5, fire_boom: 4, f_hit: 4, f_pop: 6, f_ember: 4 });
{
  const put = (...a) => Samples.put(...a);
  // how loud each is, measured against the version before (dev/newsnd.js); the spells of the void and the quietest ice a little up: they were hardly heard
  const L6 = Samples.L6 = { gunshot: 8.09, gunAimed: 7.31, gunRapid: 8.44, gunEmber: 7.72, gunHeavy: 5.61, shotgun: 7.43, sk_repel: 6.7, voidcast: 0.9, drain: 0.78, sk_riftBlade: 1.3, sk_riftGround: 1.9, sk_tether: 0.9, sk_rip: 0.444, sk_chain: 0.84, hook: 0.63, sk_orb: 1.12, sk_voidBoom: 9, sk_scream: 1.65, riftCut: 0.28, riftThrust: 1.82, sk_bolt: 1.22, ice: 2.75, sk_blizzard: 0.272, sk_wind: 0.127, sk_rime: 0.68, sk_shell: 5.13, sk_totem: 1.31, sk_hoar: 1.98, sk_shards: 0.528, hailFall: 1.02, iceSpike: 16.4, pylonBreak: 31.3, pylonHit: 6.8, fireball: 0.9, fireballBig: 2, boom: 9.2, hitFire: 3, hitIce: 4.58, hitVoid: 2.56 };
  const say = (n, set, add, o) => { const old = SOUNDS[n]; Samples.use(n, set, 0, add, n + '#6', L6[n] || 1); if (o) Object.assign(SOUNDS[n], o); return old; };
  // ---- powder: the flint, the bang, and the shot rolling away over the field (the echo is in the takes, the place adds its own)
  const bang = (set, rate, sub, far, len) => (S, d, t) => { put(S, d, t, set, { rate, len }); S.sub(d, t + 0.01, ...sub); S.far_(d, far); };
  say('gunshot', 'musket', bang('musket', 1, [0.055, 95, 40, 0.26], 0.4));
  say('gunAimed', 'musket', bang('musket', 0.93, [0.07, 88, 36, 0.3], 0.5));
  say('gunRapid', 'musket', (S, d, t) => { bang('musket', 1.1, [0.04, 100, 44, 0.2], 0.25, 0.75)(S, d, t); put(S, d, t + 0.16, 'c_bolt', { rate: 1.12, vol: 0.05 }); }); // (the next one is worked in)
  say('gunEmber', 'musket', (S, d, t) => { bang('musket', 0.97, [0.06, 92, 38, 0.28], 0.4)(S, d, t); put(S, d, t + 0.03, 'fire_cast', { rate: 1.05, vol: 0.2 }); });
  say('gunHeavy', 'musket_heavy', bang('musket_heavy', 0.92, [0.05, 80, 34, 0.45], 0.6));
  say('shotgun', 'musket_heavy', bang('musket_heavy', 1.1, [0.045, 92, 36, 0.32], 0.4));
  say('sk_repel', 'musket_heavy', (S, d, t) => { bang('musket_heavy', 1.16, [0.05, 90, 34, 0.4], 0.4)(S, d, t); put(S, d, t + 0.02, 'swing_big', { rate: 1.1, vol: 0.22, peak: 0.12, len: 0.6 }); }); // (and the push of air)
  // ---- the void: something growls in it
  say('voidcast', 'v_bolt', (S, d, t) => put(S, d, t, 'v_bolt'));
  say('drain', 'v_drain', (S, d, t) => put(S, d, t, 'v_drain'));
  say('sk_riftBlade', 'v_blade', (S, d, t) => { put(S, d, t, 'v_blade'); put(S, d, t, 'draw', { rate: 0.55, vol: 0.3 }); });
  say('sk_riftGround', 'v_ground', (S, d, t) => put(S, d, t, 'v_ground', { peak: 0.3 }));
  say('sk_tether', 'v_chain', (S, d, t) => { put(S, d, t, 'v_chain'); put(S, d, t + 0.15, 'v_drain', { rate: 0.95, vol: 0.55 }); });
  say('sk_rip', 'v_rip', (S, d, t) => put(S, d, t, 'v_rip', { rate: 0.95 }));
  say('sk_chain', 'v_chain', (S, d, t) => put(S, d, t, 'v_chain', { rate: 0.88 })); say('hook', 'v_chain', (S, d, t) => put(S, d, t, 'v_chain', { rate: 0.95 }));
  say('sk_orb', 'void_orb', (S, d, t) => { put(S, d, t, 'v_bolt', { rate: 0.8, vol: 0.6 }); put(S, d, t, 'void_orb', { peak: 0.16 }); });
  say('sk_voidBoom', 'void_boom', (S, d, t) => { put(S, d, t, 'void_boom'); S.sub(d, t, 0.6, 80, 30, 0.08); S.far_(d, 0.4); });
  say('sk_scream', 'v_scream', (S, d, t) => { put(S, d, t, 'v_scream', { peak: 0.1 }); S.far_(d, 0.35); });
  // the rift blade cuts like a blade, with the same growl in it
  SOUNDS.riftCut = Object.assign((S, d, t) => SOUNDS.rapier(S, d, t), SOUNDS.rapier); say('riftCut', 'v_bolt', (S, d, t) => { put(S, d, t, 'a_thrust', { rate: 0.85, peak: 0.06 }); put(S, d, t, 'v_bolt', { rate: 1.15, vol: 0.35, len: 0.4 }); }, { reverb: 0.3 });
  SOUNDS.riftThrust = Object.assign((S, d, t) => SOUNDS.heavySwing(S, d, t), SOUNDS.heavySwing); say('riftThrust', 'v_bolt', (S, d, t) => { put(S, d, t, 'swing_great', { peak: 0.184 }); put(S, d, t + 0.03, 'v_bolt', { rate: 0.95, vol: 0.5 }); }, { reverb: 0.3 });
  // ---- ice: dry snaps, glass that rings out, cold air. Never pitched down, never a falling tone under it (user, of the first try: "not very icy, very juicy")
  say('sk_bolt', 'i_bolt', (S, d, t) => put(S, d, t, 'i_bolt')); say('ice', 'i_bolt', (S, d, t) => put(S, d, t, 'i_bolt', { rate: 1.03 }));
  say('sk_blizzard', 'i_storm', (S, d, t) => { put(S, d, t, 'i_storm', { peak: 0.35 }); put(S, d, t + 0.05, 'i_freeze', { vol: 0.6 }); });
  say('sk_wind', 'i_wind', (S, d, t) => put(S, d, t, 'i_wind', { peak: 0.22 }));
  say('sk_rime', 'i_freeze', (S, d, t) => put(S, d, t, 'i_freeze', { rate: 1.06 }));
  say('sk_shell', 'i_freeze', (S, d, t) => { put(S, d, t, 'i_freeze', { rate: 0.95 }); put(S, d, t + 0.04, 'ice_spike', { vol: 0.5 }); });
  say('sk_totem', 'i_freeze', (S, d, t) => { put(S, d, t, 'i_freeze'); put(S, d, t + 0.1, 'ice_spike', { rate: 1.05, vol: 0.6 }); });
  say('sk_hoar', 'i_freeze', (S, d, t) => { put(S, d, t, 'ice_spike', { vol: 0.8 }); put(S, d, t + 0.04, 'i_freeze'); put(S, d, t, 'i_wind', { vol: 0.7 }); });
  say('sk_shards', 'i_crack', (S, d, t) => { for (let i = 0; i < 3; i++) put(S, d, t + i * 0.06, 'i_crack', { rate: 1 + i * 0.09, vol: 0.9 - i * 0.12 }); put(S, d, t, 'i_bolt', { vol: 0.5 }); });
  say('hailFall', 'i_hit', (S, d, t) => put(S, d, t, 'i_hit', { rate: 1.06 }));
  say('iceSpike', 'ice_spike', (S, d, t) => { put(S, d, t, 'ice_spike'); S.far_(d, 0.35); });
  say('pylonBreak', 'ice_break', (S, d, t) => { put(S, d, t, 'ice_break'); S.far_(d, 0.3); });
  say('pylonHit', 'i_hit', (S, d, t) => put(S, d, t, 'i_hit', { rate: 0.97 }));
  say('iceDig', 'i_crack', (S, d, t) => { put(S, d, t, 'i_crack'); put(S, d, t + 0.05, 'i_crack', { rate: 1.1, vol: 0.6 }); });
  // ---- fire
  say('fireball', 'fire_cast', (S, d, t) => put(S, d, t, 'fire_cast')); say('fireballBig', 'fire_cast', (S, d, t) => { put(S, d, t, 'fire_cast', { rate: 0.8 }); S.sub(d, t, 0.4, 85, 40, 0.06); });
  say('boom', 'fire_boom', (S, d, t) => { put(S, d, t, 'fire_boom'); S.sub(d, t, 0.5, 80, 32, 0.07); S.far_(d, 0.3); });
  // ---- what a spell does to a body: burned, frozen or drained (it was one and the same dull thud)
  const blow = SOUNDS.hitMagic;
  for (const [n, set] of [['hitFire', 'f_hit'], ['hitIce', 'i_hit'], ['hitVoid', 'v_hit']]) { SOUNDS[n] = Object.assign((S, d, t) => SOUNDS.hitMagic(S, d, t), SOUNDS.hitMagic); say(n, set, n !== 'hitIce' ? (S, d, t) => put(S, d, t, set) : (S, d, t) => { put(S, d, t, set); const g = S.ctx.createGain(); g.gain.value = 0.14; g.carry = d.carry; g.connect(d); blow(S, g, t); }); }
  // (ice alone is only a thin crack: with the dull blow on the body under it you feel it land, 2026-12-25)
  // ---- the fire staff crackles (user: "most of fire staff needs more crackle"): pops and snaps over every flame. CR = how loud, against the flame itself (dev/newsnd.js __crackle)
  const CR = Samples.CR = { fireball: 1.0, fireballBig: 1.8, flame: 0.19, fireDash: 0.28, sk_emberDash: 0.3, sk_comet: 3.4, sk_embers: 0.3, meteorCast: 0.45, boom: 4.5, meteor: 4.8, sk_combust: 5.6, geyser: 4.6, sk_bubble: 0.7, sk_cometUp: 0.55, sk_inhaleFire: 0.11, hitFire: 2, gunEmber: 3.6 };
  for (const [n, set, at, len] of [['fireball', 'f_pop', 0.03], ['fireballBig', 'f_ember', 0.03, 1.4], ['flame', 'f_pop', 0, 0.45], ['fireDash', 'f_pop', 0.02], ['sk_emberDash', 'f_ember', 0.02, 1.3], ['sk_comet', 'f_ember', 0.03, 1.8], ['sk_embers', 'f_ember', 0.05], ['meteorCast', 'f_ember', 0.1],
    ['boom', 'f_ember', 0.07, 1.9], ['meteor', 'f_ember', 0.08], ['sk_combust', 'f_ember', 0.05], ['geyser', 'f_ember', 0.04], ['sk_bubble', 'f_pop', 0.05], ['sk_cometUp', 'f_pop', 0.1], ['sk_inhaleFire', 'f_pop', 0], ['hitFire', 'f_pop', 0.02, 0.5], ['gunEmber', 'f_pop', 0.06]]) {
    const old = SOUNDS[n]; if (!old) continue;
    SOUNDS[n] = Object.assign((S, d, t) => { if (Samples.CR.only !== true) old(S, d, t); if (Samples.on && Samples.bufs[set] && Samples.CR.off !== true) put(S, d, t + at, set, { vol: CR[n] || 1, len }); }, old);
  }
  // something thrown by hand (a trap): it was asked for and had no sound at all
  if (!SOUNDS.swing) SOUNDS.swing = Object.assign((S, d, t) => { const g = S.ctx.createGain(); g.gain.value = 0.4; g.carry = d.carry; g.connect(d); SOUNDS.slash(S, g, t); }, { reverb: 0.2, ref: 3 });
}
