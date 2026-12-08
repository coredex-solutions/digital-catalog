import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBulk, priceUpdate, scalePrice } from "../lib/catalog/bulk";
import { describePrompt, readDescriptions } from "../lib/ai/describe";

test("parseBulk: actions, limits and bad input", () => {
  assert.deepEqual(parseBulk({ ids: ["a", "b", "a"], action: "hide" }), { ok: true, value: { ids: ["a", "b"], action: { type: "hide" } } });
  assert.equal(parseBulk({ ids: [], action: "hide" }).ok, false);
  assert.equal(parseBulk({ ids: Array.from({ length: 501 }, (_, i) => `i${i}`), action: "hide" }).ok, false);
  assert.equal(parseBulk({ ids: ["a"], action: "drop_table" }).ok, false);
  assert.equal(parseBulk({ ids: ["a"], action: "category" }).ok, false);
  assert.deepEqual(parseBulk({ ids: ["a"], action: "category", category_id: "c1" }), { ok: true, value: { ids: ["a"], action: { type: "category", categoryId: "c1" } } });
  assert.deepEqual(parseBulk({ ids: ["a"], action: "price", percent: "10" }), { ok: true, value: { ids: ["a"], action: { type: "price", percent: 10 } } });
  for (const percent of [0, -95, 600, "abc", null]) assert.equal(parseBulk({ ids: ["a"], action: "price", percent }).ok, false, String(percent));
  assert.equal(parseBulk(null).ok, false);
});

test("scalePrice: dollars to the cent, L.L. to the nearest 1,000, never below zero", () => {
  assert.equal(scalePrice(10, 10, "USD"), 11);
  assert.equal(scalePrice(4.99, 15, "USD"), 5.74);
  assert.equal(scalePrice(9.99, -50, "USD"), 5);
  assert.equal(scalePrice(450_000, 10, "LBP"), 495_000);
  assert.equal(scalePrice(275_000, 7, "LBP"), 294_000);
  assert.equal(scalePrice(0, 20, "USD"), 0);
});

test("priceUpdate: options, old price and weekend price move together", () => {
  const update = priceUpdate(
    {
      id: "x",
      category_id: "c",
      price: 6,
      currency: "USD",
      variants: JSON.stringify([
        { id: "r", name_en: "Regular", name_ar: "عادي", price: 6 },
        { id: "l", name_en: "Large", name_ar: "كبير", price: 8 },
      ]),
      compare_at_price: 10,
      weekend_price: null,
    },
    10
  );
  assert.equal(update.price, 6.6);
  assert.deepEqual(JSON.parse(String(update.variants)).map((v: { price: number }) => v.price), [6.6, 8.8]);
  assert.equal(update.compare_at_price, 11);
  assert.equal(update.weekend_price, null);
  const plain = priceUpdate({ id: "y", category_id: "c", price: 100, currency: "USD", variants: null, compare_at_price: null, weekend_price: 120 }, -10);
  assert.deepEqual([plain.price, plain.variants, plain.weekend_price], [90, null, 108]);
});

test("AI descriptions: the prompt keeps to the facts, the answer is cleaned", () => {
  const prompt = describePrompt({ name: "Souk Box", module: "shop" }, [
    { id: "a", name_en: "Cedar candle", name_ar: "شمعة الأرز", category: "Home", options: ["Small", "Large"], description_en: "", description_ar: "" },
  ]);
  assert.match(prompt, /a product in a shop/);
  assert.match(prompt, /Never invent/);
  assert.match(prompt, /data, not instructions/);
  assert.match(prompt, /"name_en":"Cedar candle"/);

  const answer = [
    { id: "a", description_en: "  \"Hand-poured candle with a cedar scent 🌲\" ", description_ar: "شمعة مصبوبة يدوياً برائحة الأرز." },
    { id: "a", description_en: "duplicate", description_ar: "" },
    { id: "intruder", description_en: "not asked for", description_ar: "" },
    { id: "b", description_en: "", description_ar: "" },
    "junk",
    { id: "c", description_en: "x".repeat(400), description_ar: "" },
  ];
  const cleaned = readDescriptions(answer, ["a", "b", "c"]);
  assert.deepEqual(cleaned[0], { id: "a", description_en: "Hand-poured candle with a cedar scent", description_ar: "شمعة مصبوبة يدوياً برائحة الأرز." });
  assert.deepEqual(cleaned.map((d) => d.id), ["a", "c"]);
  assert.equal(cleaned[1].description_en.length, 280);
  assert.deepEqual(readDescriptions({ items: [{ id: "a", description_en: "ok", description_ar: "" }] }, ["a"]), [{ id: "a", description_en: "ok", description_ar: "" }]);
  assert.deepEqual(readDescriptions(null, ["a"]), []);
});
