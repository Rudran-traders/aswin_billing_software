import React, { useState, useEffect, useRef } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase, type Product, type Partner, type StockVariant } from '@/lib/supabase';
import { UNIT_OPTIONS, fetchStockVariants } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Plus, Trash2, Printer, X } from 'lucide-react';
import { InvoicePrint } from '@/components/InvoicePrint';
import { SalesBillPrint } from '@/components/SalesBillPrint';

const lineItemSchema = z.object({
  product_id: z.string().min(1, "Required"),
  unit: z.string().min(1, "Required"),
  qty: z.coerce.number().min(0.01, "Min 0.01"),
  unit_price: z.coerce.number().min(0, "Min 0"),
});

const invoiceSchema = z.object({
  customer_id: z.string().min(1, "Customer required"),
  items: z.array(lineItemSchema).min(1, "Add at least one item"),
});

type InvoiceForm = z.infer<typeof invoiceSchema>;

type NewCustomerForm = {
  name: string;
  phone: string;
  gstin: string;
  delivery_address: string;
};

const emptyNewCustomer: NewCustomerForm = { name: '', phone: '', gstin: '', delivery_address: '' };

export default function Billing() {
  const [products, setProducts] = useState<Product[]>([]);
  const [variants, setVariants] = useState<StockVariant[]>([]);
  const [customers, setCustomers] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [lastInvoiceData, setLastInvoiceData] = useState<any>(null);
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [inclusiveGst, setInclusiveGst] = useState(false);
  const [taxType, setTaxType] = useState<'CGST_SGST' | 'IGST'>('CGST_SGST');
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10));
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [newCustomer, setNewCustomer] = useState<NewCustomerForm>(emptyNewCustomer);
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  // Maps item index → the buy-price of the selected stock batch (used for stock deduction)
  const [itemBatchBuyPrices, setItemBatchBuyPrices] = useState<Record<number, number>>({});
  const [ewayBillNo, setEwayBillNo] = useState('');

  const { register, control, handleSubmit, watch, setValue, reset, formState: { errors } } = useForm<InvoiceForm>({
    resolver: zodResolver(invoiceSchema) as any,
    defaultValues: {
      customer_id: '',
      items: [{ product_id: '', unit: 'nos', qty: 0, unit_price: 0 }]
    }
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items"
  });

  const watchedItems = watch("items");

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const [prodRes, custRes, variantData] = await Promise.all([
      supabase.from('products').select('*').order('name', { ascending: true }),
      supabase.from('partners').select('*').eq('type', 'Customer'),
      fetchStockVariants(supabase)
    ]);

    if (prodRes.data) setProducts(prodRes.data);
    if (custRes.data) setCustomers(custRes.data);
    setVariants(variantData);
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
    const product = products.find(p => p.id === item.product_id);
    const qty = Number(item.qty) || 0;
    const price = Number(item.unit_price) || 0;
    const gstRate = product?.gst_rate ?? variants.find(v => v.productId === item.product_id)?.gstRate ?? 0;
    const { taxable, gstAmt } = computeItemTax(qty, price, gstRate);

    return {
      taxable: acc.taxable + taxable,
      gst: acc.gst + gstAmt,
      grand: acc.grand + taxable + gstAmt
    };
  }, { taxable: 0, gst: 0, grand: 0 });

  const handleCreateProduct = async (name: string, index: number) => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();

    const newProduct = {
      user_id: user?.id,
      name,
      hsn_code: '0000',
      gst_rate: 18.0,
      unit: watch(`items.${index}.unit`) || 'nos',
      current_stock: 0
    };

    const { data, error } = await supabase.from('products').insert(newProduct).select().single();
    if (error) {
      alert("Error creating product");
      setLoading(false);
      return;
    }

    await fetchData();
    if (data) {
      setValue(`items.${index}.product_id`, data.id);
      setValue(`items.${index}.unit`, data.unit);
    }
    setLoading(false);
  };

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
      await fetchData();
      setValue('customer_id', data.id);
      setCustomerPhone(data.phone || '');
      setDeliveryAddress(data.delivery_address || '');
      setShowCustomerDialog(false);
      setNewCustomer(emptyNewCustomer);
    }
    setCreatingCustomer(false);
  };

  const handleCustomerChange = (val: string) => {
    if (val === 'CREATE_NEW') {
      setShowCustomerDialog(true);
    } else {
      setValue('customer_id', val);
      const cust = customers.find(c => c.id === val);
      if (cust) {
        setCustomerPhone(cust.phone || '');
        setDeliveryAddress(cust.delivery_address || '');
      } else {
        setCustomerPhone('');
        setDeliveryAddress('');
      }
    }
  };

  const onSubmit = async (data: InvoiceForm) => {
    setLoading(true);
    setSuccessMsg('');
    setLastInvoiceData(null);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not logged in");

      let totalTaxable = 0;
      let totalGst = 0;

      const itemsWithTax = data.items.map((item, index) => {
        const product = products.find(p => p.id === item.product_id);
        if (!product) throw new Error("Invalid product");

        // Use the selected batch buy price to validate stock availability
        const batchBuyPrice = itemBatchBuyPrices[index];
        if (batchBuyPrice === undefined) {
          throw new Error(`Please select a purchase batch (buy price) for "${product.name}" before saving.`);
        }
        const variant = variants.find(v => v.productId === item.product_id && Math.abs(v.unitPrice - batchBuyPrice) < 0.01);
        const availableQty = variant?.availableQty ?? product.current_stock;
        if (item.qty > availableQty) {
          throw new Error(`Cannot sell ${item.qty} ${product.unit} of ${product.name} (₹${batchBuyPrice} batch). Only ${availableQty} ${product.unit} available.`);
        }

        // Sale price drives taxable/GST calculation for the invoice
        const { basePrice, taxable, gstAmt } = computeItemTax(item.qty, item.unit_price, product.gst_rate);

        totalTaxable += taxable;
        totalGst += gstAmt;

        return { item, product, basePrice, taxable, gstAmt, batchBuyPrice };
      });

      // 1. Create Invoice
      const { data: newInvoice, error: invError } = await supabase.from('invoices').insert({
        user_id: user.id,
        customer_id: data.customer_id,
        total_taxable: totalTaxable,
        total_gst: totalGst,
        total_amount: totalTaxable + totalGst,
        bill_date: billDate
      }).select().single();

      if (invError) throw invError;

      // 2. Create Stock Ledger Entries
      // unit_price = batch buy price (so the correct variant's stock is decremented)
      // total_taxable / total_gst = based on sale price (for invoice & GST filing accuracy)
      const inserts = itemsWithTax.map(({ item, basePrice, taxable, gstAmt, batchBuyPrice }) => ({
        user_id: user.id,
        product_id: item.product_id,
        partner_id: data.customer_id,
        invoice_id: newInvoice.id,
        qty: item.qty,
        type: 'OUT',
        vehicle_no: "",
        unit_price: batchBuyPrice,
        total_taxable: taxable,
        total_gst: gstAmt,
        bill_date: billDate
      }));

      const { error: stockError } = await supabase.from('stock_ledger').insert(inserts);

      if (stockError) throw stockError;

      const customer = customers.find(c => c.id === data.customer_id);

      if (customer && customerPhone && customer.phone !== customerPhone) {
        await supabase.from('partners').update({ phone: customerPhone }).eq('id', customer.id);
        customer.phone = customerPhone;
      }
      const printItems = itemsWithTax.map(({ item, product, basePrice, taxable, gstAmt, batchBuyPrice: _b }) => ({
        qty: item.qty,
        unit_price: basePrice,
        total_taxable: taxable,
        total_gst: gstAmt,
        products: {
          name: product.name,
          hsn_code: product.hsn_code,
          unit: product.unit
        }
      }));

      setLastInvoiceData({
        invoice: { ...newInvoice, bill_date: billDate },
        customer: customer,
        items: printItems,
        paymentMode,
        taxType,
        deliveryAddress
      });

      setSuccessMsg('Invoice generated successfully!');
      reset({
        customer_id: '',
        items: [{ product_id: '', unit: 'nos', qty: 0, unit_price: 0 }]
      });
      setItemBatchBuyPrices({});
      setEwayBillNo('');
      fetchData();

    } catch (err: any) {
      alert('Error generating invoice: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = async () => {
    const entered = prompt('Enter E-way Bill Number (leave blank to skip):') ?? '';
    const trimmed = entered.trim();
    if (trimmed) {
      await supabase.from('invoices').update({ eway_bill_no: trimmed }).eq('id', lastInvoiceData.invoice.id);
      setEwayBillNo(trimmed);
    }
    setTimeout(() => {
      const originalTitle = document.title;
      document.title = `Sales_Bill_INV-${lastInvoiceData?.invoice?.invoice_no || 'New'}`;
      window.print();
      document.title = originalTitle;
    }, 50);
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number, field: 'product' | 'unit' | 'qty' | 'price') => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (field === 'product') {
        document.getElementById(`item-unit-${index}`)?.focus();
      } else if (field === 'unit') {
        document.getElementById(`item-qty-${index}`)?.focus();
      } else if (field === 'qty') {
        document.getElementById(`item-price-${index}`)?.focus();
      } else if (field === 'price') {
        if (index === fields.length - 1) {
          append({ product_id: '', unit: 'nos', qty: 0, unit_price: 0 });
          setTimeout(() => document.getElementById(`item-product-${index + 1}`)?.focus(), 0);
        } else {
          document.getElementById(`item-product-${index + 1}`)?.focus();
        }
      }
    }
  };

  // Products that have at least one available stock variant (for the first product dropdown)
  const uniqueProducts = products.filter(p => variants.some(v => v.productId === p.id));

  // Handler for removing a line item — also shifts itemBatchBuyPrices indices
  const handleRemoveItem = (index: number) => {
    remove(index);
    setItemBatchBuyPrices(prev => {
      const next: Record<number, number> = {};
      (Object.entries(prev) as [string, number][]).forEach(([k, v]) => {
        const ki = parseInt(k);
        if (ki < index) next[ki] = v;
        else if (ki > index) next[ki - 1] = v;
        // ki === index → drop it
      });
      return next;
    });
  };

  const customerOptions = customers.map(c => ({ value: c.id, label: c.name }));

  return (
    <>
      <div className="space-y-6 print:hidden">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold tracking-tight">New Invoice (Sell)</h1>
          <div className="text-right">
            <p className="text-sm text-slate-500">Grand Total</p>
            <p className="text-3xl font-bold text-slate-900">₹{invoiceTotals.grand.toFixed(2)}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <Card>
            <CardContent className="pt-6">
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Customer</Label>
                  <select
                    value={watch('customer_id') || ''}
                    onChange={(e) => handleCustomerChange(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm ring-offset-background"
                  >
                    <option value="" disabled>Select Customer...</option>
                    {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    <option value="CREATE_NEW" className="font-bold text-primary">+ Add New Customer</option>
                  </select>
                  <Input type="hidden" {...register('customer_id')} />
                  {errors.customer_id && <p className="text-sm text-red-500">{errors.customer_id.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Customer Phone</Label>
                  <Input
                    placeholder="Enter Phone Number..."
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Mode of Payment</Label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="NEFT">NEFT</option>
                    <option value="RTGS">RTGS</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Delivery Address</Label>
                  <Input
                    placeholder="Enter delivery address..."
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Tax Type</Label>
                  <div className="flex items-center gap-6 h-10">
                    <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                      <input type="radio" name="taxType" value="CGST_SGST" checked={taxType === 'CGST_SGST'} onChange={() => setTaxType('CGST_SGST')} className="accent-primary" />
                      CGST + SGST
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                      <input type="radio" name="taxType" value="IGST" checked={taxType === 'IGST'} onChange={() => setTaxType('IGST')} className="accent-primary" />
                      IGST (Interstate)
                    </label>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Bill Date</Label>
                  <Input
                    type="date"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Items</CardTitle>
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
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[280px]">Product</TableHead>
                      <TableHead className="w-[120px]">Unit</TableHead>
                      <TableHead className="w-[100px]">Qty</TableHead>
                      <TableHead className="w-[120px]">{inclusiveGst ? 'MRP' : 'Price'}</TableHead>
                      <TableHead className="w-[100px]">Taxable</TableHead>
                      <TableHead className="w-[100px]">GST</TableHead>
                      <TableHead className="w-[100px]">Total</TableHead>
                      <TableHead className="w-[50px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fields.map((field, index) => {
                      const item = watchedItems[index];
                      const product = products.find(p => p.id === item?.product_id);
                      const qty = Number(item?.qty) || 0;
                      const price = Number(item?.unit_price) || 0;
                      const gstRate = product?.gst_rate ?? variants.find(v => v.productId === item?.product_id)?.gstRate ?? 0;
                      const { basePrice, taxable, gstAmt } = computeItemTax(qty, price, gstRate);
                      const batchBuyPrice = itemBatchBuyPrices[index];
                      // Batches available for the selected product
                      const productBatches = item?.product_id
                        ? variants.filter(v => v.productId === item.product_id)
                        : [];

                      return (
                        <TableRow key={field.id}>
                          <TableCell>
                            {/* Step 1 — Product Name */}
                            <div onKeyDown={(e) => handleKeyDown(e, index, 'product')}>
                              <select
                                id={`item-product-${index}`}
                                className="flex h-10 w-full rounded-md border border-input bg-background px-2 py-1 text-sm shadow-sm"
                                value={item?.product_id || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === 'CREATE_NEW') {
                                    const name = prompt("Enter new product name:");
                                    if (name && name.trim()) handleCreateProduct(name.trim(), index);
                                  } else {
                                    setValue(`items.${index}.product_id`, val);
                                    setValue(`items.${index}.unit_price`, 0);
                                    // Clear any previous batch selection for this row
                                    setItemBatchBuyPrices(prev => {
                                      const n = { ...prev };
                                      delete n[index];
                                      return n;
                                    });
                                    const prod = products.find(p => p.id === val);
                                    if (prod?.unit) setValue(`items.${index}.unit`, prod.unit);
                                  }
                                }}
                              >
                                <option value="" disabled>Select Product...</option>
                                {uniqueProducts.map(p => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}{p.dimensions ? ` (${p.dimensions})` : ''}
                                  </option>
                                ))}
                                <option value="CREATE_NEW" className="font-bold text-primary">+ Add New Product</option>
                              </select>
                            </div>
                            {/* Step 2 — Batch (buy price) selection */}
                            {item?.product_id && (
                              <select
                                className={`mt-1 flex h-9 w-full rounded-md border px-2 py-1 text-sm shadow-sm ${batchBuyPrice === undefined ? 'border-red-400 bg-red-50' : 'border-input bg-background'}`}
                                value={batchBuyPrice ?? ''}
                                onChange={(e) => {
                                  const buyPrice = parseFloat(e.target.value);
                                  const variant = variants.find(v => v.productId === item.product_id && Math.abs(v.unitPrice - buyPrice) < 0.01);
                                  setItemBatchBuyPrices(prev => ({ ...prev, [index]: buyPrice }));
                                  // Pre-fill sale price with buy price (fully editable)
                                  setValue(`items.${index}.unit_price`, buyPrice);
                                  if (variant?.unit) setValue(`items.${index}.unit`, variant.unit);
                                  setTimeout(() => document.getElementById(`item-qty-${index}`)?.focus(), 0);
                                }}
                              >
                                <option value="" disabled>Select Batch (Buy Price)...</option>
                                {productBatches.map(v => (
                                  <option key={v.unitPrice} value={v.unitPrice}>
                                    ₹{v.unitPrice.toFixed(2)} — {v.availableQty % 1 === 0 ? v.availableQty : v.availableQty.toFixed(2)} {v.unit} avail
                                  </option>
                                ))}
                              </select>
                            )}
                            {errors.items?.[index]?.product_id && (
                              <p className="text-xs text-red-500 mt-1">Required</p>
                            )}
                          </TableCell>
                          <TableCell>
                            <select
                              id={`item-unit-${index}`}
                              {...register(`items.${index}.unit`)}
                              className="flex h-10 w-full rounded-md border border-input bg-background px-2 py-1 text-sm shadow-sm ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
                              onKeyDown={(e) => handleKeyDown(e, index, 'unit')}
                            >
                              {UNIT_OPTIONS.map(u => (
                                <option key={u} value={u}>{u}</option>
                              ))}
                            </select>
                          </TableCell>
                          <TableCell>
                            <Input
                              id={`item-qty-${index}`}
                              type="number"
                              step="0.01"
                              {...register(`items.${index}.qty`)}
                              onKeyDown={(e) => handleKeyDown(e, index, 'qty')}
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              id={`item-price-${index}`}
                              type="number"
                              step="0.01"
                              {...register(`items.${index}.unit_price`)}
                              onKeyDown={(e) => handleKeyDown(e, index, 'price')}
                            />
                            {inclusiveGst && gstRate > 0 && price > 0 && (
                              <p className="text-[10px] text-slate-500 mt-0.5">Base: ₹{basePrice.toFixed(2)}</p>
                            )}
                          </TableCell>
                          <TableCell>₹{taxable.toFixed(2)}</TableCell>
                          <TableCell>
                            <div className="text-xs">
                              {taxType === 'IGST' ? (
                                <div>IGST: {gstAmt.toFixed(2)}</div>
                              ) : (
                                <>
                                  <div>CGST: {(gstAmt / 2).toFixed(2)}</div>
                                  <div>SGST: {(gstAmt / 2).toFixed(2)}</div>
                                </>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-bold">₹{(taxable + gstAmt).toFixed(2)}</TableCell>
                          <TableCell>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveItem(index)}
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
                  onClick={() => append({ product_id: '', unit: 'nos', qty: 0, unit_price: 0 })}
                >
                  <Plus className="mr-2 h-4 w-4" /> Add Item
                </Button>

                <div className="text-right space-y-1 text-sm">
                  <div className="flex justify-between w-48 ml-auto">
                    <span className="text-slate-500">Subtotal:</span>
                    <span>₹{invoiceTotals.taxable.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between w-48 ml-auto">
                    <span className="text-slate-500">Total GST:</span>
                    <span>₹{invoiceTotals.gst.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between w-48 ml-auto font-bold text-lg border-t pt-1 mt-1">
                    <span>Total:</span>
                    <span>₹{invoiceTotals.grand.toFixed(2)}</span>
                  </div>
                </div>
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
                Print/Download Bill
              </Button>
            )}
            <Button size="lg" type="submit" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Generate Invoice
            </Button>
          </div>
        </form>
      </div>

      {/* Hidden for screen, visible for print */}
      {lastInvoiceData && (
        <div className="hidden print:block absolute top-0 left-0 w-full min-h-full bg-white z-[9999] m-0 p-0">
          <SalesBillPrint
            invoice={lastInvoiceData.invoice}
            items={lastInvoiceData.items}
            customer={lastInvoiceData.customer}
            paymentMode={lastInvoiceData.paymentMode}
            taxType={lastInvoiceData.taxType}
            ewayBillNo={ewayBillNo || undefined}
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
