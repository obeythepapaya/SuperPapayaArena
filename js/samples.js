'use strict';
// Recorded and generated sounds (sfx/*.mp3) on top of the made ones. Each sound has a few takes; all of them play before one comes back, each tuned and weighted a little differently.
// The made sound (sound.js, skillfx.js, power.js) stays quietly underneath for weight, and plays alone until the files are loaded (or if they can't be).
const Samples = {
  sets: { swing_great: 4, swing_big: 3, swing_light: 4, throw_axe: 2, hit_flesh: 4, hit_armor: 3, block_shield: 3, musket: 3, musket_heavy: 3, slam: 3, fire_cast: 3, fire_boom: 3, ice_cast: 3, ice_spike: 3, ice_break: 3, void_orb: 2, void_boom: 2, ghost_scream: 2, draw: 3, armor: 2, cloth: 2, bottle: 1, gulp: 2 },
  bufs: {}, lastPick: {}, started: false, on: true,
  load(ctx) {
    if (this.started) return; this.started = true;
    const one = async (n, i) => {
      const r = await fetch(`sfx/${n}${i}.mp3?v=1`); if (!r.ok) throw 0; const b = await ctx.decodeAudioData(await r.arrayBuffer());
      // where it starts and where it is loudest (an mp3 has a little silence in front; every browser cuts it differently)
      const x = b.getChannelData(0), w = Math.floor(b.sampleRate * 0.005); let pk = 0, at = 0, top = 0; const env = [];
      for (let k = 0; k + w < x.length; k += w) { let s = 0; for (let j = 0; j < w; j++) s += x[k + j] * x[k + j]; env.push(s); if (s > pk) { pk = s; at = k; } }
      const on = Math.max(0, env.findIndex(s => s > pk * 0.012)) * w; b.on = on / b.sampleRate; b.at = at / b.sampleRate; (this.bufs[n] = this.bufs[n] || []).push(b);
    };
    const all = Object.entries(this.sets).flatMap(([n, c]) => Array.from({ length: c }, (_, i) => [n, i])); let q = 0;
    const next = async () => { while (q < all.length) { const [n, i] = all[q++]; try { await one(n, i); } catch (e) { } } }; // (four at a time: the game itself loads first)
    this.ready = Promise.all([next(), next(), next(), next()]);
  },
  bags: {},
  pick(n) { const L = this.on && this.bufs[n]; if (!L || !L.length) return null; let B = this.bags[n]; if (!B || !B.length) { B = this.bags[n] = L.slice().sort(() => Math.random() - 0.5); if (B.length > 1 && B[B.length - 1] === this.lastPick[n]) B.unshift(B.pop()); } return (this.lastPick[n] = B.pop()); },
  // o: rate (pitch and speed), vol, peak (seconds from t until it should be loudest; without it the sound starts at t), len (cut off after)
  put(S, d, t, n, o) {
    const b = this.pick(n), c = S.ctx; if (!b) return; o = o || {};
    const k = (o.rate || 1) * (0.92 + Math.random() * 0.17), s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = k;
    let off = b.on, at = t; if (o.peak != null) { const lead = (b.at - b.on) / k; if (lead > o.peak) off = b.at - o.peak * k; else at = t + o.peak - lead; }
    const dur = Math.min((b.duration - off) / k, o.len || 9), v = (o.vol || 1) * (0.85 + Math.random() * 0.27);
    g.gain.setValueAtTime(off > b.on + 0.001 ? 0.0001 : v, at); if (off > b.on + 0.001) g.gain.linearRampToValueAtTime(v, at + 0.012);
    if (o.len) { g.gain.setValueAtTime(v, at + dur * 0.6); g.gain.linearRampToValueAtTime(0.0001, at + dur); }
    s.connect(g); g.connect(d); s.start(at, off); s.stop(at + dur + 0.02);
  }
};
{ const init = Sfx.init; Sfx.init = function () { init.call(this); if (this.ctx) Samples.load(this.ctx); }; }
{
  // how loud each mix is against the made sound it replaces (measured with dev/sfxlevel.js, so the balance of the game stays as it was)
  const LV = { slash: 1.52, dagger: 0.43, rapier: 0.2, stab: 0.66, heavySwing: 1.51, lunge: 1.3, javelin: 1.42, sk_cuts: 1.29, sk_rend: 1.6, sk_counter: 1.51, sk_axCleave: 1.42, sk_axTurn: 1.43, sk_hmTurn: 1.55, sk_edge: 0.35, sk_whirl: 0.2, sk_cyclone: 0.32, sk_axe: 0.91, sk_axeFast: 0.3, sk_axeRot: 0.32, hit: 1.8, hitBlade: 1.8, hitPierce: 1.89, hitBullet: 1.84, hitBlunt: 1.81, block: 1.82, gunshot: 2.06, gunAimed: 2, gunRapid: 2.13, gunEmber: 1.79, gunHeavy: 1.83, shotgun: 1.93, slam: 1.92, sk_earth: 1.92, sk_leapHit: 1.67, sk_axFall: 1.72, sk_hmGavel: 1.85, sk_hmLand: 1.78, sk_hmQuake: 1.68, sk_hmBoom0: 1.75, sk_hmBoom1: 1.85, sk_hmBoom2: 1.95, fireball: 0.62, fireballBig: 1.25, sk_comet: 1.5, sk_emberDash: 0.35, boom: 2.3, meteor: 2.03, sk_combust: 2.3, geyser: 2.04, sk_bolt: 0.71, iceSpike: 2.24, pylonBreak: 2.3, pylonHit: 1.68, sk_orb: 0.4, sk_scream: 0.6, sk_voidBoom: 2.3, swapSteel: 0.12, dodge: 0.42, land: 0.4, potion: 0.28 };
  const put = (...a) => Samples.put(...a);
  // name: [the set it needs, how much of the made sound stays, what is added]
  const use = (name, set, keep, add) => {
    const old = SOUNDS[name], quiet = (S, d, v) => { const g = S.ctx.createGain(); g.gain.value = v; g.connect(d); g.carry = d.carry; return g; };
    SOUNDS[name] = Object.assign((S, d, t) => {
      if (!Samples.on || !Samples.bufs[set]) return old && old(S, d, t);
      const m = quiet(S, d, LV[name] || 1); if (old && keep) old(S, quiet(S, m, keep), t); add(S, m, t);
    }, old);
  };
  // ---- the air: loudest exactly when the made one was, so it still meets the blow
  use('slash', 'swing_light', 0.35, (S, d, t) => put(S, d, t, 'swing_light', { rate: 0.95, peak: 0.104 }));
  use('dagger', 'swing_light', 0.35, (S, d, t) => put(S, d, t, 'swing_light', { rate: 1.2, peak: 0.06 }));
  use('rapier', 'swing_light', 0.35, (S, d, t) => put(S, d, t, 'swing_light', { rate: 1.12, peak: 0.05 }));
  use('stab', 'swing_light', 0.4, (S, d, t) => put(S, d, t, 'swing_light', { rate: 0.86, peak: 0.095 }));
  use('heavySwing', 'swing_great', 0.3, (S, d, t) => put(S, d, t, 'swing_great', { peak: 0.184 }));
  use('lunge', 'swing_great', 0.3, (S, d, t) => put(S, d, t, 'swing_great', { rate: 1.15, peak: 0.126 }));
  use('javelin', 'swing_great', 0.3, (S, d, t) => put(S, d, t, 'swing_great', { rate: 1.2, peak: 0.1 }));
  use('sk_cuts', 'swing_great', 0.3, (S, d, t) => { const n = SOUNDS.cutN || 0; if (n === 2) put(S, d, t, 'swing_big', { rate: 1.05, peak: 0.224, len: 0.9 }); put(S, d, t, 'swing_great', { rate: [1, 1.1, 0.9][n], peak: [0.16, 0.152, 0.224][n], vol: n === 2 ? 0.7 : 1 }); });
  use('sk_rend', 'swing_great', 0.35, (S, d, t) => put(S, d, t, 'swing_great', { rate: 0.94, peak: 0.225 }));
  use('sk_counter', 'swing_big', 0.35, (S, d, t) => { put(S, d, t, 'swing_big', { peak: 0.223, len: 1 }); put(S, d, t, 'swing_great', { rate: 0.85, peak: 0.223, vol: 0.6 }); });
  use('sk_axCleave', 'swing_big', 0.35, (S, d, t) => { put(S, d, t, 'swing_big', { rate: 1.12, peak: 0.21, len: 0.8 }); put(S, d, t, 'swing_great', { rate: 0.9, peak: 0.21, vol: 0.6 }); });
  use('sk_axTurn', 'swing_great', 0.35, (S, d, t) => put(S, d, t, 'swing_great', { rate: 0.95, peak: 0.153 }));
  use('sk_hmTurn', 'swing_big', 0.35, (S, d, t) => put(S, d, t, 'swing_big', { rate: 0.95, peak: 0.27, len: 1 }));
  use('sk_edge', 'swing_light', 0.5, (S, d, t) => put(S, d, t, 'swing_light', { rate: 0.8, peak: 0.1 }));
  use('sk_whirl', 'swing_light', 0.5, (S, d, t) => put(S, d, t, 'swing_light', { rate: 1.05, peak: 0.06 }));
  use('sk_cyclone', 'swing_light', 0.5, (S, d, t) => put(S, d, t, 'swing_light', { rate: 0.85, peak: 0.08 }));
  // ---- a thrown axe turning in the air
  use('sk_axe', 'throw_axe', 0.3, (S, d, t) => put(S, d, t, 'throw_axe', { rate: 1.25 }));
  use('sk_axeFast', 'throw_axe', 0.3, (S, d, t) => put(S, d, t, 'throw_axe', { rate: 1.5 }));
  use('sk_axeRot', 'throw_axe', 0.45, (S, d, t) => put(S, d, t, 'throw_axe', { rate: 1.1 }));
  // ---- blows and shields
  use('hit', 'hit_flesh', 0.35, (S, d, t) => put(S, d, t, 'hit_flesh'));
  use('hitBlade', 'hit_flesh', 0.35, (S, d, t) => { put(S, d, t, 'hit_flesh'); put(S, d, t, 'hit_armor', { rate: 1.1, vol: 0.35 }); }); // (everyone wears some steel)
  use('hitPierce', 'hit_flesh', 0.35, (S, d, t) => put(S, d, t, 'hit_flesh', { rate: 1.16 }));
  use('hitBullet', 'hit_flesh', 0.4, (S, d, t) => put(S, d, t, 'hit_flesh', { rate: 1.08 }));
  use('hitBlunt', 'hit_armor', 0.4, (S, d, t) => { put(S, d, t, 'hit_armor', { rate: 0.86 }); put(S, d, t, 'hit_flesh', { rate: 0.85, vol: 0.6 }); });
  use('block', 'block_shield', 0.3, (S, d, t) => { put(S, d, t, 'block_shield'); put(S, d, t, 'hit_armor', { rate: 0.95, vol: 0.45 }); });
  // ---- powder
  const bang = (set, rate, sub) => (S, d, t) => { put(S, d, t, set, { rate }); S.sub(d, t, ...sub); S.far_(d, 0.35); };
  use('gunshot', 'musket', 0.35, bang('musket', 1, [0.5, 90, 34, 0.4]));
  use('gunAimed', 'musket', 0.35, bang('musket', 0.94, [0.6, 85, 32, 0.45]));
  use('gunRapid', 'musket', 0.35, bang('musket', 1.14, [0.35, 95, 38, 0.3]));
  use('gunEmber', 'musket', 0.45, (S, d, t) => { bang('musket', 0.97, [0.5, 88, 33, 0.4])(S, d, t); put(S, d, t, 'fire_cast', { rate: 1.1, vol: 0.5 }); });
  use('gunHeavy', 'musket_heavy', 0.4, bang('musket_heavy', 0.95, [0.9, 78, 26, 0.6]));
  use('shotgun', 'musket_heavy', 0.4, bang('musket_heavy', 1.18, [0.5, 90, 32, 0.4]));
  // ---- the ground
  const pound = (rate, vol, late) => (S, d, t) => { put(S, d, t + (late || 0), 'slam', { rate, vol }); S.far_(d, 0.25); };
  use('slam', 'slam', 0.35, pound(1)); use('sk_earth', 'slam', 0.4, pound(0.88)); use('sk_leapHit', 'slam', 0.5, pound(1.1)); use('sk_axFall', 'slam', 0.45, pound(1.02, 1, 0.14));
  use('sk_hmGavel', 'slam', 0.45, pound(0.82)); use('sk_hmLand', 'slam', 0.45, pound(0.92));
  for (let i = 0; i < 3; i++) use('sk_hmBoom' + i, 'slam', 0.45, pound(1.02 - i * 0.1));
  use('sk_hmQuake', 'slam', 0.5, pound(0.86));
  // ---- fire
  use('fireball', 'fire_cast', 0.3, (S, d, t) => put(S, d, t, 'fire_cast'));
  use('fireballBig', 'fire_cast', 0.35, (S, d, t) => put(S, d, t, 'fire_cast', { rate: 0.82 }));
  use('sk_comet', 'fire_cast', 0.45, (S, d, t) => put(S, d, t, 'fire_cast', { rate: 0.75 }));
  use('sk_emberDash', 'fire_cast', 0.5, (S, d, t) => put(S, d, t, 'fire_cast', { rate: 0.92 }));
  use('boom', 'fire_boom', 0.35, (S, d, t) => put(S, d, t, 'fire_boom'));
  use('meteor', 'fire_boom', 0.4, (S, d, t) => { put(S, d, t, 'fire_boom', { rate: 0.8 }); put(S, d, t, 'slam', { rate: 0.8, vol: 0.5 }); });
  use('sk_combust', 'fire_boom', 0.4, (S, d, t) => put(S, d, t, 'fire_boom', { rate: 0.94 }));
  use('geyser', 'fire_boom', 0.45, (S, d, t) => { put(S, d, t, 'fire_boom', { rate: 0.9, vol: 0.8 }); put(S, d, t, 'fire_cast', { rate: 0.8, vol: 0.8 }); });
  // ---- ice
  use('sk_bolt', 'ice_cast', 0.4, (S, d, t) => put(S, d, t, 'ice_cast'));
  use('iceSpike', 'ice_spike', 0.35, (S, d, t) => put(S, d, t, 'ice_spike'));
  use('pylonBreak', 'ice_break', 0.35, (S, d, t) => put(S, d, t, 'ice_break'));
  use('pylonHit', 'ice_break', 0.5, (S, d, t) => put(S, d, t, 'ice_break', { rate: 1.25, len: 0.3 }));
  // ---- void
  use('sk_orb', 'void_orb', 0.5, (S, d, t) => put(S, d, t, 'void_orb', { peak: 0.16 }));
  use('sk_blood', 'ghost_scream', 0.8, (S, d, t) => put(S, d, t + 0.14, 'ghost_scream', { rate: 0.52, peak: 0.3, vol: 0.55, len: 1.3 })); // (slowed to half: a throat, not a ghost)
  use('sk_scream', 'ghost_scream', 0.5, (S, d, t) => put(S, d, t, 'ghost_scream', { peak: 0.35 }));
  SOUNDS.sk_voidBoom = Object.assign((S, d, t) => SOUNDS.boom(S, d, t), SOUNDS.boom); // (the orb blown up)
  use('sk_voidBoom', 'void_boom', 0.35, (S, d, t) => { put(S, d, t, 'void_boom'); put(S, d, t, 'void_boom', { rate: 1.9, vol: 0.5 }); });
  // ---- steel, cloth and glass (real recordings)
  SOUNDS.swapSteel = Object.assign((S, d, t) => SOUNDS.swap(S, d, t), SOUNDS.swap);
  use('swapSteel', 'draw', 0.3, (S, d, t) => { put(S, d, t, 'draw', { rate: 0.85 }); put(S, d, t, 'cloth', { vol: 0.6 }); });
  use('dodge', 'cloth', 0.7, (S, d, t) => { put(S, d, t, 'cloth'); put(S, d, t + 0.12, 'armor', { vol: 0.5 }); });
  use('land', 'armor', 0.8, (S, d, t) => put(S, d, t, 'armor', { rate: 0.9, vol: 0.7 }));
  use('potion', 'bottle', 0.35, (S, d, t) => { put(S, d, t, 'bottle'); put(S, d, t + 0.22, 'gulp', { vol: 0.9 }); put(S, d, t + 0.48, 'gulp', { vol: 0.8 }); });
}
