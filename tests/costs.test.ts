// What items cost the business and the profit they make: the costs the item form saves, what an
// order keeps, and the profit the sales report and its spreadsheet work out from them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lineCostsFor, parseCost, planCosts, profitOf, readLineCosts, readOptionCosts, seesCosts, unitCost, type ItemCost } from "../lib/catalog/costs";
import { buildSalesReport, lineProfits, salesCsv, withoutProfit, type SalesRow } from "../lib/orders/sales";
import { categoriesFromTable, parseTable } from "../lib/catalog/import";
import type { OrderLineSnapshot } from "../lib/orders/validate";

test("a cost as typed: empty clears it, Arabic digits work, anything else is refused", () => {
  assert.equal(parseCost(""), null);
  assert.equal(parseCost(null), null);
  assert.equal(parseCost("٢٫٥"), 2.5);
  assert.equal(parseCost(4), 4);
  assert.equal(parseCost("-1"), undefined);
  assert.equal(parseCost("abc"), undefined);
});

test("the form's costs: one for an item without options, one per option otherwise", () => {
  assert.deepEqual(planCosts({ cost: "3.5", optionCosts: [] }, []), { ok: true, value: { cost: 3.5, option_costs: null } });
  // With options the item keeps no cost of its own; an option left empty has no cost
  assert.deepEqual(planCosts({ cost: "3.5", optionCosts: ["2", "", "4"] }, ["s", "m", "l"]), { ok: true, value: { cost: null, option_costs: { s: 2, l: 4 } } });
  assert.deepEqual(planCosts({ cost: "", optionCosts: ["", ""] }, ["s", "m"]), { ok: true, value: { cost: null, option_costs: null } });
  const bad = planCosts({ cost: "", optionCosts: ["1", "x"] }, ["s", "m"]);
  assert.equal(bad.ok, false);
  assert.match(!bad.ok ? bad.error : "", /Option 2/);
  assert.deepEqual(readOptionCosts('{"s":2,"m":"x","l":-1}'), { s: 2 });
  assert.equal(readOptionCosts("not json"), null);
});

test("an order keeps each line's unit cost: the option's, or the item's", () => {
  const costs = new Map<string, ItemCost>([
    ["pizza", { cost: null, currency: "USD", option_costs: { small: 2, large: 4 } }],
    ["soda", { cost: 0.4, currency: "USD", option_costs: null }],
    ["kaak", { cost: 45000, currency: "LBP", option_costs: null }],
  ]);
  assert.deepEqual(unitCost(costs.get("pizza"), "large"), { cost: 4, currency: "USD" });
  // An option without a cost isn't given the item's: sizes cost different amounts
  assert.equal(unitCost(costs.get("pizza"), "medium"), null);
  assert.deepEqual(
    lineCostsFor(
      [
        { item_id: "pizza", variant_id: "small" },
        { item_id: "soda", variant_id: null },
        { item_id: "fries", variant_id: null },
        { item_id: "kaak", variant_id: null },
      ],
      costs
    ),
    [{ cost: 2, currency: "USD" }, { cost: 0.4, currency: "USD" }, null, { cost: 45000, currency: "LBP" }]
  );
  // Nothing known: nothing kept
  assert.equal(lineCostsFor([{ item_id: "fries", variant_id: null }], costs), null);
  assert.deepEqual(readLineCosts('[{"cost":2,"currency":"USD"},null,{"cost":"x"}]'), [{ cost: 2, currency: "USD" }, null, null]);
  assert.equal(readLineCosts(null), null);
});

test("profit and margin on one sale, for the item form", () => {
  assert.deepEqual(profitOf(10, 4), { profit: 6, margin: 60 });
  assert.deepEqual(profitOf(0, 1), { profit: -1, margin: null });
});

const line = (item: string, price: number, quantity = 1, currency = "USD"): OrderLineSnapshot => ({
  item_id: item,
  name_en: item,
  name_ar: item,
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
  area: null,
  payment_method: "cash",
  customer_name: "Rami",
  customer_phone: `03 000 ${String(n).padStart(3, "0")}`,
  lines: [line("burger", 10)],
  line_costs: null,
  price_config: { primary: "USD", lbpRate: 90000, rateUpdatedAt: null, showDual: false },
  total_usd: null,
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

test("a coupon comes off each line by its share, delivery isn't item sales, costs convert at the order's rate", () => {
  const row = order({
    lines: [line("burger", 10, 2), line("kaak", 90000, 1, "LBP")],
    // 2 × $10 + $1 = $21 of items; $4.20 off (20%) and a $3 delivery fee
    discount: 4.2,
    discount_currency: "USD",
    delivery_fee: 3,
    delivery_currency: "USD",
    line_costs: [{ cost: 4, currency: "USD" }, { cost: 45000, currency: "LBP" }],
  });
  const [burger, kaak] = lineProfits(row);
  assert.equal(burger.net, 16);
  assert.equal(burger.cost, 8);
  assert.ok(Math.abs(kaak.net! - 0.8) < 1e-9);
  assert.equal(kaak.cost, 0.5);
  // No exchange rate: an L.L. line can't be counted
  assert.deepEqual(lineProfits({ ...row, price_config: { primary: "USD", lbpRate: null, rateUpdatedAt: null, showDual: false } })[1], { net: null, cost: null });
});

test("the report's profit counts only lines with a cost, says how much it covers, and leaves cancelled orders out", () => {
  const range = { from: "2026-12-01", to: "2026-12-07" };
  const rows = [
    order({ lines: [line("burger", 10, 2), line("fries", 3)], line_costs: [{ cost: 4, currency: "USD" }, null] }),
    order({ lines: [line("burger", 10)], line_costs: [{ cost: 4, currency: "USD" }], discount: 1, discount_currency: "USD" }),
    order({ lines: [line("burger", 10)], line_costs: [{ cost: 4, currency: "USD" }], status: "cancelled" }),
    // The week before: an order from before costs were added
    order({ created_at: "2026-11-26 10:00:00", lines: [line("burger", 10)] }),
  ];
  const { totals, previous, products } = buildSalesReport(rows, range);
  // Items: 20 + 3 + (10 − 1) = 32; with a cost: 20 + 9 = 29, costing 8 + 4 = 12
  assert.equal(totals.itemSales, 32);
  assert.equal(totals.costedSales, 29);
  assert.equal(totals.cost, 12);
  assert.equal(totals.profit, 17);
  assert.deepEqual([previous.itemSales, previous.costedSales, previous.profit], [10, 0, 0]);
  const burger = products.find((p) => p.id === "burger")!;
  assert.equal(burger.profit, 17);
  assert.equal(burger.margin, 58.62);
  assert.equal(products.find((p) => p.id === "fries")!.profit, null);
});

test("the spreadsheet gives an order's cost and profit only when every line has a cost", () => {
  const rows = [
    order({ number: 1, lines: [line("burger", 10, 2)], line_costs: [{ cost: 4, currency: "USD" }], discount: 2, discount_currency: "USD", delivery_fee: 3, delivery_currency: "USD" }),
    order({ number: 2, lines: [line("burger", 10), line("fries", 3)], line_costs: [{ cost: 4, currency: "USD" }, null] }),
    order({ number: 3, lines: [line("burger", 10)], line_costs: [{ cost: 4, currency: "USD" }], status: "cancelled" }),
  ];
  const csv = salesCsv(rows, null, "en", {}, "INV", true).replace(/^﻿/, "").split("\r\n");
  assert.match(csv[0], /,Total \(USD\),Cost of items \(USD\),Profit on items \(USD\)$/);
  // $20 of burgers less $2 off = $18, minus $8: delivery isn't part of it
  assert.match(csv[1], /,8,10$/);
  assert.match(csv[2], /,,$/);
  assert.match(csv[3], /,,$/);
  // Without profit (services, stays): the columns aren't there
  assert.doesNotMatch(salesCsv(rows, null, "en", {}, "INV").split("\r\n")[0], /Cost of items/);
});

test("a spreadsheet's Cost column is only read as the price when there is no Price column", () => {
  const both = categoriesFromTable(parseTable("Name,Cost,Price\nHummus,1.5,4\n"), "USD");
  assert.equal(both.categories[0].dishes[0].price, 4);
  const costOnly = categoriesFromTable(parseTable("Name,Cost\nHummus,4\n"), "USD");
  assert.equal(costOnly.categories[0].dishes[0].price, 4);
});

test("only the owner sees costs and profit: the team's report has none of it", () => {
  // "admin" and no role are owners from before team roles
  assert.deepEqual(["owner", "admin", null, undefined, "editor", "viewer"].map(seesCosts), [true, true, true, true, false, false]);
  const report = buildSalesReport(
    [order({ lines: [line("burger", 10)], line_costs: [{ cost: 4, currency: "USD" }] })],
    { from: "2026-12-01", to: "2026-12-07" }
  );
  const team = withoutProfit(report);
  const text = JSON.stringify(team);
  assert.doesNotMatch(text, /"profit"|"margin"|"cost"|"costedSales"/);
  // Everything else is the same
  assert.equal(team.totals.sales, report.totals.sales);
  assert.equal(team.totals.itemSales, report.totals.itemSales);
  assert.deepEqual(team.products.map((p) => [p.id, p.quantity, p.sales]), report.products.map((p) => [p.id, p.quantity, p.sales]));
});
