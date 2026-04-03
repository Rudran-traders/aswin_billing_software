import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { fetchStockVariants } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Printer, FileText, CheckCircle2 } from 'lucide-react';
import { SalesBillPrint } from '@/components/SalesBillPrint';

type DailyReportRow = {
	rowKey: string;        // `${productId}|${buyPrice}` — unique per batch
	productId: string;
	productName: string;
	buyPrice: number;      // batch buy price = unit_price stored in stock_ledger OUT
	salePrice: number;     // avg sale price per unit = totalSalePrice / totalQtySold
	totalQtySold: number;
	totalSalePrice: number;
	totalTax: number;
	grandTotal: number;
	netProfit: number;
	remainingStock: number;
};

export default function SalesBills() {
	const [invoices, setInvoices] = useState<any[]>([]);
	const [loading, setLoading] = useState(true);
	const [printData, setPrintData] = useState<any>(null);

	// GST generation dialog state
	const [gstDialog, setGstDialog] = useState<{ open: boolean; invoice: any | null; taxType: 'CGST_SGST' | 'IGST'; generating: boolean }>({
		open: false, invoice: null, taxType: 'CGST_SGST', generating: false
	});

	// Daily Report state
	const [reportDate, setReportDate] = useState(format(new Date(), 'yyyy-MM-dd'));
	const [dailyReport, setDailyReport] = useState<DailyReportRow[]>([]);
	const [loadingReport, setLoadingReport] = useState(false);
	const [printingReport, setPrintingReport] = useState(false);

	useEffect(() => {
		fetchInvoices();
	}, []);

	useEffect(() => {
		fetchDailyReport();
	}, [reportDate]);

	async function fetchInvoices() {
		const { data: { user } } = await supabase.auth.getUser();
		if (!user) return;

		const { data, error } = await supabase
			.from('invoices')
			.select(`
        *,
        customer:partners(id, name, gstin, phone),
        gst_invoices(id, gst_invoice_no)
      `)
			.order('created_at', { ascending: false });

		if (!error && data) {
			setInvoices(data);
		}
		setLoading(false);
	}

	async function fetchDailyReport() {
		setLoadingReport(true);
		const { data: { user } } = await supabase.auth.getUser();
		if (!user) { setLoadingReport(false); return; }

		// Fetch all OUT (sales) entries for the selected date using bill_date
		const { data: outEntries, error: outErr } = await supabase
			.from('stock_ledger')
			.select('product_id, qty, unit_price, total_taxable, total_gst')
			.eq('type', 'OUT')
			.eq('bill_date', reportDate);

		if (outErr || !outEntries || outEntries.length === 0) {
			setDailyReport([]);
			setLoadingReport(false);
			return;
		}

		// Get unique product IDs from sales
		const productIds = [...new Set(outEntries.map(e => e.product_id))];

		// Fetch product names
		const { data: productsData } = await supabase
			.from('products')
			.select('id, name')
			.in('id', productIds);

		// Fetch all stock_ledger entries for these products (for buy price lookup)
		const { data: allLedger } = await supabase
			.from('stock_ledger')
			.select('product_id, unit_price, qty, type, created_at')
			.in('product_id', productIds)
			.order('created_at', { ascending: false });

		// Build a map of product_id -> latest buy price (most recent IN entry)
		const buyPriceMap: Record<string, number> = {};
		if (allLedger) {
			for (const entry of allLedger) {
				if (entry.type === 'IN' && !(entry.product_id in buyPriceMap)) {
					buyPriceMap[entry.product_id] = Number(entry.unit_price);
				}
			}
		}

		const productNameMap: Record<string, string> = {};
		if (productsData) {
			for (const p of productsData) {
				productNameMap[p.id] = p.name;
			}
		}

		// Use fetchStockVariants — same source as Dashboard — for per-batch remaining stock
		const allVariants = await fetchStockVariants(supabase);
		// Map remaining qty by (productId, buyPrice) so each batch row gets its own count
		const remainingByBatch: Record<string, number> = {};
		for (const v of allVariants) {
			const key = `${v.productId}|${v.unitPrice.toFixed(2)}`;
			remainingByBatch[key] = v.availableQty;
		}

		// Aggregate today's sales by (product_id, unit_price) — one entry per batch sold
		// unit_price in the OUT entry is the batch buy price (set by Billing.tsx)
		const salesAgg: Record<string, { totalQty: number; totalSale: number; totalTax: number; productId: string; buyPrice: number }> = {};
		for (const entry of outEntries) {
			const key = `${entry.product_id}|${Number(entry.unit_price).toFixed(2)}`;
			if (!salesAgg[key]) {
				salesAgg[key] = { totalQty: 0, totalSale: 0, totalTax: 0, productId: entry.product_id, buyPrice: Number(entry.unit_price) };
			}
			salesAgg[key].totalQty += Number(entry.qty);
			salesAgg[key].totalSale += Number(entry.total_taxable);
			salesAgg[key].totalTax += Number(entry.total_gst);
		}

		// Build one row per (product × batch buy price)
		const rows: DailyReportRow[] = Object.entries(salesAgg).map(([key, agg]) => {
			const salePrice = agg.totalQty > 0 ? agg.totalSale / agg.totalQty : 0;
			return {
				rowKey: key,
				productId: agg.productId,
				productName: productNameMap[agg.productId] || 'Unknown',
				buyPrice: agg.buyPrice,
				salePrice,
				totalQtySold: agg.totalQty,
				totalSalePrice: agg.totalSale,
				totalTax: agg.totalTax,
				grandTotal: agg.totalSale + agg.totalTax,
				netProfit: agg.totalSale - (agg.buyPrice * agg.totalQty),
				remainingStock: remainingByBatch[`${agg.productId}|${agg.buyPrice.toFixed(2)}`] ?? 0
			};
		});
		// Sort by product name, then by buy price ascending
		rows.sort((a, b) => a.productName.localeCompare(b.productName) || a.buyPrice - b.buyPrice);

		setDailyReport(rows);
		setLoadingReport(false);
	}

	const handleGenerateGST = (invoice: any) => {
		setGstDialog({ open: true, invoice, taxType: 'CGST_SGST', generating: false });
	};

	const confirmGenerateGST = async () => {
		const { invoice, taxType } = gstDialog;
		if (!invoice) return;
		setGstDialog(d => ({ ...d, generating: true }));

		const { data: ledgerItems, error: ledgerError } = await supabase
			.from('stock_ledger')
			.select(`
          qty, unit_price, total_taxable, total_gst,
          products (name, hsn_code, unit, gst_rate)
      `)
			.eq('invoice_id', invoice.id);

		if (ledgerError || !ledgerItems) {
			alert("Error fetching line items for GST Generation");
			setGstDialog(d => ({ ...d, generating: false, open: false }));
			return;
		}

		const printItems = ledgerItems.map((item: any) => ({
			qty: item.qty,
			unit_price: item.unit_price,
			total_taxable: item.total_taxable,
			total_gst: item.total_gst,
			products: {
				name: item.products?.name,
				hsn_code: item.products?.hsn_code || '0000',
				unit: item.products?.unit,
				gst_rate: item.products?.gst_rate || 18
			}
		}));

		const taxSummary = {
			total_taxable: invoice.total_taxable,
			total_gst: invoice.total_gst
		};

		const { error: rpcError } = await supabase.rpc('create_gst_invoice', {
			p_customer_name: invoice.customer?.name || 'Unknown',
			p_customer_gstin: invoice.customer?.gstin || null,
			p_customer_phone: invoice.customer?.phone || null,
			p_item_snapshot_json: printItems,
			p_tax_summary: taxSummary,
			p_total_amount: invoice.total_amount,
			p_reference_sales_id: invoice.id,
			p_tax_type: taxType
		});

		if (rpcError) {
			alert('Error generating GST Invoice: ' + rpcError.message);
			setGstDialog(d => ({ ...d, generating: false }));
			return;
		}

		setGstDialog({ open: false, invoice: null, taxType: 'CGST_SGST', generating: false });
		fetchInvoices();
	};

	// Group invoices by Month/Year
	const groupedInvoices = invoices.reduce((groups, inv) => {
		const monthYear = format(new Date(inv.created_at), 'MMMM yyyy');
		if (!groups[monthYear]) {
			groups[monthYear] = [];
		}
		groups[monthYear].push(inv);
		return groups;
	}, {} as Record<string, any[]>);

	const handlePrintOldInvoice = async (invoice: any) => {
		const { data: ledgerItems, error } = await supabase
			.from('stock_ledger')
			.select(`
        qty, unit_price, total_taxable, total_gst,
        products (name, hsn_code, unit)
      `)
			.eq('invoice_id', invoice.id);

		if (error || !ledgerItems) {
			alert("Error fetching line items for print");
			return;
		}

		setPrintData({
			invoice: invoice,
			customer: invoice.customer,
			items: ledgerItems
		});
		setPrintingReport(false);

		setTimeout(() => {
			const originalTitle = document.title;
			document.title = `Sales_Bill_INV-${invoice.invoice_no}`;
			window.print();
			document.title = originalTitle;
		}, 100);
	};

	const handlePrintReport = () => {
		setPrintData(null);
		setPrintingReport(true);
		setTimeout(() => {
			const originalTitle = document.title;
			document.title = `Daily_Sales_Report_${reportDate}`;
			window.print();
			document.title = originalTitle;
			setPrintingReport(false);
		}, 100);
	};

	const reportTotals = dailyReport.reduce((acc, row) => ({
		totalSale: acc.totalSale + row.totalSalePrice,
		totalTax: acc.totalTax + row.totalTax,
		totalGrand: acc.totalGrand + row.grandTotal,
		totalProfit: acc.totalProfit + row.netProfit,
		totalQty: acc.totalQty + row.totalQtySold,
	}), { totalSale: 0, totalTax: 0, totalGrand: 0, totalProfit: 0, totalQty: 0 });

	return (
		<>
			<div className="space-y-6 print:hidden">
				<h1 className="text-3xl font-bold tracking-tight">Sales Bills</h1>

				{/* Daily Sales Report */}
				<Card>
					<CardHeader className="flex flex-row items-center justify-between">
						<CardTitle>Daily Sales Report</CardTitle>
						<div className="flex items-center gap-4">
							<div className="flex items-center gap-2">
								<Label className="text-sm whitespace-nowrap">Date:</Label>
								<Input
									type="date"
									value={reportDate}
									onChange={e => setReportDate(e.target.value)}
									className="w-auto"
								/>
							</div>
							{dailyReport.length > 0 && (
								<Button variant="outline" size="sm" onClick={handlePrintReport}>
									<Printer className="w-4 h-4 mr-2" /> Print Report
								</Button>
							)}
						</div>
					</CardHeader>
					<CardContent>
						{loadingReport ? (
							<div className="py-4 text-center text-slate-500">Loading report...</div>
						) : dailyReport.length === 0 ? (
							<div className="py-6 text-center text-slate-500">No sales on {format(new Date(reportDate + 'T00:00:00'), 'dd MMM yyyy')}.</div>
						) : (
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Item</TableHead>
										<TableHead className="text-right">Buy Price</TableHead>
										<TableHead className="text-right">Sale Price</TableHead>
										<TableHead className="text-right">Qty Sold</TableHead>
										<TableHead className="text-right">Taxable</TableHead>
										<TableHead className="text-right">Tax</TableHead>
										<TableHead className="text-right">Grand Total</TableHead>
										<TableHead className="text-right">Net Profit</TableHead>
										<TableHead className="text-right">Remaining</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{dailyReport.map(row => (
										<TableRow key={row.rowKey}>
											<TableCell className="font-semibold">{row.productName}</TableCell>
											<TableCell className="text-right text-slate-500">₹{row.buyPrice.toFixed(2)}</TableCell>
											<TableCell className="text-right font-medium">₹{row.salePrice.toFixed(2)}</TableCell>
											<TableCell className="text-right">{row.totalQtySold % 1 === 0 ? row.totalQtySold : row.totalQtySold.toFixed(2)}</TableCell>
											<TableCell className="text-right">₹{row.totalSalePrice.toFixed(2)}</TableCell>
											<TableCell className="text-right text-slate-500">₹{row.totalTax.toFixed(2)}</TableCell>
											<TableCell className="text-right font-semibold">₹{row.grandTotal.toFixed(2)}</TableCell>
											<TableCell className={`text-right font-bold ${row.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
												₹{row.netProfit.toFixed(2)}
											</TableCell>
											<TableCell className="text-right">{row.remainingStock % 1 === 0 ? row.remainingStock : row.remainingStock.toFixed(2)}</TableCell>
										</TableRow>
									))}
									<TableRow className="bg-slate-50 font-bold">
										<TableCell colSpan={3}>TOTAL</TableCell>
										<TableCell className="text-right">{reportTotals.totalQty.toFixed(2)}</TableCell>
										<TableCell className="text-right">₹{reportTotals.totalSale.toFixed(2)}</TableCell>
										<TableCell className="text-right">₹{reportTotals.totalTax.toFixed(2)}</TableCell>
										<TableCell className="text-right">₹{reportTotals.totalGrand.toFixed(2)}</TableCell>
										<TableCell className={`text-right ${reportTotals.totalProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
											₹{reportTotals.totalProfit.toFixed(2)}
										</TableCell>
										<TableCell></TableCell>
									</TableRow>
								</TableBody>
							</Table>
						)}
					</CardContent>
				</Card>

				{/* Previous Invoices */}
				<Card>
					<CardHeader>
						<CardTitle>Previous Invoices</CardTitle>
					</CardHeader>
					<CardContent>
						{loading ? (
							<div className="p-4 text-center">Loading invoices...</div>
						) : (
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Invoice No / Date</TableHead>
										<TableHead>Customer</TableHead>
										<TableHead className="text-right">Taxable</TableHead>
										<TableHead className="text-right">GST</TableHead>
										<TableHead className="text-right">Grand Total</TableHead>
										<TableHead className="text-right">Action</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{Object.keys(groupedInvoices).length === 0 ? (
										<TableRow>
											<TableCell colSpan={6} className="text-center h-24 text-slate-500">
												No sales bills found. Sell some products first!
											</TableCell>
										</TableRow>
									) : (
										Object.entries(groupedInvoices).map(([monthYear, monthInvoices]) => (
											<React.Fragment key={monthYear}>
												<TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
													<TableCell colSpan={6} className="font-semibold text-slate-700 py-2">
														{monthYear}
													</TableCell>
												</TableRow>
												{(monthInvoices as any[]).map((inv) => {
													const hasGst = inv.gst_invoices && inv.gst_invoices.length > 0;
													const gstNo = hasGst ? inv.gst_invoices[0].gst_invoice_no : null;
													return (
														<TableRow key={inv.id}>
															<TableCell>
																<div className="font-bold">INV-{inv.invoice_no}</div>
																<input
																	type="date"
																	defaultValue={inv.bill_date || inv.created_at?.slice(0, 10)}
																	className="mt-1 text-xs border rounded px-1 py-0.5 text-slate-600 w-32"
																	onChange={async (e) => {
																		await supabase.from('invoices').update({ bill_date: e.target.value }).eq('id', inv.id);
																	}}
																/>
															</TableCell>
															<TableCell>
																<div className="font-semibold">{inv.customer?.name}</div>
																{inv.customer?.phone && <div className="text-xs text-slate-500">{inv.customer?.phone}</div>}
															</TableCell>
															<TableCell className="text-right">₹{Number(inv.total_taxable).toFixed(2)}</TableCell>
															<TableCell className="text-right">₹{Number(inv.total_gst).toFixed(2)}</TableCell>
															<TableCell className="text-right font-bold text-primary">₹{Number(inv.total_amount).toFixed(2)}</TableCell>
															<TableCell className="text-right">
																<div className="flex justify-end gap-2">
																	<Button variant="outline" size="sm" onClick={() => handlePrintOldInvoice(inv)}>
																		<Printer className="w-4 h-4 mr-2" /> Print Sales Bill
																	</Button>
																	{hasGst ? (
																		<Button variant="secondary" size="sm" onClick={() => window.location.href = '/gst-bills'}>
																			<CheckCircle2 className="w-4 h-4 mr-2" /> View GST #{gstNo}
																		</Button>
																	) : (
																		<Button variant="default" size="sm" onClick={() => handleGenerateGST(inv)}>
																			<FileText className="w-4 h-4 mr-2" /> Generate GST
																		</Button>
																	)}
																</div>
															</TableCell>
														</TableRow>
													)
												})}
											</React.Fragment>
										))
									)}
								</TableBody>
							</Table>
						)}
					</CardContent>
				</Card>
			</div>

			{/* Print: Sales Bill */}
			{printData && !printingReport && (
				<div className="hidden print:block absolute top-0 left-0 w-full min-h-full bg-white z-[9999] m-0 p-0">
					<SalesBillPrint
						invoice={printData.invoice}
						items={printData.items}
						customer={printData.customer}
					/>
				</div>
			)}

			{/* GST Generation Dialog */}
			{gstDialog.open && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
					<div className="bg-white rounded-lg shadow-xl w-full max-w-sm p-6 relative">
						<h2 className="text-lg font-bold mb-2">Generate GST Invoice</h2>
						<p className="text-sm text-slate-600 mb-4">
							INV-{gstDialog.invoice?.invoice_no} — <span className="font-semibold">{gstDialog.invoice?.customer?.name}</span>
							<br />Total: ₹{Number(gstDialog.invoice?.total_amount).toFixed(2)}
						</p>
						<div className="space-y-2 mb-6">
							<Label className="text-sm font-medium">Select Tax Type</Label>
							<div className="flex gap-6 mt-2">
								<label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
									<input
										type="radio"
										name="gst-dialog-taxType"
										value="CGST_SGST"
										checked={gstDialog.taxType === 'CGST_SGST'}
										onChange={() => setGstDialog(d => ({ ...d, taxType: 'CGST_SGST' }))}
										className="accent-primary"
									/>
									CGST + SGST (Intrastate)
								</label>
								<label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
									<input
										type="radio"
										name="gst-dialog-taxType"
										value="IGST"
										checked={gstDialog.taxType === 'IGST'}
										onChange={() => setGstDialog(d => ({ ...d, taxType: 'IGST' }))}
										className="accent-primary"
									/>
									IGST (Interstate)
								</label>
							</div>
						</div>
						<div className="flex justify-end gap-3">
							<Button
								variant="outline"
								onClick={() => setGstDialog({ open: false, invoice: null, taxType: 'CGST_SGST', generating: false })}
								disabled={gstDialog.generating}
							>
								Cancel
							</Button>
							<Button onClick={confirmGenerateGST} disabled={gstDialog.generating}>
								{gstDialog.generating ? <><span className="mr-2 h-4 w-4 animate-spin inline-block border-2 border-white border-t-transparent rounded-full"></span>Generating...</> : 'Generate GST Invoice'}
							</Button>
						</div>
					</div>
				</div>
			)}

			{/* Print: Daily Sales Report */}
			{printingReport && (
				<div className="hidden print:block absolute top-0 left-0 w-full min-h-full bg-white z-[9999] m-0 p-0">
					<div className="p-8 font-sans text-black" style={{ fontSize: '13px' }}>
						<div className="text-center mb-6">
							<h1 className="text-2xl font-extrabold uppercase">RUDRAN TRADERS</h1>
							<p className="text-xs uppercase">No : 337,377/A Nellikuppam Main Road Karamanikuppam, Cuddalore 607 105</p>
							<p className="text-xs mt-1">Phone: 7395818283 | Email: rudrantraders46@gmail.com | GST: 33MDCPS8294P1ZD</p>
							<div className="border-t-2 border-black mt-3 mb-2"></div>
							<h2 className="text-lg font-bold">Daily Sales Report — {format(new Date(reportDate + 'T00:00:00'), 'dd MMM yyyy')}</h2>
						</div>
						<table className="w-full border-collapse border border-slate-800 text-sm">
							<thead className="bg-slate-100">
								<tr>
									<th className="border border-slate-800 p-2 text-left">Item</th>
									<th className="border border-slate-800 p-2 text-right">Buy Price</th>
									<th className="border border-slate-800 p-2 text-right">Sale Price</th>
									<th className="border border-slate-800 p-2 text-right">Qty Sold</th>
									<th className="border border-slate-800 p-2 text-right">Taxable</th>
									<th className="border border-slate-800 p-2 text-right">Tax</th>
									<th className="border border-slate-800 p-2 text-right">Grand Total</th>
									<th className="border border-slate-800 p-2 text-right">Net Profit</th>
									<th className="border border-slate-800 p-2 text-right">Remaining</th>
								</tr>
							</thead>
							<tbody>
								{dailyReport.map(row => (
									<tr key={row.rowKey}>
										<td className="border border-slate-800 p-2 font-semibold">{row.productName}</td>
										<td className="border border-slate-800 p-2 text-right">₹{row.buyPrice.toFixed(2)}</td>
										<td className="border border-slate-800 p-2 text-right">₹{row.salePrice.toFixed(2)}</td>
										<td className="border border-slate-800 p-2 text-right">{row.totalQtySold % 1 === 0 ? row.totalQtySold : row.totalQtySold.toFixed(2)}</td>
										<td className="border border-slate-800 p-2 text-right">₹{row.totalSalePrice.toFixed(2)}</td>
										<td className="border border-slate-800 p-2 text-right">₹{row.totalTax.toFixed(2)}</td>
										<td className="border border-slate-800 p-2 text-right font-semibold">₹{row.grandTotal.toFixed(2)}</td>
										<td className="border border-slate-800 p-2 text-right font-bold">{row.netProfit >= 0 ? '' : '-'}₹{Math.abs(row.netProfit).toFixed(2)}</td>
										<td className="border border-slate-800 p-2 text-right">{row.remainingStock % 1 === 0 ? row.remainingStock : row.remainingStock.toFixed(2)}</td>
									</tr>
								))}
								<tr className="bg-slate-100 font-bold">
									<td className="border border-slate-800 p-2">TOTAL</td>
									<td className="border border-slate-800 p-2"></td>
									<td className="border border-slate-800 p-2"></td>
									<td className="border border-slate-800 p-2 text-right">{reportTotals.totalQty.toFixed(2)}</td>
									<td className="border border-slate-800 p-2 text-right">₹{reportTotals.totalSale.toFixed(2)}</td>
									<td className="border border-slate-800 p-2 text-right">₹{reportTotals.totalTax.toFixed(2)}</td>
									<td className="border border-slate-800 p-2 text-right">₹{reportTotals.totalGrand.toFixed(2)}</td>
									<td className="border border-slate-800 p-2 text-right">₹{reportTotals.totalProfit.toFixed(2)}</td>
									<td className="border border-slate-800 p-2"></td>
								</tr>
							</tbody>
						</table>
					</div>
				</div>
			)}
		</>
	);
}
