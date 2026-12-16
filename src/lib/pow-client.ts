import { solvePowWithSubtle } from "./pow";

/** Решает задачу в фоновом потоке, чтобы страница не зависала; вызывать только в браузере. */
export function solvePow(salt: string, bits: number): Promise<number> {
  if (bits <= 0) return Promise.resolve(0);
  if (typeof Worker === "undefined") return solvePowWithSubtle(salt, bits);
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./pow.worker.ts", import.meta.url), { type: "module" });
    } catch {
      solvePowWithSubtle(salt, bits).then(resolve, reject);
      return;
    }
    worker.onmessage = (event: MessageEvent<{ nonce: number }>) => {
      worker.terminate();
      resolve(event.data.nonce);
    };
    worker.onerror = () => {
      worker.terminate();
      solvePowWithSubtle(salt, bits).then(resolve, reject);
    };
    worker.postMessage({ salt, bits });
  });
}
