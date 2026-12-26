'use strict';
// ================= looks and skins =================
// A look is one short text, "skin.body.tone.hair", kept in this browser and sent along with the weapons, so everybody sees it.
// A skin changes the armor, the leather, the metal and the color of everything you do (trails, skill effects, shots). It never changes the big
// pieces of team cloth, and never a number: friend and foe stay as easy to tell apart as before.
// Seeds are earned by finished games only. A full game online gives 8, a win 5 more, a strong game up to 2 more (15 at most), so the cheapest skin
// takes twenty wins or about thirty ordinary games; against bots it is half.
const SKINS = {
  std: { name: 'Plain steel', price: 0, about: 'What everybody starts with' },
  ember: { name: 'Ember Guard', price: 300, about: 'Soot-black plate, copper, sparks', armor: 0x4a403c, leather: 0x5a2416, dark: 0x241613, gold: 0xd8743a, steel: 0x9a8f88, fx: 0xff6a1e },
  frost: { name: 'Frostbound', price: 300, about: 'Pale steel and a cold light', armor: 0xa9bccb, leather: 0x2f4358, dark: 0x1c2733, gold: 0xdfeaf2, steel: 0xd6ecff, fx: 0x5cc4ff },
  thorn: { name: 'Greenwarden', price: 300, about: 'Mossy plate and old bronze', armor: 0x5a6e50, leather: 0x4a3c1e, dark: 0x232a1a, gold: 0xb39a4c, steel: 0xc4d0b8, fx: 0x58e06c },
  rose: { name: 'Rosethorn', price: 350, about: 'Rose gold over wine-red leather', armor: 0xd0b4b4, coat: 0xa04258, leather: 0x5c2036, dark: 0x2c141d, gold: 0xeba898, steel: 0xf0dada, fx: 0xff5fa8 },
  tide: { name: 'Deep Tide', price: 400, about: 'Sea-green metal, pearl trim', armor: 0x3f7f80, leather: 0x1d3f46, dark: 0x122629, gold: 0xd8efe6, steel: 0xbfe6e0, fx: 0x1fd0d8 },
  night: { name: 'Nightveil', price: 400, about: 'Black violet, almost no shine', armor: 0x3c3654, leather: 0x241d38, dark: 0x15111f, gold: 0x9a86d8, steel: 0xa79fca, fx: 0x8a5cff },
  venom: { name: 'Venom', price: 450, about: 'Black plate with a poison glow', armor: 0x2e3432, leather: 0x1e2a18, dark: 0x121810, gold: 0x9fd02a, steel: 0x8c9a86, fx: 0xb4f020, lit: 0.16 },
  oath: { name: 'Blood Oath', price: 500, about: 'Black and red, a blade that glows', armor: 0x2c2628, leather: 0x4a1016, dark: 0x180c0e, gold: 0xc23038, steel: 0x7c6a6c, fx: 0xff2a3a, lit: 0.22 },
  ghost: { name: 'Pale Ghost', price: 600, about: 'Bone white, and everything you do turns white', armor: 0xe6e4dc, leather: 0x9a958a, dark: 0x4c4a46, gold: 0xf4f0e2, steel: 0xffffff, fx: 0xf3f3f0, lit: 0.12 },
  papaya: { name: 'Papaya King', price: 750, about: 'Solid gold with a papaya glow', armor: 0xe0a53a, coat: 0xb8702c, leather: 0x7a2f1c, dark: 0x34160f, gold: 0xffc65a, steel: 0xffe0a0, fx: 0xff9a3c, lit: 0.18 }
};
const TONES = [0xe0b48f, 0xc69472, 0x9c6b4b, 0xf0c9a5, 0x7a4f35, 0x55341f], HAIRS = [0x2b2018, 0x5a3a1e, 0x8a6a3a, 0x1c1a1a, 0x6e6a64, 0x7a2f16, 0xc9a86a];
const Look = {
  parse(s) { // (whatever another player sends: only what exists gets through)
    const a = String(s || '').split('.'), n = (x, m) => clamp((x | 0) || 0, 0, m - 1); return { skin: Object.prototype.hasOwnProperty.call(SKINS, a[0]) ? a[0] : 'std', body: n(a[1], 2), tone: n(a[2], TONES.length), hair: n(a[3], HAIRS.length) };
  },
  text: (l) => [l.skin, l.body, l.tone, l.hair].join('.'), clean: (s) => Look.text(Look.parse(s)),
  bot() { const ids = Object.keys(SKINS), r = (n) => Math.floor(Math.random() * n); return [Math.random() < 0.15 ? ids[1 + r(ids.length - 1)] : 'std', r(2), r(TONES.length), r(HAIRS.length)].join('.'); } // (now and then a bot shows one off)
};
// what a fighter's skin says about [part], or the plain color. (Materials take their colors as light, not as paint: m = the same color for them, so black stays black)
for (const k in SKINS) { const s = SKINS[k], m = s.m = {}; for (const p of ['armor', 'leather', 'dark', 'gold', 'steel', 'fx']) if (s[p] != null) m[p] = new THREE.Color(s[p]).lerp(new THREE.Color(s[p]).convertSRGBToLinear(), 0.75).getHex(); }
const dyeOf = (f, part, plain) => { const s = f.look && SKINS[f.look.skin]; return !s ? plain : s.m[part] ?? s[part] ?? plain; };
const glowOf = (f, c) => (f.look && f.look.skin !== 'std' ? Dye.of(c, f.look.skin) : c); // (what shines on a weapon goes with the color of the effects)

// ---------- what you own ----------
const Purse = (() => {
  const KEY = 'papaya.look', P = { seeds: 0, own: ['std'], look: 'std.0.0.1', games: 0 };
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (Number.isFinite(o.seeds)) P.seeds = clamp(Math.floor(o.seeds), 0, 99999); if (Number.isFinite(o.games)) P.games = Math.max(0, Math.floor(o.games));
    if (Array.isArray(o.own)) P.own = ['std', ...Object.keys(SKINS).filter(k => k !== 'std' && o.own.includes(k))]; if (o.look) P.look = Look.clean(o.look); if (!P.own.includes(Look.parse(P.look).skin)) P.look = P.look.replace(/^[^.]*/, 'std');
  } catch (e) { }
  P.save = () => { try { localStorage.setItem(KEY, JSON.stringify({ seeds: P.seeds, own: P.own, look: P.look, games: P.games })); } catch (e) { } };
  P.set = (part, v) => { const l = Look.parse(P.look); l[part] = v; P.look = Look.text(l); P.save(); Net.gearChanged(); };
  P.buy = (id) => { const s = SKINS[id]; if (!s || P.own.includes(id) || P.seeds < s.price) return false; P.seeds -= s.price; P.own.push(id); P.set('skin', id); return true; };
  return P;
})();

// ---------- earning ----------
// Counted from what you did yourself: at least a minute and a half of fighting, and some damage or healing. Standing around pays nothing.
const PAY = { finish: 8, win: 5, best: 2, secs: 90, work: 400, stay: 300 };
{
  let secs = 0, base = 0, humans = false;
  const work = () => { const s = G.player && G.player.stats; return s ? s.dmg + s.heal : 0; };
  Purse.reset = () => { secs = 0; base = work(); humans = false; };
  Purse.earn = (won, whole) => { // -> how many seeds this game gave
    const did = work() - base, s = secs, online = humans; Purse.reset(); if (G.practice || s < PAY.secs || did < PAY.work) return 0;
    let n = PAY.finish; if (whole) { if (won) n += PAY.win; const mates = G.fighters.filter(f => !f.gone && f.team === G.player.team), most = Math.max(...mates.map(f => f.stats.dmg + f.stats.heal)); if (work() >= most) n += PAY.best; }
    if (!online) n = Math.floor(n / 2); Purse.seeds += n; Purse.games++; Purse.save(); return n;
  };
  Purse.tick = (dt) => {
    if (G.state !== 'fight' || !G.player || G.practice) return; secs += dt; if (!humans && G.fighters.some(f => f !== G.player && f.human && !f.gone)) humans = true;
    const w = work(); if (w < base) base = 0; // (the numbers began anew)
    if (typeof emptyWar === 'function' && emptyWar() && secs >= PAY.stay) { if (w - base >= PAY.work * 2) { const n = Purse.earn(false, false); if (n) G.msg('', `+${n} seeds for the time you fought here`, 2.5); } else secs = PAY.stay; } // (the endless battle pays every five minutes of real fighting)
  };
}

// ---------- the colors of what you do ----------
// While a fighter acts (moves, a shot or a pool of theirs is running), every effect color goes through their skin.
G.actor = null;
const Dye = {
  c: new THREE.Color(), h: {}, a: {}, memo: new Map(),
  hue(id) { return this.a[id] || (this.a[id] = this.c.setHex(SKINS[id].fx).getHSL({})); },
  of(hex, id) { // the same lightness, the skin's color; greys and whites stay what they are
    const k = id + hex; let v = this.memo.get(k); if (v != null) return v;
    const S = this.hue(id), h = this.c.setHex(hex).getHSL(this.h); if (h.s < 0.16) v = hex; else { const near = ((h.h - S.h + 1.5) % 1) - 0.5; this.c.setHSL((S.h + near * 0.1 + 1) % 1, S.s < 0.3 ? S.s : lerp(h.s, S.s, 0.7), S.s < 0.3 ? lerp(h.l, S.l, 0.6) : lerp(h.l, S.l, 0.35)); v = this.c.getHex(); }
    this.memo.set(k, v); return v;
  },
  id() { const f = G.actor; return f && f.look && f.look.skin !== 'std' ? f.look.skin : null; },
  now: null, // the skin of the effect being made right now
  with(id, fn) { const was = this.now; this.now = Object.prototype.hasOwnProperty.call(SKINS, id) && id !== 'std' ? id : null; try { return fn(); } finally { this.now = was; } }
};
G.as = (f, fn) => { const was = G.actor; G.actor = f; try { return fn(); } finally { G.actor = was; } };
{
  // everything drawn with the glow paint is dyed where that paint is mixed. Ice, stone, dust, healing and warnings on the ground keep their own colors
  const mat = Effects.prototype.mat; Effects.prototype.mat = function (color, op, additive) { return mat.call(this, Dye.now && Number.isInteger(color) ? Dye.of(color, Dye.now) : color, op, additive); };
  const PLAIN = new Set(['constructor', 'mat', 'wall', 'soft', 'puff', 'add', 'kill', 'update', 'clear', 'projMesh', 'gritHit', 'smoke', 'dust', 'heal', 'healPool', 'telegraph', 'rocks', 'crater', 'shards', 'iceCrust', 'megaSpike', 'hail', 'pylonHit', 'hookMesh', 'thrownAxe', 'fastBolt', 'voidOrb', 'blackHole', 'streak']);
  for (const m of Object.getOwnPropertyNames(Effects.prototype)) {
    const orig = Effects.prototype[m]; if (typeof orig !== 'function') continue;
    if (PLAIN.has(m)) { if (['heal', 'healPool', 'telegraph', 'smoke', 'dust', 'gritHit'].includes(m)) Effects.prototype[m] = function (...a) { return Dye.with(null, () => orig.apply(this, a)); }; continue; }
    Effects.prototype[m] = function (...a) { return Dye.now ? orig.apply(this, a) : Dye.with(Dye.id(), () => orig.apply(this, a)); };
  }
  const shoot = G.projectile; G.projectile = (f, o) => { const id = f.look && f.look.skin !== 'std' ? f.look.skin : null; if (id && o) { o = { ...o }; if (!o.color2) o.color2 = 0xffb040; /* (the trail) */ for (const k of ['color', 'color2']) if (Number.isInteger(o[k])) o[k] = Dye.of(o[k], id); } return shoot(f, o); };
  const dmg = G.damage; G.damage = (...a) => G.as(null, () => dmg(...a)); // (blood is blood)
  const later = G.later; G.later = (t, fn) => { const f = G.actor; return later(t, f ? () => G.as(f, fn) : fn); };
  const up = Fighter.prototype.update; Fighter.prototype.update = function (dt) { const was = G.actor; G.actor = this; try { return up.call(this, dt); } finally { G.actor = was; } };
  const anim = Fighter.prototype.animate; Fighter.prototype.animate = function (dt) { const was = G.actor; G.actor = this; try { return anim.call(this, dt); } finally { G.actor = was; } }; // (each screen draws the flames on hands and staffs by itself)
  const burn = G.hazardFx; G.hazardFx = (h, dt) => Dye.with(h.skin, () => burn(h, dt));
  const press = Fighter.prototype.press; Fighter.prototype.press = function (...a) { const was = G.actor; G.actor = this; try { return press.apply(this, a); } finally { G.actor = was; } };
}

// ---------- the page ----------
const LookUI = (() => {
  let f = null, at = null, turn = 0.5, spin = 0, swing = 1.2, sel = null, note = '';
  const css = (h) => '#' + h.toString(16).padStart(6, '0'), pod = '<i class="seed"></i>';
  function dress() { // the fighter on show, wearing what is selected
    if (f) { G.as(null, () => dropFighter(f)); f = null; }
    const l = Look.parse(Purse.look); if (sel) l.skin = sel; f = new Fighter(0, G.playerWeapons.slice(), 'You', false, null, Look.text(l)); at = G.map.spawns(0, 0); f.reset(at.p.clone(), at.yaw + turn); scene.add(f.group); Human.near(f, true); G.show = f;
  }
  function draw() {
    const l = Look.parse(Purse.look), on = sel || l.skin, dots = (part, list) => list.map((c, i) => `<button class="lkDot${l[part] === i ? ' on' : ''}" data-p="${part}" data-v="${i}" style="background:${css(c)}" aria-label="${part} ${i + 1}"></button>`).join('');
    $('lkSeeds').innerHTML = `${pod}<b>${Purse.seeds}</b> seeds`;
    $('lkBody').innerHTML = `<div class="lkRow"><span class="lbl">Body</span><button class="lkOpt${l.body === 0 ? ' on' : ''}" data-p="body" data-v="0">Male</button><button class="lkOpt${l.body === 1 ? ' on' : ''}" data-p="body" data-v="1">Female</button></div><div class="lkRow"><span class="lbl">Skin</span>${dots('tone', TONES)}</div><div class="lkRow"><span class="lbl">Hair</span>${dots('hair', HAIRS)}</div>`;
    $('lkGrid').innerHTML = Object.entries(SKINS).map(([id, s]) => { const own = Purse.own.includes(id), c = [s.armor ?? 0x7a7f88, s.leather ?? 0x5a3d28, s.gold ?? 0xd8b25a, s.fx ?? 0xffffff]; return `<button class="lkSkin${on === id ? ' sel' : ''}${own ? ' own' : ''}" data-s="${id}"><span class="lkSw">${c.map(x => `<i style="background:${css(x)}"></i>`).join('')}</span><b>${s.name}</b><small>${l.skin === id ? 'Wearing' : own ? 'Yours' : pod + s.price}</small></button>`; }).join('');
    const s = SKINS[on], own = Purse.own.includes(on), short = s.price - Purse.seeds, b = $('lkGo');
    $('lkName').textContent = s.name; $('lkAbout').textContent = s.about + (s.price ? '. Armor on melee weapons; cloth and leather in these colors on magic and musket.' : ''); b.disabled = !own && short > 0; b.textContent = l.skin === on ? 'Wearing' : own ? 'Wear it' : short > 0 ? `${short} seeds to go` : `Get it for ${s.price}`; if (l.skin === on) b.disabled = true;
    $('lkNote').textContent = note || (own ? '' : `About ${Math.ceil(s.price / 11)} online games. Colors only: it does not make you stronger.`); note = '';
  }
  function init() {
    $('goLook').onclick = () => { sel = null; showPage('pgLook'); }; $('lookBack').onclick = () => showPage('pgHome');
    $('pgLook').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; Sfx.init();
      if (b.dataset.p) { Purse.set(b.dataset.p, +b.dataset.v); Sfx.play('tick', 0.5); } else if (b.dataset.s) { sel = b.dataset.s; Sfx.play('tick', 0.5); }
      else if (b.id === 'lkGo') { const id = sel || Look.parse(Purse.look).skin; if (Purse.own.includes(id)) Purse.set('skin', id); else if (Purse.buy(id)) { note = 'It is yours.'; Sfx.play('win', 0.8); } else return; } else return;
      dress(); draw(); if (b.dataset.s) swing = 0.35;
    });
    let drag = null; const m = $('menu');
    m.addEventListener('pointerdown', (e) => { if (f && !e.target.closest('.lkPanel, button, input, select')) drag = e.clientX; }); window.addEventListener('pointermove', (e) => { if (drag != null) { turn += (e.clientX - drag) * 0.01; drag = e.clientX; spin = -4; } }); window.addEventListener('pointerup', () => { drag = null; });
  }
  function page(id) { const on = id === 'pgLook'; $('menu').classList.toggle('looking', on); if (on) { dress(); draw(); } else if (f) { dropFighter(f); f = null; G.show = null; } }
  function frame(dt) { // called with the menu's camera
    if (!f) return false; spin += dt; if (spin > 0) turn += dt * 0.35; dt = Math.min(dt, 0.05);
    if ((swing -= dt) <= 0) { swing = 2.6; f.press('light'); } f.stamina = 100; f.yaw = f.faceYaw = at.yaw + turn; f.pos.set(at.p.x, groundH(at.p.x, at.p.z), at.p.z); f.knock.set(0, 0, 0); f.update(dt);
    for (let i = G.timers.length - 1; i >= 0; i--) if (G.time >= G.timers[i].t) G.timers.splice(i, 1)[0].fn();
    const wide = innerWidth > 900, y = f.pos.y, d = wide ? 4.6 : 5.2, off = wide ? 1.15 : 0, c = Math.cos(at.yaw), k = Math.sin(at.yaw);
    camera.fov = 42; camera.position.set(at.p.x + k * d + c * off, y + 1.75, at.p.z + c * d - k * off); camera.lookAt(at.p.x + c * off, y + (wide ? 1.02 : 0.2), at.p.z - k * off); camera.updateProjectionMatrix(); return true;
  }
  return { init, page, frame, turn(a) { turn = a; spin = -9; }, get f() { return f; } };
})();
