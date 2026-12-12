import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/verify")({
  validateSearch: (search) => ({ email: typeof search["email"] === "string" ? search["email"] : "" }),
  head: () => ({
    meta: [
      { title: "Подтверждение почты — Ценник" },
      { name: "description", content: "Ввод шестизначного кода для подтверждения регистрации в Ценнике." },
      { property: "og:title", content: "Подтверждение почты — Ценник" },
      { property: "og:description", content: "Завершите регистрацию кодом из письма." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VerifyPage,
});

function VerifyPage() {
  const { email: initialEmail } = Route.useSearch();
  const navigate = useNavigate();
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      toast.error("Введите ровно шесть цифр");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: "signup" });
    setBusy(false);
    if (error) {
      toast.error("Код не подошёл или устарел. Запросите новый.");
      return;
    }
    toast.success("Почта подтверждена. Заявка на доступ отправлена модератору.");
    await navigate({ to: "/" });
  };

  const resend = async () => {
    if (!email.trim()) {
      toast.error("Укажите почту");
      return;
    }
    const { error } = await supabase.auth.resend({ type: "signup", email: email.trim() });
    if (error) toast.error("Не удалось отправить код. Попробуйте позже.");
    else toast.success("Новый код отправлен");
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-10">
      <Toaster />
      <form onSubmit={(event) => void verify(event)} className="w-full space-y-5 rounded-xl border bg-card p-6 shadow-sm">
        <div><p className="font-mono text-xs uppercase tracking-widest text-primary">Регистрация</p><h1 className="mt-1 text-2xl font-extrabold">Подтвердите почту</h1><p className="mt-2 text-sm text-muted-foreground">Введите код из шести цифр, который пришёл в письме.</p></div>
        <div className="space-y-1"><Label htmlFor="verify-email">Почта</Label><Input id="verify-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="page-code">Шестизначный код</Label><Input id="page-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} className="text-center font-mono text-2xl tracking-[0.5em]" placeholder="000000" /></div>
        <Button className="w-full" disabled={busy || code.length !== 6}>{busy ? "Проверяем…" : "Подтвердить и войти"}</Button>
        <Button type="button" variant="outline" className="w-full" onClick={() => void resend()}>Отправить код снова</Button>
      </form>
    </main>
  );
}
