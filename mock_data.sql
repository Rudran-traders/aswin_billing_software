-- 1. Insert Products
INSERT INTO products (name, hsn_code, gst_rate, unit, current_stock) VALUES
('UltraTech Cement', '2523', 28.0, 'Bags', 0),
('ACC Cement', '2523', 28.0, 'Bags', 0),
('River Sand', '2505', 5.0, 'Tonnes', 0),
('M-Sand', '2505', 5.0, 'Tonnes', 0),
('Steel Rods (10mm)', '7214', 18.0, 'Tonnes', 0),
('Steel Rods (12mm)', '7214', 18.0, 'Tonnes', 0),
('Bricks (Red)', '6904', 5.0, 'Nos', 0);

-- 2. Insert Partners (Suppliers)
INSERT INTO partners (name, gstin, phone, type) VALUES
('BuildWell Cements Ltd', '29ABCDE1234F1Z5', '9876543210', 'Supplier'),
('Sandy Shores Mining', '29XYZDE1234F1Z5', '9123456780', 'Supplier'),
('Steely Dan Corp', '29LMNOP1234F1Z5', '9988776655', 'Supplier');

-- 3. Insert Partners (Customers)
INSERT INTO partners (name, gstin, phone, type) VALUES
('Prestige Constructions', '29PQRST1234F1Z5', '8877665544', 'Customer'),
('Sobha Developers', '29UVWXY1234F1Z5', '7766554433', 'Customer'),
('Local Contractor Ramesh', '29GHIJK1234F1Z5', '6655443322', 'Customer');

-- 4. Insert Stock Ledger (IN - Purchases)
-- Note: The trigger 'trg_update_stock' will automatically update the 'products.current_stock' table.

-- Purchase 500 Bags of UltraTech Cement
INSERT INTO stock_ledger (product_id, partner_id, qty, type, vehicle_no, unit_price, total_taxable, total_gst)
SELECT 
    p.id, 
    s.id, 
    500, 
    'IN', 
    'KA-01-AA-1111', 
    350, 
    (500 * 350), 
    (500 * 350 * 0.28)
FROM products p, partners s
WHERE p.name = 'UltraTech Cement' AND s.name = 'BuildWell Cements Ltd';

-- Purchase 100 Tonnes of River Sand
INSERT INTO stock_ledger (product_id, partner_id, qty, type, vehicle_no, unit_price, total_taxable, total_gst)
SELECT 
    p.id, 
    s.id, 
    100, 
    'IN', 
    'KA-02-BB-2222', 
    1500, 
    (100 * 1500), 
    (100 * 1500 * 0.05)
FROM products p, partners s
WHERE p.name = 'River Sand' AND s.name = 'Sandy Shores Mining';

-- Purchase 50 Tonnes of Steel Rods (12mm)
INSERT INTO stock_ledger (product_id, partner_id, qty, type, vehicle_no, unit_price, total_taxable, total_gst)
SELECT 
    p.id, 
    s.id, 
    50, 
    'IN', 
    'KA-05-EE-5555', 
    55000, 
    (50 * 55000), 
    (50 * 55000 * 0.18)
FROM products p, partners s
WHERE p.name = 'Steel Rods (12mm)' AND s.name = 'Steely Dan Corp';


-- 5. Insert Stock Ledger (OUT - Sales)
-- Note: The trigger will automatically deduct stock.

-- Sell 100 Bags of UltraTech Cement to Prestige
INSERT INTO stock_ledger (product_id, partner_id, qty, type, vehicle_no, unit_price, total_taxable, total_gst)
SELECT 
    p.id, 
    c.id, 
    100, 
    'OUT', 
    'KA-03-CC-3333', 
    450, 
    (100 * 450), 
    (100 * 450 * 0.28)
FROM products p, partners c
WHERE p.name = 'UltraTech Cement' AND c.name = 'Prestige Constructions';

-- Sell 20 Tonnes of River Sand to Sobha
INSERT INTO stock_ledger (product_id, partner_id, qty, type, vehicle_no, unit_price, total_taxable, total_gst)
SELECT 
    p.id, 
    c.id, 
    20, 
    'OUT', 
    'KA-04-DD-4444', 
    2000, 
    (20 * 2000), 
    (20 * 2000 * 0.05)
FROM products p, partners c
WHERE p.name = 'River Sand' AND c.name = 'Sobha Developers';
