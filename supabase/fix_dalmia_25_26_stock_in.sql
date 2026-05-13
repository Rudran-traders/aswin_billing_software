  BEGIN;

-- Insert one opening-stock IN row for Dalmia 25-26.
-- qty = 521  (= 575 total OUT + 110 expected Apr-19 closing − 164 existing IN)
-- Placed on 2026-04-01 so it precedes all OUT rows from INV-1 onward.
INSERT INTO public.stock_ledger
  (id, user_id, product_id, partner_id, invoice_id, qty, type, vehicle_no,
   unit_price, total_taxable, total_gst, created_at, bill_date)
VALUES
  (gen_random_uuid(),
   '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   NULL,
   NULL,
   521,
   'IN', '', 220.34,
   0, 0,
   '2026-04-01 00:00:00+00', '2026-04-01');

-- Verify: must return total_in=685, total_out=575, net_available=110.
SELECT
  SUM(CASE WHEN type = 'IN'  THEN qty ELSE 0 END)   AS total_in,
  SUM(CASE WHEN type = 'OUT' THEN qty ELSE 0 END)   AS total_out,
  SUM(CASE WHEN type = 'IN'  THEN qty ELSE -qty END) AS net_available
FROM public.stock_ledger
WHERE product_id = 'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb';

COMMIT;
