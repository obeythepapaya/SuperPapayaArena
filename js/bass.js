'use strict';
// ================= a little more weight under the skills (user, 2026-12-30: "add some bass to the skills. follow what human hearing likes to hear, which is a slight boost on bass but dont go too crazy on that") =================
// People prefer a sound that rises gently towards the bass (the measured listening curves lift it by about 4 to 6 dB below 100 Hz). The recordings bring their part (LOW in SoundMaker/design_magic16.py), this is the rest: one soft shelf for everything a skill does, none for steps, gear, plain swings and voices.
// Bass.DB = how much (0 = off).
const Bass = {
  DB: 3, HZ: 115,
  IS: /^(sk_|slam$|shieldBang$|charge$|lunge$|javelin$|kick$|ironwill$|boom$|geyser$|meteor|fire|flame|ember|ice|void|drain$|hole|shadow$|vanish$|shotgun$|gun|trapSnap$|cyclone$|pillar|life(Burst|ShotBig|Ring)|big_|finish$|heal$|guardBreak$|grit$|stun$|hit(Gaxe|Hammer|Great|Sword|Spear|Axe|Stick|Bullet|Fire|Void)$)/,
  defs: null,
  of(def) { if (!this.defs) { this.defs = new Set(); for (const n in SOUNDS) if (this.IS.test(n)) this.defs.add(SOUNDS[n]); } return this.defs.has(def); }
};
{
  const cue = Sfx.cue; Sfx.cue = function (def, vol, pos) {
    const g = cue.call(this, def, vol, pos); if (!Bass.DB || !Bass.of(def)) return g;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowshelf'; f.frequency.value = Bass.HZ; f.gain.value = Bass.DB; f.carry = g.carry; f.from = g.from; f.big = g.big; f.connect(g); return f;
  };
}
