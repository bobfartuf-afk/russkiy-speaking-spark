import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEFAULT_JWT_TTL_MINUTES, MAX_JWT_TTL_MINUTES, MIN_JWT_TTL_MINUTES, signAppJwt } from "./jwt";

export async function jwtTtlMinutes(): Promise<number> {
  const { data, error } = await supabaseAdmin.from("app_settings").select("jwt_ttl_minutes").eq("id", true).maybeSingle();
  if (error || !data) return DEFAULT_JWT_TTL_MINUTES;
  const minutes = data.jwt_ttl_minutes;
  if (!Number.isInteger(minutes) || minutes < MIN_JWT_TTL_MINUTES || minutes > MAX_JWT_TTL_MINUTES) return DEFAULT_JWT_TTL_MINUTES;
  return minutes;
}

export async function issueAppJwt(userId: string): Promise<{ token: string; expiresInMinutes: number }> {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Серверная защита временно недоступна");
  const expiresInMinutes = await jwtTtlMinutes();
  const token = await signAppJwt(userId, expiresInMinutes, secret);
  return { token, expiresInMinutes };
}
