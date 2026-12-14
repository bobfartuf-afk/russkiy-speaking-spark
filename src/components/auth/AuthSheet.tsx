import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Circle, RefreshCw, Square, Star, Triangle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { createCaptchaChallenge, registerAccount, signInWithRoot } from "@/lib/auth.functions";

type Shape = "circle" | "triangle" | "square" | "star";

function CaptchaPicture({ shape, rotation, large = false }: { shape: Shape; rotation: number; large?: boolean }) {
  const className = `${large ? "size-14" : "size-9"} text-primary transition-transform`;
  const style = { transform: `rotate(${rotation}deg)` };
  if (shape === "triangle") return <Triangle className={className} style={style} strokeWidth={1.6} />;
  if (shape === "square") return <Square className={className} style={style} strokeWidth={1.6} />;
  if (shape === "star") return <Star className={className} style={style} strokeWidth={1.6} />;
  return <Circle className={className} style={style} strokeWidth={1.6} />;
}

export function AuthSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [nickname, setNickname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordAgain, setPasswordAgain] = useState("");
  const [answerId, setAnswerId] = useState("");
  const [busy, setBusy] = useState(false);

  const captchaQuery = useQuery({
    queryKey: ["captcha"],
    queryFn: () => createCaptchaChallenge(),
    enabled: open && mode === "register",
    staleTime: 0,
    gcTime: 0,
  });

  const refreshCaptcha = async () => {
    setAnswerId("");
    await queryClient.invalidateQueries({ queryKey: ["captcha"] });
    await captchaQuery.refetch();
  };

  const openVerification = async () => {
    onClose();
    await navigate({ to: "/verify", search: { email: email.trim() } });
  };

  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    let failed = false;
    if (email.trim().toLowerCase() === "root") {
      try {
        const session = await signInWithRoot({ data: { login: "root", password } });
        const { error } = await supabase.auth.setSession({ access_token: session.accessToken, refresh_token: session.refreshToken });
        failed = !!error;
      } catch {
        failed = true;
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error?.code === "email_not_confirmed") {
        setBusy(false);
        toast.info("Сначала подтвердите почту кодом из письма");
        await openVerification();
        return;
      }
      failed = !!error;
    }
    setBusy(false);
    if (failed) {
      toast.error("Неверная почта, логин или пароль");
      return;
    }
    await queryClient.invalidateQueries();
    toast.success("Вы вошли");
    onClose();
  };

  const register = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== passwordAgain) {
      toast.error("Пароли не совпадают");
      return;
    }
    if (!answerId) {
      toast.error("Совместите картинки в капче");
      return;
    }
    const challenge = captchaQuery.data;
    if (!challenge) return;
    setBusy(true);
    try {
      await registerAccount({
        data: { nickname, email, password, passwordAgain, challengeId: challenge.id, answerId },
      });
      toast.success("Код подтверждения отправлен на почту");
      await openVerification();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось зарегистрироваться");
      await refreshCaptcha();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(value) => !value && onClose()}>
      <SheetContent side="bottom" className="max-h-[94vh] overflow-y-auto rounded-t-2xl">
        <SheetHeader><SheetTitle>{mode === "signin" ? "Вход в Ценник" : "Регистрация"}</SheetTitle></SheetHeader>
        {mode === "signin" ? (
          <form onSubmit={(event) => void signIn(event)} className="space-y-4 p-4">
            <div className="space-y-1"><Label htmlFor="signin-email">Почта или логин</Label><Input id="signin-email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com или root" /></div>
            <div className="space-y-1"><Label htmlFor="signin-password">Пароль</Label><Input id="signin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
            <Button className="w-full" disabled={busy}>{busy ? "Входим…" : "Войти"}</Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => setMode("register")}>Создать учётную запись</Button>
          </form>
        ) : (
          <form onSubmit={(event) => void register(event)} className="space-y-4 p-4">
            <div className="space-y-1"><Label htmlFor="register-nickname">Ник</Label><Input id="register-nickname" autoComplete="username" minLength={3} maxLength={24} required value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder="Например, price_hunter" /></div>
            <div className="space-y-1"><Label htmlFor="register-email">Почта</Label><Input id="register-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
            <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor="register-password">Пароль</Label><Input id="register-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></div><div className="space-y-1"><Label htmlFor="register-password-again">Пароль ещё раз</Label><Input id="register-password-again" type="password" autoComplete="new-password" minLength={8} required value={passwordAgain} onChange={(event) => setPasswordAgain(event.target.value)} /></div></div>
            <section className="rounded-lg border bg-muted/40 p-3" aria-label="Капча: совместите картинки">
              <div className="mb-3 flex items-center justify-between gap-3"><div><p className="text-sm font-semibold">Совместите картинки</p><p className="text-xs text-muted-foreground">Выберите фигуру с тем же поворотом</p></div><Button type="button" variant="ghost" size="icon" aria-label="Обновить капчу" onClick={() => void refreshCaptcha()}><RefreshCw className="size-4" /></Button></div>
              {captchaQuery.data ? <><div className="mb-3 flex justify-center rounded-md bg-card py-3"><CaptchaPicture {...captchaQuery.data.target} large /></div><div className="grid grid-cols-4 gap-2">{captchaQuery.data.options.map((option) => <button key={option.id} type="button" aria-label={`Вариант: ${option.shape}, поворот ${option.rotation}`} aria-pressed={answerId === option.id} onClick={() => setAnswerId(option.id)} className={`flex aspect-square items-center justify-center rounded-md border-2 bg-card ${answerId === option.id ? "border-primary" : "border-transparent"}`}><CaptchaPicture {...option} /></button>)}</div></> : <p className="py-6 text-center text-sm text-muted-foreground">Загружаем картинки…</p>}
            </section>
            <Button className="w-full" disabled={busy || !captchaQuery.data || !answerId}>{busy ? "Создаём…" : "Зарегистрироваться"}</Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => setMode("signin")}>У меня уже есть аккаунт</Button>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
