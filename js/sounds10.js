'use strict';
// ================= swing and blow of every melee weapon, once more (user, 2026-12-27: "I also love the sound effect in that game") =================
// How it should feel was measured on the user's own clips (SoundMaker/design_sounds13.py), the sounds are ours: a dark soft swoosh while the weapon comes round, loudest well BEFORE the blow, a breath of quiet, then a short dry thud with a small crisp edge, over at once.
// v_air (and v_airH: the last of a chain, or a heavy) and v_hit per weapon. [seconds into the file where the swoosh is loudest, how long before the blow that should be], for a light and for a heavy one
Samples.AIR13 = { hatchet: [0.117, 0.13, 0.154, 0.09], sns: [0.129, 0.13, 0.08, 0.17], spear: [0.108, 0.13, 0.142, 0.1], gsword: [0.168, 0.15, 0.222, 0.13], gaxe: [0.187, 0.16, 0.224, 0.13], hammer: [0.202, 0.18, 0.267, 0.16] };
for (const w in Samples.AIR13) Object.assign(Samples.sets, { ['v_air_' + w]: 5, ['v_airH_' + w]: 3, ['v_hit_' + w]: 5 });
{
  const put = (...a) => Samples.put(...a), LV = Samples.LV13 = { air: 1, airH: 1.05, hit: 1.6, old: 0.24 };
  const own = (name, set, add) => { const old = SOUNDS[name]; SOUNDS[name] = Object.assign((S, d, t) => { if (!Samples.on || !Samples.bufs[set]) return old && old(S, d, t); const g = S.ctx.createGain(); g.gain.value = 1; g.carry = d.carry; g.from = d.from; g.connect(d); add(S, g, t, old); }, old); };
  for (const w in Samples.AIR13) {
    const [p, , pH] = Samples.AIR13[w], a = 'v_air_' + w, h = 'v_airH_' + w;
    own('cut_' + w, a, (S, d, t) => put(S, d, t, a, { peak: p, rate: 0.97, vol: LV.air })); own('cut2_' + w, a, (S, d, t) => put(S, d, t, a, { peak: p, rate: 1.05, vol: LV.air }));
    own('cut3_' + w, h, (S, d, t) => put(S, d, t, h, { peak: p, rate: 1.06, vol: LV.airH })); own('cutH_' + w, h, (S, d, t) => put(S, d, t, h, { peak: pH, rate: 0.96, vol: LV.airH * 1.15 }));
    const n = HIT_SOUND[w], v = 'v_hit_' + w; own(n, v, (S, d, t, old) => { put(S, d, t, v, { vol: LV.hit }); const g = S.ctx.createGain(); g.gain.setValueAtTime(LV.old, t); g.gain.setTargetAtTime(0.0001, t + 0.02, 0.03); g.carry = d.carry; g.connect(d); old(S, g, t); }); // (a little of the blow as it was: steel, wood and leather, cut short)
  }
  // the swoosh starts so much earlier that it is over its top before the blow lands (it was loudest right on it, and the two ran together)
  own('cutH_sns', 'v_air_sns', (S, d, t) => put(S, d, t, 'v_air_sns', { peak: 0.08, rate: 1.25, vol: LV.air * 1.1 })); // (the thrust is out so fast that the long swoosh came after it)
  const start = Fighter.prototype.startAct;
  Fighter.prototype.startAct = function (a) {
    const A = Samples.AIR13[this.wid]; if (A && a.snds && (a.kind === 'light' || a.kind === 'heavy') && !isThrow(a.anim)) { const slow = slowOf(this.wid, a.kind), i = a.kind === 'heavy' ? 2 : 0, own = (A[i] + A[i + 1]) * slow / (PACE[a.kind] || 1); for (const s of a.snds) if (SWING_LEAD[s.name]) { s.lead = own * slow; s.at = Math.max(0, s.hit - own); } }
    return start.call(this, a);
  };
}
Object.assign(Oomph.VOL, { give: 0.3, take: 0.5 }); // (the thud is in the blow itself now)
// ---- the life staff: only warm breath and air, nothing that rings (its takes are the ones that were there: h_warm, a soft swing, the cloth of a robe)
{
  const put = (...a) => Samples.put(...a), own = (n, set, vol, add) => { if (!SOUNDS[n]) SOUNDS[n] = SOUNDS.heal; Samples.use(n, set, 0, add, n, vol); };
  own('lifeShot', 'swing_light', 0.42, (S, d, t) => { put(S, d, t, 'swing_light', { rate: 1.05, vol: 0.55 }); put(S, d, t, 'h_warm', { rate: 1.7, vol: 0.55, len: 0.4 }); });
  own('lifeShotBig', 'swing_big', 0.46, (S, d, t) => { put(S, d, t, 'swing_big', { rate: 1.0, vol: 0.5 }); put(S, d, t, 'h_warm', { rate: 1.3, vol: 0.7, len: 0.6 }); });
  own('lifeMend', 'h_warm', 0.44, (S, d, t) => { put(S, d, t, 'h_warm', { rate: 1.12 }); });
  own('lifeRing', 'h_warm', 0.46, (S, d, t) => { put(S, d, t, 'h_warm', { rate: 0.86 }); put(S, d, t + 0.05, 'h_warm', { rate: 0.64, vol: 0.5 }); });
  own('lifeBurst', 'h_warm', 0.5, (S, d, t) => { put(S, d, t, 'slam', { rate: 1.2, vol: 0.22 }); put(S, d, t, 'h_warm', { rate: 0.74 }); put(S, d, t + 0.06, 'h_warm', { rate: 1.1, vol: 0.55 }); });
}
