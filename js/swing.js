'use strict';
// How a melee weapon travels through a swing. ONE path feeds three things: the animation (the weapon follows it), the
// glowing trail, and the hit test (the blade is swept along it against every body). So what you see is what hits.
//
// A pose = [x, y, z, yaw, pitch, roll, twist, lean], in the fighter's own space before MODEL_S:
//   x, y, z = where the right hand holds the weapon (+x = the fighter's LEFT, +z = forward)
//   yaw / pitch = where the weapon points (yaw 0 = forward, + = left; pitch + = up, more than 90 degrees = over the shoulder)
//   twist / lean = shoulders against the hips (looks only)
const SWINGS = {
  // two hands
  sweep: { w: [-0.34, 1.28, 0.02, -2.1, 0.3, 0, -0.8, 0], s: [[-0.26, 1.24, 0.34, -1.05, 0.05, 0, -0.35, 0.08], [-0.04, 1.2, 0.46, 0, -0.06, 0, 0.1, 0.14], [0.2, 1.24, 0.44, 1.1, -0.04, 0, 0.4, 0.06], [0.36, 1.4, 0.32, 1.9, 0.15, 0, 0.45, 0.02]] }, // (ends high past the left shoulder: room for the left elbow)
  sweep2: { w: [0.24, 1.3, 0.12, 2.1, 0.3, 0, 0.8, 0], s: [[0.12, 1.26, 0.38, 1.05, 0.08, 0, 0.4, 0.08], [-0.08, 1.22, 0.46, 0, -0.04, 0, -0.05, 0.14], [-0.26, 1.2, 0.34, -1.1, -0.06, 0, -0.5, 0.1], [-0.36, 1.2, 0.08, -1.9, 0.04, 0, -0.75, 0.04]] },
  chop: { w: [-0.14, 1.78, -0.02, -0.12, 2.25, 0, -0.3, -0.14], s: [[-0.12, 1.82, 0.24, -0.08, 1.45, 0, -0.15, 0], [-0.08, 1.5, 0.46, 0, 0.4, 0, 0, 0.22], [-0.04, 1.16, 0.46, 0.05, -0.4, 0, 0.12, 0.36], [-0.02, 1.04, 0.4, 0.08, -0.62, 0, 0.16, 0.4]] },
  poke: { w: [-0.28, 1.16, -0.3, 0.05, 0.02, 0, -0.55, -0.04], s: [[-0.24, 1.2, 0.05, 0.03, 0.02, 0, -0.2, 0.08], [-0.16, 1.24, 0.5, 0, 0.01, 0, 0.35, 0.2], [-0.12, 1.25, 0.72, 0, 0, 0, 0.55, 0.26], [-0.13, 1.25, 0.66, 0, 0, 0, 0.5, 0.24]] },
  rise: { w: [-0.34, 0.92, 0.02, -0.75, -0.7, 0, -0.55, 0.3], s: [[-0.24, 1.02, 0.36, -0.35, -0.35, 0, -0.25, 0.24], [-0.1, 1.3, 0.5, 0, 0.3, 0, 0.1, 0.08], [-0.02, 1.62, 0.38, 0.2, 1.1, 0, 0.35, -0.08], [0.02, 1.8, 0.16, 0.3, 1.75, 0, 0.45, -0.14]] },
  // the greatsword's uppercut: scooped up off the ground in one line straight ahead, ending high over the head
  upper: { w: [-0.24, 0.94, 0.1, -0.22, -0.95, 0, -0.35, 0.36], s: [[-0.16, 1.0, 0.38, -0.08, -0.6, 0, -0.18, 0.3], [-0.08, 1.24, 0.54, 0, 0.12, 0, 0.02, 0.12], [-0.03, 1.6, 0.42, 0.02, 1.0, 0, 0.12, -0.1], [0, 1.86, 0.18, 0.04, 1.75, 0, 0.18, -0.2]],
    f: [-0.24, 1.62, 0.05, -0.2, 2.58, 0, -0.4, -0.02] }, // (f = the finish: its own weight carries the blade on over the shoulder, from where Skyfall comes down)
  // a diagonal blow with both hands: from high over the right shoulder down to the left knee
  cleave: { w: [-0.3, 1.76, 0, -0.9, 1.75, 0, -0.55, -0.12], s: [[-0.24, 1.72, 0.28, -0.6, 0.95, 0, -0.3, 0.06], [-0.1, 1.36, 0.48, 0, 0.05, 0, 0.08, 0.22], [0.1, 1.08, 0.42, 0.7, -0.5, 0, 0.45, 0.32], [0.16, 1.0, 0.28, 1.15, -0.62, 0, 0.6, 0.34]] },
  // the great axe after Reckless Charge: dragged along behind on the right, then ripped up through the front to high on the left (user, 2027-01-01)
  haul: { w: [-0.42, 0.94, -0.04, -2.45, -0.34, 0, -1.05, 0.30], s: [[-0.32, 0.92, 0.32, -1.25, -0.42, 0, -0.55, 0.28], [-0.07, 1.14, 0.52, 0, 0.02, 0, 0.1, 0.15], [0.16, 1.48, 0.40, 1.0, 0.62, 0, 0.62, 0], [0.24, 1.70, 0.16, 1.7, 1.15, 0, 0.92, -0.10]] },
  // the greatsword's three light attacks, with the whole body (user, 2026-12-27; bodyswing.js): from high behind the right shoulder through to low on the left; back up from there to the right; and straight down from overhead
  gsA: { w: [-0.36, 1.42, -0.04, -2.2, 0.62, 0, -1.3, -0.02], s: [[-0.3, 1.34, 0.34, -1.1, 0.25, 0, -0.6, 0.1], [-0.04, 1.18, 0.48, 0, -0.04, 0, 0.15, 0.2], [0.22, 1.06, 0.42, 1.1, -0.2, 0, 0.75, 0.26], [0.36, 1.04, 0.24, 1.95, -0.16, 0, 1.1, 0.24]] },
  gsB: { w: [0.3, 1.06, 0.16, 2.1, -0.12, 0, 1.15, 0.22], s: [[0.14, 1.1, 0.4, 1.05, -0.08, 0, 0.55, 0.2], [-0.08, 1.24, 0.48, 0, 0.02, 0, -0.1, 0.13], [-0.28, 1.38, 0.34, -1.1, 0.18, 0, -0.75, 0.05], [-0.36, 1.48, 0.06, -1.95, 0.4, 0, -1.15, -0.03]] },
  gsC: { w: [-0.12, 1.84, -0.08, -0.14, 2.4, 0, -0.55, -0.26], s: [[-0.11, 1.88, 0.24, -0.1, 1.45, 0, -0.25, -0.04], [-0.07, 1.48, 0.5, 0, 0.36, 0, 0.08, 0.28], [-0.03, 1.12, 0.5, 0.05, -0.42, 0, 0.3, 0.46], [-0.01, 1.0, 0.42, 0.08, -0.6, 0, 0.36, 0.52]] },
  // the spear's three thrusts, with the whole body (user, 2026-12-27; bodyswing.js): from the back hip; from the shoulder, a little downward; and a deep lunge with everything behind it
  stabH: { w: [-0.30, 1.10, -0.24, 0.14, -0.06, 0, -0.95, 0.0], s: [[-0.27, 1.13, 0.16, 0.10, -0.05, 0, -0.5, 0.07], [-0.18, 1.25, 0.92, 0.03, -0.01, 0, 0.26, 0.15], [-0.13, 1.31, 1.18, 0, 0.02, 0, 0.55, 0.20], [-0.14, 1.30, 1.14, 0, 0.01, 0, 0.52, 0.19]] }, // (the charged stab: drawn back beside the hip, then a long deep lunge with both hands behind the point)
  spA: { w: [-0.26, 1.08, -0.02, 0.22, -0.10, 0, -0.66, 0.02], s: [[-0.24, 1.12, 0.32, 0.15, -0.07, 0, -0.34, 0.06], [-0.17, 1.25, 0.90, 0.03, 0.0, 0, 0.22, 0.10], [-0.14, 1.29, 1.06, 0, 0.02, 0, 0.40, 0.12], [-0.15, 1.28, 1.02, 0.01, 0.01, 0, 0.38, 0.11]] }, // (a real thrust: from the hip up to the chest, the force from the back leg through the hips and the right shoulder into the hand; the shaft slides through the left hand, `slide` in fighter.js; the trunk stays upright, the back elbow out to the side)
  spB: { w: [-0.27, 1.16, -0.03, 0.22, -0.04, 0, -0.70, 0.02], s: [[-0.25, 1.20, 0.31, 0.15, -0.03, 0, -0.36, 0.05], [-0.17, 1.34, 0.91, 0.03, 0.03, 0, 0.24, 0.08], [-0.14, 1.39, 1.07, 0, 0.04, 0, 0.44, 0.10], [-0.15, 1.38, 1.03, 0.01, 0.03, 0, 0.42, 0.09]] },
  spC: { w: [-0.29, 1.06, -0.12, 0.22, -0.08, 0, -0.86, 0.0], s: [[-0.26, 1.10, 0.26, 0.15, -0.06, 0, -0.44, 0.08], [-0.17, 1.24, 0.96, 0.03, -0.01, 0, 0.28, 0.16], [-0.13, 1.29, 1.16, 0, 0.02, 0, 0.52, 0.20], [-0.14, 1.28, 1.12, 0, 0.01, 0, 0.49, 0.19]] }, // (the third: the same, with a long step and the shoulder behind it)
  // the great axe's first two, with the whole body (user, 2026-12-27; bodyswing.js): the head is heavy, so it is hauled round from far behind one hip to far behind the other
  axA: { w: [-0.36, 1.44, -0.02, -2.25, 0.5, 0, -1.2, 0.02], s: [[-0.3, 1.32, 0.36, -1.12, 0.14, 0, -0.6, 0.1], [-0.06, 1.2, 0.5, 0, -0.04, 0, 0.12, 0.17], [0.16, 1.19, 0.47, 1.0, -0.04, 0, 0.62, 0.2], [0.28, 1.26, 0.34, 1.72, 0.08, 0, 0.92, 0.16]] },
  axB: { w: [0.26, 1.24, 0.24, 1.95, 0.12, 0, 0.98, 0.14], s: [[0.13, 1.18, 0.4, 1.08, 0, 0, 0.55, 0.2], [-0.08, 1.21, 0.46, 0, -0.03, 0, -0.1, 0.16], [-0.28, 1.28, 0.34, -1.12, 0.06, 0, -0.78, 0.08], [-0.38, 1.36, 0.07, -2.0, 0.26, 0, -1.15, 0]] },
  // reaching out with the axe at full arm's length, then raking it back past the hip
  reap: { w: [-0.3, 1.12, -0.16, 0.16, 0.2, 0, -0.5, 0.1], s: [[-0.22, 0.98, 0.34, 0.08, -0.22, 0, -0.1, 0.34], [-0.1, 0.8, 0.74, 0, -0.27, 0, 0.42, 0.5], [-0.18, 0.84, 0.4, -0.04, -0.36, 0, 0.05, 0.3], [-0.3, 0.96, -0.02, -0.1, -0.36, 0, -0.42, 0.06]] },
  // a slap shot: drawn back behind the shoulder, the head skims the ground in front of the feet and flies up on the other side
  puck: { w: [-0.36, 1.26, -0.16, -2.3, 0.5, 0, -0.85, 0.04], s: [[-0.3, 1.02, 0.26, -1.25, -0.55, 0, -0.45, 0.3], [-0.08, 0.98, 0.48, 0, -0.64, 0, 0.1, 0.38], [0.16, 1.2, 0.42, 1.0, -0.05, 0, 0.55, 0.16], [0.26, 1.5, 0.18, 1.7, 0.6, 0, 0.85, -0.02]] },
  // one hand
  rise1: { w: [-0.48, 0.96, -0.02, -0.7, -0.75, 0, -0.55, 0.28], s: [[-0.38, 1.06, 0.34, -0.32, -0.35, 0, -0.25, 0.22], [-0.2, 1.36, 0.54, 0, 0.3, 0, 0.15, 0.08], [-0.1, 1.68, 0.42, 0.2, 1.1, 0, 0.4, -0.06], [-0.08, 1.86, 0.18, 0.3, 1.8, 0, 0.5, -0.12]],
    f: [-0.42, 1.7, 0, -0.35, 2.3, 0, -0.35, -0.04] },
  slash: { w: [-0.46, 1.72, -0.06, -1.5, 1.15, 0, -0.6, -0.04], s: [[-0.4, 1.58, 0.28, -0.9, 0.6, 0, -0.3, 0.06], [-0.1, 1.3, 0.52, 0, 0, 0, 0.15, 0.16], [0.16, 1.1, 0.42, 1.1, -0.42, 0, 0.5, 0.16], [0.24, 1.04, 0.24, 1.8, -0.5, 0, 0.65, 0.1]] },
  slash2: { w: [0.2, 1.46, 0.22, 2.2, 0.3, 0, 0.65, 0], s: [[0.08, 1.42, 0.42, 1.2, 0.12, 0, 0.35, 0.06], [-0.18, 1.34, 0.54, 0, 0, 0, -0.05, 0.12], [-0.44, 1.3, 0.36, -1.1, 0, 0, -0.45, 0.08], [-0.54, 1.28, 0.14, -1.8, 0.1, 0, -0.6, 0.03]] },
  // the hatchet's four light attacks, with the whole body (user, 2026-12-27; bodyswing.js): down across from high behind the right shoulder to the left hip; backhand up again from there; flat and low through the middle; and down from overhead, the chest going after it
  haA: { w: [-0.5, 1.74, -0.16, -1.9, 1.2, 0, -1.0, -0.08], s: [[-0.42, 1.6, 0.26, -1.0, 0.62, 0, -0.5, 0.08], [-0.1, 1.29, 0.54, 0, 0, 0, 0.2, 0.24], [0.18, 1.04, 0.42, 1.15, -0.48, 0, 0.75, 0.3], [0.28, 0.96, 0.18, 1.95, -0.58, 0, 1.05, 0.28]] },
  haB: { w: [0.26, 1.02, 0.16, 2.2, -0.35, 0, 1.05, 0.24], s: [[0.12, 1.1, 0.42, 1.15, -0.2, 0, 0.55, 0.2], [-0.18, 1.32, 0.55, 0, 0.02, 0, -0.1, 0.12], [-0.46, 1.5, 0.34, -1.15, 0.33, 0, -0.7, 0.02], [-0.56, 1.58, 0.04, -1.95, 0.55, 0, -1.05, -0.06]] },
  haC: { w: [-0.54, 1.38, -0.16, -2.0, 0.35, 0, -1.05, 0.04], s: [[-0.44, 1.28, 0.28, -1.05, 0.15, 0, -0.5, 0.14], [-0.1, 1.18, 0.55, 0, -0.03, 0, 0.2, 0.26], [0.2, 1.1, 0.42, 1.15, -0.14, 0, 0.75, 0.28], [0.3, 1.12, 0.16, 1.95, -0.05, 0, 1.05, 0.22]] },
  haD: { w: [-0.36, 1.9, -0.2, -0.2, 2.5, 0, -0.7, -0.24], s: [[-0.32, 1.92, 0.16, -0.14, 1.5, 0, -0.35, 0], [-0.22, 1.52, 0.51, 0, 0.4, 0, 0.15, 0.28], [-0.14, 1.08, 0.52, 0.06, -0.48, 0, 0.45, 0.46], [-0.1, 0.96, 0.42, 0.1, -0.7, 0, 0.52, 0.5]] },
  chop1: { w: [-0.36, 1.84, -0.14, -0.2, 2.3, 0, -0.5, -0.12], s: [[-0.32, 1.88, 0.16, -0.14, 1.5, 0, -0.25, 0.02], [-0.22, 1.52, 0.5, 0, 0.42, 0, 0.1, 0.2], [-0.14, 1.14, 0.5, 0.06, -0.45, 0, 0.35, 0.34], [-0.1, 1.04, 0.42, 0.1, -0.7, 0, 0.4, 0.36]] },
  // the hatchet's windmill: down past the knee, round behind the back, over the top and down in front, one full turn for every hit (pitch runs on past a full circle)
  mill: { w: [-0.4, 1.78, -0.16, -0.12, -3.98, 0, -0.5, -0.14], s: [[-0.32, 1.9, 0.16, -0.08, -4.78, 0, -0.25, 0.02], [-0.22, 1.52, 0.5, 0, -5.86, 0, 0.1, 0.2], [-0.16, 1.12, 0.5, 0.04, -6.75, 0, 0.35, 0.34], [-0.16, 0.98, 0.38, 0.06, -7.25, 0, 0.42, 0.38]] },
  thrust: { w: [-0.42, 1.24, -0.16, 0.12, 0.02, 0, -0.65, -0.04], s: [[-0.34, 1.3, 0.16, 0.06, 0.02, 0, -0.2, 0.06], [-0.2, 1.36, 0.5, 0, 0, 0, 0.35, 0.18], [-0.14, 1.36, 0.6, 0, 0, 0, 0.55, 0.24], [-0.15, 1.36, 0.58, 0, 0, 0, 0.5, 0.22]] }
};
// sword and shield: the hatchet's first two cuts and its overhead one, under a body of their own (the shield stays in front; bodyswing.js)
{ const up = (n, a, b) => { const K = SWINGS[n], s = K.s.map(q => q.slice()); s[2][4] = a; s[3][4] = b; s[2][1] += 0.05; s[3][1] += 0.08; return { w: K.w, s }; }; SWINGS.snA = up('haA', -0.24, -0.2); SWINGS.snB = SWINGS.haB; SWINGS.axC = { w: [-0.12, 1.82, -0.04, -0.14, 2.3, 0, -0.5, -0.2], s: [[-0.11, 1.86, 0.26, -0.1, 1.42, 0, -0.22, -0.02], [-0.07, 1.5, 0.52, 0, 0.36, 0, 0.08, 0.22], [-0.04, 1.2, 0.52, 0.04, -0.3, 0, 0.24, 0.34], [-0.02, 1.12, 0.46, 0.06, -0.44, 0, 0.28, 0.37]] }; SWINGS.hmA = SWINGS.axA; SWINGS.hmB = SWINGS.gsC; SWINGS.snC = up('haD', -0.36, -0.5); } // (a sword is longer: it ends higher, or its point drags through the floor)
const SWING_ALT = { sweep: 'sweep2', sweep2: 'sweep', slash: 'slash2', slash2: 'slash', stabR: 'stabL', stabL: 'stabR' };
const SWING_MULTI_SKIP = ['spin', 'shoot', 'cast', 'throw', 'dash', 'roll', 'wheel', 'lowspin', 'axSpin', 'bey', 'dashspin', 'plant'];
// How far from the middle of the body the end of the swing reaches (m): 10 to 20 cm past the metal as it is drawn (measured, dev/reach.js; user, 2026-12-25: hits have to fit the size of the weapon), and the trail is drawn to it.
// Every skill that strikes with the blade itself reaches exactly as far (addSweeps, bladeR). Changing WEAPON_SIZE means measuring these again.
// two = both hands on it. top = seconds from the start of a heavy until the weapon is at its highest. rest = how it is held between attacks. charge = the swing a charged heavy starts from.
const MELEE = {
  // guard = how it blocks. grip = where the hands are along it [right, left]: at rest, blocking, swinging. As people really hold them (user, 2026-12-23): the right
  // hand up by the cross guard or toward the head, the left one down at the pommel or the butt; wide apart to block, closer together to swing. On a spear the left leads.
  gsword: { reach: 2.22, two: true, rest: [-0.08, 1.046, 0.318, 0.411, -0.073, 0, -0.88, 0.12], guard: [0.02, 1.24, 0.43, -0.95, 0.72, 0, 0.06, 0.05], grip: [[-0.1, 0.16], [-0.10, 0.11], [0.15, -0.09]] /* (at rest and in the block the left hand is in front; for a blow the right one goes up to the crossguard) */, charge: 'chop', top: 0.34 },
  gaxe: { reach: 2.18, two: true, rest: [-0.02, 1.36, 0.265, -2.64, 0.64, 0, -0.10, 0.05], guard: [0.02, 1.3, 0.45, -1.25, 0.32, 0, 0.04, 0.05], grip: [[0.08, -0.21], [0.27, -0.28], [0.05, -0.24]], charge: 'sweep', top: 0.29 }, // (the right hand lower on the shaft: up at the shoulder it folded the arm. user, 2026-12-30: "GA has some weird joint interactions")
  hammer: { reach: 2.05, two: true, rest: [-0.04, 1.36, 0.275, -2.66, 0.68, 0, -0.10, 0.05], guard: [0.02, 1.32, 0.45, -1.2, 0.42, 0, 0.04, 0.05], grip: [[0.14, -0.22], [0.33, -0.28], [0.12, -0.18]], charge: 'chop', top: 0.38 },
  spear: { reach: 2.52, two: true, both: 1, rest: [-0.204, 1.039, 0.222, 0.518, 0.417, 0, -0.82, 0.05], /* (user, 2026-12-30, after trying it in one hand at the side: "lets just go back to normal spear held in both hands") */ guard: [-0.2, 1.14, 0.34, 0.95, 0.5, 0, -0.12, 0.05], grip: [[-0.18, 0.27], [-0.1, 0.4], [-0.21, 0.35], [-0.08, 0.14]], charge: 'stabH', top: 0.3 },
  sns: { reach: 1.75, rest: [-0.50, 1.00, 0.08, -0.5, -0.55, 0, -0.14, 0.04], charge: 'thrust', top: 0.17 },
  rapier: { reach: 2, rest: [-0.38, 1.18, 0.32, 0.12, 0.2, 0, -0.35, 0.02], charge: 'thrust' },
  hatchet: { reach: 1.32, rest: [-0.48, 1.07, 0.26, 0.12, 1.18, 0, 0, 0.09], charge: 'slash', top: 0.14 },
  flail: { reach: 1.75, rest: [-0.4, 1.1, 0.26, 0.15, 0.8, 0, -0.12, 0.03], charge: 'slash' }
};
// The blade of the void gauntlet cuts like a sword while it cuts: blade, trail and hit on one line (user, 2026-12-29: "lights are like 90 degrees tilted. I see the tail of it on the right side"). Everything else about the gauntlet stays a hand
MELEE.rift = { reach: 1.92, rest: [-0.42, 1.1, 0.24, -0.1, 0.3, 0, -0.1, 0.03], charge: 'slash', top: 0.17 };
const riftCut = (f) => f.wid === 'void' && !f.blocking && (!f.act || f.act.kind === 'light' || f.act.kind === 'heavy') && !(f.act && f.act.anim === 'palm') && f.has('voidblade'), widM = (f) => (riftCut(f) ? 'rift' : f.wid);
const bladeR = (f, more = 0) => ((MELEE[f.wid] ? MELEE[f.wid].reach : 1.8) + more) / MELEE_REACH; // the same reach for G.melee and fx.slash (which add the bonus themselves)
// The path a move uses with this weapon, or null (a move with its own old-style animation: casts, shots, dagger stabs)
const SWING_SEQ = { lungeswipe: ['poke', 'sweep'], pokes: ['spA', 'spB', 'spC', 'spB'] }; // (moves made of different swings)
function swingName(wid, anim) {
  const m = MELEE[wid]; if (!m) return null; if (SWING_SEQ[anim]) anim = SWING_SEQ[anim][0];
  if (anim === 'chop' && !m.two) return 'chop1';
  if (anim === 'rise' && !m.two) return 'rise1';
  if (anim === 'thrust' && m.two) return 'poke';
  if (anim === 'poke' && !m.two) return 'thrust';
  if (anim === 'slash' && m.two) return 'sweep';
  if (anim === 'slash2' && m.two) return 'sweep2';
  return SWINGS[anim] ? anim : null;
}
// When the blade is cutting, around the moment `at` (s) when it passes straight ahead
// (cut: a light attack winds up slowly but its blade is as quick as it always was)
function swingWindow(at, cut) { const h = Math.min(clamp(at * 0.55, 0.05, 0.1), cut || 1); return [at - h, at + h]; } // (how long the blade is on its way: the point of a big sword goes about 30 m/s, as in a strong person's hands)
// Which hit of a move we are in. A multi-hit move plays the whole motion once per hit, alternating sides.
function swingSeg(a, t) {
  const ev = a.events, nh = ev.length;
  if (nh < 2 || SWING_MULTI_SKIP.includes(a.anim)) return { i: 0, anim: a.anim, t, at: nh ? ev[0].at : a.dur * 0.3, dur: a.dur };
  const bnd = (k) => (k <= 0 ? 0 : k >= nh ? a.dur : ev[k - 1].at + (ev[k].at - ev[k - 1].at) * 0.4);
  let i = 0; while (i < nh - 1 && t >= bnd(i + 1)) i++;
  const s0 = bnd(i), s1 = Math.max(s0 + 0.01, bnd(i + 1));
  let anim = a.anim;
  if (SWING_SEQ[anim]) anim = SWING_SEQ[anim][i] || anim; else if (i % 2 === 1) anim = SWING_ALT[anim] || anim;
  return { i, anim, t: t - s0, at: ev[i].at - s0, dur: s1 - s0 };
}
const windUp = (k) => { const q = Math.pow(k, 0.8); return q * q * (3 - 2 * q); };
const poseMix = (a, b, k, out) => { for (let i = 0; i < 8; i++) out[i] = a[i] + (b[i] - a[i]) * k; return out; };
// The strike itself: u 0..1 through the keys (0 = wound up, 0.5 = straight ahead, 1 = end), a smooth curve through them all
function strikePose(name, u, out) {
  const S = SWINGS[name], key = (i) => { i = clamp(i, 0, 4); return i === 0 ? S.w : S.s[i - 1]; };
  const x = clamp(u, 0, 1) * 4, i = Math.min(3, Math.floor(x)), t = x - i, t2 = t * t, t3 = t2 * t;
  const a = key(i - 1), b = key(i), c = key(i + 1), d = key(i + 2);
  for (let k = 0; k < 8; k++) out[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3);
  return out;
}
// The whole move at time t: from wherever the weapon was, wind up, strike, follow through, back toward the rest pose
// hard = a heavy or a skill (timing studied on filmed fights, 2026-12-24): the weapon is up early and hangs there a moment, cuts very fast, and stays low where it ended before it comes back
function swingPose(name, t, at, dur, from, rest, out, hard, cut) {
  const [s0, s1] = swingWindow(at, cut);
  if (name === 'mill') { // (always round the same way: from wherever the axe points, down and behind; afterwards back to the plain angle)
    const w = SWINGS.mill.w;
    if (t < s0) { const u = clamp(t / Math.max(0.01, s0), 0, 1), k = u * u * (3 - 2 * u), p = w[4] + (((from[4] - w[4]) % TAU) + TAU) % TAU, b = Math.sin(Math.PI * u); poseMix(from, w, k, out); out[4] = p + (w[4] - p) * k; out[1] -= b * 0.42; out[2] -= b * 0.2; return out; }
    if (t > s1) { let k = clamp((t - s1) / Math.max(0.05, dur - s1), 0, 1); k = clamp((k - 0.25) / 0.75, 0, 1); const e = SWINGS.mill.s[3].slice(); e[4] += TAU; return poseMix(e, rest, k * k * (3 - 2 * k), out); }
  }
  if (t < s0) { const k = clamp(t / Math.max(0.01, s0), 0, 1); const W = SWINGS[name].w, far = clamp((Math.abs(W[3] - from[3]) + 0.6 * Math.abs(W[4] - from[4]) - 1.0) / 1.2, 0, 1); /* (a long way to go: the blade uses all of the time there is and does not whip back) */ poseMix(from, W, hard === 2 ? 1 - Math.pow(1 - k, 1.35) : hard && s0 > 0.12 ? lerp(k < 0.86 ? 0.94 * windUp(k / 0.86) : 0.94 + 0.06 * (k - 0.86) / 0.14, 0.55 * k * k * (3 - 2 * k) + 0.45 * k, far) : windUp(k), out); // (it gathers speed first: a heavy thing does not start at once)
    if (Math.abs(SWINGS[name].w[3] - from[3]) > 1.2) out[4] += Math.sin(Math.PI * Math.min(1, k * 1.4)) * 0.6; // a big turn goes up over the shoulder, not across the front
    return out; }
  if (t <= s1) return strikePose(name, (t - s0) / (s1 - s0), out);
  if (SWINGS[name].f) { const F = SWINGS[name].f, u = clamp((t - s1) / Math.max(0.05, dur - s1), 0, 1); if (u < 0.45) { const q = 1 - u / 0.45; poseMix(SWINGS[name].s[3], F, 1 - q * q, out); return out; } const q = clamp((u - 0.58) / 0.42, 0, 1); return poseMix(F, rest, q * q * (3 - 2 * q), out); }
  let k = clamp((t - s1) / Math.max(0.05, dur - s1), 0, 1); const hang = hard ? 0.42 : cut ? 0.36 : 0.25; k = clamp((k - hang) / (1 - hang), 0, 1); // hangs in the follow-through a moment
  return poseMix(SWINGS[name].s[3], rest, k * k * (3 - 2 * k), out);
}
// Reaper Whirl: how many turns in how many real seconds (the spin speed of the tuner counts: 100% = 1.5 a second)
const BEY = { turns(s) { const c = typeof SkillTune !== 'undefined' ? SkillTune.rawCfg('gaxe:Twin Spin') : null; return Math.max(1, Math.round(s * 1.5 * (c && c.speedMul ? c.speedMul : 100) / 100)); } };
// The Guard Spin: the body turns once all the way round while the blade itself sweeps from right to left, so its point travels more than a full circle.
// One clock (act.t) for the body, the blade, the blue streak behind it and who is hit when.
const DASH_SPIN = { to: 0.62, r: 2.3, turns: 1, stop: 0.52 }, dashTurn = (t) => { const x = clamp(t / DASH_SPIN.stop, 0, 1), k = 0.05; return (x - k * (1 - Math.exp(-x / k))) / (1 - k * (1 - Math.exp(-1 / k))) * DASH_SPIN.turns; }; // (dashTurn: ONE turn from the moment the key is pressed, no wind-up ("it should be fluently done when pressed"), swinging a little past the front before it stands. user, 2026-12-29: "make it look bad ass during animation", then "just spin once, the 2 spins is to much. Could be a little more than 1 spin")
// Reaping Dash: how long the blade turns (and cuts), and how far it reaches
const WHIRL = { from: 0.08, to: 0.5, dur: 0.58, r: 2.25, a0: -2.1 };
const whirlK = (t) => clamp((t - WHIRL.from) / (WHIRL.to - WHIRL.from), 0, 1);
const whirlTurn = (t) => { const k = whirlK(t); return 0.55 * k + 0.45 * k * k * (3 - 2 * k); };
const _wp = [0, 0, 0, 0, 0, 0, 0, 0];
const whirlAngle = (t) => { if (t < WHIRL.from) return null; const k = whirlK(t); return whirlTurn(t) * TAU + strikePose('sweep', k, _wp)[3] - 0.24 * Math.sin(k * Math.PI); }; // where the blade really points, from straight ahead, to the left (measured on the model)
function whirlTime(t) { const [s0, s1] = swingWindow(0.21); return t < WHIRL.from ? t / WHIRL.from * s0 : t < WHIRL.to ? s0 + whirlK(t) * (s1 - s0) : s1 + (t - WHIRL.to) / (WHIRL.dur - WHIRL.to) * (0.5 - s1); }
// On a slope the blade follows the ground: a swing downhill goes down with it, uphill up. (Only while the blade points away from the body, not when it is lifted over the shoulder.)
function slopeTilt(pose, f, reach) {
  const up = Math.abs(wrapAngle(pose[4])); if (up > 1.3) return pose; const a = f.yaw + pose[3], r = Math.max(1.2, reach * 0.75), dh = groundH(f.pos.x + Math.sin(a) * r, f.pos.z + Math.cos(a) * r) - groundH(f.pos.x, f.pos.z);
  if (Math.abs(dh) > 0.05) pose[4] += clamp(Math.atan2(dh, r), -0.75, 0.75) * clamp((1.3 - up) / 0.4, 0, 1); return pose;
}
// The cutting line in the world for a pose: from just past the hands to the end of the reach
const _sp = [0, 0, 0, 0, 0, 0, 0, 0];
function bladeLine(pose, px, py, pz, yaw, reach, a, b) {
  const cp = Math.cos(pose[4]), dx = Math.sin(pose[3]) * cp, dy = Math.sin(pose[4]), dz = Math.cos(pose[3]) * cp;
  const L = Math.max(0.6, reach / MODEL_S - (pose[0] * dx + pose[2] * dz));
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const put = (v, l) => { const x = (pose[0] + dx * l) * MODEL_S, y = (pose[1] + dy * l) * MODEL_S, z = (pose[2] + dz * l) * MODEL_S; v.set(px + x * c + z * s, py + y, pz - x * s + z * c); };
  put(a, 0.12); put(b, L);
}
// Shortest distance between the segment a-b and the upright line at (x, z) from y0 to y1; `at` gets the spot on a-b
function segToAxis(a, b, x, z, y0, y1, at) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, rx = a.x - x, ry = a.y - y0, rz = a.z - z;
  const A = dx * dx + dy * dy + dz * dz, h = Math.max(1e-6, y1 - y0), E = h * h, F = h * ry, B = h * dy, C = dx * rx + dy * ry + dz * rz;
  const den = A * E - B * B;
  let s = den > 1e-9 ? clamp((B * F - C * E) / den, 0, 1) : 0, t = (B * s + F) / E;
  if (t < 0) { t = 0; s = clamp(-C / A, 0, 1); } else if (t > 1) { t = 1; s = clamp((B - C) / A, 0, 1); }
  at.set(a.x + dx * s, a.y + dy * s, a.z + dz * s);
  return Math.hypot(at.x - x, at.y - (y0 + h * t), at.z - z);
}
const _ba = new THREE.Vector3(), _bb = new THREE.Vector3(), _bc = new THREE.Vector3();
// Slight melee tracking: while a blow winds up and lands it bends a little after the enemy in front of it, so someone who only steps to the side is still hit.
// A roll, a wall, turning the camera away or simply being too far round the side shakes it off. (rate = how fast it can turn, radians a second; max = how far in all)
const TRACK = { rate: 2, max: 0.42, cone: 0.7, far: 1.4, skill: 0.75, bot: 0.5 }, NO_TRACK = new Set(['spin', 'gspin', 'dashspin', 'axSpin', 'bey', 'lowspin', 'wheel', 'roll', 'plant']), TRACK_OF = { hammer: { rate: 5, max: 1.15, cone: 1.25, far: 3.6 } }; // (the war hammer is the slowest: it follows the most, in every blow. user, 2027-01-01: "should have the most generous of tracking of weapons as its slow")
function trackAct(f, a) {
  if (!['light', 'heavy', 'ability'].includes(a.kind) || !a.lockFace || a.guide || a.steer || !(a.range < 5) || !a.events.length || isThrow(a.anim) || NO_TRACK.has(a.anim) || (a.dash && a.dash.dirVec)) return;
  if (!STEEL.has(f.wid) && !f.has('voidblade')) return;
  a.track = Object.assign({ to: Math.max(...a.events.map(e => e.at)), sum: 0, e: null }, TRACK_OF[f.wid]);
}
// A leap that goes after somebody (Skewer Rush and Pole Vault; user, 2026-12-27: "spear needs a little help with tracking"): it bends after an enemy who steps aside, and a leap of measured length (reach: how far at most)
// also lands where they are by then, not where they stood. A roll, or being out of the way from the start, still shakes it off.
function leapTrack(a, to, far, reach) { a.track = { to, sum: 0, e: null, far, cone: 0.7, rate: reach ? 3.2 : 2.6, max: reach ? 0.95 : 0.7, reach }; } // (the vault is the slower one of the two: it may bend further)
function trackStep(f, a, dt) {
  const T = a.track; if (!T || a.t > T.to || f.has('stun')) return; const own = f.isPlayer || f.human, look = own ? f.aimYaw ?? f.faceYaw : f.yaw;
  const fits = (e) => e.alive && !e.pylon && !e.has('vanish') && !(e.act && e.act.kind === 'dodge') && d2(f.pos, e.pos) < (T.far || (MELEE[f.wid] ? MELEE[f.wid].reach + 0.45 : a.range * MELEE_REACH) + TRACK.far) && Math.abs(wrapAngle(yawTo(f.pos, e.pos) - look)) < (T.cone || TRACK.cone);
  if (T.e && !fits(T.e)) { T.to = -1; return; } // (shaken off: this blow goes straight on)
  if (!T.e) { let b = T.cone || TRACK.cone; for (const e of G.targets(f)) { if (!fits(e)) continue; const w = Math.abs(wrapAngle(yawTo(f.pos, e.pos) - f.yaw)); if (w < b && Phys.los(f.pos, e.pos)) { b = w; T.e = e; } } if (!T.e) return; }
  if (T.reach && a.dash && !a.dash.stopped && a.t < a.dash.to - 0.02) a.dash.speed = clamp((d2(f.pos, T.e.pos) - 0.9) / (a.dash.to - Math.max(a.t, a.dash.from)), 1, T.reach / (a.dash.to - a.dash.from));
  if (d2(f.pos, T.e.pos) < 0.5) return; const r = (T.rate || TRACK.rate * (a.kind === 'ability' ? TRACK.skill : 1)) * (own ? 1 : TRACK.bot) * dt, most = T.max || TRACK.max;
  const w = clamp(clamp(wrapAngle(yawTo(f.pos, T.e.pos) - f.yaw), -r, r), -most - T.sum, most - T.sum); if (!w) return;
  T.sum += w; f.yaw += w; if (a.dash && a.dash.dir) a.dash.dir.applyAxisAngle(UP, w); // (a step forward bends with it)
}
// Called every step of the fight while a swing is out: tests the blade's path since the last step, in slices small enough
// that a fast blade can't pass through anyone, whatever the frame rate. Everybody is hit at most once per swing.
function sweepSwing(f, a, t0, t1) {
  if (a.sweep) sweepOne(f, a, a.sweep, t0, t1);
  if (a.sweeps) for (const sw of a.sweeps) { if (f.act !== a) return; sweepOne(f, a, sw, t0, t1); }
}
// Adds the blade as the thing that hits for each event of a skill (a skill that strikes several times has one entry each)
function addSweeps(f, a, o) {
  a.reach = MELEE[f.wid].reach;
  a.sweeps = a.events.map((e, i) => {
    const g = swingSeg(a, e.at - 0.0005), dmg = Array.isArray(o.dmg) ? o.dmg[i] : o.dmg;
    return { at: g.at, off: e.at - g.at, name: swingName(f.wid, g.anim), reach: a.reach, dmg, arc: Array.isArray(o.arc) ? o.arc[i] : o.arc, opts: o.opts(i), onHit: o.onHit, hit: new Set() };
  });
}
function sweepOne(f, a, sw, t0, t1) {
  const name = sw.name || swingName(widM(f), a.anim); if (!name) return;
  if (sw.off) { t0 -= sw.off; t1 -= sw.off; }
  const [s0, s1] = swingWindow(sw.at, sw.cut), from = Math.max(t0, s0), to = Math.min(t1, s1);
  if (to < from || t0 > s1 || t1 < s0) return;
  const stC = typeof SkillTune !== 'undefined' ? SkillTune.forAct(a) : null, stK = stC ? SkillTune.keyOf(a) : null;
  const n = Math.max(1, Math.ceil((to - from) / 0.004)), reach = stC && SkillTune.has(stC, 'reach') ? SkillTune.m(stC, stK, 'reach') : (sw.reach || MELEE[widM(f)].reach);
  const pad = stC && SkillTune.has(stC, 'pad') ? SkillTune.m(stC, stK, 'pad') : (name === 'sweep' || name === 'sweep2' || name === 'gsA' || name === 'gsB' || name === 'slash' || name === 'slash2' || name === 'haA' || name === 'haB' || name === 'haC' || name === 'snA' || name === 'snB' || name === 'axA' || name === 'axB' || name === 'hmA' ? 0.08 : 0.15); // narrow moves get a bit more
  const near = G.targets(f).filter(e => !sw.hit.has(e) && d2(e.pos, f.pos) < reach + 2.4);
  for (let i = 0; i <= n && near.length; i++) {
    const t = from + (to - from) * i / n, k = t1 > t0 ? clamp((t - t0) / (t1 - t0), 0, 1) : 1;
    strikePose(name, (t - s0) / (s1 - s0), _sp); slopeTilt(_sp, f, reach);
    bladeLine(_sp, lerp(f.prevPos.x, f.pos.x, k), f.pos.y, lerp(f.prevPos.z, f.pos.z, k), f.yaw, reach, _ba, _bb);
    if (stC) { SkillTune.shiftLocal(_ba, f, stC, stK); SkillTune.shiftLocal(_bb, f, stC, stK); }
    for (let j = near.length - 1; j >= 0; j--) {
      const e = near[j], c = G.capsule(e);
      let gap = G.bladeGap(_ba, _bb, c, _bc) - pad;
      if (gap > 0 && a.wide) { // (a narrow blow that forgives a little on either side: how far off to the right of the blow is the body?)
        const off = (c.z - f.pos.z) * Math.sin(f.yaw) - (c.x - f.pos.x) * Math.cos(f.yaw); gap -= a.wide[off > 0 ? 1 : 0]; }
      if (gap > 0) continue;
      if (Math.abs(wrapAngle(yawTo(f.pos, e.pos) - f.yaw)) > sw.arc * Math.PI / 360 + 0.5 && d2(f.pos, e.pos) > 0.9) continue;
      near.splice(j, 1); if (!Phys.los(f.pos, e.pos) || G.shielded(f, e)) continue;
      sw.hit.add(e);
      const blocked = e.blocking, spot = _bc.clone();
      if (G.damage(f, e, sw.dmg, sw.opts)) {
        G.fx.burst(spot, blocked ? 0xfff2c0 : 0xff7060, a.kind === 'heavy' ? 10 : 6, a.kind === 'heavy' ? 4.5 : 3);
        const big = a.kind === 'heavy' || (a.kind === 'ability' && !blocked && (sw.dmg >= 120 || !!(sw.opts && (sw.opts.heavy || sw.opts.launch)))); if (a.glow && !blocked) G.fx.hitStar(spot, a.glow, big ? 1.3 : 0.85);
        if (sw.onHit) sw.onHit(e);
        f._bite = Math.max(f._bite || 0, stC && SkillTune.has(stC, 'hitStop') ? stC.hitStop : (big ? 0.07 : 0.03)); // the blade bites for an instant: it stops where it is, then goes on (it used to be put back in time: 2 m in one picture)
      }
      if (f.act !== a) return; // countered
    }
  }
}

// ---------- the edge of an axe leads the blow ----------
// Turn of the axe head around its shaft for each swing: worked out from the swing itself, from where the blade is just before and after the hit.
const EDGE = {};
function edgeOf(name) {
  if (EDGE[name] != null) return EDGE[name];
  const a = strikePose(name, 0.42, []), b = strikePose(name, 0.58, []), tip = (p) => { const c = Math.cos(p[4]); return new THREE.Vector3(p[0] + Math.sin(p[3]) * c * 1.2, p[1] + Math.sin(p[4]) * 1.2, p[2] + Math.cos(p[3]) * c * 1.2); };
  const v = tip(b).sub(tip(a)), m = strikePose(name, 0.5, []); v.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(-m[4], m[3], m[5] || 0, 'YXZ')).invert());
  return (EDGE[name] = Math.atan2(-v.x, v.y));
}
function turnEdge(f, dt) {
  if (f.wid === 'gsword') { const k = f.act && f.act.kind !== 'swap' && f.act.kind !== 'drink', e = f.edge.rotation, to = k || f.blocking ? 0 : Math.PI / 2; e.z += (to - e.z) * (1 - Math.exp(-dt * (k ? 40 : 14))); return; } // (carried, the greatsword is turned a quarter round its own length, hands and pose stay: user, 2026-12-31, "need to be twisted like 90 degrees. i think i forgot that in my set up". For blows and blocks it lies as it always did)
  const a = f.act, spin = a && ['spin', 'dashspin', 'axSpin', 'bey', 'gspin'].includes(a.anim), n = !a || !f.edge ? null : spin ? 'sweep' : swingName(widM(f), swingSeg(a, a.t).anim);
  let to = n && a.kind !== 'swap' ? edgeOf(n) : Math.PI; const e = f.edge.rotation; if (f.wid === 'hammer' && Math.abs(wrapAngle(to - e.z)) > Math.PI / 2) to += Math.PI; /* (a hammer has two faces: the nearer one comes round) */ e.z = wrapAngle(e.z + wrapAngle(to - e.z) * (1 - Math.exp(-dt * (n ? 40 : 14)))); // (at rest the edge looks forward)
}

// Separate saved poses written by dev/tuner.html (woman/man x stand/walk/run/block).
/* === SAVED_POSES_START === */
const SAVED_POSES = {
  "gsword": {
    "woman": {
      "stand": {
        "hold": [
          -0.191,
          1.353,
          0.419,
          -0.209,
          1.301,
          -1.253
        ],
        "grips": [
          0.156,
          -0.027
        ],
        "elbows": [
          0,
          0.206
        ]
      },
      "walk": {
        "hold": [
          -0.191,
          1.353,
          0.419,
          -0.209,
          1.301,
          -1.253
        ],
        "grips": [
          0.156,
          -0.027
        ]
      }
    }
  },
  "gaxe": {
    "woman": {
      "stand": {
        "hold": [
          0.191,
          1.041,
          0.419,
          -2.112,
          -1.1,
          2.531
        ],
        "grips": [
          0.486,
          -0.237
        ],
        "flip": [
          0,
          -1
        ]
      },
      "walk": {
        "hold": [
          0.191,
          1.041,
          0.419,
          -2.112,
          -1.1,
          2.531
        ],
        "grips": [
          0.486,
          -0.237
        ],
        "flip": [
          0,
          -1
        ]
      },
      "run": {
        "hold": [
          0.191,
          1.041,
          0.419,
          -2.112,
          -1.1,
          2.531
        ],
        "grips": [
          0.486,
          -0.237
        ],
        "flip": [
          0,
          -1
        ]
      },
      "block": {
        "hold": [
          0.654,
          1.264,
          0.311,
          -0.96,
          1.152,
          -0.925
        ],
        "grips": [
          0.597,
          0.064
        ],
        "flip": [
          -1,
          -1
        ]
      }
    }
  },
  "fire": {
    "woman": {
      "stand": {
        "hold": [
          -0.102,
          1.194,
          0.267,
          -0.559,
          1.553,
          0.384
        ],
        "grips": [
          0.342,
          -0.062
        ],
        "flip": [
          -1,
          -1
        ],
        "roll": [
          0.087,
          null
        ]
      },
      "walk": {
        "hold": [
          -0.375,
          0.953,
          0.381,
          -0.035,
          1.553,
          0.384
        ],
        "grips": [
          0.342,
          -0.062
        ]
      },
      "run": {
        "hold": [
          -0.26,
          1.029,
          0.483,
          -0.035,
          1.553,
          0.384
        ],
        "grips": [
          0.342,
          -0.062
        ],
        "flip": [
          -1,
          0
        ]
      },
      "block": {
        "hold": [
          -0.001,
          1.39,
          0.48,
          1.169,
          1.571,
          1.122
        ],
        "grips": [
          -0.341,
          0.521
        ]
      }
    }
  },
  "life": {
    "woman": {
      "stand": {
        "hold": [
          -0.102,
          1.194,
          0.267,
          -0.559,
          1.553,
          0.384
        ],
        "grips": [
          0.342,
          -0.062
        ],
        "flip": [
          -1,
          -1
        ],
        "roll": [
          0.087,
          null
        ]
      },
      "walk": {
        "hold": [
          -0.375,
          0.953,
          0.381,
          -0.035,
          1.553,
          0.384
        ],
        "grips": [
          0.342,
          -0.062
        ]
      },
      "run": {
        "hold": [
          -0.26,
          1.029,
          0.483,
          -0.035,
          1.553,
          0.384
        ],
        "grips": [
          0.342,
          -0.062
        ],
        "flip": [
          -1,
          0
        ]
      },
      "block": {
        "hold": [
          -0.001,
          1.39,
          0.48,
          1.169,
          1.571,
          1.122
        ],
        "grips": [
          -0.341,
          0.521
        ]
      }
    }
  },
  "sns": {
    "woman": {
      "walk": {
        "hold": [
          -0.495,
          1.368,
          0.339,
          0.541,
          1.15,
          -1.501
        ],
        "elbows": [
          0.035,
          0
        ],
        "shield": [
          0.091,
          0.04,
          0.052
        ]
      },
      "stand": {
        "hold": [
          -0.343,
          1.295,
          0.285,
          0.008,
          1.15,
          -1.222
        ],
        "shield": [
          0.091,
          0.04,
          0.052
        ]
      },
      "run": {
        "hold": [
          -0.425,
          1.368,
          0.339,
          0.541,
          1.15,
          -1.501
        ],
        "elbows": [
          0.035,
          0.192
        ],
        "shield": [
          0.091,
          0.04,
          0.052
        ],
        "arm": [
          0.165,
          -0.006,
          0.114,
          0.559,
          -0.07
        ]
      }
    }
  },
  "hammer": {
    "woman": {
      "block": {
        "hold": [
          0.629,
          1.448,
          0.362,
          -1.246,
          1.234,
          -1.217
        ],
        "grips": [
          0.578,
          -0.013
        ],
        "flip": [
          -1,
          -1
        ]
      },
      "run": {
        "hold": [
          -0.222,
          1.368,
          0.54,
          -0.297,
          2.461,
          -2.845
        ],
        "grips": [
          0.129,
          -0.202
        ],
        "elbows": [
          0,
          0.367
        ],
        "roll": [
          null,
          0.541
        ]
      },
      "stand": {
        "hold": [
          -0.222,
          1.368,
          0.54,
          -0.297,
          2.461,
          -2.845
        ],
        "grips": [
          0.129,
          -0.202
        ],
        "elbows": [
          0,
          0.367
        ],
        "roll": [
          null,
          0.541
        ]
      },
      "walk": {
        "hold": [
          -0.222,
          1.368,
          0.54,
          -0.297,
          2.461,
          -2.845
        ],
        "grips": [
          0.129,
          -0.202
        ],
        "elbows": [
          0,
          0.367
        ],
        "roll": [
          null,
          0.541
        ]
      }
    }
  },
  "spear": {
    "woman": {
      "stand": {
        "hold": [
          -0.051,
          1.471,
          0.573,
          0.337,
          0.438,
          0.154
        ],
        "grips": [
          -0.66,
          0.406
        ],
        "flip": [
          -1,
          -1
        ]
      }
    }
  },
  "hatchet": {
    "woman": {
      "block": {
        "hold": [
          -0.762,
          1.784,
          -0.019,
          0.05,
          2.551,
          -0.033
        ],
        "elbows": [
          -1.065,
          -0.436
        ],
        "roll": [
          -1.047,
          null
        ]
      },
      "stand": {
        "hold": [
          -0.311,
          1.187,
          0.201,
          0.083,
          1.116,
          0.367
        ],
        "elbows": [
          0.145,
          0
        ],
        "roll": [
          0.367,
          null
        ]
      }
    }
  },
  "musket": {
    "woman": {
      "stand": {
        "hold": [
          -0.002,
          1.366,
          0.344,
          0.448,
          -0.831,
          -0.444
        ],
        "grips": [
          0.121,
          0.38
        ]
      }
    }
  }
};
/* === SAVED_POSES_END === */
