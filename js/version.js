'use strict';
// Browsers keep an old copy of the page for a while after a new version is published. The game asks the site which version it has now:
// right after opening it swaps to that by itself, later on (never during a match) a button offers it.
const Version = (() => {
  const mine = $('ver').textContent.trim(), t0 = performance.now(); let last = -1e9;
  function go(v) { const u = new URL(location.href); u.searchParams.set('u', v); location.replace(u); } // (another address: not the copy the browser kept)
  async function check() {
    if (G.state !== 'menu' || Net.active || performance.now() - last < 30000) return; last = performance.now();
    try {
      const u = new URL(location.pathname, location.origin); u.searchParams.set('check', Date.now());
      const m = (await (await fetch(u, { cache: 'no-store' })).text()).match(/id="ver">(v[\w-]+)</);
      if (!m || m[1] === mine || G.state !== 'menu' || Net.active) return;
      const tried = new URL(location.href).searchParams.get('u') === m[1]; // (tried already and still old: no endless reloading)
      if (!tried && performance.now() - t0 < 6000) go(m[1]); else { const b = $('newVer'); b.style.display = 'block'; b.onclick = () => go(m[1] + '-' + Date.now()); }
    } catch (e) { } // (offline: play what is here)
  }
  // ---------- a message from the dev to everybody (news.json on the site, written by "Message all players.cmd") ----------
  // It stays on the title screen for a day, and slides in once for whoever is playing.
  let seen = 0;
  async function news() {
    let n; try { const r = await fetch('news.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return; n = await r.json(); } catch (e) { return; }
    const text = n && typeof n.text === 'string' ? n.text.slice(0, 200).trim() : '', at = +(n && n.at) || 0, on = text && Date.now() / 1000 - at < 86400;
    const m = $('devMenu'); m.textContent = on ? 'From the dev: ' + text : ''; m.style.display = on ? '' : 'none';
    if (!on) { $('devMsg').classList.remove('show'); return; }
    if (at === seen) return; seen = at; if (G.state === 'menu') return;
    const b = $('devMsg'); b.lastElementChild.textContent = text; b.classList.add('show'); Sfx.play('tick', 1); clearTimeout(news.t); news.t = setTimeout(() => b.classList.remove('show'), 15000);
  }
  news(); setInterval(news, 30000);
  check(); setInterval(check, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  return { mine, check, news };
})();
