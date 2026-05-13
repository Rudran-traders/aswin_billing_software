-- GST Stock Table: Independent stock tracking for GST billing
-- Each row is a separate stock entry (no cumulation)

CREATE TABLE gst_stock (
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

-- Row Level Security
ALTER TABLE gst_stock ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own gst_stock"
    ON gst_stock FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Index
CREATE INDEX idx_gst_stock_user ON gst_stock (user_id);
CREATE INDEX idx_gst_stock_remaining ON gst_stock (user_id, remaining_qty);
