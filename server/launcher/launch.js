'use strict';
// Launching a coin: sign in, save the coin's details, then read the launch back from the chain before it is listed.
// Nothing here can sign or move anything; every transaction is built and approved in the visitor's own wallet.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const chain = require('./chain');
const { META_DIR, IMG_DIR, B58_RE, SIG_RE, env, cfg, devnetRpc, rpcUrl, platformFor, venueOf, text, b58decode, verifySignature, limited, clientIp, BASE_HEADERS, send, readBody, jsonBody, baseUrl, adminOk, guardAdmin, loadBook, saveBook, nextId, BAD_NAME } = require('./core');

const CHALLENGE_TTL = 5 * 60 * 1000;
const HOLD_TTL = 15 * 60 * 1000;
const RETRY_MS = Number(process.env.LAUNCH_RETRY_MS) || 1500;

// pad: { member(req), listed(record, req, body), changed() }
module.exports = function makeLaunch(pad) {
// Step 1: the admin's wallet signs a free message and gets a launch session for one coin.
const challenges = new Map();
const challengeMessage = (wallet, nonce, expires) => 'RUG UNDERTAKER\nSign to prove you own this wallet. This sends no transaction and costs nothing.\nWallet: ' + wallet + '\nNonce: ' + nonce + '\nExpires: ' + new Date(expires).toISOString();
// Visitors' launches (/launch): on unless PUBLIC_LAUNCH=off. No admin token, but sign-ins and uploads are rate limited per address.
const publicOn = () => env('PUBLIC_LAUNCH').toLowerCase() !== 'off';
function guardPublic(req, res, what, max) {
  if (!publicOn()) { send(res, 503, { error: 'Launching is switched off right now.' }); return false; }
  if (!pad.member(req)) { send(res, 401, { error: 'Pick a username first. Launches are tied to an account.' }); return false; }
  if (what && limited(what + ':' + clientIp(req), max)) { send(res, 429, { error: 'Too many tries from this address. Wait an hour.' }); return false; }
  return true;
}
const gate = (req, res, pub, what, max) => (pub ? guardPublic(req, res, what, max) : guardAdmin(req, res));
function publicLaunchState(req, res) {
  if (!guardPublic(req, res)) return;
  const c = cfg();
  send(res, 200, { cluster: c.cluster, maxBuy: c.maxBuy, program: chain.PROGRAMS[c.cluster], platformId: platformFor(c), ownPlatform: !!c.platformId, pump: c.pump, devnetProxy: c.cluster === 'devnet' && !!devnetRpc(), rows: [] });
}
async function challenge(req, res, pub) {
  if (!gate(req, res, pub, 'signin', 40)) return;
  const body = await jsonBody(req, res); if (!body) return;
  if (typeof body.wallet !== 'string' || !B58_RE.test(body.wallet)) return send(res, 400, { error: 'Wallet address looks wrong.' });
  const now = Date.now();
  for (const [k, v] of challenges) if (v.expires < now) challenges.delete(k);
  const nonce = crypto.randomBytes(16).toString('hex'), expires = now + CHALLENGE_TTL;
  challenges.set(nonce, { wallet: body.wallet, expires });
  send(res, 200, { nonce, message: challengeMessage(body.wallet, nonce, expires) });
}
async function reserve(req, res, pub) {
  if (!gate(req, res, pub)) return;
  const c = cfg(), body = await jsonBody(req, res); if (!body) return;
  const { wallet, nonce } = body;
  if (typeof wallet !== 'string' || !B58_RE.test(wallet) || typeof nonce !== 'string') return send(res, 400, { error: 'Missing wallet or nonce.' });
  const ch = challenges.get(nonce); challenges.delete(nonce);
  if (!ch || ch.wallet !== wallet || ch.expires < Date.now()) return send(res, 401, { error: 'That sign-in expired. Press Launch again.' });
  if (!verifySignature(wallet, challengeMessage(wallet, nonce, ch.expires), body.signature)) return send(res, 401, { error: 'The signature did not match this wallet.' });
  const d = loadBook(c, pub);
  for (const k of Object.keys(d.holds)) if (d.holds[k].wallet === wallet || d.holds[k].until < Date.now()) delete d.holds[k];
  const token = crypto.randomBytes(24).toString('hex'), key = 'h' + crypto.randomBytes(6).toString('hex');
  d.holds[key] = { wallet, token, until: Date.now() + HOLD_TTL, pending: {} };
  saveBook(c, d, pub);
  send(res, 200, { token, expires: d.holds[key].until, cluster: c.cluster });
}
// The session token (from reserve) travels as X-Launch-Session next to the admin token.
function authHold(req, res, pub) {
  if (!gate(req, res, pub)) return null;
  const token = String(req.headers['x-launch-session'] || '').trim(), c = cfg(), d = loadBook(c, pub);
  const slot = token.length >= 32 ? Object.keys(d.holds).find((k) => d.holds[k].token === token && d.holds[k].until > Date.now()) : null;
  if (!slot) { send(res, 401, { error: 'The launch session expired. Press Launch again.' }); return null; }
  return { c, d, slot, hold: d.holds[slot], pub: !!pub };
}

function cleanTwitter(v) {
  const t = text(v, 120);
  if (!t) return '';
  const host = '^(?:https?:\\/\\/)?(?:www\\.|mobile\\.)?(?:x|twitter)\\.com\\/';
  let m = new RegExp(host + '@?([A-Za-z0-9_]{1,15})\\/?(?:[?#].*)?$', 'i').exec(t);
  if (m) return 'https://x.com/' + m[1];
  m = new RegExp(host + '([A-Za-z0-9_]{1,15})\\/status\\/(\\d{1,25})\\/?(?:[?#].*)?$', 'i').exec(t);
  if (m) return 'https://x.com/' + m[1] + '/status/' + m[2];
  m = new RegExp(host + 'i\\/communities\\/(\\d{1,25})\\/?(?:[?#].*)?$', 'i').exec(t);
  if (m) return 'https://x.com/i/communities/' + m[1];
  return /^@?[A-Za-z0-9_]{1,15}$/.test(t) ? 'https://x.com/' + t.replace(/^@/, '') : null;
}
function cleanWebsite(v) {
  const t = text(v, 120);
  if (!t) return '';
  let u;
  try { u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); } catch (e) { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.') || /\s/.test(t)) return null;
  return u.href.length <= 150 ? u.href : null;
}

// Step 2: the coin's image and details, hosted here as its metadata.
// Pinata (IPFS). With PINATA_JWT set, the coin image and its metadata JSON are pinned as public IPFS files,
// so the on-chain link never depends on this server. Without it they are kept in DATA_DIR and served from here.
const pinataJwt = () => env('PINATA_JWT');
function ipfsBase() {
  const g = env('PINATA_GATEWAY').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(g) ? 'https://' + g + '/ipfs/' : 'https://ipfs.io/ipfs/';
}
async function pin(buf, name, type) {
  const fd = new FormData();
  fd.append('network', 'public'); // Pinata's default is private, which wallets and launchpads cannot read.
  fd.append('name', name);
  fd.append('file', new Blob([buf], { type }), name);
  let r, j = {};
  try {
    r = await fetch(env('PINATA_UPLOAD_URL') || 'https://uploads.pinata.cloud/v3/files', { method: 'POST', headers: { Authorization: 'Bearer ' + pinataJwt() }, body: fd, signal: AbortSignal.timeout(30000) });
    j = await r.json().catch(() => ({}));
  } catch (e) { throw new Error('Pinata did not answer (' + e.message + ').'); }
  if (r.status === 401 || r.status === 403) throw new Error('Pinata refused the key. Check PINATA_JWT and that it can write files.');
  const cid = j && j.data && j.data.cid;
  if (!r.ok || typeof cid !== 'string' || !/^[A-Za-z0-9]{40,100}$/.test(cid)) throw new Error('Pinata answered ' + r.status + ' without a file id.');
  return cid;
}

async function createMetadata(req, res, pub) {
  if (pub && !guardPublic(req, res, 'upload', 12)) return;
  const a = authHold(req, res, pub); if (!a) return;
  const input = await jsonBody(req, res, 1.8 * 1024 * 1024); if (!input) return;
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(input.logo || ''));
  const logo = m ? Buffer.from(m[1], 'base64') : null;
  if (!logo) return send(res, 400, { error: 'Add a coin image first.' });
  if (logo.length < 100 || logo.length > 1.3 * 1024 * 1024 || logo.subarray(0, 4).toString('hex') !== '89504e47') return send(res, 400, { error: 'The coin image must be a PNG under 1 MB.' });
  const iw = logo.readUInt32BE(16), ih = logo.readUInt32BE(20);
  if (iw < 64 || ih < 64 || iw > 1024 || ih > 1024) return send(res, 400, { error: 'The coin image must be between 64 and 1024 px.' });
  const name = text(input.name, 32), symbol = text(input.symbol, 10), description = text(input.description, 500);
  if (!name) return send(res, 400, { error: 'Name is required.' });
  if (!/^[A-Za-z0-9$._-]{1,10}$/.test(symbol)) return send(res, 400, { error: 'Ticker must be 1 to 10 letters or digits.' });
  const twitter = cleanTwitter(input.twitter);
  if (twitter === null) return send(res, 400, { error: 'Twitter must be a handle like @yourcoin, or an x.com link.' });
  const website = cleanWebsite(input.website);
  if (website === null) return send(res, 400, { error: 'Website must be a link starting with https://.' });
  if (Object.keys(a.hold.pending || {}).length) return send(res, 409, { error: 'One coin per launch.' });
  if (a.pub) {
    if (BAD_NAME.test(name + ' ' + symbol + ' ' + description)) return send(res, 400, { error: 'Please choose different words for the name, ticker or description.' });
    // Visitors cannot launch look-alikes of this site's own coin.
    const own = [a.c.tokenSymbol, ...Object.values(loadBook(a.c).launched).flatMap((l) => [l.symbol, l.name]), 'RUGUNDERTAKER', 'UNDERTAKER'].filter(Boolean).map((x) => x.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const flat = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (own.some((o) => flat(symbol) === o || flat(name) === o || (o.length > 7 && flat(name).includes(o)))) return send(res, 400, { error: 'That name or ticker belongs to this site\'s own coin. Choose your own.' });
  }
  const id = crypto.randomBytes(8).toString('hex'), base = baseUrl(req), ipfs = !!pinataJwt();
  fs.writeFileSync(path.join(IMG_DIR, id + '.png'), logo); // kept here too, for the admin preview
  // A visitor's coin does not point at this site, so nobody mistakes it for the site's own coin.
  const doc = a.pub ? { name, symbol, description, image: base + '/images/' + id + '.png' } : { name, symbol, description, image: base + '/images/' + id + '.png', external_url: base };
  if (twitter) doc.twitter = twitter;
  if (website) doc.website = website;
  let uri = base + '/metadata/' + id + '.json';
  if (ipfs) {
    try {
      doc.image = ipfsBase() + await pin(logo, symbol + '.png', 'image/png');
      const json = Buffer.from(JSON.stringify(doc, null, 2));
      uri = ipfsBase() + await pin(json, symbol + '.json', 'application/json');
    } catch (e) { return send(res, 502, { error: 'Could not store the coin on IPFS: ' + e.message }); }
  }
  fs.writeFileSync(path.join(META_DIR, id + '.json'), JSON.stringify(doc, null, 2));
  // Pinning can take seconds, and someone else may have launched meanwhile, so the book is read again before it is written.
  const d = loadBook(a.c, a.pub), hold = d.holds[a.slot];
  if (!hold) return send(res, 401, { error: 'The launch session expired. Press Launch again.' });
  if (Object.keys(hold.pending || {}).length) return send(res, 409, { error: 'One coin per launch.' });
  hold.pending = { [id]: { name, symbol, uri, img: '/images/' + id + '.png' } };
  hold.until = Date.now() + HOLD_TTL;
  saveBook(a.c, d, a.pub);
  send(res, 201, { id, uri, image: doc.image, ipfs });
}

// Reads a launch transaction from the chain: the configured node first, then the public one.
async function readTx(c, sig) {
  const urls = [rpcUrl(c)], pub = c.cluster === 'devnet' ? 'https://api.devnet.solana.com' : 'https://api.mainnet-beta.solana.com';
  if (!urls.includes(pub)) urls.push(pub);
  const host = (u) => { try { return new URL(u).host; } catch (e) { return 'rpc'; } };
  let tx = null, why = '';
  const until = Date.now() + 30000;
  for (let i = 0; i < 8 && !tx && Date.now() < until; i++) {
    for (const u of urls) {
      try {
        const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [sig, { encoding: 'json', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }] }), signal: AbortSignal.timeout(8000) });
        const j = await r.json();
        if (j.error) why = host(u) + ' said: ' + String(j.error.message || 'error').slice(0, 100);
        else if (!j.result) why = host(u) + ' has no record of this transaction yet';
        else { tx = j.result; break; }
      } catch (e) { why = host(u) + ' did not answer'; }
    }
    if (!tx) await new Promise((ok) => setTimeout(ok, RETRY_MS));
  }
  if (tx && tx.meta && tx.meta.err) return { error: 'That transaction failed on ' + c.cluster + ', so there is nothing to list.' };
  if (!tx) return { error: 'Could not find that launch on ' + c.cluster + ' (' + why + '). If it just went through, try again in a few seconds.' };
  const msg = tx.transaction && tx.transaction.message;
  let keys = ((msg && msg.accountKeys) || []).slice();
  if (tx.meta && tx.meta.loadedAddresses) keys = keys.concat(tx.meta.loadedAddresses.writable || [], tx.meta.loadedAddresses.readonly || []);
  return { msg, keys, signers: keys.slice(0, (msg && msg.header && msg.header.numRequiredSignatures) || 1) };
}
const PUMP_CREATE = Buffer.from([214, 144, 76, 236, 95, 139, 49, 180]);
const PUMP_SPLIT = Buffer.from([111, 251, 49, 6, 78, 78, 106, 18]);
async function verifyLaunch(c, sig, mint) {
  const t = await readTx(c, sig);
  if (t.error) return t;
  const { msg, keys, signers } = t;
  const dataOf = (program) => (msg.instructions || []).filter((ix) => keys[ix.programIdIndex] === program).map((ix) => { try { return chain.b58decode(ix.data); } catch (e) { return Buffer.alloc(0); } });
  const program = chain.PROGRAMS[c.cluster];
  if (signers.includes(mint) && keys.includes(program) && keys.includes(chain.poolFor(mint, program))) return { venue: 'launchlab', wallet: signers[0], keys, data: dataOf(program) };
  const created = dataOf(chain.PUMP).filter((d) => d.subarray(0, 8).equals(PUMP_CREATE));
  if (signers.includes(mint) && created.length && keys.includes(chain.curveFor(mint))) return { venue: 'pump', wallet: signers[0], keys, data: created, feeData: dataOf(chain.PUMP_FEES) };
  return { error: 'That transaction is not a LaunchLab or pump.fun launch for this coin.' };
}
// True when a transaction set exactly this fee split: the launcher keeps the rest, the platform wallet gets its share.
function hasShare(vr, share) {
  const one = (address, bps) => { const b = Buffer.alloc(34); chain.b58decode(address).copy(b); b.writeUInt16LE(bps, 32); return b; };
  const want = Buffer.concat([PUMP_SPLIT, Buffer.from([2, 0, 0, 0]), one(vr.wallet, 10000 - share.bps), one(share.wallet, share.bps)]);
  return (vr.feeData || []).some((d) => d.equals(want));
}
async function verifySplit(c, sig, mint, wallet, share) {
  const t = await readTx(c, sig);
  if (t.error) return false;
  const feeData = (t.msg.instructions || []).filter((ix) => t.keys[ix.programIdIndex] === chain.PUMP_FEES && t.keys[(ix.accounts || [])[4]] === mint)
    .map((ix) => { try { return chain.b58decode(ix.data); } catch (e) { return Buffer.alloc(0); } });
  return t.signers[0] === wallet && hasShare({ wallet, feeData }, share);
}

// Step 3: after the launch lands, the server reads it from the chain and lists the coin.
async function launched(req, res, pub) {
  const a = authHold(req, res, pub); if (!a) return;
  const b = await jsonBody(req, res, 2000); if (!b) return;
  const mint = text(b.mint, 60), sig = text(b.signature, 120), id = text(b.id, 20);
  if (!B58_RE.test(mint) || b58decode(mint).length !== 32) return send(res, 400, { error: 'That is not a valid coin address.' });
  if (!SIG_RE.test(sig)) return send(res, 400, { error: 'That is not a valid transaction signature.' });
  const p = a.hold.pending && Object.prototype.hasOwnProperty.call(a.hold.pending, id) ? a.hold.pending[id] : null;
  if (!p) return send(res, 400, { error: 'That coin is not part of this launch.' });
  if (Object.values(a.d.launched).some((l) => l.mint === mint)) return send(res, 409, { error: 'That coin is already listed.' });
  const vr = await verifyLaunch(a.c, sig, mint);
  if (vr.error) return send(res, 422, { error: vr.error });
  if (vr.wallet !== a.hold.wallet) return send(res, 422, { error: 'That transaction is not a launch by the signed-in wallet.' });
  let shareBps = 0;
  if (vr.venue === 'launchlab') {
    if (!vr.keys.includes(platformFor(a.c))) return send(res, 422, { error: 'That coin was not launched on the configured platform.' });
  } else if (a.pub && a.c.pump && a.c.pump.wallet !== vr.wallet) {
    const splitSig = text(b.splitSignature, 120);
    const ok = hasShare(vr, a.c.pump) || (SIG_RE.test(splitSig) && await verifySplit(a.c, splitSig, mint, vr.wallet, a.c.pump));
    if (!ok) return send(res, 422, { error: 'That launch did not include the platform creator fee share.' });
    shareBps = a.c.pump.bps;
  }
  if (!vr.data.some((x) => x.includes(Buffer.from(p.uri, 'utf8')))) return send(res, 422, { error: 'That launch used different coin details.' });
  const d = loadBook(a.c, a.pub), hold = d.holds[a.slot];
  if (Object.values(d.launched).some((l) => l.mint === mint)) return send(res, 409, { error: 'That coin is already listed.' });
  if (!hold || !hold.pending || !hold.pending[id]) return send(res, 409, { error: 'That coin was already handled.' });
  const rec = { venue: vr.venue, shareBps, mint, signature: sig, wallet: a.hold.wallet, name: p.name, symbol: p.symbol, uri: p.uri, img: p.img, at: Date.now()};
  const who = a.pub ? pad.member(req) : null; if (who) rec.uid = who.id;
  d.launched[nextId(d)] = rec;
  delete d.holds[a.slot];
  saveBook(a.c, d, a.pub);
  send(res, 200, { ok: true, ...pad.listed(rec, req, b) });
}
async function releaseHold(req, res, pub) {
  const a = authHold(req, res, pub); if (!a) return;
  delete a.d.holds[a.slot]; saveBook(a.c, a.d, a.pub);
  send(res, 200, { ok: true });
}
// List a coin that is already on the chain, when the automatic listing did not go through.
async function adminAttach(req, res) {
  if (!guardAdmin(req, res)) return;
  const b = await jsonBody(req, res, 2000); if (!b) return;
  const c = cfg(), d = loadBook(c), mint = text(b.mint, 60), sig = text(b.signature, 120);
  if (!B58_RE.test(mint) || b58decode(mint).length !== 32) return send(res, 400, { error: 'That is not a valid coin address.' });
  if (!SIG_RE.test(sig)) return send(res, 400, { error: 'That is not a valid transaction signature.' });
  if (Object.values(d.launched).some((l) => l.mint === mint)) return send(res, 409, { error: 'That coin is already listed.' });
  const name = text(b.name, 32), symbol = text(b.symbol, 10);
  if (!name || !/^[A-Za-z0-9$._-]{1,10}$/.test(symbol)) return send(res, 400, { error: 'Add the coin name and ticker.' });
  const vr = await verifyLaunch(c, sig, mint);
  if (vr.error) return send(res, 422, { error: vr.error });
  const rec = { venue: vr.venue, shareBps: vr.venue === 'pump' && c.pump && hasShare(vr, c.pump) ? c.pump.bps : 0, mint, signature: sig, wallet: vr.wallet, name, symbol, uri: '', img: '', at: Date.now()};
  d.launched[nextId(d)] = rec;
  saveBook(c, d);
  send(res, 200, { ok: true, ...pad.listed(rec, req, {}) });
}
// Take a coin off the list (the coin stays on-chain), or clear an open session.
async function adminRemove(req, res) {
  if (!guardAdmin(req, res)) return;
  const b = await jsonBody(req, res, 500); if (!b) return;
  const c = cfg(), pub = !!b.pub, d = loadBook(c, pub), id = text(String(b.id == null ? '' : b.id), 40);
  if (!id || !(Object.prototype.hasOwnProperty.call(d.launched, id) || Object.prototype.hasOwnProperty.call(d.holds, id))) return send(res, 404, { error: 'No such entry.' });
  delete d.launched[id]; delete d.holds[id]; saveBook(c, d, pub);
  pad.changed();
  send(res, 200, { ok: true });
}

// Forwards one JSON-RPC call to the private RPC, so its address stays private. Open to the admin, and to visitors while
// public launches or support are on (their wallets need it to send), limited per address and to the calls a launch makes.
const RPC_METHODS = new Set(['getLatestBlockhash', 'getBlockHeight', 'getAccountInfo', 'getMultipleAccounts', 'getBalance', 'getSlot',
  'simulateTransaction', 'sendTransaction', 'getSignatureStatuses', 'getTransaction', 'getGenesisHash', 'getFeeForMessage', 
  'getMinimumBalanceForRentExemption', 'getRecentPrioritizationFees', 'getTokenAccountBalance', 'getTokenAccountsByOwner', 'getEpochInfo', 'getVersion']);
async function rpcProxy(req, res, cluster) {
  if (!adminOk(req)) {
    if (!publicOn()) { if (!guardAdmin(req, res)) return; }
    else if (limited('rpc:' + clientIp(req), 1500)) return send(res, 429, { error: 'Too many requests. Try again later.' });
  }
  const c = cfg(), target = c.cluster !== cluster ? '' : cluster === 'devnet' ? rpcUrl(c) : /^https?:\/\//.test(c.rpc) ? c.rpc : '';
  if (!target) return send(res, 404, { error: 'No private RPC is set up here for ' + cluster + '.' });
  let body;
  try { body = JSON.parse(await readBody(req, 200 * 1024)); } catch (e) { return send(res, e.status || 400, { error: e.status ? e.message : 'Body must be JSON.' }); }
  if (!body || Array.isArray(body) || typeof body !== 'object' || !RPC_METHODS.has(body.method)) return send(res, 400, { error: 'That call is not allowed.' });
  try {
    const r = await fetch(target, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: body.id == null ? 1 : body.id, method: body.method, params: Array.isArray(body.params) ? body.params : [] }), signal: AbortSignal.timeout(20000) });
    const out = await r.text();
    res.writeHead(r.status === 429 ? 429 : 200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, BASE_HEADERS));
    res.end(out);
  } catch (e) { send(res, 502, { error: 'The RPC did not answer.' }); }
}
return { publicOn, publicLaunchState, challenge, reserve, createMetadata, launched, releaseHold, adminAttach, adminRemove, rpcProxy };
};
