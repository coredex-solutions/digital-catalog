"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import Link from "next/link";
import { Bell, BellOff, CalendarClock, CalendarRange, Check, Download, Search, ChefHat, FileText, MapPin, MessageCircle, Phone, Printer, Users, Wallet, X, Inbox, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import { CatalogAdminShell, useCatalogAdmin } from "../_components/CatalogAdminShell";
import { CatalogAdminContent, CatalogAdminHeader } from "../_components/CatalogAdminSidebar";
import { adminNavLabels } from "../_components/adminNav";
import { useAdminLang, useCopy, useFormat, plural, type AdminLang } from "../_lib/i18n";
import { useModule } from "../_lib/module";
import { getDictionary } from "../../_lib/i18n";
import { buildCustomerUpdate, buildReminder, whatsappLink } from "../../_lib/whatsapp";
import { formatPrice, formatTotal, getPriceConfig } from "@/lib/catalog/price";
import { variantName } from "@/lib/catalog/dish-info";
import { feeLine } from "@/lib/orders/delivery";
import { discountLine } from "@/lib/orders/coupons";
import { isTransfer } from "@/lib/orders/payment";
import { nightsBetween } from "@/lib/orders/stays";
import { beirutNow, parseBookingConfig } from "@/lib/orders/slots";
import type { SavedOrder, OrderStatus } from "@/lib/orders/store";

type Tab = "new" | "active" | "done";
type KindFilter = "all" | "order" | "booking";

const en = {
  tabs: { new: "New", active: "In progress", done: "Done" } as Record<Tab, string>,
  filters: { all: "All", order: "Orders", booking: "Table bookings" } as Record<KindFilter, string>,
  filterLabel: "Show",
  status: {
    new: "New",
    confirmed: "Confirmed",
    ready: "Ready",
    completed: "Done",
    cancelled: "Cancelled",
  } as Record<OrderStatus, string>,
  kind: { order: "Order", booking: "Table booking", request: "Request" },
  stayKind: "Stay",
  checkIn: "Check-in",
  checkOut: "Check-out",
  nights: (n: number, lang: AdminLang) => plural(lang, n, { one: "1 night", other: "# nights" }),
  confirm: "Confirm",
  ready: "Mark ready",
  complete: "Mark done",
  cancel: "Cancel",
  cancelAsk: "Cancel this one?",
  cancelYes: "Yes, cancel",
  keep: "Keep",
  call: "Call",
  whatsapp: "WhatsApp",
  table: "Table",
  guests: (n: number, lang: AdminLang) => plural(lang, n, { one: "1 guest", other: "# guests" }),
  when: "For",
  withStaff: "with",
  note: "Note",
  total: "Total",
  emptyNew: "No new orders. New ones appear here by themselves.",
  emptyActive: "Nothing in progress.",
  emptyDone: "Finished and cancelled orders will be listed here.",
  loadMore: "Show older",
  loading: "Loading…",
  refresh: "Refresh",
  failed: "Couldn't load orders. Check your connection.",
  stockBack: "Stock is given back when you cancel.",
  reopen: "Reopen",
  undo: "Undo",
  waitingForDay: (n: number) => (n === 1 ? "1 person is waiting for this day." : `${n} people are waiting for this day.`),
  seeWaitlist: "See the waiting list",
  moved: (number: number, status: string) => `#${number} is now: ${status}`,
  undone: (number: number) => `#${number} is back as it was`,
  changeFailed: "Couldn't change the order. Check your connection.",
  alertsOff: "Alerts off",
  alertsOn: "Alerts on",
  alertsHint: "Get told about new orders on this device: a notification, and a sound while this page is open",
  alertsPush: "Alerts are on. This device gets a notification for every new order, even when the dashboard is closed.",
  alertsPushStock: "Alerts are on. This device gets a notification for every new order, and when a product is running low or sold out, even when the dashboard is closed.",
  alertsHomeScreen: "Sound is on while this page is open. For notifications when it's closed, add this page to your Home Screen (Share, then Add to Home Screen), open it from there and turn alerts on.",
  alertsEnabled: "Alerts are on. Keep this page open to hear new orders.",
  alertsNoNotify: "Sound is on. Notifications are blocked in this browser, so keep this tab in view.",
  alertsDisabled: "Alerts are off on this device.",
  alertsWorking: "Turning on alerts for this device…",
  alertsPushFailed: "Sound is on while this page is open, but notifications couldn't be set up. Check your connection, then turn alerts off and on again.",
  delivery: "Delivery",
  free: "Free",
  payment: "Payment",
  payMethods: { cash: "Cash", card: "Card", whish: "Whish", omt: "OMT" } as Record<string, string>,
  paid: "Paid",
  notPaid: "Not paid",
  markPaid: "Mark paid",
  markUnpaid: "Mark not paid",
  paidDone: (number: number) => `#${number} marked paid`,
  unpaidDone: (number: number) => `#${number} marked not paid`,
  unpaidOnly: "Unpaid only",
  emptyUnpaid: "No unpaid orders.",
  upcoming: "Upcoming bookings",
  emptyUpcoming: "No bookings coming up.",
  sendReminder: "Send reminder",
  deposit: "Deposit",
  discount: "Discount",
  rewardDue: (reward: string) => `Loyalty reward due: ${reward}`,
  print: "Print",
  invoice: "Invoice",
  payAtTable: "Pays at the table",
  tellCustomer: "Tell the customer",
  search: "Search by name, phone or order number",
  dates: "Dates",
  from: "From",
  to: "To",
  clearSearch: "Clear search",
  found: (n: number, lang: AdminLang) => plural(lang, n, { one: "1 order found", other: "# orders found" }),
  foundMore: (n: number) => `More than ${n} orders found, newest first`,
  allStatuses: "Every status",
  noMatch: "No orders match. Check the spelling or the dates.",
  download: "Download (CSV)",
  downloading: "Preparing…",
  downloadFailed: "Couldn't download the file. Please try again.",
};
const ar: typeof en = {
  tabs: { new: "جديدة", active: "قيد التنفيذ", done: "منتهية" },
  filters: { all: "الكل", order: "الطلبات", booking: "حجوزات الطاولات" },
  filterLabel: "عرض",
  status: { new: "جديد", confirmed: "مؤكَّد", ready: "جاهز", completed: "منتهٍ", cancelled: "ملغى" },
  kind: { order: "طلب", booking: "حجز طاولة", request: "طلب موعد" },
  stayKind: "إقامة",
  checkIn: "الوصول",
  checkOut: "المغادرة",
  nights: (n, lang) => plural(lang, n, { one: "ليلة واحدة", two: "ليلتان", few: "# ليالٍ", many: "# ليلة", other: "# ليلة" }),
  confirm: "تأكيد",
  ready: "جاهز",
  complete: "تم",
  cancel: "إلغاء",
  cancelAsk: "إلغاء هذا الطلب؟",
  cancelYes: "نعم، ألغِه",
  keep: "إبقاء",
  call: "اتصال",
  whatsapp: "واتساب",
  table: "الطاولة",
  guests: (n, lang) => plural(lang, n, { one: "شخص واحد", two: "شخصان", few: "# أشخاص", many: "# شخصاً", other: "# شخص" }),
  when: "الموعد",
  withStaff: "مع",
  note: "ملاحظة",
  total: "المجموع",
  emptyNew: "لا طلبات جديدة. تظهر الطلبات الجديدة هنا تلقائياً.",
  emptyActive: "لا شيء قيد التنفيذ.",
  emptyDone: "ستظهر هنا الطلبات المنتهية والملغاة.",
  loadMore: "عرض الأقدم",
  loading: "جارٍ التحميل…",
  refresh: "تحديث",
  failed: "تعذّر تحميل الطلبات. تحقق من الاتصال.",
  stockBack: "تُعاد الكمية إلى المخزون عند الإلغاء.",
  reopen: "إعادة فتح",
  undo: "تراجع",
  waitingForDay: (n) => (n === 1 ? "شخص واحد ينتظر هذا اليوم." : n === 2 ? "شخصان ينتظران هذا اليوم." : n <= 10 ? `${n} أشخاص ينتظرون هذا اليوم.` : `${n} شخصاً ينتظرون هذا اليوم.`),
  seeWaitlist: "عرض قائمة الانتظار",
  moved: (number, status) => `الطلب #${number} أصبح: ${status}`,
  undone: (number) => `أُعيد الطلب #${number} كما كان`,
  changeFailed: "تعذّر تغيير الطلب. تحقق من الاتصال.",
  alertsOff: "التنبيهات متوقفة",
  alertsOn: "التنبيهات مفعّلة",
  alertsHint: "أعلِمني بالطلبات الجديدة على هذا الجهاز: إشعار، وصوت عندما تكون هذه الصفحة مفتوحة",
  alertsPush: "التنبيهات مفعّلة. يصل إلى هذا الجهاز إشعار مع كل طلب جديد، حتى عندما تكون لوحة التحكم مغلقة.",
  alertsPushStock: "التنبيهات مفعّلة. يصل إلى هذا الجهاز إشعار مع كل طلب جديد، وعندما يقترب منتج من النفاد أو ينفد، حتى عندما تكون لوحة التحكم مغلقة.",
  alertsHomeScreen: "الصوت مفعّل عندما تكون هذه الصفحة مفتوحة. لتصلك الإشعارات وهي مغلقة، أضف هذه الصفحة إلى الشاشة الرئيسية (مشاركة، ثم إضافة إلى الشاشة الرئيسية)، وافتحها من هناك وفعّل التنبيهات.",
  alertsEnabled: "التنبيهات مفعّلة. أبقِ هذه الصفحة مفتوحة لتسمع الطلبات الجديدة.",
  alertsNoNotify: "الصوت مفعّل. الإشعارات محظورة في هذا المتصفح، لذا أبقِ هذه الصفحة ظاهرة.",
  alertsDisabled: "التنبيهات متوقفة على هذا الجهاز.",
  alertsWorking: "جارٍ تفعيل التنبيهات على هذا الجهاز…",
  alertsPushFailed: "الصوت مفعّل عندما تكون هذه الصفحة مفتوحة، لكن تعذّر تفعيل الإشعارات. تحقق من الاتصال، ثم أوقف التنبيهات وفعّلها من جديد.",
  delivery: "التوصيل",
  free: "مجاني",
  payment: "الدفع",
  payMethods: { cash: "نقداً", card: "بطاقة", whish: "Whish", omt: "OMT" },
  paid: "مدفوع",
  notPaid: "غير مدفوع",
  markPaid: "تم الدفع",
  markUnpaid: "لم يُدفع",
  paidDone: (number) => `الطلب #${number} مدفوع`,
  unpaidDone: (number) => `الطلب #${number} غير مدفوع`,
  unpaidOnly: "غير المدفوعة فقط",
  emptyUnpaid: "لا طلبات غير مدفوعة.",
  upcoming: "الحجوزات القادمة",
  emptyUpcoming: "لا حجوزات قادمة.",
  sendReminder: "أرسل تذكيراً",
  deposit: "العربون",
  discount: "الخصم",
  rewardDue: (reward) => `مكافأة الولاء مستحقة: ${reward}`,
  print: "طباعة",
  invoice: "الفاتورة",
  payAtTable: "الدفع على الطاولة",
  tellCustomer: "أخبر الزبون",
  search: "ابحث بالاسم أو الهاتف أو رقم الطلب",
  dates: "التواريخ",
  from: "من",
  to: "إلى",
  clearSearch: "مسح البحث",
  found: (n, lang) => plural(lang, n, { one: "وُجد طلب واحد", two: "وُجد طلبان", few: "وُجدت # طلبات", many: "وُجد # طلباً", other: "وُجد # طلب" }),
  foundMore: (n) => `وُجد أكثر من ${n} ${n % 100 === 0 ? "طلب" : "طلباً"}، الأحدث أولاً`,
  allStatuses: "كل الحالات",
  noMatch: "لا طلبات مطابقة. تحقق من الكتابة أو التواريخ.",
  download: "تنزيل (CSV)",
  downloading: "جارٍ التحضير…",
  downloadFailed: "تعذّر تنزيل الملف. يُرجى المحاولة مرة أخرى.",
};

const isDay = (value: string | null) => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** How long the Undo bar stays after a change */
const UNDO_MS = 8000;

/** SQLite datetime('now') is UTC without a zone */
const utc = (value: string) => (value.includes("T") ? value : `${value.replace(" ", "T")}Z`);

function statusClass(status: OrderStatus) {
  switch (status) {
    case "new":
      return "bg-ui-primary text-ui-primary-fg";
    case "confirmed":
      return "bg-ui-subtle text-ui-heading";
    case "ready":
      return "bg-ui-accent text-ui-accent-fg";
    case "completed":
      return "bg-ui-bg text-ui-success border border-ui-line";
    default:
      return "bg-ui-bg text-ui-muted border border-ui-line";
  }
}

function OrderCard({
  order,
  onStatus,
  onPaid,
  busy,
  printHref,
  reminder,
  depositOn,
  reward,
}: {
  order: SavedOrder;
  onStatus: (status: OrderStatus) => void;
  onPaid: (paid: boolean) => void;
  /** WhatsApp reminder for a booking today or tomorrow */
  reminder: string | null;
  /** The business asks a deposit for bookings, so they can be marked paid */
  depositOn: boolean;
  /** Loyalty reward this order earns (the customer's Nth order), in the owner's language */
  reward: string | null;
  busy: boolean;
  printHref: string;
}) {
  const t = useCopy({ en, ar });
  const lang = useAdminLang();
  const f = useFormat();
  const { module } = useModule();
  const words = getDictionary(lang, module.id);
  const [askCancel, setAskCancel] = useState(false);

  const config = order.price_config ?? getPriceConfig(null);
  const total = order.lines.length > 0 ? formatTotal([...order.lines, ...feeLine(order.delivery_fee, order.delivery_currency), ...discountLine(order.discount, order.discount_currency)], config, lang) : null;
  const paid = Boolean(order.paid_at);
  const typeLabel = order.order_type && !order.check_out ? (words as unknown as Record<string, string>)[order.order_type] : null;
  const stayDay = (date: string) => f.date(`${date}T12:00:00Z`, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const holdsStock = order.lines.some((line) => line.reserved > 0);
  const canReady = order.kind === "order";

  return (
    <article className="rounded-panel border border-ui-line bg-ui-surface p-4 sm:p-5" aria-label={`#${order.number}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-lg font-semibold text-ui-heading">
            #{order.number} · <span className="text-base">{order.check_out ? t.stayKind : t.kind[order.kind]}</span>
            {typeLabel && <span className="text-base font-medium text-ui-muted"> · {typeLabel}</span>}
          </p>
          <p className="text-sm text-ui-muted">{f.dateTime(utc(order.created_at))}</p>
        </div>
        <div className="flex items-center gap-2">
          {order.lines.length > 0 && (
            <Link
              href={printHref}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-control border border-ui-line px-3 text-sm font-medium hover:bg-ui-subtle"
            >
              <Printer className="h-4 w-4" aria-hidden />
              {t.print}
            </Link>
          )}
          {order.lines.length > 0 && (order.invoice_number != null || order.status !== "cancelled") && (
            <Link
              href={printHref.replace(/print\/$/, "invoice/")}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-control border border-ui-line px-3 text-sm font-medium hover:bg-ui-subtle"
            >
              <FileText className="h-4 w-4" aria-hidden />
              {t.invoice}
            </Link>
          )}
          <span className={clsx("rounded-full px-2.5 py-1 text-xs font-semibold", statusClass(order.status))}>{t.status[order.status]}</span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="font-semibold text-ui-ink">{order.customer_name}</p>
        <span dir="ltr" className="text-sm text-ui-muted">{order.customer_phone}</span>
        <div className="flex gap-2">
          <a href={`tel:${order.customer_phone}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-control border border-ui-line px-3 text-sm font-medium hover:bg-ui-subtle">
            <Phone className="h-4 w-4" aria-hidden />
            {t.call}
          </a>
          <a
            href={whatsappLink(order.customer_phone)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-control border border-ui-line px-3 text-sm font-medium hover:bg-ui-subtle"
          >
            <MessageCircle className="h-4 w-4" aria-hidden />
            {t.whatsapp}
          </a>
        </div>
      </div>

      <ul className="mt-3 space-y-1 text-sm">
        {order.table_label && (
          <li className="flex items-center gap-2">
            <ChefHat className="h-4 w-4 text-ui-muted" aria-hidden />
            {t.table}: <strong>{order.table_label}</strong>
          </li>
        )}
        {order.address && (
          <li className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ui-muted" aria-hidden />
            <span>
              {order.address}
              {order.area ? `${lang === "ar" ? "، " : ", "}${order.area}` : ""}
            </span>
          </li>
        )}
        {order.requested_for && order.check_out && (
          <li className="flex items-start gap-2">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-ui-muted" aria-hidden />
            <span>
              {t.checkIn}: <strong>{stayDay(order.requested_for.slice(0, 10))}</strong> · {t.checkOut}: <strong>{stayDay(order.check_out)}</strong>
              <span className="text-ui-muted"> · {t.nights(nightsBetween(order.requested_for.slice(0, 10), order.check_out), lang)}</span>
            </span>
          </li>
        )}
        {order.requested_for && !order.check_out && (
          <li className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-ui-muted" aria-hidden />
            {t.when}: <strong dir="ltr">{order.requested_for}</strong>
            {order.staff_name && (
              <>
                {" · "}
                {t.withStaff} <strong>{order.staff_name}</strong>
              </>
            )}
          </li>
        )}
        {order.party_size != null && (
          <li className="flex items-center gap-2">
            <Users className="h-4 w-4 text-ui-muted" aria-hidden />
            {t.guests(order.party_size, lang)}
          </li>
        )}
      </ul>

      {order.lines.length > 0 && (
        <div className="mt-3 rounded-control bg-ui-bg p-3">
          <ul className="space-y-2 text-sm">
            {order.lines.map((line, index) => (
              <li key={index}>
                <div className="flex justify-between gap-3">
                  <span>
                    <strong className="tabular-nums">{line.quantity} ×</strong>{" "}
                    {(lang === "ar" ? line.name_ar || line.name_en : line.name_en || line.name_ar) || "—"}
                    {line.variant_id && ` (${variantName({ name_en: line.variant_en ?? "", name_ar: line.variant_ar ?? "" }, lang)})`}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatPrice(line.price * line.quantity, line.currency, config, lang).primary}</span>
                </div>
                {line.note && <p className="text-ui-muted">{t.note}: {line.note}</p>}
              </li>
            ))}
            {order.discount != null && order.discount > 0 && (
              <li className="flex justify-between gap-3 text-ui-muted">
                <span>
                  {t.discount}
                  {order.coupon_code && <bdi> ({order.coupon_code})</bdi>}
                </span>
                <span className="shrink-0 tabular-nums">−{formatPrice(order.discount, order.discount_currency, config, lang).primary}</span>
              </li>
            )}
            {order.order_type === "delivery" && order.delivery_fee != null && (
              <li className="flex justify-between gap-3 text-ui-muted">
                <span>{t.delivery}</span>
                <span className="shrink-0 tabular-nums">
                  {order.delivery_fee > 0 ? formatPrice(order.delivery_fee, order.delivery_currency, config, lang).primary : t.free}
                </span>
              </li>
            )}
          </ul>
          {total && (
            <p className="mt-2 flex justify-between border-t border-ui-line pt-2 font-semibold">
              <span>{t.total}</span>
              {/* Separate flex items, so Arabic text direction can't run the two numbers together */}
              <span className="inline-flex flex-wrap items-baseline justify-end gap-x-2 tabular-nums">
                <span>{total.primary}</span>
                {total.secondary && <span className="font-normal text-ui-muted">{total.secondary}</span>}
              </span>
            </p>
          )}
        </div>
      )}

      {reward && (
        <p className="mt-3 rounded-control bg-ui-accent px-3 py-2 text-sm font-semibold text-ui-accent-fg">{t.rewardDue(reward)}</p>
      )}

      {reminder && order.status !== "cancelled" && order.status !== "completed" && (
        <a
          href={reminder}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-control border border-ui-line px-3 text-sm font-medium hover:bg-ui-subtle"
        >
          <Bell className="h-4 w-4" aria-hidden />
          {t.sendReminder}
        </a>
      )}

      {(order.payment_method || order.order_type === "dine_in" || (depositOn && order.kind !== "order")) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <Wallet className="h-4 w-4 text-ui-muted" aria-hidden />
          <span>
            {order.payment_method ? (
              <>
                {t.payment}: <strong>{t.payMethods[order.payment_method] ?? order.payment_method}</strong>
              </>
            ) : order.order_type === "dine_in" ? (
              <strong>{t.payAtTable}</strong>
            ) : (
              <strong>{t.deposit}</strong>
            )}
          </span>
          <span
            className={clsx(
              "rounded-full px-2.5 py-0.5 text-xs font-semibold",
              paid ? "bg-ui-bg text-ui-success border border-ui-line" : isTransfer(order.payment_method) ? "bg-ui-accent text-ui-accent-fg" : "bg-ui-bg text-ui-muted border border-ui-line"
            )}
          >
            {paid ? t.paid : t.notPaid}
          </span>
          {order.status !== "cancelled" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onPaid(!paid)}
              className="inline-flex min-h-9 items-center rounded-control border border-ui-line px-3 text-sm font-medium hover:bg-ui-subtle disabled:opacity-60"
            >
              {paid ? t.markUnpaid : t.markPaid}
            </button>
          )}
        </div>
      )}

      {order.note && (
        <p className="mt-3 rounded-control border border-ui-line px-3 py-2 text-sm">
          <strong>{t.note}:</strong> {order.note}
        </p>
      )}

      {(order.status === "completed" || order.status === "cancelled") && (
        <div className="mt-4">
          <button
            type="button"
            disabled={busy}
            // A cancelled order goes back to New (taking its stock again); a done one to Confirmed
            onClick={() => onStatus(order.status === "cancelled" ? "new" : "confirmed")}
            className="inline-flex min-h-11 items-center gap-2 rounded-control border border-ui-line px-4 text-sm font-semibold hover:bg-ui-subtle disabled:opacity-60"
          >
            <RotateCcw className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
            {t.reopen}
          </button>
        </div>
      )}

      {order.status !== "completed" && order.status !== "cancelled" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {askCancel ? (
            <>
              <span className="text-sm font-semibold">{t.cancelAsk}</span>
              {holdsStock && <span className="w-full text-xs text-ui-muted sm:w-auto">{t.stockBack}</span>}
              <button
                type="button"
                disabled={busy}
                onClick={() => onStatus("cancelled")}
                className="min-h-11 rounded-control bg-ui-danger px-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                {t.cancelYes}
              </button>
              <button type="button" onClick={() => setAskCancel(false)} className="min-h-11 rounded-control border border-ui-line px-4 text-sm font-semibold">
                {t.keep}
              </button>
            </>
          ) : (
            <>
              {order.status === "new" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onStatus("confirmed")}
                  className="inline-flex min-h-11 items-center gap-2 rounded-control bg-ui-primary px-4 text-sm font-semibold text-ui-primary-fg hover:bg-ui-primary-hover disabled:opacity-60"
                >
                  <Check className="h-4 w-4" aria-hidden />
                  {t.confirm}
                </button>
              )}
              {canReady && order.status === "confirmed" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onStatus("ready")}
                  className="min-h-11 rounded-control bg-ui-primary px-4 text-sm font-semibold text-ui-primary-fg hover:bg-ui-primary-hover disabled:opacity-60"
                >
                  {t.ready}
                </button>
              )}
              {order.status !== "new" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onStatus("completed")}
                  className={clsx(
                    "min-h-11 rounded-control px-4 text-sm font-semibold disabled:opacity-60",
                    order.status === "ready" || !canReady ? "bg-ui-primary text-ui-primary-fg hover:bg-ui-primary-hover" : "border border-ui-line"
                  )}
                >
                  {t.complete}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => setAskCancel(true)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-3 text-sm font-semibold text-ui-danger hover:bg-ui-subtle disabled:opacity-60"
              >
                <X className="h-4 w-4" aria-hidden />
                {t.cancel}
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}

function OrdersView() {
  const t = useCopy({ en, ar });
  const lang = useAdminLang();
  const { slug, catalog, fetchWithAuth, refreshNewOrders, newOrders, alertsOn, setAlertsOn } = useCatalogAdmin();
  const { module, has } = useModule();
  // Links from other pages open a tab, a filter or a search: ?tab=active, ?unpaid=1, ?upcoming=1,
  // ?q=<phone>&from=&to= (the shell only shows this page in the browser, so reading the address here is safe)
  const [asked] = useState(() => new URLSearchParams(window.location.search));
  const [tab, setTab] = useState<Tab>(() => {
    const wanted = asked.get("tab");
    return wanted === "active" || wanted === "done" ? wanted : "new";
  });
  const [kind, setKind] = useState<KindFilter>("all");
  const [unpaid, setUnpaid] = useState(() => asked.get("unpaid") === "1");
  const [upcoming, setUpcoming] = useState(() => asked.get("upcoming") === "1");
  // Search: what is typed, and what is searched once typing pauses; the days are Beirut days
  const [query, setQuery] = useState(() => asked.get("q") ?? "");
  const [q, setQ] = useState(() => query.trim());
  useEffect(() => {
    const timer = setTimeout(() => setQ(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const [from, setFrom] = useState(() => (isDay(asked.get("from")) ? String(asked.get("from")) : ""));
  const [to, setTo] = useState(() => (isDay(asked.get("to")) ? String(asked.get("to")) : ""));
  const [showDates, setShowDates] = useState(() => Boolean(from || to));
  const finding = Boolean(q || from || to);
  const [downloading, setDownloading] = useState(false);
  const usesBookings = module.tableBooking || module.schedule === "required";
  // Whether bookings carry a deposit (to mark it paid); from Settings
  const [depositOn, setDepositOn] = useState(false);
  useEffect(() => {
    if (!usesBookings) return;
    fetchWithAuth(`/api/c/${slug}/admin/settings/`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const booking = parseBookingConfig(data?.ordering?.booking_config);
        setDepositOn(booking.enabled && booking.deposit !== null);
      })
      .catch(() => {});
  }, [fetchWithAuth, slug, usesBookings]);
  const [orders, setOrders] = useState<SavedOrder[]>([]);
  const [counts, setCounts] = useState({ new: 0, active: 0 });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [rewards, setRewards] = useState<{ reward_en: string; reward_ar: string; due: string[] } | null>(null);
  // The business's review link (Settings → Marketing), added to the message when an order is done
  const [reviewUrl, setReviewUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    text: string;
    undo?: { order: SavedOrder; from: OrderStatus };
    /** WhatsApp link with a ready message telling the customer about the change */
    tell?: string;
    /** A cancelled appointment: people waiting for that day (see the calendar) */
    waiting?: { date: string; count: number };
    busy?: boolean;
  } | null>(null);
  const request = useRef(0);

  // The bar hides by itself after a few seconds
  useEffect(() => {
    // A message for work in progress stays until the result replaces it
    if (!notice || notice.busy) return;
    // Longer messages stay long enough to read
    // With "Tell the customer" it stays longer, so there's time to decide
    const timer = setTimeout(() => setNotice(null), notice.tell ? UNDO_MS * 2 : notice.undo ? UNDO_MS : Math.max(UNDO_MS, notice.text.length * 75));
    return () => clearTimeout(timer);
  }, [notice]);

  const load = useCallback(
    async (options: { before?: string; quiet?: boolean } = {}) => {
      const id = ++request.current;
      if (!options.quiet) setLoading(true);
      const params = new URLSearchParams({ tab });
      if (kind !== "all") params.set("kind", kind);
      if (unpaid) params.set("unpaid", "1");
      if (upcoming) params.set("upcoming", "1");
      if (q) params.set("q", q);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (options.before) params.set("before", options.before);
      try {
        const res = await fetchWithAuth(`/api/c/${slug}/admin/orders/?${params}`);
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (id !== request.current) return;
        setOrders((prev) => (options.before ? [...prev, ...data.orders] : data.orders));
        setCounts(data.counts);
        setReviewUrl(typeof data.reviewUrl === "string" ? data.reviewUrl : null);
        setRewards((prev) => (options.before && prev && data.rewards ? { ...data.rewards, due: [...prev.due, ...data.rewards.due] } : data.rewards ?? null));
        setHasMore((finding || (tab === "done" && !unpaid && !upcoming)) && data.orders.length === 50);
        setFailed(false);
      } catch {
        if (id === request.current && !options.quiet) setFailed(true);
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [fetchWithAuth, slug, tab, kind, unpaid, upcoming, q, from, to, finding]
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading the list for the chosen tab
    load();
  }, [load]);

  // The shell polls the new-orders count; when it changes, refresh the open list quietly
  const lastCount = useRef(newOrders);
  useEffect(() => {
    if (newOrders !== lastCount.current) {
      lastCount.current = newOrders;
      // Older pages of "Done" and of a search stay as they are
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the count comes from the shell's polling; the list follows it
      if (tab !== "done" && !finding) load({ quiet: true });
    }
  }, [newOrders, tab, finding, load]);

  /** WhatsApp to the customer with a ready message about the order's status, in their language */
  /** WhatsApp reminder for bookings and appointments today or tomorrow */
  const today = beirutNow().date;
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const reminderLink = (order: SavedOrder) => {
    const day = order.requested_for?.slice(0, 10);
    if (order.kind === "order" || (day !== today && day !== tomorrow)) return null;
    const text = buildReminder(order, catalog?.name || slug, module.id);
    return text ? whatsappLink(order.customer_phone, text) : null;
  };

  const tellLink = (order: SavedOrder) => {
    const statusUrl = order.public_token ? `${window.location.origin}/c/${slug}/order/${order.public_token}/` : null;
    return whatsappLink(order.customer_phone, buildCustomerUpdate(order, catalog?.name || slug, module.id, statusUrl, reviewUrl));
  };

  /** Mark an order paid or not paid */
  const changePaid = async (order: SavedOrder, paid: boolean) => {
    setBusyId(order.id);
    setNotice(null);
    try {
      const res = await fetchWithAuth(`/api/c/${slug}/admin/orders/${order.id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paid }),
      });
      if (!res.ok) throw new Error();
      setNotice({ text: paid ? t.paidDone(order.number) : t.unpaidDone(order.number) });
      await load({ quiet: true });
    } catch {
      setNotice({ text: t.changeFailed });
    } finally {
      setBusyId(null);
    }
  };

  /** Change an order's status. Each change offers Undo, which moves it back (and isn't undoable itself). */
  const changeStatus = async (order: SavedOrder, status: OrderStatus, isUndo = false) => {
    setBusyId(order.id);
    setNotice(null);
    try {
      const res = await fetchWithAuth(`/api/c/${slug}/admin/orders/${order.id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const updated: SavedOrder = data.order ?? { ...order, status };
        setNotice(
          isUndo
            ? { text: t.undone(order.number) }
            : {
                text: t.moved(order.number, t.status[status]),
                undo: { order: updated, from: order.status },
                tell: status === "new" ? undefined : tellLink(updated),
              }
        );
        await load({ quiet: true });
        refreshNewOrders();
        // A time just opened: say if anyone is on that day's waiting list
        const day = updated.requested_for?.slice(0, 10);
        if (!isUndo && status === "cancelled" && updated.kind === "request" && !updated.check_out && day && day >= today) {
          const waiting = await fetchWithAuth(`/api/c/${slug}/admin/waitlist/?date=${day}`)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null);
          if (waiting?.waiting > 0) {
            setNotice((prev) => (prev?.undo?.order.id === updated.id ? { ...prev, text: `${prev.text}. ${t.waitingForDay(waiting.waiting)}`, waiting: { date: day, count: waiting.waiting } } : prev));
          }
        }
      } else {
        const data = await res.json().catch(() => ({}));
        setNotice({ text: data.error || t.changeFailed });
        await load({ quiet: true });
      }
    } catch {
      setNotice({ text: t.changeFailed });
    } finally {
      setBusyId(null);
    }
  };

  /** The orders the search found, as a spreadsheet (the same columns as Sales reports) */
  const download = async () => {
    setDownloading(true);
    const params = new URLSearchParams({ format: "csv", lang });
    if (q) params.set("q", q);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (kind !== "all") params.set("kind", kind);
    if (unpaid) params.set("unpaid", "1");
    try {
      const res = await fetchWithAuth(`/api/c/${slug}/admin/orders/?${params}`);
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `${slug}-orders${from || to ? `-${from || "start"}-to-${to || today}` : ""}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setNotice({ text: t.downloadFailed });
    } finally {
      setDownloading(false);
    }
  };

  const clearSearch = () => {
    setQuery("");
    setQ("");
    setFrom("");
    setTo("");
    setShowDates(false);
  };

  const tabs: Tab[] = ["new", "active", "done"];
  const empty = finding ? t.noMatch : upcoming ? t.emptyUpcoming : unpaid ? t.emptyUnpaid : tab === "new" ? t.emptyNew : tab === "active" ? t.emptyActive : t.emptyDone;

  return (
    <>
      <CatalogAdminHeader title={adminNavLabels(lang, module).orders}>
        <button
          type="button"
          aria-pressed={alertsOn}
          title={t.alertsHint}
          onClick={async () => {
            if (!alertsOn) setNotice({ text: t.alertsWorking, busy: true });
            const result = await setAlertsOn(!alertsOn);
            setNotice({
              text: alertsOn
                ? t.alertsDisabled
                : result.push === "on"
                  ? has("stock")
                    ? t.alertsPushStock
                    : t.alertsPush
                  : result.push === "needs_home_screen"
                    ? t.alertsHomeScreen
                    : result.push === "failed" && result.notifications
                      ? t.alertsPushFailed
                      : result.notifications
                      ? t.alertsEnabled
                      : t.alertsNoNotify,
            });
          }}
          className={clsx(
            "inline-flex min-h-11 items-center gap-2 rounded-control border px-4 text-sm font-semibold",
            alertsOn ? "border-ui-primary bg-ui-subtle text-ui-heading" : "border-ui-line bg-ui-surface hover:bg-ui-subtle"
          )}
        >
          {alertsOn ? <Bell className="h-4 w-4" aria-hidden /> : <BellOff className="h-4 w-4" aria-hidden />}
          {alertsOn ? t.alertsOn : t.alertsOff}
        </button>
        <button
          type="button"
          onClick={() => load()}
          className="inline-flex min-h-11 items-center gap-2 rounded-control border border-ui-line bg-ui-surface px-4 text-sm font-semibold hover:bg-ui-subtle"
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          {t.refresh}
        </button>
      </CatalogAdminHeader>
      <CatalogAdminContent>
        <div className="mx-auto max-w-3xl">
          <div className="flex flex-wrap items-center gap-2" role="search">
            <div className="relative min-w-[12rem] flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ui-muted" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.search}
                aria-label={t.search}
                enterKeyHint="search"
                maxLength={60}
                className="min-h-11 w-full rounded-control border border-ui-input bg-ui-surface ps-9 pe-3 text-ui-ink focus:border-ui-primary focus:outline-none"
              />
            </div>
            <button
              type="button"
              aria-expanded={showDates}
              aria-controls="order-dates"
              onClick={() => setShowDates((open) => !open)}
              className={clsx(
                "inline-flex min-h-11 items-center gap-2 rounded-control border px-4 text-sm font-semibold",
                from || to ? "border-ui-primary bg-ui-subtle text-ui-heading" : "border-ui-line bg-ui-surface hover:bg-ui-subtle"
              )}
            >
              <CalendarRange className="h-4 w-4" aria-hidden />
              {t.dates}
            </button>
          </div>
          {showDates && (
            <div id="order-dates" className="mt-2 flex flex-wrap items-end gap-3 rounded-panel border border-ui-line bg-ui-surface p-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-ui-muted">{t.from}</span>
                <input
                  type="date"
                  value={from}
                  max={to || today}
                  onChange={(e) => setFrom(e.target.value)}
                  className="min-h-11 rounded-control border border-ui-input bg-ui-bg px-3 text-ui-ink focus:border-ui-primary focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-ui-muted">{t.to}</span>
                <input
                  type="date"
                  value={to}
                  min={from || undefined}
                  max={today}
                  onChange={(e) => setTo(e.target.value)}
                  className="min-h-11 rounded-control border border-ui-input bg-ui-bg px-3 text-ui-ink focus:border-ui-primary focus:outline-none"
                />
              </label>
            </div>
          )}

          {finding && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-ui-muted" role="status">
                {loading || orders.length === 0 ? t.allStatuses : `${hasMore ? t.foundMore(orders.length) : t.found(orders.length, lang)} · ${t.allStatuses}`}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={download}
                  disabled={downloading || orders.length === 0}
                  className="inline-flex min-h-11 items-center gap-2 rounded-control border border-ui-line bg-ui-surface px-4 text-sm font-semibold hover:bg-ui-subtle disabled:opacity-50"
                >
                  {downloading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
                  {downloading ? t.downloading : t.download}
                </button>
                <button
                  type="button"
                  onClick={clearSearch}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-3 text-sm font-semibold text-ui-muted hover:bg-ui-subtle hover:text-ui-ink"
                >
                  <X className="h-4 w-4" aria-hidden />
                  {t.clearSearch}
                </button>
              </div>
            </div>
          )}

          <div role="tablist" className={clsx("mt-3 grid grid-cols-3 gap-1 rounded-panel bg-ui-subtle p-1", (upcoming || finding) && "hidden")}>
            {tabs.map((key) => {
              const count = key === "new" ? counts.new : key === "active" ? counts.active : 0;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={clsx(
                    "flex min-h-11 items-center justify-center gap-2 rounded-control text-sm font-semibold transition-colors",
                    tab === key ? "bg-ui-surface text-ui-ink shadow-sm" : "text-ui-muted hover:text-ui-ink"
                  )}
                >
                  {t.tabs[key]}
                  {count > 0 && (
                    <span className="rounded-full bg-ui-primary px-1.5 py-0.5 text-[11px] leading-none text-white tabular-nums">{count}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={t.filterLabel}>
            {module.tableBooking &&
              (["all", "order", "booking"] as KindFilter[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={kind === key}
                  onClick={() => setKind(key)}
                  className={clsx(
                    "min-h-9 rounded-full border px-3 text-sm font-medium",
                    kind === key ? "border-ui-primary bg-ui-subtle text-ui-heading" : "border-ui-line text-ui-muted hover:text-ui-ink"
                  )}
                >
                  {t.filters[key]}
                </button>
              ))}
            <button
              type="button"
              aria-pressed={unpaid}
              onClick={() => setUnpaid((on) => !on)}
              className={clsx(
                "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium",
                unpaid ? "border-ui-primary bg-ui-subtle text-ui-heading" : "border-ui-line text-ui-muted hover:text-ui-ink"
              )}
            >
              <Wallet className="h-4 w-4" aria-hidden />
              {t.unpaidOnly}
            </button>
            {usesBookings && !finding && (
              <button
                type="button"
                aria-pressed={upcoming}
                onClick={() => setUpcoming((on) => !on)}
                className={clsx(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium",
                  upcoming ? "border-ui-primary bg-ui-subtle text-ui-heading" : "border-ui-line text-ui-muted hover:text-ui-ink"
                )}
              >
                <CalendarClock className="h-4 w-4" aria-hidden />
                {t.upcoming}
              </button>
            )}
          </div>

          <div className="mt-4 space-y-3" role="tabpanel" aria-busy={loading}>
            {loading && orders.length === 0 ? (
              <p className="flex items-center justify-center gap-2 py-16 text-ui-muted" role="status">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                {t.loading}
              </p>
            ) : failed ? (
              <p className="rounded-panel border border-ui-line bg-ui-surface p-6 text-center text-ui-danger" role="alert">
                {t.failed}
              </p>
            ) : orders.length === 0 ? (
              <div className="rounded-panel border border-dashed border-ui-line bg-ui-surface p-10 text-center">
                <Inbox className="mx-auto h-10 w-10 text-ui-line" aria-hidden />
                <p className="mt-3 text-ui-muted">{empty}</p>
              </div>
            ) : (
              orders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  busy={busyId === order.id}
                  onStatus={(status) => changeStatus(order, status)}
                  onPaid={(paid) => changePaid(order, paid)}
                  printHref={`/c/${slug}/admin/orders/${order.id}/print/`}
                  reminder={reminderLink(order)}
                  depositOn={depositOn}
                  reward={
                    rewards?.due.includes(order.id)
                      ? (lang === "ar" ? rewards.reward_ar || rewards.reward_en : rewards.reward_en || rewards.reward_ar) || null
                      : null
                  }
                />
              ))
            )}
            {hasMore && (
              <button
                type="button"
                onClick={() => load({ before: orders[orders.length - 1]?.created_at, quiet: true })}
                className="min-h-11 w-full rounded-control border border-ui-line bg-ui-surface text-sm font-semibold hover:bg-ui-subtle"
              >
                {t.loadMore}
              </button>
            )}
          </div>
        </div>
      </CatalogAdminContent>

      {/* Result of the last change, with Undo. Above the phone tab bar; centred on the content beside the sidebar. */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-6 lg:ms-64"
        role="status"
        aria-live="polite"
      >
        {notice && (
          <div className="pointer-events-auto flex w-full max-w-md flex-wrap items-center gap-x-3 rounded-panel bg-ui-ink px-4 py-2 text-sm text-ui-bg shadow-lg">
            {/* The text keeps a readable width; the buttons move to a second line when needed */}
            <span className="min-w-[9rem] flex-1 py-2">{notice.text}</span>
            {notice.tell && (
              <a
                href={notice.tell}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control px-2 font-semibold underline-offset-2 hover:underline"
              >
                <MessageCircle className="h-4 w-4" aria-hidden />
                {t.tellCustomer}
              </a>
            )}
            {notice.waiting && (
              <Link
                href={`/c/${slug}/admin/calendar/?date=${notice.waiting.date}`}
                className="inline-flex min-h-11 shrink-0 items-center rounded-control px-2 font-semibold underline-offset-2 hover:underline"
              >
                {t.seeWaitlist}
              </Link>
            )}
            {notice.undo && (
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => notice.undo && changeStatus(notice.undo.order, notice.undo.from, true)}
                className="min-h-11 shrink-0 rounded-control px-3 font-semibold underline-offset-2 hover:underline disabled:opacity-60"
              >
                {t.undo}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={lang === "ar" ? "إغلاق" : "Close"}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control opacity-80 hover:opacity-100"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </>
  );
}

export default function OrdersPage() {
  return (
    <CatalogAdminShell>
      <OrdersView />
    </CatalogAdminShell>
  );
}
