// Which products an order just brought down to "running low" (LOW_STOCK or fewer) or sold out,
// so the team's phones can be told once, when it happens, and not again on every later order.

import { LOW_STOCK } from "./today";

export interface StockAlert {
  id: string;
  name_en: string;
  name_ar: string;
  /** Units left after the order */
  stock_qty: number;
}

/**
 * From the items' stock after an order and what the order took: those that crossed into running
 * low, or reached zero, with this order. Lowest first. Pure, for tests.
 */
export function stockAlerts(after: Record<string, unknown>[], taken: Map<string, number>): StockAlert[] {
  const out: StockAlert[] = [];
  for (const row of after) {
    const id = String(row.id ?? "");
    const left = Number(row.stock_qty);
    const quantity = taken.get(id) ?? 0;
    if (!id || !Number.isFinite(left) || quantity <= 0) continue;
    const before = left + quantity;
    const turnedLow = before > LOW_STOCK && left <= LOW_STOCK;
    const soldOut = before > 0 && left <= 0;
    if (turnedLow || soldOut) out.push({ id, name_en: String(row.name_en ?? ""), name_ar: String(row.name_ar ?? ""), stock_qty: Math.max(0, left) });
  }
  return out.sort((a, b) => a.stock_qty - b.stock_qty);
}
