-- ============================================================================
-- Restore missing stock_ledger OUT rows from historical bills.
--
-- Context: 34 "Dalmia 25-26" line-items were deleted from stock_ledger but
-- are still required by existing invoices (INV-1 through INV-108). Without
-- them, those bills render empty item lists while the invoice total_amount
-- stays correct. This script re-inserts every missing row, fully linked by
-- foreign key to products, partners, and invoices.
--
-- Source of truth: the user-supplied bill line-item table (142 items).
-- Product 'Dalmia 25-26' has one variant, purchased at unit_price 220.34
-- (IN row 15d07193, 2026-04-03). A second IN at 216.10 was added 2026-04-20,
-- so every restored row (all dated before 2026-04-20) uses unit_price 220.34.
--
-- Totals are taken directly from each invoice's stored total_taxable and
-- total_gst (subtracting any already-present line items), so the sum of all
-- OUT rows for an invoice will exactly equal the invoice's stored totals.
--
-- Safety:
--   1. Wrapped in a transaction -- if any row fails, nothing is written.
--   2. Takes a fresh snapshot table (stock_ledger_backup_<ts>) first.
--   3. RUN ONCE ONLY. There is no UNIQUE constraint on (invoice_id,
--      product_id), so re-running will create duplicates.
-- ============================================================================

BEGIN;

-- 1. Safety snapshot (full copy, not just schema) so you can recover in one
--    step if anything looks wrong after the insert.
CREATE TABLE IF NOT EXISTS stock_ledger_backup_20260420
  AS TABLE public.stock_ledger;

-- 2. Insert 34 missing Dalmia 25-26 OUT rows.
INSERT INTO public.stock_ledger
  (id, user_id, product_id, partner_id, invoice_id, qty, type, vehicle_no,
   unit_price, total_taxable, total_gst, created_at, bill_date)
VALUES
  -- INV-1  Dalmia 25-26  qty 10  sale rate 271.19  (mahandaran)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'b8da7fa3-76e7-464a-a850-81fac5b19b8c',
   '0fa352ff-92f5-42d9-8f60-a6735082a1b3',
   '10', 'OUT', '', '220.34',
   '2711.8644067796613', '488.135593220339',
   '2026-04-03 09:15:43.807272+00', '2026-04-01'),

  -- INV-2  Dalmia 25-26  qty 1  sale rate 254.24  (siva)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'af7dc9bc-2c6f-4317-8afe-64ebfd754eb5',
   '1df13850-365f-48f4-a4c4-c2828ad87cf5',
   '1', 'OUT', '', '220.34',
   '254.23728813559325', '45.76271186440678',
   '2026-04-03 10:17:21.356712+00', '2026-04-01'),

  -- INV-4  Dalmia 25-26  qty 10  sale rate 271.19  (muguran)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   '3d15e2fe-02c2-4d97-bb68-e1397c81c29c',
   '4141551c-bfc4-43da-89cd-15e7284549f2',
   '10', 'OUT', '', '220.34',
   '2711.8644067796613', '488.135593220339',
   '2026-04-04 03:27:39.713216+00', '2026-04-02'),

  -- INV-5  Dalmia 25-26  qty 5  sale rate 271.19  (guna)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'ee95c749-5fb2-4cfd-8987-010cadc00bc8',
   '23ba7569-d5a3-4b79-9dba-3371021aea04',
   '5', 'OUT', '', '220.34',
   '1355.9322033898306', '244.0677966101695',
   '2026-04-04 03:29:26.967357+00', '2026-04-02'),

  -- INV-7  Dalmia 25-26  qty 10  sale rate 271.19  (karthi)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'ee944184-8856-4ffd-ab3c-49a194da9a35',
   'c398d101-d3dc-4898-90e7-c09ca843abc7',
   '10', 'OUT', '', '220.34',
   '2711.8644067796613', '488.135593220339',
   '2026-04-04 03:32:57.875367+00', '2026-04-03'),

  -- INV-8  Dalmia 25-26  qty 5  sale rate 271.19  (muguran)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   '3d15e2fe-02c2-4d97-bb68-e1397c81c29c',
   '2252f781-caa2-4ba2-829b-752fee89dcfe',
   '5', 'OUT', '', '220.34',
   '1355.9322033898306', '244.0677966101695',
   '2026-04-04 03:34:36.882046+00', '2026-04-03'),

  -- INV-12  Dalmia 25-26  qty 1  sale rate 271.19  (siva)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'af7dc9bc-2c6f-4317-8afe-64ebfd754eb5',
   '77b2fbe6-3c10-47a4-bab4-6cbed4b5837d',
   '1', 'OUT', '', '220.34',
   '271.1864406779661', '48.813559322033896',
   '2026-04-04 03:59:50.38658+00', '2026-04-04'),

  -- INV-14  Dalmia 25-26  qty 3  sale rate 271.19  (local sales)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e8bc97c1-97d0-47f0-b219-aabc576a1a3d',
   '7a7e7daf-96f4-4e3b-9aeb-b47208da9730',
   '3', 'OUT', '', '220.34',
   '813.5593220338983', '146.44067796610167',
   '2026-04-04 04:57:15.791981+00', '2026-04-04'),

  -- INV-15  Dalmia 25-26  qty 1  sale rate 237.29  (ramalingam)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'f63d2225-c5d0-4cd5-b32e-bc65df2f1293',
   'd339db6f-0baa-44af-9269-573088b5b4f6',
   '1', 'OUT', '', '220.34',
   '237.28813559322035', '42.71186440677966',
   '2026-04-04 05:33:37.96783+00', '2026-04-04'),

  -- INV-16  Dalmia 25-26  qty 2  sale rate 271.19  (local sales)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e8bc97c1-97d0-47f0-b219-aabc576a1a3d',
   '44a3d05d-992f-4ce0-bb65-fc278d52b7c0',
   '2', 'OUT', '', '220.34',
   '542.3728813559322', '97.62711864406779',
   '2026-04-04 06:32:26.985032+00', '2026-04-04'),

  -- INV-21  Dalmia 25-26  qty 1  sale rate 245.76  (local sales)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e8bc97c1-97d0-47f0-b219-aabc576a1a3d',
   '93a11a3d-5e35-4926-aa2f-025ee7598a5c',
   '1', 'OUT', '', '220.34',
   '245.76271186440678', '44.23728813559322',
   '2026-04-05 05:49:43.095637+00', '2026-04-05'),

  -- INV-26  Dalmia 25-26  qty 2  sale rate 254.24  (mani vel)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'fe4187c4-378d-44e7-a565-03e06d5a0136',
   'cc2e56fc-892b-41ab-878a-c21bb836856b',
   '2', 'OUT', '', '220.34',
   '508.4745762711865', '91.52542372881356',
   '2026-04-06 06:58:39.067757+00', '2026-04-06'),

  -- INV-42  Dalmia 25-26  qty 30  sale rate 271.19  (muguran)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   '3d15e2fe-02c2-4d97-bb68-e1397c81c29c',
   '53ae73c0-9849-462a-aef3-164d2c8a6b97',
   '30', 'OUT', '', '220.34',
   '8135.593220338984', '1464.406779661017',
   '2026-04-09 02:05:37.315229+00', '2026-04-09'),

  -- INV-44  Dalmia 25-26  qty 2  sale rate 271.19  (local sales)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e8bc97c1-97d0-47f0-b219-aabc576a1a3d',
   'af64c94c-51a5-4514-9737-7fbf316f3147',
   '2', 'OUT', '', '220.34',
   '542.3728813559322', '97.62711864406779',
   '2026-04-09 03:04:59.44684+00', '2026-04-09'),

  -- INV-49  Dalmia 25-26  qty 10  sale rate 233.05  (ramalingam)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'f63d2225-c5d0-4cd5-b32e-bc65df2f1293',
   '8719a33a-8090-4b2e-9bd1-0131b0979b0f',
   '10', 'OUT', '', '220.34',
   '2330.5084745762715', '419.49152542372883',
   '2026-04-10 02:59:48.265732+00', '2026-04-10'),

  -- INV-53  Dalmia 25-26  qty 50  sale rate 271.19  (ER bala)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e1d83b94-b605-46e4-a7e6-a9d400fae681',
   '0c663cd4-d7d8-49e5-9d60-39f2f407099b',
   '50', 'OUT', '', '220.34',
   '13559.322033898306', '2440.677966101695',
   '2026-04-11 06:51:09.919841+00', '2026-04-11'),

  -- INV-60  Dalmia 25-26  qty 20  sale rate 271.19  (ER bala)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e1d83b94-b605-46e4-a7e6-a9d400fae681',
   '8bcaac07-ef32-4ea0-a744-73840bf297a7',
   '20', 'OUT', '', '220.34',
   '5423.728813559323', '976.271186440678',
   '2026-04-13 09:51:58.672479+00', '2026-04-13'),

  -- INV-61  Dalmia 25-26  qty 10  sale rate 271.19  (local sales)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e8bc97c1-97d0-47f0-b219-aabc576a1a3d',
   '7217d44c-c6f8-4e2d-8ade-457df83fec8c',
   '10', 'OUT', '', '220.34',
   '2711.8644067796613', '488.135593220339',
   '2026-04-13 11:24:20.594745+00', '2026-04-13'),

  -- INV-66  Dalmia 25-26  qty 10  sale rate 271.19  (local sales)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e8bc97c1-97d0-47f0-b219-aabc576a1a3d',
   '3587b60a-dc23-4ec1-9d57-00c9a6904da3',
   '10', 'OUT', '', '220.34',
   '2711.8644067796613', '488.135593220339',
   '2026-04-14 09:27:55.961221+00', '2026-04-14'),

  -- INV-67  Dalmia 25-26  qty 2  sale rate 233.05  (ramalingam)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'f63d2225-c5d0-4cd5-b32e-bc65df2f1293',
   '24a6bf49-c54f-44c6-8742-7975cf423ab9',
   '2', 'OUT', '', '220.34',
   '466.10169491525426', '83.89830508474576',
   '2026-04-14 09:28:17.993191+00', '2026-04-14'),

  -- INV-68  Dalmia 25-26  qty 10  sale rate 271.19  (prasanth)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   '072b52f7-2687-40b5-bbd9-8468839dcade',
   'faca6368-9cf4-4d28-8818-526f6959ef57',
   '10', 'OUT', '', '220.34',
   '2711.8644067796613', '488.135593220339',
   '2026-04-14 09:29:38.073501+00', '2026-04-14'),

  -- INV-71  Dalmia 25-26  qty 50  sale rate 271.19  (vadivel)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'f6d11f2e-bd1a-489c-a634-e0e6e2830df8',
   '50f2ed57-5bc8-4848-9491-043d35cc9e35',
   '50', 'OUT', '', '220.34',
   '13559.322033898306', '2440.677966101695',
   '2026-04-15 11:44:00.53942+00', '2026-04-15'),

  -- INV-72  Dalmia 25-26  qty 1  sale rate 271.19  (ramalingam)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'f63d2225-c5d0-4cd5-b32e-bc65df2f1293',
   'b36121fe-ed8c-48ae-a2f8-5f0b919c93d0',
   '1', 'OUT', '', '220.34',
   '271.1864406779661', '48.813559322033896',
   '2026-04-15 11:44:49.776278+00', '2026-04-15'),

  -- INV-73  Dalmia 25-26  qty 3  sale rate 271.19  (local sales)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e8bc97c1-97d0-47f0-b219-aabc576a1a3d',
   '38fc1448-aa8a-4bc8-89b8-435936e4f7ef',
   '3', 'OUT', '', '220.34',
   '813.5593220338983', '146.44067796610167',
   '2026-04-15 11:45:39.358374+00', '2026-04-15'),

  -- INV-75  Dalmia 25-26  qty 3  sale rate 271.19  (kumar)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   '88429bb9-3c1a-4e00-b8f4-361b8f04f122',
   'd781fcbd-9bd2-4993-94c7-d894413a9348',
   '3', 'OUT', '', '220.34',
   '813.5593220338983', '146.44067796610167',
   '2026-04-15 11:48:34.558063+00', '2026-04-15'),

  -- INV-82  Dalmia 25-26  qty 4  sale rate 271.19  (local sales)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e8bc97c1-97d0-47f0-b219-aabc576a1a3d',
   '25e5d3f0-f2ac-4172-9b15-8c4c5f157d55',
   '4', 'OUT', '', '220.34',
   '1084.7457627118645', '195.25423728813558',
   '2026-04-16 09:52:03.550421+00', '2026-04-16'),

  -- INV-83  Dalmia 25-26  qty 5  sale rate 271.19  (kumar)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   '88429bb9-3c1a-4e00-b8f4-361b8f04f122',
   '4ea3fb27-613a-4333-9a2e-c3b1b98f5522',
   '5', 'OUT', '', '220.34',
   '1355.9322033898306', '244.0677966101695',
   '2026-04-16 09:52:50.038544+00', '2026-04-16'),

  -- INV-85  Dalmia 25-26  qty 10  sale rate 271.19  (mahandaran)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'b8da7fa3-76e7-464a-a850-81fac5b19b8c',
   'b4c52250-4a3a-4975-b2e9-eba23cf1dd1a',
   '10', 'OUT', '', '220.34',
   '2711.8644067796613', '488.135593220339',
   '2026-04-16 12:03:14.219171+00', '2026-04-16'),

  -- INV-92  Dalmia 25-26  qty 50  sale rate 266.95  (karthik)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   '64d12d6b-976a-4e95-ba93-72543273e64b',
   '93c5b84a-23fe-44fc-98b1-3a6e838c7a9f',
   '50', 'OUT', '', '220.34',
   '13347.457627118643', '2402.5423728813557',
   '2026-04-17 12:15:54.527859+00', '2026-04-17'),

  -- INV-93  Dalmia 25-26  qty 10  sale rate 271.19  (kumar)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   '88429bb9-3c1a-4e00-b8f4-361b8f04f122',
   '0c45f6da-b322-4683-879b-a9b29271b56e',
   '10', 'OUT', '', '220.34',
   '2711.8644067796613', '488.135593220339',
   '2026-04-18 11:55:37.28842+00', '2026-04-18'),

  -- INV-94  Dalmia 25-26  qty 5  sale rate 271.19  (local sales)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'e8bc97c1-97d0-47f0-b219-aabc576a1a3d',
   'd576524d-5ac7-4a4b-baeb-bdb7b66557d2',
   '5', 'OUT', '', '220.34',
   '1355.9322033898306', '244.0677966101695',
   '2026-04-18 11:56:01.706274+00', '2026-04-18'),

  -- INV-101  Dalmia 25-26  qty 50  sale rate 266.95  (karthik)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   '64d12d6b-976a-4e95-ba93-72543273e64b',
   '7dca648c-5f62-4b0c-8faa-deadbcd4562f',
   '50', 'OUT', '', '220.34',
   '13347.457627118643', '2402.5423728813557',
   '2026-04-19 07:07:58.537769+00', '2026-04-19'),

  -- INV-102  Dalmia 25-26  qty 10  sale rate 271.19  (mahandaran)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   'b8da7fa3-76e7-464a-a850-81fac5b19b8c',
   '97fd86ca-059f-4e19-bb79-f9a28662389b',
   '10', 'OUT', '', '220.34',
   '2711.8644067796613', '488.135593220339',
   '2026-04-19 07:08:30.559114+00', '2026-04-19'),

  -- INV-108  Dalmia 25-26  qty 15  sale rate 271.19  (muguran)
  (gen_random_uuid(), '4c3dd66d-5964-4f64-90b6-1e1058a02637',
   'c23cf92e-a9c1-4fc0-b5b9-865967e3bbcb',
   '3d15e2fe-02c2-4d97-bb68-e1397c81c29c',
   '84a9eb01-9554-4565-920e-fa91658c2ec8',
   '15', 'OUT', '', '220.34',
   '4067.796610169492', '732.2033898305085',
   '2026-04-19 07:11:58.653628+00', '2026-04-19');

-- 3. Verification query: every restored invoice's OUT-row totals should now
--    equal the invoice's stored total_taxable and total_gst. Run this AFTER
--    the insert but BEFORE the COMMIT.  Any row here is a mismatch.
--
-- SELECT i.invoice_no, i.total_taxable AS inv_taxable,
--        ROUND(SUM(sl.total_taxable)::numeric, 4) AS ledger_taxable,
--        i.total_gst AS inv_gst,
--        ROUND(SUM(sl.total_gst)::numeric, 4) AS ledger_gst
--   FROM public.invoices i
--   JOIN public.stock_ledger sl ON sl.invoice_id = i.id
--  WHERE i.invoice_no IN (1,2,4,5,7,8,12,14,15,16,21,26,42,44,49,53,60,61,66,
--                          67,68,71,72,73,75,82,83,85,92,93,94,101,102,108)
--  GROUP BY i.invoice_no, i.total_taxable, i.total_gst
--  HAVING ROUND(SUM(sl.total_taxable)::numeric, 2) <> ROUND(i.total_taxable::numeric, 2)
--      OR ROUND(SUM(sl.total_gst)::numeric, 2) <> ROUND(i.total_gst::numeric, 2);

COMMIT;

-- ============================================================================
-- Rollback (only if something looks wrong AFTER commit):
--   BEGIN;
--   DROP TABLE public.stock_ledger;
--   ALTER TABLE stock_ledger_backup_20260420 RENAME TO stock_ledger;
--   COMMIT;
-- NOTE: you will lose FK names / indexes on rollback, so prefer fixing
-- forward with targeted DELETEs if possible.
-- ============================================================================
