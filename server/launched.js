// Coins visitors launched here: how each one is doing, and its burial when it dies. Mainnet coins are judged by the same rules as
// everything else. Devnet coins are practice: nobody prices them, so they only show what their own launch curve says.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { examine, headline, CAUSES } from './verdict.js'; import { prices } from './plot.js'; import { call } from './own.js';
const need = createRequire(import.meta.url), chain = need('./launcher/chain.js'), core = need('./launcher/core.js'), HOUR = 3600e3;
export function makeLaunched({ dir, ward, log = () => {}, now = Date.now, read = prices, rows = null, net = () => core.cfg().cluster, rpc = (m, p) => call(core.rpcUrl(core.cfg()), m, p) }) {
  const file = dir && path.join(dir, 'launched.json'); let S = {}, dirty = false; if (file) try { S = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* first run */ }
  const save = () => { if (!file || !dirty) return; dirty = false; fs.writeFileSync(file + '.tmp', JSON.stringify(S)); fs.renameSync(file + '.tmp', file); };
  const book = rows || (() => Object.values(core.loadBook(core.cfg(), true).launched).sort((a, b) => b.at - a.at));
  async function round() {
    const l = book().slice(0, 400), t = now(); if (!l.length) return;
    if (net() !== 'mainnet') { const b = l.slice(0, 60), a = await rpc('getMultipleAccounts', [b.map((r) => chain.curveFor(r.mint)), { encoding: 'base64' }]); b.forEach((r, i) => { const d = a && a.value && a.value[i], c = d && d.data && chain.readCurve(d.data[0]); if (c) { const p = chain.curvePool(r.mint, c); S[r.mint] = { state: 'practice', mcSol: p.marketCapSol, progress: p.progress, at: t }; dirty = true; } }); return save(); }
    const todo = l.filter((r) => { const o = S[r.mint]; return !o || !o.dead || t - o.dead < 24 * HOUR; }); if (!todo.length) return; const px = await read(todo.map((r) => r.mint));
    for (const r of todo) {
      const c = px.get(r.mint), o = S[r.mint] || { peak: 0 }; if (c === null) continue; // the price service failed, which says nothing about the coin
      const age = t - r.at, x = c ? { ...c, born: r.at, peak: Math.max(o.peak || 0, c.peak || 0, c.mc || 0) } : null, v = x ? examine(x, t) : { state: age > 2 * HOUR ? 'dead' : 'new', cause: 'silent' };
      const n = { ...o, at: t, peak: x ? x.peak : o.peak || 0, mc: x ? x.mc : null, liq: x ? x.liq : null, t1: x ? x.t1 : 0, v24: x ? x.v24 : 0 };
      if (o.dead) { if (v.state === 'burning' && x.t1 >= 20) { n.dead = 0; n.doubt = 0; n.state = v.state; n.rose = t; ward.wake(r.mint); } }
      else if (v.state === 'dead') { n.doubt = (o.doubt || 0) + 1; if (n.doubt >= 2) { n.state = 'dead'; n.cause = v.cause; n.dead = t; ward.bring({ mint: r.mint, s: r.symbol, name: r.name, pool: (x && x.pool) || '', born: r.at, peak: Math.round(n.peak || 0), mc: Math.round(n.mc || 0), cause: v.cause, drop: Math.round(v.drop || 0) }); } else n.state = o.state || 'weak'; }
      else { n.doubt = 0; n.state = v.state; }
      S[r.mint] = n; dirty = true;
    }
    save();
  }
  function view(open = true) {
    const main = net() === 'mainnet', all = book(), one = (r) => { const o = S[r.mint] || {}, state = o.state || 'new'; return { mint: r.mint, s: r.symbol, name: r.name, born: r.at, state, head: state === 'dead' ? CAUSES[o.cause] : state === 'practice' ? 'Practice coin' : state === 'new' ? 'Just lit' : headline({ state }), mc: o.mc ?? null, mcSol: o.mcSol ?? null, progress: o.progress ?? null, peak: o.peak || null, liq: o.liq ?? null, t1: o.t1 || 0, died: o.dead || 0 }; };
    const l = all.map(one); return { open, cluster: main ? 'mainnet' : 'devnet', all: l.length, out: l.filter((x) => x.state === 'dead').length, coins: l.slice(0, 60) };
  }
  return { round, view, state: () => S };
}
