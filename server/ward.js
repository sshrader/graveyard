// The night ward. Keeps watch on young coins, buries the ones that die, digs up the ones that come back, and settles the guesses.
import fs from 'node:fs'; import path from 'node:path';
import { examine, obituary, headline, CAUSES } from './verdict.js';
import { decent } from './data.js';
const HOUR = 3600e3, YOUNG = 24 * HOUR, KEEP = 48 * HOUR, MAXW = 60, GUESS = 6 * HOUR;

export function makeWard({ data, dir, now = Date.now, log = () => {} }) {
  const file = dir && path.join(dir, 'ward.json');
  let S = { coins: {}, graves: [], calls: [], people: {}, tally: { buried: 0, rose: 0 } }, dirty = false; const reports = new Map(), busy = new Map();
  if (file) try { S = { ...S, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (e) { if (e.code !== 'ENOENT') { log('ward.json could not be read, kept a copy'); try { fs.copyFileSync(file, file + '.bad-' + now()); } catch (e2) { /* nothing to copy */ } } }
  // Earlier burials that fell 90% were sometimes put down as silence. The fall is the truer cause.
  for (const g of S.graves) if (g.cause === 'silent' && g.drop >= 90) { g.cause = 'sold'; g.words = obituary(g, g); dirty = true; }
  const save = () => { if (!file || !dirty) return; dirty = false; fs.writeFileSync(file + '.tmp', JSON.stringify(S)); fs.renameSync(file + '.tmp', file); };

  // Take a fresh reading into what we already know about the coin.
  function merge(c) {
    const o = S.coins[c.mint] || { first: now(), peak: 0, liqHigh: 0, line: [] }, line = o.line;
    if (c.mc && (!line.length || now() - line[line.length - 1][0] > 9 * 60e3)) { line.push([now(), Math.round(c.mc)]); if (line.length > 300) line.splice(0, line.length - 300); }
    return { ...o, ...c, first: o.first, line, peak: Math.max(o.peak || 0, c.peak || 0, c.mc || 0), liqHigh: Math.max(o.liqHigh || 0, c.liq || 0) };
  }
  function bury(c, v) {
    const g = { mint: c.mint, s: c.s, name: c.name, pool: c.pool, born: c.born, died: now(), peak: Math.round(v.peak || 0), mc: Math.round(c.mc || 0), cause: v.cause, words: obituary(c, v), drop: Math.round(v.drop || 0), rose: 0 };
    S.graves.unshift(g); if (S.graves.length > 3000) S.graves.length = 3000; S.tally.buried++; c.dead = now(); dirty = true; return g;
  }
  // A coin must look dead twice in a row before it is buried, so one bad reading never kills a healthy coin.
  function judge(c) {
    const v = examine(c, now()); c.state = v.state;
    if (c.dead) { const g = S.graves.find((x) => x.mint === c.mint && !x.rose); if (g && v.state === 'burning' && ((c.mc > g.mc * 3 && c.v1 > 5000) || (g.cause === 'silent' && c.t1 >= 20 && c.v1 > 1000))) { g.rose = now(); S.tally.rose++; c.dead = 0; c.doubt = 0; dirty = true; } return v; }
    if (v.state === 'dead') { c.doubt = (c.doubt || 0) + 1; if (c.doubt >= 2) bury(c, v); } else c.doubt = 0;
    return v;
  }
  function settle() {
    for (const k of S.calls) if (!k.done) {
      const c = S.coins[k.mint], g = S.graves.find((x) => x.mint === k.mint && x.died >= k.at && x.died <= k.end);
      let end = null; if (g) end = 'out'; else if (now() >= k.end) { if (!c) end = 'void'; else if (c.at >= k.end) end = 'lit'; else if (now() > k.end + 3 * HOUR) end = 'void'; }
      if (!end) continue; k.done = now(); k.end2 = end; dirty = true; const p = S.people[k.who]; if (p && end !== 'void') { if (end === k.pick) { p.right++; p.run++; p.best = Math.max(p.best, p.run); } else { p.wrong++; p.run = 0; } }
    }
    const old = now() - 7 * 24 * HOUR; if (S.calls.length > 50000 || (S.calls[0] && S.calls[0].done && S.calls[0].at < old)) S.calls = S.calls.filter((k) => !k.done || k.at >= old);
  }
  let lastSlow = 0; const wanted = (m) => S.calls.some((k) => k.mint === m && !k.done);

  async function discover() {
    const l = (await data.discover()).filter((c) => c.born && now() - c.born < YOUNG && c.mc && decent(c) && !S.coins[c.mint]).sort((a, b) => (b.v1 || 0) - (a.v1 || 0));
    for (const c of l) { if (Object.values(S.coins).filter((x) => !x.dead).length >= MAXW) break; if ((c.liq || 0) < 3000) continue; const st = examine(merge(c), now()).state; if (st === 'dead' || (st === 'fake' && Object.values(S.coins).filter((x) => x.state === 'fake').length >= 10)) continue; S.coins[c.mint] = merge(c); S.coins[c.mint].state = examine(S.coins[c.mint], now()).state; dirty = true; } save();
  }
  async function round() {
    for (const [m, c] of Object.entries(S.coins)) if (!wanted(m) && ((c.dead && now() - c.dead > 6 * HOUR) || (!c.dead && (now() - (c.born || c.first) > KEEP || now() - c.at > 3 * HOUR)))) { delete S.coins[m]; dirty = true; }
    const l = Object.values(S.coins).filter((c) => c.pool), take = (c) => { S.coins[c.mint] = merge(c); judge(S.coins[c.mint]); dirty = true; };
    if (l.length) {
      // Wallet counts and names come from the slower service every few minutes. In between, the last wallet count is kept.
      let quick = !!data.quick, err = null; if (quick) try { for (const c of await data.quick(l.map((x) => x.mint), Object.fromEntries(l.map((x) => [x.mint, x.pool])))) { const o = S.coins[c.mint]; if (o) take({ ...c, pool: o.pool, s: o.s, name: o.name, born: o.born || c.born, w1: o.w1, w24: o.w24 }); } } catch (e) { quick = false; err = e; }
      if (!quick || now() - lastSlow > 6 * 60e3) try { const got = await data.refresh(l.map((x) => x.pool)); lastSlow = now(); for (const c of got) { const o = S.coins[c.mint]; if (!o || o.pool !== c.pool) continue; if (quick) { o.w1 = c.w1; o.w24 = c.w24; dirty = true; } else take(c); } } catch (e) { if (!quick) { settle(); save(); throw err || e; } }
    }
    settle(); save();
  }

  // Coins that lived and died today before we were watching. Each must have passed $10K and be dead by the usual rules. When it died is
  // read off its chart: the last time it was above a tenth of its high. They are marked as found, and never counted as watched.
  async function exhume({ want = 8, tries = 12 } = {}) {
    const again = async (f) => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (e.status !== 429 || i >= 3) throw e; } }, day = () => S.graves.filter((g) => !g.rose && g.died > now() - YOUNG).length; if (day() >= want) return 0; const pick = new Map(); let bad = null, n = 0;
    for (let p = 1; p <= 8 && pick.size < tries; p++) { let l; try { l = await again(() => data.today(p)); } catch (e) { bad = e; break; } for (const c of l) { const age = c.born ? now() - c.born : 0; if (age < HOUR || age > YOUNG || !c.mc || !decent(c) || S.coins[c.mint] || S.graves.some((g) => g.mint === c.mint) || (c.w24 != null && c.w24 < 100)) continue; if (examine(c, now()).state !== 'fake' && ((c.liq != null && c.liq < 1000) || c.t1 === 0 || (c.v1 != null && c.v1 < 1000)) && !pick.has(c.mint)) pick.set(c.mint, c); } }
    for (const c of [...pick.values()].sort((a, b) => (b.w24 || 0) - (a.w24 || 0)).slice(0, tries)) {
      if (day() >= want) break; let l; try { l = await again(() => data.life(c, 'dig')); } catch (e) { bad = e; if (e.status === 429) break; continue; } if (l.length < 3) continue; const peak = Math.max(...l.map((x) => x[1]), c.mc), v = examine({ ...c, peak }, now()); if (peak < 10000 || v.state !== 'dead') continue;
      let i = l.length - 1; while (i > 0 && l[i][1] < peak * 0.1) i--; const died = Math.max(c.born, Math.min(now(), (l[i + 1] || l[i])[0])); if (now() - died > YOUNG || S.graves.some((g) => g.mint === c.mint)) continue;
      S.graves.push({ mint: c.mint, s: c.s, name: c.name, pool: c.pool, born: c.born, died, peak: Math.round(peak), mc: Math.round(c.mc), cause: v.cause, words: obituary(c, v), drop: Math.round(v.drop || 0), rose: 0, found: 1 }); S.graves.sort((a, b) => b.died - a.died); dirty = true; n++; save();
    }
    save(); if (bad && !n) throw bad; return n;
  }

  // Coins launched on this site are watched elsewhere (launched.js) and brought here when they die, or when they come back.
  function bring(g) { if (S.graves.some((x) => x.mint === g.mint && !x.rose)) return; S.graves.unshift({ drop: 0, rose: 0, here: 1, ...g, died: now(), words: obituary(g, g) }); S.tally.buried++; dirty = true; save(); }
  function wake(mint) { const g = S.graves.find((x) => x.mint === mint && !x.rose); if (g) { g.rose = now(); S.tally.rose++; dirty = true; save(); } }

  async function report(a) {
    const had = reports.get(a); if (had && now() - had.at < 45000) return had; if (busy.has(a)) return busy.get(a);
    const job = (async () => {
      const got = await data.find(a); if (!got) return null; const w = S.coins[got.mint], c = { ...(w ? merge(got) : got) };
      let line = []; try { line = await data.life(c); } catch (e) { /* the report still stands without its line */ } if (line.length < 2) line = (c.line || []).slice();
      if (line.length) line.push([now(), Math.round(c.mc || 0)]); c.peak = Math.max(c.peak || 0, c.mc || 0, ...line.map((x) => x[1])); if (w) { w.peak = Math.max(w.peak || 0, c.peak); }
      const v = examine(c, now()), g = S.graves.find((x) => x.mint === c.mint), r = { at: now(), mint: c.mint, pool: c.pool, s: decent(c) ? c.s : 'Hidden', name: decent(c) ? c.name : 'Name hidden', mc: c.mc, liq: c.liq, v1: c.v1, v24: c.v24, t1: c.t1, t24: c.t24, w24: c.w24, c1: c.c1, born: c.born, state: v.state, cause: v.cause, head: headline(v), signs: v.signs, weak: v.weak, peak: v.peak, drop: v.drop, words: v.state === 'dead' ? obituary(c, v) : '', died: g && !g.rose ? g.died : 0, rose: (g && g.rose) || 0, line };
      reports.set(a, r); reports.set(c.mint, r); if (reports.size > 1500) for (const k of [...reports.keys()].slice(0, 500)) reports.delete(k); return r;
    })().finally(() => busy.delete(a)); busy.set(a, job); return job;
  }

  function guess(who, mint, pick) {
    const c = S.coins[mint]; if (!c || c.dead) return { error: 'That candle is not burning any more.' }; if (c.state === 'fake') return { error: 'No guesses on a fake flame.' }; if (pick !== 'lit' && pick !== 'out') return { error: 'Pick lit or out.' };
    if (S.calls.some((k) => k.who === who && k.mint === mint && !k.done)) return { error: 'You already guessed on this one.' }; if (S.calls.filter((k) => k.who === who && !k.done).length >= 30) return { error: 'Thirty guesses at once is the limit.' };
    S.people[who] = S.people[who] || { right: 0, wrong: 0, run: 0, best: 0 }; S.calls.push({ who, mint, s: c.s, pick, at: now(), end: now() + GUESS, mc: Math.round(c.mc) }); dirty = true; save(); return { ok: true };
  }
  function view(who) {
    const split = {}; for (const k of S.calls) if (!k.done) { const s = (split[k.mint] = split[k.mint] || [0, 0]); s[k.pick === 'lit' ? 0 : 1]++; }
    const mine = Object.fromEntries(S.calls.filter((k) => k.who === who && !k.done).map((k) => [k.mint, { pick: k.pick, end: k.end }])), t0 = now() - 24 * HOUR, day = S.graves.filter((g) => g.died > t0 && !g.rose);
    const why = {}; for (const g of day) why[g.cause] = (why[g.cause] || 0) + 1;
    return { now: now(), candles: Object.values(S.coins).filter((c) => !c.dead).sort((a, b) => (b.v1 || 0) - (a.v1 || 0)).map((c) => ({ mint: c.mint, s: c.s, name: c.name, mc: c.mc, liq: c.liq, v1: c.v1, v24: c.v24, t1: c.t1, t24: c.t24, w24: c.w24, c1: c.c1, born: c.born, peak: c.peak, state: c.state, split: split[c.mint] || [0, 0] })), graves: S.graves.filter((g) => !g.rose).slice(0, 60).map((g) => ({ ...g, head: CAUSES[g.cause] })), rose: S.graves.filter((g) => g.rose).slice(0, 12), day: { buried: day.length, found: day.filter((g) => g.found).length, why: Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => [CAUSES[k], n]) }, tally: S.tally, mine, me: S.people[who] || null, last: S.calls.filter((k) => k.who === who && k.done).slice(-5).reverse().map((k) => ({ s: k.s, mint: k.mint, pick: k.pick, end: k.end2 })) };
  }
  return { bring, wake, discover, exhume, round, report, guess, view, save, state: () => S };
}
