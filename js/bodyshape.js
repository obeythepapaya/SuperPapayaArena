'use strict';
// (this file must not be called hitbox.js: ad blockers know a tracker by that name and block it)
// ================= what can be hit: a body that leans, ducks and lies down the way it is drawn (user, 2026-12-25: the hitboxes have to fit) =================
// A pill for the trunk and a ball for the head, and the head's place comes from the model itself: running it is 25 to 40 cm in front of the feet, crouched it is low and far forward.
// Before, it was one upright pill that ended 30 cm above the hair and let the head stick out in front. Measured with dev/bodyfit.js. Press H in practice to see them.
const HITBOX = { r: 0.36, head: 0.15, lean: 0.45, lie: 0.29 }; // m: half the trunk's width, the head (helmet included), how much of the head's lean the trunk's middle takes part in, a lying body
{
  const plain = G.capsule, rayPill = G.rayCapsule, V = new V3();
  // where the middle of the head is, seen from the feet
  const headOf = (e) => {
    if (e._hdT === G.time && e._hd) return e._hd; const h = e._hd || (e._hd = new V3()); e._hdT = G.time; const g = e.group && e.group.position; if (!e.head || !g) return h.set(0, 1.55, 0);
    e.head.updateWorldMatrix(true, false); h.set(0, 0.05, 0.03).applyMatrix4(e.head.matrixWorld).sub(g); if (!(h.lengthSq() < 9)) h.set(0, 1.55, 0); return h;
  };
  // (turning round at a run the figure is drawn up to a foot behind its place for a moment, so it has weight: what can be hit goes with what you see)
  const D = new V3(), drawnAt = (e) => { D.copy(e.pos); const g = e.group && e.group.position; if (g && e._mv) { const w = e._own, x = g.x - e.pos.x - (w ? w.x : 0), z = g.z - e.pos.z - (w ? w.z : 0); if (x * x + z * z < 0.25) { D.x = e.pos.x + x; D.z = e.pos.z + z; } } return D; };
  G.capsule = (e) => {
    if (e.cap) return e.cap; const p = drawnAt(e), h = headOf(e), flat = Math.hypot(h.x, h.z), H = { x: p.x + h.x, y: p.y + h.y, z: p.z + h.z, r: HITBOX.head };
    if (e.has('down') && h.y < 0.9 || e.low === 2 || h.y < 0.62) { // on the ground (or head first in a roll): the pills lie along the body
      const roll = !e.low && !e.has('down'), s = Math.sin(e.yaw), k = Math.cos(e.yaw), hx = roll ? 0 : h.x, hz = roll ? 0 : h.z, L = Math.hypot(hx, hz) || 1, back = e.low === 2 ? 0.72 : 0; // (lying on the belly the legs are behind the middle)
      const top = roll ? 0.55 : 0.16, r = roll ? HITBOX.r : HITBOX.lie, y0 = p.y + 0.12, y1 = p.y + top, parts = roll ? null : [0, 1, 2, 3].map(i => { const d = lerp(-back, L - 0.12, i / 3); return { x: p.x + hx / L * d, z: p.z + hz / L * d, y0, y1, r }; });
      return { x: p.x, z: p.z, y0, y1, r, my1: p.y + Math.max(top, roll ? 0.9 : DUCK.melee[2]), parts, head: H };
    }
    const n = Math.min(1, 0.3 / (flat * HITBOX.lean || 1)) * HITBOX.lean, x = p.x + h.x * n, z = p.z + h.z * n, y0 = p.y + 0.15 * MODEL_S, y1 = Math.max(y0 + 0.1, H.y - 0.36);
    return { x, z, y0, y1, r: HITBOX.r, my1: e.low === 1 ? Math.max(y1, p.y + DUCK.melee[1] - 0.2) : y1, head: H };
  };
  const ball = { x: 0, z: 0, y0: 0, y1: 0, r: 0 }, headBall = (h) => { ball.x = h.x; ball.z = h.z; ball.y0 = ball.y1 = h.y; ball.r = h.r; return ball; };
  G.rayCapsule = (o, dir, c, pad) => {
    let best = -1; const go = (q) => { const t = rayPill(o, dir, q, pad); if (t >= 0 && (best < 0 || t < best)) best = t; };
    if (c.parts) for (const q of c.parts) go(q); else go(c); if (c.head) go(headBall(c.head)); return best;
  };
  // does this line go through the head?
  G.rayHead = (o, dir, c, pad) => !!c.head && rayPill(o, dir, headBall(c.head), pad || 0) >= 0;
  // how far a blade's line a-b is from the body (below 0 = in it); `at` gets the spot
  G.bladeGap = (a, b, c, at) => {
    let g = 9; const t = V; const go = (q, y1) => { const d = segToAxis(a, b, q.x, q.z, q.y0, y1, t) - q.r; if (d < g) { g = d; at.copy(t); } };
    if (c.parts) for (const q of c.parts) go(q, c.my1); else go(c, c.my1 ?? c.y1); if (c.head) go(headBall(c.head), c.head.y + 0.001); return g;
  };
}
// Shown in practice (H): exactly these shapes
drawHitboxes = function () {
  for (const f of G.fighters) {
    if (f.gone) continue; const show = !!G.showHitboxes && f.alive && G.state !== 'menu'; if (!show) { if (f.hbox) f.hbox.visible = false; continue; }
    if (!f.hbox) { f.hbox = new THREE.Group(); scene.add(f.hbox); f.hbox.m = new THREE.MeshBasicMaterial({ color: TEAM_COLORS[f.team], wireframe: true, transparent: true, opacity: 0.6, depthTest: false }); }
    f.hbox.visible = true; const c = G.capsule(f), L = (c.parts || [c]).concat(c.head ? [{ x: c.head.x, z: c.head.z, y0: c.head.y - 0.001, y1: c.head.y + 0.001, r: c.head.r }] : []);
    while (f.hbox.children.length > L.length) { const m = f.hbox.children.pop(); m.parent = null; m.geometry.dispose(); }
    L.forEach((q, i) => { let m = f.hbox.children[i]; if (!m) { m = new THREE.Mesh(new THREE.BufferGeometry(), f.hbox.m); m.renderOrder = 10; f.hbox.add(m); } m.geometry.dispose(); m.geometry = new THREE.CapsuleGeometry(q.r, Math.max(0.002, q.y1 - q.y0), 4, 12); m.position.set(q.x, (q.y0 + q.y1) / 2, q.z); });
  }
};
