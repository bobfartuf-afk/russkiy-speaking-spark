<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Data
- Catalog lives in Lovable Cloud tables `products` (barcode PK), `prices` and `categories`; readable only by approved, unblocked members (`is_member()`). New users land in `access_requests` until staff approves. The barcode is immutable; only the admin can delete a product or price.
- The owner has both `admin` and `moderator` roles and the `root` login alias. There is only one admin: only the admin manages roles, blocks, mutes, limits and per-moderator privileges. `user_privileges` and `user_category_privileges` constrain moderator actions, fields and category subtrees; ordinary users' edits enter `product_submissions`.
- New products require all receipt fields plus quantity and enter `pending` status for ordinary users; approval grants the creator 15 points, computed from approved products. `support_messages` enforces at most 3 active messages of 300 characters per user; staff mark read before deletion.
- The default daily product limit is 20 in `app_settings`; `user_controls` can override it per user. Staff are unlimited. Muted users can read but cannot write; blocked users lose catalog access.
- Admin password changes are encrypted pending records, confirmed by a six-digit owner-notification email, and applied by the authenticated hourly server-route schedule after the configured delay (default 3 days).
- Photos/receipts go to the private `photos` bucket (public buckets are blocked by workspace policy); DB stores storage paths or HTTPS receipt links, and the UI creates signed URLs for storage paths.
- Registration uses server-verified visual CAPTCHA plus Cloud Auth email/password and six-digit signup OTP. Custom auth email templates require a verified sender domain.
