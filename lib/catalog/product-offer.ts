// What a product page says about price and stock, in one place, so everything that repeats it
// to other services says the same: the product page's structured data (Google), and the
// product feed (Google Merchant Center, Meta catalogs for ads and WhatsApp). Google and Meta
// both refuse products whose feed price or stock differs from the page.

import { lowestVariantPrice, readVariants } from "./dish-info";
import type { PriceConfig } from "./price";
import { isItemAvailable } from "../orders/context";

export interface Money {
  amount: number;
  /** ISO code: USD or LBP (or whatever the item was entered in) */
  currency: string;
}

export interface ProductOffer {
  /** The price the page shows first: the item's, or "from" the cheapest option */
  price: Money;
  /** The crossed-out price before a sale, when it is higher */
  wasPrice: Money | null;
  inStock: boolean;
  hasOptions: boolean;
}

/**
 * An amount as the page shows it first: in the shop's main currency when a rate is set (LBP
 * rounded to the nearest 1,000, as on the page), otherwise exactly as entered. Mirrors
 * formatPrice's primary amount.
 */
export function shownMoney(amount: number, currency: string | null | undefined, config: PriceConfig): Money {
  const code = (currency || "USD").toUpperCase();
  if ((code !== "USD" && code !== "LBP") || config.lbpRate === null || code === config.primary) {
    return { amount: code === "LBP" ? Math.round(amount) : Math.round(amount * 100) / 100, currency: code };
  }
  if (config.primary === "LBP") return { amount: Math.round((amount * config.lbpRate) / 1000) * 1000, currency: "LBP" };
  return { amount: Math.round((amount / config.lbpRate) * 100) / 100, currency: "USD" };
}

/** Price and stock of one published item (a row as getFullCatalogData returns it) */
export function productOffer(item: Record<string, unknown>, trackStock: boolean, config: PriceConfig): ProductOffer {
  const variants = readVariants(item.variants);
  const from = lowestVariantPrice(variants) ?? Number(item.price);
  const was = item.compare_at_price == null ? null : Number(item.compare_at_price);
  const currency = typeof item.currency === "string" ? item.currency : "USD";
  return {
    price: shownMoney(from, currency, config),
    wasPrice: was !== null && Number.isFinite(was) && was > from ? shownMoney(was, currency, config) : null,
    // Counted per option, the item total is the options' sum: in stock while any option is
    inStock: isItemAvailable(item, trackStock),
    hasOptions: variants.length > 0,
  };
}

/** "20.00 USD", "1500000 LBP": the format Google and Meta feeds take */
export function feedPrice(money: Money): string {
  return money.currency === "LBP" ? `${Math.round(money.amount)} LBP` : `${money.amount.toFixed(2)} ${money.currency}`;
}
