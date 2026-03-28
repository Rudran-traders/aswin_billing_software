export const mockProducts = [
	{ id: 'p1', name: 'UltraTech Cement', hsn_code: '2523', gst_rate: 28.0, unit: 'Bags', current_stock: 400 },
	{ id: 'p2', name: 'ACC Cement', hsn_code: '2523', gst_rate: 28.0, unit: 'Bags', current_stock: 0 },
	{ id: 'p3', name: 'River Sand', hsn_code: '2505', gst_rate: 5.0, unit: 'Tonnes', current_stock: 80 },
	{ id: 'p4', name: 'M-Sand', hsn_code: '2505', gst_rate: 5.0, unit: 'Tonnes', current_stock: 0 },
	{ id: 'p5', name: 'Steel Rods (10mm)', hsn_code: '7214', gst_rate: 18.0, unit: 'Tonnes', current_stock: 0 },
	{ id: 'p6', name: 'Steel Rods (12mm)', hsn_code: '7214', gst_rate: 18.0, unit: 'Tonnes', current_stock: 50 },
	{ id: 'p7', name: 'Bricks (Red)', hsn_code: '6904', gst_rate: 5.0, unit: 'Nos', current_stock: 0 }
];

export const mockPartners = [
	{ id: 's1', name: 'BuildWell Cements Ltd', gstin: '29ABCDE1234F1Z5', phone: '9876543210', type: 'Supplier' },
	{ id: 's2', name: 'Sandy Shores Mining', gstin: '29XYZDE1234F1Z5', phone: '9123456780', type: 'Supplier' },
	{ id: 's3', name: 'Steely Dan Corp', gstin: '29LMNOP1234F1Z5', phone: '9988776655', type: 'Supplier' },
	{ id: 'c1', name: 'Prestige Constructions', gstin: '29PQRST1234F1Z5', phone: '8877665544', type: 'Customer' },
	{ id: 'c2', name: 'Sobha Developers', gstin: '29UVWXY1234F1Z5', phone: '7766554433', type: 'Customer' },
	{ id: 'c3', name: 'Local Contractor Ramesh', gstin: '29GHIJK1234F1Z5', phone: '6655443322', type: 'Customer' }
];

export const mockStockLedger = [
	{ id: 'sl1', product_id: 'p1', partner_id: 's1', qty: 500, type: 'IN', vehicle_no: 'KA-01-AA-1111', unit_price: 350, total_taxable: 175000, total_gst: 49000, created_at: new Date(Date.now() - 86400000 * 2).toISOString() },
	{ id: 'sl2', product_id: 'p3', partner_id: 's2', qty: 100, type: 'IN', vehicle_no: 'KA-02-BB-2222', unit_price: 1500, total_taxable: 150000, total_gst: 7500, created_at: new Date(Date.now() - 86400000 * 2).toISOString() },
	{ id: 'sl3', product_id: 'p6', partner_id: 's3', qty: 50, type: 'IN', vehicle_no: 'KA-05-EE-5555', unit_price: 55000, total_taxable: 2750000, total_gst: 495000, created_at: new Date(Date.now() - 86400000 * 1).toISOString() },
	{ id: 'sl4', product_id: 'p1', partner_id: 'c1', qty: 100, type: 'OUT', vehicle_no: 'KA-03-CC-3333', unit_price: 450, total_taxable: 45000, total_gst: 12600, created_at: new Date(Date.now() - 86400000 * 1).toISOString() },
	{ id: 'sl5', product_id: 'p3', partner_id: 'c2', qty: 20, type: 'OUT', vehicle_no: 'KA-04-DD-4444', unit_price: 2000, total_taxable: 40000, total_gst: 2000, created_at: new Date().toISOString() }
];
