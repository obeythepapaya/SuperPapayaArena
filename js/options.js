'use strict';
// ================= more settings =================
// Keys (also the extra mouse buttons), mouse, camera, crosshair and what is shown. One window, opened from the menu and from the pause. Kept in this browser.
const Keys = {
  // the game's own code for each action -> what it is called, and further keys that do the same as long as you have not picked your own
  list: [['KeyW', 'Walk forward'], ['KeyS', 'Walk back'], ['KeyA', 'Walk left'], ['KeyD', 'Walk right'], ['Space', 'Jump / climb'], ['ShiftLeft', 'Dodge roll', ['ShiftRight']], ['KeyC', 'Crouch'], ['KeyZ', 'Lie down'],
    ['KeyQ', 'Skill 1'], ['KeyR', 'Skill 2'], ['KeyF', 'Skill 3'], ['Digit1', 'Switch weapon'], ['Digit2', 'Second weapon'], ['KeyE', 'Health potion'], ['KeyG', 'Chop, pick, build (wars)'], ['KeyB', 'Taunts (hold)'], ['Tab', 'Scoreboard'], ['Enter', 'Chat', ['NumpadEnter']], ['KeyH', 'Show hitboxes']],
  map: {}, names: null,
  at(a) { return this.map[a] || a; },
  // which action a key does now ('' = none any more; keys without an action come back as they are)
  of(code) {
    for (const [a] of this.list) if (this.at(a) === code) return a;
    for (const [a, , more] of this.list) if (a === code || (more && more.includes(code))) return this.map[a] ? '' : a;
    return code;
  },
  // a key that already does something else swaps places with it
  set(a, code) { const old = this.at(a), o = this.of(code); if (o && o !== a && this.list.some(x => x[0] === o)) this.put(o, old); this.put(a, code); },
  put(a, code) { if (code === a) delete this.map[a]; else this.map[a] = code; },
  label(a) {
    const c = this.at(a); let m;
    if ((m = /^Key(.)$/.exec(c))) { const n = this.names && this.names.get(c); return n && /^[a-z]$/i.test(n) ? n.toUpperCase() : m[1]; } // (what is printed on this keyboard)
    if ((m = /^Digit(.)$/.exec(c))) return m[1]; if ((m = /^Numpad(.+)$/.exec(c))) return 'Num ' + m[1]; if ((m = /^Mouse(.)$/.exec(c))) return { 1: 'Wheel click', 3: 'Mouse 4', 4: 'Mouse 5' }[m[1]] || 'Mouse ' + m[1];
    return { ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[c] || c;
  }
};
const Opt = {
  KEY: 'papaya.options', DEF: { aim: 0.6, invert: false, toggle: false, quick: false, shake: 1, nums: 'mine', words: 'off', cross: 'cross', crossCol: '#ffffff', crossSize: 1, fps: false, swap: 'one' }, v: null, wait: null, tab: 'sound',
  load() {
    this.v = { ...this.DEF }; let s = {}; try { s = JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (e) { }
    for (const k in this.DEF) if (typeof s[k] === typeof this.DEF[k]) this.v[k] = s[k];
    const v = this.v, n = (x, a, b, d) => (Number.isFinite(x) ? clamp(x, a, b) : d); v.aim = n(v.aim, 0.1, 2, 0.6); v.shake = n(v.shake, 0, 1, 1); v.crossSize = n(v.crossSize, 0.5, 2, 1);
    if (!/^#[0-9a-f]{6}$/i.test(v.crossCol)) v.crossCol = this.DEF.crossCol; if (!['cross', 'dot', 'circle'].includes(v.cross)) v.cross = 'cross'; if (v.nums !== 'off') v.nums = 'mine'; if (v.words !== 'on') v.words = 'off'; if (v.swap !== 'two') v.swap = 'one';
    Keys.map = {}; const m = s.keys; if (m && typeof m === 'object') for (const [a] of Keys.list) if (typeof m[a] === 'string' && /^[A-Za-z0-9]{2,20}$/.test(m[a]) && m[a] !== 'Escape') Keys.put(a, m[a]);
    for (const a of ['KeyC', 'KeyZ', 'KeyB', 'Digit2', 'KeyG']) if (!Keys.map[a] && Keys.list.some(x => x[0] !== a && Keys.at(x[0]) === a)) Keys.put(a, ['KeyX', 'KeyV', 'KeyB', 'KeyN', 'KeyJ'].find(c => !Keys.list.some(x => Keys.at(x[0]) === c)) || ({ KeyB: 'F8', Digit2: 'F7', KeyG: 'F6' }[a] || 'F9')); // (you use that key for something else since before crouching came: it gets a free one)
    if (new Set(Keys.list.map(x => Keys.at(x[0]))).size < Keys.list.length) Keys.map = {}; // (two actions on one key: a broken save)
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify({ ...this.v, keys: Keys.map })); } catch (e) { } this.apply(); },
  apply() {
    const c = $('cross'), v = this.v; c.classList.toggle('dot', v.cross === 'dot'); c.classList.toggle('circle', v.cross === 'circle'); c.style.setProperty('--cc', v.crossCol); c.style.setProperty('--cs', v.crossSize);
    if (this.adsPut) this.adsPut(); document.querySelectorAll('kbd[data-k]').forEach(e => { e.textContent = Keys.label(e.dataset.k); }); if (G.player && G.state !== 'menu') { try { buildSlots(); } catch (e) { } }
    $('fpsN').style.display = v.fps ? '' : 'none'; if (v.fps) this.count();
  },
  // the numbers beside the health bars, on or off (words such as DODGE only if you ask for them; only your own ever show: hitfeel.js)
  shows(f, text) { return this.v.nums !== 'off' || !/^[-+✦]*\d/.test(text); },
  count() { // pictures per second, twice a second
    if (this.counting) return; this.counting = true; let n = 0, t0 = performance.now();
    const go = (t) => { if (!this.v.fps) { this.counting = false; return; } n++; if (t - t0 >= 500) { $('fpsN').textContent = Math.round(n * 1000 / (t - t0)) + ' fps'; n = 0; t0 = t; } requestAnimationFrame(go); }; requestAnimationFrame(go);
  },
  get on() { return !$('opt').classList.contains('hidden'); },
  open(tab) { if (tab) this.tab = tab; this.wait = null; $('opt').classList.remove('hidden'); this.draw(); },
  close() { this.wait = null; $('opt').classList.add('hidden'); document.body.classList.remove('picSide'); },
  row(name, html, note) { return `<div class="oRow"><div><b>${name}</b>${note ? `<small>${note}</small>` : ''}</div><div class="oV">${html}</div></div>`; },
  range(id, a, b, s, val, show) { return `<input type="range" id="o_${id}" min="${a}" max="${b}" step="${s}" value="${val}" aria-label="${id}"><span class="oN" id="o_${id}N">${show(val)}</span>`; },
  pick(id, list, val) { return list.map(([k, n]) => `<button class="btn sm${k === val ? ' on' : ''}" data-o="${id}" data-v="${k}">${n}</button>`).join(''); },
  draw() {
    const v = this.v, pc = (x) => Math.round(x * 100) + '%', yn = [['true', 'On'], ['false', 'Off']]; document.querySelectorAll('#opt [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === this.tab));
    const snd = this.tab === 'sound'; document.body.classList.toggle('picSide', this.tab === 'picture' && this.on); $('optSnd').style.display = snd ? '' : 'none'; $('optBody').style.display = snd ? 'none' : '';
    const pages = {
      picture: () => Picture.page(this),
      sound: () => '', // (those stand in the page already: index.html, game.js)
      mouse: () => this.row('Mouse speed', this.range('sens', 0.3, 2.5, 0.05, G.sens || 1, pc)) + this.row('Aiming sensitivity (ADS)', this.range('aim', 0.1, 2, 0.05, v.aim, pc), 'While aiming: 100% = same as your mouse speed') + this.row('Upside-down mouse', this.pick('invert', yn, String(v.invert)), 'Mouse forward looks down') +
        this.row('Block and aim', this.pick('toggle', [['false', 'Hold'], ['true', 'Press on / off']], String(v.toggle))) + this.row('Skills you place on the ground', this.pick('quick', [['false', 'Hold to aim'], ['true', 'Cast at once']], String(v.quick))),
      keys: () => this.row('Switching weapons', this.pick('swap', [['one', 'One key: back and forth'], ['two', 'Two keys: one each']], v.swap), v.swap === 'two' ? `${Keys.label('Digit1')} takes your first weapon, ${Keys.label('Digit2')} your second` : `${Keys.label('Digit1')} switches to your other weapon`) + `<div class="oKeys">${Keys.list.filter(([a]) => a !== 'Digit2' || v.swap === 'two').map(([a, n]) => [a, a === 'Digit1' && v.swap === 'two' ? 'First weapon' : n]).map(([a, n]) => `<div class="oRow"><b>${n}</b><button class="btn sm oK${this.wait === a ? ' wait' : ''}" data-key="${a}">${this.wait === a ? 'Press a key…' : Keys.label(a)}</button></div>`).join('')}</div><p class="oP">Click one, then press a key or an extra mouse button. A key that is already taken swaps places. Esc cancels. Left and right click stay attack and block.</p><button class="btn sm" data-reset="1">Back to the normal keys</button>`,
      screen: () => this.row('Field of view', this.range('fov', 60, 95, 1, G.fov, (x) => x + '°')) + this.row('Camera shake on heavy hits', this.range('shake', 0, 1, 0.1, v.shake, pc)) + this.row('Damage numbers', this.pick('nums', [['mine', 'On'], ['off', 'Off']], v.nums)) + this.row('Words too (dodge, blocked, healing)', this.pick('words', [['off', 'Off'], ['on', 'On']], v.words)) +
        this.row('Crosshair', this.pick('cross', [['cross', 'Cross'], ['dot', 'Dot'], ['circle', 'Circle']], v.cross)) + this.row('Crosshair color', ['#ffffff', '#7dff6a', '#4fe3ff', '#ffe14a', '#ff5fd0'].map(c => `<button class="oC${c === v.crossCol ? ' on' : ''}" style="background:${c}" data-o="crossCol" data-v="${c}" aria-label="${c}"></button>`).join('')) +
        this.row('Crosshair size', this.range('crossSize', 0.5, 2, 0.1, v.crossSize, pc)) + this.row('Frames per second', this.pick('fps', yn, String(v.fps)), 'A small counter in the corner')
    };
    $('optBody').innerHTML = pages[this.tab]();
  },
  init() {
    this.load(); const box = $('opt'), nm = { sens: 1, fov: 1 };
    box.addEventListener('input', (e) => {
      const id = (e.target.id || '').slice(2); if (e.target.type !== 'range' || !/^o_/.test(e.target.id)) return; const x = parseFloat(e.target.value); $('o_' + id + 'N').textContent = id === 'fov' ? x + '°' : Math.round(x * 100) + '%';
      if (id.startsWith('pic_')) { const was = Picture.look; Picture.set(id.slice(4), x); if (was !== 'own') document.querySelectorAll('[data-o="pic_look"]').forEach(b => b.classList.remove('on')); return; } // (not drawn anew: the slider is still in your hand)
      if (nm[id]) { G[id] = x; for (const i of id === 'sens' ? ['sens', 'sens2'] : ['fov']) $(i).value = x; saveSettings(); } else { this.v[id] = x; this.save(); }
    });
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) { if (e.target === box) this.close(); return; } if (b.closest('#optSnd')) return; const d = b.dataset;
      if (b.id === 'optDone') return this.close(); if (d.tab) { this.tab = d.tab; this.wait = null; } else if (d.key) { this.wait = this.wait === d.key ? null : d.key; b.blur(); } else if (d.reset) { Keys.map = {}; this.save(); }
      else if (d.o === 'pic_look') Picture.pick(d.v); else if (d.o === 'pic_soft') Picture.setSoft(d.v === 'true'); else if (d.o) { this.v[d.o] = d.v === 'true' ? true : d.v === 'false' ? false : d.v; this.save(); }
      this.draw();
    });
    // while the window is open the keys belong to it
    const take = (code) => { if (code !== 'Escape') { Keys.set(this.wait, code); for (const k in keys) keys[k] = false; this.save(); } this.wait = null; this.draw(); };
    addEventListener('keydown', (e) => { if (!this.on) return; if (this.wait) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) take(e.code || 'Escape'); } else if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); } else e.stopPropagation(); }, true);
    addEventListener('mousedown', (e) => { if (!this.on || !this.wait || ![1, 3, 4].includes(e.button)) return; e.preventDefault(); e.stopImmediatePropagation(); take('Mouse' + e.button); }, true);
    addEventListener('mouseup', (e) => { if (this.on && e.button > 2) e.preventDefault(); }, true); // (no "back" in the browser)
    for (const id of ['optHome', 'optPause']) $(id).onclick = () => { Sfx.init(); this.open(); };
    try { if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { Keys.names = m; this.apply(); }, () => { }); } catch (e) { }
    this.apply();
  }
};
