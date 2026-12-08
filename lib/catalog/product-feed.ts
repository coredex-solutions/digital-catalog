// The shop's products as a data feed: RSS 2.0 with Google's g: fields, the format Google
// Merchant Center reads and Meta's Commerce Manager also accepts (catalog ads on Instagram and
// Facebook, the WhatsApp Business catalog). Both fetch it from a URL on a schedule, so prices and
// stock there follow the shop without the owner doing anything.
//
// One entry per product, priced and stocked exactly as its product page shows it (see
// product-offer.ts). Options are not sent as separate variants: Google and Meta group variants by
// a size or colour attribute, and an option here is just a name. Products without a photo are
// left out, since both refuse them; the dashboard says how many.

import { baseMenuLanguage, menuAlternates } from "./addresses";
import { localized } from "./localized";
import type { PriceConfig } from "./price";
import { feedPrice, productOffer } from "./product-offer";
import type { Language } from "@/types";

export interface FeedInput {
  siteUrl: string;
  slug: string;
  shopName: string;
  lang: Language;
  enabledLanguages: Language[];
  defaultLanguage: string | null | undefined;
  categories: { id: string; name_en?: string | null; name_ar?: string | null }[];
  items: Record<string, unknown>[];
  trackStock: boolean;
  priceConfig: PriceConfig;
}

export interface FeedSummary {
  /** Products in the feed */
  included: number;
  /** Published products left out because they have no photo */
  withoutPhoto: number;
}

// Characters XML 1.0 can't carry at all (control characters other than tab and line breaks)
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

export function xmlText(value: string): string {
  return value
    .replace(INVALID_XML, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Photos uploaded to storage are absolute already; demo photos are site paths */
function absoluteUrl(siteUrl: string, url: unknown): string | null {
  if (typeof url !== "string" || !url) return null;
  if (url.startsWith("/")) return `${siteUrl}${url}`;
  return /^https?:\/\//.test(url) ? url : null;
}

/** The feed's entries in menu order, with what was left out. Pure. */
export function buildProductFeed(input: FeedInput): { xml: string; summary: FeedSummary } {
  const { siteUrl, slug, shopName, lang, enabledLanguages, defaultLanguage, trackStock, priceConfig } = input;
  const categoryName = new Map(input.categories.map((c) => [c.id, localized(c, "name", lang)]));
  const entries: string[] = [];
  let withoutPhoto = 0;

  for (const item of input.items) {
    const id = String(item.id ?? "");
    if (!id) continue;
    const image = absoluteUrl(siteUrl, item.image_url);
    if (!image) {
      withoutPhoto++;
      continue;
    }
    const name = localized(item, "name", lang).trim();
    if (!name) continue;
    const category = categoryName.get(String(item.category_id ?? "")) || "";
    // Both services require a description; without one, say what the product is and where it's from
    const description = localized(item, "description", lang).trim() || [name, category, shopName].filter(Boolean).join(" · ");
    const offer = productOffer(item, trackStock, priceConfig);
    const link = `${siteUrl}${menuAlternates(slug, lang, enabledLanguages, defaultLanguage, id).canonical}`;

    const fields: [string, string][] = [
      ["g:id", id],
      ["g:title", clip(name, 150)],
      ["g:description", clip(description, 5000)],
      ["g:link", link],
      ["g:image_link", image],
      ["g:availability", offer.inStock ? "in_stock" : "out_of_stock"],
      // On sale: the regular price is the crossed-out one, the sale price what the page charges
      ["g:price", feedPrice(offer.wasPrice ?? offer.price)],
      ...(offer.wasPrice ? ([["g:sale_price", feedPrice(offer.price)]] as [string, string][]) : []),
      ["g:condition", "new"],
      // No brand is recorded per product: the shop's own name, as stores without one do
      ["g:brand", clip(shopName, 70)],
      // No barcodes are recorded either, so the products are not matched to a catalogue
      ["g:identifier_exists", "no"],
      ...(category ? ([["g:product_type", clip(category, 750)]] as [string, string][]) : []),
    ];
    entries.push(`<item>\n${fields.map(([tag, value]) => `  <${tag}>${xmlText(value)}</${tag}>`).join("\n")}\n</item>`);
  }

  const channelLink = `${siteUrl}${menuAlternates(slug, lang, enabledLanguages, defaultLanguage).canonical}`;
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "<channel>",
    `<title>${xmlText(shopName)}</title>`,
    `<link>${xmlText(channelLink)}</link>`,
    `<description>${xmlText(shopName)}</description>`,
    ...entries,
    "</channel>",
    "</rss>",
    "",
  ].join("\n");

  return { xml, summary: { included: entries.length, withoutPhoto } };
}

/** Where the feed is fetched from, in one language (the base language needs no ?lang=) */
export function feedUrl(siteUrl: string, slug: string, lang: Language, enabledLanguages: Language[], defaultLanguage: string | null | undefined): string {
  const path = `${siteUrl}/c/${encodeURIComponent(slug)}/products.xml`;
  return lang === baseMenuLanguage(enabledLanguages, defaultLanguage) ? path : `${path}?lang=${lang}`;
}
