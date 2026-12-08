// New-order notifications: only real browser push services are accepted (so a crafted
// subscription can't point the server at another address), and the text is short and localized.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isAllowedEndpoint, notificationFor, parseSubscription, pushConfig, stockNotification } from "@/lib/push";
import { stockAlerts } from "@/lib/orders/stock-alerts";
import type { SavedOrder } from "@/lib/orders/store";

const keys = { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" };

test("only browser push services are accepted", () => {
  assert.ok(isAllowedEndpoint("https://fcm.googleapis.com/fcm/send/abc"));
  assert.ok(isAllowedEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc"));
  assert.ok(isAllowedEndpoint("https://web.push.apple.com/QH8abc"));
  assert.ok(isAllowedEndpoint("https://wns2-db5p.notify.windows.com/w/?token=abc"));
  assert.ok(!isAllowedEndpoint("http://fcm.googleapis.com/fcm/send/abc"), "plain http");
  assert.ok(!isAllowedEndpoint("https://169.254.169.254/latest/meta-data"), "internal address");
  assert.ok(!isAllowedEndpoint("https://fcm.googleapis.com.evil.example/x"), "look-alike host");
  assert.ok(!isAllowedEndpoint("https://evilpush.apple.com.example/x"));
  assert.ok(!isAllowedEndpoint("not a url"));
});

test("a subscription needs a push service address and both keys", () => {
  const good = parseSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys });
  assert.deepEqual(good, { endpoint: "https://fcm.googleapis.com/fcm/send/abc", ...keys });
  assert.equal(parseSubscription({ endpoint: "https://example.com/hook", keys }), null);
  assert.equal(parseSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: keys.p256dh } }), null);
  assert.equal(parseSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { ...keys, auth: "not base64!" } }), null);
  assert.equal(parseSubscription(null), null);
});

test("push is off without server keys", () => {
  const saved = { pub: process.env.VAPID_PUBLIC_KEY, priv: process.env.VAPID_PRIVATE_KEY };
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  assert.equal(pushConfig(), null);
  process.env.VAPID_PUBLIC_KEY = "pub";
  process.env.VAPID_PRIVATE_KEY = "priv";
  assert.equal(pushConfig()?.subject, "mailto:ops@coredex.solutions");
  if (saved.pub === undefined) delete process.env.VAPID_PUBLIC_KEY;
  else process.env.VAPID_PUBLIC_KEY = saved.pub;
  if (saved.priv === undefined) delete process.env.VAPID_PRIVATE_KEY;
  else process.env.VAPID_PRIVATE_KEY = saved.priv;
});

const order: SavedOrder = {
  id: "o1",
  number: 12,
  kind: "order",
  status: "new",
  order_type: "dine_in",
  customer_name: "Rami",
  customer_phone: "71123456",
  table_label: "7",
  address: null,
  area: null,
  requested_for: null,
  party_size: null,
  lines: [
    { item_id: "h", name_en: "Hummus", name_ar: "حمص", variant_id: null, variant_en: null, variant_ar: null, price: 4, currency: "USD", quantity: 2, note: null, reserved: 0 },
    { item_id: "g", name_en: "Mixed grill", name_ar: "مشاوي", variant_id: null, variant_en: null, variant_ar: null, price: 14, currency: "USD", quantity: 1, note: null, reserved: 0 },
  ],
  price_config: { primary: "USD", lbpRate: 89500, rateUpdatedAt: null, showDual: true },
  total_usd: 22,
  note: null,
  lang: "en",
  delivery_fee: null,
  delivery_currency: null,
  payment_method: null,
  paid_at: null,
  public_token: null,
  duration_minutes: null,
  discount: null,
  discount_currency: null,
  coupon_code: null,
  check_out: null,
  staff_id: null,
  staff_name: null,
  reminded_at: null,
  invoice_number: null,
  invoice_issued_at: null,
  created_at: "2026-11-05 10:00:00",
  updated_at: "2026-11-05 10:00:00",
};

test("the notification names the order, customer, total and table, and opens the Orders page", () => {
  const en = notificationFor(order, "en", "sofra");
  assert.equal(en.title, "New order #12");
  assert.equal(en.body, "Rami · $22 · Table 7");
  assert.equal(en.url, "/c/sofra/admin/orders/");
  const ar = notificationFor({ ...order, kind: "request", lines: [], table_label: null, requested_for: "2026-11-06T10:30" }, "ar", "lea");
  assert.equal(ar.title, "طلب موعد جديد #12");
  assert.equal(ar.body, "Rami · 2026-11-06 10:30");
});

test("stockAlerts: only products (or options) this order took into running low or sold out", () => {
  const taken = [
    { itemId: "a", optionId: null, quantity: 2 },
    { itemId: "b", optionId: null, quantity: 1 },
    { itemId: "c", optionId: null, quantity: 3 },
    { itemId: "d", optionId: null, quantity: 1 },
    { itemId: "e", optionId: null, quantity: 4 },
  ];
  const after = [
    { id: "a", name_en: "Olive oil", name_ar: "زيت زيتون", stock_qty: 4 }, // 6 -> 4: turned low
    { id: "b", name_en: "Soap", name_ar: "صابون", stock_qty: 3 }, // 4 -> 3: already low, no repeat
    { id: "c", name_en: "Zaatar", name_ar: "زعتر", stock_qty: 0 }, // 3 -> 0: sold out
    { id: "d", name_en: "Honey", name_ar: "عسل", stock_qty: 20 }, // plenty left
    { id: "e", name_en: "Jam", name_ar: "مربى", stock_qty: 5 }, // 9 -> 5: exactly the line
    { id: "x", name_en: "Not in the order", name_ar: "", stock_qty: 1 },
  ];
  assert.deepEqual(
    stockAlerts(after, taken).map((item) => [item.id, item.stock_qty]),
    [["c", 0], ["a", 4], ["e", 5]]
  );
  assert.deepEqual(stockAlerts([], taken), []);
});

test("stockAlerts: per option, named, judged on the item's state after all its lines", () => {
  const variants = JSON.stringify([
    { id: "r", name_en: "Red", name_ar: "أحمر", price: 20 },
    { id: "b", name_en: "Blue", name_ar: "أزرق", price: 20 },
    { id: "g", name_en: "Green", name_ar: "أخضر", price: 20 },
  ]);
  const row = (stock: Record<string, number>) => ({ id: "scarf", name_en: "Scarf", name_ar: "وشاح", stock_qty: Object.values(stock).reduce((a, b) => a + b, 0), variant_stock: JSON.stringify(stock), variants });
  // Red 8 -> 3 (low), Blue 1 -> 0 (sold out), Green untouched at 2; total 11 -> 5
  const after = [row({ r: 3, b: 1, g: 2 }), row({ r: 3, b: 0, g: 2 })];
  const alerts = stockAlerts(after, [
    { itemId: "scarf", optionId: "r", quantity: 5 },
    { itemId: "scarf", optionId: "b", quantity: 1 },
  ]);
  assert.deepEqual(
    alerts.map((a) => [a.option_en, a.stock_qty]),
    [["Blue", 0], ["Red", 3]]
  );
  // The item total crossing 5 is not announced on its own: its options are
  assert.ok(alerts.every((a) => a.option_en));
});

test("stockNotification: names a few products, per language, and opens the products page", () => {
  const items = [
    { id: "c", name_en: "Zaatar", name_ar: "زعتر", stock_qty: 0 },
    { id: "a", name_en: "Olive oil", name_ar: "", stock_qty: 3 },
  ];
  const en = stockNotification(items, "en", "souk", 12);
  assert.equal(en.title, "Running low");
  assert.equal(en.body, "Zaatar: sold out · Olive oil: 3 left");
  assert.equal(en.url, "/c/souk/admin/items/");
  assert.equal(en.tag, "stock-souk-12");
  const ar = stockNotification(items, "ar", "souk", 12);
  assert.equal(ar.body, "زعتر: نفد · Olive oil: بقي 3");
  assert.equal(stockNotification([items[0]], "en", "souk", 12).title, "Sold out");
  assert.equal(stockNotification([{ id: "s", name_en: "Scarf", name_ar: "وشاح", option_en: "Red", option_ar: "أحمر", stock_qty: 2 }], "ar", "souk", 3).body, "وشاح (أحمر): بقي 2");
  const many = Array.from({ length: 6 }, (_, i) => ({ id: `i${i}`, name_en: `P${i}`, name_ar: "", stock_qty: 1 }));
  assert.match(stockNotification(many, "en", "souk", 1).body, /P3: 1 left · and 2 more$/);
});
