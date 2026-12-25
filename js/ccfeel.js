'use strict';
// ================= what just happened to you: a voice, a sound and a word for every kind of control (user, 2026-12-25: "grunts and stuff when getting staggered, slowed etc.") =================
// Made by SoundMaker/design_sounds10.py. Stagger: a hard grunt. Launched: a startled shout. Stunned: a dazed groan. Rooted or slowed: something takes hold of the legs, and a strained groan. Exhausted: out of breath.
// Decided where the fight is decided (host, or alone); sounds and words travel to the others like all of them do.
Object.assign(Samples.sets, { cs_sm: 6, cs_sf: 5, cs_am: 4, cs_af: 4, cs_dm: 4, cs_df: 4, cs_hm: 5, cs_hf: 5, cs_tm: 3, cs_tf: 3, cs_cm: 4, cs_cf: 4, cs_root: 4, cs_slow: 4 });
const Cry = {
  LV: { Stag: 0.7, Air: 0.8, Daze: 0.55, Hold: 0.5, Tired: 0.35, Cut: 0.6, Root: 0.7, Slow: 0.6 }, // (how loud: dev/soundcheck.js)
  GAP: { slow: 2.5, root: 1 }, WORD: { slow: 'SLOWED', root: 'ROOTED' }, names: new Set(['gruntM', 'gruntF']), // (names: everything that is a voice, so no breath is laid on top of it, see hitfeel.js and net.js)
  // the voice is there for what goes wrong for you: a move cut off, or a blow that takes a big bite (user, 2026-12-25: "when things are getting cancelled and not going your way", "something really hit you hard", "not a status effect per se")
  HARD: 0.13, // (this much of all your health in one blow)
  cut(f) { if (f.has('stun')) return; G.float(f, 'INTERRUPTED', 'stag'); if (G.time - (f._gruntT ?? -99) > 0.35) f.cry('Cut'); },
  hurt(f, dmg) { if (dmg >= f.maxHp * this.HARD && G.time - (f._gruntT ?? -99) > 0.9) f.cry('Cut', 0.8); },
  // slow or root, only when it is new: a zone that slows again and again says it once
  felt(f, k, t) {
    if (f.hp <= 0 || (k === 'root' && t < 0.3)) return; const L = f._ccT || (f._ccT = {}); if (G.time - (L[k] ?? -99) < this.GAP[k] && G.time >= L[k]) return; L[k] = G.time;
    G.float(f, this.WORD[k], k); Sfx3(f, k === 'slow' ? 'ccSlow' : 'ccRoot', 1); if (k === 'root' && G.time - (f._gruntT ?? -99) > 0.4) f.cry('Hold', 0.7);
  }
};
for (const [k, s] of [['Stag', 's'], ['Air', 'a'], ['Daze', 'd'], ['Hold', 'h'], ['Tired', 't'], ['Cut', 'c']]) for (const g of ['M', 'F']) {
  const set = 'cs_' + s + g.toLowerCase(), n = 'cry' + k + g; Cry.names.add(n);
  SOUNDS[n] = Object.assign((S, d, t) => Samples.put(S, d, t, set, { vol: Cry.LV[k] }), { reverb: 0.12, ref: 3 });
}
for (const k of ['Root', 'Slow']) SOUNDS['cc' + k] = Object.assign((S, d, t) => Samples.put(S, d, t, 'cs_' + k.toLowerCase(), { vol: Cry.LV[k] }), { reverb: 0.1, ref: 3 });
Fighter.prototype.cry = function (k, vol = 1) { if (this.boss || this.beast || this.hp <= 0) return; this._gruntT = G.time; Sfx3(this, 'cry' + k + (this.look && this.look.body === 1 ? 'F' : 'M'), vol); }; // (the beast has its own voice)
{
  const add = Fighter.prototype.addStatus;
  Fighter.prototype.addStatus = function (k, t, d) { const fresh = (k === 'slow' || k === 'root') && !this.has(k); add.call(this, k, t, d); if (fresh && this.has(k)) Cry.felt(this, k, t); };
}
