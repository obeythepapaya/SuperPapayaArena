'use strict';
// "Copy lag report" (user, 2026-12-29: a friend lagged and there was no way to see why; "super ez to do"). While you play, how long each picture took and how the connection does is noted down, the last two minutes, in memory only.
// One click in the Esc menu (or in the settings) puts it all together as text and copies it. Nothing is ever sent by the game: it leaves this computer only if you paste it somewhere yourself. No name, no address, nothing about you is in it.
const Lag = (() => {
  const N = 24000, KEEP = 120000, T = new Float64Array(N), gap = new Float32Array(N), cpu = new Float32Array(N); let head = 0, size = 0, prev = 0, last_ = 0, worst = [], best = '';
  const seenAt = new WeakMap(), links = []; // the lines to the other players: { rtt: [[when, ms]], gaps: [[when, ms]], how }
  const sf = stepFrame; stepFrame = function (now) { // (every picture goes through here)
    const a = performance.now(), p0 = renderer && renderer.info.programs ? renderer.info.programs.length : 0; sf(now); const b = performance.now(), on = (G.state === 'fight' || G.state === 'roundEnd') && !document.hidden && !G.netPaused;
    if (on && prev) { const g = a - prev; T[head] = a; gap[head] = g; cpu[head] = b - a; head = (head + 1) % N; if (size < N) size++;
      if (g > 45) { worst.push([a, g, last_, renderer.info.programs.length - p0]); if (worst.length > 60) worst.sort((x, y) => y[1] - x[1]).length = 30; } } // (last_: how much of that wait was the work for the picture before)
    last_ = b - a; prev = on ? a : 0;
  };
  // the mouse: a single step far bigger than the ones just before it is the browser's doing, not a hand (user, 2026-12-30: a friend's view shot away)
  const M = { n: 0, max: 0, what: '', at: 0, v: 0 };
  document.addEventListener('mousemove', (e) => { if (!document.pointerLockElement || G.state !== 'fight') return; const d = Math.hypot(e.movementX, e.movementY), gone = Math.max(1, e.timeStamp - M.at), v = d / gone; if (d > 200 && gone < 60 && v > 10 * Math.max(M.v, 0.5)) { M.n++; if (d > M.max) { M.max = d; const f = G.player; M.what = f ? f.wid + (f.act ? ' ' + f.act.kind : '') : ''; } } else M.v = gone > 60 ? v : M.v * 0.7 + v * 0.3; M.at = e.timeStamp; });
  // the connection, every two seconds: how long a message takes there and back, and by which way (straight or over a relay). Addresses are not looked at
  async function look() {
    if (typeof Net === 'undefined' || !Net.links) return; const now = performance.now();
    for (const c of Net.links()) { let L = seenAt.get(c); if (!L) { L = { rtt: [], gaps: [], how: '?', at: 0 }; seenAt.set(c, L); links.push(L); if (links.length > 12) links.shift(); c.on('data', () => { const t = performance.now(); if (L.at && t - L.at < 20000 && !document.hidden && G.state === 'fight') { L.gaps.push([t, t - L.at]); if (L.gaps.length > 9000) L.gaps.splice(0, 3000); } L.at = t; }); }
      try { const pc = c.peerConnection; if (!pc) continue; const R = await pc.getStats(); let pair = null; R.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = R.get(r.selectedCandidatePairId); }); if (!pair) R.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; }); if (!pair) continue;
        if (pair.currentRoundTripTime != null) { L.rtt.push([now, pair.currentRoundTripTime * 1000]); if (L.rtt.length > 90) L.rtt.shift(); } const l = R.get(pair.localCandidateId), r = R.get(pair.remoteCandidateId), k = (x) => (x ? x.candidateType : '?'); L.how = k(l) === 'relay' || k(r) === 'relay' ? 'over a relay' : k(l) === 'host' && k(r) === 'host' ? 'same network' : 'direct'; } catch (e) { } }
  }
  setInterval(() => { if (G.state === 'fight' || G.state === 'countdown') look(); }, 2000);
  const at = (l, q) => { if (!l.length) return 0; const s = l.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; }, ms = (x) => (x < 10 ? x.toFixed(1) : Math.round(x)) + ' ms';
  const card = () => { try { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)).replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 110); } catch (e) { return '?'; } };
  const browser = () => { const u = navigator.userAgent, m = /(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/.exec(/Edg\//.test(u) ? u.slice(u.indexOf('Edg/')) : /OPR\//.test(u) ? u.slice(u.indexOf('OPR/')) : u) || ['', '?', '']; return ({ Edg: 'Edge', OPR: 'Opera', Version: 'Safari' }[m[1]] || m[1]) + ' ' + m[2] + ' on ' + (/Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Mac/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'ChromeOS' : /Linux/.test(u) ? 'Linux' : '?'); };
  const ref = () => (size ? T[(head - 1 + N) % N] : performance.now()); // (counted back from the last picture of the last fight, so it still works from the main menu later on)
  function numbers() {
    const now = ref(), g = [], c = []; let tot = 0; for (let i = 0; i < size; i++) { const k = (head - size + i + N) % N; if (now - T[k] > KEEP) continue; g.push(gap[k]); c.push(cpu[k]); tot += gap[k]; }
    return { n: g.length, sec: tot / 1000, fps: tot ? g.length * 1000 / tot : 0, g50: at(g, 0.5), g99: at(g, 0.99), max: at(g, 1), over50: g.filter(x => x > 50).length, over100: g.filter(x => x > 100).length, c50: at(c, 0.5), c99: at(c, 0.99) };
  }
  // what it looks like, in plain words
  function verdict(x, gpu, net) {
    const out = []; if (/swiftshader|basic render|llvmpipe|software/i.test(gpu)) out.push('The browser does not use the graphics card at all. Turn on graphics acceleration in the browser settings and restart the browser.');
    else if (/intel|uhd|iris|radeon\(tm\) graphics|vega \d+ graphics/i.test(gpu) && x.fps < 50) out.push('The game runs on the graphics built into the processor. If this computer has a graphics card of its own, tell Windows to use it for the browser (Settings, Display, Graphics).');
    if (x.n > 200) { if (x.fps < 45) out.push(x.c50 > 0.6 * x.g50 ? 'Too few pictures a second: the processor cannot keep up. Close other programs, set Graphics to Low.' : 'Too few pictures a second: the graphics card cannot keep up. Set Graphics to Low, or make the browser window smaller.'); else if (x.over100 > 3 || x.over50 > x.sec / 4) out.push('Enough pictures a second, but it freezes for a moment again and again.'); } else out.push('Not enough played yet: fight for a minute, then copy it again.');
    for (const L of net) { if (L.r50 > 140) out.push('The connection between the players is slow (' + ms(L.r50) + ' there and back).'); if (L.gmax > 400 || L.late > 6) out.push('The connection stops for a moment now and then: Wi-Fi, a VPN or a download can do that.'); }
    if (!out.length) out.push('Nothing bad in the last minutes on this computer.' + (net.length ? ' If it still lags, look at the report of the other player, too.' : '')); return out;
  }
  async function report() {
    await look(); const now = ref(), x = numbers(), gpu = card(), L = Perf.LEVELS[Perf.level], d = renderer.domElement, role = Net.role ? Net.role() : '?';
    const net = links.map(l => { const r = l.rtt.filter(q => now - q[0] < KEEP).map(q => q[1]), g = l.gaps.filter(q => now - q[0] < KEEP).map(q => q[1]); return { how: l.how, n: r.length, r50: at(r, 0.5), rmax: at(r, 1), g50: at(g, 0.5), gmax: at(g, 1), late: g.filter(q => q > 150).length, m: g.length }; }).filter(l => l.n || l.m);
    let power = ''; try { if (navigator.getBattery) { const b = await navigator.getBattery(); if (!b.charging) power = ' | on battery'; } } catch (e) { }
    const bad = worst.filter(w => now - w[0] < KEEP).sort((a, b) => b[1] - a[1]).slice(0, 6).map(w => `${Math.round(w[1])} ms (${Math.max(0, Math.round((now - w[0]) / 1000))} s before the end, ${w[2] > w[1] * 0.6 ? 'game busy' : 'waiting for the card or the browser'}${w[3] ? ', new look built' : ''})`);
    const lines = ['PAPAYA ARENA LAG REPORT ' + $('ver').textContent, 'Looks like: ' + verdict(x, gpu, net).join(' / '), '',
      `Pictures: ${Math.round(x.fps)} a second over ${Math.round(x.sec)} s | usual ${ms(x.g50)}, slowest 1% ${ms(x.g99)}, worst ${ms(x.max)} | over 50 ms: ${x.over50}, over 100 ms: ${x.over100}`, `Work for one picture: ${ms(x.c50)}, slowest 1% ${ms(x.c99)}`, 'Freezes: ' + (bad.join('; ') || 'none'),
      `Graphics card: ${gpu}`, `Graphics setting: ${Perf.mode === 'auto' ? 'Automatic, now ' : ''}${L.name} | picture ${d.width}x${d.height} | screen ${screen.width}x${screen.height} at ${window.devicePixelRatio}`, `Computer: ${browser()} | ${navigator.hardwareConcurrency || '?'} threads${navigator.deviceMemory ? ' | ' + navigator.deviceMemory + (navigator.deviceMemory >= 8 ? '+' : '') + ' GB' : ''}${power}`,
      `Match: ${G.map ? G.map.id || G.mapPick : '-'} | ${G.fighters.length} fighters | ${G.fighters.filter(f => f.human || f.isPlayer).length} players | this computer: ${role}`,
      `Mouse: speed ${Math.round((G.sens || 1) * 100)}%, while aiming ${Math.round(Opt.v.aim * 100)}% of it${Opt.v.toggle ? ', right button switches' : ''} | sudden jumps: ${M.n}${M.n ? ' (biggest ' + Math.round(M.max) + ' dots, ' + M.what + ')' : ''}`,
      ...net.map((l, i) => `Connection ${i + 1}: ${l.how} | there and back ${l.n ? ms(l.r50) + ', worst ' + ms(l.rmax) : '?'} | messages every ${ms(l.g50)}, longest gap ${ms(l.gmax)}, gaps over 150 ms: ${l.late}`)];
    if (!net.length && role !== 'off') lines.push('Connection: nobody connected in the last minutes'); return lines.join('\n');
  }
  async function copy(btn, box) {
    const was = btn.dataset.was || (btn.dataset.was = btn.textContent); btn.textContent = 'One moment…'; let t = '', ok = false; try { t = await report(); } catch (e) { t = 'PAPAYA ARENA LAG REPORT ' + $('ver').textContent + '\nThe report itself failed: ' + String(e.message || e).slice(0, 200); }
    best = t; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { } box.value = t; box.style.display = 'block'; if (!ok) { box.focus(); box.select(); try { ok = document.execCommand('copy'); } catch (e) { } }
    btn.textContent = ok ? 'Copied! Paste it in a message' : 'Select the text and press Ctrl+C'; setTimeout(() => { btn.textContent = was; }, 4000); return ok;
  }
  // the buttons: in the Esc menu and in the settings window (that one can be reached from the main menu as well, after the match)
  const make = (before, cls) => { if (!before) return; const b = document.createElement('button'), a = document.createElement('textarea'); b.className = cls; b.type = 'button'; b.textContent = 'Copy lag report'; b.title = 'Copies how the game runs on this computer, for whoever helps you. No name or address in it, and nothing is sent.'; a.readOnly = true; a.spellcheck = false; a.setAttribute('aria-label', 'Lag report'); a.style.cssText = 'display:none;box-sizing:border-box;width:min(560px,90%);height:112px;flex:none;margin:6px auto;background:rgba(0,0,0,.5);color:#d8d2c4;border:1px solid #6b5a34;border-radius:6px;font:12px/1.4 monospace;padding:8px;resize:none'; before.before(b); if (before.parentNode.classList.contains('more')) before.parentNode.after(a); else b.after(a); b.onclick = () => copy(b, a); return b; };
  const B = [make($('quitBtn'), 'btn'), make($('optDone'), 'btn sm'), make($('lagHere'), 'btn sm')]; if (B[0]) B[0].id = 'lagBtn'; { const r = $('resumeBtn'), hide = () => document.querySelectorAll('textarea[aria-label="Lag report"]').forEach(a => { a.style.display = 'none'; }); if (r) r.addEventListener('click', hide); if ($('optDone')) $('optDone').addEventListener('click', hide); }
  return { report, copy, numbers, links, get text() { return best; } };
})();
