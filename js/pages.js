'use strict';
// ================= the menu around the fight (user, 2026-12-31): everything on one page, Escape goes back, the weapon table, own classes, masteries during a match =================

// ---- every page is drawn as large as the window allows without scrolling, on a small screen as well as in 4K
const Fit = {
  DESK: { pgGear: [1240, 676], pgWeapons: [1240, 676] }, // these two have a fixed desk that is scaled as a whole
  run() {
    const m = $('menu'), W = innerWidth, H = innerHeight, cap = clamp(Math.min(W / 1500, H / 760), 1, 2.6); m.style.setProperty('--cap', cap.toFixed(3)); if (m.classList.contains('hidden')) return;
    const p = m.querySelector('.page:not(.hidden)'); if (!p) return; const id = p.id, small = W < 900; if (id === 'pgLook') { p.style.zoom = ''; return; }
    p.style.zoom = 1; const top = p.getBoundingClientRect().top + m.scrollTop, room = H - top - parseFloat(getComputedStyle(m).paddingBottom) - 2; let z = cap;
    if (id === 'pgOnline') z = cap; else if (this.DESK[id] && !p.classList.contains('botsOnly') && !small) { const [w, h] = this.DESK[id], f = Math.min((W - 40) / w, room / h); z = f < 1.05 ? f : Math.max(1.05, f * 0.88); } // (a little air around it on a big screen)
    else if (!small) z = clamp(room / p.offsetHeight, 0.72, cap);
    p.style.zoom = small ? 1 : z.toFixed(3);
  }
};
addEventListener('resize', () => Fit.run()); addEventListener('load', () => { new ResizeObserver(() => requestAnimationFrame(() => Fit.run())).observe($('menu')); });

// ---- the game modes while you are in a queue: the one you wait for says so, the others wait too
const ModeCards = {
  IDS: { goDuel: 1, goArena: 3, goEmpty: 8, goWar: 9 }, OFF: ['goOnline', 'goJeddy', 'goBots'],
  mark(m) {
    for (const id in this.IDS) { const b = $(id), me = m === this.IDS[id]; if (b.dataset.t === undefined) b.dataset.t = b.textContent; b.textContent = me ? 'LEAVE QUEUE' : b.dataset.t; b.disabled = !!m && !me; b.title = m && !me ? 'Leave the queue first' : ''; const c = b.closest('.mode'); if (c) c.classList.toggle('inq', me); }
    for (const id of this.OFF) { $(id).disabled = !!m; $(id).title = m ? 'Leave the queue first' : ''; }
  }
};

// ---- your own classes: two weapons with their trees under a name, kept in this browser
const MyClasses = {
  KEY: 'papaya.classes', MAX: 12, list: null, last: '', ask: '', edit: '',
  all() {
    if (this.list) return this.list; let l = []; try { l = JSON.parse(localStorage.getItem(this.KEY) || '[]'); } catch (e) { }
    return this.list = (Array.isArray(l) ? l : []).filter(c => c && typeof c.n === 'string' && Array.isArray(c.w) && c.w.length === 2 && c.w[0] !== c.w[1] && c.w.every(w => WEAPONS[w])).slice(0, this.MAX).map((c, i) => ({ id: String(c.id || 'c' + i), n: c.n.slice(0, 20), w: c.w.slice(), t: Object.fromEntries(c.w.map(w => [w, c.t && Array.isArray(c.t[w]) ? c.t[w].filter(x => typeof x === 'string').slice(0, 60) : []])) }));
  },
  keep() { try { localStorage.setItem(this.KEY, JSON.stringify(this.list)); } catch (e) { } },
  picks(w) { return TREES[w] ? TreeUI.own(w) : (Array.isArray(G.loadout[w]) ? G.loadout[w] : defaultLoadout(w)).slice(); },
  now() { const w = G.playerWeapons.slice(); return { w, t: Object.fromEntries(w.map(x => [x, this.picks(x)])) }; },
  same(c, d) { return c.w.join() === d.w.join() && c.w.every(w => (TREES[w] ? cleanTree(w, c.t[w]) : c.t[w]).slice().sort().join() === d.t[w].slice().sort().join() && this.keys(c, w) === this.keys(d, w)); },
  keys(c, w) { return TREES[w] ? cleanTree(w, c.t[w]).filter(i => nodeOf(w, i).sk).join() : c.t[w].join(); }, // (which skill is on which key counts too)
  mine() { const d = this.now(); return this.all().find(c => this.same(c, d)) || null; },
  nameNow() { const c = this.mine(); if (c) return c.n; const p = classOf(G.playerWeapons); return p ? p.name : G.playerWeapons.map(w => WEAPONS[w].name).join(' + '); },
  add(n) { const l = this.all(); if (l.length >= this.MAX) return; const c = { id: 'c' + Date.now().toString(36), n, ...this.now() }; l.push(c); this.last = c.id; this.keep(); },
  put(id) { const c = this.all().find(x => x.id === id); if (!c) return; Object.assign(c, this.now()); this.keep(); },
  load(c) { G.playerWeapons = c.w.slice(); for (const w of c.w) { G.loadout[w] = c.t[w].slice(); (G.treeSeen = G.treeSeen || {})[w] = true; } G.pickSlot = TreeUI.tab = TreeUI.slot = 0; TreeUI.pick = false; this.last = c.id; saveSettings(); refreshCards(); },
  free() { const p = classOf(G.playerWeapons), base = p ? p.name : 'My class', have = new Set(this.all().map(c => c.n)); for (let i = 1; ; i++) { const n = `${base} ${i}`; if (!have.has(n)) return n; } },
  // the list on the class page
  draw() {
    const box = $('mine'); if (!box) return; const l = this.all(), at = this.mine(), lock = TreeUI.locked(), fight = Masteries.open, was = l.find(c => c.id === this.last), changed = !lock && !at && was && was.w.join() === G.playerWeapons.join() ? was : null, x = (s) => s.replace(/[<>&"]/g, '');
    const rows = l.filter(c => !fight || c.w.slice().sort().join() === G.playerWeapons.slice().sort().join());
    if (this.edit && !(this.edit === 'new' || l.some(c => c.id === this.edit))) this.edit = '';
    const field = (v) => `<form class="mcF"><input id="mcN" class="tin" maxlength="20" value="${x(v)}" aria-label="Name of the class" autocomplete="off" spellcheck="false"><button class="btn sm go" type="submit">Save</button><button class="btn sm" type="button" data-a="no" aria-label="Cancel">✕</button></form>`;
    box.innerHTML = rows.map(c => this.edit === c.id ? field(c.n) : this.ask === c.id ? `<div class="mcA">Delete “${x(c.n)}”?<button class="btn sm" data-a="yes" data-id="${c.id}">Delete</button><button class="btn sm" data-a="no">Keep</button></div>` :
      `<div class="clR${(TreeUI.look ? TreeUI.look.id === c.id : at === c) ? ' on' : ''}"><button class="clL" type="button" data-a="load" data-id="${c.id}">${wPic(c.w[0])}${wPic(c.w[1])}<b>${x(c.n)}</b></button>${lock || fight ? '' : `<button class="clX" type="button" data-a="name" data-id="${c.id}" title="Rename" aria-label="Rename ${x(c.n)}">✎</button><button class="clX" type="button" data-a="del" data-id="${c.id}" title="Delete" aria-label="Delete ${x(c.n)}">✕</button>`}</div>`).join('')
      + (this.edit === 'new' ? field(this.free()) : '') + (!rows.length && this.edit !== 'new' ? `<div class="mcE">${fight ? 'None saved for these two weapons.' : 'None yet. Set up your weapons and skills, then save them here.'}</div>` : '');
    $('mineAdd').style.display = lock || fight || this.edit === 'new' || at || l.length >= this.MAX ? 'none' : ''; $('mineUp').style.display = changed && this.edit !== 'new' ? '' : 'none'; if (changed) $('mineUp').textContent = `Save changes to “${changed.n}”`;
    $('mineAdd').textContent = changed ? 'Save as a new class' : 'Save this class';
    const f = box.querySelector('form'); if (f) { const i = $('mcN'); f.onsubmit = (e) => { e.preventDefault(); const n = i.value.trim().slice(0, 20); if (!n) return i.focus(); if (this.edit === 'new') this.add(n); else { l.find(c => c.id === this.edit).n = n; this.keep(); } this.edit = ''; Sfx.play('tick', 0.5); TreeUI.render(); }; i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { this.edit = ''; this.draw(); } }; }
  },
  init() {
    $('mine').onclick = (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, c = this.all().find(x => x.id === b.dataset.id); Sfx.init(); Sfx.play('tick', 0.5);
      if (a === 'no') { this.ask = this.edit = ''; } else if (a === 'del') { this.ask = c.id; this.edit = ''; } else if (a === 'yes') { this.list = this.all().filter(x => x !== c); this.ask = ''; this.keep(); }
      else if (a === 'name') { this.edit = c.id; this.ask = ''; this.draw(); $('mcN').select(); return; }
      else if (a === 'load') { this.ask = this.edit = ''; if (Masteries.open) { for (const w of c.w) G.loadout[w] = c.t[w].slice(); this.last = c.id; saveSettings(); refreshCards(); return; } if (TreeUI.locked()) { TreeUI.look = { id: c.id, n: c.n, w: c.w.slice(), t: c.t }; TreeUI.tab = TreeUI.slot = 0; refreshCards(); return; } this.load(c); Sfx.play('take_' + c.w[0], 0.8); return; }
      this.draw();
    };
    $('mineAdd').onclick = () => { Sfx.init(); this.edit = 'new'; this.ask = ''; this.draw(); $('mcN').select(); }; $('mineUp').onclick = () => { Sfx.init(); Sfx.play('tick', 0.5); this.put(this.last); TreeUI.render(); };
  }
};

// ---- all weapons in one table, on a page of its own (user, 2026-12-31: "that should be an information table more so, which opens another page, within the menu")
const WeaponTable = {
  GROUPS: [['One-handed', ['sns', 'hatchet', 'rapier', 'flail', 'daggers']], ['Two-handed', ['spear', 'gsword', 'gaxe', 'hammer']], ['Ranged', ['musket', 'bow', 'blunder']], ['Magic', ['fire', 'ice', 'void', 'life']]], at: '',
  open() { this.at = TreeUI.wids()[TreeUI.tab]; showPage('pgWeapons'); this.draw(); },
  reach(w) { const p = WEAPONS[w].pref; return p > 6 ? 'Far' : p > 2.2 ? 'Long' : 'Close'; },
  dmg(w) { return DTYPE[w] || { rapier: 'Thrust', daggers: 'Thrust', flail: 'Crush', bow: 'Thrust', blunder: 'Thrust' }[w] || ''; },
  skills(w) { return TREES[w] ? TREES[w].nodes.filter(n => n.sk).map(n => ({ ic: n.ic, n: n.n, d: n.d, cd: n.sk.cd, mana: n.sk.mana })) : WEAPONS[w].pool.map(a => ({ ic: a.icon, n: a.name, d: a.desc, cd: a.cd, mana: a.mana })); },
  draw() {
    const P = TreeUI.wids(), t = (s) => String(s || '').replace(/"/g, '&quot;');
    $('wtT').innerHTML = '<thead><tr><th>Weapon</th><th>Role</th><th>Damage</th><th>Reach</th><th>Health</th><th>Skills</th></tr></thead>' + this.GROUPS.map(([g, l]) => `<tbody><tr class="wtG"><th colspan="6">${g}</th></tr>${l.map(w => { const W = WEAPONS[w], i = P.indexOf(w); return `<tr data-w="${w}" tabindex="0" class="${w === this.at ? 'on' : ''}" aria-selected="${w === this.at}"><td class="wtN">${TREES[w] ? wPic(w) : `<span class="wtI">${W.icon}</span>`}<b>${W.name}</b>${i >= 0 ? `<em>${i + 1}</em>` : ''}</td><td>${W.role}</td><td>${this.dmg(w)}</td><td>${this.reach(w)}</td><td>${Math.round((W.hpMul || 1) * 100)}%</td><td class="wtS">${this.skills(w).map(s => `<span title="${t(s.n)}">${s.ic}</span>`).join('')}</td></tr>`; }).join('')}</tbody>`).join('');
    $('wtT').querySelectorAll('tr[data-w]').forEach(r => { r.onclick = () => { Sfx.init(); Sfx.play('tick', 0.4); this.at = r.dataset.w; this.draw(); }; r.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.onclick(); } }; });
    const w = this.at, W = WEAPONS[w], lock = TreeUI.locked(), use = (i) => P[i] === w ? `<button class="btn" disabled>Is weapon ${i + 1}</button>` : `<button class="btn go" data-i="${i}">Use as weapon ${i + 1}</button>`;
    $('wtD').innerHTML = `<div class="wdH">${TREES[w] ? wPic(w) : `<span class="wtI">${W.icon}</span>`}<div><h3>${W.name}</h3><small>${W.role}</small></div></div><p>${W.desc}</p><p><b>Right click</b> ${W.rmbText}</p><h4>Skills${TREES[w] ? '' : ' (this weapon has no tree yet: pick three)'}</h4><div class="wdS">${this.skills(w).map(s => `<div><span>${s.ic}</span><div><b>${s.n}</b><small>${s.cd} s${s.mana ? ' · ' + s.mana + ' mana' : ''}</small><p>${s.d}</p></div></div>`).join('')}</div><div class="wdB">${lock ? '<button class="btn go" data-i="look">Look at its skills</button>' : use(0) + use(1)}</div>`;
    $('wtD').querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { if (!lock) TreeUI.tab = G.pickSlot = +b.dataset.i; TreeUI.pickWeapon(w); if (lock) { TreeUI.tab = Math.max(0, TreeUI.wids().indexOf(w)); refreshCards(); } showPage('pgGear'); }; });
  }
};

// ---- masteries during a match (user, 2026-12-31: "within the game, you are allowed to change masteries as long as you aren't in combat and skill on cooldown")
// The page opens from the Esc menu at any time. What you changed counts as soon as you have been out of the fight for a moment and every skill is ready; until then the old ones stay. The weapons stay the same.
// Online the one running the match checks that and tells everybody (net.js: 'mast').
const Masteries = {
  CALM: 5, open: false, wait: null, was: '', step: '',
  inFight: (f) => Math.max(0, Masteries.CALM - (G.time - Math.max(f.lastDmgT ?? -99, f.lastDealT ?? -99))),
  why(f) { // '' = now is fine
    if (!f || !f.alive) return 'You are down'; if (G.state !== 'fight' && G.state !== 'paused') return '';
    const s = this.inFight(f); if (s > 0) return `In combat: ${Math.ceil(s)} s`; const cd = Math.max(0, ...f.wids.flatMap(w => ['q', 'r', 'f'].map(k => f.cdsBy[w][k]))); if (cd > 0.05) return `Skills on cooldown: ${Math.ceil(cd)} s`; return f.act || f.line.length ? 'In the middle of a move' : '';
  },
  can: () => !!G.player && G.fighters.includes(G.player) && !G.jeddy && G.player.wids.every(w => G.playerWeapons.includes(w)),
  picks: () => Object.fromEntries(G.player.wids.map(w => [w, (G.loadout[w] || []).slice(0, 60)])),
  now() { return JSON.stringify(this.picks()); },
  enter() { this.open = true; this.was = this.now(); TreeUI.pick = false; TreeUI.look = null; TreeUI.tab = G.pickSlot = Math.max(0, G.playerWeapons.indexOf(G.player.wid)); $('pause').classList.add('hidden'); $('menu').classList.remove('hidden'); G.step = 'class'; showPage('pgGear'); refreshCards(); this.say(); },
  back() { this.open = false; $('menu').classList.add('hidden'); $('pause').classList.remove('hidden'); if (this.now() !== this.was) this.ask(this.picks()); showPage(G.menuRoot || 'pgHome'); this.btn(); },
  ask(p) { this.wait = p; Net.sameGear(); this.tick(); },
  // once in a while: may the new ones come now?
  tick() {
    if (this.open) this.say(); if (!this.wait) return; const f = G.player; if (!f || G.state === 'menu' || G.state === 'matchEnd') { this.wait = null; return; } if (G.state === 'paused' && this.why(f)) return; const w = this.why(f); if (w) { if (w !== this.told && !G.netPaused && G.state === 'fight') { if (!this.told) G.msg('', 'Your new masteries come when you are out of combat and every skill is ready', 3); this.told = w; } return; }
    const p = this.wait; this.wait = null; this.told = ''; if (Net.isClient) Net.askMast(p); else { this.put(f, p); if (Net.isHost) Net.mastFor(f); }
  },
  // the fighter learns something else, on the spot: health, place and everything running stay as they are
  put(f, p) {
    for (const w of f.wids) { let ids = p[w]; if (TREES[w]) { ids = cleanTree(w, ids); if (!ids.length && !(f === G.player)) ids = starterTree(w); f.kit[w] = treeKit(w, ids); f.nodes[w] = ids; f.hk[w] = treeHooks(w, ids); } else f.kit[w] = kitFor(w, ids); }
    delete f.st.axegrip; Tree.start(f); if (f === G.player) { buildSlots(); G.msg('', 'New masteries learned', 2); Sfx.play('pick', 0.6); }
  },
  say() { const e = $('clsNote'), w = this.why(G.player), t = w ? `${w}. What you change here counts as soon as you are out of combat for ${this.CALM} s and every skill is ready.` : 'You can change your masteries now. The weapons stay the same during a match.'; e.classList.remove('hidden'); if (e.dataset.t !== t) { e.dataset.t = t; e.textContent = t; } },
  btn() { const b = $('mastGo'); b.style.display = this.can() && !(typeof QuickArm !== 'undefined' && QuickArm.can()) ? '' : 'none'; }
};
setInterval(() => { if (typeof G !== 'undefined') Masteries.tick(); }, 250);

// ---- Escape goes back, page by page. What lies over the page (lists, questions, settings, the death log) closes first; a queue goes on, and a lobby with friends is only left by its own button
const MenuBack = {
  BTN: { pgModes: 'modesBack', pgOnline: 'onlineBack', pgGear: 'gearBack', pgLook: 'lookBack', pgMast: 'mastBack', pgWeapons: 'wepBack' },
  go() { const id = G.menuPage; if (id === 'pgOnline' && Net.active) return; const b = this.BTN[id]; if (b) { Sfx.play('tick', 0.5); $(b).click(); } },
  init() {
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.repeat || $('menu').classList.contains('hidden') || Opt.on || !$('clsAsk').classList.contains('hidden') || !$('dLog').classList.contains('hidden')) return;
      const t = e.target, typing = t && /^(INPUT|TEXTAREA)$/.test(t.tagName) && !/^(range|checkbox)$/.test(t.type); if (typing) { if (t.id !== 'mcN') { e.stopPropagation(); t.blur(); } return; }
      e.preventDefault(); e.stopPropagation(); if (TreeUI.shut()) return; this.go();
    }, true);
  }
};
