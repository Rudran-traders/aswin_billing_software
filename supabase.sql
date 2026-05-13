-- =============================================================================
-- Rudran Traders - Supabase Database Schema (Final / Consolidated)
-- Combines: schema v1, v2, v3 (GST), migration v4 (dimensions), migration v5 (tax_type)
-- Run this in a fresh Supabase SQL Editor to set up the entire database.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. Extensions
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------------------------------------------------------------------------
-- 1. Tables (in dependency order)
-- ---------------------------------------------------------------------------

-- 1a. Products
CREATE TABLE products (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    name            TEXT NOT NULL,
    hsn_code        TEXT NOT NULL,
    gst_rate        NUMERIC NOT NULL,                  -- e.g. 5.0, 18.0, 28.0
    unit            TEXT NOT NULL,                     -- 'bags(50 kg)', 'tonnes', 'kg', 'nos', etc.
    dimensions      TEXT,                              -- optional steel spec e.g. '8mm', '10mm x 12m'
    current_stock   NUMERIC NOT NULL DEFAULT 0,        -- auto-maintained by trigger
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 1b. Partners (Suppliers & Customers)
CREATE TABLE partners (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    name                TEXT NOT NULL,
    gstin               TEXT,                          -- GST Identification Number
    phone               TEXT,
    delivery_address    TEXT,                          -- customer delivery address
    type                TEXT NOT NULL CHECK (type IN ('Supplier', 'Customer')),
    created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 1c. Invoices (Sales bill headers)
CREATE TABLE invoices (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    customer_id     UUID REFERENCES partners(id) NOT NULL,
    invoice_no      SERIAL,
    total_taxable   NUMERIC NOT NULL DEFAULT 0,
    total_gst       NUMERIC NOT NULL DEFAULT 0,
    total_amount    NUMERIC NOT NULL DEFAULT 0,
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 1d. Stock Ledger (all IN / OUT transactions)
CREATE TABLE stock_ledger (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    product_id      UUID REFERENCES products(id) NOT NULL,
    partner_id      UUID REFERENCES partners(id),      -- nullable: supplier for IN, customer for OUT
    invoice_id      UUID REFERENCES invoices(id),      -- nullable: set for OUT transactions
    qty             NUMERIC NOT NULL,
    type            TEXT NOT NULL CHECK (type IN ('IN', 'OUT')),
    vehicle_no      TEXT,
    unit_price      NUMERIC NOT NULL,                  -- buy price per unit (batch tracking)
    total_taxable   NUMERIC NOT NULL,
    total_gst       NUMERIC NOT NULL,
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 1e. GST Invoices (formal GST bills, manual or CTA-generated)
CREATE TABLE gst_invoices (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id                 UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    gst_invoice_no          INTEGER NOT NULL,
    customer_name           TEXT NOT NULL,
    customer_gstin          TEXT,
    customer_phone          TEXT,
    item_snapshot_json      JSONB NOT NULL,            -- immutable snapshot of line items at creation
    tax_summary             JSONB NOT NULL,            -- { total_taxable, total_gst }
    total_amount            NUMERIC NOT NULL,
    tax_type                TEXT NOT NULL DEFAULT 'CGST_SGST'
                                CHECK (tax_type IN ('CGST_SGST', 'IGST')),
    reference_sales_id      UUID REFERENCES invoices(id), -- NULL for manual GST bills
    created_at              TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    UNIQUE (user_id, gst_invoice_no)
);

-- ---------------------------------------------------------------------------
-- 2. Row Level Security (RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE products     ENABLE ROW LEVEL SECURITY;
ALTER TABLE partners     ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices     ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE gst_invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own products"
    ON products FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage their own partners"
    ON partners FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage their own invoices"
    ON invoices FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage their own stock_ledger"
    ON stock_ledger FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage their own gst_invoices"
    ON gst_invoices FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 3. Trigger: auto-update products.current_stock on stock_ledger INSERT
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

CREATE TRIGGER trg_update_stock
AFTER INSERT ON stock_ledger
FOR EACH ROW
EXECUTE FUNCTION update_stock_after_ledger_insert();

-- ---------------------------------------------------------------------------
-- 4. Functions / RPCs
-- ---------------------------------------------------------------------------

-- 4a. Helper: generate the next sequential GST invoice number for a user
CREATE OR REPLACE FUNCTION generate_next_gst_number(p_user_id UUID)
RETURNS INTEGER AS $$
DECLARE
    next_no INTEGER;
BEGIN
    SELECT COALESCE(MAX(gst_invoice_no), 0) + 1
    INTO next_no
    FROM gst_invoices
    WHERE user_id = p_user_id;

    RETURN next_no;
END;
$$ LANGUAGE plpgsql;

-- 4b. RPC: atomically create a GST invoice with auto-numbered gst_invoice_no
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

    SELECT generate_next_gst_number(v_user_id) INTO v_next_no;

    INSERT INTO gst_invoices (
        user_id,
        gst_invoice_no,
        customer_name,
        customer_gstin,
        customer_phone,
        item_snapshot_json,
        tax_summary,
        total_amount,
        reference_sales_id,
        tax_type,
        delivery_address,
        payment_mode,
        vehicle_no,
        bill_date,
        eway_bill_no
    ) VALUES (
        v_user_id,
        v_next_no,
        p_customer_name,
        p_customer_gstin,
        p_customer_phone,
        p_item_snapshot_json,
        p_tax_summary,
        p_total_amount,
        p_reference_sales_id,
        p_tax_type,
        p_delivery_address,
        p_payment_mode,
        p_vehicle_no,
        p_bill_date,
        p_eway_bill_no
    ) RETURNING id INTO v_new_id;

    RETURN v_new_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ---------------------------------------------------------------------------
-- 5. Performance Indexes
-- ---------------------------------------------------------------------------
CREATE INDEX idx_products_user_name
    ON products (user_id, name);

CREATE INDEX idx_partners_user_type
    ON partners (user_id, type);

CREATE INDEX idx_stock_ledger_user_product_type
    ON stock_ledger (user_id, product_id, type);

CREATE INDEX idx_stock_ledger_user_created_at
    ON stock_ledger (user_id, created_at);

CREATE INDEX idx_stock_ledger_invoice_id
    ON stock_ledger (invoice_id);

CREATE INDEX idx_invoices_user_created_at
    ON invoices (user_id, created_at);

CREATE INDEX idx_gst_invoices_user_created_at
    ON gst_invoices (user_id, created_at);

CREATE INDEX idx_gst_invoices_reference_sales_id
    ON gst_invoices (reference_sales_id);

-- GST Stock Table: Independent stock tracking for GST billing
CREATE TABLE IF NOT EXISTS gst_stock (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    supplier_name TEXT NOT NULL,
    supplier_gstin TEXT NOT NULL,
    supplier_phone TEXT NOT NULL,
    eway_bill_no TEXT,
    delivery_address TEXT,
    vehicle_no TEXT,
    bill_date TEXT NOT NULL,
    product_name TEXT NOT NULL,
    hsn_code TEXT NOT NULL,
    gst_rate NUMERIC NOT NULL,
    unit TEXT NOT NULL,
    qty NUMERIC NOT NULL,
    unit_price NUMERIC NOT NULL,
    remaining_qty NUMERIC NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Row Level Security for gst_stock
ALTER TABLE gst_stock ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own gst_stock"
    ON gst_stock FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_gst_stock_user ON gst_stock (user_id);
CREATE INDEX IF NOT EXISTS idx_gst_stock_remaining ON gst_stock (user_id, remaining_qty);