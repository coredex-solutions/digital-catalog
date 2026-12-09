// What items cost the business, for profit in the sales report (table item_costs, migration
// 20261210). A cost sits next to every price: an item without options has one cost, an item with
// options has one per option (a large pizza costs more to make than a small one). Costs are
// private: they live outside menu_items, so they never reach the published menu, customers or
// the AI assistant. Each order keeps its lines' costs as they were (orders.line_costs), so
// changing a cost later never rewrites past profit.
// Pure, so the item form uses the same rules; the database side is in costs-store.ts.

import { parseItemPrice } from "./price";
import { toWesternDigits } from "../utils/digits";
import { isOwnerRole } from "../auth/roles";

/**
 * Only the owner sees and changes costs, and the profit worked out from them: editors and viewers
 * get items, sales reports and spreadsheets without them.
 */
export const seesCosts = (role: unknown): boolean => isOwnerRole(role);

export interface ItemCost {
  /** Per unit, for an item without options; null = not known */
  cost: number | null;
  currency: string;
  /** Per unit for each option, by option id (only the options that have a cost) */
  option_costs: Record<string, number> | null;
}

/** One unit's cost as an order line keeps it */
export interface LineCost {
  cost: number;
  currency: string;
}

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const blank = (value: unknown) => value === undefined || value === null || (typeof value === "string" && value.trim() === "");

/** A cost typed by the owner: empty clears it; Arabic digits are fine */
export function parseCost(value: unknown): number | null | undefined {
  if (blank(value)) return null;
  const price = parseItemPrice(typeof value === "string" ? toWesternDigits(value).trim() : value);
  return price === null ? undefined : price;
}

/** option_costs as stored (JSON text) or sent (an object): only real amounts are kept */
export function readOptionCosts(value: unknown): Record<string, number> | null {
  let data: unknown = value;
  if (typeof value === "string") {
    try {
      data = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const costs: Record<string, number> = {};
  for (const [id, amount] of Object.entries(data as Record<string, unknown>)) {
    if (typeof amount === "number" && Number.isFinite(amount) && amount >= 0) costs[id] = amount;
  }
  return Object.keys(costs).length > 0 ? costs : null;
}

/**
 * The costs to save from the item form: `cost` for an item without options, or each option's
 * `cost` (sent with the option, in the same order as `optionIds`, which the options have once
 * saved). An item with options keeps no cost of its own: each option has its own price.
 */
export function planCosts(input: { cost: unknown; optionCosts: unknown[] }, optionIds: string[]): Parsed<Omit<ItemCost, "currency">> {
  if (optionIds.length === 0) {
    const cost = parseCost(input.cost);
    if (cost === undefined) return { ok: false, error: "The cost must be a number of 0 or more" };
    return { ok: true, value: { cost, option_costs: null } };
  }
  const costs: Record<string, number> = {};
  for (const [index, id] of optionIds.entries()) {
    const cost = parseCost(input.optionCosts[index]);
    if (cost === undefined) return { ok: false, error: `Option ${index + 1}'s cost must be a number of 0 or more` };
    if (cost !== null) costs[id] = cost;
  }
  return { ok: true, value: { cost: null, option_costs: Object.keys(costs).length > 0 ? costs : null } };
}

/** What one unit of an order line costs: its option's cost, or the item's; null = not known */
export function unitCost(cost: ItemCost | undefined, variantId: string | null): LineCost | null {
  if (!cost) return null;
  const amount = variantId ? cost.option_costs?.[variantId] : cost.cost;
  return amount == null ? null : { cost: amount, currency: cost.currency || "USD" };
}

/** An order's line costs to keep with it, one per line; null when no line has a cost */
export function lineCostsFor(lines: { item_id: string; variant_id: string | null }[], costs: Map<string, ItemCost>): (LineCost | null)[] | null {
  const list = lines.map((line) => unitCost(costs.get(line.item_id), line.variant_id));
  return list.some(Boolean) ? list : null;
}

/** orders.line_costs as stored: entries that aren't a real amount count as unknown */
export function readLineCosts(value: unknown): (LineCost | null)[] | null {
  if (value == null) return null;
  try {
    const data = JSON.parse(String(value));
    if (!Array.isArray(data)) return null;
    return data.map((entry) =>
      entry && typeof entry === "object" && typeof entry.cost === "number" && Number.isFinite(entry.cost) && entry.cost >= 0
        ? { cost: entry.cost, currency: typeof entry.currency === "string" ? entry.currency : "USD" }
        : null
    );
  } catch {
    return null;
  }
}

/** Profit on one sale and its margin (share of the price kept), for the item form; margin null at a price of 0 */
export function profitOf(price: number, cost: number): { profit: number; margin: number | null } {
  const profit = price - cost;
  return { profit, margin: price > 0 ? (profit / price) * 100 : null };
}
