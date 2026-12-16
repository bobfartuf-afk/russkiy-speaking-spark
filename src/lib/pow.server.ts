import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEFAULT_POW_DIFFICULTY_BITS, DEFAULT_POW_SALT_TTL_SECONDS, verifyPow, type PowSolution } from "./pow";

export async function issuePowChallenge(): Promise<{ salt: string; bits: number }> {
  const { data: settings } = await supabaseAdmin.from("app_settings")
    .select("pow_difficulty_bits, pow_salt_ttl_seconds").eq("id", true).maybeSingle();
  const bits = settings?.pow_difficulty_bits ?? DEFAULT_POW_DIFFICULTY_BITS;
  const ttlSeconds = settings?.pow_salt_ttl_seconds ?? DEFAULT_POW_SALT_TTL_SECONDS;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  await supabaseAdmin.from("pow_challenges").delete().lt("expires_at", new Date().toISOString());
  const { error } = await supabaseAdmin.from("pow_challenges").insert({
    salt,
    difficulty_bits: bits,
    expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
  });
  if (error) throw new Error("Не удалось начать проверку безопасности. Попробуйте ещё раз.");
  return { salt, bits };
}

/** Соль удаляется при первой же проверке, поэтому повторно отправить то же решение нельзя. */
export async function consumePow({ salt, nonce }: PowSolution): Promise<void> {
  const { data } = await supabaseAdmin.from("pow_challenges").delete().eq("salt", salt)
    .select("difficulty_bits, expires_at").maybeSingle();
  if (!data || new Date(data.expires_at).getTime() <= Date.now()) {
    throw new Error("Проверка безопасности устарела. Нажмите кнопку ещё раз.");
  }
  if (!(await verifyPow(salt, nonce, data.difficulty_bits))) {
    throw new Error("Проверка безопасности не пройдена. Нажмите кнопку ещё раз.");
  }
}
