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
import { DEFAULT_CAPTCHA_TTL_MINUTES, DEFAULT_POW_DIFFICULTY_BITS, DEFAULT_POW_SALT_TTL_SECONDS, MAX_CAPTCHA_TTL_MINUTES, MAX_POW_DIFFICULTY_BITS, MAX_POW_SALT_TTL_SECONDS, MIN_CAPTCHA_TTL_MINUTES, MIN_POW_DIFFICULTY_BITS, MIN_POW_SALT_TTL_SECONDS } from "@/lib/pow";
import { DEFAULT_PASSWORD_CHANGE_DELAY_DAYS, MAX_PASSWORD_CHANGE_DELAY_DAYS, MIN_PASSWORD_CHANGE_DELAY_DAYS } from "@/lib/password-security";
import { DEFAULT_JWT_TTL_MINUTES, MAX_JWT_TTL_MINUTES, MIN_JWT_TTL_MINUTES } from "@/lib/jwt";

export function SettingsManager() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["settings"], queryFn: async () => {
    const { data, error } = await supabase.from("app_settings").select("default_daily_product_limit, password_change_delay_days, email_sender_name, email_address, email_domain, pow_difficulty_bits, pow_salt_ttl_seconds, captcha_ttl_minutes, jwt_ttl_minutes").eq("id", true).single();
    if (error) throw error;
    return data;
  } });
  const [limit, setLimit] = useState(String(DEFAULT_PRODUCT_DAILY_LIMIT));
  const [delay, setDelay] = useState(String(DEFAULT_PASSWORD_CHANGE_DELAY_DAYS));
  const [powBits, setPowBits] = useState(String(DEFAULT_POW_DIFFICULTY_BITS));
  const [saltTtl, setSaltTtl] = useState(String(DEFAULT_POW_SALT_TTL_SECONDS));
  const [captchaTtl, setCaptchaTtl] = useState(String(DEFAULT_CAPTCHA_TTL_MINUTES));
  const [jwtTtl, setJwtTtl] = useState(String(DEFAULT_JWT_TTL_MINUTES));
  const [senderName, setSenderName] = useState("Ценник");
  const [emailAddress, setEmailAddress] = useState("");
  const [emailDomain, setEmailDomain] = useState("");
  useEffect(() => {
    if (!query.data) return;
    setLimit(query.data.default_daily_product_limit?.toString() ?? "");
    setDelay(query.data.password_change_delay_days.toString());
    setPowBits(query.data.pow_difficulty_bits.toString());
    setSaltTtl(query.data.pow_salt_ttl_seconds.toString());
    setCaptchaTtl(query.data.captcha_ttl_minutes.toString());
    setJwtTtl(query.data.jwt_ttl_minutes?.toString() ?? String(DEFAULT_JWT_TTL_MINUTES));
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
    const inRange = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
    const powBitsValue = Number(powBits);
    const saltTtlValue = Number(saltTtl);
    const captchaTtlValue = Number(captchaTtl);
    const jwtTtlValue = Number(jwtTtl);
    if (!inRange(powBitsValue, MIN_POW_DIFFICULTY_BITS, MAX_POW_DIFFICULTY_BITS)) { toast.error(`Сложность задачи: от ${MIN_POW_DIFFICULTY_BITS} до ${MAX_POW_DIFFICULTY_BITS}`); return; }
    if (!inRange(saltTtlValue, MIN_POW_SALT_TTL_SECONDS, MAX_POW_SALT_TTL_SECONDS)) { toast.error(`Время жизни соли: от ${MIN_POW_SALT_TTL_SECONDS} до ${MAX_POW_SALT_TTL_SECONDS} секунд`); return; }
    if (!inRange(captchaTtlValue, MIN_CAPTCHA_TTL_MINUTES, MAX_CAPTCHA_TTL_MINUTES)) { toast.error(`Время жизни капчи: от ${MIN_CAPTCHA_TTL_MINUTES} до ${MAX_CAPTCHA_TTL_MINUTES} минут`); return; }
    if (!inRange(jwtTtlValue, MIN_JWT_TTL_MINUTES, MAX_JWT_TTL_MINUTES)) { toast.error(`Время жизни JWT: от ${MIN_JWT_TTL_MINUTES} до ${MAX_JWT_TTL_MINUTES} минут`); return; }
    if (!senderName.trim()) { toast.error("Укажите имя отправителя"); return; }
    const { error } = await supabase.from("app_settings").update({ 
      default_daily_product_limit: value, 
      password_change_delay_days: delayValue, 
      pow_difficulty_bits: powBitsValue, 
      pow_salt_ttl_seconds: saltTtlValue, 
      captcha_ttl_minutes: captchaTtlValue, 
      jwt_ttl_minutes: jwtTtlValue,
      email_sender_name: senderName.trim(), 
      email_address: emailAddress.trim() || null, 
      email_domain: emailDomain.trim().toLowerCase() || null, 
      updated_at: new Date().toISOString() 
    }).eq("id", true);
    if (error) toast.error("Не удалось сохранить настройки"); else { toast.success("Настройки сохранены"); await queryClient.invalidateQueries({ queryKey: ["settings"] }); }
  };
  return <section className="space-y-5"><div><h2 className="text-xl font-bold">Настройки</h2><p className="text-sm text-muted-foreground">Ваши баллы, правила пользователей, защита входа, почта и защита администратора.</p></div><PointsCard /><form onSubmit={(event) => void save(event)} className="space-y-5 rounded-lg border bg-card p-4"><div className="space-y-1"><Label htmlFor="default-limit">Новых товаров на одну учётную запись в день</Label><Input id="default-limit" type="number" min="0" value={limit} placeholder={String(DEFAULT_PRODUCT_DAILY_LIMIT)} onChange={(event) => setLimit(event.target.value)} /><p className="text-xs text-muted-foreground">Пустое поле снимает ограничение; 0 запретит добавлять новые товары.</p></div><div className="space-y-1"><Label htmlFor="password-delay">Задержка смены пароля после подтверждения, дней</Label><Input id="password-delay" type="number" min={MIN_PASSWORD_CHANGE_DELAY_DAYS} max={MAX_PASSWORD_CHANGE_DELAY_DAYS} required value={delay} onChange={(event) => setDelay(event.target.value)} /><p className="text-xs text-muted-foreground">Сейчас новые запросы используют этот срок. Уже подтверждённый запрос сохраняет свой срок.</p></div><div className="space-y-3 border-t pt-4"><div><h3 className="font-bold">Защита входа и регистрации</h3><p className="text-xs text-muted-foreground">Перед входом и регистрацией устройство посетителя решает задачу с одноразовой солью. При атаке повышайте сложность и сокращайте сроки; в спокойное время возвращайте обычные значения.</p></div><div className="space-y-1"><Label htmlFor="pow-bits">Сложность задачи, нулевых бит в начале хеша</Label><Input id="pow-bits" type="number" min={MIN_POW_DIFFICULTY_BITS} max={MAX_POW_DIFFICULTY_BITS} required value={powBits} onChange={(event) => setPowBits(event.target.value)} /><p className="text-xs text-muted-foreground">16 — это префикс «0000», в среднем около {Math.pow(2, Math.min(Math.max(Number(powBits) || 0, 0), MAX_POW_DIFFICULTY_BITS)).toLocaleString("ru-RU")} попыток при текущем значении. Каждый следующий бит удваивает время; 0 отключает задачу.</p></div><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor="pow-salt-ttl">Время жизни соли, секунд</Label><Input id="pow-salt-ttl" type="number" min={MIN_POW_SALT_TTL_SECONDS} max={MAX_POW_SALT_TTL_SECONDS} required value={saltTtl} onChange={(event) => setSaltTtl(event.target.value)} /></div><div className="space-y-1"><Label htmlFor="captcha-ttl">Время жизни капчи, минут</Label><Input id="captcha-ttl" type="number" min={MIN_CAPTCHA_TTL_MINUTES} max={MAX_CAPTCHA_TTL_MINUTES} required value={captchaTtl} onChange={(event) => setCaptchaTtl(event.target.value)} /></div></div><p className="text-xs text-muted-foreground">Каждая соль одноразовая: после первой проверки она удаляется.</p></div><div className="space-y-3 border-t pt-4"><div><h3 className="font-bold">Почтовые реквизиты</h3><p className="text-xs text-muted-foreground">Заполните адрес и домен для будущей отправки от вашего имени. До подтверждения домена коды приходят владельцу проекта как уведомления Lovable.</p></div><div className="space-y-1"><Label htmlFor="email-sender-name">Имя отправителя</Label><Input id="email-sender-name" required maxLength={80} value={senderName} onChange={(event) => setSenderName(event.target.value)} /></div><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor="email-address">Почтовый адрес</Label><Input id="email-address" type="email" placeholder="admin@example.com" value={emailAddress} onChange={(event) => setEmailAddress(event.target.value)} /></div><div className="space-y-1"><Label htmlFor="email-domain">Домен отправителя</Label><Input id="email-domain" placeholder="example.com" value={emailDomain} onChange={(event) => setEmailDomain(event.target.value)} /></div></div><p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">Поля сохраняют реквизиты, но не подтверждают чужой домен автоматически. Пароли и секреты почтового сервиса здесь не хранятся.</p></div><Button>Сохранить настройки</Button></form><SecuritySettings /></section>;
}
