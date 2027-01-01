'use strict';
// ================= reading the fight (user, 2026-12-27, pipeline 1, 2, 3 and 7) =================
// Sting   = which side a blow came from: red haze on that side of the screen and a small mark round the crosshair that keeps pointing there while you turn
// Catches = the name of a harmful effect beside the fighter the moment it lands
// Recap   = what took you down and for how much, shown when you fall
// (the light over a skill that is ready again: game.js, .slot .sUp)
const Sting = {
  LIFE: 0.9, list: null,
  make() { this.list = Array.from({ length: 3 }, () => { const h = document.createElement('div'), a = document.createElement('div'); h.className = 'stHaze'; a.className = 'stMark'; $('hurt').parentNode.insertBefore(h, $('hurt')); $('floats').parentNode.insertBefore(a, $('cross')); return { h, a, t: 0, k: 0, src: null, x: 0, z: 0, on: false }; }); },
  hit(src, dmg) {
    const me = G.player; if (!me || !src || src === me || !src.pos) return; if (!this.list) this.make();
    // the same opponent again: his mark starts over. A new one takes a free mark, or the oldest
    let s = this.list.find(x => x.on && x.src === src); if (!s) { s = this.list[0]; for (const x of this.list) if (!x.on) { s = x; break; } else if (x.t < s.t) s = x; }
    s.src = src; s.x = src.pos.x; s.z = src.pos.z; s.t = this.LIFE; s.k = clamp(0.45 + dmg / 260, 0.5, 1); s.on = true;
  },
  clear() { if (this.list) for (const s of this.list) this.hide(s); },
  hide(s) { s.on = false; s.t = 0; s.src = null; s.h.style.opacity = s.a.style.opacity = 0; },
  update(dt) {
    if (!this.list || !G.player) return; const me = G.player, W = innerWidth, H = innerHeight;
    for (const s of this.list) {
      if (!s.on) continue; s.t -= dt; if (s.t <= 0 || !me.alive) { this.hide(s); continue; }
      const a = -wrapAngle(Math.atan2(s.x - me.pos.x, s.z - me.pos.z) - G.camYaw), n = Math.sin(a), c = Math.cos(a), f = Math.min(1, s.t / 0.55), front = clamp((Math.abs(a) - 0.35) / 0.5, 0, 1); // a: 0 = in front of you, right is positive
      const e = Math.min(W / 2 / Math.max(1e-3, Math.abs(n)), H / 2 / Math.max(1e-3, Math.abs(c)));
      s.h.style.transform = `translate(${(W / 2 + n * e).toFixed(0)}px,${(H / 2 - c * e).toFixed(0)}px) rotate(${a.toFixed(3)}rad)`; s.h.style.opacity = (f * s.k * (0.45 + 0.55 * front)).toFixed(3); // (weaker from the front: you see that one coming)
      s.a.style.transform = `translate(${(W / 2 + n * 118).toFixed(1)}px,${(H / 2 - c * 118).toFixed(1)}px) rotate(${a.toFixed(3)}rad) scale(${(1 + 0.35 * Math.max(0, s.t - this.LIFE + 0.12) / 0.12).toFixed(2)})`; s.a.style.opacity = (f * front).toFixed(3);
    }
  }
};
const Catches = {
  WORD: { burn: ['Burning', '#ff9a3a'], bleed: ['Bleeding', '#ff6a6a'], poison: ['Poisoned', '#9fe06a'], rend: ['Armor broken', '#ffc27a'], weaken: ['Weakened', '#e7a0b4'], wither: ['Withered', '#c7a0ff'], chill: ['Chilled', '#8fd8ff'], rupture: ['Open wound', '#ff6a6a'] },
  LIFE: 1.5, GAP: 3, box: null, list: [], seen: new Map(),
  clear() { for (const x of this.list) x.el.remove(); this.list = []; this.seen.clear(); },
  look(f, tell) { // what is new on this fighter since the last picture
    let S = this.seen.get(f); if (!S) this.seen.set(f, S = {});
    for (const k in this.WORD) { const on = f.alive && f.has(k), s = S[k] || (S[k] = { on: false, t: -9 }); if (on && !s.on && tell && G.time - s.t > this.GAP) { s.t = G.time; this.say(f, k); } s.on = on; }
  },
  say(f, k) {
    if (Opt.v.words !== 'on') return; // (user, 2026-12-31: only damage and its kind pop up; what you suffer from stands in the row of signs below)
    if (f !== G.player) return Nums.add(f, this.WORD[k][0], 'catch ' + k); // (on the one you hit it stands among your numbers)
    if (!this.box) { this.box = document.createElement('div'); this.box.className = 'catches'; $('floats').appendChild(this.box); }
    const el = document.createElement('div'); el.className = 'catchW'; el.style.color = this.WORD[k][1]; el.innerHTML = `<i>${FX[k].icon}</i>${this.WORD[k][0]}`; this.box.appendChild(el); this.list.push({ el, t: 0 }); while (this.list.length > 4) this.list.shift().el.remove();
  },
  update(dt) {
    const me = G.player; if (!me || G.state !== 'fight') return; this.look(me, true); const t = G.playerTarget; if (t && t.alive && t !== me) this.look(t, G.time - (G.playerTargetT || 0) < 0.6);
    for (let i = this.list.length - 1; i >= 0; i--) { const x = this.list[i]; x.t += dt; if (x.t > this.LIFE) { x.el.remove(); this.list.splice(i, 1); } else if (x.t > this.LIFE - 0.35) x.el.style.opacity = (this.LIFE - x.t) / 0.35; }
    if (!this.list.length) return; const p = screenOf(new V3(me.pos.x, me.pos.y + 1.75 * MODEL_S, me.pos.z)); if (!p) { this.box.style.display = 'none'; return; }
    const u = Math.max(1, HudEdit.unit() * 0.8); this.box.style.display = ''; this.box.style.transform = `translate(${(p.x - 150 * u).toFixed(1)}px,${p.y.toFixed(1)}px) scale(${u.toFixed(2)})`;
  }
};
const Recap = {
  KEEP: 15, SHOW: 7, list: [], t: 0, up: true,
  // what: 'light', 'heavy', 'burn', 'bleed', 'poison' or the id of a skill
  add(src, dmg, what) { const n = G.time; this.list.push({ src, dmg, what: what || '', wid: src ? src.wid : '', t: n, held: !!(G.player && (G.player.has('stun') || G.player.reeling())) }); while (this.list.length && (n - this.list[0].t > this.KEEP || this.list.length > 120)) this.list.shift(); },
  byId: null, skill(id) { if (!this.byId) { this.byId = new Map(); for (const w in WEAPONS) for (const a of WEAPONS[w].pool || []) this.byId.set(a.id, a); } return this.byId.get(id); },
  name(what) { const a = this.skill(what); return a ? a.name : { light: 'Light attack', heavy: 'Heavy attack', burn: 'Burning', bleed: 'Bleeding', poison: 'Poison', ballista: 'Ballista bolt' }[what] || 'Hit'; },
  icon(x) { const a = this.skill(x.what); if (a) return a.icon; if (FX[x.what]) return FX[x.what].icon; if (x.what === 'ballista') return '🏹'; return x.src && !x.src.beast ? wIc(x.wid) : '💥'; },
  show(src) {
    const now = G.time, sum = new Map(); let all = 0;
    for (const h of this.list) { if (now - h.t > this.KEEP) continue; const key = (h.src ? h.src.id : '') + '|' + h.what + (h.what === 'light' || h.what === 'heavy' ? h.wid : ''), x = sum.get(key) || { src: h.src, what: h.what, wid: h.wid || (h.src && h.src.wid), n: 0, d: 0 }; x.n++; x.d += h.dmg; sum.set(key, x); all += h.dmg; }
    const last = this.list[this.list.length - 1], L = this.list.filter(h => now - h.t <= this.KEEP), me = this.me || {}, part = (fn) => L.reduce((s, h) => s + (fn(h) ? h.dmg : 0), 0); this.list = []; if (!all) return; const top = [...sum.values()].sort((a, b) => b.d - a.d).slice(0, 5), who = new Set([...sum.values()].map(x => x.src).filter(Boolean)).size, many = who > 1, el = $('recap');
    const r = { by: src ? src.name : '', wid: src && !src.beast ? src.wid : '', last: last ? this.name(last.what) : '', all, who, secs: L.length ? now - L[0].t : 0, held: part(h => h.held), heavy: part(h => h.what === 'heavy'), dot: part(h => ['burn', 'bleed', 'poison'].includes(h.what)), tired: !!me.tired, pots: me.pots | 0, left: src && src.alive && !src.beast ? Math.ceil(src.hp) : 0, me: G.player.wids.map(w => WEAPONS[w].name.toLowerCase()).join(' and '), mode: G.war ? 'Team war' : G.warm ? 'Warm-up' : G.ffa ? 'Free for all' : G.teamSize === 1 || G.soloMatch === 1 || (Net.q && Net.q.mode === 1) ? 'Duel' : 'Arena', rows: top.map(x => ({ what: x.what, wid: x.wid, name: this.name(x.what), n: x.n, d: x.d, src: x.src ? x.src.name : '' })) }; r.tip = Deaths.tip(r); Deaths.add(r);
    el.innerHTML = `<div class="rcH">${src ? `<b style="color:${cssOf(src)}">${src.name}</b> took you down${last ? ` with <u>${this.name(last.what)}</u>` : ''}` : 'What took you down'}</div>` + top.map(x => `<div class="rcR"><span class="rcI">${this.icon(x)}</span><span class="rcN">${this.name(x.what)}${x.n > 1 ? ` <s>× ${x.n}</s>` : ''}${many && x.src ? ` <em style="color:${cssOf(x.src)}">${x.src.name}</em>` : ''}</span><i><q style="width:${Math.round(x.d / top[0].d * 100)}%"></q></i><b>${x.d}</b></div>`).join('') +
      `<div class="rcF">${all} damage in ${this.KEEP} s${src && src.alive && !src.beast ? ` · ${src.name} had ${Math.ceil(src.hp)} health left` : ''}</div>${r.tip ? `<div class="rcT">${r.tip}</div>` : ''}`;
    el.classList.add('side', 'on'); this.t = this.SHOW; // (always at the left edge: in the middle the scoreboard of a lost round lay on top of it. It stays in Your deaths: mastery.js)
  },
  clear() { this.list = []; this.t = 0; $('recap').classList.remove('on'); },
  update(dt) { const up = !!(G.player && G.player.alive); if (up) { const p = G.player, m = this.me || (this.me = {}); m.tired = p.has('exhaust') || p.stamina < 12; m.pots = p.potions; } if (up && !this.up) this.clear(); this.up = up; if (this.t > 0 && (this.t -= dt) <= 0) $('recap').classList.remove('on'); }
};
