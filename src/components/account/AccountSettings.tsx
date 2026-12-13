import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";
import { MAX_SUPPORT_MESSAGE_LENGTH, MAX_SUPPORT_MESSAGES, POINTS_PER_APPROVED_PRODUCT } from "@/lib/catalog-rules";

type SupportMessage = { id: string; body: string; created_at: string; read_at: string | null };

export function PointsCard() {
  const session = useSession().data;
  const query = useQuery({
    queryKey: ["my-approved-products", session?.user?.id],
    enabled: !!session?.user,
    queryFn: async () => {
      const { count, error } = await supabase.from("products").select("barcode", { count: "exact", head: true })
        .eq("created_by", session!.user!.id).eq("approval_status", "approved");
      if (error) throw error;
      return count ?? 0;
    },
  });
  const approved = query.data ?? 0;
  return <div className="rounded-lg border bg-card p-4"><p className="text-sm text-muted-foreground">Ваши баллы</p><p className="mt-1 text-3xl font-extrabold text-primary">{approved * POINTS_PER_APPROVED_PRODUCT}</p><p className="mt-1 text-xs text-muted-foreground">{approved} одобренных товаров × {POINTS_PER_APPROVED_PRODUCT} баллов</p></div>;
}

export function AccountSettings() {
  const session = useSession().data;
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const messagesQuery = useQuery({
    queryKey: ["my-support-messages"],
    enabled: !!session?.isMember,
    queryFn: async () => {
      const { data, error } = await supabase.from("support_messages").select("id, body, created_at, read_at")
        .order("created_at", { ascending: false }).limit(3);
      if (error) throw error;
      return (data ?? []) as SupportMessage[];
    },
  });
  const messages = messagesQuery.data ?? [];
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!session?.user || !body.trim() || body.trim().length > MAX_SUPPORT_MESSAGE_LENGTH || messages.length >= MAX_SUPPORT_MESSAGES) return;
    setSaving(true);
    const { error } = await supabase.from("support_messages").insert({ user_id: session.user.id, body: body.trim() });
    setSaving(false);
    if (error) toast.error("Не удалось отправить обращение. Возможно, уже есть 3 активных обращения.");
    else {
      setBody("");
      toast.success("Обращение отправлено администрации");
      await queryClient.invalidateQueries({ queryKey: ["my-support-messages"] });
    }
  };
  return <section className="space-y-5"><div><h2 className="text-xl font-bold">Настройки пользователя</h2><p className="text-sm text-muted-foreground">Баллы и связь с администрацией.</p></div><PointsCard /><form onSubmit={(event) => void submit(event)} className="space-y-3 rounded-lg border bg-card p-4"><div><h3 className="font-bold">Обратиться к администрации</h3><p className="text-xs text-muted-foreground">До {MAX_SUPPORT_MESSAGE_LENGTH} символов. Одновременно можно иметь не больше {MAX_SUPPORT_MESSAGES} обращений; место освобождается после их удаления сотрудником.</p></div><Textarea maxLength={MAX_SUPPORT_MESSAGE_LENGTH} rows={4} required placeholder="Опишите вопрос или проблему" value={body} onChange={(event) => setBody(event.target.value)} disabled={messages.length >= MAX_SUPPORT_MESSAGES} /><div className="flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{body.length}/{MAX_SUPPORT_MESSAGE_LENGTH} · активных: {messages.length}/{MAX_SUPPORT_MESSAGES}</span><Button disabled={saving || !body.trim() || messages.length >= MAX_SUPPORT_MESSAGES}>{saving ? "Отправляем…" : "Отправить"}</Button></div></form><div className="space-y-2">{messages.map((message) => <article key={message.id} className="rounded-lg border bg-card p-3"><p className="whitespace-pre-wrap break-words text-sm">{message.body}</p><p className="mt-2 text-xs text-muted-foreground">{new Date(message.created_at).toLocaleString("ru-RU")} · {message.read_at ? "прочитано, ожидает удаления" : "не прочитано"}</p></article>)}</div></section>;
}
