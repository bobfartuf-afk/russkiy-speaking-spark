update public.app_settings set default_daily_product_limit = 20, updated_at = now() where id = true;
create index product_submissions_product_idx on public.product_submissions(product_barcode);
create index product_submissions_reviewer_idx on public.product_submissions(reviewer_id);