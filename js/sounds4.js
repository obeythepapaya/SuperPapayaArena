'use strict';
// ================= every movement is heard: feet on each kind of ground, the gear you wear, rolling, weapons out and away, guard, aim, a round going into the chamber =================
// Made by SoundMaker/design_sounds3.py. Names: f_ feet, m_ scuffs, e_ gear, r_ rolls, l_ landings, d_ weapons out and away, u_ guard and aim, c_ the chamber.
// Rolls, jumps, landings and weapon changes are sent by the host like every other sound; everything else here is read off the body on each screen (Fighter.moves, at the end).
Object.assign(Samples.sets, { f_plate: 5, f_boot: 5, f_soft: 5, f_grass: 5, f_snow: 5, f_water: 4, m_scuff: 4, m_earth: 3, m_skid: 3, e_plate: 6, e_leather: 4, e_cloth: 4, e_cape: 3, e_grip: 3, r_plate: 3, r_leather: 3, r_cloth: 3, l_plate: 3, l_boot: 3, d_blade: 3, d_sheath: 3, d_stow: 3, d_haft: 3, d_sling: 3, d_heavy: 3, d_staff: 3, d_flame: 3, d_gaunt: 3, u_shield: 3, u_blade: 3, u_aim: 3, c_load: 3, c_bolt: 3, c_burn: 3 });
const GEAR = { knight: 'plate', raider: 'leather', ranger: 'leather', rogue: 'leather', mage: 'cloth' };
const gearOf = (f) => GEAR[f.outfit] || 'plate';
// what is under your feet
const groundOf = (f) => {
  const id = G.map && G.map.id; if (id === 'temple' || f.onWall) return 'stone'; if (id === 'shrine') return (Math.abs(f.pos.x) < 3 && Math.abs(f.pos.z) > 8.6) || Math.abs(Math.hypot(f.pos.x, f.pos.z) - 9.85) < 1.3 ? 'stone' : 'grass'; if (id !== 'crags' && id !== 'war') return 'grass';
  const { x, z } = f.pos, h = groundH(x, z); if (Math.abs(z - G.map.stream(x)) < 0.95 && f.yOff < 0.1) return 'water'; if (h > 4.4) return 'snow';
  return Math.hypot(groundH(x + 0.5, z) - groundH(x - 0.5, z), groundH(x, z + 0.5) - groundH(x, z - 0.5)) > 0.62 ? 'stone' : 'grass';
};
{
  const put = (...a) => Samples.put(...a);
  // how loud each one is, so they sit where they belong under the fight (dev/movelevel.js works these out)
  const LV4 = { sk_powder: 0.407, sk_flint: 0.382, st_stone_plate: 0.197, st_grass_plate: 0.159, st_snow_plate: 0.143, st_water_plate: 0.163, mv_plate: 0.101, idle_plate: 0.086, rise_plate: 0.148, kneel_plate: 0.144, dn_plate: 0.094, halt_stone_plate: 0.107, turn_stone_plate: 0.085, halt_earth_plate: 0.156, turn_earth_plate: 0.126, shift_plate: 0.122, roll_plate: 0.382, jump_plate: 0.211, land_plate: 0.369, st_stone_leather: 0.215, st_grass_leather: 0.185, st_snow_leather: 0.135, st_water_leather: 0.171, mv_leather: 0.088, idle_leather: 0.103, rise_leather: 0.152, kneel_leather: 0.144, dn_leather: 0.092, halt_stone_leather: 0.11, turn_stone_leather: 0.084, halt_earth_leather: 0.155, turn_earth_leather: 0.123, shift_leather: 0.122, roll_leather: 0.376, jump_leather: 0.199, land_leather: 0.373, st_stone_cloth: 0.197, st_grass_cloth: 0.193, st_snow_cloth: 0.141, st_water_cloth: 0.17, mv_cloth: 0.099, idle_cloth: 0.057, rise_cloth: 0.155, kneel_cloth: 0.154, dn_cloth: 0.094, halt_stone_cloth: 0.11, turn_stone_cloth: 0.084, halt_earth_cloth: 0.154, turn_earth_cloth: 0.113, shift_cloth: 0.141, roll_cloth: 0.4, jump_cloth: 0.251, land_cloth: 0.424, take_sns: 0.333, away_sns: 0.176, take_spear: 0.357, away_spear: 0.248, take_musket: 0.325, away_musket: 0.271, take_daggers: 0.367, away_daggers: 0.238, take_fire: 0.365, away_fire: 0.282, take_rapier: 0.378, away_rapier: 0.222, take_hammer: 0.335, away_hammer: 0.24, take_gaxe: 0.328, away_gaxe: 0.251, take_gsword: 0.295, away_gsword: 0.209, take_hatchet: 0.38, away_hatchet: 0.256, take_flail: 0.357, away_flail: 0.257, take_bow: 0.487, away_bow: 0.246, take_blunder: 0.352, away_blunder: 0.241, take_life: 0.443, away_life: 0.229, take_ice: 0.305, away_ice: 0.24, take_void: 0.3, away_void: 0.226, up_shield: 0.213, up_blade: 0.183, up_haft: 0.26, up_gaunt: 0.193, up_aim: 0.207 };
  Samples.LV4 = LV4;
  // name, the takes it needs, what plays until they are there, how it is laid together. soft = the first to be left out in a crowd
  const own = (name, set, wait, add, o) => { SOUNDS[name] = Object.assign((S, d, t) => {
    if (!Samples.on || !Samples.bufs[set]) return wait && SOUNDS[wait] && SOUNDS[wait](S, d, t);
    const m = S.ctx.createGain(); m.gain.value = (LV4[name] || 0.3) * (SOUNDS[name].move ? 0.7 : 1); m.carry = d.carry; m.connect(d); add(S, m, t);
  }, { reverb: 0.18, ref: 3, soft: true, move: !name.startsWith('sk_'), step: /^(st|shift|halt|turn)_/.test(name) }, o); }; // (move, step: turned down once more when they are your own, and gone sooner with distance: Sfx.cue, Sfx.dist)
  // (user: "the sound needs to be there but not too much": one plain, quiet sound for each thing, light footsteps without any gear in them)
  const K = ['plate', 'leather', 'cloth'], shoe = { plate: 'f_boot', leather: 'f_boot', cloth: 'f_soft' };
  for (const k of K) {
    const e = k === 'plate' ? 'e_grip' : 'e_' + k, foot = shoe[k];
    own('st_stone_' + k, foot, 'step', (S, d, t) => put(S, d, t, foot, { rate: 1.06 }));
    for (const g of ['grass', 'snow', 'water']) own(`st_${g}_${k}`, 'f_' + g, 'step', (S, d, t) => put(S, d, t, 'f_' + g, { rate: 1.06 }));
    own('mv_' + k, 'e_cloth', null, (S, d, t) => put(S, d, t, 'e_cloth', { rate: 0.9 }));
    own('idle_' + k, e, null, (S, d, t) => put(S, d, t, e, { rate: 0.85, len: 0.3 }));
    own('rise_' + k, 'e_cloth', null, (S, d, t) => { put(S, d, t, 'e_cloth', { rate: 0.85 }); put(S, d, t + 0.2, foot); });
    own('kneel_' + k, 'e_cloth', null, (S, d, t) => { put(S, d, t, 'e_cloth', { rate: 0.85 }); put(S, d, t + 0.14, foot, { rate: 0.85 }); });
    own('dn_' + k, 'e_cloth', null, (S, d, t) => put(S, d, t, 'e_cloth'));
    for (const [g, m] of [['stone', 'm_scuff'], ['earth', 'm_earth']]) { own(`halt_${g}_${k}`, m, null, (S, d, t) => put(S, d, t, m, { peak: 0.08, len: 0.28, rate: 0.85 })); own(`turn_${g}_${k}`, m, null, (S, d, t) => put(S, d, t, m, { peak: 0.06, len: 0.22, rate: 0.9 })); }
    own('shift_' + k, foot, null, (S, d, t) => put(S, d, t, foot, { rate: 1.12 }));
    own('roll_' + k, 'r_' + k, 'dodge', (S, d, t) => put(S, d, t, 'r_' + k), { soft: false });
    own('jump_' + k, 'e_cloth', 'jump', (S, d, t) => { put(S, d, t, foot, { rate: 0.92 }); put(S, d, t + 0.03, 'e_cloth', { vol: 0.5 }); });
    own('land_' + k, 'l_boot', 'land', (S, d, t) => put(S, d, t, 'l_boot', { rate: k === 'cloth' ? 1.1 : 0.95 }));
  }
  // ---- a weapon comes out: [what it is made of], and goes away: [..]   (takes, pitch, loudness, delay)
  const TAKE = {
    gsword: [['d_blade', 0.84, 1], ['d_haft', 0.95, 0.5, 0.2]], sns: [['d_blade', 1.12, 0.85], ['u_shield', 1, 0.7, 0.14]], hatchet: [['d_haft', 1.12, 1], ['d_blade', 1.35, 0.35, 0.06]], spear: [['d_haft', 0.95, 1], ['d_staff', 0.9, 0.6, 0.1]],
    gaxe: [['d_haft', 0.82, 1], ['d_blade', 0.7, 0.5, 0.06]], hammer: [['d_heavy', 0.95, 1]], musket: [['d_sling', 1, 1], ['rl_open', 0.95, 0.4, 0.27]], fire: [['d_staff', 1, 0.9], ['d_flame', 1, 0.75, 0.12]], life: [['d_staff', 1.06, 0.9], ['h_warm', 1.25, 0.3, 0.12]], ice: [['d_gaunt', 1, 1], ['i_freeze', 1.25, 0.3, 0.12, 0.5]], void: [['d_gaunt', 0.86, 1], ['v_drain', 1.5, 0.25, 0.08, 0.5]],
    daggers: [['d_blade', 1.4, 0.9]], rapier: [['d_blade', 1.25, 0.9]], flail: [['d_haft', 1, 1], ['e_plate', 0.9, 0.7, 0.08]], bow: [['d_haft', 1.2, 0.8]], blunder: [['d_sling', 0.9, 1]], life: [['d_staff', 1.1, 1]] };
  const AWAY = { gsword: [['d_sheath', 0.86, 1]], sns: [['d_sheath', 1.12, 1]], hatchet: [['d_stow', 1.12, 1]], spear: [['d_stow', 1, 1]], gaxe: [['d_stow', 0.86, 1]], hammer: [['d_stow', 0.76, 1]], musket: [['d_stow', 1, 0.8], ['d_sling', 1.15, 0.5]], fire: [['d_stow', 1.1, 0.9], ['smoke', 1.5, 0.25, 0, 0.3]], life: [['d_stow', 1.1, 0.9], ['smoke', 1.5, 0.25, 0, 0.3]], ice: [['d_gaunt', 1.15, 0.8]], void: [['d_gaunt', 1.05, 0.8]], daggers: [['d_sheath', 1.35, 0.8]], rapier: [['d_sheath', 1.25, 0.8]] };
  const lay = (L, at) => (S, d, t) => { for (const [n, rate, vol, dl, len] of L) put(S, d, t + at + (dl || 0), n, { rate, vol, len }); };
  for (const w of Object.keys(WEAPONS)) { own('take_' + w, (TAKE[w] || TAKE.hatchet)[0][0], STEEL.has(w) ? 'swapSteel' : 'swap', lay(TAKE[w] || TAKE.hatchet, 0.13), { soft: false }); own('away_' + w, (AWAY[w] || AWAY.spear)[0][0], null, lay(AWAY[w] || AWAY.spear, 0)); }
  // ---- guard and gun up
  own('up_shield', 'u_shield', null, (S, d, t) => put(S, d, t, 'u_shield', { peak: 0.09 })); own('up_blade', 'u_blade', null, (S, d, t) => put(S, d, t, 'u_blade'));
  own('up_haft', 'd_haft', null, (S, d, t) => put(S, d, t, 'd_haft', { rate: 1.06 })); own('up_gaunt', 'd_gaunt', null, (S, d, t) => put(S, d, t, 'd_gaunt', { rate: 1.1 })); own('up_aim', 'u_aim', null, (S, d, t) => put(S, d, t, 'u_aim'));
  // ---- over a wall: the gear comes along
  for (const n of ['climbGrab', 'vault']) { const old = SOUNDS[n]; if (old) SOUNDS[n] = Object.assign((S, d, t) => { old(S, d, t); if (Samples.on && Samples.bufs.d_haft) { const m = S.ctx.createGain(); m.gain.value = 0.3; m.connect(d); put(S, m, t, 'd_haft', { vol: 0.8 }); put(S, m, t + 0.12, 'e_leather', { vol: 0.8 }); put(S, m, t + 0.2, 'm_scuff', { vol: 0.6, len: 0.35 }); } }, old); }
  // ---- the musket's special rounds: the breech is opened, the round seats, and it is slammed shut
  own('sk_powder', 'c_load', 'reload', (S, d, t) => { put(S, d, t, 'c_load', { rate: 0.9 }); put(S, d, t + 0.1, 'rl_powder', { vol: 0.45 }); }, { soft: false, reverb: 0.25 });
  own('sk_flint', 'c_load', 'reload', (S, d, t) => { put(S, d, t, 'c_load', { rate: 1.02 }); put(S, d, t + 0.45, 'c_burn', { vol: 0.75 }); }, { soft: false, reverb: 0.25 }); // (and it starts to burn)
  { const old = SOUNDS.sk_deadeye; SOUNDS.sk_deadeye = Object.assign((S, d, t) => { old(S, d, t); if (Samples.on && Samples.bufs.c_bolt) { const m = S.ctx.createGain(); m.gain.value = 0.3; m.connect(d); put(S, m, t + 0.12, 'c_bolt'); } }, old); }
  { const old = SOUNDS.gunRapid; SOUNDS.gunRapid = Object.assign((S, d, t) => { old(S, d, t); if (Samples.on && Samples.bufs.c_bolt) { const m = S.ctx.createGain(); m.gain.value = 0.22; m.connect(d); put(S, m, t + 0.14, 'c_bolt', { rate: 1.12 }); } }, old); } // (the next one is worked in)

  // ---- skills that were still only made tones (found with dev/moveheard.js: __skillTakes)
  const LS = { sk_reap: 1.5, sk_impale: 0.45, sk_flurry: 0.3, sk_wheelHit: 0.32, stun: 1, sk_hmBreak: 1.88, sk_fuse: 0.22, sk_ticking: 1, hitMagic: 1.55, fireDash: 0.28, sk_embers: 0.28, hailFall: 0.4, sk_hoar: 1.1 }, skill = (n, set, keep, add) => { if (SOUNDS[n]) Samples.use(n, set, keep, add, n + '#4', LS[n]); };
  skill('sk_reap', 'a_axe', 0.2, (S, d, t) => { put(S, d, t, 'swing_great', { rate: 0.86, peak: 0.2 }); put(S, d, t, 'swing_big', { rate: 0.95, peak: 0.24, vol: 0.6, len: 1 }); });
  skill('sk_impale', 'a_thrust', 0.2, (S, d, t) => { put(S, d, t, 'a_thrust', { rate: 0.8, peak: 0.12 }); put(S, d, t, 'd_blade', { rate: 1.1, vol: 0.35 }); });
  skill('sk_flurry', 'a_thrust', 0.2, (S, d, t) => put(S, d, t, 'a_thrust', { rate: 1.15, peak: 0.06 }));
  skill('sk_wheelHit', 'a_thrust', 0.2, (S, d, t) => { put(S, d, t, 'swing_great', { rate: 1.1, peak: 0.05 }); put(S, d, t, 'w_block', { rate: 1.1, vol: 0.25 }); });
  skill('stun', 'w_break', 0.15, (S, d, t) => { put(S, d, t, 'hit_armor', { rate: 0.75 }); put(S, d, t + 0.02, 'w_parry', { rate: 0.55, vol: 0.4, len: 0.9 }); });
  skill('sk_hmBreak', 'a_hammer', 0.2, (S, d, t) => { put(S, d, t, 'a_hammer', { rate: 0.95, peak: 0.18 }); put(S, d, t, 'e_plate', { rate: 0.8, vol: 0.4 }); });
  skill('sk_fuse', 'c_burn', 0.1, (S, d, t) => { put(S, d, t, 'c_burn', { rate: 1.05 }); put(S, d, t, 'swing_light', { rate: 0.8, vol: 0.6 }); });
  skill('sk_ticking', 't_set', 0.3, (S, d, t) => { put(S, d, t, 't_set', { rate: 1.1 }); for (const k of [0.1, 0.5, 0.9]) put(S, d, t + k, 'c_burn', { rate: 0.95, vol: 0.35 }); }); // (the ticks stay: they tell you how long)
  skill('hitMagic', 'hit_flesh', 0.25, (S, d, t) => { put(S, d, t, 'hit_flesh', { rate: 1.1 }); put(S, d, t, 'smoke', { rate: 1.6, vol: 0.5, len: 0.3 }); });
  skill('fireDash', 'fire_cast', 0.15, (S, d, t) => { put(S, d, t, 'fire_cast', { rate: 1.1 }); put(S, d, t, 'swing_great', { rate: 1.2, vol: 0.4 }); });
  skill('sk_embers', 'fire_cast', 0.15, (S, d, t) => { put(S, d, t, 'fire_cast', { rate: 0.82 }); put(S, d, t + 0.15, 'c_burn', { rate: 0.85, vol: 0.45 }); });
  skill('hailFall', 'i_crack', 0.15, (S, d, t) => put(S, d, t, 'i_crack', { rate: 1.2, peak: 0.03 }));
  skill('sk_hoar', 'i_freeze', 0.15, (S, d, t) => { put(S, d, t, 'i_freeze', { rate: 0.95, peak: 0.05 }); put(S, d, t, 'ice_break', { rate: 0.9, vol: 0.6, peak: 0.03 }); });
  Samples.LS = LS;

  // a sound a fighter makes with their own body depends on what they wear
  const BODY = { jump: 1, land: 1, roll: 1 }, sfx3 = Sfx3; Sfx3 = function (f, name, vol) { return sfx3(f, BODY[name] ? `${name}_${gearOf(f)}` : name, vol); };

  // ---- what the body does, frame by frame: only for the ears, on each screen for itself
  const GUARD = { sns: 'shield', flail: 'shield', gsword: 'blade', rapier: 'blade', daggers: 'blade', ice: 'gaunt', void: 'gaunt' };
  Fighter.prototype.moves = function (dt, speed, foot, shuffle) {
    const q = this._ear || (this._ear = { still: 0, next: 4, fast: -9, dx: 0, dz: 0, halt: -9, turn: -9, shift: -9, act: null, at: 0 }), now = G.time, V = this._mv, a = this.act, me = this === G.player;
    const g = gearOf(this), near = d2(this.pos, camera.position) < 26, on = near && this.alive && !this.has('vanish') && G.state !== 'menu', say = (n, v) => { if (on) Sfx3(this, n, v); }, low = this.yOff <= 0.02, own = me ? 0.8 : 1;
    const dash = a && (a.dash || a.path || a.kind === 'climb'), hard = () => ['stone'].includes(groundOf(this)) ? 'stone' : 'earth';
    if (foot && low && !dash) {
      if (this.low === 2) { if (this._crawl > 0.3) say((SOUNDS['crawl_' + g] ? 'crawl_' : 'shift_') + g, own * DUCK.loud[2]); } // (cloth and leather over the ground)
      else if (speed > 0.8) say(this.low === 1 && SOUNDS['sneak_' + g] && (!on || groundOf(this) === 'stone') ? 'sneak_' + g : `st_${on ? groundOf(this) : 'stone'}_${g}`, (this.low ? DUCK.loud[1] / 0.68 : 1) * own * (0.4 + 0.6 * Math.min(1, speed / 5.6)) * (this.blocking || this.aiming ? 0.8 : 1));
      else if (shuffle > 0.3 && now - q.shift > 0.24) { q.shift = now; say('shift_' + g, own * (0.5 + 0.5 * shuffle)); }
    }
    // pulled up short, or turned right round
    const k = 1 - Math.exp(-dt * 7), vx = V.x, vz = V.z; if (speed > 4.4 && low && !dash) q.fast = now;
    if (speed < 2 && now - q.fast < 0.22 && now - q.halt > 0.5 && low && !dash) { q.halt = now; q.fast = -9; say(`halt_${hard()}_${g}`, own); }
    if (speed > 2.6 && low && !dash && now - q.turn > 0.45 && now - q.halt > 0.2 && Math.hypot(q.dx, q.dz) > 2.2 && vx * q.dx + vz * q.dz < -0.15 * speed * Math.hypot(q.dx, q.dz)) { q.turn = now; q.dx = vx; q.dz = vz; say(`turn_${hard()}_${g}`, own); }
    q.dx += (vx - q.dx) * k; q.dz += (vz - q.dz) * k;
    // a blow, a skill or a spell begins: the body goes with it
    const kind = a ? a.kind : null; if (Samples.blow) Samples.blow(this, q, say, own); if (a && (kind !== q.act || a.t < q.at - 0.15) && ['light', 'heavy', 'ability'].includes(kind) && !(Samples.HOLD8 && Samples.HOLD8[this.wid])) say('mv_' + g, own * (kind === 'light' ? 0.65 : 1)); q.act = kind; q.at = a ? a.t : 0;
    // guard, gun, knee, getting up
    const b = !!this.blocking; if (b !== !!q.b) { q.b = b; if (now - (q.bt || -9) > 0.15) say(b ? 'up_' + (GUARD[this.wid] || 'haft') : 'dn_' + g, own * (b ? 1 : 0.8)); q.bt = now; }
    const m = !!this.aiming; if (m !== !!q.m) { q.m = m; if (now - (q.mt || -9) > 0.15) say(m ? (this.gun ? 'up_aim' : 'up_haft') : 'dn_' + g, own * (m ? 1 : 0.7)); q.mt = now; }
    const n = this.has('stance'); if (n !== !!q.n) { q.n = n; say((n ? 'kneel_' : 'rise_') + g, own); }
    const lw = this.low || 0; if (lw !== (q.lw || 0)) { say((lw > (q.lw || 0) ? 'kneel_' : 'rise_') + g, own * (a ? 0.3 : lw === 2 ? 0.9 : 0.6)); q.lw = lw; }
    const w = !!this.st.down && this.st.down.t > 0.36; if (w !== !!q.w) { q.w = w; if (!w) say('rise_' + g, own); }
    // standing about: now and then the weight goes from one foot to the other
    if (speed < 0.3 && !a && !b && !m && shuffle < 0.1) { if ((q.still += dt) > q.next) { q.still = 0; q.next = 9 + Math.random() * 9; say('idle_' + g, own); } } else q.still = Math.min(q.still, 1.5);
  };
}
