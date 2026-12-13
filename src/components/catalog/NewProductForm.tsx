import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { categoryPath, upload, type Category, type Product } from "@/lib/catalog";
import { normalizeReceiptLink } from "@/lib/catalog-rules";

const units = ["г", "кг", "мл", "л", "Вт", "кВт"];

export function NewProductForm({
  initialBarcode,
  categories,
  existingProducts = [],
  allowOverwrite = false,
  onSaved,
  onExisting,
  onCancel,
}: {
  initialBarcode: string;
  categories: Category[];
  existingProducts?: Product[];
  allowOverwrite?: boolean;
  onSaved: () => void | Promise<void>;
  onExisting?: (barcode: string) => void;
  onCancel?: () => void;
}) {
  const [barcode, setBarcode] = useState(initialBarcode);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [quantityValue, setQuantityValue] = useState("");
  const [quantityUnit, setQuantityUnit] = useState("г");
  const [price, setPrice] = useState("");
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [receiptLink, setReceiptLink] = useState("");
  const [receiptMode, setReceiptMode] = useState<"file" | "link">("file");
  const [saving, setSaving] = useState(false);
  const existing = existingProducts.find((product) => product.barcode === barcode.trim());
  const numericQuantity = Number(quantityValue.replace(",", "."));
  const numericPrice = Number(price.replace(",", "."));
  const normalizedLink = normalizeReceiptLink(receiptLink);
  const hasReceipt = receiptMode === "file" ? !!receipt : !!normalizedLink;
  const valid = !!barcode.trim() && !!name.trim() && numericQuantity > 0 && numericPrice > 0 && !!address.trim() && !!date && hasReceipt;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    if (existing && !allowOverwrite) {
      toast.info("Такой штрихкод уже есть. Откройте карточку, чтобы предложить правку.");
      onExisting?.(existing.barcode);
      return;
    }
    setSaving(true);
    try {
      const receiptUrl = receiptMode === "file" && receipt ? await upload(receipt, "receipts") : normalizedLink;
      if (!receiptUrl) throw new Error("receipt required");
      if (existing) {
        const { error: productError } = await supabase.from("products").update({
          name: name.trim(),
          category_id: categoryId || null,
          quantity_value: numericQuantity,
          quantity_unit: quantityUnit,
          updated_at: new Date().toISOString(),
        }).eq("barcode", existing.barcode);
        if (productError) throw productError;
        const { error: priceError } = await supabase.from("prices").insert({
          product_barcode: existing.barcode,
          price: numericPrice,
          address: address.trim(),
          sold_on: date,
          receipt_url: receiptUrl,
        });
        if (priceError) throw priceError;
        toast.success("Новые данные перезаписали товар, чек добавлен");
      } else {
        const { data: status, error } = await supabase.rpc("add_product_with_price", {
          _barcode: barcode.trim(),
          _name: name.trim(),
          _category_id: (categoryId || null) as string,
          _quantity_value: numericQuantity,
          _quantity_unit: quantityUnit,
          _price: numericPrice,
          _address: address.trim(),
          _sold_on: date,
          _receipt_url: receiptUrl,
        });
        if (error) throw error;
        toast.success(status === "approved" ? "Товар добавлен: начислено 15 баллов" : "Товар отправлен на одобрение; после проверки вы получите 15 баллов");
      }
      await onSaved();
    } catch (error) {
      const message = error instanceof Error && error.message.includes("duplicate") ? "Товар с таким штрихкодом уже добавлен" : "Не удалось сохранить товар. Проверьте обязательные поля и ваш лимит.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4 p-4">
      <div>
        <h2 className="text-xl font-extrabold">{existing ? "Перезаписать товар" : "Новый товар"}</h2>
        <p className="text-sm text-muted-foreground">Все поля, кроме категории, обязательны. Цена подтверждается чеком.</p>
      </div>
      <div className="space-y-1"><Label htmlFor="new-barcode">Штрихкод *</Label><Input id="new-barcode" required readOnly={!!initialBarcode || !!existing} value={barcode} onChange={(event) => setBarcode(event.target.value)} className="font-mono" /></div>
      <div className="space-y-1"><Label htmlFor="new-name">Название *</Label><Input id="new-name" required value={name} onChange={(event) => setName(event.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor="new-category">Категория</Label><select id="new-category" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">Без категории</option>{[...categories].sort((a, b) => categoryPath(a.id, categories).localeCompare(categoryPath(b.id, categories), "ru")).map((category) => <option key={category.id} value={category.id}>{categoryPath(category.id, categories)}</option>)}</select></div>
      <div className="grid grid-cols-[minmax(0,1fr)_100px] gap-3"><div className="space-y-1"><Label htmlFor="new-quantity">Вес, литраж или мощность *</Label><Input id="new-quantity" required inputMode="decimal" value={quantityValue} onChange={(event) => setQuantityValue(event.target.value)} placeholder="Например, 500" /></div><div className="space-y-1"><Label htmlFor="new-unit">Единица *</Label><select id="new-unit" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={quantityUnit} onChange={(event) => setQuantityUnit(event.target.value)}>{units.map((unit) => <option key={unit}>{unit}</option>)}</select></div></div>
      <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label htmlFor="new-price">Цена, ₽ *</Label><Input id="new-price" required inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /></div><div className="space-y-1"><Label htmlFor="new-date">Дата с чека *</Label><Input id="new-date" required type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div></div>
      <div className="space-y-1"><Label htmlFor="new-address">Адрес покупки *</Label><Input id="new-address" required value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Город, улица, дом — магазин" /></div>
      <div className="grid grid-cols-2 rounded-md bg-muted p-1 text-sm"><button type="button" className={`rounded px-3 py-1.5 ${receiptMode === "file" ? "bg-card font-semibold" : "text-muted-foreground"}`} onClick={() => setReceiptMode("file")}>Фото чека</button><button type="button" className={`rounded px-3 py-1.5 ${receiptMode === "link" ? "bg-card font-semibold" : "text-muted-foreground"}`} onClick={() => setReceiptMode("link")}>Ссылка на чек</button></div>
      {receiptMode === "file" ? <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed p-3 text-sm"><span className="min-w-0 truncate">{receipt ? receipt.name : "Прикрепить фото или PDF чека *"}</span><input type="file" accept="image/*,application/pdf" capture="environment" className="hidden" onChange={(event) => setReceipt(event.target.files?.[0] ?? null)} /></label> : <div className="space-y-1"><Label htmlFor="new-receipt">Прямая HTTPS-ссылка на чек *</Label><Input id="new-receipt" type="url" placeholder="https://…" value={receiptLink} onChange={(event) => setReceiptLink(event.target.value)} /></div>}
      <div className="flex gap-2"><Button className="flex-1" disabled={!valid || saving}>{saving ? "Сохраняем…" : existing ? "Перезаписать и добавить чек" : "Добавить товар"}</Button>{onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Отмена</Button>}</div>
    </form>
  );
}
