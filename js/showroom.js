"use strict";
// ================= the showroom: how the page of skins is lit, and its photos (user, 2026-12-30: "some of the skin colors in the preview did not match what is shown, we cant do that, that is lying") =================
// The photos used to be taken once, in bright light, of a standard woman, while the figure next to them stood in the dark hall of the menu in the player's own colors. Now there is one light for both, and every photo is taken
// here, of the player's own character: body, skin, hair, colors, weapon. What the photo shows is what you get. Nothing is loaded or built for it that a match would not need as well.
const Showroom = (() => {
  // The place's own lights are turned and dimmed, none is added or taken away (their number is built into every material: it would all have to be built again)
  const FILM = { ex: 1.12, sat: 1.0, con: 0.18, haze: 0, rays: 0, mirror: 0, vig: 0.25, glow: 0.25, from: 1.6, ao: 0.8, clouds: 0, sky: 0.62 }, BACK = new THREE.Color(0x14171d), P = new THREE.Vector3();
  let on = null, floor = null;
  const lights = (o, out) => { for (const c of o.children) { if (c.isLight) out.push(c); else if (!c.isMesh && c.children && c.children.length) lights(c, out); } return out; };
  function enter(at) { if (typeof Real !== 'undefined' && Real.DIM) Real.DIM.value = 0.58; /* (these lamps are brighter than any arena) */
    if (on || !G.map || !G.map.root) return; const M = G.map, s = on = { M, film: M.film, hid: [], L: [], bg: scene.background, fog: scene.fog ? { n: scene.fog.near, f: scene.fog.far, d: scene.fog.density } : null };
    M.film = { ...FILM }; const L = lights(M.root, []); const keep = new Set(L); for (const l of L) for (let p = l.parent; p && p !== M.root; p = p.parent) keep.add(p);
    const hide = (o) => { for (const c of o.children) { if (c.isLight) continue; if (keep.has(c)) hide(c); else if (c.visible) { c.visible = false; s.hid.push(c); } } }; hide(M.root); for (const c of scene.children) if (c !== M.root && !c.isLight && !(LookUI.f && c === LookUI.f.group) && c !== camera && c.visible) { c.visible = false; s.hid.push(c); }
    if (scene.fog) { if (scene.fog.density != null) scene.fog.density = 0; else { scene.fog.near = 900; scene.fog.far = 1000; } } scene.background = BACK; s.at = at.p.clone(); s.yaw = at.yaw; let fill = 0;
    for (const l of L) { s.L.push([l, l.intensity, l.color.clone(), l.groundColor ? l.groundColor.clone() : null, l.position.clone(), l.target ? l.target.position.clone() : null]);
      if (l.isHemisphereLight) { l.intensity = 0.75; l.color.set(0xe8edf6); l.groundColor.set(0x5a5550); }
      else if (l.isDirectionalLight) { const key = l === M.sun, [x, h, z, i, c] = key ? [1.5, 3.2, 3.2, 1.9, 0xfff3e4] : fill++ ? [0, 3, 0, 0, 0xffffff] : [-2.6, 3.0, -2.4, 1.1, 0xbcd2ff], a = at.yaw + Math.atan2(x, z), n = Math.hypot(x, z) * 6; l.intensity = i; l.color.set(c); P.set(at.p.x + Math.sin(a) * n, at.p.y + h * 6, at.p.z + Math.cos(a) * n); l.position.copy(P); if (l.target) { l.target.position.copy(at.p); l.target.updateMatrixWorld(); } }
      else l.intensity = 0; }
    if (!floor) { floor = new THREE.Mesh(new THREE.CircleGeometry(7, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x060709, roughness: 1, metalness: 0, envMapIntensity: 0.25 })); floor.receiveShadow = true; } floor.position.set(at.p.x, groundH(at.p.x, at.p.z) + 0.002, at.p.z); floor.visible = true; scene.add(floor); renderer.shadowMap.needsUpdate = true;
  }
  const hold = () => { if (on) for (const [l] of on.L) if (l.isPointLight || l.isSpotLight) l.intensity = 0; }; // (the torches of the hall flicker by themselves)
  function leave() { if (typeof Real !== 'undefined' && Real.DIM) Real.DIM.value = 1;
    if (!on) return; const s = on; on = null; s.M.film = s.film; for (const o of s.hid) o.visible = true; scene.remove(floor); if (G.map === s.M) scene.background = s.bg; if (scene.fog && s.fog && G.map === s.M) { if (s.fog.d != null) scene.fog.density = s.fog.d; else { scene.fog.near = s.fog.n; scene.fog.far = s.fog.f; } }
    for (const [l, i, c, g, p, t] of s.L) { l.intensity = i; l.color.copy(c); if (g) l.groundColor.copy(g); l.position.copy(p); if (t) { l.target.position.copy(t); l.target.updateMatrixWorld(); } } renderer.shadowMap.needsUpdate = true;
  }
  // ---- the photos ----
  const W = 264, H = 440, shots = new Map(); let key = '', last = 0, fails = new Map();
  const own = () => { const l = Look.parse(Purse.look); return [l.body, l.tone, l.hair, l.cust, l.col, OUTFIT[G.playerWeapons[0]] || 'knight', G.playerWeapons[0]].join('|'); };
  const lookOf = (id, head) => { const l = Look.parse(Purse.look); l.as = OUTFITS[id] ? id : ''; l.skin = l.as ? 'std' : id; l.gear = ''; if (head && l.cust) l.cust = Self.clean(l.cust[0] + '0' + l.cust.slice(2)); return Look.text(l); };
  const ready = (look) => { const names = Real.names({ wids: G.playerWeapons, look: Look.parse(look) }) || []; let ok = true; for (const n of names) { if (typeof Plate !== 'undefined' && Plate.has(n)) continue; const e = Real.files[n]; if (!e || !e.ready) { ok = false; if (!e) Real.load(n).catch(() => 0); } } return ok; };
  function take(id, head, at, main) {
    const F = new Fighter(0, G.playerWeapons.slice(), 'You', false, null, lookOf(id, head)); F.reset(at.p.clone(), at.yaw); scene.add(F.group); Hair.flush(); Human.near(F, true); const p0 = Fighter.prototype.press; F.pos.y = groundH(at.p.x, at.p.z); for (let i = 0; i < 3; i++) F.update(1 / 60);
    for (const k in F.wsets) for (const r of F.wsets[k].roots) r.visible = false; F.hold.visible = false; if (F.ring) F.ring.visible = false; F.group.traverse(o => { if (o.userData && o.userData.stow) o.visible = false; });
    for (const [m, k] of [[F.armL, 1], [F.armR, -1]]) { const D = m.userData; if (!D.hand) continue; m.position.copy(D.rest); m.rotation.set(-0.06, 0, 0.30 * k); D.low.rotation.set(-0.32, 0, 0); D.hand.rotation.set(0, 0, 0); for (const t of D.tw || []) t.rotation.set(0, 0, 0); } // (arms hanging: nothing hides the armor)
    main.group.visible = false; const cp = camera.position.clone(), cq = camera.quaternion.clone(), cf = camera.fov, y = F.pos.y, s = F.group.scale.y, a = F.yaw + 0.32, d = 5.6; camera.fov = 24; camera.position.set(at.p.x + Math.sin(a) * d, y + 1.25 * s, at.p.z + Math.cos(a) * d); camera.lookAt(at.p.x, y + 1.0 * s, at.p.z); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); renderer.shadowMap.needsUpdate = true;
    try { Gfx.render(); const D = renderer.domElement, c = document.createElement('canvas'), h = Math.min(D.height, D.width * H / W), w = h * W / H; c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(D, (D.width - w) / 2, (D.height - h) / 2, w, h, 0, 0, W, H); shots.set(id + (head ? '*' : ''), c); }
    finally { main.group.visible = true; G.as(null, () => dropFighter(F)); camera.position.copy(cp); camera.quaternion.copy(cq); camera.fov = cf; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); renderer.shadowMap.needsUpdate = true; }
  }
  // one photo now and then, first of what is on the screen; painted into its card as soon as it is there
  function step(ids, tab, at, main, paint) {
    const k = own(); if (k !== key) { key = k; shots.clear(); fails.clear(); } const now = performance.now(); if (now - last < 90) return; const head = tab === 'head' && !!Look.parse(Purse.look).cust, todo = ids.filter(id => !shots.has(id + (head ? '*' : '')) && (fails.get(id) || 0) < 3); if (!todo.length) return;
    const top = (id) => { const e = document.querySelector(`#lkGrid [data-s="${id}"]`); if (!e) return 9e9; const r = e.getBoundingClientRect(); return r.bottom < 0 ? 5e5 - r.bottom : r.top > innerHeight ? 1e5 + r.top : r.top; }; const id = todo.filter(x => ready(lookOf(x, head))).sort((a, b) => top(a) - top(b))[0]; if (!id) return; last = now;
    try { take(id, head, at, main); } catch (e) { fails.set(id, (fails.get(id) || 0) + 1); if (window.__roomErr) window.__roomErr(e); } paint(id); last = performance.now();
  }
  const get = (id, tab) => (key === own() ? shots.get(id + (tab === 'head' && Look.parse(Purse.look).cust ? '*' : '')) : null);
  return { enter, leave, hold, step, get, W, H, get on() { return !!on; }, get count() { return shots.size; } };
})();
