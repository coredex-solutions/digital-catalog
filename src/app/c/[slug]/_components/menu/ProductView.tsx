"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ShoppingBag } from "lucide-react";
import { menuPath } from "@/lib/catalog/addresses";
import { useCatalog } from "../../_providers/CatalogProvider";
import { localized } from "../../_lib/i18n";
import { CurrencyNote } from "./CurrencyNote";
import { useItemDetails } from "./ItemDetails";
import { LanguageToggle } from "./LanguageToggle";
import { MenuImage } from "./MenuImage";
import { MenuSheets } from "./MenuView";
import { PoweredBy } from "./PoweredBy";

/**
 * One item's own page (/c/<slug>/p/<id>/): the link a business shares for one product, and the
 * page Google and Meta send shoppers to from the product feed. The same details and order
 * controls as the item sheet, with the business's name to go back to everything else. The add
 * button stays in thumb reach at the bottom, so the basket is opened from the top bar instead.
 */
export function ProductView({ itemId }: { itemId: string }) {
  const { catalog, menuItems, lang, t, orderingEnabled, cartItemCount, openSheet, activeSheet } = useCatalog();
  const item = menuItems.find((i) => i.id === itemId) ?? null;
  const { body, footer } = useItemDetails(item, item?.id ?? null, { heading: "h1" });
  const shopName = localized(catalog, "name", lang) || catalog.name;
  const Back = lang === "ar" ? ArrowRight : ArrowLeft;
  const home = menuPath(catalog.slug);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-menu-line bg-menu-bg/95 backdrop-blur">
        <div className="mx-auto flex min-h-14 max-w-xl items-center gap-2 px-2">
          <Link href={home} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-menu-ink hover:bg-menu-raised" aria-label={t.backToPage}>
            <Back className="h-5 w-5" aria-hidden />
          </Link>
          <Link href={home} className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-control bg-menu-surface">
              {catalog.logo_url ? (
                <MenuImage src={catalog.logo_url} alt="" fill sizes="32px" className="object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center bg-brand text-sm font-semibold text-brand-fg" aria-hidden>
                  {shopName.charAt(0)}
                </span>
              )}
            </span>
            <span className="truncate font-semibold">{shopName}</span>
          </Link>
          <LanguageToggle />
          {orderingEnabled && cartItemCount > 0 && (
            <button
              type="button"
              onClick={() => openSheet("cart")}
              className="relative me-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-menu-ink hover:bg-menu-raised"
              aria-label={`${t.viewOrder} · ${t.items(cartItemCount)}`}
            >
              <ShoppingBag className="h-5 w-5" aria-hidden />
              <span className="absolute end-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold tabular-nums text-brand-fg" aria-hidden>
                {cartItemCount}
              </span>
            </button>
          )}
        </div>
      </header>

      <main className={`mx-auto max-w-xl px-4 ${footer ? "pb-28" : "pb-12"}`}>
        {body}
        <CurrencyNote className="mt-4" />

        <Link
          href={home}
          className="mt-8 flex min-h-12 w-full items-center justify-center rounded-control border border-menu-line bg-menu-surface px-4 font-semibold text-menu-ink hover:border-menu-input-border"
        >
          {t.viewMenu}
        </Link>
        <PoweredBy className="mt-12" />
      </main>

      {footer && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-menu-line bg-menu-surface px-4 pt-3 pb-safe" aria-hidden={activeSheet !== null}>
          <div className="mx-auto max-w-xl">{footer}</div>
        </div>
      )}
      <MenuSheets />
    </>
  );
}
