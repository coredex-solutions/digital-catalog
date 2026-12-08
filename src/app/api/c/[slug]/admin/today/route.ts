import { NextRequest, NextResponse } from "next/server";
import { requireCatalogAdmin } from "@/lib/auth/catalog-admin-middleware";
import { getCatalogBySlug, getCatalogSettings } from "@/lib/catalog/queries";
import { getPriceConfig } from "@/lib/catalog/price";
import { reportDisplay } from "@/lib/orders/sales";
import { loadToday } from "@/lib/orders/today";

/** GET: the dashboard home's "Today": sales so far, what's waiting, today's schedule, low stock */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await getCatalogBySlug(slug);
  if (!catalog) return NextResponse.json({ error: "Catalog not found" }, { status: 404 });

  const auth = await requireCatalogAdmin(request, catalog.id, { allowExpired: true });
  if (!auth.success) return auth.response;

  const [today, settings] = await Promise.all([loadToday(catalog.id), getCatalogSettings(catalog.id)]);
  const display = reportDisplay(getPriceConfig(settings as unknown as Parameters<typeof getPriceConfig>[0]));
  return NextResponse.json({ today, display }, { headers: { "Cache-Control": "no-store" } });
}
