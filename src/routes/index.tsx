import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

export const Route = createFileRoute("/")({
  component: Index,
});

type PriceRecord = {
  id: string;
  price: number;
  address: string;
  date: string;
  receiptUrl: string;
};

type Product = {
  barcode: string;
  name: string;
  photoUrl?: string;
  prices: PriceRecord[];
};

const demo: Product[] = [
  {
    barcode: "4607001771234",
    name: "Молоко «Простоквашино» 2,5%, 930 мл",
    prices: [
      { id: "a", price: 94.9, address: "ул. Ленина, 12 — Пятёрочка", date: "2026-12-10", receiptUrl: "" },
      { id: "b", price: 109.0, address: "пр. Мира, 45 — Перекрёсток", date: "2026-12-08", receiptUrl: "" },
    ],
  },
  {
    barcode: "4600494001234",
    name: "Хлеб «Бородинский», 400 г",
    prices: [{ id: "c", price: 62.5, address: "ул. Садовая, 3 — Магнит", date: "2026-12-11", receiptUrl: "" }],
  },
];

const rub = (n: number) => n.toLocaleString("ru-RU", { style: "currency", currency: "RUB" });
const fmtDate = (d: string) => new Date(d).toLocaleDateString("ru-RU");

function Index() {
  const [products, setProducts] = useState<Product[]>(demo);
  const [query, setQuery] = useState("");
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);

  const open = products.find((p) => p.barcode === openCode) ?? null;
  const update = (code: string, fn: (p: Product) => Product) =>
    setProducts((all) => all.map((p) => (p.barcode === code ? fn(p) : p)));

  const onScanned = (code: string) => {
    setScanOpen(false);
    if (!products.some((p) => p.barcode === code)) {
      setProducts((all) => [{ barcode: code, name: "", prices: [] }, ...all]);
    }
    setOpenCode(code);
  };

  const list = products.filter(
    (p) => p.name.toLowerCase().includes(query.toLowerCase()) || p.barcode.includes(query),
  );

  return (
    <div className="mx-auto min-h-screen max-w-2xl px-4 pb-28 pt-6">
      <header className="mb-6">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">каталог цен</p>
        <h1 className="text-4xl font-extrabold tracking-tight">Ценник</h1>
        <p className="mt-1 text-sm text-muted-foreground">Каждая цена подтверждена чеком и адресом.</p>
      </header>

      <Input
        placeholder="Поиск по названию или штрихкоду"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="mb-4 bg-card"
      />

      <ul className="space-y-3">
        {list.map((p) => {
          const min = p.prices.length ? Math.min(...p.prices.map((r) => r.price)) : null;
          return (
            <li key={p.barcode}>
              <button
                onClick={() => setOpenCode(p.barcode)}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary"
              >
                <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                  {p.photoUrl ? (
                    <img src={p.photoUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <Barcode small />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{p.name || "Без названия"}</p>
                  <p className="font-mono text-xs text-muted-foreground">{p.barcode}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.prices.length} {p.prices.length === 1 ? "чек" : "чеков"}
                  </p>
                </div>
                <div className="text-right">
                  {min !== null ? (
                    <>
                      <p className="text-xs text-muted-foreground">от</p>
                      <p className="font-mono font-semibold text-primary">{rub(min)}</p>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">нет цен</p>
                  )}
                </div>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <p className="py-10 text-center text-muted-foreground">Ничего не найдено</p>}
      </ul>

      <div className="fixed inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-background via-background to-transparent p-4">
        <Button size="lg" className="h-14 w-full max-w-md text-base font-bold" onClick={() => setScanOpen(true)}>
          <Barcode small invert /> Сканировать штрихкод
        </Button>
      </div>

      <ScanSheet open={scanOpen} onClose={() => setScanOpen(false)} onCode={onScanned} />

      <Sheet open={!!open} onOpenChange={(v) => !v && setOpenCode(null)}>
        <SheetContent side="bottom" className="max-h-[92vh] overflow-y-auto rounded-t-2xl">
          {open && <ProductDetail product={open} onChange={(fn) => update(open.barcode, fn)} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ScanSheet({ open, onClose, onCode }: { open: boolean; onClose: () => void; onCode: (c: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [manual, setManual] = useState("");
  const [camError, setCamError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let stopped = false;
    setCamError(null);
    const Detector = (window as unknown as { BarcodeDetector?: new (o: unknown) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" } })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play();
        }
        if (!Detector) {
          setCamError("Этот браузер не распознаёт штрихкоды с камеры — введите код вручную.");
          return;
        }
        const det = new Detector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"] });
        const tick = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const r = await det.detect(videoRef.current);
            const code = r[0]?.rawValue;
            if (code) return onCode(code);
          } catch {
            /* кадр не готов */
          }
          timer = window.setTimeout(tick, 300);
        };
        void tick();
      })
      .catch(() => setCamError("Нет доступа к камере — введите код вручную."));
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onCode]);

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="bottom" className="rounded-t-2xl">
        <SheetHeader>
          <SheetTitle>Наведите камеру на штрихкод</SheetTitle>
        </SheetHeader>
        <div className="relative mx-4 aspect-[4/3] overflow-hidden rounded-lg bg-foreground">
          <video ref={videoRef} muted playsInline className="size-full object-cover" />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-primary shadow-[0_0_12px_var(--primary)]" />
        </div>
        {camError && <p className="mx-4 text-sm text-muted-foreground">{camError}</p>}
        <form
          className="flex gap-2 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) {
              onCode(manual.trim());
              setManual("");
            }
          }}
        >
          <Input inputMode="numeric" placeholder="Или введите код" value={manual} onChange={(e) => setManual(e.target.value)} className="font-mono" />
          <Button type="submit">Готово</Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function ProductDetail({ product, onChange }: { product: Product; onChange: (fn: (p: Product) => Product) => void }) {
  const [adding, setAdding] = useState(product.prices.length === 0);
  const sorted = [...product.prices].sort((a, b) => a.price - b.price);

  return (
    <div className="space-y-5 p-4">
      <SheetHeader className="p-0">
        <SheetTitle className="font-mono text-sm text-muted-foreground">{product.barcode}</SheetTitle>
      </SheetHeader>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
        <label className="flex size-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed bg-muted text-center text-xs text-muted-foreground">
          {product.photoUrl ? <img src={product.photoUrl} alt="" className="size-full object-cover" /> : "＋ Фото товара"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onChange((p) => ({ ...p, photoUrl: URL.createObjectURL(f) }));
            }}
          />
        </label>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="pname">Название</Label>
          <Input id="pname" value={product.name} placeholder="Например, Молоко 2,5%" onChange={(e) => onChange((p) => ({ ...p, name: e.target.value }))} />
        </div>
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-bold">Цены по чекам</h3>
          {!adding && (
            <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
              + Добавить цену
            </Button>
          )}
        </div>
        {adding && (
          <AddPrice
            onCancel={() => setAdding(false)}
            onSave={(r) => {
              onChange((p) => ({ ...p, prices: [r, ...p.prices] }));
              setAdding(false);
            }}
          />
        )}
        <ul className="mt-3 space-y-2">
          {sorted.map((r, i) => (
            <li key={r.id} className="receipt grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-md border bg-card p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{r.address}</p>
                <p className="font-mono text-xs text-muted-foreground">чек от {fmtDate(r.date)}</p>
                {r.receiptUrl ? (
                  <a href={r.receiptUrl} target="_blank" rel="noreferrer" className="text-xs text-primary underline">
                    Смотреть чек
                  </a>
                ) : (
                  <span className="text-xs text-muted-foreground">чек приложен</span>
                )}
              </div>
              <div className="text-right">
                <p className="font-mono text-lg font-semibold">{rub(r.price)}</p>
                {i === 0 && sorted.length > 1 && (
                  <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-foreground">дешевле всех</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function AddPrice({ onSave, onCancel }: { onSave: (r: PriceRecord) => void; onCancel: () => void }) {
  const [price, setPrice] = useState("");
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const valid = Number(price.replace(",", ".")) > 0 && address.trim() && date && receipt;

  return (
    <form
      className="space-y-3 rounded-lg border-2 border-primary/40 bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || !receipt) return;
        onSave({
          id: crypto.randomUUID(),
          price: Number(price.replace(",", ".")),
          address: address.trim(),
          date,
          receiptUrl: URL.createObjectURL(receipt),
        });
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="price">Цена, ₽</Label>
          <Input id="price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="font-mono" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="date">Дата с чека</Label>
          <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="addr">Адрес продажи</Label>
        <Input id="addr" placeholder="Город, улица, дом — магазин" value={address} onChange={(e) => setAddress(e.target.value)} />
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed p-3 text-sm">
        <span className="font-mono text-xl">🧾</span>
        <span className="min-w-0 truncate">{receipt ? receipt.name : "Прикрепить фото чека (обязательно)"}</span>
        <input type="file" accept="image/*,application/pdf" capture="environment" className="hidden" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
      </label>
      <div className="flex gap-2">
        <Button type="submit" disabled={!valid} className="flex-1">
          Сохранить цену
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Отмена
        </Button>
      </div>
    </form>
  );
}

function Barcode({ small, invert }: { small?: boolean; invert?: boolean }) {
  const bars = [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2];
  return (
    <span className={`flex items-stretch gap-[2px] ${small ? "h-5" : "h-10"}`}>
      {bars.map((w, i) => (
        <span key={i} style={{ width: w }} className={invert ? "bg-primary-foreground" : "bg-foreground/70"} />
      ))}
    </span>
  );
}
