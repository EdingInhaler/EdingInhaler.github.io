# Schach

A single-origin online chess server with matchmaking, private rooms, and local Stockfish WASM game analysis.

## Ubuntu setup

Install Node.js 20 or newer, then clone the repository and work inside `schach`:

```sh
cd /opt/schach
npm install
cp .env.example .env
nano .env
npm run build
```

Set `HOST=127.0.0.1` and choose a free local `PORT` (default `3050`). `npm run build` copies the single-threaded lite Stockfish WASM assets into the static build. Game analysis runs in each visitor's browser using a Web Worker; no engine binary, server analysis workers, `SharedArrayBuffer`, or cross-origin isolation headers are needed.

Point the Cloudflare Tunnel hostname `schach.terfens.me` at `http://localhost:3050` (or the `PORT` selected in `.env`). The app uses same-origin HTTP and Socket.IO connections.

## Run and install systemd

For a quick foreground run:

```sh
npm start
```

For systemd, create a dedicated `schach` user, install the project at `/opt/schach`, and copy the included unit:

```sh
sudo useradd --system --home /opt/schach --shell /usr/sbin/nologin schach
sudo chown -R schach:schach /opt/schach
sudo cp deploy/schach.service /etc/systemd/system/schach.service
sudo systemctl daemon-reload
sudo systemctl enable --now schach
sudo systemctl status schach
```

Change the unit's working directory and environment-file paths if the install location differs. To update after changing client files, run `npm run build` before restarting the service.

## Development and analysis

Run `npm run dev` for a local development server at the configured address, `npm test` for tests, and `npm run build` for production client and engine assets. Users can choose Fast (depth 8), Balanced (depth 12), or Deep (depth 14) analysis in Settings and cancel an active review at any time. Stockfish's versioned worker and WASM assets are cached by the server, so the browser only needs to download them once per version.

Match sessions and games are held in memory; active games do not survive a server restart. Reconnect tokens restore a player's seat after reloads or temporary disconnects while the server is running.
