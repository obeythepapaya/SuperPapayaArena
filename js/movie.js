'use strict';
// ================= blows as in a film (user, 2026-12-30: "they all sound weak", "im not looking for realism ... impactful like a movie experience", "focus on great axe and hammer first") =================
// Measured: a hit of the great axe or hammer left the game 17 dB below the musket and the big slams, a swing was as quiet as a step. Here the two weapons get their place, and sounds built for it (SoundMaker/design_movie19.py):
// the crack up front, the deep boom under it, the long rumble after. A heavy hit gets a second, bigger layer; when something big lands, crowd, wind and fire step back for a moment.
// Which second a blow lands has not changed; steps are untouched. ?softhits in the address = as before.
const Movie = {
  on: !/[?&](softhits|oldsound)\b/.test(location.search),
  LV: { hit: 4.5, big: 5, slam: 4, quake: 0.6, fall: 4, air: 6, turn: 1.8, up: 1.5, plate: 3.2, leather: 4.6, cloth: 4.6, shield: 7, kill: 0.85 },
  // what a blow of these weapons meets: steel, leather, cloth; a raised guard answers with a sound of its own (game.js asks here; heard by everybody)
  meets(src, tgt, o) { return this.on && (o.kind === 'melee' || o.kind === 'ranged') && (SOUNDS['big_' + src.wid] || src.wid === 'musket') ? tgt.beast ? 'leather' : gearOf(tgt) : null; },
  old: {}, // (what each one sounded like before: for the tests)
  slamT: -9, // (when the last big boom sounded)
  boom(sk) { const m = sk && SKILLFX[sk.id]; return !!(m && m.map && Object.values(m.map).some(v => /^sk_(hm(Gavel|Land|Quake|Boom|Fault|Break)|axFall|leapHit|earth|gong)/.test(v))); }, // (does this skill land with a boom of its own? then no second one on top)
  CAST: { musket: 1, fire: 1, ice: 1, void: 1 },
  // what only needed to be louder (skills that swing, throw or cast)
  UP: { sk_rend: 2, sk_cuts: 2.4, sk_counter: 2, sk_edge: 3, sk_cyclone: 3, sk_flurry: 3, sk_impale: 3, sk_wheelHit: 3, sk_whirl: 3, javelin: 2.4, sk_spearThrow: 2.4, sk_axe: 3, sk_axeFast: 3, sk_axeRot: 3, parry: 2.2, stagger: 2, sk_emberDash: 2.6, fireDash: 1.2, sk_blizzard: 2, sk_hoar: 1.2, sk_bolt: 2.4, sk_riftGround: 2.2, sk_riftBlade: 1.6, sk_scream: 1.6, sk_rip: 2, drain: 2, lifeShot: 3, lifeBurst: 2, sk_rush: 1.8, sk_bulwark: 1.6, roll_plate: 1.25 },
  dipK: 0, dip(k) { this.dipK = Math.max(this.dipK, k); },
  update(dt) { this.dipK = Math.max(0, this.dipK - dt * (this.dipK > 0.35 ? 0.5 : 1.1)); }
};
Object.assign(Samples.sets, Object.fromEntries('mh_gsword mh_sns mh_spear mh_hatchet mhH_gsword mhH_sns mhH_spear mhH_hatchet mh_ball mh_stick ms_gong mg_shot mg_heavy mf_hit mf_boom mf_cast mi_hit mi_spike mi_cast mv_hit mv_boom mv_cast ml_heal ml_mend mc_break mc_grit mc_stun'.split(' ').map(n => [n, 0])), { mh_hammer: 0, mh_gaxe: 0, mhH_hammer: 0, mhH_gaxe: 0, ms_slam: 0, ms_quake: 0, ms_fall: 0, mt_plate: 0, mt_leather: 0, mt_cloth: 0, mt_shield: 0, ms_kill: 0 }); // (0: only in the pack; until it is there the old sound plays)
if (Movie.on) {
  const put = (...a) => Samples.put(...a), LV = Movie.LV;
  const own = (n, set, v, dip, add, o) => { const old = Movie.old[n] = SOUNDS[n]; SOUNDS[n] = Object.assign((S, d, t) => { if (!Samples.on || !Samples.bufs[set]) return old && old(S, d, t); if (dip) Movie.dip(dip * Math.min(1, d.carry ?? 1)); const g = S.ctx.createGain(); g.gain.value = v; g.carry = d.carry; g.from = d.from; g.connect(d); add(S, g, t); }, old, o); };
  const loud = (n, v) => { const old = Movie.old[n] = SOUNDS[n]; if (!old) return; SOUNDS[n] = Object.assign((S, d, t) => { const g = S.ctx.createGain(); g.gain.value = v; g.carry = d.carry; g.from = d.from; g.connect(d); old(S, g, t); }, old); };
  for (const [w, n] of [['gaxe', 'hitGaxe'], ['hammer', 'hitHammer']]) {
    own(n, 'mh_' + w, LV.hit, 0.25, (S, d, t) => put(S, d, t, 'mh_' + w)); own('big_' + w, 'mhH_' + w, LV.big, 0.6, (S, d, t) => put(S, d, t, 'mhH_' + w), { reverb: 0.4, ref: 4.5 });
    for (const c of ['cut_', 'cut2_', 'cut3_', 'cutH_']) loud(c + w, LV.air);
  }
  for (const n of ['sk_axCleave', 'sk_axTurn', 'sk_hmTurn', 'sk_reap', 'sk_axRun']) loud(n, LV.turn); for (const n of ['sk_axUp', 'sk_hmUp', 'sk_hmLeap']) loud(n, LV.up);
  own('sk_axFall', 'ms_fall', LV.fall, 0.7, (S, d, t) => { put(S, d, t, 'v_airH_gaxe', { peak: 0.1, rate: 0.92, vol: 0.9 }); put(S, d, t + 0.15, 'ms_fall'); }); // (the blade needs that long to come down)
  own('sk_hmGavel', 'ms_slam', LV.slam, 0.8, (S, d, t) => put(S, d, t, 'ms_slam', { rate: 0.96 }));
  own('sk_hmLand', 'ms_slam', LV.slam, 0.8, (S, d, t) => { put(S, d, t, 'ms_slam', { rate: 0.92 }); put(S, d, t + 0.05, 'ms_quake', { vol: LV.quake * 0.6 }); });
  own('sk_hmQuake', 'ms_slam', LV.slam, 0.9, (S, d, t) => { for (let i = 0; i < 3; i++) put(S, d, t + i * 0.15, 'ms_slam', { rate: 1.05 - i * 0.09, vol: [0.8, 0.6, 0.7][i], len: i < 2 ? 0.7 : 0 }); put(S, d, t + 0.1, 'ms_quake', { vol: LV.quake }); });
  for (let i = 0; i < 3; i++) own('sk_hmBoom' + i, 'ms_slam', LV.slam * (0.75 + i * 0.13), 0.5 + i * 0.15, (S, d, t) => put(S, d, t, 'ms_slam', { rate: 1.14 - i * 0.12, len: i < 2 ? 1.1 : 0 }));
  own('sk_hmFault', 'ms_slam', LV.slam, 0.8, (S, d, t) => { put(S, d, t, 'ms_slam', { rate: 1 }); put(S, d, t + 0.05, 'ms_quake', { vol: LV.quake, rate: 1.1 }); });
  own('sk_hmBreak', 'ms_fall', LV.fall, 0.6, (S, d, t) => { put(S, d, t, 'a_hammer', { peak: 0.14, vol: 0.9 }); put(S, d, t + 0.16, 'ms_fall', { rate: 0.92 }); put(S, d, t + 0.16, 'w_break', { vol: 0.35 }); });
  for (const m of ['plate', 'leather', 'cloth']) own('mt_' + m, 'mt_' + m, LV[m], 0, (S, d, t) => put(S, d, t, 'mt_' + m), { reverb: 0.25, ref: 3 });
  own('mt_shield', 'mt_shield', LV.shield, 0.4, (S, d, t) => put(S, d, t, 'mt_shield'), { reverb: 0.4, ref: 4 });
  SKILLFX.gaxe_5.map.slam = 'sk_hush'; // (its plain thud lies in ms_fall now)
  // ---- and all the others by the same recipe (user, 2026-12-30: "That's really good"): greatsword a long heavy cut, sword and shield quick and crisp, spear a stab that goes in, hatchet a short dry chop
  for (const [w, n, v, a] of [['gsword', 'hitGreat', 4.5, 4.6], ['sns', 'hitSword', 4.1, 5.5], ['spear', 'hitSpear', 4.1, 5.5], ['hatchet', 'hitAxe', 4.1, 5.5]]) {
    own(n, 'mh_' + w, v, 0.25, (S, d, t) => put(S, d, t, 'mh_' + w)); own('big_' + w, 'mhH_' + w, LV.big * 0.95, 0.6, (S, d, t) => put(S, d, t, 'mhH_' + w), { reverb: 0.4, ref: 4.5 });
    for (const c of ['cut_', 'cut2_', 'cut3_', 'cutH_']) loud(c + w, a);
  }
  for (const [n, v] of Object.entries(Movie.UP)) loud(n, v);
  own('hitStick', 'mh_stick', 4.1, 0.2, (S, d, t) => put(S, d, t, 'mh_stick')); own('hitBullet', 'mh_ball', 4.4, 0.3, (S, d, t) => put(S, d, t, 'mh_ball'));
  own('sk_gong', 'ms_gong', 4.2, 0.6, (S, d, t) => put(S, d, t, 'ms_gong')); own('shieldBang', 'ms_gong', 3, 0.4, (S, d, t) => put(S, d, t, 'ms_gong', { rate: 1.12 }));
  own('slam', 'ms_slam', 3.2, 0.6, (S, d, t) => put(S, d, t, 'ms_slam', { rate: 1.08 })); own('sk_leapHit', 'ms_slam', 3.6, 0.7, (S, d, t) => put(S, d, t, 'ms_slam', { rate: 1.05 }));
  own('sk_earth', 'ms_slam', 4, 0.8, (S, d, t) => { put(S, d, t, 'ms_slam', { rate: 0.98 }); put(S, d, t + 0.05, 'ms_quake', { vol: 0.5 }); });
  // the musket: a crack, a cannon, and the shot rolling away over the hills
  for (const [n, set, v, r] of [['gunshot', 'mg_shot', 5.4, 1], ['gunAimed', 'mg_shot', 5.6, 0.96], ['gunRapid', 'mg_shot', 4.6, 1.06], ['gunHeavy', 'mg_heavy', 6, 1], ['shotgun', 'mg_heavy', 5, 1.06], ['sk_repel', 'mg_heavy', 5, 1.1]]) own(n, set, v, 0.6, (S, d, t) => put(S, d, t, set, { rate: r }));
  own('gunEmber', 'mg_shot', 5.2, 0.6, (S, d, t) => { put(S, d, t, 'mg_shot'); put(S, d, t + 0.01, 'mf_cast', { vol: 0.7 }); });
  // fire explodes, ice shatters, void pulls, life is warm
  own('hitFire', 'mf_hit', 4.6, 0.2, (S, d, t) => put(S, d, t, 'mf_hit')); own('hitIce', 'mi_hit', 6, 0.2, (S, d, t) => put(S, d, t, 'mi_hit')); own('hitVoid', 'mv_hit', 5, 0.2, (S, d, t) => put(S, d, t, 'mv_hit'));
  own('fireball', 'mf_cast', 2.1, 0, (S, d, t) => put(S, d, t, 'mf_cast')); own('fireballBig', 'mf_cast', 2.8, 0, (S, d, t) => put(S, d, t, 'mf_cast', { rate: 0.84 }));
  own('boom', 'mf_boom', 3.4, 0.6, (S, d, t) => put(S, d, t, 'mf_boom')); own('sk_combust', 'mf_boom', 3.8, 0.8, (S, d, t) => put(S, d, t, 'mf_boom', { rate: 0.92 })); own('geyser', 'mf_boom', 3.6, 0.6, (S, d, t) => put(S, d, t, 'mf_boom', { rate: 0.96 }));
  own('meteor', 'mf_boom', 4, 0.9, (S, d, t) => { put(S, d, t, 'mf_boom', { rate: 0.82 }); put(S, d, t + 0.05, 'ms_quake', { vol: 0.5 }); });
  own('ice', 'mi_cast', 1.4, 0, (S, d, t) => put(S, d, t, 'mi_cast')); own('sk_rime', 'mi_cast', 1.2, 0, (S, d, t) => { put(S, d, t, 'mi_cast', { rate: 0.9 }); put(S, d, t, 'i_freeze', { vol: 1.2 }); }); own('sk_shards', 'mi_cast', 1.2, 0, (S, d, t) => { for (let i = 0; i < 3; i++) put(S, d, t + i * 0.045, 'mi_cast', { rate: 1.02 + i * 0.07, vol: 0.75 }); });
  own('iceSpike', 'mi_spike', 3.6, 0.5, (S, d, t) => put(S, d, t, 'mi_spike'));
  own('voidcast', 'mv_cast', 1.6, 0, (S, d, t) => put(S, d, t, 'mv_cast')); own('sk_voidBoom', 'mv_boom', 3.8, 0.7, (S, d, t) => put(S, d, t, 'mv_boom'));
  own('heal', 'ml_heal', 1.6, 0, (S, d, t) => put(S, d, t, 'ml_heal')); own('lifeMend', 'ml_mend', 1.7, 0, (S, d, t) => put(S, d, t, 'ml_mend'));
  // ---- signals nobody can miss: the guard is broken, grit holds, stunned
  own('guardBreak', 'mc_break', 4.4, 0.8, (S, d, t) => put(S, d, t, 'mc_break')); own('grit', 'mc_grit', 3, 0.2, (S, d, t) => put(S, d, t, 'mc_grit')); own('stun', 'mc_stun', 3.4, 0.4, (S, d, t) => put(S, d, t, 'mc_stun'));
  // a voice under a steel helmet (heard by everybody): the same cry through metal
  const VOICE = Object.keys(SOUNDS).filter(n => /^(cry|grunt|oof)/.test(n)); for (const n of VOICE) SOUNDS[n + '_helm'] = Object.assign((S, d, t) => { const f = S.ctx.createBiquadFilter(), p = S.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1300; f.Q.value = 0.6; p.type = 'peaking'; p.frequency.value = 620; p.gain.value = 5; p.Q.value = 1.6; const g = S.ctx.createGain(); g.gain.value = 2.2; f.connect(p); p.connect(g); g.connect(d); f.carry = d.carry; f.from = d.from; SOUNDS[n](S, f, t); }, SOUNDS[n]);
  if (typeof Cry !== 'undefined') for (const n of VOICE) if (Cry.names.has(n)) Cry.names.add(n + '_helm');
  { const helm = new Set(VOICE), sf = Sfx3; Sfx3 = function (f, name, vol) { return sf(f, helm.has(name) && !f.beast && gearOf(f) === 'plate' ? name + '_helm' : name, vol); }; }
  // your kill with one of them: only for you, and for a moment nothing else counts
  own('finish', 'ms_kill', LV.kill, 1, (S, d, t) => put(S, d, t, 'ms_kill'), { reverb: 0, ref: 4.5 });
  const mark = Confirm.hit; Confirm.hit = function (n) { mark.call(this, n); if ((n & HIT.KILL) && G.player) { Net.mute++; try { Sfx.play('finish', 1); } finally { Net.mute--; } } };
  // the second layer of a heavy hit: for the two it concerns, like the dull blow on the body (hitfeel.js)
  const hit = Oomph.hit; Oomph.hit = function (src, tgt, big) { const me = G.player, heavyW = src && SOUNDS['big_' + src.wid], V = this.VOL, keep = [V.give, V.take]; if (heavyW || (src && Movie.CAST[src.wid])) { V.give *= 0.4; V.take *= 0.4; } /* (the blow has its own weight now: fewer sounds at once stay clear) */ try { hit.call(this, src, tgt, big); } finally { [V.give, V.take] = keep; } const act = src && src.act, sk = G.curSkill || (act && act.sk); if (big && !Movie.boom(sk) && !(act && act.kind === 'light') && me && src && tgt.chest && (src === me || tgt === me) && SOUNDS['big_' + src.wid]) this.play(tgt, 'big_' + src.wid, 1); };
}
