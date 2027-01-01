'use strict';
// ================= the place around you (user, 2026-12-30: "remember environment does matter", "lossless, professional sound for immersion") =================
// Under everything lies the air of the place: wind over grass and a bird now and then outside, air moving through the great hall inside. Fires crackle where they burn, the stream babbles where it runs, louder the nearer you are.
// All recordings (SoundMaker/design_place15.py), lossless, in place.pak; loaded in the background with the first match. Nothing here is part of the fight, nothing is sent; the loudness has the crowd's slider.
const Place = {
  LV: { open: 0.0075, hall: 0.0052, fire: 0.10, water: 0.07 }, FIRES: 3, bufs: {}, bed: null, v: [], look: 0,
  load() { if (this.asked || !Sfx.ctx) return; this.asked = true; HQ.load('place', Sfx.ctx, (n, L) => { this.bufs[n.slice(3)] = L[0]; }); HQ.load('place2', Sfx.ctx, (n, L) => { this.once[n.slice(3)] = L; }); },
  // single sounds, now and then, each from a spot of its own (user, 2026-12-31: the old hall stands empty, the shrine is cursed; SoundMaker/design_place22.py): [which, how loud, seconds between, from where]
  once: {}, NOW: {
    temple: [['drip', 0.075, 5, 13, 'any'], ['crumb', 0.06, 17, 40, 'wall'], ['chain', 0.05, 26, 60, [0, 10.6, 0]]],
    shrine: [['toll', 0.075, 34, 62, 'far'], ['wood', 0.05, 11, 27, 'any'], ['crumb', 0.035, 30, 70, 'wall'], ['beat', 0.16, 1.55, 1.75, [0, 1.6, 0], 13]] },
  shot(name, vol, at) { const c = Sfx.ctx, L = this.once[name]; if (!L) return; const s = c.createBufferSource(), g = c.createGain(), p = c.createPanner(); s.buffer = L[Math.floor(Math.random() * L.length)]; s.playbackRate.value = 0.95 + Math.random() * 0.1; p.panningModel = Sfx.far || Sfx.spk === 'stereo' || Sfx.chans > 2 ? 'equalpower' : 'HRTF'; p.rolloffFactor = 0; g.gain.value = vol * Crowd.volume * (this.k || 0) * (1 - 0.7 * (typeof Movie === 'undefined' ? 0 : Movie.dipK)); s.connect(g); g.connect(p); p.connect(Sfx.master); this.put({ p, at }); s.start(); s.onended = () => { g.disconnect(); p.disconnect(); }; },
  sprinkle(dt, H) { const L = this.NOW[G.map.id]; if (!L) return; if (this.nowId !== G.map.id) { this.nowId = G.map.id; this.nowT = L.map(q => q[2] * (0.4 + Math.random())); } L.forEach(([n, vol, a, b, from, near], i) => { if ((this.nowT[i] -= dt) > 0) return; this.nowT[i] = a + Math.random() * (b - a); const q = Math.random() * 6.283, r = from === 'far' ? 48 : from === 'wall' ? G.map.R - 1 : 9 + Math.random() * 14, at = Array.isArray(from) ? { x: from[0], y: from[1], z: from[2] } : from === 'wall' ? { x: Math.sin(q) * r, y: 4, z: Math.cos(q) * r } : { x: H.x + Math.sin(q) * r, y: from === 'far' ? 8 : 3, z: H.z + Math.cos(q) * r }; let v = vol; if (near) { const d = Math.hypot(at.x - H.x, at.z - H.z); if (d > near) return; v *= (1 - d / near) ** 1.3; } this.shot(n, v, at); }); },
  loop(name, pre) { const c = Sfx.ctx, s = c.createBufferSource(), g = c.createGain(), b = this.bufs[name]; s.buffer = b; s.loop = true; s.loopStart = 0.25; s.loopEnd = b.duration - 0.25; g.gain.value = 0; s.connect(g); s.start(0, 0.25 + Math.random() * (b.duration - 0.6)); return { s, g, name, k: 0 }; },
  stop(o) { try { o.s.stop(); } catch (e) { } o.g.disconnect(); if (o.p) o.p.disconnect(); },
  hush() { if (this.bed) this.stop(this.bed); for (const o of this.v) this.stop(o); this.bed = null; this.v = []; },
  // a sound with a place of its own
  voice(name, at) { const o = this.loop(name), c = Sfx.ctx, p = o.p = c.createPanner(); p.panningModel = Sfx.far || Sfx.spk === 'stereo' || Sfx.chans > 2 ? 'equalpower' : 'HRTF'; p.rolloffFactor = 0; o.g.connect(p); p.connect(Sfx.master); o.at = at; o.end = Sfx.end; this.put(o); return o; },
  put(o) { const p = o.p, t = Sfx.ctx.currentTime, a = o.at; if (p.positionX) { p.positionX.setTargetAtTime(a.x, t, 0.05); p.positionY.setTargetAtTime(a.y, t, 0.05); p.positionZ.setTargetAtTime(a.z, t, 0.05); } else p.setPosition(a.x, a.y, a.z); },
  update(dt) {
    const S = Sfx, c = S.ctx, on = G.state !== 'menu' && G.map && Crowd.volume > 0 && HQ.on; if (!c || c.state !== 'running') return;
    if (!on) { if (this.bed || this.v.length) { this.k = Math.max(0, (this.k || 0) - dt / 0.6); this.gain(); if (!this.k) this.hush(); } return; }
    this.load(); const hall = G.map.id === 'temple', want = hall ? 'hall' : 'open'; if (this.end !== S.end) { this.hush(); this.end = S.end; } // (the speakers were set anew)
    if (this.bed && this.bed.name !== want) this.hush(); if (!this.bed && this.bufs[want]) { this.bed = this.loop(want); this.bed.g.connect(S.master); }
    this.k = Math.min(1, (this.k || 0) + dt / 2.5); const H = S.head; if (!H) return;
    this.sprinkle(dt, H);
    if ((this.look -= dt) <= 0) { this.look = 0.25; const M = G.map, L = [];
      if (this.bufs.fire && M.flames) { const F = []; for (const f of M.flames) { const p = f.position; if (!p || f.visible === false) continue; const d = Math.hypot(p.x - H.x, p.y - H.y, p.z - H.z); if (d < 17) F.push([d, p]); } F.sort((a, b) => a[0] - b[0]); for (const [, p] of F) { if (L.length >= this.FIRES) break; if (!L.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 3.5)) L.push(p); } }
      for (const o of this.v) if (o.name === 'fire') { const i = L.indexOf(o.src); if (i >= 0) { L.splice(i, 1); o.off = false; } else o.off = true; }
      for (const p of L) if (this.v.filter(o => o.name === 'fire').length < this.FIRES + 1) { const o = this.voice('fire', { x: p.x, y: p.y + 0.3, z: p.z }); o.src = p; this.v.push(o); }
      if (this.bufs.water && M.stream && !hall && !this.v.some(o => o.name === 'water')) this.v.push(this.voice('water', { x: H.x, y: 0, z: M.stream(H.x) })); }
    for (let i = this.v.length - 1; i >= 0; i--) { const o = this.v[i]; if (o.name === 'water') { const z = G.map.stream(H.x); o.at = { x: H.x, y: groundH(H.x, z) + 0.1, z }; this.put(o); } const d = Math.hypot(o.at.x - H.x, o.at.y - H.y, o.at.z - H.z), r = o.name === 'water' ? 3.4 : 2.0, to = o.off ? 0 : clamp(1 - (d / (o.name === 'water' ? 26 : 17)) ** 2, 0, 1) / (1 + (d / r) ** 2); o.k += (to - o.k) * (1 - Math.exp(-dt * 5)); if (o.off && o.k < 0.004) { this.stop(o); this.v.splice(i, 1); } }
    this.gain();
  },
  gain() { const m = (this.k || 0) ** 2 * Crowd.volume * (1 - (typeof Movie === 'undefined' ? 0 : Movie.dipK)), t = Sfx.ctx.currentTime; if (this.bed) this.bed.g.gain.setTargetAtTime(this.LV[this.bed.name] * m * (0.86 + 0.14 * Math.sin(G.time * 0.21) * Math.sin(G.time * 0.09 + 2)), t, 0.08); for (const o of this.v) o.g.gain.setTargetAtTime(this.LV[o.name] * o.k * m, t, 0.06); }
};
{ const u = Crowd.update; Crowd.update = function (dt) { u.call(this, dt); try { if (typeof Movie !== 'undefined') Movie.update(dt); Place.update(dt); } catch (e) { if (!Place.err) { Place.err = e; console.warn('ambience', e); } } }; }
