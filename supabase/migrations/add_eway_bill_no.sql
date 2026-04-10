-- Add eway_bill_no column to gst_invoices (for manual GST bills)
ALTER TABLE gst_invoices ADD COLUMN IF NOT EXISTS eway_bill_no TEXT;

-- Add eway_bill_no column to invoices (for sales bills from Billing page)
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS eway_bill_no TEXT;
