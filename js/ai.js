'use strict';
// Bot brains. One Bot per computer-controlled fighter (both teams).
const DIFF = {
  easy:   { react: 0.5,  dodge: 0.12, block: 0.2,  aimErr: 0.10, abil: 0.35, dmg: 0.75, chain: 0.1, atkRate: 0.55, potAt: 0.35 },
  normal: { react: 0.32, dodge: 0.3,  block: 0.45, aimErr: 0.05, abil: 0.65, dmg: 0.9,  chain: 0.5, atkRate: 0.8,  potAt: 0.45 },
  hard:   { react: 0.18, dodge: 0.5,  block: 0.65, aimErr: 0.022, abil: 1.0, dmg: 1.0,  chain: 1.0, atkRate: 1.0,  potAt: 0.5 }
};

class Bot {
  constructor(f, diff) {
    this.f = f; this.d = DIFF[diff]; f.ctrl = this; f.dmgMul = this.d.dmg;
    this.reset();
  }
  reset() {
    this.target = null; this.retT = 0; this.strafeDir = Math.random() < 0.5 ? 1 : -1; this.strafeT = rand(0.5, 1.5);
    this.blockT = 0; this.chanT = 0; this.atkCd = rand(0.2, 0.8); this.pending = []; this.errYaw = 0; this.errPitch = 0;
    this.lane = rand(-1, 1) * (G.map && G.map.lane || 52); this.avoidSide = Math.random() < 0.5 ? 1 : -1; this.stuckT = 0; this.lastPos = this.f.pos.clone(); this.heavyT = 0;
  }
  enemies() { return G.fighters.filter(e => e.alive && e.team !== this.f.team); }
  chooseTarget() {
    const f = this.f; let best = null, bs = 1e9;
    for (const e of this.enemies()) {
      if (e.has('vanish')) continue;
      let more = 0; if (e.boss && (more = botWants(this, e)) == null) continue; // (beastwar.js)
      const d = d2(f.pos, e.pos);
      let s = more + d + (e.hp / e.maxHp) * 9 + (Phys.los(f.pos, e.pos) ? 0 : 7);
      for (const a of G.fighters) if (a !== f && a.team === f.team && a.alive && a.ctrl && a.ctrl.target === e) s -= G.war ? 0.7 : 2.5; // focus fire
      if (G.player && G.player.team === f.team && G.player.alive && G.playerTarget === e) s -= 3; // help the player
      if (e === this.target) s -= 2;
      // peel: an enemy beating on a hurt teammate up close gets pulled off them
      for (const a of G.fighters) {
        if (a === f || a.team !== f.team || !a.alive || a.hp > a.maxHp * 0.6) continue;
        if (d2(e.pos, a.pos) < 4 && (e.ctrl ? e.ctrl.target === a : (e.act && Math.abs(wrapAngle(yawTo(e.pos, a.pos) - e.yaw)) < 0.6))) s -= 5;
      }
      if (s < bs) { bs = s; best = e; }
    }
    // an enemy pylon close by is worth breaking, unless somebody is right on top of us
    const far = f.W.atk > 10; for (const h of G.pylons(f)) { const d = d2(f.pos, h.pos); if (d > (far ? 15 : 6) || !Phys.los(f.pos, h.pos)) continue; const s = d + 5 + h.hp * 3 - (h === this.target ? 2 : 0); if (s < bs) { bs = s; best = h; } }
    this.target = best; this.retT = rand(0.7, 1.4);
  }
  threat(src, act) {
    if (!this.f.alive) return;
    if (this.pending.length > 3) return;
    this.pending.push({ t: this.d.react * rand(0.7, 1.3), src, act });
  }
  respond(src, act) {
    const f = this.f; if (!f.alive || !src.alive || f.act && f.act.kind === 'dodge') return;
    const d = d2(f.pos, src.pos);
    if (!act.proj && d > (act.range || 3) + 2) return;
    const rk = ['q', 'r', 'f'].find(k => f.kit[f.wid][k].ai.reactive && f.cds[k] <= 0);
    if (rk && !f.act && Math.random() < this.d.block * 0.8) { f.faceYaw = yawTo(f.pos, src.pos); f.tryAbility(rk); return; }
    if (f.W.strongBlock && !act.proj && Math.random() < this.d.block) { this.blockT = rand(0.5, 0.9); f.faceYaw = yawTo(f.pos, src.pos); return; }
    if (f.W.strongBlock && act.proj && Math.random() < this.d.block * 0.7) { this.blockT = 0.6; f.faceYaw = yawTo(f.pos, src.pos); return; }
    if (Math.random() < this.d.dodge && f.stamina >= ROLL.cost) {
      const away = new V3(f.pos.x - src.pos.x, 0, f.pos.z - src.pos.z).normalize();
      const side = new V3(away.z, 0, -away.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
      const near = act.proj && f.W.atk <= 10 && d > 4 && Math.random() < this.d.chain * 0.8; // (with a blade in hand: through the shot, towards whoever shot it)
      const dir = act.proj ? (near ? side.multiplyScalar(0.5).sub(away) : side) : side.multiplyScalar(0.8).add(away.multiplyScalar(0.6));
      f.tryDodge(dir);
    } else if (rmbMode(f) === 'block' && !(f.wid === 'hatchet' && f.has('axegrip')) && Math.random() < this.d.block * (act.proj ? 0.35 : 0.5)) { this.blockT = rand(0.4, 0.7); }
  }

  update(dt) {
    const f = this.f;
    f.moveDir.set(0, 0, 0); f.rmb = false;
    if (!f.alive || G.state !== 'fight') return;
    for (let i = this.pending.length - 1; i >= 0; i--) { const p = this.pending[i]; p.t -= dt; if (p.t <= 0) { this.pending.splice(i, 1); this.respond(p.src, p.act); } }
    this.retT -= dt;
    if (this.retT <= 0 || !this.target || !this.target.alive || this.target.has('vanish')) this.chooseTarget();
    const t = this.target; const W = f.W;
    if (!t) {
      // nobody visible (e.g. an assassin vanished): drift toward the middle
      const c = new V3(-f.pos.x, 0, -f.pos.z); if (c.lengthSq() > 9) { f.moveDir.copy(c.normalize()); f.faceYaw = Math.atan2(c.x, c.z); }
      return;
    }
    const d = d2(f.pos, t.pos), los = Phys.los(f.pos, t.pos);

    // ---- aim (with lead for projectiles, plus human-like error) ----
    const aim = t.pos.clone(); aim.y += t.low ? DUCK.chest[t.low] * MODEL_S : 1.2;
    if (W.projSpeed) { const tt = d / W.projSpeed; aim.x += t.velEst.x * tt * 0.9; aim.z += t.velEst.z * tt * 0.9; }
    this.errYaw = lerp(this.errYaw, rand(-1, 1) * this.d.aimErr, Math.min(1, dt * 3));
    this.errPitch = lerp(this.errPitch, rand(-1, 1) * this.d.aimErr * 0.5, Math.min(1, dt * 3));
    const dir = aim.sub(f.chest()).normalize();
    dir.applyAxisAngle(UP, this.errYaw); dir.y += this.errPitch; dir.normalize();
    f.aimDir.copy(dir); f.aimPoint.copy(t.pos);
    f.faceYaw = Math.atan2(dir.x, dir.z);

    // ---- potion ----
    if (f.hp < f.maxHp * this.d.potAt && f.potions > 0 && f.potionCd <= 0 && (!f.act) && Math.random() < dt * 2.5) f.tryPotion();

    // ---- movement ----
    const to = new V3(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z);
    if (G.war && d > 24) to.x = lerp(t.pos.x, this.lane, clamp((d - 24) / 30, 0, 0.9)) - f.pos.x; // on the way to the front everyone takes their own lane
    to.normalize();
    const side = new V3(to.z, 0, -to.x);
    const mv = new V3();
    const blade = f.has('voidblade'); const axes = f.wid === 'hatchet' && f.has('axegrip') && d > 3.6; const ranged = (W.atk > 10 || axes) && !blade; const atkR = blade ? VOID_EDGE * MELEE_REACH - 0.1 : MELEE[f.wid] ? MELEE[f.wid].reach - 0.2 + 0.5 * (STEP_IN[f.wid] || 1) : W.atk; // close enough that the blade itself reaches, also when the target steps back
    const pref = blade ? 1.7 : axes ? 8 : W.pref;
    const hurt = f.hp < f.maxHp * 0.3 && f.potionCd > 3;
    if (hurt && ranged) { mv.sub(to); }
    else if (!los || d > pref + 0.6) mv.add(to);
    else if (ranged && d < pref - 2) mv.sub(to);
    else if (!ranged && d < pref - 0.8) mv.addScaledVector(to, -0.4);
    this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeDir *= -1; this.strafeT = rand(0.7, 2.0); }
    if (los && d < pref + 5) mv.addScaledVector(side, this.strafeDir * (ranged ? 0.85 : 0.5));
    // stay near teammates a little (no lone wolves), keep spacing
    for (const a of G.fighters) {
      if (a === f || !a.alive) continue;
      const dd = d2(f.pos, a.pos);
      if (a.team === f.team && dd < 1.8) mv.add(new V3(f.pos.x - a.pos.x, 0, f.pos.z - a.pos.z).normalize().multiplyScalar(0.6));
    }
    // obstacle avoidance: if something is in the way, slide around it
    if (mv.lengthSq() > 0.001) {
      mv.normalize();
      const ahead = Phys.rayT(f.pos.x, f.pos.z, mv.x, mv.z, 2.4);
      this.avoidT = (this.avoidT || 0) - dt;
      if (ahead < 2.4 && this.avoidT <= 0) { // which way round is shorter? then keep to it for a while (a wide barricade needs more than a side step)
        const free = (s) => { let b = 0; for (const a of [0.7, 1.15]) { const c = Math.cos(a), n = Math.sin(a) * s; b += Phys.rayT(f.pos.x, f.pos.z, mv.x * c + mv.z * n, mv.z * c - mv.x * n, 9); } return b; }, l = free(1), r = free(-1);
        if (Math.abs(l - r) > 0.5) this.avoidSide = l > r ? 1 : -1; this.avoidT = 1.3;
      }
      // climb: after somebody who stands higher, or straight over something low that is in the way
      this.climbT = (this.climbT || 0) - dt;
      if (ahead < 1.5 && this.climbT <= 0 && !f.act && f.yOff < 0.1) { this.climbT = 0.35; const q = Phys.ledge(f, to); if (q && ((t.pos.y - f.pos.y > 0.9 && d < 9) || (q.vault && d > 3 && Math.random() < 0.5)) && f.tryClimb(to)) return; }
      if (ahead < 2.4) mv.add(new V3(mv.z, 0, -mv.x).multiplyScalar(this.avoidSide * 1.4)).normalize();
      // stuck detection
      this.stuckT += dt;
      if (this.stuckT > 0.6) {
        if (d2(f.pos, this.lastPos) < 0.4) { this.avoidSide *= -1; this.strafeDir *= -1; this.avoidT = 1.6; }
        this.stuckT = 0; this.lastPos.copy(f.pos);
      }
      // fire hazards: step out
      for (const h of G.hazards) if (h.type === 'fire' && h.owner.team !== f.team && d2(f.pos, h.pos) < h.r + 0.5) mv.add(new V3(f.pos.x - h.pos.x, 0, f.pos.z - h.pos.z).normalize().multiplyScalar(1.5));
      f.moveDir.copy(mv.normalize());
    }

    // ---- weapon swap: melee when they're on top of us, ranged when they're far, or the weapon whose abilities are up ----
    this.swapT = (this.swapT || 0) - dt;
    // flowing like a player: a skill straight out of a light attack that hit, a weapon swap straight out of a skill that landed
    const act = f.act, fresh = act !== this.seenAct && !!act; if (fresh) { this.seenAct = act; this.flow = Math.random() < this.d.chain; }
    const landed = !!act && act.kind === 'ability' && this.flow && f.landed();
    if (f.wids.length > 1 && (this.swapT <= 0 || landed) && (!act || landed) && f.swapCd <= 0 && !f.has('stun') && !f.reeling()) {
      const other = WEAPONS[f.wids[1 - f.wi]];
      const curR = W.atk > 10 || axes, othR = other.atk > 10 || (other.id === 'hatchet' && f.has('axegrip'));
      let want = false;
      if (curR && !othR && d < 4.5) want = true;
      else if (!curR && othR && d > (other.id === 'hatchet' ? 7 : 11) && !hurt) want = true;
      else if (curR === othR || Math.random() < 0.3) {
        const ready = (c) => ['q', 'r', 'f'].filter(k => c[k] <= 0).length;
        if (ready(f.cds) === 0 && ready(f.cdsBy[other.id]) >= (landed ? 1 : 2)) want = true;
      }
      if (want && f.trySwap()) { this.swapT = rand(1.8, 3.5); this.chanT = 0; this.blockT = 0; return; }
      this.swapT = 0.4;
    }

    // ---- right mouse ----
    if (axes) this.blockT = 0; // (throwing axes: right mouse aims, there is no block)
    f.fake = false; if (this.fakeT > 0 && (this.fakeT -= dt) <= 0 && f.act && f.act.kind === 'heavy') { f.fake = true; this.blockT = rand(0.25, 0.5); f._rm0 = false; }
    if (this.blockT > 0) { this.blockT -= dt; f.rmb = true; f.faceYaw = yawTo(f.pos, t.pos); }
    if (rmbMode(f) === 'channel') this.blockT = 0;
    if (W.id === 'void' && this.chanT <= 0 && !blade && f.mana < 25 && f.hp > f.maxHp * 0.55 && d > 7 && !f.act && Math.random() < dt * 2) this.chanT = rand(0.8, 1.8);
    if (rmbMode(f) === 'channel' && this.chanT > 0) { this.chanT -= dt; f.rmb = true; }
    if (W.id === 'life' && this.chanT <= 0 && f.mana > 30 && !f.act && G.alliesOf(f, 14).some(a => a.hp < a.maxHp * 0.7) && Math.random() < dt * 2) this.chanT = rand(1, 2);
    if (W.id === 'musket' && d > 6 && los && !hurt) f.rmb = true; // (from the hip the ball strays)
    if (axes) f.rmb = true;
    // press a skill again when its second part would reach
    for (const k of ['q', 'r', 'f']) if (f.has('fu_' + k) && (!f.kit[f.wid][k].follow.hold || f.kit[f.wid][k].follow.hold(f)) && (d < f.kit[f.wid][k].follow.max || Math.random() < dt * 0.5) && Math.random() < dt * 9) { if (f.kit[f.wid][k].follow.click) f.clickFollow(); else f.tryAbility(k); }

    // ---- attacks ----
    this.atkCd -= dt;
    const facing = Math.abs(wrapAngle(f.faceYaw - f.yaw)) < 0.6;
    if (los && this.atkCd <= 0 && this.blockT <= 0 && facing) {
      if (!ranged && d < atkR + t.radius) {
        if (Math.random() < 0.16 && !f.act) { f.tryHeavy(Math.min(1, rand(0.2, f.heavyGrit() === 'full' ? 1.8 : 1.2))); this.atkCd = 0.6; if (f.act && Math.random() < 0.18 * this.d.chain && f.canFeint()) this.fakeT = rand(0.08, 0.2); } // (now and then only to make you roll)
        else { f.tryLight(); this.atkCd = rand(0.05, 0.3) / this.d.atkRate; }
      } else if (W.id === 'musket' && d < 45 && f.reload <= 0 && (!f.rmb || f.has('stance') || f.aimHeld > STEADY)) {
        // a hitscan shot can't be dodged once fired, so bots take a moment to line it up and miss a bit more
        f.aimDir.applyAxisAngle(UP, rand(-1, 1) * this.d.aimErr * 0.8);
        f.tryLight(); this.atkCd = rand(0.4, 1.1) / this.d.atkRate;
      } else if (ranged && W.id !== 'musket' && d < (axes ? 15 : 28) && this.chanT <= 0) {
        if (Math.random() < 0.15) f.tryHeavy(rand(0.3, 1));
        else f.tryLight();
        this.atkCd = rand(0.15, 0.5) / this.d.atkRate;
      }
    }
    // ---- abilities ----
    const cut = f.act && f.act.kind === 'light' && f.act.sweep, chain = !!cut && this.flow && cut.hit.size > 0 && f.lightDone();
    if ((!f.act || chain) && !t.pylon && f.has('stance') === false) {
      for (const k of ['q', 'r', 'f']) {
        const ab = f.kit[f.wid][k]; const ai = ab.ai;
        if (waitFor(f, k) > 0 || ai.reactive || bladeOut(f, ab) || lacksMana(f, ab) || (f.has('voidblade') && ab.mana >= f.mana && d < 5)) continue; // (keeps the blade in a close fight)
        if (d < ai.min || d > ai.max) continue;
        if (ai.cond && !ai.cond(f, t)) continue;
        if (!los && k !== 'f' && !ai.noLos) continue;
        if (Math.random() < dt * this.d.abil * (chain ? 6 : 1.3)) { if (f.tryAbility(k)) break; }
      }
    }
  }
}
