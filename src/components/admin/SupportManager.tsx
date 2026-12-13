import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export function SupportManager() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["admin-support-messages"],
    queryFn: async () => {
      const [{ data: messages, error }, { data: profiles }] = await Promise.all([
        supabase.from("support_messages").select("id, user_id, body, created_at, read_at").order("created_at", { ascending: true }).limit(500),
        supabase.from("profiles").select("user_id, nickname"),
      ]);
      if (error) throw error;
      return { messages: messages ?? [], profiles: profiles ?? [] };
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-support-messages"] });
  const markRead = async (id: string) => {
    const { error } = await supabase.rpc("mark_support_message_read", { _id: id });
    if (error) toast.error("Не удалось отметить прочитанным"); else await refresh();
  };
  const remove = async (id: string) => {
    if (!confirm("Удалить это обращение? Пользователь сможет отправить новое.")) return;
    const { error } = await supabase.from("support_messages").delete().eq("id", id);
    if (error) toast.error("Сначала отметьте обращение прочитанным"); else { toast.success("Обращение удалено"); await refresh(); }
  };
  const rows = query.data?.messages ?? [];
  return <section className="space-y-4"><div><h2 className="text-xl font-bold">Обращения пользователей</h2><p className="text-sm text-muted-foreground">Прочитайте обращение, затем удалите его, чтобы освободить пользователю место для нового.</p></div>{rows.map((message) => <article key={message.id} className="space-y-3 rounded-lg border bg-card p-4"><div><p className="font-semibold">{query.data?.profiles.find((profile) => profile.user_id === message.user_id)?.nickname ?? "Пользователь"}</p><p className="text-xs text-muted-foreground">{new Date(message.created_at).toLocaleString("ru-RU")} · {message.read_at ? "прочитано" : "не прочитано"}</p></div><p className="whitespace-pre-wrap break-words text-sm">{message.body}</p><div className="flex gap-2">{!message.read_at && <Button size="sm" variant="outline" onClick={() => void markRead(message.id)}>Отметить прочитанным</Button>}<Button size="sm" variant="destructive" disabled={!message.read_at} onClick={() => void remove(message.id)}>Удалить обращение</Button></div></article>)}{!query.isLoading && !rows.length && <p className="rounded-lg border bg-card p-10 text-center text-muted-foreground">Обращений нет</p>}</section>;
}
