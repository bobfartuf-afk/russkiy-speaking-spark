export const DEFAULT_POW_PREFIX = "0000";
export const DEFAULT_POW_DIFFICULTY_BITS = 16;
export const MIN_POW_DIFFICULTY_BITS = 0;
export const MAX_POW_DIFFICULTY_BITS = 24;
export const DEFAULT_POW_SALT_TTL_SECONDS = 120;
export const MIN_POW_SALT_TTL_SECONDS = 30;
export const MAX_POW_SALT_TTL_SECONDS = 900;
export const DEFAULT_CAPTCHA_TTL_MINUTES = 10;
export const MIN_CAPTCHA_TTL_MINUTES = 1;
export const MAX_CAPTCHA_TTL_MINUTES = 60;

export type PowSolution = { salt: string; nonce: number };

/** Префикс «0000» — это первые два байта хеша, равные нулю. */
export function matchesPowPrefix(hash: Uint8Array, prefix: string): boolean {
  if (!/^[0-9a-f]*$/.test(prefix)) return false;
  if (prefix === "0000") return hash[0] === 0 && hash[1] === 0;
  const hex = Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.startsWith(prefix);
}

export function prefixForBits(bits: number): string {
  if (bits <= 0) return "";
  return "0".repeat(Math.ceil(bits / 4));
}

/** 16 бит — это хеш, начинающийся с «0000» в шестнадцатеричной записи. */
export function hasLeadingZeroBits(hash: Uint8Array, bits: number): boolean {
  const fullBytes = Math.floor(bits / 8);
  for (let index = 0; index < fullBytes; index += 1) {
    if ((hash[index] ?? 255) !== 0) return false;
  }
  const rest = bits % 8;
  if (rest === 0) return true;
  return ((hash[fullBytes] ?? 255) >> (8 - rest)) === 0;
}

export async function powHash(salt: string, nonce: number): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${nonce}`));
  return new Uint8Array(digest);
}

export async function verifyPow(salt: string, nonce: number, bits: number): Promise<boolean> {
  if (!Number.isSafeInteger(nonce) || nonce < 0) return false;
  const hash = await powHash(salt, nonce);
  if (bits === 16) return matchesPowPrefix(hash, "0000");
  return hasLeadingZeroBits(hash, bits);
}

/** Запасной перебор без WebAssembly: хеши считаются пачками, а не по одному. */
export async function solvePowWithSubtle(salt: string, bits: number, batchSize = 800): Promise<number> {
  if (bits <= 0) return 0;
  for (let start = 0; ; start += batchSize) {
    const hashes = await Promise.all(Array.from({ length: batchSize }, (_, offset) => powHash(salt, start + offset)));
    const found = hashes.findIndex((hash) => hasLeadingZeroBits(hash, bits));
    if (found >= 0) return start + found;
  }
}
