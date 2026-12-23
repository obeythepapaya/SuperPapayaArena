'use strict';
// Climbing. Space next to something with a flat top takes you onto it: low things are vaulted (thin ones you go right over),
// taller ones are grabbed by the edge and climbed. A hit on the way up knocks you off.
// A place you can stand on is an obstacle with `top` (the height your feet stand at, set in arenas.js and crags.js).
const CLIMB = { reach: 0.75, vault: 1.6, max: 3.25, min: 0.4, cost: 15, step: 0.35, edge: 0.2, rise: 0.17 };

// is (x, z) on top of this obstacle?
const onTop = (o, x, z, pad) => o.t === 'c' ? Math.hypot(x - o.x, z - o.z) < o.r + pad : Math.abs(x - o.x) < o.hx + pad && Math.abs(z - o.z) < o.hz + pad;
// The height of what is under your feet, when they are at y: the ground, or the top you stand on
Phys.floor = function (x, z, y) {
  let h = groundH(x, z); if (y <= h + 0.05) return h;
  for (const o of this.obstacles) if (o.top != null && o.top > h && o.top <= y + CLIMB.step && onTop(o, x, z, CLIMB.edge)) h = o.top;
  return h;
};
// Something in reach in direction d (length 1) that can be climbed from where you are: {o, up, vault, over, x, z, y}
Phys.ledge = function (f, d) {
  const y = f.pos.y, p = f.pos; let best = null, near = CLIMB.reach;
  for (const o of this.obstacles) {
    if (o.top == null) continue; const up = o.top - y; if (up < CLIMB.min || up > CLIMB.max) continue;
    let cx, cz; if (o.t === 'c') { const a = p.x - o.x, b = p.z - o.z, L = Math.hypot(a, b) || 1; cx = o.x + a / L * o.r; cz = o.z + b / L * o.r; } else { cx = clamp(p.x, o.x - o.hx, o.x + o.hx); cz = clamp(p.z, o.z - o.hz, o.z + o.hz); }
    const vx = cx - p.x, vz = cz - p.z, L = Math.hypot(vx, vz), gap = L - f.radius; if (gap > near || L < 1e-3) continue;
    const nx = vx / L, nz = vz / L; if (nx * d.x + nz * d.z < 0.45) continue; // (you have to go towards it)
    // onto it: a small step in from the edge, never further than its middle
    const deep = o.t === 'c' ? o.r * 2 : Math.abs(nx) > Math.abs(nz) ? o.hx * 2 : o.hz * 2, vault = up <= CLIMB.vault, over = vault && deep < 1.6;
    const inn = Math.min(0.5, deep / 2), q = { o, up, vault, nx, nz, over: false, x: cx + nx * inn, z: cz + nz * inn, y: o.top };
    if (this.obstacles.some(k => k !== o && (k.top == null || k.top > o.top + CLIMB.step) && k.h > o.top + 0.3 && onTop(k, q.x, q.z, 0.15))) continue; // something stands on it
    if (over) { const m = deep + f.radius + 0.25, x = cx + nx * m, z = cz + nz * m, r = Math.hypot(x, z); if (r < ARENA_R - f.radius && !this.obstacles.some(k => k !== o && k.h > y + 0.3 && onTop(k, x, z, f.radius))) { q.over = true; q.x = x; q.z = z; q.y = Math.max(groundH(x, z), o.top - 2.6); } }
    near = gap; best = q;
  }
  return best;
};

// d = the way you want to go. true when there was something to climb.
Fighter.prototype.tryClimb = function (d) {
  if (!this.alive || this.has('stun') || this.reeling() || this.has('root') || this.has('stance') || this.has('down') || G.state !== 'fight') return false;
  if (this.act && !['light', 'swap'].includes(this.act.kind) && !this.landed() && !this.recovered()) return false;
  const v = d && d.lengthSq() > 0.01 ? d.clone().setY(0).normalize() : fwd(this.faceYaw), q = Phys.ledge(this, v); if (!q) return false;
  const tall = !q.vault; if (tall && (this.stamina < CLIMB.cost || this.has('exhaust'))) return false;
  if (tall) { this.stamina -= CLIMB.cost; this.staminaDelay = Math.max(this.staminaDelay, 0.5); }
  const p0 = this.pos.clone(), yaw = Math.atan2(q.nx, q.nz), dur = tall ? 0.42 + q.up * CLIMB.rise : 0.36 + q.up * 0.08, sm = (a, b, u) => { const k = clamp((u - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  this.act = null; this.vy = 0; this.line.length = 0; this.faceYaw = yaw;
  this.startAct({ kind: 'climb', anim: tall ? 'climb' : 'vault', dur, moveMul: 0, lockFace: true, noStretch: true, events: [], up: q.up,
    path: (t, p) => {
      const u = clamp(t / dur, 0, 1); let h, k;
      if (tall) { h = 0.55 * sm(0.04, 0.38, u) + 0.45 * sm(0.46, 0.8, u); k = sm(0.62, 1, u); p.y = p0.y + (q.y - p0.y) * h; } // two pulls: the grab, then up over the edge
      else if (q.over) { k = u * (1.5 - 0.5 * u); const top = Math.max(q.o.top + 0.12, p0.y); p.y = u < 0.45 ? lerp(p0.y, top, sm(0, 0.42, u)) : lerp(top, Math.max(q.y, top - 1.2), Math.pow((u - 0.45) / 0.55, 2)); }
      else { h = sm(0, 0.7, u); k = sm(0.3, 1, u); p.y = p0.y + (q.y - p0.y) * h + Math.sin(Math.PI * u) * 0.12; }
      p.x = lerp(p0.x, q.x, k); p.z = lerp(p0.z, q.z, k);
    },
    onEnd: () => { if (tall) { Sfx3(this, 'land', 0.45); G.fx.dust(this.pos); } } });
  Sfx3(this, tall ? 'climbGrab' : 'vault', 0.8); return true;
};
// a blow while you hang there: you lose your grip
function unclimb(f) { if (!f.act || f.act.kind !== 'climb') return; f.act = null; f.vy = Math.min(f.vy, 0); const n = fwd(f.yaw); f.knock.addScaledVector(n, -3.5); G.float(f, 'KNOCKED OFF', 'stag'); }

// where the feet are after this frame's sideways movement (y0 = before it)
Fighter.prototype.stand = function (dt) {
  const a = this.act;
  if (a && a.path) { const y0 = this.pos.y; a.path(a.t, this.pos); this.vy = 0; const fl = this.under = Phys.floor(this.pos.x, this.pos.z, this.pos.y); this.yOff = Math.max(0, this.pos.y - fl); return; }
  const y0 = this.pos.y, was = this.under, on = this.onWall; Phys.resolve(this.pos, this.radius, y0);
  const fl = Phys.floor(this.pos.x, this.pos.z, y0), ground = groundH(this.pos.x, this.pos.z), wall = fl > ground + 0.01;
  if ((on || wall) && was != null) this.yOff = Math.max(0, y0 - fl); // (on and off walls the height in the world counts; over the ground you follow its shape as before)
  this.onWall = wall || (on && this.yOff > 0.01); this.under = fl;
  this.vy -= 24 * dt; this.yOff += this.vy * dt;
  if (this.yOff <= 0) { if (this.vy < -6) { Sfx3(this, 'land', Math.min(1, -this.vy / 12)); G.fx.dust(this.pos); } this.yOff = 0; this.vy = 0; }
  this.pos.y = fl + this.yOff;
};

// ---- how it looks: hands to the edge, knees up, and over
function climbPose(f, a, b, U, aR, aL, eR, eL, LL, LR, KL, KR) {
  const u = clamp(a.t / a.dur, 0, 1), sm = (x, p, q) => { const k = clamp((x - p) / (q - p), 0, 1); return k * k * (3 - 2 * k); };
  if (a.anim === 'climb') {
    const grab = 1 - sm(u, 0.5, 0.78), push = sm(u, 0.42, 0.62) * (1 - sm(u, 0.78, 0.98)), end = 1 - sm(u, 0.82, 1), alt = Math.sin(u * 15);
    aL.x = lerp(lerp(-0.2, -0.75, push), -2.75, grab); eL.x = lerp(-0.35, -0.7, Math.max(grab * sm(u, 0.12, 0.4), push)); aL.z = -0.12 * grab;
    aR.x = lerp(lerp(-0.2, -0.75, push), -2.6, grab); eR.x = lerp(-0.35, -0.75, Math.max(grab * sm(u, 0.12, 0.4), push)); aR.z = 0.12 * grab;
    LL.x = lerp(0, -0.75 - 0.55 * alt, end); KL.x = lerp(0.1, 1.15 + 0.35 * alt, end); LR.x = lerp(0, -0.75 + 0.55 * alt, end); KR.x = lerp(0.1, 1.15 - 0.35 * alt, end);
    if (f.twohand && f.grips) { f.hold.position.set(0.24, 1.72, -0.27); f.hold.rotation.set(Math.PI / 2, 0, 0.42); } // (the big weapon hangs on the back meanwhile)
    b.rotation.x = 0.1 * end + 0.5 * push; U.x = 0.35 * push - 0.12 * grab; U.y = 0.12 * alt * end; U.z = 0; b.position.z = -0.1 * grab;
  } else {
    const k = Math.sin(Math.PI * clamp(u * 1.05, 0, 1)); // one hand on the edge, both legs swung past it
    aL.x = lerp(aL.x, -1.15, k); aL.z = lerp(aL.z, 0.35, k); eL.x = lerp(eL.x, -0.25, k);
    LL.x = lerp(LL.x, -1.55, k); KL.x = lerp(KL.x, 1.2, k); LR.x = lerp(LR.x, -1.2, k); KR.x = lerp(KR.x, 1.55, k); LL.z = -0.25 * k; LR.z = -0.35 * k;
    b.rotation.x = 0.32 * k; b.rotation.z = 0.38 * k; U.y = -0.2 * k; U.x = 0.15 * k;
  }
}
SOUNDS.climbGrab = (S, d, t) => { SOUNDS.dodge(S, d, t); S.nz(d, t + 0.06, 0.09, { f0: 900, f1: 420, q: 0.8, vol: 0.3, attack: 0.003 }); S.osc(d, t + 0.06, 0.09, { f0: 130, f1: 62, vol: 0.35, attack: 0.003 }); S.nz(d, t + 0.4, 0.22, { f0: 1500, f1: 700, q: 0.8, vol: 0.12, attack: 0.06 }); };
SOUNDS.vault = (S, d, t) => { S.nz(d, t, 0.07, { f0: 800, f1: 380, q: 0.8, vol: 0.32, attack: 0.003 }); S.osc(d, t, 0.08, { f0: 140, f1: 65, vol: 0.35, attack: 0.003 }); S.nz(d, t + 0.05, 0.28, { f0: 500, f1: 1300, q: 0.9, vol: 0.18, attack: 0.08 }); };
SOUNDS.climbGrab.reverb = SOUNDS.vault.reverb = 0.12;

// the hands lie on the edge while the body goes up past them. (Friends' screens only know the time and the length of the climb: the height follows from that.)
{
  const old = Fighter.prototype.reachGrips, sm = (x, p, q) => { const k = clamp((x - p) / (q - p), 0, 1); return k * k * (3 - 2 * k); };
  Fighter.prototype.reachGrips = function () {
    const a = this.act; if (!this.alive || !a || a.anim !== 'climb') return old.call(this);
    const u = clamp(a.t / a.dur, 0, 1), up = (a.dur - 0.42) / CLIMB.rise, y = up * (1 - 0.55 * sm(u, 0.04, 0.38) - 0.45 * sm(u, 0.46, 0.8)), z = 0.52 - 0.95 * sm(u, 0.62, 1), on = sm(u, 0, 0.1) * (1 - sm(u, 0.72, 0.9)), P = this._prev;
    if (on > 0.02) for (const [arm, s, lag] of [[this.armR, -1, 0], [this.armL, 1, 0.05]]) {
      const low = arm.userData.low, x0 = arm.rotation.x, y0 = arm.rotation.y, z0 = arm.rotation.z, l0 = low.rotation.x; this.armTo(arm, s * 0.24, clamp(y + lag, 0.6, 2.25), Math.max(0.2, z));
      if (on < 1) { arm.rotation.set(lerp(x0, arm.rotation.x, on), lerp(y0, arm.rotation.y, on), lerp(z0, arm.rotation.z, on)); low.rotation.x = lerp(l0, low.rotation.x, on); }
    }
    if (P) { const R = this.armR.rotation, L = this.armL.rotation; P[6] = R.x; P[7] = R.y; P[8] = R.z; P[9] = L.x; P[10] = L.y; P[11] = L.z; P[26] = this.armR.userData.low.rotation.x; P[27] = this.armL.userData.low.rotation.x; }
  };
}
