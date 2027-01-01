'use strict';
// Multiplayer with friends. One player HOSTS: their browser runs the real fight (all hits, damage, bots).
// Friends JOIN with a 4-letter room code: their browser sends its keys / mouse aim to the host and draws
// what the host sends back ~30 times a second (fighters, projectiles, ground hazards, effects, sounds).
// Connection: PeerJS (WebRTC, browser to browser; peerjs.com only introduces the two browsers, and relays
// if a router blocks a direct link). Nothing else is sent anywhere.
const Net = (() => {
  // RELAY_OK: false keeps 'Hide my IP' off and its checkbox hidden (it would send every match of that player through the relay)
  const RELAY_OK = false;
  const N = { ac: false, ho: false, cl: false, qu: null, mute: 0, name: '', hideIp: false };
  // "Hide my IP": only relayed connections (TURN). The other players then only ever see the relay server's address.
  // The relay (Cloudflare TURN) helps when two browsers cannot reach each other: they always try the direct way first. A small gatekeeper
  // (dev/relay/worker.mjs) gives each browser a login for a few hours, and none once the month's data limit is reached; then only the direct way is left.
  const RELAY_URL = 'https://relay.obeythepapaya.workers.dev/', STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  const ICE = N.ice = { iceServers: STUN, sdpSemantics: 'unified-plan' }; // (PeerJS reads this object each time it opens a link, so a login that comes later still counts)
  let relayTill = 0, relayBusy = null;
  function getRelay() { // -> resolves when there is an answer, never fails
    if (relayBusy) return relayBusy; if (Date.now() < relayTill || !RELAY_URL) return Promise.resolve();
    const ab = new AbortController(), tm = setTimeout(() => ab.abort(), 4000);
    return relayBusy = fetch(RELAY_URL, { signal: ab.signal, credentials: 'omit', referrerPolicy: 'origin' }).then(r => r.json()).then(d => {
      const l = (Array.isArray(d.iceServers) ? d.iceServers : []).map(x => ({ ...x, urls: [].concat(x.urls).filter(u => /^turns?:/.test(u) && !/:53\b/.test(u)) })).filter(x => x.urls.length && x.username);
      ICE.iceServers = STUN.concat(l); N.relay = l.length ? 'ready' : d.closed || 'none'; relayTill = Date.now() + (l.length ? d.ttl * 500 : 60000); // (a new login after half its time)
    }).catch(() => { N.relay = 'none'; relayTill = Date.now() + 30000; }).finally(() => { clearTimeout(tm); relayBusy = null; });
  }
  // in the queue: looking for a duel, a 3v3 or a big battle, or waiting for the others to come. The class is locked from the click on PLAY until the match is over (user, 2026-12-31)
  let joining = 0; Object.defineProperty(N, 'queued', { get: () => !!(N.qu || N.looking || joining) && G.state !== 'matchEnd' && !inMatch() });
  for (const [k, w, no] of [['active', 'ac', false], ['isHost', 'ho', false], ['isClient', 'cl', false], ['q', 'qu', null]]) Object.defineProperty(N, k, { get: () => (G.warm ? no : N[w]) }); // (see startNow)
  setInterval(() => { if (N.ac) getRelay(); }, 60000); // (whoever runs a war for hours keeps a login that works)
  const relaySoon = () => Promise.race([getRelay(), new Promise(r => setTimeout(r, 2500))]); // before joining: wait for it a moment, not longer
  const peerOpts = () => { getRelay(); return { debug: 0, config: RELAY_OK && N.hideIp ? { ...ICE, iceTransportPolicy: 'relay' } : ICE }; };
  let hostPass = '';
  const PREFIX = 'superpapaya-arena-v2-';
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
  const inMatch = () => G.state !== 'menu' && !G.warm; // (a warm-up is not a match: see startNow)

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
    if (!N.ho || N.mute || !friends.length || !inMatch()) return;
    evs.push([type, ...args.map(enc)]);
  };
  // every visual effect call made on the host is repeated on friends' screens (only the outer call: an explosion's own sparks come with it)
  const FXN = ['particle', 'burst', 'slash', 'cone', 'ring', 'explosion', 'tracer', 'shot', 'tell', 'gritHit', 'telegraph', 'pillar', 'flame', 'smoke', 'dust', 'heal', 'zone', 'spike', 'blizzard', 'tether', 'rift', 'howl', 'crack', 'rocks', 'quake', 'crater', 'erupt', 'hitStar', 'whirl', 'vortex', 'gravPuck', 'gravBall', 'gravPop', 'reap', 'chain', 'shards', 'healPool', 'pylonHit', 'iceCrust', 'megaSpike', 'hail', 'meteor', 'gale', 'fireRing', 'leapLand', 'maelstrom', 'roarWave', 'lifeBeam', 'hallow', 'lifeLink', 'lantern', 'dawn'];
  let depth = 0;
  for (const m of FXN) {
    const orig = Effects.prototype[m]; if (!orig) continue;
    Effects.prototype[m] = function (...a) {
      if (depth === 0) { const id = Dye.now || Dye.id(); N.rec(id ? 'fx:' + id : 'fx', m, ...a); } // (with the skin of whoever does it)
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
    const t = cleanChat(text); if (!t || !N.ac) return false;
    if (N.ho) { chatAdd(N.name, t); bcastChat(N.name, t); } else send({ t: 'chat', text: t });
    return true;
  };

  // ---------- lobby UI ----------
  const $$ = (id) => document.getElementById(id);
  function info(t) { const el = $$('mpInfo'); if (el) el.innerHTML = t; }
  function showLobby(on) {
    $$('mpLobby').classList.toggle('hidden', !on); $$('mpStart').classList.toggle('hidden', on);
    $$('mpStartBtn').style.display = N.ho ? '' : 'none';
    $$('mpWait').style.display = N.cl ? '' : 'none';
    $$('mpLobbyTitle').textContent = N.ho ? 'Your lobby' : 'Lobby'; if (!N.ho) { $$('mpLink').style.display = $$('mpFillRow').style.display = 'none'; }
    // Practice has no place online
    if (N.ac && G.teamSize === 0) { G.teamSize = 1; document.querySelectorAll('.modeBtn').forEach(x => x.classList.toggle('sel', x.dataset.n === '1')); }
    if (typeof showPage === 'function') showPage(G.menuPage === 'pgGear' && on ? 'pgGear' : 'pgOnline');
  }
  const hf = () => friends.filter(fr => fr.hello); // (in the order of the list everyone sees)
  function lobbyList() {
    const me = { name: N.name, team: 0, wids: G.playerWeapons.slice(), host: true };
    return [me, ...friends.filter(fr => fr.hello).map(fr => ({ name: fr.name, team: fr.team, wids: fr.wids }))];
  }
  function drawPlayers(list, myIdx) {
    const box = $$('mpPlayers'); if (!box) return;
    const col = (team) => {
      const rows = list.map((p, i) => ({ p, i })).filter(x => x.p.team === team).map(({ p, i }) => {
        const canMove = !p.host && (N.ho || i === myIdx);
        return `<div class="mpP${i === myIdx ? ' me' : ''}">${p.wids.map(w => WEAPONS[w] ? wIc(w) : '').join('')} <b>${esc(p.name)}</b>${p.host ? ' <span class="mpTag">host</span>' : ''}${canMove ? ` <button class="mpSw" data-i="${i}" title="Switch team">⇄</button>` : ''}</div>`;
      }).join('') || `<div class="mpP dim">${(N.ho ? G.teamSize : lobby && lobby.size) === 3 ? 'open places fill up by themselves' : 'bots'}</div>`;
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
      if (N.ho) { const fr = hf()[i - 1]; if (fr) { fr.team = 1 - fr.team; pushLobby(); } }
      else send({ t: 'team', team: 1 - list[i].team });
    });
  }
  function pushLobby() {
    const list = lobbyList();
    const Q = N.qu, q = Q ? { m: Q.mode, left: Math.max(0, Math.round((Q.at - performance.now()) / 1000)) } : null;
    hf().forEach((fr, j) => { if (fr.conn.open) fr.conn.send({ t: 'lobby', players: list, you: j + 1, size: G.teamSize, playing: inMatch(), q }); });
    if (Q) return drawQueue(list, 0, inMatch());
    $$('mpStartBtn').textContent = G.teamSize === 3 && fillOn() ? 'FIND A 3V3 MATCH' : 'START MATCH'; $$('mpFillRow').style.display = G.teamSize === 3 ? '' : 'none'; $$('mpLink').style.display = '';
    drawPlayers(list, 0);
    info(`${N.pal ? 'Your friend code' : 'Lobby code'} <span class="mpCode">${code}</span>${N.pal ? 'Up to 3 of you can play together' : ''}${hostPass ? ' (locked: friends need the password)' : ''}`);
  }

  // ---------- host ----------
  function hostGame() {
    if (N.ac || N.looking) return;
    if (typeof Peer === 'undefined') { $$('mpMsg').textContent = 'Could not load the connection library (no internet?).'; return; }
    code = Array.from({ length: 4 }, () => CODE_CH[Math.floor(Math.random() * CODE_CH.length)]).join('');
    hostPass = String($$('mpPass').value || '').trim().slice(0, 20);
    $$('mpMsg').textContent = 'Opening a lobby…';
    peer = new Peer(PREFIX + code, peerOpts());
    peer.on('open', () => {
      N.ac = N.ho = true; $$('mpMsg').textContent = '';
      showLobby(true); pushLobby();
    });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') { peer.destroy(); peer = null; hostGame(); return; } // code taken: roll another
      if (!N.ac) { $$('mpMsg').textContent = 'Could not open a room: ' + (e.type || e.message); peer.destroy(); peer = null; }
    });
    wireHost(peer);
  }
  function wireHost(me0, pal) { // pal: the door behind your friend code
    // lost the introducer (peerjs.com): friends already in stay connected, but new ones can't find the room until it reconnects
    const tryRe = () => { if (mine() && me0.disconnected && !me0.destroyed) { try { me0.reconnect(); } catch (e) { } } };
    me0.on('disconnected', tryRe);
    const mine = () => peer === me0 || qPeer === me0 || (pal && palDoor === me0);
    const iv = setInterval(() => { if (!mine()) clearInterval(iv); else tryRe(); }, 5000);
    me0.on('connection', (conn) => {
      if (pal && peer !== me0 && !palLobby(me0)) { conn.on('open', () => { conn.send({ t: 'busy', name: N.name }); setTimeout(() => { try { conn.close(); } catch (e) { } }, 600); }); return; } // (in a fight or on the way into one: they try again by themselves)
      if (!mine()) return conn.close();
      const fr = { pub: me0 === qPeer, conn, name: 'Friend', team: 0, wids: ['sns', 'musket'], picks: {}, look: 'std', f: null, inp: null, inpAt: 0, q: [], ack: 0, hello: false };
      let came = false; setTimeout(() => { // (only in a war: there the other one is told the same thing on their side)
        if (came || peer !== me0 || !N.world || performance.now() - (wireHost.told || -1e9) < 60000) return; wireHost.told = performance.now();
        G.msg('', 'Someone tried to join, but your connections could not reach each other (a VPN on either side often causes this)', 8);
      }, 12000);
      conn.on('open', () => {
        came = true;
        if (friends.length >= (N.world ? WAR_FRIENDS : MAX_FRIENDS) || (pal && friends.filter(x => !x.pub).length >= PALS)) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500); return; }
        friends.push(fr);
      });
      conn.on('data', (d) => fromFriend(fr, d));
      conn.on('close', () => dropFriend(fr));
      conn.on('error', () => dropFriend(fr));
    });
  }
  function fromFriend(fr, d) {
    if (!d || typeof d !== 'object') return; fr.quiet = 0; if (N.away && fr.f && N.away.f === fr.f) isBack(fr);
    switch (d.t) {
      case 'hb': fr.hb = true; break;
      case 'bye': dropFriend(fr); break; // (they said goodbye: no need to wait until the line goes dead)
      case 'took': if (duel() && fr.f) goBack(mid, Date.now() + BACK); break; // (they had not heard from this computer for a while and carry the duel on: go in there)
      case 'room?': { // the leader of a group of friends asks for places on one team
        const k = clamp(d.n | 0, 1, 3), t = N.qu ? (seats(0) <= seats(1) ? [0, 1] : [1, 0]).find(x => N.qu.mode - seats(x) >= k) : undefined;
        if (t !== undefined) N.qu.res.push({ party: String(d.party || ''), n: k, team: t, until: performance.now() + 15000 });
        if (N.qu && t !== undefined && !inMatch()) N.qu.at = Math.max(N.qu.at, performance.now() + 8000);
        try { fr.conn.send({ t: 'room', ok: t !== undefined }); } catch (e) { } break;
      }
      case 'load': fr.load = d.n ? performance.now() : 0; break; // (still building pictures: the countdown waits for them too, warm.js)
      case 'hello': case 'gear':
        if (d.name != null) fr.name = Names.clean(d.name);
        fr.look = Look.clean(d.look); if (okWids(d.wids)) { fr.wids = d.wids.slice(); fr.picks = okPicks(d.picks, fr.wids); }
        if (N.world) { if (d.t === 'hello' && !fr.hello) { fr.hello = true; seatFriend(fr, d.seat); } else if (d.t === 'gear' && fr.f) { fr.gearNew = true; if (inCamp(fr.f)) respawn(fr.f); } break; }
        if (d.t === 'hello' && !fr.hello) {
          if (hostPass && String(d.pass || '') !== hostPass) { // locked lobby: wrong password
            try { fr.conn.send({ t: 'denied' }); } catch (e) { }
            setTimeout(() => { try { fr.conn.close(); } catch (e) { } }, 400); dropFriend(fr); return;
          }
          if (N.qu) {
            const r = N.qu.res.find(x => x.party && x.party === d.party && x.n > 0 && x.until > performance.now()); if (r) { r.n--; fr.team = r.team; }
            else { const [s0, s1] = [seats(0), seats(1)], m = N.qu.mode; if (s0 >= m && s1 >= m) { fr.conn.send({ t: 'full' }); setTimeout(() => { try { fr.conn.close(); } catch (e) { } }, 500); dropFriend(fr); return; } fr.team = s0 <= s1 ? 0 : 1; }
          }
          fr.hello = true;
          chatAdd('', `${fr.name} joined`, true); bcastChat('', `${fr.name} joined`, true);
          const n0 = 1 + friends.filter(x => x !== fr && x.team === 0).length, n1 = friends.filter(x => x !== fr && x.team === 1).length;
          if (!N.qu) fr.team = G.teamSize === 3 ? (n0 < 3 ? 0 : 1) : n0 <= n1 ? 0 : 1; // friends in a 3v3 lobby play together; otherwise the smaller team
          else queueJoin(fr);
          if (!inMatch()) Sfx.play('tick', 0.8);
        }
        pushLobby(); break;
      case 'chat': {
        if (!fr.hello) break;
        const now = performance.now(); if (now - (fr.chatAt || 0) < 400) break; fr.chatAt = now; // no spam
        const t = cleanChat(d.text); if (!t) break;
        chatAdd(fr.name, t); bcastChat(fr.name, t); break;
      }
      case 'mast': if (fr.f && inMatch()) fr.mast = okPicks(d.picks, fr.f.wids); break; // (new masteries: they come when nobody is fighting that player, below)
      case 'team': if (!fr.hello) break; if (d.team === 0 || d.team === 1) { fr.team = d.team; pushLobby(); } break;
      case 'i':
        if (Array.isArray(d.mv) && Array.isArray(d.ad) && Array.isArray(d.ap)) { fr.inp = d; fr.inpAt = performance.now(); Fair.heard(fr, d.s); }
        break;
      case 'p': if (G.state === 'fight' && fr.f && fr.q.length < 20) fr.q.push(d); break;
    }
  }
  function dropFriend(fr) {
    const i = friends.indexOf(fr); if (i < 0) return;
    friends.splice(i, 1);
    if (N.world) { if (fr.f && G.fighters.includes(fr.f)) { G.msg('', `${fr.name} left the war`, 2); botSeat(G.fighters.indexOf(fr.f)); } sendRanks(); return; }
    if (fr.hello) { chatAdd('', `${fr.name} left`, true); bcastChat('', `${fr.name} left`, true); }
    if (duel() && fr.f && G.fighters.includes(fr.f)) return gone(fr.f);
    if (fr.f && G.fighters.includes(fr.f)) { // a bot takes over their fighter
      const f = fr.f; f.isPlayer = false; f.human = false; f.ctrl = null; new Bot(f, N.qu ? 'normal' : G.diff);
      const alone = N.qu && !friends.some(x => x.f && G.fighters.includes(x.f)); G.msg('', N.qu && N.qu.mode === 1 ? `${f.name} left the duel` : alone ? 'Everyone else has left' : `${f.name} left · a bot takes over`, 2.5); if (alone && inMatch()) N.qu.redo = performance.now() + 2500; // (a match is between people: nobody left = back to the search)
    }
    if (!inMatch() && N.ho) pushLobby();
  }
  // The friends' fighters for a new match (game.js adds the host and bots)
  N.friendFighters = (ffa) => friends.filter(fr => fr.hello && fr.conn.open).map((fr, i) => {
    const f = new Fighter(ffa ? 1 + i : fr.team, fr.wids.slice(), fr.name, true, fr.picks, fr.look);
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
        f.aimDir.set(+i.ad[0] || 0, +i.ad[1] || 0, +i.ad[2] || 0); if (!(f.aimDir.lengthSq() > 0.25)) f.aimDir.set(0, 0, 1); f.aimDir.normalize(); /* (a zero is a direction too: aiming straight along the map's x axis, the shot went 45 degrees off. Found 2026-12-31) */
        f.aimPoint.set(+i.ap[0] || 0, +i.ap[1] || 0, +i.ap[2] || 0);
        if (f._lo > 0) { const d = f.aimPoint.clone().sub(f.chest()); if (d.lengthSq() > 4) f.aimDir.copy(d.normalize()); } // (they may not know yet that they stand again: from the chest where it is now)
        if (Array.isArray(i.cd)) { if (!f.aimRay) f.aimRay = new V3(); f.aimRay.set(+i.cd[0] || 0, +i.cd[1] || 0, +i.cd[2] || 0); if (f.aimRay.lengthSq() < 0.5) f.aimRay = null; else f.aimRay.normalize(); }
        if (Array.isArray(i.gp)) { if (!f.groundAim) f.groundAim = new V3(); f.groundAim.set(+i.gp[0] || 0, +i.gp[1] || 0, +i.gp[2] || 0); }
        const t = G.fighters[i.tg]; f.softTarget = t && t.team !== f.team ? t : null;
        if (i.rmb && !fr.rm0) Fair.guard(f, i.s); fr.rm0 = !!i.rmb; f.rmb = !!i.rmb; f.drawn = !!i.lmb && !f.W.autoFire;
        if (!f.W.autoFire) f.charging = !!i.ch && (!f.act || opened(f.act)) && !f.has('stun') && !f.has('stagger');
        if (f.W.autoFire && i.lmb) f.tryLight();
        fr.ack = i.seq || 0;
      } else { f.moveDir.set(0, 0, 0); f.rmb = false; f.charging = f.drawn = false; } // no word from them (tab hidden, lag): stand still
      for (const p of fr.q) {
        switch (p.k) {
          case 'light': f.tryLight(+p.a || 0); break;
          case 'heavy': f.charging = false; f.press('heavy', clamp(+p.a || 0, 0, 1)); break;
          case 'ability': if (p.a === 'q' || p.a === 'r' || p.a === 'f') f.press('ability', p.a); break;
          case 'release': if (typeof p.a === 'string' && /^[qrf]x?$/.test(p.a)) f.press('release', p.a); break;
          case 'potion': f.press('potion'); break;
          case 'swap': f.press('swap', p.a === 0 || p.a === 1 ? p.a : undefined); break;
          case 'giveup': G.giveUp(f); break;
          case 'dodge': if (Array.isArray(p.a)) Fair.roll(f, new V3(+p.a[0] || 0, 0, +p.a[1] || 0), p.s); break;
          case 'low': f.press('low', p.a === 2 ? 2 : 1); break;
          case 'taunt': if (typeof p.a === 'string' && Object.prototype.hasOwnProperty.call(TAUNTS, p.a)) f.wantTaunt(p.a); break;
          case 'use': f.press('use', p.a ? 1 : 0); break;
          case 'jump': if (f.tryJump()) Sfx3(f, 'jump'); break;
        }
      }
      fr.q.length = 0;
    }
  }
  // each friend sees their own team as team 0 (blue): their team and team 0 trade places on their screen
  const flipT = (fr, t) => { const m = fr.f ? fr.f.team : fr.team; return t < 0 ? t : t === m ? 0 : t === 0 ? m : t; };
  const flipSc = (fr) => G.scores.map((s, t) => G.scores[flipT(fr, t)]);
  const rosterOf = (fr, f) => ({ name: f.name, team: flipT(fr, f.team), wids: f.wids, human: !!f.human, gone: f.gone ? 1 : 0, beast: f.boss ? 1 : 0, look: Look.text(f.look), picks: Object.fromEntries(f.wids.map(w => [w, f.nodes[w] || ['q', 'r', 'f'].map(k => f.kit[w][k].id)])) });
  N.sendStart = () => {
    evs = []; N.away = null; mid = !G.war && !G.ffa && G.fighters.length === 2 && G.fighters.every(f => f.human) ? newMid() : '';
    friends.forEach(fr => {
      if (!fr.f || !fr.conn.open) return;
      const roster = G.fighters.map(f => rosterOf(fr, f));
      fr.conn.send({ t: 'start', roster, you: G.fighters.indexOf(fr.f), size: G.teamSize, ffa: !!G.ffa, war: !!G.war, map: G.map.id, mid });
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
    const act = a ? [a.n || 0, a.anim || '', a.kind || '', r2(a.t), r2(a.dur), a.events ? a.events.map(e => r2(e.at)) : [], a.dash && a.dash.dir ? r2(a.dash.dir.x) : 0, a.dash && a.dash.dir ? r2(a.dash.dir.z) : 0, ...(a.dash && a.dash.near ? [r2(a.dash.dist), r2(a.dash.to)] : [])] : 0; // (the last two: a step into the swing, for the feet)
    const st = {};
    for (const k in f.st) {
      const s = f.st[k]; if (!(s.t > 0)) continue;
      const o = { t: r2(s.t), m: r2(s.max || s.t) };
      if (s.mul != null) o.mul = s.mul; if (s.dps != null) o.dps = s.dps; if (s.n != null) o.n = s.n; if (s.pct != null) o.pct = s.pct;
      st[k] = o;
    }
    return [r2(f.pos.x), r2(f.pos.y), r2(f.pos.z), r2(f.yaw), Math.round(f.hp), f.alive ? 1 : 0, f.wi,
      (f.blocking ? 1 : 0) | (f.aiming ? 2 : 0) | (f.channeling ? 4 : 0) | (f.charging ? 8 : 0) | (a && a.lockFace && !inTail(a) ? 16 : 0) | (f.hasGrit() ? 32 : 0) | (f.low ? f.low * 64 : 0),
      Math.round(f.stamina), Math.round(f.mana), f.potions, act, st, r2(f.velEst.x), r2(f.velEst.z), r2(f.sp || 0),
      f.wids.flatMap(w => { const c = f.cdsBy[w]; return [r2(c.q), r2(c.r), r2(c.f)]; }), r2(f.swapCd), r2(f.potionCd),
      [f.stats.kills, f.stats.deaths, Math.round(f.stats.dmg), Math.round(f.stats.heal), f.stats.assists], r2(f.aimDir.y),
      f.healing ? [Math.round(f.healing.left), Math.round(f.healing.rate)] : 0, r2(f.reload), r2(f.yOff), r2(f.axeCd), f.lineKeys(), ...(f.boss ? [f.pack()] : [])];
  }
  function flush() {
    if (!friends.some(fr => fr.f)) { evs = []; return; }
    const fs = G.fighters.map(fState);
    const pj = G.projectiles.map(p => [p.id, r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.vel.x), r2(p.vel.y), r2(p.vel.z), p.o.model || '', p.o.color || 0, p.o.scale || 1, p.o.color2 || 0, p.o.gravity || 0]);
    const e = evs; evs = []; Siege.turn();
    for (const fr of friends) {
      if (!fr.f || !fr.conn.open) continue;
      const hz = G.hazards.map(h => [h.id, h.type, r2(h.pos.x), r2(h.pos.y), r2(h.pos.z), h.r, flipT(fr, h.owner.team), r2(h.t), h.pylon ? r2(h.hp) : 0, ...(h.skin ? [h.skin] : [])]);
      try { fr.conn.send({ t: 's', i: Fair.sent(fr), st: G.state, sT: r2(G.stateT), rt: r2(G.roundTime), sc: flipSc(fr), rd: G.round, fz: G.war ? Cinder.state(t => flipT(fr, t)) : 0, sg: G.war ? Siege.state(t => flipT(fr, t)) : 0, f: fs, pj, hz, e, a: fr.ack }); } catch (er) { }
    }
  }
  N.hostTick = (dt) => {
    if (friends.length) Fair.tick();
    if (G.state === 'matchEnd') return;
    // how often everyone hears where everybody is: 60 times a second in a duel, 30 in an arena, 18 in a war (20 fighters are a lot to send). By the real clock, and what is over counts for the next one:
    // it used to miss its picture by a hair at 60 a second and sent only 20 (user, 2026-12-27: "laggy")
    const gap = G.war ? 1 / 18 : G.fighters.length > 2 ? 1 / 30 : 1 / 60; sendAcc += G.realDt || dt; if (sendAcc < gap - 0.002) return;
    sendAcc = clamp(sendAcc - gap, -0.002, gap * 0.5);
    flush();
  };

  // ---------- friend (client) ----------
  function joinGame(c, pass) {
    if (N.ac || N.looking) return;
    joinPass = String(pass || '').trim().slice(0, 20);
    c = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 4) { $$('mpMsg').textContent = 'Type the 4-letter room code your friend sees.'; return; }
    if (typeof Peer === 'undefined') { $$('mpMsg').textContent = 'Could not load the connection library (no internet?).'; return; }
    $$('mpMsg').textContent = 'Connecting…';
    const me0 = peer = new Peer(peerOpts());
    setTimeout(() => { if (peer === me0 && !N.ac) { $$('mpMsg').textContent = `Could not reach game ${c}. Check the code, or ask the host to click Leave and Host again.`; leave(); } }, 15000);
    peer.on('open', async () => {
      await relaySoon(); if (peer !== me0) return; hostConn = peer.connect(PREFIX + c, { reliable: true });
      hostConn.on('open', () => {
        N.ac = N.cl = true; code = c; $$('mpMsg').textContent = '';
        showLobby(true); info('Connected · waiting for the host to start the match…');
        send({ t: 'hello', name: N.name, wids: G.playerWeapons, picks: pickMap(), look: Purse.look, pass: joinPass });
      });
      const c0 = hostConn, end = () => { if (hostConn === c0) hostGone(); }; c0.on('data', (d) => { if (hostConn === c0) fromHost(d); });
      c0.on('close', end); c0.on('error', end);
    });
    peer.on('error', (e) => {
      $$('mpMsg').textContent = e.type === 'peer-unavailable' ? `No game with code ${c}. Check the code (the host must keep the game open).` : 'Connection problem: ' + (e.type || e.message);
      if (!N.ac) leave();
    });
  }
  // ---------- your friend code (user, 2026-12-30: "ability to invite friends with a friend code that is given in hte main menu. so you can play up to 3 people") ----------
  // Every browser has a code of its own that stays the same. While the game is open a door waits behind it: a friend who types the code on their main menu comes straight into your lobby, two friends at most.
  // Nobody hears of the code but the people you give it to; it is in no list.
  const PALS = 2, PAL_KEY = 'papaya.code'; let palDoor = null, palTok = 0, palAt = 0;
  const palClean = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  function palCode() {
    if (N.code) return N.code; let c = ''; try { c = palClean(localStorage.getItem(PAL_KEY)); } catch (e) { }
    if (c.length !== 6) { c = Array.from(crypto.getRandomValues(new Uint8Array(6)), x => CODE_CH[x % CODE_CH.length]).join(''); try { localStorage.setItem(PAL_KEY, c); } catch (e) { } } return N.code = c;
  }
  const palMsg = (t) => { $$('palMsg').textContent = t || ''; };
  function palOpen() {
    if (palDoor || typeof Peer === 'undefined') return; const p = palDoor = new Peer(PREFIX + 'f-' + palCode(), peerOpts()); palAt = performance.now();
    p.on('open', () => palDraw()); p.on('error', () => { if (palDoor === p && !p.open && !N.pal) { palDoor = null; try { p.destroy(); } catch (e) { } palAt = performance.now(); palDraw(); } }); // (tried again below; right after a reload the introducer still holds the old place for a moment)
    wireHost(p, true);
  }
  // a friend is at the door: from the menu it becomes your lobby
  function palLobby(p) {
    if (palDoor !== p || G.state !== 'menu' || N.ac || N.looking || backBusy || G.warPick) return false; palStop();
    peer = p; friends = []; code = palCode(); hostPass = ''; N.ac = N.ho = N.pal = true; N.cl = false; G.teamSize = 3; document.querySelectorAll('.modeBtn').forEach(x => x.classList.toggle('sel', x.dataset.n === '3')); $$('mpMsg').textContent = ''; showLobby(true); showPage('pgOnline'); pushLobby(); return true;
  }
  N.setCode = (c) => { const p = palDoor; N.code = palClean(c); palDoor = null; if (p && p !== peer) p.destroy(); palAt = 0; palOpen(); palDraw(); };
  function palStop() { palTok++; N.joining = ''; palDraw(); }
  // go to a friend: until they have time for you, or you call it off
  async function joinPal(c) {
    c = palClean(c); if (N.joining) { palStop(); return palMsg(''); } if (N.ac || N.looking) return;
    if (c.length !== 6) return palMsg('A friend code has 6 letters and numbers.'); if (c === palCode()) return palMsg('That is your own code. Give it to your friend, or type in theirs.');
    if (typeof Peer === 'undefined') return palMsg('Could not load the connection library (no internet?).');
    const tok = ++palTok; N.joining = c; palDraw(); palMsg('Looking for your friend…'); let miss = 0;
    while (tok === palTok && !N.ac && !N.looking && G.state === 'menu') {
      const r = await tryPal(tok, c); if (tok !== palTok) return; if (r === 'ok') { palStop(); return palMsg(''); }
      if (r === 'full') { palStop(); return palMsg('That group is full: three can play together.'); }
      if (r.startsWith('busy')) { miss = 0; palMsg(`${r.slice(5) || 'Your friend'} is in a match right now. You go in as soon as they are back in the menu.`); }
      else if (++miss >= 3) { palStop(); return palMsg(r === 'none' ? `Nobody with the code ${c} is in the game right now. They need to have the game open.` : 'Could not reach your friend. Check your internet connection and try again.'); }
      await sleep(r === 'none' ? 1200 : 2500);
    }
    if (tok === palTok) { palStop(); palMsg(''); }
  }
  function tryPal(tok, c) {
    return new Promise((res) => {
      const p = new Peer(peerOpts()); let done = false; const fin = (r) => { if (done) return; done = true; clearInterval(tm); try { p.destroy(); } catch (e) { } res(r); }, tm = patience(12000, () => fin('dead'));
      p.on('error', (e) => fin(e.type === 'peer-unavailable' ? 'none' : 'net'));
      p.on('open', async () => {
        await relaySoon(); if (done) return; const k = p.connect(PREFIX + 'f-' + c, { reliable: true });
        k.on('open', () => k.send({ t: 'hello', name: N.name, wids: G.playerWeapons, picks: pickMap(), look: Purse.look }));
        k.on('data', (d) => {
          if (done) { if (hostConn === k) fromHost(d); return; } if (!d) return; if (d.t === 'busy') return fin('busy ' + (Names.clean(d.name) || '')); if (d.t === 'full') return fin('full'); if (d.t !== 'lobby') return;
          if (tok !== palTok || N.ac || N.looking || G.state !== 'menu') return fin('stop'); done = true; clearInterval(tm); peer = p; hostConn = k; code = c; N.ac = N.cl = true; N.ho = false; $$('mpMsg').textContent = ''; showLobby(true); info('Connected · waiting for the host to start the match…'); fromHost(d); res('ok');
        });
        const end = () => { if (hostConn === k) hostGone(); else fin('dead'); }; k.on('close', end); k.on('error', end);
      });
    });
  }
  function palDraw() { const b = $$('palJoin'); if (!b) return; $$('palCode').textContent = palCode(); $$('palCode').classList.toggle('off', !(palDoor && palDoor.open)); b.textContent = N.joining ? 'Cancel' : 'Join'; $$('palIn').disabled = !!N.joining; }
  setInterval(() => { if (!palDoor && performance.now() - palAt > 4000) palOpen(); palDraw(); }, 1000); // (always open, also during a match: whoever knocks then is told that you are busy)
  let joinPass = '';
  const pickMap = () => Object.fromEntries(G.playerWeapons.map(w => [w, (G.loadout[w] || []).slice(0, 60)]));
  function send(m) { if (hostConn && hostConn.open) { try { hostConn.send(m); } catch (e) { } } }
  function hostGone() {
    if (!N.cl) return; if (N.world) return warLost(); if (duel()) return takeDuel();
    const was = inMatch(), q = N.qu;
    leave();
    if (was) toMenu();
    if (q) { stay(); const t = wTok; setTimeout(() => { if (t === wTok) N.findMatch(q.mode, { note: 'The player running the match left. Looking for a new one…' }); }, 700); return; } // (not if you called it off meanwhile)
    $$('mpMsg').textContent = 'The host closed the game.';
  }
  function leave() {
    if (duel() && !N.away) keepTicket(); if (N.cl) send({ t: 'bye' }); N.away = null; mid = ''; N.moved = N.pal = false; closeDoor(); if (peer && peer === palDoor) palDoor = null;
    if (N.ho) for (const fr of friends) { try { fr.conn.send({ t: 'bye' }); } catch (e) { } }
    if (N.ho) dirUnreg();
    const cl = $$('chatLog'); if (cl) cl.innerHTML = ''; GameChat.clear();
    const p = peer, w = N.world; peer = null; hostConn = null; friends = []; hostPass = ''; wTok++;
    const qk = N.qu || N.looking, qp = qPeer; qPeer = null; N.qu = null; N.looking = 0; if (qp) setTimeout(() => { try { qp.destroy(); } catch (e) { } }, 200);
    N.ac = N.ho = N.cl = N.world = false; lobby = null; warMsg('');
    if (p) setTimeout(() => { try { p.destroy(); } catch (e) { } }, 200);
    if (qk) { $$('mpLobby').classList.add('hidden'); $$('mpStart').classList.remove('hidden'); } else if (!w && !G.warPick) showLobby(false); $$('mpPlayers').innerHTML = '';
  }
  N.leave = leave;
  N.openList = () => dirStart(); // the lobby list connects only once you open the online screen

  // ---------- open lobbies list ----------
  // There is no game server. The first player who opens the game keeps the list (a well-known PeerJS id);
  // lobbies check in every 3 s, entries vanish after 12 s without a check-in. If the keeper leaves, someone
  // else takes over and the lobbies check in again. Passwords never go into the list (only "locked").
  const DIR_ID = PREFIX + 'lobby-list-2';
  // The same keeper counts heads: every page that is connected says every few seconds what it is doing (crowdState), and gets the totals back,
  // plus the duels and 3v3 matches with an open place, so that a search goes straight there. Being connected shows your IP address to the keeper
  // like any online play, so it only starts once you ask for it (the button on the start screen) or play online; after that it is remembered.
  const CROWD_KEY = 'emberfall.crowd', heads = new Map(), myId = Math.random().toString(36).slice(2, 12), badRooms = new Map();
  let crowd = null, crowdAt = 0, headAt = 0, headS = '';
  const STATES = ['menu', 'lobby', 'bots', 'q1', 'q3', 'p1', 'p3', 'teams', 'war', 'other'];
  function crowdState() {
    if (!inMatch() && (G.state === 'menu' || N.looking || N.qu)) return N.looking ? 'q' + N.looking : N.qu ? (N.qu.playing ? 'p' : 'q') + N.qu.mode : N.ac ? 'lobby' : 'menu';
    if (G.world) return G.empty ? 'teams' : 'war'; if (N.qu) return 'p' + N.qu.mode; return N.ac ? 'other' : 'bots';
  }
  function myHead() { const h = { t: 'here', id: myId, s: crowdState() }; if (N.ho && N.qu && N.qu.k) { h.k = N.qu.k; h.free = Math.max(0, N.qu.mode * 2 - seats(0) - seats(1)); h.m = N.qu.mode; } return h; }
  function cleanHead(d) { return { s: STATES.includes(d.s) ? d.s : 'menu', m: d.m === 1 ? 1 : 3, k: clamp(d.k | 0, 0, 99), free: clamp(d.free | 0, 0, 5), at: Date.now() }; }
  function tally() {
    const now = Date.now(), c = { on: 0 }, rooms = { 1: [], 3: [] };
    for (const [id, h] of heads) { if (now - h.at > 25000) { heads.delete(id); continue; } c.on++; c[h.s] = (c[h.s] || 0) + 1; if (h.k) rooms[h.m].push([h.k, h.free]); }
    return { t: 'crowd', c, rooms };
  }
  function gotCrowd(m) {
    const c = {}, num = (x) => clamp(x | 0, 0, 9999); c.on = num(m.c && m.c.on); for (const s of STATES) c[s] = num(m.c && m.c[s]);
    const list = (l) => (Array.isArray(l) ? l : []).slice(0, 60).filter(r => Array.isArray(r) && r[0] >= 1 && r[0] <= 99).map(r => ({ k: r[0] | 0, free: clamp(r[1] | 0, 0, 5) }));
    crowd = { c, 1: list(m.rooms && m.rooms[1]), 3: list(m.rooms && m.rooms[3]) }; crowdAt = performance.now(); N.drawCrowd();
  }
  const rooms = (mode) => (crowd && performance.now() - crowdAt < 15000 ? crowd[mode] : null); // (null: nobody to ask)
  const okRoom = (mode, k) => !(badRooms.get(mode + '/' + k) > performance.now());
  // the place to try next: one with open seats, the fullest first; otherwise the first number nobody uses
  function nextPlace(mode, tried, need) {
    const l = rooms(mode) || [], open = l.filter(r => r.free >= (need || 1) && !tried.has(r.k) && okRoom(mode, r.k)).sort((a, b) => a.free - b.free || a.k - b.k)[0];
    if (open) return open.k; for (let k = 1; k <= 40; k++) if (!tried.has(k) && !l.some(r => r.k === k)) return k; return 0;
  }
  N.drawCrowd = () => {
    const on = crowd && performance.now() - crowdAt < 20000, c = on ? crowd.c : {}, put = (id, t, hot) => { const e = $$(id); if (e) { e.textContent = t; e.style.display = t ? '' : 'none'; e.classList.toggle('hot', !!hot); } };
    $$('goCrowd').style.display = dirPeer ? 'none' : ''; put('crowdN', !dirPeer ? '' : !on ? 'Counting players…' : c.on > 1 ? c.on + ' players online' : 'You are the only one online right now', on && c.on > 1);
    const two = (q, p) => [q ? q + ' waiting' : '', p ? p + ' playing' : ''].filter(Boolean).join(' · ') || 'Nobody in yet';
    put('cT', on ? (c.teams ? c.teams + (c.teams > 1 ? ' players' : ' player') + ' fighting' : 'Nobody in yet') : '', c.teams); put('cD', on ? two(c.q1, c.p1) : '', c.q1); put('cA', on ? two(c.q3, c.p3) : '', c.q3);
    put('qCrowd', on ? `${c.on} online · ${c.q1} waiting for a duel · ${c.q3} waiting for 3v3` : '');
  };
  N.crowdStart = (keep) => { if (keep) try { localStorage.setItem(CROWD_KEY, '1'); } catch (e) { } dirStart(); N.drawCrowd(); };
  let dirPeer = null, dirIsMe = false, dirConn = null, dirList = new Map(), shown = [];
  const MODES = { 1: '1 v 1', 2: '2 v 2', 3: '3 v 3', 8: 'Free for all', 10: 'Team war' };
  function myInfo() {
    const n = 1 + friends.filter(f => f.hello).length, mode = G.teamSize || 1;
    return { code, name: 'Lobby: ' + N.name, mode, n, max: Math.min(8, mode === 8 ? 8 : Math.max(2, mode * 2)), playing: inMatch(), locked: !!hostPass };
  }
  function cleanInfo(i) {
    if (!i || typeof i !== 'object') return null;
    const c = String(i.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); if (c.length !== 4) return null;
    return { code: c, name: (Chant.foul(String(i.name || '')) ? '' : esc(i.name).slice(0, 24)) || 'Lobby', mode: [1, 2, 3, 8, 10].includes(+i.mode) ? +i.mode : 3, n: clamp(+i.n || 1, 1, 8), max: clamp(+i.max || 2, 2, 8), playing: !!i.playing, locked: !!i.locked };
  }
  function dirLobbies() { const now = Date.now(); for (const [k, v] of dirList) if (now - v.at > 12000) dirList.delete(k); return [...dirList.values()].map(v => v.info); }
  function dirStart() { if (typeof Peer !== 'undefined' && !dirPeer) claimDir(); }
  function claimDir() {
    const p = dirPeer = new Peer(DIR_ID, peerOpts()); dirIsMe = false;
    p.on('open', () => { if (dirPeer === p) { dirIsMe = true; dirTick(); } });
    p.on('connection', (c) => {
      c.on('data', (d) => {
        if (!d || typeof d !== 'object') return;
        if (d.t === 'here') { const id = String(d.id || '').slice(0, 12); if (id && (heads.has(id) || heads.size < 500)) { heads.set(id, cleanHead(d)); c.hid = id; } try { c.send(tally()); } catch (e) { } return; }
        if (d.t === 'reg') { const i = cleanInfo(d.info); if (i) dirList.set(i.code, { info: i, at: Date.now() }); }
        else if (d.t === 'unreg') dirList.delete(String(d.code || ''));
        try { c.send({ t: 'lobbies', list: dirLobbies() }); } catch (e) { }
      });
      c.on('close', () => { if (c.hid) heads.delete(c.hid); });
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
      c.on('data', (d) => { if (d && d.t === 'lobbies' && Array.isArray(d.list)) { shown = d.list.map(cleanInfo).filter(Boolean); drawGames(); } else if (d && d.t === 'crowd') gotCrowd(d); });
      c.on('close', retry); c.on('error', retry);
    });
    p.on('error', (e) => { if (e.type === 'peer-unavailable' || e.type === 'network' || e.type === 'server-error') retry(); });
  }
  function dirUnreg() { if (dirIsMe) dirList.delete(code); else if (dirConn && dirConn.open) try { dirConn.send({ t: 'unreg', code }); } catch (e) { } }
  function headTick() {
    const now = performance.now(), h = myHead(), key = [h.s, h.k, h.free].join(); if (key === headS && now - headAt < (inMatch() ? 9000 : 2800)) return; // (at once when something changed)
    if (dirIsMe) { heads.set(myId, cleanHead(h)); gotCrowd(tally()); } else if (dirConn && dirConn.open) try { dirConn.send(h); } catch (e) { } else return;
    headAt = now; headS = key;
  }
  setInterval(() => { if (dirPeer) headTick(); if (G.state === 'menu') N.drawCrowd(); }, 1000);
  function dirTick() {
    if (!inMatch()) headTick(); if (N.world || (inMatch() && !N.ho)) return;
    const mine = N.ho && !N.world && !N.qu && code && !N.pal && $$('mpList').checked ? myInfo() : null;
    if (dirIsMe) { if (mine) dirList.set(code, { info: cleanInfo(mine), at: Date.now() }); shown = dirLobbies(); drawGames(); }
    else if (dirConn && dirConn.open) { try { dirConn.send(mine ? { t: 'reg', info: mine } : { t: 'list' }); } catch (e) { } }
  }
  setInterval(dirTick, 3000);
  function drawGames() {
    const box = $$('mpGames'); if (!box) return;
    if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // don't wipe a password being typed
    const list = shown.filter(g => !(N.ho && g.code === code));
    if (!dirPeer) { box.innerHTML = '<div class="mpEmpty">Can\'t reach the lobby list right now. You can still join by code.</div>'; return; }
    if (!list.length) { box.innerHTML = '<div class="mpEmpty">No open lobbies right now. Start one above!</div>'; return; }
    box.innerHTML = list.map(g => `<div class="mpG"><span class="gName">${g.locked ? '🔒 ' : ''}${esc(g.name)}</span><span class="gMeta">${MODES[g.mode] || ''} · ${g.n}/${g.max} players${g.playing ? ' · match on (you join the next one)' : ''}</span>` +
      (g.locked ? `<input class="tin gPass" data-code="${g.code}" maxlength="20" placeholder="Password" autocomplete="off">` : '') +
      `<button class="btn gJoin" data-code="${g.code}"${g.n >= g.max ? ' disabled' : ''}>${g.n >= g.max ? 'Full' : 'Join'}</button></div>`).join('');
    box.querySelectorAll('.gPass').forEach(x => x.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') joinGame(x.dataset.code, x.value); }));
    box.querySelectorAll('.gJoin').forEach(b => b.onclick = () => { Sfx.init(); const pw = box.querySelector(`.gPass[data-code="${b.dataset.code}"]`); joinGame(b.dataset.code, pw ? pw.value : ''); });
  }
  N.debug = () => ({ open: !!(peer && peer.open), disconnected: !!(peer && peer.disconnected), destroyed: !!(peer && peer.destroyed), id: peer && peer.id, friends: friends.length, host: !!(hostConn && hostConn.open) });
  // masteries during a match (pages.js): a guest asks, the host waits for a calm moment, learns them and tells everybody
  N.askMast = (p) => { if (inMatch()) send({ t: 'mast', picks: p }); };
  N.sameGear = () => { gearSent = gearNow(); }; // (in a war: no new body for that at the next life)
  N.mastFor = (f) => { const i = G.fighters.indexOf(f), p = Object.fromEntries(f.wids.map(w => [w, f.nodes[w] || ['q', 'r', 'f'].map(k => f.kit[w][k].id)])); flush(); for (const fr of friends) if (fr.f && fr.conn.open) fr.conn.send({ t: 'mast', i, p }); };
  setInterval(() => { if (N.ho && inMatch()) for (const fr of friends) if (fr.mast && fr.f && fr.f.alive && !Masteries.why(fr.f)) { const p = fr.mast; fr.mast = null; fr.picks = { ...fr.picks, ...p }; Masteries.put(fr.f, p); N.mastFor(fr.f); } }, 250);
  N.gearChanged = () => {
    if (G.world) return; // (sent when you go back to the war)
    if (N.cl) send({ t: 'gear', name: N.name, wids: G.playerWeapons, picks: pickMap(), look: Purse.look });
    else if (N.ho && !inMatch()) pushLobby();
  };

  // client-side copies of projectiles and ground hazards
  let cProj = new Map(), cHaz = new Map(); N.pylons = () => [...cHaz.values()].filter(h => h.type === 'totem' && h.t > 0);
  let seq = 0, pending = [], lastSend = 0, ack = 0, me = null, lastSn = 0;
  function clearClient() {
    for (const p of cProj.values()) dropMesh(p.mesh);
    for (const h of cHaz.values()) dropMesh(h.mesh);
    cProj.clear(); cHaz.clear(); G.fx.clear();
    Nums.clear(); IceBars.clear(); Sting.clear(); Catches.clear(); Recap.clear();
    pending = [];
  }
  function fromHost(m) {
    if (!m || typeof m !== 'object') return; quiet = 0;
    switch (m.t) {
      case 'go': { const o = { k: clamp(m.k | 0, 1, 99), party: String(m.party || '').slice(0, 8), note: 'Your group found a match, joining…' }, md = m.mode === 1 ? 1 : 3; leave(); stay(); const t = wTok; setTimeout(() => { if (t === wTok) N.findMatch(md, o); }, 300); break; }
      case 'next': N.nextAt = performance.now() + clamp(+m.s || 0, 0, 60) * 1000; break;
      case 'lobby': lobby = m;
        if (m.q) { N.qu = { mode: m.q.m === 1 ? 1 : 3, at: performance.now() + clamp(+m.q.left || 0, 0, 120) * 1000 }; drawQueue(m.players, m.you, m.playing); stay(); break; }
        if (N.qu) { N.qu = null; if (G.state === 'menu' && G.menuPage !== 'pgGear') showPage('pgOnline'); }
        drawPlayers(m.players, m.you); if (m.playing && G.state === 'menu') info('A match is on · you will join the next one.'); else if (G.state === 'menu') info('Connected · waiting for the host to start the match…'); break;
      case 'chat': chatAdd(String(m.from || '').slice(0, 16), cleanChat(m.text), !!m.sys); break;
      case 'full': leave(); $$('mpMsg').textContent = 'That lobby is full.'; break;
      case 'denied': { leave(); $$('mpMsg').textContent = 'Wrong password for that lobby.'; break; }
      case 'start': startClient(m); break;
      case 'seat': seatClient(m); break;
      case 'mast': { const f = G.fighters[m.i]; if (f && m.p && typeof m.p === 'object') Masteries.put(f, okPicks(m.p, f.wids)); break; }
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
  const laid = (f) => { Cinder.froze = null; Cinder.f = f; Cinder.lay(f); return f; };
  function startClient(m) {
    for (const f of G.fighters) dropFighter(f); mid = String(m.mid || '').slice(0, 24);
    if (G.world || G.warm || m.live) clearArena(); G.warm = 0; N.full = false; clearClient();
    G.world = !!m.world; G.flip = !!m.flip; G.war = !!m.war; G.map = useMap(scene, G.war ? 'war' : m.map === 'crags' || m.map === 'shrine' ? m.map : 'temple');
    G.fighters = m.roster.map((r, i) => { if (r.beast && m.war) return laid(Cinder.add()); const f = new Fighter(r.team, r.wids, Names.clean(r.name), i === m.you, r.picks, r.look); f.human = r.human; f.gone = !!r.gone; return f; });
    me = G.player = G.fighters[m.you];
    takeMe();
    for (const f of G.fighters) scene.add(f.group);
    const L = m.live, keep = L && G.netPaused && $$('menu') && !$$('menu').classList.contains('hidden') && inMatch();
    G.practice = false; G.ffa = !!m.ffa; G.scores = G.ffa ? new Array(8).fill(0) : [0, 0]; G.round = 1; if (!keep) G.netPaused = false; Music.stop();
    if (!keep) $$('menu').classList.add('hidden'); $$('endScreen').classList.add('hidden'); $$('pause').classList.add('hidden'); $$('hud').classList.remove('hidden'); $$('dps').classList.add('hidden');
    buildHud();
    G.state = 'countdown'; G.stateT = 3.5; G.lastTick = 4;
    if (L) { // the war is already on: straight into it
      G.fighters.forEach((f, i) => { const p = L.p[i]; if (f.boss) return; f.reset(new V3(p[0], p[1], p[2]), p[3]); f.net = null; });
      G.state = L.st; G.stateT = L.sT; G.roundTime = L.rt; G.scores = m.sc; G.camYaw = me.yaw; G.camPitch = 0.22; G.playerTarget = null; showBoard(false); if (!m.war) { G.round = L.rd || 1; G.lastTick = Math.ceil(L.sT) + 1; G.msg('YOU ARE BACK', `${G.scores[0]} - ${G.scores[1]}  ·  round ${G.round}`, 2.4); }
      else if (L.st === 'fight') G.msg(warName(), warRules(), 3.4); else if (L.st === 'roundEnd') { G.lastWin = 'Last war:'; showBoard(true); }
    }
    if (!keep) lockPointer();
  }
  // someone's place in the war changed hands (a player came or left, or has new weapons)
  function seatClient(m) {
    if (!G.fighters[m.i] || !Array.isArray(m.p)) return;
    const mine = G.fighters[m.i] === me, f = new Fighter(m.r.team, m.r.wids, Names.clean(m.r.name), mine, m.r.picks, m.r.look); f.human = m.r.human; f.gone = !!m.r.gone;
    replaceFighter(m.i, f, true); f.reset(new V3(m.p[0], m.p[1], m.p[2]), m.p[3]); f.net = null;
    if (mine) { me = f; takeMe(); G.camYaw = f.yaw; G.camPitch = 0.22; pending = []; }
  }
  const OWN = ['press', 'tryLight', 'tryJump', 'trySwap'];
  function takeMe() {
    // your key presses go to the host instead of acting here
    me.press = (type, arg) => { if (type === 'dodge') Fair.start(me, arg); sendPress(type === 'heavy' ? 'heavy' : type === 'ability' ? 'ability' : type, type === 'dodge' ? [r2(arg.x), r2(arg.z)] : arg); return true; };
    me.tryLight = (held) => sendPress('light', r2(held || 0));
    me.tryJump = () => { sendPress('jump'); return false; };
    me.trySwap = () => sendPress('swap');
  }
  function roundClient(m) {
    clearClient();
    m.f.forEach((p, i) => { const f = G.fighters[i]; if (!f) return; if (f.boss) { laid(f); return; } f.reset(new V3(p[0], p[1], p[2]), p[3]); f.net = null; f.deathT = 0; f.group.rotation.x = 0; });
    G.round = m.rd; G.scores = m.sc; G.state = 'countdown'; G.stateT = 3.5; G.lastTick = 4; G.roundTime = G.war ? warTime() : G.ROUND_LEN; showBoard(false);
    if (me) { G.camYaw = me.yaw; } G.camPitch = 0.22; G.playerTarget = null;
    $$('bigMsg').className = '';
    if (G.war) G.msg(warName(), warRules(), 3.4);
    else G.msg('ROUND ' + G.round, `${G.scores[0]} - ${G.scores[1]}  ·  first to ${G.WIN_ROUNDS}`, 3.4);
  }
  function sendPress(k, a) { send({ t: 'p', k, a: a ?? null, s: lastSn }); }
  N.giveUp = () => sendPress('giveup');
  let told = 0; N.tellLoad = (left) => { const t = performance.now(); if (t - told < 350) return; told = t; send({ t: 'load', n: left ? 1 : 0 }); };
  N.friendsLoad = () => { const t = performance.now(); return friends.some(fr => fr.load && t - fr.load < 2500); };
  N.sendInput = (f, lmb) => {
    const now = performance.now();
    seq++;
    { const r = f._ownRoll, go = r && f.act === r.act && r.act.t < ROLL.to; pending.push({ seq, x: go ? 0 : f.moveDir.x, z: go ? 0 : f.moveDir.z, dt: 0, sp: r && !go ? r.sp : 0 }); } // (while you roll the keys do nothing)
    if (pending.length > 240) pending.shift();
    if (now - lastSend < 15) return; lastSend = now;
    send({ t: 'i', seq, s: lastSn, mv: [r2(f.moveDir.x), r2(f.moveDir.z)], fy: r2(f.faceYaw), ay: r2(f.aimYaw ?? f.faceYaw), ad: [f.aimDir.x, f.aimDir.y, f.aimDir.z].map(v => +v.toFixed(4)), ap: [r2(f.aimPoint.x), r2(f.aimPoint.y), r2(f.aimPoint.z)], cd: f.aimRay ? [f.aimRay.x, f.aimRay.y, f.aimRay.z].map(v => +v.toFixed(4)) : null, gp: f.groundAim ? [r2(f.groundAim.x), r2(f.groundAim.y), r2(f.groundAim.z)] : null, tg: f.softTarget ? G.fighters.indexOf(f.softTarget) : -1, rmb: f.rmb ? 1 : 0, lmb: lmb ? 1 : 0, ch: f.charging ? 1 : 0 });
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden && N.cl && me) send({ t: 'i', seq: ++seq, mv: [0, 0], fy: r2(me.faceYaw), ad: [0, 0, 1], ap: [0, 0, 0], tg: -1, rmb: 0, lmb: 0, ch: 0 }); });

  function snap(m) {
    if (!G.fighters.length || G.state === 'matchEnd' || !inMatch()) return;
    if (G.state === 'countdown' && m.st === 'fight') { $$('bigMsg').className = ''; G.msg('FIGHT!', '', 1); Sfx.play('round', 1); }
    G.state = m.st; G.stateT = m.sT; G.roundTime = m.rt; G.scores = m.sc; G.round = m.rd; ack = m.a || 0; lastSn = m.i || 0; if (G.war) { Cinder.read(m.fz); if (m.sg) Siege.read(m.sg); }
    const now = performance.now();
    m.f.forEach((s, i) => {
      const f = G.fighters[i]; if (!f || !s || f.gone) return;
      if (s[5] && !f.alive) { f.reset(new V3(s[0], s[1], s[2]), s[3]); f.deathT = 0; f.group.rotation.x = 0; if (f === me && G.war) { G.camYaw = s[3]; G.camPitch = 0.22; pending = []; } }
      if (f.boss) f.unpack(s[26]);
      if (!s[5] && f.alive) { f.alive = false; f.deathT = 0; f.act = null; f.healing = null; }
      f.net = { x: s[0], y: s[1], z: s[2], yaw: s[3], vx: s[13], vz: s[14], at: now };
      f.hp = f === me && Fair.unheard(f) ? Math.max(f.hp, s[4]) : s[4];
      if (s[6] !== f.wi) { const was = f.alive && G.state === 'fight'; f.applyWeapon(s[6]); if (f === me && was) G.onSwap(); }
      const fl = s[7];
      f.blocking = !!(fl & 1) && !f.prep; f.aiming = !!(fl & 2); f.channeling = !!(fl & 4); if (f !== me) f.charging = !!(fl & 8); f.netLock = !!(fl & 16); f.netGrit = !!(fl & 32); f.low = Math.min(2, (fl >> 6) & 3);
      f.stamina = s[8]; f.mana = s[9]; f.potions = s[10];
      const a = s[11];
      if (f === me && Fair.word(f, a)) { } else if (a) {
        if (!f.act || f.act.n !== a[0]) { f.act = { n: a[0], anim: a[1], kind: a[2], cut: a[2] === 'light' && MLIGHT[f.wid] ? MLIGHT[f.wid].cut : 0, slow: slowOf(f.wid, a[2]), t: a[3], dur: a[4], events: (Array.isArray(a[5]) ? a[5] : []).map(at => ({ at, done: true })) }; if (a[6] || a[7]) { f.act.dash = { dir: new V3(a[6], 0, a[7]) }; if (a[9] > 0) { f.act.dash.near = 1; f.act.dash.dist = +a[8] || 0; f.act.dash.to = +a[9]; } } }
        else f.act.t = a[3];
      } else f.act = null;
      const st = {}; for (const k in s[12]) { const o = s[12][k]; st[k] = { t: o.t, max: o.m }; if (o.mul != null) st[k].mul = o.mul; if (o.dps != null) st[k].dps = o.dps; if (o.n != null) st[k].n = o.n; if (o.pct != null) st[k].pct = o.pct; }
      if (f === me && Fair.unheard(f)) delete st.stagger; f.st = st;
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
    for (const [id, c] of cProj) if (!seen.has(id)) { dropMesh(c.mesh); cProj.delete(id); }
    // ground hazards
    const hs = new Set();
    for (const h of m.hz) {
      hs.add(h[0]);
      let c = cHaz.get(h[0]);
      if (!c) { const pos = new V3(h[2], h[3], h[4]); c = { type: h[1], pos, r: h[5], t: h[7], skin: typeof h[9] === 'string' ? h[9] : null, mesh: null }; c.mesh = Dye.with(c.skin, () => G.hazardMesh(h[1], pos, h[5], h[6])); scene.add(c.mesh); cHaz.set(h[0], c); }
      c.t = h[7]; if (h[1] === 'totem') c.mesh.userData.hp = h[8] ?? 1;
    }
    for (const [id, c] of cHaz) if (!hs.has(id)) { dropMesh(c.mesh); cHaz.delete(id); }
    // events
    for (const ev of m.e) {
      try { play(ev); } catch (er) { }
    }
  }
  function play(ev) {
    const [kind, ...raw] = ev, [type, dye] = String(kind).split(':'); const a = raw.map(dec);
    switch (type) {
      case 'fx': {
        const [name, ...args] = a;
        if (!FXN.includes(name) || !args[0]) return; // (the first argument is always a place or a fighter)
        G.as(dye && Object.prototype.hasOwnProperty.call(SKINS, dye) ? { look: { skin: dye } } : null, () => G.fx[name](...args)); // (dyed the same way as on the host)
        if (name === 'explosion' && args[0] && camera.position.distanceTo(args[0]) < 14) G.shake = Math.min(1, G.shake + 0.3);
        break;
      }
      case 'snd': if (a[2] && Cry.names.has(a[0])) for (const f of G.fighters) if (d2(f.pos, a[2]) < 0.8) f._gruntT = G.time; if (a[2] && me && me._ownRoll && /^roll/.test(a[0]) && d2(me.pos, a[2]) < 3) break; if (a[2]) sfxPlay.call(Sfx, a[0], a[1], a[2]); break; // (your own roll was heard as you pressed)
      case 'fl': {
        const [f, text, cls0, src, what, type] = a; if (!f) return;
        let cls = cls0;
        if (cls === 'mine' || cls === 'taken' || cls === 'other') cls = src === me ? 'mine' : f === me ? 'taken' : 'other';
        G.hitWhat = typeof what === 'string' ? what : ''; G.hitType = typeof type === 'string' && type.length < 9 ? type : ''; G.float(f, text, cls, src); G.hitWhat = G.hitType = '';
        break;
      }
      case 'hit': {
        const [src, tgt, blocked, big, mark = 0] = a; if (!tgt || (tgt === me && Fair.unheard(me))) return; jolt(src, tgt, blocked, big);
        tgt.flash = 1; if (blocked) tgt.blockHit = 1; tgt.lastDmgT = G.time; if (src) src.lastDealtT = G.time; if (src && src.act && MELEE[src.wid] && (src.act.kind !== 'ability' || src._blow)) src._bite = big && src.act.kind !== 'light' ? 0.07 : 0.04; // the blade bites on a friend's screen too
        if (src && !blocked && !(mark & HIT.QUIET)) Oomph.hit(src, tgt, big);
        if (src === me) { G.hitmarker(mark, tgt); G.playerTarget = tgt; G.playerTargetT = G.time; }
        if (tgt === me) { G.shake = Math.min(1, G.shake + (blocked ? 0.1 : 0.3)); if (blocked !== 2) G.hurtFlash(src, big ? 200 : 90); }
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
    if (!f.alive && f.boss) return f.fall(dt);
    if (!f.alive) {
      f.deathT += dt; f.showFlash(dt);
      const k = Math.min(1, f.deathT * 2.5);
      if (!Fall.tick(f, dt)) f.group.rotation.x = -Math.PI / 2 * 0.95 * (1 - Math.pow(1 - k, 3));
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
        for (const q of pending) { const v = q.sp || sp; p.x += q.x * v * q.dt; p.z += q.z * v * q.dt; }
        if (f._ownRoll) { const o = Fair.ahead(f, dt), n1 = Math.max(1, Math.ceil(Math.hypot(o[0], o[1]) / 0.2)); for (let k = 0; k < n1; k++) { p.x += o[0] / n1; p.z += o[1] / n1; Phys.resolve(p, f.radius, n.y + 0.05); } } // (in small steps up to a wall: all at once it went into the wall and was thrown out of it a yard further on) // (your roll is ahead of the host's by the way the word takes)
        Phys.pylons(p, f.radius); if (!(f.act && f.act.kind === 'climb')) Phys.resolve(p, f.radius, n.y + 0.05);
        const err = Math.hypot(p.x - f.pos.x, p.z - f.pos.z);
        const k2 = err > 3 ? 1 : 1 - Math.exp(-dt * 25);
        f.pos.x += (p.x - f.pos.x) * k2; f.pos.z += (p.z - f.pos.z) * k2; f.pos.y += (n.y - f.pos.y) * kk;
        if (f.netLock || (isTaunt(f) && !TAUNTS[f.act.anim]?.ride) || f.has('stun') || !f.alive) f.yaw += wrapAngle(n.yaw - f.yaw) * kk;
        else f.yaw += turnStep(wrapAngle(f.faceYaw - f.yaw), dt);
      } else {
        const age = Math.min(0.15, (now - n.at) / 1000);
        const tx = n.x + n.vx * age, tz = n.z + n.vz * age;
        if (Math.hypot(tx - f.pos.x, tz - f.pos.z) > 4) { f.pos.set(tx, n.y, tz); }
        f.pos.x += (tx - f.pos.x) * kk; f.pos.z += (tz - f.pos.z) * kk; f.pos.y += (n.y - f.pos.y) * kk;
        f.yaw += wrapAngle(n.yaw - f.yaw) * kk;
      }
    }
    if (f === me && !f.act) f.blocking = !f.has('stun') && f.canGuard(); // (your guard goes up and down with the button)
    f.velEst.set((f.pos.x - f.prevPos.x) / Math.max(dt, 1e-3), 0, (f.pos.z - f.prevPos.z) / Math.max(dt, 1e-3));
    f.prevPos.copy(f.pos);
    if (f.chip == null || f.chip < f.hp) f.chip = f.hp;
    else if (G.time - (f.lastDmgT || 0) > 0.45) f.chip = Math.max(f.hp, f.chip - f.maxHp * 0.7 * dt);
    f.animate(dt);
  }
  N.clientUpdate = (dt) => {
    const now = performance.now();
    if (N.world && hostConn && now - lastWord > 6000) return warLost(); // (the host's PC or connection is gone)
    G.stateT -= G.state === 'countdown' ? G.realDt : dt;
    if (G.state === 'countdown') {
      const n = Math.ceil(G.stateT);
      if (n < G.lastTick && n > 0 && n <= 3) { G.lastTick = n; Sfx.play('tick', 1); $$('bigMsg').className = ''; G.msg(String(n), 'Get ready', 1); }
    }
    if (G.war) Cinder.cool(dt); if (G.state === 'fight') { playerControl(dt); G.roundTime -= dt; }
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

  // ---------- quick play: duels and 3v3 with strangers, bots fill what stays empty ----------
  // Like the wars there are well-known places on the introducer (qId): the first one to look for a match opens place 1 and waits there,
  // the next ones walk in; when it is full they go on to place 2, and so on. The match starts when every place is taken by a real player; until then you wait, and may warm up against bots on your own screen if you click that (startNow; user, 2026-12-30: "you dont force anyoen to go into the bot fight ... u have to click it");
  // whoever comes later takes a bot's place (3v3: at the next round, duel: at once, from 0 to 0). After a match the next one starts by itself.
  // Friends in a lobby keep together: their leader asks a waiting match for places on one team, or opens a place for all of them.
  const qId = (m, k) => PREFIX + 'q' + m + '-' + k, Q_WAIT = 20000, Q_NEXT = 14000;
  let qPeer = null; // the public door of a lobby of friends
  const fillOn = () => $$('mpFill').checked;
  const seats = (t) => (t === 0 ? 1 : 0) + (t === 1 && N.away ? 1 : 0) + hf().filter(x => x.team === t).length + (N.qu && N.qu.res ? N.qu.res.filter(r => r.team === t && r.until > performance.now()).reduce((s, r) => s + r.n, 0) : 0);
  const isFull = () => !!N.qu && 1 + hf().length >= N.qu.mode * 2;
  function openQueue(mode, k) { N.qu = { mode, k, at: performance.now() + Q_WAIT, res: [], next: 0 }; N.looking = 0; }
  function queueJoin(fr) {
    if (!inMatch()) return;
    if (N.qu.mode === 1) { G.msg('A CHALLENGER', `${fr.name} wants to duel you`, 2.5); N.qu.redo = performance.now() + 2500; }
    else if (G.state !== 'matchEnd') G.msg('', `${fr.name} joins in the next round`, 2.5);
  }
  // a new round: whoever is waiting takes a bot's place
  N.seatWaiting = () => {
    if (!N.ho || !N.qu) return; let any = false;
    for (const fr of friends) if (fr.hello && !fr.f && fr.conn.open) {
      const free = (t) => G.fighters.findIndex(f => f.team === t && !f.human); let i = free(fr.team); if (i < 0) i = free(1 - fr.team); if (i < 0) continue;
      const f = new Fighter(G.fighters[i].team, fr.wids.slice(), fr.name, true, fr.picks, fr.look); f.human = true; if (!any) flush(); const o = G.fighters[i]; f.reset(o.pos.clone(), o.yaw); replaceFighter(i, f); fr.f = f; fr.team = f.team; fr.inp = null; fr.q = []; new RemoteCtrl(f, fr); any = true;
    }
    if (any) N.sendStart(); // (their places on the map come with the round)
  };
  N.nextIn = () => Math.max(0, Math.ceil(((N.ho && N.qu ? N.qu.next : N.nextAt || 0) - performance.now()) / 1000));
  setInterval(() => {
    const now = performance.now(); if (N.qu || N.looking) queueClock(); seekTag(); queueBar();
    if (!N.ho || !N.qu) return; const q = N.qu;
    if (!inMatch()) { // the lobby fills, whether you look at it or warm up meanwhile. Only when every place is taken by a real player the match starts (user, 2026-12-27)
      if (isFull()) { if (!q.go) { q.go = q.at = now + 3500; pushLobby(); } else if (now > q.go) { q.go = 0; N.full = false; startMatch(); } return; }
      if (q.go) { q.go = 0; pushLobby(); }
      if (!qPeer && q.k && now > (q.look || 0)) { // people waiting for each other in different places: the higher number goes over, with everyone in it (seen twice in a row)
        q.look = now + 2500; const n = 1 + hf().length, r = (rooms(q.mode) || []).filter(x => x.k < q.k && x.free >= n && okRoom(q.mode, x.k))[0], m = q.mode;
        if (r && (n === 1 || q.seen === r.k)) { for (const fr of hf()) try { fr.conn.send({ t: 'go', mode: m, k: r.k }); } catch (e) { } leave(); N.findMatch(m, { k: r.k, note: 'Found somebody, joining…' }); return; } q.seen = r ? r.k : 0;
      } else if (qPeer && q.k && !q.asking && now > (q.look || 0)) { // friends who wait in a place of their own while somebody waits in another one: they go over too, if there is room for all of them on one team
        q.look = now + 2500; const n = 1 + hf().length, r = n <= 3 && hf().every(f => f.team === 0 && !f.pub) ? (rooms(q.mode) || []).filter(x => x.k < q.k && x.free >= n && okRoom(q.mode, x.k))[0] : null;
        if (r && q.seen === r.k) { q.asking = true; const tok = wTok, party = code, still = () => tok === wTok && N.qu === q && !q.go && !inMatch() && 1 + hf().length === n; askRoom(r.k, n).then(a => {
          q.asking = false; if (a !== 'ok') { badRooms.set(q.mode + '/' + r.k, performance.now() + 30000); return; } if (!still()) return; for (const fr of hf()) try { fr.conn.send({ t: 'go', mode: 3, k: r.k, party }); } catch (e) { }
          setTimeout(() => { if (!still()) return; leave(); N.findMatch(3, { k: r.k, party, note: 'Found somebody, joining…' }); }, 400); }); } q.seen = r ? r.k : 0;
      }
      return;
    }
    if (q.redo && now > q.redo) { q.redo = 0; if (isFull()) startMatch(); else { q.next = 0; onward(); } return; } // somebody came or left
    if (G.state === 'matchEnd') { if (!q.next) { q.next = now + Q_NEXT; bcast(() => ({ t: 'next', s: Q_NEXT / 1000 })); } else if (now > q.next) { q.next = 0; if (isFull()) startMatch(); else onward(); } } else q.next = 0;
  }, 250);
  function queueClock() {
    if (G.state === 'matchEnd' && N.qu) $$('endWait').textContent = `Next match in ${N.nextIn()} s`;
  }
  function drawQueue(list, you, playing) {
    const m = N.qu ? N.qu.mode : N.looking || 3; if (N.qu) N.qu.playing = playing; N.pips = { m, you, list: list.map(p => ({ team: p.team, name: Names.clean(p.name) })) };
    const full = !!N.qu && !playing && list.length >= m * 2; N.count = list.length;
    if (full && !N.full) { Sfx.play('round', 0.7); if (G.warm) G.msg('ALL PLAYERS FOUND', 'Starting the match…', 3.4); } N.full = full; queueBar();
  }
  // The queue has no page of its own (user, 2026-12-31: "you press the game mode, get in queue and can still explore the menu and look at builds. you're just locked into what you have at that point"):
  // one bar across the top of every page says what is being looked for, for how long, who is there and with which class you are in, with the warm-up and the way out.
  let since = 0, seen = 0, barS = '', pipS = ''; const stay = () => { if (G.state === 'menu' && G.menuPage === 'pgOnline') showPage('pgModes'); };
  function queueBar() {
    const now = performance.now(), q = !!(N.qu || N.looking || joining); if (q) { seen = now; if (!since) since = now; } else if (now - seen > 1200) since = 0; // (between two searches it stands still for a moment)
    const on = !!since && G.state === 'menu' && !$$('menu').classList.contains('hidden'), el = $$('qBar'), put = (id, x) => { const e = $$(id); if (e.textContent !== x) e.textContent = x; };
    if (on !== el.classList.contains('on')) { el.classList.toggle('on', on); $$('menu').classList.toggle('queueing', on); Fit.run(); } if (on && !q) return;
    const m = !on ? 0 : N.qu ? N.qu.mode : N.looking || (G.empty ? 8 : 9), key = on ? [m, !!N.full, N.ho && !!qPeer].join() : ''; if (key !== barS) { barS = key; ModeCards.mark(m, N.ho && !!qPeer); if (TreeUI.queue) TreeUI.queue(); } if (!on) return;
    const n = N.count || 1, s = Math.floor((now - since) / 1000), playing = N.qu && N.qu.playing, name = { 1: '1v1 Duels', 3: '3v3 Arena', 8: 'Free For All Teams', 9: 'Open war' }[m];
    put('qBarT', N.full ? 'Match found! Get ready' : playing ? (m === 1 ? 'You are next' : 'You join in the next round') : m === 1 ? 'Looking for an opponent' : m === 3 ? 'Looking for players' : 'Looking for the battle'); el.classList.toggle('go', !!N.full);
    put('qBarS', `${name} · ${N.full && N.qu ? 'starts in ' + Math.max(0, Math.ceil((N.qu.at - now) / 1000)) : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')}${m === 3 ? ` · ${n} of 6 here` : ''} · locked in as ${MyClasses.nameNow()}${N.qNote && !N.qu ? ' · ' + N.qNote : ''}`);
    const P = m === 1 || m === 3 ? N.pips : null, col = (t) => { const r = P.list.map((p, i) => ({ p, i })).filter(x => x.p.team === t); return Array.from({ length: m }, (_, k) => r[k] ? `<i class="in${r[k].i === P.you ? ' me' : ''}" style="--t:${TEAM_CSS[t]}" title="${esc(r[k].p.name)}"></i>` : `<i style="--t:${TEAM_CSS[t]}" title="Open"></i>`).join(''); }, h = P && P.m === m ? `<span>${col(0)}</span><b>vs</b><span>${col(1)}</span>` : ''; if (h !== pipS) { pipS = h; $$('qPips').innerHTML = h; }
    $$('qNow').style.display = N.full ? 'none' : '';
  }
  const esc2 = (s) => String(s).replace(/[<>&]/g, '');
  const meRow = () => [{ name: N.name || 'You', team: 0, wids: G.playerWeapons.slice() }];
  // walk into place k: 'ok', 'full', 'none' (nobody there), 'dead' (no link comes about), 'net' (no connection at all), 'stop'
  // a time limit that counts only while the browser can answer: with the graphics still loading the picture stands for seconds, and a good connection was given up (2026-12-29)
  const patience = (ms, fn) => { let l = performance.now(), n = 0; const id = setInterval(() => { const t = performance.now(); n += Math.min(t - l, 350); l = t; if (n >= ms) { clearInterval(id); fn(); } }, 250); return id; };
  function tryQueue(tok, mode, k, party) {
    return new Promise((res) => {
      const p = new Peer(peerOpts()); let done = false;
      const fin = (r) => { if (done) return; done = true; clearInterval(tm); try { p.destroy(); } catch (e) { } res(r); }, tm = patience(12000, () => fin('dead'));
      p.on('error', (e) => fin(e.type === 'peer-unavailable' ? 'none' : 'net'));
      p.on('open', async () => {
        await relaySoon(); if (done) return; const c = p.connect(qId(mode, k), { reliable: true });
        c.on('open', () => c.send({ t: 'hello', name: N.name, wids: G.playerWeapons, picks: pickMap(), look: Purse.look, party: party || '' }));
        c.on('data', (d) => {
          if (done) { if (hostConn === c) fromHost(d); return; }
          if (!d || d.t === 'full' || d.t === 'bye') return fin('full'); if (d.t !== 'lobby' || !d.q) return; if (tok !== wTok) return fin('stop');
          done = true; clearInterval(tm); peer = p; hostConn = c; code = ''; N.ac = N.cl = true; N.ho = false; N.looking = 0; fromHost(d); res('ok');
        });
        const end = () => { if (hostConn === c) hostGone(); else fin('dead'); }; c.on('close', end); c.on('error', end);
      });
    });
  }
  function openPlace(tok, mode, k) { // -> the open door, 'taken', 'net' or 'stop'
    return new Promise((res) => {
      const p = new Peer(qId(mode, k), peerOpts()); let done = false;
      const fin = (r) => { if (done) return; done = true; clearTimeout(tm); if (r !== p) try { p.destroy(); } catch (e) { } res(r); }, tm = setTimeout(() => fin('net'), 8000);
      p.on('error', (e) => fin(e.type === 'unavailable-id' ? 'taken' : 'net')); p.on('open', () => fin(tok === wTok ? p : 'stop'));
    });
  }
  N.findMatch = async (mode, o = {}) => {
    if (N.ac || N.looking) return; const tok = ++wTok; N.looking = mode; N.qNote = o.note || ''; G.quickPick = mode; N.full = false; drawQueue(meRow(), 0); stay(); queueBar();
    const tried = new Set(); let k = o.k || nextPlace(mode, tried), again = 0; N.crowdStart();
    if (typeof Peer !== 'undefined') while (k) {
      const r = await tryQueue(tok, mode, k, o.party); if (tok !== wTok || r === 'ok' || r === 'stop') return;
      if (r === 'net') break; if (r !== 'none') { tried.add(k); if (r === 'dead') badRooms.set(mode + '/' + k, performance.now() + 90000); k = nextPlace(mode, tried); continue; }
      const h = await openPlace(tok, mode, k); if (tok !== wTok || h === 'stop') return;
      if (h === 'net') break; if (h === 'taken') { if (++again > 5) { tried.add(k); k = nextPlace(mode, tried); again = 0; } await sleep(300 + Math.random() * 500); if (tok !== wTok) return; continue; }
      peer = h; friends = []; code = ''; N.ac = N.ho = true; N.cl = false; openQueue(mode, k); wireHost(h); pushLobby(); return;
    }
    if (tok !== wTok) return; N.looking = 0; if (G.warm) { G.msg('NO CONNECTION', 'Nobody can be found right now: you go on against bots', 4); return; } G.quickPick = 0; showPage('pgModes'); $$('modeMsg').textContent = 'The other players cannot be reached right now. Check your internet connection and try again, or play “Practice and bots”.'; // (nobody is put into a fight against bots unasked)
  };
  // the leader of a lobby looks for a match for everyone in it
  N.findForLobby = async () => {
    if (!N.ho || N.qu || N.finding) return; const tok = wTok, n = 1 + hf().length, one = hf().every(f => f.team === 0) && n <= 3; N.finding = true;
    const note = (t) => { $$('mpMsg').textContent = t; }, same = () => tok === wTok && N.ho && !inMatch(); note('Looking for a match…'); $$('mpStartBtn').disabled = true;
    try {
      if ([0, 1].some(t => seats(t) > 3)) return note('A team has room for three: move somebody over with ⇄.');
      if (n >= 6) { note(''); return startMatch(); }
      N.crowdStart(); const tried = new Set(); for (let g = 0, k; g < 40 && (k = nextPlace(3, tried, one ? n : 9)); g++) {
        tried.add(k); const r = one ? await askRoom(k, n) : 'full?'; if (!same()) return;
        if (r === 'ok') { for (const fr of hf()) try { fr.conn.send({ t: 'go', mode: 3, k, party: code }); } catch (e) { } const party = code; note(''); await sleep(400); if (!same()) return; leave(); N.findMatch(3, { k, party, note: 'Match found, joining…' }); return; }
        if (r === 'net') break; if (r !== 'none' && r !== 'full?') continue;
        const h = await openPlace(tok, 3, k); if (!same()) { if (h && h.destroy) h.destroy(); return; }
        if (h === 'taken') { if (one) tried.delete(k); await sleep(300); continue; } if (typeof h === 'string') break;
        note(''); qPeer = h; openQueue(3, k); wireHost(h); stay(); pushLobby(); return;
      }
      note('Could not reach the match finder. You can still play with bots: untick "Fill open places with other players".');
    } finally { N.finding = false; $$('mpStartBtn').disabled = false; }
  };
  function askRoom(k, n) {
    return new Promise((res) => {
      const p = new Peer(peerOpts()); let done = false; const fin = (r) => { if (done) return; done = true; clearTimeout(tm); setTimeout(() => { try { p.destroy(); } catch (e) { } }, 100); res(r); }, tm = setTimeout(() => fin('dead'), 6000);
      p.on('error', (e) => fin(e.type === 'peer-unavailable' ? 'none' : 'net'));
      p.on('open', () => { const c = p.connect(qId(3, k), { reliable: true }); c.on('open', () => c.send({ t: 'room?', n, party: code })); c.on('data', (d) => fin(d && d.t === 'room' && d.ok ? 'ok' : 'full')); c.on('close', () => fin('dead')); });
    });
  }
  // ---------- a duel when somebody leaves (user, 2026-12-30: "he stayed in there but was gone ... the match ends if not back within 30 seconds. you are given ability to reconnect. during that time though u can farm the enemy thats just there. when they dont come back, the match ends with a draw") ----------
  // Whoever stays carries the fight on, no matter whose browser ran it: the one who left stands there and can be hit, rounds go on. Meanwhile the one who stays opens a door under the secret name of this duel (mid, known only to the two),
  // and the other one can come back in through it from the main menu. Every return gives the duel a new name. A line that goes dead without a goodbye counts as leaving after a few seconds.
  const BACK = 30000, QUIET = 6000, TICKET = 'papaya.duel';
  let mid = '', door = null, quiet = 0, quietAt = 0, ticketAt = 0, hbAt = 0, backBusy = false; N.away = null;
  const newMid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), x => (x % 36).toString(36)).join('') + Date.now().toString(36);
  const duel = () => !!mid && N.ac && !N.world && inMatch() && G.state !== 'matchEnd' && G.fighters.length === 2 && !G.scores.some(s => s >= G.WIN_ROUNDS); // (one that is still open)
  const foe = () => G.fighters.find(f => f !== G.player);
  function keepTicket() { try { localStorage.setItem(TICKET, JSON.stringify({ mid, at: Date.now(), name: foe().name })); } catch (e) { } }
  function dropTicket() { try { localStorage.removeItem(TICKET); } catch (e) { } }
  function ticket() { try { const t = JSON.parse(localStorage.getItem(TICKET) || 'null'); if (!t || typeof t.mid !== 'string' || !(Date.now() - t.at < BACK)) return null; return t; } catch (e) { return null; } }
  function closeDoor() { const p = door; door = null; if (p && p !== peer) setTimeout(() => { try { p.destroy(); } catch (e) { } }, 300); }
  function gone(f) {
    if (N.away) return; dropTicket(); f.act = f.buffer = f.ibuf = null; f.line = [];
    f.ctrl = { reset() { }, threat() { }, update() { f.moveDir.set(0, 0, 0); f.rmb = f.charging = f.drawn = false; } }; // (stands there)
    N.away = { f, until: performance.now() + BACK }; G.msg(`${f.name.toUpperCase()} LEFT`, '30 seconds to come back, otherwise the match is a draw', 3); openDoor(); awayTag();
  }
  function isBack(fr) { const f = N.away.f; N.away = null; fr.inp = null; fr.q = []; new RemoteCtrl(f, fr); G.msg('', `${f.name} is back`, 2.5); awayTag(); }
  function openDoor() {
    const a = N.away, my = mid; closeDoor();
    const go = () => {
      if (N.away !== a) return; const p = door = new Peer(PREFIX + 'r-' + my, peerOpts());
      p.on('disconnected', () => { if (door === p && !p.destroyed) try { p.reconnect(); } catch (e) { } });
      p.on('error', (e) => {
        if (door !== p || N.away !== a || p.open) return; door = null; try { p.destroy(); } catch (er) { }
        if (e.type === 'unavailable-id') return goBack(my, Date.now() + a.until - performance.now()); // (the other one stands at that door already: it was this computer's line that broke)
        setTimeout(go, 1500);
      });
      p.on('connection', (c) => {
        let fr = null; const end = () => { if (fr) dropFriend(fr); }; c.on('close', end); c.on('error', end);
        c.on('data', (d) => {
          if (fr) return fromFriend(fr, d); if (!d || d.t !== 'back') return;
          if (N.away !== a || mid !== my || !duel()) { try { c.send({ t: 'over' }); } catch (e) { } setTimeout(() => { try { c.close(); } catch (e) { } }, 500); return; }
          const f = a.f; for (const o of friends.filter(x => x.f === f)) { o.f = null; friends.splice(friends.indexOf(o), 1); try { o.conn.close(); } catch (e) { } }
          fr = { conn: c, name: Names.clean(d.name) || f.name, team: f.team, wids: okWids(d.wids) ? d.wids.slice() : f.wids.slice(), picks: {}, look: Look.clean(d.look), f, inp: null, inpAt: 0, q: [], ack: 0, hello: true, hb: true, quiet: 0 }; fr.picks = okPicks(d.picks, fr.wids); flush(); evs = [];
          mid = newMid(); isBack(fr); // (into the list only after the word that starts it: the first thing they hear has to be that one)
          c.send({ t: 'start', roster: G.fighters.map(x => rosterOf(fr, x)), you: G.fighters.indexOf(f), size: 1, map: G.map.id, mid, sc: flipSc(fr), q: N.qu ? 1 : 0, live: { st: G.state, sT: r2(G.stateT), rt: r2(G.roundTime), rd: G.round, p: G.fighters.map(x => [r2(x.pos.x), r2(x.pos.y), r2(x.pos.z), r2(x.yaw)]) } }); friends.push(fr);
        });
      });
    };
    go();
  }
  // the one running the duel is gone: it goes on here, from what is on this screen
  function takeDuel() {
    const p = peer, q = N.qu, e = foe(); send({ t: 'took' }); peer = hostConn = null; if (p) setTimeout(() => { try { p.destroy(); } catch (er) { } }, 1500);
    clearClient(); G.projectiles = []; G.hazards = []; G.timers = []; friends = []; evs = []; lobby = null; code = ''; N.cl = false; N.ho = true; N.moved = true; G.teamSize = 1;
    for (const f of [me, e]) { f.net = null; f.act = f.buffer = f.ibuf = null; f.line = []; f.st = {}; f.healing = null; f.hurtBy = {}; f.netLock = f.netGrit = false; f.moveDir.set(0, 0, 0); f.knock.set(0, 0, 0); f.dmgMul = 1; f.ctrl = null; f._ownRoll = null; f.isPlayer = f.human = true; }
    for (const k of OWN) delete me[k]; G.player = me; G.fighters = [me, e]; if (q) N.qu = { mode: 1, k: 0, at: 0, res: [], next: 0, moved: true }; gone(e);
  }
  // back into a duel that goes on without you
  async function goBack(my, until) {
    if (backBusy) return; backBusy = true; const inside = inMatch(); if (N.ac) leave(); const tok = ++wTok; dropTicket(); if (inside) G.msg('', 'The connection was gone · coming back…', 6); backBar();
    let r = ''; while (tok === wTok && Date.now() < until) { r = await tryBack(tok, my); if (r === 'ok' || r === 'over' || tok !== wTok) break; await sleep(900); }
    backBusy = false; backBar(); if (r === 'ok' || tok !== wTok) return; if (inside && G.state !== 'menu') toMenu(); warNews('That duel is over already.');
  }
  function tryBack(tok, my) {
    return new Promise((res) => {
      const p = new Peer(peerOpts()); let done = false; const fin = (r) => { if (done) return; done = true; clearInterval(tm); try { p.destroy(); } catch (e) { } res(r); }, tm = patience(9000, () => fin('dead'));
      p.on('error', (e) => fin(e.type === 'peer-unavailable' ? 'none' : 'net'));
      p.on('open', async () => {
        await relaySoon(); if (done) return; const c = p.connect(PREFIX + 'r-' + my, { reliable: true });
        c.on('open', () => c.send({ t: 'back', name: N.name, wids: G.playerWeapons, picks: pickMap(), look: Purse.look }));
        c.on('data', (d) => {
          if (done) { if (hostConn === c) fromHost(d); return; } if (!d || d.t === 's') return; if (d.t !== 'start') return fin('over'); if (tok !== wTok) return fin('stop');
          done = true; clearInterval(tm); peer = p; hostConn = c; code = ''; N.ac = N.cl = true; N.ho = N.moved = false; N.looking = 0; N.qu = d.q ? { mode: 1, at: 0 } : null; fromHost(d); res('ok');
        });
        const end = () => { if (hostConn === c) hostGone(); else fin('dead'); }; c.on('close', end); c.on('error', end);
      });
    });
  }
  N.goBack = () => { const t = ticket(); if (t) goBack(t.mid, t.at + BACK); };
  N.duelOver = () => { dropTicket(); N.away = null; mid = ''; if (!friends.length) closeDoor(); awayTag(); }; // (the match has its result)
  // nobody else is here any more: back to the waiting room, and whoever took a duel over looks for a new one
  function onward() { if (!N.qu || !N.qu.moved) return toMenu(); leave(); toMenu(); stay(); const t = wTok; setTimeout(() => { if (t === wTok) N.findMatch(1); }, 300); }
  function awayTag() {
    const e = $$('awayTag'), a = N.away; e.classList.toggle('on', !!a && inMatch()); if (!a) return; const s = Math.max(0, Math.ceil((a.until - performance.now()) / 1000)), x = `${a.f.name} left|${s} s to come back · you can still hit them`; if (e.dataset.x === x) return; e.dataset.x = x;
    e.textContent = ''; e.appendChild(document.createTextNode(x.split('|')[0])); const m = document.createElement('small'); m.textContent = x.split('|')[1]; e.appendChild(m);
  }
  function backBar() {
    const e = $$('backBar'), t = G.state === 'menu' && !N.ac && !N.looking && !G.warm ? ticket() : null, on = G.state === 'menu' && (backBusy || !!t); e.classList.toggle('on', on); if (!on) return;
    $$('backTxt').textContent = backBusy ? 'Going back into your duel…' : `Your duel against ${t.name} is still on`; const b = $$('backGo'); b.style.display = backBusy ? 'none' : ''; if (t) b.textContent = `Reconnect (${Math.max(0, Math.ceil((t.at + BACK - Date.now()) / 1000))})`;
  }
  setInterval(() => {
    const now = performance.now(), d = Math.min(now - quietAt, 350); quietAt = now; backBar(); if (!N.away) $$('awayTag').classList.remove('on'); // (a stall of this computer does not count as silence of the other one)
    if (N.cl && !N.world && now - hbAt > 1000) { hbAt = now; send({ t: 'hb' }); } // ("still here", also with the tab in the background)
    if (N.ho && !N.world) for (const fr of friends.slice()) if (fr.hb && !(duel() && fr.f) && (fr.quiet = (fr.quiet || 0) + d) > 15000) { try { fr.conn.close(); } catch (e) { } dropFriend(fr); } // (lobby and bigger matches: gone without a word. A bot takes over instead of a body that stands there)
    if (!duel()) return; const most = G.state === 'countdown' && G.round === 1 ? 15000 : QUIET; // (still loading)
    if (N.away) {
      awayTag(); if (now < N.away.until) return; const f = N.away.f; for (const fr of friends.filter(x => x.f === f)) { fr.f = null; friends.splice(friends.indexOf(fr), 1); try { fr.conn.close(); } catch (e) { } }
      const lone = N.moved && !N.qu; endMatch(f.name + ' did not come back'); if (lone) { leave(); $$('rematchBtn').style.display = 'none'; } return;
    }
    if (now - ticketAt > 1000) { ticketAt = now; keepTicket(); }
    if (N.cl) { if ((quiet += d) > most) { quiet = 0; takeDuel(); } } else for (const fr of friends) if (fr.f && fr.hb && (fr.quiet = (fr.quiet || 0) + d) > most) gone(fr.f);
  }, 250);

  // The warm-up (user, 2026-12-27: "you don't want to just sit waiting for a load-in screen ... test your combat, warm up"): a fight against bots on your own screen only, whenever you click it during a search. You come back when you fall, nothing counts.
  // Behind it the search and the lobby go on. While it lasts everybody outside this file sees Net as switched off (below), so nothing of it reaches the others; when every place is taken by a real player the match loads over it.
  N.startNow = () => { const m = N.qu ? N.qu.mode : N.looking || (joining ? 3 : 0); if (G.state !== 'menu' || !m || N.full) return; G.warmNext = m; startMatch(); seekTag(); };
  let seekWas = ''; function seekTag() {
    const m = G.warm && G.state !== 'menu' ? (N.qu ? N.qu.mode : N.looking || (joining ? 9 : 0)) : 0, n = N.qu ? N.count || 1 : 1, key = m ? [m, n, N.full, N.qu && N.qu.playing].join() : ''; if (key === seekWas) return; seekWas = key; const e = $$('seekTag'); e.classList.toggle('on', !!m);
    if (m) e.innerHTML = '<i></i>' + (N.full ? 'Everyone is here<small>Starting the match…</small>' : N.qu && N.qu.playing ? 'Match found<small>You join it in the next round</small>' : m === 9 ? 'Looking for the battle<small>It loads by itself</small>' : m === 1 ? 'Looking for an opponent<small>The match starts when they are here</small>' : `Looking for players: ${n} of 6<small>The match starts when everyone is in</small>`);
  }
  N.stopFinding = () => {
    since = 0; if (N.ho && qPeer) { // back to the lobby with your friends, strangers go
      const p = qPeer; qPeer = null; N.qu = null; for (const fr of friends.filter(f => f.pub)) { try { fr.conn.send({ t: 'bye' }); } catch (e) { } friends.splice(friends.indexOf(fr), 1); }
      setTimeout(() => { try { p.destroy(); } catch (e) { } }, 300); showLobby(true); pushLobby(); return;
    }
    joining = 0; since = 0; leave(); G.quickPick = 0; G.warPick = false; if (G.state === 'menu') G.empty = false; queueBar();
  };

  // ---------- the open war: always on ----------
  // One well-known place on the introducer (warId). Whoever finds nobody there opens it and their browser runs the war,
  // everyone after that walks straight in and takes a bot's place. When the one running it leaves, the next player in line carries
  // on from what is on their screen (places, score, numbers) and the others come back to their own fighter.
  // Free For All Teams (inside: G.empty) is a second place of the same kind that never ends: two bots a side until both teams have three players, then none.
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
  N.reseat = (i, f) => { flush(); replaceFighter(i, f, true); sendSeat(f); }; // (quickarm.js: the test server only)
  function sitDown(i, f, keep) { flush(); replaceFighter(i, f, keep); const s = G.map.spawns(campOf(f.team), Math.floor(Math.random() * 10)); f.reset(s.p, s.yaw); f.safeT = G.time + WAR.safe; }
  function botSeat(i, bot = !emptyWar()) {
    if (!bot) { const f = vacant(G.fighters[i].team); sitDown(i, f); sendSeat(f); return; }
    const o = G.fighters[i], used = new Set(G.fighters.map(f => f.name)), f = new Fighter(o.team, botLoadout(new Set(G.fighters.filter(x => x.team === o.team).map(x => x.wids[0]).slice(0, 5))), BOT_NAMES.find(n => !used.has(n)) || 'Soldier', false);
    new Bot(f, 'normal'); sitDown(i, f); sendSeat(f);
  }
  // Free For All Teams: two bots on each side (one more for a side that is a player short) until both have three players
  function fewBots() {
    if (G.fighters.some(f => f.back)) return;
    const h = [0, 1].map(t => G.fighters.filter(f => f.human && f.team === t).length);
    for (const t of [0, 1]) {
      const want = Math.min(h[0], h[1]) >= 3 ? 0 : 2 + clamp(h[1 - t] - h[t], 0, 2), bots = G.fighters.filter(f => f.team === t && !f.human && !f.gone && !f.back);
      if (bots.length < want) { const i = G.fighters.findIndex(f => f.team === t && f.gone); if (i >= 0) botSeat(i, true); }
      else if (bots.length > want) { const b = bots.find(f => !f.alive) || bots.find(f => !G.fighters.some(e => e.alive && e.team !== t && d2(e.pos, f.pos) < 20)); if (b) botSeat(G.fighters.indexOf(b), false); } // (not in the middle of a fight)
    }
  }
  // Players even themselves out too: when one side has two players more, the last one to join it changes sides,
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
      f = new Fighter(team, fr.wids.slice(), fr.name, true, fr.picks, fr.look); f.human = true; sitDown(G.fighters.indexOf(o), f); if (stats) f.stats = stats; sendSeat(f); say(stats ? `${fr.name} changed sides to even the teams` : `${fr.name} joined the war`);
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
    if (fr && fr.gearNew) { fr.gearNew = false; const n = new Fighter(f.team, fr.wids.slice(), fr.name, true, fr.picks, fr.look); n.human = true; sitDown(i, n, true); fr.f = n; new RemoteCtrl(n, fr); sendSeat(n); return n; }
    return f;
  };
  N.applyGear = () => {
    const now = gearNow(); if (now === gearSent || !G.player) return; gearSent = now;
    G.msg('', 'Your new weapons come with your next life (at once if you are in your camp)', 3);
    if (N.cl) send({ t: 'gear', name: N.name, wids: G.playerWeapons, picks: pickMap(), look: Purse.look });
    else { G.gearNew = true; if (inCamp(G.player)) respawn(G.player); }
  };
  N.worldTick = () => {
    const now = performance.now(); if (emptyWar()) { if (N.ho) evenTeams(); fewBots(); }
    for (let i = 0; i < G.fighters.length; i++) { const f = G.fighters[i]; if (f.back && G.time > f.back) botSeat(i); } // did not come back
    for (const fr of friends.slice()) if (fr.live && now - fr.inpAt > 60000) { try { fr.conn.send({ t: 'afk' }); } catch (e) { } dropFriend(fr); setTimeout(() => { try { fr.conn.close(); } catch (e) { } }, 500); }
  };
  // carry the war on from what is on this screen
  function takeOver() {
    clearClient(); G.projectiles = []; G.hazards = []; G.timers = []; friends = []; evs = []; N.cl = false; G.gearNew = false;
    for (const f of G.fighters) {
      f.net = null; f.act = null; f.buffer = null; f.st = {}; f.healing = null; f.hurtBy = {}; f.netLock = f.netGrit = false; f.moveDir.set(0, 0, 0); f.dmgMul = 1; f.ctrl = null;
      if (f.boss) { f.foe = null; new WarMind(f); Cinder.f = f; if (f.asleep) Cinder.wake = BOSS.first; continue; }
      if (f === me) { for (const k of OWN) delete f[k]; f.isPlayer = f.human = true; }
      else { if (f.human) f.back = G.time + 15; f.human = f.isPlayer = false; if (!f.gone && !(f.back && emptyWar())) new Bot(f, 'normal'); }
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
      const fin = (r) => { if (done) return; done = true; clearTimeout(tm); if (r !== 'ok') try { p.destroy(); } catch (e) { } res(r); }, tm = setTimeout(() => fin('dead'), 9500);
      p.on('error', (e) => fin(e.type === 'peer-unavailable' ? 'none' : 'net'));
      p.on('open', async () => {
        await relaySoon(); if (done) return; const c = p.connect(warId(), { reliable: true }); gearSent = gearNow();
        c.on('open', () => c.send({ t: 'hello', name: N.name, wids: G.playerWeapons, picks: pickMap(), look: Purse.look, seat }));
        c.on('data', (d) => {
          if (done) { if (hostConn === c) { lastWord = performance.now(); fromHost(d); } return; }
          if (!d || d.t === 'full') return fin('full'); if (d.t !== 'start') return; if (tok !== wTok) return fin('stop');
          done = true; clearTimeout(tm); peer = p; hostConn = c; joining = 0; N.ac = N.cl = N.world = true; N.ho = false; lastWord = performance.now(); fromHost(d); res('ok');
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
        if (N.cl) takeOver(); peer = p; friends = []; N.ac = N.ho = N.world = true; N.cl = false; wireHost(p); fin('ok');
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
    if (N.cl) takeOver(); N.ac = N.ho = false; openWar(); G.msg('NO CONNECTION', emptyWar() ? 'Nobody can join you right now' : 'You are playing with bots only', 4);
  }
  function openWar() { if (inMatch()) return; joining = 0; if (G.warm) clearArena(); G.warm = 0; G.world = true; gearSent = gearNow(); G.gearNew = false; startMatch(); G.player.name = N.name || 'You'; }
  // Two browsers sometimes cannot reach each other (strict networks, VPNs), and the relay may be closed for the month or blocked too. Say so instead of quietly opening a second war.
  function cantReach() {
    const el = $$('warMsg'); if (!el) return; if (G.warm) G.msg('NO WAY IN', 'The battle is on, but your connection cannot reach it', 5); else if (G.state === 'menu') showPage('pgModes');
    el.innerHTML = '<div class="warNo"><b>The war is running, but your connection cannot reach it.</b><br>A VPN or a strict network, on your side or on the side of the player running it, is the usual cause. Try with the VPN off or on another network, or ask that player to do the same.<br><button class="btn sm" id="warRetry">Try again</button> <button class="btn sm" id="warApart">Play in a separate war</button></div>';
    $$('warRetry').onclick = () => N.joinWar(); $$('warApart').onclick = () => N.joinWar(true); el.scrollIntoView({ block: 'nearest' });
  }
  N.joinWar = async (apart) => {
    if (joining || N.ac) return; const my = joining = performance.now(); room = 1; warMsg(''); N.full = false; N.qNote = ''; queueBar(); const slow = setTimeout(() => { if (joining === my) N.qNote = 'Somebody is there, still connecting…'; }, 6000);
    try { await enterWar({ apart: apart === true }); } finally { clearTimeout(slow); if (joining === my) { joining = 0; N.qNote = ''; queueBar(); } }
  };
  N.links = () => [...friends.map(fr => fr.conn), hostConn].filter(c => c && c.open); // (for the lag report: lagreport.js)
  N.role = () => N.ho ? 'host' : N.cl ? 'guest' : N.looking ? 'looking' : 'off'; // (also during a warm-up; for the tests)
  N.warInfo = () => ({ room, rank, host: N.ho, friends: friends.length });

  // ---------- menu wiring ----------
  N.setupMenu = () => {
    if (!N.name) N.name = 'Player' + Math.floor(Math.random() * 90 + 10);
    if (Names.why(N.name)) N.name = 'Player' + Math.floor(Math.random() * 90 + 10); const nm = $$('mpName'), no = $$('nameNo'); nm.value = N.name;
    nm.oninput = () => { const w = Names.why(nm.value); no.textContent = w; nm.classList.toggle('bad', !!w); if (!w) { N.name = nm.value.trim(); saveSettings(); } }; // (a name that is not allowed is never used: the last good one stays)
    nm.addEventListener('blur', () => { if (Names.why(nm.value)) { nm.value = N.name; nm.classList.remove('bad'); setTimeout(() => { no.textContent = ''; }, 2500); } });
    $$('hostBtn').onclick = () => { Sfx.init(); hostGame(); };
    $$('joinBtn').onclick = () => { Sfx.init(); joinGame($$('mpCode').value, $$('mpCodePass').value); };
    $$('mpCode').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') joinGame($$('mpCode').value, $$('mpCodePass').value); });
    for (const id of ['mpName', 'mpPass', 'mpCodePass']) $$(id).addEventListener('keydown', (e) => e.stopPropagation());
    $$('chatSend').onclick = chatSend;
    $$('chatText').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') chatSend(); });
    const hi = $$('mpHideIp'); hi.checked = N.hideIp; hi.onchange = () => { N.hideIp = hi.checked; saveSettings(); };
    if (RELAY_OK) $$('mpHideIpRow').style.display = '';
    $$('goCrowd').onclick = () => { Sfx.init(); N.crowdStart(true); }; for (const id of ['warGo', 'hostBtn', 'joinBtn']) $$(id).addEventListener('click', () => { if (!G.world) N.crowdStart(true); }); // (playing online anyway)
    try { if (localStorage.getItem(CROWD_KEY) === '1' && !/[?&]guest=/.test(location.search)) dirStart(); } catch (e) { } N.drawCrowd();
    $$('palJoin').onclick = () => { Sfx.init(); joinPal($$('palIn').value); }; $$('palIn').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { Sfx.init(); joinPal($$('palIn').value); } }); $$('palIn').addEventListener('input', () => { $$('palIn').value = palClean($$('palIn').value); palMsg(''); });
    $$('palCopy').onclick = async () => { const b = $$('palCopy'); try { await navigator.clipboard.writeText(palCode()); b.textContent = 'Copied'; } catch (e) { const r = document.createRange(); r.selectNodeContents($$('palCode')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Press Ctrl+C'; } setTimeout(() => { b.textContent = 'Copy'; }, 2500); }; palAt = performance.now() - 2500; palDraw();
    $$('backGo').onclick = () => { Sfx.init(); N.goBack(); }; $$('qNow').onclick = () => { Sfx.init(); N.startNow(); }; $$('qStop').onclick = () => N.stopFinding(); $$('mpFill').onchange = () => { if (N.ho) pushLobby(); };
    $$('mpLink').onclick = async () => {
      const u = location.origin + location.pathname + '?join=' + code, b = $$('mpLink'); try { await navigator.clipboard.writeText(u); b.textContent = 'Link copied'; } catch (e) { prompt('Copy this link and send it to your friends:', u); }
      setTimeout(() => { b.textContent = 'Copy invite link'; }, 2500);
    };
    const jc = (new URLSearchParams(location.search).get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (jc.length === 6) setTimeout(() => { history.replaceState(null, '', location.pathname); $$('palIn').value = jc; showPage('pgHome'); palMsg('A friend invited you: press Join.'); $$('palJoin').classList.add('glow'); }, 0);
    if (jc.length === 4) setTimeout(() => { history.replaceState(null, '', location.pathname); $$('mpCode').value = jc; G.teamSize = 3; showPage('pgOnline'); $$('mpMsg').textContent = 'A friend invited you: press Join.'; $$('joinBtn').classList.add('glow'); }, 0);
    $$('mpLeave').onclick = () => { leave(); if (typeof showPage === 'function') showPage('pgOnline'); };
    document.querySelectorAll('.modeBtn').forEach(b => b.addEventListener('click', () => { if (N.ho) pushLobby(); }));
    window.addEventListener('beforeunload', () => { if (N.ac) leave(); });
    // the host keeps the fight running even when its tab is in the background
    try {
      const wk = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' })));
      wk.onmessage = () => { if (N.ho && inMatch() && performance.now() - (G.lastRaf || 0) > 60) stepFrame(performance.now()); }; // (Chrome stops drawing hidden or covered tabs)
    } catch (e) { }
  };
  return N;
})();
