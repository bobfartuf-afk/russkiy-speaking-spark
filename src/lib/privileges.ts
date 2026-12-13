export const PRODUCT_EDITABLE_FIELDS = ["name", "photo_url", "category_id", "quantity"] as const;
export type ProductEditableField = (typeof PRODUCT_EDITABLE_FIELDS)[number];

export type ModeratorPrivileges = {
  user_id: string;
  review_submissions: boolean;
  edit_products: boolean;
  lock_product_fields: boolean;
  manage_categories: boolean;
  manage_support: boolean;
  delete_products: boolean;
  delete_prices: boolean;
  delete_files: boolean;
  all_categories: boolean;
  editable_fields: string[];
};

export const FULL_PRIVILEGES: Omit<ModeratorPrivileges, "user_id"> = {
  review_submissions: true,
  edit_products: true,
  lock_product_fields: true,
  manage_categories: true,
  manage_support: true,
  delete_products: true,
  delete_prices: true,
  delete_files: true,
  all_categories: true,
  editable_fields: [...PRODUCT_EDITABLE_FIELDS],
};

export const DEFAULT_MODERATOR_PRIVILEGES: Omit<ModeratorPrivileges, "user_id"> = {
  ...FULL_PRIVILEGES,
  manage_categories: false,
  delete_products: false,
  delete_prices: false,
  delete_files: false,
};

export function categoryAllowedByPrivileges(
  categoryId: string | null,
  categories: { id: string; parent_id: string | null }[],
  privileges: Pick<ModeratorPrivileges, "all_categories">,
  selectedIds: string[],
): boolean {
  if (privileges.all_categories) return true;
  if (!categoryId) return false;
  const selected = new Set(selectedIds);
  const byId = new Map(categories.map((category) => [category.id, category]));
  const visited = new Set<string>();
  let current = byId.get(categoryId);
  while (current && !visited.has(current.id)) {
    if (selected.has(current.id)) return true;
    visited.add(current.id);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return false;
}
