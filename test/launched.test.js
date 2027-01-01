import test from 'node:test'; import assert from 'node:assert/strict'; import { makeLaunched } from '../server/launched.js'; import { makeWard } from '../server/ward.js';
const H = 3600e3, M = (c) => c.repeat(43);
test('coins launched here: lit, buried twice-checked, woken, and never killed by a price outage', async () => {
  let t = 1.8e12, px = new Map(); const now = () => t, ward = makeWard({ data: {}, now }), r = (k, h) => ({ mint: M(k), symbol: k, name: k, at: t - h * H, wallet: M('W') }), rows = [r('A', 3), r('B', 3), r('C', 1)], l = makeLaunched({ ward, now, net: () => 'mainnet', rows: () => rows, read: async () => px });
  const live = { mc: 40000, liq: 12000, v1: 5000, v24: 60000, t1: 300, t24: 4000, w24: null, c1: 2 }, step = async () => { t += 90e3; await l.round(); return Object.fromEntries(l.view().coins.map((c) => [c.s, c.state])); };
  px.set(M('A'), live); assert.deepEqual(await step(), { A: 'burning', B: 'weak', C: 'new' }); assert.deepEqual(await step(), { A: 'burning', B: 'dead', C: 'new' }); assert.equal(ward.view('x').graves.length, 1); assert.equal(ward.view('x').graves[0].here, 1);
  px = new Map([[M('A'), null], [M('B'), null], [M('C'), null]]); for (let i = 0; i < 5; i++) await step(); assert.equal(l.view().out, 1);
  px = new Map([[M('A'), { ...live, mc: 900, v1: 10, t1: 2 }], [M('B'), live], [M('C'), live]]); await step(); const e = await step(); assert.deepEqual(e, { A: 'dead', B: 'burning', C: 'burning' }); const v = ward.view('x'); assert.deepEqual(v.graves.map((g) => [g.s, g.cause, g.peak]), [['A', 'sold', 40000]]); assert.equal(v.rose[0].s, 'B');
});
