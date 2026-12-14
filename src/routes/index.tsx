// Общий каталог с нижними вкладками и редактируемым деревом категорий.

import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Folder, FolderOpen, Home, ListTree, Settings, Shield, Tag } from "lucide-react";
import { toast } from "sonner";
import { AccountSettings } from "@/components/account/AccountSettings";
import { AuthSheet } from "@/components/auth/AuthSheet";
import { NewProductForm } from "@/components/catalog/NewProductForm";
import { ProductDetail } from "@/components/catalog/ProductDetail";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { useSession } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";
import { PRODUCT_SELECT, Photo, categoryPath, rub, type Category, type Product } from "@/lib/catalog";
import { PRODUCT_EDITABLE_FIELDS, type ProductEditableField } from "@/lib/privileges";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ценник — каталог цен с чеками" },
      { name: "description", content: "Единый каталог товаров и цен, подтверждённых адресом, датой и чеком." },
      { property: "og:title", content: "Ценник — каталог цен с чеками" },
      { property: "og:description", content: "Общий каталог товаров, цен и подтверждающих чеков." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const queryClient = useQueryClient();
  const sessionQuery = useSession();
  const session = sessionQuery.data;
  const [activeTab, setActiveTab] = useState<"home" | "catalog" | "settings">("home");
  const [query, setQuery] = useState("");
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [newProductBarcode, setNewProductBarcode] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const signedIn = !!session?.isMember;

  const productsQuery = useQuery({
    queryKey: ["products"],
    enabled: signedIn,
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select(PRODUCT_SELECT).order("updated_at", { ascending: false }).limit(1000);
      if (error) throw error;
      return ((data ?? []) as unknown as Product[]).map((product) => ({ ...product, prices: product.prices ?? [] }));
    },
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    enabled: signedIn,
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("id, parent_id, name, sort_order").order("sort_order");
      if (error) throw error;
      return (data ?? []) as Category[];
    },
  });
  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const categories = categoriesQuery.data ?? [];
  const open = products.find((product) => product.barcode === openCode) ?? null;

  const onScanned = useCallback(async (code: string) => {
    setScanOpen(false);
    if (products.some((product) => product.barcode === code)) setOpenCode(code);
    else setNewProductBarcode(code);
  }, [products]);

  const list = products.filter((product) => product.name.toLowerCase().includes(query.toLowerCase()) || product.barcode.includes(query));
  const productsByCategory = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const product of list) {
      const key = product.category_id ?? "uncategorized";
      map.set(key, [...(map.get(key) ?? []), product]);
    }
    return map;
  }, [list]);

  return (
    <div className="mx-auto min-h-screen max-w-2xl px-4 pb-36 pt-6">
      <Toaster />
      <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{activeTab === "home" ? "лента цен" : activeTab === "catalog" ? "дерево категорий" : "баллы и обращения"}</p>
          <h1 className="text-4xl font-extrabold tracking-tight">Ценник</h1>
          <p className="mt-1 text-sm text-muted-foreground">{activeTab === "home" ? "Каждая цена подтверждена чеком и адресом." : activeTab === "catalog" ? "Общее дерево категорий и раздел электроники." : "15 баллов за одобренный товар и связь с администрацией."}</p>
        </div>
        {session?.user ? (
          <div className="flex flex-col items-end gap-1 text-right">
            {session.isAdmin && <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary-foreground">администратор</span>}
            {!session.isAdmin && session.isModerator && <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary-foreground">модератор</span>}
            {session.isModerator && <Link to="/admin" className="inline-flex items-center gap-1 text-xs font-semibold text-primary"><Shield className="size-3.5" /> Управление</Link>}
            <Button variant="ghost" size="sm" onClick={() => void supabase.auth.signOut()}>Выйти</Button>
          </div>
        ) : <Button variant="outline" size="sm" onClick={() => setAuthOpen(true)}>Войти</Button>}
      </header>

      <Input placeholder="Поиск по названию или штрихкоду" value={query} onChange={(event) => setQuery(event.target.value)} className="mb-4 bg-card" />

      {session?.user && session.blocked && <div className="rounded-lg border border-destructive bg-card p-6 text-center"><p className="font-semibold">Учётная запись заблокирована</p><p className="mt-1 text-sm text-muted-foreground">Доступ к каталогу и изменениям закрыт администратором.</p></div>}
      {session?.user && !session.blocked && !signedIn && <div className="rounded-lg border bg-card p-6 text-center"><p className="font-semibold">Заявка отправлена модератору</p><p className="mt-1 text-sm text-muted-foreground">Каталог откроется после одобрения доступа.</p></div>}
      {session?.canEdit === false && signedIn && !session.blocked && <div className="mb-4 rounded-lg border bg-card p-3 text-center text-sm text-muted-foreground">Вам временно запрещено редактирование{session.mutedUntil ? ` до ${new Date(session.mutedUntil).toLocaleString("ru-RU")}` : ""}.</div>}
      {session?.isModerator && <Requests />}
      {session && !session.user && <div className="rounded-lg border bg-card p-6 text-center"><p className="mb-3 font-semibold">Войдите, чтобы открыть каталог товаров и цен</p><Button onClick={() => setAuthOpen(true)}>Войти или зарегистрироваться</Button></div>}
      {productsQuery.isLoading && signedIn && <p className="py-10 text-center text-muted-foreground">Загрузка…</p>}
      {productsQuery.error && <p className="rounded-lg border border-destructive p-4 text-center text-sm text-destructive">Не удалось загрузить каталог. Обновите страницу.</p>}

      {signedIn && activeTab === "settings" && <AccountSettings />}
      {signedIn && activeTab !== "settings" && (activeTab === "home" ? (
        <ul className="space-y-3">
          {list.map((product) => {
            const min = product.prices.length ? Math.min(...product.prices.map((record) => Number(record.price))) : null;
            return <li key={product.barcode}><button onClick={() => setOpenCode(product.barcode)} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary"><div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">{product.photo_url ? <Photo path={product.photo_url} className="size-full object-cover" /> : <Barcode small />}</div><div className="min-w-0"><p className="truncate font-semibold">{product.name || "Без названия"}</p><p className="truncate text-xs text-primary/80">{categoryPath(product.category_id, categories)}</p><p className="font-mono text-[11px] text-muted-foreground">{product.barcode} · {product.prices.length} чеков</p></div><div className="text-right">{min !== null ? <><p className="text-xs text-muted-foreground">от</p><p className="font-mono font-semibold text-primary">{rub(min)}</p></> : <p className="text-xs text-muted-foreground">нет цен</p>}</div></button></li>;
          })}
          {!productsQuery.isLoading && !list.length && <p className="py-10 text-center text-muted-foreground">{products.length ? "Ничего не найдено" : "Каталог пуст — отсканируйте первый товар"}</p>}
        </ul>
      ) : <CatalogTreeView categories={categories} productsByCategory={productsByCategory} searchQuery={query} onSelectProduct={setOpenCode} />)}

      <div className="pointer-events-none fixed inset-x-0 bottom-16 z-20 flex justify-center bg-gradient-to-t from-background via-background/90 to-transparent px-4 pb-3 pt-4">
        <Button size="lg" className="pointer-events-auto h-12 w-full max-w-md text-base font-bold shadow-md" disabled={!!session?.user && !signedIn} onClick={() => { if (!session?.user) setAuthOpen(true); else if (!session.canEdit) toast.error("Добавление временно запрещено"); else setScanOpen(true); }}><Barcode small invert /> Сканировать штрихкод</Button>
      </div>
      <nav aria-label="Основная навигация" className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80"><div className="mx-auto grid h-16 max-w-2xl grid-cols-3"><button type="button" onClick={() => setActiveTab("home")} className={`flex flex-col items-center justify-center gap-1 text-xs font-medium ${activeTab === "home" ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}><Home className="size-5" /><span>Главная</span></button><button type="button" onClick={() => setActiveTab("catalog")} className={`flex flex-col items-center justify-center gap-1 text-xs font-medium ${activeTab === "catalog" ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}><ListTree className="size-5" /><span>Каталог</span></button><button type="button" onClick={() => setActiveTab("settings")} className={`flex flex-col items-center justify-center gap-1 text-xs font-medium ${activeTab === "settings" ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}><Settings className="size-5" /><span>Настройки</span></button></div></nav>

      <ScanSheet open={scanOpen} onClose={() => setScanOpen(false)} onCode={(code) => void onScanned(code)} />
      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
      <Sheet open={newProductBarcode !== null} onOpenChange={(value) => !value && setNewProductBarcode(null)}><SheetContent side="bottom" className="max-h-[94vh] overflow-y-auto rounded-t-2xl"><SheetHeader><SheetTitle>Добавление товара</SheetTitle></SheetHeader>{newProductBarcode !== null && <NewProductForm initialBarcode={newProductBarcode} categories={categories} existingProducts={products} onExisting={(code) => { setNewProductBarcode(null); setOpenCode(code); }} onCancel={() => setNewProductBarcode(null)} onSaved={async () => { const code = newProductBarcode; await queryClient.invalidateQueries({ queryKey: ["products"] }); await queryClient.invalidateQueries({ queryKey: ["my-approved-products"] }); setNewProductBarcode(null); if (code) setOpenCode(code); }} />}</SheetContent></Sheet>
      <Sheet open={!!open} onOpenChange={(value) => !value && setOpenCode(null)}><SheetContent side="bottom" className="max-h-[92vh] overflow-y-auto rounded-t-2xl"><SheetHeader><SheetTitle>Товар</SheetTitle></SheetHeader>{open && <ProductDetail key={open.barcode} product={open} categories={categories} canEdit={!!session?.canEdit} isStaff={!!session?.isModerator} canDelete={!!session?.isAdmin || !!session?.privileges?.delete_products} canDeletePrices={!!session?.isAdmin || !!session?.privileges?.delete_prices} canLock={!!session?.isAdmin || !!session?.privileges?.lock_product_fields} editableFields={session?.isAdmin ? [...PRODUCT_EDITABLE_FIELDS] : session?.isModerator ? session.privileges?.edit_products ? session.privileges.editable_fields as ProductEditableField[] : [] : [...PRODUCT_EDITABLE_FIELDS]} allCategories={!!session?.isAdmin || !session?.isModerator || !!session.privileges?.all_categories} editableCategoryIds={session?.categoryPrivileges ?? []} onNeedAuth={() => session?.user ? toast.error("Изменения сейчас запрещены") : setAuthOpen(true)} onDeleted={() => setOpenCode(null)} />}</SheetContent></Sheet>
    </div>
  );
}

type TreeNode = Category & { children: TreeNode[] };

function CatalogTreeView({ categories, productsByCategory, searchQuery, onSelectProduct }: { categories: Category[]; productsByCategory: Map<string, Product[]>; searchQuery: string; onSelectProduct: (barcode: string) => void }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [onlyNonEmpty, setOnlyNonEmpty] = useState(false);
  const tree = useMemo(() => {
    const nodes = new Map<string, TreeNode>(categories.map((category) => [category.id, { ...category, children: [] }]));
    const roots: TreeNode[] = [];
    for (const node of nodes.values()) {
      const parent = node.parent_id ? nodes.get(node.parent_id) : null;
      if (parent) parent.children.push(node); else roots.push(node);
    }
    if ((productsByCategory.get("uncategorized")?.length ?? 0) > 0) roots.push({ id: "uncategorized", parent_id: null, name: "Без категории", sort_order: 9999, children: [] });
    const sort = (items: TreeNode[]) => { items.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "ru")); items.forEach((item) => sort(item.children)); };
    sort(roots);
    return roots;
  }, [categories, productsByCategory]);

  const count = (node: TreeNode): number => (productsByCategory.get(node.id)?.length ?? 0) + node.children.reduce((sum, child) => sum + count(child), 0);
  const setAll = (value: boolean) => { const next: Record<string, boolean> = {}; const walk = (nodes: TreeNode[]) => nodes.forEach((node) => { next[node.id] = value; walk(node.children); }); walk(tree); setExpanded(next); };
  const renderNode = (node: TreeNode, depth: number): React.ReactNode => {
    const direct = productsByCategory.get(node.id) ?? [];
    const total = count(node);
    const searching = !!searchQuery.trim();
    if ((onlyNonEmpty || searching) && total === 0) return null;
    const isOpen = searching || !!expanded[node.id];
    return <div key={node.id} className={depth ? "ml-3.5 border-l border-border pl-3" : ""}><button type="button" onClick={() => setExpanded((previous) => ({ ...previous, [node.id]: !previous[node.id] }))} className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left hover:bg-muted/70"><span className="flex min-w-0 items-center gap-2">{node.children.length || direct.length ? isOpen ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" /> : <span className="size-4" />}{node.children.length ? isOpen ? <FolderOpen className="size-4 text-primary" /> : <Folder className="size-4 text-primary/80" /> : <Tag className="size-3.5 text-accent-foreground" />}<span className={`truncate ${depth === 0 ? "font-bold" : "text-sm font-medium"}`}>{node.name}</span></span><span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{total}</span></button>{isOpen && <div className="mt-1 space-y-1">{node.children.map((child) => renderNode(child, depth + 1))}{direct.length > 0 && <ul className="ml-3.5 space-y-1.5 border-l border-primary/30 py-1 pl-3">{direct.map((product) => <li key={product.barcode}><button type="button" onClick={() => onSelectProduct(product.barcode)} className="flex w-full items-center justify-between gap-2 rounded-md border bg-card px-3 py-2 text-left text-sm hover:border-primary"><div className="min-w-0"><p className="truncate font-medium">{product.name || "Без названия"}</p><p className="font-mono text-[11px] text-muted-foreground">{product.barcode}</p></div><span className="text-xs text-muted-foreground">{product.prices.length} чеков</span></button></li>)}</ul>}</div>}</div>;
  };
  return <section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-2.5 text-xs"><div><Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setAll(true)}>Развернуть всё</Button><Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setAll(false)}>Свернуть всё</Button></div><button type="button" onClick={() => setOnlyNonEmpty((value) => !value)} className={`rounded-md px-2.5 py-1 font-medium ${onlyNonEmpty ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{onlyNonEmpty ? "Только с товарами" : "Все разделы"}</button></div><div className="space-y-2 rounded-lg border bg-card p-3">{tree.map((node) => renderNode(node, 0))}</div></section>;
}

function Requests() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["requests"], queryFn: async () => { const { data, error } = await supabase.from("access_requests").select("user_id, email, created_at").order("created_at", { ascending: false }).limit(100); if (error) throw error; return data ?? []; } });
  const approve = useMutation({ mutationFn: async (id: string) => { const { error } = await supabase.rpc("approve_member", { _user_id: id }); if (error) throw error; }, onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["requests"] }); toast.success("Доступ открыт"); }, onError: () => toast.error("Не удалось одобрить") });
  if (!query.data?.length) return null;
  return <section className="mb-4 rounded-lg border-2 border-primary/40 bg-card p-4"><h2 className="mb-2 font-bold">Заявки на доступ</h2><ul className="space-y-2">{query.data.map((request) => <li key={request.user_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><span className="truncate text-sm">{request.email ?? "без почты"}</span><Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate(request.user_id)}>Одобрить</Button></li>)}</ul></section>;
}

function ScanSheet({ open, onClose, onCode }: { open: boolean; onClose: () => void; onCode: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [manual, setManual] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let stopped = false;
    setCameraError(null);
    const Detector = (window as unknown as { BarcodeDetector?: new (options: unknown) => { detect: (video: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" } }).then((value) => {
      if (stopped) return value.getTracks().forEach((track) => track.stop());
      stream = value;
      if (videoRef.current) { videoRef.current.srcObject = value; void videoRef.current.play(); }
      if (!Detector) { setCameraError("Браузер не распознаёт штрихкоды с камеры — введите код вручную."); return; }
      const detector = new Detector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"] });
      const tick = async () => {
        if (stopped || !videoRef.current) return;
        try { const result = await detector.detect(videoRef.current); const code = result[0]?.rawValue; if (code) return onCode(code); } catch { /* кадр ещё не готов */ }
        timer = window.setTimeout(tick, 300);
      };
      void tick();
    }).catch(() => setCameraError("Нет доступа к камере — введите код вручную."));
    return () => { stopped = true; window.clearTimeout(timer); stream?.getTracks().forEach((track) => track.stop()); };
  }, [open, onCode]);
  return <Sheet open={open} onOpenChange={(value) => !value && onClose()}><SheetContent side="bottom" className="rounded-t-2xl"><SheetHeader><SheetTitle>Наведите камеру на штрихкод</SheetTitle></SheetHeader><div className="relative mx-4 aspect-[4/3] overflow-hidden rounded-lg bg-foreground"><video ref={videoRef} muted playsInline className="size-full object-cover" /><div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-primary shadow-[0_0_12px_var(--primary)]" /></div>{cameraError && <p className="mx-4 text-sm text-muted-foreground">{cameraError}</p>}<form className="flex gap-2 p-4" onSubmit={(event) => { event.preventDefault(); if (manual.trim()) { onCode(manual.trim()); setManual(""); } }}><Input inputMode="numeric" placeholder="Или введите код" value={manual} onChange={(event) => setManual(event.target.value)} className="font-mono" /><Button type="submit">Готово</Button></form></SheetContent></Sheet>;
}

function Barcode({ small, invert }: { small?: boolean; invert?: boolean }) {
  const bars = [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2];
  return <span className={`flex items-stretch gap-[2px] ${small ? "h-5" : "h-10"}`}>{bars.map((width, index) => <span key={index} style={{ width }} className={invert ? "bg-primary-foreground" : "bg-foreground/70"} />)}</span>;
}
