import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { access } from 'node:fs/promises';
import { constants } from 'node:fs';

export class EngineUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'EngineUnavailableError';
  }
}

export class UciEngine {
  constructor(enginePath, { depth, moveTimeMs, timeoutMs }) {
    this.enginePath = enginePath;
    this.depth = depth;
    this.moveTimeMs = moveTimeMs;
    this.timeoutMs = timeoutMs;
    this.child = null;
    this.waiters = [];
    this.infoHandler = null;
    this.failure = null;
  }

  async start() {
    if (!this.enginePath) {
      throw new EngineUnavailableError('Reckless is not configured. Set RECKLESS_PATH in .env to the engine executable.');
    }

    try {
      await access(this.enginePath, constants.X_OK);
    } catch {
      throw new EngineUnavailableError(`Reckless engine is unavailable at "${this.enginePath}". Install it and set RECKLESS_PATH in .env.`);
    }

    this.child = spawn(this.enginePath, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.child.once('error', (error) => {
      this.failure = error;
      this.rejectWaiters(new EngineUnavailableError(`Could not start Reckless: ${error.message}`));
    });
    this.child.stdin.on('error', (error) => {
      this.failure = error;
      this.rejectWaiters(error);
    });
    this.child.once('exit', (code, signal) => {
      const error = new Error(`Reckless exited unexpectedly (${signal || code}).`);
      this.failure = error;
      this.rejectWaiters(error);
    });
    this.child.stderr.on('data', () => {});

    const lines = createInterface({ input: this.child.stdout });
    lines.on('line', (line) => this.handleLine(line.trim()));
    this.child.once('close', () => lines.close());

    await this.commandAndWait('uci', (line) => line === 'uciok');
    await this.commandAndWait('isready', (line) => line === 'readyok');
  }

  handleLine(line) {
    if (line.startsWith('info ')) this.infoHandler?.(line);
    const waiting = this.waiters.filter((waiter) => waiter.predicate(line));
    this.waiters = this.waiters.filter((waiter) => !waiting.includes(waiter));
    for (const waiter of waiting) {
      clearTimeout(waiter.timer);
      waiter.resolve(line);
    }
  }

  rejectWaiters(error) {
    for (const waiter of this.waiters) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    this.waiters = [];
  }

  waitFor(predicate, timeoutMs = this.timeoutMs) {
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      const waiter = {
        predicate,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.waiters = this.waiters.filter((entry) => entry !== waiter);
          reject(new Error('Timed out waiting for a response from Reckless.'));
          this.stop();
        }, timeoutMs)
      };
      this.waiters.push(waiter);
    });
  }

  async commandAndWait(command, predicate, timeoutMs) {
    const response = this.waitFor(predicate, timeoutMs);
    this.send(command);
    return response;
  }

  send(command) {
    if (!this.child || this.child.killed || this.failure) {
      throw this.failure || new Error('Reckless is not running.');
    }
    this.child.stdin.write(`${command}\n`);
  }

  async search(fen, onInfo) {
    const bestMove = this.waitFor((line) => line.startsWith('bestmove '), this.timeoutMs);
    let score = null;
    const handleInfo = (line) => {
      score = parseUciScore(line) || score;
      onInfo?.(line);
    };
    this.infoHandler = handleInfo;
    this.send(`position fen ${fen}`);
    this.send(this.moveTimeMs > 0 ? `go movetime ${this.moveTimeMs}` : `go depth ${this.depth}`);
    const line = await bestMove;
    this.infoHandler = null;
    const move = line.split(/\s+/)[1];
    return { bestMove: !move || move === '(none)' || move === '0000' ? null : move, score };
  }

  stop() {
    if (!this.child || this.child.exitCode !== null) return;
    this.child.kill('SIGTERM');
    const child = this.child;
    const forceTimer = setTimeout(() => {
      if (child.exitCode === null) child.kill('SIGKILL');
    }, 1000);
    forceTimer.unref();
  }

  async close() {
    if (!this.child || this.child.exitCode !== null) return;
    try {
      this.send('quit');
    } catch {
      this.stop();
      return;
    }
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.stop();
        resolve();
      }, 500);
      this.child.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
}

export const parseUciScore = (line) => {
  const scoreMatch = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
  if (!scoreMatch) return null;
  const value = Number.parseInt(scoreMatch[2], 10);
  if (scoreMatch[1] === 'mate') {
    const side = value === 0 ? -1 : Math.sign(value);
    return { cp: side * (30000 - Math.min(Math.abs(value), 999)), mate: value };
  }
  return { cp: value, mate: null };
};
