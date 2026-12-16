export class QueueFullError extends Error {
  constructor() {
    super('The analysis queue is full. Please try again shortly.');
    this.name = 'QueueFullError';
  }
}

export class AnalysisQueue {
  constructor({ concurrency, maxQueue }) {
    this.concurrency = concurrency;
    this.maxQueue = maxQueue;
    this.pending = [];
    this.active = 0;
  }

  enqueue(task, onProgress = () => {}) {
    if (this.pending.length >= this.maxQueue) throw new QueueFullError();
    return new Promise((resolve, reject) => {
      this.pending.push({ task, onProgress, resolve, reject });
      this.pump();
    });
  }

  pump() {
    while (this.active < this.concurrency && this.pending.length > 0) {
      const job = this.pending.shift();
      this.active += 1;
      Promise.resolve()
        .then(() => job.task(job.onProgress))
        .then((result) => {
          this.active -= 1;
          job.resolve(result);
          this.pump();
        }, (error) => {
          this.active -= 1;
          job.reject(error);
          this.pump();
        });
    }
  }
}
