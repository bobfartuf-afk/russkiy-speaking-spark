import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, ClipboardCheck, ListTree, MessageSquare, Package, Settings, Shield, Users } from "lucide-react";
import { AuthSheet } from "@/components/auth/AuthSheet";
import { CategoriesManager } from "@/components/admin/CategoriesManager";
import { ProductsManager } from "@/components/admin/ProductsManager";
import { SettingsManager } from "@/components/admin/SettingsManager";
import { SubmissionsManager } from "@/components/admin/SubmissionsManager";
import { SupportManager } from "@/components/admin/SupportManager";
import { UsersManager } from "@/components/admin/UsersManager";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({ meta: [
    { title: "Панель управления — Ценник" },
    { name: "description", content: "Управление каталогом, правками, пользователями, обращениями и правилами Ценника." },
    { property: "og:title", content: "Панель управления — Ценник" },
    { property: "og:description", content: "Модерация каталога, привилегии и управление участниками." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminPage,
});

type Tab = "submissions" | "products" | "categories" | "support" | "users" | "settings";

function AdminPage() {
  const sessionQuery = useSession();
  const session = sessionQuery.data;
  const [authOpen, setAuthOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("submissions");
  if (sessionQuery.isLoading || !session) return <div className="p-8 text-center text-muted-foreground">Загрузка…</div>;
  if (!session.user) return <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center"><Shield className="size-12 text-primary" /><h1 className="text-2xl font-extrabold">Панель управления</h1><p className="text-muted-foreground">Войдите в учётную запись администратора или модератора.</p><Button onClick={() => setAuthOpen(true)}>Войти</Button><AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} /><Toaster /></main>;
  if (!session.isModerator) return <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center"><Shield className="size-12 text-muted-foreground" /><h1 className="text-2xl font-extrabold">Недостаточно прав</h1><p className="text-muted-foreground">Эта страница доступна только администратору и модераторам.</p><Link to="/" className="text-primary underline">Вернуться в каталог</Link></main>;

  const canReview = session.isAdmin || !!session.privileges?.review_submissions;
  const canManageCategories = session.isAdmin || !!session.privileges?.manage_categories;
  const canManageSupport = session.isAdmin || !!session.privileges?.manage_support;
  const tabs = [
    ...(canReview ? [{ id: "submissions" as const, label: "Проверка", icon: ClipboardCheck }] : []),
    { id: "products" as const, label: "Товары", icon: Package },
    ...(canManageCategories ? [{ id: "categories" as const, label: "Категории", icon: ListTree }] : []),
    ...(canManageSupport ? [{ id: "support" as const, label: "Обращения", icon: MessageSquare }] : []),
    ...(session.isAdmin ? [{ id: "users" as const, label: "Пользователи", icon: Users }, { id: "settings" as const, label: "Настройки", icon: Settings }] : []),
  ];
  const activeTab = tabs.some((item) => item.id === tab) ? tab : tabs[0]?.id ?? "products";
  return <div className="min-h-screen bg-background pb-12"><Toaster /><header className="border-b bg-card"><div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5"><div><p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Ценник / управление</p><h1 className="text-2xl font-extrabold">Панель {session.isAdmin ? "администратора" : "модератора"}</h1></div><Link to="/" className="inline-flex items-center gap-2 text-sm text-primary"><ArrowLeft className="size-4" /> Каталог</Link></div></header><div className="mx-auto grid max-w-6xl gap-5 px-4 py-5 md:grid-cols-[190px_minmax(0,1fr)]"><nav className="flex gap-2 overflow-x-auto md:flex-col" aria-label="Разделы панели">{tabs.map((item) => <button key={item.id} onClick={() => setTab(item.id)} className={`flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium ${activeTab === item.id ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}><item.icon className="size-4" />{item.label}</button>)}</nav><main className="min-w-0">{activeTab === "submissions" && canReview && <SubmissionsManager />}{activeTab === "products" && <ProductsManager />}{activeTab === "categories" && canManageCategories && <CategoriesManager />}{activeTab === "support" && canManageSupport && <SupportManager />}{activeTab === "users" && session.isAdmin && <UsersManager />}{activeTab === "settings" && session.isAdmin && <SettingsManager />}</main></div></div>;
}
