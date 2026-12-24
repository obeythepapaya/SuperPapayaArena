'use strict';
// ================= Cinderhorn in the big wars (user, 2026-12-24) =================
// It lives in a burnt hollow at the west edge of the battlefield, halfway between the camps, belongs to neither team and leaves everybody alone who stays away.
// The team that lands the last blow freezes the kill points of the other one for a minute: their kills count for them, but not for their team.
// The one running the war decides everything; the others get `pack()` with the beast and `Cinder.state()` with every picture.
const BOSS = {
  hp: 7000, first: 60, again: 150, freeze: 60,   // seconds: first time out, back after it fell, how long the points are frozen
  see: 11, leash: 17, home: 13.5, walk: 0.6,     // metres: notices you, gives up on you, never farther from its lair than this; part of a fighter's speed
  swipe: { at: 0.5, reach: 4.1, wide: 1.05, dmg: 175, wait: [1.5, 2.6] }, // (0.5 s to see it coming; a block, a roll or two steps back is enough)
  roar: { at: 0.8, r: 7, dmg: 60, wait: [12, 17] }
};
const cssOf = (f) => (f.beast ? '#ff9a52' : TEAM_CSS[f.team]);

const Cinder = {
  f: null, wake: 0, froze: null, // froze = { team, t }: whose kills give no points, and for how many more seconds
  add() { const f = new BeastFighter(2, BOSS.hp); return f; },
  // a new war: it sleeps for the first minute
  start(f) { this.f = f; this.froze = null; this.wake = BOSS.first; this.lay(f); this.show(); },
  lay(f) { const L = G.map.lair || new V3(-50, 0, 0); f.reset(L, Math.PI / 2); f.home = L; f.alive = false; f.hp = 0; f.asleep = true; f.deathT = 9; f.group.visible = false; f.roarT = f.swipeT = -1; },
  rise(f) { const L = f.home; f.reset(L, Math.PI / 2); f.asleep = false; f.group.visible = true; f.wokeT = G.time; if (f.ctrl) f.ctrl.reset(); },
  tick(dt) {
    const f = this.f = G.fighters.find(x => x.beast); this.cool(dt); if (!f || f.gone) return; if (!f.home) this.lay(f);
    if (f.asleep) { if ((this.wake -= dt) <= 0) { this.rise(f); this.woke(); f.roar(); } }
    else if (!f.alive && f.deathT > 5) { f.asleep = true; f.group.visible = false; this.wake = BOSS.again - 5; }
  },
  cool(dt) { const z = this.froze; if (z && (z.t -= dt) <= 0) { this.froze = null; if (G.player) G.msg('', z.team === G.player.team ? 'Your kills count again' : 'Enemy kills count again', 2); } this.show(); },
  woke() { G.msg('', 'Cinderhorn has woken in the west · slay it to freeze the enemy kill points for 1 minute', 4); },
  // who = the team that slew it
  slain(who) { if (who !== 0 && who !== 1) return; this.froze = { team: 1 - who, t: BOSS.freeze }; this.say(); },
  say() {
    const z = this.froze, p = G.player; if (!z || !p) return; const bad = z.team === p.team; $('bigMsg').className = bad ? 'lose' : 'win';
    G.msg(bad ? 'YOUR KILLS ARE FROZEN' : 'ENEMY KILLS ARE FROZEN', bad ? 'The enemy slew Cinderhorn · no points for your team for 1 minute' : 'Your team slew Cinderhorn · no points for the enemy for 1 minute', 4); Net.mute++; try { Sfx.play('iceSpike', 0.6); } finally { Net.mute--; }
  },
  frozen(team) { return !!(this.froze && this.froze.team === team); },
  // one kill, one point; none for or from the beast, none for a frozen team
  point(src, tgt) {
    if (tgt.beast) { this.slain(src ? src.team : -1); return false; } if (src && src.beast) return false;
    const t = src && src.team !== tgt.team ? src.team : 1 - tgt.team; if (this.frozen(t)) { if (src) G.float(tgt, 'NO POINT', 'frozen', src); return false; } G.scores[t]++; return true;
  },
  state(flip) { const z = this.froze; return z ? [flip(z.team), r2n(z.t)] : 0; },
  read(s) { // (on the other screens)
    const was = this.froze; if (!Array.isArray(s)) { if (was) { was.t = 0; } return; } if (was && was.team === s[0]) { was.t = +s[1]; return; }
    this.froze = { team: s[0] === 1 ? 1 : 0, t: clamp(+s[1] || 0, 0, BOSS.freeze) }; if (this.froze.t > BOSS.freeze - 3) this.say();
  },
  show() { const z = G.war && this.froze, p = G.player; for (const [id, t] of [['sBlue', 0], ['sRed', 1]]) { const e = $(id), n = z && z.team === t ? String(Math.ceil(z.t)) : ''; if (e._fz !== n) { e._fz = n; e.classList.toggle('frozen', !!n); if (n) e.dataset.fz = '❄ ' + n; } } }
};
const r2n = (x) => Math.round(x * 100) / 100;

// what sets the one in the war apart from the one in Practice
Object.assign(BeastFighter.prototype, {
  pack() { return [this.asleep ? 1 : 0, r2n(this.roarT), r2n(this.swipeT), this.side, this.foe ? G.fighters.indexOf(this.foe) : -1]; },
  unpack(p) {
    if (!Array.isArray(p)) return; const was = this.asleep; this.asleep = !!p[0]; if (this.asleep) { this.group.visible = false; this.deathT = 9; } else if (was) { this.group.visible = true; if (this.alive) { Cinder.woke(); this.wokeT = G.time; } }
    for (const [k, v] of [['roarT', +p[1]], ['swipeT', +p[2]]]) if (v < 0) { if (this[k] > 0.3) this[k] = -1; } else if (this[k] < 0 || Math.abs(this[k] - v) > 0.35) this[k] = v; // (runs on by itself in between)
    this.side = p[3] < 0 ? -1 : 1; this.foe = G.fighters[p[4]] || null;
  },
  // it sinks down where it stands and burns out
  fall(dt) {
    this.deathT += dt; this.showFlash(dt); const g = this.group; g.visible = !this.asleep; if (this.asleep) return; this.stars.visible = this.rootFx.visible = this.aura.visible = false; this.blob.visible = false;
    this.roarT = this.swipeT = -1; g.rotation.set(0, this.yaw, 0); g.position.copy(this.pos); const u = clamp((this.deathT - 2.6) / 2.2, 0, 1); g.position.y -= u * u * 2.2; this.velEst.set(0, 0, 0); this.look3(dt, 1); if (this.rig) this.rig.mat.userData.u.uHeat.value = Math.max(0, 1.6 - this.deathT * 0.5);
    if (Math.random() < dt * 40 * (1 - u)) G.fx.particle(new V3(this.pos.x + rand(-1.1, 1.1), this.pos.y + rand(0.2, 1.4), this.pos.z + rand(-1.1, 1.1)), new V3(rand(-0.4, 0.4), rand(0.8, 2.2), rand(-0.4, 0.4)), pick([0xff6a1a, 0xffa040, 0x5a2a1a]), rand(0.03, 0.07), rand(0.8, 1.6), -0.5);
  }
});
{ // nobody throws it about, and nobody holds it for long
  const P = BeastFighter.prototype, up = P.update, st = P.addStatus, sg = P.takeStagger;
  P.update = function (dt) {
    if (!this.boss) return up.call(this, dt); if (this.gone) return; if (!this.alive) return this.fall(dt);
    this.knock.multiplyScalar(Math.exp(-dt * 25)); this.vy = Math.min(0, this.vy); this.yOff = Math.max(0, this.yOff - dt * 6); this.stamina = 100; if (this.has('stun')) this.swipeT = this.roarT = -1; up.call(this, dt);
    const h = this.home; if (h && this.alive) { const dx = this.pos.x - h.x, dz = this.pos.z - h.z, l = Math.hypot(dx, dz); if (l > BOSS.home) { this.pos.x = h.x + dx / l * BOSS.home; this.pos.z = h.z + dz / l * BOSS.home; } }
  };
  P.addStatus = function (k, t, d) { if (this.boss) { if (k === 'exhaust' || k === 'stagger' || k === 'down') return; if (k === 'stun') t *= 0.5; if (k === 'root') t *= 0.6; } return st.call(this, k, t, d); };
  P.takeStagger = function (...a) { if (!this.boss) return sg.apply(this, a); };
}

// ---- how it fights: turns on whoever is nearest, swipes with one forepaw, roars everybody off now and then, and goes home when they run
class WarMind extends BeastMind {
  constructor(f) { super(f, f.home || G.map.lair); f.isDummy = false; }
  reset() { super.reset(); this.swT = 1; this.roT = 4; this.did = true; this.roared = true; if (this.f) this.f.foe = null; }
  threat() { }
  around(r) { const f = this.f, L = f.home; return G.fighters.filter(e => e !== f && e.alive && !e.has('vanish') && !(e.safeT > G.time) && d2(e.pos, L) < BOSS.leash && d2(e.pos, f.pos) < r); }
  update(dt) {
    const f = this.f; f.rmb = false; f.moveDir.set(0, 0, 0); if (!f.alive || G.state !== 'fight') return; if (!(dt > 0)) dt = 1 / 60; this.home = f.home;
    this.swT -= dt; this.roT -= dt; if (f.has('stun')) { this.did = this.roared = true; return; }
    const turnTo = (yaw, w0) => { const w = wrapAngle(yaw - f.yaw); this.w = lerp(this.w || 0, clamp(w * 3, -w0, w0), 1 - Math.exp(-dt * 7)); f.faceYaw = f.yaw = wrapAngle(f.yaw + this.w * dt); return Math.abs(w); };
    // the blow itself, once it is on its way
    if (f.swipeT >= 0) { if (f.foe) turnTo(yawTo(f.pos, f.foe.pos), 0.5); if (!this.did && f.swipeT >= BOSS.swipe.at) { this.did = true; const S = BOSS.swipe; for (const e of this.around(S.reach + 0.5)) if (Math.abs(e.pos.y - f.pos.y) < 2 && d2(e.pos, f.pos) < S.reach + e.radius && Math.abs(wrapAngle(yawTo(f.pos, e.pos) - f.yaw)) < S.wide) G.damage(f, e, S.dmg, { kind: 'melee', heavy: true, knock: 1.6 }); } return; }
    if (f.roarT >= 0) {
      if (!this.roared && f.roarT >= BOSS.roar.at) { this.roared = true; const R = BOSS.roar; G.fx.ring(f.pos, R.r, 0xff7a2a); G.fx.ring(f.pos, R.r * 0.6, 0xffc060); G.shakeAt(f, 0.4); for (const e of this.around(R.r)) G.damage(f, e, R.dmg, { kind: 'magic', heavy: true, stagger: true, knock: 2.6 }); } return;
    }
    // who it is after
    this.pickT = (this.pickT || 0) - dt; const foe = f.foe, lost = foe && (!foe.alive || foe.dropped || foe.has('vanish') || d2(foe.pos, f.home) > BOSS.leash);
    if (lost || this.pickT <= 0) { this.pickT = 0.6; let best = null, bs = 1e9; for (const e of this.around(BOSS.leash * 2)) { const d = d2(e.pos, f.pos), mad = G.time - (f.hurtBy[e.id] ?? -99) < 6; if (d > BOSS.see && !mad) continue; const s = d - (mad ? 4 : 0) - (e === foe ? 1.5 : 0); if (s < bs) { bs = s; best = e; } } f.foe = best; }
    const t = f.foe;
    if (t) {
      const d = d2(f.pos, t.pos), w = turnTo(yawTo(f.pos, t.pos), 2.3), close = this.around(BOSS.roar.r - 1).length;
      if (this.roT < 0 && close) { this.roT = rand(...BOSS.roar.wait); this.roared = false; f.roar(); return; }
      if (d < BOSS.swipe.reach - 0.3 && w < 0.5 && this.swT < 0) { this.swT = rand(...BOSS.swipe.wait) + 1.2; this.did = false; f.swipe(); G.onAttackStart(f, { range: BOSS.swipe.reach, anim: 'swipe', events: [], t: 0 }); return; }
      if (d > 2.5) f.moveDir.copy(fwd(f.yaw)).multiplyScalar(BOSS.walk * clamp(1.4 - w, 0.1, 1)); this.calm2 = 0; return;
    }
    // nobody within reach: it heals (shooting it from far away is no use) and prowls its hollow
    this.calm2 = (this.calm2 || 0) + dt; if (this.calm2 > 1.5 && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.12 * dt);
    if (this.rest > 0) { this.rest -= dt; this.w = 0; return; }
    if (!this.to) { const a = rand(0, TAU), r = rand(1.5, 5.5), x = f.home.x + Math.sin(a) * r, z = f.home.z + Math.cos(a) * r; if (!Phys.inside(x, z, groundH(x, z) + 0.5, 1.3)) this.to = new V3(x, 0, z); this.since = 0; return; }
    this.since += dt; if (d2(f.pos, this.to) < 0.9 || this.since > 9) { this.to = null; this.rest = rand(0.8, 3.5); return; }
    const w = turnTo(yawTo(f.pos, this.to), 1.1); f.moveDir.copy(fwd(f.yaw)).multiplyScalar(0.33 * clamp(1.35 - w, 0.12, 1));
  }
}
// Bots leave it alone unless it is after them; once somebody has started the fight, a few of each side come to join in or to steal it
const botWants = (bot, e) => { const f = bot.f; if (e.foe === f || G.time - (f.hurtBy[e.id] ?? -99) < 5) return 0; if (G.time - (e.lastDmgT || -99) > 8 || f.id % 4) return null; const d = d2(f.pos, e.pos); return d < 60 ? -d * 0.6 : null; };
