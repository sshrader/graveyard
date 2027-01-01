// The site's own coin: the last one launched from /admin on this network, or TOKEN_CA if that is set. Numbers are read from the
// chain, and from the price service once it trades on mainnet.
import { createRequire } from 'node:module'; import { MINT, clean } from './data.js'; import { prices } from './plot.js';
const need = createRequire(import.meta.url), chain = need('./launcher/chain.js'), core = need('./launcher/core.js'), SOL = 'So11111111111111111111111111111111111111112';
export const call = async (url, method, params) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(15000) }), j = await r.json().catch(() => ({})); if (j.error || !r.ok) throw new Error('the Solana server said ' + String((j.error && j.error.message) || r.status).slice(0, 120)); return j.result; };
// Wallets and their coins are on mainnet, whatever network the launcher is set to.
export const mainRpc = () => core.rpcUrl({ ...core.cfg(), cluster: 'mainnet' });
export function makeOwn({ log = () => {} } = {}) {
  let memo = null, busy = null;
  function which() { const c = core.cfg(); if (MINT.test(core.env('TOKEN_CA'))) return { mint: core.env('TOKEN_CA'), s: clean(core.env('TOKEN_SYMBOL').replace(/^\$/, ''), 12) || 'COIN', cluster: 'mainnet' }; const l = Object.values(core.loadBook(c).launched).sort((a, b) => b.at - a.at)[0]; return l ? { mint: l.mint, s: l.symbol, name: l.name, img: l.img, at: l.at, wallet: l.wallet, venue: core.venueOf(l), cluster: c.cluster } : null; }
  async function read(w) {
    const url = core.rpcUrl({ ...core.cfg(), cluster: w.cluster }), rpc = (m, p) => call(url, m, p), o = { ...w, seen: Date.now() }; delete o.wallet;
    try { const x = await chain.coinChain(rpc, w.mint, null, url, w.venue === 'launchlab' ? chain.PROGRAMS[w.cluster] : chain.PUMP); o.holders = x.holderCount; o.holdersMore = !!x.holderCountCapped; o.top10 = x.top10Pct; if (x.pool) { o.progress = x.pool.progress; o.raised = x.pool.raisedSol; o.mcSol = x.pool.marketCapSol; o.done = x.pool.complete; } } catch (e) { log('own coin:', e.message); }
    try { const p = await prices(w.cluster === 'mainnet' ? [w.mint, SOL] : [SOL]), c = p.get(w.mint), s = p.get(SOL); if (c) { o.mc = c.mc; o.liq = c.liq; o.v24 = c.v24; if (!o.name) o.name = c.name; } else if (o.mcSol && s && s.px) o.mc = o.mcSol * s.px; } catch (e) { /* market cap in SOL still shows */ } return o;
  }
  // Answers at once with what it has, and refreshes behind the scenes, so a slow chain never holds up the page.
  return { which, forget() { memo = null; }, get() { const w = which(); if (!w) return null; if (!memo || memo.mint !== w.mint) memo = { ...w, seen: 0 }; if (Date.now() - memo.seen > 60000 && !busy) busy = read(w).then((o) => { const now = which(); if (now && now.mint === o.mint) memo = o; }).catch((e) => log('own coin:', e.message)).finally(() => { busy = null; }); const { wallet, seen, ...v } = memo; return v; } };
}
