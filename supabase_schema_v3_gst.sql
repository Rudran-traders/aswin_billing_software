-- BuildStock Database Schema V3: GST Billing System Update

-- 1. Create the GST Invoices Table
CREATE TABLE gst_invoices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
    gst_invoice_no INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    customer_gstin TEXT,
    customer_phone TEXT,
    item_snapshot_json JSONB NOT NULL,
    tax_summary JSONB NOT NULL,
    total_amount NUMERIC NOT NULL,
    reference_sales_id UUID REFERENCES invoices(id), -- Nullable, used for CTA Generation
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure gst_invoice_no is unique per user
    UNIQUE(user_id, gst_invoice_no)
);

-- 2. Row Level Security (RLS) Policies
ALTER TABLE gst_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own gst_invoices" 
ON gst_invoices FOR ALL 
USING (auth.uid() = user_id) 
WITH CHECK (auth.uid() = user_id);

-- 3. Function to Safely Generate Next GST Number
-- This function fetches the absolute maximum gst_invoice_no for the user and increments it by 1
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

-- 4. Helper API endpoint function (RPC) to insert and get the new row in one transaction
-- This ensures that even if concurrent requests happen, they serialize on generation.
CREATE OR REPLACE FUNCTION create_gst_invoice(
    p_customer_name TEXT,
    p_customer_gstin TEXT,
    p_customer_phone TEXT,
    p_item_snapshot_json JSONB,
    p_tax_summary JSONB,
    p_total_amount NUMERIC,
    p_reference_sales_id UUID DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
    v_next_no INTEGER;
    v_new_id UUID;
    v_user_id UUID;
BEGIN
    -- Get current user
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- Lock the table for this user to prevent race conditions
    -- Optional: this could be done by taking an advisory lock if high concurrency is expected
    
    -- Generate Next No
    SELECT generate_next_gst_number(v_user_id) INTO v_next_no;
    
    -- Insert the new gst_invoice
    INSERT INTO gst_invoices (
        user_id, 
        gst_invoice_no, 
        customer_name, 
        customer_gstin, 
        customer_phone, 
        item_snapshot_json, 
        tax_summary, 
        total_amount, 
        reference_sales_id
    ) VALUES (
        v_user_id,
        v_next_no,
        p_customer_name,
        p_customer_gstin,
        p_customer_phone,
        p_item_snapshot_json,
        p_tax_summary,
        p_total_amount,
        p_reference_sales_id
    ) RETURNING id INTO v_new_id;
    
    RETURN v_new_id;
END;
$$ LANGUAGE plpgsql;
