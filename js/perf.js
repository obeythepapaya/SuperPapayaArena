'use strict';
// Graphics level, so the game also runs on slower computers. Auto starts at High and steps down by itself when the picture
// stutters in a fight. A step that does not help (the slow part is something else, or the screen itself is slow) is taken back.
const Perf = (() => {
  const LEVELS = [ // sharpness of the picture (share of the screen's own, at most `max` dots per pixel), size of the shadow map, shadows drawn every n-th picture,
    // and from how far (m) a fighter's belt bottles and thin dark outline are left out (they are small, but a big part of the work in the 10 v 10)
    { name: 'High', max: 2, share: 1, shadow: 2048, every: 1, pots: 9, line: 20 },
    { name: 'Medium', max: 1.25, share: 0.85, shadow: 1024, every: 2, pots: 5, line: 11 },
    { name: 'Low', max: 1, share: 0.65, shadow: 512, every: 3, pots: 0, line: 0 }
  ];
  const SLOW = 21, WINDOW = 2500; // ms a picture (under about 48 a second) over this long = too slow
  let mode = 'auto', level = 0, sun = null, n = 0, sum = 0, cnt = 0, before = 0, settled = false, skip = 0;
  const ratio = (l) => Math.min(window.devicePixelRatio || 1, LEVELS[l].max) * LEVELS[l].share;
  function apply() {
    if (!renderer) return; renderer.setPixelRatio(ratio(level)); renderer.shadowMap.autoUpdate = LEVELS[level].every === 1; renderer.shadowMap.needsUpdate = true; sun = null; skip = 500; sum = cnt = 0;
  }
  function shadows() { // (each map has its own sun)
    const s = G.map && G.map.sun; if (!s || s === sun) return; sun = s; const z = LEVELS[level].shadow;
    if (s.shadow.mapSize.x !== z) { s.shadow.mapSize.set(z, z); if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } } renderer.shadowMap.needsUpdate = true;
  }
  function detail() { // (by layer: who shows and hides these pieces for other reasons does not notice)
    const L = LEVELS[level], zoom = camera.fov / 70;
    for (const f of G.fighters) {
      const s = f._small || (f._small = (() => { const pots = [], line = []; for (const p of f.beltPots) p.traverse(o => { if (o.isMesh) pots.push(o); }); f.group.traverse(o => { if (o.userData.isOutline) line.push(o); }); return { pots, line, p: true, l: true }; })());
      const d = camera.position.distanceTo(f.pos) * zoom; Human.near(f, d < (level ? 9 : 16)); const p = d < L.pots, l = d < L.line;
      if (p !== s.p) { s.p = p; for (const o of s.pots) o.layers.mask = p ? 1 : 0; } if (l !== s.l) { s.l = l; for (const o of s.line) o.layers.mask = l ? 1 : 0; }
    }
  }
  function measure(ms) { // the time between two pictures
    if (mode !== 'auto' || settled || ms > 400) return; if (skip > 0) { skip -= ms; return; }
    sum += ms; cnt++; if (sum < WINDOW) return; const avg = sum / cnt; sum = cnt = 0;
    if (before && avg > before * 0.93) { level--; settled = true; before = 0; apply(); return; } // no better: back to the nicer picture
    before = 0; if (avg > SLOW && level < LEVELS.length - 1) { before = avg; level++; apply(); }
  }
  return {
    LEVELS, measure, detail, get mode() { return mode; }, get level() { return level; },
    set(m) { mode = ['auto', '0', '1', '2'].includes(String(m)) ? String(m) : 'auto'; level = mode === 'auto' ? 0 : +mode; before = 0; settled = false; apply(); },
    frame(ms) { shadows(); if (LEVELS[level].every > 1 && ++n % LEVELS[level].every === 0) renderer.shadowMap.needsUpdate = true; if (G.state === 'fight' && !document.hidden) measure(ms); }
  };
})();
