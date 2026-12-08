import { NextRequest, NextResponse } from "next/server";
import { requireCatalogAdmin } from "@/lib/auth/catalog-admin-middleware";
import { getCatalogBySlug } from "@/lib/catalog/queries";
import { getDb } from "@/lib/db/client";
import { readVariants } from "@/lib/catalog/dish-info";
import { getModule } from "@/lib/modules/resolve";
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from "@/lib/rate-limit/middleware";
import { DESCRIBE_BATCH, describeAvailable, writeDescriptions, type DescribeItem } from "@/lib/ai/describe";

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const blank = (value: unknown) => typeof value !== "string" || !value.trim();

/**
 * POST, two ways:
 * - { item: { name_en, name_ar, category, options, description_en, description_ar } }: text for the
 *   product form, not saved (the owner reviews it and saves).
 * - { ids: [...] } (up to 10): writes the missing descriptions of saved products and saves them
 *   to the draft; a description the owner wrote is never replaced.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await getCatalogBySlug(slug);
  if (!catalog) return NextResponse.json({ error: "Catalog not found" }, { status: 404 });

  const auth = await requireCatalogAdmin(request, catalog.id);
  if (!auth.success) return auth.response;

  if (!describeAvailable()) {
    return NextResponse.json({ error: "AI writing isn't set up on this server yet", code: "ai_not_configured" }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const db = getDb();
  const business = { name: String(catalog.name ?? slug), module: getModule(catalog).id };

  let items: DescribeItem[];
  const saving = Array.isArray(body?.ids);
  if (saving) {
    const ids = [...new Set((body?.ids as unknown[]).filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 64))];
    if (ids.length === 0 || ids.length > DESCRIBE_BATCH) return NextResponse.json({ error: "Choose between 1 and 10 products" }, { status: 400 });
    const result = await db.execute({
      sql: `SELECT m.id, m.name_en, m.name_ar, m.description_en, m.description_ar, m.variants,
                   COALESCE(NULLIF(c.name_en, ''), c.name_ar, '') AS category
            FROM menu_items m LEFT JOIN categories c ON c.id = m.category_id
            WHERE m.catalog_id = ? AND m.id IN (${ids.map(() => "?").join(", ")})`,
      args: [catalog.id, ...ids],
    });
    items = result.rows
      .filter((row) => blank(row.description_en) || blank(row.description_ar))
      .map((row) => ({
        id: String(row.id),
        name_en: String(row.name_en ?? ""),
        name_ar: String(row.name_ar ?? ""),
        category: String(row.category ?? ""),
        options: readVariants(row.variants).map((v) => v.name_en || v.name_ar),
        description_en: String(row.description_en ?? ""),
        description_ar: String(row.description_ar ?? ""),
      }));
    if (items.length === 0) return NextResponse.json({ written: [] });
  } else {
    const item = (body?.item ?? {}) as Record<string, unknown>;
    const draft: DescribeItem = {
      id: "form",
      name_en: text(item.name_en, 200),
      name_ar: text(item.name_ar, 200),
      category: text(item.category, 120),
      options: Array.isArray(item.options) ? item.options.map((o) => text(o, 80)).filter(Boolean).slice(0, 20) : [],
      description_en: text(item.description_en, 1000),
      description_ar: text(item.description_ar, 1000),
    };
    if (!draft.name_en && !draft.name_ar) return NextResponse.json({ error: "Enter the name first, then AI can write the description" }, { status: 400 });
    items = [draft];
  }

  // Each business has its own allowance, wherever its team calls from
  const limit = await checkRateLimit(request, RATE_LIMITS.aiDescribe, catalog.id);
  if (!limit.allowed) return rateLimitResponse(RATE_LIMITS.aiDescribe, limit.resetAt);

  let written;
  try {
    written = await writeDescriptions(business, items);
  } catch (error) {
    console.error("AI descriptions failed:", error);
    return NextResponse.json({ error: "The AI couldn't write descriptions right now. Please try again." }, { status: 502 });
  }
  if (written.length === 0) return NextResponse.json({ error: "The AI couldn't write descriptions right now. Please try again." }, { status: 502 });

  if (!saving) return NextResponse.json({ description: written[0] });

  // Only empty fields are filled, checked again in the update in case the owner just typed one
  const byId = new Map(items.map((item) => [item.id, item]));
  const saved = written.map((entry) => {
    const before = byId.get(entry.id);
    return {
      id: entry.id,
      description_en: before && blank(before.description_en) ? entry.description_en : "",
      description_ar: before && blank(before.description_ar) ? entry.description_ar : "",
    };
  }).filter((entry) => entry.description_en || entry.description_ar);
  if (saved.length > 0) {
    await db.batch(
      saved.map((entry) => ({
        sql: `UPDATE menu_items SET
                description_en = CASE WHEN ? != '' AND COALESCE(TRIM(description_en), '') = '' THEN ? ELSE description_en END,
                description_ar = CASE WHEN ? != '' AND COALESCE(TRIM(description_ar), '') = '' THEN ? ELSE description_ar END,
                updated_at = datetime('now')
              WHERE id = ? AND catalog_id = ?`,
        args: [entry.description_en, entry.description_en, entry.description_ar, entry.description_ar, entry.id, catalog.id],
      })),
      "write"
    );
  }
  return NextResponse.json({ written: saved });
}
