'use strict';
// ================= put your own armor together (user, 2026-12-30: "free customizable: one skin's leg and then another skin's chest plate", "a color wheel pops up, pick your color, change the brightness") =================
// Every set comes apart into four pieces: helmet, chest, arms (with the shoulders) and legs (belt, skirt, shoes). Which piece a plate belongs to follows from the bones it hangs on, so every set there is can be mixed at once.
// It travels behind the look: "skin.body.tone.hair.mastery.self.pieces.colors". skin = the chest (and the light on weapons, and the cloth outfits of magic and musket); pieces = "helmet,arms,legs", empty = like the chest;
// colors = five times rrggbb or nothing: metal, edges, leather, cloth, hair. The team's own cloth always keeps the team's color. Looks only.
// The plain clothes, free for everybody and for every weapon (user, 2026-12-30: "allow whatever skin on whatever weapon, so a mage can look like a knight if they want to. its just a skin"). In the look they stand where the skin stands; w = the weapon that wears them by itself
const OUTFITS = { steel: { name: "Knight's plate", w: 'sns', about: 'Plain steel, on any weapon' }, raider: { name: "Raider's leathers", w: 'gaxe', about: 'Leather and iron, on any weapon' }, hunter: { name: "Hunter's coat", w: 'musket', about: 'The long-shot\'s coat and scarf, on any weapon' }, robe: { name: "Mage's robe", w: 'fire', about: 'Robe and hood, on any weapon' }, shade: { name: 'Void robe', w: 'void', about: 'The dark robe, on any weapon' } };
const Pieces = (() => {
  const SLOTS = ['head', 'chest', 'arms', 'legs'], NAME = { head: 'Helmet', chest: 'Chest', arms: 'Arms', legs: 'Legs' }, SHARE = { head: 0.2, chest: 0.35, arms: 0.2, legs: 0.3 }, REST = ['head', 'arms', 'legs'];
  const COLORS = [['metal', 'Metal'], ['edge', 'Edges'], ['leather', 'Leather'], ['cloth', 'Cloth'], ['hair', 'Hair']], has = (id) => Object.prototype.hasOwnProperty.call(SKINS, id);
  const cleanGear = (s, skin) => { const a = String(s || '').split(',').slice(0, 3).map(x => (has(x) && x !== skin ? x : '')); while (a.length < 3) a.push(''); return a.some(Boolean) ? a.join(',') : ''; };
  const cleanCol = (s) => { const a = String(s || '').split(',').slice(0, 5).map(x => (/^[0-9a-f]{6}$/.test(x) ? x : '')); while (a.length < 5) a.push(''); return a.some(Boolean) ? a.join(',') : ''; };
  const piece = (l, slot) => (slot === 'chest' ? l.skin : (l.gear || '').split(',')[REST.indexOf(slot)] || l.skin);
  const all = (l) => Object.fromEntries(SLOTS.map(s => [s, piece(l, s)]));
  const put = (l, slot, id) => { l.as = ''; const p = all(l); p[slot] = id; l.skin = p.chest; l.gear = cleanGear(REST.map(s => p[s]).join(','), l.skin); return l; }; // (another chest: the other pieces stay as they were)
  const color = (l, k) => { const c = l && l.col ? l.col.split(',')[COLORS.findIndex(x => x[0] === k)] : ''; return c ? parseInt(c, 16) : null; };
  const paint = (l, k, hex) => { const a = (l.col || ',,,,').split(','); a[COLORS.findIndex(x => x[0] === k)] = hex == null ? '' : hex.toString(16).padStart(6, '0'); l.col = cleanCol(a.join(',')); return l; };
  const hair = (l) => color(l, 'hair') ?? HAIRS[l.hair];
  // the colors of a set, with your own over them. (id = a skin; without one: the plain steel)
  const PLAIN = { armor: 0xb4b4b5, steel: 0xb4b4b5, gold: 0xcaac73, leather: 0x4a2a18, dark: 0x2b2620, fx: 0xffffff };
  const dyed = (f, sk) => { const l = f && f.look; if (!l || !l.col) return sk; const m = color(l, 'metal'), e = color(l, 'edge'), le = color(l, 'leather'), c = color(l, 'cloth'); if (m == null && e == null && le == null && c == null) return sk; const o = { ...(sk || PLAIN) }; if (m != null) { o.armor = m; o.steel = new THREE.Color(m).lerp(new THREE.Color(0xffffff), 0.18).getHex(); } if (e != null) o.gold = e; if (le != null) o.leather = le; if (c != null) o.cloth = c; return o; };
  const price = (id, slot) => Math.round(SKINS[id].price * SHARE[slot] / 10) * 10;
  return { SLOTS, NAME, COLORS, REST, cleanGear, cleanCol, piece, all, put, color, paint, hair, dyed, price, has, PLAIN };
})();
