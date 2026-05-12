-- Add bill_group_id to group multiple products under one supplier bill
ALTER TABLE gst_stock
  ADD COLUMN IF NOT EXISTS bill_group_id UUID;

-- Partial unique index: eway_bill_no must be unique per user, but only when not null
-- Existing rows with NULL eway_bill_no are unaffected
CREATE UNIQUE INDEX IF NOT EXISTS idx_gst_stock_eway_unique
  ON gst_stock (user_id, eway_bill_no)
  WHERE eway_bill_no IS NOT NULL;
