// Sales report for the dashboard: money, profit, orders, best sellers and when and how customers
// buy, worked out from the saved orders (nothing is stored separately). Days and hours are Beirut
// time; amounts are in dollars, using each order's own exchange rate at the time it was placed.
//
// Profit is gross profit on items: what customers paid for them after coupon discounts (shared
// out by each line's value), minus what they cost the business as kept on the order when it was
// placed (lib/catalog/costs.ts). Delivery fees aren't item sales. Lines without a cost are left
// out of profit, and the report says how much of item sales the profit covers.

import { getDb } from "../db/client";
import { formatTotal, getPriceConfig, type PriceConfig } from "../catalog/price";
import { discountLine } from "./coupons";
import { feeLine } from "./delivery";
import { phoneKey } from "./customers";
import { invoiceLabel } from "./invoice";
import { totalInUsd, type OrderLineSnapshot } from "./validate";
import { readLineCosts, type LineCost } from "../catalog/costs";

/** Longest range one report covers */
export const MAX_REPORT_DAYS = 366;
/** Ranges longer than this are drawn month by month instead of day by day */
const DAILY_UP_TO = 92;
/** Upper bound on the orders read for one report (two periods) */
const MAX_ROWS = 20_000;

export interface SalesRow {
  number: number;
  kind: string;
  status: string;
  order_type: string | null;
  area: string | null;
  payment_method: string | null;
  customer_name: string;
  customer_phone: string;
  lines: OrderLineSnapshot[];
  /** Each line's unit cost when the order was placed (null = unknown); null for no costs at all */
  line_costs?: (LineCost | null)[] | null;
  price_config: PriceConfig | null;
  total_usd: number | null;
  delivery_fee: number | null;
  delivery_currency: string | null;
  discount: number | null;
  discount_currency: string | null;
  coupon_code: string | null;
  paid_at: string | null;
  invoice_number: number | null;
  /** SQLite UTC 'YYYY-MM-DD HH:MM:SS' */
  created_at: string;
}

export interface SalesTotals {
  /** Orders not cancelled, delivery included and discounts taken off */
  sales: number;
  orders: number;
  /** sales / orders that could be put in dollars */
  average: number;
  /** Units sold */
  items: number;
  customers: number;
  /** Customers whose first order ever is in this period */
  newCustomers: number;
  cancelled: number;
  cancelledSales: number;
  discounts: number;
  delivery: number;
  /** Orders marked paid, and their amount */
  paid: number;
  paidSales: number;
  /** Item sales after discounts (no delivery) */
  itemSales: number;
  /** The part of itemSales from lines with a cost, what those lines cost, and the difference */
  costedSales: number;
  cost: number;
  profit: number;
}

export interface Breakdown {
  key: string;
  orders: number;
  sales: number;
}

export interface ProductSales {
  id: string;
  name_en: string;
  name_ar: string;
  quantity: number;
  /** Before discounts and delivery */
  sales: number;
  /** Profit on its sales that have a cost (after discounts), and as a share of them; null = no cost */
  profit: number | null;
  margin: number | null;
}

export interface SalesReport {
  from: string;
  to: string;
  /** "day" points are YYYY-MM-DD, "month" points are YYYY-MM */
  step: "day" | "month";
  totals: SalesTotals;
  /** The same number of days just before `from` */
  previous: SalesTotals;
  series: { date: string; sales: number; orders: number }[];
  products: ProductSales[];
  payments: Breakdown[];
  types: Breakdown[];
  areas: Breakdown[];
  coupons: (Breakdown & { discount: number })[];
  /** Orders per hour of the day (0-23) and per weekday (0 = Sunday) */
  hours: number[];
  weekdays: number[];
  /** Orders whose total couldn't be put in dollars (LBP prices with no exchange rate) */
  unconverted: number;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Shift a YYYY-MM-DD day by whole days (calendar arithmetic, no timezone involved) */
export function shiftDay(day: string, deltaDays: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

/** Days from `from` to `to`, both included */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;
}

const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));

/** A valid range from the query string, or null: dates in order, at most a year */
export function parseRange(from: unknown, to: unknown): { from: string; to: string } | null {
  if (!isDay(from) || !isDay(to) || from > to) return null;
  if (daysBetween(from, to) > MAX_REPORT_DAYS) return null;
  return { from, to };
}

const beirutParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Beirut",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});
const beirutTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Beirut", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The Beirut day, hour and weekday of a stored UTC time */
export function beirutMoment(createdAt: string): { day: string; hour: number; weekday: number; time: string } {
  const date = new Date(createdAt.includes("T") ? createdAt : `${createdAt.replace(" ", "T")}Z`);
  const parts = Object.fromEntries(beirutParts.formatToParts(date).map((part) => [part.type, part.value]));
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour) % 24,
    weekday: Math.max(0, WEEKDAYS.indexOf(String(parts.weekday))),
    time: beirutTime.format(date),
  };
}

const emptyTotals = (): SalesTotals => ({
  sales: 0,
  orders: 0,
  average: 0,
  items: 0,
  customers: 0,
  newCustomers: 0,
  cancelled: 0,
  cancelledSales: 0,
  discounts: 0,
  delivery: 0,
  paid: 0,
  paidSales: 0,
  itemSales: 0,
  costedSales: 0,
  cost: 0,
  profit: 0,
});

const configOf = (row: SalesRow): PriceConfig => row.price_config ?? getPriceConfig(null);

/** One order's amount in dollars: its saved total, or worked out again from its lines */
function orderUsd(row: SalesRow): number | null {
  if (row.total_usd != null) return row.total_usd;
  if (row.lines.length === 0) return 0;
  return totalInUsd([...row.lines, ...feeLine(row.delivery_fee, row.delivery_currency), ...discountLine(row.discount, row.discount_currency)], configOf(row));
}

/**
 * Each line of an order in dollars: what was paid for it after its share of the coupon discount
 * (null when it can't be put in dollars), and what it cost (null when unknown). Pure, for tests.
 */
export function lineProfits(row: SalesRow): { net: number | null; cost: number | null }[] {
  const config = configOf(row);
  const gross = row.lines.map((line) => totalInUsd([line], config));
  const subtotal = gross.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const discount = totalInUsd(discountLine(row.discount, row.discount_currency).map((line) => ({ ...line, price: -line.price })), config) ?? 0;
  // A coupon comes off the items, so each line keeps the same share of what it was worth
  const kept = subtotal > 0 ? Math.max(0, 1 - discount / subtotal) : 1;
  return row.lines.map((line, index) => {
    const value = gross[index];
    const net = value == null ? null : value * kept;
    const unit = row.line_costs?.[index];
    const cost = net == null || !unit ? null : totalInUsd([{ price: unit.cost, currency: unit.currency, quantity: line.quantity }], config);
    return { net, cost };
  });
}

function totalsOf(rows: SalesRow[], firstOrderAt: Map<string, string>, from: string): SalesTotals {
  const totals = emptyTotals();
  const customers = new Set<string>();
  let converted = 0;
  for (const row of rows) {
    const usd = orderUsd(row);
    if (row.status === "cancelled") {
      totals.cancelled += 1;
      totals.cancelledSales += usd ?? 0;
      continue;
    }
    totals.orders += 1;
    totals.items += row.lines.reduce((sum, line) => sum + line.quantity, 0);
    if (usd != null) {
      totals.sales += usd;
      converted += 1;
      if (row.paid_at) totals.paidSales += usd;
    }
    if (row.paid_at) totals.paid += 1;
    for (const { net, cost } of lineProfits(row)) {
      if (net == null) continue;
      totals.itemSales += net;
      if (cost == null) continue;
      totals.costedSales += net;
      totals.cost += cost;
    }
    const config = configOf(row);
    totals.discounts += totalInUsd(discountLine(row.discount, row.discount_currency).map((line) => ({ ...line, price: -line.price })), config) ?? 0;
    totals.delivery += totalInUsd(feeLine(row.delivery_fee, row.delivery_currency), config) ?? 0;
    const key = phoneKey(row.customer_phone);
    if (key && !customers.has(key)) {
      customers.add(key);
      const first = firstOrderAt.get(key);
      if (!first || beirutMoment(first).day >= from) totals.newCustomers += 1;
    }
  }
  totals.customers = customers.size;
  totals.average = converted > 0 ? round(totals.sales / converted) : 0;
  totals.profit = totals.costedSales - totals.cost;
  for (const field of ["sales", "cancelledSales", "discounts", "delivery", "paidSales", "itemSales", "costedSales", "cost", "profit"] as const) {
    totals[field] = round(totals[field]);
  }
  return totals;
}

function addTo(map: Map<string, Breakdown>, key: string, usd: number | null) {
  const entry = map.get(key) ?? { key, orders: 0, sales: 0 };
  entry.orders += 1;
  entry.sales += usd ?? 0;
  map.set(key, entry);
}

const sorted = (map: Map<string, Breakdown>, limit?: number) =>
  [...map.values()]
    .map((entry) => ({ ...entry, sales: round(entry.sales) }))
    .sort((a, b) => b.sales - a.sales || b.orders - a.orders)
    .slice(0, limit);

/**
 * The report for `from`..`to` (Beirut days, both included). `rows` may hold orders outside the
 * range (the previous period is taken from them); table bookings without prices are left out.
 * `firstOrderAt` maps each customer (phoneKey) to their first order that wasn't cancelled.
 * `areaKey` groups area names: an order keeps the area in the customer's language, so "Beirut"
 * and "بيروت" are one delivery area. Pure, for tests.
 */
export function buildSalesReport(
  rows: SalesRow[],
  range: { from: string; to: string },
  firstOrderAt = new Map<string, string>(),
  areaKey: (area: string) => string = (area) => area.trim()
): SalesReport {
  const { from, to } = range;
  const length = daysBetween(from, to);
  const prevFrom = shiftDay(from, -length);
  const prevTo = shiftDay(from, -1);
  const step: SalesReport["step"] = length > DAILY_UP_TO ? "month" : "day";

  const current: SalesRow[] = [];
  const previous: SalesRow[] = [];
  const moments = new Map<SalesRow, ReturnType<typeof beirutMoment>>();
  for (const row of rows) {
    if (row.kind === "booking" && row.lines.length === 0) continue;
    const moment = beirutMoment(row.created_at);
    if (moment.day >= from && moment.day <= to) {
      current.push(row);
      moments.set(row, moment);
    } else if (moment.day >= prevFrom && moment.day <= prevTo) previous.push(row);
  }

  // Every day (or month) of the range, so quiet days show as zero instead of being skipped
  const series = new Map<string, { date: string; sales: number; orders: number }>();
  for (let day = from; day <= to; day = shiftDay(day, 1)) {
    const key = step === "day" ? day : day.slice(0, 7);
    if (!series.has(key)) series.set(key, { date: key, sales: 0, orders: 0 });
  }

  const products = new Map<string, ProductSales & { costedSales: number; cost: number }>();
  const payments = new Map<string, Breakdown>();
  const types = new Map<string, Breakdown>();
  const areas = new Map<string, Breakdown>();
  const coupons = new Map<string, Breakdown & { discount: number }>();
  const hours = Array.from({ length: 24 }, () => 0);
  const weekdays = Array.from({ length: 7 }, () => 0);
  let unconverted = 0;

  for (const row of current) {
    if (row.status === "cancelled") continue;
    const moment = moments.get(row)!;
    const usd = orderUsd(row);
    if (usd == null) unconverted += 1;
    const point = series.get(step === "day" ? moment.day : moment.day.slice(0, 7));
    if (point) {
      point.orders += 1;
      point.sales += usd ?? 0;
    }
    hours[moment.hour] += 1;
    weekdays[moment.weekday] += 1;
    if (row.payment_method) addTo(payments, row.payment_method, usd);
    if (row.order_type) addTo(types, row.order_type, usd);
    if (row.area?.trim()) addTo(areas, areaKey(row.area), usd);
    if (row.coupon_code) {
      const code = row.coupon_code.toUpperCase();
      const entry = coupons.get(code) ?? { key: code, orders: 0, sales: 0, discount: 0 };
      entry.orders += 1;
      entry.sales += usd ?? 0;
      entry.discount += totalInUsd(discountLine(row.discount, row.discount_currency).map((line) => ({ ...line, price: -line.price })), configOf(row)) ?? 0;
      coupons.set(code, entry);
    }
    const profits = lineProfits(row);
    row.lines.forEach((line, index) => {
      // Each product once, whatever size or option was chosen; the latest name wins
      const entry = products.get(line.item_id) ?? { id: line.item_id, name_en: line.name_en, name_ar: line.name_ar, quantity: 0, sales: 0, profit: null, margin: null, costedSales: 0, cost: 0 };
      entry.name_en = line.name_en || entry.name_en;
      entry.name_ar = line.name_ar || entry.name_ar;
      entry.quantity += line.quantity;
      entry.sales += totalInUsd([line], configOf(row)) ?? 0;
      const { net, cost } = profits[index];
      if (net != null && cost != null) {
        entry.costedSales += net;
        entry.cost += cost;
        entry.profit = (entry.profit ?? 0) + net - cost;
      }
      products.set(line.item_id, entry);
    });
  }

  return {
    from,
    to,
    step,
    totals: totalsOf(current, firstOrderAt, from),
    previous: totalsOf(previous, firstOrderAt, prevFrom),
    series: [...series.values()].map((point) => ({ ...point, sales: round(point.sales) })),
    products: [...products.values()]
      .map(({ costedSales, cost, ...product }) => ({
        ...product,
        sales: round(product.sales),
        profit: product.profit == null ? null : round(costedSales - cost),
        margin: product.profit == null || costedSales <= 0 ? null : round(((costedSales - cost) / costedSales) * 100),
      }))
      .sort((a, b) => b.sales - a.sales || b.quantity - a.quantity)
      .slice(0, 10),
    payments: sorted(payments),
    types: sorted(types),
    areas: sorted(areas, 8),
    coupons: [...coupons.values()]
      .map((coupon) => ({ ...coupon, sales: round(coupon.sales), discount: round(coupon.discount) }))
      .sort((a, b) => b.orders - a.orders),
    hours,
    weekdays,
    unconverted,
  };
}

type TotalsWithoutProfit = Omit<SalesTotals, "costedSales" | "cost" | "profit">;

/** The report as the team sees it: no costs or profit (only the owner sees those, see seesCosts) */
export type TeamSalesReport = Omit<SalesReport, "totals" | "previous" | "products"> & {
  totals: TotalsWithoutProfit;
  previous: TotalsWithoutProfit;
  products: Omit<ProductSales, "profit" | "margin">[];
};

function omit<T extends object, K extends keyof T>(value: T, keys: readonly K[]): Omit<T, K> {
  const copy: Partial<T> = { ...value };
  for (const key of keys) delete copy[key];
  return copy as Omit<T, K>;
}

export function withoutProfit(report: SalesReport): TeamSalesReport {
  const profitFields = ["costedSales", "cost", "profit"] as const;
  return {
    ...report,
    totals: omit(report.totals, profitFields),
    previous: omit(report.previous, profitFields),
    products: report.products.map((product) => omit(product, ["profit", "margin"] as const)),
  };
}

function parseJson<T>(value: unknown, fallback: T): T {
  try {
    return value == null ? fallback : (JSON.parse(String(value)) as T);
  } catch {
    return fallback;
  }
}

function toRow(row: Record<string, unknown>): SalesRow {
  const num = (v: unknown) => (v == null ? null : Number(v));
  const str = (v: unknown) => (v == null ? null : String(v));
  return {
    number: Number(row.number),
    kind: String(row.kind ?? "order"),
    status: String(row.status ?? "new"),
    order_type: str(row.order_type),
    area: str(row.area),
    payment_method: str(row.payment_method),
    customer_name: String(row.customer_name ?? ""),
    customer_phone: String(row.customer_phone ?? ""),
    lines: parseJson<OrderLineSnapshot[]>(row.lines, []),
    line_costs: readLineCosts(row.line_costs),
    price_config: parseJson<PriceConfig | null>(row.price_config, null),
    total_usd: num(row.total_usd),
    delivery_fee: num(row.delivery_fee),
    delivery_currency: str(row.delivery_currency),
    discount: num(row.discount),
    discount_currency: str(row.discount_currency),
    coupon_code: str(row.coupon_code),
    paid_at: str(row.paid_at),
    invoice_number: num(row.invoice_number),
    created_at: String(row.created_at ?? ""),
  };
}

const COLUMNS = `number, kind, status, order_type, area, payment_method, customer_name, customer_phone, lines, line_costs, price_config,
  total_usd, delivery_fee, delivery_currency, discount, discount_currency, coupon_code, paid_at, invoice_number, created_at`;

/** Orders placed between two Beirut days (both included), with a day's margin for the time zone */
export async function ordersBetween(catalogId: string, from: string, to: string): Promise<SalesRow[]> {
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT ${COLUMNS} FROM orders WHERE catalog_id = ? AND created_at >= ? AND created_at < ?
          ORDER BY created_at ASC LIMIT ?`,
    args: [catalogId, `${shiftDay(from, -1)} 00:00:00`, `${shiftDay(to, 2)} 00:00:00`, MAX_ROWS],
  });
  return result.rows.map((row) => toRow(Object.fromEntries(result.columns.map((column) => [column, row[column]]))));
}

export async function loadSalesReport(catalogId: string, range: { from: string; to: string }, areaKey?: (area: string) => string): Promise<SalesReport> {
  const length = daysBetween(range.from, range.to);
  const [rows, firsts] = await Promise.all([
    ordersBetween(catalogId, shiftDay(range.from, -length), range.to),
    getDb().execute({
      sql: `SELECT customer_phone, MIN(created_at) AS first_at FROM orders
            WHERE catalog_id = ? AND status != 'cancelled' AND created_at < ? GROUP BY customer_phone`,
      args: [catalogId, `${shiftDay(range.to, 2)} 00:00:00`],
    }),
  ]);
  // The same person may have typed their number differently: keep their earliest order
  const firstOrderAt = new Map<string, string>();
  for (const row of firsts.rows) {
    const key = phoneKey(String(row.customer_phone ?? ""));
    const at = String(row.first_at ?? "");
    if (key && at && (!firstOrderAt.has(key) || at < firstOrderAt.get(key)!)) firstOrderAt.set(key, at);
  }
  return buildSalesReport(rows, range, firstOrderAt, areaKey);
}

/**
 * The currency reports are shown in: the business's own when it prices in L.L. and has a rate,
 * otherwise dollars. Amounts are kept in dollars and multiplied by `rate` for display.
 */
export function reportDisplay(price: PriceConfig): { currency: "USD" | "LBP"; rate: number } {
  return price.primary === "LBP" && price.lbpRate ? { currency: "LBP", rate: price.lbpRate } : { currency: "USD", rate: 1 };
}

const CSV_COPY = {
  en: {
    header: ["Date", "Time", "Order", "Invoice", "Status", "Type", "Customer", "Phone", "Area", "Payment", "Paid", "Items", "Coupon", "Total", "Total (USD)"],
    profit: ["Cost of items (USD)", "Profit on items (USD)"],
    status: { new: "New", confirmed: "Confirmed", ready: "Ready", completed: "Done", cancelled: "Cancelled" } as Record<string, string>,
    yes: "Yes",
    no: "No",
  },
  ar: {
    header: ["التاريخ", "الوقت", "الطلب", "الفاتورة", "الحالة", "النوع", "الزبون", "الهاتف", "المنطقة", "الدفع", "مدفوع", "الأصناف", "القسيمة", "المجموع", "المجموع (دولار)"],
    profit: ["تكلفة الأصناف (دولار)", "الربح على الأصناف (دولار)"],
    status: { new: "جديد", confirmed: "مؤكد", ready: "جاهز", completed: "منتهٍ", cancelled: "ملغى" } as Record<string, string>,
    yes: "نعم",
    no: "لا",
  },
};

/** One CSV cell; quotes as needed, and a leading ' stops spreadsheets running formulas */
export function csvCell(value: string | number | null | undefined): string {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * An order's cost of items and profit on them in dollars, only when every line has a cost (a
 * partial figure would read as the whole); cancelled orders made none.
 */
function orderProfit(row: SalesRow): { cost: number; profit: number } | null {
  if (row.status === "cancelled" || row.lines.length === 0) return null;
  let cost = 0;
  let net = 0;
  for (const line of lineProfits(row)) {
    if (line.net == null || line.cost == null) return null;
    cost += line.cost;
    net += line.net;
  }
  return { cost: round(cost), profit: round(net - cost) };
}

/**
 * Every order of the range (or every row given, when range is null), one per line, for the
 * accountant: a CSV that Excel opens with Arabic intact (byte-order mark). `labels` names order
 * types and payment methods in the owner's language. `withProfit` (businesses that sell goods)
 * adds each order's cost of items and profit on them.
 */
export function salesCsv(
  rows: SalesRow[],
  range: { from: string; to: string } | null,
  lang: "en" | "ar",
  labels: Record<string, string>,
  invoicePrefix: string,
  withProfit = false
): string {
  const copy = CSV_COPY[lang];
  const lines = [[...copy.header, ...(withProfit ? copy.profit : [])].map(csvCell).join(",")];
  for (const row of rows) {
    if (row.kind === "booking" && row.lines.length === 0) continue;
    const moment = beirutMoment(row.created_at);
    if (range && (moment.day < range.from || moment.day > range.to)) continue;
    const config = configOf(row);
    const all = [...row.lines, ...feeLine(row.delivery_fee, row.delivery_currency), ...discountLine(row.discount, row.discount_currency)];
    const items = row.lines
      .map((line) => {
        const name = (lang === "ar" ? line.name_ar || line.name_en : line.name_en || line.name_ar) || "";
        const variant = lang === "ar" ? line.variant_ar || line.variant_en : line.variant_en || line.variant_ar;
        return `${line.quantity}× ${name}${variant ? ` (${variant})` : ""}`;
      })
      .join("; ");
    const usd = orderUsd(row);
    const profit = withProfit ? orderProfit(row) : null;
    lines.push(
      [
        moment.day,
        moment.time,
        row.number,
        row.invoice_number != null ? invoiceLabel(invoicePrefix, row.invoice_number) : "",
        copy.status[row.status] ?? row.status,
        row.order_type ? labels[row.order_type] ?? row.order_type : "",
        row.customer_name,
        row.customer_phone,
        row.area ?? "",
        row.payment_method ? labels[row.payment_method] ?? row.payment_method : "",
        row.paid_at ? copy.yes : copy.no,
        items,
        row.coupon_code ?? "",
        all.length > 0 ? formatTotal(all, config, lang).primary : "",
        usd ?? "",
        ...(withProfit ? [profit?.cost ?? "", profit?.profit ?? ""] : []),
      ]
        .map(csvCell)
        .join(",")
    );
  }
  return "﻿" + lines.join("\r\n");
}

/** Orders matching a filter from lib/orders/search.ts (joined with AND), oldest first: for the Orders page's download */
export async function ordersMatching(catalogId: string, filter: { sql: string; args: (string | number)[] }): Promise<SalesRow[]> {
  const result = await getDb().execute({
    sql: `SELECT ${COLUMNS} FROM orders WHERE catalog_id = ?${filter.sql ? ` AND ${filter.sql}` : ""} ORDER BY created_at ASC, number ASC LIMIT ?`,
    args: [catalogId, ...filter.args, MAX_ROWS],
  });
  return result.rows.map((row) => toRow(Object.fromEntries(result.columns.map((column) => [column, row[column]]))));
}

export async function loadSalesCsv(catalogId: string, range: { from: string; to: string }, lang: "en" | "ar", labels: Record<string, string>, invoicePrefix: string, withProfit = false) {
  return salesCsv(await ordersBetween(catalogId, range.from, range.to), range, lang, labels, invoicePrefix, withProfit);
}
