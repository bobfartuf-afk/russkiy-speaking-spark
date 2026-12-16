import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { accountCreationErrorMessage } from "./auth-errors";
import { generateCaptchaRadii, generateCaptchaRotations } from "./captcha-shape";
import { DEFAULT_CAPTCHA_TTL_MINUTES } from "./pow";

const nicknameSchema = z
  .string()
  .trim()
  .min(3, "Ник должен быть не короче 3 символов")
  .max(24, "Ник должен быть не длиннее 24 символов")
  .regex(/^[a-zA-Z0-9а-яА-ЯёЁ_-]+$/, "В нике допустимы буквы, цифры, дефис и подчёркивание");

const powSchema = z.object({
  salt: z.string().regex(/^[0-9a-f]{32}$/, "Проверка безопасности устарела. Нажмите кнопку ещё раз."),
  nonce: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
});

const registrationSchema = z
  .object({
    nickname: nicknameSchema,
    email: z.string().trim().email("Введите корректную почту").max(255),
    password: z.string().min(8, "Пароль должен быть не короче 8 символов").max(72, "Пароль должен быть не длиннее 72 символов"),
    passwordAgain: z.string(),
    challengeId: z.string().uuid(),
    answerId: z.string().uuid(),
    pow: powSchema,
  })
  .refine((value) => value.password === value.passwordAgain, {
    message: "Пароли не совпадают",
    path: ["passwordAgain"],
  });

function randomBelow(max: number): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return (values[0] ?? 0) % max;
}

function verificationRedirect(): string | undefined {
  const origin = getRequest().headers.get("origin");
  return origin && /^https?:\/\//.test(origin) ? `${origin}/verify` : undefined;
}

export const getPowChallenge = createServerFn({ method: "POST" }).handler(async () => {
  const { issuePowChallenge } = await import("./pow.server");
  return issuePowChallenge();
});

export const createCaptchaChallenge = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const radii = generateCaptchaRadii(randomBelow);
  const options = generateCaptchaRotations(randomBelow).map((rotation) => ({ id: crypto.randomUUID(), rotation }));
  const correct = options[randomBelow(options.length)] ?? options[0];
  if (!correct) throw new Error("Не удалось создать капчу");

  const { data: settings } = await supabaseAdmin.from("app_settings").select("captcha_ttl_minutes").eq("id", true).maybeSingle();
  const ttlMinutes = settings?.captcha_ttl_minutes ?? DEFAULT_CAPTCHA_TTL_MINUTES;
  await supabaseAdmin.from("captcha_challenges").delete().lt("expires_at", new Date().toISOString());
  const challengeId = crypto.randomUUID();
  const { error } = await supabaseAdmin.from("captcha_challenges").insert({
    id: challengeId,
    answer_id: correct.id,
    expires_at: new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString(),
  });
  if (error) throw new Error("Не удалось создать капчу");
  return { id: challengeId, radii, target: { rotation: correct.rotation }, options };
});

export const registerAccount = createServerFn({ method: "POST" })
  .inputValidator((input) => registrationSchema.parse(input))
  .handler(async ({ data }) => {
    const { consumePow } = await import("./pow.server");
    await consumePow(data.pow);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.toLowerCase();
    const { data: challenge } = await supabaseAdmin
      .from("captcha_challenges")
      .select("id, answer_id, attempts, expires_at, used_at")
      .eq("id", data.challengeId)
      .maybeSingle();

    if (
      !challenge ||
      challenge.used_at ||
      challenge.attempts >= 5 ||
      new Date(challenge.expires_at).getTime() <= Date.now()
    ) {
      throw new Error("Капча устарела. Обновите картинки и попробуйте снова.");
    }
    if (challenge.answer_id !== data.answerId) {
      await supabaseAdmin
        .from("captcha_challenges")
        .update({ attempts: challenge.attempts + 1 })
        .eq("id", challenge.id);
      throw new Error("Картинки не совпали. Выберите фигуру, повёрнутую так же, как образец.");
    }

    const { data: nicknameTaken } = await supabaseAdmin
      .from("profiles")
      .select("user_id")
      .ilike("nickname", data.nickname)
      .maybeSingle();
    if (nicknameTaken) throw new Error("Такой ник уже занят — придумайте другой");

    const { data: consumed } = await supabaseAdmin
      .from("captcha_challenges")
      .update({ used_at: new Date().toISOString() })
      .eq("id", challenge.id)
      .is("used_at", null)
      .select("id")
      .maybeSingle();
    if (!consumed) throw new Error("Капча уже использована. Обновите картинки.");

    const { data: user, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: data.password,
      email_confirm: false,
      user_metadata: { nickname: data.nickname },
    });
    if (createError || !user.user) {
      await supabaseAdmin.from("captcha_challenges").update({ used_at: null }).eq("id", challenge.id);
      console.error("registerAccount createUser failed", createError?.code, createError?.message);
      throw new Error(accountCreationErrorMessage(createError || { message: "Failed to create user" }));
    }

    const { sendSignupCode } = await import("./email-code.server");
    try {
      await sendSignupCode(user.user);
    } catch (emailError) {
      console.error("registerAccount sendSignupCode failed", emailError instanceof Error ? emailError.message : "unknown");
      throw new Error("Учётная запись создана, но письмо не отправлено. Войдите с этой почтой и нажмите «Отправить письмо снова».");
    }
    return { ok: true, email };
  });

/** Проверка перед входом по почте: сам вход выполняет браузер, чтобы сервис входа видел адрес посетителя. */
export const passLoginCheck = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ pow: powSchema }).parse(input))
  .handler(async ({ data }) => {
    const { consumePow } = await import("./pow.server");
    await consumePow(data.pow);
    return { ok: true };
  });

export const signInWithRoot = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ login: z.literal("root"), password: z.string().min(1).max(72), pow: powSchema }).parse(input))
  .handler(async ({ data }) => {
    const { consumePow } = await import("./pow.server");
    await consumePow(data.pow);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin.from("profiles").select("user_id").ilike("nickname", "root").maybeSingle();
    if (!profile) throw new Error("Неверный логин или пароль");
    const { data: adminRole } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", profile.user_id).eq("role", "admin").maybeSingle();
    if (!adminRole) throw new Error("Неверный логин или пароль");
    const { data: account } = await supabaseAdmin.auth.admin.getUserById(profile.user_id);
    const email = account.user?.email;
    if (!email) throw new Error("Неверный логин или пароль");

    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Вход временно недоступен");
    const { createClient } = await import("@supabase/supabase-js");
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      } },
    });
    const { data: signIn, error } = await client.auth.signInWithPassword({ email, password: data.password });
    if (error || !signIn.session) throw new Error("Неверный логин или пароль");
    return { accessToken: signIn.session.access_token, refreshToken: signIn.session.refresh_token };
  });

export const resendVerificationCode = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ email: z.string().trim().email() }).parse(input))
  .handler(async ({ data }) => {
    const { resendSignupCode } = await import("./email-code.server");
    await resendSignupCode(data.email);
    return { ok: true };
  });

export const confirmVerificationCode = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ email: z.string().trim().email(), code: z.string().length(6) }).parse(input))
  .handler(async ({ data }) => {
    const { confirmSignupCode } = await import("./email-code.server");
    await confirmSignupCode(data.email, data.code);
    return { ok: true };
  });

