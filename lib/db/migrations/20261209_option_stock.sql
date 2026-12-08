-- Stock per option (lib/catalog/option-stock.ts): { optionId: unitsLeft } as JSON. While it is
-- set, stock_qty is the sum of its counts. Live like stock_qty: publishing never changes it.
-- Its trigger (no option below zero) is in scripts/init-db.mjs, which can't split trigger bodies.
ALTER TABLE menu_items ADD COLUMN variant_stock TEXT;
