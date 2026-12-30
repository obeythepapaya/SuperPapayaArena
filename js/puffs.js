'use strict';
// Soft round lights (G.fx.puff) drawn all at once. In a wild 3v3 there are about 90 of them in every picture, and each was sent to the graphics card one by one: a quarter of all it had to draw (stress test, 2026-12-29).
// Everything that uses them goes on as before: a puff is still an object with its own place, size, color and strength. It is only not drawn by itself any more: before each picture all of them are gathered and drawn as one, one lot for each kind of light.
const Puffs = (() => {
  const MAX = 420, all = new Map(), lots = new Map(); let on = true;
  const seen = (m, key) => { const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { if (old) old(s); s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float iO; varying float vO;\nvoid main() { vO = iO;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vO;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= vO;'); }; m.customProgramCacheKey = () => key; m.userData.keep = true; return m; };
  const glow = (m) => m.onBeforeCompile === GLOW, fits = (m) => m.map && m.side === THREE.DoubleSide && !m.depthWrite && (glow(m) || m.onBeforeCompile === PLAIN);
  function lot(fx, o) {
    const m = o.material, k = `${m.map.id}|${glow(m) ? 1 : 0}|${o.renderOrder}|${m.depthTest ? 1 : 0}|${m.toneMapped ? 1 : 0}`; let L = lots.get(k); if (L) return L;
    const mt = fx.mat(0xffffff, 1, glow(m) ? undefined : false); mt.map = m.map; mt.color.setRGB(1, 1, 1); mt.depthTest = m.depthTest; mt.toneMapped = m.toneMapped; const g = new THREE.PlaneGeometry(2, 2), a = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iO', a); g.userData.keep = true;
    const q = new THREE.InstancedMesh(g, seen(mt, glow(m) ? 'puffglow' : 'puffplain'), MAX); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage); q.frustumCulled = false; q.count = 0; q.visible = false; q.renderOrder = o.renderOrder; q.userData.air = true; q.name = 'puffs';
    lots.set(k, L = { q, a, list: [] }); return L;
  }
  const puff0 = Effects.prototype.puff; Effects.prototype.puff = function (...z) { const m = puff0.apply(this, z); all.set(m, { fx: this, lost: 0, z: 0 }); return m; };
  const kill0 = Effects.prototype.kill; Effects.prototype.kill = function (e) { if (all.size) e.m.traverse(o => all.delete(o)); return kill0.call(this, e); }; // (over is over, also while nothing is drawn because the page is hidden)
  // is it in the picture at all? (it hangs on something that may be hidden, or that is no longer there)
  const shown = (o) => { let p = o; while (p) { if (!p.visible) return 1; if (p === scene) return 2; p = p.parent; } return 0; };
  function gather() {
    for (const L of lots.values()) L.list.length = 0; if (!all.size) return; const e = camera.matrixWorldInverse.elements;
    for (const [o, D] of all) {
      const s = shown(o), m = o.material; if (s === 0) { if (++D.lost > 200) { all.delete(o); o.layers.mask = 1; } continue; } D.lost = 0; // (gone for good: forgotten; should it ever come back it draws itself again)
      if (!fits(m)) { o.layers.mask = 1; continue; } o.layers.mask = 0; if (s === 1 || m.opacity < 0.003) continue; o.onBeforeRender(renderer, scene, camera, o.geometry, m, null); const w = o.matrixWorld.elements; if (Math.abs(w[0]) + Math.abs(w[1]) + Math.abs(w[2]) < 1e-5) continue;
      const L = lot(D.fx, o); o.zPuff = e[2] * w[12] + e[6] * w[13] + e[10] * w[14] + e[14]; L.list.push(o);
    }
    for (const L of lots.values()) { const l = L.list, q = L.q, M = q.instanceMatrix.array, K = q.instanceColor.array, O = L.a.array; if (q.parent !== scene) scene.add(q); l.sort((a, b) => a.zPuff - b.zPuff); /* (from far to near) */ const n = Math.min(l.length, MAX), from = l.length - n;
      for (let i = 0; i < n; i++) { const o = l[from + i], w = o.matrixWorld.elements, c = o.material.color, j = i * 16; for (let k = 0; k < 16; k++) M[j + k] = w[k]; K[i * 3] = c.r; K[i * 3 + 1] = c.g; K[i * 3 + 2] = c.b; O[i] = o.material.opacity; }
      q.count = n; q.visible = n > 0; if (n) for (const [a, z] of [[q.instanceMatrix, 16], [q.instanceColor, 3], [L.a, 1]]) { a.updateRange.offset = 0; a.updateRange.count = n * z; a.needsUpdate = true; } }
  }
  const draw = Gfx.render; Gfx.render = function () {
    if (!on || !all.size || typeof scene === 'undefined' || !scene) return draw.call(this);
    scene.updateMatrixWorld(); camera.updateMatrixWorld(); gather(); const was = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false; try { draw.call(this); } finally { scene.matrixWorldAutoUpdate = was; } // (the places are worked out once for the picture, here)
  };
  return { all, lots, get on() { return on; }, set on(v) { on = v; if (!v) { for (const o of all.keys()) o.layers.mask = 1; for (const L of lots.values()) L.q.visible = false; } } };
})();
