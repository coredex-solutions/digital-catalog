"use client";

// Settings → Marketing, shops only: the product feed's links (lib/catalog/product-feed.ts) and
// where to paste them, so Google and Meta keep the shop's products, prices and stock up to date.

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { plural, useCopy } from "../../_lib/i18n";

export interface ProductFeedInfo {
  urls: { lang: "ar" | "en"; url: string }[];
  /** Products in the feed */
  included: number;
  /** Published products left out because they have no photo */
  withoutPhoto: number;
}

const en = {
  heading: "Product feed for Google and Meta",
  body: "Your products, with their prices and stock, at a link that Google and Meta check by themselves. Add it once and they stay up to date as you sell and edit.",
  metaTitle: "Meta (WhatsApp catalog, Instagram and Facebook ads)",
  metaSteps: "In Meta Commerce Manager, open your catalog, then Data sources. Choose Data feed, then Scheduled feed, paste the link and choose Hourly.",
  googleTitle: "Google (free listings and Shopping ads)",
  googleSteps: "In Google Merchant Center, open Products, then Add products. Choose to add them from a file, then Add a file link, and paste the link.",
  language: { ar: "Arabic", en: "English" },
  copy: "Copy",
  copied: "Copied",
  count: (n: number) => plural("en", n, { zero: "No products are in the feed yet.", one: "1 product is in the feed.", other: "# products are in the feed." }),
  noPhoto: (n: number) => plural("en", n, { one: "1 product has no photo and is left out", other: "# products have no photo and are left out" }) + ": Google and Meta only take products with a photo.",
  published: "The feed has what your page shows: changes you haven't published aren't in it yet.",
  pixel: "Add your Meta Pixel above too: it tells Meta which products people looked at and bought, for ads that show them the right products.",
};
const ar: typeof en = {
  heading: "ملف المنتجات لـ Google وMeta",
  body: "منتجاتك بأسعارها ومخزونها على رابط تتحقق منه Google وMeta وحدهما. أضفه مرة واحدة ويبقى كل شيء محدّثاً كلما بعت أو عدّلت.",
  metaTitle: "Meta (كتالوج واتساب، وإعلانات إنستغرام وفيسبوك)",
  metaSteps: "في Meta Commerce Manager افتح الكتالوج، ثم مصادر البيانات. اختر ملف بيانات، ثم ملف مجدول، والصق الرابط واختر كل ساعة.",
  googleTitle: "Google (الظهور المجاني وإعلانات Shopping)",
  googleSteps: "في Google Merchant Center افتح المنتجات، ثم إضافة منتجات. اختر الإضافة من ملف، ثم إضافة رابط ملف، والصق الرابط.",
  language: { ar: "العربية", en: "الإنجليزية" },
  copy: "نسخ",
  copied: "تم النسخ",
  count: (n: number) => plural("ar", n, { zero: "لا منتجات في الملف بعد.", one: "منتج واحد في الملف.", two: "منتجان في الملف.", few: "# منتجات في الملف.", many: "# منتجاً في الملف.", other: "# منتج في الملف." }),
  noPhoto: (n: number) => plural("ar", n, { one: "منتج واحد بلا صورة فلم يُضَف", two: "منتجان بلا صور فلم يُضافا", few: "# منتجات بلا صور فلم تُضَف", many: "# منتجاً بلا صور فلم تُضَف", other: "# منتج بلا صور فلم تُضَف" }) + ": لا تقبل Google وMeta إلا المنتجات التي لها صورة.",
  published: "يحتوي الملف ما تعرضه صفحتك: التغييرات التي لم تنشرها لا تظهر فيه بعد.",
  pixel: "أضف Meta Pixel أعلاه أيضاً: يُعلم Meta بالمنتجات التي شاهدها الناس واشتروها، لتعرض إعلاناتك المنتجات المناسبة.",
};

function CopyField({ id, label, value, copyLabel, copiedLabel }: { id: string; label: string; value: string; copyLabel: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-xs font-semibold text-ui-muted ms-2 block">{label}</label>
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          dir="ltr"
          readOnly
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 px-4 py-3 bg-ui-bg border border-ui-input rounded-control text-ui-ink font-mono text-xs focus:outline-none focus:border-ui-primary"
        />
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              // No clipboard (insecure page): the field selects its text on focus instead
            }
          }}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control border border-ui-line px-4 text-sm font-semibold text-ui-ink hover:bg-ui-bg"
        >
          {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          <span aria-live="polite">{copied ? copiedLabel : copyLabel}</span>
        </button>
      </div>
    </div>
  );
}

export function ProductFeedCard({ feed }: { feed: ProductFeedInfo }) {
  const t = useCopy({ en, ar });
  return (
    <div className="glass-card p-5 sm:p-8 lg:p-10 space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-ui-heading">{t.heading}</h3>
        <p className="mt-2 text-sm text-ui-muted leading-relaxed">{t.body}</p>
      </div>

      <div className="space-y-4">
        {feed.urls.map(({ lang, url }) => (
          <CopyField key={lang} id={`product-feed-${lang}`} label={t.language[lang]} value={url} copyLabel={t.copy} copiedLabel={t.copied} />
        ))}
      </div>

      <div className="space-y-1 text-sm">
        <p className="font-semibold text-ui-ink">{t.count(feed.included)}</p>
        {feed.withoutPhoto > 0 && <p className="text-ui-warning">{t.noPhoto(feed.withoutPhoto)}</p>}
        <p className="text-ui-muted">{t.published}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-control bg-ui-bg p-4">
          <p className="text-sm font-semibold text-ui-ink">{t.metaTitle}</p>
          <p className="mt-1 text-sm text-ui-muted leading-relaxed">{t.metaSteps}</p>
        </div>
        <div className="rounded-control bg-ui-bg p-4">
          <p className="text-sm font-semibold text-ui-ink">{t.googleTitle}</p>
          <p className="mt-1 text-sm text-ui-muted leading-relaxed">{t.googleSteps}</p>
        </div>
      </div>
      <p className="text-xs text-ui-muted leading-relaxed">{t.pixel}</p>
    </div>
  );
}
