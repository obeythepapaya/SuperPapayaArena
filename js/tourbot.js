'use strict';
// ================= "Switch Weapons": a bot in Practice that hands you every weapon, three skills at a time (user, 2026-12-24) =================
// Hit it (or press N) for the next three skills, B for the ones before. A small card says what you hold, with a short code (3B) to talk about it.
// It never touches your own weapons and trees: those are back the next time you play.
const Tour = {
  AT: [9, 0, -5], order: ['sns', 'spear', 'hatchet', 'gaxe', 'hammer', 'gsword', 'musket', 'fire', 'ice', 'void', 'life'], i: -1, want: 0, sets: [],
  // Every step: a weapon with the three skills of one branch, all their upgrades, and what is left spent in that branch
  make() {
    if (this.sets.length) return; this.order.filter(w => TREES[w]).forEach((w, k) => [0, 1].forEach(t => {
      const T = TREES[w].nodes, ids = [], learn = (n) => { if (!whyNot(w, ids, n)) ids.push(n.id); }, mine = T.filter(n => n.t === t), up = (n) => n.tier || 0;
      mine.filter(n => n.sk).slice(0, 3).forEach(learn); mine.filter(n => n.of).sort((a, b) => up(a) - up(b)).forEach(learn); mine.filter(n => !n.sk && !n.of).sort((a, b) => a.y - b.y).forEach(learn); T.filter(n => n.t !== t && !n.sk && !n.of && !n.cap).forEach(learn);
      this.sets.push({ w, ids, code: (k + 1) + 'AB'[t], branch: TREES[w].names[t] });
    }));
  },
  add() { this.make(); this.i = -1; this.want = 0; const f = new Fighter(1, this.order.filter(w => TREES[w]), 'Switch Weapons', false); f.tour = true; f.coolT = null; G.coolBeam(f); f.beam.material.uniforms.c.value.setHex(0xffb030); return f; },
  bot() { return G.practice ? G.fighters.find(f => f.tour) : null; },
  hit(d) { const was = d.coolT; d.coolT = G.time; if (was == null || G.time - was > 1) this.want = 1; }, // (a skill that hits several times counts once)
  go(step) {
    const d = this.bot(), o = G.player, n = this.sets.length; if (!d || !o || G.state !== 'fight') return;
    this.i = this.i < 0 ? (step > 0 ? 0 : n - 1) : (this.i + step + n) % n; const s = this.sets[this.i], at = o.pos.clone(), yaw = o.yaw, look = [G.camYaw, G.camPitch];
    HoldCast.stop(); const f = new Fighter(0, [s.w], o.name, true, { [s.w]: s.ids }); f.human = true; f.reset(at, yaw); replaceFighter(G.fighters.indexOf(o), f); f.safeT = 0; [G.camYaw, G.camPitch] = look;
    d.applyWeapon(d.wids.indexOf(s.w)); G.fx.ring(d.pos, 1.8, 0xffb030); Sfx3(f, 'take_' + s.w); G.dpsLog = []; G.dpsTotal = 0; G.lastHitDmg = 0; if (!G.noCds) { const c = G.fighters.find(x => x.coolDummy); if (c) { c.coolT = null; G.coolHit(c); } }
    G.msg(WEAPONS[s.w].name, `${s.branch} · ${s.code}`, 1.6); this.card();
  },
  card() {
    let el = $('tour'); if (!el) { el = document.createElement('div'); el.id = 'tour'; $('hud').appendChild(el); }
    const on = !!this.bot() && G.practice; el.classList.toggle('hidden', !on); if (!on) return;
    const s = this.sets[this.i], key = (c) => `<b class="k">${Keys.label(c)}</b>`, foot = `<div class="tF">${key('KeyN')} next · ${key('KeyV')} back · or hit the Switch Weapons bot</div>`;
    if (!s) { el.innerHTML = `<div class="tH">Switch Weapons</div><div class="tS">Try every weapon, three skills at a time</div>${foot}`; return; }
    const kit = G.player.kit[s.w]; el.innerHTML = `<div class="tH"><i>${s.code}</i> ${WEAPONS[s.w].name}</div><div class="tS">${s.branch} · ${this.i + 1} of ${this.sets.length}</div>${['q', 'r', 'f'].map(k => `<div class="tK">${key('Key' + k.toUpperCase())} ${kit[k].name}</div>`).join('')}${foot}`;
  },
};
class TourMind extends Dummy {
  constructor(f) { super(f); Tour.card(); }
  reset() { this.f.coolT = null; }
  update() { super.update(); if (Tour.want) { const s = Tour.want; Tour.want = 0; Tour.go(s); } }
}
document.addEventListener('keydown', (e) => {
  if (e.repeat || !G.practice || G.state !== 'fight' || G.netPaused || GameChat.on || !Tour.bot()) return; const c = Keys.of(e.code);
  if (c === 'KeyN') Tour.want = 1; else if (c === 'KeyV') Tour.want = -1; // (B is for the taunts)
});
