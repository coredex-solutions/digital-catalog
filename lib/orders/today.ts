// "Today" on the dashboard home: how the day is going, what is waiting for the team, what is
// booked for later today and what is running out. Worked out from the saved orders and items,
// in Beirut time, like the sales report (lib/orders/sales.ts).

import { getDb } from "../db/client";
import { beirutMoment, buildSalesReport, ordersBetween, shiftDay, type ProductSales, type SalesRow } from "./sales";
import type { OrderLineSnapshot } from "./validate";

/** Items with this many units left or fewer count as running low */
export const LOW_STOCK = 5;
/** Entries shown in today's schedule and the running-low list */
const AGENDA_LIMIT = 6;
const STOCK_LIMIT = 6;

export interface DayFigures {
  /** Orders not cancelled, in dollars (delivery included, discounts taken off) */
  sales: number;
  orders: number;
}

export interface AgendaEntry {
  id: string;
  number: number;
  kind: string;
  status: string;
  /** Beirut "HH:MM"; null for stays, which are for the whole day */
  time: string | null;
  /** Stays: guests arriving or leaving today */
  stay: "arrive" | "leave" | null;
  customer_name: string;
  party_size: number | null;
  staff_name: string | null;
  table_label: string | null;
  /** The first thing booked or ordered (a service, a room, a pre-ordered dish) */
  item_en: string | null;
  item_ar: string | null;
}

export interface LowStockItem {
  id: string;
  name_en: string;
  name_ar: string;
  stock_qty: number;
}

export interface TodaySummary {
  date: string;
  /** Beirut "HH:MM" when this was worked out */
  time: string;
  today: DayFigures;
  /** The same weekday last week, up to the same time: a fair comparison while the day is going */
  lastWeek: DayFigures;
  /** Orders today that couldn't be put in dollars (L.L. prices without a rate) */
  unconverted: number;
  /** Best sellers today, at most three */
  products: ProductSales[];
  /** What the team has to act on (whatever day it came in) */
  queue: { new: number; active: number; unpaid: number; unpaidSales: number };
  agenda: AgendaEntry[];
  /** Entries today beyond the ones listed */
  agendaMore: number;
  lowStock: LowStockItem[];
  /** Items at 0 */
  soldOut: number;
}

/**
 * Today's and last week's figures from the orders of both days. `now` is the Beirut day and
 * "HH:MM". Last week only counts orders placed by the same time of day. Pure, for tests.
 */
export function dayFigures(rows: SalesRow[], now: { date: string; time: string }) {
  const weekAgo = shiftDay(now.date, -7);
  const earlier = rows.filter((row) => {
    const moment = beirutMoment(row.created_at);
    return moment.day === weekAgo && moment.time <= now.time;
  });
  const today = buildSalesReport(rows, { from: now.date, to: now.date });
  const lastWeek = buildSalesReport(earlier, { from: weekAgo, to: weekAgo });
  return {
    today: { sales: today.totals.sales, orders: today.totals.orders },
    lastWeek: { sales: lastWeek.totals.sales, orders: lastWeek.totals.orders },
    unconverted: today.unconverted,
    products: today.products.slice(0, 3),
  };
}

function parseLines(value: unknown): OrderLineSnapshot[] {
  try {
    const lines = JSON.parse(String(value ?? "[]"));
    return Array.isArray(lines) ? lines : [];
  } catch {
    return [];
  }
}

/**
 * Today's schedule from orders that have a time today (bookings, appointments, pre-orders) or a
 * stay that starts or ends today. Whole-day stays come first, then by time. Pure, for tests.
 */
export function agendaFrom(rows: Record<string, unknown>[], date: string): AgendaEntry[] {
  const entries: AgendaEntry[] = [];
  for (const row of rows) {
    const requested = row.requested_for == null ? "" : String(row.requested_for);
    const checkOut = row.check_out == null ? null : String(row.check_out);
    let stay: AgendaEntry["stay"] = null;
    if (checkOut) {
      if (checkOut.slice(0, 10) === date) stay = "leave";
      else if (requested.slice(0, 10) === date) stay = "arrive";
      else continue;
    } else if (requested.slice(0, 10) !== date) continue;
    const first = parseLines(row.lines)[0];
    entries.push({
      id: String(row.id),
      number: Number(row.number),
      kind: String(row.kind ?? "order"),
      status: String(row.status ?? "new"),
      time: stay ? null : requested.slice(11, 16) || null,
      stay,
      customer_name: String(row.customer_name ?? ""),
      party_size: row.party_size == null ? null : Number(row.party_size),
      staff_name: row.staff_name == null ? null : String(row.staff_name),
      table_label: row.table_label == null ? null : String(row.table_label),
      item_en: first?.name_en || first?.name_ar || null,
      item_ar: first?.name_ar || first?.name_en || null,
    });
  }
  const order = (entry: AgendaEntry) => (entry.stay === "leave" ? "0" : entry.stay === "arrive" ? "1" : `2${entry.time ?? ""}`);
  return entries.sort((a, b) => order(a).localeCompare(order(b)) || a.number - b.number);
}

/** Finished but not marked paid: the Orders page's Done tab with "Unpaid only" */
const UNPAID = `status = 'completed' AND paid_at IS NULL AND (payment_method IS NOT NULL OR order_type = 'dine_in')`;

const beirutClock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Beirut", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const beirutDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" });

export async function loadToday(catalogId: string, at = new Date()): Promise<TodaySummary> {
  const date = beirutDay.format(at);
  const time = beirutClock.format(at);
  const tomorrow = shiftDay(date, 1);
  const db = getDb();
  const rowsOf = (result: { rows: unknown[]; columns: string[] }) =>
    result.rows.map((row) => Object.fromEntries(result.columns.map((column) => [column, (row as Record<string, unknown>)[column]])));

  const [orders, queue, agenda, stock] = await Promise.all([
    // Both days with the time-zone margin; dayFigures keeps the right ones
    ordersBetween(catalogId, shiftDay(date, -7), date),
    // The same filters as the Orders page tabs, so the numbers match what a tap opens
    db.execute({
      sql: `SELECT
              SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS new_count,
              SUM(CASE WHEN status IN ('confirmed', 'ready') THEN 1 ELSE 0 END) AS active_count,
              SUM(CASE WHEN ${UNPAID} THEN 1 ELSE 0 END) AS unpaid_count,
              ROUND(SUM(CASE WHEN ${UNPAID} THEN COALESCE(total_usd, 0) ELSE 0 END), 2) AS unpaid_usd
            FROM orders WHERE catalog_id = ?`,
      args: [catalogId],
    }),
    // Still to come today: not cancelled and not finished yet
    db.execute({
      sql: `SELECT id, number, kind, status, customer_name, party_size, staff_name, table_label, requested_for, check_out, lines
            FROM orders
            WHERE catalog_id = ? AND status IN ('new', 'confirmed', 'ready')
              AND ((requested_for >= ? AND requested_for < ?) OR (check_out >= ? AND check_out < ?))
            ORDER BY requested_for ASC LIMIT 100`,
      args: [catalogId, date, tomorrow, date, tomorrow],
    }),
    db.execute({
      sql: `SELECT id, name_en, name_ar, stock_qty FROM menu_items
            WHERE catalog_id = ? AND stock_qty IS NOT NULL AND stock_qty <= ?
            ORDER BY stock_qty ASC, name_en ASC LIMIT 100`,
      args: [catalogId, LOW_STOCK],
    }),
  ]);

  const figures = dayFigures(orders, { date, time });
  const schedule = agendaFrom(rowsOf(agenda), date);
  const low = rowsOf(stock).map((row) => ({
    id: String(row.id),
    name_en: String(row.name_en ?? ""),
    name_ar: String(row.name_ar ?? ""),
    stock_qty: Number(row.stock_qty),
  }));
  const q = queue.rows[0];
  return {
    date,
    time,
    ...figures,
    queue: {
      new: Number(q?.new_count ?? 0),
      active: Number(q?.active_count ?? 0),
      unpaid: Number(q?.unpaid_count ?? 0),
      unpaidSales: Number(q?.unpaid_usd ?? 0),
    },
    agenda: schedule.slice(0, AGENDA_LIMIT),
    agendaMore: Math.max(0, schedule.length - AGENDA_LIMIT),
    lowStock: low.slice(0, STOCK_LIMIT),
    soldOut: low.filter((item) => item.stock_qty <= 0).length,
  };
}
