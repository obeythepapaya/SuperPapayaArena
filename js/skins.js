'use strict';
// ================= looks and skins =================
// A look is one short text, "skin.body.tone.hair", kept in this browser and sent along with the weapons, so everybody sees it.
// A skin changes the armor, the leather, the metal and the color of everything you do (trails, skill effects, shots). It never changes the big
// pieces of team cloth, and never a number: friend and foe stay as easy to tell apart as before.
// Seeds are earned by finished games only. A full game online gives 8, a win 5 more, a strong game up to 2 more (15 at most), so the cheapest skin
// takes twenty wins or about thirty ordinary games; against bots it is half.
const SKINS = {
  std: { name: 'No armor', price: 0, about: 'The fighter as they are, nothing worn' },
  ember: { name: 'Ember Guard', price: 300, about: 'Soot-black plate, copper, sparks', armor: 0x4a403c, leather: 0x5a2416, dark: 0x241613, gold: 0xd8743a, steel: 0x9a8f88, fx: 0xff6a1e },
  frost: { name: 'Frostbound', price: 300, about: 'Pale steel and a cold light', armor: 0xa9bccb, leather: 0x2f4358, dark: 0x1c2733, gold: 0xdfeaf2, steel: 0xd6ecff, fx: 0x5cc4ff },
  thorn: { name: 'Greenwarden', price: 300, about: 'Mossy plate and old bronze', armor: 0x5a6e50, leather: 0x4a3c1e, dark: 0x232a1a, gold: 0xb39a4c, steel: 0xc4d0b8, fx: 0x58e06c },
  rose: { name: 'Rosethorn', price: 350, about: 'Rose gold over wine-red leather', armor: 0xd0b4b4, coat: 0xa04258, leather: 0x5c2036, dark: 0x2c141d, gold: 0xeba898, steel: 0xf0dada, fx: 0xff5fa8 },
  tide: { name: 'Deep Tide', price: 400, about: 'Sea-green metal, pearl trim', armor: 0x3f7f80, leather: 0x1d3f46, dark: 0x122629, gold: 0xd8efe6, steel: 0xbfe6e0, fx: 0x1fd0d8 },
  night: { name: 'Nightveil', price: 400, about: 'Black violet, almost no shine', armor: 0x3c3654, leather: 0x241d38, dark: 0x15111f, gold: 0x9a86d8, steel: 0xa79fca, fx: 0x8a5cff },
  venom: { name: 'Venom', price: 450, about: 'Black plate with a poison glow', armor: 0x2e3432, leather: 0x1e2a18, dark: 0x121810, gold: 0x9fd02a, steel: 0x8c9a86, fx: 0xb4f020, lit: 0.16 },
  oath: { name: 'Blood Oath', price: 500, about: 'Black and red, a blade that glows', armor: 0x2c2628, leather: 0x4a1016, dark: 0x180c0e, gold: 0xc23038, steel: 0x7c6a6c, fx: 0xff2a3a, lit: 0.22 },
  ghost: { name: 'Pale Ghost', price: 600, about: 'Bone white, and everything you do turns white', armor: 0xe6e4dc, leather: 0x9a958a, dark: 0x4c4a46, gold: 0xf4f0e2, steel: 0xffffff, fx: 0xf3f3f0, lit: 0.12 },
  papaya: { name: 'Papaya King', price: 750, about: 'Solid gold with a papaya glow', armor: 0xe0a53a, coat: 0xb8702c, leather: 0x7a2f1c, dark: 0x34160f, gold: 0xffc65a, steel: 0xffe0a0, fx: 0xff9a3c, lit: 0.18 },
  // whole armors of their own shape: regalia.js (cloth = hood, coat; suit = what is worn under the plates; glow = the light in the engraving)
  nightfall: { name: 'Nightfall', price: 650, about: 'Black steel, an ember in every edge', armor: 0x3b3943, leather: 0x24171a, dark: 0x120e12, gold: 0x9a4a32, steel: 0x5d5a66, fx: 0xff4a1e, cloth: 0x4a0f12, glow: 0.55, suit: 0x121116 },
  crow: { name: 'Crow', price: 650, about: 'Hood, mask and a coat in rags', armor: 0x6a6972, leather: 0x40322f, dark: 0x120f11, gold: 0xb07a3c, steel: 0xa4a4ae, fx: 0xe0282c, cloth: 0x3a2a30, glow: 0, suit: 0x1c181c },
  silverleaf: { name: 'Silverleaf', price: 600, about: 'Silver, gold leaves and a long embroidered coat', armor: 0xb9bec8, leather: 0x3a2a24, dark: 0x1a1d28, gold: 0xe0b050, steel: 0xeef1f6, fx: 0x8fc0ff, cloth: 0x17305e, glow: 0, suit: 0x1b2030 },
  highmantle: { name: 'High Mantle', price: 500, about: 'Honest steel over embroidered cloth', armor: 0x9a9fa8, leather: 0x4a2e1c, dark: 0x1c1a1c, gold: 0xd2a048, steel: 0xc8ccd4, fx: 0x6ea8ff, cloth: 0x1c4378, glow: 0, suit: 0x1a1c24 },
  veil: { name: 'White Veil', price: 700, about: 'A crown of leaves over a white hood', armor: 0xc6cad2, leather: 0x4a3a34, dark: 0x22222a, gold: 0xe8bc5c, steel: 0xffffff, fx: 0xffe0a0, cloth: 0xc9c2b4, glow: 0, suit: 0x23242e },
  vanguard: { name: 'Vanguard', price: 500, about: 'Plain fitted plate from hip to heel, nothing in the way', armor: 0x8d9097, leather: 0x4a2e1c, dark: 0x17181c, gold: 0xc09a50, steel: 0xb4b8c0, fx: 0xffd890, cloth: 0x2a2c34, glow: 0, suit: 0x3a2418 },
  blackgild: { name: 'Blackgild', price: 700, about: 'Black steel and gold over chain mail', armor: 0x4d5058, leather: 0x33221a, dark: 0x0e0e11, gold: 0xd2a244, steel: 0x767b86, fx: 0xffc860, cloth: 0x1c1c20, glow: 0, suit: 0x131317 },
  warcrest: { name: 'Warcrest', price: 600, about: 'Blued steel, thick as a door, and a great crest', armor: 0x51607a, leather: 0x3e2418, dark: 0x16161c, gold: 0xc9963e, steel: 0x8b9ab4, fx: 0xff5a30, cloth: 0x8c1418, glow: 0 },
  longshot: { name: 'Longshot', price: 650, about: 'Long coat, high collar, steel feathers', armor: 0x7f838e, leather: 0x4a3830, dark: 0x141214, gold: 0xc4954a, steel: 0xc4c8d2, fx: 0x9fd0ff, cloth: 0x2e323c, glow: 0, suit: 0x1c1c22 },
  freeblade: { name: 'Freeblade', price: 550, about: 'Light and quick: open neck, bare arms, one shoulder guard', armor: 0xb0a698, leather: 0x5a3622, dark: 0x1c1816, gold: 0xe0ac54, steel: 0xe8e2d6, fx: 0xffb060, cloth: 0x5a2a20, glow: 0, suit: 0x2a211d },
  // (user, 2026-12-31: a heavy one, an assassin, a sorcerer, a fighter among assassins; made for the worn surfaces of weather.js)
  dread: { name: 'Dreadwall', price: 800, about: 'Black iron in layers, horns and chains: a gate that walks', armor: 0x62616a, leather: 0x3a2a22, dark: 0x0f0e10, gold: 0xb07c46, steel: 0x8c8a94, fx: 0xff3a1a, cloth: 0x3a1214, glow: 0.35 },
  shade: { name: 'Nightbloom', price: 700, about: 'Half a mask, soft leather, knives everywhere', armor: 0x7c7884, leather: 0x3a2a30, dark: 0x141014, gold: 0xb48a5a, steel: 0xb4b0bc, fx: 0xc04a8a, cloth: 0x4a1c3a, glow: 0, suit: 0x1e181e },
  hex: { name: 'Hexweaver', price: 750, about: 'Heavy robes, a wheel of blades, light in every seam', armor: 0x6a6484, leather: 0x33263a, dark: 0x120e18, gold: 0xc8a050, steel: 0xa49cc0, fx: 0x8a6aff, cloth: 0x32264e, glow: 0.6, suit: 0x17131f },
  wake: { name: 'Red Wake', price: 750, about: 'Laced plates on one arm, the other one free to kill', armor: 0x4e4a4e, leather: 0x3a2620, dark: 0x120f10, gold: 0xc0924a, steel: 0x7a767c, fx: 0xff4a2a, cloth: 0x7a1a18, glow: 0, suit: 0x1c1618 },
  moon: { name: 'Moonwarden', price: 800, about: 'Engraved silver, a crescent on the brow, torn pale cloth', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0xbfd8ff, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moon0: { name: 'Moonwarden, no cape', price: 800, about: 'Engraved silver, a crescent on the brow, torn pale cloth', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0xbfd8ff, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moonb: { name: 'Moonwarden, helmet', price: 800, about: 'Engraved silver, a crescent on the brow, torn pale cloth', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0xbfd8ff, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moonc: { shield: 'beam', name: 'Moonwarden Seraph', price: 800, about: 'Engraved silver, wings of steel, a shield with a line of light', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0x5ab4ff, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moonc0: { shield: 'beam', name: 'Seraph, no cape', price: 800, about: 'Engraved silver, wings of steel, a shield with a line of light, no cape', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0x5ab4ff, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moond: { name: 'Moonwarden Wraith', price: 800, about: 'Engraved silver under a torn hood, two burning eyes', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0xff4a1e, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moond0: { name: 'Wraith, no cape', price: 800, about: 'Engraved silver under a torn hood, two burning eyes, no cape', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0xff4a1e, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moone: { name: 'Moonwarden Halo', price: 800, about: 'Engraved silver, a wheel of blades behind the head', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0x8ce6ff, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moone0: { name: 'Halo, no cape', price: 800, about: 'Engraved silver, a wheel of blades behind the head, no cape', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0x8ce6ff, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moonf: { shield: 'beam', name: 'Moonwarden Raven', price: 800, about: 'Engraved silver, a mane of blades, one slit of light, a shield with a beam', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0xb45aff, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moonf0: { shield: 'beam', name: 'Raven, no cape', price: 800, about: 'Engraved silver, a mane of blades, one slit of light, a shield with a beam, no cape', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0xb45aff, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  moonb0: { name: 'Moonwarden, helmet, no cape', price: 800, about: 'Engraved silver, a crescent on the brow, torn pale cloth', armor: 0xd3dae2, leather: 0x3c3c44, dark: 0x101114, gold: 0xf1f5fa, steel: 0xffffff, fx: 0xbfd8ff, cloth: 0x8d97a2, glow: 0, suit: 0x1d1f24 },
  // one for every weapon, not for sale: mastery level 10 with that weapon (mastery.js). shape = which of the armors above it is cut like
  m_gsword: { name: 'Kingsfall', price: 0, master: 'gsword', shape: 'nightfall', about: 'Dark steel with a white-gold edge', armor: 0x4a4e5a, leather: 0x2a2420, dark: 0x131318, gold: 0xf0d48a, steel: 0x8a90a0, fx: 0xffe2a0, cloth: 0x2a3148, glow: 0.4, suit: 0x14151a },
  m_hatchet: { name: 'Red Howl', price: 0, master: 'hatchet', shape: 'crow', about: 'A rust-brown hood for the one who never stops', armor: 0x5a4a48, leather: 0x3a1a18, dark: 0x140c0c, gold: 0xc86a3a, steel: 0xb0a098, fx: 0xff3a1e, cloth: 0x4a2c1c, glow: 0, suit: 0x1c1212 },
  m_spear: { name: 'Dawnpiercer', price: 0, master: 'spear', shape: 'highmantle', about: 'Bronze and sea blue', armor: 0xb08a5a, leather: 0x3a3a34, dark: 0x1a1c1c, gold: 0xf0cf8a, steel: 0xe0cda8, fx: 0x4ad8e0, cloth: 0x12545e, glow: 0, suit: 0x16201f },
  m_sns: { name: 'Oathwall', price: 0, master: 'sns', shape: 'silverleaf', about: 'White steel, gold leaves, a wine-red coat', armor: 0xd8dae0, leather: 0x4a2a20, dark: 0x201a1c, gold: 0xf0c860, steel: 0xffffff, fx: 0xffd070, cloth: 0x5a1626, glow: 0, suit: 0x241a1e },
  m_musket: { name: 'Last Light', price: 0, master: 'musket', shape: 'longshot', about: 'A pale coat and one very long shot', armor: 0xa8a49a, leather: 0x6a5a48, dark: 0x24201c, gold: 0xe0b870, steel: 0xe8e4d8, fx: 0xffc070, cloth: 0x8a8272, glow: 0, suit: 0x2a2622 },
  m_void: { name: 'Hollow', price: 0, master: 'void', shape: 'crow', about: 'Violet rags, and nothing under the hood', armor: 0x4a4460, leather: 0x241c34, dark: 0x0e0b16, gold: 0x9a7ae0, steel: 0x8a82a8, fx: 0x9a5cff, cloth: 0x2c1c4a, glow: 0, suit: 0x14101e },
  m_fire: { name: 'Pyreborn', price: 0, master: 'fire', shape: 'veil', about: 'Ash-black cloth over glowing embers', armor: 0x5a4a44, leather: 0x3a1c14, dark: 0x160e0c, gold: 0xff9a40, steel: 0xc8a890, fx: 0xff5a14, cloth: 0x2c2422, glow: 0, suit: 0x1c100e },
  m_life: { name: 'Greenmother', price: 0, master: 'life', shape: 'veil', about: 'Leaf green and old gold', armor: 0x9ab09a, leather: 0x4a4028, dark: 0x1a2018, gold: 0xe8d080, steel: 0xe0f0dc, fx: 0x4ee8a0, cloth: 0x1e5a38, glow: 0, suit: 0x18221a },
  m_ice: { name: 'Stillwater', price: 0, master: 'ice', shape: 'veil', about: 'Snow-grey cloth, frost on the crown', armor: 0xb8ccdc, leather: 0x34465a, dark: 0x141c28, gold: 0xc8e4f4, steel: 0xf4fcff, fx: 0x6accff, cloth: 0xa8b6c2, glow: 0, suit: 0x161e2c },
  m_gaxe: { name: 'Bonebreaker', price: 0, master: 'gaxe', shape: 'warcrest', about: 'Rust-red plate that has seen it all', armor: 0x7a4a3a, leather: 0x3a2418, dark: 0x181210, gold: 0xd89a50, steel: 0xb08a78, fx: 0xff7a2a, cloth: 0x3a2a18, glow: 0 },
  m_hammer: { name: 'Thunderhead', price: 0, master: 'hammer', shape: 'warcrest', about: 'Storm-grey plate with lightning in it', armor: 0x5a6470, leather: 0x2a3038, dark: 0x14181e, gold: 0xb8d8f0, steel: 0xa8b8c8, fx: 0x7ac8ff, cloth: 0x1c2c4a, glow: 0 }
};
const TONES = [0xe0b48f, 0xc69472, 0x9c6b4b, 0xf0c9a5, 0x7a4f35, 0x55341f, 0xf6d8bd, 0xb57f56, 0x8a5a3c, 0x3e261a], HAIRS = [0x2b2018, 0x5a3a1e, 0x8a6a3a, 0x1c1a1a, 0x6e6a64, 0x7a2f16, 0xc9a86a, 0xe8dcc0, 0xb8622e, 0x4a1a12, 0xb4b8bf, 0x141824, 0xb8566a, 0x5a3a86, 0x2a7f86];
// the only sets there are for now, and free (user, 2026-12-31: "there is a lot of skins. i said only make it the skin we made now"). null = all of them again, with their prices
const SHOP = ['moonf', 'moonf0', 'moonc', 'moonc0']; // (Raven, the helmet with one slit, and Seraph)
const Look = {
  parse(s) { // (whatever another player sends: only what exists gets through)
    const has = Pieces.has, a = String(s || '').split('.'), n = (x, m) => clamp((x | 0) || 0, 0, m - 1); return { as: Object.prototype.hasOwnProperty.call(OUTFITS, a[0]) ? a[0] : '', skin: Object.prototype.hasOwnProperty.call(SKINS, a[0]) ? a[0] : 'std', body: n(a[1], 2), tone: n(a[2], TONES.length), hair: n(a[3], HAIRS.length), mast: /^[0-9a-k]{11}$/.test(a[4] || '') ? a[4] : '', cust: /^[0-9a-c][01][0-8]{8}$/.test(a[5] || '') && a[5] !== '0044444444' ? a[5] : '', gear: Pieces.cleanGear(a[6], has(a[0]) ? a[0] : 'std'), col: Pieces.cleanCol(a[7]) }; // (cust: how you made yourself, self.js) // (mast: weapon mastery, mastery.js)
  },
  text: (l) => [l.skin === 'std' && !l.gear && l.as ? l.as : l.skin, l.body, l.tone, l.hair, l.mast || '', l.cust || '', l.gear || '', l.col || ''].join('.').replace(/\.+$/, ''), clean: (s) => Look.text(Look.parse(s)),
  bot() { const ids = Object.keys(SKINS).filter(k => k === 'std' || (SHOP ? SHOP.includes(k) : !SKINS[k].master)), r = (n) => Math.floor(Math.random() * n); return [Math.random() < 0.15 ? ids[1 + r(ids.length - 1)] : 'std', r(2), r(TONES.length), r(HAIRS.length)].join('.'); } // (now and then a bot shows one off)
};
// what a fighter's skin says about [part], or the plain color. (Materials take their colors as light, not as paint: m = the same color for them, so black stays black)
for (const k in SKINS) { const s = SKINS[k], m = s.m = {}; for (const p of ['armor', 'leather', 'dark', 'gold', 'steel', 'fx']) if (s[p] != null) m[p] = new THREE.Color(s[p]).lerp(new THREE.Color(s[p]).convertSRGBToLinear(), 0.75).getHex(); }
const dyeOf = (f, part, plain) => { const s = f.look && SKINS[f.look.skin]; return !s ? plain : s.m[part] ?? s[part] ?? plain; };
const glowOf = (f, c) => (f.look && f.look.skin !== 'std' ? Dye.of(c, f.look.skin) : c); // (what shines on a weapon goes with the color of the effects)

// ---------- what you own ----------
const Purse = (() => {
  const KEY = 'papaya.look', P = { seeds: 0, own: ['std'], look: 'std.0.0.1', games: 0 };
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (Number.isFinite(o.seeds)) P.seeds = clamp(Math.floor(o.seeds), 0, 99999); if (Number.isFinite(o.games)) P.games = Math.max(0, Math.floor(o.games));
    if (Array.isArray(o.own)) P.own = ['std', ...Object.keys(SKINS).filter(k => k !== 'std' && o.own.includes(k)), ...o.own.filter((k, i) => typeof k === 'string' && o.own.indexOf(k) === i && /^\w+:(head|chest|arms|legs)$/.test(k) && Pieces.has(k.split(':')[0]))]; /* (a whole set, or "set:piece") */ if (o.look) P.look = Look.clean(o.look); if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) P.own = Object.keys(SKINS); /* (the test version on this computer: everything can be tried on) */ { const l = Look.parse(P.look), w = Pieces.all(l), h = (id, s) => SHOP ? id === 'std' || SHOP.includes(id) : P.own.includes(id) || P.own.includes(id + ':' + s); let bad = false; for (const s of Pieces.SLOTS) if (!h(w[s], s)) { w[s] = 'std'; bad = true; } if (bad) { l.skin = w.chest; l.gear = Pieces.cleanGear(Pieces.REST.map(s => w[s]).join(','), l.skin); P.look = Look.text(l); } }
  } catch (e) { }
  P.save = () => { try { localStorage.setItem(KEY, JSON.stringify({ seeds: P.seeds, own: P.own, look: P.look, games: P.games })); } catch (e) { } };
  P.set = (part, v) => { const l = Look.parse(P.look); l[part] = v; P.look = Look.text(l); P.save(); Net.gearChanged(); };
  const TRY = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? ['dread', 'shade', 'hex', 'wake', 'moon', 'moonb', 'moon0', 'moonb0'] : []; /* (free to try on this computer only) */ P.has = (id, slot) => SHOP ? id === 'std' || SHOP.includes(id) : TRY.includes(id) || !!OUTFITS[id] || P.own.includes(id) || (!!slot && slot !== 'all' && P.own.includes(id + ':' + slot)); // (slot: one piece; without it the whole set)
  P.cost = (id, slot) => (OUTFITS[id] ? 0 : slot && slot !== 'all' ? Pieces.price(id, slot) : Math.max(0, SKINS[id].price - Pieces.SLOTS.reduce((a, s) => a + (P.own.includes(id + ':' + s) ? Pieces.price(id, s) : 0), 0))); // (pieces you already have count toward the whole set)
  P.wear = (id, slot) => { const l = Look.parse(P.look); if (slot && slot !== 'all') Pieces.put(l, slot, id); else { l.as = OUTFITS[id] ? id : ''; l.skin = l.as ? 'std' : id; l.gear = ''; } P.look = Look.text(l); P.save(); Net.gearChanged(); };
  P.buy = (id, slot) => { const s = SKINS[id]; if (!s || s.master || P.has(id, slot) || P.seeds < P.cost(id, slot)) return false; P.seeds -= P.cost(id, slot); if (slot && slot !== 'all') P.own.push(id + ':' + slot); else P.own = [...P.own.filter(k => !k.startsWith(id + ':')), id]; P.wear(id, slot); return true; };
  return P;
})();

// ---------- earning ----------
// Counted from what you did yourself: at least a minute and a half of fighting, and some damage or healing. Standing around pays nothing.
const PAY = { finish: 8, win: 5, best: 2, secs: 90, work: 400, stay: 300 };
{
  let secs = 0, base = 0, humans = false;
  const work = () => { const s = G.player && G.player.stats; return s ? s.dmg + s.heal : 0; };
  Purse.reset = () => { secs = 0; base = work(); humans = false; };
  Purse.earn = (won, whole) => { // -> how many seeds this game gave
    const did = work() - base, s = secs, online = humans; Purse.reset(); if (G.practice || s < PAY.secs || did < PAY.work) return 0;
    let n = PAY.finish; if (whole) { if (won) n += PAY.win; const mates = G.fighters.filter(f => !f.gone && f.team === G.player.team), most = Math.max(...mates.map(f => f.stats.dmg + f.stats.heal)); if (work() >= most) n += PAY.best; }
    if (!online) n = Math.floor(n / 2); Purse.seeds += n; Purse.games++; Purse.save(); return n;
  };
  Purse.tick = (dt) => {
    if (G.state !== 'fight' || !G.player || G.practice) return; secs += dt; if (!humans && G.fighters.some(f => f !== G.player && f.human && !f.gone)) humans = true;
    const w = work(); if (w < base) base = 0; // (the numbers began anew)
    if (typeof emptyWar === 'function' && emptyWar() && secs >= PAY.stay) { if (w - base >= PAY.work * 2) { const n = Purse.earn(false, false); if (n) G.msg('', `+${n} seeds for the time you fought here`, 2.5); } else secs = PAY.stay; } // (the endless battle pays every five minutes of real fighting)
  };
}

// ---------- the colors of what you do ----------
// While a fighter acts (moves, a shot or a pool of theirs is running), every effect color goes through their skin.
G.actor = null;
const Dye = {
  c: new THREE.Color(), h: {}, a: {}, memo: new Map(),
  hue(id) { return this.a[id] || (this.a[id] = this.c.setHex(SKINS[id].fx).getHSL({})); },
  of(hex, id) { // the same lightness, the skin's color; greys and whites stay what they are
    const k = id + hex; let v = this.memo.get(k); if (v != null) return v;
    const S = this.hue(id), h = this.c.setHex(hex).getHSL(this.h); if (h.s < 0.16) v = hex; else { const near = ((h.h - S.h + 1.5) % 1) - 0.5; this.c.setHSL((S.h + near * 0.1 + 1) % 1, S.s < 0.3 ? S.s : lerp(h.s, S.s, 0.7), S.s < 0.3 ? lerp(h.l, S.l, 0.6) : lerp(h.l, S.l, 0.35)); v = this.c.getHex(); }
    this.memo.set(k, v); return v;
  },
  id() { const f = G.actor; return f && f.look && f.look.skin !== 'std' ? f.look.skin : null; },
  now: null, // the skin of the effect being made right now
  with(id, fn) { const was = this.now; this.now = Object.prototype.hasOwnProperty.call(SKINS, id) && id !== 'std' ? id : null; try { return fn(); } finally { this.now = was; } }
};
G.as = (f, fn) => { const was = G.actor; G.actor = f; try { return fn(); } finally { G.actor = was; } };
{
  // everything drawn with the glow paint is dyed where that paint is mixed. Ice, stone, dust, healing and warnings on the ground keep their own colors
  const mat = Effects.prototype.mat; Effects.prototype.mat = function (color, op, additive) { return mat.call(this, Dye.now && Number.isInteger(color) ? Dye.of(color, Dye.now) : color, op, additive); };
  const PLAIN = new Set(['constructor', 'mat', 'wall', 'soft', 'puff', 'add', 'kill', 'update', 'clear', 'projMesh', 'gritHit', 'smoke', 'dust', 'heal', 'healPool', 'telegraph', 'rocks', 'crater', 'shards', 'iceCrust', 'megaSpike', 'hail', 'pylonHit', 'hookMesh', 'thrownAxe', 'fastBolt', 'voidOrb', 'blackHole', 'streak']);
  for (const m of Object.getOwnPropertyNames(Effects.prototype)) {
    const orig = Effects.prototype[m]; if (typeof orig !== 'function') continue;
    if (PLAIN.has(m)) { if (['heal', 'healPool', 'telegraph', 'smoke', 'dust', 'gritHit'].includes(m)) Effects.prototype[m] = function (...a) { return Dye.with(null, () => orig.apply(this, a)); }; continue; }
    Effects.prototype[m] = function (...a) { return Dye.now ? orig.apply(this, a) : Dye.with(Dye.id(), () => orig.apply(this, a)); };
  }
  const shoot = G.projectile; G.projectile = (f, o) => { const id = f.look && f.look.skin !== 'std' ? f.look.skin : null; if (id && o) { o = { ...o }; if (!o.color2) o.color2 = 0xffb040; /* (the trail) */ for (const k of ['color', 'color2']) if (Number.isInteger(o[k])) o[k] = Dye.of(o[k], id); } return shoot(f, o); };
  const dmg = G.damage; G.damage = (...a) => G.as(null, () => dmg(...a)); // (blood is blood)
  const later = G.later; G.later = (t, fn) => { const f = G.actor; return later(t, f ? () => G.as(f, fn) : fn); };
  const up = Fighter.prototype.update; Fighter.prototype.update = function (dt) { const was = G.actor; G.actor = this; try { return up.call(this, dt); } finally { G.actor = was; } };
  const anim = Fighter.prototype.animate; Fighter.prototype.animate = function (dt) { const was = G.actor; G.actor = this; try { return anim.call(this, dt); } finally { G.actor = was; } }; // (each screen draws the flames on hands and staffs by itself)
  const burn = G.hazardFx; G.hazardFx = (h, dt) => Dye.with(h.skin, () => burn(h, dt));
  const press = Fighter.prototype.press; Fighter.prototype.press = function (...a) { const was = G.actor; G.actor = this; try { return press.apply(this, a); } finally { G.actor = was; } };
}

// ---------- the page ----------
const LookUI = (() => {
  let auto = false; try { auto = localStorage.getItem('papaya.turn') === '1'; } catch (e) { } // (user, 2026-12-30: "stop the auto rotate on the character. need a button to enable that")
  const autoBtn = () => { const b = $('lkTurn'); b.classList.toggle('on', auto); b.setAttribute('aria-pressed', auto); b.textContent = auto ? 'Auto rotate: on' : 'Auto rotate: off'; };
  let f = null, at = null, turn = 0.5, spin = 0, swing = 1.2, sel = null, note = '', tab = 'all', part = 'metal', hsv = [0, 0, 1];
  const css = (h) => '#' + h.toString(16).padStart(6, '0'), pod = '<i class="seed"></i>', TABS = [['all', SHOP ? 'Armor' : 'Whole sets'], ['head', 'Helmet'], ['chest', 'Chest'], ['arms', 'Arms'], ['legs', 'Legs'], ['color', 'Colors']];
  const helmOn = (l) => (l.cust ? Self.clean(l.cust[0] + '0' + l.cust.slice(2)) : ''); // (who picks a helmet wants to see it)
  const trying = () => { const l = Look.parse(Purse.look); if (tab === 'color' && part === 'hair') { const c = l.cust || Self.PLAIN; l.cust = Self.clean(c[0] + '1' + c.slice(2)); } if (sel && tab !== 'color') { if (tab === 'all') { l.as = OUTFITS[sel] ? sel : ''; l.skin = l.as ? 'std' : sel; l.gear = ''; } else Pieces.put(l, tab, sel); if (tab === 'head') l.cust = helmOn(l); } return l; }, worn = (l) => (tab === 'all' ? (l.gear ? '' : l.as || l.skin) : Pieces.piece(l, tab));
  // ---- the photo of every set (models/skins_f.webp, skins_m.webp: one sheet for each body, taken with dev/skinshots.code). A piece shows its own part of the same photo
  const SHEET = [...Object.keys(OUTFITS), ...Object.keys(SKINS).filter(k => k !== 'std')], COLS = 8, ROWS = Math.ceil(SHEET.length / COLS), CROP = { all: [0.48, 0.5, 1], head: [0.47, 0.15, 2.5], chest: [0.46, 0.34, 2.0], arms: [0.48, 0.38, 1.55], legs: [0.49, 0.72, 1.6] }, TALL = 1.45;
  const photo = (id, body) => { const w = G.playerWeapons[0], n = Math.max(0, SHEET.indexOf(id === 'std' ? typeof BaseBody !== 'undefined' && BaseBody.on ? 'raider' : (tab !== 'all' ? (OUTFIT[w] === 'raider' ? 'raider' : 'steel') : w === 'void' ? 'shade' : { raider: 'raider', ranger: 'hunter', rogue: 'hunter', mage: 'robe' }[OUTFIT[w]] || 'steel') : id)), [cx, cy, z] = CROP[tab] || CROP.all, t = z * (5 / 3) / TALL, X = (n % COLS + cx) * z - 0.5, Y = (Math.floor(n / COLS) + cy) * t - 0.5;
    return `background-image:url(models/skins_${body ? 'f' : 'm'}.webp?v=${Real.V}e); background-size:${COLS * z * 100}% ${ROWS * t * 100}%; background-position:${(X / (COLS * z - 1) * 100).toFixed(2)}% ${(Y / (ROWS * t - 1) * 100).toFixed(2)}%`; };
  const HINT = { metal: 'The plates. On a robe or coat: the coat itself.', edge: 'Rims, trim and the border of the cloak.', leather: 'Belts, straps and gloves. On a robe or coat: trousers and boots.', cloth: 'Coats, what is worn under the plates, and the inside of the cloak.', hair: 'Shown without a helmet while you pick.' };
  // ---- your own photos over the ready ones (showroom.js)
  const paintShot = (id) => { if (id === 'std') return; const c = document.querySelector(`#lkGrid [data-s="${id}"] canvas`), q = c && Showroom.get(id, tab); if (!q) return; const [cx, cy, z] = CROP[tab] || CROP.all, w = Showroom.W / z, h = w * TALL, x = clamp(cx * Showroom.W - w / 2, 0, Showroom.W - w), y = clamp(cy * Showroom.H - h / 2, 0, Math.max(0, Showroom.H - h)); c.width = 264; c.height = Math.round(264 * TALL); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(q, x, y, w, h, 0, 0, c.width, c.height); c.style.opacity = 1; };
  // which sets have a piece here (some wear no helmet of their own)
  const offers = () => [...Object.entries(SKINS).slice(0, 1), ...(tab === 'all' && !(typeof BaseBody !== 'undefined' && BaseBody.on) ? Object.entries(OUTFITS) : []), ...(SHOP ? SHOP.map(k => [k, SKINS[k]]) : Object.entries(SKINS).slice(1))].filter(([id]) => !SHOP || id === 'std' || SHOP.includes(id)).filter(([id]) => tab !== 'head' || id === 'std' || !Plate.REGALIA[id] || !Plate.REGALIA[id].bald);
  function dress() { // the fighter on show, wearing what is selected
    if (f) { G.as(null, () => dropFighter(f)); f = null; }
    f = new Fighter(0, G.playerWeapons.slice(), 'You', false, null, Look.text(trying())); at = G.map.spawns(0, 0); f.reset(at.p.clone(), at.yaw + turn); scene.add(f.group); Hair.flush(); Human.near(f, true); G.show = f;
  }
  function draw() {
    const l = Look.parse(Purse.look), on = sel || (tab === 'color' ? l.skin : worn(l)) || l.skin, dots = (part, list) => list.map((c, i) => `<button class="lkDot${l[part] === i && !(part === 'hair' && Pieces.color(l, 'hair') != null) ? ' on' : ''}" data-p="${part}" data-v="${i}" style="background:${css(c)}" aria-label="${part} ${i + 1}"></button>`).join('');
    $('lkSeeds').innerHTML = `${pod}<b>${Purse.seeds}</b> seeds`;
    $('lkBody').innerHTML = `<div class="lkRow"><span class="lbl">Body</span><button class="lkOpt${l.body === 0 ? ' on' : ''}" data-p="body" data-v="0">Male</button><button class="lkOpt${l.body === 1 ? ' on' : ''}" data-p="body" data-v="1">Female</button></div><div class="lkRow"><span class="lbl">Skin</span>${dots('tone', TONES)}</div><div class="lkRow"><span class="lbl">Hair</span>${dots('hair', HAIRS)}</div>` + SelfUI.html();
    $('lkTabs').innerHTML = TABS.filter(([k]) => !SHOP || k === 'all' || k === 'color').map(([k, n]) => `<button class="lkTab${tab === k ? ' on' : ''}" data-tab="${k}" type="button">${n}</button>`).join(''); const paint = tab === 'color'; $('lkGrid').classList.toggle('hidden', paint); $('lkColor').classList.toggle('hidden', !paint); $('lkPick').classList.toggle('hidden', paint);
    if (paint) { Wheel.draw(); $('lkNote').textContent = ''; return; }
    $('lkGrid').innerHTML = offers().map(([id, s]) => { const own = Purse.has(id, tab), c = [s.armor ?? 0x7a7f88, s.leather ?? 0x5a3d28, s.gold ?? 0xd8b25a, s.fx ?? 0xffffff]; return `<button class="lkSkin${on === id ? ' sel' : ''}${own ? ' own' : ''}" data-s="${id}"><span class="lkPh" style="${photo(id, l.body)}"><canvas></canvas></span><span class="lkSw">${c.map(x => `<i style="background:${css(x)}"></i>`).join('')}</span><b>${s.name}</b><small>${worn(l) === id ? 'Wearing' : own ? (SHOP ? 'Free' : 'Yours') : s.master ? `${wIc(s.master)} Mastery ${MASTER.skinAt}` : pod + Purse.cost(id, tab)}</small></button>`; }).join('');
    for (const [id] of offers()) if (id !== 'std') paintShot(id);
    const s = SKINS[on] || OUTFITS[on], own = Purse.has(on, tab), cost = Purse.cost(on, tab), short = s.master ? 1 : cost - Purse.seeds, b = $('lkGo'), one = tab !== 'all', is = worn(l) === on;
    $('lkName').textContent = one ? `${s.name}: ${Pieces.NAME[tab].toLowerCase()}` : s.name; $('lkAbout').textContent = one ? (tab === 'chest' ? 'The chest also decides the light on your weapons. ' : '') + 'Goes with every other piece and every weapon.' : s.about + (s.price || s.master ? '. The same with every weapon.' : ''); b.disabled = !own && short > 0; b.textContent = is ? 'Wearing' : own ? 'Wear it' : s.master ? `${WEAPONS[s.master].name} mastery ${MASTER.skinAt}` : short > 0 ? `${short} seeds to go` : `Get it for ${cost}`; if (is) b.disabled = true;
    $('lkNote').textContent = note || (own ? (tab === 'all' && Self.get(l, 'bare') ? 'Your helmet is switched off (above), so no helmet shows.' : '') : s.master ? `Not for sale: reach level ${MASTER.skinAt} with the ${WEAPONS[s.master].name.toLowerCase()} (you are at ${Mastery.info(s.master).l}). Looks only: it does not make you stronger.` : `About ${Math.ceil(cost / 11)} online games. Looks only: it does not make you stronger.`); note = '';
  }
  // ---- the color wheel: around = the color, outward = how strong, the bar = how bright. Free, and only looks
  const rgb = (h, s, v) => { const g = (n) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return (Math.round(g(5) * 255) << 16) | (Math.round(g(3) * 255) << 8) | Math.round(g(1) * 255); }, toHsv = (c) => { const r = (c >> 16) / 255, g = (c >> 8 & 255) / 255, b = (c & 255) / 255, x = Math.max(r, g, b), d = x - Math.min(r, g, b); return [d ? (((x === r ? (g - b) / d : x === g ? 2 + (b - r) / d : 4 + (r - g) / d) / 6) + 1) % 1 : 0, x ? d / x : 0, x]; };
  const Wheel = {
    base(k) { const l = Look.parse(Purse.look), s = SKINS[l.skin]; return k === 'hair' ? HAIRS[l.hair] : { metal: s.armor ?? 0xb4b4b5, edge: s.gold ?? 0xcaac73, leather: s.leather ?? 0x4a2a18, cloth: s.cloth ?? 0x30343c }[k]; },
    draw() { const l = Look.parse(Purse.look), c = Pieces.color(l, part) ?? this.base(part); hsv = toHsv(c); const name = Pieces.COLORS.find(x => x[0] === part)[1];
      $('lkColor').innerHTML = `<div class="lkRow">${Pieces.COLORS.map(([k, n]) => `<button class="lkOpt sm lkCh${part === k ? ' on' : ''}" data-ch="${k}" type="button"><i style="background:${css(Pieces.color(l, k) ?? this.base(k))}"></i>${n}</button>`).join('')}</div><div class="cwBox"><canvas id="cwWheel" width="440" height="440" role="slider" tabindex="0" aria-label="${name}: color"></canvas><div class="cwSide"><div id="cwNow"></div><label>Brightness<input type="range" id="cwV" min="0" max="100" step="1"></label><label>Color code<input id="cwHex" maxlength="7" spellcheck="false" autocomplete="off"></label><button class="btn sm" id="cwOff" type="button">Original color</button><button class="btn sm" id="cwAll" type="button">Reset all</button></div></div><small id="cwHint">${HINT[part]}</small><small>Free, on everything you wear. The cloth of your team stays in the team's color, so everybody can tell friend from foe.</small>`; this.paint(); },
    paint() { const cv = $('cwWheel'); if (!cv) return; const g = cv.getContext('2d'), R = cv.width / 2, im = g.createImageData(cv.width, cv.width), v = hsv[2]; for (let y = 0, i = 0; y < cv.width; y++) for (let x = 0; x < cv.width; x++, i += 4) { const dx = x - R, dy = y - R, r = Math.hypot(dx, dy) / (R - 6); if (r > 1.02) continue; const c = rgb((Math.atan2(dy, dx) / TAU + 1) % 1, Math.min(1, r), v); im.data[i] = c >> 16; im.data[i + 1] = c >> 8 & 255; im.data[i + 2] = c & 255; im.data[i + 3] = 255 * clamp((1.012 - r) * 80, 0, 1); } g.putImageData(im, 0, 0);
      const a = hsv[0] * TAU, q = hsv[1] * (R - 6), x = R + Math.cos(a) * q, y = R + Math.sin(a) * q; g.lineWidth = 5; g.strokeStyle = '#000'; g.beginPath(); g.arc(x, y, 15, 0, TAU); g.stroke(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, 14, 0, TAU); g.stroke(); const c = rgb(...hsv); $('cwNow').style.background = css(c); $('cwV').value = Math.round(v * 100); if (document.activeElement !== $('cwHex')) $('cwHex').value = css(c); const b = document.querySelector(`[data-ch="${part}"] i`); if (b) b.style.background = css(c); },
    put(done) { const l = Look.parse(Purse.look); Pieces.paint(l, part, rgb(...hsv)); if (done) { Purse.set('col', l.col); dress(); } else if (f) { f.look.col = l.col; Plate.recolor(f); } this.paint(); },
    at(e) { const r = $('cwWheel').getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; hsv[0] = (Math.atan2(y, x) / TAU + 1) % 1; hsv[1] = Math.min(1, Math.hypot(x, y) / 0.973); if (hsv[2] < 0.05) hsv[2] = 0.6; }
  };
  function init() { SelfUI.init(); autoBtn(); $('lkTurn').onclick = () => { auto = !auto; spin = 1; try { localStorage.setItem('papaya.turn', auto ? '1' : '0'); } catch (e) { } autoBtn(); Sfx.init(); Sfx.play('tick', 0.5); };
    $('goLook').onclick = () => { sel = null; showPage('pgLook'); }; $('lookBack').onclick = () => showPage('pgHome'); let on = false; const pg = $('pgLook');
    pg.addEventListener('pointerdown', (e) => { if (e.target.id !== 'cwWheel') return; Sfx.init(); on = true; e.target.setPointerCapture(e.pointerId); Wheel.at(e); Wheel.put(); }); pg.addEventListener('pointermove', (e) => { if (on) { Wheel.at(e); Wheel.put(); } }); const end = () => { if (on) { on = false; Wheel.put(true); } }; pg.addEventListener('pointerup', end); pg.addEventListener('pointercancel', end);
    pg.addEventListener('keydown', (e) => { if (e.target.id !== 'cwWheel') return; const k = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, 0.04], ArrowDown: [0, -0.04] }[e.key]; if (!k) return; e.preventDefault(); hsv[0] = (hsv[0] + k[0] + 1) % 1; hsv[1] = clamp(hsv[1] + k[1], 0, 1); Wheel.put(); }); pg.addEventListener('keyup', (e) => { if (e.target.id === 'cwWheel' && e.key.startsWith('Arrow')) Wheel.put(true); });
    pg.addEventListener('input', (e) => { if (e.target.id === 'cwV') { hsv[2] = e.target.value / 100; Wheel.put(); } else if (e.target.id === 'cwHex') { const m = /^#?([0-9a-f]{6})$/i.exec(e.target.value.trim()); if (m) { hsv = toHsv(parseInt(m[1], 16)); Wheel.put(true); } } }); pg.addEventListener('change', (e) => { if (e.target.id === 'cwV') Wheel.put(true); });
    pg.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; Sfx.init();
      if (b.dataset.tab) { tab = b.dataset.tab; sel = null; Sfx.play('tick', 0.5); } else if (b.dataset.ch) { const h = part === 'hair'; part = b.dataset.ch; Sfx.play('tick', 0.5); if (h !== (part === 'hair')) dress(); draw(); return; }
      else if (b.id === 'cwOff' || b.id === 'cwAll') { const l = Look.parse(Purse.look); if (b.id === 'cwAll') l.col = ''; else Pieces.paint(l, part, null); Purse.set('col', l.col); Sfx.play('tick', 0.5); }
      else if (b.dataset.p) { if (b.dataset.p === 'hair') { const l = Look.parse(Purse.look); if (Pieces.color(l, 'hair') != null) Purse.set('col', Pieces.paint(l, 'hair', null).col); } Purse.set(b.dataset.p, +b.dataset.v); Sfx.play('tick', 0.5); } else if (b.dataset.s) { sel = b.dataset.s; Sfx.play('tick', 0.5); }
      else if (b.id === 'lkGo') { const id = sel || worn(Look.parse(Purse.look)); if (!id) return; if (tab === 'head' && (Purse.has(id, tab) || Purse.seeds >= Purse.cost(id, tab))) Purse.set('cust', helmOn(Look.parse(Purse.look))); if (Purse.has(id, tab)) Purse.wear(id, tab); else if (Purse.buy(id, tab)) { note = 'It is yours.'; Sfx.play('win', 0.8); } else return; } else return;
      dress(); draw(); if (b.dataset.s) swing = 0.35;
    });
    let drag = null; const m = $('menu');
    m.addEventListener('pointerdown', (e) => { if (f && !e.target.closest('.lkPanel, button, input, select')) drag = e.clientX; }); window.addEventListener('pointermove', (e) => { if (drag != null) { turn += (e.clientX - drag) * 0.01; drag = e.clientX; spin = -4; } }); window.addEventListener('pointerup', () => { drag = null; });
  }
  function page(id) { const on = id === 'pgLook'; $('menu').classList.toggle('looking', on); if (on) { dress(); Showroom.enter(at); draw(); } else { Showroom.leave(); if (f) { dropFighter(f); f = null; G.show = null; } } }
  function frame(dt) { // called with the menu's camera
    if (!f) return false; spin += dt; if (auto && spin > 0) turn += dt * 0.35; dt = Math.min(dt, 0.05);
    if ((swing -= dt) <= 0) { swing = 2.6; f.press('light'); } f.stamina = 100; f.yaw = f.faceYaw = at.yaw + turn; f.pos.set(at.p.x, groundH(at.p.x, at.p.z), at.p.z); f.knock.set(0, 0, 0); f.update(dt);
    for (let i = G.timers.length - 1; i >= 0; i--) if (G.time >= G.timers[i].t) G.timers.splice(i, 1)[0].fn();
    const wide = innerWidth > 900, y = f.pos.y, d = wide ? 4.6 : 5.2, off = wide ? 1.15 : 0, c = Math.cos(at.yaw), k = Math.sin(at.yaw);
    camera.fov = 42; camera.position.set(at.p.x + k * d + c * off, y + 1.75, at.p.z + c * d - k * off); camera.lookAt(at.p.x + c * off, y + (wide ? 1.02 : 0.2), at.p.z - k * off); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    Showroom.hold(); if (tab !== 'color') Showroom.step(offers().map(x => x[0]), tab, at, f, paintShot); return true;
  }
  return { SHEET, init, page, frame, off() { if (Showroom.on) { Showroom.leave(); if (f) { dropFighter(f); f = null; G.show = null; } } }, redo() { dress(); draw(); }, pick(id) { if (!SKINS[id] && !OUTFITS[id]) return; tab = 'all'; sel = id; dress(); draw(); const b = document.querySelector(`[data-s="${id}"]`); if (b) b.scrollIntoView({ block: 'nearest' }); }, turn(a) { turn = a; spin = -9; }, get f() { return f; } };
})();
