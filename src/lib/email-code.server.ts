import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hashSecurityCode } from "./password-security";
import { randomSixDigitCode } from "./verification-code";

const CODE_TTL_MS = 15 * 60 * 1000;

type OtpMetadata = {
  email_otp_hash?: string;
  email_otp_expires?: string;
  email_otp_attempts?: number;
  email_otp_sent_at?: string;
};

async function findAuthUser(email: string): Promise<User | null> {
  const normalized = email.trim().toLowerCase();
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("Не удалось проверить почту. Повторите отправку кода.");
    const found = data.users.find((user) => user.email?.toLowerCase() === normalized);
    if (found) return found;
    if (data.users.length < 1000) return null;
  }
  return null;
}

async function deliverCode(email: string, code: string, userId: string): Promise<void> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("Не удалось отправить письмо: сервер почты не настроен. Сообщите администратору.");
  const { data: settings } = await supabaseAdmin.from("app_settings")
    .select("email_sender_name, email_address, email_domain").eq("id", true).maybeSingle();
  const domain = settings?.email_domain?.trim().toLowerCase() ?? "";
  const address = settings?.email_address?.trim() ?? "";
  const name = settings?.email_sender_name?.trim() || "Ценник";
  const from = domain && address.endsWith(`@${domain}`) ? { name, address } : undefined;
  const text = `Код подтверждения почты: ${code}\n\nВведите эти 6 цифр на странице подтверждения. Код действует 15 минут. Если вы не регистрировались, проигнорируйте письмо.`;
  const html = `<p>Код подтверждения почты: <strong style="font-size:24px;letter-spacing:4px">${code}</strong></p><p>Введите эти 6 цифр на странице подтверждения. Код действует 15 минут.</p>`;
  const { sendLovableEmail } = await import("@lovable.dev/email-js");
  try {
    const result = await sendLovableEmail({
      to: email,
      ...(from ? { from, sender_domain: domain } : {}),
      subject: `${name}: код подтверждения почты`,
      html,
      text,
      purpose: "transactional",
      essential: true,
      idempotency_key: `signup-code-${userId}-${code}`,
    }, { apiKey });
    if (!result.success) throw new Error(result.message_id || "email was not accepted");
  } catch (error) {
    console.error("signup code email failed", error instanceof Error ? error.message : "unknown");
    throw new Error("Не удалось отправить письмо с кодом. Проверьте адрес почты и повторите отправку.");
  }
}

export async function sendSignupCode(user: User): Promise<void> {
  const email = user.email?.trim().toLowerCase();
  if (!email) throw new Error("У учётной записи нет почты, отправить код нельзя.");
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Серверная защита временно недоступна");
  const metadata = (user.user_metadata ?? {}) as OtpMetadata;
  const sentAt = metadata.email_otp_sent_at ? new Date(metadata.email_otp_sent_at).getTime() : 0;
  if (sentAt && Date.now() - sentAt < 60_000) {
    throw new Error("Письмо уже отправлено. Подождите минуту и запросите код снова.");
  }
  const code = randomSixDigitCode();
  const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
    user_metadata: {
      ...user.user_metadata,
      email_otp_hash: await hashSecurityCode(code, user.id, secret),
      email_otp_expires: new Date(Date.now() + CODE_TTL_MS).toISOString(),
      email_otp_attempts: 0,
      email_otp_sent_at: new Date().toISOString(),
    },
  });
  if (error) throw new Error("Не удалось подготовить код подтверждения. Повторите отправку.");
  await deliverCode(email, code, user.id);
}

export async function resendSignupCode(email: string): Promise<void> {
  const user = await findAuthUser(email);
  if (!user) throw new Error("Учётная запись с такой почтой не найдена");
  if (user.email_confirmed_at) throw new Error("Почта уже подтверждена. Войдите с этим адресом.");
  await sendSignupCode(user);
}

export async function confirmSignupCode(email: string, code: string): Promise<void> {
  const user = await findAuthUser(email);
  if (!user) throw new Error("Учётная запись с такой почтой не найдена");
  if (user.email_confirmed_at) return;
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Серверная защита временно недоступна");
  const metadata = (user.user_metadata ?? {}) as OtpMetadata;
  const expires = metadata.email_otp_expires ? new Date(metadata.email_otp_expires).getTime() : 0;
  if (!metadata.email_otp_hash || expires <= Date.now() || (metadata.email_otp_attempts ?? 0) >= 5) {
    throw new Error("Код из письма устарел. Отправьте письмо снова.");
  }
  if (metadata.email_otp_hash !== await hashSecurityCode(code, user.id, secret)) {
    await supabaseAdmin.auth.admin.updateUserById(user.id, {
      user_metadata: { ...user.user_metadata, email_otp_attempts: (metadata.email_otp_attempts ?? 0) + 1 },
    });
    throw new Error("Неверный код из письма");
  }
  const nextMetadata = { ...user.user_metadata } as Record<string, unknown>;
  delete nextMetadata["email_otp_hash"];
  delete nextMetadata["email_otp_expires"];
  delete nextMetadata["email_otp_attempts"];
  delete nextMetadata["email_otp_sent_at"];
  const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
    email_confirm: true,
    user_metadata: nextMetadata,
  });
  if (error) throw new Error("Не удалось подтвердить почту. Отправьте код ещё раз.");
}
