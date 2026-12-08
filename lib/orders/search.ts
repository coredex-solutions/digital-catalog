// Finding orders on the dashboard: by customer name, phone number, order or invoice number, and
// by the Beirut days they were placed on. Builds the SQL filter; lib/orders/store.ts runs it.

import { toWesternDigits } from "../utils/digits";
import { phoneKey } from "./customers";
import { shiftDay } from "./sales";

export interface OrderFind {
  /** What was typed, trimmed (Western digits) */
  q: string;
  /** Beirut days, both included; either can be open */
  from: string | null;
  to: string | null;
}

const MAX_QUERY = 60;

const isDay = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));

/** The search from the query string, or null when nothing is asked (the normal tabs then apply) */
export function parseFind(q: unknown, from: unknown, to: unknown): OrderFind | null {
  const text = typeof q === "string" ? toWesternDigits(q).replace(/\s+/g, " ").trim().slice(0, MAX_QUERY) : "";
  let start = isDay(from) ? from : null;
  let end = isDay(to) ? to : null;
  if (start && end && start > end) [start, end] = [end, start];
  if (!text && !start && !end) return null;
  return { q: text, from: start, to: end };
}

const beirutClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Beirut",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** How far Beirut is ahead of UTC at this moment, in milliseconds */
function beirutOffset(ms: number): number {
  const parts = Object.fromEntries(beirutClock.formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  const wall = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour) % 24, Number(parts.minute), Number(parts.second));
  return wall - ms;
}

/**
 * When a Beirut day starts, as a stored UTC time ('YYYY-MM-DD HH:MM:SS'). Daylight saving starts at
 * midnight in Lebanon, so on that day the first moment is 01:00; this gives that moment.
 */
export function beirutDayStart(day: string): string {
  const midnight = Date.parse(`${day}T00:00:00Z`);
  let start = midnight - beirutOffset(midnight);
  start = midnight - beirutOffset(start);
  return new Date(start).toISOString().slice(0, 19).replace("T", " ");
}

/** Phone number as stored, without the characters people type between digits */
const STORED_DIGITS = `REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(customer_phone, ' ', ''), '-', ''), '+', ''), '(', ''), ')', '')`;

const likeText = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * The SQL filter for a search (joined to the rest with AND). A number of up to 7 digits can be an
 * order, an invoice or part of a phone number; longer ones are phone numbers; anything with letters
 * is a name. Pure, for tests.
 */
export function findClause(find: OrderFind): { sql: string; args: (string | number)[] } {
  const parts: string[] = [];
  const args: (string | number)[] = [];
  if (find.from) {
    parts.push("created_at >= ?");
    args.push(beirutDayStart(find.from));
  }
  if (find.to) {
    parts.push("created_at < ?");
    args.push(beirutDayStart(shiftDay(find.to, 1)));
  }
  const q = find.q;
  if (q) {
    const numberOnly = /^#?\s*(\d{1,7})$/.exec(q);
    const phoneLike = /^[\d\s+()\-#]+$/.test(q) && q.replace(/\D/g, "").length >= 4;
    const or: string[] = [];
    if (numberOnly) {
      or.push("number = ?", "invoice_number = ?");
      args.push(Number(numberOnly[1]), Number(numberOnly[1]));
    }
    if (phoneLike && !q.startsWith("#")) {
      const key = phoneKey(q) || q.replace(/\D/g, "");
      or.push(`${STORED_DIGITS} LIKE ?`);
      args.push(`%${key}%`);
    }
    if (!numberOnly && !phoneLike) {
      or.push("customer_name LIKE ? ESCAPE '\\'");
      args.push(likeText(q));
    }
    parts.push(`(${or.join(" OR ")})`);
  }
  return { sql: parts.join(" AND "), args };
}

/** Unpaid: a payment was chosen (or it is a table order, paid at the table) and nobody marked it paid */
const UNPAID = "status != 'cancelled' AND (payment_method IS NOT NULL OR order_type = 'dine_in') AND paid_at IS NULL";

/** The search with the page's other filters (kind, unpaid only), for the list and its download */
export function findFilter(
  find: OrderFind,
  extra: { kind?: string | null; unpaid?: boolean } = {}
): { sql: string; args: (string | number)[] } {
  const filter = findClause(find);
  const parts = filter.sql ? [filter.sql] : [];
  const args = [...filter.args];
  if (extra.kind) {
    parts.push("kind = ?");
    args.push(extra.kind);
  }
  if (extra.unpaid) parts.push(UNPAID);
  return { sql: parts.join(" AND "), args };
}
