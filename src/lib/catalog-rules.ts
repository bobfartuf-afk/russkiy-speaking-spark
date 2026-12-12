export const DEFAULT_PRODUCT_DAILY_LIMIT = 20;

export type LockableProductField = "name" | "photo_url" | "category_id";

export function isProductFieldLocked(
  lockedFields: string[],
  field: LockableProductField,
): boolean {
  return lockedFields.includes(field);
}

export function resolveDailyProductLimit(
  personalLimit: number | null | undefined,
  defaultLimit: number | null | undefined,
): number | null {
  return personalLimit ?? defaultLimit ?? null;
}

export function canAddProductWithinLimit(
  createdToday: number,
  limit: number | null,
  isStaff: boolean,
): boolean {
  return isStaff || limit === null || createdToday < limit;
}

export function normalizeReceiptLink(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function isExternalFile(value: string): boolean {
  return /^https?:\/\//i.test(value);
}
