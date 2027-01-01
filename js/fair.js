'use strict';
// ================= fair fights over the internet: what you saw is what counts (2026-12-25; the host decides, and a guest sees everything a moment later) =================
// 1. A roll or a block pressed before the blow could be seen on your screen still counts: the blow is taken back and struck again against what you did.
// 2. Your blows and shots are measured against where the others were on your screen, not where they are by now.
// 3. Your own roll and guard start the moment you press; the host's word follows (net.js: snap, puppet).
const Fair = {
  MOST: 0.22, SHOT: 0.15, EASE: 0.037, // (s: how far back a blow can be taken; how far back a flying shot looks; a guest's screen draws the others about this much behind the last word)
  on() { return Net.isHost && G.state === 'fight'; },
  link(f) { return this.on() && f && f.human && f.ctrl && f.ctrl.fr ? f.ctrl.fr : null; },
  // ---- the host remembers: when each snapshot went out, and where everybody was
  sent(fr) { const L = fr.sent || (fr.sent = []); L.push([fr.sn = (fr.sn || 0) + 1, G.time]); if (L.length > 40) L.shift(); return fr.sn; },
  // the moment of the fight that was on the guest's screen when they wrote this
  saw(fr, sn) { const L = fr.sent || []; let t = null; for (let i = L.length - 1; i >= 0; i--) if (L[i][0] <= sn) { t = L[i][1]; break; } return t == null || t > G.time ? G.time : Math.max(t, G.time - this.MOST); },
  heard(fr, sn) { if (!Number.isFinite(sn)) return; const l = G.time - this.saw(fr, sn); fr.lag = fr.lag == null ? l : fr.lag + (l - fr.lag) * 0.15; },
  tick() {
    for (const f of G.fighters) {
      const H = f._place || (f._place = []); H.push([G.time, f.pos.x, f.pos.y, f.pos.z]); while (H.length > 2 && H[0][0] < G.time - 0.4) H.shift();
      if (f._hits && f._hits.length) f._hits = f._hits.filter(h => G.time - h.T <= this.MOST && G.time >= h.T);
      const d = f._doom; if (d && (G.time >= d.t || G.time < d.t - 1 || !f.alive)) { f._doom = null; if (f.alive && f.hp <= 0) G.kill(f, d.src); }
    }
  },
  // ---- 2: the enemies of a guest stand where they stood on that guest's screen, while fn runs
  view(f, most) { const fr = this.link(f); return fr && fr.lag > 0.012 ? Math.min(most || this.MOST, fr.lag + this.EASE) : 0; },
  begin(f, most) {
    const back = this.view(f, most); if (!back) return null; const t = G.time - back, L = [];
    for (const e of G.fighters) {
      const H = e._place; if (!e.alive || e.team === f.team || !H || H.length < 2) continue; let i = H.length - 1; while (i > 0 && H[i][0] > t) i--;
      const a = H[i], b = H[Math.min(i + 1, H.length - 1)], k = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0, x = a[1] + (b[1] - a[1]) * k, y = a[2] + (b[2] - a[2]) * k, z = a[3] + (b[3] - a[3]) * k;
      if (Math.hypot(x - e.pos.x, z - e.pos.z) > 2.2) continue; L.push([e, e.pos.x, e.pos.y, e.pos.z, x, y, z]); e.pos.set(x, y, z);
    }
    return L;
  },
  end(L) { if (L) for (const [e, x, y, z, a, b, c] of L) { e.pos.x += x - a; e.pos.y += y - b; e.pos.z += z - c; } }, // (whatever pushed them meanwhile stays)
  // ---- 1: a blow on a guest is remembered with what they were like just before it
  take(f) {
    const st = {}; for (const k in f.st) st[k] = Object.assign({}, f.st[k]);
    return { T: G.time, hp: f.hp, stamina: f.stamina, staminaDelay: f.staminaDelay, mana: f.mana, st, act: f.act, at: f.act ? f.act.t : 0, buffer: f.buffer, ibuf: f.ibuf, line: f.line.slice(), charging: f.charging, prep: f.prep, vy: f.vy, yOff: f.yOff, _upT: f._upT, knock: f.knock.clone(), blocking: f.blocking, healing: f.healing && Object.assign({}, f.healing), combo: f.combo, potions: f.potions };
  },
  put(f, s, hp) {
    const dt = Math.max(0, G.time - s.T); for (const k of ['stamina', 'staminaDelay', 'mana', 'act', 'buffer', 'ibuf', 'charging', 'prep', 'vy', 'yOff', '_upT', 'blocking', 'healing', 'combo']) f[k] = s[k];
    f.line = s.line.slice(); f.knock.copy(s.knock); f.hp = hp; f.st = {}; for (const k in s.st) { const x = Object.assign({}, s.st[k]); if (x.t != null) x.t -= dt; if (!(x.t <= 0)) f.st[k] = x; }
    if (s.act) { s.act.t = s.at + dt * pace(s.act); if (s.act.t >= s.act.dur) f.act = null; }
  },
  struck(src, tgt, amt, o, run) { // run = the blow itself
    const fr = this.link(tgt); if (!fr || this.busy || !(fr.lag > 0.012) || o.quiet || src === tgt || !tgt.alive) return run();
    if (tgt._doom) return false; // (already down, only the guest may still have rolled in time)
    const s = this.take(tgt), S = src.stats, was = [S.dmg, tgt.hp], sk = G.curSkill, oo = Object.assign({}, o); this.fr = fr; const did = run(); this.fr = null;
    if (did) (tgt._hits || (tgt._hits = [])).push({ T: G.time, s, src, amt, o: oo, sk, dmg: S.dmg - was[0], lost: was[1] - tgt.hp }); return did;
  },
  // the last blow waits as long as word from the guest takes, so a roll in time saves them
  dies(tgt, src) { if (!this.fr || this.busy || tgt._doom) return false; tgt._doom = { t: G.time + Math.min(this.MOST, this.fr.lag + 0.034), src }; tgt.healing = null; return true; },
  // the guest did something (go) that saves you if it was in time; ok(f) = did it work
  answer(f, sn, go, ok) {
    const fr = f.ctrl.fr, seen = this.saw(fr, sn), L = (f._hits || []).filter(h => h.T > seen + 0.001 && G.time - h.T <= this.MOST); if (!L.length || !f.alive) return false;
    const now = this.take(f), hp = f.hp, doom = f._doom, back = L.reduce((a, h) => a + h.lost, 0);
    this.put(f, L[0].s, Math.min(f.maxHp, hp + back)); f._doom = null; go(f);
    if (!ok(f)) { this.put(f, now, hp); f._doom = doom; return false; }
    f._hits = f._hits.filter(h => !L.includes(h)); this.busy = true; const sk = G.curSkill;
    try { for (const h of L) { h.src.stats.dmg -= h.dmg; G.curSkill = h.sk; if (h.src.alive) G.damage(h.src, f, h.amt, h.o); } } finally { this.busy = false; G.curSkill = sk; } return true;
  },
  roll(f, dir, sn) { let did = false; if (this.answer(f, sn, () => { did = f.tryDodge(dir); }, () => did)) return true; return f.press('dodge', dir); },
  guard(f, sn) { return this.answer(f, sn, () => { f.rmb = true; f.blocking = !f.act && !f.has('stun') && f.canGuard(); }, () => f.blocking); },
  // ---- 3: on the guest's own screen
  WAY: (() => { const L = [0]; for (let i = 0; i < 100; i++) L.push(L[i] + rollSpeed((i + 0.5) / 100) / 100); return L; })(),
  far(t) { const x = clamp(t / ROLL.to, 0, 1) * 100, i = Math.min(99, Math.floor(x)); return ROLL.dist * (this.WAY[i] + (this.WAY[i + 1] - this.WAY[i]) * (x - i)); }, // (how far a roll has come after t s)
  // would the host let me roll now? (read only: works on a copy, with the blows counted by the clock)
  mayRoll(f) {
    if (!f.alive || G.state !== 'fight' || f.low === 2 || f.has('stun') || f.reeling() || f.has('root') || f.has('exhaust') || f.has('tomb')) return false;
    const a = f.act; if (!a) return true; const p = Object.create(f); p.act = Object.assign({}, a, { events: (a.events || []).map(e => ({ at: e.at, done: e.at <= a.t })) }); const P = Fighter.prototype;
    if (a.kind === 'dodge') return a.t >= (a.anim === 'dive' ? DIVE.free : ROLL.to); if (a.kind === 'light' || a.kind === 'heavy') return !P.swinging.call(p); return ['stance', 'swap', 'drink'].includes(a.kind);
  },
  start(f, dir) {
    if (!this.mayRoll(f)) return; const d = new V3(dir.x, 0, dir.z); if (d.lengthSq() < 0.01) d.copy(fwd(f.yaw)).negate(); d.normalize();
    const old = f.act ? f.act.n : -1; f.act = { n: 'me' + (this.n = (this.n || 0) + 1), anim: 'roll', kind: 'dodge', slow: 1, t: 0, dur: ROLL.dur, events: [], dash: { dir: d } };
    f._ownRoll = { act: f.act, dir: d, t0: G.time, old, host: null, hostT: 0, sp: f.sp > 1 ? f.sp : BASE_SPEED, hp: f.hp }; f.blocking = false; Sfx3(f, 'roll');
  },
  // the host's word about me: a = its act. Says true while my own roll goes on
  word(f, a) {
    const r = f._ownRoll; if (!r) return false; const age = G.time - r.t0;
    if (a && a[2] === 'dodge' && (r.host === a[0] || (r.host == null && a[0] !== r.old))) { r.host = a[0]; r.hostT = a[3]; }
    else if (r.host != null || age > 0.4 || age < 0) { f._ownRoll = null; return false; } // (over, or the host said no)
    if (r.act.t >= r.act.dur) { f.act = null; return true; } f.act = r.act; return true;
  },
  // how far my own roll is ahead of the host's, on its curved way (fighter.js: rollBend; the host bends it by the same keys a moment later)
  ahead(f, dt) {
    const r = f._ownRoll, t = r.act.t, L = r.way || (r.way = [[0, 0, 0]]), b = L[L.length - 1];
    if (t > b[0]) { rollBend(r.dir, f.moveDir, t, dt); const s = this.far(t) - this.far(b[0]); L.push([t, b[1] + r.dir.x * s, b[2] + r.dir.z * s]); }
    const e = L[L.length - 1]; if (r.host == null) return [e[1], e[2]]; let i = 1; while (i < L.length - 1 && L[i][0] < r.hostT) i++; if (L.length < 2) return [0, 0];
    const p = L[i - 1], q = L[i], k = clamp((r.hostT - p[0]) / Math.max(1e-4, q[0] - p[0]), 0, 1); return [e[1] - lerp(p[1], q[1], k), e[2] - lerp(p[2], q[2], k)];
  },
  unheard(f) { return !!(f._ownRoll && f._ownRoll.host == null); } // (the host has not answered yet: a blow that comes in now may still be taken back)
};
{ const hit = G.damage; G.damage = (src, tgt, amt, o) => Fair.struck(src, tgt, amt, o || {}, () => hit(src, tgt, amt, o)); }
{
  const swing = G.inSwing; G.inSwing = (f, e, r, a) => { if (swing(f, e, r, a)) return true; const L = e.pylon ? null : Fair.begin(f); if (!L) return false; try { return swing(f, e, r, a); } finally { Fair.end(L); } };
  const shot = G.hitscan; G.hitscan = (f, ...x) => { const L = Fair.begin(f); try { return shot(f, ...x); } finally { Fair.end(L); } };
}
