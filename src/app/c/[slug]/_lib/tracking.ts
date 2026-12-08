// Events for the business's own Meta Pixel and Google Analytics, when they've added them in
// Settings → Marketing (see _components/MarketingTags.tsx). Without them these do nothing.

type Fbq = (command: "track", event: string, data?: Record<string, unknown>) => void;
type Gtag = (command: "event", event: string, data?: Record<string, unknown>) => void;

function send(meta: string | null, google: string, data: Record<string, unknown>, googleData: Record<string, unknown> = data) {
  if (typeof window === "undefined") return;
  const w = window as unknown as { fbq?: Fbq; gtag?: Gtag };
  try {
    if (meta) w.fbq?.("track", meta, data);
    w.gtag?.("event", google, googleData);
  } catch {
    // Tracking must never break the page
  }
}

/** Amounts in dollars; Meta and Google both take an ISO currency */
const money = (valueUsd: number | null) => (valueUsd !== null && valueUsd > 0 ? { value: Math.round(valueUsd * 100) / 100, currency: "USD" } : {});

/**
 * A product was looked at (its sheet or its own page). The ids are the product feed's, so Meta and
 * Google can match the visit to the product in the shop's catalog (catalog ads, remarketing).
 */
export function trackViewContent(item: { id: string; name: string }) {
  send(
    "ViewContent",
    "view_item",
    { content_ids: [item.id], content_name: item.name, content_type: "product" },
    { items: [{ item_id: item.id, item_name: item.name }] }
  );
}

/** The products in an order, one entry per product with its total quantity */
function contents(lines: { id: string; quantity: number }[]) {
  const quantities = new Map<string, number>();
  for (const line of lines) quantities.set(line.id, (quantities.get(line.id) ?? 0) + line.quantity);
  return [...quantities].map(([id, quantity]) => ({ id, quantity }));
}

export function trackAddToCart(item: { id: string; name: string }, valueUsd: number | null, quantity: number) {
  send(
    "AddToCart",
    "add_to_cart",
    { content_ids: [item.id], content_name: item.name, content_type: "product", ...money(valueUsd) },
    { ...money(valueUsd), items: [{ item_id: item.id, item_name: item.name, quantity }] }
  );
}

export function trackCheckout(valueUsd: number | null, lines: { id: string; quantity: number }[]) {
  const items = contents(lines);
  send(
    "InitiateCheckout",
    "begin_checkout",
    { content_ids: items.map((i) => i.id), contents: items, content_type: "product", num_items: lines.reduce((sum, l) => sum + l.quantity, 0), ...money(valueUsd) },
    { ...money(valueUsd), items: items.map((i) => ({ item_id: i.id, quantity: i.quantity })) }
  );
}

/**
 * An order or booking was sent. Orders count as a purchase; bookings and appointments as a
 * booking (Meta "Schedule") or a lead in Google, since nothing has been paid yet.
 */
export function trackSent(kind: "order" | "booking" | "request", reference: string, valueUsd: number | null, lines: { id: string; quantity: number }[] = []) {
  if (kind === "order") {
    // A purchase always carries a value and currency (Meta requires both)
    const paid = { value: money(valueUsd).value ?? 0, currency: "USD" };
    const items = contents(lines);
    send(
      "Purchase",
      "purchase",
      { ...paid, ...(items.length > 0 ? { content_ids: items.map((i) => i.id), contents: items, content_type: "product" } : {}) },
      { transaction_id: reference, ...paid, ...(items.length > 0 ? { items: items.map((i) => ({ item_id: i.id, quantity: i.quantity })) } : {}) }
    );
  } else {
    send("Schedule", "generate_lead", { ...money(valueUsd) }, { ...money(valueUsd) });
  }
}
