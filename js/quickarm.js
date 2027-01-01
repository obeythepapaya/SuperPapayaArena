'use strict';
// ================= test server only: change weapons and skills from the Esc menu, at once and on the spot (user, 2026-12-27) =================
// Works on this computer's own test links (127.0.0.1 / localhost) and never on the public page. In somebody else's online match the host decides, so there it stays the usual way.
const QuickArm = {
  on: /^(127\.0\.0\.1|localhost)$/.test(location.hostname), from: false, was: '', free: false, chk: 0, alone: true,
  // skills without waiting, in every mode (user, 2026-12-27): only for you, and only while no other real player is in your match
  flip() { this.free = !this.free; try { localStorage.setItem('test.noCds', this.free ? '1' : ''); } catch (e) { } if (G.practice) { const d = G.fighters.find(x => x.coolDummy); if (d && G.noCds !== this.free) { d.coolT = null; G.coolHit(d); } } Sfx.init(); Sfx.play('tick', 0.5); this.mark(); if (this.can()) this.draw(); },
  mark() { const b = $('tsCd'); if (b) { b.classList.toggle('on', !this.free); b.innerHTML = `Cooldowns: <b>${this.free ? 'OFF' : 'ON'}</b>`; } },
  tick(dt) { if (!this.free || G.practice || Net.isClient || !G.player || !G.player.alive || G.state !== 'fight') return; if ((this.chk -= dt) <= 0) { this.chk = 1; this.alone = !Net.isHost || !Net.debug().friends; } if (this.alone) G.noCooldowns(G.player); },
  can() { return this.on && !Net.isClient && !(G.warm && Net.queued) && (!Net.debug().friends || !!G.world) && !!G.player && G.fighters.includes(G.player) && (G.state === 'paused' || G.netPaused); },
  now() { return JSON.stringify([G.playerWeapons, G.playerWeapons.map(w => (G.loadout || {})[w])]); },
  // a new fighter with these weapons takes your place, where you stand, fresh: full health, nothing on cooldown
  arm() {
    const o = G.player, i = G.fighters.indexOf(o); if (i < 0) return; HoldCast.stop(); const at = o.pos.clone(), yaw = o.yaw, look = [G.camYaw, G.camPitch], up = o.alive;
    const f = new Fighter(o.team, G.playerWeapons.slice(), o.name, true); f.human = o.human; f.reset(at, yaw); if (Net.isHost && Net.reseat) Net.reseat(i, f); else replaceFighter(i, f, true); f.stats = o.stats; [G.camYaw, G.camPitch] = look; if (!up) { f.alive = true; $('center').classList.remove('show'); Recap.clear(); }
    this.was = this.now(); if (typeof Warm !== 'undefined' && Warm.wear) Warm.wear(f);
  },
  pick(slot, w) { const P = G.playerWeapons, at = P.indexOf(w); if (at === slot) return; if (at >= 0) P[at] = P[slot]; P[slot] = w; saveSettings(); refreshCards(); Sfx.init(); Sfx.play('take_' + w, 0.8); this.arm(); this.draw(); },
  draw() {
    const box = $('qArm'), ok = this.can(); box.style.display = ok ? '' : 'none'; Masteries.btn(); if (!ok) return; $('warGear').style.display = 'none'; const all = classWids();
    box.innerHTML = [0, 1].map(s => `<div class="qaR"><b>Weapon ${s + 1}</b><div class="qaL">${all.map(w => `<button type="button" class="qaW${G.playerWeapons[s] === w ? ' on' : ''}" data-s="${s}" data-w="${w}" title="${WEAPONS[w].name}">${wPic(w)}<span>${WEAPONS[w].name}</span></button>`).join('')}</div></div>`).join('') + '<button type="button" class="btn" id="qaSk">Change skills</button> <button type="button" class="btn" id="qaCd">Cooldowns: ' + (this.free ? 'OFF' : 'ON') + '</button><small>Test server only: you get them at once, right where you stand.</small>';
    box.querySelectorAll('.qaW').forEach(b => { b.onclick = () => this.pick(+b.dataset.s, b.dataset.w); }); $('qaSk').onclick = () => this.skills(); $('qaCd').onclick = () => this.flip();
  },
  skills() { this.from = true; this.was = this.now(); $('pause').classList.add('hidden'); $('menu').classList.remove('hidden'); G.step = 'class'; showPage('pgGear'); $('gearBack').innerHTML = '&larr; Back to the fight'; $('gearT').textContent = 'Weapons and skills'; },
  back() { this.from = false; $('menu').classList.add('hidden'); if (this.now() !== this.was) this.arm(); $('pause').classList.remove('hidden'); this.draw(); }
};
if (QuickArm.on) {
  try { QuickArm.free = !!localStorage.getItem('test.noCds'); } catch (e) { }
  { const s0 = startMatch; startMatch = function () { s0(); if (QuickArm.free && G.practice) { const d = G.fighters.find(x => x.coolDummy); G.noCds = true; if (d) { d.name = COOL_NAME(true); const el = document.querySelector('#pl_' + d.id + ' .plName'); if (el) el.textContent = d.name; if (d.beam) d.beam.material.uniforms.c.value.setHex(COOL_COL(true)); } } }; }
  const p0 = pause, r0 = resume; pause = function () { p0(); QuickArm.draw(); }; resume = function () { if (QuickArm.from) return QuickArm.back(); r0(); };
  addEventListener('load', () => { const box = document.createElement('div'); box.id = 'testBar'; box.innerHTML = '<span>Test server</span><button type="button" class="btn sm" id="tsCd"></button><small>Weapons and skills: press Esc in a match</small>'; $('pgModes').insertBefore(box, $('pgModes').querySelector('.modes')); $('tsCd').onclick = () => QuickArm.flip(); QuickArm.mark(); for (const id of ['gearBack', 'clsNext', 'warGo']) { const el = $(id), old = el.onclick; el.onclick = (e) => (QuickArm.from ? QuickArm.back() : old && old.call(el, e)); } });
}
