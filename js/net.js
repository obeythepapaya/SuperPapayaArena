'use strict';
// Multiplayer with friends. One player HOSTS: their browser runs the real fight (all hits, damage, bots).
// Friends JOIN with a 4-letter room code: their browser sends its keys / mouse aim to the host and draws
// what the host sends back ~30 times a second (fighters, projectiles, ground hazards, effects, sounds).
// Connection: PeerJS (WebRTC, browser to browser; peerjs.com only introduces the two browsers, and relays
// if a router blocks a direct link). Nothing else is sent anywhere.
const Net = (() => {
  // RELAY_OK: no free relay (TURN) server works right now, so 'Hide my IP' is off and its checkbox hidden until one is set up
  const RELAY_OK = false;
  const N = { active: false, isHost: false, isClient: false, mute: 0, name: '', hideIp: false };
  // "Hide my IP": only relayed connections (TURN). The other players then only ever see the relay server's address.
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }];
  const peerOpts = () => (RELAY_OK && N.hideIp ? { debug: 0, config: { iceServers: ICE, iceTransportPolicy: 'relay' } } : { debug: 0 });
  let hostPass = '';
  const PREFIX = 'superpapaya-arena-v1-';
  const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const MAX_FRIENDS = 7, WAR_FRIENDS = 9; // (one browser sends the whole war to everyone else: ten players, bots fill the other places)
  let peer = null, code = '';
  let friends = [];      // host: { conn, name, team, wids, picks, f, inp, inpAt, q, ack }
  let hostConn = null;   // friend: the link to the host
  let lobby = null;      // friend: last lobby list from the host
  let evs = [];          // host: events since the last snapshot
  let sendAcc = 0;

  const r2 = (x) => Math.round(x * 100) / 100;
  const esc = (s) => String(s || '').replace(/[<>&"'`]/g, '').slice(0, 16).trim();
  const okWids = (w) => Array.isArray(w) && w.length === 2 && w.every(x => WEAPONS[x]) && w[0] !== w[1];
  const okPicks = (p, wids) => { const o = {}; for (const w of wids) o[w] = Array.isArray(p && p[w]) ? p[w].filter(x => typeof x === 'string').slice(0, 40) : null; return o; };
  const inMatch = () => G.state !== 'menu';

  // ---------- recording what happens on the host (effects, sounds, damage numbers) ----------
  function enc(v) {
    if (v == null) return null;
    if (v instanceof Fighter) return { f: G.fighters.indexOf(v) };
    if (v.isVector3) return { v: [r2(v.x), r2(v.y), r2(v.z)] };
    return v;
  }
  function dec(v) {
    if (v === null) return undefined; // a setting left at its default on the host (sent as empty) stays at its default here
    if (v && typeof v === 'object') { if ('f' in v) return G.fighters[v.f] || null; if (v.v) return new V3(v.v[0], v.v[1], v.v[2]); }
    return v;
  }
  N.rec = (type, ...args) => {
    if (!N.isHost || N.mute || !friends.length || !inMatch()) return;
    evs.push([type, ...args.map(enc)]);
  };
  // every visual effect call made on the host is repeated on friends' screens (only the outer call: an explosion's own sparks come with it)
  const FXN = ['particle', 'burst', 'slash', 'cone', 'ring', 'explosion', 'tracer', 'shot', 'tell', 'gritHit', 'telegraph', 'pillar', 'flame', 'smoke', 'dust', 'heal', 'zone', 'spike', 'blizzard', 'tether', 'rift', 'howl', 'crack', 'rocks', 'quake', 'whirl', 'vortex', 'chain', 'shards', 'healPool', 'pylonHit', 'iceCrust', 'megaSpike', 'hail'];
  let depth = 0;
  for (const m of FXN) {
    const orig = Effects.prototype[m]; if (!orig) continue;
    Effects.prototype[m] = function (...a) {
      if (depth === 0) N.rec('fx', m, ...a);
      depth++; try { return orig.apply(this, a); } finally { depth--; }
    };
  }
  const sfxPlay = Sfx.play;
  Sfx.play = function (name, vol, pos) { if (pos) N.rec('snd', name, vol, pos); return sfxPlay.call(this, name, vol, pos); };

  // ---------- lobby chat (text only, shown with textContent so nobody can inject anything) ----------
  const cleanChat = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  function chatAdd(from, text, sys) {
    if (from && !sys && text && inMatch()) GameChat.add(from, text);
    const log = document.getElementById('chatLog'); if (!log || !text) return;
    const d = document.createElement('div'); d.className = 'chatL' + (sys ? ' sys' : '');
    if (from && !sys) { const b = document.createElement('b'); b.textContent = from + ': '; d.appendChild(b); }
    d.appendChild(document.createTextNode(text));
    log.appendChild(d); while (log.children.length > 100) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    if (!sys && G.state === 'menu' && from !== N.name) Sfx.play('tick', 0.4);
  }
  function bcastChat(from, text, sys) { for (const fr of friends) if (fr.hello && fr.conn.open) { try { fr.conn.send({ t: 'chat', from, text, sys: sys ? 1 : 0 }); } catch (e) { } } }
  function chatSend() { const inp = document.getElementById('chatText'); if (N.chat(inp.value)) inp.value = ''; }
  N.chat = (text) => {
    const t = cleanChat(text); if (!t || !N.active) return false;
    if (N.isHost) { chatAdd(N.name, t); bcastChat(N.name, t); } else send({ t: 'chat', text: t });
    return true;
  };

  // ---------- lobby UI ----------
  const $$ = (id) => document.getElementById(id);
  function info(t) { const el = $$('mpInfo'); if (el) el.innerHTML = t; }
  function showLobby(on) {
    $$('mpLobby').classList.toggle('hidden', !on); $$('mpStart').classList.toggle('hidden', on);
    $$('mpStartBtn').style.display = N.isHost ? '' : 'none';
    $$('mpWait').style.display = N.isClient ? '' : 'none';
    $$('mpLobbyTitle').textContent = N.isHost ? 'Your lobby' + (hostPass ? ' (locked with a password)' : '') : 'Lobby';
    // Practice has no place online
    if (N.active && G.teamSize === 0) { G.teamSize = 1; document.querySelectorAll('.modeBtn').forEach(x => x.classList.toggle('sel', x.dataset.n === '1')); }
    if (typeof showPage === 'function') showPage(G.menuPage === 'pgGear' && on ? 'pgGear' : 'pgOnline');
  }
  function lobbyList() {
    const me = { name: N.name, team: 0, wids: G.playerWeapons.slice(), host: true };
    return [me, ...friends.filter(fr => fr.hello).map(fr => ({ name: fr.name, team: fr.team, wids: fr.wids }))];
  }
  function drawPlayers(list, myIdx) {
    const box = $$('mpPlayers'); if (!box) return;
    const col = (team) => {
      const rows = list.map((p, i) => ({ p, i })).filter(x => x.p.team === team).map(({ p, i }) => {
        const canMove = !p.host && (N.isHost || i === myIdx);
        return `<div class="mpP${i === myIdx ? ' me' : ''}">${p.wids.map(w => WEAPONS[w] ? wIc(w) : '').join('')} <b>${esc(p.name)}</b>${p.host ? ' <span class="mpTag">host</span>' : ''}${canMove ? ` <button class="mpSw" data-i="${i}" title="Switch team">⇄</button>` : ''}</div>`;
      }).join('') || '<div class="mpP dim">bots</div>';
      return `<div class="mpTeam" style="border-color:${TEAM_CSS[team]}"><div class="mpTH" style="color:${TEAM_CSS[team]}">${team === 0 ? 'Blue team' : 'Red team'}</div>${rows}</div>`;
    };
    if (G.teamSize === 8 || (lobby && lobby.size === 8)) {
      const rows = list.map((p, i) => `<div class="mpP${i === myIdx ? ' me' : ''}">${p.wids.map(w => WEAPONS[w] ? wIc(w) : '').join('')} <b>${esc(p.name)}</b>${p.host ? ' <span class="mpTag">host</span>' : ''}</div>`).join('');
      box.innerHTML = `<div class="mpTeam" style="border-color:var(--gold)"><div class="mpTH" style="color:var(--gold)">Free for all · everyone against everyone · bots fill to 8</div>${rows}</div>`;
      return;
    }
    box.innerHTML = col(0) + col(1);
    box.querySelectorAll('.mpSw').forEach(b => b.onclick = () => {
      const i = +b.dataset.i;
      if (N.isHost) { const fr = friends[i - 1]; if (fr) { fr.team = 1 - fr.team; pushLobby(); } }
      else send({ t: 'team', team: 1 - list[i].team });
    });
  }
  function pushLobby() {
    const list = lobbyList();
    friends.forEach((fr, j) => { if (fr.conn.open && fr.hello) fr.conn.send({ t: 'lobby', players: list, you: j + 1, size: G.teamSize, playing: inMatch() }); });
    drawPlayers(list, 0);
    info(`Room code <span class="mpCode">${code}</span> · your lobby is listed under Open lobbies${hostPass ? ' (locked: players need the password)' : ''}. ${friends.length ? friends.length + ' player' + (friends.length > 1 ? 's' : '') + ' joined.' : 'Waiting for players…'} Bots fill empty places (mode below).`);
  }

  // ---------- host ----------
  function hostGame() {
    if (N.active) return;
    if (typeof Peer === 'undefined') { $$('mpMsg').textContent = 'Could not load the connection library (no internet?).'; return; }
    code = Array.from({ length: 4 }, () => CODE_CH[Math.floor(Math.random() * CODE_CH.length)]).join('');
    hostPass = String($$('mpPass').value || '').trim().slice(0, 20);
    $$('mpMsg').textContent = 'Opening a lobby…';
    peer = new Peer(PREFIX + code, peerOpts());
    peer.on('open', () => {
      N.active = N.isHost = true; $$('mpMsg').textContent = '';
      showLobby(true); pushLobby();
    });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') { peer.destroy(); peer = null; hostGame(); return; } // code taken: roll another
      if (!N.active) { $$('mpMsg').textContent = 'Could not open a room: ' + (e.type || e.message); peer.destroy(); peer = null; }
    });
    wireHost(peer);
  }
  function wireHost(me0) {
    // lost the introducer (peerjs.com): friends already in stay connected, but new ones can't find the room until it reconnects
    const tryRe = () => { if (peer === me0 && me0.disconnected && !me0.destroyed) { try { me0.reconnect(); } catch (e) { } } };
    me0.on('disconnected', tryRe);
    const iv = setInterval(() => { if (peer !== me0) clearInterval(iv); else tryRe(); }, 5000);
    me0.on('connection', (conn) => {
      if (peer !== me0) return conn.close();
      const fr = { conn, name: 'Friend', team: 0, wids: ['sns', 'musket'], picks: {}, f: null, inp: null, inpAt: 0, q: [], ack: 0, hello: false };
      let came = false; setTimeout(() => { // (only in a war: there the other one is told the same thing on their side)
        if (came || peer !== me0 || !N.world || performance.now() - (wireHost.told || -1e9) < 60000) return; wireHost.told = performance.now();
        G.msg('', 'Someone tried to join, but your connections could not reach each other (a VPN on either side often causes this)', 8);
      }, 12000);
      conn.on('open', () => {
        came = true;
        if (friends.length >= (N.world ? WAR_FRIENDS : MAX_FRIENDS)) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500); return; }
        friends.push(fr);
      });
      conn.on('data', (d) => fromFriend(fr, d));
      conn.on('close', () => dropFriend(fr));
      conn.on('error', () => dropFriend(fr));
    });
  }
  function fromFriend(fr, d) {
    if (!d || typeof d !== 'object') return;
    switch (d.t) {
      case 'hello': case 'gear':
        if (d.name != null) fr.name = esc(d.name) || 'Friend';
        if (okWids(d.wids)) { fr.wids = d.wids.slice(); fr.picks = okPicks(d.picks, fr.wids); }
        if (N.world) { if (d.t === 'hello' && !fr.hello) { fr.hello = true; seatFriend(fr, d.seat); } else if (d.t === 'gear' && fr.f) { fr.gearNew = true; if (inCamp(fr.f)) respawn(fr.f); } break; }
        if (d.t === 'hello' && !fr.hello) {
          if (hostPass && String(d.pass || '') !== hostPass) { // locked lobby: wrong password
            try { fr.conn.send({ t: 'denied' }); } catch (e) { }
            setTimeout(() => { try { fr.conn.close(); } catch (e) { } }, 400); dropFriend(fr); return;
          }
          fr.hello = true;
          chatAdd('', `${fr.name} joined`, true); bcastChat('', `${fr.name} joined`, true);
          const n0 = 1 + friends.filter(x => x !== fr && x.team === 0).length, n1 = friends.filter(x => x !== fr && x.team === 1).length;
          fr.team = n0 <= n1 ? 0 : 1; // join the smaller team
          if (G.state === 'menu') Sfx.play('tick', 0.8);
        }
        pushLobby(); break;
      case 'chat': {
        if (!fr.hello) break;
        const now = performance.now(); if (now - (fr.chatAt || 0) < 400) break; fr.chatAt = now; // no spam
        const t = cleanChat(d.text); if (!t) break;
        chatAdd(fr.name, t); bcastChat(fr.name, t); break;
      }
      case 'team': if (!fr.hello) break; if (d.team === 0 || d.team === 1) { fr.team = d.team; pushLobby(); } break;
      case 'i':
        if (Array.isArray(d.mv) && Array.isArray(d.ad) && Array.isArray(d.ap)) { fr.inp = d; fr.inpAt = performance.now(); }
        break;
      case 'p': if (G.state === 'fight' && fr.f && fr.q.length < 20) fr.q.push(d); break;
    }
  }
  function dropFriend(fr) {
    const i = friends.indexOf(fr); if (i < 0) return;
    friends.splice(i, 1);
    if (N.world) { if (fr.f && G.fighters.includes(fr.f)) { G.msg('', `${fr.name} left the war`, 2); botSeat(G.fighters.indexOf(fr.f)); } sendRanks(); return; }
    if (fr.hello) { chatAdd('', `${fr.name} left`, true); bcastChat('', `${fr.name} left`, true); }
    if (fr.f && G.fighters.includes(fr.f)) { // a bot takes over their fighter
      const f = fr.f; f.isPlayer = false; f.human = false; f.ctrl = null; new Bot(f, G.diff);
      G.msg('', `${f.name} left · a bot takes over`, 2.5);
    }
    if (G.state === 'menu') pushLobby();
  }
  // The friends' fighters for a new match (game.js adds the host and bots)
  N.friendFighters = (ffa) => friends.filter(fr => fr.hello && fr.conn.open).map((fr, i) => {
    const f = new Fighter(ffa ? 1 + i : fr.team, fr.wids.slice(), fr.name, true, fr.picks);
    f.human = true; fr.f = f; fr.inp = null; fr.q = [];
    new RemoteCtrl(f, fr);
    return f;
  });
  class RemoteCtrl {
    constructor(f, fr) { this.f = f; this.fr = fr; f.ctrl = this; }
    reset() { this.fr.q.length = 0; }
    threat() { }
    update() {
      const f = this.f, fr = this.fr, i = fr.inp;
      if (!f.alive) { fr.q.length = 0; return; }
      if (i && performance.now() - fr.inpAt < 400) {
        f.moveDir.set(+i.mv[0] || 0, 0, +i.mv[1] || 0); if (f.moveDir.lengthSq() > 1) f.moveDir.normalize();
        f.faceYaw = +i.fy || 0; f.aimYaw = i.ay != null ? +i.ay || 0 : f.faceYaw;
        f.aimDir.set(+i.ad[0] || 0, +i.ad[1] || 0, +i.ad[2] || 1).normalize();
        f.aimPoint.set(+i.ap[0] || 0, +i.ap[1] || 0, +i.ap[2] || 0);
        if (Array.isArray(i.cd)) { if (!f.aimRay) f.aimRay = new V3(); f.aimRay.set(+i.cd[0] || 0, +i.cd[1] || 0, +i.cd[2] || 0); if (f.aimRay.lengthSq() < 0.5) f.aimRay = null; else f.aimRay.normalize(); }
        if (Array.isArray(i.gp)) { if (!f.groundAim) f.groundAim = new V3(); f.groundAim.set(+i.gp[0] || 0, +i.gp[1] || 0, +i.gp[2] || 0); }
        const t = G.fighters[i.tg]; f.softTarget = t && t.team !== f.team ? t : null;
        f.rmb = !!i.rmb;
        if (!f.W.autoFire) f.charging = !!i.ch && !f.act && !f.has('stun') && !f.has('stagger');
        if (f.W.autoFire && i.lmb) f.tryLight();
        fr.ack = i.seq || 0;
      } else { f.moveDir.set(0, 0, 0); f.rmb = false; f.charging = false; } // no word from them (tab hidden, lag): stand still
      for (const p of fr.q) {
        switch (p.k) {
          case 'light': f.tryLight(+p.a || 0); break;
          case 'heavy': f.charging = false; f.press('heavy', clamp(+p.a || 0, 0, 1)); break;
          case 'ability': if (p.a === 'q' || p.a === 'r' || p.a === 'f') f.press('ability', p.a); break;
          case 'potion': f.press('potion'); break;
          case 'swap': f.press('swap'); break;
          case 'giveup': G.giveUp(f); break;
          case 'dodge': if (Array.isArray(p.a)) f.press('dodge', new V3(+p.a[0] || 0, 0, +p.a[1] || 0)); break;
          case 'jump': if (f.tryJump()) Sfx3(f, 'jump'); break;
        }
      }
      fr.q.length = 0;
    }
  }
  // each friend sees their own team as team 0 (blue): their team and team 0 trade places on their screen
  const flipT = (fr, t) => { const m = fr.f ? fr.f.team : fr.team; return t < 0 ? t : t === m ? 0 : t === 0 ? m : t; };
  const flipSc = (fr) => G.scores.map((s, t) => G.scores[flipT(fr, t)]);
  const rosterOf = (fr, f) => ({ name: f.name, team: flipT(fr, f.team), wids: f.wids, human: !!f.human, gone: f.gone ? 1 : 0, picks: Object.fromEntries(f.wids.map(w => [w, f.nodes[w] || ['q', 'r', 'f'].map(k => f.kit[w][k].id)])) });
  N.sendStart = () => {
    evs = [];
    friends.forEach(fr => {
      if (!fr.f || !fr.conn.open) return;
      const roster = G.fighters.map(f => rosterOf(fr, f));
      fr.conn.send({ t: 'start', roster, you: G.fighters.indexOf(fr.f), size: G.teamSize, ffa: !!G.ffa, war: !!G.war, map: G.map.id });
    });
    // anyone in the lobby without a place (joined too late) just waits for the next match
  };
  N.roundStart = () => { flush(); bcast(fr => ({ t: 'round', rd: G.round, sc: flipSc(fr), f: G.fighters.map(f => [r2(f.pos.x), r2(f.pos.y), r2(f.pos.z), r2(f.yaw)]) })); };
  N.roundEnd = (w, why) => { flush(); bcast(fr => ({ t: 'rend', w: flipT(fr, w), why: why || '', sc: flipSc(fr) })); };
  N.matchEnd = () => { flush(); bcast(fr => ({ t: 'mend', sc: flipSc(fr), stats: G.fighters.map(f => [f.stats.kills, f.stats.deaths, Math.round(f.stats.dmg), Math.round(f.stats.heal), f.stats.assists]) })); };
  N.backToLobby = () => { bcast(() => ({ t: 'menu' })); friends.forEach(fr => (fr.f = null)); setTimeout(pushLobby, 50); };
  function bcast(mk) { for (const fr of friends) if (fr.conn.open && fr.f) fr.conn.send(mk(fr)); }

  function fState(f) {
    if (f.gone) return 0;
    const a = f.act;
    const act = a ? [a.n || 0, a.anim || '', a.kind || '', r2(a.t), r2(a.dur), a.events ? a.events.map(e => r2(e.at)) : [], a.dash && a.dash.dir ? r2(a.dash.dir.x) : 0, a.dash && a.dash.dir ? r2(a.dash.dir.z) : 0] : 0;
    const st = {};
    for (const k in f.st) {
      const s = f.st[k]; if (!(s.t > 0)) continue;
      const o = { t: r2(s.t), m: r2(s.max || s.t) };
      if (s.mul != null) o.mul = s.mul; if (s.dps != null) o.dps = s.dps; if (s.n != null) o.n = s.n;
      st[k] = o;
    }
    return [r2(f.pos.x), r2(f.pos.y), r2(f.pos.z), r2(f.yaw), Math.round(f.hp), f.alive ? 1 : 0, f.wi,
      (f.blocking ? 1 : 0) | (f.aiming ? 2 : 0) | (f.channeling ? 4 : 0) | (f.charging ? 8 : 0) | (a && a.lockFace && !inTail(a) ? 16 : 0) | (f.hasGrit() ? 32 : 0),
      Math.round(f.stamina), Math.round(f.mana), f.potions, act, st, r2(f.velEst.x), r2(f.velEst.z), r2(f.sp || 0),
      f.wids.flatMap(w => { const c = f.cdsBy[w]; return [r2(c.q), r2(c.r), r2(c.f)]; }), r2(f.swapCd), r2(f.potionCd),
      [f.stats.kills, f.stats.deaths, Math.round(f.stats.dmg), Math.round(f.stats.heal), f.stats.assists], r2(f.aimDir.y),
      f.healing ? [Math.round(f.healing.left), Math.round(f.healing.rate)] : 0, r2(f.reload), r2(f.yOff), r2(f.axeCd), f.lineKeys()];
  }
  function flush() {
    if (!friends.some(fr => fr.f)) { evs = []; return; }
    const fs = G.fighters.map(fState);
    const pj = G.projectiles.map(p => [p.id, r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.vel.x), r2(p.vel.y), r2(p.vel.z), p.o.model || '', p.o.color || 0, p.o.scale || 1, p.o.color2 || 0, p.o.gravity || 0]);
    const e = evs; evs = [];
    for (const fr of friends) {
      if (!fr.f || !fr.conn.open) continue;
      const hz = G.hazards.map(h => [h.id, h.type, r2(h.pos.x), r2(h.pos.y), r2(h.pos.z), h.r, flipT(fr, h.owner.team), r2(h.t), h.pylon ? r2(h.hp) : 0]);
      try { fr.conn.send({ t: 's', st: G.state, sT: r2(G.stateT), rt: r2(G.roundTime), sc: flipSc(fr), rd: G.round, f: fs, pj, hz, e, a: fr.ack }); } catch (er) { }
    }
  }
  N.hostTick = (dt) => {
    if (G.state === 'matchEnd') return;
    sendAcc += dt; if (sendAcc < (G.war ? 1 / 20 : 1 / 30)) return; // (20 fighters are a lot to send)
    sendAcc = 0;
    flush();
  };

  // ---------- friend (client) ----------
  function joinGame(c, pass) {
    if (N.active) return;
    joinPass = String(pass || '').trim().slice(0, 20);
    c = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 4) { $$('mpMsg').textContent = 'Type the 4-letter room code your friend sees.'; return; }
    if (typeof Peer === 'undefined') { $$('mpMsg').textContent = 'Could not load the connection library (no internet?).'; return; }
    $$('mpMsg').textContent = 'Connecting…';
    const me0 = peer = new Peer(peerOpts());
    setTimeout(() => { if (peer === me0 && !N.active) { $$('mpMsg').textContent = `Could not reach game ${c}. Check the code, or ask the host to click Leave and Host again.`; leave(); } }, 15000);
    peer.on('open', () => {
      hostConn = peer.connect(PREFIX + c, { reliable: true });
      hostConn.on('open', () => {
        N.active = N.isClient = true; code = c; $$('mpMsg').textContent = '';
        showLobby(true); info('Connected · waiting for the host to start the match…');
        send({ t: 'hello', name: N.name, wids: G.playerWeapons, picks: pickMap(), pass: joinPass });
      });
      hostConn.on('data', fromHost);
      hostConn.on('close', hostGone);
      hostConn.on('error', hostGone);
    });
    peer.on('error', (e) => {
      $$('mpMsg').textContent = e.type === 'peer-unavailable' ? `No game with code ${c}. Check the code (the host must keep the game open).` : 'Connection problem: ' + (e.type || e.message);
      if (!N.active) leave();
    });
  }
  let joinPass = '';
  const pickMap = () => Object.fromEntries(G.playerWeapons.map(w => [w, (G.loadout[w] || []).slice(0, 40)]));
  function send(m) { if (hostConn && hostConn.open) { try { hostConn.send(m); } catch (e) { } } }
  function hostGone() {
    if (!N.isClient) return; if (N.world) return warLost();
    const was = inMatch();
    leave();
    if (was) toMenu();
    $$('mpMsg').textContent = 'The host closed the game.';
  }
  function leave() {
    if (N.isHost) for (const fr of friends) { try { fr.conn.send({ t: 'bye' }); } catch (e) { } }
    if (N.isHost) dirUnreg();
    const cl = $$('chatLog'); if (cl) cl.innerHTML = ''; GameChat.clear();
    const p = peer, w = N.world; peer = null; hostConn = null; friends = []; hostPass = ''; wTok++;
    N.active = N.isHost = N.isClient = N.world = false; lobby = null; warMsg('');
    if (p) setTimeout(() => { try { p.destroy(); } catch (e) { } }, 200);
    if (!w && !G.warPick) showLobby(false); $$('mpPlayers').innerHTML = '';
  }
  N.leave = leave;
  N.openList = () => dirStart(); // the lobby list connects only once you open the online screen

  // ---------- open lobbies list ----------
  // There is no game server. The first player who opens the game keeps the list (a well-known PeerJS id);
  // lobbies check in every 3 s, entries vanish after 12 s without a check-in. If the keeper leaves, someone
  // else takes over and the lobbies check in again. Passwords never go into the list (only "locked").
  const DIR_ID = PREFIX + 'lobby-list';
  let dirPeer = null, dirIsMe = false, dirConn = null, dirList = new Map(), shown = [];
  const MODES = { 1: '1 v 1', 2: '2 v 2', 3: '3 v 3', 8: 'Free for all', 10: 'Team war' };
  function myInfo() {
    const n = 1 + friends.filter(f => f.hello).length, mode = G.teamSize || 1;
    return { code, name: 'Lobby: ' + N.name, mode, n, max: Math.min(8, mode === 8 ? 8 : Math.max(2, mode * 2)), playing: inMatch(), locked: !!hostPass };
  }
  function cleanInfo(i) {
    if (!i || typeof i !== 'object') return null;
    const c = String(i.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); if (c.length !== 4) return null;
    return { code: c, name: esc(i.name).slice(0, 24) || 'Lobby', mode: [1, 2, 3, 8, 10].includes(+i.mode) ? +i.mode : 3, n: clamp(+i.n || 1, 1, 8), max: clamp(+i.max || 2, 2, 8), playing: !!i.playing, locked: !!i.locked };
  }
  function dirLobbies() { const now = Date.now(); for (const [k, v] of dirList) if (now - v.at > 12000) dirList.delete(k); return [...dirList.values()].map(v => v.info); }
  function dirStart() { if (typeof Peer !== 'undefined' && !dirPeer) claimDir(); }
  function claimDir() {
    const p = dirPeer = new Peer(DIR_ID, peerOpts()); dirIsMe = false;
    p.on('open', () => { if (dirPeer === p) { dirIsMe = true; dirTick(); } });
    p.on('connection', (c) => {
      c.on('data', (d) => {
        if (!d || typeof d !== 'object') return;
        if (d.t === 'reg') { const i = cleanInfo(d.info); if (i) dirList.set(i.code, { info: i, at: Date.now() }); }
        else if (d.t === 'unreg') dirList.delete(String(d.code || ''));
        try { c.send({ t: 'lobbies', list: dirLobbies() }); } catch (e) { }
      });
    });
    p.on('error', (e) => { if (e.type === 'unavailable-id' && dirPeer === p) { try { p.destroy(); } catch (er) { } dirPeer = null; useDir(); } });
    p.on('disconnected', () => { if (!p.destroyed) { try { p.reconnect(); } catch (e) { } } });
  }
  function useDir() {
    const p = dirPeer = new Peer(peerOpts()); dirIsMe = false;
    const retry = () => { if (dirPeer !== p) return; try { p.destroy(); } catch (e) { } dirPeer = null; dirConn = null; setTimeout(dirStart, 300 + Math.random() * 1500); };
    p.on('open', () => {
      const c = dirConn = p.connect(DIR_ID, { reliable: true });
      c.on('open', dirTick);
      c.on('data', (d) => { if (d && d.t === 'lobbies' && Array.isArray(d.list)) { shown = d.list.map(cleanInfo).filter(Boolean); drawGames(); } });
      c.on('close', retry); c.on('error', retry);
    });
    p.on('error', (e) => { if (e.type === 'peer-unavailable' || e.type === 'network' || e.type === 'server-error') retry(); });
  }
  function dirUnreg() { if (dirIsMe) dirList.delete(code); else if (dirConn && dirConn.open) try { dirConn.send({ t: 'unreg', code }); } catch (e) { } }
  function dirTick() {
    const mine = N.isHost && !N.world ? myInfo() : null;
    if (dirIsMe) { if (mine) dirList.set(code, { info: cleanInfo(mine), at: Date.now() }); shown = dirLobbies(); drawGames(); }
    else if (dirConn && dirConn.open) { try { dirConn.send(mine ? { t: 'reg', info: mine } : { t: 'list' }); } catch (e) { } }
  }
  setInterval(dirTick, 3000);
  function drawGames() {
    const box = $$('mpGames'); if (!box) return;
    if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // don't wipe a password being typed
    const list = shown.filter(g => !(N.isHost && g.code === code));
    if (!dirPeer) { box.innerHTML = '<div class="mpEmpty">Can\'t reach the lobby list right now. You can still join by code.</div>'; return; }
    if (!list.length) { box.innerHTML = '<div class="mpEmpty">No open lobbies right now. Create one below!</div>'; return; }
    box.innerHTML = list.map(g => `<div class="mpG"><span class="gName">${g.locked ? '🔒 ' : ''}${esc(g.name)}</span><span class="gMeta">${MODES[g.mode] || ''} · ${g.n}/${g.max} players${g.playing ? ' · match on (you join the next one)' : ''}</span>` +
      (g.locked ? `<input class="tin gPass" data-code="${g.code}" maxlength="20" placeholder="Password" autocomplete="off">` : '') +
      `<button class="btn gJoin" data-code="${g.code}"${g.n >= g.max ? ' disabled' : ''}>${g.n >= g.max ? 'Full' : 'Join'}</button></div>`).join('');
    box.querySelectorAll('.gPass').forEach(x => x.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') joinGame(x.dataset.code, x.value); }));
    box.querySelectorAll('.gJoin').forEach(b => b.onclick = () => { Sfx.init(); const pw = box.querySelector(`.gPass[data-code="${b.dataset.code}"]`); joinGame(b.dataset.code, pw ? pw.value : ''); });
  }
  N.debug = () => ({ open: !!(peer && peer.open), disconnected: !!(peer && peer.disconnected), destroyed: !!(peer && peer.destroyed), id: peer && peer.id, friends: friends.length, host: !!(hostConn && hostConn.open) });
  N.gearChanged = () => {
    if (G.world) return; // (sent when you go back to the war)
    if (N.isClient) send({ t: 'gear', name: N.name, wids: G.playerWeapons, picks: pickMap() });
    else if (N.isHost && G.state === 'menu') pushLobby();
  };

  // client-side copies of projectiles and ground hazards
  let cProj = new Map(), cHaz = new Map(); N.pylons = () => [...cHaz.values()].filter(h => h.type === 'totem' && h.t > 0);
  let seq = 0, pending = [], lastSend = 0, ack = 0, me = null;
  function clearClient() {
    for (const p of cProj.values()) scene.remove(p.mesh);
    for (const h of cHaz.values()) scene.remove(h.mesh);
    cProj.clear(); cHaz.clear(); G.fx.clear();
    for (const x of G.floats) x.el.remove(); G.floats = [];
    pending = [];
  }
  function fromHost(m) {
    if (!m || typeof m !== 'object') return;
    switch (m.t) {
      case 'lobby': lobby = m; drawPlayers(m.players, m.you); if (m.playing && G.state === 'menu') info('A match is on · you will join the next one.'); else if (G.state === 'menu') info('Connected · waiting for the host to start the match…'); break;
      case 'chat': chatAdd(String(m.from || '').slice(0, 16), cleanChat(m.text), !!m.sys); break;
      case 'full': $$('mpMsg').textContent = 'That lobby is full.'; break;
      case 'denied': { leave(); $$('mpMsg').textContent = 'Wrong password for that lobby.'; break; }
      case 'start': startClient(m); break;
      case 'seat': seatClient(m); break;
      case 'rank': rank = m.r | 0; break;
      case 'say': G.msg('', String(m.x || '').slice(0, 60), 2); break;
      case 'afk': leave(); toMenu(); warNews('You were away for a while, so you left the war.'); break;
      case 'round': roundClient(m); break;
      case 'rend': G.scores = m.sc; G.state = 'roundEnd'; showRoundEnd(m.w, m.why); break;
      case 's': snap(m); break;
      case 'mend':
        G.scores = m.sc;
        (m.stats || []).forEach((s, i) => { const f = G.fighters[i]; if (f) f.stats = { kills: s[0], deaths: s[1], dmg: s[2], heal: s[3], assists: s[4] || 0 }; });
        endMatch(); break;
      case 'menu': if (inMatch()) toMenu(); info('The host went back to the menu · waiting for the next match…'); break;
      case 'bye': hostGone(); break;
    }
  }
  function startClient(m) {
    for (const f of G.fighters) { scene.remove(f.group); if (f.trail) scene.remove(f.trail.mesh); if (f.hbox) scene.remove(f.hbox); }
    if (G.world) clearArena(); clearClient();
    G.world = !!m.world; G.flip = !!m.flip; G.war = !!m.war; G.map = useMap(scene, G.war ? 'war' : m.map === 'crags' ? 'crags' : 'temple');
    G.fighters = m.roster.map((r, i) => { const f = new Fighter(r.team, r.wids, esc(r.name), i === m.you, r.picks); f.human = r.human; f.gone = !!r.gone; return f; });
    me = G.player = G.fighters[m.you];
    takeMe();
    for (const f of G.fighters) scene.add(f.group);
    const L = m.live, keep = L && G.netPaused && $$('menu') && !$$('menu').classList.contains('hidden') && inMatch();
    G.practice = false; G.ffa = !!m.ffa; G.scores = G.ffa ? new Array(8).fill(0) : [0, 0]; G.round = 1; if (!keep) G.netPaused = false; Music.stop();
    if (!keep) $$('menu').classList.add('hidden'); $$('endScreen').classList.add('hidden'); $$('pause').classList.add('hidden'); $$('hud').classList.remove('hidden'); $$('dps').classList.add('hidden');
    buildHud();
    G.state = 'countdown'; G.stateT = 3.5; G.lastTick = 4;
    if (L) { // the war is already on: straight into it
      G.fighters.forEach((f, i) => { const p = L.p[i]; f.reset(new V3(p[0], p[1], p[2]), p[3]); f.net = null; });
      G.state = L.st; G.stateT = L.sT; G.roundTime = L.rt; G.scores = m.sc; G.camYaw = me.yaw; G.camPitch = 0.22; G.playerTarget = null; showBoard(false);
      if (L.st === 'fight') G.msg(warName(), warRules(), 3.4); else if (L.st === 'roundEnd') { G.lastWin = 'Last war:'; showBoard(true); }
    }
    if (!keep) lockPointer();
  }
  // someone's place in the war changed hands (a player came or left, or has new weapons)
  function seatClient(m) {
    if (!G.fighters[m.i] || !Array.isArray(m.p)) return;
    const mine = G.fighters[m.i] === me, f = new Fighter(m.r.team, m.r.wids, esc(m.r.name), mine, m.r.picks); f.human = m.r.human; f.gone = !!m.r.gone;
    replaceFighter(m.i, f, true); f.reset(new V3(m.p[0], m.p[1], m.p[2]), m.p[3]); f.net = null;
    if (mine) { me = f; takeMe(); G.camYaw = f.yaw; G.camPitch = 0.22; pending = []; }
  }
  const OWN = ['press', 'tryLight', 'tryJump', 'trySwap'];
  function takeMe() {
    // your key presses go to the host instead of acting here
    me.press = (type, arg) => { sendPress(type === 'heavy' ? 'heavy' : type === 'ability' ? 'ability' : type, type === 'dodge' ? [r2(arg.x), r2(arg.z)] : arg); return true; };
    me.tryLight = (held) => sendPress('light', r2(held || 0));
    me.tryJump = () => { sendPress('jump'); return false; };
    me.trySwap = () => sendPress('swap');
  }
  function roundClient(m) {
    clearClient();
    m.f.forEach((p, i) => { const f = G.fighters[i]; if (!f) return; f.reset(new V3(p[0], p[1], p[2]), p[3]); f.net = null; f.deathT = 0; f.group.rotation.x = 0; });
    G.round = m.rd; G.scores = m.sc; G.state = 'countdown'; G.stateT = 3.5; G.lastTick = 4; G.roundTime = G.war ? warTime() : G.ROUND_LEN; showBoard(false);
    if (me) { G.camYaw = me.yaw; } G.camPitch = 0.22; G.playerTarget = null;
    $$('bigMsg').className = '';
    if (G.war) G.msg(warName(), warRules(), 3.4);
    else G.msg('ROUND ' + G.round, `${G.scores[0]} - ${G.scores[1]}  ·  first to ${G.WIN_ROUNDS}`, 3.4);
  }
  function sendPress(k, a) { send({ t: 'p', k, a: a ?? null }); }
  N.giveUp = () => sendPress('giveup');
  N.sendInput = (f, lmb) => {
    const now = performance.now();
    seq++;
    pending.push({ seq, x: f.moveDir.x, z: f.moveDir.z, dt: 0 });
    if (pending.length > 240) pending.shift();
    if (now - lastSend < 15) return; lastSend = now;
    send({ t: 'i', seq, mv: [r2(f.moveDir.x), r2(f.moveDir.z)], fy: r2(f.faceYaw), ay: r2(f.aimYaw ?? f.faceYaw), ad: [r2(f.aimDir.x), r2(f.aimDir.y), r2(f.aimDir.z)], ap: [r2(f.aimPoint.x), r2(f.aimPoint.y), r2(f.aimPoint.z)], cd: f.aimRay ? [f.aimRay.x, f.aimRay.y, f.aimRay.z].map(v => +v.toFixed(4)) : null, gp: f.groundAim ? [r2(f.groundAim.x), r2(f.groundAim.y), r2(f.groundAim.z)] : null, tg: f.softTarget ? G.fighters.indexOf(f.softTarget) : -1, rmb: f.rmb ? 1 : 0, lmb: lmb ? 1 : 0, ch: f.charging ? 1 : 0 });
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden && N.isClient && me) send({ t: 'i', seq: ++seq, mv: [0, 0], fy: r2(me.faceYaw), ad: [0, 0, 1], ap: [0, 0, 0], tg: -1, rmb: 0, lmb: 0, ch: 0 }); });

  function snap(m) {
    if (!G.fighters.length || G.state === 'matchEnd' || G.state === 'menu') return;
    if (G.state === 'countdown' && m.st === 'fight') { $$('bigMsg').className = ''; G.msg('FIGHT!', '', 1); Sfx.play('round', 1); }
    G.state = m.st; G.stateT = m.sT; G.roundTime = m.rt; G.scores = m.sc; G.round = m.rd; ack = m.a || 0;
    const now = performance.now();
    m.f.forEach((s, i) => {
      const f = G.fighters[i]; if (!f || !s || f.gone) return;
      if (s[5] && !f.alive) { f.reset(new V3(s[0], s[1], s[2]), s[3]); f.deathT = 0; f.group.rotation.x = 0; if (f === me && G.war) { G.camYaw = s[3]; G.camPitch = 0.22; pending = []; } }
      if (!s[5] && f.alive) { f.alive = false; f.deathT = 0; f.act = null; f.healing = null; }
      f.net = { x: s[0], y: s[1], z: s[2], yaw: s[3], vx: s[13], vz: s[14], at: now };
      f.hp = s[4];
      if (s[6] !== f.wi) { const was = f.alive && G.state === 'fight'; f.applyWeapon(s[6]); if (f === me && was) G.onSwap(); }
      const fl = s[7];
      f.blocking = !!(fl & 1); f.aiming = !!(fl & 2); f.channeling = !!(fl & 4); if (f !== me) f.charging = !!(fl & 8); f.netLock = !!(fl & 16); f.netGrit = !!(fl & 32);
      f.stamina = s[8]; f.mana = s[9]; f.potions = s[10];
      const a = s[11];
      if (a) {
        if (!f.act || f.act.n !== a[0]) { f.act = { n: a[0], anim: a[1], kind: a[2], slow: slowOf(f.wid, a[2]), t: a[3], dur: a[4], events: (Array.isArray(a[5]) ? a[5] : []).map(at => ({ at, done: true })) }; if (a[6] || a[7]) f.act.dash = { dir: new V3(a[6], 0, a[7]) }; }
        else f.act.t = a[3];
      } else f.act = null;
      const st = {}; for (const k in s[12]) { const o = s[12][k]; st[k] = { t: o.t, max: o.m }; if (o.mul != null) st[k].mul = o.mul; if (o.dps != null) st[k].dps = o.dps; if (o.n != null) st[k].n = o.n; }
      f.st = st;
      f.sp = s[15];
      f.wids.forEach((w, j) => { const c = f.cdsBy[w]; c.q = s[16][j * 3]; c.r = s[16][j * 3 + 1]; c.f = s[16][j * 3 + 2]; });
      f.cds = f.cdsBy[f.wid];
      f.swapCd = s[17]; f.potionCd = s[18];
      f.stats = { kills: s[19][0], deaths: s[19][1], dmg: s[19][2], heal: s[19][3], assists: s[19][4] || 0 };
      if (f !== me) { const h = Math.sqrt(Math.max(0, 1 - s[20] * s[20])); f.aimDir.set(Math.sin(f.yaw) * h, s[20], Math.cos(f.yaw) * h); }
      f.healing = s[21] ? { left: s[21][0], rate: s[21][1] } : null;
      f.reload = s[22]; f.yOff = s[23]; f.axeCd = s[24] || 0; f.netLine = String(s[25] || '');
    });
    // projectiles
    const seen = new Set();
    for (const p of m.pj) {
      seen.add(p[0]);
      let c = cProj.get(p[0]);
      if (!c) {
        const o = { model: p[7], color: p[8], scale: p[9], color2: p[10] };
        c = { mesh: G.fx.projMesh(o), o, pos: new V3(), vel: new V3(), grav: p[11], trail: 0 }; scene.add(c.mesh); cProj.set(p[0], c);
      }
      c.pos.set(p[1], p[2], p[3]); c.vel.set(p[4], p[5], p[6]);
    }
    for (const [id, c] of cProj) if (!seen.has(id)) { scene.remove(c.mesh); cProj.delete(id); }
    // ground hazards
    const hs = new Set();
    for (const h of m.hz) {
      hs.add(h[0]);
      let c = cHaz.get(h[0]);
      if (!c) { const pos = new V3(h[2], h[3], h[4]); c = { type: h[1], pos, r: h[5], t: h[7], mesh: G.hazardMesh(h[1], pos, h[5], h[6]) }; scene.add(c.mesh); cHaz.set(h[0], c); }
      c.t = h[7]; if (h[1] === 'totem') c.mesh.userData.hp = h[8] ?? 1;
    }
    for (const [id, c] of cHaz) if (!hs.has(id)) { scene.remove(c.mesh); cHaz.delete(id); }
    // events
    for (const ev of m.e) {
      try { play(ev); } catch (er) { }
    }
  }
  function play(ev) {
    const [type, ...raw] = ev; const a = raw.map(dec);
    switch (type) {
      case 'fx': {
        const [name, ...args] = a;
        if (!FXN.includes(name) || !args[0]) return; // (the first argument is always a place or a fighter)
        G.fx[name](...args);
        if (name === 'explosion' && args[0] && camera.position.distanceTo(args[0]) < 14) G.shake = Math.min(1, G.shake + 0.3);
        break;
      }
      case 'snd': if (a[2]) sfxPlay.call(Sfx, a[0], a[1], a[2]); break;
      case 'fl': {
        const [f, text, cls0, src] = a; if (!f) return;
        let cls = cls0;
        if (cls === 'mine' || cls === 'taken' || cls === 'other') cls = src === me ? 'mine' : f === me ? 'taken' : 'other';
        G.float(f, text, cls);
        break;
      }
      case 'hit': {
        const [src, tgt, blocked] = a; if (!tgt) return;
        tgt.flash = 1; if (blocked) tgt.blockHit = 1; tgt.lastDmgT = G.time; if (src && src.act && src.act.kind !== 'ability' && MELEE[src.wid]) src.catchT = 0.05; // the blade bites on a friend's screen too
        if (src === me) { G.hitmarker(); G.playerTarget = tgt; G.playerTargetT = G.time; }
        if (tgt === me) { G.shake = Math.min(1, G.shake + (blocked ? 0.1 : 0.3)); G.hurtFlash(); }
        break;
      }
      case 'feed': {
        const [src, tgt] = a; if (!tgt) return;
        G.feed(src, tgt);
        if (tgt === me) { G.specIdx = 0; G.msg('YOU DIED', G.war ? `Back at your camp in ${WAR.respawn} s` : 'Spectating your team', 2.5); }
        break;
      }
    }
  }

  // one frame on a friend's screen: everything is drawn from what the host sent, your own movement is predicted
  function puppet(f, dt, now) {
    if (!f.alive) {
      f.deathT += dt; f.showFlash(dt);
      const k = Math.min(1, f.deathT * 2.5);
      f.group.rotation.x = -Math.PI / 2 * 0.95 * (1 - Math.pow(1 - k, 3));
      f.stars.visible = f.rootFx.visible = f.aura.visible = false; if (f.woundM) f.woundM.visible = false; if (f.blob) f.blob.visible = false;
      f.group.position.copy(f.pos);
      if (f.deathT > 3) f.setOpacity(Math.max(0, 1 - (f.deathT - 3)));
      return;
    }
    for (const k in f.st) f.st[k].t -= dt;
    for (const w in f.cdsBy) { const c = f.cdsBy[w]; for (const k in c) c[k] = Math.max(0, c[k] - dt); }
    f.potionCd = Math.max(0, f.potionCd - dt); f.swapCd = Math.max(0, f.swapCd - dt); f.reload = Math.max(0, f.reload - dt); f.axeCd = Math.max(0, f.axeCd - dt);
    if (f.act) f.act.t += dt * pace(f.act);
    const n = f.net;
    if (n) {
      const kk = 1 - Math.exp(-dt * 18);
      if (f === me) {
        // where the host has you, plus the moves you made that it hasn't seen yet
        while (pending.length && pending[0].seq <= ack) pending.shift();
        if (pending.length) pending[pending.length - 1].dt += dt;
        const p = new V3(n.x, n.y, n.z), sp = f.sp || 0;
        for (const q of pending) { p.x += q.x * sp * q.dt; p.z += q.z * sp * q.dt; }
        Phys.pylons(p, f.radius); Phys.resolve(p, f.radius);
        const err = Math.hypot(p.x - f.pos.x, p.z - f.pos.z);
        const k2 = err > 3 ? 1 : 1 - Math.exp(-dt * 25);
        f.pos.x += (p.x - f.pos.x) * k2; f.pos.z += (p.z - f.pos.z) * k2; f.pos.y += (n.y - f.pos.y) * kk;
        if (f.netLock || f.has('stun') || !f.alive) f.yaw += wrapAngle(n.yaw - f.yaw) * kk;
        else f.yaw += turnStep(wrapAngle(f.faceYaw - f.yaw), dt);
      } else {
        const age = Math.min(0.15, (now - n.at) / 1000);
        const tx = n.x + n.vx * age, tz = n.z + n.vz * age;
        if (Math.hypot(tx - f.pos.x, tz - f.pos.z) > 4) { f.pos.set(tx, n.y, tz); }
        f.pos.x += (tx - f.pos.x) * kk; f.pos.z += (tz - f.pos.z) * kk; f.pos.y += (n.y - f.pos.y) * kk;
        f.yaw += wrapAngle(n.yaw - f.yaw) * kk;
      }
    }
    f.velEst.set((f.pos.x - f.prevPos.x) / Math.max(dt, 1e-3), 0, (f.pos.z - f.prevPos.z) / Math.max(dt, 1e-3));
    f.prevPos.copy(f.pos);
    if (f.chip == null || f.chip < f.hp) f.chip = f.hp;
    else if (G.time - (f.lastDmgT || 0) > 0.45) f.chip = Math.max(f.hp, f.chip - f.maxHp * 0.7 * dt);
    f.animate(dt);
  }
  N.clientUpdate = (dt) => {
    const now = performance.now();
    if (N.world && hostConn && now - lastWord > 6000) return warLost(); // (the host's PC or connection is gone)
    G.stateT -= dt;
    if (G.state === 'countdown') {
      const n = Math.ceil(G.stateT);
      if (n < G.lastTick && n > 0 && n <= 3) { G.lastTick = n; Sfx.play('tick', 1); $$('bigMsg').className = ''; G.msg(String(n), 'Get ready', 1); }
    }
    if (G.state === 'fight') { playerControl(dt); G.roundTime -= dt; }
    else if (me) { me.moveDir.set(0, 0, 0); if (me.alive) N.sendInput(me, false); }
    for (const f of G.fighters) if (!f.gone) puppet(f, dt, now);
    for (const c of cProj.values()) {
      c.vel.y -= c.grav * dt; c.pos.addScaledVector(c.vel, dt); c.mesh.position.copy(c.pos);
      if (!isBall(c.o.model)) { if (c.vel.lengthSq() > 1e-6) flyTurn(c.mesh, c.vel); }
      else { c.trail -= dt; if (c.trail <= 0) { c.trail = 0.02; G.fx.particle(c.pos, new V3(rand(-0.5, 0.5), rand(0, 1), rand(-0.5, 0.5)), pick([c.o.color, c.o.color2 || 0xffb040]), (c.o.model === 'bomb' ? 0.045 : 0.1) * (c.o.scale || 1), 0.3, -1); } }
    }
    for (const h of cHaz.values()) { h.t -= dt; G.hazardFx(h, dt); }
    G.fx.update(dt);
    drawHitboxes();
    updateCamera(dt);
    updateHud(dt);
  };

  // ---------- the open war: always on ----------
  // One well-known place on the introducer (warId). Whoever finds nobody there opens it and their browser runs the war,
  // everyone after that walks straight in and takes a bot's place. When the one running it leaves, the next player in line carries
  // on from what is on their screen (places, score, numbers) and the others come back to their own fighter.
  // The empty war is a second place of the same kind, where nobody's seat is filled by a bot.
  const warId = () => PREFIX + (G.empty ? 'empty-war-' : 'open-war-') + room;
  let wTok = 0, rank = 0, lastWord = 0, room = 1, gearSent = '';
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const gearNow = () => JSON.stringify([G.playerWeapons, pickMap()]);
  function warMsg(t) { const el = $$('warMsg'); if (el) el.textContent = t; }
  function warNews(t) { const el = $$('homeMsg'); if (el) { el.textContent = t; setTimeout(() => { el.textContent = ''; }, 12000); } }
  const inCamp = (f) => f.alive && d2(f.pos, G.map.spawns(campOf(f.team), 4).p) < 14 && !G.fighters.some(e => e.alive && e.team !== f.team && d2(e.pos, f.pos) < 22);
  function sendSeat(f) { const i = G.fighters.indexOf(f); for (const fr of friends) if (fr.f && fr.live && fr.conn.open) fr.conn.send({ t: 'seat', i, r: rosterOf(fr, f), p: [r2(f.pos.x), r2(f.pos.y), r2(f.pos.z), r2(f.yaw)] }); }
  function sendRanks() { friends.filter(fr => fr.live).forEach((fr, r) => { if (fr.conn.open) fr.conn.send({ t: 'rank', r }); }); }
  function say(x) { G.msg('', x, 2); for (const fr of friends) if (fr.live && fr.conn.open) fr.conn.send({ t: 'say', x }); }
  function sitDown(i, f, keep) { flush(); replaceFighter(i, f, keep); const s = G.map.spawns(campOf(f.team), Math.floor(Math.random() * 10)); f.reset(s.p, s.yaw); f.safeT = G.time + WAR.safe; }
  function botSeat(i) {
    if (emptyWar()) { const f = vacant(G.fighters[i].team); sitDown(i, f); sendSeat(f); return; }
    const o = G.fighters[i], used = new Set(G.fighters.map(f => f.name)), f = new Fighter(o.team, botLoadout(new Set(G.fighters.filter(x => x.team === o.team).map(x => x.wids[0]).slice(0, 5))), BOT_NAMES.find(n => !used.has(n)) || 'Soldier', false);
    new Bot(f, 'normal'); sitDown(i, f); sendSeat(f);
  }
  // The empty war has no bots to even things out: when one side has two players more, the last one to join it changes sides,
  // at once if there is nobody to fight, otherwise with the next life. (Never the one running the war.)
  function evenTeams() {
    if (G.fighters.some(f => f.back)) return;
    const n = [0, 1].map(t => G.fighters.filter(f => f.human && f.team === t).length), t = n[0] > n[1] ? 0 : 1; if (n[t] - n[1 - t] < 2) return;
    const fr = friends.filter(x => x.live && x.f && x.f.team === t && (n[1 - t] === 0 || (!x.f.alive && x.f.deathT > WAR.respawn - 0.2))).pop(); if (!fr) return;
    const old = fr.f, stats = old.stats; fr.f = null; botSeat(G.fighters.indexOf(old)); seatFriend(fr, -1, stats);
  }
  function seatFriend(fr, want, stats) {
    let f = G.fighters[want];
    if (f && f.back && f.name === fr.name && f.wids.join() === fr.wids.join()) { f.back = 0; f.isPlayer = f.human = true; f.dmgMul = 1; } // back in their own place after a change of host
    else {
      const humans = [0, 1].map(t => G.fighters.filter(x => x.human && x.team === t).length), team = humans[0] <= humans[1] ? 0 : 1;
      const o = G.fighters.filter(x => x.team === team && !x.human && !x.back).sort((a, b) => a.alive - b.alive || a.stats.kills - b.stats.kills)[0];
      if (!o) { fr.conn.send({ t: 'full' }); dropFriend(fr); return; }
      f = new Fighter(team, fr.wids.slice(), fr.name, true, fr.picks); f.human = true; sitDown(G.fighters.indexOf(o), f); if (stats) f.stats = stats; sendSeat(f); say(stats ? `${fr.name} changed sides to even the teams` : `${fr.name} joined the war`);
    }
    fr.f = f; fr.team = f.team; fr.inp = null; fr.inpAt = performance.now(); fr.q = []; fr.gearNew = false; new RemoteCtrl(f, fr); flush();
    fr.live = true;
    fr.conn.send({ t: 'start', roster: G.fighters.map(x => rosterOf(fr, x)), you: G.fighters.indexOf(f), size: WAR.size, war: true, world: 1, map: G.map.id, flip: !!G.flip !== (f.team === 1), sc: flipSc(fr), live: { st: G.state, sT: r2(G.stateT), rt: r2(G.roundTime), p: G.fighters.map(x => [r2(x.pos.x), r2(x.pos.y), r2(x.pos.z), r2(x.yaw)]) } });
    sendRanks();
  }
  // new weapons arrive with your next life
  N.regear = (f) => {
    const fr = friends.find(x => x.f === f), i = G.fighters.indexOf(f);
    if (f === G.player && G.gearNew) { G.gearNew = false; const n = new Fighter(f.team, G.playerWeapons.slice(), f.name, true); n.human = true; sitDown(i, n, true); sendSeat(n); return n; }
    if (fr && fr.gearNew) { fr.gearNew = false; const n = new Fighter(f.team, fr.wids.slice(), fr.name, true, fr.picks); n.human = true; sitDown(i, n, true); fr.f = n; new RemoteCtrl(n, fr); sendSeat(n); return n; }
    return f;
  };
  N.applyGear = () => {
    const now = gearNow(); if (now === gearSent || !G.player) return; gearSent = now;
    G.msg('', 'Your new weapons come with your next life (at once if you are in your camp)', 3);
    if (N.isClient) send({ t: 'gear', name: N.name, wids: G.playerWeapons, picks: pickMap() });
    else { G.gearNew = true; if (inCamp(G.player)) respawn(G.player); }
  };
  N.worldTick = () => {
    const now = performance.now(); if (emptyWar() && N.isHost) evenTeams();
    for (let i = 0; i < G.fighters.length; i++) { const f = G.fighters[i]; if (f.back && G.time > f.back) botSeat(i); } // did not come back
    for (const fr of friends.slice()) if (fr.live && now - fr.inpAt > 60000) { try { fr.conn.send({ t: 'afk' }); } catch (e) { } dropFriend(fr); setTimeout(() => { try { fr.conn.close(); } catch (e) { } }, 500); }
  };
  // carry the war on from what is on this screen
  function takeOver() {
    clearClient(); G.projectiles = []; G.hazards = []; G.timers = []; friends = []; evs = []; N.isClient = false; G.gearNew = false;
    for (const f of G.fighters) {
      f.net = null; f.act = null; f.buffer = null; f.st = {}; f.healing = null; f.hurtBy = {}; f.netLock = f.netGrit = false; f.moveDir.set(0, 0, 0); f.dmgMul = 1; f.ctrl = null;
      if (f === me) { for (const k of OWN) delete f[k]; f.isPlayer = f.human = true; }
      else { if (f.human) f.back = G.time + 15; f.human = f.isPlayer = false; if (!emptyWar()) new Bot(f, 'normal'); }
    }
    G.player = me;
  }
  function warLost() {
    const p = peer, r = rank, seat = G.fighters.indexOf(me); peer = null; hostConn = null; if (p) setTimeout(() => { try { p.destroy(); } catch (e) { } }, 100);
    G.msg('', 'The player running the war left · carrying on…', 3);
    if (r === 0) { takeOver(); enterWar({ hostFirst: true, seat }, 500); } else enterWar({ seat }, 1200 + 700 * r);
  }
  function tryJoinWar(tok, seat) {
    return new Promise((res) => {
      const p = new Peer(peerOpts()); let done = false;
      const fin = (r) => { if (done) return; done = true; clearTimeout(tm); if (r !== 'ok') try { p.destroy(); } catch (e) { } res(r); }, tm = setTimeout(() => fin('dead'), 7000);
      p.on('error', (e) => fin(e.type === 'peer-unavailable' ? 'none' : 'net'));
      p.on('open', () => {
        const c = p.connect(warId(), { reliable: true }); gearSent = gearNow();
        c.on('open', () => c.send({ t: 'hello', name: N.name, wids: G.playerWeapons, picks: pickMap(), seat }));
        c.on('data', (d) => {
          if (done) { if (hostConn === c) { lastWord = performance.now(); fromHost(d); } return; }
          if (!d || d.t === 'full') return fin('full'); if (d.t !== 'start') return; if (tok !== wTok) return fin('stop');
          done = true; clearTimeout(tm); peer = p; hostConn = c; N.active = N.isClient = N.world = true; N.isHost = false; lastWord = performance.now(); fromHost(d); res('ok');
        });
        const end = () => { if (hostConn === c) warLost(); else fin('dead'); }; c.on('close', end); c.on('error', end);
      });
    });
  }
  function tryHostWar(tok) {
    return new Promise((res) => {
      const p = new Peer(warId(), peerOpts()); let done = false;
      const fin = (r) => { if (done) return; done = true; clearTimeout(tm); if (r !== 'ok') try { p.destroy(); } catch (e) { } res(r); }, tm = setTimeout(() => fin('net'), 8000);
      p.on('error', (e) => fin(e.type === 'unavailable-id' ? 'taken' : 'net'));
      p.on('open', () => {
        if (done) return; if (tok !== wTok) return fin('stop');
        if (N.isClient) takeOver(); peer = p; friends = []; N.active = N.isHost = N.world = true; N.isClient = false; wireHost(p); fin('ok');
      });
    });
  }
  async function enterWar(o, wait) {
    const tok = ++wTok; let stuck = 0, apart = false; if (wait) await sleep(wait);
    if (typeof Peer !== 'undefined') for (let k = 0; k < 14; k++) {
      if (tok !== wTok) return;
      if (!(o.hostFirst && k < 4)) {
        const r = await tryJoinWar(tok, o.seat); if (tok !== wTok || r === 'ok' || r === 'stop') return;
        if (r === 'full') { room++; continue; } if (r === 'net') break; if (r === 'dead' && ++stuck >= 2) { // it is there, but no link to it comes about
          if (!o.apart && !inMatch()) return cantReach();
          room++; stuck = 0; apart = true;
        }
      }
      const h = await tryHostWar(tok); if (tok !== wTok || h === 'stop') return;
      if (h === 'ok') { openWar(); if (apart) setTimeout(() => { if (N.world) G.msg('A SEPARATE WAR', 'The one your friends may be in could not be reached', 7); }, 5500); return; } if (h === 'net') break;
      await sleep(500 + Math.random() * 500);
    }
    if (tok !== wTok) return;
    if (N.isClient) takeOver(); N.active = N.isHost = false; openWar(); G.msg('NO CONNECTION', emptyWar() ? 'Nobody can join you right now' : 'You are playing with bots only', 4);
  }
  function openWar() { if (inMatch()) return; G.world = true; gearSent = gearNow(); G.gearNew = false; startMatch(); G.player.name = N.name || 'You'; }
  // Two browsers sometimes cannot reach each other (strict networks, VPNs; there is no relay server to help out). Say so instead of quietly opening a second war.
  function cantReach() {
    const el = $$('warMsg'); if (!el) return;
    el.innerHTML = '<div class="warNo"><b>The war is running, but your connection cannot reach it.</b><br>A VPN or a strict network, on your side or on the side of the player running it, is the usual cause. Try with the VPN off or on another network, or ask that player to do the same.<br><button class="btn sm" id="warRetry">Try again</button> <button class="btn sm" id="warApart">Play in a separate war</button></div>';
    $$('warRetry').onclick = () => N.joinWar(); $$('warApart').onclick = () => N.joinWar(true); el.scrollIntoView({ block: 'nearest' });
  }
  let joining = false;
  N.joinWar = async (apart) => {
    if (joining || N.active) return; joining = true; room = 1; warMsg('Looking for the war…'); const slow = setTimeout(() => { if (joining) warMsg('The war is there, still trying to connect…'); }, 6000);
    try { await enterWar({ apart: apart === true }); } finally { joining = false; clearTimeout(slow); if (!$$('warRetry')) warMsg(''); }
  };
  N.warInfo = () => ({ room, rank, host: N.isHost, friends: friends.length });

  // ---------- menu wiring ----------
  N.setupMenu = () => {
    if (!N.name) N.name = 'Player' + Math.floor(Math.random() * 90 + 10);
    const nm = $$('mpName'); nm.value = N.name;
    nm.oninput = () => { N.name = esc(nm.value) || 'Player'; saveSettings(); };
    $$('hostBtn').onclick = () => { Sfx.init(); hostGame(); };
    $$('joinBtn').onclick = () => { Sfx.init(); joinGame($$('mpCode').value, $$('mpCodePass').value); };
    $$('mpCode').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') joinGame($$('mpCode').value, $$('mpCodePass').value); });
    for (const id of ['mpName', 'mpPass', 'mpCodePass']) $$(id).addEventListener('keydown', (e) => e.stopPropagation());
    $$('chatSend').onclick = chatSend;
    $$('chatText').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') chatSend(); });
    const hi = $$('mpHideIp'); hi.checked = N.hideIp; hi.onchange = () => { N.hideIp = hi.checked; saveSettings(); };
    if (RELAY_OK) $$('mpHideIpRow').style.display = '';
    $$('mpLeave').onclick = () => { leave(); if (typeof showPage === 'function') showPage('pgOnline'); };
    document.querySelectorAll('.modeBtn').forEach(b => b.addEventListener('click', () => { if (N.isHost) pushLobby(); }));
    window.addEventListener('beforeunload', () => { if (N.active) leave(); });
    // the host keeps the fight running even when its tab is in the background
    try {
      const wk = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' })));
      wk.onmessage = () => { if (N.isHost && inMatch() && performance.now() - (G.lastRaf || 0) > 60) stepFrame(performance.now()); }; // (Chrome stops drawing hidden or covered tabs)
    } catch (e) { }
  };
  return N;
})();
