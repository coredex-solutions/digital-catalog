import { test } from "node:test";
import assert from "node:assert/strict";
import { fitOptionStock, giveBackStock, optionStockTotal, planItemStock, readOptionStock, takeStock } from "@/lib/catalog/option-stock";
import { withLiveStock } from "@/lib/catalog/publishing";
import { lowStockFrom } from "@/lib/orders/today";
import { parseVariantsInput } from "@/lib/catalog/dish-info";

const options = JSON.stringify([
  { id: "r", name_en: "Red", name_ar: "أحمر", price: 20 },
  { id: "b", name_en: "Blue", name_ar: "أزرق", price: 20 },
]);

test("readOptionStock keeps only whole, non-negative counts for valid ids", () => {
  assert.deepEqual(readOptionStock('{"r":3,"b":0}'), { r: 3, b: 0 });
  assert.deepEqual(readOptionStock({ r: 2, "bad id!": 4, b: -1, g: 1.5 }), { r: 2 });
  for (const empty of [null, undefined, "", "not json", "[1,2]"]) assert.equal(readOptionStock(empty), null, String(empty));
  assert.equal(optionStockTotal({ r: 3, b: 2 }), 5);
  assert.equal(optionStockTotal({ r: 3, b: 2 }, ["r", "gone"]), 3);
  assert.deepEqual(fitOptionStock({ r: 3, old: 9 }, ["r", "new"]), { r: 3, new: 0 });
});

test("planItemStock: what a save writes, keeping the total equal to the options' sum", () => {
  const current = { stock_qty: 5, variant_stock: { r: 3, b: 2 } };
  // The owner set counts per option
  assert.deepEqual(planItemStock({ optionIds: ["r", "b"], optionsChanged: false, current, request: { byOption: true, optionCounts: ["4", 1], stockQty: null } }), {
    ok: true,
    write: { stock_qty: 5, variant_stock: '{"r":4,"b":1}' },
  });
  // Back to one count for the item
  assert.deepEqual(planItemStock({ optionIds: ["r", "b"], optionsChanged: false, current, request: { byOption: false, optionCounts: [], stockQty: 7 } }), {
    ok: true,
    write: { stock_qty: 7, variant_stock: null },
  });
  // Bad counts and missing options are refused
  assert.equal(planItemStock({ optionIds: ["r", "b"], optionsChanged: false, current, request: { byOption: true, optionCounts: ["4"], stockQty: null } }).ok, false);
  assert.equal(planItemStock({ optionIds: ["r"], optionsChanged: false, current, request: { byOption: true, optionCounts: ["-1"], stockQty: null } }).ok, false);
  assert.equal(planItemStock({ optionIds: ["r"], optionsChanged: false, current, request: { byOption: true, optionCounts: ["2.5"], stockQty: null } }).ok, false);
  assert.equal(planItemStock({ optionIds: [], optionsChanged: false, current, request: { byOption: true, optionCounts: [], stockQty: null } }).ok, false);
  // Stock not sent: left alone, unless options changed (a removed option's units go, a new one starts at 0)
  assert.deepEqual(planItemStock({ optionIds: ["r", "b"], optionsChanged: false, current, request: null }), { ok: true, write: null });
  assert.deepEqual(planItemStock({ optionIds: ["r", "n"], optionsChanged: true, current, request: null }), {
    ok: true,
    write: { stock_qty: 3, variant_stock: '{"r":3,"n":0}' },
  });
  // All options removed: the units stay, as one count
  assert.deepEqual(planItemStock({ optionIds: [], optionsChanged: true, current, request: null }), { ok: true, write: { stock_qty: 5, variant_stock: null } });
  // Not counted per option: options changing doesn't touch stock
  assert.deepEqual(planItemStock({ optionIds: ["r"], optionsChanged: true, current: { stock_qty: 4, variant_stock: null }, request: null }), { ok: true, write: null });
});

test("withLiveStock: the published page's stock follows the published options", () => {
  const live = { is_available: 1, stock_qty: 9, variant_stock: '{"r":3,"b":2,"draftOnly":4}' };
  const published = withLiveStock({ id: "x", variants: options }, live);
  // The option added in the draft isn't published: its units don't count yet
  assert.equal(published.stock_qty, 5);
  assert.equal(published.variant_stock, '{"r":3,"b":2}');
  // A published item without options whose draft counts per option can't sell until published
  assert.equal(withLiveStock({ id: "x", variants: null }, live).stock_qty, 0);
  // …but restoring such a version keeps the units as one count
  assert.deepEqual([withLiveStock({ id: "x", variants: null }, live, true).stock_qty, withLiveStock({ id: "x", variants: null }, live, true).variant_stock], [9, null]);
  // Not counted per option: as before
  assert.equal(withLiveStock({ id: "x", variants: options }, { is_available: 0, stock_qty: 4, variant_stock: null }).stock_qty, 4);
});

test("lowStockFrom: items low as a whole, or each low option by name", () => {
  const rows = [
    { id: "soap", name_en: "Soap", name_ar: "صابون", stock_qty: 2, variant_stock: null, variants: null },
    { id: "scarf", name_en: "Scarf", name_ar: "وشاح", stock_qty: 12, variant_stock: '{"r":0,"b":12}', variants: options },
    { id: "oil", name_en: "Oil", name_ar: "زيت", stock_qty: 30, variant_stock: null, variants: null },
  ];
  assert.deepEqual(
    lowStockFrom(rows).map((r) => [r.key, r.option_en ?? null, r.stock_qty]),
    [["scarf:r", "Red", 0], ["soap", null, 2]]
  );
});

test("take and give back: option ids are checked before they reach the SQL", () => {
  const guard = { sql: "1", args: [] };
  assert.throws(() => takeStock("c", { itemId: "i", optionId: 'x"; DROP', quantity: 1 }, guard));
  assert.throws(() => giveBackStock("c", { itemId: "i", optionId: "$.x", quantity: 1 }, guard));
  assert.match((takeStock("c", { itemId: "i", optionId: "r", quantity: 1 }, guard) as { sql: string }).sql, /json_set/);
  assert.match((takeStock("c", { itemId: "i", optionId: null, quantity: 1 }, guard) as { sql: string }).sql, /variant_stock IS NULL/);
});

test("new options get random ids, never an id an earlier option had", () => {
  const parsed = parseVariantsInput([
    { id: "r", name_en: "Red", price: 1 },
    { name_en: "Green", price: 1 },
    { name_en: "Pink", price: 1 },
  ]);
  assert.ok(parsed.ok);
  const [kept, a, b] = parsed.value.map((v) => v.id);
  assert.equal(kept, "r");
  assert.match(a, /^o[0-9a-z]{10}$/);
  assert.notEqual(a, b);
  assert.notEqual(a, "v1");
});
