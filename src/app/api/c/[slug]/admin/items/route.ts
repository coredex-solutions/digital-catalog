import { NextRequest, NextResponse } from "next/server";
import { requireCatalogAdmin } from "@/lib/auth/catalog-admin-middleware";
import { getCatalogBySlug } from "@/lib/catalog/queries";
import { getDb } from "@/lib/db/client";
import type { InValue } from "@libsql/client";
import { parseItemCurrency, parseItemPrice } from "@/lib/catalog/price";
import {
  allergensToDb,
  dietaryToDb,
  lowestVariantPrice,
  parseAllergensInput,
  parseDietaryInput,
  parseVariantsInput,
  readDishInfo,
  variantsToDb,
} from "@/lib/catalog/dish-info";
import { PLAN_CONFIG } from "@/lib/plans";
import { planReorder } from "@/lib/catalog/reorder";
import { parseItemExtras } from "@/lib/catalog/item-extras";
import { planItemStock } from "@/lib/catalog/option-stock";
import { planCosts, readOptionCosts, seesCosts } from "@/lib/catalog/costs";
import { saveCostStatement } from "@/lib/catalog/costs-store";
import { getModule } from "@/lib/modules/resolve";
import { v4 as uuidv4 } from "uuid";

// GET: List all items for this catalog
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const { searchParams } = new URL(request.url);
  const categoryId = searchParams.get("category_id");

  const catalog = await getCatalogBySlug(slug);
  if (!catalog) {
    return NextResponse.json({ error: "Catalog not found" }, { status: 404 });
  }

  const auth = await requireCatalogAdmin(request, catalog.id);
  if (!auth.success) return auth.response;

  const db = getDb();

  // Costs only for the owner
  const withCosts = seesCosts(auth.admin.role);
  let sql = `
    SELECT m.*, COALESCE(NULLIF(c.name_en, ''), c.name_ar) as category_name${
      withCosts ? ", ic.cost AS cost, ic.currency AS cost_currency, ic.option_costs AS option_costs" : ""
    }
    FROM menu_items m
    LEFT JOIN categories c ON c.id = m.category_id
    ${withCosts ? "LEFT JOIN item_costs ic ON ic.item_id = m.id AND ic.catalog_id = m.catalog_id" : ""}
    WHERE m.catalog_id = ?
  `;
  const args: InValue[] = [catalog.id];

  if (categoryId) {
    sql += " AND m.category_id = ?";
    args.push(categoryId);
  }

  // Same order as the guest menu (lib/catalog/publishing.ts)
  sql += " ORDER BY m.display_order ASC, m.id ASC";

  const result = await db.execute({ sql, args });

  // Options, dietary tags, allergens and option costs are stored as JSON text; send them parsed
  const items = result.rows.map((row) => ({ ...row, ...readDishInfo(row), ...(withCosts ? { option_costs: readOptionCosts(row.option_costs) } : {}) }));

  return NextResponse.json({ items });
}

// POST: Create a new item
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  const catalog = await getCatalogBySlug(slug);
  if (!catalog) {
    return NextResponse.json({ error: "Catalog not found" }, { status: 404 });
  }

  const auth = await requireCatalogAdmin(request, catalog.id);
  if (!auth.success) return auth.response;

  try {
    const body = await request.json();
    const {
      category_id,
      name_ar,
      name_en,
      description_ar,
      description_en,
      price,
      currency = "USD",
      image_url,
      is_featured = false,
    } = body;

    const variants = parseVariantsInput(body.variants);
    if (!variants.ok) return NextResponse.json({ error: variants.error }, { status: 400 });
    const dietary = parseDietaryInput(body.dietary);
    if (!dietary.ok) return NextResponse.json({ error: dietary.error }, { status: 400 });
    // Omitted means not checked: allergens stay unknown until the owner verifies them
    const allergens = parseAllergensInput(body.allergens === undefined ? null : body.allergens);
    if (!allergens.ok) return NextResponse.json({ error: allergens.error }, { status: 400 });
    // Stock, SKU, old price and duration (shops and services)
    const extras = parseItemExtras(body);
    if (!extras.ok) return NextResponse.json({ error: extras.error }, { status: 400 });
    // Stock counted per option: one count per option, sent with the options; the item's stock is their sum
    let optionStock: { stock_qty: number | null; variant_stock: string | null } | null = null;
    if (body.stock_by_option === true) {
      const plan = planItemStock({
        optionIds: variants.value.map((v) => v.id),
        optionsChanged: true,
        current: { stock_qty: null, variant_stock: null },
        request: {
          byOption: true,
          optionCounts: Array.isArray(body.variants) ? body.variants.map((v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>).stock : undefined)) : [],
          stockQty: null,
        },
      });
      if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: 400 });
      optionStock = plan.write;
    }

    // What it costs the business (goods only): one cost, or one per option, sent with the options.
    // Only the owner's form has costs: anyone else's are ignored
    let costs: { cost: number | null; option_costs: Record<string, number> | null } | null = null;
    if (body.cost !== undefined && getModule(catalog).itemFields.cost && seesCosts(auth.admin.role)) {
      const plan = planCosts(
        { cost: body.cost, optionCosts: Array.isArray(body.variants) ? body.variants.map((v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>).cost : undefined)) : [] },
        variants.value.map((v) => v.id)
      );
      if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: 400 });
      if (plan.value.cost !== null || plan.value.option_costs !== null) costs = plan.value;
    }

    // With options, the item's price is the cheapest option (for sorting and "from" prices)
    const lowest = lowestVariantPrice(variants.value);

    // A name in at least one language; the other stays empty (the guest menu falls back to it)
    const nameEn = typeof name_en === "string" ? name_en.trim() : "";
    const nameAr = typeof name_ar === "string" ? name_ar.trim() : "";
    if (!category_id || (!nameEn && !nameAr) || (price === undefined && lowest === null)) {
      return NextResponse.json(
        { error: "Category, name, and price are required" },
        { status: 400 }
      );
    }

    const parsedPrice = lowest ?? parseItemPrice(price);
    if (parsedPrice === null) {
      return NextResponse.json(
        { error: "Price must be a number of 0 or more" },
        { status: 400 }
      );
    }
    const parsedCurrency = parseItemCurrency(currency);
    if (parsedCurrency === null) {
      return NextResponse.json(
        { error: "Currency must be USD or LBP" },
        { status: 400 }
      );
    }

    const db = getDb();

    // Verify category belongs to this catalog
    const categoryCheck = await db.execute({
      sql: "SELECT id FROM categories WHERE id = ? AND catalog_id = ?",
      args: [category_id, catalog.id],
    });

    if (categoryCheck.rows.length === 0) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 }
      );
    }

    // Enforce the plan's item limit (Essential's limit when no subscription row has one)
    const limitResult = await db.execute({
      sql: `
        SELECT
          (SELECT COUNT(*) FROM menu_items WHERE catalog_id = ?) as current_count,
          (SELECT max_items FROM catalog_subscriptions WHERE catalog_id = ? AND is_active = 1) as max_allowed
      `,
      args: [catalog.id, catalog.id],
    });
    const currentCount = Number(limitResult.rows[0]?.current_count || 0);
    const maxAllowed = Number(limitResult.rows[0]?.max_allowed ?? 0) || PLAN_CONFIG.essential.limits.max_items;
    if (currentCount >= maxAllowed) {
      return NextResponse.json(
        { error: `Item limit reached for your plan (${maxAllowed}). Upgrade to add more.`, current: currentCount, max: maxAllowed },
        { status: 403 }
      );
    }

    // Get max display order
    const maxOrderResult = await db.execute({
      sql: "SELECT MAX(display_order) as max_order FROM menu_items WHERE catalog_id = ? AND category_id = ?",
      args: [catalog.id, category_id],
    });
    const nextOrder = (Number(maxOrderResult.rows[0]?.max_order) || 0) + 1;

    const id = uuidv4();

    // The option columns are only written when used, so plain dishes can still be created on
    // a database that hasn't run migration 20261010_dish_options yet
    const extraColumns: string[] = [];
    const extraArgs: (string | number | null)[] = [];
    if (variants.value.length > 0) {
      extraColumns.push("variants");
      extraArgs.push(variantsToDb(variants.value));
    }
    if (dietary.value.length > 0) {
      extraColumns.push("dietary");
      extraArgs.push(dietaryToDb(dietary.value));
    }
    if (allergens.value !== null) {
      extraColumns.push("allergens");
      extraArgs.push(allergensToDb(allergens.value));
    }
    for (const [column, value] of Object.entries(extras.value)) {
      if (value === null || value === undefined) continue;
      if (column === "stock_qty" && optionStock) continue;
      extraColumns.push(column);
      extraArgs.push(value);
    }
    if (optionStock) {
      extraColumns.push("stock_qty", "variant_stock");
      extraArgs.push(optionStock.stock_qty, optionStock.variant_stock);
    }
    const extraSql = extraColumns.map((c) => `, ${c}`).join("");
    const extraValues = extraColumns.map(() => ", ?").join("");

    const insertItem = {
      sql: `
        INSERT INTO menu_items (
          id, catalog_id, category_id, name_ar, name_en, name_fr,
          description_ar, description_en, description_fr,
          price, currency, image_url, display_order, is_active, is_featured,
          created_at, updated_at${extraSql}
        )
        VALUES (?, ?, ?, ?, ?, '', ?, ?, NULL, ?, ?, ?, ?, 1, ?, datetime('now'), datetime('now')${extraValues})
      `,
      args: [
        id,
        catalog.id,
        category_id,
        nameAr,
        nameEn,
        description_ar || null,
        description_en || null,
        parsedPrice,
        parsedCurrency,
        image_url || null,
        nextOrder,
        is_featured ? 1 : 0,
        ...extraArgs,
      ],
    };
    // The item and its costs together
    if (costs) await db.batch([insertItem, saveCostStatement(catalog.id, id, parsedCurrency, costs)], "write");
    else await db.execute(insertItem);

    return NextResponse.json(
      {
        success: true,
        item: {
          id,
          catalog_id: catalog.id,
          category_id,
          name_en: nameEn,
          name_ar: nameAr,
          price: parsedPrice,
          variants: variants.value,
          dietary: dietary.value,
          allergens: allergens.value,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create item error:", error);
    return NextResponse.json(
      { error: "Failed to create item" },
      { status: 500 }
    );
  }
}


// PUT { categoryId, order: [itemId, …] }: the dishes of one category in their new order.
// Like any menu edit, guests see the new order after the next publish.
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const catalog = await getCatalogBySlug(slug);
  if (!catalog) {
    return NextResponse.json({ error: "Catalog not found" }, { status: 404 });
  }

  const auth = await requireCatalogAdmin(request, catalog.id);
  if (!auth.success) return auth.response;

  const body = await request.json().catch(() => null);
  const categoryId = typeof body?.categoryId === "string" ? body.categoryId : "";
  if (!categoryId) {
    return NextResponse.json({ error: "categoryId is required" }, { status: 400 });
  }

  const db = getDb();
  const current = await db.execute({
    sql: "SELECT id, display_order FROM menu_items WHERE catalog_id = ? AND category_id = ?",
    args: [catalog.id, categoryId],
  });
  const plan = planReorder(body?.order, new Map(current.rows.map((r) => [String(r.id), Number(r.display_order) || 0])));
  if (!plan) {
    return NextResponse.json({ error: "The item list changed. Reload the page and try again." }, { status: 409 });
  }

  if (plan.length > 0) {
    await db.batch(
      plan.map(([id, position]) => ({
        sql: "UPDATE menu_items SET display_order = ?, updated_at = datetime('now') WHERE id = ? AND catalog_id = ? AND category_id = ?",
        args: [position, id, catalog.id, categoryId],
      })),
      "write"
    );
  }
  return NextResponse.json({ success: true, changed: plan.length });
}
