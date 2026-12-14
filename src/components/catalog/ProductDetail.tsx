import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Lock, Pin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import {
  Photo,
  categoryPath,
  fmtDate,
  rub,
  upload,
  useSigned,
  type Category,
  type PriceRecord,
  type Product,
} from "@/lib/catalog";
import { isProductFieldLocked, isQuantityComplete, normalizeReceiptLink, type LockableProductField } from "@/lib/catalog-rules";
import { categoryAllowedByPrivileges, PRODUCT_EDITABLE_FIELDS, type ProductEditableField } from "@/lib/privileges";

type ProductPayload = {
  name?: string;
  photo_url?: string | null;
  category_id?: string | null;
  quantity_value?: number;
  quantity_unit?: string;
};

export function ProductDetail({
  product,
  categories,
  canEdit,
  isStaff,
  canDelete,
  canDeletePrices = canDelete,
  canLock = isStaff,
  editableFields = [...PRODUCT_EDITABLE_FIELDS],
  allCategories = true,
  editableCategoryIds = [],
  onNeedAuth,
  onDeleted,
}: {
  product: Product;
  categories: Category[];
  canEdit: boolean;
  isStaff: boolean;
  canDelete: boolean;
  canDeletePrices?: boolean;
  canLock?: boolean;
  editableFields?: ProductEditableField[];
  allCategories?: boolean;
  editableCategoryIds?: string[];
  onNeedAuth: () => void;
  onDeleted: () => void;
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState(product.name);
  const [categoryId, setCategoryId] = useState(product.category_id ?? "");
  const [quantityValue, setQuantityValue] = useState(product.quantity_value?.toString() ?? "");
  const [quantityUnit, setQuantityUnit] = useState(product.quantity_unit ?? "г");
  const [photo, setPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const sorted = [...product.prices].sort((a, b) => Number(a.price) - Number(b.price));
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["products"] });

  const save = async () => {
    if (!canEdit) return onNeedAuth();
    if (!name.trim()) {
      toast.error("Название не может быть пустым");
      return;
    }
    const numericQuantity = Number(quantityValue.replace(",", "."));
    if (!isQuantityComplete(numericQuantity, quantityUnit)) {
      toast.error("Укажите вес, литраж или мощность и единицу измерения");
      return;
    }
    setSaving(true);
    try {
      const payload: ProductPayload = {};
      if (name.trim() !== product.name && !fieldDisabled("name")) {
        payload.name = name.trim();
      }
      const nextCategory = categoryId || null;
      if (nextCategory !== product.category_id && !fieldDisabled("category_id")) {
        payload.category_id = nextCategory;
      }
      if (photo && !fieldDisabled("photo_url")) {
        payload.photo_url = await upload(photo, "products");
      }
      if ((numericQuantity !== product.quantity_value || quantityUnit !== product.quantity_unit) && !fieldDisabled("quantity")) {
        payload.quantity_value = numericQuantity;
        payload.quantity_unit = quantityUnit;
      }
      if (!Object.keys(payload).length) {
        toast.info("Нет изменений для сохранения");
        return;
      }

      if (isStaff) {
        const { error } = await supabase
          .from("products")
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq("barcode", product.barcode);
        if (error) throw error;
        toast.success("Данные товара перезаписаны");
      } else {
        const { error } = await supabase.from("product_submissions").insert({
          product_barcode: product.barcode,
          payload,
        });
        if (error) throw error;
        toast.success("Правка отправлена модератору");
      }
      setPhoto(null);
      await refresh();
    } catch {
      toast.error(isStaff ? "Не удалось обновить товар" : "Не удалось отправить правку");
    } finally {
      setSaving(false);
    }
  };

  const toggleLock = async (field: LockableProductField) => {
    const locked = isProductFieldLocked(product.locked_fields, field);
    const next = locked
      ? product.locked_fields.filter((value) => value !== field)
      : [...product.locked_fields, field];
    const { error } = await supabase
      .from("products")
      .update({ locked_fields: next, updated_at: new Date().toISOString() })
      .eq("barcode", product.barcode);
    if (error) toast.error("Не удалось изменить закрепление");
    else {
      toast.success(locked ? "Поле снова можно редактировать" : "Поле закреплено");
      await refresh();
    }
  };

  const deleteProduct = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("products").delete().eq("barcode", product.barcode);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      onDeleted();
      toast.success("Товар удалён");
    },
    onError: () => toast.error("Удалить товар не удалось"),
  });

  const deletePrice = async (id: string) => {
    const { error } = await supabase.from("prices").delete().eq("id", id);
    if (error) toast.error("Не удалось удалить цену");
    else await refresh();
  };

  const currentCategoryAllowed = !isStaff || categoryAllowedByPrivileges(
    product.category_id,
    categories,
    { all_categories: allCategories },
    editableCategoryIds,
  );
  const fieldDisabled = (field: LockableProductField) =>
    !canEdit || (isStaff
      ? !currentCategoryAllowed || !editableFields.includes(field)
      : isProductFieldLocked(product.locked_fields, field));

  return (
    <div className="space-y-5 p-4">
      <div>
        <p className="font-mono text-sm text-muted-foreground">{product.barcode}</p>
        <h2 className="text-xl font-extrabold">Карточка товара</h2>
        {product.approval_status !== "approved" && <p className="mt-1 text-xs font-semibold text-muted-foreground">{product.approval_status === "pending" ? "Ожидает одобрения; 15 баллов будут начислены после проверки" : "Добавление отклонено"}</p>}
      </div>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4">
        <label className={`flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-dashed bg-muted text-center text-xs text-muted-foreground ${fieldDisabled("photo_url") ? "" : "cursor-pointer"}`}>
          {photo ? (
            <span className="p-2">{photo.name}</span>
          ) : product.photo_url ? (
            <Photo path={product.photo_url} className="size-full object-cover" />
          ) : (
            "＋ Фото товара"
          )}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            disabled={fieldDisabled("photo_url")}
            onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
          />
        </label>
        <div className="min-w-0 space-y-3">
          <div className="space-y-1">
            <Label htmlFor={`name-${product.barcode}`}>Название</Label>
            <Input id={`name-${product.barcode}`} value={name} disabled={fieldDisabled("name")} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`category-${product.barcode}`}>Категория</Label>
            <select
              id={`category-${product.barcode}`}
              disabled={fieldDisabled("category_id")}
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
            >
              <option value="">Без категории</option>
              {[...categories]
                .filter((category) => !isStaff || categoryAllowedByPrivileges(category.id, categories, { all_categories: allCategories }, editableCategoryIds))
                .sort((a, b) => categoryPath(a.id, categories).localeCompare(categoryPath(b.id, categories), "ru"))
                .map((category) => (
                  <option key={category.id} value={category.id}>{categoryPath(category.id, categories)}</option>
                ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
        <div className="space-y-1"><Label htmlFor={`quantity-${product.barcode}`}>Вес, литраж или мощность *</Label><Input id={`quantity-${product.barcode}`} inputMode="decimal" value={quantityValue} disabled={fieldDisabled("quantity")} onChange={(event) => setQuantityValue(event.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor={`unit-${product.barcode}`}>Единица *</Label><select id={`unit-${product.barcode}`} disabled={fieldDisabled("quantity")} value={quantityUnit} onChange={(event) => setQuantityUnit(event.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm">{["г", "кг", "мл", "л", "Вт", "кВт"].map((unit) => <option key={unit}>{unit}</option>)}</select></div>
      </div>

      {canLock && (
        <section className="space-y-2 rounded-lg border bg-muted/30 p-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><Pin className="size-4 text-primary" /> Закрепить данные</p>
          <p className="text-xs text-muted-foreground">Галочка запрещает обычным пользователям менять выбранное поле.</p>
          <div className="flex flex-wrap gap-3 text-sm">
            {([
              ["name", "Название"],
              ["photo_url", "Фотография"],
              ["category_id", "Категория"],
              ["quantity", "Вес / литраж / мощность"],
            ] as const).map(([field, label]) => (
              <label key={field} className="flex items-center gap-2">
                <input type="checkbox" checked={isProductFieldLocked(product.locked_fields, field)} onChange={() => void toggleLock(field)} />
                {label}
              </label>
            ))}
          </div>
          <p className="flex items-center gap-1 text-xs text-muted-foreground"><Lock className="size-3" /> Штрихкод неизменен, пока товар не удалён администратором.</p>
        </section>
      )}

      <Button className="w-full" disabled={saving || !canEdit} onClick={() => void save()}>
        {saving ? "Сохраняем…" : isStaff ? "Перезаписать данные" : "Отправить правку на проверку"}
      </Button>
      {!canEdit && <p className="text-center text-xs text-muted-foreground">Редактирование недоступно: проверьте вход, мут или блокировку.</p>}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-bold">Цены по чекам</h3>
          {!adding && <Button variant="outline" size="sm" onClick={() => (canEdit ? setAdding(true) : onNeedAuth())}>+ Добавить цену</Button>}
        </div>
        {adding && (
          <AddPrice barcode={product.barcode} onCancel={() => setAdding(false)} onSaved={async () => { await refresh(); setAdding(false); }} />
        )}
        {sorted.length === 0 && !adding && <p className="text-sm text-muted-foreground">Пока нет ни одной цены.</p>}
        <ul className="mt-3 space-y-2">
          {sorted.map((record, index) => (
            <PriceRow key={record.id} record={record} cheapest={index === 0 && sorted.length > 1} canDelete={canDeletePrices} onDelete={() => void deletePrice(record.id)} />
          ))}
        </ul>
      </section>

      {canDelete && (
        <Button variant="destructive" className="w-full" disabled={deleteProduct.isPending} onClick={() => { if (confirm("Удалить товар, штрихкод и все его цены?")) deleteProduct.mutate(); }}>
          Удалить товар
        </Button>
      )}
    </div>
  );
}

function PriceRow({ record, cheapest, canDelete, onDelete }: { record: PriceRecord; cheapest: boolean; canDelete: boolean; onDelete: () => void }) {
  const receipt = useSigned(record.receipt_url);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-md border bg-card p-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{record.address}</p>
        <p className="font-mono text-xs text-muted-foreground">чек от {fmtDate(record.sold_on)}</p>
        <div className="flex gap-3">
          {receipt && <a href={receipt} target="_blank" rel="noreferrer" className="text-xs text-primary underline">Смотреть чек</a>}
          {canDelete && <button onClick={onDelete} className="text-xs text-destructive underline">Удалить</button>}
        </div>
      </div>
      <div className="text-right">
        <p className="font-mono text-lg font-semibold">{rub(Number(record.price))}</p>
        {cheapest && <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-foreground">дешевле всех</span>}
      </div>
    </li>
  );
}

function AddPrice({ barcode, onSaved, onCancel }: { barcode: string; onSaved: () => void | Promise<void>; onCancel: () => void }) {
  const [price, setPrice] = useState("");
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [receiptLink, setReceiptLink] = useState("");
  const [receiptMode, setReceiptMode] = useState<"file" | "link">("file");
  const [saving, setSaving] = useState(false);
  const numericPrice = Number(price.replace(",", "."));
  const normalizedLink = normalizeReceiptLink(receiptLink);
  const hasReceipt = receiptMode === "file" ? !!receipt : !!normalizedLink;
  const valid = numericPrice > 0 && !!address.trim() && !!date && hasReceipt;

  return (
    <form
      className="space-y-3 rounded-lg border-2 border-primary/40 bg-card p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!valid) return;
        setSaving(true);
        try {
          const receiptUrl = receiptMode === "file" && receipt ? await upload(receipt, "receipts") : normalizedLink;
          if (!receiptUrl) throw new Error("receipt required");
          const { error } = await supabase.from("prices").insert({
            product_barcode: barcode,
            price: numericPrice,
            address: address.trim(),
            sold_on: date,
            receipt_url: receiptUrl,
          });
          if (error) throw error;
          await onSaved();
          toast.success("Цена сохранена");
        } catch {
          toast.error("Не удалось сохранить цену");
        } finally {
          setSaving(false);
        }
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1"><Label htmlFor={`price-${barcode}`}>Цена, ₽</Label><Input id={`price-${barcode}`} inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} className="font-mono" /></div>
        <div className="space-y-1"><Label htmlFor={`date-${barcode}`}>Дата с чека</Label><Input id={`date-${barcode}`} type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div>
      </div>
      <div className="space-y-1"><Label htmlFor={`address-${barcode}`}>Адрес продажи</Label><Input id={`address-${barcode}`} placeholder="Город, улица, дом — магазин" value={address} onChange={(event) => setAddress(event.target.value)} /></div>
      <div className="grid grid-cols-2 rounded-md bg-muted p-1 text-sm">
        <button type="button" className={`rounded px-3 py-1.5 ${receiptMode === "file" ? "bg-card font-semibold" : "text-muted-foreground"}`} onClick={() => setReceiptMode("file")}>Фото чека</button>
        <button type="button" className={`rounded px-3 py-1.5 ${receiptMode === "link" ? "bg-card font-semibold" : "text-muted-foreground"}`} onClick={() => setReceiptMode("link")}>Ссылка на чек</button>
      </div>
      {receiptMode === "file" ? (
        <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed p-3 text-sm">
          <span className="font-mono text-xl">🧾</span><span className="min-w-0 truncate">{receipt ? receipt.name : "Прикрепить фото или PDF чека"}</span>
          <input type="file" accept="image/*,application/pdf" capture="environment" className="hidden" onChange={(event) => setReceipt(event.target.files?.[0] ?? null)} />
        </label>
      ) : (
        <div className="space-y-1"><Label htmlFor={`receipt-${barcode}`}>Прямая HTTPS-ссылка на чек</Label><Input id={`receipt-${barcode}`} type="url" placeholder="https://…" value={receiptLink} onChange={(event) => setReceiptLink(event.target.value)} />{receiptLink && !normalizedLink && <p className="text-xs text-destructive">Нужна корректная ссылка, начинающаяся с https://</p>}</div>
      )}
      <div className="flex gap-2"><Button type="submit" disabled={!valid || saving} className="flex-1">{saving ? "Сохраняю…" : "Сохранить цену"}</Button><Button type="button" variant="ghost" onClick={onCancel}>Отмена</Button></div>
    </form>
  );
}
