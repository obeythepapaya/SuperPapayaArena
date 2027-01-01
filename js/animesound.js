'use strict';
// ================= fighting like in an anime, for the ears (user, 2026-12-31: "hardcore anime fighting sounds, like from movie styles that matches the weapons, just for fun ... Maybe they can replace it. We'll see how it is") =================
// An extra set in the place of the normal one: a cut that sings, a breath of nothing, then a blow far too big; steel that rings on; speed as a zip; power that hums (SoundMaker/design_anime21.py, own work).
// Chosen in the sound settings or with the \ key while playing; ?sound=anime in the address. It is fetched only by who chooses it (13 MB). Same names, same loudness, same moments: nothing of the fight changes, and everybody hears their own choice.
const AnimeSound = {
  V: 1, on: false, state: '', L: {}, norm: {},
  // the sets change places; what was there is kept
  lay() { for (const n in this.L) { const now = Samples.bufs[n]; if (this.on) { if (now && now !== this.L[n]) this.norm[n] = now; Samples.bufs[n] = this.L[n]; } else if (now === this.L[n]) { if (this.norm[n]) Samples.bufs[n] = this.norm[n]; else delete Samples.bufs[n]; } if (Samples.bags) Samples.bags[n] = null; } },
  async fetch(ctx) {
    if (this.state) return; this.state = 'loading'; try {
      const r = await fetch(`sfx/anime.pak?v=${this.V}`, { priority: 'low' }); if (!r.ok) throw 0; const buf = await r.arrayBuffer(), len = new DataView(buf).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), sets = {}; for (const k in list) (sets[k.replace(/\d+$/, '')] ||= []).push(k);
      for (const s in sets) { if (!(s in Samples.sets)) continue; const L = []; for (const k of sets[s]) { const [a, l] = list[k]; try { L.push(HQ.mark(await ctx.decodeAudioData(buf.slice(4 + len + a, 4 + len + a + l)))); } catch (e) { } await new Promise(q => setTimeout(q, 4)); } if (L.length) { this.L[s] = L; if (this.on) this.lay(); } }
      this.state = 'ready'; this.lay(); this.show();
    } catch (e) { this.state = ''; this.show('could not load'); }
  },
  set(on, tell) { this.on = !!on; try { localStorage.setItem('emberfall.sounds', on ? 'anime' : 'normal'); } catch (e) { } if (on && Sfx.ctx) this.fetch(Sfx.ctx); this.lay(); this.show(); if (tell) this.say(`Fight sounds: ${on ? 'Anime' : 'Normal'}`); },
  show(t) { for (const id of ['sst', 'sst2']) { const e = document.getElementById(id); if (e) e.value = this.on ? 'anime' : 'normal'; const n = document.getElementById(id + 'N'); if (n) n.textContent = t || (this.on && this.state === 'loading' ? 'loading …' : ''); } },
  say(t) { let e = this.box; if (!e) { e = this.box = document.createElement('div'); e.style.cssText = 'position:fixed;left:50%;top:11%;transform:translateX(-50%);z-index:60;padding:10px 20px;border-radius:10px;background:rgba(10,8,6,.78);border:1px solid rgba(243,223,160,.35);color:#f3dfa0;font:600 20px Cinzel,Georgia,serif;pointer-events:none;transition:opacity .35s'; document.body.appendChild(e); } e.textContent = t; e.style.opacity = 1; clearTimeout(this.tm); this.tm = setTimeout(() => { e.style.opacity = 0; }, 1800); }
};
{
  let s = new URLSearchParams(location.search).get('sound'); if (!s) try { s = localStorage.getItem('emberfall.sounds'); } catch (e) { } AnimeSound.on = s === 'anime';
  const load = Samples.load; Samples.load = function (ctx) { load.call(this, ctx); if (AnimeSound.on) this.ready.then(() => AnimeSound.fetch(ctx)); };
  const hq = HQ.load; HQ.load = function (n, ctx, put) { return hq.call(this, n, ctx, put && n === 'fight' ? (k, L) => { put(k, L); if (AnimeSound.on && AnimeSound.L[k]) { AnimeSound.norm[k] = Samples.bufs[k]; Samples.bufs[k] = AnimeSound.L[k]; } } : put); }; // (the normal set may come in later than this one)
  for (const id of ['sst', 'sst2']) { const e = document.getElementById(id); if (e) e.onchange = () => { AnimeSound.set(e.value === 'anime'); e.blur(); }; } AnimeSound.show();
  document.addEventListener('keydown', (e) => { if (e.code === 'Backslash' && !e.repeat && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) AnimeSound.set(!AnimeSound.on, true); });
}
