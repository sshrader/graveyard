import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { examine, obituary, money, span } from '../server/verdict.js'; import { fromPool, fromDex, makeData, decent } from '../server/data.js'; import { makeWard } from '../server/ward.js';
const H = 3600e3, T = 1.8e12, M = (c) => c.repeat(43), ok = { mint: M('A'), pool: M('B'), s: 'OK', name: 'Ok', mc: 634000, liq: 62000, v1: 400000, v24: 5.18e6, t1: 9000, t24: 144400, w24: 9800, c1: -9, born: T - 10 * H };
const S = (x) => examine({ ...ok, ...x }, T).state;
test('real coins read live today are judged sensibly', () => {
  assert.equal(S({}), 'burning');                                                        // busy, 9.8K traders
  assert.equal(S({ mc: 274000, liq: 30000, v24: 3.6e6, t24: 153000, w24: 20000 }), 'burning');
  for (const [mc, liq, v24, t24, w24, peak, want] of [[1590258393, 1221423, 671121, 19465, 4081, 1590258393, 'fake'], [2803601336, 3445490, 2779181, 103055, 7457, 2808418582, 'fake'], [314339529, 1002523, 780942, 41816, 10733, 314339529, 'fake'], [78892, 131148, 7626519, 16994, 2033, 78892, 'fake'], [94428, 145959, 6857459, 14859, 2088, 94428, 'fake'], [110490, 178000, 13.8e6, 36464, 2004, 110490, 'fake'],
    [345329, 99751, 1744305, 7501, 1647, 361256, 'burning'], [79923, 18909, 981799, 46431, 6504, 120236, 'burning'], [169435, 32268, 5232946, 200643, 35175, 182904, 'burning'], [619490, 61791, 5263112, 146970, 19561, 636372, 'burning'], [216298, 34468, 3726012, 158229, 31410, 236974, 'burning'], [61043, 17095, 2394123, 87712, 11270, 61983, 'burning'], [40857, 17750, 1582483, 38999, 10584, 45042, 'burning']]) assert.equal(S({ mc, liq, v24, t24, w24, peak }), want, `${mc}`);
  assert.equal(S({ mc: 55e6, liq: 0, v24: 19.5e6, t24: 44150, w24: 25 }), 'fake');       // 25 wallets
  assert.equal(S({ mc: 69.5e6, liq: 0, v24: 125.8e6, t24: 42573, w24: 4633 }), 'fake');  // huge, nothing to sell into
  assert.equal(S({ mc: 1090, liq: 1100, v1: 20, v24: 24400, t1: 2, t24: 800, w24: 72, peak: 40000 }), 'dead');
});
test('each cause of death', () => {
  const c = (x) => examine({ ...ok, ...x }, T).cause; assert.equal(c({ liq: 200, liqHigh: 40000 }), 'pulled'); assert.equal(c({ liq: 200 }), 'dry'); assert.equal(c({ t1: 0, v1: 0 }), 'silent'); assert.equal(c({ mc: 5000, peak: 90000, v1: 300 }), 'sold');
  assert.equal(S({ t1: 0, v1: 0, born: T - 20 * 60e3 }), 'burning'); assert.equal(S({ mc: 5000, peak: 90000, v1: 30000 }), 'weak'); assert.equal(S({ mc: null }), 'unknown');
  assert.equal(obituary(ok, { cause: 'sold' }), obituary(ok, { cause: 'sold' }));
});
test('missing wallet counts never make a coin look faked', () => assert.equal(S({ w24: null }), 'burning'));
test('numbers and ages read well', () => { assert.deepEqual([money(999), money(1234), money(56789), money(1.5e6), money(2e9), money(0), money(null)], ['$999', '$1.2K', '$57K', '$1.50M', '$2.00B', '$0', 'unknown']); assert.deepEqual([span(30e3), span(59 * 60e3), span(9 * H + 12 * 60e3), span(30 * H), span(72 * H)], ['1m', '59m', '9h 12m', '30h', '3 days']); });
const pool = (x = {}) => ({ id: 'solana_p', attributes: { address: M('B'), name: 'OK / SOL', base_token_price_usd: '0.0006', fdv_usd: '600000', market_cap_usd: null, reserve_in_usd: '62000', pool_created_at: new Date(Date.now() - 2 * H).toISOString(), volume_usd: { h1: '4000', h24: '90000' }, price_change_percentage: { h1: '-3.1', h24: '20' }, transactions: { h1: { buys: 30, sells: 20, buyers: 11, sellers: 9 }, h24: { buys: 300, sells: 200, buyers: 110, sellers: 90 } }, ...x }, relationships: { base_token: { data: { id: 'solana_' + M('A') } } } });
test('reads both price services', () => {
  const c = fromPool(pool()); assert.equal(c.mint, M('A')); assert.equal(c.mc, 600000); assert.equal(c.t24, 500); assert.equal(c.w24, 200); assert.equal(c.s, 'OK'); assert.equal(fromPool({}), null);
  const d = fromDex([{ chainId: 'solana', pairAddress: M('B'), baseToken: { address: M('A'), symbol: 'OK', name: 'Ok' }, liquidity: { usd: 5 }, txns: { h1: { buys: 1, sells: 2 } } }], M('A')); assert.equal(d.t1, 3); assert.equal(d.w24, null); assert.equal(fromDex({ error: 1 }, M('A')), null);
  const pr = (pool, liq, n) => ({ chainId: 'solana', pairAddress: pool, baseToken: { address: M('A'), symbol: 'OK', name: 'Ok' }, liquidity: { usd: liq }, volume: { h1: n * 10 }, txns: { h1: { buys: n, sells: 0 } } }), two = [pr(M('D'), 90000, 0), pr(M('B'), 50000, 70)]; assert.equal(fromDex(two, M('A')).t1, 70); assert.equal(fromDex(two, M('A')).liq, 140000); assert.equal(fromDex(two, M('A'), M('B')).liq, 50000); assert.equal(fromDex(two, M('A'), M('D')).t1, 0);
  assert.equal(decent({ s: 'HITLER', name: 'x' }), false);
});
test('backs off when told to slow down, and falls back to DexScreener', async () => {
  const seen = []; const d = makeData({ gap: 0, fetchFn: async (u) => { seen.push(u); if (/gecko/.test(u)) return { ok: false, status: 429 }; return { ok: true, json: async () => [{ chainId: 'solana', pairAddress: M('B'), baseToken: { address: M('A'), symbol: 'OK', name: 'Ok' }, marketCap: 5 }] }; } });
  assert.equal((await d.find(M('A'))).s, 'OK'); await assert.rejects(d.discover()); assert.equal(seen.filter((u) => /gecko/.test(u)).length, 1);
});
test('a night on the ward: watched, guessed on, buried once, risen, saved', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gy-')); let t = T, cur = { ...ok }; const now = () => t, data = { discover: async () => [cur, { ...ok, mint: M('C'), pool: M('D'), born: T - 50 * H }], refresh: async () => [{ ...cur, at: t }], find: async (a) => (a === M('A') ? { ...cur, at: t } : null), life: async () => [[T - 9 * H, 10000], [T - H, 900000]] }, w = makeWard({ data, dir, now });
  await w.discover(); assert.deepEqual(w.view('me').candles.map((c) => c.s), ['OK']);
  assert.ok(w.guess('me', M('A'), 'out').ok); assert.ok(w.guess('me', M('A'), 'lit').error); assert.ok(w.guess('you', M('A'), 'lit').ok); assert.deepEqual(w.view('me').candles[0].split, [1, 1]);
  const r = await w.report(M('A')); assert.equal(r.peak, 900000); assert.equal(await w.report(M('E')), null);
  cur = { ...ok, liq: 100, mc: 3000, v1: 5 }; t += 60e3; await w.round(); assert.equal(w.view('me').graves.length, 0); t += 60e3; await w.round(); const v = w.view('me'); assert.equal(v.graves.length, 1); assert.equal(v.candles.length, 0); assert.equal(v.graves[0].cause, 'pulled'); assert.equal(v.me.right, 1); assert.equal(w.view('you').me.wrong, 1);
  t += 60e3; await w.round(); assert.equal(w.view('me').graves.length, 1); cur = { ...ok }; t += 60e3; await w.round(); assert.equal(w.view('me').rose.length, 1); assert.equal(w.view('me').tally.rose, 1); assert.equal(w.view('me').candles.length, 1);
  const again = makeWard({ data, dir, now }); assert.equal(again.view('me').me.right, 1); assert.equal(again.view('me').tally.buried, 1);
  assert.ok(again.guess('me', M('A'), 'lit').ok); t += 6 * H + 1000; cur = { ...ok, born: t - 9 * H }; await again.round(); assert.equal(again.view('me').me.right, 2); assert.equal(again.view('me').me.best, 2);
});
test('finds coins that died earlier today, and only those', async () => {
  const dead = { ...ok, mc: 900, liq: 400, v1: 0, v24: 90000, t1: 0, t24: 3000, w24: 600, born: T - 5 * H }, c = (k, x) => ({ ...dead, mint: M(k), pool: M(k), s: k, ...x }), list = [c('A'), c('B', { w24: 20 }), c('C', { mc: 60000, liq: 20000, v1: 9000, t1: 90 }), c('D'), c('E', { born: T - 20 * 60e3 }), c('F', { born: T - 30 * H }), c('G', { s: 'hitler' })];
  const data = { today: async (p) => (p === 1 ? list : []), life: async (x) => (x.s === 'D' ? [[T - 5 * H, 4000], [T - 4 * H, 9000], [T - H, 900]] : [[T - 5 * H, 5000], [T - 4 * H, 40000], [T - 3 * H, 9000], [T - 2 * H, 1500], [T - H, 900]]) }, w = makeWard({ data, now: () => T });
  assert.equal(await w.exhume(), 1); const v = w.view('x'), g = v.graves[0]; assert.equal(g.s, 'A'); assert.equal(g.peak, 40000); assert.equal(g.died, T - 2 * H); assert.equal(v.day.found, 1); assert.equal(v.tally.buried, 0); assert.equal(await w.exhume(), 0);
});
test('candles keep burning down on the quick service alone, and wallet counts survive', async () => {
  let t = T, liq = 50000; const q = () => ({ ...ok, liq, w1: null, w24: null, pool: 'other', s: 'zz', at: t }), w = makeWard({ now: () => t, data: { discover: async () => [{ ...ok, at: t }], quick: async () => [q()], refresh: async () => { throw Object.assign(new Error('HTTP 429'), { status: 429 }); } } });
  await w.discover(); t += 60e3; await w.round(); const c = w.view('a').candles[0]; assert.equal(c.w24, ok.w24); assert.equal(c.s, 'OK'); assert.equal(c.liq, 50000); liq = 100; for (let i = 0; i < 2; i++) { t += 60e3; await w.round(); } assert.equal(w.view('a').graves[0].cause, 'pulled'); assert.equal(w.view('a').day.found, 0);
});
