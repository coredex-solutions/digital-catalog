import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canIssueInvoice, cleanPrefix, cleanVatRate, invoiceLabel, parseInvoiceConfig, vatBreakdown, EMPTY_INVOICE } from "../lib/orders/invoice";
import { formatTotal, getPriceConfig } from "../lib/catalog/price";

test("invoice settings are cleaned: lengths, prefix letters, VAT range, email", () => {
  const config = parseInvoiceConfig(
    JSON.stringify({
      legal_name: "Sofra\nSARL",
      address: "Hamra Street\nBeirut",
      phone: " +961 1 234 567 ",
      email: "not an email",
      tax_id: "123456-601",
      vat_rate: "11",
      prefix: "sf-26!",
      footer: "x".repeat(900),
      customer_link: false,
    })
  );
  assert.equal(config.legal_name, "Sofra SARL");
  assert.equal(config.address, "Hamra Street\nBeirut");
  assert.equal(config.phone, "+961 1 234 567");
  assert.equal(config.email, "");
  assert.equal(config.vat_rate, 11);
  assert.equal(config.prefix, "SF26");
  assert.equal(config.footer.length, 500);
  assert.equal(config.customer_link, false);
});

test("missing or broken invoice settings fall back to the defaults", () => {
  assert.deepEqual(parseInvoiceConfig(null), EMPTY_INVOICE);
  assert.deepEqual(parseInvoiceConfig("{oops"), EMPTY_INVOICE);
  assert.equal(parseInvoiceConfig({}).customer_link, true);
  assert.equal(cleanPrefix("!!"), "INV");
  assert.equal(cleanVatRate(-5), 0);
  assert.equal(cleanVatRate(95), 30);
  assert.equal(cleanVatRate("abc"), 0);
});

test("invoice numbers read like INV-00012", () => {
  assert.equal(invoiceLabel("INV", 12), "INV-00012");
  assert.equal(invoiceLabel("sofra", 123456), "SOFRA-123456");
});

test("only orders with priced items that aren't cancelled can get an invoice", () => {
  assert.equal(canIssueInvoice({ status: "new", lines: [{}] }), true);
  assert.equal(canIssueInvoice({ status: "cancelled", lines: [{}] }), false);
  assert.equal(canIssueInvoice({ status: "completed", lines: [] }), false);
});

test("VAT included in prices: the tax part and the part before tax add up to the total", () => {
  const config = getPriceConfig({ currency_primary: "USD", lbp_exchange_rate: 89500, show_dual_currency: true });
  const lines = [
    { price: 11.1, currency: "USD", quantity: 2 },
    { price: 222_000, currency: "LBP", quantity: 1 },
  ];
  const { net, vat } = vatBreakdown(lines, 11);
  const sum = (items: typeof lines) => items.reduce((total, line) => total + (line.currency === "USD" ? line.price : line.price / 89500) * line.quantity, 0);
  assert.ok(Math.abs(sum(net) + sum(vat) - sum(lines)) < 1e-9);
  assert.ok(Math.abs(sum(vat) / sum(lines) - 11 / 111) < 1e-9);
  // Shown with the same currency formatting as every other total
  assert.match(formatTotal(vat, config, "en").primary, /^\$/);
  assert.deepEqual(vatBreakdown(lines, 0), { net: lines, vat: [] });
});

test("each business numbers its invoices 1, 2, 3, once per order, never for cancelled orders", async () => {
  const dir = mkdtempSync(join(tmpdir(), "invoice-test-"));
  // A throwaway SQLite file: this test never touches a real database
  process.env.TURSO_DATABASE_URL = `file:${join(dir, "test.db").replace(/\\/g, "/")}`;
  const { getDb } = await import("../lib/db/client");
  const { issueInvoice } = await import("../lib/orders/invoice");
  const db = getDb();
  try {
    await db.execute(`CREATE TABLE orders (id TEXT PRIMARY KEY, catalog_id TEXT, status TEXT, lines TEXT,
      invoice_number INTEGER, invoice_issued_at TEXT)`);
    await db.execute("CREATE UNIQUE INDEX orders_invoice_number ON orders(catalog_id, invoice_number) WHERE invoice_number IS NOT NULL");
    const add = (id: string, catalog: string, status = "new", lines = '[{"price":5}]') =>
      db.execute({ sql: "INSERT INTO orders (id, catalog_id, status, lines) VALUES (?, ?, ?, ?)", args: [id, catalog, status, lines] });
    await add("a1", "A");
    await add("a2", "A");
    await add("a3", "A", "cancelled");
    await add("a4", "A", "new", "[]");
    await add("b1", "B");

    assert.equal(await issueInvoice("A", "a2"), true);
    assert.equal(await issueInvoice("A", "a1"), true);
    assert.equal(await issueInvoice("A", "a1"), false, "a second call keeps the first number");
    assert.equal(await issueInvoice("A", "a3"), false, "cancelled");
    assert.equal(await issueInvoice("A", "a4"), false, "no priced items");
    assert.equal(await issueInvoice("B", "b1"), true);
    assert.equal(await issueInvoice("B", "a1"), false, "another business's order");

    const numbers = Object.fromEntries((await db.execute("SELECT id, invoice_number FROM orders")).rows.map((row) => [row.id, row.invoice_number]));
    assert.deepEqual(numbers, { a1: 2, a2: 1, a3: null, a4: null, b1: 1 });
  } finally {
    db.close();
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // Windows can hold the file a moment after closing; the temp folder is cleaned up later
    }
  }
});
