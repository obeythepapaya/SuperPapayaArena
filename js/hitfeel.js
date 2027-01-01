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
// Plays a small animation of the screen from its start again. (The usual way, asking the page for a size in between, makes the browser lay out the whole page on the spot: up to 14 ms in the middle of a fight.
// Here the mark is taken off in this picture and put back in the next one.) go(element, its class or classes, how long it lasts in s, true = the element has no other classes)
const Again = {
  n: 0, line: [], on: new Map(),
  put(el, cls, all) { if (all) el.className = cls; else el.classList.add(cls); }, off(el, cls, all) { if (all) el.className = ''; else el.classList.remove(cls); },
  go(el, cls, s = 0.5, all = false) {
    if (!el) return; const was = this.on.get(el); this.line = this.line.filter(x => x.el !== el);
    if (was || (all ? el.className : el.classList.contains(cls))) { this.off(el, was ? was.cls : cls, all); this.on.delete(el); this.line.push({ el, cls, s, all, n: this.n }); } else { this.put(el, cls, all); this.on.set(el, { cls, all, t: s }); }
  },
  update(dt) {
    this.n++; if (this.line.length) this.line = this.line.filter(x => { if (x.n > this.n - 2) return true; this.put(x.el, x.cls, x.all); this.on.set(x.el, { cls: x.cls, all: x.all, t: x.s }); return false; });
    for (const [el, o] of this.on) if ((o.t -= dt) < 0) { this.off(el, o.cls, o.all); this.on.delete(el); }
  }
};
const HIT = { FAR: 1, QUIET: 2, CRIT: 4, KILL: 8, BIG: 16, SHIELD: 32 };
G.hitmarker = (n = 0, tgt) => {
  if (!(n & HIT.SHIELD)) Confirm.hit(n); const el = tgt && !(n & HIT.QUIET) && $('pl_' + tgt.id); if (el) Again.go(el, 'struck', 0.25);
  Again.go($('cross'), 'hit', 0.2); Again.go($('hitmark'), 'on' + (n & HIT.FAR ? ' far' : '') + (n & HIT.BIG ? ' big' : '') + (n & HIT.SHIELD ? ' shield' : '') + (n & HIT.KILL ? ' kill' : n & HIT.CRIT ? ' crit' : ''), 0.4, true); };

// ---- the kind of damage as a small sign beside the number (user, 2026-12-31: "needs to turn into a icon"); our own drawings
const DSIGN = {
  slash: ['#efe6d2', '<path d="M1.500 19.500C12 26 27 14 20.500 .8 20 10 12.500 17 1.500 19.500Z"/>'],
  crush: ['#ffa04d', '<path d="M4.8 17.2L-2.4 12.5L6.2 13.0L3.7 5.7L9.8 10.4L12.0 0.7L14.2 10.4L20.3 5.7L17.8 13.0L26.4 12.5L19.2 17.2Z"/><path d="M8.2 17.2L4.8 14.9L8.9 15.0L7.9 11.5L10.8 13.6L12.0 9.0L13.2 13.6L16.1 11.5L15.1 15.0L19.2 14.9L15.8 17.2Z" fill="#fff0c0"/><path d="M-.5 18.800h9l1.800 2.200 2.200-2.200h12v2.600H14l-3.300 3-3-3H-.5z" fill="#ffd9a8"/>'],  // (a blast where something hits the ground)
  thrust: ['#cfe0ff', '<g transform="rotate(45 12 12)"><path d="M12-1 17 8.500 13.700 12h-3.400L7 8.500Z"/><path d="M10.700 13h2.600v12h-2.600z"/><path d="M8 13.200h8v2H8z"/></g>'],
  void: ['#c894ff', '<path d="M12 1.500A10.500 10.500 0 1 1 1.500 12h3.800A6.700 6.700 0 1 0 12 5.300Z"/><circle cx="12" cy="12" r="3.600"/>'],
  ice: ['#8fe3ff', '<g fill="none" stroke="#8fe3ff" stroke-width="2.400" stroke-linecap="round"><path d="M12 1.500v21M2.900 6.750l18.200 10.500M21.100 6.750 2.900 17.250"/><path d="M9 3.800l3 2.800 3-2.800M9 20.200l3-2.800 3 2.800M2.800 10.600l4-1.200-.9-4M21.200 13.400l-4 1.200.9 4M21.200 10.600l-4-1.200.9-4M2.800 13.400l4 1.200-.9 4"/></g>'],
  fire: ['#ff9445', '<path d="M12.500 1C13.500 6 19.500 8.500 19.500 15A7.500 7.500 0 0 1 4.500 15C4.500 11.500 6.500 9.500 7.500 7.500 8.300 9.500 9.200 10.200 10 10.500 9.500 7 10.500 3.500 12.500 1Z"/><path d="M12.200 12.500c.6 2 2.800 2.800 2.800 5a3 3 0 0 1-6 0c0-2 2-3 3.200-5Z" fill="#ffe08a"/>'],
  life: ['#93ff9f', '<path d="M9.500 2.500h5v7h7v5h-7v7h-5v-7h-7v-5h7Z"/>'],
  bleed: ['#ff6a60', '<path d="M12 1.500C16.500 8 19 11 19 15A7 7 0 0 1 5 15C5 11 7.500 8 12 1.500Z"/>'],
  poison: ['#bfe356', '<circle cx="9" cy="15" r="7"/><circle cx="18" cy="8.500" r="4"/><circle cx="10.500" cy="4" r="2.500"/>']
};
{ const st = document.createElement('style'); st.textContent = Object.entries(DSIGN).map(([k, [c, p]]) => `.dt.${k}{background-image:url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 26 26" fill="${c}">${p}</svg>`)}")}`).join(''); document.head.appendChild(st); }

// ---- damage numbers: only yours (what you deal, and what happens to you), to the right of the enemy's health bar above the head (user, 2026-12-31); the newest stands beside the bar and pushes the older ones up.
// Your own (damage taken, your dodges and blocks) stand to the left of you.
const Nums = {
  LIFE: 1.5, FADE: 0.35, MOST: 4, stacks: new Map(),
  mine(f, src) { const p = G.player; return !!p && (f === p || src === p); },
  add(f, text, cls, type = '') {
    let s = this.stacks.get(f); if (!s) { const el = document.createElement('div'); el.className = 'nums' + (f === G.player ? ' me' : ''); $('floats').appendChild(el); this.stacks.set(f, s = { el, list: [] }); }
    // burning, bleeding and healing come in many small bites: they add up in one line
    const last = s.list[s.list.length - 1], n = parseInt(text, 10); if (last && last.cls === cls && last.type === type && (cls === 'burn' || cls === 'bleed' || cls === 'heal') && last.t < 0.9 && Number.isFinite(n)) { last.n += n; last.t = 0; last.el.firstChild.textContent = (cls === 'heal' ? '+' : '') + last.n; return; }
    if (last && last.text === text && !/\d/.test(text) && last.t < 0.5) { last.t = 0; return; } // (the same word twice at once: one line)
    const el = document.createElement('div'); el.className = 'float ' + cls; el.appendChild(document.createTextNode(text)); if (type) { const k = document.createElement('i'); k.className = 'dt ' + type.toLowerCase(); k.title = type; el.appendChild(k); } s.el.appendChild(el); s.list.push({ el, t: 0, cls, text, n, type });
    while (s.list.length > this.MOST) s.list.shift().el.remove();
  },
  clear() { for (const s of this.stacks.values()) s.el.remove(); this.stacks.clear(); },
  update(dt) {
    for (const [f, s] of this.stacks) {
      for (let i = s.list.length - 1; i >= 0; i--) { const x = s.list[i]; x.t += dt; if (x.t > this.LIFE) { x.el.remove(); s.list.splice(i, 1); } else if (x.t > this.LIFE - this.FADE || x.o) x.el.style.opacity = x.o = Math.min(1, (this.LIFE - x.t) / this.FADE); }
      if (!s.list.length || f.dropped) { s.el.remove(); this.stacks.delete(f); continue; }
      const u = Math.max(1, HudEdit.unit() * 0.8), own = f === G.player, p = own ? screenOf(new V3(f.pos.x, f.pos.y + 1.45 * MODEL_S, f.pos.z)) : screenOf(new V3(f.pos.x, f.pos.y + (f.plateY || (2.35 - DUCK.cam[lowLook(f)] * 1.3) * MODEL_S), f.pos.z)); if (!p) { s.el.style.display = 'none'; continue; }
      let x = p.x - 70 * u, y = p.y;
      if (!own) { const k = plateScale(f), b = this.bar(f); x = p.x + (b.x - b.w / 2) * k + 6 * u; y = p.y - b.h / 2 + (b.y - b.h / 2) * k; }
      s.el.style.display = ''; s.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(own ? u : u * clamp(plateScale(f) / u, 0.85, 1.1)).toFixed(3)})`;
    }
  },
  // where the bar ends inside the plate (its own size, before it is scaled)
  // (measured only when something in the plate can have changed its size: asking every picture made the browser lay out the page every picture)
  bar(f) { const el = $('pl_' + f.id); if (!el || el.style.display === 'none') return f._bar || { w: 129, h: 66, y: 22, x: 127 }; const st = el._st || (el._st = el.querySelector('.plSt')), key = (st ? st.childElementCount : 0) + '|' + innerWidth + '|' + innerHeight, B = el._bars || (el._bars = {}); if (B[key]) return f._bar = B[key];
    const c = el.offsetHeight ? el.querySelector('.plBar') : null; if (c) { const q = el.querySelector('.plCol'); f._bar = B[key] = { w: el.offsetWidth, h: el.offsetHeight, y: q.offsetTop + c.offsetTop + c.offsetHeight / 2, x: c.offsetLeft + c.offsetWidth }; } return f._bar || { w: 129, h: 66, y: 22, x: 127 }; }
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
      const left = Math.ceil(SHELL_HP * s.n / 100); if (e._n !== left) { if (e._n > left) Again.go(e, 'hit', 0.4); e._n = left; e.firstChild.style.width = s.n + '%'; e.lastChild.textContent = `${left} / ${SHELL_HP}`; }
      e.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y + 5).toFixed(1)}px) scale(${Math.max(0.8, plateScale(f)).toFixed(3)}) translate(-50%, 0)`;
    }
  }
};

// ---- (duels and small teams only: in the big wars nobody needs the lists, user 2026-12-24) everybody in one row beside the score: a round badge with the weapon in hand, its rim is the health left. Whoever falls is crossed off; when it is one of your team you are told
const Faces = {
  build() {
    const row = (team) => G.war || G.jeddy ? [] : G.fighters.filter(x => !x.gone && !x.boss && (G.ffa ? (team === 0 ? x === G.player : x !== G.player) : x.team === team)), L = [row(0), row(1)], most = Math.max(L[0].length, L[1].length), many = most > 5;
    this.list = []; L.forEach((l, i) => { const el = $(i ? 'faceR' : 'faceL'); el.className = 'faces' + (many ? ' many' : ''); el.style.setProperty('--n', Math.min(5, most)); el.replaceChildren(...l.map(f => { const d = document.createElement('div'); d.className = 'fc' + (f === G.player ? ' me' : ''); d.title = f.name; d.style.setProperty('--t', TEAM_CSS[f.team]); d.innerHTML = '<span></span>'; this.list.push({ f, d, up: f.alive, hp: -1, w: '' }); return d; })); });
    $('mateMsg').className = '';
  },
  update() {
    for (const x of this.list || []) {
      const f = x.f, up = f.alive, hp = up ? Math.ceil(f.hp / f.maxHp * 50) * 2 : 0;
      if (x.w !== f.wid) { x.w = f.wid; x.d.firstChild.innerHTML = wIc(f.wid); } if (x.hp !== hp) { x.hp = hp; x.d.style.setProperty('--hp', hp + '%'); }
      if (x.dead === !up) continue; x.dead = !up; x.d.classList.toggle('dead', !up);
      if (!up && x.up && G.state === 'fight' && !G.ffa && !G.war && f !== G.player && f.team === G.player.team) { const m = $('mateMsg'); m.textContent = f.name + ' is down'; Again.go(m, 'on', 2.5, true); Confirm.play('mateDown'); }
      x.up = up;
    }
  }
};
