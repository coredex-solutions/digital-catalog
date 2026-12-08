import { test } from "node:test";
import assert from "node:assert/strict";
import { agendaFrom, dayFigures } from "../lib/orders/today";
import type { SalesRow } from "../lib/orders/sales";

let n = 0;
const order = (created_at: string, total_usd: number, overrides: Partial<SalesRow> = {}): SalesRow => ({
  number: ++n,
  kind: "order",
  status: "completed",
  order_type: "takeaway",
  area: null,
  payment_method: "cash",
  customer_name: "Rami",
  customer_phone: `03 ${n}`,
  lines: [{ item_id: "burger", name_en: "Burger", name_ar: "برغر", variant_id: null, variant_en: null, variant_ar: null, price: total_usd, currency: "USD", quantity: 1, note: null, reserved: 0 }],
  price_config: { primary: "USD", lbpRate: 89500, rateUpdatedAt: null, showDual: false },
  total_usd,
  delivery_fee: null,
  delivery_currency: null,
  discount: null,
  discount_currency: null,
  coupon_code: null,
  paid_at: null,
  invoice_number: null,
  created_at,
  ...overrides,
});

test("today against the same weekday last week, up to the same time (Beirut)", () => {
  // Tuesday 8 December 2026, 14:00 in Beirut (12:00 UTC)
  const rows = [
    order("2026-12-08 06:00:00", 10),
    order("2026-12-08 11:30:00", 15),
    order("2026-12-08 09:00:00", 99, { status: "cancelled" }),
    // 23:30 UTC on the 7th is 01:30 on the 8th in Beirut
    order("2026-12-07 23:30:00", 5),
    // Last Tuesday: one before 14:00, one after
    order("2026-12-01 10:00:00", 20),
    order("2026-12-01 15:00:00", 40),
  ];
  const day = dayFigures(rows, { date: "2026-12-08", time: "14:00" });
  assert.deepEqual(day.today, { sales: 30, orders: 3 });
  assert.deepEqual(day.lastWeek, { sales: 20, orders: 1 }, "only last week's orders placed by 14:00");
  assert.equal(day.products[0].quantity, 3);
  assert.equal(day.unconverted, 0);
});

test("today's schedule: stays first, then by time; other days left out", () => {
  const row = (id: string, fields: Record<string, unknown>) => ({ id, number: Number(id), kind: "booking", status: "confirmed", customer_name: `C${id}`, lines: "[]", ...fields });
  const agenda = agendaFrom(
    [
      row("1", { requested_for: "2026-12-08 19:30", party_size: 4 }),
      row("2", { requested_for: "2026-12-08 12:00", kind: "request", staff_name: "Maya", lines: JSON.stringify([{ name_en: "Haircut", name_ar: "قص شعر" }]) }),
      row("3", { requested_for: "2026-12-05", check_out: "2026-12-08", kind: "request" }),
      row("4", { requested_for: "2026-12-08", check_out: "2026-12-10", kind: "request" }),
      row("5", { requested_for: "2026-12-09 10:00" }),
    ],
    "2026-12-08"
  );
  assert.deepEqual(
    agenda.map((e) => [e.id, e.stay, e.time]),
    [
      ["3", "leave", null],
      ["4", "arrive", null],
      ["2", null, "12:00"],
      ["1", null, "19:30"],
    ]
  );
  assert.equal(agenda[2].item_en, "Haircut");
  assert.equal(agenda[2].staff_name, "Maya");
  assert.equal(agenda[3].party_size, 4);
});
