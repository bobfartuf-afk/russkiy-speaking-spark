import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { categoryPath, type Category } from "@/lib/catalog";
import { DEFAULT_MODERATOR_PRIVILEGES, PRODUCT_EDITABLE_FIELDS, type ModeratorPrivileges, type ProductEditableField } from "@/lib/privileges";

const actions = [
  ["review_submissions", "Проверять и одобрять товары/правки"],
  ["edit_products", "Редактировать товары"],
  ["lock_product_fields", "Закреплять поля"],
  ["manage_categories", "Добавлять, менять и удалять категории"],
  ["manage_support", "Читать и удалять обращения"],
  ["delete_products", "Удалять товары и штрихкоды"],
  ["delete_prices", "Удалять цены и чеки"],
  ["delete_files", "Удалять файлы из хранилища"],
] as const;
const fieldLabels: Record<ProductEditableField, string> = { name: "Название", photo_url: "Фотография", category_id: "Категория", quantity: "Вес / литраж / мощность" };

type PrivilegeState = Omit<ModeratorPrivileges, "user_id">;

export function UserPrivileges({ userId, initial, initialCategories, categories, onChanged }: { userId: string; initial?: ModeratorPrivileges | undefined; initialCategories: string[]; categories: Category[]; onChanged: () => void | Promise<void> }) {
  const [state, setState] = useState<PrivilegeState>(() => initial ? { ...initial } : { ...DEFAULT_MODERATOR_PRIVILEGES, editable_fields: [...DEFAULT_MODERATOR_PRIVILEGES.editable_fields] });
  const [categoryIds, setCategoryIds] = useState(initialCategories);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setState(initial ? { ...initial } : { ...DEFAULT_MODERATOR_PRIVILEGES, editable_fields: [...DEFAULT_MODERATOR_PRIVILEGES.editable_fields] });
    setCategoryIds(initialCategories);
  }, [initial, initialCategories]);
  const toggleField = (field: ProductEditableField) => setState((previous) => ({ ...previous, editable_fields: previous.editable_fields.includes(field) ? previous.editable_fields.filter((item) => item !== field) : [...previous.editable_fields, field] }));
  const save = async () => {
    setSaving(true);
    const { error } = await supabase.rpc("admin_set_user_privileges", {
      _user_id: userId,
      _review_submissions: state.review_submissions,
      _edit_products: state.edit_products,
      _lock_product_fields: state.lock_product_fields,
      _manage_categories: state.manage_categories,
      _manage_support: state.manage_support,
      _delete_products: state.delete_products,
      _delete_prices: state.delete_prices,
      _delete_files: state.delete_files,
      _all_categories: state.all_categories,
      _editable_fields: state.editable_fields,
      _category_ids: categoryIds,
    });
    setSaving(false);
    if (error) toast.error("Не удалось сохранить привилегии");
    else { toast.success("Индивидуальные привилегии сохранены"); await onChanged(); }
  };
  return <div className="space-y-4 border-t pt-3"><div><h4 className="text-sm font-bold">Привилегии модератора</h4><p className="text-xs text-muted-foreground">Отметьте только нужные действия. Ограничения действуют и при одобрении чужих правок.</p></div><div className="grid gap-2 sm:grid-cols-2">{actions.map(([key, label]) => <label key={key} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={state[key]} onChange={(event) => setState((previous) => ({ ...previous, [key]: event.target.checked }))} />{label}</label>)}</div><div className="space-y-2"><p className="text-sm font-semibold">Свойства товара, которые можно менять</p><div className="flex flex-wrap gap-3">{PRODUCT_EDITABLE_FIELDS.map((field) => <label key={field} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={state.editable_fields.includes(field)} onChange={() => toggleField(field)} />{fieldLabels[field]}</label>)}</div></div><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={state.all_categories} onChange={(event) => setState((previous) => ({ ...previous, all_categories: event.target.checked }))} />Все категории</label>{!state.all_categories && <div className="max-h-56 space-y-2 overflow-y-auto rounded-md border p-3">{[...categories].sort((a, b) => categoryPath(a.id, categories).localeCompare(categoryPath(b.id, categories), "ru")).map((category) => <label key={category.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={categoryIds.includes(category.id)} onChange={(event) => setCategoryIds((previous) => event.target.checked ? [...previous, category.id] : previous.filter((id) => id !== category.id))} /><span>{categoryPath(category.id, categories)}</span></label>)}</div>}<Button size="sm" disabled={saving} onClick={() => void save()}>{saving ? "Сохраняем…" : "Сохранить привилегии"}</Button></div>;
}
