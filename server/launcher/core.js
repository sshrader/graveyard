'use strict';
// Settings, small helpers, the admin check and the launch book. Shared by every other server module.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');
const DATA_DIR = process.env.DATA_DIR || (fs.existsSync('/data') ? '/data' : path.join(ROOT, 'data'));
const META_DIR = path.join(DATA_DIR, 'meta');
const IMG_DIR = path.join(DATA_DIR, 'images');
fs.mkdirSync(META_DIR, { recursive: true }); fs.mkdirSync(IMG_DIR, { recursive: true });
const PUBLIC = path.join(ROOT, 'public'), DIST = path.join(ROOT, 'dist');
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const B58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIG_RE = /^[1-9A-HJ-NP-Za-km-z]{60,100}$/;
const ED25519_SPKI = Buffer.from('302a300506032b6570032100', 'hex');
// Raydium's own platform config, used until PLATFORM_ID is set (create it on /admin).
const RAYDIUM_PLATFORM = { mainnet: '4Bu96XjU84XjPDSpveTVf6LYGCkfW5FK7SNkREWcEfV4', devnet: '2Jx4KTDrVSdWNazuGpcA8n3ZLTRGGBDxAWhuKe2Xcj2a' };

const env = (k) => String(process.env[k] || '').trim();
const b58env = (k) => (B58_RE.test(env(k)) ? env(k) : '');
// The site's share of the creator fees on coins visitors launch here. Nothing unless PLATFORM_WALLET is set. 100 = 1%.
function pumpShare() { const wallet = b58env('PLATFORM_WALLET'), raw = env('PUMP_PLATFORM_BPS'); try { if (!wallet || b58decode(wallet).length !== 32) return null; } catch (e) { return null; } return { wallet, bps: Math.max(1, Math.min(1000, /^\d+$/.test(raw) ? Number(raw) : 100)) }; }
// Read on each request, so settings can change in Railway without a code edit. Devnet unless CLUSTER=mainnet.
const cfg = () => ({
  cluster: env('CLUSTER') === 'mainnet' ? 'mainnet' : 'devnet',
  rpc: env('RPC_URL') || helius('mainnet'),
  // On devnet, DEVNET_PLATFORM_ID (if set) wins, so one service can hold both the devnet and the mainnet platform.
  platformId: (env('CLUSTER') !== 'mainnet' && b58env('DEVNET_PLATFORM_ID')) || b58env('PLATFORM_ID'),
  tokenCa: b58env('TOKEN_CA'),
  founderWallet: b58env('FOUNDER_WALLET'),
  tokenSymbol: env('TOKEN_SYMBOL').replace(/^\$/, '').replace(/[^A-Za-z0-9]/g, '').slice(0, 10),
  maxBuy: env('CLUSTER') === 'mainnet' ? 10 : 5,
  pump: pumpShare(),
});
// RPC addresses stay on the server. Without RPC_URL, a HELIUS_API_KEY is enough.
const helius = (net) => (/^[\w-]{20,}$/.test(env('HELIUS_API_KEY')) ? 'https://' + net + '.helius-rpc.com/?api-key=' + env('HELIUS_API_KEY') : '');
const devnetRpc = () => (/^https?:\/\//.test(env('DEVNET_RPC_URL')) ? env('DEVNET_RPC_URL') : helius('devnet'));
const rpcUrl = (c) => (c.cluster === 'devnet' ? devnetRpc() || 'https://api.devnet.solana.com' : /^https?:\/\//.test(c.rpc) ? c.rpc : 'https://api.mainnet-beta.solana.com');
const platformFor = (c) => c.platformId || RAYDIUM_PLATFORM[c.cluster];
const venueOf = (r) => (r.venue === 'pump' ? 'pump' : 'launchlab');
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function b58decode(str) {
  const bytes = [];
  for (const ch of str) {
    const v = B58.indexOf(ch);
    if (v < 0) throw new Error('Invalid base58.');
    let carry = v;
    for (let j = 0; j < bytes.length; j++) { carry += bytes[j] * 58; bytes[j] = carry & 0xff; carry >>= 8; }
    while (carry > 0) { bytes.push(carry & 0xff); carry >>= 8; }
  }
  for (const ch of str) { if (ch === '1') bytes.push(0); else break; }
  return Buffer.from(bytes.reverse());
}
function verifySignature(wallet, message, sigB64) {
  try {
    const pub = b58decode(wallet), sig = Buffer.from(String(sigB64), 'base64');
    if (pub.length !== 32 || sig.length !== 64) return false;
    const key = crypto.createPublicKey({ key: Buffer.concat([ED25519_SPKI, pub]), format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.from(message, 'utf8'), key, sig);
  } catch (e) { return false; }
}

// ---- requests ----
const hits = new Map();
function limited(key, max, peek) {
  const now = Date.now(), recent = (hits.get(key) || []).filter((t) => now - t < 3600 * 1000);
  if (recent.length >= max || peek) { hits.set(key, recent); return recent.length >= max; }
  recent.push(now); hits.set(key, recent);
  return false;
}
// Railway puts the real client last in X-Forwarded-For; earlier entries can be forged.
function clientIp(req) {
  const parts = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return parts[parts.length - 1] || req.socket.remoteAddress || 'unknown';
}
const BASE_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
function send(res, status, body, headers) {
  const isStr = typeof body === 'string';
  res.writeHead(status, Object.assign({ 'Content-Type': isStr ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8' }, BASE_HEADERS, headers || {}));
  res.end(isStr ? body : JSON.stringify(body));
}
function readBody(req, max, raw) {
  const limit = max || 4096;
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Request is too large.'), { status: 413 })); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(raw ? Buffer.concat(chunks) : Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
async function jsonBody(req, res, max) {
  try { const j = JSON.parse(await readBody(req, max)); if (j && typeof j === 'object' && !Array.isArray(j)) return j; }
  catch (e) { if (e.status) { send(res, e.status, { error: e.message }); return undefined; } }
  send(res, 400, { error: 'Body must be a JSON object.' });
  return undefined;
}
function baseUrl(req) {
  if (env('PUBLIC_URL')) return env('PUBLIC_URL').replace(/\/+$/, '');
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || 'http';
  return proto + '://' + req.headers.host;
}

// ---- admin token ----
// Sent as X-Admin-Token. Compared as hashes in constant time. Twenty wrong tries in an hour lock that address out.
function adminOk(req) {
  const token = env('ADMIN_TOKEN');
  if (!token) return false;
  const a = crypto.createHash('sha256').update(String(req.headers['x-admin-token'] || '').trim()).digest();
  const b = crypto.createHash('sha256').update(token).digest();
  return crypto.timingSafeEqual(a, b);
}
function guardAdmin(req, res) {
  if (!env('ADMIN_TOKEN')) { send(res, 503, { error: 'The launcher is off. Set ADMIN_TOKEN on the server.' }); return false; }
  const key = 'adminfail:' + clientIp(req);
  if (limited(key, 20, true)) { send(res, 429, { error: 'Too many wrong tokens. Wait an hour.' }); return false; }
  if (!adminOk(req)) { limited(key, 20); send(res, 401, { error: 'Wrong admin token.' }); return false; }
  return true;
}

// ---- the launch book: listed coins and open launch sessions, one file per network ----
// Coins launched by members go in their own book, apart from the ones launched from /admin.
const bookFile = (c, pub) => path.join(DATA_DIR, (pub ? 'graveyard-public-' : 'graveyard-launches-') + c.cluster + '.json');
function loadBook(c, pub) {
  let d; try { d = JSON.parse(fs.readFileSync(bookFile(c, pub), 'utf8')); } catch (e) { d = {}; }
  d.launched = d.launched || {}; d.holds = d.holds || {};
  const now = Date.now();
  for (const k of Object.keys(d.holds)) if (d.holds[k].until < now) delete d.holds[k];
  return d;
}
function saveBook(c, d, pub) { const f = bookFile(c, pub); fs.writeFileSync(f + '.tmp', JSON.stringify(d)); fs.renameSync(f + '.tmp', f); }
const nextId = (d) => String(Object.keys(d.launched).reduce((m, k) => Math.max(m, Number(k) || 0), 0) + 1);

const esc = (v) => String(v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const hostOf = (req) => baseUrl(req).replace(/^https?:\/\//, '');
const off = (k) => /^(0|off|false|no)$/i.test(env(k));
const on = (k) => /^(1|on|true|yes)$/i.test(env(k));
// Words refused in public coin names and creator notes.
const BAD_NAME = /nigg[ae]|\bfag|hitler|\bnazi|\brap(e|ist)\b|\bkike|\bchink|\bcunt|\btrann/i;
// JSON files in DATA_DIR, written whole and swapped in, so a crash never leaves half a file.
const store = (name) => ({
  read() { try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8')); } catch (e) { return null; } },
  write(v) { const f = path.join(DATA_DIR, name); fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); },
  drop() { try { fs.unlinkSync(path.join(DATA_DIR, name)); } catch (e) { /* not there */ } },
});
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 3600000) hits.delete(k); }, 600000).unref();

module.exports = { DATA_DIR, META_DIR, IMG_DIR, PUBLIC, DIST, B58_RE, SIG_RE, env, b58env, cfg, devnetRpc, rpcUrl, platformFor, venueOf, text, b58decode, verifySignature, limited, clientIp, BASE_HEADERS, send, readBody, jsonBody, baseUrl, adminOk, guardAdmin, loadBook, saveBook, nextId, esc, hostOf, off, on, BAD_NAME, store };
