-- =============================================================================
-- Aswin Associates - Supabase Database Schema (Idempotent / Re-runnable)
-- Safe to run on a fresh database OR an existing one.
-- Combines: v1 schema, v2, v3 (GST), v4 (dimensions), v5 (tax_type),
--           v6 (gst_invoices extra columns), v7 (gst_stock bill_group_id)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. Extensions
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------------------------------------------------------------------------
-- 1. Tables  (all use IF NOT EXISTS — safe to re-run)
-- ---------------------------------------------------------------------------

-- 1a. Products
CREATE TABLE IF NOT EXISTS products (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    name            TEXT NOT NULL,
    hsn_code        TEXT NOT NULL,
    gst_rate        NUMERIC NOT NULL,
    unit            TEXT NOT NULL,
    dimensions      TEXT,
    current_stock   NUMERIC NOT NULL DEFAULT 0,
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 1b. Partners (Suppliers & Customers)
CREATE TABLE IF NOT EXISTS partners (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    name                TEXT NOT NULL,
    gstin               TEXT,
    phone               TEXT,
    delivery_address    TEXT,
    type                TEXT NOT NULL CHECK (type IN ('Supplier', 'Customer')),
    created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 1c. Invoices (non-GST / quick sales bills)
CREATE TABLE IF NOT EXISTS invoices (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    customer_id     UUID REFERENCES partners(id) NOT NULL,
    invoice_no      SERIAL,
    total_taxable   NUMERIC NOT NULL DEFAULT 0,
    total_gst       NUMERIC NOT NULL DEFAULT 0,
    total_amount    NUMERIC NOT NULL DEFAULT 0,
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 1d. Stock Ledger (IN / OUT for non-GST stock)
CREATE TABLE IF NOT EXISTS stock_ledger (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    product_id      UUID REFERENCES products(id) NOT NULL,
    partner_id      UUID REFERENCES partners(id),
    invoice_id      UUID REFERENCES invoices(id),
    qty             NUMERIC NOT NULL,
    type            TEXT NOT NULL CHECK (type IN ('IN', 'OUT')),
    vehicle_no      TEXT,
    unit_price      NUMERIC NOT NULL,
    total_taxable   NUMERIC NOT NULL,
    total_gst       NUMERIC NOT NULL,
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 1e. GST Invoices (formal tax bills — includes all v6 columns)
CREATE TABLE IF NOT EXISTS gst_invoices (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    gst_invoice_no      INTEGER NOT NULL,
    customer_name       TEXT NOT NULL,
    customer_gstin      TEXT,
    customer_phone      TEXT,
    item_snapshot_json  JSONB NOT NULL,
    tax_summary         JSONB NOT NULL,
    total_amount        NUMERIC NOT NULL,
    tax_type            TEXT NOT NULL DEFAULT 'CGST_SGST'
                            CHECK (tax_type IN ('CGST_SGST', 'IGST')),
    reference_sales_id  UUID REFERENCES invoices(id),
    delivery_address    TEXT,
    payment_mode        TEXT DEFAULT 'Cash',
    vehicle_no          TEXT,
    bill_date           TEXT,
    eway_bill_no        TEXT,
    created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (user_id, gst_invoice_no)
);

-- 1f. GST Stock (independent inward stock for GST billing)
CREATE TABLE IF NOT EXISTS gst_stock (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    bill_group_id       UUID NOT NULL DEFAULT uuid_generate_v4(),
    supplier_name       TEXT NOT NULL,
    supplier_gstin      TEXT NOT NULL,
    supplier_phone      TEXT NOT NULL,
    eway_bill_no        TEXT,
    delivery_address    TEXT,
    vehicle_no          TEXT,
    bill_date           TEXT NOT NULL,
    product_name        TEXT NOT NULL,
    hsn_code            TEXT NOT NULL,
    gst_rate            NUMERIC NOT NULL,
    unit                TEXT NOT NULL,
    qty                 NUMERIC NOT NULL,
    unit_price          NUMERIC NOT NULL,
    remaining_qty       NUMERIC NOT NULL,
    created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 2. Column migrations  (idempotent ADD COLUMN IF NOT EXISTS)
-- ---------------------------------------------------------------------------

-- gst_invoices: add v6 columns if running against an older schema
ALTER TABLE gst_invoices
    ADD COLUMN IF NOT EXISTS delivery_address TEXT,
    ADD COLUMN IF NOT EXISTS payment_mode     TEXT DEFAULT 'Cash',
    ADD COLUMN IF NOT EXISTS vehicle_no       TEXT,
    ADD COLUMN IF NOT EXISTS bill_date        TEXT,
    ADD COLUMN IF NOT EXISTS eway_bill_no     TEXT;

-- gst_stock: add v7 bill_group_id if running against an older schema
ALTER TABLE gst_stock
    ADD COLUMN IF NOT EXISTS bill_group_id UUID;

UPDATE gst_stock
SET    bill_group_id = uuid_generate_v4()
WHERE  bill_group_id IS NULL;

ALTER TABLE gst_stock
    ALTER COLUMN bill_group_id SET NOT NULL,
    ALTER COLUMN bill_group_id SET DEFAULT uuid_generate_v4();

-- ---------------------------------------------------------------------------
-- 3. Row Level Security
-- ---------------------------------------------------------------------------
ALTER TABLE products     ENABLE ROW LEVEL SECURITY;
ALTER TABLE partners     ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices     ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE gst_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE gst_stock    ENABLE ROW LEVEL SECURITY;

-- Drop-then-recreate so re-runs don't error on duplicate policy names
DROP POLICY IF EXISTS "Users can manage their own products"     ON products;
DROP POLICY IF EXISTS "Users can manage their own partners"     ON partners;
DROP POLICY IF EXISTS "Users can manage their own invoices"     ON invoices;
DROP POLICY IF EXISTS "Users can manage their own stock_ledger" ON stock_ledger;
DROP POLICY IF EXISTS "Users can manage their own gst_invoices" ON gst_invoices;
DROP POLICY IF EXISTS "Users can manage their own gst_stock"    ON gst_stock;

CREATE POLICY "Users can manage their own products"
    ON products FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage their own partners"
    ON partners FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage their own invoices"
    ON invoices FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage their own stock_ledger"
    ON stock_ledger FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage their own gst_invoices"
    ON gst_invoices FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage their own gst_stock"
    ON gst_stock FOR ALL
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 4. Trigger: keep products.current_stock in sync with stock_ledger
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_stock_after_ledger_insert()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.type = 'IN' THEN
        UPDATE products
        SET current_stock = current_stock + NEW.qty
        WHERE id = NEW.product_id AND user_id = NEW.user_id;
    ELSIF NEW.type = 'OUT' THEN
        UPDATE products
        SET current_stock = current_stock - NEW.qty
        WHERE id = NEW.product_id AND user_id = NEW.user_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- DROP IF EXISTS + CREATE is the idempotent pattern for triggers
DROP TRIGGER IF EXISTS trg_update_stock ON stock_ledger;
CREATE TRIGGER trg_update_stock
AFTER INSERT ON stock_ledger
FOR EACH ROW
EXECUTE FUNCTION update_stock_after_ledger_insert();

-- ---------------------------------------------------------------------------
-- 5. Functions / RPCs  (CREATE OR REPLACE — always safe to re-run)
-- ---------------------------------------------------------------------------

-- 5a. Helper: next sequential GST invoice number for a user
CREATE OR REPLACE FUNCTION generate_next_gst_number(p_user_id UUID)
RETURNS INTEGER AS $$
DECLARE
    next_no INTEGER;
BEGIN
    SELECT COALESCE(MAX(gst_invoice_no), 0) + 1
    INTO   next_no
    FROM   gst_invoices
    WHERE  user_id = p_user_id;
    RETURN next_no;
END;
$$ LANGUAGE plpgsql;

-- 5b. RPC: atomically create a GST invoice (advisory lock prevents duplicate numbers)
CREATE OR REPLACE FUNCTION create_gst_invoice(
    p_customer_name         TEXT,
    p_customer_gstin        TEXT,
    p_customer_phone        TEXT,
    p_item_snapshot_json    JSONB,
    p_tax_summary           JSONB,
    p_total_amount          NUMERIC,
    p_reference_sales_id    UUID    DEFAULT NULL,
    p_tax_type              TEXT    DEFAULT 'CGST_SGST',
    p_delivery_address      TEXT    DEFAULT NULL,
    p_payment_mode          TEXT    DEFAULT 'Cash',
    p_vehicle_no            TEXT    DEFAULT NULL,
    p_bill_date             TEXT    DEFAULT NULL,
    p_eway_bill_no          TEXT    DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_next_no   INTEGER;
    v_new_id    UUID;
    v_user_id   UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext(v_user_id::TEXT || '_gst_invoice_no'));

    SELECT generate_next_gst_number(v_user_id) INTO v_next_no;

    INSERT INTO gst_invoices (
        user_id, gst_invoice_no,
        customer_name, customer_gstin, customer_phone,
        item_snapshot_json, tax_summary, total_amount,
        reference_sales_id, tax_type,
        delivery_address, payment_mode, vehicle_no, bill_date, eway_bill_no
    ) VALUES (
        v_user_id, v_next_no,
        p_customer_name, p_customer_gstin, p_customer_phone,
        p_item_snapshot_json, p_tax_summary, p_total_amount,
        p_reference_sales_id, p_tax_type,
        p_delivery_address, p_payment_mode, p_vehicle_no, p_bill_date, p_eway_bill_no
    ) RETURNING id INTO v_new_id;

    RETURN v_new_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ---------------------------------------------------------------------------
-- 6. Views  (CREATE OR REPLACE — always safe to re-run)
-- ---------------------------------------------------------------------------

-- 6a. One row per line item — GSTR-1 style ledger
CREATE OR REPLACE VIEW v_gst_invoice_line_items AS
SELECT
    gi.user_id,
    gi.gst_invoice_no,
    gi.bill_date,
    gi.created_at                                                   AS invoice_created_at,
    gi.customer_name,
    gi.customer_gstin,
    gi.customer_phone,
    gi.tax_type,
    gi.delivery_address,
    gi.payment_mode,
    gi.vehicle_no,
    gi.eway_bill_no,
    gi.reference_sales_id,
    (gi.tax_summary ->> 'total_taxable')::NUMERIC                   AS invoice_taxable,
    (gi.tax_summary ->> 'total_gst')::NUMERIC                       AS invoice_gst,
    gi.total_amount                                                 AS invoice_total,
    item.ordinality                                                 AS line_no,
    COALESCE(item.value -> 'products' ->> 'name',
             item.value ->> 'product_name')                         AS product_name,
    COALESCE(item.value -> 'products' ->> 'hsn_code',
             item.value ->> 'hsn_code')                             AS hsn_code,
    COALESCE((item.value -> 'products' ->> 'gst_rate')::NUMERIC,
             (item.value ->> 'gst_rate')::NUMERIC)                  AS gst_rate,
    COALESCE(item.value -> 'products' ->> 'unit',
             item.value ->> 'unit')                                 AS unit,
    (item.value ->> 'qty')::NUMERIC                                 AS qty,
    (item.value ->> 'unit_price')::NUMERIC                          AS unit_price,
    (item.value ->> 'total_taxable')::NUMERIC                       AS line_taxable,
    (item.value ->> 'total_gst')::NUMERIC                           AS line_gst,
    CASE gi.tax_type
        WHEN 'CGST_SGST' THEN (item.value ->> 'total_gst')::NUMERIC / 2
        ELSE 0 END                                                  AS cgst_amount,
    CASE gi.tax_type
        WHEN 'CGST_SGST' THEN (item.value ->> 'total_gst')::NUMERIC / 2
        ELSE 0 END                                                  AS sgst_amount,
    CASE gi.tax_type
        WHEN 'IGST' THEN (item.value ->> 'total_gst')::NUMERIC
        ELSE 0 END                                                  AS igst_amount
FROM
    gst_invoices gi,
    jsonb_array_elements(gi.item_snapshot_json) WITH ORDINALITY AS item;

-- 6b. Monthly period summary
CREATE OR REPLACE VIEW v_gst_monthly_summary AS
SELECT
    user_id,
    TO_CHAR(
        CASE
            WHEN bill_date ~ '^\d{4}-\d{2}-\d{2}$' THEN bill_date::DATE
            WHEN bill_date ~ '^\d{2}-\d{2}-\d{4}$' THEN TO_DATE(bill_date, 'DD-MM-YYYY')
            ELSE created_at::DATE
        END,
        'YYYY-MM'
    )                                                               AS period,
    COUNT(*)                                                        AS invoice_count,
    SUM((tax_summary ->> 'total_taxable')::NUMERIC)                 AS total_taxable,
    SUM((tax_summary ->> 'total_gst')::NUMERIC)                     AS total_gst,
    SUM(CASE tax_type WHEN 'CGST_SGST'
            THEN (tax_summary ->> 'total_gst')::NUMERIC / 2
            ELSE 0 END)                                             AS total_cgst,
    SUM(CASE tax_type WHEN 'CGST_SGST'
            THEN (tax_summary ->> 'total_gst')::NUMERIC / 2
            ELSE 0 END)                                             AS total_sgst,
    SUM(CASE tax_type WHEN 'IGST'
            THEN (tax_summary ->> 'total_gst')::NUMERIC
            ELSE 0 END)                                             AS total_igst,
    SUM(total_amount)                                               AS total_amount
FROM gst_invoices
GROUP BY user_id, period;

-- 6c. HSN/SAC summary per invoice (feeds the print table)
CREATE OR REPLACE VIEW v_gst_hsn_summary AS
SELECT
    gi.user_id,
    gi.gst_invoice_no,
    gi.bill_date,
    gi.tax_type,
    COALESCE(item.value -> 'products' ->> 'hsn_code',
             item.value ->> 'hsn_code')                             AS hsn_code,
    COALESCE((item.value -> 'products' ->> 'gst_rate')::NUMERIC,
             (item.value ->> 'gst_rate')::NUMERIC)                  AS gst_rate,
    SUM((item.value ->> 'total_taxable')::NUMERIC)                  AS taxable_value,
    SUM((item.value ->> 'total_gst')::NUMERIC)                      AS total_tax,
    SUM(CASE gi.tax_type WHEN 'CGST_SGST'
            THEN (item.value ->> 'total_gst')::NUMERIC / 2
            ELSE 0 END)                                             AS cgst_amount,
    SUM(CASE gi.tax_type WHEN 'CGST_SGST'
            THEN (item.value ->> 'total_gst')::NUMERIC / 2
            ELSE 0 END)                                             AS sgst_amount,
    SUM(CASE gi.tax_type WHEN 'IGST'
            THEN (item.value ->> 'total_gst')::NUMERIC
            ELSE 0 END)                                             AS igst_amount
FROM
    gst_invoices gi,
    jsonb_array_elements(gi.item_snapshot_json) AS item
GROUP BY
    gi.user_id, gi.gst_invoice_no, gi.bill_date, gi.tax_type, hsn_code, gst_rate;

-- 6d. Available GST stock (remaining_qty > 0 only)
CREATE OR REPLACE VIEW v_gst_stock_available AS
SELECT
    id, user_id, bill_group_id,
    supplier_name, supplier_gstin,
    eway_bill_no, bill_date,
    product_name, hsn_code, gst_rate, unit,
    qty          AS original_qty,
    remaining_qty,
    unit_price,
    created_at
FROM gst_stock
WHERE remaining_qty > 0;

-- ---------------------------------------------------------------------------
-- 7. Performance Indexes  (IF NOT EXISTS — safe to re-run)
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_products_user_name
    ON products (user_id, name);

CREATE INDEX IF NOT EXISTS idx_partners_user_type
    ON partners (user_id, type);

CREATE INDEX IF NOT EXISTS idx_stock_ledger_user_product_type
    ON stock_ledger (user_id, product_id, type);

CREATE INDEX IF NOT EXISTS idx_stock_ledger_user_created_at
    ON stock_ledger (user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_stock_ledger_invoice_id
    ON stock_ledger (invoice_id);

CREATE INDEX IF NOT EXISTS idx_invoices_user_created_at
    ON invoices (user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_gst_invoices_user_created_at
    ON gst_invoices (user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_gst_invoices_user_invoice_no
    ON gst_invoices (user_id, gst_invoice_no);

CREATE INDEX IF NOT EXISTS idx_gst_invoices_reference_sales_id
    ON gst_invoices (reference_sales_id);

CREATE INDEX IF NOT EXISTS idx_gst_invoices_bill_date
    ON gst_invoices (user_id, bill_date);

CREATE INDEX IF NOT EXISTS idx_gst_stock_user
    ON gst_stock (user_id);

CREATE INDEX IF NOT EXISTS idx_gst_stock_remaining
    ON gst_stock (user_id, remaining_qty);

CREATE INDEX IF NOT EXISTS idx_gst_stock_bill_group
    ON gst_stock (bill_group_id);
