import { describe, expect, it } from "vitest";
import { categoryAllowedByPrivileges } from "@/lib/privileges";

const categories = [
  { id: "electronics", parent_id: null },
  { id: "phones", parent_id: "electronics" },
  { id: "food", parent_id: null },
];

describe("индивидуальные привилегии", () => {
  it("разрешает выбранную категорию и её вложенные разделы", () => {
    expect(categoryAllowedByPrivileges("phones", categories, { all_categories: false }, ["electronics"])).toBe(true);
    expect(categoryAllowedByPrivileges("food", categories, { all_categories: false }, ["electronics"])).toBe(false);
  });

  it("без выбранных категорий не разрешает товары вне каталога", () => {
    expect(categoryAllowedByPrivileges(null, categories, { all_categories: false }, [])).toBe(false);
    expect(categoryAllowedByPrivileges(null, categories, { all_categories: true }, [])).toBe(true);
  });
});
