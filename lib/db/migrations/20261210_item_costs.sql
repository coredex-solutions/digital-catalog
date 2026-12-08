-- What each item costs the business (lib/catalog/costs.ts), for profit in the sales report. Its own
-- table, never menu_items: the published menu copies menu_items whole, and costs must never reach
-- customers. Live, like stock: costs aren't content, so publishing never changes them. Not tied to
-- menu_items by a foreign key, so restoring an earlier menu (which re-inserts the items) keeps them.
--   cost          per unit in `currency` (the item's currency when saved); null = not known
--   option_costs  JSON { optionId: cost } for items with options (each option has its own price)
CREATE TABLE IF NOT EXISTS item_costs (
  item_id TEXT PRIMARY KEY,
  catalog_id TEXT NOT NULL REFERENCES catalogs(id) ON DELETE CASCADE,
  cost REAL,
  currency TEXT NOT NULL DEFAULT 'USD',
  option_costs TEXT,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS item_costs_catalog ON item_costs(catalog_id);
-- Each order keeps what its lines cost when it was placed: JSON, one entry per line of `lines`,
-- { cost, currency } per unit or null when unknown. Never sent to customers (not in SavedOrder).
ALTER TABLE orders ADD COLUMN line_costs TEXT;
