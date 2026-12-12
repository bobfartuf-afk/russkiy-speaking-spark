import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ClipboardCheck, ListTree, Package, Settings, Shield, Users } from "lucide-react";
import { toast } from "sonner";
import { AuthSheet } from "@/components/auth/AuthSheet";
import { ProductDetail } from "@/components/catalog/ProductDetail";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { useSession } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";
import { PRODUCT_SELECT, categoryPath, type Category, type Product } from "@/lib/catalog";
import { DEFAULT_PRODUCT_DAILY_LIMIT } from "@/lib/catalog-rules";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Панель управления — Ценник" },
      { name: "description", content: "Управление каталогом, правками, пользователями и правилами Ценника." },
      { property: "og:title", content: "Панель управления — Ценник" },
      { property: "og:description", content: "Модерация каталога и управление участниками." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

type Tab = "submissions" | "products" | "categories" | "users" | "settings";

function AdminPage() {
  const sessionQuery = useSession();
  const session = sessionQuery.data;
  const [authOpen, setAuthOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("submissions");

  if (sessionQuery.isLoading || !session) return <div className="p-8 text-center text-muted-foreground">Загрузка…</div>;
  if (!session.user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <Shield className="size-12 text-primary" /><h1 className="text-2xl font-extrabold">Панель управления</h1>
        <p className="text-muted-foreground">Войдите в учётную запись администратора или модератора.</p>
        <Button onClick={() => setAuthOpen(true)}>Войти</Button><AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} /><Toaster />
      </main>
    );
  }
  if (!session.isModerator) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <Shield className="size-12 text-muted-foreground" /><h1 className="text-2xl font-extrabold">Недостаточно прав</h1>
        <p className="text-muted-foreground">Эта страница доступна только администратору и модераторам.</p>
        <Link to="/" className="text-primary underline">Вернуться в каталог</Link>
      </main>
    );
  }

  const tabs = [
    { id: "submissions" as const, label: "Правки", icon: ClipboardCheck },
    { id: "products" as const, label: "Товары", icon: Package },
    ...(session.isAdmin ? [
      { id: "categories" as const, label: "Категории", icon: ListTree },
      { id: "users" as const, label: "Пользователи", icon: Users },
      { id: "settings" as const, label: "Настройки", icon: Settings },
    ] : []),
  ];

  return (
    <div className="min-h-screen bg-background pb-12">
      <Toaster />
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5">
          <div><p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Ценник / управление</p><h1 className="text-2xl font-extrabold">Панель {session.isAdmin ? "администратора" : "модератора"}</h1></div>
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-primary"><ArrowLeft className="size-4" /> Каталог</Link>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-5 md:grid-cols-[190px_minmax(0,1fr)]">
        <nav className="flex gap-2 overflow-x-auto md:flex-col" aria-label="Разделы панели">
          {tabs.map((item) => <button key={item.id} onClick={() => setTab(item.id)} className={`flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium ${tab === item.id ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}><item.icon className="size-4" />{item.label}</button>)}
        </nav>
        <main className="min-w-0">
          {tab === "submissions" && <SubmissionsManager />}
          {tab === "products" && <ProductsManager />}
          {tab === "categories" && session.isAdmin && <CategoriesManager />}
          {tab === "users" && session.isAdmin && <UsersManager />}
          {tab === "settings" && session.isAdmin && <SettingsManager />}
        </main>
      </div>
    </div>
  );
}

function ProductsManager() {
  const queryClient = useQueryClient();
  const session = useSession().data;
  const [query, setQuery] = useState("");
  const [barcode, setBarcode] = useState("");
  const [name, setName] = useState("");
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
  const filtered = products.filter((product) => product.name.toLowerCase().includes(query.toLowerCase()) || product.barcode.includes(query));
  const selected = products.find((product) => product.barcode === openCode) ?? null;

  const addOrOverwrite = async (event: React.FormEvent) => {
    event.preventDefault();
    const code = barcode.trim();
    if (!code || !name.trim()) {
      toast.error("Укажите штрихкод и название");
      return;
    }
    const existing = products.find((product) => product.barcode === code);
    const { error } = existing
      ? await supabase.from("products").update({ name: name.trim(), updated_at: new Date().toISOString() }).eq("barcode", code)
      : await supabase.from("products").insert({ barcode: code, name: name.trim() });
    if (error) {
      toast.error("Не удалось сохранить товар");
      return;
    }
    toast.success(existing ? "Новые данные перезаписали товар" : "Товар добавлен");
    setBarcode(""); setName("");
    await queryClient.invalidateQueries({ queryKey: ["products"] });
  };

  return (
    <section className="space-y-5">
      <div><h2 className="text-xl font-bold">Товары</h2><p className="text-sm text-muted-foreground">При совпадении штрихкода новые данные перезаписывают карточку.</p></div>
      <form onSubmit={(event) => void addOrOverwrite(event)} className="grid gap-2 rounded-lg border bg-card p-4 sm:grid-cols-[1fr_1.5fr_auto]">
        <Input required placeholder="Штрихкод" value={barcode} onChange={(event) => setBarcode(event.target.value)} className="font-mono" />
        <Input required placeholder="Название товара" value={name} onChange={(event) => setName(event.target.value)} />
        <Button>Добавить / обновить</Button>
      </form>
      <Input placeholder="Поиск по названию или штрихкоду" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="overflow-hidden rounded-lg border bg-card">
        {filtered.map((product) => <button key={product.barcode} onClick={() => setOpenCode(product.barcode)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 border-b p-3 text-left last:border-0 hover:bg-muted/60"><span className="min-w-0"><span className="block truncate font-semibold">{product.name || "Без названия"}</span><span className="block font-mono text-xs text-muted-foreground">{product.barcode} · {categoryPath(product.category_id, categoriesQuery.data ?? [])}</span></span><span className="text-xs text-muted-foreground">{product.prices.length} чеков</span></button>)}
        {!productsQuery.isLoading && !filtered.length && <p className="p-8 text-center text-muted-foreground">Товары не найдены</p>}
      </div>
      <Sheet open={!!selected} onOpenChange={(value) => !value && setOpenCode(null)}><SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl"><SheetHeader><SheetTitle>Редактирование</SheetTitle></SheetHeader>{selected && <ProductDetail key={selected.barcode} product={selected} categories={categoriesQuery.data ?? []} canEdit isStaff canDelete={!!session?.isAdmin} onNeedAuth={() => undefined} onDeleted={() => setOpenCode(null)} />}</SheetContent></Sheet>
    </section>
  );
}

function CategoriesManager() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");
  const query = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("id, parent_id, name, sort_order").order("sort_order");
      if (error) throw error;
      return (data ?? []) as Category[];
    },
  });
  const categories = query.data ?? [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["categories"] });
  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase.from("categories").insert({ name: name.trim(), parent_id: parentId || null });
    if (error) {
      toast.error("Не удалось добавить категорию. Проверьте, нет ли дубля.");
      return;
    }
    setName(""); await refresh(); toast.success("Категория добавлена");
  };
  return (
    <section className="space-y-5"><div><h2 className="text-xl font-bold">Дерево каталога</h2><p className="text-sm text-muted-foreground">Добавляйте разделы, переименовывайте и удаляйте их. Товары удалённого раздела останутся без категории.</p></div>
      <form onSubmit={(event) => void add(event)} className="grid gap-2 rounded-lg border bg-card p-4 sm:grid-cols-[1fr_1fr_auto]"><Input required placeholder="Новая категория" value={name} onChange={(event) => setName(event.target.value)} /><select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={parentId} onChange={(event) => setParentId(event.target.value)}><option value="">Верхний уровень</option>{categories.map((category) => <option key={category.id} value={category.id}>{categoryPath(category.id, categories)}</option>)}</select><Button>Добавить</Button></form>
      <div className="space-y-2">{[...categories].sort((a, b) => categoryPath(a.id, categories).localeCompare(categoryPath(b.id, categories), "ru")).map((category) => <CategoryRow key={category.id} category={category} categories={categories} onChanged={refresh} />)}</div>
    </section>
  );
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

function SubmissionsManager() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["submissions"],
    queryFn: async () => {
      const [{ data: submissions, error }, { data: profiles }, { data: categories }] = await Promise.all([
        supabase.from("product_submissions").select("id, product_barcode, payload, created_at, submitted_by").eq("status", "pending").order("created_at", { ascending: false }).limit(200),
        supabase.from("profiles").select("user_id, nickname"),
        supabase.from("categories").select("id, parent_id, name, sort_order"),
      ]);
      if (error) throw error;
      return { submissions: submissions ?? [], profiles: profiles ?? [], categories: (categories ?? []) as Category[] };
    },
  });
  const review = async (id: string, approve: boolean) => {
    const { error } = await supabase.rpc("review_product_submission", { _id: id, _approve: approve });
    if (error) toast.error("Не удалось обработать правку"); else { toast.success(approve ? "Правка опубликована" : "Правка отклонена"); await queryClient.invalidateQueries({ queryKey: ["submissions"] }); await queryClient.invalidateQueries({ queryKey: ["products"] }); }
  };
  const rows = query.data?.submissions ?? [];
  return <section className="space-y-4"><div><h2 className="text-xl font-bold">Правки на проверке</h2><p className="text-sm text-muted-foreground">После одобрения данные попадут в общую карточку, кроме закреплённых полей.</p></div>{rows.map((row) => { const payload = row.payload as Record<string, string | null>; const nickname = query.data?.profiles.find((profile) => profile.user_id === row.submitted_by)?.nickname ?? "Неизвестный участник"; return <article key={row.id} className="space-y-3 rounded-lg border bg-card p-4"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-semibold">{row.product_barcode}</h3><p className="text-xs text-muted-foreground">{nickname} · {new Date(row.created_at).toLocaleString("ru-RU")}</p></div><div className="flex gap-2"><Button size="sm" onClick={() => void review(row.id, true)}>Одобрить</Button><Button size="sm" variant="outline" onClick={() => void review(row.id, false)}>Отклонить</Button></div></div><dl className="space-y-1 text-sm">{Object.entries(payload).map(([field, value]) => <div key={field} className="grid grid-cols-[120px_minmax(0,1fr)] gap-2"><dt className="text-muted-foreground">{field === "name" ? "Название" : field === "photo_url" ? "Новое фото" : "Категория"}</dt><dd className="truncate">{field === "category_id" ? categoryPath(value, query.data?.categories ?? []) : field === "photo_url" ? "Загружено" : value || "—"}</dd></div>)}</dl></article>; })}{!query.isLoading && !rows.length && <p className="rounded-lg border bg-card p-10 text-center text-muted-foreground">Правок на проверке нет</p>}</section>;
}

type ProfileRow = { user_id: string; nickname: string };
type RoleRow = { user_id: string; role: string };
type ControlRow = { user_id: string; muted_until: string | null; blocked: boolean; daily_product_limit: number | null };

function UsersManager() {
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const [{ data: profiles, error }, { data: roles }, { data: controls }, { data: requests }] = await Promise.all([
        supabase.from("profiles").select("user_id, nickname").order("nickname").limit(1000),
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("user_controls").select("user_id, muted_until, blocked, daily_product_limit"),
        supabase.from("access_requests").select("user_id"),
      ]);
      if (error) throw error;
      return { profiles: (profiles ?? []) as ProfileRow[], roles: (roles ?? []) as RoleRow[], controls: (controls ?? []) as ControlRow[], requests: requests ?? [] };
    },
  });
  const profiles = (query.data?.profiles ?? []).filter((profile) => profile.nickname.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="space-y-4"><div><h2 className="text-xl font-bold">Пользователи</h2><p className="text-sm text-muted-foreground">Поиск по нику, роли, муты, блокировки и персональные лимиты.</p></div><Input placeholder="Поиск по нику" value={search} onChange={(event) => setSearch(event.target.value)} /><div className="space-y-3">{profiles.map((profile) => <UserRow key={profile.user_id} profile={profile} roles={query.data?.roles.filter((role) => role.user_id === profile.user_id) ?? []} control={query.data?.controls.find((control) => control.user_id === profile.user_id)} pending={!!query.data?.requests.some((request) => request.user_id === profile.user_id)} onChanged={() => { void query.refetch(); }} />)}</div></section>;
}

function UserRow({ profile, roles, control, pending, onChanged }: { profile: ProfileRow; roles: RoleRow[]; control?: ControlRow | undefined; pending: boolean; onChanged: () => void | Promise<void> }) {
  const isAdmin = roles.some((role) => role.role === "admin");
  const isModerator = roles.some((role) => role.role === "moderator");
  const [limit, setLimit] = useState(control?.daily_product_limit?.toString() ?? "");
  const [muteDays, setMuteDays] = useState("1");
  const call = async (operation: () => PromiseLike<{ error: { message: string } | null }>, success: string) => {
    const { error } = await operation();
    if (error) toast.error(error.message); else { toast.success(success); await onChanged(); }
  };
  const setRole = (makeModerator: boolean) => call(() => supabase.rpc("admin_set_moderator", { _user_id: profile.user_id, _make_moderator: makeModerator }), makeModerator ? "Модератор назначен" : "Модератор разжалован");
  const setControls = (mutedUntil: string | null, blocked: boolean) => call(() => supabase.rpc("admin_set_user_controls", {
    _user_id: profile.user_id,
    _blocked: blocked,
    ...(mutedUntil ? { _muted_until: mutedUntil } : {}),
    ...(limit.trim() ? { _daily_product_limit: Number(limit) } : {}),
  }), "Ограничения сохранены");
  const approve = () => call(() => supabase.rpc("approve_member", { _user_id: profile.user_id }), "Доступ одобрен");
  const roleLabel = isAdmin ? "администратор" : isModerator ? "модератор" : roles.length ? "пользователь" : "ожидает доступа";
  return <article className="space-y-3 rounded-lg border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold">{profile.nickname}</h3><p className="text-xs text-muted-foreground">{roleLabel}{control?.blocked ? " · заблокирован" : control?.muted_until && new Date(control.muted_until) > new Date() ? ` · мут до ${new Date(control.muted_until).toLocaleString("ru-RU")}` : ""}</p></div>{!isAdmin && <div className="flex flex-wrap gap-2">{pending && <Button size="sm" onClick={() => void approve()}>Одобрить доступ</Button>}{isModerator ? <Button size="sm" variant="outline" onClick={() => void setRole(false)}>В пользователи</Button> : <Button size="sm" variant="outline" onClick={() => void setRole(true)}>Назначить модератором</Button>}</div>}</div>{!isAdmin && !isModerator && <div className="grid gap-2 border-t pt-3 sm:grid-cols-[110px_90px_auto_auto]"><Input type="number" min="0" placeholder="Лимит" title="Персональный лимит товаров в день" value={limit} onChange={(event) => setLimit(event.target.value)} /><select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={muteDays} onChange={(event) => setMuteDays(event.target.value)}><option value="1">Мут 1 день</option><option value="7">Мут 7 дней</option><option value="30">Мут 30 дней</option></select><Button size="sm" variant="outline" onClick={() => { const until = new Date(Date.now() + Number(muteDays) * 86400000).toISOString(); void setControls(until, control?.blocked ?? false); }}>Выдать мут</Button><Button size="sm" variant={control?.blocked ? "outline" : "destructive"} onClick={() => void setControls(control?.muted_until ?? null, !(control?.blocked ?? false))}>{control?.blocked ? "Разблокировать" : "Блокировать"}</Button><Button size="sm" variant="ghost" onClick={() => void setControls(null, control?.blocked ?? false)}>Снять мут</Button><Button size="sm" variant="ghost" onClick={() => void setControls(control?.muted_until ?? null, control?.blocked ?? false)}>Сохранить лимит</Button></div>}</article>;
}

function SettingsManager() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["settings"], queryFn: async () => { const { data, error } = await supabase.from("app_settings").select("default_daily_product_limit").eq("id", true).single(); if (error) throw error; return data; } });
  const [limit, setLimit] = useState<string>(String(DEFAULT_PRODUCT_DAILY_LIMIT));
  const current = query.data?.default_daily_product_limit;
  useEffect(() => {
    if (current !== undefined) setLimit(current?.toString() ?? "");
  }, [current]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = limit.trim() ? Number(limit) : null;
    if (value !== null && (!Number.isInteger(value) || value < 0)) {
      toast.error("Лимит должен быть целым числом не меньше нуля");
      return;
    }
    const { error } = await supabase.from("app_settings").update({ default_daily_product_limit: value, updated_at: new Date().toISOString() }).eq("id", true);
    if (error) toast.error("Не удалось сохранить настройку"); else { toast.success("Лимит сохранён"); await queryClient.invalidateQueries({ queryKey: ["settings"] }); }
  };
  return <section className="space-y-4"><div><h2 className="text-xl font-bold">Правила пользователей</h2><p className="text-sm text-muted-foreground">Общий лимит действует, если у участника нет персонального.</p></div><form onSubmit={(event) => void save(event)} className="max-w-md space-y-4 rounded-lg border bg-card p-4"><div className="space-y-1"><Label htmlFor="default-limit">Новых товаров на одну учётную запись в день</Label><Input id="default-limit" type="number" min="0" value={limit} placeholder={String(DEFAULT_PRODUCT_DAILY_LIMIT)} onChange={(event) => setLimit(event.target.value)} /><p className="text-xs text-muted-foreground">Сейчас: {current ?? "загрузка…"}. Пустое поле снимет ограничение; 0 запретит добавлять новые товары.</p></div><Button>Сохранить правило</Button></form></section>;
}
