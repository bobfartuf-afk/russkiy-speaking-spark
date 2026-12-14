import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRODUCT_DAILY_LIMIT,
  canAddProductWithinLimit,
  isProductFieldLocked,
  isQuantityComplete,
  MAX_SUPPORT_MESSAGE_LENGTH,
  MAX_SUPPORT_MESSAGES,
  POINTS_PER_APPROVED_PRODUCT,
  normalizeReceiptLink,
  resolveDailyProductLimit,
} from "@/lib/catalog-rules";

describe("правила каталога", () => {
  it("использует выбранный владельцем общий лимит 20 товаров в день", () => {
    expect(DEFAULT_PRODUCT_DAILY_LIMIT).toBe(20);
    expect(resolveDailyProductLimit(null, DEFAULT_PRODUCT_DAILY_LIMIT)).toBe(20);
    expect(canAddProductWithinLimit(19, 20, false)).toBe(true);
    expect(canAddProductWithinLimit(20, 20, false)).toBe(false);
  });

  it("персональный лимит заменяет общий, а сотрудники добавляют без лимита", () => {
    expect(resolveDailyProductLimit(3, 20)).toBe(3);
    expect(canAddProductWithinLimit(1000, 20, true)).toBe(true);
  });

  it("закрепление запрещает изменение только выбранного поля", () => {
    const locks = ["photo_url"];
    expect(isProductFieldLocked(locks, "photo_url")).toBe(true);
    expect(isProductFieldLocked(locks, "name")).toBe(false);
    expect(isProductFieldLocked(locks, "category_id")).toBe(false);
  });

  it("требует вес, литраж или мощность с известной единицей", () => {
    expect(isQuantityComplete(500, "г")).toBe(true);
    expect(isQuantityComplete(120, "Вт")).toBe(true);
    expect(isQuantityComplete(0, "г")).toBe(false);
    expect(isQuantityComplete(null, "г")).toBe(false);
    expect(isQuantityComplete(1, "штуки")).toBe(false);
  });

  it("начисляет 15 баллов за одобренный товар и ограничивает обращения", () => {
    expect(POINTS_PER_APPROVED_PRODUCT).toBe(15);
    expect(MAX_SUPPORT_MESSAGE_LENGTH).toBe(300);
    expect(MAX_SUPPORT_MESSAGES).toBe(3);
  });

  it("принимает прямую HTTPS-ссылку на чек и отклоняет небезопасную", () => {
    expect(normalizeReceiptLink("https://example.com/receipt/42")).toBe("https://example.com/receipt/42");
    expect(normalizeReceiptLink("http://example.com/receipt/42")).toBeNull();
    expect(normalizeReceiptLink("не ссылка")).toBeNull();
  });
});
