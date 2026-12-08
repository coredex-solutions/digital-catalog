"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, FileText, Loader2, MessageCircle, Printer, Settings } from "lucide-react";
import { CatalogAdminShell, useCatalogAdmin } from "../../../_components/CatalogAdminShell";
import { CatalogAdminContent, CatalogAdminHeader } from "../../../_components/CatalogAdminSidebar";
import { useAdminLang, useCopy } from "../../../_lib/i18n";
import { useModule } from "../../../_lib/module";
import { getDictionary } from "../../../../_lib/i18n";
import { whatsappLink } from "../../../../_lib/whatsapp";
import { InvoiceDocument, INVOICE_CSS, sellerFrom } from "../../../../_components/invoice/InvoiceDocument";
import { canIssueInvoice, invoiceLabel, type InvoiceConfig } from "@/lib/orders/invoice";
import type { SavedOrder } from "@/lib/orders/store";

const en = {
  title: (n: number) => `Invoice for order #${n}`,
  titlePlain: "Invoice",
  back: "Orders",
  print: "Print or save as PDF",
  printHelp: "In the print window, choose “Save as PDF” to get a file you can send or keep.",
  send: "Send to the customer on WhatsApp",
  sendText: (business: string, label: string, url: string) => `Hello, here is your invoice ${label} from ${business}:\n${url}`,
  issue: "Issue invoice",
  issuing: "Issuing…",
  notYet: "This order has no invoice yet. It gets one automatically when you mark it paid or done, or you can issue it now.",
  cannot: "Cancelled orders and bookings without prices don't get an invoice.",
  details: "Business details on invoices",
  noDetails: "Add your address, tax number and VAT in Settings → Invoices so they appear on every invoice.",
  loading: "Loading…",
  failed: "Couldn't load this order.",
  issueFailed: "Couldn't issue the invoice. Please try again.",
};
const ar: typeof en = {
  title: (n) => `فاتورة الطلب #${n}`,
  titlePlain: "الفاتورة",
  back: "الطلبات",
  print: "طباعة أو حفظ كملف PDF",
  printHelp: "في نافذة الطباعة اختر «حفظ كملف PDF» لتحصل على ملف ترسله أو تحتفظ به.",
  send: "أرسلها للزبون على واتساب",
  sendText: (business, label, url) => `مرحباً، هذه فاتورتك ${label} من ${business}:\n${url}`,
  issue: "إصدار الفاتورة",
  issuing: "جارٍ الإصدار…",
  notYet: "لا فاتورة لهذا الطلب بعد. تصدر تلقائياً عندما تجعله مدفوعاً أو منتهياً، أو يمكنك إصدارها الآن.",
  cannot: "الطلبات الملغاة والحجوزات بلا أسعار لا تصدر لها فاتورة.",
  details: "بيانات النشاط على الفواتير",
  noDetails: "أضف عنوانك ورقمك الضريبي والضريبة في الإعدادات ← الفواتير لتظهر على كل فاتورة.",
  loading: "جارٍ التحميل…",
  failed: "تعذّر تحميل هذا الطلب.",
  issueFailed: "تعذّر إصدار الفاتورة. حاول مرة أخرى.",
};

interface Loaded {
  order: SavedOrder;
  invoice: InvoiceConfig;
  business: Record<string, unknown>;
  contact: Record<string, unknown> | null;
}

function InvoiceContent() {
  const t = useCopy({ en, ar });
  const lang = useAdminLang();
  const { module } = useModule();
  const params = useParams();
  const id = String(params.id ?? "");
  const { slug, fetchWithAuth } = useCatalogAdmin();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchWithAuth(`/api/c/${slug}/admin/orders/${id}/`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((loaded: Loaded) => !cancelled && setData(loaded))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [fetchWithAuth, slug, id]);

  async function issue() {
    setIssuing(true);
    setIssueError(false);
    try {
      const res = await fetchWithAuth(`/api/c/${slug}/admin/orders/${id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueInvoice: true }),
      });
      if (!res.ok) throw new Error();
      const { order } = await res.json();
      setData((prev) => (prev ? { ...prev, order } : prev));
    } catch {
      setIssueError(true);
    } finally {
      setIssuing(false);
    }
  }

  const order = data?.order;
  const seller = data ? sellerFrom(data.business, data.contact, lang) : null;
  const words = getDictionary(lang, module.id) as unknown as Record<string, string>;
  const typeLabel = order?.order_type ? words[order.order_type] ?? null : null;
  const hasDetails = Boolean(data && (data.invoice.address || data.invoice.tax_id || data.invoice.legal_name || data.invoice.vat_rate));
  const label = order?.invoice_number != null && data ? invoiceLabel(data.invoice.prefix, order.invoice_number) : "";
  const customerUrl =
    order?.public_token && data?.invoice.customer_link && typeof window !== "undefined"
      ? `${window.location.origin}/c/${slug}/order/${order.public_token}/invoice/`
      : null;

  return (
    <>
      <CatalogAdminHeader title={order ? t.title(order.number) : t.titlePlain}>
        <Link
          href={`/c/${slug}/admin/orders/`}
          className="inline-flex min-h-11 items-center gap-2 rounded-control border border-ui-line bg-ui-surface px-4 text-sm font-semibold hover:bg-ui-subtle"
        >
          <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          {t.back}
        </Link>
      </CatalogAdminHeader>
      <CatalogAdminContent>
        <div className="mx-auto max-w-3xl space-y-4">
          {failed ? (
            <p className="rounded-panel border border-ui-line bg-ui-surface p-6 text-center text-ui-danger" role="alert">{t.failed}</p>
          ) : !order || !data || !seller ? (
            <p className="flex items-center justify-center gap-2 py-16 text-ui-muted" role="status">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
              {t.loading}
            </p>
          ) : order.invoice_number == null || !order.invoice_issued_at ? (
            <div className="rounded-panel border border-ui-line bg-ui-surface p-6 text-center">
              <FileText className="mx-auto h-10 w-10 text-ui-line" aria-hidden />
              {canIssueInvoice(order) ? (
                <>
                  <p className="mx-auto mt-3 max-w-md text-ui-muted">{t.notYet}</p>
                  <button
                    type="button"
                    onClick={issue}
                    disabled={issuing}
                    className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-control bg-ui-primary px-6 font-semibold text-ui-primary-fg hover:bg-ui-primary-hover disabled:opacity-60"
                  >
                    {issuing ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <FileText className="h-5 w-5" aria-hidden />}
                    {issuing ? t.issuing : t.issue}
                  </button>
                  {issueError && <p className="mt-3 text-sm text-ui-danger" role="alert">{t.issueFailed}</p>}
                </>
              ) : (
                <p className="mx-auto mt-3 max-w-md text-ui-muted">{t.cannot}</p>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-control bg-ui-primary px-4 font-semibold text-ui-primary-fg hover:bg-ui-primary-hover"
                >
                  <Printer className="h-5 w-5" aria-hidden />
                  {t.print}
                </button>
                {customerUrl && order.customer_phone && (
                  <a
                    href={whatsappLink(order.customer_phone, t.sendText(seller.name, label, customerUrl))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-control border border-ui-line bg-ui-surface px-4 font-semibold hover:bg-ui-subtle"
                  >
                    <MessageCircle className="h-5 w-5" aria-hidden />
                    {t.send}
                  </a>
                )}
              </div>
              <p className="text-xs text-ui-muted">{t.printHelp}</p>
              {!hasDetails && (
                <p className="flex items-start gap-2 rounded-control border border-ui-line bg-ui-surface p-3 text-sm">
                  <Settings className="mt-0.5 h-4 w-4 shrink-0 text-ui-muted" aria-hidden />
                  <span>
                    {t.noDetails}{" "}
                    <Link href={`/c/${slug}/admin/settings/?tab=invoices`} className="font-semibold text-ui-primary underline underline-offset-2">
                      {t.details}
                    </Link>
                  </span>
                </p>
              )}
              <div className="invoice-print overflow-x-auto rounded-panel border border-ui-line bg-white shadow-sm">
                <InvoiceDocument
                  lang={lang}
                  config={data.invoice}
                  seller={seller}
                  data={{
                    invoice_number: order.invoice_number,
                    invoice_issued_at: order.invoice_issued_at,
                    order_number: order.number,
                    status: order.status,
                    type_label: typeLabel,
                    customer_name: order.customer_name,
                    customer_phone: order.customer_phone,
                    address: order.address,
                    area: order.area,
                    table_label: order.table_label,
                    requested_for: order.requested_for,
                    check_out: order.check_out,
                    lines: order.lines,
                    price_config: order.price_config,
                    delivery_fee: order.delivery_fee,
                    delivery_currency: order.delivery_currency,
                    discount: order.discount,
                    discount_currency: order.discount_currency,
                    coupon_code: order.coupon_code,
                    payment_method: order.payment_method,
                    paid_at: order.paid_at,
                  }}
                />
              </div>
            </>
          )}
        </div>
      </CatalogAdminContent>
      <style>{INVOICE_CSS}</style>
    </>
  );
}

export default function OrderInvoicePage() {
  return (
    <CatalogAdminShell>
      <InvoiceContent />
    </CatalogAdminShell>
  );
}
