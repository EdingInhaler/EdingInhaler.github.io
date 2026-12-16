import 'dotenv/config';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { AnalysisQueue } from './analysis/job-queue.js';
import { analyzePgn } from './analysis/analyze-pgn.js';
import { analysisConfig } from './analysis/config.js';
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
const analysisQueue = new AnalysisQueue({
  concurrency: analysisConfig.workers,
  maxQueue: analysisConfig.maxQueue
});

app.get('/api/health', (_request, response) => {
  response.json({
    status: 'ok',
    analysis: {
      configured: Boolean(analysisConfig.enginePath),
      workers: analysisConfig.workers,
      active: analysisQueue.active,
      queued: analysisQueue.pending.length
    }
  });
});

app.post('/api/analyze', async (request, response, next) => {
  try {
    const result = await analysisQueue.enqueue(
      (onProgress) => analyzePgn(request.body?.pgn, analysisConfig, onProgress)
    );
    response.json(result);
  } catch (error) {
    next(error);
  }
});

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

app.use((error, _request, response, _next) => {
  const status = error.name === 'QueueFullError'
    ? 429
    : (/PGN|game to analyze/i.test(error.message) ? 400 : 503);
  response.status(status).json({ error: error.message || 'The request could not be completed.' });
});

io.on('connection', (socket) => {
  games.attach(socket);
  socket.on('analysis:start', (payload = {}) => {
    const jobId = randomUUID();
    socket.emit('analysis:queued', { jobId });
    try {
      analysisQueue.enqueue(
        (onProgress) => analyzePgn(payload?.pgn, analysisConfig, (progress) => {
          socket.emit('analysis:progress', { jobId, ...progress });
          onProgress(progress);
        })
      ).then((result) => {
        socket.emit('analysis:complete', { jobId, result });
      }).catch((error) => {
        socket.emit('analysis:error', { jobId, message: error.message });
      });
    } catch (error) {
      socket.emit('analysis:error', { jobId, message: error.message });
    }
  });
});

httpServer.listen(port, host, () => {
  console.log(`Schach listening on http://${host}:${port}`);
  if (!analysisConfig.enginePath) console.warn('Reckless analysis is not configured; set RECKLESS_PATH to enable it.');
});

const shutdown = () => {
  io.close(() => httpServer.close(() => process.exit(0)));
  setTimeout(() => process.exit(1), 5000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

export { app, io, httpServer };
