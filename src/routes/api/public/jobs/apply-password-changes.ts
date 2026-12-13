import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { decryptPassword } from "@/lib/password-security";

export const Route = createFileRoute("/api/public/jobs/apply-password-changes")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
        if (!secret) return Response.json({ error: "Server configuration error" }, { status: 500 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: requests, error } = await supabaseAdmin.from("password_change_requests")
          .select("id, user_id, password_ciphertext")
          .not("confirmed_at", "is", null).is("applied_at", null)
          .lte("apply_after", new Date().toISOString()).limit(20);
        if (error) return Response.json({ error: "Could not read requests" }, { status: 500 });
        let applied = 0;
        let failed = 0;
        for (const item of requests ?? []) {
          try {
            const password = await decryptPassword(item.password_ciphertext, secret);
            const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(item.user_id, { password });
            if (updateError) throw updateError;
            await supabaseAdmin.from("password_change_requests")
              .update({ applied_at: new Date().toISOString(), last_error: null }).eq("id", item.id);
            applied += 1;
          } catch {
            failed += 1;
            await supabaseAdmin.from("password_change_requests")
              .update({ last_error: "Password update failed" }).eq("id", item.id);
          }
        }
        return Response.json({ applied, failed });
      },
    },
  },
});
