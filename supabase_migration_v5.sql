-- BuildStock Database Schema V5: Tax Type per GST Invoice
-- Run this in Supabase SQL Editor after deploying the updated code.

-- 1. Add tax_type column to gst_invoices (defaults to CGST_SGST for all existing records)
ALTER TABLE gst_invoices
  ADD COLUMN IF NOT EXISTS tax_type TEXT DEFAULT 'CGST_SGST'
  CHECK (tax_type IN ('CGST_SGST', 'IGST'));

-- 2. Update create_gst_invoice RPC to accept and store tax_type
CREATE OR REPLACE FUNCTION create_gst_invoice(
    p_customer_name TEXT,
    p_customer_gstin TEXT,
    p_customer_phone TEXT,
    p_item_snapshot_json JSONB,
    p_tax_summary JSONB,
    p_total_amount NUMERIC,
    p_reference_sales_id UUID DEFAULT NULL,
    p_tax_type TEXT DEFAULT 'CGST_SGST'
) RETURNS UUID AS $$
DECLARE
    v_next_no INTEGER;
    v_new_id UUID;
    v_user_id UUID;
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
        tax_type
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
        p_tax_type
    ) RETURNING id INTO v_new_id;

    RETURN v_new_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
