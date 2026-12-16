import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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
      { name: "description", content: "Подтверждение почты по письму для завершения регистрации в Ценнике." },
      { property: "og:title", content: "Подтверждение почты — Ценник" },
      { property: "og:description", content: "Завершите регистрацию по кнопке из письма." },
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
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes("error")) setExpired(true);
    const finish = () => {
      toast.success("Почта подтверждена. Заявка на доступ отправлена модератору.");
      void navigate({ to: "/" });
    };
    void supabase.auth.getSession().then(({ data }) => { if (data.session) finish(); });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) finish();
    });
    return () => listener.subscription.unsubscribe();
  }, [navigate]);

  const resend = async () => {
    if (!email.trim()) {
      toast.error("Укажите почту");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/verify` } });
    setBusy(false);
    if (error?.status === 429) toast.error("Письмо уже отправлено недавно. Подождите минуту и попробуйте снова.");
    else if (error) toast.error("Не удалось отправить письмо. Проверьте адрес почты.");
    else { setExpired(false); toast.success("Новое письмо отправлено"); }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-10">
      <Toaster />
      <div className="w-full space-y-5 rounded-xl border bg-card p-6 shadow-sm">
        <div><p className="font-mono text-xs uppercase tracking-widest text-primary">Регистрация</p><h1 className="mt-1 text-2xl font-extrabold">Подтвердите почту</h1><p className="mt-2 text-sm text-muted-foreground">Мы отправили письмо. Откройте его и нажмите кнопку «Verify Email» — вводить код не нужно. Если письма нет, проверьте папку «Спам».</p></div>
        {expired && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">Ссылка из письма устарела или уже использована. Отправьте письмо снова.</p>}
        <div className="space-y-1"><Label htmlFor="verify-email">Почта</Label><Input id="verify-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
        <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void resend()}>{busy ? "Отправляем…" : "Отправить письмо снова"}</Button>
        <Button asChild className="w-full"><Link to="/">Я подтвердил почту — на главную</Link></Button>
      </div>
    </main>
  );
}
