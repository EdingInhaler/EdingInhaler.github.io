export class AnalysisCancelledError extends Error {
  constructor() {
    super('Analysis cancelled.');
    this.name = 'AnalysisCancelledError';
  }
}

export const ANALYSIS_PRESETS = Object.freeze({
  mobile: {
    id: 'mobile',
    depth: 10,
    labelDe: 'Handy-Schnell (Tiefe 10)',
    labelEn: 'Mobile Fast (Depth 10)'
  },
  balanced: {
    id: 'balanced',
    depth: 12,
    labelDe: 'Ausgewogen (Tiefe 12)',
    labelEn: 'Balanced (Depth 12)'
  },
  deep: {
    id: 'deep',
    depth: 15,
    labelDe: 'Tief / Desktop (Tiefe 15)',
    labelEn: 'Deep / Desktop (Depth 15)'
  }
});

export const detectDeviceProfile = ({
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  deviceMemory = typeof navigator !== 'undefined' ? navigator.deviceMemory : undefined,
  hardwareConcurrency = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined,
  screenWidth = typeof window !== 'undefined' ? window.innerWidth : 1280
} = {}) => {
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(String(userAgent)) || screenWidth <= 820;
  let hashMb = 64;
  if (isMobile) {
    hashMb = (Number.isFinite(deviceMemory) && deviceMemory <= 4) || (Number.isFinite(hardwareConcurrency) && hardwareConcurrency <= 4)
      ? 16
      : 32;
  } else if (Number.isFinite(deviceMemory) && deviceMemory <= 4) {
    hashMb = 32;
  }
  return {
    isMobile,
    hashMb,
    defaultPreset: isMobile ? 'mobile' : 'balanced'
  };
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

export const parseUciInfo = (line) => {
  const score = parseUciScore(line);
  const depth = Number(line.match(/\bdepth\s+(\d+)/)?.[1] || 0);
  const multipv = Number(line.match(/\bmultipv\s+(\d+)/)?.[1] || 1);
  const pvMatch = line.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?(?:\s+[a-h][1-8][a-h][1-8][qrbn]?)*)/i);
  const pv = pvMatch ? pvMatch[1].trim().split(/\s+/) : [];
  const pvMove = pv[0] || null;
  return { score, depth, multipv, pv, pvMove };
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
    this.currentHashMb = null;
    this.currentMultiPv = 1;
  }

  async initialize({ hashMb = null, multiPv = 1 } = {}) {
    if (this.ready) {
      if (hashMb && hashMb !== this.currentHashMb) {
        await this.setOption('Hash', hashMb);
        this.currentHashMb = hashMb;
      }
      if (multiPv && multiPv !== this.currentMultiPv) {
        await this.setOption('MultiPV', multiPv);
        this.currentMultiPv = multiPv;
      }
      return;
    }

    this.fetchAbort = new AbortController();
    try {
      const response = await this.fetcher('/engine/manifest.json', {
        cache: 'no-cache',
        signal: this.fetchAbort.signal
      });
      if (!response.ok) throw new Error(`Stockfish-Manifest konnte nicht geladen werden (${response.status}).`);
      const manifest = await response.json();
      if (typeof manifest.workerUrl !== 'string' || !manifest.workerUrl.startsWith('/engine/')) {
        throw new Error('Das Stockfish-Manifest enthält eine ungültige Worker-URL.');
      }
      if (this.cancelled) throw new AnalysisCancelledError();
      this.worker = this.workerFactory(manifest.workerUrl);
      this.worker.onmessage = ({ data }) => this.handleMessage(String(data));
      this.worker.onerror = (event) => this.fail(new Error(event.message || 'Stockfish-Worker fehlgeschlagen.'));
      this.worker.onmessageerror = () => this.fail(new Error('Nachricht vom Stockfish-Worker unlesbar.'));

      await this.commandAndWait('uci', (line) => line === 'uciok');

      const profile = detectDeviceProfile();
      const targetHash = Number.isFinite(hashMb) ? Math.max(8, Math.min(256, Math.round(hashMb))) : profile.hashMb;
      const targetMultiPv = Math.max(1, Math.min(5, Math.round(Number(multiPv) || 1)));

      this.send(`setoption name Hash value ${targetHash}`);
      this.send(`setoption name MultiPV value ${targetMultiPv}`);
      this.currentHashMb = targetHash;
      this.currentMultiPv = targetMultiPv;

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

  async setOption(name, value) {
    if (!this.worker || this.cancelled) return;
    this.send(`setoption name ${name} value ${value}`);
    if (name === 'MultiPV') this.currentMultiPv = Number(value) || 1;
    if (name === 'Hash') this.currentHashMb = Number(value) || this.currentHashMb;
    await this.commandAndWait('isready', (line) => line === 'readyok');
  }

  stop() {
    if (!this.worker || !this.activeSearch) return;
    try {
      this.worker.postMessage('stop');
    } catch {
      // Ignore postMessage failure during shutdown.
    }
  }

  send(command) {
    if (this.cancelled) throw new AnalysisCancelledError();
    if (!this.worker) throw new Error('Stockfish worker has not been started.');
    this.worker.postMessage(command);
  }

  waitForLine(predicate, timeoutMs = 20000) {
    if (this.cancelled) return Promise.reject(new AnalysisCancelledError());
    return new Promise((resolve, reject) => {
      const waiter = {
        predicate,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.waiters = this.waiters.filter((entry) => entry !== waiter);
          reject(new Error('Zeitüberschreitung beim Warten auf Stockfish WASM.'));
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
      if (info.score && info.pv.length > 0 && !/\b(?:upperbound|lowerbound)\b/.test(line)) {
        const idx = info.multipv || 1;
        const prev = this.activeSearch.lines.get(idx);
        if (!prev || info.depth >= prev.depth) {
          this.activeSearch.lines.set(idx, {
            multipv: idx,
            depth: info.depth,
            score: info.score,
            move: info.pvMove,
            pv: info.pv
          });
        }
        if (idx === 1) {
          this.activeSearch.score = info.score;
          this.activeSearch.pv = info.pv;
          this.activeSearch.pvMove = info.pvMove;
        }
      } else if (info.score && !this.activeSearch.score && (info.multipv || 1) === 1) {
        this.activeSearch.score = info.score;
      }
      this.activeSearch.onInfo?.({
        depth: info.depth,
        multipv: info.multipv,
        score: info.score,
        pv: info.pv,
        line
      });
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
      const token = line.split(/\s+/)[1];
      const uciBest = !token || token === '(none)' || token === '0000' ? null : token;
      const lines = [...search.lines.values()].sort((a, b) => a.multipv - b.multipv);
      const pv1 = lines.find((entry) => entry.multipv === 1) || lines[0] || null;
      const bestMove = pv1?.move || search.pvMove || uciBest;
      const score = pv1?.score || search.score;
      const pv = pv1?.pv || search.pv || (bestMove ? [bestMove] : []);
      search.resolve({ bestMove, score, pv, lines });
    }
  }

  async search(fen, { depth = 12, moveTimeMs = 0, multiPv, onInfo } = {}) {
    if (!this.ready || !this.worker) throw new Error('Stockfish is not ready.');
    if (this.activeSearch) throw new Error('Stockfish is already searching.');
    if (multiPv && multiPv !== this.currentMultiPv) {
      await this.setOption('MultiPV', multiPv);
    }
    return new Promise((resolve, reject) => {
      const search = {
        resolve,
        reject,
        onInfo,
        score: null,
        pv: [],
        pvMove: null,
        lines: new Map(),
        timer: setTimeout(() => {
          if (this.activeSearch !== search) return;
          this.stop();
          this.activeSearch = null;
          reject(new Error('Stockfish-Suche hat das Zeitlimit überschritten.'));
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
