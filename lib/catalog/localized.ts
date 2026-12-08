// Item, category and business text in the language a page is shown in.

import type { Language } from "@/types";

/**
 * Pick the localized field (name_ar / name_en), falling back to English then Arabic. Only
 * Arabic and English are read; any other language falls back the same way.
 */
export function localized(record: object, field: string, lang: Language): string {
  const fields = record as Record<string, unknown>;
  const own = lang === "ar" || lang === "en" ? (fields[`${field}_${lang}`] as string) : "";
  return (
    own ||
    (fields[`${field}_en`] as string) ||
    (fields[`${field}_ar`] as string) ||
    (fields[field] as string) ||
    ""
  );
}
