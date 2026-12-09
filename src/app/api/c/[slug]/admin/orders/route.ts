import { NextRequest, NextResponse } from "next/server";
import { requireCatalogAdmin } from "@/lib/auth/catalog-admin-middleware";
import { getCatalogBySlug, getCatalogSettings } from "@/lib/catalog/queries";
import { countFor, finishedOrdersByPhone, isRewardOrder, parseLoyaltyConfig } from "@/lib/orders/loyalty";
import { countOrders, listOrders, type OrderTab } from "@/lib/orders/store";
import { beirutNow } from "@/lib/orders/slots";
import { parseMarketingConfig } from "@/lib/marketing";
import { getModule } from "@/lib/modules/resolve";
import { parseInvoiceConfig } from "@/lib/orders/invoice";
import { ordersMatching, salesCsv } from "@/lib/orders/sales";
import { seesCosts } from "@/lib/catalog/costs";
import { findFilter, parseFind } from "@/lib/orders/search";
import { csvLabels } from "../_lib/csv-labels";

const TABS: OrderTab[] = ["new", "active", "done"];
const KINDS = ["order", "booking", "request"] as const;

/**
 * GET ?tab=new|active|done&kind=order|booking|request&unpaid=1&upcoming=1&before=<created_at>: orders
 * for the dashboard. A search, ?q=<name, phone or number>&from=YYYY-MM-DD&to=YYYY-MM-DD, looks
 * through every status instead of one tab; with &format=csv (&lang=ar) it downloads what it found.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await getCatalogBySlug(slug);
  if (!catalog) return NextResponse.json({ error: "Catalog not found" }, { status: 404 });

  const auth = await requireCatalogAdmin(request, catalog.id);
  if (!auth.success) return auth.response;

  const search = new URL(request.url).searchParams;
  const tab = TABS.find((t) => t === search.get("tab")) ?? "new";
  const kind = KINDS.find((k) => k === search.get("kind")) ?? null;
  const before = search.get("before");
  const unpaid = search.get("unpaid") === "1";
  // From today (Beirut) on, so this morning's bookings still show
  const upcoming = search.get("upcoming") === "1" ? { from: `${beirutNow().date} 00:00` } : null;
  const find = parseFind(search.get("q"), search.get("from"), search.get("to"));

  if (search.get("format") === "csv") {
    if (!find) return NextResponse.json({ error: "Search for something or choose dates first", code: "no_search" }, { status: 400 });
    const lang = search.get("lang") === "ar" ? "ar" : "en";
    const settings = (await getCatalogSettings(catalog.id)) as unknown as Record<string, unknown> | null;
    const rows = await ordersMatching(catalog.id, findFilter(find, { kind, unpaid }));
    const def = getModule(catalog);
    const csv = salesCsv(rows, null, lang, csvLabels(lang, def.id), parseInvoiceConfig(settings?.invoice_config).prefix, def.itemFields.cost && seesCosts(auth.admin.role));
    const days = find.from || find.to ? `-${find.from ?? "start"}-to-${find.to ?? "today"}` : "";
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}-orders${days}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const [orders, counts] = await Promise.all([
    listOrders(catalog.id, { tab, kind, unpaid, upcoming: find ? null : upcoming, find, before, limit: 50 }),
    countOrders(catalog.id),
  ]);
  // Loyalty card: which of these orders earn the reward (the customer's Nth finished order)
  const settings = (await getCatalogSettings(catalog.id)) as unknown as Record<string, unknown> | null;
  const loyalty = parseLoyaltyConfig(settings?.loyalty_config);
  // For the "Tell the customer" message once an order is done
  const reviewUrl = parseMarketingConfig(settings?.marketing_config).review_url || null;
  let rewards: { reward_en: string; reward_ar: string; due: string[] } | null = null;
  if (loyalty.enabled && orders.some((o) => o.kind !== "booking")) {
    const finished = await finishedOrdersByPhone(catalog.id);
    rewards = {
      reward_en: loyalty.reward_en,
      reward_ar: loyalty.reward_ar,
      due: orders
        .filter((o) => o.kind !== "booking" && o.status !== "cancelled" && isRewardOrder(countFor(finished, o.customer_phone, o.created_at), loyalty.every))
        .map((o) => o.id),
    };
  }
  return NextResponse.json({ orders, counts, rewards, reviewUrl });
}
