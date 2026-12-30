'use strict';
// ================= the pictures of the skills =================
// One bold shape per skill, about three colours and a dark outline, readable at 30 pixels (the user's own notes for all sixty, 2026-12-23).
// You are the pale figure, whoever gets hit is the red one. Everything is drawn here on a field of 64 x 64: no image files.
const SkillArt = (() => {
  const INK = '#150d0a', C = { steel: '#eef2f8', gold: '#ffc93c', wood: '#c07f42', red: '#ff4b3a', orange: '#ff8a1f', yellow: '#ffe45c', purple: '#a94dff', lilac: '#ecd2ff', ice: '#7fdcff', white: '#ffffff', green: '#6be36b', you: '#f6efe2', foe: '#ff5a48', dark: '#2b2024' };
  const n1 = (v) => +v.toFixed(1), D = Math.PI / 180;
  // pieces: [outline, filling]; pieces in one draw() share one outline
  const shape = (d, c, w = 2.4, x = '') => [`<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="${w * 2}"${x}/>`, `<path d="${d}" fill="${c}"${x}/>`];
  const line = (d, c, w = 4, o = 2.4) => [`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + o * 2}"/>`, `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`];
  const dot = (x, y, r, c, o = 2.4) => [`<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r + o)}" fill="${INK}"/>`, `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" fill="${c}"/>`];
  const flat = (s) => ['', s], tint = (d, c = 'rgba(0,0,0,.2)') => flat(`<path d="${d}" fill="${c}"/>`);
  const draw = (...p) => p.map(q => q[0]).join('') + p.map(q => q[1]).join('');
  const put = (s, x, y, r = 0, k = 1) => `<g transform="translate(${x} ${y})${r ? ` rotate(${r})` : ''}${k !== 1 ? ` scale(${Array.isArray(k) ? k.join(' ') : k})` : ''}">${s}</g>`;
  const poly = (pts) => 'M' + pts.map(p => p.map(n1).join(' ')).join('L') + 'Z';
  // ---- marks of movement
  const arc = (x, y, r, a0, a1, w, c, o = 2) => { const out = [], inn = [], N = 16; for (let i = 0; i <= N; i++) { const t = i / N, a = lerpA(a0, a1, t) * D, h = w * Math.pow(t, 0.8) * (t > 0.9 ? (1 - t) * 10 : 1); out.push([x + Math.cos(a) * (r + h / 2), y + Math.sin(a) * (r + h / 2)]); inn.unshift([x + Math.cos(a) * (r - h / 2), y + Math.sin(a) * (r - h / 2)]); } return shape(poly(out.concat(inn)), c, o); };
  const lerpA = (a, b, t) => a + (b - a) * t;
  const slash = (x1, y1, x2, y2, w, bend, c, o = 2) => { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, l = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / l, ny = (x2 - x1) / l, q = (k) => `${n1(mx + nx * k)} ${n1(my + ny * k)}`; return shape(`M${x1} ${y1}Q${q(bend + w)} ${x2} ${y2}Q${q(bend - w)} ${x1} ${y1}Z`, c, o); };
  const star = (x, y, n, r1, r2, c, o = 2.4, turn = 0) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = (i * 180 / n - 90 + turn) * D, r = i % 2 ? r2 : r1; p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } return shape(poly(p), c, o); };
  const boom = (x, y, k = 1, n = 9) => draw(star(x, y, n, 20 * k, 11 * k, C.orange, 2.4, 6)) + draw(star(x, y, n, 12 * k, 6 * k, C.yellow, 0, 6));
  const spin = (c, r = 26, w = 6) => draw(arc(32, 32, r, 150, 290, w, c), arc(32, 32, r, -30, 110, w, c));
  const speed = (list, c = C.white, w = 3) => draw(...list.map(([x1, y1, x2, y2]) => line(`M${x1} ${y1}L${x2} ${y2}`, c, w, 1.8)));
  const crack = (y, c) => draw(shape(`M3 ${y}H61L56 ${y + 6}L47 ${y + 4}L40 ${y + 10}L32 ${y + 5}L23 ${y + 10}L16 ${y + 4}L8 ${y + 7}Z`, c, 2));
  // ---- weapons, upright, middle at 0 0, about 60 high
  const sword = (blade = C.steel, trim = C.gold) => draw(shape('M0-31L6-23V9H-6V-23Z', blade), line('M0 13V24', C.wood, 5), line('M-11 11H11', trim, 5), dot(0, 27, 3.6, trim), tint('M0-31L6-23V9H0Z'));
  const great = (blade = C.steel, trim = C.gold) => draw(shape('M0-32L8.500-22V8H-8.500V-22Z', blade), line('M0 13V25', C.wood, 5.500), line('M-14 10H14', trim, 6), dot(0, 28, 4, trim), tint('M0-32L8.500-22V8H0Z'));
  const axe = (head = C.steel) => draw(line('M0-23V28', C.wood, 6), shape('M-5-22H5C11-24 16-29 20-31C27-20 26-4 18 5C15-2 10-6 5-7H-5L-10-14.500Z', head)) + draw(tint('M20-31C27-20 26-4 18 5C21-8 21-20 20-31Z', 'rgba(20,30,60,.28)'));
  const gaxe = (head = C.steel) => { const b = 'M3-21C10-22 16-28 20-31C31-20 31-1 20 9C16 1 10-4 3-5Z'; return draw(line('M0-29V30', C.wood, 6), shape(b, head)) + `<g transform="scale(-1 1)">${draw(shape(b, head))}</g>` + draw(shape('M-5-24H5V-2H-5Z', C.gold, 1.600)); };
  const hammer = (head = C.steel, band = C.gold) => draw(line('M0-14V30', C.wood, 6.500), shape('M-20-31H20V-9H-20Z', head)) + draw(shape('M-7-32H7V-8H-7Z', band, 1.600), tint('M-20-15H-8.500V-9H-20ZM8.500-15H20V-9H8.500Z'));
  const spear = (head = C.steel, trim = C.red) => draw(line('M0-10V32', C.wood, 5), shape('M0-34L8-19L0-8L-8-19Z', head), tint('M0-34L8-19L0-8Z'), line('M-4.500-6H4.500', trim, 4.500));
  const musket = () => draw(line('M-6-1H30', C.steel, 5), shape('M-31-2L-29 9L-12 5L10 3.500V-2.500L-10-4.500L-14-3Z', C.wood), line('M-9 5Q-7 10-3 5', C.gold, 2.600, 1.600)); // (muzzle to the right)
  const staff = () => draw(line('M0-14V32', C.wood, 5.500), line('M-8-28Q-9-15 0-13Q9-15 8-28', C.gold, 4)) ;
  const shield = (c, trim) => draw(shape('M0-28C8-23 16-22 24-22V-2C24 14 12 24 0 30C-12 24-24 14-24-2V-22C-16-22-8-23 0-28Z', trim)) + draw(shape('M0-21C7-17 12-16 18-16V-2C18 10 9 18 0 23C-9 18-18 10-18-2V-16C-12-16-7-17 0-21Z', c, 1.500), tint('M0-21C7-17 12-16 18-16V-2C18 10 9 18 0 23Z', 'rgba(0,0,0,.2)'));
  const bullet = (tip = C.red, shell = C.gold) => draw(shape('M-8 2C-8-12-4-20 0-24C4-20 8-12 8 2Z', tip), shape('M-8 2H8V21H-8Z', shell), tint('M2 2H8V21H2Z'), flat(`<path d="M-8 16H8" stroke="${INK}" stroke-width="2"/>`));
  // ---- living things
  // j: head, neck, hip, then elbow and hand of each arm, knee and foot of each leg
  const man = (c, [h, n, p, e1, a1, e2, a2, k1, f1, k2, f2], k = 1) => { const L = (...q) => 'M' + q.map(v => v.join(' ')).join('L'); return draw(line(L(n, p), c, 9 * k), line(L(n, e1, a1), c, 5 * k), line(L(n, e2, a2), c, 5 * k), line(L(p, k1, f1), c, 6 * k), line(L(p, k2, f2), c, 6 * k), dot(h[0], h[1], 6 * k, c)); };
  const skull = (c = C.steel) => draw(shape('M0-22C14-22 20-13 20-3C20 4 17 8 12 10V18C12 21-12 21-12 18V10C-17 8-20 4-20-3C-20-13-14-22 0-22Z', c)) + `<g fill="${INK}"><ellipse cx="-8.500" cy="-2" rx="5.500" ry="6"/><ellipse cx="8.500" cy="-2" rx="5.500" ry="6"/><path d="M0 4L3.500 10H-3.500Z"/><path d="M-6 13V20M0 13V20M6 13V20" stroke="${INK}" stroke-width="2.400"/></g>`;
  const heart = (c) => draw(shape('M0 14C-16 3-14-12-6-12C-2-12 0-9 0-7C0-9 2-12 6-12C14-12 16 3 0 14Z', c));
  const FL = 'M1-25C6-14 17-9 17 5C17 17 9 23 0 23C-9 23-17 17-17 5C-17-3-11-7-10-15C-6-12-4-10-3-7C1-12 2-18 1-25Z', FI = 'M1-6C4 0 9 3 9 10C9 17 5 21 0 21C-5 21-9 17-9 10C-9 5-6 3-5-1C-3 0-2 1-1 3C1 0 1-3 1-6Z';
  const flame = (o = C.orange, i = C.yellow) => draw(shape(FL, o)) + `<path d="${FI}" fill="${i}"/>`;
  const flake = (r, c = C.white, w = 3) => { let s = ''; for (let i = 0; i < 3; i++) { const a = (i * 60 + 90) * D, x = Math.cos(a) * r, y = Math.sin(a) * r; s += `M${n1(-x)} ${n1(-y)}L${n1(x)} ${n1(y)}`; if (r > 7) for (const q of [1, -1]) for (const t of [35, -35]) { const b = a + t * D; s += `M${n1(x * q * 0.55)} ${n1(y * q * 0.55)}l${n1(Math.cos(b) * r * 0.38 * q)} ${n1(Math.sin(b) * r * 0.38 * q)}`; } } return draw(line(s, c, w, 1.800)); };
  const crystal = (d, side) => draw(shape(d, C.ice)) + `<path d="${side}" fill="${C.white}" opacity=".75"/>`;
  const stun = (x, y) => draw(star(x - 13, y + 2, 5, 6.500, 2.900, C.yellow, 2), star(x, y - 4, 5, 8, 3.600, C.yellow, 2), star(x + 13, y + 2, 5, 6.500, 2.900, C.yellow, 2));
  const ground = put(hammer(), 32, 27, 180, 0.88); // the hammer on its head

  const A = {
    // ---------------- musket
    'Overcharge': boom(32, 33, 1.45, 10) + put(bullet(), 32, 33, 40, 1.05),
    'Ember Load': draw(shape('M22 23C8 34 8 55 21 58H43C56 55 56 34 42 23Z', C.wood), shape('M19 9L26 14L32 8L38 14L45 9L41 22H23Z', C.wood)) + draw(line('M22 22H42', C.gold, 4.500, 1.800)) + put(flame(), 32, 42, 0, 0.52),
    'Deadeye': put(musket(), 40, 24, 0, 0.72) + man(C.you, [[21, 14], [22, 25], [21, 41], [30, 32], [36, 26], [31, 29], [46, 25], [36, 41], [37, 57], [18, 55], [6, 57]]) + put(musket(), 40, 23.500, 0, 0.72),
    'Snare Trap': (() => { let t = ''; for (const s of [-1, 1]) for (const [y, w] of [[16, 19], [26, 24.5], [36, 24.5], [45, 18]]) t += poly([[32 + s * w, y - 5], [32 + s * w, y + 5], [32 + s * (w - 12), y - 2]]); return draw(shape('M4 50H60V58H4Z', C.wood)) + draw(shape(t, C.steel, 2)) + draw(line('M19 10C0 24 2 46 24 52M45 10C64 24 62 46 40 52', C.steel, 6)) + draw(shape('M20 51Q32 41 44 51Z', C.red, 2)); })(),
    'Clinger Bomb': draw(shape('M25 6H39V18H25Z', C.steel), line('M39 10H48Q51 10 51 14V27', C.steel, 4)) + draw(shape('M32 16C46 16 51 26 51 37C51 50 43 59 32 59C21 59 13 50 13 37C13 26 18 16 32 16Z', '#4f7a3a'), tint('M38 17C47 20 51 28 51 37C51 50 43 59 34 59C46 48 46 30 38 17Z')) + draw(line('M14 34H50M15 45H49', C.dark, 2, 0)) + draw(dot(31, 38, 8, C.red, 2.400)) + '<circle cx="28.500" cy="35.500" r="2.600" fill="#fff"/>',
    'Repelling Shot': man(C.foe, [[32, 15], [40, 22], [43, 41], [30, 27], [17, 20], [49, 14], [58, 8], [35, 49], [24, 58], [47, 53], [42, 62]]) + speed([[3, 28, 12, 28], [3, 42, 12, 42]]) + put(bullet(C.gold, C.gold), 24, 35, 90, 0.72),
    // ---------------- void gauntlet
    'Rift Blade': put(draw(shape('M-3 14C-20 6-19-18-9-34C-10-16-6-4 0 0C6-4 10-16 9-34C19-18 20 6 3 14Z', C.purple), line('M-9 17H9', C.steel, 7), line('M0 17V28', C.steel, 5)) + `<path d="M-5 8C-15 1-15-14-10-24C-10-9-6 1 0 5C6 1 10-9 10-24C15-14 15 1 5 8Z" fill="${C.lilac}"/>`, 30, 35, 38, 0.98),
    'Rift Ground': draw(shape('M3 50L12 45H52L61 50L50 57H14Z', C.purple)) + draw(line('M15 51H49', C.lilac, 3, 0)) + draw(...[[13, 33, 5], [27, 36, 4], [22, 17, 6.500], [38, 24, 7], [51, 34, 5.500], [51, 12, 5], [36, 7, 3.500], [9, 12, 3.500]].map(([x, y, r], i) => shape(`M${x - r} ${y - r}h${r * 2}v${r * 2}h${-r * 2}Z`, i % 2 ? C.lilac : C.purple, 2))),
    'Rift Scream': draw(line('M9 14Q0 32 9 50', C.purple, 4), line('M55 14Q64 32 55 50', C.purple, 4), line('M15 21Q10 32 15 43', C.lilac, 3.500), line('M49 21Q54 32 49 43', C.lilac, 3.500)) + put(skull(), 32, 30, 0, 0.78),
    'Withering Orb': draw(dot(32, 32, 19, C.purple)) + '<path d="M20 24A15 15 0 0 1 32 17" stroke="#ecd2ff" stroke-width="4.500" fill="none"/>' + draw(dot(36, 38, 5, C.lilac, 0), dot(25, 37, 3, C.lilac, 0), dot(38, 26, 3, C.lilac, 0)) + draw(dot(7, 20, 4, C.lilac, 2), dot(54, 9, 4.500, C.lilac, 2), dot(58, 45, 4, C.purple, 2), dot(9, 51, 4.500, C.purple, 2), dot(32, 6, 2.500, C.purple, 2)),
    'Siphon Tether': man(C.you, [[11, 13], [11, 24], [11, 39], [5, 32], [5, 40], [17, 29], [21, 27], [8, 48], [6, 58], [15, 48], [17, 58]], 0.95) + man(C.foe, [[53, 13], [53, 24], [53, 39], [59, 32], [59, 40], [47, 29], [43, 27], [56, 48], [58, 58], [49, 48], [47, 58]], 0.95) + draw(line('M14 27Q21 17 28 27T41 27T50 27', C.purple, 6)),
    'Open Wound': draw(shape('M60 4C48 10 36 14 24 21C14 27 6 36 6 46C6 54 12 59 19 58C30 57 38 47 42 38C47 26 53 14 60 4Z', C.purple), shape('M45 5C38 9 32 11 25 16C31 15 38 12 45 5ZM60 22C56 29 53 34 49 41C55 36 59 30 60 22Z', C.purple, 1.800)) + draw(dot(20, 44, 9, C.lilac, 0), dot(20, 44, 4.500, C.white, 0)),
    // ---------------- greatsword
    'Driving Cuts': draw(slash(7, 9, 57, 55, 9, 3, C.red)) + draw(slash(57, 9, 7, 55, 9, -3, C.steel)) + draw(slash(3, 32, 61, 32, 8, 0, C.gold)),
    'Upward Rend': draw(arc(20, 18, 34, 100, -10, 13, C.steel)) + man(C.foe, [[17, 17], [25, 21], [36, 13], [21, 32], [12, 36], [32, 28], [30, 37], [44, 18], [54, 13], [41, 5], [50, 3]], 0.95),
    'Reaping Dash': spin(C.red, 26, 8) + put(great(), 32, 32, 45, 0.82),
    'Steadfast Guard': put(shield('#c8323a', C.steel), 32, 31, 0, 1) + put(great(C.steel, C.gold), 32, 31, 180, 0.6),
    'Impale': speed([[4, 36, 22, 18], [28, 60, 46, 42], [3, 50, 11, 42], [14, 61, 22, 53]], C.red, 3.500) + put(great(), 35, 29, 45, 1),
    'Earthroar': crack(47, C.red) + put(great(), 32, 25, 180, 0.84) + draw(shape('M12 47L15 36L22 47ZM42 47L50 34L53 47Z', C.gold, 2)),
    // ---------------- hatchet
    'Bloodrage': draw(shape('M16 26C6 24 2 14 5 4C9 12 14 14 20 15ZM48 26C58 24 62 14 59 4C55 12 50 14 44 15Z', C.you), shape('M14 30H50C50 48 44 61 32 61C20 61 14 48 14 30Z', C.orange), shape('M17 28H47V40C42 44 22 44 17 40Z', '#ffd0a0', 0), shape('M12 30C12 14 20 7 32 7C44 7 52 14 52 30Z', C.steel)) + `<path d="M29 7H35V36L32 40L29 36Z" fill="${C.steel}" stroke="${INK}" stroke-width="2.200"/><path d="M18 32L27 36M46 32L37 36" stroke="${INK}" stroke-width="3.400"/><circle cx="24" cy="38" r="2.400" fill="${INK}"/><circle cx="40" cy="38" r="2.400" fill="${INK}"/><path d="M24 48Q32 44 40 48" stroke="${INK}" stroke-width="3.400" fill="none"/>`,
    'Savage Leap': draw(arc(32, 33, 27, 200, 340, 6, C.red), arc(32, 33, 27, 20, 160, 6, C.red)) + put(axe(), 19, 32, 0, [-0.72, 0.72]) + put(axe(), 45, 32, 0, 0.72),
    'Whirling Fury': draw(...[0, 1, 2, 3].map(i => slash(5 + i * 9, 34 + i * 8, 26 + i * 9, 4 + i * 8, 5, 3, C.red, 1.800))) + put(axe(), 36, 34, 38, 0.92),
    'Hurl Axe': draw(...[0, 1, 2].map(i => slash(36 + i * 10, 6 + i * 3, 26 + i * 12, 58 - i * 2, 5.500, -4, C.red, 2))) + put(axe(), 25, 33, -28, 0.96),
    'Parting Throw': put(axe(), 46, 23, 40, 0.62) + speed([[33, 58, 45, 55], [36, 49, 46, 47]], C.gold, 3) + man(C.you, [[13, 13], [18, 23], [20, 38], [26, 18], [33, 13], [11, 31], [5, 25], [28, 43], [28, 54], [14, 47], [7, 54]]),
    'Blight Throw': put(skull(C.green), 27, 26, 0, 1.08) + put(heart(C.red), 46, 46, 0, 1.02) + draw(line('M34 58L59 35', C.white, 4.500, 2)),
    // ---------------- spear
    'Hurl Spear': man(C.you, [[31, 25], [27, 33], [23, 45], [16, 27], [20, 16], [39, 34], [49, 29], [35, 50], [38, 61], [15, 53], [5, 60]]) + put(spear(), 33, 12, 74, 0.92), // (somebody throwing it)
    'Low Spin': draw(shape('M5 44C5 58 59 58 59 44C63 64 1 64 5 44Z', C.gold), shape('M59 44L64 53L52 53Z', C.gold, 1.800)) + put(spear(), 32, 27, 180, 0.86),
    'Spear Wheel': spin(C.gold, 26, 7) + put(spear(), 32, 32, 45, 0.92),
    'Spear Rush': speed([[2, 22, 14, 22], [1, 33, 9, 33], [4, 53, 20, 53]], C.white, 3.500) + man(C.you, [[37, 24], [31, 30], [19, 37], [36, 38], [43, 33], [29, 41], [33, 38], [11, 42], [3, 48], [14, 46], [8, 56]]) + put(spear(), 38, 34, 78, 0.86), // (flying behind the point)
    'Rending Flurry': put(spear(), 21, 29, -27, 0.86) + put(spear(), 43, 29, 27, 0.86) + put(spear(), 32, 29, 0, 0.94) + draw(line('M26 48H38', C.gold, 5, 2)),
    'Pole Vault': draw(line('M4 60H60', C.gold, 3.500)) + put(spear(), 21, 33, 201, 0.92) + man(C.you, [[19, 9], [25, 18], [36, 24], [17, 20], [15, 28], [21, 25], [18, 34], [47, 24], [59, 27], [44, 32], [40, 42]], 0.95),
    // ---------------- sword and shield
    'Steel Cyclone': spin(C.ice, 26, 7) + put(sword(), 32, 32, 45, 0.84),
    'Rising Edge': draw(arc(14, 14, 40, 88, 2, 9, C.ice)) + put(sword(), 31, 33, 45, 1.02),
    'Leaping Cut': speed([[2, 21, 13, 23], [1, 32, 13, 33], [3, 43, 14, 42]], C.ice, 3.500) + put(sword(), 49, 24, 110, 0.5) + man(C.you, [[33, 13], [30, 24], [22, 37], [38, 27], [43, 21], [22, 22], [19, 15], [33, 42], [40, 52], [15, 46], [7, 56]]),
    'Rimstrike': put(shield('#3f7be0', C.gold), 32, 32) + draw(line('M32 14V51M17 28H47', C.gold, 4.500, 0)),
    'Bulwark Charge': speed([[2, 20, 20, 20], [2, 32, 24, 32], [2, 44, 20, 44]], C.white, 4) + draw(shape('M34 4C54 12 60 24 60 32C60 40 54 52 34 60C38 50 40 42 40 32C40 22 38 14 34 4Z', '#3f7be0'), shape('M34 4C38 14 40 22 40 32C40 42 38 50 34 60C29 50 27 42 27 32C27 22 29 14 34 4Z', C.gold)),
    'Iron Will': draw(shape('M19 28C12 26 8 21 9 13C15 13 17 15 18 20C22 18 26 19 27 21H37C38 19 42 18 46 20C47 15 49 13 55 13C56 21 52 26 45 28C48 34 44 42 42 46V60H22V46C20 42 16 34 19 28Z', C.gold), dot(12, 9, 5, C.gold), dot(52, 9, 5, C.gold), shape('M4 24C3 14 7 9 11 8C15 12 17 20 18 28C13 32 6 31 4 24ZM60 24C61 14 57 9 53 8C49 12 47 20 46 28C51 32 58 31 60 24Z', C.gold), dot(32, 12, 7, C.you)) + `<path d="M22 32Q27 37 32 33Q37 37 42 32M32 33V54M25 43H39M26 50H38" stroke="${INK}" stroke-width="2.200" fill="none"/>`,
    // ---------------- fire staff
    'Flame Geyser': draw(star(32, 48, 11, 30, 17, C.red, 2.4, 4)) + put(flame(), 14, 39, -16, 0.66) + put(flame(), 50, 39, 16, 0.66) + put(flame(), 32, 32, 0, 1.18),
    'Falling Embers': draw(shape('M61 3C48 6 36 10 27 18L12 30C4 40 6 52 14 57C24 62 36 58 42 48L48 38C54 28 58 16 61 3Z', C.orange)) + draw(shape('M50 13C42 16 34 21 28 26L44 42C48 34 50 24 50 13Z', C.yellow, 0)) + draw(shape('M12 36L22 29L34 32L38 43L33 54L20 57L10 48Z', '#8a5a44'), dot(20, 41, 3.500, INK, 0), dot(29, 47, 2.800, INK, 0), dot(28, 37, 2.200, INK, 0)),
    'Cinder Comet': draw(shape('M40 9C54 9 62 20 62 32C62 45 53 55 40 55C31 55 26 53 20 57C20 52 17 50 4 51C10 46 11 43 9 40C7 37 4 36 1 35C9 33 11 30 9 26C8 22 5 19 2 17C12 19 17 17 17 13C17 10 16 8 15 5C22 11 30 9 40 9Z', C.orange)) + draw(shape('M40 17C50 17 55 24 55 32C55 41 49 47 40 47C31 47 28 43 19 43C24 40 24 37 18 33C25 31 25 27 21 21C29 23 31 17 40 17Z', C.yellow, 0)) + draw(dot(42, 32, 8, C.white, 0)),
    'Combustion Wave': (() => { let s = ''; for (let i = 0; i < 9; i++) s += put(flame(C.orange, C.yellow), n1(32 + Math.sin(i * 40 * D) * 22), n1(32 - Math.cos(i * 40 * D) * 22), i * 40, 0.42); return s + `<circle cx="32" cy="32" r="16.500" fill="none" stroke="${C.yellow}" stroke-width="4"/>`; })(),
    'Ember Dash': put(flame(), 14, 42, -78, 0.6) + put(flame(), 18, 23, -82, 0.55) + man(C.you, [[43, 12], [39, 23], [34, 38], [49, 30], [57, 24], [30, 29], [24, 36], [46, 43], [47, 57], [28, 48], [17, 54]]),
    'Flamethrower': draw(shape('M25 37C30 24 38 12 44 4C47 9 50 9 55 6C54 11 57 13 62 12C59 17 60 21 63 25C54 30 40 36 28 41Z', C.orange)) + `<path d="M27 37C33 28 40 19 46 13C48 16 50 16 52 15C51 18 53 20 55 20C46 28 38 33 29 39Z" fill="${C.yellow}"/>` + put(staff(), 16, 48, 45, 0.72),
    // ---------------- ice gauntlet
    'Rime Path': draw(shape('M8 58L13 38L22 58ZM42 58L52 35L57 58Z', C.ice)) + crystal('M31 3L46 58H16Z', 'M31 3L30 58H16Z') + draw(line('M4 59H60', C.white, 4, 2)),
    'Blizzard Field': draw(shape('M16 34C6 34 3 22 13 19C13 8 28 4 34 12C43 6 54 13 51 21C61 23 59 34 50 34Z', C.white)) + put(flake(8, C.ice, 3), 14, 50) + put(flake(9, C.ice, 3), 34, 49) + put(flake(8, C.ice, 3), 53, 51),
    'Shard Volley': put(crystal('M-7-22L7-22L9-8L0 26L-9-8Z', 'M-7-22H0V26L-9-8Z'), 13, 26, 18, 0.88) + put(crystal('M-7-22L7-22L9-8L0 26L-9-8Z', 'M-7-22H0V26L-9-8Z'), 33, 33, 18, 1.08) + put(crystal('M-7-22L7-22L9-8L0 26L-9-8Z', 'M-7-22H0V26L-9-8Z'), 53, 25, 18, 0.8),
    'Frost Totem': crystal('M17 36H35L42 60H10Z', 'M17 36H26L24 60H10Z') + draw(line('M34 25H53', C.steel, 9), line('M55 17V33', C.steel, 5)) + draw(shape('M7 36V23L12 9L19 16L26 3L32 16L39 11V36Z', C.ice), tint('M26 3L32 16L39 11V36H26Z', 'rgba(10,60,110,.28)'), dot(23, 26, 5.5, C.white, 2.2)),
    'Frozen Shell': draw(shape('M12 14L22 5H52L56 12V50L46 60H12Z', C.ice), shape('M12 14L22 5H52L46 14Z', C.white, 0)) + `<path d="M46 14V60M12 14H46L54 7" stroke="${INK}" stroke-width="2" fill="none"/>` + man('#1f5f96', [[29, 25], [29, 34], [29, 43], [22, 37], [24, 43], [36, 37], [34, 43], [25, 49], [25, 54], [33, 49], [33, 54]], 0.85).split(`stroke="${INK}"`).join('stroke="none"').split(`fill="${INK}"`).join('fill="none"') + '<path d="M17 40L26 20M18 50L22 41" stroke="#fff" stroke-width="3" opacity=".85"/>',
    'Hoarfrost Burst': draw(shape('M29 24C40 20 50 12 61 7C57 16 60 22 62 32C60 42 57 48 61 57C50 52 40 44 29 40Z', C.ice)) + `<path d="M31 28C42 25 48 20 55 17C53 24 54 28 55 32C54 36 53 40 55 47C48 44 42 39 31 36Z" fill="${C.white}"/>` + put(flake(6, C.ice, 2.600), 46, 32) + draw(shape('M2 24H14L20 18C24 17 26 20 24 23L30 22C35 22 35 28 31 28C35 29 35 34 31 34C34 35 33 40 29 40C31 42 29 46 25 45H17L13 42H2Z', C.steel), shape('M2 22H9V44H2Z', '#2f8fd0', 2)),
    // ---------------- life staff
    'Mending Light': draw(shape('M32 57C12 43 5 32 5 21C5 11 12 5 20 5C26 5 30 8 32 13C34 8 38 5 44 5C52 5 59 11 59 21C59 32 52 43 32 57Z', '#46d79c')) + draw(shape('M27 16H37V25H46V35H37V44H27V35H18V25H27Z', C.white, 2)),
    'Hallowed Ring': `<ellipse cx="32" cy="46" rx="27" ry="11" fill="none" stroke="${INK}" stroke-width="9"/><ellipse cx="32" cy="46" rx="27" ry="11" fill="none" stroke="#46d79c" stroke-width="5"/>` + draw(shape('M12 40L16 8L20 40Z', C.yellow, 2), shape('M28 46L32 4L36 46Z', C.white, 2), shape('M44 40L48 8L52 40Z', C.yellow, 2)),
    'Dawnburst': draw(star(32, 40, 12, 29, 15, C.yellow, 2.4, 0)) + `<circle cx="32" cy="40" r="12" fill="${C.white}" stroke="${INK}" stroke-width="2.4"/>` + draw(shape('M2 46H62V60H2Z', '#2f9d74')),
    'Warding Orb': draw(shape('M32 4L56 12V30C56 44 46 54 32 60C18 54 8 44 8 30V12Z', '#46d79c')) + `<circle cx="32" cy="30" r="13" fill="${C.white}" stroke="${INK}" stroke-width="2.4"/>`,
    'Lantern': draw(line('M32 3V12', C.steel, 4), shape('M20 14H44L48 22H16Z', C.gold), shape('M18 22H46V50H18Z', C.yellow), shape('M15 50H49V58H15Z', C.gold)) + draw(shape('M32 27C38 34 39 39 36 44C34 47 30 47 28 44C25 39 26 34 32 27Z', C.white, 2)),
    'Lifeline': man(C.you, [[13, 14], [13, 26], [13, 42], [5, 32], [3, 41], [21, 30], [28, 27], [8, 50], [6, 60], [18, 50], [20, 60]], 0.95) + man('#46d79c', [[51, 14], [51, 26], [51, 42], [59, 32], [61, 41], [43, 30], [36, 27], [46, 50], [44, 60], [56, 50], [58, 60]], 0.95) + draw(line('M22 27C28 21 36 21 42 27', C.yellow, 5)),
    // ---------------- great axe
    'Lunging Cleave': put(gaxe(), 46, 20, 40, 0.58) + man(C.you, [[26, 12], [24, 23], [20, 39], [33, 31], [39, 30], [16, 28], [9, 22], [32, 44], [33, 58], [12, 47], [3, 52]]),
    'Twin Spin': spin(C.orange, 26, 8) + put(gaxe(), 32, 32, 45, 0.76),
    'Executioner\'s Chop': draw(star(32, 50, 9, 24, 11, C.orange, 2.200, 10)) + crack(52, C.red) + speed([[8, 4, 8, 20], [56, 4, 56, 20]], C.white, 3.500) + put(gaxe(), 32, 27, 180, 0.88),
    'Reaping Hook': draw(line('M6 8V56M58 8V56', C.red, 6)) + put(gaxe(), 32, 32, 0, 0.84),
    'Vortex': draw(shape('M32 3C50 3 61 16 61 32C61 40 57 47 52 51C56 40 52 30 46 24C52 38 46 52 32 61C14 61 3 48 3 32C3 24 7 17 12 13C8 24 12 34 18 40C12 26 18 12 32 3Z', C.purple)) + `<circle cx="32" cy="32" r="17.500" fill="${C.lilac}"/><circle cx="32" cy="32" r="14.500" fill="#050208"/>`,
    'Undertow': draw(...[0, 120, 240].map(a => arc(32, 32, 27, a, a + 105, 8, C.ice, 1.800))) + draw(...[60, 180, 300].map(a => arc(32, 32, 17, a, a + 100, 7, C.white, 1.800))) + put(gaxe(), 32, 32, 0, 0.7),
    // ---------------- war hammer
    'Sunder': draw(shape('M20 6C24 13 40 13 44 6L56 12C58 20 55 25 51 28C52 40 50 50 45 59H19C14 50 12 40 13 28C9 25 6 20 8 12Z', C.steel), tint('M32 11C38 11 42 9 44 6L56 12C58 20 55 25 51 28C52 40 50 50 45 59H32Z')) + `<path d="M17 40Q32 46 47 40" stroke="${INK}" stroke-width="2.200" fill="none"/>` + draw(line('M46 3L35 22L42 29L27 42L33 48L22 62', C.red, 5)),
    'Gavel Fall': boom(18, 44, 1.02, 9) + put(hammer(), 34, 30, -52, 0.98),
    'Rampage': draw(star(32, 47, 11, 27, 13, C.orange, 2.200, 8)) + crack(51, C.red) + ground,
    'Earthshaker': crack(51, C.gold) + put(hammer(C.steel, C.orange), 32, 33, 180, 0.7) + stun(32, 11),
    'Whirlwind Smash': man(C.foe, [[50, 12], [47, 22], [42, 37], [56, 28], [61, 20], [39, 24], [33, 17], [52, 42], [61, 39], [47, 49], [56, 56]], 0.95) + speed([[2, 25, 8, 25], [2, 37, 8, 37]]) + put(hammer(), 22, 36, 0, 0.92),
    'Fault Line': boom(12, 45, 0.68, 8) + boom(52, 45, 0.68, 8) + boom(32, 13, 0.68, 8) + put(hammer(), 32, 39, 180, 0.74),
    // ---------------- a second press
    'stop': draw(shape('M20 5H44L59 20V44L44 59H20L5 44V20Z', C.red)) + draw(shape('M21 21H43V43H21Z', C.white, 0))
  };
  // the dark field behind it, in the colour of the weapon
  const FIELD = { musket: '#46301c', void: '#2a1145', gsword: '#40151b', hatchet: '#44230f', spear: '#12383a', sns: '#152c55', fire: '#48150a', life: '#0f3b2e', ice: '#0f3654', gaxe: '#3a1a30', hammer: '#30303c' };
  const make = (name, wid) => `<svg class="ski" viewBox="0 0 64 64" stroke-linecap="round" stroke-linejoin="round"><rect width="64" height="64" rx="7" fill="${FIELD[wid] || '#2a2420'}"/>${A[name]}</svg>`;
  for (const w in WEAPONS) for (const a of new Set([...(WEAPONS[w].pool || []), ...Object.values(WEAPONS[w].abilities || {})])) if (A[a.key]) a.icon = make(a.key, w);
  for (const w in TREES) for (const n of TREES[w].nodes) if (n.sk) n.ic = n.sk.icon;
  const again = { 'Steadfast Guard': 'Reaping Dash', 'Rime Path': 'Rime Path', 'Flamethrower': 'stop', 'Hoarfrost Burst': 'stop' };
  for (const n of ['gsword', 'ice', 'fire']) for (const a of WEAPONS[n].pool) if (a.follow && again[a.key]) a.follow.icon = make(again[a.key], n);
  return { A, make, FIELD };
})();
