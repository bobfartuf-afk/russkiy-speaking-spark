import { describe, expect, it } from "vitest";
import { accountCreationErrorMessage, passwordHint, readableError } from "@/lib/auth-errors";
import { captchaPath, generateCaptchaRadii, generateCaptchaRotations } from "@/lib/captcha-shape";
import { DEFAULT_POW_DIFFICULTY_BITS, DEFAULT_POW_SALT_TTL_SECONDS, hasLeadingZeroBits, solvePowWithSubtle, verifyPow } from "@/lib/pow";

const random = (max: number) => Math.floor(Math.random() * max);

describe("задача с солью", () => {
  it("по умолчанию требует префикс 0000 и соль живёт 2 минуты", () => {
    expect(DEFAULT_POW_DIFFICULTY_BITS).toBe(16);
    expect(DEFAULT_POW_SALT_TTL_SECONDS).toBe(120);
    expect(hasLeadingZeroBits(new Uint8Array([0, 0, 255]), 16)).toBe(true);
    expect(hasLeadingZeroBits(new Uint8Array([0, 1, 0]), 16)).toBe(false);
  });

  it("учитывает сложность с точностью до бита", () => {
    expect(hasLeadingZeroBits(new Uint8Array([0, 0x0f]), 12)).toBe(true);
    expect(hasLeadingZeroBits(new Uint8Array([0, 0x10]), 12)).toBe(false);
    expect(hasLeadingZeroBits(new Uint8Array([255]), 0)).toBe(true);
  });

  it("принимает найденное решение и отклоняет чужое", async () => {
    const nonce = await solvePowWithSubtle("a1b2c3", 8, 64);
    expect(await verifyPow("a1b2c3", nonce, 8)).toBe(true);
    expect(await verifyPow("другая-соль", nonce, 24)).toBe(false);
    expect(await verifyPow("a1b2c3", -1, 0)).toBe(false);
  });
});

describe("капча", () => {
  it("предлагает четыре разных поворота с шагом 90°", () => {
    const rotations = generateCaptchaRotations(random);
    const base = Math.min(...rotations);
    expect(rotations.map((value) => value - base).sort((a, b) => a - b)).toEqual([0, 90, 180, 270]);
  });

  it("рисует несимметричную фигуру: поворот на 90° меняет её", () => {
    const radii = generateCaptchaRadii(random);
    const turned = [...radii.slice(2), ...radii.slice(0, 2)];
    expect(Math.max(...radii.slice(1))).toBeLessThan(radii[0] ?? 0);
    expect(captchaPath(turned)).not.toBe(captchaPath(radii));
  });
});

describe("понятные ошибки регистрации", () => {
  it("объясняет слабый пароль", () => {
    expect(accountCreationErrorMessage({ code: "weak_password" })).toContain("Пароль слишком простой");
    expect(accountCreationErrorMessage({ message: "Password is known to be weak and easy to guess" })).toContain("Пароль слишком простой");
    expect(passwordHint("Asdfghjkl@1")).toContain("клавиатурный ряд");
    expect(passwordHint("abcdefgh")).toBe("Пароль слишком простой — добавьте цифры и спецсимволы");
    expect(passwordHint("M9#vL2$pQ8!x")).toBeNull();
  });

  it("показывает текст первой ошибки поля вместо служебного списка", () => {
    const zodLike = new Error(JSON.stringify([{ message: "Ник должен быть не короче 3 символов", path: ["nickname"] }]));
    expect(readableError(zodLike, "запасной текст")).toBe("Ник должен быть не короче 3 символов");
    expect(readableError(new Error("Этот ник уже занят"), "запасной текст")).toBe("Этот ник уже занят");
    expect(readableError(null, "запасной текст")).toBe("запасной текст");
  });
});
