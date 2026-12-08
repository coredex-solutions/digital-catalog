// The invoice as a printable A4 page, in Arabic or English. Used by the owner's invoice page
// (admin/orders/[id]/invoice) and the customer's (order/[token]/invoice), so both always show the
// same document. Plain markup with its own print styles: no hooks, so it renders on the server
// or the client, and "Save as PDF" in the print window gives the PDF.

import { formatPrice, formatTotal, getPriceConfig, type PriceConfig } from "@/lib/catalog/price";
import { variantName } from "@/lib/catalog/dish-info";
import { feeLine } from "@/lib/orders/delivery";
import { discountLine } from "@/lib/orders/coupons";
import { invoiceLabel, vatBreakdown, type InvoiceConfig } from "@/lib/orders/invoice";

export interface InvoiceLine {
  name_en: string;
  name_ar: string;
  variant_en: string | null;
  variant_ar: string | null;
  price: number;
  currency: string;
  quantity: number;
}

export interface InvoiceData {
  invoice_number: number;
  invoice_issued_at: string;
  order_number: number;
  status: string;
  /** "Delivery", "Pickup", "Stay"… in the invoice's language */
  type_label: string | null;
  customer_name: string;
  /** Only on the owner's copy: the customer's link can be forwarded, so it shows no phone or street */
  customer_phone?: string | null;
  address?: string | null;
  area: string | null;
  table_label: string | null;
  requested_for: string | null;
  check_out: string | null;
  lines: InvoiceLine[];
  price_config: PriceConfig | null;
  delivery_fee: number | null;
  delivery_currency: string | null;
  discount: number | null;
  discount_currency: string | null;
  coupon_code: string | null;
  payment_method: string | null;
  paid_at: string | null;
}

export interface InvoiceSeller {
  /** The page's name in the invoice's language */
  name: string;
  logo_url: string | null;
  address: string;
  phone: string;
  email: string;
}

type Row = Record<string, unknown> | null | undefined;
const field = (row: Row, key: string) => (row && row[key] != null ? String(row[key]).trim() : "");

/** The page's own name, logo and contact details, used where Settings → Invoices leaves a field empty */
export function sellerFrom(catalog: Row, contact: Row, lang: "en" | "ar"): InvoiceSeller {
  const other = lang === "ar" ? "en" : "ar";
  const pick = (row: Row, key: string) => field(row, `${key}_${lang}`) || field(row, `${key}_${other}`);
  return {
    name: pick(catalog, "name") || field(catalog, "name"),
    logo_url: field(catalog, "logo_url") || null,
    address: [pick(contact, "address"), pick(contact, "city")].filter(Boolean).join(lang === "ar" ? "، " : ", "),
    phone: field(contact, "phone_primary") || field(contact, "phone_whatsapp"),
    email: field(contact, "email"),
  };
}

const copy = {
  en: {
    invoice: "Invoice",
    number: "Invoice no.",
    date: "Date",
    order: "Order",
    billTo: "Bill to",
    taxId: "Tax no.",
    table: "Table",
    when: "Date",
    checkIn: "Check-in",
    checkOut: "Check-out",
    item: "Item",
    qty: "Qty",
    unit: "Unit price",
    amount: "Amount",
    subtotal: "Subtotal",
    discount: "Discount",
    delivery: "Delivery",
    free: "Free",
    net: "Total before VAT",
    vat: (rate: number) => `VAT (${rate}%, included)`,
    total: "Total",
    payment: "Payment",
    paidOn: (date: string) => `Paid on ${date}`,
    notPaid: "Not paid yet",
    paid: "Paid",
    cancelled: "Cancelled",
    methods: { cash: "Cash", card: "Card", whish: "Whish", omt: "OMT" } as Record<string, string>,
    madeWith: "Invoice made with Core Shop",
  },
  ar: {
    invoice: "فاتورة",
    number: "رقم الفاتورة",
    date: "التاريخ",
    order: "الطلب",
    billTo: "إلى",
    taxId: "الرقم الضريبي",
    table: "الطاولة",
    when: "الموعد",
    checkIn: "الوصول",
    checkOut: "المغادرة",
    item: "الصنف",
    qty: "الكمية",
    unit: "سعر الوحدة",
    amount: "المبلغ",
    subtotal: "المجموع الفرعي",
    discount: "الخصم",
    delivery: "التوصيل",
    free: "مجاني",
    net: "المجموع قبل الضريبة",
    vat: (rate: number) => `الضريبة على القيمة المضافة (${rate}%، ضمن السعر)`,
    total: "المجموع",
    payment: "الدفع",
    paidOn: (date: string) => `دُفعت في ${date}`,
    notPaid: "لم تُدفع بعد",
    paid: "مدفوعة",
    cancelled: "ملغاة",
    methods: { cash: "نقداً", card: "بطاقة", whish: "Whish", omt: "OMT" } as Record<string, string>,
    madeWith: "فاتورة من Core Shop",
  },
};

/** SQLite datetime('now') is UTC without a zone */
const utc = (value: string) => (value.includes("T") ? value : `${value.replace(" ", "T")}Z`);

function day(value: string, lang: "en" | "ar") {
  const date = new Date(utc(value));
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-LB-u-nu-latn" : "en-GB", { dateStyle: "long", timeZone: "Asia/Beirut" }).format(date);
}

export function InvoiceDocument({
  data,
  seller,
  config,
  lang,
}: {
  data: InvoiceData;
  seller: InvoiceSeller;
  config: InvoiceConfig;
  lang: "en" | "ar";
}) {
  const t = copy[lang];
  const priceConfig = data.price_config ?? getPriceConfig(null);
  const money = (amount: number, currency: string | null) => formatPrice(amount, currency, priceConfig, lang).primary;
  const lineName = (line: InvoiceLine) => {
    const name = (lang === "ar" ? line.name_ar || line.name_en : line.name_en || line.name_ar) || "—";
    const variant = line.variant_en || line.variant_ar ? variantName({ name_en: line.variant_en ?? "", name_ar: line.variant_ar ?? "" }, lang) : "";
    return variant ? `${name} (${variant})` : name;
  };

  // Same lines as the order's total everywhere else (orders page, ticket, status page)
  const fee = feeLine(data.delivery_fee, data.delivery_currency);
  const discount = discountLine(data.discount, data.discount_currency);
  const everything = [...data.lines, ...fee, ...discount];
  const subtotal = formatTotal(data.lines, priceConfig, lang);
  const total = formatTotal(everything, priceConfig, lang);
  const vat = vatBreakdown(everything, config.vat_rate);
  // Delivery orders keep a fee of 0 when delivery was free; other orders have none
  const hasDelivery = data.delivery_fee != null;
  const showSubtotal = hasDelivery || discount.length > 0 || config.vat_rate > 0;
  const cancelled = data.status === "cancelled";
  const paid = Boolean(data.paid_at) && !cancelled;
  const label = invoiceLabel(config.prefix, data.invoice_number);
  const sellerName = config.legal_name || seller.name;
  const sellerAddress = config.address || seller.address;
  const sellerPhone = config.phone || seller.phone;
  const sellerEmail = config.email || seller.email;
  const place = [data.address, data.area].filter(Boolean).join(lang === "ar" ? "، " : ", ");

  return (
    <article className="invoice-doc" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang} aria-label={`${t.invoice} ${label}`}>
      <header className="inv-head">
        <div className="inv-seller">
          {seller.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={seller.logo_url} alt="" className="inv-logo" />
          )}
          <div>
            <p className="inv-seller-name"><bdi>{sellerName}</bdi></p>
            {config.legal_name && config.legal_name !== seller.name && <p className="inv-muted">{seller.name}</p>}
            {sellerAddress && <p className="inv-muted inv-pre"><bdi>{sellerAddress}</bdi></p>}
            {sellerPhone && <p className="inv-muted" dir="ltr">{sellerPhone}</p>}
            {sellerEmail && <p className="inv-muted" dir="ltr">{sellerEmail}</p>}
            {config.tax_id && (
              <p className="inv-muted">
                {t.taxId}: <span dir="ltr">{config.tax_id}</span>
              </p>
            )}
          </div>
        </div>
        <div className="inv-meta">
          <h1 className="inv-title">{t.invoice}</h1>
          <dl>
            <div><dt>{t.number}</dt><dd dir="ltr">{label}</dd></div>
            <div><dt>{t.date}</dt><dd>{day(data.invoice_issued_at, lang)}</dd></div>
            <div><dt>{t.order}</dt><dd>#{data.order_number}{data.type_label ? ` · ${data.type_label}` : ""}</dd></div>
          </dl>
          {(paid || cancelled) && <p className={`inv-stamp ${cancelled ? "inv-stamp-cancelled" : ""}`}>{cancelled ? t.cancelled : t.paid}</p>}
        </div>
      </header>

      <section className="inv-bill">
        <p className="inv-label">{t.billTo}</p>
        <p className="inv-strong"><bdi>{data.customer_name}</bdi></p>
        {data.customer_phone && <p dir="ltr" className="inv-ltr-start">{data.customer_phone}</p>}
        {place && <p>{place}</p>}
        {data.table_label && <p>{t.table}: {data.table_label}</p>}
        {data.requested_for && data.check_out && (
          <p>
            {t.checkIn}: <span dir="ltr">{data.requested_for.slice(0, 10)}</span> · {t.checkOut}: <span dir="ltr">{data.check_out}</span>
          </p>
        )}
        {data.requested_for && !data.check_out && (
          <p>
            {t.when}: <span dir="ltr">{data.requested_for}</span>
          </p>
        )}
      </section>

      <table className="inv-table">
        <thead>
          <tr>
            <th scope="col">{t.item}</th>
            <th scope="col" className="inv-num">{t.qty}</th>
            <th scope="col" className="inv-num">{t.unit}</th>
            <th scope="col" className="inv-num">{t.amount}</th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map((line, index) => (
            <tr key={index}>
              <td>{lineName(line)}</td>
              <td className="inv-num">{line.quantity}</td>
              <td className="inv-num">{money(line.price, line.currency)}</td>
              <td className="inv-num">{money(line.price * line.quantity, line.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="inv-totals">
        <dl>
          {showSubtotal && (
            <div><dt>{t.subtotal}</dt><dd>{subtotal.primary}</dd></div>
          )}
          {discount.length > 0 && (
            <div>
              <dt>{t.discount}{data.coupon_code ? ` (${data.coupon_code})` : ""}</dt>
              <dd>−{money(data.discount!, data.discount_currency)}</dd>
            </div>
          )}
          {hasDelivery && (
            <div><dt>{t.delivery}</dt><dd>{data.delivery_fee! > 0 ? money(data.delivery_fee!, data.delivery_currency) : t.free}</dd></div>
          )}
          {config.vat_rate > 0 && (
            <>
              <div><dt>{t.net}</dt><dd>{formatTotal(vat.net, priceConfig, lang).primary}</dd></div>
              <div><dt>{t.vat(config.vat_rate)}</dt><dd>{formatTotal(vat.vat, priceConfig, lang).primary}</dd></div>
            </>
          )}
          <div className="inv-grand">
            <dt>{t.total}</dt>
            <dd>
              {total.primary}
              {total.secondary && <span className="inv-secondary">{total.secondary}</span>}
            </dd>
          </div>
        </dl>
      </div>

      {data.payment_method && (
        <p className="inv-payment">
          <span className="inv-strong">{t.payment}:</span> {t.methods[data.payment_method] ?? data.payment_method} ·{" "}
          {paid ? t.paidOn(day(data.paid_at!, lang)) : cancelled ? t.cancelled : t.notPaid}
        </p>
      )}

      {config.footer && <p className="inv-footer inv-pre"><bdi>{config.footer}</bdi></p>}
      <p className="inv-made">{t.madeWith}</p>
    </article>
  );
}

/** Styles for the invoice on screen and on paper (A4). Rendered once next to the document. */
export const INVOICE_CSS = `
.invoice-doc { box-sizing: border-box; width: 100%; max-width: 190mm; margin: 0 auto; background: #fff; color: #17152E;
  font-family: var(--font-sans, ui-sans-serif), system-ui, "Segoe UI", Tahoma, sans-serif; font-size: 10.5pt; line-height: 1.45; padding: 12mm 12mm 8mm; }
.invoice-doc p { margin: 0; }
.invoice-doc .inv-head { display: flex; justify-content: space-between; gap: 8mm; align-items: flex-start; flex-wrap: wrap; }
.invoice-doc .inv-seller { display: flex; gap: 4mm; align-items: flex-start; min-width: 0; flex: 1 1 60mm; }
.invoice-doc .inv-logo { width: 16mm; height: 16mm; border-radius: 3mm; object-fit: cover; flex: none; }
.invoice-doc .inv-seller-name { font-size: 14pt; font-weight: 700; }
.invoice-doc .inv-muted { color: #5B5975; font-size: 9.5pt; }
.invoice-doc .inv-pre { white-space: pre-line; }
.invoice-doc .inv-meta { text-align: end; flex: 0 1 auto; }
.invoice-doc .inv-title { font-size: 22pt; font-weight: 800; letter-spacing: -0.01em; margin: 0 0 2mm; color: #1E1A66; }
.invoice-doc dl { margin: 0; }
.invoice-doc .inv-meta dl div { display: flex; gap: 3mm; justify-content: flex-end; }
.invoice-doc .inv-meta dt { color: #5B5975; }
.invoice-doc .inv-meta dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; }
.invoice-doc .inv-stamp { display: inline-block; margin-top: 3mm; padding: 1mm 4mm; border: 0.6mm solid #157347; color: #157347; border-radius: 2mm;
  font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; transform: rotate(-4deg); }
.invoice-doc .inv-stamp-cancelled { border-color: #B42318; color: #B42318; }
.invoice-doc .inv-bill { margin-top: 8mm; padding: 4mm; background: #F7F8FC; border-radius: 3mm; }
.invoice-doc .inv-label { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.08em; color: #5B5975; margin-bottom: 1mm; }
.invoice-doc .inv-strong { font-weight: 700; }
.invoice-doc .inv-ltr-start { text-align: start; unicode-bidi: plaintext; }
.invoice-doc .inv-table { width: 100%; border-collapse: collapse; margin-top: 6mm; }
.invoice-doc .inv-table th { text-align: start; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.06em; color: #5B5975;
  border-bottom: 0.4mm solid #17152E; padding: 2mm 1.5mm; font-weight: 600; }
.invoice-doc .inv-table td { border-bottom: 0.2mm solid #E4E2F0; padding: 2.2mm 1.5mm; vertical-align: top; }
.invoice-doc .inv-num { text-align: end !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
.invoice-doc .inv-totals { display: flex; justify-content: flex-end; margin-top: 4mm; }
.invoice-doc .inv-totals dl { width: min(100%, 85mm); }
.invoice-doc .inv-totals dl div { display: flex; justify-content: space-between; gap: 4mm; padding: 1.2mm 1.5mm; }
.invoice-doc .inv-totals dd { margin: 0; text-align: end; white-space: nowrap; font-variant-numeric: tabular-nums; }
.invoice-doc .inv-grand { border-top: 0.4mm solid #17152E; margin-top: 1mm; padding-top: 2mm !important; font-size: 13pt; font-weight: 800; }
.invoice-doc .inv-secondary { display: block; font-size: 9.5pt; font-weight: 500; color: #5B5975; }
.invoice-doc .inv-payment { margin-top: 6mm; }
.invoice-doc .inv-footer { margin-top: 8mm; padding-top: 4mm; border-top: 0.2mm solid #E4E2F0; color: #3A3856; }
.invoice-doc .inv-made { margin-top: 6mm; font-size: 8pt; color: #8A88A3; text-align: center; }
@media (max-width: 560px) {
  .invoice-doc { padding: 16px; font-size: 13px; }
  .invoice-doc .inv-meta { text-align: start; }
  .invoice-doc .inv-meta dl div { justify-content: flex-start; }
}
@media print {
  @page { size: A4; margin: 10mm; }
  html, body { background: #fff !important; }
  body * { visibility: hidden !important; }
  .invoice-print, .invoice-print * { visibility: visible !important; }
  .invoice-print { position: absolute; inset: 0 0 auto 0; margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; background: #fff !important; overflow: visible !important; }
  .invoice-doc { padding: 0; max-width: none; }
  .invoice-doc .inv-bill { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;
