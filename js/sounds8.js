'use strict';
// ================= every weapon has its own voice: the wind-up, the cut, and the gear settling after it (user, 2026-12-24: "audio cues similar to the weapons") =================
// Made by SoundMaker/design_sounds9.py. y_ cuts (H = the last of a combo, or charged), z_ wind-ups, q_ settling. The cut goes over the network like every sound; wind-up, whip and settling are read off the body on each screen (Fighter.moves, sounds4.js).
Object.assign(Samples.sets, { y_gsword: 5, y_gswordH: 4, y_gaxe: 5, y_gaxeH: 4, y_hammer: 5, y_hammerH: 4, y_hatchet: 5, y_hatchetH: 4, y_spear: 5, y_spearH: 4, y_sns: 5, y_snsH: 4, y_staff: 5, y_staffH: 4, y_claw: 5, y_hand: 5, z_big: 5, z_blade: 5, z_small: 5, z_staff: 5, z_robe: 5, q_big: 5, q_blade: 4, q_small: 5, q_robe: 4 });
{
  const put = (...a) => Samples.put(...a);
  // how loud each is: the cuts as loud as the swing they replace, the wind-up about 15 dB under the cut, the settling about 20 (worked out by dev/weaponsnd.js)
  const LV8 = Samples.LV8 = { cut_gsword: 3.02, cut2_gsword: 3.35, cut3_gsword: 4.074, cutH_gsword: 3.467, cut_gaxe: 3.802, cut2_gaxe: 3.758, cut3_gaxe: 5.012, cutH_gaxe: 4.732, cut_hammer: 3.126, cut2_hammer: 3.09, cut3_hammer: 3.89, cutH_hammer: 3.981, cut_sns: 2.512, cut2_sns: 2.723, cut3_sns: 3.126, cutH_sns: 3.055, cutH_spear: 3.055, cutH_hatchet: 2.661, whip_fire: 0.452, whipH_fire: 0.708, whip_ice: 0.447, whipH_ice: 0.562, whip_void: 0.55, whipH_void: 0.741, wu_gsword: 0.468, wuH_gsword: 0.624, end_gsword: 0.26, wu_gaxe: 0.582, wuH_gaxe: 0.759, end_gaxe: 0.403, wu_hammer: 0.513, wuH_hammer: 0.733, end_hammer: 0.347, wu_sns: 0.394, wuH_sns: 0.624, end_sns: 0.248, wu_spear: 0.363, wuH_spear: 0.447, end_spear: 0.188, wu_hatchet: 0.26, wuH_hatchet: 0.351, end_hatchet: 0.164, wu_musket: 0.251, wuH_musket: 0.355, end_musket: 0.145, wu_fire: 0.275, wuH_fire: 0.385, end_fire: 0.18, wu_ice: 0.272, wuH_ice: 0.347, end_ice: 0.16, wu_void: 0.295, wuH_void: 0.412, end_void: 0.155, cut_hatchet: 1.303, cut2_hatchet: 1.462, cut3_hatchet: 1.82, cut_spear: 1.799, cut2_spear: 1.995, cut3_spear: 2.661 };
  const own = (name, set, wait, add, o) => { SOUNDS[name] = Object.assign((S, d, t) => {
    if (!Samples.on || !Samples.bufs[set]) return wait && SOUNDS[wait] && SOUNDS[wait](S, d, t);
    const m = S.ctx.createGain(); m.gain.value = LV8[name] || 0.3; m.carry = d.carry; m.connect(d); add(S, m, t);
  }, { reverb: 0.2, ref: 3 }, o); };
  // what each weapon swung with before, when that was loudest, and the pitch of its three cuts: the first darker, the second opens up, the last one heavy
  const CUT = Samples.CUT = { gsword: ['slash', 0.1], sns: ['slash', 0.1], spear: ['stab', 0.09], hatchet: ['dagger', 0.06], gaxe: ['axeHeavy', 0.11], hammer: ['hamHeavy', 0.13] };
  for (const w in CUT) {
    const [was, peak] = CUT[w], y = 'y_' + w, h = y + 'H', big = w === 'gaxe' || w === 'hammer' ? was : 'heavySwing';
    own('cut_' + w, y, was, (S, d, t) => put(S, d, t, y, { peak, rate: 0.95 })); own('cut2_' + w, y, was, (S, d, t) => put(S, d, t, y, { peak, rate: 1.08 }));
    own('cut3_' + w, h, was, (S, d, t) => put(S, d, t, h, { peak, rate: 1.04 })); own('cutH_' + w, h, big, (S, d, t) => { put(S, d, t, h, { peak: 0.15, rate: 0.92 }); put(S, d, t, y, { peak: 0.15, rate: 0.85, vol: 0.4 }); });
    AIR[w] = { heavySwing: 'cutH_' + w, slash: 'cut2_' + w, stab: 'cut2_' + w, dagger: 'cut2_' + w }; // (skills without a sound of their own)
  }
  // the casters: the staff whips, the sleeve snaps forward, the claw rakes; the spell itself comes on top
  own('whip_fire', 'y_staff', null, (S, d, t) => put(S, d, t, 'y_staff', { peak: 0.09 }), { soft: true }); own('whipH_fire', 'y_staffH', null, (S, d, t) => put(S, d, t, 'y_staffH', { peak: 0.12 }), { soft: true });
  own('whip_ice', 'y_hand', null, (S, d, t) => put(S, d, t, 'y_hand', { peak: 0.07, rate: 1.05 }), { soft: true }); own('whipH_ice', 'y_hand', null, (S, d, t) => { put(S, d, t, 'y_hand', { peak: 0.1, rate: 0.82 }); put(S, d, t, 'z_robe', { vol: 0.3 }); }, { soft: true });
  own('whip_void', 'y_claw', null, (S, d, t) => put(S, d, t, 'y_claw', { peak: 0.08 }), { soft: true }); own('whipH_void', 'y_claw', null, (S, d, t) => put(S, d, t, 'y_claw', { peak: 0.12, rate: 0.76 }), { soft: true });
  // wind-up and settling: what the hands hold, and how heavy it is
  const HOLD = { gsword: ['z_blade', 0.88, 'q_blade', 0.85], gaxe: ['z_big', 0.94, 'q_big', 1], hammer: ['z_big', 0.8, 'q_big', 0.82], sns: ['z_blade', 1.1, 'q_blade', 1.05], spear: ['z_small', 0.95, 'q_small', 0.95], hatchet: ['z_small', 1.12, 'q_small', 1.1], musket: ['z_blade', 1, 'q_blade', 0.95], fire: ['z_staff', 0.95, 'q_robe', 0.9], life: ['z_staff', 0.95, 'q_robe', 0.9], ice: ['z_robe', 1.08, 'q_robe', 1.1], void: ['z_robe', 0.88, 'q_small', 0.9] };
  for (const w in HOLD) {
    const [z, zr, q, qr] = HOLD[w], o = { soft: true, move: true, reverb: 0.15 };
    own('wu_' + w, z, null, (S, d, t) => put(S, d, t, z, { rate: zr }), o); own('wuH_' + w, z, null, (S, d, t) => { put(S, d, t, z, { rate: zr * 0.84 }); put(S, d, t + 0.13, z, { rate: zr * 0.95, vol: 0.55 }); }, o); // (a long one: the grip, then the shoulders)
    own('end_' + w, q, null, (S, d, t) => put(S, d, t, q, { rate: qr }), o);
  }
  Samples.HOLD8 = HOLD;
  // ---- the swings inside the skills: the same weapon, played bigger, faster or in turns (as loud as they were)
  const SK8 = Samples.SK8 = { sk_cuts: 2.851, sk_rend: 4.169, sk_counter: 4.519, sk_axCleave: 3.758, sk_axTurn: 3.467, sk_hmTurn: 3.199, sk_edge: 0.398, sk_cyclone: 0.385, sk_whirl: 0.216, sk_flurry: 0.543, sk_impale: 0.733, sk_wheelHit: 0.457 }, as = (n, set, add) => { const old = SOUNDS[n]; if (!old) return; Samples.old8 = Samples.old8 || {}; Samples.old8[n] = old; SOUNDS[n] = Object.assign((S, d, t) => { if (!Samples.on || !Samples.bufs[set]) return old(S, d, t); const m = S.ctx.createGain(); m.gain.value = SK8[n] || 1; m.carry = d.carry; m.connect(d); add(S, m, t); }, old); };
  as('sk_cuts', 'y_gsword', (S, d, t) => { const n = SOUNDS.cutN || 0; if (n === 2) put(S, d, t, 'y_gswordH', { rate: 0.9, peak: 0.2 }); put(S, d, t, 'y_gsword', { rate: [0.95, 1.1, 0.85][n], peak: [0.15, 0.14, 0.2][n], vol: n === 2 ? 0.5 : 1 }); });
  as('sk_rend', 'y_gswordH', (S, d, t) => { put(S, d, t, 'y_gswordH', { rate: 1.05, peak: 0.2 }); put(S, d, t, 'y_gsword', { rate: 1.22, peak: 0.23, vol: 0.45 }); });
  as('sk_counter', 'y_gswordH', (S, d, t) => { put(S, d, t, 'y_gswordH', { rate: 0.84, peak: 0.2 }); put(S, d, t, 'y_gaxe', { rate: 0.9, peak: 0.2, vol: 0.45 }); });
  as('sk_axCleave', 'y_gaxeH', (S, d, t) => { put(S, d, t, 'y_gaxeH', { rate: 0.95, peak: 0.18 }); put(S, d, t, 'y_gsword', { rate: 0.9, peak: 0.2, vol: 0.35 }); });
  as('sk_axTurn', 'y_gaxe', (S, d, t) => { put(S, d, t, 'y_gaxe', { peak: 0.14 }); put(S, d, t, 'y_gaxeH', { rate: 1.05, peak: 0.15, vol: 0.4 }); });
  as('sk_hmTurn', 'y_hammerH', (S, d, t) => { put(S, d, t, 'y_hammerH', { rate: 0.88, peak: 0.24 }); put(S, d, t, 'y_hammer', { rate: 1.05, peak: 0.25, vol: 0.4 }); });
  as('sk_edge', 'y_snsH', (S, d, t) => { put(S, d, t, 'y_snsH', { rate: 1.05, peak: 0.1 }); put(S, d, t, 'x_edge', { rate: 0.95, peak: 0.1, vol: 0.35 }); });
  as('sk_cyclone', 'y_sns', (S, d, t) => { put(S, d, t, 'y_sns', { rate: 0.9, peak: 0.08 }); put(S, d, t, 'x_edge', { rate: 0.98, peak: 0.08, vol: 0.4 }); });
  as('sk_whirl', 'y_hatchet', (S, d, t) => { put(S, d, t, 'y_hatchet', { rate: 1.1, peak: 0.06 }); put(S, d, t, 'x_edge', { rate: 1.18, peak: 0.06, vol: 0.35 }); });
  as('sk_flurry', 'y_spear', (S, d, t) => put(S, d, t, 'y_spear', { rate: 1.12, peak: 0.045 })); as('sk_impale', 'y_spearH', (S, d, t) => { put(S, d, t, 'y_spearH', { rate: 0.95, peak: 0.06 }); put(S, d, t, 'a_thrust', { rate: 0.95, peak: 0.06, vol: 0.4 }); });
  as('sk_wheelHit', 'y_spearH', (S, d, t) => { put(S, d, t, 'y_spearH', { rate: 0.9, peak: 0.07 }); put(S, d, t, 'x_edge', { rate: 0.85, peak: 0.07, vol: 0.4 }); });
  // a swing asked for in the middle of a skill gets the weapon's voice as well
  { const sfx = Sfx3; Sfx3 = function (f, name, vol) { const A = AIR[f.wid]; return sfx(f, A && A[name] && skillSound(name) === name ? A[name] : name, vol); }; }
  // ---- which cut it is: the act says so as it starts (on the host, or alone)
  const start = Fighter.prototype.startAct;
  Fighter.prototype.startAct = function (a) {
    if (CUT[this.wid] && a.snds && (a.kind === 'light' || a.kind === 'heavy')) { const last = a.anim === 'chop' || !!a.last, n = a.kind === 'heavy' ? 'cutH_' : last ? 'cut3_' : this.combo % 2 ? 'cut_' : 'cut2_'; for (const s of a.snds) if (SWING_LEAD[s.name]) s.name = n + this.wid; }
    return start.call(this, a);
  };
  // ---- wind-up, whip, settling: called each frame from Fighter.moves
  const WHIP = { fire: 1, life: 1, ice: 1, void: 1 };
  Samples.blow = (f, q, say, own) => {
    const a = f.act, w = f.wid; if (!HOLD[w]) return;
    const c = !!(f.charging && !a) || !!f.prep; if (c !== !!q.c8) { q.c8 = c; if (c) say('wuH_' + w, own); }
    if (!a || !['light', 'heavy', 'ability'].includes(a.kind)) { q.k8 = null; return; }
    const key = a.n != null ? a.n : a.kind + a.anim, isNew = key !== q.k8 || a.t < (q.t8 || 0) - 0.15; q.t8 = a.t;
    if (isNew) { q.k8 = key; q.w8 = q.e8 = false; const gun = w === 'musket' && a.kind !== 'ability'; if (!gun && a.kind !== 'heavy') say((a.kind === 'ability' ? 'wuH_' : 'wu_') + w, own); q.g8 = gun; }
    const sg = swingSeg(a, 0), hit = sg ? sg.at : 0.2;
    if (WHIP[w] && !q.w8 && !f.has('voidblade') && a.anim !== 'flames' && a.t >= Math.max(0, hit - 0.09)) { q.w8 = true; if (a.t < hit + 0.1) say((a.kind === 'light' ? 'whip_' : 'whipH_') + w, own); }
    if (!q.e8 && !q.g8 && a.t >= Math.min(a.dur * 0.9, a.anim === 'bey' ? 99 : Math.max(hit + 0.2, a.dur * 0.72))) { q.e8 = true; say('end_' + w, own); }
  };
}
