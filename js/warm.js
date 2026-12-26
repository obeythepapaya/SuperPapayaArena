'use strict';
// No hitches in a fight. A look that is drawn for the first time has to be built by the graphics card first, and that stops the whole picture for a moment (up to 1/7 s for a fighter turning
// see-through). So everything a fight can show is built while the countdown runs, a little in each picture; and nothing that was built once is thrown away again when its effect is over.
const Warm = (() => {
  const kept = new WeakSet(), did = new Set(); let jobs = [], count = 0, at = null;
  const keep = () => { const P = renderer.info.programs; if (!P || P.length === count) return; for (const p of P) if (!kept.has(p)) { kept.add(p); p.usedTimes++; } count = P.length; };
  const box = () => { const g = new THREE.PlaneGeometry(0.001, 0.001), c = new Float32Array(16).fill(1); return [g, g.clone().setAttribute('color', new THREE.BufferAttribute(c.slice(0, 12), 3)), g.clone().setAttribute('color', new THREE.BufferAttribute(c, 4))]; };
  // one of each kind of light, smoke, ice, iron and trail
  function looks() {
    const fx = G.fx, [q, q3, q4] = box(), g = new THREE.Group(), put = (m, geo, inst) => { const o = inst ? new THREE.InstancedMesh(geo || q, m, 1) : new THREE.Mesh(geo || q, m); o.frustumCulled = false; g.add(o); return o; };
    for (const add of [undefined, false]) for (const map of [null, 'ball']) for (const tone of [true, false]) { const m = fx.mat(0xffffff, 0.5, add); if (map) m.map = fx.soft(map); if (add === false) m.toneMapped = tone; put(m); }
    if (typeof Sparks !== 'undefined') Sparks.of(fx); { const c = new THREE.BufferGeometry().copy(q4); for (const [side, map, vc] of [[THREE.FrontSide, 0, 0], [THREE.FrontSide, 1, 0], [THREE.DoubleSide, 0, 1], [THREE.DoubleSide, 1, 1]]) { const m = fx.mat(0xffffff, 0.5); m.side = side; if (map) m.map = fx.soft('blade'); if (vc) m.vertexColors = true; put(m, vc ? c : q); } }
    put(fx.wall(fx.mat(0xffffff, 0.5))); put(fx.wall(fx.mat(0xffffff, 0.5, false))); { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fx.soft('ball'), transparent: true, depthWrite: false })); s.scale.setScalar(0.001); g.add(s); } for (const k of ['wave', 'fan', 'swirl', 'blast', 'blade', 'edge']) renderer.initTexture(fx.soft(k));
    const B = THREE.MeshBasicMaterial, D = THREE.DoubleSide; put(new B({ vertexColors: true, transparent: true, side: D, depthWrite: false }), q4); put(new B({ vertexColors: true, transparent: true, side: D, depthWrite: false, map: fx.soft('ball') }), q3); put(new B({ vertexColors: true, transparent: true, side: D, depthWrite: false, blending: THREE.AdditiveBlending }), q3); put(new B({ color: 0 }));
    const St = THREE.MeshStandardMaterial; put(new St({ metalness: 0.5 })); put(new St({ metalness: 0.5, side: D })); put(new St({ metalness: 0.5, side: D }), q, true); put(new St({ flatShading: true })); put(new St({ flatShading: true, vertexColors: true }), q3); put(new St({ flatShading: true, vertexColors: true }), q3, true); put(new St({ flatShading: true, transparent: true, opacity: 0.9 })); put(new St({ transparent: true, opacity: 0.9 })); if (typeof crystalMat === 'function') { put(crystalMat(), q3); put(crystalMat(), q3, true); }
    for (const n of ['hatchet', 'spear']) try { g.add(Paint.thrown(n)); } catch (e) { }
    // the scream, the gravity ball and the shields of light are played once where nobody sees it
    const sc = fx.scene, ls = fx.list, o = new V3(0, 0, 0); fx.scene = g; fx.list = []; for (const f of [() => fx.howl(o, 0, 6, 90), () => fx.gravBall(o, o, 3, 0.1, 0.1)]) try { f(); } catch (e) { } fx.scene = sc; fx.list = ls;
    for (const k of ['makeShield', 'makeWhirl', 'makeIceBlock']) try { Fighter.prototype[k].call({ group: g, body: g, upper: g, mats: [], fxMats: [], team: 0 }); } catch (e) { }
    if (Guard.make) try { Guard.make({ group: g, body: g, upper: g, team: 0, wid: 'fire' }); } catch (e) { }
    return g;
  }
  // effects that paint a picture of their own (cracks, frost, rifts) or are made of many parts: each one is played once where nobody sees it, one a picture
  const P0 = () => G.player.pos.clone(), PLAYS = [
    (x) => x.crack(P0(), 2, 0xffd36b, 1), (x) => x.quake(P0(), 3), (x) => x.crater(P0(), 3, 0.5), (x) => x.rocks(P0(), 0.4), (x) => x.meteor(P0(), 0.5, 1), (x) => x.whirl(G.player, 2, 0, 0.3, 1, 0xffffff, true), (x) => x.vortex(P0(), 3, 1), (x) => x.gravPop(P0(), 2), (x) => x.reap(G.player, fwd(0), 4),
    (x) => x.blizzard(P0(), 3, 1), (x) => x.zone(P0(), 3, 1, 0xff6a1a, 0.4), (x) => x.telegraph(P0(), 2, 1, 0xff6a1a), (x) => x.healPool(P0(), 3, 1), (x) => x.rift(P0(), 3, 1), (x) => x.iceCrust(P0(), 0), (x) => x.megaSpike(P0(), 0), (x) => x.hail(P0(), 0, 1), (x) => x.explosion(P0(), 2, 0xff6a1a), (x) => x.sigil(G.player, 0xffffff, 0.5),
    ...['fireball', 'orb', 'orbHeal', 'boltWound', 'boltTether', 'javelin', 'axe', 'axeBig', 'axeBleed', 'axeFlat', 'axeRot', 'bomb', 'trap'].map(model => (x) => x.scene.add(x.projMesh({ model, color: 0xffffff, color2: 0xffffff, scale: 1, radius: 0.3 })))];
  function play(fn) {
    const fx = G.fx, sc = fx.scene, ls = fx.list, g = new THREE.Group(), T = new Set(); fx.scene = g; fx.list = []; try { fn(fx); } catch (e) { } fx.scene = sc; fx.list = ls; if (!g.children.length) return;
    g.traverse(o => { o.visible = true; for (const m of [].concat(o.material || [])) { if (m.map && m.map.image) T.add(m.map); for (const k in m.uniforms || {}) { const v = m.uniforms[k].value; if (v && v.isTexture && v.image) T.add(v); } } }); for (const t of T) renderer.initTexture(t);
    g.scale.setScalar(0.001); scene.add(g); build(); if (shade(g)) shown = g; else scene.remove(g); played.push(g);
  }
  const handed = new Set(), played = [], pieces = []; // (kept for good, so that what was built for them stays)
  // (its shadow is a look of its own, and is only built when it is really drawn: such a piece stays for one picture, far too small to see)
  let shown = null; const shade = (o) => { let y = false; o.traverse(m => { if (m.isMesh && m.material.isMeshStandardMaterial) m.castShadow = y = true; }); if (y) o.position.copy(G.player.pos).setY(G.player.pos.y + 1); return y; };
  const build = () => { Gfx.ready(() => renderer.compile(scene, camera)); keep(); };
  // everything the fighters wear and carry: the pictures on the card, and how they look see-through
  const wear = (f, any) => { if (!any && !G.fighters.includes(f)) return; const T = new Set(); f.group.traverse(o => { for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap']) if (m[k] && m[k].image) T.add(m[k]); const u = o.material && o.material.userData && o.material.userData.real; if (u && u.uK.value.image) T.add(u.uK.value); }); for (const t of T) renderer.initTexture(t); if (typeof Stow !== 'undefined') Stow.ahead(f); };
  const fade = (f) => { if (!G.fighters.includes(f) || !f.alive || (f._op !== undefined && f._op !== 1)) return; const was = f._op; f.setOpacity(0.99); build(); f.setOpacity(1); f._op = was; };
  function start() { // (the outfits may still be on their way: the fighters' own part is done again a little later)
    const round = () => { for (const f of G.fighters) if (!G.war || f.pos.distanceTo(G.player.pos) < 40) jobs.push(() => wear(f), () => fade(f)); };
    jobs = [null, null, null, build]; if (!pieces.length || G.map !== at) { if (!pieces.length) pieces.push(...looks().children); at = G.map; for (const o of pieces) jobs.push(() => { scene.add(o); build(); if (shade(o)) { shown = o; } else scene.remove(o); }); } if (!played.length) for (const fn of PLAYS) jobs.push(() => play(fn));
    // (practice: "Switch Weapons" hands you every weapon, so each one is put together once before it starts)
    if (G.practice && typeof Tour !== 'undefined') for (const w of Tour.order) if (!handed.has(w)) { handed.add(w); jobs.push(() => { const p = G.player, f = new Fighter(0, [w], '', true); f.human = true; f.reset(p.pos.clone(), p.yaw); wear(f, true); Promise.all(typeof Real === 'undefined' ? [] : Object.values(Real.files).map(e => e.wait)).catch(() => {}).then(() => jobs.unshift(() => { wear(f, true); WeaponPics.get(f, w); }, null)); }, null, null); }
    round(); jobs.push(...new Array(Math.max(10, 100 - (jobs.length >> 1))).fill(null)); round();
  }
  // a picture for the card, or just the next picture: done when its turn has come (one a picture)
  const line = [], soon = (t) => new Promise(ok => { const x = { t, ok, late: setTimeout(() => { const i = line.indexOf(x); if (i >= 0) { line.splice(i, 1); ok(); } }, 2500) }; line.push(x); });
  const next = () => { const x = line.shift(); if (!x) return; clearTimeout(x.late); if (x.t) try { renderer.initTexture(x.t); } catch (e) { } x.ok(); };
  // somebody who is here without a startMatch: a guest's whole match, or a player who joins or changes weapons
  const seen = new WeakSet(); function newcomers() {
    let n = 0; for (const f of G.fighters) if (!seen.has(f)) { seen.add(f); n++; if (!G.war || (G.player && f.pos.distanceTo(G.player.pos) < 40)) fresh.push(f); }
    if (!fresh.length) return; if (n > 1 && Net.active && !Net.isHost && G.state !== 'fight') start(); else for (const f of fresh) jobs.push(null, () => wear(f), null, () => fade(f)); fresh.length = 0;
  }
  const fresh = [], draw = Gfx.render; Gfx.render = function () { if (G.state !== 'menu' && G.player) newcomers(); draw.call(this); next(); if (shown) { scene.remove(shown); shown = null; } if (jobs.length && (G.state === 'countdown' || G.practice || jobs.length < 60)) { const j = jobs.shift(); if (j) try { j(); } catch (e) { console.warn('warm', e); } } keep(); };
  const old = startMatch; startMatch = function () { const r = old.apply(this, arguments); for (const f of G.fighters) seen.add(f); start(); return r; };
  return { start, keep, soon, get left() { return jobs.length; } };
})();
