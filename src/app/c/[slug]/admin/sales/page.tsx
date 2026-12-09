"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Banknote, Coins, Download, Loader2, Package, Percent, Receipt, ShoppingBag, TrendingDown, TrendingUp, Users, type LucideIcon } from "lucide-react";
import { CatalogAdminShell, useCatalogAdmin } from "../_components/CatalogAdminShell";
import { CatalogAdminContent, CatalogAdminHeader } from "../_components/CatalogAdminSidebar";
import { adminNavLabels } from "../_components/adminNav";
import { ltr, useAdminLang, useCopy, useFormat, plural, type AdminLang } from "../_lib/i18n";
import { useModule } from "../_lib/module";
import { getDictionary } from "../../_lib/i18n";
import { formatMoney } from "@/lib/catalog/price";
import type { Breakdown, SalesReport, SalesTotals, TeamSalesReport } from "@/lib/orders/sales";

type Preset = "today" | "yesterday" | "7d" | "30d" | "month" | "lastMonth" | "90d" | "year" | "custom";
const PRESETS: Preset[] = ["today", "yesterday", "7d", "30d", "month", "lastMonth", "90d", "year", "custom"];

const en = {
  period: "Dates",
  periods: {
    today: "Today",
    yesterday: "Yesterday",
    "7d": "Last 7 days",
    "30d": "Last 30 days",
    month: "This month",
    lastMonth: "Last month",
    "90d": "Last 90 days",
    year: "This year",
    custom: "Choose dates…",
  } as Record<Preset, string>,
  from: "From",
  to: "To",
  show: "Show",
  download: "Download orders (CSV)",
  downloading: "Preparing…",
  downloadFailed: "Couldn't download the file. Please try again.",
  sales: "Sales",
  salesSub: "After discounts, delivery included",
  average: "Average order",
  customers: "Customers",
  newCustomers: (n: number, lang: AdminLang) => plural(lang, n, { one: "# new", other: "# new" }),
  vsPrev: "vs. the previous period",
  noPrev: "Nothing in the previous period",
  items: "Units sold",
  discounts: "Discounts given",
  delivery: "Delivery fees",
  cancelled: "Cancelled",
  paid: "Marked paid",
  ordersCount: (n: number, lang: AdminLang) => plural(lang, n, { one: "# order", other: "# orders" }),
  overTime: "Sales over time",
  byDay: "day by day",
  byMonth: "month by month",
  best: "Best sellers",
  product: "Product",
  sold: "Sold",
  share: "of sales",
  payments: "How customers pay",
  types: "How customers order",
  areas: "Top delivery areas",
  hours: "Busiest hours",
  weekdays: "Busiest days",
  insight: (day: string, hour: string) => `Most orders come on ${day}, and the busiest time is around ${hour}.`,
  coupons: "Coupon codes",
  code: "Code",
  uses: "Used",
  discount: "Discount",
  unconverted: (n: number, lang: AdminLang) =>
    plural(lang, n, {
      one: "One order priced in L.L. isn't in these totals because no exchange rate is set.",
      other: "# orders priced in L.L. aren't in these totals because no exchange rate is set.",
    }),
  setRate: "Set the rate",
  profitTitle: "Profit on items",
  profitSub: "What customers paid for items after discounts, minus what they cost you",
  profit: "Profit",
  margin: "Margin",
  marginSub: "of item sales kept as profit",
  costOfItems: "Cost of items sold",
  coverage: (pct: string) => `This counts ${pct}% of your item sales. Items without a cost, and orders placed before their cost was added, aren't in it.`,
  noCosts: "Add what each item costs you, and your profit shows here.",
  addCosts: "Add costs",
  productProfit: (profit: string, margin: string | null) => (margin === null ? `Profit ${profit}` : `Profit ${profit} · ${margin}%`),
  empty: "No sales on these dates yet.",
  emptyHint: "Share your page's link or QR code to start getting orders.",
  shareLink: "Get your QR code",
  loading: "Loading sales…",
  failed: "Couldn't load your sales. Check your connection and try again.",
  badRange: "Choose a start date before the end date, at most a year apart.",
};

const ar: typeof en = {
  period: "الفترة",
  periods: {
    today: "اليوم",
    yesterday: "أمس",
    "7d": "آخر 7 أيام",
    "30d": "آخر 30 يوماً",
    month: "هذا الشهر",
    lastMonth: "الشهر الماضي",
    "90d": "آخر 90 يوماً",
    year: "هذه السنة",
    custom: "اختر التواريخ…",
  },
  from: "من",
  to: "إلى",
  show: "عرض",
  download: "تنزيل الطلبات (CSV)",
  downloading: "جارٍ التحضير…",
  downloadFailed: "تعذّر تنزيل الملف. يُرجى المحاولة مرة أخرى.",
  sales: "المبيعات",
  salesSub: "بعد الخصومات، مع التوصيل",
  average: "متوسط الطلب",
  customers: "الزبائن",
  newCustomers: (n, lang) => plural(lang, n, { one: "زبون جديد", two: "زبونان جديدان", few: "# زبائن جدد", many: "# زبوناً جديداً", other: "# زبون جديد" }),
  vsPrev: "مقارنة بالفترة السابقة",
  noPrev: "لا شيء في الفترة السابقة",
  items: "الكميات المباعة",
  discounts: "الخصومات",
  delivery: "رسوم التوصيل",
  cancelled: "الملغاة",
  paid: "المدفوعة",
  ordersCount: (n, lang) => plural(lang, n, { one: "طلب واحد", two: "طلبان", few: "# طلبات", many: "# طلباً", other: "# طلب" }),
  overTime: "المبيعات مع الوقت",
  byDay: "يوماً بيوم",
  byMonth: "شهراً بشهر",
  best: "الأكثر مبيعاً",
  product: "الصنف",
  sold: "المباع",
  share: "من المبيعات",
  payments: "كيف يدفع الزبائن",
  types: "كيف يطلب الزبائن",
  areas: "أكثر مناطق التوصيل",
  hours: "أكثر الساعات ازدحاماً",
  weekdays: "أكثر الأيام ازدحاماً",
  insight: (day, hour) => `معظم الطلبات تأتي يوم ${day}، وأكثر وقت ازدحاماً حوالي ${hour}.`,
  coupons: "رموز القسائم",
  code: "الرمز",
  uses: "الاستخدام",
  discount: "الخصم",
  unconverted: (n, lang) =>
    plural(lang, n, {
      one: "طلب واحد بالليرة غير محسوب في هذه المجاميع لأن سعر الصرف غير محدد.",
      two: "طلبان بالليرة غير محسوبين في هذه المجاميع لأن سعر الصرف غير محدد.",
      few: "# طلبات بالليرة غير محسوبة في هذه المجاميع لأن سعر الصرف غير محدد.",
      many: "# طلباً بالليرة غير محسوبة في هذه المجاميع لأن سعر الصرف غير محدد.",
      other: "# طلب بالليرة غير محسوب في هذه المجاميع لأن سعر الصرف غير محدد.",
    }),
  setRate: "حدّد السعر",
  profitTitle: "الربح على الأصناف",
  profitSub: "ما دفعه الزبائن ثمناً للأصناف بعد الخصومات، ناقص ما كلّفتك",
  profit: "الربح",
  margin: "هامش الربح",
  marginSub: "من مبيعات الأصناف يبقى ربحاً",
  costOfItems: "تكلفة الأصناف المباعة",
  coverage: (pct) => `يشمل هذا ${ltr(`${pct}%`)} من مبيعات أصنافك. الأصناف التي بلا تكلفة، والطلبات التي سبقت إضافة تكلفتها، غير محسوبة.`,
  noCosts: "أضف ما يكلّفك كل صنف، فيظهر ربحك هنا.",
  addCosts: "أضف التكاليف",
  productProfit: (profit, margin) => (margin === null ? `الربح ${ltr(profit)}` : `الربح ${ltr(profit)} · ${ltr(`${margin}%`)}`),
  empty: "لا مبيعات في هذه التواريخ بعد.",
  emptyHint: "شارك رابط صفحتك أو رمز QR لتبدأ باستقبال الطلبات.",
  shareLink: "احصل على رمز QR",
  loading: "جارٍ تحميل المبيعات…",
  failed: "تعذّر تحميل المبيعات. تحقق من الاتصال وحاول مرة أخرى.",
  badRange: "اختر تاريخ بداية قبل تاريخ النهاية، وبفارق سنة كحد أقصى.",
};

interface SalesResponse {
  /** Costs and profit are only in the owner's report */
  report: SalesReport | TeamSalesReport;
  display: { currency: string; rate: number };
  /** Delivery area ids to their names */
  areaNames?: Record<string, { en: string; ar: string }>;
  today: string;
}

/** Today in Beirut, the day orders are counted under */
const beirutToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date());

function shiftDay(day: string, deltaDays: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function presetRange(preset: Exclude<Preset, "custom">, today: string): { from: string; to: string } {
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday":
      return { from: shiftDay(today, -1), to: shiftDay(today, -1) };
    case "7d":
      return { from: shiftDay(today, -6), to: today };
    case "30d":
      return { from: shiftDay(today, -29), to: today };
    case "90d":
      return { from: shiftDay(today, -89), to: today };
    case "month":
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case "lastMonth": {
      const end = shiftDay(`${today.slice(0, 7)}-01`, -1);
      return { from: `${end.slice(0, 7)}-01`, to: end };
    }
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
  }
}

/** Share of item sales the profit covers (1 = all of them) */
const coverageOf = (totals: SalesTotals) => (totals.itemSales > 0 ? totals.costedSales / totals.itemSales : 0);
/** Below this, profit isn't compared with the previous period: it would mostly show costs being added */
const COMPARABLE = 0.95;

/** Percent change, or null when there's nothing to compare with */
function change(now: number, before: number): number | null {
  if (!before) return null;
  return ((now - before) / before) * 100;
}

function Kpi({ icon: Icon, label, value, sub, delta }: { icon: LucideIcon; label: string; value: string; sub?: string; delta?: number | null }) {
  const t = useCopy({ en, ar });
  const f = useFormat();
  const up = delta != null && delta >= 0;
  return (
    <div className="rounded-panel border border-ui-line bg-ui-surface p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-ui-muted">{label}</p>
        <Icon className="h-5 w-5 text-ui-primary" aria-hidden />
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-ui-heading sm:text-3xl">{value}</p>
      {delta !== undefined && (
        <p className="mt-2 flex flex-wrap items-center gap-1 text-sm">
          {delta == null ? (
            <span className="text-ui-muted">{t.noPrev}</span>
          ) : (
            <>
              {up ? <TrendingUp className="h-4 w-4 text-ui-success rtl:-scale-x-100" aria-hidden /> : <TrendingDown className="h-4 w-4 text-ui-danger rtl:-scale-x-100" aria-hidden />}
              <span dir="ltr" className={`font-semibold ${up ? "text-ui-success" : "text-ui-danger"}`}>
                {up ? "+" : "−"}
                {f.number(Math.abs(delta), { maximumFractionDigits: delta > -10 && delta < 10 ? 1 : 0 })}%
              </span>
              <span className="text-ui-muted">{t.vsPrev}</span>
            </>
          )}
        </p>
      )}
      {sub && <p className="mt-1 text-sm text-ui-muted">{sub}</p>}
    </div>
  );
}

function Panel({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-panel border border-ui-line bg-ui-surface p-4 sm:p-6">
      <h2 className="font-semibold text-ui-heading">
        {title}
        {sub && <span className="ms-2 text-sm font-normal text-ui-muted">{sub}</span>}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Horizontal bars: each row's share of the sales */
function BarList({ rows, label, money }: { rows: Breakdown[]; label: (key: string) => string; money: (usd: number) => string }) {
  const t = useCopy({ en, ar });
  const lang = useAdminLang();
  const total = rows.reduce((sum, row) => sum + row.sales, 0);
  const max = Math.max(...rows.map((row) => row.sales), 0);
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-ui-ink">
              <bdi>{label(row.key)}</bdi>
            </span>
            <span className="shrink-0 tabular-nums text-ui-ink">
              {money(row.sales)} <span className="text-ui-muted">· {t.ordersCount(row.orders, lang)}</span>
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-ui-subtle" aria-hidden>
            <div className="h-full rounded-full bg-ui-primary" style={{ width: `${max > 0 ? Math.max(2, (row.sales / max) * 100) : 0}%` }} />
          </div>
          {total > 0 && <p className="sr-only">{`${Math.round((row.sales / total) * 100)}% ${t.share}`}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Small column chart without a chart library: hours of the day or days of the week */
function Columns({ values, label, tick }: { values: number[]; label: (index: number) => string; tick: (index: number) => boolean }) {
  const lang = useAdminLang();
  const t = useCopy({ en, ar });
  const max = Math.max(...values, 0);
  return (
    <ol className="flex h-36 items-end gap-0.5 sm:gap-1">
      {values.map((value, index) => (
        <li key={index} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <div
            className={`w-full rounded-t ${value === max && max > 0 ? "bg-ui-primary" : "bg-ui-primary opacity-40"}`}
            style={{ height: `${max > 0 ? Math.max(value > 0 ? 4 : 0, (value / max) * 100) : 0}%` }}
            title={`${label(index)}: ${t.ordersCount(value, lang)}`}
            aria-hidden
          />
          <span className="h-4 text-[10px] leading-4 text-ui-muted" aria-hidden>
            {tick(index) ? label(index) : ""}
          </span>
          <span className="sr-only">{`${label(index)}: ${t.ordersCount(value, lang)}`}</span>
        </li>
      ))}
    </ol>
  );
}

function SalesView() {
  const t = useCopy({ en, ar });
  const lang = useAdminLang();
  const f = useFormat();
  const isRtl = lang === "ar";
  const { module } = useModule();
  const { slug, fetchWithAuth } = useCatalogAdmin();
  const nav = adminNavLabels(lang, module);
  const words = getDictionary(lang, module.id) as unknown as Record<string, string>;

  const [preset, setPreset] = useState<Preset>("30d");
  const [today] = useState(beirutToday);
  const [custom, setCustom] = useState(() => presetRange("30d", today));
  const [draft, setDraft] = useState(custom);
  const range = preset === "custom" ? custom : presetRange(preset, today);
  const key = `${range.from}_${range.to}`;

  const [result, setResult] = useState<{ key: string; data?: SalesResponse; error?: string } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchWithAuth(`/api/c/${slug}/admin/sales/?from=${range.from}&to=${range.to}`)
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) setResult({ key, data: await res.json() });
        else setResult({ key, error: res.status === 400 ? t.badRange : t.failed });
      })
      .catch(() => !cancelled && setResult({ key, error: t.failed }));
    return () => {
      cancelled = true;
    };
    // The texts only change with the language, which reloads the dashboard
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchWithAuth, slug, key]);

  const loading = !result || result.key !== key;
  const data = !loading ? result.data : undefined;
  const report = data?.report;

  const money = useMemo(() => {
    const display = data?.display ?? { currency: "USD", rate: 1 };
    return (usd: number) => formatMoney(usd * display.rate, display.currency, lang);
  }, [data, lang]);

  const payLabels: Record<string, string> = lang === "ar" ? { cash: "نقداً", card: "بطاقة", whish: "Whish", omt: "OMT" } : { cash: "Cash", card: "Card", whish: "Whish", omt: "OMT" };
  const hourLabel = (hour: number) => f.date(Date.UTC(2023, 0, 1, hour), { hour: "numeric", hour12: true, timeZone: "UTC" });
  // 1 January 2023 was a Sunday
  const dayLabel = (day: number, long = false) => f.date(Date.UTC(2023, 0, 1 + day, 12), { weekday: long ? "long" : "short", timeZone: "UTC" });
  const pointLabel = (date: string) =>
    report?.step === "month"
      ? f.date(`${date}-15T12:00:00Z`, { month: "short", year: "2-digit", timeZone: "UTC" })
      : f.date(`${date}T12:00:00Z`, { month: "short", day: "numeric", timeZone: "UTC" });

  const download = async () => {
    setDownloading(true);
    setDownloadError(false);
    try {
      const res = await fetchWithAuth(`/api/c/${slug}/admin/sales/?from=${range.from}&to=${range.to}&format=csv&lang=${lang}`);
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `${slug}-sales-${range.from}-to-${range.to}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  };

  const totals = report?.totals;
  const previous = report?.previous;
  // Profit, when the report has it (the owner's)
  const profit = totals && previous && "profit" in totals && "profit" in previous ? { totals, previous } : null;
  const busiestHour = report ? report.hours.indexOf(Math.max(...report.hours)) : -1;
  const busiestDay = report ? report.weekdays.indexOf(Math.max(...report.weekdays)) : -1;

  return (
    <>
      <CatalogAdminHeader title={nav.sales}>
        <select
          value={preset}
          onChange={(e) => setPreset(e.target.value as Preset)}
          aria-label={t.period}
          className="min-h-11 rounded-control border border-ui-input bg-ui-surface px-3 text-ui-ink focus:border-ui-primary focus:outline-none"
        >
          {PRESETS.map((p) => (
            <option key={p} value={p}>
              {t.periods[p]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={download}
          disabled={downloading || !totals || totals.orders + totals.cancelled === 0}
          className="inline-flex min-h-11 items-center gap-2 rounded-control border border-ui-line bg-ui-surface px-4 text-sm font-semibold hover:bg-ui-subtle disabled:opacity-50"
        >
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
          {downloading ? t.downloading : t.download}
        </button>
      </CatalogAdminHeader>

      <CatalogAdminContent>
        <div className="mx-auto max-w-6xl space-y-6">
          {preset === "custom" && (
            <form
              className="flex flex-wrap items-end gap-3 rounded-panel border border-ui-line bg-ui-surface p-4"
              onSubmit={(e) => {
                e.preventDefault();
                setCustom(draft);
              }}
            >
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-ui-muted">{t.from}</span>
                <input
                  type="date"
                  value={draft.from}
                  max={today}
                  onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
                  className="min-h-11 rounded-control border border-ui-input bg-ui-bg px-3 text-ui-ink focus:border-ui-primary focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-ui-muted">{t.to}</span>
                <input
                  type="date"
                  value={draft.to}
                  max={today}
                  onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
                  className="min-h-11 rounded-control border border-ui-input bg-ui-bg px-3 text-ui-ink focus:border-ui-primary focus:outline-none"
                />
              </label>
              <button type="submit" className="min-h-11 rounded-control bg-ui-primary px-5 text-sm font-semibold text-ui-primary-fg hover:opacity-90">
                {t.show}
              </button>
            </form>
          )}

          {downloadError && (
            <p className="rounded-panel border border-ui-line bg-ui-surface p-4 text-sm text-ui-danger" role="alert">
              {t.downloadFailed}
            </p>
          )}

          {loading ? (
            <p className="flex items-center justify-center gap-2 py-16 text-ui-muted" role="status">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
              {t.loading}
            </p>
          ) : !report || !totals || !previous ? (
            <p className="rounded-panel border border-ui-line bg-ui-surface p-6 text-center text-ui-danger" role="alert">
              {result?.error ?? t.failed}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
                <Kpi icon={Banknote} label={t.sales} value={money(totals.sales)} delta={change(totals.sales, previous.sales)} />
                <Kpi icon={ShoppingBag} label={nav.orders} value={f.number(totals.orders)} delta={change(totals.orders, previous.orders)} />
                <Kpi icon={Receipt} label={t.average} value={money(totals.average)} delta={change(totals.average, previous.average)} />
                <Kpi
                  icon={Users}
                  label={t.customers}
                  value={f.number(totals.customers)}
                  delta={change(totals.customers, previous.customers)}
                  sub={totals.newCustomers > 0 ? t.newCustomers(totals.newCustomers, lang) : undefined}
                />
              </div>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-panel border border-ui-line bg-ui-surface p-4 text-sm sm:grid-cols-3 lg:grid-cols-5">
                {[
                  [t.items, f.number(totals.items)],
                  [t.discounts, money(totals.discounts)],
                  [t.delivery, money(totals.delivery)],
                  [t.paid, `${f.number(totals.paid)} · ${money(totals.paidSales)}`],
                  [t.cancelled, `${f.number(totals.cancelled)} · ${money(totals.cancelledSales)}`],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-ui-muted">{label}</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-ui-ink">{value}</dd>
                  </div>
                ))}
              </dl>

              {module.itemFields.cost && profit && totals.orders > 0 && (
                profit.totals.costedSales > 0 ? (
                  <section aria-labelledby="profit-title" className="space-y-3">
                    <h2 id="profit-title" className="font-semibold text-ui-heading">
                      {t.profitTitle}
                      <span className="ms-2 text-sm font-normal text-ui-muted">{t.profitSub}</span>
                    </h2>
                    <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
                      <Kpi
                        icon={Coins}
                        label={t.profit}
                        value={money(profit.totals.profit)}
                        delta={
                          coverageOf(profit.totals) >= COMPARABLE && coverageOf(profit.previous) >= COMPARABLE
                            ? change(profit.totals.profit, profit.previous.profit)
                            : undefined
                        }
                      />
                      <Kpi
                        icon={Percent}
                        label={t.margin}
                        value={ltr(`${f.number((profit.totals.profit / profit.totals.costedSales) * 100, { maximumFractionDigits: 0 })}%`)}
                        sub={t.marginSub}
                      />
                      <div className="col-span-2 lg:col-span-1">
                        <Kpi icon={Package} label={t.costOfItems} value={money(profit.totals.cost)} />
                      </div>
                    </div>
                    {coverageOf(profit.totals) < 0.995 && (
                      <p className="text-sm text-ui-muted" role="note">
                        {/* Rounded down (never "100%" while some is missing), but never "0%" when some is counted */}
                        {t.coverage(f.number(Math.max(1, Math.floor(coverageOf(profit.totals) * 100))))}{" "}
                        <Link href={`/c/${slug}/admin/items`} className="font-semibold text-ui-primary underline">
                          {t.addCosts}
                        </Link>
                      </p>
                    )}
                  </section>
                ) : (
                  <p className="rounded-panel border border-dashed border-ui-line bg-ui-surface p-4 text-sm text-ui-ink">
                    <Coins className="me-2 inline h-4 w-4 text-ui-primary" aria-hidden />
                    {t.noCosts}{" "}
                    <Link href={`/c/${slug}/admin/items`} className="font-semibold text-ui-primary underline">
                      {t.addCosts}
                    </Link>
                  </p>
                )
              )}

              {report.unconverted > 0 && (
                <p className="rounded-panel border border-ui-line bg-ui-surface p-4 text-sm text-ui-ink" role="note">
                  {t.unconverted(report.unconverted, lang)}{" "}
                  <Link href={`/c/${slug}/admin/settings/?tab=pricing`} className="font-semibold text-ui-primary underline">
                    {t.setRate}
                  </Link>
                </p>
              )}

              {totals.orders === 0 ? (
                <div className="rounded-panel border border-dashed border-ui-line bg-ui-surface p-10 text-center">
                  <ShoppingBag className="mx-auto h-10 w-10 text-ui-line" aria-hidden />
                  <p className="mt-3 font-medium text-ui-ink">{t.empty}</p>
                  <p className="mt-1 text-sm text-ui-muted">{t.emptyHint}</p>
                  <Link href={`/c/${slug}/admin/qr`} className="mt-4 inline-flex min-h-11 items-center rounded-control border border-ui-line px-4 text-sm font-semibold hover:bg-ui-subtle">
                    {t.shareLink}
                  </Link>
                </div>
              ) : (
                <>
                  {report.series.length > 1 && (
                    <Panel title={t.overTime} sub={report.step === "month" ? t.byMonth : t.byDay}>
                      {/* Drawn left to right inside an LTR box and mirrored by hand in Arabic, like Analytics */}
                      <div className="h-64 sm:h-72" dir="ltr">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={report.series.map((point) => ({ ...point, label: pointLabel(point.date) }))} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                            <defs>
                              <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--ui-line)" />
                            <XAxis dataKey="label" stroke="#64748b" tickLine={false} fontSize={12} reversed={isRtl} minTickGap={16} />
                            <YAxis
                              stroke="#64748b"
                              fontSize={12}
                              tickLine={false}
                              axisLine={false}
                              orientation={isRtl ? "right" : "left"}
                              width={64}
                              tickFormatter={(v: number) => money(v).replace(/\.\d+/, "")}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "var(--ui-surface)",
                                border: "1px solid var(--ui-line)",
                                borderRadius: "10px",
                                color: "var(--ui-ink)",
                                direction: isRtl ? "rtl" : "ltr",
                                textAlign: isRtl ? "right" : "left",
                              }}
                              formatter={(value: unknown, _name: unknown, item: { payload?: { orders?: number } }) => [
                                `${money(Number(value))} · ${t.ordersCount(item.payload?.orders ?? 0, lang)}`,
                                t.sales,
                              ]}
                            />
                            <Area type="monotone" dataKey="sales" name={t.sales} stroke="var(--color-primary)" strokeWidth={2} fill="url(#salesFill)" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </Panel>
                  )}

                  <div className="grid gap-6 lg:grid-cols-2">
                    <Panel title={t.best}>
                      <ol className="divide-y divide-ui-line">
                        {report.products.map((product, index) => (
                          <li key={product.id} className="flex items-center gap-3 py-2.5 text-sm">
                            <span className="w-5 shrink-0 text-center font-semibold tabular-nums text-ui-muted">{f.number(index + 1)}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium text-ui-ink">
                                <bdi>{(lang === "ar" ? product.name_ar || product.name_en : product.name_en || product.name_ar) || "—"}</bdi>
                              </span>
                              {module.itemFields.cost && "profit" in product && product.profit != null && (
                                <span className={`block text-xs tabular-nums ${product.profit < 0 ? "text-ui-danger" : "text-ui-muted"}`}>
                                  {t.productProfit(money(product.profit), product.margin == null ? null : f.number(product.margin, { maximumFractionDigits: 0 }))}
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 tabular-nums text-ui-muted">
                              {t.sold} {f.number(product.quantity)}
                            </span>
                            <span className="w-24 shrink-0 text-end font-semibold tabular-nums text-ui-ink">{money(product.sales)}</span>
                          </li>
                        ))}
                      </ol>
                    </Panel>

                    <div className="space-y-6">
                      {report.payments.length > 0 && (
                        <Panel title={t.payments}>
                          <BarList rows={report.payments} label={(key) => payLabels[key] ?? key} money={money} />
                        </Panel>
                      )}
                      {report.types.length > 1 && (
                        <Panel title={t.types}>
                          <BarList rows={report.types} label={(key) => words[key] ?? key} money={money} />
                        </Panel>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <Panel title={t.hours}>
                      <Columns values={report.hours} label={hourLabel} tick={(hour) => hour % 6 === 0} />
                    </Panel>
                    <Panel title={t.weekdays}>
                      <Columns values={report.weekdays} label={(day) => dayLabel(day)} tick={() => true} />
                    </Panel>
                  </div>
                  {busiestHour >= 0 && totals.orders >= 5 && (
                    <p className="text-sm text-ui-muted">{t.insight(dayLabel(busiestDay, true), hourLabel(busiestHour))}</p>
                  )}

                  {(report.areas.length > 0 || report.coupons.length > 0) && (
                    <div className="grid gap-6 lg:grid-cols-2">
                      {report.areas.length > 0 && (
                        <Panel title={t.areas}>
                          <BarList rows={report.areas} label={(key) => data?.areaNames?.[key]?.[lang] ?? key} money={money} />
                        </Panel>
                      )}
                      {report.coupons.length > 0 && (
                        <Panel title={t.coupons}>
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b border-ui-line text-ui-muted">
                                <th className="py-2 text-start font-medium">{t.code}</th>
                                <th className="py-2 text-end font-medium">{t.uses}</th>
                                <th className="py-2 text-end font-medium">{t.discount}</th>
                                <th className="py-2 text-end font-medium">{t.sales}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {report.coupons.map((coupon) => (
                                <tr key={coupon.key} className="border-b border-ui-line last:border-0">
                                  <td className="py-2 font-mono font-semibold text-ui-ink" dir="ltr" style={{ textAlign: isRtl ? "right" : "left" }}>
                                    {coupon.key}
                                  </td>
                                  <td className="py-2 text-end tabular-nums">{f.number(coupon.orders)}</td>
                                  <td className="py-2 text-end tabular-nums">{money(coupon.discount)}</td>
                                  <td className="py-2 text-end tabular-nums">{money(coupon.sales)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </Panel>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </CatalogAdminContent>
    </>
  );
}

export default function SalesPage() {
  return (
    <CatalogAdminShell>
      <SalesView />
    </CatalogAdminShell>
  );
}
