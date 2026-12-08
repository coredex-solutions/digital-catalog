// Which products (or options of them) an order just brought down to "running low" (LOW_STOCK or
// fewer) or sold out, so the team's phones can be told once, when it happens, and not again on
// every later order.

import { readVariants } from "../catalog/dish-info";
import { readOptionStock, type Reservation } from "../catalog/option-stock";
import { LOW_STOCK } from "./today";

export interface StockAlert {
  id: string;
  name_en: string;
  name_ar: string;
  /** The option, when stock is counted per option */
  option_en?: string;
  option_ar?: string;
  /** Units left after the order */
  stock_qty: number;
}

const crossed = (before: number, left: number) => (before > LOW_STOCK && left <= LOW_STOCK) || (before > 0 && left <= 0);

/**
 * From the items as the order left them (the rows its stock updates returned, in order) and what
 * it took: what crossed into running low, or reached zero, with this order. Lowest first. Pure.
 */
export function stockAlerts(after: Record<string, unknown>[], taken: Reservation[]): StockAlert[] {
  // An item's last row is its state once all of the order's lines were taken
  const last = new Map<string, Record<string, unknown>>();
  for (const row of after) last.set(String(row.id ?? ""), row);

  const out: StockAlert[] = [];
  for (const r of taken) {
    const row = last.get(r.itemId);
    if (!row || r.quantity <= 0) continue;
    const names = { id: r.itemId, name_en: String(row.name_en ?? ""), name_ar: String(row.name_ar ?? "") };
    const optionStock = readOptionStock(row.variant_stock);
    if (r.optionId) {
      // Taken from an option: its own count (or the item's, if it is no longer counted per option)
      const left = optionStock ? optionStock[r.optionId] : optionStock === null ? Number(row.stock_qty) : NaN;
      if (!Number.isFinite(left) || !crossed(left + r.quantity, left)) continue;
      const option = optionStock ? readVariants(row.variants).find((v) => v.id === r.optionId) : undefined;
      out.push({ ...names, ...(option ? { option_en: option.name_en, option_ar: option.name_ar } : {}), stock_qty: Math.max(0, left) });
    } else {
      const left = Number(row.stock_qty);
      if (optionStock || !Number.isFinite(left) || !crossed(left + r.quantity, left)) continue;
      out.push({ ...names, stock_qty: Math.max(0, left) });
    }
  }
  return out.sort((a, b) => a.stock_qty - b.stock_qty);
}
