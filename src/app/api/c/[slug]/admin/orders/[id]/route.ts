import { NextRequest, NextResponse } from "next/server";
import { requireCatalogAdmin } from "@/lib/auth/catalog-admin-middleware";
import { getCatalogBySlug, getCatalogContact, getCatalogSettings } from "@/lib/catalog/queries";
import { ORDER_STATUSES, getOrder, setOrderPaid, setOrderStatus, type OrderStatus } from "@/lib/orders/store";
import { canIssueInvoice, issueInvoice, parseInvoiceConfig } from "@/lib/orders/invoice";

/** GET: one order, for the printed ticket and the invoice (with the business's invoice details) */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const catalog = await getCatalogBySlug(slug);
  if (!catalog) return NextResponse.json({ error: "Catalog not found" }, { status: 404 });

  const auth = await requireCatalogAdmin(request, catalog.id, { allowExpired: true });
  if (!auth.success) return auth.response;

  const order = await getOrder(catalog.id, id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  const [settings, contact] = await Promise.all([getCatalogSettings(catalog.id), getCatalogContact(catalog.id)]);
  return NextResponse.json({
    order,
    invoice: parseInvoiceConfig((settings as unknown as Record<string, unknown> | null)?.invoice_config),
    business: {
      name: catalog.name,
      name_en: catalog.name_en,
      name_ar: catalog.name_ar,
      logo_url: catalog.logo_url,
    },
    contact: contact
      ? {
          phone_primary: contact.phone_primary,
          phone_whatsapp: contact.phone_whatsapp,
          email: contact.email,
          address_en: contact.address_en,
          address_ar: contact.address_ar,
          city_en: contact.city_en,
          city_ar: contact.city_ar,
        }
      : null,
  });
}

/**
 * PATCH { status }, { paid } or { issueInvoice: true }: confirm, mark ready, complete, cancel or
 * reopen an order (cancelling gives stock back, reopening takes it again), mark it paid / not paid
 * (paid gives it an invoice), or give it an invoice now.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const catalog = await getCatalogBySlug(slug);
  if (!catalog) return NextResponse.json({ error: "Catalog not found" }, { status: 404 });

  // Orders that arrived before the plan ended can still be handled afterwards
  const auth = await requireCatalogAdmin(request, catalog.id, { allowExpired: true });
  if (!auth.success) return auth.response;

  let body: { status?: unknown; paid?: unknown; issueInvoice?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (body.issueInvoice === true) {
    const order = await getOrder(catalog.id, id);
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    if (order.invoice_number == null) {
      if (!canIssueInvoice(order)) {
        return NextResponse.json({ error: "Cancelled orders and bookings without prices can't have an invoice", code: "no_invoice" }, { status: 409 });
      }
      await issueInvoice(catalog.id, id);
    }
    return NextResponse.json({ order: await getOrder(catalog.id, id) });
  }

  if (typeof body.paid === "boolean") {
    const order = await setOrderPaid(catalog.id, id, body.paid);
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    return NextResponse.json({ order });
  }

  const status = ORDER_STATUSES.find((s) => s === body.status) as OrderStatus | undefined;
  if (!status) return NextResponse.json({ error: "Unknown order status" }, { status: 400 });

  const result = await setOrderStatus(catalog.id, id, status);
  if (!result.ok) {
    if (result.code === "not_found") return NextResponse.json({ error: "Order not found" }, { status: 404 });
    if (result.code === "dates_taken") {
      return NextResponse.json({ error: "These rooms were booked by another stay on these dates", code: "dates_taken" }, { status: 409 });
    }
    if (result.code === "out_of_stock") {
      return NextResponse.json({ error: "Not enough stock left to reopen this order", code: "out_of_stock" }, { status: 409 });
    }
    return NextResponse.json({ error: "This order can't be changed to that status" }, { status: 409 });
  }
  return NextResponse.json({ order: result.order });
}
