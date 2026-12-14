import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { categoryPath, type Category } from "@/lib/catalog";

export function SubmissionsManager() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["submissions"],
    queryFn: async () => {
      const [{ data: submissions, error }, { data: profiles }, { data: categories }, { data: pendingProducts }] = await Promise.all([
        supabase.from("product_submissions").select("id, product_barcode, payload, created_at, submitted_by").eq("status", "pending").order("created_at", { ascending: false }).limit(200),
        supabase.from("profiles").select("user_id, nickname"),
        supabase.from("categories").select("id, parent_id, name, sort_order"),
        supabase.from("products").select("barcode, name, created_by, created_at, quantity_value, quantity_unit").eq("approval_status", "pending").order("created_at", { ascending: true }).limit(200),
      ]);
      if (error) throw error;
      return { submissions: submissions ?? [], profiles: profiles ?? [], categories: (categories ?? []) as Category[], pendingProducts: pendingProducts ?? [] };
    },
  });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["submissions"] });
    await queryClient.invalidateQueries({ queryKey: ["products"] });
    await queryClient.invalidateQueries({ queryKey: ["my-approved-products"] });
  };
  const review = async (id: string, approve: boolean) => {
    const { error } = await supabase.rpc("review_product_submission", { _id: id, _approve: approve });
    if (error) toast.error("Не удалось обработать правку. Проверьте ваши права на эти поля и категорию."); else { toast.success(approve ? "Правка опубликована" : "Правка отклонена"); await refresh(); }
  };
  const reviewProduct = async (barcode: string, approve: boolean) => {
    const { error } = await supabase.rpc("review_new_product", { _barcode: barcode, _approve: approve });
    if (error) toast.error("Не удалось обработать товар"); else { toast.success(approve ? "Товар одобрен, автору начислено 15 баллов" : "Товар отклонён"); await refresh(); }
  };
  const rows = query.data?.submissions ?? [];
  const pendingProducts = query.data?.pendingProducts ?? [];
  const nickname = (userId: string) => query.data?.profiles.find((profile) => profile.user_id === userId)?.nickname ?? "Неизвестный участник";
  return <section className="space-y-6"><div><h2 className="text-xl font-bold">Проверка добавлений и правок</h2><p className="text-sm text-muted-foreground">Одобренный новый товар приносит автору 15 баллов. Правки применяются с учётом закреплений и ваших прав.</p></div><div className="space-y-3"><h3 className="font-bold">Новые товары ({pendingProducts.length})</h3>{pendingProducts.map((product) => <article key={product.barcode} className="rounded-lg border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="font-semibold">{product.name || "Без названия"}</h4><p className="font-mono text-xs text-muted-foreground">{product.barcode}</p><p className="text-xs text-muted-foreground">{nickname(product.created_by)} · {product.quantity_value} {product.quantity_unit}</p></div><div className="flex gap-2"><Button size="sm" onClick={() => void reviewProduct(product.barcode, true)}>Одобрить · +15</Button><Button size="sm" variant="outline" onClick={() => void reviewProduct(product.barcode, false)}>Отклонить</Button></div></div></article>)}{!query.isLoading && !pendingProducts.length && <p className="rounded-lg border bg-card p-5 text-center text-sm text-muted-foreground">Новых товаров на проверке нет</p>}</div><div className="space-y-3"><h3 className="font-bold">Правки ({rows.length})</h3>{rows.map((row) => { const payload = row.payload as Record<string, string | null>; return <article key={row.id} className="space-y-3 rounded-lg border bg-card p-4"><div className="flex flex-wrap justify-between gap-2"><div><h4 className="font-semibold">{row.product_barcode}</h4><p className="text-xs text-muted-foreground">{nickname(row.submitted_by)} · {new Date(row.created_at).toLocaleString("ru-RU")}</p></div><div className="flex gap-2"><Button size="sm" onClick={() => void review(row.id, true)}>Одобрить</Button><Button size="sm" variant="outline" onClick={() => void review(row.id, false)}>Отклонить</Button></div></div><dl className="space-y-1 text-sm">{Object.entries(payload).map(([field, value]) => <div key={field} className="grid grid-cols-[120px_minmax(0,1fr)] gap-2"><dt className="text-muted-foreground">{field === "name" ? "Название" : field === "photo_url" ? "Новое фото" : field === "category_id" ? "Категория" : field === "quantity_value" ? "Количество" : field === "quantity_unit" ? "Единица" : field}</dt><dd className="truncate">{field === "category_id" ? categoryPath(value, query.data?.categories ?? []) : field === "photo_url" ? "Загружено" : value || "—"}</dd></div>)}</dl></article>; })}{!query.isLoading && !rows.length && <p className="rounded-lg border bg-card p-5 text-center text-sm text-muted-foreground">Правок на проверке нет</p>}</div></section>;
}
