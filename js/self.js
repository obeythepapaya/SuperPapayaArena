'use strict';
// ================= make yourself (user, 2026-12-30: "allow customization for models adjust everything to allow the character to be made like you") =================
// Ten signs behind the look ("skin.body.tone.hair.mastery.self"): hairstyle, helmet off, and eight sliders from 0 to 8 (4 = as built). They travel with the look, so everybody sees you as you made yourself.
// The sliders stretch what is worn, whatever it is: arms, legs and head at their joints, the trunk in the shape itself. Armor, skirts and cloth follow by themselves. Only looks: how you are hit stays the same for everybody.
const Self = (() => {
  const PLAIN = '0044444444', PARTS = [['height', 'Height'], ['shoulder', 'Shoulders'], ['chest', 'Chest'], ['waist', 'Waist'], ['hip', 'Hips'], ['arm', 'Arms'], ['leg', 'Legs'], ['head', 'Head']], I = { style: 0, bare: 1, height: 2, shoulder: 3, chest: 4, waist: 5, hip: 6, arm: 7, leg: 8, head: 9 };
  const clean = (s) => (/^[0-9a-c][01][0-8]{8}$/.test(s || '') && s !== PLAIN ? s : ''), code = (l) => (l && l.cust) || PLAIN, get = (l, k) => parseInt(code(l)[I[k]], 13), off = (l, k) => get(l, k) - 4;
  const tall = (l) => 1 + off(l, 'height') * 0.0125, wide = (l) => off(l, 'shoulder') * 0.0055; // (feet and inches: the plain body is 5'9")
  const feet = (l) => { const n = Math.round(69 * tall(l)); return `${Math.floor(n / 12)}'${n % 12}"`; };
  // which hair is drawn on this head: only on a plain open one, not under a hood or a hat
  const style = (f, name) => { return Real.OPEN(name) ? get(f.look, 'style') : 0; }, bare = (f) => !!f.look && get(f.look, 'bare') === 1 && !(Real.hooded && Real.hooded(f));
  // ---- limbs and head: every bone keeps its place and its length and gets thicker or thinner around itself ----
  const sets = {}; function bones(l) {
    const k = code(l).slice(7); if (k === '444') return null; if (sets[k]) return sets[k]; const D = Human.D.bones, nB = D.length, inv = Human.inv, A = 1 + (+k[0] - 4) * 0.042, L = 1 + (+k[1] - 4) * 0.040, H = 1 + (+k[2] - 4) * 0.014, out = [];
    const add = (i, x, y, z) => { const m = inv[i], b = new THREE.Matrix4().copy(m).invert().multiply(new THREE.Matrix4().makeScale(x, y, z)).multiply(m); out.push([i, b]); };
    for (const s of ['L', 'R']) { if (A !== 1) { add(D.indexOf('uarm' + s), A, 1, A); add(D.indexOf('farm' + s), A, 1, A); } if (L !== 1) { add(D.indexOf('thigh' + s), L, 1, L); add(D.indexOf('shin' + s), L, 1, L); } } if (A !== 1) for (let i = 0; i < 4; i++) if (inv[nB + i]) add(nB + i, A, 1, A); if (H !== 1) add(D.indexOf('head'), H, H, H); return (sets[k] = out);
  }
  const M = new THREE.Matrix4(), turn = (skel) => { const f = skel.owner, B = f && f.look && f.look.cust ? bones(f.look) : null; if (B) for (const [i, b] of B) { M.fromArray(skel.boneMatrices, i * 16).multiply(b).toArray(skel.boneMatrices, i * 16); } };
  // ---- the trunk: shoulders, chest, waist and hips in the shape itself (one copy of the places for each build, the rest is shared) ----
  const AT = ['getX', 'getY', 'getZ', 'getW'], warped = new Map(), hump = (y, m, w) => Math.exp(-Math.pow((y - m) / w, 2)); let nT = -1;
  function warp(g, c) {
    const key = g.uuid + c, have = warped.get(key); if (have) return have; const [s, ch, wa, hi] = [...c].map(x => +x - 4), p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, a = new Float32Array(p.array.length), D = Human.D.bones, H = D.indexOf('hips'), C = D.indexOf('chest'), T0 = D.length + 4 + 13;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let k = 0, t = 0; for (let j = 0; j < 4; j++) { const b = si[AT[j]](i), w = sw[AT[j]](i); if (b === H || b === C || b === T0 - 1) k += w; else if (b >= T0) { k += w; t = 1; } else if (b >= D.length + 4) k += w * 0.5; }
      const low = y < 0.98 ? (t ? 1 : hump(y, 0.98, 0.16)) : hump(y, 0.98, 0.09), kx = 1 + k * (s * 0.020 * hump(y, 1.53, 0.09) + ch * 0.016 * hump(y, 1.41, 0.10) + wa * 0.036 * hump(y, 1.19, 0.095) + hi * 0.027 * low), kz = 1 + k * (ch * 0.036 * hump(y, 1.42, 0.10) + wa * 0.030 * hump(y, 1.19, 0.095) + hi * 0.024 * low); a[i * 3] = x * kx; a[i * 3 + 1] = y; a[i * 3 + 2] = z * kz; }
    const n = new THREE.BufferGeometry(); for (const q in g.attributes) n.setAttribute(q, q === 'position' ? new THREE.BufferAttribute(a, 3) : g.attributes[q]); n.setIndex(g.index); n.boundingSphere = g.boundingSphere; n.boundingBox = g.boundingBox; n.userData.keep = true; n.userData.from = g; warped.set(key, n); if (warped.size > 260) { const k0 = warped.keys().next().value; warped.delete(k0); } return n;
  }
  function fit(f) { // (a piece that has just come down the line gets it too)
    if (!f.skins || !f.look || (!f.look.cust && !f._fit)) return; const c = code(f.look).slice(3, 7), plain = c === '4444'; f._fit = !plain; if (nT < 0) nT = 0;
    for (const l of f.skins) for (const q of l) { const g = q.geometry; if (!g || !g.attributes.skinIndex || !g.attributes.position || g.attributes.position.count < 2) continue; const from = g.userData.from || g; if (g.userData.from && q.userData.fit === c) continue; if (plain) { if (g !== from) q.geometry = from; } else q.geometry = warp(from, c); q.userData.fit = c; }
  }
  function joints(f) { const x0 = Human.P.shX - Human.shIn(f) + wide(f.look); for (const [a, s] of [[f.armL, 1], [f.armR, -1]]) if (a && a.userData.rest) { const d = s * x0 - a.userData.rest.x; a.userData.rest.x += d; a.position.x += d; } f.group.scale.setScalar(MODEL_S * Human.SIZE * tall(f.look)); }
  return { PLAIN, PARTS, I, clean, get, tall, wide, feet, style, bare, turn, fit, joints, code };
})();
{
  // names of the heads: with the helmet off, the plain open head of this body
  const nm = Real.names; Real.names = (f) => { const l = nm(f); if (!f.look || !Self.bare(f) || !l.every(n => n[0] !== 's' || (typeof Plate !== 'undefined' && Plate.has(n)))) return l; return [...l.filter(n => n[0] !== 'h'), Hair.base(f.look.body === 1)]; };
  const an = Fighter.prototype.animate; Fighter.prototype.animate = function (dt, ...z) { const r = an.call(this, dt, ...z); if (this.look && !this.beast) { if (!this._selfJ && this.armL) { this._selfJ = true; Self.joints(this); } Self.fit(this); if (this.hairM) Hair.step(this, dt); } return r; };
}
// ---------- on the page of looks ----------
const SelfUI = {
  html() { const l = Look.parse(Purse.look), st = Self.get(l, 'style'), sl = Self.PARTS.map(([k, n]) => `<label class="sfRow"><span>${n}</span><input type="range" min="0" max="8" step="1" value="${Self.get(l, k)}" data-self="${k}"><b>${k === 'height' ? Self.feet(l) : ''}</b></label>`).join('');
    return `<div class="lkRow"><span class="lbl">Style</span>${Hair.NAMES.map((n, i) => `<button class="lkOpt sm${st === i ? ' on' : ''}" data-hs="${i}">${n}</button>`).join('')}</div><div class="lkRow"><span class="lbl">Helmet</span><button class="lkOpt sm${Self.get(l, 'bare') ? '' : ' on'}" data-hb="0">On</button><button class="lkOpt sm${Self.get(l, 'bare') ? ' on' : ''}" data-hb="1">Off, show my face</button></div><details class="sfBox"${this.open ? ' open' : ''}><summary>Shape your body</summary><div class="sfGrid">${sl}</div><button class="btn sm" id="sfZero" type="button">Reset</button><small>Looks only: everybody is just as easy to hit.</small></details>`; },
  put(k, v) { const l = Look.parse(Purse.look), c = [...Self.code(l)]; c[Self.I[k]] = String(v); Purse.set('cust', Self.clean(c.join(''))); return Look.parse(Purse.look); },
  init() {
    const pg = $('pgLook'); pg.addEventListener('click', (e) => { const b = e.target.closest('[data-hs], [data-hb], #sfZero'); if (!b) return; Sfx.play('tick', 0.5); if (b.dataset.hs != null) { this.put('style', (+b.dataset.hs).toString(13)); if (+b.dataset.hs && !Self.get(Look.parse(Purse.look), 'bare')) this.put('bare', 1); } else if (b.dataset.hb != null) this.put('bare', b.dataset.hb); else { const l = Look.parse(Purse.look), c = Self.code(l).slice(0, 2) + '44444444'; Purse.set('cust', Self.clean(c)); } LookUI.redo(); });
    pg.addEventListener('input', (e) => { const k = e.target.dataset.self; if (!k) return; const l = this.put(k, e.target.value), f = LookUI.f; if (k === 'height') e.target.nextElementSibling.textContent = Self.feet(l); if (f) { f.look.cust = l.cust; Self.joints(f); Self.fit(f); } });
    pg.addEventListener('toggle', (e) => { if (e.target.classList && e.target.classList.contains('sfBox')) this.open = e.target.open; }, true);
  }, open: false
};
