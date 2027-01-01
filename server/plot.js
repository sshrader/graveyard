// "Your plot": what a wallet holds, read from the chain, with each coin judged by the same rules as everybody else's.
// Only a public address is ever used. Nothing here can sign or move anything.
import { examine, headline } from './verdict.js'; import { fromDex, decent, clean, MINT } from './data.js';
const DEX = () => process.env.DEX_URL || 'https://api.dexscreener.com', PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
// Dollar coins and wrapped SOL are not memecoins, and nobody should be told they are dying.
const SKIP = new Set(['So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', 'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB', '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo']);
export const withPeak = (c) => ({ ...c, peak: Math.max(c.peak || 0, c.mc && c.c24 != null && c.c24 < 0 && c.c24 > -100 ? c.mc / (1 + c.c24 / 100) : 0) || c.mc });

/** Prices for many coins, 30 to a question. Coins nobody trades are simply missing from the answer. */
export async function prices(mints, fetchFn = fetch) {
  const out = new Map(); let bad = 0; for (let i = 0; i < mints.length; i += 30) { const b = mints.slice(i, i + 30); try { const r = await fetchFn(DEX() + '/tokens/v1/solana/' + b.join(','), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); for (const m of b) { const c = fromDex(j, m); if (c && c.mint === m) out.set(m, withPeak(c)); } } catch (e) { bad++; b.forEach((m) => out.set(m, null)); } }
  if (bad && bad === Math.ceil(mints.length / 30)) throw new Error('prices did not answer'); return out;
}
export function makePlot({ rpc, fetchFn = fetch, now = Date.now }) {
  const memo = new Map(), busy = new Map();
  async function read(w) {
    const got = await Promise.all(PROGRAMS.map((p) => rpc('getTokenAccountsByOwner', [w, { programId: p }, { encoding: 'jsonParsed' }]))), by = new Map(); let empty = 0, emptySol = 0;
    for (const r of got) for (const a of (r && r.value) || []) { const i = a.account && a.account.data && a.account.data.parsed && a.account.data.parsed.info; if (!i || !MINT.test(i.mint || '') || i.state === 'frozen') continue; const t = i.tokenAmount || {}, n = Number(t.uiAmountString || t.uiAmount || 0), lam = Number(a.account.lamports) || 0; if (!(n > 0)) { empty++; emptySol += lam; continue; } if (SKIP.has(i.mint) || (t.decimals === 0 && n === 1)) continue; const o = by.get(i.mint) || { n: 0, lam: 0 }; o.n += n; o.lam += lam; by.set(i.mint, o); }
    const all = [...by.keys()], mints = all.slice(0, 300), px = mints.length ? await prices(mints, fetchFn) : new Map(), coins = [];
    for (const m of mints) { const h = by.get(m), c = px.get(m); if (c === null) { coins.push({ mint: m, s: m.slice(0, 4), name: '', held: h.n, rent: h.lam / 1e9, state: 'unread', head: 'Could not be read just now' }); continue; } if (!c) { coins.push({ mint: m, s: m.slice(0, 4), name: 'No market found', held: h.n, rent: h.lam / 1e9, state: 'none', head: 'No trading found', words: 'Nobody is buying or selling it anywhere we can see.' }); continue; } const v = examine(c, now()), ok = decent(c); coins.push({ mint: m, s: ok ? c.s : 'Hidden', name: ok ? c.name : 'Name hidden', held: h.n, rent: h.lam / 1e9, usd: c.px ? c.px * h.n : null, mc: c.mc, liq: c.liq, t1: c.t1, born: c.born, peak: Math.round(v.peak || 0), state: v.state, cause: v.cause, weak: v.weak, head: headline(v) }); }
    coins.sort((a, b) => (b.usd || 0) - (a.usd || 0)); const gone = coins.filter((c) => c.state === 'dead' || c.state === 'none');
    return { at: now(), wallet: w, coins, more: all.length - mints.length, empty, emptySol: emptySol / 1e9, goneSol: gone.reduce((s, c) => s + c.rent, 0) };
  }
  return (w) => { const h = memo.get(w); if (h && now() - h.at < 60000) return Promise.resolve(h); if (busy.has(w)) return busy.get(w); const j = read(w).then((r) => { memo.set(w, r); if (memo.size > 500) memo.delete(memo.keys().next().value); return r; }).finally(() => busy.delete(w)); busy.set(w, j); return j; };
}
export { clean };
