// Product pages and the product feed: their addresses, and that the page's structured data and
// the feed say the same price and stock as the page itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { menuAlternates, menuPath } from "@/lib/catalog/addresses";
import { feedPrice, productOffer, shownMoney } from "@/lib/catalog/product-offer";
import { buildProductFeed, feedUrl, xmlText } from "@/lib/catalog/product-feed";
import { getPriceConfig } from "@/lib/catalog/price";
import { productJsonLd } from "@/app/c/[slug]/_lib/seo";

const noRate = getPriceConfig(null);
const lbpMain = getPriceConfig({ currency_primary: "LBP", lbp_exchange_rate: 89500, show_dual_currency: 1 });

test("a product's page has its own address in each language", () => {
  assert.equal(menuPath("sofra", "i 1"), "/c/sofra/p/i%201/");
  const alt = menuAlternates("sofra", "en", ["ar", "en"], "ar", "i1");
  assert.equal(alt.canonical, "/c/sofra/p/i1/?lang=en");
  assert.deepEqual(alt.languages, { ar: "/c/sofra/p/i1/", en: "/c/sofra/p/i1/?lang=en", "x-default": "/c/sofra/p/i1/" });
  assert.equal(feedUrl("https://x.test", "sofra", "ar", ["ar", "en"], "ar"), "https://x.test/c/sofra/products.xml");
  assert.equal(feedUrl("https://x.test", "sofra", "en", ["ar", "en"], "ar"), "https://x.test/c/sofra/products.xml?lang=en");
});

test("prices are said the way the page shows them first", () => {
  // No rate: exactly as entered
  assert.deepEqual(shownMoney(12.5, "USD", noRate), { amount: 12.5, currency: "USD" });
  assert.deepEqual(shownMoney(450000, "LBP", noRate), { amount: 450000, currency: "LBP" });
  // LBP main currency with a rate: dollars converted and rounded to 1,000 like the page
  assert.deepEqual(shownMoney(10, "USD", lbpMain), { amount: 895000, currency: "LBP" });
  assert.deepEqual(shownMoney(3.33, "USD", lbpMain), { amount: 298000, currency: "LBP" });
  assert.equal(feedPrice({ amount: 20, currency: "USD" }), "20.00 USD");
  assert.equal(feedPrice({ amount: 895000, currency: "LBP" }), "895000 LBP");
});

test("an item's offer: from the cheapest option, on sale only when the old price is higher, stock as sold out works", () => {
  const options = JSON.stringify([{ id: "a", name_en: "S", price: 25 }, { id: "b", name_en: "L", price: 20 }]);
  const offer = productOffer({ price: 20, currency: "USD", variants: options, compare_at_price: 30, is_available: 1, stock_qty: 4 }, true, noRate);
  assert.deepEqual(offer, { price: { amount: 20, currency: "USD" }, wasPrice: { amount: 30, currency: "USD" }, inStock: true, hasOptions: true });
  assert.equal(productOffer({ price: 20, compare_at_price: 15 }, false, noRate).wasPrice, null);
  // Stock tracked and at zero, or switched to sold out
  assert.equal(productOffer({ price: 5, stock_qty: 0 }, true, noRate).inStock, false);
  assert.equal(productOffer({ price: 5, stock_qty: 0 }, false, noRate).inStock, true);
  assert.equal(productOffer({ price: 5, is_available: 0 }, false, noRate).inStock, false);
});

const feedInput = {
  siteUrl: "https://x.test",
  slug: "souk",
  shopName: "Souk & Co",
  lang: "en" as const,
  enabledLanguages: ["ar" as const, "en" as const],
  defaultLanguage: "ar",
  categories: [{ id: "k1", name_en: "Scarves", name_ar: "أوشحة" }],
  trackStock: true,
  priceConfig: noRate,
  items: [
    { id: "s1", category_id: "k1", name_en: "Silk <scarf>", description_en: "", price: 20, currency: "USD", compare_at_price: 30, image_url: "/demo/scarf.jpg", is_available: 1, stock_qty: 0 },
    { id: "s2", category_id: "k1", name_en: "Wool scarf", description_en: "Warm\u0007 & soft", price: 15, currency: "USD", image_url: "https://cdn.test/w.jpg", is_available: 1, stock_qty: null },
    { id: "s3", category_id: "k1", name_en: "No photo", price: 5, currency: "USD", image_url: null, is_available: 1 },
  ],
};

test("the feed: one entry per product with a photo, priced and stocked like its page", () => {
  const { xml, summary } = buildProductFeed(feedInput);
  assert.deepEqual(summary, { included: 2, withoutPhoto: 1 });
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<rss version="2.0" xmlns:g="http:\/\/base.google.com\/ns\/1.0">/);
  const [first, second] = xml.split("<item>").slice(1);
  // Escaped text, a full photo address, the product's own page in the feed's language
  assert.match(first, /<g:title>Silk &lt;scarf&gt;<\/g:title>/);
  assert.match(first, /<g:image_link>https:\/\/x.test\/demo\/scarf.jpg<\/g:image_link>/);
  assert.match(first, /<g:link>https:\/\/x.test\/c\/souk\/p\/s1\/\?lang=en<\/g:link>/);
  // Sold out with stock at zero; on sale: the old price as the price, the page's as the sale price
  assert.match(first, /<g:availability>out_of_stock<\/g:availability>/);
  assert.match(first, /<g:price>30.00 USD<\/g:price>\n  <g:sale_price>20.00 USD<\/g:sale_price>/);
  // No description: what it is and where it's from, never empty
  assert.match(first, /<g:description>Silk &lt;scarf&gt; · Scarves · Souk &amp; Co<\/g:description>/);
  assert.match(first, /<g:brand>Souk &amp; Co<\/g:brand>/);
  assert.match(first, /<g:product_type>Scarves<\/g:product_type>/);
  // Not tracked: in stock; a control character XML can't hold is dropped
  assert.match(second, /<g:availability>in_stock<\/g:availability>/);
  assert.match(second, /<g:description>Warm &amp; soft<\/g:description>/);
  assert.doesNotMatch(second, /sale_price/);
  assert.doesNotMatch(xml, /No photo/);
});

test("the feed in Arabic links to the base-language page and uses Arabic names", () => {
  const { xml } = buildProductFeed({ ...feedInput, lang: "ar", items: [{ ...feedInput.items[1], name_ar: "وشاح صوف" }] });
  assert.match(xml, /<g:title>وشاح صوف<\/g:title>/);
  assert.match(xml, /<g:link>https:\/\/x.test\/c\/souk\/p\/s2\/<\/g:link>/);
  assert.match(xml, /<g:product_type>أوشحة<\/g:product_type>/);
  assert.equal(xmlText(`a"b'c`), "a&quot;b&apos;c");
});

test("a shop product's page describes it for Google with the feed's price and stock", () => {
  const data = {
    catalog: { id: "c1", slug: "souk", name: "Souk", name_en: "Souk", module: "shop", addons: "stock" },
    settings: null,
    categories: feedInput.categories,
    menuItems: feedInput.items,
  } as never;
  const item = feedInput.items[0] as never;
  const json = productJsonLd(data, item, "en", "https://x.test/c/souk/p/s1/?lang=en", "https://x.test/c/souk/?lang=en");
  assert.ok(json && !json.includes("<"), "no raw < that could close the script tag");
  const product = JSON.parse(json!);
  assert.equal(product["@type"], "Product");
  assert.equal(product.offers.price, 20);
  assert.equal(product.offers.availability, "https://schema.org/OutOfStock");
  assert.equal(product.offers.priceSpecification.price, 30);
  assert.equal(product.offers.seller["@id"], "https://x.test/c/souk/?lang=en#business");
  // Restaurants, services and stays: described on the business page only
  assert.equal(productJsonLd({ ...(data as object), catalog: { id: "c1", slug: "s", name: "S", module: "restaurant" } } as never, item, "en", "u", "b"), null);
});
