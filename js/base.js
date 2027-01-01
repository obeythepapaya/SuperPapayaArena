'use strict';
// ================= the two base bodies (user, 2026-12-31: "i need the model to be set in stone ... female with sports bra and male with underwear so i can see it bare in practice mode. disable all the skins and stuff now") =================
// One woman and one man, everything else (armor, skins, capes, straps, potions on the belt, the weapon on the back) is switched off while `on` is true. Nothing of it is deleted: with `on: false` all of it is back.
// Every armor made from now on is fitted to exactly these two. Their underwear is in the team's color, so the sides can still be told apart.
const BaseBody = {
  on: true, tpose: false, yaw: 0, show: /^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? ['moon', 'moonb', 'moonc', 'moond', 'moone', 'moonf'].flatMap(k => [k, k + '0']) : [] /* (on this computer only, until the owner lets them out) */,
  // man = 2 (the lean, athletic build), woman = 1
  wear(f) {
    const fem = f.look.body === 1 ? 1 : 2, she = fem === 1, hd = (v) => v.part.hand || 0, arm = (v) => (v.part.uarm || 0) + (v.part.farm || 0) + hd(v), up = (v) => Human.rise(v, she), P = (n, fld, off) => Human.piece('base_' + n + fem, [[fld, off, Human.flat(1)]], fem);
    f.skins = f.skins || [[], []]; f._near = undefined; f.tailed = false; const hang = (geos, m) => [0, 1].map(i => { const q = new THREE.SkinnedMesh(geos[i], m); q.castShadow = q.receiveShadow = true; q.bind(f.skel, new THREE.Matrix4()); q.layers.mask = i ? 0 : 1; f.group.add(q); f.skins[i].push(q); return q; });
    Plate.base(f, fem, Hair.base(she), 'basebody', null, null);
    // the skin under the shorts has the color of the cloth: whatever moves there, no skin is ever seen (user, 2026-12-31, twice: "mans crotch ... seeing skin")
    { const lo = (she ? 0.856 : 0.775) + 0.014, hi = (she ? 1.092 : 1.078) - 0.016, tc = Real.wool(TEAM_COLORS[f.team]).clone().multiplyScalar(0.30), done = new Set(); for (const l of f.skins) for (const q of l) { const m = q.material; if (!m || done.has(m)) continue; done.add(m); const c0 = m.onBeforeCompile, k0 = m.customProgramCacheKey; m.onBeforeCompile = function (sh, r) { if (c0) c0.call(this, sh, r); sh.uniforms.uUnder = { value: tc }; sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vUn;\nvoid main() {\n vUn = position;'); sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vUn;\nuniform vec3 uUnder;\nvoid main() {').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n { float un = step(${lo.toFixed(4)}, vUn.y) * step(vUn.y, ${hi.toFixed(4)}) * step(abs(vUn.x), 0.24); diffuseColor.rgb = mix(diffuseColor.rgb, uUnder, un); roughnessFactor = mix(roughnessFactor, 0.9, un); }`); }; m.customProgramCacheKey = function () { return (k0 ? k0.call(this) : '') + 'under' + fem; }; m.needsUpdate = true; } }
    const cloth = Plate.stuff(f, Real.wool(TEAM_COLORS[f.team]).clone().multiplyScalar(0.42), 2, 7, 0.9), x = (v) => Math.abs(v.r[0]), y = (v) => v.r[1] + up(v), Y = (v) => (she ? (v._y ?? (v._y = (([a, b, c]) => b + 0.012 * clamp((c + 0.05) / 0.16, 0, 1))(Human.at(v, 1)))) : v.r[1]), top = she ? 1.092 : 1.078, front = (v) => v.r[2] > 0;
    // the shorts: from the waistband to the middle of the thigh; one smooth surface at the front
    const smooth = (v) => (she ? 0.0050 : 0.0075) + 0.012 * Math.exp(-Math.pow((v.r[1] - 0.945) / 0.055, 2)) * clamp(1 - x(v) / 0.085, 0, 1);
    { const f0 = cloth.onBeforeCompile; cloth.onBeforeCompile = (s, r) => { f0.call(cloth, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n { float by = vOb.y${she ? ' + 0.012 * clamp((vOb.z + 0.05) / 0.16, 0.0, 1.0)' : ''} - ${(top - 0.034).toFixed(4)} - ${she ? '0.018' : '0.008'} * smoothstep(0.0, -0.09, vOb.z); float e = max(fwidth(by), 0.0006); diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.5 * smoothstep(0.006, 0.0, -by)), vec3(0.0085, 0.0088, 0.0105), smoothstep(-e, e, by)); }`); }; cloth.customProgramCacheKey = () => 'baseshorts' + fem; } // (the waistband is drawn on the shorts: as a layer of its own the cloth came through it when a leg swung back)
    hang(P('shorts', (v) => [top - Y(v), Y(v) - (she ? 0.856 : 0.775), 0.5 - arm(v)], smooth), cloth);
    if (!she) return;
    // the sports bra: a wide band under the bust, closed and high at the front, broad straps. Its edges are drawn point by point from the place on the body, so they are clean however coarse the mesh is
    const m = Plate.stuff(f, Real.wool(TEAM_COLORS[f.team]).clone().multiplyScalar(0.42), 2, 7, 0.9), first = m.onBeforeCompile; m.onBeforeCompile = (s, r) => {
      first.call(m, s, r); s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vBx;\nvoid main() {\n vBx = position;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vBx;
float braEdge(vec3 p) { float X = abs(p.x), top = mix(1.470, 1.512, smoothstep(-0.02, 0.05, p.z)) - p.y, st = X - 0.076, h = clamp(0.5 + 0.5 * (top - st) / 0.040, 0.0, 1.0), u = mix(st, top, h) + 0.040 * h * (1.0 - h); // (one round neckline)
 float side = 0.130 + 0.034 * smoothstep(1.590, 1.455, p.y) + 0.02 * smoothstep(1.43, 1.38, p.y) - X; return min(min(u, side), min(p.y - 1.262, 1.715 - p.y)); } // (one round armhole)
void main() { float bd = braEdge(vBx); if (bd < 0.0) discard;`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n diffuseColor.rgb *= vBx.y < 1.300 ? 0.16 : 1.0 - 0.55 * (1.0 - smoothstep(0.0035, 0.0055, bd));'); };
    m.customProgramCacheKey = () => 'basebra'; hang(P('bra', (v) => [1.72 - y(v), y(v) - 1.250, 0.96 - arm(v), 0.5 - (v.part.head || 0)], (v) => 0.0055 + 0.0035 * clamp((v.r[1] - 1.55) / 0.06, 0, 1)), m);
  },
  look(b) { const l = Look.parse(Purse.look); l.body = b; Purse.look = Look.text(l); try { Purse.save(); } catch (e) { } },
  // the neutral pose: arms straight out, legs straight; it stands still while you look around it with the mouse
  pose(f) {
    const z = (o) => o.rotation.set(0, 0, 0); f.group.rotation.set(0, this.yaw, 0); f.group.position.copy(f.pos); f.group.position.y += 0.012; if (f.blob) f.blob.visible = false; z(f.body); f.body.position.set(0, 0, 0); f.body.scale.setScalar(1); z(f.upper); z(f.head);
    for (const [l, s] of [[f.legL, 1], [f.legR, -1]]) { l.rotation.set(0, 0, 0.03 * s); z(l.userData.low); l.userData.foot.rotation.set(0, 0, -0.03 * s); }
    for (const [a, s] of [[f.armL, 1], [f.armR, -1]]) { a.position.copy(a.userData.rest); a.rotation.set(0, 0, Math.PI / 2 * s); z(a.userData.low); z(a.userData.hand); for (const t of a.userData.tw || []) z(t); }
    Guard.neck(f); f.hold.visible = false; if (f.blade) f.blade.visible = false; if (f.shield) f.shield.visible = false; f.group.updateMatrixWorld(true);
  },
  // in practice the two stand side by side in front of you, arms out
  two: [], n: 0, async put() {
    this.away(); if (!G.practice || !G.player) return; const me = this.n; try { await Promise.all([1, 0].map(b => Real.load(Hair.base(b === 1)))); } catch (e) { } if (me !== this.n || !G.practice || !G.player || G.state === 'menu') return; const p = G.player, d = fwd(p.yaw), r = new V3(-d.z, 0, d.x);
    for (const [body, side] of [[1, -1.15], [0, 1.15]]) { const f = new Fighter(0, G.playerWeapons.slice(), '', false, null, `std.${body}.0.${body ? 1 : 2}`); f.reset(p.pos.clone().addScaledVector(d, 3.4).addScaledVector(r, side), p.yaw + Math.PI); scene.add(f.group); if (f.ring) f.ring.visible = false; if (typeof Hair !== 'undefined' && Hair.flush) Hair.flush(); Human.near(f, true); this.two.push(f); }
  },
  away() { this.n++; for (const f of this.two) dropFighter(f); this.two = []; },
  hold(dt) { const y = this.yaw; for (const f of this.two) { f.pos.y = groundH(f.pos.x, f.pos.z); f.animate(dt); this.yaw = f.yaw; this.pose(f); f.group.visible = true; } this.yaw = y; },
  flip() { this.tpose = !this.tpose; const f = G.player; if (f) { this.yaw = f.yaw + Math.PI; if (!this.tpose) { if (f.blob) f.blob.visible = true; f.hold.visible = true; if (f.blade) f.blade.visible = true; if (f.shield) f.shield.visible = true; } } }
};
if (BaseBody.on && Real.on && Plate.on()) {
  const id = (f) => `s_base_${f.look.body === 1 ? 'f' : 'm'}`, w0 = Plate.wear, n0 = Real.names, s0 = Real.set, c0 = Real.capeOf, h0 = Real.hooded, p0 = Pieces.now, is = (f) => f && f.look && !f.beast && !f.boss && !BaseBody.show.includes(f.look.skin); // (show: armors that are already being fitted to these bodies)
  Plate.KIND.s_base_m = ['base', 2]; Plate.KIND.s_base_f = ['base', 1];
  Plate.wear = (f, name) => (/^s_base_/.test(name) ? BaseBody.wear(f) : w0(f, name)); Real.names = (f) => (is(f) ? [id(f), Hair.base(f.look.body === 1)] : n0(f)); Real.set = (f) => (is(f) ? id(f) : s0(f)); Real.capeOf = (f, c) => (is(f) ? null : c0(f, c)); Real.hooded = (f) => (is(f) ? false : h0(f)); Pieces.now = (f) => (is(f) ? null : p0(f));
  const an = Fighter.prototype.animate; Fighter.prototype.animate = function (dt) { an.call(this, dt); if (this.beast || this.boss) return; for (const b of this.beltPots) b.visible = false; if (this.hung) for (const h of this.hung) if (h[0]) h[0].visible = false; if (this.cape) this.cape.visible = false; if (this._stow) for (const k in this._stow) for (const p of this._stow[k].parts) p.visible = false; if (this === G.player && BaseBody.tpose && G.practice && this.alive) BaseBody.pose(this); };
  // both exactly as they are: no sliders for shoulders, chest or hips while the bodies are being set (the way the hair is worn stays)
  const bm = Fighter.prototype.buildModel; Fighter.prototype.buildModel = function () { if (is(this) && this.look.cust) this.look.cust = Self.clean(this.look.cust[0] + '1' + '44444444'); return bm.apply(this, arguments); };
  // (on this computer only: ?suit=moonb in the address puts that armor on the woman, to try it in a fight while the page with the skins is closed)
  if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) { const q = new URLSearchParams(location.search).get('suit'); if (q && BaseBody.show.includes(q)) Purse.look = `${q}.1.0.1`; }
  addEventListener('load', () => {
    const s1 = startMatch; startMatch = function () { s1(); BaseBody.put(); }; const m1 = toMenu; toMenu = function () { BaseBody.away(); m1.apply(this, arguments); }; const st = stepFrame; let l = 0; stepFrame = function (t) { if (BaseBody.two.length) { const dt = Math.min(0.05, Math.max(0, (t - l) / 1000)); l = t; BaseBody.hold(dt); } st(t); };
    if (/[?&]show=bodies/.test(location.search) && /^(127\.0\.0\.1|localhost)$/.test(location.hostname)) { const go = () => { if (typeof Warm !== 'undefined' && document.readyState !== 'complete') return setTimeout(go, 300); G.teamSize = 0; startMatch(); }; setTimeout(go, 1200); } // (the link that opens practice at once: this computer only)
    // the page with the skins only says why it is empty
    const n = document.createElement('div'); n.id = 'baseNote'; n.style.cssText = 'padding:14px;line-height:1.5'; n.textContent = 'Skins and armor are switched off while the two base bodies are being set. Practice and bots, then Esc: switch between woman and man, and the T-pose.'; $('lkBody').before(n); { const c = document.createElement('style'); c.textContent = '.sfGrid { display:none !important; }'; document.head.append(c); } for (const x of ['lkTabs', 'lkGrid', 'lkColor', 'lkPick', 'lkNote']) $(x).style.display = 'none';
    if (typeof QuickArm === 'undefined' || !QuickArm.on) return; const d0 = QuickArm.draw; QuickArm.draw = function () {
      d0.call(this); if (!this.can()) return; const box = $('qArm'), r = document.createElement('div'); r.innerHTML = `<button type="button" class="btn" id="bbMan">Body: ${Look.parse(Purse.look).body === 1 ? 'Woman' : 'Man'}</button> ${G.practice ? `<button type="button" class="btn" id="bbT">T-pose: ${BaseBody.tpose ? 'ON' : 'OFF'}</button>` : ''}`; box.append(r);
      $('bbMan').onclick = () => { BaseBody.look(Look.parse(Purse.look).body === 1 ? 0 : 1); this.arm(); this.draw(); }; if ($('bbT')) $('bbT').onclick = () => { BaseBody.flip(); this.draw(); };
    };
  });
}
