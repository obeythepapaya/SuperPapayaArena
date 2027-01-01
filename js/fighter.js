'use strict';
// teams 0 and 1 in team modes; in free-for-all every fighter is its own team (0 = you)
const TEAM_COLORS = [0x2f6fd6, 0xd23b2f, 0x3fa34d, 0xd9a520, 0x8a4fd0, 0xe0702a, 0x1fa6a0, 0xd14d9a];
const TEAM_CSS = ['#5aa2ff', '#ff6150', '#6fd47c', '#f2c94c', '#b788f0', '#ff9a52', '#4fd6cf', '#ff7fc4'];
let FIGHTER_ID = 0;
const BASE_SPEED = 5.6;
// The roll goes 0.72 s and is over after 0.86 s. Nothing at all can touch you from its first moment to its last (user, 2026-12-25): no hit, burn, bleed, push, pull, slow or root. From 0.65 s on you can attack, which ends it.
// Its speed over time: off at running pace, fastest a third of the way in, and back at running pace as the feet land.
// Movement is instant: full speed, a full stop or the other way in the same frame the key changes. Only the body takes a
// moment to follow: it whips round to the way you run (a full about-turn in about 0.15 s) while the camera stays on your aim.
const LEAP_BACK = [-0.30, 1.98, -0.40, -0.16, 2.95, 0, -0.78, -0.30]; // (the leap of sword and shield, in the air: the sword far behind the head)
const TURN = 24, TURN_MAX = 27; // how eagerly (1/s) and at most how fast (rad/s)
const turnStep = (d, dt, k) => clamp(d * (1 - Math.exp(-(k || TURN) * dt)), -TURN_MAX * dt, TURN_MAX * dt);
const UPRIGHT = 0.3; // how much of each weapon's forward lean is left while walking and running (user, 2026-12-29: "the walking animation is way to forward leaning"): the trunk stands over the hips, only starts, stops and turns still tip it
const LOW = { gaxe: 0.8, hammer: 0.75, hatchet: 0.8, gsword: 0.7, sns: 0.6, spear: 0.55, void: 0.35 }; // (how low the body goes into a basic hit and stays there until the next one: knees bent, the chest over the front leg, as on the user's clips, 2026-12-27)
const CASTING = new Map(Object.entries({ cast2: 0.8, vOpen: 0.9, vScream: 0.7, vOrb: 0.8, vTether: 0.6, vClaw: 0.8, iWave: 0.5, iSky: 0.4, iFan: 0.7, iTotem: 0.2, iSlam: 0.2, iWind: 0.35, fUplift: 0.9, fSky: 0.3, fHurl: 0.9, fSlam: 0.2, lHurl: 0.7, lCall: 0.9, lSlam: 0.2, lSet: 0.2, fBolt: 0.8 })); // (casting poses, and how deep the hips drop)
const SLAMS = new Set(['iSlam', 'fSlam', 'lSlam', 'lSet']);
// How far the head of a heavy weapon may go into the ground (m): a hammer lies on it, the edge of a great axe bites a little. (With the knees bent as deep as they are, a slam used to go a foot down into the floor.)
const FLOOR_IN = { hammer: 0, gaxe: 0.12 };
function aboveFloor(f, H, deep) {
  const v = f._flrA || (f._flrA = new THREE.Vector3()), w = f._flrB || (f._flrB = new THREE.Vector3()), y0 = f.group.position.y;
  for (let i = 0; i < 2; i++) { H.updateWorldMatrix(true, true); f.tipMark.getWorldPosition(v); const need = y0 + 0.06 - deep - v.y; if (need <= 0) return; if (f.wid === 'hammer' && f.act && f.act.anim === 'leap') { H.position.y += need / (f.group.scale.y || 1); continue; } /* (rammed straight down: it stands on its head, it does not tip over) */ H.getWorldPosition(w); H.rotation.x -= Math.min(0.6, need / Math.max(0.7, Math.hypot(v.x - w.x, v.z - w.z))); }
}
const ENDS_LOOK = { light: 1, heavy: 1, ability: 1 };
const HEAD_POSES = new Set(['drink', 'roll', 'wheel', 'vScream', 'iSky', 'iShell', 'iMole', 'fSky']); // (these move the head themselves)
const ease2 = (x) => 1 - Math.pow(1 - clamp(x * 1.5, 0, 1), 3);
const TIRED = { t: 1, fill: 28, speed: 0.85 }; // out of stamina: how long the bar stands empty (s), and how fast it fills (a second). No roll, no block, and a little slower on your feet until it is FULL again (user, 2026-12-27: "you MUST wait for stamina to go back to 100 first"): 4.6 s in all
const HARM = new Set(['stun', 'down', 'stagger', 'root', 'slow', 'weaken', 'wither', 'rend', 'burn', 'bleed', 'poison', 'chill']); // (what a roll keeps off)
const ROLL = { cost: 45, dur: 1.0, safe: 0.86, free: 0.76, dist: 5.8, to: 0.84, bend: 0.8 }; // (user, 2026-12-30: "slightly slower, but the same distance. It's too fast, cartoonish": 0.86 -> 1.0 s, untouchable as long as before)
// the way of a roll slopes toward the key you hold (user, 2026-12-30: "a tad bit of bias, not an instant response, it slopes"): nothing at first, then more and more, about 25 degrees over the whole roll. The opposite key does not turn it back
// Where the body faces while it rolls (user, 2026-12-31: rolls "feel off at times ... fast movement ... spamming different directions, camera angle"). It used to follow the camera all the way: a flick of the mouse spun you like a top in the middle of the roll (measured: up to 955 degrees a second).
// Now it does what a person does: while pushing off you turn into the way you go, over the shoulder with the direction held, and as you come up you turn to where you look. (Backwards you go over backwards.) Only the look: aim, blocks and the way itself are as before.
// How far the turning body comes down (or up) so that its lowest part touches, over the share of the roll, in inches (measured with dev/rollcurve.code over six weapons): over the shoulder, and backwards
const ROLL_FLOOR = [[-1, 2, 5, 2, -4.5, -11, -11.5, -5.5, 4, 11, 11, 15, 15, 10, 11, 11.5, 9.5, 5, 4.5, 4, 3], [-1, 1, 3, -1, 8, 11, 9.5, 0, -10, -14.5, -11.5, 0, 5, 10, 13, 12.5, 10.5, 6.5, 3, 3, 3]].map(Y => (u) => { const q = Math.min(u, 0.9999) * (Y.length - 1), i = Math.floor(q), f = q - i, p = (k) => Y[clamp(k, 0, Y.length - 1)], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2); return 0.0254 * (b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))); });
// A body has weight (user, 2026-12-31: "fast movement ... spamming different directions"): the game turns your way round within one picture, full speed left to full speed right. What you SEE goes on for a blink the old way and swings over (at most about 6 inches, gone after a tenth of a second); where you are, what hits you and how fast you react stay exactly as they were. Not during blows: those land where they land.
// Your own body on your own screen (user, 2026-12-31: "there's still that like momentum back and the camera follows that. I don't think we want that momentum to carry over to the camera"): the camera is fixed to where you are, without any delay, and the body hardly trails behind that spot.
// Leaning into the run moves head and chest 10 inches out of the middle: the hips go half of it the other way, so the trunk stays over the spot and you keep your place on the screen. The movement itself is the same; everybody else is drawn as before, and what hits you is measured without this shift (bodyshape.js).
const OWN_TRAIL = window.OT_ ?? 0.15, OWN_LEAN = window.OL_ ?? 0.6, OWN_W = window.OW_ ?? 30;
const ownPlace = (f, g, dt) => {
  const o = f._own || (f._own = { x: 0, z: 0, gx: null, gz: 0, w: 0, v: new V3() }), calm = f.alive && !f._roll && !f.has('down') && !(f._prone > 0.02) && f.yOff < 0.05 && !(f.act && f.act.kind !== 'swap' && f.act.kind !== 'drink'); o.w += ((calm ? 1 : 0) - o.w) * (1 - Math.exp(-dt * 10));
  let x = 0, z = 0; if (o.gx != null && o.w > 0.01) { // (how far the head stood out of the middle in the last picture, seen along the camera; the small sway of the steps stays)
    o.v.setFromMatrixPosition(f.head.matrixWorld); const hx = clamp(o.v.x - o.gx, -0.6, 0.6), hz = clamp(o.v.z - o.gz, -0.6, 0.6), s = Math.sin(G.camYaw), c = Math.cos(G.camYaw), big = (v) => v * v * v / (v * v + 0.004), rt = big(hz * s - hx * c), fw = big(hx * s + hz * c); x = -(fw * s - rt * c) * OWN_LEAN * o.w; z = -(fw * c + rt * s) * OWN_LEAN * o.w; }
  const e = 1 - Math.exp(-dt * OWN_W); o.x += (x - o.x) * e; o.z += (z - o.z) * e; g.position.x += o.x; g.position.z += o.z; o.gx = g.position.x; o.gz = g.position.z;
};
const weightOf = (f, at, dt) => {
  const w = f._inert || (f._inert = { x: f.pos.x, z: f.pos.z, vx: 0, vz: 0, ox: 0, oz: 0, ux: 0, uz: 0 }); if (!(dt > 1e-4)) { at.x += w.ox; at.z += w.oz; return; }
  const vx = (f.pos.x - w.x) / dt, vz = (f.pos.z - w.z) / dt, dx = vx - w.vx, dz = vz - w.vz, a = f.act, d = Math.hypot(dx, dz); w.x = f.pos.x; w.z = f.pos.z; w.vx = vx; w.vz = vz;
  if (Math.hypot(vx, vz) > 22 || !f.alive || f._near === false) { w.ox = w.oz = w.ux = w.uz = 0; w.vx = w.vz = 0; return; } // (set down somewhere else: nothing to carry)
  if (d > 0.4 && (!a || a.kind === 'dodge') && !f.has('stagger') && !f.has('down') && !f.has('stun')) { w.ux -= dx; w.uz -= dz; }
  const o = 27, e = Math.exp(-o * dt), qx = (w.ux + o * w.ox) * dt, qz = (w.uz + o * w.oz) * dt; w.ox = (w.ox + qx) * e; w.oz = (w.oz + qz) * e; w.ux = (w.ux - o * qx) * e; w.uz = (w.uz - o * qz) * e; const l = Math.hypot(w.ox, w.oz); if (l > 0.17) { w.ox *= 0.17 / l; w.oz *= 0.17 / l; } at.x += w.ox; at.z += w.oz;
};
const rollYaw = (f, yaw, dt) => {
  const sm = (x, a, b) => { const q = clamp((x - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); }, a = f.act, on = a && a.anim === 'roll' && a.kind === 'dodge' && a.dash; let r = f._ry; if (!on && !r) return yaw;
  if (on && (!r || r.a !== a)) r = f._ry = { a, y: f._ryw ?? yaw, now: f._ryw ?? yaw, v: 0 };
  const p = on ? clamp(a.t / a.dur, 0, 1) : 1; let to = yaw, w = 13, most = 7.5; // (coming up it turns to where you look: quick, but as fast as a person turns: 430 degrees a second at the most)
  if (on && p < 0.66) { const D = a.dash.dir; let rel = wrapAngle(Math.atan2(D.x, D.z) - r.y); if (r.back == null) { r.back = Math.abs(rel) > 2.1; } if (r.back) rel = wrapAngle(rel + Math.PI); if (r.s == null) r.s = Math.sign(rel) || 1; if (rel * r.s < -2.6) rel += r.s * TAU; to = r.y + rel * 0.85 * sm(p, 0, 0.2); w = 30; most = 9; }
  else if (!on && (a || f.blocking || f.aiming || f.charging)) { w = 30; most = 20; } // (a blow, a block or a shot faces its way at once)
  const x = wrapAngle(r.now - to), q = (r.v + w * x) * dt, e = Math.exp(-w * dt), nx = (x + q) * e; r.v = clamp((r.v - w * q) * e, -most, most); r.now += clamp(wrapAngle(to + nx - r.now), -most * dt, most * dt);
  if (!on && Math.abs(wrapAngle(r.now - yaw)) < 0.02) { f._ry = null; return yaw; } return r.now;
};
const rollBend = (dir, move, t, dt) => { if (move.x * move.x + move.z * move.z < 0.01 || t > ROLL.to) return; const w = wrapAngle(Math.atan2(move.x, move.z) - Math.atan2(dir.x, dir.z)); if (Math.abs(w) > 2.5) return; const u = clamp((t - 0.06) / 0.34, 0, 1), most = ROLL.bend * u * u * (3 - 2 * u); const a = clamp(w * 2.5, -most, most) * dt, c = Math.cos(a), s = Math.sin(a), x = dir.x; dir.x = x * c + dir.z * s; dir.z = dir.z * c - x * s; };
// how far round the body is at each share of the roll: a dive onto the hands, an even turn over the back, and up onto the feet with what is left of it
const ROLL_TURN = (() => { const X = [0, 0.08, 0.20, 0.30, 0.42, 0.54, 0.65, 0.76, 0.88, 1], Y = [0, 10, 62, 126, 206, 278, 330, 351, 359, 360].map(d => d / 57.29578), n = X.length, m = X.map((_, i) => (i === 0 || i === n - 1 ? 0 : (Y[i + 1] - Y[i - 1]) / (X[i + 1] - X[i - 1]))); return (p) => { p = clamp(p, 0, 1); let i = 0; while (i < n - 2 && p > X[i + 1]) i++; const h = X[i + 1] - X[i], t = (p - X[i]) / h, t2 = t * t, t3 = t2 * t; return Y[i] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + Y[i + 1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2); }; })(); // (8 m/s on average, running is 5.6: every roll gets you about one body length further than running)
// How much longer moves take than their written times: hit, blade path, sound, dash and pose all follow the move's own clock (act.t), so they stay together. Shots go off at once.
const PACE = { light: 1.15, heavy: 1.18, ability: 1.2 };
// switching weapons (user, 2026-12-31: "should be a little slower", and it always happens once pressed): until you can strike with the new one (was 0.15 s), and until you can switch again (was 0.35 s)
const SWAP = { draw: 0.27, again: 0.50 };
// ... and every weapon has its own weight on top (not for shots, a hold like Steadfast Guard, a roll or a swap). The greatsword (75 %) and the hatchet
// (100 %) are the two ends the user likes; the others sit between them: heavier than the hatchet, quicker than the greatsword.
// Basic hits stay quick; heavies and skills carry the weight.
const wp = (light, heavy, ability) => ({ light, heavy, ability });
const AIR = { gaxe: { slash: 'axeSwing', heavySwing: 'axeHeavy' }, hammer: { slash: 'hamSwing', heavySwing: 'hamHeavy' } }; // (the big ones push more air)
const WEAPON_PACE = { gsword: wp(0.75, 0.75, 0.75), gaxe: wp(0.81, 0.82, 0.87), hammer: wp(0.92, 0.92, 0.92), spear: wp(1.04, 0.72, 0.85), sns: wp(0.95, 0.85, 0.85), fire: wp(0.9, 0.85, 0.85), life: wp(0.9, 0.85, 0.85), ice: wp(0.9, 0.85, 0.85), void: wp(0.92, 0.85, 0.85) }, slowOf = (wid, kind) => (WEAPON_PACE[wid] && WEAPON_PACE[wid][kind]) || 1;
// How long after its last blow a skill holds you before the next attack or the next skill can start, in real seconds (user, 2026-12-27: "a lot of attacks happen too fast after a skill", "hammer should easily be one of the slowest"). On the user's clips
// the next light attack with a hatchet starts about 0.6 s after a skill has landed. Rolling out of it and changing weapons stay quick, and a thrown axe still lets the next move out at once (user, 2026-12-25).
const HEFT = { hatchet: [0.32, 0.2], sns: [0.34, 0.22], spear: [0.35, 0.24], gsword: [0.4, 0.26], gaxe: [0.45, 0.3], hammer: [0.55, 0.36] }, HEFT_LOOK = { hatchet: 0.5, sns: 0.5, spear: 0.52, gsword: 0.6, gaxe: 0.68, hammer: 0.85 }; // (a third shorter since 2026-12-29: "prioritise a extremly fluid game and combat". LOOK: how long the weapon takes to come back up if you do nothing else) // (starting numbers, to be changed as people play; ranged and magic weapons are not in here: they stay as quick as they were)
// Skills after which you are free the moment they are over: no heavy-weapon pause, attack, skills and block at once (user, 2026-12-29: "once its done i need to be able to attack / use abilities"). By the name of the move, so that a guest knows it too
const OPEN_AT = { get dashspin() { return DASH_SPIN.stop; } }, opened = (a) => !!a && a.kind === 'ability' && a.t >= (OPEN_AT[a.anim] ?? 99);
const lastBlow = (a) => a.events.length ? Math.max(...a.events.map(e => e.at)) : 0, heft = (f, a, i) => { if (a._st && typeof SkillTune !== 'undefined' && SkillTune.has(a._st, i ? 'heftSk' : 'heft')) return a._st[i ? 'heftSk' : 'heft'] * pace(a); return (OPEN_AT[a.anim] != null ? 0 : a.wid !== f.wid || flung(f, a) || !HEFT[a.wid] ? (i ? 0 : 0.12) : HEFT[a.wid][i] * pace(a)); }, heavyYet = (f, a) => !!(a && a.kind === 'ability' && a.events.length && a.t < lastBlow(a) + heft(f, a, 1));
const FEINT = 0.15; // after calling off a heavy attack: this long until the next swing (s)
const pace = (a) => (a.anim === 'shoot' || a.anim === 'brace' ? 1 : (a.slow || 1) / (PACE[a.kind] || 1));
const rollSpeed = (() => { const h = (u) => 0.8 + 0.45 * Math.sin(Math.PI * Math.pow(u, 0.62)); let s = 0; for (let i = 0; i < 200; i++) s += h((i + 0.5) / 200) / 200; return (u) => h(clamp(u, 0, 1)) / s; })();
// How fast you can walk during a move: held back while it winds up and hits, then your legs come back during the follow-through
const inTail = (a) => !!(a && a.tail && a.t >= a.tail.from); // the end of a spin, where you already walk and turn freely
// A skill that is not locked in one direction: it turns with the camera, and its advance goes where you look, or where the movement keys point
// (slower to the sides, slowest backward). Bots turn after their target, but slowly enough to be sidestepped.
function guideAct(f, a, dt) {
  const g = a.guide, own = f.isPlayer || f.human; if (a.t > g.to) return;
  f.yaw += turnStep(wrapAngle((g.cross && own ? crossYaw(f, g.cross) : own ? f.aimYaw ?? f.faceYaw : f.faceYaw) - f.yaw), dt, own ? 20 : 3);
  const d = a.dash; if (!d || d.dirVec || a.kind === 'stance') return; if (d.base == null) d.base = d.speed;
  const keys = own && f.moveDir.lengthSq() > 0.01, off = keys ? Math.abs(wrapAngle(Math.atan2(f.moveDir.x, f.moveDir.z) - f.yaw)) : 0;
  d.dir = keys ? f.moveDir.clone().normalize() : fwd(f.yaw); d.speed = d.base * (off > 2 ? 0.45 : off > 1.1 ? 0.75 : 1); if (keys && g.idle) d.speed = 0; // (idle: only pushes on while you hold no key)
  for (const e of G.targets(f)) { const x = e.pos.x - f.pos.x, z = e.pos.z - f.pos.z, m = Math.hypot(x, z); if (m < 1.35 && (x * d.dir.x + z * d.dir.z) > m * 0.5) d.speed = 0; } // (stops at the enemy instead of sliding past them)
}
// Most skills plant your feet while you cast them, from the start until the last hit; then your legs come back (user, 2026-12-24). Free to walk: the ones made for moving, and small things thrown in passing.
const BEND = { spear: 0.25, gaxe: 0.45 }; // (how much the back folds over a light attack: 46 degrees with the great axe, and the spear was pushed out of a stoop. The rest of the weight goes through hips and knees. user, 2026-12-31)
const ROAMS = new Set(['gaxe_3', 'hatchet_3', 'musket_1', 'musket_8', 'void_2']);
// a thrown hatchet: the next skill comes out the moment the axe has left the hand (user, 2026-12-25); a jump that is still going carries on under it
const flung = (f, a) => f.wid === 'hatchet' && isThrow(a.anim) && a.events.length > 0 && a.events.every(e => e.done);
const carryOn = (f, was, a) => { const d = was && was.dash; if (!d || !a || a === was || a.dash || was.t >= d.to || !flung(f, was)) return; const to = d.to - was.t; a.dash = { ...d, from: 0, to, dist: d.speed * to }; if (was.iframes && was.iframes[1] > was.t) a.iframes = [0, Math.min(to, was.iframes[1] - was.t)]; };
const plantAct = (a, ab, f) => { if (!a || (a._st && typeof SkillTune !== 'undefined' && SkillTune.has(a._st, 'moveMul')) || a.stuck || a.kind !== 'ability' || !a.events.length || a.free || a.up || a.jump || ROAMS.has(ab.id) || (a.moveMul ?? 0.35) >= 0.85) return; a.moveMul = 0; a.planted = true; if (a.sweep && !a.dash && a.sweep.arc <= 200) a.dash = { dist: 0.9, from: 0, to: a.sweep.at, near: 1.25, dir: fwd(f.yaw), speed: 0.9 / a.sweep.at }; }; // (a cut to the front takes one step into it)
const followMove = (a) => {
  if (a._st && typeof SkillTune !== 'undefined' && SkillTune.has(a._st, 'moveMul')) return a.moveMul;
  if (a.still) return 0; if (a.stuck) return a.moveMul;
  if (a.planted && a.t < 0.08) return 0.5 * (1 - a.t / 0.08); // (one last short step instead of a dead stop)
  if (a.hold && a.t < a.hold * pace(a)) return 0; // (stands still for the first moment: the scream)
  if (inTail(a)) return a.tail.mul;
  const m = a.moveMul ?? 0.35; if (!['light', 'heavy', 'ability'].includes(a.kind) || !a.events.length || m >= 0.85 || a.onEnd) return m;
  const from = Math.max(a.events[a.events.length - 1].at + 0.07, a.dash ? a.dash.to : 0);
  if (a.kind === 'light' && a.sweep && !window.OLDWALK && (a.t <= from || a.stay)) return 0; // (user, 2026-12-30: "while light attacking you should only be moving forward because of the attack distance": the step of the blow, and no walking on top of it)
  return a.t <= from || a.dur <= from ? m : m + (0.85 - m) * clamp((a.t - from) / (a.dur - from), 0, 1);
};
// Fighting slows you down: at most this share of your running speed during an attack or skill, and after a basic hit for a moment more, so a
// string of attacks stays slow. Shots and throws weigh more than blades. (The musket only while the shot goes off: reloading never slows.)
const FIGHT_SLOW = { melee: 0.68, ranged: 0.48, after: 0.3, back: 0.8 }; // (back: going backwards while you block or aim, see backsOff. Everything else, melee swings too, backs away at its own speed: user, 2026-12-25)
// aiming = the aim button, and for what shoots without one: a shot on its way, being charged, or just fired
const backsOff = (f) => f.blocking || f.aiming || (f.act && f.act.anim === 'jvAim') || (f.wid !== 'hatchet' && shoots(f) && (f.charging || f.prep || (f.act ? f.act.kind === 'light' || f.act.kind === 'heavy' : f.fightT > 0)));
const STEEL = new Set(['gsword', 'hatchet', 'spear', 'sns', 'gaxe', 'hammer', 'rapier', 'daggers', 'flail']);
const CASTERS = ['fire', 'life', 'ice', 'void'];
// Character size: the whole model is drawn at this scale; hit capsule, chest point, camera and nameplates follow it.
const MODEL_S = 0.9775; // (user, 2026-12-30: "make them like 15% bigger"; it was 0.85. Steps, blade reach, camera height, name plates and the capsule that is hit follow from it)
const leapOf = (a) => (a.dash && a.dash.to > 0.1 ? { from: a.dash.from ?? 0.1, to: a.dash.to } : { from: 0.10, to: Math.max(0.2, a.dur - 0.2) }); // (when a leap leaves the ground and comes down; other screens only know how long it is)
const spinK = (x) => 0.45 * x + 0.55 * x * x * (3 - 2 * x), AX_TURNS = (hits) => (hits > 1 ? Math.round(hits * 0.6) : 1); // how a whole turn of the body goes: it swings in and out, quickest in the middle; and how many turns a spin with several hits has
const WEAPON_SIZE = { gsword: 0.96, gaxe: 0.92, hammer: 0.92, spear: 0.91, sns: 0.98, hatchet: 0.7 }, SHIELD_SIZE = 0.9; // real sizes next to a person of 5'9": greatsword 5'9", great axe and hammer 5'5", spear 7'6", sword 3'4", hatchet 1'5" (how far a hit reaches is in swing.js and does not depend on it)
const WAIST = 1.05, ARM_A = 0.32, ARM_B = 0.31; // the waist's height; shoulder to elbow, elbow to hand

function stdMat(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0.05, envMapIntensity: o && o.metalness > 0.4 ? 0.95 : 0.3 }, o || {})); }
function box(w, h, d, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = true; return m; }
function cyl(rt, rb, h, mat, seg) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), mat); m.castShadow = true; return m; }

const EQ = [0.5, 0.65, 0.8, 1], FQ = [0.3, 0.6, 0.85]; // (where along the upper arm and the forearm the chest is looked for)
class Fighter {
  constructor(team, wids, name, isPlayer, picks, look) {
    if (!Array.isArray(wids)) wids = [wids];
    this.id = FIGHTER_ID++; this.team = team; this.wids = wids; this.wi = 0; this.wid = wids[0]; this.W = WEAPONS[this.wid];
    this.name = name; this.isPlayer = isPlayer; this.look = Look.parse(look || (isPlayer ? Purse.look : Look.bot())); // (skins.js)
    // health comes from both weapons you carry (heavier kit = more health)
    this.maxHp = Math.round(1240 * wids.reduce((s, w) => s + (WEAPONS[w].hpMul || 1), 0) / wids.length); this.radius = 0.50;
    this.cdsBy = {}; for (const w of wids) this.cdsBy[w] = { q: 0, r: 0, f: 0 };
    this.cds = this.cdsBy[this.wid]; this.swapCd = 0;
    // the three abilities brought for each weapon (the player's picks from the menu, bots pick their own)
    // (weapons with a skill tree: the picks are the nodes learned, and the tree's passives come along in hk)
    this.kit = {}; this.hk = {}; this.nodes = {};
    for (const w of wids) {
      let ids = picks ? picks[w] : isPlayer ? (G.loadout && G.loadout[w]) : botPicks(w);
      if (TREES[w]) { ids = cleanTree(w, ids); if (!ids.length && !(isPlayer && !picks && (G.treeSeen || {})[w])) ids = starterTree(w); this.kit[w] = treeKit(w, ids); } else this.kit[w] = kitFor(w, ids);
      this.nodes[w] = TREES[w] ? ids : null; this.hk[w] = treeHooks(w, TREES[w] ? ids : []);
    }
    this.pos = new V3(); this.knock = new V3(); this.velEst = new V3(); this.prevPos = new V3();
    this.moveDir = new V3(); this.aimDir = new V3(0, 0, 1); this.aimPoint = new V3();
    this.yaw = 0; this.faceYaw = 0; this.dmgMul = 1; this.ctrl = null; this.walk = 0; this.st = {};
    this.stats = { kills: 0, deaths: 0, assists: 0, dmg: 0, heal: 0 }; this.hurtBy = {};
    this.buildModel();
  }
  chest() { return new V3(this.pos.x, this.pos.y + DUCK.chest[this.low] * MODEL_S, this.pos.z); }
  has(k) { const s = this.st[k]; return !!(s && s.t > 0); }
  // nothing can touch it right now: a roll, or a skill that says so
  untouchable() { const a = this.act; return !!(a && a.iframes && a.t >= a.iframes[0] && a.t <= a.iframes[1]); }
  addStatus(k, t, data) {
    if (HARM.has(k) && this.act && this.act.kind === 'dodge' && this.untouchable()) return;
    if (this.has('defiant') && (k === 'stun' || k === 'root' || k === 'slow')) return;
    const s = this.st[k];
    if (s && s.t > t && !data) return;
    if (k === 'slow' && s && s.t > 0 && data) { data = Object.assign({}, data, { mul: Math.min(data.mul ?? 1, s.mul ?? 1) }); t = Math.max(t, s.t); } // (slows: the strongest one, for as long as the longest one: user, 2026-12-25)
    this.st[k] = Object.assign({ t, max: t }, data || {}); // max = full duration, for the timer bar on the buff/debuff box
  }
  reset(p, yaw) {
    this.st = {}; this._upT = 0; this.hurtBy = {};
    this.hp = this.maxHp; this.stamina = 100; this.mana = 100; this.alive = true; this.act = this.mole = this.aimJ = this.flameA = this._tauntQ = null; this.keyHeld = null; this.winded = this.dry = false; this.buffer = this.ibuf = null; this.line = []; this.netLine = '';
    for (const w of this.wids) this.cdsBy[w] = { q: 0, r: 0, f: 0 };
    this.swapCd = 0; this.applyWeapon(0); this.potions = 3; this.potionCd = 0; this.healing = null; this.st = {}; this.combo = 0; this.lastLight = -9; this._swEnd = 0; this.drawn = false;
    this.reload = 0; this.axeCd = 0; this.staminaDelay = 0; this.rmb = false; this.blocking = false; this.aiming = false; this.channeling = false; this.charging = false;
    this.low = this._lo = this._rise = this._wasLow = 0; this.deathT = 0; this.yOff = 0; this.vy = 0; this.flash = 0; this.lastHitBy = null;
    this.pos.copy(p); this.pos.y = groundH(p.x, p.z); this.under = this.pos.y; this.onWall = false; this.prevPos.copy(this.pos); this.knock.set(0, 0, 0);
    this.yaw = this.faceYaw = yaw; this._vy = null; this.moveDir.set(0, 0, 0); if (this.mvV) this.mvV.set(0, 0, 0);
    Tree.start(this);
    this.group.visible = true; this.group.rotation.set(0, yaw, 0); this.group.position.copy(this.pos); if (this.blob) this.blob.visible = true;
    this.setOpacity(1);
    if (this.gone) { this.alive = false; this.hp = 0; this.group.visible = false; } // (a vacant place in the empty war)
  }

  // ---------------- model ----------------
  buildModel() {
    const tc = TEAM_COLORS[this.team];
    const skin = stdMat(new THREE.Color(TONES[this.look.tone]).convertSRGBToLinear().multiplyScalar(1.12).getHex(), { roughness: 0.62 });
    const cloth = stdMat(tc, { roughness: 0.8 });
    const armor = stdMat(dyeOf(this, 'armor', 0x7a7f88), { roughness: 0.35, metalness: 0.75 });
    const leather = stdMat(dyeOf(this, 'leather', 0x5a3d28), { roughness: 0.9 });
    const dark = stdMat(dyeOf(this, 'dark', 0x2b2620), { roughness: 0.9 });
    const gold = stdMat(dyeOf(this, 'gold', 0xd8b25a), { roughness: 0.35, metalness: 0.8 });
    this.mats = Weather.list([skin, cloth, armor, leather, dark, gold]); // (worn and lit like the place: weather.js)

    const g = this.group = new THREE.Group(); g.scale.setScalar(MODEL_S * Human.SIZE * Self.tall(this.look));
    const body = this.body = new THREE.Group(); g.add(body);
    // everything above the belt turns and leans on its own (hips and shoulders apart); parts keep their body coordinates inside
    const upper = this.upper = new THREE.Group(); upper.position.y = WAIST; body.add(upper);
    const up = new THREE.Group(); up.position.y = -WAIST; upper.add(up);
    const cloth2 = stdMat(new THREE.Color(tc).multiplyScalar(0.55).getHex(), { roughness: 0.9 }); // darker team cloth (trousers, sleeves)
    const wood = stdMat(0x6b4426, { roughness: 0.8 }); this.mats.push(cloth2, wood);
    this.buildOutfit({ body, up, skin, cloth, cloth2, armor, leather, dark, gold, wood, tc }); // the figure and its clothes: outfit.js
    // health potions on the belt: one bottle disappears per potion drunk
    const makePot = (s) => { const p = new THREE.Group(); for (const q of Paint.part(this, 'pot', Paint.of(this), p)) q.scale.setScalar(s); return p; };
    this.beltPots = [[0.21, 0.98, 0.1], [0.24, 0.98, -0.04], [-0.23, 0.98, -0.06]].map(([x, y, z]) => { const p = makePot(Real.on ? 0.6 : 0.9); p.position.set(x, y, z); body.add(p); return p; });
    if (this.capeC) this.hung = [...this.beltPots.map((o, i) => [o, [1.13, 1.7, -1.83][i], 0.955, 0.042]), ...(this.book ? [[this.book, 2.05, 0.96, 0.03]] : [])].map(([o, t, y, fat]) => ({ o, y, fat, sx: Math.sin(t), cz: Math.cos(t), r: 0.245 })); // (they lie against the skirt: cloth.js)
    this.handPot = makePot(1.3); this.handPot.visible = false;
    this.armL.userData.anchor.add(this.handPot); this.handPot.position.set(0, -0.02, 0.08); this.handPot.rotation.x = Math.PI;
    // weapons (both are built; only the one in hand is shown)
    const hold = this.hold = new THREE.Group(); hold.rotation.order = 'YXZ'; hold.position.set(-0.08, 1.2, 0.32); { const w = new THREE.Group(), k = this.upper.scale.x; w.position.y = WAIST * (1 - k); w.scale.setScalar(k); w.add(hold); this.body.add(w); } /* (the weapon goes with the chest: as large as before, human.js LEGS) */
    this.wsets = {};
    for (const w of this.wids) {
      const ws = this.wsets[w] = this.buildWeapon(w, armor, leather, gold, dark), k = WEAPON_SIZE[w];
      if (k && ws.twohand) { ws.roots[2].scale.setScalar(k); ws.grips = ws.grips.map(z => z * k); ws.gk = k; } else if (k && ws.blade) ws.blade.scale.setScalar(k);
      if (ws.shield && w === 'sns') ws.shield.scale.setScalar(SHIELD_SIZE);
    }
    this.applyWeapon(0);
    // team ring and status visuals
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.64, 32), new THREE.MeshBasicMaterial({ color: tc, transparent: true, opacity: 0.75, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring); this.ring = ring;
    // soft contact shadow so fighters look grounded even in shade
    if (!Fighter.blobTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); Fighter.blobTex = new THREE.CanvasTexture(c); }
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: Fighter.blobTex, transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; g.add(blob); this.blob = blob;
    const stars = this.stars = new THREE.Group(); stars.position.y = 2.25; g.add(stars);
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: 0xffe24a })); s.position.set(Math.cos(i * 2.1) * 0.3, 0, Math.sin(i * 2.1) * 0.3); stars.add(s); }
    stars.visible = false;
    const root = this.rootFx = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: 0x8a6a3a }));
    root.rotation.x = Math.PI / 2; root.position.y = 0.2; root.visible = false; g.add(root);
    g.add(this.aura = Ward.mesh()); // (ward.js)
    // all parts of a joint that share a material become one mesh, with one thin dark outline (outfit.js)
    this.outlineMat = new THREE.MeshBasicMaterial({ color: 0x15100b, side: THREE.BackSide });
    Paint.all(this); this.drawCalls = bakeParts(body, new Set(this.mats), this.outlineMat, new Set([this.cape, this.skirt, this.handPot, ...this.beltPots, ...(this.cloths || []).map(c => c.mesh), this.book])); this.makeGrit();
  }

  // Bends one arm so its hand is at (x, y, z) in body space: shoulder, elbow (down and a little out), hand.
  armTo(arm, x, y, z) {
    const t = Fighter._ik || (Fighter._ik = { v: new V3(), u: new V3(), f: new V3(), p: new V3(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), x: new V3(), y: new V3(), z: new V3() });
    const A = this.armLen ? this.armLen[0] : ARM_A, B = this.armLen ? this.armLen[1] : ARM_B; // (the connected body has its own arm lengths: human.js)
    const v = t.v.set(x, y - WAIST, z).applyQuaternion(t.q.copy(this.upper.quaternion).invert()); v.y += WAIST; v.sub(arm.position);
    let d = v.length(); if (d < 1e-3) return;
    v.divideScalar(d); d = clamp(d, 0.12, (A + B) * (this._cap || 0.995));
    const ca = clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const pole = t.p.set(arm.position.x > 0 ? 0.55 : -0.55, -1, -0.45); pole.addScaledVector(v, -pole.dot(v));
    { const k = 1 - pole.length() / 0.45; if (k > 0) { const o = t.x.set(arm.position.x > 0 ? 1 : -1, 0.2, -0.6); o.addScaledVector(v, -o.dot(v)); pole.addScaledVector(o, k * 0.6); } } // (the hand lies right where the elbow would point: then it has no side of its own and flips to and fro; out and back it goes)
    const up = arm === this.armR && this.wid === 'musket' && this._mgun && this._cradle && !(this._prone > 0) ? clamp(this._mgun.w, 0, 1) * this._mgun.c : 0; if (up > 0.01) { const o = t.x.set(-0.85, -0.62, -0.22); o.addScaledVector(v, -o.dot(v)); pole.lerp(o, up).addScaledVector(v, -pole.dot(v)); } // (aiming: the right elbow out and somewhat down, as with a rifle; level with the shoulder it hid the face when aiming up)
    const slung = arm === this.armR && this.wid === 'musket' && this._mgun && this._cradle && !(this._prone > 0) ? (1 - clamp(this._mgun.w, 0, 1)) * this._mgun.c : 0; if (slung > 0.01) { const o = t.x.set(-0.95, -0.80, -0.12); o.addScaledVector(v, -o.dot(v)); if (o.lengthSq() > 0.02) pole.lerp(o.normalize(), slung * 0.95).addScaledVector(v, -pole.dot(v)); } // (carried low, the right elbow points down and out, half way. It stood out level with the shoulder: user, 2026-12-30, "awkwardness on how the weapon is being held")
    if (arm === this.armL && this.wid === 'musket' && this._mgun && this._cradle && !(this._prone > 0)) { const o = t.x.set(0.18, -1, -0.02); o.addScaledVector(v, -o.dot(v)); if (o.lengthSq() > 0.02) pole.lerp(o.normalize(), 0.85 * this._mgun.c).addScaledVector(v, -pole.dot(v)); } // (the left elbow under the gun: it carries the weight)
    if (this.wid === 'spear' && this._cradle && this._cradle.R && !(this._prone > 0)) { const o = arm === this.armR ? t.x.set(-1, -0.30, -0.32) : t.x.set(0.5, -1, -0.05); o.addScaledVector(v, -o.dot(v)); if (o.lengthSq() > 0.02) { o.normalize(); pole.lerp(o, 0.85).addScaledVector(v, -pole.dot(v)); } } // (a spear in both hands: the back elbow out to the side from the hip to the end of the thrust, the front one low under the shaft; so the forearms cross it and the wrists stay straight)
    pole.normalize();
    { const k = this._prone || 0; if (this.skel && k < 0.98 && up < 0.5 && slung < 0.5) this.elbow(arm, v, d, ca, sa, A, B, pole); if (k > 0) { const o = t.x.set(arm.position.x > 0 ? 1 : -1, -0.45, 0.25), E = this._elb && this._elb[arm === this.armR ? 'R' : 'L']; if (E) { o.set(E[0], E[1] - WAIST, E[2]).applyQuaternion(t.q); o.y += WAIST; o.sub(arm.position); } o.addScaledVector(v, -o.dot(v)).normalize(); pole.lerp(o, lowSm(k, 0, 0.9)).addScaledVector(v, -pole.dot(v)).normalize(); } } // (lying down: the elbows out to the side, on the ground)
    if (this._fk > 0 && arm === this.armL && !this.handPot.visible) { const o = t.x.copy(this._fe); o.x += 0.15; o.z -= 0.55; /* (an elbow points backward: on an arm that hangs, the recorded direction lies along the arm itself and its side was pure chance) */ o.addScaledVector(v, -o.dot(v)); const l = o.length(); if (l > 0.03) pole.lerp(o.divideScalar(l), this._fk * 0.9 * clamp((l - 0.03) / 0.25, 0, 1)).addScaledVector(v, -pole.dot(v)).normalize(); } // (moves.js: the free arm's elbow)
    const u = t.u.copy(v).multiplyScalar(ca).addScaledVector(pole, sa); // along the upper arm
    const f = t.f.copy(v).multiplyScalar(d).addScaledVector(u, -A).divideScalar(B); // along the forearm
    const c = clamp(u.dot(f), -1, 1);
    t.y.copy(u).negate(); t.z.copy(f).addScaledVector(u, -c); if (t.z.lengthSq() < 1e-6) t.z.copy(pole).negate(); t.z.normalize(); t.x.crossVectors(t.y, t.z);
    arm.quaternion.setFromRotationMatrix(t.m.makeBasis(t.x, t.y, t.z));
    arm.userData.low.rotation.x = -Math.acos(c);
  }
  // The elbow swings around the line from shoulder to hand until upper arm and forearm clear the chest (the trunk's shape: human.js). [pole] = where it points; it is turned here.
  elbow(arm, v, d, ca, sa, A, B, pole) {
    const D = arm.userData, k = Fighter._el || (Fighter._el = { q: new V3(), e: new V3(), f: new V3() }), side = k.q.crossVectors(v, pole), S = arm.position, fem = this.look && this.look.body === 1;
    if (D.elT !== G.time) {
      const step = clamp(G.time - (D.elT || 0), 0, 0.1), was = D.el || 0; D.elT = G.time; let best = 0, low = 1e9, bi = 0; D.bad = 0; const X = this._cradle && this._shaft && this._cradle[arm === this.armR ? 'R' : 'L'] ? (k.ax || (k.ax = new V3())).copy(this._shaft).applyQuaternion((k.iq || (k.iq = new THREE.Quaternion())).copy(this.upper.quaternion).invert()) : null; const C = Fighter._ec || (Fighter._ec = new Array(17).fill(0));
      for (let i = -8; i <= 8; i++) {
        const w = i * 0.3, c = Math.cos(w), s = Math.sin(w), e = k.e.copy(v).multiplyScalar(ca).addScaledVector(pole, sa * c).addScaledVector(side, sa * s); let bad = 0;
        for (const q of [0.55, 0.8, 1]) bad = Math.max(bad, Human.depth(fem, S.x + e.x * A * q, S.y + e.y * A * q, S.z + e.z * A * q) + 0.07);
        const f = k.f.copy(v).multiplyScalar(d).addScaledVector(e, -A); for (const q of [0.3, 0.6, 0.85]) bad = Math.max(bad, Human.depth(fem, S.x + e.x * A + f.x * q, S.y + e.y * A + f.y * q, S.z + e.z * A + f.z * q) + 0.06);
        const cost = bad * 22 + (X ? Math.max(0, Math.abs(f.dot(X)) / B - 0.74) * 1.6 : 0) /* (a forearm that lies along the shaft would have to fold the wrist: the elbow swings out until they cross) */ + Math.abs(w) * 0.22 + Math.abs(w - was) * 0.12 + Math.max(0, e.y + 0.1) * 1.5; C[i + 8] = cost; if (cost < low) { low = cost; best = w; bi = i + 8; D.bad = bad; }
      }
      if (bi > 0 && bi < 16) { const a = C[bi - 1], b = C[bi + 1], q = a - 2 * low + b; if (q > 1e-6) best += 0.3 * clamp(0.5 * (a - b) / q, -0.5, 0.5); } // (between two of the tried places)
      D.best = best; const o = this.act ? 40 : 18, e = Math.exp(-o * step), g = was - best, h = ((D.elV || 0) + o * g) * step; D.el = best + (g + h) * e; D.elV = ((D.elV || 0) - o * h) * e; // (it swings there without a jerk, else the elbow quivers between two places)
    }
    const goal = (k.g || (k.g = new V3())).copy(pole).multiplyScalar(Math.cos(D.best || 0)).addScaledVector(side, Math.sin(D.best || 0)); if (D.el) pole.multiplyScalar(Math.cos(D.el)).addScaledVector(side, Math.sin(D.el));
    // (however the arm lies: the elbow itself goes round at most this fast, it never flips over in one frame, and it gathers speed and slows down softly: when the hand passes right below the shoulder the elbow has no side of its own, and it would twitch)
    if (D.ptT !== G.time) { D.ptS = clamp(G.time - (D.ptT ?? -9), 0, 1); D.ptMost = D.ptS * 17 + 0.015; D.ptV0 = D.ptS > 0.2 ? 0 : D.ptV || 0; D.ptT = G.time; D.p0 = D.p0 || new V3(); if (D.p1) D.p0.copy(D.p1); else { D.p1 = new V3().copy(pole); D.p0.copy(pole); } }
    const o = k.e.copy(D.p0).addScaledVector(v, -D.p0.dot(v)); if (o.lengthSq() > 0.02) { o.normalize(); const an = Math.atan2(k.f.crossVectors(o, pole).dot(v), o.dot(pole)); { const r = this.act ? 60 : 24, s = D.ptS, e = Math.exp(-r * s), h = (D.ptV0 - r * an) * s; const w = s > 0.2 ? an : clamp(an + (h - an) * e, -D.ptMost, D.ptMost); D.ptV = s > 0.2 || s < 1e-5 ? 0 : clamp((D.ptV0 - r * h) * e, -17, 17); k.f.crossVectors(v, o); pole.copy(o).multiplyScalar(Math.cos(w)).addScaledVector(k.f, Math.sin(w)); } }
    // on its way from one free place to the other the elbow would go through the chest: there it looks for the freest place within its reach, on whichever side, as fast as it takes (user, 2026-12-30: "need to prevent arm clipping chest")
    const inside = (p) => { let m = 0; const ux = v.x * ca + p.x * sa, uy = v.y * ca + p.y * sa, uz = v.z * ca + p.z * sa; for (let i = 0; i < 4; i++) { const q = A * EQ[i]; m = Math.max(m, Human.depth(fem, S.x + ux * q, S.y + uy * q, S.z + uz * q) + 0.05); } const fx = v.x * d - ux * A, fy = v.y * d - uy * A, fz = v.z * d - uz * A; for (let i = 0; i < 3; i++) { const q = FQ[i]; m = Math.max(m, Human.depth(fem, S.x + ux * A + fx * q, S.y + uy * A + fy * q, S.z + uz * A + fz * q) + 0.045); } return m; };
    if (inside(pole) > 0.02) { const a = (k.a || (k.a = new V3())).copy(pole), b = (k.b || (k.b = new V3())).crossVectors(v, a), t = k.t || (k.t = new V3()), an = Math.atan2(k.f.crossVectors(a, goal).dot(v), a.dot(goal)), most = clamp(D.ptS, 0, 0.05) * (this.act ? 30 : 14); let low = 1e9, best = 0; for (let i = -6; i <= 6; i++) { const w = most * i / 6; t.copy(a).multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)); const c = inside(t) + Math.abs(wrapAngle(an - w)) * 0.006 + Math.abs(w) * 0.004; if (c < low) { low = c; best = w; } } if (best) pole.copy(a).multiplyScalar(Math.cos(best)).addScaledVector(b, Math.sin(best)); }
    D.p1.copy(pole);
  }
  // Turns something held in a hand so that it points the way [q] does in body space
  aimHeld3(obj, arm, q) {
    const c = Fighter._hq || (Fighter._hq = new THREE.Quaternion());
    c.copy(this.upper.quaternion).multiply(arm.quaternion).multiply(arm.userData.low.quaternion).invert();
    obj.quaternion.copy(c).multiply(q);
  }
  // Both hands onto the weapon (grips = distances along it, right hand first), or the right hand and the blade in it
  // An arm is never locked straight while nothing is being struck (user, 2026-12-30: "We need to fix the joints to make it look natural"): what both hands hold comes a little toward the shoulder that would have to stretch,
  // and a hand on its own stops short. During a move the arms may stretch as the move wants it
  easeArms() {
    const now = G.time, dt = clamp(now - (this._ezT ?? now - 1), 0, 1), free = this.act && !['swap', 'drink', 'dodge'].includes(this.act.kind); this._ezT = now; const k = this._ezK = lerp(this._ezK ?? 1, free || this.aiming || this._prone > 0.02 ? 0 : 1, 1 - Math.exp(-dt * 9)), L = this.armLen ? this.armLen[0] + this.armLen[1] : ARM_A + ARM_B, most = lerp(0.995, 0.935, k); this._cap = 0;
    if (!(this.twohand && this.grips) || this.free) { this._cap = lerp(0.995, 0.95, k); return; } if (k < 0.02) return;
    const h = this.hold, T = Fighter._ezV || (Fighter._ezV = { v: new V3(), s: new V3(), q: new THREE.Quaternion(), m: new V3() }), m = T.m.set(0, 0, 0);
    for (let n = 0; n < 4; n++) for (const [arm, g] of [[this.armR, this.gripAt ?? this.grips[0]], [this.armL, this.gripL ?? this.grips[1]]]) {
      if (arm === this.armL && (this.handPot.visible || this._one > 0)) continue; T.s.copy(arm.position); T.s.y -= WAIST; T.s.applyQuaternion(this.upper.quaternion); T.s.y += WAIST; // (the shoulder where the chest has it)
      T.v.set(0, 0, g).applyQuaternion(h.quaternion).add(h.position).add(m).sub(T.s); const d = T.v.length(), over = d - L * most; if (over > 0) m.addScaledVector(T.v, -over / d); }
    if (m.length() > 0.16) m.setLength(0.16); h.position.addScaledVector(m, k);
  }
  reachGrips() {
    if (!this.alive) return; this.easeArms();
    const M = MELEE[widM(this)], a = this.act, v = Fighter._gv || (Fighter._gv = new V3()), h = this.hold, busyL = this.handPot.visible;
    if (this.twohand && this.grips) {
      const slide = this.wid === 'spear' && !!(this.act || this.charging) && !(this.act && /^(jv|throw|javelin)/i.test(this.act.anim)) && !this.aimJ && !(this._sw && /^(sp[ABC]|stabH)$/.test(this._sw.name)) && !(this._thrT > G.time) ? -Math.max(0, h.position.z - 0.12) * 0.75 * (1 - clamp(((this._thrT || -9) + 0.4 - G.time) / 0.4, 0, 1)) : 0; // the hands slide back along the shaft on a long stab
      const F = this.free || {}; v.set(0, 0, (this.gripAt ?? this.grips[0]) + slide).applyQuaternion(h.quaternion).add(h.position); if (F.R) v.set(...F.R); this.armTo(this.armR, v.x, v.y, v.z);
      if (!busyL) { v.set(0, 0, (F.R && !this.gun ? 0.2 : this.gripL ?? this.grips[1]) + slide).applyQuaternion(h.quaternion).add(h.position); if (F.L) v.set(...F.L); else if (this._one > 0) { const l = this._lh, o = this._one; v.set(lerp(v.x, l[0], o), lerp(v.y, l[1], o), lerp(v.z, l[2], o)); } this.armTo(this.armL, v.x, v.y, v.z); } // (_one: the left hand lets go and swings along)
    } else if (M) {
      this.armTo(this.armR, h.position.x, h.position.y, h.position.z);
      if (this.blade) this.aimHeld3(this.blade, this.armR, h.quaternion);
    } else { this._cap = 0; if (this._ezK > 0.02) for (const m of [this.armR, this.armL]) { const l = m.userData.low; if (l && l.rotation.x > -0.42) l.rotation.x = lerp(l.rotation.x, -0.42, this._ezK); } return; }
    if (busyL || (M && !this.twohand)) {
      const l = this._lh, Q9 = this.shield && this._shM; const A9 = (this.shield && this._shA) || [0, 0, 0, 0, 0]; { const t9 = Fighter._t9 || (Fighter._t9 = new V3()); t9.set(l[0] + A9[0], l[1] + A9[1], l[2] + A9[2]); if (Q9) { t9.x += Q9[3]; t9.y -= Q9[2]; t9.z += Q9[3]; } if (this.shield && this._shF) { t9.y -= WAIST; t9.applyQuaternion(this._shF); t9.y += WAIST; } this.armTo(this.armL, t9.x, t9.y, t9.z); } // (the shake comes last: what eases the hand would swallow it)
      if (this.shield) { const q = Fighter._sq || (Fighter._sq = new THREE.Quaternion()), e = Fighter._se || (Fighter._se = new THREE.Euler(0, 0, 0, 'YXZ')); { const to = this.act || this.blocking || this._roll || !this._wt ? 0 : (this._wt.tilt || 0) * Math.PI / 180, d = clamp(G.time - (this._shT || 0), 0, 0.1); this._shT = G.time; this._shZ = lerp(this._shZ || 0, to, 1 - Math.exp(-d * 10)); } /* (seen from behind, the lower end of the shield swings out to the left, the hand on its bar goes along: user, 2026-12-31. Up straight for blocks and blows) */ this.aimHeld3(this.shield, this.armL, q.setFromEuler(e.set(-l[4] - A9[4], l[3] + A9[3], this._shZ + (this._shM ? this._shM[4] : 0))));
      if (this._shF) { q.premultiply(this._shF); this.aimHeld3(this.shield, this.armL, q); } }
    }
    // the next pose eases on from where the arms really are
    const P = this._prev, R = this.armR.rotation, L = this.armL.rotation; if (!P) return;
    P[6] = R.x; P[7] = R.y; P[8] = R.z; P[9] = L.x; P[10] = L.y; P[11] = L.z; P[26] = this.armR.userData.low.rotation.x; P[27] = this.armL.userData.low.rotation.x;
  }

  // A hand that would jump to another place from one frame to the next (it lets go of the weapon, or takes hold of it again) reaches over there instead
  settleArms(dt) {
    if (!this.skel || !this.alive) return; const S = Fighter._st || (Fighter._st = { p: new V3(), q: new THREE.Quaternion(), i: new THREE.Quaternion() }), n = this.upper.quaternion, U = clamp(dt * 60, 0.2, 3);
    for (const arm of [this.armR, this.armL]) {
      const D = arm.userData, low = D.low, h = D.hand, s = D.st || (D.st = { on: 0, t: -9, last: 0, p: new V3(), r: new V3(), e: 0, a: new THREE.Quaternion(), h: new THREE.Quaternion(), da: new THREE.Quaternion(), dh: new THREE.Quaternion(), de: 0 });
      const at = (o) => { o.set(0, -this.armLen[1], 0).applyQuaternion(low.quaternion); o.y -= this.armLen[0]; return o.applyQuaternion(arm.quaternion).add(arm.position); }; // where the hand is, as seen from the chest
      const now = at(S.p), step = s.t === G.time ? 0 : now.distanceTo(s.r), fresh = G.time - s.t > 0.2;
      if (this._prone > 0.02) this._lieT = G.time; const onIt = !(G.time - (this._lieT ?? -9) < 0.45) && typeof Inertia !== 'undefined' && Inertia.on && this.twohand && this.grips && !this.gun && !this._roll && !(this.free && this.free[arm === this.armR ? 'R' : 'L']) && !(arm === this.armL && (this._one > 0.02 || this.handPot.visible)); if (onIt) { s.on = 0; s.p.copy(now); s.r.copy(now); s.a.copy(arm.quaternion); s.h.copy(h.quaternion); s.e = low.rotation.x; s.t = G.time; s.w = this.wid; s.last = step; continue; } /* (a hand on a long weapon goes where the weapon goes, and that no longer jumps: inertia.js. This pulled it 3 inches off the shaft) */ if (!fresh && !(this.gun && this._cradle && !(this.free && this.free[arm === this.armR ? 'R' : 'L'])) /* (on the gun a hand stays on it, however fast it comes up: the left one hung in the air for a moment with every quick shot) */ && !(this.act && this.act.anim === 'palm') && step > Math.max(0.085 * U, s.last * 3) && !(this._blow && this._sw && this._sw.t > swingWindow(this._sw.at, this._sw.cut)[0])) { s.on = 1; s.da.copy(arm.quaternion).invert().premultiply(s.a); s.dh.copy(h.quaternion).invert().premultiply(s.h); s.de = s.e - low.rotation.x; s.c = 0; }
      s.r.copy(now); s.last = fresh ? 0 : s.on && !s.c ? Math.min(step, s.last) : step; // (measured on where the arm is meant to be, not on where it is shown: else it starts over in every picture and trails behind, the longer the faster the screen)
      if (s.on) { const held = this.twohand ? null : arm === this.armR ? MELEE[widM(this)] && this.blade : this.shield, W = held && (S.w || (S.w = new THREE.Quaternion())).copy(arm.quaternion).multiply(low.quaternion).multiply(h.quaternion).multiply(held.quaternion); // (what the hand holds keeps its own direction: it used to be swung round with the arm, the axe stood on its head for a moment)
        s.c += dt * 30; const k = (1 + s.c) * Math.exp(-s.c); if (k < 0.01) s.on = 0; else { arm.quaternion.premultiply(S.q.identity().slerp(s.da, k)); h.quaternion.premultiply(S.q.identity().slerp(s.dh, k)); low.rotation.x += s.de * k; at(S.p); if (held) held.quaternion.copy(arm.quaternion).multiply(low.quaternion).multiply(h.quaternion).invert().multiply(W); } }
      s.p.copy(S.p); s.a.copy(arm.quaternion); s.h.copy(h.quaternion); s.e = low.rotation.x; s.t = G.time; s.w = this.wid;
    }
  }

  // Shows the weapon in slot i and makes it the active one (abilities, cooldowns, poses).
  applyWeapon(i) {
    this.wi = i; this.wid = this.wids[i]; this.W = WEAPONS[this.wid]; this.cds = this.cdsBy[this.wid];
    if (!this.wsets) return;
    for (const w in this.wsets) for (const r of this.wsets[w].roots) r.visible = (w === this.wid); if (this.breech) this.breech.visible = this.breech.userData.round.visible = false;
    const ws = this.wsets[this.wid];
    this.tipMark = ws.tip; this.baseMark = ws.base;
    this.vblade = ws.vblade; this.chain = ws.chain || null; this.edge = ws.edge || null; this.grips = ws.grips || null; this.holdOff = ws.holdOff || null; this.holdTilt = ws.holdTilt || 0;
    this.twohand = ws.twohand; this.blade = ws.blade; this.shield = ws.shield; this.muzzle = ws.muzzle; this.gemGlow = ws.gemGlow; this.gauntFx = ws.gauntFx || null;
    if (typeof maskRightArm !== 'undefined') maskRightArm(this, this.wid === 'ice' || this.wid === 'void');
    this.combo = 0; for (const k of ['fu_q', 'fu_r', 'fu_f']) delete this.st[k];
    if (this === G.player && typeof buildSlots === 'function' && document.getElementById('slots')) buildSlots();
  }
  // (the other weapon is in the hand from the very first moment: a blow, a stun or a roll can no longer stop a switch, it only takes longer until you can strike with it)
  trySwap() {
    if (this.wids.length < 2 || !this.alive || G.state !== 'fight' || this.swapCd > 0) return false;
    const hurt = this.has('stun') || this.reeling() || this.has('down'); // (stunned, staggered or on the ground: the weapon changes all the same, and you stay as helpless as you were)
    const hold = this.act && ((this.act.kind === 'stance' && !this.act.events.length) || this.act.anim === 'jvAim'); // (a guard or another hold: switching ends it, like a roll does; a spear that is only being aimed too, and it costs nothing)
    const rolling = this.act && this.act.kind === 'dodge' && !this.recovered(); // (the roll goes on, with the other weapon in hand)
    if (!hurt && !rolling && !hold && ((this.act && !['swap', 'drink', 'dodge'].includes(this.act.kind) && !this.loose()) || this.charging)) return false; // (never out of an attack: light, heavy or skill, its movement ends first and then the switch happens by itself (pressSwap keeps it waiting). user, 2026-12-31: "cant switch weapons till after a attack/ animation is done ... i want weapon switches guaranteed but not for animation cancels")
    if (!rolling) this.act = null; this.buffer = null; delete this.st.stance; if (hold) { delete this.st.riposte; delete this.st.tomb; this.mole = null; }
    const was = this.wid; this.applyWeapon(1 - this.wi);
    this.swapCd = SWAP.again;
    if (!rolling && !hurt) this.startAct({ kind: 'swap', dur: SWAP.draw, anim: 'swap', moveMul: 1 });
    Sfx3(this, 'away_' + was, 0.8); Sfx3(this, 'take_' + this.wid); // (one goes away, the other comes out)
    if (this === G.player && G.onSwap) G.onSwap();
    return true;
  }

  buildWeapon(w, armor, leather, gold, dark) {
    const steel = stdMat(dyeOf(this, 'steel', 0xd6dbe2), { roughness: 0.2, metalness: 0.9 }); { const lit = dyeOf(this, 'lit', 0); if (lit) { steel.emissive.setHex(dyeOf(this, 'fx', 0)); steel.emissiveIntensity = lit; } }
    const wood = stdMat(0x6b4426, { roughness: 0.8 });
    this.mats.push(steel, wood);
    const set = { roots: [], twohand: false, blade: null, shield: null, muzzle: null, gemGlow: null };
    const mount = (parent) => { const g = new THREE.Group(); parent.add(g); set.roots.push(g); return g; };
    const R = mount(this.armR.userData.anchor), L = mount(this.armL.userData.anchor);
    const hold = mount(this.hold);
    if (this.buildExtra(w, set, R, L, hold, { steel, wood, armor, leather, gold, dark })) return set;
    if (w === 'sns' || w === 'rapier') {
      const s = new THREE.Group(); s.rotation.x = Math.PI / 2 - 0.35; R.add(s);
      if (w === 'sns') {
        const blade = box(0.07, 0.04, 0.85, steel); blade.position.z = 0.55; s.add(blade);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 4), steel); tip.rotation.x = Math.PI / 2; tip.position.z = 1.04; s.add(tip);
        const guard = box(0.28, 0.06, 0.06, gold); guard.position.z = 0.1; s.add(guard);
      } else {
        const blade = box(0.025, 0.025, 1.05, steel); blade.position.z = 0.62; s.add(blade);
        const cup = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 6, 0, TAU, 0, Math.PI / 2), gold); cup.rotation.x = Math.PI / 2; cup.position.z = 0.08; s.add(cup);
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 4, 12, Math.PI), gold); bow.position.set(0, 0.04, 0.0); bow.rotation.y = Math.PI / 2; s.add(bow);
      }
      const grip = cyl(0.025, 0.025, 0.18, leather); grip.rotation.x = Math.PI / 2; grip.position.z = -0.02; s.add(grip);
      set.blade = s;
      const tip = new THREE.Object3D(); tip.position.z = w === 'sns' ? 1.05 : 1.15; s.add(tip); const base = new THREE.Object3D(); base.position.z = 0.25; s.add(base); set.tip = tip; set.base = base;
      if (w === 'sns') {
        const sh = new THREE.Group(); L.add(sh); sh.position.set(0.06, 0.1, 0.05);
        const disk = cyl(0.36, 0.36, 0.06, stdMat(TEAM_COLORS[this.team], { roughness: 0.6 }), 20); disk.rotation.x = Math.PI / 2; sh.add(disk);
        this.mats.push(disk.material);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 6, 24), armor); sh.add(rim);
        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), gold); boss.position.z = 0.04; sh.add(boss);
        set.shield = sh;
      }
    } else if (w === 'daggers') {
      for (const anchor of [R, L]) {
        const s = new THREE.Group(); s.rotation.x = Math.PI / 2 - 0.2; anchor.add(s);
        if (anchor === R) { const tip = new THREE.Object3D(); tip.position.z = 0.45; s.add(tip); const base = new THREE.Object3D(); base.position.z = 0.1; s.add(base); set.tip = tip; set.base = base; }
        const blade = box(0.05, 0.025, 0.38, steel); blade.position.z = 0.26; s.add(blade);
        const guard = box(0.14, 0.04, 0.04, dark); guard.position.z = 0.06; s.add(guard);
      }
    } else {
      set.twohand = true;
      if (w === 'spear') {
        const shaft = cyl(0.03, 0.03, 2.4, wood); shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.45; hold.add(shaft);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.4, 4), steel); tip.rotation.x = Math.PI / 2; tip.position.z = 1.85; tip.castShadow = true; hold.add(tip);
        const tassel = box(0.05, 0.12, 0.05, stdMat(TEAM_COLORS[this.team])); tassel.position.set(0, -0.06, 1.55); hold.add(tassel);
        set.grips = [-0.1, 0.3];
        const tipM = new THREE.Object3D(); tipM.position.z = 2.0; hold.add(tipM); const baseM = new THREE.Object3D(); baseM.position.z = 1.35; hold.add(baseM); set.tip = tipM; set.base = baseM;
      } else if (w === 'musket') {
        const barrel = cyl(0.035, 0.04, 1.25, dark); barrel.rotation.x = Math.PI / 2; barrel.position.z = 0.6; hold.add(barrel);
        const stock = box(0.09, 0.14, 0.7, wood); stock.position.set(0, -0.04, 0.0); hold.add(stock);
        const butt = box(0.1, 0.22, 0.2, wood); butt.position.set(0, -0.08, -0.35); hold.add(butt);
        for (const z of [0.35, 0.8]) { const band = cyl(0.045, 0.045, 0.04, gold); band.rotation.x = Math.PI / 2; band.position.z = z; hold.add(band); }
        const muzzle = new THREE.Group(); muzzle.position.z = 1.25; hold.add(muzzle); set.muzzle = muzzle;
        set.grips = [-0.05, 0.45];
      } else if (w === 'fire') {
        const staff = cyl(0.03, 0.04, 1.9, wood); staff.rotation.x = Math.PI / 2; staff.position.z = 0.25; hold.add(staff);
        const claw = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 4, 10), gold); claw.position.z = 1.15; hold.add(claw);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: 0xff8a2a })); gem.position.z = 1.2; hold.add(gem);
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6a00, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.z = 1.2; hold.add(glow);
        set.gemGlow = glow; const muzzle = new THREE.Group(); muzzle.position.z = 1.25; hold.add(muzzle); set.muzzle = muzzle;
        set.grips = [-0.1, 0.3]; set.holdTilt = -1.15;
      }
    }
    return set;
  }

  // Swing trail: a glowing ribbon along the path the weapon cuts, out to the end of its reach (the same line that hits).
  updateTrail() {
    const N = 150, LIFE = 0.15;
    if (!this.trail) {
      const T = BladeFX.trail(); scene.add(T.mesh); this.trail = T; // (blade.js)
      this.trailCol = new THREE.Color(this.look.skin === 'std' ? TEAM_COLORS[this.team] : SKINS[this.look.skin].fx).lerp(new THREE.Color(0xffffff), this.look.skin === 'std' ? 0.6 : 0.3);
    }
    const tr = this.trail, a = this.act, sw = this._sw;
    if (this.alive && sw) {
      // drawn from the path itself in small steps, so it is a smooth curve at any frame rate
      const [s0, s1] = swingWindow(sw.at, sw.cut), t0 = this._trKey === sw.key ? this._trT : s0, end = Math.min(sw.t, s1 + 0.01);
      const reach = (a && a.reach) || MELEE[widM(this)].reach, pose = this._tp || (this._tp = new Array(8));
      if (sw.t >= s0 && end > t0) {
        const n = Math.max(1, Math.ceil((end - t0) / 0.008));
        for (let i = 1; i <= n; i++) {
          const t = t0 + (end - t0) * i / n, tip = new V3(), base = new V3();
          strikePose(sw.name, (t - s0) / (s1 - s0), pose); slopeTilt(pose, this, reach);
          bladeLine(pose, this.pos.x, this.pos.y, this.pos.z, this.yaw, reach, base, tip);
          base.lerp(tip, 0.5); tr.pts.push({ t: tip, b: base, at: G.time - (sw.t - t) });
        }
        this._trKey = sw.key; this._trT = end;
      } else if (this._trKey !== sw.key) { this._trKey = sw.key; this._trT = s0; }
    } else if (this.alive && a && ['light', 'heavy', 'ability'].includes(a.kind) && this.tipMark && !(this.vblade && !this.vblade.visible) && !['drop', 'roll'].includes(a.anim) && !(a.anim === 'leap' && this.shield && a.t < lastBlow(a) - 0.12) && !isThrow(a.anim)) {
      const t = new V3(), b = new V3(); this.tipMark.getWorldPosition(t); this.baseMark.getWorldPosition(b);
      const pv = a.anim === 'dashspin' && tr.pts[tr.pts.length - 1]; if (pv && pv.c && G.time - pv.at < 0.07) { // (so fast that a picture skips a good part of the turn: the way between is filled in, round about him)
        const A = (v, c) => Math.atan2(v.x - c.x, v.z - c.z), R = (v, c) => Math.hypot(v.x - c.x, v.z - c.z), c0 = pv.c, c1 = this.pos, da = wrapAngle(A(t, c1) - A(pv.t, c0)), db = wrapAngle(A(b, c1) - A(pv.b, c0)), m = Math.min(9, Math.ceil(Math.abs(da) / 0.09));
        for (let i = 1; i < m; i++) { const u = i / m, go = (v0, v1, d) => { const q = A(v0, c0) + d * u, r = lerp(R(v0, c0), R(v1, c1), u); return new V3(lerp(c0.x, c1.x, u) + Math.sin(q) * r, lerp(v0.y, v1.y, u), lerp(c0.z, c1.z, u) + Math.cos(q) * r); }; tr.pts.push({ t: go(pv.t, t, da), b: go(pv.b, b, db), at: lerp(pv.at, G.time, u) }); } }
      tr.pts.push({ t, b, at: G.time, c: a.anim === 'dashspin' ? this.pos.clone() : null });
    }
    const stay = BladeFX.life(this, LIFE); while (tr.pts.length && (G.time - tr.pts[0].at > stay || tr.pts.length > N)) tr.pts.shift();
    BladeFX.draw(this, tr, stay);
  }

  setOpacity(o) {
    if (this._op === o) return; this._op = o;
    for (const m of [...this.mats, this.outlineMat]) { m.opacity = o; m.depthWrite = o > 0.5; const tr = o < 1; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } } // (solid materials are cheaper: see-through only while invisible)
    if (this.outlineMat) { this.outlineMat.opacity = o; this.outlineMat.visible = o > 0.5; }
    this.ring.visible = o > 0.2;
  }
  // the short glow when hit
  showFlash(dt) { const fl = this.flash = Math.max(0, this.flash - dt * 6), h = fl * fl * 0.13, cut = this._cutG = lerp(this._cutG || 0, this.trail && this.trail.pts.length > 3 && this.act ? 0.12 : 0, 1 - Math.exp(-dt * 26)), c = Math.max((this.chargeGlow || 0) * 0.3, cut, Mastery.of(this, this.wid) >= MASTER.top ? 0.05 + 0.025 * Math.sin(G.time * 2.2) : 0), A = this.realArms, m1 = A && A[this.wid], m2 = A && A[this.wid + 'H']; this.chargeGlow = 0;
    if (h > 0 || c > 0.001 || this._fl > 0) for (const m of this.fxMats) { if (c > h && (m === m1 || m === m2 || !A)) m.emissive.setRGB(c, c * 0.86, c * 0.66); else m.emissive.setRGB(h, h * 0.3, h * 0.2); } this._fl = c > 0.001 ? Math.max(h, c) : h; this.showGrit(dt); } // (a charged blow glows on the weapon only: on the cloth it turned everybody red-brown)
  tipPos() { if (this.muzzle) { const v = new V3(); this.muzzle.getWorldPosition(v); return v; } return this.chest().addScaledVector(fwd(this.yaw), 0.8); }

  // ---------------- actions ----------------
  nextCombo(n) { if (G.time - this.lastLight > 1.7) this.combo = 0; const i = this.combo % n; this.combo = i + 1; this.lastLight = G.time; return i; }
  canAct() { return this.alive && !this.has('stun') && !this.has('stagger') && (!this.act || this.recovered()) && G.state === 'fight'; }
  loose() { const a = this.act; return !!(a && a.loose && a.t >= a.loose); } // (a stream you can leave at any time, for another skill or your other weapon)
  // a skill has done everything it does (only its follow-through is left)
  // a charge without a blow of its own (Shield Charge): over once it has run into somebody or run its way. How long ago (s), -1 = not yet
  charged() { const a = this.act, d = a && a.dash; if (!d || a.kind !== 'ability' || a.events.length || a.onEnd || a.then || a.guide || a.steer) return -1; if (d.stopped && d.st == null) d.st = a.t; return a.t - Math.min(d.st ?? 9, d.to); }
  landed() { const a = this.act; return !!a && a.kind === 'ability' && !a.stuck && (this.charged() >= 0 || (a.cancelAt && a.t >= a.cancelAt) || (a.events.length > 0 && a.events.every(e => e.done) && !(a.dash && a.t < a.dash.to && !flung(this, a)) && (!(a.sweep || a.sweeps) || a.t >= a.events[a.events.length - 1].at + 0.07))); } // (the blade finishes its cut)
  // a light attack that has hit (or missed): a skill can follow at once, only the next light waits for the full swing
  lightDone() { const a = this.act; return !!a && (a.kind === 'light' || a.kind === 'heavy') && a.events.length > 0 && a.events.every(e => e.done) && a.t >= a.events[a.events.length - 1].at + (flung(this, a) ? 0 : a.kind === 'heavy' ? 0.14 : 0.07); } // (heavies too)
  // ... and a moment later the next move may start: skills and attacks flow into each other
  recovered() { const a = this.act; if (a && a.kind === 'dodge') return a.t >= (a.anim === 'dive' ? DIVE.free : ROLL.free); if (a && a.stuck) return false; if (a && this.charged() >= heft(this, a, 0)) return true; return !!a && a.kind === 'ability' && !a.onEnd && a.events.length > 0 && this.landed() && a.t >= lastBlow(a) + heft(this, a, 0); }
  // the cut has gone all the way through (light, heavy or skill): a guard may come up from here instead of the rest of the follow-through (user, 2026-12-24)
  swungOut() { const a = this.act; if (!a || a.onEnd || a.then || this.buffer) return false; if (a.kind === 'ability') return this.recovered(); return (a.kind === 'light' || a.kind === 'heavy') && a.events.length > 0 && a.events.every(e => e.done) && !(a.dash && a.t < a.dash.to) && a.t >= a.events[a.events.length - 1].at + (a.kind === 'heavy' ? 0.2 : 0.12); }
  canGuard() { return rmbMode(this) === 'block' && this.rmb && !this.prep && !this.charging && !this.drawn && !(this.wid === 'hatchet' && this.has('axegrip')) && this.stamina > 0 && !this.winded && !this.has('exhaust') && !this.has('stagger'); } // (pressing attack lets the guard go at once)
  // A feint (user, 2026-12-25): block pressed while a heavy attack is charged or drawn back calls it off, so somebody rolls at nothing.
  // Too late once the blade is on its way: from there the blow comes. A skill waiting in line still goes off, straight out of the feint.
  canFeint() { return rmbMode(this) === 'block' && !(this.wid === 'hatchet' && this.has('axegrip')) && this.stamina > 0 && !this.has('exhaust') && !this.has('stun') && !this.has('stagger'); }
  feintEnd(a) { return a.sweep ? swingWindow(a.sweep.at, a.cut)[0] : a.events.length ? a.events[0].at * 0.6 : 0; }
  feint() { this.act = null; this.charging = this.prep = false; this.buffer = this.ibuf = null; this._swEnd = G.time + FEINT; this.combo = 0; }
  tryJump() {
    if (!this.alive || this.has('stun') || this.reeling() || this.has('root') || this.has('stance') || G.state !== 'fight') return false; if (this.low === 2) { this.press('low', 2); return false; } if (this._rise > 0) return false; /* (no jump off the ground you lie on: it only gets you up) */ if (this.tryClimb(this.moveDir)) return false; if (this.yOff > 0.01) return false; // (something to climb in front of you: that comes first, also out of a jump)
    if (this.act && !['light', 'swap'].includes(this.act.kind) && !this.landed() && !this.recovered()) return false;
    this.low = 0; this.vy = 7.2; this.yOff = 0.01; return true;
  }
  // held = how long the button was down (s). A click goes off when it is let go (held longer = a heavy), so that time is
  // taken off the wind-up: the blade lands when it would have if the swing had started with the press.
  // Skyfall: a plain left click brings the second part, not the skill's key (user, 2026-12-25). Clicked before the first cut has landed, it comes right after it
  clickFollow() {
    const k = ['q', 'r', 'f'].find(x => { const u = this.kit[this.wid][x].follow; return u && u.click && this.has('fu_' + x); }); if (!k) { this._clickF = 0; return false; }
    this._byClick = true; const ok = this.tryAbility(k); this._byClick = false; this._clickF = ok ? 0 : G.time + 0.6; return true;
  }
  tryLight(held) {
    if (this.line.length && this.line[0].swap && this.swapCd <= 0 && !(this.act && this.act.kind === 'dodge')) { this.buffer = null; return; } // (the switch that waits comes right after this attack: clicking on does not start one more before it)
    if (this.clickFollow()) return;
    if (!this.alive || this.has('stun') || this.has('stagger') || G.state !== 'fight') return;
    // (your own clicks do not wait in line, except during a heavy: that light follows as soon as the heavy is over (user, 2026-12-25). Bots remember every one)
    if (!this.act && G.time < this._swEnd) { this.ibuf = { type: 'light', arg: held, until: this._swEnd + 0.15 }; return; } // (a guard between two swings does not make the next one come sooner)
    if ((this.isPlayer || this.human) && !this.act && this.axeCd > 0 && this._cdHard && shotWaits(this)) { this.ibuf = { type: 'light', arg: 0, until: G.time + this.axeCd + 0.1 }; return; } // (a spell or a thrown axe: the wait after the heavy one belongs to it)
    if (this.act && this.act.kind === 'light' && this.act.sweep) this.act.more = this.act.stay = true; // (looks only: the arm goes on into the next blow instead of back to rest first)
    if (this.act && !this.recovered()) { if (this.isPlayer || this.human) { if (this.act.kind === 'heavy' || this.act.t > (OPEN_AT[this.act.anim] ?? 99) - 0.3 || (this.act.kind === 'ability' && HEFT[this.act.wid] && this.act.events.length && !this.act.onEnd && !this.act.stuck && this.act.t > lastBlow(this.act) + heft(this, this.act, 0) - 0.25 * pace(this.act))) this.buffer = 'light'; return; } if ((this.act.kind === 'light' && this.act.t > this.act.dur * 0.2) || (this.act.kind === 'dodge' && this.act.t > 0.12) || this.landed()) this.buffer = 'light'; return; }
    if (this.channeling) return;
    if (this.blocking) this.blocking = false; // straight out of a block
    this._early = clamp(+held || 0, 0, 0.12);
    this.W.light(this); this._early = 0;
  }
  tryHeavy(c) { if (this.clickFollow()) return true; if (!this.canAct() || this.channeling || (!this.act && G.time < this._swEnd) || (this.axeCd > 0 && shotWaits(this))) return false; if (this.has('fury')) { this.stamina = Math.max(0, this.stamina - 10); } this._hc = clamp(c, 0, 1); this.W.heavy(this, this._hc); if (this._hc > 0.985 && this.act && this.act.kind === 'heavy') this.act.firm = true; return true; } // (fully charged = committed: a block does not call it off any more; user, 2026-12-29)
  // Player input with a short buffer: pressed a bit too early (still finishing a swing) = it goes off as soon as it can.
  press(type, arg) {
    if (type === 'swap') return this.pressSwap(arg);
    if (type === 'release') { // a held key let go ('qx': called off)
      const k = arg[0]; (this.keyHeld || (this.keyHeld = {}))[k] = false; if (arg[1]) { this.line = this.line.filter(x => !(x.k === k && this.kit[x.wid][k].holdAim)); if (this.aimJ && this.aimJ.k === k && this.act === this.aimJ.act) this.offAim = true; } return true;
    }
    if (type === 'ability') {
      (this.keyHeld || (this.keyHeld = {}))[arg] = true; const K = this._kp || (this._kp = {}), run = G.time - (K[arg] ?? -9) < 0.35; K[arg] = G.time;
      { const ab = this.kit[this.wid][arg]; if (ab.follow && ab.follow.quick) { const m = this.mole; if (m && this.act === m.act && this.act.sk === ab) { if (!m.queued || this.act.t > 0.25) m.up = true; return true; } } else if (run && ab.follow && ab.follow.early && this.act && this.act.sk === ab) return false; } // (hammering the key until a guard comes up must not end it again: its second press counts after a short pause)
      if (!this.line.some(x => x.swap) && this.tryAbility(arg)) { if (run && this.mole && this.mole.act === this.act) this.mole.queued = true; this.line = this.line.filter(x => x.k !== arg); return true; }
      this.queueSkill(arg); return false;
    }
    if (type === 'low') return this.goLow(arg);
    const ok = this.doInput(type, arg);
    if (!ok && ['light', 'heavy'].includes(type) && this.queued()) return ok; // (a click never goes before a waiting skill)
    if (!ok && this.alive && G.state === 'fight' && (this.act || this.has('stagger') || G.time < this._swEnd)) this.ibuf = { type, arg, until: G.time + (type === 'dodge' ? 0.28 : /* (a roll pressed a little early is kept like an attack is: it was forgotten after a tenth of a second. user, 2027-01-01: "needs to feel super nice clean responsive") */ Math.max(0.3, this.reeling() ? this.st.stagger.t + 0.12 : 0, type === 'heavy' && this.act ? Math.max((this.act.dur - this.act.t) / pace(this.act), shotWaits(this) ? this.axeCd : 0) + 0.15 : 0)) }; // (a heavy let go during another blow comes right after it, however long that one still takes) // (a roll does not wait in line: you mash it)
    return ok;
  }
  // Skills and weapon switches pressed too early wait in line (this.line) and go off in the order you pressed them, the moment they can:
  // after the swing, the skill, the roll, the stagger, or the last bit of a cooldown. A skill pressed after a switch is one of the new weapon.
  queued() { return this.line.some(x => x.k && (x.wid !== this.wid || this.waitOf(x.wid, x.k) < 0.25)); } // (one that waits for its cooldown does not keep you from swinging)
  lineKeys() { return Net.isClient ? this.netLine || '' : this.line.map(x => x.k || '').join(''); } // (for the glow on the skill slots)
  pressSwap(slot) {
    if (slot === 0 || slot === 1) { const wait = this.line.some(x => x.swap); if ((wait ? 1 - this.wi : this.wi) === slot) return false; if (wait) { this.line = this.line.filter(x => !x.swap); return true; } } // (a key for each weapon: the one already in the hand, or already on its way, does nothing; user, 2026-12-30)
    const h = this.line[0], rolling = this.act && this.act.kind === 'dodge';
    if ((rolling || !h || (h.k && this.waitOf(h.wid, h.k) > 0.25)) && this.trySwap()) { this.line.length = 0; return true; } // (a skill about to go off goes first; a roll always switches at once)
    if (this.wids.length < 2 || !this.alive || G.state !== 'fight' || this.line.some(x => x.swap)) return false;
    this.line.push({ swap: true, until: Infinity, last: Infinity }); return false; // (never forgotten: it happens as soon as the skill has hit)
  }
  waitOf(w, k) { const ab = this.kit[w][k]; return Math.max(0, this.cdsBy[w][k] - ab.cd * (usesOf(this, ab) - 1)); }
  queueSkill(k) {
    const sw = this.line.some(x => x.swap), w = sw ? this.wids[1 - this.wi] : this.wid, ab = this.kit[w][k], fu = !sw && ab.follow && !ab.follow.click && this.has('fu_' + k);
    if (!this.alive || G.state !== 'fight' || lacksMana(this, ab) || (bladeOut(this, ab) && bladeFresh(this))) return;
    if (fu && this.act && this.act.sk === ab && (ab.follow.early || this.act.t < 0.3)) return; // (hammering the key of a skill that is just starting does not trigger its second press)
    const wait = fu ? 0 : this.waitOf(w, k), a = this.act, busy = a ? Math.max(0, a.dur - a.t) : 0; if (wait > QUEUE.cd + busy) return;
    // every skill you press waits its turn, up to three (user, 2026-12-25: "abilities need to enter Queue"); the same key again only keeps it waiting
    const same = this.line.find(x => x.k === k && x.wid === w); if (same) { same.until = Math.max(same.until, G.time + QUEUE.hold); return; } const n = this.line.filter(x => x.k).length; if (n >= QUEUE.many) return;
    const x = { k, wid: w, until: G.time + Math.max(QUEUE.hold, wait + 0.3), last: G.time + Math.max(QUEUE.most * (n + 1), busy + 1) + wait }, at = sw ? -1 : this.line.findIndex(y => y.swap); if (at < 0) this.line.push(x); else this.line.splice(at, 0, x);
  }
  runLine() {
    const held = this.act || this.has('stagger') || this.has('stun');
    this.line.forEach((x, i) => { if (held || i) x.until = Math.min(x.last, Math.max(x.until, G.time + 0.25)); }); // (neither a long swing nor being hit eats what you pressed)
    this.line = this.line.filter((x, i, L) => G.time <= x.until && !(x.k && x.wid !== this.wid && !L.slice(0, i).some(y => y.swap)));
    const h = this.line[0]; if (!h) return;
    if (h.swap) { if (this.trySwap()) this.line.shift(); return; }
    for (const x of this.line) { if (x.swap) break; if (this.waitOf(x.wid, x.k) <= 0 && this.tryAbility(x.k)) { if (this.mole && this.mole.act === this.act) this.mole.queued = true; this.line.splice(this.line.indexOf(x), 1); break; } } // (in the order you pressed them; one still on cooldown does not hold up the next)
  }
  doInput(type, arg) {
    switch (type) {
      case 'ability': return this.tryAbility(arg);
      case 'dodge': return this.tryDodge(arg);
      case 'potion': return this.tryPotion();
      case 'swap': return this.trySwap();
      case 'heavy': return this.tryHeavy(arg);
      case 'light': if (this.act && this.act.kind === 'light' && this.act.sweep) this.act.more = true; /* (looks only: the weapon goes on into the next blow instead of back to rest first. It stood behind the line below and never came to pass for a player, only for bots: user, 2026-12-31, "spear and GA need animation adjustments") */ if ((this.axeCd > 0 && shotWaits(this)) || !this.canAct() || (!this.act && G.time < this._swEnd)) return false; this.tryLight(arg); return true; // (an axe clicked a little early)
    }
    return false;
  }
  tryAbility(k) {
    const ab = this.kit[this.wid][k], fu = ab.follow, was = G.curSkill;
    if (fu && this.has('fu_' + k) && (!fu.click || this._byClick)) { // the second press of a skill with a follow-up
      const held = fu.early && this.act && this.act.kind === 'stance' && this.act.sk === ab; // (one that ends its own hold: only while you hold it, and not in the first moment)
      if (fu.early && (!held || this.act.t < fu.wait)) return false;
      if (!this.alive || this.has('stun') || this.has('stagger') || G.state !== 'fight' || (this.act && (!this.landed() || heavyYet(this, this.act)) && !held)) return false;
      delete this.st['fu_' + k]; this.act = null; G.curSkill = ab; fu.use(this); if (this.act) { this.act.sk = ab; plantAct(this.act, ab, this); } skillTell(this, ab, true); G.curSkill = was; return true;
    }
    const slip = ab.quick && this.alive && !this.act && G.state === 'fight' && this.has('stagger') && !this.reeling() && !this.has('stun'); // (a guard can be raised out of a flinch, like a roll; not out of a full stagger)
    const a = this.act, open = a && (this.lightDone() || a.kind === 'drink' || this.loose() || (this.landed() && !a.onEnd && !heavyYet(this, a))); // (right after a swing or a skill has hit, or out of a drink)
    if (!slip && !this.canAct() && !(open && this.alive && !this.has('stun') && !this.has('stagger') && G.state === 'fight')) return false;
    if (bladeOut(this, ab)) { if (bladeFresh(this)) return false; bladeAway(this); return true; }
    if (waitFor(this, k) > 0 || lacksMana(this, ab)) return false;
    if (ab.loads && this.has(ab.loads)) return true; // (that round is in the gun already)
    const before = this.act; G.curSkill = ab;
    const ok = ab.use(this);
    if (ok) {
      if (slip) delete this.st.stagger;
      if (this.act && this.act !== before) { carryOn(this, before, this.act); this.act.sk = ab; plantAct(this.act, ab, this); }
      if (!ab.loads && !bladeOut(this, ab)) this.cds[k] = (ab.uses ? this.cds[k] : 0) + ab.cd; if (ab.mana) this.mana = Math.max(0, this.mana - ab.mana);
      if (fu && (!fu.node || this.hk[this.wid].n.has(fu.node))) this.st['fu_' + k] = { t: fu.win, max: fu.win };
      Tree.use(this, ab); skillTell(this, ab);
    }
    G.curSkill = was;
    return !!ok;
  }
  // the blade is on its way: from here a roll is as late as a feint, until the blow has landed (user, 2026-12-25)
  swinging() { const a = this.act; return !!a && (a.kind === 'light' || a.kind === 'heavy') && a.events.length > 0 && a.t >= this.feintEnd(a) && !a.events.every(e => e.done); }
  // You can roll at any height of the bar; one you cannot pay in full (45, so 46 and up is safe) leaves you exhausted (user, 2026-12-25).
  // Exhausted: the bar stands empty for TIRED.t seconds, then fills; no roll and no block before it is full
  payRoll(cost) { const left = this.stamina - cost; this.stamina = Math.max(0, left); this.staminaDelay = 0.9; if (left <= 0.5) this.tire(); }
  tire() { if (this.has('exhaust')) return; this.addStatus('exhaust', TIRED.t + 100 / TIRED.fill); this.winded = this.dry = true; this.staminaDelay = Math.max(this.staminaDelay, TIRED.t); this.cry('Tired'); if (this.isPlayer) G.float(this, 'EXHAUSTED', 'crit'); }
  tryDodge(dir) {
    if (!this.alive || this.has('stun') || this.reeling() || this.has('root') || G.state !== 'fight' || this.has('exhaust')) return false;
    if (this.swinging() || (this.act && this.act.kind === 'dodge' && this.act.t < (this.act.anim === 'dive' ? DIVE.free : ROLL.to))) return false; // (a roll goes its whole way before the next one)
    if (this.act && !['light', 'heavy', 'stance', 'swap', 'drink'].includes(this.act.kind)) {
      // an ability can be rolled out of once it has done its damage (its follow-through), or early if tuned
      if (!this.act.free && !(this.act.cancelAt != null && this.act.t >= this.act.cancelAt) && !this.landed() && !this.recovered()) return false; // (`free`: at any moment)
    }
    this.payRoll(ROLL.cost);
    if (this.act && this.act.kind === 'stance') for (const k of ['q', 'r', 'f']) delete this.st['fu_' + k];
    if (this.has('brace') && this.act && this.act.kind === 'stance') { delete this.st.brace; delete this.st.defiant; } // (rolling out of Calamity Guard: no spin, and the guard is gone)
    delete this.st.stance; delete this.st.riposte; delete this.st.tomb;
    const d = dir.clone(); d.y = 0; if (d.lengthSq() < 0.01) d.copy(fwd(this.yaw)).negate(); d.normalize();
    this.startAct({ kind: 'dodge', dur: ROLL.dur, anim: 'roll', moveMul: 0, iframes: [0, ROLL.safe], dash: { dist: ROLL.dist, from: 0, to: ROLL.to, dirVec: d, ease: true } });
    if (this.mvV) this.mvV.set(0, 0, 0);
    Sfx3(this, 'roll'); Tree.dodge(this);
    return true;
  }
  tryPotion() {
    if (!this.alive || this.potions <= 0 || this.potionCd > 0 || this.has('stun') || this.reeling() || G.state !== 'fight' || this.hp >= this.maxHp) return false;
    this.potions--; this.potionCd = 12;
    const amt = this.maxHp * 0.35;
    this.healing = { left: amt, rate: amt / 1.2 };
    G.fx.heal(this); Sfx3(this, 'potion');
    // a short drink you can see (and still move during); swinging or rolling cancels the animation, not the heal
    if (!this.act) this.startAct({ kind: 'drink', dur: 0.55, anim: 'drink', moveMul: 0.75 });
    else this.drinkShow = 0.5;
    return true;
  }
  startAct(a) {
    if (!['drink', 'swap'].includes(a.kind) && a.anim !== 'dive') this.low = lowFor(this, a); // (whatever you fight with stands you up: low.js)
    if (this.act && this.act.kind === 'dodge' && this.act.anim === 'roll' && ['light', 'heavy', 'ability'].includes(a.kind) && !(a.dash && a.dash.dist > 3)) this._rc = this.velEst.clone().setY(0).clampLength(0, 6.5); // (a blow straight out of a roll: the way you were going runs out within a stride, it is not cut off in one picture)
    a.wid = this.wid; a.slow = slowOf(this.wid, a.kind); if (HEFT[a.wid] && a.kind === 'ability' && a.events && a.events.length && !a.onEnd && !isThrow(a.anim)) a.dur = Math.max(a.dur, lastBlow(a) + (a.heft ?? HEFT_LOOK[a.wid]) * pace(a) + 0.03); // (the weapon comes back up as slowly as it is heavy)
    if (a.slow !== 1 && a.snds) for (const s of a.snds) s.at = Math.max(0, s.hit - s.lead / a.slow); // (the whoosh keeps its own length: it still peaks as the blade lands)
    a.t = a.kind === 'light' && a.sweep ? Math.min(this._early || 0, Math.max(0, swingWindow(a.sweep.at, a.cut)[0] - 0.02)) : 0; a.n = (G.actN = (G.actN || 0) + 1); a.events = a.events || []; a.events.forEach(e => (e.done = false));
    if (this.isPlayer && this.aimYaw != null && !['dodge', 'drink', 'swap'].includes(a.kind)) this.faceYaw = this.aimYaw; // attacks go where you aim, not where you walk
    if (a.lockFace) this.yaw = this.faceYaw;
    if (a.kind === 'heavy') { const g = this.heavyGrit(); a.grit = !isThrow(a.anim) && (g === 'all' || (g === 'full' && this._hc >= 0.98)); } // (grit.js)
    // melee aim assist: a swing turns up to ~25 degrees toward an enemy that's close in front
    if ((a.kind === 'light' || a.kind === 'heavy') && a.range && a.range < 5) {
      let best = null, ba = 0.44;
      for (const e of G.fighters) {
        if (!e.alive || e.team === this.team || (e.has('vanish') && this.isPlayer)) continue;
        if (d2(this.pos, e.pos) > a.range + 1.6) continue;
        const ang = Math.abs(wrapAngle(yawTo(this.pos, e.pos) - this.yaw));
        if (ang < ba) { ba = ang; best = e; }
      }
      if (best) this.yaw = yawTo(this.pos, best.pos);
    }
    if (a.dash) { a.dash.dir = a.dash.dirVec ? a.dash.dirVec.clone() : fwd(this.yaw); a.dash.speed = a.dash.dist / (a.dash.to - Math.max(a.t, a.dash.from)); }
    trackAct(this, a); // (and it keeps bending after them a little: swing.js)
    if (this.act && this.act.flames && this.act.onEnd) this.act.onEnd();
    this.act = a; this.buffer = null; this.blocking = false; this.channeling = false; this.charging = false;
    if (a.kind !== 'dodge' && a.kind !== 'stance' && a.kind !== 'drink' && a.kind !== 'swap') {
      if (this.has('vanish') && a.kind !== 'drink') delete this.st.vanish;
      G.onAttackStart(this, a);
    }
  }

  // ---------------- per frame ----------------
  update(dt) {
    if (!this.alive) {
      this.deathT += dt; this.showFlash(dt);
      const k = Math.min(1, this.deathT * 2.5);
      if (!Fall.tick(this, dt)) this.group.rotation.x = -Math.PI / 2 * 0.95 * (1 - Math.pow(1 - k, 3)); // (fall.js)
      this.stars.visible = this.rootFx.visible = this.aura.visible = false; if (this.woundM) this.woundM.visible = false; if (this.blob) this.blob.visible = false;
      this.group.position.copy(this.pos);
      if (this.deathT > 3) this.setOpacity(Math.max(0, 1 - (this.deathT - 3)));
      return;
    }
    // statuses and damage over time
    for (const k in this.st) {
      const s = this.st[k]; s.t -= dt;
      if ((k === 'burn' || k === 'bleed' || k === 'poison') && s.t > -dt) {
        s.acc = (s.acc || 0) + dt;
        if (s.acc >= 0.5) { s.acc -= 0.5; G.dot(s.src, this, s.dps * 0.5, k); if (!this.alive) return; }
        if (k === 'burn' && Math.random() < dt * 14) G.fx.particle(this.chest().add(new V3(rand(-0.3, 0.3), rand(-0.6, 0.5), rand(-0.3, 0.3))), new V3(0, 2, 0), pick([0xff7a1a, 0xffb040]), 0.08, 0.4, -2);
        if (k === 'bleed' && Math.random() < dt * 8) G.fx.particle(this.chest(), new V3(rand(-1, 1), 1, rand(-1, 1)), 0xb01818, 0.05, 0.5, 9, false);
      }
      if (s.t <= 0) delete this.st[k];
    }
    // regen, cooldowns, potion
    if (this.staminaDelay > 0) this.staminaDelay -= dt; else if (!this.blocking) this.stamina = Math.min(100, this.stamina + TIRED.fill * dt * Tree.rate(this, 'stam'));
    if (this.has('voidblade') && !Net.isClient) bladeMana(this); if (this.W.mana && !this.channeling) this.mana = Math.min(100, this.mana + 6 * dt * Tree.rate(this, 'manaR'));
    if (this.healing) { const h = Math.min(this.healing.left, this.healing.rate * dt); const before = this.hp; this.hp = Math.min(this.maxHp, this.hp + h * (this.has('wither') ? 0.7 : 1) * this.hk[this.wid].heal); this.stats.heal += this.hp - before; this.healing.left -= h; if (this.healing.left <= 0.5) this.healing = null; }
    // cooldowns tick on both weapons, also the one on your back
    for (const w in this.cdsBy) { const c = this.cdsBy[w]; for (const k in c) c[k] = Math.max(0, c[k] - dt); }
    this.swapCd = Math.max(0, this.swapCd - dt);
    if (this.stamina > 0.5) this.dry = false; else if (!this.dry) this.tire(); // (once each time it runs out)
    if (this.winded) { if (this.stamina >= 99.5) { delete this.st.exhaust; this.winded = false; } else if (!Net.isClient) { const left = Math.max(0, this.staminaDelay) + (100 - this.stamina) / (TIRED.fill * Tree.rate(this, 'stam')) + 0.1; if (this.st.exhaust) this.st.exhaust.t = left; else this.addStatus('exhaust', left); } } // (its clock always says how long until the bar is full)
    this.potionCd = Math.max(0, this.potionCd - dt); const rl0 = loadClock(this); this.reload = Math.max(0, this.reload - dt); loadSounds(this, rl0); this.axeCd = Math.max(0, this.axeCd - dt);

    const stunned = this.has('stun'); if (this.mole) moleWatch(this); if (this.aimJ) aimWatch(this); if (this.flameA) flameWatch(this); if (this._clickF > G.time) this.clickFollow();
    if (stunned) this.buffer = null; if (stunned && this.act && this.act.kind !== 'dodge') this.act = null;
    if (this.act && this.act.kind === 'dodge' && this.rmb && this.act.t > ROLL.to && rmbMode(this) === 'block') this.act = null; // up into a block (the roll itself always goes its full way)
    { const p = this.rmb && !this._rm0, h = this.act; this._rm0 = this.rmb; if (p && (this.isPlayer || this.human)) this.buffer = null; if (p && h && h.kind === 'heavy' && !h.firm && (this.isPlayer || this.human || this.fake) && h.t < this.feintEnd(h) && this.canFeint()) this.feint(); }
    if (!stunned && this.canGuard() && this.swungOut()) { const a = this.act; if (a.kind !== 'ability') this._swEnd = G.time + (a.dur - a.t) / pace(a); this.act = null; } // back behind the guard
    if (opened(this.act) && (this.charging || this.drawn || this.canGuard())) this.act = null; // (its end only goes on as long as you do nothing else)
    // right mouse modes
    const W = this.W; const free = !this.act && !stunned && G.state === 'fight';
    const throwing = this.wid === 'hatchet' && this.has('axegrip');
    const mode = rmbMode(this); this.blocking = free && this.canGuard();
    this.aiming = (W.rmb === 'aim' || throwing) && this.rmb && !stunned && G.state === 'fight' && !(this.act && this.act.kind === 'dodge' && !this.recovered()); // (a roll or a dive takes you out of the aim; still holding at its end, you are back in it: user, 2026-12-31)
    this.channeling = mode === 'channel' && this.rmb && free ? W.channel(this, dt) : !!(this.act && this.act.flames);
    if (this.blocking) this.staminaDelay = Math.max(this.staminaDelay, 0.4);
    if (this.charging && !free) this.charging = false;

    // current action timeline
    const a = this.act, aT = a ? a.t : 0;
    if (a) {
      a.t += dt * pace(a); G.curSkill = a.sk || null;
      if (a.snds) for (const s of a.snds) if (!s.done && a.t >= s.at) { s.done = true; if (a.kind === 'ability' && typeof PowerSnd !== 'undefined') PowerSnd.air(this); const n = skillSound(s.name); Sfx3(this, n === s.name && AIR[this.wid] && AIR[this.wid][n] || n, s.vol); } // (a swing is heard as it speeds up, and is loudest when it lands)
      for (const e of a.events) {
        if (!e.done && a.t >= e.at) { e.done = true; if (this.act !== a) break; e.fn(); if (!this.alive) { G.curSkill = null; return; } }
      }
      if (a.then && a.t >= a.then.at) { const fn = a.then.fn; a.then = null; fn(); }
      if (this.act === a) {
        if (a.update) a.update(dt);
        if (a.t >= a.dur) {
          this.act = null; if (a.onEnd) a.onEnd();
          G.curSkill = null;
          if (this.buffer === 'light' && !this.queued()) { this.buffer = null; this.tryLight(); }
        } else if (this.buffer === 'light' && this.recovered() && !this.queued()) { G.curSkill = null; this.buffer = null; this.tryLight(); }
      }
      G.curSkill = null;
    }

    // damage chip: a white strip that holds the health just lost, then drains after half a second
    if (this.chip == null || this.chip < this.hp) this.chip = this.hp;
    else if (G.time - (this.lastDmgT || 0) > 0.45) this.chip = Math.max(this.hp, this.chip - this.maxHp * 0.7 * dt);
    // buffered input
    if (this.ibuf) { if (G.time > this.ibuf.until) this.ibuf = null; else if (this.doInput(this.ibuf.type, this.ibuf.arg)) this.ibuf = null; }
    if (this.line.length) this.runLine();
    this.lowCheck(); this.riseStep(dt);
    // movement
    this.aimHeld = this.aiming ? (this.aimHeld || 0) + dt : 0;
    let sp = BASE_SPEED * (W.speed || 1);
    if (this.has('vanish')) sp *= 1.3; if (this.has('haste')) sp *= this.st.haste.mul;
    const sl = this.st.slow; if (sl && sl.t > 0) sp *= sl.mul;
    if (this.act) sp *= this.act.kind === 'dodge' ? (this.act.t > ROLL.to ? 1 : 0) : followMove(this.act);
    { const a = this.act, hit = a && (a.kind === 'light' || a.kind === 'heavy'), aim = this.aiming && this.wid === 'musket'; // (aiming a musket is slow already)
      if (hit || (a && a.kind === 'ability' && a.events.length && !inTail(a))) { const cap = a.range > 8 && !a.dash ? FIGHT_SLOW.ranged : FIGHT_SLOW.melee, m = followMove(a); if (m > cap && !aim) sp *= cap / m; if (hit) { this.fightCap = cap; this.fightT = this.wid === 'musket' ? 0 : FIGHT_SLOW.after; } }
      else if (a && a.kind === 'dodge') this.fightT = 0; else if (this.fightT > 0) { this.fightT -= dt; if (!a) sp *= this.fightCap; } }
    if (this.blocking) sp *= (this.hk[this.wid].wall ? 0.65 : 0.45) * this.hk[this.wid].blockMove; if (this.aiming && !(this.act && this.act.kind === 'dodge')) sp *= throwing || this.low ? 0.8 : 0.5; // (also right after a shot, while you keep aiming)
    if (loadClock(this) >= 0) sp *= LOAD.slow; /* (loading: a little slower; user, 2026-12-31) */ if (this.channeling) sp *= 0.45; if (this.charging) sp *= 0.55;
    if (this.moveDir.lengthSq() > 0.01 && !(this.act && this.act.kind === 'dodge') && backsOff(this)) { const y = this.faceYaw ?? this.yaw, c = this.moveDir.x * Math.sin(y) + this.moveDir.z * Math.cos(y); if (c < -0.3) sp *= lerp(1, FIGHT_SLOW.back, clamp((-c - 0.3) / 0.4, 0, 1)); }
    if (this.has('exhaust')) sp *= TIRED.speed; if (this.has('stagger')) sp *= 0.3; sp *= DUCK.speed[this.low]; if (this._rise > 0) sp *= DUCK.rise;
    if (stunned || this.has('root') || this.has('stance') || this.manning || G.state !== 'fight') sp = 0;
    this.sp = sp; // (multiplayer: friends' screens predict their own movement with this)
    const mv = this.mvV || (this.mvV = new V3()), out = this.moveDir.lengthSq() > 0.01 || !this.rollOut || mv.lengthSq() < 0.05 ? (this.rollOut = false, 0) : Math.exp(-dt * 26); // (only a roll that ends without a key held takes one short last step)
    mv.set(this.moveDir.x * sp + mv.x * out, 0, this.moveDir.z * sp + mv.z * out);
    const ac = this.act; if (ac && ac.guide && !stunned) guideAct(this, ac, dt); if (ac && ac.track) trackStep(this, ac, dt);
    if (ac && ac.kind === 'dodge' && ac.anim === 'roll' && ac.dash && (this.isPlayer || this.human)) rollBend(ac.dash.dir, this.moveDir, ac.t, dt);
    if (ac && ac.steer && ac.dash && ac.t <= ac.dash.to && this.moveDir.lengthSq() > 0.01) { // a rush you can bend a little with the movement keys (never turn round)
      const w = wrapAngle(Math.atan2(this.moveDir.x, this.moveDir.z) - Math.atan2(ac.dash.dir.x, ac.dash.dir.z)); if (Math.abs(w) < 2.2) ac.dash.dir.applyAxisAngle(UP, clamp(w, -ac.steer * dt, ac.steer * dt));
    }
    if (!(ac && ac.dash && ac.dash.ease && !ac.dash.stopped && ac.t <= ac.dash.to + dt)) this.pos.addScaledVector(mv, dt);
    if (ac && ac.dash && ac.dash.near && !ac.dash.stopped && ac.t <= ac.dash.to) for (const e of G.targets(this)) { const x = e.pos.x - this.pos.x, z = e.pos.z - this.pos.z, m = Math.hypot(x, z); if (m < ac.dash.near && x * ac.dash.dir.x + z * ac.dash.dir.z > m * 0.5) { ac.dash.speed = 0; break; } } // (the step ends at the enemy, not inside them)
    if (ac && ac.dash && !ac.dash.stopped && ac.t >= ac.dash.from && ac.t <= ac.dash.to + dt && !this.has('root') && !stunned) this.pos.addScaledVector(ac.dash.dir, ac.dash.speed * (ac.dash.ease ? dt * pace(ac) * rollSpeed(ac.t / ac.dash.to) : Math.max(0, Math.min(ac.t, ac.dash.to) - Math.max(ac.t - dt * pace(ac), ac.dash.from)))); // (only the part of this frame inside the dash: as far on a slow computer as on a fast one)
    if (ac && ac.dash && ac.dash.ease && !ac.dash.stopped && !stunned && ac.t <= ac.dash.to + dt) { mv.copy(ac.dash.dir).multiplyScalar(ac.dash.speed * rollSpeed(1)); this.rollOut = true; }
    if (this._rc) { const c = this._rc, l = c.length(); if (l < 0.3 || stunned || !this.act || this.act.kind === 'dodge' || this.has('root') || G.targets(this).some(e => { const x = e.pos.x - this.pos.x, z = e.pos.z - this.pos.z, m = Math.hypot(x, z); return m < 1.25 && x * c.x + z * c.z > m * l * 0.4; })) this._rc = null; else { this.pos.addScaledVector(c, dt); c.multiplyScalar(Math.exp(-dt / 0.085)); } }
    this.pos.addScaledVector(this.knock, dt); this.knock.multiplyScalar(Math.exp(-5 * dt));
    for (const o of G.fighters) {
      if (o === this || !o.alive || (ac && ac.anim === 'gspin') || (o.act && o.act.anim === 'gspin')) continue; // (the great sword's whirl goes through people)
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z; const d = Math.hypot(dx, dz); const m = this.radius + o.radius;
      if (d < m && d > 1e-4) { const push = (m - d) * 0.5; this.pos.x += dx / d * push; this.pos.z += dz / d * push; }
    }
    Phys.pylons(this.pos, this.radius); this.stand(dt); // (walls, falling and what is under the feet: climb.js)

    if (a && (a.sweep || a.sweeps) && this.act === a) { G.curSkill = a.sk || null; sweepSwing(this, a, aT, a.t); G.curSkill = null; if (!this.alive) return; }
    // facing
    if (!(this.act && this.act.lockFace && !inTail(this.act)) && !stunned) {
      this.yaw += turnStep(wrapAngle(this.faceYaw - this.yaw), dt, (this.isPlayer || this.human ? TURN : 10) * DUCK.turn[this.low]);
    }
    if (dt > 1e-4) this.velEst.set((this.pos.x - this.prevPos.x) / dt, 0, (this.pos.z - this.prevPos.z) / dt);
    this.prevPos.copy(this.pos);
    Net.mute++; this.animate(dt); Net.mute--; // looks only: each screen animates for itself
  }

  // A number that is not a number spreads from picture to picture and the figure is not drawn any more: start those afresh
  mend() {
    if (!Number.isFinite(this.yaw)) this.yaw = Number.isFinite(this.faceYaw) ? this.faceYaw : 0; if (!Number.isFinite(this.faceYaw)) this.faceYaw = this.yaw;
    if (!Number.isFinite(this.velEst.x + this.velEst.z)) this.velEst.set(0, 0, 0); if (!Number.isFinite(this.walk)) this.walk = 0;
    if (this._prev) for (let i = 0; i < this._prev.length; i++) if (!Number.isFinite(this._prev[i])) this._prev[i] = 0;
    if (this._lh && !this._lh.every(Number.isFinite)) this._lh = this._lb = this._lv = null; if (this._lb && !(this._lb.every(Number.isFinite) && this._lv.every(Number.isFinite))) this._lb = this._lv = null; const bad = (o) => o && Object.values(o).some(x => typeof x === 'number' && !Number.isFinite(x)); if (bad(this._ft)) this._ft = null; if (bad(this._loose)) this._loose = null; if (bad(this._mv)) this._mv = null; /* (only a broken number: an empty place is none. It once wiped the stride every frame) */ if (this._cape && !Number.isFinite(this._cape.a + this._cape.s)) this._cape = null;
    if (this._wv) for (let i = 0; i < this._wv.length; i++) if (!Number.isFinite(this._wv[i])) this._wv[i] = 0;
  }

  animate(dt) {
    this.mend(); const g = this.group; g.position.copy(this.pos); weightOf(this, g.position, dt);
    // what you see turns to a new direction fast but never in a single frame: an attack out of a run to the side turns [yaw] at once (hits and aim), the body swings round after it
    if (this._vy == null) { this._vy = this.yaw; this._vo = this._vv = 0; }
    { const d = wrapAngle(this.yaw - this._vy), began = this.act && this.act.n !== this._vn, easy = this._easy = (!this.act || this.act.kind === 'swap' || this.act.kind === 'drink') && !this.blocking && !this.aiming && !this.charging && !this.prep && !this.channeling && !this.has('stagger') && !this.has('down'), most = began || easy || (this.act && this.act.anim === 'roll') ? 0 : (TURN_MAX + 3) * dt + 0.02; this._vn = this.act ? this.act.n : 0; if (Math.abs(d) > most) this._vo = wrapAngle(this._vo - d + Math.sign(d) * most); this._vy = this.yaw; // (just moving about: the whole turn is eased, so the body swings round with its weight instead of flipping)
      const calm = this.act && this.act.anim === 'roll' ? 14 : 34 /* (out of a roll he turns to where you look like a person, not like a top) */, w = this._vw = lerp(this._vw || 34, easy ? this._pv && this._pv.on ? 27 : 18 + 6 * (1 - Math.min(1, Math.abs(this._vo) / 0.8)) : calm, easy ? 1 - Math.exp(-dt * (this._pv && this._pv.on ? 60 : 20)) : 1), q = (this._vv + w * this._vo) * dt, e = Math.exp(-w * dt); this._vo = (this._vo + q) * e; this._vv = (this._vv - w * q) * e; if (Math.abs(this._vo) < 1e-4) this._vo = this._vv = 0; }
    const FT = this.follow(dt, this._easy), yaw = this.seenYaw = rollYaw(this, this.meldYaw(this.yaw + this._vo + FT.y, dt), dt); // (flow.js: the end of a blow goes over into the run)
    g.rotation.set(0, yaw, 0);
    this._ryw = yaw; const b = this.body, U = this.upper.rotation; b.rotation.set(0, 0, 0); b.position.set(0, 0, 0); b.scale.setScalar(rageSize(this, dt)); U.set(0, 0, 0); this._roll = null;
    const a = this.act, wM = widM(this), M = MELEE[wM] || null, H = this.hold;
    const LL = this.legL.rotation, LR = this.legR.rotation, KL = this.legL.userData.low.rotation, KR = this.legR.userData.low.rotation;
    const aR = this.armR.rotation, aL = this.armL.rotation, eR = this.armR.userData.low.rotation, eL = this.armL.userData.low.rotation;
    const L = this._lh || (this._lh = [0.36, 1.1, 0.2, 0, 0]), LT = this._lt || (this._lt = [0, 0, 0, 0, 0]);
    const left = (x, y, z, yaw, pitch) => { LT[0] = x; LT[1] = y; LT[2] = z; LT[3] = yaw || 0; LT[4] = pitch || 0; };
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sm = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
    // ---- how you move, a touch softened (looks only): the body follows a change of direction instead of jumping to it
    const V = this._mv || (this._mv = { x: 0, z: 0, vx: 0, vz: 0, ox: 0, oz: 0, ax: 0, az: 0, hip: 0, hv: 0, back: 0, bk: 0, load: 0, sp: 0, yaw, turn: 0, land: 0, air: 0 }), ox = V.x, oz = V.z;
    // the body has weight: its speed follows the keys within about a fifth of a second (you yourself are there at once). For that moment it is drawn a hand's breadth beside its place
    // aiming, the upper body is a rest for the weapon: only the legs go left and right (user, 2026-12-30: "character should be relatively stiff, he is trying to aim". The head swung 35 inches with the hatchet and 24 with the musket when stepping to and fro)
    { const to = this.alive && (this.aiming || this.aimJ || (this.wid === 'hatchet' && this.act && isThrow(this.act.anim))) && !this._roll ? 1 : this.blocking && !this._roll ? 0.62 : 0, x = (this._stif || 0) - to, r = ((this._stifV || 0) + 16 * x) * dt, e = Math.exp(-16 * dt); this._stif = clamp(to + (x + r) * e, 0, 1); this._stifV = ((this._stifV || 0) - 16 * r) * e; } const stif = this._stif;
    if (this.velEst.length() < 30) { const sure = this._easy || this.blocking || this.aiming, w = sure && this.knock.lengthSq() < 1 ? 24 : 40, e = Math.exp(-w * dt), px = V.x, pz = V.z; for (const [c, cv, to] of [['x', 'vx', this.velEst.x], ['z', 'vz', this.velEst.z]]) { const d = V[c] - to, q = (V[cv] + w * d) * dt; V[c] = to + (d + q) * e; V[cv] = (V[cv] - w * q) * e; }
      const wall = this.moveDir.lengthSq() > 0.01 && this.velEst.lengthSq() < 0.3 && this.sp > 1; let ix = 0, iz = 0; if (w === 24 && !wall && this.yOff < 0.05) { ix = (V.lx ?? this.velEst.x) - this.velEst.x; iz = (V.lz ?? this.velEst.z) - this.velEst.z; const l = Math.hypot(ix, iz); if (l > 12) { ix *= 12 / l; iz *= 12 / l; } }
      V.lx = this.velEst.x; V.lz = this.velEst.z; V.pu = (V.pu || 0) + ix; V.pw = (V.pw || 0) + iz; } // (the change of speed is taken up by a soft spring: drawn, you brake, stand for a blink and set off again, and never faster than you run by much)
    { const w = this._easy || this.blocking || this.aiming ? 17 : 26, e = Math.exp(-w * dt); for (const [o, u] of [['ox', 'pu'], ['oz', 'pw']]) { const x = V[o], q = ((V[u] || 0) + w * x) * dt; V[o] = (x + q) * e; V[u] = ((V[u] || 0) - w * q) * e; } const l = Math.hypot(V.ox, V.oz), me = this === G.player && !window.OLDTRAIL, k = l > 1e-4 ? Math.tanh(l / 0.3) * 0.3 / l * (1 - 0.93 * stif) * (me ? OWN_TRAIL : 1) : 0; g.position.x += V.ox * k; g.position.z += V.oz * k; if (me) ownPlace(this, g, dt); if (l > 0.02 && this.yOff < 0.02) { const h = groundH(g.position.x, g.position.z) - groundH(this.pos.x, this.pos.z); if (Math.abs(h) < 0.16) g.position.y += h; } }
    const ak = 1 - Math.exp(-dt * 9), idt = 1 / Math.max(dt, 0.004); V.ax = lerp(V.ax, clamp((V.x - ox) * idt, -40, 40), ak); V.az = lerp(V.az, clamp((V.z - oz) * idt, -40, 40), ak);
    V.turn = lerp(V.turn, clamp(wrapAngle(yaw - V.yaw) * idt, -9, 9), ak); V.yaw = yaw;
    if (V.air > 0.05 && this.yOff <= 0.02) V.hit = Math.min(1, 0.35 + V.air * 0.5); V.air = this.yOff > 0.02 ? Math.max(V.air, this.yOff) : 0; V.hit = Math.max(0, (V.hit || 0) - dt * 4.2); V.land += (V.hit - V.land) * (1 - Math.exp(-dt * 22)); if (V.land < 0.001) V.land = 0; // (the knees take it up over a few frames)
    if (this.velEst.length() < 30) { const to = Math.max(Math.hypot(V.x, V.z), Math.hypot(this.velEst.x, this.velEst.z) * 0.5), d = V.sp - to, q = ((V.sv || 0) + 30 * d) * dt, e = Math.exp(-30 * dt); V.sp = Math.max(0, to + (d + q) * e); V.sv = ((V.sv || 0) - 30 * q) * e; } // (turning right round, the steps slow down for the foot that takes the weight)
    const W3 = Gait.weight(this, V, dt); // (gait.js: braking, pushing off, turning right round)
    const speed = Math.min(8, V.sp), along = V.x * sy + V.z * cy, across = V.x * cy - V.z * sy;
    // ---- legs: the hips point the way you go and the feet step along that line; going backward the same stride runs in reverse
    if (speed > 0.5) {
      let an = Math.atan2(across, along); const whip = !(a && a.lockFace) && (Math.abs(V.turn) > 5 || (this._easy && Math.abs(this._vo) > 0.25)); // (turning round into a run: the hips lead, the feet already run the new way)
      V.back = !whip && Math.abs(an) > (V.back ? 1.65 : 1.95) ? 1 : 0; if (V.back) an = wrapAngle(an + Math.PI);
      if (whip && Math.abs(an) > 1.9) an = -Math.sign(this._vo || an) * Math.abs(an); V.to = clamp(an * (this._easy || !Moves.on ? 0.85 : 0.62), -1.15, 1.15); V.dt = clamp(an, -1.95, 1.95);
    } else V.to = V.dt = 0; // (hip = the way the knees point, dr = the way the feet go)
    { const w = speed > 0.5 ? 19 : 11, d = V.hip - V.to, q = (V.hv + w * d) * dt, e = Math.exp(-w * dt); V.hip = V.to + (d + q) * e; V.hv = (V.hv - w * q) * e; { const d = (V.dr || 0) - V.dt, q = ((V.dv || 0) + w * d) * dt; V.dr = V.dt + (d + q) * e; V.dv = ((V.dv || 0) - w * q) * e; } V.bk = lerp(V.bk, V.back, 1 - Math.exp(-dt * 13)); } // (hips and the way of the stride go over into each other, they never flip)
    const go = sm(speed, 0.25, 1.8), shuffle = (1 - go) * clamp(Math.abs(V.turn) / 5, 0, 1); // turning on the spot: small steps
    Moves.weight(this, V, speed, dt); const GS = Gait.of(this); if (this._crouch > 0.5) { const sd = Math.abs(speed > 0.3 ? across / speed : 0); this._crS = lerp(0.7, 1.3, Math.min(1, speed / 1.7)) * (1 - 0.35 * sd); this.walk += dt * (speed * TAU / this._crS + shuffle * 9); } else this.walk += dt * (Moves.rate(this, speed, speed * (2.2 + 2.4 * (1 - Math.min(1, speed / 5))) * GS.cad) * (1 - 0.3 * W3.cut) * (1 - 2 * V.bk) / Human.SIZE + shuffle * 9); // (longer legs, fewer steps: the feet do not slide)
    const amp = Math.min(1, speed / 5) * 0.78 + shuffle * 0.16, sn = Math.sin(this.walk), cs = Math.cos(this.walk), sw = sn * amp, run = sm(speed, 3, 5.5);
    const br = Gait.breath(this, dt, speed, !!a || this.blocking || this.charging), idle = 1 - Math.max(go, shuffle * 0.6);
    // a foot lands each time the stride turns around: that is when the step is heard
    const ft = Math.floor((this.walk - Math.PI / 2) / Math.PI);
    const landed = ft !== V.foot && V.foot != null; this.moves(dt, speed, landed, shuffle); V.foot = ft; // (sounds4.js)
    // forward swing a little longer than the push, the knee folds high while the foot travels, the leg is long when it lands
    const rise = Gait.legs(this, this.walk, Math.max(go, shuffle * 0.6), run, Math.pow(clamp(speed / 4.6, 0, 1), 0.5) * (1 - 0.25 * run * V.bk) * (1 + 0.2 * W3.cut) + shuffle * 0.2, V.bk, LL, LR, KL, KR); // (gait.js)
    LL.set(LL.x, V.hip, 0.07 * idle + GS.wide * go); LR.set(LR.x, V.hip, -0.07 * idle - GS.wide * go);
    // standing: feet apart, knees bent, the left shoulder in front, ready to fight; behind a block deeper still
    const still = 1 - sm(speed, 0.4, 3), soft = (n, to, up, dn) => (this[n] = lerp(this[n] || 0, to, 1 - Math.exp(-dt * (to > (this[n] || 0) ? up : dn)))), calm0 = !a && !this.blocking && !this.aiming && !this.has('stance') && !this.has('down');
    const RD = Gait.brace(this, Gait.ready(this), W3, V.land), GD = Guard.of(this), rk = soft('_rdy', calm0 ? still : 0, 13, 16) * (1 - shuffle * 0.5), gk = soft('_grd', this.blocking ? 1 : 0, 22, 12), gs = gk * (1 - 0.85 * (1 - still));
    // the foot that stops you or turns you round takes the weight: knees and hips give
    V.load = lerp(V.load, this._easy ? clamp((Math.hypot(V.ax, V.az) - 12) / 34, 0, 1) : 0, 1 - Math.exp(-dt * 14)); { const c = V.load * 0.2 * (1 - 0.85 * stif) + gk * (1 - still) * 0.2 + W3.off * 0.1 * go + (W3.round * 0.24 + W3.cut * 0.3) * Gait.FIRM * go; LL.x -= c; LR.x -= c; KL.x += c * 2; KR.x += c * 2; b.position.y = rise - 0.9 * (1 - Math.cos(c)) - idle * br * 0.006 - V.land * 0.2; }
    { const gr = this.yOff < 0.02 && (rk > 0.02 || gs > 0.02) && this._near !== false ? Gait.footing(this, gs > rk ? GD : RD, yaw, dt) : null; b.position.y = Gait.plant(GD, gs, Gait.plant(RD, rk, b.position.y, LL, LR, KL, KR, gr), LL, LR, KL, KR, gr); }
    KL.x += V.land * 0.75; KR.x += V.land * 0.75; LL.x -= V.land * 0.4; LR.x -= V.land * 0.4;
    // the body leans into a start, a turn and a stop
    const acA = V.ax * sy + V.az * cy, acS = V.ax * cy - V.az * sy;
    b.rotation.x = clamp(along / 5.6, -0.45, 1.1) * GS.lean * UPRIGHT + clamp(acA * 0.0045, -0.12, 0.10) * (1 - 0.92 * stif) + W3.off * 0.13 + W3.cut * 0.2 * Gait.FIRM - W3.stop * 0.1 * (1 - rk) + V.land * 0.12 + RD.lean * rk + GD.lean * gk; b.rotation.z = (-across * 0.017 - clamp(acS * 0.0045, -0.08, 0.08) + clamp(V.turn * along * 0.004, -0.07, 0.07)) * (1 - 0.92 * stif); b.rotation.y = RD.turn * rk + GD.turn * gs;
    // hips and shoulders turn against each other, the weight goes over the standing foot
    { const E = this._ea || (this._ea = { x: 0, v: 0 }), to = this._easy ? clamp(-this._vo, -1.5, 1.5) : 0, d = E.x - to, q = (E.v + 22 * d) * dt, e = Math.exp(-22 * dt); E.x = to + (d + q) * e; E.v = (E.v - 22 * q) * e; } const early = this._ea.x; // (you look where you are going first, the chest comes after, then the hips)
    U.y = V.hip * 0.18 + early * lerp(0.16, -0.2, FT.h) - FT.u; U.x = RD.chest * rk + GD.chest * gk + W3.off * 0.07 + (W3.round * 0.12 + W3.cut * 0.1) * Gait.FIRM + Math.abs(along) * 0.002 + idle * (0.02 + br * 0.03 * (1 + 0.9 * this._bre.e)) + V.land * 0.12 + Math.cos(this.walk * 2) * amp * 0.025 * GS.bob; U.z = 0;
    const SL = Gait.loose(this, dt, { sn, cs, go, run, idle, landed: landed && go > 0.2, busy: !!a || this.blocking || this.charging || this.prep || this.aiming || this.channeling, hip: V.hip, walk: this.walk, back: V.bk }, b, U, LL, LR, KL, KR); Moves.body(this, speed, W3, b, U); // (gait.js)
    // ---- arms and weapon at rest
    const sa = sw * GS.arm, back1 = (s) => Math.max(0, s) * 0.25; aR.set(sa * 0.85, 0, -0.08 - GS.out * 0.9 * run); aL.set(-sa * 0.85, 0, 0.08 + GS.out * 0.9 * run); eR.x = -0.35 - amp * (0.5 + 0.75 * run) + back1(sa); eL.x = -0.35 - amp * (0.5 + 0.75 * run) + back1(-sa); { const k = SL.n * SL.q; eR.x -= k * 1.5; eL.x -= k * 1.5; aR.z -= k * 0.6; aL.z += k * 0.6; } // (each arm goes with the leg of the other side)
    H.position.set(-0.08, 1.2, 0.32); H.rotation.set(this.holdTilt || 0, 0, 0); H.position.y -= SL.n * 0.3 * SL.q;
    // on the move the weapon goes where it is carried; it comes up again for a blow, a block or a charge, and stays up for a moment after
    const busy = a || this.blocking || this.charging || this.prep || this.aiming || this.channeling; this._calm = busy ? (FT.tail > 0.2 && go > 0.5 ? 0.35 : 0) : Math.min(2, (this._calm || 0) + dt); // (a blow on the run ends in the way the weapon is carried, in one go)
    this._carry = lerp(this._carry || 0, (busy && !(FT.tail > 0.2)) || this._calm < 0.35 || (V.bt = V.back ? (V.bt || 0) + dt : 0) > 0.3 ? 0 : go, 1 - Math.exp(-dt * (busy ? FT.tail > 0.2 ? 7 : 30 : 6))); this._one = GS.one && this.twohand ? sm(this._carry, 0.25, 0.9) : 0; if (M && M.lone) { const dart = this._dart = this.twohand && !!a && a.anim === 'stabH' && a.kind === 'heavy' && a.t > (a.events.length ? a.events[0].at : 0.28) - 0.10; /* (the long lunge: one hand) */ const on = dart || this.twohand && !a && !((this._rdk || 0) > 0.22) && !this.blocking && !this.charging && !this.prep && !this.aimJ && !(this._prone > 0) && !this.has('down'); this._ln = clamp((this._ln || 0) + (on ? dt * (dart ? 13 : 4.5) : -dt * 8), 0, 1); this._one = this._ln * this._ln * (3 - 2 * this._ln); } /* (swing.js: lone = carried in the right hand alone; the left one takes hold as soon as a blow or a block begins) */ // (walking too: the staff is out at the right side then, too far for the left hand)
    if (GS.one && this.twohand && !M && !a && !this.gun) { const c = GS.hold, q = GS.pump, k = this._carry, s2 = Math.cos(this.walk * 2); H.position.set(lerp(-0.08, c[0], k) + cs * amp * q[0], lerp(1.2, c[1], k) + s2 * amp * q[1], lerp(0.32, c[2], k) + sn * amp * q[2]); H.rotation.set(lerp(H.rotation.x, c[3], k) + sn * amp * q[4], 0, lerp(0, c[4], k)); } // the staff, in one hand
    else if (this.twohand && !M && !a && !this.gun && GS.pump) { const q = GS.pump, s2 = Math.cos(this.walk * 2), k = go * (this.blocking || this.charging || this.aiming ? 0 : 1); H.position.x += -0.2 * k * (0.5 + 0.5 * run) + cs * amp * q[0]; H.position.y += -0.02 * k * run + s2 * amp * q[1]; H.position.z += -0.06 * k * run + sn * amp * q[2]; H.rotation.x += 0.3 * k * run + s2 * amp * q[4]; H.rotation.z += 0.2 * k * run + sn * amp * q[3]; } // the staff
    if (this.blade && !M) this.blade.rotation.set(a || this.blocking ? Math.PI / 2 - 0.35 : 0.8, 0, 0);
    if ((this.wid === 'ice' || this.wid === 'void') && !this.has('voidblade')) { aR.x -= 0.45; aL.x -= 0.12; eR.x = -0.9; eL.x -= 0.25; aR.z = -0.25; aL.z = 0.16; // the gauntlet up, ready to cast; the bare hand hangs easy
      if (GS.glide && !a) { const k = run * (1 - 0.7 * V.bk); aR.set(lerp(aR.x, 0.55 + sw * 0.12, k), 0, lerp(aR.z, -0.42, k)); aL.set(lerp(aL.x, 0.62 - sw * 0.12, k), 0, lerp(aL.z, 0.42, k)); eR.x = lerp(eR.x, -0.35, k); eL.x = lerp(eL.x, -0.3, k); } // both arms trail behind like wings
      if (GS.claw && !a) { aR.set(lerp(aR.x, -0.55 + sw * 0.2, go), 0, lerp(aR.z, -0.55, go)); eR.x = lerp(eR.x, -1.15, go); aL.z = lerp(aL.z, 0.3, go); } } // the claw out to the side
    if (this.wid === 'daggers') { aR.x -= 0.3; aL.x -= 0.3; eR.x -= 0.5; eL.x -= 0.5; }
    if (this.chain) { // flail: chain and ball hang down at rest, swing out straight during attacks
      const tgt = a || this.blocking ? 0 : 1.2 + sn * 0.15;
      this._chain = this._chain == null ? tgt : lerp(this._chain, tgt, 1 - Math.exp(-dt * 9)); this.chain.rotation.x = this._chain;
    }
    { // the cape is cloth: it trails behind the body a moment late, and waves more the faster you go
      const c = this._cape || (this._cape = { a: 0.12, s: 0, A: [0.1, 0.12, 0.14], Av: [0, 0, 0], S: [0, 0, 0], Sv: [0, 0, 0], rt: 0 }); this._cm = { along, across, speed, acA, turn: V.turn, step: cs * go, kick: landed ? go * (0.4 + 0.6 * run) : 0, dash: !!(a && a.dash), twist: this._tw || 0, fall: this.yOff > 0.05 ? this.vy || 0 : 0 }; Cloth.sway(this, dt, c, this._cm); // (cloth.js)
      if (!this.capeC) {
        this.cape.rotation.x = c.a * 0.55; this.cape.rotation.z = c.s * 0.5;
        const p = this.cape.geometry.attributes.position, ph = G.time * (3 + speed * 1.1) + this.id * 2, am = 0.012 + speed * 0.006, hang = this.capeOut ? this.capeOut + (this._sk ? Math.max(0, -Math.min(this._sk[2], this._sk[3])) * 0.22 : 0) : 0; // (over the skirt, not through it)
        for (let i = 0; i < p.count; i++) { const d = -this.capeY[i], x = this.capeX[i]; p.setX(i, x * (1 + d * 0.35) + c.s * d * d * 0.3); p.setZ(i, -c.a * 0.4 * d * d - Math.sin(ph - d * 5 + x * 4) * am * d * 2 + x * x * 0.5 - hang * clamp((d - 0.18) / 0.4, 0, 1)); }
        p.needsUpdate = true; if (this.id % 2 === Math.floor(G.time * 60) % 2) this.cape.geometry.computeVertexNormals();
      }
    }
    left(0.35 + GS.out * go * (0.45 + 0.55 * run) + Math.max(0, -sw) * 0.06 * GS.arm * run, lerp(1.1, 1.16, run) + Math.max(0, sw) * 0.14 * GS.arm, 0.12 + sw * 0.3 * GS.arm);
    if (this.shield) { const q = GS.sh || [0.32, 1.27, 0.36, 0.3]; left(lerp(0.32, q[0], go), lerp(1.2, q[1], go) + cs * cs * 0.03 * amp, lerp(0.3, q[2], go), lerp(0.5, q[3], go), 0.05 + sw * 0.06); const u = this._ap = typeof WalkTune !== 'undefined' ? WalkTune.pump(this, speed, dt) : 0; const S9 = this._shM; if (S9) { LT[1] -= S9[0] * (S9[0] < 0 ? 0.073 : 0.060); LT[2] -= S9[1] * 0.092; } /* (the shield stays up and close: with 8 inches up and down in both arms it looked like marching. user, 2027-01-01, "the running looks kinda funny instead of serious") */ } // (sh: where the shield is carried on the way, gait.js)
    // the melee weapon pose this frame, as in swing.js; `snap` = follow it exactly (no easing in between)
    const P = this._pose || (this._pose = new Array(8)); let snap = false; this._sw = null;
    { const g = Math.min(this._bite || 0, dt); this._bite = (this._bite || 0) - g; this.catchT = g > 0 ? Math.min(0.09, (this.catchT || 0) + g) : Math.max(0, (this.catchT || 0) - dt * 0.4); } // (while it bites the blade stands still, then it catches up little by little)
    if (M) {
      for (let i = 0; i < 8; i++) P[i] = M.rest[i];
      if (GS.run) { const k = this._carry, r = this._runP = lerp(this._runP || 0, run, 1 - Math.exp(-dt * 9)); for (let i = 0; i < 8; i++) P[i] = lerp(P[i], lerp(GS.walk[i], GS.run[i], r) * (i === 7 ? UPRIGHT : 1), k); } // (from the shoulder to the front and back takes a moment)
      if (GS.pump) { const q = GS.pump, s2 = Math.cos(this.walk * 2); P[0] += cs * amp * q[0]; P[1] += s2 * amp * q[1]; P[2] += sn * amp * q[2] * (M.two ? 0.5 : -1); P[3] += sn * amp * q[3]; P[4] += (M.two ? s2 : -sn) * amp * q[4]; if (this.shield && this._ap) { const u = this._ap, n = Math.min(1, Math.abs(u)); P[0] -= cs * amp * q[0] * n; P[3] -= sn * amp * q[3] * n; P[2] += sn * amp * q[2] * n; P[4] += sn * amp * q[4] * n; P[1] += u * (u > 0 ? 0.13 : 0.10); P[2] += u * 0.15; P[4] += u * 0.20; } } // (walktune.js: pump)
    }
    const REST = this._rst || (this._rst = new Array(8)); if (M) { const k = FT.tail && !this.blocking ? still * FT.tail : 0, r = RD.hold; for (let i = 0; i < 8; i++) REST[i] = r && k ? lerp(P[i], r[i], k) : P[i]; } // (where a blow ends: carried if you run, held ready if you stand)
    { const q = this._mo = lerp(this._mo || 0, a && a.more && MLIGHT[this.wid] ? BodySwing.more(this) : 0, 1 - Math.exp(-dt * (a ? 14 : 30))); if (M && a && q > 0.01 && MLIGHT[this.wid]) { const L = MLIGHT[this.wid], w = SWINGS[swingName(this.wid, L.s[this.combo % L.s.length].anim || L.base.anim)].w; for (let i = 0; i < 8; i++) REST[i] = lerp(REST[i], w[i], q); } } // (... or already on its way into the next light attack)
    const setP = (...v) => { for (let i = 0; i < 8; i++) P[i] = v[i] || 0; };
    let stance = 0, stanceDir = 1, deep = 0; // (deep: how far the hips go down with a hard blow) how far the feet are planted into an attack, and which foot leads
    buffMark(this); FireShell.watch(this); // (skillfx.js, fireshell.js)
    if (a) {
      const sg = swingSeg(a, a.t), ev = a.events;
      let p = clamp(sg.t / sg.dur, 0, 1), w = clamp(sg.at / sg.dur, 0.05, 0.9), anim = sg.anim; const turnT = a.kind === 'ability' && (anim === 'wheel' && this.wid === 'spear' ? 0.50 : anim === 'spin' && this.wid === 'sns' ? 0.46 : 0); if (turnT) p = clamp(a.t / turnT, 0, 1); // (the turn has its own time, however long he needs to stand again afterwards. user, 2026-12-29: "Both spin moves can be faster")
      // starting an ability: runes under your feet (and light in your hands for spells)
      if (a.n !== this._sigilN) {
        this._sigilN = a.n;
        if (a.kind === 'ability') {
          const col = POSE_COL[a.anim] || new THREE.Color(this.W.color || '#ffffff').getHex(); // (every skill has its own color)
          if (CASTERS.includes(this.wid)) G.fx.sigil(this, col, a.dur); // (the emblem of the element under a mage who casts)
          if (['cast', 'cast2'].includes(a.anim) || CASTERS.includes(this.wid)) G.fx.handOrb(this, col, Math.min(a.dur, (ev[0] ? ev[0].at : 0.3) + 0.15));
        }
      }
      // wind-up, then the strike (it arrives as the hit lands), then follow-through
      const w0 = w * 0.55, HIT_D = 0.55;
      let up = clamp(p / w0, 0, 1), down = p < w0 ? 0 : p < w ? HIT_D * (p - w0) / Math.max(0.01, w - w0) : HIT_D + (1 - HIT_D) * clamp((p - w) / Math.max(0.05, 1 - w), 0, 1);
      if (CASTING.has(anim) && ev.length) { // a spell: gathered low, thrown out in a tenth of a second right as it leaves, then held in the open pose (timing as studied, 2026-12-24)
        const go = Math.min(0.1, sg.at * 0.45), s0 = sg.at - go, T = sg.t + 0.045 * clamp(sg.t / Math.max(0.05, sg.at), 0, 1); /* (the body follows its pose about 0.045 s late: so the pose goes ahead by as much, and the hands are where they should be when the spell leaves) */ up = clamp(T / Math.max(0.05, s0 * 0.8), 0, 1); up = up * up * (3 - 2 * up); const full = SLAMS.has(anim) ? 1 : 0.62; /* (hands or staff on the ground: they are down when it breaks open, not a moment later) */ down = T < s0 ? 0 : T < sg.at ? full * Math.pow((T - s0) / go, 1.4) : full + (1 - full) * clamp((T - sg.at) / 0.14, 0, 1);
        const out = sm(T, s0, sg.at + 0.03), back = 1 - sm(T, sg.at + 0.55 * (sg.dur - sg.at), sg.dur); deep = CASTING.get(anim) * (0.75 * sm(T, 0, s0 * 0.7) * (1 - out) + 0.55 * out * back); if (this.wid === 'fire' || this.wid === 'life' || this.wid === 'ice' || this.wid === 'void') deep = BodySwing.aim(this, anim, sg.t, sg.at, sg.dur) || deep;
      }
      const ease = (x) => 1 - Math.pow(1 - x, 3);
      const key = a.n + sg.i / 100;
      if (this._fromKey !== key) { this._fromKey = key; const hr = H.rotation, Q = this._prev; this._from = Q ? [Q[21], Q[22], Q[23], Q[16], -Q[15], Q[17], Q[29], Q[28]] : P.slice(); if (a.kind === 'heavy' && this._cp && this._cp.c && G.time - this._cp.at < 0.1) a.up = true; } // (up: the weapon is on its way up already)
      let name = swingName(wM, anim), st = Math.max(0, sg.t - this.catchT), at = sg.at, dur = sg.dur;
      const slam = a.kind === 'ability' && !a.sweep && ev.length ? 0.55 : 0; // (a slam: the head is on the ground at the moment the ground breaks, not after it)
      if (M && anim === 'leap' && this.wid !== 'hammer') { name = M.two ? 'chop' : 'chop1'; const e = ev.find(x => x.at > 0.2) || { at: a.dur * 0.6 }; at = e.at; dur = a.dur; st = a.t; }
      if (slam && (name === 'chop' || name === 'chop1')) st += (swingWindow(at)[1] - at) * slam * clamp(st / Math.max(0.05, at), 0, 1);
      if (M && anim === 'gspin') { name = 'sweep'; st = whirlTime(a.t); at = 0.21; dur = 0.5; }
      if (name) {
        swingPose(name, st, at, dur, this._from, REST, P, a.up ? 2 : a.kind !== 'light', a.cut); slopeTilt(P, this, M.reach); snap = true; if (anim === 'spC' && a.kind === 'ability') P[2] = Math.min(P[2], 1.0); /* (no farther than the arms reach in a skill) */
        if (anim === 'leap' && this.shield) { const air = sm(a.t, -0.02, 0.10) * (1 - sm(a.t, at - 0.10, at - 0.03)); for (let i = 0; i < 8; i++) P[i] = lerp(P[i], LEAP_BACK[i], air); left(lerp(0.36, 0.42, air), lerp(1.2, 1.62, air), lerp(0.3, 0.46, air), lerp(0.4, 0.15, air), lerp(0, 0.35, air)); } // (user, 2026-12-29: "The leaping strike ... will need work")
        if (anim === 'leap' && (this.shield || this.wid === 'gaxe' || this.wid === 'hammer')) deep = 1.6 * sm(a.t, at - 0.02, at + 0.05) * (1 - sm(a.t, at + 0.09, a.dur + 0.04)); // (the landing is caught low, behind the blade)
        if (anim !== 'leap' && anim !== 'gspin') this._sw = { name, t: st, at, key, cut: a.cut };
        const [s0, s1] = swingWindow(at, a.cut);
        if (anim !== 'leap' && anim !== 'gspin') { const dip = sg.i ? 0 : 0.5 * Math.sin(Math.PI * clamp(st / Math.min(0.2, s0), 0, 1)), end = s1 + (a.cut ? (a.more ? 0.88 : 0.62) : 0.42) * (dur - s1); const lo = (LOW[this.wid] || 0.3) * (a.cut ? 1.25 : 1), over = sm(st, s0, s1) * (1 - sm(st, end, dur)); P[7] += over * (a.kind === 'light' ? (a.cut ? 0.44 : 0.3) * lo * (BEND[this.wid] ?? 1) : name === 'upper' || name === 'rise' || name === 'rise1' ? 0 : 0.12); deep = (a.kind === 'light' ? lo : name === 'rise' || name === 'rise1' || name === 'upper' ? 0.45 : 0.85) * Math.max(dip, sm(st, s0, s1) * (1 - sm(st, end, dur))); if (name === 'rise1' || name === 'rise') deep = Math.max(deep, 0.95 * sm(st, 0, s0 * 0.5) * (1 - sm(st, s0, s1 + 0.04))); }
        stance = st < s0 ? st / s0 : st <= s1 ? 1 : 1 - clamp((st - s1) / Math.max(0.05, dur - s1), 0, 1); stanceDir = name === 'sweep2' || name === 'slash2' || name === 'gsB' || name === 'haB' || name === 'snB' || name === 'axB' ? -1 : 1; { const k = BodySwing.aim(this, name, st, at, dur, a.cut); if (k) { deep = k; if (a.more) stance = Math.max(stance, 0.85); } }
        if (this.shield) { left(0.36, 1.18, 0.1, 1.0, 0); BodySwing.hand(this, name, st, at, dur, a.cut, LT); } else { left(0.42, 1.12, -0.12 + stance * 0.05); BodySwing.hand(this, name, st, at, dur, a.cut, LT); }
      } else if (M) {
        switch (anim) {
          case 'dashspin': { // straight into the turn, leaning into the rush, the point over the floor first and rising, then stopped with the legs wide and the blade held out
            const D = DASH_SPIN, o = sm(a.t, -0.02, 0.09), n = dashTurn(a.t) / D.turns, stop = sm(a.t, D.stop - 0.05, D.stop + 0.07), fl = sm(a.t, D.stop + 0.06, D.stop + 0.27), e = sm(a.t, D.stop + 0.17, Math.max(D.stop + 0.46, a.dur)), up = sm(a.t, D.stop + 0.06, D.stop + 0.28), hi = Math.sin(clamp(n, 0, 1) * Math.PI * 1.3 - 0.75); // (fl: out of the stop a short flick shakes the blade off and rolls it up toward the shoulder, the feet already walk. user, 2026-12-29: "very miniscule bad ass transition to walking")
            const B = [-0.40, 1.02 + 0.16 * hi, 0.40, -1.42, -0.20 + 0.17 * hi, 0, -0.42, 0.30], F = [-0.50, 1.00, 0.30, -1.75, -0.05, 0, -0.78, 0.36], W = [-0.36, 1.16, 0.42, -0.75, 0.62, -0.9, -0.22, 0.10]; for (let i = 0; i < 8; i++) P[i] = lerp(lerp(lerp(lerp(M.rest[i], B[i], o), F[i], stop), W[i], fl), M.rest[i], e);
            snap = a.t < D.stop + 0.3; stance = 1 - up; deep = (1.05 * o * (1 - stop) + 1.5 * stop) * (1 - up); this.head.rotation.x = -0.18 * o * (1 - up); break; }
          case 'spin': if (M.two) setP(-0.42, 1.18, 0.34, -1.1, 0, 0, -0.25, 0.08); else { const o = sm(p, 0.14, 0.3), A = [-0.5, 0.98, -0.1, -2.0, -0.06, 0, -0.95, 0.36], B = [-0.72, 1.2, 0.2, -1.3, 0, 0, -0.25, 0.12], w = sm(p, 0, 0.1); for (let i = 0; i < 8; i++) P[i] = lerp(lerp(M.rest[i], A[i], w), B[i], o); } if (anim === 'spin' && !M.two) { stance = 0.8 * (1 - sm(p, 0.84, 1)); deep = 1.7 * sm(p, 0, 0.1) * (1 - sm(p, 0.16, 0.32)) + 0.55 * sm(p, 0.2, 0.32) + 0.85 * sm(p, 0.55, 0.72) * (1 - sm(p, 0.8, 1)) - 0.55 * sm(p, 0.8, 1); snap = p > 0.05; } else if (anim === 'spin') { /* (one hand: coiled low first, then round, and caught low) */ stance = 0.7 * (1 - sm(p, 0.8, 1)); deep = 0.8 * (sm(p, 0, 0.18) * (1 - sm(p, 0.26, 0.42)) + sm(p, 0.55, 0.7) * (1 - sm(p, 0.8, 1))); } break;
          case 'axSpin': { const c = sm(a.t, 0, 0.09) * (1 - sm(a.t, 0.09, 0.2)), A = [-0.4, 0.98, 0.1, -1.95, -0.08, 0, -0.9, 0.34], B = [-0.26, 1.12, 0.42, -1.0, -0.05, 0, -0.3, 0.18]; for (let i = 0; i < 8; i++) P[i] = lerp(B[i], A[i], c); snap = p > 0.05; deep = 1.5 * c + 0.7 * sm(a.t, 0.1, 0.2) * (1 - sm(p, 0.86, 1)); break; } // (coiled low, then // held out at arm's length, the whole body turns
          // Shockwave Slam: up with the hammer, at the top it is turned over so that the head hangs straight down, and then it is rammed into the ground right under the feet (user, 2027-01-01: "make the hammer go a 180, so the top is on the bottom, and then you slam the HELL out of that hammer in to the ground right under you")
          case 'leap': { const at = (ev.find(x => x.at > 0.2) || { at: a.dur * 0.55 }).at, U1 = [-0.10, 1.50, 0.34, 0.05, 1.15, 0, -0.10, -0.04], F = [-0.05, 2.02, 0.40, 0, -1.50, 0, 0, -0.24], S = [-0.05, 1.30, 0.46, 0, -1.50, 0, 0, 0.30], k1 = sm(a.t, 0, at * 0.32), k2 = sm(a.t, at * 0.34, at * 0.74), k3 = Math.pow(clamp((a.t - at * 0.80) / (at * 0.20), 0, 1), 1.7), e = sm(a.t, at + 0.26, a.dur), j = a.t > at ? Math.exp(-(a.t - at) * 16) : 0;
            for (let i = 0; i < 8; i++) P[i] = lerp(lerp(lerp(lerp(this._from[i], U1[i], k1), F[i], k2), S[i], k3), M.rest[i], e); P[1] += 0.05 * j * Math.sin((a.t - at) * 90); snap = true; deep = (0.9 * sm(a.t, 0, 0.05) * (1 - sm(a.t, 0.07, 0.14)) + 1.5 * sm(a.t, at - 0.04, at + 0.08)) * (1 - e); stance = sm(a.t, at - 0.06, at + 0.02) * (1 - e); this.head.rotation.x = 0.35 * k2 * (1 - e); break; }
          // like a top: the axe held straight out at arm's length, leaning back against its pull
          case 'bey': { const c = sm(a.t, 0, 0.10) * (1 - sm(a.t, 0.10, 0.22)), e = sm(p, 0.93, 1), A = [-0.4, 0.98, 0.1, -1.95, -0.08, 0, -0.9, 0.34], B = [-0.20, 1.16, 0.50, -0.55, 0.02, 0, -0.15, -0.10]; for (let i = 0; i < 8; i++) P[i] = lerp(lerp(lerp(this._from[i], A[i], sm(a.t, 0, 0.11)), B[i], sm(a.t, 0.10, 0.24)), M.rest[i], e); snap = true; deep = (1.3 * c + 0.75 * sm(a.t, 0.1, 0.24)) * (1 - e); stance = 0.8 * (1 - e); break; }
          // the run of Reckless Charge: low, the axe behind on the right, its head dragging over the stone
          case 'axdrag': { const k = sm(a.t, 0, 0.17), D = SWINGS.haul.w, j = 0.03 * Math.sin(a.t * 47) * k; for (let i = 0; i < 8; i++) P[i] = lerp(this._from[i], D[i], k); P[4] += j; snap = true; deep = 0.7 * k; if (this.tipMark && a.t > 0.08 && !(this._dragT > G.time)) { this._dragT = G.time + 0.022; const t = this.tipMark.getWorldPosition(new V3()), gy = groundH(t.x, t.z); if (t.y - gy < 0.45) { t.y = gy + 0.04; for (let i = 0; i < 2; i++) G.fx.spark(t.clone(), fwd(this.yaw + rand(-0.7, 0.7)).multiplyScalar(-rand(1, 4)).setY(rand(0.8, 3)), pick([0xffc070, 0xff8a3a]), 0.014, rand(0.12, 0.3)); } } break; }
          // Reaping Pull: the right hand takes the axe by its very end, throws it out at full arm's length, hooks, and hauls it back in past the hip; the left arm is the counterweight (user, 2027-01-01)
          case 'reapone': { const T = sg.at, W = [-0.46, 1.16, -0.10, -0.55, 0.30, 0, -0.95, 0.02], O = [-0.12, 1.10, 1.06, 0.04, -0.30, 0.9, 0.72, 0.46], B = [-0.44, 1.0, 0.16, -0.18, 0.02, 0.9, -0.85, -0.10], k1 = sm(a.t, 0, T * 0.50), k2 = sm(a.t, T * 0.46, T * 0.92), k3 = sm(a.t, T + 0.11, T + 0.34), e = sm(a.t, T + 0.38, a.dur); for (let i = 0; i < 8; i++) P[i] = lerp(lerp(lerp(lerp(this._from[i], W[i], k1), O[i], k2), B[i], k3), M.rest[i], e);
            snap = true; stance = 0.95 * k1 * (1 - e); deep = lerp(lerp(0.7 * k1, 1.55, k2), 1.0, k3) * (1 - e); this._one1 = { k: sm(a.t, 0.02, T * 0.5) * (1 - sm(a.t, a.dur - 0.20, a.dur - 0.02)), L: [lerp(0.34, 0.60, k2 * (1 - k3)), lerp(1.24, 1.16, k2), lerp(0.34, -0.22, k2 * (1 - k3))] }; break; }
          case 'bash': { const q = sg.at > 0.1 && !a.dash?.stopped && ev.length ? sm(sg.t, sg.at * 0.55, sg.at) : 1, bk = 1 - sm(p, 0.7, 1) * (ev.length ? 1 : 0); left(0.06 + 0.1 * (1 - q), 1.36, lerp(0.24, 0.6, q) * bk + 0.3 * (1 - bk), 0, 0); U.y = lerp(0.35, -0.4, q) * bk; deep = 0.6 * bk * (ev.length ? 1 : 0.6); } break; // (drawn back to the shoulder, then the whole body behind it)
          // the shield swung flat across the front, edge first: far back over the left hip, then right through to the other side, the whole body turning behind it
          case 'shswipe': { const at = sg.at, w = sm(sg.t, 0, at * 0.52), q = Math.pow(sm(sg.t, at * 0.58, at + 0.03), 1.25), e = sm(sg.t, at + 0.24, sg.dur), k = w * (1 - e), an = lerp(2.05, -0.72, q); // (an: where the shield stands round you, left +)
            left(lerp(0.3, 0.06 + 0.7 * Math.sin(an), k), lerp(1.2, lerp(1.22, 1.42, Math.sin(q * Math.PI)), k), lerp(0.16, 0.1 + 0.62 * Math.cos(an), k), lerp(0.3, an * 0.85, k), 0.05 * k);
            setP(lerp(M.rest[0], -0.46, k), lerp(M.rest[1], 1.08, k), lerp(M.rest[2], lerp(0.3, -0.12, q), k), lerp(M.rest[3], -0.9, k), lerp(M.rest[4], 0.25, k), 0, 0, 0.06 * k); U.y = lerp(1.35, -1.12, q) * k; U.x += lerp(0.02, 0.24, q) * k; b.rotation.x += lerp(-0.12, 0.20, q) * k; deep = BodySwing.aim(this, 'shswipe', sg.t, at, sg.dur) || 0.75 * k; stance = 0.9 * k; stanceDir = q < 0.5 ? 1 : -1; } break;
          // the charge: coiled low behind the shield, shaking with the strain, then everything thrown forward behind it
          case 'shcharge': { const R = ev.length ? ev[0].at : 0.4, c = sm(a.t, 0, R * 0.45), q = sm(a.t, R - 0.05, R + 0.07), e = sm(a.t, R + 0.42, a.dur), k = c * (1 - e), sh = Math.sin(a.t * 70) * 0.008 * c * (1 - q);
            left(lerp(0.3, 0.1, k), lerp(1.2, 1.34 - 0.08 * (1 - q), k) + sh, lerp(0.16, lerp(0.26, 0.64, q), k), 0, 0); setP(lerp(M.rest[0], -0.44, k), lerp(M.rest[1], 1.06, k), lerp(M.rest[2], lerp(-0.12, 0.02, q), k), lerp(M.rest[3], -0.5, k), lerp(M.rest[4], 0.2, k), 0, 0, 0);
            U.y = lerp(0.6, -0.35, q) * k; U.x += (0.3 - 0.05 * q) * k; deep = lerp(1.15, 0.55, q) * k; stance = 0.9 * k; b.rotation.x = 0.24 * q * (1 - e); } break;
          // blade on the shield, twice, then chest out and arms wide
          case 'shbang': { const T1 = ev.length > 2 ? ev[0].at : 0.13, T2 = ev.length > 2 ? ev[1].at : 0.28, R = ev.length > 2 ? ev[2].at : 0.42, hit = (t0) => sm(a.t, t0 - 0.06, t0) * (1 - sm(a.t, t0 + 0.02, t0 + 0.09)), h = Math.max(hit(T1), hit(T2)), c = sm(a.t, 0, T1 * 0.6), o = sm(a.t, T2 + 0.06, R), k = c * (1 - 0.6 * sm(a.t, R + 0.04, a.dur));
            const A = [lerp(-0.4, -0.12, h), 1.42, lerp(0.34, 0.52, h), lerp(0.55, 1.2, h), 0.8, 0, 0.05, 0.03], W = [-0.62, 1.3, 0.16, -0.75, 0.5, 0, 0, -0.16]; for (let i = 0; i < 8; i++) P[i] = lerp(M.rest[i], lerp(A[i], W[i], o), k);
            left(lerp(0.3, lerp(0.16, 0.56, o), k), lerp(1.2, lerp(1.34, 1.3, o), k), lerp(0.16, lerp(0.5 - 0.07 * h, 0.24, o), k), lerp(0.2, 0.6, o) * k, 0); U.x += lerp(0.08, -0.14, o) * k; this.head.rotation.x = lerp(0.1, -0.2, o) * k; deep = lerp(0.4, 0.25, o) * k; stance = 0.8 * k; } break;
          // the spear turned flat over the head, once and a half around / a crouch with the shaft skimming the ground
          case 'wheel': { const o = sm(p, 0.18, 0.33), k = sm(p, 0.17, 0.82), c = sm(p, 0, 0.1) * (1 - o), e = sm(p, 0.84, 1), A = [-0.36, 1.02, -0.06, -1.7, -0.04, 0, -0.85, 0.3], B = [-0.06, 1.96, 0.12, -1.7 + k * TAU * 0.62, 0.05, 0, 0.3 * Math.sin(k * TAU), -0.08]; for (let i = 0; i < 8; i++) P[i] = lerp(lerp(M.rest[i], A[i], sm(p, 0, 0.12)), B[i], o); for (let i = 0; i < 3; i++) P[i] = lerp(P[i], M.rest[i], e); snap = p > 0.06; stance = 0.85 * (1 - e); deep = 1.75 * c + 0.25 * o * (1 - e) + 0.85 * sm(p, 0.68, 0.82) * (1 - e); this.head.rotation.x = -0.12 * o; break; } // (coiled low over the shaft first, then up and round with everything: the body turns too, below)
          case 'lowspin': setP(-0.34, 0.78, 0.36, -1.0, -0.12, 0, -0.3, 0.55); break;
          // the spear lifted point down in both hands, then driven into the ground in front
          case 'gstab': {
            const wu = [-0.1, 1.95, 0.2, 0, -1.0, 0, -0.15, -0.12], hit = [-0.06, 1.0, 0.62, 0, -0.85, 0, 0.1, 0.5], k = clamp(sg.t / Math.max(0.05, sg.at), 0, 1);
            if (k < 0.6) poseMix(this._from, wu, ease(k / 0.6), P); else if (k < 1) poseMix(wu, hit, (k - 0.6) / 0.4, P); else poseMix(hit, REST, sm(p, 0.7, 1), P);
            snap = true; stance = 1; break;
          }
          // the greatsword lifted point down in both hands, then planted upright in the stone and held there, and drawn out again
          case 'plant': {
            const wu = [-0.05, 1.86, 0.3, 0, -1.42, 0, 0, -0.16], hit = [-0.04, 1.2, 0.5, 0, -1.5, 0, 0, 0.2], t1 = PLANT.stab, t2 = PLANT.burst + 0.12;
            if (a.t < t1 * 0.62) poseMix(this._from, wu, ease(a.t / (t1 * 0.62)), P); else if (a.t < t1) poseMix(wu, hit, Math.pow((a.t - t1 * 0.62) / (t1 * 0.38), 2), P); else poseMix(hit, REST, sm(a.t, t2, a.dur), P);
            const down = sm(a.t, t1 * 0.6, t1) * (1 - sm(a.t, t2, a.dur - 0.04)); if (a.t > t1 && a.t < t2) P[1] += Math.sin(a.t * 90) * 0.012 * sm(a.t, t1 + 0.1, PLANT.burst); // (the sword trembles as the ground builds up)
            this._plant = down; snap = true; stance = 0.55 * (1 - down); this.head.rotation.x = 0.35 * down; break;
          }
          case 'parry': if (this.twohand) setP(-0.2, 1.32, 0.42, 1.25, 0.35, 0, -0.1, 0.05); else setP(-0.3, 1.3, 0.42, 1.1, 0.75, 0, -0.1, 0.05); stance = 0.7; break;
          // held: the spear up by the ear, the other hand on the target
          case 'jvAim': { const k = sm(a.t, 0, 0.18), W = [-0.38, 1.84, -0.12, -0.06, 0.06, 0, -0.55, -0.1]; for (let i = 0; i < 8; i++) P[i] = lerp(M.rest[i], W[i], k); left(lerp(0.3, 0.14, k), lerp(1.2, 1.52, k), lerp(0.16, 0.5, k)); if (k > 0.5) this._point = 1; stance = 0.7 * k; } break;
          // Skewer Rush: both feet planted, the spear drawn back to the hip; the leap, with one big thrust out of it; and down on both feet again behind the point (user, 2027-01-01: "not like the current one where its dolphin diving")
          case 'splunge': { const D = leapOf(a), c = sm(a.t, 0, D.from), q = sm(a.t, D.from, D.from + Math.min(0.20, (D.to - D.from) * 0.45)), e = 0.35 * sm(a.t, D.to + 0.07, a.dur + 0.02), C = [-0.32, 1.06, -0.10, 0.14, 0.02, 0, -0.85, 0.24], F = [-0.15, 1.26, 0.96, 0, -0.02, 0, 0.42, 0.20];
            for (let i = 0; i < 8; i++) P[i] = lerp(lerp(lerp(this._from[i], C[i], c), F[i], q), M.rest[i], e); snap = true; deep = (1.35 * c * (1 - q) + 1.45 * sm(a.t, D.to - 0.03, D.to + 0.05)) * (1 - e); stance = 0.9 * sm(a.t, D.to - 0.06, D.to + 0.02) * (1 - e); } break;
          // up on the shaft, then both hands swing it back as the boot comes forward
          case 'vault': { const u = sm(a.t, 0, 0.09), q = sm(a.t, 0.2, 0.36), e = sm(a.t, 0.5, a.dur - 0.05), Q = [-0.05, 1.5, 0.55, 0, -1.25, 0, 0, 0.12], F = [-0.4, 1.2, -0.1, -0.7, 0.15, 0, -0.35, -0.12]; for (let i = 0; i < 8; i++) P[i] = lerp(lerp(lerp(M.rest[i], Q[i], u), F[i], q), M.rest[i], e); snap = true; deep = 0.8 * sm(a.t, 0, 0.04) * (1 - sm(a.t, 0.05, 0.12)) + 1.25 * sm(a.t, 0.5, 0.6) * (1 - sm(a.t, 0.64, a.dur)); } break; // (down into the knees before it, and the landing caught low)
          case 'throw': {
            const wu = this.wid === 'hammer' ? [-0.16, 1.74, 0.16, -0.1, 2.1, 0, -0.3, -0.12] : [-0.38, 1.86, -0.18, -0.1, 2.1, 0, -0.6, -0.1], rel = [-0.2, 1.42, 0.6, 0.05, 0.1, 0, 0.5, 0.22];
            const k = clamp(sg.t / Math.max(0.05, sg.at), 0, 1);
            if (k < 0.65) poseMix(this._from, wu, ease(k / 0.65), P); else if (k < 1) poseMix(wu, rel, (k - 0.65) / 0.35, P); else poseMix(rel, REST, clamp((sg.t - sg.at) / Math.max(0.05, sg.dur - sg.at) * 1.3 - 0.3, 0, 1), P);
            snap = true; stance = k < 1 ? k : 1 - p; { const kb = BodySwing.aim(this, 'throw', sg.t, sg.at, sg.dur); if (kb) { deep = kb; left(0.36, 1.2, 0.1); BodySwing.hand(this, 'throw', sg.t, sg.at, sg.dur, 0, LT); } } break;
          }
          case 'thAxe': case 'thHurl': case 'thSpin': case 'thUnder': {
            const k = throwPose(THROWS[anim], this._from, this.aiming && this.wid === 'hatchet' ? AXE_BELT : REST, sg.t, sg.at, sg.dur, poseMix, P); left(0.3, 1.42, 0.5 * Math.min(1, k * 2)); snap = true; stance = k < 1 ? k : 1 - p; deep = 0.55 * sm(sg.t, sg.at - 0.04, sg.at + 0.08) * (1 - sm(sg.t, sg.at + 0.12, sg.dur)); { const kb = BodySwing.aim(this, anim, sg.t, sg.at, sg.dur); if (kb) deep = kb; BodySwing.hand(this, anim, sg.t, sg.at, sg.dur, 0, LT); } break; // (the weight goes down onto the front foot with it)
          }
          case 'dash': setP(-0.4, 1.0, -0.02, -2.0, 0.1, 0, -0.5, 0.25); break;
          case 'roll': setP(-0.2, 1.12, 0.24, 0.5, 0.7, 0, 0, 0.2); break;
          case 'swap': poseMix(M.rest, M.rest, 1, P); break; // (from where it hangs: over the left shoulder, or across from the left hip: meld.js)
          case 'cast': case 'cast2': setP(-0.24, 1.4, 0.44, 0, 0.9, 0, 0.1, 0.05); break;
          case 'drop': setP(-0.3, 0.95, 0.3, 0.2, 0.2, 0, 0, 0.4); break;
        }
      }
      switch (anim) { // looks for weapons without a path (staffs, guns, bow, gauntlets, daggers), and whole-body moves
        case 'slash': if (!M) { aR.x = lerp(lerp(0, -2.7, ease(up)), -0.3, ease(down)); aR.z = lerp(0, 0.6, up) - down * 0.9; eR.x = -0.6 * (1 - down); U.y = lerp(-0.5 * up, 0.45, ease(down)); } break;
        case 'slash2': if (!M) { aR.x = -1.45; aR.z = lerp(lerp(0, 1.0, ease(up)), -1.1, ease(down)); eR.x = -0.3; U.y = lerp(lerp(0, 0.6, up), -0.6, ease(down)); } break;
        case 'thrust': if (!M) { aR.x = lerp(lerp(-0.3, 0.2, up), -1.7, ease(down)) * (down < 0.8 ? 1 : 1 - (down - 0.8) * 2); eR.x = -1.4 * (1 - ease(down)); U.y = lerp(0, -0.35, up) + down * 0.6; } break;
        case 'stabR': aR.x = lerp(-0.4, -1.6, ease(down)) * (1 - Math.max(0, down - 0.7) * 2); eR.x = -1.5 * (1 - ease(down)) - 0.1; U.y = lerp(-0.45 * up, 0.5, ease(down)); stance = 0.7; break;
        case 'stabL': aL.x = lerp(-0.4, -1.6, ease(down)) * (1 - Math.max(0, down - 0.7) * 2); eL.x = -1.5 * (1 - ease(down)) - 0.1; U.y = lerp(0.45 * up, -0.5, ease(down)); stance = 0.7; stanceDir = -1; break;
        case 'stabX': aR.x = aL.x = lerp(lerp(0, -2.4, up), -1.5, ease(down)); aR.z = -0.4 * down; aL.z = 0.4 * down; eR.x = eL.x = -0.9 * (1 - down); U.x = lerp(-0.12 * up, 0.25, down); stance = 0.7; break;
        case 'chop': if (!M) { H.rotation.x = lerp(lerp(0, -1.5, ease(up)), 0.55, ease(down)); H.position.y = 1.2 + 0.35 * up * (1 - down); U.x = lerp(-0.15 * up, 0.3, down); } break;
        case 'sweep': if (!M) { H.rotation.y = lerp(lerp(0, 1.1, up), -1.3, ease(down)); U.y = lerp(lerp(0, 0.5, up), -0.7, ease(down)); } break;
        case 'spin': b.rotation.y = spinK(clamp(p / 0.9, 0, 1)) * TAU; if (M && !M.two) { const c = sm(p, 0, 0.1) * (1 - sm(p, 0.14, 0.3)); b.rotation.y -= 0.45 * c; b.rotation.x = 0.22 * c; } if (!M) { aR.x = -1.5; aR.z = -0.4; eR.x = -0.1; } break;
        // (a full turn takes a person with a weapon about half a second: user, 2026-12-26)
        // the greatsword's dash: one turn, the blade cuts for exactly as long as it turns (DASH_SPIN)
        case 'dashspin': { const D = DASH_SPIN, q = a.t - D.stop, run = sm(a.t, -0.02, 0.10) * (1 - sm(a.t, D.stop - 0.08, D.stop + 0.04)); b.rotation.y = dashTurn(a.t) * TAU + (q > 0 ? 0.5 * Math.sin(Math.min(Math.PI, q * 9.5)) * Math.exp(-q * 3) : 0); b.rotation.x = 0.26 * run - 0.08 * (q > 0 ? Math.exp(-q / 0.12) : 0); break; }
        case 'thSpin': { const w = sm(sg.t, 0, sg.at * 0.6), o = sm(sg.t, sg.at * 0.55, sg.at + 0.06), back = 1 - sm(p, 0.55, 1); b.rotation.y = (0.75 * w * (1 - o) - 0.55 * o) * back; LL.x = -0.55 * w * back; KL.x = 0.5 * w * (1 - o) * back + 0.25 * o * back; LR.x = 0.35 * o * back; KR.x = 0.3 * o * back; break; } // (wound up from the hips, one step into it; it used to be a whole turn in an eighth of a second)
        case 'axSpin': { const n = AX_TURNS(ev.length || 1), t1 = ev.length > 1 ? ev[ev.length - 1].at + 0.08 : (ev.length ? ev[0].at : a.dur * 0.5) + 0.3, k = spinK(clamp((a.t - 0.05) / (t1 - 0.05), 0, 1)), low = sm(a.t, 0, 0.12) * (1 - sm(a.t, t1, a.dur)); b.rotation.y = k * TAU * n; b.position.y = -0.14 * low; b.rotation.x = 0.1 * low; if (n > 2) { b.rotation.x += 0.13 * low * Math.sin(a.t * 7.3); b.rotation.z = 0.17 * low * Math.sin(a.t * 5.1 + 1); P[1] += 0.2 * low * Math.sin(a.t * 8.7); P[4] += 0.24 * low * Math.sin(a.t * 8.7); } stance = Math.max(stance, low); break; } // (a long spin reels about, the axe going high and low)
        case 'bey': { const t1 = ev.length ? a.dur - 0.28 * pace(a) : a.dur, k = spinK(clamp(a.t / t1, 0, 1)), low = sm(a.t, 0, 0.12) * (1 - sm(a.t, t1, a.dur)); b.rotation.y = k * TAU * BEY.turns(t1 / pace(a)); b.position.y = -0.10 * low; b.rotation.x = -0.05 * low + 0.05 * low * Math.sin(a.t * 4.1); b.rotation.z = 0.06 * low * Math.sin(a.t * 3.3 + 1); stance = Math.max(stance, 0.8 * low); break; } // (a top: straight up, only a slow sway)
        case 'axdrag': b.rotation.x = 0.34 * sm(a.t, 0, 0.1); break;
        case 'gspin': { const k = whirlK(a.t), low = sm(a.t, 0, 0.1) * (1 - sm(a.t, WHIRL.to, WHIRL.dur)); b.rotation.y = whirlTurn(a.t) * TAU; b.position.y = -0.16 * low; b.rotation.z = 0.1 * Math.sin(k * Math.PI); stance = Math.max(stance, low); break; }
        case 'wheel': b.rotation.y = -0.5 * sm(p, 0, 0.13) * (1 - sm(p, 0.17, 0.33)) + sm(p, 0.17, 0.82) * TAU; b.rotation.x = 0.2 * sm(p, 0, 0.12) * (1 - sm(p, 0.18, 0.33)); break;
        case 'lowspin': { const k = sm(p, 0.08, 0.72); b.rotation.y = k * TAU; b.position.y = -0.34 * sm(p, 0, 0.15) * (1 - sm(p, 0.75, 1)); LL.set(-1.35, 0, 0.3); LR.set(0.25, 0, -0.25); KL.x = 1.55; KR.x = 1.5; break; }
        // ---- mages with bare gauntlets (void, ice): the hands tell the spell
        case 'vOpen': { const o = ease(down); aR.set(lerp(-1.25, -1.0, o), 0, lerp(0.5 * up, -1.25, o)); aL.set(lerp(-1.25, -1.0, o), 0, lerp(-0.5 * up, 1.25, o)); eR.x = eL.x = lerp(-0.9, -0.15, o); U.x = lerp(0.4 * up, -0.12, o); stance = 0.8; break; } // hands together, then tears the ground open
        case 'vScream': { const o = ease(down); aR.set(lerp(-1.5 * up, 0.75, o), 0, lerp(0.7 * up, -0.95, o)); aL.set(lerp(-1.5 * up, 0.75, o), 0, lerp(-0.7 * up, 0.95, o)); eR.x = eL.x = lerp(-1.9 * up, -0.25, o); U.x = lerp(0.55 * up, -0.28, o); b.rotation.x = 0.22 * o; this.head.rotation.x = lerp(0.4 * up, -0.35, o); stance = 1; break; } // curls up, then throws the arms back and screams
        case 'vOrb': { const o = ease(down); aR.set(lerp(0.35 * up, -1.6, o), 0, 0.15); aL.set(lerp(-0.5 * up, -1.6, o), 0, lerp(-0.75 * up, -0.15, o)); eR.x = eL.x = lerp(-1.5 * up, -0.08, o); U.y = lerp(-0.75 * up, 0.05, o); U.x = lerp(0.15, 0.2, o); stance = 1; break; } // gathered at the hip, pushed out with both palms
        case 'vTether': { const pull = sm(down, 0.6, 0.95); aR.set(lerp(lerp(-0.6 * up, -1.6, Math.min(1, down * 3)), -0.7, pull), 0, 0.1); eR.x = lerp(-0.1, -2.0, pull); aL.set(-0.3, 0, 0.7); eL.x = -1.2; U.y = lerp(0.45, -0.6, pull); U.x = lerp(0.2, -0.15, pull); stance = 1; break; } // grabs, then hauls it back like a rope
        case 'vClaw': { const o = ease(down); aR.set(lerp(-2.8 * up, -0.55, o), 0, lerp(-0.55 * up, 0.95, o)); eR.x = lerp(-0.7 * up, -0.2, o); aL.set(0.5, 0, 0.5); eL.x = -0.8; U.y = lerp(-0.6 * up, 0.7, o); U.x = lerp(-0.12, 0.3, o); stance = 0.9; break; } // one long claw across the front
        case 'iWave': { const o = ease(down); aR.set(lerp(0.7 * up, -1.95, o), 0, 0.1); aL.set(lerp(0.4 * up, -1.6, o), 0, -0.1); eR.x = eL.x = lerp(-0.2, -0.35, o); U.x = lerp(0.65 * up, -0.05, o); U.y = lerp(-0.5 * up, 0.25, o); b.position.y = -0.16 * up * (1 - o); stance = 1; break; } // underhand, from the ground up
        case 'iSky': { const o = sm(down, 0.35, 0.95); aR.set(lerp(-2.95 * ease(up), -1.1, o), 0, lerp(-0.45 * up, 0.05, o)); aL.set(lerp(-2.95 * ease(up), -1.1, o), 0, lerp(0.45 * up, -0.05, o)); eR.x = eL.x = -0.15; U.x = lerp(-0.22 * up, 0.25, o); this.head.rotation.x = lerp(-0.45 * up, 0.1, o); break; } // both arms to the sky, pulls the storm down
        case 'iFan': { const q = a.t / a.dur, w = sm(q, 0, 0.24), o = sm(q, 0.2, 0.72), b = sm(q, 0.8, 1); aR.set(-1.5 * w * (1 - 0.6 * b), 0, lerp(-1.15 * w, 0.95, o) * (1 - 0.7 * b)); eR.x = lerp(-0.12 * w, -0.3, o) - 0.5 * b; aL.set(-0.4 * w, 0, 0.35 * w); eL.x = -1.1 * w; U.y = lerp(-0.45 * w, 0.5, o) * (1 - b); stance = 0.7 * w; break; } // cards from the wrist
        case 'iTotem': { const o = ease(down); aR.set(lerp(-0.75 * up, -2.5, o), 0, 0.12); aL.set(lerp(-0.75 * up, -2.5, o), 0, -0.12); eR.x = eL.x = lerp(-0.2, -0.5, o); U.x = lerp(0.85 * up, -0.1, o); b.position.y = -0.4 * up * (1 - o); LL.x = lerp(-1.2 * up, -0.2, o); KL.x = lerp(1.5 * up, 0.3, o); LR.x = 0.3; KR.x = lerp(1.6 * up, 0.3, o); break; } // kneels, lifts it out of the ground
        case 'iWind': { const k = sm(a.t, 0, 0.2), w = 0.03 * Math.sin(a.t * 31) * k; aR.set(lerp(-0.6, -1.5, k) + w, 0, lerp(0, 0.2, k)); aL.set(lerp(-0.6, -1.5, k) - w, 0, lerp(0, -0.2, k)); eR.x = eL.x = lerp(-1.2, -0.22, k); U.x = 0.16 * k; stance = 0.8 * k; break; } // both palms held out into the wind
        case 'iSlam': { const o = ease(down); aR.set(lerp(-2.9 * up, -0.75, o), 0, -0.2); aL.set(lerp(-2.9 * up, -0.75, o), 0, 0.2); eR.x = eL.x = -0.15; U.x = lerp(-0.25 * up, 0.9, o); b.position.y = lerp(0.12 * up, -0.38, o); LL.x = -1.2 * o; KL.x = 1.5 * o; LR.x = 0.3 * o; KR.x = 1.5 * o; break; } // both palms down on the ground
        case 'iMole': { const w = sm(a.t, 0, MOLE.touch * 0.42), o = sm(a.t, MOLE.touch * 0.3, MOLE.touch * 0.8), j = Math.sin(a.t * 46) * 0.03 * (a.t > MOLE.touch ? 1 : 0), k = Math.max(0.35 * w, o); aR.set(lerp(-2.5 * w, -0.95, o), 0, lerp(-0.3 * w, -0.12, o) + j); eR.x = lerp(-0.7 * w, -0.1, o); aL.set(lerp(-0.4 * w, 0.35, o), 0, lerp(0.35 * w, 0.75, o)); eL.x = lerp(-0.5 * w, -1.2, o); U.x = lerp(-0.16 * w, 0.98, o); U.y = lerp(-0.35 * w, 0.42, o) + j; b.position.y = -0.56 * k; this.head.rotation.x = -0.75 * o; LL.x = -1.72 * k; KL.x = 1.95 * k; LR.x = 0.12 * k; KR.x = 1.5 * k; break; } // the hand goes up, and down on one knee it strikes the ground: from there the ice goes; eyes on where
        case 'iPull': { const o = sm(a.t, 0.02, 0.12), q = 1 - sm(a.t, 0.3, 0.5), k = 1 - o; aR.set(lerp(-0.95, -2.75, o) * q, 0, 0.12 * o); eR.x = lerp(-0.1, -0.5, o) * q; aL.set(0.4 * q, 0, 0.6 * q); eL.x = -1.1 * q; U.x = lerp(0.98, -0.2, o) * q; U.y = lerp(0.42, -0.25, o) * q; b.position.y = -0.56 * k; LL.x = -1.72 * k; KL.x = 1.95 * k; LR.x = 0.12 * k; KR.x = 1.5 * k; stance = o; break; } // tears it up out of the ground
        case 'iShell': aR.set(-1.35, 0, 0.75); aL.set(-1.35, 0, -0.75); eR.x = eL.x = -1.9; U.x = 0.4; this.head.rotation.x = 0.4; b.position.y = -0.22; LL.x = -0.75; KL.x = 1.2; LR.x = -0.35; KR.x = 1.0; break; // arms crossed, curled up inside
        // ---- the fire staff (both hands on it)
        case 'fUplift': { const o = ease(down); H.position.set(-0.05, lerp(1.2 - 0.32 * up, 1.6, o), lerp(0.42, 0.36, o)); H.rotation.x = lerp(0.95 * up, -1.35, o); U.x = lerp(0.45 * up, -0.15, o); stance = 0.8; break; } // points into the ground, then heaves it up
        case 'fSky': { H.position.set(-0.02, 1.2 + 0.62 * ease(up), 0.2 + 0.15 * down); H.rotation.x = lerp(-1.5, -0.7, sm(down, 0.6, 1)); H.rotation.z = Math.sin(p * TAU * 1.6) * 0.45 * (1 - sm(down, 0.6, 1)); U.x = -0.15 * up; this.head.rotation.x = -0.35 * up; stance = 0.6; break; } // stirs the sky
        case 'lHurl': case 'lCall': case 'fHurl': { const o = ease(down); H.position.set(-0.1, lerp(1.2 + 0.5 * up, 1.3, o), lerp(0.32 - 0.3 * up, 0.72, o)); H.rotation.x = lerp(-1.15 - 1.15 * up, 0.12, o); U.x = lerp(-0.25 * up, 0.38, o); U.y = lerp(-0.4 * up, 0.25, o); stance = 1; break; } // from over the shoulder
        case 'lSlam': case 'lSet': case 'fSlam': { const o = ease(down); H.position.set(0, lerp(1.2 + 0.5 * up, 0.92, o), 0.4); H.rotation.x = -1.5; U.x = lerp(-0.12 * up, 0.35, o); b.position.y = lerp(0.08 * up, -0.22, o); LL.x = -0.8 * o; KL.x = 1.1 * o; LR.x = 0.3 * o; KR.x = 0.9 * o; break; } // the butt of the staff on the ground
        case 'fBolt': { const o = ease(down); H.position.set(-0.14, 1.36, lerp(0.32 - 0.36 * up, 0.74, o) - 0.25 * sm(down, 0.6, 1)); H.rotation.x = lerp(-0.5, -0.02, o); U.y = lerp(-0.6 * up, 0.2, o); stance = 1; break; } // a straight thrust, like a spear
        case 'bash': b.rotation.x = 0.2; if (!M) { aL.x = -1.4; aL.z = 0.2; } stance = 0.8; break;
        case 'shoot': if (!this.gun) { H.position.z = 0.32 - Math.sin(Math.min(1, p * 3) * Math.PI) * 0.15; H.rotation.x = -Math.sin(Math.min(1, p * 3) * Math.PI) * 0.25; } break;
        case 'cast': if (!M) { H.rotation.x = -Math.sin(p * Math.PI) * 0.6; H.position.z = 0.32 + Math.sin(p * Math.PI) * 0.25; U.x = Math.sin(p * Math.PI) * 0.12; } break;
        case 'cast2': if (!M) { H.rotation.x = lerp(-1.2, 0, ease(down)); H.position.y = 1.2 + (1 - down) * 0.35; aR.x = aL.x = lerp(-2.4, -1.1, down); eR.x = eL.x = -0.3; } break;
        case 'throw': if (!M) { if (this.twohand) { H.position.y = 1.5; H.rotation.x = -0.3; H.position.z = lerp(-0.2, 0.9, ease(down)); } else { aR.x = lerp(lerp(0, -2.8, up), -0.6, ease(down)); eR.x = -0.9 * (1 - down); U.y = lerp(-0.4 * up, 0.4, down); } } break;
        case 'plant': { const k = this._plant || 0, q = a.t - PLANT.burst, h = q > 0 ? Math.exp(-q * 11) * k : 0; b.position.y = lerp(b.position.y, -0.43, k); LL.x = lerp(LL.x, -1.42, k); KL.x = lerp(KL.x, 1.5, k); LR.x = lerp(LR.x, 0.12, k); KR.x = lerp(KR.x, 1.5, k); LL.z = lerp(LL.z, 0.16, k); LR.z = lerp(LR.z, -0.1, k); H.position.y += 0.16 * k; U.x += 0.14 * k + 0.16 * h; break; } // (down on one knee behind the sword)
        case 'splunge': { const D = leapOf(a), L = D.to - D.from, c = sm(a.t, 0, D.from) * (1 - sm(a.t, D.from, D.from + 0.06)), air = sm(a.t, D.from, D.from + 0.10) * (1 - sm(a.t, D.to - Math.min(0.12, L * 0.3), D.to)), g = sm(a.t, D.to - Math.min(0.16, L * 0.4), D.to - 0.02) * (1 - sm(a.t, D.to, D.to + 0.06));
          b.rotation.x = 0.16 * c + 0.20 * air; LL.x = lerp(lerp(LL.x, -0.62, c), lerp(-1.05, -0.62, g), air); KL.x = lerp(lerp(KL.x, 1.10, c), lerp(1.15, 0.45, g), air); LR.x = lerp(lerp(LR.x, -0.62, c), lerp(0.62, 0.20, g), air); KR.x = lerp(lerp(KR.x, 1.10, c), lerp(0.75, 0.40, g), air); LL.z = lerp(LL.z, 0.10, Math.max(c, air)); LR.z = lerp(LR.z, -0.10, Math.max(c, air)); this.head.rotation.x = -0.16 * Math.max(c, air); if (air > 0.05) stance = 0; } break; // (the front knee drives up, the back leg pushes off and trails, then both reach for the ground)
        case 'vault': { const u = sm(a.t, 0.05, 0.16), q = sm(a.t, 0.18, 0.3), e = sm(a.t, 0.47, 0.6), k = u * (1 - e); b.rotation.x = lerp(0.25, -0.74, q) * k; LR.x = lerp(LR.x, lerp(-0.9, -1.5, q), k); KR.x = lerp(KR.x, lerp(1.5, 0.12, q), k); LL.x = lerp(LL.x, lerp(0.3, -0.95, q), k); KL.x = lerp(KL.x, 1.5, k); this.head.rotation.x = 0.3 * q * k; if (k > 0.05) stance = 0; } break;
        case 'leap': if (this.shield && M && !M.two) { const hit = (ev.find(x => x.at > 0.2) || { at: a.dur * 0.7 }).at, coil = 0, air = sm(a.t, -0.02, 0.10) * (1 - sm(a.t, hit - 0.10, hit - 0.01)), fold = sm(a.t, hit - 0.10, hit + 0.01) * (1 - sm(a.t, hit + 0.12, a.dur + 0.05)), land = sm(a.t, hit - 0.03, hit + 0.05);
          b.rotation.x = 0.30 * coil - 0.36 * air + 0.44 * fold; b.position.y -= 0.16 * coil; const w = Math.max(air, fold * (1 - land)); LL.x = lerp(LL.x, lerp(-1.42, -0.75, fold), w); KL.x = lerp(KL.x, lerp(1.65, 0.7, fold), w); LR.x = lerp(LR.x, lerp(0.62, 0.35, fold), w); KR.x = lerp(KR.x, lerp(1.25, 0.8, fold), w); LL.z = lerp(LL.z, 0.10, w); LR.z = lerp(LR.z, -0.12, w); LL.x -= 0.5 * coil; LR.x -= 0.5 * coil; KL.x += 1.0 * coil; KR.x += 1.0 * coil; stance = 0.95 * land * (1 - sm(p, 0.9, 1)); break; } else { const e = ev.find(x => x.at > 0.2), l = e ? sm(a.t, e.at - 0.02, e.at + 0.07) : 0, w = Math.sin(p * Math.PI) * (1 - l); b.rotation.x = 0.25 * w; if (w > 0.01) { LL.x = lerp(LL.x, 0.5 * w, 1 - l); LR.x = lerp(LR.x, -1.2 * w, 1 - l); KL.x = lerp(KL.x, 1.2 * w, 1 - l); KR.x = lerp(KR.x, 1.2 * w, 1 - l); } stance = 0.9 * l * (1 - sm(p, 0.9, 1)); break; } // (both feet come down with the blow)
        case 'roll': {
          const dd = a.dash ? a.dash.dir : fwd(this.yaw);
          const fa = dd.x * sy + dd.z * cy, sa = dd.x * -cy + dd.z * sy;
          // reach forward and down, tuck, over the shoulder, and up onto the feet already running; applied after the smoothing below
          const tuck = sm(p, 0.08, 0.27) * (1 - sm(p, 0.50, 0.74));
          const dl = Math.hypot(fa, sa) || 1;
          const tl = a.over || (a.over = sa < -0.1 ? -0.66 : 0.66), ct = Math.cos(tl), st = Math.sin(tl); // over one shoulder, not straight over the head
          this._roll = { ax: (fa * ct - sa * st) / dl, az: (sa * ct + fa * st) / dl, ang: ROLL_TURN(p), s: tuck }; if (p > 0.955) this._roll = null; // (up and running: the stride takes over)
          // push off with the back leg and go down over the leading knee, both hands to the ground; a ball with the chin on the chest; then one foot flat under the body, the other knee low behind it, and out of that straight into the stride
          const reach = sm(p, 0, 0.12) * (1 - sm(p, 0.20, 0.34)), push = sm(p, 0, 0.09), ball = sm(p, 0.12, 0.30), up = sm(p, 0.48, 0.68), go2 = sm(p, 0.70, 0.93), G0 = [LL.x, KL.x, LR.x, KR.x], leg = (g, a1, a2, a3) => lerp(lerp(lerp(lerp(g, a1, push), a2, ball), a3, up), g, go2);
          LL.set(leg(G0[0], -0.95, -2.15, -1.50), 0, 0.06 * (1 - go2)); KL.x = leg(G0[1], 1.15, 2.20, 1.55); LR.set(leg(G0[2], 0.50, -1.85, -0.35), 0, -0.06 * (1 - go2)); KR.x = leg(G0[3], 0.45, 1.95, 1.50);
          aR.x = aL.x = -1.45 * tuck - 1.75 * reach; eR.x = eL.x = -1.45 * tuck - 0.25 * reach; aR.z = 0.22 * tuck; aL.z = -0.22 * tuck; U.set(0.85 * tuck + 0.30 * reach + 0.16 * up * (1 - go2), 0, 0);
          this.head.rotation.x = 1.02 * tuck + 0.25 * reach * (1 - tuck); this.head.rotation.z = (a.over || 0) * 0.55 * tuck; /* (chin on the chest, ear away from the shoulder that takes the weight: never over the top of the head) */ V.land = Math.max(V.land, 0.30 * up * (1 - go2)); V.hip *= 0.5;
          break;
        }
        case 'dash': if (this.wid === 'fire') { // the burning rocket: gathered low, then flat through the air, staff ahead, legs together behind (user, 2026-12-27)
          const D = a.dash || {}, from = D.from ?? 0.18, q = sm(a.t, from - 0.03, from + 0.12), e = sm(a.t, (D.to ?? a.dur) - 0.1, (D.to ?? a.dur) + 0.05), k = q * (1 - e), g = sm(a.t, 0, from * 0.8) * (1 - q); b.rotation.x = lerp(0.35 * g, 1.18, k); b.position.y = lerp(b.position.y - 0.2 * g, 0.7, k); b.position.z = -0.72 * k; LL.x = lerp(LL.x, 0.3, k); LR.x = lerp(LR.x, 0.42, k); KL.x = lerp(KL.x, 0.22, k); KR.x = lerp(KR.x, 0.38, k); LL.z = LR.z = 0; KL.x += 0.5 * g; KR.x += 0.5 * g; this.head.rotation.x = -0.75 * k; if (k > 0.05) stance = 0; if (H) { H.position.z += 0.18 * k; H.rotation.x -= 0.12 * k; } break; }
          b.rotation.x = 0.4; if (!M) { aR.x = aL.x = 0.6; } break;
        case 'drink': left(0.05, 1.76, 0.2); aL.x = -2.2; aL.z = 0.6; eL.x = -1.2; this.head.rotation.x = -0.3; break;
        case 'parry': if (!M) { aR.x = -1.3; aR.z = 0.7; if (this.blade) this.blade.rotation.x = Math.PI / 2 - 1.2; U.y = -0.4; } break;
        case 'drop': U.x = 0.6; KL.x = KR.x = 0.9; LL.x = LR.x = -0.6; b.position.y = -0.18; break;
        case 'swap': if (!M) { aR.x = -2.2 * Math.sin(p * Math.PI); aR.z = 0.5 * Math.sin(p * Math.PI); if (this.twohand) H.position.y = 1.2 + Math.sin(p * Math.PI) * 0.4; } break;
      }
    }
    if (!a || !HEAD_POSES.has(a.anim)) this.head.rotation.x = a ? 0 : -clamp(b.rotation.x, 0, 0.3) * 0.75; // (leaning into a run, still looking ahead)
    if (this.blocking) {
      const GP = this._gp || (this._gp = { setP, left, head: this.head }); GP.setP = setP; GP.left = left; GP.H = H; GP.U = U; GP.M = M; Guard.pose(this, GP); // (guard.js)
      if (a) stance = Math.max(stance, 0.6);
    }
    // guns: carried low and across, at the shoulder to aim and shoot (following your aim up and down), tipped up to reload
    this.gun = this.wid === 'musket' || this.wid === 'blunder'; this.free = { L: null, R: null }; if (!this.blocking || M) this.gripAt = this.gripL = null; if (this.wid === 'musket' && this.skel) { const far = !a && !this.blocking && !this.aiming && !this.charging && !this.prep && !this.has('down'); this._gl = lerp(this._gl ?? 0.37, far ? 0.38 : 0.37, 1 - Math.exp(-dt * 14)); if (this.gripL == null && Math.abs(this._gl - 0.32) > 0.002) this.gripL = this._gl; } /* (carried, the left hand lies far out on the barrel with its elbow low. user, 2026-12-30: "fix the arm holding musket") */ this._tilt = lerp(this._tilt || 0, this._cheek || 0, 1 - Math.exp(-dt * 14)); this._cheek = 0; this.head.rotation.z = this._tilt;
    if (this.gun) {
      const sh = a && (a.anim === 'shoot' || a.anim === 'brace'), aimP = Math.asin(clamp(this.aimDir.y || 0, -0.8, 0.8));
      const ld = loading(this), ts = a && TOSS[a.anim]; if (sh) this._shoulder = 0.3; if (ld || ts) this._shoulder = 0;
      this._shoulder = Math.max(0, (this._shoulder || 0) - dt);
      if (ts) { tossPose(this, a, U); stance = Math.max(stance, 0.55); }
      else if (ld) loadPose(this, U);
      else if (sh || this.aiming || this._shoulder > 0 || this.has('stance')) {
        const kt = sh ? a.t - (a.events && a.events.length ? a.events[0].at : 0) : 1, kick = recoil(kt, this.kick); // back hard with the bang, then it swings down again
        shoulderPose(this, a, aimP, kick, kt, U); stance = Math.max(stance, 0.78); deep = Math.max(deep, 0.3);
      } else if (this.reload > 0.2 && this.wid !== 'musket') { H.position.set(-0.05, 1.02 + Math.sin(G.time * 9) * 0.02, 0.3); H.rotation.set(-0.85 + Math.sin(G.time * 9) * 0.05, 0.45, 0); U.x = 0.12; this.head.rotation.x = 0.25; }
      else { const q = GS.pump || [0, 0, 0, 0, 0], s2 = Math.cos(this.walk * 2); H.position.set(GUN_CARRY[0] + cs * amp * q[0], GUN_CARRY[1] + s2 * amp * q[1] + 0.03 * run, GUN_CARRY[2] + sn * amp * q[2]); H.rotation.set(GUN_CARRY[3] - 0.2 * run + s2 * amp * q[4], GUN_CARRY[4] + sn * amp * q[3], 0); if (RD.gun) { const r = RD.gun; H.position.set(lerp(H.position.x, r[0], rk), lerp(H.position.y, r[1], rk), lerp(H.position.z, r[2], rk)); H.rotation.set(lerp(H.rotation.x, r[3], rk), lerp(H.rotation.y, r[4], rk), 0); } }
      { const up = sh || ld || this.aiming || this._shoulder > 0 || this.has('stance') ? 1 : 0; { const x = (this._gunK || 0) - up, r = ((this._gunKv || 0) + 24 * x) * dt, e = Math.exp(-24 * dt); this._gunK = clamp(up + (x + r) * e, 0, 1); this._gunKv = ((this._gunKv || 0) - 24 * r) * e; } const ok = this._gunOk = this.wid === 'musket' && !!this.skel && !ts && !this.free.L && !this.free.R && !this._roll && !this.has('down') && !(this._prone > 0.05) && !(a && (a.kind === 'climb' || a.kind === 'drink')); gunHands(this, ok, this._mgun && G.time - this._mgun.at < 0.2 ? clamp(this._mgun.w, 0, 1) : this._gunK); }
    } else if (this.aiming && !a) { H.position.set(-0.12, 1.5, 0.25); }
    if (!this.gun) spearHands(this, this.wid === 'spear' && this.skel && this.twohand && !this.blocking && !this._roll && !this.has('down') && !this.aimJ && !(this._prone > 0.05) && (this._one || 0) < 0.35 && (a ? /^(sp[ABC]|poke|pokes|splunge|stabH)$/.test(a.anim) : true));
    { const pp = this._pp || (this._pp = {}); pp.U = U; pp.H = H; pp.aL = aL; pp.eL = eL; pp.head = this.head; stance = Math.max(stance, palmPose(this, dt, pp), bleedPose(this, dt, pp)); deep = Math.max(deep, this._palmDeep || 0); } // mages: the arm held out to shoot, blood for mana (handcast.js)
    if (this.channeling) { H.rotation.x = -0.15; H.position.z = 0.55; }
    // a short gesture for the skills that work at once (you keep running through it; swinging, rolling or blocking ends it)
    if (this.flo && ((this.flo.t += dt) > this.flo.dur || (a && a.kind !== 'swap') || this.blocking || this.has('stun'))) this.flo = null;
    if (this.flo) {
      const q = this.flo.t / this.flo.dur, k = sm(q, 0, 0.22) * (1 - sm(q, 0.72, 1)), hit = Math.abs(Math.sin(q * Math.PI * 2.5));
      switch (this.flo.pose) {
        case 'roar': for (const [i, v] of [[0, -0.72], [1, 1.36], [2, 0.12], [3, -1.15], [4, 0.75], [6, 0], [7, -0.24]]) P[i] = lerp(P[i], v, k); left(lerp(0.36, 0.74, k), lerp(1.12, 1.36, k), 0.1); this.head.rotation.x = -0.42 * k; break; // arms wide, head back
        // Berserk Rage: hunched, drawing breath, then everything thrown open and screaming at the sky, shaking with it (user, 2027-01-01: "just yells like a berserk maniac")
        case 'rage': { const i0 = sm(q, 0, 0.13) * (1 - sm(q, 0.15, 0.25)), o = sm(q, 0.16, 0.25) * (1 - sm(q, 0.82, 1)), sh = o * 0.014 * (Math.sin(G.time * 71) + 0.6 * Math.sin(G.time * 113)), I = [-0.20, 1.10, 0.34, 0.5, 0.4, 0, 0.10, 0.52], O = [-0.80, 1.30 + sh, 0.10, -1.25, 0.75 + sh * 4, 0, sh, -0.46]; for (let i = 0; i < 8; i++) P[i] = lerp(lerp(P[i], I[i], i0), O[i], o); const m = Math.max(i0, o); left(lerp(0.36, lerp(0.16, 0.80, o), m), lerp(1.12, lerp(1.12, 1.28, o) + sh, m), lerp(0.16, lerp(0.34, 0.08, o), m)); b.rotation.x += 0.18 * i0 - 0.20 * o; this._rageK = m; this.head.rotation.x = 0.45 * i0 - 0.62 * o + sh * 5; this.head.rotation.z = sh * 5; stance = Math.max(stance, 0.95 * m); deep = Math.max(deep, 1.15 * i0 + 0.9 * o); break; }
        case 'will': for (const [i, v] of [[0, -0.16], [1, 1.42], [2, 0.5 + 0.08 * hit], [3, 1.15], [4, 0.85], [6, 0.05], [7, 0.02]]) P[i] = lerp(P[i], v, k); left(0.2, 1.3, lerp(0.3, 0.48 - 0.06 * hit, k), 0.2, 0.05); stance = Math.max(stance, 0.5 * k); break; // blade on shield, twice
        case 'ram': H.position.set(lerp(H.position.x, 0.02, k), lerp(H.position.y, 0.98 - 0.1 * hit, k), lerp(H.position.z, 0.34, k)); H.rotation.set(lerp(H.rotation.x, -1.3, k), lerp(H.rotation.y, 0.1, k), 0); U.x += 0.14 * k; this.head.rotation.x = 0.35 * k; break; // butt on the ground, packing powder
        case 'flint': H.position.set(lerp(H.position.x, -0.02, k), lerp(H.position.y, 1.3, k), lerp(H.position.z, 0.36, k)); H.rotation.set(lerp(H.rotation.x, -0.12 - 0.12 * hit, k), lerp(H.rotation.y, 1.0, k), 0); this.head.rotation.x = 0.28 * k; break; // across the chest, sparks at the lock
        case 'brace': this._shoulder = 0.3; stance = Math.max(stance, k); break;
        case 'unsheathe': aR.set(lerp(aR.x, lerp(-0.7, -2.1, ease2(q)), k), 0, lerp(aR.z, lerp(1.1, -0.9, ease2(q)), k)); eR.x = lerp(eR.x, -0.35, k); U.y += lerp(0.55, -0.5, ease2(q)) * k; break; // drawn from the other hip in one long arc
      }
    }
    if (rk > 0.002 && !a && !(this.flo && this.flo.pose === 'rage')) { // (the weapon and the free hand of the ready stance)
      if (M && RD.hold) for (let i = 0; i < 8; i++) P[i] = lerp(P[i], RD.hold[i], rk);
      if (RD.left) for (let i = 0; i < 5; i++) LT[i] = lerp(LT[i], RD.left[i] || 0, rk);
      if (RD.staff && !M) { const r = RD.staff; H.position.set(lerp(H.position.x, r[0], rk), lerp(H.position.y, r[1], rk), lerp(H.position.z, r[2], rk)); H.rotation.set(lerp(H.rotation.x, r[3], rk), lerp(H.rotation.y, r[4], rk), lerp(H.rotation.z, r[5], rk)); }
      if (RD.arms && !this.has('voidblade') && !this.flo) { const r = RD.arms, w = br * 0.05; aR.x = lerp(aR.x, r[0] - w, rk); aR.z = lerp(aR.z, r[1], rk); eR.x = lerp(eR.x, r[2], rk); aL.x = lerp(aL.x, r[3] - w, rk); aL.z = lerp(aL.z, r[4], rk); eL.x = lerp(eL.x, r[5], rk); }
    }
    // A spear that has just been used stays ready in both hands, and only then sinks back to the side in one; into a blow it comes up the same way. It used to be at the side in one picture and level in the next (user, 2026-12-30: "the spear is like teleporting, it needs a smoother transition into the light hit and the heavy hit")
    if (M && M.lone) { const use = this.blocking || this.charging || this.prep || (a && ['light', 'heavy', 'ability'].includes(a.kind)); if (use) this._used = G.time; const on = use || G.time - (this._used ?? -9) < 1.5, v = this._rd2 = clamp((this._rd2 || 0) + (on ? dt * (use ? 6.5 : 4) : -dt * 1.7), 0, 1), k = v * v * (3 - 2 * v); this._rdk = k; if (!a && k > 0) for (let i = 0; i < 8; i++) P[i] = lerp(P[i], M.ready[i], k); if (a && REST) for (let i = 0; i < 8; i++) REST[i] = lerp(REST[i], M.ready[i], Math.max(k, 0.98)); /* (always: with k at 1 it was left out, and after every thrust the point dropped to the ground first) */ }
    // button held: the weapon is already going back while it isn't decided yet whether this is a light or a heavy
    if (M && !a && this.aiming && this.wid === 'hatchet') { // ready to throw: the axe behind the head, off hand pointing at the target. Without right mouse it is held out in front like any other axe
      const k = this._axL = this.charging || this.prep ? Math.min(1, (this._axL || 0) + dt / 0.85) : (this._axL || 0) * Math.exp(-dt * 9);
      if (this.axeCd > AXE_NEXT) for (let i = 0; i < 8; i++) P[i] = AXE_BELT[i]; else for (let i = 0; i < 8; i++) P[i] = lerp(AXE_AIM[i], AXE_LOAD[i], k);
      left(0.14, 1.52, 0.5); this._point = 1; stance = Math.max(stance, 0.7);
    } else if (M && !a && !this.blocking && (this.charging || this.prep)) {
      // the weapon rises steadily for as long as the button is held and only gets to the very top as the blow goes off (user, 2026-12-26: "the sword should be constantly moving up, and then once it's at the top is when it goes off"; it used to be up there at once and wait)
      const nm = swingName(wM, this.charging ? M.charge : this.combo % 2 && G.time - this.lastLight < 1 ? (M.two ? 'sweep2' : 'slash2') : M.charge), W0 = SWINGS[nm].w, C = this._cp || (this._cp = { n: '', at: -9, e: 0, R: 1, c: false, f: null });
      if (C.n !== nm || G.time - C.at > 0.1) { const Q = this._prev; C.n = nm; C.e = 0; C.R = (this.charging ? HEAVY.full - HEAVY.from : HEAVY.full) + (M.top || 0.2); C.f = Q ? [Q[21], Q[22], Q[23], Q[16], -Q[15], Q[17], Q[29], Q[28]] : P.slice(); } C.at = G.time; C.c = this.charging; C.e += dt * (this.charging && this.has('fury') ? 2 : 1);
      const k = Math.min(1, C.e / C.R); for (let i = 0; i < 8; i++) P[i] = lerp(C.f[i], W0[i], M.both ? windUp(k) : k); if (M.both) { const q = sm(k, 0, 0.35), y = 0.04 - b.rotation.y; P[3] = lerp(P[3], y, q); P[4] = lerp(P[4], W0[4], q * 0.8); } /* (a spear being drawn back keeps its point on the enemy, however the body is turned) */
      if (this.wid === 'hammer') { const s = Math.sin(Math.PI * k); P[4] -= 0.85 * s; P[1] += 0.06 * s; P[2] += 0.14 * s; } // (it lies on the shoulder: heaved up off it, upright, and over behind the head)
      stance = Math.max(stance, this.charging ? 0.35 + 0.45 * k : 1.6 * k);
    } else if (this.charging && !M) { const k = this._cu = Math.min(1, (this._cu || 0) + dt / 0.6), q = k * (2 - k); if (this.twohand) { H.position.z = lerp(H.position.z, -0.02, q); H.position.y += 0.12 * q; } else { aR.x = lerp(aR.x, -2.4, q); aR.z = lerp(aR.z, 0.4, q); eR.x = lerp(eR.x, -0.8, q); } } else this._cu = 0;
    if (M) { H.position.set(P[0], P[1], P[2]); H.rotation.set(-P[4], P[3], P[5]); U.y += P[6]; U.x += P[7]; }
    const lunge = !!(a && a.dash && a.dash.near && a.dash.dist > 0.55 && this._prev && !(this.yOff > 0.05)); if (lunge) stanceDir = Gait.stepSide(this, a, this._prev);
    if (stance > 0 && !(this.yOff > 0.05)) { // feet planted: one leads, knees bent, weight low
      LL.y = lerp(LL.y, 0, stance); LR.y = lerp(LR.y, 0, stance);
      const k = lerp(stance * (speed > 3 && !(a && a.dash) ? 0.45 : 0.85) * (a ? 1 : 1 - 0.8 * go), stance * 0.14, this.wid === 'hatchet' && !a ? stif : 0), s = stanceDir; /* (aiming the hatchet he is as tall standing as walking: he sank and rose by nine inches with every start and stop) */ // (with a guard up or a gun aimed the feet go on stepping)
      LL.x = lerp(LL.x, s > 0 ? -0.62 : 0.42, k); LR.x = lerp(LR.x, s > 0 ? 0.42 : -0.62, k); LL.z = lerp(LL.z, 0.12, k); LR.z = lerp(LR.z, -0.12, k);
      KL.x = lerp(KL.x, s > 0 ? 0.65 : 0.3, k); KR.x = lerp(KR.x, s > 0 ? 0.3 : 0.65, k); b.position.y = a ? lerp(b.position.y, -0.12, k) : lerp(lerp(Gait.stand(LL, LR, KL, KR), -0.12, k * 0.6) - V.land * 0.2, b.position.y - 0.04 * k, this._mvk || 0); /* (walking, the recorded stride says how high the hips are. It was worked out here from the legs of the old stride: with a guard up, charging or aiming they dropped by up to nine inches in the middle of a step) */
    }
    { // the hips drop with a hard blow and stay down for a moment; both feet stay on the ground. Through a whole chain of cuts they never come right up (studied 2026-12-25)
      const cw = this._cw = lerp(this._cw || 0, M && a && (a.kind === 'light' || a.kind === 'heavy') ? 1 : 0, 1 - Math.exp(-dt * (a ? 11 : 6))); if (cw > 0.01) deep = Math.max(deep, cw * (0.62 - 0.34 * Math.min(1, stance)) * (a ? 1 : 1 - 0.75 * go));
      // weight on the move: who starts, stops or changes direction at a run sinks into the knees first, twice as deep to turn right round, and comes up out of it (as in the user's own New World clip of 2026-12-19, 09.54: she drops low into the turn with the back leg long)
      { const w = this._sink || (this._sink = { x: 0, z: 0, d: 0, v: 0 }), free = this.alive && !this._roll && !this.has('down') && this.yOff < 0.05 && !(a && a.dash) && !this._lo, vx = this.velEst.x, vz = this.velEst.z, sp = Math.hypot(vx, vz); const pv = Gait.pivot(this, dt, V); if (sp > 9 || !free || pv > 0) { w.x = vx; w.z = vz; } else { const k = 1 - Math.exp(-dt * 13); w.x += (vx - w.x) * k; w.z += (vz - w.z) * k; }
        const want = free ? Math.min(1.05, Math.hypot(vx - w.x, vz - w.z) / 5.6 * 0.92) * (a ? 0.45 : 1) * lerp(1, 0.45, clamp((Math.min(sp, Math.hypot(w.x, w.z)) - 1) / 2, 0, 1)) /* (running before and after: a turn, firm; a start or a stop gives more) */ : 0, O = want > w.d ? 42 : 11, q = Math.exp(-O * dt), e = w.d - want, r = (w.v + O * e) * dt; w.d = want + (e + r) * q; w.v = (w.v - O * r) * q; if (!Number.isFinite(w.d)) { w.d = w.v = 0; } }
      const to = this.yOff > 0.05 ? 0 : Math.max(0, this._sink.d) * 1.15 * (1 - 0.9 * stif) + deep * (speed > 3 && !(a && a.dash) ? 0.4 : 1), d = this._deep = lerp(this._deep || 0, to, 1 - Math.exp(-dt * (to > (this._deep || 0) ? 34 : 15)));
      if (d > 0.01 && !this._roll) { const F = stanceDir > 0, a1 = F ? LL : LR, a2 = F ? LR : LL, k1 = F ? KL : KR, k2 = F ? KR : KL; a1.x -= 0.42 * d; k1.x += 0.75 * d; k2.x += 0.5 * d; b.position.y = lerp(lerp(b.position.y, Math.min(b.position.y, Gait.stand(LL, LR, KL, KR)), Math.min(1, d * 2)), b.position.y - 0.10 * d, this._mvk || 0); U.x += 0.07 * d; } /* (on the move the recorded stride moves the legs: read off the old ones, the hips fell by up to 16 inches when a run began on the wrong foot. 2026-12-31) */
      if (!a) Gait.pivotBody(this, dt, yaw, b, U);
    }
    if (this.has('down')) {
      // knocked down: on your back, getting up in the last moment
      const s = this.st.down; const up = clamp(s.t / 0.35, 0, 1);
      b.rotation.x = -1.45 * up; b.position.y = 0.15 * up; b.position.z = 0.35 * up;
      LL.x = -0.4 * up; LR.x = 0.1 * up; KL.x = 0.9 * up; KR.x = 0.3 * up; aR.x = aL.x = -2.6 * up;
    }
    if (this.holdOff) H.position.add(this.holdOff);
    if (this.has('stagger')) {
      reelPose(this, dt, { b, U, H, aR, aL, eR, eL, LL, LR, KL, KR, L: LT, head: this.head }, M);
    } else this._reel = null;
    if (this.jolt) { // hit: the chest and head snap away from the side the blow came from, then swing back once
      const j = this.jolt; j.t += dt; if (j.t > 0.36 || this._roll || this.has('down')) this.jolt = null;
      else if (j.t < 0) { const w = 0.02 * j.a * Math.sin(j.t * 210); b.position.x += w * j.f; b.position.z += w * j.s; } // (a big blow: for a blink it is stuck in the body, which only trembles, then everything gives way)
      else { const w = j.a * Math.min(1, j.t / 0.03) * Math.exp(-j.t * 9) * Math.cos(j.t * 13); U.x += 0.42 * j.f * w; U.z -= 0.4 * j.s * w; U.y += 0.3 * j.s * w; this.head.rotation.x += 0.5 * j.f * w; b.position.z += 0.07 * j.f * w; b.position.x += 0.07 * j.s * w; KL.x += 0.2 * Math.abs(w); KR.x += 0.2 * Math.abs(w); }
    }
    if (this.bounce > 0) { this.bounce = Math.max(0, this.bounce - dt * 5.5); const w = this.bounce * this.bounce; if (M) { H.position.z -= 0.16 * w; H.position.y += 0.1 * w; H.rotation.x -= 0.45 * w; } U.x -= 0.16 * w; U.y += 0.22 * w; } // the weapon comes back off a shield
    if (this.blockHit > 0) { this.blockHit = Math.max(0, this.blockHit - dt * 6); U.x -= 0.22 * this.blockHit; b.position.z -= 0.05 * this.blockHit; KL.x += 0.15 * this.blockHit; } // the shock of a blocked blow
    if (this.charging) {
      const c = clamp((G.time - (this.chargeStart || G.time) - 0.22) / 0.6, 0, 1);
      if (c >= 1 && !this.chargeFull) { this.chargeFull = true; Sfx3(this, 'chargeReady', 0.7); G.fx.burst(this.chest(), 0xffd36b, 8, 2); }
      this.chargeGlow = 0.15 + c * 0.25 * (0.6 + 0.4 * Math.sin(G.time * 20));
    } else { this.chargeFull = false; this.chargeStart = G.time; }
    if (a && a.anim === 'brace') bracePose(a, b, LL, LR, KL, KR);
    const up = a && a.kind === 'climb'; if (up) climbPose(this, a, b, U, aR, aL, eR, eL, LL, LR, KL, KR);
    if (this.has('stance') && !this._roll && !this.has('down') && !(a && a.anim === 'roll')) { b.position.y = -0.42; LL.x = -1.5; LR.x = 0.12; KL.x = 1.5; KR.x = 1.5; LL.y = LR.y = 0; LL.z = 0.12; LR.z = -0.1; } // down on one knee
    if (this.yOff > 0.05 && !up && !(a && (a.anim === 'roll' || a.anim === 'leap' || a.anim === 'splunge' || a.anim === 'vault'))) { // in the air: one knee drives up and the other leg trails, then both reach for the ground (as studied, 2026-12-24)
      const k = clamp(this.yOff / 0.22, 0, 1), vy = this.vy || 0, up1 = sm(vy, 1, 6), dn = sm(-vy, 1, 6), mix = (r, m, f) => m + (r - m) * up1 + (f - m) * dn; if (V.jl == null) V.jl = speed > 1 ? (LL.x < LR.x ? 1 : 0) : 1;
      const F1 = V.jl ? LL : LR, F2 = V.jl ? LR : LL, G1 = V.jl ? KL : KR, G2 = V.jl ? KR : KL; F1.x = lerp(F1.x, mix(-1.2, -0.95, -0.72), k); G1.x = lerp(G1.x, mix(1.45, 1.35, 0.85), k); F2.x = lerp(F2.x, mix(0.42, 0.05, -0.2), k); G2.x = lerp(G2.x, mix(0.4, 0.95, 0.75), k);
      if (!a) { b.rotation.x += (0.06 * up1 - 0.1 * dn) * k; U.x += 0.08 * dn * k; }
      if (!a && !this.blocking && !this.aiming) { aR.z -= 0.35 * k; aL.z += 0.35 * k; }
    }
    if (this.yOff <= 0.02) V.jl = null;
    if (this.has('riposte') && this.blade && !M) this.blade.rotation.x = Math.PI / 2 - 1.2;
    crouchPose(this, dt, { b, U, LL, LR, KL, KR, go, cs, sn, amp }); // (low.js)
    this.flowSwap(H); // (flow.js)
    // smoothing: every joint eases from last frame's pose to this frame's target (fast during attacks, softer otherwise)
    if (!this._joints) {
      const R = (o) => [o.rotation, 'x', o.rotation, 'y', o.rotation, 'z'];
      // (the numbers of these places are used elsewhere: new ones only at the end)
      const flat = [...R(this.legL), ...R(this.legR), ...R(this.armR), ...R(this.armL), ...R(b), ...R(H), this.head.rotation, 'x',
        b.position, 'y', b.position, 'z', H.position, 'x', H.position, 'y', H.position, 'z', KL, 'x', KR, 'x', eR, 'x', eL, 'x', U, 'x', U, 'y', U, 'z'];
      this._joints = []; for (let i = 0; i < flat.length; i += 2) this._joints.push([flat[i], flat[i + 1]]);
      this._prev = this._joints.map(([o, k]) => o[k]);
    }
    const fast = a && (a.kind !== 'drink');
    this._step = fast || this._reel || this.yOff > 0.05 ? 15 : lerp(this._step || 15, speed > 0.4 ? 55 : 30, 1 - Math.exp(-dt * 7)); // (the stride itself is followed closely, or it would lose its shape)
    const kst = 1 - Math.exp(-dt * this._step), kk = 1 - Math.exp(-dt * (fast || this._reel ? 34 : this.free.L ? 30 : 15)), kp = this.prep || this.charging ? 1 - Math.exp(-dt * 26) : kk;
    // a melee weapon has weight: outside the blow itself it glides after its place (speed never jumps), so the end of a swing, a stop or a start never jerks. During wind-up and blow it is exact.
    const inBlow = snap && !(this._sw && this._sw.t > swingWindow(this._sw.at, this._sw.cut)[1] && !(a.anim === 'leap' || a.anim === 'gspin')), wv = this._wv || (this._wv = new Array(this._joints.length).fill(0)), wm = this.blocking && !(this.bounce > 0) ? Guard.of(this).pace || 44 : this.prep || this.charging || this._reel || this.bounce > 0 ? 44 : fast ? lerp(38, 15, FT.tail) : lerp(12, 24, sm(FT.s, 0.05, 0.5)), we = Math.exp(-wm * dt), wi = 1 / Math.max(dt, 0.002);
    // a blow that does not begin where the weapon is (a quick click starts a moment into its wind-up; a spin is held out at once): the weapon catches up with it within the wind-up instead of jumping there
    const io = this._io || (this._io = { o: new Array(this._joints.length).fill(0), v: new Array(this._joints.length).fill(0), k: 0, w: 40, a: new Array(this._joints.length).fill(0), t: new Array(this._joints.length).fill(0), f: false }), bkey = inBlow ? this._fromKey : 0, begin = bkey && io.k !== bkey; this._blow = inBlow; io.k = bkey;
    if (begin) io.w = clamp(5.5 / Math.max(0.01, this._sw ? swingWindow(this._sw.at, this._sw.cut)[0] - this._sw.t : 0.13), 36, 75); if (begin && M && M.lone && (this._rdk || 0) < 0.8) io.w = lerp(13, io.w, this._rdk || 0); /* (from the side of the body up into the blow: that is a way, not a jump) */ const ie = Math.exp(-io.w * dt);
    for (let i = 0; i < this._joints.length; i++) {
      const [o, k] = this._joints[i]; const tgt = o[k], prev = this._prev[i], held = (i >= 15 && i <= 17) || (i >= 21 && i <= 23);
      if (M && !this._roll && (held || i >= 28)) {
        let v; if (inBlow) { const E = o instanceof THREE.Euler; if (begin) { io.o[i] = E ? wrapAngle(prev - tgt) : prev - tgt; io.v[i] = io.a[i]; io.t[i] = tgt; } else if (io.f) io.v[i] -= clamp((E ? wrapAngle(tgt - io.t[i]) : tgt - io.t[i]) * wi, -30, 30); /* (its speed goes on too: it used to be at full speed from one picture to the next at the start of every blow) */ const q = (io.v[i] + io.w * io.o[i]) * dt; io.o[i] = (io.o[i] + q) * ie; io.v[i] = (io.v[i] - io.w * q) * ie; v = tgt + io.o[i]; wv[i] = clamp((tgt - prev) * wi, -25, 25); } else { const d = prev - tgt, q = (wv[i] + wm * d) * dt; v = tgt + (d + q) * we; wv[i] = (wv[i] - wm * q) * we; }
        if (dt > 1e-4) io.a[i] = clamp((o instanceof THREE.Euler ? wrapAngle(v - prev) : v - prev) * wi, -25, 25); o[k] = v; this._prev[i] = v; continue;
      }
      if (i >= 12 && i <= 14 && !fast && !this._roll && !this._reel && !this.has('down')) { const o1 = 26, e1 = Math.exp(-o1 * dt), d = wrapAngle(prev - tgt), q = (wv[i] + o1 * d) * dt; o[k] = this._prev[i] = tgt + (d + q) * e1; wv[i] = (wv[i] - o1 * q) * e1; continue; } // (the lean into a start or a stop comes up gently, the weapon rides on it)
      if (fast && !snap && a.anim !== 'palm' && !(this._roll && i >= 12 && i <= 14) && i !== 19 && i !== 20) { const d = o instanceof THREE.Euler && !held ? wrapAngle(prev - tgt) : prev - tgt, w = i < 6 || i === 24 || i === 25 ? 48 : 58, e1 = Math.exp(-w * dt), q = (wv[i] + w * d) * dt; o[k] = this._prev[i] = tgt + (d + q) * e1; wv[i] = (wv[i] - w * q) * e1; continue; } // (a skill's pose starts gently and is there just as soon; a shot from the bare hand goes at once, so that hand hurries)
      if (held && !M && !snap && !this._roll && this.twohand && !this.gun) { const d = i <= 17 ? wrapAngle(prev - tgt) : prev - tgt, w = fast || this.blocking ? 34 : 24, e1 = Math.exp(-w * dt), q = (wv[i] + w * d) * dt; o[k] = this._prev[i] = tgt + (d + q) * e1; wv[i] = (wv[i] - w * q) * e1; continue; } // (a staff has weight too)
      if (!fast && !this._roll && !this._reel && !this.has('down') && !this.blocking && !this.aiming && !this.charging && !this.prep && this.yOff < 0.05 && ((i >= 6 && i <= 11) || i === 18 || i === 26 || i === 27 || i >= 28 || (held && !M && this.gun && !loading(this) && !(this._shoulder > 0)))) { const d = o instanceof THREE.Euler ? wrapAngle(prev - tgt) : prev - tgt, w = lerp(13, 28, sm(FT.s, 0.05, 0.5)), e1 = Math.exp(-w * dt), q = (wv[i] + w * d) * dt; o[k] = this._prev[i] = tgt + (d + q) * e1; wv[i] = (wv[i] - w * q) * e1; continue; } // (just moving about: arms and chest gather speed and give it up again, they are never yanked; right after a fighting move they take their time)
      wv[i] = 0;
      const s = held || i >= 28 ? (snap ? 1 : kp) : (i < 6 || i === 19 || i === 24 || i === 25) && kst > kk ? kst : kk;
      const v = o instanceof THREE.Euler && !held ? prev + wrapAngle(tgt - prev) * s : lerp(prev, tgt, s);
      o[k] = v; this._prev[i] = v;
    }
    if (dt > 1e-4) io.f = begin; Moves.feet(this, speed, V, b); // (moves.js)
    /* (the step into a blow is put down after the weight shift, further down) */
    { // standing tall: with no blow under way the back comes up over the hips and the face looks ahead, not at the floor (user, 2026-12-30: "it looks like they are slouched down, maybe it's posture": 12 degrees of lean and 10 of a lowered chin while only standing)
      const calm = this.alive && !this._roll && !this._reel && !this.jolt && !this.has('down') && !(this._prone > 0) ? a ? 0 : this.blocking ? 0.35 : 1 - 0.6 * rk * (RD.fierce || 0) : 0; this._proud = lerp(this._proud || 0, calm, 1 - Math.exp(-dt * 9)); const t = b.rotation.x + U.x - 0.30 * (this._mvk || 0); /* (on the move the weight stays forward) */ if (t > 0) U.x -= Math.min(0.16, t * 0.7) * this._proud * (1 - (this._crouch || 0)); /* (crouched the back is round: low.js) */
      // and the chest does not turn further from the face than a neck can carry with ease: greatsword and spear stood 60 to 75 degrees apart, the head sat on the body like an owl's
      const tw0 = b.rotation.y + U.y, twA = this._twA = lerp(this._twA ?? tw0, tw0, 1 - Math.exp(-dt * (this._mvk > 0.5 ? 1.5 : 12))), tw = lerp(tw0, twA, this._mvk || 0), /* (how far the chest STANDS turned is held back, not its swing with the steps: with the left shoulder set forward it always leaned on this stop, and of 29 degrees of swing 1 to 4 were left. user, 2027-01-01: "is shoulder turn working properly") */ ex = Math.abs(tw) - ((Gait.READY[this.wid] || {}).firm ? 0.95 : 0.58), /* (spear and greatsword are held further side-on: held back to 33 degrees, the weapon was turned along, away from the enemy, and the front arm into the belly) */ k = this._square = lerp(this._square || 0, calm && !this.charging && !this.prep ? 1 : 0, 1 - Math.exp(-dt * 9)); if (ex > 0) { const d = Math.sign(tw) * ex * 0.85 * k; U.y -= d; if (this.wid === 'spear') H.quaternion.premultiply((Fighter._sq || (Fighter._sq = new THREE.Quaternion())).setFromAxisAngle(Fighter._sy || (Fighter._sy = new V3(0, 1, 0)), d * 0.8)); } }
    BodySwing.put(this, dt, b, U, H, LL, LR); // (bodyswing.js: on top of everything)
    if (a && !this._roll && !this.has('down') && !(this._prone > 0) && (a.kind === 'light' || a.kind === 'heavy')) { const t = b.rotation.x + U.x - 0.60; if (t > 0) U.x -= t * 0.62; } // (the last blow of a chain bent the trunk by 60 degrees, that is a dive; a strong strike goes to about 45. The blade does not hang on the trunk: its path stays the same)
    if (lunge) Gait.step(this, a, dt, LL, LR, KL, KR, b); // (last: the hips are where they will be, so both feet really stand. Before, the weight shift moved them on afterwards and the back foot of a deep lunge hung a foot and a half in the air)
    { const B = this._lb || (this._lb = L.slice()), v = this._lv || (this._lv = [0, 0, 0, 0, 0]), w = this.blocking || (fast && !FT.tail) ? 42 : lerp(15, 24, sm(FT.s, 0.05, 0.5)), e = Math.exp(-w * dt); for (let i = 0; i < 5; i++) { const d = B[i] - LT[i], q = (v[i] + w * d) * dt; L[i] = B[i] = LT[i] + (d + q) * e; v[i] = (v[i] - w * q) * e; } }
    this.head.rotation.y = clamp(-(U.y + (a ? this._hip || 0 : b.rotation.y)) * 0.9 + early * 0.55, -1.05, 1.05); // eyes stay on the target while the shoulders turn
    if (!this._roll) { this.head.rotation.z -= (U.z + b.rotation.z) * 0.6; this.head.rotation.x -= SL.n * 0.6; } // (the head stays level and steady over the moving shoulders)
    Gait.weigh(this, dt, H, V, acA, acS, SL.n, !a && !this.blocking && !this.charging && !this.prep && !this.aiming && !this.channeling);
    Gait.alive(this, dt, idle, U, H, !!a || this.blocking || this.charging);
    if (this._mst && !this._roll) this.head.rotation.x += this._mst.chin * (1 - (this._stif || 0)); // (chin down in a fight: movestyles.js)
    if (!this._roll && !(a && HEAD_POSES.has(a.anim))) { this._eyes = 1 - (1 - gk) * (1 - (this._crouch || 0) * (this.gun ? 1 - (this._lowA || 0) : 1)) * (1 - 0.8 * W3.cut) * (1 - 0.9 * this._proud); { const w = a && ENDS_LOOK[a.kind] ? 0.6 : 0; this._look = lerp(this._look || 0, w, 1 - Math.exp(-dt * 12)); this._eyes = Math.max(this._eyes, this._look); } /* (in the middle of a blow too: the eyes stay on the enemy) */ this._eyeT = early * 0.4; } else this._eyes = 0;
    if (this._roll) { // the somersault: turn the curled-up body around its middle, straight from the timeline (no smoothing)
      const r = this._roll, sq = 1 - 0.08 * r.s;
      const q = Fighter._rq || (Fighter._rq = new THREE.Quaternion()), ax = Fighter._ra || (Fighter._ra = new THREE.Vector3());
      q.setFromAxisAngle(ax.set(r.ax, 0, r.az), r.ang);
      // (out of a swing or a lean the body goes over into the roll, it is not put upright first)
      const P0 = new THREE.Vector3(0, 0.93 * sq, 0), w0 = this.flowRoll(a, dt); // (flow.js: the pose the body came from, fading out)
      b.position.copy(w0.at).sub(P0).applyQuaternion(q).add(P0); b.position.y -= 0.4 * r.s; b.quaternion.copy(q).multiply(w0.now); b.scale.set(1, sq, 1);
      // whatever is lowest (hands and knees, the shoulders, the back, the feet) rolls along the ground: never hanging in the air over it, never in it
      { this.group.updateMatrixWorld(true); const v = Fighter._rg || (Fighter._rg = new V3()), y0 = this.group.position.y, flat = this.yOff > 0.05, over = (q, r) => q.y - r - y0 - (flat ? 0 : clamp(groundH(q.x, q.z) - groundH(this.pos.x, this.pos.z), -0.55, 0.55)); let m = 9; for (const l of [this.legL, this.legR]) { m = Math.min(m, over(l.userData.foot.getWorldPosition(v), 0.085), over(l.userData.low.getWorldPosition(v), 0.08)); } // (each part against the ground under IT: on a slope the shoulders come down lower or higher than the feet)
        m = Math.min(m, over(b.localToWorld(v.set(0, 0.98, 0)), 0.15), over(this.upper.localToWorld(v.set(0, 0.42, -0.02)), 0.17), over(b.localToWorld(v.set(0, 0.95, -0.10)), 0.11), over(this.head.localToWorld(v.set(0, 0.12, 0)), 0.14)) - (flat ? this.yOff : 0); if (w0.g == null || w0.gn !== a.n) { w0.g = 0; w0.gn = a.n; } { const to = clamp(m / (this.group.scale.y || 1), -0.6, 0.8), u = clamp(a.t / a.dur, 0, 1), base = ROLL_FLOOR[this._ry && this._ry.back ? 1 : 0](u), rest = to - base; if (window.__rg) window.__rg.push([this.id, u, to]); if (w0.gr == null || w0.gn2 !== a.n) { w0.gn2 = a.n; w0.gr = 0; w0.gv = 0; } const o = 38, x = w0.gr - rest, q = (w0.gv + o * x) * dt, e = Math.exp(-o * dt); w0.gr = rest + (x + q) * e; w0.gv = (w0.gv - o * q) * e; w0.g = base + w0.gr; } /* (a roll on flat ground always comes down along the same line: that is known beforehand, so nothing lags; only what is left, a slope or another start, is caught up softly) */ b.position.y -= w0.g; }
      this._prev[12] = b.rotation.x; this._prev[13] = b.rotation.y; this._prev[14] = b.rotation.z; this._prev[19] = b.position.y; this._prev[20] = b.position.z;
    }
    else { (this._bq || (this._bq = new THREE.Quaternion())).copy(b.quaternion); (this._bp || (this._bp = new V3())).copy(b.position); }
    // potions: bottles on the belt, the bottle in hand while drinking, a soft green glow while healing
    for (let i = 0; i < 3; i++) this.beltPots[i].visible = i < this.potions;
    this.drinkShow = Math.max(0, (this.drinkShow || 0) - dt);
    const drinking = (a && a.anim === 'drink') || this.drinkShow > 0;
    this.handPot.visible = drinking;
    if (drinking && (!a || a.anim !== 'drink')) { L[0] = this._lb[0] = 0.05; L[1] = this._lb[1] = 1.76; L[2] = this._lb[2] = 0.2; this.armL.rotation.x = -2.0; this.armL.rotation.z = 0.5; }
    if (M && M.grip) { const w = this._dart && M.end ? (this._dg || (this._dg = [M.end, 0.3])) : M.lone && !a && !this.blocking && !this.charging && !this.prep ? (this._rg2 || (this._rg2 = [0, 0]), this._rg2[0] = lerp(M.grip[0][0], M.grip[2][0], this._rdk || 0), this._rg2[1] = lerp(M.grip[0][1], M.grip[2][1], this._rdk || 0), this._rg2) : M.grip[this.blocking ? 1 : !a && !this.charging && !this.prep ? 0 : M.grip[3] && (a ? this._sw && !/^(poke|stabH|sp[ABC])$/.test(this._sw.name) : M.charge !== 'poke' && M.charge !== 'stabH') ? 3 : 2], g = this._gr && this._gr.w === M ? this._gr : (this._gr = { w: M, r: w[0], l: w[1] }), k = 1 - Math.exp(-dt * 16), s = this.wsets[this.wid].gk || 1; { const sw = this._sw, thr = M.both && a && sw && /^(sp[ABC]|poke|stabH)$/.test(sw.name), slide = thr ? sm(sw.t, sw.at - 0.09, sw.at + 0.05) * (1 - sm(sw.t, sw.at + 0.16, sw.at + 0.42)) : 0; if (thr) this._thrT = G.time + 0.05; /* (a thrust: the shaft slides through the front hand, the back hand comes up behind it) */ const wl = w[1] - 0.34 * slide, c = thr ? 26 : M.lone && !this._dart ? 17 : 30, e = Math.exp(-c * dt); let x = g.r - w[0], q = ((g.vr || 0) + c * x) * dt; g.r = w[0] + (x + q) * e; g.vr = ((g.vr || 0) - c * q) * e; x = g.l - wl; q = ((g.vl || 0) + c * x) * dt; g.l = wl + (x + q) * e; g.vl = ((g.vl || 0) - c * q) * e; }  this.gripAt = g.r * s; this.gripL = g.l * s;
      if (g.l < g.r && !this.has('down')) { const u = (Fighter._gu || (Fighter._gu = new V3())).set(0, 0, 1).applyQuaternion(H.quaternion), z = H.position.z + u.z * this.gripL; if (z < 0.1) H.position.z += 0.1 - z; } } // (the lower hand stays in front of the hip: a thrust is drawn back beside the body, not behind it)
    if (a && a.anim === 'reapone' && this._one1 && !this._roll) { const o = this._one1, s = this.wsets[this.wid].gk || 1; this.gripAt = lerp(this.gripAt, -0.30 * s, o.k); this._one = o.k; this._lh = o.L; if (this._gr) this._gr.r = this.gripAt / s; } // (one hand, at the very end of the shaft)
    // (the hands slide along the shaft)
    if (this._lo > 1 && !(this._prone > 0)) this._prone = 0.001; pronePose(this, dt, { b, H, speed, along, M }); Moves.arm(this, speed);
    this.flowBody(dt); this.meldA(dt); pointGun(this, dt); if (FLOOR_IN[this.wid] != null && this.tipMark && !this._roll && this.alive) aboveFloor(this, H, FLOOR_IN[this.wid]); this.reachGrips(); if (this.skel && typeof FootLock !== 'undefined') FootLock.put(this, dt); if (this.skel && typeof Inertia !== 'undefined') Inertia.legs(this, dt); /* (footlock.js: a foot that stands, stands) */ Guard.hands(this, dt); tossHeld(this); this.easeWrists(dt); this.meldC(dt); this.settleArms(dt); this.flowHand(); Guard.eyes(this, this._eyes * (1 - (this._prone || 0)) * (this.flo && this.flo.pose === 'rage' ? 1 - (this._rageK || 0) : 1), this._eyeT || 0); if (typeof WalkTune !== 'undefined') { WalkTune.head(this); WalkTune.wrung(this, dt); } Guard.neck(this); cheekDown(this); this.meldB(dt); if (typeof Limits !== 'undefined') Limits.arms(this, dt); /* (limits.js: nothing an arm cannot do) */ this.moveSkirt(dt, speed);
    // a thrown weapon is gone from the hand for a moment, then the next one is drawn
    const gone = (up && a.anim === 'climb' && !this.twohand) || !!(a && isThrow(a.anim) && (this.wid === 'hatchet' || this.wid === 'spear') && a.events.length && a.t > a.events[0].at && a.t < a.events[0].at + 0.22) || (this.wid === 'hatchet' && this.axeCd > AXE_NEXT - 0.02 && this.aiming && !(a && (a.kind === 'ability' || (a.events.length && a.t <= a.events[0].at)))); // (the hand is empty until the next axe is ready)
    if (M) for (const r of this.wsets[this.wid].roots) if (r.parent !== this.armL.userData.anchor) r.visible = !gone;
    this.group.updateMatrixWorld(true);
    this.updateTrail();
    // statuses
    const stun = this.has('stun');
    this.stars.visible = stun; if (stun) { this.stars.rotation.y += dt * 6; b.rotation.z = Math.sin(G.time * 9) * 0.08; }
    this.rootFx.visible = this.has('root'); woundFx(this, dt);
    if (this.vblade) riftGlow(this, dt); // (voidfx.js)
    if (this.gauntFx && typeof gauntletTick !== 'undefined') gauntletTick(this, dt);
    if (this.wid === 'musket') gunGlow(this); if (this.edge) turnEdge(this, dt);
    const tomb = this.has('tomb') && !(this.act && this.act.anim === 'iShell'); // (Frozen Shell: a real block of ice, poise.js)
    Ward.show(this, dt, tomb); FireShade.put(this);
    if (this.gemGlow && !isPalm(this)) this.gemGlow.scale.setScalar(1 + Math.sin(G.time * 8) * 0.15 + (this.channeling ? 0.5 : 0));
    // invisibility
    let op = 1;
    if (this.has('vanish')) op = (G.player && G.player.team === this.team) ? 0.35 : 0.06;
    if (this.camFade < 1 && G.camSubject === this) op = Math.min(op, Math.round(this.camFade * 20) / 20);
    this.setOpacity(op);
    // hit flash
    this.showFlash(dt);
  }
}
