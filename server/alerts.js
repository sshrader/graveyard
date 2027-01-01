// Alerts. People pick coins to watch, and get a notification when one starts to go. Coins are read once a minute for everybody
// together. A coin that the price service leaves out is never treated as dead.
import fs from 'node:fs'; import path from 'node:path'; import webpush from 'web-push';
import { examine, headline, money } from './verdict.js'; import { prices } from './plot.js';
const HOUR = 3600e3, MAX = 10, DEVICES = 4;
// Notifications may only be sent to the browsers' own push services, so nobody can aim this server at something else.
const HOSTS = /^(fcm\.googleapis\.com|[\w-]+\.push\.services\.mozilla\.com|(?:[\w-]+\.)?push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/;
export const goodSub = (s) => { try { const u = new URL(s.endpoint); return u.protocol === 'https:' && !u.port && HOSTS.test(u.hostname) && s.endpoint.length < 900 && /^[\w-]{80,100}=*$/.test(s.keys.p256dh) && /^[\w-]{16,32}=*$/.test(s.keys.auth); } catch (e) { return false; } };

export function makeAlerts({ dir, contact = 'https://github.com/sshrader/graveyard', read = prices, send, now = Date.now, log = () => {} }) {
  const file = dir && path.join(dir, 'alerts.json'); let S = { keys: null, people: {}, coins: {} }, dirty = false;
  if (file) try { S = { ...S, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (e) { if (e.code !== 'ENOENT') { log('alerts.json could not be read, kept a copy'); try { fs.copyFileSync(file, file + '.bad-' + now()); } catch (e2) { /* nothing to copy */ } } }
  const save = () => { if (!file || !dirty) return; dirty = false; fs.writeFileSync(file + '.tmp', JSON.stringify(S), { mode: 0o600 }); fs.renameSync(file + '.tmp', file); };
  if (!S.keys) { S.keys = webpush.generateVAPIDKeys(); dirty = true; save(); }
  const push = send || ((sub, body) => webpush.sendNotification(sub, body, { TTL: 3600, urgency: 'high', timeout: 10000, vapidDetails: { subject: contact, publicKey: S.keys.publicKey, privateKey: S.keys.privateKey } }));
  async function tell(id, msg) { const p = S.people[id]; if (!p) return 0; let n = 0; for (const sub of p.subs.slice()) try { await push(sub, JSON.stringify(msg)); n++; } catch (e) { if (e.statusCode === 404 || e.statusCode === 410) { p.subs = p.subs.filter((x) => x !== sub); dirty = true; } else log('alert not sent:', e.statusCode || e.message); } return n; }
  const view = (id) => { const p = S.people[id]; return { key: S.keys.publicKey, on: !!(p && p.subs.length), coins: p ? p.coins : [], max: MAX }; };
  async function change(id, b) {
    const p = S.people[id] || { subs: [], coins: [] }; let fresh = false;
    if (b.sub) { if (!goodSub(b.sub)) return { error: 'This browser\u2019s notifications aren\u2019t supported.' }; if (!p.subs.some((x) => x.endpoint === b.sub.endpoint)) { p.subs.push({ endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } }); p.subs = p.subs.slice(-DEVICES); fresh = true; } }
    if (b.add) { if (!p.subs.length) return { error: 'Turn on alerts first.' }; if (!p.coins.some((c) => c.mint === b.add.mint)) { if (p.coins.length >= MAX) return { error: `You can watch ${MAX} coins for now. Stop watching one first.` }; p.coins.push(b.add); } }
    if (b.remove) p.coins = p.coins.filter((c) => c.mint !== b.remove); if (b.off) p.subs = [];
    if (p.subs.length || p.coins.length) S.people[id] = p; else delete S.people[id]; dirty = true; save();
    if (fresh) tell(id, { title: 'Alerts are on', body: 'The undertaker will tap you on the shoulder when a coin you watch starts to go.', url: '/plot' }); return { ok: true, ...view(id) };
  }
  // What changed enough to wake somebody up. w is what we remember about the coin; each kind goes out at most once an hour.
  function news(w, c) {
    const v = examine(c, now()), t = now(), out = [], ok = (k, ms = HOUR) => { if (t - (w.sent[k] || 0) < ms) return false; w.sent[k] = t; return true; };
    const was = w.state; w.doubt = v.state === was ? 0 : w.next === v.state ? (w.doubt || 0) + 1 : 1; w.next = v.state; // two readings in a row before a change counts
    if (!was) { w.state = v.state; w.doubt = 0; } else if (w.doubt >= 2) { w.state = v.state; w.doubt = 0; if (v.state === 'dead' && ok('dead', 6 * HOUR)) out.push([`$${w.s} went out`, headline(v) + '. ' + (c.mc ? 'Market cap ' + money(c.mc) + '.' : '')]); else if (v.state === 'weak' && was === 'burning' && ok('weak')) out.push([`$${w.s} is guttering`, v.weak.join('. ') + '.']); }
    if (!w.ref || t - w.ref.at > 15 * 60e3) w.ref = { at: t, liq: c.liq, mc: c.mc };
    else if (!out.length && v.state !== 'dead') { if (w.ref.liq > 3000 && c.liq != null && c.liq < w.ref.liq * 0.65 && ok('liq')) { out.push([`Money is leaving $${w.s}`, `The pool went from ${money(w.ref.liq)} to ${money(c.liq)} in under 15 minutes.`]); w.ref = { at: t, liq: c.liq, mc: c.mc }; } else if (w.ref.mc && c.mc && c.mc < w.ref.mc * 0.6 && ok('fall')) { out.push([`$${w.s} is falling fast`, `Down ${Math.round((1 - c.mc / w.ref.mc) * 100)}% in under 15 minutes, to ${money(c.mc)}.`]); w.ref = { at: t, liq: c.liq, mc: c.mc }; } }
    return out;
  }
  async function round() {
    const by = new Map(); for (const [id, p] of Object.entries(S.people)) if (p.subs.length) for (const c of p.coins) { if (!by.has(c.mint)) by.set(c.mint, { s: c.s, who: [] }); by.get(c.mint).who.push(id); }
    for (const m of Object.keys(S.coins)) if (!by.has(m)) { delete S.coins[m]; dirty = true; } if (!by.size) return save();
    const px = await read([...by.keys()]); for (const [m, x] of by) { const c = px.get(m); if (!c) continue; const w = (S.coins[m] = S.coins[m] || { s: x.s, sent: {} }); w.s = x.s; dirty = true; for (const [title, body] of news(w, c)) for (const id of x.who) await tell(id, { title, body, url: '/c/' + m, tag: m }); } save();
  }
  return { view, change, round, tell, state: () => S };
}
