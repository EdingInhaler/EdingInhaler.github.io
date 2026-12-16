import 'dotenv/config';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { GameManager } from './game-manager.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const builtClient = resolve(root, 'server/public');
const clientDirectory = process.env.NODE_ENV === 'production' && existsSync(builtClient)
  ? builtClient
  : resolve(root, 'client');
const host = process.env.HOST || '127.0.0.1';
const port = Number.parseInt(process.env.PORT || '3050', 10);
const configuredGrace = Number.parseInt(process.env.RECONNECT_GRACE_MS || '60000', 10);
const reconnectGraceMs = Number.isInteger(configuredGrace) ? Math.min(300000, Math.max(10000, configuredGrace)) : 60000;

if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer between 1 and 65535.');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '220kb' }));

const httpServer = createServer(app);
const io = new Server(httpServer, {
  pingInterval: 20000,
  pingTimeout: 20000
});
const games = new GameManager(io, { reconnectGraceMs });

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.use('/engine', express.static(resolve(builtClient, 'engine'), {
  index: false,
  maxAge: '1y',
  immutable: true,
  setHeaders(response, path) {
    if (path.endsWith('.wasm')) {
      response.type('application/wasm');
      response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (path.endsWith('manifest.json')) {
      response.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
    } else if (path.endsWith('.js')) {
      response.type('application/javascript');
      response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  }
}));
app.use('/engine', (_request, response) => response.status(404).json({ error: 'Stockfish assets are missing. Run npm run build.' }));
app.use(express.static(clientDirectory, {
  index: 'index.html',
  maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0
}));
if (process.env.NODE_ENV !== 'production') {
  app.get('/vendor/chess.js', (_request, response) => {
    response.sendFile(resolve(root, 'node_modules/chess.js/dist/esm/chess.js'));
  });
}
app.get('*', (_request, response) => response.sendFile(resolve(clientDirectory, 'index.html')));

io.on('connection', (socket) => {
  games.attach(socket);
});

httpServer.listen(port, host, () => {
  console.log(`Schach listening on http://${host}:${port}`);
});

const shutdown = () => {
  io.close(() => httpServer.close(() => process.exit(0)));
  setTimeout(() => process.exit(1), 5000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

export { app, io, httpServer };
