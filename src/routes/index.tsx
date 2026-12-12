# Каталог с нижними вкладками и деревом категорий (src/routes/index.tsx)

import { createFileRoute } from "@tanstack/react-router";import { useEffect, useMemo, useRef, useState } from "react";import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Home,
  ListTree,
  Sparkles,
  Tag,
} from "lucide-react";import { toast } from "sonner";import { LovableMark } from "@lovable.dev/cloud-auth-js/react";import { Button } from "@/components/ui/button";import { Input } from "@/components/ui/input";import { Label } from "@/components/ui/label";import { Toaster } from "@/components/ui/sonner";import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";import { supabase } from "@/integrations/supabase/client";import { lovable } from "@/integrations/lovable/index";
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
type CategoryLeaf = {
  id: string;
  path: string[];
  keywords: string[];
  sampleItems?: string[];
};
type CategoryNode = {
  name: string;
  fullPath: string[];
  children: CategoryNode[];
  leaf?: CategoryLeaf;
};
/**
 * Базовый справочник категорий каталога.
 * Все уровни дерева автоматически сортируются по русскому алфавиту.
 */const RAW_CATEGORY_LEAVES: CategoryLeaf[] = [
  {
    id: "food-water",
    path: ["Еда", "Вода и напитки", "Вода"],
    keywords: ["вода", "минеральн", "питьев", "газирован", "негазирован", "святой источник", "боржоми"],
  },
  {
    id: "food-juice",
    path: ["Еда", "Вода и напитки", "Соки и морсы"],
    keywords: ["сок", "морс", "нектар", "компот", "лимонад"],
  },
  {
    id: "food-tea-coffee",
    path: ["Еда", "Вода и напитки", "Чай и кофе"],
    keywords: ["чай", "кофе", "какао", "цикорий"],
  },
  {
    id: "food-bakery-bread",
    path: ["Еда", "Выпечка", "Хлеб"],
    keywords: ["хлеб", "дарницк", "бородинск", "батон", "багет", "лаваш", "тостов"],
    sampleItems: ["Дарницкий хлеб"],
  },
  {
    id: "food-bakery-buns",
    path: ["Еда", "Выпечка", "Булочки и сдоба"],
    keywords: ["булочк", "сдоб", "круассан", "пирож", "слойк", "сушк", "баранк"],
  },
  {
    id: "food-grains-groats",
    path: ["Еда", "Крупы и макароны", "Крупы"],
    keywords: ["греч", "рис", "овсян", "пшен", "перлов", "манк", "горох", "крупа", "хлопья"],
  },
  {
    id: "food-grains-pasta",
    path: ["Еда", "Крупы и макароны", "Макаронные изделия"],
    keywords: ["макарон", "спагетти", "вермишел", "рожки", "перь", "фузилли", "лапша"],
  },
  {
    id: "food-dairy-milk",
    path: ["Еда", "Молочные продукты", "Молоко"],
    keywords: ["молоко", "молочник", "ультрапастеризован", "пастеризован", "топленое"],
  },
  {
    id: "food-dairy-fermented",
    path: ["Еда", "Молочные продукты", "Кефир и ряженка"],
    keywords: ["кефир", "ряженк", "снежок", "айран", "тан", "простокваш"],
  },
  {
    id: "food-dairy-sour-cream",
    path: ["Еда", "Молочные продукты", "Сметана и творог"],
    keywords: ["сметан", "творог", "творожн", "сырок"],
  },
  {
    id: "food-dairy-cheese",
    path: ["Еда", "Молочные продукты", "Сыры"],
    keywords: ["сыр", "моцарелл", "гауда", "российск", "пармезан", "брынз", "сулугуни"],
  },
  {
    id: "food-dairy-butter",
    path: ["Еда", "Молочные продукты", "Масло сливочное"],
    keywords: ["масло сливочн", "сливочное масло", "маргарин", "спред"],
  },
  {
    id: "food-dairy-yogurt",
    path: ["Еда", "Молочные продукты", "Йогурты и десерты"],
    keywords: ["йогурт", "активиа", "даниссимо", "чудо", "пудинг"],
  },
  {
    id: "food-meat-fresh",
    path: ["Еда", "Мясные продукты", "Мясо охлаждённое"],
    keywords: ["свинин", "говядин", "баранин", "фарш", "вырезк", "стейк", "шашлык", "мясо"],
  },
  {
    id: "food-meat-poultry",
    path: ["Еда", "Мясные продукты", "Птица"],
    keywords: ["куриц", "курин", "филе", "грудк", "бедро", "голен", "индейк", "утк"],
  },
  {
    id: "food-meat-sausages",
    path: ["Еда", "Мясные продукты", "Колбасы и сосиски"],
    keywords: ["колбас", "сосиск", "сардельк", "ветчин", "бекон", "сервелат", "докторск"],
  },
  {
    id: "food-soups-ready",
    path: ["Еда", "Первые блюда", "Готовые супы"],
    keywords: ["борщ", "щи", "солянк", "уха", "суп", "рассольник", "окрошк", "харчо"],
  },
  {
    id: "food-soups-mix",
    path: ["Еда", "Первые блюда", "Бульоны и суповые наборы"],
    keywords: ["бульон", "супов", "заправк для супа", "ролтон", "доширак"],
  },
  {
    id: "food-produce-veg",
    path: ["Еда", "Овощи и фрукты", "Овощи и зелень"],
    keywords: ["картофел", "картошк", "помидор", "томат", "огурц", "лук", "морков", "капуст", "перец", "укроп", "петрушк"],
  },
  {
    id: "food-produce-fruit",
    path: ["Еда", "Овощи и фрукты", "Фрукты и ягоды"],
    keywords: ["яблок", "банан", "апельсин", "мандарин", "лимон", "виноград", "груш", "клубник", "ягод"],
  },
  {
    id: "food-sweets",
    path: ["Еда", "Сладости и снеки", "Конфеты, шоколад и печенье"],
    keywords: ["шоколад", "конфет", "печень", "вафл", "зефир", "мармелад", "пряник", "чипс", "сухарик"],
  },
  {
    id: "nonfood-household",
    path: ["Непродовольственные товары", "Бытовая химия"],
    keywords: ["порошок", "мыло", "шампун", "гель для", "средство для", "туалетн", "салфетк"],
  },
];
const UNCATEGORIZED_LEAF: CategoryLeaf = {
  id: "uncategorized",
  path: ["Без категории"],
  keywords: [],
};
const OVERRIDES_STORAGE_KEY = "tsennik_category_overrides_v1";
function loadCategoryOverrides(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(OVERRIDES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}
function saveCategoryOverride(barcode: string, leafId: string | null) {
  if (typeof window === "undefined") return;
  try {
    const current = loadCategoryOverrides();
    if (!leafId) {
      delete current[barcode];
    } else {
      current[barcode] = leafId;
    }
    window.localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Игнорируем ошибку квоты хранилища
  }
}
/**
 * Автоматически определяет раздел дерева по названию товара.
 * Например: "молоко коровье весёлый молочник 950 мл" -> ["Еда", "Молочные продукты", "Молоко"]
 */function classifyProduct(product: Pick<Product, "barcode" | "name">, overrides: Record<string, string>): CategoryLeaf {
  const overrideId = overrides[product.barcode];
  if (overrideId) {
    const found = RAW_CATEGORY_LEAVES.find((l) => l.id === overrideId);
    if (found) return found;
  }

  const normalized = product.name.trim().toLowerCase().replace(/ё/g, "е");
  if (!normalized) return UNCATEGORIZED_LEAF;

  let bestMatch: { leaf: CategoryLeaf; score: number } | null = null;

  for (const leaf of RAW_CATEGORY_LEAVES) {
    for (const kw of leaf.keywords) {
      const cleanKw = kw.toLowerCase().replace(/ё/g, "е");
      if (normalized.includes(cleanKw)) {
        // Приоритет у более длинного и точного совпадения (и у слов в начале названия)
        const startsWithBonus = normalized.startsWith(cleanKw) ? 10 : 0;
        const score = cleanKw.length + startsWithBonus;
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { leaf, score };
        }
      }
    }
  }

  return bestMatch ? bestMatch.leaf : UNCATEGORIZED_LEAF;
}
/**
 * Строит отсортированное по алфавиту дерево категорий из плоского списка листьев.
 */function buildSortedCategoryTree(leaves: CategoryLeaf[]): CategoryNode[] {
  const roots: CategoryNode[] = [];

  for (const leaf of leaves) {
    let currentLevel = roots;
    const accumulatedPath: string[] = [];

    leaf.path.forEach((segment, idx) => {
      accumulatedPath.push(segment);
      let node = currentLevel.find((n) => n.name === segment);
      if (!node) {
        node = {
          name: segment,
          fullPath: [...accumulatedPath],
          children: [],
        };
        currentLevel.push(node);
      }
      if (idx === leaf.path.length - 1) {
        node.leaf = leaf;
      }
      currentLevel = node.children;
    });
  }

  const sortRecursive = (nodes: CategoryNode[]) => {
    nodes.sort((a, b) => {
      if (a.name === "Без категории") return 1;
      if (b.name === "Без категории") return -1;
      return a.name.localeCompare(b.name, "ru");
    });
    for (const n of nodes) sortRecursive(n.children);
  };

  sortRecursive(roots);
  return roots;
}
const SORTED_TREE = buildSortedCategoryTree([...RAW_CATEGORY_LEAVES, UNCATEGORIZED_LEAF]);
const rub = (n: number) => n.toLocaleString("ru-RU", { style: "currency", currency: "RUB" });const fmtDate = (d: string) => new Date(d).toLocaleDateString("ru-RU");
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
  const [activeTab, setActiveTab] = useState<"home" | "catalog">("home");
  const [query, setQuery] = useState("");
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, string>>(() => loadCategoryOverrides());

  const signedIn = !!session?.isMember;
  const productsQ = useQuery({
    queryKey: ["products", signedIn],
    enabled: signedIn,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select(
          signedIn
            ? "barcode, name, photo_url, prices(id, price, address, sold_on, receipt_url)"
            : "barcode, name, photo_url",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as unknown as Product[]).map((p) => ({ ...p, prices: p.prices ?? [] }));
    },
  });
  const products = productsQ.data ?? [];
  const open = products.find((p) => p.barcode === openCode) ?? null;

  const handleOverrideChange = (barcode: string, leafId: string | null) => {
    saveCategoryOverride(barcode, leafId);
    setOverrides(loadCategoryOverrides());
  };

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

  // Группируем товары из базы по ID конечной категории и сортируем по названию
  const productsByLeaf = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const product of list) {
      const leaf = classifyProduct(product, overrides);
      const bucket = map.get(leaf.id) ?? [];
      bucket.push(product);
      map.set(leaf.id, bucket);
    }
    for (const bucket of map.values()) {
      bucket.sort((a, b) => (a.name || a.barcode).localeCompare(b.name || b.barcode, "ru"));
    }
    return map;
  }, [list, overrides]);

  return (
    <div className="mx-auto min-h-screen max-w-2xl px-4 pb-36 pt-6">
      <Toaster />
      <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            {activeTab === "home" ? "лента цен" : "дерево категорий"}
          </p>
          <h1 className="text-4xl font-extrabold tracking-tight">Ценник</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeTab === "home"
              ? "Каждая цена подтверждена чеком и адресом."
              : "Товары автоматически раскладываются по категориям."}
          </p>
        </div>
        {session?.user ? (
          <div className="text-right">
            {session.isModerator && (
              <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary-foreground">
                модератор
              </span>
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
          <p className="mt-1 text-sm text-muted-foreground">
            Каталог откроется, как только модератор одобрит ваш доступ.
          </p>
        </div>
      )}
      {session?.isModerator && <Requests />}
      {session && !session.user && (
        <div className="rounded-lg border bg-card p-6 text-center">
          <p className="mb-3 font-semibold">Войдите, чтобы открыть каталог товаров и цен</p>
          <Button onClick={() => setAuthOpen(true)}>Войти</Button>
        </div>
      )}

      {productsQ.isLoading && signedIn && (
        <p className="py-10 text-center text-muted-foreground">Загрузка…</p>
      )}

      {activeTab === "home" ? (
        <ul className="space-y-3">
          {list.map((p) => {
            const min = p.prices.length ? Math.min(...p.prices.map((r) => Number(r.price))) : null;
            const leaf = classifyProduct(p, overrides);
            return (
              <li key={p.barcode}>
                <button
                  onClick={() => setOpenCode(p.barcode)}
                  className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary"
                >
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                    {p.photo_url ? (
                      <Photo path={p.photo_url} className="size-full object-cover" />
                    ) : (
                      <Barcode small />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.name || "Без названия"}</p>
                    <p className="truncate text-xs text-primary/80">{leaf.path.join(" → ")}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {p.barcode} · {p.prices.length} {p.prices.length === 1 ? "чек" : "чеков"}
                    </p>
                  </div>
                  <div className="text-right">
                    {min !== null ? (
                      <>
                        <p className="text-xs text-muted-foreground">от</p>
                        <p className="font-mono font-semibold text-primary">{rub(min)}</p>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {signedIn ? "нет цен" : "войдите"}
                      </p>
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
      ) : (
        <CatalogTreeView
          tree={SORTED_TREE}
          productsByLeaf={productsByLeaf}
          searchQuery={query}
          onSelectProduct={(barcode) => setOpenCode(barcode)}
        />
      )}

      {/* Плавающая кнопка сканирования над нижней панелью вкладок */}
      <div className="pointer-events-none fixed inset-x-0 bottom-16 z-20 flex justify-center bg-gradient-to-t from-background via-background/90 to-transparent px-4 pb-3 pt-4">
        <Button
          size="lg"
          className="pointer-events-auto h-12 w-full max-w-md text-base font-bold shadow-md"
          disabled={!!session?.user && !signedIn}
          onClick={() => (session?.user ? setScanOpen(true) : setAuthOpen(true))}
        >
          <Barcode small invert /> Сканировать штрихкод
        </Button>
      </div>

      {/* Нижняя панель вкладок: Домик (Главная) и Полоски/Дерево (Каталог) */}
      <nav
        aria-label="Основная навигация"
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80"
      >
        <div className="mx-auto grid h-16 max-w-2xl grid-cols-2">
          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className={`flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
              activeTab === "home"
                ? "text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Home className="size-5" strokeWidth={activeTab === "home" ? 2.4 : 2} />
            <span>Главная</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className={`flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
              activeTab === "catalog"
                ? "text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ListTree className="size-5" strokeWidth={activeTab === "catalog" ? 2.4 : 2} />
            <span>Каталог</span>
          </button>
        </div>
      </nav>

      <ScanSheet open={scanOpen} onClose={() => setScanOpen(false)} onCode={(c) => void onScanned(c)} />
      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />

      <Sheet open={!!open} onOpenChange={(v) => !v && setOpenCode(null)}>
        <SheetContent side="bottom" className="max-h-[92vh] overflow-y-auto rounded-t-2xl">
          {open && (
            <ProductDetail
              product={open}
              signedIn={signedIn}
              isModerator={!!session?.isModerator}
              overrides={overrides}
              onOverrideChange={handleOverrideChange}
              onNeedAuth={() => setAuthOpen(true)}
              onDeleted={() => setOpenCode(null)}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
/**
 * Древовидное представление каталога с раскрытием веток и отображением товаров из БД.
 */function CatalogTreeView({
  tree,
  productsByLeaf,
  searchQuery,
  onSelectProduct,
}: {
  tree: CategoryNode[];
  productsByLeaf: Map<string, Product[]>;
  searchQuery: string;
  onSelectProduct: (barcode: string) => void;
}) {
  // По умолчанию раскрываем верхний уровень "Еда" и ветку с "Выпечка" -> "Хлеб", чтобы структура была сразу видна
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    "Еда": true,
    "Еда/Выпечка": true,
    "Еда/Выпечка/Хлеб": true,
    "Еда/Молочные продукты": true,
    "Еда/Молочные продукты/Молоко": true,
  });
  const [onlyNonEmpty, setOnlyNonEmpty] = useState(false);

  const toggleNode = (key: string) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllExpanded = (state: boolean) => {
    const next: Record<string, boolean> = {};
    const walk = (nodes: CategoryNode[]) => {
      for (const node of nodes) {
        next[node.fullPath.join("/")] = state;
        walk(node.children);
      }
    };
    walk(tree);
    setExpanded(next);
  };

  const countProductsInNode = (node: CategoryNode): number => {
    let total = node.leaf ? (productsByLeaf.get(node.leaf.id)?.length ?? 0) : 0;
    for (const child of node.children) {
      total += countProductsInNode(child);
    }
    return total;
  };

  const renderNode = (node: CategoryNode, depth: number) => {
    const key = node.fullPath.join("/");
    const realProducts = node.leaf ? (productsByLeaf.get(node.leaf.id) ?? []) : [];
    const totalCount = countProductsInNode(node);

    if (onlyNonEmpty && totalCount === 0) return null;

    // Если введён поисковый запрос — автоматически раскрываем ветки с совпадениями
    const isSearching = searchQuery.trim().length > 0;
    if (isSearching && totalCount === 0) return null;

    const isOpen = isSearching ? true : !!expanded[key];
    const hasSubItems =
      node.children.length > 0 ||
      realProducts.length > 0 ||
      (node.leaf?.sampleItems?.length ?? 0) > 0;

    return (
      <div key={key} className={depth > 0 ? "ml-3.5 border-l border-border pl-3" : ""}>
        <button
          type="button"
          onClick={() => toggleNode(key)}
          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-muted/70"
        >
          <span className="flex min-w-0 items-center gap-2">
            {hasSubItems ? (
              isOpen ? (
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              )
            ) : (
              <span className="size-4 shrink-0" />
            )}

            {node.children.length > 0 ? (
              isOpen ? (
                <FolderOpen className="size-4 shrink-0 text-primary" />
              ) : (
                <Folder className="size-4 shrink-0 text-primary/80" />
              )
            ) : (
              <Tag className="size-3.5 shrink-0 text-accent-foreground" />
            )}

            <span className={`truncate ${depth === 0 ? "font-bold text-base" : "text-sm font-medium"}`}>
              {node.name}
            </span>
          </span>

          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
            {totalCount}
          </span>
        </button>

        {isOpen && (
          <div className="mt-1 space-y-1">
            {node.children.map((child) => renderNode(child, depth + 1))}

            {/* Реальные товары из базы данных, попавшие в этот раздел */}
            {realProducts.length > 0 && (
              <ul className="ml-3.5 space-y-1.5 border-l border-primary/30 py-1 pl-3">
                {realProducts.map((p) => {
                  const minPrice = p.prices.length
                    ? Math.min(...p.prices.map((r) => Number(r.price)))
                    : null;
                  return (
                    <li key={p.barcode}>
                      <button
                        type="button"
                        onClick={() => onSelectProduct(p.barcode)}
                        className="flex w-full items-center justify-between gap-2 rounded-md border bg-card px-3 py-2 text-left text-sm transition-colors hover:border-primary"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{p.name || "Без названия"}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">{p.barcode}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          {minPrice !== null ? (
                            <span className="font-mono text-xs font-bold text-primary">
                              от {rub(minPrice)}
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">нет цен</span>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Демо-пример в ветке "Хлеб", если такой товар ещё не добавлен в базу */}
            {node.leaf?.sampleItems &&
              realProducts.length === 0 &&
              !isSearching &&
              node.leaf.sampleItems.map((sample) => (
                <div
                  key={sample}
                  className="ml-3.5 flex items-center justify-between rounded-md border border-dashed bg-muted/40 px-3 py-1.5 pl-3 text-xs text-muted-foreground"
                >
                  <span>{sample}</span>
                  <span className="font-mono text-[10px] uppercase">пример раздела</span>
                </div>
              ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-2.5 text-xs">
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setAllExpanded(true)}>
            Развернуть всё
          </Button>
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setAllExpanded(false)}>
            Свернуть всё
          </Button>
        </div>
        <button
          type="button"
          onClick={() => setOnlyNonEmpty((v) => !v)}
          className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
            onlyNonEmpty
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          {onlyNonEmpty ? "Только с товарами" : "Все разделы"}
        </button>
      </div>

      <div className="space-y-2 rounded-lg border bg-card p-3">
        {tree.map((rootNode) => renderNode(rootNode, 0))}
      </div>
    </section>
  );
}
function Requests() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["requests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("access_requests")
        .select("user_id, email, created_at")
        .order("created_at", { ascending: false });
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
    const Detector = (
      window as unknown as {
        BarcodeDetector?: new (o: unknown) => {
          detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
        };
      }
    ).BarcodeDetector;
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
          <Input
            inputMode="numeric"
            placeholder="Или введите код"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            className="font-mono"
          />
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
  overrides,
  onOverrideChange,
  onNeedAuth,
  onDeleted,
}: {
  product: Product;
  signedIn: boolean;
  isModerator: boolean;
  overrides: Record<string, string>;
  onOverrideChange: (barcode: string, leafId: string | null) => void;
  onNeedAuth: () => void;
  onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState(product.name);
  const sorted = [...product.prices].sort((a, b) => Number(a.price) - Number(b.price));
  const refresh = () => qc.invalidateQueries({ queryKey: ["products"] });

  // В реальном времени показываем, в какой раздел дерева попадёт товар
  const detectedLeaf = useMemo(
    () => classifyProduct({ barcode: product.barcode, name }, overrides),
    [product.barcode, name, overrides],
  );

  const saveName = async () => {
    if (name === product.name) return;
    const { error } = await supabase
      .from("products")
      .update({ name: name.trim() })
      .eq("barcode", product.barcode);
    if (error) toast.error("Не удалось сохранить название");
    else void refresh();
  };

  const setPhoto = async (f: File) => {
    try {
      const path = await upload(f, "products");
      const { error } = await supabase
        .from("products")
        .update({ photo_url: path })
        .eq("barcode", product.barcode);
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
          {product.photo_url ? (
            <Photo path={product.photo_url} className="size-full object-cover" />
          ) : (
            "＋ Фото товара"
          )}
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
        <div className="min-w-0 space-y-2">
          <div className="space-y-1">
            <Label htmlFor="pname">Название</Label>
            <Input
              id="pname"
              value={name}
              disabled={!signedIn}
              placeholder="Например, Молоко коровье Весёлый молочник 950 мл"
              onChange={(e) => setName(e.target.value)}
              onBlur={() => void saveName()}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Sparkles className="size-3 text-primary" />
              <span>Раздел в дереве каталога:</span>
            </div>
            <select
              disabled={!signedIn}
              value={overrides[product.barcode] ?? ""}
              onChange={(e) => onOverrideChange(product.barcode, e.target.value || null)}
              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
            >
              <option value="">Авто: {detectedLeaf.path.join(" → ")}</option>
              {[...RAW_CATEGORY_LEAVES]
                .sort((a, b) => a.path.join(" → ").localeCompare(b.path.join(" → "), "ru"))
                .map((leaf) => (
                  <option key={leaf.id} value={leaf.id}>
                    {leaf.path.join(" → ")}
                  </option>
                ))}
            </select>
          </div>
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
        {sorted.length === 0 && !adding && (
          <p className="text-sm text-muted-foreground">
            {signedIn ? "Пока нет ни одной цены." : "Войдите, чтобы видеть цены и чеки."}
          </p>
        )}
        <ul className="mt-3 space-y-2">
          {sorted.map((r, i) => (
            <PriceRow
              key={r.id}
              r={r}
              cheapest={i === 0 && sorted.length > 1}
              canDelete={isModerator}
              onDelete={() => void delPrice(r.id)}
            />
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
function PriceRow({
  r,
  cheapest,
  canDelete,
  onDelete,
}: {
  r: PriceRecord;
  cheapest: boolean;
  canDelete: boolean;
  onDelete: () => void;
}) {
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
          <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-foreground">
            дешевле всех
          </span>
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
        <input
          type="file"
          accept="image/*,application/pdf"
          capture="environment"
          className="hidden"
          onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
        />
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


