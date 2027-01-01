'use strict';
// ================= Melee skill hitbox & movement tuner =================
// Lets you inspect and adjust every melee weapon skill's HITBOX, MOVEMENT, TIMING, and DAMAGE in dev/skills.html
// while keeping the weapon animation itself untouched (so you design the hitbox first, then match animations later).
// Saved values live in SAVED_SKILLS below and apply cleanly in the real game too.
// When SAVED_SKILLS is empty and dev/skills.html is not open, every skill behaves identically to before.
const SkillTune = (() => {
  const FT = 3.28084, IN = 39.37008, DEG = 180 / Math.PI;
  const _u = (m) => ({
    ft: (id, label, def, min, max, step, grp) => ({ id, label, unit: 'ft', def, min, max, step, grp }),
    in: (id, label, def, min, max, step, grp) => ({ id, label, unit: 'in', def, min, max, step, grp }),
    deg: (id, label, def, min, max, step, grp) => ({ id, label, unit: 'deg', def, min, max, step, grp }),
    s: (id, label, def, min, max, step, grp) => ({ id, label, unit: 's', def, min, max, step, grp }),
    rs: (id, label, def, min, max, step, grp) => ({ id, label, unit: 'rs', def, min, max, step, grp }),
    dmg: (id, label, def, min, max, step, grp) => ({ id, label, unit: 'dmg', def, min, max, step, grp }),
    pct: (id, label, def, min, max, step, grp) => ({ id, label, unit: '%', def, min, max, step, grp }),
    spd: (id, label, def, min, max, step, grp) => ({ id, label, unit: 'fps', def, min, max, step, grp }),
    tri: (id, label, def, grp, opts) => ({ id, label, unit: 'enum', def: def || 'def', opts: opts || [['def', 'Default'], ['on', 'Always ON'], ['off', 'Always OFF']], grp }),
    raw: (id, label, def, min, max, step, grp, unit) => ({ id, label, unit: unit || '', def, min, max, step, grp })
  });
  const U = _u();
  const OFF = (grp = 'Hitbox') => [
    U.in('offFwd', 'Shift forward / back', 0, -48, 72, 1, grp),
    U.in('offSide', 'Shift left / right', 0, -48, 48, 1, grp),
    U.in('offUp', 'Shift down / up', 0, -36, 48, 1, grp)
  ];
  const BAND = (lo = 0.1, hi = 2.4) => [
    U.in('yLow', 'Bottom height', +(lo * IN).toFixed(0), -12, 72, 1, 'Hitbox'),
    U.in('yHigh', 'Top height', +(hi * IN).toFixed(0), 12, 144, 1, 'Hitbox')
  ];
  const TIME = (hitDef, durDef, cdDef, dmgDef, extra) => [
    ...(hitDef != null ? [U.s('hitAt', 'Hit moment (action s)', hitDef, 0.02, 1.8, 0.01, 'Timing & damage')] : []),
    U.s('dur', 'Total duration (action s)', durDef, 0.15, 3.0, 0.02, 'Timing & damage'),
    U.s('cd', 'Cooldown', cdDef, 1, 60, 0.5, 'Timing & damage'),
    ...(dmgDef != null ? [U.dmg('dmg', 'Damage', dmgDef, 0, 500, 1, 'Timing & damage')] : []),
    ...(extra || [])
  ];
  const MELEE_WEAPONS = [
    { id: 'spear', name: 'Spear' },
    { id: 'sns', name: 'Sword & Shield' },
    { id: 'hatchet', name: 'Hatchet' },
    { id: 'gsword', name: 'Greatsword' },
    { id: 'gaxe', name: 'Great Axe' },
    { id: 'hammer', name: 'War Hammer' }
  ];

  // All 36 melee weapon skills (real-world dimensions: meters for lengths/radii, degrees for angles, action-seconds for timing unless noted).
  // `shape` tells the 3D visualizer in dev/skills.html what hitbox geometry to draw.
  // `def` stores the exact unmodified game defaults so "Ghost: original" and reset always match the engine.
  const DEFS = {
    // -------------------------------- SPEAR --------------------------------
    'spear:Hurl Spear': {
      wid: 'spear', shape: 'proj', badge: 'Projectile', animNote: 'javelin throw',
      params: [
        U.in('radius', 'Spear hitbox thickness', 13.8, 2, 48, 0.5, 'Hitbox'),
        U.spd('speed', 'Flight speed', 111.5, 25, 260, 1, 'Movement'),
        U.raw('gravity', 'Gravity drop', 4, 0, 20, 0.25, 'Movement', 'm/s²'),
        U.s('life', 'Max flight time', 1.0, 0.2, 3.5, 0.05, 'Movement'),
        U.raw('knock', 'Pushback force', 2, 0, 12, 0.25, 'Movement', ''),
        ...TIME(0.31, 0.72, 15, 119)
      ]
    },
    'spear:Low Spin': {
      wid: 'spear', shape: 'circle', badge: 'Circle AOE', animNote: 'crouch sweep 360°',
      params: [
        U.ft('r', 'Sweep radius', 7.87, 1.5, 22, 0.25, 'Hitbox'),
        U.ft('stabR', 'Ground stab: radius', 3.61, 1, 14, 0.25, 'Hitbox'),
        U.ft('stabFar', 'Ground stab: how far you can aim it', 7.87, 3, 20, 0.25, 'Hitbox'),
        U.dmg('stabDmg', 'Ground stab: damage', 130, 0, 400, 5, 'Timing & damage'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        ...TIME(0.24, 0.66, 10, 71)
      ]
    },
    'spear:Spear Wheel': {
      wid: 'spear', shape: 'circle', badge: 'Circle AOE', animNote: 'overhead whirl',
      params: [
        U.ft('r', 'Whirl radius', 7.22, 1.5, 22, 0.25, 'Hitbox'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        U.raw('knock', 'Pushback force', 4, 0, 12, 0.25, 'Movement', ''),
        ...TIME(0.17, 0.50, 12, 114)
      ]
    },
    'spear:Spear Rush': {
      wid: 'spear', shape: 'dashHit', badge: 'Flat Leap', animNote: 'low lunge stab',
      params: [
        U.ft('hitR', 'Contact hitbox length', 6.89, 2, 18, 0.25, 'Hitbox'),
        U.deg('hitArc', 'Contact angle', 80, 20, 240, 2, 'Hitbox'),
        ...OFF(),
        ...BAND(0.1, 2.4),
        U.ft('dist', 'Leap distance', 24.6, 4, 50, 0.5, 'Movement'),
        U.in('leapH', 'Peak jump height', 19.7, 2, 72, 1, 'Movement'),
        U.s('dashFrom', 'Leap start (action s)', 0.12, 0, 0.6, 0.01, 'Movement'),
        U.s('dashTo', 'Leap end (action s)', 0.78, 0.2, 1.6, 0.01, 'Movement'),
        U.raw('knock', 'Pushback force', 1.5, 0, 10, 0.25, 'Movement', ''),
        ...TIME(null, 0.98, 15, 119)
      ]
    },
    'spear:Rending Flurry': {
      wid: 'spear', shape: 'cone', badge: '3-Stab Cone', animNote: 'three fast stabs',
      params: [
        U.ft('range', 'Stab length (reach)', 8.27, 2, 20, 0.25, 'Hitbox'),
        U.deg('arc', 'Stab width angle', 35, 8, 160, 1, 'Hitbox'),
        ...OFF(),
        ...BAND(0.1, 2.4),
        U.ft('step', 'Step forward per stab', 2.95, 0, 12, 0.25, 'Movement'),
        U.s('gap', 'Time between stabs', 0.17, 0.08, 0.45, 0.01, 'Timing & damage'),
        ...TIME(0.18, 0.95, 14, 67)
      ]
    },
    'spear:Pole Vault': {
      wid: 'spear', shape: 'dashHit', badge: 'Vault Kick', animNote: 'vault + kick stun',
      params: [
        U.ft('hitR', 'Kick hitbox length', 4.92, 2, 16, 0.25, 'Hitbox'),
        U.deg('hitArc', 'Kick angle', 100, 20, 240, 2, 'Hitbox'),
        ...OFF(),
        ...BAND(0.1, 2.4),
        U.ft('dist', 'Vault distance', 21.3, 4, 46, 0.5, 'Movement'),
        U.raw('vy', 'Jump upward speed', 7.5, 2, 15, 0.25, 'Movement', 'm/s'),
        U.s('dashTo', 'Vault end (action s)', 0.56, 0.2, 1.4, 0.01, 'Movement'),
        ...TIME(0.26, 0.80, 15, 71)
      ]
    },

    // -------------------------------- SWORD & SHIELD --------------------------------
    'sns:Steel Cyclone': {
      wid: 'sns', shape: 'circle', badge: 'Circle AOE', animNote: 'full spin slash',
      params: [
        U.ft('r', 'Spin radius', 6.56, 1.5, 20, 0.25, 'Hitbox'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        ...TIME(0.15, 0.46, 15, 142)
      ]
    },
    'sns:Rising Edge': {
      wid: 'sns', shape: 'sweep', badge: 'Swept Blade', animNote: 'upward slice',
      params: [
        U.ft('reach', 'Blade hitbox length', 5.74, 2, 18, 0.25, 'Hitbox'),
        U.deg('arc', 'Horizontal angle limit', 80, 15, 260, 2, 'Hitbox'),
        U.in('wideL', 'Extra width left', 0, 0, 48, 1, 'Hitbox'),
        U.in('wideR', 'Extra width right', 0, 0, 48, 1, 'Hitbox'),
        U.in('pad', 'Blade thickness', 5.9, 1, 36, 0.5, 'Hitbox'),
        ...OFF(),
        U.ft('lunge', 'Step-in lunge', 5.25, 0, 18, 0.25, 'Movement'),
        ...TIME(0.27, 0.80, 20, 172)
      ]
    },
    'sns:Leaping Cut': {
      wid: 'sns', shape: 'leapAoe', badge: 'Leap Slam', animNote: 'shield leap slam',
      params: [
        U.ft('r', 'Landing circle radius', 7.55, 2, 22, 0.25, 'Hitbox'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        U.ft('dist', 'Leap distance', 24.6, 4, 50, 0.5, 'Movement'),
        U.raw('vy', 'Jump upward speed', 5.3, 1.5, 14, 0.25, 'Movement', 'm/s'),
        ...TIME(0.29, 0.39, 18, 137)
      ]
    },
    'sns:Rimstrike': {
      wid: 'sns', shape: 'cone', badge: 'Cone Bash', animNote: 'shield rim swipe',
      params: [
        U.ft('range', 'Bash length (reach)', 4.72, 1.5, 16, 0.25, 'Hitbox'),
        U.deg('arc', 'Bash width angle', 80, 15, 240, 2, 'Hitbox'),
        ...OFF(),
        ...BAND(0.1, 2.4),
        U.ft('lunge', 'Step-in lunge', 2.62, 0, 14, 0.25, 'Movement'),
        ...TIME(0.25, 0.70, 25, 49)
      ]
    },
    'sns:Bulwark Charge': {
      wid: 'sns', shape: 'dashHit', badge: 'Shield Charge', animNote: 'brace + charge',
      params: [
        U.ft('hitR', 'Contact hitbox length', 3.15, 1.5, 14, 0.25, 'Hitbox'),
        U.deg('hitArc', 'Contact angle', 100, 20, 260, 2, 'Hitbox'),
        ...OFF(),
        ...BAND(0.1, 2.4),
        U.ft('dist', 'Charge distance', 23.0, 4, 50, 0.5, 'Movement'),
        U.s('brace', 'Brace wait (real s)', 0.50, 0, 1.5, 0.05, 'Movement'),
        U.s('chargeDur', 'Charge run (action s)', 0.40, 0.12, 1.2, 0.02, 'Movement'),
        U.raw('knock', 'Pushback force', 5, 0, 14, 0.25, 'Movement', ''),
        ...TIME(null, 1.0, 20, 123)
      ]
    },
    'sns:Iron Will': {
      wid: 'sns', shape: 'circle', badge: 'Self Stance', animNote: 'bang shield buff',
      params: [
        U.ft('r', 'Visual aura radius', 5.25, 2, 18, 0.25, 'Hitbox'),
        U.s('brace', 'Prep time (real s)', 0.50, 0.1, 1.5, 0.05, 'Timing & damage'),
        U.s('cd', 'Cooldown', 45, 5, 90, 0.5, 'Timing & damage')
      ]
    },

    // -------------------------------- HATCHET --------------------------------
    'hatchet:Bloodrage': {
      wid: 'hatchet', shape: 'circle', badge: 'Self Buff', animNote: 'roar wave',
      params: [
        U.ft('r', 'Roar wave radius', 10.5, 2, 24, 0.5, 'Hitbox'),
        U.s('cd', 'Cooldown', 30, 5, 90, 0.5, 'Timing & damage')
      ]
    },
    'hatchet:Savage Leap': {
      wid: 'hatchet', shape: 'sweep', badge: '2-Hit Windmill', animNote: 'double overhead spin',
      params: [
        U.ft('reach', 'Axe hitbox length', 4.33, 2, 16, 0.25, 'Hitbox'),
        U.deg('arc', 'Horizontal angle limit', 80, 15, 260, 2, 'Hitbox'),
        U.in('wideL', 'Extra width left', 4.7, 0, 48, 1, 'Hitbox'),
        U.in('wideR', 'Extra width right', 7.9, 0, 48, 1, 'Hitbox'),
        U.in('pad', 'Blade thickness', 5.9, 1, 36, 0.5, 'Hitbox'),
        ...OFF(),
        U.ft('dash1', 'First leap distance', 9.84, 0, 26, 0.5, 'Movement'),
        U.ft('dash2', 'Second leap distance', 6.56, 0, 22, 0.5, 'Movement'),
        ...TIME(0.30, 1.12, 12, 90, [
          U.s('hit2', 'Second hit (action s)', 0.72, 0.3, 1.6, 0.01, 'Timing & damage'),
          U.dmg('dmg2', 'Second hit damage', 101, 0, 400, 1, 'Timing & damage')
        ])
      ]
    },
    'hatchet:Whirling Fury': {
      wid: 'hatchet', shape: 'sweep', badge: '4-Hit Flurry', animNote: 'four fast swipes',
      params: [
        U.ft('reach', 'Axe hitbox length', 4.33, 2, 16, 0.25, 'Hitbox'),
        U.deg('arc', 'Horizontal angle limit', 130, 20, 300, 2, 'Hitbox'),
        U.in('wideL', 'Extra width left', 0, 0, 48, 1, 'Hitbox'),
        U.in('wideR', 'Extra width right', 0, 0, 48, 1, 'Hitbox'),
        U.in('pad', 'Blade thickness', 3.1, 1, 36, 0.5, 'Hitbox'),
        ...OFF(),
        U.ft('pushDist', 'Total forward drift', 5.91, 0, 24, 0.25, 'Movement'),
        U.pct('moveMul', 'Walk speed while swinging', 70, 0, 100, 5, 'Movement'),
        ...TIME(0.16, 0.98, 15, 70, [U.s('gap', 'Time between swipes', 0.20, 0.08, 0.45, 0.01, 'Timing & damage')])
      ]
    },
    'hatchet:Hurl Axe': {
      wid: 'hatchet', shape: 'proj', badge: 'Projectile', animNote: 'running axe throw',
      params: [
        U.in('radius', 'Axe hitbox thickness', 14.2, 2, 48, 0.5, 'Hitbox'),
        U.spd('speed', 'Throw speed', 124.7, 30, 260, 1, 'Movement'),
        U.raw('gravity', 'Gravity drop', 2.8, 0, 20, 0.25, 'Movement', 'm/s²'),
        U.s('life', 'Max flight time', 2.4, 0.3, 4.0, 0.05, 'Movement'),
        U.pct('moveMul', 'Walk speed while throwing', 85, 0, 100, 5, 'Movement'),
        ...TIME(0.11, 0.56, 15, 117)
      ]
    },
    'hatchet:Parting Throw': {
      wid: 'hatchet', shape: 'proj', badge: 'Back-Hop Throw', animNote: 'jump back + throw',
      params: [
        U.in('radius', 'Axe hitbox thickness', 14.2, 2, 48, 0.5, 'Hitbox'),
        U.ft('dist', 'Back-hop distance', 16.4, 0, 36, 0.5, 'Movement'),
        U.raw('vy', 'Hop upward speed', 4.6, 0, 12, 0.25, 'Movement', 'm/s'),
        U.spd('speed', 'Throw speed', 118.1, 30, 260, 1, 'Movement'),
        U.raw('gravity', 'Gravity drop', 2.8, 0, 20, 0.25, 'Movement', 'm/s²'),
        ...TIME(0.10, 0.50, 15, 101)
      ]
    },
    'hatchet:Blight Throw': {
      wid: 'hatchet', shape: 'proj', badge: 'Leap Throw', animNote: 'hop forward + throw',
      params: [
        U.in('radius', 'Axe hitbox thickness', 15.7, 2, 48, 0.5, 'Hitbox'),
        U.ft('dist', 'Forward leap distance', 5.91, 0, 28, 0.5, 'Movement'),
        U.raw('vy', 'Leap upward speed', 4.4, 0, 12, 0.25, 'Movement', 'm/s'),
        U.spd('speed', 'Throw speed', 118.1, 30, 260, 1, 'Movement'),
        U.raw('gravity', 'Gravity drop', 2.8, 0, 20, 0.25, 'Movement', 'm/s²'),
        ...TIME(0.15, 0.66, 15, 117)
      ]
    },

    // -------------------------------- GREATSWORD --------------------------------
    'gsword:Driving Cuts': {
      wid: 'gsword', shape: 'sweep', badge: '3-Hit Advance', animNote: 'three advancing slashes',
      params: [
        U.ft('reach', 'Blade hitbox length', 7.28, 2, 20, 0.25, 'Hitbox'),
        U.deg('arc', 'Horizontal angle limit', 130, 20, 300, 2, 'Hitbox'),
        U.in('wideL', 'Extra width left', 0, 0, 48, 1, 'Hitbox'),
        U.in('wideR', 'Extra width right', 0, 0, 48, 1, 'Hitbox'),
        U.in('pad', 'Blade thickness', 3.1, 1, 36, 0.5, 'Hitbox'),
        ...OFF(),
        U.ft('dist', 'Advance distance', 18.0, 0, 40, 0.5, 'Movement'),
        U.s('dashTo', 'Advance duration', 0.70, 0.15, 1.5, 0.02, 'Movement'),
        ...TIME(0.17, 0.88, 14, 100, [
          U.s('hit2', 'Hit 2 (action s)', 0.40, 0.15, 1.2, 0.01, 'Timing & damage'),
          U.s('hit3', 'Hit 3 (action s)', 0.66, 0.25, 1.5, 0.01, 'Timing & damage')
        ])
      ]
    },
    'gsword:Upward Rend': {
      wid: 'gsword', shape: 'sweep', badge: 'Uppercut', animNote: 'rising vertical slice',
      params: [
        U.ft('reach', 'Blade hitbox length', 7.28, 2, 20, 0.25, 'Hitbox'),
        U.deg('arc', 'Horizontal angle limit', 50, 10, 200, 2, 'Hitbox'),
        U.in('wideL', 'Extra width left', 5.9, 0, 48, 1, 'Hitbox'),
        U.in('wideR', 'Extra width right', 15.7, 0, 48, 1, 'Hitbox'),
        U.in('pad', 'Blade thickness', 5.9, 1, 36, 0.5, 'Hitbox'),
        ...OFF(),
        U.ft('lunge', 'Step-in lunge', 5.25, 0, 18, 0.25, 'Movement'),
        ...TIME(0.20, 0.50, 14, 100)
      ]
    },
    'gsword:Reaping Dash': {
      wid: 'gsword', shape: 'circle', badge: 'Spinning Dash', animNote: 'dash spin through foes',
      params: [
        U.ft('r', 'Spin hit radius', 7.55, 2, 20, 0.25, 'Hitbox'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        U.ft('dist', 'Dash distance', 23.0, 4, 52, 0.5, 'Movement'),
        U.s('dashTo', 'Dash duration (action s)', 0.42, 0.15, 1.2, 0.01, 'Movement'),
        U.raw('steer', 'Steering strength', 0.55, 0, 3.0, 0.05, 'Movement', ''),
        ...TIME(null, 0.62, 16, 220)
      ]
    },
    'gsword:Steadfast Guard': {
      wid: 'gsword', shape: 'circle', badge: 'Guard + Spin', animNote: 'brace then counter whirl',
      params: [
        U.ft('r', 'Counter spin radius', 7.38, 2, 20, 0.25, 'Hitbox'),
        U.s('brace', 'Brace length (action s)', 1.50, 0.3, 3.5, 0.05, 'Timing & damage'),
        U.s('spinDur', 'Spin time: shorter = faster turn', 0.58, 0.25, 1.4, 0.02, 'Timing & damage'),
        U.s('cd', 'Cooldown', 16, 2, 60, 0.5, 'Timing & damage'),
        U.dmg('dmg', 'Counter damage', 200, 0, 500, 5, 'Timing & damage')
      ]
    },
    'gsword:Impale': {
      wid: 'gsword', shape: 'sweep', badge: 'Lunge + Swipe', animNote: 'stab then wide slash',
      params: [
        U.ft('reach', 'Blade hitbox length', 7.28, 2, 20, 0.25, 'Hitbox'),
        U.deg('arc', 'Stab angle limit', 40, 10, 160, 2, 'Hitbox'),
        U.deg('arc2', 'Swipe angle limit', 104, 20, 280, 2, 'Hitbox'),
        U.in('wideL', 'Extra width left', 0, 0, 48, 1, 'Hitbox'),
        U.in('wideR', 'Extra width right', 0, 0, 48, 1, 'Hitbox'),
        U.in('pad', 'Blade thickness', 5.9, 1, 36, 0.5, 'Hitbox'),
        ...OFF(),
        U.ft('lunge', 'Lunge distance', 9.19, 0, 26, 0.25, 'Movement'),
        ...TIME(0.18, 0.76, 14, 60, [
          U.s('hit2', 'Swipe hit (action s)', 0.47, 0.22, 1.4, 0.01, 'Timing & damage'),
          U.dmg('dmg2', 'Swipe damage', 130, 0, 400, 1, 'Timing & damage')
        ])
      ]
    },
    'gsword:Earthroar': {
      wid: 'gsword', shape: 'circle', badge: 'Crater AOE', animNote: 'plant sword + burst',
      params: [
        U.ft('r', 'Crater radius', 13.1, 3, 28, 0.25, 'Hitbox'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        U.raw('push', 'Push / pull force', 2.4, 0, 8, 0.1, 'Movement', ''),
        U.s('stabAt', 'Sword plant (action s)', 0.19, 0.05, 0.6, 0.01, 'Timing & damage'),
        U.s('hitAt', 'Crater burst (action s)', 0.81, 0.25, 2.0, 0.01, 'Timing & damage'),
        U.s('dur', 'Total duration', 1.17, 0.4, 2.5, 0.02, 'Timing & damage'),
        U.s('cd', 'Cooldown', 16, 2, 60, 0.5, 'Timing & damage'),
        U.dmg('dmg', 'Burst damage', 130, 0, 500, 1, 'Timing & damage')
      ]
    },

    // -------------------------------- GREAT AXE --------------------------------
    'gaxe:Lunging Cleave': {
      wid: 'gaxe', shape: 'dashHit', badge: 'Charge + Cleave', animNote: 'run charge + diagonal chop',
      params: [
        U.ft('hitR', 'Contact stop distance', 7.48, 2, 18, 0.25, 'Hitbox'),
        U.deg('hitArc', 'Contact angle', 130, 20, 260, 2, 'Hitbox'),
        U.ft('reach', 'Cleave blade length', 7.15, 2, 20, 0.25, 'Hitbox'),
        U.deg('arc', 'Cleave angle limit', 130, 20, 280, 2, 'Hitbox'),
        U.in('wideL', 'Cleave extra width left', 27.6, 0, 60, 1, 'Hitbox'),
        U.in('wideR', 'Cleave extra width right', 27.6, 0, 60, 1, 'Hitbox'),
        U.in('pad', 'Blade thickness', 5.9, 1, 36, 0.5, 'Hitbox'),
        ...OFF(),
        U.ft('dist', 'Charge run distance', 26.2, 4, 55, 0.5, 'Movement'),
        U.s('dashTo', 'Charge max time', 0.46, 0.15, 1.4, 0.02, 'Movement'),
        ...TIME(0.19, 0.60, 20, 126)
      ]
    },
    'gaxe:Twin Spin': {
      wid: 'gaxe', shape: 'circle', badge: '3 s Whirl', animNote: 'spins like a top',
      params: [
        U.ft('r', 'Whirl radius', 7.56, 2, 22, 0.25, 'Hitbox'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        U.pct('moveMul', 'Walk speed while spinning', 100, 0, 150, 5, 'Movement'),
        U.pct('speedMul', 'Spin speed (turns)', 100, 30, 300, 5, 'Speed & Feel'),
        U.rs('spinFor', 'Spin lasts', 3, 1, 6, 0.1, 'Timing & damage'),
        U.rs('gapR', 'Time between hits', 0.37, 0.15, 1, 0.01, 'Timing & damage'),
        U.s('cd', 'Cooldown', 28, 1, 60, 0.5, 'Timing & damage'),
        U.dmg('dmg', 'Damage per hit', 33, 0, 200, 1, 'Timing & damage')
      ]
    },    "gaxe:Executioner's Chop": {
      wid: 'gaxe', shape: 'leapAoe', badge: 'Jump Slam', animNote: 'high jump overhead chop',
      params: [
        U.ft('r', 'Impact circle radius', 7.22, 2, 22, 0.25, 'Hitbox'),
        U.ft('impactFwd', 'Impact center ahead', 4.59, 0, 14, 0.25, 'Hitbox'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        U.ft('dist', 'Jump forward distance', 11.48, 0, 32, 0.5, 'Movement'),
        U.raw('vy', 'Jump upward speed', 9.2, 3, 16, 0.25, 'Movement', 'm/s'),
        ...TIME(0.55, 0.98, 25, 210)
      ]
    },
    'gaxe:Reaping Hook': {
      wid: 'gaxe', shape: 'box', badge: 'Ground Box Pull', animNote: 'low rake drag back',
      params: [
        U.ft('far', 'Box length forward', 19.03, 4, 42, 0.5, 'Hitbox'),
        U.ft('halfW', 'Half-width (each side)', 3.12, 1, 14, 0.25, 'Hitbox'),
        U.ft('high', 'Max height off floor', 2.46, 0.5, 10, 0.25, 'Hitbox'),
        ...OFF(),
        U.ft('back', 'Pull-back distance', 6.56, 0, 30, 0.5, 'Movement'),
        U.ft('near', 'Stop in front distance', 5.25, 1, 14, 0.25, 'Movement'),
        ...TIME(0.30, 0.86, 18, 95)
      ]
    },
    'gaxe:Vortex': {
      wid: 'gaxe', shape: 'gravBall', badge: 'Black Hole Ball', animNote: 'slap shot gravity orb',
      params: [
        U.ft('r', 'Gravity sphere radius', 11.48, 3, 28, 0.5, 'Hitbox'),
        U.ft('far', 'Max throw distance', 52.5, 10, 90, 1, 'Movement'),
        U.ft('low', 'Min height off floor', 4.92, 1, 14, 0.25, 'Hitbox'),
        U.spd('speed', 'Ball flight speed', 78.7, 25, 180, 1, 'Movement'),
        U.rs('life', 'Blows up after opening', 3.0, 0.5, 14, 0.1, 'Timing & damage'),
        ...TIME(0.34, 0.78, 22, 150)
      ]
    },
    'gaxe:Undertow': {
      wid: 'gaxe', shape: 'circle', badge: 'Instant Vortex', animNote: 'violent suction spin',
      params: [
        U.ft('r', 'Hit radius', 7.87, 2, 24, 0.25, 'Hitbox'),
        U.ft('pullR', 'Pull-in radius', 9.84, 2, 28, 0.25, 'Hitbox'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        U.ft('near', 'Pull stop distance', 3.28, 1, 14, 0.25, 'Movement'),
        ...TIME(0.08, 0.34, 20, 116)
      ]
    },

    // -------------------------------- WAR HAMMER --------------------------------
    'hammer:Sunder': {
      wid: 'hammer', shape: 'sweep', badge: 'Swept Swing', animNote: 'heavy side swing',
      params: [
        U.ft('reach', 'Hammer hitbox length', 6.73, 2, 20, 0.25, 'Hitbox'),
        U.deg('arc', 'Horizontal angle limit', 110, 20, 280, 2, 'Hitbox'),
        U.in('wideL', 'Extra width left', 0, 0, 48, 1, 'Hitbox'),
        U.in('wideR', 'Extra width right', 0, 0, 48, 1, 'Hitbox'),
        U.in('pad', 'Head thickness', 5.9, 1, 36, 0.5, 'Hitbox'),
        ...OFF(),
        U.ft('lunge', 'Step-in lunge', 5.91, 0, 18, 0.25, 'Movement'),
        ...TIME(0.32, 0.86, 12, 231)
      ]
    },
    'hammer:Gavel Fall': {
      wid: 'hammer', shape: 'sweep', badge: 'Heavy Overhead', animNote: 'long wind-up slam',
      params: [
        U.ft('reach', 'Hammer hitbox length', 6.73, 2, 20, 0.25, 'Hitbox'),
        U.deg('arc', 'Horizontal angle limit', 80, 15, 240, 2, 'Hitbox'),
        U.in('wideL', 'Extra width left', 7.9, 0, 48, 1, 'Hitbox'),
        U.in('wideR', 'Extra width right', 7.9, 0, 48, 1, 'Hitbox'),
        U.in('pad', 'Head thickness', 5.9, 1, 36, 0.5, 'Hitbox'),
        ...OFF(),
        U.ft('lunge', 'Step-in lunge', 7.87, 0, 20, 0.25, 'Movement'),
        ...TIME(0.52, 1.12, 22, 281)
      ]
    },
    'hammer:Rampage': {
      wid: 'hammer', shape: 'leapAoe', badge: 'Forward Slam', animNote: 'step-in ground smash',
      params: [
        U.ft('r', 'Slam circle radius', 7.87, 2, 24, 0.25, 'Hitbox'),
        U.ft('impactFwd', 'Impact center ahead', 5.25, 0, 16, 0.25, 'Hitbox'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        U.ft('dist', 'Step-in distance', 5.91, 0, 22, 0.25, 'Movement'),
        ...TIME(0.36, 0.88, 15, 206)
      ]
    },
    'hammer:Earthshaker': {
      wid: 'hammer', shape: 'leapAoe', badge: 'Jump Quake', animNote: 'jump stun slam',
      params: [
        U.ft('r', 'Quake circle radius', 13.78, 3, 28, 0.5, 'Hitbox'),
        ...OFF(),
        ...BAND(-0.5, 3.0),
        U.raw('vy', 'Jump upward speed', 7.5, 2, 15, 0.25, 'Movement', 'm/s'),
        ...TIME(0.50, 0.96, 20, 132)
      ]
    },
    'hammer:Whirlwind Smash': {
      wid: 'hammer', shape: 'sweep', badge: 'Wide Sweep', animNote: '200° knockback swing',
      params: [
        U.ft('reach', 'Hammer hitbox length', 6.73, 2, 20, 0.25, 'Hitbox'),
        U.deg('arc', 'Horizontal angle limit', 200, 30, 360, 2, 'Hitbox'),
        U.in('wideL', 'Extra width left', 0, 0, 48, 1, 'Hitbox'),
        U.in('wideR', 'Extra width right', 0, 0, 48, 1, 'Hitbox'),
        U.in('pad', 'Head thickness', 3.1, 1, 36, 0.5, 'Hitbox'),
        ...OFF(),
        U.ft('lunge', 'Step-in lunge', 2.62, 0, 16, 0.25, 'Movement'),
        U.raw('knock', 'Knockback force', 7, 0, 16, 0.25, 'Movement', ''),
        ...TIME(0.32, 0.90, 15, 190)
      ]
    },
    'hammer:Fault Line': {
      wid: 'hammer', shape: 'ruin', badge: '3-Blast Line', animNote: 'three ground shocks',
      params: [
        U.ft('f1', 'Blast 1 distance', 7.87, 1, 45, 0.5, 'Hitbox'),
        U.ft('r1', 'Blast 1 radius', 12.47, 2, 28, 0.25, 'Hitbox'),
        U.ft('f2', 'Blast 2 distance', 21.33, 2, 65, 0.5, 'Hitbox'),
        U.ft('r2', 'Blast 2 radius', 14.44, 2, 30, 0.25, 'Hitbox'),
        U.ft('f3', 'Blast 3 distance', 37.07, 4, 90, 0.5, 'Hitbox'),
        U.ft('r3', 'Blast 3 radius', 17.06, 2, 34, 0.25, 'Hitbox'),
        U.s('gap', 'Delay between blasts', 0.34, 0.1, 1.0, 0.02, 'Timing & damage'),
        ...TIME(0.40, 0.82, 22, 182)
      ]
    }
  };

  // Enrich EVERY melee skill with extra speed, feel, tracking, juice, and crowd-control knobs (avoiding duplicates!)
  const HEFT_DEF = { hatchet: [0.32, 0.2], sns: [0.34, 0.22], spear: [0.35, 0.24], gsword: [0.4, 0.26], gaxe: [0.45, 0.3], hammer: [0.55, 0.36] };
  for (const key in DEFS) {
    const D = DEFS[key], have = new Set(D.params.map(p => p.id)), hf = HEFT_DEF[D.wid] || [0.35, 0.24];
    const add = (p) => { if (!have.has(p.id)) { D.params.push(p); have.add(p.id); } };
    // Speed & Feel
    add(U.pct('speedMul', 'Overall skill speed', 100, 30, 300, 5, 'Speed & Feel'));
    add(U.rs('heft', 'Lock before next attack', hf[0], 0, 1.5, 0.02, 'Speed & Feel'));
    add(U.rs('heftSk', 'Lock before next skill', hf[1], 0, 1.5, 0.02, 'Speed & Feel'));
    add(U.pct('moveMul', 'Walk speed during skill', 0, 0, 150, 5, 'Speed & Feel'));
    add(U.pct('cancelPct', 'Roll out early (% of skill)', 100, 5, 100, 5, 'Speed & Feel'));
    add(U.tri('grit', 'Grit (cannot be interrupted)', 'def', 'Speed & Feel'));
    // Tracking & Juice
    add(U.deg('trackMax', 'Auto-aim max turn', 24, 0, 120, 2, 'Tracking & Juice'));
    add(U.raw('trackRate', 'Auto-aim turn speed', 1.5, 0, 8, 0.1, 'Tracking & Juice', 'rad/s'));
    add(U.rs('hitStop', 'Hit pause (bite freeze)', 0.07, 0, 0.25, 0.005, 'Tracking & Juice'));
    add(U.pct('shakeMul', 'Screen shake strength', 100, 0, 300, 10, 'Tracking & Juice'));
    add(U.raw('stamGain', 'Stamina on hit', 0, -40, 60, 1, 'Tracking & Juice', 'stam'));
    add(U.raw('healHit', 'Heal on hit', 0, 0, 200, 5, 'Tracking & Juice', 'hp'));
    // Crowd Control & Statuses
    add(U.raw('knock', 'Knockback push force', 0, 0, 20, 0.25, 'Crowd Control & Extras', ''));
    add(U.raw('knockUp', 'Launch up speed', 0, 0, 15, 0.25, 'Crowd Control & Extras', 'm/s'));
    add(U.tri('stagger', 'Stagger target', 'def', 'Crowd Control & Extras', [['def', 'Default'], ['on', 'Always'], ['off', 'Never']]));
    add(U.rs('stun', 'Add stun duration', 0, 0, 4, 0.1, 'Crowd Control & Extras'));
    add(U.tri('knockdown', 'Knock target down', 'def', 'Crowd Control & Extras', [['def', 'Default'], ['on', 'Always ON'], ['off', 'Always OFF']]));
    add(U.rs('root', 'Add root duration', 0, 0, 4, 0.1, 'Crowd Control & Extras'));
    add(U.pct('slowPct', 'Add slow strength', 0, 0, 90, 5, 'Crowd Control & Extras'));
    add(U.rs('slowDur', 'Add slow duration', 0, 0, 8, 0.25, 'Crowd Control & Extras'));
    add(U.pct('rendPct', 'Add armor break (rend)', 0, 0, 50, 5, 'Crowd Control & Extras'));
    add(U.rs('rendDur', 'Armor break duration', 0, 0, 12, 0.5, 'Crowd Control & Extras'));
    add(U.raw('bleedDps', 'Add bleed damage/s', 0, 0, 80, 2, 'Crowd Control & Extras', 'dps'));
    add(U.rs('bleedDur', 'Bleed duration', 0, 0, 12, 0.5, 'Crowd Control & Extras'));
    add(U.tri('unblockable', 'Ignore block', 'def', 'Crowd Control & Extras', [['def', 'Default'], ['on', 'Unblockable'], ['off', 'Blockable']]));
  }

  // Convert display unit -> engine meters (only for distances/thickness/speeds)
  const toM = (p, v) => (p.unit === 'ft' ? v / FT : p.unit === 'in' ? v / IN : p.unit === 'fps' ? v / FT : v);
  const defaults = (key) => {
    const D = DEFS[key], o = {};
    if (!D) return o;
    for (const p of D.params) o[p.id] = p.def;
    return o;
  };
  // Action-seconds <-> Real-seconds helpers (uses engine PACE + WEAPON_PACE + skill speedMul)
  const paceFactor = (wid, speedPct = 100) => {
    const wp = typeof WEAPON_PACE !== 'undefined' && WEAPON_PACE[wid] ? WEAPON_PACE[wid].ability : 1;
    const pa = typeof PACE !== 'undefined' ? PACE.ability : 1.2;
    return (wp * ((speedPct || 100) / 100)) / pa;
  };

  const T = {
    FT, IN, DEG, DEFS, MELEE_WEAPONS, defaults, toM, paceFactor,
    live: null, liveKey: null, off: false, show: false, showGhost: true, showPath: true, hideFx: false,
    active: null, // set transiently while ab.use runs
    _wrapped: false
  };

  // Active config in DISPLAY units (ft/in/deg/s/dmg) for a skill key, or null if untouched
  T.rawCfg = (key) => {
    if (T.off || !key || !DEFS[key]) return null;
    if (T.live && T.liveKey === key) return T.live;
    return (typeof SAVED_SKILLS !== 'undefined' && SAVED_SKILLS[key]) || null;
  };
  // Active value in ENGINE units (meters / rad / s / dmg)
  T.m = (cfg, key, id, fallback) => {
    const D = DEFS[key], p = D && D.params.find(x => x.id === id);
    if (!cfg || cfg[id] == null) return fallback != null ? fallback : (p ? toM(p, p.def) : 0);
    return p ? toM(p, cfg[id]) : cfg[id];
  };
  T.has = (cfg, id) => !!(cfg && cfg[id] != null);
  T.forAct = (a) => (T.off || !a ? null : (a._st || (a.sk && a.sk.key ? T.rawCfg(a.sk.key) : null) || null));
  T.keyOf = (a) => (a && (a._stKey || (a.sk && a.sk.key))) || null;

  // Shifts a point or center in fighter local frame (+fwd, +left, +up)
  const shiftLocal = (v, f, cfg, key, sgn = 1) => {
    if (!cfg) return v;
    const fw = T.m(cfg, key, 'offFwd', 0) * sgn, sd = T.m(cfg, key, 'offSide', 0) * sgn, up = T.m(cfg, key, 'offUp', 0) * sgn;
    if (!fw && !sd && !up) return v;
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw);
    v.x += s * fw + c * sd;
    v.z += c * fw - s * sd;
    v.y += up;
    return v;
  };
  T.shiftLocal = shiftLocal;

  // Returns { yLow, yHigh } in world meters relative to fighter ground pos.y
  T.band = (cfg, key, defLo = 0.1, defHi = 2.4) => ({
    lo: T.has(cfg, 'yLow') ? T.m(cfg, key, 'yLow', defLo) : defLo,
    hi: T.has(cfg, 'yHigh') ? T.m(cfg, key, 'yHigh', defHi) : defHi
  });

  // Patch live abSwing / abNova / ringHit / leapAct / jumpSlam / chargeAct / plantSword calls using SkillTune.active
  T.patchAct = (f, a, key, cfg) => {
    if (!a || !cfg) return a;
    a._st = cfg; a._stKey = key;
    if (a.anim === 'bey') { if (T.has(cfg, 'moveMul')) a.moveMul = cfg.moveMul / 100; if (T.has(cfg, 'grit') && cfg.grit !== 'def') a.grit = cfg.grit === 'on'; return a; } // (it reads its own times)
    if (T.has(cfg, 'speedMul') && a.kind === 'ability') {
      a.slow = (a.slow || (typeof slowOf === 'function' ? slowOf(f.wid, a.kind) : 1)) * (cfg.speedMul / 100);
      a._stSpeed = true;
      if (a.snds) for (const s of a.snds) if (s.hit != null && s.lead != null) s.at = Math.max(0, s.hit - s.lead / a.slow);
    }
    if (T.has(cfg, 'grit') && cfg.grit !== 'def') a.grit = cfg.grit === 'on';
    if (T.has(cfg, 'dur') && a.kind === 'ability') {
      const wantDur = cfg.dur;
      a.dur = wantDur;
    }
    if (T.has(cfg, 'moveMul')) { a.moveMul = cfg.moveMul / 100; a.planted = false; a.still = false; }
    if (T.has(cfg, 'cancelPct') && cfg.cancelPct < 100) a.cancelAt = a.dur * (cfg.cancelPct / 100);
    if (T.has(cfg, 'trackMax') || T.has(cfg, 'trackRate')) {
      const mx = T.has(cfg, 'trackMax') ? cfg.trackMax / DEG : null;
      const rt = T.has(cfg, 'trackRate') ? cfg.trackRate : null;
      if (mx === 0 || rt === 0) a.track = null;
      else {
        a.track = a.track || { to: a.dur, sum: 0, e: null };
        if (mx != null) a.track.max = mx;
        if (rt != null) a.track.rate = rt;
      }
    }
    if (a.dash) {
      if (T.has(cfg, 'dashFrom')) a.dash.from = cfg.dashFrom;
      if (T.has(cfg, 'dashTo')) a.dash.to = Math.max((a.dash.from || 0) + 0.05, cfg.dashTo);
      if (T.has(cfg, 'dist')) {
        a.dash.dist = T.m(cfg, key, 'dist');
        const span = Math.max(0.05, (a.dash.to || 0.4) - (a.dash.from || 0));
        a.dash.speed = a.dash.dist / span;
      } else if (T.has(cfg, 'lunge') && a.events.length) {
        a.dash.dist = T.m(cfg, key, 'lunge');
        a.dash.speed = a.dash.dist / Math.max(0.05, a.dash.to - a.dash.from);
      } else if (T.has(cfg, 'pushDist')) {
        a.dash.dist = T.m(cfg, key, 'pushDist');
        a.dash.speed = a.dash.dist / Math.max(0.05, a.dash.to - a.dash.from);
      } else if (T.has(cfg, 'dash1') && key === 'hatchet:Savage Leap') {
        a.dash.dist = T.m(cfg, key, 'dash1');
        a.dash.speed = a.dash.dist / Math.max(0.05, a.dash.to - a.dash.from);
      }
      if (T.has(cfg, 'dashTo') || T.has(cfg, 'dashFrom')) {
        a.dash.speed = a.dash.dist / Math.max(0.05, a.dash.to - a.dash.from);
      }
    }
    if (T.has(cfg, 'steer') && a.steer != null) a.steer = cfg.steer;
    if (a.sweeps && a.sweeps.length) {
      if (T.has(cfg, 'reach')) a.reach = T.m(cfg, key, 'reach');
      a.sweeps.forEach((sw, i) => {
        if (T.has(cfg, 'reach')) sw.reach = T.m(cfg, key, 'reach');
        if (i === 0 && T.has(cfg, 'arc')) sw.arc = cfg.arc;
        else if (i > 0 && T.has(cfg, 'arc2')) sw.arc = cfg.arc2;
        else if (T.has(cfg, 'arc') && !DEFS[key].params.some(p => p.id === 'arc2')) sw.arc = cfg.arc;
        if (i === 0 && T.has(cfg, 'dmg')) sw.dmg = cfg.dmg;
        else if (i === 1 && T.has(cfg, 'dmg2')) sw.dmg = cfg.dmg2;
        else if (T.has(cfg, 'dmg') && !DEFS[key].params.some(p => p.id === 'dmg2')) sw.dmg = cfg.dmg;
        if (T.has(cfg, 'knock') && sw.opts) sw.opts.knock = cfg.knock;
      });
    }
    if (T.has(cfg, 'wideL') || T.has(cfg, 'wideR')) {
      const base = a.wide || [0, 0];
      a.wide = [
        T.has(cfg, 'wideL') ? T.m(cfg, key, 'wideL') : base[0],
        T.has(cfg, 'wideR') ? T.m(cfg, key, 'wideR') : base[1]
      ];
    }
    // Timing of hits / events
    if (a.events && a.events.length) {
      if (key === 'spear:Rending Flurry') {
        const h0 = T.has(cfg, 'hitAt') ? cfg.hitAt : 0.18;
        const gp = T.has(cfg, 'gap') ? cfg.gap : 0.17;
        a.events.forEach((e, i) => { e.at = h0 + i * gp; });
        if (!T.has(cfg, 'dur')) a.dur = h0 + a.events.length * gp + 0.26;
      } else if (key === 'hatchet:Whirling Fury') {
        const h0 = T.has(cfg, 'hitAt') ? cfg.hitAt : 0.16;
        const gp = T.has(cfg, 'gap') ? cfg.gap : 0.20;
        a.events.forEach((e, i) => { e.at = h0 + i * gp; if (a.sweeps && a.sweeps[i]) { a.sweeps[i].at = e.at; } });
        if (!T.has(cfg, 'dur')) a.dur = h0 + (a.events.length - 1) * gp + 0.22;
      } else if (key === 'gaxe:Twin Spin') {
        const h0 = T.has(cfg, 'hitAt') ? cfg.hitAt : 0.24;
        const gp = T.has(cfg, 'gap') ? cfg.gap : 0.22;
        a.events.forEach((e, i) => { e.at = h0 + i * gp; });
        if (!T.has(cfg, 'dur')) a.dur = h0 + (a.events.length - 1) * gp + 0.22;
      } else if (key === 'hatchet:Savage Leap') {
        if (T.has(cfg, 'hitAt')) { a.events[0].at = cfg.hitAt; if (a.sweeps && a.sweeps[0]) a.sweeps[0].at = cfg.hitAt; }
        if (T.has(cfg, 'hit2') && a.events[1]) { a.events[1].at = cfg.hit2; if (a.sweeps && a.sweeps[1]) a.sweeps[1].at = cfg.hit2; }
      } else if (key === 'gsword:Driving Cuts') {
        if (T.has(cfg, 'hitAt') && a.events[0]) { a.events[0].at = cfg.hitAt; if (a.sweeps && a.sweeps[0]) a.sweeps[0].at = cfg.hitAt; }
        if (T.has(cfg, 'hit2') && a.events[1]) { a.events[1].at = cfg.hit2; if (a.sweeps && a.sweeps[1]) a.sweeps[1].at = cfg.hit2; }
        if (T.has(cfg, 'hit3') && a.events[2]) { a.events[2].at = cfg.hit3; if (a.sweeps && a.sweeps[2]) a.sweeps[2].at = cfg.hit3; }
      } else if (key === 'gsword:Impale') {
        if (T.has(cfg, 'hitAt') && a.events[0]) { a.events[0].at = cfg.hitAt; if (a.sweeps && a.sweeps[0]) a.sweeps[0].at = cfg.hitAt; }
        if (T.has(cfg, 'hit2') && a.events[1]) { a.events[1].at = cfg.hit2; if (a.sweeps && a.sweeps[1]) a.sweeps[1].at = cfg.hit2; }
      } else if (key === 'gsword:Earthroar') {
        if (T.has(cfg, 'stabAt') && a.events[0]) a.events[0].at = cfg.stabAt;
        if (T.has(cfg, 'hitAt') && a.events[1]) a.events[1].at = cfg.hitAt;
      } else if (key === 'gsword:Steadfast Guard') {
        if (T.has(cfg, 'brace')) {
          a.dur = cfg.brace;
          if (a.events[0]) a.events[0].at = Math.max(0.08, cfg.brace - 0.08);
        }
      } else if (a.events.length === 1 && T.has(cfg, 'hitAt')) {
        a.events[0].at = cfg.hitAt;
        if (a.sweeps && a.sweeps[0]) a.sweeps[0].at = cfg.hitAt;
      }
      if (a.sweeps && a.sweeps.length && typeof swingSeg === 'function') {
        a.events.forEach((e, i) => {
          const sw = a.sweeps[i]; if (!sw) return;
          const g = swingSeg(a, e.at - 0.0005);
          sw.at = g.at; sw.off = e.at - g.at;
        });
      }
    }
    return a;
  };

  // Wrap every melee skill in SK once all scripts are loaded
  T.init = () => {
    if (T._wrapped || typeof SK === 'undefined') return;
    T._wrapped = true;
    for (const key in DEFS) {
      const ab = SK[key];
      if (!ab || ab._stOrigUse) continue;
      ab._stOrigUse = ab.use;
      ab._stOrigCd = ab.cd;
      ab.use = function (f) {
        const cfg = T.rawCfg(key);
        if (!cfg) return ab._stOrigUse.call(this, f);
        // Apply cooldown override immediately
        ab.cd = T.has(cfg, 'cd') ? cfg.cd : ab._stOrigCd;
        const prev = T.active, prevKey = T.activeKey;
        T.active = cfg; T.activeKey = key;
        const prevAct = f.act;
        let ok = false;
        try {
          ok = ab._stOrigUse.call(this, f);
          if (f.act && f.act !== prevAct) T.patchAct(f, f.act, key, cfg);
          // Parting Throw / Blight Throw initial jump vy
          if ((key === 'hatchet:Parting Throw' || key === 'hatchet:Blight Throw') && T.has(cfg, 'vy') && f.vy > 0) f.vy = cfg.vy;
          // Savage Leap 2nd dash
          if (key === 'hatchet:Savage Leap' && f.act && f.act.then && T.has(cfg, 'dash2')) {
            const origThen = f.act.then.fn;
            f.act.then.fn = () => {
              origThen();
              if (f.act && f.act.dash) {
                f.act.dash.dist = T.m(cfg, key, 'dash2');
                f.act.dash.speed = f.act.dash.dist / Math.max(0.05, f.act.dash.to - f.act.dash.from);
              }
            };
          }
        } finally {
          T.active = prev; T.activeKey = prevKey;
        }
        return ok;
      };
    }
    // Keep ab.cd synced for any saved skill right away
    T.syncCds();
  };

  T.patchDamage = (src, tgt, o) => {
    const a = src && src.act, cfg = T.forAct(a) || (typeof G !== 'undefined' && G.curSkill && G.curSkill.key ? T.rawCfg(G.curSkill.key) : null);
    if (!cfg) return o;
    const n = Object.assign({}, o);
    if (T.has(cfg, 'knock')) n.knock = cfg.knock;
    if (T.has(cfg, 'knockUp') && cfg.knockUp > 0) n.knockUp = cfg.knockUp;
    if (cfg.stagger === 'on') n.stagger = true; else if (cfg.stagger === 'off') n.stagger = false;
    if (T.has(cfg, 'stun') && cfg.stun > 0) n.stun = cfg.stun;
    if (cfg.knockdown === 'on') n.knockdown = true; else if (cfg.knockdown === 'off') n.knockdown = false;
    if (T.has(cfg, 'root') && cfg.root > 0) n.root = cfg.root;
    if (T.has(cfg, 'slowPct') && cfg.slowPct > 0) n.slow = { mul: Math.max(0.05, 1 - cfg.slowPct / 100), t: cfg.slowDur > 0 ? cfg.slowDur : 2 };
    if (T.has(cfg, 'rendPct') && cfg.rendPct > 0) { n.rend = cfg.rendDur > 0 ? cfg.rendDur : 5; n.rendBy = cfg.rendPct; }
    if (T.has(cfg, 'bleedDps') && cfg.bleedDps > 0) n.bleed = { dps: cfg.bleedDps, t: cfg.bleedDur > 0 ? cfg.bleedDur : 4 };
    if (cfg.unblockable === 'on') n.unblockable = true; else if (cfg.unblockable === 'off') n.unblockable = false;
    if (tgt && tgt !== src && src.alive && !o.quiet) {
      if (T.has(cfg, 'stamGain') && cfg.stamGain) src.stamina = clamp(src.stamina + cfg.stamGain, 0, 100);
      if (T.has(cfg, 'healHit') && cfg.healHit > 0 && typeof G !== 'undefined' && G.heal) G.heal(src, src, cfg.healHit);
    }
    return n;
  };

  T.syncCds = () => {
    if (typeof SK === 'undefined') return;
    for (const key in DEFS) {
      const ab = SK[key];
      if (!ab || !ab._stOrigCd) continue;
      const cfg = T.rawCfg(key);
      ab.cd = cfg && T.has(cfg, 'cd') ? cfg.cd : ab._stOrigCd;
    }
  };

  // =====================================================================
  // 3D HITBOX & MOVEMENT VISUALIZER (used only in dev/skills.html)
  // =====================================================================
  const V = { grp: null, geo: null, lastHit: null };
  const clr = (g) => { while (g.children.length) { const c = g.children.pop(); if (c.geometry && !c.userData.keepGeo) c.geometry.dispose(); if (c.material && !c.userData.keepMat) c.material.dispose(); } };
  const mkMat = (col, op, wire = false, depth = true) => new THREE.MeshBasicMaterial({ color: col, transparent: op < 1, opacity: op, wireframe: wire, side: THREE.DoubleSide, depthWrite: false, depthTest: depth });
  const cylAt = (g, x, y0, y1, z, r, col, op, wire = false) => {
    const h = Math.max(0.04, y1 - y0);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 36, 1, wire), mkMat(col, op, wire, true));
    m.position.set(x, (y0 + y1) * 0.5, z); m.renderOrder = 6; g.add(m);
    if (!wire) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.01, r - 0.04), r + 0.04, 48), mkMat(col, Math.min(1, op * 2.4), false, true));
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, y0 + 0.04, z); ring.renderOrder = 7; g.add(ring);
    }
  };
  const wedgeAt = (g, ox, y0, y1, oz, yaw, r, arcDeg, col, op, isGhost = false) => {
    const arc = Math.min(360, Math.max(2, arcDeg)) * Math.PI / 180, seg = Math.max(12, Math.ceil(arc / 0.09));
    const h = Math.max(0.04, y1 - y0);
    const shape = new THREE.Shape();
    if (arc >= Math.PI * 1.99) { shape.absarc(0, 0, r, 0, Math.PI * 2, false); }
    else {
      shape.moveTo(0, 0);
      for (let i = 0; i <= seg; i++) { const a = -arc * 0.5 + arc * (i / seg); shape.lineTo(Math.sin(a) * r, Math.cos(a) * r); }
      shape.lineTo(0, 0);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
    geo.rotateX(Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i); pos.setXYZ(i, px, -py, pz); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mkMat(col, op, isGhost, true));
    m.position.set(ox, y0, oz); m.rotation.y = yaw; m.renderOrder = 6; g.add(m);
    // crisp edge ring on floor
    const rim = new THREE.BufferGeometry(), pts = [];
    if (arc < Math.PI * 1.99) pts.push(new V3(0, 0.05, 0));
    for (let i = 0; i <= seg; i++) { const a = -arc * 0.5 + arc * (i / seg); pts.push(new V3(Math.sin(a) * r, 0.05, Math.cos(a) * r)); }
    if (arc < Math.PI * 1.99) pts.push(new V3(0, 0.05, 0));
    rim.setFromPoints(pts);
    const l = new THREE.Line(rim, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: Math.min(1, isGhost ? 0.45 : 0.95) }));
    l.position.set(ox, y0, oz); l.rotation.y = yaw; l.renderOrder = 8; g.add(l);
  };
  const boxAt = (g, ox, y0, oz, yaw, len, halfW, h, col, op, isGhost = false) => {
    const geo = new THREE.BoxGeometry(halfW * 2, Math.max(0.05, h), len);
    geo.translate(0, Math.max(0.05, h) * 0.5, len * 0.5);
    const m = new THREE.Mesh(geo, mkMat(col, op, isGhost, true));
    m.position.set(ox, y0, oz); m.rotation.y = yaw; m.renderOrder = 6; g.add(m);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: isGhost ? 0.4 : 0.95 }));
    edges.position.set(ox, y0, oz); edges.rotation.y = yaw; edges.renderOrder = 8; g.add(edges);
  };
  const tubeSeg = (g, a, b, r, col, op, isGhost = false) => {
    const d = b.clone().sub(a), len = Math.max(0.01, d.length());
    const geo = new THREE.CapsuleGeometry(Math.max(0.02, r), len, 6, 14);
    const m = new THREE.Mesh(geo, mkMat(col, op, isGhost, true));
    m.position.copy(a).lerp(b, 0.5);
    m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    m.renderOrder = 9; g.add(m);
  };
  const arrowLine = (g, pts, col, op = 0.9) => {
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: op }));
    l.renderOrder = 8; g.add(l);
  };
  // Draw swept blade fan from strikePose across u = 0..1 (plus live capsule at current animation progress)
  const drawSweepFan = (g, f, key, cfg, swName, basePos, yaw, isGhost = false) => {
    const col = isGhost ? 0x9aa4b2 : 0xff5a4a, rimCol = isGhost ? 0x9aa4b2 : 0xffd25a;
    const reach = T.m(cfg, key, 'reach', MELEE[DEFS[key].wid].reach);
    const pad = T.m(cfg, key, 'pad', (swName === 'sweep' || swName === 'sweep2' || swName === 'slash' || swName === 'slash2') ? 0.08 : 0.15);
    const wideL = T.m(cfg, key, 'wideL', 0), wideR = T.m(cfg, key, 'wideR', 0);
    const oFwd = T.m(cfg, key, 'offFwd', 0), oSide = T.m(cfg, key, 'offSide', 0), oUp = T.m(cfg, key, 'offUp', 0);
    const arcDeg = (swName === 'sweep' && key === 'gsword:Impale' && T.has(cfg, 'arc2')) ? cfg.arc2 : T.has(cfg, 'arc') ? cfg.arc : (DEFS[key].params.find(p => p.id === 'arc') || {}).def || 120;
    const sn = Math.sin(yaw), cs = Math.cos(yaw), sx = sn * oFwd + cs * oSide, sz = cs * oFwd - sn * oSide;
    const N = 26, pa = [], pb = [], sp = [0, 0, 0, 0, 0, 0, 0, 0];
    const verts = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = new V3(), b = new V3();
      strikePose(swName, i / N, sp); slopeTilt(sp, f, reach);
      bladeLine(sp, basePos.x + sx, basePos.y + oUp, basePos.z + sz, yaw, reach, a, b);
      pa.push(a); pb.push(b);
      verts.push(a.x, a.y, a.z, b.x, b.y, b.z);
      if (i > 0) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const fan = new THREE.Mesh(geo, mkMat(col, isGhost ? 0.14 : 0.28, isGhost, true));
    fan.renderOrder = 6; g.add(fan);
    arrowLine(g, pb, rimCol, isGhost ? 0.35 : 0.95);
    arrowLine(g, pa, rimCol, isGhost ? 0.25 : 0.55);
    // Live blade capsule right now (if frozen/scrubbed inside swing window, or mid-swing u = 0.5 otherwise)
    let u = 0.5;
    if (f._sw && f._sw.name === swName) {
      const [s0, s1] = swingWindow(f._sw.at, f._sw.cut);
      u = clamp((f._sw.t - s0) / Math.max(0.01, s1 - s0), 0, 1);
    }
    const a0 = new V3(), b0 = new V3();
    strikePose(swName, u, sp); slopeTilt(sp, f, reach);
    bladeLine(sp, basePos.x + sx, basePos.y + oUp, basePos.z + sz, yaw, reach, a0, b0);
    if (!isGhost) {
      tubeSeg(g, a0, b0, pad, 0xffd25a, 0.38, false);
      // Extra side tolerance lines (left/right `wide`)
      if (wideL > 0.01 || wideR > 0.01) {
        const right = new V3(-cs, 0, sn);
        if (wideL > 0.01) { const al = a0.clone().addScaledVector(right, -wideL), bl = b0.clone().addScaledVector(right, -wideL); arrowLine(g, [al, bl], 0x38bdf8, 0.95); }
        if (wideR > 0.01) { const ar = a0.clone().addScaledVector(right, wideR), br = b0.clone().addScaledVector(right, wideR); arrowLine(g, [ar, br], 0xf472b6, 0.95); }
      }
      // Faint ground arc showing allowed horizontal cone angle
      wedgeAt(g, basePos.x + sx, basePos.y + 0.02, basePos.y + 0.06, basePos.z + sz, yaw, reach, arcDeg, 0xffd25a, 0.07, false);
    }
    return { pa, pb, a0, b0, pad, wideL, wideR, arcDeg, reach, sx, sz, oUp };
  };

  // Floor 1-ft / 5-ft distance rings around fighter origin (always feet!)
  T.drawGrid = (g, origin, yaw) => {
    for (let ft = 5; ft <= 40; ft += 5) {
      const r = ft / FT, major = ft % 10 === 0;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - (major ? 0.03 : 0.015), r + (major ? 0.03 : 0.015), 72), mkMat(major ? 0xe8c66a : 0x64748b, major ? 0.42 : 0.22, false, true));
      ring.rotation.x = -Math.PI / 2; ring.position.set(origin.x, origin.y + 0.02, origin.z); ring.renderOrder = 3; g.add(ring);
    }
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    for (let ft = 1; ft <= 40; ft++) {
      const d = ft / FT, w = ft % 5 === 0 ? 0.35 : 0.14;
      const pts = [new V3(origin.x + sn * d - cs * w, origin.y + 0.025, origin.z + cs * d + sn * w), new V3(origin.x + sn * d + cs * w, origin.y + 0.025, origin.z + cs * d - sn * w)];
      arrowLine(g, pts, ft % 5 === 0 ? 0xe8c66a : 0x94a3b8, ft % 5 === 0 ? 0.55 : 0.25);
    }
    arrowLine(g, [new V3(origin.x, origin.y + 0.025, origin.z), new V3(origin.x + sn * (40 / FT), origin.y + 0.025, origin.z + cs * (40 / FT))], 0xe8c66a, 0.45);
  };

  // Draws live 3D hitbox (+ optional original ghost + movement path + hit check vs dummy)
  T.renderOverlay = (sceneRef, f, dummy, key, basePos, baseYaw, opts = {}) => {
    if (!V.grp || V.grp.parent !== sceneRef) { V.grp = new THREE.Group(); V.grp.name = 'SkillTuneOverlay'; sceneRef.add(V.grp); }
    clr(V.grp);
    if (!T.show || !key || !DEFS[key] || !f) { V.lastHit = null; return null; }
    const g = V.grp, D = DEFS[key], cfg = opts.cfg || T.rawCfg(key) || defaults(key), defCfg = defaults(key);
    const origin = basePos.clone(), yaw = baseYaw;
    if (opts.grid !== false) T.drawGrid(g, origin, yaw);

    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    const shift = (c) => {
      const fw = T.m(c, key, 'offFwd', 0), sd = T.m(c, key, 'offSide', 0), up = T.m(c, key, 'offUp', 0);
      return { x: origin.x + sn * fw + cs * sd, y: origin.y + up, z: origin.z + cs * fw - sn * sd, fw, sd, up };
    };
    const drawShape = (c, isGhost) => {
      const col = isGhost ? 0x94a3b8 : 0xff5a4a, acc = isGhost ? 0x94a3b8 : 0xffd25a, op = isGhost ? 0.10 : 0.22;
      const o = shift(c), bd = T.band(c, key, 0.1, 2.4), y0 = o.y + bd.lo, y1 = o.y + bd.hi;
      if (D.shape === 'circle') {
        const r = T.m(c, key, 'r');
        cylAt(g, o.x, y0, y1, o.z, r, col, op, isGhost);
        if (!isGhost && key === 'spear:Low Spin') { const sf = Math.min(T.m(c, key, 'stabFar'), dummy ? Math.max(1, d2(origin, dummy.pos)) : 9); cylAt(g, origin.x + sn * sf, origin.y, origin.y + 1.2, origin.z + cs * sf, T.m(c, key, 'stabR'), 0xffd25a, 0.24, false); }
        if (!isGhost && T.has(c, 'pullR')) cylAt(g, o.x, y0, y0 + 0.18, o.z, T.m(c, key, 'pullR'), 0x38bdf8, 0.2, false);
        if (!isGhost && key === 'gsword:Reaping Dash') {
          const dist = T.m(c, key, 'dist');
          const ex = origin.x + sn * dist, ez = origin.z + cs * dist;
          if (opts.path !== false) { arrowLine(g, [new V3(origin.x, origin.y + 0.08, origin.z), new V3(ex, origin.y + 0.08, ez)], 0x38bdf8, 0.9); cylAt(g, ex, y0, y1, ez, r, 0x38bdf8, 0.10, true); }
        }
        return { kind: 'circle', cx: o.x, cz: o.z, r, y0, y1 };
      }
      if (D.shape === 'cone') {
        const r = T.m(c, key, 'range'), arc = c.arc ?? 60, three = key === 'spear:Rending Flurry', fx = three && !isGhost ? f.pos.x + o.x - origin.x : o.x, fz = three && !isGhost ? f.pos.z + o.z - origin.z : o.z;
        wedgeAt(g, fx, y0, y1, fz, yaw, r, arc, col, op, isGhost); // (live: it goes with you, every stab hits from where you are then)
        if (three && !isGhost) for (let i = 1; i <= 3; i++) { const st = T.m(c, key, 'step') * i; wedgeAt(g, o.x + sn * st, origin.y + 0.02, origin.y + 0.08, o.z + cs * st, yaw, r, arc, [0xffd25a, 0xff8c42, 0xff4030][i - 1], 0.05, true); }
        if (!isGhost && opts.path !== false && T.has(c, 'step')) {
          const step = T.m(c, key, 'step') * 3;
          arrowLine(g, [new V3(origin.x, origin.y + 0.08, origin.z), new V3(origin.x + sn * step, origin.y + 0.08, origin.z + cs * step)], 0x38bdf8, 0.9);
        }
        if (!isGhost && opts.path !== false && T.has(c, 'lunge')) {
          const l = T.m(c, key, 'lunge');
          arrowLine(g, [new V3(origin.x, origin.y + 0.08, origin.z), new V3(origin.x + sn * l, origin.y + 0.08, origin.z + cs * l)], 0x38bdf8, 0.9);
        }
        return { kind: 'cone', cx: fx, cz: fz, r, arc, y0, y1 };
      }
      if (D.shape === 'box') {
        const far = T.m(c, key, 'far'), hw = T.m(c, key, 'halfW'), hi = T.m(c, key, 'high');
        boxAt(g, o.x, o.y, o.z, yaw, far, hw, hi, col, op, isGhost);
        if (!isGhost) {
          const back = T.m(c, key, 'back', 2), near = T.m(c, key, 'near', 1.6);
          // Pull-direction chevrons toward the caster
          for (let i = 1; i <= 3; i++) {
            const d = far * (i / 4), x = o.x + sn * d, z = o.z + cs * d, s = Math.max(0.5, d - back);
            arrowLine(g, [new V3(x, o.y + 0.14, z), new V3(o.x + sn * s, o.y + 0.14, o.z + cs * s)], 0x38bdf8, 0.95);
          }
          const st = new THREE.Mesh(new THREE.RingGeometry(near - 0.04, near + 0.04, 32, 1, -0.7, 1.4), mkMat(0x4ade80, 0.7, false, true));
          st.rotation.x = -Math.PI / 2; st.rotation.z = -yaw + Math.PI / 2; st.position.set(o.x, o.y + 0.06, o.z); g.add(st);
        }
        return { kind: 'box', ox: o.x, oz: o.z, y0: o.y, y1: o.y + hi, far, hw };
      }
      if (D.shape === 'dashHit') {
        const r = T.m(c, key, 'hitR'), arc = c.hitArc ?? 90, dist = T.m(c, key, 'dist', 0);
        // Active hitbox shown both at live fighter position AND at end of dash
        const fo = shift({ ...c });
        const fx = f.pos.x + (o.x - origin.x), fz = f.pos.z + (o.z - origin.z), fy = f.pos.y + o.up;
        wedgeAt(g, fx, fy + bd.lo, fy + bd.hi, fz, yaw, r, arc, col, op, isGhost);
        if (!isGhost && opts.path !== false) {
          const pts = [];
          const leapH = T.has(c, 'leapH') ? T.m(c, key, 'leapH') : T.has(c, 'vy') ? (c.vy * c.vy) / (2 * 19.6) : 0;
          for (let i = 0; i <= 24; i++) {
            const u = i / 24, px = origin.x + sn * dist * u, pz = origin.z + cs * dist * u;
            const py = origin.y + Math.max(0.06, leapH * Math.sin(Math.PI * u));
            pts.push(new V3(px, py, pz));
          }
          arrowLine(g, pts, 0x38bdf8, 0.95);
          wedgeAt(g, origin.x + sn * dist + (o.x - origin.x), origin.y + bd.lo, origin.y + bd.hi, origin.z + cs * dist + (o.z - origin.z), yaw, r, arc, 0x38bdf8, 0.08, true);
          if (key === 'gaxe:Lunging Cleave') {
            drawSweepFan(g, f, key, c, 'haul', new V3(origin.x + sn * dist, origin.y, origin.z + cs * dist), yaw, isGhost);
          }
        }
        return { kind: 'cone', cx: fx, cz: fz, r, arc, y0: fy + bd.lo, y1: fy + bd.hi, endX: origin.x + sn * dist, endZ: origin.z + cs * dist };
      }
      if (D.shape === 'leapAoe') {
        const r = T.m(c, key, 'r'), dist = T.m(c, key, 'dist', 0), imp = T.has(c, 'impactFwd') ? T.m(c, key, 'impactFwd') : 0;
        const cx = origin.x + sn * (dist + imp) + (o.x - origin.x), cz = origin.z + cs * (dist + imp) + (o.z - origin.z);
        cylAt(g, cx, y0, y1, cz, r, col, op, isGhost);
        if (!isGhost && opts.path !== false && dist > 0.1) {
          const h = T.has(c, 'vy') ? (c.vy * c.vy) / (2 * 19.6) : 0.4, pts = [];
          for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(new V3(origin.x + sn * dist * u, origin.y + Math.max(0.06, h * Math.sin(Math.PI * u)), origin.z + cs * dist * u)); }
          arrowLine(g, pts, 0x38bdf8, 0.95);
        }
        return { kind: 'circle', cx, cz, r, y0, y1 };
      }
      if (D.shape === 'ruin') {
        const cols = isGhost ? [0x94a3b8, 0x94a3b8, 0x94a3b8] : [0xffd25a, 0xff8c42, 0xff4030];
        const list = [1, 2, 3].map(i => ({ far: T.m(c, key, 'f' + i), r: T.m(c, key, 'r' + i) }));
        list.forEach((b, i) => {
          const bx = origin.x + sn * b.far, bz = origin.z + cs * b.far;
          cylAt(g, bx, origin.y + 0.03, origin.y + 2.2, bz, b.r, cols[i], isGhost ? 0.08 : 0.18, isGhost);
        });
        if (!isGhost) arrowLine(g, [new V3(origin.x, origin.y + 0.1, origin.z), new V3(origin.x + sn * list[2].far, origin.y + 0.1, origin.z + cs * list[2].far)], 0xffd25a, 0.7);
        return { kind: 'ruin', list: list.map(b => ({ cx: origin.x + sn * b.far, cz: origin.z + cs * b.far, r: b.r })) };
      }
      if (D.shape === 'proj') {
        const rad = T.m(c, key, 'radius', 0.35), spd = T.m(c, key, 'speed', 30), grav = c.gravity ?? 3, life = c.life ?? 1.0;
        const hop = T.has(c, 'dist') ? (key === 'hatchet:Parting Throw' ? -T.m(c, key, 'dist') : T.m(c, key, 'dist')) : 0;
        const start = new V3(origin.x + sn * hop, origin.y + 1.45, origin.z + cs * hop);
        const pts = []; let groundAt = null;
        for (let i = 0; i <= 40; i++) {
          const t = life * (i / 40), py = start.y - 0.5 * grav * t * t;
          const p = new V3(start.x + sn * spd * t, Math.max(origin.y + 0.05, py), start.z + cs * spd * t);
          pts.push(p);
          if (py <= origin.y + 0.05 && !groundAt) groundAt = p.clone();
          if (py <= origin.y + 0.05) break;
        }
        arrowLine(g, pts, isGhost ? 0x94a3b8 : 0xffd25a, isGhost ? 0.4 : 0.95);
        for (let i = 1; i < pts.length; i += 6) {
          const sp = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 8), mkMat(col, isGhost ? 0.12 : 0.25, isGhost, true));
          sp.position.copy(pts[i]); sp.renderOrder = 6; g.add(sp);
        }
        if (groundAt && !isGhost) cylAt(g, groundAt.x, origin.y + 0.02, origin.y + 0.25, groundAt.z, Math.max(0.25, rad), 0xff5a4a, 0.35, false);
        if (!isGhost && hop && opts.path !== false) arrowLine(g, [new V3(origin.x, origin.y + 0.1, origin.z), new V3(origin.x + sn * hop, origin.y + 0.1, origin.z + cs * hop)], 0x38bdf8, 0.95);
        return { kind: 'proj', pts, rad };
      }
      if (D.shape === 'gravBall') {
        const r = T.m(c, key, 'r', 3.5), far = T.m(c, key, 'far', 16), low = T.m(c, key, 'low', 1.5);
        const cx = origin.x + sn * Math.min(far, dummy ? Math.max(2, d2(origin, dummy.pos)) : 8), cz = origin.z + cs * Math.min(far, dummy ? Math.max(2, d2(origin, dummy.pos)) : 8), cy = origin.y + low;
        const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mkMat(col, isGhost ? 0.08 : 0.18, isGhost, true));
        ball.position.set(cx, cy, cz); ball.renderOrder = 6; g.add(ball);
        if (!isGhost) {
          const maxB = new THREE.Mesh(new THREE.RingGeometry(far - 0.06, far + 0.06, 48, 1, -0.3, 0.6), mkMat(0x38bdf8, 0.7, false, true));
          maxB.rotation.x = -Math.PI / 2; maxB.rotation.z = -yaw + Math.PI / 2; maxB.position.set(origin.x, origin.y + 0.05, origin.z); g.add(maxB);
          arrowLine(g, [new V3(origin.x, origin.y + 1.0, origin.z), new V3(cx, cy, cz)], 0xffd25a, 0.9);
        }
        return { kind: 'sphere', cx, cy, cz, r };
      }
      if (D.shape === 'sweep') {
        const animMap = { 'sns:Rising Edge': 'rise1', 'hatchet:Savage Leap': 'mill', 'hatchet:Whirling Fury': 'slash', 'gsword:Driving Cuts': 'sweep', 'gsword:Upward Rend': 'upper', 'gsword:Impale': 'lungeswipe', 'hammer:Sunder': 'sweep', 'hammer:Gavel Fall': 'chop', 'hammer:Whirlwind Smash': 'sweep' };
        const an = animMap[key] || 'sweep';
        const swNames = an === 'lungeswipe' ? ['poke', 'sweep'] : [an];
        const parts = swNames.map(s => drawSweepFan(g, f, key, c, s, f.pos, yaw, isGhost));
        if (!isGhost && opts.path !== false) {
          const move = T.has(c, 'lunge') ? T.m(c, key, 'lunge') : T.has(c, 'dist') ? T.m(c, key, 'dist') : T.has(c, 'pushDist') ? T.m(c, key, 'pushDist') : T.has(c, 'dash1') ? T.m(c, key, 'dash1') + T.m(c, key, 'dash2', 0) : 0;
          if (move > 0.1) arrowLine(g, [new V3(origin.x, origin.y + 0.08, origin.z), new V3(origin.x + sn * move, origin.y + 0.08, origin.z + cs * move)], 0x38bdf8, 0.95);
        }
        return { kind: 'sweep', parts };
      }
      return null;
    };

    if (T.showGhost) drawShape(defCfg, true);
    const liveInfo = drawShape(cfg, false);

    // Hit check against target dummy
    let report = null;
    if (dummy && dummy.alive && liveInfo) {
      const cap = G.capsule(dummy), dist = d2(origin, dummy.pos);
      let hit = false, margin = -99, note = '';
      if (liveInfo.kind === 'circle') {
        const d = Math.hypot(cap.x - liveInfo.cx, cap.z - liveInfo.cz);
        margin = liveInfo.r + cap.r - d;
        hit = margin >= 0 && cap.y1 >= liveInfo.y0 && cap.y0 <= liveInfo.y1;
      } else if (liveInfo.kind === 'cone') {
        const dx = cap.x - liveInfo.cx, dz = cap.z - liveInfo.cz, d = Math.hypot(dx, dz);
        const half = liveInfo.arc * Math.PI / 360 + Math.asin(Math.min(1, cap.r / Math.max(0.01, d)));
        const angOk = d < 0.8 || Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) <= half;
        margin = liveInfo.r + cap.r - d;
        hit = margin >= 0 && angOk && (cap.my1 ?? cap.y1) >= liveInfo.y0 && cap.y0 <= liveInfo.y1;
        if (margin >= 0 && !angOk) note = 'out of angle';
        if (liveInfo.endX != null && !hit) {
          const dx2 = cap.x - liveInfo.endX, dz2 = cap.z - liveInfo.endZ, d2_ = Math.hypot(dx2, dz2);
          const half2 = liveInfo.arc * Math.PI / 360 + Math.asin(Math.min(1, cap.r / Math.max(0.01, d2_)));
          const angOk2 = d2_ < 0.8 || Math.abs(wrapAngle(Math.atan2(dx2, dz2) - yaw)) <= half2;
          const m2 = liveInfo.r + cap.r - d2_;
          if (m2 >= 0 && angOk2) { hit = true; margin = m2; note = 'hits on leap'; }
          else margin = Math.max(margin, m2);
        }
      } else if (liveInfo.kind === 'box') {
        const rx = cap.x - liveInfo.ox, rz = cap.z - liveInfo.oz;
        const along = rx * sn + rz * cs, side = Math.abs(rx * cs - rz * sn);
        const dLen = liveInfo.far + cap.r - along, dSide = liveInfo.hw + cap.r - side;
        margin = Math.min(dLen, dSide);
        hit = along >= -0.2 && dLen >= 0 && dSide >= 0 && (dummy.pos.y - groundH(dummy.pos.x, dummy.pos.z)) <= (liveInfo.y1 - liveInfo.y0);
      } else if (liveInfo.kind === 'ruin') {
        let best = -99;
        for (const b of liveInfo.list) best = Math.max(best, b.r + cap.r - Math.hypot(cap.x - b.cx, cap.z - b.cz));
        margin = best; hit = best >= 0;
      } else if (liveInfo.kind === 'sphere') {
        const dc = dummy.chest().distanceTo(new V3(liveInfo.cx, liveInfo.cy, liveInfo.cz));
        margin = liveInfo.r + cap.r - dc; hit = margin >= 0;
      } else if (liveInfo.kind === 'proj') {
        let best = -99;
        for (let i = 1; i < liveInfo.pts.length; i++) {
          const hitSeg = G.segCapsule(liveInfo.pts[i - 1], liveInfo.pts[i], cap, liveInfo.rad);
          if (hitSeg) { best = liveInfo.rad; break; }
          const dd = Math.hypot(liveInfo.pts[i].x - cap.x, liveInfo.pts[i].z - cap.z) - cap.r - liveInfo.rad;
          best = Math.max(best, -dd);
        }
        margin = best; hit = best >= 0;
      } else if (liveInfo.kind === 'sweep') {
        let best = 99, tmp = new V3();
        for (const part of liveInfo.parts) {
          for (let i = 0; i < part.pa.length; i++) {
            let gap = G.bladeGap(part.pa[i], part.pb[i], cap, tmp) - part.pad;
            if (gap > 0 && (part.wideL > 0 || part.wideR > 0)) {
              const off = (cap.z - origin.z) * sn - (cap.x - origin.x) * cs;
              gap -= off > 0 ? part.wideR : part.wideL;
            }
            best = Math.min(best, gap);
          }
        }
        margin = -best; hit = best <= 0;
      }
      report = { hit, distFt: +(dist * FT).toFixed(1), marginFt: +(margin * FT).toFixed(2), note };
      V.lastHit = report;
      T.lastHit = report;
    }
    return report;
  };
  T.clearOverlay = () => { if (V.grp) clr(V.grp); V.lastHit = null; T.lastHit = null; };
  return T;
})();
/* === SAVED_SKILLS_START === */
const SAVED_SKILLS = {
  "spear:Spear Wheel": {
    "r": 8.0,
    "yHigh": 84.0,
    "yLow": 0.0,
    "speedMul": 135.0,
    "stagger": "on"
  },
  "spear:Rending Flurry": {
    "speedMul": 85.0
  },
  "spear:Low Spin": {
    "r": 10.25,
    "yHigh": 39.0,
    "speedMul": 145.0
  },
  "spear:Spear Rush": {
    "hitR": 11.25,
    "hitArc": 20.0,
    "dist": 11.0,
    "leapH": 11.0,
    "speedMul": 175.0
  },
  "spear:Pole Vault": {
    "dist": 10.5,
    "dashTo": 0.41,
    "yHigh": 88.0
  },
  "sns:Steel Cyclone": {
    "r": 7.25,
    "speedMul": 170.0
  },
  "sns:Leaping Cut": {
    "r": 3.0,
    "offFwd": -33.0,
    "yHigh": 74.0
  },
  "sns:Bulwark Charge": {
    "speedMul": 155.0,
    "dist": 12.5,
    "chargeDur": 0.32,
    "knock": 1.5
  },
  "sns:Rising Edge": {
    "reach": 5.75,
    "lunge": 4.5,
    "speedMul": 140.0
  },
  "sns:Rimstrike": {
    "range": 6.75,
    "arc": 59.0,
    "speedMul": 150.0,
    "lunge": 3.5,
    "offFwd": 24.0
  },
  "sns:Iron Will": {
    "speedMul": 90.0,
    "r": 9.0
  },
  "hatchet:Whirling Fury": {
    "reach": 5.5,
    "pushDist": 10.75,
    "speedMul": 70.0
  },
  "hatchet:Savage Leap": {
    "speedMul": 125.0
  },
  "hatchet:Blight Throw": {
    "dist": 5.0
  },
  "hatchet:Hurl Axe": {
    "gravity": 0.0
  },
  "hatchet:Parting Throw": {
    "gravity": 0.0
  },
  "gsword:Driving Cuts": {
    "reach": 8.5,
    "speedMul": 75.0
  },
  "gsword:Reaping Dash": {
    "r": 8.75,
    "dashTo": 0.56,
    "steer": 1.15
  },
  "gsword:Upward Rend": {
    "speedMul": 120.0
  },
  "gsword:Steadfast Guard": {
    "spinDur": 0.31,
    "r": 8.5
  },
  "gsword:Earthroar": {
    "grit": "on"
  },
  "gaxe:Lunging Cleave": {
    "hitArc": 72.0
  },
  "gaxe:Executioner's Chop": {
    "dist": 11.5,
    "vy": 9.0,
    "r": 6.75,
    "impactFwd": 6.75
  },
  "gaxe:Vortex": {
    "r": 13.5,
    "dmg": 230.0
  },
  "gaxe:Twin Spin": {
    "r": 8.5,
    "yHigh": 85.0,
    "moveMul": 115.0,
    "speedMul": 180.0,
    "dmg": 33.0
  },
  "gaxe:Reaping Hook": {
    "back": 13.0,
    "near": 6.5
  },
  "gaxe:Undertow": {
    "r": 10.75,
    "speedMul": 165.0
  },
  "hammer:Rampage": {
    "r": 9.0
  },
  "hammer:Whirlwind Smash": {
    "reach": 8.0
  },
  "hammer:Gavel Fall": {
    "reach": 6.75,
    "wideL": 8.0,
    "arc": 103.0
  },
  "hammer:Earthshaker": {
    "yHigh": 65.0,
    "grit": "on"
  },
  "hammer:Fault Line": {
    "f1": 7.5,
    "r1": 15.0,
    "r2": 15.0,
    "r3": 19.0
  }
};
/* === SAVED_SKILLS_END === */
SkillTune.init();
