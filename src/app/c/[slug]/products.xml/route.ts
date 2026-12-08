// The shop's product feed, for Google Merchant Center and Meta Commerce Manager to fetch on a
// schedule (lib/catalog/product-feed.ts). Always the published products with live stock, never
// a draft. /c/<slug>/products.xml in the page's base language, ?lang=ar|en for the other.

import type { NextRequest } from "next/server";
import { getFullCatalogData } from "@/lib/catalog/queries";
import { baseMenuLanguage } from "@/lib/catalog/addresses";
import { buildProductFeed } from "@/lib/catalog/product-feed";
import { getPriceConfig } from "@/lib/catalog/price";
import { getModule, moduleInfo } from "@/lib/modules/resolve";
import { getBaseUrl } from "@/lib/utils/base-url";
import { localized } from "@/lib/catalog/localized";
import { getMenuLanguages } from "../_lib/locale";

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getFullCatalogData(slug);
  // Shops only, and only while the page itself is online
  if (!data || data.isExpired || getModule(data.catalog).id !== "shop") {
    return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const { catalog, settings, categories, menuItems } = data;
  const enabled = getMenuLanguages(settings?.enabled_languages, data.subscription);
  const asked = request.nextUrl.searchParams.get("lang")?.toLowerCase();
  const lang = enabled.find((l) => l === asked) ?? baseMenuLanguage(enabled, settings?.default_language);

  const { xml } = buildProductFeed({
    siteUrl: getBaseUrl(request),
    slug: catalog.slug,
    shopName: localized(catalog, "name", lang) || catalog.name,
    lang,
    enabledLanguages: enabled,
    defaultLanguage: settings?.default_language,
    categories,
    items: menuItems as unknown as Record<string, unknown>[],
    trackStock: moduleInfo(catalog).addons.includes("stock"),
    priceConfig: getPriceConfig(settings),
  });

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      // Google and Meta fetch at most hourly; stock changes are picked up on their next fetch
      "Cache-Control": "public, max-age=900",
      // A feed for services to read, not a page for search results
      "X-Robots-Tag": "noindex",
    },
  });
}
