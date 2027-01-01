'use strict';
// Graphics level, so the game also runs on slower computers. Auto starts at High and steps down by itself when the picture
// stutters in a fight. A step that does not help (the slow part is something else, or the screen itself is slow) is taken back.
const Perf = (() => {
  const REAL = typeof Gfx !== 'undefined' && Gfx.real;
  // (gfx.js) msaa = smooth edges, ao = looks around each dot for soft dark in corners, mirror = the polished floor, glow, sharp; most = at most this many million dots, so a 4K screen does not ask four times the work
  const LEVELS = [ // sharpness of the picture (share of the screen's own, at most `max` dots per pixel), size of the shadow map, shadows drawn every n-th picture,
    // and from how far (m) a fighter's belt bottles and thin dark outline are left out (they are small, but a big part of the work in the 10 v 10)
    { name: 'High', max: 2, share: 1, shadow: 2048, every: 1, pots: 9, line: REAL ? 0 : 20, msaa: 4, ao: 14, mirror: true, glow: true, sharp: 0.12, most: 3.8 },
    { name: 'Medium', max: 1.25, share: 0.85, shadow: 1024, every: 2, pots: 5, line: REAL ? 0 : 11, msaa: 4, ao: 8, mirror: false, glow: true, sharp: 0.25, most: 2.1 },
    { name: 'Low', max: 1, share: 0.65, shadow: 512, every: 3, pots: 0, line: 0, msaa: 0, ao: 0, mirror: false, glow: false, sharp: 0.25, most: 1 },
    { name: 'Ultra', max: 2, share: 1, shadow: 4096, every: 1, pots: 14, line: REAL ? 0 : 20, msaa: 4, ao: 24, mirror: true, glow: true, sharp: 0.1, most: 15 }
  ];
  const SLOW = 21, WINDOW = 2500; // ms a picture (under about 48 a second) over this long = too slow
  let mode = 'auto', level = 0, sun = null, n = 0, sum = 0, cnt = 0, before = 0, settled = false, skip = 0, stuck = 0; const first = () => (window.gpuKind === 'soft' ? 2 : window.gpuKind === 'small' ? 1 : 0); // (without a graphics card straight on Low, with the one built into the processor on Medium: gpucheck.js)
  level = first();
  const ratio = (l) => Math.min(Math.min(window.devicePixelRatio || 1, LEVELS[l].max) * LEVELS[l].share, Math.sqrt(LEVELS[l].most * 1e6 / Math.max(1, innerWidth * innerHeight)));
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
      if (f.bear) continue;
      const s = f._small || (f._small = (() => { const pots = [], line = []; for (const p of f.beltPots) p.traverse(o => { if (o.isMesh) pots.push(o); }); f.group.traverse(o => { if (o.userData.isOutline) line.push(o); }); return { pots, line, p: true, l: true }; })());
      const d = camera.position.distanceTo(f.pos) * zoom; const low = level === 1 || level === 2; Human.near(f, d < (G.war ? (low ? 6 : 10) : low ? 9 : 16)); const sh = !G.war || d < (low ? 14 : 30), p = d < L.pots, l = d < L.line;
      if (p !== s.p) { s.p = p; for (const o of s.pots) o.layers.mask = p ? 1 : 0; } if (l !== s.l) { s.l = l; for (const o of s.line) o.layers.mask = l ? 1 : 0; }
      if (sh !== (f._shad ?? true)) { f._shad = sh; for (const l2 of f.skins || []) for (const m of l2) m.castShadow = sh; if (f.cape) f.cape.castShadow = sh; } // (in a war only who is near throws a shadow)
    }
  }
  function measure(ms) { // the time between two pictures
    if (mode === 'auto' && ms > 400 && ms < 20000) { if (++stuck >= 3 && level < 2) { stuck = 0; level = 2; settled = true; before = 0; apply(); } return; } stuck = 0; /* (it nearly stands still: straight down to Low. Such long pictures used to be left out, so on a computer where nothing moved any more it never stepped down. user, 2026-12-29: "hes saying hes basically frozen") */ if (mode !== 'auto' || settled || ms > 400) return; if (skip > 0) { skip -= ms; return; }
    sum += ms; cnt++; if (sum < WINDOW) return; const avg = sum / cnt; sum = cnt = 0;
    if (before && avg > before * 0.93) { level--; settled = true; before = 0; apply(); return; } // no better: back to the nicer picture
    before = 0; if (avg > SLOW && level < 2) { before = avg; level++; apply(); }
  }
  // How fast the screen is: the quickest average of 24 pictures in a row so far (a 144 Hz screen: 6.9 ms). On such a screen a picture has half the time, and in a fight with many fighters it does not need all of the work 144 times a second:
  // shadows then come every second picture, and whoever is not near takes a new pose 72 or 36 times a second and glides in between (below). A 60 Hz screen gets what it always got. (user, 2026-12-27: "lots of games and see when stutters pop up": ten against ten took 9 ms a picture)
  let quick = 99, qs = 0, qn = 0; const tempo = (ms) => { if (!(ms > 2 && ms < 60)) { qs = qn = 0; return; } qs += ms; if (++qn >= 24) { quick = Math.min(quick, qs / qn); qs = qn = 0; } };
  const fast = () => quick < 10.5 && G.fighters.length > 2;
  addEventListener('resize', () => { if (renderer) renderer.setPixelRatio(ratio(level)); });
  return {
    LEVELS, measure, detail, get fast() { return fast(); }, get beat() { return n; }, set quick(v) { quick = v; }, get quick() { return quick; }, get mode() { return mode; }, get level() { return level; },
    set(m) { mode = ['auto', '0', '1', '2', '3'].includes(String(m)) ? String(m) : 'auto'; level = mode === 'auto' ? first() : +mode; before = 0; settled = false; apply(); },
    frame(ms) { shadows(); tempo(ms); const e = Math.max(LEVELS[level].every, fast() ? 2 : 1), S = renderer.shadowMap; if (S.autoUpdate !== (e === 1)) S.autoUpdate = e === 1; if (++n % e === 0) S.needsUpdate = true; if (G.state === 'fight' && !document.hidden) measure(ms); }
  };
})();

// ---------- the big war: whoever is far away takes up a new pose only every few pictures (and still glides along smoothly in between). Duels and arenas always move in full. ----------
{
  const old = Fighter.prototype.animate, V = new THREE.Vector3(), F = new THREE.Vector3();
  const every = (f) => { // how many pictures one pose lasts
    if (!G.war || f.isPlayer || f === G.camSubject || f._roll || !f.group.visible) return 1; V.copy(f.pos).sub(camera.position); const d = V.length() * camera.fov / 70, low = Perf.level === 1 || Perf.level === 2 ? 1 : 0;
    camera.getWorldDirection(F); const seen = d < 6 || V.dot(F) > d * 0.35; if (Perf.fast) { if (d < 4.5 && seen) return 1; if (d < 13) return 2; return Math.min(f.act ? 5 : 10, (seen ? 0 : 5) + (d < 24 ? 4 : d < 42 ? 6 : 8) + low); } if (d < 13) return seen ? 1 : 2; return Math.min(f.act ? 3 : 6, (seen ? 0 : 3) + (d < 24 ? 2 : d < 42 ? 3 : 4) + low);
  };
  Fighter.prototype.animate = function (dt) {
    const n = every(this); this._lazyT = (this._lazyT || 0) + dt; this._lazyN = (this._lazyN || 0) + 1;
    // (on a fast screen they take turns, or every second picture would do the work for all of them)
    if (n > 1 && (Perf.fast ? (Perf.beat + this.id) % n !== 0 : this._lazyN < n) && this._lazyT < 0.12 && this._prev) { const g = this.group; g.position.copy(this.pos); if (this.seenYaw != null) g.rotation.y = this.seenYaw += clamp(wrapAngle(this.yaw - this.seenYaw), -9 * dt, 9 * dt); return; }
    const t = Math.min(0.12, this._lazyT); this._lazyT = 0; this._lazyN = 0; return old.call(this, n > 1 ? t : dt);
  };
}
