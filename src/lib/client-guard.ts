import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { appJwtExpiresAt } from "./jwt";
import { allowUserRequest, bypassRequestLimit } from "./request-limit";

const STORAGE_KEY = "app_jwt";
let installed = false;
let redirecting = false;

export function readAppJwt(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(STORAGE_KEY);
}

export function storeAppJwt(token: string, ttlMinutes: number): void {
  window.localStorage.setItem(STORAGE_KEY, token);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `app_jwt=${encodeURIComponent(token)}; Path=/; Max-Age=${Math.max(1, Math.trunc(ttlMinutes)) * 60}; SameSite=Lax${secure}`;
}

export function clearAppJwt(): void {
  window.localStorage.removeItem(STORAGE_KEY);
  document.cookie = "app_jwt=; Path=/; Max-Age=0; SameSite=Lax";
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function isSameOrigin(url: string): boolean {
  if (url.startsWith("/")) return true;
  try {
    return new URL(url, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}

function userBearer(headers: Headers): boolean {
  const authorization = headers.get("Authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  return token.split(".").length === 3;
}

function expireSession(): void {
  if (redirecting) return;
  redirecting = true;
  clearAppJwt();
  toast.error("Сессия истекла. Войдите снова.");
  void supabase.auth.signOut().finally(() => {
    if (window.location.pathname !== "/" || !window.location.search.includes("login=1")) {
      window.location.assign("/?login=1");
    } else {
      redirecting = false;
    }
  });
}

function rejectFastClick(): boolean {
  if (allowUserRequest()) return false;
  toast.error("Не нажимайте на сайте слишком быстро");
  return true;
}

export function installClientGuards(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const token = readAppJwt();
  const expiresAt = token ? appJwtExpiresAt(token) : null;
  if (token && (expiresAt === null || expiresAt <= Math.floor(Date.now() / 1000))) expireSession();

  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = requestUrl(input);
    const sameOrigin = isSameOrigin(url);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const appJwt = readAppJwt();
    if (sameOrigin && appJwt) headers.set("X-App-Jwt", appJwt);
    if (sameOrigin && !url.includes("/api/challenge") && rejectFastClick()) {
      return new Response(JSON.stringify({ message: "Не нажимайте на сайте слишком быстро" }), {
        status: 429,
        headers: { "content-type": "application/json; charset=utf-8" },
      });
    }
    const response = await original(input, { ...init, headers });
    if (response.status === 401 && (headers.has("X-App-Jwt") || userBearer(headers))) expireSession();
    return response;
  };

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("a, button, [role='button']") : null;
    if (!target || !rejectFastClick()) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
}

export { bypassRequestLimit };
