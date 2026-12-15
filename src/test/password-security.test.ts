import { describe, expect, it } from "vitest";
import { DEFAULT_PASSWORD_CHANGE_DELAY_DAYS, decryptPassword, encryptPassword, hashSecurityCode, passwordApplyDate } from "@/lib/password-security";

describe("защищённая смена пароля", () => {
  it("применяет пароль через 3 дня после подтверждения по умолчанию", () => {
    const confirmed = new Date("2026-12-13T12:00:00Z");
    expect(DEFAULT_PASSWORD_CHANGE_DELAY_DAYS).toBe(3);
    expect(passwordApplyDate(confirmed, 3).toISOString()).toBe("2026-12-16T12:00:00.000Z");
  });

  it("шифрует ожидающий пароль и проверяет код без хранения открытого пароля", async () => {
    const encrypted = await encryptPassword("very-secret-password", "server-key");
    expect(encrypted).not.toContain("very-secret-password");
    expect(await decryptPassword(encrypted, "server-key")).toBe("very-secret-password");
    expect(await hashSecurityCode("123456", "request-id", "server-key")).toBe(await hashSecurityCode("123456", "request-id", "server-key"));
    expect(await hashSecurityCode("123456", "request-id", "server-key")).not.toBe(await hashSecurityCode("654321", "request-id", "server-key"));
  });
});
