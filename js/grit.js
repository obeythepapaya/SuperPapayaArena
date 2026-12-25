'use strict';
// Heavy attacks have no grit of their own (user, 2026-12-25): anybody can poke you out of one. One bonus in the tree of the three big weapons gives it back:
// 'full' = only a fully charged heavy, from the moment it strikes; 'all' = every heavy, also while it is being charged. (first name: the big trees, second: the small ones)
const HEAVY_GRIT = { gsword: [['gs_open', 'gs_last'], 'full'], gaxe: [['ax_rock', 'ax_crowd'], 'all'], hammer: [['hm_firm', 'hm_heavy'], 'all'] };
for (const w in HEAVY_GRIT) { const H = HEAVY_GRIT[w], n = H[0].map(id => nodeOf(w, id)).find(Boolean); H[2] = n ? n.id : ''; if (n) n.d = n.d.replace(/\s+$/, '') + (H[1] === 'full' ? ' A fully charged heavy attack has grit: only hard CC stops it.' : ' Your heavy attacks have grit, also while you charge them: only hard CC stops them.'); }
// 'full', 'all' or nothing, for the weapon in hand
Fighter.prototype.heavyGrit = function () { const H = HEAVY_GRIT[this.wid], h = this.hk && this.hk[this.wid]; return H && h && h.n.has(H[2]) ? H[1] : ''; };
