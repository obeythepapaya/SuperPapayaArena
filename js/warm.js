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
    const St = THREE.MeshStandardMaterial; put(new St({ metalness: 0.5 })); put(new St({ map: fx.soft('ball') })); put(new St({ metalness: 0.5, side: D })); put(new St({ metalness: 0.5, side: D }), q, true); put(new St({ flatShading: true })); put(new St({ flatShading: true, vertexColors: true }), q3); put(new St({ flatShading: true, vertexColors: true }), q3, true); put(new St({ flatShading: true, transparent: true, opacity: 0.9 })); put(new St({ transparent: true, opacity: 0.9 })); if (typeof crystalMat === 'function') { put(crystalMat(), q3); put(crystalMat(), q3, true); }
    for (const n of ['hatchet', 'spear']) try { g.add(Paint.thrown(n)); } catch (e) { }
    // the scream, the gravity ball and the shields of light are played once where nobody sees it
    const sc = fx.scene, ls = fx.list, o = new V3(0, 0, 0); fx.scene = g; fx.list = []; for (const f of [() => fx.howl(o, 0, 6, 90), () => fx.gravBall(o, o, 3, 0.1, 0.1)]) try { f(); } catch (e) { } fx.scene = sc; fx.list = ls;
    for (const k of ['makeShield', 'makeWhirl', 'makeIceBlock']) try { Fighter.prototype[k].call({ group: g, body: g, upper: g, mats: [], fxMats: [], team: 0 }); } catch (e) { }
    if (Guard.make) try { Guard.make({ group: g, body: g, upper: g, team: 0, wid: 'fire' }); } catch (e) { }
    return g;
  }
  // effects that paint a picture of their own (cracks, frost, rifts) or are made of many parts: each one is played once where nobody sees it, one a picture
  const P0 = () => G.player.pos.clone(), PLAYS = [
    () => FireShell.make(null),
    (x) => x.crack(P0(), 2, 0xffd36b, 1), (x) => x.quake(P0(), 3), (x) => x.crater(P0(), 3, 0.5), (x) => x.rocks(P0(), 0.4), (x) => x.meteor(P0(), 0.5, 1), (x) => x.whirl(G.player, 2, 0, 0.3, 1, 0xffffff, true), (x) => x.vortex(P0(), 3, 1), (x) => x.gravPop(P0(), 2), (x) => x.reap(G.player, fwd(0), 4),
    (x) => x.blizzard(P0(), 3, 1), (x) => x.zone(P0(), 3, 1, 0xff6a1a, 0.4), (x) => x.telegraph(P0(), 2, 1, 0xff6a1a), (x) => x.healPool(P0(), 3, 1), (x) => x.rift(P0(), 3, 1), (x) => x.iceCrust(P0(), 0), (x) => x.megaSpike(P0(), 0), (x) => x.hail(P0(), 0, 1), (x) => x.explosion(P0(), 2, 0xff6a1a), (x) => { for (const k of ['flame', 'frost', 'eye', 'shield', 'power']) x.sigil(G.player, 0xffffff, 0.5, k); },
    ...['fireball', 'orb', 'orbHeal', 'boltWound', 'boltTether', 'javelin', 'axe', 'axeBig', 'axeBleed', 'axeFlat', 'axeRot', 'bomb', 'trap'].map(model => (x) => x.scene.add(x.projMesh({ model, color: 0xffffff, color2: 0xffffff, scale: 1, radius: 0.3 })))];
  function play(fn) {
    const fx = G.fx, sc = fx.scene, ls = fx.list, g = new THREE.Group(), T = new Set(); fx.scene = g; fx.list = []; try { fn(fx); } catch (e) { } fx.scene = sc; fx.list = ls; if (!g.children.length) return;
    g.traverse(o => { o.visible = true; for (const m of [].concat(o.material || [])) { if (m.map && m.map.image) T.add(m.map); for (const k in m.uniforms || {}) { const v = m.uniforms[k].value; if (v && v.isTexture && v.image) T.add(v); } } }); for (const t of T) renderer.initTexture(t);
    g.scale.setScalar(0.001); g.traverse(o => { o.frustumCulled = false; }); scene.add(g); build(); const y = shade(g); tiny(); if (y) shown = g; else scene.remove(g); played.push(g);
  }
  const handed = new Set(), played = [], pieces = []; // (kept for good, so that what was built for them stays)
  // (its shadow is a look of its own, and is only built when it is really drawn: such a piece stays for one picture, far too small to see)
  let shown = null; const shade = (o) => { let y = false; o.traverse(m => { if (m.isMesh && m.material.isMeshStandardMaterial) m.castShadow = y = true; }); if (y) o.position.copy(G.player.pos).setY(G.player.pos.y + 1); return y; };
  const build = () => { Gfx.ready(() => renderer.compile(scene, camera)); keep(); };
  // The bars, numbers and glows on the screen are painted by the browser itself, and it too has to build each kind of glow, shade and picture the first time one shows up (the whole game stood still for 1/30 to 1/8 s).
  // So each kind is shown once in the countdown, far too faint to see.
  let hudDone = false; const screen = [];
  function hud() {
    if (hudDone || !$('hud') || !$('slot_q')) return; hudDone = true;
    const box = document.createElement('div'); box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:absolute;inset:0;opacity:.012;will-change:transform,opacity;pointer-events:none;overflow:hidden'; const row = (h) => `<div style="position:absolute;left:24px;top:24px;display:flex;flex-wrap:wrap;gap:12px;max-width:900px">${h}</div>`;
    const copy = (id, cls, all) => { const e = $(id); if (!e) return ''; const c = e.cloneNode(true); if (all) c.className = cls; else if (cls) c.classList.add(...cls.split(' ')); c.classList.remove('hidden'); c.style.display = ''; return c.outerHTML; };
    const icons = typeof FX === 'undefined' ? [] : Object.values(FX), fx = (size, l) => `<div class="fxrow ${size}">${l.map(x => `<div class="fx ${x.bad ? 'bad' : 'good'}"><span class="fxi">${x.icon}</span><span class="fxv">12%</span><span class="fxt">4</span><i style="width:60%"></i></div>`).join('')}</div>`;
    const foe = G.fighters.find(f => f !== G.player && $('pl_' + f.id)), plate = (cls) => foe ? copy('pl_' + foe.id, cls).replace('class="plate', 'style="left:300px;top:200px" class="plate') : '';
    const kits = () => { const l = []; for (const w of G.player.wids) for (const k of ['q', 'r', 'f']) { const a = G.player.kit[w][k]; if (!a) continue; l.push(a.icon); if (a.follow && a.follow.icon) l.push(a.follow.icon); } return l; };
    // (a small change in the middle of a finished picture is painted in another way than a new one: so a little of each is changed once)
    const touch = () => { const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), l = []; while (w.nextNode()) if (w.currentNode.data.trim()) l.push(w.currentNode); l.forEach((t, i) => { if (i % 2) t.data = t.data.slice(0, -1) + '8'; }); box.querySelectorAll('svg, img').forEach((e, i) => { if (i % 2) e.replaceWith(e.cloneNode(true)); }); box.querySelectorAll('.sCd').forEach(e => { e.style.height = '30%'; }); box.querySelectorAll('.fx i').forEach(e => { e.style.width = '41%'; }); };
    const sets = [
      () => row(['mine', 'crit', 'taken', 'other', 'dodge', 'blocked', 'heal', 'burn', 'bleed', 'grit', 'stag', 'stun', 'air', 'root', 'slow'].map(c => `<div class="nums" style="position:static;width:auto;height:auto"><div class="float ${c}">0123456789</div></div>`).join('')),
      () => row(['mine', 'grit'].map(c => `<div class="nums" style="position:static;width:auto;height:auto"><div class="float ${c}" style="opacity:.5">STAGGERED</div></div>`).join('')) + plate('struck') + plate('grit targeted'), () => plate('reel targeted') + plate('struck grit'),
      () => row(['cool', 'queued', 'aim', 'loaded', 'drinking'].map(c => { const t = document.createElement('div'); t.innerHTML = copy('slot_q', c); const s = t.firstChild; s.classList.remove('ready'); s.querySelector('.sCd').style.height = '50%'; s.querySelector('.sCdT').textContent = '12'; return t.innerHTML; }).join('')),
      () => row(['nomana', 'ready', 'follow', 'empty', 'cool nomana'].map(c => copy('slot_q', c)).join('')), () => row(fx('big', icons.slice(0, 14)) + fx('small', icons.slice(0, 14))), () => row(fx('big', icons.slice(14)) + fx('small', icons.slice(14))),
      () => copy('hitmark', 'on', 1) + copy('cross', 'hit') + copy('guardmark', 'on'), () => copy('hitmark', 'on far big crit', 1) + copy('cross', 'blocked') + copy('guardmark', 'on low hit'), () => copy('hitmark', 'on shield', 1) + copy('hitmark', 'on kill', 1) + copy('cross', 'ads steady'),
      () => row(['queued', 'follow', 'aim', 'loaded'].map(c => { const t = document.createElement('div'); t.innerHTML = copy('slot_q', c + ' ready'); return t.innerHTML; }).join('')), () => { const t = document.createElement('div'); t.innerHTML = copy('altRow'); t.querySelectorAll('.aS').forEach((e, i) => { if (i < 2) { e.classList.add('cool'); e.lastChild.textContent = '7'; } }); return row(t.innerHTML + '<div id="weapName">' + $('weapName').innerHTML + '</div>'); },
      () => { const t = document.createElement('div'); t.innerHTML = plate('struck reel targeted') + plate('grit reel'); t.querySelectorAll('.plate').forEach((e, i) => { e.style.transform = `translate(${200 + i * 260}px, 240px) scale(${i ? 0.83 : 1.27})`; const st = e.querySelector('.plSt'); if (st) st.innerHTML = fx('small', icons.slice(0, 3)); e.querySelectorAll('.plPots i').forEach((x, k) => x.classList.toggle('used', k > 0)); }); return t.innerHTML; },
      () => ['mine', 'crit', 'taken'].map((c, i) => `<div class="nums${i > 1 ? ' me' : ''}" style="transform:translate(${300 + i * 200}px, 300px) scale(${[0.85, 1.1, 1.37][i]})"><div class="float ${c}">1234567890</div><div class="float ${c}" style="opacity:.4">1234567890</div></div>`).join(''),
      () => row(Object.keys(WEAPONS).map(w => wIc(w) + `<span class="plIcon">${wIc(w)}${wIc(w, 'sm')}</span><div class="fc" style="--t:#59f;--hp:70%"><span>${wIc(w)}</span></div>`).join('')), () => row('<div class="tgw">' + Object.keys(WEAPONS).map((w, i) => `<span class="${i % 2 ? 'on' : ''}">${wIc(w)}</span>`).join('') + '</div>' + Object.keys(WEAPONS).map(w => `<div class="tm" style="width:90px"><span class="tmIcon">${wIc(w)}</span></div>`).join('')),
      () => row(kits().map((ic, i) => `<div class="slot ${['ready', 'cool', 'follow ready'][i % 3]}"><div class="sIcon">${ic}</div><div class="sKey">Q</div><div class="sCd" style="height:40%"></div><div class="sCdT">${i % 3 === 1 ? 8 : ''}</div></div>`).join('')), () => row(kits().map((ic, i) => `<div class="aS${i % 2 ? ' cool' : ''}">${ic}<b>${i % 2 ? 6 : ''}</b></div>`).join('')),
      () => copy('hurt', 'on'), () => { if (!G.bloodDone) { G.bloodDone = true; paintBlood(); } return copy('hurt', 'on') + '<div data-blood style="position:absolute;inset:0"></div>'; }, () => row(`<div style="width:300px">${copy('hpBar', 'bleeds')}${copy('mpBar', 'fills')}${copy('stBar').replace('id="stFill"', 'id="stFill" class="spent"')}</div>`),
      () => row('<div id="potRow" style="position:static">' + ['', 'used', 'drinking'].map(c => `<div class="pb ${c}"></div>`).join('') + '</div><div id="potRow" class="cd" style="position:static"><div class="pb"></div></div><div class="feedItem">Player</div>') + '<div style="position:absolute;left:500px;top:300px">' + copy('mateMsg', 'on', 1).replace('></div>', '>Player is down</div>') + '</div>',
      () => { const p = WeaponPics.get(G.player); return `<div id="swapPop" class="on" style="position:absolute;left:300px;top:300px">${p ? `<img src="${p}" alt="">` : ''}<span class="spNm">Sword</span></div>`; }, () => copy('center', 'show').replace('id="bigMsg"', 'id="bigMsg" class="win"') + copy('tgt', ''),
      () => row('<div class="faces" style="--n:3"><div class="fc me" style="--t:#59f"><span></span></div><div class="fc" style="--t:#f55;--hp:60%"><span></span></div><div class="fc dead"><span></span></div></div><div class="iceBar" style="position:relative"><i style="width:60%"></i><b>900 / 1500</b></div>') + copy('charge') + copy('reload')];
    const out = []; for (const f of sets) out.push(() => { let h = ''; try { h = f(); } catch (e) { } box.innerHTML = h; const b = box.querySelector('[data-blood]'); if (b) { const c = $('blood').cloneNode(); c.classList.add('on'); c.getContext('2d').drawImage($('blood'), 0, 0); b.appendChild(c); } if (!box.parentNode) $('hud').appendChild(box); }, null, touch, null);
    out.push(() => box.remove()); screen.push(...out); // (its own line, one a picture beside the other one)
  }
  // everything the fighters wear and carry: the pictures on the card, and how they look see-through
  const wear = (f, any) => { if (!any && !G.fighters.includes(f)) return; const T = new Set(); f.group.traverse(o => { for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap']) if (m[k] && m[k].image) T.add(m[k]); const u = o.material && o.material.userData && o.material.userData.real; if (u && u.uK.value.image) T.add(u.uK.value); }); for (const t of T) renderer.initTexture(t); if (typeof Stow !== 'undefined') Stow.ahead(f); };
  // Some of a look is only built when it is really drawn. So everybody is drawn once with all they have: both bodies (the plain one for far away was built the first time somebody ran off: 1/6 s), the weapon that is put away,
  // gauntlets and shield, solid and see-through. Not on the screen, but into a picture of 8 x 8 dots nobody sees.
  let spot = null; const tiny = () => Gfx.ready(() => { spot = spot || new THREE.WebGLRenderTarget(8, 8); const R = renderer, t = R.getRenderTarget(); R.setRenderTarget(spot); try { R.render(scene, camera); } finally { R.setRenderTarget(t); R.shadowMap.needsUpdate = true; } });
  const all = (f, see) => {
    if (!G.fighters.includes(f) || f.dropped || (see && (!f.alive || (f._op !== undefined && f._op !== 1)))) return; const back = [], was = f._op, set = (o, k, v) => { if (o[k] !== v) { const w = o[k]; back.push(() => { o[k] = w; }); o[k] = v; } };
    if (see) f.setOpacity(0.99); f.group.traverse(o => { set(o, 'visible', true); if (o.isMesh || o.isSprite) { set(o, 'frustumCulled', false); set(o.layers, 'mask', 1); } }); try { tiny(); } finally { back.reverse().forEach(x => x()); if (see) { f.setOpacity(1); f._op = was; } } keep();
  };
  let held = 0;
  function start() { held = 0; // (the outfits may still be on their way: the fighters' own part is done again a little later)
    const round = () => { for (const f of G.fighters) if (!G.war || f.pos.distanceTo(G.player.pos) < 40) jobs.push(() => wear(f), () => all(f, true), () => all(f)); };
    jobs = [null, null, null, build]; hud(); if (!pieces.length || G.map !== at) { if (!pieces.length) pieces.push(...looks().children); at = G.map; for (const o of pieces) jobs.push(() => { scene.add(o); build(); const y = shade(o); tiny(); if (y) { shown = o; } else scene.remove(o); }); } if (!played.length) for (const fn of PLAYS) jobs.push(() => play(fn));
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
    if (!fresh.length) return; if (n > 1 && Net.active && !Net.isHost && G.state !== 'fight') start(); else for (const f of fresh) jobs.push(null, () => wear(f), null, () => all(f, true), () => all(f)); fresh.length = 0;
  }
  const fresh = [], draw = Gfx.render; Gfx.render = function () { if (G.state !== 'menu' && G.player) newcomers(); draw.call(this); next(); if (shown) { scene.remove(shown); shown = null; } if (jobs.length && (G.state === 'countdown' || G.practice || jobs.length < 60)) { const j = jobs.shift(); if (j) try { j(); } catch (e) { console.warn('warm', e); } } if (screen.length) { const j = screen.shift(); if (j) try { j(); } catch (e) { console.warn('warm', e); } } keep(); };
  const old = startMatch; startMatch = function () { const r = old.apply(this, arguments); for (const f of G.fighters) seen.add(f); start(); return r; };
  return { start, keep, soon, get left() { return Math.max(jobs.length, screen.length); }, get lines() { return [jobs.length, screen.length]; },
    // the countdown waits for it, until everything is ready but never longer than 5 s more, and only BEFORE the 3: once the numbers run it is 3, 2, 1, fight, a second each (user, 2026-12-27)
    wait(dt) { if (!this.left || G.stateT <= 3 || held > 5) return false; held += dt; return true; } };
})();
