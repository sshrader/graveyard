// Launching for anybody with a wallet, and the coins launched here so far.
import { $, el, say, short, link, look, poster, launcher, launchForm } from './form.js'; import { litCard, litLine } from './litcard.js';
let st = null; globalThis.PAD_DEVNET_PROXY = true; const post = poster('/api/launch/', () => '');
const F = launchForm({ st: () => st, post, share: () => st.pump, doneText: 'its candle is lit', done(r) { const u = 'https://x.com/intent/post?text=' + encodeURIComponent(`I just lit a candle for $${r.symbol}. Will it make it to morning?`) + '&url=' + encodeURIComponent(location.origin + (st.cluster === 'mainnet' ? '/c/' + r.mint : '/launch')); $('results').append(el('div', 'acts', link('Post it on X', u))); list(); } });
async function list() { try { const h = await (await fetch('/api/here')).json(); $('tally').textContent = litLine(h); $('shelf').innerHTML = h.coins.map((c) => litCard(c, Date.now(), h.cluster, (p) => p)).join(''); } catch (e) { $('tally').textContent = 'The list could not be read just now.'; } }
async function begin() {
  list(); setInterval(() => { if (!document.hidden) list(); }, 60000); const r = await post('state'); if (!r.ok) return say(r.json.error); st = r.json; const main = st.cluster === 'mainnet';
  $('net').hidden = false; $('net').textContent = main ? 'This is the real thing. Launching spends real SOL from your wallet.' : 'Practice mode. Set your wallet to devnet. It uses free test SOL, and nothing here is worth money.'; $('net').classList.toggle('real', main); $('air').hidden = main; $('buyhint').textContent = 'From 0 to ' + st.maxBuy + '. You can launch without buying any';
  $('cut').textContent = st.pump ? `The site gets ${st.pump.bps / 100}% of the creator fees your coin earns, and you get the other ${100 - st.pump.bps / 100}%. It's written into the launch and paid to ${short(st.pump.wallet)}.` : 'The site takes nothing. You get all of your coin\u2019s creator fees.'; $('form').hidden = $('fine').hidden = false; $('wbtn').hidden = false; F.draw(); launcher().catch((e) => say(e.message));
}
begin();
