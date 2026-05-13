BEGIN;

-- Pre-flight verification: expected 13 / 10 / 2
SELECT 'stock_ledger rows on 2026-04-20' AS label, COUNT(*) FROM public.stock_ledger WHERE bill_date = '2026-04-20'
UNION ALL SELECT 'invoices on 2026-04-20',                COUNT(*) FROM public.invoices WHERE bill_date = '2026-04-20'
UNION ALL SELECT 'Apr-20-created dalmia 26-27 products',  COUNT(*) FROM public.products
  WHERE id IN ('1ff0b031-b701-4b38-a259-06949cfff8fc', 'c0a70d5d-0b49-4309-8dae-c82be5bd9abf');

-- 1. Delete every stock_ledger row (IN and OUT) dated 2026-04-20.
--    Removes both Apr-20 stock-ins and Apr-20 bill line items in one pass.
DELETE FROM public.stock_ledger
WHERE bill_date = '2026-04-20';

-- 2. Delete the 10 invoices dated 2026-04-20 (INV-109 through INV-118).
--    Their OUT rows are already gone after step 1.
DELETE FROM public.invoices
WHERE bill_date = '2026-04-20';

-- 3. Delete the two "dalmia 26-27" products created on 2026-04-20.
--    Both have zero ledger rows remaining after step 1.
DELETE FROM public.products
WHERE id IN (
  '1ff0b031-b701-4b38-a259-06949cfff8fc',
  'c0a70d5d-0b49-4309-8dae-c82be5bd9abf'
);

-- 4. Rewind the invoice_no sequence so the next bill is INV-109.
--    setval(seq, 108, true) makes the next nextval() return 109.
SELECT setval(
  pg_get_serial_sequence('public.invoices', 'invoice_no'),
  108,
  true
);

COMMIT;

-- Post-check: all three counts must be 0, and next_invoice_no must be 109.
SELECT
  (SELECT COUNT(*) FROM public.stock_ledger WHERE bill_date = '2026-04-20') AS ledger_left,
  (SELECT COUNT(*) FROM public.invoices      WHERE bill_date = '2026-04-20') AS invoices_left,
  (SELECT COUNT(*) FROM public.products
     WHERE id IN (
       '1ff0b031-b701-4b38-a259-06949cfff8fc',
       'c0a70d5d-0b49-4309-8dae-c82be5bd9abf'
     ))                                                                       AS products_left,
  (SELECT COALESCE(MAX(invoice_no), 0) + 1 FROM public.invoices)              AS next_invoice_no;
