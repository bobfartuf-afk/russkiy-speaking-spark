import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ModeratorPrivileges } from "@/lib/privileges";

export function useSession() {
  return useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (!user) {
        return {
          user: null,
          roles: [] as string[],
          isAdmin: false,
          isModerator: false,
          isMember: false,
          canEdit: false,
          mutedUntil: null as string | null,
          blocked: false,
          privileges: null as ModeratorPrivileges | null,
          categoryPrivileges: [] as string[],
        };
      }

      const [{ data: roles }, { data: controls }, { data: privileges }, { data: categoryPrivileges }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase.from("user_controls").select("muted_until, blocked").eq("user_id", user.id).maybeSingle(),
        supabase.from("user_privileges").select("user_id, review_submissions, edit_products, lock_product_fields, manage_categories, manage_support, delete_products, delete_prices, delete_files, all_categories, editable_fields").eq("user_id", user.id).maybeSingle(),
        supabase.from("user_category_privileges").select("category_id").eq("user_id", user.id),
      ]);
      const roleNames = (roles ?? []).map((r) => r.role as string);
      const blocked = controls?.blocked ?? false;
      const isMember = roleNames.length > 0 && !blocked;
      const mutedUntil = controls?.muted_until ?? null;
      const muted = !!mutedUntil && new Date(mutedUntil).getTime() > Date.now();

      return {
        user,
        roles: roleNames,
        isAdmin: roleNames.includes("admin"),
        isModerator: roleNames.includes("moderator") || roleNames.includes("admin"),
        isMember,
        canEdit: isMember && !muted,
        mutedUntil,
        blocked,
        privileges: (privileges ?? null) as ModeratorPrivileges | null,
        categoryPrivileges: (categoryPrivileges ?? []).map((item) => item.category_id),
      };
    },
  });
}
