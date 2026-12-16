import { getRequest, setResponseStatus } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEFAULT_POW_DIFFICULTY_BITS, DEFAULT_POW_PREFIX, DEFAULT_POW_SALT_TTL_SECONDS, prefixForBits, verifyPow, type PowSolution } from "./pow";

export async function issuePowChallenge(): Promise<{ salt: string; prefix: string; bits: number }> {
  const { data: settings } = await supabaseAdmin.from("app_settings")
    .select("pow_difficulty_bits, pow_salt_ttl_seconds").eq("id", true).maybeSingle();
  const bits = settings?.pow_difficulty_bits ?? DEFAULT_POW_DIFFICULTY_BITS;
  const ttlSeconds = settings?.pow_salt_ttl_seconds ?? DEFAULT_POW_SALT_TTL_SECONDS;
  const prefix = bits === DEFAULT_POW_DIFFICULTY_BITS ? DEFAULT_POW_PREFIX : prefixForBits(bits);
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  await supabaseAdmin.from("pow_challenges").delete().lt("expires_at", new Date().toISOString());
  const { error } = await supabaseAdmin.from("pow_challenges").insert({
    salt,
    difficulty_bits: bits,
    expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
  });
  if (error) throw new Error("Не удалось начать проверку безопасности. Обновите страницу и попробуйте ещё раз.");
  return { salt, prefix, bits };
}

function forbid(message: string): never {
  setResponseStatus(403);
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = 403;
  throw error;
}

export function readPowHeaders(): PowSolution {
  const request = getRequest();
  const salt = request?.headers.get("x-pow-salt") ?? "";
  const nonce = Number(request?.headers.get("x-pow-nonce"));
  if (!/^[0-9a-f]{32}$/.test(salt) || !Number.isSafeInteger(nonce) || nonce < 0) {
    forbid("Проверка безопасности не пройдена. Обновите страницу и нажмите кнопку ещё раз.");
  }
  return { salt, nonce };
}

/** Соль удаляется при первой же проверке, поэтому повторно отправить то же решение нельзя. */
export async function consumePow(solution?: PowSolution): Promise<void> {
  const { salt, nonce } = solution ?? readPowHeaders();
  const { data } = await supabaseAdmin.from("pow_challenges").delete().eq("salt", salt)
    .select("difficulty_bits, expires_at").maybeSingle();
  if (!data || new Date(data.expires_at).getTime() <= Date.now()) {
    forbid("Проверка безопасности устарела. Нажмите кнопку ещё раз.");
  }
  if (!(await verifyPow(salt, nonce, data.difficulty_bits))) {
    forbid("Проверка безопасности не пройдена. Нажмите кнопку ещё раз.");
  }
}
