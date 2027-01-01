'use strict';
// Sound: effects are synthesized live with WebAudio; js/samples.js lays the recordings in sfx/ over some of them.
// Placement: the ears are at your fighter's head and turn with the camera, so left is left and behind is behind.
//   headphones (2 channels): an HRTF panner for each sound;  5.1 / 7.1: every sound is spread over the two nearest speakers of the real set
//   sounds follow whoever makes them, get duller with distance, and dull and quieter when a wall is in between.
// Power: big sounds are layered (crack, body, punch, sub bass, a long tail in the hall) and driven a little, so the bass is felt on small speakers too.
const RING = { // the speakers round you: channel number and direction (degrees, right = +)
  6: [[2, 0], [1, 30], [5, 110], [4, -110], [0, -30]],
  8: [[2, 0], [1, 30], [5, 90], [7, 150], [6, -150], [4, -90], [0, -30]]
};
const DRIVE = (() => { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 3; c[i] = Math.tanh(x); } return c; })();
const CLIP = (() => { const c = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); } return c; })(); // clean up to 0.7, then it rounds off instead of cracking
const Sfx = {
  ctx: null, master: null, wet: null, noiseBuf: null, last: {}, voices: 0, volume: 0.8, spk: 'auto', chans: 2, live: [], head: null,
  init() {
    this.bindFocus();
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden && document.hasFocus()) this.ctx.resume(); return; }
    try {
      // always 48 kHz: a PC or receiver set to 192 kHz means four times the work, the sound can't keep up and comes out rumbling and torn
      const AC = window.AudioContext || window.webkitAudioContext; let c; try { c = new AC({ sampleRate: 48000 }); } catch (e) { c = new AC(); } this.ctx = c;
      // white noise source buffer
      const len = c.sampleRate * 2; const b = c.createBuffer(1, len, c.sampleRate); const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
      // two rooms (generated): the short stone echo for everything, and a big dark hall behind the big sounds
      const room = (sec, pow, early, dark) => {
        const n = Math.floor(c.sampleRate * sec), ir = c.createBuffer(2, n, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const u = i / n, k = dark ? 0.5 * Math.pow(1 - u, 2) + 0.035 : 0.3 * Math.pow(1 - u, 2) + 0.06; y += ((Math.random() * 2 - 1) - y) * k; x[i] = y * Math.pow(1 - u, pow) * (i < c.sampleRate * early ? 0.3 : 1); } }
        return ir;
      };
      this.rooms = [room(1.6, 3.2, 0.02, false), room(2.8, 2.6, 0.035, true)];
      this.build();
    } catch (e) { this.ctx = null; }
  },
  // the way from the sounds to the speakers (made again when the speaker setting changes)
  build() {
    const c = this.ctx, max = c.destination.maxChannelCount || 2, want = this.spk === '71' ? 8 : this.spk === '51' ? 6 : this.spk === 'auto' ? (max >= 8 ? 8 : max >= 6 ? 6 : 2) : 2;
    const n = this.chans = max >= want ? want : 2; if (this.end) this.end.disconnect(); this.live = []; this.lows = [];
    try { c.destination.channelCount = Math.max(2, n); c.destination.channelInterpretation = n > 2 ? 'discrete' : 'speakers'; } catch (e) { }
    const G = (v) => { const g = c.createGain(); g.gain.value = v; return g; };
    const strong = () => { const k = c.createDynamicsCompressor(); k.threshold.value = -9; k.knee.value = 6; k.ratio.value = 5; k.attack.value = 0.006; k.release.value = 0.16; k.channelCount = 2; k.channelCountMode = 'explicit'; const w = c.createWaveShaper(); w.curve = CLIP; const pre = G(0.5); k.connect(pre); pre.connect(w); const eq = (type, f, gain, q) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = gain; if (q) b.Q.value = q; return b; }, lo = eq('lowshelf', 120, -5 + this.bass), mud = eq('peaking', 210, -2.5, 0.8), bite = eq('peaking', 3300, -2, 0.8), air = eq('highshelf', 4500, -4.5); this.lows.push([lo, -5]); lo.connect(mud); mud.connect(bite); bite.connect(air); air.connect(k); /* (the tone of the whole game: light clean bass, clear middle, a top that falls away smoothly) */ return [lo, w]; }; // (lets the first crack through, then holds it)
    this.master = G(this.volume); this.wet = G(0.16); this.hall = G(0.2); const echo = G(1);
    [this.wet, this.hall].forEach((w, i) => { const v = c.createConvolver(); v.buffer = this.rooms[i]; w.connect(v); v.connect(echo); });
    if (n === 2) { const [k, w] = strong(); this.master.connect(k); echo.connect(this.master); w.connect(c.destination); this.end = w; this.bus = null; this.lfe = null; this.music = G(1); this.musicLow().connect(c.destination); return; }
    // surround: one input for each speaker, held in pairs, then all into one cable
    const out = this.end = c.createChannelMerger(n); out.connect(c.destination); this.bus = [];
    for (let p = 0; p < n; p += 2) { const m = c.createChannelMerger(2), [k, w] = strong(), sp = c.createChannelSplitter(2); m.connect(k); w.connect(sp); for (const q of [0, 1]) { const g = this.bus[p + q] = G(this.volume); g.connect(m, 0, q); sp.connect(out, q, p + q); } }
    const pair = (from, chL, chR, v, late) => { const s = c.createChannelSplitter(2), g = G(v); g.channelCount = 2; g.channelCountMode = 'explicit'; from.connect(g); let x = g; if (late) { x = c.createDelay(0.1); x.delayTime.value = late; g.connect(x); } x.connect(s); s.connect(this.bus[chL], 0); s.connect(this.bus[chR], 1); };
    pair(this.master, 0, 1, 1); this.master.gain.value = 1; // (interface sounds: the front pair; the volume sits in the speaker inputs)
    pair(echo, 0, 1, 0.8); pair(echo, 4, 5, 0.75, 0.017); if (n === 8) pair(echo, 6, 7, 0.7, 0.029); // the room answers from all round
    this.lfe = c.createBiquadFilter(); this.lfe.type = 'lowpass'; this.lfe.frequency.value = 95; this.lfe.connect(this.bus[3]);
    this.music = G(1); { const s = c.createChannelSplitter(2); this.music.channelCount = 2; this.music.channelCountMode = 'explicit'; this.musicLow().connect(s); s.connect(out, 0, 0); s.connect(out, 1, 1); for (const [a, b] of n === 8 ? [[4, 5], [6, 7]] : [[4, 5]]) { const l = G(0.3), r = G(0.3); s.connect(l, 0); s.connect(r, 1); l.connect(out, 0, a); r.connect(out, 0, b); } }
    this.setVolume(this.volume);
  },
  setSpeakers(m) { this.spk = m; if (this.ctx) { this.build(); if (typeof Music !== 'undefined' && Music.rewire) Music.rewire(); } },
  // the game is muted while it isn't on screen (alt-tab, other tab, minimized)
  bindFocus() {
    if (this._bound) return; this._bound = true;
    const upd = () => { if (!this.ctx) return; if (document.hidden || !document.hasFocus()) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {}); };
    document.addEventListener('visibilitychange', upd); window.addEventListener('blur', upd); window.addEventListener('focus', upd);
  },
  // the bass slider (user, 2026-12-30: "add a bass slider ... that way u can adjust it for late night"): dB more or less below about 120 Hz, for everything: effects, crowd, music, the bass speaker
  bass: 0,
  musicLow() { const f = this.ctx.createBiquadFilter(); f.type = 'lowshelf'; f.frequency.value = 120; f.gain.value = this.bass; this.lows.push([f, 0]); this.music.connect(f); return f; },
  setBass(v) { this.bass = v; if (this.ctx && this.lows) for (const [f, d] of this.lows) f.gain.setTargetAtTime(d + v, this.ctx.currentTime, 0.03); },
  setVolume(v) { this.volume = v; if (this.bus) for (const g of this.bus) g.gain.value = v; else if (this.master) this.master.gain.value = v; },
  // The ears: at `at` (your fighter's head; the camera if there is nobody), facing where the camera faces
  listen(cam, at) {
    if (!this.ctx) return;
    const L = this.ctx.listener, p = at || cam.position, f = new THREE.Vector3(), t = this.ctx.currentTime; cam.getWorldDirection(f);
    const H = this.head || (this.head = { x: 0, y: 0, z: 0, fx: 0, fz: 1 }); H.x = p.x; H.y = p.y; H.z = p.z; { const l = Math.hypot(f.x, f.z) || 1; H.fx = f.x / l; H.fz = f.z / l; }
    if (L.positionX) {
      L.positionX.setValueAtTime(p.x, t); L.positionY.setValueAtTime(p.y, t); L.positionZ.setValueAtTime(p.z, t);
      L.forwardX.setValueAtTime(f.x, t); L.forwardY.setValueAtTime(f.y, t); L.forwardZ.setValueAtTime(f.z, t);
      L.upX.setValueAtTime(0, t); L.upY.setValueAtTime(1, t); L.upZ.setValueAtTime(0, t);
    } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
    // sounds that are still ringing stay with whoever makes them, and turn round you as you turn
    for (let i = this.live.length - 1; i >= 0; i--) {
      const v = this.live[i]; if (t > v.end) { this.live.splice(i, 1); continue; }
      if (v.sp) this.spread(v, t); else if (v.p.positionX) { v.k.gain.setTargetAtTime(this.dist(this.bearing(v.pos)[0], v.ref, v.move), t, 0.025); v.p.positionX.setTargetAtTime(v.pos.x, t, 0.02); v.p.positionY.setTargetAtTime(v.pos.y + 1.2, t, 0.02); v.p.positionZ.setTargetAtTime(v.pos.z, t, 0.02); }
    }
  },
  // where a place is from your ears: metres, and degrees (0 = straight ahead, + = right, 180 = behind)
  bearing(pos) { const H = this.head || { x: 0, y: 1.2, z: 0, fx: 0, fz: -1 }, x = pos.x - H.x, y = pos.y + 1.2 - H.y, z = pos.z - H.z; return [Math.hypot(x, y, z), Math.atan2(-x * H.fz + z * H.fx, x * H.fx + z * H.fz) * 180 / Math.PI]; },
  // How much of a sound reaches you (user: louder when closer): full within 2 m, then falling all the way. ref = how far it carries (a sword 3, a gun 11).
  // At 5 / 10 / 20 m a sword is at 43 / 22 / 10 %, a gun at 74 / 51 / 31 %. move = steps, gear, rolls: gone at 18 m
  dist(d, ref, move) { const e = Math.max(0, d - 2), end = move ? 18 : ref * 13, f = clamp(1 - (d / end) ** 2, 0, 1); return f / (1 + (move ? 1.7 : 1.3) * e / ref); },
  // your own body is the quietest: you hear it all the time
  cue(def, vol, pos) {
    let v = (vol ?? 1) * (def.gain || 1); const H = this.head; if (def.move && pos && H && Math.hypot(pos.x - H.x, pos.z - H.z) < 0.5) v *= def.step ? 0.5 : 0.7;
    return this.out(pos, v, def.reverb, def.ref, def.move);
  },
  // surround: share one sound between the two speakers on either side of its direction (very close: from everywhere a bit)
  spread(v, t) {
    const [d, az] = this.bearing(v.pos), R = RING[this.chans], N = R.length, near = clamp(1.25 - d / 1.6, 0, 1), k = this.dist(d, v.ref, v.move), g = new Array(N).fill(near * near * 0.4);
    for (let i = 0; i < N; i++) { const a = R[i][1], w = (((R[(i + 1) % N][1] - a) % 360) + 360) % 360, u = (((az - a) % 360) + 360) % 360; if (u < w) { const q = u / w * Math.PI / 2; g[i] += Math.cos(q); g[(i + 1) % N] += Math.sin(q); break; } }
    const l = Math.sqrt(g.reduce((s, x) => s + x * x, 0));
    g.forEach((x, i) => { const y = x / l * k; if (t == null) v.sp[i].gain.value = y; else v.sp[i].gain.setTargetAtTime(y, t, 0.025); });
  },
  // The output for one sound, placed at pos (or straight to the front for interface sounds)
  out(pos, vol, reverb, ref, move) {
    const c = this.ctx; const g = c.createGain(); g.gain.value = vol; g.big = 0;
    if (!pos) { g.connect(this.master); return g; }
    ref = ref || 3; const [d, az] = this.bearing(pos); let from = g, cut = d > 9 ? Math.max(2200, 20000 * Math.exp(-(d - 9) / 17)) : 0, back = this.chans === 2 && Math.abs(az) > 105;
    if (this.head && this.walls && !Phys.clear(this.head, { x: pos.x, y: Math.max(pos.y + 1.2, groundH(pos.x, pos.z) + 0.4), z: pos.z })) { cut = 850; g.gain.value = vol * 0.75; } // behind a wall
    else if (back) cut = Math.min(cut || 20000, 6500); // (two channels: what is behind you sounds a little duller, as it does with real ears)
    if (cut) { from = c.createBiquadFilter(); from.type = 'lowpass'; from.frequency.value = cut; from.Q.value = 0.5; g.connect(from); }
    const v = { pos, ref, move, end: c.currentTime + 3 }, near = this.dist(d, ref, move);
    if (this.bus) { v.sp = RING[this.chans].map(([ch]) => { const s = c.createGain(); from.connect(s); s.connect(this.bus[ch]); return s; }); this.spread(v); }
    else {
      const p = v.p = c.createPanner(); p.panningModel = this.far || this.spk === 'stereo' ? 'equalpower' : 'HRTF'; p.rolloffFactor = 0; const k = v.k = c.createGain(); k.gain.value = near; // (the loudness is ours: dist)
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y + 1.2; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y + 1.2, pos.z);
      from.connect(k); k.connect(p); p.connect(this.master);
    }
    this.live.push(v); if (this.live.length > 60) this.live.shift();
    g.carry = Math.pow(near, 0.75); g.from = from; // (how much of it reaches the hall and the bass speaker: that falls too, a little slower)
    if (reverb !== 0) { const s = c.createGain(); s.gain.value = (reverb ?? 0.5) * g.carry; from.connect(s); s.connect(this.wet); }
    return g;
  },
  // building blocks ----------------------------------------------------------------
  // filtered noise with an envelope and an optional filter sweep
  nz(dest, t0, dur, o) {
    const c = this.ctx; const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.f0, t0); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t0 + dur);
    const g = c.createGain(); const a = o.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.vol, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
  },
  // oscillator with pitch sweep and envelope
  osc(dest, t0, dur, o) {
    const c = this.ctx; const s = c.createOscillator(); s.type = o.type || 'sine';
    s.frequency.setValueAtTime(o.f0, t0); if (o.f1) s.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t0 + dur);
    const g = c.createGain(); const a = o.attack ?? 0.004;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.vol, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = s;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; s.connect(f); node = f; }
    node.connect(g); g.connect(dest); s.start(t0); s.stop(t0 + dur + 0.05);
  },
  // ---- the power tools ----
  // everything played into this is driven like an amplifier turned up: thicker, louder, and its bass gets overtones
  hot(dest, amount, vol) { const c = this.ctx, a = c.createGain(), w = c.createWaveShaper(), b = c.createGain(); a.gain.value = amount; w.curve = DRIVE; b.gain.value = vol ?? 1; a.connect(w); w.connect(b); b.connect(dest); return a; },
  // the big hall answers
  far_(dest, amount) { const s = this.ctx.createGain(); s.gain.value = amount * (dest.carry ?? 1); (dest.from || dest).connect(s); s.connect(this.hall); },
  // a drop of bass: a tone that falls from f0 to f1. Also goes to the bass speaker of a surround set
  sub(dest, t0, dur, f0, f1, vol) {
    const gap = t0 - (this.subAt ?? -9); if (Math.abs(gap) > 0.05) { this.subK = gap < 0 ? 1 : 0.35 + 0.65 * Math.min(1, gap / 1.1); this.subAt = t0; } vol *= this.subK ?? 1; // (blow after blow: only the first one booms, the next ones are lighter)
    const c = this.ctx, s = c.createOscillator(), g = c.createGain(); s.frequency.setValueAtTime(f0, t0); s.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.55);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.004); g.gain.setTargetAtTime(0.0001, t0 + dur * 0.25, dur * 0.22); s.connect(g); g.connect(dest);
    if (this.lfe) { const l = c.createGain(); l.gain.value = 0.3 * (dest.carry ?? 0.6); g.connect(l); l.connect(this.lfe); } s.start(t0); s.stop(t0 + dur * 1.5);
  },
  // air torn by something big: rises to its peak at `mid` (0..1 of the time) and falls away again, in pitch and loudness
  whoosh(dest, t0, dur, lo, hi, vol, q, mid) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), m = t0 + dur * (mid ?? 0.45); s.buffer = this.noiseBuf; f.type = 'bandpass'; f.Q.value = q ?? 0.9;
    f.frequency.setValueAtTime(lo, t0); f.frequency.exponentialRampToValueAtTime(hi, m); f.frequency.exponentialRampToValueAtTime(lo * 0.8, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol * 0.18, t0 + dur * 0.12); g.gain.exponentialRampToValueAtTime(vol, m); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t0, Math.random() * 1.2); s.stop(t0 + dur + 0.03);
  },
  // the sounds ----------------------------------------------------------------------
  play(name, vol, pos) {
    if (!this.ctx || this.ctx.state !== 'running' || (vol ?? 1) <= 0.01) return; // (muted while off screen: skip, don't pile up)
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < 28) return; // same sound twice in one frame
    const def = SOUNDS[name]; if (!def) return;
    if (pos && this.head && this.dist(this.bearing(pos)[0], def.ref || 3, def.move) < 0.012) return; // (too far to hear)
    this.far = false; this.walls = typeof G !== 'undefined' && !!G.map;
    if (pos && G.war) { // twenty fighters: what is far off is left out, and only so many sounds start at once (close ones always do)
      const d = camera.position.distanceTo(pos), slot = Math.floor(now / 100); if (d > (def.ref || 3) * 13) return;
      if (def.soft) { if (this.softAt !== slot) { this.softAt = slot; this.softs = 0; } if (d > 18 || (d > 6 && this.softs >= 2)) return; this.softs++; } // (steps and gear never take the place of a blow)
      if (this.slot !== slot) { this.slot = slot; this.inSlot = 0; } if (d > 7 && this.inSlot >= 4) return; if (!def.soft) this.inSlot++; this.far = d > 12;
    }
    this.last[name] = now;
    if (pos && def.ref >= 4.5 && this.music && this.bearing(pos)[0] < 16) { const q = this.music.gain, n = this.ctx.currentTime; q.cancelScheduledValues(n); q.setTargetAtTime(0.45, n, 0.015); q.setTargetAtTime(1, n + 0.22, 0.25); } // (the music steps back for a big one)
    const t = this.ctx.currentTime + 0.005;
    def(this, this.cue(def, vol, pos), t);
  }
};

const r = (a, b) => a + Math.random() * (b - a);
const SOUNDS = {
  // --- melee swings ---
  slash: (S, d, t) => { S.nz(d, t, 0.21, { f0: 600, f1: 3600, q: 1.4, vol: 0.95, attack: 0.06 }); S.osc(d, t + 0.02, 0.18, { f0: 2600, f1: 1900, vol: 0.03, type: 'sine' }); },
  stab: (S, d, t) => { S.nz(d, t, 0.14, { f0: 1200, f1: 4200, q: 1.8, vol: 1.0, attack: 0.045 }); S.nz(d, t + 0.02, 0.06, { f0: 900, type: 'lowpass', vol: 0.15 }); },
  dagger: (S, d, t) => { S.nz(d, t, 0.08, { f0: 2500, f1: 6000, q: 2.5, vol: 0.35, attack: 0.01 }); S.nz(d, t + 0.05, 0.07, { f0: 3000, f1: 7000, q: 2.5, vol: 0.25, attack: 0.01 }); },
  rapier: (S, d, t) => { S.osc(d, t, 0.14, { f0: 3200, f1: 5200, vol: 0.06, type: 'sine', attack: 0.02 }); S.nz(d, t, 0.12, { f0: 3000, f1: 6500, q: 3, vol: 0.28, attack: 0.02 }); },
  heavySwing: (S, d, t) => { S.nz(d, t, 0.38, { f0: 240, f1: 1700, q: 1, vol: 0.7, attack: 0.1 }); S.osc(d, t + 0.06, 0.25, { f0: 110, f1: 60, vol: 0.2 }); },
  // --- impacts ---
  hit: (S, d, t) => { S.nz(d, t, 0.14, { f0: 900, f1: 300, type: 'lowpass', q: 1, vol: 0.8 }); S.osc(d, t, 0.13, { f0: 160, f1: 45, vol: 0.55 }); S.nz(d, t, 0.04, { f0: 3500, type: 'highpass', vol: 0.25 }); },
  // a cut (edge, then cloth), a stab (short and wet), a crush (low and dull), a bullet, a spell
  hitBlade: (S, d, t) => { S.nz(d, t, 0.03, { f0: 4200, type: 'highpass', vol: 0.4, attack: 0.001 }); S.nz(d, t, 0.13, { f0: 1900, f1: 500, q: 0.9, vol: 0.75, attack: 0.002 }); S.osc(d, t, 0.12, { f0: 170, f1: 55, vol: 0.55, attack: 0.002 }); },
  hitPierce: (S, d, t) => { S.nz(d, t, 0.02, { f0: 3600, type: 'highpass', vol: 0.4, attack: 0.001 }); S.nz(d, t, 0.08, { f0: 1100, f1: 380, q: 1.2, vol: 0.85, attack: 0.001 }); S.osc(d, t, 0.08, { f0: 210, f1: 80, vol: 0.45, attack: 0.001 }); },
  hitBlunt: (S, d, t) => { S.nz(d, t, 0.16, { f0: 700, f1: 160, type: 'lowpass', vol: 1.0, attack: 0.002 }); S.osc(d, t, 0.2, { f0: 130, f1: 38, vol: 0.85, attack: 0.002 }); S.nz(d, t, 0.03, { f0: 2400, q: 1, vol: 0.3, attack: 0.001 }); },
  hitBullet: (S, d, t) => { S.nz(d, t, 0.025, { f0: 3000, type: 'highpass', vol: 0.5, attack: 0.0008 }); S.nz(d, t, 0.07, { f0: 900, f1: 300, q: 0.8, vol: 0.9, attack: 0.001 }); S.osc(d, t, 0.1, { f0: 190, f1: 60, vol: 0.6, attack: 0.001 }); },
  hitMagic: (S, d, t) => { S.nz(d, t, 0.18, { f0: 1500, f1: 350, q: 0.7, vol: 0.55, attack: 0.004 }); S.osc(d, t, 0.14, { f0: 240, f1: 70, vol: 0.45, attack: 0.003 }); S.osc(d, t, 0.16, { f0: 1250, f1: 700, vol: 0.05, type: 'triangle' }); },
  block: (S, d, t) => { S.osc(d, t, 0.45, { f0: 1250, f1: 1180, vol: 0.18, type: 'triangle' }); S.osc(d, t, 0.35, { f0: 1870, f1: 1800, vol: 0.1, type: 'triangle' }); S.nz(d, t, 0.06, { f0: 4000, type: 'highpass', vol: 0.4 }); S.osc(d, t, 0.1, { f0: 140, f1: 70, vol: 0.3 }); },
  guardBreak: (S, d, t) => { SOUNDS.block(S, d, t); S.nz(d, t, 0.5, { f0: 400, f1: 80, type: 'lowpass', vol: 0.7 }); S.osc(d, t + 0.02, 0.4, { f0: 90, f1: 30, vol: 0.6 }); },
  parry: (S, d, t) => { S.osc(d, t, 0.7, { f0: 2200, vol: 0.16, type: 'triangle' }); S.osc(d, t, 0.6, { f0: 3310, vol: 0.1, type: 'triangle' }); S.osc(d, t, 0.5, { f0: 4400, vol: 0.05 }); S.nz(d, t, 0.05, { f0: 5000, type: 'highpass', vol: 0.4 }); },
  stun: (S, d, t) => { for (let i = 0; i < 3; i++) S.osc(d, t + i * 0.07, 0.09, { f0: 2400 - i * 300, f1: 1800 - i * 300, vol: 0.06, type: 'square', lp: 4000 }); },
  slam: (S, d, t) => { S.nz(d, t, 0.6, { f0: 600, f1: 60, type: 'lowpass', vol: 1 }); S.osc(d, t, 0.45, { f0: 120, f1: 35, vol: 0.8 }); S.nz(d, t + 0.05, 0.4, { f0: 2000, f1: 500, q: 0.7, vol: 0.2 }); },
  // --- musket ---
  // a shot: the crack (a few thousandths of a second), the pop, the thump in the chest, then the arena answering
  gunshot: (S, d, t) => {
    S.nz(d, t, 0.02, { f0: 2600, type: 'highpass', vol: 2.2, attack: 0.0006 });
    S.nz(d, t, 0.075, { f0: 2100, f1: 650, q: 0.5, vol: 2.4, attack: 0.001 });
    S.osc(d, t, 0.085, { f0: 460, f1: 95, vol: 1.1, type: 'triangle', attack: 0.001 });
    S.osc(d, t, 0.17, { f0: 165, f1: 46, vol: 1.0, attack: 0.002 });
    S.nz(d, t + 0.012, 0.4, { f0: 1300, f1: 160, type: 'lowpass', vol: 0.34, attack: 0.004 });
    S.nz(d, t + 0.115, 0.1, { f0: 950, f1: 420, q: 0.7, vol: 0.2, attack: 0.004 }); S.nz(d, t + 0.2, 0.12, { f0: 700, f1: 300, q: 0.7, vol: 0.11, attack: 0.006 });
  },
  shotgun: (S, d, t) => {
    S.nz(d, t, 0.03, { f0: 2000, type: 'highpass', vol: 1.3, attack: 0.0006 });
    S.nz(d, t, 0.13, { f0: 1400, f1: 380, q: 0.4, vol: 1.7, attack: 0.001 });
    S.osc(d, t, 0.12, { f0: 330, f1: 70, vol: 0.8, type: 'triangle', attack: 0.001 }); S.osc(d, t, 0.26, { f0: 125, f1: 34, vol: 0.9, attack: 0.002 });
    S.nz(d, t + 0.015, 0.6, { f0: 1000, f1: 110, type: 'lowpass', vol: 0.5, attack: 0.004 }); S.nz(d, t + 0.13, 0.16, { f0: 700, f1: 300, q: 0.6, vol: 0.22, attack: 0.005 });
  },
  reload: (S, d, t) => { S.osc(d, t, 0.03, { f0: 1700, vol: 0.12, type: 'square', lp: 5000 }); S.nz(d, t + 0.12, 0.08, { f0: 2500, q: 3, vol: 0.2 }); S.osc(d, t + 0.25, 0.04, { f0: 1100, vol: 0.14, type: 'square', lp: 4000 }); },
  // the musket's own reload (0.8 s): open, ram twice, and the click as it is ready again
  reloading: (S, d, t) => {
    S.nz(d, t, 0.03, { f0: 3200, q: 3, vol: 0.3, attack: 0.001 }); S.osc(d, t, 0.03, { f0: 900, f1: 600, vol: 0.12, type: 'square', lp: 3000, attack: 0.001 });
    for (const [k, v] of [[0.2, 0.2], [0.4, 0.26]]) { S.nz(d, t + k, 0.13, { f0: 1100, f1: 2100, q: 2.5, vol: v, attack: 0.05 }); S.osc(d, t + k + 0.12, 0.05, { f0: 260, f1: 150, vol: 0.2, attack: 0.002 }); }
    S.nz(d, t + 0.77, 0.03, { f0: 3800, q: 2, vol: 0.45, attack: 0.001 }); S.osc(d, t + 0.77, 0.045, { f0: 1500, f1: 1050, vol: 0.16, type: 'square', lp: 4500, attack: 0.001 });
  },
  focus: (S, d, t) => { S.osc(d, t, 0.6, { f0: 300, f1: 900, vol: 0.12, type: 'triangle', attack: 0.1 }); S.nz(d, t, 0.3, { f0: 1500, q: 4, vol: 0.12 }); },
  trapSet: (S, d, t) => { S.osc(d, t, 0.12, { f0: 520, f1: 380, vol: 0.2, type: 'square', lp: 2500 }); S.nz(d, t, 0.1, { f0: 2500, q: 2, vol: 0.3 }); },
  trapSnap: (S, d, t) => { S.nz(d, t, 0.08, { f0: 4000, type: 'highpass', vol: 0.8, attack: 0.001 }); S.osc(d, t, 0.25, { f0: 900, f1: 600, vol: 0.2, type: 'triangle' }); S.osc(d, t, 0.15, { f0: 150, f1: 60, vol: 0.4 }); },
  // --- fire staff ---
  fireball: (S, d, t) => { S.nz(d, t, 0.45, { f0: 300, f1: 1800, type: 'lowpass', q: 2, vol: 0.55, attack: 0.04 }); S.nz(d, t + 0.05, 0.35, { f0: 2500, q: 0.6, vol: 0.12 }); },
  fireballBig: (S, d, t) => { S.nz(d, t, 0.7, { f0: 200, f1: 1500, type: 'lowpass', q: 3, vol: 0.75, attack: 0.08 }); S.osc(d, t, 0.5, { f0: 70, f1: 110, vol: 0.25 }); },
  flame: (S, d, t) => { S.nz(d, t, 0.22, { f0: 800, f1: 1400, type: 'lowpass', q: 1, vol: 0.28, attack: 0.03 }); },
  meteorCast: (S, d, t) => { S.nz(d, t, 0.9, { f0: 150, f1: 1200, type: 'lowpass', q: 4, vol: 0.8, attack: 0.15 }); S.osc(d, t, 0.8, { f0: 55, f1: 90, vol: 0.4, type: 'sawtooth', lp: 300 }); },
  boom: (S, d, t) => { S.nz(d, t, 0.9, { f0: 900, f1: 60, type: 'lowpass', vol: 1, attack: 0.003 }); S.osc(d, t, 0.6, { f0: 95, f1: 28, vol: 0.85 }); for (let i = 0; i < 6; i++) S.nz(d, t + 0.1 + i * r(0.03, 0.08), 0.05, { f0: r(1500, 4000), q: 3, vol: 0.12 }); },
  meteor: (S, d, t) => { SOUNDS.boom(S, d, t); S.nz(d, t, 1.6, { f0: 400, f1: 40, type: 'lowpass', vol: 0.9 }); S.osc(d, t, 1.0, { f0: 60, f1: 20, vol: 0.8 }); },
  geyser: (S, d, t) => { S.nz(d, t, 0.9, { f0: 120, f1: 2200, type: 'lowpass', q: 2, vol: 0.9, attack: 0.02 }); S.osc(d, t, 0.6, { f0: 80, f1: 40, vol: 0.7 }); },
  fireDash: (S, d, t) => { S.nz(d, t, 0.5, { f0: 400, f1: 2400, type: 'bandpass', q: 0.8, vol: 0.6, attack: 0.02 }); },
  // --- abilities ---
  charge: (S, d, t) => { for (let i = 0; i < 4; i++) S.osc(d, t + i * 0.1, 0.08, { f0: 120, f1: 60, vol: 0.4 }); S.nz(d, t, 0.45, { f0: 300, f1: 1200, q: 0.8, vol: 0.35, attack: 0.05 }); },
  cyclone: (S, d, t) => { for (let i = 0; i < 3; i++) S.nz(d, t + i * 0.09, 0.16, { f0: 600 + i * 300, f1: 3500, q: 1.4, vol: 0.4, attack: 0.03 }); },
  ironwill: (S, d, t) => { S.osc(d, t, 0.9, { f0: 196, vol: 0.15, type: 'triangle' }); S.osc(d, t, 0.9, { f0: 294, vol: 0.1, type: 'triangle' }); S.osc(d, t, 0.25, { f0: 90, f1: 50, vol: 0.4 }); },
  javelin: (S, d, t) => { S.nz(d, t, 0.4, { f0: 400, f1: 2200, q: 1.6, vol: 0.5, attack: 0.05 }); },
  knives: (S, d, t) => { for (let i = 0; i < 3; i++) S.nz(d, t + i * 0.035, 0.09, { f0: 3500, f1: 7500, q: 3, vol: 0.3, attack: 0.01 }); },
  shadow: (S, d, t) => { S.nz(d, t, 0.35, { f0: 4000, f1: 400, q: 1.5, vol: 0.4, attack: 0.01 }); S.osc(d, t, 0.3, { f0: 600, f1: 150, vol: 0.12, type: 'sine' }); },
  vanish: (S, d, t) => { S.nz(d, t, 0.6, { f0: 3000, f1: 300, q: 2, vol: 0.35, attack: 0.02 }); S.osc(d, t, 0.6, { f0: 900, f1: 200, vol: 0.08, type: 'triangle' }); },
  parryReady: (S, d, t) => { S.nz(d, t, 0.18, { f0: 4000, f1: 8000, q: 3, vol: 0.25, attack: 0.03 }); S.osc(d, t + 0.1, 0.3, { f0: 2600, vol: 0.06, type: 'triangle' }); },
  chargeReady: (S, d, t) => { S.osc(d, t, 0.25, { f0: 880, f1: 1320, vol: 0.12, type: 'triangle' }); S.nz(d, t, 0.12, { f0: 3000, q: 4, vol: 0.12 }); },
  lunge: (S, d, t) => { S.nz(d, t, 0.32, { f0: 800, f1: 5000, q: 2, vol: 0.5, attack: 0.04 }); },
  // --- movement & misc ---
  // the roll in time with the body: push off, shoulder down (0.17 s), gear over the ground, and a foot under you (0.52 s)
  dodge: (S, d, t) => {
    S.nz(d, t, 0.29, { f0: 420, f1: 1300, q: 0.8, vol: 0.26, attack: 0.07 });
    S.osc(d, t + 0.2, 0.11, { f0: 105, f1: 48, vol: 0.4, attack: 0.004 }); S.nz(d, t + 0.2, 0.09, { f0: 480, type: 'lowpass', vol: 0.3, attack: 0.004 });
    S.nz(d, t + 0.24, 0.31, { f0: 900, f1: 520, q: 0.8, vol: 0.13, attack: 0.08 }); for (const k of [0.29, 0.4]) S.nz(d, t + k, 0.03, { f0: 3600, q: 5, vol: 0.07, attack: 0.002 });
    S.osc(d, t + 0.62, 0.07, { f0: 120, f1: 60, vol: 0.26, attack: 0.003 }); S.nz(d, t + 0.62, 0.07, { f0: 700, type: 'lowpass', vol: 0.18, attack: 0.003 });
  },
  step: (S, d, t) => { const k = r(0.88, 1.14); S.osc(d, t, 0.055, { f0: 125 * k, f1: 62, vol: 0.13, attack: 0.003 }); S.nz(d, t, 0.06, { f0: 620 * k, f1: 300, type: 'lowpass', vol: 0.15, attack: 0.003 }); S.nz(d, t + 0.015, 0.05, { f0: 2300 * k, q: 0.9, vol: 0.025, attack: 0.01 }); },
  jump: (S, d, t) => { S.osc(d, t, 0.08, { f0: 110, f1: 70, vol: 0.25 }); S.nz(d, t, 0.15, { f0: 700, f1: 1400, q: 1, vol: 0.12 }); },
  land: (S, d, t) => { S.osc(d, t, 0.1, { f0: 90, f1: 45, vol: 0.4 }); S.nz(d, t, 0.08, { f0: 500, type: 'lowpass', vol: 0.25 }); },
  swap: (S, d, t) => { S.nz(d, t, 0.22, { f0: 2500, f1: 7000, q: 4, vol: 0.25, attack: 0.04 }); S.osc(d, t + 0.18, 0.3, { f0: 2900, vol: 0.04, type: 'triangle' }); },
  potion: (S, d, t) => { for (let i = 0; i < 3; i++) S.osc(d, t + i * 0.11, 0.1, { f0: r(300, 420), f1: r(600, 800), vol: 0.18 }); S.osc(d, t + 0.4, 0.5, { f0: 1320, vol: 0.06, type: 'triangle' }); S.osc(d, t + 0.45, 0.5, { f0: 1760, vol: 0.04, type: 'triangle' }); },
  death: (S, d, t) => { S.osc(d, t, 0.9, { f0: 220, f1: 70, vol: 0.25, type: 'sawtooth', lp: 900 }); S.nz(d, t + 0.3, 0.3, { f0: 300, type: 'lowpass', vol: 0.4 }); },
  // --- UI (no position) ---
  round: (S, d, t) => { [220, 277, 330].forEach((f, i) => S.osc(d, t + i * 0.03, 1.1, { f0: f, vol: 0.12, type: 'sawtooth', lp: 1400, attack: 0.05 })); },
  tick: (S, d, t) => { S.osc(d, t, 0.07, { f0: 900, vol: 0.18, type: 'square', lp: 2500 }); },
  hitmark: (S, d, t) => { S.osc(d, t, 0.05, { f0: 1800, vol: 0.06, type: 'triangle' }); },
  win: (S, d, t) => { [262, 330, 392, 523].forEach((f, i) => S.osc(d, t + i * 0.12, 0.6, { f0: f, vol: 0.12, type: 'triangle' })); },
  lose: (S, d, t) => { [392, 330, 262, 196].forEach((f, i) => S.osc(d, t + i * 0.15, 0.6, { f0: f, vol: 0.12, type: 'triangle' })); }
};
// how much echo each sound gets (default 0.5)
SOUNDS.gunshot.reverb = 0.9; SOUNDS.shotgun.reverb = 0.9; SOUNDS.boom.reverb = 0.9; SOUNDS.meteor.reverb = 1; SOUNDS.geyser.reverb = 0.8;
SOUNDS.gunshot.ref = 11; SOUNDS.shotgun.ref = 9; SOUNDS.boom.ref = 6; SOUNDS.meteor.ref = 8; // heard from across the arena
SOUNDS.step.reverb = 0.06; SOUNDS.reloading.reverb = 0.2; for (const k of ['hitBlade', 'hitPierce', 'hitBlunt', 'hitBullet', 'hitMagic']) SOUNDS[k].reverb = 0.3;
SOUNDS.dodge.reverb = 0.2; SOUNDS.jump.reverb = 0.1; SOUNDS.land.reverb = 0.1; SOUNDS.flame.reverb = 0.3; SOUNDS.potion.reverb = 0.2;

// --- sounds for the newer weapons ---
SOUNDS.arrow = (S, d, t) => { S.osc(d, t, 0.09, { f0: 260, f1: 120, vol: 0.3, type: 'triangle' }); S.nz(d, t + 0.01, 0.28, { f0: 2200, f1: 5200, q: 2.2, vol: 0.35, attack: 0.02 }); };
SOUNDS.ice = (S, d, t) => { S.nz(d, t, 0.3, { f0: 5200, f1: 2200, q: 5, vol: 0.35, attack: 0.01 }); S.osc(d, t, 0.35, { f0: 2900, f1: 3400, vol: 0.07, type: 'triangle' }); S.osc(d, t + 0.05, 0.3, { f0: 4350, vol: 0.04 }); };
SOUNDS.voidcast = (S, d, t) => { S.osc(d, t, 0.5, { f0: 160, f1: 60, vol: 0.4, type: 'sawtooth', lp: 500 }); S.nz(d, t, 0.45, { f0: 300, f1: 1400, q: 3, vol: 0.3, attack: 0.08 }); S.osc(d, t + 0.05, 0.4, { f0: 620, f1: 310, vol: 0.06 }); };
SOUNDS.heal = (S, d, t) => { [660, 880, 1320].forEach((f, i) => S.osc(d, t + i * 0.06, 0.45, { f0: f, vol: 0.09, type: 'sine', attack: 0.03 })); S.nz(d, t, 0.3, { f0: 5000, q: 3, vol: 0.06, attack: 0.05 }); };
SOUNDS.hook = (S, d, t) => { S.nz(d, t, 0.2, { f0: 1200, f1: 3800, q: 2, vol: 0.4, attack: 0.02 }); for (let i = 0; i < 4; i++) S.osc(d, t + 0.05 + i * 0.04, 0.04, { f0: 1500 + i * 200, vol: 0.1, type: 'square', lp: 4000 }); };
SOUNDS.heal.reverb = 0.7; SOUNDS.ice.reverb = 0.6; SOUNDS.voidcast.reverb = 0.8;
