'use strict';
// ================= real recordings, lossless (user, 2026-12-30: "the audio does sound cheap, i want it to be premium", "im trying to get HIGH quality", "loss less quality") =================
// Blows, shields, blades, the air of a swing, armor, boots and the crowd, built from professional recordings (SoundMaker/design_sounds14.py, design_crowd14.py), 48 kHz 24 bit FLAC in two packs.
// They come in the background after everything else and take the place of the small files set by set: nobody waits for them, and without them the game sounds as before. ?oldsound in the address = the old ones, to compare.
const HQ = {
  on: !/[?&]oldsound\b/.test(location.search), V: 11, state: {}, took: {},
  // [n] = the pack; the sounds are unpacked one at a time with a breath between them, so no picture is late
  async load(n, ctx, put) {
    if (!this.on || this.state[n]) return; this.state[n] = 'loading'; const t0 = performance.now();
    try {
      let buf = null; for (let k = 0; k < 3 && !buf; k++) try { const r = await fetch(`sfx/${n}.pak?v=${this.V}`, { priority: 'low' }); if (r.ok) buf = await r.arrayBuffer(); else throw 0; } catch (e) { await new Promise(q => setTimeout(q, 1500 * (k + 1))); }
      if (!buf) { this.state[n] = 'missing'; return; } const len = new DataView(buf).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), sets = {};
      for (const k in list) (sets[k.replace(/\d+$/, '')] ||= []).push(k);
      for (const s in sets) { const L = []; for (const k of sets[s]) { const [a, l] = list[k]; try { L.push(await ctx.decodeAudioData(buf.slice(4 + len + a, 4 + len + a + l))); } catch (e) { } await new Promise(q => setTimeout(q, 6)); } if (L.length === sets[s].length) put(s, L); }
      this.state[n] = 'ready'; this.took[n] = Math.round(performance.now() - t0);
    } catch (e) { this.state[n] = 'failed'; }
  },
  // where a sound starts and where it is loudest (as in samples.js)
  mark(b) { const x = b.getChannelData(0), w = Math.floor(b.sampleRate * 0.005); let pk = 0, at = 0; const env = []; for (let k = 0; k + w < x.length; k += w) { let s = 0; for (let j = 0; j < w; j++) s += x[k + j] * x[k + j]; env.push(s); if (s > pk) { pk = s; at = k; } } b.on = Math.max(0, env.findIndex(s => s > pk * 0.012)) * w / b.sampleRate; b.at = at / b.sampleRate; return b; }
};
{ const load = Samples.load; Samples.load = function (ctx) { const first = !this.started; load.call(this, ctx); if (first) { const put = (n, L) => { if (!(n in this.sets)) return; L.forEach(b => HQ.mark(b)); this.bufs[n] = L; this.bags[n] = null; }; this.ready.then(() => HQ.load('move', ctx, put)).then(() => HQ.load('fight', ctx, put)); } }; }
{ const load = Crowd.load; Crowd.load = function () { const first = !this.loading; load.call(this); if (first && Sfx.ctx) HQ.load('crowd', Sfx.ctx, (n, L) => { const k = n.slice(3); this.bufs[k] = L; const o = this.loops && this.loops[k]; if (o && Sfx.ctx) { const t = Sfx.ctx.currentTime; delete this.loops[k]; o.g.gain.setTargetAtTime(0, t, 0.5); setTimeout(() => { try { o.s.stop(); } catch (e) { } o.g.disconnect(); }, 3000); } }); }; } // (the small murmur fades out while the real one comes in)
// ---- sounds that did not exist before: armored feet on stone, a crouched step set down from heel to toe, a body pulled over the ground (user, 2026-12-30: "focus on the basics like steps, rolls, crouch"). Until the pack is there it sounds as before
for (const k in Samples.LV4) if (/^(st|mv|halt|turn|shift|idle|kneel|rise|dn)_/.test(k)) Samples.LV4[k] *= 1.6; else if (/^(roll|jump|land)_/.test(k)) Samples.LV4[k] *= 1.25; // (steps were hardly there: 4 dB up, now that they are worth hearing)
Object.assign(Samples.sets, { f_plate: 0, f_sneak: 0, f_crawl: 0 }); // (0: there is no small file of it)
{
  const add = (name, set, like, rate = 1, vol = 1) => { const old = SOUNDS[like], lv = (Samples.LV4[like] || 0.2) * 0.7 * vol; SOUNDS[name] = Object.assign((S, d, t) => { if (!Samples.on || !Samples.bufs[set]) return old(S, d, t); const m = S.ctx.createGain(); m.gain.value = lv; m.carry = d.carry; m.from = d.from; m.connect(d); Samples.put(S, m, t, set, { rate }); }, old); };
  add('st_stone_plate', 'f_plate', 'st_stone_plate'); for (const g of ['plate', 'leather', 'cloth']) { add('sneak_' + g, 'f_sneak', 'st_stone_' + g, g === 'plate' ? 0.94 : g === 'cloth' ? 1.06 : 1, 0.5); add('crawl_' + g, 'f_crawl', 'shift_' + g, g === 'plate' ? 0.94 : 1, 0.75); }
}
