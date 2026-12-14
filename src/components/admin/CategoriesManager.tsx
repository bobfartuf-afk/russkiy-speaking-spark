import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { categoryPath, type Category } from "@/lib/catalog";

export function CategoriesManager() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");
  const query = useQuery({ queryKey: ["categories"], queryFn: async () => {
    const { data, error } = await supabase.from("categories").select("id, parent_id, name, sort_order").order("sort_order");
    if (error) throw error;
    return (data ?? []) as Category[];
  } });
  const categories = query.data ?? [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["categories"] });
  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase.from("categories").insert({ name: name.trim(), parent_id: parentId || null });
    if (error) toast.error("Не удалось добавить категорию. Проверьте ваши права и отсутствие дубля.");
    else { setName(""); await refresh(); toast.success("Категория добавлена"); }
  };
  return <section className="space-y-5"><div><h2 className="text-xl font-bold">Дерево каталога</h2><p className="text-sm text-muted-foreground">Добавляйте разделы, переименовывайте и удаляйте их. Товары удалённого раздела останутся без категории.</p></div><form onSubmit={(event) => void add(event)} className="grid gap-2 rounded-lg border bg-card p-4 sm:grid-cols-[1fr_1fr_auto]"><Input required placeholder="Новая категория" value={name} onChange={(event) => setName(event.target.value)} /><select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={parentId} onChange={(event) => setParentId(event.target.value)}><option value="">Верхний уровень</option>{categories.map((category) => <option key={category.id} value={category.id}>{categoryPath(category.id, categories)}</option>)}</select><Button>Добавить</Button></form><div className="space-y-2">{[...categories].sort((a, b) => categoryPath(a.id, categories).localeCompare(categoryPath(b.id, categories), "ru")).map((category) => <CategoryRow key={category.id} category={category} categories={categories} onChanged={refresh} />)}</div></section>;
}

function CategoryRow({ category, categories, onChanged }: { category: Category; categories: Category[]; onChanged: () => void | Promise<void> }) {
  const [name, setName] = useState(category.name);
  const save = async () => {
    const { error } = await supabase.from("categories").update({ name: name.trim(), updated_at: new Date().toISOString() }).eq("id", category.id);
    if (error) toast.error("Не удалось переименовать"); else { toast.success("Название сохранено"); await onChanged(); }
  };
  const remove = async () => {
    if (!confirm(`Удалить «${categoryPath(category.id, categories)}» и все вложенные разделы?`)) return;
    const { error } = await supabase.from("categories").delete().eq("id", category.id);
    if (error) toast.error("Не удалось удалить категорию"); else { toast.success("Категория удалена"); await onChanged(); }
  };
  return <div className="grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"><div><Input value={name} onChange={(event) => setName(event.target.value)} /><p className="mt-1 text-xs text-muted-foreground">{categoryPath(category.id, categories)}</p></div><Button variant="outline" disabled={!name.trim() || name.trim() === category.name} onClick={() => void save()}>Сохранить</Button><Button variant="destructive" onClick={() => void remove()}>Удалить</Button></div>;
}
