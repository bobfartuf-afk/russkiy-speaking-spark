export function formatSixDigitCode(value: number): string {
  const normalized = ((value % 1_000_000) + 1_000_000) % 1_000_000;
  return String(normalized).padStart(6, "0");
}

/** Случайный код 000000–999999. */
export function randomSixDigitCode(): string {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return formatSixDigitCode(values[0] ?? 0);
}
