import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getMenuData, isMenuPreview } from '../../../_lib/menu-data';
import { getMenuLanguages, resolveMenuLanguage } from '../../../_lib/locale';
import { localized } from '../../../_lib/i18n';
import { menuAlternates, productJsonLd } from '../../../_lib/seo';
import { getSiteUrl } from '@/lib/utils/base-url';
import { formatPrice, getPriceConfig } from '@/lib/catalog/price';
import { lowestVariantPrice, readVariants } from '@/lib/catalog/dish-info';
import { CatalogAnalyticsTracker } from '../../../_components/AnalyticsTracker';
import { ProductView } from '../../../_components/menu/ProductView';

type Params = Promise<{ slug: string; itemId: string }>;

/** The published item (or the draft one while the owner previews), with its page's data */
async function load(params: Params) {
  const { slug, itemId } = await params;
  const data = await getMenuData(slug);
  const item = data?.menuItems.find((i) => i.id === itemId);
  if (!data || !item) return null;
  const enabled = getMenuLanguages(data.settings?.enabled_languages, data.subscription);
  const lang = await resolveMenuLanguage(slug, enabled, data.settings?.default_language);
  return { slug, data, item, enabled, lang };
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

// The business's name, theme, language and the expired state come from (menu)/layout.tsx
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const page = await load(params);
  if (!page) return { title: 'Not Found', robots: { index: false } };
  const { data, item, enabled, lang } = page;
  const { catalog, settings } = data;
  const alternates = menuAlternates(catalog.slug, lang, enabled, settings?.default_language, item.id);
  const shopName = localized(catalog, 'name', lang) || catalog.name;
  const name = localized(item, 'name', lang);
  const from = lowestVariantPrice(readVariants((item as unknown as Record<string, unknown>).variants)) ?? Number(item.price);
  const price = formatPrice(from, item.currency, getPriceConfig(settings), lang).primary;
  // A link preview (WhatsApp, Instagram) shows the photo, the name and the price
  const description = clip(localized(item, 'description', lang) || `${name} · ${price} · ${shopName}`, 200);
  const image = item.image_url || catalog.logo_url;
  return {
    title: name,
    description,
    alternates,
    openGraph: {
      title: `${name} · ${price}`,
      description,
      url: alternates.canonical,
      siteName: shopName,
      images: image ? [image] : undefined,
      type: 'website',
      locale: lang === 'ar' ? 'ar_LB' : 'en_US',
    },
    twitter: { card: image ? 'summary_large_image' : 'summary', title: `${name} · ${price}`, description, images: image ? [image] : undefined },
    ...((await isMenuPreview(page.slug)) ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function ProductPage({ params }: { params: Params }) {
  const page = await load(params);
  if (!page) notFound();
  const { slug, data, item, enabled, lang } = page;
  const preview = await isMenuPreview(slug);
  const siteUrl = getSiteUrl();
  const defaultLanguage = data.settings?.default_language;
  const jsonLd = productJsonLd(
    data,
    item,
    lang,
    `${siteUrl}${menuAlternates(data.catalog.slug, lang, enabled, defaultLanguage, item.id).canonical}`,
    `${siteUrl}${menuAlternates(data.catalog.slug, lang, enabled, defaultLanguage).canonical}`
  );

  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />}
      {/* Owner previews are not guest visits */}
      {!preview && <CatalogAnalyticsTracker catalogId={data.catalog.id} />}
      <ProductView itemId={item.id} />
    </>
  );
}
