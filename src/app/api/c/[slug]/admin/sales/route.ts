import { NextRequest, NextResponse } from "next/server";
import { requireCatalogAdmin } from "@/lib/auth/catalog-admin-middleware";
import { getCatalogBySlug, getCatalogSettings } from "@/lib/catalog/queries";
import { getPriceConfig } from "@/lib/catalog/price";
import { getModule } from "@/lib/modules/resolve";
import { parseDeliveryConfig } from "@/lib/orders/delivery";
import { parseInvoiceConfig } from "@/lib/orders/invoice";
import { loadSalesCsv, loadSalesReport, parseRange, reportDisplay, shiftDay, withoutProfit } from "@/lib/orders/sales";
import { seesCosts } from "@/lib/catalog/costs";
import { beirutToday } from "@/lib/orders/validate";
import { csvLabels } from "../_lib/csv-labels";

/**
 * GET ?from=YYYY-MM-DD&to=YYYY-MM-DD: the sales report for those Beirut days (default: the last
 * 30 days). With &format=csv: every order of the range as a spreadsheet (&lang=ar for Arabic).
 * Costs and profit are in both only for the owner.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await getCatalogBySlug(slug);
  if (!catalog) return NextResponse.json({ error: "Catalog not found" }, { status: 404 });

  const auth = await requireCatalogAdmin(request, catalog.id, { allowExpired: true });
  if (!auth.success) return auth.response;

  const search = request.nextUrl.searchParams;
  const today = beirutToday();
  const range =
    search.has("from") || search.has("to")
      ? parseRange(search.get("from"), search.get("to"))
      : { from: shiftDay(today, -29), to: today };
  if (!range) return NextResponse.json({ error: "Choose a start and end date, at most a year apart", code: "bad_range" }, { status: 400 });

  const settings = (await getCatalogSettings(catalog.id)) as unknown as Record<string, unknown> | null;

  if (search.get("format") === "csv") {
    const lang = search.get("lang") === "ar" ? "ar" : "en";
    const def = getModule(catalog);
    const csv = await loadSalesCsv(catalog.id, range, lang, csvLabels(lang, def.id), parseInvoiceConfig(settings?.invoice_config).prefix, def.itemFields.cost && seesCosts(auth.admin.role));
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}-sales-${range.from}-to-${range.to}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  // Orders keep the delivery area in the customer's language: group both names under the area's
  // id, and send the names so the page shows them in the owner's language
  const zones = parseDeliveryConfig(settings?.delivery_config).zones;
  const zoneByName = new Map<string, string>();
  for (const zone of zones) {
    for (const name of [zone.name_en, zone.name_ar]) if (name?.trim()) zoneByName.set(name.trim().toLowerCase(), zone.id);
  }
  const areaKey = (area: string) => zoneByName.get(area.trim().toLowerCase()) ?? area.trim();
  const areaNames = Object.fromEntries(zones.map((zone) => [zone.id, { en: zone.name_en || zone.name_ar, ar: zone.name_ar || zone.name_en }]));

  const full = await loadSalesReport(catalog.id, range, areaKey);
  const report = seesCosts(auth.admin.role) ? full : withoutProfit(full);
  const display = reportDisplay(getPriceConfig(settings as Parameters<typeof getPriceConfig>[0]));
  return NextResponse.json({ report, display, areaNames, today }, { headers: { "Cache-Control": "no-store" } });
}
