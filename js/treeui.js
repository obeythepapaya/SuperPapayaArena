'use strict';
// The skill tree page: pick any two weapons (or one of the four ready pairs), then spend 19 points in each weapon's tree.
// G.loadout[weapon] = the nodes learned, in order; the first three active skills are Q, R and F.
const TreeUI = {
  tab: 0, slot: 0, hover: null, // tab = the weapon slot you are choosing for (1 or 2), slot = the skill key you are choosing for (Q, R, F)
  chooseWeaponSlot(i) { this.tab = G.pickSlot = i; this.slot = 0; this.hover = null; Sfx.init(); Sfx.play('tick', 0.5); refreshCards(); },
  chooseKey(i) { this.slot = i; Sfx.init(); Sfx.play('tick', 0.5); this.render(); },
  // What the page shows: your own two weapons, or, while you are locked in by a queue, whatever you are looking at (this.look). Nothing of that changes your class.
  look: null, wids() { return this.look ? this.look.w : G.playerWeapons; }, locked: () => !!Net.queued && !Masteries.open,
  no() { const e = $('clsNote'); Sfx.init(); Sfx.play('tick', 0.3); e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); }, // (locked: the line that says so lights up)
  queue() { if (!this.locked()) this.look = null; this.pick = false; refreshCards(); Fit.run(); if (G.menuPage === 'pgWeapons') WeaponTable.draw(); }, // (a queue began or ended)
  shut() { let any = false; if (this.pick) { this.pick = false; refreshCards(); any = true; } if (MyClasses.ask || MyClasses.edit) { MyClasses.ask = MyClasses.edit = ''; MyClasses.draw(); any = true; } return any; }, // (Escape: what lies open closes first)
  own(w) { const l = this.look; this.look = null; const r = this.ids(w).slice(); this.look = l; return r; },
  // always three skills, in key order
  three(w) { const kit = treeKit(w, this.ids(w)), T = TREES[w].nodes; return ['q', 'r', 'f'].map(k => T.find(n => n.sk === kit[k]).id); },
  assign(w, n) { // this skill on the chosen key; if it was on another key the two trade places
    const sk = this.three(w), was = sk.indexOf(n.id); if (was >= 0) sk[was] = sk[this.slot]; sk[this.slot] = n.id;
    this.set(w, sk.concat(this.ids(w).filter(i => !nodeOf(w, i).sk)));
  },
  ids(w) { // what is learned for this weapon (an old three-skill pick from before the trees becomes a full tree)
    if (this.look && this.look.t && this.look.t[w]) return cleanTree(w, this.look.t[w]);
    const seen = (G.treeSeen = G.treeSeen || {}); let ids = G.loadout[w];
    ids = seen[w] && Array.isArray(ids) ? cleanTree(w, ids) : starterTree(w);
    seen[w] = true; return (G.loadout[w] = ids);
  },
  set(w, ids) { if (this.locked()) return this.no(); G.loadout[w] = cleanTree(w, ids); Sfx.init(); Sfx.play('tick', 0.5); saveSettings(); this.render(); },
  learn(w, n) {
    if (FOCUS.on && n.sk) return this.assign(w, n);
    const ids = this.ids(w), why = whyNot(w, ids, n);
    if (!why) return this.set(w, ids.concat(n.id));
    if (ids.includes(n.id)) return this.set(w, ids.filter(i => i !== n.id)); // give the point back (what depended on it goes too)
    // a fourth skill takes the place of the oldest one, with its upgrade
    if (n.sk && ids.filter(i => nodeOf(w, i).sk).length >= 3) { const old = ids.find(i => nodeOf(w, i).sk); return this.set(w, ids.filter(i => i !== old && nodeOf(w, i).of !== old).concat(n.id)); }
    this.say = why; this.info(w, n);
  },
  swapKeys(w, i) { // click a key slot: that skill moves one place to the left
    const ids = this.ids(w), sk = ids.filter(x => nodeOf(w, x).sk); if (i < 1 || !sk[i]) return;
    const a = ids.indexOf(sk[i - 1]), b = ids.indexOf(sk[i]), out = ids.slice(); out[a] = sk[i]; out[b] = sk[i - 1]; this.set(w, out);
  },
  info(w, n) {
    const el = $('trInfo'); if (!el) return;
    if (!n) { el.innerHTML = `<span class="trHint">${FOCUS.on ? 'Click a key (Q, R or F), then click the skill you want on it. Point at a skill to read it.' : 'Point at a node to read it. Click to learn it, click again to take the point back.'}</span>`; return; }
    const ids = this.ids(w), why = whyNot(w, ids, n), T = TREES[w];
    const kind = n.sk ? `Skill · ${n.sk.cd} s${n.sk.mana ? ' · ' + n.sk.mana + ' mana' : ''}${GRIT_SKILLS.has(n.sk.key || n.sk.name) ? ' · Grit' : ''}` : n.of ? 'Upgrade for ' + nodeOf(w, n.of).n : n.cap ? T.names[n.t] + ' capstone' : 'Passive';
    const st = FOCUS.on && n.sk ? `<span class="ok">${ids.includes(n.id) ? 'On ' + 'QRF'[this.three(w).indexOf(n.id)] : 'Click to put it on ' + 'QRF'[this.slot]}</span>` : why === 'Learned' ? '<span class="ok">Learned</span>' : why ? `<span class="no">${why}</span>` : '<span class="ok">Click to learn</span>';
    el.innerHTML = `<div class="trI">${n.ic}</div><div><b>${n.n}</b><span class="trK">${kind}</span>${st}<div class="trD">${n.d}</div></div>`;
  },
  tree(w, t, ids) {
    const T = TREES[w], X = (n) => (FOCUS.on ? [17, 50, 83][n.c] : 10 + 20 * n.x), Y = FOCUS.on ? [24, 74, 74, 74] : [9, 29, 49, 69, 89], row = (n) => (FOCUS.on ? n.r : n.y), spent = spentIn(w, ids, t); let lines = '', nodes = '';
    const line = (a, b, on) => { lines += `<line x1="${X(a)}%" y1="${Y[row(a)]}%" x2="${X(b)}%" y2="${Y[row(b)]}%" class="${on ? 'on' : ''}"/>`; };
    const own = T.nodes.filter(n => n.t === t && nodeShown(n));
    for (const n of own) {
      if (n.of) { const p = nodeOf(w, n.after || n.of); line(p, n, ids.includes(n.id)); }
      if (n.cap) for (const p of own.filter(x => x.y === 3)) line(p, n, ids.includes(n.id) && ids.includes(p.id));
    }
    const sk = FOCUS.on ? this.three(w) : ids.filter(i => nodeOf(w, i).sk);
    for (const n of own) {
      const on = n.sk ? sk.includes(n.id) : ids.includes(n.id), can = !whyNot(w, ids, n), key = n.sk && on ? `<i>${'QRF'[sk.indexOf(n.id)]}</i>` : '';
      nodes += `<div class="nd ${n.sk ? 'skill' : n.cap ? 'cap' : n.of ? 'upg' : 'pas'} ${on ? 'on' : can || (FOCUS.on && n.sk) ? 'can' : 'off'}${FOCUS.on && n.sk && sk[this.slot] === n.id ? ' cur' : ''}" data-id="${n.id}" style="left:${X(n)}%;top:${Y[row(n)]}%"><div class="ndI">${n.ic}</div>${key}<span>${n.n}</span></div>`;
    }
    return `<div class="branch"><div class="brN">${T.names[t]}${FOCUS.on ? '' : `<em>${spent}</em>`}</div><div class="brA"><svg>${lines}</svg>${nodes}</div></div>`;
  },
  // ---- the simple screen: two weapon cards with their three skills, and ONE list under them for whatever you clicked
  open: 'w', // 'w' = the list of weapons, 'q' = the skills for the chosen key
  simple() {
    const P = G.playerWeapons, w = P[this.tab], W = WEAPONS[w]; if (!TREES[w]) this.open = 'w';
    const skills = this.open === 'q', kit = (x) => TREES[x] ? this.three(x).map(i => nodeOf(x, i)) : [];
    $('load').innerHTML = P.map((x, i) => `<div class="lw${i === this.tab ? ' cur' : ''}"><button class="lwW${i === this.tab && !skills ? ' cur' : ''}" data-i="${i}"><span>${wPic(x)}</span><div><em>Weapon ${i + 1}</em>${WEAPONS[x].name}</div><u>Change</u></button>
      <div class="lwS">${kit(x).map((n, k) => `<button class="lwK${i === this.tab && skills && k === this.slot ? ' cur' : ''}" data-i="${i}" data-k="${k}"><i>${'QRF'[k]}</i><span>${n.ic}</span>${n.n}</button>`).join('')}</div></div>`).join('');
    const now = skills ? this.three(w) : null, tile = (id, ic, name, on, tag) => `<button class="tl${on ? ' on' : ''}" data-id="${id}">${tag ? `<i>${tag}</i>` : ''}<span>${ic}</span>${name}</button>`;
    let head, tiles, foot = '';
    if (skills) {
      const T = TREES[w].nodes; head = `${W.name}: choose the skill for <i>${'QRF'[this.slot]}</i>`;
      tiles = T.filter(n => n.sk).map(n => { const k = now.indexOf(n.id); return tile(n.id, n.ic, n.n, k === this.slot, k >= 0 ? 'QRF'[k] : ''); }).join('');
      foot = T.filter(n => !n.sk && nodeShown(n)).map(n => { const on = this.ids(w).includes(n.id); return `<button class="btn sm xt${on ? ' on' : ''}" data-id="${n.id}">${n.ic} ${n.n}: ${on ? 'on' : 'off'}</button>`; }).join('') + '<button class="btn sm" id="useSug">Use suggested skills</button>';
    } else {
      head = `Choose weapon <i>${this.tab + 1}</i>`;
      tiles = classWids().map(x => { const k = P.indexOf(x); return tile(x, wPic(x), WEAPONS[x].name, k === this.tab, k >= 0 ? k + 1 : ''); }).join('');
      foot = '';
    }
    $('gearPick').innerHTML = `<div class="gpH">${head}</div><div class="gpT${!skills && CLASSES.length > 3 ? " ws" : ""}">${tiles}</div><div id="gpI"></div><div class="gpF">${foot}</div>`;
    const say = (id) => {
      const n = skills && nodeOf(w, id), X = !skills && WEAPONS[id];
      $('gpI').innerHTML = skills ? `<b>${n.n}</b>${n.sk ? `<em>${n.sk.cd} s cooldown${n.sk.mana ? ' · ' + n.sk.mana + ' mana' : ''}</em>` : ''}<div>${n.d}</div>` : `<b>${X.name}</b><em>${X.role}</em><div>${X.desc}</div>`;
    };
    const base = skills ? now[this.slot] : w, all = (q, f) => document.querySelectorAll(q).forEach(f); say(base);
    const tick = () => { Sfx.init(); Sfx.play('tick', 0.5); };
    all('.lwW', e => e.onclick = () => { this.open = 'w'; this.chooseWeaponSlot(+e.dataset.i); });
    all('.lwK', e => e.onclick = () => { this.open = 'q'; this.tab = G.pickSlot = +e.dataset.i; this.slot = +e.dataset.k; tick(); refreshCards(); });
    all('.tl', e => { e.onmouseenter = () => say(e.dataset.id); e.onmouseleave = () => say(base); e.onclick = () => skills ? this.assign(w, nodeOf(w, e.dataset.id)) : this.pickWeapon(e.dataset.id); });
    all('.xt', e => { e.onmouseenter = () => say(e.dataset.id); e.onmouseleave = () => say(base); e.onclick = () => this.learn(w, nodeOf(w, e.dataset.id)); });
    all('.pr', e => e.onclick = () => { G.playerWeapons = CLASSES.find(c => c.id === e.dataset.id).wids.slice(); Sfx.init(); Sfx.play('take_' + G.playerWeapons[0], 0.8); refreshCards(); saveSettings(); });
    if (skills) $('useSug').onclick = () => this.set(w, starterTree(w));
  },
  render() {
    const box = $('trees'); if (!box) return;
    // ---- the classes: ready pairs of weapons, the first thing you choose
    const saved = MyClasses.mine(), prem = classOf(G.playerWeapons), mine = saved ? { name: saved.n.replace(/[<>&]/g, '') } : prem, P = this.wids(), lock = this.locked(), fight = Masteries.open; if (!lock) this.look = null; $('myClsB').innerHTML = `${G.playerWeapons.map(w => wPic(w)).join('')}${mine ? mine.name : 'Your own mix'} <small>${G.playerWeapons.map(w => WEAPONS[w].name).join(' + ')}</small>`; $('hubPics').innerHTML = G.playerWeapons.map(w => wPic(w)).join(''); $('hubCls').textContent = (mine ? mine.name + ': ' : '') + G.playerWeapons.map(w => WEAPONS[w].name).join(' + ');
    { const n = $('clsNote'); if (!fight) { n.classList.toggle('hidden', !lock); if (lock) { const own = MyClasses.nameNow().replace(/[<>&]/g, ''); n.dataset.t = ''; n.innerHTML = this.look ? `You are looking at <b>${this.look.n ? this.look.n.replace(/[<>&]/g, '') : P.map(w => WEAPONS[w].name).join(' + ')}</b>. In the queue you are locked in as <b>${own}</b>. <button class="btn sm" id="lookMine" type="button">Back to mine</button>` : `You are in the queue, locked in as <b>${own}</b>. Look around as you like; to change something, leave the queue first.`; const k = $('lookMine'); if (k) k.onclick = () => { this.look = null; this.tab = 0; refreshCards(); }; } } }
    $('classes').innerHTML = CLASSES.map(c => `<div class="clR${(this.look ? this.look.id === c.id : prem === c && !saved) ? ' on' : ''}" style="--c:${c.color}"><button class="clL cls" type="button" data-id="${c.id}" title="${c.desc}">${wPic(c.wids[0])}${wPic(c.wids[1])}<b>${c.name}</b></button></div>`).join(''); $('preBox').style.display = fight ? 'none' : ''; MyClasses.draw();
    document.querySelectorAll('.cls').forEach(e => e.onclick = () => { const c = CLASSES.find(c => c.id === e.dataset.id); Sfx.init(); this.tab = this.slot = 0; this.pick = false; if (lock) { Sfx.play('tick', 0.5); this.look = { id: c.id, n: c.name, w: c.wids.slice(), t: null }; return refreshCards(); } G.playerWeapons = c.wids.slice(); G.pickSlot = 0; Sfx.play('take_' + G.playerWeapons[0], 0.8); refreshCards(); saveSettings(); });
    $('pgGear').classList.toggle('simple', FOCUS.on); if (FOCUS.on) return this.simple();
    // ---- the weapon row
    // two big cards; a click on one opens the weapons for it right below, a choice closes them again (user, 2026-12-27)
    $('wslots').innerHTML = P.map((x, i) => { const open = this.pick && i === this.tab; return `<div class="pickB${i === this.tab ? ' cur' : ''}${open ? ' pick' : ''}" data-i="${i}" role="button" tabindex="0" aria-label="${WEAPONS[x].name}: show its skills"><span class="pbP">${wPic(x)}</span><div><div class="pbN">WEAPON ${i + 1}</div><div class="pbW">${WEAPONS[x].name}</div></div>${fight ? '' : `<button class="pbGo" type="button" aria-expanded="${open}">${open ? 'Close' : lock ? 'Look' : 'Change'}</button>`}</div>`; }).join('');
    document.querySelectorAll('#wslots .pickB').forEach(e => { e.onclick = (v) => { const i = +e.dataset.i; this.pick = v && v.target.closest && v.target.closest('.pbGo') ? !(this.pick && this.tab === i) : false; this.chooseWeaponSlot(i); }; /* (user, 2026-12-30: the button changes the weapon, a click on the weapon itself only shows its skills) */ e.onkeydown = (k) => { if (k.target !== e) return; if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); e.onclick(); } }; });
    const all = classWids(); $('wrow').classList.toggle('open', !!this.pick);
    $('wrow').innerHTML = `<div class="wrT">${lock ? 'Look at a weapon' : `Choose weapon ${this.tab + 1}`}</div>` + all.map(w => { const i = P.indexOf(w); return `<div class="wc${i >= 0 ? ' on' : ''}${i === this.tab ? ' cur' : ''}" data-w="${w}">${i >= 0 ? `<b>${i + 1}</b>` : ''}<span>${wPic(w)}</span>${WEAPONS[w].name}</div>`; }).join('') + '<button class="btn sm" id="moreW" type="button">All weapons in a table</button>'; $('moreW').onclick = () => { Sfx.init(); WeaponTable.open(); };
    document.querySelectorAll('.wc').forEach(e => e.onclick = () => this.pickWeapon(e.dataset.w));
    // ---- the tree of the chosen tab
    const w = P[this.tab], W = WEAPONS[w];
    const tabs = `<div class="trT on">${wPic(this.w || W.id || Object.keys(WEAPONS).find(k => WEAPONS[k] === W))} ${W.name} skills</div>`;
    box.classList.toggle('noedit', lock);
    if (!TREES[w]) { // no tree yet: its six skills as cards, three of them on Q, R and F
      if (!Array.isArray(G.loadout[w])) G.loadout[w] = defaultLoadout(w); const own = this.look && this.look.t && this.look.t[w] || G.loadout[w], sel = own.filter(id => W.pool.some(a => a.id === id)); if (own === G.loadout[w]) G.loadout[w] = sel;
      box.innerHTML = `<div class="trTop">${tabs}<div class="trP">${sel.length} of 3 skills</div></div><div class="trHint" style="padding:8px 4px">The ${W.name} has no skill tree yet. Pick three of its skills; the order is Q, R, F.</div><div class="skgrid">${W.pool.map(a => { const i = sel.indexOf(a.id); return `<div class="sk${i >= 0 ? ' on' : ''}" data-id="${a.id}"><span class="skkey">${i >= 0 ? 'QRF'[i] : '+'}</span><span class="skic">${a.icon}</span><div class="sktx"><div class="sknm">${a.name}<span class="skcd">${a.cd}s${a.mana ? ' · ' + a.mana + ' mana' : ''}</span></div><div class="skds">${a.desc}</div></div></div>`; }).join('')}</div>`;
      box.querySelectorAll('.sk').forEach(e => { e.onclick = () => { if (this.locked()) return this.no(); const s = G.loadout[w], j = s.indexOf(e.dataset.id); if (j >= 0) s.splice(j, 1); else { if (s.length >= 3) s.shift(); s.push(e.dataset.id); } Sfx.init(); Sfx.play('pick', 0.5); this.render(); saveSettings(); }; }); return;
    }
    const ids = this.ids(w), sk = ids.filter(i => nodeOf(w, i).sk).map(i => nodeOf(w, i)), left = FOCUS.on ? 3 - sk.length : TREE_POINTS - ids.length, kit = treeKit(w, ids), free = ['q', 'r', 'f'].map(k => kit[k]); // (an empty place still gets a plain skill, without upgrades)
    box.innerHTML = `<div class="trTop">${tabs}<div class="trP${left ? ' has' : ''}">${FOCUS.on ? `${sk.length} of 3 skills` : `${left} point${left === 1 ? '' : 's'} left`}</div><button class="btn sm" id="trSug">Suggested</button><button class="btn sm" id="trReset">Reset</button></div>
      <div class="trB">${this.tree(w, 0, ids)}${this.tree(w, 1, ids)}</div>
      <div class="trF"><div class="trKeys">${[0, 1, 2].map(i => `<div class="kS${sk[i] ? '' : ' empty'}" data-i="${i}" title="${!sk[i] ? 'Not learned: you get this one without upgrades' : i ? 'Click to move this skill one key to the left' : ''}"><i>${'QRF'[i]}</i>${sk[i] ? sk[i].ic : free[i].icon}<span>${sk[i] ? sk[i].n : free[i].name}</span></div>`).join('')}</div><div id="trInfo"></div></div>`;
    this.wire(w);
  },
  wire(w) {
    if (!w) return;
    document.querySelectorAll('.nd').forEach(e => { const n = nodeOf(w, e.dataset.id); e.onmouseenter = () => { this.hover = n.id; this.info(w, n); }; e.onclick = () => { this.hover = n.id; this.learn(w, n); }; });
    document.querySelectorAll('.kS').forEach(e => e.onclick = () => this.swapKeys(w, +e.dataset.i));
    $('trSug').onclick = () => this.set(w, starterTree(w)); if ($('trReset')) $('trReset').onclick = () => this.set(w, []);
    this.info(w, this.hover && nodeOf(w, this.hover));
  },
  // the yellow box: the premade classes stay hidden until you ask for them
  premade(on) { $('classes').classList.toggle('open', on); $('preBtn').classList.toggle('open', on); $('preBtn').setAttribute('aria-expanded', on); },
  pickWeapon(w) { // goes in the slot you are choosing for; if the other slot has it, the two trade places
    if (Masteries.open) return; if (this.locked()) { const P = this.wids().slice(), k = P.indexOf(w), j = this.tab, t = this.look && this.look.t; if (k >= 0) this.tab = k; else { P[j] = w; this.look = { w: P, t, n: '' }; } this.pick = false; this.hover = null; Sfx.init(); Sfx.play('tick', 0.5); return refreshCards(); }
    const at = G.playerWeapons.indexOf(w), i = this.tab; this.pick = false; Sfx.init(); Sfx.play('take_' + w, 0.8); if (at === i) return refreshCards();
    if (at >= 0) G.playerWeapons[at] = G.playerWeapons[i]; G.playerWeapons[i] = w; G.pickSlot = i; this.slot = 0; this.hover = null; refreshCards(); saveSettings();
  }
};
