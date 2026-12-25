'use strict';
// ================= what a hit feels like, for the two it concerns (user, 2026-12-24) =================
// ---- oomph: under the sound of the weapon a dull blow on the body, and now and then the breath it knocks out. Only for hits you give or take, each screen for itself (nobody else's fight is heard louder).
// Made by SoundMaker/design_oomph.py. The big grunt of a full stagger stays what it was (poise.js); no breath on top of that one.
Object.assign(Samples.sets, { oo_b: 5, oo_m: 6, oo_f: 4, cf_h: 4, cf_k: 3, cf_d: 2 });
SOUNDS.oomph = Object.assign((S, d, t) => Samples.put(S, d, t, 'oo_b'), { reverb: 0.08, ref: 3 });
SOUNDS.oofM = Object.assign((S, d, t) => Samples.put(S, d, t, 'oo_m'), { reverb: 0.12, ref: 3 });
SOUNDS.oofF = Object.assign((S, d, t) => Samples.put(S, d, t, 'oo_f'), { reverb: 0.12, ref: 3 });
// Only for you (made by SoundMaker/design_confirm.py): a short dry knock when your blow has landed, two when it was the last one, two low drums when one of your team has fallen
for (const [k, s] of [['landed', 'cf_h'], ['slew', 'cf_k'], ['mateDown', 'cf_d']]) SOUNDS[k] = Object.assign((S, d, t) => Samples.put(S, d, t, s), { reverb: 0, ref: 3 });
const Confirm = {
  VOL: { landed: 0.32, slew: 0.6, mateDown: 0.5 }, t: 0,
  play(k, v = 1) { Net.mute++; try { Sfx.play(k, this.VOL[k] * v); } finally { Net.mute--; } },
  hit(n) { const now = performance.now(); if (n & HIT.KILL) { this.t = now; return this.play('slew'); } if (n & HIT.QUIET || now - this.t < 70) return; this.t = now; this.play('landed', n & HIT.BIG ? 1.35 : 1); } // (burning and other small bites stay silent)
};
const Oomph = {
  VOL: { give: 0.6, take: 0.75, big: 1.35, breathGive: 0.28, breathTake: 0.4 }, GAP: 1.5, BIG_GAP: 0.8, SOME: 0.7, // (a light blow takes the breath 7 times out of 10, and never twice within 1.5 s)
  hit(src, tgt, big) {
    const me = G.player; if (!me || (src !== me && tgt !== me) || !tgt.chest) return; const V = this.VOL, k = big ? V.big : 1;
    this.play(tgt, 'oomph', (tgt === me ? V.take : V.give) * k);
    if (tgt.beast || tgt.hp <= 0 || G.time - (tgt._oofT ?? -99) < (big ? this.BIG_GAP : this.GAP) || (!big && Math.random() > this.SOME)) return; tgt._oofT = G.time;
    setTimeout(() => { if (tgt.alive && G.time - (tgt._gruntT ?? -99) > 0.4) this.play(tgt, tgt.look && tgt.look.body === 1 ? 'oofF' : 'oofM', (tgt === me ? V.breathTake : V.breathGive) * k); }, 45); // (the breath follows the blow)
  },
  play(f, name, vol) { Net.mute++; try { Sfx3At(f.chest(), name, vol); } finally { Net.mute--; } }
};

// ---- a small mark on the crosshair: your blow, shot or spell has landed (a blade's mark is a little smaller). Gold for a headshot or critical hit, red ticks around it for a heavy blow, all red when it was the last one.
// With it goes the knock above, the crosshair opens for a moment, and the bar of the one you hit jumps
const HIT = { FAR: 1, QUIET: 2, CRIT: 4, KILL: 8, BIG: 16, SHIELD: 32 };
G.hitmarker = (n = 0, tgt) => {
  if (!(n & HIT.SHIELD)) Confirm.hit(n); const el = tgt && !(n & HIT.QUIET) && $('pl_' + tgt.id); if (el) { el.classList.remove('struck'); void el.offsetWidth; el.classList.add('struck'); }
  const c = $('cross'); c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); const h = $('hitmark'); h.className = ''; void h.offsetWidth; h.className = 'on' + (n & HIT.FAR ? ' far' : '') + (n & HIT.BIG ? ' big' : '') + (n & HIT.SHIELD ? ' shield' : '') + (n & HIT.KILL ? ' kill' : n & HIT.CRIT ? ' crit' : ''); };

// ---- damage numbers: only yours (what you deal, and what happens to you), in a stack to the right of the enemy's health bar; the newest is beside the bar and pushes the older ones up.
// Your own (damage taken, your dodges and blocks) stand to the left of you.
const Nums = {
  LIFE: 1.5, FADE: 0.35, MOST: 6, stacks: new Map(),
  mine(f, src) { const p = G.player; return !!p && (f === p || src === p); },
  add(f, text, cls) {
    let s = this.stacks.get(f); if (!s) { const el = document.createElement('div'); el.className = 'nums' + (f === G.player ? ' me' : ''); $('floats').appendChild(el); this.stacks.set(f, s = { el, list: [] }); }
    // burning, bleeding and healing come in many small bites: they add up in one line
    const last = s.list[s.list.length - 1], n = parseInt(text, 10); if (last && last.cls === cls && (cls === 'burn' || cls === 'bleed' || cls === 'heal') && last.t < 0.9 && Number.isFinite(n)) { last.n += n; last.t = 0; last.el.textContent = (cls === 'heal' ? '+' : '') + last.n; return; }
    if (last && last.text === text && !/\d/.test(text) && last.t < 0.5) { last.t = 0; return; } // (the same word twice at once: one line)
    const el = document.createElement('div'); el.className = 'float ' + cls; el.textContent = text; s.el.appendChild(el); s.list.push({ el, t: 0, cls, text, n });
    while (s.list.length > this.MOST) s.list.shift().el.remove();
  },
  clear() { for (const s of this.stacks.values()) s.el.remove(); this.stacks.clear(); },
  update(dt) {
    for (const [f, s] of this.stacks) {
      for (let i = s.list.length - 1; i >= 0; i--) { const x = s.list[i]; x.t += dt; if (x.t > this.LIFE) { x.el.remove(); s.list.splice(i, 1); } else if (x.t > this.LIFE - this.FADE || x.o) x.el.style.opacity = x.o = Math.min(1, (this.LIFE - x.t) / this.FADE); }
      if (!s.list.length || f.dropped) { s.el.remove(); this.stacks.delete(f); continue; }
      const u = Math.max(1, HudEdit.unit() * 0.8), own = f === G.player, p = own ? screenOf(new V3(f.pos.x, f.pos.y + 1.45 * MODEL_S, f.pos.z)) : screenOf(new V3(f.pos.x, f.pos.y + (f.plateY || (2.35 - DUCK.cam[f.low] * 1.3) * MODEL_S), f.pos.z)); if (!p) { s.el.style.display = 'none'; continue; }
      let x = p.x - 70 * u, y = p.y;
      if (!own) { const k = plateScale(f), b = this.bar(f); x = p.x + b.w / 2 * k + 7 * u; y = p.y - b.h / 2 + (b.y - b.h / 2) * k; }
      s.el.style.display = ''; s.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(own ? u : u * clamp(plateScale(f) / u, 0.85, 1.1)).toFixed(3)})`;
    }
  },
  // where the bar sits inside the plate (its own size, before it is scaled)
  bar(f) { const el = $('pl_' + f.id), c = el && el.offsetHeight ? el.querySelector('.plBar') : null; if (c) f._bar = { w: el.offsetWidth, h: el.offsetHeight, y: el.querySelector('.plCol').offsetTop + c.offsetTop + c.offsetHeight / 2 }; return f._bar || { w: 129, h: 66, y: 22 }; }
};

// ---- the ice block of the ice gauntlet shows how much it still holds, to the one inside and to everybody else
const IceBars = {
  els: new Map(),
  clear() { for (const e of this.els.values()) e.remove(); this.els.clear(); },
  update() {
    for (const [f, e] of this.els) if (!G.fighters.includes(f) || !f.alive || !f.has('tomb') || !f.st.tomb.n) { e.remove(); this.els.delete(f); }
    for (const f of G.fighters) {
      const s = f.alive && f.has('tomb') && f.st.tomb; if (!s || !s.n) continue;
      let e = this.els.get(f); if (!e) { e = document.createElement('div'); e.className = 'iceBar'; e.innerHTML = '<i></i><b></b>'; $('floats').appendChild(e); this.els.set(f, e); }
      const d = camera.position.distanceTo(f.pos), p = d > 48 ? null : screenOf(new V3(f.pos.x, f.pos.y + 2.35 * MODEL_S, f.pos.z)); e.style.display = p ? '' : 'none'; if (!p) continue;
      const left = Math.ceil(SHELL_HP * s.n / 100); if (e._n !== left) { if (e._n > left) { e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); } e._n = left; e.firstChild.style.width = s.n + '%'; e.lastChild.textContent = `${left} / ${SHELL_HP}`; }
      e.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y + 5).toFixed(1)}px) scale(${Math.max(0.8, plateScale(f)).toFixed(3)}) translate(-50%, 0)`;
    }
  }
};

// ---- (duels and small teams only: in the big wars nobody needs the lists, user 2026-12-24) everybody in one row beside the score: a round badge with the weapon in hand, its rim is the health left. Whoever falls is crossed off; when it is one of your team you are told
const Faces = {
  build() {
    const row = (team) => G.war ? [] : G.fighters.filter(x => !x.gone && !x.boss && (G.ffa ? (team === 0 ? x === G.player : x !== G.player) : x.team === team)), L = [row(0), row(1)], most = Math.max(L[0].length, L[1].length), many = most > 5;
    this.list = []; L.forEach((l, i) => { const el = $(i ? 'faceR' : 'faceL'); el.className = 'faces' + (many ? ' many' : ''); el.style.setProperty('--n', Math.min(5, most)); el.replaceChildren(...l.map(f => { const d = document.createElement('div'); d.className = 'fc' + (f === G.player ? ' me' : ''); d.title = f.name; d.style.setProperty('--t', TEAM_CSS[f.team]); d.innerHTML = '<span></span>'; this.list.push({ f, d, up: f.alive, hp: -1, w: '' }); return d; })); });
    $('mateMsg').className = '';
  },
  update() {
    for (const x of this.list || []) {
      const f = x.f, up = f.alive, hp = up ? Math.ceil(f.hp / f.maxHp * 50) * 2 : 0;
      if (x.w !== f.wid) { x.w = f.wid; x.d.firstChild.innerHTML = wIc(f.wid); } if (x.hp !== hp) { x.hp = hp; x.d.style.setProperty('--hp', hp + '%'); }
      if (x.dead === !up) continue; x.dead = !up; x.d.classList.toggle('dead', !up);
      if (!up && x.up && G.state === 'fight' && !G.ffa && !G.war && f !== G.player && f.team === G.player.team) { const m = $('mateMsg'); m.textContent = f.name + ' is down'; m.className = ''; void m.offsetWidth; m.className = 'on'; Confirm.play('mateDown'); }
      x.up = up;
    }
  }
};
