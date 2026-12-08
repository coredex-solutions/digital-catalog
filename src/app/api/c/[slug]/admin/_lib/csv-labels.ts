import { getDictionary } from "@/app/c/[slug]/_lib/i18n";

const PAY_LABELS = {
  en: { cash: "Cash", card: "Card", whish: "Whish", omt: "OMT" },
  ar: { cash: "نقداً", card: "بطاقة", whish: "Whish", omt: "OMT" },
};

const ORDER_TYPES = ["dine_in", "takeaway", "delivery", "pickup", "at_location", "home_visit", "stay"];

/** Order types and payment methods in the owner's language, for the orders spreadsheet (salesCsv) */
export function csvLabels(lang: "en" | "ar", moduleId: Parameters<typeof getDictionary>[1]): Record<string, string> {
  const words = getDictionary(lang, moduleId) as unknown as Record<string, string>;
  const labels: Record<string, string> = { ...PAY_LABELS[lang] };
  for (const type of ORDER_TYPES) {
    if (typeof words[type] === "string") labels[type] = words[type];
  }
  return labels;
}
