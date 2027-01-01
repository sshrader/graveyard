# Rug Undertaker

New Solana coins burn as candles. When one dies, its candle goes out and a headstone goes up with a cause of death.

- **Candles:** busy coins less than a day old, read every minute or so. Tall wax means more money left to sell into; a big flame means more trades this hour. Coins with signs of faked trading show as electric candles.
- **The keeper:** paces the 3D graveyard, and wheels in, buries and takes his hat off to each coin that dies while the page is open. `public/yard3d.js` is the keeper and the burials, `public/world.js` the cemetery around him; `public/three.js` is a trimmed copy of three.js made by `npm run three`. Phones that cannot do 3D get a flat drawing.
- **Graves:** a coin is buried after looking dead twice in a row. If it recovers within 6 hours it is marked "buried alive" and stays on the record.
- **Reports:** tap a candle or headstone, or open `/c/<address>`, with a share picture at `/card/<address>.png`.
- **Guesses:** free, lit or out in 6 hours. No money involved.

Every rule is in `server/verdict.js`, and the Rules page prints them from there.

## Run it

    npm install
    npm run demo     # made-up coins, no network needed
    npm start        # live coins
    npm test

## Railway

1. New service from this repo. `railway.json` holds the build and start commands.
2. Add a volume mounted at `/data`, or graves, guesses, alerts and the launched coin are lost on each deploy.
3. Make a domain. Run one copy only, because the record is a file.

| Variable | Needed | What for |
|---|---|---|
| `PUBLIC_URL` | yes | Links, share pictures and the coin's details, like `https://example.com` |
| `ADMIN_TOKEN` | for `/admin` | Opens the office. Use a long random one |
| `CLUSTER` | no | `mainnet` launches with real SOL. Anything else is devnet |
| `RPC_URL` | yes, in practice | Mainnet Solana address. Reads wallets for Your Plot, and launches on mainnet |
| `DEVNET_RPC_URL` | no | The same for devnet launches |
| `HELIUS_API_KEY` | no | Used for both when the two above are missing |
| `PINATA_JWT` | before mainnet | Keeps the coin's picture and details on IPFS |
| `PUBLIC_LAUNCH` | no | `off` closes `/launch` to visitors |
| `PLATFORM_WALLET` | no | Gets a share of the creator fees on visitors' coins. Without it the site takes nothing |
| `PUMP_PLATFORM_BPS` | no | That share. 100 is 1%, the default |
| `PLATFORM_ID` | no | Only for Raydium LaunchLab launches. It must belong to the same network as `CLUSTER` |
| `TOKEN_CA`, `TOKEN_SYMBOL` | no | Shows a coin launched elsewhere instead of the one from `/admin` |
| `DEMO=1` | no | Made-up coins instead of live ones |

## The office, your plot and alerts

- **`/admin`** launches the site's own coin on pump.fun or Raydium LaunchLab. The launch is built in the browser, checked against the form (`src/launch/guard*.js`), dry-run, then approved in the admin's own wallet. The server reads it back from the chain before showing it. It never holds a key.
- **`/launch`** lets anybody launch on pump.fun from their own wallet. Their coins show on the home page and `/launch`, judged by the usual rules, and are buried when they die.
- **`/plot`** reads a public wallet address and judges what it holds. Read only.
- **Alerts** are browser notifications. Watched coins are read once a minute. The keys are made on first start and kept in `/data/alerts.json`.

Prices come from GeckoTerminal's free service, with DexScreener as the spare. `/api/health` shows whether they are answering.
