-- Invoices (lib/orders/invoice.ts): each business numbers its invoices 1, 2, 3… The number is
-- given the first time an order is marked paid or finished, or when the team issues it by hand.
ALTER TABLE orders ADD COLUMN invoice_number INTEGER;
ALTER TABLE orders ADD COLUMN invoice_issued_at TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS orders_invoice_number ON orders(catalog_id, invoice_number) WHERE invoice_number IS NOT NULL;
-- The business's details on its invoices: legal name, address, tax number, VAT, footer (JSON)
ALTER TABLE catalog_settings ADD COLUMN invoice_config TEXT;
