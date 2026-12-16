export class AnalysisCancelledError extends Error {
  constructor() {
    super('Analysis cancelled.');
    this.name = 'AnalysisCancelledError';
  }
}

export const parseUciInfo = (line) => {
  const score = parseUciScore(line);
  const depth = Number(line.match(/\bdepth\s+(\d+)/)?.[1] || 0);
  const pvMove = line.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?)/i)?.[1] || null;
  return { score, depth, pvMove };
};

export const parseUciScore = (line) => {
  const match = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
  if (!match) return null;
  const value = Number.parseInt(match[2], 10);
  if (match[1] === 'mate') {
    const side = value === 0 ? -1 : Math.sign(value);
    return { cp: side * (30000 - Math.min(Math.abs(value), 999)), mate: value };
  }
  return { cp: value, mate: null };
};

export class StockfishWorkerController {
  constructor({
    fetcher = (...args) => fetch(...args),
    workerFactory = (url) => new Worker(url),
    searchTimeoutMs = 120000
  } = {}) {
    this.fetcher = fetcher;
    this.workerFactory = workerFactory;
    this.searchTimeoutMs = searchTimeoutMs;
    this.worker = null;
    this.waiters = [];
    this.activeSearch = null;
    this.fetchAbort = null;
    this.cancelled = false;
    this.ready = false;
  }

  async initialize() {
    if (this.ready) return;
    this.fetchAbort = new AbortController();
    try {
      const response = await this.fetcher('/engine/manifest.json', {
        cache: 'no-cache',
        signal: this.fetchAbort.signal
      });
      if (!response.ok) throw new Error(`Could not load the Stockfish manifest (${response.status}).`);
      const manifest = await response.json();
      if (typeof manifest.workerUrl !== 'string' || !manifest.workerUrl.startsWith('/engine/')) {
        throw new Error('The Stockfish manifest contains an invalid worker URL.');
      }
      if (this.cancelled) throw new AnalysisCancelledError();
      this.worker = this.workerFactory(manifest.workerUrl);
      this.worker.onmessage = ({ data }) => this.handleMessage(String(data));
      this.worker.onerror = (event) => this.fail(new Error(event.message || 'The Stockfish worker failed.'));
      this.worker.onmessageerror = () => this.fail(new Error('Could not read a message from the Stockfish worker.'));

      await this.commandAndWait('uci', (line) => line === 'uciok');
      await this.commandAndWait('isready', (line) => line === 'readyok');
      this.send('ucinewgame');
      await this.commandAndWait('isready', (line) => line === 'readyok');
      this.ready = true;
    } catch (error) {
      if (this.cancelled || error.name === 'AbortError') throw new AnalysisCancelledError();
      this.terminate();
      throw error;
    }
  }

  send(command) {
    if (this.cancelled) throw new AnalysisCancelledError();
    if (!this.worker) throw new Error('Stockfish worker has not been started.');
    this.worker.postMessage(command);
  }

  waitForLine(predicate, timeoutMs = 15000) {
    if (this.cancelled) return Promise.reject(new AnalysisCancelledError());
    return new Promise((resolve, reject) => {
      const waiter = {
        predicate,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.waiters = this.waiters.filter((entry) => entry !== waiter);
          reject(new Error('Timed out waiting for the Stockfish worker.'));
        }, timeoutMs)
      };
      this.waiters.push(waiter);
    });
  }

  commandAndWait(command, predicate, timeoutMs) {
    const response = this.waitForLine(predicate, timeoutMs);
    this.send(command);
    return response;
  }

  handleMessage(line) {
    if (line.startsWith('info ') && this.activeSearch) {
      const info = parseUciInfo(line);
      this.activeSearch.score = info.score || this.activeSearch.score;
      this.activeSearch.pvMove = info.pvMove || this.activeSearch.pvMove;
      this.activeSearch.onInfo?.({ depth: info.depth, line });
    }

    const matchingWaiters = this.waiters.filter((waiter) => waiter.predicate(line));
    this.waiters = this.waiters.filter((waiter) => !matchingWaiters.includes(waiter));
    for (const waiter of matchingWaiters) {
      clearTimeout(waiter.timer);
      waiter.resolve(line);
    }

    if (line.startsWith('bestmove ') && this.activeSearch) {
      const search = this.activeSearch;
      this.activeSearch = null;
      clearTimeout(search.timer);
      const move = line.split(/\s+/)[1];
      const bestMove = search.pvMove || (!move || move === '(none)' || move === '0000' ? null : move);
      search.resolve({ bestMove, score: search.score });
    }
  }

  search(fen, { depth = 12, moveTimeMs = 0, onInfo } = {}) {
    if (!this.ready || !this.worker) return Promise.reject(new Error('Stockfish is not ready.'));
    if (this.activeSearch) return Promise.reject(new Error('Stockfish is already searching.'));
    return new Promise((resolve, reject) => {
      const search = {
        resolve,
        reject,
        onInfo,
        score: null,
        pvMove: null,
        timer: setTimeout(() => {
          if (this.activeSearch !== search) return;
          this.activeSearch = null;
          reject(new Error('Stockfish search timed out.'));
        }, this.searchTimeoutMs)
      };
      this.activeSearch = search;
      try {
        this.send(`position fen ${fen}`);
        this.send(moveTimeMs > 0 ? `go movetime ${moveTimeMs}` : `go depth ${depth}`);
      } catch (error) {
        clearTimeout(search.timer);
        this.activeSearch = null;
        reject(error);
      }
    });
  }

  fail(error) {
    for (const waiter of this.waiters) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    this.waiters = [];
    if (this.activeSearch) {
      clearTimeout(this.activeSearch.timer);
      this.activeSearch.reject(error);
      this.activeSearch = null;
    }
  }

  cancel() {
    if (this.cancelled) return;
    this.cancelled = true;
    this.fetchAbort?.abort();
    this.fail(new AnalysisCancelledError());
    if (this.worker) {
      try {
        this.worker.postMessage('stop');
        this.worker.postMessage('quit');
      } catch {
        // The worker may already be shutting down.
      }
      this.worker.terminate();
      this.worker = null;
    }
  }

  terminate() {
    if (!this.cancelled) {
      this.cancelled = true;
      this.fetchAbort?.abort();
      this.fail(new AnalysisCancelledError());
    }
    if (!this.worker) return;
    try {
      this.worker.postMessage('stop');
      this.worker.postMessage('quit');
    } catch {
      // The worker may already be shutting down.
    }
    this.worker.terminate();
    this.worker = null;
  }
}
