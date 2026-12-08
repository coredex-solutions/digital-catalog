import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCatalogBySlug, getCatalogSettings } from "@/lib/catalog/queries";
import { findByPublicToken } from "@/lib/orders/store";
import { invoiceLabel, parseInvoiceConfig } from "@/lib/orders/invoice";
import { InvoiceView } from "./InvoiceView";
import type { InvoiceData } from "../../../../_components/invoice/InvoiceDocument";

export const dynamic = "force-dynamic";

async function load(slug: string, token: string) {
  const catalog = await getCatalogBySlug(slug);
  if (!catalog) return null;
  const order = await findByPublicToken(catalog.id, token);
  if (!order || order.invoice_number == null || !order.invoice_issued_at) return null;
  const config = parseInvoiceConfig(((await getCatalogSettings(catalog.id)) as unknown as Record<string, unknown> | null)?.invoice_config);
  if (!config.customer_link) return null;
  return { order, config };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string; token: string }> }): Promise<Metadata> {
  const { slug, token } = await params;
  const found = await load(slug, token);
  return {
    title: found ? invoiceLabel(found.config.prefix, found.order.invoice_number!) : "Not Found",
    // Private to whoever has the link
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/** The customer's invoice, opened from their order page or from a WhatsApp message */
export default async function CustomerInvoicePage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  const found = await load(slug, token);
  if (!found) notFound();
  const { order, config } = found;

  // The link can be forwarded, so no phone number or street address: the name and area only
  const data: Omit<InvoiceData, "type_label"> & { order_type: string | null } = {
    invoice_number: order.invoice_number!,
    invoice_issued_at: order.invoice_issued_at!,
    order_number: order.number,
    status: order.status,
    order_type: order.order_type,
    customer_name: order.customer_name,
    area: order.area,
    table_label: order.table_label,
    requested_for: order.requested_for,
    check_out: order.check_out,
    lines: order.lines.map((line) => ({
      name_en: line.name_en,
      name_ar: line.name_ar,
      variant_en: line.variant_en,
      variant_ar: line.variant_ar,
      price: line.price,
      currency: line.currency,
      quantity: line.quantity,
    })),
    price_config: order.price_config,
    delivery_fee: order.delivery_fee,
    delivery_currency: order.delivery_currency,
    discount: order.discount,
    discount_currency: order.discount_currency,
    coupon_code: order.coupon_code,
    payment_method: order.payment_method,
    paid_at: order.paid_at,
  };

  return <InvoiceView data={data} config={config} token={token} />;
}
