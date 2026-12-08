// Changing many products at once from the Products page: show or hide them, mark them sold out
// or available, move them to another category, change their prices by a percentage, or delete
// them. One database batch, so either every product changes or none does. Like every edit, the
// changes stay in the draft until the owner publishes.

import type { InStatement, InValue } from "@libsql/client";
import { getDb } from "../db/client";
import { readVariants, variantsToDb } from "./dish-info";
import { MAX_ITEM_PRICE } from "./price";

export const BULK_MAX = 500;
export const PERCENT_MIN = -90;
export const PERCENT_MAX = 500;

export type BulkAction =
  | { type: "show" | "hide" | "available" | "sold_out" | "delete" }
  | { type: "category"; categoryId: string }
  | { type: "price"; percent: number };

export type BulkInput = { ids: string[]; action: BulkAction };

const SIMPLE = ["show", "hide", "available", "sold_out", "delete"] as const;

/** The request body checked, or an error the owner can read */
export function parseBulk(body: unknown): { ok: true; value: BulkInput } | { ok: false; error: string } {
  const input = (body ?? {}) as Record<string, unknown>;
  const ids = Array.isArray(input.ids) ? [...new Set(input.ids.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 64))] : [];
  if (ids.length === 0) return { ok: false, error: "Choose at least one product" };
  if (ids.length > BULK_MAX) return { ok: false, error: "Choose at most 500 products at a time" };
  const type = input.action;
  if ((SIMPLE as readonly unknown[]).includes(type)) return { ok: true, value: { ids, action: { type: type as (typeof SIMPLE)[number] } } };
  if (type === "category") {
    if (typeof input.category_id !== "string" || !input.category_id) return { ok: false, error: "Choose a category" };
    return { ok: true, value: { ids, action: { type: "category", categoryId: input.category_id } } };
  }
  if (type === "price") {
    const percent = Number(input.percent);
    if (!Number.isFinite(percent) || percent === 0 || percent < PERCENT_MIN || percent > PERCENT_MAX) {
      return { ok: false, error: "Enter a change between -90% and +500%" };
    }
    return { ok: true, value: { ids, action: { type: "price", percent } } };
  }
  return { ok: false, error: "Unknown action" };
}

/**
 * A price changed by a percentage: dollars to the cent, L.L. to the nearest 1,000 (nobody prices
 * in smaller amounts). Pure, for tests.
 */
export function scalePrice(price: number, percent: number, currency: string): number {
  const scaled = price * (1 + percent / 100);
  const rounded = currency === "LBP" ? Math.round(scaled / 1000) * 1000 : Math.round(scaled * 100) / 100;
  return Math.min(Math.max(rounded, 0), MAX_ITEM_PRICE);
}

interface ItemRow {
  id: string;
  category_id: string;
  price: number;
  currency: string;
  variants: unknown;
  compare_at_price: number | null;
  weekend_price: number | null;
}

/** Every price of a product moves together: options, the old (crossed-out) price, the weekend price */
export function priceUpdate(row: ItemRow, percent: number): { price: number; variants: string | null; compare_at_price: number | null; weekend_price: number | null } {
  const currency = row.currency === "LBP" ? "LBP" : "USD";
  const variants = readVariants(row.variants).map((variant) => ({ ...variant, price: scalePrice(variant.price, percent, currency) }));
  const price = variants.length > 0 ? Math.min(...variants.map((v) => v.price)) : scalePrice(Number(row.price) || 0, percent, currency);
  return {
    price,
    variants: variantsToDb(variants),
    compare_at_price: row.compare_at_price == null ? null : scalePrice(Number(row.compare_at_price), percent, currency),
    weekend_price: row.weekend_price == null ? null : scalePrice(Number(row.weekend_price), percent, currency),
  };
}

export type BulkResult = { ok: true; changed: number } | { ok: false; code: "not_found" | "category_not_found" };

export async function applyBulk(catalogId: string, input: BulkInput): Promise<BulkResult> {
  const db = getDb();
  const marks = input.ids.map(() => "?").join(", ");
  const found = await db.execute({
    sql: `SELECT id, category_id, price, currency, variants, compare_at_price, weekend_price, display_order
          FROM menu_items WHERE catalog_id = ? AND id IN (${marks}) ORDER BY display_order ASC, id ASC`,
    args: [catalogId, ...input.ids],
  });
  // Products of another business, or already deleted: change nothing rather than part of the list
  if (found.rows.length !== input.ids.length) return { ok: false, code: "not_found" };
  const rows = found.rows.map((row) => ({
    id: String(row.id),
    category_id: String(row.category_id ?? ""),
    price: Number(row.price) || 0,
    currency: String(row.currency ?? "USD"),
    variants: row.variants,
    compare_at_price: row.compare_at_price == null ? null : Number(row.compare_at_price),
    weekend_price: row.weekend_price == null ? null : Number(row.weekend_price),
  }));

  const action = input.action;
  const scoped = (sql: string, args: InValue[]): InStatement => ({ sql: `${sql} WHERE catalog_id = ? AND id IN (${marks})`, args: [...args, catalogId, ...input.ids] });
  let statements: InStatement[];
  switch (action.type) {
    case "show":
    case "hide":
      statements = [scoped("UPDATE menu_items SET is_active = ?, updated_at = datetime('now')", [action.type === "show" ? 1 : 0])];
      break;
    case "available":
    case "sold_out":
      statements = [scoped("UPDATE menu_items SET is_available = ?, updated_at = datetime('now')", [action.type === "available" ? 1 : 0])];
      break;
    case "delete":
      statements = [scoped("DELETE FROM menu_items", [])];
      break;
    case "category": {
      const category = await db.execute({ sql: "SELECT id FROM categories WHERE id = ? AND catalog_id = ?", args: [action.categoryId, catalogId] });
      if (category.rows.length === 0) return { ok: false, code: "category_not_found" };
      // Moved products go to the end of the category, in the order they had
      const last = await db.execute({ sql: "SELECT MAX(display_order) AS max_order FROM menu_items WHERE catalog_id = ? AND category_id = ?", args: [catalogId, action.categoryId] });
      let next = Number(last.rows[0]?.max_order ?? -1) + 1;
      statements = rows
        .filter((row) => row.category_id !== action.categoryId)
        .map((row) => ({
          sql: "UPDATE menu_items SET category_id = ?, display_order = ?, updated_at = datetime('now') WHERE id = ? AND catalog_id = ?",
          args: [action.categoryId, next++, row.id, catalogId],
        }));
      break;
    }
    case "price":
      statements = rows.map((row) => {
        const update = priceUpdate(row, action.percent);
        return {
          sql: `UPDATE menu_items SET price = ?, variants = ?, compare_at_price = ?, weekend_price = ?, updated_at = datetime('now')
                WHERE id = ? AND catalog_id = ?`,
          args: [update.price, update.variants, update.compare_at_price, update.weekend_price, row.id, catalogId],
        };
      });
      break;
  }
  if (statements.length > 0) await db.batch(statements, "write");
  return { ok: true, changed: rows.length };
}
