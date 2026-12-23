'use strict';
// The heavy sounds. Every big one is built the same way: a hard crack, a thick body driven like a loud amplifier, a punch,
// a drop of sub bass under it, and then the room: S.far_ sends it into the hall (temple = deep stone cave, battlefield = echoes that roll back from far away).
{
  const rr = (a, b) => a + Math.random() * (b - a), vary = () => rr(0.94, 1.06); // (never twice exactly the same)
  const N = (S, d, t, dur, f0, f1, vol, attack, q, type) => S.nz(d, t, dur, { f0, f1, vol, attack: attack ?? 0.002, q: q ?? 1, type: type || 'bandpass' });
  const O = (S, d, t, dur, f0, f1, vol, type, attack, lp) => S.osc(d, t, dur, { f0, f1, vol, type: type || 'sine', attack: attack ?? 0.003, lp });
  const rubble = (S, d, t, n, span, vol) => { for (let i = 0; i < n; i++) { const f = rr(260, 1300), q = t + Math.pow(Math.random(), 1.4) * span; N(S, d, q, rr(0.03, 0.09), f, f * 0.5, vol * rr(0.4, 1), 0.001, 1.6); } };

  // ---- blades: SWOOOSH. air = how big, k = pitch (1 = great sword; smaller weapons higher), at = when it is loudest (it meets the blow)
  const swoosh = (S, d, t, dur, k, vol, at) => {
    const p = vary(), h = S.hot(d, 0.85, 1); k *= p; at = at ?? 0.42;
    S.whoosh(h, t, dur, 95 * k, 420 * k, vol * 1.5, 0.8, at);         // the weight of it
    S.whoosh(h, t, dur * 0.95, 260 * k, 1500 * k, vol * 1.05, 0.9, at); // the body of air
    S.whoosh(d, t + dur * 0.06, dur * 0.8, 1300 * k, 5200 * k, vol * 0.34, 1.3, at); // the edge
    if (k < 1.3) { S.whoosh(h, t, dur, 48 * k, 150 * k, vol * 2.4, 0.7, at); O(S, h, t + dur * at * 0.45, dur * 0.75, 92 * k, 44 * k, vol * 0.62, 'sine', dur * at * 0.5); } // the big ones push the air: felt more than heard
    S.far_(d, 0.3 * vol);
  };
  // ---- blows into bodies
  const smash = (S, d, t, f, vol, edge) => {
    const p = vary(), h = S.hot(d, 1.3, vol); f *= p;
    N(S, h, t, 0.1, 2600 * edge, 320, 0.85, 0.0012, 0.7); N(S, h, t, 0.16, 760, 130, 0.9, 0.0015, 0.8, 'lowpass'); O(S, h, t, 0.16, f * 2.4, f * 0.75, 0.9, 'sine', 0.0012);
    S.sub(d, t, 0.26, f * 1.15, f * 0.45, vol * 0.75); if (edge > 1) N(S, d, t, 0.035, 4600, 2400, vol * 0.45, 0.0008, 1); S.far_(d, 0.16 * vol);
  };
  // ---- something enormous hits the ground: BOOM
  const quake = (S, d, t, f, vol, len) => {
    const p = vary(), h = S.hot(d, 1.6, vol); f *= p; len = len || 0.7;
    N(S, h, t, 0.05, 3200, 700, 0.9, 0.0008, 0.6); N(S, h, t, 0.3 * len + 0.1, 1100, 90, 1.1, 0.002, 0.7, 'lowpass'); O(S, h, t, 0.26, f * 3, f * 0.8, 1.1, 'sine', 0.0015);
    S.sub(d, t, len, f * 1.25, Math.max(25, f * 0.42), vol * 1.15); N(S, d, t + 0.04, len, 240, 55, vol * 0.75, 0.03, 0.8, 'lowpass'); rubble(S, d, t + 0.07, Math.round(9 * len + 4), 0.55 * len + 0.2, vol * 0.2); S.far_(d, 0.75 * vol);
  };
  // ---- black powder: BAH!
  const cannon = (S, d, t, o) => {
    const p = vary() * (o.k || 1), h = S.hot(d, 2.2, 1.05), v = o.v || 1, len = o.len || 1;
    N(S, d, t, 0.014, 3200, undefined, 2.4 * v, 0.0004, 0.7, 'highpass');                                     // the crack
    N(S, h, t, 0.07, 3600 * p, 900 * p, 1.6 * v, 0.0006, 0.5); N(S, h, t, 0.19 * len, 2100 * p, 230 * p, 1.7 * v, 0.001, 0.6, 'lowpass'); // the blast
    N(S, h, t + 0.004, 0.15 * len, 760 * p, 330 * p, 1.2 * v, 0.003, 1.1);                                       // "ah": the throat of the barrel
    O(S, h, t, 0.2 * len, 230 * p, 48 * p, 1.5 * v, 'sine', 0.0012);                                           // the punch
    S.sub(d, t, 0.62 * len, 78 * p, 29, 1.35 * v);                                                            // the bass
    N(S, d, t + 0.02, 0.85 * len, 950, 95, 0.75 * v, 0.012, 0.6, 'lowpass');                                   // smoke and air rolling out
    S.far_(d, 1.25 * v * len);
  };

  Object.assign(SOUNDS, {
    // blades
    slash: (S, d, t) => swoosh(S, d, t, 0.26, 1.75, 0.8, 0.4),
    heavySwing: (S, d, t) => swoosh(S, d, t, 0.46, 0.92, 1.1, 0.4),
    stab: (S, d, t) => { const k = vary(); S.whoosh(d, t, 0.19, 420 * k, 3000 * k, 1.0, 1.2, 0.5); S.whoosh(d, t, 0.17, 170 * k, 620 * k, 0.9, 0.9, 0.5); },
    dagger: (S, d, t) => { const k = vary(); S.whoosh(d, t, 0.15, 620 * k, 3400 * k, 0.62, 1.4, 0.4); S.whoosh(d, t, 0.15, 190 * k, 700 * k, 0.65, 0.9, 0.4); },
    javelin: (S, d, t) => { swoosh(S, d, t, 0.4, 1.35, 0.8, 0.25); },
    cyclone: (S, d, t) => { swoosh(S, d, t, 0.34, 1.15, 0.9, 0.4); swoosh(S, d, t + 0.12, 0.3, 1.35, 0.6, 0.4); },
    lunge: (S, d, t) => swoosh(S, d, t, 0.36, 1.4, 0.8, 0.35),
    // blows
    hit: (S, d, t) => smash(S, d, t, 85, 0.85, 1), hitBlade: (S, d, t) => smash(S, d, t, 82, 0.95, 1.5), hitPierce: (S, d, t) => smash(S, d, t, 105, 0.85, 1.3), hitBlunt: (S, d, t) => { smash(S, d, t, 62, 1.15, 0.8); },
    hitBullet: (S, d, t) => smash(S, d, t, 95, 1.0, 1.2), hitMagic: (S, d, t) => { smash(S, d, t, 76, 0.75, 0.8); N(S, d, t, 0.26, 1500, 320, 0.4, 0.006, 0.8); },
    // steel on steel: a clang with a body, not a bell
    block: (S, d, t) => { const k = vary(), h = S.hot(d, 1.2, 0.8); N(S, h, t, 0.05, 3400, 1500, 0.9, 0.0008, 0.8); for (const [f, v] of [[212, 0.5], [331, 0.42], [497, 0.3], [823, 0.16]]) O(S, h, t, 0.3, f * k, f * k * 0.97, v, 'triangle', 0.001); O(S, h, t, 0.13, 190, 70, 0.8); S.sub(d, t, 0.2, 90, 42, 0.5); S.far_(d, 0.3); },
    guardBreak: (S, d, t) => { SOUNDS.block(S, d, t); quake(S, d, t + 0.02, 66, 0.9, 0.7); },
    parry: (S, d, t) => { SOUNDS.block(S, d, t); for (const [f, v] of [[660, 0.16], [668, 0.13], [1590, 0.07]]) O(S, d, t, 0.7, f, f * 0.99, v, 'sine', 0.001); S.far_(d, 0.5); },
    stun: (S, d, t) => { O(S, d, t, 0.42, 210, 62, 0.7, 'triangle', 0.01, 700); S.whoosh(d, t, 0.4, 900, 220, 0.4, 2, 0.15); },
    slam: (S, d, t) => quake(S, d, t, 58, 1.15, 0.8),
    boom: (S, d, t) => { quake(S, d, t, 60, 1.2, 1.0); N(S, d, t, 0.5, 1700, 240, 0.6, 0.006, 0.6); },
    meteor: (S, d, t) => { quake(S, d, t, 46, 1.4, 1.6); N(S, d, t, 1.1, 1500, 120, 0.8, 0.01, 0.6, 'lowpass'); },
    fireballBig: (S, d, t) => { S.whoosh(d, t, 0.75, 130, 900, 1.4, 0.8, 0.3); S.sub(d, t, 0.5, 90, 40, 0.7); S.far_(d, 0.3); },
    fireball: (S, d, t) => { S.whoosh(d, t, 0.5, 190, 1300, 1.1, 0.8, 0.28); O(S, d, t, 0.22, 140, 60, 0.5); },
    // powder
    gunshot: (S, d, t) => cannon(S, d, t, {}),
    gunAimed: (S, d, t) => cannon(S, d, t, { len: 1.25, v: 1.08, k: 0.95 }),
    gunHeavy: (S, d, t) => { cannon(S, d, t, { len: 1.5, v: 1.2, k: 0.8 }); S.sub(d, t + 0.03, 0.9, 52, 24, 1.0); },
    gunRapid: (S, d, t) => { cannon(S, d, t, { len: 0.7, v: 0.92, k: 1.12 }); O(S, d, t + 0.13, 0.03, 900, 500, 0.16, 'square', 0.001, 2500); },
    gunEmber: (S, d, t) => { cannon(S, d, t, {}); S.whoosh(d, t + 0.02, 0.7, 500, 2400, 0.7, 0.7, 0.15); rubble(S, d, t + 0.05, 10, 0.5, 0.25); },
    shotgun: (S, d, t) => { cannon(S, d, t, { len: 1.35, v: 1.15, k: 0.86 }); N(S, d, t + 0.01, 0.3, 1500, 300, 0.9, 0.004, 0.5); },
    // the ramrod and the lock: iron and wood, lower than before
    reloading: (S, d, t) => {
      N(S, d, t, 0.05, 1900, 900, 0.6, 0.001, 1.4); O(S, d, t, 0.06, 230, 120, 0.4);
      for (const [k, v] of [[0.2, 0.32], [0.4, 0.4]]) { N(S, d, t + k, 0.14, 700, 1500, v, 0.05, 1.6); O(S, d, t + k + 0.12, 0.07, 170, 85, 0.5, 'sine', 0.002); N(S, d, t + k + 0.12, 0.05, 900, 400, 0.3, 0.001, 1); }
      N(S, d, t + 0.77, 0.045, 2300, 1000, 0.8, 0.0008, 1.2); O(S, d, t + 0.77, 0.07, 300, 130, 0.5, 'triangle', 0.001);
    },
    trapSnap: (S, d, t) => { SOUNDS.block(S, d, t); smash(S, d, t, 70, 0.9, 1.4); },
    // ---- great sword ----
    sk_cuts: (S, d, t) => { const now = d.context.currentTime, n = SOUNDS.cutN = t - (SOUNDS.cutT || -9) < 0.75 && t >= (SOUNDS.cutT || -9) ? Math.min(2, (SOUNDS.cutN || 0) + 1) : 0; SOUNDS.cutT = t; swoosh(S, d, t, [0.4, 0.38, 0.56][n], [0.95, 1.1, 0.72][n], [1.1, 1.1, 1.45][n], 0.4); },
    sk_rend: (S, d, t) => { swoosh(S, d, t, 0.5, 0.95, 1.3, 0.45); S.whoosh(d, t, 0.45, 400, 2800, 0.6, 1.6, 0.7); },
    sk_reap: (S, d, t) => { for (let i = 0; i < 4; i++) swoosh(S, d, t + i * 0.1, 0.26, 0.85 + i * 0.09, 0.85, 0.45); O(S, d, t, 0.5, 58, 95, 0.4, 'sawtooth', 0.1, 260); },
    sk_guard: (S, d, t) => { SOUNDS.block(S, d, t); quake(S, d, t, 62, 0.6, 0.5); O(S, d, t + 0.03, 1.0, 73, 73, 0.34, 'sawtooth', 0.12, 300); O(S, d, t + 0.03, 1.0, 110, 110, 0.2, 'sawtooth', 0.12, 420); S.far_(d, 0.3); },
    sk_counter: (S, d, t) => { swoosh(S, d, t, 0.62, 0.7, 1.6, 0.36); S.sub(d, t + 0.1, 0.5, 80, 32, 0.9); S.far_(d, 0.4); },
    sk_earth: (S, d, t) => quake(S, d, t, 50, 1.4, 1.3),
    // ---- great axe and hammer ----
    sk_axCleave: (S, d, t) => swoosh(S, d, t, 0.5, 0.8, 1.35, 0.42), sk_axTurn: (S, d, t) => swoosh(S, d, t, 0.34, rr(0.8, 1.05), 1.15, 0.45),
    sk_axFall: (S, d, t) => { S.whoosh(d, t, 0.2, 200, 1500, 1.2, 0.8, 0.8); quake(S, d, t + 0.14, 54, 1.3, 1.0); },
    sk_hmTurn: (S, d, t) => swoosh(S, d, t, 0.6, 0.62, 1.4, 0.45),
    sk_hmGavel: (S, d, t) => { quake(S, d, t, 44, 1.5, 1.4); SOUNDS.block(S, d, t); }, sk_hmLand: (S, d, t) => { quake(S, d, t, 50, 1.4, 1.1); quake(S, d, t + 0.1, 40, 0.6, 0.6); },
    sk_hmQuake: (S, d, t) => { for (let i = 0; i < 3; i++) quake(S, d, t + i * 0.15, 54 - i * 7, 1.35 - i * 0.25, 1.1); },
    sk_hmBreak: (S, d, t) => { swoosh(S, d, t, 0.4, 0.75, 1.1, 0.4); smash(S, d, t + 0.16, 58, 1.2, 1.1); rubble(S, d, t + 0.17, 9, 0.3, 0.3); },
    // ---- shield ----
    sk_gong: (S, d, t) => { SOUNDS.block(S, d, t); quake(S, d, t, 60, 1.1, 0.8); for (const [f, v] of [[98, 0.4], [147, 0.25], [221, 0.16]]) O(S, d, t, 1.2, f, f * 0.98, v, 'triangle', 0.003); },
    sk_leapHit: (S, d, t) => { quake(S, d, t, 56, 1.2, 0.8); SOUNDS.block(S, d, t); },
    // ---- fire ----
    sk_comet: (S, d, t) => { S.whoosh(d, t, 0.9, 140, 1500, 1.5, 0.7, 0.16); S.sub(d, t, 0.7, 95, 34, 1.0); rubble(S, d, t + 0.05, 8, 0.6, 0.2); S.far_(d, 0.5); },
    sk_combust: (S, d, t) => { quake(S, d, t, 48, 1.4, 1.2); S.whoosh(d, t, 0.8, 200, 2200, 1.1, 0.7, 0.15); },
    geyser: (S, d, t) => { S.whoosh(d, t, 1.0, 110, 1700, 1.6, 0.7, 0.25); quake(S, d, t, 48, 1.1, 1.1); },
    // ---- ice ----
    iceSpike: (S, d, t) => { quake(S, d, t, 48, 1.35, 1.0); const h = S.hot(d, 1.2, 0.8); for (let i = 0; i < 9; i++) N(S, h, t + 0.01 + i * rr(0.012, 0.03), rr(0.03, 0.09), rr(1500, 4200), 700, 0.85, 0.0008, 1.6); S.whoosh(d, t, 0.35, 240, 2300, 0.9, 0.9, 0.3); },
    iceDig: (S, d, t) => { const k = vary(), h = S.hot(d, 1.1, 0.55); N(S, h, t, 0.16, 520 * k, 170 * k, 1.0, 0.004, 0.9); for (let i = 0; i < 3; i++) N(S, h, t + rr(0, 0.12), 0.04, rr(1100, 2400), 600, 0.7, 0.001, 1.8); O(S, d, t, 0.16, 74 * k, 42, 0.5); },
    hailFall: (S, d, t) => { for (let i = 0; i < 4; i++) { const q = t + i * 0.07 + rr(0, 0.04), k = rr(0.8, 1.3); N(S, d, q, 0.09, 1900 * k, 600 * k, 0.75, 0.001, 1.1); N(S, d, q, 0.03, 4200 * k, 2200 * k, 0.4, 0.0008, 1.5); O(S, d, q, 0.07, 200 * k, 90, 0.3); } S.whoosh(d, t, 0.36, 300, 900, 0.35, 0.8, 0.5); S.far_(d, 0.12); },
    pylonBreak: (S, d, t) => { quake(S, d, t, 60, 1.1, 0.8); const h = S.hot(d, 1.2, 0.9); for (let i = 0; i < 16; i++) N(S, h, t + Math.pow(Math.random(), 1.6) * 0.5, rr(0.03, 0.1), rr(1200, 4600), 600, 0.8, 0.0008, 1.6); },
    pylonHit: (S, d, t) => { smash(S, d, t, 78, 0.85, 1.5); for (let i = 0; i < 4; i++) N(S, d, t + i * 0.02, 0.06, rr(1600, 3600), 800, 0.6, 0.0008, 1.8); },
    // a body goes down
    death: (S, d, t) => { const h = S.hot(d, 0.9, 0.6); O(S, h, t, 0.7, 150, 62, 0.7, 'sawtooth', 0.02, 620); N(S, h, t, 0.5, 700, 260, 0.4, 0.03, 2); smash(S, d, t + 0.42, 58, 0.9, 0.6); }
  });
  // blows and clangs stay under the guns and the big slams, so those still stand out
  for (const [k, g] of [['hit', 0.55], ['hitBlade', 0.6], ['hitPierce', 0.55], ['hitBlunt', 0.7], ['hitBullet', 0.6], ['hitMagic', 0.5], ['block', 0.6], ['parry', 0.7], ['stab', 1.5], ['iceDig', 1.3], ['death', 0.8]]) SOUNDS[k].gain = g;
  // louder things carry further
  for (const [k, ref] of [['gunshot', 7], ['gunAimed', 7], ['gunHeavy', 8], ['gunRapid', 6], ['gunEmber', 7], ['shotgun', 7], ['boom', 5], ['meteor', 7], ['slam', 4.5], ['sk_earth', 5], ['sk_hmGavel', 5], ['sk_hmQuake', 5], ['sk_hmLand', 5], ['sk_combust', 5], ['geyser', 5], ['iceSpike', 5], ['pylonBreak', 4]]) SOUNDS[k].ref = ref;
}

// The room answers differently in each place. Temple: a deep stone cave (close walls answer first, then a long dark tail).
// Battlefield: open air; almost no tail, but single echoes that come back late from the walls and hills, each one duller.
Sfx.setRoom = function (id) {
  this.roomId = id; if (!this.ctx) return; const c = this.ctx, sr = c.sampleRate, war = id !== 'temple', R = this._rooms || (this._rooms = {});
  if (!R[id]) {
    const mk = (sec, taps, tail, pow, dark) => {
      const n = Math.floor(sr * sec), ir = c.createBuffer(2, n, sr);
      for (let ch = 0; ch < 2; ch++) {
        const x = ir.getChannelData(ch); let y = 0; for (let i = Math.floor(sr * 0.03); i < n; i++) { const u = i / n; y += ((Math.random() * 2 - 1) - y) * (dark[0] * Math.pow(1 - u, 2) + dark[1]); x[i] = y * tail * Math.exp(-pow * u) * (1 - u) * Math.min(1, (i / sr - 0.03) / 0.05); }
        for (const [ms, v, w, soft] of taps) { const at = Math.floor(sr * (ms + (ch ? w : -w)) / 1000), len = Math.floor(sr * soft); let z = 0; for (let i = 0; i < len && at + i < n; i++) { z += ((Math.random() * 2 - 1) - z) * 0.3; x[at + i] += z * v * Math.pow(1 - i / len, 1.5); } }
      }
      return ir;
    };
    R[id] = war ? [mk(0.7, [[38, 0.7, 5, 0.02]], 0.35, 6, [0.28, 0.05]), mk(3.2, [[165, 1.0, 14, 0.06], [330, 0.75, -26, 0.09], [540, 0.55, 34, 0.13], [830, 0.4, -40, 0.18], [1250, 0.26, 55, 0.26], [1800, 0.16, -60, 0.35]], 0.12, 5, [0.3, 0.05])]
      : [mk(1.9, [[23, 0.8, 4, 0.012], [41, 0.6, -6, 0.015]], 0.7, 6, [0.32, 0.06]), mk(4.2, [[58, 0.9, 7, 0.03], [97, 0.8, -11, 0.035], [151, 0.65, 15, 0.045], [236, 0.5, -19, 0.06], [390, 0.4, 24, 0.09], [610, 0.28, -30, 0.13]], 0.5, 6.5, [0.42, 0.06])];
  }
  this.rooms = R[id]; this.build(); if (typeof Music !== 'undefined' && Music.rewire) Music.rewire();
};
{ const init = Sfx.init; Sfx.init = function () { const had = this.ctx; init.call(this); if (!had && this.ctx && this.setRoom) this.setRoom(this.roomId || 'temple'); }; }

// The speaker test: a drum walks once round you and names each place
Sfx.testRound = function (say) {
  this.init(); if (!this.ctx) return; const H = this.head || { x: 0, y: 1.6, z: 0, fx: 0, fz: 1 }, names = ['front', 'front right', 'right', 'behind right', 'behind', 'behind left', 'left', 'front left'];
  names.forEach((n, i) => setTimeout(() => { const a = i / 8 * TAU, rx = -H.fz, rz = H.fx, p = { x: H.x + (H.fx * Math.cos(a) + rx * Math.sin(a)) * 3, y: H.y - 1.2, z: H.z + (H.fz * Math.cos(a) + rz * Math.sin(a)) * 3 }; say(n); const w = this.walls; this.walls = false; const d = this.out(p, 0.8, 0.2, 3), t = this.ctx.currentTime + 0.01; SOUNDS.hitBlunt(this, d, t); this.nz(d, t, 0.2, { f0: 1800, f1: 900, q: 1, vol: 0.5 }); this.walls = w; if (i === 7) setTimeout(() => say(''), 600); }, i * 650));
};
