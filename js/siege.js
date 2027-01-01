'use strict';
// ================= wood, herbs and ballistas in the big wars (user, 2026-12-30: "Add some pve aspects to team war/ farming materials to increase potion dependence" / "Creating balista on top of the hills, farming wood.") =================
// One key does it all (G, pressed once; user, 2026-12-30: "dont need to hold G to cut trees". It goes on by itself until you walk off, fight, press it again or it is done): at a tree you chop, at a herb you pick a potion, on a hilltop you put your wood into a ballista, and when it stands you step up to it.
// Whoever falls loses the wood; the one who did it takes half. An enemy ballista can be torn down. The one running the war decides everything, the others get `state()` when something changes.
const SIEGE = {
  carry: 15, tree: 6, regrow: 80,               // wood you can carry; wood in one tree; seconds until it stands again
  chop: 0.95, axe: 2, near: 1.75,               // s for one stroke; an axe brings two pieces a stroke; how close (m)
  cost: 15, put: 0.18, bolts: 6, tear: 3, back: 5, // wood for a ballista; s per piece you put in; bolts it comes with; s to tear one down, and what you get for it
  herbs: 14, herbBack: 55, pick: 0.7, pots: 1, most: 5, // herb places; s until one is back; s to pick one; potions you come back with in a war, and the most you can carry
  bolt: { dmg: 320, wait: 2.4, speed: 64, g: 5, r: 0.42, boss: 2 } // one bolt: strong enough to matter, slow enough to roll; twice as much against Cinderhorn
};
const Siege = (() => {
  const S = { sites: [], trees: [], herbs: [], map: null, round: -1 }, AXES = new Set(['hatchet', 'gaxe']); let ver = 0, sent = -1, sentT = 0, due = false, root = null, tags = null;
  const on = () => !!(G.war && G.map && G.map.hills && G.map.hills.length);
  const changed = () => { ver++; };
  S.wood = (f) => f.wood || 0;

  // ---------- the places ----------
  S.fresh = () => {
    S.map = G.map; S.round = G.roundId; for (const t of S.trees) if (t.down > 0) stand(t); for (const s of S.sites) block(s, false); clear();
    S.sites = G.map.hills.map(([x, z], i) => ({ i, x, z, y: groundH(x, z), team: -1, wood: 0, up: false, ammo: 0, by: null, cd: 0, tear: 0, yaw: Math.atan2(-x, -z), pitch: 0, kick: 0 }));
    S.trees = (G.map.wood || []).map((t, i) => ({ ...t, i, left: SIEGE.tree, down: 0 })); S.herbs = (G.map.herbs || []).slice(0, SIEGE.herbs).map(([x, z], i) => ({ i, x, z, y: groundH(x, z), gone: 0 }));
    for (const f of G.fighters) { f.wood = 0; f.manning = null; f._use = false; if (!f.boss && f.potions > SIEGE.pots && !Net.isClient) f.potions = SIEGE.pots; } changed(); build();
  };
  // what this fighter can do right here
  S.what = (f) => {
    if (!f || !f.alive || !on()) return null; if (f.manning) return { k: 'man', s: f.manning }; let best = null, bd = 9;
    for (const s of S.sites) { const d = Math.hypot(s.x - f.pos.x, s.z - f.pos.z); if (d > 3.1 || d >= bd) continue; bd = d; best = !s.up && (s.team < 0 || s.team === f.team) ? { k: 'build', s } : s.team !== f.team ? { k: 'tear', s } : s.by ? { k: 'full', s } : { k: 'mount', s }; }
    if (best) return best; bd = 9;
    for (const h of S.herbs) { if (h.gone > 0) continue; const d = Math.hypot(h.x - f.pos.x, h.z - f.pos.z); if (d < 1.9 && d < bd) { bd = d; best = { k: 'herb', h }; } } if (best) return best;
    for (const t of S.trees) { if (t.down > 0) continue; const d = Math.hypot(t.x - f.pos.x, t.z - f.pos.z); if (d < SIEGE.near + 0.45 * t.k && d < bd) { bd = d; best = { k: 'tree', t }; } } return best;
  };

  // ---------- what the key does (whoever runs the war) ----------
  S.use = (f, down) => {
    if (!down) return true; /* (letting go changes nothing) */ if (!f.alive || G.state !== 'fight' || !on()) { f._use = false; return true; } const w = S.what(f); if (!w) { f._use = false; return false; } f._use = !(f._use && f._useK === w.k); f._useK = w.k; f._useT = 0; f._useAt = G.time; if (!f._use && w.k !== 'man' && w.k !== 'mount') return true;
    if (w.k === 'man') { S.off(f); f._use = false; } else if (w.k === 'mount' && f.canAct()) { S.off(f); w.s.by = f; f.manning = w.s; f._use = false; f.blocking = f.rmb = f.charging = false; f.low = 0; Sfx3(f, 'trapSet', 0.8); changed(); }
    return true;
  };
  S.off = (f) => { const s = f.manning; f.manning = null; if (s && s.by === f) { s.by = null; changed(); } };
  S.fire = (f) => {
    const s = f.manning, B = SIEGE.bolt; if (!s || s.cd > 0 || G.state !== 'fight') return false; if (s.ammo > 0) s.ammo--; else if (f.wood > 0) f.wood--; else { G.float(f, 'NO BOLTS', 'crit'); s.cd = 0.5; return false; }
    s.cd = B.wait; s.kick = 1; changed(); const from = new V3(s.x, s.y + 1.42, s.z), to = f.aimPoint.clone().sub(from); if (to.lengthSq() < 9) to.copy(f.aimDir).multiplyScalar(30); from.addScaledVector(to.clone().normalize(), 1.25);
    const T = to.length() / B.speed, v = to.divideScalar(T); v.y += 0.5 * B.g * T; const sp = v.length(), sk = G.curSkill; G.curSkill = null;
    G.projectile(f, { speed: sp, dir: v.divideScalar(sp), from, dmg: B.dmg, radius: B.r, life: 2.4, gravity: B.g, model: 'bolt', color: 0xffd9a0, pierce: true, opts: { kind: 'ranged', heavy: true, stagger: true, knock: 4, what: 'ballista' }, onHit: (e) => { if (e.boss) G.damage(f, e, B.dmg * (B.boss - 1), { kind: 'ranged', quiet: true, noStagger: true, what: 'ballista' }); } }); G.curSkill = sk;
    Sfx3(f, 'trapSnap', 1); Sfx3(f, 'heavySwing', 0.9); G.fx.dust(new V3(s.x, s.y, s.z)); G.shakeAt(f, 0.15); return true;
  };
  function stroke(f, w) { // one swing at the tree
    f._chopT = G.time + SIEGE.chop + 0.1;
    const t = w.t, axe = AXES.has(f.wid); f.startAct({ kind: 'ability', dur: SIEGE.chop, heft: 0.3, anim: 'chop', moveMul: 0, lockFace: true, range: 2.4, chop: true, events: [{ at: 0.42, fn: () => {
      if (t.down > 0 || !(f.wood < SIEGE.carry)) return; const n = Math.min(axe ? SIEGE.axe : 1, t.left, SIEGE.carry - f.wood), at = new V3(t.x, f.pos.y + 1.15, t.z), d = new V3(f.pos.x - t.x, 0, f.pos.z - t.z).normalize(); at.addScaledVector(d, 0.4 * t.k); f.wood += n; t.left -= n;
      G.fx.burst(at, 0xc89a5c, 10, 3.2); Sfx3(f, 'hitStick', 1); G.float(f, `+${n} wood`, 'heal'); if (t.left <= 0) { t.down = SIEGE.regrow; t.fall = Math.atan2(-d.x, -d.z); Sfx3At(at, 'bodyFall'); fell(t); } changed();
    } }] }); f.yaw = yawTo(f.pos, t);
  }
  S.tick = (dt) => {
    if (!on()) return; if (S.map !== G.map || S.round !== G.roundId) S.fresh();
    for (const t of S.trees) if (t.down > 0 && (t.down -= dt) <= 0) { if (G.fighters.some(f => f.alive && Math.hypot(f.pos.x - t.x, f.pos.z - t.z) < 1.6)) { t.down = 2; continue; } t.down = 0; t.left = SIEGE.tree; stand(t); changed(); }
    for (const h of S.herbs) if (h.gone > 0 && (h.gone -= dt) <= 0) { h.gone = 0; changed(); }
    for (const s of S.sites) { s.cd = Math.max(0, s.cd - dt); if (s.by && (!G.fighters.includes(s.by) || s.by.manning !== s)) { s.by = null; changed(); } if (s.tear > 0 && !s.torn) s.tear = Math.max(0, s.tear - dt); s.torn = false; }
    for (const f of G.fighters) {
      if (f.boss || f.gone) continue; if (f.wood == null) f.wood = 0;
      if (!f.alive) { if (f.wood > 0) { const k = f.lastHitBy; if (k && k !== f && k.alive && !k.boss && k.team !== f.team) k.wood = Math.min(SIEGE.carry, (k.wood || 0) + Math.ceil(f.wood / 2)); f.wood = 0; changed(); } if (f.manning) S.off(f); f._use = false; f._pots = true; continue; }
      if (f._pots !== false) { f._pots = false; f.potions = Math.min(f.potions, SIEGE.pots); } // (new here, or back from the dead)
      if (f.manning) { const s = f.manning; if (f.has('stun') || f.has('down') || f.reeling() || !s.up || s.team !== f.team || f.act || f.yOff > 0.3) { S.off(f); continue; } hold(f, s); continue; }
      if (f._use && ((f.moveDir.lengthSq() > 0.05 && G.time - f._useAt > 0.35) || f.has('stun') || f.has('down') || f.reeling() || f.blocking || f.charging)) f._use = false;
      if (!f._use || !f.canAct() || f.act) continue; const w = S.what(f); if (!w || w.k !== f._useK) { f._use = false; continue; } f._useT = (f._useT || 0) + dt;
      if (w.k === 'tree') { if (f.wood < SIEGE.carry) stroke(f, w); else { f._use = false; G.float(f, 'HANDS FULL', 'other', f); } }
      else if (w.k === 'herb') { if (f.potions >= SIEGE.most) { f._use = false; continue; } f.sg = 'pick'; if (f._useT >= SIEGE.pick) { f._useT = 0; w.h.gone = SIEGE.herbBack; f.potions++; G.float(f, '+1 potion', 'heal'); Sfx3(f, 'potion', 0.6); G.fx.burst(new V3(w.h.x, w.h.y + 0.3, w.h.z), 0x7fe06a, 8, 2); changed(); } }
      else if (w.k === 'build') { if (f.wood <= 0) { f._use = false; continue; } while (f._useT >= SIEGE.put && f.wood > 0 && !w.s.up) { f._useT -= SIEGE.put; f.wood--; w.s.wood++; w.s.team = f.team; Sfx3At(new V3(w.s.x, w.s.y + 0.6, w.s.z), 'hitStick'); changed(); if (w.s.wood >= SIEGE.cost) { w.s.up = true; w.s.ammo = SIEGE.bolts; f._use = false; block(w.s, true); G.fx.dust(new V3(w.s.x, w.s.y, w.s.z)); Sfx3At(new V3(w.s.x, w.s.y + 1, w.s.z), 'trapSet'); } } }
      else if (w.k === 'tear') { const s = w.s; s.torn = true; s.tear += dt; if (s.tear >= SIEGE.tear) { if (s.by) S.off(s.by); block(s, false); s.team = -1; s.wood = s.ammo = 0; s.up = false; s.tear = 0; f._use = false; f.wood = Math.min(SIEGE.carry, f.wood + SIEGE.back); G.fx.burst(new V3(s.x, s.y + 0.8, s.z), 0xc89a5c, 24, 5); Sfx3At(new V3(s.x, s.y + 1, s.z), 'guardBreak'); changed(); } }
    }
  };
  function hold(f, s) { // behind the stock, turning with it
    const a = f.aimYaw ?? f.yaw; s.yaw = a; s.pitch = clamp(Math.asin(clamp(f.aimDir.y, -1, 1)), -0.7, 0.5); f.charging = f.prep = f.blocking = false; f.pos.set(s.x - Math.sin(a) * 1.42, f.pos.y, s.z - Math.cos(a) * 1.42); f.pos.y = groundH(f.pos.x, f.pos.z); f.yaw = f.faceYaw = a;
  }
  function block(s, yes) { const L = Phys.obstacles; if (yes && !s.ob) { s.ob = { t: 'c', x: s.x, z: s.z, r: 0.7, h: s.y + 1.05 }; L.push(s.ob); } else if (!yes && s.ob) { const i = L.indexOf(s.ob); if (i >= 0) L.splice(i, 1); s.ob = null; } }

  // ---------- over the net ----------
  S.turn = () => { const now = performance.now(); due = on() && S.map === G.map && (ver !== sent || now - sentT > 1000); if (due) { sent = ver; sentT = now; } }; // (once for every packet)
  S.state = (flip) => (due ? [S.sites.map(s => [s.team < 0 ? -1 : flip(s.team), s.wood, s.up ? 1 : 0, s.ammo, s.by ? G.fighters.indexOf(s.by) : -1, r2n(s.cd)]), S.trees.filter(t => t.down > 0).map(t => [t.i, r2n(t.fall || 0)]), S.herbs.filter(h => h.gone > 0).map(h => h.i), G.fighters.map(f => f.wood || 0)] : 0);
  S.read = (m) => {
    if (!on() || !Array.isArray(m) || m.length < 4) return; if (S.map !== G.map || S.round !== G.roundId) S.fresh();
    S.sites.forEach((s, i) => { const a = m[0][i]; if (!Array.isArray(a)) return; s.team = a[0] === 0 || a[0] === 1 ? a[0] : -1; s.wood = clamp(+a[1] || 0, 0, SIEGE.cost); const up = !!a[2]; if (up !== s.up) { s.up = up; block(s, up); } s.ammo = +a[3] || 0; const cd = +a[5] || 0; if (cd > s.cd + 0.5) s.kick = 1; s.cd = cd; const f = G.fighters[a[4]] || null; if (s.by !== f) { if (s.by) s.by.manning = null; s.by = f; } if (f) f.manning = s; });
    const D = new Map(m[1]), H = new Set(m[2]); for (const t of S.trees) { const d = D.has(t.i); if (d && !(t.down > 0)) { t.down = 1; t.fall = +D.get(t.i) || 0; fell(t); } else if (!d && t.down > 0) { t.down = 0; stand(t); } } for (const h of S.herbs) h.gone = H.has(h.i) ? 1 : 0; G.fighters.forEach((f, i) => { f.wood = clamp(+m[3][i] || 0, 0, SIEGE.carry); });
  };

  // ---------- how it looks ----------
  const M4 = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0); let falls = [], MT = null;
  const mats = () => MT || (MT = (() => { const w = (c) => Paint.world(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), { tex: ['wood', 0.9, 1.1, 0.7], tint: c }), lin = (h, o) => new THREE.MeshStandardMaterial({ color: new THREE.Color(h).convertSRGBToLinear(), ...o }); return { wood: w([0.95, 0.72, 0.5]), dark: w([0.55, 0.4, 0.28]), iron: lin(0x4a4c52, { metalness: 0.85, roughness: 0.42 }), rope: lin(0xb8a078, { roughness: 0.95 }), leaf: lin(0x4f8a3a, { roughness: 0.8, side: THREE.DoubleSide }), berry: lin(0xff5a3a, { roughness: 0.35, emissive: 0x7a1608 }), blue: lin(TEAM_COLORS[0], { roughness: 0.9, side: THREE.DoubleSide }), red: lin(TEAM_COLORS[1], { roughness: 0.9, side: THREE.DoubleSide }), stone: Paint.world(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), { tex: ['stone', 1.5, 1.4, 0.8], tint: [0.34, 0.33, 0.31] }) }; })());
  const box = (g, m, x, y, z, a, b, c, rx, ry, rz) => { const q = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), m); q.position.set(x, y, z); q.rotation.set(rx || 0, ry || 0, rz || 0); q.castShadow = q.receiveShadow = true; g.add(q); return q; }, rod = (g, m, a, b, r) => { const d = b.clone().sub(a), q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 6), m); q.scale.y = d.length(); q.position.copy(a).addScaledVector(d, 0.5); q.quaternion.setFromUnitVectors(UP, d.normalize()); q.castShadow = true; g.add(q); return q; };
  S.bolt = () => { const g = new THREE.Group(), T = mats(), s = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.5, 8), T.wood), p = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.3, 4), T.iron); s.rotation.x = p.rotation.x = Math.PI / 2; p.position.z = 0.88; s.castShadow = true; g.add(s, p); for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.34), T.rope); f.material.side = THREE.DoubleSide; const h = new THREE.Group(); f.rotation.y = Math.PI / 2; f.position.set(0, 0.08, -0.58); h.rotation.z = i * TAU / 3; h.add(f); g.add(h); } return g; };
  function ballista(s) { // head turns with the one behind it; z = where it shoots
    const T = mats(), g = new THREE.Group(), base = new THREE.Group(), head = new THREE.Group(), tilt = new THREE.Group(); g.position.set(s.x, s.y, s.z);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x = Math.sin(a) * 0.82, z = Math.cos(a) * 0.82; rod(base, T.dark, new V3(x, groundH(s.x + x, s.z + z) - s.y - 0.08, z), new V3(0, 0.92, 0), 0.062); } box(base, T.dark, 0, 0.5, 0, 0.26, 1.0, 0.26); box(base, T.iron, 0, 0.93, 0, 0.36, 0.07, 0.36);
    box(head, T.wood, -0.17, 1.12, 0, 0.09, 0.42, 0.42); box(head, T.wood, 0.17, 1.12, 0, 0.09, 0.42, 0.42); tilt.position.y = 1.26; head.add(tilt); box(tilt, T.wood, 0, 0, 0, 0.17, 0.15, 2.3); box(tilt, T.dark, 0, 0.09, 0.05, 0.07, 0.04, 2.1); box(tilt, T.iron, 0, 0, 1.12, 0.21, 0.2, 0.08); box(tilt, T.dark, 0, 0.03, 0.78, 0.95, 0.24, 0.2); for (const q of [-1, 1]) box(tilt, T.iron, q * 0.42, 0.03, 0.78, 0.09, 0.32, 0.25);
    const arms = []; for (const q of [-1, 1]) { const a = new THREE.Group(); a.position.set(q * 0.42, 0.05, 0.78); rod(a, T.wood, new V3(0, 0, 0), new V3(q * 0.52, 0, 0.06), 0.052); rod(a, T.wood, new V3(q * 0.5, 0, 0.055), new V3(q * 0.98, 0, -0.1), 0.04); tilt.add(a); arms.push(a); } const strings = [0, 1].map(() => rod(tilt, T.rope, new V3(), new V3(0, 0, 1), 0.013)), bolt = S.bolt(); bolt.position.set(0, 0.15, 0.2); tilt.add(bolt);
    box(tilt, T.dark, 0, -0.02, -1.12, 0.62, 0.07, 0.07); const flag = box(head, T.blue, 0, 0.86, 0.24, 0.42, 0.5, 0.015); head.position.y = 0; g.add(base, head); root.add(g); s.look = { g, head, tilt, arms, strings, bolt, flag, pull: 1 };
    // what lies there before it stands: a ring of stones and the wood that has been brought
    const pile = new THREE.Group(); pile.position.set(s.x, s.y, s.z); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x = Math.sin(a) * 1.15, z = Math.cos(a) * 1.15, q = box(pile, T.stone, x, groundH(s.x + x, s.z + z) - s.y + 0.06, z, 0.34, 0.24, 0.26, 0.1 * Math.sin(i * 5), a + 0.4, 0.12 * Math.cos(i * 3)); q.castShadow = true; } s.logs = []; for (let i = 0; i < SIEGE.cost; i++) { const row = Math.floor(i / 5), c = i % 5, l = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 1.15, 7), T.dark); l.rotation.set(Math.PI / 2, 0, 0); const h = new THREE.Group(); l.position.set((c - 2) * 0.18, 0.1 + row * 0.16, 0); h.rotation.y = row % 2 ? Math.PI / 2 : 0; l.castShadow = true; h.add(l); h.visible = false; pile.add(h); s.logs.push(h); } root.add(pile); s.pile = pile;
  }
  function herb(h) { const T = mats(), g = new THREE.Group(); g.position.set(h.x, h.y - 0.02, h.z); const leaf = new THREE.PlaneGeometry(0.13, 0.42, 1, 3); { const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) { const v = (p.getY(i) + 0.21) / 0.42; p.setX(i, p.getX(i) * (0.35 + 1.5 * v * (1 - v) * 1.6)); p.setZ(i, v * v * 0.16); p.setY(i, v * 0.42); } leaf.computeVertexNormals(); } for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(leaf, T.leaf); l.rotation.set(0.45 + 0.25 * (i % 3), i * 2.4, 0, 'YXZ'); l.castShadow = true; g.add(l); } for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), T.berry), a = i * 1.9; b.position.set(Math.sin(a) * 0.09, 0.36 + 0.05 * Math.sin(i * 4), Math.cos(a) * 0.09); g.add(b); } g.scale.setScalar(1.35); root.add(g); h.g = g; }
  function build() { root = new THREE.Group(); scene.add(root); for (const s of S.sites) ballista(s); for (const h of S.herbs) herb(h); }
  function clear() { for (const f of falls) dropFall(f); falls = []; if (root) { scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); root = null; } if (tags) tags.innerHTML = ''; }
  // a tree goes over, away from the one who cut it, and sinks into the grass; a stump stays
  const dropFall = (f) => { scene.remove(f.g); for (const m of f.g.children) if (m.dispose) m.dispose(); };
  function fell(t) {
    if (t.ob) { const i = Phys.obstacles.indexOf(t.ob); if (i >= 0) Phys.obstacles.splice(i, 1); } if (!t.im) return; const g = new THREE.Group(); g.position.set(t.x, t.y + 0.35, t.z); g.rotation.order = 'YXZ';
    for (const [im, i] of t.im) { im.getMatrixAt(i, M4); const q = new THREE.InstancedMesh(im.geometry, im.material, 1); q.customDepthMaterial = im.customDepthMaterial; q.castShadow = true; q.receiveShadow = im.receiveShadow; q.frustumCulled = false; q.userData.air = true; const m = new THREE.Matrix4().makeTranslation(-t.x, -t.y - 0.35, -t.z).multiply(M4); m.premultiply(new THREE.Matrix4().makeRotationY(-(t.fall || 0))); q.setMatrixAt(0, m); g.add(q); im.setMatrixAt(i, ZERO); im.instanceMatrix.needsUpdate = true; t.m = t.m || []; t.m.push(M4.clone()); }
    g.rotation.y = t.fall || 0; scene.add(g); falls.push({ g, t: 0, tr: t, hit: false }); if (root) { const k = t.k, st = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * k, 0.27 * k, 0.55, 9), mats().dark), top = new THREE.Mesh(new THREE.CylinderGeometry(0.195 * k, 0.2 * k, 0.03, 9), mats().wood); st.position.set(t.x, t.y + 0.2, t.z); top.position.set(t.x, t.y + 0.48, t.z); st.castShadow = st.receiveShadow = true; root.add(st, top); t.stump = [st, top]; }
  }
  function stand(t) { if (t.ob && !Phys.obstacles.includes(t.ob)) Phys.obstacles.push(t.ob); if (t.im && t.m) { t.im.forEach(([im, i], n) => { im.setMatrixAt(i, t.m[n]); im.instanceMatrix.needsUpdate = true; }); t.m = null; } if (t.stump) { for (const o of t.stump) { if (root) root.remove(o); o.geometry.dispose(); } t.stump = null; } }

  S.frame = (dt) => {
    if (!on()) { if (S.map) { for (const t of S.trees) if (t.down > 0) stand(t); for (const s of S.sites) block(s, false); clear(); S.map = null; S.sites = []; S.trees = []; S.herbs = []; for (const f of G.fighters) f.manning = null; } if (tags) tags.style.display = 'none'; hint(null); return; }
    if (S.map !== G.map || !root) S.fresh(); const me = G.player;
    for (let i = falls.length - 1; i >= 0; i--) { const f = falls[i]; f.t += dt; const u = clamp(f.t / 1.35, 0, 1), a = 1.5 * u * u * u; f.g.rotation.x = a + (f.t > 1.35 ? -0.05 * Math.exp(-(f.t - 1.35) * 5) * Math.sin((f.t - 1.35) * 16) : 0); if (u >= 1 && !f.hit) { f.hit = true; Net.mute++; try { for (let k = 2; k < 8; k += 2) { const x = f.tr.x + Math.sin(f.tr.fall) * k, z = f.tr.z + Math.cos(f.tr.fall) * k; G.fx.dust(new V3(x, groundH(x, z), z)); } } finally { Net.mute--; } } if (f.t > 5) f.g.position.y -= dt * 0.55; if (f.t > 9) { dropFall(f); falls.splice(i, 1); } }
    for (const s of S.sites) {
      const L = s.look; if (!L) continue; L.g.visible = s.up; s.pile.visible = !s.up; if (Net.isClient) s.cd = Math.max(0, s.cd - dt); if (!s.up) { s.logs.forEach((l, i) => { l.visible = i < s.wood; }); continue; }
      const f = s.by; if (f && f.manning === s) { const a = f === me ? G.camYaw : f.yaw; s.yaw += wrapAngle(a - s.yaw) * (1 - Math.exp(-dt * 18)); const p = clamp(Math.asin(clamp(f.aimDir.y, -1, 1)), -0.7, 0.5); s.pitch += (p - s.pitch) * (1 - Math.exp(-dt * 14)); } else s.pitch += (-0.05 - s.pitch) * (1 - Math.exp(-dt * 3));
      s.kick = Math.max(0, s.kick - dt * 3.2); L.head.rotation.y = s.yaw; L.tilt.rotation.x = -s.pitch; L.tilt.position.z = -0.12 * s.kick * s.kick; const ready = s.cd <= 0.05, want = ready ? 1 : clamp(1 - s.cd / (SIEGE.bolt.wait * 0.7), 0, 1); L.pull = s.kick > 0.85 ? 0 : lerp(L.pull, want, 1 - Math.exp(-dt * 12)); L.arms.forEach((a, i) => { a.rotation.y = (i ? 1 : -1) * 0.42 * L.pull; }); L.bolt.visible = L.pull > 0.75 && (s.ammo > 0 || (f && f.wood > 0)); L.flag.material = s.team === 1 ? mats().red : mats().blue;
      const mid = new V3(0, 0.12, lerp(0.62, -0.5, L.pull)); L.arms.forEach((a, i) => { const q = i ? 1 : -1, tip = new V3(q * 0.98, 0, -0.1).applyAxisAngle(UP, a.rotation.y).add(a.position), d = mid.clone().sub(tip), r = L.strings[i]; r.scale.y = d.length(); r.position.copy(tip).addScaledVector(d, 0.5); r.quaternion.setFromUnitVectors(UP, d.normalize()); });
    }
    for (const h of S.herbs) if (h.g) h.g.visible = !(h.gone > 0); marks(); hint(me);
  };
  // the sign over every hilltop, the wood you carry, and what the key does here
  function marks() {
    if (!tags) { tags = document.createElement('div'); tags.id = 'sgTags'; $('plates').after(tags); } tags.style.display = ''; if (tags.children.length !== S.sites.length) { tags.innerHTML = ''; for (const s of S.sites) { s.tag = document.createElement('div'); s.tag.className = 'sgTag'; tags.appendChild(s.tag); } }
    S.sites.forEach((s, i) => { const el = tags.children[i], d = camera.position.distanceTo(new V3(s.x, s.y, s.z)), p = d < 75 && !(G.player && G.player.manning === s) ? screenOf(new V3(s.x, s.y + 2.5, s.z)) : null; if (!p) { el.style.display = 'none'; return; } el.style.display = ''; el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%,-100%) scale(${clamp(1.15 - d / 110, 0.6, 1).toFixed(2)})`; const c = s.team < 0 ? '#e8dcc0' : TEAM_CSS[s.team], t = s.up ? 'Ballista' : `Ballista ${s.wood} / ${SIEGE.cost}`; if (el._t !== t + c) { el._t = t + c; el.textContent = t; el.style.color = c; } });
  }
  function hint(f) {
    const b = $('sgTip'), w = $('sgWood'); if (!f || !f.alive || G.state !== 'fight') { b.classList.remove('on'); w.style.display = f && on() ? '' : 'none'; return; } w.style.display = ''; setTxt(w.lastElementChild, `${f.wood || 0}`); w.classList.toggle('full', f.wood >= SIEGE.carry);
    const x = S.what(f), K = `<kbd>${Keys.label('KeyG')}</kbd>`; let t = ''; if (x) t = x.k === 'tree' ? (f.wood >= SIEGE.carry ? `You carry all you can. Build a ballista on a hilltop` : f._use || f._chopT > G.time ? 'Chopping. Move or attack to stop' : `${K} to chop wood${AXES.has(f.wid) ? ' (axes: twice as fast)' : ''}`) : x.k === 'herb' ? (f.potions >= SIEGE.most ? 'You carry all the potions you can' : `${K} to pick herbs: one potion`) : x.k === 'build' ? (f.wood > 0 ? `${K} to build the ballista: ${x.s.wood} / ${SIEGE.cost} wood` : `A ballista can stand here: ${x.s.wood} / ${SIEGE.cost} wood. Chop some at the trees`) : x.k === 'tear' ? `${K} to tear it down${x.s.tear > 0 ? `: ${Math.round(x.s.tear / SIEGE.tear * 100)}%` : ''}` : x.k === 'mount' ? `${K} to step up to the ballista` : x.k === 'man' ? `<kbd>Click</kbd> ${x.s.cd > 0.05 ? 'loading…' : 'shoot'} &nbsp; ${K} step off &nbsp; ${x.s.ammo + (f.wood || 0)} bolts` : x.k === 'full' ? 'Somebody is on it' : '';
    if (b._t !== t) { b._t = t; b.innerHTML = t; } b.classList.toggle('on', !!t);
  }
  S.mini = () => { if (!on() || $('minimap').style.visibility === 'hidden') return; const c = $('minimap'), g = c.getContext('2d'), k = c.width / 2 / (ARENA_R + 1.5); g.save(); g.translate(c.width / 2, c.width / 2); for (const s of S.sites) { const x = -s.x * k, y = -s.z * k; g.fillStyle = s.team < 0 ? 'rgba(232,220,192,.55)' : TEAM_CSS[s.team]; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 4.6, y + 3.4); g.lineTo(x - 4.6, y + 3.4); g.closePath(); if (s.up) { g.fill(); g.stroke(); } else { g.strokeStyle = g.fillStyle; g.lineWidth = 1.4; g.stroke(); } } g.restore(); };
  S.need = () => on(); return S;
})();
{
  const P = Fighter.prototype, press = P.press, light = P.tryLight, heavy = P.tryHeavy, ab = P.tryAbility, sw = P.trySwap, dodge = P.tryDodge, guard = P.canGuard, jump = P.tryJump, low = P.goLow, pot = P.tryPotion, up = P.update, an = P.animate;
  P.press = function (type, arg) { if (type === 'use') return Siege.use(this, arg); if (this._use && type !== 'release') this._use = false; /* (whatever else you press stops the chopping) */ if (this.manning && (type === 'ability' || type === 'swap' || type === 'release')) return false; return press.call(this, type, arg); };
  P.tryLight = function (h) { if (this.manning) return Siege.fire(this); return light.call(this, h); };
  P.tryHeavy = function (c) { if (this.manning) { Siege.fire(this); return true; } return heavy.call(this, c); };
  P.tryAbility = function (k) { return this.manning ? false : ab.call(this, k); }; P.trySwap = function (...a) { return this.manning ? false : sw.apply(this, a); }; P.canGuard = function () { return !this.manning && guard.call(this); };
  P.tryDodge = function (d) { if (this.manning && !Net.isClient) Siege.off(this); return dodge.call(this, d); }; P.tryJump = function () { if (this.manning && !Net.isClient) Siege.off(this); return jump.call(this); }; // (a roll or a jump takes you off it)
  if (low) P.goLow = function (n) { return this.manning ? false : low.call(this, n); }; P.tryPotion = function () { return pot.call(this); };
  P.update = function (dt) { if (this.manning) this.moveDir.set(0, 0, 0); return up.call(this, dt); };
  // both hands on the bar at the end of the stock; what you fight with is put away meanwhile
  P.animate = function (dt, ...z) {
    const r = an.call(this, dt, ...z), s = this.manning, k = this._sgK = lerp(this._sgK || 0, s && this.alive ? 1 : 0, 1 - Math.exp(-dt * 14)); if (k < 0.02) { if (this._sgHid) { for (const h of [this.hold, this.shield]) if (h && h.userData.sgHid) { h.visible = true; h.userData.sgHid = false; } this._sgHid = false; } return r; }
    if (s) for (const h of [this.hold, this.shield]) if (h && h.visible) { h.visible = false; h.userData.sgHid = this._sgHid = true; }
    if (k > 0.3 && this.armTo) { const p = s ? s.pitch : 0, y = clamp(1.24 - 1.05 * Math.sin(-p) * -1, 0.95, 1.6), a = [this.armR, this.armL].map(m => [m.rotation.x, m.rotation.y, m.rotation.z, m.userData.low ? m.userData.low.rotation.x : 0]); this.armTo(this.armR, -0.24, y, 0.36); this.armTo(this.armL, 0.24, y, 0.36); if (k < 0.98) [this.armR, this.armL].forEach((m, i) => { m.rotation.x = lerp(a[i][0], m.rotation.x, k); m.rotation.y = lerp(a[i][1], m.rotation.y, k); m.rotation.z = lerp(a[i][2], m.rotation.z, k); if (m.userData.low) m.userData.low.rotation.x = lerp(a[i][3], m.userData.low.rotation.x, k); }); } return r;
  };
  // what you stand behind is not what you aim at, and the view goes up a little so that it does not hide the crosshair
  const aim = computeAim; computeAim = function (f) { const o = f.manning && f.manning.ob, h = o ? o.h : 0; if (o) o.h = -1e3; try { return aim(f); } finally { if (o) o.h = h; } };
  const cam = updateCamera; updateCamera = function (dt) { cam(dt); const f = G.player, k = f && f.alive ? f._sgK || 0 : 0; if (k > 0.02) { camera.position.y += 0.95 * k; camera.updateMatrixWorld(); } };
  const cool = Cinder.tick; Cinder.tick = function (dt) { cool.call(this, dt); Siege.tick(dt); }; const hud = updateHud; updateHud = function (dt) { hud(dt); Siege.frame(dt); }; const mini = drawMinimap; drawMinimap = function () { mini(); Siege.mini(); };
}
