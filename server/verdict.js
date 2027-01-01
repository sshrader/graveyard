// The rules that decide whether a coin is burning, faking it, guttering or dead. Pure functions: numbers in, verdict out.
// Every threshold lives here, and the Rules page prints them from LIMITS, so the page can never disagree with the code.
import { money, span } from '../public/words.js';
export { money, span };
export const LIMITS = {
  deadLiq: 1000,        // less than this left to sell into counts as dead
  deadDrop: 90,         // percent below its own high...
  deadHourVol: 1000,    // ...with less than this traded in the last hour counts as dead
  silentAge: 3600e3,    // no trades for an hour, once it is older than this, counts as dead
  pullDrop: 80,         // percent of liquidity gone while we watched: "liquidity pulled"
  fewTraders: 60, fewVol: 500000,   // this much volume from fewer traders than this
  tradesEach: 60,       // trades per trader in a day
  volEach: 20000,       // dollars per trader in a day
  thinLiq: 0.3, thinMc: 1000000,    // liquidity under this percent of a market cap over this
  giantMc: 50e6, giantThin: 1,    // a market cap this size with under this percent of it in the pool, enough on its own
  turn: 60, bigTrade: 250,        // a day's trading at this many times its highest market cap, in trades averaging this many dollars, enough on its own
  churn: 250,           // a day's volume at this many times the liquidity
  weakDrop: 60, weakHour: -40, weakLiq: 5000,
};
const L = LIMITS, n = (v) => (Number.isFinite(v) ? v : null);
const count = (v) => Math.round(v).toLocaleString('en-US');

/** c: { mc, liq, v1, v24, t1, t24, w24, c1, born, peak, liqHigh, seenFor }
 *  t1/t24 = trades, w24 = wallets that bought plus wallets that sold, peak = highest market cap known, liqHigh = most liquidity we saw. */
export function examine(c, now = Date.now()) {
  const age = c.born ? now - c.born : null, mc = n(c.mc), liq = n(c.liq), peak = Math.max(n(c.peak) || 0, mc || 0) || null;
  const drop = peak && mc != null ? Math.max(0, (1 - mc / peak) * 100) : null;
  const each = c.w24 ? c.t24 / c.w24 : null, volEach = c.w24 ? c.v24 / c.w24 : null, churn = liq > 0 ? c.v24 / liq : null, thin = mc && liq != null ? (liq / mc) * 100 : null;

  const signs = [];
  if (c.w24 != null && c.w24 > 0 && c.w24 < L.fewTraders && c.v24 > L.fewVol) signs.push({ k: 'few', strong: true, t: `${money(c.v24)} of trading from about ${count(c.w24)} wallets` });
  if (each != null && each >= L.tradesEach) signs.push({ k: 'each', t: `About ${count(each)} trades per wallet in a day` });
  if (volEach != null && volEach >= L.volEach) signs.push({ k: 'vol', t: `About ${money(volEach)} traded per wallet in a day` });
  const avg = c.t24 > 0 ? c.v24 / c.t24 : null, turn = peak && c.v24 ? c.v24 / peak : null;
  if (turn != null && avg != null && turn >= L.turn && avg >= L.bigTrade && c.v24 > L.fewVol) signs.push({ k: 'turn', strong: true, t: `Traded ${count(turn)} times its highest market cap in a day, at about ${money(avg)} a trade` });
  if (thin != null && mc >= L.giantMc && thin < L.giantThin) signs.push({ k: 'thin', strong: true, t: `A ${money(mc)} market cap with only ${money(liq)} to sell into` });
  else if (thin != null && mc >= L.thinMc && thin < L.thinLiq) signs.push({ k: 'thin', t: `A ${money(mc)} market cap with only ${money(liq)} to sell into` });
  if (churn != null && churn >= L.churn) signs.push({ k: 'churn', t: `The day's trading is ${count(churn)} times the money in the pool` });
  const fake = signs.some((s) => s.strong) || signs.length >= 2;

  let cause = '';
  if (liq != null && liq < L.deadLiq) cause = c.liqHigh && c.liqHigh > L.weakLiq && liq < c.liqHigh * (1 - L.pullDrop / 100) && !(drop >= L.deadDrop && c.slow) ? 'pulled' : 'dry';
  else if (drop != null && drop >= L.deadDrop && c.v1 != null && c.v1 < L.deadHourVol) cause = 'sold';
  else if (c.t1 === 0 && age != null && age > L.silentAge) cause = 'silent';

  const weak = [];
  if (drop != null && drop >= L.weakDrop) weak.push(`Down ${Math.round(drop)}% from its high`);
  if (c.c1 != null && c.c1 <= L.weakHour) weak.push(`Down ${Math.round(-c.c1)}% in the last hour`);
  if (liq != null && liq < L.weakLiq) weak.push(`Only ${money(liq)} to sell into`);

  // A faked coin that nobody can sell is still reported as faked: that is the part worth warning about.
  const state = mc == null ? 'unknown' : fake ? 'fake' : cause ? 'dead' : weak.length ? 'weak' : 'burning';
  return { state, cause: state === 'dead' ? cause : '', signs: signs.map((s) => s.t), weak, age, drop, peak, each, volEach, churn, thin };
}

export const CAUSES = {
  pulled: 'Liquidity pulled', dry: 'No money left in the pool', silent: 'Nobody came back', sold: 'Sold into the ground',
};
// Short obituaries. Facts come from the record; the jokes are about the coin and never about a person.
const LINES = {
  pulled: ['The money left first. The buyers found out second.', 'It had a pool. Then it had a puddle.', 'Went to sell, found the door had been taken off and sold too.'],
  dry: ['Technically still has a price. Nobody is there to pay it.', 'Died as it lived: illiquid.', 'The chart says alive. The pool says otherwise.'],
  silent: ['Nobody sold in a panic. Nobody did anything at all.', 'The group chat moved on by lunchtime.', 'Passed quietly, which is how everyone else left.'],
  sold: ['Everyone was early. Then everyone was leaving.', 'It went up the stairs and down the lift shaft.', 'Survived by its holders, who were not consulted.'],
};
export function obituary(c, v) {
  const l = LINES[v.cause] || LINES.silent; let h = 0; for (const ch of String(c.mint)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return l[h % l.length];
}
export function headline(v) {
  return { burning: 'Burning', weak: 'Guttering', fake: 'Signs of a fake flame', dead: CAUSES[v.cause] || 'Dead', unknown: 'Not enough to go on' }[v.state];
}
