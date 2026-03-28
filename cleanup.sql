-- This script will delete the extra 'River Sand' and all 'UltraTech' products.
-- It also deletes any related stock ledger entries to prevent foreign key errors.

-- 1. Delete ledger entries for the duplicate River Sand (keeping the first one)
DELETE FROM stock_ledger 
WHERE product_id IN (
    SELECT id FROM products WHERE name ILIKE '%river sand%' OFFSET 1
);

-- 2. Delete the extra River Sand products
DELETE FROM products 
WHERE id IN (
    SELECT id FROM products WHERE name ILIKE '%river sand%' OFFSET 1
);

-- 3. Delete ledger entries for any 'UltraTech' cement
DELETE FROM stock_ledger 
WHERE product_id IN (
    SELECT id FROM products WHERE name ILIKE '%ultratech%'
);

-- 4. Delete the 'UltraTech' products
DELETE FROM products 
WHERE name ILIKE '%ultratech%';
