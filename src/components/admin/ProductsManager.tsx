import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { NewProductForm } from "@/components/catalog/NewProductForm";
import { ProductDetail } from "@/components/catalog/ProductDetail";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useSession } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";
import { PRODUCT_SELECT, categoryPath, type Category, type Product } from "@/lib/catalog";
import { PRODUCT_EDITABLE_FIELDS, type ProductEditableField } from "@/lib/privileges";

export function ProductsManager() {
  const queryClient = useQueryClient();
  const session = useSession().data;
  const [query, setQuery] = useState("");
  const [openCode, setOpenCode] = useState<string | null>(null);
  const productsQuery = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select(PRODUCT_SELECT).order("updated_at", { ascending: false }).limit(500);
      if (error) throw error;
      return ((data ?? []) as unknown as Product[]).map((product) => ({ ...product, prices: product.prices ?? [] }));
    },
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("id, parent_id, name, sort_order").order("sort_order");
      if (error) throw error;
      return (data ?? []) as Category[];
    },
  });
  const products = productsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const filtered = products.filter((product) => product.name.toLowerCase().includes(query.toLowerCase()) || product.barcode.includes(query));
  const selected = products.find((product) => product.barcode === openCode) ?? null;
  const privileges = session?.privileges;
  const isAdmin = !!session?.isAdmin;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["products"] });

  return <section className="space-y-5"><div><h2 className="text-xl font-bold">Товары</h2><p className="text-sm text-muted-foreground">При совпадении штрихкода сотрудник с правом редактирования перезаписывает карточку и добавляет новый чек.</p></div><div className="rounded-lg border bg-card"><NewProductForm initialBarcode="" categories={categories} existingProducts={products} allowOverwrite={isAdmin || !!privileges?.edit_products} onExisting={setOpenCode} onSaved={refresh} /></div><Input placeholder="Поиск по названию или штрихкоду" value={query} onChange={(event) => setQuery(event.target.value)} /><div className="overflow-hidden rounded-lg border bg-card">{filtered.map((product) => <button key={product.barcode} onClick={() => setOpenCode(product.barcode)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 border-b p-3 text-left last:border-0 hover:bg-muted/60"><span className="min-w-0"><span className="block truncate font-semibold">{product.name || "Без названия"}</span><span className="block font-mono text-xs text-muted-foreground">{product.barcode} · {categoryPath(product.category_id, categories)}</span><span className="text-xs text-muted-foreground">{product.quantity_value ?? "—"} {product.quantity_unit ?? ""}{product.approval_status !== "approved" ? ` · ${product.approval_status === "pending" ? "ожидает" : "отклонён"}` : ""}</span></span><span className="text-xs text-muted-foreground">{product.prices.length} чеков</span></button>)}{!productsQuery.isLoading && !filtered.length && <p className="p-8 text-center text-muted-foreground">Товары не найдены</p>}</div><Sheet open={!!selected} onOpenChange={(value) => !value && setOpenCode(null)}><SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl"><SheetHeader><SheetTitle>Редактирование</SheetTitle></SheetHeader>{selected && <ProductDetail key={selected.barcode} product={selected} categories={categories} canEdit isStaff canDelete={isAdmin || !!privileges?.delete_products} canDeletePrices={isAdmin || !!privileges?.delete_prices} canLock={isAdmin || !!privileges?.lock_product_fields} editableFields={isAdmin ? [...PRODUCT_EDITABLE_FIELDS] : privileges?.edit_products ? privileges.editable_fields as ProductEditableField[] : []} allCategories={isAdmin || !!privileges?.all_categories} editableCategoryIds={session?.categoryPrivileges ?? []} onNeedAuth={() => undefined} onDeleted={() => setOpenCode(null)} />}</SheetContent></Sheet></section>;
}
