/**
 * Minimal promise concurrency limiter. `acquire()` resolves with a release
 * function once a slot is free; `run()` wraps a task.
 */
export interface Limiter {
  acquire(signal?: AbortSignal): Promise<() => void>;
  run<T>(task: () => Promise<T>): Promise<T>;
  readonly active: number;
  readonly pending: number;
}

export function createLimiter(maxConcurrent: number): Limiter {
  let active = 0;
  const queue: Array<() => void> = [];

  const next = () => {
    while (active < maxConcurrent && queue.length > 0) {
      const start = queue.shift()!;
      start();
    }
  };

  const acquire = (signal?: AbortSignal) =>
    new Promise<() => void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
        return;
      }
      const start = () => {
        signal?.removeEventListener("abort", onAbort);
        active += 1;
        let released = false;
        resolve(() => {
          if (released) return;
          released = true;
          active -= 1;
          next();
        });
      };
      const onAbort = () => {
        const index = queue.indexOf(start);
        if (index >= 0) queue.splice(index, 1);
        reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      queue.push(start);
      next();
    });

  return {
    acquire,
    async run<T>(task: () => Promise<T>) {
      const release = await acquire();
      try {
        return await task();
      } finally {
        release();
      }
    },
    get active() {
      return active;
    },
    get pending() {
      return queue.length;
    },
  };
}
