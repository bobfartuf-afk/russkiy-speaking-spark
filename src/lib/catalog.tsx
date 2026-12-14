import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isExternalFile } from "./catalog-rules";

export type PriceRecord = {
  id: string;
  price: number;
  address: string;
  sold_on: string;
  receipt_url: string;
};

export type Product = {
  barcode: string;
  name: string;
  photo_url: string | null;
  category_id: string | null;
  quantity_value: number | null;
  quantity_unit: string | null;
  approval_status: "pending" | "approved" | "rejected";
  approved_by: string | null;
  approved_at: string | null;
  locked_fields: string[];
  created_by: string;
  created_at: string;
  updated_at: string;
  prices: PriceRecord[];
};

export type Category = {
  id: string;
  parent_id: string | null;
  name: string;
  sort_order: number;
};

export const PRODUCT_SELECT =
  "barcode, name, photo_url, category_id, quantity_value, quantity_unit, approval_status, approved_by, approved_at, locked_fields, created_by, created_at, updated_at, prices(id, price, address, sold_on, receipt_url)";

export const rub = (value: number) =>
  value.toLocaleString("ru-RU", { style: "currency", currency: "RUB" });

export const fmtDate = (value: string) => new Date(value).toLocaleDateString("ru-RU");

export async function upload(file: File, folder: "products" | "receipts") {
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("not signed in");
  const path = `${data.user.id}/${folder}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from("photos").upload(path, file);
  if (error) throw error;
  return path;
}

export function useSigned(path: string | null | undefined) {
  return useQuery({
    queryKey: ["signed", path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      if (!path) return null;
      if (isExternalFile(path)) return path;
      const { data, error } = await supabase.storage.from("photos").createSignedUrl(path, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  }).data;
}

export function Photo({ path, className }: { path: string | null; className?: string }) {
  const url = useSigned(path);
  return url ? <img src={url} alt="Фото товара" className={className} /> : null;
}

export function categoryPath(categoryId: string | null, categories: Category[]): string {
  if (!categoryId) return "Без категории";
  const byId = new Map(categories.map((category) => [category.id, category]));
  const names: string[] = [];
  const visited = new Set<string>();
  let current = byId.get(categoryId);
  while (current && !visited.has(current.id)) {
    names.unshift(current.name);
    visited.add(current.id);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return names.length ? names.join(" → ") : "Без категории";
}
