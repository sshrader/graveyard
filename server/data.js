// Where the numbers come from. GeckoTerminal is free without a key and counts separate buyers and sellers, which is what gives
// the fakes away. DexScreener is the spare for looking up one coin. Calls are spaced out, because both limit how often we may ask.
const GECKO = () => process.env.GECKO_URL || 'https://api.geckoterminal.com/api/v2', DEX = () => process.env.DEX_URL || 'https://api.dexscreener.com';
export const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAJORS = new Set(['So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);
const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
export const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n);
const RUDE = /nigg|\bfag|hitler|nazi|\brap(e|ist)|kike|chink|cunt|trann|retard/i;
export const decent = (c) => !RUDE.test(c.s + ' ' + c.name);

export function fromPool(p, names) {
  const a = p && p.attributes, rel = p && p.relationships, id = rel && rel.base_token && rel.base_token.data && rel.base_token.data.id; if (!a || !id) return null;
  const mint = String(id).replace(/^solana_/, ''); if (!MINT.test(mint) || MAJORS.has(mint)) return null;
  const t = a.transactions || {}, h = (k) => t[k] || {}, sum = (o, x, y) => (num(o[x]) == null && num(o[y]) == null ? null : (num(o[x]) || 0) + (num(o[y]) || 0)), v = a.volume_usd || {}, c = a.price_change_percentage || {}, tok = (names && names.get(String(id))) || {};
  const px = num(a.base_token_price_usd), c24 = num(c.h24), mc = num(a.market_cap_usd) || num(a.fdv_usd);
  return { mint, pool: clean(a.address, 44), s: clean(tok.symbol || String(a.name || '').split(' / ')[0], 12) || '?', name: clean(tok.name || tok.symbol || String(a.name || '').split(' / ')[0], 40), px, mc, liq: num(a.reserve_in_usd), v1: num(v.h1), v24: num(v.h24), t1: sum(h('h1'), 'buys', 'sells'), t24: sum(h('h24'), 'buys', 'sells'), w1: sum(h('h1'), 'buyers', 'sellers'), w24: sum(h('h24'), 'buyers', 'sellers'), c1: num(c.h1), c24, born: a.pool_created_at ? Date.parse(a.pool_created_at) || null : null, at: Date.now() };
}
const poolsOf = (r) => { const names = new Map(((r && r.included) || []).filter((x) => x.type === 'token').map((x) => [x.id, x.attributes || {}])), d = r && r.data; return (Array.isArray(d) ? d : d ? [d] : []).map((p) => fromPool(p, names)).filter(Boolean); };
/** One coin from DexScreener's list of pools. With a pool named, that pool's numbers. Otherwise the deepest pool's price, and the
 *  trading of every pool added up, because a coin with one idle pool and one busy one is not dead. */
export function fromDex(pairs, a, pool) {
  const all = (Array.isArray(pairs) ? pairs : []).filter((x) => x && x.chainId === 'solana' && x.baseToken && (x.baseToken.address === a || x.pairAddress === a)).sort((x, y) => ((y.liquidity || {}).usd || 0) - ((x.liquidity || {}).usd || 0)), named = pool && all.find((x) => x.pairAddress === pool), p = named || all[0]; if (!p) return null;
  const l = named ? [named] : all.filter((x) => x.baseToken.address === p.baseToken.address), add = (f) => { const v = l.map(f).filter((x) => x != null); return v.length ? v.reduce((m, x) => m + x, 0) : null; }, t = (k) => add((x) => { const o = (x.txns || {})[k]; return o ? (num(o.buys) || 0) + (num(o.sells) || 0) : null; }), c = p.priceChange || {}, born = l.map((x) => num(x.pairCreatedAt)).filter(Boolean);
  return { mint: p.baseToken.address, pool: clean(p.pairAddress, 44), s: clean(p.baseToken.symbol, 12) || '?', name: clean(p.baseToken.name, 40), px: num(p.priceUsd), mc: num(p.marketCap) || num(p.fdv), liq: add((x) => num((x.liquidity || {}).usd)), v1: add((x) => num((x.volume || {}).h1)), v24: add((x) => num((x.volume || {}).h24)), t1: t('h1'), t24: t('h24'), w1: null, w24: null, c1: num(c.h1), c24: num(c.h24), born: born.length ? Math.min(...born) : null, at: Date.now() };
}

export function makeData({ fetchFn = fetch, gap = 1500 } = {}) {
  let rest = 0, last = 0, going = []; const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const stat = { ok: 0, bad: 0, last: '' };
  async function get(url) { const r = await fetchFn(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12000) }); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return r.json(); }
  // The free service allows only so many calls a minute, and our address may be shared with other people's sites. So calls are
  // rationed: looking for old deaths gets the least, keeping candles fresh gets more, and a person waiting for a report gets the most.
  const RATION = { dig: 4, watch: 7, person: 10 };
  async function gecko(path, who = 'watch') {
    const until = Date.now() + (who === 'person' ? 7000 : who === 'dig' ? 600000 : 90000);
    for (;;) { const t = Date.now(); going = going.filter((x) => t - x < 60000); if (t < rest && who !== 'dig') throw Object.assign(new Error('resting'), { status: 429 }); if (t >= rest && going.length < RATION[who] && t - last >= gap) break; if (t > until) throw Object.assign(new Error('busy'), { status: 429 }); await nap(who === 'dig' ? 1000 : 250); }
    last = Date.now(); going.push(last); try { const j = await get(GECKO() + path); stat.ok++; return j; } catch (e) { stat.bad++; stat.last = e.message; if (e.status === 429) rest = Date.now() + 40000; throw e; }
  }
  const best = (l) => [...l.reduce((m, c) => { const o = m.get(c.mint); if (!o || (c.liq || 0) > (o.liq || 0)) m.set(c.mint, c); return m; }, new Map()).values()];
  return {
    stat,
    // Busy pools right now; the ward keeps the young ones.
    async discover() { const out = []; let err; for (const q of ['duration=1h&page=1', 'duration=1h&page=2', 'duration=6h&page=1']) try { out.push(...poolsOf(await gecko('/networks/solana/trending_pools?include=base_token&' + q))); } catch (e) { err = e; } if (!out.length && err) throw err; return best(out); },
    // Today's busiest graduated coins, living and dead. This is where coins that died before we looked are found.
    async today(page) { return poolsOf(await gecko('/networks/solana/dexes/pumpswap/pools?include=base_token&sort=h24_tx_count_desc&page=' + page, 'dig')); },
    // The minute-by-minute numbers, from DexScreener, which allows far more questions. It doesn't count wallets.
    async quick(mints, pools = {}) { const out = []; let bad = null; for (let i = 0; i < mints.length; i += 30) { const b = mints.slice(i, i + 30); try { const r = await get(DEX() + '/tokens/v1/solana/' + b.join(',')); for (const m of b) { const c = fromDex(r, m, pools[m]); if (c && c.mint === m) out.push(c); } } catch (e) { bad = e; } } if (bad && !out.length) throw bad; return out; },
    async refresh(pools) { const out = []; for (let i = 0; i < pools.length; i += 30) out.push(...poolsOf(await gecko('/networks/solana/pools/multi/' + pools.slice(i, i + 30).join(',') + '?include=base_token'))); return out; },
    // One coin, by its own address or its pool's address.
    async find(a) {
      let l = []; try { l = poolsOf(await gecko('/networks/solana/tokens/' + a + '/pools?include=base_token', 'person')).filter((c) => c.mint === a); if (!l.length) l = poolsOf(await gecko('/networks/solana/pools/' + a + '?include=base_token', 'person')); } catch (e) { if (e.status !== 404 && e.status !== 429 && e.status !== undefined && e.status < 500) throw e; }
      if (l.length) return best(l)[0];
      let c = fromDex(await get(DEX() + '/tokens/v1/solana/' + a), a); if (!c) { const r = await get(DEX() + '/latest/dex/pairs/solana/' + a).catch(() => null); c = r && fromDex(r.pairs, a); } return c || null;
    },
    // Its life as a line, as market caps. Candles give prices, so they are scaled by today's market cap over today's price.
    async life(c, who = 'person') {
      if (!c.pool || !c.px || !c.mc) return []; const age = c.born ? Date.now() - c.born : 0, [unit, agg] = age < 8 * 3600e3 ? ['minute', 5] : age < 48 * 3600e3 ? ['minute', 15] : age < 30 * 864e5 ? ['hour', 4] : ['day', 1];
      const r = await gecko(`/networks/solana/pools/${c.pool}/ohlcv/${unit}?aggregate=${agg}&limit=200&currency=usd`, who), l = r && r.data && r.data.attributes && r.data.attributes.ohlcv_list; if (!Array.isArray(l)) return [];
      return l.filter((x) => Array.isArray(x) && x[0] && x[4] > 0).sort((x, y) => x[0] - y[0]).map((x) => [x[0] * 1000, Math.round((x[4] / c.px) * c.mc)]);
    },
  };
}
