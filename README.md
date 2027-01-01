# Graveyard Shift

New Solana coins burn as candles. When one dies, its candle goes out and a headstone goes up with a cause of death.

- **Candles:** busy coins less than a day old, read every minute or so. Tall wax means more money left to sell into; a big flame means more trades this hour. Coins with signs of faked trading show as electric candles.
- **The keeper:** paces the 3D graveyard, and wheels in, buries and takes his hat off to each coin that dies while the page is open. `public/yard3d.js` is the keeper and the burials, `public/world.js` the cemetery around him; `public/three.js` is a trimmed copy of three.js made by `npm run three`. Phones that cannot do 3D get a flat drawing.
- **Graves:** a coin is buried after looking dead twice in a row. If it recovers within 6 hours it is marked "buried alive" and stays on the record.
- **Examine:** paste any coin address for a report, with a share picture at `/card/<address>.png`.
- **Guesses:** free, lit or out in 6 hours. No money involved.

Every rule is in `server/verdict.js`, and the Rules page prints them from there.

## Run it

    npm install
    npm run demo     # made-up coins, no network needed
    npm start        # live coins
    npm test

## Railway

1. New service from this repo. No build command needed.
2. Add a volume mounted at `/data`, or graves and guesses are lost on each deploy.
3. Make a domain. Run one copy only, because the record is a file.

| Variable | Needed | What for |
|---|---|---|
| `PUBLIC_URL` | once you have a domain | Links and share pictures, like `https://example.com` |
| `TOKEN_CA`, `TOKEN_SYMBOL` | later | The site's own coin, linked at the bottom of each page |
| `DEMO=1` | no | Shows made-up coins instead of live ones |

No keys or wallets are used. Prices come from GeckoTerminal's free service, with DexScreener as the spare. `/api/health` shows whether they are answering.
