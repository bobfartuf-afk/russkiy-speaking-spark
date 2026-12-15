import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { UserPrivileges } from "@/components/admin/UserPrivileges";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Category } from "@/lib/catalog";
import type { ModeratorPrivileges } from "@/lib/privileges";

type ProfileRow = { user_id: string; nickname: string };
type RoleRow = { user_id: string; role: string };
type ControlRow = { user_id: string; muted_until: string | null; blocked: boolean; daily_product_limit: number | null };

export function UsersManager() {
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const [{ data: profiles, error }, { data: roles }, { data: controls }, { data: requests }, { data: privileges }, { data: categoryPrivileges }, { data: categories }] = await Promise.all([
        supabase.from("profiles").select("user_id, nickname").order("nickname").limit(1000),
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("user_controls").select("user_id, muted_until, blocked, daily_product_limit"),
        supabase.from("access_requests").select("user_id"),
        supabase.from("user_privileges").select("user_id, review_submissions, edit_products, lock_product_fields, manage_categories, manage_support, delete_products, delete_prices, delete_files, all_categories, editable_fields"),
        supabase.from("user_category_privileges").select("user_id, category_id"),
        supabase.from("categories").select("id, parent_id, name, sort_order").order("sort_order"),
      ]);
      if (error) throw error;
      return { profiles: (profiles ?? []) as ProfileRow[], roles: (roles ?? []) as RoleRow[], controls: (controls ?? []) as ControlRow[], requests: requests ?? [], privileges: (privileges ?? []) as ModeratorPrivileges[], categoryPrivileges: categoryPrivileges ?? [], categories: (categories ?? []) as Category[] };
    },
  });
  const profiles = (query.data?.profiles ?? []).filter((profile) => profile.nickname.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="space-y-4"><div><h2 className="text-xl font-bold">Пользователи</h2><p className="text-sm text-muted-foreground">Поиск по нику, роли, индивидуальные привилегии, муты, блокировки и лимиты.</p></div><Input placeholder="Поиск по нику" value={search} onChange={(event) => setSearch(event.target.value)} /><div className="space-y-3">{profiles.map((profile) => <UserRow key={profile.user_id} profile={profile} roles={query.data?.roles.filter((role) => role.user_id === profile.user_id) ?? []} control={query.data?.controls.find((control) => control.user_id === profile.user_id)} pending={!!query.data?.requests.some((request) => request.user_id === profile.user_id)} privileges={query.data?.privileges.find((item) => item.user_id === profile.user_id)} categoryPrivileges={query.data?.categoryPrivileges.filter((item) => item.user_id === profile.user_id).map((item) => item.category_id) ?? []} categories={query.data?.categories ?? []} onChanged={async () => { await query.refetch(); }} />)}</div></section>;
}

function UserRow({ profile, roles, control, pending, privileges, categoryPrivileges, categories, onChanged }: { profile: ProfileRow; roles: RoleRow[]; control?: ControlRow | undefined; pending: boolean; privileges?: ModeratorPrivileges | undefined; categoryPrivileges: string[]; categories: Category[]; onChanged: () => void | Promise<void> }) {
  const isAdmin = roles.some((role) => role.role === "admin");
  const isModerator = roles.some((role) => role.role === "moderator");
  const [limit, setLimit] = useState(control?.daily_product_limit?.toString() ?? "");
  const [muteDays, setMuteDays] = useState("1");
  const call = async (operation: () => PromiseLike<{ error: { message: string } | null }>, success: string) => {
    const { error } = await operation();
    if (error) toast.error(error.message); else { toast.success(success); await onChanged(); }
  };
  const setRole = (makeModerator: boolean) => call(() => supabase.rpc("admin_set_moderator", { _user_id: profile.user_id, _make_moderator: makeModerator }), makeModerator ? "Модератор назначен; настройте его привилегии" : "Модератор разжалован");
  const setControls = (mutedUntil: string | null, blocked: boolean) => call(() => supabase.rpc("admin_set_user_controls", { _user_id: profile.user_id, _blocked: blocked, ...(mutedUntil ? { _muted_until: mutedUntil } : {}), ...(limit.trim() ? { _daily_product_limit: Number(limit) } : {}) }), "Ограничения сохранены");
  const approve = () => call(() => supabase.rpc("approve_member", { _user_id: profile.user_id }), "Доступ одобрен");
  const roleLabel = isAdmin ? "администратор" : isModerator ? "модератор" : roles.length ? "пользователь" : "ожидает доступа";
  return <article className="space-y-3 rounded-lg border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold">{profile.nickname}</h3><p className="text-xs text-muted-foreground">{roleLabel}{control?.blocked ? " · заблокирован" : control?.muted_until && new Date(control.muted_until) > new Date() ? ` · мут до ${new Date(control.muted_until).toLocaleString("ru-RU")}` : ""}</p></div>{!isAdmin && <div className="flex flex-wrap gap-2">{pending && <Button size="sm" onClick={() => void approve()}>Одобрить доступ</Button>}{isModerator ? <Button size="sm" variant="outline" onClick={() => void setRole(false)}>В пользователи</Button> : <Button size="sm" variant="outline" onClick={() => void setRole(true)}>Назначить модератором</Button>}</div>}</div>{isModerator && !isAdmin && <UserPrivileges userId={profile.user_id} initial={privileges} initialCategories={categoryPrivileges} categories={categories} onChanged={onChanged} />}{!isAdmin && !isModerator && <div className="grid gap-2 border-t pt-3 sm:grid-cols-[110px_90px_auto_auto]"><Input type="number" min="0" placeholder="Лимит" title="Персональный лимит товаров в день" value={limit} onChange={(event) => setLimit(event.target.value)} /><select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={muteDays} onChange={(event) => setMuteDays(event.target.value)}><option value="1">Мут 1 день</option><option value="7">Мут 7 дней</option><option value="30">Мут 30 дней</option></select><Button size="sm" variant="outline" onClick={() => { const until = new Date(Date.now() + Number(muteDays) * 86400000).toISOString(); void setControls(until, control?.blocked ?? false); }}>Выдать мут</Button><Button size="sm" variant={control?.blocked ? "outline" : "destructive"} onClick={() => void setControls(control?.muted_until ?? null, !(control?.blocked ?? false))}>{control?.blocked ? "Разблокировать" : "Блокировать"}</Button><Button size="sm" variant="ghost" onClick={() => void setControls(null, control?.blocked ?? false)}>Снять мут</Button><Button size="sm" variant="ghost" onClick={() => void setControls(control?.muted_until ?? null, control?.blocked ?? false)}>Сохранить лимит</Button></div>}</article>;
}
