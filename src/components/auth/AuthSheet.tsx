import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { passwordHint, readableError } from "@/lib/auth-errors";
import { createCaptchaChallenge, getPowChallenge, passLoginCheck, registerAccount, signInWithRoot } from "@/lib/auth.functions";
import { captchaPath } from "@/lib/captcha-shape";
import type { PowSolution } from "@/lib/pow";
import { solvePow } from "@/lib/pow-client";

function CaptchaPicture({ radii, rotation, large = false }: { radii: number[]; rotation: number; large?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={`${large ? "size-16" : "size-12"} text-primary`} style={{ transform: `rotate(${rotation}deg)` }}>
      <path d={captchaPath(radii)} fill="currentColor" />
      <circle cx="50" cy="20" r="5" className="fill-card" />
    </svg>
  );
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
  const [checking, setChecking] = useState(false);
  const passwordProblem = passwordHint(password);

  const passSecurityCheck = async (): Promise<PowSolution> => {
    setChecking(true);
    try {
      const challenge = await getPowChallenge();
      return { salt: challenge.salt, nonce: await solvePow(challenge.salt, challenge.bits) };
    } finally {
      setChecking(false);
    }
  };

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
    let failure = "";
    try {
      const pow = await passSecurityCheck();
      if (email.trim().toLowerCase() === "root") {
        const session = await signInWithRoot({ data: { login: "root", password, pow } });
        const { error } = await supabase.auth.setSession({ access_token: session.accessToken, refresh_token: session.refreshToken });
        if (error) failure = "Неверная почта, логин или пароль";
      } else {
        await passLoginCheck({ data: { pow } });
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error?.code === "email_not_confirmed") {
          setBusy(false);
          toast.info("Сначала подтвердите почту по кнопке из письма");
          await openVerification();
          return;
        }
        if (error?.status === 429) failure = "Не нажимайте на сайте слишком быстро. Подождите минуту и попробуйте снова.";
        else if (error) failure = "Неверная почта, логин или пароль";
      }
    } catch (error) {
      failure = readableError(error, "Неверная почта, логин или пароль");
    }
    setBusy(false);
    if (failure) {
      toast.error(failure);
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
    if (passwordProblem) {
      toast.error(passwordProblem);
      return;
    }
    const challenge = captchaQuery.data;
    if (!challenge) return;
    setBusy(true);
    try {
      const pow = await passSecurityCheck();
      await registerAccount({
        data: { nickname, email, password, passwordAgain, challengeId: challenge.id, answerId, pow },
      });
      toast.success("Письмо для подтверждения отправлено на почту");
      await openVerification();
    } catch (error) {
      toast.error(readableError(error, "Не удалось зарегистрироваться. Проверьте поля и попробуйте ещё раз."));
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
            <Button className="w-full" disabled={busy}>{checking ? "Проверка безопасности…" : busy ? "Входим…" : "Войти"}</Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => setMode("register")}>Создать учётную запись</Button>
          </form>
        ) : (
          <form onSubmit={(event) => void register(event)} className="space-y-4 p-4">
            <div className="space-y-1"><Label htmlFor="register-nickname">Ник</Label><Input id="register-nickname" autoComplete="username" minLength={3} maxLength={24} required value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder="Например, price_hunter" /></div>
            <div className="space-y-1"><Label htmlFor="register-email">Почта</Label><Input id="register-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>
            <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor="register-password">Пароль</Label><Input id="register-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></div><div className="space-y-1"><Label htmlFor="register-password-again">Пароль ещё раз</Label><Input id="register-password-again" type="password" autoComplete="new-password" minLength={8} required value={passwordAgain} onChange={(event) => setPasswordAgain(event.target.value)} /></div></div>
            {passwordProblem && <p role="alert" className="text-xs text-destructive">{passwordProblem}</p>}
            <section className="rounded-lg border bg-muted/40 p-3" aria-label="Капча: совместите картинки">
              <div className="mb-3 flex items-center justify-between gap-3"><div><p className="text-sm font-semibold">Совместите картинки</p><p className="text-xs text-muted-foreground">Выберите фигуру, повёрнутую так же, как образец</p></div><Button type="button" variant="ghost" size="icon" aria-label="Обновить капчу" onClick={() => void refreshCaptcha()}><RefreshCw className="size-4" /></Button></div>
              {captchaQuery.data ? <><div className="mb-3 flex justify-center rounded-md bg-card py-3"><CaptchaPicture radii={captchaQuery.data.radii} rotation={captchaQuery.data.target.rotation} large /></div><div className="grid grid-cols-4 gap-2">{captchaQuery.data.options.map((option, index) => <button key={option.id} type="button" aria-label={`Вариант ${index + 1}`} aria-pressed={answerId === option.id} onClick={() => setAnswerId(option.id)} className={`flex aspect-square items-center justify-center rounded-md border-2 bg-card ${answerId === option.id ? "border-primary" : "border-transparent"}`}><CaptchaPicture radii={captchaQuery.data.radii} rotation={option.rotation} /></button>)}</div></> : <p className="py-6 text-center text-sm text-muted-foreground">Загружаем картинки…</p>}
            </section>
            <Button className="w-full" disabled={busy || !captchaQuery.data || !answerId}>{checking ? "Проверка безопасности…" : busy ? "Создаём…" : "Зарегистрироваться"}</Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => setMode("signin")}>У меня уже есть аккаунт</Button>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
