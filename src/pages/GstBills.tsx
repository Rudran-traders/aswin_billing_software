import React, { useState, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase, type Partner } from '@/lib/supabase';
import type { GstStockEntry } from '@/pages/GstStockIn';
import { UNIT_OPTIONS } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Plus, Trash2, Printer, FileText, X } from 'lucide-react';
import { InvoicePrint } from '@/components/InvoicePrint';

const lineItemSchema = z.object({
	product_name: z.string().optional(),
	hsn_code: z.string().optional(),
	gst_rate: z.coerce.number().optional().default(0),
	unit: z.string().optional(),
	qty: z.coerce.number().optional().default(0),
	unit_price: z.coerce.number().optional().default(0),
	stock_id: z.string().optional(),
});

const manualGstSchema = z.object({
	customer_name: z.string().optional(),
	customer_gstin: z.string().optional(),
	customer_phone: z.string().optional(),
	customer_delivery_address: z.string().optional(),
	eway_bill_no: z.string().optional(),
	vehicle_no: z.string().optional(),
	items: z.array(lineItemSchema).optional().default([]),
});

type ManualGstForm = z.infer<typeof manualGstSchema>;

type NewCustomerForm = {
	name: string;
	phone: string;
	gstin: string;
	delivery_address: string;
};

const emptyNewCustomer: NewCustomerForm = { name: '', phone: '', gstin: '', delivery_address: '' };

export default function GstBills() {

	const [customers, setCustomers] = useState<Partner[]>([]);
	const [loading, setLoading] = useState(false);
	const [successMsg, setSuccessMsg] = useState('');
	const [lastInvoiceData, setLastInvoiceData] = useState<any>(null);
	const [paymentMode, setPaymentMode] = useState('Cash');
	const [inclusiveGst, setInclusiveGst] = useState(false);
	const [taxType, setTaxType] = useState<'CGST_SGST' | 'IGST'>('CGST_SGST');
	const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10));
	const [showCustomerDialog, setShowCustomerDialog] = useState(false);
	const [newCustomer, setNewCustomer] = useState<NewCustomerForm>(emptyNewCustomer);
	const [creatingCustomer, setCreatingCustomer] = useState(false);

	const [editingInvoice, setEditingInvoice] = useState<any | null>(null);
	const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
	const [gstStock, setGstStock] = useState<GstStockEntry[]>([]);

	const { register, control, handleSubmit, watch, setValue, reset, formState: { errors } } = useForm<ManualGstForm>({
		resolver: zodResolver(manualGstSchema) as any,
		defaultValues: {
			customer_name: '',
			customer_gstin: '',
			customer_phone: '',
			customer_delivery_address: '',
			eway_bill_no: '',
			vehicle_no: '',
			items: [{ product_name: '', hsn_code: '0000', gst_rate: 18, unit: 'nos', qty: 0, unit_price: 0, stock_id: '' }]
		}
	});

	const { fields, append, remove } = useFieldArray({
		control,
		name: "items"
	});

	const watchedItems = watch("items");
	useEffect(() => {
		fetchCustomers();
		fetchGstStock();
	}, []);

	async function fetchGstStock() {
		const { data: { user } } = await supabase.auth.getUser();
		if (!user) return;
		const { data } = await supabase
			.from('gst_stock')
			.select('*')
			.gt('remaining_qty', 0)
			.order('product_name', { ascending: true });
		if (data) setGstStock(data);
	}

	async function fetchCustomers() {
		const { data: { user } } = await supabase.auth.getUser();
		if (!user) return;

		const { data } = await supabase.from('partners').select('*').eq('type', 'Customer');
		if (data) setCustomers(data);
	}

	function computeItemTax(qty: number, unitPrice: number, gstRate: number) {
		if (inclusiveGst && gstRate > 0) {
			const basePrice = unitPrice / (1 + gstRate / 100);
			const taxable = qty * basePrice;
			const gstAmt = taxable * (gstRate / 100);
			return { basePrice, taxable, gstAmt };
		}
		const taxable = qty * unitPrice;
		const gstAmt = taxable * (gstRate / 100);
		return { basePrice: unitPrice, taxable, gstAmt };
	}

	const invoiceTotals = watchedItems.reduce((acc, item) => {
		const qty = Number(item.qty) || 0;
		const price = Number(item.unit_price) || 0;
		const gstRate = Number(item.gst_rate) || 0;
		const { taxable, gstAmt } = computeItemTax(qty, price, gstRate);

		return {
			taxable: acc.taxable + taxable,
			gst: acc.gst + gstAmt,
			grand: acc.grand + taxable + gstAmt
		};
	}, { taxable: 0, gst: 0, grand: 0 });

	const handleCreateCustomer = async () => {
		if (!newCustomer.name.trim()) return;
		setCreatingCustomer(true);
		const { data: { user } } = await supabase.auth.getUser();
		const { data, error } = await supabase.from('partners').insert({
			user_id: user?.id,
			name: newCustomer.name.trim(),
			type: 'Customer',
			phone: newCustomer.phone.trim() || null,
			gstin: newCustomer.gstin.trim() || null,
			delivery_address: newCustomer.delivery_address.trim() || null,
		}).select().single();

		if (error) {
			alert('Error creating customer: ' + error.message);
		} else if (data) {
			await fetchCustomers();
			setValue('customer_name', data.name);
			setValue('customer_gstin', data.gstin || '');
			setValue('customer_phone', data.phone || '');
			setValue('customer_delivery_address', data.delivery_address || '');
			setShowCustomerDialog(false);
			setNewCustomer(emptyNewCustomer);
		}
		setCreatingCustomer(false);
	};

	const emptyFormDefaults = {
		customer_name: '',
		customer_gstin: '',
		customer_phone: '',
		customer_delivery_address: '',
		eway_bill_no: '',
		vehicle_no: '',
		items: [{ product_name: '', hsn_code: '0000', gst_rate: 18, unit: 'nos', qty: 0, unit_price: 0, stock_id: '' }]
	};

	function loadInvoiceForEdit(inv: any) {
		setEditingInvoice(inv);
		const matchedCust = customers.find(c => c.name === inv.customer_name);
		setSelectedCustomerId(matchedCust?.id || null);
		setTaxType(inv.tax_type || 'CGST_SGST');
		setPaymentMode(inv.payment_mode || 'Cash');
		setInclusiveGst(false);
		setBillDate(inv.bill_date?.slice(0, 10) || new Date().toISOString().slice(0, 10));
		reset({
			customer_name: inv.customer_name || '',
			customer_gstin: inv.customer_gstin || '',
			customer_phone: inv.customer_phone || '',
			customer_delivery_address: inv.delivery_address || '',
			eway_bill_no: inv.eway_bill_no || '',
			vehicle_no: inv.vehicle_no || '',
			items: (inv.item_snapshot_json || []).map((item: any) => ({
				product_name: item.products?.name || '',
				hsn_code: item.products?.hsn_code || '0000',
				gst_rate: item.products?.gst_rate ?? 18,
				unit: item.products?.unit || 'nos',
				qty: item.qty,
				unit_price: item.unit_price,
			}))
		});
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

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
				const { basePrice, taxable, gstAmt } = computeItemTax(item.qty, item.unit_price, item.gst_rate);

				totalTaxable += taxable;
				totalGst += gstAmt;

				return {
					qty: item.qty,
					unit_price: basePrice,
					total_taxable: taxable,
					total_gst: gstAmt,
					products: {
						name: item.product_name,
						hsn_code: item.hsn_code || '0000',
						gst_rate: item.gst_rate,
						unit: item.unit
					}
				};
			});

			const taxSummary = {
				total_taxable: totalTaxable,
				total_gst: totalGst
			};

			if (editingInvoice) {
				// UPDATE existing invoice
				const { error: updateError } = await supabase.from('gst_invoices').update({
					customer_name: data.customer_name,
					customer_gstin: data.customer_gstin || null,
					customer_phone: data.customer_phone || null,
					delivery_address: data.customer_delivery_address || null,
					payment_mode: paymentMode,
					vehicle_no: data.vehicle_no || null,
					bill_date: billDate,
					eway_bill_no: data.eway_bill_no || null,
					tax_type: taxType,
					item_snapshot_json: printItems,
					tax_summary: taxSummary,
					total_amount: totalTaxable + totalGst,
				}).eq('id', editingInvoice.id);

				if (updateError) throw updateError;

				const { data: updatedInvoice, error: fetchError } = await supabase
					.from('gst_invoices')
					.select('*')
					.eq('id', editingInvoice.id)
					.single();

				if (fetchError) throw fetchError;

				setLastInvoiceData({
					invoice: {
						...updatedInvoice,
						invoice_no: updatedInvoice.gst_invoice_no,
					},
					customer: {
						name: updatedInvoice.customer_name,
						gstin: updatedInvoice.customer_gstin,
						phone: updatedInvoice.customer_phone
					},
					items: updatedInvoice.item_snapshot_json,
					paymentMode: updatedInvoice.payment_mode || paymentMode,
					taxType: updatedInvoice.tax_type || taxType,
					deliveryAddress: updatedInvoice.delivery_address || '',
					vehicleNo: updatedInvoice.vehicle_no || '',
				});

				setSuccessMsg(`GST Invoice #${updatedInvoice.gst_invoice_no} updated successfully!`);
				setEditingInvoice(null);
				reset(emptyFormDefaults);
				setSelectedCustomerId(null);
			} else {
				// CREATE new invoice via RPC
				const { data: newInvoiceId, error: rpcError } = await supabase.rpc('create_gst_invoice', {
					p_customer_name: data.customer_name,
					p_customer_gstin: data.customer_gstin || null,
					p_customer_phone: data.customer_phone || null,
					p_item_snapshot_json: printItems,
					p_tax_summary: taxSummary,
					p_total_amount: totalTaxable + totalGst,
					p_reference_sales_id: null,
					p_tax_type: taxType,
					p_delivery_address: data.customer_delivery_address || null,
					p_payment_mode: paymentMode,
					p_vehicle_no: data.vehicle_no || null,
					p_bill_date: billDate,
					p_eway_bill_no: data.eway_bill_no || null,
				});

				if (rpcError) throw rpcError;

				const { data: newInvoice, error: fetchError } = await supabase
					.from('gst_invoices')
					.select('*')
					.eq('id', newInvoiceId)
					.single();

				if (fetchError) throw fetchError;

				setLastInvoiceData({
					invoice: {
						...newInvoice,
						invoice_no: newInvoice.gst_invoice_no,
					},
					customer: {
						name: newInvoice.customer_name,
						gstin: newInvoice.customer_gstin,
						phone: newInvoice.customer_phone
					},
					items: newInvoice.item_snapshot_json,
					paymentMode: newInvoice.payment_mode || paymentMode,
					taxType: newInvoice.tax_type || taxType,
					deliveryAddress: newInvoice.delivery_address || '',
					vehicleNo: newInvoice.vehicle_no || '',
				});

				setSuccessMsg(`GST Invoice #${newInvoice.gst_invoice_no} generated successfully!`);
				reset(emptyFormDefaults);
				setSelectedCustomerId(null);

				// Deduct stock for new invoice
				for (const item of data.items) {
					if (item.stock_id) {
						const stockItem = gstStock.find(s => s.id === item.stock_id);
						if (stockItem) {
							await supabase.from('gst_stock').update({
								remaining_qty: stockItem.remaining_qty - item.qty
							}).eq('id', item.stock_id);
						}
					}
				}
				fetchGstStock();
			}

			// Persist delivery address back to partners table so it pre-fills next time
			if (selectedCustomerId && data.customer_delivery_address) {
				await supabase.from('partners').update({
					delivery_address: data.customer_delivery_address,
				}).eq('id', selectedCustomerId);
				// Refresh customers list so the new address is available immediately
				fetchCustomers();
			}

		} catch (err: any) {
			alert('Error saving GST invoice: ' + err.message);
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

	const customerOptions = customers.map(c => ({ value: c.id, label: c.name, customer: c }));

	return (
		<>
			<div className="print:hidden">
				<div className="mb-6">
					<h1 className="text-3xl font-bold tracking-tight">Manual GST Bills</h1>
					<p className="text-muted-foreground mt-2">Create independent GST invoices without affecting inventory.</p>
				</div>

				<div className="flex gap-6 items-start">
					{/* Left: Bill Form */}
					<div className="flex-1 min-w-0 space-y-6">

				{editingInvoice && (
					<div className="flex items-center justify-between bg-amber-50 border border-amber-300 rounded-lg px-4 py-3">
						<span className="font-semibold text-amber-800">
							Editing GST Invoice #{editingInvoice.gst_invoice_no} ₹ changes will overwrite the saved bill
						</span>
						<Button variant="outline" size="sm" onClick={() => { setEditingInvoice(null); reset(emptyFormDefaults); setSelectedCustomerId(null); setPaymentMode('Cash'); setTaxType('CGST_SGST'); setBillDate(new Date().toISOString().slice(0, 10)); setInclusiveGst(false); }}>
							<X className="h-4 w-4 mr-1" /> Cancel Edit
						</Button>
					</div>
				)}

				<form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
					<Card>
						<CardHeader>
							<CardTitle>{editingInvoice ? `Edit Invoice #${editingInvoice.gst_invoice_no}` : 'Customer Details'}</CardTitle>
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
												setShowCustomerDialog(true);
											} else {
												setValue('customer_name', val);
												const cust = customers.find(c => c.name === val);
												if (cust) {
													setValue('customer_gstin', cust.gstin || '');
													setValue('customer_phone', cust.phone || '');
													setValue('customer_delivery_address', cust.delivery_address || '');
													setSelectedCustomerId(cust.id);
												} else {
													setSelectedCustomerId(null);
												}
											}
										}}
									>
										<option value="" disabled>Select/Type Customer...</option>
										{customerOptions.map(c => <option key={c.value} value={c.label}>{c.label}</option>)}
										<option value="CREATE_NEW" className="font-bold text-primary">+ Add New Customer</option>
									</select>
									<Input type="hidden" {...register('customer_name')} />
									{errors.customer_name && <p className="text-sm text-red-500">{errors.customer_name.message}</p>}
								</div>
								<div className="space-y-2">
									<Label>GSTIN</Label>
									<Input {...register('customer_gstin')} placeholder="Enter GSTIN" />
									{errors.customer_gstin && <p className="text-sm text-red-500">{errors.customer_gstin.message}</p>}
								</div>
								<div className="space-y-2">
									<Label>Phone</Label>
									<Input {...register('customer_phone')} placeholder="Enter Phone Number" />
									{errors.customer_phone && <p className="text-sm text-red-500">{errors.customer_phone.message}</p>}
								</div>
								<div className="space-y-2">
									<Label>Delivery Address</Label>
									<Input {...register('customer_delivery_address')} placeholder="Enter delivery address" />
								</div>
								<div className="space-y-2">
									<Label>Tax Type</Label>
									<div className="flex items-center gap-6 h-10">
										<label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
											<input type="radio" name="gst-taxType" value="CGST_SGST" checked={taxType === 'CGST_SGST'} onChange={() => setTaxType('CGST_SGST')} className="accent-primary" />
											CGST + SGST
										</label>
										<label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
											<input type="radio" name="gst-taxType" value="IGST" checked={taxType === 'IGST'} onChange={() => setTaxType('IGST')} className="accent-primary" />
											IGST (Interstate)
										</label>
									</div>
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
								<div className="space-y-2">
									<Label>Bill Date</Label>
									<Input
										type="date"
										value={billDate}
										onChange={(e) => setBillDate(e.target.value)}
									/>
								</div>
								<div className="space-y-2">
									<Label>E-way Bill No.</Label>
									<Input {...register('eway_bill_no')} placeholder="Enter E-way Bill Number" />
									{errors.eway_bill_no && <p className="text-sm text-red-500">{errors.eway_bill_no.message}</p>}
								</div>
								<div className="space-y-2">
									<Label>Vehicle No.</Label>
									<Input {...register('vehicle_no')} placeholder="e.g. TN32 AB 1234" />
								</div>
							</div>
						</CardContent>
					</Card>

					<Card>
						<CardHeader className="flex flex-row items-center justify-between">
							<div>
								<CardTitle>Items</CardTitle>
							</div>
							<div className="flex items-center gap-4">
								<label className="flex items-center gap-2 cursor-pointer text-sm">
									<input
										type="checkbox"
										checked={inclusiveGst}
										onChange={e => setInclusiveGst(e.target.checked)}
										className="rounded border-gray-300"
									/>
									<span className="font-medium">Price is MRP (inclusive of GST)</span>
								</label>
								<div className="text-right">
									<p className="text-sm text-slate-500">Grand Total</p>
									<p className="text-2xl font-bold text-slate-900">₹{invoiceTotals.grand.toFixed(2)}</p>
								</div>
							</div>
						</CardHeader>
						<CardContent>
							<div className="overflow-x-auto">
								<Table>
									<TableHeader>
										<TableRow>
											<TableHead className="w-[280px]">Product Name</TableHead>
											<TableHead className="w-[100px]">HSN</TableHead>
											<TableHead className="w-[90px]">GST %</TableHead>
											<TableHead className="w-[120px]">Unit</TableHead>
											<TableHead className="w-[100px]">Qty</TableHead>
											<TableHead className="w-[120px]">{inclusiveGst ? 'MRP' : 'Price'}</TableHead>
											<TableHead className="w-[100px]">Taxable</TableHead>
											<TableHead className="w-[100px]">GST Amt</TableHead>
											<TableHead className="w-[100px]">Total</TableHead>
											<TableHead className="w-[50px]"></TableHead>
										</TableRow>
									</TableHeader>
									<TableBody>
										{fields.map((field, index) => {
											const item = watchedItems[index];
											const qty = Number(item?.qty) || 0;
											const price = Number(item?.unit_price) || 0;
											const gstRate = Number(item?.gst_rate) || 0;
											const { basePrice, taxable, gstAmt } = computeItemTax(qty, price, gstRate);

											return (
												<TableRow key={field.id}>
													<TableCell>
														<select
															className="flex h-10 w-full rounded-md border border-input bg-background px-2 py-1 text-sm shadow-sm"
															value={watch(`items.${index}.stock_id`) || ''}
															onChange={(e) => {
																const stockId = e.target.value;
																const stockItem = gstStock.find(s => s.id === stockId);
																if (stockItem) {
																	setValue(`items.${index}.stock_id`, stockId);
																	setValue(`items.${index}.product_name`, stockItem.product_name);
																	setValue(`items.${index}.hsn_code`, stockItem.hsn_code);
																	setValue(`items.${index}.gst_rate`, stockItem.gst_rate);
																	setValue(`items.${index}.unit`, stockItem.unit);
																	setValue(`items.${index}.unit_price`, stockItem.unit_price);
																}
															}}
														>
															<option value="" disabled>Select Stock Item...</option>
															{gstStock.map(s => (
																<option key={s.id} value={s.id}>
																	{s.product_name} — ₹{Number(s.unit_price).toFixed(2)} (Available: {Number(s.remaining_qty).toFixed(2)} {s.unit})
																</option>
															))}
														</select>
														{errors.items?.[index]?.product_name && (
															<p className="text-xs text-red-500 mt-1">Required</p>
														)}
													</TableCell>
													<TableCell>
														<Input className="min-w-[70px] px-2" {...register(`items.${index}.hsn_code`)} placeholder="0000" />
													</TableCell>
													<TableCell>
														<Input className="min-w-[70px] px-2" type="number" {...register(`items.${index}.gst_rate`)} />
													</TableCell>
													<TableCell>
														<select
															{...register(`items.${index}.unit`)}
															className="flex h-10 w-full rounded-md border border-input bg-background px-2 py-1 text-sm shadow-sm ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
														>
															{UNIT_OPTIONS.map(u => (
																<option key={u} value={u}>{u}</option>
															))}
														</select>
													</TableCell>
													<TableCell>
														<Input className="min-w-[70px] px-2" type="number" step="0.01" {...register(`items.${index}.qty`)} />
													</TableCell>
													<TableCell>
														<Input
															className="min-w-[80px] px-2"
															type="number"
															step="0.01"
															{...register(`items.${index}.unit_price`)}
														/>
														{inclusiveGst && gstRate > 0 && price > 0 && (
															<p className="text-[10px] text-slate-500 mt-0.5">Base: ₹{basePrice.toFixed(2)}</p>
														)}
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
							{editingInvoice ? 'Update Invoice' : 'Generate GST Invoice'}
						</Button>
					</div>
				</form>

					</div>{/* closes flex-1 left column */}

					{/* Right: Read-only Inventory Panel */}
					<div className="w-72 shrink-0 sticky top-4">
						<Card>
							<CardHeader className="pb-2">
								<CardTitle className="text-base">Available Stock</CardTitle>
							</CardHeader>
							<CardContent className="p-0">
								<div className="overflow-y-auto max-h-[calc(100vh-140px)]">
									{gstStock.length === 0 ? (
										<p className="text-sm text-slate-500 p-4">No stock available.</p>
									) : (
										(() => {
											const groups: Record<string, GstStockEntry[]> = {};
											gstStock.forEach(s => {
												const key = s.eway_bill_no || 'No Eway Bill';
												if (!groups[key]) groups[key] = [];
												groups[key].push(s);
											});
											return Object.entries(groups).map(([ewayNo, items]) => (
												<div key={ewayNo} className="border-b last:border-0">
													<div className="px-3 py-1.5 bg-slate-50 text-xs font-semibold text-slate-500 font-mono">
														{ewayNo}
													</div>
													{items.map(s => (
														<div key={s.id} className="px-3 py-2 text-sm border-t first:border-0">
															<div className="font-medium text-slate-800">{s.product_name}</div>
															<div className="text-xs text-slate-500 flex justify-between mt-0.5">
																<span>₹{Number(s.unit_price).toFixed(2)}</span>
																<span className="text-green-700 font-semibold">{Number(s.remaining_qty).toFixed(2)} {s.unit}</span>
															</div>
														</div>
													))}
												</div>
											));
										})()
									)}
								</div>
							</CardContent>
						</Card>
					</div>
				</div>{/* closes flex gap-6 */}
			</div>{/* closes print:hidden */}

			{lastInvoiceData && (
				<div className="hidden print:block absolute top-0 left-0 w-full min-h-full bg-white z-[9999] m-0 p-0">
					<InvoicePrint
						invoice={lastInvoiceData.invoice}
						items={lastInvoiceData.items}
						customer={lastInvoiceData.customer}
						paymentMode={lastInvoiceData.paymentMode}
						taxType={lastInvoiceData.taxType}
						deliveryAddress={lastInvoiceData.deliveryAddress}
						ewayBillNo={lastInvoiceData.invoice?.eway_bill_no}
						vehicleNo={lastInvoiceData.vehicleNo}
					/>
				</div>
			)}

			{/* Customer Creation Dialog */}
			{showCustomerDialog && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
					<div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 relative">
						<button onClick={() => { setShowCustomerDialog(false); setNewCustomer(emptyNewCustomer); }} className="absolute top-3 right-3 text-slate-400 hover:text-slate-600">
							<X className="h-5 w-5" />
						</button>
						<h2 className="text-lg font-bold mb-4">Add New Customer</h2>
						<div className="space-y-4">
							<div className="space-y-1">
								<Label>Customer Name *</Label>
								<Input value={newCustomer.name} onChange={e => setNewCustomer(c => ({ ...c, name: e.target.value }))} placeholder="Enter customer name" />
							</div>
							<div className="grid grid-cols-2 gap-4">
								<div className="space-y-1">
									<Label>Phone</Label>
									<Input value={newCustomer.phone} onChange={e => setNewCustomer(c => ({ ...c, phone: e.target.value }))} placeholder="Phone number" />
								</div>
								<div className="space-y-1">
									<Label>GSTIN</Label>
									<Input value={newCustomer.gstin} onChange={e => setNewCustomer(c => ({ ...c, gstin: e.target.value }))} placeholder="GST Number" />
								</div>
							</div>
							<div className="space-y-1">
								<Label>Delivery Address</Label>
								<Input value={newCustomer.delivery_address} onChange={e => setNewCustomer(c => ({ ...c, delivery_address: e.target.value }))} placeholder="Full delivery address" />
							</div>
							<div className="flex justify-end gap-2 pt-2">
								<Button variant="outline" onClick={() => { setShowCustomerDialog(false); setNewCustomer(emptyNewCustomer); }}>Cancel</Button>
								<Button onClick={handleCreateCustomer} disabled={creatingCustomer || !newCustomer.name.trim()}>
									{creatingCustomer ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
									Create Customer
								</Button>
							</div>
						</div>
					</div>
				</div>
			)}
		</>
	);
}
