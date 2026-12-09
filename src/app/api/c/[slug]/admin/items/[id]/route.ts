import { NextRequest, NextResponse } from "next/server";
import { requireCatalogAdmin } from "@/lib/auth/catalog-admin-middleware";
import { getCatalogBySlug } from "@/lib/catalog/queries";
import { getDb } from "@/lib/db/client";
import type { InValue } from "@libsql/client";
import { parseItemCurrency, parseItemPrice } from "@/lib/catalog/price";
import { parseItemExtras } from "@/lib/catalog/item-extras";
import {
  allergensToDb,
  dietaryToDb,
  lowestVariantPrice,
  parseAllergensInput,
  parseDietaryInput,
  parseVariantsInput,
  readVariants,
  variantsToDb,
  type DishVariant,
} from "@/lib/catalog/dish-info";
import { planItemStock, readOptionStock, type StockRequest } from "@/lib/catalog/option-stock";
import { planCosts, seesCosts } from "@/lib/catalog/costs";
import { saveCostStatement } from "@/lib/catalog/costs-store";
import { getModule } from "@/lib/modules/resolve";

/** Tries at a save that only tidies per-option stock, when orders keep changing it meanwhile */
const STOCK_ATTEMPTS = 3;

// PUT: Update item
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; id: string }> }
) {
  const { slug, id } = await params;

  const catalog = await getCatalogBySlug(slug);
  if (!catalog) {
    return NextResponse.json({ error: "Catalog not found" }, { status: 404 });
  }

  const auth = await requireCatalogAdmin(request, catalog.id);
  if (!auth.success) return auth.response;

  try {
    const body = await request.json();
    // Each option's stock comes with the option (new options have no id until saved)
    const rawVariants: unknown = body.variants;
    let newVariants: DishVariant[] | null = null;

    // Normalize price and currency before anything is written
    if (body.price !== undefined) {
      const price = parseItemPrice(body.price);
      if (price === null) {
        return NextResponse.json({ error: "Price must be a number of 0 or more" }, { status: 400 });
      }
      body.price = price;
    }
    if (body.currency !== undefined) {
      const currency = parseItemCurrency(body.currency);
      if (currency === null) {
        return NextResponse.json({ error: "Currency must be USD or LBP" }, { status: 400 });
      }
      body.currency = currency;
    }

    // Options, dietary tags and allergens are validated and stored as JSON text. Allergens:
    // null marks them not checked (unknown), an array (even empty) is the owner's verified list.
    if (body.variants !== undefined) {
      const variants = parseVariantsInput(body.variants);
      if (!variants.ok) return NextResponse.json({ error: variants.error }, { status: 400 });
      newVariants = variants.value;
      body.variants = variantsToDb(variants.value);
      // With options, the item's price is the cheapest option (for sorting and "from" prices)
      const lowest = lowestVariantPrice(variants.value);
      if (lowest !== null) body.price = lowest;
    }
    if (body.dietary !== undefined) {
      const dietary = parseDietaryInput(body.dietary);
      if (!dietary.ok) return NextResponse.json({ error: dietary.error }, { status: 400 });
      body.dietary = dietaryToDb(dietary.value);
    }
    if (body.allergens !== undefined) {
      const allergens = parseAllergensInput(body.allergens);
      if (!allergens.ok) return NextResponse.json({ error: allergens.error }, { status: 400 });
      body.allergens = allergensToDb(allergens.value);
    }

    // Stock, SKU, old price and duration (shops and services); null clears
    const extras = parseItemExtras(body);
    if (!extras.ok) return NextResponse.json({ error: extras.error }, { status: 400 });
    Object.assign(body, extras.value);

    const db = getDb();

    // Verify item belongs to this catalog (and read its stock, for the stock rules below)
    const readCurrent = () =>
      db.execute({ sql: "SELECT id, stock_qty, variant_stock, variants, currency FROM menu_items WHERE id = ? AND catalog_id = ?", args: [id, catalog.id] });
    const check = await readCurrent();

    if (check.rows.length === 0) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    // Stock is only sent when the owner changed it in the form. Counts per option travel with the
    // options; `stock_seen` is what the form showed, so an order that came in meanwhile isn't
    // overwritten without the owner seeing it.
    const stockSent = body.stock_by_option !== undefined || body.stock_qty !== undefined;
    const stockRequest: StockRequest | null = stockSent
      ? {
          byOption: body.stock_by_option === true,
          optionCounts: Array.isArray(rawVariants) ? rawVariants.map((v) => (v && typeof v === "object" ? (v as Record<string, unknown>).stock : undefined)) : [],
          stockQty: body.stock_qty === undefined ? null : (body.stock_qty as number | null),
        }
      : null;
    const seen =
      stockSent && body.stock_seen && typeof body.stock_seen === "object"
        ? {
            stock_qty: body.stock_seen.stock_qty == null ? null : Number(body.stock_seen.stock_qty),
            variant_stock: typeof body.stock_seen.variant_stock === "string" ? body.stock_seen.variant_stock : null,
          }
        : null;

    // A moved item must stay inside this catalog's own categories
    if (body.category_id !== undefined) {
      const categoryCheck = await db.execute({
        sql: "SELECT id FROM categories WHERE id = ? AND catalog_id = ?",
        args: [body.category_id, catalog.id],
      });
      if (categoryCheck.rows.length === 0) {
        return NextResponse.json({ error: "Category not found" }, { status: 404 });
      }
    }

    // Renaming may not leave the dish without a name in both languages
    const blank = (value: unknown) => typeof value !== "string" || !value.trim();
    if (body.name_en !== undefined && body.name_ar !== undefined && blank(body.name_en) && blank(body.name_ar)) {
      return NextResponse.json({ error: "Enter a name in Arabic or English" }, { status: 400 });
    }

    // Build update query dynamically
    const updates: string[] = [];
    const args: InValue[] = [];

    const fields = [
      "category_id",
      "name_ar",
      "name_en",
      "description_ar",
      "description_en",
      "price",
      "currency",
      "image_url",
      "is_active",
      "is_featured",
      "is_available",
      "variants",
      "dietary",
      "allergens",
      "sku",
      "compare_at_price",
      "duration_minutes",
      "unit_count",
      "max_guests",
      "weekend_price",
    ];
    const VALIDATED = ["variants", "dietary", "allergens", "sku", "compare_at_price", "duration_minutes", "unit_count", "max_guests", "weekend_price"];

    for (const field of fields) {
      // Already validated and converted; null clears them (allergens: null = not checked)
      if (VALIDATED.includes(field)) {
        if (body[field] !== undefined) {
          updates.push(`${field} = ?`);
          args.push(body[field]);
        }
        continue;
      }
      if (body[field] !== undefined) {
        updates.push(`${field} = ?`);
        if (field === "is_active" || field === "is_featured" || field === "is_available") {
          args.push(body[field] ? 1 : 0);
        } else if (field === "image_url" && !body[field]) {
          args.push(null);
        } else {
          args.push(body[field]);
        }
      }
    }

    // What it costs the business (goods only), when the form sends it: one cost, or one per option
    // (sent with the options; without options in the body, the options' saved costs stay).
    // Only the owner's form has costs: anyone else's are ignored, and an editor's changes keep them
    let costs: { cost: number | null; option_costs?: Record<string, number> | null } | null = null;
    if (body.cost !== undefined && getModule(catalog).itemFields.cost && seesCosts(auth.admin.role)) {
      const optionIds = (newVariants ?? readVariants(check.rows[0].variants)).map((v) => v.id);
      if (newVariants === null && optionIds.length > 0) costs = { cost: null };
      else {
        const plan = planCosts(
          { cost: body.cost, optionCosts: Array.isArray(rawVariants) ? rawVariants.map((v) => (v && typeof v === "object" ? (v as Record<string, unknown>).cost : undefined)) : [] },
          optionIds
        );
        if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: 400 });
        costs = plan.value;
      }
    }

    if (updates.length === 0 && !stockSent && !costs) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    // A photo the owner uploads is a real photo: drop the "Illustrative" label when the image
    // changes (SQLite evaluates image_url here with its value before this update)
    if (body.image_url !== undefined) {
      updates.push("image_is_illustrative = CASE WHEN image_url IS ? THEN image_is_illustrative ELSE 0 END");
      args.push(body.image_url || null);
    }

    updates.push("updated_at = datetime('now')");

    let current = check.rows[0];
    for (let attempt = 1; ; attempt++) {
      const optionIds = (newVariants ?? readVariants(current.variants)).map((v) => v.id);
      const before = readVariants(current.variants).map((v) => v.id);
      const plan = planItemStock({
        optionIds,
        optionsChanged: newVariants !== null && (optionIds.length !== before.length || optionIds.some((o) => !before.includes(o))),
        current: { stock_qty: current.stock_qty == null ? null : Number(current.stock_qty), variant_stock: readOptionStock(current.variant_stock) },
        request: stockRequest,
      });
      if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: 400 });

      const stockSql = plan.write ? ", stock_qty = ?, variant_stock = ?" : "";
      const stockArgs: InValue[] = plan.write ? [plan.write.stock_qty, plan.write.variant_stock] : [];
      // Written only while stock is still what the owner saw, or (tidying only) what was just read
      const guardSource = seen ?? (plan.write && !stockSent ? { stock_qty: current.stock_qty, variant_stock: current.variant_stock } : null);
      const guard = guardSource ? " AND stock_qty IS ? AND variant_stock IS ?" : "";
      const guardArgs: InValue[] = guardSource ? [guardSource.stock_qty as InValue, guardSource.variant_stock as InValue] : [];

      const result = await db.execute({
        sql: `UPDATE menu_items SET ${updates.join(", ")}${stockSql} WHERE id = ? AND catalog_id = ?${guard}`,
        args: [...args, ...stockArgs, id, catalog.id, ...guardArgs],
      });
      if (result.rowsAffected > 0) break;

      const fresh = (await readCurrent()).rows[0];
      if (!fresh) return NextResponse.json({ error: "Item not found" }, { status: 404 });
      if (seen) {
        // An order (or a teammate) changed the stock while the form was open: nothing is saved
        return NextResponse.json(
          {
            error: "The stock changed while you were editing. Check the new numbers and save again.",
            code: "stock_changed",
            current: { stock_qty: fresh.stock_qty ?? null, variant_stock: fresh.variant_stock ?? null },
          },
          { status: 409 }
        );
      }
      if (attempt >= STOCK_ATTEMPTS) {
        return NextResponse.json({ error: "Couldn't save the changes. Please try again." }, { status: 409 });
      }
      current = fresh;
    }

    // Costs are private and live (never published), so they're saved on their own
    if (costs) {
      const currency = typeof body.currency === "string" ? body.currency : String(check.rows[0].currency || "USD");
      await db.execute(saveCostStatement(catalog.id, id, currency, costs));
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update item error:", error);
    return NextResponse.json({ error: "Failed to update item" }, { status: 500 });
  }
}

// DELETE: Delete item
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; id: string }> }
) {
  const { slug, id } = await params;

  const catalog = await getCatalogBySlug(slug);
  if (!catalog) {
    return NextResponse.json({ error: "Catalog not found" }, { status: 404 });
  }

  const auth = await requireCatalogAdmin(request, catalog.id);
  if (!auth.success) return auth.response;

  const db = getDb();

  const result = await db.execute({
    sql: "DELETE FROM menu_items WHERE id = ? AND catalog_id = ?",
    args: [id, catalog.id],
  });

  if (result.rowsAffected === 0) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}

