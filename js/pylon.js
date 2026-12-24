'use strict';
// ================= the ice pylon as something you can break =================
// It stands among the hazards (updateHazards), but every kind of attack can hit it like a fighter: G.targets(f) = fighters and enemy pylons.
const PYLON = { size: 1.35, r: 0.5, tall: 2.5, light: 0.25, big: 0.34 }; // share of its health that a hit takes: a normal hit a quarter (4 hits), a strong one a third (3 hits)
const pylonShare = (dmg) => (dmg < 50 ? dmg / 400 : clamp(PYLON.light + (dmg - 100) / 60 * (PYLON.big - PYLON.light), PYLON.light, PYLON.big)); // (small ticks, like standing in a storm, only wear it down)
// gives a totem hazard what an attack asks of a target
function makePylon(h) {
  const none = () => {}, p = h.pos;
  Object.assign(h, { pylon: true, hp: 1, maxHp: 1, team: h.owner.team, radius: PYLON.r, yaw: 0, st: {}, act: null, blocking: false, velEst: new V3(), knock: new V3(), cap: { x: p.x, z: p.z, y0: p.y + 0.1, y1: p.y + PYLON.tall, r: PYLON.r }, has: () => false, addStatus: none, chest: () => new V3(p.x, p.y + 1.2, p.z) });
  Object.defineProperty(h, 'alive', { get() { return this.hp > 0 && this.t > 0 && this.owner.alive && G.hazards.includes(this); } });
  return h;
}
function hurtPylon(src, h, dmg) {
  if (!h.alive || !src || src.team === h.team || G.state !== 'fight') return false;
  // everything one attack does at the same moment (three shards, a ball and its blast) counts as one hit
  const L = h.last && h.last.src === src && G.time - h.last.t < 0.07 ? h.last : (h.last = { src, t: G.time, n: 0 }), take = Math.min(pylonShare(dmg), PYLON.big - L.n); if (take <= 1e-6) return true; L.n += take;
  h.hp -= take; if (h.hp < 0.02) h.hp = 0;
  G.fx.pylonHit(h.pos, src, h.hp); Sfx3At(h.pos, h.hp > 0 ? 'pylonHit' : 'pylonBreak'); if (!h.hp) h.t = 0; // (updateHazards takes it away)
  return true;
}
// a health bar over it; and with every hit a piece of the crystal is gone (also on friends' screens: they only get `hp`)
function pylonLook(mesh, team) {
  const parts = mesh.children.slice(0, 4), c = document.createElement('canvas'); c.width = 128; c.height = 20; const g = c.getContext('2d'), tx = new THREE.CanvasTexture(c);
  const bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false })); bar.scale.set(0.95, 0.15, 1); bar.position.y = 2.2; mesh.add(bar); mesh.scale.setScalar(PYLON.size);
  const css = '#' + new THREE.Color(TEAM_COLORS[team]).getHexString(), U = mesh.userData; U.hp = 1; let shown = -1, shake = 0, was = performance.now(); const x0 = mesh.position.x;
  bar.onBeforeRender = () => {
    const now = performance.now(), dt = Math.min(0.05, (now - was) / 1000); was = now;
    if (U.hp !== shown) { if (shown >= 0) shake = 1; shown = U.hp; g.clearRect(0, 0, 128, 20); g.fillStyle = 'rgba(8,14,22,.85)'; g.fillRect(0, 0, 128, 20); g.fillStyle = css; g.fillRect(3, 3, 122 * shown, 14); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(3, 3, 122 * shown, 5); g.fillStyle = 'rgba(8,14,22,.85)'; for (let i = 1; i < 4; i++) g.fillRect(2 + i * 30.5, 3, 2, 14); tx.needsUpdate = true;
      parts[1].visible = shown > 0.8; parts[2].visible = shown > 0.55; parts[3].visible = shown > 0.35; parts[0].material.emissiveIntensity = 0.6 + (1 - shown) * 1.4; }
    if (shake > 0) { shake = Math.max(0, shake - dt * 4); mesh.position.x = x0 + Math.sin(now / 11) * 0.07 * shake; }
  };
}
Object.assign(Effects.prototype, {
  // ice chips fly off; at the end the whole crystal bursts
  pylonHit(p, src, left) {
    if (src && src === G.player) G.hitmarker((MELEE[src.wid] ? 0 : HIT.FAR) | HIT.SHIELD);
    const end = !(left > 0), y = p.y;
    for (let i = 0; i < (end ? 46 : 13); i++) { const a = rand(0, TAU), s = rand(1.5, end ? 6 : 3.6); this.particle(new V3(p.x + Math.cos(a) * 0.25, y + rand(0.3, end ? 2.3 : 1.7), p.z + Math.sin(a) * 0.25), new V3(Math.cos(a) * s, rand(0.8, end ? 5 : 3), Math.sin(a) * s), pick([0xd8f4ff, 0x8fd8ff, 0x4aa8e8, 0xffffff]), rand(0.05, end ? 0.16 : 0.1), rand(0.45, 0.85), 11, false); }
    if (end) { this.burst(new V3(p.x, y + 1.2, p.z), 0xc8f0ff, 22, 6); this.ring(new V3(p.x, y, p.z), 2, 0x9fe4ff); }
  }
});
