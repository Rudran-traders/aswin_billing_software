import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Printer, FileText, CheckCircle2 } from 'lucide-react';
import { SalesBillPrint } from '@/components/SalesBillPrint';

export default function SalesBills() {
	const [invoices, setInvoices] = useState<any[]>([]);
	const [loading, setLoading] = useState(true);
	const [printData, setPrintData] = useState<any>(null);

	useEffect(() => {
		fetchInvoices();
	}, []);

	async function fetchInvoices() {
		const { data: { user } } = await supabase.auth.getUser();
		if (!user) return;

		// Fetch invoices with their associated customers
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

	const handleGenerateGST = async (invoice: any) => {
		if (!confirm('Are you sure you want to generate a GST Invoice for this sale?')) return;

		// Fetch ledger items for snapshot
		const { data: ledgerItems, error: ledgerError } = await supabase
			.from('stock_ledger')
			.select(`
          qty, unit_price, total_taxable, total_gst,
          products (name, hsn_code, unit, gst_rate)
      `)
			.eq('invoice_id', invoice.id);

		if (ledgerError || !ledgerItems) {
			alert("Error fetching line items for GST Generation");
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
			p_reference_sales_id: invoice.id
		});

		if (rpcError) {
			alert('Error generating GST Invoice: ' + rpcError.message);
			return;
		}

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
		// We need to fetch the stock ledger items for this invoice to print it properly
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

		// small delay to let react render the print view
		setTimeout(() => {
			const originalTitle = document.title;
			document.title = `Sales_Bill_INV-${invoice.invoice_no}`;
			window.print();
			document.title = originalTitle;
		}, 100);
	};

	return (
		<>
			<div className="space-y-6 print:hidden">
				<h1 className="text-3xl font-bold tracking-tight">Sales Bills</h1>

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
												{/* Type cast array to any[] to fix map type error */}
												{(monthInvoices as any[]).map((inv) => {
													const hasGst = inv.gst_invoices && inv.gst_invoices.length > 0;
													const gstNo = hasGst ? inv.gst_invoices[0].gst_invoice_no : null;
													return (
														<TableRow key={inv.id}>
															<TableCell>
																<div className="font-bold">INV-{inv.invoice_no}</div>
																<div className="text-xs text-slate-500">{format(new Date(inv.created_at), 'dd MMM yyyy, hh:mm a')}</div>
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

			{/* Hidden for screen, visible for print */}
			{printData && (
				<div className="hidden print:block absolute top-0 left-0 w-full min-h-full bg-white z-[9999] m-0 p-0">
					<SalesBillPrint
						invoice={printData.invoice}
						items={printData.items}
						customer={printData.customer}
					/>
				</div>
			)}
		</>
	);
}
