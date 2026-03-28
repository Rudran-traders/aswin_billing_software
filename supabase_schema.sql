-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Products Table
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    hsn_code TEXT NOT NULL,
    gst_rate NUMERIC NOT NULL, -- e.g., 18.0
    unit TEXT NOT NULL, -- 'Bags', 'Tonnes', 'Rods'
    current_stock NUMERIC DEFAULT 0 NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Partners Table (Suppliers and Customers)
CREATE TABLE partners (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    gstin TEXT,
    phone TEXT,
    type TEXT CHECK (type IN ('Supplier', 'Customer')) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Stock Ledger Table (Transactions)
CREATE TABLE stock_ledger (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID REFERENCES products(id) NOT NULL,
    partner_id UUID REFERENCES partners(id), -- Optional, links to buyer/seller
    qty NUMERIC NOT NULL,
    type TEXT CHECK (type IN ('IN', 'OUT')) NOT NULL,
    vehicle_no TEXT,
    unit_price NUMERIC NOT NULL,
    total_taxable NUMERIC NOT NULL,
    total_gst NUMERIC NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Trigger Function to Update Stock
CREATE OR REPLACE FUNCTION update_stock_after_ledger_insert()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.type = 'IN' THEN
        UPDATE products
        SET current_stock = current_stock + NEW.qty
        WHERE id = NEW.product_id;
    ELSIF NEW.type = 'OUT' THEN
        UPDATE products
        SET current_stock = current_stock - NEW.qty
        WHERE id = NEW.product_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 5. Trigger Definition
CREATE TRIGGER trg_update_stock
AFTER INSERT ON stock_ledger
FOR EACH ROW
EXECUTE FUNCTION update_stock_after_ledger_insert();

-- Row Level Security (RLS) Policies
-- Enable RLS
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_ledger ENABLE ROW LEVEL SECURITY;

-- Create policies (Allow all for authenticated users for this internal tool)
-- In a real app, you might restrict this further.
CREATE POLICY "Allow all access to authenticated users" ON products FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Allow all access to authenticated users" ON partners FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Allow all access to authenticated users" ON stock_ledger FOR ALL USING (auth.role() = 'authenticated');

-- Seed Data (Optional - for testing)
INSERT INTO products (name, hsn_code, gst_rate, unit, current_stock) VALUES
('Cement (UltraTech)', '2523', 28.0, 'Bags', 100),
('River Sand', '2505', 5.0, 'Tonnes', 500),
('Steel Rods (12mm)', '7214', 18.0, 'Tonnes', 50);

INSERT INTO partners (name, gstin, phone, type) VALUES
('ABC Constructions', '29ABCDE1234F1Z5', '9876543210', 'Customer'),
('XYZ Cement Works', '29XYZDE1234F1Z5', '9123456780', 'Supplier');
