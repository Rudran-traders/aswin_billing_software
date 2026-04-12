-- Add missing columns to gst_invoices for full per-invoice snapshot storage
ALTER TABLE gst_invoices ADD COLUMN IF NOT EXISTS delivery_address TEXT;
ALTER TABLE gst_invoices ADD COLUMN IF NOT EXISTS payment_mode TEXT;
ALTER TABLE gst_invoices ADD COLUMN IF NOT EXISTS vehicle_no TEXT;
ALTER TABLE gst_invoices ADD COLUMN IF NOT EXISTS bill_date TEXT;
