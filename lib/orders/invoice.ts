// Invoices for orders (migration 20261208_invoices.sql).
//
// - An order gets an invoice number the first time it is marked paid or finished, or when the
//   team taps "Issue invoice". The number is the business's own sequence (1, 2, 3…), never
//   reused and never changed, so a printed invoice always matches the dashboard.
// - Cancelled orders and orders with no priced items (table bookings) get no invoice. An order
//   cancelled after its invoice was issued keeps the number; the invoice then says "Cancelled".
// - The business's details (legal name, address, tax number, VAT) live in
//   catalog_settings.invoice_config as JSON, edited in Settings → Invoices.
// - Prices on the page already include VAT (as Lebanese law requires for consumer prices), so
//   the VAT shown is the part of the total that is tax, not an amount added on top.

import { getDb } from "../db/client";
import type { PricedLine } from "../catalog/price";

export interface InvoiceConfig {
  /** Name on the invoice when it differs from the page name (e.g. "Sofra SARL") */
  legal_name: string;
  address: string;
  phone: string;
  email: string;
  /** VAT or Ministry of Finance registration number */
  tax_id: string;
  /** VAT included in the prices, in percent (Lebanon: 11). 0 = no VAT line */
  vat_rate: number;
  /** Letters before the number, e.g. INV → INV-00012 */
  prefix: string;
  /** A short note at the bottom: thanks, return policy, bank details… */
  footer: string;
  /** Customers can open their invoice from their order page */
  customer_link: boolean;
}

export const EMPTY_INVOICE: InvoiceConfig = {
  legal_name: "",
  address: "",
  phone: "",
  email: "",
  tax_id: "",
  vat_rate: 0,
  prefix: "INV",
  footer: "",
  customer_link: true,
};

export const MAX_VAT_RATE = 30;

const text = (value: unknown, max: number) =>
  String(value ?? "")
    // No control characters; keep line breaks only where a field allows them
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "")
    .trim()
    .slice(0, max);

const oneLine = (value: unknown, max: number) => text(value, max).replace(/\s*\n\s*/g, " ");

export function cleanPrefix(value: unknown): string {
  const prefix = String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  return prefix || EMPTY_INVOICE.prefix;
}

export function cleanVatRate(value: unknown): number {
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  return Math.min(MAX_VAT_RATE, Math.round(rate * 100) / 100);
}

function cleanEmail(value: unknown): string {
  const email = oneLine(value, 120);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

/** Cleaned settings from the stored JSON (or the settings form); bad values fall back to defaults */
export function parseInvoiceConfig(value: unknown): InvoiceConfig {
  let raw: unknown = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      raw = null;
    }
  }
  if (!raw || typeof raw !== "object") return { ...EMPTY_INVOICE };
  const input = raw as Record<string, unknown>;
  return {
    legal_name: oneLine(input.legal_name, 120),
    address: text(input.address, 300),
    phone: oneLine(input.phone, 40),
    email: cleanEmail(input.email),
    tax_id: oneLine(input.tax_id, 40),
    vat_rate: cleanVatRate(input.vat_rate),
    prefix: cleanPrefix(input.prefix),
    footer: text(input.footer, 500),
    customer_link: input.customer_link !== false,
  };
}

/** INV-00012 */
export function invoiceLabel(prefix: string, number: number): string {
  return `${cleanPrefix(prefix)}-${String(number).padStart(5, "0")}`;
}

/** Whether an order can be given an invoice now */
export function canIssueInvoice(order: { status: string; lines: unknown[] }): boolean {
  return order.status !== "cancelled" && order.lines.length > 0;
}

/**
 * The tax part and the part before tax of prices that include VAT, as lines in the same
 * currencies, so the existing total formatting (USD, LBP or both) can show them.
 */
export function vatBreakdown<T extends PricedLine>(lines: T[], rate: number): { net: T[]; vat: T[] } {
  if (!(rate > 0)) return { net: lines, vat: [] };
  const share = rate / (100 + rate);
  return {
    net: lines.map((line) => ({ ...line, price: line.price * (1 - share) })),
    vat: lines.map((line) => ({ ...line, price: line.price * share })),
  };
}

/**
 * Give the order the business's next invoice number, if it has none yet and can have one.
 * One statement, so it can't hand out the same number twice; the unique index
 * orders_invoice_number backs that up if two run at the very same moment, and the loser retries.
 * Returns whether a number was given now.
 */
export async function issueInvoice(catalogId: string, orderId: string): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await getDb().execute({
        sql: `UPDATE orders
              SET invoice_number = (SELECT COALESCE(MAX(invoice_number), 0) + 1 FROM orders WHERE catalog_id = ?),
                  invoice_issued_at = datetime('now')
              WHERE id = ? AND catalog_id = ? AND invoice_number IS NULL AND status != 'cancelled'
                AND lines IS NOT NULL AND lines NOT IN ('', '[]')`,
        args: [catalogId, orderId, catalogId],
      });
      return result.rowsAffected > 0;
    } catch (error) {
      if (!/UNIQUE/i.test(String(error instanceof Error ? error.message : error)) || attempt === 2) throw error;
    }
  }
  return false;
}
