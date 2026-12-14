import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PointsCard } from "@/components/account/AccountSettings";
import { SecuritySettings } from "@/components/admin/SecuritySettings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_PRODUCT_DAILY_LIMIT } from "@/lib/catalog-rules";
import { DEFAULT_PASSWORD_CHANGE_DELAY_DAYS, MAX_PASSWORD_CHANGE_DELAY_DAYS, MIN_PASSWORD_CHANGE_DELAY_DAYS } from "@/lib/password-security";

export function SettingsManager() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["settings"], queryFn: async () => {
    const { data, error } = await supabase.from("app_settings").select("default_daily_product_limit, password_change_delay_days, email_sender_name, email_address, email_domain").eq("id", true).single();
    if (error) throw error;
    return data;
  } });
  const [limit, setLimit] = useState(String(DEFAULT_PRODUCT_DAILY_LIMIT));
  const [delay, setDelay] = useState(String(DEFAULT_PASSWORD_CHANGE_DELAY_DAYS));
  const [senderName, setSenderName] = useState("Ценник");
  const [emailAddress, setEmailAddress] = useState("");
  const [emailDomain, setEmailDomain] = useState("");
  useEffect(() => {
    if (!query.data) return;
    setLimit(query.data.default_daily_product_limit?.toString() ?? "");
    setDelay(query.data.password_change_delay_days.toString());
    setSenderName(query.data.email_sender_name);
    setEmailAddress(query.data.email_address ?? "");
    setEmailDomain(query.data.email_domain ?? "");
  }, [query.data]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = limit.trim() ? Number(limit) : null;
    const delayValue = Number(delay);
    if (value !== null && (!Number.isInteger(value) || value < 0)) { toast.error("Лимит должен быть целым числом не меньше нуля"); return; }
    if (!Number.isInteger(delayValue) || delayValue < MIN_PASSWORD_CHANGE_DELAY_DAYS || delayValue > MAX_PASSWORD_CHANGE_DELAY_DAYS) { toast.error(`Задержка: от ${MIN_PASSWORD_CHANGE_DELAY_DAYS} до ${MAX_PASSWORD_CHANGE_DELAY_DAYS} дней`); return; }
    if (!senderName.trim()) { toast.error("Укажите имя отправителя"); return; }
    const { error } = await supabase.from("app_settings").update({ default_daily_product_limit: value, password_change_delay_days: delayValue, email_sender_name: senderName.trim(), email_address: emailAddress.trim() || null, email_domain: emailDomain.trim().toLowerCase() || null, updated_at: new Date().toISOString() }).eq("id", true);
    if (error) toast.error("Не удалось сохранить настройки"); else { toast.success("Настройки сохранены"); await queryClient.invalidateQueries({ queryKey: ["settings"] }); }
  };
  return <section className="space-y-5"><div><h2 className="text-xl font-bold">Настройки</h2><p className="text-sm text-muted-foreground">Ваши баллы, правила пользователей, почта и защита администратора.</p></div><PointsCard /><form onSubmit={(event) => void save(event)} className="space-y-5 rounded-lg border bg-card p-4"><div className="space-y-1"><Label htmlFor="default-limit">Новых товаров на одну учётную запись в день</Label><Input id="default-limit" type="number" min="0" value={limit} placeholder={String(DEFAULT_PRODUCT_DAILY_LIMIT)} onChange={(event) => setLimit(event.target.value)} /><p className="text-xs text-muted-foreground">Пустое поле снимает ограничение; 0 запретит добавлять новые товары.</p></div><div className="space-y-1"><Label htmlFor="password-delay">Задержка смены пароля после подтверждения, дней</Label><Input id="password-delay" type="number" min={MIN_PASSWORD_CHANGE_DELAY_DAYS} max={MAX_PASSWORD_CHANGE_DELAY_DAYS} required value={delay} onChange={(event) => setDelay(event.target.value)} /><p className="text-xs text-muted-foreground">Сейчас новые запросы используют этот срок. Уже подтверждённый запрос сохраняет свой срок.</p></div><div className="space-y-3 border-t pt-4"><div><h3 className="font-bold">Почтовые реквизиты</h3><p className="text-xs text-muted-foreground">Заполните адрес и домен для будущей отправки от вашего имени. До подтверждения домена коды приходят владельцу проекта как уведомления Lovable.</p></div><div className="space-y-1"><Label htmlFor="email-sender-name">Имя отправителя</Label><Input id="email-sender-name" required maxLength={80} value={senderName} onChange={(event) => setSenderName(event.target.value)} /></div><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor="email-address">Почтовый адрес</Label><Input id="email-address" type="email" placeholder="admin@example.com" value={emailAddress} onChange={(event) => setEmailAddress(event.target.value)} /></div><div className="space-y-1"><Label htmlFor="email-domain">Домен отправителя</Label><Input id="email-domain" placeholder="example.com" value={emailDomain} onChange={(event) => setEmailDomain(event.target.value)} /></div></div><p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">Поля сохраняют реквизиты, но не подтверждают чужой домен автоматически. Пароли и секреты почтового сервиса здесь не хранятся.</p></div><Button>Сохранить настройки</Button></form><SecuritySettings /></section>;
}
