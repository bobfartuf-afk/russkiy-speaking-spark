import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const nicknameSchema = z
  .string()
  .trim()
  .min(3, "Ник должен быть не короче 3 символов")
  .max(24, "Ник должен быть не длиннее 24 символов")
  .regex(/^[a-zA-Z0-9а-яА-ЯёЁ_-]+$/, "В нике допустимы буквы, цифры, дефис и подчёркивание");

const registrationSchema = z
  .object({
    nickname: nicknameSchema,
    email: z.string().trim().email("Введите корректную почту").max(255),
    password: z.string().min(8, "Пароль должен быть не короче 8 символов").max(72),
    passwordAgain: z.string(),
    challengeId: z.string().uuid(),
    answerId: z.string().uuid(),
  })
  .refine((value) => value.password === value.passwordAgain, {
    message: "Пароли не совпадают",
    path: ["passwordAgain"],
  });

type CaptchaShape = "circle" | "triangle" | "square" | "star";
type CaptchaOption = { id: string; shape: CaptchaShape; rotation: number };

export const createCaptchaChallenge = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const shapes: CaptchaShape[] = ["circle", "triangle", "square", "star"];
  const rotations = [0, 90, 180, 270];
  const random = (max: number) => {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return (values[0] ?? 0) % max;
  };
  const target = {
    shape: shapes[random(shapes.length)] ?? "circle",
    rotation: rotations[random(rotations.length)] ?? 0,
  };
  const correct: CaptchaOption = { id: crypto.randomUUID(), ...target };
  const options: CaptchaOption[] = [correct];
  const used = new Set([`${target.shape}:${target.rotation}`]);
  while (options.length < 4) {
    const shape = shapes[random(shapes.length)] ?? "square";
    const rotation = rotations[random(rotations.length)] ?? 0;
    const key = `${shape}:${rotation}`;
    if (used.has(key)) continue;
    used.add(key);
    options.push({ id: crypto.randomUUID(), shape, rotation });
  }
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = random(i + 1);
    [options[i], options[j]] = [options[j]!, options[i]!];
  }

  await supabaseAdmin.from("captcha_challenges").delete().lt("expires_at", new Date().toISOString());
  const challengeId = crypto.randomUUID();
  const { error } = await supabaseAdmin.from("captcha_challenges").insert({
    id: challengeId,
    answer_id: correct.id,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  if (error) throw new Error("Не удалось создать капчу");
  return { id: challengeId, target, options };
});

export const registerAccount = createServerFn({ method: "POST" })
  .inputValidator((input) => registrationSchema.parse(input))
  .handler(async ({ data }) => {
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
      throw new Error("Картинки не совпали. Выберите такую же фигуру, как в образце.");
    }

    const { data: nicknameTaken } = await supabaseAdmin
      .from("profiles")
      .select("user_id")
      .ilike("nickname", data.nickname)
      .maybeSingle();
    if (nicknameTaken) throw new Error("Этот ник уже занят");

    const { data: consumed } = await supabaseAdmin
      .from("captcha_challenges")
      .update({ used_at: new Date().toISOString() })
      .eq("id", challenge.id)
      .is("used_at", null)
      .select("id")
      .maybeSingle();
    if (!consumed) throw new Error("Капча уже использована. Обновите картинки.");

    const { error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: data.password,
      email_confirm: false,
      user_metadata: { nickname: data.nickname },
    });
    if (createError) {
      await supabaseAdmin.from("captcha_challenges").update({ used_at: null }).eq("id", challenge.id);
      if (createError.message.toLowerCase().includes("already")) {
        throw new Error("Пользователь с такой почтой уже зарегистрирован");
      }
      throw new Error("Не удалось создать учётную запись. Попробуйте позже.");
    }

    const { error: emailError } = await supabaseAdmin.auth.resend({ type: "signup", email });
    if (emailError) {
      throw new Error("Учётная запись создана, но письмо не отправлено. Нажмите «Отправить код снова».");
    }
    return { ok: true, email };
  });

export const signInWithRoot = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ login: z.literal("root"), password: z.string().min(1).max(72) }).parse(input))
  .handler(async ({ data }) => {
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
