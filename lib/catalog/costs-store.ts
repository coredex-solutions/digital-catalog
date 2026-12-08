// Reading and saving item costs (lib/catalog/costs.ts) in the item_costs table.

import type { InStatement } from "@libsql/client";
import { getDb } from "../db/client";
import { lineCostsFor, readOptionCosts, type ItemCost, type LineCost } from "./costs";

/** The costs of these items of one catalog, by item id (items without a cost are left out) */
export async function loadItemCosts(catalogId: string, itemIds: string[]): Promise<Map<string, ItemCost>> {
  const ids = [...new Set(itemIds)];
  if (ids.length === 0) return new Map();
  const result = await getDb().execute({
    sql: `SELECT item_id, cost, currency, option_costs FROM item_costs WHERE catalog_id = ? AND item_id IN (${ids.map(() => "?").join(", ")})`,
    args: [catalogId, ...ids],
  });
  return new Map(
    result.rows.map((row) => [
      String(row.item_id),
      { cost: row.cost == null ? null : Number(row.cost), currency: String(row.currency ?? "USD"), option_costs: readOptionCosts(row.option_costs) },
    ])
  );
}

/**
 * The line costs an order keeps, or null when none of its items has a cost. A failed look-up
 * never stops a sale: the order is saved without costs (its profit is then unknown).
 */
export async function orderLineCosts(catalogId: string, lines: { item_id: string; variant_id: string | null }[]): Promise<(LineCost | null)[] | null> {
  if (lines.length === 0) return null;
  try {
    return lineCostsFor(lines, await loadItemCosts(catalogId, lines.map((line) => line.item_id)));
  } catch (error) {
    console.error("Item costs not read for an order:", error);
    return null;
  }
}

/**
 * Save an item's costs (the item must already be checked to belong to the catalog). Without
 * option costs given (`option_costs` undefined), the options' saved costs are kept.
 */
export function saveCostStatement(
  catalogId: string,
  itemId: string,
  currency: string,
  value: { cost: number | null; option_costs?: Record<string, number> | null }
): InStatement {
  const keepOptions = value.option_costs === undefined;
  return {
    sql: `INSERT INTO item_costs (item_id, catalog_id, cost, currency, option_costs, updated_at)
          VALUES (?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(item_id) DO UPDATE SET
            cost = excluded.cost,
            currency = excluded.currency,
            ${keepOptions ? "" : "option_costs = excluded.option_costs,"}
            updated_at = excluded.updated_at
          WHERE item_costs.catalog_id = excluded.catalog_id`,
    args: [itemId, catalogId, value.cost, currency, value.option_costs ? JSON.stringify(value.option_costs) : null],
  };
}
