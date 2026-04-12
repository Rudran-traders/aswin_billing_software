-- Update create_gst_invoice RPC to accept eway_bill_no parameter
-- The column was added in add_eway_bill_no.sql but the function was not updated.
CREATE OR REPLACE FUNCTION create_gst_invoice(
    p_customer_name TEXT,
    p_customer_gstin TEXT,
    p_customer_phone TEXT,
    p_item_snapshot_json JSONB,
    p_tax_summary JSONB,
    p_total_amount NUMERIC,
    p_reference_sales_id UUID DEFAULT NULL,
    p_tax_type TEXT DEFAULT 'CGST_SGST',
    p_delivery_address TEXT DEFAULT NULL,
    p_payment_mode TEXT DEFAULT NULL,
    p_vehicle_no TEXT DEFAULT NULL,
    p_bill_date TEXT DEFAULT NULL,
    p_eway_bill_no TEXT DEFAULT NULL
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
        NULLIF(p_bill_date, '')::DATE,
        p_eway_bill_no
    ) RETURNING id INTO v_new_id;

    RETURN v_new_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
