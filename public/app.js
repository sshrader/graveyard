import { esc, stone, candle, look, sky, lifeline } from './art.js';
import { money, span } from './words.js';
// In the preview there is no server: a saved night sits in window.SNAP and links use #names.
const SNAP = window.SNAP, $ = (s) => document.querySelector(s), main = $('#main');
let W = null, filter = 'all', shown = 12, view = '', timer = 0;
const href = (p) => (SNAP ? '#' + (p === '/' ? 'home' : p.replace(/^\/#?/, '').replace('/', '-')) : p);
async function api(path, body) {
  if (SNAP) { if (path === '/api/ward') return SNAP.ward; if (path === '/api/rules') return SNAP.rules; if (path.startsWith('/api/coin/')) { const r = SNAP.coins[path.slice(10)]; if (!r) throw new Error('This preview only knows the example coins. The real site looks up any Solana coin.'); return r; } const c = SNAP.ward.candles.find((x) => x.mint === body.mint); SNAP.ward.mine[body.mint] = { pick: body.pick, end: Date.now() + 216e5 }; c.split[body.pick === 'lit' ? 0 : 1]++; return SNAP.ward; }
  const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'That did not work. Try again in a minute.'); return j;
}
let tt; const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 4200); };
const ago = (t) => span(W.now - t), svg = (b, w, h, x = '') => `<svg viewBox="0 0 ${w} ${h}" ${x} aria-hidden="true">${b}</svg>`, lived = (g) => (g.born ? 'Lived ' + span(g.died - g.born) : 'Age unknown');

// The flat drawing shows if 3D cannot run. Otherwise the 3D yard is made once and put back each time this page is drawn.
let Y = null, flat = false, making = null, sayNow = '';
function yard() {
  const g = W.graves.slice(0, 24), w = innerWidth, H = Math.round(Math.max(600, Math.min(780, innerHeight * 0.86))), most = Math.max(...g.map((x) => x.peak), 1);
  return `<section class="yard" id="yard" style="height:${H}px"><div class="still">${flat ? svg(sky(w, H, 150), w, H, 'preserveAspectRatio="none"') : ''}</div><div class="say"><h1>Graveyard Shift</h1><p>New Solana coins burn here as candles. Most go out before morning, and the keeper buries them while you watch.</p>${ask()}</div>
  ${!flat ? '' : g.length ? `<div class="stones" tabindex="0" aria-label="Newest graves">${g.map((x, i) => { const k = 0.78 + 0.42 * Math.sqrt(x.peak / most); return `<a href="${href('/c/' + x.mint)}" data-go aria-label="${esc(x.s)}, ${esc(x.head)}, ${lived(x)}">${svg(stone({ mint: x.mint, s: x.s, line: x.born ? span(x.died - x.born) + ' old' : '', fresh: i < 3 }), 128, 160, `width="${Math.round(128 * k)}"`)}</a>`; }).join('')}</div>` : '<p class="none">No graves yet tonight. Give it an hour.</p>'}<p class="now" id="now">${esc(sayNow)}</p></section>`;
}
function raise() {
  if (flat) return; const put = () => { const e = $('#yard'); if (Y && e) { Y.setGraves(W.graves); if (!W.graves.length) $('#now').textContent = 'No graves yet tonight. Give it an hour.'; if (!e.querySelector('canvas')) Y.mount(e); } }; if (Y) return put();
  making = making || (async () => { try { const m = await import('./yard3d.js'); await Promise.all([document.fonts.load('700 40px "Alegreya SC"'), document.fonts.load('700 30px "Alegreya Sans"')]).catch(() => {}); Y = m.makeYard({ still: matchMedia('(prefers-reduced-motion:reduce)').matches, onOpen: (x) => go(href('/c/' + x)), onSay: (x) => { sayNow = x; const e = $('#now'); if (e) e.textContent = x; } }); window.YARD = Y; } catch (e) { console.warn('3D is not available here:', e.message); flat = true; if ($('#yard')) home(); } })(); making.then(put);
}
const ask = () => `<form class="ask" id="ask"><input id="ca" aria-label="Coin address" placeholder="Paste a coin address" autocomplete="off" autocapitalize="off" spellcheck="false"><button>Examine</button></form><p class="err" id="err" hidden></p>`;
const FILTERS = [['all', 'Busiest'], ['new', 'Newest'], ['weak', 'Guttering'], ['fake', 'Fake flames']];
function list() { let l = W.candles.slice(); if (filter === 'new') l.sort((a, b) => b.born - a.born); else if (filter !== 'all') l = l.filter((c) => c.state === filter); else l = [...l.filter((c) => c.state !== 'fake'), ...l.filter((c) => c.state === 'fake')]; return l; }
function coin(c) {
  const m = W.mine[c.mint], n = c.split[0] + c.split[1], k = look(c);
  const bet = c.state === 'fake' ? '<p class="said wire">No guesses on fake flames</p>' : m ? `<p class="said">You said <strong>${m.pick}</strong>, ${m.end > Date.now() ? span(m.end - Date.now()) + ' to go' : 'checking now'}.<br>${Math.round((c.split[0] / n) * 100)}% say lit</p>` : `<div class="bet"><button data-bet="lit" data-m="${c.mint}" aria-label="${esc(c.s)} will still be lit in 6 hours">Lit</button><button data-bet="out" data-m="${c.mint}" aria-label="${esc(c.s)} will be out in 6 hours">Out</button></div>`;
  return `<div class="coin"><a href="${href('/c/' + c.mint)}" data-go>${svg(candle(k), 70, 142)}<b>$${esc(c.s)}</b><small>${money(c.mc)}, ${ago(c.born)} old</small><small class="${c.state === 'fake' ? 'wire' : 'tag'}">${c.state === 'fake' ? 'Signs of a fake flame' : c.state === 'weak' ? 'Guttering' : m ? '&nbsp;' : 'In 6 hours?'}</small></a>${bet}</div>`;
}
function shelf() { const l = list(), e = $('#shelf'); if (!e) return; e.innerHTML = l.slice(0, shown).map(coin).join('') || '<p>None right now.</p>'; $('#more').hidden = l.length <= shown; document.querySelectorAll('.pick button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === filter)); }
function home() {
  const d = W.day, top = Math.max(...d.why.map((x) => x[1]), 1), me = W.me, keep = $('.stones') && $('.stones').scrollLeft, typed = $('#ca') && $('#ca').value;
  // After the first time, only the part below the graveyard is redrawn, so the keeper is never interrupted.
  if (!$('#yard') || flat) main.innerHTML = yard() + '<div id="rest"></div>'; raise();
  $('#rest').innerHTML = `<section class="burn" id="burning"><div class="wrap"><div class="bar"><div><h2>Still burning</h2><p>A tall candle has more money left to sell into. A big flame has more trades this hour. Guess which will still be lit in 6 hours. It's free, and only your pride is at stake.</p></div><div class="pick">${FILTERS.map(([k, t]) => `<button data-f="${k}" aria-pressed="false">${t}</button>`).join('')}</div></div>
  ${SNAP ? '<p class="score">Preview with made-up coins. The real site fills itself with live ones.</p>' : ''}${me && me.right + me.wrong ? `<p class="score">You've called ${me.right} of ${me.right + me.wrong} right. Current streak ${me.run}, best ${me.best}.${W.last.length ? ' Last: $' + esc(W.last[0].s) + (W.last[0].end === 'void' ? ' could not be settled.' : ` ${W.last[0].end === 'lit' ? 'stayed lit' : 'went out'}, you said ${W.last[0].pick}.`) : ''}</p>` : ''}
  <div class="shelf" id="shelf"></div><button class="more" id="more">Show more candles</button></div></section>
  <section class="paper" id="graves"><div class="wrap"><h2>Buried in the last 24 hours</h2><div class="obits"><div><span class="big">${d.buried}</span><p>candles went out while we watched</p><ul class="why">${d.why.map(([t, n]) => `<li>${esc(t)} <span>${n}</span><i style="width:${(n / top) * 100}%"></i></li>`).join('')}</ul></div>
  <div class="ob">${W.graves.slice(0, 16).map((g) => `<a href="${href('/c/' + g.mint)}" data-go><b>$${esc(g.s)}</b><p>${lived(g)}. Peaked at ${money(g.peak)}. <em>${esc(g.head)}.</em> ${esc(g.words)}</p></a>`).join('') || '<p>Nobody yet.</p>'}</div></div>
  <div class="wrong"><h2>Buried alive</h2><p>The Coroner gets it wrong sometimes. ${W.tally.rose} of ${W.tally.buried} coins buried here got back up, and they stay on the record.${W.rose.length ? ' Latest: ' + W.rose.slice(0, 5).map((g) => `<a href="${href('/c/' + g.mint)}" data-go>$${esc(g.s)}</a>`).join(', ') + '.' : ''}</p></div></div></section>`;
  shelf(); if (keep && $('.stones')) $('.stones').scrollLeft = keep; if (typed) $('#ca').value = typed; document.body.className = 'home';
}
const LEDE = { burning: 'Real wallets, real trading, and money in the pool. Still lit, for now.', weak: 'It has a pulse, but the wax is running down.', fake: 'The numbers look busier than the crowd behind them. Treat the chart with suspicion.', unknown: 'There are no usable numbers for this coin yet.' };
function report(r) {
  document.body.className = ''; const dead = r.state === 'dead', url = location.origin + '/c/' + r.mint, tweet = `${dead ? 'RIP' : r.state === 'fake' ? 'Signs of a fake flame on' : 'Examined'} $${r.s}. ${dead ? 'Cause of death: ' + r.head.toLowerCase() + '.' : 'Verdict: ' + r.head.toLowerCase() + '.'}`, age = r.born ? span((r.died || r.at) - r.born) : 'unknown';
  const f = [['Market cap', money(r.mc)], ['Highest seen', money(r.peak)], [dead ? 'Lived' : 'Age', age], ['Left to sell into', money(r.liq)], ['Traded in a day', money(r.v24)], ['Trades this hour', r.t1 == null ? 'unknown' : r.t1.toLocaleString('en-US')]];
  main.innerHTML = `<section class="desk"><div class="wrap"><article class="cert"><div class="who ${r.state}"><div><p class="name">$${esc(r.s)}${r.name.toLowerCase() === r.s.toLowerCase() ? '' : ', ' + esc(r.name)}</p><h1>${esc(r.head)}</h1><p class="lede">${esc(dead ? r.words : LEDE[r.state])}${r.rose ? ' This one was buried here once and got back up.' : ''}</p></div>${dead ? svg(stone({ mint: r.mint, s: r.s, line: r.born ? age + ' old' : '', fresh: true }), 132, 160) : svg(candle(look(r)), 70, 142)}</div>
  <dl class="facts">${f.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>${r.line.length > 1 ? `<h3>Its life so far</h3><svg class="life" viewBox="0 0 760 190" preserveAspectRatio="none" role="img" aria-label="Market cap over time, highest ${money(r.peak)}, now ${money(r.mc)}">${lifeline(r.line, 760, 190, dead || r.state === 'fake' ? '#8d2b2b' : '#3f6b4a')}</svg><p class="ends"><span>${span(r.at - r.line[0][0])} ago</span><span>Now ${money(r.mc)}</span></p>` : ''}
  ${r.signs.length ? `<h3>${r.state === 'fake' ? 'Why the flame looks fake' : 'Also worth knowing'}</h3><ul>${r.signs.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}${r.weak.length && !dead ? `<h3>Weak spots</h3><ul>${r.weak.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}${r.w24 == null ? '<p class="ca">Wallet counts were not available this time, so fakery could not be checked.</p>' : ''}
  <div class="acts"><a class="main" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(tweet)}${SNAP ? '' : '&url=' + encodeURIComponent(url)}">Post on X</a><button data-copy="${esc(url)}">Copy link</button>${SNAP ? '' : `<a target="_blank" rel="noopener" href="https://dexscreener.com/solana/${r.pool || r.mint}">See the chart</a>`}<a href="${href('/')}" data-go>Back to the yard</a></div><p class="ca">Coin address: ${r.mint}<br>Read from public trading numbers. It can be wrong, and a burning candle is not a safe one.</p></article></div></section>`;
}
async function rules() {
  const { limits: L } = await api('/api/rules'); document.body.className = '';
  main.innerHTML = `<section class="desk"><div class="wrap"><article class="cert rules"><h1>How the Coroner decides</h1><p>Every verdict comes from fixed rules applied to public trading numbers. No person picks who gets buried, and nobody can pay to be dug up.</p>
  <h3>Out</h3><dl><dt>Liquidity pulled</dt><dd>Under ${money(L.deadLiq)} left to sell into, after at least ${L.pullDrop}% of it vanished while we watched.</dd><dt>No money left in the pool</dt><dd>Under ${money(L.deadLiq)} left to sell into.</dd><dt>Nobody came back</dt><dd>More than an hour old, with no trades in the last hour.</dd><dt>Sold into the ground</dt><dd>Down ${L.deadDrop}% or more from its high, with under ${money(L.deadHourVol)} traded in the last hour.</dd></dl><p>A coin has to look dead twice in a row before it's buried.</p>
  <h3>Signs of a fake flame</h3><p>Either over ${money(L.fewVol)} of trading in a day from fewer than ${L.fewTraders} wallets, or any two of these:</p><ul><li>${L.tradesEach} or more trades per wallet in a day</li><li>${money(L.volEach)} or more traded per wallet in a day</li><li>A market cap over ${money(L.thinMc)} with less than ${L.thinLiq}% of it in the pool</li><li>A day's trading worth ${L.churn} times the money in the pool</li></ul><p>These are signs, not proof. They say nothing about who did it or why.</p>
  <h3>Guttering</h3><p>Down ${L.weakDrop}% from its high, down ${-L.weakHour}% in an hour, or under ${money(L.weakLiq)} left to sell into.</p>
  <h3>Buried alive</h3><p>For 6 hours after a burial we keep checking. If the coin is trading properly again at three times its price at burial, it gets up, and the mistake stays on the record.</p>
  <h3>Guesses</h3><p>Lit or out, 6 hours from when you tap. There's no money in it and no prize. Your score is kept with this browser.</p>
  <h3>Which coins get a candle</h3><p>Busy Solana coins less than a day old with at least $3K in the pool. Thousands more launch each day that we never see.</p><div class="acts"><a class="main" href="${href('/')}" data-go>Back to the yard</a></div></article></div></section>`;
}
async function load(path) { const old = W; W = await api('/api/ward'); if (SNAP) W = { ...W, now: SNAP.ward.now }; if (old && !SNAP) for (const g of W.graves) if (old.candles.some((c) => c.mint === g.mint)) { toast(`$${g.s} just went out. ${g.head}.`); break; } const o = W.own; $('#own').innerHTML = o ? `Our own coin is <a href="${href('/c/' + o.mint)}" data-go>$${esc(o.s)}</a>, and it gets examined like any other.` : ''; return path; }
// The preview has no live market, so after a while one guttering candle is made to go out.
function lastGasp() { const c = W.candles.find((x) => x.s === 'MILDEW') || W.candles.find((x) => x.state === 'weak'), g = SNAP.last; if (!c || !g) return; SNAP.ward.candles = SNAP.ward.candles.filter((x) => x !== c); SNAP.ward.graves.unshift({ ...g, died: W.now }); SNAP.ward.day.buried++; SNAP.ward.day.why[0][1]++; SNAP.coins[c.mint] = g.report; W = { ...SNAP.ward }; toast(`$${c.s} just went out. ${g.head}.`); if (document.body.className === 'home') home(); }
async function route() {
  const p = SNAP ? '/' + location.hash.slice(1).replace(/^c-/, 'c/').replace(/^home$/, '') : location.pathname, m = p.match(/^\/c\/(\w+)$/), at = SNAP ? p.slice(1) : location.hash.slice(1); clearInterval(timer); view = p;
  try {
    if (m) { main.innerHTML = '<p class="wait">The Coroner is having a look…</p>'; scrollTo(0, 0); const r = await api('/api/coin/' + m[1]); if (view === p) { report(r); document.title = '$' + r.s + ': ' + r.head; } if (!W) load().catch(() => {}); return; }
    document.title = 'Graveyard Shift'; if (p === '/rules') { await rules(); scrollTo(0, 0); return; }
    await load(); if (view !== p) return; home(); const e = /^(burning|graves)$/.test(at) && document.getElementById(at); if (e) e.scrollIntoView(); else scrollTo(0, 0);
    if (SNAP && !SNAP.played) { SNAP.played = 1; setTimeout(lastGasp, 48000); }
    if (!SNAP) timer = setInterval(() => { if (document.hidden) return; load().then(() => { if (view !== p) return; if (document.activeElement && document.activeElement.id === 'ca') shelf(); else home(); }).catch(() => {}); }, 20000);
  } catch (e) { if (view !== p) return; document.body.className = ''; main.innerHTML = `<section class="desk"><div class="wrap"><article class="cert rules"><h1>No body found</h1><p class="lede">${esc(e.message)}</p>${ask()}<div class="acts"><a href="${href('/')}" data-go>Back to the yard</a></div></article></div></section>`; }
}
const go = (u) => { if (SNAP) { if (location.hash === u) route(); else location.hash = u; } else { history.pushState(0, '', u); route(); } };
addEventListener('popstate', () => { if (!SNAP) route(); }); addEventListener('hashchange', () => { if (SNAP) route(); });
addEventListener('click', async (e) => {
  const a = e.target.closest('a[data-go]'); if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); let u = a.getAttribute('href'); if (SNAP && u[0] === '/') u = href(u); go(u); return; }
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.f) { filter = b.dataset.f; shown = 12; shelf(); } else if (b.id === 'more') { shown += 12; shelf(); }
  else if (b.dataset.copy) { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Link copied'); } catch (x) { toast(b.dataset.copy); } }
  else if (b.dataset.bet) { b.disabled = true; try { W = { ...W, ...(await api('/api/guess', { mint: b.dataset.m, pick: b.dataset.bet })) }; shelf(); } catch (x) { toast(x.message); b.disabled = false; } }
});
addEventListener('submit', (e) => { if (e.target.id !== 'ask') return; e.preventDefault(); const m = ($('#ca').value.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/) || [])[0]; if (!m) { const x = $('#err'); x.textContent = "That isn't a Solana address. It should be 32 to 44 letters and numbers."; x.hidden = false; return; } go(href('/c/' + m)); });
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; if (flat && document.body.className === 'home' && W) home(); } });
route();
