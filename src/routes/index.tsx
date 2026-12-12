import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toaster } from "@/components/ui/sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ценник — каталог цен с чеками" },
      { name: "description", content: "Единый каталог товаров и цен, подтверждённых чеками." },
    ],
  }),
  component: Index,
});

type PriceRecord = {
  id: string;
  price: number;
  address: string;
  sold_on: string;
  receipt_url: string;
};
type Product = {
  barcode: string;
  name: string;
  photo_url: string | null;
  prices: PriceRecord[];
};

const rub = (n: number) => n.toLocaleString("ru-RU", { style: "currency", currency: "RUB" });
const fmtDate = (d: string) => new Date(d).toLocaleDateString("ru-RU");

async function upload(file: File, folder: string) {
  const ext = file.name.split(".").pop() ?? "jpg";
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("not signed in");
  const path = `${u.user.id}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("photos").upload(path, file);
  if (error) throw error;
  return path;
}

function useSigned(path: string | null | undefined) {
  return useQuery({
    queryKey: ["signed", path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase.storage.from("photos").createSignedUrl(path ?? "", 3600);
      return data?.signedUrl ?? null;
    },
  }).data;
}

function Photo({ path, className }: { path: string | null; className?: string }) {
  const url = useSigned(path);
  return url ? <img src={url} alt="" className={className} /> : null;
}

function useSession() {
  return useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (!user) return { user: null, isModerator: false, isMember: false };
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
      return {
        user,
        isModerator: !!roles?.some((r) => r.role === "moderator"),
        isMember: !!roles?.length,
      };
    },
  });
}

function Index() {
  const qc = useQueryClient();
  const session = useSession().data;
  const [query, setQuery] = useState("");
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const signedIn = !!session?.isMember;
  const productsQ = useQuery({
    queryKey: ["products", signedIn],
    enabled: signedIn,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select(signedIn ? "barcode, name, photo_url, prices(id, price, address, sold_on, receipt_url)" : "barcode, name, photo_url")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as unknown as Product[]).map((p) => ({ ...p, prices: p.prices ?? [] }));
    },
  });
  const products = productsQ.data ?? [];
  const open = products.find((p) => p.barcode === openCode) ?? null;

  const onScanned = async (code: string) => {
    setScanOpen(false);
    if (!products.some((p) => p.barcode === code)) {
      const { error } = await supabase.from("products").insert({ barcode: code });
      if (error && error.code !== "23505") {
        toast.error("Не удалось добавить товар");
        return;
      }
      await qc.invalidateQueries({ queryKey: ["products"] });
    }
    setOpenCode(code);
  };

  const list = products.filter(
    (p) => p.name.toLowerCase().includes(query.toLowerCase()) || p.barcode.includes(query),
  );

  return (
    <div className="mx-auto min-h-screen max-w-2xl px-4 pb-28 pt-6">
      <Toaster />
      <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">каталог цен</p>
          <h1 className="text-4xl font-extrabold tracking-tight">Ценник</h1>
          <p className="mt-1 text-sm text-muted-foreground">Каждая цена подтверждена чеком и адресом.</p>
        </div>
        {session?.user ? (
          <div className="text-right">
            {session.isModerator && (
              <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary-foreground">модератор</span>
            )}
            <Button variant="ghost" size="sm" onClick={() => void supabase.auth.signOut()}>
              Выйти
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setAuthOpen(true)}>
            Войти
          </Button>
        )}
      </header>

      <Input
        placeholder="Поиск по названию или штрихкоду"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="mb-4 bg-card"
      />

      {session?.user && !signedIn && (
        <div className="rounded-lg border bg-card p-6 text-center">
          <p className="font-semibold">Заявка отправлена модератору</p>
          <p className="mt-1 text-sm text-muted-foreground">Каталог откроется, как только модератор одобрит ваш доступ.</p>
        </div>
      )}
      {session?.isModerator && <Requests />}
      {session && !session.user && (
        <div className="rounded-lg border bg-card p-6 text-center">
          <p className="mb-3 font-semibold">Войдите, чтобы открыть каталог товаров и цен</p>
          <Button onClick={() => setAuthOpen(true)}>Войти</Button>
        </div>
      )}
      {productsQ.isLoading && signedIn && <p className="py-10 text-center text-muted-foreground">Загрузка…</p>}
      <ul className="space-y-3">
        {list.map((p) => {
          const min = p.prices.length ? Math.min(...p.prices.map((r) => Number(r.price))) : null;
          return (
            <li key={p.barcode}>
              <button
                onClick={() => setOpenCode(p.barcode)}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary"
              >
                <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                  {p.photo_url ? <Photo path={p.photo_url} className="size-full object-cover" /> : <Barcode small />}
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
                    <p className="text-xs text-muted-foreground">{signedIn ? "нет цен" : "войдите, чтобы видеть цены"}</p>
                  )}
                </div>
              </button>
            </li>
          );
        })}
        {signedIn && !productsQ.isLoading && list.length === 0 && (
          <p className="py-10 text-center text-muted-foreground">
            {products.length ? "Ничего не найдено" : "Каталог пуст — отсканируйте первый товар"}
          </p>
        )}
      </ul>

      <div className="fixed inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-background via-background to-transparent p-4">
        <Button
          size="lg"
          className="h-14 w-full max-w-md text-base font-bold"
          disabled={!!session?.user && !signedIn}
          onClick={() => (session?.user ? setScanOpen(true) : setAuthOpen(true))}
        >
          <Barcode small invert /> Сканировать штрихкод
        </Button>
      </div>

      <ScanSheet open={scanOpen} onClose={() => setScanOpen(false)} onCode={(c) => void onScanned(c)} />
      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />

      <Sheet open={!!open} onOpenChange={(v) => !v && setOpenCode(null)}>
        <SheetContent side="bottom" className="max-h-[92vh] overflow-y-auto rounded-t-2xl">
          {open && (
            <ProductDetail
              product={open}
              signedIn={signedIn}
              isModerator={!!session?.isModerator}
              onNeedAuth={() => setAuthOpen(true)}
              onDeleted={() => setOpenCode(null)}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Requests() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["requests"],
    queryFn: async () => {
      const { data, error } = await supabase.from("access_requests").select("user_id, email, created_at").order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const approve = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("approve_member", { _user_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["requests"] });
      toast.success("Доступ открыт");
    },
    onError: () => toast.error("Не удалось одобрить"),
  });
  if (!q.data?.length) return null;
  return (
    <section className="mb-4 rounded-lg border-2 border-primary/40 bg-card p-4">
      <h2 className="mb-2 font-bold">Заявки на доступ</h2>
      <ul className="space-y-2">
        {q.data.map((r) => (
          <li key={r.user_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <span className="truncate text-sm">{r.email ?? "без почты"}</span>
            <Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate(r.user_id)}>
              Одобрить
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AuthSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const signIn = async (provider: "google" | "lovable") => {
    const r = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
    if (r.error) toast.error("Не удалось войти");
    else if (!r.redirected) onClose();
  };
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="bottom" className="rounded-t-2xl">
        <SheetHeader>
          <SheetTitle>Войдите, чтобы добавлять товары и цены</SheetTitle>
        </SheetHeader>
        <div className="grid gap-2 p-4">
          <Button variant="outline" onClick={() => void signIn("google")}>
            Продолжить с Google
          </Button>
          <Button variant="outline" onClick={() => void signIn("lovable")}>
            <LovableMark />
            Продолжить с Lovable
          </Button>
        </div>
      </SheetContent>
    </Sheet>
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

function ProductDetail({
  product,
  signedIn,
  isModerator,
  onNeedAuth,
  onDeleted,
}: {
  product: Product;
  signedIn: boolean;
  isModerator: boolean;
  onNeedAuth: () => void;
  onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState(product.name);
  const sorted = [...product.prices].sort((a, b) => Number(a.price) - Number(b.price));
  const refresh = () => qc.invalidateQueries({ queryKey: ["products"] });

  const saveName = async () => {
    if (name === product.name) return;
    const { error } = await supabase.from("products").update({ name: name.trim() }).eq("barcode", product.barcode);
    if (error) toast.error("Не удалось сохранить название");
    else void refresh();
  };

  const setPhoto = async (f: File) => {
    try {
      const path = await upload(f, "products");
      const { error } = await supabase.from("products").update({ photo_url: path }).eq("barcode", product.barcode);
      if (error) throw error;
      void refresh();
    } catch {
      toast.error("Не удалось загрузить фото");
    }
  };

  const delProduct = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("products").delete().eq("barcode", product.barcode);
      if (error) throw error;
    },
    onSuccess: () => {
      void refresh();
      onDeleted();
      toast.success("Товар удалён");
    },
    onError: () => toast.error("Удалять может только модератор"),
  });

  const delPrice = async (id: string) => {
    const { error } = await supabase.from("prices").delete().eq("id", id);
    if (error) toast.error("Удалять может только модератор");
    else void refresh();
  };

  return (
    <div className="space-y-5 p-4">
      <SheetHeader className="p-0">
        <SheetTitle className="font-mono text-sm text-muted-foreground">{product.barcode}</SheetTitle>
      </SheetHeader>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
        <label className="flex size-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed bg-muted text-center text-xs text-muted-foreground">
          {product.photo_url ? <Photo path={product.photo_url} className="size-full object-cover" /> : "＋ Фото товара"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            disabled={!signedIn}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void setPhoto(f);
            }}
          />
        </label>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="pname">Название</Label>
          <Input
            id="pname"
            value={name}
            disabled={!signedIn}
            placeholder="Например, Молоко 2,5%"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void saveName()}
          />
        </div>
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-bold">Цены по чекам</h3>
          {!adding && (
            <Button variant="outline" size="sm" onClick={() => (signedIn ? setAdding(true) : onNeedAuth())}>
              + Добавить цену
            </Button>
          )}
        </div>
        {adding && (
          <AddPrice
            barcode={product.barcode}
            onCancel={() => setAdding(false)}
            onSaved={() => {
              void refresh();
              setAdding(false);
            }}
          />
        )}
        {sorted.length === 0 && !adding && <p className="text-sm text-muted-foreground">{signedIn ? "Пока нет ни одной цены." : "Войдите, чтобы видеть цены и чеки."}</p>}
        <ul className="mt-3 space-y-2">
          {sorted.map((r, i) => (
            <PriceRow key={r.id} r={r} cheapest={i === 0 && sorted.length > 1} canDelete={isModerator} onDelete={() => void delPrice(r.id)} />
          ))}
        </ul>
      </section>

      {isModerator && (
        <Button
          variant="destructive"
          className="w-full"
          disabled={delProduct.isPending}
          onClick={() => {
            if (confirm("Удалить товар и все его цены?")) delProduct.mutate();
          }}
        >
          Удалить товар (модератор)
        </Button>
      )}
    </div>
  );
}

function PriceRow({ r, cheapest, canDelete, onDelete }: { r: PriceRecord; cheapest: boolean; canDelete: boolean; onDelete: () => void }) {
  const receipt = useSigned(r.receipt_url);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-md border bg-card p-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{r.address}</p>
        <p className="font-mono text-xs text-muted-foreground">чек от {fmtDate(r.sold_on)}</p>
        <div className="flex gap-3">
          {receipt && (
            <a href={receipt} target="_blank" rel="noreferrer" className="text-xs text-primary underline">
              Смотреть чек
            </a>
          )}
          {canDelete && (
            <button onClick={onDelete} className="text-xs text-destructive underline">
              Удалить
            </button>
          )}
        </div>
      </div>
      <div className="text-right">
        <p className="font-mono text-lg font-semibold">{rub(Number(r.price))}</p>
        {cheapest && (
          <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-foreground">дешевле всех</span>
        )}
      </div>
    </li>
  );
}

function AddPrice({ barcode, onSaved, onCancel }: { barcode: string; onSaved: () => void; onCancel: () => void }) {
  const [price, setPrice] = useState("");
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const num = Number(price.replace(",", "."));
  const valid = num > 0 && address.trim() && date && receipt;

  return (
    <form
      className="space-y-3 rounded-lg border-2 border-primary/40 bg-card p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || !receipt) return;
        setSaving(true);
        try {
          const path = await upload(receipt, "receipts");
          const { error } = await supabase
            .from("prices")
            .insert({ product_barcode: barcode, price: num, address: address.trim(), sold_on: date, receipt_url: path });
          if (error) throw error;
          onSaved();
        } catch {
          toast.error("Не удалось сохранить цену");
        } finally {
          setSaving(false);
        }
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
        <Button type="submit" disabled={!valid || saving} className="flex-1">
          {saving ? "Сохраняю…" : "Сохранить цену"}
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
