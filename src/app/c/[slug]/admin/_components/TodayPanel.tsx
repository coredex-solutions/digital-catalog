"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Inbox, PackageX, TrendingDown, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import type { ModuleDefinition } from "@/lib/modules/registry";
import { formatMoney } from "@/lib/catalog/price";
import type { AgendaEntry, TodaySummary } from "@/lib/orders/today";
import { useCatalogAdmin } from "./CatalogAdminShell";
import { useModule } from "../_lib/module";
import { pickName, useAdminLang, useCopy, useFormat, type AdminLang, type PluralForms } from "../_lib/i18n";

interface TodayResponse {
  today: TodaySummary;
  display: { currency: string; rate: number };
}

/** What one order is called: requests for services, bookings for stays, orders otherwise */
function orderForms(module: ModuleDefinition, lang: AdminLang): PluralForms {
  if (lang === "ar") {
    return module.nights
      ? { zero: "لا حجوزات", one: "حجز واحد", two: "حجزان", few: "# حجوزات", many: "# حجزاً", other: "# حجز" }
      : { zero: "لا طلبات", one: "طلب واحد", two: "طلبان", few: "# طلبات", many: "# طلباً", other: "# طلب" };
  }
  if (module.id === "services") return { one: "# request", other: "# requests" };
  return module.nights ? { one: "# booking", other: "# bookings" } : { one: "# order", other: "# orders" };
}

const en = {
  title: "Today",
  updated: (time: string) => `Updated ${time}`,
  failed: "Today's numbers couldn't load.",
  retry: "Try again",
  sales: "Sales today",
  vsLastWeek: (pct: string, weekday: string) => `${pct} on last ${weekday} by this time`,
  sameAsLastWeek: (weekday: string) => `Same as last ${weekday} by this time`,
  noneLastWeek: (weekday: string) => `Nothing by this time last ${weekday}`,
  noSalesYet: "No sales yet today.",
  lastWeekBy: (amount: string, weekday: string) => `Last ${weekday} by this time: ${amount}`,
  bestToday: "Selling most today",
  unconverted: { one: "# order in L.L. not counted.", other: "# orders in L.L. not counted." } as PluralForms,
  setRate: "Set the dollar rate",
  queue: "Waiting for you",
  toConfirm: "New, to confirm",
  inProgress: "In progress",
  unpaid: "Done, not marked paid",
  allClear: "All caught up. New orders will show here.",
  agenda: "Still to come today",
  agendaEmpty: "Nothing else booked for today.",
  arriving: "Arriving",
  leaving: "Leaving",
  people: { one: "# person", other: "# people" } as PluralForms,
  toConfirmShort: "To confirm",
  more: (n: number) => `+${n} more`,
  seeAll: "See all",
  lowStock: "Running low",
  lowStockEmpty: "Nothing is running low.",
  soldOut: "Sold out",
  left: (n: string) => `${n} left`,
  soldOutCount: { one: "# sold out", other: "# sold out" } as PluralForms,
  manageStock: "Update stock",
};

const ar: typeof en = {
  title: "اليوم",
  updated: (time) => `آخر تحديث ${time}`,
  failed: "تعذّر تحميل أرقام اليوم.",
  retry: "حاول مجدداً",
  sales: "مبيعات اليوم",
  vsLastWeek: (pct, weekday) => `${pct} عن ${weekday} الماضي في مثل هذا الوقت`,
  sameAsLastWeek: (weekday) => `مثل ${weekday} الماضي في مثل هذا الوقت`,
  noneLastWeek: (weekday) => `لا شيء في مثل هذا الوقت ${weekday} الماضي`,
  noSalesYet: "لا مبيعات بعد اليوم.",
  lastWeekBy: (amount, weekday) => `${weekday} الماضي حتى هذا الوقت: ${amount}`,
  bestToday: "الأكثر مبيعاً اليوم",
  unconverted: { one: "طلب واحد بالليرة لم يُحتسب.", two: "طلبان بالليرة لم يُحتسبا.", few: "# طلبات بالليرة لم تُحتسب.", many: "# طلباً بالليرة لم يُحتسب.", other: "# طلب بالليرة لم يُحتسب." },
  setRate: "حدّد سعر الدولار",
  queue: "بانتظارك",
  toConfirm: "جديدة، بانتظار التأكيد",
  inProgress: "قيد التنفيذ",
  unpaid: "منتهية وغير مسجّلة كمدفوعة",
  allClear: "لا شيء بانتظارك. ستظهر الطلبات الجديدة هنا.",
  agenda: "ما تبقّى اليوم",
  agendaEmpty: "لا حجوزات أخرى اليوم.",
  arriving: "وصول",
  leaving: "مغادرة",
  people: { one: "شخص واحد", two: "شخصان", few: "# أشخاص", many: "# شخصاً", other: "# شخص" },
  toConfirmShort: "بانتظار التأكيد",
  more: (n) => `+${n} غيرها`,
  seeAll: "عرض الكل",
  lowStock: "على وشك النفاد",
  lowStockEmpty: "لا شيء على وشك النفاد.",
  soldOut: "نفد",
  left: (n) => `بقي ${n}`,
  soldOutCount: { one: "صنف واحد نفد", two: "صنفان نفدا", few: "# أصناف نفدت", many: "# صنفاً نفد", other: "# صنف نفد" },
  manageStock: "حدّث المخزون",
};

function Card({ icon: Icon, title, action, children }: { icon: LucideIcon; title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col rounded-panel border border-ui-line bg-ui-surface p-4 sm:p-6">
      <div className="mb-3 flex min-h-9 items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ui-heading">
          <Icon className="h-4 w-4 text-ui-muted" aria-hidden />
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function CardLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-9 items-center text-xs font-semibold text-ui-primary hover:underline">
      {children}
    </Link>
  );
}

/** Whether the business has anything going on, so the dashboard can put Today first */
export function hasActivity(day: TodaySummary): boolean {
  return day.today.orders > 0 || day.lastWeek.orders > 0 || day.queue.new + day.queue.active + day.queue.unpaid > 0 || day.agenda.length > 0;
}

/**
 * Today's numbers, loaded on open, again when a new order arrives (the shell polls for them) and
 * every few minutes. The dashboard holds this so it can place the panel before or after the setup
 * steps without loading it twice.
 */
export function useToday() {
  const { slug, fetchWithAuth, newOrders } = useCatalogAdmin();
  const [result, setResult] = useState<{ data?: TodayResponse; failed?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && setTick((n) => n + 1), 3 * 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchWithAuth(`/api/c/${slug}/admin/today/`)
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data: TodayResponse = await res.json();
        if (!cancelled) setResult({ data });
      })
      // Keep the last numbers on screen if a refresh fails
      .catch(() => !cancelled && setResult((prev) => (prev?.data ? prev : { failed: true })));
    return () => {
      cancelled = true;
    };
  }, [fetchWithAuth, slug, newOrders, tick, attempt]);

  return { result, retry: () => setAttempt((n) => n + 1) };
}

export function TodayPanel({ state }: { state: ReturnType<typeof useToday> }) {
  const t = useCopy({ en, ar });
  const lang = useAdminLang();
  const f = useFormat();
  const { module, has } = useModule();
  const { slug } = useCatalogAdmin();
  const base = `/c/${slug}/admin`;
  const Chevron = lang === "ar" ? ChevronLeft : ChevronRight;
  const { result, retry } = state;

  const money = useMemo(() => {
    const display = result?.data?.display ?? { currency: "USD", rate: 1 };
    return (usd: number) => formatMoney(usd * display.rate, display.currency, lang);
  }, [result, lang]);

  if (!result) {
    return (
      <div className="grid gap-3 sm:gap-6 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label={t.title}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-44 rounded-panel border border-ui-line bg-ui-surface p-6">
            <div className="mb-4 h-3 w-24 rounded bg-ui-subtle" />
            <div className="h-8 w-32 rounded bg-ui-subtle" />
          </div>
        ))}
      </div>
    );
  }

  if (!result.data) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-ui-line bg-ui-surface p-4 text-sm text-ui-muted" role="alert">
        {t.failed}
        <button type="button" onClick={retry} className="min-h-9 rounded-control border border-ui-line px-3 font-semibold text-ui-ink hover:bg-ui-subtle">
          {t.retry}
        </button>
      </div>
    );
  }

  const day = result.data.today;
  const noon = `${day.date}T12:00:00Z`;
  const weekday = f.date(noon, { weekday: "long" });
  const orders = (n: number) => f.plural(n, orderForms(module, lang));

  const change = day.lastWeek.sales > 0 ? ((day.today.sales - day.lastWeek.sales) / day.lastWeek.sales) * 100 : null;
  const comparison =
    change != null
      ? Math.round(change) === 0
        ? { text: t.sameAsLastWeek(weekday), up: null }
        : { text: t.vsLastWeek(`${change > 0 ? "+" : "−"}${f.number(Math.abs(Math.round(change)))}%`, weekday), up: change > 0 }
      : day.today.sales > 0
        ? { text: t.noneLastWeek(weekday), up: null }
        : null;
  // Nothing yet today: say what last week had by now instead of "−100%"
  const comparisonShown =
    day.today.sales === 0 && day.lastWeek.sales > 0 ? { text: t.lastWeekBy(money(day.lastWeek.sales), weekday), up: null } : comparison;

  const usesSchedule = module.schedule !== "none" || module.tableBooking || module.nights || day.agenda.length > 0;
  const agendaHref = module.nights || module.schedule === "required" ? `${base}/calendar` : `${base}/orders?upcoming=1`;
  const usesStock = has("stock") || day.lowStock.length > 0;
  const cards = 2 + (usesSchedule ? 1 : 0) + (usesStock ? 1 : 0);

  const queueRows = [
    { key: "new", label: t.toConfirm, count: day.queue.new, href: `${base}/orders`, extra: "", urgent: true },
    { key: "active", label: t.inProgress, count: day.queue.active, href: `${base}/orders?tab=active`, extra: "", urgent: false },
    { key: "unpaid", label: t.unpaid, count: day.queue.unpaid, href: `${base}/orders?tab=done&unpaid=1`, extra: day.queue.unpaidSales > 0 ? money(day.queue.unpaidSales) : "", urgent: false },
  ].filter((row) => row.count > 0);

  const detail = (entry: AgendaEntry) =>
    [
      lang === "ar" ? entry.item_ar : entry.item_en,
      entry.staff_name,
      entry.table_label,
      entry.party_size ? f.plural(entry.party_size, t.people) : null,
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <section aria-labelledby="today-title" className="space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="today-title" className="text-lg font-semibold text-ui-heading">
          {t.title} <span className="font-normal text-ui-muted">· {f.date(noon, { weekday: "long", day: "numeric", month: "long" })}</span>
        </h2>
        <p className="text-xs text-ui-muted tabular-nums">{t.updated(day.time)}</p>
      </div>

      <div className={clsx("grid gap-3 sm:gap-6 md:grid-cols-2", cards >= 4 ? "xl:grid-cols-4" : cards === 3 ? "xl:grid-cols-3" : "")}>
        {/* How the day is going */}
        <Card icon={Wallet} title={t.sales}>
          <p className="text-3xl font-semibold text-ui-heading tabular-nums">{money(day.today.sales)}</p>
          {day.today.orders > 0 && <p className="mt-1 text-sm text-ui-muted">{orders(day.today.orders)}</p>}
          {day.today.sales === 0 && <p className="mt-2 text-xs text-ui-muted">{t.noSalesYet}</p>}
          {comparisonShown && (
            <p
              className={clsx(
                "mt-2 inline-flex items-center gap-1 text-xs font-semibold",
                comparisonShown.up === true ? "text-ui-success" : comparisonShown.up === false ? "text-ui-danger" : "text-ui-muted"
              )}
            >
              {comparisonShown.up === true && <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden />}
              {comparisonShown.up === false && <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden />}
              {comparisonShown.text}
            </p>
          )}
          {day.unconverted > 0 && (
            <p className="mt-2 text-xs text-ui-muted">
              {f.plural(day.unconverted, t.unconverted)}{" "}
              <Link href={`${base}/settings/?tab=pricing`} className="font-semibold text-ui-primary hover:underline">
                {t.setRate}
              </Link>
            </p>
          )}
          {day.products.length > 0 && (
            <div className="mt-4 border-t border-ui-line pt-3">
              <p className="mb-1.5 text-xs font-semibold text-ui-muted">{t.bestToday}</p>
              <ol className="space-y-1">
                {day.products.map((product) => (
                  <li key={product.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-ui-ink">{pickName(product, lang)}</span>
                    <span className="shrink-0 text-xs font-semibold text-ui-muted tabular-nums">×{f.number(product.quantity)}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </Card>

        {/* What the team has to act on */}
        <Card icon={Inbox} title={t.queue}>
          {queueRows.length === 0 ? (
            <p className="flex items-start gap-2 text-sm text-ui-muted">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ui-success" aria-hidden />
              {t.allClear}
            </p>
          ) : (
            <ul className="-mx-2 space-y-1">
              {queueRows.map((row) => (
                <li key={row.key}>
                  <Link href={row.href} className="flex min-h-11 items-center gap-3 rounded-control px-2 hover:bg-ui-subtle">
                    <span
                      className={clsx(
                        "inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-sm font-semibold tabular-nums",
                        row.urgent ? "bg-ui-primary text-ui-primary-fg" : "bg-ui-subtle text-ui-ink"
                      )}
                    >
                      {f.number(row.count)}
                    </span>
                    <span className="min-w-0 flex-1 text-sm text-ui-ink">
                      {row.label}
                      {row.extra && <span className="block text-xs text-ui-muted tabular-nums">{row.extra}</span>}
                    </span>
                    <Chevron className="h-4 w-4 shrink-0 text-ui-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Bookings, appointments, stays and pre-orders for later today */}
        {usesSchedule && (
          <Card icon={CalendarClock} title={t.agenda} action={day.agenda.length > 0 && <CardLink href={agendaHref}>{t.seeAll}</CardLink>}>
            {day.agenda.length === 0 ? (
              <p className="text-sm text-ui-muted">{t.agendaEmpty}</p>
            ) : (
              <ul className="space-y-2.5">
                {day.agenda.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-3 text-sm">
                    <span className="w-16 shrink-0 pt-px text-xs font-semibold text-ui-heading tabular-nums">
                      {entry.stay === "arrive" ? t.arriving : entry.stay === "leave" ? t.leaving : entry.time}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-ui-ink">
                        {entry.customer_name || `#${entry.number}`}
                        {entry.status === "new" && (
                          <span className="ms-2 rounded-full bg-ui-subtle px-1.5 py-0.5 text-[11px] font-semibold text-ui-primary">{t.toConfirmShort}</span>
                        )}
                      </span>
                      {detail(entry) && <span className="block truncate text-xs text-ui-muted">{detail(entry)}</span>}
                    </span>
                  </li>
                ))}
                {day.agendaMore > 0 && <li className="text-xs font-semibold text-ui-muted">{t.more(day.agendaMore)}</li>}
              </ul>
            )}
          </Card>
        )}

        {/* Products with few units left */}
        {usesStock && (
          <Card icon={PackageX} title={t.lowStock} action={day.lowStock.length > 0 && <CardLink href={`${base}/items`}>{t.manageStock}</CardLink>}>
            {day.lowStock.length === 0 ? (
              <p className="text-sm text-ui-muted">{t.lowStockEmpty}</p>
            ) : (
              <>
                {day.soldOut > 0 && <p className="mb-2 text-xs font-semibold text-ui-danger">{f.plural(day.soldOut, t.soldOutCount)}</p>}
                <ul className="space-y-1.5">
                  {day.lowStock.map((item) => (
                    <li key={item.key} className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate text-ui-ink">
                        {pickName(item, lang)}
                        {(item.option_en || item.option_ar) && <span className="text-ui-muted"> · {(lang === "ar" ? item.option_ar || item.option_en : item.option_en || item.option_ar)}</span>}
                      </span>
                      <span className={clsx("shrink-0 text-xs font-semibold tabular-nums", item.stock_qty <= 0 ? "text-ui-danger" : "text-ui-muted")}>
                        {item.stock_qty <= 0 ? t.soldOut : t.left(f.number(item.stock_qty))}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        )}
      </div>
    </section>
  );
}
