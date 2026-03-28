-- BuildStock Database Schema V2 with Row Level Security

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Products Table
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    name TEXT NOT NULL,
    hsn_code TEXT NOT NULL,
    gst_rate NUMERIC NOT NULL,
    unit TEXT NOT NULL,
    current_stock NUMERIC DEFAULT 0 NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Partners Table (Suppliers and Customers)
CREATE TABLE partners (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    name TEXT NOT NULL,
    gstin TEXT,
    phone TEXT,
    type TEXT CHECK (type IN ('Supplier', 'Customer')) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Invoices Table (For grouping Sales Bills)
CREATE TABLE invoices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    customer_id UUID REFERENCES partners(id) NOT NULL,
    invoice_no SERIAL,
    total_taxable NUMERIC NOT NULL DEFAULT 0,
    total_gst NUMERIC NOT NULL DEFAULT 0,
    total_amount NUMERIC NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Stock Ledger Table (Transactions)
CREATE TABLE stock_ledger (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    product_id UUID REFERENCES products(id) NOT NULL,
    partner_id UUID REFERENCES partners(id), -- Optional, links to buyer/supplier
    invoice_id UUID REFERENCES invoices(id), -- Nullable, used for OUT transactions
    qty NUMERIC NOT NULL,
    type TEXT CHECK (type IN ('IN', 'OUT')) NOT NULL,
    vehicle_no TEXT,
    unit_price NUMERIC NOT NULL,
    total_taxable NUMERIC NOT NULL,
    total_gst NUMERIC NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Trigger Function to Update Stock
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

-- 6. Trigger Definition
CREATE TRIGGER trg_update_stock
AFTER INSERT ON stock_ledger
FOR EACH ROW
EXECUTE FUNCTION update_stock_after_ledger_insert();

-- Row Level Security (RLS) Policies
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_ledger ENABLE ROW LEVEL SECURITY;

-- Create policies so users can only access their own data
CREATE POLICY "Users can manage their own products" ON products FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can manage their own partners" ON partners FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can manage their own invoices" ON invoices FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can manage their own stock_ledger" ON stock_ledger FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
