'use strict';
// ================= the picture, as you like it (user, 2026-12-31: "add more graphic settings that many games use that really amplify immersion, colors, darkness, shading, whatever ... Make it look really immersive") =================
// Every value here changes only how the finished picture is developed (gfx.js), never the fight. Ready-made looks, and a slider for everything in them. Kept in this browser; the preview is the game itself.
//   dark  shadows go deeper, lights stay   shade  soft dark in corners and where things touch   contact  short shadows of things on each other   clear  the grain of stone and steel stands out   adapt  the eyes get used to light and dark
//   beams, fog, glow, mirror  times what the place has   tone  shadows and lights each get a color of their own (cool, hot)   far  what is far away goes soft   move  turning fast blurs the far background   edge  a slight light round the fighters
const Picture = (() => {
  const KEY = 'papaya.picture', BASE = { bri: 1, dark: 0, con: 1, sat: 1, warm: 0, tone: 0, shade: 1, contact: 0, clear: 0, sharp: 0.35, glow: 1, beams: 1, fog: 1, mirror: 1, adapt: 0, far: 0, move: 0, grain: 0, lens: 0, vig: 1, edge: 1, wear: 0.6, skin: 0.4, shine: 0.5 };
  const LOOKS = {
    deep: ['Immersive', { dark: 0.42, con: 1.12, sat: 1.06, tone: 0.40, shade: 1.45, contact: 0.8, clear: 0.42, glow: 1.15, beams: 1.55, fog: 1.12, adapt: 0.5, grain: 0.10, vig: 1.12, edge: 1.1 }],
    plain: ['Natural', {}],
    film: ['Cinema', { dark: 0.50, con: 1.25, sat: 0.94, warm: 0.10, tone: 1.0, shade: 1.5, contact: 0.85, clear: 0.30, glow: 1.4, beams: 1.8, fog: 1.25, adapt: 0.6, far: 0.45, grain: 0.35, lens: 0.35, vig: 1.5, edge: 1.6 }],
    grim: ['Dark fantasy', { bri: 1.02, dark: 0.72, con: 1.2, sat: 0.74, warm: -0.18, tone: 0.55, shade: 1.8, contact: 1, clear: 0.55, glow: 1.2, beams: 1.9, fog: 1.5, adapt: 0.6, grain: 0.22, vig: 1.7, edge: 2.1 }],
    anime: ['Anime', { bri: 1.08, dark: 0.12, con: 1.3, sat: 1.42, warm: 0.05, tone: 0.30, shade: 1.0, contact: 0.5, clear: 0.15, sharp: 1.4, glow: 1.8, beams: 1.7, fog: 0.8, adapt: 0.2, vig: 0.7, edge: 2.3 }],
    clean: ['Clear view (competitive)', { bri: 1.12, con: 0.9, sat: 1.05, shade: 0.8, contact: 0.3, clear: 0.2, sharp: 1.5, glow: 0.5, beams: 0.25, fog: 0.2, mirror: 0.6, vig: 0, edge: 2.4 }]
  };
  // name, lowest, highest, what it does; the headings they stand under
  const ROWS = [['Light and dark'], ['bri', 'Brightness', 0.7, 1.4, ''], ['dark', 'Deep shadows', 0, 1, 'Dark corners get really dark, light stays light'], ['con', 'Contrast', 0.5, 1.8, ''], ['adapt', 'Eyes adjust to light', 0, 1, 'Look into the fire and it dims, look into the dark and it opens up'],
    ['Colors'], ['sat', 'Color strength', 0, 1.8, ''], ['warm', 'Cold / warm', -1, 1, ''], ['tone', 'Film colors', 0, 1.5, 'Cool shadows, warm lights'],
    ['Shading'], ['shade', 'Soft shading', 0, 2, 'Dark where things touch'], ['contact', 'Contact shadows', 0, 1, 'Small shadows of armor, stones and feet (High and Ultra)'], ['wear', 'Worn armor and weapons', 0, 1.4, 'Scratches, tarnish and dirt; 0% = as new'], ['shine', 'Shine of the armor', 0, 1, 'How much steel and gold catch the light'], ['skin', 'Skin detail', 0, 1, 'Pores, freckles and small folds in the faces'], ['clear', 'Surface detail', 0, 1, 'Stone, steel and cloth stand out'], ['sharp', 'Sharpness', -3, 3, 'Below zero the picture is softened'], ['edge', 'Light round the fighters', 0, 3, 'Helps you see everybody in the dark'],
    ['Air and light'], ['beams', 'Light beams', 0, 3, 'High and Ultra'], ['fog', 'Haze in the distance', 0, 2.5, ''], ['glow', 'Glow of fire and magic', 0, 2.5, ''], ['mirror', 'Reflections on the floor', 0, 2, 'High and Ultra'],
    ['Camera'], ['far', 'Soft background', 0, 1, 'What is far away blurs a little'], ['move', 'Motion blur', 0, 1, 'Only the background, only when you turn fast'], ['vig', 'Darker edges', 0, 2.5, ''], ['grain', 'Film grain', 0, 1, ''], ['lens', 'Lens color at the edges', 0, 1, '']];
  const full = (o) => ({ ...BASE, ...o }), lim = {}; for (const r of ROWS) if (r.length > 1) lim[r[0]] = [r[2], r[3]];
  let look = 'deep', v = full(LOOKS.deep[1]);
  const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') { if (LOOKS[s.look] || s.look === 'own') look = s.look; v = full(look === 'own' ? {} : LOOKS[look][1]); if (look === 'own' && s.v) for (const k in lim) if (Number.isFinite(s.v[k])) v[k] = clamp(s.v[k], ...lim[k]); } } catch (e) { } const q = new URLSearchParams(location.search).get('look'); if (LOOKS[q]) { look = q; v = full(LOOKS[q][1]); } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(look === 'own' ? { look, v } : { look })); } catch (e) { } };
  // one switch for a soft picture (user, 2026-12-31, from five pictures of the arena: "give me that 68% softness as a setting enabler in the game"): measured 68% of the sharpness of the plain look. It lies over whatever look is picked and touches nothing else
  const SOFT = { sharp: -3, clear: 0 }; let soft = false; try { soft = localStorage.getItem(KEY + '.soft') === '1'; } catch (e) { }
  const now1 = (k) => (soft ? SOFT[k] : v[k]);
  load();
  // ---- into the film of the place (gfx.js asks once a picture) ----
  function film(F, L) { F.haze *= v.fog; F.vig *= v.vig; if (v.vig > 1 && F.vig < 0.35) F.vig = 0.35 * (v.vig - 1) + F.vig; F.glow *= v.glow; F.ao *= v.shade; if (F.rays) F.rays *= v.beams; if (F.mirror) F.mirror *= v.mirror; F.sat *= v.sat; F.con = F.con * v.con + (v.con - 1) * 0.35; F.sharp = (L.sharp || 0) * now1('sharp') + Math.max(0, now1('sharp') - 1) * 0.08; Paint.RIM.value = v.edge; Weather.U.uWk.value = v.wear; Weather.U.uShn.value = v.shine; if (typeof Real !== 'undefined' && Real.PORE) Real.PORE.value = v.skin; return F; }
  const prev = { m: new THREE.Matrix4(), ok: false, t: 0 }, now = new THREE.Matrix4(), tint = [new THREE.Vector3(), new THREE.Vector3()];
  // what the last step needs to know
  function grade(E, L, F) {
    const rich = L.glow, w = v.warm; E.uDk.value = v.dark; E.uCla.value = rich ? now1('clear') : 0; E.uGm.value = v.bri; E.uWb.value.set(1 + 0.16 * w, 1 + 0.015 * w, 1 - 0.20 * w); const t = F.tone || [[-0.020, 0.002, 0.034], [0.040, 0.012, -0.032]]; E.uShT.value.copy(tint[0].set(...t[0])).multiplyScalar(v.tone); E.uHiT.value.copy(tint[1].set(...t[1])).multiplyScalar(v.tone);
    E.uAd.value = rich ? v.adapt : 0; E.uDf.value = rich ? v.far : 0; E.uGr.value = v.grain; E.uCa.value = v.lens; E.uSeed.value = (performance.now() * 0.001 % 61) * 7.13;
    // turning: where every spot of the background was a sixtieth of a second ago
    now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const t1 = performance.now(), dt = Math.max(1, t1 - prev.t); E.uMb.value = v.move > 0 && prev.ok && dt < 60 && rich ? v.move * 0.55 * Math.min(2.5, 16.7 / dt) : 0; E.uPv.value.copy(prev.m); prev.m.copy(now); prev.ok = true; prev.t = t1;
  }
  return { LOOKS, ROWS, film, grade, get look() { return look; }, get v() { return v; }, get softOn() { return soft; }, setSoft(x) { soft = !!x; try { localStorage.setItem(KEY + '.soft', soft ? '1' : '0'); } catch (e) { } }, get soft() { return v.clear > 0 || v.far > 0 || v.adapt > 0; }, get contact() { return v.contact; },
    pick(l) { if (!LOOKS[l]) return; look = l; v = full(LOOKS[l][1]); save(); }, set(k, x) { if (!(k in lim) || !Number.isFinite(x)) return; v = { ...v, [k]: clamp(x, ...lim[k]) }; look = 'own'; save(); },
    page(O) { const pc = (x) => Math.round(x * 100) + '%'; return `<div class="oRow oLooks"><div><b>Look</b><small>Pick one, then change what you like</small></div><div class="oV">${O.pick('pic_look', Object.entries(LOOKS).map(([k, l]) => [k, l[0]]).concat(look === 'own' ? [['own', 'My own']] : []), look)}</div></div>` + O.row('Soft picture', O.pick('pic_soft', [['true', 'On'], ['false', 'Off']], String(soft)), 'Takes the sharpness down to 68%, in every look') + ROWS.map(r => r.length === 1 ? `<h3 class="oH">${r[0]}</h3>` : O.row(r[1], O.range('pic_' + r[0], r[2], r[3], 0.05, v[r[0]], pc), r[4])).join(''); } };
})();
