import React, { useState, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase, type Product, type Partner } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Plus, Trash2, Printer, FileText } from 'lucide-react';
import { InvoicePrint } from '@/components/InvoicePrint';
import { format } from 'date-fns';

const lineItemSchema = z.object({
	product_name: z.string().min(1, "Required"),
	hsn_code: z.string().default('0000'),
	gst_rate: z.coerce.number().min(0, "Min 0"),
	unit: z.string().min(1, "Required"),
	qty: z.coerce.number().min(0.01, "Min 0.01"),
	unit_price: z.coerce.number().min(0, "Min 0"),
});

const manualGstSchema = z.object({
	customer_name: z.string().min(1, "Customer Name required"),
	customer_gstin: z.string().optional(),
	customer_phone: z.string().optional(),
	items: z.array(lineItemSchema).min(1, "Add at least one item"),
});

type ManualGstForm = z.infer<typeof manualGstSchema>;

export default function GstBills() {
	const [products, setProducts] = useState<Product[]>([]);
	const [customers, setCustomers] = useState<Partner[]>([]);
	const [loading, setLoading] = useState(false);
	const [successMsg, setSuccessMsg] = useState('');
	const [lastInvoiceData, setLastInvoiceData] = useState<any>(null);
	const [paymentMode, setPaymentMode] = useState('Cash');

	const [gstInvoices, setGstInvoices] = useState<any[]>([]);
	const [loadingList, setLoadingList] = useState(true);

	const { register, control, handleSubmit, watch, setValue, reset, formState: { errors } } = useForm<ManualGstForm>({
		resolver: zodResolver(manualGstSchema) as any,
		defaultValues: {
			customer_name: '',
			customer_gstin: '',
			customer_phone: '',
			items: [{ product_name: '', hsn_code: '0000', gst_rate: 18, unit: 'nos', qty: 0, unit_price: 0 }]
		}
	});

	const { fields, append, remove } = useFieldArray({
		control,
		name: "items"
	});

	const watchedItems = watch("items");

	useEffect(() => {
		fetchData();
		fetchGstInvoices();
	}, []);

	async function fetchGstInvoices() {
		setLoadingList(true);
		const { data: { user } } = await supabase.auth.getUser();
		if (!user) return;

		const { data, error } = await supabase
			.from('gst_invoices')
			.select('*')
			.order('gst_invoice_no', { ascending: false });

		if (!error && data) {
			setGstInvoices(data);
		}
		setLoadingList(false);
	}

	async function fetchData() {
		const { data: { user } } = await supabase.auth.getUser();
		if (!user) return;

		const [prodRes, custRes] = await Promise.all([
			supabase.from('products').select('*').order('name', { ascending: true }),
			supabase.from('partners').select('*').eq('type', 'Customer')
		]);

		if (prodRes.data) setProducts(prodRes.data);
		if (custRes.data) setCustomers(custRes.data);
	}

	const invoiceTotals = watchedItems.reduce((acc, item) => {
		const qty = Number(item.qty) || 0;
		const price = Number(item.unit_price) || 0;
		const gstRate = Number(item.gst_rate) || 0;

		const taxable = qty * price;
		const gstAmt = taxable * (gstRate / 100);

		return {
			taxable: acc.taxable + taxable,
			gst: acc.gst + gstAmt,
			grand: acc.grand + taxable + gstAmt
		};
	}, { taxable: 0, gst: 0, grand: 0 });

	const onSubmit = async (data: ManualGstForm) => {
		setLoading(true);
		setSuccessMsg('');
		setLastInvoiceData(null);

		try {
			const { data: { user } } = await supabase.auth.getUser();
			if (!user) throw new Error("Not logged in");

			let totalTaxable = 0;
			let totalGst = 0;

			const printItems = data.items.map(item => {
				const taxable = item.qty * item.unit_price;
				const gstAmt = taxable * (item.gst_rate / 100);

				totalTaxable += taxable;
				totalGst += gstAmt;

				return {
					qty: item.qty,
					unit_price: item.unit_price,
					total_taxable: taxable,
					total_gst: gstAmt,
					products: {
						name: item.product_name,
						hsn_code: item.hsn_code || '0000',
						unit: item.unit
					}
				};
			});

			const taxSummary = {
				total_taxable: totalTaxable,
				total_gst: totalGst
			};

			// Call the RPC to create the GST Invoice securely
			const { data: newInvoiceId, error: rpcError } = await supabase.rpc('create_gst_invoice', {
				p_customer_name: data.customer_name,
				p_customer_gstin: data.customer_gstin || null,
				p_customer_phone: data.customer_phone || null,
				p_item_snapshot_json: printItems,
				p_tax_summary: taxSummary,
				p_total_amount: totalTaxable + totalGst,
				p_reference_sales_id: null
			});

			if (rpcError) throw rpcError;

			// Fetch the generated invoice to display/print
			const { data: newInvoice, error: fetchError } = await supabase
				.from('gst_invoices')
				.select('*')
				.eq('id', newInvoiceId)
				.single();

			if (fetchError) throw fetchError;

			setLastInvoiceData({
				invoice: {
					...newInvoice,
					invoice_no: newInvoice.gst_invoice_no // map to invoice_no for InvoicePrint compatibility
				},
				customer: {
					name: newInvoice.customer_name,
					gstin: newInvoice.customer_gstin,
					phone: newInvoice.customer_phone
				},
				items: newInvoice.item_snapshot_json,
				paymentMode: paymentMode
			});

			setSuccessMsg(`GST Invoice #${newInvoice.gst_invoice_no} generated successfully!`);
			reset({
				customer_name: '',
				customer_gstin: '',
				customer_phone: '',
				items: [{ product_name: '', hsn_code: '0000', gst_rate: 18, unit: 'nos', qty: 0, unit_price: 0 }]
			});

			fetchGstInvoices();

		} catch (err: any) {
			alert('Error generating GST invoice: ' + err.message);
		} finally {
			setLoading(false);
		}
	};

	const handlePrint = () => {
		const originalTitle = document.title;
		document.title = `GST_Invoice_GST-${lastInvoiceData?.invoice?.invoice_no || 'New'}`;
		window.print();
		document.title = originalTitle;
	};

	const handlePrintOldInvoice = (inv: any) => {
		setLastInvoiceData({
			invoice: {
				...inv,
				invoice_no: inv.gst_invoice_no // format for InvoicePrint component
			},
			customer: {
				name: inv.customer_name,
				gstin: inv.customer_gstin,
				phone: inv.customer_phone
			},
			items: inv.item_snapshot_json,
			paymentMode: inv.payment_mode || 'CASH'
		});

		// small delay to let react render the print view
		setTimeout(() => {
			const originalTitle = document.title;
			document.title = `GST_Invoice_GST-${inv.gst_invoice_no}`;
			window.print();
			document.title = originalTitle;
		}, 100);
	};

	const customerOptions = customers.map(c => ({ value: c.id, label: c.name, customer: c }));
	const unitOptions = ["bags(50 kg)", "tonnes", "kg", "nos", "Bags", "Tonnes", "Nos"];

	return (
		<>
			<div className="space-y-8 print:hidden">
				<div>
					<h1 className="text-3xl font-bold tracking-tight">Manual GST Bills</h1>
					<p className="text-muted-foreground mt-2">Create independent GST invoices without affecting inventory.</p>
				</div>

				<form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
					<Card>
						<CardHeader>
							<CardTitle>Customer Details</CardTitle>
						</CardHeader>
						<CardContent className="pt-0">
							<div className="grid gap-6 md:grid-cols-3">
								<div className="space-y-2">
									<Label>Customer Name</Label>
									<select
										id="customer-select"
										className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm"
										value={watch('customer_name') || ''}
										onChange={(e) => {
											const val = e.target.value;
											if (val === 'CREATE_NEW') {
												const name = prompt("Enter new customer name:");
												if (name && name.trim()) {
													setValue('customer_name', name.trim());
													setValue('customer_gstin', '');
													setValue('customer_phone', '');
												}
											} else {
												setValue('customer_name', val);
												const cust = customers.find(c => c.name === val);
												if (cust) {
													setValue('customer_gstin', cust.gstin || '');
													setValue('customer_phone', cust.phone || '');
												}
											}
										}}
									>
										<option value="" disabled>Select/Type Customer...</option>
										{customerOptions.map(c => <option key={c.value} value={c.label}>{c.label}</option>)}
										<option value="CREATE_NEW" className="font-bold text-primary">+ Add New Customer</option>
									</select>
									{/* Hidden input to register real value */}
									<Input type="hidden" {...register('customer_name')} />
									{errors.customer_name && <p className="text-sm text-red-500">{errors.customer_name.message}</p>}
								</div>
								<div className="space-y-2">
									<Label>GSTIN (Optional)</Label>
									<Input {...register('customer_gstin')} placeholder="Enter GSTIN" />
								</div>
								<div className="space-y-2">
									<Label>Phone (Optional)</Label>
									<Input {...register('customer_phone')} placeholder="Enter Phone Number" />
								</div>
								<div className="space-y-2">
									<Label>Mode of Payment</Label>
									<select
										value={paymentMode}
										onChange={(e) => setPaymentMode(e.target.value)}
										className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm ring-offset-background"
									>
										<option value="Cash">Cash</option>
										<option value="UPI">UPI</option>
										<option value="NEFT">NEFT</option>
										<option value="RTGS">RTGS</option>
									</select>
								</div>
							</div>
						</CardContent>
					</Card>

					<Card>
						<CardHeader className="flex flex-row items-center justify-between">
							<CardTitle>Items</CardTitle>
							<div className="text-right">
								<p className="text-sm text-slate-500">Grand Total</p>
								<p className="text-2xl font-bold text-slate-900">₹{invoiceTotals.grand.toFixed(2)}</p>
							</div>
						</CardHeader>
						<CardContent>
							<div className="overflow-x-auto">
								<Table>
									<TableHeader>
										<TableRow>
											<TableHead className="w-[200px]">Product Name</TableHead>
											<TableHead className="w-[80px]">HSN</TableHead>
											<TableHead className="w-[80px]">GST %</TableHead>
											<TableHead className="w-[100px]">Unit</TableHead>
											<TableHead className="w-[80px]">Qty</TableHead>
											<TableHead className="w-[100px]">Price</TableHead>
											<TableHead className="w-[100px]">Taxable</TableHead>
											<TableHead className="w-[100px]">GST Amt</TableHead>
											<TableHead className="w-[100px]">Total</TableHead>
											<TableHead className="w-[50px]"></TableHead>
										</TableRow>
									</TableHeader>
									<TableBody>
										{fields.map((field, index) => {
											const item = watchedItems[index];
											const taxable = (item?.qty || 0) * (item?.unit_price || 0);
											const gstAmt = taxable * ((item?.gst_rate || 0) / 100);

											return (
												<TableRow key={field.id}>
													<TableCell>
														<select
															className="flex h-10 w-full rounded-md border border-input bg-background px-2 py-1 text-sm shadow-sm"
															value={watch(`items.${index}.product_name`)}
															onChange={(e) => {
																const val = e.target.value;
																if (val === 'CREATE_NEW') {
																	const name = prompt('Enter product name:');
																	if (name && name.trim()) setValue(`items.${index}.product_name`, name.trim());
																} else {
																	setValue(`items.${index}.product_name`, val);
																	const prod = products.find(p => p.name === val);
																	if (prod) {
																		setValue(`items.${index}.hsn_code`, prod.hsn_code || '0000');
																		setValue(`items.${index}.gst_rate`, prod.gst_rate || 18);
																		setValue(`items.${index}.unit`, prod.unit || 'nos');
																	}
																}
															}}
														>
															<option value="" disabled>Select Product...</option>
															{products.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
															<option value="CREATE_NEW" className="font-bold text-primary">+ Enter Custom Name</option>
														</select>
														{errors.items?.[index]?.product_name && (
															<p className="text-xs text-red-500 mt-1">Required</p>
														)}
													</TableCell>
													<TableCell>
														<Input {...register(`items.${index}.hsn_code`)} placeholder="0000" />
													</TableCell>
													<TableCell>
														<Input type="number" {...register(`items.${index}.gst_rate`)} />
													</TableCell>
													<TableCell>
														<select
															{...register(`items.${index}.unit`)}
															className="flex h-10 w-full rounded-md border border-input bg-background px-2 py-1 text-sm shadow-sm ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
														>
															{unitOptions.map(u => (
																<option key={u} value={u}>{u}</option>
															))}
														</select>
													</TableCell>
													<TableCell>
														<Input type="number" step="0.01" {...register(`items.${index}.qty`)} />
													</TableCell>
													<TableCell>
														<Input type="number" step="0.01" {...register(`items.${index}.unit_price`)} />
													</TableCell>
													<TableCell>₹{taxable.toFixed(2)}</TableCell>
													<TableCell>₹{gstAmt.toFixed(2)}</TableCell>
													<TableCell className="font-bold">₹{(taxable + gstAmt).toFixed(2)}</TableCell>
													<TableCell>
														<Button
															type="button"
															variant="ghost"
															size="icon"
															onClick={() => remove(index)}
															disabled={fields.length === 1}
														>
															<Trash2 className="h-4 w-4 text-red-500" />
														</Button>
													</TableCell>
												</TableRow>
											);
										})}
									</TableBody>
								</Table>
							</div>

							<div className="mt-4 flex justify-between items-center">
								<Button
									type="button"
									variant="outline"
									onClick={() => append({ product_name: '', hsn_code: '0000', gst_rate: 18, unit: 'nos', qty: 0, unit_price: 0 })}
								>
									<Plus className="mr-2 h-4 w-4" /> Add Item
								</Button>
							</div>
						</CardContent>
					</Card>

					<div className="flex flex-col sm:flex-row justify-end items-center gap-4">
						{successMsg && (
							<div className="text-green-600 font-bold bg-green-50 px-4 py-2 rounded-md">
								{successMsg}
							</div>
						)}
						{lastInvoiceData && (
							<Button type="button" variant="outline" size="lg" onClick={handlePrint}>
								<Printer className="mr-2 h-5 w-5" />
								Print Recently Generated Bill
							</Button>
						)}
						<Button size="lg" type="submit" disabled={loading}>
							{loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-5 w-5" />}
							Generate GST Invoice
						</Button>
					</div>
				</form>

				<Card>
					<CardHeader>
						<CardTitle>GST Invoices Ledger</CardTitle>
						<CardDescription>View all generated GST Invoices (CTA or Manual)</CardDescription>
					</CardHeader>
					<CardContent>
						{loadingList ? (
							<div className="text-center py-4">Loading...</div>
						) : gstInvoices.length === 0 ? (
							<div className="text-center py-8 text-slate-500">No GST Invoices generated yet.</div>
						) : (
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Invoice No / Date</TableHead>
										<TableHead>Customer</TableHead>
										<TableHead className="text-right">Taxable</TableHead>
										<TableHead className="text-right">GST</TableHead>
										<TableHead className="text-right">Total Amount</TableHead>
										<TableHead className="text-right">Action</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{gstInvoices.map((inv) => {
										const taxSum = inv.tax_summary || { total_taxable: 0, total_gst: 0 };
										return (
											<TableRow key={inv.id}>
												<TableCell>
													<div className="font-bold text-primary">GST-{inv.gst_invoice_no}</div>
													<div className="text-xs text-slate-500">{format(new Date(inv.created_at), 'dd MMM yyyy, hh:mm a')}</div>
												</TableCell>
												<TableCell>
													<div className="font-semibold">{inv.customer_name}</div>
													{inv.customer_gstin && <div className="text-xs text-slate-500">GSTIN: {inv.customer_gstin}</div>}
												</TableCell>
												<TableCell className="text-right">₹{Number(taxSum.total_taxable).toFixed(2)}</TableCell>
												<TableCell className="text-right">₹{Number(taxSum.total_gst).toFixed(2)}</TableCell>
												<TableCell className="text-right font-bold">₹{Number(inv.total_amount).toFixed(2)}</TableCell>
												<TableCell className="text-right">
													<Button variant="outline" size="sm" onClick={() => handlePrintOldInvoice(inv)}>
														<Printer className="w-4 h-4 mr-2" /> Print
													</Button>
												</TableCell>
											</TableRow>
										)
									})}
								</TableBody>
							</Table>
						)}
					</CardContent>
				</Card>
			</div>

			{lastInvoiceData && (
				<div className="hidden print:block absolute top-0 left-0 w-full min-h-full bg-white z-[9999] m-0 p-0">
					<InvoicePrint
						invoice={lastInvoiceData.invoice}
						items={lastInvoiceData.items}
						customer={lastInvoiceData.customer}
						paymentMode={lastInvoiceData.paymentMode}
					/>
				</div>
			)}
		</>
	);
}
