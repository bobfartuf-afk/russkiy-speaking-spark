import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { confirmPasswordChange, getPasswordChangeStatus, requestPasswordChange } from "@/lib/password.functions";

export function SecuritySettings() {
  const statusQuery = useQuery({ queryKey: ["password-change-status"], queryFn: () => getPasswordChangeStatus() });
  const [password, setPassword] = useState("");
  const [passwordAgain, setPasswordAgain] = useState("");
  const [requestId, setRequestId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (statusQuery.data?.id && !statusQuery.data.confirmed_at) setRequestId(statusQuery.data.id); }, [statusQuery.data]);
  const request = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await requestPasswordChange({ data: { password, passwordAgain } });
      setRequestId(result.id);
      setPassword(""); setPasswordAgain("");
      toast.success("Код отправлен владельцу проекта на адрес входа в Lovable");
      await statusQuery.refetch();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Не удалось отправить код"); }
    finally { setBusy(false); }
  };
  const confirm = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await confirmPasswordChange({ data: { id: requestId, code } });
      setCode("");
      toast.success(`Пароль будет изменён ${new Date(result.applyAfter).toLocaleString("ru-RU")}`);
      await statusQuery.refetch();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Не удалось подтвердить код"); }
    finally { setBusy(false); }
  };
  const status = statusQuery.data;
  return <section className="space-y-4 rounded-lg border bg-card p-4"><div><h3 className="font-bold">Смена пароля root</h3><p className="text-sm text-muted-foreground">После шестизначного кода из письма пароль меняется только по истечении защитной задержки. Проверка ожидающих запросов выполняется каждый час.</p></div>{status?.confirmed_at && status.apply_after ? <p className="rounded-md bg-muted p-3 text-sm">Новый пароль будет применён <strong>{new Date(status.apply_after).toLocaleString("ru-RU")}</strong>.</p> : <><form onSubmit={(event) => void request(event)} className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor="root-new-password">Новый пароль</Label><Input id="root-new-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} /></div><div className="space-y-1"><Label htmlFor="root-new-password-again">Новый пароль ещё раз</Label><Input id="root-new-password-again" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={passwordAgain} onChange={(event) => setPasswordAgain(event.target.value)} /></div><Button className="sm:col-span-2" disabled={busy}>Получить код подтверждения</Button></form>{requestId && <form onSubmit={(event) => void confirm(event)} className="flex flex-col gap-2 border-t pt-3 sm:flex-row"><Input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required placeholder="Код из 6 цифр" aria-label="Код подтверждения смены пароля" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} /><Button disabled={busy || code.length !== 6}>Подтвердить</Button></form>}</>}</section>;
}
