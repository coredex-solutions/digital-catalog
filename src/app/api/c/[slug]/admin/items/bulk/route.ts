import { NextRequest, NextResponse } from "next/server";
import { requireCatalogAdmin } from "@/lib/auth/catalog-admin-middleware";
import { getCatalogBySlug } from "@/lib/catalog/queries";
import { applyBulk, parseBulk } from "@/lib/catalog/bulk";

/**
 * POST { ids, action: show|hide|available|sold_out|delete|category|price, category_id?, percent? }:
 * change many products at once (lib/catalog/bulk.ts). All of them change, or none.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await getCatalogBySlug(slug);
  if (!catalog) return NextResponse.json({ error: "Catalog not found" }, { status: 404 });

  const auth = await requireCatalogAdmin(request, catalog.id);
  if (!auth.success) return auth.response;

  const parsed = parseBulk(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const result = await applyBulk(catalog.id, parsed.value);
    if (!result.ok) {
      return result.code === "category_not_found"
        ? NextResponse.json({ error: "Category not found" }, { status: 404 })
        : NextResponse.json({ error: "Some of these products no longer exist. Refresh the page and try again." }, { status: 409 });
    }
    return NextResponse.json({ changed: result.changed });
  } catch (error) {
    console.error("Bulk product change failed:", error);
    return NextResponse.json({ error: "Couldn't change the products. Please try again." }, { status: 500 });
  }
}
