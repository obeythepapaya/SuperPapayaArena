'use strict';
// Browsers keep an old copy of the page for a while after a new version is published. The game asks the site which version is the newest:
// right after opening it swaps to that by itself, later on (never during a match) a button offers it.
const Version = (() => {
  const mine = $('ver').textContent.trim(), t0 = performance.now(); let last = -1e9;
  function go(v) { const u = new URL(location.href); u.searchParams.set('u', v); location.replace(u); } // (another address: not the copy the browser kept)
  async function check() {
    if (G.state !== 'menu' || Net.active || performance.now() - last < 30000) return; last = performance.now();
    try {
      const u = new URL(location.pathname, location.origin); u.searchParams.set('check', Date.now());
      const m = (await (await fetch(u, { cache: 'no-store' })).text()).match(/id="ver">(v(\d+))</);
      if (!m || +m[2] <= +mine.slice(1) || G.state !== 'menu' || Net.active) return;
      const tried = new URL(location.href).searchParams.get('u') === m[1]; // (tried already and still old: no endless reloading)
      if (!tried && performance.now() - t0 < 6000) go(m[1]); else { const b = $('newVer'); b.style.display = 'block'; b.onclick = () => go(m[1] + '-' + Date.now()); }
    } catch (e) { } // (offline: play what is here)
  }
  check(); setInterval(check, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  return { mine, check };
})();
