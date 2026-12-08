// Public addresses of a business page and its product pages, in each language. Pure, so the
// server (metadata, sitemap, feed) and the browser (Share, Copy link) build the same links.

import type { Language } from "@/types";

/**
 * The language a page address without ?lang= shows to a visitor with no saved choice and no
 * browser language (search engines): the owner's default, else the first enabled language.
 * Mirrors the fallback at the end of resolveMenuLanguage.
 */
export function baseMenuLanguage(enabled: Language[], defaultLanguage?: string | null): Language {
  const fallback = (defaultLanguage || "").toLowerCase();
  return (enabled as string[]).includes(fallback) ? (fallback as Language) : (enabled[0] ?? "ar");
}

/** /c/<slug>/ and, for a product, /c/<slug>/p/<itemId>/ (site paths, trailing slash) */
export function menuPath(slug: string, itemId?: string | null): string {
  const page = `/c/${encodeURIComponent(slug)}/`;
  return itemId ? `${page}p/${encodeURIComponent(itemId)}/` : page;
}

/**
 * One address per language, so search engines can index the Arabic and the English page: the
 * path in the base language and path?lang=<other> for the other one. Any other query (table
 * numbers from QR codes, ?c= category links) is left out of the canonical address.
 */
export function menuAlternates(slug: string, lang: Language, enabled: Language[], defaultLanguage?: string | null, itemId?: string | null) {
  const base = baseMenuLanguage(enabled, defaultLanguage);
  const path = menuPath(slug, itemId);
  const url = (l: Language) => (l === base ? path : `${path}?lang=${l}`);
  return {
    canonical: url(enabled.includes(lang) ? lang : base),
    languages:
      enabled.length > 1
        ? { ...Object.fromEntries(enabled.map((l) => [l, url(l)])), "x-default": url(base) }
        : undefined,
  };
}
