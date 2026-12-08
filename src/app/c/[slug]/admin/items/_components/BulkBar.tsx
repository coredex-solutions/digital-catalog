"use client";

// The bar shown while products are selected on the Products page: show or hide them, mark them
// sold out or available, move them, change their prices, write their missing descriptions with
// AI, or delete them (lib/catalog/bulk.ts, api/.../items/bulk and items/describe).

import { useMemo, useState } from "react";
import { ArrowRightLeft, Ban, CircleCheck, Eye, EyeOff, Loader2, Percent, Sparkles, Trash2, X } from "lucide-react";
import type { ItemNouns } from "@/lib/modules/registry";
import { toWesternDigits } from "@/lib/utils/digits";
import { pickName, plural, useAdminLang, useCopy, useFormat } from "../../_lib/i18n";

export interface BulkItem {
  id: string;
  name_en: string;
  name_ar: string;
  price: number;
  currency: string;
  category_id: string;
  description_en: string | null;
  description_ar: string | null;
}

type Panel = null | "move" | "price";
type Simple = "show" | "hide" | "available" | "sold_out" | "delete";

const DESCRIBE_BATCH = 10;

function makeEn(n: ItemNouns["en"]) {
  const count = (x: number) => plural("en", x, { one: `1 ${n.one}`, other: `# ${n.many}` });
  return {
    selected: (x: number) => `${count(x)} selected`,
    selectAll: (x: number) => `Select all ${x} shown`,
    clear: "Clear",
    close: "Done selecting",
    show: "Show on page",
    hide: "Hide from page",
    soldOut: "Sold out",
    available: "Available",
    move: "Move",
    prices: "Change prices",
    describe: "Write descriptions",
    remove: "Delete",
    moveTo: "Move to",
    moveGo: "Move",
    cancel: "Cancel",
    percentLabel: "Change by (%)",
    percentHint: "For example 10 to raise prices by 10%, or -15 to lower them. Options, old prices and weekend prices change too. L.L. prices are rounded to the nearest 1,000.",
    example: (before: string, after: string) => `Example: ${before} → ${after}`,
    apply: "Apply",
    percentInvalid: "Enter a number between -90 and 500.",
    deleteConfirm: (x: number) => `Delete ${count(x)}? This can't be undone.`,
    done: {
      show: (x: number) => `${count(x)} shown on your page.`,
      hide: (x: number) => `${count(x)} hidden from your page.`,
      available: (x: number) => `${count(x)} marked available.`,
      sold_out: (x: number) => `${count(x)} marked sold out.`,
      delete: (x: number) => `${count(x)} deleted.`,
      move: (x: number, to: string) => `${count(x)} moved to ${to}.`,
      price: (x: number, p: string) => `Prices of ${count(x)} changed by ${p}.`,
    },
    publishHint: "Publish to put the changes on your page.",
    writing: (done: number, total: number) => `Writing descriptions… ${done} of ${total}`,
    allDescribed: `All the selected ${n.many} already have descriptions in both languages.`,
    described: (x: number) => `Descriptions written for ${count(x)}. Read them, then publish.`,
    failed: "Couldn't make the change. Please try again.",
  };
}

function makeAr(n: ItemNouns["ar"]): ReturnType<typeof makeEn> {
  const count = (x: number) =>
    plural("ar", x, { one: `${n.one} ${n.feminine ? "واحدة" : "واحد"}`, two: n.two, few: `# ${n.plural}`, many: `# ${n.acc}`, other: `# ${n.one}` });
  return {
    selected: (x) => `تم اختيار ${count(x)}`,
    selectAll: (x) => `اختر كل المعروض (${x})`,
    clear: "إلغاء الاختيار",
    close: "إنهاء الاختيار",
    show: "إظهار في الصفحة",
    hide: "إخفاء من الصفحة",
    soldOut: "نفدت الكمية",
    available: "متوفر",
    move: "نقل",
    prices: "تغيير الأسعار",
    describe: "كتابة الأوصاف",
    remove: "حذف",
    moveTo: "نقل إلى",
    moveGo: "نقل",
    cancel: "إلغاء",
    percentLabel: "نسبة التغيير (%)",
    percentHint: "مثلاً 10 لرفع الأسعار 10%، أو ‎-15 لخفضها. تتغيّر أيضاً أسعار الخيارات والأسعار القديمة وأسعار نهاية الأسبوع. تُقرَّب الأسعار بالليرة إلى أقرب 1,000.",
    example: (before, after) => `مثال: ${before} ← ${after}`,
    apply: "تطبيق",
    percentInvalid: "أدخل رقماً بين ‎-90 و500.",
    deleteConfirm: (x) => `حذف ${count(x)}؟ لا يمكن التراجع عن ذلك.`,
    done: {
      show: (x) => `تم إظهار ${count(x)} في صفحتك.`,
      hide: (x) => `تم إخفاء ${count(x)} من صفحتك.`,
      available: (x) => `تم تعليم ${count(x)} كمتوفر.`,
      sold_out: (x) => `تم تعليم ${count(x)} بنفاد الكمية.`,
      delete: (x) => `تم حذف ${count(x)}.`,
      move: (x, to) => `تم نقل ${count(x)} إلى ${to}.`,
      price: (x, p) => `تم تغيير أسعار ${count(x)} بنسبة ${p}.`,
    },
    publishHint: "انشر الصفحة لتظهر التعديلات للزبائن.",
    writing: (done, total) => `جارٍ كتابة الأوصاف… ${done} من ${total}`,
    allDescribed: `كل ${"ال" + n.plural} المختارة لها أوصاف باللغتين.`,
    described: (x) => `تمت كتابة أوصاف ${count(x)}. راجعها ثم انشر.`,
    failed: "تعذّر إجراء التعديل. يُرجى المحاولة مرة أخرى.",
  };
}

/** "+10" / "-15" as a number, accepting Arabic digits and a % sign; null when it isn't one */
export function readPercent(text: string): number | null {
  const cleaned = toWesternDigits(text).replace(/[%\s٪]/g, "").replace(/^\+/, "").replace(/^[−–]/, "-");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return value === 0 || value < -90 || value > 500 ? null : value;
}

export function BulkBar({
  slug,
  fetchWithAuth,
  nouns,
  selected,
  shownCount,
  categories,
  onSelectAll,
  onClear,
  onClose,
  onChanged,
}: {
  slug: string;
  fetchWithAuth: (url: string, init?: RequestInit) => Promise<Response>;
  nouns: ItemNouns;
  selected: BulkItem[];
  shownCount: number;
  categories: { id: string; name_en: string; name_ar?: string | null }[];
  onSelectAll: () => void;
  onClear: () => void;
  onClose: () => void;
  /** Reload the list; `removed` when the selected products no longer exist */
  onChanged: (removed: boolean) => void;
}) {
  const copy = useMemo(() => ({ en: makeEn(nouns.en), ar: makeAr(nouns.ar) }), [nouns]);
  const t = useCopy(copy);
  const lang = useAdminLang();
  const f = useFormat();
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [target, setTarget] = useState(categories[0]?.id ?? "");
  const [percentText, setPercentText] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const count = selected.length;
  const percent = readPercent(percentText);

  const money = (value: number, currency: string) =>
    currency === "LBP" ? `${f.number(value)} ${lang === "ar" ? "ل.ل." : "L.L."}` : `$${f.number(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const scaled = (value: number, currency: string, p: number) => {
    const next = value * (1 + p / 100);
    return currency === "LBP" ? Math.round(next / 1000) * 1000 : Math.round(next * 100) / 100;
  };
  const sample = selected.find((item) => Number(item.price) > 0);

  const run = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetchWithAuth(`/api/c/${slug}/admin/items/bulk/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selected.map((item) => item.id), ...body }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setMessage({ text: data?.error || t.failed, error: true });
        if (res.status === 409) onChanged(false);
        return;
      }
      setMessage({ text: `${done} ${t.publishHint}` });
      setPanel(null);
      onChanged(body.action === "delete");
    } catch {
      setMessage({ text: t.failed, error: true });
    } finally {
      setBusy(false);
    }
  };

  const simple = (action: Simple) => {
    if (action === "delete" && !confirm(t.deleteConfirm(count))) return;
    run({ action }, t.done[action](count));
  };

  /** Missing descriptions, ten products per call; stops at the first failure */
  const describe = async () => {
    const missing = selected.filter((item) => !item.description_en?.trim() || !item.description_ar?.trim());
    setPanel(null);
    if (missing.length === 0) {
      setMessage({ text: t.allDescribed });
      return;
    }
    setBusy(true);
    setMessage(null);
    let written = 0;
    setProgress({ done: 0, total: missing.length });
    try {
      for (let i = 0; i < missing.length; i += DESCRIBE_BATCH) {
        const res = await fetchWithAuth(`/api/c/${slug}/admin/items/describe/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: missing.slice(i, i + DESCRIBE_BATCH).map((item) => item.id) }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setMessage({ text: data?.error || t.failed, error: true });
          return;
        }
        written += Array.isArray(data?.written) ? data.written.length : 0;
        setProgress({ done: Math.min(i + DESCRIBE_BATCH, missing.length), total: missing.length });
      }
      setMessage({ text: t.described(written) });
    } catch {
      setMessage({ text: t.failed, error: true });
    } finally {
      setProgress(null);
      setBusy(false);
      if (written > 0) onChanged(false);
    }
  };

  const action = "inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control border border-ui-line bg-ui-surface px-3 text-sm font-semibold text-ui-ink hover:bg-ui-subtle disabled:opacity-50";
  const none = count === 0 || busy;

  return (
    <div
      className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-3 lg:bottom-6 lg:ms-64"
      role="region"
      aria-label={t.selected(count)}
    >
      <div className="w-full max-w-4xl rounded-panel border border-ui-line bg-ui-surface p-3 shadow-2xl sm:p-4">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 text-sm font-semibold text-ui-heading" aria-live="polite">{t.selected(count)}</p>
          {count < shownCount && (
            <button type="button" onClick={onSelectAll} disabled={busy} className="min-h-11 shrink-0 rounded-control px-2 text-sm font-semibold text-ui-primary hover:bg-ui-subtle disabled:opacity-50">
              {t.selectAll(shownCount)}
            </button>
          )}
          {count > 0 && (
            <button type="button" onClick={onClear} disabled={busy} className="hidden min-h-11 shrink-0 rounded-control px-2 text-sm font-medium text-ui-muted hover:bg-ui-subtle hover:text-ui-ink disabled:opacity-50 sm:inline-flex sm:items-center">
              {t.clear}
            </button>
          )}
          <button type="button" onClick={onClose} disabled={busy} aria-label={t.close} title={t.close} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ui-muted hover:bg-ui-subtle hover:text-ui-ink disabled:opacity-50">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="mt-2 flex gap-2 overflow-x-auto [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden">
          <button type="button" className={action} disabled={none} onClick={() => simple("show")}>
            <Eye className="h-4 w-4" aria-hidden />
            {t.show}
          </button>
          <button type="button" className={action} disabled={none} onClick={() => simple("hide")}>
            <EyeOff className="h-4 w-4" aria-hidden />
            {t.hide}
          </button>
          <button type="button" className={action} disabled={none} onClick={() => simple("sold_out")}>
            <Ban className="h-4 w-4" aria-hidden />
            {t.soldOut}
          </button>
          <button type="button" className={action} disabled={none} onClick={() => simple("available")}>
            <CircleCheck className="h-4 w-4" aria-hidden />
            {t.available}
          </button>
          {categories.length > 1 && (
            <button type="button" className={action} disabled={none} aria-expanded={panel === "move"} onClick={() => setPanel(panel === "move" ? null : "move")}>
              <ArrowRightLeft className="h-4 w-4" aria-hidden />
              {t.move}
            </button>
          )}
          <button type="button" className={action} disabled={none} aria-expanded={panel === "price"} onClick={() => setPanel(panel === "price" ? null : "price")}>
            <Percent className="h-4 w-4" aria-hidden />
            {t.prices}
          </button>
          <button type="button" className={action} disabled={none} onClick={describe}>
            <Sparkles className="h-4 w-4" aria-hidden />
            {t.describe}
          </button>
          <button type="button" className={`${action} text-ui-danger`} disabled={none} onClick={() => simple("delete")}>
            <Trash2 className="h-4 w-4" aria-hidden />
            {t.remove}
          </button>
        </div>

        {panel === "move" && (
          <form
            className="mt-3 flex flex-wrap items-end gap-2 border-t border-ui-line pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              const category = categories.find((c) => c.id === target);
              if (category) run({ action: "category", category_id: category.id }, t.done.move(count, pickName(category, lang)));
            }}
          >
            <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm">
              <span className="text-ui-muted">{t.moveTo}</span>
              <select value={target} onChange={(e) => setTarget(e.target.value)} className="min-h-11 rounded-control border border-ui-input bg-ui-bg px-3 text-ui-ink focus:border-ui-primary focus:outline-none">
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {pickName(category, lang)}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={none} className="min-h-11 rounded-control bg-ui-primary px-5 text-sm font-semibold text-ui-primary-fg hover:opacity-90 disabled:opacity-50">
              {t.moveGo}
            </button>
            <button type="button" onClick={() => setPanel(null)} className="min-h-11 rounded-control px-3 text-sm font-medium text-ui-muted hover:bg-ui-subtle">
              {t.cancel}
            </button>
          </form>
        )}

        {panel === "price" && (
          <form
            className="mt-3 border-t border-ui-line pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (percent === null) {
                setMessage({ text: t.percentInvalid, error: true });
                return;
              }
              const label = `${percent > 0 ? "+" : ""}${f.number(percent)}%`;
              run({ action: "price", percent }, t.done.price(count, label));
            }}
          >
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex w-40 flex-col gap-1 text-sm">
                <span className="text-ui-muted">{t.percentLabel}</span>
                <input
                  type="text"
                  inputMode="text"
                  dir="ltr"
                  autoComplete="off"
                  value={percentText}
                  onChange={(e) => setPercentText(e.target.value)}
                  placeholder="10"
                  aria-describedby="bulk-percent-hint"
                  className="min-h-11 rounded-control border border-ui-input bg-ui-bg px-3 text-ui-ink focus:border-ui-primary focus:outline-none"
                />
              </label>
              <button type="submit" disabled={none || percent === null} className="min-h-11 rounded-control bg-ui-primary px-5 text-sm font-semibold text-ui-primary-fg hover:opacity-90 disabled:opacity-50">
                {t.apply}
              </button>
              <button type="button" onClick={() => setPanel(null)} className="min-h-11 rounded-control px-3 text-sm font-medium text-ui-muted hover:bg-ui-subtle">
                {t.cancel}
              </button>
              {sample && percent !== null && (
                <p className="min-h-11 content-center text-sm font-medium text-ui-ink" aria-live="polite">
                  {t.example(money(Number(sample.price), sample.currency), money(scaled(Number(sample.price), sample.currency, percent), sample.currency))}
                </p>
              )}
            </div>
            <p id="bulk-percent-hint" className="mt-2 text-xs text-ui-muted">{t.percentHint}</p>
          </form>
        )}

        {(progress || message) && (
          <p
            role={message?.error ? "alert" : "status"}
            className={`mt-3 flex items-center gap-2 text-sm ${message?.error ? "text-ui-danger" : "text-ui-ink"}`}
          >
            {progress && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {progress ? t.writing(progress.done, progress.total) : message?.text}
          </p>
        )}
      </div>
    </div>
  );
}
