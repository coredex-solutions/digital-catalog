import { test } from "node:test";
import assert from "node:assert/strict";
import { beirutDayStart, findClause, findFilter, parseFind } from "../lib/orders/search";
import { beirutMoment } from "../lib/orders/sales";

test("parseFind: nothing asked, Arabic digits, swapped dates, bad dates", () => {
  assert.equal(parseFind("", null, null), null);
  assert.equal(parseFind("   ", "not-a-day", "2026-13-45"), null);
  assert.deepEqual(parseFind(" ٠٣  ١٢٣ ٤٥٦ ", null, null), { q: "03 123 456", from: null, to: null });
  assert.deepEqual(parseFind(null, "2026-12-08", "2026-12-01"), { q: "", from: "2026-12-01", to: "2026-12-08" });
  assert.equal(parseFind("x".repeat(200), null, null)?.q.length, 60);
});

test("beirutDayStart: winter, summer, and the days the clocks change", () => {
  assert.equal(beirutDayStart("2026-01-15"), "2026-01-14 22:00:00");
  assert.equal(beirutDayStart("2026-07-15"), "2026-07-14 21:00:00");
  // Whatever the clocks do, the start is in the day and the second before it is in the day before
  for (const day of ["2026-03-29", "2026-03-30", "2026-10-25", "2026-10-26", "2026-12-08"]) {
    const start = beirutDayStart(day);
    const before = new Date(Date.parse(`${start.replace(" ", "T")}Z`) - 1000).toISOString().slice(0, 19).replace("T", " ");
    assert.equal(beirutMoment(start).day, day, `${day} starts at ${start}`);
    assert.notEqual(beirutMoment(before).day, day, `${day}: the second before ${start} is the day before`);
  }
});

test("findClause: order numbers, phone numbers and names", () => {
  // A short number: the order or invoice number, or part of a phone number
  const short = findClause({ q: "1234", from: null, to: null });
  assert.match(short.sql, /number = \? OR invoice_number = \? OR .*customer_phone.* LIKE \?/);
  assert.deepEqual(short.args, [1234, 1234, "%1234%"]);
  // "#12" is only an order or invoice number
  assert.deepEqual(findClause({ q: "#12", from: null, to: null }).args, [12, 12]);
  // However the number is typed, the same digits are looked for
  for (const typed of ["03 123 456", "+961 3 123 456", "009613123456"]) {
    assert.deepEqual(findClause({ q: typed, from: null, to: null }).args, ["%3123456%"], typed);
  }
  // Names: % and _ are searched as themselves
  const name = findClause({ q: "50%_off", from: null, to: null });
  assert.match(name.sql, /customer_name LIKE \? ESCAPE/);
  assert.deepEqual(name.args, ["%50\\%\\_off%"]);
  assert.deepEqual(findClause({ q: "سارة", from: null, to: null }).args, ["%سارة%"]);
});

test("findClause and findFilter: Beirut days, kind and unpaid", () => {
  const days = findClause({ q: "", from: "2026-12-01", to: "2026-12-08" });
  assert.equal(days.sql, "created_at >= ? AND created_at < ?");
  assert.deepEqual(days.args, ["2026-11-30 22:00:00", "2026-12-08 22:00:00"]);
  const open = findClause({ q: "", from: null, to: "2026-07-15" });
  assert.deepEqual(open.args, ["2026-07-15 21:00:00"]);

  const filter = findFilter({ q: "Sara", from: "2026-12-08", to: null }, { kind: "order", unpaid: true });
  assert.match(filter.sql, /^created_at >= \? AND \(customer_name LIKE .*\) AND kind = \? AND status != 'cancelled' AND .*paid_at IS NULL$/);
  assert.deepEqual(filter.args, ["2026-12-07 22:00:00", "%Sara%", "order"]);
});
