"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { useCatalog } from "../../../../_providers/CatalogProvider";
import { LanguageToggle } from "../../../../_components/menu/LanguageToggle";
import { InvoiceDocument, INVOICE_CSS, sellerFrom, type InvoiceData } from "../../../../_components/invoice/InvoiceDocument";
import type { InvoiceConfig } from "@/lib/orders/invoice";

const copy = {
  en: { back: "Back to your order", print: "Print or save as PDF" },
  ar: { back: "العودة إلى طلبك", print: "طباعة أو حفظ كملف PDF" },
};

export function InvoiceView({
  data,
  config,
  token,
}: {
  data: Omit<InvoiceData, "type_label"> & { order_type: string | null };
  config: InvoiceConfig;
  token: string;
}) {
  const { catalog, contact, lang, t } = useCatalog();
  const words = t as unknown as Record<string, string>;
  const c = copy[lang === "ar" ? "ar" : "en"];
  const docLang = lang === "ar" ? "ar" : "en";
  const { order_type, ...rest } = data;

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-16 pt-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={`/c/${catalog.slug}/order/${token}/`}
          className="inline-flex min-h-11 items-center gap-2 rounded-control pe-3 text-sm font-semibold text-menu-muted hover:text-menu-ink"
        >
          <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          {c.back}
        </Link>
        <LanguageToggle />
      </div>
      <button
        type="button"
        onClick={() => window.print()}
        className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-control bg-brand px-4 font-semibold text-brand-fg"
      >
        <Printer className="h-5 w-5" aria-hidden />
        {c.print}
      </button>
      <div className="invoice-print mt-4 overflow-x-auto rounded-[20px] bg-white shadow-menu-sm">
        <InvoiceDocument
          lang={docLang}
          config={config}
          seller={sellerFrom(catalog as unknown as Record<string, unknown>, contact as unknown as Record<string, unknown> | null, docLang)}
          data={{ ...rest, type_label: order_type ? words[order_type] ?? null : null }}
        />
      </div>
      <style>{INVOICE_CSS}</style>
    </main>
  );
}
