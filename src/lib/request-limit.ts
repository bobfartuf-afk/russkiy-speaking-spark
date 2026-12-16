const hits: number[] = [];
let bypass = 0;

export function resetRequestWindow(): void {
  hits.length = 0;
  bypass = 0;
}

/** Больше трёх действий за секунду — лишнее блокируется. Обход нужен только на время одной отправки формы. */
export function allowUserRequest(now = Date.now()): boolean {
  if (bypass > 0) return true;
  while (hits.length > 0 && now - (hits[0] ?? now) > 1000) hits.shift();
  if (hits.length >= 3) return false;
  hits.push(now);
  return true;
}

export async function bypassRequestLimit<T>(action: () => Promise<T>): Promise<T> {
  bypass += 1;
  try {
    return await action();
  } finally {
    bypass -= 1;
  }
}
