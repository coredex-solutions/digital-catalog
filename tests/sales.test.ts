import { test } from "node:test";
import assert from "node:assert/strict";
import { beirutMoment, buildSalesReport, parseRange, salesCsv, type SalesRow } from "../lib/orders/sales";
import type { OrderLineSnapshot } from "../lib/orders/validate";

const line = (item: string, price: number, quantity = 1, currency = "USD"): OrderLineSnapshot => ({
  item_id: item,
  name_en: item,
  name_ar: `ع-${item}`,
  variant_id: null,
  variant_en: null,
  variant_ar: null,
  price,
  currency,
  quantity,
  note: null,
  reserved: 0,
});

let n = 0;
const order = (overrides: Partial<SalesRow>): SalesRow => ({
  number: ++n,
  kind: "order",
  status: "completed",
  order_type: "delivery",
  area: "Hamra",
  payment_method: "cash",
  customer_name: "Rami",
  customer_phone: "03 123 456",
  lines: [line("burger", 10)],
  price_config: { primary: "USD", lbpRate: 89500, rateUpdatedAt: null, showDual: false },
  total_usd: 10,
  delivery_fee: null,
  delivery_currency: null,
  discount: null,
  discount_currency: null,
  coupon_code: null,
  paid_at: null,
  invoice_number: null,
  created_at: "2026-12-02 10:00:00",
  ...overrides,
});

test("times are read in Beirut: 22:30 UTC on 30 November is 00:30 on 1 December", () => {
  assert.deepEqual(beirutMoment("2026-11-30 22:30:00"), { day: "2026-12-01", hour: 0, weekday: 2, time: "00:30" });
  assert.equal(beirutMoment("2026-12-01 18:30:00").hour, 20);
});

test("ranges: dates in order and at most a year", () => {
  assert.deepEqual(parseRange("2026-12-01", "2026-12-07"), { from: "2026-12-01", to: "2026-12-07" });
  assert.equal(parseRange("2026-12-07", "2026-12-01"), null);
  assert.equal(parseRange("2025-01-01", "2026-12-01"), null);
  assert.equal(parseRange("2026-13-01", "2026-12-01"), null);
  assert.equal(parseRange(null, "2026-12-01"), null);
});

test("sales, orders, average, best sellers and breakdowns for a week", () => {
  const rows = [
    // Just after midnight in Beirut on the first day: counted in the range
    order({ created_at: "2026-11-30 22:30:00", lines: [line("burger", 10, 2)], total_usd: 23, delivery_fee: 3, delivery_currency: "USD", paid_at: "2026-12-01 00:00:00" }),
    order({ customer_phone: "+961 3 123 456", payment_method: "whish", lines: [line("fries", 4), line("burger", 10)], total_usd: 12.6, discount: 1.4, discount_currency: "USD", coupon_code: "welcome10", created_at: "2026-12-03 17:00:00" }),
    order({ customer_phone: "70 999 888", order_type: "takeaway", area: null, lines: [line("fries", 360_000, 1, "LBP")], total_usd: 4.02, created_at: "2026-12-03 18:10:00" }),
    order({ status: "cancelled", total_usd: 50, created_at: "2026-12-04 12:00:00" }),
    // Table booking without prices: not a sale
    order({ kind: "booking", lines: [], total_usd: null, order_type: null, created_at: "2026-12-04 12:00:00" }),
    // The week before
    order({ total_usd: 20, created_at: "2026-11-27 12:00:00" }),
    // After the range
    order({ total_usd: 99, created_at: "2026-12-08 12:00:00" }),
  ];
  const first = new Map([
    ["3123456", "2026-10-01 10:00:00"],
    ["70999888", "2026-12-03 18:10:00"],
  ]);
  const report = buildSalesReport(rows, { from: "2026-12-01", to: "2026-12-07" }, first);

  assert.equal(report.step, "day");
  assert.equal(report.series.length, 7);
  assert.deepEqual(report.series[0], { date: "2026-12-01", sales: 23, orders: 1 });
  assert.deepEqual(report.series[2], { date: "2026-12-03", sales: 16.62, orders: 2 });

  const totals = report.totals;
  assert.equal(totals.sales, 39.62);
  assert.equal(totals.orders, 3);
  assert.equal(totals.average, 13.21);
  assert.equal(totals.items, 5);
  assert.equal(totals.customers, 2, "the same number typed two ways is one customer");
  assert.equal(totals.newCustomers, 1);
  assert.equal(totals.cancelled, 1);
  assert.equal(totals.cancelledSales, 50);
  assert.equal(totals.discounts, 1.4);
  assert.equal(totals.delivery, 3);
  assert.equal(totals.paid, 1);
  assert.equal(totals.paidSales, 23);
  assert.equal(report.previous.sales, 20);
  assert.equal(report.previous.orders, 1);

  assert.deepEqual(
    report.products.map((p) => [p.id, p.quantity, p.sales]),
    [
      ["burger", 3, 30],
      ["fries", 2, 8.02],
    ]
  );
  assert.deepEqual(report.payments.map((p) => [p.key, p.orders]), [["cash", 2], ["whish", 1]]);
  assert.deepEqual(report.types.map((p) => p.key), ["delivery", "takeaway"]);
  assert.deepEqual(report.areas.map((p) => [p.key, p.orders]), [["Hamra", 2]]);
  assert.deepEqual(report.coupons, [{ key: "WELCOME10", orders: 1, sales: 12.6, discount: 1.4 }]);
  assert.equal(report.hours[0], 1);
  assert.equal(report.hours[19], 1);
  assert.equal(report.hours[20], 1);
  assert.equal(report.weekdays[2], 1, "Tuesday 1 December");
  assert.equal(report.weekdays[4], 2, "Thursday 3 December");
  assert.equal(report.unconverted, 0);
});

test("orders in L.L. without an exchange rate are counted but not added to the dollar totals", () => {
  const rows = [
    order({ lines: [line("fries", 360_000, 1, "LBP")], total_usd: null, price_config: { primary: "LBP", lbpRate: null, rateUpdatedAt: null, showDual: false } }),
    order({ total_usd: 10 }),
  ];
  const report = buildSalesReport(rows, { from: "2026-12-01", to: "2026-12-07" });
  assert.equal(report.unconverted, 1);
  assert.equal(report.totals.orders, 2);
  assert.equal(report.totals.sales, 10);
  assert.equal(report.totals.average, 10, "the average only uses orders that have a dollar amount");
});

test("long ranges are drawn month by month", () => {
  const report = buildSalesReport([order({ total_usd: 5, created_at: "2026-03-10 10:00:00" })], { from: "2026-01-01", to: "2026-12-07" });
  assert.equal(report.step, "month");
  assert.equal(report.series.length, 12);
  assert.deepEqual(report.series[2], { date: "2026-03", sales: 5, orders: 1 });
});

test("the CSV for the accountant: one line per order, Arabic intact, no formulas", () => {
  const rows = [
    order({ number: 7, customer_name: "=HYPERLINK(\"x\")", invoice_number: 3, paid_at: "2026-12-02 11:00:00", lines: [line("burger", 10, 2)], total_usd: 20 }),
    order({ kind: "booking", lines: [], total_usd: null }),
    order({ created_at: "2026-12-20 10:00:00" }),
  ];
  const csv = salesCsv(rows, { from: "2026-12-01", to: "2026-12-07" }, "ar", { delivery: "توصيل", cash: "نقداً" }, "INV");
  assert.ok(csv.startsWith("﻿"), "byte-order mark for Excel");
  const lines = csv.slice(1).split("\r\n");
  assert.equal(lines.length, 2, "header and the one order in range");
  assert.ok(lines[0].startsWith("التاريخ,الوقت,الطلب"));
  assert.match(lines[1], /^2026-12-02,12:00,7,INV-00003,منتهٍ,توصيل,"'=HYPERLINK\(""x""\)",03 123 456,Hamra,نقداً,نعم,2× ع-burger,,\$20,20$/);
});

test("an area typed in Arabic and in English is one delivery area", () => {
  const ids: Record<string, string> = { beirut: "beirut", "بيروت": "beirut" };
  const rows = [order({ area: "Beirut" }), order({ area: "بيروت" }), order({ area: "Jounieh" })];
  const report = buildSalesReport(rows, { from: "2026-12-01", to: "2026-12-07" }, new Map(), (area) => ids[area.trim().toLowerCase()] ?? area.trim());
  assert.deepEqual(report.areas.map((a) => [a.key, a.orders]), [["beirut", 2], ["Jounieh", 1]]);
});
