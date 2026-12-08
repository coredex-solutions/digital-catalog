"use client";

import { MenuImage, imageLoading } from "./MenuImage";
import { Check, CircleSlash, Share2, Users } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatPrice } from "@/lib/catalog/price";
import { menuAlternates } from "@/lib/catalog/addresses";
import { cartQuantityOf, needsVariant, optionLeft, remainingFor, useCatalog, type MenuItem } from "../../_providers/CatalogProvider";
import { ItemFacts, LOW_STOCK, WasPrice } from "./ItemMeta";
import { allergenLabel, dietaryLabel, lowestVariantPrice, variantName } from "@/lib/catalog/dish-info";
import { localized } from "../../_lib/i18n";
import { trackViewContent } from "../../_lib/tracking";
import { Price } from "./Price";
import { QuantityStepper } from "./QuantityStepper";
import { freeFor } from "./stay-availability";
import { stayLinePrice, stayNights } from "@/lib/orders/stays";

/** The product's own page in the language it is being shown in */
export function useProductUrl(item: MenuItem | null): string | null {
  const { catalog, lang, enabledLanguages, settings } = useCatalog();
  if (!item || typeof window === "undefined") return null;
  return `${window.location.origin}${menuAlternates(catalog.slug, lang, enabledLanguages, settings?.default_language, item.id).canonical}`;
}

/** Share the product's page (the phone's share menu), or copy its link where there is none */
export function ShareButton({ item, name }: { item: MenuItem; name: string }) {
  const { t } = useCatalog();
  const url = useProductUrl(item);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const share = async () => {
    if (!url) return;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: name, url });
        return;
      } catch (error) {
        // Closing the share menu is not an error; anything else falls back to copying
        if ((error as DOMException)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      // No clipboard either (old browser, insecure page): nothing more to offer
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      className="-me-2 flex h-11 shrink-0 items-center gap-1.5 rounded-control px-3 text-sm font-medium text-menu-muted transition-colors hover:bg-menu-raised hover:text-menu-ink"
    >
      {copied ? <Check className="h-4 w-4" aria-hidden /> : <Share2 className="h-4 w-4" aria-hidden />}
      <span aria-live="polite">{copied ? t.linkCopied : t.share}</span>
    </button>
  );
}

/**
 * One item's details and its add-to-order controls, shared by the item sheet on the business
 * page and the item's own page (/c/<slug>/p/<id>/). `openKey` changes each time the item is
 * shown anew (null while hidden): the form starts over and the view is counted for ads.
 */
export function useItemDetails(item: MenuItem | null, openKey: string | null, options: { onAdded?: () => void; heading: "h1" | "p" }): {
  name: string;
  body: ReactNode;
  footer: ReactNode | undefined;
} {
  const { lang, t, addToCart, cart, orderingEnabled, priceConfig, addons, module, stay, stayAvailability, stayLoading, openDates } = useCatalog();
  const showDietary = addons.includes("dietary");
  const inCart = item ? cartQuantityOf(cart, item.id) : 0;

  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  // No option is preselected: the guest chooses, so the price they see is the one they pick
  const [variantId, setVariantId] = useState<string | null>(null);

  // Reset the form each time an item is opened. A different special request becomes its own
  // line in the order; the same one adds to the existing line.
  const [formFor, setFormFor] = useState(openKey);
  if (openKey !== formFor) {
    setFormFor(openKey);
    if (openKey) {
      setQuantity(1);
      setNote("");
      setVariantId(null);
    }
  }

  // The business's own ad tracking: which product was looked at (matches the product feed's ids)
  useEffect(() => {
    if (openKey && item) trackViewContent({ id: item.id, name: item.name_en || item.name_ar });
    // Once per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey]);

  if (!item) return { name: "", body: null, footer: undefined };

  const name = localized(item, "name", lang);
  const description = localized(item, "description", lang);
  const soldOut = item.is_available === false;
  const hasOptions = needsVariant(item);
  const variant = hasOptions ? item.variants!.find((v) => v.id === variantId) : undefined;
  const unitPrice = variant ? variant.price : item.price;
  // Stays: the whole stay for the chosen dates, and how many of this room are free for them
  const nights = module.nights && stay ? stayNights(stay.checkIn, stay.checkOut) : null;
  const stayPrice = nights ? stayLinePrice(item, unitPrice, nights) : null;
  const freeRooms = nights ? freeFor(stayAvailability, item.id, item.unit_count ?? 1, nights) : null;
  const lineTotal = formatPrice((stayPrice ?? unitPrice) * quantity, item.currency, priceConfig, lang);
  const canAdd = !hasOptions || !!variant;
  const fromPrice = lowestVariantPrice(item.variants);
  // Never more than the stock left after what is already in the order (per option, when counted so)
  const left = remainingFor(item, cart, variant?.id);
  const room = freeRooms === null ? left : Math.min(left, Math.max(0, freeRooms - inCart));

  const footer = orderingEnabled && !soldOut && module.nights && !stay ? (
    <button
      type="button"
      onClick={() => openDates(item)}
      className="flex min-h-12 w-full items-center justify-center rounded-control bg-brand px-4 font-semibold text-brand-fg"
    >
      {t.chooseDates}
    </button>
  ) : orderingEnabled && !soldOut && nights && stayLoading && inCart === 0 ? (
    <p className="flex min-h-12 items-center justify-center gap-1.5 text-menu-muted" role="status">
      {t.checkingDates}
    </p>
  ) : orderingEnabled && !soldOut && freeRooms === 0 && inCart === 0 ? (
    <p className="flex min-h-12 items-center justify-center gap-1.5 font-medium text-menu-warning">
      <CircleSlash className="h-4 w-4" aria-hidden />
      {t.notFree}
    </p>
  ) : orderingEnabled && !soldOut ? (
    <div className="flex items-center gap-3">
      <QuantityStepper value={Math.min(quantity, Math.max(room, 1))} onChange={setQuantity} size="lg" max={Math.max(room, 1)} />
      <button
        type="button"
        disabled={!canAdd || room <= 0}
        aria-describedby={canAdd ? undefined : "item-option-hint"}
        onClick={() => {
          if (!addToCart(item, quantity, note.trim(), variant?.id)) return;
          // Ready for the next one: the same form again, with what is now in the order shown
          setQuantity(1);
          setNote("");
          options.onAdded?.();
        }}
        className="flex min-h-12 flex-1 items-center justify-between gap-2 rounded-control bg-brand px-4 font-semibold text-brand-fg transition-transform active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span>{t.addToOrder}</span>
        {canAdd && <bdi className="tabular-nums">{lineTotal.primary}</bdi>}
      </button>
    </div>
  ) : undefined;

  const Heading = options.heading;
  const body = (
    <>
      {item.image_url && (
        <div className="relative -mx-4 aspect-[4/3] overflow-hidden bg-menu-raised">
          <MenuImage src={item.image_url} alt={name} fill {...imageLoading(options.heading === "h1" ? "lcp" : undefined)} sizes="(max-width: 640px) 100vw, 576px" className="object-cover" />
          {item.image_is_illustrative && (
            <p className="absolute bottom-3 start-3 end-3 w-fit rounded-control bg-black/75 px-3 py-1.5 text-sm font-medium text-white">
              {t.illustrativeImage}
            </p>
          )}
        </div>
      )}

      <div className="pt-5">
        <div className="flex items-start gap-2">
          {/* In the sheet the title is already read out (the sheet's own title) */}
          <Heading className="min-w-0 flex-1 text-[1.375rem] font-semibold leading-tight" aria-hidden={Heading === "p" ? true : undefined}>
            {name}
          </Heading>
          <ShareButton item={item} name={name} />
        </div>
        {variant || fromPrice === null ? (
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
            <Price amount={unitPrice} currency={item.currency} className="text-lg" secondaryClassName="text-sm" />
            {module.nights && <span className="text-sm text-menu-muted">/ {t.perNight}</span>}
            {!variant && <WasPrice item={item} />}
          </p>
        ) : (
          <p className="mt-2 inline-flex flex-wrap items-baseline gap-x-1.5 text-lg">
            <span className="text-base text-menu-muted">{t.priceFrom}</span>
            <Price amount={fromPrice} currency={item.currency} secondaryClassName="text-sm" />
            <WasPrice item={item} />
          </p>
        )}
        <ItemFacts item={item} className="mt-2 text-sm" />
        {module.nights && item.max_guests && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-menu-muted">
            <Users className="h-4 w-4" aria-hidden />
            {t.sleeps(item.max_guests)}
          </p>
        )}
        {module.nights && item.weekend_price && item.weekend_price !== item.price && (
          <p className="mt-1 text-sm text-menu-muted">
            <bdi>{t.weekendNights(formatPrice(item.weekend_price, item.currency, priceConfig, lang).primary)}</bdi>
          </p>
        )}
        {nights && stayPrice !== null && freeRooms !== 0 && (
          <p className="mt-2 text-sm font-semibold">
            <bdi>{formatPrice(stayPrice, item.currency, priceConfig, lang).primary}</bdi> {t.forNights(t.nightsCount(nights.length))}
          </p>
        )}
        {showDietary && item.dietary && item.dietary.length > 0 && (
          <p className="mt-2 text-sm font-medium text-menu-muted">{item.dietary.map((code) => dietaryLabel(code, lang)).join(" · ")}</p>
        )}
        {soldOut && (
          <p className="mt-3 inline-flex items-center gap-1.5 font-medium text-menu-warning">
            <CircleSlash className="h-4 w-4" aria-hidden />
            {t.soldOut} · {t.soldOutHint}
          </p>
        )}
        {description && <p className="mt-3 whitespace-pre-line text-menu-muted">{description}</p>}

        {/* Options: each with its own price; required before adding */}
        {hasOptions && (
          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">{t.options}</legend>
            <div className="mt-2 grid gap-2">
              {item.variants!.map((option) => {
                // Stock counted per option: a sold-out option stays listed but can't be picked
                const units = optionLeft(item, option.id);
                const optionGone = units !== null && units <= 0;
                return (
                  <label
                    key={option.id}
                    className={`flex min-h-12 items-center gap-3 rounded-control border px-4 ${optionGone ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${variantId === option.id ? "border-brand-ink bg-menu-raised" : "border-menu-line"}`}
                  >
                    <input
                      type="radio"
                      name="item-option"
                      value={option.id}
                      checked={variantId === option.id}
                      onChange={() => setVariantId(option.id)}
                      disabled={soldOut || optionGone}
                      className="h-5 w-5 accent-[var(--brand)]"
                    />
                    <span className="flex-1">
                      <span className="block font-medium">{variantName(option, lang)}</span>
                      {units !== null && units <= LOW_STOCK && (
                        <span className={`block text-xs font-medium ${optionGone ? "text-menu-muted" : "text-menu-warning"}`}>{optionGone ? t.soldOut : t.onlyLeft(units)}</span>
                      )}
                    </span>
                    <Price amount={option.price} currency={item.currency} stacked className="items-end text-end" />
                  </label>
                );
              })}
            </div>
            {orderingEnabled && !soldOut && !variant && (
              <p id="item-option-hint" className="mt-2 text-sm text-menu-muted">{t.optionRequired}</p>
            )}
          </fieldset>
        )}

        {/* Allergens (food only): only what the business verified; otherwise say it's unknown */}
        {showDietary && (
          <div className="mt-5 rounded-control bg-menu-raised px-4 py-3 text-sm">
            <p className="font-semibold">{t.allergens}</p>
            <p className="mt-1 text-menu-muted">
              {item.allergens == null
                ? t.allergensUnknown
                : item.allergens.length === 0
                  ? t.allergensNone
                  : `${t.allergensContains}: ${item.allergens.map((code) => allergenLabel(code, lang)).join(lang === "ar" ? "، " : ", ")}`}
            </p>
          </div>
        )}
        {inCart > 0 && (
          <p className="mt-3 text-sm font-semibold text-brand-ink" role="status">
            {t.yourOrder}: {inCart}
          </p>
        )}

        {orderingEnabled && !soldOut && (
          <div className="mt-6">
            <label htmlFor="item-note" className="text-sm font-semibold">
              {t.noteLabel}
            </label>
            <textarea
              id="item-note"
              value={note}
              onChange={(event) => setNote(event.target.value.slice(0, 200))}
              placeholder={t.notePlaceholder}
              rows={2}
              className="mt-2 w-full resize-none rounded-control border border-menu-input-border bg-menu-surface px-4 py-3 text-base placeholder:text-menu-muted focus:border-brand-ink focus:outline-none"
            />
          </div>
        )}
      </div>
    </>
  );

  return { name, body, footer };
}
