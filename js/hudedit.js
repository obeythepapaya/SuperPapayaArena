'use strict';
// HUD editor (pause menu): click a piece, then move it, size it, fade it, hide it, or choose how its number looks.
// Saved per browser in localStorage 'emberfall.hud2' (the first one was for the HUD before v68, with other places) as { id: { x, y, s, o, w, h, a, n, hide } }:
// pixel offset, scale, the corner it grows from, width, height, opacity, number style, hidden. Missing = as designed.
const HudEdit = (() => {
  // size: 's' = one size for the whole piece, 'wh' = real width and height (the bars), 'sw' / 'swh' = size plus width (and height)
  const PARTS = [
    { id: 'bottom', name: 'Bars and potion together', size: 's', group: true }, { id: 'slotCol', name: 'Weapons and skills together', size: 's', group: true },
    { id: 'hpBar', name: 'Health', size: 'wh', h: 26, num: true }, { id: 'stBar', name: 'Stamina', size: 'wh', h: 17, num: true }, { id: 'mpBar', name: 'Mana', size: 'wh', h: 13, num: true },
    { id: 'slots', name: 'Skills', size: 's' }, { id: 'weapName', name: 'Weapon in hand', size: 's' }, { id: 'altRow', name: 'Other weapon', size: 's' }, { id: 'potRow', name: 'Potions', size: 's' },
    { id: 'myFx', name: 'Your buffs / debuffs', size: 's' }, { id: 'myStatus', name: 'Stunned / rooted text', size: 's' },
    { id: 'topbar', name: 'Score & timer', size: 's' }, { id: 'tgt', name: 'Target frame', size: 'sw' }, { id: 'teamL', name: 'Your team', size: 's' }, { id: 'teamR', name: 'Enemy team', size: 's' },
    { id: 'feed', name: 'Kill feed', size: 's' }, { id: 'gchat', name: 'Chat', size: 'swh', h: 170 }, { id: 'minimap', name: 'Minimap', size: 's', off: true }, { id: 'dps', name: 'Damage meter', size: 's' }, { id: 'center', name: 'Big messages', size: 's' },
  ];
  const INSIDE = { hpBar: 'bottom', stBar: 'bottom', mpBar: 'bottom', potRow: 'bottom', myFx: 'bottom', myStatus: 'bottom', slots: 'slotCol', weapName: 'slotCol', altRow: 'slotCol' }; // these sit in a bigger piece and move with it
  const KEY = 'emberfall.hud2', LIM = { s: [0.4, 2.5], w: [80, 1200], h: [6, 80] }, limOf = (P, k) => P.id === 'gchat' && k === 'h' ? [40, 500] : LIM[k];
  const unit = () => clamp(Math.min(innerHeight / 780, innerWidth / 1240), 0.75, 2.2); let U = 1; // everything grows with the window
  let lay = {};
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object') for (const P of PARTS) if (o[P.id] && typeof o[P.id] === 'object') lay[P.id] = o[P.id]; } catch (e) { lay = {}; }
  for (const id in lay) { const l = lay[id]; for (const k of ['x', 'y', 's', 'w', 'h', 'a']) if (k in l && !Number.isFinite(l[k])) delete l[k]; l.x = l.x || 0; l.y = l.y || 0; l.s = l.s || 1; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(lay)); } catch (e) { } };
  const get = id => lay[id] || (lay[id] = { x: 0, y: 0, s: 1 });
  const outer = id => { const g = lay[INSIDE[id]]; return g ? g.s : 1; };
  const gone = P => { const l = lay[P.id]; return l && l.hide != null ? l.hide : !!P.off; }; // (off: only there once you ask for it)
  const put = (el, k, v) => { if (el.style[k] !== v) el.style[k] = v; };
  // the side it grows away from, so bigger pieces stay on screen
  const cornerOf = (r) => { const cx = (r.left + r.right) / 2 / innerWidth, cy = (r.top + r.bottom) / 2 / innerHeight; return `${cx < 0.33 ? 'left' : cx > 0.67 ? 'right' : 'center'} ${cy < 0.33 ? 'top' : cy > 0.67 ? 'bottom' : 'center'}`; };

  function apply() {
    const u = Math.round(unit() * 100) / 100; if (u !== U) { U = u; document.documentElement.style.setProperty('--u', u); }
    for (const P of PARTS) {
      const el = document.getElementById(P.id); if (!el) continue;
      const l = lay[P.id], s = l ? l.s : 1, r0 = el.getBoundingClientRect();
      if (P.size === 'wh') { // a bar: its place in the stack stays the same size, so the other pieces do not jump
        const w = l && l.w, h = l && l.h;
        put(el, 'width', w ? w + 'px' : ''); put(el, 'marginLeft', w ? `calc((100% - ${w}px) / 2)` : ''); put(el, 'marginRight', w ? `calc((100% - ${w}px) / 2)` : '');
        put(el, 'height', h ? h + 'px' : ''); put(el, 'marginBottom', h ? (P.h * U - h) + 'px' : ''); put(el, 'fontSize', h ? Math.round((h * 0.3 + 6) * 10) / 10 + 'px' : '');
      } else if (P.size !== 's') { put(el, 'width', l && l.w ? l.w + 'px' : ''); if (P.id === 'gchat') put($('gLog'), 'maxHeight', l && l.h ? l.h + 'px' : ''); }
      if (r0.width > 0) put(el, 'transformOrigin', (l && l.o) || cornerOf(r0));
      // pieces centred with transform: translate(-50%) would drift when scaled (the scale stretches that shift too);
      // cancel it out: extra offset = existing shift * (1 - scale)
      let ex = 0, ey = 0;
      if (s !== 1 && r0.width > 0) { const t = getComputedStyle(el).transform, m = new DOMMatrix(t === 'none' ? undefined : t); ex = m.e * (1 - s); ey = m.f * (1 - s); }
      // a smaller window than the one it was laid out in: pull it back so it can still be seen (the saved place stays)
      let fx = el._fx || 0, fy = el._fy || 0; const k = outer(P.id);
      if (l && r0.width > 0 && !drag) {
        const L = r0.left - fx * k, R = r0.right - fx * k, T = r0.top - fy * k, B = r0.bottom - fy * k;
        fx = (L < 0 ? -L : R > innerWidth ? Math.max(-L, innerWidth - R) : 0) / k; fy = (T < 0 ? -T : B > innerHeight ? Math.max(-T, innerHeight - B) : 0) / k;
      }
      if (!l) fx = fy = 0; el._fx = fx; el._fy = fy;
      put(el, 'translate', l ? `${Math.round(l.x + ex + fx)}px ${Math.round(l.y + ey + fy)}px` : ''); put(el, 'scale', s !== 1 ? String(s) : '');
      put(el, 'visibility', gone(P) && !on ? 'hidden' : ''); put(el, 'opacity', gone(P) && on ? '0.25' : l && l.a != null && l.a < 1 ? String(l.a) : '');
    }
  }
  // the number on a bar, the way you chose it
  const NUMS = { both: 'Now / full', now: 'Now', pct: 'Percent', off: 'No number' };
  function num(id, v, max) { const n = (lay[id] && lay[id].n) || 'both'; return n === 'off' ? '' : n === 'now' ? String(v) : n === 'pct' ? Math.ceil(v / max * 100) + '%' : `${v} / ${max}`; }

  let on = false, layer = null, boxes = [], sel = null, drag = false, past = [];
  const mark = () => { const s = JSON.stringify(lay); if (past[past.length - 1] !== s) past.push(s); if (past.length > 60) past.shift(); };
  const undo = () => { if (!past.length) return; lay = JSON.parse(past.pop()); done(); panel(); };
  const done = () => { apply(); apply(); save(); place(); };
  function place() {
    for (const b of boxes) {
      const r = b.el.getBoundingClientRect(), g = b.P.group ? 12 : 0;
      const w = Math.max(r.width, 40) + g * 2, h = Math.max(r.height, 14) + g * 2;
      const x = clamp(r.left + r.width / 2 - w / 2, 0, Math.max(0, innerWidth - w)), y = clamp(r.top + r.height / 2 - h / 2, 0, Math.max(0, innerHeight - h));
      b.box.style.left = x + 'px'; b.box.style.top = y + 'px'; b.box.style.width = w + 'px'; b.box.style.height = h + 'px';
      b.lab.style.top = y < 22 ? (h + 2) + 'px' : '-20px'; // label below the box when it's at the top edge
      b.box.classList.toggle('sel', b === sel);
    }
  }
  const sizeNow = (b, k) => { const l = lay[b.P.id] || {}; return l[k] || Math.round(k === 'h' ? b.P.h * (b.P.id === 'gchat' ? 1 : U) : b.el.offsetWidth); };
  function select(b) { sel = b; place(); panel(); }

  // ---- the settings of the chosen piece
  function panel() {
    const box = $('heSet'); if (!box || !sel) return;
    const P = sel.P, l = lay[P.id] || { s: 1 }, row = (k, name, v, min, max, unit) => `<label class="heR"><span>${name}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="1" value="${v}"><b>${v}${unit}</b></label>`;
    let h = '';
    if (P.size !== 'wh') h += row('s', 'Size', Math.round((l.s || 1) * 100), 40, 250, '%');
    if (P.size.includes('w')) h += row('w', 'Width', sizeNow(sel, 'w'), ...limOf(P, 'w'), ' px');
    if (P.size.includes('h')) h += row('h', 'Height', sizeNow(sel, 'h'), ...limOf(P, 'h'), ' px');
    h += row('a', 'Visibility', Math.round((l.a ?? 1) * 100), 10, 100, '%');
    if (P.num) h += `<label class="heR"><span>Number</span><select id="heNum">${Object.entries(NUMS).map(([k, n]) => `<option value="${k}"${(l.n || 'both') === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
    h += `<label class="heR"><span>Show it</span><input type="checkbox" id="heShow"${gone(P) ? '' : ' checked'}></label><button class="btn sm" id="heOne">Reset this piece</button>`;
    box.innerHTML = h; $('hePick').value = P.id;
    box.querySelectorAll('input[type=range]').forEach(e => {
      const k = e.dataset.k, u = k === 's' || k === 'a';
      e.onpointerdown = e.onkeydown = mark;
      e.oninput = () => { const q = get(P.id); if (k === 's' && !q.o) q.o = cornerOf(sel.el.getBoundingClientRect()); q[k] = u ? e.value / 100 : +e.value; e.nextElementSibling.textContent = e.value + (u ? '%' : ' px'); done(); };
    });
    if (P.num) $('heNum').onchange = (e) => { mark(); get(P.id).n = e.target.value; done(); numbers(); };
    $('heShow').onchange = (e) => { mark(); get(P.id).hide = !e.target.checked; done(); };
    $('heOne').onclick = () => { mark(); delete lay[P.id]; done(); numbers(); panel(); };
  }
  function numbers() { const f = G.player; if (!f) return; $('hpTxt').textContent = num('hpBar', Math.ceil(f.hp), f.maxHp); $('stTxt').textContent = num('stBar', Math.floor(f.stamina), 100); $('mpTxt').textContent = num('mpBar', Math.floor(f.mana), 100); }

  function open() {
    if (on) return; on = true; past = [];
    document.body.classList.add('hudEditing');
    $('pause').classList.add('hidden');
    layer = document.createElement('div'); layer.id = 'hudEdit';
    layer.innerHTML = '<div id="hePanel"><div id="heTop"><b>Edit HUD</b><em>drag me</em></div><div class="heHint">Drag a piece to move it. Drag its yellow squares to size it. Arrow keys nudge it.</div><select id="hePick"></select><div id="heSet"></div>' +
      '<div class="heB"><button class="btn sm" id="heUndo">Undo</button><button class="btn sm" id="heReset">Reset all</button><button class="btn sm" id="heDone">Done</button></div><div class="heHint">Saved in this browser as you go.</div></div>';
    document.body.appendChild(layer);
    boxes = [];
    for (const P of PARTS) {
      const el = document.getElementById(P.id); if (!el) continue;
      if (P.id === 'dps' && !G.practice) continue; // the damage meter only exists in Practice
      const box = document.createElement('div'); box.className = 'heBox' + (P.group ? ' grp' : '');
      const lab = document.createElement('div'); lab.className = 'heLab'; lab.textContent = P.name; box.append(lab);
      const b = { P, el, box, lab }; boxes.push(b);
      for (const g of P.size === 'wh' ? ['e', 's', 'se'] : P.size === 's' ? ['se'] : ['e', 'se']) { const grip = document.createElement('div'); grip.className = 'heGrip ' + g; grip.dataset.g = g; box.append(grip); }
      layer.insertBefore(box, $('hePanel'));
      box.addEventListener('pointerdown', e => { select(b); startDrag(e, b, e.target.dataset.g || ''); });
    }
    $('hePick').innerHTML = boxes.map(b => `<option value="${b.P.id}">${b.P.name}</option>`).join('');
    $('hePick').onchange = (e) => { select(boxes.find(b => b.P.id === e.target.value)); e.target.blur(); };
    $('heUndo').onclick = undo;
    $('heReset').onclick = () => { mark(); lay = {}; done(); numbers(); panel(); };
    $('heDone').onclick = close;
    $('heTop').onpointerdown = (e) => { const p = $('hePanel'), r = p.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; follow(ev => { p.style.left = clamp(ev.clientX - dx, 0, innerWidth - r.width) + 'px'; p.style.top = clamp(ev.clientY - dy, 0, innerHeight - 40) + 'px'; p.style.right = 'auto'; }); };
    apply(); numbers(); select(boxes.find(b => b.P.id === 'hpBar'));
    requestAnimationFrame(place);
  }
  function follow(mv, end) {
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (end) end(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }

  function startDrag(e, b, g) {
    e.preventDefault(); e.stopPropagation(); if (document.activeElement) document.activeElement.blur();
    const before = JSON.stringify(lay), l = get(b.P.id), sx = e.clientX, sy = e.clientY, k = outer(b.P.id), r = b.el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    l.x += b.el._fx || 0; l.y += b.el._fy || 0; b.el._fx = b.el._fy = 0; // (from where you see it)
    const x0 = l.x, y0 = l.y, s0 = l.s, w0 = sizeNow(b, 'w'), h0 = sizeNow(b, 'h'), d0 = Math.max(20, Math.hypot(sx - cx, sy - cy)), wh = b.P.size === 'wh', mid = b.P.id !== 'gchat'; // (all but the chat grow to both sides)
    if (!l.o) l.o = cornerOf(r);
    drag = true; b.box.classList.add('active'); let moved = false;
    follow(ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy; if (!moved && Math.hypot(dx, dy) < 2) return; moved = true;
      if (!g) { l.x = Math.round(x0 + dx / k); l.y = Math.round(y0 + dy / k); const off = innerWidth / 2 - (cx + dx); if (Math.abs(off) < 7) l.x = Math.round(x0 + (dx + off) / k); } // (it catches on the middle of the screen)
      else if (g === 'se' && !wh) l.s = clamp(s0 * Math.hypot(ev.clientX - cx, ev.clientY - cy) / d0, ...LIM.s);
      else { if (g.includes('e')) l.w = Math.round(clamp(w0 + dx * (mid ? 2 : 1) / k / (wh ? 1 : l.s), ...limOf(b.P, 'w'))); if (g.includes('s')) l.h = Math.round(clamp(h0 + dy / k, ...limOf(b.P, 'h'))); }
      apply(); place(); panel();
    }, () => { drag = false; b.box.classList.remove('active'); if (moved) { past.push(before); save(); } else lay = JSON.parse(before); });
  }

  function close() {
    if (!on) return; on = false; sel = null;
    document.body.classList.remove('hudEditing');
    if (layer) layer.remove(); layer = null; boxes = [];
    apply(); save();
    if (G.state === 'paused' || G.netPaused) $('pause').classList.remove('hidden');
  }

  addEventListener('resize', () => { apply(); if (on) place(); });
  // Esc leaves the editor (back to the pause menu) instead of resuming the match
  addEventListener('keydown', e => {
    if (!on) return;
    const n = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
    if (e.code === 'Escape') close();
    else if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) undo();
    else if (n && sel && !/INPUT|SELECT/.test(e.target.tagName)) { mark(); const l = get(sel.P.id), q = e.shiftKey ? 10 : 1; l.x += n[0] * q; l.y += n[1] * q; done(); }
    else return;
    e.stopImmediatePropagation(); e.preventDefault();
  }, true);
  setInterval(() => { if (!drag) apply(); if (on) place(); }, 400); // follow pieces that appear or change size (target frame, kill feed)

  apply();
  const hb = document.getElementById('hudBtn'); if (hb) hb.onclick = open;
  return { open, close, apply, num, unit, get editing() { return on; } };
})();
