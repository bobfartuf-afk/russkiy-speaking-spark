export const DEFAULT_PASSWORD_CHANGE_DELAY_DAYS = 3;
export const MIN_PASSWORD_CHANGE_DELAY_DAYS = 1;
export const MAX_PASSWORD_CHANGE_DELAY_DAYS = 30;

export function passwordApplyDate(confirmedAt: Date, delayDays: number): Date {
  return new Date(confirmedAt.getTime() + delayDays * 24 * 60 * 60 * 1000);
}

function toBase64(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function encryptionKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptPassword(value: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await encryptionKey(secret),
    new TextEncoder().encode(value),
  );
  return `${toBase64(iv)}.${toBase64(new Uint8Array(encrypted))}`;
}

export async function decryptPassword(value: string, secret: string): Promise<string> {
  const [ivPart, encryptedPart] = value.split(".");
  if (!ivPart || !encryptedPart) throw new Error("Invalid encrypted password");
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(ivPart) },
    await encryptionKey(secret),
    fromBase64(encryptedPart),
  );
  return new TextDecoder().decode(decrypted);
}

export async function hashSecurityCode(code: string, requestId: string, secret: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${requestId}:${code}:${secret}`),
  );
  return toBase64(new Uint8Array(digest));
}
