'use strict';
// The stands of the arena (user, 2026-12-26: "cheering crowds, not too loud, but give you the immersion like a colosseum"). Sounds: SoundMaker/design_sounds12.py.
// A calm murmur never stops; an excited one comes up over it the harder the fight goes. On top of that single reactions: a cheer for a kill and at the start,
// an "ooh" for a heavy blow, a roar and applause for the end of a round, stamping when nothing happens for a while.
// It only looks at the fight (health, who is alive, the state of the round), so every screen has its own crowd and nothing is sent. Only in the arena, never in the mountains.
const Crowd = {
  empty: !/[?&]crowd\b/.test(location.search), // (user, 2026-12-31, on the abandoned hall: "you don't have to do a crowd for this")
  volume: 1, on: true, heat: 0, state: 'idle', seen: new Map(), bufs: {}, live: [], last: {}, quiet: 0,
  FILES: { calm: 1, hot: 1, cheer: 4, roar: 2, ooh: 3, clap: 1, stomp: 2 }, PRE: 0.25, LEN: { calm: 27, hot: 22 },
  LV: { calm: 0.095, hot: 0.155, cheer: 0.22, roar: 0.33, ooh: 0.17, clap: 0.2, stomp: 0.1 }, // (loudness of each; the files are all equally loud. Measured with dev/crowdlevel.code: the murmur stays below an enemy's footstep 6 m away, a cheer below any blow)
  load() {
    if (this.loading) return; this.loading = true; const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = new C(1, 1, 24000); // (half the memory: there is nothing up there in a crowd this far off)
    const all = Object.entries(this.FILES).flatMap(([n, c]) => Array.from({ length: c }, (_, i) => [n, n in this.LEN ? '' : i]));
    (async () => { for (const [n, i] of all) for (let go = 0; go < 2; go++) try { const r = await fetch(`sfx/cr_${n}${i}.mp3?v=1`); if (!r.ok) throw 0; const b = await oc.decodeAudioData(await r.arrayBuffer()); (this.bufs[n] = this.bufs[n] || []).push(b); break; } catch (e) { await new Promise(q => setTimeout(q, 900)); } })();
  },
  // all round you: both ears, and with surround speakers also from behind
  wire() {
    const S = Sfx, c = S.ctx; if (!c) return null; if (this.out && this.end === S.end) return this.out;
    if (!this.out || this.out.context !== c) { this.out = c.createGain(); this.out.gain.value = 0; this.loops = {}; this.live = []; } else this.out.disconnect();
    if (this.split) { this.split.disconnect(); this.split = null; } this.end = S.end;
    if (S.bus) { const s = this.split = c.createChannelSplitter(2); this.out.connect(s); for (const [l, r, v] of S.chans === 8 ? [[0, 1, 0.6], [4, 5, 0.6], [6, 7, 0.55]] : [[0, 1, 0.7], [4, 5, 0.7]]) for (const [q, ch] of [[0, l], [1, r]]) { const g = c.createGain(); g.gain.value = v; s.connect(g, q); g.connect(S.bus[ch]); } } else this.out.connect(S.master);
    return this.out;
  },
  loop(n) {
    const b = this.bufs[n]; if (this.loops[n] || !b) return this.loops[n]; const c = Sfx.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b[0]; s.loop = true; s.loopStart = this.PRE; s.loopEnd = this.PRE + this.LEN[n];
    g.gain.value = 0; s.connect(g); g.connect(this.out); s.start(0, this.PRE + Math.random() * this.LEN[n]); return this.loops[n] = { s, g };
  },
  hush() { for (const n in this.loops) { try { this.loops[n].s.stop(); } catch (e) { } this.loops[n].g.disconnect(); } this.loops = {}; for (const v of this.live) try { v.s.stop(); } catch (e) { } this.live = []; },
  // one reaction: vol, late (s: a crowd needs a moment to see it), rank (a stronger one takes the place of what is still going on)
  react(n, vol, late, rank) {
    const L = this.bufs[n], c = Sfx.ctx; if (!L || !this.out || c.state !== 'running') return; const t = c.currentTime; this.live = this.live.filter(v => v.end > t);
    for (const v of this.live) if (v.rank > rank) return; for (const v of this.live) if (v.rank <= rank && v.n !== 'ooh') { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(v.vol * 0.25, t + late, 0.5); }
    if (this.live.length > 3) return; let i = Math.floor(Math.random() * L.length); if (L.length > 1 && i === this.last[n]) i = (i + 1) % L.length; this.last[n] = i;
    const s = c.createBufferSource(), g = c.createGain(), k = 0.95 + Math.random() * 0.09; s.buffer = L[i]; s.playbackRate.value = k; vol *= this.LV[n] * (0.88 + Math.random() * 0.2); g.gain.value = vol; let to = g;
    if (c.createStereoPanner) { to = c.createStereoPanner(); to.pan.value = (Math.random() - 0.5) * 0.7; g.connect(to); } s.connect(g); to.connect(this.out); s.start(t + late); s.onended = () => to.disconnect();
    this.live.push({ n, s, g, vol, rank, end: t + late + L[i].duration / k }); this.quiet = 0;
  },
  // every picture. Nothing here may touch the fight itself
  update(dt) {
    const S = Sfx, st = G.state, here = this.on && this.volume > 0 && G.map && G.map.id === 'temple' && !this.empty && st !== 'menu' && G.fighters.length > 1;
    if (!S.ctx) return; if (!here) { if (this.out && this.k > 0) { this.k = Math.max(0, this.k - dt / 0.8); this.out.gain.value = this.k * this.k * this.volume; if (!this.k) this.hush(); } this.was = st; this.seen.clear(); this.heat = 0; return; }
    this.load(); if (!this.wire()) return; if (S.ctx.state !== 'running') return;
    const over = st === 'matchEnd'; this.overT = over ? (this.overT || 0) + dt : 0; this.k = clamp((this.k || 0) + (this.overT > 4 ? -dt / 3 : dt / 1.6), 0, 1); this.out.gain.value = this.k * this.k * this.volume * (1 - 0.8 * (typeof Movie === 'undefined' ? 0 : Movie.dipK)); // (once the numbers are up and the music starts, the stands empty)
    const calm = this.loop('calm'), hot = this.loop('hot'), fight = st === 'fight' && !G.practice; let low = 0, hit = 0, fell = null;
    if (fight) for (const f of G.fighters) {
      if (f.gone || f.isDummy) continue; let q = this.seen.get(f.id); if (!q || q.r !== G.round) { q = { hp: f.hp, a: f.alive, r: G.round, sum: 0 }; this.seen.set(f.id, q); }
      const d = Math.max(0, q.hp - f.hp) / f.maxHp; q.hp = f.hp; q.sum = q.sum * Math.exp(-dt / 0.35) + d; this.heat += d * (G.fighters.length > 2 ? 0.5 : 0.8); if (q.sum > hit) hit = q.sum; if (f.alive && f.hp < f.maxHp * 0.28) low = 1;
      if (q.a && !f.alive) fell = f; q.a = f.alive;
    }
    this.heat = clamp(this.heat - dt * (0.05 + this.heat * 0.09), low ? 0.55 : 0, 1); this.quiet += dt; this.gap = Math.max(0, (this.gap || 0) - dt);
    const h = this._h = lerp(this._h || 0, st === 'roundEnd' || over ? 0.8 : fight ? this.heat : 0.12, 1 - Math.exp(-dt * 0.9)), sw = 0.88 + 0.12 * Math.sin(G.time * 0.31) * Math.sin(G.time * 0.13 + 1), pr = G.practice ? 0.6 : 1; // (it swells and sinks slowly)
    if (calm) calm.g.gain.value = this.LV.calm * sw * pr * (1 - 0.3 * h); if (hot) hot.g.gain.value = this.LV.hot * h * sw * pr;
    if (G.practice) { this.was = st; return; }
    if (st !== this.was) {
      if (st === 'fight' && this.was === 'countdown') { this.react('cheer', 0.9, 0.05, 2); this.gap = 3; }
      if (st === 'roundEnd') { this.react('roar', 1, 0.15, 4); this.ended = 1.8; }
      this.was = st;
    }
    if (this.ended > 0 && (this.ended -= dt) <= 0) this.react('clap', G.scores.some(s => s >= G.WIN_ROUNDS) ? 1 : 0.7, 0, 4);
    if (fell && st === 'fight') { this.react('cheer', 1.1, 0.12, 3); this.gap = 2.5; this.heat = Math.min(1, this.heat + 0.3); }
    else if (hit > 0.17 && !this.gap) { this.react(hit > 0.27 && Math.random() < 0.6 ? 'cheer' : 'ooh', clamp(0.55 + hit * 1.6, 0.6, 1), 0.14, 1); this.gap = 3.5 + Math.random() * 3; for (const q of this.seen.values()) q.sum = 0; }
    else if (fight && this.quiet > 13 && this.heat < 0.3 && !low) { this.react('stomp', 1, 0, 0); this.gap = 1; this.quiet = -14; }
  }
};
