import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { encryptPassword, hashSecurityCode, passwordApplyDate } from "./password-security";

const passwordSchema = z.string().min(8, "Пароль должен быть не короче 8 символов").max(72);

async function requireAdministrator(supabase: {
  rpc: (fn: "has_role", args: { _user_id: string; _role: "admin" }) => PromiseLike<{ data: boolean | null }>;
}, userId: string) {
  const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!isAdmin) throw new Error("Эта операция доступна только администратору");
}

export const requestPasswordChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ password: passwordSchema, passwordAgain: z.string() })
    .refine((value) => value.password === value.passwordAgain, { message: "Пароли не совпадают" }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdministrator(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: latest } = await supabaseAdmin.from("password_change_requests")
      .select("id, created_at, confirmed_at, applied_at").eq("user_id", context.userId)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (latest?.confirmed_at && !latest.applied_at) throw new Error("Смена пароля уже подтверждена и ожидает применения");
    if (latest && Date.now() - new Date(latest.created_at).getTime() < 60_000) {
      throw new Error("Новый код можно запросить через минуту");
    }

    const { data: settings } = await supabaseAdmin.from("app_settings")
      .select("password_change_delay_days, email_sender_name").eq("id", true).single();
    const id = crypto.randomUUID();
    const codeValues = new Uint32Array(1);
    crypto.getRandomValues(codeValues);
    const code = String((codeValues[0] ?? 0) % 1_000_000).padStart(6, "0");
    const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!secret || !apiKey) throw new Error("Серверная защита временно недоступна");
    const { error } = await supabaseAdmin.from("password_change_requests").insert({
      id,
      user_id: context.userId,
      password_ciphertext: await encryptPassword(data.password, secret),
      code_hash: await hashSecurityCode(code, id, secret),
      delay_days: settings?.password_change_delay_days ?? 3,
      expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
    });
    if (error) throw new Error("Не удалось подготовить смену пароля");

    const { notifyOwner } = await import("@lovable.dev/email-js");
    const result = await notifyOwner({
      subject: `${settings?.email_sender_name ?? "Ценник"}: код смены пароля`,
      text: `Код подтверждения смены пароля: ${code}\n\nКод действует 15 минут. После подтверждения новый пароль применится через ${settings?.password_change_delay_days ?? 3} дн. Если вы не запрашивали смену, не сообщайте код никому.`,
    }, { apiKey, idempotencyKey: `password-change-${id}` });
    if (!result.sent) throw new Error("Письмо с кодом не отправлено. Попробуйте позже.");
    return { id };
  });

export const confirmPasswordChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdministrator(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: request } = await supabaseAdmin.from("password_change_requests")
      .select("id, user_id, code_hash, attempts, delay_days, expires_at, confirmed_at, applied_at")
      .eq("id", data.id).eq("user_id", context.userId).maybeSingle();
    if (!request || request.applied_at || request.confirmed_at || request.attempts >= 5 || new Date(request.expires_at).getTime() <= Date.now()) {
      throw new Error("Запрос устарел. Запросите новый код.");
    }
    const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    if (!secret) throw new Error("Серверная защита временно недоступна");
    if (request.code_hash !== await hashSecurityCode(data.code, request.id, secret)) {
      await supabaseAdmin.from("password_change_requests").update({ attempts: request.attempts + 1 }).eq("id", request.id);
      throw new Error("Неверный шестизначный код");
    }
    const confirmedAt = new Date();
    const applyAfter = passwordApplyDate(confirmedAt, request.delay_days);
    const { error } = await supabaseAdmin.from("password_change_requests")
      .update({ confirmed_at: confirmedAt.toISOString(), apply_after: applyAfter.toISOString() })
      .eq("id", request.id).is("confirmed_at", null);
    if (error) throw new Error("Не удалось подтвердить смену пароля");
    return { applyAfter: applyAfter.toISOString() };
  });

export const getPasswordChangeStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdministrator(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("password_change_requests")
      .select("id, created_at, confirmed_at, apply_after, delay_days")
      .eq("user_id", context.userId).is("applied_at", null)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    return data ?? null;
  });
