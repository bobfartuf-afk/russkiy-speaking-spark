import { solvePowWithSubtle } from "./pow";

export type PowChallenge = { salt: string; prefix: string; bits: number };

/** Решает задачу в фоновом потоке, чтобы страница не зависала; вызывать только в браузере. */
export function solvePow(salt: string, prefix: string, bits: number): Promise<number> {
  if (bits <= 0) return Promise.resolve(0);
  if (typeof Worker === "undefined") return solvePowWithSubtle(salt, bits, 800);
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./pow.worker.ts", import.meta.url), { type: "module" });
    } catch {
      solvePowWithSubtle(salt, bits, 800).then(resolve, reject);
      return;
    }
    worker.onmessage = (event: MessageEvent<{ nonce: number }>) => {
      worker.terminate();
      resolve(event.data.nonce);
    };
    worker.onerror = () => {
      worker.terminate();
      solvePowWithSubtle(salt, bits, 800).then(resolve, reject);
    };
    worker.postMessage({ salt, prefix, bits });
  });
}

export async function fetchPowChallenge(): Promise<PowChallenge> {
  const response = await fetch("/api/challenge");
  const body = (await response.json().catch(() => null)) as { message?: string; salt?: string; prefix?: string; bits?: number } | null;
  if (!response.ok || !body?.salt || !body.prefix) {
    throw new Error(body?.message || "Не удалось начать проверку безопасности. Обновите страницу и попробуйте ещё раз.");
  }
  const bits = typeof body.bits === "number" ? body.bits : body.prefix.length * 4;
  return { salt: body.salt, prefix: body.prefix, bits };
}

export function powHeaders(solution: { salt: string; nonce: number }): Record<string, string> {
  return {
    "X-PoW-Salt": solution.salt,
    "X-PoW-Nonce": String(solution.nonce),
  };
}
