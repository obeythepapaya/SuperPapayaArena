'use strict';
// ================= the life staff (user, 2026-12-29: "some lock-on abilities, some placed abilities for your teammates ... we're gonna try and limit it") =================
// Loaded after weapons3.js and before trees.js. What it looks like: lifefx.js. The tree: trees.js, arts.js, bigtree.js.
// It keeps others alive, but it is kept small on purpose: lasting heals never add up, healing yourself is worth half, healing the same one again within 6 s is worth less each time, and mana comes back from hitting enemies.
const LIFE = { self: 0.5, most: 0.25, again: 0.75, againT: 6, lock: 20, tick: 0.5, ring: { r: 4, t: 8, heal: 17.5 }, lantern: { r: 4, t: 6, heal: 15, dmg: 60 }, link: { t: 4, share: 0.2, far: 14, speed: 1.15 }, burst: { r: 8, heal: 150 }, ward: { pct: 20, t: 5, heal: 60, dmg: 120 }, mend: 190, bolt: 88 };
const lifeUp = (f, id) => !!(f.hk && f.hk.life && f.hk.life.n.has(id));
// One heal. hot = part of a lasting one (a ring, a lantern): only one of those works on somebody at a time, whoever it comes from
function mend(f, t, amt, hot) {
  if (!t || !t.alive || G.state !== 'fight') return 0; let k = t === f ? LIFE.self : 1;
  if (hot) { if (G.time - (t._hotT ?? -9) < LIFE.tick - 0.06) return 0; t._hotT = G.time; }
  else { const l = (t._mendT || []).filter(x => G.time - x < LIFE.againT); k *= Math.pow(LIFE.again, l.length); l.push(G.time); t._mendT = l; }
  let b = 0; if (t.hp < t.maxHp * 0.5 && lifeUp(f, 'li_kind')) b += 0.15; if (lifeUp(f, 'li_calm') && G.time - (f.lastDmgT ?? -9) > 3) b += 0.08; if (lifeUp(f, 'li_near') && t !== f && d2(f.pos, t.pos) < 8) b += 0.08; if (f._rollT !== undefined && G.time - f._rollT < 4 && lifeUp(f, 'li_step')) b += 0.1; k *= 1 + Math.min(LIFE.most, b); // (all bonuses together: a quarter more at most)
  const got = G.heal(f, t, amt * k); if (got > 0 && t !== f && lifeUp(f, 'li_give') && every(f, 'lig', 1)) f.mana = Math.min(100, f.mana + 4); if (got > 0) f._healT = G.time; return got;
}
// Lock-on: the teammate nearest to your crosshair (a hurt one a little sooner), in sight and in reach. Bots take whoever needs it most
function lifeLock(f, far) {
  let best = null, low = 1e9; const c = f.chest(), dir = f.aimDir; far = far || LIFE.lock * (lifeUp(f, 'li_arm') ? 1.2 : 1);
  for (const a of G.alliesOf(f, far)) { if (a === f) continue; const p = a.chest(), v = p.clone().sub(c), L = v.length() || 1; if (!Phys.clear(c, p)) continue; const hp = a.hp / a.maxHp; let s;
    if (!f.isPlayer && !f.human) s = hp; else { const ang = Math.acos(clamp(v.dot(dir) / L, -1, 1)); if (ang > 0.30 + Math.min(0.5, 1.1 / L)) continue; s = ang + 0.12 * hp; }
    if (s < low) { low = s; best = a; } }
  return best;
}
// damage somebody on a lifeline takes: a part of it goes to the one who holds the line (it never kills them)
function lifeShare(t, dmg) { const s = t.st.lifeline, f = s && s.src; if (!f || !f.alive || f === t) return dmg; const part = Math.round(dmg * LIFE.link.share), take = Math.min(part, Math.max(0, Math.floor(f.hp) - 1)); if (take < 1) return dmg; f.hp -= take; f.flash = 0.5; f.lastDmgT = G.time; G.float(f, '-' + take, 'taken'); return dmg - part; }
{
  const cast = (f, o, fn) => { f.startAct({ kind: 'ability', dur: o.dur, anim: o.anim, moveMul: o.move ?? 0.35, lockFace: true, range: o.range || LIFE.lock, events: [{ at: o.at, fn }] }); return true; };
  const others = (thr) => (f) => G.alliesOf(f, 18).some(a => a.hp < a.maxHp * thr), one = (t) => { for (const k of ['root', 'slow', 'rend', 'burn', 'bleed', 'poison', 'weaken', 'wither']) if (t.has(k)) { delete t.st[k]; return true; } return false; };
  const LW = WEAPONS.life; Object.assign(LW, { role: 'Healer', rmb: 'block', hpMul: 0.9, speed: 0.98, pref: 12, atk: 28, projSpeed: 32, color: '#58e6b0', rmbText: 'Block (weak)', chain: undefined, channel: undefined,
    desc: 'Keeps a team standing. Lock on to a teammate to heal them or to take a part of their pain, set a ring of light on the ground, stick a lantern to somebody. Hitting enemies gives the mana for it.',
    light(f) {
      if (castWait(f, 0)) return;
      f.startAct({ kind: 'light', dur: 0.5, anim: 'cast', moveMul: 0.6, lockFace: true, range: 28, events: [{ at: 0.17, fn: () => { Sfx3(f, 'lifeShot', 0.8);
        G.projectile(f, { speed: 32, dmg: LIFE.bolt, radius: 0.36, life: 0.95, cross: true, color: 0x58e6b0, color2: 0xeafff2, model: 'lifebolt', opts: { kind: 'magic' }, onHit: () => { f.mana = Math.min(100, f.mana + 7); }, onFriend: lifeUp(f, 'li_warm') ? (a) => { mend(f, a, 24); } : null }); } }] });
    },
    heavy(f, c) {
      if (castWait(f, 1, c)) return;
      f.startAct({ kind: 'heavy', dur: 0.6, anim: 'cast', moveMul: 0.4, lockFace: true, range: 28, events: [{ at: 0.15, fn: () => { Sfx3(f, 'lifeShotBig');
        G.projectile(f, { speed: 29, dmg: 122 + 42 * c, radius: 0.5, life: 1.05, cross: true, color: 0x58e6b0, color2: 0xfff0b8, model: 'lifebolt', scale: 1.7, opts: { kind: 'magic', heavy: true }, onHit: () => { f.mana = Math.min(100, f.mana + 12); } }); } }] });
    } });
  LW.abilities = {
    q: { name: 'Mending Light', cd: 7, mana: 18, icon: '💚', desc: 'Lock on: heals the teammate nearest to your crosshair for 190, up to 20 m away. With nobody there it heals you for half. The same one again within 6 s: 25% less each time.', ai: { min: 0, max: 99, noLos: true, cond: others(0.7) },
      use(f) { return cast(f, { dur: 0.5, anim: 'lCall', at: 0.18, move: 0.55 }, () => { const t = lifeLock(f) || f; G.fx.lifeBeam(f, t); Sfx3(f, 'lifeMend'); G.later(t === f ? 0.02 : 0.12, () => {
        if (!f.alive || !t.alive) return; mend(f, t, LIFE.mend); if (lifeUp(f, 'li_touch')) cleanse(t, ['slow', 'burn', 'bleed', 'poison']); if (lifeUp(f, 'li_share') && t.hp < t.maxHp * 0.6) { let b = null; for (const a of G.alliesOf(t, 7)) if (a !== t && a.hp < a.maxHp && (!b || a.hp / a.maxHp < b.hp / b.maxHp)) b = a; if (b) { G.fx.lifeBeam(t, b); mend(f, b, LIFE.mend * 0.45); } } }); }); } },
    r: { name: 'Hallowed Ring', cd: 20, mana: 28, icon: '⭕', desc: 'A ring of light on the ground for 8 s, 4 m wide each way: you and your teammates inside heal 35 every second. Enemies see it, too, and can drive you out of it.', ai: { min: 0, max: 99, noLos: true, cond: others(0.75) },
      use(f) {
        const low = f.isPlayer || f.human ? null : G.alliesOf(f, 16).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0], p = low ? low.pos.clone() : f.getAimGround(16), R = LIFE.ring;
        return cast(f, { dur: 0.55, anim: 'lSet', at: 0.24, move: 0.3 }, () => { p.y = groundH(p.x, p.z); G.fx.hallow(p, R.r, R.t); Sfx3At(p, 'lifeRing');
          for (let i = 1; i <= R.t / LIFE.tick; i++) G.later(i * LIFE.tick, () => { for (const a of G.alliesOf(f)) if (d2(a.pos, p) < R.r && Math.abs(a.pos.y - p.y) < 2.5 && Phys.los(p, a.pos)) { mend(f, a, R.heal, true); if (lifeUp(f, 'li_soil')) a.stamina = Math.min(100, a.stamina + 5); if (lifeUp(f, 'li_stand')) armor(a, 10, 0.7); } }); }); } },
    f: { name: 'Warding Orb', cd: 12, mana: 16, icon: '🛡️', desc: 'An aimed shot of hard light. The first one it meets: a teammate heals 60 and takes 20% less damage for 5 s, an enemy takes 120 damage.', ai: { min: 0, max: 22 },
      use(f) { return cast(f, { dur: 0.55, anim: 'lHurl', at: 0.22, move: 0.5, range: 24 }, () => { const W = LIFE.ward, T = lifeUp(f, 'li_thick') ? 7 : W.t; Sfx3(f, 'lifeShotBig');
        G.projectile(f, { speed: 27, dmg: W.dmg, radius: 0.55, life: 1.1, cross: true, color: 0xffe9a8, color2: 0x58e6b0, model: 'lifeorb', scale: 1.5, opts: { kind: 'magic' }, onHit: () => { f.mana = Math.min(100, f.mana + 7); if (lifeUp(f, 'li_both')) armor(f, W.pct, 3); },
          onFriend: (a) => { armor(a, W.pct, T); mend(f, a, W.heal); G.fx.lifeWard(a); Sfx3(a, 'lifeMend', 0.8); if (lifeUp(f, 'li_both')) armor(f, W.pct, 3); } }); }); } }
  };
  const more = [
    { name: 'Lantern', cd: 24, mana: 24, icon: '🏮', desc: 'Throw a light that sticks to the first one it meets, teammate or enemy, or to the ground. For 6 s it heals you and your teammates within 4 m of it for 30 every second. An enemy also takes 60 damage, and carries it around.', ai: { min: 0, max: 20, cond: others(0.85) },
      use(f) { return cast(f, { dur: 0.6, anim: 'lHurl', at: 0.24, move: 0.45, range: 22 }, () => { const L = LIFE.lantern; let used = false; const light = (on, p) => { if (used) return; used = true; const r = L.r * (lifeUp(f, 'li_bright') ? 1.3 : 1), at = () => (on && on.alive ? on.pos : p); G.fx.lantern(on || p, r, L.t); Sfx3At(p, 'lifeRing', 0.8);
          for (let i = 1; i <= L.t / LIFE.tick; i++) G.later(i * LIFE.tick, () => { if (on && on.alive) p.copy(on.pos); const q = at(); for (const a of G.alliesOf(f)) if (a === on || (d2(a.pos, q) < r && Phys.los(q, a.pos))) { mend(f, a, L.heal, true); if (lifeUp(f, 'li_walk')) a.addStatus('haste', 0.8, { mul: 1.12 }); } }); };
        Sfx3(f, 'lifeShot', 1.1); G.projectile(f, { speed: 21, dmg: L.dmg, radius: 0.45, life: 1.2, cross: true, gravity: 7, color: 0xffd98a, color2: 0x58e6b0, model: 'lanternball', scale: 1.2, opts: { kind: 'magic' }, onHit: (e) => light(e, e.pos.clone()), onFriend: (a) => light(a, a.pos.clone()), onEnd: (q) => light(null, new V3(q.x, groundH(q.x, q.z), q.z)) }); }); } },
    { name: 'Dawnburst', cd: 22, mana: 30, icon: '🌅', desc: 'Drive the staff into the ground: light breaks out around you. You and every teammate within 8 m heal 150 (you half of it) and lose one debuff.', ai: { min: 0, max: 99, noLos: true, cond: others(0.55) },
      use(f) { return cast(f, { dur: 0.75, anim: 'lSlam', at: 0.32, move: 0.1 }, () => { const B = LIFE.burst; G.fx.dawn(f.pos.clone(), B.r); Sfx3(f, 'lifeBurst'); G.shakeAt(f, 0.15); let n = 0; for (const a of G.alliesOf(f, B.r)) { if (a.hp < a.maxHp * 0.5) n++; mend(f, a, B.heal); one(a); if (a !== f) G.fx.lifeWard(a); if (lifeUp(f, 'li_first')) might(a, 1.08, 4); }
        if (lifeUp(f, 'li_day')) for (const e of G.targets(f)) if (e.alive && d2(e.pos, f.pos) < 5 && Phys.los(f.pos, e.pos)) pushFrom(f.pos, e, 2.6); if (n && lifeUp(f, 'li_again')) cut(f, 2.5 * n, false); }); } },
    { name: 'Lifeline', cd: 20, mana: 22, icon: '🔗', desc: 'Lock on: a line of light between you and a teammate for 4 s. You take 20% of the damage that would hit them, and you both run 15% faster. It breaks beyond 14 m, or when you are stunned.', ai: { min: 0, max: 99, noLos: true, cond: (f) => { const t = lifeLock(f, 13); return !!t && t.hp < t.maxHp * 0.8 && f.hp > f.maxHp * 0.5; } },
      use(f) {
        const t = lifeLock(f, LIFE.link.far - 1); if (!t) { if (f === G.player) G.float(f, 'NO TEAMMATE IN SIGHT', 'dodge'); return false; }
        return cast(f, { dur: 0.45, anim: 'lCall', at: 0.16, move: 0.6, range: 14 }, () => { if (!t.alive) return; const K = LIFE.link, T = lifeUp(f, 'li_bond') ? 6 : K.t; t.addStatus('lifeline', T, { src: f }); f.addStatus('lifegiver', T); G.fx.lifeLink(f, t, T); Sfx3(f, 'lifeMend', 0.9);
          const step = 0.25; for (let i = 0; i <= T / step; i++) G.later(i * step, () => { const s = t.st.lifeline; if (!s || s.src !== f || s.t <= 0) return; if (!f.alive || !t.alive || f.has('stun') || d2(f.pos, t.pos) > K.far) { delete t.st.lifeline; delete f.st.lifegiver; return; }
            for (const a of [f, t]) { const h = a.st.haste; if (!h || h.t <= 0 || h.mul <= K.speed) a.addStatus('haste', 0.4, { mul: K.speed }); if (lifeUp(f, 'li_breath')) a.stamina = Math.min(100, a.stamina + 4); } }); }); } }
  ];
  LW.pool = [LW.abilities.q, LW.abilities.r, LW.abilities.f, ...more]; LW.pool.forEach((a, i) => { a.id = 'life_' + i; });
}
// ---------- the mark over the teammate you would lock on to: only on your own screen ----------
const LifeMark = {
  make() { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uT: { value: 0 }, uK: { value: 0 } }, vertexShader: 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); v.xy += position.xy * (0.36 + 0.024 * -v.z); gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying vec2 vU; uniform float uT, uK; void main() { float l = length(vU), a = atan(vU.y, vU.x) + uT * 0.8, f = fwidth(l) * 1.4, r = 1.0 - smoothstep(0.045, 0.045 + f, abs(l - 0.84)), g = smoothstep(0.25, 0.32, abs(sin(a * 2.0))); float d = max(abs(vU.x) , abs(vU.y)), p = max((1.0 - smoothstep(0.05, 0.05 + f, abs(vU.x))) * step(abs(vU.y), 0.20), (1.0 - smoothstep(0.05, 0.05 + f, abs(vU.y))) * step(abs(vU.x), 0.20)); float o = max(r * g, p) * uK; if (o < 0.01) discard; gl_FragColor = vec4(0.62, 1.0, 0.82, o * 0.9); }' })); m.renderOrder = 50; m.frustumCulled = false; m.userData.air = true;  return m; },
  frame() {
    const f = G.player, on = f && f.alive && f.wid === 'life' && G.state === 'fight' && G.fighters.length > 2 && !Net.isSpectator, k = on && f.kit.life, lock = k && ['q', 'r', 'f'].some(q => k[q] && (k[q].name === 'Mending Light' || k[q].name === 'Lifeline')), t = lock ? lifeLock(f) : null; this.t = t;
    if (!this.m) { if (!t) return; scene.add(this.m = this.make()); }
    const u = this.m.material.uniforms; u.uK.value = lerp(u.uK.value, t ? 1 : 0, 0.25); u.uT.value = performance.now() / 1000 % 600; this.m.visible = u.uK.value > 0.02; if (t) { const p = t.chest(); this.m.position.set(p.x, p.y + 0.1, p.z); }
  }
};
// Watchful (capstone): only where the fight is reckoned, so not on a guest's screen
function lifeWatch() { if (Net.isClient || G.state !== 'fight') return; for (const f of G.fighters) if (f.alive && f.wid === 'life' && lifeUp(f, 'li_guard')) for (const a of G.alliesOf(f, 15)) if (a !== f && a.hp < a.maxHp * 0.25 && every(f, 'liw', 20)) { armor(a, 30, 3); G.fx.lifeBeam(f, a); Sfx3(a, 'lifeMend', 0.7); break; } }
