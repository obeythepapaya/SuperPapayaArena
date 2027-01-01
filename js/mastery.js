'use strict';
// ================= reasons to come back (user, 2026-12-30: "Death recaps saved based on sessions. Add weapon mastery unlocks for skins. And level mastery to show off. Add those changes to get points for skins.") =================
// Mastery = every weapon has a level from 1 to 20. It grows with what you do with that weapon; every level gives seeds, level 10 unlocks that weapon's own skin, at 20 the weapon shines.
//           Looks only, never a number in a fight. The levels travel with the look (skins.js, the fifth part), so everybody sees them.
// Goals   = three small goals a day, for seeds.
// Deaths  = what took you down, kept for every session (closing the game ends one), so you can read it in peace.
const MASTER = {
  order: ['gsword', 'hatchet', 'spear', 'sns', 'musket', 'void', 'fire', 'life', 'ice', 'gaxe', 'hammer'], top: 20, skinAt: 10,
  need: (l) => 100 + 60 * (l - 1),               // from level l to the next one: the first takes one game, the whole way about forty games with that weapon
  dmg: 0.1, kill: 20, win: 80, bots: 0.5,        // points per damage or healing, per opponent taken down, per win; against bots half
  seeds: (l) => (l % 5 ? 10 : 40)                // seeds for reaching level l
};
const Mastery = (() => {
  const KEY = 'papaya.mastery', M = { xp: {} }, day0 = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }, num = (x, m) => (Number.isFinite(x) ? clamp(x, 0, m) : 0);
  let goals = { day: 0, list: [] }, was = null, news = [], dirty = 0, sum = null;
  const total = (l) => { let s = 0; for (let i = 1; i < l; i++) s += MASTER.need(i); return s; }, MAX = total(MASTER.top);
  const levelOf = (xp) => { let l = 1; while (l < MASTER.top && xp >= MASTER.need(l)) xp -= MASTER.need(l++); return { l, at: l >= MASTER.top ? 0 : xp, of: MASTER.need(l) }; };
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const w of MASTER.order) M.xp[w] = num(o.xp && o.xp[w], MAX); if (o.goals && Array.isArray(o.goals.list)) goals = { day: o.goals.day | 0, list: o.goals.list.filter(g => g && KIND(g.k)).slice(0, 3).map(g => ({ k: g.k, w: MASTER.order.includes(g.w) ? g.w : '', n: num(g.n, 1e5) || 1, at: num(g.at, 1e5), got: !!g.got })) }; } catch (e) { for (const w of MASTER.order) M.xp[w] = M.xp[w] || 0; }
  M.save = () => { dirty = 0; try { localStorage.setItem(KEY, JSON.stringify({ xp: M.xp, goals })); } catch (e) { } };
  M.info = (w) => levelOf(M.xp[w] || 0); M.max = MAX;
  // what the others get to see: one sign per weapon
  M.code = () => MASTER.order.map(w => M.info(w).l.toString(36)).join('');
  M.of = (f, w) => { const c = f && f.look && f.look.mast, i = MASTER.order.indexOf(w); return c && i >= 0 && c[i] ? clamp(parseInt(c[i], 36) || 0, 0, MASTER.top) : 0; };
  M.badge = (l) => (l > 1 ? `<em class="mLv${l >= MASTER.top ? ' top' : l >= MASTER.skinAt ? ' hi' : ''}" title="Weapon mastery ${l}">${l}</em>` : '');
  M.best = (f) => (f && !f.beast && f.wids ? Math.max(0, ...f.wids.map(w => M.of(f, w))) : 0);
  M.owns = (id) => { const m = SKINS[id] && SKINS[id].master; return !!m && M.info(m).l >= MASTER.skinAt; };
  M.sync = () => { // the look you send along and the skins you own follow the levels
    const l = Look.parse(Purse.look); l.mast = M.code(); for (const id in SKINS) if (M.owns(id) && !Purse.own.includes(id)) Purse.own.push(id); Purse.look = Look.text(l); if (G.player && G.player.look) G.player.look.mast = l.mast;
  };
  const say = (html) => { const b = $('feed'); if (!b || !G.player || G.state === 'menu') return; const e = document.createElement('div'); e.className = 'feedItem mNews'; e.innerHTML = html; b.prepend(e); setTimeout(() => e.remove(), 7000); };
  const pay = (n, html) => { Purse.seeds += n; Purse.save(); news.push(`${html} <b><i class="seed"></i>+${n}</b>`); say(`${html} · <i class="seed"></i>+${n}`); };
  function gain(w, x) {
    if (!(x > 0) || M.xp[w] == null) return; const a = M.info(w).l; M.xp[w] = Math.min(MAX, M.xp[w] + x); if (sum) sum[w] = (sum[w] || 0) + x; dirty = dirty || 1; const b = M.info(w).l;
    for (let l = a + 1; l <= b; l++) pay(MASTER.seeds(l), `${wIc(w)} ${WEAPONS[w].name} mastery ${l}${l === MASTER.skinAt ? ': its own skin is yours' : l === MASTER.top ? ': your weapon shines' : ''}`); if (b > a) { M.sync(); Purse.save(); M.save(); }
  }

  // ---- the goals of the day ----
  function KIND(k) { return { dmg: (g) => `Deal ${g.n.toLocaleString('en-US')} damage`, kill: (g) => `Take down ${g.n} opponents`, win: (g) => (g.n > 1 ? `Win ${g.n} matches` : 'Win a match'), play: (g) => `Finish ${g.n} matches` }[k]; }
  M.PAYS = 15;
  function fresh() {
    const d = day0(); if (goals.day === d && goals.list.length === 3) return; const r = (n) => Math.floor(Math.random() * n), mine = (G.playerWeapons || []).filter(w => MASTER.order.includes(w)), w = mine[r(mine.length)] || 'gsword';
    goals = { day: d, list: [r(2) ? { k: 'dmg', w: '', n: 6000 } : { k: 'kill', w: '', n: 10 }, r(2) ? { k: 'dmg', w, n: 3000 } : { k: 'kill', w, n: 5 }, r(2) ? { k: 'win', w: '', n: 1 + r(2) } : { k: 'play', w: '', n: 3 }].map(g => ({ ...g, at: 0, got: false })) }; M.save();
  }
  const words = (g) => KIND(g.k)(g) + (g.w ? ` with the ${WEAPONS[g.w].name.toLowerCase()}` : '');
  function step(k, w, n) { fresh(); for (const g of goals.list) if (g.k === k && (!g.w || g.w === w) && !g.got) { g.at = Math.min(g.n, g.at + n); dirty = dirty || 1; if (g.at >= g.n) { g.got = true; pay(M.PAYS, `Goal done: ${words(g)}`); M.save(); } } }
  M.goals = () => { fresh(); return goals.list.map(g => ({ ...g, text: words(g) })); };

  // ---- counted from your own numbers, the same on every screen: whoever runs the match sends them along ----
  const humans = () => G.fighters.some(f => f !== G.player && f.human && !f.gone);
  M.begin = () => { was = null; news = []; sum = {}; };
  M.tick = (dt) => {
    const f = G.player, s = f && f.stats; if (dirty && (dirty += dt) > 6) M.save(); if (!s || G.practice || G.jeddy || G.state === 'menu') { was = null; return; }
    const now = { d: (s.dmg || 0) + (s.heal || 0), h: s.dmg || 0, k: s.kills || 0 }, o = was; was = now; if (!o || now.d < o.d || now.k < o.k) return;
    const d = now.d - o.d, k = now.k - o.k; if (!d && !k) return; const w = f.wid; step('dmg', w, Math.max(0, now.h - o.h)); step('kill', w, k); if (!f.manning) gain(w, (d * MASTER.dmg + k * MASTER.kill) * (humans() ? 1 : MASTER.bots));
  };
  // the end of a game, right before its seeds are shown. paid = it was a real one (Purse.earn)
  M.done = (won, whole, paid) => { if (paid && !G.jeddy) { step('play', '', 1); if (whole && won) { step('win', '', 1); const t = Object.values(sum || {}).reduce((a, b) => a + b, 0); if (t > 0) for (const w in { ...sum }) gain(w, MASTER.win * (humans() ? 1 : MASTER.bots) * sum[w] / t); } } M.save(); };
  M.endHtml = () => { // what this game did for your weapons
    const rows = Object.entries(sum || {}).filter(x => x[1] >= 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w, x]) => { const i = M.info(w); return `<div class="mEnd">${wIc(w)}<span>${WEAPONS[w].name} <b>${i.l}</b></span><i class="mBar"><q style="width:${i.l >= MASTER.top ? 100 : Math.round(i.at / i.of * 100)}%"></q></i><small>+${Math.round(x)}</small></div>`; }), n = news; news = []; sum = {};
    return rows.length || n.length ? `<div class="mEnds">${rows.join('')}</div>${n.map(x => `<div class="mGot">${x}</div>`).join('')}` : '';
  };
  M.debug = { gain, step, get goals() { return goals; }, fresh };
  return M;
})();
{
  let busy = false; const earn = Purse.earn; Purse.earn = (won, whole) => { busy = true; const n = earn(won, whole); busy = false; Mastery.done(won, whole, n > 0); return n; };
  const reset = Purse.reset; Purse.reset = () => { reset(); if (!busy) Mastery.begin(); }; // (paying a game out empties the purse's own count, not this one)
  const tick = Purse.tick; Purse.tick = (dt) => { tick(dt); Mastery.tick(dt); };
  Mastery.sync(); addEventListener('pagehide', () => Mastery.save());
}

// ================= what took you down, session by session =================
const Deaths = (() => {
  const KEY = 'papaya.deaths', D = { all: [], seen: 0 }, esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), n0 = (x) => Math.round(+x || 0).toLocaleString('en-US');
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(a)) D.all = a.filter(s => s && Array.isArray(s.d)).slice(-8); } catch (e) { }
  let id = ''; try { id = sessionStorage.getItem('papaya.session') || ''; if (!id) sessionStorage.setItem('papaya.session', id = Date.now().toString(36)); } catch (e) { id = 'now'; }
  const now = () => { let s = D.all.find(x => x.id === id); if (!s) { D.all.push(s = { id, t: Date.now(), d: [] }); D.all = D.all.slice(-8); } return s; };
  // one line on what to do about it
  D.tip = (r) => {
    if (r.held > r.all * 0.4) return `You were staggered or stunned for ${n0(r.held)} of it. The first hit is the one to roll or block.`;
    if (r.tired) return 'You had no stamina left: no roll and no block. Keep 45 for the roll that matters.';
    if (r.who > 1) return `${r.who} opponents were on you at once. Step back to your team or put a wall between you.`;
    if (r.pots > 0 && r.secs > 3) return `You still had ${r.pots} potion${r.pots > 1 ? 's' : ''}. Drink while they recover from a heavy attack.`;
    if (r.heavy > r.all * 0.4) return 'Mostly heavy attacks. They wind up long enough to roll through them.';
    if (r.dot > r.all * 0.35) return 'Mostly fire, bleeding or poison. It keeps ticking after you got away: heal right after, not before.';
    return '';
  };
  D.add = (r) => { if (G.practice || G.jeddy) return; const s = now(); s.d.push({ ...r, at: Date.now() }); s.d = s.d.slice(-60); try { localStorage.setItem(KEY, JSON.stringify(D.all)); } catch (e) { } };
  const clock = (t) => { const d = new Date(t); return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0'); }, icon = (x) => Recap.icon({ what: x.what, wid: WEAPONS[x.wid] ? x.wid : 'gsword', src: x.wid ? {} : null });
  const one = (r) => `<details class="dRow"><summary><span class="dT">${clock(r.at)}</span><span class="dW">${WEAPONS[r.wid] ? wIc(r.wid) : ''}<b>${esc(r.by || 'The ground')}</b>${r.last ? ` with <u>${esc(r.last)}</u>` : ''}</span><span class="dD">${n0(r.all)}</span></summary>` +
    (r.rows || []).map(x => `<div class="rcR"><span class="rcI">${icon(x)}</span><span class="rcN">${esc(x.name)}${x.n > 1 ? ` <s>× ${x.n | 0}</s>` : ''}${r.who > 1 && x.src ? ` <em>${esc(x.src)}</em>` : ''}</span><i><q style="width:${Math.round(x.d / r.rows[0].d * 100)}%"></q></i><b>${n0(x.d)}</b></div>`).join('') +
    `<div class="dN">${esc(r.mode)} · you played ${esc(r.me)}${r.left ? ` · ${esc(r.by)} had ${n0(r.left)} health left` : ''}</div>${r.tip ? `<div class="dTip">${esc(r.tip)}</div>` : ''}</details>`;
  const most = (L, key) => { const m = new Map(); for (const [k, n] of L) if (k) m.set(k, (m.get(k) || 0) + n); return [...m].sort((a, b) => b[1] - a[1])[0]; };
  D.draw = (pick) => {
    const L = D.all.filter(s => s.d.length).slice().reverse(), box = $('dBox'); if (!L.length) { box.innerHTML = '<p class="dNone">Nothing yet. When you fall in a match, what took you down is kept here.</p>'; return; }
    const s = L.find(x => x.id === pick) || L[0], k = most(s.d.map(r => [r.last, 1])), h = most(s.d.flatMap(r => (r.rows || []).map(x => [x.name, x.d]))), w = most(s.d.map(r => [r.wid && WEAPONS[r.wid] ? WEAPONS[r.wid].name : '', 1]));
    box.innerHTML = `<div class="dTabs">${L.map(x => `<button class="btn sm${x === s ? ' on' : ''}" data-id="${esc(x.id)}">${x.id === id ? 'This session' : new Date(x.t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + clock(x.t)} <small>${x.d.length}</small></button>`).join('')}</div>` +
      `<div class="dSum"><div><b>${s.d.length}</b><small>${s.d.length === 1 ? 'death' : 'deaths'}</small></div><div><b>${esc(w ? w[0] : '-')}</b><small>beat you most often</small></div><div><b>${esc(k ? k[0] : '-')}</b><small>most last hits</small></div><div><b>${esc(h ? h[0] : '-')}</b><small>most damage${h ? ': ' + n0(h[1]) : ''}</small></div></div>` + s.d.slice().reverse().map(one).join('');
    const f = box.querySelector('.dRow'); if (f) f.open = true; box.querySelectorAll('.dTabs button').forEach(b => b.onclick = () => D.draw(b.dataset.id));
  };
  D.open = () => { const o = $('dLog'); D.draw(); o.classList.remove('hidden'); $('dDone').focus(); const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } }, shut = () => { o.classList.add('hidden'); document.removeEventListener('keydown', key, true); }; document.addEventListener('keydown', key, true); $('dDone').onclick = shut; o.onclick = (e) => { if (e.target === o) shut(); }; };
  return D;
})();

// ================= the page =================
const MasterUI = {
  draw() {
    $('mGoals').innerHTML = Mastery.goals().map(g => `<div class="mGoal${g.got ? ' got' : ''}"><span>${g.w ? wIc(g.w) : ''}${g.text}</span><i class="mBar"><q style="width:${Math.round(g.at / g.n * 100)}%"></q></i><small>${g.got ? 'Done' : `${Math.floor(g.at).toLocaleString('en-US')} / ${g.n.toLocaleString('en-US')}`}</small><b><i class="seed"></i>${Mastery.PAYS}</b></div>`).join('');
    const mine = new Set(G.playerWeapons), L = MASTER.order.filter(w => TREES[w] && WEAPONS[w]).sort((a, b) => mine.has(b) - mine.has(a) || Mastery.xp[b] - Mastery.xp[a]);
    $('mGrid').innerHTML = L.map(w => { const i = Mastery.info(w), id = Object.keys(SKINS).find(k => SKINS[k].master === w), s = SKINS[id], c = s ? [s.armor, s.leather, s.gold, s.fx] : [], top = i.l >= MASTER.top;
      return `<div class="mCard${mine.has(w) ? ' mine' : ''}"><div class="mTop">${wIc(w)}<b>${WEAPONS[w].name}</b>${Mastery.badge(i.l) || '<em class="mLv">1</em>'}</div><i class="mBar"><q style="width:${top ? 100 : Math.round(i.at / i.of * 100)}%"></q></i><small>${top ? 'Mastered' : `${Math.floor(i.at)} / ${i.of} to level ${i.l + 1}`}</small>` + (s ? `<button class="mSkin${i.l >= MASTER.skinAt ? ' own' : ''}" data-look="${id}"><span class="lkSw">${c.map(x => `<i style="background:#${x.toString(16).padStart(6, '0')}"></i>`).join('')}</span><span>${s.name}<small>${i.l >= MASTER.skinAt ? 'Yours' : 'Level ' + MASTER.skinAt}</small></span></button>` : '') + '</div>'; }).join('');
    $('mSeeds').innerHTML = `<i class="seed"></i><b>${Purse.seeds}</b> seeds`;
  },
  init() {
    $('goMast').onclick = () => { Sfx.init(); showPage('pgMast'); this.draw(); }; $('mastBack').onclick = () => showPage('pgHome'); for (const b of ['goDeaths', 'deathsPause', 'deathsEnd']) $(b).onclick = () => { Sfx.init(); Deaths.open(); };
    $('mGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-look]'); if (b) { Sfx.init(); showPage('pgLook'); LookUI.pick(b.dataset.look); } });
  }
};
