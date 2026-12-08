// Stock counted per option (size, colour…) instead of per item, for shops with the stock add-on.
//
// Stored on the item row in `menu_items.variant_stock` as JSON, { optionId: unitsLeft }, next to
// `stock_qty`. Like `stock_qty` it is live, not versioned: orders change it at once and
// publishing never rolls it back (lib/catalog/publishing.ts).
//
// The rule every writer keeps: while `variant_stock` is set, `stock_qty` is the sum of its
// values. So everything that only knows about item stock (sold out at 0, "Only 3 left", the
// dashboard) stays right without knowing about options. An option with no entry has none left.
//
// Orders take and give back stock with the SQL below, in the same batch as the order, so an
// order and its stock are saved together or not at all. The
// menu_items_option_stock_not_negative trigger (scripts/init-db.mjs) aborts the batch with
// "out_of_stock" if an option would go below zero, or if its entry is gone.

import type { InStatement, InValue } from "@libsql/client";
import { MAX_STOCK } from "./item-extras";

export type OptionStock = Record<string, number>;

/** Option ids as dish-info.ts makes them; also what makes them safe inside a JSON path */
const OPTION_ID = /^[A-Za-z0-9_-]{1,32}$/;

/** The stored JSON as a map of whole, non-negative counts; null when stock isn't kept per option */
export function readOptionStock(value: unknown): OptionStock | null {
  if (value === null || value === undefined || value === "") return null;
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const out: OptionStock = {};
  for (const [id, count] of Object.entries(parsed as Record<string, unknown>)) {
    const n = Number(count);
    if (OPTION_ID.test(id) && Number.isInteger(n) && n >= 0) out[id] = n;
  }
  return out;
}

export function optionStockToDb(stock: OptionStock | null): string | null {
  return stock ? JSON.stringify(stock) : null;
}

/** Units left over the given options (missing ones count as 0), or over every entry */
export function optionStockTotal(stock: OptionStock, optionIds?: string[]): number {
  const ids = optionIds ?? Object.keys(stock);
  return ids.reduce((sum, id) => sum + (stock[id] ?? 0), 0);
}

/** The counts for exactly these options, in their order: removed options dropped, new ones at 0 */
export function fitOptionStock(stock: OptionStock, optionIds: string[]): OptionStock {
  return Object.fromEntries(optionIds.map((id) => [id, stock[id] ?? 0]));
}

// ---- Saving an item ----

export interface StockRequest {
  /** Count per option instead of for the whole item */
  byOption: boolean;
  /** byOption: one count per option, in the same order as the options */
  optionCounts: unknown[];
  /** Not by option: units left for the item; null = not tracked */
  stockQty: number | null;
}

export type StockPlan =
  | { ok: true; write: { stock_qty: number | null; variant_stock: string | null } | null }
  | { ok: false; error: string };

/**
 * What an item save writes for stock. `request` is null when the form didn't send stock (the
 * owner didn't change it): then stock is left alone, except that options removed from the item
 * lose their count and new ones start at 0. Pure, for tests.
 */
export function planItemStock(options: {
  /** The item's options after the save */
  optionIds: string[];
  /** Whether the save changes the options */
  optionsChanged: boolean;
  current: { stock_qty: number | null; variant_stock: OptionStock | null };
  request: StockRequest | null;
}): StockPlan {
  const { optionIds, optionsChanged, current, request } = options;
  if (request) {
    if (!request.byOption) return { ok: true, write: { stock_qty: request.stockQty, variant_stock: null } };
    if (optionIds.length === 0) return { ok: false, error: "Add options before counting stock for each one" };
    if (request.optionCounts.length !== optionIds.length) return { ok: false, error: "Enter the stock for each option" };
    const stock: OptionStock = {};
    for (let i = 0; i < optionIds.length; i++) {
      const raw = request.optionCounts[i];
      const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw.trim()) : NaN;
      if (!Number.isInteger(n) || n < 0 || n > MAX_STOCK) return { ok: false, error: "Stock must be a whole number of 0 or more" };
      stock[optionIds[i]] = n;
    }
    return { ok: true, write: { stock_qty: optionStockTotal(stock), variant_stock: optionStockToDb(stock) } };
  }
  if (!optionsChanged || !current.variant_stock) return { ok: true, write: null };
  // All options removed: the item keeps its units as one count
  if (optionIds.length === 0) return { ok: true, write: { stock_qty: optionStockTotal(current.variant_stock), variant_stock: null } };
  const fitted = fitOptionStock(current.variant_stock, optionIds);
  return { ok: true, write: { stock_qty: optionStockTotal(fitted), variant_stock: optionStockToDb(fitted) } };
}

// ---- Orders taking and giving back stock ----

/** Units one order takes from one item, or from one option of it */
export interface Reservation {
  itemId: string;
  /** Set when the units come from the option's own count */
  optionId: string | null;
  quantity: number;
}

const pathFor = (optionId: string) => {
  // Ids are checked when options are saved; checked again so nothing else can reach the SQL
  if (!OPTION_ID.test(optionId)) throw new Error("Invalid option id");
  return `$."${optionId}"`;
};

/** Columns returned by takeStock, for the running-low alerts */
export const TAKEN_COLUMNS = "id, name_en, name_ar, stock_qty, variant_stock, variants";

/**
 * Take an order's units. `guard` is extra SQL (with its args) that must be true, e.g. that the
 * order was inserted. Item stock is only taken while the item isn't counted per option, and
 * option stock always comes off the item total too, so the total stays the sum.
 */
export function takeStock(catalogId: string, r: Reservation, guard: { sql: string; args: InValue[] }): InStatement {
  if (r.optionId) {
    const path = pathFor(r.optionId);
    return {
      // Counts are cast to whole numbers: the client sends numbers as REAL, and JSON keeps types.
      // An option whose entry is gone becomes null, which the trigger refuses: never sold blind.
      // If the owner has since gone back to one count for the item, it comes off that.
      sql: `UPDATE menu_items SET
              stock_qty = stock_qty - ?,
              variant_stock = CASE WHEN variant_stock IS NULL THEN NULL
                                   ELSE json_set(variant_stock, ?, json_extract(variant_stock, ?) - CAST(? AS INTEGER)) END
            WHERE id = ? AND catalog_id = ? AND stock_qty IS NOT NULL AND ${guard.sql}
            RETURNING ${TAKEN_COLUMNS}`,
      args: [r.quantity, path, path, r.quantity, r.itemId, catalogId, ...guard.args],
    };
  }
  return {
    sql: `UPDATE menu_items SET stock_qty = stock_qty - ?
          WHERE id = ? AND catalog_id = ? AND stock_qty IS NOT NULL AND variant_stock IS NULL AND ${guard.sql}
          RETURNING ${TAKEN_COLUMNS}`,
    args: [r.quantity, r.itemId, catalogId, ...guard.args],
  };
}

/**
 * Give an order's units back (cancelled). Mirrors takeStock: units go back to the option while it
 * still has an entry, or to the item when it is no longer counted per option. Units for an option
 * that has since been removed have nowhere to go and are dropped.
 */
export function giveBackStock(catalogId: string, r: Reservation, guard: { sql: string; args: InValue[] }): InStatement {
  if (r.optionId) {
    const path = pathFor(r.optionId);
    return {
      sql: `UPDATE menu_items SET
              stock_qty = CASE WHEN variant_stock IS NULL OR json_type(variant_stock, ?) = 'integer' THEN stock_qty + ? ELSE stock_qty END,
              variant_stock = CASE WHEN variant_stock IS NOT NULL AND json_type(variant_stock, ?) = 'integer'
                                   THEN json_set(variant_stock, ?, json_extract(variant_stock, ?) + CAST(? AS INTEGER)) ELSE variant_stock END
            WHERE id = ? AND catalog_id = ? AND stock_qty IS NOT NULL AND ${guard.sql}`,
      args: [path, r.quantity, path, path, path, r.quantity, r.itemId, catalogId, ...guard.args],
    };
  }
  return {
    sql: `UPDATE menu_items SET stock_qty = stock_qty + ?
          WHERE id = ? AND catalog_id = ? AND stock_qty IS NOT NULL AND variant_stock IS NULL AND ${guard.sql}`,
    args: [r.quantity, r.itemId, catalogId, ...guard.args],
  };
}
